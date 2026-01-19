import * as THREE from 'three';
import { CONFIG } from '../config.js';

/**
 * Camera Manager
 * Orthographic kamera yönetimi
 */
export class CameraManager {
  constructor() {
    this.d = CONFIG.camera.distance;
    this.camera = this.createCamera();
  }

  createCamera() {
    const aspect = window.innerWidth / window.innerHeight;
    const camera = new THREE.OrthographicCamera(
      -this.d * aspect,
      this.d * aspect,
      this.d,
      -this.d,
      1,
      1000
    );
    
    const { x, y, z } = CONFIG.camera.positionOffset;
    camera.position.set(x, y, z);
    camera.lookAt(0, 0, 0);
    
    return camera;
  }

  followTarget(targetPosition, smoothing = 0.15) {
    const { x, z } = CONFIG.camera.positionOffset;
    
    // Optimized: Calculate once and reuse
    const targetX = targetPosition.x + x;
    const targetZ = targetPosition.z + z;
    
    // Use faster smoothing for better performance
    this.camera.position.x += (targetX - this.camera.position.x) * smoothing;
    this.camera.position.z += (targetZ - this.camera.position.z) * smoothing;
    
    // Only update lookAt if position changed significantly (optimization)
    const dx = Math.abs(this.camera.position.x - targetX);
    const dz = Math.abs(this.camera.position.z - targetZ);
    if (dx > 0.01 || dz > 0.01) {
      this.camera.lookAt(targetPosition.x, 0, targetPosition.z);
    }
  }

  onResize() {
    const aspect = window.innerWidth / window.innerHeight;
    this.camera.left = -this.d * aspect;
    this.camera.right = this.d * aspect;
    this.camera.top = this.d;
    this.camera.bottom = -this.d;
    this.camera.updateProjectionMatrix();
  }

  getCamera() {
    return this.camera;
  }
}

export default CameraManager;


