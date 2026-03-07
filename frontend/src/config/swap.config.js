/**
 * Swap Configuration
 * Token addresses, router address, and ABIs for Somnia Network
 * 
 * Testnet: Uniswap V2 Router (STT ↔ USDT)
 * Mainnet: QuickSwap Algebra V4 (multi-pair via SwapRouter) + WETH9 wrap/unwrap
 */

export const SWAP_CONFIG = {
  // ──────────────────────────────────────────
  // Testnet - Uniswap V2 Router (legacy)
  // ──────────────────────────────────────────
  router: '0x8779b407ab9B91901df322B7d4226a3a059ABe76',
  
  // ──────────────────────────────────────────
  // Mainnet - QuickSwap Algebra V4 Contracts
  // ──────────────────────────────────────────
  quickswap: {
    swapRouter: '0x1582f6f3D26658F7208A799Be46e34b1f366CE44',
    quoterV2: '0xcB68373404a835268D3ED76255C8148578A82b77',
    factory: '0x0ccff3D02A3a200263eC4e0Fdb5E60a56721B8Ae',
    poolDeployer: '0x0000000000000000000000000000000000000000', // Algebra V4 uses zero address for deployer in quote/swap params
  },

  // FeeSwapRouter - proxy contract that collects 2.5% fee + swaps in a single TX
  feeSwapRouter: '0x9614e7b5dEf94FA75708615aefa6cBC85C83e2D4',
  
  // Token addresses
  tokens: {
    // ── Mainnet tokens (QuickSwap official list) ──
    SOMI: '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee', // Native SOMI (Mainnet)
    WSOMI: '0x046EDe9564A72571df6F5e44d0405360c0f4dCab', // Wrapped SOMI (Mainnet) - WETH9 contract
    USDC: '0x28BEc7E30E6faee657a03e19Bf1128AaD7632A00', // USD Coin on Somnia Mainnet (6 decimals)
    USDT: '0x67B302E35Aef5EEE8c32D934F5856869EF428330', // Tether USD on Somnia Mainnet (6 decimals)
    WETH: '0x936Ab8C674bcb567CD5dEB85D8A216494704E9D8'  // Wrapped Ether on Somnia Mainnet (18 decimals)
  },
  
  // WETH9 contract for wrapping native SOMI to WSOMI (Mainnet)
  weth9Contract: '0x046EDe9564A72571df6F5e44d0405360c0f4dCab',
  
  // Token display info
  tokenInfo: {
    SOMI: { 
      symbol: 'SOMI', 
      name: 'Somnia Token', 
      icon: '◈', 
      decimals: 18,
      network: 'mainnet',
      logo: '/somniablack.png',
      chainLogo: '/somniablack.png'
    },
    WSOMI: { 
      symbol: 'WSOMI', 
      name: 'Wrapped Somnia Token', 
      icon: '◈', 
      decimals: 18,
      network: 'mainnet',
      logo: '/somniablack.png',
      chainLogo: '/somniablack.png'
    },
    USDC: {
      symbol: 'USDC',
      name: 'USD Coin',
      icon: '$',
      decimals: 6,
      network: 'mainnet',
      logo: 'https://raw.githubusercontent.com/QuickSwap/quickswap-default-token-list/main/assets/USDC.png',
      chainLogo: '/somniablack.png'
    },
    USDT: {
      symbol: 'USDT',
      name: 'Tether USD',
      icon: '₮',
      decimals: 6,
      network: 'mainnet',
      logo: 'https://raw.githubusercontent.com/QuickSwap/quickswap-default-token-list/main/assets/USDT.webp',
      chainLogo: '/somniablack.png'
    },
    WETH: {
      symbol: 'WETH',
      name: 'Wrapped Ether',
      icon: 'Ξ',
      decimals: 18,
      network: 'mainnet',
      logo: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/ethereum/assets/0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2/logo.png',
      chainLogo: '/somniablack.png'
    }
  },
  
  // Supported swap tokens (for UI dropdown)
  // Mainnet: SOMI, WSOMI, USDC, USDT, WETH (QuickSwap Algebra V4)
  supportedTokens: ['SOMI', 'WSOMI', 'USDC', 'USDT', 'WETH'],
  
  // Swap settings
  settings: {
    slippageTolerance: 0.01, // 1.00% default slippage tolerance
    deadline: 600, // 10 minutes
    fee: 0.003, // 0.3% AMM swap fee (display only)
    platformFee: 0.025, // 2.5% platform fee deducted from input before swap
    feeRecipient: '0xd7557aAEA058af3B1356e996E39F1Ca4b1f2A0AA', // Treasury wallet for platform fees
    xpReward: 50 // XP reward for successful swap
  },

  // Preferred intermediate routes for QuickSwap (used for quote + execution path search)
  routing: {
    // Legacy config — no longer used. Routes are now discovered automatically
    // by trying all token combinations from SWAP_CONFIG.tokens.
    preferredIntermediates: []
  },
  
  // Fallback rates (when router query fails)
  fallbackRates: {
    'SOMI-WSOMI': 1.0,   // 1 SOMI = 1 WSOMI (1:1 wrapping)
    'WSOMI-SOMI': 1.0    // 1 WSOMI = 1 SOMI (1:1 unwrapping)
  }
};

/**
 * Get XP reward for swap/wrap/unwrap based on SOMI-equivalent amount.
 * Tiers: 0-2 SOMI → 10, 2.01-4 → 20, 4.01-6 → 30, 6.01-8 → 40, 8.01-10 → 50, 10+ → 75.
 * @param {number} somiAmount - Transaction size in SOMI terms
 * @returns {number}
 */
export function getSwapXpForSomiAmount(somiAmount) {
  const n = Number(somiAmount);
  if (!Number.isFinite(n) || n <= 0) return 10;
  if (n <= 2) return 10;
  if (n <= 4) return 20;
  if (n <= 6) return 30;
  if (n <= 8) return 40;
  if (n <= 10) return 50;
  return 75;
}

/** XP tiers for swap building info box (SOMI range → XP) */
export const SWAP_XP_TIERS = [
  { min: 0, max: 2, xp: 10 },
  { min: 2.01, max: 4, xp: 20 },
  { min: 4.01, max: 6, xp: 30 },
  { min: 6.01, max: 8, xp: 40 },
  { min: 8.01, max: 10, xp: 50 },
  { min: 10.01, max: null, xp: 75 },
];

// ERC20 ABI (minimal for swap operations)
export const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)'
];

// ──────────────────────────────────────────
// Testnet ABIs (Uniswap V2 - legacy)
// ──────────────────────────────────────────

// Uniswap V2 Factory ABI (minimal)
export const UNISWAP_FACTORY_ABI = [
  'function getPair(address tokenA, address tokenB) view returns (address pair)',
  'function allPairs(uint256) view returns (address pair)',
  'function allPairsLength() view returns (uint256)'
];

// Uniswap V2 Pair ABI (minimal)
export const UNISWAP_PAIR_ABI = [
  'function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
  'function token0() view returns (address)',
  'function token1() view returns (address)',
  'function totalSupply() view returns (uint256)'
];

// Uniswap V2 Router ABI (minimal for swap operations)
export const UNISWAP_ROUTER_ABI = [
  // Read functions
  'function factory() view returns (address)',
  'function getAmountsOut(uint amountIn, address[] memory path) view returns (uint[] memory amounts)',
  'function getAmountsIn(uint amountOut, address[] memory path) view returns (uint[] memory amounts)',
  'function WETH() view returns (address)',
  
  // Swap functions
  'function swapExactETHForTokens(uint amountOutMin, address[] calldata path, address to, uint deadline) payable returns (uint[] memory amounts)',
  'function swapExactTokensForETH(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) returns (uint[] memory amounts)',
  'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) returns (uint[] memory amounts)',
  'function swapETHForExactTokens(uint amountOut, address[] calldata path, address to, uint deadline) payable returns (uint[] memory amounts)',
  'function swapTokensForExactETH(uint amountOut, uint amountIn, address[] calldata path, address to, uint deadline) returns (uint[] memory amounts)',
  'function swapTokensForExactTokens(uint amountOut, uint amountInMax, address[] calldata path, address to, uint deadline) returns (uint[] memory amounts)'
];

// ──────────────────────────────────────────
// Mainnet ABIs (QuickSwap Algebra V4)
// ──────────────────────────────────────────

// Algebra V4 SwapRouter ABI
// Uses exactInputSingle for single-hop swaps (tokenA → tokenB)
// Uses exactInput for multi-hop swaps (tokenA → tokenB → tokenC)
export const ALGEBRA_SWAP_ROUTER_ABI = [
  // exactInputSingle - swap exact amount in for as much as possible out (single pool)
  'function exactInputSingle(tuple(address tokenIn, address tokenOut, address deployer, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 limitSqrtPrice) params) payable returns (uint256 amountOut)',
  // exactInput - multi-hop swap with encoded path
  'function exactInput(tuple(bytes path, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum) params) payable returns (uint256 amountOut)',
  // exactOutputSingle - swap as little as possible for exact output (single pool)
  'function exactOutputSingle(tuple(address tokenIn, address tokenOut, address deployer, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum, uint160 limitSqrtPrice) params) payable returns (uint256 amountIn)',
  // exactOutput - multi-hop exact output swap with encoded path
  'function exactOutput(tuple(bytes path, address recipient, uint256 deadline, uint256 amountOut, uint256 amountInMaximum) params) payable returns (uint256 amountIn)',
  // exactInputSingle supporting fee-on-transfer tokens
  'function exactInputSingleSupportingFeeOnTransferTokens(tuple(address tokenIn, address tokenOut, address deployer, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 limitSqrtPrice) params) payable returns (uint256 amountOut)',
  // Refund leftover native tokens after swap
  'function refundNativeToken() payable',
  // Unwrap wrapped native token and send to recipient
  'function unwrapWNativeToken(uint256 amountMinimum, address recipient) payable',
  // Multicall for batching multiple operations
  'function multicall(bytes[] calldata data) payable returns (bytes[] memory results)'
];

// Algebra V4 QuoterV2 ABI
// Used to get swap quotes off-chain (not gas consuming, uses staticCall)
export const ALGEBRA_QUOTER_V2_ABI = [
  // quoteExactInputSingle - quote for single pool swap
  'function quoteExactInputSingle(tuple(address tokenIn, address tokenOut, address deployer, uint256 amountIn, uint160 limitSqrtPrice) params) returns (uint256 amountOut, uint256 amountIn, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate, uint16 fee)',
  // quoteExactInput - quote for multi-hop swap
  'function quoteExactInput(bytes path, uint256 amountInRequired) returns (uint256[] amountOutList, uint256[] amountInList, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate, uint16[] feeList)',
  // quoteExactOutputSingle - quote for exact output single pool
  'function quoteExactOutputSingle(tuple(address tokenIn, address tokenOut, address deployer, uint256 amount, uint160 limitSqrtPrice) params) returns (uint256 amountOut, uint256 amountIn, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate, uint16 fee)',
  // quoteExactOutput - quote for multi-hop exact output
  'function quoteExactOutput(bytes path, uint256 amountOutRequired) returns (uint256[] amountOutList, uint256[] amountInList, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate, uint16[] feeList)'
];

// Algebra V4 Factory ABI
// Used to check if a pool exists for a token pair
export const ALGEBRA_FACTORY_ABI = [
  'function poolByPair(address tokenA, address tokenB) view returns (address pool)',
  'function computePoolAddress(address deployer, address token0, address token1) view returns (address pool)'
];

// WETH9 ABI (for wrapping/unwrapping native tokens)
export const WETH9_ABI = [
  'function deposit() payable returns (uint256)',
  'function withdraw(uint256 amount) returns (uint256)',
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function transfer(address to, uint256 amount) returns (bool)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function totalSupply() view returns (uint256)'
];

export default SWAP_CONFIG;

// FeeSwapRouter ABI (proxy contract: fee + swap in a single TX)
export const FEE_SWAP_ROUTER_ABI = [
  'function swapNativeToToken(address tokenOut, address deployer, uint256 deadline, uint256 amountOutMin, uint160 limitSqrtPrice) payable returns (uint256 amountOut)',
  'function swapTokenToToken(address tokenIn, address tokenOut, address deployer, uint256 deadline, uint256 amountIn, uint256 amountOutMin, uint160 limitSqrtPrice, bool unwrapToNative) returns (uint256 amountOut)',
  'function swapNativeToTokenMultiHop(bytes path, uint256 deadline, uint256 amountOutMin) payable returns (uint256 amountOut)',
  'function swapTokenToTokenMultiHop(bytes path, address tokenIn, uint256 deadline, uint256 amountIn, uint256 amountOutMin, bool unwrapToNative) returns (uint256 amountOut)'
];

