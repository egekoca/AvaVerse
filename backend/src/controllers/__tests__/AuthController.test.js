import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthController } from '../AuthController.js';
import { AuthNonce } from '../../models/AuthNonce.js';
import { User } from '../../models/User.js';
import jwt from 'jsonwebtoken';
import { ethers } from 'ethers';

// Mock dependencies
vi.mock('../../models/AuthNonce.js', () => ({
  AuthNonce: {
    create: vi.fn(),
    findAndValidate: vi.fn(),
  },
}));

vi.mock('../../models/User.js', () => ({
  User: {
    findOrCreate: vi.fn(),
  },
}));

vi.mock('jsonwebtoken', () => ({
  default: {
    sign: vi.fn(),
    verify: vi.fn(),
  },
}));

vi.mock('ethers', () => ({
  ethers: {
    verifyMessage: vi.fn(),
  },
}));

describe('AuthController', () => {
  let mockReq;
  let mockRes;

  beforeEach(() => {
    mockReq = {
      body: {},
      cookies: {},
      headers: {},
    };

    mockRes = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
      cookie: vi.fn().mockReturnThis(),
      clearCookie: vi.fn().mockReturnThis(),
    };

    vi.clearAllMocks();
    
    // Set default env vars
    process.env.JWT_SECRET = 'test-secret-key';
    process.env.JWT_ACCESS_EXPIRES_IN = '15m';
    process.env.JWT_REFRESH_EXPIRES_IN = '7d';
    process.env.NONCE_EXPIRY_MINUTES = '5';
    process.env.DOMAIN = 'localhost:4000';
  });

  describe('getNonce', () => {
    it('should generate nonce successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonce = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: 'abc123',
        expires_at: new Date().toISOString(),
        used: false,
      };

      mockReq.body.address = mockAddress;
      AuthNonce.create.mockResolvedValue(mockNonce);

      await AuthController.getNonce(mockReq, mockRes);

      expect(AuthNonce.create).toHaveBeenCalledWith(mockAddress, 5);
      expect(mockRes.json).toHaveBeenCalledWith({
        address: mockAddress.toLowerCase(),
        message: expect.stringContaining('Welcome to SomiVerse!'),
        nonce: 'abc123',
      });
    });

    it('should return 400 when address is missing', async () => {
      mockReq.body.address = null;

      await AuthController.getNonce(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Wallet address required',
      });
    });

    it('should return 400 when address format is invalid', async () => {
      mockReq.body.address = 'invalid-address';

      await AuthController.getNonce(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid wallet address format',
      });
    });

    it('should handle RLS errors', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      mockReq.body.address = mockAddress;
      
      const rlsError = new Error('RLS policy error: Backend must use SUPABASE_SERVICE_ROLE_KEY');
      AuthNonce.create.mockRejectedValue(rlsError);

      await AuthController.getNonce(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Configuration error',
        message: expect.stringContaining('RLS'),
      });
    });

    it('should handle general errors', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      mockReq.body.address = mockAddress;
      
      AuthNonce.create.mockRejectedValue(new Error('Database error'));

      await AuthController.getNonce(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Internal server error',
        message: 'Database error',
      });
    });
  });

  describe('verifySignature', () => {
    const mockAddress = '0x1234567890123456789012345678901234567890';
    const mockMessage = `Welcome to SomiVerse!

Please sign this message to authenticate.

Domain: localhost:4000
Wallet: ${mockAddress}
Nonce: abc123
Timestamp: 2024-01-01T00:00:00.000Z`;
    const mockSignature = '0xsignature';

    it('should verify signature and issue tokens successfully', async () => {
      const mockUser = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        xp: 0,
        level: 1,
        avatar: 'titan-mech',
        visual_config: { lightColor: '#00ffff' },
      };

      const mockNonce = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: 'abc123',
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        used: false,
        markAsUsed: vi.fn().mockResolvedValue(undefined),
      };

      mockReq.body = {
        address: mockAddress,
        message: mockMessage,
        signature: mockSignature,
      };

      ethers.verifyMessage.mockReturnValue(mockAddress);
      AuthNonce.findAndValidate.mockResolvedValue(mockNonce);
      User.findOrCreate.mockResolvedValue({ user: mockUser, isNewUser: false });
      jwt.sign.mockReturnValue('mock-token');

      await AuthController.verifySignature(mockReq, mockRes);

      expect(ethers.verifyMessage).toHaveBeenCalledWith(mockMessage, mockSignature);
      expect(AuthNonce.findAndValidate).toHaveBeenCalledWith(mockAddress.toLowerCase(), 'abc123');
      expect(mockNonce.markAsUsed).toHaveBeenCalled();
      expect(User.findOrCreate).toHaveBeenCalledWith(mockAddress.toLowerCase());
      expect(jwt.sign).toHaveBeenCalledTimes(2); // access + refresh token
      expect(mockRes.cookie).toHaveBeenCalledWith(
        'refreshToken',
        'mock-token',
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'strict',
        })
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        token: 'mock-token',
        user: expect.objectContaining({
          id: '1',
          wallet_address: mockAddress.toLowerCase(),
        }),
        isNewUser: false,
      });
    });

    it('should return 400 when required fields are missing', async () => {
      mockReq.body = { address: mockAddress };

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Missing required fields',
        message: 'Address, message, and signature are required',
      });
    });

    it('should return 400 when address format is invalid', async () => {
      mockReq.body = {
        address: 'invalid',
        message: mockMessage,
        signature: mockSignature,
      };

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid wallet address format',
      });
    });

    it('should return 401 when signature verification fails', async () => {
      mockReq.body = {
        address: mockAddress,
        message: mockMessage,
        signature: mockSignature,
      };

      ethers.verifyMessage.mockImplementation(() => {
        throw new Error('Invalid signature');
      });

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid signature',
        message: 'Signature verification failed',
      });
    });

    it('should return 400 when message format is invalid', async () => {
      mockReq.body = {
        address: mockAddress,
        message: 'Invalid message without nonce',
        signature: mockSignature,
      };

      ethers.verifyMessage.mockReturnValue(mockAddress);

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid message format',
        message: 'Message must contain a nonce',
      });
    });

    it('should return 401 when nonce is invalid or expired', async () => {
      mockReq.body = {
        address: mockAddress,
        message: mockMessage,
        signature: mockSignature,
      };

      ethers.verifyMessage.mockReturnValue(mockAddress);
      AuthNonce.findAndValidate.mockResolvedValue(null);

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Invalid or expired nonce',
        message: 'Nonce is invalid, expired, or already used',
      });
    });

    it('should handle general errors', async () => {
      mockReq.body = {
        address: mockAddress,
        message: mockMessage,
        signature: mockSignature,
      };

      ethers.verifyMessage.mockReturnValue(mockAddress);
      AuthNonce.findAndValidate.mockRejectedValue(new Error('Database error'));

      await AuthController.verifySignature(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(500);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Internal server error',
        message: 'Failed to verify signature',
      });
    });
  });

  describe('refreshToken', () => {
    const mockAddress = '0x1234567890123456789012345678901234567890';

    it('should refresh token successfully', async () => {
      const mockDecoded = {
        walletAddress: mockAddress.toLowerCase(),
        userId: '1',
        type: 'refresh',
      };

      mockReq.cookies.refreshToken = 'refresh-token';
      jwt.verify.mockReturnValue(mockDecoded);
      jwt.sign.mockReturnValue('new-access-token');

      await AuthController.refreshToken(mockReq, mockRes);

      expect(jwt.verify).toHaveBeenCalledWith('refresh-token', 'test-secret-key');
      expect(jwt.sign).toHaveBeenCalledWith(
        {
          walletAddress: mockAddress.toLowerCase(),
          userId: '1',
        },
        'test-secret-key',
        { expiresIn: '15m' }
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        token: 'new-access-token',
        walletAddress: mockAddress.toLowerCase(),
      });
    });

    it('should return 401 when refresh token is missing', async () => {
      mockReq.cookies.refreshToken = null;

      await AuthController.refreshToken(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'No refresh token provided',
      });
    });

    it('should return 403 when token type is invalid', async () => {
      const mockDecoded = {
        walletAddress: mockAddress.toLowerCase(),
        userId: '1',
        type: 'access', // Wrong type
      };

      mockReq.cookies.refreshToken = 'refresh-token';
      jwt.verify.mockReturnValue(mockDecoded);

      await AuthController.refreshToken(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Invalid token type',
      });
    });

    it('should return 403 when wallet address mismatch', async () => {
      const mockDecoded = {
        walletAddress: mockAddress.toLowerCase(),
        userId: '1',
        type: 'refresh',
      };

      mockReq.cookies.refreshToken = 'refresh-token';
      mockReq.body.address = '0xDifferentAddress123456789012345678901234567890';
      jwt.verify.mockReturnValue(mockDecoded);

      await AuthController.refreshToken(mockReq, mockRes);

      expect(mockRes.clearCookie).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Wallet address mismatch. Please authenticate again.',
      });
    });

    it('should return 401 when token is expired', async () => {
      mockReq.cookies.refreshToken = 'expired-token';
      
      const expiredError = new Error('Token expired');
      expiredError.name = 'TokenExpiredError';
      jwt.verify.mockImplementation(() => {
        throw expiredError;
      });

      await AuthController.refreshToken(mockReq, mockRes);

      expect(mockRes.clearCookie).toHaveBeenCalled();
      expect(mockRes.status).toHaveBeenCalledWith(401);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Unauthorized',
        message: 'Refresh token has expired. Please authenticate again.',
      });
    });

    it('should return 403 when token is invalid', async () => {
      mockReq.cookies.refreshToken = 'invalid-token';
      
      jwt.verify.mockImplementation(() => {
        throw new Error('Invalid token');
      });

      await AuthController.refreshToken(mockReq, mockRes);

      expect(mockRes.status).toHaveBeenCalledWith(403);
      expect(mockRes.json).toHaveBeenCalledWith({
        error: 'Forbidden',
        message: 'Invalid refresh token',
      });
    });
  });

  describe('logout', () => {
    it('should clear refresh token cookie', async () => {
      await AuthController.logout(mockReq, mockRes);

      expect(mockRes.clearCookie).toHaveBeenCalledWith(
        'refreshToken',
        expect.objectContaining({
          httpOnly: true,
          sameSite: 'strict',
          path: '/api/auth',
        })
      );
      expect(mockRes.json).toHaveBeenCalledWith({
        message: 'Logged out successfully',
      });
    });
  });
});
