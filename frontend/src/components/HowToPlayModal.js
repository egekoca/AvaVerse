/**
 * HowToPlayModal – Single-page guide for first-time players.
 * Desktop: movement (WASD or arrow keys), building entry (Enter or click button).
 * Mobile (≤768px): touch/drag to move, tap on building name to enter.
 * Level 1 character preview (same Titan mesh as ProfileModal / Market). Shown as near full-screen modal after first registration.
 */
export class HowToPlayModal {
  constructor() {
    this.overlay = null;
    this.previewScene = null;
    this.previewCamera = null;
    this.previewRenderer = null;
    this.previewCharacter = null;
    this.previewAnimationId = null;
    this.buildingScene = null;
    this.buildingCamera = null;
    this.buildingRenderer = null;
    this.buildingAnimationId = null;
    this.create();
  }

  create() {
    this.overlay = document.createElement('div');
    this.overlay.className = 'how-to-play-overlay';
    this.overlay.setAttribute('aria-modal', 'true');
    this.overlay.setAttribute('role', 'dialog');
    this.overlay.setAttribute('aria-label', 'How to play');

    const themeColor = 'var(--theme-color, #00ffcc)';

    this.overlay.innerHTML = `
      <style>
        .how-to-play-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.92);
          backdrop-filter: blur(12px);
          z-index: 9999;
          display: none;
          align-items: center;
          justify-content: center;
          padding: 2rem;
          box-sizing: border-box;
        }
        .how-to-play-overlay.active { display: flex; }
        .how-to-play-modal {
          width: min(960px, 95vw);
          max-height: 95vh;
          overflow-y: auto;
          background: linear-gradient(180deg, rgba(10, 5, 21, 0.98), rgba(5, 2, 12, 0.99));
          border: 1px solid ${themeColor};
          border-left-width: 4px;
          box-shadow: 0 0 40px rgba(0, 255, 204, 0.15), inset 0 0 30px rgba(0, 0, 0, 0.5);
          color: #e8f4ff;
          font-family: 'Share Tech Mono', 'Orbitron', monospace;
          padding: 28px 32px;
          position: relative;
        }
        .how-to-play-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 24px;
          padding-bottom: 16px;
          border-bottom: 1px solid rgba(0, 255, 204, 0.25);
        }
        .how-to-play-title {
          font-size: 1.5rem;
          font-weight: 700;
          letter-spacing: 0.2em;
          color: ${themeColor};
          margin: 0;
        }
        .how-to-play-close {
          background: transparent;
          border: 1px solid rgba(255,255,255,0.3);
          color: #fff;
          width: 40px;
          height: 40px;
          border-radius: 8px;
          font-size: 1.5rem;
          cursor: pointer;
          line-height: 1;
          transition: background 0.2s, border-color 0.2s;
        }
        .how-to-play-close:hover {
          background: rgba(255,255,255,0.1);
          border-color: ${themeColor};
        }
        .how-to-play-grid {
          display: grid;
          grid-template-columns: 220px 1fr;
          gap: 28px;
          align-items: start;
        }
        @media (max-width: 700px) {
          .how-to-play-grid { grid-template-columns: 1fr; }
        }
        .how-to-play-character-box {
          width: 100%;
          max-width: 220px;
          min-height: 320px;
          background: rgba(0, 0, 0, 0.6);
          border: 1px solid rgba(0, 255, 204, 0.35);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 16px;
          box-sizing: border-box;
        }
        .how-to-play-character-box .level-badge {
          font-size: 0.75rem;
          letter-spacing: 0.15em;
          color: rgba(0, 255, 204, 0.9);
          margin-bottom: 8px;
        }
        .how-to-play-character-box .character-label {
          font-size: 1rem;
          color: #fff;
          letter-spacing: 0.1em;
        }
        .how-to-play-character-preview {
          width: 100%;
          height: 280px;
          margin-top: 12px;
          background: #0a0515;
          border: 1px solid rgba(0, 255, 204, 0.25);
          border-radius: 6px;
          overflow: hidden;
          position: relative;
        }
        .how-to-play-building-preview-wrap {
          width: 100%;
          max-width: 200px;
          height: 240px;
          margin: 12px 0;
          background: #0a0515;
          border: 2px solid rgba(255, 170, 0, 0.5);
          border-radius: 8px;
          overflow: hidden;
          position: relative;
        }
        .how-to-play-section {
          margin-bottom: 24px;
        }
        .how-to-play-section h3 {
          font-size: 0.95rem;
          color: ${themeColor};
          letter-spacing: 0.15em;
          margin: 0 0 12px 0;
          text-transform: uppercase;
        }
        .how-to-play-section p {
          font-size: 0.9rem;
          line-height: 1.6;
          color: rgba(255,255,255,0.85);
          margin: 0 0 12px 0;
        }
        .how-to-play-keys-row {
          display: flex;
          align-items: center;
          gap: 16px;
          flex-wrap: wrap;
          margin: 12px 0;
        }
        .how-to-play-keypad {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          grid-template-rows: auto auto auto;
          gap: 4px;
          width: fit-content;
        }
        .how-to-play-keypad .kp-up    { grid-column: 2; }
        .how-to-play-keypad .kp-left  { grid-column: 1; grid-row: 2; }
        .how-to-play-keypad .kp-down  { grid-column: 2; grid-row: 2; }
        .how-to-play-keypad .kp-right { grid-column: 3; grid-row: 2; }
        .how-to-play-keypad .kp-key {
          width: 44px;
          height: 44px;
          background: rgba(0, 255, 204, 0.12);
          border: 1px solid rgba(0, 255, 204, 0.5);
          border-radius: 6px;
          font-family: inherit;
          font-size: 1rem;
          color: ${themeColor};
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
        }
        .how-to-play-movement-row {
          display: flex;
          align-items: center;
          gap: 20px;
          flex-wrap: wrap;
          margin: 14px 0;
        }
        .how-to-play-movement-row .kp-or {
          color: rgba(255,255,255,0.5);
          font-size: 0.9rem;
        }
        #how-to-play-character-canvas,
        #how-to-play-building-canvas {
          width: 100%;
          height: 100%;
          display: block;
          border-radius: 6px;
        }
        .how-to-play-action-button-mock {
          display: inline-block;
          padding: 12px 24px;
          background: rgba(0, 0, 0, 0.6);
          border: 1px solid ${themeColor};
          color: ${themeColor};
          font-family: inherit;
          font-size: 14px;
          text-transform: uppercase;
          letter-spacing: 2px;
          margin: 12px 0;
          clip-path: polygon(10% 0, 100% 0, 100% 70%, 90% 100%, 0 100%, 0 30%);
          box-shadow: 0 0 15px rgba(0, 0, 0, 0.5);
        }
        .how-to-play-footer {
          margin-top: 28px;
          padding-top: 20px;
          border-top: 1px solid rgba(0, 255, 204, 0.2);
          text-align: center;
        }
        .how-to-play-start-btn {
          padding: 14px 40px;
          background: ${themeColor};
          color: #000;
          border: none;
          font-family: inherit;
          font-size: 1rem;
          font-weight: 700;
          letter-spacing: 0.15em;
          cursor: pointer;
          border-radius: 8px;
          transition: filter 0.2s, transform 0.15s;
        }
        .how-to-play-start-btn:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
        }
        .how-to-play-desktop-only { display: block; }
        .how-to-play-mobile-only { display: none; }
        @media (max-width: 768px) {
          .how-to-play-desktop-only { display: none; }
          .how-to-play-mobile-only { display: block; }
        }
        .how-to-play-touch-hint {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 12px 16px;
          margin: 12px 0;
          background: rgba(0, 255, 204, 0.08);
          border: 1px solid rgba(0, 255, 204, 0.35);
          border-radius: 8px;
          font-size: 0.9rem;
          color: rgba(255,255,255,0.9);
        }
        .how-to-play-tap-name-mock {
          display: inline-block;
          padding: 10px 20px;
          margin: 12px 0;
          background: rgba(0, 0, 0, 0.5);
          border: 1px solid ${themeColor};
          color: ${themeColor};
          font-family: inherit;
          font-size: 13px;
          text-transform: uppercase;
          letter-spacing: 1px;
          border-radius: 6px;
        }
      </style>
      <div class="how-to-play-modal">
        <div class="how-to-play-header">
          <h1 class="how-to-play-title">How to play</h1>
          <button type="button" class="how-to-play-close" aria-label="Close">&times;</button>
        </div>
        <div class="how-to-play-grid">
          <div class="how-to-play-character-box">
            <span class="level-badge">Level 1</span>
            <span class="character-label">Your Titan</span>
            <div class="how-to-play-character-preview">
              <canvas id="how-to-play-character-canvas"></canvas>
            </div>
          </div>
          <div>
            <div class="how-to-play-section">
              <h3>Movement</h3>
              <div class="how-to-play-desktop-only">
                <p>Move your character with the keyboard (WASD or arrow keys).</p>
                <div class="how-to-play-movement-row">
                  <div class="how-to-play-keypad">
                    <span class="kp-key kp-up">W</span>
                    <span class="kp-key kp-left">A</span>
                    <span class="kp-key kp-down">S</span>
                    <span class="kp-key kp-right">D</span>
                  </div>
                  <span class="kp-or">or</span>
                  <div class="how-to-play-keypad">
                    <span class="kp-key kp-up">↑</span>
                    <span class="kp-key kp-left">←</span>
                    <span class="kp-key kp-down">↓</span>
                    <span class="kp-key kp-right">→</span>
                  </div>
                </div>
              </div>
              <div class="how-to-play-mobile-only">
                <p>Move your character by touching and dragging on the screen. Your finger controls the movement direction.</p>
                <div class="how-to-play-touch-hint">👆 Drag on the screen to move</div>
              </div>
            </div>
            <div class="how-to-play-section">
              <h3>Entering buildings</h3>
              <div class="how-to-play-desktop-only">
                <p>Walk up to a building. When you are close enough, a button will appear above it.</p>
              </div>
              <div class="how-to-play-mobile-only">
                <p>Walk up to a building. When you are close enough, the building name will appear above it.</p>
              </div>
              <div class="how-to-play-building-preview-wrap">
                <canvas id="how-to-play-building-canvas"></canvas>
              </div>
              <div class="how-to-play-desktop-only">
                <p>Press <strong>Enter</strong> or <strong>click the button</strong> to go inside (Swap, Game House, Domain Service, and more).</p>
                <div class="how-to-play-action-button-mock">ENTER</div>
              </div>
              <div class="how-to-play-mobile-only">
                <p><strong>Tap on the building name</strong> to go inside (Swap, Game House, Domain Service, and more).</p>
                <div class="how-to-play-tap-name-mock">Tap name to enter</div>
              </div>
            </div>
            <div class="how-to-play-footer">
              <button type="button" class="how-to-play-start-btn">Got it — Start</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const closeBtn = this.overlay.querySelector('.how-to-play-close');
    const startBtn = this.overlay.querySelector('.how-to-play-start-btn');
    const onClose = () => this.hide();

    if (closeBtn) closeBtn.addEventListener('click', onClose);
    if (startBtn) startBtn.addEventListener('click', onClose);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) onClose();
    });

    document.body.appendChild(this.overlay);
  }

  show() {
    if (!this.overlay) return;
    this.overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
    const focusTarget = this.overlay.querySelector('.how-to-play-start-btn') || this.overlay.querySelector('.how-to-play-close');
    if (focusTarget) focusTarget.focus();
    setTimeout(() => {
      this.initCharacterPreview();
      this.initBuildingPreview();
    }, 250);
  }

  hide() {
    if (!this.overlay) return;
    this.destroyCharacterPreview();
    this.destroyBuildingPreview();
    this.overlay.classList.remove('active');
    document.body.style.overflow = '';
  }

  /**
   * Initialize Three.js character preview using the same Titan mesh as ProfileModal / Market (costume viewer).
   */
  async initCharacterPreview() {
    const container = this.overlay?.querySelector('.how-to-play-character-preview');
    const canvas = this.overlay?.querySelector('#how-to-play-character-canvas');
    if (!container || !canvas) return;
    const width = container.clientWidth || 200;
    const height = container.clientHeight || 280;
    if (width < 30 || height < 30) return;
    try {
      const threeModule = await import('three');
      const THREE = threeModule.default ?? threeModule;
      const { createProfileStyleTitan } = await import('../utils/characterPreviewMesh.js');

      canvas.width = width;
      canvas.height = height;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0515);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      camera.position.set(0, 1.5, 5);
      camera.lookAt(0, 1, 0);

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const ambientLight = new THREE.AmbientLight(0x6644aa, 0.5);
      scene.add(ambientLight);
      const frontLight = new THREE.DirectionalLight(0x00ffcc, 1);
      frontLight.position.set(2, 3, 4);
      scene.add(frontLight);
      const backLight = new THREE.DirectionalLight(0xff00ff, 0.5);
      backLight.position.set(-2, 2, -3);
      scene.add(backLight);

      const gridHelper = new THREE.GridHelper(6, 12, 0x440066, 0x220033);
      gridHelper.position.y = -0.5;
      scene.add(gridHelper);

      const character = createProfileStyleTitan(THREE);
      scene.add(character);

      this.previewScene = scene;
      this.previewCamera = camera;
      this.previewRenderer = renderer;
      this.previewCharacter = character;

      const animate = () => {
        this.previewAnimationId = requestAnimationFrame(animate);
        if (character) character.rotation.y += 0.008;
        if (this.previewRenderer && this.previewScene && this.previewCamera) {
          this.previewRenderer.render(this.previewScene, this.previewCamera);
        }
      };
      animate();
    } catch (err) {
      console.warn('How to Play character preview failed:', err?.message ?? err);
    }
  }

  destroyCharacterPreview() {
    if (this.previewAnimationId != null) {
      cancelAnimationFrame(this.previewAnimationId);
      this.previewAnimationId = null;
    }
    if (this.previewRenderer) {
      this.previewRenderer.dispose();
      this.previewRenderer = null;
    }
    this.previewScene = null;
    this.previewCamera = null;
    this.previewCharacter = null;
  }

  /**
   * Initialize 3D building preview (Game House style) in the Entering buildings section.
   */
  async initBuildingPreview() {
    const container = this.overlay?.querySelector('.how-to-play-building-preview-wrap');
    const canvas = this.overlay?.querySelector('#how-to-play-building-canvas');
    if (!container || !canvas) return;
    const width = container.clientWidth || 200;
    const height = container.clientHeight || 240;
    if (width < 30 || height < 30) return;
    try {
      const threeModule = await import('three');
      const THREE = threeModule.default ?? threeModule;
      canvas.width = width;
      canvas.height = height;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x0a0515);

      const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
      camera.position.set(0, 8, 22);
      camera.lookAt(0, 10, 0);

      const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

      const ambient = new THREE.AmbientLight(0x332200, 0.6);
      scene.add(ambient);
      const front = new THREE.DirectionalLight(0xffcc00, 1);
      front.position.set(5, 15, 20);
      scene.add(front);
      const back = new THREE.DirectionalLight(0xffaa00, 0.4);
      back.position.set(-5, 10, -10);
      scene.add(back);

      const building = new THREE.Group();
      const bodyMat = new THREE.MeshLambertMaterial({ color: 0x0a0a0a });
      const goldMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(4, 4, 1.2, 8),
        bodyMat
      );
      base.position.y = 0.6;
      building.add(base);
      const baseRing = new THREE.Mesh(
        new THREE.TorusGeometry(4.5, 0.3, 8, 16),
        goldMat
      );
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.y = 0.6;
      building.add(baseRing);
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(3.5, 3.5, 14, 8),
        bodyMat
      );
      tower.position.y = 8;
      building.add(tower);
      const ring1 = new THREE.Mesh(
        new THREE.TorusGeometry(3.8, 0.25, 8, 16),
        goldMat
      );
      ring1.rotation.x = Math.PI / 2;
      ring1.position.y = 4;
      building.add(ring1);
      const ring2 = new THREE.Mesh(
        new THREE.TorusGeometry(3.8, 0.25, 8, 16),
        goldMat
      );
      ring2.rotation.x = Math.PI / 2;
      ring2.position.y = 12;
      building.add(ring2);
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(2, 2.5, 4, 8),
        bodyMat
      );
      top.position.y = 17;
      building.add(top);
      const topRing = new THREE.Mesh(
        new THREE.TorusGeometry(2.3, 0.2, 8, 16),
        goldMat
      );
      topRing.rotation.x = Math.PI / 2;
      topRing.position.y = 15;
      building.add(topRing);
      scene.add(building);

      this.buildingScene = scene;
      this.buildingCamera = camera;
      this.buildingRenderer = renderer;

      const animate = () => {
        this.buildingAnimationId = requestAnimationFrame(animate);
        if (building) building.rotation.y += 0.006;
        if (this.buildingRenderer && this.buildingScene && this.buildingCamera) {
          this.buildingRenderer.render(this.buildingScene, this.buildingCamera);
        }
      };
      animate();
    } catch (err) {
      console.warn('How to Play building preview failed:', err?.message ?? err);
    }
  }

  destroyBuildingPreview() {
    if (this.buildingAnimationId != null) {
      cancelAnimationFrame(this.buildingAnimationId);
      this.buildingAnimationId = null;
    }
    if (this.buildingRenderer) {
      this.buildingRenderer.dispose();
      this.buildingRenderer = null;
    }
    this.buildingScene = null;
    this.buildingCamera = null;
  }

  destroy() {
    if (this.overlay && this.overlay.parentNode) {
      this.overlay.parentNode.removeChild(this.overlay);
    }
    this.overlay = null;
  }
}
