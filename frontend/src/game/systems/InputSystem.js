import { CONFIG } from '../config.js';
import { TouchInputSystem } from './TouchInputSystem.js';

/**
 * Input System
 * Klavye + dokunmatik ekran girdileri yönetimi
 */
export class InputSystem {
  constructor() {
    this.keys = {
      w: false,
      a: false,
      s: false,
      d: false,
      up: false,
      down: false,
      left: false,
      right: false
    };
    
    this.enabled = true;
    this.actionCallback = null;
    this.setupEventListeners();

    // Mobile touch input (no-op on desktop)
    this.touchInput = new TouchInputSystem();
  }

  setupEventListeners() {
    window.addEventListener('keydown', (e) => this.handleKey(e, true));
    window.addEventListener('keyup', (e) => this.handleKey(e, false));
  }

  onAction(callback) {
    this.actionCallback = callback;
  }

  handleKey(e, state) {
    if (!this.enabled) return;
    
    const k = e.key.toLowerCase();
    
    // Action key (Enter) - Trigger only on key down
    if (k === 'enter' && state && this.actionCallback) {
      this.actionCallback();
      return;
    }

    if (['w', 'arrowup'].includes(k)) {
      this.keys.w = state;
      this.keys.up = state;
    }
    if (['a', 'arrowleft'].includes(k)) {
      this.keys.a = state;
      this.keys.left = state;
    }
    if (['s', 'arrowdown'].includes(k)) {
      this.keys.s = state;
      this.keys.down = state;
    }
    if (['d', 'arrowright'].includes(k)) {
      this.keys.d = state;
      this.keys.right = state;
    }
  }

  getMovement(player = null) {
    if (!this.enabled) return { dx: 0, dz: 0, isMoving: false };
    
    let baseSpeed = CONFIG.player.speed;
    if (player && typeof player.getLegendaryMovementMultiplier === 'function') {
      baseSpeed *= player.getLegendaryMovementMultiplier();
    }
    // Isometric camera correction:
    // Our camera view is ~45° isometric, so raw world-axis movement looks diagonally shifted.
    // Rotate input vector by +45° so movement feels visually "straight" in isometric view.
    const isoAngleRad = -Math.PI / 4; // -45°
    
    // Calculate raw direction (-1, 0, or 1 for each axis)
    const up = this.keys.w || this.keys.up;
    const down = this.keys.s || this.keys.down;
    const left = this.keys.a || this.keys.left;
    const right = this.keys.d || this.keys.right;
    
    // Cancel out opposite directions
    let dx = (right ? 1 : 0) - (left ? 1 : 0);
    let dz = (down ? 1 : 0) - (up ? 1 : 0);
    
    const isMoving = dx !== 0 || dz !== 0;
    
    // Apply isometric rotation (dx,dz) -> (dx',dz')
    if (dx !== 0 || dz !== 0) {
      const c = Math.cos(isoAngleRad);
      const s = Math.sin(isoAngleRad);
      const rx = dx * c - dz * s;
      const rz = dx * s + dz * c;
      dx = rx;
      dz = rz;
    }

    // Normalize AFTER rotation so every direction has identical speed
    if (dx !== 0 || dz !== 0) {
      const len = Math.hypot(dx, dz);
      if (len > 0) {
        dx /= len;
        dz /= len;
      }
    }

    // Keep constant speed in all directions (including diagonals).
    const speed = baseSpeed;

    // If keyboard is not moving, check touch input
    if (!isMoving && this.touchInput && this.touchInput.active) {
      const touch = this.touchInput.getMovement(player);
      if (touch.isMoving) {
        return touch;
      }
    }

    return {
      dx: dx * speed,
      dz: dz * speed,
      isMoving
    };
  }

  enable() {
    this.enabled = true;
    if (this.touchInput) this.touchInput.enable();
  }

  disable() {
    this.enabled = false;
    // Tüm tuşları sıfırla
    Object.keys(this.keys).forEach(key => {
      this.keys[key] = false;
    });
    if (this.touchInput) this.touchInput.disable();
  }

  isEnabled() {
    return this.enabled;
  }
}

export default InputSystem;
