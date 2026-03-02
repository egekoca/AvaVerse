/**
 * DailyQuestPanel
 * Left-side parchment button that opens a daily quests panel.
 *
 * Uses QuestService endpoints that return { completed: true/false }.
 */
import { QuestService } from '../services/QuestService.js';
import { ProfileService } from '../services/ProfileService.js';

export class DailyQuestPanel {
  constructor() {
    this.isOpen = false;
    this.rootEl = null;
    this.backdropEl = null;
    this.buttonEl = null;
    this.panelEl = null;
    this.listEl = null;
    this.statusEl = null;

    this.lastAddress = null;
    this.isLoading = false;
    this.abortController = null;

    this.dailyQuests = [
      { key: 'swap_somi_wsomi', label: 'Make a swap (SOMI → WSOMI)', buildingType: 'SWAP' },
      { key: 'game_play', label: 'Play a game', buildingType: 'GAME' },
    ];

    this.oneTimeQuests = [
      { key: 'reach_level_5', label: 'Reach level 5', buildingType: null },
      { key: 'nft_mint', label: 'Mint from Mint Lab', buildingType: 'MINT' },
      { key: 'domain_purchase', label: 'Buy a domain (.somi)', buildingType: 'DOMAIN' },
    ];

    this.eventQuests = [
      { key: 'swap_2', label: 'Swap min 10 SOMI (SOMI ↔ USDC) x2', target: 2, buildingType: 'SWAP' },
      { key: 'play_5_coinflip', label: 'Play 5 Coinflip games', target: 5, buildingType: 'GAME' },
      { key: 'play_5_voidrun', label: 'Play 5 VoidRun games', target: 5, buildingType: 'GAME' },
      { key: 'win_1_game', label: 'Win 1 game', target: 1, buildingType: 'GAME' },
      { key: 'mint_quest_badge', label: 'Mint a Quest Badge NFT', target: 1, buildingType: 'MINT' },
    ];

    // Quest key to building type mapping
    this.questBuildingMap = {};
    [...this.dailyQuests, ...this.oneTimeQuests, ...this.eventQuests].forEach(q => {
      if (q.buildingType) this.questBuildingMap[q.key] = q.buildingType;
    });

    this.activeTab = 'daily'; // 'daily' | 'oneTime' | 'event'
    this.resetTimerId = null;
    this.autoRefreshId = null;
    this.lastSummary = null;
    this.lastEventData = null;

    this.mount();
    this.bindEvents();
  }

  mount() {
    this.rootEl = document.createElement('div');
    this.rootEl.className = 'daily-quest';

    // Backdrop to block clicks to world when panel is open
    this.backdropEl = document.createElement('div');
    this.backdropEl.className = 'daily-quest__backdrop';

    this.buttonEl = document.createElement('button');
    this.buttonEl.className = 'daily-quest__button';
    this.buttonEl.type = 'button';
    this.buttonEl.setAttribute('aria-label', 'Daily quests');
    this.buttonEl.innerHTML = `
      <span class="daily-quest__icon">${this.getParchmentSvg()}</span>
      <span class="daily-quest__button-text">Quests</span>
    `;

    this.panelEl = document.createElement('div');
    this.panelEl.className = 'daily-quest__panel';
    this.panelEl.setAttribute('aria-hidden', 'true');

    const header = document.createElement('div');
    header.className = 'daily-quest__header';
    header.innerHTML = `
      <div class="daily-quest__title">Daily Quests</div>
      <button type="button" class="daily-quest__close" aria-label="Close">×</button>
    `;

    const tabs = document.createElement('div');
    tabs.className = 'daily-quest__tabs';
    tabs.innerHTML = `
      <button type="button" class="daily-quest__tab is-active" data-tab="daily">Daily</button>
      <button type="button" class="daily-quest__tab" data-tab="oneTime">One-time</button>
      <button type="button" class="daily-quest__tab" data-tab="event">SomniaQuests</button>
    `;

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'daily-quest__status';
    this.statusEl.textContent = 'Connect your wallet to see quests.';

    this.listEl = document.createElement('div');
    this.listEl.className = 'daily-quest__list';

    this.panelEl.appendChild(header);
    this.panelEl.appendChild(tabs);
    this.panelEl.appendChild(this.statusEl);
    this.panelEl.appendChild(this.listEl);

    this.rootEl.appendChild(this.backdropEl);
    this.rootEl.appendChild(this.buttonEl);
    this.rootEl.appendChild(this.panelEl);
    document.body.appendChild(this.rootEl);

    header.querySelector('.daily-quest__close')?.addEventListener('click', () => this.close());

    // Close when backdrop is clicked
    this.backdropEl.addEventListener('click', () => this.close());

    tabs.addEventListener('click', (e) => {
      const btn = e.target?.closest?.('.daily-quest__tab');
      if (!btn) return;
      const tab = btn.getAttribute('data-tab');
      if (!tab || !['daily', 'oneTime', 'event'].includes(tab)) return;
      this.setTab(tab);
    });
  }

  bindEvents() {
    const toggle = (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      this.isOpen ? this.close() : this.open();
    };

    this.buttonEl.addEventListener('pointerdown', toggle);
    this.buttonEl.addEventListener('click', toggle);

    // Close on Escape
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });

    // Reload quests when wallet connects
    window.addEventListener('walletConnected', () => {
      if (this.isOpen) this.load();
    });
  }

  open() {
    this.isOpen = true;
    this.rootEl.classList.add('is-open');
    this.panelEl.classList.add('is-open');
    this.panelEl.setAttribute('aria-hidden', 'false');
    this.backdropEl.classList.add('is-open');
    this.load();
    this.startAutoRefresh();
  }

  close() {
    this.isOpen = false;
    this.rootEl.classList.remove('is-open');
    this.panelEl.classList.remove('is-open');
    this.panelEl.setAttribute('aria-hidden', 'true');
    this.backdropEl.classList.remove('is-open');
    this.stopResetTimer();
    this.stopAutoRefresh();
  }

  hide() {
    // Hide the quest button (when modal is open)
    if (this.buttonEl) {
      this.buttonEl.style.display = 'none';
    }
  }

  show() {
    // Show the quest button (when modal closes)
    if (this.buttonEl) {
      this.buttonEl.style.display = '';
    }
  }

  getWalletAddress() {
    const profile = ProfileService.getCurrentProfile();
    return profile?.wallet_address || null;
  }

  setStatus(text) {
    this.statusEl.textContent = text;
  }

  setTab(tab) {
    this.activeTab = tab;
    // Update header title
    const titleEl = this.panelEl.querySelector('.daily-quest__title');
    const titles = { daily: 'Daily Quests', oneTime: 'One-time Quests', event: 'SomniaQuests' };
    if (titleEl) titleEl.textContent = titles[tab] || 'Quests';

    // Toggle tab active class
    const tabs = Array.from(this.panelEl.querySelectorAll('.daily-quest__tab'));
    tabs.forEach((t) => t.classList.toggle('is-active', t.getAttribute('data-tab') === tab));

    // Re-render from cached data
    if (tab === 'event') {
      if (this.lastEventData) {
        this.renderEventList(this.lastEventData);
      } else {
        this.load();
      }
    } else if (this.lastSummary) {
      this.renderFromSummary(this.lastSummary);
    } else {
      this.renderList({});
    }
  }

  renderList(results) {
    this.listEl.innerHTML = '';

    const list = this.activeTab === 'daily' ? this.dailyQuests : this.oneTimeQuests;

    for (const q of list) {
      const completed = !!results?.[q.key];
      const row = document.createElement('div');
      row.className = `daily-quest__item ${completed ? 'is-done' : 'is-todo'}`;
      row.innerHTML = `
        <div class="daily-quest__item-left">
          <div class="daily-quest__item-label">${q.label}</div>
        </div>
        <div class="daily-quest__item-right">
          <span class="daily-quest__badge ${completed ? 'is-done' : 'is-todo'}">
            ${completed ? 'Completed' : 'Not completed'}
          </span>
        </div>
      `;

      // If incomplete and has a building target, make it clickable
      if (!completed && q.buildingType) {
        row.style.cursor = 'pointer';
        row.addEventListener('click', () => this.guideToQuest(q));
      }

      this.listEl.appendChild(row);
    }
  }

  renderEventList(eventData) {
    this.listEl.innerHTML = '';

    const wallet = eventData?.wallet;
    if (wallet) {
      this.setStatus(`Wallet: ${wallet.slice(0, 6)}…${wallet.slice(-4)}`);
    }

    const questsArr = eventData?.quests || [];
    // Build a map for easy lookup
    const questMap = {};
    for (const q of questsArr) questMap[q.key] = q;

    for (const def of this.eventQuests) {
      const q = questMap[def.key] || { current: 0, target: def.target, completed: false };
      const completed = q.completed;
      const row = document.createElement('div');
      row.className = `daily-quest__item ${completed ? 'is-done' : 'is-todo'}`;
      row.innerHTML = `
        <div class="daily-quest__item-left">
          <div class="daily-quest__item-label">${def.label}</div>
        </div>
        <div class="daily-quest__item-right">
          <span class="daily-quest__badge ${completed ? 'is-done' : 'is-todo'}">
            ${completed ? 'Completed' : `${q.current}/${q.target}`}
          </span>
        </div>
      `;

      if (!completed && def.buildingType) {
        row.style.cursor = 'pointer';
        row.addEventListener('click', () => this.guideToQuest(def));
      }

      this.listEl.appendChild(row);
    }
  }

  guideToQuest(quest) {
    const buildingType = quest.buildingType;
    if (!buildingType) return;

    // Emit event for Game to guide player to building
    window.dispatchEvent(new CustomEvent('guideToBuilding', {
      detail: { buildingType, questKey: quest.key }
    }));

    // Close quest panel
    this.close();
  }

  formatResetCountdown(resetAtUtc) {
    const resetAt = new Date(resetAtUtc);
    const now = new Date();
    const diffMs = Math.max(0, resetAt.getTime() - now.getTime());
    const totalSec = Math.floor(diffMs / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  startResetTimer(resetAtUtc) {
    this.stopResetTimer();
    this.resetTimerId = window.setInterval(() => {
      if (!this.isOpen || !this.lastSummary?.daily?.resetAtUtc) return;
      if (this.activeTab !== 'daily') return;
      const wallet = this.lastSummary?.wallet;
      const countdown = this.formatResetCountdown(this.lastSummary.daily.resetAtUtc);
      this.setStatus(`Wallet: ${wallet?.slice?.(0, 6)}…${wallet?.slice?.(-4)} • Resets in ${countdown} (UTC)`);

      // Auto refresh shortly after reset hits zero
      if (countdown === '00:00:00') {
        // Avoid hammering: only refresh once per reset moment
        if (!this._didRefreshOnReset) {
          this._didRefreshOnReset = true;
          this.load();
          // Clear flag after a short delay
          setTimeout(() => { this._didRefreshOnReset = false; }, 30_000);
        }
      }
    }, 1000);
  }

  stopResetTimer() {
    if (this.resetTimerId) {
      clearInterval(this.resetTimerId);
      this.resetTimerId = null;
    }
  }

  /**
   * Auto refresh quests in the background while panel is open.
   * Daily quests change per-day; one-time can also change after actions.
   */
  startAutoRefresh() {
    this.stopAutoRefresh();
    // Refresh every 60s while open (lightweight: single summary request)
    this.autoRefreshId = window.setInterval(() => {
      if (!this.isOpen) return;
      this.load();
    }, 60_000);
  }

  stopAutoRefresh() {
    if (this.autoRefreshId) {
      clearInterval(this.autoRefreshId);
      this.autoRefreshId = null;
    }
  }

  renderFromSummary(summary) {
    const wallet = summary?.wallet;
    if (!wallet) {
      this.setStatus('Connect your wallet to see quests.');
      this.renderList({});
      return;
    }

    if (this.activeTab === 'daily') {
      const countdown = summary?.daily?.resetAtUtc ? this.formatResetCountdown(summary.daily.resetAtUtc) : null;
      this.setStatus(`Wallet: ${wallet.slice(0, 6)}…${wallet.slice(-4)}${countdown ? ` • Resets in ${countdown} (UTC)` : ''}`);
      this.renderList(summary.daily || {});
      if (summary?.daily?.resetAtUtc) this.startResetTimer(summary.daily.resetAtUtc);
    } else if (this.activeTab === 'oneTime') {
      this.setStatus(`Wallet: ${wallet.slice(0, 6)}…${wallet.slice(-4)}`);
      this.renderList(summary.oneTime || {});
    }
    // event tab is rendered via renderEventList, not here
  }

  async load() {
    if (this.isLoading) return;

    const address = this.getWalletAddress();
    if (!address) {
      this.setStatus('Connect your wallet to see quests.');
      this.renderList({});
      return;
    }

    this.isLoading = true;
    this.setStatus('Loading quests…');

    try {
      if (this.activeTab === 'event') {
        // Fetch event progress
        const eventData = await QuestService.getEventProgress(address);
        if (!eventData) {
          this.setStatus('Unable to load event quests. Please try again.');
          this.listEl.innerHTML = '';
        } else {
          this.lastEventData = eventData;
          this.renderEventList(eventData);
        }
      } else {
        // Fetch daily/one-time summary
        const summary = await QuestService.getQuestSummary(address);
        if (!summary) {
          this.setStatus('Unable to load quests. Please try again.');
          this.renderList({});
        } else {
          this.lastSummary = summary;
          this.lastAddress = address;
          this.renderFromSummary(summary);
        }
      }
    } catch {
      this.setStatus('Unable to load quests. Please try again.');
    } finally {
      this.isLoading = false;
    }
  }

  getParchmentSvg() {
    // Inline parchment icon (no external assets)
    return `
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <!-- Scroll body -->
        <path d="M7.2 4.2h9.1c1.9 0 3.5 1.6 3.5 3.5v8.6c0 2.8-2.3 5.1-5.1 5.1H9.4c-2.7 0-4.9-2.2-4.9-4.9V7.1c0-1.6 1.3-2.9 2.9-2.9Z"
              fill="currentColor" opacity="0.18"/>
        <path d="M7.2 4.2h9.1c1.9 0 3.5 1.6 3.5 3.5v8.6c0 2.8-2.3 5.1-5.1 5.1H9.4c-2.7 0-4.9-2.2-4.9-4.9V7.1c0-1.6 1.3-2.9 2.9-2.9Z"
              stroke="currentColor" stroke-width="1.5" />
        <!-- Scroll curls -->
        <path d="M6.2 6.0c.0-1.1.9-2 2-2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.9"/>
        <path d="M18.6 18.0c0 1.1-.9 2-2 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity="0.9"/>
        <!-- Lines -->
        <path d="M8.2 9h7.1M8.2 12h6.3M8.2 15h5.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity="0.95"/>
      </svg>
    `;
  }
}

export default DailyQuestPanel;

