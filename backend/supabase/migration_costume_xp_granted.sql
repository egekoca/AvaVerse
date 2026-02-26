-- Add xp_granted to costume_purchases so we grant XP only once per purchase.
-- Existing rows get NULL/false and will be granted XP on first sync.

ALTER TABLE costume_purchases
ADD COLUMN IF NOT EXISTS xp_granted BOOLEAN DEFAULT false;
