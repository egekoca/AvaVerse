/**
 * NFT Handler
 * Handles Somnia Quest Badge minting UI (signature-gated).
 */
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';
import { QuestService } from '../../../services/QuestService.js';
import { QuestBadgeService } from '../../../services/QuestBadgeService.js';
import { ProfileService } from '../../../services/ProfileService.js';

export class NFTHandler {
  constructor(modal) {
    this.modal = modal;
    this._tabListeners = [];
  }

  /**
   * SomniaQuests gate: user must complete all event quests except mint_quest_badge
   * before being allowed to mint the Quest Badge NFT in the Mint Lab.
   */
  async getSomniaQuestGate(walletAddress) {
    if (!walletAddress) {
      return { ok: false, reason: 'no_wallet', missing: [] };
    }

    const REQUIRED_KEYS = ['swap_2', 'play_5_coinflip', 'play_5_voidrun', 'win_1_game'];
    const LABELS = {
      swap_2: 'Swap min 10 SOMI (SOMI ↔ USDC) x2',
      play_5_coinflip: 'Play 5 Coinflip games',
      play_5_voidrun: 'Play 5 VoidRun games',
      win_1_game: 'Win 1 game',
    };

    const eventData = await QuestService.getEventProgress(walletAddress);
    if (!eventData || !Array.isArray(eventData.quests)) {
      return { ok: false, reason: 'unavailable', missing: [] };
    }

    const byKey = new Map(eventData.quests.map((q) => [q.key, q]));
    const missing = REQUIRED_KEYS
      .map((key) => {
        const q = byKey.get(key);
        const completed = !!q?.completed;
        return {
          key,
          label: LABELS[key] || key,
          current: Number(q?.current ?? 0),
          target: Number(q?.target ?? 0),
          completed,
        };
      })
      .filter((q) => !q.completed);

    return { ok: missing.length === 0, reason: missing.length === 0 ? 'ok' : 'incomplete', missing };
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
      // Quest Badge contract (signature-gated)
      if (!QuestBadgeService.contract) {
        await QuestBadgeService.init();
      }

      // Check again if modal is still open
      if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
        return;
      }

      // Load supply
      const totalSupply = await QuestBadgeService.getTotalSupply();
      
      // Check again if modal is still open
      if (!this.modal.isOpen || this.modal.currentType !== 'MINT') {
        return;
      }

      const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
      if (supplyElement) {
        supplyElement.textContent = `${totalSupply} minted`;
      }

      // Load mint price (read-only) and update UI
      try {
        const { text } = await QuestBadgeService.getMintPriceSomi();
        const priceRowEl = this.modal.bodyEl?.querySelector('.nft-mint-price');
        if (priceRowEl) priceRowEl.textContent = text;
        const btnPriceEl = this.modal.bodyEl?.querySelector('.mint-btn-price-amount');
        if (btnPriceEl) btnPriceEl.textContent = text;
      } catch (e) {
        // Non-fatal; keep placeholder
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
      const congratsMessage = this.modal.bodyEl?.querySelector('.mint-congrats-message');
      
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
        if (congratsMessage) {
          congratsMessage.style.display = 'none';
          congratsMessage.textContent = '';
        }
      } else {
        // Level OK - check if already minted
        // Contract should be initialized from loadSupply()
        if (QuestBadgeService.contract) {
          try {
            const alreadyMinted = await QuestBadgeService.hasMinted(this.modal.walletAddress);
            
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
              if (congratsMessage) {
                congratsMessage.style.display = 'none';
                congratsMessage.textContent = '';
              }
              return;
            }
          } catch (error) {
            // Silently fail - will be checked on mint button click
            console.warn('Error checking mint status:', error);
          }
        }

        // SomniaQuests gate (must complete all other SomniaQuests before minting badge)
        const gate = await this.getSomniaQuestGate(this.modal.walletAddress);
        if (!this.modal.isOpen || this.modal.currentType !== 'MINT') return;

        if (!gate.ok) {
          const btnText = mintButton.querySelector('.btn-text');
          if (btnText) btnText.textContent = 'SOMNIAQUESTS REQUIRED';
          mintButton.disabled = true;
          mintButton.style.opacity = '0.5';
          mintButton.style.cursor = 'not-allowed';

          if (requirementMessage) {
            requirementMessage.style.display = 'block';
            const items = (gate.missing || [])
              .map((q) => `
                <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0;border-bottom:1px dashed rgba(255,255,255,0.12);">
                  <span style="color:rgba(255,255,255,0.9);">${q.label}</span>
                  <span style="color:rgba(255,255,255,0.75);font-variant-numeric:tabular-nums;">${q.current}/${q.target}</span>
                </div>
              `.trim())
              .join('');
            requirementMessage.innerHTML = `
              <div style="background: rgba(255, 0, 85, 0.06); border: 1px solid rgba(255, 0, 85, 0.25); padding: 12px; border-radius: 6px; font-family: 'Courier New', monospace;">
                <div style="font-size: 0.95em; color: #ff6688; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
                  Complete SomniaQuests first
                </div>
                <div style="font-size: 0.85em; color: rgba(255,255,255,0.72); line-height: 1.35;">
                  To mint the <b>Somnia Quest Badge</b>, you must finish all SomniaQuests below (except the mint quest itself).
                </div>
                <div style="margin-top: 10px; display:flex; flex-direction:column; gap: 0; font-size: 0.85em;">
                  ${items}
                </div>
              </div>
            `;
          }
          if (congratsMessage) {
            congratsMessage.style.display = 'none';
            congratsMessage.textContent = '';
          }
          return;
        }

        // Can mint
        const btnLabel = mintButton.querySelector('.btn-label');
        const btnPrice = mintButton.querySelector('.mint-btn-price-amount');
        if (btnLabel) btnLabel.textContent = 'MINT NFT';
        if (btnPrice) {
          try {
            const { text } = await QuestBadgeService.getMintPriceSomi();
            btnPrice.textContent = text;
            const priceRowEl = this.modal.bodyEl?.querySelector('.nft-mint-price');
            if (priceRowEl) priceRowEl.textContent = text;
          } catch {
            // Keep whatever is currently displayed
          }
        }
        mintButton.disabled = false;
        mintButton.style.opacity = '1';
        mintButton.style.cursor = 'pointer';

        if (requirementMessage) requirementMessage.style.display = 'none';
        if (congratsMessage) {
          congratsMessage.style.display = 'block';
          congratsMessage.textContent = 'CONGRATULATIONS! YOU COMPLETED ALL SOMNIA QUEST MISSIONS.';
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
    const originalText = btnText ? btnText.innerHTML : '';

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
          btnText.innerHTML = originalText;
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = false;
        return;
      }

      // SomniaQuests gate: require all other event quests completed before minting badge
      const gate = await this.getSomniaQuestGate(this.modal.walletAddress);
      if (!gate.ok) {
        const requirementMessage = this.modal.bodyEl?.querySelector('.mint-requirement-message');
        if (requirementMessage) {
          requirementMessage.style.display = 'block';
          const items = (gate.missing || [])
            .map((q) => `
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0;border-bottom:1px dashed rgba(255,255,255,0.12);">
                <span style="color:rgba(255,255,255,0.9);">${q.label}</span>
                <span style="color:rgba(255,255,255,0.75);font-variant-numeric:tabular-nums;">${q.current}/${q.target}</span>
              </div>
            `.trim())
            .join('');
          requirementMessage.innerHTML = `
            <div style="background: rgba(255, 0, 85, 0.06); border: 1px solid rgba(255, 0, 85, 0.25); padding: 12px; border-radius: 6px; font-family: 'Courier New', monospace;">
              <div style="font-size: 0.95em; color: #ff6688; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
                Complete SomniaQuests first
              </div>
              <div style="font-size: 0.85em; color: rgba(255,255,255,0.72); line-height: 1.35;">
                To mint the <b>Somnia Quest Badge</b>, you must finish all SomniaQuests below (except the mint quest itself).
              </div>
              <div style="margin-top: 10px; display:flex; flex-direction:column; gap: 0; font-size: 0.85em;">
                ${items}
              </div>
            </div>
          `;
        }

        NotificationManager.showMessage('Complete SomniaQuests before minting the Somnia Quest Badge.', 'warning');
        if (btnText) {
          btnText.classList.remove('hidden');
          btnText.innerHTML = originalText;
        }
        if (btnLoader) btnLoader.classList.add('hidden');
        button.disabled = false;
        return;
      }

      // Initialize Quest Badge contract (only when user clicks mint)
      await QuestBadgeService.init();

      // Check if user has already minted
      const alreadyMinted = await QuestBadgeService.hasMinted(this.modal.walletAddress);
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

      // Get server signature (on-chain gate)
      const sigRes = await QuestService.getQuestBadgeMintSignature(this.modal.walletAddress);
      if (!sigRes || !sigRes.signature || !sigRes.deadline) {
        throw new Error('Unable to get mint authorization. Please complete SomniaQuests and try again.');
      }

      // Mint Quest Badge NFT (signature-gated)
      const result = await QuestBadgeService.mintBadge(sigRes.deadline, sigRes.signature);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('nft');

        // Show XP popup
        NotificationManager.showXPPopup('NFT MINTED', 150);

        // Get NFT metadata for display
        let nftName = 'Somnia Quest Badge';
        let nftId = result.tokenId;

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
        // Claim reward via backend (verifies tx on-chain, grants stat + quest log)
        if (this.modal.walletAddress && result.txHash) {
          try {
            await ProfileService.claimReward(result.txHash, 'nft_mint', {
              nftId: nftId,
              nftName: nftName
            });
          } catch (error) {
            console.error('Failed to claim NFT mint reward:', error);
          }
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

      // Make sure insufficient balance is visible in the UI (footer may be hidden on some layouts)
      if (/insufficient\s+somi\s+balance/i.test(errorMessage)) {
        const requirementMessage = this.modal.bodyEl?.querySelector('.mint-requirement-message');
        if (requirementMessage) {
          requirementMessage.style.display = 'block';
          requirementMessage.innerHTML = `
            <div style="background: rgba(255, 0, 85, 0.06); border: 1px solid rgba(255, 0, 85, 0.25); padding: 12px; border-radius: 6px; font-family: 'Courier New', monospace;">
              <div style="font-size: 0.95em; color: #ff6688; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">
                Insufficient SOMI balance
              </div>
              <div style="font-size: 0.85em; color: rgba(255,255,255,0.72); line-height: 1.35;">
                ${errorMessage}
              </div>
            </div>
          `.trim();
        }
      }

      NotificationManager.showMessage(errorMessage, 'error');
    } finally {
      // Reset button state
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.innerHTML = originalText;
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
      if (QuestBadgeService.contract) {
        try {
          const totalSupply = await QuestBadgeService.getTotalSupply();
          const supplyElement = this.modal.bodyEl?.querySelector('.nft-supply');
          if (supplyElement) {
            supplyElement.textContent = `${totalSupply} minted`;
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
