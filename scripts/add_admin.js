#!/usr/bin/env node
/**
 * Usage: node add_admin.js <multisigAddress>
 * Requires env: VOIDRUN_ADMIN_PRIVATE_KEY, VOIDRUN_RPC_URL (optional), VOIDRUN_CONTRACT_ADDRESS
 */
import { ethers } from 'ethers';
import { VOIDRUN_CONFIG, DEATH_FUN_ABI } from '../frontend/src/config/voidrun.config.js';

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error('Usage: node add_admin.js <multisigAddress>');
  process.exit(1);
}
const multisig = args[0];

const rpc = process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || 'https://api.infra.mainnet.somnia.network';
const priv = process.env.VOIDRUN_ADMIN_PRIVATE_KEY;
if (!priv) {
  console.error('VOIDRUN_ADMIN_PRIVATE_KEY not set in env');
  process.exit(1);
}

async function main() {
  const provider = new ethers.JsonRpcProvider(rpc);
  const signer = new ethers.Wallet(priv, provider);
  const contractAddr = process.env.VOIDRUN_CONTRACT_ADDRESS || VOIDRUN_CONFIG.CONTRACT_ADDRESS;
  const contract = new ethers.Contract(contractAddr, DEATH_FUN_ABI, signer);
  console.log('Adding admin:', multisig);
  const tx = await contract.addAdmin(multisig);
  console.log('tx:', tx.hash);
  const receipt = await tx.wait();
  console.log('confirmed:', receipt.status === 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

