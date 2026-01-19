import { describe, it, expect, beforeEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import { profileRoutes } from '../profile.js';
import { ProfileController } from '../../controllers/ProfileController.js';
import { User } from '../../models/User.js';

// Mock dependencies
vi.mock('../../controllers/ProfileController.js', () => ({
  ProfileController: {
    getProfile: vi.fn(),
    createOrUpdateProfile: vi.fn(),
    addXP: vi.fn(),
    addNFT: vi.fn(),
    updateStats: vi.fn(),
    updatePosition: vi.fn(),
    getLeaderboard: vi.fn(),
    getSomniaDomain: vi.fn(),
  },
}));

vi.mock('../../models/User.js', () => ({
  User: {
    findByAddress: vi.fn(),
    findOrCreate: vi.fn(),
  },
}));

// Mock rate limiter middleware
vi.mock('../../middleware/rateLimiter.js', () => ({
  profileLimiter: (req, res, next) => next(),
  xpLimiter: (req, res, next) => next(),
}));

// Mock validation middleware
vi.mock('../../middleware/validation.js', () => ({
  validateWalletAddress: (req, res, next) => next(),
  validateXPAmount: (req, res, next) => next(),
  validatePosition: (req, res, next) => next(),
  validateStats: (req, res, next) => next(),
  validateNFT: (req, res, next) => next(),
  validateLeaderboardLimit: (req, res, next) => next(),
}));

// Mock auth middleware to bypass JWT verification in route tests
vi.mock('../../middleware/auth.js', () => ({
  authenticateToken: (req, res, next) => {
    // Simulate authenticated user
    req.user = { walletAddress: '0x1234567890123456789012345678901234567890', userId: '1' };
    next();
  },
  verifyWalletAddress: (req, res, next) => next(),
}));

describe('Profile Routes', () => {
  let app;

  beforeEach(() => {
    app = express();
    app.use(express.json());
    app.use('/api/profile', profileRoutes);
    vi.clearAllMocks();
  });

  describe('GET /api/profile/:address', () => {
    it('should get profile by address', async () => {
      const mockProfile = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 100,
        level: 2,
      };

      ProfileController.getProfile.mockImplementation((req, res) => {
        res.json(mockProfile);
      });

      const response = await request(app)
        .get('/api/profile/0x1234567890123456789012345678901234567890')
        .expect(200);

      expect(response.body).toEqual(mockProfile);
      expect(ProfileController.getProfile).toHaveBeenCalled();
    });

    it('should return 400 for invalid address', async () => {
      ProfileController.getProfile.mockImplementation((req, res) => {
        res.status(400).json({ error: 'Wallet address required' });
      });

      await request(app)
        .get('/api/profile/not-an-address')
        .expect(400);
    });
  });

  describe('POST /api/profile/me', () => {
    it('should create or update profile', async () => {
      const mockProfile = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 0,
        level: 1,
      };

      ProfileController.createOrUpdateProfile.mockImplementation((req, res) => {
        res.json(mockProfile);
      });

      const response = await request(app)
        .post('/api/profile/me')
        .expect(200);

      expect(response.body).toEqual(mockProfile);
      expect(ProfileController.createOrUpdateProfile).toHaveBeenCalled();
    });
  });

  describe('POST /api/profile/:address/xp', () => {
    it('should add XP to profile', async () => {
      const mockResponse = {
        xp: 150,
        level: 2,
        added: 50,
        visual_config: { lightColor: '#00ffff' },
      };

      ProfileController.addXP.mockImplementation((req, res) => {
        res.json(mockResponse);
      });

      const response = await request(app)
        .post('/api/profile/0x1234567890123456789012345678901234567890/xp')
        .send({ amount: 50 })
        .expect(200);

      expect(response.body).toEqual(mockResponse);
      expect(ProfileController.addXP).toHaveBeenCalled();
    });

    it('should return 400 for invalid XP amount', async () => {
      ProfileController.addXP.mockImplementation((req, res) => {
        res.status(400).json({ error: 'Wallet address and XP amount required' });
      });

      await request(app)
        .post('/api/profile/0x1234567890123456789012345678901234567890/xp')
        .send({ amount: 'invalid' })
        .expect(400);
    });
  });

  describe('GET /api/profile/leaderboard', () => {
    it('should get leaderboard', async () => {
      const mockLeaderboard = [
        { wallet_address: '0x111', xp: 1000, level: 10 },
        { wallet_address: '0x222', xp: 500, level: 5 },
      ];

      ProfileController.getLeaderboard.mockImplementation((req, res) => {
        res.json(mockLeaderboard);
      });

      const response = await request(app)
        .get('/api/profile/leaderboard')
        .query({ limit: '10' })
        .expect(200);

      expect(response.body).toEqual(mockLeaderboard);
      expect(ProfileController.getLeaderboard).toHaveBeenCalled();
    });
  });

  describe('POST /api/profile/domain/lookup', () => {
    it('should get Somnia domain', async () => {
      const mockDomain = {
        wallet: '0x1234567890123456789012345678901234567890',
        primaryDomain: 'test.somi',
        hasPrimary: true,
      };

      ProfileController.getSomniaDomain.mockImplementation((req, res) => {
        res.json(mockDomain);
      });

      const response = await request(app)
        .post('/api/profile/domain/lookup')
        .send({ address: '0x1234567890123456789012345678901234567890' })
        .expect(200);

      expect(response.body).toEqual(mockDomain);
      expect(ProfileController.getSomniaDomain).toHaveBeenCalled();
    });
  });
});
