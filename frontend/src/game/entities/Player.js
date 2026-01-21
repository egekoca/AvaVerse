import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Player Entity - Titan Mech
 * Enhanced visibility with neon accents and glow effects
 */
export class Player {
  constructor() {
    this.mesh = new THREE.Group();
    this.userData = {
      leftArm: null,
      rightArm: null,
      leftLeg: null,
      rightLeg: null,
      walkTime: 0
    };
    
    // Material references for dynamic color updates
    this.neonMaterial = null;
    this.visorMaterial = null;
    this.coreRingMat = null;
    this.visorGlowMat = null;
    this.groundRingMat = null;
    this.neonGreenMaterial = null;
    this.legStripeMat = null; // Special material for leg neon stripes
    this.playerLight = null;
    this.nameLabel = null;
    this.currentLabelText = null; // Store label text for color updates
    this.currentLabelColor = '#00ffff'; // Store label color
    
    // Legendary white/crystal materials and crown
    this.legendaryCrown = null; // Crown mesh for legendary skin
    this.legendaryGlowMat = null; // Animated glow material
    this.isLegendary = false; // Track if legendary skin is active
    this.legendaryAnimationTime = 0; // Animation time for legendary effects
    this.legendaryParticles = null; // Particle system for legendary effects
    this.legendaryAura = null; // Aura ring around character
    this.legendaryTrail = null; // Trail particles when moving
    this.swordHandle = null; // Sword handle reference
    this.swordBlade = null; // Sword blade reference
    this.swordGroup = null; // Sword group for easy repositioning

    this.createModel();
    this.mesh.scale.set(CONFIG.player.scale, CONFIG.player.scale, CONFIG.player.scale);
  }

  setNeonColor(hexColor) {
    // Convert hex/string color to THREE.Color object
    const color = new THREE.Color(hexColor);

    // Check if we are setting to the "High Level" orange color
    // Using getHex() to compare integer color values
    const isHighLevel = color.getHex() === 0xffaa00;

    // Update main neon material - reused by many parts (stripes, rings, core)
    if (this.neonMaterial) {
      this.neonMaterial.color.set(color);
    }
    
    // Update visor material
    if (this.visorMaterial) {
      this.visorMaterial.color.set(color);
    }

    // Update glow/transparent materials
    if (this.coreRingMat) {
      this.coreRingMat.color.set(color);
    }
    if (this.visorGlowMat) {
      this.visorGlowMat.color.set(color);
    }
    if (this.groundRingMat) {
      this.groundRingMat.color.set(color);
    }

    // Update "Green" parts (Sword/Thrusters)
    // Now they follow the main neon color (Cyan default, Orange high level)
    if (this.neonGreenMaterial) {
      this.neonGreenMaterial.color.set(color);
    }

    // Update leg stripe material
    if (this.legStripeMat) {
      this.legStripeMat.color.set(color);
    }

    // Update point light
    if (this.playerLight) {
      this.playerLight.color.set(color);
    }
    
    // Update label color if it exists - recreate label with new color
    if (this.nameLabel && this.currentLabelText) {
      const colorHex = '#' + hexColor.toString(16).padStart(6, '0');
      this.createNameLabel(this.currentLabelText, colorHex);
    }
  }

  createNameLabel(text, color = '#00ffff') {
    // Remove existing if any
    if (this.nameLabel) {
      this.mesh.remove(this.nameLabel);
      this.nameLabel = null;
    }

    if (!text) {
      this.currentLabelText = null;
      return;
    }

    // Store label text and color for future color updates
    this.currentLabelText = text;
    this.currentLabelColor = color;

    // Create temporary context to measure text width
    const tempCanvas = document.createElement('canvas');
    const tempContext = tempCanvas.getContext('2d');
    tempContext.font = 'bold 60px "Orbitron", sans-serif';
    
    // Measure text width
    const textMetrics = tempContext.measureText(text);
    const textWidth = textMetrics.width;
    
    // Calculate canvas dimensions with padding
    const padding = 40; // 20px padding on each side
    const canvasWidth = Math.max(512, Math.ceil(textWidth) + padding); // Minimum 512px, or text width + padding
    const canvasHeight = 128;
    
    // Create canvas for text
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;

    // Text style
    context.font = 'bold 60px "Orbitron", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    
    // Glow effect - enhance red color for better visibility
    // For red colors, use pure red for shadow to avoid pink tint
    const shadowColor = color.toLowerCase() === '#ff0022' || color.toLowerCase() === '#ff0000' 
      ? '#ff0000' // Pure red shadow for red text
      : color;
    
    context.shadowColor = shadowColor;
    context.shadowBlur = 25; // Slightly increased blur for stronger glow
    context.fillStyle = color; // Use original color for fill
    
    // Draw text centered in canvas
    context.fillText(text, canvasWidth / 2, canvasHeight / 2);

    // Create sprite
    const texture = new THREE.CanvasTexture(canvas);
    const material = new THREE.SpriteMaterial({ 
      map: texture, 
      transparent: true,
      depthTest: false,
      color: 0xffffff // Base white, let texture carry color/glow
    });
    
    this.nameLabel = new THREE.Sprite(material);
    this.nameLabel.position.set(0, 3.5, 0); // Above head
    
    // Scale sprite based on canvas aspect ratio
    // Base scale: 2.75 width, 0.69 height (for 512x128 canvas)
    // Adjust width scale proportionally to canvas width
    const baseWidth = 512;
    const widthScale = (canvasWidth / baseWidth) * 2.75;
    this.nameLabel.scale.set(widthScale, 0.69, 1);
    
    this.mesh.add(this.nameLabel);
  }

  removeNameLabel() {
    if (this.nameLabel) {
      this.mesh.remove(this.nameLabel);
      this.nameLabel = null;
    }
    this.currentLabelText = null;
    this.currentLabelColor = '#00ffff';
  }

  createModel() {
    // Main body - lighter metallic gray (not black)
    const bodyMat = new THREE.MeshLambertMaterial({ color: 0x3a3a45 });
    const accentMat = new THREE.MeshLambertMaterial({ color: 0x4a4a55 });
    
    // Neon materials - Store references
    this.neonMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // Default Cyan
    this.neonGreenMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // For sword/thrusters (Now Cyan)
    this.visorMaterial = new THREE.MeshBasicMaterial({ color: 0x00ffff }); // Default Cyan
    
    // Transparent glow materials - Store references
    this.coreRingMat = new THREE.MeshBasicMaterial({ 
      color: 0x00ffff, 
      transparent: true, 
      opacity: 0.5 
    });
    
    this.visorGlowMat = new THREE.MeshBasicMaterial({ 
      color: 0x00ffff, 
      transparent: true, 
      opacity: 0.4 
    });
    
    this.groundRingMat = new THREE.MeshBasicMaterial({ 
      color: 0x00ffff, 
      transparent: true, 
      opacity: 0.3,
      side: THREE.DoubleSide
    });

    const neonCyan = this.neonMaterial;
    const visorMat = this.visorMaterial;

    // === TORSO ===
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 0.35, 0.9, 8),
      bodyMat
    );
    torso.position.y = 1.3;
    this.mesh.add(torso);

    // Torso neon ring
    const torsoRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.45, 0.05, 8, 16),
      neonCyan
    );
    torsoRing.rotation.x = Math.PI / 2;
    torsoRing.position.y = 1.1;
    this.mesh.add(torsoRing);

    // === CHEST ===
    const chest = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.55, 0.55),
      accentMat
    );
    chest.position.set(0, 1.45, 0.1);
    this.mesh.add(chest);

    // Chest neon lines
    const chestLine1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.77, 0.08, 0.02),
      neonCyan
    );
    chestLine1.position.set(0, 1.55, 0.38);
    this.mesh.add(chestLine1);
    
    const chestLine2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.77, 0.08, 0.02),
      neonCyan
    );
    chestLine2.position.set(0, 1.35, 0.38);
    this.mesh.add(chestLine2);

    // Power core - bright glowing
    const core = new THREE.Mesh(
      new THREE.CircleGeometry(0.18, 16),
      neonCyan
    );
    core.position.set(0, 1.45, 0.39);
    this.mesh.add(core);
    
    // Core glow ring
    const coreRing = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.25, 16),
      this.coreRingMat
    );
    coreRing.position.set(0, 1.45, 0.38);
    this.mesh.add(coreRing);

    // === HEAD ===
    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.6, 0.6),
      bodyMat
    );
    head.position.y = 2.0;
    this.mesh.add(head);

    // Helmet accent
    const helmet = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.15, 0.62),
      accentMat
    );
    helmet.position.y = 2.2;
    this.mesh.add(helmet);

    // Visor - bright glowing
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.18, 0.2),
      visorMat
    );
    visor.position.set(0, 2.0, 0.22);
    this.mesh.add(visor);

    // Visor glow effect
    const visorGlow = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.2, 0.05),
      this.visorGlowMat
    );
    visorGlow.position.set(0, 2.0, 0.35);
    this.mesh.add(visorGlow);

    // Head side lights
    const headLight1 = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.3, 0.08),
      neonCyan
    );
    headLight1.position.set(-0.28, 2.0, 0.1);
    this.mesh.add(headLight1);
    
    const headLight2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.3, 0.08),
      neonCyan
    );
    headLight2.position.set(0.28, 2.0, 0.1);
    this.mesh.add(headLight2);

    // Create legendary crown and effects (initially hidden)
    this.createLegendaryCrown();
    this.createLegendaryEffects();

    // === ARMS ===
    this.createArms(bodyMat, accentMat, neonCyan);

    // === LEGS ===
    this.createLegs(bodyMat, accentMat, neonCyan);

    // === BACKPACK / JETPACK ===
    const backpack = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.6, 0.3),
      accentMat
    );
    backpack.position.set(0, 1.4, -0.35);
    this.mesh.add(backpack);

    // Jetpack thrusters
    const thruster1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.15, 0.3, 8),
      this.neonGreenMaterial
    );
    thruster1.position.set(-0.15, 1.1, -0.4);
    this.mesh.add(thruster1);
    
    const thruster2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.15, 0.3, 8),
      this.neonGreenMaterial
    );
    thruster2.position.set(0.15, 1.1, -0.4);
    this.mesh.add(thruster2);

    // === SWORD ===
    // Create sword group for easy repositioning
    this.swordGroup = new THREE.Group();
    
    // Handle
    this.swordHandle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.4, 8),
      accentMat
    );
    this.swordHandle.position.set(0.4, 1.6, -0.35);
    this.swordHandle.rotation.z = -0.5;
    this.swordGroup.add(this.swordHandle);
    
    // Blade - glowing, bright for legendary (shortened to prevent ground clipping)
    this.swordBlade = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 1.0, 0.03), // Blade length shortened to prevent ground clipping
      this.neonGreenMaterial
    );
    this.swordBlade.position.set(0.55, 2.0, -0.35);
    this.swordBlade.rotation.z = -0.5;
    this.swordBlade.renderOrder = 100; // Render on top
    this.swordGroup.add(this.swordBlade);
    
    // Ensure sword is visible by default
    this.swordGroup.visible = true;
    this.mesh.add(this.swordGroup);

    // === POINT LIGHT - makes character glow ===
    this.playerLight = new THREE.PointLight(0x00ffff, 0.8, 15);
    this.playerLight.position.y = 1.5;
    this.mesh.add(this.playerLight);

    // Ground indicator ring
    const groundRing = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1.0, 24),
      this.groundRingMat
    );
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.05;
    this.mesh.add(groundRing);
  }

  createArms(bodyMat, accentMat, neonMat) {
    const shoulderGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
    const armGeo = new THREE.CylinderGeometry(0.14, 0.12, 0.75, 8);

    // Left Arm
    const leftArmGroup = new THREE.Group();
    leftArmGroup.position.set(-0.55, 1.5, 0);
    
    const lShoulder = new THREE.Mesh(shoulderGeo, accentMat);
    leftArmGroup.add(lShoulder);
    
    const lArm = new THREE.Mesh(armGeo, bodyMat);
    lArm.position.y = -0.4;
    leftArmGroup.add(lArm);
    
    // Arm neon ring
    const lArmRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.03, 8, 16),
      neonMat
    );
    lArmRing.rotation.x = Math.PI / 2;
    lArmRing.position.y = -0.5;
    leftArmGroup.add(lArmRing);
    
    this.mesh.add(leftArmGroup);
    this.userData.leftArm = leftArmGroup;

    // Right Arm
    const rightArmGroup = new THREE.Group();
    rightArmGroup.position.set(0.55, 1.5, 0);
    
    const rShoulder = new THREE.Mesh(shoulderGeo, accentMat);
    rightArmGroup.add(rShoulder);
    
    const rArm = new THREE.Mesh(armGeo, bodyMat);
    rArm.position.y = -0.4;
    rightArmGroup.add(rArm);
    
    const rArmRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.03, 8, 16),
      neonMat
    );
    rArmRing.rotation.x = Math.PI / 2;
    rArmRing.position.y = -0.5;
    rightArmGroup.add(rArmRing);
    
    this.mesh.add(rightArmGroup);
    this.userData.rightArm = rightArmGroup;
  }

  createLegs(bodyMat, accentMat, neonMat) {
    const legGeo = new THREE.BoxGeometry(0.32, 0.85, 0.38);

    // Create special material for leg neon stripe to prevent flickering
    // Store as class property so it can be updated in setNeonColor()
    this.legStripeMat = neonMat.clone();
    this.legStripeMat.depthWrite = false; // Prevent depth buffer conflicts
    this.legStripeMat.depthTest = true; // Still test against depth
    this.legStripeMat.polygonOffset = true;
    this.legStripeMat.polygonOffsetFactor = -1;
    this.legStripeMat.polygonOffsetUnits = -1;
    this.legStripeMat.toneMapped = false; // Prevent aliasing/flickering

    // Left Leg
    const leftLegGroup = new THREE.Group();
    leftLegGroup.position.set(-0.25, 0.8, 0);
    
    const lLeg = new THREE.Mesh(legGeo, bodyMat);
    lLeg.position.y = -0.4;
    leftLegGroup.add(lLeg);
    
    // Leg neon stripe - with anti-flicker settings
    const lLegStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.85, 0.4),
      this.legStripeMat
    );
    lLegStripe.position.set(-0.14, -0.4, 0);
    lLegStripe.renderOrder = 5; // Render after leg body
    leftLegGroup.add(lLegStripe);
    
    // Knee light
    const lKnee = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.1, 0.1),
      neonMat
    );
    lKnee.position.set(0, -0.4, 0.2);
    leftLegGroup.add(lKnee);
    
    this.mesh.add(leftLegGroup);
    this.userData.leftLeg = leftLegGroup;

    // Right Leg
    const rightLegGroup = new THREE.Group();
    rightLegGroup.position.set(0.25, 0.8, 0);
    
    const rLeg = new THREE.Mesh(legGeo, bodyMat);
    rLeg.position.y = -0.4;
    rightLegGroup.add(rLeg);
    
    const rLegStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.85, 0.4),
      this.legStripeMat
    );
    rLegStripe.position.set(0.14, -0.4, 0);
    rLegStripe.renderOrder = 5; // Render after leg body
    rightLegGroup.add(rLegStripe);
    
    const rKnee = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.1, 0.1),
      neonMat
    );
    rKnee.position.set(0, -0.4, 0.2);
    rightLegGroup.add(rKnee);
    
    this.mesh.add(rightLegGroup);
    this.userData.rightLeg = rightLegGroup;
  }

  move(dx, dz) {
    this.mesh.position.x += dx;
    this.mesh.position.z += dz;
    
    if (dx !== 0 || dz !== 0) {
      this.mesh.rotation.y = Math.atan2(dx, dz);
      this.animateWalk(true);
    } else {
      this.animateWalk(false);
    }
  }

  animateWalk(isMoving) {
    if (isMoving) {
      this.userData.walkTime += CONFIG.player.walkAnimationSpeed;
      const wt = this.userData.walkTime;
      const sin = Math.sin(wt); // Cache sin calculation
      
      this.userData.leftArm.rotation.x = sin * 0.5;
      this.userData.rightArm.rotation.x = -sin * 0.5;
      this.userData.leftLeg.rotation.x = -sin * 0.6;
      this.userData.rightLeg.rotation.x = sin * 0.6;

      // Update legendary trail when moving
      if (this.isLegendary && this.legendaryTrail) {
        const positions = this.legendaryTrail.geometry.attributes.position;
        const currentPos = this.getPosition();
        
        // Shift trail positions backward
        for (let i = positions.count - 1; i > 0; i--) {
          const i3 = i * 3;
          const prevI3 = (i - 1) * 3;
          positions.array[i3] = positions.array[prevI3];
          positions.array[i3 + 1] = positions.array[prevI3 + 1];
          positions.array[i3 + 2] = positions.array[prevI3 + 2];
        }
        
        // Add new position at front
        positions.array[0] = currentPos.x;
        positions.array[1] = currentPos.y + 0.3;
        positions.array[2] = currentPos.z;
        
        positions.needsUpdate = true;
      }
      
      // Sword stays fixed in hand (no animation to prevent hand switching)
      // Keep sword rotation fixed to prevent it from switching hands or moving
      if (this.isLegendary && this.swordGroup && this.userData.rightArm && this.swordGroup.parent === this.userData.rightArm) {
        // Keep sword rotation fixed - don't animate it
        // Rotation is set in setLegendaryMode and stays constant
      }
    } else {
      // Faster decay for smoother stop
      const decay = 0.85;
      this.userData.leftArm.rotation.x *= decay;
      this.userData.rightArm.rotation.x *= decay;
      this.userData.leftLeg.rotation.x *= decay;
      this.userData.rightLeg.rotation.x *= decay;
      
      // Sword rotation stays fixed (set in setLegendaryMode)
      // No need to reset as it never changes
    }
  }

  getPosition() {
    return this.mesh.position;
  }

  resetPosition() {
    this.mesh.position.set(0, 0, 0);
    this.mesh.rotation.set(0, 0, 0);
    this.userData.walkTime = 0;
    this.animateWalk(false);
  }

  createLegendaryCrown() {
    // Create crown group
    const crownGroup = new THREE.Group();
    crownGroup.position.set(0, 2.5, 0); // Higher above head
    crownGroup.visible = false; // Hidden by default
    this.legendaryCrown = crownGroup;

    // Scale factor for larger crown
    const crownScale = 1.5; // 50% larger

    // Base crown ring - crystal white-blue, larger and brighter
    const crownBase = new THREE.Mesh(
      new THREE.TorusGeometry(0.3 * crownScale, 0.04 * crownScale, 16, 32),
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
        new THREE.ConeGeometry(0.06 * crownScale, 0.2 * crownScale, 8),
        new THREE.MeshBasicMaterial({ 
          color: 0xd0e8ff, 
          transparent: true, 
          opacity: 1.0 // Fully opaque for brightness
        })
      );
      spike.position.set(
        Math.cos(angle) * 0.3 * crownScale,
        0.1 * crownScale,
        Math.sin(angle) * 0.3 * crownScale
      );
      spike.rotation.z = Math.cos(angle) * 0.2;
      spike.rotation.x = Math.sin(angle) * 0.2;
      crownGroup.add(spike);
    }

    // Center gem (diamond-like) - brightest crystal, larger
    const centerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.1 * crownScale, 0),
      new THREE.MeshBasicMaterial({ 
        color: 0xb8e0ff, 
        transparent: true, 
        opacity: 1.0, // Fully opaque for brightness
        side: THREE.DoubleSide
      })
    );
    centerGem.position.y = 0.15 * crownScale;
    crownGroup.add(centerGem);

    // Remove glow effect - crown itself should be bright and shiny
    // No crownGlow mesh added

    // Create animated glow material for legendary effects (for shimmer animation)
    this.legendaryGlowMat = new THREE.MeshBasicMaterial({
      color: 0xe8f4ff,
      transparent: true,
      opacity: 1.0
    });

    this.mesh.add(crownGroup);
  }

  createLegendaryEffects() {
    // Create particle system for legendary aura
    const particleCount = 60; // Increased from 30 to 60
    const particles = new THREE.BufferGeometry();
    const positions = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    const sizes = new Float32Array(particleCount);

    const legendaryColor = new THREE.Color(0xe8f4ff);
    
    for (let i = 0; i < particleCount; i++) {
      const i3 = i * 3;
      // Position particles in a sphere around character
      const radius = 1.2 + Math.random() * 0.5;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(Math.random() * 2 - 1);
      
      positions[i3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      positions[i3 + 2] = radius * Math.cos(phi);
      
      // Colors
      colors[i3] = legendaryColor.r;
      colors[i3 + 1] = legendaryColor.g;
      colors[i3 + 2] = legendaryColor.b;
      
      // Sizes - increased for better visibility
      sizes[i] = 0.12 + Math.random() * 0.08; // Increased from 0.05-0.1 to 0.12-0.2
    }

    particles.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    particles.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    particles.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const particleMaterial = new THREE.PointsMaterial({
      size: 0.25, // Increased from 0.1 to 0.25 for larger particles
      transparent: true,
      opacity: 1.0, // Increased from 0.8 to 1.0 for maximum brightness
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.legendaryParticles = new THREE.Points(particles, particleMaterial);
    this.legendaryParticles.visible = false;
    this.mesh.add(this.legendaryParticles);

    // Create aura ring around character
    const auraGeometry = new THREE.RingGeometry(0.8, 1.2, 32);
    const auraMaterial = new THREE.MeshBasicMaterial({
      color: 0xe8f4ff,
      transparent: true,
      opacity: 0.7, // Increased opacity for more visibility
      side: THREE.DoubleSide
    });
    this.legendaryAura = new THREE.Mesh(auraGeometry, auraMaterial);
    this.legendaryAura.rotation.x = -Math.PI / 2;
    this.legendaryAura.position.y = 0.1;
    this.legendaryAura.visible = false;
    // Make aura ring independent of character rotation
    this.legendaryAura.matrixAutoUpdate = true;
    this.mesh.add(this.legendaryAura);

    // Create trail particles (will be updated when moving)
    const trailCount = 20;
    const trailGeometry = new THREE.BufferGeometry();
    const trailPositions = new Float32Array(trailCount * 3);
    const trailColors = new Float32Array(trailCount * 3);
    const trailSizes = new Float32Array(trailCount);

    for (let i = 0; i < trailCount; i++) {
      const i3 = i * 3;
      trailPositions[i3] = 0;
      trailPositions[i3 + 1] = 0;
      trailPositions[i3 + 2] = 0;
      
      trailColors[i3] = legendaryColor.r;
      trailColors[i3 + 1] = legendaryColor.g;
      trailColors[i3 + 2] = legendaryColor.b;
      
      trailSizes[i] = 0.08;
    }

    trailGeometry.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeometry.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
    trailGeometry.setAttribute('size', new THREE.BufferAttribute(trailSizes, 1));

    const trailMaterial = new THREE.PointsMaterial({
      size: 0.15,
      transparent: true,
      opacity: 0.6,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    this.legendaryTrail = new THREE.Points(trailGeometry, trailMaterial);
    this.legendaryTrail.visible = false;
    this.mesh.add(this.legendaryTrail);
  }


  updateLegendaryAnimation(deltaTime) {
    if (!this.isLegendary || !this.legendaryCrown) return;

    this.legendaryAnimationTime += deltaTime * 0.001; // Convert to seconds

    // Animate crown rotation (slow, elegant)
    if (this.legendaryCrown) {
      this.legendaryCrown.rotation.y = this.legendaryAnimationTime * 0.3; // Slow rotation
      
      // Subtle pulse effect
      const pulse = Math.sin(this.legendaryAnimationTime * 1.5) * 0.03 + 1;
      this.legendaryCrown.scale.set(pulse, pulse, pulse);
    }

    // Animate legendary particles (orbiting around character)
    if (this.legendaryParticles) {
      const positions = this.legendaryParticles.geometry.attributes.position;
      const time = this.legendaryAnimationTime;
      
      for (let i = 0; i < positions.count; i++) {
        const i3 = i * 3;
        const radius = 1.2 + Math.sin(time * 0.5 + i) * 0.2;
        const theta = time * 0.3 + i * 0.2;
        const phi = Math.PI / 2 + Math.sin(time * 0.4 + i) * 0.3;
        
        positions.array[i3] = radius * Math.sin(phi) * Math.cos(theta);
        positions.array[i3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
        positions.array[i3 + 2] = radius * Math.cos(phi);
      }
      positions.needsUpdate = true;
    }

    // Animate aura ring (pulsing effect)
    if (this.legendaryAura) {
      const pulse = Math.sin(this.legendaryAnimationTime * 2) * 0.1 + 1;
      this.legendaryAura.scale.set(pulse, pulse, 1);
      // Keep aura ring opacity brighter and pulsing
      this.legendaryAura.material.opacity = 0.6 + Math.sin(this.legendaryAnimationTime * 3) * 0.2;
      
      // Reset rotation to keep aura ring flat on ground regardless of character rotation
      // This ensures the ring doesn't rotate with the character
      this.legendaryAura.rotation.x = -Math.PI / 2;
      this.legendaryAura.rotation.y = 0;
      this.legendaryAura.rotation.z = 0;
    }

    // Animate trail particles (fade out when not moving)
    if (this.legendaryTrail && !this.userData.isMoving) {
      const positions = this.legendaryTrail.geometry.attributes.position;
      // Gradually fade trail positions
      for (let i = 0; i < positions.count; i++) {
        const i3 = i * 3;
        positions.array[i3 + 1] *= 0.95; // Fade upward
      }
      positions.needsUpdate = true;
    }

    // Animate crown materials for shimmer effect (bright and shiny)
    if (this.legendaryCrown) {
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
    }

    // Animate neon materials for legendary shimmer
    // Note: MeshBasicMaterial doesn't support emissive, so we use brightness variation instead
    if (this.neonMaterial && this.isLegendary) {
      const baseColor = new THREE.Color(0xe8f4ff);
      const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2) * 0.05;
      baseColor.multiplyScalar(brightness);
      this.neonMaterial.color.copy(baseColor);
    }

    if (this.visorMaterial && this.isLegendary) {
      const baseColor = new THREE.Color(0xd0e8ff);
      const brightness = 0.95 + Math.sin(this.legendaryAnimationTime * 2.2) * 0.05;
      baseColor.multiplyScalar(brightness);
      this.visorMaterial.color.copy(baseColor);
    }
  }

  setLegendaryMode(enabled) {
    this.isLegendary = enabled;
    
    if (this.legendaryCrown) {
      this.legendaryCrown.visible = enabled;
    }
    
    if (this.legendaryParticles) {
      this.legendaryParticles.visible = enabled;
    }
    
    if (this.legendaryAura) {
      this.legendaryAura.visible = enabled;
    }
    
    if (this.legendaryTrail) {
      this.legendaryTrail.visible = enabled;
    }

    if (enabled) {
      // Apply legendary white/crystal color
      const legendaryColor = 0xe8f4ff; // Light blue-white crystal color
      this.setNeonColor(legendaryColor);
      
      // Enhance materials for legendary look
      // Note: MeshBasicMaterial doesn't support emissive, so we use bright colors instead
      if (this.neonMaterial) {
        this.neonMaterial.color.setHex(legendaryColor);
        // Remove emissive for MeshBasicMaterial - it's not supported
        // Use bright color values instead for elite look
      }
      
      if (this.visorMaterial) {
        this.visorMaterial.color.setHex(0xd0e8ff); // Slightly darker blue-white
        // Remove emissive for MeshBasicMaterial
      }
      
      // Update only neon materials (not accentMat - shoulders, chest stay black)
      if (this.coreRingMat) {
        this.coreRingMat.color.setHex(legendaryColor);
        this.coreRingMat.opacity = 0.7;
      }
      
      if (this.legStripeMat) {
        this.legStripeMat.color.setHex(legendaryColor);
      }
      
      if (this.neonGreenMaterial) {
        this.neonGreenMaterial.color.setHex(legendaryColor);
      }
      
      if (this.playerLight) {
        this.playerLight.color.setHex(legendaryColor);
        this.playerLight.intensity = 1.3; // Brighter light for elite feel
      }
      
      // Note: accentMat (shoulders, chest, etc.) stays black - don't change it
      
      // Move sword to hand (right hand position)
      if (this.swordGroup && this.userData.rightArm) {
        // Remove sword from root and attach to right arm
        if (this.swordGroup.parent) {
          this.swordGroup.parent.remove(this.swordGroup);
        }
        this.userData.rightArm.add(this.swordGroup);
        
        // Reset handle and blade positions relative to group (for hand position)
        if (this.swordHandle) {
          this.swordHandle.position.set(0, 0, 0); // Handle at group origin
          this.swordHandle.rotation.set(0, 0, 0); // Reset rotation
        }
        if (this.swordBlade) {
          // Blade extends upward from handle
          // Handle is at group origin (0,0,0), blade extends upward
          this.swordBlade.position.set(0, 0.5, 0); // Blade extends upward (half of 1.0 length)
          this.swordBlade.rotation.set(0, 0, 0); // Blade is straight up
          this.swordBlade.renderOrder = 100; // Render on top
        }
        
        // Position and rotate the entire sword group at the end of the arm (hand position)
        // Right arm extends from y=1.5 to y=0.75 (arm length ~0.75)
        // Hand is at y=0.75, sword should point upward from there
        // Natural sword grip: slightly forward and angled upward, pointing outward
        this.swordGroup.position.set(0, -0.75, 0.1); // At the end of the arm (hand)
        this.swordGroup.rotation.set(Math.PI, -Math.PI / 6, Math.PI / 8); // X-axis flipped (Math.PI) so sword points outward
        
        // Make sword blade bright legendary color and ensure it's visible
        if (this.swordBlade && this.swordBlade.material) {
          this.swordBlade.material.color.setHex(legendaryColor);
          this.swordBlade.material.opacity = 1.0; // Fully opaque for brightness
          this.swordBlade.material.transparent = true; // Keep transparent for glow effect
        }
        if (this.swordHandle && this.swordHandle.material) {
          // Handle stays dark (accentMat color) - don't change it
        }
        
        // Ensure sword group and all children are visible
        this.swordGroup.visible = true;
        this.swordGroup.traverse((child) => {
          if (child.isMesh) {
            child.visible = true;
            child.matrixAutoUpdate = true;
          }
        });
      }
    } else {
      // Reset sword to back position
      if (this.swordGroup) {
        // Remove sword from current parent (arm or root)
        if (this.swordGroup.parent) {
          this.swordGroup.parent.remove(this.swordGroup);
        }
        // Attach back to root
        this.mesh.add(this.swordGroup);
        
        // Reset sword group position and rotation (back position)
        this.swordGroup.position.set(0, 0, 0);
        this.swordGroup.rotation.set(0, 0, 0);
        
        // Reset sword handle and blade positions (back position, relative to group)
        if (this.swordHandle) {
          this.swordHandle.position.set(0.4, 1.6, -0.35);
          this.swordHandle.rotation.set(0, 0, -0.5);
        }
        if (this.swordBlade) {
          this.swordBlade.position.set(0.55, 2.0, -0.35);
          this.swordBlade.rotation.set(0, 0, -0.5);
          // Reset sword color to default
          if (this.swordBlade.material) {
            this.swordBlade.material.color.setHex(0x00ffff); // Default cyan
          }
        }
      }
      // Reset to normal materials
      // No need to reset emissive for MeshBasicMaterial (it doesn't support it)
      if (this.playerLight) {
        this.playerLight.intensity = 0.8;
      }
    }
  }

  getMesh() {
    return this.mesh;
  }
}

export default Player;
