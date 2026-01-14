/**
 * Network Manager
 * Handles network switching and token option updates
 */
import { SwapService } from '../../../services/SwapService.js';

export class NetworkManager {
  /**
   * Initialize network switch UI
   * @param {HTMLElement} bodyEl - Modal body element
   */
  static async initNetworkSwitch(bodyEl) {
    const networkButtons = bodyEl.querySelectorAll('.network-switch-btn');
    if (!networkButtons.length) return;

    // Determine current network
    const isMainnet = await SwapService.isMainnet();
    const currentNetwork = isMainnet ? 'mainnet' : 'testnet';

    // Update button states
    networkButtons.forEach(btn => {
      const network = btn.dataset.network;
      if (network === currentNetwork) {
        btn.style.background = 'rgba(var(--theme-rgb), 0.2)';
        btn.style.border = '1px solid var(--theme-color)';
        btn.style.color = 'var(--theme-color)';
      } else {
        btn.style.background = 'transparent';
        btn.style.border = '1px solid rgba(255,255,255,0.3)';
        btn.style.color = 'rgba(255,255,255,0.5)';
      }

      // Add click handler
      btn.addEventListener('click', async () => {
        await NetworkManager.handleNetworkSwitch(bodyEl, network);
      });
    });
  }

  /**
   * Handle network switch
   * @param {HTMLElement} bodyEl - Modal body element
   * @param {string} targetNetwork - Target network: 'mainnet' or 'testnet'
   */
  static async handleNetworkSwitch(bodyEl, targetNetwork) {
    const networkButtons = bodyEl.querySelectorAll('.network-switch-btn');
    
    // If switching to mainnet, try to switch wallet network
    if (targetNetwork === 'mainnet') {
      try {
        const targetChainId = 5031;
        if (window.ethereum) {
          const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
          const currentChainId = parseInt(chainIdHex, 16);
          
          if (currentChainId !== targetChainId) {
            try {
              await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: '0x' + targetChainId.toString(16) }]
              });
            } catch (switchError) {
              if (switchError.code === 4902) {
                await window.ethereum.request({
                  method: 'wallet_addEthereumChain',
                  params: [{
                    chainId: '0x' + targetChainId.toString(16),
                    chainName: 'Somnia Mainnet',
                    rpcUrls: ['https://api.infra.mainnet.somnia.network'],
                    nativeCurrency: {
                      name: 'Somnia Token',
                      symbol: 'SOMI',
                      decimals: 18
                    },
                    blockExplorerUrls: ['https://explorer.somnia.network']
                  }]
                });
              } else {
                // User rejected or error, but continue with UI update
                console.warn('Could not switch to mainnet:', switchError);
              }
            }
          }
        }
      } catch (error) {
        console.warn('Network switch error:', error);
        // Continue with UI update even if network switch fails
      }
    }
    
    // Update button states
    networkButtons.forEach(btn => {
      const network = btn.dataset.network;
      if (network === targetNetwork) {
        btn.style.background = 'rgba(var(--theme-rgb), 0.2)';
        btn.style.border = '1px solid var(--theme-color)';
        btn.style.color = 'var(--theme-color)';
      } else {
        btn.style.background = 'transparent';
        btn.style.border = '1px solid rgba(255,255,255,0.3)';
        btn.style.color = 'rgba(255,255,255,0.5)';
      }
    });

    // Update token options based on network
    await NetworkManager.updateTokenOptions(bodyEl, targetNetwork);
    
    // Clear inputs and quotes
    const fromAmountInput = bodyEl.querySelector('#from-amount');
    const toAmountInput = bodyEl.querySelector('#to-amount');
    const quoteInfo = bodyEl.querySelector('#quote-info');
    if (fromAmountInput) fromAmountInput.value = '';
    if (toAmountInput) toAmountInput.value = '';
    if (quoteInfo) quoteInfo.classList.add('hidden');
  }

  /**
   * Update token options based on selected network
   * @param {HTMLElement} bodyEl - Modal body element
   * @param {string} network - Network: 'mainnet' or 'testnet'
   */
  static async updateTokenOptions(bodyEl, network) {
    const fromTokenSelect = bodyEl.querySelector('#from-token');
    const toTokenSelect = bodyEl.querySelector('#to-token');
    
    if (!fromTokenSelect || !toTokenSelect) return;

    // Get tokens for selected network
    const isMainnet = network === 'mainnet';
    const tokens = isMainnet ? ['SOMI', 'WSOMI'] : ['STT', 'USDT'];
    const defaultFrom = isMainnet ? 'SOMI' : 'STT';
    const defaultTo = isMainnet ? 'WSOMI' : 'USDT';

    // Update from token select
    fromTokenSelect.innerHTML = tokens.map(symbol => {
      const selected = symbol === defaultFrom ? 'selected' : '';
      return `<option value="${symbol}" ${selected}>${symbol}</option>`;
    }).join('');

    // Update to token select
    toTokenSelect.innerHTML = tokens.map(symbol => {
      const selected = symbol === defaultTo ? 'selected' : '';
      return `<option value="${symbol}" ${selected}>${symbol}</option>`;
    }).join('');

    // Trigger change events
    fromTokenSelect.dispatchEvent(new Event('change'));
    toTokenSelect.dispatchEvent(new Event('change'));
  }
}
