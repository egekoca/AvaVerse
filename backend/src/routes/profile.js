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
import { authenticateToken, verifyWalletAddress } from '../middleware/auth.js';
import { xpLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Public routes (no authentication required)
// Get leaderboard
router.get('/leaderboard', validateLeaderboardLimit, ProfileController.getLeaderboard);

// Somnia Domain Lookup (Proxy to avoid CORS)
router.get('/domain/:address', validateWalletAddress, ProfileController.getSomniaDomain);

// Get profile by address (public - anyone can view profiles)
router.get('/:address', validateWalletAddress, ProfileController.getProfile);

// Protected routes (authentication required)
// Create or update profile
router.post(
  '/:address', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  ProfileController.createOrUpdateProfile
);
router.put(
  '/:address', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  ProfileController.createOrUpdateProfile
);

// Add XP (with rate limiting and validation)
router.post(
  '/:address/xp', 
  authenticateToken,
  verifyWalletAddress,
  xpLimiter, 
  validateWalletAddress, 
  validateXPAmount, 
  ProfileController.addXP
);

// Add NFT
router.post(
  '/:address/nfts', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  validateNFT, 
  ProfileController.addNFT
);

// Update stats
router.post(
  '/:address/stats', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  validateStats, 
  ProfileController.updateStats
);

// Update position
router.post(
  '/:address/position', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  validatePosition, 
  ProfileController.updatePosition
);

export { router as profileRoutes };
