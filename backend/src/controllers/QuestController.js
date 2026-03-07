/**
 * QuestController
 * Handles quest-related operations for SomniaQuest integration
 * 
 * @class QuestController
 * @description Controller for managing quest activities and status checks.
 * All methods are static and handle HTTP requests/responses for quest endpoints.
 */
import { QuestActivity } from '../models/QuestActivity.js';
import { User } from '../models/User.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';

export class QuestController {
  /**
   * Get quest summary (daily + one-time) for a wallet address
   * GET /api/quest/summary/:address
   *
   * Daily quests are checked for today's UTC window.
   * One-time quests are checked as ever-completed.
   */
  static async getQuestSummary(req, res) {
    const { address } = req.params;

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      // Daily (UTC day)
      const [dailySwap, dailyGame] = await Promise.all([
        QuestActivity.checkQuestStatus(address, 'swap_somi_wsomi'),
        QuestActivity.checkQuestStatus(address, 'game_play'),
      ]);

      // One-time (ever)
      const [everMint, everDomain] = await Promise.all([
        QuestActivity.checkQuestEverCompleted(address, 'nft_mint'),
        QuestActivity.checkQuestEverCompleted(address, 'domain_purchase'),
      ]);

      // One-time domain ownership (source of truth)
      // If user already owns/has a primary .somi domain, mark as completed even if activity wasn't logged.
      let hasPrimaryDomain = false;
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 4000);
        const apiUrl = `https://api.somnia.domains/api/primary-domain/${address}`;
        const resp = await fetch(apiUrl, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        clearTimeout(timeoutId);
        if (resp.ok) {
          const data = await resp.json();
          hasPrimaryDomain = !!(data?.hasPrimary && data?.primaryDomain);
        }
      } catch (e) {
        // If this fails, we fall back to activity log only
      }

      // One-time level gate (from user profile)
      const levelValue = await User.getLevelByAddress(address);
      const level = Number.isFinite(levelValue) ? levelValue : 1;
      const reachedLevel5 = level >= 5;

      // Next reset (UTC midnight)
      const now = new Date();
      const nextReset = new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth(),
        now.getUTCDate() + 1,
        0, 0, 0, 0
      ));

      return res.json({
        wallet: address.toLowerCase(),
        profile: { level },
        daily: {
          swap_somi_wsomi: !!dailySwap,
          game_play: !!dailyGame,
          resetAtUtc: nextReset.toISOString(),
        },
        oneTime: {
          reach_level_5: !!reachedLevel5,
          nft_mint: !!everMint,
          domain_purchase: !!(everDomain || hasPrimaryDomain),
        },
      });
    } catch (error) {
      logError(error, 'QuestController.getQuestSummary');
      return res.status(500).json(formatErrorResponse('Unable to check quest status', error.message));
    }
  }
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
   * Get recent activities for a user
   * GET /api/quest/activities/:address
   */
  static async getUserActivities(req, res) {
    const { address } = req.params;
    const limit = Math.min(Number(req.query.limit) || 50, 500);

    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    try {
      const activities = await QuestActivity.getUserActivities(address, null, limit);
      res.json({ activities });
    } catch (error) {
      logError(error, 'QuestController.getUserActivities');
      res.status(500).json(formatErrorResponse('Unable to fetch user activities', error.message));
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

    // Validate activity type (exact match or swap_ prefix for all swap pairs)
    const validExactTypes = ['domain_purchase', 'nft_mint', 'nft_deploy', 'game_play'];
    const isValidSwap = activityType.startsWith('swap_') && activityType.length > 5;
    if (!validExactTypes.includes(activityType) && !isValidSwap) {
      return res.status(400).json({ error: `Invalid activity type. Must be one of: ${validExactTypes.join(', ')} or swap_<from>_<to>` });
    }

    try {
      const activity = await QuestActivity.logActivity(walletAddress, activityType, metadata || {});
      res.json(activity);
    } catch (error) {
      logError(error, 'QuestController.logActivity');
      res.status(500).json(formatErrorResponse('Unable to log quest activity', error.message));
    }
  }

  /**
   * GET /api/quest/domain-sales-count
   * Returns count of domains registered through this app since 1 March 2026 (UTC).
   * Public endpoint for domain building modal stat.
   */
  static async getDomainSalesCount(req, res) {
    const sinceIso = '2026-03-01T00:00:00.000Z';
    try {
      const count = await QuestActivity.countDomainPurchasesSince(sinceIso);
      res.json({ count, since: '2026-03-01' });
    } catch (error) {
      logError(error, 'QuestController.getDomainSalesCount');
      res.status(500).json(formatErrorResponse('Unable to get domain sales count', error.message));
    }
  }
}

export default QuestController;
