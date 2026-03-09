import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CONFIG } from '../config.js';

/**
 * Building Builders
 * 3D model creator functions for each building type
 * Buildings are more visible with lighter colors and bright neon
 */

// GLB Loader instance
const gltfLoader = new GLTFLoader();

function setAlwaysVisible(mesh) {
  mesh.frustumCulled = false;
  mesh.visible = true;
  mesh.matrixAutoUpdate = true;
  // Render order: önemli binaların parçaları her zaman render edilsin
  if (!mesh.renderOrder) {
    mesh.renderOrder = 0;
  }
  if (mesh.material) {
    mesh.material.fog = false;
    // Transparent materyaller için depth fix
    if (mesh.material.transparent) {
      mesh.material.depthWrite = false;
      mesh.material.polygonOffset = true;
      mesh.material.polygonOffsetFactor = -2;
      mesh.material.polygonOffsetUnits = -2;
    }
  }
}

/**
 * Create floating neon text above building
 */
function createNeonText(text, color, yPosition) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  
  const colorHex = '#' + color.toString(16).padStart(6, '0');
  ctx.shadowColor = colorHex;
  ctx.shadowBlur = 30;
  
  ctx.fillStyle = colorHex;
  ctx.font = 'bold 72px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  
  // Draw multiple times for stronger glow
  for (let i = 0; i < 3; i++) {
    ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  }
  
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    side: THREE.DoubleSide,
    fog: false,
    depthWrite: false
  });
  
  const geometry = new THREE.PlaneGeometry(24, 6);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = yPosition;
  mesh.rotation.y = Math.PI / 4;
  setAlwaysVisible(mesh);
  
  return mesh;
}

/**
 * Create bright neon ring
 */
function createNeonRing(radius, tubeRadius, color, y) {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tubeRadius, 16, 48),
    new THREE.MeshBasicMaterial({ 
      color: color, 
      fog: false,
      transparent: true,
      opacity: 1
    })
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  setAlwaysVisible(ring);
  return ring;
}

// ==================== SWAP CITY ====================
export function buildSwapCity(group) {
  // Fix: prevent "parts popping in/out" when moving camera (z-fighting + transparent sorting)
  const applyGlowDepthFix = (mat) => {
    if (!mat) return;
    mat.fog = false;
    // For glow/transparent parts, don't write depth (reduces flicker/popping)
    mat.depthWrite = false;
    mat.depthTest = true;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
  };

  // Main tower - DARK BLUE (not black)
  const tower = new THREE.Mesh(
    new THREE.BoxGeometry(20, 70, 20),
    new THREE.MeshLambertMaterial({ color: 0x0a1525, fog: false })
  );
  tower.position.y = 35;
  setAlwaysVisible(tower);
  group.add(tower);

  // Accent edges
  const edgeMat = new THREE.MeshBasicMaterial({ color: 0x00ddff, fog: false });
  applyGlowDepthFix(edgeMat);
  
  // Vertical edge lights
  for (let i = 0; i < 4; i++) {
    const edge = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 70, 0.5),
      edgeMat
    );
    const angle = (i / 4) * Math.PI * 2;
    edge.position.set(
      // Slightly outside the tower surface (tower half-width is 10) to avoid z-fighting
      Math.cos(angle) * 10.4,
      35,
      Math.sin(angle) * 10.4
    );
    edge.renderOrder = 50;
    setAlwaysVisible(edge);
    group.add(edge);
  }

  // Bright neon rings - CYAN
  for (let i = 0; i < 4; i++) {
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, fog: false });
    applyGlowDepthFix(ringMat);
    const ring = new THREE.Mesh(
      new THREE.BoxGeometry(22, 1.5, 22),
      ringMat
    );
    ring.position.y = 10 + i * 15;
    ring.renderOrder = 40;
    setAlwaysVisible(ring);
    group.add(ring);
  }

  // Top crown
  const crownMat = new THREE.MeshBasicMaterial({ color: 0x00ccff, fog: false });
  applyGlowDepthFix(crownMat);
  const crown = new THREE.Mesh(new THREE.BoxGeometry(18, 3, 18), crownMat);
  crown.position.y = 71;
  crown.renderOrder = 45;
  setAlwaysVisible(crown);
  group.add(crown);

  // Holographic panels on all sides
  const panelMat = new THREE.MeshBasicMaterial({
    color: 0x00ccff,
    transparent: true,
    opacity: 0.4,
    side: THREE.DoubleSide,
    fog: false
  });
  applyGlowDepthFix(panelMat);
  
  for (let i = 0; i < 4; i++) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(12, 30), panelMat);
    const angle = (i / 4) * Math.PI * 2;
    // Panel'leri tower yüzeyinden biraz dışarı al (11 -> 11.2) - z-fighting önleme
    panel.position.set(Math.cos(angle) * 11.2, 40, Math.sin(angle) * 11.2);
    panel.rotation.y = angle + Math.PI / 2;
    panel.renderOrder = 60; // En üstte render edilsin (transparent)
    setAlwaysVisible(panel);
    group.add(panel);
  }

  // Ground ring
  const groundRing = createNeonRing(22, 1, 0x00ffff, 1);
  // Ensure ring doesn't fight with ground/base visuals
  if (groundRing?.material) applyGlowDepthFix(groundRing.material);
  groundRing.renderOrder = 30;
  group.add(groundRing);

  const neonText = createNeonText('SWAP', 0x00ffff, 80);
  group.add(neonText);
}

// ==================== LENDING TOWER ====================
export function buildLendingTower(group) {
  // Main structure - DARK PURPLE (not black)
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(15, 18, 50, 12),
    new THREE.MeshLambertMaterial({ color: 0x1a0a20, fog: false })
  );
  base.position.y = 25;
  setAlwaysVisible(base);
  group.add(base);

  // Bright pink neon rings
  group.add(createNeonRing(19, 1, 0xff0088, 2));
  group.add(createNeonRing(17, 0.8, 0xff0088, 25));
  group.add(createNeonRing(15, 0.8, 0xff0088, 48));

  // Vertical neon lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xff0066, fog: false });
  for (let i = 0; i < 8; i++) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 50, 0.5),
      lineMat
    );
    const angle = (i / 8) * Math.PI * 2;
    line.position.set(
      Math.cos(angle) * 16,
      25,
      Math.sin(angle) * 16
    );
    setAlwaysVisible(line);
    group.add(line);
  }

  // AvaVerse logo (Avalanche) - Rotating plane with texture
  const logoContainer = new THREE.Group();
  logoContainer.position.y = 60;
  group.add(logoContainer);

  const texLoader = new THREE.TextureLoader();
  texLoader.load('/avapng.png', (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    const logoSize = 20;
    const geometry = new THREE.PlaneGeometry(logoSize, logoSize);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      fog: false
    });
    const logo = new THREE.Mesh(geometry, material);
    logo.frustumCulled = false;
    logoContainer.add(logo);
  }, undefined, (err) => {
    console.error('Error loading AvaVerse logo:', err);
    const fallback = new THREE.Mesh(
      new THREE.TorusGeometry(8, 1.5, 16, 48),
      new THREE.MeshBasicMaterial({ color: 0xff0088, fog: false })
    );
    logoContainer.add(fallback);
  });

  group.userData.animItem = logoContainer;

  // "LEND" text on building surface (single face)
  const surfCanvas = document.createElement('canvas');
  surfCanvas.width = 256;
  surfCanvas.height = 128;
  const sCtx = surfCanvas.getContext('2d');
  sCtx.clearRect(0, 0, 256, 128);
  sCtx.shadowColor = '#ff0088';
  sCtx.shadowBlur = 20;
  sCtx.fillStyle = '#ff0088';
  sCtx.font = 'bold 90px Arial';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) sCtx.fillText('LEND', 128, 64);
  const surfTex = new THREE.CanvasTexture(surfCanvas);
  const surfMat = new THREE.MeshBasicMaterial({ map: surfTex, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false });

  const surfSign = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), surfMat);
  surfSign.position.set(0, 14, 17.5);
  surfSign.rotation.y = 0;
  setAlwaysVisible(surfSign);
  group.add(surfSign);

  const neonText = createNeonText('LEND', 0xff0088, 90);
  group.add(neonText);
}

// ==================== SOMNIA DOMAIN SERVICE ====================
export function buildDomainHub(group) {
  // Simple large building box (like background buildings but bigger)
  const width = 25;
  const depth = 25;
  const height = 45;
  
  const building = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    new THREE.MeshLambertMaterial({ color: CONFIG.colors.buildingBase, fog: false })
  );
  building.position.y = height / 2;
  setAlwaysVisible(building);
  group.add(building);

  // Neon border on top - All 4 sides
  // Front face
  const topLineFront = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.3, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 0.8, fog: false })
  );
  topLineFront.position.set(0, height + 0.1, depth / 2);
  setAlwaysVisible(topLineFront);
  group.add(topLineFront);
  
  // Back face
  const topLineBack = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.3, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 0.8, fog: false })
  );
  topLineBack.position.set(0, height + 0.1, -depth / 2);
  setAlwaysVisible(topLineBack);
  group.add(topLineBack);
  
  // Right side
  const topLineRight = new THREE.Mesh(
    new THREE.BoxGeometry(depth, 0.3, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 0.8, fog: false })
  );
  topLineRight.position.set(width / 2, height + 0.1, 0);
  topLineRight.rotation.y = Math.PI / 2;
  setAlwaysVisible(topLineRight);
  group.add(topLineRight);
  
  // Left side
  const topLineLeft = new THREE.Mesh(
    new THREE.BoxGeometry(depth, 0.3, 0.3),
    new THREE.MeshBasicMaterial({ color: 0xaa00ff, transparent: true, opacity: 0.8, fog: false })
  );
  topLineLeft.position.set(-width / 2, height + 0.1, 0);
  topLineLeft.rotation.y = Math.PI / 2;
  setAlwaysVisible(topLineLeft);
  group.add(topLineLeft);

  // Billboard frame - ONLY EDGES (no fill, just corners/borders)
  const frameWidth = width * 0.85;
  const frameHeight = height * 0.5;
  const frameThickness = 0.15; // Thickness of the border lines
  const frameDepth = 0.1;
  
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xaa00ff, fog: false });
  
  // Helper function to create frame edges (only borders, no fill)
  const createFrameEdges = (fw, fh, pos, rotY = 0) => {
    const frameGroup = new THREE.Group();
    frameGroup.position.copy(pos);
    frameGroup.rotation.y = rotY;
    
    // Top edge
    const topEdge = new THREE.Mesh(
      new THREE.BoxGeometry(fw, frameThickness, frameDepth),
      frameMat
    );
    topEdge.position.set(0, fh / 2, 0);
    frameGroup.add(topEdge);
    
    // Bottom edge
    const bottomEdge = new THREE.Mesh(
      new THREE.BoxGeometry(fw, frameThickness, frameDepth),
      frameMat
    );
    bottomEdge.position.set(0, -fh / 2, 0);
    frameGroup.add(bottomEdge);
    
    // Left edge
    const leftEdge = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, fh, frameDepth),
      frameMat
    );
    leftEdge.position.set(-fw / 2, 0, 0);
    frameGroup.add(leftEdge);
    
    // Right edge
    const rightEdge = new THREE.Mesh(
      new THREE.BoxGeometry(frameThickness, fh, frameDepth),
      frameMat
    );
    rightEdge.position.set(fw / 2, 0, 0);
    frameGroup.add(rightEdge);
    
    return frameGroup;
  };
  
  // Front frame (only edges) - with billboard
  const frameFront = createFrameEdges(frameWidth, frameHeight, 
    new THREE.Vector3(0, height * 0.55, depth / 2 + 0.15), 0);
  setAlwaysVisible(frameFront);
  group.add(frameFront);
  
  // Right side frame (only edges) - with billboard
  const frameRight = createFrameEdges(depth, frameHeight,
    new THREE.Vector3(width / 2 + 0.15, height * 0.55, 0), Math.PI / 2);
  setAlwaysVisible(frameRight);
  group.add(frameRight);

  // Billboard screen (animated scrolling text) - transparent background, only text
  const createBillboardTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d', { alpha: true }); // Alpha channel for transparent background
    
    // No background fill - transparent, only text will be drawn
    // Frame provides the purple border
    
    const texture = new THREE.CanvasTexture(canvas);
    texture.premultiplyAlpha = false; // Don't premultiply alpha
    texture.format = THREE.RGBAFormat; // Explicit format
    return { texture, canvas }; // Return both
  };
  
  const { texture: tex, canvas: billboardCanvas } = createBillboardTexture();
  tex.minFilter = THREE.LinearFilter; // Better filtering to prevent aliasing
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false; // Disable mipmaps for crisp text
  tex.needsUpdate = true;
  
  // Front billboard - Transparent background, only text visible, inside frame
  const billboardFront = new THREE.Mesh(
    new THREE.PlaneGeometry(frameWidth, frameHeight),
    new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.FrontSide,
      transparent: true, // Transparent background, only text visible
      toneMapped: false, // Keep colors bright
      depthWrite: false // Don't write depth for transparent objects
    })
  );
  billboardFront.position.set(0, height * 0.55, depth / 2 + 0.2); // Inside frame (frame is at 0.15, billboard slightly forward)
  billboardFront.renderOrder = 1; // Render after frame edges
  setAlwaysVisible(billboardFront);
  group.add(billboardFront);
  
  // Right side billboard - Transparent background, only text visible, inside frame
  const billboardRight = new THREE.Mesh(
    new THREE.PlaneGeometry(depth, frameHeight),
    new THREE.MeshBasicMaterial({
      map: tex,
      side: THREE.FrontSide,
      transparent: true, // Transparent background, only text visible
      toneMapped: false, // Keep colors bright
      depthWrite: false // Don't write depth for transparent objects
    })
  );
  billboardRight.position.set(width / 2 + 0.2, height * 0.55, 0); // Inside frame (frame is at 0.15, billboard slightly right)
  billboardRight.rotation.y = Math.PI / 2; // Face right
  billboardRight.renderOrder = 1; // Render after frame edges
  setAlwaysVisible(billboardRight);
  group.add(billboardRight);
  
  // Store texture and canvas for animation
  group.userData.billboardTexture = tex;
  group.userData.billboardCanvas = billboardCanvas; // Store canvas directly
  
  // Neon text above building (like other buildings)
  const neonText = createNeonText('DOMAIN', 0xaa00ff, 55);
  group.add(neonText);
}

// ==================== NFT LAB ====================
export function buildMintLab(group) {
  // Dome - DARK GREEN (not black)
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(18, 24, 24, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: 0x051510, fog: false })
  );
  dome.position.y = 10;
  dome.scale.y = 2;
  setAlwaysVisible(dome);
  group.add(dome);

  // Bright green neon rings
  group.add(createNeonRing(20, 1, 0x00ff88, 1));
  group.add(createNeonRing(18, 0.8, 0x00ff88, 20));
  group.add(createNeonRing(14, 0.8, 0x00ff88, 32));
  group.add(createNeonRing(8, 0.6, 0x00ff88, 38));

  // Dome meridian lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0x00ff66, fog: false });
  for (let i = 0; i < 8; i++) {
    const curve = new THREE.EllipseCurve(0, 0, 18, 36, 0, Math.PI, false, 0);
    const points = curve.getPoints(20);
    const geometry = new THREE.BufferGeometry().setFromPoints(
      points.map(p => new THREE.Vector3(p.x, p.y + 10, 0))
    );
    const line = new THREE.Line(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x00ff66 })
    );
    line.rotation.y = (i / 8) * Math.PI * 2;
    setAlwaysVisible(line);
    group.add(line);
  }

  // Top beacon
  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(3, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0x00ff88, fog: false })
  );
  beacon.position.y = 42;
  setAlwaysVisible(beacon);
  group.add(beacon);

  // "NFT" text on building surface (single face, like SWAP/GAME buildings)
  const surfCanvas = document.createElement('canvas');
  surfCanvas.width = 256;
  surfCanvas.height = 128;
  const sCtx = surfCanvas.getContext('2d');
  sCtx.clearRect(0, 0, 256, 128);
  sCtx.shadowColor = '#00ff88';
  sCtx.shadowBlur = 20;
  sCtx.fillStyle = '#00ff88';
  sCtx.font = 'bold 90px Arial';
  sCtx.textAlign = 'center';
  sCtx.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) sCtx.fillText('NFT', 128, 64);
  const surfTex = new THREE.CanvasTexture(surfCanvas);
  const surfMat = new THREE.MeshBasicMaterial({ map: surfTex, transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false });

  const surfSign = new THREE.Mesh(new THREE.PlaneGeometry(10, 5), surfMat);
  surfSign.position.set(0, 14, 18.5);
  surfSign.rotation.y = 0;
  setAlwaysVisible(surfSign);
  group.add(surfSign);

  const neonText = createNeonText('NFT', 0x00ff88, 52);
  group.add(neonText);
}

// ==================== GAME HOUSE (CASINO THEME) ====================
export function buildGameHouse(group) {
  const goldNeon = new THREE.MeshBasicMaterial({ color: 0xffaa00, fog: false });
  const goldBright = new THREE.MeshBasicMaterial({ color: 0xffcc00, fog: false });
  // BLACK base - casino aesthetic
  const bodyMat = new THREE.MeshLambertMaterial({ color: 0x050505, fog: false });
  const darkAccent = new THREE.MeshLambertMaterial({ color: 0x0a0a0a, fog: false });
  
  // Casino base - octagonal platform (more interesting than box)
  const baseRadius = 16;
  const baseHeight = 2;
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRadius, baseRadius, baseHeight, 8),
    bodyMat
  );
  base.position.y = 1;
  setAlwaysVisible(base);
  group.add(base);

  // Base golden neon ring
  group.add(createNeonRing(baseRadius + 1, 0.4, 0xffaa00, 0.3));

  // Main casino structure - octagonal tower (unique casino design)
  const towerRadius = 14;
  const towerHeight = 28;
  
  // Main tower body (octagonal)
  const mainTower = new THREE.Mesh(
    new THREE.CylinderGeometry(towerRadius, towerRadius, towerHeight, 8),
    bodyMat
  );
  mainTower.position.y = towerHeight / 2 + 1;
  setAlwaysVisible(mainTower);
  group.add(mainTower);

  // Golden vertical stripes (casino style, like slot machines) - OPTIMIZED: 8 -> 4
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xffcc00, fog: false });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, towerHeight, 0.4),
      stripeMat
    );
    stripe.position.set(
      Math.cos(angle) * towerRadius,
      towerHeight / 2 + 1,
      Math.sin(angle) * towerRadius
    );
    setAlwaysVisible(stripe);
    group.add(stripe);
  }

  // Horizontal golden neon rings (casino bands) - OPTIMIZED: 4 -> 3
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(towerRadius + 0.2, 0.5, 8, 8),
      goldNeon
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 6 + i * 9;
    setAlwaysVisible(ring);
    group.add(ring);
  }

  // Casino window lights (circular, like casino portholes) - OPTIMIZED: 24 -> 12 windows
  const windowLightMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, fog: false, transparent: true, opacity: 0.8 });
  const windowRows = 2; // Reduced from 3
  const windowsPerRow = 6; // Reduced from 8
  
  for (let row = 0; row < windowRows; row++) {
    const rowY = 6 + row * 12;
    for (let i = 0; i < windowsPerRow; i++) {
      const angle = (i / windowsPerRow) * Math.PI * 2;
      const window = new THREE.Mesh(
        new THREE.CircleGeometry(1.2, 8), // Reduced segments: 16 -> 8
        windowLightMat
      );
      window.position.set(
        Math.cos(angle) * (towerRadius - 0.3),
        rowY,
        Math.sin(angle) * (towerRadius - 0.3)
      );
      window.lookAt(new THREE.Vector3(0, rowY, 0));
      setAlwaysVisible(window);
      group.add(window);
    }
  }

  // Middle section - smaller octagon (stepped design)
  const middleRadius = towerRadius - 2;
  const middleHeight = 8;
  const middleTower = new THREE.Mesh(
    new THREE.CylinderGeometry(middleRadius, middleRadius, middleHeight, 8),
    darkAccent
  );
  middleTower.position.y = towerHeight + middleHeight / 2 + 1;
  setAlwaysVisible(middleTower);
  group.add(middleTower);

  // Middle section golden ring - OPTIMIZED: reduced segments
  const middleRing = new THREE.Mesh(
    new THREE.TorusGeometry(middleRadius + 0.2, 0.5, 8, 8),
    goldNeon
  );
  middleRing.rotation.x = Math.PI / 2;
  middleRing.position.y = towerHeight + 1;
  setAlwaysVisible(middleRing);
  group.add(middleRing);

  // Top section - smallest octagon (crown)
  const topRadius = middleRadius - 2;
  const topHeight = 6;
  const topTower = new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, topRadius, topHeight, 8),
    darkAccent
  );
  topTower.position.y = towerHeight + middleHeight + topHeight / 2 + 1;
  setAlwaysVisible(topTower);
  group.add(topTower);

  // Top golden ring - OPTIMIZED: reduced segments
  const topRing = new THREE.Mesh(
    new THREE.TorusGeometry(topRadius + 0.2, 0.5, 8, 8),
    goldBright
  );
  topRing.rotation.x = Math.PI / 2;
  topRing.position.y = towerHeight + middleHeight + 1;
  setAlwaysVisible(topRing);
  group.add(topRing);

  // AvaVerse logo (Avalanche) - Rotating, gold-tinted plane
  const logoContainer = new THREE.Group();
  logoContainer.position.y = towerHeight + middleHeight + topHeight + 5;
  group.add(logoContainer);

  const texLoaderGame = new THREE.TextureLoader();
  texLoaderGame.load('/avapng.png', (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace;
    const logoSize = 14;
    const geometry = new THREE.PlaneGeometry(logoSize, logoSize);
    const material = new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      side: THREE.DoubleSide,
      fog: false,
      color: 0xffdd88
    });
    const logo = new THREE.Mesh(geometry, material);
    logo.frustumCulled = false;
    logoContainer.add(logo);
  }, undefined, (err) => {
    console.error('Error loading AvaVerse logo for Game House:', err);
    const fallback = new THREE.Mesh(
      new THREE.TorusGeometry(5, 1, 16, 48),
      new THREE.MeshBasicMaterial({ color: 0xffaa00, fog: false })
    );
    logoContainer.add(fallback);
  });

  group.userData.animItem = logoContainer;

  // Dollar signs around the base
  const dollarCanvas = document.createElement('canvas');
  dollarCanvas.width = 64;
  dollarCanvas.height = 64;
  const dCtx = dollarCanvas.getContext('2d');
  dCtx.fillStyle = '#ffcc00';
  dCtx.font = 'bold 56px Arial';
  dCtx.textAlign = 'center';
  dCtx.textBaseline = 'middle';
  dCtx.fillText('$', 32, 32);
  const dollarTex = new THREE.CanvasTexture(dollarCanvas);
  const dollarMat = new THREE.MeshBasicMaterial({ map: dollarTex, transparent: true, side: THREE.DoubleSide, fog: false });

  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), dollarMat);
    sign.position.set(
      Math.cos(angle) * (baseRadius + 2),
      5,
      Math.sin(angle) * (baseRadius + 2)
    );
    sign.lookAt(new THREE.Vector3(0, 5, 0));
    setAlwaysVisible(sign);
    group.add(sign);
  }

  // Point lights (golden illumination) - OPTIMIZED: reduced intensity and range
  const gameLight1 = new THREE.PointLight(0xffaa00, 2, 60);
  gameLight1.position.set(0, towerHeight / 2 + 1, 0);
  group.add(gameLight1);

  const gameLight2 = new THREE.PointLight(0xffcc00, 1.5, 50);
  gameLight2.position.set(0, towerHeight + middleHeight + topHeight + 5, 0);
  group.add(gameLight2);

  // Removed gameLight3 and spotlight for better performance

  const neonText = createNeonText('GAME HOUSE', 0xffcc00, towerHeight + middleHeight + topHeight + 20);
  group.add(neonText);
}

// ==================== BRIDGE ====================
export function buildBridge(group) {
  // Brighter neon red tones
  const neonRed = 0xff0022;
  const neonRedBright = 0xff3355;
  const darkBase = 0x1a0a0a; // Taban ve pylonlar koyu, neonlar kırmızı

  // Prevent neon parts from flickering when moving (z-fighting with deck/pylons)
  const applyNeonDepthFix = (mat) => {
    if (!mat) return;
    // Neon parts should not write to depth to avoid popping/flicker when overlapping surfaces
    mat.depthWrite = false;
    // Keep depth test on (so neon can still be occluded properly) but offset slightly
    mat.depthTest = true;
    mat.polygonOffset = true;
    // More aggressive offset for hangers to prevent z-fighting
    mat.polygonOffsetFactor = -2;
    mat.polygonOffsetUnits = -2;
  };

  // Rotate and scale bridge; ~45° around Y for stronger angle
  group.rotation.y = -Math.PI / 4;
  group.scale.set(0.70, 0.70, 0.70);

  // Bridge deck (main platform)
  const deckWidth = 22;
  const deckLength = 140; // longer span
  const deckHeight = 2;

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(deckWidth, deckHeight, deckLength),
    new THREE.MeshLambertMaterial({ color: darkBase, fog: false })
  );
  deck.position.y = deckHeight / 2;
  setAlwaysVisible(deck);
  group.add(deck);

  // Deck neon edges
  const deckEdgeMat = new THREE.MeshBasicMaterial({ color: neonRed, fog: false });
  applyNeonDepthFix(deckEdgeMat);
  const edgeThickness = 0.3;
  const edgeHeight = deckHeight + 0.2;

  const frontEdge = new THREE.Mesh(
    new THREE.BoxGeometry(deckWidth, edgeThickness, edgeThickness),
    deckEdgeMat
  );
  frontEdge.position.set(0, edgeHeight, deckLength / 2);
  setAlwaysVisible(frontEdge);
  group.add(frontEdge);

  const backEdge = new THREE.Mesh(
    new THREE.BoxGeometry(deckWidth, edgeThickness, edgeThickness),
    deckEdgeMat
  );
  backEdge.position.set(0, edgeHeight, -deckLength / 2);
  setAlwaysVisible(backEdge);
  group.add(backEdge);

  const leftEdge = new THREE.Mesh(
    new THREE.BoxGeometry(edgeThickness, edgeThickness, deckLength),
    deckEdgeMat
  );
  leftEdge.position.set(-deckWidth / 2, edgeHeight, 0);
  setAlwaysVisible(leftEdge);
  group.add(leftEdge);

  const rightEdge = new THREE.Mesh(
    new THREE.BoxGeometry(edgeThickness, edgeThickness, deckLength),
    deckEdgeMat
  );
  rightEdge.position.set(deckWidth / 2, edgeHeight, 0);
  setAlwaysVisible(rightEdge);
  group.add(rightEdge);

  // Two main pylons (towers) far apart along the span
  const pylonHeight = 65;
  const pylonWidth = 3.5;
  const pylonDepth = 3.5;
  const pylonZ = deckLength * 0.35; // place pylons closer to ends

  const pylonMat = new THREE.MeshLambertMaterial({ color: darkBase, fog: false });
  const neonLineMat = new THREE.MeshBasicMaterial({ color: neonRed, fog: false });
  const topMat = new THREE.MeshBasicMaterial({ color: neonRedBright, fog: false });
  // Keep neon colors visually consistent (avoid tone mapping shifts)
  neonLineMat.toneMapped = false;
  topMat.toneMapped = false;
  applyNeonDepthFix(neonLineMat);
  applyNeonDepthFix(topMat);

  function addPylon(zPos, flip = 1) {
    const pylon = new THREE.Mesh(
      new THREE.BoxGeometry(pylonWidth, pylonHeight, pylonDepth),
      pylonMat
    );
    pylon.position.set(0, pylonHeight / 2, zPos * flip);
    setAlwaysVisible(pylon);
    group.add(pylon);

    // Neon vertical lines
    for (let i = 0; i < 4; i++) {
      const line = new THREE.Mesh(
        new THREE.BoxGeometry(0.25, pylonHeight, 0.25),
        neonLineMat
      );
      const angle = (i / 4) * Math.PI * 2;
      line.position.set(
        // Slightly further out to avoid intersecting the pylon surface (reduces z-fighting)
        Math.cos(angle) * 1.95,
        pylonHeight / 2,
        zPos * flip + Math.sin(angle) * 1.95
      );
      setAlwaysVisible(line);
      group.add(line);
    }

    // Pylon top cap
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(pylonWidth + 1.2, 2.2, pylonDepth + 1.2),
      topMat
    );
    cap.position.set(0, pylonHeight, zPos * flip);
    setAlwaysVisible(cap);
    group.add(cap);

    return { x: 0, y: pylonHeight, z: zPos * flip };
  }

  const leftTop = addPylon(-pylonZ, 1);
  const rightTop = addPylon(pylonZ, 1);

  // Helper to create a smooth parabolic cable between two points
  function createCable(start, end, sag, radius, material) {
    const mid = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    mid.y -= sag;
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(start.x, start.y, start.z),
      mid,
      new THREE.Vector3(end.x, end.y, end.z)
    );
    const geom = new THREE.TubeGeometry(curve, 64, radius, 8, false);
    const mesh = new THREE.Mesh(geom, material);
    setAlwaysVisible(mesh);
    return mesh;
  }

  // Main suspension cables (top-to-top parabolic)
  const mainCableMat = new THREE.MeshBasicMaterial({ color: neonRed, fog: false });
  applyNeonDepthFix(mainCableMat);
  const mainSag = 18;
  const leftToRightCable = createCable(
    new THREE.Vector3(leftTop.x, leftTop.y, leftTop.z),
    new THREE.Vector3(rightTop.x, rightTop.y, rightTop.z),
    mainSag,
    0.35,
    mainCableMat
  );
  group.add(leftToRightCable);

  // Vertical hangers from main cable to deck
  // FIX: Hanger'ları deck yüzeyinden yeterince yukarı alarak z-fighting'i önle
  const hangersCount = 18;
  // Deck'in gerçek üst yüzeyi: deckHeight/2 (deck'in merkezi) + deckHeight/2 (yarı yükseklik) = deckHeight
  const deckTopSurface = deckHeight; // Deck'in üst yüzeyi
  const hangerEpsilon = 0.8; // Deck yüzeyinden yeterince yukarı (z-fighting'i tamamen önlemek için)
  const hangerStartY = deckTopSurface + hangerEpsilon;
  
  // FIX: These are very thin; when moving camera they shimmer due to sub-pixel aliasing.
  // Make them slightly thicker so the perceived brightness stays stable.
  const hangerThickness = 0.32; // was 0.18

  for (let i = 1; i < hangersCount; i++) {
    const t = i / hangersCount;
    const pt = leftToRightCable.geometry.parameters.path.getPointAt(t);
    const hangerHeight = pt.y - hangerStartY;
    if (hangerHeight <= 0) continue;
    
    const hanger = new THREE.Mesh(
      new THREE.BoxGeometry(hangerThickness, hangerHeight, hangerThickness),
      neonLineMat
    );
    hanger.position.set(pt.x, hangerStartY + hangerHeight / 2, pt.z);
    // Render order: hanger'lar deck'ten sonra render edilsin (üstte görünsün)
    hanger.renderOrder = 100;
    setAlwaysVisible(hanger);
    group.add(hanger);
  }

  // Secondary side cables from pylon tops to deck corners (parabolic)
  const sideSag = 10;
  const deckEndZ = deckLength / 2;
  const deckX = deckWidth / 2;
  const sideCableMat = new THREE.MeshBasicMaterial({ color: neonRedBright, fog: false });
  applyNeonDepthFix(sideCableMat);
  
  // Use edgeHeight for side cables (they connect to deck edges)
  const deckEdgeY = edgeHeight;

  // Left pylon to left deck end
  group.add(
    createCable(
      new THREE.Vector3(leftTop.x, leftTop.y, leftTop.z),
      new THREE.Vector3(-deckX, deckEdgeY, -deckEndZ),
      sideSag,
      0.2,
      sideCableMat
    )
  );
  group.add(
    createCable(
      new THREE.Vector3(leftTop.x, leftTop.y, leftTop.z),
      new THREE.Vector3(deckX, deckEdgeY, -deckEndZ),
      sideSag,
      0.2,
      sideCableMat
    )
  );

  // Right pylon to right deck end
  group.add(
    createCable(
      new THREE.Vector3(rightTop.x, rightTop.y, rightTop.z),
      new THREE.Vector3(deckX, deckEdgeY, deckEndZ),
      sideSag,
      0.2,
      sideCableMat
    )
  );
  group.add(
    createCable(
      new THREE.Vector3(rightTop.x, rightTop.y, rightTop.z),
      new THREE.Vector3(-deckX, deckEdgeY, deckEndZ),
      sideSag,
      0.2,
      sideCableMat
    )
  );

  // Neon text above bridge
}

export default {
  buildSwapCity,
  buildLendingTower,
  buildMintLab,
  buildGameHouse,
  buildBridge
};
