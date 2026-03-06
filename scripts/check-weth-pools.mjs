import { ethers } from 'ethers';

const RPC = 'https://api.infra.mainnet.somnia.network';
const provider = new ethers.JsonRpcProvider(RPC);

const FACTORY = '0x0ccff3D02A3a200263eC4e0Fdb5E60a56721B8Ae';
const WETH  = '0x936Ab8C674bcb567CD5dEB85D8A216494704E9D8';
const WSOMI = '0x046EDe9564A72571df6F5e44d0405360c0f4dCab';
const USDC  = '0x28BEc7E30E6faee657a03e19Bf1128AaD7632A00';
const USDT  = '0x67B302E35Aef5EEE8c32D934F5856869EF428330';

const FACTORY_ABI = ['function poolByPair(address,address) view returns (address)'];
const POOL_ABI    = ['function liquidity() view returns (uint128)'];
const ERC20_ABI   = ['function balanceOf(address) view returns (uint256)'];

async function checkPool(nameA, addrA, decA, nameB, addrB, decB) {
  const factory = new ethers.Contract(FACTORY, FACTORY_ABI, provider);
  const poolAddr = await factory.poolByPair(addrA, addrB);
  const label = `${nameA}/${nameB}`;
  if (poolAddr === '0x0000000000000000000000000000000000000000') {
    console.log(`${label}: NO POOL`);
    return;
  }
  const liq = await new ethers.Contract(poolAddr, POOL_ABI, provider).liquidity();
  const balA = await new ethers.Contract(addrA, ERC20_ABI, provider).balanceOf(poolAddr);
  const balB = await new ethers.Contract(addrB, ERC20_ABI, provider).balanceOf(poolAddr);
  console.log(`${label} (${poolAddr})`);
  console.log(`  liquidity : ${liq.toString()}`);
  console.log(`  ${nameA} in pool: ${ethers.formatUnits(balA, decA)}`);
  console.log(`  ${nameB} in pool: ${ethers.formatUnits(balB, decB)}`);
}

await checkPool('WETH', WETH, 18, 'WSOMI', WSOMI, 18);
await checkPool('WETH', WETH, 18, 'USDC',  USDC,  6);
await checkPool('WETH', WETH, 18, 'USDT',  USDT,  6);
