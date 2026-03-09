-- Dashboard aggregation for SomiVerse
-- Run this in Supabase SQL Editor (PROD) to enable /api/dashboard/stats without timeouts.

-- =========================
-- Indexes for performance
-- =========================
CREATE INDEX IF NOT EXISTS idx_uqa_timestamp ON public.user_quest_activities (timestamp);
CREATE INDEX IF NOT EXISTS idx_uqa_created_at ON public.user_quest_activities (created_at);
CREATE INDEX IF NOT EXISTS idx_uqa_type_timestamp ON public.user_quest_activities (activity_type, timestamp);

CREATE INDEX IF NOT EXISTS idx_voidrun_games_created_at ON public.voidrun_games (created_at);
CREATE INDEX IF NOT EXISTS idx_voidrun_results_created_at ON public.voidrun_results (created_at);

CREATE INDEX IF NOT EXISTS idx_coinflip_games_created_at ON public.coinflip_games (created_at);
CREATE INDEX IF NOT EXISTS idx_coinflip_results_created_at ON public.coinflip_results (created_at);

CREATE INDEX IF NOT EXISTS idx_costume_purchases_purchased_at ON public.costume_purchases (purchased_at);
CREATE INDEX IF NOT EXISTS idx_verified_transactions_created_at ON public.verified_transactions (created_at);

-- =================================
-- RPC function: somiverse_dashboard_stats
-- Uses 60s statement_timeout so large tables don't hit default (e.g. 8s).
-- =================================
CREATE OR REPLACE FUNCTION public.somiverse_dashboard_stats(
  since_iso text,
  period_in text
) RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  result jsonb;
BEGIN
  SET LOCAL statement_timeout = '60000';
WITH
params AS (
  SELECT
    (since_iso)::timestamptz AS since_ts,
    '2026-03-02T00:00:00.000Z'::timestamptz AS launch_void_coin_ts,
    CASE
      WHEN lower(period_in) = 'daily' THEN 'hour'
      WHEN lower(period_in) = 'weekly' THEN 'day'
      WHEN lower(period_in) = 'monthly' OR lower(period_in) = 'alltime' THEN 'week'
      ELSE 'month'
    END AS trunc_unit,
    lower(period_in) AS period
),
-- ---- counts / summary ----
users_total AS (
  SELECT count(*)::int AS n FROM public.users
),
app_tx AS (
  SELECT count(*)::int AS n
  FROM public.user_quest_activities uqa, params p
  WHERE coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
),
voidrun_started AS (
  SELECT count(*)::int AS n
  FROM public.voidrun_games g, params p
  WHERE g.created_at >= p.since_ts AND g.created_at >= p.launch_void_coin_ts
),
voidrun_finished AS (
  SELECT
    count(*)::int AS n,
    count(*) FILTER (WHERE r.status = 'won')::int AS wins,
    count(*) FILTER (WHERE r.status = 'lost')::int AS losses
  FROM public.voidrun_results r, params p
  WHERE r.created_at >= p.since_ts AND r.created_at >= p.launch_void_coin_ts
),
coinflip_started AS (
  SELECT count(*)::int AS n
  FROM public.coinflip_games g, params p
  WHERE g.created_at >= (extract(epoch from greatest(p.since_ts, p.launch_void_coin_ts)) * 1000)::bigint
),
coinflip_resolved AS (
  SELECT
    count(*)::int AS n,
    count(*) FILTER (WHERE (r.payout_amount)::numeric > 0)::int AS wins
  FROM public.coinflip_results r, params p
  WHERE r.created_at >= (extract(epoch from greatest(p.since_ts, p.launch_void_coin_ts)) * 1000)::bigint
),
domain_sales AS (
  SELECT count(*)::int AS n
  FROM public.user_quest_activities uqa, params p
  WHERE uqa.activity_type = 'domain_purchase'
    AND coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
),
costume_sales AS (
  SELECT count(*)::int AS n
  FROM public.costume_purchases cp, params p
  WHERE cp.purchased_at >= p.since_ts
),
nft_mints AS (
  SELECT count(*)::int AS n
  FROM public.user_quest_activities uqa, params p
  WHERE uqa.activity_type = 'nft_mint'
    AND coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
),
-- unique tx hashes (subset)
tx_hashes AS (
  SELECT lower(vt.tx_hash) AS h
  FROM public.verified_transactions vt, params p
  WHERE vt.created_at >= p.since_ts AND vt.tx_hash LIKE '0x%'
  UNION
  SELECT lower(cp.tx_hash) AS h
  FROM public.costume_purchases cp, params p
  WHERE cp.purchased_at >= p.since_ts AND cp.tx_hash LIKE '0x%'
  UNION
  SELECT lower(coalesce(uqa.metadata->>'txHash', uqa.metadata->>'tx_hash')) AS h
  FROM public.user_quest_activities uqa, params p
  WHERE uqa.activity_type = 'domain_purchase'
    AND coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
    AND (coalesce(uqa.metadata->>'txHash', uqa.metadata->>'tx_hash')) LIKE '0x%'
),
tx_hash_counts AS (
  SELECT
    (SELECT count(*)::int FROM tx_hashes) AS total_unique_hashes,
    (SELECT count(*)::int FROM public.verified_transactions vt, params p WHERE vt.created_at >= p.since_ts AND vt.tx_hash LIKE '0x%') AS verified_rewards,
    (SELECT count(*)::int FROM public.costume_purchases cp, params p WHERE cp.purchased_at >= p.since_ts AND cp.tx_hash LIKE '0x%') AS costume_purchases,
    (SELECT count(*)::int FROM public.user_quest_activities uqa, params p
       WHERE uqa.activity_type='domain_purchase'
         AND coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
         AND (coalesce(uqa.metadata->>'txHash', uqa.metadata->>'tx_hash')) LIKE '0x%') AS domain_purchases
),
-- ---- breakdown maps ----
tx_by_type AS (
  SELECT jsonb_object_agg(t.activity_type, t.cnt) AS obj
  FROM (
    SELECT uqa.activity_type, count(*)::int AS cnt
    FROM public.user_quest_activities uqa, params p
    WHERE coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
    GROUP BY uqa.activity_type
  ) t
),
costume_by_type AS (
  SELECT jsonb_object_agg(t.costume_id, t.cnt) AS obj
  FROM (
    SELECT cp.costume_id, count(*)::int AS cnt
    FROM public.costume_purchases cp, params p
    WHERE cp.purchased_at >= p.since_ts
    GROUP BY cp.costume_id
  ) t
),
-- ---- by-period table ----
activity_p AS (
  SELECT date_trunc(p.trunc_unit, coalesce(uqa.timestamp, uqa.created_at)) AS bucket, count(*)::int AS tx
  FROM public.user_quest_activities uqa, params p
  WHERE coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
  GROUP BY 1
),
voidrun_started_p AS (
  SELECT date_trunc(p.trunc_unit, g.created_at) AS bucket, count(*)::int AS voidrun_started
  FROM public.voidrun_games g, params p
  WHERE g.created_at >= p.since_ts AND g.created_at >= p.launch_void_coin_ts
  GROUP BY 1
),
voidrun_finished_p AS (
  SELECT date_trunc(p.trunc_unit, r.created_at) AS bucket,
         count(*)::int AS voidrun_finished,
         count(*) FILTER (WHERE r.status='won')::int AS voidrun_wins
  FROM public.voidrun_results r, params p
  WHERE r.created_at >= p.since_ts AND r.created_at >= p.launch_void_coin_ts
  GROUP BY 1
),
coinflip_started_p AS (
  SELECT date_trunc(p.trunc_unit, to_timestamp(g.created_at / 1000.0)) AS bucket, count(*)::int AS coinflip_started
  FROM public.coinflip_games g, params p
  WHERE g.created_at >= (extract(epoch from greatest(p.since_ts, p.launch_void_coin_ts)) * 1000)::bigint
  GROUP BY 1
),
coinflip_resolved_p AS (
  SELECT date_trunc(p.trunc_unit, to_timestamp(r.created_at / 1000.0)) AS bucket,
         count(*)::int AS coinflip_resolved,
         count(*) FILTER (WHERE (r.payout_amount)::numeric > 0)::int AS coinflip_wins
  FROM public.coinflip_results r, params p
  WHERE r.created_at >= (extract(epoch from greatest(p.since_ts, p.launch_void_coin_ts)) * 1000)::bigint
  GROUP BY 1
),
domains_p AS (
  SELECT date_trunc(p.trunc_unit, coalesce(uqa.timestamp, uqa.created_at)) AS bucket, count(*)::int AS domains
  FROM public.user_quest_activities uqa, params p
  WHERE uqa.activity_type='domain_purchase'
    AND coalesce(uqa.timestamp, uqa.created_at) >= p.since_ts
  GROUP BY 1
),
costumes_p AS (
  SELECT date_trunc(p.trunc_unit, cp.purchased_at) AS bucket, count(*)::int AS costumes
  FROM public.costume_purchases cp, params p
  WHERE cp.purchased_at >= p.since_ts
  GROUP BY 1
),
all_buckets AS (
  SELECT bucket FROM activity_p
  UNION SELECT bucket FROM voidrun_started_p
  UNION SELECT bucket FROM voidrun_finished_p
  UNION SELECT bucket FROM coinflip_started_p
  UNION SELECT bucket FROM coinflip_resolved_p
  UNION SELECT bucket FROM domains_p
  UNION SELECT bucket FROM costumes_p
),
by_period AS (
  SELECT
    b.bucket,
    coalesce(a.tx, 0) AS tx,
    coalesce(vs.voidrun_started, 0) AS voidrun_started,
    coalesce(vf.voidrun_finished, 0) AS voidrun_finished,
    coalesce(vf.voidrun_wins, 0) AS voidrun_wins,
    coalesce(cs.coinflip_started, 0) AS coinflip_started,
    coalesce(cr.coinflip_resolved, 0) AS coinflip_resolved,
    coalesce(cr.coinflip_wins, 0) AS coinflip_wins,
    coalesce(d.domains, 0) AS domains,
    coalesce(c.costumes, 0) AS costumes
  FROM all_buckets b
  LEFT JOIN activity_p a ON a.bucket = b.bucket
  LEFT JOIN voidrun_started_p vs ON vs.bucket = b.bucket
  LEFT JOIN voidrun_finished_p vf ON vf.bucket = b.bucket
  LEFT JOIN coinflip_started_p cs ON cs.bucket = b.bucket
  LEFT JOIN coinflip_resolved_p cr ON cr.bucket = b.bucket
  LEFT JOIN domains_p d ON d.bucket = b.bucket
  LEFT JOIN costumes_p c ON c.bucket = b.bucket
)

  SELECT jsonb_build_object(
      'since', (SELECT to_char(p.since_ts AT TIME ZONE 'UTC', 'YYYY-MM-DD') FROM params p),
      'period', (SELECT p.period FROM params p),
      'summary', jsonb_build_object(
        'usersTotal', (SELECT n FROM users_total),
        'txTotal', (SELECT n FROM app_tx),
        'txTotalUniqueHashes', (SELECT total_unique_hashes FROM tx_hash_counts),
        'txVerifiedRewards', (SELECT verified_rewards FROM tx_hash_counts),
        'txDomainPurchases', (SELECT domain_purchases FROM tx_hash_counts),
        'txCostumePurchases', (SELECT costume_purchases FROM tx_hash_counts),
        'voidRunGamesStarted', (SELECT n FROM voidrun_started),
        'voidRunGamesFinished', (SELECT n FROM voidrun_finished),
        'voidRunWins', (SELECT wins FROM voidrun_finished),
        'voidRunLosses', (SELECT losses FROM voidrun_finished),
        'coinflipGamesStarted', (SELECT n FROM coinflip_started),
        'coinflipGamesResolved', (SELECT n FROM coinflip_resolved),
        'coinflipWins', (SELECT wins FROM coinflip_resolved),
        'domainSales', (SELECT n FROM domain_sales),
        'costumeSalesTotal', (SELECT n FROM costume_sales),
        'nftsMinted', (SELECT n FROM nft_mints)
      ),
      'txByType', coalesce((SELECT obj FROM tx_by_type), '{}'::jsonb),
      'costumeByType', coalesce((SELECT obj FROM costume_by_type), '{}'::jsonb),
      'byPeriod', coalesce((
        SELECT jsonb_agg(
          jsonb_build_object(
            'period',
              CASE
                WHEN (SELECT period FROM params) = 'daily' THEN to_char(bucket AT TIME ZONE 'UTC', 'DD Mon HH24:00')
                WHEN (SELECT period FROM params) = 'weekly' THEN to_char(bucket AT TIME ZONE 'UTC', 'YYYY-MM-DD')
                ELSE to_char(bucket AT TIME ZONE 'UTC', 'YYYY-MM-DD')
              END,
            'tx', tx,
            'voidRunStarted', voidrun_started,
            'voidRunFinished', voidrun_finished,
            'voidRunWins', voidrun_wins,
            'coinflipStarted', coinflip_started,
            'coinflipResolved', coinflip_resolved,
            'coinflipWins', coinflip_wins,
            'domains', domains,
            'costumes', costumes
          )
          ORDER BY bucket
        )
        FROM by_period
      ), '[]'::jsonb)
    )
  INTO result;

  RETURN result;
END;
$$;

