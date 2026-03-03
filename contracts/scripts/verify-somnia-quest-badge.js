/**
 * Verify SomniaQuestBadge on Somnia Explorer.
 *
 * Why constructor args (signer, tokenURI) are required:
 * The contract has constructor(signer_, tokenURI_). The explorer re-compiles your
 * source with the args you provide and compares bytecode to the address. Without
 * the exact same constructor args used at deploy time, bytecode won't match.
 *
 * Option A – After deploy script: reads contracts/somnia-quest-badge-deployment.json.
 * Option B – Manual deployment: set in backend/.env:
 *   SOMNIA_QUEST_BADGE_ADDRESS, SOMNIA_QUEST_BADGE_SIGNER, SOMNIA_QUEST_BADGE_TOKEN_URI
 *
 * Run: npx hardhat run scripts/verify-somnia-quest-badge.js --network somnia-mainnet
 */
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../../backend/.env') });

const hre = require('hardhat');

const deploymentPath = path.join(__dirname, '../somnia-quest-badge-deployment.json');

async function main() {
  let contractAddress, signer, tokenURI;

  if (fs.existsSync(deploymentPath)) {
    const deployment = JSON.parse(fs.readFileSync(deploymentPath, 'utf8'));
    contractAddress = deployment.contractAddress;
    signer = deployment.signer;
    tokenURI = deployment.tokenURI;
    console.log('Using deployment file:', deploymentPath);
  } else {
    contractAddress = process.env.SOMNIA_QUEST_BADGE_ADDRESS;
    signer = process.env.SOMNIA_QUEST_BADGE_SIGNER;
    tokenURI = process.env.SOMNIA_QUEST_BADGE_TOKEN_URI;
    if (!contractAddress || !signer || !tokenURI) {
      throw new Error(
        'No somnia-quest-badge-deployment.json and missing env. Set SOMNIA_QUEST_BADGE_ADDRESS, SOMNIA_QUEST_BADGE_SIGNER, SOMNIA_QUEST_BADGE_TOKEN_URI in backend/.env'
      );
    }
    console.log('Using env for manual deployment.');
  }

  if (!hre.ethers.isAddress(contractAddress)) throw new Error(`Invalid contract address: ${contractAddress}`);
  if (!hre.ethers.isAddress(signer)) throw new Error(`Invalid signer: ${signer}`);

  console.log('Contract:', contractAddress);
  console.log('Constructor args – signer:', signer, 'tokenURI:', tokenURI);
  console.log('');

  const constructorArguments = [signer, tokenURI];

  console.log('Verifying SomniaQuestBadge on Somnia Explorer...');
  try {
    await hre.run('verify:verify', {
      address: contractAddress,
      contract: 'contracts/SomniaQuestBadge.sol:SomniaQuestBadge',
      constructorArguments,
    });
    console.log('Successfully verified SomniaQuestBadge at', contractAddress);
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
