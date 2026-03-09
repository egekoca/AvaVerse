/**
 * Dashboard Controller
 * Aggregated stats for SomiVerse (users, tx, void run, coinflip, domains, costumes).
 * Since 1 March 2026. Access restricted to allowed wallet addresses.
 */
import { supabase } from '../config/supabase.js';
import { formatErrorResponse, logError } from '../utils/errorMessages.js';

const SINCE_ISO = '2026-03-01T00:00:00.000Z';
const SINCE_ISO_ALLTIME = '2026-01-01T00:00:00.000Z';
const LAUNCH_VOID_COIN_ISO = '2026-03-02T00:00:00.000Z';
const USE_SUPABASE = !!process.env.SUPABASE_URL;
const VALID_PERIODS = ['daily', 'weekly', 'monthly', 'alltime'];

const ALLOWED_DASHBOARD_WALLETS = [
  '0x63e7dfb5e96f3e3911110511a89ea072cd2c0030',
].map((a) => a.toLowerCase());

function isAllowedWallet(wallet) {
  return wallet && ALLOWED_DASHBOARD_WALLETS.includes(String(wallet).toLowerCase());
}

/**
 * Returns since_iso and since label for the given period.
 * daily = last 24h, weekly = last 7d, monthly = last 30d, alltime = since launch.
 */
function getSinceForPeriod(period) {
  const now = Date.now();
  const oneDay = 24 * 60 * 60 * 1000;
  if (period === 'daily') {
    return { sinceIso: new Date(now - oneDay).toISOString(), sinceLabel: 'Last 24 hours' };
  }
  if (period === 'weekly') {
    return { sinceIso: new Date(now - 7 * oneDay).toISOString(), sinceLabel: 'Last 7 days' };
  }
  if (period === 'monthly') {
    return { sinceIso: new Date(now - 30 * oneDay).toISOString(), sinceLabel: 'Last 30 days' };
  }
  return { sinceIso: SINCE_ISO_ALLTIME, sinceLabel: 'Since 1 January 2026' };
}

/**
 * GET /api/dashboard/stats
 * Query: period=daily|weekly|monthly|alltime (default monthly)
 * Requires auth; wallet must be in allow list.
 */
export async function getStats(req, res) {
  const wallet = req.user?.walletAddress;
  if (!wallet || !isAllowedWallet(wallet)) {
    return res.status(403).json(formatErrorResponse('Forbidden', null, 403));
  }

  const period = VALID_PERIODS.includes(String(req.query.period || '').toLowerCase())
    ? String(req.query.period).toLowerCase()
    : 'monthly';

  const { sinceIso, sinceLabel } = getSinceForPeriod(period);

  if (!USE_SUPABASE || !supabase) {
    return res.json({
      since: sinceIso.slice(0, 10),
      sinceLabel,
      period,
      summary: {},
      byPeriod: [],
      txByType: {},
      costumeByType: {},
    });
  }

  try {
    const { data, error } = await supabase.rpc('somiverse_dashboard_stats', {
      since_iso: sinceIso,
      period_in: period === 'alltime' ? 'monthly' : period,
    });
    if (!error && data) {
      return res.json({ ...normalizeRpcResponse(data), sinceLabel });
    }
    const errMsg = String(error?.message || error || '');
    if (errMsg.includes('<!DOCTYPE') || errMsg.includes('521') || errMsg.length > 300) {
      console.warn('[DashboardController.getStats] RPC failed: Supabase unreachable or non-JSON response (521). Using fallback.');
    } else {
      console.warn('[DashboardController.getStats] RPC failed, using count fallback:', errMsg);
    }
  } catch (err) {
    const errMsg = String(err?.message || err || '');
    if (errMsg.includes('<!DOCTYPE') || errMsg.includes('521') || errMsg.length > 300) {
      console.warn('[DashboardController.getStats] RPC error: Supabase unreachable (521).');
    } else {
      console.warn('[DashboardController.getStats] RPC error:', errMsg);
    }
  }

  try {
    const fallback = await getStatsFallback(period, sinceIso, sinceLabel);
    return res.json(fallback);
  } catch (error) {
    logError(error, 'DashboardController.getStats');
    res.status(500).json(formatErrorResponse('Failed to load dashboard stats', error.message));
  }
}

function normalizeRpcResponse(data) {
  if (!data || typeof data !== 'object') return data;
  const summary = data.summary || {};
  return {
    since: data.since || '2026-03-01',
    period: data.period || 'monthly',
    summary: {
      usersTotal: summary.usersTotal ?? 0,
      txTotal: summary.txTotal ?? 0,
      txTotalUniqueHashes: summary.txTotalUniqueHashes ?? 0,
      txVerifiedRewards: summary.txVerifiedRewards ?? 0,
      txDomainPurchases: summary.txDomainPurchases ?? 0,
      txCostumePurchases: summary.txCostumePurchases ?? 0,
      voidRunGamesStarted: summary.voidRunGamesStarted ?? 0,
      voidRunGamesFinished: summary.voidRunGamesFinished ?? 0,
      voidRunWins: summary.voidRunWins ?? 0,
      voidRunLosses: summary.voidRunLosses ?? 0,
      coinflipGamesStarted: summary.coinflipGamesStarted ?? 0,
      coinflipGamesResolved: summary.coinflipGamesResolved ?? 0,
      coinflipWins: summary.coinflipWins ?? 0,
      domainSales: summary.domainSales ?? 0,
      costumeSalesTotal: summary.costumeSalesTotal ?? 0,
      nftsMinted: summary.nftsMinted ?? 0,
    },
    txByType: data.txByType && typeof data.txByType === 'object' ? data.txByType : {},
    costumeByType: data.costumeByType && typeof data.costumeByType === 'object' ? data.costumeByType : {},
    byPeriod: Array.isArray(data.byPeriod) ? data.byPeriod : [],
  };
}

function emptyFallback(since, sinceLabel, period) {
  return {
    since: since.slice(0, 10),
    sinceLabel: sinceLabel || 'Since 1 March 2026',
    period,
    summary: {
      usersTotal: 0,
      txTotal: 0,
      txTotalUniqueHashes: 0,
      txVerifiedRewards: 0,
      txDomainPurchases: 0,
      txCostumePurchases: 0,
      voidRunGamesStarted: 0,
      voidRunGamesFinished: 0,
      voidRunWins: 0,
      voidRunLosses: 0,
      coinflipGamesStarted: 0,
      coinflipGamesResolved: 0,
      coinflipWins: 0,
      domainSales: 0,
      costumeSalesTotal: 0,
      nftsMinted: 0,
    },
    txByType: {},
    costumeByType: {},
    byPeriod: [],
  };
}

async function getStatsFallback(period, sinceIso, sinceLabel) {
  const since = sinceIso || SINCE_ISO;
  const sinceMs = new Date(since).getTime();

  const probeOk = await (async () => {
    try {
      const { error } = await supabase.from('users').select('id', { count: 'exact', head: true }).limit(1);
      return !error;
    } catch {
      return false;
    }
  })();

  if (!probeOk) {
    console.warn('[DashboardController.getStats] Supabase unreachable; returning empty dashboard.');
    return emptyFallback(since, sinceLabel, period);
  }

  const safeCount = async (fn, label) => {
    try {
      return await fn();
    } catch (err) {
      console.warn('[DashboardController.getStats] Fallback count failed:', label, err?.message || err?.code || '');
      return 0;
    }
  };

  const sinceVoidCoin = since < LAUNCH_VOID_COIN_ISO ? LAUNCH_VOID_COIN_ISO : since;
  const sinceVoidCoinMs = Math.max(sinceMs, new Date(LAUNCH_VOID_COIN_ISO).getTime());

  const [
    usersTotal,
    appTxTotal,
    voidRunStarted,
    voidRunFinished,
    voidRunWins,
    voidRunLosses,
    coinflipStarted,
    coinflipResolved,
    coinflipWins,
    domainSales,
    costumeSales,
    nftsMinted,
  ] = await Promise.all([
    safeCount(() => countTable('users', 'id', null, null), 'users'),
    safeCount(() => countTable('user_quest_activities', 'id', 'timestamp', since), 'user_quest_activities'),
    safeCount(() => countTable('voidrun_games', 'id', 'created_at', sinceVoidCoin), 'voidrun_games'),
    safeCount(() => countTable('voidrun_results', 'id', 'created_at', sinceVoidCoin), 'voidrun_results'),
    safeCount(() => countTable('voidrun_results', 'id', 'created_at', sinceVoidCoin, { status: 'won' }), 'voidrun_wins'),
    safeCount(() => countTable('voidrun_results', 'id', 'created_at', sinceVoidCoin, { status: 'lost' }), 'voidrun_losses'),
    safeCount(() => countTableBigint('coinflip_games', 'created_at', sinceVoidCoinMs), 'coinflip_games'),
    safeCount(() => countTableBigint('coinflip_results', 'created_at', sinceVoidCoinMs), 'coinflip_results'),
    safeCount(() => countTableBigint('coinflip_results', 'created_at', sinceVoidCoinMs, { payout_gt: 0 }), 'coinflip_wins'),
    safeCount(() => countTable('user_quest_activities', 'id', 'timestamp', since, { activity_type: 'domain_purchase' }), 'domain_sales'),
    safeCount(() => countTable('costume_purchases', 'id', 'purchased_at', since), 'costume_purchases'),
    safeCount(() => countTable('user_quest_activities', 'id', 'created_at', since, { activity_type: 'nft_mint' }), 'nft_mint'),
  ]);

  let costumeByType = {};
  try {
    const { data: costumeRows } = await supabase
      .from('costume_purchases')
      .select('costume_id')
      .gte('purchased_at', since);
    if (Array.isArray(costumeRows)) {
      const map = {};
      for (const row of costumeRows) {
        const id = row.costume_id || 'legendary';
        map[id] = (map[id] || 0) + 1;
      }
      costumeByType = map;
    }
  } catch (err) {
    console.warn('[DashboardController.getStats] Fallback costumeByType failed:', err?.message || err);
  }

  return {
    since: since.slice(0, 10),
    sinceLabel: sinceLabel || 'Since 1 March 2026',
    period,
    summary: {
      usersTotal: usersTotal ?? 0,
      txTotal: appTxTotal ?? 0,
      txTotalUniqueHashes: 0,
      txVerifiedRewards: 0,
      txDomainPurchases: 0,
      txCostumePurchases: 0,
      voidRunGamesStarted: voidRunStarted ?? 0,
      voidRunGamesFinished: voidRunFinished ?? 0,
      voidRunWins: voidRunWins ?? 0,
      voidRunLosses: voidRunLosses ?? 0,
      coinflipGamesStarted: coinflipStarted ?? 0,
      coinflipGamesResolved: coinflipResolved ?? 0,
      coinflipWins: coinflipWins ?? 0,
      domainSales: domainSales ?? 0,
      costumeSalesTotal: costumeSales ?? 0,
      nftsMinted: nftsMinted ?? 0,
    },
    txByType: {},
    costumeByType,
    byPeriod: [],
  };
}

async function countTable(table, selectCol, dateCol, sinceIso, extraEq = {}) {
  let q = supabase.from(table).select(selectCol, { count: 'exact', head: true });
  if (dateCol && sinceIso) q = q.gte(dateCol, sinceIso);
  for (const [k, v] of Object.entries(extraEq || {})) {
    if (k === 'payout_gt') continue;
    q = q.eq(k, v);
  }
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

async function countTableBigint(table, dateCol, sinceMs, extra = {}) {
  let q = supabase.from(table).select('id', { count: 'exact', head: true }).gte(dateCol, sinceMs);
  if (extra.payout_gt !== undefined) {
    q = q.gt('payout_amount', '0');
  }
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

function getPeriodKey(dateStrOrMs, period) {
  const d = typeof dateStrOrMs === 'number' ? new Date(dateStrOrMs) : new Date(dateStrOrMs);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  if (period === 'daily') return `${y}-${m}-${day}`;
  if (period === 'weekly') {
    const start = new Date(d);
    start.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const sy = start.getUTCFullYear();
    const sm = String(start.getUTCMonth() + 1).padStart(2, '0');
    const sd = String(start.getUTCDate()).padStart(2, '0');
    return `${sy}-${sm}-${sd}`;
  }
  return `${y}-${m}`;
}

/**
 * GET /api/dashboard/onchain
 * Returns explorer links only. Effective TX count (logged + payout TX) is computed
 * on the frontend as txTotal + voidRunWins + coinflipWins to match on-chain without fetching.
 */
const VOIDRUN_CONTRACT = (process.env.VOIDRUN_CONTRACT_ADDRESS || '0x374c61Ad0d0597443c3866ad19441499Fb25Bc4d').toLowerCase();
const TREASURY_ADDRESS = '0xd7557aaea058af3b1356e996e39f1ca4b1f2a0aa';

export async function getOnchainStats(req, res) {
  const wallet = req.user?.walletAddress;
  if (!wallet || !isAllowedWallet(wallet)) {
    return res.status(403).json(formatErrorResponse('Forbidden', null, 403));
  }

  const links = {
    voidRun: `https://explorer.somnia.network/address/${VOIDRUN_CONTRACT}?tab=index`,
    treasury: `https://explorer.somnia.network/address/${TREASURY_ADDRESS}?tab=index`,
  };

  return res.json({
    voidRunTxCount: null,
    treasuryTxCount: null,
    totalTxCount: null,
    links,
  });
}

// Keep helpers for potential client-side formatting, but heavy work is done in SQL RPC.
