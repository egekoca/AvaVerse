/**
 * ProfileService
 * Manages user profiles, XP, and NFTs via Backend API
 * 
 * @class ProfileServiceClass
 * @description Service for managing user profiles, experience points (XP), NFTs,
 * and statistics through the backend API. Handles profile creation, XP rewards,
 * and NFT minting.
 * 
 * @example
 * ```javascript
 * const profile = await ProfileService.getProfile(walletAddress);
 * await ProfileService.claimReward(txHash, 'swap', {});
 * ```
 */

// API URL from environment variable (for production) or localhost (for development)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

class ProfileServiceClass {
  constructor() {
    this.currentProfile = null;
    this.authService = null; // Will be set when AuthService is imported
  }

  /**
   * Lazy load AuthService to avoid circular dependencies
   */
  async getAuthService() {
    if (!this.authService) {
      const { AuthService } = await import('./AuthService.js');
      this.authService = AuthService;
    }
    return this.authService;
  }

  /**
   * Helper for API requests with authentication and auto-refresh
   */
  async request(endpoint, options = {}) {
    try {
      const authService = await this.getAuthService();
      const token = authService.getToken();

      const headers = {
        'Content-Type': 'application/json',
        ...options.headers
      };

      // Add Authorization header if token exists
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      let response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
        credentials: 'include' // Important for cookies
      });

      // Handle 401 Unauthorized - try to refresh token
      if (response.status === 401 && token) {
        try {
          // Try to refresh the token
          const refreshResult = await authService.refreshAccessToken();
          
          // Retry the original request with new token
          if (refreshResult && refreshResult.token) {
            headers['Authorization'] = `Bearer ${refreshResult.token}`;
            response = await fetch(`${API_URL}${endpoint}`, {
              ...options,
              headers,
              credentials: 'include'
            });
          } else {
            // Refresh failed
            await authService.logout();
            throw new Error('Your session has expired. Please reconnect your wallet.');
          }
        } catch (refreshError) {
          // Refresh failed, logout and throw error
          await authService.logout();
          throw new Error('Your session has expired. Please reconnect your wallet.');
        }
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ 
          message: 'Unable to process your request. Please try again.' 
        }));
        throw new Error(errorData.message || 'Unable to process your request. Please try again.');
      }

      return await response.json();
    } catch (error) {
      console.error('API Request failed:', error);
      throw error; // Re-throw to allow caller to handle
    }
  }

  /**
   * Get profile by wallet address
   */
  async getProfile(walletAddress) {
    return await this.request(`/profile/${walletAddress}`);
  }

  /**
   * Get XP leaderboard with pagination. Optional me=address returns current user rank when not on page.
   * @param {number} page - 1-based page number (default 1)
   * @param {number} pageSize - Items per page (default 15)
   * @param {string|null} [currentWallet] - If set, response includes me: { rank, ... } when user not in page
   * @returns {Promise<{ items: Array, total: number, me?: { rank, fullAddress, domainName, level, xp } }>}
   */
  async getLeaderboard(page = 1, pageSize = 15, currentWallet = null) {
    const limit = Math.max(1, Math.min(100, pageSize));
    const offset = Math.max(0, (page - 1) * limit);
    let url = `/profile/leaderboard?limit=${limit}&offset=${offset}`;
    if (currentWallet) url += `&me=${encodeURIComponent(currentWallet)}`;
    const res = await this.request(url);
    return res || { items: [], total: 0 };
  }

  /**
   * Get current user's lending daily XP status from backend (deposit/withdraw xpToday and cap).
   * Used to show correct "X/150 Daily Limit" and "X/100 Daily Limit" when opening the lending modal.
   * @returns {Promise<{ deposit: { xpToday: number, cap: number }, withdraw: { xpToday: number, cap: number } }|null>}
   */
  async getLendingXpStatus() {
    try {
      const res = await this.request('/profile/me/lending-xp');
      if (res && res.deposit && res.withdraw) return res;
      return null;
    } catch (e) {
      console.warn('Failed to load lending XP status:', e?.message || e);
      return null;
    }
  }

  /**
   * Claim reward by submitting a verified transaction hash.
   * Backend verifies the tx on-chain and grants XP + stat update.
   * @param {string} txHash - The on-chain transaction hash
   * @param {string} actionType - e.g. 'swap', 'wrap', 'unwrap', 'bridge', 'lending_deposit', 'lending_withdraw', 'nft_mint'
   * @param {object} [metadata] - Optional metadata for quest logging
   */
  async claimReward(txHash, actionType, metadata = {}) {
    try {
      const response = await this.request('/profile/me/claim-reward', {
        method: 'POST',
        body: JSON.stringify({ txHash, actionType, metadata })
      });

      if (response) {
        // Update local cache
        if (this.currentProfile) {
          if (response.xp !== undefined) {
            this.currentProfile.xp = response.xp;
            this.currentProfile.level = response.level;
          }
          if (response.stats) {
            this.currentProfile.stats = response.stats;
          }
        }

        // Dispatch XP event if XP was granted (backend may send xpGranted or added)
        const xpGranted = response.xpGranted ?? response.added ?? 0;
        if (xpGranted > 0) {
          window.dispatchEvent(new CustomEvent('xpGained', {
            detail: { amount: xpGranted, totalXP: response.xp, level: response.level }
          }));
        }

        // Dispatch lending XP progress event (for lending tower UI)
        if (response.lendingXpCap != null && response.lendingXpToday != null) {
          const progressDetail = {
            actionType: response.actionType || actionType,
            xpToday: response.lendingXpToday,
            xpCap: response.lendingXpCap,
          };

          // Store globally so newly opened modals can show latest state
          if (!window.__lendingXpState) {
            window.__lendingXpState = {};
          }
          const key =
            progressDetail.actionType === 'lending_deposit'
              ? 'deposit'
              : progressDetail.actionType === 'lending_withdraw'
              ? 'withdraw'
              : null;
          if (key) {
            window.__lendingXpState[key] = {
              xpToday: progressDetail.xpToday,
              xpCap: progressDetail.xpCap,
            };
          }

          window.dispatchEvent(new CustomEvent('lendingXpProgress', { detail: progressDetail }));
        }

        // Dispatch stats event if stat was updated (backend may send statKey or stat)
        const statKey = response.statKey ?? response.stat;
        if (statKey && (response.stats || this.currentProfile?.stats)) {
          window.dispatchEvent(new CustomEvent('statsUpdated', {
            detail: { statKey, stats: response.stats || this.currentProfile.stats }
          }));
        }
      }

      return response;
    } catch (error) {
      console.error('Error claiming reward:', error);
      return null;
    }
  }

  /**
   * Update visual config (costume/appearance)
   */
  async updateVisualConfig(walletAddress, visualConfig) {
    try {
      const response = await this.request(`/profile/${walletAddress}/visual-config`, {
        method: 'PUT',
        body: JSON.stringify({ visual_config: visualConfig })
      });

      if (response && this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
        this.currentProfile.visual_config = response.visual_config;
      }

      // Notify UI that visual config changed
      if (response) {
        window.dispatchEvent(new CustomEvent('visualConfigUpdated', {
          detail: { walletAddress, visual_config: response.visual_config }
        }));
      }

      return response;
    } catch (error) {
      console.error('Error updating visual config:', error);
      return null;
    }
  }

  /**
   * Apply game reward (Coinflip/VoidRun resolve/cashout/lose) to local profile and dispatch XP/stats events.
   * Call after backend returns xp, level, stats, xpGranted in the response.
   * @param {{ xp?: number, level?: number, stats?: object, xpGranted?: number }} response - Game resolve/cashout/lose response
   */
  applyGameReward(response) {
    if (!response || (response.xp === undefined && response.level === undefined)) return;
    if (this.currentProfile) {
      if (response.xp !== undefined) this.currentProfile.xp = response.xp;
      if (response.level !== undefined) this.currentProfile.level = response.level;
      if (response.stats) this.currentProfile.stats = response.stats;
    }
    const xpGranted = response.xpGranted ?? 0;
    if (xpGranted > 0) {
      window.dispatchEvent(new CustomEvent('xpGained', {
        detail: { amount: xpGranted, totalXP: response.xp, level: response.level }
      }));
    }
    if (response.stats) {
      window.dispatchEvent(new CustomEvent('statsUpdated', {
        detail: { statKey: 'gamesPlayed', stats: response.stats }
      }));
    }
  }

  /**
   * Get current profile
   */
  getCurrentProfile() {
    return this.currentProfile;
  }

  /**
   * Clear current profile (on disconnect)
   */
  clearCurrentProfile() {
    this.currentProfile = null;
  }
  
  // Helpers for calculations (Client side prediction if needed, but truth is on server)
  getXPForNextLevel(currentLevel) {
    const lvl = parseInt(currentLevel);
    return (lvl + 1) * lvl * 50;
  }
}

// Singleton instance
export const ProfileService = new ProfileServiceClass();
export default ProfileService;
