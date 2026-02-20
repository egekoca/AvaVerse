/**
 * VoidRun (DeathFun) game handler
 * Bet panel -> createGame tx -> board -> selectTile loop -> cashOut or markGameAsLost
 */
import { ethers } from 'ethers';
import { VOIDRUN_CONFIG, DEATH_FUN_ABI } from '../../../config/voidrun.config.js';
import * as VoidRunService from '../../../services/VoidRunService.js';

export class VoidRunHandler {
  constructor(modal, gameHandler) {
    this.modal = modal;
    this.gameHandler = gameHandler;
    this.rowConfigs = [];
    this.potLimits = null;
    this.lastBetAmount = null;
  }

  async showBetPanel() {
    const walletAddress = this.modal.walletAddress;
    const contractAddress = VOIDRUN_CONFIG.CONTRACT_ADDRESS;
    const hasContract = contractAddress && /^0x[a-fA-F0-9]{40}$/.test(contractAddress);

    try {
      if (!this.potLimits) this.potLimits = await VoidRunService.getPotLimits();
    } catch (e) {
      this.potLimits = null;
    }
    try {
      if (this.rowConfigs.length === 0) {
        const shuffleRes = await VoidRunService.shuffle(25);
        this.rowConfigs = JSON.parse(shuffleRes.gameConfig).rows;
      }
    } catch (e) {
      this.rowConfigs = [{ tiles: 3, multiplier: 1.13 }, { tiles: 4, multiplier: 1.42 }];
    }

    const potEth = this.potLimits ? parseFloat(this.potLimits.potSizeEth || '0').toFixed(4) : '0';
    const maxBetEth = this.potLimits ? parseFloat(this.potLimits.maxBetEth || '0').toFixed(4) : '0';
    const maxPayoutEth = this.potLimits ? parseFloat(this.potLimits.maxPayoutEth || '0').toFixed(4) : '0';

    this.modal.setContent(`
      <style>
        .voidrun-bet-layout { display: flex; gap: 24px; padding: 20px 24px; flex-wrap: wrap; align-items: flex-start; }
        .voidrun-panel { flex: 1; min-width: 280px; max-width: 420px; }
        .voidrun-back { margin-bottom: 16px; }
        .voidrun-back button { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px; background: transparent; border: 1px solid rgba(255,255,255,0.2); color: rgba(255,255,255,0.8); border-radius: 6px; cursor: pointer; font-size: 12px; font-family: inherit; transition: all 0.2s; }
        .voidrun-back button:hover { border-color: rgba(255,255,255,0.4); color: #fff; background: rgba(255,255,255,0.05); }
        .voidrun-header { margin-bottom: 20px; }
        .voidrun-header h3 { color: #fff; font-size: 18px; font-weight: 600; margin: 0 0 6px 0; letter-spacing: 0.02em; }
        .voidrun-header p { color: rgba(255,255,255,0.6); font-size: 13px; line-height: 1.4; margin: 0; }
        .voidrun-stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1px; background: rgba(255,255,255,0.06); border-radius: 10px; overflow: hidden; margin-bottom: 20px; }
        .voidrun-stat { padding: 14px 10px; background: rgba(20,22,26,0.8); text-align: center; }
        .voidrun-stat-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(255,255,255,0.5); margin-bottom: 4px; }
        .voidrun-stat-value { font-size: 14px; font-weight: 600; color: #ffaa00; }
        .voidrun-bet-section { margin-bottom: 20px; }
        .voidrun-bet-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: rgba(255,255,255,0.5); margin-bottom: 8px; display: block; }
        .voidrun-bet-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .voidrun-bet-row input { width: 100px; padding: 10px 12px; background: rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #fff; font-size: 14px; transition: border-color 0.2s; }
        .voidrun-bet-row input:focus { outline: none; border-color: rgba(255,170,0,0.5); }
        .voidrun-bet-btn { padding: 8px 14px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); color: rgba(255,255,255,0.9); border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; transition: all 0.2s; }
        .voidrun-bet-btn:hover { background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.25); }
        .voidrun-bet-btn.active { background: rgba(255,170,0,0.2); border-color: #ffaa00; color: #ffaa00; }
        .voidrun-actions { display: flex; gap: 12px; flex-direction: column; }
        .voidrun-actions .voidrun-btn-launch { width: 100%; padding: 14px 20px; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer; border: none; background: linear-gradient(135deg, #ffaa00 0%, #e69500 100%); color: #000; transition: transform 0.15s, box-shadow 0.2s; }
        .voidrun-actions .voidrun-btn-launch:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(255,170,0,0.35); }
        .voidrun-actions .voidrun-btn-launch:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
        .voidrun-err { color: #f87171; font-size: 12px; margin-top: 8px; }
        .voidrun-leaderboard { width: 340px; min-width: 300px; background: linear-gradient(165deg, rgba(18,22,28,0.95) 0%, rgba(12,14,18,0.98) 100%); border: 1px solid rgba(255,170,0,0.35); border-radius: 14px; padding: 20px 20px; box-shadow: 0 8px 32px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.04); }
        .voidrun-leaderboard h4 { color: #ffaa00; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.12em; margin: 0 0 6px 0; padding-bottom: 10px; border-bottom: 1px solid rgba(255,170,0,0.2); }
        .voidrun-leaderboard-sub { color: rgba(255,255,255,0.4); font-size: 11px; margin: 0 0 14px 0; }
        .voidrun-lb-tabs { display: flex; gap: 8px; margin-bottom: 16px; }
        .voidrun-lb-tab { padding: 8px 16px; font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: rgba(255,255,255,0.55); cursor: pointer; transition: all 0.2s; }
        .voidrun-lb-tab:hover { color: rgba(255,255,255,0.9); border-color: rgba(255,255,255,0.3); background: rgba(255,255,255,0.08); }
        .voidrun-lb-tab.active { background: rgba(0,255,100,0.15); border-color: rgba(0,255,100,0.5); color: #00ff64; box-shadow: 0 0 12px rgba(0,255,100,0.2); }
        #voidrun-leaderboard-list { max-height: 380px; overflow-y: auto; border-radius: 10px; background: rgba(0,0,0,0.25); padding: 6px 4px; }
        #voidrun-leaderboard-list::-webkit-scrollbar { width: 6px; }
        #voidrun-leaderboard-list::-webkit-scrollbar-track { background: rgba(255,255,255,0.04); border-radius: 3px; }
        #voidrun-leaderboard-list::-webkit-scrollbar-thumb { background: rgba(255,170,0,0.3); border-radius: 3px; }
        .voidrun-lb-row { display: flex; justify-content: space-between; align-items: center; padding: 10px 12px; border-radius: 8px; font-size: 13px; transition: background 0.15s; }
        .voidrun-lb-row:hover { background: rgba(255,255,255,0.05); }
        .voidrun-lb-row:not(:last-child) { margin-bottom: 2px; }
        .voidrun-lb-rank { color: rgba(255,255,255,0.45); font-weight: 600; margin-right: 12px; min-width: 28px; font-variant-numeric: tabular-nums; }
        .voidrun-lb-addr { color: rgba(255,255,255,0.92); flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: ui-monospace, monospace; font-size: 12px; }
        .voidrun-lb-amount { color: #00ff64; font-weight: 700; white-space: nowrap; margin-left: 10px; font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
      </style>
      <div class="voidrun-bet-layout">
        <div class="voidrun-panel">
          <div class="voidrun-back"><button type="button" data-action="voidrun-back">← Back</button></div>
          <div class="voidrun-header">
            <h3>Void Run</h3>
            <p>Step through tiles. Multiplier grows — cash out or hit the void.</p>
          </div>
          <div class="voidrun-stats">
            <div class="voidrun-stat"><span class="voidrun-stat-label">Pot</span><div class="voidrun-stat-value">${potEth} SOMI</div></div>
            <div class="voidrun-stat"><span class="voidrun-stat-label">Max bet</span><div class="voidrun-stat-value">${maxBetEth} SOMI</div></div>
            <div class="voidrun-stat"><span class="voidrun-stat-label">Max payout</span><div class="voidrun-stat-value">${maxPayoutEth} SOMI</div></div>
          </div>
          <div class="voidrun-bet-section">
            <label class="voidrun-bet-label" for="voidrun-bet-amount">Bet (SOMI)</label>
            <div class="voidrun-bet-row">
              <input type="text" id="voidrun-bet-amount" value="${this.lastBetAmount != null ? String(this.lastBetAmount) : '0.001'}" placeholder="0.001" />
              ${['0.001', '0.01', '0.1'].map(amt => `<button type="button" class="voidrun-bet-btn" data-bet="${amt}">${amt}</button>`).join('')}
            </div>
          </div>
          <div class="voidrun-actions">
            <button type="button" class="voidrun-btn voidrun-btn-launch" id="voidrun-launch" data-action="voidrun-launch" ${!walletAddress || !hasContract ? 'disabled' : ''}>Launch Void Run</button>
          </div>
          ${!hasContract ? '<p class="voidrun-err">VoidRun contract not configured.</p>' : ''}
          <div id="voidrun-message" class="voidrun-err" style="display: none;"></div>
        </div>
        <div class="voidrun-leaderboard">
          <h4>Leaderboard</h4>
          <p class="voidrun-leaderboard-sub">Net profit (wins − losses)</p>
          <div class="voidrun-lb-tabs">
            <button type="button" class="voidrun-lb-tab" data-lb-period="daily">Daily</button>
            <button type="button" class="voidrun-lb-tab active" data-lb-period="all">All time</button>
          </div>
          <div id="voidrun-leaderboard-list">Loading…</div>
        </div>
      </div>
    `);

    this.lastBetAmount = null;
    const betInput = this.modal.bodyEl.querySelector('#voidrun-bet-amount');
    const launchBtn = this.modal.bodyEl.querySelector('#voidrun-launch');
    const messageEl = this.modal.bodyEl.querySelector('#voidrun-message');
    const leaderboardListEl = this.modal.bodyEl.querySelector('#voidrun-leaderboard-list');
    const formatAddr = (addr) => {
      if (!addr || addr.length < 12) return addr || '—';
      return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
    };
    const formatSomi = (ethStr) => {
      const n = parseFloat(ethStr);
      if (n >= 1000) return n.toFixed(0);
      if (n >= 1) return n.toFixed(2);
      if (n >= 0.01) return n.toFixed(4);
      return n.toFixed(6);
    };
    const loadLeaderboard = async (period) => {
      if (!leaderboardListEl) return;
      leaderboardListEl.innerHTML = 'Loading…';
      try {
        const { entries } = await VoidRunService.getLeaderboard({ byPlayer: true, limit: 20, period: period === 'daily' ? 'daily' : 'all' });
        if (!entries || entries.length === 0) {
          leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">No profitable players yet</span></div>';
          return;
        }
        leaderboardListEl.innerHTML = entries.map((e) => `
          <div class="voidrun-lb-row">
            <span class="voidrun-lb-rank">#${e.rank}</span>
            <span class="voidrun-lb-addr" title="${e.playerAddress}">${formatAddr(e.playerAddress)}</span>
            <span class="voidrun-lb-amount">+${formatSomi(e.totalPayoutAmountEth)} SOMI</span>
          </div>
        `).join('');
      } catch (e) {
        leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">Failed to load</span></div>';
      }
    };
    loadLeaderboard('all');
    this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const period = tab.dataset.lbPeriod;
        this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        loadLeaderboard(period);
      });
    });

    const setMessage = (text) => {
      if (!messageEl) return;
      messageEl.textContent = text || '';
      messageEl.style.display = text ? 'block' : 'none';
    };

    this.modal.bodyEl.querySelectorAll('[data-bet]').forEach(btn => {
      btn.addEventListener('click', () => {
        betInput.value = btn.dataset.bet;
        this.modal.bodyEl.querySelectorAll('.voidrun-bet-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    this.modal.bodyEl.querySelector('[data-action="voidrun-back"]').addEventListener('click', () => this.backToGameHouse());

    launchBtn.addEventListener('click', async () => {
      const walletAddress = this.modal.walletAddress;
      if (!walletAddress) {
        setMessage('Connect your wallet first.');
        return;
      }
      this.revealedRows = new Map();
      this.isGameOverLost = false;
      this.isGameOverWon = false;
      this.selectedTile = null;
      this.cashingOut = false;
      const betStr = (betInput?.value || '0.001').trim();
      let betWei;
      try {
        betWei = ethers.parseEther(betStr);
      } catch (e) {
        setMessage('Invalid bet amount.');
        return;
      }
      if (betWei < ethers.parseEther('0.0001')) {
        setMessage('Minimum bet is 0.0001 SOMI.');
        return;
      }

      launchBtn.disabled = true;
      setMessage('Creating game...');

      try {
        const rowConfigsForApi = this.rowConfigs.map(r => ({ tiles: r.tiles }));
        const gameData = await VoidRunService.createGame(walletAddress, betWei.toString(), rowConfigsForApi);

        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, DEATH_FUN_ABI, signer);

        const tx = await contract.createGame(
          gameData.preliminaryGameId,
          gameData.gameSeedHash,
          gameData.algoVersion,
          gameData.gameConfig,
          BigInt(gameData.deadline),
          gameData.serverSignature,
          { value: betWei }
        );

        setMessage('Confirming transaction...');
        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
          setMessage('Transaction failed.');
          launchBtn.disabled = false;
          return;
        }

        let onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
        if (onChainGameId === undefined || onChainGameId === 0n) {
          await new Promise(r => setTimeout(r, 2000));
          onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
        }

        const onChainIdStr = typeof onChainGameId === 'bigint' ? onChainGameId.toString() : String(onChainGameId);
        this.showBoard({
          ...gameData,
          onChainGameId: onChainIdStr,
          betAmount: betStr,
          _playerAddress: walletAddress,
        }, { currentRow: 0, selectedTiles: [] });
      } catch (e) {
        console.error('VoidRun launch error:', e);
        const data = e?.data || e?.error?.data || e?.info?.error?.data;
        const isInvalidSignature = typeof data === 'string' && (data.startsWith('0xfce698f7') || data.includes('fce698f7'));
        if (isInvalidSignature) {
          setMessage('Invalid server signature. Add the backend signer as admin on the contract (see backend console for signer address).');
        } else {
          const apiError = e?.body?.error || e?.message;
          setMessage(apiError || 'Launch failed.');
        }
        launchBtn.disabled = false;
      }
    });
  }

  showBoard(gameData, gameState) {
    this.voidrunGameData = gameData;
    this.voidrunGameState = gameState;
    const walletAddress = gameData._playerAddress || this.modal.walletAddress;
    const gameConfig = typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig;
    const rows = gameConfig.rows || [];
    const currentRowIndex = gameState.currentRow;
    const cashOutMultiplier = currentRowIndex === 0 ? 1.0 : (rows[currentRowIndex - 1]?.multiplier ?? 1);
    const betAmount = parseFloat(gameData.betAmount || '0.001');
    const payoutAmount = betAmount * cashOutMultiplier;
    const isFirstStep = currentRowIndex === 0;
    const revealedRows = this.revealedRows instanceof Map ? this.revealedRows : new Map();
    const isGameOverLost = !!this.isGameOverLost;
    const selectedTile = this.selectedTile;

    // Render rows bottom-to-top: row 0 at bottom, progression goes upward
    const rowsReversed = [...rows].map((row, i) => ({ row, rowIdx: i })).reverse();
    const rowsHtml = rowsReversed.map(({ row, rowIdx }) => {
      const isCurrent = rowIdx === currentRowIndex;
      const isPast = rowIdx < currentRowIndex;
      const isFuture = rowIdx > currentRowIndex;
      const rev = revealedRows.get(rowIdx);
      return `
        <div class="voidrun-board-row ${isCurrent ? 'current' : ''} ${isPast ? 'past' : ''} ${isFuture ? 'future' : ''}" data-row="${rowIdx}">
          <div class="voidrun-row-mult">${(row.multiplier || 0).toFixed(2)}x</div>
          <div class="voidrun-row-tiles">
            ${Array.from({ length: row.tiles }).map((_, tileIdx) => {
              const isSelected = rev?.selected === tileIdx;
              const isDeath = rev?.death === tileIdx;
              const revealed = isSelected || isDeath;
              let cls = 'voidrun-tile';
              if (isSelected && !isGameOverLost) cls += ' safe';
              else if (isDeath) cls += ' death';
              else if (isCurrent && !isGameOverLost) cls += ' clickable';
              else if (isPast) cls += ' past';
              else cls += ' future';
              const disabled = !isCurrent || isGameOverLost || selectedTile !== null;
              return `<button type="button" class="${cls}" data-row="${rowIdx}" data-tile="${tileIdx}" ${disabled ? 'disabled' : ''}>${revealed ? (isDeath ? '✕' : '✓') : ''}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    const isGameOverWon = !!this.isGameOverWon;

    this.modal.setContent(`
      <style>
        .voidrun-board { padding: 12px; text-align: center; display: flex; flex-direction: column; align-items: center; }
        #voidrun-board-rows { display: flex; flex-direction: column; gap: 2px; max-height: 50vh; overflow-y: auto; padding: 4px 0; align-items: center; width: 100%; }
        .voidrun-board-back { margin-bottom: 10px; display: flex; justify-content: flex-start; width: 100%; }
        .voidrun-board-back button { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; background: transparent; border: 1px solid rgba(255,255,255,0.25); color: rgba(255,255,255,0.85); border-radius: 4px; cursor: pointer; font-size: 11px; font-family: inherit; transition: border-color 0.2s, color 0.2s; }
        .voidrun-board-back button:hover { border-color: rgba(255,255,255,0.5); color: #fff; }
        .voidrun-board-row { display: flex; align-items: center; justify-content: center; gap: 14px; width: 100%; padding: 10px 14px; margin-bottom: 6px; border-radius: 10px; border: 2px solid rgba(255,255,255,0.2); background: rgba(40,45,50,0.6); transition: background 0.2s, border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
        .voidrun-board-row.current { background: rgba(0,255,100,0.22); border-color: #00ff64; box-shadow: 0 0 20px rgba(0,255,100,0.35), inset 0 0 30px rgba(0,255,100,0.08); }
        .voidrun-board-row.past { background: rgba(60,70,75,0.5); border-color: rgba(255,255,255,0.25); }
        .voidrun-board-row.future { opacity: 0.6; border-color: rgba(255,255,255,0.15); background: rgba(30,35,40,0.5); }
        .voidrun-row-mult { width: 60px; text-align: right; font-weight: bold; font-size: 15px; }
        .voidrun-board-row.current .voidrun-row-mult { color: #00ff64; text-shadow: 0 0 8px rgba(0,255,100,0.6); }
        .voidrun-board-row.past .voidrun-row-mult { color: rgba(255,255,255,0.85); }
        .voidrun-board-row.future .voidrun-row-mult { color: rgba(255,255,255,0.5); }
        .voidrun-row-tiles { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
        .voidrun-tile { width: 42px; height: 42px; border-radius: 8px; border: 2px solid rgba(255,255,255,0.4); background: rgba(50,55,60,0.9); color: #fff; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.15s; box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); }
        .voidrun-tile.clickable { border-color: #00ff64; background: rgba(0,255,100,0.2); box-shadow: 0 0 12px rgba(0,255,100,0.4), inset 0 0 0 1px rgba(0,255,100,0.3); }
        .voidrun-tile.clickable:hover { background: rgba(0,255,100,0.4); border-color: #00ff64; box-shadow: 0 0 18px rgba(0,255,100,0.5); transform: scale(1.06); }
        .voidrun-tile.safe { background: rgba(0,255,100,0.5); border-color: #00ff64; box-shadow: 0 0 10px rgba(0,255,100,0.4); }
        .voidrun-tile.death { background: rgba(255,80,80,0.6); border-color: #ff5050; box-shadow: 0 0 10px rgba(255,80,80,0.4); }
        .voidrun-tile.past { opacity: 0.95; border-color: rgba(255,255,255,0.45); background: rgba(70,75,80,0.7); }
        .voidrun-tile.future { opacity: 0.55; border-color: rgba(255,255,255,0.25); background: rgba(40,45,50,0.6); }
        .voidrun-tile:disabled { cursor: not-allowed; }
        .voidrun-cashout-section { margin-top: 16px; padding: 16px 20px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; text-align: center; width: 100%; max-width: 340px; box-sizing: border-box; }
        .voidrun-payout-display { font-size: 20px; font-weight: bold; color: #00ff64; margin-bottom: 12px; }
        .voidrun-payout-display span { margin: 0 6px; }
        .voidrun-cashout { width: 100%; padding: 14px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; transition: background 0.2s, opacity 0.2s; }
        .voidrun-cashout:hover:not(:disabled):not(.voidrun-cashout--disabled) { background: #33ff88; }
        .voidrun-cashout:disabled, .voidrun-cashout.voidrun-cashout--disabled { background: rgba(120,120,120,0.5); color: rgba(255,255,255,0.7); cursor: not-allowed; }
        .voidrun-shuffle-row { margin-top: 12px; text-align: center; }
        .voidrun-shuffle-row button { padding: 8px 16px; background: transparent; border: 1px solid rgba(255,255,255,0.3); color: rgba(255,255,255,0.85); border-radius: 8px; font-size: 12px; cursor: pointer; transition: all 0.2s; }
        .voidrun-shuffle-row button:hover:not(:disabled) { background: rgba(255,255,255,0.08); border-color: rgba(255,255,255,0.5); }
        .voidrun-shuffle-row button:disabled { opacity: 0.6; cursor: not-allowed; }
        .voidrun-result { text-align: center; padding: 24px; }
        .voidrun-result h3 { color: #00ff64; margin-bottom: 12px; }
        .voidrun-result.lost h3 { color: #ff6b6b; }
        .voidrun-result button { margin-top: 12px; padding: 10px 20px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
        .voidrun-result-note { font-size: 11px; color: rgba(255,255,255,0.65); margin-top: 8px; max-width: 280px; margin-left: auto; margin-right: auto; }
        .voidrun-msg { color: #ff6b6b; font-size: 12px; margin-top: 8px; text-align: center; }
      </style>
      <div class="voidrun-board">
        <div class="voidrun-board-back"><button type="button" data-action="voidrun-back">← Back</button></div>
        ${isGameOverWon ? `
          <div class="voidrun-result">
            <h3>VoidRun Victory!</h3>
            <p>You cashed out at <strong>${cashOutMultiplier.toFixed(2)}x</strong></p>
            <p class="voidrun-result-note">Winnings have been sent to your wallet.</p>
            <button type="button" data-action="voidrun-new">New VoidRun</button>
          </div>
        ` : isGameOverLost ? `
          <div class="voidrun-result lost">
            <h3>Void Collapse</h3>
            <p>You hit the void tile.</p>
            <p class="voidrun-result-note">Click below to finalize this game (no extra bet), then enter a new bet to play again.</p>
            <button type="button" data-action="voidrun-new-after-lose" id="voidrun-new-after-lose-btn">New VoidRun</button>
          </div>
        ` : `
          <div id="voidrun-board-rows">${rowsHtml}</div>
          <div id="voidrun-board-msg" class="voidrun-msg" style="display: none;"></div>
          <div class="voidrun-cashout-section">
            <div class="voidrun-payout-display">${cashOutMultiplier.toFixed(2)}x <span>·</span> ${payoutAmount.toFixed(4)} SOMI</div>
            <button type="button" class="voidrun-cashout ${isFirstStep ? 'voidrun-cashout--disabled' : ''}" id="voidrun-cashout-btn" ${this.cashingOut || isFirstStep ? 'disabled' : ''}>CASH OUT</button>
            ${isFirstStep ? `<div class="voidrun-shuffle-row"><button type="button" id="voidrun-board-shuffle-btn">Shuffle path</button></div>` : ''}
          </div>
        `}
      </div>
    `);

    // Scroll so current row is visible without jumping to top (set scrollTop directly on container)
    const rowsContainer = this.modal.bodyEl.querySelector('#voidrun-board-rows');
    const currentRowEl = this.modal.bodyEl.querySelector('.voidrun-board-row.current');
    if (rowsContainer) {
      requestAnimationFrame(() => {
        if (currentRowEl) {
          const rowTop = currentRowEl.offsetTop;
          const rowHeight = currentRowEl.offsetHeight;
          const containerHeight = rowsContainer.clientHeight;
          const maxScroll = rowsContainer.scrollHeight - containerHeight;
          const targetScroll = Math.max(0, Math.min(maxScroll, rowTop - Math.floor(containerHeight / 2) + Math.floor(rowHeight / 2)));
          rowsContainer.scrollTop = targetScroll;
        } else {
          rowsContainer.scrollTop = rowsContainer.scrollHeight;
        }
      });
    }

    this.modal.bodyEl.querySelector('[data-action="voidrun-back"]')?.addEventListener('click', () => this.backToGameHouse());
    this.modal.bodyEl.querySelector('[data-action="voidrun-new"]')?.addEventListener('click', () => {
      this.isGameOverWon = false;
      this.revealedRows = new Map();
      this.showBetPanel();
    });

    const newAfterLoseBtn = this.modal.bodyEl.querySelector('#voidrun-new-after-lose-btn');
    if (newAfterLoseBtn) {
      newAfterLoseBtn.addEventListener('click', async () => {
        newAfterLoseBtn.disabled = true;
        newAfterLoseBtn.textContent = 'Finalizing…';
        try {
          const loseData = await VoidRunService.lose(
            gameData.onChainGameId,
            JSON.stringify({ currentRow: gameState.currentRow, selectedTiles: gameState.selectedTiles }),
            gameData.preliminaryGameId,
            walletAddress
          );
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, DEATH_FUN_ABI, signer);
          await contract.markGameAsLost(
            BigInt(gameData.onChainGameId),
            JSON.stringify({ currentRow: gameState.currentRow, selectedTiles: gameState.selectedTiles }),
            loseData.gameSeed,
            BigInt(loseData.deadline),
            loseData.serverSignature
          );
        } catch (e) {
          console.error('markGameAsLost error:', e);
          newAfterLoseBtn.disabled = false;
          newAfterLoseBtn.textContent = 'New VoidRun';
          return;
        }
        this.isGameOverLost = false;
        this.revealedRows = new Map();
        this.showBetPanel();
      });
    }

    const boardShuffleBtn = this.modal.bodyEl.querySelector('#voidrun-board-shuffle-btn');
    if (boardShuffleBtn && isFirstStep) {
      boardShuffleBtn.addEventListener('click', async () => {
        boardShuffleBtn.disabled = true;
        boardShuffleBtn.textContent = '…';
        try {
          const res = await VoidRunService.reshuffle(gameData.preliminaryGameId, walletAddress);
          this.voidrunGameData = { ...gameData, gameConfig: res.gameConfig };
          this.voidrunGameState = { currentRow: 0, selectedTiles: [] };
          this.revealedRows = new Map();
          this.showBoard(this.voidrunGameData, this.voidrunGameState);
        } catch (e) {
          console.error('Shuffle path error:', e);
          const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
          if (msgEl) {
            msgEl.textContent = e?.body?.error || e?.message || 'Shuffle failed';
            msgEl.style.display = 'block';
          }
          boardShuffleBtn.disabled = false;
          boardShuffleBtn.textContent = 'Shuffle path';
        }
      });
    }

    const cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn && !this.cashingOut) {
      cashoutBtn.addEventListener('click', () => this.doCashOut(gameData, gameState, rows, walletAddress));
    }

    const data = this.voidrunGameData;
    const state = this.voidrunGameState;
    this.modal.bodyEl.querySelectorAll('.voidrun-tile.clickable').forEach(btn => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        const rowIdx = parseInt(btn.dataset.row, 10);
        const tileIdx = parseInt(btn.dataset.tile, 10);
        this.onTileClick(data, state, rows, rowIdx, tileIdx, walletAddress);
      });
    });
  }

  async onTileClick(gameData, gameState, rows, rowIdx, tileIdx, walletAddress) {
    if (this.selectedTile !== null) return;
    this.selectedTile = { row: rowIdx, tile: tileIdx };
    const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
    const setMsg = (t) => {
      if (msgEl) { msgEl.textContent = t || ''; msgEl.style.display = t ? 'block' : 'none'; }
    };

    try {
      const playerAddr = walletAddress || gameData._playerAddress;
      if (!playerAddr) {
        setMsg('Wallet address missing. Please go back and try again.');
        this.selectedTile = null;
        return;
      }
      const result = await VoidRunService.selectTile(
        gameData.preliminaryGameId,
        Number(rowIdx),
        Number(tileIdx),
        playerAddr
      );

      if (!this.revealedRows) this.revealedRows = new Map();
      this.revealedRows.set(rowIdx, { selected: tileIdx, death: result.deathTileIndex });

      if (result.isDeathTile) {
        this.isGameOverLost = true;
        const deathRes = await VoidRunService.getAllDeathTiles(gameData.preliminaryGameId, playerAddr || walletAddress);
        if (deathRes?.deathTiles) {
          Object.entries(deathRes.deathTiles).forEach(([r, pos]) => {
            const ri = parseInt(r, 10);
            if (!this.revealedRows.has(ri)) this.revealedRows.set(ri, { selected: -1, death: pos });
          });
        }
        gameState.currentRow = rowIdx + 1;
        gameState.selectedTiles.push(tileIdx);
        this.selectedTile = null;
        this.showBoard(gameData, gameState);
        return;
      }

      gameState.currentRow = rowIdx + 1;
      gameState.selectedTiles.push(tileIdx);
      this.selectedTile = null;
      setMsg('');
      if (result.nextRowExceedsLimit) setMsg('Next row may exceed max payout. Consider cashing out.');
      this.showBoard(gameData, gameState);
    } catch (e) {
      this.selectedTile = null;
      const errMsg = e?.body?.error || e?.message || 'Tile selection failed';
      setMsg(errMsg);
    }
  }

  async doCashOut(gameData, gameState, rows, walletAddress) {
    const currentRowIndex = gameState.currentRow;
    const cashOutMultiplier = currentRowIndex === 0 ? 1.0 : (rows[currentRowIndex - 1]?.multiplier ?? 1);
    const betWei = ethers.parseEther(gameData.betAmount || '0.001');
    const multiplierScaled = Math.floor(cashOutMultiplier * 10000);
    const payoutWei = (betWei * BigInt(multiplierScaled)) / 10000n;

    const gameStateJson = JSON.stringify({
      currentRow: currentRowIndex,
      selectedTiles: gameState.selectedTiles,
      multiplier: cashOutMultiplier,
    });

    this.cashingOut = true;
    let cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn) cashoutBtn.disabled = true;

    try {
      const cashoutData = await VoidRunService.cashout(
        gameData.onChainGameId,
        payoutWei.toString(),
        gameStateJson,
        gameData.preliminaryGameId,
        walletAddress
      );

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, DEATH_FUN_ABI, signer);
      await contract.cashOut(
        BigInt(gameData.onChainGameId),
        payoutWei,
        gameStateJson,
        cashoutData.gameSeed,
        BigInt(cashoutData.deadline),
        cashoutData.serverSignature
      );

      this.isGameOverWon = true;
      this.showBoard(gameData, gameState);
    } catch (e) {
      console.error('Cash out error:', e);
      const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
      if (msgEl) {
        msgEl.textContent = e.message || 'Cash out failed';
        msgEl.style.display = 'block';
      }
      cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
      if (cashoutBtn) cashoutBtn.disabled = false;
    }
    this.cashingOut = false;
  }

  async backToGameHouse() {
    const { generateGameHouseContent } = await import('../../ModalContent.js');
    const walletAddress = this.modal.walletAddress;
    this.modal.setContent(generateGameHouseContent(walletAddress));
    this.gameHandler.initUI();
  }
}
