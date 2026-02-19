/**
 * NFT Deploy Service
 * Handles IPFS uploads (via backend proxy) and ERC-721 contract deployment on Somnia Mainnet
 * 
 * Flow: Upload image → Upload metadata → Deploy contract (auto-mints token #1 to deployer)
 */
import { ethers } from 'ethers';
import { DEPLOY_CONFIG, SINGLE_EDITION_ABI, SINGLE_EDITION_BYTECODE } from '../config/nft-deploy.config.js';

// API base URL (same as other services)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

class NFTDeployServiceClass {
  constructor() {
    this.provider = null;
    this.signer = null;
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
            nativeCurrency: { name: 'STT', symbol: 'STT', decimals: 18 },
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
   * @param {Object} metadata - { name, description, image }
   * @returns {string} IPFS URI for metadata (ipfs://...)
   */
  async uploadMetadataToIPFS({ name, description, image }) {
    const response = await fetch(`${API_URL}/nft-deploy/upload-metadata`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, description, image })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `Metadata upload failed (${response.status})`);
    }

    const data = await response.json();
    return data.ipfsUri;
  }

  /**
   * Deploy SingleEditionNFT contract to Somnia Mainnet
   * Constructor auto-mints token #1 to deployer
   * 
   * @param {string} name - Collection name
   * @param {string} symbol - Token symbol/ticker
   * @param {string} tokenURI - IPFS metadata URI
   * @returns {Object} { success, contractAddress, txHash }
   */
  async deployContract(name, symbol, tokenURI) {
    try {
      // Switch to mainnet
      await this.switchToMainnet();

      // Initialize signer
      await this.initSigner();

      // Deploy contract
      const factory = new ethers.ContractFactory(
        SINGLE_EDITION_ABI,
        SINGLE_EDITION_BYTECODE,
        this.signer
      );

      console.log('Deploying SingleEditionNFT...', { name, symbol, tokenURI });
      const contract = await factory.deploy(name, symbol, tokenURI);

      console.log('Waiting for deployment confirmation...');
      const deployTx = contract.deploymentTransaction();
      const txHash = deployTx.hash;

      // Wait for confirmation
      await contract.waitForDeployment();
      const contractAddress = await contract.getAddress();

      console.log('Contract deployed at:', contractAddress);

      return {
        success: true,
        contractAddress,
        txHash
      };
    } catch (error) {
      console.error('Deploy error:', error);

      // User rejected
      if (error.code === 4001 || error.code === 'ACTION_REJECTED') {
        return { success: false, error: 'Transaction rejected by user' };
      }

      // Insufficient funds
      if (error.message?.includes('insufficient funds')) {
        return { success: false, error: 'Insufficient STT for gas fees' };
      }

      return {
        success: false,
        error: error.message || 'Contract deployment failed'
      };
    }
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
