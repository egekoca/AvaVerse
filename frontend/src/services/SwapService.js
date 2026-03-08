/**
 * SwapService
 * Handles token swaps via QuickSwap Algebra V4 (mainnet)
 * 
 * @class SwapServiceClass
 * @description Service for executing token swaps, getting quotes, and managing swap-related operations
 * on the Somnia blockchain network.
 * - Mainnet: QuickSwap Algebra V4 (multi-pair swaps) + WETH9 wrap/unwrap (SOMI ↔ WSOMI)
 * 
 * @example
 * ```javascript
 * await SwapService.init();
 * const quote = await SwapService.getSwapQuote('SOMI', 'USDT', '1');
 * const result = await SwapService.swapTokens('SOMI', 'USDT', '1');
 * ```
 */
import { ethers } from 'ethers';
import { NETWORK_CONFIG } from '../config/network.config.js';
import { 
  SWAP_CONFIG, 
  getSwapXpForSomiAmount,
  ERC20_ABI, 
  UNISWAP_ROUTER_ABI, 
  UNISWAP_FACTORY_ABI, 
  UNISWAP_PAIR_ABI, 
  WETH9_ABI,
  ALGEBRA_SWAP_ROUTER_ABI,
  ALGEBRA_QUOTER_V2_ABI,
  ALGEBRA_FACTORY_ABI,
  FEE_SWAP_ROUTER_ABI
} from '../config/swap.config.js';
import { ProfileService } from './ProfileService.js';

class SwapServiceClass {
  /**
   * Create a new SwapService instance
   * @constructor
   */
  constructor() {
    this.isInitialized = false;
    this.provider = null;
    this.signer = null;
    this.routerContract = null;
    this._externalPriceCache = {}; // { [symbol]: { price, ts } }
  }

  /**
   * Fetch USD price for well-known tokens from CoinGecko (5-min cache).
   * Used as a reliable fallback when on-chain pool prices are inaccurate.
   */
  async getExternalUSDPrice(symbol) {
    const COINGECKO_IDS = {
      WETH:  'ethereum',
      WBTC:  'bitcoin',
    };
    const id = COINGECKO_IDS[symbol];
    if (!id) return null;

    const now = Date.now();
    const cached = this._externalPriceCache[symbol];
    if (cached && now - cached.ts < 5 * 60 * 1000) return cached.price;

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const resp = await fetch(
        `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`,
        { signal: controller.signal }
      );
      clearTimeout(timer);
      if (!resp.ok) return cached?.price ?? null;
      const data = await resp.json();
      const price = data[id]?.usd;
      if (price > 0) this._externalPriceCache[symbol] = { price, ts: now };
      return price || null;
    } catch (_) {
      return cached?.price ?? null; // return stale cache on timeout/error
    }
  }

  /**
   * Initialize the swap service
   * Sets up the read-only provider for quotes and balance checks
   * 
   * @returns {Promise<boolean>} True if initialization successful, false otherwise
   * @throws {Error} If provider creation fails
   * 
   * @example
   * ```javascript
   * const success = await SwapService.init();
   * if (success) {
   *   console.log('Swap service initialized');
   * }
   * ```
   */
  async init() {
    if (this.isInitialized) return true;

    try {
      // Create read-only provider for quotes
      this.provider = new ethers.JsonRpcProvider(NETWORK_CONFIG.rpcUrl);
      this.isInitialized = true;
      return true;
    } catch (error) {
      console.error('SwapService init error:', error);
      return false;
    }
  }

  /**
   * Get read-only provider (always uses Somnia RPC)
   * For balance checks and quotes - ensures correct network
   * 
   * @returns {ethers.JsonRpcProvider} Read-only JSON-RPC provider for Somnia network
   * @description Creates a new provider instance for read operations. Always uses Somnia RPC
   * to ensure correct network regardless of MetaMask's current network.
   * 
   * @example
   * ```javascript
   * const provider = SwapService.getProvider();
   * const balance = await provider.getBalance(address);
   * ```
   */
  getProvider() {
    // Always use Somnia RPC for read operations to ensure correct network
    return new ethers.JsonRpcProvider(NETWORK_CONFIG.rpcUrl);
  }

  /**
   * Get Somnia Mainnet provider for QuickSwap operations
   * @returns {ethers.JsonRpcProvider} Read-only JSON-RPC provider for Somnia Mainnet
   */
  getMainnetProvider() {
    return new ethers.JsonRpcProvider('https://api.infra.mainnet.somnia.network');
  }
  
  /**
   * Get browser provider (MetaMask) for transactions
   * 
   * @returns {ethers.BrowserProvider|null} Browser provider if MetaMask is available, null otherwise
   * @description Returns a BrowserProvider instance connected to MetaMask for signing transactions.
   * Returns null if no wallet is detected.
   * 
   * @example
   * ```javascript
   * const provider = SwapService.getBrowserProvider();
   * if (provider) {
   *   const signer = await provider.getSigner();
   * }
   * ```
   */
  getBrowserProvider() {
    if (window.ethereum) {
      return new ethers.BrowserProvider(window.ethereum);
    }
    return null;
  }

  /**
   * Get signer from connected wallet (for transactions)
   * 
   * @returns {Promise<ethers.Signer>} Signer instance for transaction signing
   * @throws {Error} If no wallet is detected
   * 
   * @example
   * ```javascript
   * try {
   *   const signer = await SwapService.getSigner();
   *   // Use signer for transactions
   * } catch (error) {
   *   console.error('No wallet detected');
   * }
   * ```
   */
  async getSigner() {
    const browserProvider = this.getBrowserProvider();
    if (!browserProvider) {
      throw new Error('No wallet detected');
    }
    return await browserProvider.getSigner();
  }

  /**
   * Get connected wallet address
   * 
   * @returns {Promise<string|null>} Connected wallet address or null if not connected
   * @description Retrieves the currently connected wallet address from MetaMask.
   * Returns null if no wallet is connected or if an error occurs.
   * 
   * @example
   * ```javascript
   * const address = await SwapService.getWalletAddress();
   * if (address) {
   *   console.log('Connected:', address);
   * }
   * ```
   */
  async getWalletAddress() {
    if (!window.ethereum) return null;
    
    try {
      const accounts = await window.ethereum.request({ method: 'eth_accounts' });
      return accounts[0] || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get token address from symbol (with checksum validation)
   * 
   * @param {string} symbol - Token symbol (e.g., 'STT', 'USDT', 'SOMI', 'WSOMI')
   * @returns {string|null} Token contract address with checksum or null if not found
   * @description Converts a token symbol to its contract address. Returns checksummed address
   * for ERC20 tokens, or the native token placeholder for native tokens.
   * 
   * @example
   * ```javascript
   * const address = SwapService.getTokenAddress('STT');
   * // Returns: '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'
   * ```
   */
  getTokenAddress(symbol) {
    const address = SWAP_CONFIG.tokens[symbol];
    if (!address) return null;
    
    // Native token placeholder doesn't need checksum
    if (address.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee') {
      return address;
    }
    
    // Convert to checksum address
    try {
      return ethers.getAddress(address);
    } catch (e) {
      console.warn(`Invalid address for ${symbol}:`, address);
      return address;
    }
  }

  /**
   * Check if token is native (SOMI or WSOMI)
   * 
   * @param {string} symbol - Token symbol to check
   * @returns {boolean} True if token is native (SOMI or WSOMI), false otherwise
   * 
   * @example
   * ```javascript
   * const isNative = SwapService.isNativeToken('SOMI'); // true
   * const isNative2 = SwapService.isNativeToken('USDT'); // false
   * ```
   */
  isNativeToken(symbol) {
    return symbol === 'SOMI' || symbol === 'WSOMI';
  }

  /**
   * Get token decimals from config
   * @param {string} symbol - Token symbol
   * @returns {number} Token decimals (default 18)
   */
  getDecimals(symbol) {
    const info = SWAP_CONFIG.tokenInfo[symbol];
    return info?.decimals ?? 18;
  }

  /**
   * Get user's token balance
   * 
   * @param {string} tokenSymbol - Token symbol (STT, USDT, SOMI, WSOMI, etc.)
   * @param {string} userAddress - User wallet address
   * @returns {Promise<string>} Token balance as a formatted string (e.g., '10.5')
   * @description Retrieves the balance of a specific token for a given wallet address.
   * Automatically uses the correct network provider based on token type (mainnet/testnet).
   * Returns '0' if address is null or if an error occurs.
   * 
   * @example
   * ```javascript
   * const balance = await SwapService.getBalance('STT', '0x1234...');
   * console.log(`Balance: ${balance} STT`);
   * ```
   */
  async getBalance(tokenSymbol, userAddress) {
    if (!userAddress) return '0';

    try {
      // Determine which network/provider to use based on token config
      const tokenInfo = SWAP_CONFIG.tokenInfo[tokenSymbol];
      const isMainnetToken = tokenInfo?.network === 'mainnet';
      let provider;
      
      if (isMainnetToken) {
        provider = this.getMainnetProvider();
      } else {
        provider = this.getProvider(); // Testnet RPC
      }

      // Native tokens (STT on testnet, SOMI on mainnet)
      if (tokenSymbol === 'STT' || tokenSymbol === 'SOMI') {
        // Native token balance
        const balance = await provider.getBalance(userAddress);
        return ethers.formatUnits(balance, 18);
      } else {
        // ERC20 token balance
        const tokenAddress = this.getTokenAddress(tokenSymbol);
        if (!tokenAddress) return '0';
        
        // Skip if placeholder address
        if (tokenAddress === '0x0000000000000000000000000000000000000000') {
          return '0';
        }

        const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
        
        // Check if contract exists by getting code
        const code = await provider.getCode(tokenAddress);
        if (code === '0x' || code === '0x0') {
          // Contract doesn't exist at this address
          return '0';
        }
        
        const balance = await tokenContract.balanceOf(userAddress);
        return ethers.formatUnits(balance, this.getDecimals(tokenSymbol));
      }
    } catch (error) {
      // Silently return 0 for any balance errors
      return '0';
    }
  }

  /**
   * Get swap quote from QuickSwap Algebra V4 QuoterV2 (Mainnet)
   * 
   * @param {string} tokenInAddress - Input token contract address (use WSOMI for native SOMI)
   * @param {string} tokenOutAddress - Output token contract address
   * @param {string|number} amount - Input amount to swap
   * @returns {Promise<Object>} Quote result with amountOut and fee
   * @description Uses QuoterV2.quoteExactInputSingle via staticCall (no gas cost).
   */
  async getQuickSwapQuote(tokenInAddress, tokenOutAddress, amount, fromDecimals = 18) {
    const amountIn = ethers.parseUnits(amount.toString(), fromDecimals);
    return this.getQuickSwapQuoteWei(tokenInAddress, tokenOutAddress, amountIn);
  }

  /**
   * Quote a single-hop swap using amount in wei.
   * @param {string} tokenInAddress
   * @param {string} tokenOutAddress
   * @param {bigint} amountIn
   * @returns {Promise<Object>}
   */
  async getQuickSwapQuoteWei(tokenInAddress, tokenOutAddress, amountIn) {
    const provider = this.getMainnetProvider();
    const quoterAddress = ethers.getAddress(SWAP_CONFIG.quickswap.quoterV2);
    const quoterContract = new ethers.Contract(quoterAddress, ALGEBRA_QUOTER_V2_ABI, provider);
    
    // quoteExactInputSingle is not a view function in Algebra V4,
    // so we must use staticCall to simulate without sending a tx
    const result = await quoterContract.quoteExactInputSingle.staticCall({
      tokenIn: tokenInAddress,
      tokenOut: tokenOutAddress,
      deployer: SWAP_CONFIG.quickswap.poolDeployer,
      amountIn: amountIn,
      limitSqrtPrice: 0n // 0 = no price limit
    });
    
    return {
      amountOut: result.amountOut,
      amountIn: result.amountIn,
      sqrtPriceAfter: result.sqrtPriceX96After,
      fee: result.fee // fee in hundredths of a bip (e.g. 3000 = 0.3%)
    };
  }

  /**
   * Get USD price for a token (via QuickSwap quote against USDC or USDT).
   * Stablecoins return 1.0 directly. Non-stablecoins are quoted against USDC;
   * falls back to USDT if no USDC pool exists. Returns null on failure.
   * @param {string} symbol - Token symbol (e.g. 'SOMI', 'WETH')
   * @returns {Promise<number|null>}
   */
  async getTokenUSDPrice(symbol) {
    if (symbol === 'USDC' || symbol === 'USDT') return 1.0;

    try {
      const tokenAddress = (symbol === 'SOMI')
        ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI)
        : ethers.getAddress(this.getTokenAddress(symbol));
      if (!tokenAddress) return null;

      const decimals = this.getDecimals(symbol === 'SOMI' ? 'SOMI' : symbol);
      const oneUnit = ethers.parseUnits('1', decimals);

      const wsomiAddress = ethers.getAddress(SWAP_CONFIG.tokens.WSOMI);
      const usdcAddress  = ethers.getAddress(this.getTokenAddress('USDC'));
      const usdtAddress  = ethers.getAddress(this.getTokenAddress('USDT'));
      const isWsomi = tokenAddress.toLowerCase() === wsomiAddress.toLowerCase();

      // Run all price lookups in parallel: external (CoinGecko) + on-chain pools
      const [externalPrice, ...poolResults] = await Promise.all([
        this.getExternalUSDPrice(symbol),
        // Single-hop to USDC
        this.getQuickSwapQuoteWei(tokenAddress, usdcAddress, oneUnit)
          .then(r => parseFloat(ethers.formatUnits(r.amountOut, 6))).catch(() => null),
        // Single-hop to USDT
        this.getQuickSwapQuoteWei(tokenAddress, usdtAddress, oneUnit)
          .then(r => parseFloat(ethers.formatUnits(r.amountOut, 6))).catch(() => null),
        // Two-hop via WSOMI → USDC (skip if token IS wsomi)
        isWsomi ? Promise.resolve(null) :
          this.getQuickSwapQuoteWei(tokenAddress, wsomiAddress, oneUnit)
            .then(hop1 => this.getQuickSwapQuoteWei(wsomiAddress, usdcAddress, hop1.amountOut))
            .then(r => parseFloat(ethers.formatUnits(r.amountOut, 6)))
            .catch(() => null)
      ]);

      // Prefer CoinGecko for well-known tokens (WETH, WBTC) — Somnia DEX pools
      // for these tokens often have illiquid or mispriced USDC pairs.
      if (externalPrice && externalPrice > 0) return externalPrice;

      const prices = poolResults.filter(p => p !== null && p > 0);
      if (prices.length === 0) return null;
      return Math.max(...prices);
    } catch (_) {
      return null;
    }
  }

  /**
   * Build candidate routes for a swap: direct and preferred 2-hop routes.
   * @param {string} tokenInAddress
   * @param {string} tokenOutAddress
   * @returns {Promise<Array<string[]>>}
   */
  /**
   * Find the best route by trying ALL 1-hop and 2-hop combinations in parallel.
   * No manual intermediate list needed — every known token is a candidate bridge.
   *
   * @param {string} fromToken - source token symbol
   * @param {string} toToken - destination token symbol
   * @param {bigint} amountInWei - input amount in wei
   * @returns {Promise<Object>} best route quote
   */
  async getBestMainnetRouteQuote(fromToken, toToken, amountInWei) {
    const tokenInAddress = (fromToken === 'SOMI')
      ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI)
      : ethers.getAddress(this.getTokenAddress(fromToken));
    const tokenOutAddress = (toToken === 'SOMI')
      ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI)
      : ethers.getAddress(this.getTokenAddress(toToken));

    const hopSymbols = this.getRouteSymbolsMap();

    // Collect all real token addresses (no native placeholder)
    const allAddresses = Object.entries(SWAP_CONFIG.tokens)
      .filter(([, addr]) => addr.toLowerCase() !== '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee')
      .map(([, addr]) => ethers.getAddress(addr));

    // Possible intermediaries = all tokens except tokenIn and tokenOut
    const intermediaries = allAddresses.filter(
      a => a.toLowerCase() !== tokenInAddress.toLowerCase() &&
           a.toLowerCase() !== tokenOutAddress.toLowerCase()
    );

    // Build all candidate routes: 1-hop direct + every 2-hop via each intermediary
    const candidates = [
      [tokenInAddress, tokenOutAddress],
      ...intermediaries.map(mid => [tokenInAddress, mid, tokenOutAddress])
    ];

    // Quote every candidate in parallel; failed quotes return null
    const quotePromises = candidates.map(async (route) => {
      try {
        if (route.length === 2) {
          const q = await this.getQuickSwapQuoteWei(route[0], route[1], amountInWei);
          return {
            routeAddresses: route,
            amountOut: q.amountOut,
            firstHopFee: q.fee,
            secondHopFee: null,
            hops: 1,
            routeSymbols: route.map(a => hopSymbols[a.toLowerCase()] || a)
          };
        } else {
          const q1 = await this.getQuickSwapQuoteWei(route[0], route[1], amountInWei);
          const q2 = await this.getQuickSwapQuoteWei(route[1], route[2], q1.amountOut);
          return {
            routeAddresses: route,
            amountOut: q2.amountOut,
            firstHopFee: q1.fee,
            secondHopFee: q2.fee,
            hops: 2,
            routeSymbols: route.map(a => hopSymbols[a.toLowerCase()] || a)
          };
        }
      } catch (_) {
        return null; // pool doesn't exist or quote failed — skip
      }
    });

    const results = await Promise.all(quotePromises);
    const valid = results.filter(r => r !== null);

    if (valid.length === 0) {
      throw new Error('Could not get price quote. Pool may not exist for this pair.');
    }

    // Return the route with the highest output amount
    return valid.reduce((best, r) => r.amountOut > best.amountOut ? r : best);
  }

  /**
   * Build a lowercase-address -> symbol map for route display.
   * @returns {Object<string, string>}
   */
  getRouteSymbolsMap() {
    const map = {};
    Object.keys(SWAP_CONFIG.tokens).forEach((symbol) => {
      const address = SWAP_CONFIG.tokens[symbol];
      if (!address || address.toLowerCase() === '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee') return;
      map[address.toLowerCase()] = symbol;
    });

    // For route readability, display WSOMI as SOMI for user-facing paths.
    const wsomi = SWAP_CONFIG.tokens.WSOMI;
    if (wsomi) {
      map[wsomi.toLowerCase()] = 'SOMI';
    }
    return map;
  }

  /**
   * Check if a QuickSwap pool exists for a token pair (Mainnet)
   * 
   * @param {string} tokenA - Token A address
   * @param {string} tokenB - Token B address
   * @returns {Promise<boolean>} True if pool exists
   */
  async quickSwapPoolExists(tokenA, tokenB) {
    try {
      const provider = this.getMainnetProvider();
      const factoryAddress = ethers.getAddress(SWAP_CONFIG.quickswap.factory);
      const factoryContract = new ethers.Contract(factoryAddress, ALGEBRA_FACTORY_ABI, provider);
      
      const poolAddress = await factoryContract.poolByPair(tokenA, tokenB);
      return poolAddress !== '0x0000000000000000000000000000000000000000';
    } catch (error) {
      console.error('Pool check error:', error);
      return false;
    }
  }

  /**
   * Execute a swap via QuickSwap Algebra V4 SwapRouter (Mainnet)
   * 
   * @param {string} fromToken - Source token symbol
   * @param {string} toToken - Destination token symbol
   * @param {string|number} amount - Amount to swap
   * @returns {Promise<Object>} Swap result
   */
  async quickSwapTokens(fromToken, toToken, amount) {
    const userAddress = await this.getWalletAddress();
    if (!userAddress) {
      throw new Error('Please connect your wallet first');
    }

    // Ensure on Somnia Mainnet
    await this.ensureMainnet();

    const signer = await this.getSigner();
    
    // Resolve token addresses - use WSOMI for native SOMI in router calls
    const isFromNative = (fromToken === 'SOMI');
    const isToNative = (toToken === 'SOMI');
    const tokenInAddress = isFromNative 
      ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI) 
      : ethers.getAddress(this.getTokenAddress(fromToken));
    const tokenOutAddress = isToNative 
      ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI) 
      : ethers.getAddress(this.getTokenAddress(toToken));

    if (!tokenInAddress || !tokenOutAddress) {
      throw new Error('Token not supported');
    }

    const fromDecimals = this.getDecimals(isFromNative ? 'SOMI' : fromToken);
    const toDecimals = this.getDecimals(isToNative ? 'SOMI' : toToken);
    const totalAmountIn = ethers.parseUnits(amount.toString(), fromDecimals);

    // ── Platform fee (2.5%) — calculated for quote accuracy ──
    const feeAmount = totalAmountIn * 250n / 10000n;
    const netAmountIn = totalAmountIn - feeAmount;

    // Check balance (user needs totalAmountIn = swap + fee)
    const mainnetProvider = this.getMainnetProvider();
    if (isFromNative) {
      const balance = await mainnetProvider.getBalance(userAddress);
      if (balance < totalAmountIn) {
        throw new Error('Insufficient SOMI balance');
      }
    } else {
      const tokenContract = new ethers.Contract(tokenInAddress, ERC20_ABI, mainnetProvider);
      const balance = await tokenContract.balanceOf(userAddress);
      if (balance < totalAmountIn) {
        throw new Error(`Insufficient ${fromToken} balance`);
      }
    }

    // Get best route quote for the net amount (after fee) for accurate slippage protection.
    let routeQuote;
    try {
      routeQuote = await this.getBestMainnetRouteQuote(fromToken, toToken, netAmountIn);
    } catch (quoteErr) {
      console.error('QuickSwap quote error, using fallback:', quoteErr);
      throw new Error('Could not get price quote. Pool may not exist for this pair.');
    }

    const minAmountOut = routeQuote.amountOut * BigInt(Math.floor((1 - SWAP_CONFIG.settings.slippageTolerance) * 10000)) / 10000n;
    const deadline = Math.floor(Date.now() / 1000) + SWAP_CONFIG.settings.deadline;

    const isMultiHop = routeQuote.hops > 1;

    // ── Approve whichever router will be used ──
    if (!isFromNative) {
      const routerToApprove = ethers.getAddress(SWAP_CONFIG.feeSwapRouter);
      const tokenContract = new ethers.Contract(tokenInAddress, ERC20_ABI, signer);
      const currentAllowance = await tokenContract.allowance(userAddress, routerToApprove);
      if (currentAllowance < totalAmountIn) {
        const approveTx = await tokenContract.approve(routerToApprove, totalAmountIn);
        await approveTx.wait();
      }
    }

    let swapTx;
    try {
      if (isMultiHop) {
        // ── Multi-hop: ──
        // Algebra V4 path encoding:
        // tokenA (20 bytes) + deployer (20 bytes) + tokenB (20 bytes) [+ deployer + tokenC ...]
        // On Somnia the deployer is always the zero address.
        const deployerHex = '0000000000000000000000000000000000000000'; // 20 bytes, zero deployer
        const pathHex = routeQuote.routeAddresses.reduce((acc, addr, i) => {
          if (i === 0) return acc + addr.slice(2);
          return acc + deployerHex + addr.slice(2);
        }, '0x');

        const feeRouterAddress = ethers.getAddress(SWAP_CONFIG.feeSwapRouter);
        const feeRouter = new ethers.Contract(feeRouterAddress, FEE_SWAP_ROUTER_ABI, signer);

        if (isFromNative) {
          if (isToNative) throw new Error('Cannot swap SOMI to SOMI');
          swapTx = await feeRouter.swapNativeToTokenMultiHop(pathHex, deadline, minAmountOut, { value: totalAmountIn });
        } else {
          swapTx = await feeRouter.swapTokenToTokenMultiHop(pathHex, tokenInAddress, deadline, totalAmountIn, minAmountOut, isToNative);
        }
      } else {
        // ── Single-hop:  ──
        const feeRouterAddress = ethers.getAddress(SWAP_CONFIG.feeSwapRouter);
        const feeRouter = new ethers.Contract(feeRouterAddress, FEE_SWAP_ROUTER_ABI, signer);

        if (isFromNative) {
          if (isToNative) throw new Error('Cannot swap SOMI to SOMI');
          swapTx = await feeRouter.swapNativeToToken(
            tokenOutAddress,
            SWAP_CONFIG.quickswap.poolDeployer,
            deadline,
            minAmountOut,
            0n,
            { value: totalAmountIn }
          );
        } else {
          swapTx = await feeRouter.swapTokenToToken(
            tokenInAddress,
            tokenOutAddress,
            SWAP_CONFIG.quickswap.poolDeployer,
            deadline,
            totalAmountIn,
            minAmountOut,
            0n,
            isToNative
          );
        }
      }

      const receipt = await swapTx.wait();
      if (receipt.status !== 1) {
        throw new Error('Transaction failed');
      }
      
      const outputAmount = ethers.formatUnits(routeQuote.amountOut, toDecimals);
      const somiAmount = (fromToken === 'SOMI' || fromToken === 'WSOMI')
        ? parseFloat(amount)
        : (toToken === 'SOMI' || toToken === 'WSOMI')
          ? parseFloat(outputAmount)
          : 0;
      const xpReward = getSwapXpForSomiAmount(somiAmount);

      // Claim reward via backend (verifies tx on-chain, grants XP + stat)
      ProfileService.claimReward(swapTx.hash, 'swap', {
        amount: amount.toString(),
        fromToken,
        toToken,
        outputAmount,
        somiAmount
      });

      // Dispatch success event
      window.dispatchEvent(new CustomEvent('swapCompleted', {
        detail: {
          fromToken,
          toToken,
          amount,
          outputAmount,
          txHash: swapTx.hash,
          xpReward
        }
      }));

      return {
        success: true,
        message: `Successfully swapped ${amount} ${fromToken} to ${parseFloat(outputAmount).toFixed(4)} ${toToken}!`,
        txHash: swapTx.hash,
        outputAmount,
        xpReward
      };

    } catch (error) {
      console.error('QuickSwap swap error:', error);

      let message = error.message;
      if (message.includes('insufficient funds')) {
        message = 'Insufficient funds for gas';
      } else if (message.includes('user rejected')) {
        message = 'Transaction rejected by user';
      } else if (message.includes('Too little received')) {
        message = 'Price changed too much. Try increasing slippage.';
      } else if (message.includes('SPL')) {
        message = 'Price limit exceeded. Try a smaller amount.';
      } else if (message.includes('unrecognized selector') || message.includes('function selector was not recognized')) {
        message = 'Swap failed. Please try again.';
      }

      throw new Error(message);
    }
  }

  /**
   * Ensure MetaMask is on Somnia Mainnet, switch if needed
   * @returns {Promise<void>}
   */
  async ensureMainnet() {
    const targetChainId = 5031;
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }

    const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
    const currentChainId = parseInt(chainIdHex, 16);

    if (currentChainId !== targetChainId) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x' + targetChainId.toString(16) }]
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: '0x' + targetChainId.toString(16),
              chainName: 'Somnia Mainnet',
              rpcUrls: ['https://api.infra.mainnet.somnia.network'],
              nativeCurrency: {
                name: 'Somnia Token',
                symbol: 'SOMI',
                decimals: 18
              },
              blockExplorerUrls: ['https://explorer.somnia.network']
            }]
          });
        } else {
          throw new Error('Please switch to Somnia Mainnet in your wallet');
        }
      }
    }
  }

  /**
   * Get exchange rate from Uniswap pool reserves (Testnet only)
   * 
   * @param {string} tokenInAddress - Input token contract address
   * @param {string} tokenOutAddress - Output token contract address
   * @returns {Promise<number|null>} Exchange rate (output/input) or null if pool doesn't exist
   * @description Calculates the exchange rate between two tokens by querying the Uniswap V2
   * pair contract reserves. Returns null if the pair doesn't exist or if an error occurs.
   * 
   * @example
   * ```javascript
   * const rate = await SwapService.getRateFromPool(tokenInAddr, tokenOutAddr);
   * if (rate) {
   *   console.log(`1 tokenIn = ${rate} tokenOut`);
   * }
   * ```
   */
  async getRateFromPool(tokenInAddress, tokenOutAddress) {
    try {
      const provider = this.getProvider();
      
      // Skip if either token is placeholder
      if (tokenInAddress === '0x0000000000000000000000000000000000000000' ||
          tokenOutAddress === '0x0000000000000000000000000000000000000000') {
        return null;
      }
      
      // Get factory address from router dynamically
      const routerAddress = ethers.getAddress(SWAP_CONFIG.router);
      
      // Check if router contract exists
      const routerCode = await provider.getCode(routerAddress);
      if (routerCode === '0x' || routerCode === '0x0') {
        return null;
      }
      
      const routerContract = new ethers.Contract(
        routerAddress,
        UNISWAP_ROUTER_ABI,
        provider
      );
      
      // Router has factory() function that returns the factory address
      const factoryAddress = await routerContract.factory();
      
      const factoryContract = new ethers.Contract(
        factoryAddress,
        UNISWAP_FACTORY_ABI,
        provider
      );

      // Get pair address
      const pairAddress = await factoryContract.getPair(tokenInAddress, tokenOutAddress);
      
      // Check if pair exists
      if (pairAddress === '0x0000000000000000000000000000000000000000') {
        return null;
      }

      // Get pair contract
      const pairContract = new ethers.Contract(
        pairAddress,
        UNISWAP_PAIR_ABI,
        provider
      );

      // Get reserves
      const [reserve0, reserve1] = await pairContract.getReserves();
      const token0 = await pairContract.token0();

      // Calculate rate based on token order
      let rate;
      if (token0.toLowerCase() === tokenInAddress.toLowerCase()) {
        // tokenIn is token0, so rate = reserve1 / reserve0
        rate = Number(reserve1) / Number(reserve0);
      } else {
        // tokenIn is token1, so rate = reserve0 / reserve1
        rate = Number(reserve0) / Number(reserve1);
      }

      return rate;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get swap quote from router or pool
   * 
   * @param {string} fromToken - Source token symbol (e.g., 'STT', 'USDT', 'SOMI', 'WSOMI')
   * @param {string} toToken - Destination token symbol
   * @param {string|number} amount - Input amount to swap
   * @returns {Promise<SwapQuote>} Quote object with swap details
   * @throws {Error} If token is not supported or if trying to swap same token
   * 
   * @typedef {Object} SwapQuote
   * @property {string} fromToken - Source token symbol
   * @property {string} toToken - Destination token symbol
   * @property {string} inputAmount - Input amount
   * @property {string} outputAmount - Expected output amount
   * @property {string} rate - Exchange rate
   * @property {string} priceImpact - Price impact estimate
   * @property {string} fee - Swap fee amount
   * @property {boolean} estimated - Whether quote is estimated (true) or from router (false)
   * 
   * @description Gets a swap quote from the Uniswap router. Falls back to pool reserves
   * or configured fallback rates if router query fails. Used to display estimated output
   * before executing a swap.
   * 
   * @example
   * ```javascript
   * const quote = await SwapService.getSwapQuote('STT', 'USDT', '1');
   * console.log(`1 STT = ${quote.outputAmount} USDT`);
   * console.log(`Fee: ${quote.fee}`);
   * ```
   */
  async getSwapQuote(fromToken, toToken, amount) {
    await this.init();

    // ─── Mainnet QuickSwap Algebra V4 quotes ───
    const isMainnet = await this.isMainnet();
    const isMainnetToken = (sym) => sym === 'SOMI' || sym === 'WSOMI' || 
      (SWAP_CONFIG.tokenInfo[sym] && SWAP_CONFIG.tokenInfo[sym].network === 'mainnet');
    
    if (isMainnet || (isMainnetToken(fromToken) && isMainnetToken(toToken))) {
      // SOMI ↔ WSOMI wrapping is 1:1, handled separately by wrapSOMI/unwrapWSOMI
      if ((fromToken === 'SOMI' && toToken === 'WSOMI') || (fromToken === 'WSOMI' && toToken === 'SOMI')) {
        const minReceived = parseFloat(amount) * (1 - SWAP_CONFIG.settings.slippageTolerance);
        return {
          fromToken,
          toToken,
          inputAmount: amount,
          outputAmount: amount,
          outputAmountRaw: amount,
          rate: '1.0000',
          priceImpact: '0%',
          fee: '0',
          minimumReceived: minReceived.toFixed(6),
          route: `${fromToken} -> ${toToken}`,
          routeSymbols: [fromToken, toToken],
          hops: 1,
          estimated: false
        };
      }

      // Use WSOMI address for native SOMI in QuickSwap
      const tokenInAddress = (fromToken === 'SOMI') 
        ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI)
        : ethers.getAddress(this.getTokenAddress(fromToken));
      const tokenOutAddress = (toToken === 'SOMI')
        ? ethers.getAddress(SWAP_CONFIG.tokens.WSOMI)
        : ethers.getAddress(this.getTokenAddress(toToken));

      if (!tokenInAddress || !tokenOutAddress) {
        throw new Error('Token not supported');
      }
      if (tokenInAddress === tokenOutAddress) {
        throw new Error('Cannot swap same token');
      }

      try {
        const fromDecimals = this.getDecimals(fromToken === 'SOMI' ? 'SOMI' : fromToken);
        const toDecimals = this.getDecimals(toToken === 'SOMI' ? 'SOMI' : toToken);

        // Platform fee (2.5%) deducted via BigInt to avoid floating-point
        // rounding beyond token's decimal precision (e.g. USDC has 6 decimals)
        const amountWei = ethers.parseUnits(parseFloat(amount).toFixed(fromDecimals), fromDecimals);
        const feeWei = amountWei * 250n / 10000n;
        const netWei = amountWei - feeWei;
        const routeQuote = await this.getBestMainnetRouteQuote(fromToken, toToken, netWei);

        // All calculations in BigInt — only format to string for display at the end
        const outputAmount = ethers.formatUnits(routeQuote.amountOut, toDecimals);

        // Rate: amountOut / netWei adjusted for decimal difference (4 dp precision)
        const rateBig = routeQuote.amountOut * 10n ** BigInt(fromDecimals) * 10000n
                      / (netWei * 10n ** BigInt(toDecimals));
        const rate = (Number(rateBig) / 10000).toFixed(4);

        // Platform fee: already computed as feeWei above
        const platformFee = ethers.formatUnits(feeWei, fromDecimals);

        // AMM fee from first hop in input token units.
        // In multi-hop routes, second hop fee is in intermediate token units.
        const ammFeeWei = netWei * routeQuote.firstHopFee / 1_000_000n;
        const ammFee = ethers.formatUnits(ammFeeWei, fromDecimals);

        const slippageTolerance = SWAP_CONFIG.settings.slippageTolerance;
        const minOutWei = routeQuote.amountOut * BigInt(Math.floor((1 - slippageTolerance) * 10000)) / 10000n;
        const minimumReceived = ethers.formatUnits(minOutWei, toDecimals);
        const routeText = routeQuote.routeSymbols.join(' -> ');
        const priceImpact = routeQuote.hops === 2 ? '< 1.0%' : '< 0.5%';
        const feeLabel = routeQuote.hops === 2
          ? `${parseFloat(ammFee).toFixed(4)}+`
          : parseFloat(ammFee).toFixed(4);

        // Display precision: use token's own decimal count (max 8), strip trailing zeros
        const displayDp = Math.min(toDecimals, 8);
        const outputAmountDisplay = parseFloat(outputAmount).toFixed(displayDp)
          .replace(/\.?(0+)$/, (m, zeros, offset, str) => str.includes('.') ? m.replace(/0+$/, '').replace(/\.$/, '') : '');

        return {
          fromToken,
          toToken,
          inputAmount: amount,
          outputAmount: outputAmountDisplay || parseFloat(outputAmount).toPrecision(4),
          outputAmountRaw: outputAmount,
          rate,
          priceImpact,
          fee: feeLabel,
          platformFee: parseFloat(platformFee).toFixed(4),
          minimumReceived: parseFloat(minimumReceived).toFixed(6),
          route: routeText,
          routeSymbols: routeQuote.routeSymbols,
          routeAddresses: routeQuote.routeAddresses,
          hops: routeQuote.hops,
          estimated: false
        };
      } catch (quoteError) {
        console.error('QuickSwap quote failed:', quoteError);
        // Fallback
        const pairKey = `${fromToken}-${toToken}`;
        const reversePairKey = `${toToken}-${fromToken}`;
        let estimatedRate = SWAP_CONFIG.fallbackRates[pairKey];
        if (!estimatedRate && SWAP_CONFIG.fallbackRates[reversePairKey]) {
          estimatedRate = 1 / SWAP_CONFIG.fallbackRates[reversePairKey];
        }
        estimatedRate = estimatedRate || 1.0;

        const platformFeeRate = SWAP_CONFIG.settings.platformFee;
        const netAmount = parseFloat(amount) * (1 - platformFeeRate);
        const rawOutputAmount = netAmount * estimatedRate * (1 - SWAP_CONFIG.settings.fee);
        const toDecimals = this.getDecimals(toToken === 'SOMI' ? 'SOMI' : toToken);
        const displayDp = Math.min(toDecimals, 8);
        const outputAmountDisplay = rawOutputAmount.toFixed(displayDp).replace(/\.?0+$/, '') || rawOutputAmount.toFixed(4);
        const feeAmount = (netAmount * SWAP_CONFIG.settings.fee).toFixed(4);
        const platformFee = (parseFloat(amount) * platformFeeRate).toFixed(4);

        return {
          fromToken,
          toToken,
          inputAmount: amount,
          outputAmount: outputAmountDisplay,
          outputAmountRaw: String(rawOutputAmount),
          rate: estimatedRate.toFixed(4),
          priceImpact: '< 10%',
          fee: feeAmount,
          platformFee,
          minimumReceived: (rawOutputAmount * (1 - SWAP_CONFIG.settings.slippageTolerance)).toFixed(6),
          route: `${fromToken} -> ${toToken}`,
          routeSymbols: [fromToken, toToken],
          routeAddresses: [tokenInAddress, tokenOutAddress],
          hops: 1,
          estimated: true
        };
      }
    }

    // ─── Testnet Uniswap V2 quotes (legacy) ───
    const tokenInAddress = this.getTokenAddress(fromToken === 'STT' ? 'WSTT' : fromToken);
    const tokenOutAddress = this.getTokenAddress(toToken === 'STT' ? 'WSTT' : toToken);

    if (!tokenInAddress || !tokenOutAddress) {
      throw new Error('Token not supported');
    }

    if (tokenInAddress === tokenOutAddress) {
      throw new Error('Cannot swap same token');
    }

    const provider = this.getProvider();
    const routerAddress = ethers.getAddress(SWAP_CONFIG.router);
    const routerContract = new ethers.Contract(
      routerAddress,
      UNISWAP_ROUTER_ABI,
      provider
    );

    const amountIn = ethers.parseUnits(amount.toString(), 18);
    const path = [tokenInAddress, tokenOutAddress];

    try {
      // Try to get quote from router
      const amounts = await routerContract.getAmountsOut(amountIn, path);
      const outputAmount = ethers.formatUnits(amounts[1], 18);
      const rate = (parseFloat(outputAmount) / parseFloat(amount)).toFixed(4);
      const feeAmount = parseFloat(amount) * SWAP_CONFIG.settings.fee;

      return {
        fromToken,
        toToken,
        inputAmount: amount,
        outputAmount: parseFloat(outputAmount).toFixed(4),
        rate,
        priceImpact: '< 0.5%',
        fee: feeAmount.toFixed(4),
        estimated: false
      };
    } catch (routerError) {
      // Router failed, try to get rate from pool reserves
      const poolRate = await this.getRateFromPool(tokenInAddress, tokenOutAddress);
      
      let estimatedRate;
      if (poolRate !== null) {
        // Use pool rate from reserves
        estimatedRate = poolRate;
      } else {
        // Fallback to configured rates
        const pairKey = `${fromToken}-${toToken}`;
        const reversePairKey = `${toToken}-${fromToken}`;
        
        estimatedRate = SWAP_CONFIG.fallbackRates[pairKey];
        if (!estimatedRate && SWAP_CONFIG.fallbackRates[reversePairKey]) {
          estimatedRate = 1 / SWAP_CONFIG.fallbackRates[reversePairKey];
        }
        estimatedRate = estimatedRate || 1.0;
      }

      const outputAmount = (parseFloat(amount) * estimatedRate * (1 - SWAP_CONFIG.settings.fee)).toFixed(4);
      const feeAmount = (parseFloat(amount) * SWAP_CONFIG.settings.fee).toFixed(4);

      return {
        fromToken,
        toToken,
        inputAmount: amount,
        outputAmount,
        rate: estimatedRate.toFixed(4),
        priceImpact: '< 10%',
        fee: feeAmount,
        estimated: true
      };
    }
  }

  /**
   * Check if MetaMask is on correct network (Somnia) and switch if needed
   * 
   * @returns {Promise<boolean>} True if network is correct or successfully switched
   * @throws {Error} If wallet is not detected or network switch fails
   * @description Verifies that MetaMask is connected to the Somnia network. If not,
   * attempts to switch or add the network. Throws an error if the user rejects the switch.
   * 
   * @example
   * ```javascript
   * try {
   *   await SwapService.checkNetwork();
   *   // Network is correct, proceed with swap
   * } catch (error) {
   *   console.error('Network switch required:', error.message);
   * }
   * ```
   */
  async checkNetwork() {
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }
    
    const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
    const currentChainId = parseInt(chainIdHex, 16);
    
    if (currentChainId !== NETWORK_CONFIG.chainId) {
      // Try to switch network
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x' + NETWORK_CONFIG.chainId.toString(16) }]
        });
      } catch (switchError) {
        // Network not added, try to add it
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: '0x' + NETWORK_CONFIG.chainId.toString(16),
              chainName: NETWORK_CONFIG.chainName,
              rpcUrls: [NETWORK_CONFIG.rpcUrl],
              nativeCurrency: NETWORK_CONFIG.nativeCurrency,
              blockExplorerUrls: [NETWORK_CONFIG.blockExplorer]
            }]
          });
        } else {
          throw new Error('Please switch to Somnia Testnet in your wallet');
        }
      }
    }
    return true;
  }

  /**
   * Execute token swap transaction
   * 
   * @param {string} fromToken - Source token symbol (e.g., 'STT', 'USDT', 'SOMI', 'WSOMI')
   * @param {string} toToken - Destination token symbol
   * @param {string|number} amount - Amount to swap
   * @returns {Promise<SwapResult>} Swap result object
   * @throws {Error} If wallet not connected, insufficient balance, or transaction fails
   * 
   * @typedef {Object} SwapResult
   * @property {boolean} success - Whether swap was successful
   * @property {string} message - Success message
   * @property {string} txHash - Transaction hash
   * @property {string} outputAmount - Actual output amount received
   * 
   * @description Executes a token swap on the Somnia network using Uniswap V2 router.
   * Handles native token swaps (STT), ERC20 token swaps, and mixed swaps. Automatically
   * approves tokens if needed. Adds XP reward and updates stats on successful swap.
   * 
   * @example
   * ```javascript
   * try {
   *   const result = await SwapService.swapTokens('STT', 'USDT', '1');
   *   console.log('Swap successful:', result.txHash);
   * } catch (error) {
   *   console.error('Swap failed:', error.message);
   * }
   * ```
   */
  async swapTokens(fromToken, toToken, amount) {
    // Check wallet connection
    const userAddress = await this.getWalletAddress();
    if (!userAddress) {
      throw new Error('Please connect your wallet first');
    }

    // ─── Mainnet: route to QuickSwap Algebra V4 ───
    const isMainnet = await this.isMainnet();
    const isMainnetToken = (sym) => sym === 'SOMI' || sym === 'WSOMI' ||
      (SWAP_CONFIG.tokenInfo[sym] && SWAP_CONFIG.tokenInfo[sym].network === 'mainnet');

    if (isMainnet || (isMainnetToken(fromToken) && isMainnetToken(toToken))) {
      // SOMI ↔ WSOMI wrapping is still handled by wrapSOMI/unwrapWSOMI
      if (fromToken === 'SOMI' && toToken === 'WSOMI') {
        return this.wrapSOMI(amount);
      }
      if (fromToken === 'WSOMI' && toToken === 'SOMI') {
        return this.unwrapWSOMI(amount);
      }
      // All other mainnet swaps via QuickSwap
      return this.quickSwapTokens(fromToken, toToken, amount);
    }

    // ─── Testnet: Uniswap V2 (legacy) ───
    // Ensure MetaMask is on Somnia network
    await this.checkNetwork();

    const signer = await this.getSigner();
    
    const tokenInAddress = this.getTokenAddress(fromToken === 'STT' ? 'WSTT' : fromToken);
    const tokenOutAddress = this.getTokenAddress(toToken === 'STT' ? 'WSTT' : toToken);

    if (!tokenInAddress || !tokenOutAddress) {
      throw new Error('Token not supported');
    }

    const amountIn = ethers.parseUnits(amount.toString(), 18);

    // Check balance using Somnia RPC (not MetaMask's network)
    const somniaProvider = this.getProvider();
    
    if (fromToken === 'STT') {
      const balance = await somniaProvider.getBalance(userAddress);
      if (balance < amountIn) {
        throw new Error('Insufficient STT balance');
      }
    } else {
      const tokenContract = new ethers.Contract(tokenInAddress, ERC20_ABI, somniaProvider);
      const balance = await tokenContract.balanceOf(userAddress);
      if (balance < amountIn) {
        throw new Error(`Insufficient ${fromToken} balance`);
      }
    }

    // Get quote for minimum output calculation
    const quote = await this.getSwapQuote(fromToken, toToken, amount);
    const minAmountOut = ethers.parseUnits(
      (parseFloat(quote.outputAmount) * (1 - SWAP_CONFIG.settings.slippageTolerance)).toFixed(18),
      18
    );

    const deadline = Math.floor(Date.now() / 1000) + SWAP_CONFIG.settings.deadline;
    const path = [tokenInAddress, tokenOutAddress];

    const routerAddress = ethers.getAddress(SWAP_CONFIG.router);
    const routerContract = new ethers.Contract(
      routerAddress,
      UNISWAP_ROUTER_ABI,
      signer
    );

    let swapTx;

    try {
      if (fromToken === 'STT') {
        // Native STT → Token
        swapTx = await routerContract.swapExactETHForTokens(
          minAmountOut,
          path,
          userAddress,
          deadline,
          { value: amountIn }
        );
      } else if (toToken === 'STT') {
        // Token → Native STT
        // First, check and approve if needed
        const tokenContract = new ethers.Contract(tokenInAddress, ERC20_ABI, signer);
        const currentAllowance = await tokenContract.allowance(userAddress, routerAddress);

        if (currentAllowance < amountIn) {
          const approveTx = await tokenContract.approve(routerAddress, amountIn);
          await approveTx.wait();
        }

        swapTx = await routerContract.swapExactTokensForETH(
          amountIn,
          minAmountOut,
          path,
          userAddress,
          deadline
        );
      } else {
        // Token → Token
        // First, check and approve if needed
        const tokenContract = new ethers.Contract(tokenInAddress, ERC20_ABI, signer);
        const currentAllowance = await tokenContract.allowance(userAddress, routerAddress);

        if (currentAllowance < amountIn) {
          const approveTx = await tokenContract.approve(routerAddress, amountIn);
          await approveTx.wait();
        }

        swapTx = await routerContract.swapExactTokensForTokens(
          amountIn,
          minAmountOut,
          path,
          userAddress,
          deadline
        );
      }

      // Wait for confirmation
      const receipt = await swapTx.wait();

      if (receipt.status !== 1) {
        throw new Error('Transaction failed');
      }

      // Testnet: no SOMI pair, use 0 for somiAmount (min XP tier)
      const somiAmount = 0;
      const xpReward = getSwapXpForSomiAmount(somiAmount);
      ProfileService.claimReward(swapTx.hash, 'swap', {
        fromToken,
        toToken,
        amount: amount.toString(),
        outputAmount: quote.outputAmount,
        somiAmount
      });

      // Dispatch success event
      window.dispatchEvent(new CustomEvent('swapCompleted', {
        detail: {
          fromToken,
          toToken,
          amount,
          outputAmount: quote.outputAmount,
          txHash: swapTx.hash,
          xpReward
        }
      }));

      return {
        success: true,
        message: `Successfully swapped ${amount} ${fromToken} to ${quote.outputAmount} ${toToken}!`,
        txHash: swapTx.hash,
        outputAmount: quote.outputAmount,
        xpReward
      };

    } catch (error) {
      console.error('Swap error:', error);

      // Parse error message for user-friendly display
      let message = error.message;
      if (message.includes('insufficient funds')) {
        message = 'Insufficient funds for gas';
      } else if (message.includes('user rejected')) {
        message = 'Transaction rejected by user';
      } else if (message.includes('INSUFFICIENT_OUTPUT_AMOUNT')) {
        message = 'Price changed too much. Try increasing slippage.';
      } else if (message.includes('EXPIRED')) {
        message = 'Transaction expired. Please try again.';
      }

      throw new Error(message);
    }
  }

  /**
   * Get supported tokens list (filtered by network)
   * 
   * @returns {Promise<Array<Object>>} Array of supported token objects with metadata
   * @returns {string} returns[].symbol - Token symbol
   * @returns {string} returns[].name - Token name
   * @returns {string} returns[].network - Network type ('mainnet' or 'testnet')
   * @description Returns a list of all supported tokens for swapping, including both
   * mainnet (SOMI, WSOMI) and testnet (STT, USDT) tokens.
   * 
   * @example
   * ```javascript
   * const tokens = await SwapService.getSupportedTokens();
   * tokens.forEach(token => {
   *   console.log(`${token.symbol} (${token.network})`);
   * });
   * ```
   */
  async getSupportedTokens() {
    // Return all tokens (mainnet and testnet) - user will select in popup
    const tokens = SWAP_CONFIG.supportedTokens;
    
    return tokens.map(symbol => ({
      symbol,
      ...SWAP_CONFIG.tokenInfo[symbol]
    }));
  }
  
  /**
   * Get token balance based on network
   * 
   * @param {string} tokenSymbol - Token symbol (STT, USDT, SOMI, WSOMI)
   * @param {string} userAddress - User wallet address
   * @returns {Promise<string>} Token balance as formatted string, '0' if error or not found
   * @description Gets the balance of a specific token, automatically using the correct
   * network provider (mainnet for SOMI/WSOMI, testnet for STT/USDT).
   * 
   * @example
   * ```javascript
   * const balance = await SwapService.getTokenBalance('SOMI', address);
   * console.log(`SOMI balance: ${balance}`);
   * ```
   */
  async getTokenBalance(tokenSymbol, userAddress) {
    if (!userAddress) return '0';
    
    try {
      const tokenInfo = SWAP_CONFIG.tokenInfo[tokenSymbol];
      if (!tokenInfo) return '0';
      
      // Use appropriate provider based on network
      let provider;
      if (tokenInfo.network === 'mainnet') {
        provider = new ethers.JsonRpcProvider('https://api.infra.mainnet.somnia.network');
      } else {
        provider = this.getProvider(); // Testnet RPC
      }
      
      // Native tokens
      if (tokenSymbol === 'STT' || tokenSymbol === 'SOMI') {
        const balance = await provider.getBalance(userAddress);
        return ethers.formatUnits(balance, 18);
      } else {
        // ERC20 tokens
        const tokenAddress = this.getTokenAddress(tokenSymbol);
        if (!tokenAddress || tokenAddress === '0x0000000000000000000000000000000000000000') {
          return '0';
        }
        
        const tokenContract = new ethers.Contract(tokenAddress, ERC20_ABI, provider);
        const balance = await tokenContract.balanceOf(userAddress);
        return ethers.formatUnits(balance, tokenInfo.decimals || 18);
      }
    } catch (error) {
      console.error(`Error getting balance for ${tokenSymbol}:`, error);
      return '0';
    }
  }

  /**
   * Get swap settings
   */
  getSettings() {
    return SWAP_CONFIG.settings;
  }

  /**
   * Check if current network is mainnet (chainId 5031)
   */
  /**
   * Check if current network is Somnia Mainnet
   * 
   * @returns {Promise<boolean>} True if connected to mainnet, false if testnet
   * @description Determines whether the user's wallet is connected to Somnia Mainnet
   * or Testnet by checking the chain ID.
   * 
   * @example
   * ```javascript
   * const isMainnet = await SwapService.isMainnet();
   * if (isMainnet) {
   *   // Use mainnet tokens (SOMI, WSOMI)
   * }
   * ```
   */
  async isMainnet() {
    if (!window.ethereum) return false;
    try {
      const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
      const currentChainId = parseInt(chainIdHex, 16);
      return currentChainId === 5031; // Somnia Mainnet
    } catch (error) {
      return false;
    }
  }

  /**
   * Wrap native SOMI to WSOMI (Mainnet only)
   * 
   * @param {string|number} amount - Amount of SOMI to wrap
   * @returns {Promise<Object>} Wrap result object
   * @returns {boolean} returns.success - Whether wrap was successful
   * @returns {string} returns.message - Success message
   * @returns {string} returns.txHash - Transaction hash
   * @returns {string} returns.outputAmount - Amount of WSOMI received (1:1 ratio)
   * @throws {Error} If wallet not connected, insufficient balance, or transaction fails
   * 
   * @description Wraps native SOMI tokens to WSOMI (Wrapped SOMI) on Somnia Mainnet.
   * Uses WETH9 contract's deposit() function. Automatically switches network if needed.
   * Adds XP reward and updates stats on successful wrap.
   * 
   * @example
   * ```javascript
   * try {
   *   const result = await SwapService.wrapSOMI('10');
   *   console.log('Wrapped:', result.txHash);
   * } catch (error) {
   *   console.error('Wrap failed:', error.message);
   * }
   * ```
   */
  async wrapSOMI(amount) {
    const userAddress = await this.getWalletAddress();
    if (!userAddress) {
      throw new Error('Please connect your wallet first');
    }

    // Ensure MetaMask is on Somnia Mainnet (will switch automatically if needed)
    const targetChainId = 5031;
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }

    const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
    const currentChainId = parseInt(chainIdHex, 16);

    if (currentChainId !== targetChainId) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x' + targetChainId.toString(16) }]
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: '0x' + targetChainId.toString(16),
              chainName: 'Somnia Mainnet',
              rpcUrls: ['https://api.infra.mainnet.somnia.network'],
              nativeCurrency: {
                name: 'Somnia Token',
                symbol: 'SOMI',
                decimals: 18
              },
              blockExplorerUrls: ['https://explorer.somnia.network']
            }]
          });
        } else {
          throw new Error('Please switch to Somnia Mainnet in your wallet');
        }
      }
    }

    const signer = await this.getSigner();
    const weth9Address = ethers.getAddress(SWAP_CONFIG.weth9Contract);
    const weth9Contract = new ethers.Contract(weth9Address, WETH9_ABI, signer);

    const amountIn = ethers.parseUnits(amount.toString(), 18);

    // Check native SOMI balance
    const provider = new ethers.JsonRpcProvider('https://api.infra.mainnet.somnia.network');
    const balance = await provider.getBalance(userAddress);
    if (balance < amountIn) {
      throw new Error('Insufficient SOMI balance');
    }

    try {
      // Call deposit() function with native SOMI as value
      const wrapTx = await weth9Contract.deposit({
        value: amountIn
      });

      // Wait for confirmation
      const receipt = await wrapTx.wait();

      if (receipt.status !== 1) {
        throw new Error('Transaction failed');
      }

      // Claim reward via backend (verifies tx on-chain, grants XP + stat)
      const somiAmount = parseFloat(amount);
      const xpReward = getSwapXpForSomiAmount(somiAmount);
      ProfileService.claimReward(wrapTx.hash, 'wrap', {
        amount: amount.toString(),
        fromToken: 'SOMI',
        toToken: 'WSOMI',
        somiAmount
      });

      // Dispatch success event
      window.dispatchEvent(new CustomEvent('swapCompleted', {
        detail: {
          fromToken: 'SOMI',
          toToken: 'WSOMI',
          amount,
          outputAmount: amount, // 1:1 wrapping
          txHash: wrapTx.hash,
          xpReward
        }
      }));

      return {
        success: true,
        message: `Successfully wrapped ${amount} SOMI to ${amount} WSOMI!`,
        txHash: wrapTx.hash,
        outputAmount: amount,
        xpReward
      };

    } catch (error) {
      console.error('Wrap error:', error);

      let message = error.message;
      if (message.includes('insufficient funds')) {
        message = 'Insufficient funds for gas';
      } else if (message.includes('user rejected')) {
        message = 'Transaction rejected by user';
      }

      throw new Error(message);
    }
  }

  /**
   * Unwrap WSOMI to native SOMI (Mainnet only)
   * 
   * @param {string|number} amount - Amount of WSOMI to unwrap
   * @returns {Promise<Object>} Unwrap result object
   * @returns {boolean} returns.success - Whether unwrap was successful
   * @returns {string} returns.message - Success message
   * @returns {string} returns.txHash - Transaction hash
   * @returns {string} returns.outputAmount - Amount of SOMI received (1:1 ratio)
   * @throws {Error} If wallet not connected, insufficient balance, or transaction fails
   * 
   * @description Unwraps WSOMI (Wrapped SOMI) tokens back to native SOMI on Somnia Mainnet.
   * Uses WETH9 contract's withdraw() function. Automatically switches network if needed.
   * Adds XP reward and updates stats on successful unwrap.
   * 
   * @example
   * ```javascript
   * try {
   *   const result = await SwapService.unwrapWSOMI('10');
   *   console.log('Unwrapped:', result.txHash);
   * } catch (error) {
   *   console.error('Unwrap failed:', error.message);
   * }
   * ```
   */
  async unwrapWSOMI(amount) {
    const userAddress = await this.getWalletAddress();
    if (!userAddress) {
      throw new Error('Please connect your wallet first');
    }

    // Ensure MetaMask is on Somnia Mainnet (will switch automatically if needed)
    const targetChainId = 5031;
    if (!window.ethereum) {
      throw new Error('No wallet detected');
    }

    const chainIdHex = await window.ethereum.request({ method: 'eth_chainId' });
    const currentChainId = parseInt(chainIdHex, 16);

    if (currentChainId !== targetChainId) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: '0x' + targetChainId.toString(16) }]
        });
      } catch (switchError) {
        if (switchError.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: '0x' + targetChainId.toString(16),
              chainName: 'Somnia Mainnet',
              rpcUrls: ['https://api.infra.mainnet.somnia.network'],
              nativeCurrency: {
                name: 'Somnia Token',
                symbol: 'SOMI',
                decimals: 18
              },
              blockExplorerUrls: ['https://explorer.somnia.network']
            }]
          });
        } else {
          throw new Error('Please switch to Somnia Mainnet in your wallet');
        }
      }
    }

    const signer = await this.getSigner();
    const weth9Address = ethers.getAddress(SWAP_CONFIG.weth9Contract);
    const weth9Contract = new ethers.Contract(weth9Address, WETH9_ABI, signer);

    const amountIn = ethers.parseUnits(amount.toString(), 18);

    // Check WSOMI balance
    const provider = new ethers.JsonRpcProvider('https://api.infra.mainnet.somnia.network');
    const balance = await weth9Contract.balanceOf(userAddress);
    if (balance < amountIn) {
      throw new Error('Insufficient WSOMI balance');
    }

    try {
      // Call withdraw() function
      const unwrapTx = await weth9Contract.withdraw(amountIn);

      // Wait for confirmation
      const receipt = await unwrapTx.wait();

      if (receipt.status !== 1) {
        throw new Error('Transaction failed');
      }

      // Claim reward via backend (verifies tx on-chain, grants XP + stat)
      const somiAmount = parseFloat(amount);
      const xpReward = getSwapXpForSomiAmount(somiAmount);
      ProfileService.claimReward(unwrapTx.hash, 'unwrap', {
        amount: amount.toString(),
        fromToken: 'WSOMI',
        toToken: 'SOMI',
        somiAmount
      });

      // Dispatch success event
      window.dispatchEvent(new CustomEvent('swapCompleted', {
        detail: {
          fromToken: 'WSOMI',
          toToken: 'SOMI',
          amount,
          outputAmount: amount, // 1:1 unwrapping
          txHash: unwrapTx.hash,
          xpReward
        }
      }));

      return {
        success: true,
        message: `Successfully unwrapped ${amount} WSOMI to ${amount} SOMI!`,
        txHash: unwrapTx.hash,
        outputAmount: amount,
        xpReward
      };

    } catch (error) {
      console.error('Unwrap error:', error);

      let message = error.message;
      if (message.includes('insufficient funds')) {
        message = 'Insufficient funds for gas';
      } else if (message.includes('user rejected')) {
        message = 'Transaction rejected by user';
      }

      throw new Error(message);
    }
  }
}

// Singleton instance
export const SwapService = new SwapServiceClass();
export default SwapService;

