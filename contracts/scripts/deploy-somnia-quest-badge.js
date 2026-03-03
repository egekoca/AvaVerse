/**
 * Deploy SomniaQuestBadge to Somnia Mainnet.
 *
 * Requires backend/.env:
 *   - SOMNIA_QUEST_BADGE_SIGNER    (address that signs mint messages)
 *   - SOMNIA_QUEST_BADGE_TOKEN_URI (initial tokenURI for badges)
 *   - VOIDRUN_ADMIN_PRIVATE_KEY or DEPLOYER_PRIVATE_KEY (deployer wallet)
 *
 * SomniaQuestBadge.sol must be under contracts/contracts/ so Hardhat compiles it.
 *
 * Run: npx hardhat run scripts/deploy-somnia-quest-badge.js --network somnia-mainnet
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const hre = require('hardhat');

function getEnv(name, required = true) {
  const v = process.env[name];
  if (required && (v === undefined || v === '')) throw new Error(`Missing env: ${name} (set in backend/.env)`);
  return v || '';
}

async function main() {
  const signer = getEnv('SOMNIA_QUEST_BADGE_SIGNER');
  const tokenURI = getEnv('SOMNIA_QUEST_BADGE_TOKEN_URI');
  if (!hre.ethers.isAddress(signer)) throw new Error(`Invalid SOMNIA_QUEST_BADGE_SIGNER: ${signer}`);

  const [deployer] = await hre.ethers.getSigners();
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log('Deployer:', deployer.address);
  console.log('Balance (SOMI):', hre.ethers.formatEther(balance));
  console.log('Signer:', signer);
  console.log('Token URI:', tokenURI);

  const SomniaQuestBadge = await hre.ethers.getContractFactory('SomniaQuestBadge');
  const badge = await SomniaQuestBadge.deploy(signer, tokenURI);
  await badge.waitForDeployment();

  const contractAddress = await badge.getAddress();
  console.log('\n--- Deployed ---');
  console.log('SomniaQuestBadge:', contractAddress);

  const artifact = {
    network: 'Somnia Mainnet',
    chainId: 5031,
    contractAddress,
    signer,
    tokenURI,
    deployedAt: new Date().toISOString(),
    deployer: deployer.address,
  };
  const outPath = path.join(__dirname, '../somnia-quest-badge-deployment.json');
  fs.writeFileSync(outPath, JSON.stringify(artifact, null, 2), 'utf8');
  console.log('Saved:', outPath);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
