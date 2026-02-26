/**
 * CostumeService
 * Handles costume purchase flows and ownership checks via backend API.
 */

const API_BASE = '/api/costume';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(body.error || res.statusText);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body;
}

/**
 * Check if player owns a costume
 * @returns {Promise<{owned: boolean, costumeId: string}>}
 */
export async function checkOwnership(playerAddress, costumeId = 'legendary') {
  if (!playerAddress) return { owned: false, costumeId };
  return request(`/check?playerAddress=${encodeURIComponent(playerAddress)}&costumeId=${encodeURIComponent(costumeId)}`);
}

/**
 * Get costume info (price, treasury address)
 * @returns {Promise<{id: string, name: string, price: string, treasuryAddress: string}>}
 */
export async function getCostumeInfo(costumeId = 'legendary') {
  return request(`/info?costumeId=${encodeURIComponent(costumeId)}`);
}

/**
 * Verify purchase after user has sent the tx
 * @returns {Promise<{success: boolean}>}
 */
export async function verifyPurchase(playerAddress, txHash, costumeId = 'legendary') {
  return request('/purchase', {
    method: 'POST',
    body: JSON.stringify({ playerAddress, costumeId, txHash }),
  });
}

/**
 * Sync costume XP: grant XP for any owned costume that has not had XP granted yet (for existing owners).
 * @returns {Promise<{granted: number, totalXp: number}>}
 */
export async function syncCostumeXP(playerAddress) {
  if (!playerAddress) return { granted: 0, totalXp: 0 };
  return request(`/sync-xp?playerAddress=${encodeURIComponent(playerAddress)}`);
}

export default { checkOwnership, getCostumeInfo, verifyPurchase, syncCostumeXP };
