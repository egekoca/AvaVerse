/**
 * Resolve a wallet address's primary .somi domain via the Somnia Domains API.
 * Returns the domain (without .somi suffix) or null.
 *
 * @param {string} walletAddress
 * @returns {Promise<string|null>}
 */
export async function resolvePrimaryDomain(walletAddress) {
  if (!walletAddress) return null;
  try {
    const apiUrl = `https://api.somnia.domains/api/primary-domain/${walletAddress}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) return null;

    const data = await response.json();
    if (data.hasPrimary && data.primaryDomain) {
      return data.primaryDomain.replace(/\.somi$/i, '').toLowerCase();
    }
    return null;
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.warn('[domainResolver] Failed to resolve domain for', walletAddress, error.message);
    }
    return null;
  }
}
