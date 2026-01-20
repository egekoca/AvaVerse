/**
 * LevelUpPopup Component
 * Shows level up notification with special messages for appearance changes:
 * - Level 3: Neon Orange appearance unlocked
 * - Level 7: Neon Pink appearance unlocked
 * - Level 10: Neon Red appearance unlocked
 */
export class LevelUpPopup {
  constructor() {
    this.element = null;
    this.create();
  }

  create() {
    this.element = document.createElement('div');
    this.element.id = 'levelup-popup';
    this.element.className = 'levelup-popup';
    document.body.appendChild(this.element);
  }

  show(newLevel, previousLevel) {
    // Determine special level messages and color class
    const isLevel3 = newLevel === 3;
    const isLevel7 = newLevel === 7;
    const isLevel10 = newLevel === 10;
    
    let colorClass = 'levelup-blue'; // Default
    if (newLevel >= 10) {
      colorClass = 'levelup-red'; // Level 10+: Red
    } else if (newLevel >= 7) {
      colorClass = 'levelup-pink'; // Level 7-9: Pink (0xff0088 - Lending building color)
    } else if (newLevel >= 3) {
      colorClass = 'levelup-orange'; // Level 3-6: Orange
    }

    // Special message for color change levels
    let specialMessage = '';
    if (isLevel3) {
      specialMessage = '✨ Neon Orange appearance unlocked! Your character now glows with orange neon lights.';
    } else if (isLevel7) {
      specialMessage = '✨ Neon Pink appearance unlocked! Your character now glows with pink neon lights (matching the Lending building).';
    } else if (isLevel10) {
      specialMessage = '✨ Neon Red appearance unlocked! Your character now glows with powerful red neon lights.';
    }

    // Ensure visible before binding events
    this.element.style.display = 'flex';
    this.element.style.pointerEvents = 'all';

    this.element.innerHTML = `
      <div class="levelup-content ${colorClass}">
        <div class="levelup-title">LEVEL UP!</div>
        <div class="levelup-level">Level ${newLevel}</div>
        ${specialMessage ? `
          <div class="levelup-special">
            <div class="levelup-special-text">${specialMessage}</div>
          </div>
        ` : ''}
        <button class="levelup-close">OK</button>
      </div>
    `;

    // Bind close button
    const closeBtn = this.element.querySelector('.levelup-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.hide();
      });
    }

    // Show with animation
    setTimeout(() => {
      this.element.classList.add('show');
    }, 10);

    // Auto-hide after 1.5 seconds
    setTimeout(() => {
      this.hide();
    }, 1500);
  }

  hide() {
    this.element.classList.remove('show');
    this.element.style.pointerEvents = 'none';
    // Fully hide after transition
    setTimeout(() => {
      this.element.style.display = 'none';
      this.element.innerHTML = '';
    }, 300);
  }
}

export default LevelUpPopup;

