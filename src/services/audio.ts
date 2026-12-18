// Pure WebAudio procedural sound effects & looping cartoon background track.
// Zero external audio files; unlocks safely on first user gesture.

class AudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private soundEnabled = true;
  private musicEnabled = true;
  private vibrationEnabled = true;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private unlocked = false;
  private hidden = false;

  // Cheerful major-pentatonic / C-major looping melody (Hz, 0 = rest)
  private readonly melody: readonly number[] = [
    523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 523.25,
    440.0, 0, 523.25, 659.25, 587.33, 0, 0, 0,
    523.25, 0, 659.25, 783.99, 880.0, 0, 783.99, 659.25,
    587.33, 659.25, 523.25, 0, 523.25, 0, 0, 0,
  ];

  private readonly bass: readonly number[] = [
    130.81, 0, 0, 0, 196.0, 0, 0, 0,
    110.0, 0, 0, 0, 146.83, 0, 196.0, 0,
    130.81, 0, 0, 0, 174.61, 0, 0, 0,
    196.0, 0, 0, 0, 130.81, 0, 0, 0,
  ];

  public configure(opts: {sound: boolean; music: boolean; vibration: boolean}): void {
    this.soundEnabled = opts.sound;
    this.musicEnabled = opts.music;
    this.vibrationEnabled = opts.vibration;

    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.soundEnabled ? 0.45 : 0, this.ctx.currentTime, 0.02);
    }
    if (this.musicGain && this.ctx) {
      const target = this.musicEnabled && !this.hidden ? 0.14 : 0;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }

    if (this.unlocked && this.musicEnabled && !this.hidden) {
      this.startMusicLoop();
    } else if (!this.musicEnabled) {
      this.stopMusicLoop();
    }
  }

  public unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.soundEnabled ? 0.45 : 0;
        this.sfxGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = this.musicEnabled && !this.hidden ? 0.14 : 0;
        this.musicGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      this.unlocked = true;
      if (this.musicEnabled && !this.hidden) {
        this.startMusicLoop();
      }
    } catch {
      // Audio unavailable
    }
  }

  public setHidden(isHidden: boolean): void {
    this.hidden = isHidden;
    if (!this.ctx || !this.musicGain) return;
    if (isHidden) {
      this.stopMusicLoop();
      if (this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
    } else if (this.unlocked) {
      void this.ctx.resume();
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.14 : 0, this.ctx.currentTime, 0.04);
      if (this.musicEnabled) {
        this.startMusicLoop();
      }
    }
  }

  public vibrate(pattern: number | number[]): void {
    if (!this.vibrationEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(pattern);
      }
    } catch {
      // Ignore unsupported devices
    }
  }

  private startMusicLoop(): void {
    if (this.musicTimer !== null) return;
    const stepMs = 210; // bouncy ~142 BPM eighth notes
    this.musicTimer = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || !this.musicEnabled || this.hidden) return;
      if (this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.musicStep % this.melody.length;
      const mFreq = this.melody[idx];
      const bFreq = this.bass[idx];

      if (mFreq > 0) {
        this.playMusicNote(mFreq, now, 0.16, 'triangle', 0.36);
      }
      if (bFreq > 0) {
        this.playMusicNote(bFreq, now, 0.28, 'sine', 0.45);
      }
      this.musicStep++;
    }, stepMs);
  }

  private stopMusicLoop(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicNote(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private canPlaySfx(): boolean {
    if (!this.soundEnabled || !this.ctx || !this.sfxGain || this.hidden) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    }
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  public click(): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    this.tone(540, 740, 0.065, 'triangle', 0.35);
    this.vibrate(8);
  }

  public tapVehicle(): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    // Quick crisp tick + cheerful soft engine rev
    this.tone(300, 480, 0.08, 'triangle', 0.38);
    this.tone(150, 210, 0.14, 'sawtooth', 0.08, 0.02);
    this.vibrate(12);
  }

  public blocked(): void {
    this.unlock();
    if (this.canPlaySfx()) {
      this.tone(175, 110, 0.09, 'square', 0.14, 0);
      this.tone(140, 92, 0.11, 'square', 0.12, 0.075);
    }
    this.vibrate([18, 28, 18]);
  }

  public park(): void {
    if (!this.canPlaySfx()) return;
    // Cute tire chirp + soft settle chime
    this.tone(680, 520, 0.05, 'sine', 0.16, 0);
    this.tone(440, 620, 0.09, 'triangle', 0.28, 0.03);
    this.vibrate(10);
  }

  public boardHop(stepIndex: number): void {
    if (!this.canPlaySfx()) return;
    const scale = [523.25, 587.33, 659.25, 698.46, 783.99, 880.0, 987.77, 1046.5];
    const base = scale[stepIndex % scale.length];
    this.tone(base * 0.9, base * 1.12, 0.085, 'sine', 0.26);
  }

  public honk(): void {
    if (!this.canPlaySfx()) return;
    // Friendly double cartoon bus beep-beep
    this.tone(440, 440, 0.085, 'triangle', 0.32, 0);
    this.tone(554.37, 554.37, 0.085, 'triangle', 0.22, 0);
    this.tone(440, 440, 0.11, 'triangle', 0.32, 0.12);
    this.tone(554.37, 554.37, 0.11, 'triangle', 0.22, 0.12);
    this.vibrate([15, 25, 15]);
  }

  public win(): void {
    if (!this.canPlaySfx()) return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.09, 0.18, 0.28, 0.44, 0.56];
    const durs = [0.14, 0.14, 0.16, 0.24, 0.14, 0.38];
    for (let i = 0; i < notes.length; i++) {
      this.tone(notes[i], notes[i], durs[i], 'triangle', 0.36, times[i]);
      this.tone(notes[i] * 0.5, notes[i] * 0.5, durs[i], 'sine', 0.18, times[i]);
    }
    this.vibrate([30, 40, 30, 40, 60]);
  }

  public lose(): void {
    if (!this.canPlaySfx()) return;
    this.tone(392, 349.23, 0.18, 'triangle', 0.3, 0);
    this.tone(349.23, 311.13, 0.18, 'triangle', 0.3, 0.18);
    this.tone(293.66, 220.0, 0.38, 'triangle', 0.32, 0.36);
    this.vibrate([40, 50, 70]);
  }

  public coin(): void {
    if (!this.canPlaySfx()) return;
    this.tone(987.77, 987.77, 0.06, 'sine', 0.22, 0);
    this.tone(1318.51, 1318.51, 0.14, 'sine', 0.24, 0.055);
  }

  public booster(): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    this.tone(440, 660, 0.11, 'triangle', 0.32, 0);
    this.tone(660, 880, 0.11, 'triangle', 0.32, 0.08);
    this.tone(880, 1174.66, 0.16, 'sine', 0.3, 0.16);
    this.vibrate(20);
  }

  public helicopter(): void {
    if (!this.canPlaySfx()) return;
    for (let i = 0; i < 6; i++) {
      this.tone(110, 75, 0.06, 'triangle', 0.22, i * 0.09);
    }
  }

  public unlockSlot(): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    this.tone(523.25, 659.25, 0.09, 'triangle', 0.34, 0);
    this.tone(659.25, 783.99, 0.09, 'triangle', 0.34, 0.08);
    this.tone(783.99, 1046.5, 0.2, 'triangle', 0.38, 0.16);
    this.vibrate([15, 20, 30]);
  }

  public trafficBeep(stage: 0 | 1 | 2): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    const freqs = [440, 587.33, 880];
    const durs = [0.11, 0.11, 0.26];
    this.tone(freqs[stage], freqs[stage], durs[stage], 'triangle', stage === 2 ? 0.42 : 0.3);
    if (stage === 2) {
      this.tone(1174.66, 1174.66, 0.24, 'sine', 0.22, 0.04);
      this.vibrate([18, 25, 22]);
    } else {
      this.vibrate(10);
    }
  }

  public sortWhoosh(): void {
    this.unlock();
    if (!this.canPlaySfx()) return;
    this.tone(360, 720, 0.16, 'sine', 0.28, 0);
    this.tone(540, 960, 0.18, 'triangle', 0.24, 0.07);
    this.vibrate(14);
  }

  public obstacleBump(): void {
    this.unlock();
    if (this.canPlaySfx()) {
      this.tone(135, 78, 0.085, 'triangle', 0.22, 0);
      this.tone(92, 58, 0.075, 'sine', 0.18, 0.02);
    }
    this.vibrate(14);
  }

  public tierSting(tier: 'hard' | 'superHard' | 'extreme'): void {
    if (!this.canPlaySfx()) return;
    if (tier === 'hard') {
      // Punchy rising brassy fifth in D minor
      this.tone(293.66, 293.66, 0.16, 'triangle', 0.34, 0);
      this.tone(349.23, 349.23, 0.16, 'triangle', 0.34, 0.11);
      this.tone(440.0, 440.0, 0.38, 'sawtooth', 0.14, 0.22);
      this.tone(220.0, 220.0, 0.4, 'triangle', 0.28, 0.22);
      this.vibrate([22, 30, 35]);
    } else if (tier === 'superHard') {
      // Intense double-hit chromatic surge
      this.tone(220.0, 196.0, 0.13, 'sawtooth', 0.14, 0);
      this.tone(329.63, 329.63, 0.14, 'triangle', 0.36, 0.09);
      this.tone(392.0, 392.0, 0.14, 'triangle', 0.36, 0.18);
      this.tone(466.16, 440.0, 0.44, 'sawtooth', 0.16, 0.27);
      this.tone(110.0, 110.0, 0.46, 'triangle', 0.32, 0.27);
      this.vibrate([28, 24, 28, 24, 48]);
    } else {
      // Dramatic low boss-chord sting for Extreme
      this.tone(146.83, 138.59, 0.18, 'sawtooth', 0.16, 0);
      this.tone(293.66, 277.18, 0.18, 'triangle', 0.34, 0);
      this.tone(138.59, 130.81, 0.18, 'sawtooth', 0.16, 0.15);
      this.tone(110.0, 103.83, 0.56, 'sawtooth', 0.18, 0.3);
      this.tone(164.81, 155.56, 0.56, 'triangle', 0.3, 0.3);
      this.tone(55.0, 55.0, 0.6, 'sine', 0.38, 0.3);
      this.vibrate([40, 26, 40, 26, 70]);
    }
  }
}

export const audio = new AudioEngine();
