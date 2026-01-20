/**
 * QuestController
 * Handles quest-related operations for SomniaQuest integration
 * 
 * @class QuestController
 * @description Controller for managing quest activities and status checks.
 * All methods are static and handle HTTP requests/responses for quest endpoints.
 */
import { QuestActivity } from '../models/QuestActivity.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';

export class QuestController {
  /**
   * Check swap quest status (SOMI → WSOMI)
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Checks if user completed swap SOMI to WSOMI quest today.
   * Returns { completed: true/false }
   * 
   * @example
   * GET /api/quest/swap-somi-wsomi/0x1234...
   * Response: { completed: true }
   */
  static async checkSwapQuest(req, res) {
    const { address } = req.params;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const completed = await QuestActivity.checkQuestStatus(address, 'swap_somi_wsomi');
      res.json({ completed });
    } catch (error) {
      logError(error, 'QuestController.checkSwapQuest');
      res.status(500).json(formatErrorResponse('Unable to check quest status', error.message));
    }
  }

  /**
   * Check domain purchase quest status
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Checks if user completed domain purchase quest today.
   * Returns { completed: true/false }
   * 
   * @example
   * GET /api/quest/domain-purchase/0x1234...
   * Response: { completed: false }
   */
  static async checkDomainQuest(req, res) {
    const { address } = req.params;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const completed = await QuestActivity.checkQuestStatus(address, 'domain_purchase');
      res.json({ completed });
    } catch (error) {
      logError(error, 'QuestController.checkDomainQuest');
      res.status(500).json(formatErrorResponse('Unable to check quest status', error.message));
    }
  }

  /**
   * Check NFT mint quest status
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Checks if user completed NFT mint quest today.
   * Returns { completed: true/false }
   * 
   * @example
   * GET /api/quest/nft-mint/0x1234...
   * Response: { completed: true }
   */
  static async checkNFTQuest(req, res) {
    const { address } = req.params;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const completed = await QuestActivity.checkQuestStatus(address, 'nft_mint');
      res.json({ completed });
    } catch (error) {
      logError(error, 'QuestController.checkNFTQuest');
      res.status(500).json(formatErrorResponse('Unable to check quest status', error.message));
    }
  }

  /**
   * Check game play quest status
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.params - Request parameters
   * @param {string} req.params.address - Wallet address
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Checks if user completed game play quest today (any game played counts).
   * Returns { completed: true/false }
   * 
   * @example
   * GET /api/quest/game-play/0x1234...
   * Response: { completed: false }
   */
  static async checkGameQuest(req, res) {
    const { address } = req.params;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const completed = await QuestActivity.checkQuestStatus(address, 'game_play');
      res.json({ completed });
    } catch (error) {
      logError(error, 'QuestController.checkGameQuest');
      res.status(500).json(formatErrorResponse('Unable to check quest status', error.message));
    }
  }

  /**
   * Log a quest activity
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.body - Request body
   * @param {string} req.body.walletAddress - Wallet address
   * @param {string} req.body.activityType - Activity type
   * @param {Object} req.body.metadata - Additional metadata
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   * @description Logs a quest activity. Used by frontend to record activities.
   * Returns the created activity record.
   * 
   * @example
   * POST /api/quest/activity
   * Body: { walletAddress: '0x1234...', activityType: 'swap_somi_wsomi', metadata: { amount: '1.0', txHash: '0x...' } }
   * Response: { id, wallet_address, activity_type, timestamp, metadata, created_at }
   */
  static async logActivity(req, res) {
    const { walletAddress, activityType, metadata } = req.body;

    if (!walletAddress || !activityType) {
      return res.status(400).json({ error: 'Wallet address and activity type required' });
    }

    // Validate activity type
    const validTypes = ['swap_somi_wsomi', 'domain_purchase', 'nft_mint', 'game_play'];
    if (!validTypes.includes(activityType)) {
      return res.status(400).json({ error: `Invalid activity type. Must be one of: ${validTypes.join(', ')}` });
    }

    try {
      const activity = await QuestActivity.logActivity(walletAddress, activityType, metadata || {});
      res.json(activity);
    } catch (error) {
      logError(error, 'QuestController.logActivity');
      res.status(500).json(formatErrorResponse('Unable to log quest activity', error.message));
    }
  }
}

export default QuestController;
