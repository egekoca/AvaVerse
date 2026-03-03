/**
 * Coinflip service - communicates with backend coinflip endpoints
 */
import { AuthService } from './AuthService.js';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const API_PREFIX = `${API_BASE}/game/coinflip`;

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
 * Create a new coinflip game (server generates seed + signature for contract.createGame)
 * @param {string} playerAddress
 * @param {string} betAmount Wei as string
 * @param {'HEADS'|'TAILS'} choice
 */
export async function createGame(playerAddress, betAmount, choice) {
  return request('/create', {
    method: 'POST',
    body: JSON.stringify({ betAmount, choice }),
  });
}

/**
 * Resolve a coinflip game after on-chain create tx confirmed
 * @param {string} preliminaryGameId
 * @param {string} playerAddress
 * @param {string|number|bigint} onChainGameId
 */
export async function resolveGame(preliminaryGameId, playerAddress, onChainGameId) {
  return request('/resolve', {
    method: 'POST',
    body: JSON.stringify({ preliminaryGameId, onChainGameId }),
  });
}

/**
 * Get coinflip games with merged results for the authenticated player
 * @param {number} limit
 */
export async function getGamesByPlayer(limit = 50) {
  return request(`/games?limit=${encodeURIComponent(limit)}`);
}

export default {
  createGame,
  resolveGame,
  getGamesByPlayer,
  getResultsByAddress,
  getGameById,
  getPotLimits,
  getLeaderboard,
};

/**
 * Get recent coinflip results for the authenticated player
 * @param {number} limit
 */
export async function getResultsByAddress(limit = 50) {
  return request(`/results/me?limit=${encodeURIComponent(limit)}`);
}

/**
 * Get coinflip game by preliminary id
 * @param {string} preliminaryGameId
 */
export async function getGameById(preliminaryGameId) {
  if (!preliminaryGameId) return { game: null };
  return request(`/game/${encodeURIComponent(preliminaryGameId)}`);
}

/**
 * Get pot limits for Coin Flip (max bet = 2.5% of pot so max payout ≤ 5%).
 * Public endpoint, no auth required.
 * @returns {{ potSize, potSizeEth, maxBet, maxBetEth, maxBetPercentage }}
 */
export async function getPotLimits() {
  const url = `${API_PREFIX}/pot-limits`;
  const res = await fetch(url);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || res.statusText);
  }
  return res.json();
}

/**
 * Get Coin Flip leaderboard by net profit (win: payout - bet, loss: -bet).
 * @param {{ period?: 'daily'|'weekly'|'all', limit?: number, me?: string }} options
 * @returns {{ entries, total, period, rangeLabel, me? }}
 */
export async function getLeaderboard(options = {}) {
  const params = new URLSearchParams();
  if (options.period && options.period !== 'all') params.set('period', options.period);
  if (options.limit) params.set('limit', String(options.limit));
  if (options.me) params.set('me', options.me);
  const qs = params.toString();
  const url = `${API_PREFIX}/leaderboard${qs ? `?${qs}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || res.statusText);
  }
  return res.json();
}

