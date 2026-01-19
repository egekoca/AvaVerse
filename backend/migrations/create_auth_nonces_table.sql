-- Migration: Create auth_nonces table for Web3 authentication
-- This table stores nonces used in the SIWE (Sign-In With Ethereum) authentication flow
-- 
-- IMPORTANT: This table does NOT have a foreign key relationship with users table because:
-- 1. Nonces are created BEFORE user authentication (user may not exist yet)
-- 2. Nonces are temporary (expire after 5 minutes) and auto-cleanup
-- 3. Foreign key constraint would prevent nonce creation for new users

CREATE TABLE IF NOT EXISTS auth_nonces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_address TEXT NOT NULL,
  nonce TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
  used BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_auth_nonces_wallet_address ON auth_nonces(wallet_address);
CREATE INDEX IF NOT EXISTS idx_auth_nonces_nonce ON auth_nonces(nonce);
CREATE INDEX IF NOT EXISTS idx_auth_nonces_expires_at ON auth_nonces(expires_at);
CREATE INDEX IF NOT EXISTS idx_auth_nonces_used ON auth_nonces(used);

-- Composite index for common query pattern (wallet_address + used + expires_at)
CREATE INDEX IF NOT EXISTS idx_auth_nonces_wallet_used_expires 
ON auth_nonces(wallet_address, used, expires_at);

-- Add comment to table
COMMENT ON TABLE auth_nonces IS 'Stores nonces for Web3 authentication. Nonces are single-use and expire after 5 minutes. Nonces are created before user authentication, so no foreign key to users table.';

-- Optional: Create a function to automatically clean up expired nonces
-- This can be called periodically or via a cron job
CREATE OR REPLACE FUNCTION cleanup_expired_nonces()
RETURNS INTEGER AS $$
DECLARE
  deleted_count INTEGER;
BEGIN
  DELETE FROM auth_nonces
  WHERE expires_at < NOW();
  
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;
