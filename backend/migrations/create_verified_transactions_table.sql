-- Migration: Create verified_transactions table
-- Purpose: Prevent double-claiming of XP/stats for the same transaction hash.
-- Each on-chain tx can only be used once for reward claiming.

CREATE TABLE IF NOT EXISTS verified_transactions (
  tx_hash TEXT PRIMARY KEY,
  wallet_address TEXT NOT NULL,
  action_type TEXT NOT NULL,
  xp_granted INTEGER NOT NULL DEFAULT 0,
  stat_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for lookups by wallet address
CREATE INDEX IF NOT EXISTS idx_verified_transactions_wallet ON verified_transactions (wallet_address);

-- Enable Row Level Security
ALTER TABLE verified_transactions ENABLE ROW LEVEL SECURITY;

-- Policy: Only the service role can insert/read (backend only, never from client)
CREATE POLICY "Service role full access on verified_transactions"
  ON verified_transactions
  FOR ALL
  USING (auth.role() = 'service_role')
  WITH CHECK (auth.role() = 'service_role');
