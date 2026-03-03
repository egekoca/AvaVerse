/**
 * Verify SomiverseSwapRouter on Somnia Explorer.
 * Reads contracts/somiverse-swap-router-deployment.json (from deploy script).
 *
 * For manual deployment, set in backend/.env:
 *   SOMIVERSE_SWAP_ROUTER_ADDRESS
 *   SOMIVERSE_SWAP_ROUTER_ROUTER   (QuickSwap router)
 *   SOMIVERSE_SWAP_ROUTER_WSOMI    (WSOMI token)
 *   SOMIVERSE_SWAP_ROUTER_TREASURY
 *
 * Run: npx hardhat run scripts/verify-somiverse-swap-router.js --network somnia-mainnet
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const hre = require('hardhat');

const deploymentPath = path.join(__dirname, '../somiverse-swap-router-deployment.json');

async function main() {
  let contractAddress, router, wsomi, treasury;

  if (fs.existsSync(deploymentPath)) {
    const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
    contractAddress = deployment.contractAddress;
    const args = deployment.constructorArgs || {};
    router = args.router;
    wsomi = args.wsomi;
    treasury = args.treasury;
    console.log('Using deployment file:', deploymentPath);
  } else {
    contractAddress = process.env.SOMIVERSE_SWAP_ROUTER_ADDRESS;
    router = process.env.SOMIVERSE_SWAP_ROUTER_ROUTER;
    wsomi = process.env.SOMIVERSE_SWAP_ROUTER_WSOMI;
    treasury = process.env.SOMIVERSE_SWAP_ROUTER_TREASURY;
    if (!contractAddress || !router || !wsomi || !treasury) {
      throw new Error(
        'No somiverse-swap-router-deployment.json and missing env. Set SOMIVERSE_SWAP_ROUTER_ADDRESS, SOMIVERSE_SWAP_ROUTER_ROUTER, SOMIVERSE_SWAP_ROUTER_WSOMI, SOMIVERSE_SWAP_ROUTER_TREASURY in backend/.env'
      );
    }
    console.log('Using env for manual deployment.');
  }

  if (!hre.ethers.isAddress(contractAddress)) throw new Error(`Invalid contract address: ${contractAddress}`);
  if (!hre.ethers.isAddress(router)) throw new Error(`Invalid router: ${router}`);
  if (!hre.ethers.isAddress(wsomi)) throw new Error(`Invalid wsomi: ${wsomi}`);
  if (!hre.ethers.isAddress(treasury)) throw new Error(`Invalid treasury: ${treasury}`);

  const constructorArguments = [router, wsomi, treasury];
  console.log('Contract:', contractAddress);
  console.log('Constructor args – router:', router, 'wsomi:', wsomi, 'treasury:', treasury);
  console.log('');

  console.log('Verifying SomiverseSwapRouter on Somnia Explorer...');
  try {
    await hre.run('verify:verify', {
      address: contractAddress,
      contract: 'contracts/SomiverseSwapRouter.sol:SomiverseSwapRouter',
      constructorArguments,
    });
    console.log('Successfully verified SomiverseSwapRouter at', contractAddress);
  } catch (err) {
    if (err.message && err.message.includes('Already Verified')) {
      console.log('Contract is already verified at', contractAddress);
    } else {
      throw err;
    }
  }
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
