/**
 * AdminModal
 * Simple admin-only panel to view and withdraw on-chain balances
 * for VoidRun (DeathFun) and Somnia Quest Badge contracts.
 */

import { AdminService } from '../services/AdminService.js';
import { NotificationManager } from './modal/utils/NotificationManager.js';

export class AdminModal {
  constructor() {
    this.element = null;
    this.backdrop = null;
    this.activeTab = 'voidrun';
    this.isOpen = false;
    this.balances = null;
    this.permissions = null;
    this.create();
  }

  create() {
    this.backdrop = document.createElement('div');
    this.backdrop.className = 'admin-modal-backdrop hidden';

    this.element = document.createElement('div');
    this.element.className = 'admin-modal';
    this.element.innerHTML = `
      <div class="admin-modal-header">
        <h2>Admin Panel</h2>
        <button type="button" class="admin-modal-close" aria-label="Close">×</button>
      </div>
      <div class="admin-modal-tabs">
        <button type="button" data-tab="voidrun" class="admin-tab admin-tab--active">VoidRun Treasury</button>
        <button type="button" data-tab="questbadge" class="admin-tab">Quest Badge Treasury</button>
      </div>
      <div class="admin-modal-body">
        <div class="admin-panel admin-panel--voidrun">
          <div class="admin-row">
            <span class="admin-label">Contract Balance</span>
            <span class="admin-value" id="admin-voidrun-balance">
              <span class="admin-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-amount">Loading...</span>
              </span>
            </span>
          </div>
          <div class="admin-row">
            <span class="admin-label">Withdraw Amount</span>
            <div class="admin-input-with-token">
              <input type="number" min="0" step="0.01" id="admin-voidrun-amount" class="admin-input" placeholder="0.00" />
              <span class="admin-input-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-label">SOMI</span>
              </span>
            </div>
          </div>
          <div class="admin-row admin-percent-row">
            <span class="admin-label">Quick Amount</span>
            <div class="admin-percent-group" data-panel="voidrun">
              <button type="button" class="admin-percent-btn" data-percent="25">25%</button>
              <button type="button" class="admin-percent-btn" data-percent="50">50%</button>
              <button type="button" class="admin-percent-btn" data-percent="75">75%</button>
              <button type="button" class="admin-percent-btn" data-percent="100">100%</button>
            </div>
          </div>
          <button type="button" class="primary-btn admin-action-btn admin-withdraw-btn" data-action="withdraw-voidrun">
            <span class="btn-text">WITHDRAW VOIDRUN FUNDS</span>
            <span class="btn-loader hidden">⏳</span>
          </button>
        </div>

        <div class="admin-panel admin-panel--questbadge hidden">
          <div class="admin-row">
            <span class="admin-label">Contract Balance</span>
            <span class="admin-value" id="admin-questbadge-balance">
              <span class="admin-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-amount">Loading...</span>
              </span>
            </span>
          </div>
          <div class="admin-row">
            <span class="admin-label">Current Mint Price</span>
            <span class="admin-value" id="admin-questbadge-mintprice">
              <span class="admin-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-amount">Loading...</span>
              </span>
            </span>
          </div>
          <div class="admin-row">
            <span class="admin-label">Set Mint Price (SOMI)</span>
            <div class="admin-input-with-token">
              <input type="text" inputmode="decimal" id="admin-questbadge-newprice" class="admin-input" placeholder="e.g. 5" />
              <span class="admin-input-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-label">SOMI</span>
              </span>
            </div>
          </div>
          <button type="button" class="primary-btn admin-action-btn admin-set-price-btn" data-action="set-questbadge-price">
            <span class="btn-text">SET MINT PRICE</span>
            <span class="btn-loader hidden">⏳</span>
          </button>
          <div class="admin-row admin-block-sep">
            <span class="admin-label">Withdraw Amount</span>
            <div class="admin-input-with-token">
              <input type="number" min="0" step="0.01" id="admin-questbadge-amount" class="admin-input" placeholder="0.00" />
              <span class="admin-input-token">
                <img src="/somniablack.png" alt="SOMI" class="admin-token-icon" />
                <span class="admin-token-label">SOMI</span>
              </span>
            </div>
          </div>
          <div class="admin-row admin-percent-row">
            <span class="admin-label">Quick Amount</span>
            <div class="admin-percent-group" data-panel="questbadge">
              <button type="button" class="admin-percent-btn" data-percent="25">25%</button>
              <button type="button" class="admin-percent-btn" data-percent="50">50%</button>
              <button type="button" class="admin-percent-btn" data-percent="75">75%</button>
              <button type="button" class="admin-percent-btn" data-percent="100">100%</button>
            </div>
          </div>
          <button type="button" class="primary-btn admin-action-btn admin-withdraw-btn" data-action="withdraw-questbadge">
            <span class="btn-text">WITHDRAW QUEST BADGE FUNDS</span>
            <span class="btn-loader hidden">⏳</span>
          </button>
        </div>
      </div>
    `;

    this.backdrop.appendChild(this.element);
    document.body.appendChild(this.backdrop);

    // Close button
    this.element.querySelector('.admin-modal-close').addEventListener('click', () => this.close());
    // Backdrop click
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.close();
    });

    // Tabs
    this.element.querySelectorAll('.admin-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.switchTab(btn.dataset.tab);
      });
    });

    // Withdraw buttons
    this.element.querySelector('[data-action="withdraw-voidrun"]').addEventListener('click', () =>
      this.handleWithdraw('voidrun')
    );
    this.element.querySelector('[data-action="withdraw-questbadge"]').addEventListener('click', () =>
      this.handleWithdraw('questbadge')
    );
    this.element.querySelector('[data-action="set-questbadge-price"]').addEventListener('click', () =>
      this.handleSetMintPrice()
    );

    // Percent buttons
    this.element.querySelectorAll('.admin-percent-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.handlePercent(btn));
    });
  }

  async open(account) {
    if (this.isOpen) return;
    this.isOpen = true;
    this.backdrop.classList.remove('hidden');
    document.body.classList.add('admin-panel-open');
    await this.applyPermissions(account);
    await this.refresh();
  }

  close() {
    this.isOpen = false;
    this.backdrop.classList.add('hidden');
    document.body.classList.remove('admin-panel-open');
  }

  switchTab(tab) {
    if (this.activeTab === tab) return;
    this.activeTab = tab;

    this.element.querySelectorAll('.admin-tab').forEach((btn) => {
      btn.classList.toggle('admin-tab--active', btn.dataset.tab === tab);
    });

    this.element.querySelector('.admin-panel--voidrun').classList.toggle('hidden', tab !== 'voidrun');
    this.element.querySelector('.admin-panel--questbadge').classList.toggle('hidden', tab !== 'questbadge');
  }

  async applyPermissions(account) {
    try {
      const perms = await AdminService.getPermissions(account);
      this.permissions = perms;

      const voidrunTab = this.element.querySelector('[data-tab="voidrun"]');
      const questTab = this.element.querySelector('[data-tab="questbadge"]');
      const voidrunPanel = this.element.querySelector('.admin-panel--voidrun');
      const questPanel = this.element.querySelector('.admin-panel--questbadge');
      const voidrunBtn = this.element.querySelector('[data-action="withdraw-voidrun"]');
      const questBtn = this.element.querySelector('[data-action="withdraw-questbadge"]');

      if (voidrunTab && voidrunPanel) {
        const canViewVoidRun = perms.canViewVoidRun;
        voidrunTab.classList.toggle('hidden', !canViewVoidRun);
        voidrunPanel.classList.toggle('hidden', !canViewVoidRun);
        if (voidrunBtn) {
          const canWithdraw = perms.canWithdrawVoidRun;
          voidrunBtn.disabled = !canWithdraw;
          voidrunBtn.classList.toggle('admin-withdraw-btn--disabled', !canWithdraw);
        }
      }

      if (questTab && questPanel) {
        const canViewQuestBadge = perms.canViewQuestBadge;
        questTab.classList.toggle('hidden', !canViewQuestBadge);
        questPanel.classList.toggle('hidden', !canViewQuestBadge);
        const canSetPrice = perms.canWithdrawQuestBadge;
        const setPriceBtn = this.element.querySelector('[data-action="set-questbadge-price"]');
        if (questBtn) {
          const canWithdraw = perms.canWithdrawQuestBadge;
          questBtn.disabled = !canWithdraw;
          questBtn.classList.toggle('admin-withdraw-btn--disabled', !canWithdraw);
        }
        if (setPriceBtn) {
          setPriceBtn.disabled = !canSetPrice;
          setPriceBtn.classList.toggle('admin-withdraw-btn--disabled', !canSetPrice);
        }
      }

      // Decide which tab to show initially
      let initialTab = null;
      if (perms.canViewVoidRun) {
        initialTab = 'voidrun';
      } else if (perms.canViewQuestBadge) {
        initialTab = 'questbadge';
      }

      if (!initialTab) {
        // No permissions at all: immediately close and inform user
        this.close();
        NotificationManager.showMessage('You do not have admin permissions for any treasury.', 'warning');
        return;
      }

      this.activeTab = initialTab;
      this.switchTab(initialTab);
    } catch (error) {
      console.error('Failed to apply admin permissions:', error);
      this.close();
      NotificationManager.showMessage('Failed to determine admin permissions.', 'error');
    }
  }

  async refresh() {
    try {
      const balances = await AdminService.getBalances();
      this.balances = balances;

      const voidrunEl = this.element.querySelector('#admin-voidrun-balance .admin-token-amount');
      const badgeEl = this.element.querySelector('#admin-questbadge-balance .admin-token-amount');
      const priceEl = this.element.querySelector('#admin-questbadge-mintprice .admin-token-amount');

      if (voidrunEl) voidrunEl.textContent = `${balances.voidrun.toFixed(4)} SOMI`;
      if (badgeEl) badgeEl.textContent = `${balances.questBadge.toFixed(4)} SOMI`;
      if (priceEl) priceEl.textContent = `${balances.mintPrice.toFixed(4)} SOMI`;
    } catch (error) {
      console.error('Failed to load admin balances:', error);
      NotificationManager.showMessage('Failed to load admin balances', 'error');
    }
  }

  async handleSetMintPrice() {
    if (!this.permissions || !this.permissions.canWithdrawQuestBadge) {
      NotificationManager.showMessage('Only the contract owner can set the mint price.', 'error');
      return;
    }
    const inputEl = this.element.querySelector('#admin-questbadge-newprice');
    const raw = (inputEl?.value ?? '').trim().replace(/,/g, '.');
    if (!raw) {
      NotificationManager.showMessage('Enter the new mint price (e.g. 5 for 5 SOMI).', 'warning');
      return;
    }
    const num = parseFloat(raw);
    if (!Number.isFinite(num) || num < 0) {
      NotificationManager.showMessage('Enter a valid non-negative number.', 'warning');
      return;
    }
    const btn = this.element.querySelector('[data-action="set-questbadge-price"]');
    const btnText = btn?.querySelector('.btn-text');
    const btnLoader = btn?.querySelector('.btn-loader');
    const originalText = btnText?.textContent ?? '';
    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    if (btn) btn.disabled = true;
    try {
      await AdminService.setQuestBadgeMintPrice(raw);
      NotificationManager.showMessage('Mint price updated.', 'success');
      if (inputEl) inputEl.value = '';
      await this.refresh();
    } catch (error) {
      console.error('Set mint price failed:', error);
      NotificationManager.showMessage(error?.message ?? 'Failed to set mint price.', 'error');
    } finally {
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.textContent = originalText;
      }
      if (btnLoader) btnLoader?.classList.add('hidden');
      if (btn) btn.disabled = false;
    }
  }

  async handleWithdraw(kind) {
    if (!this.permissions) {
      NotificationManager.showMessage('You do not have admin permissions.', 'error');
      return;
    }

    if (kind === 'voidrun' && !this.permissions.canWithdrawVoidRun) {
      NotificationManager.showMessage('You are not allowed to withdraw VoidRun funds.', 'error');
      return;
    }

    if (kind === 'questbadge' && !this.permissions.canWithdrawQuestBadge) {
      NotificationManager.showMessage('You are not allowed to withdraw Quest Badge funds.', 'error');
      return;
    }

    const btn =
      kind === 'voidrun'
        ? this.element.querySelector('[data-action="withdraw-voidrun"]')
        : this.element.querySelector('[data-action="withdraw-questbadge"]');
    if (!btn) return;

    const amountInput =
      kind === 'voidrun'
        ? this.element.querySelector('#admin-voidrun-amount')
        : this.element.querySelector('#admin-questbadge-amount');

    const amount = parseFloat(amountInput?.value || '0');
    if (!amount || amount <= 0) {
      NotificationManager.showMessage('Enter a positive amount', 'warning');
      return;
    }

    const btnText = btn.querySelector('.btn-text');
    const btnLoader = btn.querySelector('.btn-loader');
    const originalText = btnText ? btnText.textContent : '';

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    btn.disabled = true;

    try {
      if (kind === 'voidrun') {
        await AdminService.withdrawVoidRun(amount);
      } else {
        await AdminService.withdrawQuestBadge(amount);
      }

      NotificationManager.showMessage('Withdrawal successful', 'success');
      await this.refresh();
    } catch (error) {
      console.error('Admin withdraw failed:', error);
      const msg = error?.message || 'Withdrawal failed';
      NotificationManager.showMessage(msg, 'error');
    } finally {
      if (btnText) {
        btnText.classList.remove('hidden');
        btnText.textContent = originalText;
      }
      if (btnLoader) btnLoader.classList.add('hidden');
      btn.disabled = false;
    }
  }

  handlePercent(btn) {
    if (!this.balances) return;

    const group = btn.closest('.admin-percent-group');
    if (!group) return;
    const panel = group.dataset.panel;
    const percent = parseFloat(btn.dataset.percent || '0');
    if (!percent || percent <= 0) return;

    let baseBalance = 0;
    let inputEl = null;

    if (panel === 'voidrun') {
      baseBalance = this.balances.voidrun || 0;
      inputEl = this.element.querySelector('#admin-voidrun-amount');
    } else if (panel === 'questbadge') {
      baseBalance = this.balances.questBadge || 0;
      inputEl = this.element.querySelector('#admin-questbadge-amount');
    }

    if (!inputEl || baseBalance <= 0) return;

    const value = (baseBalance * percent) / 100;
    inputEl.value = value.toFixed(4);
  }
}

export default AdminModal;

