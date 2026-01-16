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
  /**
   * Helper for API requests
   */
  async request(endpoint, options = {}) {
    try {
      const url = `${API_URL}${endpoint}`;
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
        },
        ...options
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
}

// Singleton instance
export const QuestService = new QuestServiceClass();
export default QuestService;
