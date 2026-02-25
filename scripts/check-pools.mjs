import { ethers } from 'ethers';

const provider = new ethers.JsonRpcProvider('https://api.infra.mainnet.somnia.network');

const QUOTER = '0xcB68373404a835268D3ED76255C8148578A82b77';
const DEPLOYER = '0x0000000000000000000000000000000000000000'; // zero address works!
const WSOMI = '0x046EDe9564A72571df6F5e44d0405360c0f4dCab';
const USDC  = '0x28BEc7E30E6faee657a03e19Bf1128AaD7632A00';
const USDT  = '0x67B302E35Aef5EEE8c32D934F5856869EF428330';
const WETH  = '0x936Ab8C674bcb567CD5dEB85D8A216494704E9D8';

const QUOTER_ABI = ['function quoteExactInputSingle(tuple(address tokenIn, address tokenOut, address deployer, uint256 amountIn, uint160 limitSqrtPrice) params) returns (uint256 amountOut, uint256 amountIn, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate, uint16 fee)'];
const quoter = new ethers.Contract(QUOTER, QUOTER_ABI, provider);

const pairs = [
  ['WSOMI→USDC', WSOMI, USDC, 18, 6],
  ['WSOMI→USDT', WSOMI, USDT, 18, 6],
  ['WSOMI→WETH', WSOMI, WETH, 18, 18],
  ['USDC→USDT',  USDC,  USDT, 6,  6],
  ['USDC→WETH',  USDC,  WETH, 6,  18],
  ['USDT→WETH',  USDT,  WETH, 6,  18],
];

console.log('=== Quoting all pairs with deployer = zero address ===\n');

for (const [name, tokenIn, tokenOut, decIn, decOut] of pairs) {
  try {
    const result = await quoter.quoteExactInputSingle.staticCall({
      tokenIn, tokenOut, deployer: DEPLOYER,
      amountIn: ethers.parseUnits('1', decIn),
      limitSqrtPrice: 0n
    });
    console.log(`${name}: 1 ${name.split('→')[0]} = ${ethers.formatUnits(result[0], decOut)} ${name.split('→')[1]}`);
  } catch(e) {
    console.log(`${name}: FAILED - ${e.message.slice(0, 80)}`);
  }
}

console.log('\nAll done!');
