import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProfileService } from '../ProfileService.js';
import { AuthService } from '../AuthService.js';

// Mock AuthService
vi.mock('../AuthService.js', () => ({
  AuthService: {
    getToken: vi.fn(),
    refreshAccessToken: vi.fn(),
    logout: vi.fn(),
  },
}));

// Mock fetch
global.fetch = vi.fn();

// Mock window for events
global.window = {
  dispatchEvent: vi.fn(),
};

describe('ProfileService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    ProfileService.currentProfile = null;
  });

  describe('request', () => {
    it('should make authenticated request successfully', async () => {
      const mockToken = 'access-token';
      const mockResponse = { id: '1', wallet_address: '0x123', xp: 100 };

      AuthService.getToken.mockReturnValue(mockToken);
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await ProfileService.request('/profile/me', {
        method: 'GET',
      });

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/profile/me'),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: `Bearer ${mockToken}`,
          }),
        })
      );
    });

    it('should refresh token on 401 and retry', async () => {
      const mockToken = 'expired-token';
      const mockNewToken = 'new-token';
      const mockResponse = { id: '1', wallet_address: '0x123' };

      AuthService.getToken.mockReturnValue(mockToken);
      AuthService.refreshAccessToken.mockResolvedValue({
        token: mockNewToken,
        walletAddress: '0x123',
      });

      global.fetch
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockResponse,
        });

      const result = await ProfileService.request('/profile/me', {
        method: 'GET',
      });

      expect(result).toEqual(mockResponse);
      expect(AuthService.refreshAccessToken).toHaveBeenCalled();
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('should logout when refresh fails', async () => {
      const mockToken = 'expired-token';

      AuthService.getToken.mockReturnValue(mockToken);
      AuthService.refreshAccessToken.mockResolvedValue(null);

      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
      });

      await expect(
        ProfileService.request('/profile/me', { method: 'GET' })
      ).rejects.toThrow('Session expired');

      expect(AuthService.logout).toHaveBeenCalled();
    });

    it('should throw error for non-401 errors', async () => {
      const mockToken = 'valid-token';

      AuthService.getToken.mockReturnValue(mockToken);
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: async () => ({ message: 'Server error' }),
      });

      await expect(
        ProfileService.request('/profile/me', { method: 'GET' })
      ).rejects.toThrow();
    });
  });

  describe('getOrCreateProfile', () => {
    it('should get or create profile successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockProfile = {
        id: '1',
        wallet_address: mockAddress,
        xp: 0,
        level: 1,
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockProfile,
      });

      const result = await ProfileService.getOrCreateProfile(mockAddress);

      expect(result).toEqual(mockProfile);
      expect(ProfileService.currentProfile).toEqual(mockProfile);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/profile/me'),
        expect.objectContaining({
          method: 'POST',
        })
      );
    });

    it('should return null when address is missing', async () => {
      const result = await ProfileService.getOrCreateProfile(null);

      expect(result).toBeNull();
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('should return null on error', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ message: 'Error' }),
      });

      const result = await ProfileService.getOrCreateProfile(mockAddress);

      expect(result).toBeNull();
    });
  });

  describe('getProfile', () => {
    it('should get profile by address', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockProfile = {
        id: '1',
        wallet_address: mockAddress,
        xp: 100,
        level: 2,
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockProfile,
      });

      const result = await ProfileService.getProfile(mockAddress);

      expect(result).toEqual(mockProfile);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining(`/profile/${mockAddress}`),
        expect.objectContaining({
          method: 'GET',
        })
      );
    });
  });

  describe('addXP', () => {
    it('should add XP successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockResponse = {
        xp: 150,
        level: 2,
        visual_config: { lightColor: '#00ffff' },
      };

      ProfileService.currentProfile = {
        wallet_address: mockAddress,
        xp: 100,
        level: 1,
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await ProfileService.addXP(mockAddress, 50);

      expect(result).toEqual(mockResponse);
      expect(ProfileService.currentProfile.xp).toBe(150);
      expect(ProfileService.currentProfile.level).toBe(2);
      expect(global.window.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'xpGained',
        })
      );
    });

    it('should dispatch visual update event when visual config changes', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockResponse = {
        xp: 150,
        level: 2,
        visual_config: { lightColor: '#ffaa00' },
      };

      ProfileService.currentProfile = {
        wallet_address: mockAddress,
        xp: 100,
        level: 1,
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      await ProfileService.addXP(mockAddress, 50);

      expect(global.window.dispatchEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'visualsUpdated',
        })
      );
    });

    it('should return null on error', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => ({ message: 'Error' }),
      });

      const result = await ProfileService.addXP(mockAddress, 50);

      expect(result).toBeNull();
    });
  });

  describe('addNFT', () => {
    it('should add NFT successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNFT = {
        id: 'nft1',
        name: 'Test NFT',
      };
      const mockResponse = {
        id: 'nft1',
        name: 'Test NFT',
        mintedAt: '2024-01-01T00:00:00.000Z',
      };

      ProfileService.currentProfile = {
        wallet_address: mockAddress,
        nfts: [],
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await ProfileService.addNFT(mockAddress, mockNFT);

      expect(result).toEqual(mockResponse);
      expect(ProfileService.currentProfile.nfts).toContain(mockResponse);
    });

    it('should return null on error', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNFT = { id: 'nft1' };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const result = await ProfileService.addNFT(mockAddress, mockNFT);

      expect(result).toBeNull();
    });
  });

  describe('updateStats', () => {
    it('should update stats successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockStats = {
        swapsCompleted: 5,
        lendingActions: 2,
        nftsMinted: 1,
        gamesPlayed: 10,
      };

      ProfileService.currentProfile = {
        wallet_address: mockAddress,
        stats: { swapsCompleted: 0 },
      };

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockStats,
      });

      const result = await ProfileService.updateStats(mockAddress, 'swapsCompleted', 5);

      expect(result).toEqual(mockStats);
      expect(ProfileService.currentProfile.stats).toEqual(mockStats);
    });

    it('should return null on error', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      AuthService.getToken.mockReturnValue('valid-token');
      global.fetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
      });

      const result = await ProfileService.updateStats(mockAddress, 'swapsCompleted', 1);

      expect(result).toBeNull();
    });
  });

  describe('getCurrentProfile', () => {
    it('should return current profile', () => {
      const mockProfile = {
        id: '1',
        wallet_address: '0x123',
        xp: 100,
      };

      ProfileService.currentProfile = mockProfile;

      const result = ProfileService.getCurrentProfile();

      expect(result).toEqual(mockProfile);
    });

    it('should return null when no profile', () => {
      ProfileService.currentProfile = null;

      const result = ProfileService.getCurrentProfile();

      expect(result).toBeNull();
    });
  });

  describe('clearCurrentProfile', () => {
    it('should clear current profile', () => {
      ProfileService.currentProfile = {
        id: '1',
        wallet_address: '0x123',
      };

      ProfileService.clearCurrentProfile();

      expect(ProfileService.currentProfile).toBeNull();
    });
  });

  describe('getXPForNextLevel', () => {
    it('should calculate XP for next level correctly', () => {
      const xp = ProfileService.getXPForNextLevel(1);
      expect(xp).toBe(100); // (1+1) * 1 * 50

      const xp2 = ProfileService.getXPForNextLevel(5);
      expect(xp2).toBe(1500); // (5+1) * 5 * 50
    });
  });
});
