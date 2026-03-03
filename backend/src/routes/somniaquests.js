/**
 * SomniaQuest Routes
 * Public API endpoints for Somnia quest verification
 *
 * These endpoints are consumed by the Somnia team to verify
 * player task completion during Somnia quests.
 */
import { Router } from 'express';
import { SomniaQuestController } from '../controllers/SomniaQuestController.js';
import { somniaQuestLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public: Somnia team calls this to verify a player
// GET /api/somniaquests/verify-player?wallet=0xADDRESS
router.get('/verify-player', somniaQuestLimiter, SomniaQuestController.verifyPlayer);

// Internal: Frontend calls this to show detailed progress
// GET /api/somniaquests/progress?wallet=0xADDRESS
router.get('/progress', somniaQuestLimiter, SomniaQuestController.getProgress);

// Internal: Frontend calls this to get a signature for Quest Badge mint (on-chain gate)
// GET /api/somniaquests/badge-mint-signature?wallet=0xADDRESS
router.get('/badge-mint-signature', somniaQuestLimiter, SomniaQuestController.getBadgeMintSignature);

// Internal: Admin panel checks if connected wallet is the Quest Badge signer (view permission)
// GET /api/somniaquests/quest-badge-signer-check?address=0xADDRESS
router.get('/quest-badge-signer-check', somniaQuestLimiter, SomniaQuestController.getQuestBadgeSignerCheck);

export { router as somniaQuestRoutes };
