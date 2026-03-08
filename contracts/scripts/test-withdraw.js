/**
 * Withdraw stuck ERC-20 tokens from SomiverseSwapRouter.
 *
 * Usage:
 *   TOKEN=0x28BEc7E30E6faee657a03e19Bf1128AaD7632A00 npx hardhat run scripts/test-withdraw.js --network somnia-mainnet
 *
 * TOKEN env variable = ERC-20 contract address to withdraw.
 * If TOKEN is not set, withdraws stuck native SOMI instead.
 */
const { ethers } = require('hardhat');

const CONTRACT = '0xD6a461F2042CEC8FdEAB30cDF3F8a108E4e7C40B';
const TOKEN    = process.env.TOKEN; // optional: ERC-20 address

const ERC20_ABI = [
  'function balanceOf(address) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
];

async function main() {
  const [signer] = await ethers.getSigners();
  console.log('Signer:', signer.address);

  const contract = await ethers.getContractAt('SomiverseSwapRouter', CONTRACT);

  if (!TOKEN) {
    // ── Native SOMI withdraw ──
    const bal = await ethers.provider.getBalance(CONTRACT);
    console.log('Contract native balance:', ethers.formatEther(bal), 'SOMI');
    if (bal === 0n) { console.log('Nothing to withdraw.'); return; }

    const tx = await contract.withdrawStuckNative();
    await tx.wait();
    console.log('Withdrawn native SOMI. TX:', tx.hash);
  } else {
    // ── ERC-20 withdraw ──
    const token = new ethers.Contract(TOKEN, ERC20_ABI, signer);
    const [symbol, decimals, bal] = await Promise.all([
      token.symbol(),
      token.decimals(),
      token.balanceOf(CONTRACT),
    ]);
    console.log(`Contract ${symbol} balance: ${ethers.formatUnits(bal, decimals)}`);
    if (bal === 0n) { console.log('Nothing to withdraw.'); return; }

    const tx = await contract.withdrawStuckToken(TOKEN);
    await tx.wait();
    console.log(`Withdrawn ${symbol}. TX:`, tx.hash);

    const after = await token.balanceOf(CONTRACT);
    console.log(`Contract ${symbol} after: ${ethers.formatUnits(after, decimals)}`);
  }
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
