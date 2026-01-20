/**
 * ProfileModal Component
 * Shows user profile with 3D character viewer
 */
import * as THREE from 'three';
import { ProfileService } from '../services/ProfileService.js';
import { NFTService } from '../services/NFTService.js';
import { SomniaNameService } from '../services/SomniaNameService.js';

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
    this.element.classList.add('active');
    this.isOpen = true;
    // Keep floating UI (e.g., quests button) behind the profile modal
    document.body.classList.add('profile-open');

    // Initialize 3D viewer immediately
    setTimeout(() => this.init3DViewer(), 100);

    // Resolve Somnia domain name (.somi)
    try {
      const somName = await SomniaNameService.getPrimarySomName(walletAddress);
      if (somName) {
        this.currentSomName = somName;
        this.updateSomniaDisplay(somName);
      } else {
        this.hideSomniaDisplay();
      }
    } catch {
      this.hideSomniaDisplay();
    }

    // Fetch and update data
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
      this.updateCharacterVisuals(profile.level);
    }
  }

  updateCharacterVisuals(level) {
    if (!this.characterNeonMat) return;
    
    const lvl = parseInt(level || 1);
    let neonColor = 0x00ffff; // Default Cyan
    let visorColor = 0x00ffff; // Default Cyan
    let thrusterColor = 0x00ffcc; // Default Cyan
    
    // Level-based color system
    if (lvl >= 10) {
      // Level 10+: Neon Red
      neonColor = 0xff0044;
      visorColor = 0xff0044;
      thrusterColor = 0xff0044;
    } else if (lvl >= 7) {
      // Level 7-9: Neon Pink (same as Lending building: 0xff0088)
      neonColor = 0xff0088;
      visorColor = 0xff0088;
      thrusterColor = 0xff0088;
    } else if (lvl >= 3) {
      // Level 3-6: Neon Orange
      neonColor = 0xffaa00;
      visorColor = 0xffaa00;
      thrusterColor = 0xffaa00;
    } else {
      // Level 1-2: Default Cyan
      neonColor = 0x00ffcc;
      visorColor = 0x00ffff;
      thrusterColor = 0x00ffcc;
    }
    
    this.characterNeonMat.color.setHex(neonColor);
    if (this.characterVisorMat) this.characterVisorMat.color.setHex(visorColor);
    if (this.characterThrusterMat) this.characterThrusterMat.color.setHex(thrusterColor);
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
    const level = parseInt(profile.level);
    const xp = parseInt(profile.xp);
    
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
    this.loadUserNFTs(address, profile).catch(error => {
      console.error('Error loading NFTs:', error);
      // Fallback to profile NFTs if blockchain load fails
      const nfts = profile.nfts || [];
      this.displayNFTs(nfts);
    });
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

    this.scene.add(this.character);
  }

  animate() {
    if (!this.isOpen || !this.renderer) return;

    this.animationId = requestAnimationFrame(() => this.animate());
    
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
                return {
                  id: tokenId,
                  name: metadata.name,
                  image: metadata.image,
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
        const imageUrl = nft.image || '/Somi.png';
        const name = nft.name || `NFT #${nft.id || 'Unknown'}`;
        return `
          <div class="nft-item" title="${name}">
            <div class="nft-icon" style="background-image: url('${imageUrl}'); background-size: cover; background-position: center;">
              ${!nft.image ? '◆' : ''}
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
