/**
 * Transaction Verifier
 * Verifies on-chain transactions before granting XP/stats rewards.
 * Prevents double-claiming by checking Supabase verified_transactions table.
 */
import { ethers } from 'ethers';
import { supabase } from '../config/supabase.js';

const SOMNIA_RPC = process.env.RPC_URL || 'https://api.infra.mainnet.somnia.network';

// Provider (lazy-initialized)
let somniaProvider = null;

function getSomniaProvider() {
  if (!somniaProvider) {
    somniaProvider = new ethers.JsonRpcProvider(SOMNIA_RPC);
  }
  return somniaProvider;
}

/**
 * Verify a transaction on-chain.
 * Checks:
 * 1. Transaction exists and was successful (receipt.status === 1)
 * 2. Transaction sender matches the claimed wallet address
 * 3. Transaction has not been previously claimed (dedup via Supabase)
 *
 * @param {string} txHash - Transaction hash
 * @param {string} expectedFrom - Expected sender address (from JWT)
 * @returns {Promise<{valid: boolean, error?: string, receipt?: object}>}
 */
export async function verifyTransaction(txHash, expectedFrom) {
  if (!txHash || !expectedFrom) {
    return { valid: false, error: 'Missing txHash or expectedFrom' };
  }

  // Normalize
  const normalizedTxHash = txHash.toLowerCase();
  const normalizedFrom = expectedFrom.toLowerCase();

  // 1. Check dedup: has this tx already been claimed?
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('verified_transactions')
        .select('tx_hash')
        .eq('tx_hash', normalizedTxHash)
        .maybeSingle();

      if (error) {
        console.warn('[TxVerifier] Supabase dedup check error:', error.message);
        // Don't block on dedup check failure — continue with verification
      } else if (data) {
        return { valid: false, error: 'Transaction already claimed' };
      }
    } catch (e) {
      console.warn('[TxVerifier] Supabase dedup check exception:', e.message);
    }
  }

  // 2. Fetch transaction receipt from Somnia blockchain
  let provider;
  try {
    provider = getSomniaProvider();
  } catch (e) {
    return { valid: false, error: `Failed to initialize provider: ${e.message}` };
  }

  let receipt;
  try {
    receipt = await provider.getTransactionReceipt(normalizedTxHash);
  } catch (e) {
    return { valid: false, error: `Failed to fetch transaction receipt: ${e.message}` };
  }

  if (!receipt) {
    return { valid: false, error: 'Transaction not found on-chain' };
  }

  // 3. Check transaction was successful
  if (receipt.status !== 1) {
    return { valid: false, error: 'Transaction failed on-chain' };
  }

  // 4. Check sender matches
  if (receipt.from.toLowerCase() !== normalizedFrom) {
    return { valid: false, error: 'Transaction sender does not match authenticated user' };
  }

  return { valid: true, receipt };
}

/**
 * Record a verified transaction in the dedup table.
 *
 * @param {string} txHash
 * @param {string} walletAddress
 * @param {string} actionType
 * @param {number} xpGranted
 * @param {string|null} statKey
 */
export async function recordVerifiedTransaction(txHash, walletAddress, actionType, xpGranted, statKey = null) {
  if (!supabase) return;

  try {
    await supabase.from('verified_transactions').insert({
      tx_hash: txHash.toLowerCase(),
      wallet_address: walletAddress.toLowerCase(),
      action_type: actionType,
      xp_granted: xpGranted,
      stat_key: statKey,
    });
  } catch (e) {
    // Log but don't fail — worst case is a duplicate claim on next attempt
    console.warn('[TxVerifier] Failed to record verified transaction:', e.message);
  }
}
