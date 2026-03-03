/**
 * Sound Manager
 * UI click/tap sound effects for modals and actions (Web Audio API).
 */
export class SoundManager {
  /**
   * Play a single UI click/tap sound – short, crisp, satisfying.
   * @param {AudioContext} [audioContext] - Optional; created if not provided
   * @param {number} volume - 0–1 (default 0.55)
   */
  static playClickSound(audioContext, volume = 0.55) {
    const ctx = audioContext || new (window.AudioContext || window.webkitAudioContext)();
    const duration = 0.06;
    const sampleRate = ctx.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = ctx.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const freq = 1100;
    const gain = volume * 0.9;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const envelope = Math.exp(-t * 90);
      data[i] = Math.sin(2 * Math.PI * freq * t) * envelope * gain;
    }
    this.playBuffer(ctx, buffer, Math.min(1, volume * 1.1));
  }

  /**
   * Play success sound – same as click (for compatibility).
   */
  static playSuccessSound(type = 'success', volume = 0.55) {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.playClickSound(audioContext, volume);
    } catch (error) {
      console.warn('Sound playback failed:', error);
    }
  }

  /**
   * Play fail/death sound (short low descending tone, loud and noticeable)
   */
  static playFailSound(audioContext, volume = 0.6) {
    const duration = 0.4;
    const sampleRate = audioContext.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const gain = volume * 0.85;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const freq = 200 - (t / duration) * 100;
      const fadeOut = Math.exp(-t * 3);
      const envelope = fadeOut * (1 - t / duration);
      data[i] = Math.sin(2 * Math.PI * freq * t) * envelope * gain;
    }
    this.playBuffer(audioContext, buffer, Math.min(1, volume));
  }

  /**
   * Play audio buffer
   */
  static playBuffer(audioContext, buffer, volume) {
    const source = audioContext.createBufferSource();
    const gainNode = audioContext.createGain();
    
    source.buffer = buffer;
    gainNode.gain.value = volume;
    
    source.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    source.start(0);
    
    // Clean up after playback
    source.onended = () => {
      source.disconnect();
      gainNode.disconnect();
    };
  }

  /**
   * Play success sound for specific action type
   * @param {string} actionType - Action type: 'game', 'swap', 'domain', 'nft', 'lending', 'bridge'
   * @param {number} [volumeOverride] - Optional volume 0–1 (e.g. 0.55 for louder game sounds)
   */
  static playActionSuccessSound(actionType, volumeOverride) {
    const volume = volumeOverride != null ? volumeOverride : 0.55;
    this.playClickSound(null, volume);
  }

  /**
   * Play death/fail sound (e.g. Void Run hit death tile) – loud and noticeable
   */
  static playDeathSound() {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.playFailSound(audioContext, 0.65);
    } catch (error) {
      console.warn('Sound playback failed:', error);
    }
  }

  /**
   * Coin flip spin: short metallic tick while coin is spinning (loop this every ~400ms).
   */
  static playCoinSpinSound(volume = 0.35) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const duration = 0.08;
      const sampleRate = ctx.sampleRate;
      const numSamples = Math.floor(duration * sampleRate);
      const buffer = ctx.createBuffer(1, numSamples, sampleRate);
      const data = buffer.getChannelData(0);
      const freq = 720;
      const gain = volume * 0.5;
      for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t * 60);
        data[i] = Math.sin(2 * Math.PI * freq * t) * envelope * gain;
      }
      this.playBuffer(ctx, buffer, Math.min(1, volume));
    } catch (e) {
      console.warn('Coin spin sound failed:', e);
    }
  }

  /**
   * Payout: para sesi – plays public/moneysound.mp3 (e.g. on Void Run cashout, Coinflip win).
   */
  static playPayoutCoinsSound(volume = 0.6) {
    try {
      const base = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.BASE_URL
        ? import.meta.env.BASE_URL.replace(/\/$/, '')
        : '';
      const audio = new Audio(`${base}/moneysound.mp3`);
      audio.volume = Math.max(0, Math.min(1, volume));
      const play = () => audio.play().catch((err) => {
        console.warn('Payout sound failed:', err);
        setTimeout(() => audio.play().catch(() => {}), 100);
      });
      play();
    } catch (error) {
      console.warn('Payout sound failed:', error);
    }
  }
}
