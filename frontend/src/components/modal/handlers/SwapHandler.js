/**
 * Swap Handler
 * Handles swap UI initialization and swap operations
 * 
 * @class SwapHandler
 * @description Handler for managing the Swap City modal UI and swap operations.
 * Handles token selection, balance loading, quote fetching, and swap execution.
 * Manages event listeners and UI updates for the swap interface.
 * 
 * @example
 * ```javascript
 * const swapHandler = new SwapHandler(modal);
 * await swapHandler.initUI();
 * await swapHandler.handleExecute(button);
 * ```
 */
import { SwapService } from '../../../services/SwapService.js';
import { SWAP_CONFIG, getSwapXpForSomiAmount } from '../../../config/swap.config.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { NetworkManager } from '../utils/NetworkManager.js';
import { SoundManager } from '../utils/SoundManager.js';

/**
 * Get the number of decimals for a token from config.
 * @param {string} symbol - Token symbol (e.g. 'WETH', 'USDC')
 * @returns {number}
 */
function getTokenDecimals(symbol) {
  return SWAP_CONFIG.tokenInfo[symbol]?.decimals ?? 18;
}

/**
 * Format a token amount using its full decimal precision.
 * Uses the token's native decimals from config so MAX shows the exact balance.
 * @param {string|number} value - The amount to format
 * @param {string} [tokenSymbol] - Token symbol to look up decimals (defaults to 18)
 * @returns {string}
 */
function formatTokenAmount(value, tokenSymbol) {
  const str = typeof value === 'string' ? value : String(value);
  const num = parseFloat(str);
  if (!num || num === 0) return '0';
  const decimals = tokenSymbol ? getTokenDecimals(tokenSymbol) : 18;
  // For display, cap at the token's decimals, strip trailing zeros
  return stripTrailingZeros(num.toFixed(decimals));
}

/**
 * Remove unnecessary trailing zeros from a decimal string.
 * '1.20400' → '1.204', '5.000000' → '5'
 */
function stripTrailingZeros(str) {
  if (!str.includes('.')) return str;
  let trimmed = str.replace(/0+$/, '');
  if (trimmed.endsWith('.')) trimmed = trimmed.slice(0, -1);
  return trimmed;
}

export class SwapHandler {
  /**
   * Create a new SwapHandler instance
   * 
   * @param {Object} modal - Modal instance with bodyEl and walletAddress properties
   * @constructor
   */
  constructor(modal) {
    this.modal = modal;
    this.currentFromBalance = 0;
    this.currentFromBalanceRaw = '0'; // raw balance string from service (full precision)
    this.currentSwapSelectorRole = null; // 'from' or 'to'
  }

  /**
   * Initialize swap UI
   * 
   * @returns {Promise<void>}
   * @description Initializes the swap UI by setting up event listeners for amount input,
   * token switching, and percent buttons. Loads token balances if wallet is connected.
   * Should be called when the swap modal is opened.
   * 
   * @example
   * ```javascript
   * await swapHandler.initUI();
   * ```
   */
  async initUI() {
    // Cleanup previous listeners if any
    this.cleanup();
    
    SwapService.init();
    
    // Initialize token selector popup (bridge-style)
    this.initTokenSelector();
    
    // Load balances if wallet connected
    await this.loadBalances();

    // Amount input - get quote on change (debounced to prevent excessive API calls)
    const fromAmountInput = this.modal.bodyEl.querySelector('#from-amount');
    if (fromAmountInput) {
      this.quoteTimeout = null;
      this.inputHandler = () => {
        const amt = fromAmountInput.value?.trim();
        const num = parseFloat(amt);
        const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
        const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
        const fromToken = fromBtn?.dataset?.token || fromBtn?.querySelector('[data-token-symbol]')?.textContent?.trim() || 'SOMI';
        const toToken = toBtn?.dataset?.token || toBtn?.querySelector('[data-token-symbol]')?.textContent?.trim() || 'WSOMI';
        if (!amt || isNaN(num) || num <= 0) {
          this.setXpDisplayEmpty();
        } else if (fromToken === 'SOMI' || fromToken === 'WSOMI') {
          this.setXpDisplayFromSomiAmount(num);
        }
        if (this.quoteTimeout) clearTimeout(this.quoteTimeout);
        this.quoteTimeout = setTimeout(() => this.handleQuote(), 500);
      };
      this.changeHandler = () => {
        if (this.quoteTimeout) clearTimeout(this.quoteTimeout);
        this.handleQuote();
      };
      this.focusHandler = () => {
        if (fromAmountInput.value === '0') fromAmountInput.value = '';
      };
      this.blurHandler = () => {
        if (fromAmountInput.value === '' || fromAmountInput.value === null) {
          fromAmountInput.value = '0';
        }
      };
      fromAmountInput.addEventListener('input', this.inputHandler);
      fromAmountInput.addEventListener('change', this.changeHandler);
      fromAmountInput.addEventListener('focus', this.focusHandler);
      fromAmountInput.addEventListener('blur', this.blurHandler);
    }

    // Switch tokens button
    const switchBtn = this.modal.bodyEl.querySelector('#switch-tokens');
    if (switchBtn) {
      this.switchHandler = () => this.handleSwitch();
      switchBtn.addEventListener('click', this.switchHandler);
    }

    // Percent buttons
    const percentBtns = this.modal.bodyEl.querySelectorAll('.swap-percent-btn');
    this.percentHandlers = [];
    percentBtns.forEach(btn => {
      const handler = () => {
        const percent = btn.dataset.percent;
        this.handlePercent(percent);
      };
      this.percentHandlers.push({ btn, handler });
      btn.addEventListener('click', handler);
    });

    // Slippage settings
    this.initSlippageSettings();

    // Show XP table toggle (i button)
    const showXpTableBtn = this.modal.bodyEl.querySelector('#swap-show-xp-table-btn');
    const xpTiersBox = this.modal.bodyEl.querySelector('#swap-xp-tiers-box');
    if (showXpTableBtn && xpTiersBox) {
      this.xpTableToggleHandler = () => {
        const isHidden = xpTiersBox.classList.toggle('hidden');
        const title = isHidden ? 'Show XP table' : 'Hide XP table';
        showXpTableBtn.title = title;
        showXpTableBtn.setAttribute('aria-label', title);
      };
      showXpTableBtn.addEventListener('click', this.xpTableToggleHandler);
    }
  }

  /**
   * Cleanup event listeners
   * 
   * @description Removes all event listeners and clears timeouts to prevent memory leaks.
   * Should be called when the modal is closed.
   * 
   * @example
   * ```javascript
   * swapHandler.cleanup();
   * ```
   */
  cleanup() {
    // Clear timeout
    if (this.quoteTimeout) {
      clearTimeout(this.quoteTimeout);
      this.quoteTimeout = null;
    }

    // Remove input listeners
    const fromAmountInput = this.modal.bodyEl?.querySelector('#from-amount');
    if (fromAmountInput && this.inputHandler) {
      fromAmountInput.removeEventListener('input', this.inputHandler);
      fromAmountInput.removeEventListener('change', this.changeHandler);
      fromAmountInput.removeEventListener('focus', this.focusHandler);
      fromAmountInput.removeEventListener('blur', this.blurHandler);
      this.inputHandler = null;
      this.changeHandler = null;
      this.focusHandler = null;
      this.blurHandler = null;
    }

    // Remove switch button listener
    const switchBtn = this.modal.bodyEl?.querySelector('#switch-tokens');
    if (switchBtn && this.switchHandler) {
      switchBtn.removeEventListener('click', this.switchHandler);
      this.switchHandler = null;
    }

    // Remove percent button listeners
    if (this.percentHandlers) {
      this.percentHandlers.forEach(({ btn, handler }) => {
        btn.removeEventListener('click', handler);
      });
      this.percentHandlers = [];
    }

    // Remove XP table toggle listener
    const showXpTableBtn = this.modal.bodyEl?.querySelector('#swap-show-xp-table-btn');
    if (showXpTableBtn && this.xpTableToggleHandler) {
      showXpTableBtn.removeEventListener('click', this.xpTableToggleHandler);
      this.xpTableToggleHandler = null;
    }
  }

  /**
   * Set XP reward display when no amount entered: show max tier hint (75 XP if 10+ SOMI).
   */
  setXpDisplayEmpty() {
    const xpRewardEl = this.modal.bodyEl?.querySelector('#swap-xp-reward');
    const xpRangeEl = this.modal.bodyEl?.querySelector('#swap-xp-range-badge');
    const quoteXpEl = this.modal.bodyEl?.querySelector('#quote-xp-reward');
    if (xpRewardEl) xpRewardEl.textContent = '75 XP';
    if (xpRangeEl) xpRangeEl.textContent = 'if 10+ SOMI';
    if (quoteXpEl) quoteXpEl.textContent = '75 XP';
  }

  /**
   * Update XP reward display from SOMI-equivalent amount (used on input and after quote).
   * @param {number} somiAmount - Transaction size in SOMI terms
   */
  setXpDisplayFromSomiAmount(somiAmount) {
    const xpReward = getSwapXpForSomiAmount(somiAmount);
    const label =
      somiAmount <= 2 ? '0–2 SOMI' :
      somiAmount <= 4 ? '2.01–4 SOMI' :
      somiAmount <= 6 ? '4.01–6 SOMI' :
      somiAmount <= 8 ? '6.01–8 SOMI' :
      somiAmount <= 10 ? '8.01–10 SOMI' :
      '10+ SOMI';
    const xpRewardEl = this.modal.bodyEl?.querySelector('#swap-xp-reward');
    const xpRangeEl = this.modal.bodyEl?.querySelector('#swap-xp-range-badge');
    const quoteXpEl = this.modal.bodyEl?.querySelector('#quote-xp-reward');
    const xpText = `+${xpReward} XP`;
    if (xpRewardEl) xpRewardEl.textContent = xpText;
    if (xpRangeEl) xpRangeEl.textContent = label;
    if (quoteXpEl) quoteXpEl.textContent = xpText;
  }

  /**
   * Initialize slippage preset buttons and custom input.
   * Updates SWAP_CONFIG.settings.slippageTolerance and refreshes the quote.
   */
  initSlippageSettings() {
    const presetBtns = this.modal.bodyEl.querySelectorAll('.slippage-preset-btn');
    const customInput = this.modal.bodyEl.querySelector('#custom-slippage-input');
    const customWrap = this.modal.bodyEl.querySelector('#slippage-custom-wrap');

    const setSlippage = (value) => {
      SWAP_CONFIG.settings.slippageTolerance = value;

      // Update preset active states
      presetBtns.forEach(btn => {
        const btnVal = parseFloat(btn.dataset.slippage);
        btn.classList.toggle('active', Math.abs(btnVal - value) < 0.00001);
      });

      // Update custom input highlight
      const matchesPreset = Array.from(presetBtns).some(b => Math.abs(parseFloat(b.dataset.slippage) - value) < 0.00001);
      if (customWrap) customWrap.classList.toggle('active', !matchesPreset);

      // Update displayed slippage in quote-info
      const slippageEl = this.modal.bodyEl.querySelector('#slippage-tolerance');
      if (slippageEl) slippageEl.textContent = `${(value * 100).toFixed(2)}%`;

      // Re-fetch quote with new slippage
      this.handleQuote();
    };

    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        if (customInput) customInput.value = '';
        setSlippage(parseFloat(btn.dataset.slippage));
      });
    });

    if (customInput) {
      customInput.addEventListener('input', () => {
        const raw = parseFloat(customInput.value);
        if (!isNaN(raw) && raw > 0 && raw <= 50) {
          setSlippage(raw / 100);
        }
      });
    }
  }

  /**
   * Initialize swap token selector popup (bridge-style)
   */
  initTokenSelector() {
    const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    
    if (!fromBtn && !toBtn) return;
    
    // Create token selector overlay (similar to bridge)
    let overlay = document.getElementById('swap-selector-overlay');
    let closeBtn;
    
    // Token listesi - hem mainnet hem testnet (QuickSwap official Somnia list)
    const tokens = [
      { symbol: 'SOMI', network: 'mainnet', logo: '/somniablack.png', chainLogo: '/somniablack.png', name: 'Somnia Token' },
      { symbol: 'WSOMI', network: 'mainnet', logo: '/somniablack.png', chainLogo: '/somniablack.png', name: 'Wrapped Somnia Token' },
      { symbol: 'USDC', network: 'mainnet', logo: 'https://raw.githubusercontent.com/QuickSwap/quickswap-default-token-list/main/assets/USDC.png', chainLogo: '/somniablack.png', name: 'USD Coin' },
      { symbol: 'USDT', network: 'mainnet', logo: 'https://raw.githubusercontent.com/QuickSwap/quickswap-default-token-list/main/assets/USDT.webp', chainLogo: '/somniablack.png', name: 'Tether USD' },
      { symbol: 'WETH', network: 'mainnet', logo: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2/logo.png', chainLogo: '/somniablack.png', name: 'Wrapped Ether' }
    ];
    
    if (!overlay) {
      const tokenItems = tokens.map(token => {
        const isTestnet = token.network === 'testnet';
        const iconStyle = token.icon ? `display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; color: #fff; background: rgba(255,255,255,0.1);` : '';
        const iconContent = token.icon || '';
        return `
          <div class="swap-token-item"
            data-token="${token.symbol}"
            data-network="${token.network}"
            data-token-icon="${token.logo}"
            data-chain-icon="${token.chainLogo}">
            <div class="swap-token-info">
              <div class="swap-token-logo" style="--token-icon:url('${token.logo}'); filter: ${isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'}; ${iconStyle}">
                ${iconContent}
                <div class="chain" style="--chain-icon:url('${token.chainLogo}'); filter: ${isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};"></div>
              </div>
              <div>
                <div class="swap-token-name">${token.symbol}</div>
                ${token.network === 'testnet' ? `<div class="swap-token-chain">Testnet</div>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');
      
      const tpl = `
        <style id="swap-selector-style">
          .swap-selector-overlay {
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,0.7);
            z-index: 3001; /* Modal overlay'den (3000) yüksek olmalı */
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .swap-selector-overlay.active { display: flex; }
          .swap-selector {
            width: 90%;
            max-width: 600px;
            max-height: 80vh;
            background: #050508;
            border: 1px solid rgba(255,255,255,0.08);
            border-radius: 18px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.75);
            display: flex;
            flex-direction: column;
            position: relative;
            overflow: hidden;
            color: #f6f1ff;
            font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
          }
          .swap-close-btn {
            position: absolute;
            top: 12px;
            right: 12px;
            background: rgba(255,255,255,0.08);
            border: 1px solid rgba(255,255,255,0.2);
            color: #fff;
            width: 32px;
            height: 32px;
            border-radius: 10px;
            cursor: pointer;
          }
          .swap-selector .panel-content {
            padding: 16px;
            overflow-y: auto;
            background: #0a0810;
            display: flex;
            flex-direction: column;
            gap: 16px;
          }
          .swap-search-input {
            width: 100%;
            padding: 12px 16px;
            background: rgba(255,255,255,0.05);
            border: 1px solid rgba(255,255,255,0.1);
            border-radius: 12px;
            color: #f6f1ff;
            font-size: 14px;
            font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
            outline: none;
            transition: all 0.2s ease;
          }
          .swap-search-input:focus {
            border-color: rgba(255,255,255,0.3);
            background: rgba(255,255,255,0.08);
          }
          .swap-search-input::placeholder {
            color: rgba(255,255,255,0.4);
          }
          .swap-select-title {
            font-size: 15px;
            font-weight: 700;
            letter-spacing: 0.2px;
            color: #f6f1ff;
            margin-bottom: 6px;
          }
          .swap-token-list {
            display: flex;
            flex-direction: column;
            gap: 10px;
          }
          .swap-token-item {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 12px;
            border-radius: 14px;
            background: #1e1e1e;
            border: 1px solid rgba(255,255,255,0.06);
            cursor: pointer;
          }
          .swap-token-item:hover {
            border-color: rgba(255,255,255,0.25);
            background: #252525;
            box-shadow: 0 6px 16px rgba(0,0,0,0.35);
          }
          .swap-token-info {
            display: flex;
            align-items: center;
            gap: 10px;
          }
          .swap-token-logo {
            width: 36px;
            height: 36px;
            border-radius: 18px;
            background: var(--token-icon, url('/somniablack.png')) center/cover no-repeat;
            position: relative;
            box-shadow: 0 0 12px rgba(255,255,255,0.12);
          }
          .swap-token-logo .chain {
            position: absolute;
            width: 14px;
            height: 14px;
            border-radius: 7px;
            bottom: -3px;
            right: -3px;
            background: var(--chain-icon, url('/somniablack.png')) center/cover no-repeat;
            border: 2px solid #1e1e1e;
            box-shadow: 0 0 6px rgba(0,0,0,0.35);
          }
          .swap-token-name { font-weight: 700; color: #f6f1ff; }
          .swap-token-chain { font-size: 13px; color: rgba(255,255,255,0.7); }
        </style>
        <div class="swap-selector-overlay" id="swap-selector-overlay">
          <div class="swap-selector">
            <button class="swap-close-btn" id="swap-selector-close">×</button>
            <div class="panel-content">
              <div class="swap-select-title">Select Token</div>
              <input type="text" class="swap-search-input" id="swap-token-search" placeholder="Search by name or symbol..." />
              <div class="swap-token-list">
                ${tokenItems}
              </div>
            </div>
          </div>
        </div>
      `;
      
      if (!document.getElementById('swap-selector-style')) {
        document.body.insertAdjacentHTML('beforeend', tpl);
      } else {
        document.body.insertAdjacentHTML('beforeend', tpl.replace(/<style[\s\S]*?<\/style>/, ''));
      }
      overlay = document.getElementById('swap-selector-overlay');
      closeBtn = document.getElementById('swap-selector-close');
    } else {
      // Overlay zaten varsa, token listesini güncelle
      const tokenList = overlay.querySelector('.swap-token-list');
      if (tokenList) {
        const tokenItemsHTML = tokens.map(token => {
          const isTestnet = token.network === 'testnet';
          const iconStyle = token.icon ? `display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: bold; color: #fff; background: rgba(255,255,255,0.1);` : '';
          const iconContent = token.icon || '';
          return `
            <div class="swap-token-item"
              data-token="${token.symbol}"
              data-network="${token.network}"
              data-token-icon="${token.logo}"
              data-chain-icon="${token.chainLogo}">
              <div class="swap-token-info">
                <div class="swap-token-logo" style="--token-icon:url('${token.logo}'); filter: ${isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'}; ${iconStyle}">
                  ${iconContent}
                  <div class="chain" style="--chain-icon:url('${token.chainLogo}'); filter: ${isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};"></div>
                </div>
                <div>
                  <div class="swap-token-name">${token.symbol}</div>
                  ${token.network === 'testnet' ? `<div class="swap-token-chain">Testnet</div>` : ''}
                </div>
              </div>
            </div>
          `;
        }).join('');
        tokenList.innerHTML = tokenItemsHTML;
      }
      closeBtn = document.getElementById('swap-selector-close');
    }
    
    if (!overlay || !closeBtn) return;
    
    // Her zaman güncel butonları al
    const currentFromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const currentToBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    
    // Setup token selection for FROM button
    if (currentFromBtn) {
      // Eski listener'ları temizle
      const newFromBtn = currentFromBtn.cloneNode(true);
      currentFromBtn.parentNode.replaceChild(newFromBtn, currentFromBtn);
      
      const finalFromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
      finalFromBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.currentSwapSelectorRole = 'from';
        // Search input'u temizle ve tüm tokenları göster
        const searchInputEl = overlay.querySelector('#swap-token-search');
        if (searchInputEl) {
          searchInputEl.value = '';
          const tokenItems = overlay.querySelectorAll('.swap-token-item');
          tokenItems.forEach(item => {
            item.style.display = 'flex';
          });
        }
        overlay.classList.add('active');
      });
    }
    
    // Setup token selection for TO button
    if (currentToBtn) {
      // Eski listener'ları temizle
      const newToBtn = currentToBtn.cloneNode(true);
      currentToBtn.parentNode.replaceChild(newToBtn, currentToBtn);
      
      const finalToBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
      finalToBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.currentSwapSelectorRole = 'to';
        // Search input'u temizle ve tüm tokenları göster
        const searchInputEl = overlay.querySelector('#swap-token-search');
        if (searchInputEl) {
          searchInputEl.value = '';
          const tokenItems = overlay.querySelectorAll('.swap-token-item');
          tokenItems.forEach(item => {
            item.style.display = 'flex';
          });
        }
        overlay.classList.add('active');
      });
    }
    
    // Close button
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      overlay.classList.remove('active');
    });
    
    // Close on overlay click
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.remove('active');
    });
    
    // Search functionality
    const searchInput = overlay.querySelector('#swap-token-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase().trim();
        const tokenItems = overlay.querySelectorAll('.swap-token-item');
        
        tokenItems.forEach(item => {
          const tokenSymbol = item.dataset.token.toLowerCase();
          const tokenName = item.querySelector('.swap-token-name')?.textContent.toLowerCase() || '';
          const network = item.dataset.network.toLowerCase();
          
          // Arama terimi token symbol, name veya network'te geçiyorsa göster
          if (tokenSymbol.includes(searchTerm) || 
              tokenName.includes(searchTerm) || 
              network.includes(searchTerm) ||
              searchTerm === '') {
            item.style.display = 'flex';
          } else {
            item.style.display = 'none';
          }
        });
      });
    }
    
    // Token selection - event delegation kullan (dinamik elementler için)
    const handleTokenClick = (e) => {
      const item = e.target.closest('.swap-token-item');
      if (!item) return;
      
      const token = item.dataset.token;
      const network = item.dataset.network;
      const tokenIcon = item.dataset.tokenIcon;
      const chainIcon = item.dataset.chainIcon;
      
      const finalFromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
      const finalToBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
      
      if (this.currentSwapSelectorRole === 'from' && finalFromBtn) {
        const symbolEl = finalFromBtn.querySelector('[data-token-symbol]');
        const networkEl = finalFromBtn.querySelector('[data-token-network]');
        if (symbolEl) symbolEl.textContent = token;
        // Sadece testnet tokenlarında network bilgisini göster
        if (networkEl) {
          if (network === 'testnet') {
            networkEl.textContent = 'Testnet';
            networkEl.style.display = 'block';
          } else {
            networkEl.style.display = 'none';
          }
        }
        finalFromBtn.style.setProperty('--token-icon', `url('${tokenIcon}')`);
        finalFromBtn.style.setProperty('--chain-icon', `url('${chainIcon}')`);
        finalFromBtn.dataset.token = token;
        finalFromBtn.dataset.network = network;
        const tokenInfo = SWAP_CONFIG.tokenInfo[token] || {};
        const isTestnet = tokenInfo.network === 'testnet';
        const iconEl = finalFromBtn.querySelector('.swap-token-icon');
        const badgeEl = finalFromBtn.querySelector('.badge');
        if (iconEl) iconEl.style.filter = isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
        if (badgeEl) badgeEl.style.filter = isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
        this.loadBalances();
        this.handleQuote();
      } else if (this.currentSwapSelectorRole === 'to' && finalToBtn) {
        const symbolEl = finalToBtn.querySelector('[data-token-symbol]');
        const networkEl = finalToBtn.querySelector('[data-token-network]');
        if (symbolEl) symbolEl.textContent = token;
        // Sadece testnet tokenlarında network bilgisini göster
        if (networkEl) {
          if (network === 'testnet') {
            networkEl.textContent = 'Testnet';
            networkEl.style.display = 'block';
          } else {
            networkEl.style.display = 'none';
          }
        }
        finalToBtn.style.setProperty('--token-icon', `url('${tokenIcon}')`);
        finalToBtn.style.setProperty('--chain-icon', `url('${chainIcon}')`);
        finalToBtn.dataset.token = token;
        finalToBtn.dataset.network = network;
        const tokenInfo = SWAP_CONFIG.tokenInfo[token] || {};
        const isTestnet = tokenInfo.network === 'testnet';
        const iconEl = finalToBtn.querySelector('.swap-token-icon');
        const badgeEl = finalToBtn.querySelector('.badge');
        if (iconEl) iconEl.style.filter = isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
        if (badgeEl) badgeEl.style.filter = isTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
        this.loadBalances();
        this.handleQuote();
      }
      
      overlay.classList.remove('active');
    };
    
    // Event delegation kullan - token list container'a ekle
    const tokenListContainer = overlay.querySelector('.swap-token-list');
    if (tokenListContainer) {
      // Eski listener'ı kaldır ve yenisini ekle
      tokenListContainer.removeEventListener('click', handleTokenClick);
      tokenListContainer.addEventListener('click', handleTokenClick);
    }
  }

  /**
   * Load token balances for swap UI
   * 
   * @returns {Promise<void>}
   * @description Loads and displays token balances for both 'from' and 'to' tokens.
   * Updates the balance display elements in the UI. Sets balances to 0 if wallet is not connected.
   * 
   * @example
   * ```javascript
   * await swapHandler.loadBalances();
   * ```
   */
  async loadBalances() {
    if (!this.modal.walletAddress) {
      // Set default balances to 0 if wallet not connected
      const fromBalanceEl = this.modal.bodyEl?.querySelector('#from-balance');
      const toBalanceEl = this.modal.bodyEl?.querySelector('#to-balance');
      if (fromBalanceEl) fromBalanceEl.textContent = 'Balance: 0.0000 SOMI';
      if (toBalanceEl) toBalanceEl.textContent = 'Balance: 0.0000 WSOMI';
      return;
    }

    const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    const fromBalanceEl = this.modal.bodyEl.querySelector('#from-balance');
    const toBalanceEl = this.modal.bodyEl.querySelector('#to-balance');

    if (!fromBtn || !toBtn) return;
    
    // Get token from dataset or from button text content as fallback
    let fromToken = fromBtn.dataset.token;
    let toToken = toBtn.dataset.token;
    
    // If dataset.token is not set, try to get from button text
    if (!fromToken) {
      const fromSymbolEl = fromBtn.querySelector('[data-token-symbol]');
      fromToken = fromSymbolEl?.textContent?.trim() || 'SOMI';
      fromBtn.dataset.token = fromToken; // Set it for future use
    }
    
    if (!toToken) {
      const toSymbolEl = toBtn.querySelector('[data-token-symbol]');
      toToken = toSymbolEl?.textContent?.trim() || 'WSOMI';
      toBtn.dataset.token = toToken; // Set it for future use
    }

    try {
      // Load from token balance
      const fromBalance = await SwapService.getTokenBalance(fromToken, this.modal.walletAddress);
      const fromBalanceNum = parseFloat(fromBalance || '0');
      if (fromBalanceEl) {
        fromBalanceEl.textContent = `Balance: ${formatTokenAmount(fromBalance, fromToken)} ${fromToken}`;
      }
      this.currentFromBalance = fromBalanceNum;
      this.currentFromBalanceRaw = fromBalance || '0';

      // Load to token balance
      const toBalance = await SwapService.getTokenBalance(toToken, this.modal.walletAddress);
      const toBalanceNum = parseFloat(toBalance || '0');
      if (toBalanceEl) {
        toBalanceEl.textContent = `Balance: ${formatTokenAmount(toBalance, toToken)} ${toToken}`;
      }
    } catch (error) {
      console.error('Error loading balances:', error);
      // Set error state
      if (fromBalanceEl) {
        fromBalanceEl.textContent = `Balance: 0.0000 ${fromToken || 'SOMI'}`;
      }
      if (toBalanceEl) {
        toBalanceEl.textContent = `Balance: 0.0000 ${toToken || 'WSOMI'}`;
      }
    }
  }

  /**
   * Handle percent button click
   * 
   * @param {string} percentStr - Percent value as string ('25', '50', '100')
   * @description Sets the input amount to a percentage of the current balance.
   * For native tokens (STT), reserves 0.01 for gas when using 100%.
   * 
   * @example
   * ```javascript
   * swapHandler.handlePercent('50'); // Sets amount to 50% of balance
   * ```
   */
  handlePercent(percentStr) {
    const fromInput = this.modal.bodyEl.querySelector('#from-amount');
    if (!fromInput || !this.currentFromBalance) return;

    const percent = percentStr === '100' ? 100 : parseInt(percentStr);
    const fromToken = this.modal.bodyEl.querySelector('#from-token')?.value;

    if (percent === 100) {
      // For MAX, use the raw balance string to preserve full precision
      let rawAmount = this.currentFromBalanceRaw || String(this.currentFromBalance);
      // Leave some for gas if using native token
      if (fromToken === 'STT' || fromToken === 'SOMI') {
        const adjusted = Math.max(0, parseFloat(rawAmount) - 0.01);
        rawAmount = formatTokenAmount(adjusted, fromToken);
      }
      fromInput.value = stripTrailingZeros(rawAmount);
    } else {
      const amount = (this.currentFromBalance * percent) / 100;
      fromInput.value = formatTokenAmount(amount, fromToken);
    }

    this.handleQuote();
  }

  /**
   * Handle token switch button
   * 
   * @returns {Promise<void>}
   * @description Swaps the 'from' and 'to' tokens, including their icons, network info,
   * and amounts. Reloads balances and fetches a new quote after switching.
   * 
   * @example
   * ```javascript
   * await swapHandler.handleSwitch();
   * ```
   */
  async handleSwitch() {
    const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    const fromAmountInput = this.modal.bodyEl.querySelector('#from-amount');
    const toAmountInput = this.modal.bodyEl.querySelector('#to-amount');

    if (!fromBtn || !toBtn) return;

    // Get token from dataset or from button text content as fallback
    let fromToken = fromBtn.dataset.token;
    let toToken = toBtn.dataset.token;
    
    // If dataset.token is not set, try to get from button text
    if (!fromToken) {
      const fromSymbolEl = fromBtn.querySelector('[data-token-symbol]');
      fromToken = fromSymbolEl?.textContent?.trim() || 'SOMI';
    }
    
    if (!toToken) {
      const toSymbolEl = toBtn.querySelector('[data-token-symbol]');
      toToken = toSymbolEl?.textContent?.trim() || 'WSOMI';
    }

    // Swap token selections
    const fromTokenIcon = fromBtn.style.getPropertyValue('--token-icon');
    const fromChainIcon = fromBtn.style.getPropertyValue('--chain-icon');
    const toTokenIcon = toBtn.style.getPropertyValue('--token-icon');
    const toChainIcon = toBtn.style.getPropertyValue('--chain-icon');
    const fromNetwork = fromBtn.dataset.network || 'mainnet';
    const toNetwork = toBtn.dataset.network || 'mainnet';
    
    // Swap button data
    fromBtn.dataset.token = toToken;
    fromBtn.dataset.network = toNetwork;
    toBtn.dataset.token = fromToken;
    toBtn.dataset.network = fromNetwork;
    
    // Swap button styles
    fromBtn.style.setProperty('--token-icon', toTokenIcon);
    fromBtn.style.setProperty('--chain-icon', toChainIcon);
    toBtn.style.setProperty('--token-icon', fromTokenIcon);
    toBtn.style.setProperty('--chain-icon', fromChainIcon);
    
    // Swap button text
    const fromSymbolEl = fromBtn.querySelector('[data-token-symbol]');
    const fromNetworkEl = fromBtn.querySelector('[data-token-network]');
    const toSymbolEl = toBtn.querySelector('[data-token-symbol]');
    const toNetworkEl = toBtn.querySelector('[data-token-network]');
    
    if (fromSymbolEl) fromSymbolEl.textContent = toToken;
    // Sadece testnet tokenlarında network bilgisini göster
    if (fromNetworkEl) {
      if (toNetwork === 'testnet') {
        fromNetworkEl.textContent = 'Testnet';
        fromNetworkEl.style.display = 'block';
      } else {
        fromNetworkEl.style.display = 'none';
      }
    }
    if (toSymbolEl) toSymbolEl.textContent = fromToken;
    // Sadece testnet tokenlarında network bilgisini göster
    if (toNetworkEl) {
      if (fromNetwork === 'testnet') {
        toNetworkEl.textContent = 'Testnet';
        toNetworkEl.style.display = 'block';
      } else {
        toNetworkEl.style.display = 'none';
      }
    }
    
    // Update filter effects
    const fromTokenInfo = SWAP_CONFIG.tokenInfo[toToken] || {};
    const toTokenInfo = SWAP_CONFIG.tokenInfo[fromToken] || {};
    const fromIsTestnet = fromTokenInfo.network === 'testnet';
    const toIsTestnet = toTokenInfo.network === 'testnet';
    const fromIconEl = fromBtn.querySelector('.swap-token-icon');
    const fromBadgeEl = fromBtn.querySelector('.badge');
    const toIconEl = toBtn.querySelector('.swap-token-icon');
    const toBadgeEl = toBtn.querySelector('.badge');
    if (fromIconEl) fromIconEl.style.filter = fromIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
    if (fromBadgeEl) fromBadgeEl.style.filter = fromIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
    if (toIconEl) toIconEl.style.filter = toIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';
    if (toBadgeEl) toBadgeEl.style.filter = toIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none';

    // Swap amounts
    if (fromAmountInput && toAmountInput) {
      const tempAmount = fromAmountInput.value;
      // toAmountInput is a div, use textContent
      const toAmountText = toAmountInput.textContent || '';
      fromAmountInput.value = toAmountText || '';
      toAmountInput.textContent = tempAmount || '';
    }

    // Reload balances and quote (async)
    await this.loadBalances();
    await this.handleQuote();
  }

  /**
   * Get and display swap quote
   * 
   * @returns {Promise<void>}
   * @description Fetches a swap quote from SwapService and updates the UI with the
   * estimated output amount, exchange rate, price impact, and fee. Handles wrapping/unwrapping
   * operations (1:1 rate) and regular swaps. Disables swap button if quote is invalid.
   * 
   * @example
   * ```javascript
   * await swapHandler.handleQuote();
   * ```
   */
  async handleQuote() {
    const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    if (!fromBtn || !toBtn) return;
    
    // Get token from dataset or from button text content as fallback
    let fromToken = fromBtn.dataset.token;
    let toToken = toBtn.dataset.token;
    
    // If dataset.token is not set, try to get from button text
    if (!fromToken) {
      const fromSymbolEl = fromBtn.querySelector('[data-token-symbol]');
      fromToken = fromSymbolEl?.textContent?.trim() || 'SOMI';
      fromBtn.dataset.token = fromToken; // Set it for future use
    }
    
    if (!toToken) {
      const toSymbolEl = toBtn.querySelector('[data-token-symbol]');
      toToken = toSymbolEl?.textContent?.trim() || 'WSOMI';
      toBtn.dataset.token = toToken; // Set it for future use
    }
    
    const amount = this.modal.bodyEl.querySelector('#from-amount')?.value;
    const toAmountInput = this.modal.bodyEl.querySelector('#to-amount');
    const swapBtn = this.modal.bodyEl.querySelector('#swap-btn');
    const quoteInfo = this.modal.bodyEl.querySelector('#quote-info');

    // Validate input
    if (!amount || parseFloat(amount) <= 0 || fromToken === toToken) {
      if (toAmountInput) toAmountInput.textContent = '0'; // to-amount is a div, use textContent
      if (quoteInfo) quoteInfo.classList.add('hidden');
      if (swapBtn && this.modal.walletAddress) swapBtn.disabled = true;
      const fromUsdEl = this.modal.bodyEl.querySelector('#from-usd-value');
      const toUsdEl   = this.modal.bodyEl.querySelector('#to-usd-value');
      if (fromUsdEl) { fromUsdEl.textContent = ''; fromUsdEl.classList.remove('has-value'); }
      if (toUsdEl)   { toUsdEl.textContent   = ''; toUsdEl.classList.remove('has-value'); }
      this.setXpDisplayEmpty();
      return;
    }

    try {
      let quote;
      
      // Check if this is a wrapping/unwrapping operation (Mainnet)
      if ((fromToken === 'SOMI' && toToken === 'WSOMI') || (fromToken === 'WSOMI' && toToken === 'SOMI')) {
        // 1:1 wrapping/unwrapping - output is same as input
        const inputAmountNum = parseFloat(amount);
        const slippageTolerance = SWAP_CONFIG.settings?.slippageTolerance ?? 0;
        quote = {
          fromToken,
          toToken,
          inputAmount: amount,
          outputAmount: formatTokenAmount(inputAmountNum, toToken), // 1:1 rate
          rate: '1.0',
          priceImpact: '< 0.01%',
          fee: '0',
          minimumReceived: (inputAmountNum * (1 - slippageTolerance)).toFixed(6),
          route: `${fromToken} -> ${toToken}`,
          estimated: false
        };
      } else {
        // Regular swap quote
        quote = await SwapService.getSwapQuote(fromToken, toToken, amount);
      }

      // Update output amount
      if (toAmountInput) {
        // quote.outputAmount is already formatted (e.g. "2.2604") — use it directly
        // to avoid floating-point precision artifacts from parseFloat → toFixed(18)
        const outStr = quote.outputAmount || '0';
        toAmountInput.textContent = parseFloat(outStr) > 0 ? outStr : '0';
      }

      // Show quote details
      if (quoteInfo) {
        quoteInfo.classList.remove('hidden');
      }

      // Update quote details
      const rateEl = this.modal.bodyEl.querySelector('#swap-rate');
      const impactEl = this.modal.bodyEl.querySelector('#price-impact');
      const feeEl = this.modal.bodyEl.querySelector('#swap-fee');
      const platformFeeEl = this.modal.bodyEl.querySelector('#platform-fee');
      const minReceivedEl = this.modal.bodyEl.querySelector('#min-received');
      const routeEl = this.modal.bodyEl.querySelector('#swap-route');
      const slippageEl = this.modal.bodyEl.querySelector('#slippage-tolerance');

      if (rateEl) {
        let rateText = `1 ${fromToken} = ${quote.rate} ${toToken}`;
        if (quote.estimated) {
          rateText += ' <span class="estimated-badge">EST</span>';
        }
        rateEl.innerHTML = rateText;
      }
      if (impactEl) {
        const impactNum = parseFloat(quote.priceImpact);
        impactEl.textContent = quote.priceImpact;
        impactEl.style.color = '';
        if (!isNaN(impactNum)) {
          if (impactNum < -20)      impactEl.style.color = '#ff4d4d';
          else if (impactNum < -5) impactEl.style.color = '#ffaa00';
        }
      }

      // Liquidity provider fee (AMM)
      if (impactEl) impactEl.textContent = quote.priceImpact;
      // Update XP reward from SOMI-equivalent amount (so user sees correct XP for this swap)
      const somiAmount = (fromToken === 'SOMI' || fromToken === 'WSOMI')
        ? parseFloat(amount)
        : (toToken === 'SOMI' || toToken === 'WSOMI')
          ? parseFloat(quote.outputAmount || 0)
          : 0;
      this.setXpDisplayFromSomiAmount(somiAmount);
      if (feeEl) {
        if ((fromToken === 'SOMI' && toToken === 'WSOMI') || (fromToken === 'WSOMI' && toToken === 'SOMI')) {
          feeEl.textContent = '0 (wrap/unwrap)';
        } else if (quote.fee) {
          feeEl.textContent = `${quote.fee} ${fromToken}`;
        } else {
          feeEl.textContent = '--';
        }
      }

      // Platform fee (Somiverse fee taken from input)
      const settings = SWAP_CONFIG.settings || {};
      if (platformFeeEl) {
        const isWrap = (fromToken === 'SOMI' && toToken === 'WSOMI') || (fromToken === 'WSOMI' && toToken === 'SOMI');
        if (isWrap) {
          platformFeeEl.textContent = '0 (wrap/unwrap)';
        } else if (quote.hops > 1) {
          // Multi-hop now goes through FeeSwapRouter — fee is charged
          const pctMulti = settings.platformFee != null ? (settings.platformFee * 100).toFixed(2) : null;
          platformFeeEl.textContent = pctMulti
            ? `${quote.platformFee} ${fromToken} (${pctMulti}%)`
            : `${quote.platformFee} ${fromToken}`;
        } else if (quote.platformFee && parseFloat(quote.platformFee) > 0) {
          const pct = settings.platformFee != null ? (settings.platformFee * 100).toFixed(2) : null;
          platformFeeEl.textContent = pct
            ? `${quote.platformFee} ${fromToken} (${pct}%)`
            : `${quote.platformFee} ${fromToken}`;
        } else if (settings.platformFee != null) {
          platformFeeEl.textContent = `${(settings.platformFee * 100).toFixed(2)}%`;
        } else {
          platformFeeEl.textContent = '--';
        }
      }

      // Slippage tolerance
      const slippageTolerance = typeof settings.slippageTolerance === 'number'
        ? settings.slippageTolerance
        : 0;
      if (slippageEl) {
        slippageEl.textContent = slippageTolerance
          ? `${(slippageTolerance * 100).toFixed(2)}%`
          : '--';
      }

      // Minimum received (based on current quote and slippage)
      if (minReceivedEl) {
        const quoteMin = parseFloat(quote.minimumReceived || '0');
        if (quoteMin > 0) {
          minReceivedEl.textContent = `${quoteMin.toFixed(6)} ${toToken}`;
        } else {
          const outNum = parseFloat(quote.outputAmount || '0');
          if (outNum > 0 && slippageTolerance >= 0) {
            const minOut = slippageTolerance > 0 ? outNum * (1 - slippageTolerance) : outNum;
            minReceivedEl.textContent = `${minOut.toFixed(6)} ${toToken}`;
          } else {
            minReceivedEl.textContent = `0 ${toToken}`;
          }
        }
      }

      // Route text — render as visual pills
      if (routeEl) {
        const rawRoute = quote.route || `${fromToken} -> ${toToken}`;
        const hops = rawRoute.split('->').map(s => s.trim()).filter(Boolean);
        if (hops.length > 1) {
          routeEl.innerHTML = hops.map((h, i) =>
            `<span class="hop">${h}</span>${i < hops.length - 1 ? '<span class="arrow">›</span>' : ''}`
          ).join('');
        } else {
          routeEl.textContent = rawRoute;
        }
      }

      // USD value display (async, non-blocking)
      const fromUsdEl = this.modal.bodyEl.querySelector('#from-usd-value');
      const toUsdEl   = this.modal.bodyEl.querySelector('#to-usd-value');
      const inputAmt     = parseFloat(amount) || 0;
      // Use full-precision raw amount for USD (not display-truncated outputAmount)
      const outputAmtRaw = parseFloat(quote.outputAmountRaw || quote.outputAmount) || 0;
      const platformFee  = SWAP_CONFIG.settings?.platformFee ?? 0.025;
      const isWrapUnwrap = (fromToken === 'SOMI' && toToken === 'WSOMI') ||
                           (fromToken === 'WSOMI' && toToken === 'SOMI');

      const formatUSD = (val) => {
        if (!isFinite(val) || val <= 0) return '';
        if (val >= 1000) return `≈ $${val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        if (val >= 0.01)   return `≈ $${val.toFixed(2)}`;
        if (val >= 0.0001) return `≈ $${val.toFixed(4)}`;
        return '';
      };

      if (fromUsdEl) { fromUsdEl.textContent = ''; fromUsdEl.classList.remove('has-value'); }
      if (toUsdEl)   { toUsdEl.textContent   = ''; toUsdEl.classList.remove('has-value'); }

      // Fetch both token prices in parallel
      Promise.allSettled([
        SwapService.getTokenUSDPrice(fromToken),
        SwapService.getTokenUSDPrice(toToken)
      ]).then(([fromResult, toResult]) => {
        const fromPrice = fromResult.status === 'fulfilled' ? fromResult.value : null;
        const toPrice   = toResult.status === 'fulfilled'   ? toResult.value   : null;

        // FROM USD
        if (fromPrice != null && inputAmt > 0 && fromUsdEl && fromUsdEl.isConnected) {
          const txt = formatUSD(inputAmt * fromPrice);
          if (txt) { fromUsdEl.textContent = txt; fromUsdEl.classList.add('has-value'); }
        }

        // Recalculate price impact from USD values (more accurate than token-amount estimate)
        if (!isWrapUnwrap && fromPrice != null && toPrice != null && inputAmt > 0 && outputAmtRaw > 0) {
          const fromUSD = inputAmt * fromPrice;
          const toUSD   = outputAmtRaw * toPrice;
          if (fromUSD > 0) {
            const impactPct = (toUSD - fromUSD) / fromUSD * 100; // negative = loss
            const impactStr = impactPct >= 0 ? `+${impactPct.toFixed(2)}%` : `${impactPct.toFixed(2)}%`;
            const impactElNow = this.modal.bodyEl.querySelector('#price-impact');
            if (impactElNow && impactElNow.isConnected) {
              impactElNow.textContent = impactStr;
              if      (impactPct < -20) impactElNow.style.color = '#ff4d4d';
              else if (impactPct < -5)  impactElNow.style.color = '#ffaa00';
              else                      impactElNow.style.color = '#4caf50';
            }
          }
        }

        // TO USD — prefer direct toPrice × raw output; fall back to fromUSD × netFactor
        if (outputAmtRaw > 0 && toUsdEl && toUsdEl.isConnected) {
          let toUSDVal = null;
          if (toPrice != null) {
            toUSDVal = outputAmtRaw * toPrice;
          } else if (fromPrice != null) {
            const fromUSDVal = inputAmt * fromPrice;
            toUSDVal = fromUSDVal * (isWrapUnwrap ? 1.0 : (1 - platformFee));
          }
          if (toUSDVal != null) {
            const baseTxt = formatUSD(toUSDVal);
            if (baseTxt) {
              // Show value-loss warning when the received USD is significantly below sent USD
              const fromUSDVal = fromPrice != null ? inputAmt * fromPrice : null;
              if (!isWrapUnwrap && fromUSDVal > 1 && toUSDVal > 0) {
                const lossPct = (fromUSDVal - toUSDVal) / fromUSDVal * 100;
                if (lossPct > 5) {
                  const color = lossPct > 20 ? '#ff4d4d' : '#ffaa00';
                  toUsdEl.innerHTML = `${baseTxt} <span style="color:${color};font-size:0.85em;">(-${lossPct.toFixed(1)}%)</span>`;
                  toUsdEl.classList.add('has-value');
                } else {
                  toUsdEl.textContent = baseTxt;
                  toUsdEl.classList.add('has-value');
                }
              } else {
                toUsdEl.textContent = baseTxt;
                toUsdEl.classList.add('has-value');
              }
            }
          }
        }
      });

      // Show quote info
      if (quoteInfo) quoteInfo.classList.remove('hidden');

      // Enable swap button
      if (swapBtn && this.modal.walletAddress) {
        swapBtn.disabled = false;
        const btnText = swapBtn.querySelector('.btn-text');
        if (btnText) {
          if (fromToken === 'SOMI' && toToken === 'WSOMI') {
            btnText.textContent = 'WRAP SOMI';
          } else if (fromToken === 'WSOMI' && toToken === 'SOMI') {
            btnText.textContent = 'UNWRAP WSOMI';
          } else {
            btnText.textContent = 'SWAP TOKENS';
          }
        }
      }

    } catch (error) {
      console.error('Quote error:', error);
      if (toAmountInput) toAmountInput.textContent = '0'; // to-amount is a div, use textContent
      if (quoteInfo) quoteInfo.classList.add('hidden');
      // Use modal's showMessage method
      this.modal.showMessage('Failed to get quote: ' + error.message, 'error');
      this.setXpDisplayEmpty();
    }
  }

  /**
   * Execute swap transaction
   * 
   * @param {HTMLElement} button - Swap button element
   * @returns {Promise<void>}
   * @description Executes the swap transaction using SwapService. Validates input,
   * shows loading state, handles wrapping/unwrapping operations, and displays success/error messages.
   * Dispatches refreshDomainName event after successful swap.
   * 
   * @example
   * ```javascript
   * const swapBtn = document.querySelector('#swap-btn');
   * await swapHandler.handleExecute(swapBtn);
   * ```
   */
  async handleExecute(button) {
    // Check wallet connection
    if (!this.modal.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      this.modal.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const fromBtn = this.modal.bodyEl.querySelector('#swap-from-btn');
    const toBtn = this.modal.bodyEl.querySelector('#swap-to-btn');
    if (!fromBtn || !toBtn) return;
    
    const fromToken = fromBtn.dataset.token || 'SOMI';
    const toToken = toBtn.dataset.token || 'WSOMI';
    const amount = this.modal.bodyEl.querySelector('#from-amount')?.value;

    // Validate
    if (!amount || parseFloat(amount) <= 0) {
      this.modal.showMessage('Please enter a valid amount', 'error');
      return;
    }

    if (fromToken === toToken) {
      this.modal.showMessage('Cannot swap same token', 'error');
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
      let result;

      // Check if this is a wrapping/unwrapping operation (Mainnet)
      if (fromToken === 'SOMI' && toToken === 'WSOMI') {
        // Wrap native SOMI to WSOMI
        result = await SwapService.wrapSOMI(amount);
      } else if (fromToken === 'WSOMI' && toToken === 'SOMI') {
        // Unwrap WSOMI to native SOMI
        result = await SwapService.unwrapWSOMI(amount);
      } else {
        // Regular swap (Testnet: STT ↔ USDT)
        result = await SwapService.swapTokens(fromToken, toToken, amount);
      }

      if (result.success) {
        // Play success sound
        SoundManager.playActionSuccessSound('swap');
        
        // Show XP Popup (dynamic XP from result)
        const xp = result.xpReward != null ? result.xpReward : 10;
        NotificationManager.showXPPopup('SWAP COMPLETED', xp);

        // Show transaction link
        if (result.txHash) {
          NotificationManager.showTxLink(result.txHash);
        }

        // Reload balances after successful swap
        setTimeout(async () => {
          await this.loadBalances();
          // Clear input
          const fromAmountInput = this.modal.bodyEl.querySelector('#from-amount');
          const toAmountInput = this.modal.bodyEl.querySelector('#to-amount');
          if (fromAmountInput) fromAmountInput.value = '';
          if (toAmountInput) toAmountInput.textContent = ''; // to-amount is a div, use textContent
          const quoteInfo = this.modal.bodyEl.querySelector('#quote-info');
          if (quoteInfo) quoteInfo.classList.add('hidden');
          
          // Refresh domain name in header after swap (domain name might have been lost)
          if (this.modal.walletAddress) {
            window.dispatchEvent(new CustomEvent('refreshDomainName', {
              detail: { account: this.modal.walletAddress }
            }));
          }
        }, 2000);
      }

    } catch (error) {
      console.error('Swap error:', error);
      this.modal.showMessage(error.message, 'error');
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
   * Refresh swap modal content
   */
  async refreshContent() {
    const { generateSwapContent } = await import('../../ModalContent.js');
    this.modal.bodyEl.innerHTML = await generateSwapContent(this.modal.walletAddress);
    await this.initUI();
  }
}
