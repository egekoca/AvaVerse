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
import { ethers } from 'ethers';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';
import { createQuestBadgeMintSignature } from '../utils/questbadge/signature.js';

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
    activityTypes: [
      'swap_somi_usdc',
      'swap_usdc_somi',
      'swap_somi_usdt',
      'swap_usdt_somi',
      'swap_somi_weth',
      'swap_weth_somi',
    ], // SOMI-USDC and SOMI-USDT  and SOMI-WETH pairs (fromToken/toToken from frontend)
    metadataFilter: null,
    threshold: 2,
    prefixMatch: false,
    minAmount: 10, // minimum 10 SOMI value per swap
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

const QUEST_BADGE_REQUIRED_KEYS = ['swap_2', 'play_5_coinflip', 'play_5_voidrun', 'win_1_game'];

export class SomniaQuestController {
  static async _countQuest(normalizedWallet, q) {
    if (q.activityTypes) {
      const counts = await Promise.all(
        q.activityTypes.map((at) =>
          QuestActivity.countActivities(normalizedWallet, at, q.metadataFilter, false, q.minAmount)
        )
      );
      return counts.reduce((sum, c) => sum + c, 0);
    }
    return QuestActivity.countActivities(normalizedWallet, q.activityType, q.metadataFilter, q.prefixMatch);
  }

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
      const counts = await Promise.all(EVENT_QUESTS.map((q) => SomniaQuestController._countQuest(normalizedWallet, q)));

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
      const counts = await Promise.all(EVENT_QUESTS.map((q) => SomniaQuestController._countQuest(normalizedWallet, q)));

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

  /**
   * Get a server signature for Somnia Quest Badge mint.
   *
   * This is the on-chain enforcement layer: the Quest Badge contract only allows mint
   * if the caller has a valid server signature.
   *
   * GET /api/somniaquests/badge-mint-signature?wallet=0xADDRESS
   *
   * Response:
   * { wallet, contractAddress, chainId, deadline, signature }
   */
  static async getBadgeMintSignature(req, res) {
    const wallet = req.query.wallet;
    if (!wallet) return res.status(400).json({ error: 'wallet query parameter is required' });
    const normalizedWallet = wallet.toLowerCase();

    const contractAddress = process.env.QUEST_BADGE_CONTRACT_ADDRESS;
    const chainIdRaw = process.env.QUEST_BADGE_CHAIN_ID || process.env.CHAIN_ID || '5031';
    const chainId = Number(chainIdRaw);

    const pk = process.env.QUEST_BADGE_ADMIN_PRIVATE_KEY || process.env.VOIDRUN_ADMIN_PRIVATE_KEY;
    if (!pk) return res.status(503).json({ error: 'Quest badge signer is not configured' });
    if (!contractAddress || !ethers.isAddress(contractAddress)) {
      return res.status(503).json({ error: 'Quest badge contract is not configured' });
    }
    if (!Number.isFinite(chainId) || chainId <= 0) {
      return res.status(503).json({ error: 'Quest badge chainId is not configured' });
    }

    try {
      const signer = new ethers.Wallet(pk);
      const backendSignerAddress = signer.address;

      const expectedSigner = (process.env.SOMNIA_QUEST_BADGE_SIGNER || '').trim().toLowerCase();
      if (expectedSigner && backendSignerAddress.toLowerCase() !== expectedSigner) {
        return res.status(503).json({
          error: 'Quest badge signer mismatch between backend private key and SOMNIA_QUEST_BADGE_SIGNER',
        });
      }
      // Evaluate required quests (exclude mint_quest_badge itself)
      const required = EVENT_QUESTS.filter((q) => QUEST_BADGE_REQUIRED_KEYS.includes(q.key));
      const counts = await Promise.all(required.map((q) => SomniaQuestController._countQuest(normalizedWallet, q)));

      const missing = required.map((q, idx) => ({
        key: q.key,
        current: counts[idx],
        target: q.threshold,
        completed: counts[idx] >= q.threshold,
      })).filter((q) => !q.completed);

      if (missing.length > 0) {
        return res.status(403).json({
          wallet: normalizedWallet,
          eligible: false,
          error: 'SomniaQuests incomplete',
          missing,
        });
      }

      const deadline = Math.floor(Date.now() / 1000) + 10 * 60; // 10 minutes
      const signature = await createQuestBadgeMintSignature(
        signer,
        contractAddress,
        chainId,
        normalizedWallet,
        deadline
      );

      return res.json({
        wallet: normalizedWallet,
        eligible: true,
        contractAddress,
        chainId,
        deadline,
        signature,
      });
    } catch (error) {
      logError(error, 'SomniaQuestController.getBadgeMintSignature');
      return res.status(500).json(formatErrorResponse('Unable to create mint signature', error.message));
    }
  }

  /**
   * Check if the given address is the Quest Badge signer (from backend SOMNIA_QUEST_BADGE_SIGNER).
   * Used by the admin panel to allow the signer wallet to view the Quest Badge treasury.
   *
   * GET /api/somniaquests/quest-badge-signer-check?address=0xADDRESS
   * Response: { isQuestBadgeSigner: boolean }
   */
  static getQuestBadgeSignerCheck(req, res) {
    const address = (req.query.address || '').trim();
    if (!address) {
      return res.json({ isQuestBadgeSigner: false });
    }
    const signerAddress = (process.env.SOMNIA_QUEST_BADGE_SIGNER || '').trim().toLowerCase();
    const isQuestBadgeSigner =
      signerAddress.length > 0 && address.toLowerCase() === signerAddress;
    return res.json({ isQuestBadgeSigner: !!isQuestBadgeSigner });
  }
}

export default SomniaQuestController;
