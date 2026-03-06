import { describe, it, expect, beforeEach, vi } from 'vitest';
import { User } from '../User.js';
import { supabase } from '../../config/supabase.js';

// Mock Supabase
vi.mock('../../config/supabase.js', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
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
      order: vi.fn(() => ({
        limit: vi.fn(),
      })),
    })),
  },
}));

describe('User', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('findOrCreate', () => {
    it('should return existing user when found', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockUserData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        xp: 100,
        level: 2,
        avatar: 'titan-mech',
        position: { x: 0, y: 0, z: 0 },
        stats: { swapsCompleted: 0 },
        visual_config: { lightColor: '#00ffff' },
        created_at: '2024-01-01T00:00:00.000Z',
        last_login: '2024-01-01T00:00:00.000Z',
      };

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: mockUserData,
            error: null,
          }),
        })),
      }));

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
        update: updateMock,
      });

      const { user, isNewUser } = await User.findOrCreate(mockAddress);

      expect(user).toBeInstanceOf(User);
      expect(user.wallet_address).toBe(mockAddress.toLowerCase());
      expect(user.xp).toBe(100);
      expect(user.level).toBe(2);
      expect(isNewUser).toBe(false);
    });

    it('should create new user when not found', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockNewUserData = {
        id: '2',
        wallet_address: mockAddress.toLowerCase(),
        xp: 0,
        level: 1,
        avatar: 'titan-mech',
        position: { x: 0, y: 0, z: 0 },
        stats: {
          swapsCompleted: 0,
          bridgeActions: 0,
          lendingActions: 0,
          nftsMinted: 0,
          gamesPlayed: 0,
        },
        visual_config: {
          lightColor: '#00ffff',
          modelType: 'standard',
          aura: 'none',
        },
        created_at: '2024-01-01T00:00:00.000Z',
      };

      // First call: find (returns PGRST116 - not found)
      const findSelectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'PGRST116', message: 'Row not found' },
          }),
        })),
      }));

      // Second call: insert
      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: mockNewUserData,
            error: null,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: findSelectMock,
        })
        .mockReturnValueOnce({
          insert: insertMock,
        });

      const { user, isNewUser } = await User.findOrCreate(mockAddress);

      expect(user).toBeInstanceOf(User);
      expect(user.wallet_address).toBe(mockAddress.toLowerCase());
      expect(user.xp).toBe(0);
      expect(user.level).toBe(1);
      expect(isNewUser).toBe(true);
    });

    it('should handle network errors gracefully', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const findSelectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'ENOTFOUND', message: 'Network error' },
          }),
        })),
      }));

      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: {
              id: '3',
              wallet_address: mockAddress.toLowerCase(),
              xp: 0,
              level: 1,
            },
            error: null,
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: findSelectMock,
        })
        .mockReturnValueOnce({
          insert: insertMock,
        });

      const { user, isNewUser } = await User.findOrCreate(mockAddress);

      expect(user).toBeInstanceOf(User);
      expect(isNewUser).toBe(true);
    });

    it('should throw error when creation fails', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const findSelectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'PGRST116' },
          }),
        })),
      }));

      const insertMock = vi.fn(() => ({
        select: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: '23505', message: 'Duplicate key' },
          }),
        })),
      }));

      supabase.from
        .mockReturnValueOnce({
          select: findSelectMock,
        })
        .mockReturnValueOnce({
          insert: insertMock,
        });

      await expect(User.findOrCreate(mockAddress)).rejects.toMatchObject({
        code: '23505',
      });
    });
  });

  describe('findByAddress', () => {
    it('should return user when found', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';
      const mockUserData = {
        id: '1',
        wallet_address: mockAddress.toLowerCase(),
        xp: 100,
        level: 2,
      };

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: mockUserData,
            error: null,
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const user = await User.findByAddress(mockAddress);

      expect(user).toBeInstanceOf(User);
      expect(user.wallet_address).toBe(mockAddress.toLowerCase());
    });

    it('should return null when user not found', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'PGRST116', message: 'Row not found' },
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const user = await User.findByAddress(mockAddress);

      expect(user).toBeNull();
    });

    it('should return null on network errors', async () => {
      const mockAddress = '0x1234567890123456789012345678901234567890';

      const selectMock = vi.fn(() => ({
        eq: vi.fn(() => ({
          single: vi.fn().mockResolvedValue({
            data: null,
            error: { code: 'ENOTFOUND', message: 'Network error' },
          }),
        })),
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const user = await User.findByAddress(mockAddress);

      expect(user).toBeNull();
    });
  });

  describe('getLeaderboard', () => {
    it('should return leaderboard with items and total (pagination)', async () => {
      const addr1 = '0x1234567890123456789012345678901234567890';
      const addr2 = '0xabcdefabcdefabcdefabcdefabcdefabcdefabcd';
      const mockLeaderboard = [
        { wallet_address: addr1, xp: 1000, level: 10 },
        { wallet_address: addr2, xp: 500, level: 5 },
      ];

      const rangeMock = vi.fn().mockResolvedValue({
        data: mockLeaderboard,
        error: null,
        count: 2,
      });

      const orderMock = vi.fn(() => ({
        range: rangeMock,
      }));

      const selectMock = vi.fn(() => ({
        order: orderMock,
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const result = await User.getLeaderboard(20, 0);

      expect(result).toHaveProperty('items');
      expect(result).toHaveProperty('total', 2);
      expect(result.items).toHaveLength(2);
      expect(result.items[0]).toMatchObject({
        rank: 1,
        fullAddress: addr1,
        level: 10,
        xp: 1000,
      });
      expect(result.items[0].address).toBe('0x1234...7890');
      expect(rangeMock).toHaveBeenCalledWith(0, 19);
    });

    it('should return leaderboard with custom limit and offset', async () => {
      const mockLeaderboard = [
        { wallet_address: '0x111', xp: 1000, level: 10 },
      ];

      const rangeMock = vi.fn().mockResolvedValue({
        data: mockLeaderboard,
        error: null,
        count: 50,
      });

      const orderMock = vi.fn(() => ({
        range: rangeMock,
      }));

      const selectMock = vi.fn(() => ({
        order: orderMock,
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const result = await User.getLeaderboard(5, 10);

      expect(result.items).toHaveLength(1);
      expect(result.total).toBe(50);
      expect(rangeMock).toHaveBeenCalledWith(10, 14);
    });

    it('should return empty items and zero total on error', async () => {
      const rangeMock = vi.fn().mockResolvedValue({
        data: null,
        error: { message: 'Database error' },
      });

      const orderMock = vi.fn(() => ({
        range: rangeMock,
      }));

      const selectMock = vi.fn(() => ({
        order: orderMock,
      }));

      supabase.from.mockReturnValueOnce({
        select: selectMock,
      });

      const result = await User.getLeaderboard();

      expect(result).toEqual({ items: [], total: 0 });
    });
  });

  describe('addXP', () => {
    it('should add XP and update level', async () => {
      const mockUserData = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 100,
        level: 2,
        visual_config: { lightColor: '#00ffff' },
      };

      const user = new User(mockUserData);
      const initialXP = user.xp;
      const initialLevel = user.level;

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }));

      supabase.from.mockReturnValueOnce({
        update: updateMock,
      });

      await user.addXP(50);

      expect(user.xp).toBe(initialXP + 50);
      expect(user.level).toBeGreaterThanOrEqual(initialLevel);
    });

    it('should update visual config for level 5+', async () => {
      const mockUserData = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 0,
        level: 1,
        visual_config: { lightColor: '#00ffff' },
      };

      const user = new User(mockUserData);

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({ error: null }),
      }));

      supabase.from.mockReturnValueOnce({
        update: updateMock,
      });

      // Add enough XP to reach level 5
      await user.addXP(10000);

      expect(user.level).toBeGreaterThanOrEqual(5);
      expect(user.visual_config.lightColor).toBe('#ffaa00'); // Neon Orange
    });

    it('should throw error when update fails', async () => {
      const mockUserData = {
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 100,
        level: 2,
      };

      const user = new User(mockUserData);

      const updateMock = vi.fn(() => ({
        eq: vi.fn().mockResolvedValue({
          error: { message: 'Update failed' },
        }),
      }));

      supabase.from.mockReturnValueOnce({
        update: updateMock,
      });

      await expect(user.addXP(50)).rejects.toMatchObject({
        message: 'Update failed',
      });
    });
  });

  describe('calculateLevel', () => {
    it('should calculate level correctly', () => {
      const user = new User({
        id: '1',
        wallet_address: '0x1234567890123456789012345678901234567890',
        xp: 0,
        level: 1,
      });

      expect(user.calculateLevel(0)).toBe(1);
      expect(user.calculateLevel(100)).toBeGreaterThan(1);
      expect(user.calculateLevel(1000)).toBeGreaterThan(5);
    });
  });
});
