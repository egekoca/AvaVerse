const { ethers } = require('hardhat');
const ERC20 = ['function balanceOf(address) view returns (uint256)'];
const tokens = {
  USDC:  ['0x28BEc7E30E6faee657a03e19Bf1128AaD7632A00', 6],
  USDT:  ['0x67B302E35Aef5EEE8c32D934F5856869EF428330', 6],
  WETH:  ['0x936Ab8C674bcb567CD5dEB85D8A216494704E9D8', 18],
  WSOMI: ['0x046EDe9564A72571df6F5e44d0405360c0f4dCab', 18],
};
async function main() {
  const [signer] = await ethers.getSigners();
  const native = await ethers.provider.getBalance(signer.address);
  console.log('Wallet:', signer.address);
  console.log('SOMI:', ethers.formatEther(native));
  for (const [sym, [addr, dec]] of Object.entries(tokens)) {
    const bal = await new ethers.Contract(addr, ERC20, signer).balanceOf(signer.address);
    console.log(sym + ':', ethers.formatUnits(bal, dec));
  }
}
main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1); });
