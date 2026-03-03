/**
 * Deploy SomiverseSwapRouter to Somnia Mainnet.
 * Requires backend/.env: VOIDRUN_ADMIN_PRIVATE_KEY
 *
 * Usage:  npx hardhat run scripts/deploy-somiverse-swap-router.js --network somnia-mainnet
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const hre = require('hardhat');

// Constructor arguments
const QUICKSWAP_SWAP_ROUTER = '0x1582f6f3D26658F7208A799Be46e34b1f366CE44';
const WSOMI_ADDRESS          = '0x046EDe9564A72571df6F5e44d0405360c0f4dCab';
const TREASURY_ADDRESS       = '0xd7557aAEA058af3B1356e996E39F1Ca4b1f2A0AA';

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log('Deployer:', deployer.address);
  console.log('Balance (SOMI):', hre.ethers.formatEther(balance));

  console.log('\nDeploying SomiverseSwapRouter...');
  console.log('  _router:  ', QUICKSWAP_SWAP_ROUTER);
  console.log('  _wsomi:   ', WSOMI_ADDRESS);
  console.log('  _treasury:', TREASURY_ADDRESS);

  const Factory = await hre.ethers.getContractFactory('SomiverseSwapRouter');
  const contract = await Factory.deploy(QUICKSWAP_SWAP_ROUTER, WSOMI_ADDRESS, TREASURY_ADDRESS);
  await contract.waitForDeployment();

  const contractAddress = await contract.getAddress();

  console.log('\n--- Deployed ---');
  console.log('SomiverseSwapRouter:', contractAddress);

  const artifact = {
    network: 'Somnia Mainnet',
    chainId: 5031,
    contractAddress,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    constructorArgs: {
      router: QUICKSWAP_SWAP_ROUTER,
      wsomi: WSOMI_ADDRESS,
      treasury: TREASURY_ADDRESS,
    },
    feeBps: 250,
  };
  const outPath = path.join(__dirname, '../somiverse-swap-router-deployment.json');
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf8');
  console.log('Saved:', outPath);
  console.log('\nUpdate frontend config: somiverseSwapRouter: \'' + contractAddress + '\'');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
