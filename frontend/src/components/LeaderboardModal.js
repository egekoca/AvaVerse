/**
 * LeaderboardModal Component
 * XP leaderboard: top 3 special design, then table; pagination 15; only top 100 ranks overall; yellow "your position" if not in top 100.
 */
import { ProfileService } from '../services/ProfileService.js';
import badgeService from '../services/BadgeService.js';

const PAGE_SIZE = 15;

export class LeaderboardModal {
  constructor() {
    this.element = null;
    this.isOpen = false;
    this.currentWallet = null;
    this.page = 1;
    this.total = 0;
    this.me = null; // { rank, fullAddress, domainName, level, xp } when not in current page
    this.loading = false;
    this.create();
  }

  create() {
    this.element = document.createElement('div');
    this.element.id = 'leaderboard-modal-overlay';
    this.element.className = 'leaderboard-modal-overlay';
    this.element.innerHTML = `
      <div class="leaderboard-modal">
        <div class="leaderboard-modal-header">
          <h2 class="leaderboard-modal-title">XP LEADERBOARD</h2>
          <button type="button" class="leaderboard-modal-close" aria-label="Close">&times;</button>
        </div>
        <div class="leaderboard-modal-body">
          <div class="leaderboard-top3 hidden" id="leaderboard-top3"></div>
          <div class="leaderboard-rest">
            <div class="leaderboard-table-wrap">
              <table class="leaderboard-table">
                <thead>
                  <tr>
                    <th class="leaderboard-th-rank">#</th>
                    <th class="leaderboard-th-player">PLAYER</th>
                    <th class="leaderboard-th-level">LEVEL</th>
                    <th class="leaderboard-th-xp">XP</th>
                  </tr>
                </thead>
                <tbody class="leaderboard-tbody"></tbody>
              </table>
            </div>
            <div class="leaderboard-me-row-wrap hidden" id="leaderboard-me-row"></div>
          </div>
          <p class="leaderboard-loading hidden">Loading...</p>
          <p class="leaderboard-empty hidden">No players yet.</p>
          <div class="leaderboard-pagination">
            <button type="button" class="leaderboard-prev" aria-label="Previous page">Prev</button>
            <span class="leaderboard-page-info"></span>
            <button type="button" class="leaderboard-next" aria-label="Next page">Next</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.element);

    this.element.querySelector('.leaderboard-modal-close').addEventListener('click', () => this.close());
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });

    this.element.querySelector('.leaderboard-prev').addEventListener('click', () => this.goPrev());
    this.element.querySelector('.leaderboard-next').addEventListener('click', () => this.goNext());
  }

  displayName(item, hasBadge = false) {
    if (!item) return '—';

    let name = '';
    if (item.domainName) {
      const domainStr = String(item.domainName).trim();
      name = domainStr.endsWith('.somi') ? domainStr : `${domainStr}.somi`;
    } else {
      const addr = item.fullAddress || item.address;
      if (addr && addr.length > 10) {
        name = `${addr.slice(0, 6)}...${addr.slice(-4)}`;
      } else {
        name = item.address || '—';
      }
    }

    // Add badge icon if player has minted Quest Badge
    if (hasBadge) {
      return `<img src="/badge.webp" class="leaderboard-badge-icon" alt="Quest Badge" /> ${name}`;
    }

    return name;
  }

  isCurrentUser(item) {
    if (!this.currentWallet) return false;
    const a = (item.fullAddress || '').toLowerCase();
    const b = (this.currentWallet || '').toLowerCase();
    return a && b && a === b;
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  renderTop3(items, badgeStatuses) {
    const top3El = this.element.querySelector('#leaderboard-top3');
    if (!top3El || items.length < 3) return;
    const first = items[0];
    const second = items[1];
    const third = items[2];

    // Helper to check badge
    const hasBadge = (item) => {
      const addr = (item.fullAddress || item.address || '').toLowerCase();
      return badgeStatuses.get(addr) || false;
    };

    const me2 = this.isCurrentUser(second) ? ' leaderboard-podium-me' : '';
    const me1 = this.isCurrentUser(first) ? ' leaderboard-podium-me' : '';
    const me3 = this.isCurrentUser(third) ? ' leaderboard-podium-me' : '';
    top3El.innerHTML = `
      <div class="leaderboard-podium leaderboard-podium-2nd${me2}">
        <span class="leaderboard-podium-rank">2nd</span>
        <div class="leaderboard-podium-avatar">2</div>
        <span class="leaderboard-podium-name">${this.displayName(second, hasBadge(second))}</span>
        <span class="leaderboard-podium-level">Level ${Number(second.level) || 0}</span>
        <span class="leaderboard-podium-xp">${Number(second.xp) || 0} XP</span>
      </div>
      <div class="leaderboard-podium leaderboard-podium-1st${me1}">
        <span class="leaderboard-podium-rank">1st</span>
        <div class="leaderboard-podium-avatar leaderboard-podium-avatar-1st">1</div>
        <span class="leaderboard-podium-name">${this.displayName(first, hasBadge(first))}</span>
        <span class="leaderboard-podium-level">Level ${Number(first.level) || 0}</span>
        <span class="leaderboard-podium-xp">${Number(first.xp) || 0} XP</span>
      </div>
      <div class="leaderboard-podium leaderboard-podium-3rd${me3}">
        <span class="leaderboard-podium-rank">3rd</span>
        <div class="leaderboard-podium-avatar">3</div>
        <span class="leaderboard-podium-name">${this.displayName(third, hasBadge(third))}</span>
        <span class="leaderboard-podium-level">Level ${Number(third.level) || 0}</span>
        <span class="leaderboard-podium-xp">${Number(third.xp) || 0} XP</span>
      </div>
    `;
    top3El.classList.remove('hidden');
  }

  async renderMeRow(me, badgeStatuses) {
    const wrap = this.element.querySelector('#leaderboard-me-row');
    if (!wrap || !me || me.rank <= PAGE_SIZE) {
      wrap.classList.add('hidden');
      wrap.innerHTML = '';
      return;
    }

    // Check badge for current user
    const addr = (me.fullAddress || '').toLowerCase();
    let hasBadge = badgeStatuses ? badgeStatuses.get(addr) : false;

    // If not in badgeStatuses (different page), fetch it
    if (!hasBadge && me.fullAddress) {
      hasBadge = await badgeService.hasBadge(me.fullAddress);
    }

    const badgeHtml = hasBadge ? '<img src="/badge.webp" class="leaderboard-badge-icon" alt="Quest Badge" /> ' : '';
    const name = me.domainName
      ? (me.domainName.endsWith('.somi') ? me.domainName : `${me.domainName}.somi`)
      : `${me.fullAddress?.slice(0, 6)}...${me.fullAddress?.slice(-4) || ''}`;
    wrap.innerHTML = `
      <div class="leaderboard-me-row">
        <span class="leaderboard-me-label">Your position</span>
        <span class="leaderboard-me-value">${me.rank}. ${badgeHtml}${this.escapeHtml(name)} • Level ${Number(me.level) || 0} • ${Number(me.xp) || 0} XP</span>
      </div>
    `;
    wrap.classList.remove('hidden');
  }

  async loadPage() {
    const tbody = this.element.querySelector('.leaderboard-tbody');
    const loadingEl = this.element.querySelector('.leaderboard-loading');
    const emptyEl = this.element.querySelector('.leaderboard-empty');
    const tableWrap = this.element.querySelector('.leaderboard-table-wrap');
    const paginationEl = this.element.querySelector('.leaderboard-pagination');
    const top3El = this.element.querySelector('#leaderboard-top3');

    if (this.loading) return;
    this.loading = true;
    loadingEl.classList.remove('hidden');
    emptyEl.classList.add('hidden');
    tableWrap.classList.add('hidden');
    top3El.classList.add('hidden');
    this.element.querySelector('#leaderboard-me-row').classList.add('hidden');
    tbody.innerHTML = '';

    try {
      const res = await ProfileService.getLeaderboard(this.page, PAGE_SIZE, this.currentWallet);
      const { items = [], total = 0, me = null } = res;
      // Backend caps leaderboard to top 100 ranks; reflect that on the client.
      const effectiveTotal = Math.min(total, 100);
      this.total = effectiveTotal;
      this.me = me || null;

      // Check badge status for all players in parallel
      const walletAddresses = items.map(item => item.fullAddress || item.address).filter(Boolean);
      const badgeStatuses = await badgeService.checkMultiple(walletAddresses);

      // Helper to check if item has badge
      const hasBadge = (item) => {
        const addr = (item.fullAddress || item.address || '').toLowerCase();
        return badgeStatuses.get(addr) || false;
      };

      loadingEl.classList.add('hidden');
      if (items.length === 0) {
        emptyEl.classList.remove('hidden');
      } else {
        tableWrap.classList.remove('hidden');

        if (this.page === 1 && items.length >= 3) {
          this.renderTop3(items, badgeStatuses);
          const restItems = items.slice(3, PAGE_SIZE);
          restItems.forEach((item) => {
            const tr = document.createElement('tr');
            if (this.isCurrentUser(item)) tr.classList.add('leaderboard-row-me');
            tr.innerHTML = `
              <td class="leaderboard-td-rank">${item.rank}</td>
              <td class="leaderboard-td-player">${this.displayName(item, hasBadge(item))}</td>
              <td class="leaderboard-td-level">${Number(item.level) || 0}</td>
              <td class="leaderboard-td-xp">${Number(item.xp) || 0}</td>
            `;
            tbody.appendChild(tr);
          });
          this.renderMeRow(this.me, badgeStatuses);
        } else {
          items.forEach((item) => {
            const tr = document.createElement('tr');
            if (this.isCurrentUser(item)) tr.classList.add('leaderboard-row-me');
            tr.innerHTML = `
              <td class="leaderboard-td-rank">${item.rank}</td>
              <td class="leaderboard-td-player">${this.displayName(item, hasBadge(item))}</td>
              <td class="leaderboard-td-level">${Number(item.level) || 0}</td>
              <td class="leaderboard-td-xp">${Number(item.xp) || 0}</td>
            `;
            tbody.appendChild(tr);
          });
          if (this.page === 1) this.renderMeRow(this.me, badgeStatuses);
        }
      }

      const totalPages = Math.max(1, Math.ceil(effectiveTotal / PAGE_SIZE));
      const pageInfo = this.element.querySelector('.leaderboard-page-info');
      pageInfo.textContent = `Page ${this.page} of ${totalPages}`;
      paginationEl.classList.remove('hidden');

      const prevBtn = this.element.querySelector('.leaderboard-prev');
      const nextBtn = this.element.querySelector('.leaderboard-next');
      prevBtn.disabled = this.page <= 1;
      nextBtn.disabled = this.page >= totalPages;
    } catch (err) {
      console.warn('Leaderboard load failed:', err);
      loadingEl.classList.add('hidden');
      emptyEl.textContent = 'Failed to load leaderboard.';
      emptyEl.classList.remove('hidden');
    } finally {
      this.loading = false;
    }
  }

  goPrev() {
    if (this.page <= 1) return;
    this.page--;
    this.loadPage();
  }

  goNext() {
    const totalPages = Math.max(1, Math.ceil(this.total / PAGE_SIZE));
    if (this.page >= totalPages) return;
    this.page++;
    this.loadPage();
  }

  open(currentWalletAddress) {
    this.currentWallet = currentWalletAddress || null;
    this.page = 1;
    this.me = null;
    this.element.classList.add('active');
    this.isOpen = true;
    document.body.classList.add('leaderboard-modal-open');
    this.loadPage();
  }

  close() {
    this.element.classList.remove('active');
    this.isOpen = false;
    document.body.classList.remove('leaderboard-modal-open');
  }
}

export default LeaderboardModal;
