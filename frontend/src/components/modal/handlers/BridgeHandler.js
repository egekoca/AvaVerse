/**
 * Bridge Handler
 * Handles cross-chain bridging operations
 */
import { BridgeService } from '../../../services/BridgeService.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { SoundManager } from '../utils/SoundManager.js';

export class BridgeHandler {
  constructor(modal) {
    this.modal = modal;
  }

  /**
   * Initialize Bridge UI event listeners
   */
  initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    // Update bridge button state based on input value
    const amountInput = this.modal.bodyEl.querySelector('.bridge-amount-value');
    const bridgeButton = this.modal.bodyEl.querySelector('.bridge-btn');
    
    if (amountInput && bridgeButton) {
      // Initial state
      this.updateButtonState(amountInput, bridgeButton);
      
      // Listen for input changes
      this.inputHandler = () => {
        this.updateButtonState(amountInput, bridgeButton);
      };
      amountInput.addEventListener('input', this.inputHandler);
    }
  }

  /**
   * Cleanup event listeners
   */
  cleanup() {
    const amountInput = this.modal.bodyEl?.querySelector('.bridge-amount-value');
    if (amountInput && this.inputHandler) {
      amountInput.removeEventListener('input', this.inputHandler);
      this.inputHandler = null;
    }
  }

  /**
   * Update bridge button state based on input value
   */
  updateButtonState(amountInput, bridgeButton) {
    const btnText = bridgeButton.querySelector('.btn-text');
    
    // Bridge functionality is not ready yet - always show SOON and keep disabled
    bridgeButton.disabled = true;
    if (btnText) {
      btnText.textContent = 'SOON';
    }
  }

  /**
   * Handle bridge execution
   */
  async handleExecute(button) {
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      return;
    }

    // Get amount from input
    const amountInput = this.modal.bodyEl.querySelector('.bridge-amount-value');
    if (!amountInput) return;

    const amount = parseFloat(amountInput.value);
    if (!amount || amount <= 0) {
      this.modal.showMessage('Please enter a valid amount', 'error');
      return;
    }

    // Get selected token and network
    const sellBtn = this.modal.bodyEl.querySelector('.bridge-token-btn[data-token-role="sell"]');
    const token = sellBtn?.querySelector('[data-token-symbol]')?.textContent || 'ETH';
    const network = sellBtn?.querySelector('[data-token-chain]')?.textContent || 'Ethereum';

    // Only support Ethereum -> Somnia for now
    if (network !== 'Ethereum' || token !== 'ETH') {
      this.modal.showMessage('Only ETH from Ethereum Mainnet is supported for bridging to Somnia', 'error');
      return;
    }

    button.disabled = true;
    const originalText = button.textContent;
    button.textContent = 'Bridging...';

    try {
      await BridgeService.init();
      const result = await BridgeService.bridgeETHToSOMI(amount.toString(), this.modal.walletAddress);

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('bridge');
        
        NotificationManager.showXPPopup('BRIDGE SUCCESS', 100);
        this.modal.showMessage(result.message, 'success');
        
        // Refresh domain name in header after bridge
        if (this.modal.walletAddress) {
          window.dispatchEvent(new CustomEvent('refreshDomainName', {
            detail: { account: this.modal.walletAddress }
          }));
        }
        
        // Refresh balances
        setTimeout(() => {
          this.loadBalances();
        }, 2000);
      } else {
        this.modal.showMessage(result.message, 'error');
      }
    } catch (error) {
      console.error('Bridge execution error:', error);
      this.modal.showMessage(error.message || 'Bridge transaction failed', 'error');
    } finally {
      button.disabled = false;
      button.textContent = originalText;
    }
  }

  /**
   * Handle bridge percent button click
   */
  async handlePercent(button) {
    if (this.modal.currentType !== 'BRIDGE' || !this.modal.walletAddress) return;

    try {
      const percent = parseInt(button.dataset.percent || '100');
      
      // Get current balance from the balance display
      const sellBalanceEl = this.modal.bodyEl.querySelector('.bridge-card:first-child .bridge-balance');
      if (!sellBalanceEl) return;

      // Extract balance from text like "Balance: 0.0012 ETH"
      const balanceText = sellBalanceEl.textContent;
      const balanceMatch = balanceText.match(/Balance:\s*([\d.]+)/);
      if (!balanceMatch) return;

      const currentBalance = parseFloat(balanceMatch[1]);
      if (isNaN(currentBalance) || currentBalance <= 0) return;

      // Calculate amount based on percent
      const amount = (currentBalance * percent) / 100;
      
      // Update amount value input
      const amountInput = this.modal.bodyEl.querySelector('.bridge-card:first-child .bridge-amount-value');
      const bridgeButton = this.modal.bodyEl.querySelector('.bridge-btn');
      
      if (amountInput) {
        // Format based on token decimals (ETH/USDC typically 4-6 decimals for display)
        const formattedAmount = amount < 0.0001 
          ? amount.toFixed(8) 
          : amount < 1 
          ? amount.toFixed(6) 
          : amount.toFixed(4);
        amountInput.value = formattedAmount;
        
        // Update bridge button state
        if (bridgeButton) {
          this.updateButtonState(amountInput, bridgeButton);
        }
        
        // Trigger input event for any listeners
        amountInput.dispatchEvent(new Event('input', { bubbles: true }));
      }

      // Update button text if needed (optional visual feedback)
      button.style.background = 'rgba(var(--theme-rgb, 255,0,85), 0.3)';
      setTimeout(() => {
        button.style.background = '';
      }, 200);
    } catch (error) {
      console.error('Handle bridge percent error:', error);
    }
  }

  /**
   * Load bridge balances
   */
  async loadBalances() {
    if (!this.modal.walletAddress || this.modal.currentType !== 'BRIDGE') return;

    try {
      await BridgeService.init();
      
      const sellBtn = this.modal.bodyEl.querySelector('.bridge-token-btn[data-token-role="sell"]');
      if (!sellBtn) return;
      
      // Get token and network from dataset or text content
      const token = sellBtn.dataset.token || sellBtn.querySelector('[data-token-symbol]')?.textContent?.trim() || 'ETH';
      const networkText = sellBtn.querySelector('[data-token-chain]')?.textContent?.trim() || 'Base';
      const network = networkText.toLowerCase() === 'ethereum' ? 'ethereum' : 
                      networkText.toLowerCase() === 'base' ? 'base' : 'base';

      console.log('Loading bridge balances:', { token, network, networkText });

      let sellBalanceValue = '0';
      let sellSymbol = token;

      // Get balance based on network and token
      if (network === 'base') {
        if (token === 'ETH') {
          sellBalanceValue = await BridgeService.getBaseETHBalance();
          console.log('Base ETH balance:', sellBalanceValue);
        } else if (token === 'USDC') {
          sellBalanceValue = await BridgeService.getBaseUSDCBalance();
          console.log('Base USDC balance:', sellBalanceValue);
        }
      } else if (network === 'ethereum') {
        if (token === 'ETH') {
          sellBalanceValue = await BridgeService.getEthereumETHBalance();
          console.log('Ethereum ETH balance:', sellBalanceValue);
        } else if (token === 'USDC') {
          sellBalanceValue = await BridgeService.getEthereumUSDCBalance();
          console.log('Ethereum USDC balance:', sellBalanceValue);
        }
      }

      // Get SOMI balance on Somnia Mainnet
      const somiBalance = await BridgeService.getSOMIBalance();
      console.log('Somnia SOMI balance:', somiBalance);

      // Update sell balance
      const sellBalance = this.modal.bodyEl.querySelector('.bridge-card:first-child .bridge-balance');
      if (sellBalance) {
        const formattedBalance = parseFloat(sellBalanceValue || '0').toFixed(4);
        sellBalance.textContent = `Balance: ${formattedBalance} ${sellSymbol}`;
      }

      // Update buy balance (SOMI on Somnia Mainnet)
      const buyBalance = this.modal.bodyEl.querySelector('.bridge-card:last-child .bridge-balance');
      if (buyBalance) {
        const formattedSOMI = parseFloat(somiBalance || '0').toFixed(4);
        buyBalance.textContent = `Balance: ${formattedSOMI} SOMI`;
      }

      // Update amount input if needed
      const amountValue = this.modal.bodyEl.querySelector('.bridge-amount-value');
      if (amountValue && amountValue.value === '0') {
        // Keep it at 0, user will enter amount
      }
    } catch (error) {
      console.error('Load bridge balances error:', error);
    }
  }

  /**
   * Refresh bridge modal content
   */
  async refreshContent() {
    const { generateBridgeContent } = await import('../../ModalContent.js');
    this.modal.bodyEl.innerHTML = await generateBridgeContent(this.modal.walletAddress);
    this.initUI();
    this.loadBalances();
  }
}
