/**
 * Quest Routes
 * API endpoints for SomniaQuest integration
 */
import { Router } from 'express';
import { QuestController } from '../controllers/QuestController.js';
import { validateWalletAddress } from '../middleware/validation.js';
import { questGetLimiter, questPostLimiter } from '../middleware/rateLimiter.js';
import { authenticateToken } from '../middleware/auth.js';

const router = Router();

// Log activity (POST /api/quest/activity) — requires authentication
router.post('/activity', questPostLimiter, authenticateToken, QuestController.logActivity);

// Quest summary (daily + one-time)
// GET /api/quest/summary/:address
router.get('/summary/:address', questGetLimiter, validateWalletAddress, QuestController.getQuestSummary);

// Quest status check endpoints (with higher rate limit for polling)
// GET /api/quest/swap-somi-wsomi/:address
router.get('/swap-somi-wsomi/:address', questGetLimiter, validateWalletAddress, QuestController.checkSwapQuest);

// GET /api/quest/domain-purchase/:address
router.get('/domain-purchase/:address', questGetLimiter, validateWalletAddress, QuestController.checkDomainQuest);

// GET /api/quest/nft-mint/:address
router.get('/nft-mint/:address', questGetLimiter, validateWalletAddress, QuestController.checkNFTQuest);

// GET /api/quest/game-play/:address
router.get('/game-play/:address', questGetLimiter, validateWalletAddress, QuestController.checkGameQuest);

// Get user activities (recent quest activities / game plays)
router.get('/activities/:address', questGetLimiter, validateWalletAddress, QuestController.getUserActivities);

// Public: domains sold through this app since 1 March 2026 (for domain building modal)
router.get('/domain-sales-count', questGetLimiter, QuestController.getDomainSalesCount);

export { router as questRoutes };
