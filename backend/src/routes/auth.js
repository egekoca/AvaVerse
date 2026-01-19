/**
 * Auth Routes
 * API endpoints for Web3 authentication
 */
import { Router } from 'express';
import { AuthController } from '../controllers/AuthController.js';
import { validateWalletAddress } from '../middleware/validation.js';
import { 
  authNonceLimiter, 
  authVerifyLimiter, 
  authRefreshLimiter 
} from '../middleware/rateLimiter.js';

const router = Router();

// Get nonce for wallet address
// SECURITY: Changed from GET /nonce/:address to POST /nonce to prevent wallet addresses in URLs
router.post(
  '/nonce', 
  authNonceLimiter,
  AuthController.getNonce
);

// Verify signature and get tokens
router.post(
  '/verify', 
  authVerifyLimiter,
  AuthController.verifySignature
);

// Refresh access token
router.post(
  '/refresh', 
  authRefreshLimiter,
  AuthController.refreshToken
);

// Logout
router.post(
  '/logout', 
  AuthController.logout
);

export { router as authRoutes };
