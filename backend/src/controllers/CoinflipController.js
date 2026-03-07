/**
 * Coinflip Controller
 * Simple coin flip (Heads or Tails) game using the VoidRun contract for on-chain settlement.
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
import { supabase } from '../config/supabase.js';
import { QuestActivity } from '../models/QuestActivity.js';
import { User } from '../models/User.js';

const USE_SUPABASE = !!process.env.SUPABASE_URL;
const COINFLIP_RESULTS_TABLE = 'coinflip_results';

const MESSAGE_PREFIX = process.env.VOIDRUN_MESSAGE_PREFIX || 'VoidRun';
const SIGNATURE_DEADLINE_MINUTES = 10;

// House percent for coinflip (e.g. 5 for 5%)
const COINFLIP_HOUSE_PERCENT = Number(process.env.COINFLIP_HOUSE_PERCENT || '5');

// Max bet = 2.5% of pot so that max payout (win) stays ≤ 5% of pot
const COINFLIP_MAX_BET_PERCENT = 2.5;

const CONTRACT_ADDRESS = process.env.VOIDRUN_CONTRACT_ADDRESS || '0x374c61Ad0d0597443c3866ad19441499Fb25Bc4d';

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

async function getPotSize() {
  if (!CONTRACT_ADDRESS || !provider) return BigInt(0);
  try {
    return await provider.getBalance(CONTRACT_ADDRESS);
  } catch (err) {
    console.error('Coinflip getPotSize error:', err);
    return BigInt(0);
  }
}

// In-memory cache for coinflip previews (fallback if Supabase not configured)
const coinGames = new Map();

async function getCoinflipFromStore(preliminaryGameId) {
  let game = coinGames.get(preliminaryGameId);
  if (game) return game;
  if (USE_SUPABASE && supabase) {
    try {
      const { data, error } = await supabase.from('coinflip_games').select('*').eq('preliminary_game_id', preliminaryGameId).single();
      if (!error && data) {
        game = {
          preliminaryGameId: data.preliminary_game_id,
          seed: data.seed,
          playerAddress: data.player_address,
          betAmount: data.bet_amount,
          choice: data.choice,
          createdAt: data.created_at,
        };
        coinGames.set(preliminaryGameId, game);
        return game;
      }
    } catch (e) {
      console.warn('[Coinflip] Supabase getGame failed:', e.message);
    }
  }
  return null;
}

function saveCoinflipToMemory(preliminaryGameId, game) {
  coinGames.set(preliminaryGameId, game);
}

async function saveCoinflipToStore(preliminaryGameId, game) {
  coinGames.set(preliminaryGameId, game);
  if (USE_SUPABASE && supabase) {
    try {
      await supabase.from('coinflip_games').upsert({
        preliminary_game_id: preliminaryGameId,
        seed: game.seed,
        player_address: game.playerAddress,
        bet_amount: game.betAmount,
        choice: game.choice,
        created_at: game.createdAt || Date.now(),
      }, { onConflict: 'preliminary_game_id' });
    } catch (e) {
      console.warn('[Coinflip] Supabase saveGame failed:', e.message);
    }
  }
}

function generateUuid() {
  return crypto.randomBytes(12).toString('hex');
}

/**
 * POST /create
 * body: { playerAddress, betAmount (wei as string), choice: 'HEADS' | 'TAILS' }
 */
export async function create(req, res) {
  try {
    const playerAddress = req.user.walletAddress;
    const { betAmount, choice } = req.body;
    if (!playerAddress || !betAmount || !choice) {
      return res.status(400).json({ error: 'Missing required fields (betAmount, choice)' });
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
    const minBet = ethers.parseEther('0.1');
    if (betBig < BigInt(minBet)) {
      return res.status(400).json({ error: 'Minimum bet is 0.1 SOMI' });
    }

    const potSize = await getPotSize();
    const maxBetWei = (potSize * BigInt(Math.floor(COINFLIP_MAX_BET_PERCENT * 10))) / BigInt(1000);
    if (maxBetWei > BigInt(0) && betBig > maxBetWei) {
      return res.status(400).json({
        error: `Bet exceeds maximum. Max bet is ${ethers.formatEther(maxBetWei)} SOMI (${COINFLIP_MAX_BET_PERCENT}% of pot: ${ethers.formatEther(potSize)} SOMI)`,
        maxBet: maxBetWei.toString(),
        potSize: potSize.toString(),
      });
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

    // Save minimal game record for later resolution (persist)
    const gameRecord = {
      preliminaryGameId,
      seed,
      playerAddress: playerAddress.toLowerCase(),
      betAmount,
      choice: normalizedChoice,
      createdAt: Date.now(),
    };
    saveCoinflipToMemory(preliminaryGameId, gameRecord);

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
    const playerAddress = req.user.walletAddress;
    const { preliminaryGameId, onChainGameId } = req.body;
    if (!preliminaryGameId || !onChainGameId) {
      return res.status(400).json({ error: 'Missing required fields (preliminaryGameId, onChainGameId)' });
    }
    const game = await getCoinflipFromStore(preliminaryGameId);
    if (!game) return res.status(404).json({ error: 'Game not found' });
    if (game.playerAddress !== playerAddress.toLowerCase()) {
      return res.status(403).json({ error: 'Player mismatch' });
    }

    await saveCoinflipToStore(preliminaryGameId, game);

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
      // Persist result and remove from store
      if (USE_SUPABASE && supabase) {
        try {
          await supabase.from('coinflip_results').insert({
            preliminary_game_id: preliminaryGameId,
            player_address: game.playerAddress,
            bet_amount: game.betAmount,
            payout_amount: payoutAmount.toString(),
            result: result,
            created_at: Date.now(),
          });
        } catch (e) {
          console.warn('[Coinflip] Supabase saveResult failed:', e.message);
        }
      }
      coinGames.delete(preliminaryGameId);

      try {
        await QuestActivity.logActivity(game.playerAddress, 'game_play', {
          gameType: 'coinflip',
          outcome: 'win',
          result,
          payoutAmount: payoutAmount.toString(),
          betAmount: game.betAmount,
          preliminaryGameId,
          onChainGameId: String(onChainGameId),
        });
      } catch (e) {
        console.warn('[Coinflip] failed to log quest activity (win):', e?.message || e);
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
        console.warn('[Coinflip] failed to update stats/XP (win):', e?.message || e);
      }

      return res.json({
        won: true,
        payoutAmount: payoutAmount.toString(),
        gameState,
        gameSeed,
        deadline,
        serverSignature,
        ...(updatedUser && { xp: updatedUser.xp, level: updatedUser.level, stats: updatedUser.stats, xpGranted: 100 }),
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
      if (USE_SUPABASE && supabase) {
        try {
          await supabase.from('coinflip_results').insert({
            preliminary_game_id: preliminaryGameId,
            player_address: game.playerAddress,
            bet_amount: game.betAmount,
            payout_amount: '0',
            result: result,
            created_at: Date.now(),
          });
        } catch (e) {
          console.warn('[Coinflip] Supabase saveResult failed:', e.message);
        }
      }
      coinGames.delete(preliminaryGameId);

      try {
        await QuestActivity.logActivity(game.playerAddress, 'game_play', {
          gameType: 'coinflip',
          outcome: 'lose',
          result,
          payoutAmount: '0',
          betAmount: game.betAmount,
          preliminaryGameId,
          onChainGameId: String(onChainGameId),
        });
      } catch (e) {
        console.warn('[Coinflip] failed to log quest activity (lose):', e?.message || e);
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
        console.warn('[Coinflip] failed to update stats/XP (lose):', e?.message || e);
      }

      return res.json({
        won: false,
        gameState,
        gameSeed,
        deadline,
        serverSignature,
        ...(updatedUser && { xp: updatedUser.xp, level: updatedUser.level, stats: updatedUser.stats, xpGranted: 50 }),
      });
    }
  } catch (error) {
    console.error('Coinflip resolve error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/game/coinflip/results/:address
 * Returns recent coinflip results for a player (if Supabase configured).
 */
export async function getResultsByPlayer(req, res) {
  try {
    const address = req.user.walletAddress.toLowerCase();
    if (!address) return res.status(400).json({ error: 'Authentication required' });

    if (!USE_SUPABASE || !supabase) {
      return res.json({ results: [] });
    }

    const limit = Math.min(Number(req.query.limit) || 50, 500);
    const { data: rows, error } = await supabase
      .from('coinflip_results')
      .select('preliminary_game_id, player_address, bet_amount, payout_amount, result, created_at')
      .eq('player_address', address)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[Coinflip] getResultsByPlayer failed:', error.message);
      return res.status(500).json({ results: [] });
    }

    return res.json({ results: rows || [] });
  } catch (error) {
    console.error('Coinflip getResultsByPlayer error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * Get game by preliminaryGameId
 * GET /api/game/coinflip/game/:id
 * Returns { game: null } or { game: { preliminaryGameId, playerAddress, betAmount, choice, createdAt, result?, payoutAmount? } }
 */
export async function getGameById(req, res) {
  try {
    const playerAddress = req.user.walletAddress.toLowerCase();
    const preliminaryGameId = req.params.id;
    if (!preliminaryGameId) return res.status(400).json({ error: 'Missing game id' });

    const game = await getCoinflipFromStore(preliminaryGameId);
    if (!game) {
      // If using Supabase, try to fetch from coinflip_games table
      if (USE_SUPABASE && supabase) {
        try {
          const { data, error } = await supabase.from('coinflip_games').select('*').eq('preliminary_game_id', preliminaryGameId).limit(1).maybeSingle();
          if (error) {
            console.warn('[Coinflip] getGameById supabase query failed:', error.message);
            return res.status(500).json({ error: 'Internal server error' });
          }
          if (!data) return res.status(404).json({ error: 'Game not found' });
          if (data.player_address !== playerAddress) {
            return res.status(403).json({ error: 'Game does not belong to this player' });
          }
          const row = data;
          const payload = {
            preliminaryGameId: row.preliminary_game_id,
            playerAddress: row.player_address,
            betAmount: row.bet_amount,
            choice: row.choice,
            createdAt: row.created_at,
          };
          // Try to fetch result if exists
          const { data: resultRow } = await supabase.from('coinflip_results').select('payout_amount, result, created_at').eq('preliminary_game_id', preliminaryGameId).limit(1).maybeSingle();
          if (resultRow) {
            payload.result = resultRow.result;
            payload.payoutAmount = resultRow.payout_amount;
            payload.resolvedAt = resultRow.created_at;
          }
          return res.json({ game: payload });
        } catch (e) {
          console.error('[Coinflip] getGameById error:', e);
          return res.status(500).json({ error: 'Internal server error' });
        }
      }
      return res.status(404).json({ error: 'Game not found' });
    }

    if (game.playerAddress !== playerAddress) {
      return res.status(403).json({ error: 'Game does not belong to this player' });
    }

    const payload = {
      preliminaryGameId: game.preliminaryGameId,
      playerAddress: game.playerAddress,
      betAmount: game.betAmount,
      choice: game.choice,
      createdAt: game.createdAt,
    };

    // If Supabase configured, try to attach result row
    if (USE_SUPABASE && supabase) {
      try {
        const { data: resultRow } = await supabase.from('coinflip_results').select('payout_amount, result, created_at').eq('preliminary_game_id', preliminaryGameId).limit(1).maybeSingle();
        if (resultRow) {
          payload.result = resultRow.result;
          payload.payoutAmount = resultRow.payout_amount;
          payload.resolvedAt = resultRow.created_at;
        }
      } catch (e) {
        console.warn('[Coinflip] getGameById result lookup failed:', e.message);
      }
    }

    return res.json({ game: payload });
  } catch (error) {
    console.error('Coinflip getGameById error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /api/game/coinflip/games?playerAddress=0x...&limit=50
 * Returns recent coinflip games merged with results (like VoidRun getGamesByPlayer).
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

    const { data: gameRows, error } = await supabase
      .from('coinflip_games')
      .select('*')
      .eq('player_address', playerAddress)
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.warn('[Coinflip] getGamesByPlayer query failed:', error.message);
      return res.status(500).json({ games: [] });
    }

    const prelimIds = (gameRows || []).map(r => r.preliminary_game_id).filter(Boolean);
    let resultsMap = {};
    if (prelimIds.length > 0) {
      try {
        const { data: results } = await supabase
          .from('coinflip_results')
          .select('preliminary_game_id, payout_amount, bet_amount, result, created_at')
          .in('preliminary_game_id', prelimIds);
        (results || []).forEach(r => {
          resultsMap[r.preliminary_game_id] = r;
        });
      } catch (e) {
        console.warn('[Coinflip] getGamesByPlayer results fetch failed:', e.message);
      }
    }

    const games = (gameRows || []).map((row) => {
      const resRow = resultsMap[row.preliminary_game_id] || null;
      const payoutAmount = resRow ? resRow.payout_amount : undefined;
      const outcome = resRow
        ? (payoutAmount && String(payoutAmount) !== '0' ? 'won' : 'lost')
        : undefined;
      return {
        preliminaryGameId: row.preliminary_game_id,
        playerAddress: row.player_address,
        betAmount: row.bet_amount,
        choice: row.choice,
        createdAt: row.created_at,
        result: resRow ? resRow.result : undefined,
        payoutAmount,
        outcome,
      };
    });

    return res.json({ games, total: games.length });
  } catch (error) {
    console.error('Coinflip getGamesByPlayer error:', error);
    res.status(500).json({ error: error.message });
  }
}

/**
 * GET /pot-limits
 * Returns pot size and max bet for Coin Flip (max bet = 2.5% of pot so max payout ≤ 5%).
 * Public, no auth required.
 */
export async function getPotLimits(req, res) {
  try {
    const potSize = await getPotSize();
    const maxBetWei = (potSize * BigInt(Math.floor(COINFLIP_MAX_BET_PERCENT * 10))) / BigInt(1000);
    res.json({
      potSize: potSize.toString(),
      potSizeEth: ethers.formatEther(potSize),
      maxBet: maxBetWei.toString(),
      maxBetEth: ethers.formatEther(maxBetWei),
      maxBetPercentage: COINFLIP_MAX_BET_PERCENT,
    });
  } catch (error) {
    console.error('Coinflip getPotLimits error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

/** Return { startMs, endMs?, rangeLabel } for period filter. coinflip_results.created_at is in ms. Daily = calendar day UTC. */
function getCoinflipPeriodFilter(period) {
  const now = new Date();
  if (period === 'daily') {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth();
    const d = now.getUTCDate();
    const startMs = Date.UTC(y, m, d);
    const endMs = Date.UTC(y, m, d + 1);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const rangeLabel = `${d} ${months[m]} ${y} (UTC)`;
    return { startMs, endMs, rangeLabel };
  }
  if (period === 'weekly') {
    const startMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return { startMs, rangeLabel: 'Last 7 days' };
  }
  return null;
}

/**
 * GET /leaderboard
 * Net profit leaderboard: win = payout - bet, loss = -bet. Same design as Void Run.
 * period=daily|weekly|all, limit=50, me=0xAddress for current user rank.
 */
export async function getLeaderboard(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const rawPeriod = (req.query.period || 'all').toLowerCase();
    const period = ['daily', 'weekly'].includes(rawPeriod) ? rawPeriod : 'all';
    const pf = getCoinflipPeriodFilter(period);
    const rangeLabel = pf ? pf.rangeLabel : 'All time';
    if (process.env.NODE_ENV !== 'production' && pf) {
      console.log('[Coinflip] Leaderboard period=', period, 'filter startMs=', pf.startMs, 'endMs=', pf.endMs ?? '(none)');
    }

    if (!USE_SUPABASE || !supabase) {
      return res.json({ entries: [], total: 0, period, rangeLabel });
    }

    let query = supabase
      .from(COINFLIP_RESULTS_TABLE)
      .select('player_address, bet_amount, payout_amount, created_at')
      .order('created_at', { ascending: false })
      .limit(5000);
    if (pf) {
      query = query.gte('created_at', pf.startMs);
      if (pf.endMs != null) query = query.lt('created_at', pf.endMs);
    }

    const { data: rows, error } = await query;
    if (error) {
      console.warn('[Coinflip] Leaderboard query failed:', error.message);
      return res.json({ entries: [], total: 0, period, rangeLabel });
    }

    const byAddress = {};
    for (const row of rows || []) {
      const addr = (row.player_address || '').toLowerCase();
      if (!addr) continue;
      if (!byAddress[addr]) {
        byAddress[addr] = { playerAddress: addr, netWei: BigInt(0), gamesWon: 0 };
      }
      const betWei = BigInt(row.bet_amount || '0');
      const payoutWei = BigInt(row.payout_amount || '0');
      // Net for this game = payout - bet (win: payout > 0, loss: payout = 0)
      byAddress[addr].netWei += payoutWei - betWei;
      if (payoutWei > 0n) byAddress[addr].gamesWon += 1;
    }

    const fullSorted = Object.values(byAddress).sort((a, b) =>
      a.netWei > b.netWei ? -1 : a.netWei < b.netWei ? 1 : 0
    );
    const topEntries = fullSorted.slice(0, limit);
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
      gamesWon: row.gamesWon,
    }));

    return res.json({ entries, total: entries.length, period, rangeLabel, me: me || undefined });
  } catch (error) {
    console.error('Coinflip getLeaderboard error:', error);
    res.status(500).json({ error: error.message });
  }
}

