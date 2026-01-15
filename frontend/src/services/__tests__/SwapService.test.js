import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SwapService } from '../SwapService.js';
import { SWAP_CONFIG } from '../../config/swap.config.js';

// Mock ethers
vi.mock('ethers', async () => {
  const actual = await vi.importActual('ethers');
  return {
    ...actual,
    ethers: {
      ...actual.ethers,
      JsonRpcProvider: vi.fn().mockImplementation(() => ({
        getBalance: vi.fn().mockResolvedValue('1000000000000000000'), // 1 token
        getCode: vi.fn().mockResolvedValue('0x1234'), // Contract exists
      })),
      BrowserProvider: vi.fn().mockImplementation(() => ({
        getSigner: vi.fn().mockResolvedValue({
          getAddress: vi.fn().mockResolvedValue('0x1234567890123456789012345678901234567890'),
        }),
      })),
      Contract: vi.fn().mockImplementation(() => ({
        getAmountsOut: vi.fn().mockResolvedValue(['1000000000000000000', '2000000000000000000']),
        factory: vi.fn().mockResolvedValue('0xFactoryAddress'),
        balanceOf: vi.fn().mockResolvedValue('1000000000000000000'),
        allowance: vi.fn().mockResolvedValue('0'),
        approve: vi.fn().mockResolvedValue({ wait: vi.fn().mockResolvedValue({}) }),
        swapExactETHForTokens: vi.fn().mockResolvedValue({
          wait: vi.fn().mockResolvedValue({
            hash: '0xtesthash',
            status: 1,
          }),
        }),
        swapExactTokensForETH: vi.fn().mockResolvedValue({
          wait: vi.fn().mockResolvedValue({
            hash: '0xtesthash',
            status: 1,
          }),
        }),
        swapExactTokensForTokens: vi.fn().mockResolvedValue({
          wait: vi.fn().mockResolvedValue({
            hash: '0xtesthash',
            status: 1,
          }),
        }),
      })),
      getAddress: vi.fn((addr) => addr),
      parseUnits: vi.fn((amount, decimals) => {
        return BigInt(Math.floor(parseFloat(amount) * Math.pow(10, decimals)));
      }),
      formatUnits: vi.fn((value, decimals) => {
        return (Number(value) / Math.pow(10, decimals)).toString();
      }),
    },
  };
});

// Mock window.ethereum
global.window = {
  ethereum: {
    request: vi.fn().mockResolvedValue(['0x1234567890123456789012345678901234567890']),
  },
};

describe('SwapService', () => {
  let swapService;

  beforeEach(() => {
    swapService = new SwapService();
    swapService.isInitialized = false;
  });

  describe('init', () => {
    it('should initialize the service successfully', async () => {
      const result = await swapService.init();
      expect(result).toBe(true);
      expect(swapService.isInitialized).toBe(true);
      expect(swapService.provider).toBeDefined();
    });

    it('should return true if already initialized', async () => {
      swapService.isInitialized = true;
      const result = await swapService.init();
      expect(result).toBe(true);
    });
  });

  describe('getSwapQuote', () => {
    beforeEach(async () => {
      await swapService.init();
    });

    it('should get swap quote for STT to USDT', async () => {
      const quote = await swapService.getSwapQuote('STT', 'USDT', '1');
      
      expect(quote).toBeDefined();
      expect(quote.fromToken).toBe('STT');
      expect(quote.toToken).toBe('USDT');
      expect(quote.inputAmount).toBe('1');
      expect(quote.outputAmount).toBeDefined();
      expect(quote.rate).toBeDefined();
      expect(quote.fee).toBeDefined();
    });

    it('should throw error for unsupported token', async () => {
      await expect(
        swapService.getSwapQuote('INVALID', 'USDT', '1')
      ).rejects.toThrow('Token not supported');
    });

    it('should throw error for same token swap', async () => {
      await expect(
        swapService.getSwapQuote('STT', 'STT', '1')
      ).rejects.toThrow('Cannot swap same token');
    });

    it('should use fallback rate when router fails', async () => {
      // Mock router to fail
      const { ethers } = await import('ethers');
      const mockContract = {
        getAmountsOut: vi.fn().mockRejectedValue(new Error('Router error')),
      };
      ethers.Contract = vi.fn().mockReturnValue(mockContract);

      const quote = await swapService.getSwapQuote('STT', 'USDT', '1');
      
      expect(quote).toBeDefined();
      expect(quote.estimated).toBe(true);
      expect(quote.outputAmount).toBeDefined();
    });
  });

  describe('getTokenAddress', () => {
    it('should return token address for valid symbol', () => {
      const address = swapService.getTokenAddress('STT');
      expect(address).toBe(SWAP_CONFIG.tokens.STT);
    });

    it('should return null for invalid symbol', () => {
      const address = swapService.getTokenAddress('INVALID');
      expect(address).toBeNull();
    });
  });

  describe('getBalance', () => {
    beforeEach(async () => {
      await swapService.init();
    });

    it('should return 0 for null address', async () => {
      const balance = await swapService.getBalance('STT', null);
      expect(balance).toBe('0');
    });

    it('should get native token balance', async () => {
      const balance = await swapService.getBalance('STT', '0x1234567890123456789012345678901234567890');
      expect(balance).toBeDefined();
    });
  });

  describe('getWalletAddress', () => {
    it('should return wallet address when connected', async () => {
      const address = await swapService.getWalletAddress();
      expect(address).toBe('0x1234567890123456789012345678901234567890');
    });

    it('should return null when no wallet', async () => {
      global.window.ethereum = null;
      const address = await swapService.getWalletAddress();
      expect(address).toBeNull();
    });
  });
});
