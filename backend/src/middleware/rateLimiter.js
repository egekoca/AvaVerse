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
