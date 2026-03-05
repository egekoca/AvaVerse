/**
 * WinSharePopup
 * Shows a futuristic win share card in an overlay with customization toggles,
 * Download, Copy image, and Share to Twitter actions. Uses html2canvas to capture the card as PNG.
 */
import { getWinShareCardHtml, getCardElement } from './WinShareCard.js';
import html2canvas from 'html2canvas';

export class WinSharePopup {
  constructor() {
    this.element = null;
    this.cardContainer = null;
    this.currentData = null;
    this.create();
  }

  create() {
    this.element = document.createElement('div');
    this.element.id = 'win-share-popup';
    this.element.className = 'win-share-popup';
    document.body.appendChild(this.element);
  }

  /**
   * Get current visibility options from the popup DOM (checkboxes).
   */
  getVisibilityOptions() {
    const wrap = this.element?.querySelector('.win-share-popup-content');
    if (!wrap) return {};
    return {
      showPnl: wrap.querySelector('#win-share-opt-pnl')?.checked ?? true,
      showInvested: wrap.querySelector('#win-share-opt-invested')?.checked ?? true,
      showResult: wrap.querySelector('#win-share-opt-result')?.checked ?? true,
      showTotalWon: wrap.querySelector('#win-share-opt-totalwon')?.checked ?? true,
      showUsername: wrap.querySelector('#win-share-opt-username')?.checked ?? true,
      showTagline: wrap.querySelector('#win-share-opt-tagline')?.checked ?? true
    };
  }

  /**
   * Re-render the card with current data and visibility options.
   */
  refreshCard() {
    if (!this.cardContainer || !this.currentData) return;
    const opts = this.getVisibilityOptions();
    const cardHtml = getWinShareCardHtml({ ...this.currentData, ...opts });
    this.cardContainer.innerHTML = cardHtml;
  }

  /**
   * Show the share popup with win data.
   * @param {Object} data - Same shape as getWinShareCardHtml + totalWonSomi
   */
  show(data) {
    this.currentData = { ...data };
    const opts = {
      showTotalWon: true,
      showPnl: true,
      showInvested: true,
      showResult: true,
      showUsername: true,
      showTagline: true
    };
    const cardHtml = getWinShareCardHtml({ ...this.currentData, ...opts });

    this.element.innerHTML = `
      <div class="win-share-popup-content">
        <div class="win-share-popup-customize">
          <span class="win-share-popup-customize-label">Show on card:</span>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-totalwon" checked> Amount won</label>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-pnl" checked> PNL</label>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-invested" checked> Invested</label>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-result" checked> Result</label>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-username" checked> Username</label>
          <label class="win-share-popup-check"><input type="checkbox" id="win-share-opt-tagline" checked> Tagline</label>
        </div>
        <div class="win-share-popup-card-wrap" id="win-share-card-wrap">${cardHtml}</div>
        <div class="win-share-popup-actions">
          <button type="button" class="win-share-popup-btn win-share-popup-btn-download" id="win-share-download">Download image</button>
          <button type="button" class="win-share-popup-btn win-share-popup-btn-copy" id="win-share-copy">Copy image</button>
          <button type="button" class="win-share-popup-btn win-share-popup-btn-twitter" id="win-share-twitter">Share on X</button>
          <button type="button" class="win-share-popup-btn win-share-popup-btn-close" id="win-share-close">Close</button>
        </div>
        <p class="win-share-popup-hint">Copy the image above, then open Twitter and paste (Ctrl+V / Cmd+V) into your tweet to attach it.</p>
      </div>
    `;

    this.cardContainer = this.element.querySelector('#win-share-card-wrap');
    this.element.style.display = 'flex';
    this.element.classList.add('show');

    this.element.querySelectorAll('.win-share-popup-check input').forEach(cb => {
      cb.addEventListener('change', () => this.refreshCard());
    });

    const getCard = () => getCardElement(this.cardContainer);
    const onDownload = () => { const el = getCard(); if (el) this.captureAndDownload(el); };
    const onCopy = () => { const el = getCard(); if (el) this.captureAndCopy(el); };
    const onTwitter = () => this.openTwitterShare(this.currentData);
    const onClose = () => this.hide();

    this.element.querySelector('#win-share-download')?.addEventListener('click', onDownload);
    this.element.querySelector('#win-share-copy')?.addEventListener('click', onCopy);
    this.element.querySelector('#win-share-twitter')?.addEventListener('click', onTwitter);
    this.element.querySelector('#win-share-close')?.addEventListener('click', onClose);

    this.element.addEventListener('click', (e) => {
      if (e.target === this.element) onClose();
    });
  }

  /**
   * Capture card to canvas and return the canvas (for reuse by download/copy).
   * @param {HTMLElement} cardEl
   * @returns {Promise<HTMLCanvasElement|null>}
   */
  async captureToCanvas(cardEl) {
    try {
      return await html2canvas(cardEl, {
        scale: 2,
        useCORS: true,
        backgroundColor: '#06060c',
        logging: false
      });
    } catch (err) {
      console.error('WinShare capture failed:', err);
      return null;
    }
  }

  /**
   * Capture card and trigger download.
   * @param {HTMLElement} cardEl
   */
  async captureAndDownload(cardEl) {
    const btn = this.element.querySelector('#win-share-download');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Generating...';
    }
    const canvas = await this.captureToCanvas(cardEl);
    if (canvas) {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `somiverse-win-${Date.now()}.png`;
      link.href = dataUrl;
      link.click();
    } else if (btn) btn.textContent = 'Download failed';
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Download image';
    }
  }

  /**
   * Capture card and copy PNG to clipboard so user can paste into Twitter.
   * @param {HTMLElement} cardEl
   */
  async captureAndCopy(cardEl) {
    const btn = this.element.querySelector('#win-share-copy');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Copying...';
    }
    const canvas = await this.captureToCanvas(cardEl);
    const done = () => {
      if (btn) btn.disabled = false;
    };
    if (!canvas) {
      if (btn) btn.textContent = 'Copy failed';
      done();
      return;
    }
    if (!navigator.clipboard?.write) {
      if (btn) btn.textContent = 'Copy not supported';
      done();
      return;
    }
    try {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        if (btn) btn.textContent = 'Copied!';
        setTimeout(() => { if (btn) btn.textContent = 'Copy image'; }, 1500);
      }
    } catch (e) {
      if (btn) btn.textContent = 'Copy failed';
      setTimeout(() => { if (btn) btn.textContent = 'Copy image'; }, 1500);
    }
    done();
  }

  /**
   * Open Twitter intent with pre-filled text. User pastes the copied image (Ctrl+V / Cmd+V) into the tweet.
   */
  /**
   * Build an engaging, social-media style share text: hook + result + CTA. Tags @somi_verse.
   */
  buildShareText(data) {
    const gameName = data?.gameName || 'Game';
    const positionText = (data?.positionText || '').trim();
    const totalStr = data?.totalWonSomi != null
      ? `${Number(data.totalWonSomi).toFixed(2)} SOMI`
      : (data?.profitSomi != null ? `+${Number(data.profitSomi).toFixed(2)} SOMI` : '');
    const hasAmount = totalStr.length > 0;
    const hasPosition = positionText.length > 0;

    // Hook: attention-grabbing opener
    let hook;
    if (hasPosition && hasAmount) {
      hook = `Just cashed ${totalStr} on ${gameName} — ${positionText} `;
    } else if (hasAmount) {
      hook = `Just cashed ${totalStr} on ${gameName} 🎯`;
    } else if (hasPosition) {
      hook = `${positionText} on ${gameName} 🔥`;
    } else {
      hook = `Another W on ${gameName} ✅`;
    }

    const cta = 'Who\'s next? Play at Somiverse 👇';
    return `${hook}\n\n${cta}\nsomiverse.xyz @somi_verse`;
  }

  openTwitterShare(data) {
    const text = this.buildShareText(data);
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  hide() {
    this.element.classList.remove('show');
    this.element.style.display = 'none';
    this.element.innerHTML = '';
    this.cardContainer = null;
    this.currentData = null;
  }
}

let instance = null;

export function getWinSharePopup() {
  if (!instance) instance = new WinSharePopup();
  return instance;
}

export default WinSharePopup;
