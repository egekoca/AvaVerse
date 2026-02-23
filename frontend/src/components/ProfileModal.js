/**
 * ProfileModal Component
 * Shows user profile with 3D character viewer
 */
import * as THREE from 'three';
import { ethers } from 'ethers';
import { ProfileService } from '../services/ProfileService.js';
import { NFTService } from '../services/NFTService.js';
import { SomniaNameService } from '../services/SomniaNameService.js';
import CostumeService from '../services/CostumeService.js';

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
    this.legendaryAnimationTime = 0; // Animation time for legendary effects
    this.ownsLegendary = false; // Whether user has purchased the legendary costume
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
            
            <div class="profile-section nft-section">
              <div class="section-title">MY NFTs <span class="nft-count">(0)</span></div>
              <div class="nft-grid"></div>
              <div class="no-nfts">No NFTs yet. Visit the Mint building!</div>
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
  }

  async open(walletAddress) {
    this.currentAddress = walletAddress;
    this.currentSomName = null;
    this.ownsLegendary = false;
    this.element.classList.add('active');
    this.isOpen = true;
    document.body.classList.add('profile-open');

    setTimeout(() => this.init3DViewer(), 100);

    // Check legendary ownership + resolve domain in parallel
    const [, ownershipResult] = await Promise.allSettled([
      SomniaNameService.getPrimarySomName(walletAddress).then(somName => {
        if (somName) { this.currentSomName = somName; this.updateSomniaDisplay(somName); }
        else { this.hideSomniaDisplay(); }
      }),
      CostumeService.checkOwnership(walletAddress, 'legendary').catch(() => ({ owned: false })),
    ]);

    if (ownershipResult.status === 'fulfilled') {
      this.ownsLegendary = ownershipResult.value.owned;
    }

    await this.refreshProfile();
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
    
    // Fetch fresh data from backend
    const profile = await ProfileService.getProfile(this.currentAddress);
    if (profile) {
      this.updateUI(profile);
      
      // Load and apply saved costume from database
      if (profile.visual_config && profile.visual_config.lightColor) {
        const savedColor = this.getColorNameFromHex(profile.visual_config.lightColor);
        if (savedColor) {
          this.selectedColor = savedColor;
          // Apply color will be called after 3D character is created
          // If character already exists, apply now
          if (this.character) {
            this.applyColor(savedColor);
          }
        }
      }
      
      const previousLevel = this.currentLevel || 1;
      const newLevel = parseInt(profile.level || 1);
      
      // Always update level and color selector
      this.currentLevel = newLevel;
      this.updateColorSelector(newLevel);
      
      // Update character visuals if materials exist
      this.updateCharacterVisuals(newLevel);
      
      // Auto-select new color if level increased
      if (newLevel > previousLevel) {
        const newColor = this.getSelectedColor(newLevel);
        if (newColor !== this.selectedColor) {
          this.applyColor(newColor);
          this.updateColorSelector(newLevel);
        }
      }
    }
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
    // Check localStorage for saved color preference
    const savedColor = localStorage.getItem(`characterColor_${this.currentAddress}`);
    if (savedColor && this.isColorAvailable(savedColor, level)) {
      return savedColor;
    }
    
    // Auto-select based on level
    if (level >= 7) return 'red';
    if (level >= 3) return 'orange';
    return 'cyan';
  }

  getColorNameFromHex(hexColor) {
    // Convert hex string to color name
    const hex = hexColor.toLowerCase().replace('#', '');
    const colorMap = {
      '00ffff': 'cyan',
      '00ffcc': 'cyan',
      'ffaa00': 'orange',
      'ff0022': 'red',
      'e8f4ff': 'legendary',
      'd0e8ff': 'legendary'
    };
    return colorMap[hex] || 'cyan';
  }

  isColorAvailable(color, level) {
    if (color === 'cyan') return true;
    if (color === 'orange') return level >= 3;
    if (color === 'red') return level >= 7;
    if (color === 'legendary') return this.ownsLegendary;
    return false;
  }

  applyColor(colorName) {
    if (!this.characterNeonMat) return;
    
    this.selectedColor = colorName;
    
    let neonColor, visorColor, thrusterColor;
    
    switch (colorName) {
      case 'legendary':
        // Legendary white-blue crystal color
        neonColor = 0xe8f4ff;
        visorColor = 0xd0e8ff;
        thrusterColor = 0xe8f4ff;
        // Show crown
        if (this.legendaryCrown) {
          this.legendaryCrown.visible = true;
        }
        // Apply legendary effects
        // Note: MeshBasicMaterial doesn't support emissive, so we use bright colors instead
        if (this.characterNeonMat) {
          // Use bright color for elite look (emissive not supported)
        }
        if (this.characterVisorMat) {
          // Use bright color for elite look (emissive not supported)
        }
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
    
    // Save to database (visual_config)
    if (this.currentAddress) {
      // Build visual_config object
      const visualConfig = {
        lightColor: '#' + neonColor.toString(16).padStart(6, '0'),
        modelType: colorName === 'legendary' ? 'legendary' : 'standard',
        aura: colorName === 'legendary' ? 'rainbow' : 'none'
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
      
      const lockIcon = !isAvailable ? '<span class="lock-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg></span>' : '';
      
      colorBtn.innerHTML = `
        ${lockIcon}
        <div class="color-preview" style="background-color: #${color.hex.toString(16).padStart(6, '0')}"></div>
        <span class="color-label">${color.label}</span>
      `;
      
      if (isAvailable) {
        colorBtn.addEventListener('click', () => {
          this.selectColor(color.name);
        });
      }
      
      topRow.appendChild(colorBtn);
    });
    
    colorOptions.appendChild(topRow);
    
    // Legendary color (bottom row, centered)
    const legendaryColor = { name: 'legendary', label: 'Astral Sovereign', hex: 0xe8f4ff };
    const bottomRow = document.createElement('div');
    bottomRow.className = 'color-row color-row-legendary';
    
    const legendaryBtn = document.createElement('button');
    legendaryBtn.className = `color-option ${legendaryColor.name}`;
    legendaryBtn.dataset.color = legendaryColor.name;
    
    const owned = this.ownsLegendary;
    
    if (!owned) {
      legendaryBtn.classList.add('locked');
    }
    
    if (this.selectedColor === legendaryColor.name && owned) {
      legendaryBtn.classList.add('selected');
    }
    
    const lockIcon = !owned ? '<span class="lock-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0110 0v4"/></svg></span>' : '';
    
    legendaryBtn.innerHTML = `
      ${lockIcon}
      <div class="color-preview" style="background-color: #${legendaryColor.hex.toString(16).padStart(6, '0')}"></div>
      <span class="color-label">${legendaryColor.label}</span>
    `;
    
    legendaryBtn.addEventListener('click', () => {
      if (this.ownsLegendary) {
        this.selectColor(legendaryColor.name);
      } else {
        this.showLegendaryPurchase();
      }
    });
    
    bottomRow.appendChild(legendaryBtn);
    colorOptions.appendChild(bottomRow);

    // Separate BUY button below the legendary row
    if (!owned) {
      const buyRow = document.createElement('div');
      buyRow.className = 'color-row color-row-buy';
      
      const buyBtn = document.createElement('button');
      buyBtn.className = 'costume-buy-btn';
      buyBtn.innerHTML = `
        <span>BUY 0.1 SOMI</span>
        <img src="/SomniaNoBackGround.png" class="costume-buy-logo" alt="SOMI" onerror="this.style.display='none'" />
      `;
      buyBtn.addEventListener('click', () => this.showLegendaryPurchase());
      
      buyRow.appendChild(buyBtn);
      colorOptions.appendChild(buyRow);
    }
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
          <img src="/SomniaNoBackGround.png" class="legendary-somi-logo" alt="SOMI" onerror="this.style.display='none'" />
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
      this.legendaryPurchasing = false;

      statusEl.textContent = 'Purchase successful!';
      statusEl.classList.add('success');
      buyBtn.textContent = 'Purchased ✓';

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
    
    // NFTs - Load from blockchain (async, don't block)
    const walletAddress = profile.wallet_address || this.currentAddress;
    if (walletAddress) {
      this.loadUserNFTs(walletAddress, profile).catch(error => {
        console.error('Error loading NFTs:', error);
        // Fallback to profile NFTs if blockchain load fails
        const nfts = profile.nfts || [];
        this.displayNFTs(nfts);
      });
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
    
    // Apply selected color after character is created
    if (this.currentLevel) {
      const selectedColor = this.getSelectedColor(this.currentLevel);
      this.applyColor(selectedColor);
      // Update color selector to reflect current selection
      this.updateColorSelector(this.currentLevel);
    }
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

  animate() {
    if (!this.isOpen || !this.renderer) return;

    this.animationId = requestAnimationFrame(() => this.animate());
    
    // Update legendary animation
    if (this.selectedColor === 'legendary' && this.legendaryCrown) {
      this.legendaryAnimationTime += 0.016; // ~60fps
      this.legendaryCrown.rotation.y = this.legendaryAnimationTime * 0.3; // Slow rotation
      const pulse = Math.sin(this.legendaryAnimationTime * 1.5) * 0.03 + 1;
      this.legendaryCrown.scale.set(pulse, pulse, pulse);
      
      // Make crown materials shimmer with brightness variation
      this.legendaryCrown.traverse((child) => {
        if (child.isMesh && child.material) {
          const baseColor = new THREE.Color(0xe8f4ff);
          // Brightness variation for diamond-like shimmer (more pronounced)
          const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2.5) * 0.15;
          baseColor.multiplyScalar(brightness);
          child.material.color.copy(baseColor);
          // Keep opacity at 1.0 for maximum brightness
          child.material.opacity = 1.0;
        }
      });
      
      // Animate materials for shimmer effect
      if (this.characterNeonMat) {
        const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2) * 0.05;
        const baseColor = new THREE.Color(0xe8f4ff);
        baseColor.multiplyScalar(brightness);
        this.characterNeonMat.color.copy(baseColor);
        // Note: MeshBasicMaterial doesn't support emissiveIntensity
      }
      if (this.characterVisorMat) {
        const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2.2) * 0.05;
        const baseColor = new THREE.Color(0xd0e8ff);
        baseColor.multiplyScalar(brightness);
        this.characterVisorMat.color.copy(baseColor);
        // Note: MeshBasicMaterial doesn't support emissiveIntensity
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
                let imageUrl = '/Somi.png'; // Default fallback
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
                    imageUrl = '/Somi.png';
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
                image: '/Somi.png',
                description: '',
                attributes: []
              };
            } catch (error) {
              // Silently fail for individual NFTs
              return {
                id: tokenId,
                name: `NFT #${tokenId}`,
                image: '/Somi.png',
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
        let imageUrl = '/Somi.png'; // Default fallback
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
            imageUrl = '/Somi.png';
          }
        }
        
        const name = nft.name || `NFT #${nft.id || 'Unknown'}`;
        return `
          <div class="nft-item" title="${name}">
            <div class="nft-icon" style="background-image: url('${imageUrl}'); background-size: cover; background-position: center;">
              ${imageUrl === '/Somi.png' ? '◆' : ''}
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
