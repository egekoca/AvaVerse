/**
 * SomiVerse - Cyberpunk Metropolis
 * Main entry point
 */

import './styles/main.css';

import { Game } from './game/Game.js';
import { Loader } from './components/Loader.js';
import { Modal } from './components/Modal.js';
import { ActionButton } from './components/ActionButton.js';
import { Header } from './components/Header.js';
import { ProfileModal } from './components/ProfileModal.js';
import { MarketModal } from './components/MarketModal.js';
import { LeaderboardModal } from './components/LeaderboardModal.js';
import { ProfileService } from './services/ProfileService.js';
import { LevelUpPopup } from './components/LevelUpPopup.js';
import { DailyQuestPanel } from './components/DailyQuestPanel.js';
import { AdminModal } from './components/AdminModal.js';
import { HowToPlayModal } from './components/HowToPlayModal.js';
import { initConsoleSecurity } from './utils/logger.js';
import { getVoidRunAdminWithdrawHtml, initVoidRunAdminWithdraw } from './components/modal/handlers/VoidRunAdminWithdraw.js';
import { DashboardView } from './components/DashboardView.js';
import { canAccessDashboard } from './services/DashboardService.js';

async function main() {
  // SECURITY: prevent leaking wallet/profile/user ids in console by default
  initConsoleSecurity();

  // Create UI components
  const loader = new Loader();
  const modal = new Modal();
  const actionButton = new ActionButton();
  const profileModal = new ProfileModal();
  const marketModal = new MarketModal();
  const leaderboardModal = new LeaderboardModal();
  const adminModal = new AdminModal();
  const howToPlayModal = new HowToPlayModal();
  const header = new Header(profileModal, marketModal, leaderboardModal, adminModal, howToPlayModal);
  const levelUpPopup = new LevelUpPopup();
  const dailyQuestPanel = new DailyQuestPanel();
  let cleanupVoidRunAdmin = null;
  const ADMIN_WITHDRAW_KEY = String(import.meta.env.VITE_VOIDRUN_WITHDRAW_KEY || '').trim();

  // Track previous level for level up detection
  let previousLevel = null;

  // Initialize game
  const game = new Game({
    loader,
    modal,
    actionButton
  });

  await game.init();
  game.start();

  // Dashboard (statistics) – full-screen view at #/dashboard for allowed wallets only
  const dashboardContainer = document.createElement('div');
  dashboardContainer.id = 'dashboard-container';
  dashboardContainer.className = 'dashboard-container hidden';
  document.body.appendChild(dashboardContainer);
  const dashboardView = new DashboardView(dashboardContainer);

  function applyDashboardRoute() {
    const hash = (window.location.hash || '').toLowerCase();
    const isDashboard = hash === '#/dashboard';
    const allowed = canAccessDashboard(header.account);
    if (isDashboard && allowed) {
      dashboardContainer.classList.remove('hidden');
      dashboardView.show();
      if (dailyQuestPanel) dailyQuestPanel.hide();
    } else {
      dashboardContainer.classList.add('hidden');
      dashboardView.hide();
      if (dailyQuestPanel) dailyQuestPanel.show();
      if (isDashboard && !allowed) window.location.hash = '';
    }
  }
  window.addEventListener('hashchange', applyDashboardRoute);
  applyDashboardRoute();

  function openVoidRunTreasuryWithdraw() {
    try {
      if (cleanupVoidRunAdmin) cleanupVoidRunAdmin();
      modal.open('VOIDRUN TREASURY', getVoidRunAdminWithdrawHtml(), null, 'VOIDRUN_ADMIN');
      cleanupVoidRunAdmin = initVoidRunAdminWithdraw(modal);
      modal.setOnClose(() => {
        if (cleanupVoidRunAdmin) cleanupVoidRunAdmin();
        cleanupVoidRunAdmin = null;
        modal.setOnClose(null);
      });
    } catch (e) {
      console.warn('Failed to open VoidRun admin withdraw panel:', e);
    }
  }

  // Hidden access:
  // - /#admtrea or /#/admtrea
  // - /#/vrwd=<KEY>
  // - /?vrwd=<KEY>
  function maybeOpenHiddenWithdraw() {
    try {
      const hash = String(window.location.hash || '');
      const hashLower = hash.toLowerCase();

      // Simple hidden route (requested): #admtrea or #/admtrea
      if (hashLower === '#admtrea' || hashLower === '#/admtrea') {
        openVoidRunTreasuryWithdraw();
        return;
      }

      // Key-protected access (optional)
      if (!ADMIN_WITHDRAW_KEY) return; // require explicit key

      const hashKey = hash.startsWith('#vrwd=') ? hash.slice('#vrwd='.length) : '';
      const urlKey = new URLSearchParams(window.location.search || '').get('vrwd') || '';
      const provided = String(hashKey || urlKey || '').trim();

      if (provided && provided === ADMIN_WITHDRAW_KEY) {
        openVoidRunTreasuryWithdraw();
      }
    } catch (e) {
      // ignore
    }
  }

  window.addEventListener('hashchange', maybeOpenHiddenWithdraw);
  maybeOpenHiddenWithdraw();

  // Fix race condition: Header.checkConnection() may have dispatched 'walletConnected'
  // BEFORE Game.init() finished registering its listener. If wallet is already connected
  // (header has account + isConnected), re-trigger the wallet flow so the game picks it up
  // (costumes, player label, interaction system wallet address, etc.)
  if (header.isConnected && header.account) {
    try {
      const profile = ProfileService.getCurrentProfile();
      window.dispatchEvent(new CustomEvent('walletConnected', {
        detail: { account: header.account, profile, somName: header.somName }
      }));
    } catch (err) {
      console.warn('Failed to replay walletConnected after game init:', err);
    }
  }

  // Wallet connection events
  window.addEventListener('walletConnected', (e) => {
    // SECURITY: Do not log wallet address / profile in console (even in dev).
    // Set initial level when wallet connects
    if (e.detail.profile && e.detail.profile.level !== undefined) {
      previousLevel = e.detail.profile.level;
    } else {
      // Fallback: try to get from ProfileService
      const currentProfile = ProfileService.getCurrentProfile();
      if (currentProfile && currentProfile.level !== undefined) {
        previousLevel = currentProfile.level;
      }
    }
    // First-time players: show How to Play (almost full-screen) after registration
    if (e.detail.isNewUser && howToPlayModal) {
      setTimeout(() => howToPlayModal.show(), 600);
    }
  });

  window.addEventListener('walletDisconnected', () => {
    previousLevel = null;
  });

  // Open costume market from profile (e.g. click market icon on locked costume)
  window.addEventListener('openCostumeMarket', (e) => {
    const addr = e.detail?.walletAddress || header?.account || null;
    if (marketModal && addr) marketModal.open(addr);
  });

  // XP events - detect level up
  window.addEventListener('xpGained', (e) => {
    const { amount, totalXP, level } = e.detail;
    
    // Check if level increased
    if (previousLevel !== null && level > previousLevel) {
      // Level up detected!
      levelUpPopup.show(level, previousLevel);
    }
    
    // Update previous level
    previousLevel = level;
  });

  // Global access for debugging
  window.game = game;
  window.header = header;
  window.dailyQuests = dailyQuestPanel;
}

// Start when page loads
document.addEventListener('DOMContentLoaded', main);
