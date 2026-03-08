/**
 * Domain Handler
 * Handles domain registration, management, and primary domain operations
 */

// Only this wallet can see the "domains sold" stat in the domain building modal
const DOMAIN_SALES_STAT_WALLET = '0x63e7dfb5e96f3e3911110511a89ea072cd2c0030';

import { domainService } from '../../../services/DomainService.js';
import { BridgeService } from '../../../services/BridgeService.js';
import { QuestService } from '../../../services/QuestService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';

export class DomainHandler {
  constructor(modal) {
    this.modal = modal;
  }

  /**
   * Initialize Domain UI event listeners
   */
  async initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    await domainService.init();

    // Load SOMI balance (only once, not blocking)
    if (this.modal.walletAddress) {
      this.loadSOMIBalance();
    }

    // Tab switching
    const tabs = this.modal.bodyEl.querySelectorAll('.domain-tab');
    this.tabHandlers = [];
    tabs.forEach(tab => {
      const handler = () => {
        const tabName = tab.dataset.tab;
        
        // Update active tab
        tabs.forEach(t => {
          t.classList.remove('active');
          this.modal.bodyEl.querySelector(`[data-content="${t.dataset.tab}"]`)?.classList.remove('active');
        });
        tab.classList.add('active');
        this.modal.bodyEl.querySelector(`[data-content="${tabName}"]`)?.classList.add('active');

        // Load domains if switching to management tab
        if (tabName === 'management' && this.modal.walletAddress) {
          this.loadDomains();
        }
      };
      this.tabHandlers.push({ tab, handler });
      tab.addEventListener('click', handler);
    });

    // Domain name input - check availability with debounce
    const domainInput = this.modal.bodyEl.querySelector('#domain-name-input');
    if (domainInput) {
      this.debounceTimer = null;
      this.inputHandler = () => {
        // Clear previous timer
        if (this.debounceTimer) {
          clearTimeout(this.debounceTimer);
        }
        
        // Set new timer - wait 500ms after user stops typing
        this.debounceTimer = setTimeout(() => {
          this.checkAvailability();
        }, 500);
      };
      domainInput.addEventListener('input', this.inputHandler);
    }

    // Load domains if on management tab
    if (this.modal.walletAddress) {
      const activeTab = this.modal.bodyEl.querySelector('.domain-tab.active');
      if (activeTab?.dataset.tab === 'management') {
        this.loadDomains();
      }
    }

    // Load "domains sold since 1 March 2026" stat (bottom right)
    this.loadDomainSalesCount();
  }

  /**
   * Fetch and display count of domains sold through this app since 1 March 2026.
   * Only visible to the wallet address defined in DOMAIN_SALES_STAT_WALLET.
   */
  async loadDomainSalesCount() {
    const el = this.modal.bodyEl?.querySelector('#domain-sales-count');
    if (!el) return;
    const wallet = (this.modal.walletAddress || '').toLowerCase();
    if (wallet !== DOMAIN_SALES_STAT_WALLET) {
      el.style.display = 'none';
      el.textContent = '';
      return;
    }
    el.style.display = '';
    try {
      const data = await QuestService.getDomainSalesCount();
      if (data && typeof data.count === 'number') {
        el.textContent = `${data.count} domain${data.count !== 1 ? 's' : ''} sold through this app since 1 March 2026`;
      } else {
        el.textContent = '';
      }
    } catch {
      el.textContent = '';
    }
  }

  /**
   * Cleanup event listeners
   */
  cleanup() {
    // Clear debounce timer
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }

    // Remove tab listeners
    if (this.tabHandlers) {
      this.tabHandlers.forEach(({ tab, handler }) => {
        tab.removeEventListener('click', handler);
      });
      this.tabHandlers = [];
    }

    // Remove input listener
    const domainInput = this.modal.bodyEl?.querySelector('#domain-name-input');
    if (domainInput && this.inputHandler) {
      domainInput.removeEventListener('input', this.inputHandler);
      this.inputHandler = null;
    }
  }

  /**
   * Load SOMI balance for domain registration
   */
  async loadSOMIBalance() {
    const balanceEl = this.modal.bodyEl.querySelector('#domain-somi-balance');
    if (!balanceEl) return;

    try {
      const balance = await BridgeService.getSOMIBalance();
      const balanceNum = parseFloat(balance);
      
      if (balanceNum >= 1) {
        balanceEl.textContent = `${balanceNum.toFixed(4)} SOMI`;
        balanceEl.style.color = 'var(--theme-color, #aa00ff)';
      } else if (balanceNum > 0) {
        balanceEl.textContent = `${balanceNum.toFixed(6)} SOMI`;
        balanceEl.style.color = 'var(--theme-color, #aa00ff)';
      } else {
        balanceEl.textContent = '0 SOMI';
        balanceEl.style.color = '#ff0055';
      }
    } catch (error) {
      console.error('Error loading SOMI balance:', error);
      balanceEl.textContent = 'Error';
      balanceEl.style.color = '#ff0055';
    }
  }

  /**
   * Check domain availability
   */
  async checkAvailability() {
    const domainInput = this.modal.bodyEl.querySelector('#domain-name-input');
    const statusEl = this.modal.bodyEl.querySelector('#domain-status');
    const registerBtn = this.modal.bodyEl.querySelector('#domain-register-btn');

    if (!domainInput || !statusEl || !registerBtn) return;

    const domainName = domainInput.value.trim();
    
    // Clean domain name (remove special characters)
    const cleanName = domainName.replace(/[^a-zA-Z0-9-]/g, '');
    if (cleanName !== domainName) {
      domainInput.value = cleanName;
    }

    if (!cleanName) {
      statusEl.style.display = 'none';
      registerBtn.disabled = !this.modal.walletAddress;
      return;
    }

    // Show checking state
    statusEl.className = 'domain-status checking';
    statusEl.textContent = 'Checking availability...';
    statusEl.style.display = 'block';
    registerBtn.disabled = true;

    try {
      const info = await domainService.getDomainDetails(cleanName);

      if (info.isAvailable) {
        statusEl.className = 'domain-status available';
        statusEl.innerHTML = '<span style="color: var(--theme-color, #00ffaa); font-weight: 600;">✓ Available</span>';
        registerBtn.disabled = !this.modal.walletAddress;
      } else {
        const owner = info.owner || '';
        const shortOwner = owner.length > 10 ? `${owner.slice(0, 4)}...${owner.slice(-4)}` : owner;
        const expiryDate = info.expiryDate || 'Unknown';

        statusEl.className = 'domain-status unavailable';
        statusEl.innerHTML = `
          <div style="color: #ff0055; font-weight: 600;">✗ Not Available</div>
          <div style="margin-top: 6px; font-size: 12px; opacity: 0.9;">Owned by ${shortOwner}${expiryDate ? ` · Expires ${expiryDate}` : ''}</div>
          <div style="font-size: 11px; margin-top: 4px; opacity: 0.65; font-family: monospace;">
            Owner: ${shortOwner}<br/>
            Expires: ${expiryDate}
          </div>
        `;
        registerBtn.disabled = true;
      }
    } catch (error) {
      console.error('Error checking domain availability:', error);
      statusEl.className = 'domain-status not-connected';
      statusEl.innerHTML = '<span style="color:#ff0055;">⚠ Error checking availability</span>';
      registerBtn.disabled = true;
    }
  }

  /**
   * Handle domain registration
   */
  async handleRegister(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      this.modal.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const domainInput = this.modal.bodyEl.querySelector('#domain-name-input');
    const domainName = domainInput?.value.trim();

    if (!domainName) {
      this.modal.showMessage('Please enter a domain name', 'error');
      return;
    }

    // Clean domain name
    const cleanName = domainName.replace(/[^a-zA-Z0-9-]/g, '').replace(/\.somi$/i, '');
    
    if (!cleanName) {
      this.modal.showMessage('Invalid domain name', 'error');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    try {
      const result = await domainService.register(cleanName);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('domain');
        
        NotificationManager.showXPPopup('DOMAIN REGISTERED', 100);
        this.modal.showMessage(`Domain ${cleanName}.somi registered successfully!`, 'success');
        this.loadDomainSalesCount(); // Update "domains sold" stat
        // Refresh domain name in header after registration
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Show notification about setting primary domain
        setTimeout(() => {
          NotificationManager.showNotificationBar(
            'Domain registered! Go to Domain Management tab and click "Set Primary" to use it as your display name.',
            'warning',
            8000
          );
        }, 1000);
        
        // Clear input
        if (domainInput) domainInput.value = '';
        
        // Ensure domain is saved to storage
        // Note: DomainService.register already saves to storage, but we ensure it here too
        if (result.domain) {
          console.log('Domain from result:', result.domain);
          // Ensure domain is a string before saving
          const domainToSave = typeof result.domain === 'string' ? result.domain : String(result.domain);
          domainService.addDomainToStorage(this.modal.walletAddress, domainToSave);
        } else {
          console.log('No domain in result, using cleanName:', cleanName);
          domainService.addDomainToStorage(this.modal.walletAddress, cleanName);
        }
        
        // Switch to management tab and reload domains
        setTimeout(() => {
          const managementTab = this.modal.bodyEl.querySelector('.domain-tab[data-tab="management"]');
          const registerTab = this.modal.bodyEl.querySelector('.domain-tab[data-tab="register"]');
          if (managementTab && registerTab) {
            registerTab.classList.remove('active');
            managementTab.classList.add('active');
            this.loadDomains();
          }
        }, 2000);
      }
    } catch (error) {
      console.error('Domain registration error:', error);
      this.modal.showMessage(error.message || 'Failed to register domain', 'error');
    } finally {
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.textContent = originalText;
      }
      if (btnLoader) btnLoader.classList.add('hidden');
      button.disabled = false;
    }
  }

  /**
   * Load user's domains
   */
  async loadDomains() {
    if (!this.modal.walletAddress) {
      const domainList = this.modal.bodyEl.querySelector('#domain-list');
      if (domainList) {
        domainList.innerHTML = '<div class="domain-empty">Please connect your wallet to view your domains</div>';
      }
      return;
    }

    const domainList = this.modal.bodyEl.querySelector('#domain-list');
    if (!domainList) {
      console.error('Domain list element not found');
      return;
    }

    domainList.innerHTML = '<div class="domain-empty">Loading domains...</div>';

    try {
      // Get domains from storage (fast)
      let domains = domainService.getDomainsFromStorage(this.modal.walletAddress);
      console.log('Domains from storage:', domains);
      
      // Also try to get from contract (may be slower)
      try {
        const contractDomains = await domainService.getDomains(this.modal.walletAddress);
        console.log('Domains from contract:', contractDomains);
        if (contractDomains && contractDomains.length > 0) {
          // Normalize domains (remove .somi if present)
          const normalizedContractDomains = contractDomains.map(d => d.replace(/\.somi$/i, ''));
          
          // Merge and deduplicate
          const domainMap = new Map();
          domains.forEach(d => {
            const normalized = d.replace(/\.somi$/i, '');
            domainMap.set(normalized, true);
          });
          normalizedContractDomains.forEach(d => {
            const normalized = d.replace(/\.somi$/i, '');
            domainMap.set(normalized, true);
          });
          domains = Array.from(domainMap.keys());
          
          // Update storage with merged list
          domainService.saveDomainsToStorage(this.modal.walletAddress, domains);
        }
      } catch (e) {
        console.warn('Could not load domains from contract, using storage:', e);
      }

      if (!domains || domains.length === 0) {
        domainList.innerHTML = '<div class="domain-empty">No domains registered yet. Register one in the Register Domain tab.</div>';
        return;
      }

      // Get primary domain (await async call)
      let primaryDomain = '';
      try {
        primaryDomain = await domainService.getPrimaryDomain(this.modal.walletAddress) || '';
      } catch (e) {
        console.warn('Could not get primary domain:', e);
      }
      const primaryName = primaryDomain ? primaryDomain.replace(/\.somi$/i, '') : null;
      console.log('Primary domain:', primaryName);

      // Update primary domain section visibility
      const primarySection = this.modal.bodyEl.querySelector('#domain-primary-section');
      const primaryNameEl = this.modal.bodyEl.querySelector('#domain-primary-name');
      if (primarySection && primaryNameEl) {
        if (primaryName) {
          primarySection.style.display = 'block';
          primaryNameEl.textContent = `${primaryName}.somi`;
        } else {
          primarySection.style.display = 'none';
        }
      }

      // Format domains for display
      const domainData = domains.map(domain => {
        const name = domain.replace(/\.somi$/i, '');
        return {
          name,
          isPrimary: primaryName && primaryName.toLowerCase() === name.toLowerCase()
        };
      });

      domainList.innerHTML = domainData.map(domain => {
        return `
          <div class="domain-item">
            <div class="domain-item-header">
              <div class="domain-name-wrapper">
                <span class="domain-name ${domain.isPrimary ? 'primary' : ''}">${domain.name}.somi</span>
                ${domain.isPrimary ? '<span class="domain-primary-badge">★ Primary</span>' : ''}
              </div>
            </div>
            ${!domain.isPrimary ? `
            <div class="domain-actions-row">
              <button 
                class="domain-action-btn set-primary" 
                data-action="domain-set-primary" 
                data-domain="${domain.name}"
              >
                ☆ Set as Primary
              </button>
            </div>` : ''}
          </div>
        `;
      }).join('');

      // Re-attach event listeners
      this.modal.bodyEl.querySelectorAll('[data-action="domain-set-primary"]').forEach(btn => {
        btn.addEventListener('click', () => this.handleSetPrimary(btn));
      });
    } catch (error) {
      console.error('Load domains error:', error);
      domainList.innerHTML = '<div class="domain-empty">Error loading domains</div>';
    }
  }

  /**
   * Handle domain refresh
   */
  async handleRefresh(button) {
    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = '↻ Refreshing...';
    
    try {
      // Force reload from storage first (fast)
      const storedDomains = domainService.getDomainsFromStorage(this.modal.walletAddress);
      console.log('Stored domains on refresh:', storedDomains);
      
      // Then try to refresh from contract in background
      await this.loadDomains();
      this.modal.showMessage('Domains refreshed', 'success');
    } catch (error) {
      console.error('Refresh error:', error);
      this.modal.showMessage('Failed to refresh domains', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  /**
   * Handle set primary domain
   */
  async handleSetPrimary(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      return;
    }

    const domainName = button.dataset.domain;
    if (!domainName) return;

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Setting...';

    try {
      const result = await domainService.setPrimary(domainName);

      if (result.success) {
        NotificationManager.showXPPopup('PRIMARY DOMAIN SET', 50);
        this.modal.showMessage(`Primary domain set to ${domainName}.somi`, 'success');
        
        // Dispatch event to update player label
        window.dispatchEvent(new CustomEvent('primaryDomainSet', {
          detail: { domain: `${domainName}.somi` }
        }));
        
        // Refresh domain name in header
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Reload domains
        setTimeout(() => {
          this.loadDomains();
        }, 2000);
      }
    } catch (error) {
      console.error('Set primary error:', error);
      this.modal.showMessage(error.message || 'Failed to set primary domain', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  /**
   * Handle clear primary domain
   */
  async handleClearPrimary(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      return;
    }

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Clearing...';

    try {
      const result = await domainService.clearPrimary();

      if (result.success) {
        NotificationManager.showXPPopup('PRIMARY DOMAIN CLEARED', 25);
        this.modal.showMessage('Primary domain cleared on-chain', 'success');
        
        // Dispatch event to update player label
        window.dispatchEvent(new CustomEvent('primaryDomainCleared'));
        
        // Refresh domain name in header
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Reload domains
        setTimeout(() => {
          this.loadDomains();
        }, 1200);
      }
    } catch (error) {
      console.error('Clear primary error:', error);
      this.modal.showMessage(error.message || 'Failed to clear primary domain', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  /**
   * Refresh domain modal content
   */
  async refreshContent() {
    const { generateDomainContent } = await import('../../ModalContent.js');
    this.modal.bodyEl.innerHTML = await generateDomainContent(this.modal.walletAddress);
    await this.initUI();
  }
}
