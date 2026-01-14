/**
 * Profile Routes
 * API endpoints for user profiles
 */
import { Router } from 'express';
import { ProfileController } from '../controllers/ProfileController.js';
import {
  validateWalletAddress,
  validateXPAmount,
  validatePosition,
  validateStats,
  validateNFT,
  validateLeaderboardLimit
} from '../middleware/validation.js';
import { xpLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Get leaderboard
router.get('/leaderboard', validateLeaderboardLimit, ProfileController.getLeaderboard);

// Somnia Domain Lookup (Proxy to avoid CORS)
router.get('/domain/:address', validateWalletAddress, ProfileController.getSomniaDomain);

// Get profile by address
router.get('/:address', validateWalletAddress, ProfileController.getProfile);

// Create or update profile
router.post('/:address', validateWalletAddress, ProfileController.createOrUpdateProfile);
router.put('/:address', validateWalletAddress, ProfileController.createOrUpdateProfile);

// Add XP (with rate limiting and validation)
router.post('/:address/xp', xpLimiter, validateWalletAddress, validateXPAmount, ProfileController.addXP);

// Add NFT
router.post('/:address/nfts', validateWalletAddress, validateNFT, ProfileController.addNFT);

// Update stats
router.post('/:address/stats', validateWalletAddress, validateStats, ProfileController.updateStats);

// Update position
router.post('/:address/position', validateWalletAddress, validatePosition, ProfileController.updatePosition);

export { router as profileRoutes };
