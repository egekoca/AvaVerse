import { CONFIG } from '../config.js';

/**
 * CollisionSystem
 * Handles collision detection
 */
export class CollisionSystem {
  constructor() {
    this.physicsColliders = [];
  }

  addCollider(collider) {
    this.physicsColliders.push(collider);
  }

  addColliders(colliders) {
    this.physicsColliders.push(...colliders);
  }

  checkCollision(x, z) {
    const playerSize = 2; // Approximate character width/depth
    const mapLimit = CONFIG.city.mapLimit;
    
    // Check map boundaries first (fastest check)
    if (Math.abs(x) > mapLimit || Math.abs(z) > mapLimit) {
      return true;
    }
    
    // Check building collisions (optimized with early exit)
    const halfPlayerSize = playerSize / 2;
    for (const box of this.physicsColliders) {
      const dx = Math.abs(x - box.x);
      const dz = Math.abs(z - box.z);
      const halfWidth = (box.w + playerSize) / 2;
      const halfDepth = (box.d + playerSize) / 2;
      
      // Early exit if clearly outside collision box
      if (dx < halfWidth && dz < halfDepth) {
        return true;
      }
    }
    return false;
  }

  getColliders() {
    return this.physicsColliders;
  }
}

