-- VoidRun games table: persists game state so it survives backend restarts.
-- Run this in Supabase SQL Editor (Dashboard -> SQL Editor -> New query).

CREATE TABLE IF NOT EXISTS voidrun_games (
  preliminary_game_id TEXT PRIMARY KEY,
  player_address TEXT NOT NULL,
  bet_amount TEXT NOT NULL,
  game_config TEXT NOT NULL,
  seed TEXT NOT NULL,
  death_tiles JSONB NOT NULL DEFAULT '[]',
  row_configs JSONB NOT NULL DEFAULT '[]',
  current_row INT NOT NULL DEFAULT 0,
  selected_tiles JSONB NOT NULL DEFAULT '[]',
  is_game_over BOOLEAN NOT NULL DEFAULT FALSE,
  algo_version TEXT NOT NULL DEFAULT 'v1',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Optional: index for listing recent games by player
CREATE INDEX IF NOT EXISTS idx_voidrun_games_player_created
  ON voidrun_games (player_address, created_at DESC);

-- RLS: enable via voidrun_rls_enable.sql (backend uses service_role and bypasses RLS).
