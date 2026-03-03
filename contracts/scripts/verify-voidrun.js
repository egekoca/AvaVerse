/**
 * Verify VoidRun implementation contract on Somnia Explorer.
 * Reads proxy/implementation addresses from contracts/voidrun-deployment.json.
 * Run: npx hardhat run scripts/verify-voidrun.js --network somnia-mainnet
 */
const path = require('path');
const fs = require('fs');

const hre = require('hardhat');

const deploymentPath = path.join(__dirname, '../voidrun-deployment.json');

async function main() {
  if (!fs.existsSync(deploymentPath)) {
    throw new Error('voidrun-deployment.json not found. Deploy first with deploy-voidrun.js');
  }

  const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
  const implAddress = deployment.implementationAddress;
  const proxyAddress = deployment.proxyAddress;

  console.log('Proxy address (user-facing):', proxyAddress);
  console.log('Implementation address (to verify):', implAddress);
  console.log('');

  // Verify implementation contract. Upgradeable implementation has no constructor args.
  console.log('Verifying VoidRun implementation on Somnia Explorer...');
  try {
    await hre.run('verify:verify', {
      address: implAddress,
      contract: 'contracts/VoidRun.sol:VoidRun',
      constructorArguments: [],
    });
    console.log('Successfully verified VoidRun implementation at', implAddress);
  } catch (err) {
    if (err.message && err.message.includes('Already Verified')) {
      console.log('Contract is already verified at', implAddress);
    } else {
      throw err;
    }
  }
}

main().then(() => process.exit(0)).catch((e) => {
  console.error(e);
  process.exit(1);
});
