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
 * const profile = await ProfileService.getOrCreateProfile(walletAddress);
 * await ProfileService.addXP(walletAddress, 100);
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
   * Get or create profile (Login)
   * Note: This now requires authentication. Use AuthService.authenticate() first.
   */
  async getOrCreateProfile(walletAddress) {
    if (!walletAddress) return null;

    try {
      // SECURITY: Wallet address is extracted from JWT token on backend
      // No need to send it in URL (prevents it from appearing in logs/history)
      // Backend will use req.user.walletAddress from authenticateToken middleware
      const profile = await this.request(`/profile/me`, {
        method: 'POST', // Using POST for "create or update" semantics
        body: JSON.stringify({}) 
      });

      if (profile) {
        this.currentProfile = profile;
      }

      return profile;
    } catch (error) {
      console.error('Error getting/creating profile:', error);
      return null;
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

        // Dispatch XP event if XP was granted
        if (response.xpGranted > 0) {
          window.dispatchEvent(new CustomEvent('xpGained', {
            detail: { amount: response.xpGranted, totalXP: response.xp, level: response.level }
          }));
        }

        // Dispatch stats event if stat was updated
        if (response.statKey) {
          window.dispatchEvent(new CustomEvent('statsUpdated', {
            detail: { statKey: response.statKey, stats: response.stats }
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
   * Add XP to profile
   */
  async addXP(walletAddress, amount) {
    try {
      const response = await this.request(`/profile/${walletAddress}/xp`, {
        method: 'POST',
        body: JSON.stringify({ amount })
      });

      if (response) {
        // Update local cache if it matches current profile
        if (this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
          this.currentProfile.xp = response.xp;
          this.currentProfile.level = response.level;
          this.currentProfile.visual_config = response.visual_config;
        }

        // Dispatch XP event
        window.dispatchEvent(new CustomEvent('xpGained', {
          detail: { amount, totalXP: response.xp, level: response.level }
        }));
        
        // If visual config changed, we might want to dispatch an event for that too
        if (response.visual_config) {
           window.dispatchEvent(new CustomEvent('visualsUpdated', {
              detail: response.visual_config
           }));
        }
      }

      return response;
    } catch (error) {
      console.error('Error adding XP:', error);
      return null;
    }
  }

  /**
   * Add NFT to profile
   */
  async addNFT(walletAddress, nft) {
    try {
      const newNFT = await this.request(`/profile/${walletAddress}/nfts`, {
        method: 'POST',
        body: JSON.stringify(nft)
      });

      if (newNFT && this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
        this.currentProfile.nfts.push(newNFT);
      }

      return newNFT;
    } catch (error) {
      console.error('Error adding NFT:', error);
      return null;
    }
  }

  /**
   * Update stats
   */
  async updateStats(walletAddress, statKey, increment = 1) {
    try {
      const stats = await this.request(`/profile/${walletAddress}/stats`, {
        method: 'POST',
        body: JSON.stringify({ stat: statKey, increment })
      });

      if (stats && this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
        this.currentProfile.stats = stats;
      }

      // Notify UI (e.g., ProfileModal) that stats changed
      if (stats) {
        window.dispatchEvent(new CustomEvent('statsUpdated', {
          detail: { walletAddress, statKey, increment, stats }
        }));
      }

      return stats;
    } catch (error) {
      console.error('Error updating stats:', error);
      return null;
    }
  }

  /**
   * Update position
   * DISABLED: Position saving is disabled for performance
   */
  async updatePosition(walletAddress, pos) {
    // Position saving is disabled - do nothing
    return;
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
