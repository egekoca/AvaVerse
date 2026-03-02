// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/ReentrancyGuardUpgradeable.sol";
import "@openzeppelin/contracts/utils/Strings.sol";
import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/**
 * @title DeathFun
 * @dev Upgradeable smart contract powering the VoidRun game (SomiVerse Game House).
 *
 * Handles game creation, payout management, and provable fairness for VoidRun:
 * players step through tiles; multiplier increases per row; they cash out or hit a death tile.
 * All critical actions require server-signed parameters (backend VOIDRUN_ADMIN_PRIVATE_KEY).
 */
contract DeathFun is Initializable, OwnableUpgradeable, ReentrancyGuardUpgradeable {
    using Strings for uint256;

    uint256 public gameCounter;
    string public messagePrefix;
    mapping(address => bool) public isAdmin;
    mapping(address => bool) public isTreasuryAdmin;
    mapping(string => uint256) public preliminaryToOnChainId;

    enum GameStatus {
        Active,
        Won,
        Lost
    }

    struct Game {
        uint256 createdAt;
        address player;
        uint256 betAmount;
        GameStatus status;
        uint256 payoutAmount;
        bytes32 gameSeedHash;
        string gameSeed;
        string algoVersion;
        string gameConfig;
        string gameState;
    }

    mapping(uint256 => Game) public games;
    uint256[50] private __gap;

    event GameCreated(
        string preliminaryGameId,
        uint256 indexed onChainGameId,
        address indexed player,
        uint256 betAmount,
        bytes32 gameSeedHash
    );
    event PayoutSent(
        uint256 indexed onChainGameId,
        uint256 amount,
        address indexed recipient
    );
    event GameStatusUpdated(
        uint256 indexed onChainGameId,
        GameStatus status
    );
    event DepositReceived(address indexed sender, uint256 amount);
    event AdminAdded(address indexed newAdmin);
    event AdminRemoved(address indexed removedAdmin);
    event TreasuryAdminAdded(address indexed newTreasuryAdmin);
    event TreasuryAdminRemoved(address indexed removedTreasuryAdmin);
    event ReferralPaid(address indexed recipient, uint256 amount, address indexed admin);

    error GameAlreadyExists(string preliminaryGameId);
    error GameDoesNotExist(uint256 onChainGameId);
    error NotGamePlayer(uint256 onChainGameId, address caller);
    error GameNotActive(uint256 onChainGameId);
    error PayoutFailed(uint256 onChainGameId, uint256 amount);
    error InvalidServerSignature();

    modifier onlyTreasuryAdmin() {
        require(isTreasuryAdmin[msg.sender], "Only treasury admin");
        _;
    }

    function initialize(string memory _messagePrefix, address initialTreasuryAdmin) public initializer {
        __Ownable_init(msg.sender);
        __ReentrancyGuard_init();
        gameCounter = 0;
        messagePrefix = _messagePrefix;
        isAdmin[msg.sender] = true;
        emit AdminAdded(msg.sender);
        require(initialTreasuryAdmin != address(0), "Invalid initial treasury admin");
        isTreasuryAdmin[initialTreasuryAdmin] = true;
        emit TreasuryAdminAdded(initialTreasuryAdmin);
    }

    function createGame(
        string calldata preliminaryGameId,
        bytes32 gameSeedHash,
        string calldata algoVersion,
        string calldata gameConfig,
        uint256 deadline,
        bytes calldata serverSignature
    ) external payable {
        require(block.timestamp <= deadline, "Signature expired");
        bytes32 messageHash = keccak256(
            abi.encode(
                string.concat(messagePrefix, ":createGame"),
                preliminaryGameId,
                gameSeedHash,
                algoVersion,
                gameConfig,
                msg.sender,
                msg.value,
                deadline
            )
        );
        _verifyAnyAdminSignature(messageHash, serverSignature);

        if (preliminaryToOnChainId[preliminaryGameId] != 0) {
            revert GameAlreadyExists(preliminaryGameId);
        }

        gameCounter += 1;
        uint256 onChainGameId = gameCounter;
        preliminaryToOnChainId[preliminaryGameId] = onChainGameId;

        games[onChainGameId] = Game({
            player: msg.sender,
            betAmount: msg.value,
            gameSeedHash: gameSeedHash,
            status: GameStatus.Active,
            payoutAmount: 0,
            gameSeed: "",
            algoVersion: algoVersion,
            gameConfig: gameConfig,
            gameState: "",
            createdAt: block.timestamp
        });

        emit GameCreated(preliminaryGameId, onChainGameId, msg.sender, msg.value, gameSeedHash);
    }

    function cashOut(
        uint256 onChainGameId,
        uint256 payoutAmount,
        string calldata gameState,
        string calldata gameSeed,
        uint256 deadline,
        bytes calldata serverSignature
    ) external nonReentrant {
        Game storage game = games[onChainGameId];
        if (game.player == address(0)) {
            revert GameDoesNotExist(onChainGameId);
        }
        if (game.status != GameStatus.Active) {
            revert GameNotActive(onChainGameId);
        }
        require(payoutAmount > 0, "PayoutZero");
        address playerAddress = game.player;

        if (!isAdmin[msg.sender]) {
            require(msg.sender == playerAddress, "Not authorized");
            require(block.timestamp <= deadline, "Signature expired");
            bytes32 messageHash = keccak256(
                abi.encode(
                    string(abi.encodePacked(messagePrefix, ":cashOut")),
                    onChainGameId,
                    payoutAmount,
                    gameState,
                    gameSeed,
                    deadline
                )
            );
            _verifyAnyAdminSignature(messageHash, serverSignature);
        }

        game.status = GameStatus.Won;
        game.payoutAmount = payoutAmount;
        game.gameState = gameState;
        game.gameSeed = gameSeed;

        (bool success, ) = payable(playerAddress).call{value: payoutAmount}("");
        if (!success) {
            revert PayoutFailed(onChainGameId, payoutAmount);
        }

        emit GameStatusUpdated(onChainGameId, GameStatus.Won);
        emit PayoutSent(onChainGameId, payoutAmount, playerAddress);
    }

    function markGameAsLost(
        uint256 onChainGameId,
        string calldata gameState,
        string calldata gameSeed,
        uint256 deadline,
        bytes calldata serverSignature
    ) external {
        Game storage game = games[onChainGameId];
        if (game.player == address(0)) {
            revert GameDoesNotExist(onChainGameId);
        }
        if (game.status != GameStatus.Active) {
            revert GameNotActive(onChainGameId);
        }
        address playerAddress = game.player;

        if (!isAdmin[msg.sender]) {
            require(msg.sender == playerAddress, "Not authorized");
            require(block.timestamp <= deadline, "Signature expired");
            bytes32 messageHash = keccak256(
                abi.encode(
                    string(abi.encodePacked(messagePrefix, ":markGameAsLost")),
                    onChainGameId,
                    gameState,
                    gameSeed,
                    deadline
                )
            );
            _verifyAnyAdminSignature(messageHash, serverSignature);
        }

        game.status = GameStatus.Lost;
        game.gameState = gameState;
        game.gameSeed = gameSeed;

        emit GameStatusUpdated(onChainGameId, GameStatus.Lost);
    }

    function getGameDetails(uint256 onChainGameId) external view returns (Game memory) {
        if (games[onChainGameId].player == address(0)) {
            revert GameDoesNotExist(onChainGameId);
        }
        return games[onChainGameId];
    }

    function getOnChainGameId(string calldata preliminaryGameId) external view returns (uint256) {
        return preliminaryToOnChainId[preliminaryGameId];
    }

    function withdrawFunds(uint256 amount, address payable recipient) external onlyTreasuryAdmin nonReentrant {
        require(amount > 0, "Withdraw amount must be positive");
        require(recipient != address(0), "Invalid recipient address");
        require(amount <= address(this).balance, "Insufficient contract balance");
        (bool success, ) = recipient.call{value: amount}("");
        require(success, "Withdrawal failed");
    }

    function payReferral(uint256 amount, address payable recipient) external nonReentrant {
        require(isAdmin[msg.sender], "Only admins can pay referrals");
        require(amount > 0, "Payment amount must be positive");
        require(recipient != address(0), "Invalid recipient address");
        require(amount <= address(this).balance, "Insufficient contract balance");
        (bool success, ) = recipient.call{value: amount}("");
        require(success, "Referral payment failed");
        emit ReferralPaid(recipient, amount, msg.sender);
    }

    receive() external payable {
        emit DepositReceived(msg.sender, msg.value);
    }

    function addAdmin(address newAdmin) external onlyOwner {
        require(newAdmin != address(0), "Invalid admin address");
        require(!isAdmin[newAdmin], "Already admin");
        isAdmin[newAdmin] = true;
        emit AdminAdded(newAdmin);
    }

    function removeAdmin(address adminToRemove) external onlyOwner {
        require(isAdmin[adminToRemove], "Not an admin");
        require(adminToRemove != owner(), "Cannot remove owner");
        isAdmin[adminToRemove] = false;
        emit AdminRemoved(adminToRemove);
    }

    function addTreasuryAdmin(address newTreasuryAdmin) external onlyTreasuryAdmin {
        require(newTreasuryAdmin != address(0), "Invalid treasury admin address");
        require(!isTreasuryAdmin[newTreasuryAdmin], "Already treasury admin");
        isTreasuryAdmin[newTreasuryAdmin] = true;
        emit TreasuryAdminAdded(newTreasuryAdmin);
    }

    function removeTreasuryAdmin(address treasuryAdminToRemove) external onlyTreasuryAdmin {
        require(isTreasuryAdmin[treasuryAdminToRemove], "Not a treasury admin");
        require(treasuryAdminToRemove != msg.sender, "Cannot remove yourself");
        isTreasuryAdmin[treasuryAdminToRemove] = false;
        emit TreasuryAdminRemoved(treasuryAdminToRemove);
    }

    function setGameCounter(uint256 newCounter) external onlyOwner {
        require(newCounter >= gameCounter, "Cannot decrease gameCounter");
        gameCounter = newCounter;
    }

    function _verifyAnyAdminSignature(bytes32 _hash, bytes calldata _signature) internal view {
        bytes32 prefixedHash = MessageHashUtils.toEthSignedMessageHash(_hash);
        address recoveredSigner = ECDSA.recover(prefixedHash, _signature);
        if (recoveredSigner == address(0) || !isAdmin[recoveredSigner]) {
            revert InvalidServerSignature();
        }
    }
}
