import { getSettings } from '../../apps/web/src/lib/settings';

export class ArungAudioEngine {
  private ctx: AudioContext | null = null;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!getSettings().soundEnabled) return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    delay = 0,
    peak = 0.12,
    endFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  private playSplashNoise(
    duration: number,
    peak = 0.12,
    freqStart = 1200,
    freqEnd = 420,
    delay = 0,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const sr = ctx.sampleRate;
    const frames = Math.max(1, Math.floor(sr * duration));
    const buf = ctx.createBuffer(1, frames, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < frames; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    const t0 = ctx.currentTime + delay;
    filter.frequency.setValueAtTime(freqStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, freqEnd), t0 + duration);
    filter.Q.value = 1.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
  }

  playPaddle(brake: boolean): void {
    if (brake) {
      this.playSplashNoise(0.16, 0.11, 700, 260);
      this.playTone(210, 0.1, 'triangle', 0, 0.07, 140);
    } else {
      this.playSplashNoise(0.12, 0.09, 1300, 520);
      this.playTone(320, 0.08, 'sine', 0, 0.06, 460);
    }
  }

  playSyncBoost(): void {
    this.playSplashNoise(0.24, 0.13, 1800, 680);
    this.playTone(523.25, 0.1, 'triangle', 0, 0.13, 659.25);
    this.playTone(783.99, 0.18, 'triangle', 0.07, 0.15, 1046.5);
  }

  playHop(superHop: boolean): void {
    this.playSplashNoise(0.16, 0.1, 1000, 1800);
    this.playTone(superHop ? 380 : 290, 0.18, 'sine', 0, 0.13, superHop ? 960 : 640);
    if (superHop) {
      this.playTone(660, 0.2, 'triangle', 0.06, 0.12, 1180);
    }
  }

  playBail(): void {
    this.playSplashNoise(0.14, 0.12, 1600, 720);
    this.playTone(460, 0.09, 'sine', 0, 0.09, 680);
  }

  playWhack(): void {
    this.playTone(190, 0.14, 'square', 0, 0.14, 82);
    this.playTone(520, 0.12, 'triangle', 0.05, 0.12, 840);
  }

  playRockHit(): void {
    this.playTone(130, 0.22, 'sawtooth', 0, 0.16, 48);
    this.playSplashNoise(0.22, 0.16, 850, 220);
  }

  playLogBreak(): void {
    this.playTone(220, 0.16, 'square', 0, 0.13, 95);
    this.playSplashNoise(0.18, 0.14, 1500, 400);
    this.playTone(640, 0.12, 'triangle', 0.06, 0.12, 920);
  }

  playOverboard(): void {
    this.playSplashNoise(0.32, 0.18, 1100, 240);
    this.playTone(520, 0.24, 'sine', 0, 0.13, 180);
  }

  playRingThrow(): void {
    this.playTone(420, 0.14, 'sine', 0, 0.1, 780);
  }

  playRescue(): void {
    this.playTone(587.33, 0.1, 'triangle', 0, 0.14);
    this.playTone(783.99, 0.1, 'triangle', 0.07, 0.14);
    this.playTone(1174.66, 0.22, 'triangle', 0.14, 0.16);
  }

  playTreasure(kind: 'coin' | 'chest' | 'crown'): void {
    if (kind === 'coin') {
      this.playTone(880, 0.07, 'sine', 0, 0.12);
      this.playTone(1318.5, 0.14, 'sine', 0.05, 0.13);
    } else if (kind === 'chest') {
      this.playTone(659.25, 0.08, 'triangle', 0, 0.14);
      this.playTone(987.77, 0.09, 'triangle', 0.06, 0.14);
      this.playTone(1318.5, 0.18, 'triangle', 0.12, 0.16);
    } else {
      this.playTone(783.99, 0.08, 'triangle', 0, 0.15);
      this.playTone(1046.5, 0.08, 'triangle', 0.06, 0.15);
      this.playTone(1318.5, 0.09, 'triangle', 0.12, 0.16);
      this.playTone(1567.98, 0.24, 'triangle', 0.18, 0.17);
    }
  }

  playWaterfall(): void {
    this.playSplashNoise(0.55, 0.2, 1500, 320);
    this.playTone(440, 0.22, 'triangle', 0.04, 0.13, 880);
  }

  playCheckpoint(): void {
    this.playTone(523.25, 0.1, 'triangle', 0, 0.13);
    this.playTone(659.25, 0.1, 'triangle', 0.08, 0.13);
    this.playTone(1046.5, 0.24, 'triangle', 0.16, 0.16);
  }

  playCapsize(): void {
    this.playSplashNoise(0.45, 0.22, 950, 180);
    this.playTone(260, 0.34, 'sawtooth', 0, 0.14, 75);
  }
}
