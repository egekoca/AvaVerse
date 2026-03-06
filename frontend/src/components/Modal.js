/**
 * Modal Component
 * HUD-style modal window system with action handlers
 * 
 * @class Modal
 * @description Main modal component for displaying building interactions (Swap City, Lending Tower,
 * Domain Service, Bridge). Manages modal lifecycle, delegates actions to specialized handlers,
 * and handles wallet connection events.
 * 
 * @example
 * ```javascript
 * const modal = new Modal();
 * modal.open('swap', { title: 'SWAP CITY' });
 * ```
 */
import { SwapService } from '../services/SwapService.js';
import { GearboxService } from '../services/GearboxService.js';
import { domainService } from '../services/DomainService.js';
import { BridgeService } from '../services/BridgeService.js';
import { QuestService } from '../services/QuestService.js';
import { SWAP_CONFIG } from '../config/swap.config.js';
import { NotificationManager } from './modal/utils/NotificationManager.js';
import { NetworkManager } from './modal/utils/NetworkManager.js';
import { SoundManager } from './modal/utils/SoundManager.js';
import { GameHandler } from './modal/handlers/GameHandler.js';
import { SwapHandler } from './modal/handlers/SwapHandler.js';
import { LendingHandler } from './modal/handlers/LendingHandler.js';
import { DomainHandler } from './modal/handlers/DomainHandler.js';
import { BridgeHandler } from './modal/handlers/BridgeHandler.js';
import { NFTHandler } from './modal/handlers/NFTHandler.js';

export class Modal {
  constructor() {
    this.overlay = null;
    this.modal = null;
    this.titleEl = null;
    this.bodyEl = null;
    this.isOpen = false;
    this.onClose = null;
    this.currentType = null;
    this.walletAddress = null;
    
    // Initialize handlers
    this.gameHandler = new GameHandler(this);
    this.swapHandler = new SwapHandler(this);
    this.lendingHandler = new LendingHandler(this);
    this.domainHandler = new DomainHandler(this);
    this.bridgeHandler = new BridgeHandler(this);
    this.nftHandler = new NFTHandler(this);
    
    this.create();
    this.setupWalletListener();
  }

  create() {
    // Overlay
    this.overlay = document.createElement('div');
    this.overlay.id = 'modal-overlay';
    
    // Modal
    this.modal = document.createElement('div');
    this.modal.id = 'game-modal';
    this.modal.innerHTML = `
      <div class="modal-header">
        <div>
          <h2 class="modal-title" id="m-title">TITLE</h2>
        </div>
        <div class="modal-header-center" id="modal-header-center"></div>
        <div class="modal-header-actions" id="modal-header-actions"></div>
        <button class="close-btn" id="modal-close">×</button>
      </div>
      <div class="modal-body" id="m-body"></div>
      <div class="modal-footer">
        <span>/// SYSTEM READY</span>
        <span>V.2.1.0</span>
      </div>
    `;

    this.overlay.appendChild(this.modal);
    document.body.appendChild(this.overlay);

    // Element references
    this.titleEl = this.modal.querySelector('#m-title');
    this.bodyEl = this.modal.querySelector('#m-body');
    this.footerEl = this.modal.querySelector('.modal-footer');

    // Event listeners
    this.modal.querySelector('#modal-close').addEventListener('click', () => this.close());
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });

    // Close with Escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });

    // Interaction delegation
    this.bodyEl.addEventListener('click', (e) => {
      // Action buttons
      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        this.handleAction(actionBtn.dataset.action, actionBtn);
        return;
      }

      // Swap Percent buttons
      if (e.target.classList.contains('percent-btn')) {
        this.swapHandler.handlePercent(e.target.textContent);
      }

      // Bridge Percent buttons
      if (e.target.classList.contains('bridge-percent-btn')) {
        this.bridgeHandler.handlePercent(e.target);
        return;
      }

      // Swap Switch button - handled in initSwapUI for SWAP type modals
    });

      // Input listener for swap calculation (legacy - now handled in initSwapUI)
      this.bodyEl.addEventListener('input', (e) => {
        if (e.target.classList.contains('cyber-input') && e.target.closest('.from-box')) {
          // Only trigger if swap modal is open and handler exists
          if (this.currentType === 'SWAP' && this.swapHandler) {
            this.swapHandler.handleQuote();
          }
        }
      });
  }

  setupWalletListener() {
    // Listen for wallet connection
    window.addEventListener('walletConnected', async (e) => {
      this.walletAddress = e.detail.account;
      // Refresh content if modal is open
      if (this.isOpen) {
        if (this.currentType === 'GAME') {
          // Game house doesn't need refresh
        } else if (this.currentType === 'SWAP') {
          this.swapHandler.loadBalances();
        } else if (this.currentType === 'LEND') {
          this.lendingHandler.loadData();
        } else if (this.currentType === 'DOMAIN') {
          this.domainHandler.refreshContent();
        } else if (this.currentType === 'MINT') {
          // Update NFT buttons when wallet connects while modal is open
          this.refreshNFTButtons(true);
        }
      }
    });

    window.addEventListener('walletDisconnected', () => {
      this.walletAddress = null;
      if (this.isOpen) {
        if (this.currentType === 'GAME') {
          // Game house doesn't need refresh
        } else if (this.currentType === 'SWAP') {
          this.swapHandler.refreshContent();
        } else if (this.currentType === 'LEND') {
          this.lendingHandler.refreshContent();
        } else if (this.currentType === 'MINT') {
          // Update NFT buttons when wallet disconnects while modal is open
          this.refreshNFTButtons(false);
        }
      }
    });
  }

  open(title, content, color = null, type = null) {
    this.modal.classList.remove('modal--game-house');
    // Clear back button when opening a non-game modal
    this.setHeaderBack(false);
    if (type === 'GAME') {
      this.titleEl.textContent = 'GAME HOUSE';
      this.modal.classList.add('modal--game-house');
    } else {
      this.titleEl.textContent = title;
    }
    this.bodyEl.innerHTML = content;
    this.currentType = type;
    
    if (color) {
      const colorHex = '#' + color.toString(16).padStart(6, '0');
      document.documentElement.style.setProperty('--theme-color', colorHex);
    }
    
    this.overlay.classList.add('active');
    this.isOpen = true;

    // Call onOpen callback if set
    if (this.onOpen) {
      this.onOpen();
    }

    // Initialize game house UI if needed
    if (type === 'GAME') {
      // Show game selection and load latest games when modal opens
      setTimeout(() => this.gameHandler.showGameSelection(), 100);
    }

    // Initialize swap UI if needed
    if (type === 'SWAP') {
      // initSwapUI will be called after content is loaded
      setTimeout(async () => {
        await this.swapHandler.initUI();
        // Initialize network switch if present
        await NetworkManager.initNetworkSwitch(this.bodyEl);
      }, 100);
    }

    // Initialize lending UI if needed
    if (type === 'LEND') {
      setTimeout(() => this.lendingHandler.initUI(), 100);
    }

    // Initialize domain UI if needed
    if (type === 'DOMAIN') {
      setTimeout(async () => await this.domainHandler.initUI(), 100);
    }

    // Initialize NFT UI if needed
    if (type === 'MINT') {
      setTimeout(async () => await this.nftHandler.initUI(), 100);
    }

    // Hide footer for lending/swap/game/bridge/mint modals, but show custom footer for domain
    if (type === 'LEND' || type === 'SWAP' || type === 'GAME' || type === 'BRIDGE' || type === 'MINT') {
      if (this.footerEl) this.footerEl.style.display = 'none';
    } else if (type === 'DOMAIN') {
      // Show footer for domain modal with custom content
      if (this.footerEl) {
        this.footerEl.style.display = 'flex';
        this.footerEl.style.justifyContent = 'center';
        this.footerEl.innerHTML = `
          <a 
            href="https://www.somnia.domains/" 
            target="_blank" 
            rel="noopener noreferrer"
            style="display: flex; align-items: center; gap: 8px; text-decoration: none; color: rgba(255,255,255,0.7); font-family: 'Courier New', monospace; font-size: 0.85em; transition: all 0.3s;"
            onmouseover="this.style.color='var(--theme-color, #aa00ff)'"
            onmouseout="this.style.color='rgba(255,255,255,0.7)'"
          >
            <img src="/somniablack.png" alt="Somnia" style="width: 20px; height: 20px; border-radius: 50%;" />
            <span>Powered by Somnia Domain Service</span>
          </a>
        `;
      }
    } else if (this.footerEl) {
      this.footerEl.style.display = '';
      this.footerEl.innerHTML = `
        <span>/// SYSTEM READY</span>
        <span>V.2.1.0</span>
      `;
    }

    // Hide subtitle/system status for game, domain, bridge, and mint modals
    const subtitleEl = this.modal.querySelector('.modal-subtitle');
    const systemStatusEl = this.modal.querySelector('.system-status');
    if (type === 'GAME' || type === 'DOMAIN' || type === 'BRIDGE' || type === 'MINT') {
      if (subtitleEl) subtitleEl.style.display = 'none';
      if (systemStatusEl) systemStatusEl.style.display = 'none';
    } else {
      if (subtitleEl) subtitleEl.style.display = '';
      if (systemStatusEl) systemStatusEl.style.display = '';
    }

    // Bridge UI init
    if (type === 'BRIDGE') {
      setTimeout(() => {
        this.bridgeHandler.initUI();
        this.bridgeHandler.loadBalances();
      }, 50);
    }

    // Auto-focus on first interactive element
    setTimeout(() => {
      const focusable = this.bodyEl.querySelector('input:not([disabled]), button:not([disabled]), select:not([disabled]), textarea:not([disabled])');
      if (focusable) {
        focusable.focus();
      }
    }, 50);
  }

  /**
   * Init bridge UI (token selector panel)
   */
  initBridgeUI() {
    // Update bridge button state based on input value
    const amountInput = this.bodyEl.querySelector('.bridge-amount-value');
    const bridgeButton = this.bodyEl.querySelector('.bridge-btn');
    
    if (amountInput && bridgeButton) {
      // Initial state
      this.bridgeHandler.updateButtonState(amountInput, bridgeButton);
      
      // Listen for input changes
      amountInput.addEventListener('input', () => {
        this.bridgeHandler.updateButtonState(amountInput, bridgeButton);
      });
    }
    
    // Existing bridge percent button handlers
    const sellBtn = this.bodyEl.querySelector('.bridge-token-btn[data-token-role="sell"]');
    let overlay = document.getElementById('bridge-selector-overlay');
    let closeBtn = document.getElementById('bridge-selector-close');

    // Create overlay in body if missing
    if (!overlay) {
      const tpl = `
        <style id="bridge-selector-style">
          .bridge-selector-overlay {
            display: none;
            position: fixed;
            inset: 0;
            background: rgba(0,0,0,0.7);
            z-index: 2000;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .bridge-selector-overlay.active { display: flex; }
        .bridge-selector {
          width: 90%;
          max-width: 960px;
          max-height: 80vh;
          background: #050508;
          border: 1px solid rgba(255,255,255,0.08);
          border-radius: 18px;
          box-shadow: 0 20px 60px rgba(0,0,0,0.75);
          display: grid;
          grid-template-columns: 240px 1fr;
          position: relative;
          overflow: hidden;
          color: #f6f1ff;
          font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
        }
        .bridge-close-btn {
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
        .bridge-selector .panel-left {
          background: #0c0a12;
          border-right: 1px solid rgba(255,255,255,0.08);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .bridge-selector .panel-right {
          padding: 16px;
          overflow-y: auto;
          background: #0a0810;
        }
        .bridge-select-title {
          font-size: 15px;
          font-weight: 700;
          letter-spacing: 0.2px;
          color: #f6f1ff;
          margin-bottom: 6px;
        }
        .bridge-network-item {
          padding: 10px 12px;
          border-radius: 12px;
          background: rgba(255,255,255,0.04);
          border: 1px solid rgba(255,255,255,0.06);
          cursor: pointer;
          font-weight: 700;
          color: #f6f1ff;
          display: flex;
          align-items: center;
          gap: 10px;
          transition: all 0.15s ease;
        }
        .bridge-network-icon {
          width: 22px;
          height: 22px;
          border-radius: 11px;
          background: var(--chain-icon, url('/somniablack.png')) center/cover no-repeat;
          box-shadow: 0 0 8px rgba(0,0,0,0.35);
        }
        .bridge-network-item.active,
        .bridge-network-item:hover {
          border-color: rgba(255,255,255,0.25);
          background: rgba(255,255,255,0.12);
        }
        .bridge-token-list {
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .bridge-token-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px;
          border-radius: 14px;
          background: #1e1e1e;
          border: 1px solid rgba(255,255,255,0.06);
          cursor: pointer;
        }
        .bridge-token-item:hover {
          border-color: rgba(255,255,255,0.25);
          background: #252525;
          box-shadow: 0 6px 16px rgba(0,0,0,0.35);
        }
        .bridge-token-info {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .bridge-token-logo {
          width: 36px;
          height: 36px;
          border-radius: 18px;
          background: var(--token-icon, url('/somniablack.png')) center/cover no-repeat;
          position: relative;
          box-shadow: 0 0 12px rgba(255,255,255,0.12);
        }
        .bridge-token-logo .chain {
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
        .bridge-token-name { font-weight: 700; color: #f6f1ff; }
        .bridge-token-chain { font-size: 13px; color: rgba(255,255,255,0.7); }
        .bridge-badge { font-size: 12px; color: rgba(255,255,255,0.65); }
        </style>
        <div class="bridge-selector-overlay" id="bridge-selector-overlay">
          <div class="bridge-selector">
            <button class="bridge-close-btn" id="bridge-selector-close">×</button>
            <div class="panel-left">
              <div class="bridge-select-title">Networks</div>
              <div class="bridge-network-item active" data-network="all" data-chain-icon="/somniablack.png">
                <div class="bridge-network-icon" style="--chain-icon:url('/somniablack.png');"></div>
                <span>All Networks</span>
              </div>
              <div class="bridge-network-item" data-network="base" data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png">
                <div class="bridge-network-icon" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png');"></div>
                <span>Base</span>
              </div>
              <div class="bridge-network-item" data-network="ethereum" data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png">
                <div class="bridge-network-icon" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png');"></div>
                <span>Ethereum</span>
              </div>
            </div>
            <div class="panel-right">
              <div class="bridge-select-title">Tokens</div>
              <div class="bridge-token-list">
              <div class="bridge-token-item"
                data-token="ETH"
                data-network="base"
                data-token-icon="https://assets.coingecko.com/coins/images/279/large/ethereum.png"
                data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png">
                <div class="bridge-token-info">
                  <div class="bridge-token-logo" style="--token-icon:url('https://assets.coingecko.com/coins/images/279/large/ethereum.png');">
                    <div class="chain" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png');"></div>
                  </div>
                  <div>
                    <div class="bridge-token-name">ETH</div>
                    <div class="bridge-token-chain">Base</div>
                  </div>
                </div>
                <div class="bridge-badge">0x...0030</div>
              </div>
              <div class="bridge-token-item"
                data-token="USDC"
                data-network="base"
                data-token-icon="https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png"
                data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png">
                <div class="bridge-token-info">
                  <div class="bridge-token-logo" style="--token-icon:url('https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png');">
                    <div class="chain" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png');"></div>
                  </div>
                  <div>
                    <div class="bridge-token-name">USDC</div>
                    <div class="bridge-token-chain">Base</div>
                  </div>
                </div>
                <div class="bridge-badge">0x...USDC</div>
              </div>
              <div class="bridge-token-item"
                data-token="ETH"
                data-network="ethereum"
                data-token-icon="https://assets.coingecko.com/coins/images/279/large/ethereum.png"
                data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png">
                <div class="bridge-token-info">
                  <div class="bridge-token-logo" style="--token-icon:url('https://assets.coingecko.com/coins/images/279/large/ethereum.png');">
                    <div class="chain" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png');"></div>
                  </div>
                  <div>
                    <div class="bridge-token-name">ETH</div>
                    <div class="bridge-token-chain">Ethereum</div>
                  </div>
                </div>
                <div class="bridge-badge">0x...0030</div>
              </div>
              <div class="bridge-token-item"
                data-token="USDC"
                data-network="ethereum"
                data-token-icon="https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png"
                data-chain-icon="https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png">
                <div class="bridge-token-info">
                  <div class="bridge-token-logo" style="--token-icon:url('https://assets.coingecko.com/coins/images/6319/large/USD_Coin_icon.png');">
                    <div class="chain" style="--chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png');"></div>
                  </div>
                  <div>
                    <div class="bridge-token-name">USDC</div>
                    <div class="bridge-token-chain">Ethereum</div>
                  </div>
                </div>
                <div class="bridge-badge">0x...USDC</div>
              </div>
              </div>
            </div>
          </div>
        </div>
      `;
      if (!document.getElementById('bridge-selector-style')) {
        const styleEl = document.createElement('div');
        styleEl.innerHTML = tpl;
        document.body.insertAdjacentHTML('beforeend', tpl);
      } else {
        // Only overlay if style already exists
        document.body.insertAdjacentHTML('beforeend', tpl.replace(/<style[\s\S]*?<\/style>/, ''));
      }
      overlay = document.getElementById('bridge-selector-overlay');
      closeBtn = document.getElementById('bridge-selector-close');
    }
    if (!sellBtn || !overlay || !closeBtn) return;

    const symbolEl = sellBtn.querySelector('[data-token-symbol]');
    const chainEl = sellBtn.querySelector('[data-token-chain]');

    const setSelection = (token, network, tokenIcon, chainIcon, label) => {
      if (symbolEl) symbolEl.textContent = token;
      if (chainEl) chainEl.textContent = label || network;
      sellBtn.style.setProperty('--token-icon', `url('${tokenIcon}')`);
      sellBtn.style.setProperty('--chain-icon', `url('${chainIcon}')`);
      sellBtn.dataset.token = token;
      sellBtn.dataset.network = network;
    };

    const openOverlay = () => overlay.classList.add('active');
    const closeOverlay = () => overlay.classList.remove('active');

    sellBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openOverlay();
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeOverlay();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeOverlay();
    });

    const filterTokens = (network) => {
      overlay.querySelectorAll('.bridge-token-item').forEach(item => {
        if (network === 'all' || item.dataset.network === network) {
          item.style.display = 'flex';
        } else {
          item.style.display = 'none';
        }
      });
    };

    overlay.querySelectorAll('.bridge-network-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const net = item.dataset.network || 'all';
        overlay.querySelectorAll('.bridge-network-item').forEach(n => n.classList.remove('active'));
        item.classList.add('active');
        filterTokens(net);
      });
    });

    overlay.querySelectorAll('.bridge-token-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        const token = item.dataset.token || 'ETH';
        const network = item.dataset.network || 'base';
        const tokenIcon = item.dataset.tokenIcon || 'https://assets.coingecko.com/coins/images/279/large/ethereum.png';
        const chainIcon = item.dataset.chainIcon || 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png';
        const label = network === 'ethereum' ? 'Ethereum' : network.charAt(0).toUpperCase() + network.slice(1);
        setSelection(token, network, tokenIcon, chainIcon, label);
        closeOverlay();
        // Reload balance after token selection
        setTimeout(() => this.bridgeHandler.loadBalances(), 100);
      });
    });

    // default view: show all and preselect Ethereum / ETH (bridge supports Ethereum→Somnia)
    filterTokens('all');
    setSelection(
      'ETH',
      'ethereum',
      'https://assets.coingecko.com/coins/images/279/large/ethereum.png',
      'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/info/logo.png',
      'Ethereum'
    );
  }

  close() {
    // Cleanup handlers before closing to prevent memory leaks
    this.cleanupHandlers();
    
    this.modal.classList.remove('modal--game-house');
    this.overlay.classList.remove('active');
    this.isOpen = false;
    this.currentType = null;
    
    // Reset footer to default
    if (this.footerEl) {
      this.footerEl.style.justifyContent = 'space-between';
      this.footerEl.innerHTML = `
        <span>/// SYSTEM READY</span>
        <span>V.2.1.0</span>
      `;
    }
    
    if (this.onClose) this.onClose();
  }

  /**
   * Cleanup handler event listeners to prevent memory leaks
   */
  cleanupHandlers() {
    // Call cleanup on all handlers
    if (this.gameHandler && typeof this.gameHandler.cleanup === 'function') {
      this.gameHandler.cleanup();
    }
    if (this.swapHandler && typeof this.swapHandler.cleanup === 'function') {
      this.swapHandler.cleanup();
    }
    if (this.domainHandler && typeof this.domainHandler.cleanup === 'function') {
      this.domainHandler.cleanup();
    }
    if (this.lendingHandler && typeof this.lendingHandler.cleanup === 'function') {
      this.lendingHandler.cleanup();
    }
    if (this.bridgeHandler && typeof this.bridgeHandler.cleanup === 'function') {
      this.bridgeHandler.cleanup();
    }
  }

  /**
   * Handle action button clicks
   */
  async handleAction(action, button) {
    switch (action) {
      case 'play-coinflip':
        this.gameHandler.startGame('coinflip');
        break;
      case 'play-dice':
        this.gameHandler.startGame('dice');
        break;
      case 'swap':
        await this.swapHandler.handleExecute(button);
        break;
      case 'deposit':
        await this.lendingHandler.handleDeposit(button);
        break;
      case 'withdraw':
        await this.lendingHandler.handleWithdraw(button);
        break;
      case 'domain-register':
        await this.domainHandler.handleRegister(button);
        break;
      case 'domain-refresh':
        await this.domainHandler.handleRefresh(button);
        break;
      case 'domain-set-primary':
        await this.domainHandler.handleSetPrimary(button);
        break;
      case 'domain-clear-primary':
        await this.domainHandler.handleClearPrimary(button);
        break;
      case 'domain-renew':
        // Domain renewal - check if handler has this method
        if (this.domainHandler.handleRenew) {
          await this.domainHandler.handleRenew(button);
        } else {
          this.showMessage('Domain renewal not yet implemented', 'warning');
        }
        break;
      case 'domain-connect':
        // Trigger wallet connect
        window.dispatchEvent(new CustomEvent('requestWalletConnect'));
        break;
      case 'bridge':
        await this.bridgeHandler.handleExecute(button);
        break;
      case 'lend':
        // Legacy support - redirect to deposit
        await this.lendingHandler.handleDeposit(button);
        break;
      case 'mint':
        await this.nftHandler.handleMint(button);
        break;
      case 'voidrun-share-win':
        if (this.gameHandler?.voidrunHandler?.showShareWinPopup) {
          this.gameHandler.voidrunHandler.showShareWinPopup();
        }
        break;
      case 'deploy-nft':
        if (this.nftHandler && typeof this.nftHandler.handleDeploy === 'function') {
          await this.nftHandler.handleDeploy(button);
        } else {
          NotificationManager.showMessage('NFT deploy is disabled in this build.', 'warning');
        }
        break;
      default:
        console.log('Unknown action:', action);
    }
  }

  // --- SWAP HANDLERS ---
  // All swap methods moved to SwapHandler - use this.swapHandler instead

  // Network management methods moved to NetworkManager - use NetworkManager directly

  /**
   * Simulate transaction for demo purposes
   */
  async simulateTransaction(button, successMessage, xpReward) {
    if (!this.walletAddress) {
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      this.showMessage('Please connect your wallet first.', 'warning');
      return;
    }

    const btnText = button.querySelector('.btn-text');
    const btnLoader = button.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    button.disabled = true;

    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 1500));

    // Play success sound for NFT mint
    SoundManager.playActionSuccessSound('nft');
    
    // Show XP Popup instead of inline message for major actions
    NotificationManager.showXPPopup(successMessage.split(':')[0], xpReward);
    
    // Refresh domain name in header after mint
    if (this.walletAddress) {
      window.dispatchEvent(new CustomEvent('refreshDomainName', {
        detail: { account: this.walletAddress }
      }));
    }
    
    // Reset button
    if (btnText) btnText.classList.remove('hidden');
    if (btnLoader) btnLoader.classList.add('hidden');
    button.disabled = false;

    // XP is now granted server-side via claimReward with tx hash verification
  }

  // Notification methods moved to NotificationManager - use NotificationManager directly

  showMessage(text, type = 'info', xpAmount = 0) {
    let messageEl = this.bodyEl.querySelector('.message');
    
    if (!messageEl) {
      messageEl = document.createElement('div');
      messageEl.className = 'message';
      this.bodyEl.appendChild(messageEl);
    }

    const icon = type === 'success' ? '✓' : (type === 'error' ? '✕' : 'ℹ');
    // XP badge is removed from inline message as we have popup now
    
    messageEl.innerHTML = `
      <div class="msg-row">
        <span class="msg-icon">${icon}</span>
        <span class="msg-text">${text.toUpperCase()}</span>
      </div>
    `;
    
    messageEl.className = `message ${type}`;
    messageEl.classList.remove('hidden');

    if (type !== 'error') {
      setTimeout(() => {
        messageEl.classList.add('hidden');
      }, 5000);
    }
  }

  // Transaction link method moved to NotificationManager - use NotificationManager.showTxLink instead

  setContent(content) {
    this.bodyEl.innerHTML = content;
  }

  setTitle(title) {
    this.titleEl.textContent = title;
  }

  /**
   * Set optional content in the header center (e.g. SOMI balance for Game House).
   * @param {string} htmlOrText - HTML string or plain text. Pass empty string to clear.
   */
  setHeaderCenter(htmlOrText) {
    const el = this.modal?.querySelector('#modal-header-center');
    if (!el) return;
    el.innerHTML = htmlOrText || '';
    el.style.display = htmlOrText ? '' : 'none';
  }

  /** Add or remove a class on the modal DOM element (e.g. for layout variants). */
  setModalClass(className, add = true) {
    if (!this.modal) return;
    if (add) this.modal.classList.add(className);
    else this.modal.classList.remove(className);
  }

  /**
   * Show or hide Back button in modal header (right side, before close).
   * @param {boolean} show
   * @param {() => void} [onClick] - callback when Back is clicked (used only when show is true)
   */
  setHeaderBack(show, onClick) {
    const actionsEl = this.modal.querySelector('#modal-header-actions');
    if (!actionsEl) return;
    actionsEl.innerHTML = '';
    if (show && typeof onClick === 'function') {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'modal-header-back';
      backBtn.setAttribute('data-action', 'modal-header-back');
      backBtn.textContent = '← Back';
      backBtn.addEventListener('click', onClick);
      actionsEl.appendChild(backBtn);
    }
  }

  setOnClose(callback) {
    this.onClose = callback;
  }

  setOnOpen(callback) {
    this.onOpen = callback;
  }

  setWalletAddress(address) {
    this.walletAddress = address;
  }

  /**
   * Refresh NFT mint/deploy/browse buttons when wallet state changes
   * @param {boolean} isConnected - Whether wallet is now connected
   */
  refreshNFTButtons(isConnected) {
    if (!this.bodyEl) return;

    // Update deploy button
    const deployBtn = this.bodyEl.querySelector('[data-action="deploy-nft"]');
    if (deployBtn) {
      const btnText = deployBtn.querySelector('.btn-text');
      if (btnText) {
        btnText.textContent = isConnected ? 'DEPLOY NFT' : 'CONNECT WALLET';
      }
      deployBtn.disabled = !isConnected;
    }

    // Update mint button (only if not already overridden by eligibility check)
    const mintBtn = this.bodyEl.querySelector('[data-action="mint"]');
    if (mintBtn) {
      const btnLabel = mintBtn.querySelector('.btn-label');
      if (!btnLabel) return;

      const currentLabel = btnLabel.textContent;
      // Only update if it's still showing CONNECT WALLET (don't override eligibility states)
      if (!isConnected || currentLabel === 'CONNECT WALLET') {
        btnLabel.textContent = isConnected ? 'MINT NFT' : 'CONNECT WALLET';
        mintBtn.disabled = !isConnected;
      }
    }

    // Update browse mint buttons
    const browseMintBtns = this.bodyEl.querySelectorAll('[data-action="browse-mint"]');
    browseMintBtns.forEach(btn => {
      const btnText = btn.querySelector('.btn-text');
      if (btnText) {
        if (!isConnected) {
          btnText.textContent = 'CONNECT WALLET';
          btn.disabled = true;
        }
      }
    });
  }

  // --- LENDING HANDLERS (Gearbox Protocol) ---
  // All lending methods moved to LendingHandler - use this.lendingHandler instead

  // --- DOMAIN HANDLERS ---
  // All domain methods moved to DomainHandler - use this.domainHandler instead

  // --- BRIDGE HANDLERS ---
  // All bridge methods moved to BridgeHandler - use this.bridgeHandler instead

  destroy() {
    if (this.overlay && this.overlay.parentNode) {
      this.overlay.parentNode.removeChild(this.overlay);
    }
  }
}

export default Modal;
