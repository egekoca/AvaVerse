-- Enable Row Level Security (RLS) for auth_nonces and users tables
-- This prevents client-side access to sensitive data

-- ============================================
-- auth_nonces table: COMPLETELY CLOSED TO CLIENT
-- ============================================

-- Enable RLS
ALTER TABLE auth_nonces ENABLE ROW LEVEL SECURITY;

-- Deny all operations from client (anon key)
-- Only backend service role can access this table
CREATE POLICY "auth_nonces_no_client_access" ON auth_nonces
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- ============================================
-- users table: RLS with user-specific access
-- ============================================

-- Enable RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only read their own data
CREATE POLICY "users_select_own" ON users
  FOR SELECT
  USING (
    -- Allow if wallet_address matches authenticated user
    -- This will be enforced by backend JWT verification
    -- Client can only read if authenticated via backend
    auth.uid()::text = wallet_address
    OR
    -- Backend service role can read all (for admin operations)
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  );

-- Policy: Users can only update their own data
CREATE POLICY "users_update_own" ON users
  FOR UPDATE
  USING (
    auth.uid()::text = wallet_address
    OR
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  )
  WITH CHECK (
    auth.uid()::text = wallet_address
    OR
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  );

-- Policy: Only backend can insert new users
CREATE POLICY "users_insert_backend_only" ON users
  FOR INSERT
  WITH CHECK (
    current_setting('request.jwt.claims', true)::json->>'role' = 'service_role'
  );

-- ============================================
-- Additional Security: Indexes for performance
-- ============================================

-- Ensure unique constraint on wallet_address (if not already exists)
CREATE UNIQUE INDEX IF NOT EXISTS users_wallet_address_unique 
  ON users(LOWER(wallet_address));

-- Index for nonce lookups (backend only)
CREATE INDEX IF NOT EXISTS auth_nonces_wallet_address_idx 
  ON auth_nonces(LOWER(wallet_address));

CREATE INDEX IF NOT EXISTS auth_nonces_nonce_idx 
  ON auth_nonces(nonce);

CREATE INDEX IF NOT EXISTS auth_nonces_expires_at_idx 
  ON auth_nonces(expires_at);

-- ============================================
-- Notes:
-- ============================================
-- 1. auth_nonces table is completely closed to client
--    - All nonce operations must go through backend
--    - Client cannot read or write nonces
--
-- 2. users table has RLS enabled
--    - Users can only access their own data
--    - Backend service role can access all data
--    - Client must authenticate via backend JWT
--
-- 3. These policies work with Supabase Auth
--    - If using custom JWT, adjust auth.uid() checks
--    - Service role key bypasses RLS
--
-- 4. After running this migration:
--    - Test that backend can still access tables
--    - Verify client cannot access auth_nonces
--    - Confirm users can only see their own data
