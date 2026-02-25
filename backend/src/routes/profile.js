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
// SECURITY: Changed from GET /domain/:address to POST /domain/lookup to prevent wallet addresses in URLs
router.post('/domain/lookup', ProfileController.getSomniaDomain);

// Get profile by address (public - anyone can view profiles)
router.get('/:address', validateWalletAddress, ProfileController.getProfile);

// Protected routes (authentication required)
// Create or update profile (wallet address from JWT token, not URL)
router.post(
  '/me', 
  authenticateToken,
  ProfileController.createOrUpdateProfile
);
router.put(
  '/me', 
  authenticateToken,
  ProfileController.createOrUpdateProfile
);

// Re-resolve and persist the user's .somi domain from Somnia API
router.post(
  '/me/refresh-domain',
  authenticateToken,
  ProfileController.refreshDomain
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

// Update visual config (costume/appearance)
router.put(
  '/:address/visual-config', 
  authenticateToken,
  verifyWalletAddress,
  validateWalletAddress, 
  ProfileController.updateVisualConfig
);

export { router as profileRoutes };
