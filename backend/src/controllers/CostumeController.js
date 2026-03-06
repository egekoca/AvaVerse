/**
 * CostumeController
 * Handles costume purchases (verify on-chain tx), ownership checks, and XP rewards.
 */
import { ethers } from 'ethers';
import { supabase } from '../config/supabase.js';
import { User } from '../models/User.js';

const TABLE = 'costume_purchases';
const SOMNIA_RPC = 'https://api.infra.mainnet.somnia.network';
const provider = new ethers.JsonRpcProvider(
  process.env.VOIDRUN_RPC_URL || process.env.RPC_URL || SOMNIA_RPC
);

const TREASURY = (process.env.COSTUME_TREASURY_ADDRESS || '').toLowerCase();

const COSTUMES = {
  legendary_green: { id: 'legendary_green', name: 'Verdant Sovereign', price: '10', movementSpeed: 5, xpReward: 500 },
  legendary_purple: { id: 'legendary_purple', name: 'Violet Sovereign', price: '15', movementSpeed: 10, xpReward: 1000 },
  legendary: { id: 'legendary', name: 'Astral Sovereign', price: '25', movementSpeed: 15, xpReward: 2500 },
  legendary_red: { id: 'legendary_red', name: 'Crimson Sovereign', price: '50', movementSpeed: 25, xpReward: 5000 },
};

/**
 * GET /check?playerAddress=0x...&costumeId=legendary
 * Returns { owned: true/false }
 */
export async function checkOwnership(req, res) {
  const requestedAddress = (req.query.playerAddress || '').toLowerCase();
  const playerAddress = requestedAddress || (req.user?.walletAddress || '').toLowerCase();
  const costumeId = req.query.costumeId || 'legendary';

  if (!playerAddress) {
    return res.status(400).json({ error: 'playerAddress is required' });
  }

  if (!COSTUMES[costumeId]) {
    return res.status(400).json({ error: 'Invalid costumeId' });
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
  const tokenWallet = (req.user?.walletAddress || '').toLowerCase();

  if (!tokenWallet) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Authentication required' });
  }

  if (!txHash) {
    return res.status(400).json({ error: 'txHash is required' });
  }

  // Backward compatibility: if playerAddress is provided, it must match the authenticated wallet
  if (playerAddress && playerAddress.toLowerCase() !== tokenWallet) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerAddress does not match authenticated wallet' });
  }

  const addr = tokenWallet;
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

    // Record purchase in Supabase — retry on transient failure so paying user always gets the costume
    const purchaseRow = {
      player_address: addr,
      costume_id: costumeId,
      tx_hash: txHash.toLowerCase(),
      amount: ethers.formatEther(tx.value),
    };
    const maxAttempts = 4;
    let lastError = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const { error: insertErr } = await supabase.from(TABLE).insert(purchaseRow);
      if (!insertErr) {
        lastError = null;
        break;
      }
      if (insertErr.code === '23505') {
        return res.json({ success: true, message: 'Already purchased' });
      }
      lastError = insertErr;
      console.warn(`[Costume] insert attempt ${attempt}/${maxAttempts} failed:`, insertErr.message);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
    if (lastError) {
      console.error('[Costume] insert error after retries:', lastError);
      return res.status(500).json({ error: 'Failed to record purchase' });
    }

    // Confirm row exists before returning success
    const { data: confirmed } = await supabase
      .from(TABLE)
      .select('id')
      .eq('player_address', addr)
      .eq('costume_id', costumeId)
      .maybeSingle();
    if (!confirmed) {
      console.error('[Costume] purchase row not found after insert — retrying insert once');
      const { error: retryErr } = await supabase.from(TABLE).insert(purchaseRow);
      if (retryErr && retryErr.code !== '23505') {
        return res.status(500).json({ error: 'Failed to record purchase' });
      }
    }

    // Grant one-time XP for this costume (500, 1000, 2500, 5000); ensure user exists (findOrCreate)
    const xpReward = costume.xpReward || 0;
    if (xpReward > 0) {
      try {
        const { user } = await User.findOrCreate(addr);
        if (user) {
          await user.addXP(xpReward);
          await supabase.from(TABLE).update({ xp_granted: true }).eq('player_address', addr).eq('costume_id', costumeId);
        }
      } catch (xpErr) {
        console.error('[Costume] XP grant error:', xpErr);
      }
    }

    console.log(`[Costume] ${addr} purchased ${costumeId} via tx ${txHash}${xpReward ? `, +${xpReward} XP` : ''}`);
    return res.json({ success: true, costumeId, xpGranted: xpReward });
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

/**
 * GET /sync-xp?playerAddress=0x...
 * Grants XP for any owned costume that has not yet had XP granted (for existing owners).
 */
export async function syncCostumeXP(req, res) {
  const requestedAddress = (req.query.playerAddress || '').toLowerCase();
  const tokenWallet = (req.user?.walletAddress || '').toLowerCase();
  if (!tokenWallet) {
    return res.status(401).json({ error: 'Unauthorized', message: 'Authentication required' });
  }

  if (requestedAddress && requestedAddress !== tokenWallet) {
    return res.status(403).json({ error: 'Forbidden', message: 'playerAddress does not match authenticated wallet' });
  }

  const playerAddress = tokenWallet;

  try {
    const { data: rows } = await supabase
      .from(TABLE)
      .select('id, costume_id, xp_granted')
      .eq('player_address', playerAddress);

    if (!rows || rows.length === 0) {
      return res.json({ granted: 0, totalXp: 0 });
    }

    let totalXp = 0;
    let count = 0;
    for (const row of rows) {
      if (row.xp_granted === true) continue;
      const costume = COSTUMES[row.costume_id];
      const xpReward = costume?.xpReward || 0;
      if (xpReward <= 0) continue;
      const user = await User.findByAddress(playerAddress);
      if (!user) continue;
      await user.addXP(xpReward);
      await supabase.from(TABLE).update({ xp_granted: true }).eq('id', row.id);
      totalXp += xpReward;
      count += 1;
    }

    return res.json({ granted: count, totalXp });
  } catch (err) {
    console.error('[Costume] syncCostumeXP error:', err);
    return res.status(500).json({ error: 'Failed to sync costume XP' });
  }
}
