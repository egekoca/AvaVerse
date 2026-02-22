/**
 * Coinflip Controller
 * Simple coin flip (Heads or Tails) game using the DeathFun contract for on-chain settlement.
 * Flow:
 *  - POST /create  -> backend generates seed, returns preliminaryGameId + gameSeedHash + serverSignature (for createGame)
 *  - POST /resolve -> backend computes deterministic result from seed and returns cashOut OR markGameAsLost signature
 */
import { ethers } from 'ethers';
import crypto from 'crypto';
import {
  generateGameSeed,
} from '../utils/voidrun/gameLogic.js';
import {
  createGameCreationSignature,
  createCashOutSignature,
  createMarkGameAsLostSignature,
} from '../utils/voidrun/signature.js';

const MESSAGE_PREFIX = process.env.VOIDRUN_MESSAGE_PREFIX || 'VoidRun';
const SIGNATURE_DEADLINE_MINUTES = 10;

// House percent for coinflip (e.g. 5 for 5%)
const COINFLIP_HOUSE_PERCENT = Number(process.env.COINFLIP_HOUSE_PERCENT || '5');

let signer;
let provider;
const SOMNIA_MAINNET_RPC = 'https://api.infra.mainnet.somnia.network';
if (process.env.VOIDRUN_ADMIN_PRIVATE_KEY) {
  const rpcUrl = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_MAINNET_RPC;
  provider = new ethers.JsonRpcProvider(rpcUrl);
  signer = new ethers.Wallet(process.env.VOIDRUN_ADMIN_PRIVATE_KEY, provider);
  console.log('[Coinflip] Signer address (must be contract admin):', signer.address);
} else {
  const rpcUrl = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_MAINNET_RPC;
  provider = new ethers.JsonRpcProvider(rpcUrl);
  console.warn('[Coinflip] VOIDRUN_ADMIN_PRIVATE_KEY not set. Signatures will fail.');
}

// In-memory store for coinflip previews / pending games (simple)
const coinGames = new Map();

function generateUuid() {
  return crypto.randomBytes(12).toString('hex');
}

/**
 * POST /create
 * body: { playerAddress, betAmount (wei as string), choice: 'HEADS' | 'TAILS' }
 */
export async function create(req, res) {
  try {
    const { playerAddress, betAmount, choice } = req.body;
    if (!playerAddress || !betAmount || !choice) {
      return res.status(400).json({ error: 'Missing required fields (playerAddress, betAmount, choice)' });
    }
    const normalizedChoice = String(choice).toUpperCase();
    if (normalizedChoice !== 'HEADS' && normalizedChoice !== 'TAILS') {
      return res.status(400).json({ error: 'Invalid choice. Must be HEADS or TAILS' });
    }
    // Validate betAmount (should be wei string)
    let betBig;
    try {
      betBig = BigInt(betAmount);
    } catch (err) {
      return res.status(400).json({ error: 'Invalid betAmount format' });
    }
    const minBet = ethers.parseEther('0.0001');
    const maxBet = ethers.parseEther('1000');
    if (betBig < BigInt(minBet)) {
      return res.status(400).json({ error: 'Minimum bet is 0.0001 SOMI' });
    }
    if (betBig > BigInt(maxBet)) {
      return res.status(400).json({ error: 'Bet exceeds maximum allowed' });
    }

    const preliminaryGameId = generateUuid();
    const seed = generateGameSeed();

    const gameData = {
      seed,
      choice: normalizedChoice,
    };

    const gameSeedHash = ethers.keccak256(ethers.toUtf8Bytes(JSON.stringify(gameData)));
    const algoVersion = 'v1';
    const gameConfig = JSON.stringify({ game: 'coinflip' });
    const deadline = Math.floor(Date.now() / 1000) + (SIGNATURE_DEADLINE_MINUTES * 60);

    let serverSignature = '0x';
    if (signer) {
      serverSignature = await createGameCreationSignature(
        signer,
        MESSAGE_PREFIX,
        preliminaryGameId,
        gameSeedHash,
        algoVersion,
        gameConfig,
        playerAddress,
        betAmount,
        deadline
      );
    }

    // Save minimal game record for later resolution
    coinGames.set(preliminaryGameId, {
      preliminaryGameId,
      seed,
      playerAddress: playerAddress.toLowerCase(),
      betAmount,
      choice: normalizedChoice,
      createdAt: Date.now(),
    });

    res.json({
      preliminaryGameId,
      gameSeedHash,
      algoVersion,
      gameConfig,
      serverSignature,
      deadline,
      betAmount,
    });
  } catch (error) {
    console.error('Coinflip create error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * POST /resolve
 * body: { preliminaryGameId, playerAddress, onChainGameId }
 * Returns server-signed cashOut or markGameAsLost payload depending on deterministic result.
 */
export async function resolve(req, res) {
  try {
    const { preliminaryGameId, playerAddress, onChainGameId } = req.body;
    if (!preliminaryGameId || !playerAddress || !onChainGameId) {
      return res.status(400).json({ error: 'Missing required fields (preliminaryGameId, playerAddress, onChainGameId)' });
    }
    const game = coinGames.get(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    if (game.playerAddress !== playerAddress.toLowerCase()) {
      return res.status(403).json({ error: 'Player mismatch' });
    }

    const seed = game.seed;
    // Deterministic result from seed
    const hash = ethers.keccak256(ethers.toUtf8Bytes(seed + '::coinflip'));
    const intVal = BigInt(hash);
    const result = (intVal % 2n) === 0n ? 'HEADS' : 'TAILS';
    const won = result === game.choice;

    const gameState = JSON.stringify({ result });
    const gameSeed = seed;
    const onChainIdNum = typeof onChainGameId === 'string' ? BigInt(onChainGameId) : BigInt(onChainGameId);
    const deadline = Math.floor(Date.now() / 1000) + (SIGNATURE_DEADLINE_MINUTES * 60);

    if (won) {
      // Payout with house edge: payout = bet * 2 * (1 - h)
      // Use integer math: payoutNumerator = 200 - 2 * HOUSE_PERCENT; payout = bet * payoutNumerator / 100
      const payoutNumerator = 200 - 2 * COINFLIP_HOUSE_PERCENT; // e.g. 200 - 2*5 = 190
      const payoutAmount = (BigInt(game.betAmount) * BigInt(payoutNumerator)) / 100n;
      let serverSignature = '0x';
      if (signer) {
        serverSignature = await createCashOutSignature(
          signer,
          MESSAGE_PREFIX,
          onChainIdNum,
          payoutAmount,
          gameState,
          gameSeed,
          deadline
        );
      }
      // Persist / remove game
      coinGames.delete(preliminaryGameId);
      return res.json({
        won: true,
        payoutAmount: payoutAmount.toString(),
        gameState,
        gameSeed,
        deadline,
        serverSignature,
      });
    } else {
      let serverSignature = '0x';
      if (signer) {
        serverSignature = await createMarkGameAsLostSignature(
          signer,
          MESSAGE_PREFIX,
          onChainIdNum,
          gameState,
          gameSeed,
          deadline
        );
      }
      coinGames.delete(preliminaryGameId);
      return res.json({
        won: false,
        gameState,
        gameSeed,
        deadline,
        serverSignature,
      });
    }
  } catch (error) {
    console.error('Coinflip resolve error:', error);
    res.status(500).json({ error: error.message });
  }
}

