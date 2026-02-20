-- VoidRun results table: one row per finished game (won or lost). Used for leaderboard.
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New query).

CREATE TABLE IF NOT EXISTS voidrun_results (
  id BIGSERIAL PRIMARY KEY,
  player_address TEXT NOT NULL,
  payout_amount TEXT NOT NULL,
  bet_amount TEXT NOT NULL DEFAULT '0',
  multiplier NUMERIC(20, 4) NOT NULL,
  on_chain_game_id TEXT NOT NULL,
  preliminary_game_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('won', 'lost')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Add bet_amount if table already existed (run once)
ALTER TABLE voidrun_results ADD COLUMN IF NOT EXISTS bet_amount TEXT NOT NULL DEFAULT '0';

-- Leaderboard: filter wins
CREATE INDEX IF NOT EXISTS idx_voidrun_results_status
  ON voidrun_results (status) WHERE status = 'won';

-- Recent results by time
CREATE INDEX IF NOT EXISTS idx_voidrun_results_created
  ON voidrun_results (created_at DESC);

-- Optional: by player for "my history"
CREATE INDEX IF NOT EXISTS idx_voidrun_results_player
  ON voidrun_results (player_address, created_at DESC);
