/**
 * BadgeService
 * Handles Quest Badge status checks and caching
 */

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

class BadgeService {
  constructor() {
    // Cache badge status for players: { walletAddress: boolean }
    this.badgeCache = new Map();
    // Cache expiry: 5 minutes
    this.cacheExpiry = 5 * 60 * 1000;
    // Cache timestamps: { walletAddress: timestamp }
    this.cacheTimestamps = new Map();
  }

  /**
   * Check if a player has minted the Quest Badge
   * @param {string} walletAddress - Player's wallet address
   * @returns {Promise<boolean>} - True if badge is minted
   */
  async hasBadge(walletAddress) {
    if (!walletAddress) return false;

    const normalized = walletAddress.toLowerCase();

    // Check cache first
    if (this.badgeCache.has(normalized)) {
      const timestamp = this.cacheTimestamps.get(normalized);
      const now = Date.now();
      if (timestamp && (now - timestamp) < this.cacheExpiry) {
        return this.badgeCache.get(normalized);
      }
    }

    // Fetch from API
    try {
      const response = await fetch(`${API_BASE}/somniaquests/verify-player?wallet=${normalized}`);
      if (!response.ok) {
        console.warn('BadgeService: Failed to fetch badge status', response.status);
        return false;
      }

      const data = await response.json();
      const hasMinted = data.mint_quest_badge === true;

      // Cache the result
      this.badgeCache.set(normalized, hasMinted);
      this.cacheTimestamps.set(normalized, Date.now());

      return hasMinted;
    } catch (error) {
      console.warn('BadgeService: Error checking badge status', error);
      return false;
    }
  }

  /**
   * Check badge status for multiple wallets at once
   * @param {string[]} walletAddresses - Array of wallet addresses
   * @returns {Promise<Map<string, boolean>>} - Map of wallet -> hasBadge
   */
  async checkMultiple(walletAddresses) {
    const results = new Map();

    // Process in parallel
    const promises = walletAddresses.map(async (addr) => {
      const hasBadge = await this.hasBadge(addr);
      results.set(addr.toLowerCase(), hasBadge);
    });

    await Promise.allSettled(promises);
    return results;
  }

  /**
   * Clear cache for a specific wallet (useful after minting)
   * @param {string} walletAddress - Wallet address to clear
   */
  clearCache(walletAddress) {
    if (walletAddress) {
      const normalized = walletAddress.toLowerCase();
      this.badgeCache.delete(normalized);
      this.cacheTimestamps.delete(normalized);
    }
  }

  /**
   * Clear entire cache
   */
  clearAllCache() {
    this.badgeCache.clear();
    this.cacheTimestamps.clear();
  }
}

// Export singleton instance
export const badgeService = new BadgeService();
export default badgeService;
