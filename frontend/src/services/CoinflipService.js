/**
 * Coinflip service - communicates with backend coinflip endpoints
 */
const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const API_PREFIX = `${API_BASE}/game/coinflip`;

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
 * Create a new coinflip game (server generates seed + signature for contract.createGame)
 * @param {string} playerAddress
 * @param {string} betAmount Wei as string
 * @param {'HEADS'|'TAILS'} choice
 */
export async function createGame(playerAddress, betAmount, choice) {
  return request('/create', {
    method: 'POST',
    body: JSON.stringify({ playerAddress, betAmount, choice }),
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
    body: JSON.stringify({ preliminaryGameId, playerAddress, onChainGameId }),
  });
}

/**
 * Get coinflip games with merged results for a player
 * @param {string} playerAddress
 * @param {number} limit
 */
export async function getGamesByPlayer(playerAddress, limit = 50) {
  if (!playerAddress) return { games: [] };
  const url = `${API_PREFIX}/games?playerAddress=${encodeURIComponent(playerAddress)}&limit=${encodeURIComponent(limit)}`;
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error('Failed to fetch coinflip games');
  return res.json();
}

export default {
  createGame,
  resolveGame,
  getGamesByPlayer,
  getResultsByAddress,
  getGameById,
};

/**
 * Get recent coinflip results for a player
 * @param {string} playerAddress
 * @param {number} limit
 */
export async function getResultsByAddress(playerAddress, limit = 50) {
  if (!playerAddress) return { results: [] };
  const url = `${API_PREFIX}/results/${encodeURIComponent(playerAddress)}?limit=${encodeURIComponent(limit)}`;
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error('Failed to fetch coinflip results');
  return res.json();
}

/**
 * Get coinflip game by preliminary id
 * @param {string} preliminaryGameId
 */
export async function getGameById(preliminaryGameId) {
  if (!preliminaryGameId) return { game: null };
  const url = `${API_PREFIX}/game/${encodeURIComponent(preliminaryGameId)}`;
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' } });
  if (!res.ok) throw new Error('Failed to fetch coinflip game');
  return res.json();
}

