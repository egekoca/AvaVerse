import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Renderer Manager
 * Three.js renderer yönetimi
 * OPTIMIZED: Performans ayarları eklendi
 */
export class RendererManager {
  constructor(container = document.body) {
    this.container = container;
    this.renderer = this.createRenderer();
    this.container.appendChild(this.renderer.domElement);
  }

  createRenderer() {
    const renderer = new THREE.WebGLRenderer({
      antialias: CONFIG.performance.antialias,
      powerPreference: 'high-performance',
      stencil: false, // OPTIMIZE: Kullanılmıyorsa kapat
      depth: true
    });
    
    renderer.setSize(window.innerWidth, window.innerHeight);
    
    // OPTIMIZE: Pixel ratio sınırlandırıldı
    renderer.setPixelRatio(CONFIG.performance.pixelRatio);
    
    // OPTIMIZE: Gölge ayarları (reduced size for performance)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.BasicShadowMap; // PCFSoftShadowMap -> BasicShadowMap
    // Shadow map size is set per light, not globally
    // Individual lights will use CONFIG.performance.shadowMapSize
    
    // OPTIMIZE: Render ayarları
    renderer.sortObjects = true;
    renderer.info.autoReset = false; // Manuel reset için
    
    // Note: Frustum culling is enabled by default in Three.js
    // Individual objects can set frustumCulled = false if needed
    
    return renderer;
  }

  render(scene, camera) {
    // Safety check: ensure renderer, scene, and camera are valid
    if (!this.renderer) {
      return; // Skip render if renderer is not initialized
    }
    if (!scene || !camera) {
      return; // Skip render silently if scene or camera is missing (they might not be ready yet)
    }
    // Additional check: ensure scene and camera are valid Three.js objects
    // Check for Three.js object types more safely
    if (typeof scene !== 'object' || typeof camera !== 'object') {
      return; // Skip render if not objects
    }
    // Check if they have required Three.js properties
    if (!scene.type || !camera.type) {
      return; // Skip render if missing type property (not valid Three.js objects)
    }
    try {
      this.renderer.render(scene, camera);
    } catch (error) {
      // Only log error once to prevent spam, then skip subsequent renders
      if (!this._renderErrorLogged) {
        // Log error details directly to bypass logger sanitization
        const originalError = window.console.error || console.error;
        originalError.call(console, 'Renderer error details:', {
          message: error?.message || 'Unknown error',
          name: error?.name || 'Error',
          stack: error?.stack || 'No stack trace',
          scene: scene ? (scene.type || 'unknown type') : 'undefined',
          camera: camera ? (camera.type || 'unknown type') : 'undefined',
          renderer: this.renderer ? 'exists' : 'undefined',
          sceneIsScene: scene?.isScene,
          cameraIsCamera: camera?.isCamera
        });
        this._renderErrorLogged = true;
      }
      return;
    }
  }

  onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  getDomElement() {
    return this.renderer.domElement;
  }

  // OPTIMIZE: Performans istatistikleri
  getStats() {
    const info = this.renderer.info;
    return {
      triangles: info.render.triangles,
      calls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures
    };
  }

  resetStats() {
    this.renderer.info.reset();
  }

  dispose() {
    this.renderer.dispose();
    this.container.removeChild(this.renderer.domElement);
  }
}

export default RendererManager;
