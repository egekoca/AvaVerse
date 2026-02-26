/**
 * VoidRun (DeathFun) game API service
 * All requests go to backend /api/game/voidrun/*
 */
import { VOIDRUN_CONFIG } from '../config/voidrun.config.js';
import { AuthService } from './AuthService.js';

const { API_PREFIX } = VOIDRUN_CONFIG;

function getAuthHeaders() {
  const token = AuthService.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(path, options = {}) {
  const url = path.startsWith('http') ? path : `${API_PREFIX}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...getAuthHeaders(),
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
 * Get the most recent game for the authenticated player (for resume or last-game result screen).
 * Returns { game: null } if no game, or { game: { preliminaryGameId, gameConfig, rows, currentRow, selectedTiles, isGameOver, outcome?, ... } }.
 */
export async function getLastGame() {
  return request('/last-game');
}

/**
 * Get games list for the authenticated player
 * @param {number} limit
 */
export async function getGamesByPlayer(limit = 50) {
  return request(`/games?limit=${encodeURIComponent(limit)}`);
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
 * Generate random row layout for the bet screen display.
 * Seed is generated server-side at game creation time, not here.
 * @param {number} numRows - Number of rows (default 25)
 * @returns {Promise<{ rowConfigs: Array<{tiles:number}>, gameConfig: string, rows: Array<{tiles:number, multiplier:number}> }>}
 */
export async function shuffle(numRows = 25) {
  return request('/shuffle', {
    method: 'POST',
    body: JSON.stringify({ numRows }),
  });
}

/**
 * Confirm a game after on-chain tx is confirmed. Persists to database.
 * @param {string} preliminaryGameId
 * @param {string} onChainGameId
 */
export async function confirmGame(preliminaryGameId, onChainGameId) {
  return request('/confirm', {
    method: 'POST',
    body: JSON.stringify({ preliminaryGameId, onChainGameId }),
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
 * If preliminaryGameId is from a preview, the same path (rowConfigs) is used.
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
 * Get leaderboard. With byPlayer=true: sorted by net profit (wins - losses); optional me=wallet returns current user rank and profit/loss.
 * period: 'daily' | 'weekly' | 'all' (default 'all').
 * @param {{ byPlayer?: boolean, limit?: number, period?: 'daily' | 'weekly' | 'all', me?: string }} options
 */
export async function getLeaderboard(options = {}) {
  const params = new URLSearchParams();
  if (options.byPlayer) params.set('by', 'player');
  if (options.limit) params.set('limit', String(options.limit));
  if (options.period && options.period !== 'all') params.set('period', options.period);
  if (options.me) params.set('me', options.me);
  const qs = params.toString();
  return request(`/leaderboard${qs ? `?${qs}` : ''}`);
}
