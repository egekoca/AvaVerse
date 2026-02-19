/**
 * NFT Handler
 * Handles NFT minting UI, deploy UI, tab switching and transaction management
 */
import { NFTService } from '../../../services/NFTService.js';
import { NFTDeployService } from '../../../services/NFTDeployService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';
import { QuestService } from '../../../services/QuestService.js';
import { ProfileService } from '../../../services/ProfileService.js';

export class NFTHandler {
  constructor(modal) {
    this.modal = modal;
    this.deployFile = null;
    this._tabListeners = [];
    this._deployListeners = [];
  }

  /**
   * Initialize NFT UI event listeners and load data
   */
  async initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    // Setup tab switching
    this.setupTabListeners();

    // Setup deploy form interactions
    this.setupDeployForm();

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
    // Remove tab listeners
    this._tabListeners.forEach(({ el, handler }) => {
      el.removeEventListener('click', handler);
    });
    this._tabListeners = [];

    // Remove deploy form listeners
    this._deployListeners.forEach(({ el, event, handler }) => {
      el.removeEventListener(event, handler);
    });
    this._deployListeners = [];

    this.deployFile = null;
  }

  /**
   * Setup tab switching between MINT and DEPLOY tabs
   */
  setupTabListeners() {
    const tabs = this.modal.bodyEl?.querySelectorAll('.nft-tab');
    if (!tabs) return;

    tabs.forEach(tab => {
      const handler = () => {
        if (!this.modal.isOpen || this.modal.currentType !== 'MINT') return;

        const targetTab = tab.getAttribute('data-nft-tab');

        // Update tab active states
        tabs.forEach(t => {
          t.classList.remove('active');
          t.style.borderBottomColor = 'transparent';
          t.style.color = 'rgba(255,255,255,0.5)';
        });
        tab.classList.add('active');
        tab.style.borderBottomColor = 'var(--theme-color, #00ffaa)';
        tab.style.color = 'var(--theme-color, #00ffaa)';

        // Toggle content visibility
        const contents = this.modal.bodyEl?.querySelectorAll('.nft-tab-content');
        contents?.forEach(content => {
          const contentTab = content.getAttribute('data-nft-tab-content');
          if (contentTab === targetTab) {
            content.classList.add('active');
          } else {
            content.classList.remove('active');
          }
        });
      };

      tab.addEventListener('click', handler);
      this._tabListeners.push({ el: tab, handler });
    });
  }

  /**
   * Setup deploy form interactions (file upload, drag & drop, preview)
   */
  setupDeployForm() {
    const uploadBox = this.modal.bodyEl?.querySelector('#deploy-upload-box');
    const fileInput = this.modal.bodyEl?.querySelector('#deploy-file-input');
    const previewImg = this.modal.bodyEl?.querySelector('#deploy-preview-img');

    if (!uploadBox || !fileInput) return;

    // Click on upload box triggers file input
    const clickHandler = () => fileInput.click();
    uploadBox.addEventListener('click', clickHandler);
    this._deployListeners.push({ el: uploadBox, event: 'click', handler: clickHandler });

    // File selected
    const changeHandler = (e) => {
      const file = e.target.files[0];
      if (file) this._handleFileSelected(file, uploadBox, previewImg);
    };
    fileInput.addEventListener('change', changeHandler);
    this._deployListeners.push({ el: fileInput, event: 'change', handler: changeHandler });

    // Drag & drop
    const dragOverHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadBox.classList.add('deploy-dragover');
    };
    const dragLeaveHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadBox.classList.remove('deploy-dragover');
    };
    const dropHandler = (e) => {
      e.preventDefault();
      e.stopPropagation();
      uploadBox.classList.remove('deploy-dragover');
      const file = e.dataTransfer?.files[0];
      if (file && file.type.startsWith('image/')) {
        this._handleFileSelected(file, uploadBox, previewImg);
      }
    };

    uploadBox.addEventListener('dragover', dragOverHandler);
    uploadBox.addEventListener('dragleave', dragLeaveHandler);
    uploadBox.addEventListener('drop', dropHandler);
    this._deployListeners.push({ el: uploadBox, event: 'dragover', handler: dragOverHandler });
    this._deployListeners.push({ el: uploadBox, event: 'dragleave', handler: dragLeaveHandler });
    this._deployListeners.push({ el: uploadBox, event: 'drop', handler: dropHandler });

    // Symbol input — force uppercase
    const symbolInput = this.modal.bodyEl?.querySelector('#deploy-symbol');
    if (symbolInput) {
      const inputHandler = (e) => {
        e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      };
      symbolInput.addEventListener('input', inputHandler);
      this._deployListeners.push({ el: symbolInput, event: 'input', handler: inputHandler });
    }
  }

  /**
   * Handle selected file — show preview and store reference
   */
  _handleFileSelected(file, uploadBox, previewImg) {
    this.deployFile = file;

    // Show preview
    const reader = new FileReader();
    reader.onload = (e) => {
      if (previewImg) {
        previewImg.src = e.target.result;
      }
      uploadBox.classList.add('has-image');
    };
    reader.readAsDataURL(file);
  }

  /**
   * Handle NFT Deploy action
   * @param {HTMLElement} button - Deploy button element
   */
  async handleDeploy(button) {
    // Check wallet connection
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      NotificationManager.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    // Get form values
    const nameInput = this.modal.bodyEl?.querySelector('#deploy-name');
    const symbolInput = this.modal.bodyEl?.querySelector('#deploy-symbol');
    const descInput = this.modal.bodyEl?.querySelector('#deploy-description');

    const name = nameInput?.value?.trim();
    const symbol = symbolInput?.value?.trim()?.toUpperCase();
    const description = descInput?.value?.trim() || '';

    // Validate
    if (!this.deployFile) {
      NotificationManager.showMessage('Please upload an image for your NFT.', 'warning');
      return;
    }
    if (!name) {
      NotificationManager.showMessage('Please enter a collection name.', 'warning');
      nameInput?.focus();
      return;
    }
    if (!symbol) {
      NotificationManager.showMessage('Please enter a symbol/ticker.', 'warning');
      symbolInput?.focus();
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    // Show loading state
    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) {
      btnLoader.classList.remove('hidden');
      btnLoader.textContent = 'UPLOADING IMAGE...';
    }
    button.disabled = true;

    try {
      // Step 1: Upload image to IPFS
      const imageResult = await NFTDeployService.uploadImageToIPFS(this.deployFile);
      const imageURI = imageResult.ipfsUri;
      console.log('Image uploaded:', imageURI);

      // Step 2: Upload metadata to IPFS
      if (btnLoader) btnLoader.textContent = 'UPLOADING METADATA...';
      const tokenURI = await NFTDeployService.uploadMetadataToIPFS({
        name,
        description,
        image: imageURI
      });
      console.log('Metadata uploaded:', tokenURI);

      // Step 3: Deploy contract
      if (btnLoader) btnLoader.textContent = 'DEPLOYING CONTRACT...';
      const result = await NFTDeployService.deployContract(name, symbol, tokenURI);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('nft');

        // Show XP popup
        NotificationManager.showXPPopup('NFT DEPLOYED', 100);

        // Show success message
        NotificationManager.showMessage(
          `${name} (${symbol}) deployed successfully!`,
          'success'
        );

        // Show transaction link
        if (result.txHash) {
          NotificationManager.showTxLink(result.txHash);
        }

        // Log quest activity
        if (this.modal.walletAddress) {
          try {
            await QuestService.logActivity(this.modal.walletAddress, 'nft_deploy', {
              contractAddress: result.contractAddress,
              name,
              symbol,
              txHash: result.txHash
            });
          } catch (error) {
            console.error('Failed to log quest activity:', error);
          }
        }

        // Update deploy UI — show NFT token link
        this._showDeploySuccess(result.contractAddress, result.txHash);

        // Reset button to success state
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.textContent = 'DEPLOYED ✓';
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = true;
        button.style.opacity = '0.7';

      } else {
        NotificationManager.showMessage(
          result.error || 'Failed to deploy NFT contract',
          'error'
        );
        // Reset button
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.textContent = originalText;
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = false;
      }
    } catch (error) {
      console.error('NFT deploy error:', error);

      let errorMessage = 'Failed to deploy NFT';
      if (error.message) {
        errorMessage = error.message;
      }

      NotificationManager.showMessage(errorMessage, 'error');

      // Reset button
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.textContent = originalText;
      }
      if (btnLoader) btnLoader.classList.add('hidden');
      button.disabled = false;
    }
  }

  /**
   * Show deploy success info in the status box
   */
  _showDeploySuccess(contractAddress, txHash) {
    const statusEl = this.modal.bodyEl?.querySelector('#deploy-status');
    const addressEl = this.modal.bodyEl?.querySelector('#deploy-contract-address');

    if (statusEl && addressEl) {
      const tokenUrl = NFTDeployService.getExplorerTokenUrl(contractAddress, 1);
      addressEl.innerHTML = `<a href="${tokenUrl}" target="_blank" rel="noopener noreferrer" style="color: #00ffff;">View NFT on Explorer ↗</a>`;
      statusEl.classList.add('visible');
    }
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
