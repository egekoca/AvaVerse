import { ProfileService } from '../../services/ProfileService.js';
import CostumeService from '../../services/CostumeService.js';
import badgeService from '../../services/BadgeService.js';

/**
 * PlayerManager
 * Handles all player-related operations
 */
export class PlayerManager {
  constructor(player, cameraManager, modal) {
    this.player = player;
    this.cameraManager = cameraManager;
    this.modal = modal;
    this.currentSomName = null;
    this.currentProfile = null;
    this.ownsLegendary = false;
    this.ownedCostumes = {};

    window.addEventListener('characterColorChanged', (e) => {
      if (this.player && this.currentProfile) {
        const { color, colorHex } = e.detail;
        const isLegendary = color === 'legendary' || color === 'legendary_red' || color === 'legendary_green' || color === 'legendary_purple';
        // Update in-memory profile so updatePlayerLabel uses new color (no delay when closing modal)
        this.currentProfile.visual_config = {
          ...this.currentProfile.visual_config,
          lightColor: '#' + (typeof colorHex === 'number' ? colorHex : parseInt(String(colorHex).replace('#', ''), 16)).toString(16).padStart(6, '0'),
          modelType: isLegendary ? 'legendary' : 'standard'
        };
        this.player.setNeonColor(colorHex);
        this.player.setLegendaryMode(!!isLegendary);
        this.updatePlayerLabel(this.currentProfile, this.currentSomName);
      }
    });

    window.addEventListener('legendaryPurchased', (e) => {
      this.ownsLegendary = true;
      const costumeId = e.detail?.costumeId;
      if (costumeId) this.ownedCostumes[costumeId] = true;
      if (this.player && this.currentProfile) {
        this.updatePlayerLabel(this.currentProfile, this.currentSomName);
      }
    });
  }

  update(inputSystem, collisionSystem) {
    if (this.modal.isOpen) return;

    const { dx, dz, isMoving } = inputSystem.getMovement(this.player);
    
    if (isMoving) {
      const currentPos = this.player.getPosition();
      const nextX = currentPos.x + dx;
      const nextZ = currentPos.z + dz;

      // Check for collision at new position
      if (!collisionSystem.checkCollision(nextX, nextZ)) {
        // Safe to move
        this.player.move(dx, dz);
      } else {
        // Collision detected! Try sliding
        let moved = false;

        // Try moving X only
        if (dx !== 0 && !collisionSystem.checkCollision(nextX, currentPos.z)) {
          this.player.move(dx, 0);
          moved = true;
        } 
        // Try moving Z only
        else if (dz !== 0 && !collisionSystem.checkCollision(currentPos.x, nextZ)) {
          this.player.move(0, dz);
          moved = true;
        }

        // If neither worked, we are stuck or running into a corner. 
        // We still need to update rotation to face the input direction even if blocked
        if (!moved) {
          // Manually update rotation to face input
          this.player.getMesh().rotation.y = Math.atan2(dx, dz);
          this.player.animateWalk(true); // Keep walking animation running "against wall"
        }
      }
      
      // Only update camera when actually moving (optimization)
      this.cameraManager.followTarget(this.player.getPosition());
    } else {
      this.player.animateWalk(false);
    }
  }


  async handleWalletConnected(detail) {
    const { profile, somName } = detail;
    
    if (this.player && profile) {
      this.currentProfile = profile;
      
      this.resetPlayerState(profile);

      // Check ownership for all legendary variants (so we can show correct appearance)
      try {
        const [r0, r1, r2, r3] = await Promise.all([
          CostumeService.checkOwnership(profile.wallet_address, 'legendary'),
          CostumeService.checkOwnership(profile.wallet_address, 'legendary_red'),
          CostumeService.checkOwnership(profile.wallet_address, 'legendary_green'),
          CostumeService.checkOwnership(profile.wallet_address, 'legendary_purple'),
        ]);
        this.ownsLegendary = r0.owned;
        this.ownedCostumes = {
          legendary: r0.owned,
          legendary_red: r1.owned,
          legendary_green: r2.owned,
          legendary_purple: r3.owned,
        };
      } catch {
        this.ownsLegendary = false;
        this.ownedCostumes = {};
      }

      // Apply saved costume from profile (database) so F5 / reload shows correct outfit
      if (profile.visual_config && profile.visual_config.lightColor) {
        const hexColor = profile.visual_config.lightColor.replace('#', '').trim();
        const colorInt = parseInt(hexColor, 16);
        if (!isNaN(colorInt)) {
          this.player.setNeonColor(colorInt);
          const modelType = (profile.visual_config.modelType || '').toLowerCase();
          const isLegendaryByModel = modelType === 'legendary';
          const isLegendaryHex = [0xe8f4ff, 0xd0e8ff, 0xff0022, 0x22ff88, 0xaa66ff].some(h => (colorInt & 0xffffff) === (h & 0xffffff));
          this.player.setLegendaryMode(!!(isLegendaryByModel || isLegendaryHex));
        }
      }

      // Only use somName if it's actually a primary domain (set primary)
      // Check primary domain from service to ensure it's set as primary
      let primaryDomain = null;
      try {
        const { domainService } = await import('../../services/DomainService.js');
        primaryDomain = await domainService.getPrimaryDomain(profile.wallet_address);
        
        if (primaryDomain && primaryDomain.trim()) {
          // Only set if there's a valid primary domain
          const domainName = primaryDomain.endsWith('.somi') ? primaryDomain : `${primaryDomain}.somi`;
          this.currentSomName = domainName;
          this.updatePlayerLabel(profile, domainName);
        } else {
          // No primary domain set - show wallet address
          this.currentSomName = null;
          this.updatePlayerLabel(profile, null);
        }
      } catch (err) {
        console.warn('Failed to check primary domain on wallet connect:', err);
        // Fallback: only use somName if it was explicitly set as primary
        // Otherwise show wallet address
        this.currentSomName = null;
        this.updatePlayerLabel(profile, null);
      }
    }
  }

  getColorNameFromHex(hexColor, profile = null) {
    const hex = (hexColor || '').toString().toLowerCase().replace('#', '');
    if (hex === 'ff0022' && profile?.visual_config?.modelType === 'legendary') return 'legendary_red';
    const colorMap = {
      '00ffff': 'cyan', '00ffcc': 'cyan',
      'ffaa00': 'orange', 'ff0022': 'red',
      'e8f4ff': 'legendary', 'd0e8ff': 'legendary',
      '22ff88': 'legendary_green', '11dd66': 'legendary_green',
      'aa66ff': 'legendary_purple', '8844dd': 'legendary_purple',
    };
    return colorMap[hex] || null;
  }

  async updatePlayerLabel(profile, somName = null) {
    if (!this.player || !profile) return;

    // Use passed somName or fallback to stored value
    const displaySomName = somName || this.currentSomName;

    const level = parseInt(profile.level || 1);
    const addr = profile.wallet_address;

    // Prefer visual_config from profile (saved on server), then localStorage
    let savedColor = (profile.visual_config && profile.visual_config.lightColor)
      ? this.getColorNameFromHex(profile.visual_config.lightColor, profile)
      : (addr ? localStorage.getItem(`characterColor_${addr}`) : null);
    let colorName = savedColor;

    const owned = (id) => this.ownedCostumes[id] || (id === 'legendary' && this.ownsLegendary);
    const legendaryIds = ['legendary', 'legendary_red', 'legendary_green', 'legendary_purple'];
    const hasOwnershipData = this.ownedCostumes && Object.keys(this.ownedCostumes).length > 0;

    // Validate saved color is available for current level + ownership
    if (!colorName ||
        (colorName === 'orange' && level < 3) ||
        (colorName === 'red' && level < 7) ||
        (legendaryIds.includes(colorName) && hasOwnershipData && !owned(colorName))) {
      if (level >= 7) colorName = 'red';
      else if (level >= 3) colorName = 'orange';
      else colorName = 'cyan';
    }

    // Map color name to hex values and legendary mode
    let labelColor, neonColor, isLegendary = false;
    switch (colorName) {
      case 'legendary':
        labelColor = '#e8f4ff';
        neonColor = 0xe8f4ff;
        isLegendary = true;
        break;
      case 'legendary_red':
        labelColor = '#ff0022';
        neonColor = 0xff0022;
        isLegendary = true;
        break;
      case 'legendary_green':
        labelColor = '#22ff88';
        neonColor = 0x22ff88;
        isLegendary = true;
        break;
      case 'legendary_purple':
        labelColor = '#aa66ff';
        neonColor = 0xaa66ff;
        isLegendary = true;
        break;
      case 'orange':
        labelColor = '#ffaa00';
        neonColor = 0xffaa00;
        break;
      case 'red':
        labelColor = '#ff0000';
        neonColor = 0xff0022;
        break;
      case 'cyan':
      default:
        labelColor = '#00ffff';
        neonColor = 0x00ffff;
        break;
    }

    this.player.setNeonColor(neonColor); // Set color first so Crimson = full neon red on crown/orbs/aura
    this.player.setLegendaryMode(isLegendary);

    // Show label for all levels
    if (addr) {
      // Check if player has minted Quest Badge
      const hasBadge = await badgeService.hasBadge(addr);

      // Use Somnia domain name if available, otherwise shortened address
      const displayName = displaySomName || `${addr.slice(0, 6)}...${addr.slice(-4)}`;
      await this.player.createNameLabel(displayName, labelColor, hasBadge);
    }
  }

  resetPlayerState(profileData = null) {
    // Clear Somnia domain name
    this.currentSomName = null;
    
    if (this.player) {
      this.player.resetPosition();
      this.player.removeNameLabel();
      
      // Only reset color if disconnecting (profileData is null)
      // If connecting (profileData exists), updatePlayerLabel will set the correct color
      if (!profileData) {
        // Reset to default level 0 appearance (blue neon, no name)
        // This ensures character returns to default state when disconnected
        // IMPORTANT: Disable legendary mode first to remove crown, particles, aura, etc.
        this.player.setLegendaryMode(false);
        this.player.setNeonColor(0x00ffff); // Default Cyan (level 0)
      }
      
      this.cameraManager.followTarget(this.player.getPosition());
    }
  }

  getCurrentSomName() {
    return this.currentSomName;
  }

  setCurrentSomName(name) {
    this.currentSomName = name;
  }
}

