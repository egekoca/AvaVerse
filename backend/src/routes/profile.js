/**
 * Profile Routes
 * API endpoints for user profiles
 */
import { Router } from 'express';
import { ProfileController } from '../controllers/ProfileController.js';
import {
  validateWalletAddress,
  validatePosition,
  validateNFT,
  validateLeaderboardLimit
} from '../middleware/validation.js';
import { authenticateToken, verifyWalletAddress } from '../middleware/auth.js';

const router = Router();

// Public routes (no authentication required)
// Get leaderboard
router.get('/leaderboard', validateLeaderboardLimit, ProfileController.getLeaderboard);

// Somnia Domain Lookup (Proxy to avoid CORS)
// SECURITY: Changed from GET /domain/:address to POST /domain/lookup to prevent wallet addresses in URLs
router.post('/domain/lookup', ProfileController.getSomniaDomain);

// Lending daily XP status (authenticated) — must be before /:address
router.get('/me/lending-xp', authenticateToken, ProfileController.getLendingXpStatus);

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

// Claim reward for a verified on-chain transaction (XP + stats + quest activity)
// SECURITY: Verifies tx hash on-chain before granting rewards. Dedup via verified_transactions table.
router.post(
  '/me/claim-reward',
  authenticateToken,
  ProfileController.claimReward
);


// Add XP — DEPRECATED: Use POST /me/claim-reward instead
// Kept for backward compatibility but returns 410 Gone
router.post(
  '/:address/xp', 
  authenticateToken,
  (req, res) => res.status(410).json({ error: 'Deprecated. Use POST /me/claim-reward with a verified tx hash.' })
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

// Update stats — DEPRECATED: Use POST /me/claim-reward instead
// Kept for backward compatibility but returns 410 Gone
router.post(
  '/:address/stats', 
  authenticateToken,
  (req, res) => res.status(410).json({ error: 'Deprecated. Use POST /me/claim-reward with a verified tx hash.' })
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
