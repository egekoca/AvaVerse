/**
 * Lending Handler
 * Handles lending UI initialization and lending operations (Gearbox Protocol)
 */
import { GearboxService } from '../../../services/GearboxService.js';
import { SwapService } from '../../../services/SwapService.js';
import { ProfileService } from '../../../services/ProfileService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';

export class LendingHandler {
  constructor(modal) {
    this.modal = modal;
    this.currentLendBalance = 0;
    this.lendingXpListener = null;
  }

  /**
   * Initialize lending UI
   */
  initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    GearboxService.init();
    
    // Tab switching
    const tabs = this.modal.bodyEl.querySelectorAll('.lending-tab');
    const tabContents = this.modal.bodyEl.querySelectorAll('.lending-tab-content');
    
    this.tabHandlers = [];
    tabs.forEach(tab => {
      const handler = () => {
        const targetTab = tab.dataset.tab;
        
        // Update tab styles
        tabs.forEach(t => {
          t.classList.remove('active');
          t.style.borderBottomColor = 'transparent';
          t.style.color = 'rgba(255,255,255,0.5)';
        });
        tab.classList.add('active');
        tab.style.borderBottomColor = 'var(--theme-color, #00ffcc)';
        tab.style.color = 'var(--theme-color, #00ffcc)';
        
        // Show/hide tab contents
        tabContents.forEach(content => {
          if (content.dataset.content === targetTab) {
            content.style.display = 'block';
          } else {
            content.style.display = 'none';
          }
        });
        
        // Load data for the active tab
        this.loadData();
      };
      this.tabHandlers.push({ tab, handler });
      tab.addEventListener('click', handler);
    });
    
    // Load balances and pool data
    this.loadData();

    // Amount inputs
    const amountInputs = this.modal.bodyEl.querySelectorAll('#lend-amount, #lend-amount-withdraw');
    this.inputHandlers = [];
    amountInputs.forEach(amountInput => {
      if (amountInput) {
        const handler = async () => {
          await this.updatePreview();
        };
        this.inputHandlers.push({ input: amountInput, handler });
        amountInput.addEventListener('input', handler);
      }
    });

    // Percent buttons
    const percentBtns = this.modal.bodyEl.querySelectorAll('.percent-btn');
    this.percentHandlers = [];
    percentBtns.forEach(btn => {
      const handler = () => {
        const percent = btn.dataset.percent;
        this.handlePercent(percent);
      };
      this.percentHandlers.push({ btn, handler });
      btn.addEventListener('click', handler);
    });

    // Attach lending XP progress listener and initialize from global state (if available)
    this.attachLendingXpProgress();
  }

  /**
   * Cleanup event listeners
   */
  cleanup() {
    // Remove tab listeners
    if (this.tabHandlers) {
      this.tabHandlers.forEach(({ tab, handler }) => {
        tab.removeEventListener('click', handler);
      });
      this.tabHandlers = [];
    }

    // Remove input listeners
    if (this.inputHandlers) {
      this.inputHandlers.forEach(({ input, handler }) => {
        input.removeEventListener('input', handler);
      });
      this.inputHandlers = [];
    }

    // Remove percent button listeners
    if (this.percentHandlers) {
      this.percentHandlers.forEach(({ btn, handler }) => {
        btn.removeEventListener('click', handler);
      });
      this.percentHandlers = [];
    }

    if (this.lendingXpListener) {
      window.removeEventListener('lendingXpProgress', this.lendingXpListener);
      this.lendingXpListener = null;
    }
  }

  /**
   * Attach listener to update lending XP progress UI (e.g. 75/150, 150/150).
   */
  attachLendingXpProgress() {
    const updateUI = (type, xpToday, xpCap) => {
      const card = this.modal.bodyEl.querySelector(`.lending-xp-card[data-xp-type="${type}"]`);
      if (!card) return;
      const progressEl = card.querySelector('.lending-xp-progress');
      if (!progressEl) return;
      const cap = typeof xpCap === 'number' ? xpCap : Number(progressEl.dataset.cap) || 0;
      const safeCap = cap > 0 ? cap : 0;
      if (safeCap > 0 && typeof xpToday === 'number') {
        progressEl.textContent = `${Math.round(xpToday)}/${safeCap} Daily Limit`;
      } else if (safeCap > 0) {
        // If we only know cap, default to 0 progress
        progressEl.textContent = `0/${safeCap} Daily Limit`;
      }
    };

    // Initialize from global state if available
    if (window.__lendingXpState) {
      if (window.__lendingXpState.deposit) {
        updateUI('deposit', window.__lendingXpState.deposit.xpToday, window.__lendingXpState.deposit.xpCap);
      }
      if (window.__lendingXpState.withdraw) {
        updateUI('withdraw', window.__lendingXpState.withdraw.xpToday, window.__lendingXpState.withdraw.xpCap);
      }
    }

    this.lendingXpListener = (event) => {
      const detail = event.detail || {};
      const { actionType, xpToday, xpCap } = detail;
      let type = null;
      if (actionType === 'lending_deposit') type = 'deposit';
      else if (actionType === 'lending_withdraw') type = 'withdraw';
      if (!type) return;
      updateUI(type, xpToday, xpCap);
    };

    window.addEventListener('lendingXpProgress', this.lendingXpListener);
  }

  /**
   * Update lending preview (amount calculations)
   */
  async updatePreview() {
    // Get active tab
    const activeTab = this.modal.bodyEl.querySelector('.lending-tab.active');
    if (!activeTab) return;
    
    const tabType = activeTab.dataset.tab;
    
    if (tabType === 'deposit') {
      const amountInput = this.modal.bodyEl.querySelector('#lend-amount');
      const youGetEl = this.modal.bodyEl.querySelector('#you-get-amount');
      if (amountInput && youGetEl) {
        const amount = parseFloat(amountInput.value) || 0;
        youGetEl.textContent = `${amount.toFixed(2)} dWSOMI-V3-1`;
      }
    } else if (tabType === 'withdraw') {
      const amountInput = this.modal.bodyEl.querySelector('#lend-amount-withdraw');
      const youGetEl = this.modal.bodyEl.querySelector('#you-get-amount-withdraw');
      if (amountInput && youGetEl) {
        const amount = parseFloat(amountInput.value) || 0;
        
        if (amount > 0 && this.modal.walletAddress) {
          // Calculate preview WSOMI from dWSOMI-V3-1 shares
          try {
            const previewWSOMI = await GearboxService.previewWithdraw(amount);
            youGetEl.textContent = `${previewWSOMI.toFixed(6)} WSOMI`;
          } catch (e) {
            // Fallback to 1:1 ratio if preview fails
            youGetEl.textContent = `${amount.toFixed(6)} WSOMI`;
          }
        } else {
          youGetEl.textContent = `0.00 WSOMI`;
        }
      }
    }
  }

  /**
   * Load lending data (balances, pool stats)
   */
  async loadData() {
    if (!this.modal.walletAddress) return;

    // Get active tab
    const activeTab = this.modal.bodyEl.querySelector('.lending-tab.active');
    const tabType = activeTab ? activeTab.dataset.tab : 'deposit';
    
    // Only WSOMI is used (no token selection)
    const tokenSymbol = 'WSOMI';
    
    // Get elements based on active tab
    const balanceEl = tabType === 'deposit'
      ? this.modal.bodyEl.querySelector('#lend-balance')
      : this.modal.bodyEl.querySelector('#lend-balance-withdraw');
    
    const apyEl = tabType === 'deposit'
      ? this.modal.bodyEl.querySelector('#pool-apy')
      : null;
    
    const availableLiquidityEl = this.modal.bodyEl.querySelector('#available-liquidity');

    try {
      let walletBalance = '0';
      
      if (tabType === 'deposit') {
        // Deposit tab: show wallet balance
        try {
          walletBalance = await GearboxService.getWSOMIBalance(this.modal.walletAddress) || '0';
          if (walletBalance === '0' || parseFloat(walletBalance) === 0) {
            try {
              const wsttBalance = await SwapService.getBalance('WSTT', this.modal.walletAddress) || '0';
              if (parseFloat(wsttBalance) > 0) {
                walletBalance = wsttBalance;
              }
            } catch (e) {
              // Ignore
            }
          }
        } catch (e) {
          console.error('Error getting WSOMI balance:', e);
          walletBalance = '0';
        }
        
        if (balanceEl) {
          const balanceNum = parseFloat(walletBalance || '0');
          balanceEl.textContent = balanceNum.toFixed(2);
        }
        this.currentLendBalance = parseFloat(walletBalance || '0');
      } else {
        // Withdraw tab: show dWSOMI-V3-1 balance (shares balance)
        try {
          walletBalance = await GearboxService.getDieselBalance(tokenSymbol, this.modal.walletAddress) || '0';
        } catch (e) {
          walletBalance = '0';
        }
        
        if (balanceEl) {
          const balanceNum = parseFloat(walletBalance || '0');
          balanceEl.textContent = balanceNum.toFixed(2);
        }
        this.currentLendBalance = parseFloat(walletBalance || '0');
      }

      // Load pool APY
      let apy = 0;
      try {
        apy = await GearboxService.getPoolAPY(tokenSymbol) || 0;
      } catch (e) {
        apy = 0;
      }
      
      if (apyEl) {
        apyEl.textContent = `APY: ${apy.toFixed(2)}%`;
      }

      // Load pool stats
      try {
        const pools = await GearboxService.getPools();
        const pool = pools.find(p => p.token === 'WSOMI');
        if (pool) {
          if (apyEl) {
            const apy = await GearboxService.getPoolAPY('WSOMI') || 0;
            apyEl.textContent = `${apy.toFixed(0)}%`;
          }
          
          if (availableLiquidityEl) {
            const availLiq = pool.availableLiquidity || '0';
            const availLiqNum = parseFloat(availLiq);
            if (availLiqNum >= 1000000) {
              availableLiquidityEl.textContent = `${(availLiqNum / 1000000).toFixed(2)}M WSOMI`;
            } else if (availLiqNum >= 1000) {
              availableLiquidityEl.textContent = `${(availLiqNum / 1000).toFixed(2)}K WSOMI`;
            } else {
              availableLiquidityEl.textContent = `${availLiqNum.toFixed(2)} WSOMI`;
            }
          }
        }
      } catch (e) {
        console.error('Error loading pool stats:', e);
        // Set defaults
        if (apyEl) {
          apyEl.textContent = '0%';
        }
        if (availableLiquidityEl) {
          availableLiquidityEl.textContent = '0 WSOMI';
        }
      }

      // Load position data (user's supply position)
      try {
        const positionSupplyEl = this.modal.bodyEl.querySelector('#position-supply');
        const positionApyEl = this.modal.bodyEl.querySelector('#position-apy');
        const positionBalanceEl = this.modal.bodyEl.querySelector('#position-balance');
        
        if (positionSupplyEl || positionApyEl || positionBalanceEl) {
          // Get user's deposit balance (WSOMI equivalent)
          const depositBalance = await GearboxService.getDepositBalance(tokenSymbol, this.modal.walletAddress) || '0';
          const depositBalanceNum = parseFloat(depositBalance);
          
          // Get user's Diesel balance (shares)
          const dieselBalance = await GearboxService.getDieselBalance(tokenSymbol, this.modal.walletAddress) || '0';
          const dieselBalanceNum = parseFloat(dieselBalance);
          
          // Get APY
          const positionAPY = await GearboxService.getPoolAPY(tokenSymbol) || 0;
          
          if (positionSupplyEl) {
            positionSupplyEl.textContent = `${depositBalanceNum.toFixed(2)} WSOMI`;
          }
          
          if (positionApyEl) {
            positionApyEl.textContent = `${positionAPY.toFixed(2)}%`;
          }
          
          if (positionBalanceEl) {
            positionBalanceEl.textContent = `${dieselBalanceNum.toFixed(2)} dWSOMI-V3-1`;
          }
        }
      } catch (e) {
        console.error('Error loading position data:', e);
        // Set defaults
        const positionSupplyEl = this.modal.bodyEl.querySelector('#position-supply');
        const positionApyEl = this.modal.bodyEl.querySelector('#position-apy');
        const positionBalanceEl = this.modal.bodyEl.querySelector('#position-balance');
        
        if (positionSupplyEl) positionSupplyEl.textContent = '0.00 WSOMI';
        if (positionApyEl) positionApyEl.textContent = '0%';
        if (positionBalanceEl) positionBalanceEl.textContent = '0.00 dWSOMI-V3-1';
      }

      // Load daily lending XP status from backend so "X/150" and "X/100" are correct
      try {
        const xpStatus = await ProfileService.getLendingXpStatus();
        if (xpStatus) {
          const updateProgress = (type, xpToday, cap) => {
            const card = this.modal.bodyEl.querySelector(`.lending-xp-card[data-xp-type="${type}"]`);
            const progressEl = card?.querySelector('.lending-xp-progress');
            if (progressEl && cap > 0) {
              progressEl.textContent = `${Math.round(xpToday)}/${cap} Daily Limit`;
            }
          };
          updateProgress('deposit', xpStatus.deposit.xpToday, xpStatus.deposit.cap);
          updateProgress('withdraw', xpStatus.withdraw.xpToday, xpStatus.withdraw.cap);
          if (!window.__lendingXpState) window.__lendingXpState = {};
          window.__lendingXpState.deposit = { xpToday: xpStatus.deposit.xpToday, xpCap: xpStatus.deposit.cap };
          window.__lendingXpState.withdraw = { xpToday: xpStatus.withdraw.xpToday, xpCap: xpStatus.withdraw.cap };
        }
      } catch (e) {
        console.warn('Failed to load lending XP status:', e?.message || e);
      }
    } catch (error) {
      console.error('Error loading lending data:', error);
    }
  }

  /**
   * Handle percent button click
   */
  async handlePercent(percentStr) {
    // Get active tab
    const activeTab = this.modal.bodyEl.querySelector('.lending-tab.active');
    const tabType = activeTab ? activeTab.dataset.tab : 'deposit';
    
    const amountInput = tabType === 'deposit'
      ? this.modal.bodyEl.querySelector('#lend-amount')
      : this.modal.bodyEl.querySelector('#lend-amount-withdraw');
    
    if (!amountInput) return;

    // For withdraw, use dWSOMI-V3-1 balance (currentLendBalance is already in dWSOMI-V3-1)
    // For deposit, use WSOMI balance
    const balance = this.currentLendBalance || 0;
    
    if (balance === 0) return;

    const percent = percentStr === '100' ? 100 : parseInt(percentStr);
    let amount = (balance * percent) / 100;
    
    // Reserve some for gas if native token (only for deposit)
    if (tabType === 'deposit') {
      const tokenSelect = this.modal.bodyEl.querySelector('#lend-token');
      const tokenSymbol = tokenSelect?.value;
      if (tokenSymbol === 'STT' && percent === 100) {
        amount = Math.max(0, amount - 0.01); // Reserve 0.01 STT for gas
      }
    }
    
    amountInput.value = amount.toFixed(4);
    await this.updatePreview();
  }

  /**
   * Handle deposit action
   */
  async handleDeposit(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      this.modal.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const amountInput = this.modal.bodyEl.querySelector('#lend-amount');
    const tokenSymbol = 'WSOMI'; // Only WSOMI is used
    const amount = amountInput?.value;

    if (!amount || parseFloat(amount) <= 0) {
      this.modal.showMessage('Please enter a valid amount', 'error');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    try {
      const result = await GearboxService.deposit(tokenSymbol, amount);

      if (result.success) {
        if ((result.xpGranted ?? 0) > 0) {
          NotificationManager.showXPPopup('DEPOSIT SUCCESSFUL', result.xpGranted);
        }
        // Refresh domain name in header after deposit
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Reload data
        setTimeout(() => {
          this.loadData();
          if (amountInput) amountInput.value = '';
        }, 2000);
      }
    } catch (error) {
      this.modal.showMessage(error.message, 'error');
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
   * Handle withdraw action
   */
  async handleWithdraw(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      this.modal.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const amountInput = this.modal.bodyEl.querySelector('#lend-amount-withdraw');
    const tokenSymbol = 'WSOMI'; // Only WSOMI is used
    const amount = amountInput?.value;

    if (!amount || parseFloat(amount) <= 0) {
      this.modal.showMessage('Please enter a valid amount', 'error');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    try {
      const result = await GearboxService.withdraw(tokenSymbol, amount);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('lending');
        if ((result.xpGranted ?? 0) > 0) {
          NotificationManager.showXPPopup('WITHDRAW SUCCESSFUL', result.xpGranted);
        }
        // Refresh domain name in header after withdraw
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Reload data
        setTimeout(() => {
          this.loadData();
          if (amountInput) amountInput.value = '';
        }, 2000);
      }
    } catch (error) {
      this.modal.showMessage(error.message, 'error');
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
   * Refresh lending modal content
   */
  async refreshContent() {
    const { generateLendingContent } = await import('../../ModalContent.js');
    this.modal.bodyEl.innerHTML = generateLendingContent(this.modal.walletAddress);
    this.initUI();
  }
}
