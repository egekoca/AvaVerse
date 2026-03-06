/**
 * AuthController
 * Handles Web3 authentication using SIWE (Sign-In With Ethereum) standard
 * 
 * @class AuthController
 * @description Controller for managing authentication flow: nonce generation,
 * signature verification, JWT token issuance, and session management.
 */
import jwt from 'jsonwebtoken';
import { ethers } from 'ethers';
import { AuthNonce } from '../models/AuthNonce.js';
import { User } from '../models/User.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';
import { resolvePrimaryDomain } from '../utils/domainResolver.js';

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error('JWT_SECRET environment variable is required. Please set it in your .env file.');
}
const JWT_ACCESS_EXPIRES_IN = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';
const NONCE_EXPIRY_MINUTES = parseInt(process.env.NONCE_EXPIRY_MINUTES || '5', 10);
const DOMAIN = process.env.DOMAIN || 'localhost:4000';

/**
 * Generate nonce for wallet address
 * GET /api/auth/nonce/:address
 * 
 * @param {Object} req - Express request object
 * @param {Object} req.params - Request parameters
 * @param {string} req.params.address - Wallet address
 * @param {Object} res - Express response object
 * @returns {Promise<void>}
 */
export class AuthController {
  static async getNonce(req, res) {
    // SECURITY: Get address from POST body, not URL params
    // This prevents wallet addresses from appearing in server logs, browser history, and referrer headers
    const { address } = req.body;
    
    if (!address) {
      return res.status(400).json({ error: 'Wallet address required' });
    }

    // Validate address format
    if (!/^0x[a-fA-F0-9]{40}$/i.test(address)) {
      return res.status(400).json({ error: 'Invalid wallet address format' });
    }

    try {
      // Create nonce
      const authNonce = await AuthNonce.create(address, NONCE_EXPIRY_MINUTES);
      
      // Generate SIWE-compliant message
      const timestamp = new Date().toISOString();
      const message = `Welcome to SomiVerse!

Please sign this message to authenticate.

Domain: ${DOMAIN}
Wallet: ${address}
Nonce: ${authNonce.nonce}
Timestamp: ${timestamp}`;

      res.json({
        address: address.toLowerCase(),
        message,
        nonce: authNonce.nonce
      });
    } catch (error) {
      logError(error, 'AuthController.getNonce');
      
      // Provide helpful error message for RLS issues
      if (error.message?.includes('RLS') || error.message?.includes('SERVICE_ROLE_KEY')) {
        return res.status(500).json(formatErrorResponse('Configuration error', error.message));
      }
      
      res.status(500).json(formatErrorResponse('Failed to generate nonce', error.message));
    }
  }

  /**
   * Verify signature and issue JWT tokens
   * POST /api/auth/verify
   * Body: { address, message, signature }
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.body - Request body
   * @param {string} req.body.address - Wallet address
   * @param {string} req.body.message - Signed message
   * @param {string} req.body.signature - Signature from wallet
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   */
  static async verifySignature(req, res) {
    const { address, message, signature } = req.body;

    if (!address || !message || !signature) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        message: 'Address, message, and signature are required'
      });
    }

    // Validate address format
    if (!/^0x[a-fA-F0-9]{40}$/i.test(address)) {
      return res.status(400).json({ error: 'Invalid wallet address format' });
    }

    try {
      // CRITICAL SECURITY: Verify signature FIRST, use recovered address as source of truth
      let recoveredAddress;
      try {
        recoveredAddress = ethers.verifyMessage(message, signature);
      } catch (verifyError) {
        logError(verifyError, 'AuthController.verifySignature (signature verification)');
        return res.status(401).json(formatErrorResponse('Signature verification failed', verifyError.message, 401));
      }

      // Use recovered address as source of truth (prevent address spoofing)
      const verifiedAddress = recoveredAddress.toLowerCase();
      
      // Extract nonce from message
      const nonceMatch = message.match(/Nonce:\s*([^\n]+)/);
      if (!nonceMatch) {
        return res.status(400).json({ 
          error: 'Invalid message format',
          message: 'Message must contain a nonce'
        });
      }

      const nonce = nonceMatch[1].trim();

      // Validate nonce using RECOVERED address (not body address)
      const authNonce = await AuthNonce.findAndValidate(verifiedAddress, nonce);
      if (!authNonce) {
        return res.status(401).json(formatErrorResponse('Invalid or expired nonce', 'Nonce is invalid, expired, or already used', 401));
      }

      // Mark nonce as used
      await authNonce.markAsUsed();

      // Find or create user using RECOVERED address (not body address)
      const { user, isNewUser } = await User.findOrCreate(verifiedAddress);

      // Resolve .somi domain in background (non-blocking so login stays fast)
      resolvePrimaryDomain(verifiedAddress).then(async (domain) => {
        if (domain && domain !== user.domain_name) {
          try {
            await User.updateDomainByAddress(verifiedAddress, domain);
          } catch (e) {
            console.warn('[Auth] Failed to save domain:', e.message);
          }
        }
      }).catch(() => {});

      // Generate JWT access token
      const accessToken = jwt.sign(
        {
          walletAddress: user.wallet_address,
          userId: user.id
        },
        JWT_SECRET,
        { expiresIn: JWT_ACCESS_EXPIRES_IN }
      );

      // Generate JWT refresh token
      const refreshToken = jwt.sign(
        {
          walletAddress: user.wallet_address,
          userId: user.id,
          type: 'refresh'
        },
        JWT_SECRET,
        { expiresIn: JWT_REFRESH_EXPIRES_IN }
      );

      // Set refresh token as HttpOnly cookie with security flags
      res.cookie('refreshToken', refreshToken, {
        httpOnly: true, // Prevent XSS attacks
        secure: process.env.NODE_ENV === 'production', // HTTPS only in production
        sameSite: 'strict', // CSRF protection
        path: '/api/auth', // Only send cookie to auth endpoints
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days in milliseconds
      });

      // Return access token, user info, and whether this was a newly created account
      res.json({
        token: accessToken,
        user: {
          id: user.id,
          wallet_address: user.wallet_address,
          domain_name: user.domain_name || null,
          xp: user.xp,
          level: user.level,
          avatar: user.avatar,
          visual_config: user.visual_config
        },
        isNewUser: !!isNewUser
      });
    } catch (error) {
      logError(error, 'AuthController.verifySignature');
      res.status(500).json(formatErrorResponse('Failed to verify signature', error.message));
    }
  }

  /**
   * Refresh access token using refresh token
   * POST /api/auth/refresh
   * 
   * @param {Object} req - Express request object
   * @param {Object} req.cookies - Request cookies
   * @param {string} req.cookies.refreshToken - Refresh token
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   */
  static async refreshToken(req, res) {
    const refreshToken = req.cookies.refreshToken;

    if (!refreshToken) {
      return res.status(401).json({ 
        error: 'Unauthorized',
        message: 'No refresh token provided'
      });
    }

    try {
      // Verify refresh token
      const decoded = jwt.verify(refreshToken, JWT_SECRET);

      if (decoded.type !== 'refresh') {
        return res.status(403).json({ 
          error: 'Forbidden',
          message: 'Invalid token type'
        });
      }

      // SECURITY: Verify wallet address from request (if provided) matches token
      // This prevents address spoofing when refreshing
      const requestAddress = req.body?.address || req.headers['x-wallet-address'];
      if (requestAddress) {
        if (decoded.walletAddress.toLowerCase() !== requestAddress.toLowerCase()) {
          // Address mismatch - invalidate session
          res.clearCookie('refreshToken', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            path: '/api/auth'
          });
          return res.status(403).json({ 
            error: 'Forbidden',
            message: 'Wallet address mismatch. Please authenticate again.'
          });
        }
      }

      // Generate new access token
      const accessToken = jwt.sign(
        {
          walletAddress: decoded.walletAddress,
          userId: decoded.userId
        },
        JWT_SECRET,
        { expiresIn: JWT_ACCESS_EXPIRES_IN }
      );

      res.json({
        token: accessToken,
        walletAddress: decoded.walletAddress // Return address for frontend validation
      });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        // Clear invalid cookie
        res.clearCookie('refreshToken', {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/api/auth'
        });
        return res.status(401).json({ 
          error: 'Unauthorized',
          message: 'Refresh token has expired. Please authenticate again.'
        });
      }

      logError(error, 'AuthController.refreshToken');
      res.status(403).json(formatErrorResponse('Invalid refresh token', error.message, 403));
    }
  }

  /**
   * Logout - clear refresh token
   * POST /api/auth/logout
   * 
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   * @returns {Promise<void>}
   */
  static async logout(req, res) {
    // Clear refresh token cookie with same security flags
    res.clearCookie('refreshToken', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/api/auth'
    });

    res.json({
      message: 'Logged out successfully'
    });
  }
}

export default AuthController;
