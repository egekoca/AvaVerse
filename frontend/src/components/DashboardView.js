/**
 * SomiVerse Statistics Dashboard
 * Full-screen view at #/dashboard. Visible only to allowed wallets.
 * Period filters: Daily (24h), Weekly (7d), Monthly (30d), All time (since launch).
 */
import { getDashboardStats } from '../services/DashboardService.js';

const PERIODS = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'alltime', label: 'All time' },
];

const THEME_STORAGE_KEY = 'somiverse_dashboard_theme';

export class DashboardView {
  constructor(containerEl) {
    this.container = containerEl;
    this.period = 'monthly';
    this.data = null;
    this.theme = (typeof localStorage !== 'undefined' && localStorage.getItem(THEME_STORAGE_KEY)) || 'light';
    if (this.theme !== 'light' && this.theme !== 'dark') this.theme = 'light';
  }

  async show() {
    this.container.innerHTML = '';
    this.container.classList.remove('hidden');
    this.container.classList.add('dashboard-view');
    this.container.dataset.theme = this.theme;
    this.container.innerHTML = this.getSkeletonHtml();
    this.renderPeriodTabs();
    this.renderThemeToggle();
    await this.load();
  }

  setTheme(theme) {
    if (theme !== 'light' && theme !== 'dark') return;
    this.theme = theme;
    if (typeof localStorage !== 'undefined') localStorage.setItem(THEME_STORAGE_KEY, theme);
    this.container.dataset.theme = theme;
    this.renderThemeToggle();
  }

  renderThemeToggle() {
    const wrap = this.container.querySelector('.dashboard-theme-toggle');
    if (!wrap) return;
    wrap.innerHTML = `
      <span class="dashboard-theme-label">Theme</span>
      <button type="button" class="dashboard-theme-btn ${this.theme === 'light' ? 'active' : ''}" data-theme="light" aria-pressed="${this.theme === 'light'}">Light</button>
      <button type="button" class="dashboard-theme-btn ${this.theme === 'dark' ? 'active' : ''}" data-theme="dark" aria-pressed="${this.theme === 'dark'}">Dark</button>
    `;
    wrap.querySelectorAll('.dashboard-theme-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.setTheme(btn.dataset.theme));
    });
  }

  getSkeletonHtml() {
    return `
      <div class="dashboard-header">
        <a href="#" class="dashboard-back" id="dashboard-back" aria-label="Back to game">← Back</a>
        <div class="dashboard-header-center">
          <h1 class="dashboard-title">SomiVerse Statistics</h1>
          <p class="dashboard-subtitle" id="dashboard-subtitle">—</p>
        </div>
        <div class="dashboard-header-spacer dashboard-theme-toggle"></div>
      </div>
      <div class="dashboard-tabs-wrap">
        <div class="dashboard-tabs" id="dashboard-tabs"></div>
      </div>
      <div class="dashboard-loading" id="dashboard-loading">Loading…</div>
      <div class="dashboard-content hidden" id="dashboard-content"></div>
    `;
  }

  renderPeriodTabs() {
    const tabsEl = this.container.querySelector('#dashboard-tabs');
    if (!tabsEl) return;
    tabsEl.innerHTML = PERIODS.map(
      (p) =>
        `<button type="button" class="dashboard-tab ${p.id === this.period ? 'active' : ''}" data-period="${p.id}">${p.label}</button>`
    ).join('');
    tabsEl.querySelectorAll('.dashboard-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.period = btn.dataset.period;
        this.container.querySelectorAll('.dashboard-tab').forEach((t) => t.classList.remove('active'));
        btn.classList.add('active');
        this.load();
      });
    });

    const back = this.container.querySelector('#dashboard-back');
    if (back) {
      back.addEventListener('click', (e) => {
        e.preventDefault();
        window.location.hash = '';
      });
    }
  }

  async load() {
    const loadingEl = this.container.querySelector('#dashboard-loading');
    const contentEl = this.container.querySelector('#dashboard-content');
    if (loadingEl) loadingEl.classList.remove('hidden');
    if (contentEl) contentEl.classList.add('hidden');

    try {
      this.data = await getDashboardStats(this.period);
      if (loadingEl) loadingEl.classList.add('hidden');
      const subtitleEl = this.container.querySelector('#dashboard-subtitle');
      if (subtitleEl && this.data?.sinceLabel) subtitleEl.textContent = this.data.sinceLabel;
      if (contentEl) {
        contentEl.classList.remove('hidden');
        contentEl.innerHTML = this.renderContent();
        this.attachChartTooltips(contentEl);
      }
    } catch (e) {
      if (loadingEl) {
        loadingEl.textContent = 'Failed to load stats';
        loadingEl.classList.remove('hidden');
      }
      if (contentEl) contentEl.classList.add('hidden');
    }
  }

  renderContent() {
    if (!this.data || !this.data.summary) return '<p>No data</p>';
    const s = this.data.summary;
    const formatNum = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n));

    const appTxTotal = (s.txTotal ?? 0) + (s.voidRunWins ?? 0) + (s.coinflipWins ?? 0);
    const coinflipLosses = Math.max(0, (s.coinflipGamesResolved ?? 0) - (s.coinflipWins ?? 0));

    let cardsHtml = `
      <div class="dashboard-cards">
        <div class="dashboard-card dashboard-card--users">
          <div class="dashboard-card-label">Total Users</div>
          <div class="dashboard-card-value">${formatNum(s.usersTotal)}</div>
        </div>
        <div class="dashboard-card dashboard-card--tx">
          <div class="dashboard-card-label">App TX</div>
          <div class="dashboard-card-value">${formatNum(appTxTotal)}</div>
        </div>
        <div class="dashboard-card dashboard-card--voidrun">
          <div class="dashboard-card-label">Void Run Games</div>
          <div class="dashboard-card-value">${formatNum(s.voidRunGamesFinished)}</div>
          <div class="dashboard-card-sub">Wins: ${formatNum(s.voidRunWins)} · Losses: ${formatNum(s.voidRunLosses)}</div>
        </div>
        <div class="dashboard-card dashboard-card--coinflip">
          <div class="dashboard-card-label">Coinflip Games</div>
          <div class="dashboard-card-value">${formatNum(s.coinflipGamesResolved)}</div>
          <div class="dashboard-card-sub">Wins: ${formatNum(s.coinflipWins)} · Losses: ${formatNum(coinflipLosses)}</div>
        </div>
        <div class="dashboard-card dashboard-card--domains">
          <div class="dashboard-card-label">Domains Sold</div>
          <div class="dashboard-card-value">${formatNum(s.domainSales)}</div>
        </div>
        <div class="dashboard-card dashboard-card--costumes">
          <div class="dashboard-card-label">Costumes Sold</div>
          <div class="dashboard-card-value">${formatNum(s.costumeSalesTotal)}</div>
        </div>
        <div class="dashboard-card dashboard-card--nfts">
          <div class="dashboard-card-label">NFTs Minted</div>
          <div class="dashboard-card-value">${formatNum(s.nftsMinted ?? 0)}</div>
          <div class="dashboard-card-sub">Quest badge & activity mints</div>
        </div>
      </div>
    `;

    let tablesHtml = '';

    const costumeNames = {
      legendary: 'Astral Sovereign',
      legendary_red: 'Crimson Sovereign',
      legendary_green: 'Verdant Sovereign',
      legendary_purple: 'Violet Sovereign',
    };
    const costumeByTypeEntries = this.data.costumeByType && typeof this.data.costumeByType === 'object' ? Object.entries(this.data.costumeByType) : [];
    const costumeRows =
      costumeByTypeEntries.length > 0
        ? costumeByTypeEntries.sort((a, b) => b[1] - a[1]).map(([id, count]) => `<tr><td>${escapeHtml(costumeNames[id] || id)}</td><td>${count}</td></tr>`).join('')
        : s.costumeSalesTotal > 0
          ? `<tr><td>Total</td><td>${s.costumeSalesTotal}</td></tr>`
          : '<tr><td colspan="2" class="dashboard-table-empty">No data</td></tr>';

    const byPeriod = Array.isArray(this.data.byPeriod) ? this.data.byPeriod : [];
    const periodLabel =
      this.period === 'daily' ? 'Hour' : this.period === 'weekly' ? 'Day' : this.period === 'alltime' ? 'Week' : 'Week';
    const bucketLabel = this.period === 'daily' ? 'by hour' : this.period === 'weekly' ? 'by day' : 'by week';
    const sortedPeriods = byPeriod.slice().sort((a, b) => (a.period || '').localeCompare(b.period || ''));
    const trimmedPeriods = (() => {
      if (this.period === 'daily') return sortedPeriods;
      const CUTOFF_LABEL = '2026-03-02';
      const arr = sortedPeriods.filter((row) => !row?.period || row.period >= CUTOFF_LABEL);
      let firstIdx = 0;
      let lastIdx = arr.length - 1;
      const hasValue = (row) => {
        if (!row) return false;
        const app = (row.tx ?? 0) + (row.voidRunWins ?? 0) + (row.coinflipWins ?? 0);
        const voidFinished = row.voidRunFinished ?? 0;
        const coinflipResolved = row.coinflipResolved ?? 0;
        return app > 0 || voidFinished > 0 || coinflipResolved > 0;
      };
      while (firstIdx < arr.length && !hasValue(arr[firstIdx])) firstIdx += 1;
      while (lastIdx >= firstIdx && !hasValue(arr[lastIdx])) lastIdx -= 1;
      if (firstIdx === 0 && lastIdx === arr.length - 1) return arr;
      return arr.slice(firstIdx, lastIdx + 1);
    })();

    const appTxPerPeriod = trimmedPeriods.map(
      (row) => (row.tx ?? 0) + (row.voidRunWins ?? 0) + (row.coinflipWins ?? 0)
    );
    let cumulative = 0;
    const cumulativeTx = appTxPerPeriod.map((v) => (cumulative += v));
    const maxCumulative = cumulativeTx.length ? Math.max(1, ...cumulativeTx) : 1;
    const chartW = 400;
    const chartH = 120;
    const pad = 24;
    const plotW = chartW - pad * 2;
    const plotH = chartH - pad * 2;
    const n = cumulativeTx.length;
    const pointData =
      n > 0
        ? cumulativeTx.map((val, i) => {
            const x = pad + (n === 1 ? 0 : (i / (n - 1)) * plotW);
            const y = pad + plotH - (val / maxCumulative) * plotH;
            const label = (trimmedPeriods[i]?.period || '').slice(0, 16);
            return { x, y, val, label };
          })
        : [];
    const points = pointData.map((p) => `${p.x},${p.y}`).join(' ');
    const areaPoints =
      n > 0 ? `${pad},${pad + plotH} ${points} ${pad + (n === 1 ? 0 : plotW)},${pad + plotH}` : '';
    const markersSvg = pointData
      .map((p) => {
        const periodLabel = p.label || '';
        const valueLabel = formatNum(p.val);
        return `<g class="dashboard-line-chart-point js-chart-hover" data-period="${escapeAttr(
          periodLabel
        )}" data-value="${escapeAttr(valueLabel)}" data-unit="App TX">
          <circle cx="${p.x}" cy="${p.y}" r="3"></circle>
          <title>${escapeHtml(periodLabel)} · ${valueLabel} App TX</title>
        </g>`;
      })
      .join('');
    const maxLabels = 8;
    const labelIndices =
      n <= maxLabels
        ? trimmedPeriods.map((_, i) => i)
        : (() => {
            const step = (n - 1) / (maxLabels - 1);
            return Array.from({ length: maxLabels }, (_, j) =>
              j === maxLabels - 1 ? n - 1 : Math.round(j * step)
            );
          })();
    const lineChartHtml =
      n > 0
        ? `
      <div class="dashboard-line-chart-wrap">
        <svg class="dashboard-line-chart" viewBox="0 0 ${chartW} ${chartH}" preserveAspectRatio="xMidYMid meet" aria-label="Cumulative App TX over time">
          <defs>
            <linearGradient id="dashboard-line-gradient" x1="0" x2="0" y1="1" y2="0">
              <stop offset="0%" stop-color="rgba(180, 83, 9, 0.2)"/>
              <stop offset="100%" stop-color="rgba(180, 83, 9, 0)"/>
            </linearGradient>
          </defs>
          ${areaPoints ? `<polygon points="${areaPoints}" fill="url(#dashboard-line-gradient)"/>` : ''}
          ${points ? `<polyline points="${points}" class="dashboard-line-chart-line" fill="none"/>` : ''}
          ${markersSvg}
        </svg>
        <div class="dashboard-line-chart-xlabels">
          ${labelIndices
            .map((i) => {
              const row = trimmedPeriods[i];
              const label = (row?.period || '').slice(0, 12);
              const val = cumulativeTx[i] ?? 0;
              return `<span class="dashboard-line-chart-xlabel" style="flex: 1 1 0; min-width: 0;" title="${escapeHtml(label)} · ${formatNum(val)} App TX">${escapeHtml(label)}</span>`;
            })
            .join('')}
        </div>
      </div>`
        : `<p class="dashboard-table-empty">No period data for cumulative TX</p>`;

    const totalCostumes = costumeByTypeEntries.reduce((acc, [, c]) => acc + c, 0);
    const COSTUME_COLORS = {
      legendary: '#e8f4ff',
      legendary_red: '#ff0022',
      legendary_green: '#22ff88',
      legendary_purple: '#aa66ff',
      dragon_phoenix: '#38bdf8',
    };
    const costumePieData =
      totalCostumes > 0
        ? costumeByTypeEntries.map(([id, count]) => {
            const name = costumeNames[id] || id;
            const pct = (100 * count) / totalCostumes;
            const color = COSTUME_COLORS[id] || '#64748b';
            return { id, name, count, pct, color };
          })
        : [];
    const pieCx = 100;
    const pieCy = 100;
    const pieR = 90;
    const pieInnerR = 35;
    const pieSlicePath = (aDeg, bDeg) => {
      const rad = (d) => (d * Math.PI) / 180;
      const pt = (r, d) => ({
        x: pieCx + r * Math.cos(rad(d)),
        y: pieCy + r * Math.sin(rad(d)),
      });
      const innerA = pt(pieInnerR, aDeg);
      const outerA = pt(pieR, aDeg);
      const outerB = pt(pieR, bDeg);
      const innerB = pt(pieInnerR, bDeg);
      const large = bDeg - aDeg > 180 ? 1 : 0;
      return `M ${innerA.x} ${innerA.y} L ${outerA.x} ${outerA.y} A ${pieR} ${pieR} 0 ${large} 1 ${outerB.x} ${outerB.y} L ${innerB.x} ${innerB.y} A ${pieInnerR} ${pieInnerR} 0 ${large} 0 ${innerA.x} ${innerA.y} Z`;
    };
    let pieDeg = 0;
    const pieSlicesSvg =
      costumePieData.length > 0
        ? costumePieData
            .map((d) => {
              const startDeg = pieDeg;
              pieDeg += (d.pct / 100) * 360;
              const endDeg = pieDeg;
              const pathD = pieSlicePath(startDeg, endDeg);
              return `<g class="dashboard-pie-slice js-chart-hover" data-period="${escapeAttr(d.name)}" data-value="${escapeAttr(String(d.count))}" data-unit="sold"><path fill="${d.color}" d="${pathD}" /><title>${escapeHtml(d.name)} · ${d.count} sold</title></g>`;
            })
            .join('')
        : '';

    tablesHtml += `
      <section class="dashboard-section dashboard-section--row">
        <div class="dashboard-row dashboard-row--two">
          <div class="dashboard-row__col">
            <h2 class="dashboard-section-title">Overall activity (TX)</h2>
            <div class="dashboard-widget dashboard-line-chart-widget">
              ${lineChartHtml}
            </div>
          </div>
          <div class="dashboard-row__col">
            <h2 class="dashboard-section-title">Costume sales by type (%)</h2>
            <div class="dashboard-widget dashboard-pie-wrap">
              <div class="dashboard-pie dashboard-pie--svg">
                ${pieSlicesSvg ? `<svg class="dashboard-pie-svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${pieSlicesSvg}</svg>` : '<div class="dashboard-pie-empty">No data</div>'}
              </div>
              <ul class="dashboard-pie-legend">
                ${costumePieData.length
                  ? costumePieData
                      .map(
                        (d) =>
                          `<li title="${escapeHtml(d.name)} · ${d.count} sold">
                            <span class="dashboard-pie-legend__dot" style="background:${d.color}"></span>
                            <span class="dashboard-pie-legend__label">${escapeHtml(d.name)}</span>
                            <span class="dashboard-pie-legend__pct">${d.pct.toFixed(1)}%</span> (${d.count})
                          </li>`
                      )
                      .join('')
                  : '<li class="dashboard-table-empty">No data</li>'}
              </ul>
            </div>
          </div>
        </div>
      </section>
    `;

    const voidRunRows =
      trimmedPeriods.length > 0
        ? trimmedPeriods
        : s.voidRunGamesFinished > 0
          ? [{ period: this.data.sinceLabel || 'Period', count: s.voidRunGamesFinished }]
          : [];
    const maxVoidRun = voidRunRows.length ? Math.max(1, ...voidRunRows.map((r) => r.voidRunFinished ?? r.count ?? 0)) : 1;
    const voidRunBarsHtml =
      voidRunRows.length > 0
        ? `
          <div class="dashboard-vertical-chart">
            <div class="dashboard-vertical-chart__bars">
              ${voidRunRows
                .map((row) => {
                  const val = row.voidRunFinished ?? row.count ?? 0;
                  const height = (100 * val) / maxVoidRun;
                  const period = (row.period || '').slice(0, 16);
                  return `<div class="dashboard-vertical-chart__bar-wrap">
                    <div class="dashboard-vertical-chart__bar dashboard-vertical-chart__bar--purple js-chart-hover" style="height: ${height}%" data-period="${escapeAttr(period)}" data-value="${escapeAttr(formatNum(val))}" data-unit="games" title="${escapeHtml(period)} · ${formatNum(val)} games"></div>
                  </div>`;
                })
                .join('')}
            </div>
            <div class="dashboard-vertical-chart__labels">
              ${voidRunRows
                .map((row) => {
                  const val = row.voidRunFinished ?? row.count ?? 0;
                  return `<span class="dashboard-vertical-chart__label">
                    <span>${escapeHtml((row.period || '').slice(0, 10))}</span>
                    <span>${formatNum(val)}</span>
                  </span>`;
                })
                .join('')}
            </div>
          </div>
        `
        : '<p class="dashboard-table-empty">No data</p>';
    tablesHtml += `
      <section class="dashboard-section dashboard-section--chart">
        <h2 class="dashboard-section-title">Void Run games played (${bucketLabel})</h2>
        <div class="dashboard-widget" role="img" aria-label="Void Run games ${bucketLabel}">
          ${voidRunBarsHtml}
        </div>
      </section>
    `;

    const coinflipRows =
      trimmedPeriods.length > 0
        ? trimmedPeriods
        : s.coinflipGamesResolved > 0
          ? [{ period: this.data.sinceLabel || 'Period', count: s.coinflipGamesResolved }]
          : [];
    const maxCoinflip = coinflipRows.length ? Math.max(1, ...coinflipRows.map((r) => r.coinflipResolved ?? r.count ?? 0)) : 1;
    const coinflipBarsHtml =
      coinflipRows.length > 0
        ? `
          <div class="dashboard-vertical-chart">
            <div class="dashboard-vertical-chart__bars">
              ${coinflipRows
                .map((row) => {
                  const val = row.coinflipResolved ?? row.count ?? 0;
                  const height = (100 * val) / maxCoinflip;
                  const period = (row.period || '').slice(0, 16);
                  return `<div class="dashboard-vertical-chart__bar-wrap">
                    <div class="dashboard-vertical-chart__bar dashboard-vertical-chart__bar--blue js-chart-hover" style="height: ${height}%" data-period="${escapeAttr(period)}" data-value="${escapeAttr(formatNum(val))}" data-unit="games" title="${escapeHtml(period)} · ${formatNum(val)} games"></div>
                  </div>`;
                })
                .join('')}
            </div>
            <div class="dashboard-vertical-chart__labels">
              ${coinflipRows
                .map((row) => {
                  const val = row.coinflipResolved ?? row.count ?? 0;
                  return `<span class="dashboard-vertical-chart__label">
                    <span>${escapeHtml((row.period || '').slice(0, 10))}</span>
                    <span>${formatNum(val)}</span>
                  </span>`;
                })
                .join('')}
            </div>
          </div>
        `
        : '<p class="dashboard-table-empty">No data</p>';
    tablesHtml += `
      <section class="dashboard-section dashboard-section--chart">
        <h2 class="dashboard-section-title">Coinflip games played (${bucketLabel})</h2>
        <div class="dashboard-widget" role="img" aria-label="Coinflip games ${bucketLabel}">
          ${coinflipBarsHtml}
        </div>
      </section>
    `;

    tablesHtml += `
      <section class="dashboard-section dashboard-section--period">
        <h2 class="dashboard-section-title">By ${periodLabel}</h2>
        <div class="dashboard-table-wrap dashboard-widget">
          <table class="dashboard-table dashboard-table-wide">
            <thead>
              <tr>
                <th>${periodLabel}</th>
                <th>TX</th>
                <th>Void Run (started)</th>
                <th>Void Run (finished)</th>
                <th>Void Run Wins</th>
                <th>Coinflip (started)</th>
                <th>Coinflip (resolved)</th>
                <th>Coinflip Wins</th>
                <th>Domains</th>
                <th>Costumes</th>
              </tr>
            </thead>
            <tbody>
              ${byPeriod.length
                ? byPeriod
                    .slice()
                    .reverse()
                    .map(
                      (row) =>
                        `<tr>
                          <td>${escapeHtml(row.period)}</td>
                          <td>${row.tx}</td>
                          <td>${row.voidRunStarted}</td>
                          <td>${row.voidRunFinished}</td>
                          <td>${row.voidRunWins}</td>
                          <td>${row.coinflipStarted}</td>
                          <td>${row.coinflipResolved}</td>
                          <td>${row.coinflipWins}</td>
                          <td>${row.domains}</td>
                          <td>${row.costumes}</td>
                        </tr>`
                    )
                    .join('')
                : s.txTotal > 0 || s.voidRunGamesFinished > 0
                  ? `<tr>
                      <td>${escapeHtml(this.data.sinceLabel || 'Period')}</td>
                      <td>${s.txTotal}</td>
                      <td>${s.voidRunGamesStarted}</td>
                      <td>${s.voidRunGamesFinished}</td>
                      <td>${s.voidRunWins}</td>
                      <td>${s.coinflipGamesStarted}</td>
                      <td>${s.coinflipGamesResolved}</td>
                      <td>${s.coinflipWins}</td>
                      <td>${s.domainSales}</td>
                      <td>${s.costumeSalesTotal}</td>
                    </tr>`
                  : '<tr><td colspan="10" class="dashboard-table-empty">No data</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    return `<div class="dashboard-inner">
      <div id="dashboard-chart-tooltip" class="dashboard-chart-tooltip" aria-hidden="true"></div>
      ${cardsHtml}${tablesHtml}
    </div>`;
  }

  attachChartTooltips(container) {
    const tooltip = container.querySelector('#dashboard-chart-tooltip');

    const show = (period, value, unit) => {
      if (tooltip) {
        tooltip.textContent = unit ? `${period} · ${value} ${unit}` : `${period} · ${value}`;
        tooltip.classList.remove('hidden');
        tooltip.setAttribute('aria-hidden', 'false');
      }
    };
    const hide = () => {
      if (tooltip) {
        tooltip.classList.add('hidden');
        tooltip.setAttribute('aria-hidden', 'true');
      }
    };
    const move = (e) => {
      if (!tooltip?.classList.contains('hidden')) {
        const offset = 12;
        tooltip.style.left = `${e.pageX + offset}px`;
        tooltip.style.top = `${e.pageY + offset}px`;
      }
    };

    container.addEventListener('mouseover', (e) => {
      const el = e.target.closest('.js-chart-hover');
      if (!el) return;
      const period = el.getAttribute('data-period') || '';
      const value = el.getAttribute('data-value') || '';
      const unit = el.getAttribute('data-unit') || '';
      show(period, value, unit);
    });
    container.addEventListener('mouseout', (e) => {
      const next = e.relatedTarget;
      if (!next || !container.contains(next)) {
        hide();
        return;
      }
      if (!next.closest?.('.js-chart-hover')) hide();
    });
    container.addEventListener('mousemove', move);
  }

  hide() {
    this.container.innerHTML = '';
    this.container.classList.remove('dashboard-view');
  }
}

function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function escapeAttr(s) {
  if (s == null) return '';
  const str = String(s);
  return str
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}
