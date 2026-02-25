-- Migration: Add domain_name column to users table
-- Stores the user's primary .somi domain for display in leaderboard and UI
-- Run this in Supabase SQL Editor

ALTER TABLE users ADD COLUMN IF NOT EXISTS domain_name TEXT DEFAULT NULL;

-- Index for quick lookups by domain
CREATE INDEX IF NOT EXISTS idx_users_domain_name ON users (domain_name) WHERE domain_name IS NOT NULL;
