import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { ensureSomniaMainnet } from '../../utils/networkGuard.js';
import { NotificationManager } from '../../components/modal/utils/NotificationManager.js';

/**
 * Interaction System
 * Player and building interaction management.
 * Building actions (GAME, SWAP, LEND, DOMAIN, BRIDGE, MINT) require wallet connected and Somnia Mainnet.
 */
export class InteractionSystem {
  constructor(camera, actionButton, modal) {
    this.camera = camera;
    this.actionButton = actionButton;
    this.modal = modal;
    this.buildings = [];
    this.activeBuilding = null;
    this.enabled = true;
    this.walletAddress = null;

    // Listen for wallet changes
    this.setupWalletListener();
  }

  setupWalletListener() {
    window.addEventListener('walletConnected', (e) => {
      this.walletAddress = e.detail.account;
      if (this.modal) {
        this.modal.setWalletAddress(e.detail.account);
      }
    });

    window.addEventListener('walletDisconnected', () => {
      this.walletAddress = null;
      if (this.modal) {
        this.modal.setWalletAddress(null);
      }
    });
  }

  setBuildings(buildings) {
    this.buildings = buildings;
  }

  update(playerPosition) {
    if (!this.enabled || this.modal.isOpen) return;

    let nearest = null;
    let minDist = Infinity;

    // Find nearest building
    this.buildings.forEach(building => {
      const d = building.getDistanceTo(playerPosition);
      if (d < minDist) {
        minDist = d;
        nearest = building;
      }
    });

    // Check if within interaction range
    if (nearest && minDist < CONFIG.buildings.interactionRange) {
      this.activeBuilding = nearest;
      this.showInteractionUI(nearest);
    } else {
      this.activeBuilding = null;
      this.actionButton.hide();
    }
  }

  showInteractionUI(building) {
    // Set color
    const colorHex = '#' + building.color.toString(16).padStart(6, '0');
    this.actionButton.setColor(colorHex);

    // Calculate button position
    const btnPos = new THREE.Vector3(building.x, 30, building.z);
    btnPos.project(this.camera.getCamera());

    const x = (btnPos.x * 0.5 + 0.5) * window.innerWidth;
    const y = -(btnPos.y * 0.5 - 0.5) * window.innerHeight;

    // Show and position button
    this.actionButton.show();
    this.actionButton.updatePosition(x, y);
    this.actionButton.setText(building.title);
  }

  async interact() {
    if (!this.activeBuilding) return false;

    const building = this.activeBuilding;
    const needsWallet = ['GAME', 'SWAP', 'LEND', 'DOMAIN', 'BRIDGE', 'MINT'].includes(building.type);

    // Require wallet for building transactions
    const walletAddr = this.walletAddress || (this.modal && this.modal.walletAddress) || null;
    if (needsWallet && !walletAddr) {
      NotificationManager.showNotificationBar('Connect your wallet to use this building.', 'warning');
      window.dispatchEvent(new CustomEvent('requestWalletConnect'));
      return false; // No modal opened — do not disable game input
    }

    // Require Somnia Mainnet for all building actions (transactions must run on Somnia only)
    if (needsWallet) {
      try {
        await ensureSomniaMainnet();
      } catch (err) {
        const msg = err?.message || 'Please switch to Avalanche C-Chain in your wallet.';
        NotificationManager.showNotificationBar(msg, 'warning');
        return false; // No modal opened — do not disable game input
      }
    }

    // Generate content based on building type
    let content;
    try {
      if (needsWallet) {
        const result = building.contentGenerator(walletAddr);
        content = result instanceof Promise ? await result : result;
      } else {
        const result = building.contentGenerator();
        content = result instanceof Promise ? await result : result;
      }
    } catch (error) {
      console.error('Error generating content:', error);
      content = '<div>Error loading content. Please try again.</div>';
    }

    this.modal.open(
      building.title,
      content,
      building.color,
      building.type
    );

    this.actionButton.hide();
    return true;
  }

  getActiveBuilding() {
    return this.activeBuilding;
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
    this.actionButton.hide();
  }
}

export default InteractionSystem;
