import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthNonce } from '../AuthNonce.js';
import { supabase } from '../../config/supabase.js';

// Mock Supabase
vi.mock('../../config/supabase.js', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          gte: vi.fn(() => ({
            // For existing nonces query
          })),
          single: vi.fn(),
        })),
      })),
      insert: vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn(),
        })),
      })),
      update: vi.fn(() => ({
        eq: vi.fn(),
      })),
      delete: vi.fn(() => ({
        eq: vi.fn(() => ({
          lt: vi.fn(),
          in: vi.fn(),
        })),
        select: vi.fn(),
      })),
    })),
  },
}));

describe('AuthNonce', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('create', () => {
    it('should create a new nonce successfully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonceData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: 'abc123def456',
        expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
        used: false,
        created_at: new Date().toISOString(),
      };

      // Mock existing nonces query (empty)
      const existingNoncesSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            gte: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          })),
        })),
      }));

      // Mock delete expired nonces
      const deleteExpiredMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          lt: vi.fn().mockResolvedValue({ error: null }),
        })),
      }));

      // Mock insert
      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: mockNonceData,
            error: null,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: existingNoncesSelect,
          delete: deleteExpiredMock,
          insert: insertMock,
        });

      const nonce = await AuthNonce.create(mockAddress, 5);

      expect(nonce).toBeInstanceOf(AuthNonce);
      expect(nonce.wallet_address).toBe(mockAddress.toLowerCase());
      expect(nonce.nonce).toBe('abc123def456');
      expect(nonce.used).toBe(false);
    });

    it('should limit active nonces per address', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const existingNonces = [
        { id: '1' },
        { id: '2' },
        { id: '3' },
      ];

      // Mock existing nonces query (3 nonces found)
      const existingNoncesSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            gte: vi.fn().mockResolvedValue({
              data: existingNonces,
              error: null,
            }),
          })),
        })),
      }));

      // Mock delete old nonces
      const deleteOldMock = vi.fn(() => ({
        in: vi.fn().mockResolvedValue({ error: null }),
      }));

      // Mock delete expired nonces
      const deleteExpiredMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          lt: vi.fn().mockResolvedValue({ error: null }),
        })),
      }));

      // Mock insert
      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: '4',
              wallet_address: mockAddress.toLowerCase(),
              nonce: 'new-nonce',
              expires_at: new Date().toISOString(),
              used: false,
            },
            error: null,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: existingNoncesSelect,
          delete: vi.fn(() => ({
            eq: vi.fn(() => ({
              in: vi.fn().mockResolvedValue({ error: null }),
              lt: vi.fn().mockResolvedValue({ error: null }),
            })),
          })),
          insert: insertMock,
        });

      const nonce = await AuthNonce.create(mockAddress, 5);

      expect(nonce).toBeInstanceOf(AuthNonce);
    });

    it('should throw RLS error when service role key is missing', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const existingNoncesSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            gte: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          })),
        })),
      }));

      const deleteExpiredMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          lt: vi.fn().mockResolvedValue({ error: null }),
        })),
      }));

      const rlsError = {
        code: '42501',
        message: 'permission denied',
      };

      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: rlsError,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: existingNoncesSelect,
          delete: deleteExpiredMock,
          insert: insertMock,
        });

      await expect(AuthNonce.create(mockAddress, 5)).rejects.toThrow(
        'RLS policy error'
      );
    });

    it('should throw error when insert fails', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const existingNoncesSelect = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            gte: vi.fn().mockResolvedValue({
              data: [],
              error: null,
            }),
          })),
        })),
      }));

      const deleteExpiredMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          lt: vi.fn().mockResolvedValue({ error: null }),
        })),
      }));

      const insertError = {
        code: '23505',
        message: 'Duplicate key',
      };

      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: insertError,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: existingNoncesSelect,
          delete: deleteExpiredMock,
          insert: insertMock,
        });

      await expect(AuthNonce.create(mockAddress, 5)).rejects.toMatchObject(
        insertError
      );
    });
  });

  describe('findAndValidate', () => {
    it('should return nonce when valid', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonce = 'abc123';
      const futureDate = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      const mockNonceData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: mockNonce,
        expires_at: futureDate,
        used: false,
        created_at: new Date().toISOString(),
      };

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: mockNonceData,
              error: null,
            }),
          })),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const nonce = await AuthNonce.findAndValidate(mockAddress, mockNonce);

      expect(nonce).toBeInstanceOf(AuthNonce);
      expect(nonce.nonce).toBe(mockNonce);
      expect(nonce.used).toBe(false);
    });

    it('should return null when nonce not found', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonce = 'invalid-nonce';

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { code: 'PGRST116' },
            }),
          })),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const nonce = await AuthNonce.findAndValidate(mockAddress, mockNonce);

      expect(nonce).toBeNull();
    });

    it('should return null when nonce is expired', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonce = 'abc123';
      const pastDate = new Date(Date.now() - 5 * 60 * 1000).toISOString();

      const mockNonceData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: mockNonce,
        expires_at: pastDate,
        used: false,
        created_at: new Date().toISOString(),
      };

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: mockNonceData,
              error: null,
            }),
          })),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const nonce = await AuthNonce.findAndValidate(mockAddress, mockNonce);

      expect(nonce).toBeNull();
    });

    it('should return null when nonce is already used', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNonce = 'abc123';
      const futureDate = new Date(Date.now() + 5 * 60 * 1000).toISOString();

      const mockNonceData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        nonce: mockNonce,
        expires_at: futureDate,
        used: true, // Already used
        created_at: new Date().toISOString(),
      };

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn().mockResolvedValue({
              data: mockNonceData,
              error: null,
            }),
          })),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const nonce = await AuthNonce.findAndValidate(mockAddress, mockNonce);

      expect(nonce).toBeNull();
    });
  });

  describe('markAsUsed', () => {
    it('should mark nonce as used', async () => {
      const mockNonceData = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        nonce: 'abc123',
        expires_at: new Date().toISOString(),
        used: false,
      };

      const nonce = new AuthNonce(mockNonceData);

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }));

      supabase.from.mockReturnValueOnce({
        update: updateMock,
      });

      await nonce.markAsUsed();

      expect(nonce.used).toBe(true);
      expect(updateMock).toHaveBeenCalled();
    });

    it('should throw error when update fails', async () => {
      const mockNonceData = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        nonce: 'abc123',
        expires_at: new Date().toISOString(),
        used: false,
      };

      const nonce = new AuthNonce(mockNonceData);

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({
          error: { message: 'Update failed' },
        }),
      }));

      supabase.from.mockReturnValueOnce({
        update: updateMock,
      });

      await expect(nonce.markAsUsed()).rejects.toMatchObject({
        message: 'Update failed',
      });
    });
  });

  describe('cleanupExpired', () => {
    it('should delete expired nonces', async () => {
      const expiredNonces = [
        { id: '1' },
        { id: '2' },
      ];

      const deleteMock = vi.fn(() => ({
        lt: vi.fn(() => ({
          select: vi.fn().mockResolvedValue({
            data: expiredNonces,
            error: null,
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        delete: deleteMock,
      });

      const count = await AuthNonce.cleanupExpired();

      expect(count).toBe(2);
    });

    it('should return 0 when no expired nonces', async () => {
      const deleteMock = vi.fn(() => ({
        lt: vi.fn(() => ({
          select: vi.fn().mockResolvedValue({
            data: [],
            error: null,
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        delete: deleteMock,
      });

      const count = await AuthNonce.cleanupExpired();

      expect(count).toBe(0);
    });

    it('should return 0 on error', async () => {
      const deleteMock = vi.fn(() => ({
        lt: vi.fn(() => ({
          select: vi.fn().mockResolvedValue({
            data: null,
            error: { message: 'Delete failed' },
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        delete: deleteMock,
      });

      const count = await AuthNonce.cleanupExpired();

      expect(count).toBe(0);
    });
  });
});
