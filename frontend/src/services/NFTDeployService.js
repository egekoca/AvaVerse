/**
 * NFT Deploy Service
 * Handles IPFS uploads (via backend proxy), factory-based contract deployment,
 * collection browsing, and minting on Somnia Mainnet.
 * 
 * Flow: Upload image → Upload metadata → Deploy via Factory → Browse & Mint
 */
import { ethers } from 'ethers';
import { 
  DEPLOY_CONFIG, 
  FACTORY_CONTRACT_ADDRESS, 
  FACTORY_ABI, 
  EDITION_ABI,
  EDITION_TYPES,
  SINGLE_EDITION_ABI, 
  SINGLE_EDITION_BYTECODE 
} from '../config/nft-deploy.config.js';

// API base URL (same as other services)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// IPFS gateway for fetching metadata
const IPFS_GATEWAY = 'https://gateway.pinata.cloud/ipfs/';

class NFTDeployServiceClass {
  constructor() {
    this.provider = null;
    this.signer = null;
    this._readProvider = null;
  }

  /**
   * Get read-only provider (no wallet needed)
   */
  getReadProvider() {
    if (!this._readProvider) {
      this._readProvider = new ethers.JsonRpcProvider(DEPLOY_CONFIG.rpcUrl, DEPLOY_CONFIG.chainId);
    }
    return this._readProvider;
  }

  /**
   * Switch MetaMask to Somnia Mainnet
   */
  async switchToMainnet() {
    if (!window.ethereum) {
      throw new Error('MetaMask not detected');
    }

    const chainIdHex = '0x' + DEPLOY_CONFIG.chainId.toString(16);

    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: chainIdHex }]
      });
    } catch (switchError) {
      // Chain not added — add it
      if (switchError.code === 4902) {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: chainIdHex,
            chainName: DEPLOY_CONFIG.network,
            nativeCurrency: { name: 'SOMI', symbol: 'SOMI', decimals: 18 },
            rpcUrls: [DEPLOY_CONFIG.rpcUrl],
            blockExplorerUrls: [DEPLOY_CONFIG.explorer]
          }]
        });
      } else {
        throw switchError;
      }
    }
  }

  /**
   * Initialize provider and signer from MetaMask
   */
  async initSigner() {
    if (!window.ethereum) {
      throw new Error('MetaMask not detected');
    }
    this.provider = new ethers.BrowserProvider(window.ethereum);
    this.signer = await this.provider.getSigner();
    return this.signer;
  }

  /**
   * Upload image file to IPFS via backend proxy
   * @param {File} file - Image file to upload
   * @returns {string} IPFS URI (ipfs://...)
   */
  async uploadImageToIPFS(file) {
    // Validate file
    if (file.size > DEPLOY_CONFIG.maxFileSize) {
      throw new Error('File too large. Maximum 10MB allowed.');
    }
    if (!DEPLOY_CONFIG.acceptedTypes.includes(file.type)) {
      throw new Error('Invalid file type. Accepted: PNG, JPEG, GIF, WebP, SVG, AVIF');
    }

    const formData = new FormData();
    formData.append('file', file);

    const response = await fetch(`${API_URL}/nft-deploy/upload-image`, {
      method: 'POST',
      body: formData
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Image upload failed (${response.status})`);
    }

    const data = await response.json();
    return { ipfsUri: data.ipfsUri, gatewayUrl: data.gatewayUrl };
  }

  /**
   * Upload ERC-721 metadata JSON to IPFS via backend proxy
   * @param {Object} params - { name, description, image, editionType, maxSupply, mintPrice }
   * @returns {string} IPFS URI for metadata (ipfs://...)
   */
  async uploadMetadataToIPFS({ name, description, image, editionType = 0, maxSupply = 0, mintPrice = 0 }) {
    const response = await fetch(`${API_URL}/nft-deploy/upload-metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, image, editionType, maxSupply, mintPrice })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Metadata upload failed (${response.status})`);
    }

    const data = await response.json();
    return data.ipfsUri;
  }

  /**
   * Deploy NFT collection via Factory contract
   * For Single edition: constructor auto-mints token #1 to deployer
   * For Limited/Open: creates mintable collection
   * 
   * @param {string} name - Collection name
   * @param {string} symbol - Token symbol/ticker
   * @param {string} tokenURI - IPFS metadata URI
   * @param {number} editionType - 0=Single, 1=Limited, 2=Open
   * @param {number} maxSupply - Max supply (for Limited; ignored for Single/Open)
   * @param {string} mintPriceEther - Mint price in SOMI (e.g. "0.01", "0" for free)
   * @returns {Object} { success, contractAddress, txHash }
   */
  async deployContract(name, symbol, tokenURI, editionType = 0, maxSupply = 0, mintPriceEther = '0') {
    try {
      // Switch to mainnet
      await this.switchToMainnet();

      // Initialize signer
      await this.initSigner();

      const mintPriceWei = ethers.parseEther(mintPriceEther || '0');

      // Check if factory is configured
      if (FACTORY_CONTRACT_ADDRESS && FACTORY_CONTRACT_ADDRESS !== '0x0000000000000000000000000000000000000000') {
        // Use factory contract
        console.log('Deploying via Factory...', { name, symbol, editionType, maxSupply, mintPriceEther });
        
        const factory = new ethers.Contract(FACTORY_CONTRACT_ADDRESS, FACTORY_ABI, this.signer);
        const tx = await factory.deploy(name, symbol, tokenURI, editionType, maxSupply, mintPriceWei);
        
        console.log('Waiting for confirmation...');
        const receipt = await tx.wait();
        
        // Extract contract address from CollectionDeployed event
        const event = receipt.logs.find(log => {
          try {
            const parsed = factory.interface.parseLog(log);
            return parsed?.name === 'CollectionDeployed';
          } catch { return false; }
        });

        let contractAddress;
        if (event) {
          const parsed = factory.interface.parseLog(event);
          contractAddress = parsed.args.contractAddress;
        } else {
          // Fallback: get from factory state
          const count = await factory.getCollectionCount();
          const info = await factory.getCollection(count - 1n);
          contractAddress = info.contractAddress;
        }

        console.log('Collection deployed at:', contractAddress);
        return { success: true, contractAddress, txHash: tx.hash };

      } else {
        // Fallback: direct deploy (legacy SingleEditionNFT for backward compat)
        console.log('Deploying SingleEditionNFT (legacy)...', { name, symbol, tokenURI });
        const contractFactory = new ethers.ContractFactory(
          SINGLE_EDITION_ABI,
          SINGLE_EDITION_BYTECODE,
          this.signer
        );

        const contract = await contractFactory.deploy(name, symbol, tokenURI);
        const deployTx = contract.deploymentTransaction();
        const txHash = deployTx.hash;

        await contract.waitForDeployment();
        const contractAddress = await contract.getAddress();

        console.log('Contract deployed at:', contractAddress);
        return { success: true, contractAddress, txHash };
      }
    } catch (error) {
      console.error('Deploy error:', error);

      // User rejected
      if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
        return { success: false, error: 'Transaction rejected by user' };
      }

      // Insufficient funds
      if (error.message?.includes('insufficient funds')) {
        return { success: false, error: 'Insufficient SOMI for gas fees' };
      }

      return {
        success: false,
        error: error.reason || error.message || 'Contract deployment failed'
      };
    }
  }

  // ─── Browse / Mint Methods ───

  /**
   * Get paginated collections from factory (newest first)
   * @param {number} offset - Starting offset
   * @param {number} limit - Max items per page
   * @returns {Object} { collections: CollectionInfo[], total: number }
   */
  async getCollections(offset = 0, limit = 10) {
    const provider = this.getReadProvider();
    const factory = new ethers.Contract(FACTORY_CONTRACT_ADDRESS, FACTORY_ABI, provider);
    
    const [collections, total] = await factory.getCollections(offset, limit);
    
    return {
      collections: collections.map(c => ({
        contractAddress: c.contractAddress,
        deployer: c.deployer,
        name: c.name,
        symbol: c.symbol,
        tokenURI: c.tokenURI,
        editionType: Number(c.editionType),
        maxSupply: Number(c.maxSupply),
        mintPrice: c.mintPrice,
        mintPriceEther: ethers.formatEther(c.mintPrice),
        deployedAt: Number(c.deployedAt)
      })),
      total: Number(total)
    };
  }

  /**
   * Get collections deployed by a specific wallet
   * @param {string} walletAddress - Deployer address
   * @returns {Object} { collections: CollectionInfo[] }
   */
  async getMyCollections(walletAddress) {
    const provider = this.getReadProvider();
    const factory = new ethers.Contract(FACTORY_CONTRACT_ADDRESS, FACTORY_ABI, provider);

    // Get collection IDs for this deployer
    const ids = await factory.getCollectionsByDeployer(walletAddress);

    // Fetch each collection info
    const collections = [];
    for (const id of ids) {
      const c = await factory.getCollection(id);
      collections.push({
        contractAddress: c.contractAddress,
        deployer: c.deployer,
        name: c.name,
        symbol: c.symbol,
        tokenURI: c.tokenURI,
        editionType: Number(c.editionType),
        maxSupply: Number(c.maxSupply),
        mintPrice: c.mintPrice,
        mintPriceEther: ethers.formatEther(c.mintPrice),
        deployedAt: Number(c.deployedAt)
      });
    }

    // Return newest first
    return { collections: collections.reverse(), total: collections.length };
  }

  /**
   * Get live on-chain data for a specific edition contract
   * @param {string} contractAddress - Edition contract address
   * @returns {Object} { totalSupply, maxSupply, mintPrice, editionType, owner }
   */
  async getEditionDetails(contractAddress) {
    const provider = this.getReadProvider();
    const edition = new ethers.Contract(contractAddress, EDITION_ABI, provider);

    const [totalSupply, maxSupply, mintPrice, editionType, owner] = await Promise.all([
      edition.totalSupply(),
      edition.maxSupply(),
      edition.mintPrice(),
      edition.editionType(),
      edition.owner()
    ]);

    return {
      totalSupply: Number(totalSupply),
      maxSupply: Number(maxSupply),
      mintPrice,
      mintPriceEther: ethers.formatEther(mintPrice),
      editionType: Number(editionType),
      owner
    };
  }

  /**
   * Fetch NFT metadata from IPFS
   * @param {string} tokenURI - ipfs:// or https:// URI
   * @returns {Object} { name, description, image, attributes }
   */
  async fetchMetadata(tokenURI) {
    let url = tokenURI;
    if (url.startsWith('ipfs://')) {
      url = IPFS_GATEWAY + url.slice(7);
    }
    
    const response = await fetch(url);
    if (!response.ok) throw new Error('Failed to fetch metadata');
    return response.json();
  }

  /**
   * Get image URL from IPFS URI
   * @param {string} imageURI - ipfs:// or https:// URI
   * @returns {string} Gateway URL
   */
  getImageUrl(imageURI) {
    if (!imageURI) return '';
    if (imageURI.startsWith('ipfs://')) {
      return IPFS_GATEWAY + imageURI.slice(7);
    }
    return imageURI;
  }

  /**
   * Mint from a deployed edition collection
   * @param {string} contractAddress - Edition contract address
   * @param {bigint|string} mintPrice - Price in wei
   * @returns {Object} { success, tokenId, txHash }
   */
  async mintFromCollection(contractAddress, mintPrice = 0n) {
    try {
      await this.switchToMainnet();
      await this.initSigner();

      const edition = new ethers.Contract(contractAddress, EDITION_ABI, this.signer);
      const signerAddress = await this.signer.getAddress();

      const tx = await edition.mint(signerAddress, { value: mintPrice });
      console.log('Mint TX:', tx.hash);

      const receipt = await tx.wait();

      // Extract tokenId from Transfer event
      let tokenId = null;
      for (const log of receipt.logs) {
        try {
          const parsed = edition.interface.parseLog(log);
          if (parsed?.name === 'Transfer') {
            tokenId = Number(parsed.args.tokenId);
            break;
          }
        } catch { /* skip */ }
      }

      return { success: true, tokenId, txHash: tx.hash };

    } catch (error) {
      console.error('Mint error:', error);

      if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
        return { success: false, error: 'Transaction rejected by user' };
      }
      if (error.message?.includes('insufficient funds')) {
        return { success: false, error: 'Insufficient SOMI balance' };
      }
      if (error.message?.includes('Sold out') || error.reason?.includes('Sold out')) {
        return { success: false, error: 'Collection is sold out' };
      }
      if (error.message?.includes('no public mint') || error.reason?.includes('no public mint')) {
        return { success: false, error: 'Single editions cannot be minted' };
      }

      return {
        success: false,
        error: error.reason || error.message || 'Mint failed'
      };
    }
  }

  /**
   * Get total collection count from factory
   */
  async getCollectionCount() {
    const provider = this.getReadProvider();
    const factory = new ethers.Contract(FACTORY_CONTRACT_ADDRESS, FACTORY_ABI, provider);
    return Number(await factory.getCollectionCount());
  }

  /**
   * Get explorer URL for a transaction
   * @param {string} txHash - Transaction hash
   * @returns {string} Explorer URL
   */
  getExplorerTxUrl(txHash) {
    return `${DEPLOY_CONFIG.explorer}/tx/${txHash}`;
  }

  /**
   * Get explorer URL for a contract
   * @param {string} address - Contract address
   * @returns {string} Explorer URL
   */
  getExplorerContractUrl(address) {
    return `${DEPLOY_CONFIG.explorer}/address/${address}`;
  }

  /**
   * Get explorer URL for a specific NFT token
   * @param {string} contractAddress - Contract address
   * @param {number} tokenId - Token ID (default: 1)
   * @returns {string} Explorer token URL
   */
  getExplorerTokenUrl(contractAddress, tokenId = 1) {
    return `${DEPLOY_CONFIG.explorer}/token/${contractAddress}/instance/${tokenId}`;
  }
}

export const NFTDeployService = new NFTDeployServiceClass();
