-- Migration: Add confirmed and on_chain_game_id columns to voidrun_games
-- Run this in Supabase SQL Editor

ALTER TABLE voidrun_games ADD COLUMN IF NOT EXISTS confirmed BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE voidrun_games ADD COLUMN IF NOT EXISTS on_chain_game_id TEXT DEFAULT NULL;

-- Migration: Allow 'timeout' status in voidrun_results, make multiplier and on_chain_game_id nullable
ALTER TABLE voidrun_results DROP CONSTRAINT IF EXISTS voidrun_results_status_check;
ALTER TABLE voidrun_results ADD CONSTRAINT voidrun_results_status_check CHECK (status IN ('won', 'lost', 'timeout'));

ALTER TABLE voidrun_results ALTER COLUMN multiplier DROP NOT NULL;
ALTER TABLE voidrun_results ALTER COLUMN on_chain_game_id DROP NOT NULL;
