import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SwapHandler } from '../SwapHandler.js';
import { SwapService } from '../../../../services/SwapService.js';
import { NotificationManager } from '../../utils/NotificationManager.js';

// Mock dependencies
vi.mock('../../../../services/SwapService.js', () => ({
  SwapService: {
    init: vi.fn().mockResolvedValue(true),
    getBalance: vi.fn().mockResolvedValue('10.0'),
    getSwapQuote: vi.fn().mockResolvedValue({
      fromToken: 'STT',
      toToken: 'USDT',
      inputAmount: '1',
      outputAmount: '3.5',
      rate: '3.5',
      fee: '0.003',
      estimated: false,
    }),
    swapTokens: vi.fn().mockResolvedValue({
      success: true,
      txHash: '0xtesthash',
    }),
  },
}));

vi.mock('../../utils/NotificationManager.js', () => ({
  NotificationManager: {
    showXPPopup: vi.fn(),
    showMessage: vi.fn(),
  },
}));

describe('SwapHandler', () => {
  let swapHandler;
  let mockModal;

  beforeEach(() => {
    // Create mock modal
    mockModal = {
      bodyEl: document.createElement('div'),
      walletAddress: '0x1234567890123456789012345678901234567890',
      showMessage: vi.fn(),
    };

    // Setup DOM structure
    mockModal.bodyEl.innerHTML = `
      <input id="from-amount" type="text" value="1" />
      <div id="to-amount">0</div>
      <button id="switch-tokens">Switch</button>
      <button class="swap-percent-btn" data-percent="25">25%</button>
      <button class="swap-percent-btn" data-percent="50">50%</button>
      <button class="swap-percent-btn" data-percent="100">100%</button>
      <button id="swap-from-btn">From</button>
      <button id="swap-to-btn">To</button>
      <button id="swap-execute-btn">Swap</button>
      <div class="from-balance">Balance: 0</div>
      <div class="to-balance">Balance: 0</div>
    `;

    swapHandler = new SwapHandler(mockModal);
  });

  describe('constructor', () => {
    it('should initialize with modal reference', () => {
      expect(swapHandler.modal).toBe(mockModal);
      expect(swapHandler.currentFromBalance).toBe(0);
      expect(swapHandler.currentSwapSelectorRole).toBeNull();
    });
  });

  describe('loadBalances', () => {
    it('should load balances for connected wallet', async () => {
      await swapHandler.loadBalances();

      expect(SwapService.getBalance).toHaveBeenCalled();
    });

    it('should handle missing wallet address', async () => {
      mockModal.walletAddress = null;
      await swapHandler.loadBalances();

      // Should not throw error
      expect(swapHandler.currentFromBalance).toBe(0);
    });
  });

  describe('handlePercent', () => {
    beforeEach(async () => {
      swapHandler.currentFromBalance = 100;
      await swapHandler.loadBalances();
    });

    it('should set 25% of balance', async () => {
      await swapHandler.handlePercent('25');
      const input = mockModal.bodyEl.querySelector('#from-amount');
      expect(parseFloat(input.value)).toBeCloseTo(25, 1);
    });

    it('should set 50% of balance', async () => {
      await swapHandler.handlePercent('50');
      const input = mockModal.bodyEl.querySelector('#from-amount');
      expect(parseFloat(input.value)).toBeCloseTo(50, 1);
    });

    it('should set 100% of balance', async () => {
      await swapHandler.handlePercent('100');
      const input = mockModal.bodyEl.querySelector('#from-amount');
      expect(parseFloat(input.value)).toBeCloseTo(100, 1);
    });
  });

  describe('handleQuote', () => {
    it('should get quote and update UI', async () => {
      const input = mockModal.bodyEl.querySelector('#from-amount');
      input.value = '1';

      await swapHandler.handleQuote();

      expect(SwapService.getSwapQuote).toHaveBeenCalled();
    });

    it('should handle quote errors gracefully', async () => {
      SwapService.getSwapQuote.mockRejectedValueOnce(new Error('Quote failed'));
      const input = mockModal.bodyEl.querySelector('#from-amount');
      input.value = '1';

      await swapHandler.handleQuote();

      // Should not throw, should handle error
      expect(SwapService.getSwapQuote).toHaveBeenCalled();
    });
  });

  describe('handleSwitch', () => {
    it('should switch tokens', async () => {
      // Setup initial state
      const fromBtn = mockModal.bodyEl.querySelector('#swap-from-btn');
      const toBtn = mockModal.bodyEl.querySelector('#swap-to-btn');
      if (fromBtn) fromBtn.dataset.token = 'STT';
      if (toBtn) toBtn.dataset.token = 'USDT';

      await swapHandler.handleSwitch();

      // Should call loadBalances and handleQuote
      expect(SwapService.getBalance).toHaveBeenCalled();
      expect(SwapService.getSwapQuote).toHaveBeenCalled();
    });
  });

  describe('handleExecute', () => {
    it('should execute swap when wallet connected', async () => {
      const button = mockModal.bodyEl.querySelector('#swap-execute-btn');
      const input = mockModal.bodyEl.querySelector('#from-amount');
      input.value = '1';

      // Setup token buttons
      const fromBtn = mockModal.bodyEl.querySelector('#swap-from-btn');
      const toBtn = mockModal.bodyEl.querySelector('#swap-to-btn');
      if (fromBtn) fromBtn.dataset.token = 'STT';
      if (toBtn) toBtn.dataset.token = 'USDT';

      await swapHandler.handleExecute(button);

      expect(SwapService.swapTokens).toHaveBeenCalled();
      expect(NotificationManager.showXPPopup).toHaveBeenCalled();
    });

    it('should request wallet connection when not connected', async () => {
      mockModal.walletAddress = null;
      const button = mockModal.bodyEl.querySelector('#swap-execute-btn');
      const dispatchSpy = vi.spyOn(window, 'dispatchEvent');

      await swapHandler.handleExecute(button);

      expect(dispatchSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'requestWalletConnect',
        })
      );
    });

    it('should validate input amount', async () => {
      const button = mockModal.bodyEl.querySelector('#swap-execute-btn');
      const input = mockModal.bodyEl.querySelector('#from-amount');
      input.value = '0';

      await swapHandler.handleExecute(button);

      expect(mockModal.showMessage).toHaveBeenCalledWith(
        expect.stringContaining('amount'),
        'error'
      );
    });
  });

  describe('cleanup', () => {
    it('should cleanup event listeners', async () => {
      await swapHandler.initUI();
      
      // Add some listeners
      swapHandler.quoteTimeout = setTimeout(() => {}, 1000);
      swapHandler.inputHandler = vi.fn();
      swapHandler.changeHandler = vi.fn();
      swapHandler.switchHandler = vi.fn();
      swapHandler.percentHandlers = [
        { btn: document.createElement('button'), handler: vi.fn() },
      ];

      swapHandler.cleanup();

      expect(swapHandler.quoteTimeout).toBeNull();
      expect(swapHandler.inputHandler).toBeNull();
      expect(swapHandler.changeHandler).toBeNull();
      expect(swapHandler.switchHandler).toBeNull();
      expect(swapHandler.percentHandlers).toEqual([]);
    });
  });
});
