/**
 * WinShareCard
 * Renders a futuristic, Twitter-ready share card for game wins (reference: Axiom-style PNL cards).
 * Used by WinSharePopup to display and capture as image.
 */

const CARD_WIDTH = 800;
const CARD_HEIGHT = 450;

/**
 * Format SOMI amount for display
 * @param {number} value
 * @returns {string}
 */
function formatSomi(value) {
  if (!Number.isFinite(value)) return '0.00';
  if (value >= 1) return value.toFixed(2);
  if (value >= 0.01) return value.toFixed(2);
  if (value >= 0.0001) return value.toFixed(4);
  return value.toFixed(6);
}

/**
 * Build HTML for the win share card (self-contained with inline styles for capture).
 * @param {Object} data
 * @param {string} data.gameName - e.g. "Coin Flip" or "Void Run"
 * @param {number} data.profitSomi - Profit in SOMI (positive)
 * @param {number} data.investedSomi - Bet amount in SOMI
 * @param {number} [data.totalWonSomi] - Total amount won (payout); if not set, uses investedSomi + profitSomi
 * @param {string} [data.positionText] - e.g. "2.50x" or "HEADS"
 * @param {number} [data.pnlPercent] - PNL percentage (optional, computed from profit/invested if not set)
 * @param {string} data.username - Display handle e.g. "@caner" or "@0x1234...abcd"
 * @param {boolean} [data.showPnl=true] - Show PNL row
 * @param {boolean} [data.showInvested=true] - Show Invested row
 * @param {boolean} [data.showResult=true] - Show Result row
 * @param {boolean} [data.showTotalWon=true] - Show total amount won (main metric)
 * @param {boolean} [data.showUsername=true] - Show username
 * @param {boolean} [data.showTagline=true] - Show tagline (domain · Play to earn)
 */
export function getWinShareCardHtml(data) {
  const {
    gameName = 'Game',
    profitSomi = 0,
    investedSomi = 0,
    totalWonSomi,
    positionText = '',
    pnlPercent,
    username = '@player',
    showPnl = true,
    showInvested = true,
    showResult = true,
    showTotalWon = true,
    showUsername = true,
    showTagline = true
  } = data;

  const totalWon = Number.isFinite(totalWonSomi) ? totalWonSomi : investedSomi + profitSomi;
  const totalWonStr = `+${formatSomi(totalWon)} SOMI`;
  const investedStr = formatSomi(investedSomi);
  const hasMultiplier = positionText && (positionText.includes('x') || positionText.includes('X'));
  const pnl = Number.isFinite(pnlPercent)
    ? pnlPercent
    : investedSomi > 0
      ? (profitSomi / investedSomi) * 100
      : 0;
  const pnlStr = `+${pnl.toFixed(1)}%`;

  const statsRows = [];
  if (showPnl) {
    statsRows.push(`
      <div class="win-share-card-stat-row">
        <span class="win-share-card-stat-label">PNL</span>
        <span class="win-share-card-stat-value win-share-card-stat-value--win">${pnlStr}</span>
      </div>`);
  }
  if (showInvested) {
    statsRows.push(`
      <div class="win-share-card-stat-row">
        <span class="win-share-card-stat-label">Invested</span>
        <span class="win-share-card-stat-value">${investedStr} SOMI</span>
      </div>`);
  }
  if (showResult) {
    statsRows.push(`
      <div class="win-share-card-stat-row">
        <span class="win-share-card-stat-label">Result</span>
        <span class="win-share-card-stat-value">${escapeHtml(positionText || '—')}</span>
      </div>`);
  }

  return `
    <div class="win-share-card" data-win-share-card style="width:${CARD_WIDTH}px;height:${CARD_HEIGHT}px;">
      <div class="win-share-card-inner">
        <div class="win-share-card-left">
          <div class="win-share-card-logo">
            <span class="win-share-card-logo-icon"></span>
            <span class="win-share-card-title">${escapeHtml(gameName.toUpperCase())}</span>
          </div>
          ${showTotalWon || positionText ? `
          <div class="win-share-card-main-row">
            ${showTotalWon ? `
            <div class="win-share-card-metric win-share-card-metric--win">
              ${totalWonStr}
            </div>` : ''}
            ${positionText ? `
            <div class="win-share-card-mult ${hasMultiplier ? 'win-share-card-mult--x' : ''}">
              ${escapeHtml(positionText)}
            </div>` : ''}
          </div>` : ''}
          ${statsRows.length ? `<div class="win-share-card-stats">${statsRows.join('')}</div>` : ''}
          ${showUsername ? `
          <div class="win-share-card-user">
            <span class="win-share-card-user-icon">◆</span>
            <span class="win-share-card-username">${escapeHtml(username)}</span>
          </div>` : ''}
          ${showTagline ? '<div class="win-share-card-tagline">somiverse.xyz</div>' : ''}
        </div>
        <div class="win-share-card-right">
          <div class="win-share-card-graphic"></div>
          <div class="win-share-card-brand">SOMIVERSE</div>
        </div>
      </div>
    </div>
  `;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * Get the card container element (must be in DOM).
 * @param {HTMLElement} container - Parent that contains the rendered card
 * @returns {HTMLElement|null}
 */
export function getCardElement(container) {
  return container?.querySelector?.('[data-win-share-card]') || null;
}

export { CARD_WIDTH, CARD_HEIGHT };
