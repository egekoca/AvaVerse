-- Enable Row Level Security (RLS) on VoidRun tables.
-- Backend uses Supabase with service_role key, which bypasses RLS → keeps full access.
-- Without policies, anon/authenticated have no access → tables are backend-only.
-- Run once in Supabase SQL Editor (Dashboard → SQL Editor → New query).

ALTER TABLE voidrun_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE voidrun_results ENABLE ROW LEVEL SECURITY;
