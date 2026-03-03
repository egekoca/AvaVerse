/**
 * Notification Manager
 * Handles XP popups, messages, and notification bars
 */
export class NotificationManager {
  /**
   * Show XP notification popup (bottom-right, same as other buildings).
   * @param {string} actionName - Action name (e.g., "SWAP COMPLETED")
   * @param {number} xpAmount - XP amount to display
   * @param {string} [accentColor] - Optional hex color for border/icon (e.g. "#ffaa00" for Game House)
   */
  static showXPPopup(actionName, xpAmount, accentColor) {
    // Create notification container if it doesn't exist
    let notificationContainer = document.getElementById('xp-notification-container');
    if (!notificationContainer) {
      notificationContainer = document.createElement('div');
      notificationContainer.id = 'xp-notification-container';
      notificationContainer.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 3002;
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
      `;
      document.body.appendChild(notificationContainer);
    }

    // Create notification bar
    const notification = document.createElement('div');
    notification.className = 'xp-notification-bar';
    notification.innerHTML = `
      <div class="xp-notification-content">
        <div class="xp-notification-icon">+</div>
        <div class="xp-notification-text">
          <div class="xp-notification-action">${actionName}</div>
          <div class="xp-notification-amount">+${xpAmount} XP</div>
        </div>
      </div>
    `;

    // Add styles if not present
    if (!document.getElementById('xp-notification-style')) {
      const style = document.createElement('style');
      style.id = 'xp-notification-style';
      style.textContent = `
        .xp-notification-bar {
          background: rgba(10, 10, 20, 0.95);
          border: 2px solid var(--theme-color, #00ffcc);
          border-left: 4px solid var(--theme-color, #00ffcc);
          padding: 15px 20px;
          border-radius: 8px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5), 0 0 20px rgba(0, 255, 204, 0.3);
          min-width: 250px;
          max-width: 350px;
          pointer-events: auto;
          animation: slideInRight 0.3s ease-out forwards;
          font-family: 'Courier New', monospace;
        }
        .xp-notification-content {
          display: flex;
          align-items: center;
          gap: 15px;
        }
        .xp-notification-icon {
          font-size: 2em;
          color: var(--theme-color, #00ffcc);
          font-weight: bold;
          line-height: 1;
        }
        .xp-notification-text {
          flex: 1;
        }
        .xp-notification-action {
          color: #fff;
          font-size: 0.9em;
          text-transform: uppercase;
          letter-spacing: 1px;
          margin-bottom: 4px;
        }
        .xp-notification-amount {
          color: var(--theme-color, #00ffcc);
          font-size: 1.3em;
          font-weight: bold;
        }
        @keyframes slideInRight {
          from {
            transform: translateX(400px);
            opacity: 0;
          }
          to {
            transform: translateX(0);
            opacity: 1;
          }
        }
        @keyframes slideOutRight {
          from {
            transform: translateX(0);
            opacity: 1;
          }
          to {
            transform: translateX(400px);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }

    if (accentColor) {
      notification.style.borderColor = accentColor;
      notification.style.borderLeftColor = accentColor;
      notification.style.boxShadow = `0 4px 20px rgba(0, 0, 0, 0.5), 0 0 20px ${accentColor}40`;
      const icon = notification.querySelector('.xp-notification-icon');
      const amount = notification.querySelector('.xp-notification-amount');
      if (icon) icon.style.color = accentColor;
      if (amount) amount.style.color = accentColor;
    }

    notificationContainer.appendChild(notification);

    // Auto-remove after 4 seconds
    setTimeout(() => {
      notification.style.animation = 'slideOutRight 0.3s ease-out forwards';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }, 4000);
  }

  /**
   * Show notification bar (for domain warnings, etc.)
   * @param {string} message - Message to display
   * @param {string} type - Type: 'info', 'warning', 'success', 'error'
   * @param {number} duration - Duration in milliseconds
   */
  static showNotificationBar(message, type = 'info', duration = 5000) {
    // Create notification container if it doesn't exist
    let notificationContainer = document.getElementById('xp-notification-container');
    if (!notificationContainer) {
      notificationContainer = document.createElement('div');
      notificationContainer.id = 'xp-notification-container';
      notificationContainer.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        z-index: 3002;
        display: flex;
        flex-direction: column;
        gap: 10px;
        pointer-events: none;
      `;
      document.body.appendChild(notificationContainer);
    }

    // Create notification bar
    const notification = document.createElement('div');
    notification.className = 'notification-bar';
    notification.setAttribute('data-type', type);
    
    const iconMap = {
      'info': 'ℹ',
      'warning': '⚠',
      'success': '✓',
      'error': '✕'
    };
    
    const colorMap = {
      'info': '#00aaff',
      'warning': '#ffaa00',
      'success': '#00ffaa',
      'error': '#ff0055'
    };

    notification.innerHTML = `
      <div class="notification-content">
        <div class="notification-icon" style="color: ${colorMap[type] || colorMap.info};">${iconMap[type] || iconMap.info}</div>
        <div class="notification-text">${message}</div>
      </div>
    `;

    // Add styles if not present
    if (!document.getElementById('notification-bar-style')) {
      const style = document.createElement('style');
      style.id = 'notification-bar-style';
      style.textContent = `
        .notification-bar {
          background: rgba(10, 10, 20, 0.95);
          border: 2px solid;
          border-left: 4px solid;
          padding: 15px 20px;
          border-radius: 8px;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
          min-width: 250px;
          max-width: 400px;
          pointer-events: auto;
          animation: slideInRight 0.3s ease-out forwards;
          font-family: 'Courier New', monospace;
        }
        .notification-bar[data-type="info"] {
          border-color: #00aaff;
        }
        .notification-bar[data-type="warning"] {
          border-color: #ffaa00;
        }
        .notification-bar[data-type="success"] {
          border-color: #00ffaa;
        }
        .notification-bar[data-type="error"] {
          border-color: #ff0055;
        }
        .notification-content {
          display: flex;
          align-items: center;
          gap: 15px;
        }
        .notification-icon {
          font-size: 1.5em;
          font-weight: bold;
          line-height: 1;
        }
        .notification-text {
          flex: 1;
          color: #fff;
          font-size: 0.95em;
          line-height: 1.4;
        }
      `;
      document.head.appendChild(style);
    }

    notificationContainer.appendChild(notification);

    // Auto-remove after duration
    setTimeout(() => {
      notification.style.animation = 'slideOutRight 0.3s ease-out forwards';
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }, duration);
  }

  /**
   * Show message in modal footer
   * @param {string} text - Message text
   * @param {string} type - Message type: 'info', 'success', 'error', 'warning'
   * @param {number} xpAmount - Optional XP amount to display
   */
  static showMessage(text, type = 'info', xpAmount = 0) {
    const footer = document.querySelector('.modal-footer');
    if (!footer) return;

    const typeColors = {
      'info': '#00aaff',
      'success': '#00ffaa',
      'error': '#ff0055',
      'warning': '#ffaa00'
    };

    const color = typeColors[type] || typeColors.info;
    const xpText = xpAmount > 0 ? ` +${xpAmount} XP` : '';
    
    footer.innerHTML = `
      <span style="color: ${color};">/// ${text.toUpperCase()}${xpText}</span>
      <span>V.2.1.0</span>
    `;

    // Reset after 5 seconds
    setTimeout(() => {
      if (footer) {
        footer.innerHTML = `
          <span>/// SYSTEM READY</span>
          <span>V.2.1.0</span>
        `;
      }
    }, 5000);
  }

  /**
   * Show transaction link
   * @param {string} txHash - Transaction hash
   */
  static showTxLink(txHash) {
    const explorerUrl = `https://explorer.somnia.network/tx/${txHash}`;
    const footer = document.querySelector('.modal-footer');
    if (!footer) return;

    footer.innerHTML = `
      <span>/// <a href="${explorerUrl}" target="_blank" style="color: var(--theme-color, #00ffcc); text-decoration: none;">VIEW TRANSACTION ↗</a></span>
      <span>V.2.1.0</span>
    `;

    // Reset after 10 seconds
    setTimeout(() => {
      if (footer) {
        footer.innerHTML = `
          <span>/// SYSTEM READY</span>
          <span>V.2.1.0</span>
        `;
      }
    }, 10000);
  }
}
