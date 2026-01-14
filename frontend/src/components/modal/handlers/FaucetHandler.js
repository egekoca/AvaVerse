/**
 * Faucet Handler
 * Handles faucet claim functionality
 */
import { FaucetService } from '../../../services/FaucetService.js';
import { NotificationManager } from '../utils/NotificationManager.js';

export class FaucetHandler {
  constructor(modal) {
    this.modal = modal;
  }

  /**
   * Handle faucet claim
   * @param {HTMLElement} button - Claim button element
   */
  async handleClaim(button) {
    // Check wallet connection
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      NotificationManager.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    // Check if can claim
    if (!FaucetService.canClaim(this.modal.walletAddress)) {
      const remaining = FaucetService.formatCooldownTime(this.modal.walletAddress);
      NotificationManager.showMessage(`Please wait ${remaining} before claiming again.`, 'warning');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    
    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    try {
      const result = await FaucetService.claimTokens(this.modal.walletAddress);
      
      // Use XP Popup instead of inline message
      NotificationManager.showXPPopup('FAUCET CLAIM SUCCESSFUL', 25);
      
      // Show transaction link separately or in notification
      if (result.txHash) {
        NotificationManager.showMessage('Transaction Sent', 'success');
      }

      // Refresh domain name in header after faucet claim
      if (this.modal.walletAddress) {
        window.dispatchEvent(new CustomEvent('refreshDomainName', {
          detail: { account: this.modal.walletAddress }
        }));
      }

      setTimeout(() => {
        this.refreshContent();
      }, 2000);

    } catch (error) {
      NotificationManager.showMessage(error.message, 'error');
      if (btnText) btnText.classList.remove('hidden');
      if (btnLoader) btnLoader.classList.add('hidden');
      button.disabled = false;
    }
  }

  /**
   * Refresh faucet modal content
   */
  async refreshContent() {
    const { generateFaucetContent } = await import('../../ModalContent.js');
    this.modal.bodyEl.innerHTML = generateFaucetContent(this.modal.walletAddress);
  }
}
