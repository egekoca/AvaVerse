import * as THREE from 'three';

/**
 * Building Entity
 * Etkileşimli binalar - HER ZAMAN GÖRÜNÜR (frustumCulled = false)
 */
export class Building {
  constructor(options = {}) {
    this.x = options.x || 0;
    this.z = options.z || 0;
    this.color = options.color || 0x00ccff;
    this.title = options.title || 'BİNA';
    this.subtitle = options.subtitle || '';
    this.type = options.type || 'DEFAULT';
    this.contentGenerator = options.contentGenerator || (() => '');
    this.builderFn = options.builderFn;
    
    // Önemli binalar: SWAP, BRIDGE, MINT, GAME, DOMAIN
    const importantBuildings = ['SWAP', 'BRIDGE', 'MINT', 'GAME', 'DOMAIN'];
    this.isImportant = importantBuildings.includes(this.type);
    
    this.mesh = new THREE.Group();
    this.mesh.position.set(this.x, 0, this.z);
    
    this.animItem = null;
    this.animType = null;
    
    if (this.builderFn) {
      this.builderFn(this.mesh);
      this.animItem = this.mesh.userData.animItem;
      this.animType = this.mesh.userData.animType;
    }
    
    this.addBaseElements();
    
    // ANA BİNALAR HER ZAMAN GÖRÜNÜR - frustum culling kapalı
    this.disableFrustumCulling();
    
    // ÖNEMLİ BİNALAR: Her zaman görünür, hiçbir zaman dispose edilmez
    if (this.isImportant) {
      this.makePermanent();
    }
  }
  
  /**
   * Önemli binaları kalıcı yap - hiçbir zaman dispose edilmez, her zaman render edilir
   */
  makePermanent() {
    // Mesh her zaman görünür
    this.mesh.visible = true;
    this.mesh.matrixAutoUpdate = true;
    
    // Tüm child'lar için de aynı ayarlar
    this.mesh.traverse((child) => {
      if (child.isMesh || child.isLine || child.isPoints) {
        child.visible = true;
        child.frustumCulled = false;
        child.matrixAutoUpdate = true;
        // Render order sabit - önemli binalar her zaman render edilir
        if (!child.renderOrder) {
          child.renderOrder = 0;
        }
      }
    });
    
    // Group için de render order
    this.mesh.renderOrder = 0;
  }

  disableFrustumCulling() {
    // Tüm child mesh'ler için frustumCulled = false
    this.mesh.traverse((child) => {
      if (child.isMesh || child.isLine || child.isPoints) {
        child.frustumCulled = false;
        // Önemli binalar için ekstra güvenlik
        if (this.isImportant) {
          child.visible = true;
          child.matrixAutoUpdate = true;
        }
      }
    });
    this.mesh.frustumCulled = false;
    if (this.isImportant) {
      this.mesh.visible = true;
      this.mesh.matrixAutoUpdate = true;
    }
  }

  addBaseElements() {
    // For DOMAIN type: square outline instead of ring
    if (this.type === 'DOMAIN') {
      // Square outline at base - wider and thicker
      const squareSize = 30; // Wider than building (25) for better visibility
      const lineThickness = 0.4; // Thick lines
      const lineHeight = 0.2; // Height of the line
      const squareMaterial = new THREE.MeshBasicMaterial({
        color: this.color,
        transparent: true,
        opacity: 0.7
      });
      
      // Create 4 thick lines for square outline
      // Top edge
      const topEdge = new THREE.Mesh(
        new THREE.BoxGeometry(squareSize, lineHeight, lineThickness),
        squareMaterial
      );
      topEdge.position.set(0, 0.5, squareSize / 2);
      topEdge.frustumCulled = false;
      this.mesh.add(topEdge);
      
      // Bottom edge
      const bottomEdge = new THREE.Mesh(
        new THREE.BoxGeometry(squareSize, lineHeight, lineThickness),
        squareMaterial
      );
      bottomEdge.position.set(0, 0.5, -squareSize / 2);
      bottomEdge.frustumCulled = false;
      this.mesh.add(bottomEdge);
      
      // Left edge
      const leftEdge = new THREE.Mesh(
        new THREE.BoxGeometry(lineThickness, lineHeight, squareSize),
        squareMaterial
      );
      leftEdge.position.set(-squareSize / 2, 0.5, 0);
      leftEdge.frustumCulled = false;
      this.mesh.add(leftEdge);
      
      // Right edge
      const rightEdge = new THREE.Mesh(
        new THREE.BoxGeometry(lineThickness, lineHeight, squareSize),
        squareMaterial
      );
      rightEdge.position.set(squareSize / 2, 0.5, 0);
      rightEdge.frustumCulled = false;
      this.mesh.add(rightEdge);
    } else {
      // Zemin halkası (for other buildings)
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(18, 20, 32),
        new THREE.MeshBasicMaterial({
          color: this.color,
          transparent: true,
          opacity: 0.5,
          side: THREE.DoubleSide
        })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.5;
      ring.frustumCulled = false;
      this.mesh.add(ring);
    }

    // Point light
    const light = new THREE.PointLight(this.color, 1.5, 50);
    light.position.y = 20;
    this.mesh.add(light);

    // Tabela - Skip for DOMAIN type (uses createNeonText in builder instead)
    if (this.type !== 'DOMAIN') {
      this.createSign();
    }
  }

  createSign() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#' + this.color.toString(16).padStart(6, '0');
    ctx.font = 'bold 40px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(this.type, 128, 48);
    
    const tex = new THREE.CanvasTexture(canvas);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 4),
      new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        side: THREE.DoubleSide
      })
    );
    
    // Position sign above building - DOMAIN building is 45 units tall, others vary
    // For DOMAIN: height is 45, so position at 45/2 + some offset = ~25 + offset
    // For consistency with other buildings, use a fixed height above ground
    if (this.type === 'DOMAIN') {
      sign.position.y = 50; // Above the 45-unit tall building
    } else {
      sign.position.y = 10; // Default for other buildings
    }
    sign.position.z = 15;
    sign.frustumCulled = false;
    this.mesh.add(sign);
  }

  update() {
    // ÖNEMLİ BİNALAR: Minimal update - sadece gerekli animasyonlar
    if (this.isImportant) {
      // Rotate top logo/item if present
      if (this.animItem) {
        if (this.animType === 'float') {
          this.animItem.position.y = 25 + Math.sin(Date.now() * 0.003) * 2;
        } else {
          this.animItem.rotation.y += 0.02;
        }
      }
      // Billboard scrolling (domain)
      if (this.mesh.userData.billboardTexture && this.mesh.userData.billboardCanvas) {
        const canvas = this.mesh.userData.billboardCanvas;
        const ctx = canvas.getContext('2d', { alpha: true });
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        ctx.shadowColor = '#aa00ff';
        ctx.shadowBlur = 25;
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 100px Arial';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        
        const text = 'SOMNIA DOMAIN SERVICE';
        const textMetrics = ctx.measureText(text);
        const actualTextWidth = textMetrics.width;
        const spacing = actualTextWidth + 300;
        const scrollSpeed = 0.5;
        const time = Date.now();
        const scrollOffset = (time * scrollSpeed) % spacing;
        
        const startX = -scrollOffset;
        const endX = canvas.width + spacing;
        
        for (let x = startX; x < endX; x += spacing) {
          ctx.fillText(text, x, canvas.height / 2);
        }
        
        this.mesh.userData.billboardTexture.needsUpdate = true;
      }
      // Önemli binalar için diğer animasyonlar atlanır (performans için)
      return;
    }
    
    // Normal binalar için tüm animasyonlar
    if (this.animItem) {
      if (this.animType === 'float') {
        this.animItem.position.y = 25 + Math.sin(Date.now() * 0.003) * 2;
      } else if (this.animType === 'rotate') {
        this.animItem.rotation.y += 0.03;
      } else {
        this.animItem.rotation.y += 0.02;
      }
    }
    
    // Animate billboard scrolling text (for domain building)
    if (this.mesh.userData.billboardTexture && this.mesh.userData.billboardCanvas) {
      const canvas = this.mesh.userData.billboardCanvas;
      const ctx = canvas.getContext('2d', { alpha: true });
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      ctx.shadowColor = '#aa00ff';
      ctx.shadowBlur = 25;
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 100px Arial';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      
      const text = 'SOMNIA DOMAIN SERVICE';
      const textMetrics = ctx.measureText(text);
      const actualTextWidth = textMetrics.width;
      const spacing = actualTextWidth + 300;
      const scrollSpeed = 0.5;
      const time = Date.now();
      const scrollOffset = (time * scrollSpeed) % spacing;
      
      const startX = -scrollOffset;
      const endX = canvas.width + spacing;
      
      for (let x = startX; x < endX; x += spacing) {
        ctx.fillText(text, x, canvas.height / 2);
      }
      
      this.mesh.userData.billboardTexture.needsUpdate = true;
    }
  }

  getDistanceTo(position) {
    return position.distanceTo(new THREE.Vector3(this.x, 0, this.z));
  }

  getMesh() {
    return this.mesh;
  }
}

/**
 * Arka plan binası - frustum culling AÇIK (performans için)
 */
export class BackgroundBuilding {
  constructor(x, z, width, depth, height) {
    const mat = new THREE.MeshLambertMaterial({ color: 0x111118 });
    
    this.mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      mat
    );
    this.mesh.position.set(x, height / 2, z);
    this.mesh.scale.set(width, height, depth);
    // Arka plan binaları için frustumCulled = true (varsayılan)
  }

  getMesh() {
    return this.mesh;
  }
}

export default Building;
