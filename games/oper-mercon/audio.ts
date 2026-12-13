import { getSettings } from '../../apps/web/src/lib/settings';

export class OperMerconAudioEngine {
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

  private playNoise(duration: number, gainPeak = 0.16, highpassHz = 200): void {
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

  playTick(urgent: boolean): void {
    if (urgent) {
      this.playTone(980, 1240, 0.065, 'square', 0.11);
    } else {
      this.playTone(580, 520, 0.055, 'triangle', 0.08);
    }
  }

  playPass(isClutch: boolean): void {
    this.playTone(320, 740, 0.11, 'triangle', 0.15);
    if (isClutch) {
      this.playTone(784, 1175, 0.16, 'sine', 0.14, 0.05);
    }
  }

  playThrow(): void {
    this.playTone(260, 680, 0.14, 'sine', 0.13);
    this.playNoise(0.09, 0.08, 1200);
  }

  playDeflect(): void {
    this.playTone(520, 1080, 0.14, 'square', 0.12);
    this.playTone(880, 1320, 0.12, 'triangle', 0.1, 0.03);
  }

  playDash(): void {
    this.playTone(360, 660, 0.1, 'sine', 0.09);
  }

  playJump(): void {
    this.playTone(290, 590, 0.12, 'triangle', 0.12);
  }

  playBounce(): void {
    this.playTone(190, 840, 0.22, 'sine', 0.15);
    this.playTone(340, 980, 0.16, 'triangle', 0.09, 0.04);
  }

  playPortal(): void {
    this.playTone(320, 960, 0.18, 'sine', 0.12);
    this.playTone(960, 480, 0.14, 'triangle', 0.09, 0.08);
  }

  playLavaBurn(): void {
    this.playNoise(0.24, 0.16, 900);
    this.playTone(240, 90, 0.24, 'sawtooth', 0.12);
  }

  playExplosion(): void {
    this.playTone(135, 36, 0.45, 'sawtooth', 0.22);
    this.playNoise(0.42, 0.22, 120);
    // Firework crackles
    this.playTone(1120, 480, 0.08, 'square', 0.07, 0.09);
    this.playTone(1480, 620, 0.08, 'square', 0.07, 0.16);
    this.playTone(920, 380, 0.09, 'triangle', 0.08, 0.23);
  }

  playRoundWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.playTone(n, n * 1.01, 0.16, 'triangle', 0.13, i * 0.08));
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
