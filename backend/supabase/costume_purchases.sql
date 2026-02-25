-- Costume purchases table
-- Tracks which players have purchased which costumes

CREATE TABLE IF NOT EXISTS costume_purchases (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  player_address TEXT NOT NULL,
  costume_id TEXT NOT NULL DEFAULT 'legendary',
  tx_hash TEXT NOT NULL UNIQUE,
  amount TEXT NOT NULL DEFAULT '0.1',
  purchased_at TIMESTAMPTZ DEFAULT NOW(),

  CONSTRAINT unique_player_costume UNIQUE (player_address, costume_id)
);

CREATE INDEX IF NOT EXISTS idx_costume_player ON costume_purchases (player_address);
CREATE INDEX IF NOT EXISTS idx_costume_tx ON costume_purchases (tx_hash);

-- Enable RLS
ALTER TABLE costume_purchases ENABLE ROW LEVEL SECURITY;

-- Backend uses service_role key (bypasses RLS), so no policies needed for backend.
-- If you want anon/authenticated read access, add a SELECT policy:
CREATE POLICY "Allow public read" ON costume_purchases
  FOR SELECT USING (true);

CREATE POLICY "Allow service insert" ON costume_purchases
  FOR INSERT WITH CHECK (true);
