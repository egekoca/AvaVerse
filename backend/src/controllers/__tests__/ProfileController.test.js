import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfileController } from '../ProfileController.js';
import { User } from '../../models/User.js';

// Mock User model
vi.mock('../../models/User.js', () => ({
  User: {
    findByAddress: vi.fn(),
    findOrCreate: vi.fn(),
    getLeaderboard: vi.fn(),
  },
}));

// Mock fetch for getSomniaDomain
global.fetch = vi.fn();

describe('ProfileController', () => {
  let mockReq;
  let mockRes;

  beforeEach(() => {
    mockReq = {
      params: {},
      body: {},
      query: {},
    };

    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    };

    vi.clearAllMocks();
  });

  describe('getProfile', () => {
    it('should return profile when found', async () => {
      const mockUser = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 100,
        level: 2,
      };

      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      User.findByAddress.mockResolvedValue(mockUser);

      await ProfileController.getProfile(mockReq, mockRes);

      expect(User.findByAddress).toHaveBeenCalledWith(mockReq.params.address);
      expect(mockRes.json).toHaveBeenCalledWith(mockUser);
    });

    it('should return 404 when profile not found', async () => {
      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      User.findByAddress.mockResolvedValue(null);

      await ProfileController.getProfile(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Profile not found' });
    });

    it('should return 400 when address is missing', async () => {
      mockReq.params.address = null;

      await ProfileController.getProfile(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Wallet address required' });
    });

    it('should handle errors', async () => {
      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      User.findByAddress.mockRejectedValue(new Error('Database error'));

      await ProfileController.getProfile(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Internal server error' });
    });
  });

  describe('createOrUpdateProfile', () => {
    it('should create or update profile', async () => {
      const mockUser = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 0,
        level: 1,
      };

      // Address now comes from JWT middleware (req.user)
      mockReq.user = { walletAddress: '0x1234567890123456789012345678901234567890' };
      User.findOrCreate.mockResolvedValue({ user: mockUser, isNewUser: false });

      await ProfileController.createOrUpdateProfile(mockReq, mockRes);

      expect(User.findOrCreate).toHaveBeenCalledWith(mockReq.user.walletAddress);
      expect(mockRes.json).toHaveBeenCalledWith(mockUser);
    });

    it('should return 401 when address is missing in token', async () => {
      mockReq.user = null;

      await ProfileController.createOrUpdateProfile(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Unauthorized', message: 'Wallet address not found in token' });
    });
  });

  describe('addXP', () => {
    it('should add XP to profile', async () => {
      const mockUser = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 100,
        level: 2,
        visual_config: { lightColor: '#00ffff' },
        addXP: vi.fn().mockResolvedValue({
          xp: 150,
          level: 2,
          visual_config: { lightColor: '#00ffff' },
        }),
      };

      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      mockReq.body.amount = 50;
      User.findByAddress.mockResolvedValue(mockUser);

      await ProfileController.addXP(mockReq, mockRes);

      expect(mockUser.addXP).toHaveBeenCalledWith(50);
      expect(mockRes.json).toHaveBeenCalledWith({
        xp: 150,
        level: 2,
        added: 50,
        visual_config: { lightColor: '#00ffff' },
      });
    });

    it('should return 404 when profile not found', async () => {
      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      mockReq.body.amount = 50;
      User.findByAddress.mockResolvedValue(null);

      await ProfileController.addXP(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(404);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Profile not found' });
    });

    it('should return 400 when amount is missing or invalid', async () => {
      mockReq.params.address = '0x1234567890123456789012345678901234567890';
      mockReq.body.amount = null;

      await ProfileController.addXP(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Wallet address and XP amount required',
      });
    });
  });

  describe('getLeaderboard', () => {
    it('should return leaderboard', async () => {
      const mockLeaderboard = [
        { wallet_address: '0x111', xp: 1000, level: 10 },
        { wallet_address: '0x222', xp: 500, level: 5 },
      ];

      mockReq.query.limit = '10';
      User.getLeaderboard.mockResolvedValue(mockLeaderboard);

      await ProfileController.getLeaderboard(mockReq, mockRes);

      expect(User.getLeaderboard).toHaveBeenCalledWith(10);
      expect(mockRes.json).toHaveBeenCalledWith(mockLeaderboard);
    });

    it('should use default limit when not provided', async () => {
      const mockLeaderboard = [];
      mockReq.query = {};
      User.getLeaderboard.mockResolvedValue(mockLeaderboard);

      await ProfileController.getLeaderboard(mockReq, mockRes);

      expect(User.getLeaderboard).toHaveBeenCalledWith(10);
    });
  });

  describe('getSomniaDomain', () => {
    it('should return domain when found', async () => {
      mockReq.body.address = '0x1234567890123456789012345678901234567890';
      global.fetch.mockResolvedValue({
        ok: true,
        json: async () => ({
          wallet: '0x1234567890123456789012345678901234567890',
          primaryDomain: 'test.somi',
          hasPrimary: true,
        }),
      });

      await ProfileController.getSomniaDomain(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith({
        wallet: '0x1234567890123456789012345678901234567890',
        primaryDomain: 'test.somi',
        hasPrimary: true,
      });
    });

    it('should return empty result when API fails', async () => {
      mockReq.body.address = '0x1234567890123456789012345678901234567890';
      global.fetch.mockResolvedValue({
        ok: false,
      });

      await ProfileController.getSomniaDomain(mockReq, mockRes);

      expect(mockRes.json).toHaveBeenCalledWith({
        wallet: '0x1234567890123456789012345678901234567890',
        primaryDomain: null,
        hasPrimary: false,
      });
    });

    it('should return 400 when address is missing', async () => {
      mockReq.body.address = null;

      await ProfileController.getSomniaDomain(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({ error: 'Wallet address required' });
    });
  });
});
