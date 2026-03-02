/**
 * Deploy VoidRun (upgradeable proxy) to Somnia Mainnet.
 * Requires backend/.env: VOIDRUN_MESSAGE_PREFIX, VOIDRUN_TREASURY_ADMIN_ADDRESS, VOIDRUN_ADMIN_PRIVATE_KEY
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const hre = require('hardhat');
const { upgrades } = require('hardhat');

function getEnv(name, required = true) {
  const v = process.env[name];
  if (required && (v === undefined || v === '')) throw new Error(`Missing env: ${name} (set in backend/.env)`);
  return v || '';
}

async function main() {
  const messagePrefix = getEnv('VOIDRUN_MESSAGE_PREFIX');
  const treasuryAdmin = getEnv('VOIDRUN_TREASURY_ADMIN_ADDRESS');
  if (!hre.ethers.isAddress(treasuryAdmin)) throw new Error(`Invalid VOIDRUN_TREASURY_ADMIN_ADDRESS: ${treasuryAdmin}`);

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log('Deployer:', deployer.address);
  console.log('Balance (SOMI):', hre.ethers.formatEther(balance));
  console.log('Message prefix:', messagePrefix);
  console.log('Treasury admin:', treasuryAdmin);

  const VoidRun = await hre.ethers.getContractFactory('VoidRun');
  const proxy = await upgrades.deployProxy(VoidRun, [messagePrefix, treasuryAdmin], { kind: 'transparent', initializer: 'initialize' });
  await proxy.waitForDeployment();

  const proxyAddress = await proxy.getAddress();
  const implAddress = await upgrades.erc1967.getImplementationAddress(proxyAddress);

  console.log('\n--- Deployed ---');
  console.log('Proxy (use as VOIDRUN_CONTRACT_ADDRESS):', proxyAddress);
  console.log('Implementation:', implAddress);

  const artifact = {
    network: 'Somnia Mainnet',
    chainId: 5031,
    proxyAddress,
    implementationAddress: implAddress,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
    messagePrefix,
    initialTreasuryAdmin: treasuryAdmin,
  };
  const outPath = path.join(__dirname, '../voidrun-deployment.json');
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf8');
  console.log('Saved:', outPath);
  console.log('\nSet backend .env: VOIDRUN_CONTRACT_ADDRESS=' + proxyAddress);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
