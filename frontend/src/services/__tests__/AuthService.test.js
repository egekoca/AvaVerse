import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AuthService } from '../AuthService.js';

// Mock localStorage
const localStorageMock = (() => {
  let store = {};
  return {
    getItem: vi.fn((key) => store[key] || null),
    setItem: vi.fn((key, value) => {
      store[key] = value.toString();
    }),
    removeItem: vi.fn((key) => {
      delete store[key];
    }),
    clear: vi.fn(() => {
      store = {};
    }),
  };
})();

global.localStorage = localStorageMock;

// Mock window.ethereum
global.window = {
  ethereum: {
    request: vi.fn(),
  },
};

// Mock fetch
global.fetch = vi.fn();

describe('AuthService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.clear();
    // Reset AuthService state
    AuthService.token = null;
    AuthService.user = null;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('getNonce', () => {
    it('should get nonce successfully', async () => {
      const mockResponse = {
        address: '0x1234567890123456789012345678901234567890',
        message: 'Test message',
        nonce: 'abc123',
      };

      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await AuthService.getNonce('0x1234567890123456789012345678901234567890');

      expect(result).toEqual(mockResponse);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/auth/nonce'),
        expect.objectContaining({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: '0x1234567890123456789012345678901234567890' }),
        })
      );
    });

    it('should throw error when request fails', async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
        json: async () => ({ message: 'Failed to get nonce' }),
      });

      await expect(
        AuthService.getNonce('0x1234567890123456789012345678901234567890')
      ).rejects.toThrow();
    });
  });

  describe('signMessage', () => {
    it('should sign message successfully', async () => {
      const mockSignature = '0xsignature';
      global.window.ethereum.request
        .mockResolvedValueOnce(['0x1234567890123456789012345678901234567890']) // eth_accounts
        .mockResolvedValueOnce(mockSignature); // personal_sign

      const signature = await AuthService.signMessage('Test message');

      expect(signature).toBe(mockSignature);
      expect(global.window.ethereum.request).toHaveBeenCalledTimes(2);
    });

    it('should throw error when MetaMask is not installed', async () => {
      global.window.ethereum = undefined;

      await expect(AuthService.signMessage('Test message')).rejects.toThrow('MetaMask is not installed');
    });

    it('should throw error when user rejects signing', async () => {
      const error = new Error('User rejected');
      error.code = 4001;
      global.window.ethereum.request
        .mockResolvedValueOnce(['0x1234567890123456789012345678901234567890'])
        .mockRejectedValueOnce(error);

      await expect(AuthService.signMessage('Test message')).rejects.toThrow('User rejected signing');
    });
  });

  describe('authenticate', () => {
    it('should authenticate successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonceResponse = {
        message: 'Test message',
        nonce: 'abc123',
      };
      const mockVerifyResponse = {
        token: 'access-token',
        user: {
          id: '1',
          wallet_address: mockAddress,
          xp: 0,
          level: 1,
        },
      };
      const mockSignature = '0xsignature';

      // Mock getNonce
      global.fetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockNonceResponse,
        })
        // Mock verify
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockVerifyResponse,
        });

      // Mock signMessage
      global.window.ethereum.request
        .mockResolvedValueOnce([mockAddress]) // eth_accounts
        .mockResolvedValueOnce(mockSignature); // personal_sign

      const result = await AuthService.authenticate(mockAddress);

      expect(result).toEqual(mockVerifyResponse);
      expect(AuthService.token).toBe('access-token');
      expect(AuthService.user).toEqual(mockVerifyResponse.user);
      expect(localStorageMock.setItem).toHaveBeenCalledWith('auth_token', 'access-token');
    });

    it('should throw error when authentication fails', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonceResponse = {
        message: 'Test message',
        nonce: 'abc123',
      };
      const mockSignature = '0xsignature';

      global.fetch
        .mockResolvedValueOnce({
          ok: true,
          json: async () => mockNonceResponse,
        })
        .mockResolvedValueOnce({
          ok: false,
          json: async () => ({ message: 'Authentication failed' }),
        });

      global.window.ethereum.request
        .mockResolvedValueOnce([mockAddress])
        .mockResolvedValueOnce(mockSignature);

      await expect(AuthService.authenticate(mockAddress)).rejects.toThrow();
    });
  });

  describe('refreshAccessToken', () => {
    it('should refresh token successfully', async () => {
      const mockResponse = {
        token: 'new-access-token',
        walletAddress: '0x1234567890123456789012345678901234567890',
      };

      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockResponse,
      });

      const result = await AuthService.refreshAccessToken('0x1234567890123456789012345678901234567890');

      expect(result).toEqual(mockResponse);
      expect(AuthService.token).toBe('new-access-token');
      expect(localStorageMock.setItem).toHaveBeenCalledWith('auth_token', 'new-access-token');
    });

    it('should return null when refresh fails', async () => {
      global.fetch.mockResolvedValueOnce({
        ok: false,
      });

      const result = await AuthService.refreshAccessToken();

      expect(result).toBeNull();
    });
  });

  describe('hasValidSessionForAddress', () => {
    it('should return true for valid token with matching address', () => {
      // Create a valid JWT token (mock)
      const mockToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ3YWxsZXRBZGRyZXNzIjoiMHgxMjM0NTY3ODkwMTIzNDU2Nzg5MDEyMzQ1Njc4OTAiLCJleHAiOjk5OTk5OTk5OTl9.signature';
      localStorageMock.setItem('auth_token', mockToken);

      // Mock decodeJwt to return valid payload
      const mockPayload = {
        walletAddress: '0x1234567890123456789012345678901234567890',
        exp: 9999999999, // Far future
      };
      vi.spyOn(AuthService, 'decodeJwt').mockReturnValue(mockPayload);
      vi.spyOn(AuthService, 'isTokenExpired').mockReturnValue(false);

      const result = AuthService.hasValidSessionForAddress('0x1234567890123456789012345678901234567890');

      expect(result).toBe(true);
    });

    it('should return false for expired token', () => {
      const mockToken = 'expired-token';
      localStorageMock.setItem('auth_token', mockToken);

      vi.spyOn(AuthService, 'isTokenExpired').mockReturnValue(true);

      const result = AuthService.hasValidSessionForAddress('0x1234567890123456789012345678901234567890');

      expect(result).toBe(false);
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token');
    });

    it('should return false for mismatched address', () => {
      const mockToken = 'valid-token';
      localStorageMock.setItem('auth_token', mockToken);

      const mockPayload = {
        walletAddress: '0xDifferentAddress123456789012345678901234567890',
        exp: 9999999999,
      };
      vi.spyOn(AuthService, 'decodeJwt').mockReturnValue(mockPayload);
      vi.spyOn(AuthService, 'isTokenExpired').mockReturnValue(false);

      const result = AuthService.hasValidSessionForAddress('0x1234567890123456789012345678901234567890');

      expect(result).toBe(false);
    });

    it('should return false when no token exists', () => {
      localStorageMock.removeItem('auth_token');

      const result = AuthService.hasValidSessionForAddress('0x1234567890123456789012345678901234567890');

      expect(result).toBe(false);
    });
  });

  describe('isTokenExpired', () => {
    it('should return false for valid token', () => {
      const mockPayload = {
        exp: Math.floor(Date.now() / 1000) + 3600, // 1 hour from now
      };
      vi.spyOn(AuthService, 'decodeJwt').mockReturnValue(mockPayload);

      const result = AuthService.isTokenExpired('valid-token');

      expect(result).toBe(false);
    });

    it('should return true for expired token', () => {
      const mockPayload = {
        exp: Math.floor(Date.now() / 1000) - 3600, // 1 hour ago
      };
      vi.spyOn(AuthService, 'decodeJwt').mockReturnValue(mockPayload);

      const result = AuthService.isTokenExpired('expired-token');

      expect(result).toBe(true);
    });

    it('should return true for token without exp', () => {
      vi.spyOn(AuthService, 'decodeJwt').mockReturnValue({});

      const result = AuthService.isTokenExpired('invalid-token');

      expect(result).toBe(true);
    });
  });

  describe('getToken', () => {
    it('should return token from localStorage', () => {
      const mockToken = 'valid-token';
      localStorageMock.setItem('auth_token', mockToken);
      vi.spyOn(AuthService, 'isTokenExpired').mockReturnValue(false);

      const token = AuthService.getToken();

      expect(token).toBe(mockToken);
    });

    it('should return null for expired token', () => {
      const mockToken = 'expired-token';
      localStorageMock.setItem('auth_token', mockToken);
      vi.spyOn(AuthService, 'isTokenExpired').mockReturnValue(true);

      const token = AuthService.getToken();

      expect(token).toBeNull();
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token');
    });
  });

  describe('isAuthenticated', () => {
    it('should return true when token exists', () => {
      vi.spyOn(AuthService, 'getToken').mockReturnValue('valid-token');

      const result = AuthService.isAuthenticated();

      expect(result).toBe(true);
    });

    it('should return false when no token', () => {
      vi.spyOn(AuthService, 'getToken').mockReturnValue(null);

      const result = AuthService.isAuthenticated();

      expect(result).toBe(false);
    });
  });

  describe('logout', () => {
    it('should clear tokens and user info', async () => {
      AuthService.token = 'token';
      AuthService.user = { id: '1' };
      localStorageMock.setItem('auth_token', 'token');
      localStorageMock.setItem('auth_user', JSON.stringify({ id: '1' }));

      global.fetch.mockResolvedValueOnce({
        ok: true,
      });

      await AuthService.logout();

      expect(AuthService.token).toBeNull();
      expect(AuthService.user).toBeNull();
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token');
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_user');
    });

    it('should continue cleanup even if backend call fails', async () => {
      AuthService.token = 'token';
      localStorageMock.setItem('auth_token', 'token');

      global.fetch.mockRejectedValueOnce(new Error('Network error'));

      await AuthService.logout();

      expect(AuthService.token).toBeNull();
      expect(localStorageMock.removeItem).toHaveBeenCalledWith('auth_token');
    });
  });

  describe('tryRestoreSession', () => {
    it('should restore session from localStorage token', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockToken = 'valid-token';
      localStorageMock.setItem('auth_token', mockToken);

      vi.spyOn(AuthService, 'hasValidSessionForAddress').mockReturnValue(true);

      const result = await AuthService.tryRestoreSession(mockAddress);

      expect(result).toBe(true);
    });

    it('should restore session from refresh token', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockRefreshResponse = {
        token: 'new-access-token',
        walletAddress: mockAddress,
      };

      vi.spyOn(AuthService, 'hasValidSessionForAddress').mockReturnValue(false);
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockRefreshResponse,
      });

      const result = await AuthService.tryRestoreSession(mockAddress);

      expect(result).toBe(true);
      expect(AuthService.token).toBe('new-access-token');
    });

    it('should return false when restore fails', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      vi.spyOn(AuthService, 'hasValidSessionForAddress').mockReturnValue(false);
      global.fetch.mockResolvedValueOnce({
        ok: false,
      });

      const result = await AuthService.tryRestoreSession(mockAddress);

      expect(result).toBe(false);
    });

    it('should invalidate session on address mismatch', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockRefreshResponse = {
        token: 'new-access-token',
        walletAddress: '0xDifferentAddress123456789012345678901234567890',
      };

      vi.spyOn(AuthService, 'hasValidSessionForAddress').mockReturnValue(false);
      vi.spyOn(AuthService, 'logout').mockResolvedValue();
      global.fetch.mockResolvedValueOnce({
        ok: true,
        json: async () => mockRefreshResponse,
      });

      const result = await AuthService.tryRestoreSession(mockAddress);

      expect(result).toBe(false);
      expect(AuthService.logout).toHaveBeenCalled();
    });
  });
});
