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

    const rowPreview = this.rowConfigs.slice(0, 8).map((row, i) =>
      `<div class="voidrun-row-preview"><span>${(row.multiplier || 0).toFixed(2)}x</span><span>${row.tiles} tiles</span></div>`
    ).join('');

    this.modal.setContent(`
      <style>
        .voidrun-panel { padding: 12px; display: flex; flex-direction: column; gap: 16px; }
        .voidrun-panel h3 { color: #ffaa00; font-family: 'Courier New', monospace; margin: 0 0 8px 0; font-size: 16px; }
        .voidrun-limits { background: rgba(255,170,0,0.1); border: 1px solid rgba(255,170,0,0.3); border-radius: 8px; padding: 12px; display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; text-align: center; font-size: 12px; }
        .voidrun-limits span { color: rgba(255,255,255,0.7); }
        .voidrun-limits strong { color: #ffaa00; }
        .voidrun-bet-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .voidrun-bet-row input { width: 120px; padding: 8px; background: rgba(0,0,0,0.4); border: 1px solid #ffaa00; border-radius: 6px; color: #fff; }
        .voidrun-bet-btn { padding: 6px 12px; background: rgba(255,170,0,0.2); border: 1px solid #ffaa00; color: #ffaa00; border-radius: 6px; cursor: pointer; font-size: 12px; }
        .voidrun-bet-btn:hover { background: rgba(255,170,0,0.4); }
        .voidrun-bet-btn.active { background: #ffaa00; color: #000; }
        .voidrun-actions { display: flex; gap: 10px; }
        .voidrun-btn { padding: 10px 18px; border-radius: 8px; font-weight: bold; cursor: pointer; border: none; font-size: 14px; }
        .voidrun-btn-primary { background: #ffaa00; color: #000; }
        .voidrun-btn-primary:hover:not(:disabled) { background: #ffcc00; }
        .voidrun-btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }
        .voidrun-btn-secondary { background: rgba(255,255,255,0.1); color: #fff; border: 1px solid rgba(255,255,255,0.3); }
        .voidrun-btn-secondary:hover { background: rgba(255,255,255,0.15); }
        .voidrun-row-preview { display: flex; justify-content: space-between; padding: 4px 0; font-size: 11px; color: rgba(255,255,255,0.8); }
        .voidrun-back { margin-bottom: 8px; }
        .voidrun-back button { padding: 6px 12px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.3); color: #fff; border-radius: 6px; cursor: pointer; font-size: 12px; }
        .voidrun-err { color: #ff6b6b; font-size: 12px; margin-top: 6px; }
      </style>
      <div class="voidrun-panel">
        <div class="voidrun-back"><button type="button" data-action="voidrun-back">← Back to Game House</button></div>
        <h3>⚡ VOID RUN</h3>
        <p style="color: rgba(255,255,255,0.7); font-size: 12px; margin: 0;">Step through tiles. Multiplier grows — cash out or hit the void.</p>
        <div class="voidrun-limits">
          <div><span>Pot</span><br><strong>${potEth} SOMI</strong></div>
          <div><span>Max bet</span><br><strong>${maxBetEth} SOMI</strong></div>
          <div><span>Max payout</span><br><strong>${maxPayoutEth} SOMI</strong></div>
        </div>
        <div>
          <label style="color: rgba(255,255,255,0.8); font-size: 12px;">Bet (SOMI)</label>
          <div class="voidrun-bet-row" style="margin-top: 6px;">
            <input type="text" id="voidrun-bet-amount" value="0.001" placeholder="0.001" />
            ${['0.001', '0.01', '0.1'].map(amt => `<button type="button" class="voidrun-bet-btn" data-bet="${amt}">${amt}</button>`).join('')}
          </div>
        </div>
        <div class="voidrun-actions">
          <button type="button" class="voidrun-btn voidrun-btn-secondary" data-action="voidrun-shuffle">Shuffle Path</button>
          <button type="button" class="voidrun-btn voidrun-btn-primary" id="voidrun-launch" data-action="voidrun-launch" ${!walletAddress || !hasContract ? 'disabled' : ''}>
            Launch VoidRun
          </button>
        </div>
        ${!hasContract ? '<p class="voidrun-err">VoidRun contract not configured. Set VITE_VOIDRUN_CONTRACT_ADDRESS.</p>' : ''}
        <div id="voidrun-message" class="voidrun-err" style="display: none;"></div>
      </div>
    `);

    const betInput = this.modal.bodyEl.querySelector('#voidrun-bet-amount');
    const launchBtn = this.modal.bodyEl.querySelector('#voidrun-launch');
    const messageEl = this.modal.bodyEl.querySelector('#voidrun-message');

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
    this.modal.bodyEl.querySelector('[data-action="voidrun-shuffle"]').addEventListener('click', async () => {
      try {
        const res = await VoidRunService.shuffle(25);
        this.rowConfigs = JSON.parse(res.gameConfig).rows;
        this.showBetPanel();
      } catch (e) {
        setMessage(e.message || 'Shuffle failed');
      }
    });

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
    const revealedRows = this.revealedRows instanceof Map ? this.revealedRows : new Map();
    const isGameOverLost = !!this.isGameOverLost;
    const selectedTile = this.selectedTile;

    const rowsHtml = rows.map((row, rowIdx) => {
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
        .voidrun-board { padding: 12px; }
        .voidrun-board-back { margin-bottom: 8px; }
        .voidrun-board-back button { padding: 6px 12px; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.3); color: #fff; border-radius: 6px; cursor: pointer; font-size: 12px; }
        .voidrun-board-info { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding: 12px; background: rgba(0,255,100,0.08); border-radius: 8px; border: 1px solid rgba(0,255,100,0.35); }
        .voidrun-board-mult { font-size: 22px; font-weight: bold; color: #00ff64; }
        .voidrun-board-level { font-size: 12px; color: rgba(255,255,255,0.7); text-transform: uppercase; letter-spacing: 0.05em; }
        .voidrun-board-row { display: flex; align-items: center; gap: 14px; padding: 10px 12px; margin-bottom: 6px; border-radius: 8px; border: 1px solid transparent; transition: background 0.2s, border-color 0.2s; }
        .voidrun-board-row.current { background: rgba(0,255,100,0.12); border-color: rgba(0,255,100,0.5); }
        .voidrun-board-row.past { background: rgba(255,255,255,0.03); }
        .voidrun-board-row.future { opacity: 0.5; }
        .voidrun-row-mult { width: 60px; text-align: right; font-weight: bold; font-size: 15px; }
        .voidrun-board-row.current .voidrun-row-mult { color: #00ff64; }
        .voidrun-board-row.past .voidrun-row-mult { color: rgba(255,255,255,0.6); }
        .voidrun-board-row.future .voidrun-row-mult { color: rgba(255,255,255,0.4); }
        .voidrun-row-tiles { display: flex; gap: 8px; flex-wrap: wrap; }
        .voidrun-tile { width: 40px; height: 40px; border-radius: 8px; border: 2px solid rgba(255,255,255,0.15); background: rgba(0,0,0,0.4); color: #fff; font-size: 16px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.15s; }
        .voidrun-tile.clickable { border-color: rgba(0,255,100,0.5); background: rgba(0,255,100,0.1); }
        .voidrun-tile.clickable:hover { background: rgba(0,255,100,0.25); border-color: #00ff64; transform: scale(1.05); }
        .voidrun-tile.safe { background: rgba(0,255,100,0.35); border-color: #00ff64; }
        .voidrun-tile.death { background: rgba(255,80,80,0.5); border-color: #ff5050; }
        .voidrun-tile.past { opacity: 0.85; border-color: rgba(255,255,255,0.2); }
        .voidrun-tile.future { opacity: 0.35; }
        .voidrun-tile:disabled { cursor: not-allowed; }
        .voidrun-cashout { width: 100%; margin-top: 14px; padding: 14px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
        .voidrun-cashout:hover:not(:disabled) { background: #33ff88; }
        .voidrun-cashout:disabled { opacity: 0.5; cursor: not-allowed; }
        .voidrun-result { text-align: center; padding: 24px; }
        .voidrun-result h3 { color: #00ff64; margin-bottom: 12px; }
        .voidrun-result.lost h3 { color: #ff6b6b; }
        .voidrun-result button { margin-top: 12px; padding: 10px 20px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
        .voidrun-result-note { font-size: 11px; color: rgba(255,255,255,0.65); margin-top: 8px; max-width: 280px; margin-left: auto; margin-right: auto; }
        .voidrun-msg { color: #ff6b6b; font-size: 12px; margin-top: 8px; }
      </style>
      <div class="voidrun-board">
        <div class="voidrun-board-back"><button type="button" data-action="voidrun-back">← Back to Game House</button></div>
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
          <div class="voidrun-board-info">
            <div><div class="voidrun-board-level">Multiplier</div><div class="voidrun-board-mult">${cashOutMultiplier.toFixed(2)}x</div></div>
            <div><div class="voidrun-board-level">Level</div><div>${currentRowIndex + 1} / ${rows.length}</div></div>
          </div>
          <button type="button" class="voidrun-cashout" id="voidrun-cashout-btn" ${this.cashingOut ? 'disabled' : ''}>CASH OUT</button>
          <div id="voidrun-board-rows">${rowsHtml}</div>
          <div id="voidrun-board-msg" class="voidrun-msg" style="display: none;"></div>
        `}
      </div>
    `);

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
