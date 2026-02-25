/**
 * CostumeController
 * Handles costume purchases (verify on-chain tx) and ownership checks.
 */
import { ethers } from 'ethers';
import { supabase } from '../config/supabase.js';

const TABLE = 'costume_purchases';
const SOMNIA_RPC = 'https://api.infra.mainnet.somnia.network';
const provider = new ethers.JsonRpcProvider(
  process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_RPC
);

const TREASURY = (process.env.COSTUME_TREASURY_ADDRESS || '').toLowerCase();
const COSTUME_PRICE = ethers.parseEther('0.1'); // 0.1 SOMI (native) — test price

const COSTUMES = {
  legendary: { id: 'legendary', name: 'Astral Sovereign', price: '0.1' },
  legendary_red: { id: 'legendary_red', name: 'Crimson Sovereign', price: '0.1' },
  legendary_green: { id: 'legendary_green', name: 'Verdant Sovereign', price: '0.1' },
  legendary_purple: { id: 'legendary_purple', name: 'Violet Sovereign', price: '0.1' },
};

/**
 * GET /check?playerAddress=0x...&costumeId=legendary
 * Returns { owned: true/false }
 */
export async function checkOwnership(req, res) {
  const playerAddress = (req.query.playerAddress || '').toLowerCase();
  const costumeId = req.query.costumeId || 'legendary';

  if (!playerAddress) {
    return res.status(400).json({ error: 'playerAddress is required' });
  }

  try {
    const { data } = await supabase
      .from(TABLE)
      .select('id')
      .eq('player_address', playerAddress)
      .eq('costume_id', costumeId)
      .maybeSingle();

    return res.json({ owned: !!data, costumeId });
  } catch (err) {
    console.error('[Costume] checkOwnership error:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
}

/**
 * POST /purchase
 * Body: { playerAddress, costumeId, txHash }
 * Verifies on-chain tx and records purchase.
 */
export async function purchaseCostume(req, res) {
  const { playerAddress, costumeId = 'legendary', txHash } = req.body || {};

  if (!playerAddress || !txHash) {
    return res.status(400).json({ error: 'playerAddress and txHash are required' });
  }

  const addr = playerAddress.toLowerCase();
  const costume = COSTUMES[costumeId];
  if (!costume) {
    return res.status(400).json({ error: 'Invalid costumeId' });
  }

  if (!TREASURY) {
    console.error('[Costume] COSTUME_TREASURY_ADDRESS not configured');
    return res.status(500).json({ error: 'Treasury address not configured on server' });
  }

  // Check if already purchased
  const { data: existing } = await supabase
    .from(TABLE)
    .select('id')
    .eq('player_address', addr)
    .eq('costume_id', costumeId)
    .maybeSingle();

  if (existing) {
    return res.json({ success: true, message: 'Already purchased' });
  }

  // Check if tx hash already used
  const { data: usedTx } = await supabase
    .from(TABLE)
    .select('id')
    .eq('tx_hash', txHash.toLowerCase())
    .maybeSingle();

  if (usedTx) {
    return res.status(400).json({ error: 'Transaction already used for a purchase' });
  }

  // Verify on-chain transaction
  try {
    const receipt = await provider.getTransactionReceipt(txHash);
    if (!receipt || receipt.status !== 1) {
      return res.status(400).json({ error: 'Transaction failed or not found' });
    }

    const tx = await provider.getTransaction(txHash);
    if (!tx) {
      return res.status(400).json({ error: 'Transaction not found' });
    }

    // Verify sender
    if (tx.from.toLowerCase() !== addr) {
      return res.status(400).json({ error: 'Transaction sender does not match playerAddress' });
    }

    // Verify recipient is treasury
    if (tx.to.toLowerCase() !== TREASURY) {
      return res.status(400).json({ error: 'Transaction recipient is not the treasury address' });
    }

    // Verify amount (must be >= costume price, e.g. 0.1 SOMI)
    const requiredAmount = ethers.parseEther(costume.price || '0.1');
    if (tx.value < requiredAmount) {
      return res.status(400).json({
        error: `Insufficient payment. Required: ${costume.price} SOMI, sent: ${ethers.formatEther(tx.value)} SOMI`,
      });
    }

    // Record purchase
    const { error: insertErr } = await supabase.from(TABLE).insert({
      player_address: addr,
      costume_id: costumeId,
      tx_hash: txHash.toLowerCase(),
      amount: ethers.formatEther(tx.value),
    });

    if (insertErr) {
      // Might be a race condition / duplicate — check again
      if (insertErr.code === '23505') {
        return res.json({ success: true, message: 'Already purchased' });
      }
      console.error('[Costume] insert error:', insertErr);
      return res.status(500).json({ error: 'Failed to record purchase' });
    }

    console.log(`[Costume] ${addr} purchased ${costumeId} via tx ${txHash}`);
    return res.json({ success: true, costumeId });
  } catch (err) {
    console.error('[Costume] purchaseCostume verification error:', err);
    return res.status(500).json({ error: 'Failed to verify transaction' });
  }
}

/**
 * GET /info?costumeId=legendary
 * Returns costume metadata (price, name, treasury address).
 */
export async function getCostumeInfo(req, res) {
  const costumeId = req.query.costumeId || 'legendary';
  const costume = COSTUMES[costumeId];
  if (!costume) {
    return res.status(404).json({ error: 'Costume not found' });
  }

  return res.json({
    ...costume,
    treasuryAddress: TREASURY || null,
  });
}
