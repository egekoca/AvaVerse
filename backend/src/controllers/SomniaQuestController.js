/**
 * SomniaQuestController
 * Handles Somnia quest verification for external quest integration.
 *
 * Public endpoint consumed by the Somnia team to verify whether a player
 * has completed the required in-app tasks for a Somnia quest.
 *
 * GET /api/somniaquests/verify-player?wallet=0xADDRESS
 */
import { QuestActivity } from '../models/QuestActivity.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';

/**
 * Somnia quest definitions.
 * Each entry maps a response key to a query against `user_quest_activities`.
 *
 * - activityType : the `activity_type` column value
 * - metadataFilter : optional JSONB key-value pairs (matched via ->>)
 * - threshold : minimum count required to mark the quest as completed
 */
const EVENT_QUESTS = [
  {
    key: 'swap_2',
    activityTypes: ['swap_somi_usdc', 'swap_usdc_somi'],  // only SOMI-USDC pair counts
    metadataFilter: null,
    threshold: 2,
    prefixMatch: false,
    minAmount: 10,               // minimum 10 SOMI value per swap
  },
  {
    key: 'play_5_coinflip',
    activityType: 'game_play',
    metadataFilter: { gameType: 'coinflip' },
    threshold: 5,
    prefixMatch: false,
  },
  {
    key: 'play_5_voidrun',
    activityType: 'game_play',
    metadataFilter: { gameType: 'voidrun' },
    threshold: 5,
    prefixMatch: false,
  },
  {
    key: 'win_1_game',
    activityType: 'game_play',
    metadataFilter: { outcome: 'win' },
    threshold: 1,
    prefixMatch: false,
  },
  {
    key: 'mint_quest_badge',
    activityType: 'nft_mint',
    metadataFilter: null,
    threshold: 1,
    prefixMatch: false,
  },
];

export class SomniaQuestController {
  /**
   * Verify player quest progress
   *
   * GET /api/somniaquests/verify-player?wallet=0xADDRESS
   *
   * Always returns HTTP 200 with a clear JSON body.
   * Case-insensitive wallet handling (lowercased internally).
   *
   * Response:
   * {
   *   "wallet": "0x...",
   *   "swap_2": true,
   *   "play_5_coinflip": false,
   *   "play_5_voidrun": false,
   *   "win_1_game": true,
   *   "mint_quest_badge": false,
   *   "completed": false
   * }
   */
  static async verifyPlayer(req, res) {
    const wallet = req.query.wallet;

    if (!wallet) {
      // Still return 200 per Somnia spec — but indicate missing wallet
      return res.json({
        wallet: null,
        error: 'wallet query parameter is required',
        completed: false,
      });
    }

    const normalizedWallet = wallet.toLowerCase();

    try {
      // Run all quest counts in parallel
      const counts = await Promise.all(
        EVENT_QUESTS.map((q) => {
          if (q.activityTypes) {
            // Multiple activity types — sum counts from each
            return Promise.all(
              q.activityTypes.map((at) =>
                QuestActivity.countActivities(normalizedWallet, at, q.metadataFilter, false, q.minAmount)
              )
            ).then((results) => results.reduce((sum, c) => sum + c, 0));
          }
          return QuestActivity.countActivities(normalizedWallet, q.activityType, q.metadataFilter, q.prefixMatch);
        })
      );

      // Build response
      const result = { wallet: normalizedWallet };
      let allCompleted = true;

      EVENT_QUESTS.forEach((q, idx) => {
        const done = counts[idx] >= q.threshold;
        result[q.key] = done;
        if (!done) allCompleted = false;
      });

      result.completed = allCompleted;

      return res.json(result);
    } catch (error) {
      logError(error, 'SomniaQuestController.verifyPlayer');
      // Always return 200 per Somnia spec
      const fallback = { wallet: normalizedWallet, completed: false };
      EVENT_QUESTS.forEach((q) => { fallback[q.key] = false; });
      return res.json(fallback);
    }
  }

  /**
   * Get detailed quest progress with counts (for frontend UI)
   *
   * GET /api/somniaquests/progress?wallet=0xADDRESS
   *
   * Response includes current count and target for each quest.
   */
  static async getProgress(req, res) {
    const wallet = req.query.wallet;

    if (!wallet) {
      return res.status(400).json({ error: 'wallet query parameter is required' });
    }

    const normalizedWallet = wallet.toLowerCase();

    try {
      const counts = await Promise.all(
        EVENT_QUESTS.map((q) => {
          if (q.activityTypes) {
            return Promise.all(
              q.activityTypes.map((at) =>
                QuestActivity.countActivities(normalizedWallet, at, q.metadataFilter, false, q.minAmount)
              )
            ).then((results) => results.reduce((sum, c) => sum + c, 0));
          }
          return QuestActivity.countActivities(normalizedWallet, q.activityType, q.metadataFilter, q.prefixMatch);
        })
      );

      const quests = EVENT_QUESTS.map((q, idx) => ({
        key: q.key,
        current: counts[idx],
        target: q.threshold,
        completed: counts[idx] >= q.threshold,
      }));

      const allCompleted = quests.every((q) => q.completed);

      return res.json({
        wallet: normalizedWallet,
        quests,
        completed: allCompleted,
      });
    } catch (error) {
      logError(error, 'SomniaQuestController.getProgress');
      return res.status(500).json(formatErrorResponse('Unable to fetch quest progress', error.message));
    }
  }
}

export default SomniaQuestController;
