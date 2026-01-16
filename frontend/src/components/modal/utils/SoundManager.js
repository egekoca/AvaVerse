/**
 * Sound Manager
 * Handles success sound effects for building interactions
 * Uses Web Audio API to generate sounds programmatically
 */
export class SoundManager {
  /**
   * Play success sound effect
   * @param {string} type - Sound type: 'success', 'coin', 'achievement', 'notification'
   * @param {number} volume - Volume (0.0 to 1.0, default: 0.3)
   */
  static playSuccessSound(type = 'success', volume = 0.3) {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      
      switch (type) {
        case 'success':
          this.playSuccessTone(audioContext, volume);
          break;
        case 'coin':
          this.playCoinSound(audioContext, volume);
          break;
        case 'achievement':
          this.playAchievementSound(audioContext, volume);
          break;
        case 'notification':
          this.playNotificationSound(audioContext, volume);
          break;
        default:
          this.playSuccessTone(audioContext, volume);
      }
    } catch (error) {
      // Silently fail if audio context is not available
      console.warn('Sound playback failed:', error);
    }
  }

  /**
   * Play a pleasant success tone (ascending notes)
   */
  static playSuccessTone(audioContext, volume = 0.3) {
    const duration = 0.3;
    const sampleRate = audioContext.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Create ascending chord (C major: C-E-G)
    const frequencies = [523.25, 659.25, 783.99]; // C5, E5, G5
    const gain = volume * 0.3; // Reduce volume for multiple tones

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      
      frequencies.forEach((freq, index) => {
        const fadeOut = Math.exp(-t * 2); // Exponential fade
        const envelope = fadeOut * (1 - t / duration);
        sample += Math.sin(2 * Math.PI * freq * t) * envelope * gain;
      });
      
      data[i] = sample;
    }

    this.playBuffer(audioContext, buffer, volume);
  }

  /**
   * Play coin sound (short, metallic ping)
   */
  static playCoinSound(audioContext, volume = 0.3) {
    const duration = 0.15;
    const sampleRate = audioContext.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // High frequency metallic ping
    const frequency = 880; // A5
    const gain = volume;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const fadeOut = Math.exp(-t * 8); // Quick fade
      const envelope = fadeOut * (1 - t / duration);
      data[i] = Math.sin(2 * Math.PI * frequency * t) * envelope * gain;
    }

    this.playBuffer(audioContext, buffer, volume);
  }

  /**
   * Play achievement sound (fanfare-like)
   */
  static playAchievementSound(audioContext, volume = 0.3) {
    const duration = 0.5;
    const sampleRate = audioContext.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Fanfare: ascending notes
    const notes = [523.25, 659.25, 783.99, 987.77]; // C5, E5, G5, B5
    const gain = volume * 0.25;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      
      notes.forEach((freq, index) => {
        const noteStart = (index * duration) / notes.length;
        const noteEnd = ((index + 1) * duration) / notes.length;
        
        if (t >= noteStart && t < noteEnd) {
          const noteT = (t - noteStart) / (noteEnd - noteStart);
          const fadeOut = Math.exp(-noteT * 3);
          const envelope = fadeOut * (1 - noteT);
          sample += Math.sin(2 * Math.PI * freq * (t - noteStart)) * envelope * gain;
        }
      });
      
      data[i] = sample;
    }

    this.playBuffer(audioContext, buffer, volume);
  }

  /**
   * Play notification sound (gentle beep)
   */
  static playNotificationSound(audioContext, volume = 0.2) {
    const duration = 0.2;
    const sampleRate = audioContext.sampleRate;
    const numSamples = Math.floor(duration * sampleRate);
    const buffer = audioContext.createBuffer(1, numSamples, sampleRate);
    const data = buffer.getChannelData(0);

    // Gentle beep
    const frequency = 440; // A4
    const gain = volume;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const fadeOut = Math.exp(-t * 5);
      const envelope = fadeOut * (1 - t / duration);
      data[i] = Math.sin(2 * Math.PI * frequency * t) * envelope * gain;
    }

    this.playBuffer(audioContext, buffer, volume);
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
   */
  static playActionSuccessSound(actionType) {
    const soundMap = {
      'game': 'coin',           // Coin flip/dice win
      'swap': 'success',        // Swap completed
      'domain': 'achievement',  // Domain purchased
      'nft': 'achievement',     // NFT minted
      'lending': 'success',     // Deposit/withdraw
      'bridge': 'success'       // Bridge completed
    };

    const soundType = soundMap[actionType] || 'success';
    this.playSuccessSound(soundType, 0.3);
  }
}
