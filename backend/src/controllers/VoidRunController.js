/**
 * VoidRun Controller
 * Game creation, tile selection, cash out, and mark as lost for VoidRun (VoidRun) game.
 * Persists games to Supabase (voidrun_games) when configured, so state survives restarts.
 */
import { ethers } from 'ethers';
import crypto from 'crypto';
import {
  generateGameSeed,
  generateRandomRowConfigs,
  createGameConfig,
  createCommitmentHash,
  generateAllDeathTiles,
  toCompactGameConfig,
  parseGameConfigToRowConfigs,
  calculateRowMultiplier,
} from '../utils/voidrun/gameLogic.js';
import {
  createGameCreationSignature,
  createCashOutSignature,
  createMarkGameAsLostSignature,
} from '../utils/voidrun/signature.js';
import { supabase } from '../config/supabase.js';
import { QuestActivity } from '../models/QuestActivity.js';
import { User } from '../models/User.js';

const VOIDRUN_TABLE = 'voidrun_games';
const VOIDRUN_RESULTS_TABLE = 'voidrun_results';
const USE_SUPABASE = !!process.env.SUPABASE_URL;

const MESSAGE_PREFIX = process.env.VOIDRUN_MESSAGE_PREFIX || 'VoidRun';
const SIGNATURE_DEADLINE_MINUTES = 10;
// Somnia Mainnet deployment
const CONTRACT_ADDRESS = process.env.VOIDRUN_CONTRACT_ADDRESS || '0x374c61Ad0d0597443c3866ad19441499Fb25Bc4d';
const MAX_BET_PERCENTAGE = 1;
const MAX_PAYOUT_PERCENTAGE = 5;

let signer;
let provider;

const SOMNIA_MAINNET_RPC = 'https://api.infra.mainnet.somnia.network';
if (process.env.VOIDRUN_ADMIN_PRIVATE_KEY) {
  const rpcUrl = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_MAINNET_RPC;
  provider = new ethers.JsonRpcProvider(rpcUrl);
  signer = new ethers.Wallet(process.env.VOIDRUN_ADMIN_PRIVATE_KEY, provider);
  console.log('[VoidRun] Signer address (must be contract admin):', signer.address);
} else {
  const rpcUrl = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_MAINNET_RPC;
  provider = new ethers.JsonRpcProvider(rpcUrl);
  console.warn('[VoidRun] VOIDRUN_ADMIN_PRIVATE_KEY not set. Signatures will fail.');
}

const games = new Map();


function gameToRow(game) {
  return {
    preliminary_game_id: game.preliminaryGameId,
    player_address: game.playerAddress,
    bet_amount: game.betAmount,
    game_config: game.gameConfig,
    seed: game.seed,
    death_tiles: game.deathTiles,
    row_configs: game.rowConfigs,
    current_row: game.currentRow,
    selected_tiles: game.selectedTiles,
    is_game_over: !!game.isGameOver,
    confirmed: !!game.confirmed,
    on_chain_game_id: game.onChainGameId || null,
    algo_version: game.algoVersion || 'v1',
  };
}

function rowToGame(row) {
  const deathTilesRaw = Array.isArray(row.death_tiles) ? row.death_tiles : [];
  const deathTiles = deathTilesRaw.map((d, i) => ({
    row: Number(d?.row) ?? i,
    position: Number(d?.position) ?? 0,
    totalTiles: Number(d?.totalTiles) ?? 0,
  }));
  const rowConfigsRaw = Array.isArray(row.row_configs) ? row.row_configs : [];
  const rowConfigs = rowConfigsRaw.map((r) => ({
    tiles: Number(r?.tiles) || (typeof r === 'number' ? r : 2),
  }));
  const selectedTilesRaw = Array.isArray(row.selected_tiles) ? row.selected_tiles : [];
  const selectedTiles = selectedTilesRaw.map((s) =>
    typeof s === 'object' && s !== null && 'row' in s && 'tile' in s
      ? { row: Number(s.row), tile: Number(s.tile) }
      : { row: 0, tile: 0 }
  ).filter((s) => s.row >= 0 && s.tile >= 0);
  return {
    preliminaryGameId: row.preliminary_game_id,
    playerAddress: row.player_address,
    betAmount: row.bet_amount,
    gameConfig: row.game_config,
    seed: row.seed,
    deathTiles,
    rowConfigs,
    currentRow: Number(row.current_row) || 0,
    selectedTiles,
    isGameOver: !!row.is_game_over,
    confirmed: !!row.confirmed,
    onChainGameId: row.on_chain_game_id || null,
    algoVersion: row.algo_version || 'v1',
  };
}

/**
 * Strip sensitive fields (seed, deathTiles) before sending game data to the client.
 * Seed is only revealed after game over (for provably fair verification via cashout/lose responses).
 */
function sanitizeGameForClient(game) {
  const { seed, deathTiles, ...safe } = game;
  return safe;
}

async function getGameFromStore(preliminaryGameId) {
  let game = games.get(preliminaryGameId);
  if (game) return game;
  if (USE_SUPABASE && supabase) {
    try {
      const { data, error } = await supabase.from(VOIDRUN_TABLE).select('*').eq('preliminary_game_id', preliminaryGameId).single();
      if (!error && data) {
        game = rowToGame(data);
        games.set(preliminaryGameId, game);
        return game;
      }
    } catch (e) {
      console.warn('[VoidRun] Supabase getGame failed:', e.message);
    }
  }
  return null;
}

function saveGameToMemory(preliminaryGameId, game) {
  games.set(preliminaryGameId, game);
}

async function saveGameToStore(preliminaryGameId, game) {
  games.set(preliminaryGameId, game);
  if (USE_SUPABASE && supabase) {
    try {
      const row = gameToRow(game);
      await supabase.from(VOIDRUN_TABLE).upsert(row, { onConflict: 'preliminary_game_id' });
    } catch (e) {
      console.warn('[VoidRun] Supabase saveGame failed:', e.message);
    }
  }
}

/**
 * Insert a row into voidrun_results for leaderboard (called when game ends: cashout or lose).
 */
async function saveResultToStore(payload) {
  if (!USE_SUPABASE || !supabase) return;
  try {
    await supabase.from(VOIDRUN_RESULTS_TABLE).insert({
      player_address: payload.playerAddress,
      payout_amount: payload.payoutAmount,
      bet_amount: payload.betAmount ?? '0',
      multiplier: payload.multiplier,
      on_chain_game_id: payload.onChainGameId,
      preliminary_game_id: payload.preliminaryGameId,
      status: payload.status,
    });
  } catch (e) {
    console.warn('[VoidRun] Supabase saveResult failed:', e.message);
  }
}

function generateUuid() {
  return crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/x/g, () => (Math.random() * 16 | 0).toString(16));
}

async function getPotSize() {
  if (!CONTRACT_ADDRESS) return BigInt(0);
  try {
    return await provider.getBalance(CONTRACT_ADDRESS);
  } catch (err) {
    console.error('VoidRun getPotSize error:', err);
    return BigInt(0);
  }
}

/**
 * Returns signer address and messagePrefix for debugging.
 * Use: 1) Add signerAddress as admin in Remix. 2) Ensure contract messagePrefix matches (call initialize("VoidRun") if needed).
 */
export function getSignerInfo(_req, res) {
  res.json({
    signerAddress: signer?.address ?? null,
    messagePrefix: MESSAGE_PREFIX,
    contractAddress: CONTRACT_ADDRESS,
  });
}

const TREASURY_ADMIN_ADDRESS = (process.env.VOIDRUN_TREASURY_ADMIN_ADDRESS || '').trim().toLowerCase();

/**
 * GET /api/game/voidrun/treasury-admin-check?address=0x...
 * Returns whether the given address is the VoidRun treasury admin (from backend .env).
 * Single source of truth for admin panel visibility.
 */
export function getTreasuryAdminCheck(req, res) {
  const address = (req.query.address || '').trim();
  if (!address) {
    return res.json({ isVoidRunTreasuryAdmin: false });
  }
  const isVoidRunTreasuryAdmin =
    TREASURY_ADMIN_ADDRESS.length > 0 && address.toLowerCase() === TREASURY_ADMIN_ADDRESS;
  res.json({ isVoidRunTreasuryAdmin: !!isVoidRunTreasuryAdmin });
}

// Minimum max bet floor so small pots can still accept first bets (e.g. 0.01 SOMI)
const MIN_MAX_BET_WEI = BigInt('10000000000000000'); // 0.01 SOMI
// Minimum max payout floor so small pots can still complete a few rows (e.g. 0.002 SOMI)
const MIN_MAX_PAYOUT_WEI = BigInt('2000000000000000'); // 0.002 SOMI

async function validateMaxBet(betAmount) {
  const potSize = await getPotSize();
  if (potSize === BigInt(0)) {
    return { valid: true, maxBet: '0', potSize: '0' };
  }
  let maxBet = (potSize * BigInt(MAX_BET_PERCENTAGE)) / BigInt(100);
  if (maxBet < MIN_MAX_BET_WEI) {
    maxBet = MIN_MAX_BET_WEI;
  }
  const betAmountBigInt = BigInt(betAmount);
  if (betAmountBigInt > maxBet) {
    return {
      valid: false,
      error: `Bet amount exceeds maximum. Max bet is ${ethers.formatEther(maxBet)} SOMI (1% of pot size: ${ethers.formatEther(potSize)} SOMI)`,
      maxBet: maxBet.toString(),
      potSize: potSize.toString(),
    };
  }
  return { valid: true, maxBet: maxBet.toString(), potSize: potSize.toString() };
}

async function validateMaxPayout(payoutAmount) {
  const potSize = await getPotSize();
  if (potSize === BigInt(0)) return { valid: true };
  let maxPayout = (potSize * BigInt(MAX_PAYOUT_PERCENTAGE)) / BigInt(100);
  if (maxPayout < MIN_MAX_PAYOUT_WEI) maxPayout = MIN_MAX_PAYOUT_WEI;
  const payoutAmountBigInt = BigInt(payoutAmount);
  if (payoutAmountBigInt > maxPayout) {
    return {
      valid: false,
      error: `Payout amount exceeds maximum. Max payout is ${ethers.formatEther(maxPayout)} SOMI (5% of pot size: ${ethers.formatEther(potSize)} SOMI). Please cash out before reaching this limit.`,
      maxPayout: maxPayout.toString(),
      potSize: potSize.toString(),
    };
  }
  return { valid: true, maxPayout: maxPayout.toString(), potSize: potSize.toString() };
}

function validateBetAmount(betAmount) {
  if (!betAmount) return { valid: false, error: 'Bet amount is required' };
  let betAmountBigInt;
  try {
    betAmountBigInt = BigInt(betAmount);
  } catch (e) {
    return { valid: false, error: 'Invalid bet amount format' };
  }
  const MIN_BET_WEI = BigInt('100000000000000');
  if (betAmountBigInt < MIN_BET_WEI) {
    return { valid: false, error: `Bet amount must be at least 0.0001 SOMI (${MIN_BET_WEI.toString()} wei)` };
  }
  const MAX_BET_WEI = BigInt('10000000000000000000');
  if (betAmountBigInt > MAX_BET_WEI) {
    return { valid: false, error: 'Bet amount exceeds maximum limit of 10 SOMI' };
  }
  return { valid: true };
}

function validatePlayerAddress(game, playerAddress) {
  if (!playerAddress) return { valid: false, error: 'Player address required' };
  const gamePlayer = game.playerAddress?.toLowerCase();
  const requestPlayer = playerAddress.toLowerCase();
  if (gamePlayer !== requestPlayer) {
    return { valid: false, error: 'Unauthorized: Game does not belong to this player' };
  }
  return { valid: true };
}


export async function create(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { betAmount, rowConfigs } = req.body;
    if (!playerAddress || !betAmount) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const betValidation = validateBetAmount(betAmount);
    if (!betValidation.valid) {
      return res.status(400).json({ error: betValidation.error });
    }

    const maxBetValidation = await validateMaxBet(betAmount);
    if (!maxBetValidation.valid) {
      return res.status(400).json({
        error: maxBetValidation.error,
        maxBet: maxBetValidation.maxBet,
        potSize: maxBetValidation.potSize,
      });
    }

    const preliminaryGameId = generateUuid();
    const seed = generateGameSeed();
    let finalRowConfigs;
    if (rowConfigs && Array.isArray(rowConfigs) && rowConfigs.length > 0) {
      if (rowConfigs.length !== 25) {
        return res.status(400).json({ error: 'rowConfigs must have exactly 25 rows' });
      }
      finalRowConfigs = rowConfigs.map(r => {
        const tiles = Number(r.tiles ?? r);
        if (!Number.isInteger(tiles) || tiles < 2 || tiles > 7) {
          return null;
        }
        return { tiles };
      });
      if (finalRowConfigs.includes(null)) {
        return res.status(400).json({ error: 'Each row must have 2-7 tiles' });
      }
    } else {
      finalRowConfigs = generateRandomRowConfigs(25);
    }

    const algoVersion = 'v1';
    const baseGameConfig = createGameConfig(finalRowConfigs);
    const deathTiles = generateAllDeathTiles(seed, finalRowConfigs);
    const gameConfigCompact = toCompactGameConfig(finalRowConfigs);

    const gameData = {
      version: algoVersion,
      rows: finalRowConfigs.map((config, index) => ({
        tiles: config.tiles,
        deathTileIndex: deathTiles[index].position,
        multiplier: baseGameConfig.rows[index].multiplier,
      })),
      seed: seed,
    };

    const gameSeedHash = ethers.keccak256(
      ethers.toUtf8Bytes(JSON.stringify(gameData))
    );

    const deadline = Math.floor(Date.now() / 1000) + (SIGNATURE_DEADLINE_MINUTES * 60);
    let serverSignature = '0x';
    if (signer) {
      serverSignature = await createGameCreationSignature(
        signer,
        MESSAGE_PREFIX,
        preliminaryGameId,
        gameSeedHash,
        algoVersion,
        gameConfigCompact,
        playerAddress,
        betAmount,
        deadline
      );
    }

    const gameRecord = {
      preliminaryGameId,
      seed,
      algoVersion,
      gameConfig: gameConfigCompact,
      rowConfigs: finalRowConfigs,
      deathTiles,
      playerAddress: playerAddress.toLowerCase(),
      betAmount,
      createdAt: Date.now(),
      currentRow: 0,
      selectedTiles: [],
      isGameOver: false,
      confirmed: false,
    };
    saveGameToMemory(preliminaryGameId, gameRecord);

    res.json({
      preliminaryGameId,
      gameSeedHash,
      algoVersion,
      gameConfig: gameConfigCompact,
      rows: baseGameConfig.rows,
      serverSignature,
      deadline,
      commitmentHash: createCommitmentHash(algoVersion, finalRowConfigs, seed),
      betAmount: betAmount,
    });
  } catch (error) {
    console.error('VoidRun create error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * POST /api/game/voidrun/confirm
 * Called after on-chain tx is confirmed. Persists the game to Supabase.
 */
export async function confirmGame(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId, onChainGameId } = req.body;
    if (!preliminaryGameId || !onChainGameId) {
      return res.status(400).json({ error: 'Missing required fields (preliminaryGameId, onChainGameId)' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    if (game.confirmed) {
      return res.json({ success: true, message: 'Game already confirmed' });
    }
    //todo: verify onchain game id from blockchain 

    game.confirmed = true;
    game.onChainGameId = String(onChainGameId);
    await saveGameToStore(preliminaryGameId, game);

    return res.json({ success: true });
  } catch (error) {
    console.error('VoidRun confirmGame error:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function selectTile(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId } = req.body;
    const rowIndex = req.body.rowIndex !== undefined ? Number(req.body.rowIndex) : undefined;
    const tileIndex = req.body.tileIndex !== undefined ? Number(req.body.tileIndex) : undefined;
    if (!preliminaryGameId || rowIndex === undefined || tileIndex === undefined || Number.isNaN(rowIndex) || Number.isNaN(tileIndex)) {
      console.warn('[VoidRun selectTile] Missing/invalid fields:', { preliminaryGameId: !!preliminaryGameId, rowIndex, tileIndex });
      return res.status(400).json({ error: 'Missing required fields (preliminaryGameId, rowIndex, tileIndex)' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) {
      console.warn('[VoidRun selectTile] Game not found:', preliminaryGameId);
      return res.status(404).json({ error: 'Game not found' });
    }

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    if (!game.confirmed) {
      return res.status(400).json({ error: 'Game not confirmed on-chain yet', reason: 'not_confirmed' });
    }

    if (game.isGameOver) {
      return res.status(400).json({ error: 'Game is already over', reason: 'game_over' });
    }

    const expectedRow = Number(game.currentRow) || 0;
    if (rowIndex !== expectedRow) {
      console.warn('[VoidRun selectTile] Row progression:', { expected: expectedRow, got: rowIndex });
      return res.status(400).json({
        error: `Invalid row progression. Expected row ${expectedRow}, got ${rowIndex}`,
        reason: 'row_progression',
        expectedRow,
        gotRowIndex: rowIndex,
      });
    }

    const rowConfigs = parseGameConfigToRowConfigs(game.gameConfig);
    if (!Array.isArray(rowConfigs) || rowConfigs.length === 0 || rowIndex >= rowConfigs.length) {
      return res.status(400).json({
        error: 'Invalid row index',
        reason: 'row_index',
        rowConfigsLength: rowConfigs?.length ?? 0,
      });
    }

    const rowConfig = rowConfigs[rowIndex];
    const totalTiles = typeof rowConfig?.tiles === 'number' ? rowConfig.tiles : Number(rowConfig?.tiles) || 2;
    if (tileIndex >= totalTiles || tileIndex < 0) {
      return res.status(400).json({
        error: `Invalid tile index (row ${rowIndex}: 0-${totalTiles - 1})`,
        reason: 'tile_index',
        totalTiles,
      });
    }

    const deathRow = game.deathTiles?.[rowIndex];
    const deathTileIndex = deathRow && typeof deathRow.position !== 'undefined' ? Number(deathRow.position) : 0;
    const isDeathTile = tileIndex === deathTileIndex;

    const betAmountWei = BigInt(game.betAmount);

    let currentRowPayout = BigInt(0);
    if (!isDeathTile && rowIndex < rowConfigs.length) {
      const currentRowMultiplier = calculateRowMultiplier(rowIndex, rowConfigs);
      const multiplierBigInt = BigInt(Math.floor(currentRowMultiplier * 10000));
      currentRowPayout = (betAmountWei * multiplierBigInt) / BigInt(10000);
    }

    const currentRowPayoutValidation = await validateMaxPayout(currentRowPayout.toString());
    if (!currentRowPayoutValidation.valid && !isDeathTile) {
      return res.status(400).json({
        error: `Max payout limit reached! Completing this row would exceed the maximum payout. ${currentRowPayoutValidation.error}`,
        maxPayout: currentRowPayoutValidation.maxPayout,
        potSize: currentRowPayoutValidation.potSize,
        requiresCashOut: true,
        currentPayout: currentRowPayout.toString(),
      });
    }

    let nextRowPayout = BigInt(0);
    if (!isDeathTile) {
      const nextRowIndex = rowIndex + 1;
      if (nextRowIndex < rowConfigs.length) {
        const nextRowMultiplier = calculateRowMultiplier(nextRowIndex, rowConfigs);
        const multiplierBigInt = BigInt(Math.floor(nextRowMultiplier * 10000));
        nextRowPayout = (betAmountWei * multiplierBigInt) / BigInt(10000);
      }
    }

    const nextRowPayoutValidation = await validateMaxPayout(nextRowPayout.toString());

    if (isDeathTile) {
      game.isGameOver = true;
    } else {
      game.currentRow = rowIndex + 1;
      game.selectedTiles.push({ row: rowIndex, tile: tileIndex });
    }
    await saveGameToStore(preliminaryGameId, game);

    res.json({
      isDeathTile,
      deathTileIndex,
      survived: !isDeathTile,
      maxPayout: currentRowPayoutValidation.maxPayout || null,
      potSize: currentRowPayoutValidation.potSize || null,
      currentPayout: currentRowPayout.toString(),
      nextRowPayout: nextRowPayout.toString(),
      nextRowExceedsLimit: !nextRowPayoutValidation.valid && nextRowPayout > BigInt(0),
    });
  } catch (error) {
    console.error('VoidRun selectTile error:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function cashout(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { onChainGameId, payoutAmount, gameState, preliminaryGameId } = req.body;
    if (!onChainGameId || !payoutAmount || !gameState || !preliminaryGameId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    let parsedGameState;
    try {
      parsedGameState = JSON.parse(gameState);
    } catch (e) {
      return res.status(400).json({ error: 'Invalid gameState JSON' });
    }

    if (parsedGameState.currentRow !== game.currentRow) {
      return res.status(400).json({
        error: `Game state mismatch. Expected row ${game.currentRow}, got ${parsedGameState.currentRow}`,
      });
    }

    // Normalize selected tiles from client: support either [tileIndex, ...] or [{row, tile}, ...]
    const clientSelectedRaw = Array.isArray(parsedGameState.selectedTiles) ? parsedGameState.selectedTiles : [];
    const clientSelected = clientSelectedRaw.map((s, idx) => {
      if (s !== null && typeof s === 'object' && 'tile' in s) {
        return { row: Number(s.row ?? idx), tile: Number(s.tile ?? 0) };
      }
      return { row: idx, tile: Number(s ?? 0) };
    }).filter(s => Number.isFinite(s.row) && Number.isFinite(s.tile));

    if (clientSelected.length !== (Array.isArray(game.selectedTiles) ? game.selectedTiles.length : 0)) {
      return res.status(400).json({ error: 'Selected tiles mismatch' });
    }

    for (let i = 0; i < game.selectedTiles.length; i++) {
      const expected = game.selectedTiles[i];
      const provided = clientSelected[i];
      if (!provided || Number(provided.tile) !== Number(expected.tile) || Number(provided.row) !== Number(expected.row)) {
        return res.status(400).json({ error: 'Selected tiles mismatch' });
      }
    }

    const betAmountWei = BigInt(game.betAmount);
    const rowConfigs = parseGameConfigToRowConfigs(game.gameConfig);
    let calculatedMultiplier;
    if (game.currentRow === 0) {
      calculatedMultiplier = 1.0;
    } else {
      const lastCompletedRowIndex = game.currentRow - 1;
      calculatedMultiplier = rowConfigs.length > lastCompletedRowIndex
        ? calculateRowMultiplier(lastCompletedRowIndex, rowConfigs)
        : 1.0;
    }

    const multiplierBigInt = BigInt(Math.floor(calculatedMultiplier * 10000));
    const calculatedPayoutAmount = (betAmountWei * multiplierBigInt) / BigInt(10000);

    const requestedPayoutAmount = BigInt(payoutAmount);
    if (calculatedPayoutAmount !== requestedPayoutAmount) {
      return res.status(400).json({
        error: `Payout amount mismatch. Expected ${calculatedPayoutAmount.toString()}, got ${requestedPayoutAmount.toString()}`,
      });
    }

    const maxPayoutValidation = await validateMaxPayout(calculatedPayoutAmount.toString());
    if (!maxPayoutValidation.valid) {
      return res.status(400).json({
        error: maxPayoutValidation.error,
        maxPayout: maxPayoutValidation.maxPayout,
        potSize: maxPayoutValidation.potSize,
      });
    }

    const deadline = Math.floor(Date.now() / 1000) + (SIGNATURE_DEADLINE_MINUTES * 60);
    let serverSignature = '0x';
    if (signer) {
      serverSignature = await createCashOutSignature(
        signer,
        MESSAGE_PREFIX,
        onChainGameId,
        calculatedPayoutAmount.toString(),
        gameState,
        game.seed,
        deadline
      );
    }

    game.isGameOver = true;
    await saveGameToStore(preliminaryGameId, game);

    await saveResultToStore({
      playerAddress: game.playerAddress,
      payoutAmount: calculatedPayoutAmount.toString(),
      betAmount: String(game.betAmount ?? '0'),
      multiplier: calculatedMultiplier,
      onChainGameId: String(onChainGameId),
      preliminaryGameId,
      status: 'won',
    });

    // Log quest activity for user (game play)
    try {
      await QuestActivity.logActivity(game.playerAddress, 'game_play', {
        gameType: 'voidrun',
        outcome: 'win',
        multiplier: calculatedMultiplier,
        payoutAmount: calculatedPayoutAmount.toString(),
        onChainGameId: String(onChainGameId),
        preliminaryGameId,
      });
    } catch (e) {
      console.warn('[VoidRun] failed to log quest activity for cashout:', e?.message || e);
    }

    // Update gamesPlayed stat + XP server-side; return updated profile for UI
    let updatedUser = null;
    try {
      const user = await User.findByAddress(game.playerAddress);
      if (user) {
        await user.updateStat('gamesPlayed', 1);
        await user.addXP(100);
        updatedUser = user;
      }
    } catch (e) {
      console.warn('[VoidRun] failed to update stats/XP (win):', e?.message || e);
    }

    games.delete(preliminaryGameId);

    res.json({
      serverSignature,
      deadline,
      gameSeed: game.seed,
      calculatedPayoutAmount: calculatedPayoutAmount.toString(),
      ...(updatedUser && { xp: updatedUser.xp, level: updatedUser.level, stats: updatedUser.stats, xpGranted: 100 }),
    });
  } catch (error) {
    console.error('VoidRun cashout error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * POST /api/game/voidrun/abandon
 * Mark a stale game (never paid on-chain) as abandoned so it doesn't block new games.
 */
export async function abandonGame(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId } = req.body;
    if (!preliminaryGameId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    if (game.isGameOver) {
      return res.json({ success: true, message: 'Game already over' });
    }

    // Only allow abandoning games at row 0 with no moves
    if (game.currentRow !== 0 || (game.selectedTiles && game.selectedTiles.length > 0)) {
      return res.status(400).json({ error: 'Can only abandon games with no moves' });
    }

    game.isGameOver = true;
    await saveGameToStore(preliminaryGameId, game);

    games.delete(preliminaryGameId);

    return res.json({ success: true });
  } catch (error) {
    console.error('VoidRun abandonGame error:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function lose(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { onChainGameId, gameState, preliminaryGameId } = req.body;
    if (!onChainGameId || !gameState || !preliminaryGameId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    let parsedGameState;
    try {
      parsedGameState = JSON.parse(gameState);
    } catch (e) {
      return res.status(400).json({ error: 'Invalid gameState JSON' });
    }

    const isAbandonBeforeFirstMove = game.currentRow === 0 && (!parsedGameState.selectedTiles || parsedGameState.selectedTiles.length === 0);
    if (!game.isGameOver && !isAbandonBeforeFirstMove) {
      return res.status(400).json({ error: 'Game is not over yet' });
    }

    const deadline = Math.floor(Date.now() / 1000) + (SIGNATURE_DEADLINE_MINUTES * 60);
    let serverSignature = '0x';
    if (signer) {
      serverSignature = await createMarkGameAsLostSignature(
        signer,
        MESSAGE_PREFIX,
        onChainGameId,
        gameState,
        game.seed,
        deadline
      );
    }

    const rowConfigs = parseGameConfigToRowConfigs(game.gameConfig);
    let lostMultiplier = 0;
    if (game.currentRow > 0 && rowConfigs.length >= game.currentRow) {
      lostMultiplier = calculateRowMultiplier(game.currentRow - 1, rowConfigs);
    }
    await saveResultToStore({
      playerAddress: game.playerAddress,
      payoutAmount: '0',
      betAmount: String(game.betAmount ?? '0'),
      multiplier: lostMultiplier,
      onChainGameId: String(onChainGameId),
      preliminaryGameId,
      status: 'lost',
    });

    game.isGameOver = true;
    await saveGameToStore(preliminaryGameId, game);

    // Log quest activity for user (game play - lost)
    try {
      await QuestActivity.logActivity(game.playerAddress, 'game_play', {
        gameType: 'voidrun',
        outcome: 'lose',
        multiplier: lostMultiplier,
        payoutAmount: '0',
        onChainGameId: String(onChainGameId),
        preliminaryGameId,
      });
    } catch (e) {
      console.warn('[VoidRun] failed to log quest activity for lose:', e?.message || e);
    }

    // Update gamesPlayed stat + XP server-side; return updated profile for UI
    let updatedUser = null;
    try {
      const user = await User.findByAddress(game.playerAddress);
      if (user) {
        await user.updateStat('gamesPlayed', 1);
        await user.addXP(50);
        updatedUser = user;
      }
    } catch (e) {
      console.warn('[VoidRun] failed to update stats/XP (lose):', e?.message || e);
    }

    games.delete(preliminaryGameId);

    res.json({
      serverSignature,
      deadline,
      gameSeed: game.seed,
      ...(updatedUser && { xp: updatedUser.xp, level: updatedUser.level, stats: updatedUser.stats, xpGranted: 50 }),
    });
  } catch (error) {
    console.error('VoidRun lose error:', error);
    res.status(500).json({ error: error.message });
  }
}

export function shuffle(req, res) {
  try {
    const { numRows = 25 } = req.body;
    const rowConfigs = generateRandomRowConfigs(numRows);
    const baseGameConfig = createGameConfig(rowConfigs);
    const gameConfigCompact = toCompactGameConfig(rowConfigs);
    res.json({
      rowConfigs,
      gameConfig: gameConfigCompact,
      rows: baseGameConfig.rows,
    });
  } catch (error) {
    console.error('VoidRun shuffle error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Reshuffle path for an existing game (same bet, same on-chain game).
 * Only allowed at row 0 before any tile is selected. Updates backend store with new row config and death tiles (same seed).
 */
export async function reshuffle(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId } = req.body;
    if (!preliminaryGameId) {
      return res.status(400).json({ error: 'Missing required fields (preliminaryGameId)' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    if (game.currentRow !== 0) {
      return res.status(400).json({ error: 'Reshuffle only allowed before first tile selection' });
    }
    const selectedCount = Array.isArray(game.selectedTiles) ? game.selectedTiles.length : 0;
    if (selectedCount > 0) {
      return res.status(400).json({ error: 'Reshuffle only allowed before first tile selection' });
    }
    if (game.isGameOver) {
      return res.status(400).json({ error: 'Game is already over' });
    }

    const numRows = Array.isArray(game.rowConfigs) ? game.rowConfigs.length : 25;
    const finalRowConfigs = generateRandomRowConfigs(numRows);
    const deathTiles = generateAllDeathTiles(game.seed, finalRowConfigs);
    const baseGameConfig = createGameConfig(finalRowConfigs);
    const gameConfigCompact = toCompactGameConfig(finalRowConfigs);

    game.gameConfig = gameConfigCompact;
    game.rowConfigs = finalRowConfigs;
    game.deathTiles = deathTiles;
    await saveGameToStore(preliminaryGameId, game);

    res.json({
      gameConfig: gameConfigCompact,
      rowConfigs: finalRowConfigs,
      rows: baseGameConfig.rows,
    });
  } catch (error) {
    console.error('VoidRun reshuffle error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Get the most recent game for a player (for resume / last-game result).
 * GET /last-game?playerAddress=0x...
 * Returns { game: null } if none, or { game: { ...game, rows, outcome?, multiplier?, payoutAmount? } }.
 */
export async function getLastGame(req, res) {
  try {
    const playerAddress = req.user.walletAddress.toLowerCase();
    if (!playerAddress) {
      return res.status(400).json({ error: 'Authentication required' });
    }

    if (!USE_SUPABASE || !supabase) {
      return res.json({ game: null });
    }

    // Priority: return the most recent IN-PROGRESS game first
    // Exclude stale games: row 0 with no moves created more than 10 minutes ago
    const { data: activeRows } = await supabase
      .from(VOIDRUN_TABLE)
      .select('*')
      .eq('player_address', playerAddress)
      .eq('is_game_over', false)
      .order('created_at', { ascending: false })
      .limit(5);

    const staleThreshold = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    // Games must be confirmed on-chain within SIGNATURE_DEADLINE_MINUTES after creation.
    const deadlineMs = SIGNATURE_DEADLINE_MINUTES * 60 * 1000;
    let row = null;
    for (const r of (activeRows || [])) {
      // If a game was never confirmed on-chain and its deadline passed -> mark timeout
      try {
        const createdAtMs = new Date(r.created_at).getTime() || 0;
        const isConfirmed = !!r.confirmed;
        if (!isConfirmed && createdAtMs > 0 && (Date.now() > (createdAtMs + deadlineMs))) {
          try {
            await supabase.from(VOIDRUN_RESULTS_TABLE).insert({
              preliminary_game_id: r.preliminary_game_id,
              player_address: r.player_address,
              payout_amount: '0',
              bet_amount: r.bet_amount || '0',
              multiplier: 0,
              status: 'timeout',
              on_chain_game_id: r.on_chain_game_id || 'timeout',
            });
          } catch (e) {
            console.warn('[VoidRun] Failed to insert timeout result:', e?.message || e);
          }
          await supabase.from(VOIDRUN_TABLE).update({ is_game_over: true }).eq('id', r.id);
          continue;
        }
      } catch (e) {
        // ignore per-row checks
      }
      let hasMoves = false;
      try { hasMoves = r.selected_tiles ? JSON.parse(r.selected_tiles).length > 0 : false; } catch { hasMoves = false; }
      const isAtRow0 = (r.current_row ?? 0) === 0;
      const isOld = r.created_at < staleThreshold;
      if (isAtRow0 && !hasMoves && isOld) {
        // Auto-abandon stale game
        await supabase.from(VOIDRUN_TABLE).update({ is_game_over: true }).eq('id', r.id);
        continue;
      }
      row = r;
      break;
    }

    // If no active game, return the most recent finished game
    if (!row) {
      const { data: lastRow, error } = await supabase
        .from(VOIDRUN_TABLE)
        .select('*')
        .eq('player_address', playerAddress)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        console.warn('[VoidRun] getLastGame query failed:', error.message);
        return res.json({ game: null });
      }
      if (!lastRow) {
        return res.json({ game: null });
      }

      const game = rowToGame(lastRow);
      const baseGameConfig = createGameConfig(game.rowConfigs);
      const payload = { ...sanitizeGameForClient(game), rows: baseGameConfig.rows };

      if (game.isGameOver) {
        const { data: resultRow } = await supabase
          .from(VOIDRUN_RESULTS_TABLE)
          .select('status, multiplier, payout_amount')
          .eq('preliminary_game_id', game.preliminaryGameId)
          .limit(1)
          .maybeSingle();
        if (resultRow) {
          payload.outcome = resultRow.status;
          payload.multiplier = resultRow.multiplier != null ? Number(resultRow.multiplier) : undefined;
          payload.payoutAmount = resultRow.payout_amount || undefined;
        }
      }

      return res.json({ game: payload });
    }

    const game = rowToGame(row);
    const baseGameConfig = createGameConfig(game.rowConfigs);
    const payload = { ...sanitizeGameForClient(game), rows: baseGameConfig.rows };

    return res.json({ game: payload });
  } catch (error) {
    console.error('VoidRun getLastGame error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Get recent games for a player
 * GET /api/game/voidrun/games?playerAddress=0x...&limit=20
 */
export async function getGamesByPlayer(req, res) {
  try {
    const playerAddress = req.user.walletAddress.toLowerCase();
    const limit = Math.min(Number(req.query.limit) || 50, 500);
    if (!playerAddress) {
      return res.status(400).json({ error: 'Authentication required' });
    }

    if (!USE_SUPABASE || !supabase) {
      return res.json({ games: [] });
    }

    const { data: rows, error } = await supabase
      .from(VOIDRUN_TABLE)
      .select('*')
      .eq('player_address', playerAddress)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[VoidRun] getGamesByPlayer query failed:', error.message);
      return res.status(500).json({ games: [] });
    }

    // Post-process rows: detect unconfirmed games past deadline and mark them timeout
    const deadlineMs = SIGNATURE_DEADLINE_MINUTES * 60 * 1000;
    for (const r of (rows || [])) {
      try {
        const createdAtMs = new Date(r.created_at).getTime() || 0;
        const isConfirmed = !!r.confirmed;
        if (!isConfirmed && !r.is_game_over && createdAtMs > 0 && (Date.now() > (createdAtMs + deadlineMs))) {
          try {
            await supabase.from(VOIDRUN_RESULTS_TABLE).insert({
              preliminary_game_id: r.preliminary_game_id,
              player_address: r.player_address,
              payout_amount: '0',
              bet_amount: r.bet_amount || '0',
              multiplier: 0,
              status: 'timeout',
              on_chain_game_id: r.on_chain_game_id || 'timeout',
            });
          } catch (e) {
            console.warn('[VoidRun] Failed to insert timeout result (batch):', e?.message || e);
          }
          await supabase.from(VOIDRUN_TABLE).update({ is_game_over: true }).eq('id', r.id);
          r.is_game_over = true;
        }
      } catch (e) {
        // ignore per-row failures
      }
    }

    // Fetch related results in batch to attach payout/outcome where available
    const prelimIds = (rows || []).map(r => r.preliminary_game_id).filter(Boolean);
    let resultsMap = {};
    if (prelimIds.length > 0 && USE_SUPABASE && supabase) {
      try {
        const { data: results } = await supabase
          .from(VOIDRUN_RESULTS_TABLE)
          .select('preliminary_game_id, status, multiplier, payout_amount, on_chain_game_id')
          .in('preliminary_game_id', prelimIds);
        (results || []).forEach(r => {
          resultsMap[r.preliminary_game_id] = r;
        });
      } catch (e) {
        console.warn('[VoidRun] getGamesByPlayer results fetch failed:', e.message);
      }
    }

    const games = (rows || []).map((row) => {
      const game = rowToGame(row);
      const baseGameConfig = createGameConfig(game.rowConfigs || []);
      const resRow = resultsMap[row.preliminary_game_id] || null;
      return {
        ...sanitizeGameForClient(game),
        rows: baseGameConfig.rows,
        createdAt: row.created_at,
        outcome: resRow ? resRow.status : undefined,
        multiplier: resRow && resRow.multiplier != null ? Number(resRow.multiplier) : undefined,
        payoutAmount: resRow ? resRow.payout_amount : undefined,
        onChainGameId: resRow ? resRow.on_chain_game_id : undefined,
      };
    });

    return res.json({ games, total: games.length });
  } catch (error) {
    console.error('VoidRun getGamesByPlayer error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Get game by preliminaryGameId
 * GET /api/game/voidrun/game/:id
 */
export async function getGameById(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const preliminaryGameId = req.params.id;
    if (!preliminaryGameId) return res.status(400).json({ error: 'Missing game id' });

    const gameRow = await getGameFromStore(preliminaryGameId);
    if (!gameRow) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(gameRow, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    const baseGameConfig = createGameConfig(gameRow.rowConfigs);
    const payload = {
      ...sanitizeGameForClient(gameRow),
      rows: baseGameConfig.rows,
    };

    if (gameRow.isGameOver) {
      if (USE_SUPABASE && supabase) {
        const { data: resultRow } = await supabase
          .from(VOIDRUN_RESULTS_TABLE)
          .select('status, multiplier, payout_amount')
          .eq('preliminary_game_id', gameRow.preliminaryGameId)
          .limit(1)
          .maybeSingle();
        if (resultRow) {
          payload.outcome = resultRow.status;
          payload.multiplier = resultRow.multiplier != null ? Number(resultRow.multiplier) : undefined;
          payload.payoutAmount = resultRow.payout_amount || undefined;
        }
      }
    }

    return res.json({ game: payload });
  } catch (error) {
    console.error('VoidRun getGameById error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Returns death tile positions ONLY when the game is already over (lost).
 * Never called at create time; frontend may call this after player hits a death tile to reveal the board.
 */
export async function getAllDeathTiles(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId } = req.body;
    if (!preliminaryGameId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const game = await getGameFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });

    const authCheck = validatePlayerAddress(game, playerAddress);
    if (!authCheck.valid) return res.status(403).json({ error: authCheck.error });

    if (!game.isGameOver) {
      return res.status(400).json({ error: 'Game is not over yet' });
    }

    const deathTilesMap = {};
    game.deathTiles.forEach((deathTile, index) => {
      deathTilesMap[index] = deathTile.position;
    });

    res.json({ deathTiles: deathTilesMap });
  } catch (error) {
    console.error('VoidRun getAllDeathTiles error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Compute period date filter boundaries.
 * Daily = current calendar day in UTC (e.g. 8 Mar 2026 00:00–23:59 UTC).
 * Weekly = rolling last 7 days.
 * Returns { startDate, endDate?, period, rangeLabel } or null for 'all'.
 */
function getPeriodFilter(period) {
  const now = new Date();
  if (period === 'daily') {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const d = now.getUTCDate();
    const start = new Date(Date.UTC(y, m, d));
    const end = new Date(Date.UTC(y, m, d + 1));
    const rangeLabel = `${d} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][m]} ${y} (UTC)`;
    return { startDate: start.toISOString(), endDate: end.toISOString(), period, rangeLabel };
  }
  if (period === 'weekly') {
    const start = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    return { startDate: start.toISOString(), period, rangeLabel: 'Last 7 days' };
  }
  return null;
}

/**
 * Leaderboard: top wins by payout amount, or by net profit per player (?by=player).
 * Net profit = total payout (won) - total bet lost (lost). Only players with net > 0 are listed.
 * period=daily|weekly|all (default: all).
 */
export async function getLeaderboard(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const byPlayer = req.query.by === 'player';
    const rawPeriod = (req.query.period || 'all').toLowerCase();
    const period = ['daily', 'weekly'].includes(rawPeriod) ? rawPeriod : 'all';
    const pf = getPeriodFilter(period);
    const rangeLabel = pf ? pf.rangeLabel : 'All time';
    if (process.env.NODE_ENV !== 'production' && pf) {
      console.log('[VoidRun] Leaderboard period=', period, 'filter=', pf.startDate, pf.endDate ?? '(no end)');
    }

    if (!USE_SUPABASE || !supabase) {
      return res.json({ entries: [], total: 0, period, rangeLabel });
    }

    if (byPlayer) {
      let query = supabase
        .from(VOIDRUN_RESULTS_TABLE)
        .select('player_address, status, payout_amount, bet_amount, created_at')
        .order('created_at', { ascending: false })
        .limit(5000);
      if (pf) {
        query = query.gte('created_at', pf.startDate);
        if (pf.endDate) query = query.lt('created_at', pf.endDate);
      }
      const { data: rows, error } = await query;
      if (error) {
        console.warn('[VoidRun] Leaderboard query failed:', error.message);
        return res.json({ entries: [], total: 0, period, rangeLabel });
      }
      const byAddress = {};
      for (const row of rows || []) {
        const addr = (row.player_address || '').toLowerCase();
        if (!addr) continue;
        if (!byAddress[addr]) {
          byAddress[addr] = { playerAddress: addr, profitFromWins: BigInt(0), totalLost: BigInt(0), gamesWon: 0 };
        }
        const betWei = BigInt(row.bet_amount || '0');
        const payoutWei = BigInt(row.payout_amount || '0');
        if (row.status === 'won') {
          // Win: profit for this game = payout - bet
          byAddress[addr].profitFromWins += payoutWei - betWei;
          byAddress[addr].gamesWon += 1;
        } else {
          // Lose: loss = bet amount (subtracted from net)
          byAddress[addr].totalLost += betWei;
        }
      }
      // Net = (profit from wins) - (lost bets)
      const withNet = Object.values(byAddress).map((r) => ({ ...r, netWei: r.profitFromWins - r.totalLost }));
      const fullSorted = withNet.sort((a, b) => (a.netWei > b.netWei ? -1 : a.netWei < b.netWei ? 1 : 0));
      const topEntries = fullSorted.filter((r) => r.netWei > 0n).slice(0, limit);
      const domainMap = await User.getDomainsByAddresses(topEntries.map((r) => r.playerAddress));

      let me = null;
      const meAddress = typeof req.query.me === 'string' ? req.query.me.trim().toLowerCase() : null;
      if (meAddress) {
        const meData = fullSorted.find((r) => r.playerAddress === meAddress);
        if (meData) {
          const meRank = fullSorted.indexOf(meData) + 1;
          const meDomainMap = await User.getDomainsByAddresses([meData.playerAddress]);
          me = {
            rank: meRank,
            playerAddress: meData.playerAddress,
            domainName: meDomainMap[meData.playerAddress] || null,
            netProfitWei: meData.netWei.toString(),
            netProfitEth: ethers.formatEther(meData.netWei),
            gamesWon: meData.gamesWon,
          };
        }
      }

      const entries = topEntries.map((row, i) => ({
        rank: i + 1,
        playerAddress: row.playerAddress,
        domainName: domainMap[row.playerAddress] || null,
        netProfitWei: row.netWei.toString(),
        netProfitEth: ethers.formatEther(row.netWei),
        totalPayoutAmount: row.netWei.toString(),
        totalPayoutAmountEth: ethers.formatEther(row.netWei),
        gamesWon: row.gamesWon,
      }));
      return res.json({ entries, total: entries.length, period, rangeLabel, me: me || undefined });
    }

    let query = supabase
      .from(VOIDRUN_RESULTS_TABLE)
      .select('player_address, payout_amount, multiplier, on_chain_game_id, preliminary_game_id, created_at')
      .eq('status', 'won')
      .order('created_at', { ascending: false })
      .limit(500);
    if (pf) {
      query = query.gte('created_at', pf.startDate);
      if (pf.endDate) query = query.lt('created_at', pf.endDate);
    }
    const { data: rows, error } = await query;
    if (error) {
      console.warn('[VoidRun] Leaderboard query failed:', error.message);
      return res.json({ entries: [], total: 0, period, rangeLabel });
    }

    const sorted = (rows || []).sort((a, b) => {
      const pa = BigInt(a.payout_amount || '0');
      const pb = BigInt(b.payout_amount || '0');
      return pa > pb ? -1 : pa < pb ? 1 : 0;
    });
    const topRows = sorted.slice(0, limit);
    const domainMap2 = await User.getDomainsByAddresses(topRows.map(r => r.player_address));
    const entries = topRows.map((row, i) => ({
      rank: i + 1,
      playerAddress: row.player_address,
      domainName: domainMap2[(row.player_address || '').toLowerCase()] || null,
      payoutAmount: row.payout_amount,
      payoutAmountEth: ethers.formatEther(row.payout_amount || '0'),
      multiplier: Number(row.multiplier),
      onChainGameId: row.on_chain_game_id,
      createdAt: row.created_at,
    }));
    res.json({ entries, total: entries.length, period, rangeLabel });
  } catch (error) {
    console.error('VoidRun getLeaderboard error:', error);
    res.status(500).json({ error: error.message });
  }
}

export async function getPotLimits(req, res) {
  try {
    const potSize = await getPotSize();
    let maxBet = (potSize * BigInt(MAX_BET_PERCENTAGE)) / BigInt(100);
    if (maxBet < MIN_MAX_BET_WEI) maxBet = MIN_MAX_BET_WEI;
    let maxPayout = (potSize * BigInt(MAX_PAYOUT_PERCENTAGE)) / BigInt(100);
    if (maxPayout < MIN_MAX_PAYOUT_WEI) maxPayout = MIN_MAX_PAYOUT_WEI;

    res.json({
      potSize: potSize.toString(),
      potSizeEth: ethers.formatEther(potSize),
      maxBet: maxBet.toString(),
      maxBetEth: ethers.formatEther(maxBet),
      maxPayout: maxPayout.toString(),
      maxPayoutEth: ethers.formatEther(maxPayout),
      maxBetPercentage: MAX_BET_PERCENTAGE,
      maxPayoutPercentage: MAX_PAYOUT_PERCENTAGE,
    });
  } catch (error) {
    console.error('VoidRun getPotLimits error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
