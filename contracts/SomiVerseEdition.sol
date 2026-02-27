// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title SomiVerseEdition
 * @dev Multi-edition ERC-721 contract supporting Single (1/1), Limited, and Open editions.
 *      Uses initializer pattern (no constructor) for EIP-1167 clone compatibility.
 *      - Single (editionType=0): 1 token, auto-minted to deployer
 *      - Limited (editionType=1): User-defined maxSupply, public mint
 *      - Open (editionType=2): Unlimited supply, public mint
 *      Supports free or paid minting. Deployer can withdraw collected funds.
 */
contract SomiVerseEdition {
    // --- Storage ---
    string public name;
    string public symbol;
    string private _tokenURI;
    address public owner;

    uint8 public editionType;   // 0=Single, 1=Limited, 2=Open
    uint256 public maxSupply;   // 0 = unlimited (Open edition)
    uint256 public mintPrice;   // 0 = free mint
    uint256 private _totalSupply;
    uint256 private _nextTokenId;
    bool private _initialized;

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    mapping(uint256 => address) private _tokenApprovals;
    mapping(address => mapping(address => bool)) private _operatorApprovals;

    // --- Events ---
    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Approval(address indexed owner, address indexed approved, uint256 indexed tokenId);
    event ApprovalForAll(address indexed owner, address indexed operator, bool approved);

    // --- Initializer (replaces constructor for clone pattern) ---
    function initialize(
        string calldata name_,
        string calldata symbol_,
        string calldata tokenURI_,
        uint8 editionType_,
        uint256 maxSupply_,
        uint256 mintPrice_,
        address deployer_
    ) external {
        require(!_initialized, "Already initialized");
        require(editionType_ <= 2, "Invalid edition type");
        require(deployer_ != address(0), "Zero deployer");

        _initialized = true;
        name = name_;
        symbol = symbol_;
        _tokenURI = tokenURI_;
        owner = deployer_;
        editionType = editionType_;
        mintPrice = mintPrice_;
        _nextTokenId = 1;

        if (editionType_ == 0) {
            // Single edition: force maxSupply=1, auto-mint to deployer
            maxSupply = 1;
            _mintTo(deployer_);
        } else if (editionType_ == 1) {
            // Limited edition: maxSupply must be > 1
            require(maxSupply_ > 1, "Limited needs maxSupply > 1");
            maxSupply = maxSupply_;
        } else {
            // Open edition: unlimited
            maxSupply = 0;
        }
    }

    // --- Modifiers ---
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    // --- Mint ---
    /**
     * @dev Public mint function. Callable by anyone for Limited/Open editions.
     *      Requires payment of mintPrice (can be 0 for free mints).
     */
    function mint(address to) external payable returns (uint256) {
        require(_initialized, "Not initialized");
        require(editionType != 0, "Single edition: no public mint");
        require(to != address(0), "Zero address");
        require(msg.value >= mintPrice, "Insufficient payment");

        // Check supply for Limited edition
        if (editionType == 1) {
            require(_totalSupply < maxSupply, "Sold out");
        }

        uint256 tokenId = _mintTo(to);

        // Refund excess payment
        if (msg.value > mintPrice) {
            (bool refunded,) = payable(msg.sender).call{value: msg.value - mintPrice}("");
            require(refunded, "Refund failed");
        }

        return tokenId;
    }

    /**
     * @dev Internal mint helper
     */
    function _mintTo(address to) internal returns (uint256) {
        uint256 tokenId = _nextTokenId;
        _nextTokenId++;
        _totalSupply++;

        _owners[tokenId] = to;
        _balances[to] += 1;

        emit Transfer(address(0), to, tokenId);
        return tokenId;
    }

    // --- Withdraw ---
    /**
     * @dev Owner can withdraw collected mint fees
     */
    function withdraw() external onlyOwner {
        uint256 balance = address(this).balance;
        require(balance > 0, "No balance");
        (bool sent,) = payable(owner).call{value: balance}("");
        require(sent, "Withdraw failed");
    }

    // --- ERC-721 Views ---
    function totalSupply() public view returns (uint256) {
        return _totalSupply;
    }

    function tokenURI(uint256 tokenId) public view returns (string memory) {
        require(_owners[tokenId] != address(0), "Token does not exist");
        return _tokenURI;
    }

    function ownerOf(uint256 tokenId) public view returns (address) {
        address tokenOwner = _owners[tokenId];
        require(tokenOwner != address(0), "Token does not exist");
        return tokenOwner;
    }

    function balanceOf(address addr) public view returns (uint256) {
        require(addr != address(0), "Zero address");
        return _balances[addr];
    }

    function supportsInterface(bytes4 interfaceId) public pure returns (bool) {
        return
            interfaceId == 0x80ac58cd || // ERC-721
            interfaceId == 0x01ffc9a7 || // ERC-165
            interfaceId == 0x5b5e139f;   // ERC-721Metadata
    }

    // --- ERC-721 Approvals ---
    function approve(address to, uint256 tokenId) public {
        address tokenOwner = ownerOf(tokenId);
        require(msg.sender == tokenOwner || _operatorApprovals[tokenOwner][msg.sender], "Not authorized");
        _tokenApprovals[tokenId] = to;
        emit Approval(tokenOwner, to, tokenId);
    }

    function getApproved(uint256 tokenId) public view returns (address) {
        require(_owners[tokenId] != address(0), "Token does not exist");
        return _tokenApprovals[tokenId];
    }

    function setApprovalForAll(address operator, bool approved) public {
        _operatorApprovals[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function isApprovedForAll(address addr, address operator) public view returns (bool) {
        return _operatorApprovals[addr][operator];
    }

    // --- ERC-721 Transfers ---
    function transferFrom(address from, address to, uint256 tokenId) public {
        require(_owners[tokenId] == from, "Not owner");
        require(to != address(0), "Zero address");
        require(
            msg.sender == from ||
            _tokenApprovals[tokenId] == msg.sender ||
            _operatorApprovals[from][msg.sender],
            "Not authorized"
        );
        _balances[from] -= 1;
        _balances[to] += 1;
        _owners[tokenId] = to;
        delete _tokenApprovals[tokenId];
        emit Transfer(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId) public {
        transferFrom(from, to, tokenId);
    }

    function safeTransferFrom(address from, address to, uint256 tokenId, bytes memory) public {
        transferFrom(from, to, tokenId);
    }

    // --- Receive ETH ---
    receive() external payable {}
}
