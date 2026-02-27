/**
 * Deploy SomiVerseEdition (implementation) + SomiVerseNFTFactory (clone factory)
 * to Somnia Mainnet.
 *
 * Two-step deploy:
 *   1. Deploy SomiVerseEdition as the implementation (logic) contract
 *   2. Deploy SomiVerseNFTFactory, passing the implementation address
 *
 * Usage:
 *   PRIVATE_KEY=0x... node scripts/deploy-factory.js
 *
 * Or set PRIVATE_KEY in backend/.env
 */

const { ethers } = require('ethers');
const fs = require('fs');
const path = require('path');

// Load .env from backend if available
try {
  const envPath = path.resolve(__dirname, '../backend/.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split('\n').forEach(line => {
      const [key, ...val] = line.split('=');
      if (key && val.length && !key.startsWith('#')) {
        process.env[key.trim()] = val.join('=').trim();
      }
    });
  }
} catch (e) { /* ignore */ }

const RPC_URL = 'https://api.infra.mainnet.somnia.network';
const CHAIN_ID = 5031;
const EXPLORER = 'https://explorer.somnia.network';

async function main() {
  const privateKey = process.env.PRIVATE_KEY || process.env.VOIDRUN_ADMIN_PRIVATE_KEY;
  if (!privateKey) {
    console.error('Error: PRIVATE_KEY environment variable required');
    console.error('Usage: PRIVATE_KEY=0x... node scripts/deploy-factory.js');
    process.exit(1);
  }

  // Load compiled contracts
  const editionJsonPath = path.resolve(__dirname, '../frontend/src/contracts/SomiVerseEdition.json');
  const factoryJsonPath = path.resolve(__dirname, '../frontend/src/contracts/SomiVerseNFTFactory.json');

  if (!fs.existsSync(editionJsonPath) || !fs.existsSync(factoryJsonPath)) {
    console.error('Error: Compiled contracts not found. Run compile first:');
    console.error('  node scripts/compile-contract.js');
    process.exit(1);
  }

  const editionJson = JSON.parse(fs.readFileSync(editionJsonPath, 'utf8'));
  const factoryJson = JSON.parse(fs.readFileSync(factoryJsonPath, 'utf8'));

  console.log('═══ Deploy SomiVerse NFT Contracts (EIP-1167 Clone Pattern) ═══');
  console.log(`Network: Somnia Mainnet (${CHAIN_ID})`);
  console.log(`RPC: ${RPC_URL}\n`);

  // Connect
  const provider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID);
  const wallet = new ethers.Wallet(privateKey, provider);
  console.log(`Deployer: ${wallet.address}`);

  const balance = await provider.getBalance(wallet.address);
  console.log(`Balance: ${ethers.formatEther(balance)} SOMI`);

  if (balance === 0n) {
    console.error('Error: Deployer has no SOMI for gas');
    process.exit(1);
  }

  // --- Step 1: Deploy SomiVerseEdition implementation ---
  console.log('\n── Step 1: Deploy SomiVerseEdition implementation ──');
  const editionFactory = new ethers.ContractFactory(editionJson.abi, editionJson.bytecode, wallet);
  const editionImpl = await editionFactory.deploy();

  const editionTx = editionImpl.deploymentTransaction();
  console.log(`  TX: ${EXPLORER}/tx/${editionTx.hash}`);
  console.log('  Waiting for confirmation...');
  await editionImpl.waitForDeployment();

  const implementationAddress = await editionImpl.getAddress();
  console.log(`  ✓ Implementation deployed at: ${implementationAddress}`);
  console.log(`    ${EXPLORER}/address/${implementationAddress}`);

  // --- Step 2: Deploy SomiVerseNFTFactory ---
  console.log('\n── Step 2: Deploy SomiVerseNFTFactory (clone factory) ──');
  const factoryFactory = new ethers.ContractFactory(factoryJson.abi, factoryJson.bytecode, wallet);
  const factoryContract = await factoryFactory.deploy(implementationAddress);

  const factoryTx = factoryContract.deploymentTransaction();
  console.log(`  TX: ${EXPLORER}/tx/${factoryTx.hash}`);
  console.log('  Waiting for confirmation...');
  await factoryContract.waitForDeployment();

  const factoryAddress = await factoryContract.getAddress();
  console.log(`  ✓ Factory deployed at: ${factoryAddress}`);
  console.log(`    ${EXPLORER}/address/${factoryAddress}`);

  // --- Summary ---
  console.log('\n═══ Deployment Complete ═══');
  console.log(`  Implementation: ${implementationAddress}`);
  console.log(`  Factory:        ${factoryAddress}`);

  // Save deployment config
  const configOutput = {
    implementationAddress,
    factoryAddress,
    network: 'Somnia Mainnet',
    chainId: CHAIN_ID,
    deployedAt: new Date().toISOString(),
    implementationTxHash: editionTx.hash,
    factoryTxHash: factoryTx.hash,
    deployer: wallet.address,
    pattern: 'EIP-1167 Minimal Proxy (Clone)'
  };

  const configPath = path.resolve(__dirname, '../contracts/factory-deployment.json');
  fs.writeFileSync(configPath, JSON.stringify(configOutput, null, 2));
  console.log(`\n  Config saved to: ${configPath}`);
  console.log('\n  Update FACTORY_CONTRACT_ADDRESS in frontend/src/config/nft-deploy.config.js');
  console.log(`    → ${factoryAddress}`);
}

main().catch(error => {
  console.error('Deploy failed:', error);
  process.exit(1);
});
