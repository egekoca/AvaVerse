/**
 * CostumeService
 * Handles costume purchase flows and ownership checks via backend API.
 * Uses same API base and auth as ProfileService so production (app.somiverse.xyz) hits the real API with token.
 */

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:4000/api').replace(/\/?$/, '') + '/costume';

async function getAuthToken() {
  try {
    const { AuthService } = await import('./AuthService.js');
    return AuthService.getToken();
  } catch {
    return null;
  }
}

async function request(path, options = {}, requireAuth = false) {
  const url = `${API_BASE}${path}`;
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  if (requireAuth) {
    const token = await getAuthToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }
  const res = await fetch(url, { ...options, headers, credentials: 'include' });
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
 * Verify purchase after user has sent the tx. Requires auth so backend can record to Supabase.
 * Retries on 500 so transient server/DB errors don't leave the user without the costume.
 * @returns {Promise<{success: boolean, costumeId?: string, xpGranted?: number}>}
 */
export async function verifyPurchase(playerAddress, txHash, costumeId = 'legendary') {
  const payload = { playerAddress, costumeId, txHash };
  const maxAttempts = 3;
  let lastErr;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await request('/purchase', {
        method: 'POST',
        body: JSON.stringify(payload),
      }, true);
    } catch (err) {
      lastErr = err;
      if (err.status === 500 && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 800 * attempt));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

/**
 * Sync costume XP: grant XP for any owned costume that has not had XP granted yet (for existing owners).
 * @returns {Promise<{granted: number, totalXp: number}>}
 */
export async function syncCostumeXP(playerAddress) {
  if (!playerAddress) return { granted: 0, totalXp: 0 };
  return request(`/sync-xp?playerAddress=${encodeURIComponent(playerAddress)}`, {}, true);
}

export default { checkOwnership, getCostumeInfo, verifyPurchase, syncCostumeXP };
