/**
 * VoidRun game handler
 * Bet panel -> createGame tx -> board -> selectTile loop -> cashOut or markGameAsLost
 */
import { ethers } from 'ethers';
import { VOIDRUN_CONFIG, VOID_RUN_ABI } from '../../../config/voidrun.config.js';
import * as VoidRunService from '../../../services/VoidRunService.js';
import { ProfileService } from '../../../services/ProfileService.js';
import { shuffle as localShuffle } from '../../../utils/voidrunShuffle.js';
import { SoundManager } from '../utils/SoundManager.js';
import { NotificationManager } from '../utils/NotificationManager.js';
import { getWinSharePopup } from '../../WinSharePopup.js';
import { domainService } from '../../../services/DomainService.js';

/**
 * Compute date range labels for leaderboard periods. Daily = current calendar day UTC (e.g. 8 Mar 2026 (UTC)).
 */
function getLeaderboardRangeLabel(period) {
  if (period === 'daily') {
    const now = new Date();
    const d = now.getUTCDate();
    const m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][now.getUTCMonth()];
    const y = now.getUTCFullYear();
    return `${d} ${m} ${y} (UTC)`;
  }
  if (period === 'weekly') return 'Last 7 days';
  return '';
}

function generateLeaderboardHtml() {
  return `
    <h4>Leaderboard</h4>
    <p class="voidrun-leaderboard-sub">Net profit: (payout − bet on wins) − lost bets</p>
    <div class="voidrun-lb-tabs">
      <button type="button" class="voidrun-lb-tab" data-lb-period="daily">Daily</button>
      <button type="button" class="voidrun-lb-tab" data-lb-period="weekly">Weekly</button>
      <button type="button" class="voidrun-lb-tab active" data-lb-period="all">All time</button>
    </div>
    <div id="voidrun-lb-range" style="font-size:10px;color:rgba(255,255,255,0.35);margin:-10px 0 12px 0;min-height:14px;"></div>
    <div id="voidrun-leaderboard-list">Loading…</div>
  `;
}

/** Approximate row height + gap for scroll-by-one-row calculation (matches .voidrun-board-row padding + content). */
const ROW_HEIGHT_PX = 70;
const ROW_GAP_PX = 8;
const ROW_TOTAL_PX = ROW_HEIGHT_PX + ROW_GAP_PX;

/**
 * Row that should be at the bottom of the viewport: start at row 0, then after each success
 * the bottom visible row moves up one (so after 2nd success bottom = row 1, after 3rd = row 2, etc.).
 */
function getAnchorRowForScroll(currentRowIndex) {
  return currentRowIndex <= 0 ? 0 : currentRowIndex - 1;
}

/**
 * Apply scroll so that the anchor row is at the bottom of the container viewport.
 * Uses scrollIntoView on the row element so layout timing does not matter.
 * @param {HTMLElement} container - #voidrun-board-rows (rows are container.children, last child = row 0)
 * @param {number} currentRowIndex
 * @param {number} rowsLength
 */
function applyBoardScroll(container, currentRowIndex, rowsLength) {
  if (!container || rowsLength <= 0) return;
  const anchorRow = getAnchorRowForScroll(currentRowIndex);
  // DOM order is reversed: children[0] = top row (index rowsLength-1), children[rowsLength-1] = row 0
  const rowIndexInDom = rowsLength - 1 - anchorRow;
  const rowEl = container.children[rowIndexInDom];
  if (rowEl) {
    rowEl.scrollIntoView({ block: 'end', inline: 'nearest', behavior: 'auto' });
    return;
  }
  const ch = container.clientHeight;
  if (container.scrollHeight <= ch) return;
  const maxScroll = Math.max(0, container.scrollHeight - ch);
  const rowTop = (rowsLength - 1 - anchorRow) * ROW_TOTAL_PX;
  container.scrollTop = Math.max(0, Math.min(maxScroll, rowTop + ROW_HEIGHT_PX - ch));
}

/** Returns true if the error is from the user rejecting the wallet action (e.g. MetaMask "Reject"). */
function isUserRejectedError(e) {
  return (
    e?.code === 4001 ||
    e?.code === 'ACTION_REJECTED' ||
    (e?.reason && String(e.reason).toLowerCase().includes('rejected')) ||
    (e?.message && /user denied|user rejected|rejected/i.test(e.message)) ||
    (e?.info?.error?.code === 4001)
  );
}

/** Format address for display (shorten with ellipsis). */
function formatLeaderboardAddr(addr) {
  if (!addr || typeof addr !== 'string') return '—';
  const a = String(addr);
  if (a.length < 12) return a;
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

/** Format SOMI amount for leaderboard. */
function formatLeaderboardSomi(ethStr) {
  const n = parseFloat(ethStr);
  if (n >= 1000) return n.toFixed(0);
  if (n >= 1) return n.toFixed(2);
  if (n >= 0.01) return n.toFixed(4);
  return n.toFixed(6);
}

/**
 * Single source of truth: load leaderboard into given elements.
 * Top 10 by net profit; if current user not in top 10, row 11 shows "Your position" with rank and profit/loss (loss in red).
 */
async function loadLeaderboardInto(leaderboardListEl, lbRangeEl, period) {
  if (!leaderboardListEl) return;
  leaderboardListEl.innerHTML = 'Loading…';
  if (lbRangeEl) lbRangeEl.textContent = getLeaderboardRangeLabel(period);
  try {
    let currentAddr = null;
    try {
      const { AuthService } = await import('../../../services/AuthService.js');
      const u = AuthService.getUser();
      if (u && u.wallet_address) currentAddr = String(u.wallet_address).toLowerCase();
    } catch (err) {}

    const res = await VoidRunService.getLeaderboard({
      byPlayer: true,
      limit: 10,
      period,
      me: currentAddr || undefined,
    });
    const entries = res.entries ?? [];
    const me = res.me;

    // Ignore stale response: user may have switched tab before this request completed
    const container = leaderboardListEl.closest('.voidrun-leaderboard');
    const activePeriod = container?.querySelector('.voidrun-lb-tab.active')?.dataset?.lbPeriod ?? 'all';
    if (activePeriod !== period) return;

    const rows = (entries || []).map((e) => {
      const displayName = (e.domainName && String(e.domainName).trim())
        ? `${String(e.domainName).trim()}.somi`
        : formatLeaderboardAddr(e.playerAddress || '');
      const isMe = currentAddr && e.playerAddress && (String(e.playerAddress).toLowerCase() === currentAddr);
      const rowClass = isMe ? ' voidrun-lb-row--me' : '';
      const netEth = e.netProfitEth ?? e.totalPayoutAmountEth;
      const netNum = parseFloat(netEth);
      const isLoss = netNum < 0;
      const amountClass = isLoss ? ' voidrun-lb-amount--loss' : '';
      const amountStr = isLoss
        ? `−${formatLeaderboardSomi(String(Math.abs(netNum)))} SOMI`
        : `+${formatLeaderboardSomi(netEth)} SOMI`;
      return `<div class="voidrun-lb-row${rowClass}"><span class="voidrun-lb-rank">${e.rank}</span><span class="voidrun-lb-addr" title="${(e.playerAddress || '').replace(/"/g, '&quot;')}">${displayName.replace(/</g, '&lt;')}</span><span class="voidrun-lb-amount${amountClass}">${amountStr}</span></div>`;
    });

    if (me && (me.rank > 10 || !entries.some((e) => (e.playerAddress || '').toLowerCase() === (me.playerAddress || '').toLowerCase()))) {
      const meName = (me.domainName && String(me.domainName).trim())
        ? `${String(me.domainName).trim()}.somi`
        : formatLeaderboardAddr(me.playerAddress || '');
      const netNum = parseFloat(me.netProfitEth);
      const isLoss = netNum < 0;
      const amountClass = isLoss ? ' voidrun-lb-amount--loss' : '';
      const amountStr = isLoss
        ? `−${formatLeaderboardSomi(String(Math.abs(netNum)))} SOMI`
        : `+${formatLeaderboardSomi(me.netProfitEth)} SOMI`;
      rows.push(`<div class="voidrun-lb-row voidrun-lb-row--me"><span class="voidrun-lb-rank">${me.rank}</span><span class="voidrun-lb-addr">${meName.replace(/</g, '&lt;')}</span><span class="voidrun-lb-amount${amountClass}">${amountStr}</span></div>`);
    }

    if (rows.length === 0) {
      leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">No profitable players yet</span></div>';
      return;
    }
    leaderboardListEl.innerHTML = rows.join('');
  } catch (e) {
    leaderboardListEl.innerHTML = '<div class="voidrun-lb-row"><span class="voidrun-lb-addr">Failed to load</span></div>';
  }
}

export class VoidRunHandler {
  constructor(modal, gameHandler) {
    this.modal = modal;
    this.gameHandler = gameHandler;
    this.rowConfigs = [];
    this.potLimits = null;
    this.lastBetAmount = localStorage.getItem('voidrun_lastBet') || null;
    this.shuffleData = null;
  }

  async showBetPanel() {
    const walletAddress = this.modal.walletAddress;
    const contractAddress = VOIDRUN_CONFIG.CONTRACT_ADDRESS;
    const hasContract = contractAddress && /^0x[a-fA-F0-9]{40}$/.test(contractAddress);

    try {
      if (!this.potLimits) this.potLimits = await VoidRunService.getPotLimits();
    } catch (e) {
      this.potLimits = null;
    }

    if (!this.shuffleData) {
      this.shuffleData = localShuffle(25);
    }

    const rows = (this.shuffleData?.rows || []).length ? this.shuffleData.rows : [{ tiles: 3, multiplier: 1.13 }, { tiles: 4, multiplier: 1.42 }];
    const bottomRowsOnly = rows.slice(0, 6);
    const rowsReversed = bottomRowsOnly.map((row, i) => ({ row, rowIdx: i })).reverse();
    const previewBoardHtml = rowsReversed.map(({ row, rowIdx }) => `
      <div class="voidrun-preview-row">
        <span class="voidrun-preview-mult">${(row.multiplier || 0).toFixed(2)}x</span>
        <div class="voidrun-preview-tiles">
          ${Array.from({ length: row.tiles }).map(() => '<span class="voidrun-preview-tile"></span>').join('')}
        </div>
      </div>
    `).join('');

    this.modal.setContent(`
      <style>
        .voidrun-bet-layout { display: flex; gap: 20px; padding: 16px 20px; flex-wrap: wrap; align-items: flex-start; justify-content: flex-start; max-height: calc(100vh - 140px); min-height: 280px; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
        .voidrun-panel { flex: 1 1 420px; min-width: 280px; max-width: 100%; max-height: 100%; overflow-y: auto; overflow-x: hidden; display: block; min-height: 0; -webkit-overflow-scrolling: touch; }
        .voidrun-game-area { min-width: 0; min-height: 120px; display: flex; flex-direction: column; overflow: visible; }
        .voidrun-preview-wrap { flex: 1 1 auto; min-height: 80px; max-height: 42vh; overflow-x: hidden; overflow-y: auto; background: linear-gradient(180deg, rgba(12,14,18,0.98) 0%, rgba(8,10,12,0.99) 100%); border-radius: 12px; padding: 10px 12px; margin-bottom: 12px; border: 1px solid rgba(0,255,100,0.2); box-shadow: inset 0 0 40px rgba(0,0,0,0.4); display: flex; flex-direction: column; align-items: stretch; justify-content: flex-end; }
        .voidrun-preview-row { display: flex; align-items: center; justify-content: flex-start; gap: 4px; padding: 8px 10px; margin-bottom: 6px; border-radius: 10px; background: rgba(30,35,42,0.7); border: 1px solid rgba(255,255,255,0.08); width: 100%; box-sizing: border-box; min-height: 44px; }
        .voidrun-preview-mult { font-size: 13px; font-weight: 700; color: rgba(0,255,100,0.9); width: 48px; min-width: 40px; flex-shrink: 0; text-align: left; font-variant-numeric: tabular-nums; }
        .voidrun-preview-tiles { display: flex; gap: 6px; flex-wrap: nowrap; justify-content: center; align-items: center; min-width: 0; flex: 1; overflow: hidden; }
        .voidrun-preview-tile { flex: 0 1 40px; height: 40px; min-width: 24px; min-height: 24px; border-radius: 8px; background: rgba(45,50,58,0.95); border: 2px solid rgba(255,255,255,0.18); box-shadow: inset 0 1px 0 rgba(255,255,255,0.06); aspect-ratio: 1; }
        .voidrun-shuffle-btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 14px; background: linear-gradient(135deg, rgba(255,170,0,0.1) 0%, rgba(255,170,0,0.05) 100%); border: 1px solid rgba(255,170,0,0.35); color: #ffaa00; border-radius: 8px; font-size: 12px; font-weight: 600; cursor: pointer; transition: all 0.2s; letter-spacing: 0.03em; white-space: nowrap; }
        .voidrun-shuffle-btn:hover:not(:disabled) { background: linear-gradient(135deg, rgba(255,170,0,0.2) 0%, rgba(255,170,0,0.1) 100%); border-color: rgba(255,170,0,0.6); box-shadow: 0 0 12px rgba(255,170,0,0.15); }
        .voidrun-shuffle-btn:disabled { opacity: 0.5; cursor: not-allowed; }
        .voidrun-shuffle-btn svg { width: 14px; height: 14px; flex-shrink: 0; }
        .voidrun-bet-section { margin-bottom: 12px; flex-shrink: 0; }
        .voidrun-bet-label-wrap { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; }
        .voidrun-bet-logo { width: 20px; height: 20px; object-fit: contain; flex-shrink: 0; }
        .voidrun-bet-label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: rgba(255,255,255,0.5); margin: 0; display: inline; }
        .voidrun-bet-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
        .voidrun-bet-row input { width: 100px; padding: 10px 12px; background: rgba(0,0,0,0.5); border: 1px solid rgba(255,255,255,0.15); border-radius: 8px; color: #fff; font-size: 14px; transition: border-color 0.2s; }
        .voidrun-bet-row input:focus { outline: none; border-color: rgba(255,170,0,0.5); }
        .voidrun-bet-btn { display: inline-flex; align-items: center; gap: 5px; padding: 8px 12px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.15); color: rgba(255,255,255,0.9); border-radius: 8px; cursor: pointer; font-size: 12px; font-weight: 500; transition: all 0.2s; }
        .voidrun-bet-btn:hover { background: rgba(255,255,255,0.1); border-color: rgba(255,255,255,0.25); }
        .voidrun-bet-btn.active { background: rgba(255,170,0,0.2); border-color: #ffaa00; color: #ffaa00; }
        .voidrun-bet-btn-logo { width: 14px; height: 14px; object-fit: contain; flex-shrink: 0; }
        .voidrun-actions { display: flex; gap: 8px; flex-direction: column; flex-shrink: 0; padding-bottom: 4px; }
        .voidrun-actions .voidrun-btn-launch { width: 100%; padding: 12px 18px; border-radius: 10px; font-weight: 600; font-size: 14px; cursor: pointer; border: none; background: linear-gradient(135deg, #ffaa00 0%, #e69500 100%); color: #000; transition: transform 0.15s, box-shadow 0.2s; }
        .voidrun-actions .voidrun-btn-launch:hover:not(:disabled) { transform: translateY(-1px); box-shadow: 0 6px 20px rgba(255,170,0,0.35); }
        .voidrun-actions .voidrun-btn-launch:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
        .voidrun-err { color: #f87171; font-size: 12px; margin-top: 8px; }
        /* Leaderboard: see styles/leaderboard.css (global) */
        /* Board rows when playing in same panel (scrollable; fixed max-height so scroll always works) */
        
        #voidrun-board-rows.voidrun-board-rows-inpanel, .voidrun-board-rows-inpanel { display: flex; flex-direction: column; gap: 6px; flex: 1 1 auto; min-height: 180px; max-height: 55vh; overflow-x: hidden; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 12px; align-items: stretch; width: 100%; box-sizing: border-box; background: linear-gradient(180deg, rgba(12,14,18,0.98) 0%, rgba(8,10,12,0.99) 100%); border-radius: 12px; border: 1px solid rgba(0,255,100,0.2); box-shadow: inset 0 0 40px rgba(0,0,0,0.4); justify-content: flex-start; }
        #voidrun-controls { flex-shrink: 0; margin-top: 12px; }
        .voidrun-board-row { display: flex; align-items: center; justify-content: flex-start; gap: 4px; width: 100%; min-width: 0; padding: 8px 10px; margin-bottom: 0; border-radius: 10px; border: 2px solid rgba(255,255,255,0.12); background: rgba(30,35,42,0.8); transition: background 0.2s, border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
        .voidrun-board-row.current { background: rgba(0,255,100,0.18); border-color: #00ff64; box-shadow: 0 0 24px rgba(0,255,100,0.3), inset 0 0 24px rgba(0,255,100,0.06); }
        .voidrun-board-row.won-at { background: rgba(255,170,0,0.15); border-color: #ffaa00; box-shadow: 0 0 16px rgba(255,170,0,0.2); }
        .voidrun-board-row.lost-at { background: rgba(255,80,80,0.15); border-color: #ff5050; box-shadow: 0 0 16px rgba(255,80,80,0.2); }
        .voidrun-board-row.past { background: rgba(50,58,68,0.7); border-color: rgba(255,255,255,0.2); }
        .voidrun-board-row.future { opacity: 0.55; border-color: rgba(255,255,255,0.08); background: rgba(25,28,34,0.7); }
        .voidrun-row-mult { width: 52px; min-width: 44px; flex-shrink: 0; text-align: left; font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; }
        .voidrun-board-row.current .voidrun-row-mult { color: #00ff64; text-shadow: 0 0 10px rgba(0,255,100,0.6); }
        .voidrun-board-row.won-at .voidrun-row-mult { color: #ffaa00; text-shadow: 0 0 8px rgba(255,170,0,0.5); }
        .voidrun-board-row.lost-at .voidrun-row-mult { color: #ff5050; text-shadow: 0 0 8px rgba(255,80,80,0.5); }
        .voidrun-board-row.past .voidrun-row-mult { color: rgba(255,255,255,0.9); }
        .voidrun-board-row.future .voidrun-row-mult { color: rgba(255,255,255,0.45); }
        .voidrun-row-tiles { display: flex; gap: 6px; flex-wrap: nowrap; justify-content: center; align-items: center; min-width: 0; flex: 1; overflow: hidden; }
        .voidrun-tile { flex: 0 1 46px; height: 46px; min-width: 28px; min-height: 28px; border-radius: 10px; border: 2px solid rgba(255,255,255,0.25); background: rgba(45,50,58,0.95); color: #fff; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.15s; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08); aspect-ratio: 1; }
        .voidrun-tile.clickable { border-color: #00ff64; background: rgba(0,255,100,0.2); box-shadow: 0 0 12px rgba(0,255,100,0.4), inset 0 0 0 1px rgba(0,255,100,0.3); }
        .voidrun-tile.clickable:hover { background: rgba(0,255,100,0.4); border-color: #00ff64; box-shadow: 0 0 18px rgba(0,255,100,0.5); transform: scale(1.06); }
        .voidrun-tile.safe { background: rgba(0,255,100,0.5); border-color: #00ff64; box-shadow: 0 0 10px rgba(0,255,100,0.4); }
        .voidrun-tile.death { background: rgba(255,80,80,0.6); border-color: #ff5050; box-shadow: 0 0 10px rgba(255,80,80,0.4); }
        .voidrun-tile.death-hit { border-width: 3px; border-color: #ff2222; box-shadow: 0 0 16px rgba(255,50,50,0.8); background: rgba(255,60,60,0.85); }
        .voidrun-tile.past { opacity: 0.95; border-color: rgba(255,255,255,0.45); background: rgba(70,75,80,0.7); }
        .voidrun-tile.future { opacity: 0.55; border-color: rgba(255,255,255,0.25); background: rgba(40,45,50,0.6); }
        .voidrun-tile:disabled { cursor: not-allowed; }
        .voidrun-cashout-section { margin-top: 4px; margin-bottom: 0; padding: 14px 18px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; text-align: center; width: 100%; box-sizing: border-box; flex-shrink: 0; }
        .voidrun-payout-display { font-size: 18px; font-weight: bold; color: #00ff64; margin-bottom: 10px; }
        .voidrun-cashout { width: 100%; padding: 12px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; transition: background 0.2s, opacity 0.2s; }
        .voidrun-cashout:hover:not(:disabled):not(.voidrun-cashout--disabled) { background: #33ff88; }
        .voidrun-cashout:disabled, .voidrun-cashout.voidrun-cashout--disabled { background: rgba(120,120,120,0.5); color: rgba(255,255,255,0.7); cursor: not-allowed; }
        @keyframes pulse-cashout { 0%, 100% { box-shadow: 0 0 10px rgba(0,255,100,0.3); } 50% { box-shadow: 0 0 25px rgba(0,255,100,0.6); } }
        .voidrun-result-inpanel { text-align: center; padding: 16px; margin-bottom: 12px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; }
        .voidrun-result-inpanel.lost { background: rgba(255,80,80,0.1); border-color: rgba(255,80,80,0.35); }
        .voidrun-result-inpanel h3 { margin: 0 0 8px 0; font-size: 16px; }
        .voidrun-result-inpanel.won h3 { color: #00ff64; }
        .voidrun-result-inpanel.lost h3 { color: #ff6b6b; }
        .voidrun-btn-new-inpanel { width: 100%; padding: 12px 18px; margin-top: 10px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
        .voidrun-btn-new-inpanel:hover { background: #33ff88; }
        .voidrun-msg { color: #ff6b6b; font-size: 12px; margin-top: 8px; text-align: center; }
        .voidrun-death-overlay { position: absolute; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(0,0,0,0.75); animation: voidrunDeathBg 0.4s ease-out; pointer-events: none; }
        .voidrun-death-overlay--fixed { position: fixed; inset: 0; z-index: 9999; }
        .voidrun-death-overlay .voidrun-death-skull { font-size: 72px; line-height: 1; margin-bottom: 12px; animation: voidrunDeathPop 0.35s ease-out; text-shadow: 0 0 30px rgba(255,50,50,0.9); }
        .voidrun-death-overlay .voidrun-death-text { font-size: 22px; font-weight: 800; letter-spacing: 0.2em; color: #ff3333; text-shadow: 0 0 20px rgba(255,50,50,0.8); animation: voidrunDeathPop 0.4s 0.08s ease-out both; }
        @keyframes voidrunDeathBg { from { background: rgba(255,0,0,0.2); } to { background: rgba(0,0,0,0.75); } }
        @keyframes voidrunDeathPop { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }
        @media (max-width: 768px) {
          .voidrun-bet-layout { flex-direction: column; gap: 12px; padding: 10px 10px; max-height: none; overflow-y: visible; }
          .voidrun-panel { flex: 1 1 auto; min-width: 0; max-height: none; overflow: visible; }
          .voidrun-game-area { overflow: visible; }
          .voidrun-preview-wrap { max-height: 36vh; }
          .voidrun-preview-tile { flex: 0 1 30px; height: 30px; min-width: 18px; min-height: 18px; }
          .voidrun-preview-row { padding: 5px 6px; min-height: 34px; margin-bottom: 3px; }
          .voidrun-preview-mult { font-size: 11px; width: 36px; min-width: 30px; }
          .voidrun-tile { flex: 0 1 36px; height: 36px; min-width: 22px; min-height: 22px; font-size: 14px; }
          .voidrun-board-row { padding: 5px 6px; gap: 3px; }
          .voidrun-row-mult { width: 38px; min-width: 32px; font-size: 12px; }
          .voidrun-row-tiles { gap: 4px; }
          .voidrun-bet-row input { width: 72px; padding: 8px 10px; font-size: 13px; }
          .voidrun-bet-btn { padding: 7px 10px; font-size: 11px; }
          .voidrun-shuffle-btn { padding: 7px 10px; font-size: 11px; }
          .voidrun-death-overlay .voidrun-death-skull { font-size: 48px; }
          .voidrun-death-overlay .voidrun-death-text { font-size: 16px; letter-spacing: 0.1em; }
          #voidrun-board-rows.voidrun-board-rows-inpanel, .voidrun-board-rows-inpanel { max-height: 42vh; }
        }
      </style>
      <div class="voidrun-bet-layout">
        <div class="voidrun-panel">
          <div class="voidrun-game-area">
            <div class="voidrun-preview-wrap" id="voidrun-game-grid">
              ${previewBoardHtml}
            </div>
            <div class="voidrun-bet-section">
              <div class="voidrun-bet-label-wrap">
                <img src="/SomniaNoBackGround.png" class="voidrun-bet-logo" alt="SOMI" />
                <label class="voidrun-bet-label" for="voidrun-bet-amount">Bet (SOMI)</label>
              </div>
              <div class="voidrun-bet-row">
                <input type="text" id="voidrun-bet-amount" inputmode="decimal" value="${this.lastBetAmount != null && parseFloat(this.lastBetAmount) >= 1 ? String(this.lastBetAmount) : '1'}" placeholder="1" />
                ${['1', '5', '10'].map((amt, i) => `<button type="button" class="voidrun-bet-btn${i === 0 ? ' active' : ''}" data-bet="${amt}"><span class="voidrun-bet-amt">${amt} SOMI</span> <img src="/SomniaNoBackGround.png" class="voidrun-bet-btn-logo" alt="" aria-hidden="true" /></button>`).join('')}
                <button type="button" class="voidrun-shuffle-btn" id="voidrun-preview-shuffle" data-action="voidrun-preview-shuffle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>Shuffle</button>
              </div>
              <div id="voidrun-max-bet-hint" style="font-size:11px;color:rgba(255,255,255,0.5);margin-top:4px;">Max bet: loading…</div>
            </div>
            <div class="voidrun-actions">
              <button type="button" class="voidrun-btn voidrun-btn-launch" id="voidrun-launch" data-action="voidrun-launch" ${!walletAddress || !hasContract ? 'disabled' : ''}>Launch Void Run</button>
            </div>
          </div>
          <div id="voidrun-controls"></div>
          ${!hasContract ? '<p class="voidrun-err">VoidRun contract not configured.</p>' : ''}
          <div id="voidrun-message" class="voidrun-err" style="display: none;"></div>
        </div>
        <div class="voidrun-leaderboard">
          ${generateLeaderboardHtml()}
        </div>
      </div>
    `);

    this.modal.setTitle('Void Run');
    this.modal.setHeaderBack(true, () => this.backToGameHouse());
    this.modal.setModalClass('modal--voidrun', true);

    const betInput = this.modal.bodyEl.querySelector('#voidrun-bet-amount');
    const launchBtn = this.modal.bodyEl.querySelector('#voidrun-launch');
    const messageEl = this.modal.bodyEl.querySelector('#voidrun-message');
    const leaderboardListEl = this.modal.bodyEl.querySelector('#voidrun-leaderboard-list');
    const lbRangeEl = this.modal.bodyEl.querySelector('#voidrun-lb-range');
    const loadLeaderboard = (period) => loadLeaderboardInto(leaderboardListEl, lbRangeEl, period);
    loadLeaderboard('all');
    this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        loadLeaderboard(tab.dataset.lbPeriod || 'all');
      });
    });

    const setMessage = (text) => {
      if (!messageEl) return;
      messageEl.textContent = text || '';
      messageEl.style.display = text ? 'block' : 'none';
    };

    const MIN_BET_SOMI = 0.1;
    const maxBetEth =
      this.potLimits && this.potLimits.maxBetEth != null
        ? parseFloat(this.potLimits.maxBetEth)
        : null;

    if (maxBetEth != null && Number.isFinite(maxBetEth)) {
      const hintEl = this.modal.bodyEl.querySelector('#voidrun-max-bet-hint');
      if (hintEl) {
        hintEl.textContent = `Max bet: ${maxBetEth < 0.01 ? maxBetEth.toFixed(6) : maxBetEth.toFixed(2)} SOMI`;
      }
    } else {
      const hintEl = this.modal.bodyEl.querySelector('#voidrun-max-bet-hint');
      if (hintEl) hintEl.textContent = 'Max bet: —';
    }

    const clampBetInput = () => {
      if (!betInput) return;
      const raw = (betInput.value || '').trim();
      // Allow free typing: do not touch empty, "0", or "0." (user may be typing or deleting)
      if (raw === '' || raw.endsWith('.')) return;
      const num = parseFloat(raw);
      if (Number.isNaN(num) || num === 0) return;
      let clamped = num;
      if (num < MIN_BET_SOMI) clamped = MIN_BET_SOMI;
      if (maxBetEth != null && maxBetEth > 0 && clamped > maxBetEth) clamped = maxBetEth;
      if (clamped !== num) {
        betInput.value = Number.isInteger(clamped) ? String(clamped) : (clamped < 0.01 ? clamped.toFixed(6) : clamped.toFixed(2));
      }
      this.modal.bodyEl.querySelectorAll('.voidrun-bet-btn').forEach(b => {
        const val = parseFloat(b.dataset.bet || '0');
        b.classList.toggle('active', !Number.isNaN(val) && Math.abs(val - clamped) < 1e-9);
      });
    };
    // Only clamp on blur so user can freely type/delete (e.g. "0.", "0.1") without auto-correction
    betInput.addEventListener('input', clampBetInput);

    this.modal.bodyEl.querySelectorAll('.voidrun-bet-btn[data-bet]').forEach(btn => {
      btn.addEventListener('click', () => {
        let val = parseFloat(btn.dataset.bet || '0');
        if (maxBetEth != null && maxBetEth > 0 && val > maxBetEth) {
          val = maxBetEth;
        }
        betInput.value = Number.isInteger(val) ? String(val) : (val < 0.01 ? val.toFixed(6) : val.toFixed(2));
        this.modal.bodyEl.querySelectorAll('.voidrun-bet-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });
    // Sync active button with initial input value (e.g. lastBetAmount was 5)
    clampBetInput();

    const previewBoardEl = this.modal.bodyEl.querySelector('#voidrun-game-grid');
    const shufflePreviewBtn = this.modal.bodyEl.querySelector('#voidrun-preview-shuffle');
    if (shufflePreviewBtn && previewBoardEl) {
      shufflePreviewBtn.addEventListener('click', () => {
        const shuffleIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>';
        const next = localShuffle(25);
        this.shuffleData = next;
        const rows = next.rows || [];
        const bottomRowsOnly = rows.slice(0, 6);
        const rowsReversed = bottomRowsOnly.map((row, i) => ({ row, rowIdx: i })).reverse();
        previewBoardEl.innerHTML = rowsReversed.map(({ row }) => `
          <div class="voidrun-preview-row">
            <span class="voidrun-preview-mult">${(row.multiplier || 0).toFixed(2)}x</span>
            <div class="voidrun-preview-tiles">
              ${Array.from({ length: row.tiles }).map(() => '<span class="voidrun-preview-tile"></span>').join('')}
            </div>
          </div>
        `).join('');
      });
    }

    launchBtn.addEventListener('click', async () => {
      const walletAddress = this.modal.walletAddress;
      if (!walletAddress) {
        setMessage('Connect your wallet first.');
        return;
      }
      this.revealedRows = new Map();
      this.isGameOverLost = false;
      this.isGameOverWon = false;
      this.selectedTile = null;
      this.cashingOut = false;
      const betStr = (betInput?.value || '1').trim();
      let betWei;
      try {
        betWei = ethers.parseEther(betStr);
      } catch (e) {
        setMessage('Invalid bet amount.');
        return;
      }
      // Save last bet for next game
      this.lastBetAmount = betStr;
      localStorage.setItem('voidrun_lastBet', betStr);
      if (betWei < ethers.parseEther('0.1')) {
        setMessage('Minimum bet is 0.1 SOMI.');
        return;
      }

      if (maxBetEth != null && maxBetEth > 0) {
        const maxBetWei = ethers.parseEther(maxBetEth.toString());
        if (betWei > maxBetWei) {
          setMessage(`Max bet is ${maxBetEth.toFixed(2)} SOMI.`);
          return;
        }
      }

      launchBtn.disabled = true;
      if (shufflePreviewBtn) shufflePreviewBtn.disabled = true;
      setMessage('Checking balance...');

      // Pre-check: verify wallet has enough SOMI before creating game on backend
      try {
        const provider = new ethers.BrowserProvider(window.ethereum);
        const balance = await provider.getBalance(walletAddress);
        if (balance < betWei) {
          const balEth = parseFloat(ethers.formatEther(balance)).toFixed(4);
          setMessage(`Insufficient balance. You have ${balEth} SOMI but need ${betStr} SOMI.`);
          launchBtn.disabled = false;
          if (shufflePreviewBtn) shufflePreviewBtn.disabled = false;
          return;
        }
      } catch (balErr) {
        console.warn('Balance pre-check failed, continuing anyway', balErr);
      }

      setMessage('Creating game...');

      const rowConfigsForApi = (this.shuffleData?.rowConfigs || []).length
        ? this.shuffleData.rowConfigs.map(r => ({ tiles: r.tiles ?? r }))
        : [{ tiles: 3 }, { tiles: 4 }];

      try {
        const gameData = await VoidRunService.createGame(walletAddress, betWei.toString(), rowConfigsForApi);

        const provider = new ethers.BrowserProvider(window.ethereum);
        const signer = await provider.getSigner();
        const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, signer);

        const tx = await contract.createGame(
          gameData.preliminaryGameId,
          gameData.gameSeedHash,
          gameData.algoVersion,
          gameData.gameConfig,
          BigInt(gameData.deadline),
          gameData.serverSignature,
          { value: betWei }
        );

        setMessage('Confirming transaction...');
        const receipt = await tx.wait();
        if (!receipt || receipt.status !== 1) {
          setMessage('Transaction failed.');
          launchBtn.disabled = false;
          return;
        }

        let onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
        if (onChainGameId === undefined || onChainGameId === 0n) {
          await new Promise(r => setTimeout(r, 2000));
          onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
        }

        const onChainIdStr = typeof onChainGameId === 'bigint' ? onChainGameId.toString() : String(onChainGameId);

        await VoidRunService.confirmGame(gameData.preliminaryGameId, onChainIdStr);

        this.switchToPlayingInPlace({
          ...gameData,
          onChainGameId: onChainIdStr,
          betAmount: betStr,
          _playerAddress: walletAddress,
        }, { currentRow: 0, selectedTiles: [] });
      } catch (e) {
        console.error('VoidRun launch error:', e);
        if (isUserRejectedError(e)) {
          setMessage('User rejected');
          launchBtn.disabled = false;
          if (shufflePreviewBtn) shufflePreviewBtn.disabled = false;
          return;
        }
        const data = e?.data || e?.error?.data || e?.info?.error?.data;
        const isInvalidSignature = typeof data === 'string' && (data.startsWith('0xfce698f7') || data.includes('fce698f7'));
        if (isInvalidSignature) {
          setMessage('Invalid server signature. Add the backend signer as admin on the contract (see backend console for signer address).');
        } else {
          const apiError = e?.body?.error || e?.message;
          setMessage(apiError || 'Launch failed.');
        }
        launchBtn.disabled = false;
        if (shufflePreviewBtn) shufflePreviewBtn.disabled = false;
      }
    });
  }

  /**
   * Show last game result screen (Case 2: game finished). Won: text summary. Lost: full board with marked tiles + elimination warning.
   * @param {Object} game - From getLastGame API: { isGameOver, outcome, currentRow, multiplier, payoutAmount, rows, selectedTiles, deathTiles, ... }
   */
  async showLastGameResult(game, options = {}) {
    const allowNew = options.allowNew === true;
    const isWon = game.outcome === 'won';
    const leaderboardHtml = generateLeaderboardHtml();

    if (isWon) {
      // Show full board for won games as well: render the rows with selected tiles (safe) so user can inspect pattern
      const sel = Array.isArray(game.selectedTiles) ? game.selectedTiles : [];
      this.revealedRows = new Map();
      sel.forEach((s) => {
        const row = Number(s.row);
        const tile = Number(s.tile);
        this.revealedRows.set(row, { selected: tile });
      });

      this.isGameOverWon = true;
      this.isGameOverLost = false;
      this.lostAtRow = null;
      this.lostAtTile = null;
      this.selectedTile = null;

      // Normalize betAmount: backend stores wei string, UI expects ether string (e.g. "0.001")
      let betAmountNormalized = '0.001';
      try {
        if (typeof game.betAmount === 'string' && /^[0-9]+$/.test(game.betAmount)) {
          betAmountNormalized = ethers.formatUnits(game.betAmount, 18);
        } else {
          betAmountNormalized = String(game.betAmount ?? '0.001');
        }
      } catch (e) {
        betAmountNormalized = '0.001';
      }
      const gameData = { gameConfig: game.gameConfig, rows: game.rows || [], betAmount: betAmountNormalized };
      const gameState = { currentRow: game.currentRow ?? (sel.length > 0 ? sel.length : 0), selectedTiles: sel };
      this.lastWonGame = { gameData, gameState };

      // Render resume layout (board + leaderboard), then fill board rows with revealed safe tiles
      this.modal.setContent(this.getResumeLayoutHtml(leaderboardHtml));
      this.modal.setTitle('Void Run');
      this.modal.setHeaderBack(true, () => this.backToGameHouse());
      this.modal.setModalClass('modal--voidrun', true);

      const gridEl = this.modal.bodyEl.querySelector('#voidrun-game-grid');
      const controlsEl = this.modal.bodyEl.querySelector('#voidrun-controls');
      const rowsLength = (game.rows || []).length;
      if (gridEl) {
        gridEl.id = 'voidrun-board-rows';
        gridEl.className = 'voidrun-board-rows-inpanel';
        const boardHtml = this.buildBoardRowsHtml(gameData, gameState);
        gridEl.innerHTML = boardHtml;
        // Scroll so recent rows are visible
        if (rowsLength > 0) {
          const runScroll = () => applyBoardScroll(gridEl, gameState.currentRow, rowsLength);
          runScroll();
          requestAnimationFrame(runScroll);
          setTimeout(runScroll, 50);
          setTimeout(runScroll, 150);
        }
      }
      if (controlsEl) {
        controlsEl.innerHTML = this.buildPanelControlsHtml(gameData, gameState, allowNew);
      }
      this.injectLastGameResultStyles();
    } else if (game.outcome === 'timeout') {
      // Timeout: show board (if available) and a grey timeout notice
      const sel = Array.isArray(game.selectedTiles) ? game.selectedTiles : [];
      this.revealedRows = new Map();
      sel.forEach((s) => {
        const row = Number(s.row);
        const tile = Number(s.tile);
        this.revealedRows.set(row, { selected: tile });
      });

      this.isGameOverWon = false;
      this.isGameOverLost = false;
      this.lostAtRow = null;
      this.lostAtTile = null;
      this.selectedTile = null;

      let betAmountNormalized = '0.001';
      try {
        if (typeof game.betAmount === 'string' && /^[0-9]+$/.test(game.betAmount)) {
          betAmountNormalized = ethers.formatUnits(game.betAmount, 18);
        } else {
          betAmountNormalized = String(game.betAmount ?? '0.001');
        }
      } catch (e) {
        betAmountNormalized = '0.001';
      }
      const gameData = { gameConfig: game.gameConfig, rows: game.rows || [], betAmount: betAmountNormalized };
      const gameState = { currentRow: game.currentRow ?? (sel.length > 0 ? sel.length : 0), selectedTiles: sel };

      this.modal.setContent(this.getResumeLayoutHtml(leaderboardHtml));
      this.modal.setTitle('Void Run');
      this.modal.setHeaderBack(true, () => this.backToGameHouse());
      this.modal.setModalClass('modal--voidrun', true);

      const gridEl = this.modal.bodyEl.querySelector('#voidrun-game-grid');
      const controlsEl = this.modal.bodyEl.querySelector('#voidrun-controls');
      const rowsLength = (game.rows || []).length;
      if (gridEl) {
        gridEl.id = 'voidrun-board-rows';
        gridEl.className = 'voidrun-board-rows-inpanel';
        const boardHtml = this.buildBoardRowsHtml(gameData, gameState);
        gridEl.innerHTML = boardHtml;
        if (rowsLength > 0) {
          const runScroll = () => applyBoardScroll(gridEl, gameState.currentRow, rowsLength);
          runScroll();
          requestAnimationFrame(runScroll);
          setTimeout(runScroll, 50);
          setTimeout(runScroll, 150);
        }
      }
      if (controlsEl) {
        controlsEl.innerHTML = `
          <div style="background: rgba(120,120,120,0.08); border: 1px solid rgba(120,120,120,0.12); color:#bdbdbd; padding:12px; border-radius:8px; font-weight:700;">TIMEOUT — This game expired before confirmation.</div>
          ${allowNew ? `<div class="voidrun-result-inpanel lost voidrun-result-inpanel--compact" style="margin-top:12px;"><button type="button" class="voidrun-btn-new-inpanel" data-action="voidrun-new-from-last-result">New Void Run</button></div>` : ''}
        `;
      }
      this.injectLastGameResultStyles();
    } else {
      // Lost: show board with marked tiles (safe ✓ and death ✕) and elimination warning
      const sel = Array.isArray(game.selectedTiles) ? game.selectedTiles : [];
      const deathTiles = Array.isArray(game.deathTiles) ? game.deathTiles : [];

      // Death row = game.currentRow (backend does NOT increment currentRow on death)
      const deathRow = game.currentRow ?? (sel.length > 0 ? sel.length : 0);
      const deathTileRaw = deathTiles[deathRow];
      const deathTilePos = typeof deathTileRaw === 'number' ? deathTileRaw : (deathTileRaw?.position ?? 0);

      this.revealedRows = new Map();
      // Reveal safe tiles on passed rows
      sel.forEach((s) => {
        const row = Number(s.row);
        const tile = Number(s.tile);
        this.revealedRows.set(row, { selected: tile });
      });
      // Reveal the death tile on the actual death row
      this.revealedRows.set(deathRow, { selected: deathTilePos, death: deathTilePos });

      this.isGameOverLost = true;
      this.lostAtRow = deathRow;
      this.lostAtTile = deathTilePos;
      this.isGameOverWon = false;
      this.selectedTile = null;

      // Normalize betAmount for display/use
      let betAmountNormalized = '0.001';
      try {
        if (typeof game.betAmount === 'string' && /^[0-9]+$/.test(game.betAmount)) {
          betAmountNormalized = ethers.formatUnits(game.betAmount, 18);
        } else {
          betAmountNormalized = String(game.betAmount ?? '0.001');
        }
      } catch (e) {
        betAmountNormalized = '0.001';
      }
      const gameData = { gameConfig: game.gameConfig, rows: game.rows || [], betAmount: betAmountNormalized };
      const gameState = { currentRow: deathRow, selectedTiles: sel };
      const boardHtml = this.buildBoardRowsHtml(gameData, gameState);
      const stepLabel = `step ${deathRow}`;
      const controlsHtml = `
        <div class="voidrun-lastgame-eliminated" role="alert">
          <span class="voidrun-lastgame-eliminated-icon">💀</span>
          <strong>Eliminated</strong> — You hit the void at ${stepLabel}. Board state below.
        </div>
        <div class="voidrun-result-inpanel lost voidrun-result-inpanel--compact">
          ${allowNew ? `<button type="button" class="voidrun-btn-new-inpanel" data-action="voidrun-new-from-last-result">New Void Run</button>` : `<div style="opacity:0.85;color:rgba(255,255,255,0.7);font-size:13px;">Previous game</div>`}
        </div>
      `;
      this.modal.setContent(this.getResumeLayoutHtml(leaderboardHtml));
      const gridEl = this.modal.bodyEl.querySelector('#voidrun-game-grid');
      const controlsEl = this.modal.bodyEl.querySelector('#voidrun-controls');
      const rowsLength = (game.rows || []).length;
      if (gridEl) {
        gridEl.id = 'voidrun-board-rows';
        gridEl.className = 'voidrun-board-rows-inpanel';
        gridEl.innerHTML = boardHtml;
        // Scroll so the eliminated row is in view (not the top rows)
        if (rowsLength > 0) {
          const runScroll = () => applyBoardScroll(gridEl, deathRow + 1, rowsLength);
          runScroll();
          requestAnimationFrame(runScroll);
          setTimeout(runScroll, 50);
          setTimeout(runScroll, 150);
        }
      }
      if (controlsEl) controlsEl.innerHTML = controlsHtml;
      this.injectLastGameResultStyles();
    }

    this.modal.setTitle('Void Run');
    this.modal.setHeaderBack(true, () => this.backToGameHouse());
    this.modal.setModalClass('modal--voidrun', true);
    if (allowNew) {
      // Attach listeners for all "new game" button variants
      this.modal.bodyEl.querySelectorAll('[data-action="voidrun-new-from-last-result"], [data-action="voidrun-new"], [data-action="voidrun-new-after-lose"]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.isGameOverWon = false;
          this.isGameOverLost = false;
          this.revealedRows = new Map();
          this.lostAtRow = null;
          this.lostAtTile = null;
          this.showBetPanel();
        });
      });
    }
    const leaderboardListEl = this.modal.bodyEl.querySelector('#voidrun-leaderboard-list');
    const lbRangeEl2 = this.modal.bodyEl.querySelector('#voidrun-lb-range');
    const loadLeaderboard = (period) => loadLeaderboardInto(leaderboardListEl, lbRangeEl2, period);
    loadLeaderboard('all');
    this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        loadLeaderboard(tab.dataset.lbPeriod || 'all');
      });
    });
  }

  /**
   * Resume an in-progress game (Case 3). Uses same panel layout as after launch; fills board and controls from API game.
   * @param {Object} game - From getLastGame API: preliminaryGameId, gameConfig, rows, currentRow, selectedTiles, betAmount, ...
   * @param {string} walletAddress
   */
  async resumeGame(game, walletAddress) {
    // Guard: never resume a finished game
    if (game.isGameOver) {
      await this.showLastGameResult(game, { allowNew: true });
      return;
    }

    // Normalize betAmount: convert stored wei string to ether string for UI and logic
    let betAmountNormalized = '0.001';
    try {
      if (typeof game.betAmount === 'string' && /^[0-9]+$/.test(game.betAmount)) {
        betAmountNormalized = ethers.formatUnits(game.betAmount, 18);
      } else {
        betAmountNormalized = String(game.betAmount ?? '0.001');
      }
    } catch (e) {
      betAmountNormalized = '0.001';
    }
    const gameData = {
      preliminaryGameId: game.preliminaryGameId,
      gameConfig: game.gameConfig,
      rows: game.rows || [],
      betAmount: betAmountNormalized,
      _playerAddress: walletAddress,
    };
    try {
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, signer);
      let onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
      if (onChainGameId === undefined || onChainGameId === 0n) {
        await new Promise((r) => setTimeout(r, 2000));
        onChainGameId = await contract.getOnChainGameId(gameData.preliminaryGameId);
      }
      if (onChainGameId != null && onChainGameId !== 0n) {
        gameData.onChainGameId = typeof onChainGameId === 'bigint' ? onChainGameId.toString() : String(onChainGameId);
      }
    } catch (e) {
      console.warn('Resume: could not fetch onChainGameId', e);
    }
    const gameState = {
      currentRow: game.currentRow ?? 0,
      selectedTiles: Array.isArray(game.selectedTiles) ? game.selectedTiles : [],
    };
    this.revealedRows = new Map();
    (gameState.selectedTiles || []).forEach((s) => {
      this.revealedRows.set(Number(s.row), { selected: Number(s.tile) });
    });
    this.isGameOverWon = false;
    this.isGameOverLost = false;
    this.lostAtRow = null;
    this.lostAtTile = null;
    this.selectedTile = null;

    const leaderboardHtml = generateLeaderboardHtml();
    this.modal.setContent(this.getResumeLayoutHtml(leaderboardHtml));
    this.modal.setTitle('Void Run');
    this.modal.setHeaderBack(true, () => this.backToGameHouse());
    this.modal.setModalClass('modal--voidrun', true);

    const leaderboardListEl = this.modal.bodyEl.querySelector('#voidrun-leaderboard-list');
    const lbRangeEl3 = this.modal.bodyEl.querySelector('#voidrun-lb-range');
    const loadLeaderboard = (period) => loadLeaderboardInto(leaderboardListEl, lbRangeEl3, period);
    loadLeaderboard('all');
    this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        this.modal.bodyEl.querySelectorAll('.voidrun-lb-tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        loadLeaderboard(tab.dataset.lbPeriod || 'all');
      });
    });

    this.switchToPlayingInPlace(gameData, gameState);
    // Restore revealed rows (safe tiles) after switchToPlayingInPlace so past steps show checkmarks
    this.revealedRows = new Map();
    (gameState.selectedTiles || []).forEach((s) => {
      this.revealedRows.set(Number(s.row), { selected: Number(s.tile) });
    });
    this.renderBoardInPlace();

    // Show a brief info message so the user knows they're resuming
    const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
    if (msgEl) {
      msgEl.textContent = `Resuming active game (${betAmountNormalized} SOMI bet)`;
      msgEl.style.display = 'block';
      msgEl.style.color = '#ffaa00';
      setTimeout(() => { if (msgEl) { msgEl.style.display = 'none'; msgEl.textContent = ''; } }, 3000);
    }
  }

  /** Returns HTML for resume layout: same structure as bet panel but with empty #voidrun-game-grid and #voidrun-controls. */
  getResumeLayoutHtml(leaderboardHtml) {
    return `
      <style>
        .voidrun-bet-layout { display: flex; gap: 20px; padding: 16px 20px; flex-wrap: wrap; align-items: flex-start; justify-content: flex-start; max-height: calc(100vh - 140px); min-height: 280px; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
        .voidrun-panel { flex: 1 1 420px; min-width: 280px; max-width: 100%; max-height: 100%; overflow-y: auto; overflow-x: hidden; display: block; min-height: 0; -webkit-overflow-scrolling: touch; }
        .voidrun-game-area { min-width: 0; min-height: 120px; display: flex; flex-direction: column; overflow: visible; }
        #voidrun-board-rows.voidrun-board-rows-inpanel, .voidrun-board-rows-inpanel { display: flex; flex-direction: column; gap: 6px; flex: 1 1 auto; min-height: 180px; max-height: 55vh; overflow-x: hidden; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 10px 12px; align-items: stretch; width: 100%; box-sizing: border-box; background: linear-gradient(180deg, rgba(12,14,18,0.98) 0%, rgba(8,10,12,0.99) 100%); border-radius: 12px; border: 1px solid rgba(0,255,100,0.2); box-shadow: inset 0 0 40px rgba(0,0,0,0.4); justify-content: flex-start; }
        #voidrun-controls { flex-shrink: 0; margin-top: 12px; }
        .voidrun-board-row { display: flex; align-items: center; justify-content: flex-start; gap: 4px; width: 100%; min-width: 0; padding: 8px 10px; margin-bottom: 0; border-radius: 10px; border: 2px solid rgba(255,255,255,0.12); background: rgba(30,35,42,0.8); transition: background 0.2s, border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
        .voidrun-board-row.current { background: rgba(0,255,100,0.18); border-color: #00ff64; box-shadow: 0 0 24px rgba(0,255,100,0.3), inset 0 0 24px rgba(0,255,100,0.06); }
        .voidrun-board-row.won-at { background: rgba(255,170,0,0.15); border-color: #ffaa00; box-shadow: 0 0 16px rgba(255,170,0,0.2); }
        .voidrun-board-row.lost-at { background: rgba(255,80,80,0.15); border-color: #ff5050; box-shadow: 0 0 16px rgba(255,80,80,0.2); }
        .voidrun-board-row.past { background: rgba(50,58,68,0.7); border-color: rgba(255,255,255,0.2); }
        .voidrun-board-row.future { opacity: 0.55; border-color: rgba(255,255,255,0.08); background: rgba(25,28,34,0.7); }
        .voidrun-row-mult { width: 52px; min-width: 44px; flex-shrink: 0; text-align: left; font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; }
        .voidrun-board-row.current .voidrun-row-mult { color: #00ff64; text-shadow: 0 0 10px rgba(0,255,100,0.6); }
        .voidrun-board-row.won-at .voidrun-row-mult { color: #ffaa00; text-shadow: 0 0 8px rgba(255,170,0,0.5); }
        .voidrun-board-row.lost-at .voidrun-row-mult { color: #ff5050; text-shadow: 0 0 8px rgba(255,80,80,0.5); }
        .voidrun-board-row.past .voidrun-row-mult { color: rgba(255,255,255,0.9); }
        .voidrun-board-row.future .voidrun-row-mult { color: rgba(255,255,255,0.45); }
        .voidrun-row-tiles { display: flex; gap: 6px; flex-wrap: nowrap; justify-content: center; align-items: center; min-width: 0; flex: 1; overflow: hidden; }
        .voidrun-tile { flex: 0 1 46px; height: 46px; min-width: 28px; min-height: 28px; border-radius: 10px; border: 2px solid rgba(255,255,255,0.25); background: rgba(45,50,58,0.95); color: #fff; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.15s; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08); aspect-ratio: 1; }
        .voidrun-tile.clickable { border-color: #00ff64; background: rgba(0,255,100,0.2); box-shadow: 0 0 12px rgba(0,255,100,0.4), inset 0 0 0 1px rgba(0,255,100,0.3); }
        .voidrun-tile.clickable:hover { background: rgba(0,255,100,0.4); border-color: #00ff64; box-shadow: 0 0 18px rgba(0,255,100,0.5); transform: scale(1.06); }
        .voidrun-tile.safe { background: rgba(0,255,100,0.5); border-color: #00ff64; }
        .voidrun-tile.death { background: rgba(255,80,80,0.6); border-color: #ff5050; }
        .voidrun-tile.past { opacity: 0.95; }
        .voidrun-tile.future { opacity: 0.55; }
        .voidrun-cashout-section { margin-top: 4px; margin-bottom: 0; padding: 14px 18px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; text-align: center; width: 100%; box-sizing: border-box; flex-shrink: 0; }
        .voidrun-payout-display { font-size: 18px; font-weight: bold; color: #00ff64; margin-bottom: 10px; }
        .voidrun-cashout { width: 100%; padding: 12px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
        .voidrun-msg { color: #ff6b6b; font-size: 12px; margin-top: 8px; text-align: center; }
        /* Leaderboard: see styles/leaderboard.css (global) */
        .voidrun-death-overlay { position: absolute; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(0,0,0,0.75); animation: voidrunDeathBg 0.4s ease-out; pointer-events: none; }
        .voidrun-death-overlay--fixed { position: fixed; inset: 0; z-index: 9999; }
        .voidrun-death-overlay .voidrun-death-skull { font-size: 72px; line-height: 1; margin-bottom: 12px; animation: voidrunDeathPop 0.35s ease-out; text-shadow: 0 0 30px rgba(255,50,50,0.9); }
        .voidrun-death-overlay .voidrun-death-text { font-size: 22px; font-weight: 800; letter-spacing: 0.2em; color: #ff3333; text-shadow: 0 0 20px rgba(255,50,50,0.8); animation: voidrunDeathPop 0.4s 0.08s ease-out both; }
        @keyframes voidrunDeathBg { from { background: rgba(255,0,0,0.2); } to { background: rgba(0,0,0,0.75); } }
        @keyframes voidrunDeathPop { from { opacity: 0; transform: scale(0.5); } to { opacity: 1; transform: scale(1); } }
        @media (max-width: 768px) {
          .voidrun-bet-layout { flex-direction: column; gap: 12px; padding: 10px 10px; max-height: none; overflow-y: visible; }
          .voidrun-panel { flex: 1 1 auto; min-width: 0; max-height: none; overflow: visible; }
          .voidrun-game-area { overflow: visible; }
          .voidrun-tile { flex: 0 1 36px; height: 36px; min-width: 22px; min-height: 22px; font-size: 14px; }
          .voidrun-board-row { padding: 5px 6px; gap: 3px; }
          .voidrun-row-mult { width: 38px; min-width: 32px; font-size: 12px; }
          .voidrun-row-tiles { gap: 4px; }
          .voidrun-death-overlay .voidrun-death-skull { font-size: 48px; }
          .voidrun-death-overlay .voidrun-death-text { font-size: 16px; letter-spacing: 0.1em; }
          #voidrun-board-rows.voidrun-board-rows-inpanel, .voidrun-board-rows-inpanel { max-height: 42vh; }
        }
      </style>
      <div class="voidrun-bet-layout">
        <div class="voidrun-panel">
          <div class="voidrun-game-area">
            <div class="voidrun-preview-wrap voidrun-board-rows-inpanel" id="voidrun-game-grid"></div>
          </div>
          <div id="voidrun-controls"></div>
        </div>
        <div class="voidrun-leaderboard">${leaderboardHtml}</div>
      </div>
    `;
  }

  /** Layout for last game result (won case): simple panel with result HTML + leaderboard. */
  getLastGameResultLayoutHtml(leaderboardHtml, resultHtml) {
    return `
      <style>
        .voidrun-bet-layout { display: flex; gap: 20px; padding: 16px 20px; flex-wrap: wrap; align-items: flex-start; justify-content: flex-start; max-height: calc(100vh - 140px); min-height: 280px; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; }
        .voidrun-panel { flex: 1 1 420px; min-width: 280px; max-width: 100%; max-height: 100%; overflow-y: auto; overflow-x: hidden; display: block; min-height: 0; -webkit-overflow-scrolling: touch; }
        .voidrun-game-area { min-width: 0; min-height: 120px; display: flex; flex-direction: column; overflow: visible; }
        .voidrun-result-inpanel { text-align: center; padding: 16px; margin-bottom: 12px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; }
        .voidrun-result-inpanel.lost { background: rgba(255,80,80,0.1); border-color: rgba(255,80,80,0.35); }
        .voidrun-result-inpanel h3 { margin: 0 0 8px 0; font-size: 16px; }
        .voidrun-result-inpanel.won h3 { color: #00ff64; }
        .voidrun-result-inpanel.lost h3 { color: #ff6b6b; }
        .voidrun-btn-new-inpanel { width: 100%; padding: 12px 18px; margin-top: 10px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
        .voidrun-btn-new-inpanel:hover { background: #33ff88; }
        /* Leaderboard: see styles/leaderboard.css (global) */
        @media (max-width: 768px) {
          .voidrun-bet-layout { flex-direction: column; gap: 12px; padding: 10px 10px; max-height: none; overflow-y: visible; }
          .voidrun-panel { flex: 1 1 auto; min-width: 0; max-height: none; overflow: visible; }
          .voidrun-game-area { overflow: visible; }
        }
      </style>
      <div class="voidrun-bet-layout">
        <div class="voidrun-panel">
          <div class="voidrun-game-area">${resultHtml}</div>
        </div>
        <div class="voidrun-leaderboard">${leaderboardHtml}</div>
      </div>
    `;
  }

  /** Inject styles for last-game-lost view (elimination warning + result panel + New Void Run button). */
  injectLastGameResultStyles() {
    if (!this.modal?.bodyEl) return;
    const existing = this.modal.bodyEl.querySelector('#voidrun-lastgame-result-styles');
    if (existing) return;
    const style = document.createElement('style');
    style.id = 'voidrun-lastgame-result-styles';
    style.textContent = `
      .voidrun-lastgame-eliminated { display: flex; align-items: center; gap: 10px; padding: 12px 16px; margin-bottom: 12px; background: rgba(255,80,80,0.15); border: 1px solid rgba(255,80,80,0.5); border-radius: 10px; color: #ff8a8a; font-size: 14px; }
      .voidrun-lastgame-eliminated-icon { font-size: 20px; }
      .voidrun-lastgame-won { display: flex; align-items: center; gap: 10px; padding: 12px 16px; margin-bottom: 12px; background: rgba(255,170,0,0.15); border: 1px solid rgba(255,170,0,0.5); border-radius: 10px; color: #ffcc44; font-size: 14px; }
      .voidrun-lastgame-won-icon { font-size: 20px; }
      .voidrun-result-inpanel--compact { padding: 12px 16px; margin-bottom: 0; margin-top: 0; text-align: center; border-radius: 10px; }
      .voidrun-result-inpanel--compact.lost { background: rgba(255,80,80,0.08); border: 1px solid rgba(255,80,80,0.3); }
      .voidrun-result-inpanel--compact.won { background: rgba(255,170,0,0.08); border: 1px solid rgba(255,170,0,0.3); }
      .voidrun-btn-new-inpanel { width: 100%; padding: 14px 20px; margin-top: 0; background: linear-gradient(135deg, #00ff64 0%, #00cc50 100%); color: #000; border: none; border-radius: 10px; font-weight: 700; cursor: pointer; font-size: 15px; text-transform: uppercase; letter-spacing: 0.06em; transition: background 0.2s, transform 0.15s, box-shadow 0.2s; box-shadow: 0 4px 16px rgba(0,255,100,0.35); }
      .voidrun-btn-new-inpanel:hover { background: linear-gradient(135deg, #33ff88 0%, #00ff64 100%); transform: translateY(-1px); box-shadow: 0 6px 20px rgba(0,255,100,0.45); }
      .voidrun-btn-share-inpanel { width: 100%; padding: 12px 18px; margin-top: 8px; background: rgba(0,255,204,0.2); color: #00ffcc; border: 1px solid rgba(0,255,204,0.5); border-radius: 10px; font-weight: 600; cursor: pointer; font-size: 14px; transition: background 0.2s, box-shadow 0.2s; }
      .voidrun-btn-share-inpanel:hover { background: rgba(0,255,204,0.3); box-shadow: 0 0 16px rgba(0,255,204,0.25); }
    `;
    this.modal.bodyEl.appendChild(style);
  }

  /** Build board rows HTML (row 0 at bottom; user can scroll up to see top row). */
  buildBoardRowsHtml(gameData, gameState) {
    const gameConfig = typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig;
    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : (gameConfig.rows || []);
    const currentRowIndex = gameState.currentRow;
    const revealedRows = this.revealedRows instanceof Map ? this.revealedRows : new Map();
    const isGameOverLost = !!this.isGameOverLost;
    const isGameOverWon = !!this.isGameOverWon;
    const isGameOver = isGameOverLost || isGameOverWon;
    const lostAtRow = this.lostAtRow;
    const lostAtTile = this.lostAtTile;
    const selectedTile = this.selectedTile;
    const rowsReversed = [...rows].map((row, i) => ({ row, rowIdx: i })).reverse();

    // For won games, highlight the last played row (currentRow - 1) instead of the next unplayed row
    const displayRow = isGameOverWon ? Math.max(0, currentRowIndex - 1) : currentRowIndex;
    const activeRowIndex = isGameOverLost ? (lostAtRow != null ? lostAtRow : currentRowIndex) : displayRow;

    return rowsReversed.map(({ row, rowIdx }) => {
      const isCurrent = rowIdx === activeRowIndex;
      const isPast = rowIdx < (isGameOverWon ? displayRow : currentRowIndex);
      const isFuture = rowIdx > (isGameOverWon ? displayRow : currentRowIndex);
      const rev = revealedRows.get(rowIdx);

      let rowCls = 'voidrun-board-row';
      if (isCurrent && isGameOverWon) rowCls += ' won-at';
      else if (isCurrent && isGameOverLost) rowCls += ' lost-at';
      else if (isCurrent && !isGameOver) rowCls += ' current';
      else if (isPast) rowCls += ' past';
      else if (isFuture) rowCls += ' future';
      if (isGameOver) rowCls += ' revealed';

      return `
        <div class="${rowCls}" data-row="${rowIdx}">
          <div class="voidrun-row-mult">${(row.multiplier || 0).toFixed(2)}x</div>
          <div class="voidrun-row-tiles">
            ${Array.from({ length: row.tiles }).map((_, tileIdx) => {
              const isSelected = rev?.selected === tileIdx;
              const isDeath = rev?.death === tileIdx;
              const revealed = isSelected || isDeath;
              const isHitTile = isGameOverLost && rowIdx === lostAtRow && tileIdx === lostAtTile;
              let cls = 'voidrun-tile';
              if (isSelected && !isDeath) cls += ' safe';
              else if (isDeath) cls += ' death';
              if (isHitTile) cls += ' death-hit';
              else if (isCurrent && !isGameOver) cls += ' clickable';
              else if (isPast && !isDeath) cls += ' past';
              else if (!isDeath) cls += ' future';
              const disabled = !isCurrent || isGameOver || selectedTile !== null;
              return `<button type="button" class="${cls}" data-row="${rowIdx}" data-tile="${tileIdx}" ${disabled ? 'disabled' : ''}>${revealed ? (isDeath ? '✕' : '✓') : ''}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  /**
   * Normalize bet amount from gameData to ETH (number). Handles wei string, ETH string (e.g. "1", "5"), decimal string, and fallback.
   * UI and launch pass betAmount as ETH string ("1", "5", "10"); API/resume may pass wei string (long integer).
   * @param {Object} gameData - May have betAmount or bet_amount
   * @returns {number} Bet in SOMI (ETH)
   */
  normalizeBetToEth(gameData) {
    const raw = gameData?.betAmount ?? gameData?.bet_amount;
    const fallback = parseFloat(String(this.lastBetAmount || '1')) || 1;
    let betEth = 0;
    try {
      if (typeof raw === 'string' && /^[0-9]+$/.test(raw)) {
        // Long integer string (e.g. 18+ digits) = wei; short string (e.g. "1", "5") = already in ETH
        const isWei = raw.length >= 18;
        betEth = isWei ? parseFloat(ethers.formatEther(raw)) : parseFloat(raw);
      } else if (typeof raw === 'number' && Number.isFinite(raw)) {
        betEth = raw;
      } else {
        betEth = parseFloat(String(raw ?? '').replace(/,/g, '.'));
      }
    } catch (e) {
      betEth = 0;
    }
    if (!Number.isFinite(betEth) || betEth <= 0) return fallback;
    return betEth;
  }

  /** Payout in SOMI = bet × multiplier. Ensures display is never 0 when multiplier is valid. */
  getPayoutSomi(gameData, gameState, rows) {
    const currentRowIndex = gameState.currentRow;
    const cashOutMultiplier = currentRowIndex === 0 ? 1.0 : (rows[currentRowIndex - 1]?.multiplier ?? 1);
    const betEth = this.normalizeBetToEth(gameData);
    const payout = betEth * cashOutMultiplier;
    return { betEth, cashOutMultiplier, payoutSomi: payout > 0 ? payout : betEth * cashOutMultiplier };
  }

  /** Format payout SOMI for display (bet × multiplier). */
  formatPayoutSomi(payoutSomi) {
    if (!Number.isFinite(payoutSomi) || payoutSomi < 0) return '0.00';
    return payoutSomi >= 0.01 ? payoutSomi.toFixed(2) : payoutSomi >= 0.0001 ? payoutSomi.toFixed(4) : payoutSomi.toFixed(6);
  }

  /** Build controls HTML for in-panel (playing / won / lost). */
  buildPanelControlsHtml(gameData, gameState, allowNew = true) {
    const gameConfig = typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig;
    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : (gameConfig.rows || []);
    const { cashOutMultiplier, payoutSomi } = this.getPayoutSomi(gameData, gameState, rows);
    const currentRowIndex = gameState.currentRow;
    const isFirstStep = currentRowIndex === 0;
    const isGameOverWon = !!this.isGameOverWon;
    const isGameOverLost = !!this.isGameOverLost;

    if (isGameOverWon) {
      const payoutText = this.formatPayoutSomi(payoutSomi);
      return `
        <div class="voidrun-lastgame-won" role="alert">
          <span class="voidrun-lastgame-won-icon">🏆</span>
          <strong>VoidRun Victory!</strong> — Cashed out at ${cashOutMultiplier.toFixed(2)}x · ${payoutText} SOMI
        </div>
        <div class="voidrun-result-inpanel won voidrun-result-inpanel--compact">
          ${allowNew ? `<button type="button" class="voidrun-btn-new-inpanel" data-action="voidrun-new">New Void Run</button>` : ''}
          <button type="button" class="voidrun-btn-share-inpanel" data-action="voidrun-share-win">Share win</button>
          ${!allowNew ? `<div style="opacity:0.9;color:rgba(255,255,255,0.8);font-size:13px;">Previous game</div>` : ''}
        </div>
      `;
    }
    if (isGameOverLost) {
      return `
        <div class="voidrun-result-inpanel lost">
          <h3>Void Collapse</h3>
          <p>You hit the void tile. All death tiles are shown above.</p>
          ${allowNew ? `<button type="button" class="voidrun-btn-new-inpanel" data-action="voidrun-new-after-lose">New Void Run</button>` : `<div style="opacity:0.9;color:rgba(255,255,255,0.8);font-size:13px;">Previous game</div>`}
        </div>
      `;
    }
    const payoutText = this.formatPayoutSomi(payoutSomi);
    return `
      <div id="voidrun-board-msg" class="voidrun-msg" style="display: none;"></div>
      <div class="voidrun-cashout-section">
        <div class="voidrun-payout-display">${cashOutMultiplier.toFixed(2)}x · ${payoutText} SOMI</div>
        <button type="button" class="voidrun-cashout ${isFirstStep ? 'voidrun-cashout--disabled' : ''}" id="voidrun-cashout-btn" ${this.cashingOut || isFirstStep ? 'disabled' : ''}>CASH OUT</button>
      </div>
    `;
  }

  /**
   * Open the win share popup with current/last won game data. Called when user clicks "Share win".
   */
  async showShareWinPopup() {
    const last = this.lastWonGame;
    if (!last) return;
    const { gameData, gameState } = last;
    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : [];
    const { cashOutMultiplier, payoutSomi } = this.getPayoutSomi(gameData, gameState, rows);
    const investedSomi = parseFloat(gameData.betAmount || 0);
    const profitSomi = payoutSomi - investedSomi;
    const addr = this.modal?.walletAddress || '';
    const primaryDomain = addr ? (await domainService.getPrimaryDomain(addr).catch(() => '')) : '';
    const username = primaryDomain ? `${String(primaryDomain).trim()}.somi` : (addr ? `@${addr.slice(0, 6)}...${addr.slice(-4)}` : '@player');
    getWinSharePopup().show({
      gameName: 'Void Run',
      profitSomi,
      investedSomi,
      totalWonSomi: payoutSomi,
      positionText: `${cashOutMultiplier.toFixed(2)}x`,
      username
    });
  }

  /** Show Death Fun–style death overlay (skull + VOID COLLAPSE), auto-remove after 2.2s. Uses fixed positioning so it is always visible above modal content. */
  showDeathAnimation() {
    const body = this.modal?.bodyEl;
    if (!body) return;
    const overlay = document.createElement('div');
    overlay.className = 'voidrun-death-overlay voidrun-death-overlay--fixed';
    overlay.innerHTML = '<div class="voidrun-death-skull">💀</div><div class="voidrun-death-text">VOID COLLAPSE</div>';
    body.appendChild(overlay);
    setTimeout(() => {
      if (overlay.parentNode) overlay.remove();
    }, 2200);
  }

  /** Switch to playing state in the same panel (no new screen). */
  switchToPlayingInPlace(gameData, gameState) {
    this.voidrunGameData = gameData;
    this.voidrunGameState = gameState;
    this.isGameOverWon = false;
    this.isGameOverLost = false;
    this.revealedRows = new Map();
    this.lostAtRow = null;
    this.lostAtTile = null;
    this.selectedTile = null;

    const gameGrid = this.modal.bodyEl.querySelector('#voidrun-game-grid');
    const controlsWrap = this.modal.bodyEl.querySelector('#voidrun-controls');
    if (!gameGrid || !controlsWrap) {
      this.showBoard(gameData, gameState);
      return;
    }

    // Remove bet panel elements that are siblings of the game grid
    this.modal.bodyEl.querySelector('.voidrun-bet-section')?.remove();
    this.modal.bodyEl.querySelector('.voidrun-actions')?.remove();
    this.modal.bodyEl.querySelector('.voidrun-shuffle-row')?.remove();
    const msgEl = this.modal.bodyEl.querySelector('#voidrun-message');
    if (msgEl) { msgEl.style.display = 'none'; }

    const rowsHtml = this.buildBoardRowsHtml(gameData, gameState);
    gameGrid.id = 'voidrun-board-rows';
    gameGrid.className = 'voidrun-board-rows-inpanel';
    gameGrid.innerHTML = rowsHtml;

    controlsWrap.innerHTML = this.buildPanelControlsHtml(gameData, gameState);

    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : (typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig).rows || [];
    this.attachBoardListenersInPanel(gameData, gameState, rows);

    const container = this.modal.bodyEl.querySelector('#voidrun-board-rows');
    const currentRowIndex = gameState.currentRow;
    if (container && rows.length > 0) {
      const runScroll = () => applyBoardScroll(container, currentRowIndex, rows.length);
      runScroll();
      requestAnimationFrame(runScroll);
      setTimeout(runScroll, 0);
      setTimeout(runScroll, 120);
    }
  }

  /**
   * Refresh the Void Run leaderboard (e.g. after game ends so user sees updated rank and net profit).
   * No-op if leaderboard elements are not in the current view.
   */
  refreshVoidRunLeaderboard() {
    const leaderboardListEl = this.modal?.bodyEl?.querySelector('#voidrun-leaderboard-list');
    const lbRangeEl = this.modal?.bodyEl?.querySelector('#voidrun-lb-range');
    if (!leaderboardListEl) return;
    const activeTab = this.modal.bodyEl.querySelector('.voidrun-lb-tab.active');
    const period = (activeTab?.dataset?.lbPeriod) || 'all';
    loadLeaderboardInto(leaderboardListEl, lbRangeEl || null, period);
  }

  /** Re-render board and controls in place (after tile click, cashout, lose, shuffle). @param {string} [message] - optional message to show in #voidrun-board-msg after render */
  renderBoardInPlace(message = '') {
    const gameData = this.voidrunGameData;
    const gameState = this.voidrunGameState;
    if (!gameData || !gameState) return;

    const controlsWrap = this.modal.bodyEl.querySelector('#voidrun-controls');
    const boardRowsEl = this.modal.bodyEl.querySelector('#voidrun-board-rows');
    if (!controlsWrap || !boardRowsEl) {
      this.showBoard(gameData, gameState);
      return;
    }

    const rowsHtml = this.buildBoardRowsHtml(gameData, gameState);
    boardRowsEl.innerHTML = rowsHtml;
    controlsWrap.innerHTML = this.buildPanelControlsHtml(gameData, gameState);

    if (message) {
      const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
      if (msgEl) {
        msgEl.textContent = message;
        msgEl.style.display = 'block';
      }
    }

    const gameConfig = typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig;
    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : (gameConfig.rows || []);
    this.attachBoardListenersInPanel(gameData, gameState, rows);

    // Ensure victory/lost panel buttons (New Void Run, Share win) have correct styles when shown in-place
    if (this.isGameOverWon || this.isGameOverLost) {
      this.injectLastGameResultStyles();
    }

    if (boardRowsEl && rows.length > 0) {
      const currentRowIndex = gameState.currentRow;
      const runScroll = () => applyBoardScroll(boardRowsEl, currentRowIndex, rows.length);
      runScroll();
      requestAnimationFrame(runScroll);
      setTimeout(runScroll, 50);
    }
  }

  /** Attach tile click, cashout, shuffle, new-game listeners when in panel. */
  attachBoardListenersInPanel(gameData, gameState, rows) {
    const walletAddress = gameData._playerAddress || this.modal.walletAddress;

    this.modal.bodyEl.querySelector('[data-action="voidrun-new"]')?.addEventListener('click', () => {
      this.isGameOverWon = false;
      this.revealedRows = new Map();
      this.showBetPanel();
    });
    this.modal.bodyEl.querySelector('[data-action="voidrun-new-after-lose"]')?.addEventListener('click', () => {
      this.isGameOverLost = false;
      this.lostAtRow = null;
      this.lostAtTile = null;
      this.revealedRows = new Map();
      this.showBetPanel();
    });
    const cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn && !this.cashingOut) {
      cashoutBtn.addEventListener('click', () => this.doCashOut(gameData, gameState, rows, walletAddress));
    }

    this.modal.bodyEl.querySelectorAll('.voidrun-tile.clickable').forEach(btn => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        const rowIdx = parseInt(btn.dataset.row, 10);
        const tileIdx = parseInt(btn.dataset.tile, 10);
        this.onTileClick(gameData, gameState, rows, rowIdx, tileIdx, walletAddress);
      });
    });
  }

  showBoard(gameData, gameState) {
    this.voidrunGameData = gameData;
    this.voidrunGameState = gameState;
    const walletAddress = gameData._playerAddress || this.modal.walletAddress;
    const gameConfig = typeof gameData.gameConfig === 'string' ? JSON.parse(gameData.gameConfig) : gameData.gameConfig;
    const rows = (gameData.rows && gameData.rows.length) ? gameData.rows : (gameConfig.rows || []);
    const { cashOutMultiplier, payoutSomi } = this.getPayoutSomi(gameData, gameState, rows);
    const currentRowIndex = gameState.currentRow;
    const isFirstStep = currentRowIndex === 0;
    const revealedRows = this.revealedRows instanceof Map ? this.revealedRows : new Map();
    const isGameOverLost = !!this.isGameOverLost;
    const isGameOverWon = !!this.isGameOverWon;
    const isGameOver = isGameOverLost || isGameOverWon;
    const lostAtRow = this.lostAtRow;
    const lostAtTile = this.lostAtTile;
    const selectedTile = this.selectedTile;

    const displayRow = isGameOverWon ? Math.max(0, currentRowIndex - 1) : currentRowIndex;
    const activeRowIndex = isGameOverLost ? (lostAtRow != null ? lostAtRow : currentRowIndex) : displayRow;
    const rowsReversed = [...rows].map((row, i) => ({ row, rowIdx: i })).reverse();
    const rowsHtml = rowsReversed.map(({ row, rowIdx }) => {
      const isCurrent = rowIdx === activeRowIndex;
      const isPast = rowIdx < (isGameOverWon ? displayRow : currentRowIndex);
      const isFuture = rowIdx > (isGameOverWon ? displayRow : currentRowIndex);
      const rev = revealedRows.get(rowIdx);

      let rowCls = 'voidrun-board-row';
      if (isCurrent && isGameOverWon) rowCls += ' won-at';
      else if (isCurrent && isGameOverLost) rowCls += ' lost-at';
      else if (isCurrent && !isGameOver) rowCls += ' current';
      else if (isPast) rowCls += ' past';
      else if (isFuture) rowCls += ' future';
      if (isGameOver) rowCls += ' revealed';

      return `
        <div class="${rowCls}" data-row="${rowIdx}">
          <div class="voidrun-row-mult">${(row.multiplier || 0).toFixed(2)}x</div>
          <div class="voidrun-row-tiles">
            ${Array.from({ length: row.tiles }).map((_, tileIdx) => {
              const isSelected = rev?.selected === tileIdx;
              const isDeath = rev?.death === tileIdx;
              const revealed = isSelected || isDeath;
              const isHitTile = isGameOverLost && rowIdx === lostAtRow && tileIdx === lostAtTile;
              let cls = 'voidrun-tile';
              if (isSelected && !isDeath) cls += ' safe';
              else if (isDeath) cls += ' death';
              if (isHitTile) cls += ' death-hit';
              else if (isCurrent && !isGameOver) cls += ' clickable';
              else if (isPast && !isDeath) cls += ' past';
              else if (!isDeath) cls += ' future';
              const disabled = !isCurrent || isGameOver || selectedTile !== null;
              return `<button type="button" class="${cls}" data-row="${rowIdx}" data-tile="${tileIdx}" ${disabled ? 'disabled' : ''}>${revealed ? (isDeath ? '✕' : '✓') : ''}</button>`;
            }).join('')}
          </div>
        </div>
      `;
    }).join('');

    this.modal.setContent(`
      <style>
        .voidrun-board { padding: 16px 20px; text-align: center; display: flex; flex-direction: column; align-items: center; width: 100%; min-width: 0; box-sizing: border-box; }
        #voidrun-board-rows { display: flex; flex-direction: column; gap: 6px; max-height: 58vh; min-height: 260px; overflow-x: hidden; overflow-y: auto; padding: 10px 12px; align-items: stretch; width: 100%; max-width: 100%; box-sizing: border-box; background: linear-gradient(180deg, rgba(12,14,18,0.97) 0%, rgba(8,10,12,0.98) 100%); border: 1px solid rgba(0,255,100,0.2); border-radius: 14px; }
        .voidrun-board-row { display: flex; align-items: center; justify-content: flex-start; gap: 4px; width: 100%; min-width: 0; padding: 8px 10px; margin-bottom: 0; border-radius: 10px; border: 2px solid rgba(255,255,255,0.12); background: rgba(30,35,42,0.8); transition: background 0.2s, border-color 0.2s, box-shadow 0.2s; box-sizing: border-box; }
        .voidrun-board-row.current { background: rgba(0,255,100,0.18); border-color: #00ff64; box-shadow: 0 0 24px rgba(0,255,100,0.3), inset 0 0 24px rgba(0,255,100,0.06); }
        .voidrun-board-row.won-at { background: rgba(255,170,0,0.15); border-color: #ffaa00; box-shadow: 0 0 16px rgba(255,170,0,0.2); }
        .voidrun-board-row.lost-at { background: rgba(255,80,80,0.15); border-color: #ff5050; box-shadow: 0 0 16px rgba(255,80,80,0.2); }
        .voidrun-board-row.past { background: rgba(50,58,68,0.7); border-color: rgba(255,255,255,0.2); }
        .voidrun-board-row.future { opacity: 0.55; border-color: rgba(255,255,255,0.08); background: rgba(25,28,34,0.7); }
        .voidrun-row-mult { width: 52px; min-width: 44px; flex-shrink: 0; text-align: left; font-weight: 700; font-size: 14px; font-variant-numeric: tabular-nums; }
        .voidrun-board-row.current .voidrun-row-mult { color: #00ff64; text-shadow: 0 0 10px rgba(0,255,100,0.6); }
        .voidrun-board-row.won-at .voidrun-row-mult { color: #ffaa00; text-shadow: 0 0 8px rgba(255,170,0,0.5); }
        .voidrun-board-row.lost-at .voidrun-row-mult { color: #ff5050; text-shadow: 0 0 8px rgba(255,80,80,0.5); }
        .voidrun-board-row.past .voidrun-row-mult { color: rgba(255,255,255,0.9); }
        .voidrun-board-row.future .voidrun-row-mult { color: rgba(255,255,255,0.45); }
        .voidrun-row-tiles { display: flex; gap: 6px; flex-wrap: nowrap; justify-content: center; align-items: center; min-width: 0; flex: 1; overflow: hidden; }
        .voidrun-tile { flex: 0 1 46px; height: 46px; min-width: 28px; min-height: 28px; border-radius: 10px; border: 2px solid rgba(255,255,255,0.25); background: rgba(45,50,58,0.95); color: #fff; font-size: 18px; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.15s; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08); aspect-ratio: 1; }
        .voidrun-tile.clickable { border-color: #00ff64; background: rgba(0,255,100,0.2); box-shadow: 0 0 12px rgba(0,255,100,0.4), inset 0 0 0 1px rgba(0,255,100,0.3); }
        .voidrun-tile.clickable:hover { background: rgba(0,255,100,0.4); border-color: #00ff64; box-shadow: 0 0 18px rgba(0,255,100,0.5); transform: scale(1.06); }
        .voidrun-tile.safe { background: rgba(0,255,100,0.5); border-color: #00ff64; box-shadow: 0 0 10px rgba(0,255,100,0.4); }
        .voidrun-tile.death { background: rgba(255,80,80,0.6); border-color: #ff5050; box-shadow: 0 0 10px rgba(255,80,80,0.4); }
        .voidrun-tile.death-hit { border-width: 3px; border-color: #ff2222; box-shadow: 0 0 16px rgba(255,50,50,0.8); background: rgba(255,60,60,0.85); }
        .voidrun-tile.past { opacity: 0.95; border-color: rgba(255,255,255,0.45); background: rgba(70,75,80,0.7); }
        .voidrun-tile.future { opacity: 0.55; border-color: rgba(255,255,255,0.25); background: rgba(40,45,50,0.6); }
        .voidrun-tile:disabled { cursor: not-allowed; }
        .voidrun-cashout-section { margin-top: 16px; padding: 16px 20px; background: rgba(0,255,100,0.1); border: 1px solid rgba(0,255,100,0.35); border-radius: 10px; text-align: center; width: 100%; max-width: 340px; box-sizing: border-box; }
        .voidrun-payout-display { font-size: 20px; font-weight: bold; color: #00ff64; margin-bottom: 12px; }
        .voidrun-payout-display span { margin: 0 6px; }
        .voidrun-cashout { width: 100%; padding: 14px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; transition: background 0.2s, opacity 0.2s; }
        .voidrun-cashout:hover:not(:disabled):not(.voidrun-cashout--disabled) { background: #33ff88; }
        .voidrun-cashout:disabled, .voidrun-cashout.voidrun-cashout--disabled { background: rgba(120,120,120,0.5); color: rgba(255,255,255,0.7); cursor: not-allowed; }
        @keyframes pulse-cashout { 0%, 100% { box-shadow: 0 0 10px rgba(0,255,100,0.3); } 50% { box-shadow: 0 0 25px rgba(0,255,100,0.6); } }
        .voidrun-result { text-align: center; padding: 24px; }
        .voidrun-result h3 { color: #00ff64; margin-bottom: 12px; }
        .voidrun-result.lost h3 { color: #ff6b6b; }
        .voidrun-result button { margin-top: 12px; padding: 10px 20px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; }
        .voidrun-result-note { font-size: 11px; color: rgba(255,255,255,0.65); margin-top: 8px; max-width: 280px; margin-left: auto; margin-right: auto; }
        .voidrun-lost-footer { margin-top: 20px; padding: 20px; background: rgba(255,80,80,0.1); border: 1px solid rgba(255,80,80,0.3); border-radius: 10px; text-align: center; }
        .voidrun-lost-title { color: #ff6b6b; font-weight: 700; font-size: 16px; margin: 0 0 8px 0; }
        .voidrun-lost-note { color: rgba(255,255,255,0.7); font-size: 12px; margin: 0 0 16px 0; }
        .voidrun-btn-new { padding: 12px 24px; background: #00ff64; color: #000; border: none; border-radius: 8px; font-weight: bold; cursor: pointer; font-size: 14px; }
        .voidrun-btn-new:hover { background: #33ff88; }
        .voidrun-msg { color: #ff6b6b; font-size: 12px; margin-top: 8px; text-align: center; }
        @media (max-width: 768px) {
          .voidrun-board { padding: 10px 8px; }
          #voidrun-board-rows { max-height: 42vh; }
          .voidrun-tile { flex: 0 1 36px; height: 36px; min-width: 22px; min-height: 22px; font-size: 14px; }
          .voidrun-board-row { padding: 5px 6px; gap: 3px; }
          .voidrun-row-mult { width: 38px; min-width: 32px; font-size: 12px; }
          .voidrun-row-tiles { gap: 4px; }
          .voidrun-cashout-section { max-width: 100%; padding: 10px 12px; }
          .voidrun-payout-display { font-size: 16px; }
        }
      </style>
      <div class="voidrun-board">
        ${isGameOverWon ? `
          <div class="voidrun-result">
            <h3>VoidRun Victory!</h3>
            <p>You cashed out at <strong>${cashOutMultiplier.toFixed(2)}x</strong></p>
            <p class="voidrun-result-note">Winnings have been sent to your wallet.</p>
            <button type="button" data-action="voidrun-new">New VoidRun</button>
          </div>
        ` : isGameOverLost ? `
          <div id="voidrun-board-rows">${rowsHtml}</div>
          <div class="voidrun-lost-footer">
            <p class="voidrun-lost-title">Void Collapse</p>
            <p class="voidrun-lost-note">You hit the void tile (marked in red). All death tiles are shown above.</p>
            <button type="button" class="voidrun-btn-new" data-action="voidrun-new-after-lose" id="voidrun-new-after-lose-btn">New Void Run</button>
          </div>
        ` : `
          <div id="voidrun-board-rows">${rowsHtml}</div>
          <div id="voidrun-board-msg" class="voidrun-msg" style="display: none;"></div>
          <div class="voidrun-cashout-section">
          <div class="voidrun-payout-display">${cashOutMultiplier.toFixed(2)}x <span>·</span> ${this.formatPayoutSomi(payoutSomi)} SOMI</div>
            <button type="button" class="voidrun-cashout ${isFirstStep ? 'voidrun-cashout--disabled' : ''}" id="voidrun-cashout-btn" ${this.cashingOut || isFirstStep ? 'disabled' : ''}>CASH OUT</button>
          </div>
        `}
      </div>
    `);

    this.modal.setTitle('Void Run');
    this.modal.setHeaderBack(true, () => this.backToGameHouse());
    this.modal.setModalClass('modal--voidrun', true);

    const rowsContainer = this.modal.bodyEl.querySelector('#voidrun-board-rows');
    if (rowsContainer && rows.length > 0) {
      const runScroll = () => applyBoardScroll(rowsContainer, currentRowIndex, rows.length);
      runScroll();
      requestAnimationFrame(runScroll);
      setTimeout(runScroll, 100);
    }

    this.modal.bodyEl.querySelector('[data-action="voidrun-new"]')?.addEventListener('click', () => {
      this.isGameOverWon = false;
      this.revealedRows = new Map();
      this.showBetPanel();
    });

    const newAfterLoseBtn = this.modal.bodyEl.querySelector('#voidrun-new-after-lose-btn');
    if (newAfterLoseBtn) {
      newAfterLoseBtn.addEventListener('click', () => {
        this.isGameOverLost = false;
        this.lostAtRow = null;
        this.lostAtTile = null;
        this.revealedRows = new Map();
        this.showBetPanel();
      });
    }

    const cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn && !this.cashingOut) {
      cashoutBtn.addEventListener('click', () => this.doCashOut(gameData, gameState, rows, walletAddress));
    }

    const data = this.voidrunGameData;
    const state = this.voidrunGameState;
    this.modal.bodyEl.querySelectorAll('.voidrun-tile.clickable').forEach(btn => {
      if (btn.disabled) return;
      btn.addEventListener('click', () => {
        const rowIdx = parseInt(btn.dataset.row, 10);
        const tileIdx = parseInt(btn.dataset.tile, 10);
        this.onTileClick(data, state, rows, rowIdx, tileIdx, walletAddress);
      });
    });
  }

  async onTileClick(gameData, gameState, rows, rowIdx, tileIdx, walletAddress) {
    if (this.selectedTile !== null) return;
    if (this.isGameOverWon || this.isGameOverLost) return;
    this.selectedTile = { row: rowIdx, tile: tileIdx };
    const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
    const setMsg = (t) => {
      if (msgEl) { msgEl.textContent = t || ''; msgEl.style.display = t ? 'block' : 'none'; }
    };

    try {
      const playerAddr = walletAddress || gameData._playerAddress;
      if (!playerAddr) {
        setMsg('Wallet address missing. Please go back and try again.');
        this.selectedTile = null;
        return;
      }
      const result = await VoidRunService.selectTile(
        gameData.preliminaryGameId,
        Number(rowIdx),
        Number(tileIdx),
        playerAddr
      );

      if (!this.revealedRows) this.revealedRows = new Map();
      this.revealedRows.set(rowIdx, { selected: tileIdx, death: result.deathTileIndex });

      if (result.isDeathTile) {
        SoundManager.playDeathSound();
        this.showDeathAnimation();
        this.isGameOverLost = true;
        this.lostAtRow = rowIdx;
        this.lostAtTile = tileIdx;
        gameState.currentRow = rowIdx + 1;
        gameState.selectedTiles.push(tileIdx);
        this.selectedTile = null;
        // Show void collapse and red X on the hit tile immediately
        this.renderBoardInPlace();
        setMsg('Game Over');
        try {
          const loseData = await VoidRunService.lose(
            gameData.onChainGameId,
            JSON.stringify({ currentRow: gameState.currentRow, selectedTiles: gameState.selectedTiles }),
            gameData.preliminaryGameId,
            playerAddr
          );
          // Update header XP/stats from server response so puan (XP) bar updates
          ProfileService.applyGameReward(loseData);
          const deathRes = await VoidRunService.getAllDeathTiles(gameData.preliminaryGameId, playerAddr);
          if (deathRes?.deathTiles) {
            Object.entries(deathRes.deathTiles).forEach(([r, pos]) => {
              const ri = parseInt(r, 10);
              this.revealedRows.set(ri, { selected: -1, death: Number(pos) });
            });
          }
          // No on-chain TX needed for losses — backend already recorded the result
        } catch (e) {
          console.error('Lose finalization error', e);
          setMsg(e?.message || 'Finalize failed');
        }
        // XP is now granted server-side in VoidRun lose endpoint (50 XP on loss)
        NotificationManager.showXPPopup('VOID RUN', 50, '#ffaa00');
        const betEth = this.normalizeBetToEth(gameData);
        if (this.gameHandler && typeof this.gameHandler.refreshGameHouseBalanceWithDelta === 'function') {
          this.gameHandler.refreshGameHouseBalanceWithDelta(-betEth);
        }
        this.renderBoardInPlace();
        this.refreshVoidRunLeaderboard();
        return;
      }

      gameState.currentRow = rowIdx + 1;
      gameState.selectedTiles.push(tileIdx);
      this.selectedTile = null;
      SoundManager.playActionSuccessSound('game', 0.55);

      if (result.nextRowExceedsLimit) {
        this.renderBoardInPlace();
        // Force cash out — disable tiles, show warning
        this.showMaxPayoutWarning();
      } else {
        this.renderBoardInPlace();
      }
    } catch (e) {
      this.selectedTile = null;
      // Backend returns requiresCashOut when current tile would exceed limit
      if (e?.body?.requiresCashOut) {
        this.showMaxPayoutWarning();
        return;
      }
      const errMsg = isUserRejectedError(e) ? 'User rejected' : (e?.body?.error || e?.message || 'Tile selection failed');
      setMsg(errMsg);
    }
  }

  showMaxPayoutWarning() {
    // Disable all clickable tiles
    this.modal.bodyEl.querySelectorAll('.voidrun-tile.clickable').forEach(btn => {
      btn.disabled = true;
      btn.classList.remove('clickable');
      btn.style.opacity = '0.4';
      btn.style.cursor = 'not-allowed';
    });

    // Show warning banner
    const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
    if (msgEl) {
      msgEl.innerHTML = `
        <div style="background: rgba(255,180,0,0.15); border: 1px solid rgba(255,180,0,0.5); border-radius: 8px; padding: 12px; text-align: center;">
          <div style="font-size: 14px; font-weight: 700; color: #ffb400; margin-bottom: 4px;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ffb400" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" style="vertical-align: -2px; margin-right: 4px;"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            MAX PAYOUT REACHED
          </div>
          <div style="font-size: 11px; color: rgba(255,255,255,0.75); line-height: 1.4;">
            Next step would exceed the pot payout limit.<br>You must cash out your current winnings now.
          </div>
        </div>
      `;
      msgEl.style.display = 'block';
    }

    // Highlight the cash out button
    const cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn) {
      cashoutBtn.disabled = false;
      cashoutBtn.classList.remove('voidrun-cashout--disabled');
      cashoutBtn.style.animation = 'pulse-cashout 1s ease-in-out infinite';
      cashoutBtn.style.boxShadow = '0 0 20px rgba(0,255,100,0.4)';
    }
  }

  async doCashOut(gameData, gameState, rows, walletAddress) {
    if (this.isGameOverWon || this.isGameOverLost) return;
    const currentRowIndex = gameState.currentRow;
    const cashOutMultiplier = currentRowIndex === 0 ? 1.0 : (rows[currentRowIndex - 1]?.multiplier ?? 1);
    const betWei = ethers.parseEther(gameData.betAmount);
    const multiplierScaled = Math.floor(cashOutMultiplier * 10000);
    const payoutWei = (betWei * BigInt(multiplierScaled)) / 10000n;

    const gameStateJson = JSON.stringify({
      currentRow: currentRowIndex,
      selectedTiles: gameState.selectedTiles,
      multiplier: cashOutMultiplier,
    });

    this.cashingOut = true;
    let cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
    if (cashoutBtn) cashoutBtn.disabled = true;

    try {
      const cashoutData = await VoidRunService.cashout(
        gameData.onChainGameId,
        payoutWei.toString(),
        gameStateJson,
        gameData.preliminaryGameId,
        walletAddress
      );

      // Update header XP/stats from server response so puan (XP) bar updates
      ProfileService.applyGameReward(cashoutData);

      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const contract = new ethers.Contract(VOIDRUN_CONFIG.CONTRACT_ADDRESS, VOID_RUN_ABI, signer);
      await contract.cashOut(
        BigInt(gameData.onChainGameId),
        payoutWei,
        gameStateJson,
        cashoutData.gameSeed,
        BigInt(cashoutData.deadline),
        cashoutData.serverSignature
      );

      this.isGameOverWon = true;
      this.isGameOver = true;
      this.lastWonGame = { gameData: this.voidrunGameData, gameState: this.voidrunGameState };
      SoundManager.playPayoutCoinsSound(0.65);
      this.renderBoardInPlace();
      // XP is now granted server-side in VoidRun cashout endpoint (100 XP on win)
      NotificationManager.showXPPopup('VOID RUN WIN', 100, '#ffaa00');
      const profitSomi = Number(ethers.formatEther(payoutWei - betWei));
      if (this.gameHandler && typeof this.gameHandler.refreshGameHouseBalanceWithDelta === 'function') {
        this.gameHandler.refreshGameHouseBalanceWithDelta(profitSomi);
      }
      this.refreshVoidRunLeaderboard();
    } catch (e) {
      console.error('Cash out error:', e);
      const msgEl = this.modal.bodyEl.querySelector('#voidrun-board-msg');
      if (msgEl) {
        msgEl.textContent = isUserRejectedError(e) ? 'User rejected' : (e.message || 'Cash out failed');
        msgEl.style.display = 'block';
      }
      cashoutBtn = this.modal.bodyEl.querySelector('#voidrun-cashout-btn');
      if (cashoutBtn) cashoutBtn.disabled = false;
    }
    this.cashingOut = false;
  }

  async backToGameHouse() {
    // Return to Game House and reload the game selection (including previous games list)
    await this.gameHandler.showGameSelection();
  }
}
