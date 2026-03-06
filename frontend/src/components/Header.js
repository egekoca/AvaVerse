/**
 * Header Component
 * Main navigation bar with logo, profile, XP, and wallet
 * 
 * @class Header
 * @description Header component displaying game logo, XP/level, and wallet connection status.
 * Handles wallet connection, displays primary domain name or wallet address, and manages
 * profile modal access.
 * 
 * @example
 * ```javascript
 * const header = new Header(profileModal);
 * header.updateXP(100, 2);
 * ```
 */
import { ProfileService } from '../services/ProfileService.js';
import { SomniaNameService } from '../services/SomniaNameService.js';
import { DomainService } from '../services/DomainService.js';
import { AdminService } from '../services/AdminService.js';
import { MetaMaskSDK } from '@metamask/sdk';

export class Header {
  constructor(profileModal = null, marketModal = null, leaderboardModal = null, adminModal = null, howToPlayModal = null) {
    this.element = null;
    this.profileModal = profileModal;
    this.marketModal = marketModal;
    this.leaderboardModal = leaderboardModal;
    this.adminModal = adminModal;
    this.howToPlayModal = howToPlayModal;
    this.isConnected = false;
    this.account = null;
    this.somName = null; // Somnia domain name (.somi)
    this.dropdownOpen = false;
    this.xp = 0;
    this.level = 1;
    this.domainService = new DomainService();
    this.walletConnected = false; // Wallet bağlı ama account authenticate edilmemiş
    this.connectModal = null; // Wallet connection modal
    this.sdk = null; // MetaMask SDK instance
    
    this.create();
    this.setupListeners();
    this.initMetaMaskSDK();
  }

  /**
   * Initialize MetaMask SDK — allows regular browsers (mobile & desktop)
   * to connect to the MetaMask mobile app via deep link / QR code.
   * If the extension is already present the SDK simply wraps it.
   */
  async initMetaMaskSDK() {
    try {
      this.sdk = new MetaMaskSDK({
        dappMetadata: {
          name: 'SomiVerse',
          url: window.location.href,
        },
        // On mobile the SDK opens MetaMask app automatically; on desktop it
        // shows a QR code modal so the user can scan with the MM app.
        checkInstallationImmediately: false,
        // Prefer the extension when it exists
        preferDesktop: false,
      });
      await this.sdk.init();
    } catch (err) {
      console.warn('MetaMask SDK init failed (non-fatal):', err);
    }
  }

  setWalletLabel(text) {
    const walletAddrEl = this.element.querySelector('.wallet-addr');
    if (walletAddrEl) {
      walletAddrEl.textContent = text;
    }
  }

  setProfileModal(profileModal) {
    this.profileModal = profileModal;
  }

  create() {
    this.element = document.createElement('header');
    this.element.id = 'game-header';
    this.element.innerHTML = `
      <div class="header-left">
        <img src="/Somi.png" alt="SomiVerse" class="header-logo" />
      </div>
      
      <div class="header-center">
      </div>
      
      <div class="header-right">
        <div class="xp-display hidden" id="header-xp">
          <div class="level-badge">
            <span class="level-num">LEVEL 1</span>
          </div>
          <div class="xp-details">
            <div class="xp-bar-container">
              <div class="xp-bar-fill" style="width: 0%"></div>
            </div>
            <span class="xp-text">0 / 100 XP</span>
          </div>
        </div>

        <button type="button" class="hamburger-btn" id="header-hamburger" aria-label="Menu">
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
          <span class="hamburger-line"></span>
        </button>

        <nav class="header-nav" id="header-nav">
          <button type="button" class="header-admin-btn hidden" id="header-admin" title="Admin Panel" aria-label="Admin Panel">
            <svg class="header-admin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 1l7 4v6c0 5-3 9-7 11-4-2-7-6-7-11V5l7-4z"/>
              <path d="M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
            </svg>
            <span class="nav-label">Admin</span>
          </button>
          <button type="button" class="header-leaderboard-btn hidden" id="header-leaderboard" title="XP Leaderboard" aria-label="XP Leaderboard">
            <svg class="header-leaderboard-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 21V8h4v13H5z"/>
              <path d="M10 21v-6h4v6h-4z"/>
              <path d="M15 21v-10h4v10h-4z"/>
              <path d="M3 21h18"/>
            </svg>
            <span class="nav-label">Leaderboard</span>
          </button>
          <button type="button" class="header-market-btn hidden" id="header-market" title="Costume Market" aria-label="Costume Market">
            <svg class="header-market-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="9" cy="21" r="1"/>
              <circle cx="20" cy="21" r="1"/>
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
            </svg>
            <span class="nav-label">Market</span>
          </button>
          <button type="button" class="header-profile-btn hidden" id="header-profile" title="My Profile" aria-label="My Profile">
            <svg class="header-profile-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
              <circle cx="12" cy="7" r="4"/>
            </svg>
            <span class="nav-label">Profile</span>
          </button>
          <div class="wallet-section">
            <button class="wallet-button" id="header-connect">
              <span class="wallet-text">CONNECT WALLET</span>
            </button>
            
            <div class="wallet-connected hidden" id="header-wallet-info">
              <div class="wallet-info-btn" id="wallet-toggle">
                <span class="wallet-dot">●</span>
                <span class="wallet-addr"></span>
                <span class="wallet-arrow">▼</span>
              </div>
              <div class="wallet-dropdown hidden">
                <button class="dropdown-item disconnect-btn">DISCONNECT</button>
              </div>
            </div>
          </div>
        </nav>
        <button type="button" class="header-admin-btn hidden" id="header-admin" title="Admin Panel" aria-label="Admin Panel">
          <svg class="header-admin-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 1l7 4v6c0 5-3 9-7 11-4-2-7-6-7-11V5l7-4z"/>
            <path d="M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>
          </svg>
        </button>
        <button type="button" class="header-how-to-play-btn hidden" id="header-how-to-play" title="How to play" aria-label="How to play">
          <svg class="header-how-to-play-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10"/>
            <path d="M12 16v-4M12 8h.01"/>
          </svg>
        </button>
        <button type="button" class="header-leaderboard-btn hidden" id="header-leaderboard" title="XP Leaderboard" aria-label="XP Leaderboard">
          <svg class="header-leaderboard-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M5 21V8h4v13H5z"/>
            <path d="M10 21v-6h4v6h-4z"/>
            <path d="M15 21v-10h4v10h-4z"/>
            <path d="M3 21h18"/>
          </svg>
        </button>
        <button type="button" class="header-market-btn hidden" id="header-market" title="Costume Market" aria-label="Costume Market">
          <svg class="header-market-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="9" cy="21" r="1"/>
            <circle cx="20" cy="21" r="1"/>
            <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
          </svg>
        </button>
        <button type="button" class="header-profile-btn hidden" id="header-profile" title="My Profile" aria-label="My Profile">
          <svg class="header-profile-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/>
            <circle cx="12" cy="7" r="4"/>
          </svg>
        </button>
        <div class="xp-display hidden" id="header-xp">
          <div class="level-badge">
            <span class="level-num">LEVEL 1</span>
          </div>
          <div class="xp-details">
            <div class="xp-bar-container">
              <div class="xp-bar-fill" style="width: 0%"></div>
            </div>
            <span class="xp-text">0 / 100 XP</span>
          </div>
        </div>
        
        <div class="wallet-section">
          <button class="wallet-button" id="header-connect">
            <span class="wallet-text">CONNECT WALLET</span>
          </button>
          
          <div class="wallet-connected hidden" id="header-wallet-info">
            <div class="wallet-info-btn" id="wallet-toggle">
              <span class="wallet-dot">●</span>
              <span class="wallet-addr"></span>
              <span class="wallet-arrow">▼</span>
            </div>
            <div class="wallet-dropdown hidden">
              <button class="dropdown-item disconnect-btn">DISCONNECT</button>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.prepend(this.element);
  }

  setupListeners() {
    // Connect wallet
    this.element.querySelector('#header-connect').addEventListener('click', () => this.handleConnect());
    
    // Wallet toggle dropdown
    this.element.querySelector('#wallet-toggle').addEventListener('click', () => this.toggleDropdown());
    
    // Disconnect
    this.element.querySelector('.disconnect-btn').addEventListener('click', () => this.handleDisconnect());

    // Leaderboard icon: open XP leaderboard
    this.element.querySelector('#header-how-to-play').addEventListener('click', () => this.openHowToPlay());
    this.element.querySelector('#header-leaderboard').addEventListener('click', () => this.openLeaderboard());

    // Market icon: open costume market
    this.element.querySelector('#header-market').addEventListener('click', () => this.openCostumeMarket());

    // Admin icon: open admin panel
    this.element.querySelector('#header-admin').addEventListener('click', () => this.openAdminPanel());

    // Profile icon: open My Profile
    this.element.querySelector('#header-profile').addEventListener('click', () => this.openProfile());

    // Hamburger menu toggle
    const hamburgerBtn = this.element.querySelector('#header-hamburger');
    const headerNav = this.element.querySelector('#header-nav');
    if (hamburgerBtn && headerNav) {
      hamburgerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = headerNav.classList.toggle('open');
        hamburgerBtn.classList.toggle('active', isOpen);
      });
    }
    
    // Close dropdown AND hamburger on outside click
    document.addEventListener('click', (e) => {
      if (!this.element.querySelector('.wallet-section').contains(e.target)) {
        this.closeDropdown();
      }
      // Close hamburger menu on outside click
      if (headerNav && hamburgerBtn && !headerNav.contains(e.target) && !hamburgerBtn.contains(e.target)) {
        headerNav.classList.remove('open');
        hamburgerBtn.classList.remove('active');
      }
    });

    // Wallet events - REMOVED: setConnected should only be called from handleAccountConnect
    // window.addEventListener('walletConnected', (e) => {
    //   this.setConnected(e.detail.account);
    // });

    window.addEventListener('walletDisconnected', () => {
      this.setDisconnected();
    });

    // XP events
    window.addEventListener('xpGained', (e) => {
      this.updateXP(e.detail.totalXP, e.detail.level);
    });

    // Primary domain set event
    window.addEventListener('primaryDomainSet', async (e) => {
      const { domain } = e.detail;
      console.log('Primary domain set in header:', domain);
      
      // Update somName and wallet address display
      if (this.isConnected && this.account) {
        this.somName = domain;
        if (domain) {
          this.setWalletLabel(domain);
        } else {
          const shortAddr = `${this.account.slice(0, 6)}...${this.account.slice(-4)}`;
          this.setWalletLabel(shortAddr);
        }
      }
    });

    // Primary domain cleared event
    window.addEventListener('primaryDomainCleared', async () => {
      console.log('Primary domain cleared in header');
      
      // Update wallet address display to show short address
      if (this.isConnected && this.account) {
        this.somName = null;
        const shortAddr = `${this.account.slice(0, 6)}...${this.account.slice(-4)}`;
        this.setWalletLabel(shortAddr);
      }
    });

    // Refresh domain name after swap or other operations
    window.addEventListener('refreshDomainName', async (e) => {
      const { account } = e.detail;
      if (account && this.account === account && this.isConnected) {
        // Re-resolve domain name
        try {
          const primaryDomain = await this.domainService.getPrimaryDomain(account);
          if (primaryDomain) {
            this.somName = `${primaryDomain}.somi`;
            this.setWalletLabel(this.somName);
          } else {
            // Fallback to SomniaNameService
            const somName = await SomniaNameService.getPrimarySomName(account);
            if (somName) {
              this.somName = somName;
              this.setWalletLabel(somName);
            } else {
              // No domain found - show short address
              const shortAddr = `${account.slice(0, 6)}...${account.slice(-4)}`;
              this.setWalletLabel(shortAddr);
              this.somName = null;
            }
          }
        } catch (err) {
          console.warn('Failed to refresh domain name:', err);
        }
      }
    });

    // Check existing connection
    this.checkConnection();

    // MetaMask events
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', (accounts) => {
        if (accounts.length === 0) {
          // Account disconnected - clear state
          this.setDisconnected();
        } else {
          // Account changed - but don't auto-sign, user must click Connect button
          // Only update account if already connected, otherwise wait for user to click Connect
          if (this.isConnected && this.account !== accounts[0]) {
            // Account changed while connected - disconnect and require re-authentication
            this.setDisconnected();
          }
          // If not connected, just update account but don't auto-sign
          // User must click Connect button to sign
        }
      });
      // Do not reload on chain change so that adding/switching to Somnia Mainnet does not refresh the page
      window.ethereum.on('chainChanged', () => {
        window.dispatchEvent(new CustomEvent('chainChanged'));
      });
    }
  }

  async checkConnection() {
    if (typeof window.ethereum !== 'undefined') {
      try {
        const accounts = await window.ethereum.request({ method: 'eth_accounts' });
        if (accounts.length > 0) {
          const { AuthService } = await import('../services/AuthService.js');
          const currentAddress = accounts[0].toLowerCase();
          
          // Try to restore session using refresh token (no sign required)
          // Pass current address for validation
          const sessionRestored = await AuthService.tryRestoreSession(currentAddress);
          
          if (sessionRestored) {
            // Session restored with refresh token - no sign needed
            this.isConnected = true;
            this.walletConnected = true;
            this.account = accounts[0];
            
            // Get full profile from backend (includes visual_config, domain, etc.)
            let profile = null;
            try {
              profile = await ProfileService.getProfile(accounts[0]);
              if (profile) {
                this.updateXP(profile.xp, profile.level);
                ProfileService.currentProfile = profile;
                // Update AuthService user cache with full profile
                AuthService.setUser(profile);
                if (profile) {
                  localStorage.setItem('auth_user', JSON.stringify(profile));
                }
              }
            } catch (err) {
              console.warn('Failed to load profile, using cached user:', err);
              // Fallback to cached user
              const user = AuthService.getUser();
              if (user) {
                profile = user;
                ProfileService.currentProfile = user;
              }
            }

            // Ensure profile has visual_config so F5/reload shows correct costume (from DB or localStorage fallback)
            if (profile && (!profile.visual_config || !profile.visual_config.lightColor)) {
              const colorName = localStorage.getItem(`characterColor_${accounts[0]}`);
              if (colorName) {
                const LEGENDARY_IDS = ['legendary', 'legendary_red', 'legendary_green', 'legendary_purple'];
                const colorToHex = {
                  legendary: '#e8f4ff', legendary_red: '#ff0022',
                  legendary_green: '#22ff88', legendary_purple: '#aa66ff',
                  orange: '#ffaa00', red: '#ff0022', cyan: '#00ffcc'
                };
                const hex = colorToHex[colorName] || '#00ffcc';
                profile.visual_config = {
                  ...(profile.visual_config || {}),
                  lightColor: hex,
                  modelType: LEGENDARY_IDS.includes(colorName) ? 'legendary' : 'standard',
                  aura: LEGENDARY_IDS.includes(colorName) ? 'rainbow' : (profile.visual_config?.aura || 'none')
                };
                ProfileService.currentProfile = profile;
              }
            }
            
            // Update UI
            this.element.querySelector('#header-connect').classList.add('hidden');
            const xpDisplay = this.element.querySelector('#header-xp');
            if (xpDisplay) xpDisplay.classList.remove('hidden');
            const leaderboardBtn = this.element.querySelector('#header-leaderboard');
            if (leaderboardBtn) leaderboardBtn.classList.remove('hidden');
            const howToPlayBtn = this.element.querySelector('#header-how-to-play');
            if (howToPlayBtn) howToPlayBtn.classList.remove('hidden');
            const marketBtn = this.element.querySelector('#header-market');
            if (marketBtn) marketBtn.classList.remove('hidden');
            const profileBtn = this.element.querySelector('#header-profile');
            if (profileBtn) profileBtn.classList.remove('hidden');
            this.element.querySelector('#header-wallet-info').classList.remove('hidden');
            
            const shortAddr = `${accounts[0].slice(0, 6)}...${accounts[0].slice(-4)}`;
            this.setWalletLabel(shortAddr);
            
            // Try to resolve domain and sync to backend
            try {
              const primaryDomain = await this.domainService.getPrimaryDomain(accounts[0]);
              if (primaryDomain) {
                this.somName = `${primaryDomain}.somi`;
                this.setWalletLabel(this.somName);
                // Sync discovered domain to backend (non-blocking)
                this.domainService.syncDomainToBackend().catch((e) => console.warn('Failed to sync domain on checkConnection:', e?.message || e));
              }
            } catch (err) {
              console.warn('Failed to resolve domain name:', err);
            }
            
            // Ensure Somnia Mainnet (building transactions require it); non-blocking on failure
            try {
              const { ensureSomniaMainnet } = await import('../utils/networkGuard.js');
              await ensureSomniaMainnet();
            } catch (e) {
              console.warn('Somnia Mainnet check on load:', e?.message || e);
            }

            // Dispatch event with full profile (includes visual_config)
            window.dispatchEvent(new CustomEvent('walletConnected', { 
              detail: { account: accounts[0], profile, somName: this.somName } 
            }));

            // Update admin icon visibility
            this.updateAdminIcon(accounts[0]);
          } else {
            // No valid session or wallet changed - user needs to connect and sign again
            if (this.isConnected) {
              await this.setDisconnected();
            }
          }
        } else {
          // No accounts - disconnect if connected
          if (this.isConnected || this.walletConnected) {
            await this.setDisconnected();
          }
        }
      } catch (err) {
        console.log('Error checking connection:', err);
      }
    }
  }

  async handleConnect() {
    // Eğer zaten bağlıysa ve authenticated ise, tekrar bağlanmaya gerek yok
    if (this.isConnected && this.walletConnected) {
      const { AuthService } = await import('../services/AuthService.js');
      if (AuthService.isAuthenticated()) {
        return; // Zaten bağlı ve authenticated
      }
    }

    // Aşama 1: Cüzdan seçim modalını göster
    this.showWalletSelectionModal();
  }

  /**
   * Detect if user is on a mobile device (phone/tablet browser)
   */
  isMobileDevice() {
    return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
  }

  /**
   * Check if we are inside the MetaMask in-app browser
   */
  isMetaMaskBrowser() {
    return typeof window.ethereum !== 'undefined' && (window.ethereum.isMetaMask === true);
  }

  /**
   * Show wallet selection modal (sadece MetaMask)
   */
  showWalletSelectionModal() {
    // Modal oluştur veya mevcut modal'ı kullan
    if (!this.connectModal) {
      this.connectModal = document.createElement('div');
      this.connectModal.className = 'wallet-connect-modal';
      document.body.appendChild(this.connectModal);
    }

    this.connectModal.innerHTML = `
      <div class="wallet-connect-overlay"></div>
      <div class="wallet-connect-content">
        <div class="wallet-connect-header">
          <h2>Connect Wallet</h2>
          <button class="wallet-connect-close">&times;</button>
        </div>
        <div class="wallet-connect-body">
          <p class="wallet-connect-subtitle">Choose your wallet to connect</p>
          <div class="wallet-options">
            <button class="wallet-option" data-wallet="metamask">
              <img src="https://upload.wikimedia.org/wikipedia/commons/3/36/MetaMask_Fox.svg" alt="MetaMask" />
              <span>MetaMask</span>
            </button>
          </div>
        </div>
      </div>
    `;

    this.connectModal.classList.add('active');

    // Close button
    this.connectModal.querySelector('.wallet-connect-close').addEventListener('click', () => {
      this.hideWalletSelectionModal();
    });

    // Overlay click
    this.connectModal.querySelector('.wallet-connect-overlay').addEventListener('click', () => {
      this.hideWalletSelectionModal();
    });

    // MetaMask option click
    this.connectModal.querySelector('.wallet-option').addEventListener('click', async () => {
      await this.connectMetaMask();
    });
  }

  /**
   * Hide wallet selection modal
   */
  hideWalletSelectionModal() {
    if (this.connectModal) {
      this.connectModal.classList.remove('active');
    }
  }

  /**
   * Connect MetaMask wallet via SDK
   * - Extension present → uses it directly
   * - Mobile browser → deep links to MetaMask app, returns with connection
   * - Desktop no extension → shows QR code to scan with MetaMask app
   */
  async connectMetaMask() {
    try {
      this.hideWalletSelectionModal();

      // Get the provider from the SDK (handles extension, deep link, or QR)
      const provider = this.sdk?.getProvider() ?? window.ethereum;

      if (!provider) {
        // Absolute fallback — should not happen after SDK init
        window.open('https://metamask.io/download/', '_blank');
        return;
      }

      const accounts = await provider.request({ 
        method: 'eth_requestAccounts' 
      });
      
      if (accounts.length > 0) {
        const currentAddress = accounts[0].toLowerCase();
        this.account = accounts[0];

        // All building transactions must run on Somnia Mainnet – switch or add network before proceeding
        try {
          const { ensureSomniaMainnet } = await import('../utils/networkGuard.js');
          await ensureSomniaMainnet();
        } catch (networkErr) {
          const msg = networkErr?.message || 'Please switch to Somnia Mainnet in your wallet.';
          alert(msg);
          this.account = null;
          return;
        }

        this.walletConnected = true;

        // If we already have a valid stored token for this address, skip sign
        try {
          const { AuthService } = await import('../services/AuthService.js');
          if (AuthService.hasValidSessionForAddress(accounts[0])) {
            this.isConnected = true;
            await this.setConnected(accounts[0], false);
            return;
          }
        } catch (error) {
          console.log('Stored token check failed, will require sign:', error);
        }

        // Optional: try refresh-cookie session (if you still use refresh tokens)
        try {
          const { AuthService } = await import('../services/AuthService.js');
          const sessionRestored = await AuthService.tryRestoreSession(currentAddress);
          if (sessionRestored) {
            this.isConnected = true;
            await this.setConnected(accounts[0], false);
            return;
          }
        } catch (error) {
          console.log('Refresh-cookie restore failed, will require sign:', error);
        }
        
        // No valid session - require sign
        this.isConnected = false; // Henüz authenticated değil, imzalama gerekiyor
        
        // Aşama 3: Account connection modalını göster (mesaj imzalama için)
        this.showAccountConnectionModal();
      }
    } catch (err) {
      if (err.code === 4001) {
        console.log('User rejected wallet connection');
        // Kullanıcı MetaMask'te reddetti, state'i temizle
        this.walletConnected = false;
        this.account = null;
      } else {
        console.error('Connection error:', err);
        alert('Failed to connect wallet. Please try again.');
        this.walletConnected = false;
        this.account = null;
      }
    }
  }

  /**
   * Show account connection modal (Stage 2 - Message Signing)
   */
  async showAccountConnectionModal() {
    if (!this.account) return;

    // Modal içeriğini güncelle veya yeni modal oluştur
    if (!this.connectModal) {
      this.connectModal = document.createElement('div');
      this.connectModal.className = 'wallet-connect-modal';
      document.body.appendChild(this.connectModal);
    }

    this.connectModal.innerHTML = `
      <div class="wallet-connect-overlay"></div>
      <div class="wallet-connect-content">
        <div class="wallet-connect-header">
          <h2>Connect Your Account</h2>
          <button class="wallet-connect-close">&times;</button>
        </div>
        <div class="wallet-connect-body">
          <p class="wallet-connect-subtitle">Login to your account by signing the transaction.</p>
          <div class="wallet-account-info">
            <div class="wallet-account-address">
              <span class="wallet-dot">●</span>
              <span>${this.account.slice(0, 6)}...${this.account.slice(-4)}</span>
            </div>
          </div>
          <button class="wallet-connect-button" id="connect-account-btn">
            <span class="btn-text">Connect</span>
            <span class="btn-loader hidden">⏳</span>
          </button>
          <p class="wallet-connect-hint">You'll be asked to sign a message in your wallet</p>
        </div>
      </div>
    `;

    this.connectModal.classList.add('active');

    // Close button
    this.connectModal.querySelector('.wallet-connect-close').addEventListener('click', () => {
      this.hideAccountConnectionModal();
      // State'i temizle - kullanıcı modal'ı kapattı, bağlantıyı iptal etti
      this.walletConnected = false;
      this.account = null;
    });

    // Overlay click
    this.connectModal.querySelector('.wallet-connect-overlay').addEventListener('click', () => {
      this.hideAccountConnectionModal();
      // State'i temizle - kullanıcı modal'ı kapattı, bağlantıyı iptal etti
      this.walletConnected = false;
      this.account = null;
    });

    // Connect account button
    const connectBtn = this.connectModal.querySelector('#connect-account-btn');
    connectBtn.addEventListener('click', async () => {
      await this.handleAccountConnect();
    });
  }

  /**
   * Hide account connection modal
   */
  hideAccountConnectionModal() {
    if (this.connectModal) {
      this.connectModal.classList.remove('active');
    }
  }

  /**
   * Handle account connection (Stage 2 - Authentication with signature)
   */
  async handleAccountConnect() {
    if (!this.account) return;

    const connectBtn = this.connectModal?.querySelector('#connect-account-btn');
    const btnText = connectBtn?.querySelector('.btn-text');
    const btnLoader = connectBtn?.querySelector('.btn-loader');

    if (btnText) btnText.classList.add('hidden');
    if (btnLoader) btnLoader.classList.remove('hidden');
    if (connectBtn) connectBtn.disabled = true;

    try {
      // Authenticate with signature
      await this.setConnected(this.account);
      
      // Close modal on success
      this.hideAccountConnectionModal();
    } catch (error) {
      console.error('Account connection failed:', error);
      
      if (btnText) btnText.classList.remove('hidden');
      if (btnLoader) btnLoader.classList.add('hidden');
      if (connectBtn) connectBtn.disabled = false;

      const errorMessage = error.message || 'Failed to connect account. Please try again.';
      alert(`Connection Error: ${errorMessage}`);
    }
  }

  async setConnected(account, requireAuth = true) {
    // If requireAuth is false, skip authentication (session already restored)
    if (!requireAuth) {
      // Get full profile from backend (includes visual_config, domain, etc.)
      const { AuthService } = await import('../services/AuthService.js');
      let profile = null;
      
      try {
        // Always fetch fresh profile from backend to get latest visual_config
        profile = await ProfileService.getProfile(account);
        if (profile) {
          this.updateXP(profile.xp, profile.level);
          ProfileService.currentProfile = profile;
          // Update AuthService user cache with full profile
          AuthService.setUser(profile);
          if (profile) {
            localStorage.setItem('auth_user', JSON.stringify(profile));
          }
        }
      } catch (err) {
        console.warn('Failed to load profile, using cached user:', err);
        // Fallback to cached user
        const user = AuthService.getUser();
        if (user) {
          profile = user;
          ProfileService.currentProfile = user;
        }
      }
      
      // Update UI
      this.element.querySelector('#header-connect').classList.add('hidden');
      const xpDisplay = this.element.querySelector('#header-xp');
      if (xpDisplay) xpDisplay.classList.remove('hidden');
      const leaderboardBtn = this.element.querySelector('#header-leaderboard');
      if (leaderboardBtn) leaderboardBtn.classList.remove('hidden');
      const howToPlayBtn = this.element.querySelector('#header-how-to-play');
      if (howToPlayBtn) howToPlayBtn.classList.remove('hidden');
      const marketBtn = this.element.querySelector('#header-market');
      if (marketBtn) marketBtn.classList.remove('hidden');
      const profileBtn = this.element.querySelector('#header-profile');
      if (profileBtn) profileBtn.classList.remove('hidden');
      this.element.querySelector('#header-wallet-info').classList.remove('hidden');
      
      const shortAddr = `${account.slice(0, 6)}...${account.slice(-4)}`;
      this.setWalletLabel(shortAddr);
      
      // Try to resolve domain and sync to backend
      try {
        const primaryDomain = await this.domainService.getPrimaryDomain(account);
        if (primaryDomain) {
          this.somName = `${primaryDomain}.somi`;
          this.setWalletLabel(this.somName);
          // Sync discovered domain to backend (non-blocking)
          this.domainService.syncDomainToBackend().catch((e) => console.warn('Failed to sync domain on setConnected (no-auth):', e?.message || e));
        }
      } catch (err) {
        console.warn('Failed to resolve domain name:', err);
      }
      
      // Dispatch event with full profile (includes visual_config)
      window.dispatchEvent(new CustomEvent('walletConnected', { 
        detail: { account, profile, somName: this.somName } 
      }));

      // Update admin icon visibility
      this.updateAdminIcon(account);
      
      return;
    }
    
    // Eğer walletConnected true ama isConnected false ise, yeniden bağlanma durumu var
    // Bu durumda her zaman authentication yap - imzalama gerekli
    const isReconnecting = this.walletConnected && !this.isConnected;
    
    // Sadece zaten authenticated ve aynı account ise VE yeniden bağlanma durumu yoksa skip et
    // NOT: isReconnecting durumunda her zaman authentication yapılmalı (imzalama gerekli)
    if (this.isConnected && this.account === account && !isReconnecting) {
      return;
    }
    
    // Yeniden bağlanma veya yeni bağlantı: her zaman authentication yap (imzalama gerekli)
    // connectMetaMask içinde walletConnected=true ve isConnected=false yapıldığı için
    // isReconnecting true olacak ve authentication yapılacak

    // Authenticate with signature (NEW: Required for secure authentication)
    try {
      const { AuthService } = await import('../services/AuthService.js');
      
      // Authenticate wallet (nonce → sign → verify → get token)
      const authData = await AuthService.authenticate(account);
      const profile = authData.user;

      // Authentication successful - update state
      this.isConnected = true;
      this.account = account;
      this.somName = null; // Reset on new connection

      // Update UI
      this.element.querySelector('#header-connect').classList.add('hidden');
      
      const xpDisplay = this.element.querySelector('#header-xp');
      if (xpDisplay) xpDisplay.classList.remove('hidden');
      const leaderboardBtn = this.element.querySelector('#header-leaderboard');
      if (leaderboardBtn) leaderboardBtn.classList.remove('hidden');
      const howToPlayBtn = this.element.querySelector('#header-how-to-play');
      if (howToPlayBtn) howToPlayBtn.classList.remove('hidden');
      const marketBtn = this.element.querySelector('#header-market');
      if (marketBtn) marketBtn.classList.remove('hidden');
      const profileBtn = this.element.querySelector('#header-profile');
      if (profileBtn) profileBtn.classList.remove('hidden');

      this.element.querySelector('#header-wallet-info').classList.remove('hidden');
      
      // Short address as fallback
      const shortAddr = `${account.slice(0, 6)}...${account.slice(-4)}`;
      this.setWalletLabel(shortAddr);

      // Resolve Somnia domain name (.somi) and sync to backend
      try {
        // Try DomainService first (new service)
        const primaryDomain = await this.domainService.getPrimaryDomain(account);
        if (primaryDomain) {
          this.somName = `${primaryDomain}.somi`;
          this.setWalletLabel(this.somName);
          // Sync discovered domain to backend (non-blocking)
          this.domainService.syncDomainToBackend().catch((e) => console.warn('Failed to sync domain on setConnected:', e?.message || e));
        } else {
          // Fallback to SomniaNameService
          const somName = await SomniaNameService.getPrimarySomName(account);
          if (somName) {
            this.somName = somName;
            this.setWalletLabel(somName);
            // Sync fallback primary name as well
            this.domainService.syncDomainToBackend().catch(() => {});
          }
        }
      } catch (err) {
        // Silent fail - fallback to shortened address
        console.warn('Failed to resolve domain name:', err);
      }

      // Update XP display
      if (profile) {
        this.updateXP(profile.xp, profile.level);
        // Store profile in ProfileService
        ProfileService.currentProfile = profile;
      }

      // Dispatch event with somName and isNewUser (for first-time How to Play modal)
      window.dispatchEvent(new CustomEvent('walletConnected', { 
        detail: { account, profile, somName: this.somName, isNewUser: !!authData.isNewUser } 
      }));

      // Update admin icon visibility
      this.updateAdminIcon(account);
    } catch (error) {
      console.error('Authentication failed:', error);
      
      // Reset wallet connection state on failure
      this.walletConnected = false;
      this.account = null;
      
      // Error will be shown in handleAccountConnect
      throw error;
    }
  }

  async setDisconnected() {
    // IMPORTANT: Soft disconnect
    // - Only clears wallet/UI state
    // - DOES NOT clear stored token (so reconnect can skip signing if token is still valid)
    this.isConnected = false;
    this.walletConnected = false;
    this.account = null;
    this.somName = null;
    this.closeDropdown();

    // Clear profile
    ProfileService.clearCurrentProfile();

    // Clear Somnia name cache
    SomniaNameService.clearCache();
    
    // Close any open modals
    if (this.connectModal) {
      this.hideAccountConnectionModal();
    }

    // Update UI
    this.element.querySelector('#header-connect').classList.remove('hidden');
    
    // Ensure XP display and market button are hidden and cleaned up
    const xpDisplay = this.element.querySelector('#header-xp');
    if (xpDisplay) {
      xpDisplay.classList.add('hidden');
      // Optional: Reset text to avoid showing stale data if reconnected
      const levelNum = this.element.querySelector('.level-num');
      const xpText = this.element.querySelector('.xp-text');
      const xpBar = this.element.querySelector('.xp-bar-fill');
      if (levelNum) levelNum.textContent = 'LEVEL 1';
      if (xpText) xpText.textContent = '0 / 100 XP';
      if (xpBar) xpBar.style.width = '0%';
    }
    const leaderboardBtn = this.element.querySelector('#header-leaderboard');
    if (leaderboardBtn) leaderboardBtn.classList.add('hidden');
    const howToPlayBtn = this.element.querySelector('#header-how-to-play');
    if (howToPlayBtn) howToPlayBtn.classList.add('hidden');
    const marketBtn = this.element.querySelector('#header-market');
    if (marketBtn) marketBtn.classList.add('hidden');
    const profileBtn = this.element.querySelector('#header-profile');
    if (profileBtn) profileBtn.classList.add('hidden');
    
    this.element.querySelector('#header-wallet-info').classList.add('hidden');

    // Hide admin icon
    const adminBtn = this.element.querySelector('#header-admin');
    if (adminBtn) adminBtn.classList.add('hidden');

    ProfileService.clearCurrentProfile();

    // Dispatch event
    window.dispatchEvent(new CustomEvent('walletDisconnected'));
  }

  handleDisconnect() {
    this.closeDropdown();
    this.setDisconnected();
  }

  toggleDropdown() {
    this.dropdownOpen = !this.dropdownOpen;
    const dropdown = this.element.querySelector('.wallet-dropdown');
    const arrow = this.element.querySelector('.wallet-arrow');
    
    if (this.dropdownOpen) {
      dropdown.classList.remove('hidden');
      arrow.textContent = '▲';
    } else {
      dropdown.classList.add('hidden');
      arrow.textContent = '▼';
    }
  }

  closeDropdown() {
    this.dropdownOpen = false;
    const dropdown = this.element.querySelector('.wallet-dropdown');
    const arrow = this.element.querySelector('.wallet-arrow');
    if (dropdown) dropdown.classList.add('hidden');
    if (arrow) arrow.textContent = '▼';
  }

  openProfile() {
    if (this.profileModal && this.account) {
      this.profileModal.open(this.account);
    }
  }

  /**
   * Opens XP leaderboard modal (sorted by XP, pagination, domain/address, current user highlighted).
   */
  openLeaderboard() {
    if (this.leaderboardModal) {
      this.leaderboardModal.open(this.account || null);
    }
  }

  /**
   * Opens How to Play modal (movement, building entry, first-time guide).
   */
  openHowToPlay() {
    if (this.howToPlayModal) {
      this.howToPlayModal.show();
    }
  }

  /**
   * Opens costume market modal (marketplace screen). No profile redirect.
   * Only when wallet is connected.
   */
  openCostumeMarket() {
    if (!this.marketModal || !this.account) return;
    this.marketModal.open(this.account);
  }

  async updateAdminIcon(account) {
    const adminBtn = this.element.querySelector('#header-admin');
    if (!adminBtn || !account) return;
    try {
      const perms = await AdminService.getPermissions(account);
      const canSeeAnyPanel = perms.canViewVoidRun || perms.canViewQuestBadge;
      if (canSeeAnyPanel) {
        adminBtn.classList.remove('hidden');
      } else {
        adminBtn.classList.add('hidden');
      }
    } catch (err) {
      console.warn('Failed to determine admin status:', err);
      adminBtn.classList.add('hidden');
    }
  }

  openAdminPanel() {
    if (!this.adminModal || !this.account) return;
    this.adminModal.open(this.account);
  }

  updateXP(xp, level) {
    this.xp = xp;
    this.level = level;

    // Calculate progress
    const startXP = level * (level - 1) * 50;
    const endXP = (level + 1) * level * 50;
    const totalNeeded = endXP - startXP;
    const currentProgress = xp - startXP;
    const percentage = Math.min(100, Math.max(0, (currentProgress / totalNeeded) * 100));

    // Update DOM
    const levelNum = this.element.querySelector('.level-num');
    const xpBar = this.element.querySelector('.xp-bar-fill');
    const xpText = this.element.querySelector('.xp-text');

    if (levelNum) levelNum.textContent = `LEVEL ${level}`;
    if (xpBar) xpBar.style.width = `${percentage}%`;
    if (xpText) xpText.textContent = `${Math.floor(currentProgress)} / ${totalNeeded} XP`;
  }

  getAccount() {
    return this.account;
  }

  getIsConnected() {
    return this.isConnected;
  }
}

export default Header;

