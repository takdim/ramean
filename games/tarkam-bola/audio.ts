import { getSettings } from '../../apps/web/src/lib/settings';

export class TarkamBolaAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureCtx(): AudioContext | null {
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
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.14,
    delay = 0,
  ): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoise(duration: number, gainPeak = 0.14, highpassHz = 280): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = highpassHz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playKick(): void {
    this.playTone(170, 62, 0.11, 'sine', 0.2);
    this.playNoise(0.06, 0.1, 700);
  }

  playSuperKick(): void {
    this.playTone(220, 52, 0.28, 'sawtooth', 0.22);
    this.playTone(540, 1280, 0.24, 'triangle', 0.15, 0.02);
    this.playNoise(0.24, 0.18, 450);
  }

  playHeader(): void {
    this.playTone(240, 480, 0.12, 'triangle', 0.16);
    this.playTone(160, 88, 0.09, 'sine', 0.15);
  }

  playTackle(): void {
    this.playNoise(0.14, 0.15, 360);
    this.playTone(200, 75, 0.15, 'square', 0.12);
  }

  playJump(): void {
    this.playTone(280, 580, 0.12, 'triangle', 0.11);
  }

  playBounce(): void {
    this.playTone(210, 760, 0.18, 'sine', 0.14);
    this.playTone(360, 920, 0.14, 'triangle', 0.09, 0.03);
  }

  playWhistle(): void {
    this.playTone(2450, 2680, 0.12, 'sine', 0.11);
    this.playTone(2650, 2400, 0.18, 'sine', 0.11, 0.11);
  }

  playGoal(): void {
    // Stadium airhorn + joyful fanfare chord
    this.playTone(392, 396, 0.34, 'sawtooth', 0.14);
    this.playTone(523.25, 528, 0.34, 'triangle', 0.15, 0.05);
    this.playTone(659.25, 666, 0.36, 'triangle', 0.15, 0.12);
    this.playTone(783.99, 1046.5, 0.42, 'sine', 0.16, 0.2);
    this.playNoise(0.45, 0.12, 900);
  }

  playSave(): void {
    this.playTone(440, 880, 0.13, 'triangle', 0.15);
    this.playTone(880, 1175, 0.14, 'sine', 0.13, 0.06);
  }

  playPickup(): void {
    this.playTone(523.25, 783.99, 0.1, 'sine', 0.13);
    this.playTone(783.99, 1174.66, 0.12, 'triangle', 0.13, 0.06);
  }

  playBombBoom(): void {
    this.playTone(145, 36, 0.46, 'sawtooth', 0.24);
    this.playNoise(0.42, 0.24, 120);
    this.playTone(980, 380, 0.09, 'square', 0.08, 0.09);
  }

  playRoundWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.playTone(n, n * 1.01, 0.18, 'triangle', 0.14, i * 0.08));
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
