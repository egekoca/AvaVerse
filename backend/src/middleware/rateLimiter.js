/**
 * Rate Limiting Middleware
 * Endpoint-specific rate limiters for API protection
 */
import rateLimit from 'express-rate-limit';

// Global rate limiter (100 requests per minute)
export const globalLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100, // 100 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Too many requests from this IP, please try again later.'
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
});

// XP endpoint rate limiter (10 requests per minute)
export const xpLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'XP endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Profile endpoint rate limiter (30 requests per minute)
export const profileLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Profile endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Game endpoint rate limiter (60 requests per minute)
export const gameLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // 60 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Game endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Quest GET endpoint rate limiter (120 requests per minute - for SomniaQuest polling)
export const questGetLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // 120 requests per windowMs (SomniaQuest may poll frequently)
  message: {
    error: 'Too many requests',
    message: 'Quest status endpoint rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Quest POST endpoint rate limiter (30 requests per minute - for activity logging)
export const questPostLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // 30 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'Quest activity logging rate limit exceeded. Please try again later.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});
