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

export default {
  createGame,
  resolveGame,
};

