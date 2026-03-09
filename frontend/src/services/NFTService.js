/**
 * NFT Service
 * Handles NFT minting and metadata retrieval from SomiVerse NFT contract
 * 
 * @class NFTService
 * @description Service for interacting with the SomiVerse NFT contract on Somnia Mainnet.
 * Supports minting NFTs, retrieving metadata, and querying user NFT balances.
 * 
 * @example
 * ```javascript
 * await NFTService.switchToMainnet();
 * const result = await NFTService.mintNFT(walletAddress);
 * const metadata = await NFTService.getNFTMetadata(tokenId);
 * ```
 */
import { ethers } from 'ethers';
import { NFT_CONFIG, NFT_CONTRACT_ABI, getNFTConfig } from '../config/nft.config.js';
import { SwapService } from './SwapService.js';

class NFTServiceClass {
  constructor() {
    this.contract = null;
    this.provider = null;
    this.signer = null;
  }

  /**
   * Get browser provider (MetaMask)
   * @returns {ethers.BrowserProvider|null}
   */
  getBrowserProvider() {
    if (!window.ethereum) return null;
    return new ethers.BrowserProvider(window.ethereum);
  }

  /**
   * Switch to Somnia Mainnet
   * @returns {Promise<void>}
   * @throws {Error} If wallet is not detected or network switch fails
   */
  async switchToMainnet() {
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }

    const config = getNFTConfig();
    const browserProvider = this.getBrowserProvider();
    
    if (browserProvider) {
      const network = await browserProvider.getNetwork();
      if (network.chainId !== BigInt(config.chainId)) {
        try {
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: `0x${config.chainId.toString(16)}` }],
          });
        } catch (switchError) {
          if (switchError.code === 4902) {
            // Chain not added, add it
            await window.ethereum.request({
              method: 'wallet_addEthereumChain',
              params: [{
                chainId: `0x${config.chainId.toString(16)}`,
                chainName: config.network,
                rpcUrls: [config.rpcUrl],
                nativeCurrency: {
                  name: 'SOMI',
                  symbol: 'SOMI',
                  decimals: 18
                },
                blockExplorerUrls: [config.explorer]
              }]
            });
          } else {
            throw new Error('Please switch to Avalanche C-Chain in your wallet');
          }
        }
      }
    }
  }

  /**
   * Initialize contract connection
   * @returns {Promise<void>}
   */
  async init() {
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }

    const config = getNFTConfig();
    
    // Check if contract address is set
    if (!config.contractAddress || config.contractAddress === '0x0000000000000000000000000000000000000000') {
      throw new Error('NFT contract address not configured in nft.config.js');
    }

    // Switch to mainnet
    await this.switchToMainnet();

    // Get provider and signer
    this.provider = this.getBrowserProvider();
    if (!this.provider) {
      throw new Error('Failed to get provider');
    }

    this.signer = await this.provider.getSigner();

    // Create contract instance
    this.contract = new ethers.Contract(
      config.contractAddress,
      NFT_CONTRACT_ABI,
      this.signer
    );
  }

  /**
   * Get connected wallet address
   * @returns {Promise<string|null>}
   */
  async getWalletAddress() {
    if (!window.ethereum) return null;
    
    try {
      const provider = this.getBrowserProvider();
      if (!provider) return null;
      
      const signer = await provider.getSigner();
      return await signer.getAddress();
    } catch (error) {
      return null;
    }
  }

  /**
   * Mint a new NFT
   * @param {string} toAddress - Address to mint the NFT to (default: connected wallet)
   * @returns {Promise<{success: boolean, tokenId?: string, txHash?: string, error?: string}>}
   */
  async mintNFT(toAddress = null) {
    try {
      // Initialize if needed
      if (!this.contract) {
        await this.init();
      }

      // Get recipient address
      const recipient = toAddress || await this.getWalletAddress();
      if (!recipient) {
        throw new Error('No wallet connected');
      }

      console.log(`Minting NFT to ${recipient}...`);

      // Call mint function
      const tx = await this.contract.mint(recipient);
      console.log(`Transaction sent: ${tx.hash}`);

      // Wait for confirmation
      const receipt = await tx.wait();
      
      if (receipt.status !== 1) {
        throw new Error('Transaction failed');
      }

      // Get minted token ID from event
      const mintEvent = receipt.logs.find(log => {
        try {
          const parsed = this.contract.interface.parseLog(log);
          return parsed && parsed.name === 'NFTMinted';
        } catch {
          return false;
        }
      });

      let tokenId = null;
      if (mintEvent) {
        const parsed = this.contract.interface.parseLog(mintEvent);
        tokenId = parsed.args.tokenId.toString();
      } else {
        // Fallback: get total supply (last minted token)
        const totalSupply = await this.contract.totalSupply();
        tokenId = totalSupply.toString();
      }

      console.log(`NFT minted successfully! Token ID: ${tokenId}`);

      return {
        success: true,
        tokenId,
        txHash: receipt.hash
      };
    } catch (error) {
      console.error('NFT mint error:', error);
      return {
        success: false,
        error: error.message || 'Failed to mint NFT'
      };
    }
  }

  /**
   * Get NFT metadata
   * @param {string|number} tokenId - Token ID
   * @returns {Promise<{name: string, image: string, description: string, attributes: string[]}|null>}
   */
  async getNFTMetadata(tokenId) {
    try {
      if (!this.contract) {
        await this.init();
      }

      const metadata = await this.contract.getMetadata(tokenId);
      
      return {
        name: metadata.name,
        image: metadata.image,
        description: metadata.description,
        attributes: metadata.attributes
      };
    } catch (error) {
      console.error('Error getting NFT metadata:', error);
      return null;
    }
  }

  /**
   * Get token URI (JSON metadata)
   * @param {string|number} tokenId - Token ID
   * @returns {Promise<string|null>}
   */
  async getTokenURI(tokenId) {
    try {
      if (!this.contract) {
        await this.init();
      }

      return await this.contract.tokenURI(tokenId);
    } catch (error) {
      console.error('Error getting token URI:', error);
      return null;
    }
  }

  /**
   * Get user's NFT balance
   * @param {string} address - Wallet address
   * @returns {Promise<number>}
   */
  async getBalance(address) {
    try {
      if (!this.contract) {
        await this.init();
      }

      const balance = await this.contract.balanceOf(address);
      return parseInt(balance.toString());
    } catch (error) {
      console.error('Error getting balance:', error);
      return 0;
    }
  }

  /**
   * Get user's NFT token IDs
   * @param {string} address - Wallet address
   * @returns {Promise<string[]>}
   */
  async getUserNFTs(address) {
    try {
      if (!this.contract) {
        await this.init();
      }

      const balance = await this.getBalance(address);
      const tokenIds = [];

      // Note: This requires ERC721Enumerable extension
      // If not available, we'll need to use events or indexing
      for (let i = 0; i < balance; i++) {
        try {
          const tokenId = await this.contract.tokenOfOwnerByIndex(address, i);
          tokenIds.push(tokenId.toString());
        } catch (error) {
          // If tokenOfOwnerByIndex is not available, break
          console.warn('tokenOfOwnerByIndex not available, using alternative method');
          break;
        }
      }

      // Alternative: Get all NFTs by checking ownership (less efficient)
      if (tokenIds.length === 0) {
        const totalSupply = await this.getTotalSupply();
        for (let i = 1; i <= totalSupply; i++) {
          try {
            const owner = await this.contract.ownerOf(i);
            if (owner.toLowerCase() === address.toLowerCase()) {
              tokenIds.push(i.toString());
            }
          } catch {
            // Token doesn't exist, skip
            continue;
          }
        }
      }

      return tokenIds;
    } catch (error) {
      console.error('Error getting user NFTs:', error);
      return [];
    }
  }

  /**
   * Get total supply
   * @returns {Promise<number>}
   */
  async getTotalSupply() {
    try {
      if (!this.contract) {
        await this.init();
      }

      const supply = await this.contract.totalSupply();
      return parseInt(supply.toString());
    } catch (error) {
      console.error('Error getting total supply:', error);
      return 0;
    }
  }

  /**
   * Get max supply
   * @returns {Promise<number>}
   */
  async getMaxSupply() {
    try {
      if (!this.contract) {
        await this.init();
      }

      const maxSupply = await this.contract.maxSupply();
      return parseInt(maxSupply.toString());
    } catch (error) {
      console.error('Error getting max supply:', error);
      return 0;
    }
  }

  /**
   * Get NFT owner
   * @param {string|number} tokenId - Token ID
   * @returns {Promise<string|null>}
   */
  async getOwner(tokenId) {
    try {
      if (!this.contract) {
        await this.init();
      }

      return await this.contract.ownerOf(tokenId);
    } catch (error) {
      console.error('Error getting owner:', error);
      return null;
    }
  }

  /**
   * Check if address has already minted
   * @param {string} address - Wallet address
   * @returns {Promise<boolean>}
   */
  async hasMinted(address) {
    try {
      if (!this.contract) {
        await this.init();
      }

      return await this.contract.hasMinted(address);
    } catch (error) {
      console.error('Error checking mint status:', error);
      return false;
    }
  }
}

// Singleton instance
export const NFTService = new NFTServiceClass();
export default NFTService;
