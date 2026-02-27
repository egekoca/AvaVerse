/**
 * NFT Handler
 * Handles NFT minting UI, deploy UI (multi-edition), browse/mint tab,
 * tab switching and transaction management
 */
import { NFTService } from '../../../services/NFTService.js';
import { NFTDeployService } from '../../../services/NFTDeployService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';
import { QuestService } from '../../../services/QuestService.js';
import { ProfileService } from '../../../services/ProfileService.js';
import { EDITION_TYPES, FACTORY_CONTRACT_ADDRESS } from '../../../config/nft-deploy.config.js';

export class NFTHandler {
  constructor(modal) {
    this.modal = modal;
    this.deployFile = null;
    this._tabListeners = [];
    this._deployListeners = [];

    // Deploy form state
    this._editionType = EDITION_TYPES.SINGLE; // 0
    this._isPaid = false;

    // Browse state
    this._browseOffset = 0;
    this._browseLimit = 10;
    this._browseTotal = 0;
    this._browseLoaded = false;
    this._browseCollections = [];
    this._browseFilter = 'all'; // 'all' | 'my'
    this._browseSearchQuery = '';
    this._searchDebounceTimer = null;
  }

  /**
   * Initialize NFT UI event listeners and load data
   */
  async initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    // Fix deploy/mint button state in case of race condition
    // (walletConnected event may have fired before content was generated)
    if (this.modal.walletAddress) {
      this.modal.refreshNFTButtons(true);
    }

    // Setup tab switching
    this.setupTabListeners();

    // Setup deploy form interactions
    this.setupDeployForm();

    // Setup edition type selector
    this.setupEditionTypeSelector();

    // Setup price toggle
    this.setupPriceToggle();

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
    this._browseLoaded = false;
    this._browseCollections = [];
    this._browseOffset = 0;
    this._browseFilter = 'all';
  }

  /**
   * Setup tab switching between MINT, DEPLOY, and BROWSE tabs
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

        // Lazy-load browse tab on first switch
        if (targetTab === 'browse') {
          if (!this._browseLoaded) {
            this.loadBrowseCollections();
          }
          this._setupBrowseFilterListeners();
          this._setupBrowseSearchListener();
        }
      };

      tab.addEventListener('click', handler);
      this._tabListeners.push({ el: tab, handler });
    });
  }

  // ─── Edition Type Selector ───

  /**
   * Setup edition type button group
   */
  setupEditionTypeSelector() {
    const buttons = this.modal.bodyEl?.querySelectorAll('.edition-type-btn');
    if (!buttons) return;

    buttons.forEach(btn => {
      const handler = () => {
        const editionType = parseInt(btn.getAttribute('data-edition'));
        this._editionType = editionType;

        // Update active state
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Show/hide max supply input
        const maxSupplyGroup = this.modal.bodyEl?.querySelector('#max-supply-group');
        if (maxSupplyGroup) {
          maxSupplyGroup.style.display = editionType === EDITION_TYPES.LIMITED ? 'block' : 'none';
        }

        // Update info row
        const typeLabel = this.modal.bodyEl?.querySelector('#deploy-type-label');
        if (typeLabel) {
          if (editionType === EDITION_TYPES.SINGLE) {
            typeLabel.textContent = 'SINGLE EDITION (1/1)';
          } else if (editionType === EDITION_TYPES.LIMITED) {
            const maxInput = this.modal.bodyEl?.querySelector('#deploy-max-supply');
            const val = maxInput?.value || '?';
            typeLabel.textContent = `LIMITED EDITION (${val})`;
          } else {
            typeLabel.textContent = 'OPEN EDITION (∞)';
          }
        }

        // Hide price toggle for single edition (deployer gets it free)
        const priceToggleGroup = this.modal.bodyEl?.querySelector('#price-toggle-group');
        const priceInputGroup = this.modal.bodyEl?.querySelector('#price-input-group');
        if (priceToggleGroup) {
          priceToggleGroup.style.display = editionType === EDITION_TYPES.SINGLE ? 'none' : 'block';
        }
        if (priceInputGroup && editionType === EDITION_TYPES.SINGLE) {
          priceInputGroup.style.display = 'none';
          this._isPaid = false;
        }
        this._updatePriceLabel();
      };

      btn.addEventListener('click', handler);
      this._deployListeners.push({ el: btn, event: 'click', handler });
    });

    // Live update for max supply input
    const maxSupplyInput = this.modal.bodyEl?.querySelector('#deploy-max-supply');
    if (maxSupplyInput) {
      const handler = () => {
        if (this._editionType === EDITION_TYPES.LIMITED) {
          const typeLabel = this.modal.bodyEl?.querySelector('#deploy-type-label');
          if (typeLabel) {
            typeLabel.textContent = `LIMITED EDITION (${maxSupplyInput.value || '?'})`;
          }
        }
      };
      maxSupplyInput.addEventListener('input', handler);
      this._deployListeners.push({ el: maxSupplyInput, event: 'input', handler });
    }
  }

  // ─── Price Toggle ───

  /**
   * Setup price free/paid toggle
   */
  setupPriceToggle() {
    const buttons = this.modal.bodyEl?.querySelectorAll('.price-toggle-btn');
    if (!buttons) return;

    buttons.forEach(btn => {
      const handler = () => {
        const isPaid = btn.getAttribute('data-price') === 'paid';
        this._isPaid = isPaid;

        // Update active state
        buttons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Show/hide price input
        const priceInputGroup = this.modal.bodyEl?.querySelector('#price-input-group');
        if (priceInputGroup) {
          priceInputGroup.style.display = isPaid ? 'block' : 'none';
        }

        this._updatePriceLabel();
      };

      btn.addEventListener('click', handler);
      this._deployListeners.push({ el: btn, event: 'click', handler });
    });

    // Live update price label
    const priceInput = this.modal.bodyEl?.querySelector('#deploy-mint-price');
    if (priceInput) {
      const handler = () => this._updatePriceLabel();
      priceInput.addEventListener('input', handler);
      this._deployListeners.push({ el: priceInput, event: 'input', handler });
    }
  }

  /**
   * Update the price info row label
   */
  _updatePriceLabel() {
    const priceLabel = this.modal.bodyEl?.querySelector('#deploy-price-label');
    if (!priceLabel) return;

    if (this._editionType === EDITION_TYPES.SINGLE || !this._isPaid) {
      priceLabel.textContent = 'FREE (Gas Only)';
    } else {
      const priceInput = this.modal.bodyEl?.querySelector('#deploy-mint-price');
      const val = priceInput?.value || '0';
      priceLabel.textContent = `${val} SOMI + Gas`;
    }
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
   * Handle NFT Deploy action (multi-edition support)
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
    const maxSupplyInput = this.modal.bodyEl?.querySelector('#deploy-max-supply');
    const mintPriceInput = this.modal.bodyEl?.querySelector('#deploy-mint-price');

    const name = nameInput?.value?.trim();
    const symbol = symbolInput?.value?.trim()?.toUpperCase();
    const description = descInput?.value?.trim() || '';
    const editionType = this._editionType;

    // Max supply
    let maxSupply = 0;
    if (editionType === EDITION_TYPES.LIMITED) {
      maxSupply = parseInt(maxSupplyInput?.value) || 0;
    }

    // Mint price (in ether string)
    let mintPriceEther = '0';
    if (editionType !== EDITION_TYPES.SINGLE && this._isPaid) {
      mintPriceEther = mintPriceInput?.value || '0';
    }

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
    if (editionType === EDITION_TYPES.LIMITED && maxSupply < 2) {
      NotificationManager.showMessage('Limited edition requires max supply of at least 2.', 'warning');
      maxSupplyInput?.focus();
      return;
    }
    if (this._isPaid && (parseFloat(mintPriceEther) <= 0 || isNaN(parseFloat(mintPriceEther)))) {
      NotificationManager.showMessage('Please enter a valid mint price.', 'warning');
      mintPriceInput?.focus();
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
        image: imageURI,
        editionType,
        maxSupply,
        mintPrice: parseFloat(mintPriceEther)
      });
      console.log('Metadata uploaded:', tokenURI);

      // Step 3: Deploy contract via factory
      if (btnLoader) btnLoader.textContent = 'DEPLOYING CONTRACT...';
      const result = await NFTDeployService.deployContract(
        name, symbol, tokenURI,
        editionType, maxSupply, mintPriceEther
      );

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('nft');

        // Show XP popup
        NotificationManager.showXPPopup('NFT DEPLOYED', 100);

        // Edition type label
        const typeLabels = ['Single (1/1)', `Limited (${maxSupply})`, 'Open Edition'];
        const editionLabel = typeLabels[editionType] || 'NFT';

        // Show success message
        NotificationManager.showMessage(
          `${name} (${symbol}) — ${editionLabel} deployed!`,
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
              editionType,
              maxSupply,
              mintPrice: mintPriceEther,
              txHash: result.txHash
            });
          } catch (error) {
            console.error('Failed to log quest activity:', error);
          }
        }

        // Update deploy UI — show NFT token link
        this._showDeploySuccess(result.contractAddress, result.txHash, editionType);

        // Reset button to success state
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.textContent = 'DEPLOYED ✓';
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = true;
        button.style.opacity = '0.7';

        // Invalidate browse cache so new collection shows up
        this._browseLoaded = false;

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
  _showDeploySuccess(contractAddress, txHash, editionType) {
    const statusEl = this.modal.bodyEl?.querySelector('#deploy-status');
    const addressEl = this.modal.bodyEl?.querySelector('#deploy-contract-address');

    if (statusEl && addressEl) {
      const explorerUrl = NFTDeployService.getExplorerContractUrl(contractAddress);
      let linkText = 'View NFT on Explorer ↗';
      if (editionType !== EDITION_TYPES.SINGLE) {
        linkText = 'View Collection on Explorer ↗';
      }
      addressEl.innerHTML = `<a href="${explorerUrl}" target="_blank" rel="noopener noreferrer" style="color: #00ffff;">${linkText}</a>`;
      statusEl.classList.add('visible');
    }
  }

  // ─── BROWSE / MINT TAB ───

  /**
   * Setup browse filter (ALL / MY NFTs) button listeners
   */
  _setupBrowseFilterListeners() {
    const buttons = this.modal.bodyEl?.querySelectorAll('[data-browse-filter]:not([data-bound])');
    if (!buttons) return;

    buttons.forEach(btn => {
      btn.setAttribute('data-bound', 'true');
      const handler = () => {
        const filter = btn.getAttribute('data-browse-filter');
        if (filter === this._browseFilter) return;

        this._browseFilter = filter;

        // Clear search when switching filter
        const searchInput = this.modal.bodyEl?.querySelector('#browse-search-input');
        const searchClear = this.modal.bodyEl?.querySelector('#browse-search-clear');
        if (searchInput) { searchInput.value = ''; }
        if (searchClear) { searchClear.style.display = 'none'; }
        this._browseSearchQuery = '';

        // Update active state
        const allBtns = this.modal.bodyEl?.querySelectorAll('[data-browse-filter]');
        allBtns?.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        // Reset and reload
        this._browseOffset = 0;
        this._browseCollections = [];
        this._browseLoaded = false;
        this.loadBrowseCollections();
      };
      btn.addEventListener('click', handler);
      this._deployListeners.push({ el: btn, event: 'click', handler });
    });
  }

  /**
   * Setup search input listener for filtering by name
   */
  _setupBrowseSearchListener() {
    const input = this.modal.bodyEl?.querySelector('#browse-search-input');
    const clearBtn = this.modal.bodyEl?.querySelector('#browse-search-clear');
    if (!input) return;

    const inputHandler = () => {
      const query = input.value.trim();
      clearBtn.style.display = query ? 'block' : 'none';

      clearTimeout(this._searchDebounceTimer);
      this._searchDebounceTimer = setTimeout(() => {
        this._browseSearchQuery = query.toLowerCase();
        this._filterBrowseBySearch();
      }, 250);
    };
    input.addEventListener('input', inputHandler);
    this._deployListeners.push({ el: input, event: 'input', handler: inputHandler });

    if (clearBtn) {
      const clearHandler = () => {
        input.value = '';
        clearBtn.style.display = 'none';
        this._browseSearchQuery = '';
        this._filterBrowseBySearch();
        input.focus();
      };
      clearBtn.addEventListener('click', clearHandler);
      this._deployListeners.push({ el: clearBtn, event: 'click', handler: clearHandler });
    }
  }

  /**
   * Filter currently rendered browse cards by search query (client-side)
   */
  _filterBrowseBySearch() {
    const container = this.modal.bodyEl?.querySelector('#browse-collections');
    if (!container) return;

    const cards = container.querySelectorAll('.browse-card');
    let visibleCount = 0;

    cards.forEach(card => {
      const nameEl = card.querySelector('.browse-card-name');
      const name = (nameEl?.textContent || '').toLowerCase();

      if (!this._browseSearchQuery || name.includes(this._browseSearchQuery)) {
        card.style.display = '';
        visibleCount++;
      } else {
        card.style.display = 'none';
      }
    });

    // Show/hide empty state for search
    let emptyEl = container.querySelector('.browse-search-empty');
    if (visibleCount === 0 && this._browseSearchQuery && cards.length > 0) {
      if (!emptyEl) {
        emptyEl = document.createElement('div');
        emptyEl.className = 'browse-empty browse-search-empty';
        container.appendChild(emptyEl);
      }
      emptyEl.textContent = `No collections matching "${this._browseSearchQuery}"`;
      emptyEl.style.display = '';
    } else if (emptyEl) {
      emptyEl.style.display = 'none';
    }
  }

  /**
   * Load collections for the browse tab
   */
  async loadBrowseCollections() {
    const container = this.modal.bodyEl?.querySelector('#browse-collections');
    if (!container) return;

    // Check if factory is configured
    if (!FACTORY_CONTRACT_ADDRESS || FACTORY_CONTRACT_ADDRESS === '0x0000000000000000000000000000000000000000') {
      container.innerHTML = '<div class="browse-empty">NFT Factory not deployed yet.<br>Deploy collections from the DEPLOY tab first.</div>';
      this._browseLoaded = true;
      return;
    }

    container.innerHTML = '<div style="text-align: center; padding: 40px 0; color: rgba(255,255,255,0.5); font-family: \'Courier New\', monospace;">Loading collections...</div>';

    try {
      let collections, total;

      if (this._browseFilter === 'my') {
        // MY NFTs — filter by wallet
        if (!this.modal.walletAddress) {
          container.innerHTML = '<div class="browse-empty">Connect your wallet to see your NFTs.</div>';
          this._browseLoaded = true;
          return;
        }
        const result = await NFTDeployService.getMyCollections(this.modal.walletAddress);
        collections = result.collections;
        total = result.total;
      } else {
        // ALL — global list
        const result = await NFTDeployService.getCollections(this._browseOffset, this._browseLimit);
        collections = result.collections;
        total = result.total;
      }

      this._browseTotal = total;
      this._browseCollections = collections;
      this._browseLoaded = true;

      if (collections.length === 0) {
        const emptyMsg = this._browseFilter === 'my'
          ? 'You haven\'t deployed any collections yet.<br>Go to the DEPLOY tab to create one!'
          : 'No collections deployed yet.<br>Be the first! Go to the DEPLOY tab.';
        container.innerHTML = `<div class="browse-empty">${emptyMsg}</div>`;
        return;
      }

      // Render collection cards
      await this._renderBrowseCards(container, collections, false);

      // Show/hide load more button (only for ALL mode)
      this._updateLoadMoreButton();

    } catch (error) {
      console.error('Failed to load collections:', error);
      container.innerHTML = '<div class="browse-empty">Failed to load collections.<br>Please try again later.</div>';
    }
  }

  /**
   * Load more collections (next page)
   */
  async loadMoreCollections() {
    this._browseOffset += this._browseLimit;

    try {
      const { collections } = await NFTDeployService.getCollections(this._browseOffset, this._browseLimit);
      this._browseCollections.push(...collections);

      const container = this.modal.bodyEl?.querySelector('#browse-collections');
      if (container) {
        await this._renderBrowseCards(container, collections, true);
      }

      this._updateLoadMoreButton();

    } catch (error) {
      console.error('Failed to load more collections:', error);
      NotificationManager.showMessage('Failed to load more collections', 'error');
    }
  }

  /**
   * Render collection cards into container
   */
  async _renderBrowseCards(container, collections, append) {
    const cards = [];

    for (const col of collections) {
      // Fetch metadata for image
      let imageUrl = '';
      let metaName = col.name;
      try {
        const metadata = await NFTDeployService.fetchMetadata(col.tokenURI);
        if (metadata.image) {
          imageUrl = NFTDeployService.getImageUrl(metadata.image);
        }
        if (metadata.name) {
          metaName = metadata.name;
        }
      } catch {
        // Use defaults
      }

      // Fetch live supply
      let totalSupply = 0;
      let isSoldOut = false;
      try {
        const details = await NFTDeployService.getEditionDetails(col.contractAddress);
        totalSupply = details.totalSupply;
        if (col.editionType === EDITION_TYPES.LIMITED && totalSupply >= col.maxSupply) {
          isSoldOut = true;
        }
      } catch {
        // Use defaults
      }

      // Edition badge
      const badgeClass = col.editionType === 0 ? 'single' : col.editionType === 1 ? 'limited' : 'open';
      const badgeText = col.editionType === 0 ? '1/1' : col.editionType === 1 ? 'LIMITED' : 'OPEN';

      // Supply text
      let supplyText = `${totalSupply} minted`;
      if (col.editionType === EDITION_TYPES.LIMITED) {
        supplyText = `${totalSupply} / ${col.maxSupply}`;
      }

      // Price
      const priceText = col.mintPriceEther === '0.0' || col.mintPriceEther === '0' ? 'FREE' : `${col.mintPriceEther} SOMI`;

      // Deployer address (shortened)
      const deployer = col.deployer ? `${col.deployer.slice(0, 6)}...${col.deployer.slice(-4)}` : '';

      // Mint button state
      const canMint = col.editionType !== EDITION_TYPES.SINGLE && !isSoldOut;
      const mintBtnLabel = isSoldOut ? 'SOLD OUT' : col.editionType === EDITION_TYPES.SINGLE ? 'MINTED' : 'MINT';
      const mintBtnDisabled = canMint ? '' : 'disabled';

      cards.push(`
        <div class="browse-card" data-contract="${col.contractAddress}" data-price="${col.mintPrice}">
          <img class="browse-card-img" src="${imageUrl}" alt="${metaName}" onerror="this.style.background='rgba(255,255,255,0.1)'" />
          <div class="browse-card-info">
            <div>
              <div class="browse-card-name">${metaName}</div>
              <div class="browse-card-meta">
                <span class="browse-badge ${badgeClass}">${badgeText}</span>
                <span class="browse-card-supply">${supplyText}</span>
              </div>
            </div>
            <div class="browse-card-bottom">
              <div>
                <div class="browse-card-price">${priceText}</div>
                <div class="browse-card-deployer">${deployer}</div>
              </div>
              <button class="browse-mint-btn" data-action="browse-mint" data-contract="${col.contractAddress}" data-price="${col.mintPrice}" ${mintBtnDisabled}>${mintBtnLabel}</button>
            </div>
          </div>
        </div>
      `);
    }

    if (append) {
      container.insertAdjacentHTML('beforeend', cards.join(''));
    } else {
      container.innerHTML = cards.join('');
    }

    // Attach mint button handlers
    this._attachBrowseMintHandlers();
  }

  /**
   * Attach click handlers to browse mint buttons
   */
  _attachBrowseMintHandlers() {
    const buttons = this.modal.bodyEl?.querySelectorAll('[data-action="browse-mint"]:not([data-bound])');
    if (!buttons) return;

    buttons.forEach(btn => {
      btn.setAttribute('data-bound', 'true');
      const handler = () => this.handleBrowseMint(btn);
      btn.addEventListener('click', handler);
      this._deployListeners.push({ el: btn, event: 'click', handler });
    });

    // Attach load more handler
    const loadMoreBtn = this.modal.bodyEl?.querySelector('[data-action="browse-load-more"]:not([data-bound])');
    if (loadMoreBtn) {
      loadMoreBtn.setAttribute('data-bound', 'true');
      const handler = () => this.loadMoreCollections();
      loadMoreBtn.addEventListener('click', handler);
      this._deployListeners.push({ el: loadMoreBtn, event: 'click', handler });
    }
  }

  /**
   * Handle mint from browse tab
   */
  async handleBrowseMint(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      NotificationManager.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const contractAddress = button.getAttribute('data-contract');
    const mintPrice = BigInt(button.getAttribute('data-price') || '0');

    const originalText = button.textContent;
    button.textContent = 'MINTING...';
    button.disabled = true;

    try {
      const result = await NFTDeployService.mintFromCollection(contractAddress, mintPrice);

      if (result.success) {
        SoundManager.playActionSuccessSound('nft');
        NotificationManager.showXPPopup('NFT MINTED', 100);
        NotificationManager.showMessage('NFT minted successfully!', 'success');

        if (result.txHash) {
          NotificationManager.showTxLink(result.txHash);
        }

        // Log quest activity
        try {
          await QuestService.logActivity(this.modal.walletAddress, 'nft_mint', {
            contractAddress,
            tokenId: result.tokenId,
            txHash: result.txHash,
            source: 'browse'
          });
        } catch { /* ignore */ }

        // Update profile stats
        try {
          await ProfileService.updateStats(this.modal.walletAddress, 'nftsMinted', 1);
        } catch { /* ignore */ }

        // Update supply on the card
        const card = button.closest('.browse-card');
        const supplyEl = card?.querySelector('.browse-card-supply');
        if (supplyEl) {
          try {
            const details = await NFTDeployService.getEditionDetails(contractAddress);
            const col = this._browseCollections.find(c => c.contractAddress === contractAddress);
            if (col?.editionType === EDITION_TYPES.LIMITED) {
              supplyEl.textContent = `${details.totalSupply} / ${col.maxSupply}`;
              if (details.totalSupply >= col.maxSupply) {
                button.textContent = 'SOLD OUT';
                button.disabled = true;
                return;
              }
            } else {
              supplyEl.textContent = `${details.totalSupply} minted`;
            }
          } catch { /* ignore */ }
        }

        button.textContent = 'MINTED ✓';
        setTimeout(() => {
          button.textContent = originalText;
          button.disabled = false;
        }, 2000);

      } else {
        NotificationManager.showMessage(result.error || 'Mint failed', 'error');
        button.textContent = originalText;
        button.disabled = false;
      }

    } catch (error) {
      console.error('Browse mint error:', error);
      NotificationManager.showMessage(error.message || 'Mint failed', 'error');
      button.textContent = originalText;
      button.disabled = false;
    }
  }

  /**
   * Show/hide load more button based on remaining items
   */
  _updateLoadMoreButton() {
    const loadMoreContainer = this.modal.bodyEl?.querySelector('#browse-load-more');
    if (!loadMoreContainer) return;

    // MY NFTs returns all at once — no pagination
    if (this._browseFilter === 'my') {
      loadMoreContainer.style.display = 'none';
      return;
    }

    const loaded = this._browseOffset + this._browseLimit;
    if (loaded < this._browseTotal) {
      loadMoreContainer.style.display = 'block';
    } else {
      loadMoreContainer.style.display = 'none';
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
