// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./SomiVerseEdition.sol";

/**
 * @title SomiVerseNFTFactory
 * @dev Factory contract that deploys SomiVerseEdition contracts and maintains
 *      an on-chain registry for discovery (no database needed).
 *      Supports paginated listing for browse/mint UI.
 */
contract SomiVerseNFTFactory {
    // --- Structs ---
    struct CollectionInfo {
        address contractAddress;
        address deployer;
        string name;
        string symbol;
        string tokenURI;
        uint8 editionType;      // 0=Single, 1=Limited, 2=Open
        uint256 maxSupply;      // 0 = unlimited
        uint256 mintPrice;      // in wei, 0 = free
        uint256 deployedAt;     // block.timestamp
    }

    // --- Storage ---
    CollectionInfo[] public collections;
    mapping(address => uint256[]) public collectionsByDeployer;

    // --- Events ---
    event CollectionDeployed(
        uint256 indexed collectionId,
        address indexed contractAddress,
        address indexed deployer,
        string name,
        uint8 editionType,
        uint256 maxSupply,
        uint256 mintPrice
    );

    // --- Deploy ---
    /**
     * @dev Deploy a new SomiVerseEdition contract
     * @param name_ Collection name
     * @param symbol_ Token symbol
     * @param tokenURI_ IPFS metadata URI
     * @param editionType_ 0=Single, 1=Limited, 2=Open
     * @param maxSupply_ Max supply (ignored for Single/Open)
     * @param mintPrice_ Price per mint in wei (0 = free)
     * @return contractAddress The address of the deployed edition contract
     */
    function deploy(
        string calldata name_,
        string calldata symbol_,
        string calldata tokenURI_,
        uint8 editionType_,
        uint256 maxSupply_,
        uint256 mintPrice_
    ) external returns (address contractAddress) {
        // Deploy new edition contract with msg.sender as deployer/owner
        SomiVerseEdition edition = new SomiVerseEdition(
            name_,
            symbol_,
            tokenURI_,
            editionType_,
            maxSupply_,
            mintPrice_,
            msg.sender
        );

        contractAddress = address(edition);
        uint256 collectionId = collections.length;

        // Store collection info
        collections.push(CollectionInfo({
            contractAddress: contractAddress,
            deployer: msg.sender,
            name: name_,
            symbol: symbol_,
            tokenURI: tokenURI_,
            editionType: editionType_,
            maxSupply: editionType_ == 0 ? 1 : (editionType_ == 2 ? 0 : maxSupply_),
            mintPrice: mintPrice_,
            deployedAt: block.timestamp
        }));

        collectionsByDeployer[msg.sender].push(collectionId);

        emit CollectionDeployed(
            collectionId,
            contractAddress,
            msg.sender,
            name_,
            editionType_,
            editionType_ == 0 ? 1 : (editionType_ == 2 ? 0 : maxSupply_),
            mintPrice_
        );

        return contractAddress;
    }

    // --- Views ---

    /**
     * @dev Total number of collections deployed
     */
    function getCollectionCount() external view returns (uint256) {
        return collections.length;
    }

    /**
     * @dev Get single collection info by ID
     */
    function getCollection(uint256 id) external view returns (CollectionInfo memory) {
        require(id < collections.length, "Collection not found");
        return collections[id];
    }

    /**
     * @dev Get paginated collections (newest first)
     * @param offset Starting index from the end (0 = most recent)
     * @param limit Max number of items to return
     */
    function getCollections(uint256 offset, uint256 limit) external view returns (CollectionInfo[] memory result, uint256 total) {
        total = collections.length;
        if (total == 0 || offset >= total) {
            return (new CollectionInfo[](0), total);
        }

        // Calculate range (newest first)
        uint256 start;
        if (total > offset + limit) {
            start = total - offset - limit;
        } else {
            start = 0;
        }
        uint256 end = total - offset;
        uint256 count = end - start;

        result = new CollectionInfo[](count);
        // Return in reverse order (newest first)
        for (uint256 i = 0; i < count; i++) {
            result[i] = collections[end - 1 - i];
        }

        return (result, total);
    }

    /**
     * @dev Get all collection IDs by a specific deployer
     */
    function getCollectionsByDeployer(address deployer) external view returns (uint256[] memory) {
        return collectionsByDeployer[deployer];
    }

    /**
     * @dev Get deployer's collection count
     */
    function getDeployerCollectionCount(address deployer) external view returns (uint256) {
        return collectionsByDeployer[deployer].length;
    }
}
