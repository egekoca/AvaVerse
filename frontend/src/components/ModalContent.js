/**
 * Modal Content Generators
 * Content generator functions for each building type
 */
import { SomniaNameService } from '../services/SomniaNameService.js';
import { ProfileService } from '../services/ProfileService.js';
import { SwapService } from '../services/SwapService.js';
import { GearboxService } from '../services/GearboxService.js';
import { BridgeService } from '../services/BridgeService.js';
import { SWAP_CONFIG } from '../config/swap.config.js';
import { GEARBOX_CONFIG } from '../config/gearbox.config.js';

/**
 * Generate Swap UI content
 * @param {string} walletAddress - Connected wallet address (optional)
 */
export async function generateSwapContent(walletAddress = null) {
  const tokens = await SwapService.getSupportedTokens();
  const settings = SwapService.getSettings();
  
  // Default tokens (mainnet)
  const defaultFrom = 'SOMI';
  const defaultTo = 'WSOMI';
  
  // Get initial balances if wallet is connected
  let fromBalance = '0.00';
  let toBalance = '0.00';
  
  if (walletAddress) {
    try {
      fromBalance = await SwapService.getTokenBalance(defaultFrom, walletAddress);
      toBalance = await SwapService.getTokenBalance(defaultTo, walletAddress);
    } catch (error) {
      console.error('Error loading initial swap balances:', error);
    }
  }

  const isConnected = !!walletAddress;
  const buttonText = isConnected ? 'SWAP TOKENS' : 'CONNECT WALLET';
  const buttonDisabled = isConnected ? '' : 'disabled';
  
  // Get token info for default tokens
  const fromTokenInfo = SWAP_CONFIG.tokenInfo[defaultFrom] || {};
  const toTokenInfo = SWAP_CONFIG.tokenInfo[defaultTo] || {};
  
  // Determine logo URLs
  const fromLogo = fromTokenInfo.logo || '/somniablack.png';
  const fromChainLogo = fromTokenInfo.chainLogo || '/somniablack.png';
  const toLogo = toTokenInfo.logo || '/somniablack.png';
  const toChainLogo = toTokenInfo.chainLogo || '/somniablack.png';
  
  // Check if testnet (for grayscale effect)
  const fromIsTestnet = fromTokenInfo.network === 'testnet';
  const toIsTestnet = toTokenInfo.network === 'testnet';

  return `
    <style>
      .swap-container {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .swap-box {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(var(--theme-rgb), 0.25);
        border-radius: 10px;
        padding: 14px;
      }
      .swap-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
        font-family: 'Courier New', monospace;
        color: rgba(255,255,255,0.8);
      }
      .swap-label {
        font-size: 0.9em;
        color: rgba(255,255,255,0.7);
      }
      .swap-balance {
        font-size: 0.85em;
        color: rgba(255,255,255,0.6);
      }
      .swap-token-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 8px;
      }
      .swap-token-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,255,255,0.15);
        border-radius: 16px;
        padding: 8px 12px;
        font-family: 'Courier New', monospace;
        color: #fff;
        cursor: pointer;
        position: relative;
      }
      .swap-token-btn span {
        font-weight: 700;
      }
      .swap-token-icon {
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: var(--token-icon, url('/somniablack.png')) center/cover no-repeat;
        filter: ${fromIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};
      }
      .swap-token-icon .badge {
        position: absolute;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--chain-icon, url('/somniablack.png')) center/cover no-repeat;
        bottom: -2px;
        right: -2px;
        border: 2px solid #0d0a14;
        filter: ${fromIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};
      }
      .swap-token-chain {
        font-size: 0.85em;
        color: rgba(255,255,255,0.6);
      }
      .swap-amount-row {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .swap-amount-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      .swap-amount-input {
        font-size: 2.2em;
        font-weight: 700;
        color: #fff;
        background: transparent;
        border: none;
        outline: none;
        width: 100%;
        font-family: 'Courier New', monospace;
        text-align: left;
      }
      .swap-amount-input::-webkit-outer-spin-button,
      .swap-amount-input::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      .swap-amount-input[type="number"] {
        -moz-appearance: textfield;
      }
      .swap-percent {
        display: flex;
        gap: 6px;
      }
      .swap-percent-btn {
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,255,255,0.15);
        color: #fff;
        padding: 4px 10px;
        border-radius: 12px;
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        transition: all 0.2s;
      }
      .swap-percent-btn:hover {
        background: rgba(var(--theme-rgb), 0.2);
        border-color: rgba(var(--theme-rgb), 0.5);
        color: var(--theme-color);
      }
      .swap-divider {
        display: flex;
        justify-content: center;
        align-items: center;
        margin: 4px 0;
      }
      .swap-arrow {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.2);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 1.2em;
        cursor: pointer;
        transition: all 0.3s;
      }
      .swap-arrow:hover {
        background: rgba(var(--theme-rgb), 0.2);
        border-color: var(--theme-color);
        transform: rotate(180deg);
      }
      .swap-details {
        background: rgba(0, 0, 0, 0.2);
        padding: 10px;
        border-radius: 4px;
        font-size: 0.85em;
      }
      .swap-details.hidden {
        display: none;
      }
      .detail-row {
        display: flex;
        justify-content: space-between;
        margin-bottom: 4px;
        color: rgba(255, 255, 255, 0.7);
      }
      .detail-row.highlight {
        color: var(--theme-color);
        font-weight: bold;
        margin-top: 8px;
        border-top: 1px dashed rgba(255, 255, 255, 0.2);
        padding-top: 8px;
      }
      .swap-btn {
        width: 100%;
        padding: 14px;
        margin-top: 4px;
        font-size: 1em;
      }
      .swap-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .text-green { color: #00ffaa; }
      .text-neon { color: var(--theme-color); }
    </style>

    <div class="swap-container">
      <div class="swap-box from-box">
        <div class="swap-header">
          <span class="swap-label">FROM</span>
          <span class="swap-balance" id="from-balance">Balance: ${parseFloat(fromBalance || '0').toFixed(4)} ${defaultFrom}</span>
        </div>
        <div class="swap-token-row">
          <div class="swap-token-btn" data-token-role="from" id="swap-from-btn" 
               style="--token-icon:url('${fromLogo}'); --chain-icon:url('${fromChainLogo}');">
            <div class="swap-token-icon"><div class="badge"></div></div>
            <div style="display:flex;flex-direction:column;gap:2px;">
              <span data-token-symbol>${defaultFrom}</span>
              ${fromTokenInfo.network === 'testnet' ? `<small class="swap-token-chain" data-token-network>Testnet</small>` : ''}
            </div>
          </div>
        </div>
        <div class="swap-amount-row">
          <div class="swap-amount-top">
            <input type="number" class="swap-amount-input" id="from-amount" value="0" step="any" min="0" placeholder="0" />
          </div>
          <div class="swap-percent">
            <button class="swap-percent-btn" data-percent="25">25%</button>
            <button class="swap-percent-btn" data-percent="50">50%</button>
            <button class="swap-percent-btn" data-percent="75">75%</button>
            <button class="swap-percent-btn" data-percent="100">MAX</button>
          </div>
        </div>
      </div>

      <div class="swap-divider">
        <div class="swap-arrow" id="switch-tokens">⇅</div>
      </div>

      <div class="swap-box to-box">
        <div class="swap-header">
          <span class="swap-label">TO (ESTIMATED)</span>
          <span class="swap-balance" id="to-balance">Balance: ${parseFloat(toBalance || '0').toFixed(4)} ${defaultTo}</span>
        </div>
        <div class="swap-token-row">
          <div class="swap-token-btn" data-token-role="to" id="swap-to-btn"
               style="--token-icon:url('${toLogo}'); --chain-icon:url('${toChainLogo}'); ${toIsTestnet ? 'filter: grayscale(0.7) brightness(0.8);' : ''}">
            <div class="swap-token-icon" style="filter: ${toIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};"><div class="badge" style="filter: ${toIsTestnet ? 'grayscale(0.7) brightness(0.8)' : 'none'};"></div></div>
            <div style="display:flex;flex-direction:column;gap:2px;">
              <span data-token-symbol>${defaultTo}</span>
              ${toTokenInfo.network === 'testnet' ? `<small class="swap-token-chain" data-token-network>Testnet</small>` : ''}
            </div>
          </div>
        </div>
        <div class="swap-amount-row">
          <div class="swap-amount-top">
            <div class="swap-amount-input" id="to-amount" style="pointer-events: none; opacity: 0.7; font-size: 2.2em; font-weight: 700; color: #fff; font-family: 'Courier New', monospace;">0</div>
          </div>
        </div>
      </div>

      <div class="swap-details hidden" id="quote-info">
        <div class="detail-row">
          <span>Rate</span>
          <span id="swap-rate">--</span>
        </div>
        <div class="detail-row">
          <span>Price Impact</span>
          <span id="price-impact" class="text-green">--</span>
        </div>
        <div class="detail-row">
          <span>Fee</span>
          <span id="swap-fee">0.3%</span>
        </div>
        <div class="detail-row highlight">
          <span>XP Reward</span>
          <span class="text-neon">+${settings.xpReward} XP</span>
        </div>
      </div>

      <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-bottom: 10px; text-align: center; border: 1px solid rgba(var(--theme-rgb), 0.3);">
        <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
        <div style="font-size: 1.2em; color: var(--theme-color); font-weight: bold; font-family: 'Courier New', monospace;">+${settings.xpReward} XP</div>
      </div>

      <button class="primary-btn swap-btn" id="swap-btn" data-action="swap" ${buttonDisabled}>
        <span class="btn-text">${buttonText}</span>
        <span class="btn-loader hidden">PROCESSING...</span>
      </button>
    </div>
  `;
}

/**
 * Generate Lending UI content (Gearbox Protocol)
 * @param {string} walletAddress - Connected wallet address (optional)
 */
export function generateLendingContent(walletAddress = null) {
  const isConnected = !!walletAddress;
  const settings = GearboxService.getSettings();
  
  // Only WSOMI is used for Gearbox (no token selection needed)

  return `
    <style>
      .lending-container {
        display: flex;
        flex-direction: column;
        gap: 15px;
      }
      .lending-status {
        text-align: center;
        padding: 8px;
        margin-bottom: 10px;
        border-radius: 4px;
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
      }
      .lending-status.ready {
        background: rgba(255, 0, 85, 0.1);
        border: 1px solid rgba(255, 0, 85, 0.3);
        color: #ff0055;
      }
      .lending-status.not-connected {
        background: rgba(255, 170, 0, 0.1);
        border: 1px solid rgba(255, 170, 0, 0.3);
        color: #ffaa00;
      }
      .pool-selector {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        padding: 12px;
        border-radius: 4px;
      }
      .pool-header {
        display: flex;
        justify-content: space-between;
        margin-bottom: 8px;
        font-size: 0.8em;
        color: rgba(255, 255, 255, 0.6);
        font-family: 'Courier New', monospace;
      }
      .token-select {
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        color: var(--theme-color);
        padding: 6px 10px;
        border-radius: 15px;
        cursor: pointer;
        font-weight: bold;
        font-family: 'Courier New', monospace;
        outline: none;
        width: 100%;
      }
      .lending-box {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        padding: 12px;
        border-radius: 4px;
      }
      .input-row {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(0, 0, 0, 0.5);
        border: 1px solid rgba(var(--theme-rgb), 0.5);
        padding: 5px 10px;
        border-radius: 4px;
        margin-top: 8px;
      }
      .input-row:focus-within {
        border-color: var(--theme-color);
        box-shadow: 0 0 10px rgba(var(--theme-rgb), 0.2);
      }
      .cyber-input {
        background: transparent;
        border: none;
        color: #fff;
        font-size: 1.2em;
        width: 100%;
        font-family: 'Courier New', monospace;
        outline: none;
      }
      .cyber-input::-webkit-outer-spin-button,
      .cyber-input::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      .percent-row {
        display: flex;
        gap: 8px;
        margin-top: 10px;
        justify-content: flex-end;
      }
      .percent-btn {
        background: transparent;
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        color: var(--theme-color);
        padding: 2px 8px;
        font-size: 0.7em;
        cursor: pointer;
        transition: all 0.2s;
        font-family: 'Courier New', monospace;
      }
      .percent-btn:hover {
        background: rgba(var(--theme-rgb), 0.2);
        border-color: var(--theme-color);
      }
      .pool-stats {
        background: rgba(0, 0, 0, 0.2);
        padding: 10px;
        border-radius: 4px;
        font-size: 0.85em;
        margin-top: 10px;
      }
      .stat-row {
        display: flex;
        justify-content: space-between;
        margin-bottom: 4px;
        color: rgba(255, 255, 255, 0.7);
      }
      .stat-row.highlight {
        color: var(--theme-color);
        font-weight: bold;
        margin-top: 8px;
        border-top: 1px dashed rgba(255, 255, 255, 0.2);
        padding-top: 8px;
      }
      .action-buttons {
        display: flex;
        gap: 10px;
        margin-top: 10px;
      }
      .action-btn {
        flex: 1;
        padding: 12px;
        font-size: 1em;
      }
      .text-green { color: #00ffaa; }
      .text-neon { color: var(--theme-color); }
      .deposit-balance {
        font-size: 0.9em;
        color: rgba(255, 255, 255, 0.5);
        margin-top: 5px;
      }
    </style>

    <div class="lending-container">
      <!-- Deposit/Withdraw Tabs -->
      <div class="lending-tabs" style="display: flex; gap: 10px; margin-bottom: 15px; border-bottom: 1px solid rgba(255,255,255,0.1);">
        <button class="lending-tab active" data-tab="deposit" style="flex: 1; padding: 10px; background: transparent; border: none; border-bottom: 2px solid var(--theme-color, #00ffcc); color: var(--theme-color, #00ffcc); cursor: pointer; font-family: 'Courier New', monospace; font-size: 0.9em; text-transform: uppercase;">
          SUPPLY LIQUIDITY
        </button>
        <button class="lending-tab" data-tab="withdraw" style="flex: 1; padding: 10px; background: transparent; border: none; border-bottom: 2px solid transparent; color: rgba(255,255,255,0.5); cursor: pointer; font-family: 'Courier New', monospace; font-size: 0.9em; text-transform: uppercase;">
          WITHDRAW LIQUIDITY
        </button>
      </div>

      <!-- Deposit Tab Content -->
      <div class="lending-tab-content" data-content="deposit">
        <div class="lending-box" style="margin-top: 0;">
          <div class="pool-header" style="margin-bottom: 15px;">
            <span>YOU DEPOSIT</span>
          </div>
          <div class="input-row" style="position: relative;">
            <input type="number" class="cyber-input" id="lend-amount" placeholder="0" value="" step="0.01" min="0" style="width: 100%; padding-right: 80px;">
            <div style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 0.9em; color: rgba(255,255,255,0.7);">Wallet balance: <span id="lend-balance">0.0</span></span>
              <button class="percent-btn" data-percent="100" style="padding: 5px 12px; font-size: 0.8em;">MAX</button>
            </div>
          </div>
          <div style="margin-top: 10px; display: flex; align-items: center; gap: 8px;">
            <div style="width: 24px; height: 24px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.3);">
              <img src="/somniablack.png" alt="WSOMI" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">
            </div>
            <span style="font-weight: bold; color: #fff;">WSOMI</span>
          </div>

          <div style="margin-top: 20px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9em;">
              <span style="color: rgba(255,255,255,0.7);">You get</span>
              <span id="you-get-amount" style="color: var(--theme-color, #00ffcc); font-weight: bold;">0.00 dWSOMI-V3-1</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.9em;">
              <span style="color: rgba(255,255,255,0.7);">Current APY</span>
              <span id="pool-apy" style="color: #fff;">0%</span>
            </div>
          </div>
        </div>

        <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-top: 15px; text-align: center; border: 1px solid rgba(var(--theme-rgb), 0.3);">
          <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
          <div style="font-size: 1.2em; color: var(--theme-color, #00ffcc); font-weight: bold; font-family: 'Courier New', monospace;">+${settings.xpReward} XP</div>
        </div>

      <div class="action-buttons" style="margin-top: 20px;">
        <button class="primary-btn action-btn" id="deposit-btn" data-action="deposit" ${isConnected ? '' : 'disabled'} style="width: 100%; padding: 15px; font-size: 1em;">
          <span class="btn-text">${isConnected ? 'SUPPLY LIQUIDITY' : 'ENTER AMOUNT'}</span>
          <span class="btn-loader hidden">PROCESSING...</span>
        </button>
      </div>
      </div>

      <!-- Withdraw Tab Content -->
      <div class="lending-tab-content" data-content="withdraw" style="display: none;">
        <div class="lending-box" style="margin-top: 0;">
          <div class="pool-header" style="margin-bottom: 15px;">
            <span>YOU WITHDRAW</span>
          </div>
          <div class="input-row" style="position: relative;">
            <input type="number" class="cyber-input" id="lend-amount-withdraw" placeholder="0" value="" step="0.01" min="0" style="width: 100%; padding-right: 120px;">
            <div style="position: absolute; right: 10px; top: 50%; transform: translateY(-50%); display: flex; align-items: center; gap: 10px;">
              <span style="font-size: 0.9em; color: rgba(255,255,255,0.7);">Supply balance: <span id="lend-balance-withdraw">0.0</span></span>
              <button class="percent-btn" data-percent="100" style="padding: 5px 12px; font-size: 0.8em;">MAX</button>
            </div>
          </div>
          <div style="margin-top: 10px; display: flex; align-items: center; gap: 8px;">
            <div style="width: 24px; height: 24px; border-radius: 50%; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); display: flex; align-items: center; justify-content: center;">
              <span style="font-size: 0.7em; color: #fff;">⋯</span>
            </div>
            <span style="font-weight: bold; color: #fff;">dWSOMI-V3-1</span>
          </div>

          <div style="margin-top: 20px;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9em;">
              <span style="color: rgba(255,255,255,0.7);">You get</span>
              <span id="you-get-amount-withdraw" style="color: var(--theme-color, #00ffcc); font-weight: bold;">0.00 WSOMI</span>
            </div>
            <div style="display: flex; justify-content: space-between; font-size: 0.9em;">
              <span style="color: rgba(255,255,255,0.7);">Available Liq.</span>
              <span id="available-liquidity" style="color: #fff;">--</span>
            </div>
          </div>
        </div>

        <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-top: 15px; text-align: center; border: 1px solid rgba(var(--theme-rgb), 0.3);">
          <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
          <div style="font-size: 1.2em; color: var(--theme-color, #00ffcc); font-weight: bold; font-family: 'Courier New', monospace;">+${Math.floor(settings.xpReward * 0.67)} XP</div>
        </div>

        <div class="action-buttons" style="margin-top: 20px;">
          <button class="primary-btn action-btn" id="withdraw-btn" data-action="withdraw" ${isConnected ? '' : 'disabled'} style="width: 100%; padding: 15px; font-size: 1em;">
            <span class="btn-text">${isConnected ? 'WITHDRAW LIQUIDITY' : 'ENTER AMOUNT'}</span>
            <span class="btn-loader hidden">PROCESSING...</span>
          </button>
        </div>
      </div>

      <!-- Your Positions Section (below tabs) -->
      ${isConnected ? `
      <div class="positions-section" style="background: rgba(0,0,0,0.3); border: 1px solid rgba(var(--theme-rgb), 0.3); padding: 15px; border-radius: 4px; margin-top: 20px;">
        <div class="pool-header" style="margin-bottom: 12px;">
          <span>POSITIONS IN MARKETS</span>
        </div>
        <div class="position-row" style="display: flex; align-items: center; gap: 15px; padding: 12px; background: rgba(0,0,0,0.2); border-radius: 4px;">
          <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
            <div style="width: 40px; height: 40px; border-radius: 50%; overflow: hidden; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.3);">
              <img src="/somniablack.png" alt="SOMI" style="width: 100%; height: 100%; object-fit: cover; border-radius: 50%;">
            </div>
            <div>
              <div style="font-weight: bold; color: #fff; font-size: 1em;">SOMI</div>
              <div style="font-size: 0.75em; color: rgba(255,255,255,0.5);">Gearbox Pool</div>
            </div>
          </div>
          <div style="flex: 1; text-align: right;">
            <div style="font-size: 0.85em; color: rgba(255,255,255,0.7); margin-bottom: 4px;">Supply</div>
            <div id="position-supply" style="font-weight: bold; color: #fff; font-size: 0.9em;">0.00 WSOMI</div>
          </div>
          <div style="flex: 1; text-align: right;">
            <div style="font-size: 0.85em; color: rgba(255,255,255,0.7); margin-bottom: 4px;">Supply APY</div>
            <div id="position-apy" style="font-weight: bold; color: var(--theme-color, #00ffcc); font-size: 0.9em;">0%</div>
          </div>
          <div style="flex: 1; text-align: right;">
            <div style="font-size: 0.85em; color: rgba(255,255,255,0.7); margin-bottom: 4px;">Your Balance</div>
            <div id="position-balance" style="font-weight: bold; color: #fff; font-size: 0.9em;">0.00 dWSOMI-V3-1</div>
          </div>
        </div>
      </div>
      ` : ''}

      <!-- Powered by Gearbox -->
      <div style="display: flex; justify-content: flex-end; align-items: center; gap: 8px; margin-top: 20px; padding-top: 15px; border-top: 1px solid rgba(255,255,255,0.1);">
        <span style="font-size: 0.75em; color: rgba(255,255,255,0.5); font-family: 'Courier New', monospace;">POWERED BY</span>
        <span style="font-size: 0.75em; color: rgba(255,255,255,0.7); font-family: 'Courier New', monospace;">GearBox Protocol</span>
        <img src="/gearbox.avif" alt="Gearbox" style="height: 20px; width: auto; opacity: 0.8;">
      </div>
    </div>
  `;
}

export function generateMintContent(walletAddress = null) {
  // Simple, synchronous content generation - no async operations
  // Data will be loaded asynchronously in initUI() after modal opens
  const isConnected = !!walletAddress;
  const buttonText = isConnected ? 'MINT NFT' : 'CONNECT WALLET';
  const buttonDisabled = isConnected ? '' : 'disabled';
  const deployButtonText = isConnected ? 'DEPLOY NFT' : 'CONNECT WALLET';
  const deployButtonDisabled = isConnected ? '' : 'disabled';

  return `
    <style>
      .nft-tabs {
        display: flex;
        gap: 10px;
        margin-bottom: 20px;
        border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .nft-tab {
        flex: 1;
        padding: 10px;
        background: transparent;
        border: none;
        border-bottom: 2px solid transparent;
        color: rgba(255,255,255,0.5);
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
        text-transform: uppercase;
        letter-spacing: 1px;
        transition: all 0.3s;
      }
      .nft-tab.active {
        border-bottom-color: var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
      }
      .nft-tab:hover {
        color: var(--theme-color, #00ffaa);
      }
      .nft-tab-content {
        display: none;
      }
      .nft-tab-content.active {
        display: block;
      }
      .deploy-upload-box {
        width: 140px;
        height: 140px;
        margin: 0 auto 15px;
        border: 2px dashed rgba(0, 255, 170, 0.35);
        border-radius: 4px;
        background: rgba(0,0,0,0.3);
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.3s;
        overflow: hidden;
        position: relative;
      }
      .deploy-upload-box:hover {
        border-color: var(--theme-color, #00ffaa);
        box-shadow: 0 0 15px rgba(0, 255, 170, 0.15);
      }
      .deploy-upload-box.has-image {
        border-style: solid;
        border-color: var(--theme-color, #00ffaa);
      }
      .deploy-upload-icon {
        font-size: 32px;
        color: rgba(255,255,255,0.3);
        margin-bottom: 6px;
        transition: color 0.3s;
      }
      .deploy-upload-box:hover .deploy-upload-icon {
        color: var(--theme-color, #00ffaa);
      }
      .deploy-upload-text {
        font-family: 'Courier New', monospace;
        font-size: 0.7em;
        color: rgba(255,255,255,0.4);
        text-transform: uppercase;
        letter-spacing: 1px;
      }
      .deploy-upload-box.has-image .deploy-upload-icon,
      .deploy-upload-box.has-image .deploy-upload-text {
        display: none;
      }
      .deploy-preview-img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: none;
      }
      .deploy-upload-box.has-image .deploy-preview-img {
        display: block;
      }
      .deploy-input-group {
        margin-bottom: 12px;
      }
      .deploy-input-label {
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        color: rgba(255,255,255,0.6);
        text-transform: uppercase;
        letter-spacing: 1px;
        margin-bottom: 6px;
        display: block;
      }
      .deploy-input-row {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(0,0,0,0.5);
        border: 1px solid rgba(0, 255, 170, 0.25);
        padding: 10px;
        border-radius: 4px;
        transition: all 0.3s;
      }
      .deploy-input-row:focus-within {
        border-color: var(--theme-color, #00ffaa);
        box-shadow: 0 0 10px rgba(0, 255, 170, 0.15);
      }
      .deploy-input {
        background: transparent;
        border: none;
        color: #fff;
        font-size: 1em;
        flex: 1;
        font-family: 'Courier New', monospace;
        outline: none;
        width: 100%;
      }
      .deploy-input::placeholder {
        color: rgba(255,255,255,0.25);
      }
      .deploy-input-suffix {
        background: rgba(255,255,255,0.1);
        border: 1px solid rgba(0, 255, 170, 0.3);
        color: var(--theme-color, #00ffaa);
        padding: 4px 10px;
        border-radius: 4px;
        font-weight: bold;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        white-space: nowrap;
      }
      .deploy-textarea {
        background: transparent;
        border: none;
        color: #fff;
        font-size: 0.9em;
        font-family: 'Courier New', monospace;
        outline: none;
        width: 100%;
        resize: vertical;
        min-height: 50px;
        max-height: 120px;
      }
      .deploy-textarea::placeholder {
        color: rgba(255,255,255,0.25);
      }
      .deploy-status {
        display: none;
        background: rgba(0, 255, 170, 0.08);
        border: 1px solid rgba(0, 255, 170, 0.25);
        border-radius: 4px;
        padding: 12px;
        margin-top: 12px;
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
      }
      .deploy-status.visible {
        display: block;
      }
      .deploy-status-label {
        color: rgba(255,255,255,0.6);
        font-size: 0.8em;
        text-transform: uppercase;
        margin-bottom: 4px;
      }
      .deploy-status-value {
        color: var(--theme-color, #00ffaa);
        word-break: break-all;
      }
      .deploy-status-value a {
        color: var(--theme-color, #00ffaa);
        text-decoration: underline;
      }
      .deploy-dragover {
        border-color: var(--theme-color, #00ffaa) !important;
        background: rgba(0, 255, 170, 0.08) !important;
        box-shadow: 0 0 20px rgba(0, 255, 170, 0.2) !important;
      }
      /* Edition Type Selector */
      .edition-type-selector {
        display: flex;
        gap: 6px;
      }
      .edition-type-btn {
        flex: 1;
        padding: 8px 4px;
        background: rgba(0,0,0,0.4);
        border: 1px solid rgba(255,255,255,0.15);
        color: rgba(255,255,255,0.5);
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.75em;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        border-radius: 4px;
        transition: all 0.3s;
      }
      .edition-type-btn:hover {
        border-color: var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
      }
      .edition-type-btn.active {
        background: rgba(0, 255, 170, 0.12);
        border-color: var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
        font-weight: bold;
      }
      /* Price Toggle */
      .price-toggle {
        display: flex;
        gap: 6px;
      }
      .price-toggle-btn {
        flex: 1;
        padding: 8px 4px;
        background: rgba(0,0,0,0.4);
        border: 1px solid rgba(255,255,255,0.15);
        color: rgba(255,255,255,0.5);
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        text-transform: uppercase;
        border-radius: 4px;
        transition: all 0.3s;
      }
      .price-toggle-btn:hover {
        border-color: var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
      }
      .price-toggle-btn.active {
        background: rgba(0, 255, 170, 0.12);
        border-color: var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
        font-weight: bold;
      }
      /* Browse Grid */
      .browse-grid {
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-height: 400px;
        overflow-y: auto;
        padding-right: 4px;
      }
      .browse-grid::-webkit-scrollbar {
        width: 4px;
      }
      .browse-grid::-webkit-scrollbar-thumb {
        background: rgba(0,255,170,0.3);
        border-radius: 2px;
      }
      .browse-card {
        display: flex;
        gap: 12px;
        background: rgba(0,0,0,0.4);
        border: 1px solid rgba(255,255,255,0.1);
        border-radius: 6px;
        padding: 10px;
        transition: all 0.3s;
      }
      .browse-card:hover {
        border-color: rgba(0,255,170,0.3);
        box-shadow: 0 0 12px rgba(0,255,170,0.08);
      }
      .browse-card-img {
        width: 70px;
        height: 70px;
        border-radius: 4px;
        object-fit: cover;
        background: rgba(255,255,255,0.05);
        flex-shrink: 0;
      }
      .browse-card-info {
        flex: 1;
        min-width: 0;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
      }
      .browse-card-name {
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
        color: #fff;
        font-weight: bold;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .browse-card-meta {
        display: flex;
        gap: 8px;
        align-items: center;
        flex-wrap: wrap;
        margin-top: 2px;
      }
      .browse-badge {
        font-family: 'Courier New', monospace;
        font-size: 0.65em;
        padding: 2px 6px;
        border-radius: 3px;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        font-weight: bold;
      }
      .browse-badge.single { background: rgba(168,85,247,0.2); color: #a855f7; border: 1px solid rgba(168,85,247,0.3); }
      .browse-badge.limited { background: rgba(59,130,246,0.2); color: #3b82f6; border: 1px solid rgba(59,130,246,0.3); }
      .browse-badge.open { background: rgba(34,197,94,0.2); color: #22c55e; border: 1px solid rgba(34,197,94,0.3); }
      .browse-card-supply {
        font-family: 'Courier New', monospace;
        font-size: 0.7em;
        color: rgba(255,255,255,0.5);
      }
      .browse-card-bottom {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 4px;
      }
      .browse-card-price {
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        color: var(--theme-color, #00ffaa);
        font-weight: bold;
      }
      .browse-card-deployer {
        font-family: 'Courier New', monospace;
        font-size: 0.6em;
        color: rgba(255,255,255,0.35);
      }
      .browse-mint-btn {
        padding: 5px 14px;
        background: rgba(0,255,170,0.15);
        border: 1px solid var(--theme-color, #00ffaa);
        color: var(--theme-color, #00ffaa);
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.75em;
        font-weight: bold;
        text-transform: uppercase;
        border-radius: 4px;
        transition: all 0.3s;
        white-space: nowrap;
      }
      .browse-mint-btn:hover:not(:disabled) {
        background: rgba(0,255,170,0.25);
        box-shadow: 0 0 10px rgba(0,255,170,0.2);
      }
      .browse-mint-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
        border-color: rgba(255,255,255,0.2);
        color: rgba(255,255,255,0.4);
        background: rgba(255,255,255,0.05);
      }
      .browse-filter {
        display: flex;
        gap: 0;
        margin-bottom: 12px;
        border: 1px solid rgba(255,255,255,0.15);
        border-radius: 6px;
        overflow: hidden;
      }
      .browse-filter-btn {
        flex: 1;
        padding: 7px 0;
        background: transparent;
        border: none;
        color: rgba(255,255,255,0.5);
        font-family: 'Courier New', monospace;
        font-size: 0.75em;
        font-weight: bold;
        cursor: pointer;
        text-transform: uppercase;
        transition: all 0.2s;
      }
      .browse-filter-btn.active {
        background: rgba(0,255,170,0.15);
        color: var(--theme-color, #00ffaa);
      }
      .browse-filter-btn:hover:not(.active) {
        background: rgba(255,255,255,0.05);
        color: rgba(255,255,255,0.7);
      }
      .browse-search {
        position: relative;
        margin-bottom: 12px;
      }
      .browse-search-input {
        width: 100%;
        padding: 9px 36px 9px 12px;
        background: rgba(0,0,0,0.3);
        border: 1px solid rgba(255,255,255,0.15);
        border-radius: 6px;
        color: #fff;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
      }
      .browse-search-input::placeholder {
        color: rgba(255,255,255,0.3);
      }
      .browse-search-input:focus {
        border-color: var(--theme-color, #00ffaa);
      }
      .browse-search-clear {
        position: absolute;
        right: 8px;
        top: 50%;
        transform: translateY(-50%);
        background: none;
        border: none;
        color: rgba(255,255,255,0.35);
        font-size: 1em;
        cursor: pointer;
        padding: 2px 4px;
        display: none;
        font-family: 'Courier New', monospace;
      }
      .browse-search-clear:hover {
        color: rgba(255,255,255,0.7);
      }
      .browse-empty {
        text-align: center;
        padding: 40px 0;
        color: rgba(255,255,255,0.4);
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
      }
    </style>

    <!-- Tab Navigation -->
    <div class="nft-tabs">
      <button class="nft-tab active" data-nft-tab="mint">MINT</button>
      <button class="nft-tab" data-nft-tab="deploy">DEPLOY</button>
      <button class="nft-tab" data-nft-tab="browse">BROWSE</button>
    </div>

    <!-- MINT Tab Content -->
    <div class="nft-tab-content active" data-nft-tab-content="mint">
      <div class="nft-preview">
        <div class="nft-preview-box" style="
          background: url('/Somi.png') center/cover no-repeat;
          color: transparent;
        " aria-label="SomiVerse NFT Preview"></div>
        <div class="nft-preview-label">PREVIEW</div>
      </div>
      <div class="defi-row">
        <span class="defi-label">COLLECTION</span>
        <span class="defi-value">SOMIVERSE NFT</span>
      </div>
      <div class="defi-row">
        <span class="defi-label">SUPPLY</span>
        <span class="defi-value nft-supply">Loading...</span>
      </div>
      <div class="defi-row">
        <span class="defi-label">PRICE</span>
        <span class="defi-value">FREE (Gas Only)</span>
      </div>
      <div class="mint-requirement-message" style="display: none;"></div>
      <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-bottom: 15px; text-align: center; border: 1px solid rgba(0, 255, 170, 0.3);">
        <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
        <div style="font-size: 1.2em; color: #00ffaa; font-weight: bold; font-family: 'Courier New', monospace;">+150 XP</div>
      </div>
      <button class="primary-btn" data-action="mint" ${buttonDisabled}>
        <span class="btn-text">${buttonText}</span>
        <span class="btn-loader hidden">⏳</span>
      </button>
    </div>

    <!-- DEPLOY Tab Content -->
    <div class="nft-tab-content" data-nft-tab-content="deploy">
      <!-- Image Upload -->
      <div class="deploy-upload-box" id="deploy-upload-box">
        <div class="deploy-upload-icon">+</div>
        <div class="deploy-upload-text">Upload Image</div>
        <img class="deploy-preview-img" id="deploy-preview-img" alt="Preview" />
        <input type="file" accept="image/png,image/jpeg,image/gif,image/webp,image/svg+xml,image/avif" class="deploy-file-input" id="deploy-file-input" style="display:none" />
      </div>

      <!-- Name -->
      <div class="deploy-input-group">
        <label class="deploy-input-label">Collection Name</label>
        <div class="deploy-input-row">
          <input type="text" class="deploy-input" id="deploy-name" placeholder="My NFT Collection" maxlength="50" />
        </div>
      </div>

      <!-- Symbol / Ticker -->
      <div class="deploy-input-group">
        <label class="deploy-input-label">Symbol / Ticker</label>
        <div class="deploy-input-row">
          <input type="text" class="deploy-input" id="deploy-symbol" placeholder="MNFT" maxlength="10" style="text-transform: uppercase;" />
          <span class="deploy-input-suffix">ERC-721</span>
        </div>
      </div>

      <!-- Description -->
      <div class="deploy-input-group">
        <label class="deploy-input-label">Description</label>
        <div class="deploy-input-row">
          <textarea class="deploy-textarea" id="deploy-description" placeholder="Describe your NFT..." maxlength="500"></textarea>
        </div>
      </div>

      <!-- Edition Type Selector -->
      <div class="deploy-input-group">
        <label class="deploy-input-label">Edition Type</label>
        <div class="edition-type-selector" id="edition-type-selector">
          <button class="edition-type-btn active" data-edition="0">SINGLE (1/1)</button>
          <button class="edition-type-btn" data-edition="1">LIMITED</button>
          <button class="edition-type-btn" data-edition="2">OPEN</button>
        </div>
      </div>

      <!-- Max Supply (only for Limited) -->
      <div class="deploy-input-group" id="max-supply-group" style="display: none;">
        <label class="deploy-input-label">Max Supply</label>
        <div class="deploy-input-row">
          <input type="number" class="deploy-input" id="deploy-max-supply" placeholder="100" min="2" max="100000" />
          <span class="deploy-input-suffix">NFTs</span>
        </div>
      </div>

      <!-- Price Toggle -->
      <div class="deploy-input-group" id="price-toggle-group">
        <label class="deploy-input-label">Mint Price</label>
        <div class="price-toggle" id="price-toggle">
          <button class="price-toggle-btn active" data-price="free">FREE</button>
          <button class="price-toggle-btn" data-price="paid">PAID</button>
        </div>
      </div>

      <!-- Price Input (only for Paid) -->
      <div class="deploy-input-group" id="price-input-group" style="display: none;">
        <div class="deploy-input-row">
          <input type="number" class="deploy-input" id="deploy-mint-price" placeholder="0.01" min="0" step="0.001" />
          <span class="deploy-input-suffix">SOMI</span>
        </div>
      </div>

      <!-- Info Rows -->
      <div class="defi-row">
        <span class="defi-label">NETWORK</span>
        <span class="defi-value">SOMNIA MAINNET</span>
      </div>
      <div class="defi-row">
        <span class="defi-label">TYPE</span>
        <span class="defi-value" id="deploy-type-label">SINGLE EDITION (1/1)</span>
      </div>
      <div class="defi-row">
        <span class="defi-label">PRICE</span>
        <span class="defi-value" id="deploy-price-label">FREE (Gas Only)</span>
      </div>

      <!-- Deploy Status (hidden initially) -->
      <div class="deploy-status" id="deploy-status">
        <div class="deploy-status-label">Your NFT</div>
        <div class="deploy-status-value" id="deploy-contract-address"></div>
      </div>

      <!-- Deploy Button -->
      <button class="primary-btn" data-action="deploy-nft" ${deployButtonDisabled}>
        <span class="btn-text">${deployButtonText}</span>
        <span class="btn-loader hidden">⏳</span>
      </button>

      <!-- XP Reward -->
      <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-top: 15px; text-align: center; border: 1px solid rgba(0, 255, 170, 0.3);">
        <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
        <div style="font-size: 1.2em; color: #00ffaa; font-weight: bold; font-family: 'Courier New', monospace;">+100 XP</div>
      </div>
    </div>

    <!-- BROWSE Tab Content -->
    <div class="nft-tab-content" data-nft-tab-content="browse">
      <div class="browse-filter">
        <button class="browse-filter-btn active" data-browse-filter="all">ALL</button>
        <button class="browse-filter-btn" data-browse-filter="my">MY NFTs</button>
      </div>
      <div class="browse-search" id="browse-search-wrapper">
        <input type="text" class="browse-search-input" id="browse-search-input" placeholder="Search by name..." autocomplete="off" />
        <button class="browse-search-clear" id="browse-search-clear">&times;</button>
      </div>
      <div id="browse-collections" class="browse-grid">
        <div class="browse-loading">
          <div style="text-align: center; padding: 40px 0; color: rgba(255,255,255,0.5); font-family: 'Courier New', monospace;">
            Loading collections...
          </div>
        </div>
      </div>
      <div id="browse-load-more" style="display: none; text-align: center; margin-top: 15px;">
        <button class="primary-btn" data-action="browse-load-more" style="padding: 8px 24px; font-size: 0.85em;">
          <span class="btn-text">LOAD MORE</span>
        </button>
      </div>
    </div>
  `;
}

/**
 * Generate Game House (Casino) UI content
 * @param {string} walletAddress - Connected wallet address (optional)
 */
export function generateGameHouseContent(walletAddress = null) {
  const isConnected = !!walletAddress;

  return `
    <style>
      .game-house-container {
        display: flex;
        flex-direction: column;
        gap: 24px;
        padding: 16px 20px;
        max-width: 100%;
      }
      .game-selection {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 20px;
      }
      @media (min-width: 520px) {
        .game-house-container { padding: 20px 28px; gap: 28px; }
        .game-selection { gap: 24px; }
      }
      @media (min-width: 768px) {
        .game-house-container { padding: 24px 36px; }
      }
      .game-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        min-height: 220px;
        background: rgba(0, 0, 0, 0.4);
        border: 2px solid rgba(255, 170, 0, 0.5);
        border-radius: 12px;
        padding: 20px;
        cursor: pointer;
        transition: all 0.3s;
        text-align: center;
      }
      .game-card:hover {
        border-color: rgba(255, 170, 0, 1);
        background: rgba(255, 170, 0, 0.1);
        transform: translateY(-2px);
      }
      .game-card.disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .game-icon {
        font-size: 48px;
        margin-bottom: 10px;
      }
      @media (min-width: 520px) {
        .game-icon { font-size: 56px; }
        .game-title { font-size: 20px; }
        .game-description { font-size: 13px; }
        .game-play-btn { padding: 10px 20px; font-size: 13px; }
        .casino-welcome { font-size: 16px; }
      }
      .game-title {
        font-family: 'Courier New', monospace;
        font-size: 18px;
        font-weight: bold;
        color: #ffaa00;
        margin-bottom: 8px;
      }
      .game-description {
        flex: 1;
        font-size: 12px;
        color: rgba(255, 255, 255, 0.7);
        margin-bottom: 10px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .game-play-btn {
        background: rgba(255, 170, 0, 0.2);
        border: 1px solid #ffaa00;
        color: #ffaa00;
        padding: 8px 16px;
        border-radius: 6px;
        font-family: 'Courier New', monospace;
        font-size: 12px;
        cursor: pointer;
        transition: all 0.2s;
      }
      .game-play-btn:hover:not(.disabled) {
        background: rgba(255, 170, 0, 0.4);
      }
      .game-play-btn.disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .casino-welcome {
        text-align: center;
        color: #ffaa00;
        font-family: 'Courier New', monospace;
        font-size: 14px;
        margin-bottom: 10px;
      }
    </style>
    <div class="game-house-container">
      <div class="casino-welcome">
        ⚡ WELCOME TO THE GAME HOUSE ⚡
      </div>
      <div class="game-house-wrapper" style="display:grid;grid-template-columns: 1fr 320px; gap:20px; align-items:start;">
        <div class="game-selection" style="display:flex;flex-direction:column;gap:16px;">
          <div class="game-card" data-game="voidrun" style="display:flex;flex-direction:row;align-items:center;gap:16px;padding:16px;">
            <div style="font-size:40px;">⚡</div>
            <div style="flex:1;">
              <div class="game-title">VOID RUN</div>
              <div class="game-description" style="text-align:left;margin-top:6px;">Step through tiles. Multiplier grows — cash out or hit the void.</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button class="game-play-btn" data-action="play-voidrun" ${!isConnected ? 'disabled class="disabled"' : ''}>
                ${isConnected ? 'PLAY NOW' : 'CONNECT WALLET'}
              </button>
            </div>
          </div>
          <div class="game-card" data-game="coinflip" style="display:flex;flex-direction:row;align-items:center;gap:16px;padding:16px;">
            <div style="font-size:40px;">🪙</div>
            <div style="flex:1;">
              <div class="game-title">HEADS OR TAILS</div>
              <div class="game-description" style="text-align:left;margin-top:6px;">Pick heads or tails! Flip the coin and win SOMI.</div>
            </div>
            <div style="display:flex;flex-direction:column;gap:8px;">
              <button class="game-play-btn" data-action="play-coinflip" ${!isConnected ? 'disabled class="disabled"' : ''}>
                ${isConnected ? 'PLAY NOW' : 'CONNECT WALLET'}
              </button>
            </div>
          </div>
        </div>

        <div class="previous-games-panel" style="background: rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); border-radius:10px; padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">PREVIOUS GAMES</div>
            <button id="prev-games-refresh" style="background:transparent;border:1px solid rgba(255,255,255,0.08);padding:6px 8px;border-radius:8px;color:rgba(255,255,255,0.8);cursor:pointer;">↻</button>
          </div>
          <div id="previous-games-list" style="display:flex;flex-direction:column;gap:8px;max-height:56vh;overflow-y:auto;padding-right:6px;">
            <div style="color:rgba(255,255,255,0.6);font-size:13px;">No games yet. Play to see history.</div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Somnia Domain Service content
 * Two tabs: Register Domain and Domain Management
 */
export async function generateDomainContent(walletAddress = null) {
  const isConnected = !!walletAddress;
  
  return `
    <style>
      .domain-container {
        display: flex;
        flex-direction: column;
        gap: 15px;
      }
      .domain-tabs {
        display: flex;
        gap: 10px;
        margin-bottom: 15px;
        border-bottom: 1px solid rgba(255,255,255,0.1);
      }
      .domain-tab {
        flex: 1;
        padding: 10px;
        background: transparent;
        border: none;
        border-bottom: 2px solid transparent;
        color: rgba(255,255,255,0.5);
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
        text-transform: uppercase;
        transition: all 0.3s;
      }
      .domain-tab.active {
        border-bottom-color: var(--theme-color, #aa00ff);
        color: var(--theme-color, #aa00ff);
      }
      .domain-tab:hover {
        color: var(--theme-color, #aa00ff);
      }
      .domain-tab-content {
        display: none;
      }
      .domain-tab-content.active {
        display: block;
      }
      .domain-input-container {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        padding: 12px;
        border-radius: 4px;
        margin-bottom: 15px;
      }
      .domain-input-row {
        display: flex;
        align-items: center;
        gap: 10px;
        background: rgba(40, 40, 40, 0.8);
        border: 1px solid rgba(var(--theme-rgb), 0.5);
        padding: 10px;
        border-radius: 4px;
      }
      .domain-input-row:focus-within {
        border-color: var(--theme-color, #aa00ff);
        box-shadow: 0 0 10px rgba(var(--theme-rgb), 0.2);
      }
      .domain-input {
        background: transparent;
        border: none;
        color: #fff;
        font-size: 1.1em;
        flex: 1;
        font-family: 'Courier New', monospace;
        outline: none;
      }
      .domain-suffix {
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(var(--theme-rgb), 0.3);
        color: var(--theme-color, #aa00ff);
        padding: 8px 15px;
        border-radius: 4px;
        font-weight: bold;
        font-family: 'Courier New', monospace;
        white-space: nowrap;
      }
      .domain-hint {
        font-size: 0.75em;
        color: rgba(255, 255, 255, 0.5);
        margin-top: 8px;
        font-family: 'Courier New', monospace;
      }
      .domain-status {
        text-align: center;
        padding: 8px;
        margin-bottom: 10px;
        border-radius: 4px;
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
      }
      .domain-status.available {
        background: rgba(0, 255, 170, 0.1);
        border: 1px solid rgba(0, 255, 170, 0.3);
        color: #00ffaa;
      }
      .domain-status.unavailable {
        background: rgba(255, 0, 85, 0.1);
        border: 1px solid rgba(255, 0, 85, 0.3);
        color: #ff0055;
      }
      .domain-status.checking {
        background: rgba(255, 170, 0, 0.1);
        border: 1px solid rgba(255, 170, 0, 0.3);
        color: #ffaa00;
      }
      .domain-status.not-connected {
        background: rgba(255, 170, 0, 0.1);
        border: 1px solid rgba(255, 170, 0, 0.3);
        color: #ffaa00;
      }
      .domain-register-btn {
        width: 100%;
        padding: 15px;
        font-size: 1.1em;
        margin-top: 10px;
      }
      .domain-register-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .domain-cost {
        text-align: center;
        margin-top: 10px;
        font-size: 0.9em;
        color: rgba(255, 255, 255, 0.7);
        font-family: 'Courier New', monospace;
      }
      .domain-cost strong {
        color: var(--theme-color, #aa00ff);
      }
      .domain-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .domain-item {
        background: rgba(0, 0, 0, 0.25);
        border: 1px solid rgba(var(--theme-rgb), 0.2);
        border-radius: 10px;
        padding: 16px 18px;
        transition: border-color 0.2s;
      }
      .domain-item:hover {
        border-color: rgba(var(--theme-rgb), 0.45);
      }
      .domain-item-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }
      .domain-name-wrapper {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .domain-name {
        font-size: 1.15em;
        font-weight: bold;
        color: #fff;
        font-family: 'Courier New', monospace;
      }
      .domain-name.primary {
        color: var(--theme-color, #aa00ff);
      }
      .domain-primary-badge {
        background: rgba(var(--theme-rgb, 170, 0, 255), 0.15);
        color: var(--theme-color, #aa00ff);
        padding: 3px 8px;
        border-radius: 4px;
        font-size: 0.75em;
        font-family: 'Courier New', monospace;
        font-weight: 600;
        border: 1px solid rgba(var(--theme-rgb, 170, 0, 255), 0.3);
      }
      .domain-actions-row {
        margin-top: 12px;
      }
      .domain-action-btn {
        width: 100%;
        padding: 10px 16px;
        font-size: 0.85em;
        border-radius: 8px;
        font-family: 'Courier New', monospace;
        font-weight: 600;
        letter-spacing: 0.5px;
        text-transform: uppercase;
        cursor: pointer;
        transition: all 0.2s ease;
        border: 1px solid rgba(var(--theme-rgb, 170, 0, 255), 0.35);
        background: rgba(var(--theme-rgb, 170, 0, 255), 0.08);
        color: rgba(255, 255, 255, 0.85);
      }
      .domain-action-btn:hover:not(:disabled) {
        background: rgba(var(--theme-rgb, 170, 0, 255), 0.2);
        border-color: rgba(var(--theme-rgb, 170, 0, 255), 0.6);
      }
      .domain-action-btn.set-primary:disabled {
        background: rgba(255, 255, 255, 0.04);
        color: rgba(255, 255, 255, 0.35);
        border-color: rgba(255, 255, 255, 0.1);
        cursor: not-allowed;
      }
      .domain-action-btn.secondary {
        background: transparent;
        border: 1px solid rgba(255, 255, 255, 0.15);
        color: rgba(255, 255, 255, 0.7);
        font-size: 0.8em;
        padding: 7px 14px;
      }
      .domain-action-btn.secondary:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.06);
        border-color: rgba(255, 255, 255, 0.3);
        color: #fff;
      }
      .domain-action-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }
      .domain-refresh-btn {
        background: transparent;
        border: 1px solid rgba(var(--theme-rgb), 0.25);
        color: var(--theme-color, #aa00ff);
        padding: 6px 12px;
        border-radius: 6px;
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        transition: all 0.2s;
      }
      .domain-refresh-btn:hover {
        background: rgba(var(--theme-rgb), 0.12);
        border-color: var(--theme-color, #aa00ff);
      }
      .domain-empty {
        text-align: center;
        padding: 40px 20px;
        color: rgba(255, 255, 255, 0.45);
        font-family: 'Courier New', monospace;
        font-size: 0.9em;
      }
      .domain-mgmt-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }
      .domain-mgmt-title {
        margin: 0;
        color: #fff;
        font-family: 'Courier New', monospace;
        font-size: 1em;
        font-weight: 600;
      }
      .domain-primary-card {
        background: rgba(var(--theme-rgb, 170, 0, 255), 0.06);
        padding: 14px 16px;
        border-radius: 10px;
        margin-bottom: 16px;
        border: 1px solid rgba(var(--theme-rgb, 170, 0, 255), 0.2);
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
      }
      .domain-primary-info {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
      }
      .domain-primary-star {
        color: var(--theme-color, #aa00ff);
        font-size: 1em;
        flex-shrink: 0;
      }
      .domain-primary-label {
        color: rgba(255, 255, 255, 0.55);
        font-family: 'Courier New', monospace;
        font-size: 0.85em;
        flex-shrink: 0;
      }
      .domain-primary-value {
        color: var(--theme-color, #aa00ff);
        font-weight: bold;
        font-family: 'Courier New', monospace;
        font-size: 0.95em;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .domain-xp-row {
        display: flex;
        gap: 12px;
        margin-bottom: 16px;
      }
      .domain-xp-card {
        flex: 1;
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(var(--theme-rgb), 0.15);
        border-radius: 8px;
        padding: 10px;
        text-align: center;
      }
      .domain-xp-label {
        font-size: 0.75em;
        color: rgba(255, 255, 255, 0.5);
        margin-bottom: 4px;
        font-family: 'Courier New', monospace;
      }
      .domain-xp-value {
        font-size: 0.9em;
        color: var(--theme-color, #aa00ff);
        font-weight: bold;
        font-family: 'Courier New', monospace;
      }
    </style>

    <div class="domain-container">
      <!-- Tabs -->
      <div class="domain-tabs">
        <button class="domain-tab active" data-tab="register">
          + Register Domain
        </button>
        <button class="domain-tab" data-tab="management">
          Domain Management
        </button>
      </div>

      <!-- Register Tab -->
      <div class="domain-tab-content active" data-content="register">
        <div class="domain-input-container">
          <div class="domain-input-row">
            <input 
              type="text" 
              class="domain-input" 
              id="domain-name-input" 
              placeholder="e.g., mydomain (only letters, numbers, hyphens)"
              maxlength="63"
            >
            <div class="domain-suffix">.somi</div>
          </div>
          <div class="domain-hint">
            Only letters (a-z), numbers (0-9), and hyphens (-) are allowed. Special characters will be removed.
          </div>
        </div>

        <div class="domain-status not-connected" id="domain-status" style="display: ${isConnected ? 'none' : 'block'};">
          ${isConnected ? '' : 'Please connect your wallet to register a domain'}
        </div>

        <div class="domain-cost">
          Registration cost: <strong>5 SOMI</strong>
        </div>
        
        <div style="background: rgba(0, 0, 0, 0.2); padding: 10px; border-radius: 4px; margin-top: 15px; margin-bottom: 15px; text-align: center; border: 1px solid rgba(var(--theme-rgb), 0.3);">
          <div style="font-size: 0.85em; color: rgba(255, 255, 255, 0.7); margin-bottom: 4px;">XP Reward</div>
          <div style="font-size: 1.2em; color: var(--theme-color, #aa00ff); font-weight: bold; font-family: 'Courier New', monospace;">+100 XP</div>
        </div>
        
        ${isConnected ? `
        <div class="domain-balance" style="text-align: center; margin-top: 10px; font-size: 0.9em; color: rgba(255, 255, 255, 0.7); font-family: 'Courier New', monospace;">
          Your SOMI Balance: <strong id="domain-somi-balance" style="color: var(--theme-color, #aa00ff);">Loading...</strong>
        </div>
        ` : ''}

        <button 
          class="primary-btn domain-register-btn" 
          id="domain-register-btn"
          data-action="domain-register"
          ${isConnected ? '' : 'disabled'}
        >
          ${isConnected ? 'REGISTER DOMAIN' : 'CONNECT WALLET'}
        </button>
      </div>

      <!-- Management Tab -->
      <div class="domain-tab-content" data-content="management">
        <div class="domain-mgmt-header">
          <h3 class="domain-mgmt-title">Your Domains</h3>
          <button class="domain-refresh-btn" id="domain-refresh-btn" data-action="domain-refresh">
            ↻ Refresh
          </button>
        </div>

        <div id="domain-primary-section" class="domain-primary-card" style="display: none;">
          <div class="domain-primary-info">
            <span class="domain-primary-star">★</span>
            <span class="domain-primary-label">Primary:</span>
            <span id="domain-primary-name" class="domain-primary-value"></span>
          </div>
          <button class="domain-action-btn secondary" id="domain-clear-primary-btn" data-action="domain-clear-primary">
            Clear
          </button>
        </div>

        <div class="domain-xp-row">
          <div class="domain-xp-card">
            <div class="domain-xp-label">Set Primary</div>
            <div class="domain-xp-value">+50 XP</div>
          </div>
          <div class="domain-xp-card">
            <div class="domain-xp-label">Renew Domain</div>
            <div class="domain-xp-value">+75 XP</div>
          </div>
        </div>

        <div id="domain-list" class="domain-list">
          <div class="domain-empty">
            ${isConnected ? 'Loading domains...' : 'Please connect your wallet to view your domains'}
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Generate Bridge content (simple UI for bridging to Somnia Mainnet SOMI)
 */
export async function generateBridgeContent(walletAddress = null) {
  const isConnected = !!walletAddress;
  const buttonText = 'SOON';
  const buttonDisabled = 'disabled';

  // Load initial balances if wallet is connected
  let sellBalance = '0.00';
  let buyBalance = '0.00';
  let sellToken = 'ETH';
  let sellNetwork = 'Base';

  if (isConnected) {
    try {
      await BridgeService.init();
      // Default: Base ETH
      sellBalance = await BridgeService.getBaseETHBalance();
      buyBalance = await BridgeService.getSOMIBalance();
    } catch (error) {
      console.error('Error loading initial bridge balances:', error);
    }
  }

  return `
    <style>
      .bridge-container {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .bridge-card {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(var(--theme-rgb, 255,0,85), 0.25);
        border-radius: 10px;
        padding: 14px;
      }
      .bridge-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 10px;
        margin-bottom: 8px;
        font-family: 'Courier New', monospace;
        color: rgba(255,255,255,0.8);
      }
      .bridge-row:last-child { margin-bottom: 0; }
      .bridge-amount {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .bridge-amount-top {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
      }
      .bridge-amount-value {
        font-size: 2.2em;
        font-weight: 700;
        color: #fff;
        background: transparent;
        border: none;
        outline: none;
        width: 100%;
        font-family: 'Courier New', monospace;
        text-align: left;
      }
      .bridge-amount-value::-webkit-outer-spin-button,
      .bridge-amount-value::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
      .bridge-amount-value[type="number"] {
        -moz-appearance: textfield;
      }
      .bridge-balance {
        font-size: 0.9em;
        color: rgba(255,255,255,0.6);
      }
      .bridge-token-btn {
        display: inline-flex;
        align-items: center;
        gap: 8px;
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,255,255,0.15);
        border-radius: 16px;
        padding: 8px 12px;
        font-family: 'Courier New', monospace;
        color: #fff;
        cursor: pointer;
        position: relative;
      }
      .bridge-token-btn span {
        font-weight: 700;
      }
      .bridge-token-icon {
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: var(--token-icon, url('/somniablack.png')) center/cover no-repeat;
      }
      .bridge-token-icon .badge {
        position: absolute;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--chain-icon, url('/somniablack.png')) center/cover no-repeat;
        bottom: -2px;
        right: -2px;
        border: 2px solid #0d0a14;
      }
      .bridge-token-icon {
        position: relative;
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: var(--token-icon, url('/somniablack.png')) center/cover no-repeat;
      }
      .bridge-token-icon .badge {
        position: absolute;
        width: 18px;
        height: 18px;
        border-radius: 50%;
        background: var(--chain-icon, url('/somniablack.png')) center/cover no-repeat;
        bottom: -2px;
        right: -2px;
        border: 2px solid #0d0a14;
      }
      .bridge-percent {
        display: flex;
        gap: 6px;
      }
      .bridge-percent button,
      .bridge-percent-btn {
        background: rgba(255,255,255,0.08);
        border: 1px solid rgba(255,255,255,0.15);
        color: #fff;
        padding: 4px 10px;
        border-radius: 12px;
        cursor: pointer;
        font-family: 'Courier New', monospace;
        font-size: 0.8em;
        transition: all 0.2s;
      }
      .bridge-percent button:hover,
      .bridge-percent-btn:hover {
        background: rgba(var(--theme-rgb, 255,0,85), 0.2);
        border-color: rgba(var(--theme-rgb, 255,0,85), 0.5);
        color: var(--theme-color, #ff0055);
      }
      .bridge-divider {
        display: flex;
        justify-content: center;
        align-items: center;
        margin: 4px 0;
      }
      .bridge-arrow {
        width: 36px;
        height: 36px;
        border-radius: 10px;
        border: 1px solid rgba(255,255,255,0.2);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #fff;
        font-size: 1.2em;
      }
      .bridge-footer {
        font-size: 0.85em;
        color: rgba(255,255,255,0.6);
        font-family: 'Courier New', monospace;
        text-align: center;
        margin-top: 6px;
      }
      .bridge-btn {
        width: 100%;
        padding: 14px;
        margin-top: 4px;
        font-size: 1em;
      }
      /* Small panel disabled; using full-screen selector below */
      .bridge-label {
        font-size: 0.9em;
        color: rgba(255,255,255,0.7);
      }
      .bridge-chain {
        font-size: 0.85em;
        color: rgba(255,255,255,0.6);
      }
    </style>

    <div class="bridge-container">
      <div class="bridge-card">
        <div class="bridge-row">
          <span class="bridge-label">Sell</span>
          <div class="bridge-token-btn" data-token-role="sell" id="bridge-sell-btn" style="--token-icon:url('https://assets.coingecko.com/coins/images/279/large/ethereum.png'); --chain-icon:url('https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/base/info/logo.png');">
            <div class="bridge-token-icon"><div class="badge"></div></div>
            <div style="display:flex;flex-direction:column;gap:2px;">
              <span data-token-symbol>ETH</span>
              <small class="bridge-chain" data-token-chain>Base</small>
            </div>
          </div>
        </div>
        <div class="bridge-amount">
          <div class="bridge-amount-top">
            <input type="number" class="bridge-amount-value" id="bridge-amount-input" value="0" step="any" min="0" placeholder="0" />
            <div class="bridge-balance">Balance: ${parseFloat(sellBalance || '0').toFixed(4)} ${sellToken}</div>
          </div>
          <div class="bridge-percent">
            <button class="bridge-percent-btn" data-percent="25">25%</button>
            <button class="bridge-percent-btn" data-percent="50">50%</button>
            <button class="bridge-percent-btn" data-percent="75">75%</button>
            <button class="bridge-percent-btn" data-percent="100">MAX</button>
          </div>
        </div>
      </div>

      <div class="bridge-divider">
        <div class="bridge-arrow">↓</div>
      </div>

      <div class="bridge-card">
        <div class="bridge-row">
          <span class="bridge-label">Buy</span>
          <div class="bridge-token-btn" style="cursor: default; gap: 10px; --token-icon:url('/somniablack.png'); --chain-icon:url('/somniablack.png');">
            <div class="bridge-token-icon"><div class="badge"></div></div>
            <div style="display:flex;flex-direction:column;gap:2px;">
              <span>SOMI</span>
              <small class="bridge-chain">Somnia</small>
            </div>
          </div>
        </div>
        <div class="bridge-amount">
          <div class="bridge-amount-top">
            <div class="bridge-amount-value">0</div>
            <div class="bridge-balance">Balance: ${parseFloat(buyBalance || '0').toFixed(4)} SOMI</div>
          </div>
        </div>
      </div>

      <button class="primary-btn bridge-btn" ${buttonDisabled} data-action="bridge">
        <span class="btn-text">${buttonText}</span>
      </button>
      <div class="bridge-footer">Bridge assets to Somnia Mainnet (SOMI)</div>
    </div>

  `;
}

export default {
  generateSwapContent,
  generateLendingContent,
  generateMintContent,
  generateGameHouseContent,
  generateDomainContent,
  generateBridgeContent
};
