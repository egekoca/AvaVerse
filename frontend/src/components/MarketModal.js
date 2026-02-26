/**
 * MarketModal Component
 * Marketplace screen for costumes. Lists costumes with price and Buy / Purchased state.
 * Opens from header market icon (no profile redirect).
 * Shows 3D costume preview in each card (visible whether purchased or not).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ethers } from 'ethers';
import CostumeService from '../services/CostumeService.js';
import { ProfileService } from '../services/ProfileService.js';
import SwapService from '../services/SwapService.js';

// Order: lowest price first (grid: top-left, top-right, bottom-left, bottom-right)
const COSTUMES = [
  { id: 'legendary_green', name: 'Verdant Sovereign' },
  { id: 'legendary_purple', name: 'Violet Sovereign' },
  { id: 'legendary', name: 'Astral Sovereign' },
  { id: 'legendary_red', name: 'Crimson Sovereign' },
];

/** Movement speed bonus per costume (from API); fallback for display. */
const MOVEMENT_SPEED_BY_ID = { legendary_green: 5, legendary_purple: 10, legendary: 15, legendary_red: 25 };
/** XP reward per costume (from API); fallback for display. */
const XP_REWARD_BY_ID = { legendary_green: 500, legendary_purple: 1000, legendary: 2500, legendary_red: 5000 };

export class MarketModal {
  constructor() {
    this.element = null;
    this.isOpen = false;
    this.currentAddress = null;
    this.purchasing = false;
    this.create();
  }

  create() {
    this.element = document.createElement('div');
    this.element.id = 'market-modal-overlay';
    this.element.className = 'market-modal-overlay';
    this.element.innerHTML = `
      <div class="market-modal">
        <div class="market-modal-header">
          <h2 class="market-modal-title">COSTUME MARKET</h2>
          <div class="market-modal-balance">
            <img src="/SomniaNoBackGround.png" class="market-modal-balance-logo" alt="SOMI" onerror="this.style.display='none'" />
            <span class="market-modal-balance-label">Balance</span>
            <span class="market-modal-balance-value">— SOMI</span>
          </div>
          <button type="button" class="market-modal-close" aria-label="Close">&times;</button>
        </div>
        <div class="market-modal-body">
          <div class="market-costumes-list"></div>
          <p class="market-connect-hint hidden">Connect your wallet to view and purchase costumes.</p>
        </div>
      </div>
    `;
    document.body.appendChild(this.element);

    this.element.querySelector('.market-modal-close').addEventListener('click', () => this.close());
    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) this.close();
    });

    // Purchase success preview modal (first-time purchase: show costume + benefits)
    this.purchaseSuccessEl = document.createElement('div');
    this.purchaseSuccessEl.className = 'market-purchase-success-overlay';
    this.purchaseSuccessEl.innerHTML = `
      <div class="market-purchase-success-modal">
        <h3 class="market-purchase-success-title">Costume unlocked!</h3>
        <p class="market-purchase-success-name"></p>
        <div class="market-purchase-success-preview-wrap">
          <div class="market-costume-preview"></div>
        </div>
        <div class="market-purchase-success-benefits"></div>
        <button type="button" class="market-purchase-success-continue">Continue</button>
      </div>
    `;
    document.body.appendChild(this.purchaseSuccessEl);
    this.purchaseSuccessEl.querySelector('.market-purchase-success-continue').addEventListener('click', () => this.closePurchaseSuccess());
    this.purchaseSuccessEl.addEventListener('click', (e) => {
      if (e.target === this.purchaseSuccessEl) this.closePurchaseSuccess();
    });
  }

  async open(walletAddress) {
    this.currentAddress = walletAddress || null;
    this.element.classList.add('active');
    this.isOpen = true;
    document.body.classList.add('market-modal-open');

    const listEl = this.element.querySelector('.market-costumes-list');
    const hintEl = this.element.querySelector('.market-connect-hint');
    const balanceEl = this.element.querySelector('.market-modal-balance-value');

    if (balanceEl) {
      if (!walletAddress) {
        balanceEl.textContent = '— SOMI';
      } else {
        balanceEl.textContent = '… SOMI';
        this.updateHeaderBalance(walletAddress, balanceEl);
      }
    }

    if (!walletAddress) {
      listEl.innerHTML = '';
      hintEl.classList.remove('hidden');
      return;
    }

    hintEl.classList.add('hidden');
    listEl.innerHTML = '<div class="market-loading">Loading...</div>';

    // Sync XP for any owned costumes that have not had XP granted yet (existing owners)
    CostumeService.syncCostumeXP(walletAddress).catch(() => {});

    const items = await this.loadCostumeItems(walletAddress);
    this.renderCostumeList(listEl, items);
  }

  async updateHeaderBalance(walletAddress, balanceEl) {
    if (!balanceEl || !walletAddress) return;
    try {
      const balance = await SwapService.getTokenBalance('SOMI', walletAddress);
      const num = parseFloat(balance || '0');
      const text = num >= 1000 ? num.toFixed(0) : num >= 1 ? num.toFixed(2) : num >= 0.01 ? num.toFixed(4) : num.toFixed(6);
      balanceEl.textContent = `${text} SOMI`;
    } catch {
      balanceEl.textContent = '— SOMI';
    }
  }

  async loadCostumeItems(walletAddress) {
    const results = await Promise.all(
      COSTUMES.map(async (c) => {
        const [infoResult, ownershipResult] = await Promise.allSettled([
          CostumeService.getCostumeInfo(c.id).catch(() => ({ price: '0.1', name: c.name })),
          CostumeService.checkOwnership(walletAddress, c.id).catch(() => ({ owned: false })),
        ]);
        const info = infoResult.status === 'fulfilled' ? infoResult.value : { price: '0.1', name: c.name, movementSpeed: MOVEMENT_SPEED_BY_ID[c.id] };
        const owned = ownershipResult.status === 'fulfilled' && ownershipResult.value.owned;
        const movementSpeed = info.movementSpeed != null ? info.movementSpeed : (MOVEMENT_SPEED_BY_ID[c.id] != null ? MOVEMENT_SPEED_BY_ID[c.id] : 0);
        const xpReward = info.xpReward != null ? info.xpReward : (XP_REWARD_BY_ID[c.id] != null ? XP_REWARD_BY_ID[c.id] : 0);
        return { ...c, price: info.price || '0.1', owned, movementSpeed, xpReward };
      })
    );
    return results.sort((a, b) => parseFloat(a.price) - parseFloat(b.price));
  }

  renderCostumeList(container, items) {
    container.innerHTML = '';
    items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'market-costume-card';
      card.dataset.costumeId = item.id;

      const ownedBadge = item.owned ? '<div class="market-costume-owned-badge">Purchased</div>' : '';
      const priceRowHtml = item.owned
        ? '<div class="market-costume-action"><span class="market-costume-purchased">Purchased</span></div>'
        : `<div class="market-costume-action">
             <div class="market-costume-price-row">
               <img src="/SomniaNoBackGround.png" class="market-costume-somi-logo" alt="SOMI" onerror="this.style.display='none'" />
               <span class="market-costume-price-amount">${item.price} SOMI</span>
               <button type="button" class="market-costume-buy-btn">Buy</button>
             </div>
           </div>`;

      const hasSpeed = item.movementSpeed != null && item.movementSpeed > 0;
      const hasXp = item.xpReward != null && item.xpReward > 0;
      const speedBadge = hasSpeed
        ? `<span class="market-costume-speed-badge">
             <span class="market-costume-speed-icon" aria-hidden="true">⚡</span>
             <span class="market-costume-speed-value">+${item.movementSpeed}%</span>
             <span class="market-costume-speed-label">Speed</span>
           </span>`
        : '';
      const xpBadge = hasXp
        ? `<span class="market-costume-xp-badge"><span class="market-costume-xp-value">+${item.xpReward} XP</span></span>`
        : '';
      const statsRow = (hasSpeed || hasXp)
        ? `<div class="market-costume-stats-row">${speedBadge}${xpBadge}</div>`
        : '';
      card.innerHTML = `
        ${ownedBadge}
        <div class="market-costume-preview"></div>
        <div class="market-costume-info">
          <h3 class="market-costume-name">${item.name}</h3>
          ${statsRow}
          ${priceRowHtml}
        </div>
      `;

      const buyBtn = card.querySelector('.market-costume-buy-btn');
      if (buyBtn) {
        buyBtn.addEventListener('click', () => this.handlePurchase(card, item));
      }

      container.appendChild(card);

      // 3D preview (shown for all costumes, owned or not)
      if (['legendary', 'legendary_red', 'legendary_green', 'legendary_purple'].includes(item.id)) {
        this.initCostumePreview(card, item);
      }
    });
  }

  /**
   * Injects a small Three.js preview of the costume into the card's preview area.
   * Preview is always shown (owned or not). Cleanup stored on card for modal close.
   */
  /** Accent color for legendary variants: blue, red, green, purple */
  getLegendaryAccentColor(costumeId) {
    const colors = {
      legendary: 0xe8f4ff,
      legendary_red: 0xff0022,
      legendary_green: 0x22ff88,
      legendary_purple: 0xaa66ff,
    };
    return colors[costumeId] != null ? colors[costumeId] : 0xe8f4ff;
  }

  initCostumePreview(cardEl, item) {
    const variantIds = ['legendary', 'legendary_red', 'legendary_green', 'legendary_purple'];
    const container = cardEl.querySelector('.market-costume-preview');
    if (!container || !variantIds.includes(item.id)) return;

    const accent = this.getLegendaryAccentColor(item.id);

    const canvas = document.createElement('canvas');
    canvas.className = 'market-costume-preview-canvas';
    container.innerHTML = '';
    container.appendChild(canvas);

    const w = container.clientWidth || 220;
    const h = container.clientHeight || 260;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0612);

    const camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 100);
    camera.position.set(0, 1.5, 6);
    camera.lookAt(0, 1.4, 0);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const ambientByVariant = { legendary_red: 0x441018, legendary_green: 0x224466, legendary_purple: 0x442266, legendary: 0x6644aa };
    const backByVariant = { legendary_red: 0xcc0018, legendary_green: 0x44ffaa, legendary_purple: 0xbb88ff, legendary: 0x8888ff };
    const variant = item.id in ambientByVariant ? item.id : 'legendary';
    scene.add(new THREE.AmbientLight(ambientByVariant[variant] != null ? ambientByVariant[variant] : 0x6644aa, 0.5));
    const front = new THREE.DirectionalLight(accent, 1.2);
    front.position.set(2, 3, 4);
    scene.add(front);
    const back = new THREE.DirectionalLight(backByVariant[variant] != null ? backByVariant[variant] : 0x8888ff, 0.4);
    back.position.set(-2, 2, -3);
    scene.add(back);

    const character = this.buildLegendaryPreviewCharacter(accent);
    character.scale.set(0.92, 0.92, 0.92);
    scene.add(character);

    const crown = this.buildLegendaryPreviewCrown(accent);
    character.add(crown);

    const aura = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.2, 32),
      new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.6, side: THREE.DoubleSide })
    );
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = 0.1;
    character.add(aura);

    const orbGeo = new THREE.SphereGeometry(0.15, 16, 16);
    const orbMat = new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.85 });
    const orbL = new THREE.Mesh(orbGeo, orbMat.clone());
    orbL.position.set(-0.75, 1.75, 0);
    character.add(orbL);
    const orbR = new THREE.Mesh(orbGeo, orbMat.clone());
    orbR.position.set(0.75, 1.75, 0);
    character.add(orbR);

    // Somni logo on back (base.glb), same as in-game; visible when character rotates
    const backLogoGroup = new THREE.Group();
    backLogoGroup.position.set(0, 1.35, -0.52);
    backLogoGroup.rotation.y = Math.PI;
    character.add(backLogoGroup);
    const gltfLoader = new GLTFLoader();
    gltfLoader.load('/base.glb', (gltf) => {
      const model = gltf.scene;
      model.scale.set(0.32, 0.32, 0.32);
      const hex = accent;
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
      backLogoGroup.add(model);
    }, undefined, (err) => {
      console.warn('MarketModal: base.glb load failed (back logo preview)', err);
    });

    let t = 0;
    const animate = () => {
      cardEl._previewAnimId = requestAnimationFrame(animate);
      t += 0.016;
      character.rotation.y += 0.006;
      crown.rotation.y = t * 0.3;
      const pulse = Math.sin(t * 1.5) * 0.03 + 1;
      crown.scale.set(pulse, pulse, pulse);
      aura.rotation.set(-Math.PI / 2, 0, t * 0.5);
      aura.material.opacity = 0.5 + Math.sin(t * 3) * 0.2;
      renderer.render(scene, camera);
    };
    animate();

    cardEl._previewRenderer = renderer;
    cardEl._previewScene = scene;
  }

  buildLegendaryPreviewCharacter(accentColor = 0xe8f4ff) {
    const group = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x3a3a45, emissive: 0x101015, emissiveIntensity: 0.5, metalness: 0.7, roughness: 0.3 });
    const jointMat = new THREE.MeshStandardMaterial({ color: 0x4a4a55, emissive: 0x151518, emissiveIntensity: 0.5, metalness: 0.6, roughness: 0.4 });
    const neonMat = new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.9 });
    const visorMat = new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 0.8 });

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
    const thrusterMat = new THREE.MeshBasicMaterial({ color: accentColor });
    [-0.15, 0.15].forEach(x => addMesh(thrusterGeo, thrusterMat, x, 1.05, -0.35));

    return group;
  }

  buildLegendaryPreviewCrown(accentColor = 0xe8f4ff) {
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.75, 0);
    const s = 1.5;
    const crownDarkMap = { 0xff0022: 0xcc0018, 0x22ff88: 0x11dd66, 0xaa66ff: 0x8844dd };
    const crownDark = crownDarkMap[accentColor] != null ? crownDarkMap[accentColor] : 0xd0e8ff;

    const base = new THREE.Mesh(
      new THREE.TorusGeometry(0.25 * s, 0.03 * s, 16, 32),
      new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 1.0 })
    );
    base.rotation.x = Math.PI / 2;
    crownGroup.add(base);

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const spike = new THREE.Mesh(
        new THREE.ConeGeometry(0.05 * s, 0.15 * s, 8),
        new THREE.MeshBasicMaterial({ color: crownDark, transparent: true, opacity: 1.0 })
      );
      spike.position.set(Math.cos(angle) * 0.25 * s, 0.08 * s, Math.sin(angle) * 0.25 * s);
      spike.rotation.z = Math.cos(angle) * 0.2;
      spike.rotation.x = Math.sin(angle) * 0.2;
      crownGroup.add(spike);
    }

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.08 * s, 0),
      new THREE.MeshBasicMaterial({ color: accentColor, transparent: true, opacity: 1.0, side: THREE.DoubleSide })
    );
    gem.position.y = 0.12 * s;
    crownGroup.add(gem);

    return crownGroup;
  }

  disposePreviews() {
    const cards = this.element.querySelectorAll('.market-costume-card');
    cards.forEach((card) => {
      if (card._previewAnimId) {
        cancelAnimationFrame(card._previewAnimId);
        card._previewAnimId = null;
      }
      if (card._previewRenderer) {
        card._previewRenderer.dispose();
        card._previewRenderer = null;
      }
      if (card._previewScene) {
        card._previewScene.clear();
        card._previewScene = null;
      }
    });
  }

  async handlePurchase(cardEl, item) {
    if (this.purchasing || !this.currentAddress) return;
    this.purchasing = true;

    const actionEl = cardEl.querySelector('.market-costume-action');
    let statusDiv = cardEl.querySelector('.market-costume-status');
    if (!statusDiv) {
      statusDiv = document.createElement('div');
      statusDiv.className = 'market-costume-status';
      actionEl.appendChild(statusDiv);
    }

    const buyBtn = cardEl.querySelector('.market-costume-buy-btn');
    if (buyBtn) {
      buyBtn.disabled = true;
      buyBtn.textContent = 'Processing...';
    }
    statusDiv.textContent = '';
    statusDiv.className = 'market-costume-status';

    try {
      const info = await CostumeService.getCostumeInfo(item.id);
      if (!info.treasuryAddress) {
        throw new Error('Treasury address not configured');
      }
      if (!window.ethereum) {
        throw new Error('No wallet detected');
      }

      statusDiv.textContent = 'Checking balance...';
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      const signerAddr = (await signer.getAddress()).toLowerCase();

      if (signerAddr !== this.currentAddress.toLowerCase()) {
        throw new Error('Connected wallet does not match');
      }

      const requiredWei = ethers.parseEther(info.price || '0.1');
      const balance = await provider.getBalance(signerAddr);
      const gasReserve = ethers.parseEther('0.01');
      if (balance < requiredWei) {
        throw Object.assign(new Error('INSUFFICIENT_BALANCE'), {
          code: 'INSUFFICIENT_BALANCE',
          required: info.price || '0.1',
          balance: ethers.formatEther(balance),
        });
      }
      if (balance < requiredWei + gasReserve) {
        throw Object.assign(new Error('INSUFFICIENT_BALANCE_GAS'), {
          code: 'INSUFFICIENT_BALANCE_GAS',
          required: info.price || '0.1',
          balance: ethers.formatEther(balance),
        });
      }

      statusDiv.textContent = 'Waiting for wallet approval...';
      const tx = await signer.sendTransaction({
        to: info.treasuryAddress,
        value: requiredWei,
      });

      statusDiv.textContent = 'Confirming...';
      await tx.wait();

      statusDiv.textContent = 'Verifying...';
      const verifyResult = await CostumeService.verifyPurchase(this.currentAddress, tx.hash, item.id);

      actionEl.innerHTML = '';
      const purchasedSpan = document.createElement('span');
      purchasedSpan.className = 'market-costume-purchased';
      purchasedSpan.textContent = 'Purchased';
      actionEl.appendChild(purchasedSpan);
      actionEl.appendChild(statusDiv);
      statusDiv.textContent = 'Purchase successful!';
      statusDiv.classList.add('success');

      window.dispatchEvent(new CustomEvent('legendaryPurchased', {
        detail: { walletAddress: this.currentAddress, costumeId: item.id },
      }));

      this.showPurchaseSuccessModal(item, verifyResult.xpGranted != null ? verifyResult.xpGranted : (item.xpReward != null ? item.xpReward : 0));

      // Auto-select and equip the purchased costume so it's worn when market modal closes
      const LEGENDARY_HEX = { legendary: 0xe8f4ff, legendary_red: 0xff0022, legendary_green: 0x22ff88, legendary_purple: 0xaa66ff };
      const colorName = item.id;
      const neonColor = LEGENDARY_HEX[colorName] != null ? LEGENDARY_HEX[colorName] : 0xe8f4ff;
      const visualConfig = {
        lightColor: '#' + neonColor.toString(16).padStart(6, '0'),
        modelType: 'legendary',
        aura: 'rainbow',
      };
      localStorage.setItem(`characterColor_${this.currentAddress}`, colorName);
      ProfileService.updateVisualConfig(this.currentAddress, visualConfig).catch(() => {});
      window.dispatchEvent(new CustomEvent('characterColorChanged', {
        detail: { color: colorName, colorHex: neonColor },
      }));
    } catch (err) {
      this.purchasing = false;
      if (buyBtn) {
        buyBtn.disabled = false;
        buyBtn.textContent = 'Buy';
      }
      const msg = this.getPurchaseErrorMessage(err, item);
      statusDiv.textContent = msg;
      statusDiv.classList.add('error');
    } finally {
      this.purchasing = false;
    }
  }

  /**
   * Returns a user-friendly message for purchase errors (balance, reject, revert, etc.).
   */
  getPurchaseErrorMessage(err, item) {
    const price = item?.price || '0.1';

    if (err.code === 'INSUFFICIENT_BALANCE' || err.code === 'INSUFFICIENT_BALANCE_GAS') {
      const balance = err.balance != null ? Number(err.balance).toFixed(4) : '?';
      return err.code === 'INSUFFICIENT_BALANCE_GAS'
        ? `Insufficient balance for cost + gas. You need at least ${price} SOMI plus a small amount for gas. Your balance: ${balance} SOMI.`
        : `Insufficient balance. You need ${price} SOMI. Your balance: ${balance} SOMI.`;
    }

    if (err.code === 'INSUFFICIENT_FUNDS' || (err.message && /insufficient funds|not enough balance|insufficient balance/i.test(err.message))) {
      return `Insufficient balance. You need ${price} SOMI to purchase this costume. Please add SOMI to your wallet and try again.`;
    }

    if (err.code === 'ACTION_REJECTED' || err.code === 4001) {
      return 'Transaction cancelled. You rejected the request in your wallet.';
    }

    if (err.code === 'CALL_EXCEPTION' || (err.message && err.message.includes('revert'))) {
      return 'Transaction reverted. The treasury address must be a normal wallet (EOA) that accepts SOMI, not a smart contract. Please contact support.';
    }

    if (err.code === 'NETWORK_ERROR' || (err.message && /network|timeout|fetch/i.test(err.message))) {
      return 'Network error. Please check your connection and try again.';
    }

    if (err.code === 'NONCE_EXPIRED' || (err.message && /nonce/i.test(err.message))) {
      return 'Transaction expired. Please try again.';
    }

    const fallback = err.message && err.message.length <= 120 ? err.message : 'Purchase failed. Please try again.';
    return fallback;
  }

  /**
   * Shows the first-time purchase preview modal with costume and benefits (speed, XP).
   */
  showPurchaseSuccessModal(item, xpGranted = 0) {
    if (!this.purchaseSuccessEl) return;
    const nameEl = this.purchaseSuccessEl.querySelector('.market-purchase-success-name');
    const benefitsEl = this.purchaseSuccessEl.querySelector('.market-purchase-success-benefits');
    const previewWrap = this.purchaseSuccessEl.querySelector('.market-purchase-success-preview-wrap');
    if (nameEl) nameEl.textContent = item.name || item.id;
    const speed = item.movementSpeed != null ? item.movementSpeed : (MOVEMENT_SPEED_BY_ID[item.id] != null ? MOVEMENT_SPEED_BY_ID[item.id] : 0);
    const xp = xpGranted || (item.xpReward != null ? item.xpReward : (XP_REWARD_BY_ID[item.id] != null ? XP_REWARD_BY_ID[item.id] : 0));
    const parts = [];
    if (speed > 0) parts.push(`+${speed}% Movement Speed`);
    if (xp > 0) parts.push(`+${xp} XP added to your account`);
    if (benefitsEl) {
      benefitsEl.innerHTML = parts.map((p) => `<span class="market-purchase-success-benefit">${p}</span>`).join('');
    }
    this.closePurchaseSuccess();
    if (previewWrap && ['legendary', 'legendary_red', 'legendary_green', 'legendary_purple'].includes(item.id)) {
      this.initCostumePreview(previewWrap, item);
    }
    this.purchaseSuccessEl.classList.add('active');
  }

  closePurchaseSuccess() {
    if (!this.purchaseSuccessEl) return;
    const wrap = this.purchaseSuccessEl.querySelector('.market-purchase-success-preview-wrap');
    if (wrap) {
      if (wrap._previewAnimId) {
        cancelAnimationFrame(wrap._previewAnimId);
        wrap._previewAnimId = null;
      }
      if (wrap._previewRenderer) {
        wrap._previewRenderer.dispose();
        wrap._previewRenderer = null;
      }
      wrap._previewScene = null;
      const container = wrap.querySelector('.market-costume-preview');
      if (container) container.innerHTML = '';
    }
    this.purchaseSuccessEl.classList.remove('active');
  }

  close() {
    this.closePurchaseSuccess();
    this.disposePreviews();
    this.element.classList.remove('active');
    this.isOpen = false;
    this.currentAddress = null;
    document.body.classList.remove('market-modal-open');
  }
}

export default MarketModal;
