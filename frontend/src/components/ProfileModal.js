/**
 * ProfileModal Component
 * Shows user profile with 3D character viewer
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ethers } from 'ethers';
import { ProfileService } from '../services/ProfileService.js';
import { NFTService } from '../services/NFTService.js';
import { SomniaNameService } from '../services/SomniaNameService.js';
import CostumeService from '../services/CostumeService.js';

// Order legendary costumes from cheapest to most expensive for UI (green -> purple -> astral -> red).
const LEGENDARY_COSTUME_IDS = ['legendary_green', 'legendary_purple', 'legendary', 'legendary_red'];
const LEGENDARY_COSTUME_NAMES = {
  legendary: 'Astral Sovereign',
  legendary_red: 'Crimson Sovereign',
  legendary_green: 'Verdant Sovereign',
  legendary_purple: 'Violet Sovereign',
};

export class ProfileModal {
  constructor() {
    this.element = null;
    this.isOpen = false;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.character = null;
    this.animationId = null;
    this.isDragging = false;
    this.previousMousePosition = { x: 0, y: 0 };
    this.currentAddress = null; // Track current address for updates
    this.currentSomName = null; // Somnia domain name (.somi)
    this.characterNeonMat = null; // Store reference for updates
    this.characterVisorMat = null; // Store reference for visor updates
    this.characterThrusterMat = null; // Store reference for thruster updates
    this.currentLevel = 1; // Track current level
    this.selectedColor = null; // Selected color (cyan, orange, red, legendary)
    this.legendaryCrown = null; // Crown for legendary skin
    this.legendaryBackBase = null; // base.glb on back (Somnia logo) for legendary preview
    this.legendaryAnimationTime = 0; // Animation time for legendary effects
    this.currentLegendaryAccentHex = null; // Stored accent for animate (avoids reading black from material)
    this.ownsLegendary = false; // Kept for backward compatibility
    this.ownedCostumes = {}; // { legendary: true, legendary_red: true, ... }
    this.legendaryPurchasing = false; // Purchase in progress flag
    this.create();
  }

  create() {
    this.element = document.createElement('div');
    this.element.id = 'profile-modal-overlay';
    this.element.innerHTML = `
      <div class="profile-modal">
        <div class="profile-header">
          <div class="profile-title-section">
            <h2 class="profile-title">MY PROFILE</h2>
            <span class="profile-subtitle">TITAN PILOT DATA</span>
          </div>
          <button class="profile-close-btn">×</button>
        </div>
        
        <div class="profile-content">
          <div class="profile-left">
            <div class="character-viewer">
              <canvas id="character-canvas"></canvas>
              <div class="character-hint">DRAG TO ROTATE</div>
            </div>
            <div class="character-name">TITAN MECH</div>
            <div class="character-color-selector">
              <div class="color-selector-title">CHARACTER COLOR</div>
              <div class="color-options"></div>
            </div>
          </div>
          
          <div class="profile-right">
            <div class="profile-section">
              <div class="section-title">IDENTITY</div>
              <div class="somnia-domain-display hidden">
                <span class="som-domain-label">.SOMI DOMAIN</span>
                <span class="som-domain-name">Loading...</span>
              </div>
              <div class="wallet-display">
                <span class="wallet-label">WALLET</span>
                <div class="wallet-address-row">
                  <span class="wallet-full-address">Loading...</span>
                  <button class="copy-btn" title="Copy">⧉</button>
                </div>
              </div>
            </div>
            
            <div class="profile-section">
              <div class="section-title">LEVEL & XP</div>
              <div class="level-display">
                <div class="level-badge">LVL <span class="level-number">1</span></div>
                <div class="xp-bar-wrapper">
                  <div class="xp-bar-container">
                    <div class="xp-bar">
                      <div class="xp-fill"></div>
                    </div>
                  </div>
                  <div class="xp-text"><span class="next-level-xp">0 / 100 XP</span></div>
                </div>
              </div>
            </div>
            
            <div class="profile-section">
              <div class="section-title">STATS</div>
              <div class="stats-grid">
                <div class="stat-item stat-swap">
                  <span class="stat-value swaps-count">0</span>
                  <span class="stat-label">SWAPS</span>
                </div>
                <div class="stat-item stat-lend">
                  <span class="stat-value lending-count">0</span>
                  <span class="stat-label">LENDING</span>
                </div>
                <div class="stat-item stat-mint">
                  <span class="stat-value minted-count">0</span>
                  <span class="stat-label">MINTED</span>
                </div>
                <div class="stat-item stat-games">
                  <span class="stat-value games-count">0</span>
                  <span class="stat-label">GAMES</span>
                </div>
              </div>
            </div>
            
            <div class="profile-section owned-costumes-section">
              <div class="section-title">OWNED COSTUMES</div>
              <div class="owned-costumes-list"></div>
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(this.element);

    // Event listeners
    this.element.querySelector('.profile-close-btn').addEventListener('click', () => this.close());
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });
    this.element.querySelector('.copy-btn').addEventListener('click', () => this.copyAddress());

    // Character rotation
    const canvas = this.element.querySelector('#character-canvas');
    canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
    canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
    canvas.addEventListener('mouseup', () => this.onMouseUp());
    canvas.addEventListener('mouseleave', () => this.onMouseUp());
    
    // Touch support
    canvas.addEventListener('touchstart', (e) => this.onTouchStart(e));
    canvas.addEventListener('touchmove', (e) => this.onTouchMove(e));
    canvas.addEventListener('touchend', () => this.onMouseUp());

    // Dynamic Updates (XP Gained, etc.)
    window.addEventListener('xpGained', (e) => {
      if (this.isOpen && this.currentAddress) {
        // We can optimistically update UI or refetch
        // Here we assume ProfileService has updated state, let's refetch to be sure
        this.refreshProfile();
      }
    });
    
    // Listen for new NFTs
    window.addEventListener('nftMinted', () => {
      if (this.isOpen && this.currentAddress) {
        this.loadProfile(this.currentAddress);
      }
    }); 

    // Listen for stats updates (games played, swaps, lending, etc.)
    window.addEventListener('statsUpdated', (e) => {
      const walletAddress = e?.detail?.walletAddress;
      if (this.isOpen && this.currentAddress && walletAddress) {
        if (walletAddress.toLowerCase() === this.currentAddress.toLowerCase()) {
          this.refreshProfile();
        }
      }
    });

    // When a costume is purchased (from profile or market), refresh ownership so it appears in profile
    window.addEventListener('legendaryPurchased', async (e) => {
      const walletAddress = e?.detail?.walletAddress;
      if (!this.currentAddress || !walletAddress || walletAddress.toLowerCase() !== this.currentAddress.toLowerCase()) return;
      await this.refreshOwnedCostumes();
    });
  }

  async refreshOwnedCostumes() {
    if (!this.currentAddress) return;
    const results = await Promise.all(
      LEGENDARY_COSTUME_IDS.map(id =>
        CostumeService.checkOwnership(this.currentAddress, id).then(r => ({ id, owned: r.owned })).catch(() => ({ id, owned: false }))
      )
    );
    results.forEach(({ id, owned }) => {
      this.ownedCostumes[id] = owned;
      if (id === 'legendary') this.ownsLegendary = owned;
    });
    this.updateOwnedCostumes();
    this.updateColorSelector(this.currentLevel);
  }

  async open(walletAddress, options = {}) {
    this.currentAddress = walletAddress;
    this.currentSomName = null;
    this.ownsLegendary = false;
    this.ownedCostumes = {};
    this.isOpen = true;
    // Don't show modal until profile + costume selection are loaded (so correct costume shows as Selected)
    this.element.classList.remove('active');
    document.body.classList.remove('profile-open');

    // Resolve domain + check ownership for all legendary costumes in parallel
    const ownershipPromises = LEGENDARY_COSTUME_IDS.map(id =>
      CostumeService.checkOwnership(walletAddress, id).then(r => ({ id, owned: r.owned })).catch(() => ({ id, owned: false }))
    );
    const [domainResult, ...ownershipResults] = await Promise.allSettled([
      SomniaNameService.getPrimarySomName(walletAddress).then(somName => {
        if (somName) { this.currentSomName = somName; this.updateSomniaDisplay(somName); }
        else { this.hideSomniaDisplay(); }
      }),
      ...ownershipPromises,
    ]);

    ownershipResults.forEach((result, i) => {
      if (result.status === 'fulfilled' && result.value) {
        const { id, owned } = result.value;
        this.ownedCostumes[id] = owned;
        if (id === 'legendary') this.ownsLegendary = owned;
      }
    });

    await this.refreshProfile();

    // Now show modal so user always sees correct costume as Selected
    this.element.classList.add('active');
    document.body.classList.add('profile-open');
    setTimeout(() => this.init3DViewer(), 100);

    // If opened from header market icon, show Astral Sovereign purchase overlay
    if (options.openToCostumeMarket) {
      setTimeout(() => this.showLegendaryPurchase(), 400);
    }
  }

  updateSomniaDisplay(somName) {
    const domainDisplay = this.element.querySelector('.somnia-domain-display');
    const domainName = this.element.querySelector('.som-domain-name');
    
    if (domainDisplay && domainName) {
      domainName.textContent = somName;
      domainDisplay.classList.remove('hidden');
    }
  }

  hideSomniaDisplay() {
    const domainDisplay = this.element.querySelector('.somnia-domain-display');
    if (domainDisplay) {
      domainDisplay.classList.add('hidden');
    }
  }

  async refreshProfile() {
    if (!this.currentAddress) return;
    
    // Prefer in-memory current profile (what the character is actually wearing in-game) when same wallet
    const currentProfile = ProfileService.getCurrentProfile && ProfileService.getCurrentProfile();
    const profileFromGame = currentProfile && String(currentProfile.wallet_address || '').toLowerCase() === String(this.currentAddress).toLowerCase()
      ? currentProfile
      : null;

    // Fetch fresh data from backend
    const profile = await ProfileService.getProfile(this.currentAddress);
    if (profile) {
      this.updateUI(profile);
      
      const newLevel = parseInt(profile.level || 1);
      const previousLevel = this.currentLevel || 1;
      this.currentLevel = newLevel;

      // Primary: use visual_config from the profile that reflects what the character is actually wearing
      const sourceConfig = profileFromGame?.visual_config || profile.visual_config;
      if (sourceConfig && sourceConfig.lightColor) {
        const savedColor = this.getColorNameFromHex(sourceConfig.lightColor, { visual_config: sourceConfig });
        if (savedColor && this.isColorAvailable(savedColor, newLevel)) {
          this.selectedColor = savedColor;
        }
      }
      // Fallback: localStorage then level-based default
      if (!this.selectedColor) {
        this.selectedColor = this.getSelectedColor(newLevel);
      }

      if (this.character && this.characterNeonMat) {
        this.applyColor(this.selectedColor);
      }
      this.updateColorSelector(newLevel);
      this.updateCharacterVisuals(newLevel);

      // Auto-select new color only if level increased (not on every open)
      if (newLevel > previousLevel) {
        const newColor = this.getSelectedColor(newLevel);
        if (newColor !== this.selectedColor) {
          this.applyColor(newColor);
          this.updateColorSelector(newLevel);
        }
      }
    }
    this.updateOwnedCostumes();
  }

  /**
   * Updates the OWNED COSTUMES section with costumes the user owns (e.g. Astral Sovereign).
   */
  updateOwnedCostumes() {
    const listEl = this.element.querySelector('.owned-costumes-list');
    if (!listEl) return;

    listEl.innerHTML = '';
    const owned = LEGENDARY_COSTUME_IDS
      .filter(id => this.ownedCostumes[id])
      .map(id => ({ id, name: LEGENDARY_COSTUME_NAMES[id] || id }));

    owned.forEach(c => {
      const card = document.createElement('div');
      card.className = 'owned-costume-card';
      card.dataset.costumeId = c.id;
      card.innerHTML = `<span class="owned-costume-name">${c.name}</span>`;
      card.addEventListener('click', () => this.selectColor(c.id));
      listEl.appendChild(card);
    });
  }

  updateCharacterVisuals(level) {
    const lvl = parseInt(level || 1);
    this.currentLevel = lvl; // Update currentLevel
    
    // Update color selector first (doesn't need characterNeonMat)
    this.updateColorSelector(lvl);
    
    // Apply color to character if materials exist
    if (this.characterNeonMat) {
      const selectedColor = this.getSelectedColor(lvl);
      this.applyColor(selectedColor);
    }
  }

  getSelectedColor(level) {
    const lvl = parseInt(level || 1);
    // Prefer already-set selection (e.g. from profile.visual_config when modal opened) so "Selected" matches what character actually wears
    if (this.selectedColor && this.isColorAvailable(this.selectedColor, lvl)) {
      return this.selectedColor;
    }
    // Then localStorage
    const savedColor = localStorage.getItem(`characterColor_${this.currentAddress}`);
    if (savedColor && this.isColorAvailable(savedColor, lvl)) {
      return savedColor;
    }
    // Fallback by level
    if (lvl >= 7) return 'red';
    if (lvl >= 3) return 'orange';
    return 'cyan';
  }

  getColorNameFromHex(hexColor, profile = null) {
    const raw = (hexColor || '').toString().trim();
    const hex = raw.toLowerCase().replace('#', '').replace(/\s/g, '');
    if (!hex) return null;
    const vc = profile?.visual_config || profile;
    const modelType = (vc?.modelType || vc?.modeltype || '').toLowerCase();
    const isLegendary = modelType === 'legendary';
    // 0xff0022 = level 7 red and Crimson Sovereign; use modelType to distinguish
    if (hex === 'ff0022' && isLegendary) return 'legendary_red';
    const colorMap = {
      '00ffff': 'cyan', '00ffcc': 'cyan',
      'ffaa00': 'orange', 'ff0022': 'red',
      'e8f4ff': 'legendary', 'd0e8ff': 'legendary',
      'ff2244': 'legendary_red', 'dd1144': 'legendary_red',
      '22ff88': 'legendary_green', '11dd66': 'legendary_green',
      'aa66ff': 'legendary_purple', '8844dd': 'legendary_purple',
    };
    return colorMap[hex] || null;
  }

  isColorAvailable(color, level) {
    if (color === 'cyan') return true;
    if (color === 'orange') return level >= 3;
    if (color === 'red') return level >= 7;
    if (LEGENDARY_COSTUME_IDS.includes(color)) return !!this.ownedCostumes[color];
    return false;
  }

  applyColor(colorName) {
    if (!this.characterNeonMat) return;
    
    this.selectedColor = colorName;
    
    let neonColor, visorColor, thrusterColor;
    
    switch (colorName) {
      case 'legendary':
        neonColor = 0xe8f4ff;
        visorColor = 0xd0e8ff;
        thrusterColor = 0xe8f4ff;
        if (this.legendaryCrown) this.legendaryCrown.visible = true;
        break;
      case 'legendary_red':
        neonColor = 0xff0022; // Same neon dark red as level 7 (Crimson Sovereign)
        visorColor = 0xff0022;
        thrusterColor = 0xff0022;
        if (this.legendaryCrown) this.legendaryCrown.visible = true;
        break;
      case 'legendary_green':
        neonColor = 0x22ff88;
        visorColor = 0x11dd66;
        thrusterColor = 0x22ff88;
        if (this.legendaryCrown) this.legendaryCrown.visible = true;
        break;
      case 'legendary_purple':
        neonColor = 0xaa66ff;
        visorColor = 0x8844dd;
        thrusterColor = 0xaa66ff;
        if (this.legendaryCrown) this.legendaryCrown.visible = true;
        break;
      case 'orange':
        neonColor = 0xffaa00;
        visorColor = 0xffaa00;
        thrusterColor = 0xffaa00;
        // Hide crown
        if (this.legendaryCrown) {
          this.legendaryCrown.visible = false;
        }
        // Reset materials (no emissive for MeshBasicMaterial)
        // Materials will be reset by color change
        break;
      case 'red':
        neonColor = 0xff0022;
        visorColor = 0xff0022;
        thrusterColor = 0xff0022;
        // Hide crown
        if (this.legendaryCrown) {
          this.legendaryCrown.visible = false;
        }
        // Reset materials (no emissive for MeshBasicMaterial)
        // Materials will be reset by color change
        break;
      case 'cyan':
      default:
        neonColor = 0x00ffcc;
        visorColor = 0x00ffff;
        thrusterColor = 0x00ffcc;
        // Hide crown
        if (this.legendaryCrown) {
          this.legendaryCrown.visible = false;
        }
        // Reset materials (no emissive for MeshBasicMaterial)
        // Materials will be reset by color change
        break;
    }
    
    this.characterNeonMat.color.setHex(neonColor);
    if (this.characterVisorMat) this.characterVisorMat.color.setHex(visorColor);
    if (this.characterThrusterMat) this.characterThrusterMat.color.setHex(thrusterColor);

    // Store accent for animate() so shimmer never reads stale/black from material
    if (LEGENDARY_COSTUME_IDS.includes(colorName)) {
      this.currentLegendaryAccentHex = neonColor;
    } else {
      this.currentLegendaryAccentHex = null;
    }

    // Update crown materials to match legendary variant (so crown is red/green/purple when applicable)
    if (this.legendaryCrown && LEGENDARY_COSTUME_IDS.includes(colorName)) {
      this.legendaryCrown.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.color.setHex(neonColor);
          if (child.material.opacity !== undefined) child.material.opacity = 1.0;
        }
      });
    }

    // Show/hide and color base.glb (Somnia logo on back) for legendary preview
    if (this.legendaryBackBase) {
      this.legendaryBackBase.visible = LEGENDARY_COSTUME_IDS.includes(colorName);
      if (this.legendaryBackBase.visible) {
        this.legendaryBackBase.traverse((child) => {
          if (child.isMesh && child.material) {
            child.material.color.setHex(neonColor);
          }
        });
      }
    }
    
    // Save to database (visual_config)
    if (this.currentAddress) {
      const isLegendaryVariant = LEGENDARY_COSTUME_IDS.includes(colorName);
      const visualConfig = {
        lightColor: '#' + neonColor.toString(16).padStart(6, '0'),
        modelType: isLegendaryVariant ? 'legendary' : 'standard',
        aura: isLegendaryVariant ? 'rainbow' : 'none'
      };
      
      // Save to localStorage (fallback/cache)
      localStorage.setItem(`characterColor_${this.currentAddress}`, colorName);
      
      // Save to database via ProfileService
      ProfileService.updateVisualConfig(this.currentAddress, visualConfig).catch(err => {
        console.error('Failed to save visual config to database:', err);
      });
    }
    
    // Dispatch event to update game character
    window.dispatchEvent(new CustomEvent('characterColorChanged', {
      detail: { color: colorName, colorHex: neonColor }
    }));
  }

  updateColorSelector(level) {
    const colorOptions = this.element.querySelector('.color-options');
    if (!colorOptions) return;
    
    // Ensure level is a number - prioritize parameter, then currentLevel, then default to 1
    let lvl = 1;
    if (level !== undefined && level !== null) {
      lvl = parseInt(level);
    } else if (this.currentLevel) {
      lvl = parseInt(this.currentLevel);
    }
    
    // Ensure lvl is valid
    if (isNaN(lvl) || lvl < 1) {
      lvl = 1;
    }
    
    colorOptions.innerHTML = '';
    
    // Level-based colors (top row)
    const levelColors = [
      { name: 'cyan', label: 'LVL 1', hex: 0x00ffff, available: true, unlockLevel: 1 },
      { name: 'orange', label: 'LVL 3', hex: 0xffaa00, available: lvl >= 3, unlockLevel: 3 },
      { name: 'red', label: 'LVL 7', hex: 0xff0022, available: lvl >= 7, unlockLevel: 7 }
    ];
    
    // Create top row for level-based colors
    const topRow = document.createElement('div');
    topRow.className = 'color-row color-row-level';
    
    levelColors.forEach(color => {
      const colorBtn = document.createElement('button');
      colorBtn.className = `color-option ${color.name}`;
      colorBtn.dataset.color = color.name;
      
      const isAvailable = color.available;
      
      if (!isAvailable) {
        colorBtn.classList.add('locked');
        colorBtn.disabled = true;
      } else {
        colorBtn.disabled = false;
      }
      
      if (this.selectedColor === color.name) {
        colorBtn.classList.add('selected');
      }
      
      const levelLabel = isAvailable ? color.label : `Level up to ${color.unlockLevel}`;
      colorBtn.innerHTML = `
        ${!isAvailable ? '<span class="lock-icon level-lock-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg></span>' : ''}
        <div class="color-preview ${!isAvailable ? 'color-preview-locked' : ''}" style="background-color: #${color.hex.toString(16).padStart(6, '0')}"></div>
        <span class="color-label">${levelLabel}</span>
        <span class="color-option-selected">Selected</span>
        ${isAvailable ? '<button type="button" class="color-option-select-btn">Select</button>' : ''}
      `;
      if (isAvailable) {
        colorBtn.addEventListener('click', (e) => {
          if (e.target.closest('.color-option-select-btn')) e.preventDefault();
          this.selectColor(color.name);
        });
        const selectBtn = colorBtn.querySelector('.color-option-select-btn');
        if (selectBtn) {
          selectBtn.addEventListener('click', (e) => { e.stopPropagation(); this.selectColor(color.name); });
        }
      }
      
      topRow.appendChild(colorBtn);
    });
    
    colorOptions.appendChild(topRow);

    // Legendary variants: order cheapest to most expensive (green -> purple -> astral -> red)
    const legendaryVariants = [
      { name: 'legendary_green', label: 'Verdant Sovereign', hex: 0x22ff88 },
      { name: 'legendary_purple', label: 'Violet Sovereign', hex: 0xaa66ff },
      { name: 'legendary', label: 'Astral Sovereign', hex: 0xe8f4ff },
      { name: 'legendary_red', label: 'Crimson Sovereign', hex: 0xff0022 },
    ];

    const legendaryRow = document.createElement('div');
    legendaryRow.className = 'color-row color-row-legendary';

    legendaryVariants.forEach(variant => {
      const owned = !!this.ownedCostumes[variant.name];
      const btn = document.createElement('button');
      btn.className = `color-option color-option-legendary ${variant.name}`;
      btn.dataset.color = variant.name;
      if (!owned) btn.classList.add('locked');
      if (this.selectedColor === variant.name && owned) btn.classList.add('selected');

      const marketIcon = !owned ? '<span class="market-icon" title="Open Costume Market" aria-label="Open Costume Market"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg></span>' : '';
      btn.innerHTML = `
        ${marketIcon}
        <div class="color-preview color-preview-hexagon" style="background-color: #${variant.hex.toString(16).padStart(6, '0')}"></div>
        <span class="color-label">${variant.label}</span>
        <span class="color-option-selected">Selected</span>
        ${owned ? '<button type="button" class="color-option-select-btn">Select</button>' : ''}
      `;
      btn.addEventListener('click', (e) => {
        if (e.target.closest('.color-option-select-btn')) e.preventDefault();
        if (e.target.closest('.market-icon')) {
          e.preventDefault();
          e.stopPropagation();
          this.openCostumeMarket();
          return;
        }
        if (owned) {
          this.selectColor(variant.name);
        } else {
          this.openCostumeMarket();
        }
      });
      const selectBtn = btn.querySelector('.color-option-select-btn');
      if (selectBtn) {
        selectBtn.addEventListener('click', (e) => { e.stopPropagation(); this.selectColor(variant.name); });
      }
      legendaryRow.appendChild(btn);
    });

    colorOptions.appendChild(legendaryRow);
  }

  selectColor(colorName) {
    const lvl = parseInt(this.currentLevel || 1);
    
    // Double-check availability
    if (!this.isColorAvailable(colorName, lvl)) {
      console.warn(`Color ${colorName} not available for level ${lvl}`);
      return;
    }
    
    // Apply color
    this.applyColor(colorName);
    
    // Update selector UI
    this.updateColorSelector(lvl);
  }

  /**
   * Close profile and open the costume market modal (dispatches event for main to handle).
   */
  openCostumeMarket() {
    const addr = this.currentAddress || null;
    this.close();
    window.dispatchEvent(new CustomEvent('openCostumeMarket', { detail: { walletAddress: addr } }));
  }

  showLegendaryPurchase() {
    if (this.legendaryPurchasing) return;

    const existing = this.element.querySelector('.legendary-purchase-overlay');
    if (existing) { this.disposePurchasePreview(); existing.remove(); }

    const overlay = document.createElement('div');
    overlay.className = 'legendary-purchase-overlay';
    overlay.innerHTML = `
      <div class="legendary-purchase-card">
        <button class="legendary-purchase-close">&times;</button>
        <div class="legendary-preview-viewer">
          <canvas id="legendary-preview-canvas"></canvas>
          <div class="legendary-preview-hint">DRAG TO ROTATE</div>
        </div>
        <h3 class="legendary-purchase-title">Astral Sovereign</h3>
        <p class="legendary-purchase-desc">
          Unlock the legendary crystal costume with crown, aura, shoulder orbs, and particle effects.
        </p>
        <div class="legendary-purchase-price">
          <img src="/avapng.png" class="legendary-somi-logo" alt="AVAX" onerror="this.style.display='none'" />
          <span id="legendary-price-label">0.1 SOMI</span>
        </div>
        <button class="legendary-purchase-btn" id="legendary-buy-btn">Purchase</button>
        <div class="legendary-purchase-status" id="legendary-purchase-status"></div>
      </div>
    `;

    this.element.querySelector('.profile-modal').appendChild(overlay);

    const closeOverlay = () => { this.disposePurchasePreview(); overlay.remove(); };
    overlay.querySelector('.legendary-purchase-close').addEventListener('click', closeOverlay);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeOverlay(); });

    overlay.querySelector('#legendary-buy-btn').addEventListener('click', () => {
      this.executeLegendaryPurchase(overlay);
    });

    CostumeService.getCostumeInfo('legendary').then(info => {
      const priceLabel = overlay.querySelector('#legendary-price-label');
      if (priceLabel && info.price) priceLabel.textContent = `${info.price} SOMI`;
    }).catch(() => {});

    // Initialize 3D preview after DOM layout completes
    requestAnimationFrame(() => {
      requestAnimationFrame(() => this.initPurchasePreview(overlay));
    });
  }

  initPurchasePreview(overlay) {
    const canvas = overlay.querySelector('#legendary-preview-canvas');
    const container = overlay.querySelector('.legendary-preview-viewer');
    if (!canvas || !container) return;

    const w = container.clientWidth || 300;
    const h = container.clientHeight || 200;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x08050f);

    const camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 100);
    camera.position.set(0, 1.5, 5);
    camera.lookAt(0, 1, 0);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    scene.add(new THREE.AmbientLight(0x6644aa, 0.5));
    const front = new THREE.DirectionalLight(0xe8f4ff, 1.2);
    front.position.set(2, 3, 4);
    scene.add(front);
    const back = new THREE.DirectionalLight(0x8888ff, 0.4);
    back.position.set(-2, 2, -3);
    scene.add(back);

    const character = this.buildPreviewCharacter();
    scene.add(character);

    const grid = new THREE.GridHelper(6, 12, 0x220044, 0x110022);
    grid.position.y = -0.5;
    scene.add(grid);

    // Legendary effects for preview
    const crown = this.buildPreviewCrown();
    character.add(crown);

    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.1;
    character.add(aura);

    const orbGeo = new THREE.SphereGeometry(0.15, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.85 });
    const orbL = new THREE.Mesh(orbGeo, orbMat.clone());
    orbL.position.set(-0.75, 1.75, 0);
    character.add(orbL);
    const orbR = new THREE.Mesh(orbGeo, orbMat.clone());
    orbR.position.set(0.75, 1.75, 0);
    character.add(orbR);

    // Drag to rotate
    let dragging = false;
    let prevX = 0;
    canvas.addEventListener('mousedown', (e) => { dragging = true; prevX = e.clientX; });
    canvas.addEventListener('mousemove', (e) => { if (dragging) { character.rotation.y += (e.clientX - prevX) * 0.01; prevX = e.clientX; } });
    canvas.addEventListener('mouseup', () => { dragging = false; });
    canvas.addEventListener('mouseleave', () => { dragging = false; });
    canvas.addEventListener('touchstart', (e) => { dragging = true; prevX = e.touches[0].clientX; });
    canvas.addEventListener('touchmove', (e) => { if (dragging) { character.rotation.y += (e.touches[0].clientX - prevX) * 0.01; prevX = e.touches[0].clientX; } });
    canvas.addEventListener('touchend', () => { dragging = false; });

    let t = 0;
    const animate = () => {
      this._purchaseAnimId = requestAnimationFrame(animate);
      t += 0.016;

      if (!dragging) character.rotation.y += 0.005;

      // Crown animation
      crown.rotation.y = t * 0.3;
      const pulse = Math.sin(t * 1.5) * 0.03 + 1;
      crown.scale.set(pulse, pulse, pulse);

      // Aura animation
      aura.rotation.set(-Math.PI / 2, 0, t * 0.5);
      const ap = Math.sin(t * 2) * 0.1 + 1;
      aura.scale.set(ap, ap, 1);
      aura.material.opacity = 0.5 + Math.sin(t * 3) * 0.2;

      // Orb animation
      const orbF = Math.sin(t * 2) * 0.06;
      const orbG = 0.75 + Math.sin(t * 3) * 0.2;
      orbL.position.y = 1.75 + orbF;
      orbR.position.y = 1.75 + orbF;
      orbL.material.opacity = orbG;
      orbR.material.opacity = orbG;

      renderer.render(scene, camera);
    };
    animate();

    this._purchaseRenderer = renderer;
    this._purchaseScene = scene;
  }

  buildPreviewCharacter() {
    const group = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a3a45, emissive: 0x101015, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.3 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x4a4a55, emissive: 0x151518, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.4 });
    const neonMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.9 });
    const visorMat = new THREE.MeshBasicMaterial({ color: 0xd0e8ff, transparent: true, opacity: 0.8 });

    const addMesh = (geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      group.add(m);
      return m;
    };

    addMesh(new THREE.BoxGeometry(0.8, 1.0, 0.5), darkMat, 0, 1.5, 0);
    addMesh(new THREE.BoxGeometry(0.7, 0.3, 0.15), jointMat, 0, 1.7, 0.3);
    addMesh(new THREE.SphereGeometry(0.12, 16, 16), neonMat, 0, 1.5, 0.3);
    addMesh(new THREE.BoxGeometry(0.45, 0.45, 0.4), darkMat, 0, 2.3, 0);
    addMesh(new THREE.BoxGeometry(0.4, 0.15, 0.1), visorMat, 0, 2.35, 0.2);

    const shoulderGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    const armGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8);

    [-0.6, 0.6].forEach(x => {
      addMesh(shoulderGeo, darkMat, x, 1.7, 0);
      addMesh(armGeo, jointMat, x, 1.2, 0);
      const ring = addMesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), neonMat, x, 1.55, 0);
      ring.rotation.x = Math.PI / 2;
    });

    const legGeo = new THREE.BoxGeometry(0.3, 0.8, 0.35);
    [-0.25, 0.25].forEach(x => {
      addMesh(legGeo, darkMat, x, 0.4, 0);
      addMesh(new THREE.PlaneGeometry(0.1, 0.7), neonMat, x, 0.4, 0.18);
    });

    addMesh(new THREE.BoxGeometry(0.5, 0.6, 0.25), jointMat, 0, 1.4, -0.35);
    const thrusterGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.15, 8);
    const thrusterMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff });
    [-0.15, 0.15].forEach(x => addMesh(thrusterGeo, thrusterMat, x, 1.05, -0.35));

    return group;
  }

  buildPreviewCrown() {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.75, 0);
    const s = 1.5;

    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.25 * s, 0.03 * s, 16, 32),
      new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 1.0 })
    );
    base.rotation.x = Math.PI / 2;
    crownGroup.add(base);

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.05 * s, 0.15 * s, 8),
        new THREE.MeshBasicMaterial({ color: 0xd0e8ff, transparent: true, opacity: 1.0 })
      );
      spike.position.set(Math.cos(angle) * 0.25 * s, 0.08 * s, Math.sin(angle) * 0.25 * s);
      spike.rotation.z = Math.cos(angle) * 0.2;
      spike.rotation.x = Math.sin(angle) * 0.2;
      crownGroup.add(spike);
    }

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08 * s, 0),
      new THREE.MeshBasicMaterial({ color: 0xb8e0ff, transparent: true, opacity: 1.0, side: THREE.DoubleSide })
    );
    gem.position.y = 0.12 * s;
    crownGroup.add(gem);

    return crownGroup;
  }

  disposePurchasePreview() {
    if (this._purchaseAnimId) {
      cancelAnimationFrame(this._purchaseAnimId);
      this._purchaseAnimId = null;
    }
    if (this._purchaseRenderer) {
      this._purchaseRenderer.dispose();
      this._purchaseRenderer = null;
    }
    if (this._purchaseScene) {
      this._purchaseScene.clear();
      this._purchaseScene = null;
    }
  }

  async executeLegendaryPurchase(overlay) {
    if (this.legendaryPurchasing) return;
    this.legendaryPurchasing = true;

    const statusEl = overlay.querySelector('#legendary-purchase-status');
    const buyBtn = overlay.querySelector('#legendary-buy-btn');
    buyBtn.disabled = true;
    buyBtn.textContent = 'Processing...';
    statusEl.textContent = '';
    statusEl.className = 'legendary-purchase-status';

    try {
      // Get costume info (treasury address) from backend
      const info = await CostumeService.getCostumeInfo('legendary');
      if (!info.treasuryAddress) {
        throw new Error('Treasury address not configured');
      }

      // Request wallet signer
      if (!window.ethereum) {
        throw new Error('No wallet detected');
      }

      statusEl.textContent = 'Waiting for wallet approval...';
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const signerAddr = (await signer.getAddress()).toLowerCase();

      if (signerAddr !== this.currentAddress.toLowerCase()) {
        throw new Error('Connected wallet does not match profile address');
      }

      const tx = await signer.sendTransaction({
        to: info.treasuryAddress,
        value: ethers.parseEther(info.price || '0.1'),
      });

      statusEl.textContent = 'Transaction sent, confirming...';
      await tx.wait();

      // Verify on backend
      statusEl.textContent = 'Verifying purchase...';
      await CostumeService.verifyPurchase(this.currentAddress, tx.hash, 'legendary');

      this.ownsLegendary = true;
      this.ownedCostumes.legendary = true;
      this.legendaryPurchasing = false;

      statusEl.textContent = 'Purchase successful!';
      statusEl.classList.add('success');
      buyBtn.textContent = 'Purchased ✓';

      this.updateColorSelector(this.currentLevel);
      this.updateOwnedCostumes();

      // Auto-apply legendary
      this.applyColor('legendary');
      this.updateColorSelector(this.currentLevel);

      // Notify game world
      window.dispatchEvent(new CustomEvent('legendaryPurchased', {
        detail: { walletAddress: this.currentAddress },
      }));

      setTimeout(() => overlay.remove(), 1500);
    } catch (err) {
      this.legendaryPurchasing = false;
      buyBtn.disabled = false;
      buyBtn.textContent = 'Purchase';

      let msg = 'Purchase failed';
      if (err.code === 'ACTION_REJECTED' || err.code === 4001) {
        msg = 'Transaction rejected by user';
      } else if (err.message) {
        msg = err.message.length > 80 ? err.message.slice(0, 80) + '...' : err.message;
      }
      statusEl.textContent = msg;
      statusEl.classList.add('error');
    }
  }

  close() {
    this.element.classList.remove('active');
    this.isOpen = false;
    this.currentAddress = null;
    document.body.classList.remove('profile-open');
    this.dispose3DViewer();
  }

  updateUI(profile) {
    // Wallet
    this.element.querySelector('.wallet-full-address').textContent = profile.wallet_address || profile.displayAddress;
    
    // Level & XP
    const level = parseInt(profile.level || 1);
    const xp = parseInt(profile.xp || 0);
    
    // Update currentLevel
    this.currentLevel = level;
    
    this.element.querySelector('.level-number').textContent = level;
    // this.element.querySelector('.current-xp').textContent = xp; // Removed old elem
    
    const nextLevelXP = ProfileService.getXPForNextLevel(level);
    const prevLevelXP = level > 1 ? ProfileService.getXPForNextLevel(level - 1) : 0;
    
    // Prevent division by zero
    const totalRange = nextLevelXP - prevLevelXP;
    const currentProgress = xp - prevLevelXP;
    const progress = totalRange > 0 ? (currentProgress / totalRange) * 100 : 0;
    
    const nextLevelElem = this.element.querySelector('.next-level-xp');
    if (nextLevelElem) {
      nextLevelElem.textContent = `${Math.floor(currentProgress)} / ${totalRange} XP`;
    }
    
    const xpFill = this.element.querySelector('.xp-fill');
    if (xpFill) {
      xpFill.style.width = `${Math.min(Math.max(progress, 0), 100)}%`;
    }
    
    // Stats
    if (profile.stats) {
      this.element.querySelector('.swaps-count').textContent = profile.stats.swapsCompleted || 0;
      this.element.querySelector('.lending-count').textContent = profile.stats.lendingActions || 0;
      this.element.querySelector('.minted-count').textContent = profile.stats.nftsMinted || 0;
      this.element.querySelector('.games-count').textContent = profile.stats.gamesPlayed || 0;
    }
    
  }

  copyAddress() {
    const addressElement = this.element.querySelector('.wallet-full-address');
    const address = addressElement.textContent;
    if (address && address !== 'Loading...') {
      navigator.clipboard.writeText(address).then(() => {
        const btn = this.element.querySelector('.copy-btn');
        const originalText = btn.textContent;
        btn.textContent = '✓';
        setTimeout(() => btn.textContent = originalText, 1500);
      });
    }
  }

  init3DViewer() {
    const canvas = this.element.querySelector('#character-canvas');
    const container = this.element.querySelector('.character-viewer');
    
    if (!container || !canvas) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    // Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0515);

    // Camera
    this.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    this.camera.position.set(0, 1.5, 5);
    this.camera.lookAt(0, 1, 0);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Lights
    const ambientLight = new THREE.AmbientLight(0x6644aa, 0.5);
    this.scene.add(ambientLight);

    const frontLight = new THREE.DirectionalLight(0x00ffcc, 1);
    frontLight.position.set(2, 3, 4);
    this.scene.add(frontLight);

    const backLight = new THREE.DirectionalLight(0xff00ff, 0.5);
    backLight.position.set(-2, 2, -3);
    this.scene.add(backLight);

    // Create character
    this.createCharacter();

    // Grid floor
    const gridHelper = new THREE.GridHelper(6, 12, 0x440066, 0x220033);
    gridHelper.position.y = -0.5;
    this.scene.add(gridHelper);

    // Start animation
    this.animate();
  }

  createCharacter() {
    this.character = new THREE.Group();

    const darkMat = new THREE.MeshStandardMaterial({ 
      color: 0x3a3a45, 
      emissive: 0x101015, 
      emissiveIntensity: 0.5,
      metalness: 0.7,
      roughness: 0.3
    });
    
    const jointMat = new THREE.MeshStandardMaterial({ 
      color: 0x4a4a55, 
      emissive: 0x151518, 
      emissiveIntensity: 0.5,
      metalness: 0.6,
      roughness: 0.4
    });
    
    const neonMat = new THREE.MeshBasicMaterial({ 
      color: 0x00ffcc, 
      transparent: true, 
      opacity: 0.9 
    });
    this.characterNeonMat = neonMat;
    
    const visorMat = new THREE.MeshBasicMaterial({ 
      color: 0x00ffff,
      transparent: true,
      opacity: 0.8
    });
    this.characterVisorMat = visorMat;

    // Torso
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 1.0, 0.5),
      darkMat
    );
    torso.position.y = 1.5;
    this.character.add(torso);

    // Chest plate
    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.3, 0.15),
      jointMat
    );
    chest.position.set(0, 1.7, 0.3);
    this.character.add(chest);

    // Core light
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 16, 16),
      neonMat
    );
    core.position.set(0, 1.5, 0.3);
    this.character.add(core);

    // Head
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.45, 0.4),
      darkMat
    );
    head.position.y = 2.3;
    this.character.add(head);

    // Visor
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.15, 0.1),
      visorMat
    );
    visor.position.set(0, 2.35, 0.2);
    this.character.add(visor);

    // Arms
    const shoulderGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    const armGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8);

    // Left arm
    const leftShoulder = new THREE.Mesh(shoulderGeo, darkMat);
    leftShoulder.position.set(-0.6, 1.7, 0);
    this.character.add(leftShoulder);

    const leftArm = new THREE.Mesh(armGeo, jointMat);
    leftArm.position.set(-0.6, 1.2, 0);
    this.character.add(leftArm);

    const leftRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.03, 8, 16),
      neonMat
    );
    leftRing.rotation.x = Math.PI / 2;
    leftRing.position.set(-0.6, 1.55, 0);
    this.character.add(leftRing);

    // Right arm
    const rightShoulder = new THREE.Mesh(shoulderGeo, darkMat);
    rightShoulder.position.set(0.6, 1.7, 0);
    this.character.add(rightShoulder);

    const rightArm = new THREE.Mesh(armGeo, jointMat);
    rightArm.position.set(0.6, 1.2, 0);
    this.character.add(rightArm);

    const rightRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.03, 8, 16),
      neonMat
    );
    rightRing.rotation.x = Math.PI / 2;
    rightRing.position.set(0.6, 1.55, 0);
    this.character.add(rightRing);

    // Legs
    const legGeo = new THREE.BoxGeometry(0.3, 0.8, 0.35);

    const leftLeg = new THREE.Mesh(legGeo, darkMat);
    leftLeg.position.set(-0.25, 0.4, 0);
    this.character.add(leftLeg);

    const leftLegStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.7),
      neonMat
    );
    leftLegStrip.position.set(-0.25, 0.4, 0.18);
    this.character.add(leftLegStrip);

    const rightLeg = new THREE.Mesh(legGeo, darkMat);
    rightLeg.position.set(0.25, 0.4, 0);
    this.character.add(rightLeg);

    const rightLegStrip = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.7),
      neonMat
    );
    rightLegStrip.position.set(0.25, 0.4, 0.18);
    this.character.add(rightLegStrip);

    // Jetpack
    const jetpack = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.6, 0.25),
      jointMat
    );
    jetpack.position.set(0, 1.4, -0.35);
    this.character.add(jetpack);

    // Thrusters
    const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc }); // Default to match neon
    this.characterThrusterMat = thrusterMat;
    const thrusterGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.15, 8);
    
    const leftThruster = new THREE.Mesh(thrusterGeo, thrusterMat);
    leftThruster.position.set(-0.15, 1.05, -0.35);
    this.character.add(leftThruster);

    const rightThruster = new THREE.Mesh(thrusterGeo, thrusterMat);
    rightThruster.position.set(0.15, 1.05, -0.35);
    this.character.add(rightThruster);

    // Create legendary crown (initially hidden)
    this.createLegendaryCrown();

    this.scene.add(this.character);

    // Load base.glb on back for legendary (Somnia logo), same as in-game
    this.loadLegendaryBackBase();

    // Apply selected color after character is created (use already-synced selectedColor from refreshProfile)
    const colorToApply = this.selectedColor && this.currentLevel && this.isColorAvailable(this.selectedColor, this.currentLevel)
      ? this.selectedColor
      : this.getSelectedColor(this.currentLevel);
    this.applyColor(colorToApply);
    this.updateColorSelector(this.currentLevel);
  }

  createLegendaryCrown() {
    // Create crown group
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.75, 0); // Higher above head
    crownGroup.visible = false; // Hidden by default
    this.legendaryCrown = crownGroup;

    // Scale factor for larger crown
    const crownScale = 1.5; // 50% larger

    // Base crown ring - crystal white-blue, larger and brighter
    const crownBase = new THREE.Mesh(
      new THREE.TorusGeometry(0.25 * crownScale, 0.03 * crownScale, 16, 32),
      new THREE.MeshBasicMaterial({ 
        color: 0xe8f4ff, 
        transparent: true, 
        opacity: 1.0 // Fully opaque for brightness
      })
    );
    crownBase.rotation.x = Math.PI / 2;
    crownGroup.add(crownBase);

    // Crown spikes (5 spikes for royal look) - diamond-like, larger
    const spikeCount = 5;
    for (let i = 0; i < spikeCount; i++) {
      const angle = (i / spikeCount) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.05 * crownScale, 0.15 * crownScale, 8),
        new THREE.MeshBasicMaterial({ 
          color: 0xd0e8ff, 
          transparent: true, 
          opacity: 1.0 // Fully opaque for brightness
        })
      );
      spike.position.set(
        Math.cos(angle) * 0.25 * crownScale,
        0.08 * crownScale,
        Math.sin(angle) * 0.25 * crownScale
      );
      spike.rotation.z = Math.cos(angle) * 0.2;
      spike.rotation.x = Math.sin(angle) * 0.2;
      crownGroup.add(spike);
    }

    // Center gem (diamond-like) - brightest crystal, larger
    const centerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08 * crownScale, 0),
      new THREE.MeshBasicMaterial({ 
        color: 0xb8e0ff, 
        transparent: true, 
        opacity: 1.0, // Fully opaque for brightness
        side: THREE.DoubleSide
      })
    );
    centerGem.position.y = 0.12 * crownScale;
    crownGroup.add(centerGem);

    // Remove glow effect - crown itself should be bright and shiny
    // No crownGlow mesh added

    this.character.add(crownGroup);
  }

  /**
   * Load base.glb and attach behind character (Somnia logo on back), same as in-game legendary.
   */
  loadLegendaryBackBase() {
    const group = new THREE.Group();
    group.position.set(0, 1.35, -0.52);
    group.rotation.y = Math.PI;
    group.visible = false;
    this.legendaryBackBase = group;
    this.character.add(group);

    const loader = new GLTFLoader();
    loader.load('/base.glb', (gltf) => {
      const model = gltf.scene;
      model.scale.set(0.32, 0.32, 0.32);
      const hex = this.currentLegendaryAccentHex ?? 0xe8f4ff;
      model.traverse((child) => {
        if (child.isMesh) {
          child.material = new THREE.MeshBasicMaterial({
            color: hex,
            transparent: true,
            opacity: 1.0,
            fog: false
          });
          child.frustumCulled = false;
        }
      });
      group.add(model);
      group.visible = LEGENDARY_COSTUME_IDS.includes(this.selectedColor);
    }, undefined, (err) => {
      console.warn('ProfileModal: base.glb load failed (legendary back preview)', err);
    });
  }

  animate() {
    if (!this.isOpen || !this.renderer) return;

    this.animationId = requestAnimationFrame(() => this.animate());
    
    // Legendary variant animation (crown rotation, pulse, shimmer) for all legendary costumes
    if (this.legendaryCrown && LEGENDARY_COSTUME_IDS.includes(this.selectedColor)) {
      this.legendaryAnimationTime += 0.016; // ~60fps
      this.legendaryCrown.rotation.y = this.legendaryAnimationTime * 0.3; // Slow rotation
      const pulse = Math.sin(this.legendaryAnimationTime * 1.5) * 0.03 + 1;
      this.legendaryCrown.scale.set(pulse, pulse, pulse);
      // Use stored accent so we never overwrite with black (getHex() can be 0 in some frames)
      const accentHex = this.currentLegendaryAccentHex ?? 0xe8f4ff;
      const baseColor = new THREE.Color(accentHex);
      const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2.5) * 0.15;
      baseColor.multiplyScalar(brightness);
      this.legendaryCrown.traverse((child) => {
        if (child.isMesh && child.material) {
          child.material.color.copy(baseColor);
          child.material.opacity = 1.0;
        }
      });
      if (this.characterNeonMat) {
        const neonBright = 0.95 + Math.sin(this.legendaryAnimationTime * 2) * 0.05;
        const neonColor = new THREE.Color(accentHex);
        neonColor.multiplyScalar(neonBright);
        this.characterNeonMat.color.copy(neonColor);
      }
      if (this.characterVisorMat) {
        const visorBright = 0.95 + Math.sin(this.legendaryAnimationTime * 2.2) * 0.05;
        const visorColor = new THREE.Color(accentHex);
        visorColor.multiplyScalar(visorBright);
        this.characterVisorMat.color.copy(visorColor);
      }
    }
    
    // Subtle idle animation
    if (this.character && !this.isDragging) {
      this.character.rotation.y += 0.003;
    }
    
    this.renderer.render(this.scene, this.camera);
  }

  onMouseDown(e) {
    this.isDragging = true;
    this.previousMousePosition = { x: e.clientX, y: e.clientY };
  }

  onMouseMove(e) {
    if (!this.isDragging || !this.character) return;
    
    const deltaX = e.clientX - this.previousMousePosition.x;
    this.character.rotation.y += deltaX * 0.01;
    this.previousMousePosition = { x: e.clientX, y: e.clientY };
  }

  onMouseUp() {
    this.isDragging = false;
  }

  onTouchStart(e) {
    this.isDragging = true;
    this.previousMousePosition = { 
      x: e.touches[0].clientX, 
      y: e.touches[0].clientY 
    };
  }

  onTouchMove(e) {
    if (!this.isDragging || !this.character) return;
    
    const deltaX = e.touches[0].clientX - this.previousMousePosition.x;
    this.character.rotation.y += deltaX * 0.01;
    this.previousMousePosition = { 
      x: e.touches[0].clientX, 
      y: e.touches[0].clientY 
    };
  }

  dispose3DViewer() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    
    if (this.scene) {
      this.scene.clear();
      this.scene = null;
    }
    
    this.character = null;
    this.legendaryCrown = null;
    this.legendaryBackBase = null;
  }

  destroy() {
    this.dispose3DViewer();
    if (this.element && this.element.parentNode) {
      this.element.parentNode.removeChild(this.element);
    }
  }

  /**
   * Load user NFTs from blockchain
   * @param {string} address - Wallet address
   * @param {Object} profile - User profile
   */
  async loadUserNFTs(address, profile) {
    // Check if modal is still open
    if (!this.isOpen) {
      return;
    }

    const nftGrid = this.element.querySelector('.nft-grid');
    const noNfts = this.element.querySelector('.no-nfts');
    const nftCount = this.element.querySelector('.nft-count');

    // First show profile NFTs immediately (non-blocking)
    const profileNFTs = profile.nfts || [];
    if (profileNFTs.length > 0) {
      this.displayNFTs(profileNFTs);
    }

    // Then try to load from blockchain in background (non-blocking, delayed)
    setTimeout(async () => {
      // Check again if modal is still open
      if (!this.isOpen) {
        return;
      }

      try {
        // Try to load from blockchain
        const { getNFTConfig } = await import('../config/nft.config.js');
        const config = getNFTConfig();
        
        // Check if contract address is configured
        if (!config.contractAddress || config.contractAddress === '0x0000000000000000000000000000000000000000') {
          return; // Contract not configured, keep profile NFTs
        }

        // Only initialize if not already initialized (to avoid performance issues)
        if (!NFTService.contract) {
          await NFTService.init();
        }
        
        // Check again if modal is still open
        if (!this.isOpen) {
          return;
        }
        
        // Get user's NFT token IDs (limit to first 10 to avoid performance issues)
        const tokenIds = await NFTService.getUserNFTs(address);
        
        // Check again if modal is still open
        if (!this.isOpen) {
          return;
        }
        
        if (tokenIds.length > 0) {
          // Limit to first 10 NFTs to avoid performance issues
          const limitedTokenIds = tokenIds.slice(0, 10);
          
          // Fetch metadata for each NFT (with timeout to prevent hanging)
          const nftPromises = limitedTokenIds.map(async (tokenId) => {
            try {
              const metadata = await Promise.race([
                NFTService.getNFTMetadata(tokenId),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 5000))
              ]);
              
              if (metadata) {
                // Validate and sanitize image URL
                let imageUrl = '/avapng.png'; // Default fallback
                if (metadata.image) {
                  try {
                    // Check if it's a valid absolute URL
                    if (metadata.image.startsWith('http://') || metadata.image.startsWith('https://')) {
                      const url = new URL(metadata.image);
                      // Only allow http/https URLs
                      if (url.protocol === 'http:' || url.protocol === 'https:') {
                        imageUrl = metadata.image;
                      }
                    } else if (metadata.image.startsWith('ipfs://')) {
                      // Handle IPFS URLs (convert to gateway if needed)
                      imageUrl = metadata.image.replace('ipfs://', 'https://ipfs.io/ipfs/');
                    } else if (metadata.image.startsWith('/')) {
                      // Relative URL, use as is
                      imageUrl = metadata.image;
                    }
                  } catch (e) {
                    // Invalid URL, use fallback
                    imageUrl = '/avapng.png';
                  }
                }
                
                return {
                  id: tokenId,
                  name: metadata.name,
                  image: imageUrl,
                  description: metadata.description,
                  attributes: metadata.attributes
                };
              }
              return {
                id: tokenId,
                name: `NFT #${tokenId}`,
                image: '/avapng.png',
                description: '',
                attributes: []
              };
            } catch (error) {
              // Silently fail for individual NFTs
              return {
                id: tokenId,
                name: `NFT #${tokenId}`,
                image: '/avapng.png',
                description: '',
                attributes: []
              };
            }
          });

          const nfts = await Promise.all(nftPromises);
          
          // Check again if modal is still open before updating
          if (this.isOpen) {
            this.displayNFTs(nfts);
          }
        }
      } catch (error) {
        // Silently fail - keep profile NFTs
        console.warn('Error loading NFTs from blockchain:', error);
      }
    }, 500); // Delay to not block profile modal opening
  }

  /**
   * Display NFTs in the grid
   * @param {Array} nfts - Array of NFT objects
   */
  displayNFTs(nfts) {
    const nftGrid = this.element.querySelector('.nft-grid');
    const noNfts = this.element.querySelector('.no-nfts');
    const nftCount = this.element.querySelector('.nft-count');

    nftCount.textContent = `(${nfts.length})`;

    if (nfts.length > 0) {
      noNfts.style.display = 'none';
      nftGrid.innerHTML = nfts.map(nft => {
        // Validate and sanitize image URL
        let imageUrl = '/avapng.png'; // Default fallback
        if (nft.image) {
          try {
            // Check if it's a valid URL
            const url = new URL(nft.image, window.location.origin);
            // Only allow http/https URLs, reject data URLs and invalid formats
            if (url.protocol === 'http:' || url.protocol === 'https:') {
              imageUrl = nft.image;
            }
          } catch (e) {
            // Invalid URL, use fallback
            imageUrl = '/avapng.png';
          }
        }
        
        const name = nft.name || `NFT #${nft.id || 'Unknown'}`;
        return `
          <div class="nft-item" title="${name}">
            <div class="nft-icon" style="background-image: url('${imageUrl}'); background-size: cover; background-position: center;">
              ${imageUrl === '/avapng.png' ? '◆' : ''}
            </div>
            <div class="nft-name">${name}</div>
          </div>
        `;
      }).join('');
    } else {
      noNfts.style.display = 'block';
      nftGrid.innerHTML = '';
    }
  }
}

export default ProfileModal;
