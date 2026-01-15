-- Create user_quest_activities table for SomniaQuest integration
-- This table stores all quest-related activities with timestamps

-- First, ensure users.wallet_address is unique (if not already)
-- This is safe to run multiple times
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint 
    WHERE conname = 'users_wallet_address_unique' 
    AND conrelid = 'users'::regclass
  ) THEN
    -- Check if there are duplicate wallet_addresses first
    IF NOT EXISTS (
      SELECT wallet_address 
      FROM users 
      GROUP BY wallet_address 
      HAVING COUNT(*) > 1
    ) THEN
      ALTER TABLE users ADD CONSTRAINT users_wallet_address_unique UNIQUE (wallet_address);
    ELSE
      RAISE NOTICE 'Warning: Duplicate wallet_addresses found. Cannot add unique constraint. Please clean up duplicates first.';
    END IF;
  END IF;
END $$;

-- Create user_quest_activities table
CREATE TABLE IF NOT EXISTS user_quest_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  activity_type TEXT NOT NULL CHECK (activity_type IN ('swap_somi_wsomi', 'domain_purchase', 'nft_mint', 'game_win')),
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- Foreign key constraint to users table
  CONSTRAINT fk_quest_activities_wallet_address 
    FOREIGN KEY (wallet_address) 
    REFERENCES users(wallet_address) 
    ON DELETE CASCADE
    ON UPDATE CASCADE
);

-- Create indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_quest_activities_wallet_address ON user_quest_activities(wallet_address);
CREATE INDEX IF NOT EXISTS idx_quest_activities_activity_type ON user_quest_activities(activity_type);
CREATE INDEX IF NOT EXISTS idx_quest_activities_timestamp ON user_quest_activities(timestamp);

-- Composite index for quest status queries (wallet_address + activity_type + timestamp)
CREATE INDEX IF NOT EXISTS idx_quest_activities_composite ON user_quest_activities(wallet_address, activity_type, timestamp);

-- Enable Row Level Security (RLS) - allow all operations for now
ALTER TABLE user_quest_activities ENABLE ROW LEVEL SECURITY;

-- Create policy to allow all operations (adjust based on your security requirements)
-- Drop policy if exists, then create new one
DROP POLICY IF EXISTS "Allow all operations on quest activities" ON user_quest_activities;
CREATE POLICY "Allow all operations on quest activities" ON user_quest_activities
  FOR ALL
  USING (true)
  WITH CHECK (true);

-- Add comment to table
COMMENT ON TABLE user_quest_activities IS 'Stores quest activities for SomniaQuest integration. Each activity is recorded with timestamp for daily quest validation.';
