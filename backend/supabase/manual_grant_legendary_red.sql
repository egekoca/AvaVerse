-- Manual grant: legendary_red costume for 0x936CfCAF6646F559A024f0f8D5f328699bddA25D
-- Run this in Supabase SQL Editor. Adjust wallet address or costume if needed.

-- 1) Insert costume purchase (so /api/costume/check returns owned: true)
INSERT INTO costume_purchases (
  player_address,
  costume_id,
  tx_hash,
  amount,
  xp_granted
) VALUES (
  '0x936cfcaf6646f559a024f0f8d5f328699bdda25d',
  'legendary_red',
  'manual-legendary_red-0x936cfcaf6646f559a024f0f8d5f328699bdda25d',
  '50',
  true
)
ON CONFLICT (player_address, costume_id) DO NOTHING;

-- 2) Grant 5000 XP to the user (legendary_red reward)
UPDATE users
SET xp = COALESCE(xp, 0) + 5000
WHERE wallet_address = '0x936cfcaf6646f559a024f0f8d5f328699bdda25d';

-- 3) Set visual_config so red costume shows in profile / game
UPDATE users
SET visual_config = COALESCE(visual_config, '{}'::jsonb) || '{"lightColor":"#ff0022","modelType":"legendary","aura":"rainbow"}'::jsonb
WHERE wallet_address = '0x936cfcaf6646f559a024f0f8d5f328699bdda25d';

-- =============================================================================
-- Manual grant: legendary_green (10 SOMI) for 0xb55E63439d24B57f12F748d8ef5510bCBCA30abC
-- =============================================================================

INSERT INTO costume_purchases (
  player_address,
  costume_id,
  tx_hash,
  amount,
  xp_granted
) VALUES (
  '0xb55e63439d24b57f12f748d8ef5510bcbca30abc',
  'legendary_green',
  'manual-legendary_green-0xb55e63439d24b57f12f748d8ef5510bcbca30abc',
  '10',
  true
)
ON CONFLICT (player_address, costume_id) DO NOTHING;

UPDATE users
SET xp = COALESCE(xp, 0) + 500
WHERE wallet_address = '0xb55e63439d24b57f12f748d8ef5510bcbca30abc';

UPDATE users
SET visual_config = COALESCE(visual_config, '{}'::jsonb) || '{"lightColor":"#22ff88","modelType":"legendary","aura":"rainbow"}'::jsonb
WHERE wallet_address = '0xb55e63439d24b57f12f748d8ef5510bcbca30abc';
