import * as THREE from 'three';

// Core
import { SceneManager } from './core/SceneManager.js';
import { CameraManager } from './core/CameraManager.js';
import { RendererManager } from './core/RendererManager.js';

// Entities
import { Player } from './entities/Player.js';
import { Building } from './entities/Building.js';

// World
import { ZoneManager } from './world/ZoneManager.js';

// Systems
import { InputSystem } from './systems/InputSystem.js';
import { InteractionSystem } from './systems/InteractionSystem.js';
import { PlayerManager } from './systems/PlayerManager.js';
import { CollisionSystem } from './systems/CollisionSystem.js';
import { WorldManager } from './systems/WorldManager.js';

// Config
import { CONFIG } from './config.js';
import { ProfileService } from '../services/ProfileService.js';

/**
 * Main Game Class
 * Coordinates all game systems
 * 
 * @class Game
 * @description Main game class that initializes and coordinates all game systems including
 * scene management, camera, renderer, player, input, interactions, and world. Manages the
 * game loop and handles wallet connection events.
 * 
 * @example
 * ```javascript
 * const game = new Game({ loader, modal, actionButton });
 * await game.init();
 * game.start();
 * ```
 */
export class Game {
  constructor(options = {}) {
    this.loader = options.loader;
    this.modal = options.modal;
    this.actionButton = options.actionButton;
    
    this.sceneManager = null;
    this.cameraManager = null;
    this.rendererManager = null;
    
    this.player = null;
    this.zoneManager = null;
    
    this.inputSystem = null;
    this.interactionSystem = null;
    this.playerManager = null;
    this.collisionSystem = null;
    this.worldManager = null;
    
    this.isRunning = false;
    this.animationId = null;
    this.clock = new THREE.Clock();

    // Raycaster for click interactions
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();
    
    // Performance throttling timestamps
    this.lastWorldUpdate = 0;
    this.lastInteractionUpdate = 0;

    // Quest guidance marker
    this.guidanceMarker = null;
    this.guidanceTarget = null; // Target building type
  }

  async init() {
    // Initialize core systems
    this.sceneManager = new SceneManager();
    this.cameraManager = new CameraManager();
    this.rendererManager = new RendererManager();

    // Zone manager
    this.zoneManager = new ZoneManager();

    // Initialize collision system
    this.collisionSystem = new CollisionSystem();

    // Initialize world manager
    this.worldManager = new WorldManager(this.sceneManager.getScene(), this.zoneManager);
    await this.worldManager.create();
    
    // Add physics colliders from world
    this.collisionSystem.addColliders(this.worldManager.getPhysicsColliders());

    // Create player
    this.createPlayer();

    // Initialize player manager
    this.playerManager = new PlayerManager(this.player, this.cameraManager, this.modal);

    // Initialize input system
    this.inputSystem = new InputSystem();

    // Initialize interaction system
    this.interactionSystem = new InteractionSystem(
      this.cameraManager,
      this.actionButton,
      this.modal
    );
    this.interactionSystem.setBuildings(this.worldManager.getBuildings());

    // Action button click handler
    this.actionButton.onClick = async () => {
      if (await this.interactionSystem.interact()) {
        this.inputSystem.disable();
      }
    };

    // Re-enable input when modal closes
    this.modal.setOnClose(() => {
      this.inputSystem.enable();
      // Clear guidance marker when modal closes (quest likely completed or cancelled)
      this.clearGuidanceMarker();
      // Show quest button when modal closes
      if (window.dailyQuests) {
        window.dailyQuests.show();
      }
    });

    // Hide quest button when modal opens
    this.modal.setOnOpen(() => {
      if (window.dailyQuests) {
        window.dailyQuests.hide();
      }
    });

    // Input Action (Enter Key)
    this.inputSystem.onAction(async () => {
      if (await this.interactionSystem.interact()) {
        this.inputSystem.disable();
      }
    });

    // Resize handler
    window.addEventListener('resize', () => this.onResize());

    // Click handler for scene interactions (e.g. billboards)
    window.addEventListener('click', (e) => this.onSceneClick(e));
    window.addEventListener('mousemove', (e) => this.onMouseMove(e));

    // Hide loader only after costume is applied (F5) or after timeout if no wallet
    this.loaderHideTimeout = null;
    this.loaderHidden = false;
    window.addEventListener('walletConnected', async (e) => {
      await this.handleWalletConnected(e.detail);
      this.hideLoaderOnce();
    });
    // If no wallet connected, hide loader after a short delay so screen still appears
    this.loaderHideTimeout = setTimeout(() => this.hideLoaderOnce(), 2800);

    // Listen for primary domain changes
    window.addEventListener('primaryDomainSet', async (e) => {
      const { domain } = e.detail;
      console.log('Primary domain set:', domain);
      
      // Update stored somName
      if (this.playerManager) {
        this.playerManager.setCurrentSomName(domain);
        
        // Update player label if profile exists
        const profile = ProfileService.getCurrentProfile();
        if (profile && this.player) {
          this.playerManager.updatePlayerLabel(profile, domain);
        }
      }
    });

    // Listen for primary domain cleared
    window.addEventListener('primaryDomainCleared', async () => {
      console.log('Primary domain cleared');
      
      // Clear stored somName
      if (this.playerManager) {
        this.playerManager.setCurrentSomName(null);
        
        // Update player label to show wallet address
        const profile = ProfileService.getCurrentProfile();
        if (profile && this.player) {
          this.playerManager.updatePlayerLabel(profile, null);
        }
      }
    });

    // Listen for domain name refresh (after operations like swap, deposit, etc.)
    window.addEventListener('refreshDomainName', async (e) => {
      const { account } = e.detail;
      if (!account || !this.playerManager) return;
      
      const profile = ProfileService.getCurrentProfile();
      if (!profile || profile.wallet_address !== account) return;
      
      try {
        // Only show domain if it's set as primary on-chain
        const { domainService } = await import('../services/DomainService.js');
        const primaryDomain = await domainService.getPrimaryDomain(account);
        
        if (primaryDomain && primaryDomain.trim()) {
          // Only set if there's a valid primary domain (set primary)
          const domainName = primaryDomain.endsWith('.somi') ? primaryDomain : `${primaryDomain}.somi`;
          this.playerManager.setCurrentSomName(domainName);
          this.playerManager.updatePlayerLabel(profile, domainName);
        } else {
          // No primary domain set - show wallet address
          this.playerManager.setCurrentSomName(null);
          this.playerManager.updatePlayerLabel(profile, null);
        }
      } catch (err) {
        console.warn('Failed to refresh domain name for player:', err);
        // Fallback to wallet address (no domain shown)
        this.playerManager.setCurrentSomName(null);
        this.playerManager.updatePlayerLabel(profile, null);
      }
    });

    window.addEventListener('walletDisconnected', () => {
      this.resetPlayerState();
    });
    
    // Update player label on XP gain
    window.addEventListener('xpGained', (e) => {
      const { totalXP, level } = e.detail;
      // We need the address, getting it from current profile service
      const profile = ProfileService.getCurrentProfile();
      if (profile) {
        // Update profile object with new level/xp for the label check
        profile.level = level;
        profile.xp = totalXP;
      // Use stored somName (already set in handleWalletConnected)
      if (this.playerManager) {
        this.playerManager.updatePlayerLabel(profile, this.playerManager.getCurrentSomName());
      }
      }
    });

    // Listen for quest guidance requests
    window.addEventListener('guideToBuilding', (e) => {
      const { buildingType } = e.detail;
      this.guideToBuilding(buildingType);
    });

    return this;
  }

  onSceneClick(event) {
    if (this.modal.isOpen) return;

    // Check if click is on quest UI - ignore if so
    const target = event.target;
    if (target && (
      target.closest('.daily-quest') ||
      target.classList.contains('daily-quest') ||
      target.closest('.daily-quest__button') ||
      target.closest('.daily-quest__panel') ||
      target.closest('.daily-quest__backdrop')
    )) {
      return; // Quest UI clicked, don't process billboard clicks
    }

    // Calculate mouse position in normalized device coordinates (-1 to +1)
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    // Update the picking ray with the camera and mouse position
    this.raycaster.setFromCamera(this.mouse, this.cameraManager.getCamera());

    // Check intersections with huge billboards
    const hugeBillboards = this.worldManager?.getHugeBillboards();
    if (hugeBillboards) {
      const meshes = hugeBillboards.getBillboards();
      const intersects = this.raycaster.intersectObjects(meshes, true);

      for (let i = 0; i < intersects.length; i++) {
        // Traverse up to find user data
        let obj = intersects[i].object;
        while (obj) {
          if (obj.userData && obj.userData.isLink) {
            window.open(obj.userData.url, '_blank');
            return;
          }
          obj = obj.parent;
        }
      }
    }
  }

  onMouseMove(event) {
    const hugeBillboards = this.worldManager?.getHugeBillboards();
    if (this.modal.isOpen || !hugeBillboards) return;

    // Calculate mouse position
    this.mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
    this.mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.cameraManager.getCamera());

    const meshes = hugeBillboards.getBillboards();
    const intersects = this.raycaster.intersectObjects(meshes, true);
    
    let isHoveringLink = false;
    for (let i = 0; i < intersects.length; i++) {
      let obj = intersects[i].object;
      while (obj) {
        if (obj.userData && obj.userData.isLink) {
          isHoveringLink = true;
          break;
        }
        obj = obj.parent;
      }
      if (isHoveringLink) break;
    }

    // Change cursor style
    document.body.style.cursor = isHoveringLink ? 'pointer' : 'default';
  }

  guideToBuilding(buildingType) {
    // Remove existing marker if present
    if (this.guidanceMarker) {
      this.sceneManager.getScene().remove(this.guidanceMarker);
      this.guidanceMarker = null;
    }

    // Find target building by type
    const buildings = this.worldManager.getBuildings();
    const targetBuilding = buildings.find(b => b.type === buildingType);
    
    if (!targetBuilding) {
      console.warn(`No building found for type: ${buildingType}`);
      return;
    }

    this.guidanceTarget = buildingType;

    // Get building color (hex format)
    const buildingColor = new THREE.Color(targetBuilding.color);

    // Create dashed line path from player to building
    const playerPos = this.player.getPosition();
    const points = [];
    points.push(new THREE.Vector3(playerPos.x, 0.1, playerPos.z)); // Start at player (slightly above ground)
    points.push(new THREE.Vector3(targetBuilding.x, 0.1, targetBuilding.z)); // End at building

    const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
    
    // Professional dashed line material with building color
    const lineMaterial = new THREE.LineDashedMaterial({
      color: buildingColor,
      linewidth: 2,
      scale: 1,
      dashSize: 2.0,  // Longer dashes for cleaner look
      gapSize: 1.2,   // Balanced gaps
      opacity: 0.85,
      transparent: true,
      depthWrite: false, // Prevent z-fighting with ground
      depthTest: true
    });

    this.guidanceMarker = new THREE.Line(lineGeometry, lineMaterial);
    this.guidanceMarker.computeLineDistances(); // Required for dashed lines
    
    // Add to scene
    this.sceneManager.getScene().add(this.guidanceMarker);

    console.log(`Guiding to ${buildingType} at (${targetBuilding.x}, ${targetBuilding.z})`);
  }

  updateGuidanceMarker() {
    if (!this.guidanceMarker || !this.guidanceTarget) return;

    // Remove guidance if modal is open (building portal/interaction active)
    if (this.modal.isOpen) {
      this.clearGuidanceMarker();
      return;
    }

    // Find target building
    const buildings = this.worldManager.getBuildings();
    const targetBuilding = buildings.find(b => b.type === this.guidanceTarget);
    
    if (!targetBuilding) return;

    // Update line from player to building
    const playerPos = this.player.getPosition();
    const points = [];
    points.push(new THREE.Vector3(playerPos.x, 0.1, playerPos.z));
    points.push(new THREE.Vector3(targetBuilding.x, 0.1, targetBuilding.z));
    
    this.guidanceMarker.geometry.setFromPoints(points);
    this.guidanceMarker.computeLineDistances(); // Recompute for dashed line

    // Subtle pulsing opacity for professional look
    const time = Date.now() * 0.001;
    this.guidanceMarker.material.opacity = 0.7 + Math.sin(time * 2) * 0.15;

    // Check if player reached the building
    const distance = Math.hypot(
      playerPos.x - targetBuilding.x,
      playerPos.z - targetBuilding.z
    );

    // If within interaction range, clear guidance
    if (distance < 6) {
      this.clearGuidanceMarker();
    }
  }

  clearGuidanceMarker() {
    if (this.guidanceMarker) {
      this.sceneManager.getScene().remove(this.guidanceMarker);
      this.guidanceMarker.geometry.dispose();
      this.guidanceMarker.material.dispose();
      this.guidanceMarker = null;
      this.guidanceTarget = null;
    }
  }


  createPlayer() {
    this.player = new Player();
    this.sceneManager.add(this.player.getMesh());
  }

  hideLoaderOnce() {
    if (this.loaderHidden) return;
    this.loaderHidden = true;
    if (this.loaderHideTimeout) {
      clearTimeout(this.loaderHideTimeout);
      this.loaderHideTimeout = null;
    }
    if (this.loader) this.loader.hide();
  }

  async handleWalletConnected(detail) {
    if (this.playerManager) {
      await this.playerManager.handleWalletConnected(detail);
    }
  }

  resetPlayerState(profileData = null) {
    if (this.playerManager) {
      this.playerManager.resetPlayerState(profileData);
    }
  }

  start() {
    this.isRunning = true;
    this.animate();
  }

  stop() {
    this.isRunning = false;
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }

  animate() {
    if (!this.isRunning) return;
    
    this.animationId = requestAnimationFrame(() => this.animate());
    
    const deltaTime = this.clock.getDelta();
    
    // Update legendary animation if active
    if (this.player && this.player.isLegendary) {
      this.player.updateLegendaryAnimation(deltaTime);
    }
    
    // Throttle heavy updates to improve performance
    const now = Date.now();
    if (this.lastWorldUpdate === undefined) this.lastWorldUpdate = 0;
    if (this.lastInteractionUpdate === undefined) this.lastInteractionUpdate = 0;
    
    const worldUpdateInterval = 16; // ~60fps for world updates
    const interactionUpdateInterval = 50; // 20fps for interactions (less critical)

    // Update player movement (always, critical for responsiveness)
    if (this.playerManager && this.collisionSystem) {
      this.playerManager.update(this.inputSystem, this.collisionSystem);
    }

    // Update world (throttled - highways, billboards, buildings)
    // Always update on first frame, then throttle
    if (this.worldManager && this.player && (this.lastWorldUpdate === 0 || (now - this.lastWorldUpdate >= worldUpdateInterval))) {
      this.worldManager.update(deltaTime, this.player.getPosition());
      this.lastWorldUpdate = now;
    }

    // Check interactions (throttled - less critical)
    // Always update on first frame, then throttle
    if (this.player && (this.lastInteractionUpdate === 0 || (now - this.lastInteractionUpdate >= interactionUpdateInterval))) {
      this.interactionSystem.update(this.player.getPosition());
      this.lastInteractionUpdate = now;
    }

    // Update quest guidance marker (always)
    if (this.guidanceMarker) {
      this.updateGuidanceMarker();
    }

    // Render (always - must be smooth)
    // Safety check: ensure managers are initialized
    if (!this.rendererManager || !this.sceneManager || !this.cameraManager) {
      return; // Skip render if managers are not initialized
    }
    
    const scene = this.sceneManager.getScene();
    const camera = this.cameraManager.getCamera();
    
    // Additional safety checks
    if (!scene || !camera) {
      return; // Skip render if scene or camera is missing
    }
    
    // Check if they are valid Three.js objects
    if (typeof scene !== 'object' || typeof camera !== 'object') {
      return; // Skip render if not objects
    }
    
    // Render only if everything is valid
    this.rendererManager.render(scene, camera);
  }


  onResize() {
    this.cameraManager.onResize();
    this.rendererManager.onResize();
  }

  dispose() {
    this.stop();
    if (this.worldManager) {
      this.worldManager.dispose();
    }
    this.rendererManager.dispose();
  }
}

export default Game;
