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
import { ethers } from 'ethers';
import COINFLIP_SERVICE from '../../../services/CoinflipService.js';
import { VOIDRUN_CONFIG, DEATH_FUN_ABI } from '../../../config/voidrun.config.js';
import { NETWORK_CONFIG } from '../../../config/network.config.js';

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
          // "Play Now" should always start a NEW VoidRun game.
          if (!this.voidrunHandler) this.voidrunHandler = new VoidRunHandler(this.modal, this);
          this.voidrunHandler.showBetPanel();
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
        const num = parseFloat(balance || '0');
        const text = num >= 1000 ? num.toFixed(0) : num >= 1 ? num.toFixed(2) : num >= 0.01 ? num.toFixed(4) : num.toFixed(6);
        this.modal.setHeaderCenter(
          `<span class="modal-header-balance-wrap"><img src="/SomniaNoBackGround.png" alt="Somnia" class="modal-header-balance-logo" /><span class="modal-header-balance-label">Balance</span> <span class="somi-balance">${text} SOMI</span></span>`
        );
      } catch (e) {
        this.modal.setHeaderCenter('');
      }
    })();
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
    try {
      const { game } = await VoidRunService.getLastGame(walletAddress);
      if (!game) {
        this.voidrunHandler.showBetPanel();
        return;
      }
      if (game.isGameOver) {
        await this.voidrunHandler.showLastGameResult(game);
        return;
      }
      await this.voidrunHandler.resumeGame(game, walletAddress);
    } catch (e) {
      console.warn('VoidRun getLastGame failed, showing bet panel', e);
      this.voidrunHandler.showBetPanel();
    }
  }

  /**
   * Show Coin Flip game
   */
  showCoinFlipGame() {
    this.modal.setContent(`
      <style>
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
          background: linear-gradient(135deg, #ffd700, #ffaa00);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 80px;
          border: 4px solid #ffcc00;
          box-shadow: 0 0 30px rgba(255, 170, 0, 0.6);
          transition: transform 0.3s;
        }
        .coin-display.flipping {
          animation: coinFlip 1s ease-in-out;
        }
        @keyframes coinFlip {
          0% { transform: rotateY(0deg); }
          50% { transform: rotateY(180deg) scale(1.2); }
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
        .coin-btn:disabled {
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
        .coin-bet-section { display:flex; flex-direction:column; gap:8px; align-items:center; margin-bottom:8px; }
        .coin-bet-row { display:flex; gap:8px; align-items:center; }
        .coin-bet-input { padding:8px 12px; border-radius:8px; border:1px solid rgba(255,255,255,0.12); background: rgba(0,0,0,0.35); color:#fff; width:120px; text-align:center; }
        .coin-bet-btn { padding:8px 10px; border-radius:8px; background: rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.08); color:#ffaa00; cursor:pointer; }
        .coin-bet-btn.active { background: rgba(255,170,0,0.2); border-color:#ffaa00; color:#fff; }
      </style>
      <button class="back-btn" data-action="back-to-games">← BACK</button>
      <div class="coin-bet-section">
        <label class="coin-bet-label">Bet (SOMI)</label>
        <div class="coin-bet-row">
          <input id="coin-bet-amount" class="coin-bet-input" value="0.01" placeholder="0.01" />
          <button type="button" class="coin-bet-btn" data-bet="0.001">0.001</button>
          <button type="button" class="coin-bet-btn active" data-bet="0.01">0.01</button>
          <button type="button" class="coin-bet-btn" data-bet="0.1">0.1</button>
          <button type="button" class="coin-bet-btn" data-bet="1">1</button>
        </div>
        <div id="coin-balance" style="font-size:12px;color:rgba(255,255,255,0.6);margin-top:6px;">Balance: — SOMI</div>
        <div id="coin-payout" style="font-size:12px;color:rgba(255,255,255,0.7);margin-top:6px;">Win payout: — SOMI</div>
      </div>
      <div class="coin-game-container">
        <div class="coin-display" id="coin-display">🪙</div>
        <div class="coin-result" id="coin-result">Choose Heads or Tails</div>
        <div id="coin-tx" style="font-size:12px;color:rgba(255,255,255,0.7);margin-top:6px;"></div>
        <div class="coin-buttons">
          <button class="coin-btn" data-action="flip-heads">HEADS</button>
          <button class="coin-btn" data-action="flip-tails">TAILS</button>
        </div>
      </div>
    `);

    // Add event listeners
    const headsBtn = this.modal.bodyEl.querySelector('[data-action="flip-heads"]');
    const tailsBtn = this.modal.bodyEl.querySelector('[data-action="flip-tails"]');
    const backBtn = this.modal.bodyEl.querySelector('[data-action="back-to-games"]');
    const coinDisplay = this.modal.bodyEl.querySelector('#coin-display');
    const coinResult = this.modal.bodyEl.querySelector('#coin-result');
    const betInput = this.modal.bodyEl.querySelector('#coin-bet-amount');
    const betButtons = this.modal.bodyEl.querySelectorAll('.coin-bet-btn');

    betButtons.forEach(btn => {
      btn.addEventListener('click', async () => {
        betButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (betInput) betInput.value = btn.dataset.bet;
        await updateBalanceCheck();
      });
    });

    // Update balance and enable/disable buttons based on current bet
    const balanceEl = this.modal.bodyEl.querySelector('#coin-balance');
    async function updateBalanceCheck() {
      try {
        const walletAddress = this.modal.walletAddress;
        if (!walletAddress) {
          if (balanceEl) balanceEl.textContent = 'Balance: — SOMI';
          const payoutEl = this.modal.bodyEl.querySelector('#coin-payout');
          if (payoutEl) payoutEl.textContent = `Win payout: — SOMI`;
          return;
        }
        const balanceStr = await SwapService.getTokenBalance('SOMI', walletAddress);
        if (balanceEl) balanceEl.textContent = `Balance: ${Number(balanceStr).toFixed(6)} SOMI`;

        const betStr = (betInput && betInput.value) ? betInput.value.trim() : '0.01';
        let betWei;
        try {
          betWei = ethers.parseEther(betStr);
        } catch (e) {
          // invalid bet; keep buttons disabled
          headsBtn.disabled = true;
          tailsBtn.disabled = true;
          const payoutEl = this.modal.bodyEl.querySelector('#coin-payout');
          if (payoutEl) payoutEl.textContent = `Win payout: — SOMI`;
          return;
        }
        const balanceWei = ethers.parseEther(balanceStr || '0');
        const hasEnough = BigInt(balanceWei) >= BigInt(betWei);
        headsBtn.disabled = !hasEnough;
        tailsBtn.disabled = !hasEnough;
        // compute expected payout with house percent (5%)
        const housePercent = Number(import.meta.env.VITE_COINFLIP_HOUSE_PERCENT || '5');
        const payoutNumerator = 200 - 2 * housePercent; // e.g. 200 - 2*5 = 190
        const payoutWei = (BigInt(betWei) * BigInt(payoutNumerator)) / 100n;
        const payoutEl = this.modal.bodyEl.querySelector('#coin-payout');
        if (payoutEl) {
          payoutEl.textContent = `Win payout: ${ethers.formatUnits(payoutWei, 18)} SOMI (house ${housePercent}%)`;
        }
      } catch (e) {
        console.warn('Balance check failed', e);
      }
    }

    // Bind input change to update balance check
    if (betInput) {
      betInput.addEventListener('input', () => {
        // debounce simple 300ms
        if (betInput._debounce) clearTimeout(betInput._debounce);
        betInput._debounce = setTimeout(async () => {
          await updateBalanceCheck();
        }, 300);
      });
    }

    // Initial balance check
    updateBalanceCheck.call(this);

    let isFlipping = false;

    const flipCoin = (choice) => {
      if (isFlipping) return;
      isFlipping = true;
      headsBtn.disabled = true;
      tailsBtn.disabled = true;

      coinDisplay.classList.add('flipping');
      coinResult.textContent = 'Flipping...';

      (async () => {
        try {
          const walletAddress = this.modal.walletAddress;
          if (!walletAddress) {
            coinResult.textContent = 'Connect your wallet first.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          // Read bet amount from input (default 0.01 SOMI)
          let betStr = '0.01';
          if (betInput) betStr = (betInput.value || betStr).trim();
          let betWei;
          try {
            betWei = ethers.parseEther(betStr);
          } catch (err) {
            coinResult.textContent = 'Invalid bet amount.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          if (betWei < ethers.parseEther('0.0001')) {
            coinResult.textContent = 'Minimum bet is 0.0001 SOMI.';
            coinResult.style.color = '#ffcc00';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          }

          // 1) Create game on backend (get server signature for createGame)
          const createData = await COINFLIP_SERVICE.createGame(walletAddress, betWei.toString(), choice.toUpperCase());

          // 2) Call contract.createGame with value
          const provider = new ethers.BrowserProvider(window.ethereum);
          const signer = await provider.getSigner();
          const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, DEATH_FUN_ABI, signer);

          const tx = await contract.createGame(
            createData.preliminaryGameId,
            createData.gameSeedHash,
            createData.algoVersion,
            createData.gameConfig,
            BigInt(createData.deadline),
            createData.serverSignature,
            { value: betWei }
          );
          // show tx link immediately
          const txEl = this.modal.bodyEl.querySelector('#coin-tx');
          if (txEl) {
            const short = `${tx.hash.slice(0,10)}...`;
            txEl.innerHTML = `Create tx: <a href="${NETWORK_CONFIG.blockExplorer}/tx/${tx.hash}" target="_blank" rel="noopener noreferrer">${short}</a>`;
          }
          coinResult.textContent = 'Confirming transaction...';
          const receipt = await tx.wait();
          if (!receipt || receipt.status !== 1) {
            coinResult.textContent = 'Transaction failed.';
            if (txEl) txEl.innerHTML += ' — failed';
            isFlipping = false;
            headsBtn.disabled = false;
            tailsBtn.disabled = false;
            coinDisplay.classList.remove('flipping');
            return;
          } else {
            if (txEl) txEl.innerHTML += ' — confirmed';
          }

          // 3) Get onChainGameId
          let onChainGameId = await contract.getOnChainGameId(createData.preliminaryGameId);
          if (!onChainGameId || onChainGameId === 0n) {
            await new Promise(r => setTimeout(r, 2000));
            onChainGameId = await contract.getOnChainGameId(createData.preliminaryGameId);
          }

          // 4) Ask backend to resolve (deterministic result, server will sign cashOut or lost)
          const resolveData = await COINFLIP_SERVICE.resolveGame(createData.preliminaryGameId, walletAddress, onChainGameId.toString());

          const txEl2 = this.modal.bodyEl.querySelector('#coin-tx');
          if (resolveData.won) {
            // call cashOut on contract
            coinResult.textContent = `You win! Finalizing payout...`;
            const cashTx = await contract.cashOut(
              BigInt(onChainGameId),
              BigInt(resolveData.payoutAmount),
              resolveData.gameState,
              resolveData.gameSeed,
              BigInt(resolveData.deadline),
              resolveData.serverSignature
            );
            if (txEl2) {
              const short2 = `${cashTx.hash.slice(0,10)}...`;
              txEl2.innerHTML += `<br/>Cashout tx: <a href="${NETWORK_CONFIG.blockExplorer}/tx/${cashTx.hash}" target="_blank" rel="noopener noreferrer">${short2}</a>`;
            }
            const cashRec = await cashTx.wait();
            if (cashRec && cashRec.status === 1) {
              coinResult.textContent = `YOU WIN! Result: ${JSON.parse(resolveData.gameState).result}`;
              coinResult.style.color = '#00ff00';
              SoundManager.playActionSuccessSound('game');
            } else {
              coinResult.textContent = 'Payout transaction failed.';
              coinResult.style.color = '#ffcc00';
            }
          } else {
            // call markGameAsLost on contract
            coinResult.textContent = `You lose. Finalizing...`;
            const lostTx = await contract.markGameAsLost(
              BigInt(onChainGameId),
              resolveData.gameState,
              resolveData.gameSeed,
              BigInt(resolveData.deadline),
              resolveData.serverSignature
            );
            if (txEl2) {
              const short3 = `${lostTx.hash.slice(0,10)}...`;
              txEl2.innerHTML += `<br/>Lose tx: <a href="${NETWORK_CONFIG.blockExplorer}/tx/${lostTx.hash}" target="_blank" rel="noopener noreferrer">${short3}</a>`;
            }
            const lostRec = await lostTx.wait();
            if (lostRec && lostRec.status === 1) {
              coinResult.textContent = `YOU LOSE! Result: ${JSON.parse(resolveData.gameState).result}`;
              coinResult.style.color = '#ff0000';
            } else {
              coinResult.textContent = 'Finalize transaction failed.';
              coinResult.style.color = '#ffcc00';
            }
          }

          // Update stats & quests
          try {
            await ProfileService.updateStats(walletAddress, 'gamesPlayed', 1);
            await QuestService.logActivity(walletAddress, 'game_play', {
              gameType: 'coinflip',
              outcome: resolveData.won ? 'win' : 'lose',
              result: JSON.parse(resolveData.gameState).result,
            });
          } catch (e) {
            console.warn('Failed to update stats/quest for coinflip', e);
          }

        } catch (e) {
          console.error('Coinflip error:', e);
          const isUserRejected = e?.code === 4001 || (e?.data && e.data.code === 4001);
          coinResult.textContent = isUserRejected ? 'User rejected' : (e?.message || 'Coin flip failed');
          coinResult.style.color = '#ffcc00';
        } finally {
          isFlipping = false;
          headsBtn.disabled = false;
          tailsBtn.disabled = false;
          coinDisplay.classList.remove('flipping');
        }
      })();
    };

    headsBtn.addEventListener('click', () => flipCoin('HEADS'));
    tailsBtn.addEventListener('click', () => flipCoin('TAILS'));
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

        // Update games played stat
        const walletAddress = this.modal.walletAddress;
        if (walletAddress) {
          await ProfileService.updateStats(walletAddress, 'gamesPlayed', 1);
          
          // Log quest activity for SomniaQuest (any game played counts)
          console.log('Game played! Logging quest activity for dice...', { walletAddress, result, selectedNumber, won });
          const activityResult = await QuestService.logActivity(walletAddress, 'game_play', {
            gameType: 'dice',
            outcome: won ? 'win' : 'lose',
            result: result,
            selectedNumber: selectedNumber
          });
          if (activityResult) {
            console.log('Quest activity logged successfully:', activityResult);
          } else {
            console.error('Failed to log quest activity for dice');
          }
        } else {
          console.warn('No wallet address found, cannot log quest activity');
        }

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
    this.initUI();

    // Load last games and activities when modal opens
    try {
      const listEl = this.modal.bodyEl.querySelector('#previous-games-list');
      if (!listEl) return;

      const [activities, gamesRes] = await Promise.all([
        walletAddress ? QuestService.getUserActivities(walletAddress, 50) : [],
        walletAddress ? VoidRunService.getGamesByPlayer(walletAddress, 7) : { games: [] },
      ]);

      const voidrunGames = (gamesRes && gamesRes.games) || [];

      // Build unified list: include VoidRun games + recent coinflip/voidrun activities, then sort by timestamp and limit to 7 entries total
      const gameRows = [];
      // VoidRun recent games
      voidrunGames.forEach((g) => {
        const dateIso = g.createdAt || g.created_at || '';
        const dateObj = new Date(dateIso);
        const payout = g.payoutAmount || null;
        const outcome = g.outcome || (g.isGameOver ? 'unknown' : null);
        const betWei = g.betAmount || null;
        let display = '—';
        let color = '#00ff88';
        if (outcome === 'won' && payout) {
          const v = Number(payout) ? (Number(payout) / 1e18) : 0;
          display = `+${v.toFixed(6)} SOMI`;
        } else if (outcome === 'lost') {
          if (betWei) {
            const bv = Number(betWei) ? (Number(betWei) / 1e18) : 0;
            display = `-${bv.toFixed(6)} SOMI`;
          } else {
            display = '-0';
          }
          color = '#ff6b6b';
        } else if (payout) {
          const v = Number(payout) ? (Number(payout) / 1e18) : 0;
          display = `${v.toFixed(6)} SOMI`;
        }
        gameRows.push({
          ts: dateObj.getTime() || 0,
          html: `
            <button type="button" class="prev-game-row" data-game="voidrun" data-prelim="${g.preliminaryGameId || ''}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.03);border-radius:8px;color:#fff;cursor:pointer;">
              <div style="text-align:left;">
                <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">Void Run</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.6);">${new Date(dateIso).toLocaleString()}</div>
              </div>
              <div style="text-align:right;min-width:110px;">
                <div style="font-weight:700;color:${color};">${display}</div>
              </div>
            </button>`
        });
      });

      // Fetch coinflip results so we can show accurate payout/bet on list entries
      let coinResultsMap = {};
      let coinResultsList = [];
      try {
        if (walletAddress) {
          // Fetch results; surface errors but keep fallback to empty list
          const cr = await COINFLIP_SERVICE.getResultsByAddress(walletAddress, 50).catch((err) => {
            console.warn('CoinflipService.getResultsByAddress failed (fallback):', err);
            return { results: [] };
          });
          const rows = (cr && cr.results) ? cr.results : [];
          rows.forEach(r => {
            // normalize keys and created_at formats
            if (!r) return;
            if (r.preliminary_game_id) coinResultsMap[String(r.preliminary_game_id)] = r;
            if (r.preliminaryGameId) coinResultsMap[String(r.preliminaryGameId)] = r;
            // normalize created_at to number when possible
            if (r.created_at && typeof r.created_at === 'string' && /^\d+$/.test(r.created_at)) {
              r.created_at = Number(r.created_at);
            }
            coinResultsList.push(r);
          });
        }
      } catch (e) {
        // keep the warning but include the error object for debugging
        console.warn('Failed to fetch coinflip results for list:', e || {});
      }

      // Add direct coinflip_results rows so payout/bet from results table always appear
      const usedPrelimIds = new Set();
      voidrunGames.forEach(g => {
        if (g.preliminaryGameId) usedPrelimIds.add(String(g.preliminaryGameId));
      });
      // Add coinflip result rows (deduplicated by preliminary_game_id)
      if (coinResultsList && coinResultsList.length > 0) {
        coinResultsList.forEach(r => {
          try {
            const prelim = r.preliminary_game_id || r.preliminaryGameId || '';
            if (prelim && usedPrelimIds.has(String(prelim))) return;
            const dateIso = r.created_at || r.createdAt || '';
            const dateObj = new Date(dateIso);
            let display = '—';
            let color = '#00ff88';
            try {
              // Prefer payout_amount (wei string) and format safely using ethers.formatUnits
              const payoutWei = r.payout_amount ?? r.payoutAmount ?? null;
              if (payoutWei && String(payoutWei) !== '0') {
                const vStr = ethers.formatUnits(String(payoutWei), 18);
                const vNum = Number(vStr) || 0;
                display = `+${vNum.toFixed(6)} SOMI`;
                color = '#00ff88';
              } else {
                // If payout is zero, show a clear "LOSE" label instead of tiny -0 values
                display = 'LOSE';
                color = '#ff6b6b';
              }
            } catch (formatErr) {
              // Fallback to previous logic on any formatting/parsing error
              try {
                const v = Number(r.payout_amount) ? (Number(r.payout_amount) / 1e18) : 0;
                display = r.payout_amount && String(r.payout_amount) !== '0' ? `+${v.toFixed(6)} SOMI` : display;
              } catch (e) {}
            }
            usedPrelimIds.add(String(prelim || Math.random()));
            gameRows.push({
              ts: dateObj.getTime() || 0,
              html: `
                <button type="button" class="prev-game-row" data-game="coinflip" data-prelim="${prelim}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.03);border-radius:8px;color:#fff;cursor:pointer;">
                  <div style="text-align:left;">
                    <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">Heads/Tails</div>
                    <div style="font-size:12px;color:rgba(255,255,255,0.6);">${new Date(dateIso).toLocaleString()}</div>
                  </div>
                  <div style="text-align:right;min-width:110px;">
                    <div style="font-weight:700;color:${color};">${display}</div>
                  </div>
                </button>`
            });
          } catch (e) { /* ignore row errors */ }
        });
      }

      // Then add coinflip / voidrun activities (exclude dice to avoid empty placeholders)
      const gameActivities = (activities || []).filter(a => a.activity_type === 'game_play');
      gameActivities.forEach((act) => {
        const md = act.metadata || {};
        const gameType = (md.gameType || md.game_type || md.type || md.game || 'unknown').toLowerCase();
        if (gameType !== 'coinflip' && gameType !== 'voidrun') return; // skip dice and other non-wallet games
        const title = gameType === 'voidrun' ? 'Void Run' : 'Heads/Tails';
        const dateIso = act.timestamp || act.created_at || '';
        const dateObj = new Date(dateIso);
        let display = '—';
        let color = '#00ff88';
        const outcome = md.outcome || md.result || '';
        const amtWei = md.amount || md.betAmount || md.bet || md.payoutAmount || md.payout || null;
        const prelimId = md.preliminaryGameId || md.preliminary_game_id || '';
        // Skip activity if we've already added a row for this preliminary id
        if (prelimId && usedPrelimIds.has(String(prelimId))) {
          return;
        }
        // Prefer authoritative data from coinflip_results when available
        let resRow = gameType === 'coinflip' && prelimId ? coinResultsMap[prelimId] : null;
        if (gameType === 'coinflip' && !resRow && coinResultsList.length > 0) {
          // Try to match by timestamp + result when preliminary id isn't present in activity metadata
          const actTs = new Date(act.timestamp || act.created_at || '').getTime();
          const desiredResult = (md.result || md.outcome || '').toString().toUpperCase();
          let best = null;
          let bestDiff = Infinity;
          coinResultsList.forEach(r => {
            try {
              const rTs = new Date(r.created_at || r.createdAt || '').getTime();
              const diff = Math.abs((rTs || 0) - (actTs || 0));
              const rResult = (r.result || r.result || '').toString().toUpperCase();
              if (desiredResult && rResult && desiredResult === rResult && diff < 60000 && diff < bestDiff) {
                best = r;
                bestDiff = diff;
              }
            } catch (e) { /* ignore parse errors */ }
          });
          if (!best) {
            // fallback: pick nearest by timestamp (within 60s) even if result doesn't match exactly
            let fallback = null;
            let fallbackDiff = Infinity;
            coinResultsList.forEach(r => {
              try {
                const rTs = new Date(r.created_at || r.createdAt || '').getTime();
                const diff = Math.abs((rTs || 0) - (actTs || 0));
                if (diff < 60000 && diff < fallbackDiff) {
                  fallback = r;
                  fallbackDiff = diff;
                }
              } catch (e) {}
            });
            if (fallback) best = fallback;
          }
          if (best) resRow = best;
          // broad fallback: if still no match, try nearest within 5 minutes ignoring result mismatch
          if (!resRow) {
            try {
              let broad = null;
              let broadDiff = Infinity;
              coinResultsList.forEach(r => {
                try {
                  const rTs = new Date(r.created_at || r.createdAt || '').getTime();
                  const diff = Math.abs((rTs || 0) - (actTs || 0));
                  if (diff < 5 * 60 * 1000 && diff < broadDiff) {
                    broad = r;
                    broadDiff = diff;
                  }
                } catch (e) {}
              });
              if (broad) resRow = broad;
            } catch (e) {}
          }
        }
        // Debug: log matching info for coinflip activities (temporary)
        if (gameType === 'coinflip') {
          try {
            // eslint-disable-next-line no-console
            console.debug('[GameHouse][coinflip-match]', { activityId: act.id, prelimId, actTs: act.timestamp || act.created_at, matched: !!resRow, matchedPrelim: resRow?.preliminary_game_id, payout: resRow?.payout_amount });
          } catch (e) {}
        }
        // Normalize persisted result fields from coinflip_results row
        const payoutFromRes = resRow ? (resRow.payout_amount ?? resRow.payoutAmount ?? null) : null;
        const betFromRes = resRow ? (resRow.bet_amount ?? resRow.betAmount ?? null) : null;
        try {
          if ((outcome === 'win' || outcome === 'won')) {
            const payoutVal = md.payoutAmount ?? md.payout ?? payoutFromRes ?? null;
            if (payoutVal && String(payoutVal) !== '0') {
              const vStr = ethers.formatUnits(String(payoutVal), 18);
              display = `+${(Number(vStr) || 0).toFixed(6)} SOMI`;
              color = '#00ff88';
            } else {
              // Activity reports a win but no payout persisted — show WIN label
              display = 'WIN';
              color = '#00ff88';
            }
          } else if (outcome === 'lose' || outcome === 'lost') {
            // show bet amount when lost (prefer persisted bet from results)
            const lostAmt = betFromRes ?? amtWei ?? null;
            if (lostAmt && String(lostAmt) !== '0') {
              const bvStr = ethers.formatUnits(String(lostAmt), 18);
              display = `-${(Number(bvStr) || 0).toFixed(6)} SOMI`;
            } else {
              // Show clear LOSE label when no bet/amount available
              display = 'LOSE';
            }
            color = '#ff6b6b';
          } else if (amtWei || payoutFromRes) {
            const vStr = ethers.formatUnits(String(payoutFromRes ?? amtWei), 18);
            display = `${(Number(vStr) || 0).toFixed(6)} SOMI`;
          }
        } catch (e) {
          // fallback to previous simple formatting on error
          try {
            if ((outcome === 'win' || outcome === 'won')) {
              const payoutVal = (md.payoutAmount || md.payout) || payoutFromRes || null;
              const v = Number(payoutVal) ? (Number(payoutVal) / 1e18) : 0;
              display = payoutVal ? `+${v.toFixed(6)} SOMI` : '—';
            } else if (outcome === 'lose' || outcome === 'lost') {
              const lostAmt = betFromRes || amtWei;
              const bv = Number(lostAmt) ? (Number(lostAmt) / 1e18) : 0;
              display = lostAmt ? `-${bv.toFixed(6)} SOMI` : '-0';
              color = '#ff6b6b';
            }
          } catch (ee) {}
        }
        
        // mark preliminary id as used so we don't duplicate later
        if (prelimId) usedPrelimIds.add(String(prelimId));

        gameRows.push({
          ts: dateObj.getTime() || 0,
          html: `
            <button type="button" class="prev-game-row" data-game="${gameType}" data-prelim="${prelimId}" data-ts="${dateIso}" data-result="${(md.result || md.outcome || '').toString()}" data-outcome="${(md.outcome || '').toString()}" style="display:flex;justify-content:space-between;align-items:center;padding:8px 10px;background:rgba(255,255,255,0.02);border:1px solid rgba(255,255,255,0.03);border-radius:8px;color:#fff;cursor:pointer;">
              <div style="text-align:left;">
                <div style="font-weight:700;color:#ffaa00;font-family:'Courier New',monospace;">${title}</div>
                <div style="font-size:12px;color:rgba(255,255,255,0.6);">${new Date(dateIso).toLocaleString()}</div>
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
                  await this.voidrunHandler.resumeGame(game, this.modal.walletAddress);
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
                  const resText = gameObj.result || '—';
                  const payout = gameObj.payoutAmount ?? null;
                  const payoutDisplay = payout ? ethers.formatUnits(String(payout), 18) : '—';
                  resultEl.textContent = `Result: ${resText} · Payout: ${payoutDisplay === '—' ? '—' : Number(payoutDisplay).toFixed(6)}`;
                  resultEl.style.color = payout && String(payout) !== '0' ? '#00ff00' : '#ff6b6b';
                }
                // Show createdAt
                if (txEl && gameObj.createdAt) {
                  try {
                    const dateStr = new Date(Number(gameObj.createdAt)).toLocaleString();
                    txEl.innerHTML = `Game created: ${dateStr}`;
                  } catch (e) {}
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
                const r = await COINFLIP_SERVICE.getResultsByAddress(this.modal.walletAddress, 50);
                const match = (r.results || []).find(x => x.preliminary_game_id === prelim || x.preliminaryGameId === prelim);
                if (match) {
                  this.showCoinFlipGame();
                  const resultEl2 = this.modal.bodyEl.querySelector('#coin-result');
                  if (resultEl2) {
                    try {
                      const payoutWei = match.payout_amount ?? match.payoutAmount ?? null;
                      const payoutDisplay = payoutWei ? ethers.formatUnits(String(payoutWei), 18) : '—';
                      resultEl2.textContent = `Result: ${match.result || '—'} · Payout: ${payoutDisplay === '—' ? '—' : Number(payoutDisplay).toFixed(6)}`;
                    } catch (e) {
                      resultEl2.textContent = `Result: ${match.result || '—'} · Payout: —`;
                    }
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
