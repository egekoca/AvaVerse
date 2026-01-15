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
  }

  /**
   * Helper for API requests
   */
  async request(endpoint, options = {}) {
    try {
      const response = await fetch(`${API_URL}${endpoint}`, {
        headers: {
          'Content-Type': 'application/json',
        },
        ...options
      });

      if (!response.ok) {
        throw new Error(`API Error: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('API Request failed:', error);
      return null;
    }
  }

  /**
   * Get or create profile (Login)
   */
  async getOrCreateProfile(walletAddress) {
    if (!walletAddress) return null;

    // Call backend to find or create
    const profile = await this.request(`/profile/${walletAddress}`, {
      method: 'POST', // Using POST for "create or update" semantics
      body: JSON.stringify({}) 
    });

    if (profile) {
      this.currentProfile = profile;
    }

    return profile;
  }

  /**
   * Get profile by wallet address
   */
  async getProfile(walletAddress) {
    return await this.request(`/profile/${walletAddress}`);
  }

  /**
   * Add XP to profile
   */
  async addXP(walletAddress, amount) {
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
  }

  /**
   * Add NFT to profile
   */
  async addNFT(walletAddress, nft) {
    const newNFT = await this.request(`/profile/${walletAddress}/nft`, {
      method: 'POST',
      body: JSON.stringify(nft)
    });

    if (newNFT && this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
      this.currentProfile.nfts.push(newNFT);
    }

    return newNFT;
  }

  /**
   * Update stats
   */
  async updateStats(walletAddress, statKey, increment = 1) {
    const stats = await this.request(`/profile/${walletAddress}/stats`, {
      method: 'POST',
      body: JSON.stringify({ stat: statKey, increment })
    });

    if (stats && this.currentProfile && this.currentProfile.wallet_address === walletAddress) {
      this.currentProfile.stats = stats;
    }

    return stats;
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
