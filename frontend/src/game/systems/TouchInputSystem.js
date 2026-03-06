import nipplejs from 'nipplejs';
import { CONFIG } from '../config.js';

/**
 * Touch Input System
 * Mobil cihazlarda dokunmatik ekran ile karakter hareketi sağlar.
 * nipplejs kütüphanesi ile dynamic joystick oluşturur — parmak ekrana
 * dokunduğunda joystick belirir, sürükleyerek yön verilir, parmak
 * kaldırılınca karakter durur.
 */
export class TouchInputSystem {
  constructor() {
    this.isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    this.enabled = true;
    this.joystickManager = null;

    // Current touch movement vector (raw direction, not yet speed-applied)
    this.touchDx = 0;
    this.touchDz = 0;
    this.isMoving = false;

    if (this.isTouchDevice) {
      this._createTouchZone();
      this._initJoystick();
    }
  }

  /**
   * Create the invisible touch zone overlay that captures touch events.
   * It sits above the Three.js canvas but below UI elements like
   * action-button, modals, header etc.
   */
  _createTouchZone() {
    // Avoid duplicate
    if (document.getElementById('touch-zone')) return;

    const zone = document.createElement('div');
    zone.id = 'touch-zone';
    document.body.appendChild(zone);
  }

  /**
   * Initialize nipplejs joystick in dynamic mode.
   * Dynamic = appears wherever user touches, disappears on release.
   */
  _initJoystick() {
    const zone = document.getElementById('touch-zone');
    if (!zone) return;

    this.joystickManager = nipplejs.create({
      zone: zone,
      mode: 'dynamic',
      catchDistance: 80,
      color: 'rgba(170, 0, 255, 0.35)', // Purple theme color, semi-transparent
      size: 120,
      restOpacity: 0.5,
      fadeTime: 200,
      multitouch: false,
      lockX: false,
      lockY: false,
      dynamicPage: true
    });

    this.joystickManager.on('move', (_evt, data) => {
      if (!this.enabled) {
        this.touchDx = 0;
        this.touchDz = 0;
        this.isMoving = false;
        return;
      }

      if (data && data.angle && data.force !== undefined) {
        // data.angle.radian: 0 = right, PI/2 = up, PI = left, 3PI/2 = down
        // Convert to our dx/dz coordinate system:
        //   dx = right(+) / left(-)
        //   dz = down(+)  / up(-)
        const angle = data.angle.radian;
        // Clamp force to 0-1 range (nipplejs can sometimes exceed 1)
        const force = Math.min(data.force, 1);

        // Screen-space direction from joystick angle
        const screenDx = Math.cos(angle) * force;
        const screenDz = -Math.sin(angle) * force; // Invert Y: screen up = -Z

        // Apply isometric rotation (-45°) — same as keyboard input in InputSystem
        const isoAngleRad = -Math.PI / 4;
        const c = Math.cos(isoAngleRad);
        const s = Math.sin(isoAngleRad);
        this.touchDx = screenDx * c - screenDz * s;
        this.touchDz = screenDx * s + screenDz * c;
        this.isMoving = force > 0.1; // Small dead-zone
      }
    });

    this.joystickManager.on('end', () => {
      this.touchDx = 0;
      this.touchDz = 0;
      this.isMoving = false;
    });
  }

  /**
   * Returns movement vector in same format as InputSystem.getMovement()
   * so PlayerManager can consume it transparently.
   */
  getMovement(player = null) {
    if (!this.enabled || !this.isMoving) {
      return { dx: 0, dz: 0, isMoving: false };
    }

    let baseSpeed = CONFIG.player.speed;
    if (player && typeof player.getLegendaryMovementMultiplier === 'function') {
      baseSpeed *= player.getLegendaryMovementMultiplier();
    }

    // Normalize then apply speed (direction was already iso-rotated in move handler)
    let dx = this.touchDx;
    let dz = this.touchDz;
    const len = Math.hypot(dx, dz);
    if (len > 0) {
      dx /= len;
      dz /= len;
    }

    // Scale by force magnitude (len ≈ joystick force, already 0-1) for analog feel
    const forceFactor = Math.min(len, 1);

    return {
      dx: dx * baseSpeed * forceFactor,
      dz: dz * baseSpeed * forceFactor,
      isMoving: true
    };
  }

  enable() {
    this.enabled = true;
  }

  disable() {
    this.enabled = false;
    this.touchDx = 0;
    this.touchDz = 0;
    this.isMoving = false;
  }

  /**
   * Check if this device supports touch
   */
  get active() {
    return this.isTouchDevice;
  }

  dispose() {
    if (this.joystickManager) {
      this.joystickManager.destroy();
      this.joystickManager = null;
    }
    const zone = document.getElementById('touch-zone');
    if (zone) zone.remove();
  }
}

export default TouchInputSystem;
