/**
 * VoidRun (DeathFun) game API service
 * All requests go to backend /api/game/voidrun/*
 */
import { VOIDRUN_CONFIG } from '../config/voidrun.config.js';

const { API_PREFIX } = VOIDRUN_CONFIG;

async function request(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_PREFIX}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const err = new Error(errBody.error || res.statusText);
    err.status = res.status;
    err.body = errBody;
    throw err;
  }
  return res.json();
}

/**
 * Get pot size and max bet/payout limits
 */
export async function getPotLimits() {
  return request('/pot/limits');
}

/**
 * Get the most recent game for a player (for resume or last-game result screen).
 * Returns { game: null } if no game, or { game: { preliminaryGameId, gameConfig, rows, currentRow, selectedTiles, isGameOver, outcome?, ... } }.
 * @param {string} playerAddress - Wallet address (will be normalized by backend)
 */
export async function getLastGame(playerAddress) {
  if (!playerAddress) return { game: null };
  const qs = `playerAddress=${encodeURIComponent(playerAddress)}`;
  return request(`/last-game?${qs}`);
}

/**
 * Get games list for a player
 * @param {string} playerAddress
 * @param {number} limit
 */
export async function getGamesByPlayer(playerAddress, limit = 50) {
  if (!playerAddress) return { games: [] };
  const qs = `playerAddress=${encodeURIComponent(playerAddress)}&limit=${encodeURIComponent(limit)}`;
  return request(`/games?${qs}`);
}

/**
 * Get a stored game by preliminaryGameId
 * @param {string} preliminaryGameId
 */
export async function getGameById(preliminaryGameId) {
  if (!preliminaryGameId) return { game: null };
  return request(`/game/${encodeURIComponent(preliminaryGameId)}`);
}

/**
 * Get a preview path (Death Fun style). Board is shown before launch; same path is used when user launches.
 * @param {number} numRows - Number of rows (default 25)
 * @returns {Promise<{ preliminaryGameId: string, seed: string, rowConfigs: Array<{tiles:number}>, gameConfig: string, rows: Array<{tiles:number, multiplier:number}> }>}
 */
export async function preview(numRows = 25) {
  return request('/preview', {
    method: 'POST',
    body: JSON.stringify({ numRows }),
  });
}

/**
 * Generate new row configurations (shuffle) - for use before creating a game (legacy; prefer preview() for bet screen)
 * @param {number} numRows - Number of rows (default 25)
 */
export async function shuffle(numRows = 25) {
  return request('/shuffle', {
    method: 'POST',
    body: JSON.stringify({ numRows }),
  });
}

/**
 * Reshuffle path for current game (same bet, same on-chain game). Only allowed at row 0 before first tile selection.
 * @param {string} preliminaryGameId
 * @param {string} playerAddress
 */
export async function reshuffle(preliminaryGameId, playerAddress) {
  return request('/reshuffle', {
    method: 'POST',
    body: JSON.stringify({ preliminaryGameId, playerAddress }),
  });
}

/**
 * Create a new game (backend only; frontend then calls contract createGame).
 * If preliminaryGameId is from a preview, the same path (seed + rowConfigs) is used.
 * @param {string} playerAddress
 * @param {string} betAmount - Wei as string
 * @param {Array<{tiles: number}>} rowConfigs
 * @param {string} [preliminaryGameId] - From preview() to play the path user saw
 */
export async function createGame(playerAddress, betAmount, rowConfigs, preliminaryGameId) {
  return request('/create', {
    method: 'POST',
    body: JSON.stringify({
      playerAddress,
      betAmount,
      rowConfigs: rowConfigs || [],
      preliminaryGameId: preliminaryGameId || undefined,
    }),
  });
}

/**
 * Validate tile selection and get result (death or survived)
 */
export async function selectTile(preliminaryGameId, rowIndex, tileIndex, playerAddress) {
  return request('/selectTile', {
    method: 'POST',
    body: JSON.stringify({
      preliminaryGameId,
      rowIndex,
      tileIndex,
      playerAddress,
    }),
  });
}

/**
 * Get cash out signature and gameSeed
 */
export async function cashout(onChainGameId, payoutAmount, gameState, preliminaryGameId, playerAddress) {
  return request('/cashout', {
    method: 'POST',
    body: JSON.stringify({
      onChainGameId,
      payoutAmount,
      gameState,
      preliminaryGameId,
      playerAddress,
    }),
  });
}

/**
 * Get markGameAsLost signature and gameSeed
 */
export async function lose(onChainGameId, gameState, preliminaryGameId, playerAddress) {
  return request('/lose', {
    method: 'POST',
    body: JSON.stringify({
      onChainGameId,
      gameState,
      preliminaryGameId,
      playerAddress,
    }),
  });
}

/**
 * Abandon a stale game (row 0, no moves, never paid on-chain)
 */
export async function abandonGame(preliminaryGameId, playerAddress) {
  return request('/abandon', {
    method: 'POST',
    body: JSON.stringify({ preliminaryGameId, playerAddress }),
  });
}

/**
 * Get all death tile positions (only when game is over)
 */
export async function getAllDeathTiles(preliminaryGameId, playerAddress) {
  return request('/getAllDeathTiles', {
    method: 'POST',
    body: JSON.stringify({
      preliminaryGameId,
      playerAddress,
    }),
  });
}

/**
 * Get leaderboard. By default top single-game wins; with byPlayer=true, top wallets by total SOMI won.
 * period: 'daily' | 'weekly' | 'all' (default 'all').
 * @param {{ byPlayer?: boolean, limit?: number, period?: 'daily' | 'weekly' | 'all' }} options
 */
export async function getLeaderboard(options = {}) {
  const params = new URLSearchParams();
  if (options.byPlayer) params.set('by', 'player');
  if (options.limit) params.set('limit', String(options.limit));
  if (options.period && options.period !== 'all') params.set('period', options.period);
  const qs = params.toString();
  return request(`/leaderboard${qs ? `?${qs}` : ''}`);
}
