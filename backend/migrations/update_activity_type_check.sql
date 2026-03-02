-- Migration: Update activity_type CHECK constraint to allow all swap pairs
-- Date: 2026-03-02
-- Description: The original constraint only allowed 'swap_somi_wsomi' as a swap type.
--              This update allows any 'swap_*' prefix to support all token pairs.

ALTER TABLE user_quest_activities
  DROP CONSTRAINT user_quest_activities_activity_type_check;

ALTER TABLE user_quest_activities
  ADD CONSTRAINT user_quest_activities_activity_type_check
  CHECK (
    activity_type IN ('domain_purchase', 'nft_mint', 'nft_deploy', 'game_play')
    OR activity_type LIKE 'swap_%'
  );
