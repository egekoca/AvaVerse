import { ProfileService } from '../../services/ProfileService.js';
import CostumeService from '../../services/CostumeService.js';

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
    
    window.addEventListener('characterColorChanged', (e) => {
      if (this.player && this.currentProfile) {
        const { colorHex } = e.detail;
        this.player.setNeonColor(colorHex);
        this.updatePlayerLabel(this.currentProfile, this.currentSomName);
      }
    });

    window.addEventListener('legendaryPurchased', () => {
      this.ownsLegendary = true;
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

      // Check legendary ownership
      try {
        const { owned } = await CostumeService.checkOwnership(profile.wallet_address, 'legendary');
        this.ownsLegendary = owned;
      } catch { this.ownsLegendary = false; }

      if (profile.visual_config && profile.visual_config.lightColor) {
        const hexColor = profile.visual_config.lightColor.replace('#', '');
        const colorInt = parseInt(hexColor, 16);
        this.player.setNeonColor(colorInt);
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

  updatePlayerLabel(profile, somName = null) {
    if (!this.player || !profile) return;

    // Use passed somName or fallback to stored value
    const displaySomName = somName || this.currentSomName;

    const level = parseInt(profile.level || 1);
    const addr = profile.wallet_address;
    
    // Get selected color from localStorage or use level-based default
    const savedColor = addr ? localStorage.getItem(`characterColor_${addr}`) : null;
    let colorName = savedColor;
    
    // Validate saved color is available for current level + ownership
    if (!colorName ||
        (colorName === 'orange' && level < 3) ||
        (colorName === 'red' && level < 7) ||
        (colorName === 'legendary' && !this.ownsLegendary)) {
      if (level >= 7) colorName = 'red';
      else if (level >= 3) colorName = 'orange';
      else colorName = 'cyan';
    }
    
    // Map color name to hex values
    let labelColor, neonColor;
    switch (colorName) {
      case 'legendary':
        labelColor = '#e8f4ff'; // Legendary white-blue crystal
        neonColor = 0xe8f4ff;
        this.player.setLegendaryMode(true);
        break;
      case 'orange':
        labelColor = '#ffaa00';
        neonColor = 0xffaa00;
        this.player.setLegendaryMode(false);
        break;
      case 'red':
        labelColor = '#ff0000'; // Pure red for text visibility
        neonColor = 0xff0022; // Bridge red for character
        this.player.setLegendaryMode(false);
        break;
      case 'cyan':
      default:
        labelColor = '#00ffff';
        neonColor = 0x00ffff;
        this.player.setLegendaryMode(false);
        break;
    }
    
    this.player.setNeonColor(neonColor);
    
    // Show label for all levels
    if (addr) {
      // Use Somnia domain name if available, otherwise shortened address
      const displayName = displaySomName || `${addr.slice(0, 6)}...${addr.slice(-4)}`;
      this.player.createNameLabel(displayName, labelColor);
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

