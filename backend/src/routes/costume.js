import { Router } from 'express';
import { checkOwnership, purchaseCostume, getCostumeInfo, syncCostumeXP } from '../controllers/CostumeController.js';
import { authenticateToken, optionalAuth } from '../middleware/auth.js';
import { costumeWriteLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public-ish: if authenticated and playerAddress omitted, defaults to req.user.walletAddress
router.get('/check', optionalAuth, checkOwnership);

// Protected: on-chain verified purchase for authenticated wallet
router.post('/purchase', costumeWriteLimiter, authenticateToken, purchaseCostume);
router.get('/info', getCostumeInfo);
router.get('/sync-xp', costumeWriteLimiter, authenticateToken, syncCostumeXP);

export const costumeRoutes = router;
