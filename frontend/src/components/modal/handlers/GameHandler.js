/**
 * Game Handler
 * Handles casino game interactions (Coin Flip, Dice Roll, VoidRun)
 */
import { ProfileService } from '../../../services/ProfileService.js';
import { QuestService } from '../../../services/QuestService.js';
import { SoundManager } from '../utils/SoundManager.js';
import * as VoidRunService from '../../../services/VoidRunService.js';
import { SwapService } from '../../../services/SwapService.js';
import { VoidRunHandler } from './VoidRunHandler.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { ethers } from 'ethers';
import COINFLIP_SERVICE from '../../../services/CoinflipService.js';
import { VOIDRUN_CONFIG, VOID_RUN_ABI } from '../../../config/voidrun.config.js';
import { NETWORK_CONFIG } from '../../../config/network.config.js';
import { getWinSharePopup } from '../../WinSharePopup.js';
import { domainService } from '../../../services/DomainService.js';

export class GameHandler {
  constructor(modal) {
    this.modal = modal;
    this.currentGame = null;
    this.voidrunHandler = null;
  }

  /**
   * Initialize game house UI
   */
  initUI() {
    // Game card click handlers
    const gameCards = this.modal.bodyEl.querySelectorAll('.game-card');
    gameCards.forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('game-play-btn')) return; // Button click handled separately
        const gameType = card.dataset.game;
        if (gameType) {
          this.startGame(gameType);
        }
      });
    });

    // Play button handlers
    const playButtons = this.modal.bodyEl.querySelectorAll('[data-action^="play-"]');
    playButtons.forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const action = btn.dataset.action;
        if (action === 'play-coinflip') {
          this.startGame('coinflip');
        } else if (action === 'play-dice') {
          this.startGame('dice');
        } else if (action === 'play-voidrun') {
          if (!this.voidrunHandler) this.voidrunHandler = new VoidRunHandler(this.modal, this);
          this.openVoidRun();
        }
      });
    });

    // Load SOMI balance into header center (connected wallet)
    (async () => {
      const addr = this.modal.walletAddress;
      if (!addr) {
        this.modal.setHeaderCenter('');
        return;
      }
      try {
        const balance = await SwapService.getTokenBalance('SOMI', addr);
        const text = this.formatBalanceText(balance);
        this.modal.setHeaderCenter(
          `<span class="modal-header-balance-wrap"><img src="/SomniaNoBackGround.png" alt="Somnia" class="modal-header-balance-logo" /><span class="modal-header-balance-label">Balance</span> <span id="game-house-balance" class="somi-balance">${text} SOMI</span></span>`
        );
      } catch (e) {
        this.modal.setHeaderCenter('');
      }
    })();
  }

  /**
   * Format balance number for display (same logic as initUI).
   */
  formatBalanceText(balanceStr) {
    const num = parseFloat(balanceStr || '0');
    return num >= 1000 ? num.toFixed(0) : num >= 1 ? num.toFixed(2) : num >= 0.01 ? num.toFixed(4) : num.toFixed(6);
  }

  /**
   * Refresh Game House header balance and show win/loss delta animation.
   * Call after Void Run or Coin Flip ends. Delta: profit (positive) or loss (negative) in SOMI.
   * @param {number} deltaSomi - Profit (e.g. 1.05) or loss (e.g. -1) in SOMI
   */
  async refreshGameHouseBalanceWithDelta(deltaSomi) {
    const addr = this.modal?.walletAddress;
    const modalEl = document.getElementById('game-modal');
    const centerEl = modalEl?.querySelector('#modal-header-center');
    if (!addr || !centerEl) return;

    const wrap = centerEl.querySelector('.modal-header-balance-wrap');
    if (!wrap) return;

    const balanceSpan = wrap.querySelector('.somi-balance, #game-house-balance');
    const currentText = balanceSpan?.textContent?.trim() || '0 SOMI';
    const currentNum = parseFloat(currentText.replace(/\s*SOMI$/, '')) || 0;
    const optimistic = Math.max(0, currentNum + deltaSomi);
    const displayBalance = this.formatBalanceText(String(optimistic));

    const isWin = deltaSomi > 0;
    const abs = Math.abs(deltaSomi);
    let formattedAbs;
    if (abs >= 1) {
      formattedAbs = abs.toFixed(2);
    } else if (abs >= 0.01) {
      formattedAbs = abs.toFixed(4);
    } else {
      formattedAbs = abs.toFixed(6);
    }
    const deltaStr = `${isWin ? '+' : '-'}${formattedAbs}`;
    const deltaClass = isWin ? 'game-house-balance-delta game-house-balance-delta--win' : 'game-house-balance-delta game-house-balance-delta--loss';

    const newHtml = `<span class="modal-header-balance-wrap"><img src="/SomniaNoBackGround.png" alt="Somnia" class="modal-header-balance-logo" /><span class="modal-header-balance-label">Balance</span> <span id="game-house-balance" class="somi-balance">${displayBalance} SOMI</span> <span class="${deltaClass}">${deltaStr} SOMI</span></span>`;
    this.modal.setHeaderCenter(newHtml);

    const removeDelta = () => {
      const w = document.getElementById('game-modal')?.querySelector('#modal-header-center .modal-header-balance-wrap');
      const deltaSpan = w?.querySelector('.game-house-balance-delta');
      if (deltaSpan) deltaSpan.remove();
    };

    setTimeout(async () => {
      try {
        const balance = await SwapService.getTokenBalance('SOMI', addr);
        const text = this.formatBalanceText(balance);
        const span = document.getElementById('game-modal')?.querySelector('#game-house-balance');
        if (span) span.textContent = `${text} SOMI`;
      } catch (e) {
        console.warn('Game House balance refresh failed', e);
      }
      removeDelta();
    }, 2800);
  }

  /**
   * Start a game
   */
  startGame(gameType) {
    this.currentGame = gameType;

    if (gameType === 'coinflip') {
      this.showCoinFlipGame();
    } else if (gameType === 'dice') {
      this.showDiceGame();
    } else if (gameType === 'voidrun') {
      if (!this.voidrunHandler) {
        this.voidrunHandler = new VoidRunHandler(this.modal, this);
      }
      this.openVoidRun();
    }
  }

  /**
   * Open Void Run: check last game first (when wallet connected), then show new game / last result / resume.
   */
  async openVoidRun() {
    const walletAddress = this.modal.walletAddress || null;
    if (!walletAddress) {
      this.voidrunHandler.showBetPanel();
      return;
    }

    // Loop to skip and abandon stale games until we find a valid one or none
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const { game } = await VoidRunService.getLastGame();
        if (!game) {
          this.voidrunHandler.showBetPanel();
          return;
        }
        if (game.isGameOver) {
          await this.voidrunHandler.showLastGameResult(game, { allowNew: true });
          return;
        }

        const selectedCount = (game.selectedTiles || []).length;
        const currentRow = game.currentRow ?? 0;

        // Stale game: row 0, no moves — check if paid on-chain
        if (currentRow === 0 && selectedCount === 0) {
          let isStale = true;
          try {
            const provider = new ethers.BrowserProvider(window.ethereum);
            const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, provider);
            const onChainId = await contract.getOnChainGameId(game.preliminaryGameId);
            if (onChainId && onChainId !== 0n) {
              isStale = false;
            }
          } catch { /* assume stale on error */ }

          if (isStale) {
            // Abandon this stale game in DB so it doesn't block future queries
            try {
              await VoidRunService.abandonGame(game.preliminaryGameId, walletAddress);
            } catch { /* ignore abandon errors */ }
            continue; // retry to find next game
          }
        }

        await this.voidrunHandler.resumeGame(game, walletAddress);
        return;
      } catch (e) {
        console.warn('VoidRun getLastGame failed, showing bet panel', e);
        this.voidrunHandler.showBetPanel();
        return;
      }
    }

    // After max attempts, just show bet panel
    this.voidrunHandler.showBetPanel();
  }

  /**
   * Show Coin Flip game
   */
  showCoinFlipGame() {
    this.modal.setContent(`
      <style>
        .coin-flip-layout { display: flex; gap: 20px; padding: 16px 20px; flex-wrap: wrap; align-items: stretch; max-height: calc(100vh - 120px); min-height: 280px; overflow: hidden; }
        .coin-flip-panel { flex: 1 1 380px; min-width: 280px; display: flex; flex-direction: column; align-items: center; }
        .coin-game-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 20px;
          padding: 20px;
        }
        .coin-display {
          width: 200px;
          height: 200px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.3s;
          overflow: hidden;
        }
        .coin-display img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .coin-display.flipping {
          animation: coinFlip 0.6s linear infinite;
        }
        @keyframes coinFlip {
          0% { transform: rotateY(0deg); }
          100% { transform: rotateY(360deg); }
        }
        .coin-result {
          font-size: 24px;
          font-weight: bold;
          color: #ffaa00;
          font-family: 'Courier New', monospace;
        }
        .coin-buttons {
          display: flex;
          gap: 15px;
        }
        .coin-btn {
          padding: 12px 24px;
          background: rgba(255, 170, 0, 0.2);
          border: 2px solid #ffaa00;
          color: #ffaa00;
          border-radius: 8px;
          font-family: 'Courier New', monospace;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .coin-btn:hover {
          background: rgba(255, 170, 0, 0.4);
        }
        .coin-btn.selected {
          background: rgba(255, 170, 0, 0.6);
          border-color: #ffcc00;
          box-shadow: 0 0 15px rgba(255, 170, 0, 0.5);
        }
        .coin-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .coin-play-btn {
          padding: 14px 32px;
          background: rgba(0, 255, 136, 0.2);
          border: 2px solid #00ff88;
          color: #00ff88;
          border-radius: 8px;
          font-family: 'Courier New', monospace;
          font-size: 16px;
          font-weight: bold;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 10px;
        }
        .coin-play-btn:hover:not(:disabled) {
          background: rgba(0, 255, 136, 0.4);
          box-shadow: 0 0 20px rgba(0, 255, 136, 0.4);
        }
        .coin-play-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .coin-win-share-wrap {
          margin-top: 14px;
          text-align: center;
        }
        .coin-share-win-btn {
          padding: 10px 20px;
          background: rgba(0, 255, 136, 0.15);
          border: 2px solid rgba(0, 255, 136, 0.6);
          color: #00ff88;
          border-radius: 8px;
          font-family: 'Courier New', monospace;
          font-size: 13px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .coin-share-win-btn:hover {
          background: rgba(0, 255, 136, 0.25);
        }
        .back-btn {
          align-self: flex-start;
          padding: 8px 16px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: rgba(255, 255, 255, 0.8);
          border-radius: 6px;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          cursor: pointer;
          margin-bottom: 8px;
        }
        .coin-bet-section { display:flex; flex-direction:column; gap:8px; align-items:center; margin-bottom:8px; }
        .coin-bet-label-wrap { display:flex; align-items:center; gap:6px; justify-content:center; }
        .coin-bet-logo { width:20px; height:20px; border-radius:50%; }
        .coin-bet-row { display:flex; gap:8px; align-items:center; }
        .coin-bet-input { padding:8px 12px; border-radius:8px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.35); color:#fff; width:120px; text-align:center; }
        .coin-bet-btn { padding:8px 10px; border-radius:8px; background: rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#ffaa00; cursor:pointer; display:flex; align-items:center; gap:4px; }
        .coin-bet-btn.active { background: rgba(255,170,0,0.2); border-color:#ffaa00; color:#fff; }
        .coin-bet-btn-logo { width:14px; height:14px; border-radius:50%; }
        #coin-leaderboard-list { max-height: 320px; overflow-y: auto; border-radius: 10px; background: rgba(0,0,0,0.25); padding: 6px 4px; }
        #coin-leaderboard-list::-webkit-scrollbar { width: 6px; }
        #coin-leaderboard-list::-webkit-scrollbar-track { background: rgba(255,255,255,0.04); border-radius: 3px; }
        #coin-leaderboard-list::-webkit-scrollbar-thumb { background: rgba(255,170,0,0.3); border-radius: 3px; }
        @media (max-width: 768px) {
          .coin-flip-layout { flex-direction: column; gap: 12px; padding: 10px 10px; max-height: none; overflow: visible; }
          .coin-flip-panel { flex: 0 0 auto; min-width: 0; }
          .coin-display { width: 140px; height: 140px; font-size: 48px; line-height: 140px; }
          .coin-result { font-size: 18px; }
          .coin-btn { padding: 10px 20px; font-size: 14px; }
          .coin-buttons { gap: 10px; }
          .coin-bet-row { flex-wrap: wrap; gap: 6px; justify-content: center; }
          .coin-bet-input { width: 80px; }
          .coin-bet-btn { padding: 6px 8px; font-size: 11px; }
          .coin-game-container { gap: 14px; padding: 12px; }
          #coin-leaderboard-list { max-height: 220px; }
        }
      </style>
      <div class="coin-flip-layout">
        <div class="coin-flip-panel">
          <button class="back-btn" data-action="back-to-games">← BACK</button>
          <div class="coin-bet-section">
            <div class="coin-bet-label-wrap">
              <img src="/SomniaNoBackGround.png" class="coin-bet-logo" alt="SOMI" />
              <label class="coin-bet-label">Bet (SOMI)</label>
            </div>
            <div class="coin-bet-row">
              <input id="coin-bet-amount" class="coin-bet-input" value="1" placeholder="1" />
              <button type="button" class="coin-bet-btn active" data-bet="1"><span>1 SOMI</span> <img src="/SomniaNoBackGround.png" class="coin-bet-btn-logo" alt="" /></button>
              <button type="button" class="coin-bet-btn" data-bet="5"><span>5 SOMI</span> <img src="/SomniaNoBackGround.png" class="coin-bet-btn-logo" alt="" /></button>
              <button type="button" class="coin-bet-btn" data-bet="10"><span>10 SOMI</span> <img src="/SomniaNoBackGround.png" class="coin-bet-btn-logo" alt="" /></button>
            </div>
            <div id="coin-max-bet-hint" style="font-size:11px;color:rgba(255,255,255,0.5);margin-top:4px;">Max bet: loading…</div>
            <div id="coin-payout" style="font-size:12px;color:rgba(255,255,255,0.7);margin-top:6px;">Win payout: — SOMI</div>
          </div>
          <div class="coin-game-container">
            <div class="coin-display" id="coin-display">
              <img src="/heads.webp" alt="Coin" id="coin-image" />
            </div>
            <div class="coin-result" id="coin-result">Choose Heads or Tails</div>
            <div class="coin-buttons">
              <button class="coin-btn" data-choice="heads" id="coin-btn-heads">HEADS</button>
              <button class="coin-btn" data-choice="tails" id="coin-btn-tails">TAILS</button>
            </div>
            <button class="coin-play-btn" id="coin-play-btn" disabled>PLAY</button>
            <div id="coin-win-share-wrap" class="coin-win-share-wrap" style="display:none;">
              <button type="button" id="coin-share-win-btn" class="coin-share-win-btn">Share win</button>
            </div>
          </div>
        </div>
        <div class="voidrun-leaderboard">
          <h4>Leaderboard</h4>
          <p class="voidrun-leaderboard-sub">Net profit: (payout − bet on wins) − lost bets</p>
          <div class="voidrun-lb-tabs">
            <button type="button" class="voidrun-lb-tab" data-coin-lb-period="daily">Daily</button>
            <button type="button" class="voidrun-lb-tab" data-coin-lb-period="weekly">Weekly</button>
            <button type="button" class="voidrun-lb-tab active" data-coin-lb-period="all">All time</button>
          </div>
          <div id="coin-lb-range" style="font-size:10px;color:rgba(255,255,255,0.35);margin:-10px 0 12px 0;min-height:14px;"></div>
          <div id="coin-leaderboard-list">Loading…</div>
        </div>
      </div>
    `);

    const leaderboardListEl = this.modal.bodyEl.querySelector('#coin-leaderboard-list');
    const lbRangeEl = this.modal.bodyEl.querySelector('#coin-lb-range');

    function formatCoinLbAddr(addr) {
      if (!addr || typeof addr !== 'string') return '—';
      const a = String(addr);
      if (a.length < 12) return a;
      return `${a.slice(0, 6)}…${a.slice(-4)}`;
    }
    function formatCoinLbSomi(ethStr) {
      const n = parseFloat(ethStr);
      if (n >= 1000) return n.toFixed(0);
      if (n >= 1) return n.toFixed(2);
      if (n >= 0.01) return n.toFixed(4);
      return n.toFixed(6);
    }

    async function loadCoinLeaderboard(period) {
      if (!leaderboardListEl) return;
      leaderboardListEl.innerHTML = 'Loading…';
      if (lbRangeEl) {
        if (period === 'daily') {
          const now = new Date();
          const d = now.getUTCDate();
          const m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][now.getUTCMonth()];
          const y = now.getUTCFullYear();
          lbRangeEl.textContent = `${d} ${m} ${y} (UTC)`;
        } else {
          lbRangeEl.textContent = period === 'weekly' ? 'Last 7 days' : 'All time';
        }
      }
      try {
        let currentAddr = null;
        try {
          const { AuthService } = await import('../../../services/AuthService.js');
          const u = AuthService.getUser();
          if (u && u.wallet_address) currentAddr = String(u.wallet_address).toLowerCase();
        } catch (err) {}
        const res = await COINFLIP_SERVICE.getLeaderboard({
          period,
          limit: 10,
          me: currentAddr || undefined,
        });
        const entries = res.entries ?? [];
        const me = res.me;

        // Ignore stale response when user switched tab before request completed
        const container = leaderboardListEl.closest('.voidrun-leaderboard');
        const activePeriod = container?.querySelector('.voidrun-lb-tab.active')?.dataset?.coinLbPeriod ?? 'all';
        if (activePeriod !== period) return;

        const rows = (entries || []).map((e) => {
          const displayName = (e.domainName && String(e.domainName).trim())
            ? `${String(e.domainName).trim()}.somi`
            : formatCoinLbAddr(e.playerAddress || '');
          const isMe = currentAddr && e.playerAddress && (String(e.playerAddress).toLowerCase() === currentAddr);
          const rowClass = isMe ? ' voidrun-lb-row--me' : '';
          const netEth = e.netProfitEth ?? '0';
          const netNum = parseFloat(netEth);
          const isLoss = netNum < 0;
          const amountClass = isLoss ? ' voidrun-lb-amount--loss' : '';
          const amountStr = isLoss
            ? `−${formatCoinLbSomi(String(Math.abs(netNum)))} SOMI`
            : `+${formatCoinLbSomi(netEth)} SOMI`;
          return `<div class="voidrun-lb-row${rowClass}"><span class="voidrun-lb-rank">${e.rank}</span><span class="voidrun-lb-addr" title="${(e.playerAddress || '').replace(/"/g, '&quot;')}">${displayName.replace(/</g, '&lt;')}</span><span class="voidrun-lb-amount${amountClass}">${amountStr}</span></div>`;
        });
        if (me && (me.rank > 10 || !entries.some((e) => (e.playerAddress || '').toLowerCase() === (me.playerAddress || '').toLowerCase()))) {
          const meName = (me.domainName && String(me.domainName).trim())
            ? `${String(me.domainName).trim()}.somi`
            : formatCoinLbAddr(me.playerAddress || '');
          const netNum = parseFloat(me.netProfitEth);
          const isLoss = netNum < 0;
          const amountClass = isLoss ? ' voidrun-lb-amount--loss' : '';
          const amountStr = isLoss
            ? `−${formatCoinLbSomi(String(Math.abs(netNum)))} SOMI`
            : `+${formatCoinLbSomi(me.netProfitEth)} SOMI`;
          rows.push(`<div class="voidrun-lb-row voidrun-lb-row--me"><span class="voidrun-lb-rank">${me.rank}</span><span class="voidrun-lb-addr">${meName.replace(/</g, '&lt;')}</span><span class="voidrun-lb-amount${amountClass}">${amountStr}</span></div>`);
        }
        if (rows.length === 0) {
          leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">No players yet</span></div>';
          return;
        }
        leaderboardListEl.innerHTML = rows.join('');
      } catch (e) {
        leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">Failed to load</span></div>';
      }
    }

    loadCoinLeaderboard('all');
    this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab[data-coin-lb-period]').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab[data-coin-lb-period]').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        loadCoinLeaderboard(tab.dataset.coinLbPeriod || 'all');
      });
    });

    // Add event listeners
    const headsBtn = this.modal.bodyEl.querySelector('#coin-btn-heads');
    const tailsBtn = this.modal.bodyEl.querySelector('#coin-btn-tails');
    const playBtn = this.modal.bodyEl.querySelector('#coin-play-btn');
    const backBtn = this.modal.bodyEl.querySelector('[data-action="back-to-games"]');
    const coinDisplay = this.modal.bodyEl.querySelector('#coin-display');
    const coinResult = this.modal.bodyEl.querySelector('#coin-result');
    const betInput = this.modal.bodyEl.querySelector('#coin-bet-amount');
    const betButtons = this.modal.bodyEl.querySelectorAll('.coin-bet-btn');

    let selectedChoice = null;

    const housePercent = Number(import.meta.env.VITE_COINFLIP_HOUSE_PERCENT || '5');
    const payoutNumerator = 200 - 2 * housePercent;

    let coinflipMaxBetEth = null;
    (async () => {
      try {
        const limits = await COINFLIP_SERVICE.getPotLimits();
        const maxEth = parseFloat(limits.maxBetEth || '0');
        if (Number.isFinite(maxEth)) {
          coinflipMaxBetEth = maxEth;
          const hintEl = this.modal.bodyEl.querySelector('#coin-max-bet-hint');
          if (hintEl) {
            hintEl.textContent = `Max bet: ${maxEth < 0.01 ? maxEth.toFixed(6) : maxEth.toFixed(2)} SOMI`;
          }
          clampCoinBetInput();
          updatePayoutDisplay();
          updateBalanceCheck();
        }
      } catch (e) {
        console.warn('Coinflip pot limits failed', e);
        const hintEl = this.modal.bodyEl.querySelector('#coin-max-bet-hint');
        if (hintEl) hintEl.textContent = 'Max bet: —';
      }
    })();

    const updatePayoutDisplay = () => {
      const payoutEl = this.modal.bodyEl.querySelector('#coin-payout');
      if (!payoutEl) return;
      const betStr = (betInput && betInput.value) ? betInput.value.trim() : '1';
      try {
        const betWei = ethers.parseEther(betStr);
        const payoutWei = (BigInt(betWei) * BigInt(payoutNumerator)) / 100n;
        payoutEl.textContent = `Win payout: ${ethers.formatUnits(payoutWei, 18)} SOMI`;
      } catch (e) {
        payoutEl.textContent = 'Win payout: — SOMI';
      }
    };

    const updateBalanceCheck = async () => {
      try {
        const walletAddress = this.modal.walletAddress;
        if (!walletAddress) return;
        const balanceStr = await SwapService.getTokenBalance('SOMI', walletAddress);
        const betStr = (betInput && betInput.value) ? betInput.value.trim() : '1';
        try {
          const betWei = ethers.parseEther(betStr);
          const balanceWei = ethers.parseEther(balanceStr || '0');
          const hasEnough = BigInt(balanceWei) >= BigInt(betWei);
          headsBtn.disabled = !hasEnough;
          tailsBtn.disabled = !hasEnough;
        } catch (e) {
          headsBtn.disabled = true;
          tailsBtn.disabled = true;
        }
      } catch (e) {
        console.warn('Balance check failed', e);
      }
    };

    betButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        let val = btn.dataset.bet;
        if (coinflipMaxBetEth != null && coinflipMaxBetEth > 0) {
          const num = parseFloat(val);
          if (!Number.isNaN(num) && num > coinflipMaxBetEth) {
            val = coinflipMaxBetEth < 0.01 ? coinflipMaxBetEth.toFixed(6) : coinflipMaxBetEth.toFixed(2);
          }
        }
        const numVal = parseFloat(val);
        const displayVal = Number.isInteger(numVal) ? String(numVal) : val;
        betButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (betInput) betInput.value = displayVal;
        updatePayoutDisplay();
        updateBalanceCheck();
      });
    });

    const MIN_BET_SOMI = 0.1;
    const clampCoinBetInput = () => {
      if (!betInput) return;
      const raw = (betInput.value || '').trim();
      // Allow free typing: do not touch empty, "0", or "0." (user may be typing or deleting)
      if (raw === '' || raw.endsWith('.')) return;
      const num = parseFloat(raw);
      if (Number.isNaN(num) || num === 0) return;
      let clamped = num;
      if (num < MIN_BET_SOMI) clamped = MIN_BET_SOMI;
      if (coinflipMaxBetEth != null && coinflipMaxBetEth > 0 && clamped > coinflipMaxBetEth) clamped = coinflipMaxBetEth;
      if (clamped !== num) {
        betInput.value = Number.isInteger(clamped) ? String(clamped) : (clamped < 0.01 ? clamped.toFixed(6) : clamped.toFixed(2));
        betButtons.forEach(b => b.classList.toggle('active', b.dataset.bet === String(clamped)));
      } else if (num < MIN_BET_SOMI) {
        betInput.value = String(MIN_BET_SOMI);
        betButtons.forEach(b => b.classList.toggle('active', b.dataset.bet === String(MIN_BET_SOMI)));
      }
    };
    if (betInput) {
      betInput.addEventListener('input', () => {
        clampCoinBetInput();
        updatePayoutDisplay();
        if (betInput._debounce) clearTimeout(betInput._debounce);
        betInput._debounce = setTimeout(() => updateBalanceCheck(), 300);
      });
      betInput.addEventListener('blur', () => {
        clampCoinBetInput();
        updatePayoutDisplay();
        updateBalanceCheck();
      });
    }

    updatePayoutDisplay();
    updateBalanceCheck();

    // Selection buttons event listeners
    headsBtn.addEventListener('click', () => {
      if (isFlipping) return;

      // Start new game - reset previous state
      headsBtn.disabled = false;
      tailsBtn.disabled = false;
      playBtn.disabled = false;
      headsBtn.classList.remove('selected');
      tailsBtn.classList.remove('selected');
      const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
      if (shareWrap) shareWrap.style.display = 'none';

      // Make selection
      selectedChoice = 'HEADS';
      headsBtn.classList.add('selected');
      coinResult.textContent = 'HEADS selected - Click PLAY to flip!';
      coinResult.style.color = '#ffaa00';

      // Change coin image immediately
      const coinImage = this.modal.bodyEl.querySelector('#coin-image');
      if (coinImage) {
        coinImage.src = '/heads.webp';
      }
    });

    tailsBtn.addEventListener('click', () => {
      if (isFlipping) return;

      // Start new game - reset previous state
      headsBtn.disabled = false;
      tailsBtn.disabled = false;
      playBtn.disabled = false;
      headsBtn.classList.remove('selected');
      tailsBtn.classList.remove('selected');
      const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
      if (shareWrap) shareWrap.style.display = 'none';

      // Make selection
      selectedChoice = 'TAILS';
      tailsBtn.classList.add('selected');
      coinResult.textContent = 'TAILS selected - Click PLAY to flip!';
      coinResult.style.color = '#ffaa00';

      // Change coin image immediately
      const coinImage = this.modal.bodyEl.querySelector('#coin-image');
      if (coinImage) {
        coinImage.src = '/tails.webp';
      }
    });

    let isFlipping = false;

    const flipCoin = (choice) => {
      if (isFlipping) return;
      const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
      if (shareWrap) shareWrap.style.display = 'none';
      isFlipping = true;
      headsBtn.disabled = true;
      tailsBtn.disabled = true;
      playBtn.disabled = true;

      coinDisplay.classList.add('flipping');
      coinResult.textContent = 'Flipping...';
      const spinSoundInterval = setInterval(() => SoundManager.playCoinSpinSound(0.35), 380);

      // Animate coin flipping between heads and tails
      const coinImage = this.modal.bodyEl.querySelector('#coin-image');

      // Start flip animation with opposite side of selection
      if (coinImage) {
        coinImage.src = selectedChoice === 'HEADS' ? '/tails.webp' : '/heads.webp';
      }

      // Then alternate between both sides
      let flipToggle = selectedChoice === 'HEADS'; // true = heads, false = tails
      const flipImageInterval = setInterval(() => {
        if (coinImage) {
          coinImage.src = flipToggle ? '/heads.webp' : '/tails.webp';
          flipToggle = !flipToggle;
        }
      }, 100);

      (async () => {
        try {
          const walletAddress = this.modal.walletAddress;
          if (!walletAddress) {
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            coinResult.textContent = 'Connect your wallet first.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          // Read bet amount from input (default 1 SOMI)
          let betStr = '1';
          if (betInput) betStr = (betInput.value || betStr).trim();
          let betWei;
          try {
            betWei = ethers.parseEther(betStr);
          } catch (err) {
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            coinResult.textContent = 'Invalid bet amount.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          if (betWei < ethers.parseEther('0.1')) {
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            coinResult.textContent = 'Minimum bet is 0.1 SOMI.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          if (coinflipMaxBetEth != null && coinflipMaxBetEth > 0) {
            const maxBetWei = ethers.parseEther(coinflipMaxBetEth.toString());
            if (betWei > maxBetWei) {
              clearInterval(spinSoundInterval);
              clearInterval(flipImageInterval);
              coinResult.textContent = `Max bet is ${coinflipMaxBetEth.toFixed(2)} SOMI.`;
              coinResult.style.color = '#ffcc00';
              isFlipping = false;
              headsBtn.disabled = false;
              tailsBtn.disabled = false;
              coinDisplay.classList.remove('flipping');
              return;
            }
          }

          // 1) Create game on backend (get server signature for createGame)
          let createData;
          try {
            createData = await COINFLIP_SERVICE.createGame(walletAddress, betWei.toString(), choice.toUpperCase());
          } catch (createErr) {
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            const msg = createErr?.body?.error || createErr?.message || 'Create game failed';
            coinResult.textContent = msg;
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          // 2) Call contract.createGame with value
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, signer);

          const tx = await contract.createGame(
            createData.preliminaryGameId,
            createData.gameSeedHash,
            createData.algoVersion,
            createData.gameConfig,
            BigInt(createData.deadline),
            createData.serverSignature,
            { value: betWei }
          );
          coinResult.textContent = 'Flipping...';
          const receipt = await tx.wait();
          if (!receipt || receipt.status !== 1) {
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            coinResult.textContent = 'Transaction failed.';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          // 3) Get onChainGameId
          let onChainGameId = await contract.getOnChainGameId(createData.preliminaryGameId);
          if (!onChainGameId || onChainGameId === 0n) {
            await new Promise(r => setTimeout(r, 2000));
            onChainGameId = await contract.getOnChainGameId(createData.preliminaryGameId);
          }

          // 4) Ask backend to resolve (deterministic result, server will sign cashOut or lost)
          const resolveData = await COINFLIP_SERVICE.resolveGame(createData.preliminaryGameId, walletAddress, onChainGameId.toString());

          // Update header XP/stats from server response so puan (XP) bar updates
          ProfileService.applyGameReward(resolveData);

          if (resolveData.won) {
            coinResult.textContent = 'Flipping...';
            const cashTx = await contract.cashOut(
              BigInt(onChainGameId),
              BigInt(resolveData.payoutAmount),
              resolveData.gameState,
              resolveData.gameSeed,
              BigInt(resolveData.deadline),
              resolveData.serverSignature
            );
            const cashRec = await cashTx.wait();
            if (cashRec && cashRec.status === 1) {
              clearInterval(spinSoundInterval);
              clearInterval(flipImageInterval);
              SoundManager.playPayoutCoinsSound(0.65);
              await new Promise((r) => setTimeout(r, 120));
              const result = JSON.parse(resolveData.gameState).result;
              coinResult.textContent = `YOU WIN! Result: ${result}`;
              coinResult.style.color = '#00ff00';
              const coinImage = this.modal.bodyEl.querySelector('#coin-image');
              if (coinImage) {
                const resultUpper = String(result).toUpperCase();
                coinImage.src = resultUpper === 'HEADS' ? '/heads.webp' : '/tails.webp';
                console.log('Win - Result:', result, 'Image:', coinImage.src);
              }
              // XP is now granted server-side in coinflip resolve (100 XP on win)
              NotificationManager.showXPPopup('COIN FLIP WIN', 100, '#ffaa00');
              const payoutWei = BigInt(resolveData.payoutAmount);
              const profitSomi = Number(ethers.formatEther(payoutWei - betWei));
              const betSomi = Number(ethers.formatEther(betWei));
              await this.refreshGameHouseBalanceWithDelta(profitSomi);
              const coinLbPeriod = this.modal.bodyEl.querySelector('.voidrun-lb-tab.active')?.dataset?.coinLbPeriod || 'all';
              loadCoinLeaderboard(coinLbPeriod);
              const addr = this.modal.walletAddress || '';
              const primaryDomain = addr ? (await domainService.getPrimaryDomain(addr).catch(() => '')) : '';
              const username = primaryDomain ? `${String(primaryDomain).trim()}.somi` : (addr ? `@${addr.slice(0, 6)}...${addr.slice(-4)}` : '@player');
              const totalWonSomi = Number(ethers.formatEther(payoutWei));
              this.lastCoinWinShareData = {
                gameName: 'Coin Flip',
                profitSomi,
                investedSomi: betSomi,
                totalWonSomi,
                positionText: JSON.parse(resolveData.gameState).result,
                username
              };
              const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
              if (shareWrap) shareWrap.style.display = 'block';
            } else {
              clearInterval(spinSoundInterval);
              clearInterval(flipImageInterval);
              coinResult.textContent = 'Payout transaction failed.';
              coinResult.style.color = '#ffcc00';
            }
          } else {
            // Loss — no on-chain TX needed, backend already recorded the result
            clearInterval(spinSoundInterval);
            clearInterval(flipImageInterval);
            await new Promise((r) => setTimeout(r, 120));
            const result = JSON.parse(resolveData.gameState).result;
            coinResult.textContent = `YOU LOSE! Result: ${result}`;
            coinResult.style.color = '#ff0000';
            const coinImage = this.modal.bodyEl.querySelector('#coin-image');
            if (coinImage) {
              const resultUpper = String(result).toUpperCase();
              coinImage.src = resultUpper === 'HEADS' ? '/heads.webp' : '/tails.webp';
              console.log('Loss - Result:', result, 'Image:', coinImage.src);
            }
            SoundManager.playDeathSound();
            // XP is now granted server-side in coinflip resolve (50 XP on loss)
            NotificationManager.showXPPopup('COIN FLIP', 50, '#ffaa00');
            const lossSomi = -Number(ethers.formatEther(betWei));
            await this.refreshGameHouseBalanceWithDelta(lossSomi);
            const coinLbPeriod = this.modal.bodyEl.querySelector('.voidrun-lb-tab.active')?.dataset?.coinLbPeriod || 'all';
            loadCoinLeaderboard(coinLbPeriod);
          }

          // gamesPlayed stat is now updated server-side in coinflip resolve endpoint

        } catch (e) {
          console.error('Coinflip error:', e);
          const isUserRejected = e?.code === 4001 || (e?.data && e.data.code === 4001);
          coinResult.textContent = isUserRejected ? 'User rejected' : (e?.message || 'Coin flip failed');
          coinResult.style.color = '#ffcc00';
        } finally {
          clearInterval(spinSoundInterval);
          clearInterval(flipImageInterval);
          isFlipping = false;
          coinDisplay.classList.remove('flipping');
          // Enable buttons so user can start new game
          headsBtn.disabled = false;
          tailsBtn.disabled = false;
          // Don't reset selection/result - let user see the result
        }
      })();
    };

    const shareWinBtn = this.modal.bodyEl.querySelector('#coin-share-win-btn');
    if (shareWinBtn) {
      shareWinBtn.addEventListener('click', () => {
        if (this.lastCoinWinShareData) getWinSharePopup().show(this.lastCoinWinShareData);
      });
    }

    playBtn.addEventListener('click', () => {
      if (!selectedChoice || isFlipping) return;
      flipCoin(selectedChoice);
    });

    backBtn.addEventListener('click', () => this.showGameSelection());
  }

  /**
   * Show Dice Roll game
   */
  showDiceGame() {
    this.modal.setContent(`
      <style>
        .dice-game-container {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 20px;
          padding: 20px;
        }
        .dice-display {
          width: 150px;
          height: 150px;
          background: rgba(255, 255, 255, 0.1);
          border: 3px solid #ffaa00;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 80px;
          box-shadow: 0 0 20px rgba(255, 170, 0, 0.4);
        }
        .dice-display.rolling {
          animation: diceRoll 0.8s ease-in-out;
        }
        @keyframes diceRoll {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(90deg); }
          50% { transform: rotate(180deg); }
          75% { transform: rotate(270deg); }
        }
        .dice-result {
          font-size: 24px;
          font-weight: bold;
          color: #ffaa00;
          font-family: 'Courier New', monospace;
        }
        .dice-prediction {
          display: flex;
          flex-direction: column;
          gap: 10px;
          align-items: center;
        }
        .dice-number-buttons {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 10px;
          width: 200px;
        }
        .dice-number-btn {
          padding: 12px;
          background: rgba(255, 170, 0, 0.2);
          border: 2px solid #ffaa00;
          color: #ffaa00;
          border-radius: 8px;
          font-family: 'Courier New', monospace;
          font-size: 18px;
          font-weight: bold;
          cursor: pointer;
          transition: all 0.2s;
        }
        .dice-number-btn:hover {
          background: rgba(255, 170, 0, 0.4);
        }
        .dice-number-btn.selected {
          background: rgba(255, 170, 0, 0.6);
          border-color: #ffcc00;
        }
        .dice-number-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .roll-btn {
          padding: 12px 24px;
          background: rgba(255, 170, 0, 0.3);
          border: 2px solid #ffaa00;
          color: #ffaa00;
          border-radius: 8px;
          font-family: 'Courier New', monospace;
          font-size: 14px;
          cursor: pointer;
          transition: all 0.2s;
          margin-top: 10px;
        }
        .roll-btn:hover:not(:disabled) {
          background: rgba(255, 170, 0, 0.5);
        }
        .roll-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .back-btn {
          position: absolute;
          top: 10px;
          left: 10px;
          padding: 8px 16px;
          background: rgba(255, 255, 255, 0.1);
          border: 1px solid rgba(255, 255, 255, 0.3);
          color: rgba(255, 255, 255, 0.8);
          border-radius: 6px;
          font-family: 'Courier New', monospace;
          font-size: 12px;
          cursor: pointer;
        }
      </style>
      <button class="back-btn" data-action="back-to-games">← BACK</button>
      <div class="dice-game-container">
        <div class="dice-display" id="dice-display">🎲</div>
        <div class="dice-result" id="dice-result">Select a number (1-6)</div>
        <div class="dice-prediction">
          <div class="dice-number-buttons" id="dice-buttons">
            ${[1, 2, 3, 4, 5, 6].map(num => 
              `<button class="dice-number-btn" data-number="${num}">${num}</button>`
            ).join('')}
          </div>
          <button class="roll-btn" id="roll-btn" disabled>ROLL DICE</button>
        </div>
      </div>
    `);

    // Add event listeners
    const diceDisplay = this.modal.bodyEl.querySelector('#dice-display');
    const diceResult = this.modal.bodyEl.querySelector('#dice-result');
    const rollBtn = this.modal.bodyEl.querySelector('#roll-btn');
    const numberButtons = this.modal.bodyEl.querySelectorAll('.dice-number-btn');
    const backBtn = this.modal.bodyEl.querySelector('[data-action="back-to-games"]');

    let selectedNumber = null;
    let isRolling = false;

    numberButtons.forEach(btn => {
      btn.addEventListener('click', () => {
        if (isRolling) return;
        selectedNumber = parseInt(btn.dataset.number);
        numberButtons.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        rollBtn.disabled = false;
      });
    });

    rollBtn.addEventListener('click', () => {
      if (isRolling || !selectedNumber) return;
      isRolling = true;
      rollBtn.disabled = true;
      numberButtons.forEach(btn => btn.disabled = true);

      diceDisplay.classList.add('rolling');
      diceResult.textContent = 'Rolling...';

      setTimeout(async () => {
        const result = Math.floor(Math.random() * 6) + 1;
        const won = result === selectedNumber;
        
        diceDisplay.textContent = '🎲';
        diceDisplay.classList.remove('rolling');
        
        if (won) {
          diceResult.textContent = `YOU WIN! Rolled: ${result}`;
          diceResult.style.color = '#00ff00';
          // Play success sound for winning
          SoundManager.playActionSuccessSound('game');
        } else {
          diceResult.textContent = `YOU LOSE! Rolled: ${result}, You chose: ${selectedNumber}`;
          diceResult.style.color = '#ff0000';
        }

        // Dice stats and quest activity handled by server for verified games only
        // (Dice is a frontend-only game — no on-chain tx, so no server-side reward)

        isRolling = false;
        rollBtn.disabled = false;
        numberButtons.forEach(btn => {
          btn.disabled = false;
          btn.classList.remove('selected');
        });
        selectedNumber = null;
      }, 800);
    });

    backBtn.addEventListener('click', () => this.showGameSelection());
  }

  /**
   * Show game selection screen
   */
  async showGameSelection() {
    const { generateGameHouseContent } = await import('../../ModalContent.js');
    const walletAddress = this.modal.walletAddress;
    this.modal.setContent(generateGameHouseContent(walletAddress));
    this.modal.setHeaderBack(false);
    this.modal.setTitle('GAME HOUSE');
    this.modal.setModalClass('modal--voidrun', false);
    this.initUI();

    // Load last games and activities when modal opens
    try {
      const listEl = this.modal.bodyEl.querySelector('#previous-games-list');
      if (!listEl) return;

      const [voidrunRes, coinflipRes] = await Promise.all([
        walletAddress ? VoidRunService.getGamesByPlayer(7) : { games: [] },
        walletAddress ? COINFLIP_SERVICE.getGamesByPlayer(7).catch(e => { console.warn('getGamesByPlayer coinflip failed', e); return { games: [] }; }) : { games: [] },
      ]);

      const voidrunGames = (voidrunRes && voidrunRes.games) || [];
      const coinflipGames = (coinflipRes && coinflipRes.games) || [];

      const gameRows = [];

      // VoidRun games
      voidrunGames.forEach((g) => {
        const dateVal = g.createdAt || g.created_at || '';
        const dateObj = new Date(dateVal);
        const payout = g.payoutAmount || null;
        const outcome = g.outcome || (g.isGameOver ? 'unknown' : null);
        const betWei = g.betAmount || null;
        let display = '—';
        let color = '#00ff88';
        if (outcome === 'won' && payout) {
          const v = Number(payout) ? (Number(payout) / 1e18) : 0;
          display = `+${v.toFixed(3)} SOMI`;
        } else if (outcome === 'lost') {
          if (betWei) {
            const bv = Number(betWei) ? (Number(betWei) / 1e18) : 0;
            display = `-${bv.toFixed(3)} SOMI`;
          } else {
            display = 'LOSE';
          }
          color = '#ff6b6b';
        } else if (outcome === 'timeout') {
          display = 'TIMEOUT';
          color = '#888888';
        } else if (payout) {
          const v = Number(payout) ? (Number(payout) / 1e18) : 0;
          display = `${v.toFixed(3)} SOMI`;
        } else if (!g.isGameOver) {
          display = 'IN PROGRESS';
          color = '#ffaa00';
        }
        gameRows.push({
          ts: dateObj.getTime() || 0,
          html: `
            <button type="button" class="prev-game-row" data-game="voidrun" data-prelim="${g.preliminaryGameId || ''}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.03);border-radius:8px;color:#fff;cursor:pointer;">
              <div style="text-align:left;">
                <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">Void Run</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.6);">${dateObj.toLocaleString()}</div>
              </div>
              <div style="text-align:right;min-width:110px;">
                <div style="font-weight:700;color:${color};">${display}</div>
              </div>
            </button>`
        });
      });

      // Coinflip games (already merged with results from backend)
      coinflipGames.forEach((g) => {
        const dateVal = g.createdAt || g.created_at || '';
        const dateObj = typeof dateVal === 'number' ? new Date(dateVal) : new Date(dateVal);
        const prelim = g.preliminaryGameId || '';
        let display = '—';
        let color = '#00ff88';
        try {
          const payoutWei = g.payoutAmount || null;
          const betWei = g.betAmount || null;
          if (g.outcome === 'won' && payoutWei && String(payoutWei) !== '0') {
            const vStr = ethers.formatUnits(String(payoutWei), 18);
            display = `+${(Number(vStr) || 0).toFixed(3)} SOMI`;
            color = '#00ff88';
          } else if (g.outcome === 'lost') {
            if (betWei && String(betWei) !== '0') {
              const bvStr = ethers.formatUnits(String(betWei), 18);
              display = `-${(Number(bvStr) || 0).toFixed(3)} SOMI`;
            } else {
              display = 'LOSE';
            }
            color = '#ff6b6b';
          } else if (!g.outcome && !g.result) {
            display = 'PENDING';
            color = '#ffaa00';
          }
        } catch (e) {
          display = g.outcome === 'won' ? 'WIN' : g.outcome === 'lost' ? 'LOSE' : '—';
          color = g.outcome === 'won' ? '#00ff88' : '#ff6b6b';
        }
        gameRows.push({
          ts: dateObj.getTime() || 0,
          html: `
            <button type="button" class="prev-game-row" data-game="coinflip" data-prelim="${prelim}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.03);border-radius:8px;color:#fff;cursor:pointer;">
              <div style="text-align:left;">
                <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">Heads/Tails</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.6);">${dateObj.toLocaleString()}</div>
              </div>
              <div style="text-align:right;min-width:110px;">
                <div style="font-weight:700;color:${color};">${display}</div>
              </div>
            </button>`
        });
      });

      // Sort by timestamp desc and limit to 7 entries total
      gameRows.sort((a, b) => b.ts - a.ts);
      const limited = gameRows.slice(0, 7).map(r => r.html).join('');
      listEl.innerHTML = limited || '<div style="color:rgba(255,255,255,0.6);font-size:13px;">No games yet. Play to see history.</div>';

      // Attach click handlers for the new list items
      Array.from(listEl.querySelectorAll('.prev-game-row')).forEach(btn => {
        btn.addEventListener('click', async () => {
          const gameType = btn.dataset.game;
          const prelim = btn.dataset.prelim;
          if (gameType === 'voidrun' && prelim) {
            try {
              // ensure voidrunHandler exists
              if (!this.voidrunHandler) {
                this.voidrunHandler = new VoidRunHandler(this.modal, this);
              }
              const res = await VoidRunService.getGameById(prelim);
              if (res && res.game) {
                const game = res.game;
                if (game.isGameOver) {
                  this.voidrunHandler.showLastGameResult(game, { allowNew: false });
                } else {
                  // Game still in progress — open VoidRun normally (will resume via getLastGame)
                  this.openVoidRun();
                }
              } else {
                this.modal.showMessage('Game details not available', 'warning');
              }
            } catch (err) {
              console.error('Failed to load voidrun game by id', err);
              this.modal.showMessage('Failed to load game details', 'error');
            }
            return;
          }
          if (gameType === 'coinflip') {
            // Show a full game view by fetching authoritative game row (like VoidRun)
            try {
              const res = await COINFLIP_SERVICE.getGameById(prelim);
              const gameObj = res && res.game ? res.game : null;
              // Open coinflip UI
              this.showCoinFlipGame();
              const betInput = this.modal.bodyEl.querySelector('#coin-bet-amount');
              const resultEl = this.modal.bodyEl.querySelector('#coin-result');
              const txEl = this.modal.bodyEl.querySelector('#coin-tx');
              if (gameObj) {
                // Populate UI with stored game details
                if (betInput && gameObj.betAmount) {
                  try {
                    const betDisplay = ethers.formatUnits(String(gameObj.betAmount), 18);
                    betInput.value = Number(betDisplay).toString();
                  } catch (e) {
                    // fallback leave input as-is
                  }
                }
                if (resultEl) {
                  const resText = (gameObj.result || gameObj.outcome || '—').toString().toLowerCase();
                  const payout = gameObj.payoutAmount ?? null;
                  const payoutDisplay = payout ? ethers.formatUnits(String(payout), 18) : '—';
                  if (resText === 'timeout') {
                    resultEl.textContent = `Result: TIMEOUT · Payout: —`;
                    resultEl.style.color = '#888888';
                    resultEl.style.opacity = '0.9';
                  } else {
                    resultEl.textContent = `Result: ${resText.toUpperCase()} · Payout: ${payoutDisplay === '—' ? '—' : Number(payoutDisplay).toFixed(6)}`;
                    resultEl.style.color = payout && String(payout) !== '0' ? '#00ff00' : '#ff6b6b';
                    resultEl.style.opacity = '1';
                  }
                }
                // Show createdAt
                if (txEl && gameObj.createdAt) {
                  try {
                    const dateStr = new Date(Number(gameObj.createdAt)).toLocaleString();
                    txEl.innerHTML = `Game created: ${dateStr}`;
                  } catch (e) {}
                }
                // If this was a win, show share button
                const payoutWei = gameObj.payoutAmount ?? null;
                if (payoutWei && BigInt(payoutWei) > 0n) {
                  const betWei = gameObj.betAmount ?? 0n;
                  const addr = this.modal.walletAddress || '';
                  const primaryDomain = addr ? (await domainService.getPrimaryDomain(addr).catch(() => '')) : '';
                  const username = primaryDomain ? `${String(primaryDomain).trim()}.somi` : (addr ? `@${addr.slice(0, 6)}...${addr.slice(-4)}` : '@player');
                  const totalWonSomi = Number(ethers.formatEther(String(payoutWei)));
                  const investedSomi = Number(ethers.formatEther(String(betWei)));
                  const profitSomi = totalWonSomi - investedSomi;
                  this.lastCoinWinShareData = {
                    gameName: 'Coin Flip',
                    profitSomi,
                    investedSomi,
                    totalWonSomi,
                    positionText: (gameObj.result || gameObj.outcome || '').toString(),
                    username
                  };
                  const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
                  if (shareWrap) shareWrap.style.display = 'block';
                }
              } else {
                // Fallback: use activity metadata if present on button (show win/lose)
                if (resultEl) {
                  const outcome = (btn.dataset.outcome || '').toString().toLowerCase();
                  const fallbackResult = (btn.dataset.result || '').toString() || '—';
                  if (outcome === 'win' || outcome === 'won') {
                    resultEl.textContent = 'YOU WIN!';
                    resultEl.style.color = '#00ff00';
                  } else if (outcome === 'lose' || outcome === 'lost') {
                    resultEl.textContent = 'YOU LOSE';
                    resultEl.style.color = '#ff0000';
                  } else {
                    resultEl.textContent = `Result: ${fallbackResult} · Payout: —`;
                  }
                }
              }
            } catch (err) {
              // If game fetch fails, fallback to previous behavior (try to match results)
              try {
                const r = await COINFLIP_SERVICE.getResultsByAddress(50);
                const match = (r.results || []).find(x => x.preliminary_game_id === prelim || x.preliminaryGameId === prelim);
                if (match) {
                  this.showCoinFlipGame();
                  const resultEl2 = this.modal.bodyEl.querySelector('#coin-result');
                  const matchPayoutWei = match.payout_amount ?? match.payoutAmount ?? null;
                  if (resultEl2) {
                    try {
                      const payoutDisplay = matchPayoutWei ? ethers.formatUnits(String(matchPayoutWei), 18) : '—';
                      resultEl2.textContent = `Result: ${match.result || '—'} · Payout: ${payoutDisplay === '—' ? '—' : Number(payoutDisplay).toFixed(6)}`;
                    } catch (e) {
                      resultEl2.textContent = `Result: ${match.result || '—'} · Payout: —`;
                    }
                  }
                  // If this was a win, show share button
                  if (matchPayoutWei && BigInt(matchPayoutWei) > 0n) {
                    const betWei = match.bet_amount ?? match.betAmount ?? 0n;
                    const addr = this.modal.walletAddress || '';
                    const primaryDomain = addr ? (await domainService.getPrimaryDomain(addr).catch(() => '')) : '';
                    const username = primaryDomain ? `${String(primaryDomain).trim()}.somi` : (addr ? `@${addr.slice(0, 6)}...${addr.slice(-4)}` : '@player');
                    const totalWonSomi = Number(ethers.formatEther(String(matchPayoutWei)));
                    const investedSomi = Number(ethers.formatEther(String(betWei || '0')));
                    const profitSomi = totalWonSomi - investedSomi;
                    this.lastCoinWinShareData = {
                      gameName: 'Coin Flip',
                      profitSomi,
                      investedSomi,
                      totalWonSomi,
                      positionText: (match.result || '').toString(),
                      username
                    };
                    const shareWrap = this.modal.bodyEl.querySelector('#coin-win-share-wrap');
                    if (shareWrap) shareWrap.style.display = 'block';
                  }
                }
              } catch (e2) {
                // ignore
              }
            }
            return;
          }
          this.modal.showMessage('Opening selected game...', 'info');
        });
      });
    } catch (e) {
      console.warn('Failed to load previous games:', e);
    }
  }

  /**
   * Cleanup
   */
  cleanup() {
    this.currentGame = null;
  }
}
