/**
 * NFT Handler
 * Handles NFT minting UI and transaction management
 */
import { NFTService } from '../../../services/NFTService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';
import { QuestService } from '../../../services/QuestService.js';
import { ProfileService } from '../../../services/ProfileService.js';

export class NFTHandler {
  constructor(modal) {
    this.modal = modal;
  }

  /**
   * Initialize NFT UI event listeners and load data
   */
  async initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    // Load basic data (profile only, no blockchain calls)
    // Use requestIdleCallback or setTimeout to not block render loop
    if (window.requestIdleCallback) {
      requestIdleCallback(() => {
        this.loadBasicData().catch(error => {
          console.warn('Error loading basic NFT data:', error);
        });
      }, { timeout: 1000 });
    } else {
      setTimeout(() => {
        this.loadBasicData().catch(error => {
          console.warn('Error loading basic NFT data:', error);
        });
      }, 500);
    }
    
    // Mint button handler is handled in Modal.js via data-action="mint"
  }

  /**
   * Load basic NFT data (supply and profile)
   */
  async loadBasicData() {
    // Check if modal is still open
    if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
      return;
    }

    try {
      // Load supply (initialize contract if needed, but only for reading)
      await this.loadSupply();

      // Check user eligibility using profile API
      if (this.modal.walletAddress) {
        await this.checkEligibilityBasic();
      }
    } catch (error) {
      console.warn('Error loading basic NFT data:', error);
    }
  }

  /**
   * Load NFT supply from blockchain
   */
  async loadSupply() {
    // Check if modal is still open
    if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
      return;
    }

    try {
      const { getNFTConfig } = await import('../../../config/nft.config.js');
      const config = getNFTConfig();
      
      // Check if contract address is set
      if (!config.contractAddress || config.contractAddress === '0x0000000000000000000000000000000000000000') {
        const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
        if (supplyElement) {
          supplyElement.textContent = 'Not configured';
        }
        return;
      }

      // Initialize contract if not already initialized
      if (!NFTService.contract) {
        await NFTService.init();
      }

      // Check again if modal is still open
      if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
        return;
      }

      // Load supply
      const totalSupply = await NFTService.getTotalSupply();
      const maxSupply = await NFTService.getMaxSupply();
      
      // Check again if modal is still open
      if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
        return;
      }

      const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
      if (supplyElement) {
        const supplyText = maxSupply > 0 
          ? `${totalSupply} / ${maxSupply}`
          : `${totalSupply} minted`;
        supplyElement.textContent = supplyText;
      }
    } catch (error) {
      console.warn('Failed to load supply:', error);
      const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
      if (supplyElement) {
        supplyElement.textContent = 'Error loading';
      }
    }
  }

  /**
   * Check user eligibility using profile API only (no blockchain calls)
   * This is lightweight and won't block the render loop
   */
  async checkEligibilityBasic() {
    // Check if modal is still open
    if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
      return;
    }

    try {
      // Only check profile level (API call, not blockchain)
      const profile = await ProfileService.getProfile(this.modal.walletAddress);
      
      // Check again if modal is still open
      if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
        return;
      }

      const mintButton = this.modal.bodyEl?.querySelector('[data-action="mint"]');
      const requirementMessage = this.modal.bodyEl?.querySelector('.mint-requirement-message');
      
      if (!mintButton) return;

      if (!profile || !profile.level || profile.level < 3) {
        // Level too low
        const btnText = mintButton.querySelector('.btn-text');
        if (btnText) {
          btnText.textContent = 'LEVEL 3 REQUIRED';
        }
        mintButton.disabled = true;
        
        if (requirementMessage) {
          requirementMessage.style.display = 'block';
          requirementMessage.innerHTML = `<div style="font-size: 0.85em; color: #ff6666; font-family: 'Courier New', monospace;">Level 3 required (Current: ${profile?.level || 0})</div>`;
        }
      } else {
        // Level OK - check if already minted
        // Contract should be initialized from loadSupply()
        if (NFTService.contract) {
          try {
            const alreadyMinted = await NFTService.hasMinted(this.modal.walletAddress);
            
            // Check again if modal is still open
            if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
              return;
            }
            
            if (alreadyMinted) {
              const btnText = mintButton.querySelector('.btn-text');
              if (btnText) {
                btnText.textContent = 'ALREADY MINTED';
              }
              mintButton.disabled = true;
              mintButton.style.opacity = '0.5';
              mintButton.style.cursor = 'not-allowed';
              
              if (requirementMessage) {
                requirementMessage.style.display = 'block';
                requirementMessage.innerHTML = '<div style="font-size: 0.85em; color: #ff6666; font-family: \'Courier New\', monospace;">Already minted (1 per address)</div>';
              }
              return;
            }
          } catch (error) {
            // Silently fail - will be checked on mint button click
            console.warn('Error checking mint status:', error);
          }
        }
        
        // Can mint
        const btnText = mintButton.querySelector('.btn-text');
        if (btnText) {
          btnText.textContent = 'MINT NFT';
        }
        mintButton.disabled = false;
        mintButton.style.opacity = '1';
        mintButton.style.cursor = 'pointer';
        
        if (requirementMessage) {
          requirementMessage.style.display = 'none';
        }
      }
    } catch (error) {
      console.warn('Error checking basic eligibility:', error);
    }
  }

  /**
   * Handle NFT mint action
   * @param {HTMLElement} button - Mint button element
   */
  async handleMint(button) {
    // Check wallet connection
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      NotificationManager.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    // Show loading state
    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    try {
      // Check user level (minimum level 3 required)
      const profile = await ProfileService.getProfile(this.modal.walletAddress);
      if (!profile || !profile.level || profile.level < 3) {
        NotificationManager.showMessage(
          'Minimum level 3 required to mint NFT. Keep playing to level up!',
          'error'
        );
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.textContent = originalText;
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = false;
        return;
      }

      // Initialize NFT service (only when user clicks mint)
      await NFTService.init();

      // Check if user has already minted
      const alreadyMinted = await NFTService.hasMinted(this.modal.walletAddress);
      if (alreadyMinted) {
        NotificationManager.showMessage(
          'You have already minted an NFT. Each address can only mint once.',
          'error'
        );
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.textContent = originalText;
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = false;
        return;
      }

      // Mint NFT
      const result = await NFTService.mintNFT(this.modal.walletAddress);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('nft');

        // Show XP popup
        NotificationManager.showXPPopup('NFT MINTED', 150);

        // Get NFT metadata for display
        let nftName = 'NFT';
        let nftId = result.tokenId;
        
        try {
          const metadata = await NFTService.getNFTMetadata(result.tokenId);
          if (metadata) {
            nftName = metadata.name;
          }
        } catch (error) {
          console.warn('Failed to fetch NFT metadata:', error);
        }

        // Show success message
        NotificationManager.showMessage(
          `${nftName} minted successfully!`,
          'success'
        );

        // Show transaction link
        if (result.txHash) {
          NotificationManager.showTxLink(result.txHash);
        }

        // Log quest activity for SomniaQuest
        if (this.modal.walletAddress) {
          try {
            await QuestService.logActivity(this.modal.walletAddress, 'nft_mint', {
              nftId: nftId,
              nftName: nftName,
              txHash: result.txHash
            });
          } catch (error) {
            console.error('Failed to log quest activity:', error);
          }
        }

        // Update profile stats
        try {
          await ProfileService.updateStats(this.modal.walletAddress, 'nftsMinted', 1);
        } catch (error) {
          console.error('Failed to update profile stats:', error);
        }

        // Refresh domain name in header after mint
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }

        // Dispatch NFT minted event for other components
        window.dispatchEvent(new CustomEvent('nftMinted', {
          detail: {
            tokenId: nftId,
            nftName: nftName,
            txHash: result.txHash,
            walletAddress: this.modal.walletAddress
          }
        }));

        // Update modal UI without full refresh (lightweight update)
        await this.updateMintUI();

      } else {
        // Show error message
        NotificationManager.showMessage(
          result.error || 'Failed to mint NFT',
          'error'
        );
      }

    } catch (error) {
      console.error('NFT mint error:', error);
      
      let errorMessage = 'Failed to mint NFT';
      if (error.message) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      }

      NotificationManager.showMessage(errorMessage, 'error');
    } finally {
      // Reset button state
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.textContent = originalText;
      }
      if (btnLoader) btnLoader.classList.add('hidden');
      button.disabled = false;
    }
  }

  /**
   * Cleanup event listeners
   */
  cleanup() {
    // Remove any event listeners if needed
    // Currently, mint button is handled via data-action in Modal.js
  }

  /**
   * Update mint UI after successful mint (lightweight update)
   * Only updates necessary elements without recreating entire modal
   */
  async updateMintUI() {
    try {
      // Update button to show "ALREADY MINTED" immediately (no async calls)
      const mintButton = this.modal.bodyEl?.querySelector('[data-action="mint"]');
      if (mintButton) {
        const btnText = mintButton.querySelector('.btn-text');
        if (btnText) {
          btnText.textContent = 'ALREADY MINTED';
        }
        mintButton.disabled = true;
        mintButton.style.opacity = '0.5';
        mintButton.style.cursor = 'not-allowed';
      }

      // Show requirement message
      const requirementMessage = this.modal.bodyEl?.querySelector('.mint-requirement-message');
      if (requirementMessage) {
        requirementMessage.style.display = 'block';
        requirementMessage.innerHTML = '<div style="font-size: 0.85em; color: #ff6666; font-family: \'Courier New\', monospace;">Already minted (1 per address)</div>';
      }

      // Update supply number (contract is already initialized after mint)
      if (NFTService.contract) {
        try {
          const totalSupply = await NFTService.getTotalSupply();
          const maxSupply = await NFTService.getMaxSupply();
          const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
          if (supplyElement) {
            const supplyText = maxSupply > 0 
              ? `${totalSupply} / ${maxSupply}`
              : `${totalSupply} minted`;
            supplyElement.textContent = supplyText;
          }
        } catch (error) {
          console.warn('Failed to update supply:', error);
        }
      }
    } catch (error) {
      console.error('Error updating mint UI:', error);
    }
  }

  /**
   * Refresh NFT content (if needed)
   */
  async refreshContent() {
    // Lightweight update only
    await this.updateMintUI();
  }
}
