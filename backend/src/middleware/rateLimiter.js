/**
 * Rate Limiting Middleware
 * Endpoint-specific rate limiters for API protection
 */
import rateLimit from 'express-rate-limit';

// Global rate limiter (300 requests per minute)
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 2000, // 300 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
});

// XP endpoint rate limiter (30 requests per minute)
export const xpLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 30 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'XP endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Profile endpoint rate limiter (60 requests per minute)
export const profileLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Profile endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Game endpoint rate limiter (180 requests per minute)
export const gameLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10000, // 180 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Game endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Quest GET endpoint rate limiter (240 requests per minute - for SomniaQuest polling)
export const questGetLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 240, // 240 requests per windowMs (SomniaQuest may poll frequently)
  message: {
    error: 'Too many requests',
    message: 'Quest status endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Quest POST endpoint rate limiter (60 requests per minute - for activity logging)
export const questPostLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // 60 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Quest activity logging rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// SomniaQuest verification endpoint rate limiter (120 requests per minute - public API for Somnia team)
export const somniaQuestLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 240, // 120 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'SomniaQuest verification endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth nonce endpoint rate limiter (30 requests per minute - increased for development)
export const authNonceLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 60 : 60, // More lenient in development
  message: {
    error: 'Too many requests',
    message: 'Nonce generation rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for localhost in development
    return process.env.NODE_ENV !== 'production' && 
           (req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1');
  }
});

// Auth verify endpoint rate limiter (20 requests per minute - increased significantly)
export const authVerifyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 30 : 60, // More lenient in development
  message: {
    error: 'Too many requests',
    message: 'Authentication rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for localhost in development
    return process.env.NODE_ENV !== 'production' && 
           (req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1');
  }
});

// Auth refresh endpoint rate limiter (30 requests per minute)
export const authRefreshLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 60 : 60, // More lenient in development
  message: {
    error: 'Too many requests',
    message: 'Token refresh rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    // Skip rate limiting for localhost in development
    return process.env.NODE_ENV !== 'production' && 
           (req.ip === '127.0.0.1' || req.ip === '::1' || req.ip === '::ffff:127.0.0.1');
  }
});

// NFT deploy/upload endpoint rate limiter (protects server-side Pinata JWT)
export const nftDeployLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 20 : 60,
  message: {
    error: 'Too many requests',
    message: 'NFT deploy endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// DeFi state-changing endpoints rate limiter (execute/deposit/mint/claim)
export const defiWriteLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 60 : 180,
  message: {
    error: 'Too many requests',
    message: 'DeFi write endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Costume write endpoints (purchase + XP sync) rate limiter
export const costumeWriteLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: process.env.NODE_ENV === 'production' ? 30 : 120,
  message: {
    error: 'Too many requests',
    message: 'Costume endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});
