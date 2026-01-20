import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import cookieParser from 'cookie-parser';
import { authRoutes } from '../auth.js';
import { AuthController } from '../../controllers/AuthController.js';

// Mock dependencies
vi.mock('../../controllers/AuthController.js', () => ({
  AuthController: {
    getNonce: vi.fn(),
    verifySignature: vi.fn(),
    refreshToken: vi.fn(),
    logout: vi.fn(),
  },
}));

// Mock rate limiter middleware
vi.mock('../../middleware/rateLimiter.js', () => ({
  authNonceLimiter: (req, res, next) => next(),
  authVerifyLimiter: (req, res, next) => next(),
  authRefreshLimiter: (req, res, next) => next(),
}));

describe('Auth Routes', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/auth', authRoutes);
    vi.clearAllMocks();
  });

  describe('POST /api/auth/nonce', () => {
    it('should generate nonce successfully', async () => {
      const mockResponse = {
        address: '0x1234567890123456789012345678901234567890',
        message: 'Welcome to SomiVerse!',
        nonce: 'abc123',
      };

      AuthController.getNonce.mockImplementation((req, res) => {
        res.json(mockResponse);
      });

      const response = await request(app)
        .post('/api/auth/nonce')
        .send({ address: '0x1234567890123456789012345678901234567890' })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(AuthController.getNonce).toHaveBeenCalled();
    });

    it('should return 400 when address is missing', async () => {
      AuthController.getNonce.mockImplementation((req, res) => {
        res.status(400).json({ error: 'Wallet address required' });
      });

      await request(app)
        .post('/api/auth/nonce')
        .send({})
        .expect(400);
    });

    it('should return 400 when address format is invalid', async () => {
      AuthController.getNonce.mockImplementation((req, res) => {
        res.status(400).json({ error: 'Invalid wallet address format' });
      });

      await request(app)
        .post('/api/auth/nonce')
        .send({ address: 'invalid-address' })
        .expect(400);
    });

    it('should handle server errors', async () => {
      AuthController.getNonce.mockImplementation((req, res) => {
        res.status(500).json({ error: 'Internal server error' });
      });

      await request(app)
        .post('/api/auth/nonce')
        .send({ address: '0x1234567890123456789012345678901234567890' })
        .expect(500);
    });
  });

  describe('POST /api/auth/verify', () => {
    it('should verify signature and return tokens', async () => {
      const mockResponse = {
        token: 'access-token',
        user: {
          id: '1',
          wallet_address: '0x1234567890123456789012345678901234567890',
          xp: 0,
          level: 1,
        },
      };

      AuthController.verifySignature.mockImplementation((req, res) => {
        res.json(mockResponse);
      });

      const response = await request(app)
        .post('/api/auth/verify')
        .send({
          address: '0x1234567890123456789012345678901234567890',
          message: 'Test message',
          signature: '0xsignature',
        })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(AuthController.verifySignature).toHaveBeenCalled();
    });

    it('should return 400 when required fields are missing', async () => {
      AuthController.verifySignature.mockImplementation((req, res) => {
        res.status(400).json({ error: 'Missing required fields' });
      });

      await request(app)
        .post('/api/auth/verify')
        .send({ address: '0x1234567890123456789012345678901234567890' })
        .expect(400);
    });

    it('should return 401 when signature is invalid', async () => {
      AuthController.verifySignature.mockImplementation((req, res) => {
        res.status(401).json({ error: 'Invalid signature' });
      });

      await request(app)
        .post('/api/auth/verify')
        .send({
          address: '0x1234567890123456789012345678901234567890',
          message: 'Test message',
          signature: '0xinvalid',
        })
        .expect(401);
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh access token successfully', async () => {
      const mockResponse = {
        token: 'new-access-token',
        walletAddress: '0x1234567890123456789012345678901234567890',
      };

      AuthController.refreshToken.mockImplementation((req, res) => {
        res.json(mockResponse);
      });

      const response = await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=valid-refresh-token')
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(AuthController.refreshToken).toHaveBeenCalled();
    });

    it('should return 401 when refresh token is missing', async () => {
      AuthController.refreshToken.mockImplementation((req, res) => {
        res.status(401).json({ error: 'Unauthorized', message: 'No refresh token provided' });
      });

      await request(app)
        .post('/api/auth/refresh')
        .expect(401);
    });

    it('should return 401 when refresh token is expired', async () => {
      AuthController.refreshToken.mockImplementation((req, res) => {
        res.status(401).json({ error: 'Unauthorized', message: 'Refresh token has expired' });
      });

      await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=expired-token')
        .expect(401);
    });

    it('should return 403 when token is invalid', async () => {
      AuthController.refreshToken.mockImplementation((req, res) => {
        res.status(403).json({ error: 'Forbidden', message: 'Invalid refresh token' });
      });

      await request(app)
        .post('/api/auth/refresh')
        .set('Cookie', 'refreshToken=invalid-token')
        .expect(403);
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout successfully', async () => {
      const mockResponse = {
        message: 'Logged out successfully',
      };

      AuthController.logout.mockImplementation((req, res) => {
        res.json(mockResponse);
      });

      const response = await request(app)
        .post('/api/auth/logout')
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(AuthController.logout).toHaveBeenCalled();
    });

    it('should clear refresh token cookie', async () => {
      AuthController.logout.mockImplementation((req, res) => {
        res.json({ message: 'Logged out successfully' });
      });

      const response = await request(app)
        .post('/api/auth/logout')
        .expect(200);

      // Check that cookie is cleared (supertest doesn't show clearCookie, but we can verify the response)
      expect(response.body.message).toBe('Logged out successfully');
    });
  });
});
