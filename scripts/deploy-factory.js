/**
 * Deploy SomiVerseNFTFactory to Somnia Mainnet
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

  // Load compiled factory contract
  const factoryJsonPath = path.resolve(__dirname, '../frontend/src/contracts/SomiVerseNFTFactory.json');
  if (!fs.existsSync(factoryJsonPath)) {
    console.error('Error: SomiVerseNFTFactory.json not found. Run compile first:');
    console.error('  cd contracts && npm run compile');
    process.exit(1);
  }

  const { abi, bytecode } = JSON.parse(fs.readFileSync(factoryJsonPath, 'utf8'));

  console.log('═══ Deploy SomiVerseNFTFactory ═══');
  console.log(`Network: Somnia Mainnet (${CHAIN_ID})`);
  console.log(`RPC: ${RPC_URL}`);

  // Connect
  const provider = new ethers.JsonRpcProvider(RPC_URL, CHAIN_ID);
  const wallet = new ethers.Wallet(privateKey, provider);
  console.log(`Deployer: ${wallet.address}`);

  // Check balance
  const balance = await provider.getBalance(wallet.address);
  console.log(`Balance: ${ethers.formatEther(balance)} SOMI`);

  if (balance === 0n) {
    console.error('Error: Deployer has no SOMI for gas');
    process.exit(1);
  }

  // Deploy
  console.log('\nDeploying factory contract...');
  const factory = new ethers.ContractFactory(abi, bytecode, wallet);
  const contract = await factory.deploy();

  const tx = contract.deploymentTransaction();
  console.log(`TX Hash: ${tx.hash}`);
  console.log(`Explorer: ${EXPLORER}/tx/${tx.hash}`);

  console.log('Waiting for confirmation...');
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`\n✓ Factory deployed at: ${address}`);
  console.log(`  Explorer: ${EXPLORER}/address/${address}`);

  // Save address to a config file
  const configOutput = {
    factoryAddress: address,
    network: 'Somnia Mainnet',
    chainId: CHAIN_ID,
    deployedAt: new Date().toISOString(),
    txHash: tx.hash,
    deployer: wallet.address
  };

  const configPath = path.resolve(__dirname, '../contracts/factory-deployment.json');
  fs.writeFileSync(configPath, JSON.stringify(configOutput, null, 2));
  console.log(`\n  Config saved to: ${configPath}`);
  console.log('\n  Update FACTORY_CONTRACT_ADDRESS in frontend/src/config/nft-deploy.config.js');
}

main().catch(error => {
  console.error('Deploy failed:', error);
  process.exit(1);
});
