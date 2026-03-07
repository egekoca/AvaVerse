/**
 * QuestService
 * Manages quest activities for SomniaQuest integration
 * 
 * @class QuestServiceClass
 * @description Service for logging quest activities and checking quest status
 * through the backend API.
 * 
 * @example
 * ```javascript
 * await QuestService.logActivity(walletAddress, 'swap_somi_wsomi', { amount: '1.0', txHash: '0x...' });
 * const status = await QuestService.checkQuestStatus(walletAddress, 'swap-somi-wsomi');
 * ```
 */

// API URL from environment variable (for production) or localhost (for development)
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

class QuestServiceClass {
  constructor() {
    this.authService = null;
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
   * Helper for API requests with authentication
   */
  async request(endpoint, options = {}) {
    try {
      const authService = await this.getAuthService();
      const token = authService.getToken();

      const headers = {
        'Content-Type': 'application/json',
        ...options.headers
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const url = `${API_URL}${endpoint}`;
      const response = await fetch(url, {
        ...options,
        headers
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => response.statusText);
        console.error(`Quest API Request failed: ${response.status} ${response.statusText}`, {
          url,
          status: response.status,
          error: errorText
        });
        throw new Error(`API Error: ${response.status} ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      console.error('Quest API Request failed:', error, {
        endpoint,
        url: `${API_URL}${endpoint}`
      });
      return null;
    }
  }

  /**
   * Log a quest activity
   * 
   * @param {string} walletAddress - User wallet address
   * @param {string} activityType - Activity type ('swap_somi_wsomi', 'domain_purchase', 'nft_mint', 'game_play')
   * @param {Object} metadata - Additional metadata (amount, domain_name, nft_id, game_type, tx_hash, etc.)
   * @returns {Promise<Object|null>} Created activity record or null on error
   */
  async logActivity(walletAddress, activityType, metadata = {}) {
    if (!walletAddress || !activityType) {
      console.error('QuestService.logActivity: walletAddress and activityType are required');
      return null;
    }

    try {
      const result = await this.request('/quest/activity', {
        method: 'POST',
        body: JSON.stringify({
          walletAddress,
          activityType,
          metadata
        })
      });

      return result;
    } catch (error) {
      console.error('Error logging quest activity:', error);
      return null;
    }
  }

  /**
   * Check quest status
   * 
   * @param {string} walletAddress - User wallet address
   * @param {string} questType - Quest type ('swap-somi-wsomi', 'domain-purchase', 'nft-mint', 'game-play')
   * @returns {Promise<boolean>} True if quest was completed today, false otherwise
   */
  async checkQuestStatus(walletAddress, questType) {
    if (!walletAddress || !questType) {
      console.error('QuestService.checkQuestStatus: walletAddress and questType are required');
      return false;
    }

    try {
      const result = await this.request(`/quest/${questType}/${walletAddress}`);
      return result?.completed || false;
    } catch (error) {
      console.error('Error checking quest status:', error);
      return false;
    }
  }

  /**
   * Get quest summary (daily + one-time) in a single request
   *
   * @param {string} walletAddress
   * @returns {Promise<{wallet:string,daily:{swap_somi_wsomi:boolean,game_play:boolean,resetAtUtc:string},oneTime:{reach_level_5:boolean,nft_mint:boolean,domain_purchase:boolean}}|null>}
   */
  async getQuestSummary(walletAddress) {
    if (!walletAddress) return null;
    try {
      return await this.request(`/quest/summary/${walletAddress}`, { method: 'GET' });
    } catch (error) {
      console.error('Error getting quest summary:', error);
      return null;
    }
  }

  /**
   * Get recent activities for a user
   * @param {string} walletAddress
   * @param {number} limit
   */
  async getUserActivities(walletAddress, limit = 50) {
    if (!walletAddress) return [];
    try {
      const url = `/quest/activities/${walletAddress}?limit=${encodeURIComponent(limit)}`;
      const result = await this.request(url, { method: 'GET' });
      return result?.activities || [];
    } catch (error) {
      console.error('Error getting user activities:', error);
      return [];
    }
  }

  /**
   * Get Somnia quest progress (with counts)
   *
   * @param {string} walletAddress
   * @returns {Promise<{wallet:string, quests:Array<{key:string, current:number, target:number, completed:boolean}>, completed:boolean}|null>}
   */
  async getEventProgress(walletAddress) {
    if (!walletAddress) return null;
    try {
      return await this.request(`/somniaquests/progress?wallet=${encodeURIComponent(walletAddress)}`, { method: 'GET' });
    } catch (error) {
      console.error('Error getting Somnia quest progress:', error);
      return null;
    }
  }

  /**
   * Get a backend signature for Quest Badge mint (on-chain gate).
   * Backend only returns signature if all required SomniaQuests are completed (except mint).
   *
   * @param {string} walletAddress
   * @returns {Promise<{wallet:string,eligible:boolean,contractAddress:string,chainId:number,deadline:number,signature:string}|null>}
   */
  async getQuestBadgeMintSignature(walletAddress) {
    if (!walletAddress) return null;
    try {
      return await this.request(`/somniaquests/badge-mint-signature?wallet=${encodeURIComponent(walletAddress)}`, { method: 'GET' });
    } catch (error) {
      console.error('Error getting quest badge mint signature:', error);
      return null;
    }
  }

  /**
   * Get count of domains sold through this app since 1 March 2026 (public stat for domain modal).
   * @returns {Promise<{ count: number, since: string }|null>}
   */
  async getDomainSalesCount() {
    try {
      return await this.request('/quest/domain-sales-count', { method: 'GET' });
    } catch (error) {
      console.warn('QuestService.getDomainSalesCount failed:', error);
      return null;
    }
  }
}

// Singleton instance
export const QuestService = new QuestServiceClass();
export default QuestService;
