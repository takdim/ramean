import { getSettings } from '../../apps/web/src/lib/settings';

export class KejarKalengAudioEngine {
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
    gainPeak = 0.13,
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

  private playNoise(duration: number, gainPeak = 0.13, highpassHz = 400): void {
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

  playJump(): void {
    this.playTone(320, 680, 0.11, 'triangle', 0.11);
  }

  playDive(): void {
    this.playTone(580, 260, 0.14, 'sawtooth', 0.09);
  }

  playSlide(): void {
    this.playNoise(0.18, 0.11, 1400);
    this.playTone(260, 150, 0.14, 'triangle', 0.08);
  }

  playCanCollect(golden: boolean): void {
    // Crisp soda-can tab pop + sparkle chime
    this.playNoise(0.06, 0.09, 2600);
    if (golden) {
      this.playTone(784, 1175, 0.09, 'sine', 0.12, 0);
      this.playTone(1175, 1568, 0.14, 'triangle', 0.13, 0.06);
    } else {
      this.playTone(660, 990, 0.1, 'triangle', 0.1, 0);
    }
  }

  playFizzBoost(): void {
    // Fizzy soda spray + brassy turbo fanfare
    this.playNoise(0.28, 0.15, 1800);
    this.playTone(392, 587, 0.1, 'sawtooth', 0.11, 0);
    this.playTone(587, 880, 0.16, 'sawtooth', 0.12, 0.07);
  }

  playCrateSmash(): void {
    this.playNoise(0.16, 0.16, 320);
    this.playTone(210, 85, 0.14, 'square', 0.12);
  }

  playBounce(): void {
    this.playTone(240, 880, 0.22, 'triangle', 0.15);
    this.playTone(480, 1180, 0.16, 'sine', 0.09, 0.04);
  }

  playBoostPad(): void {
    this.playTone(440, 880, 0.14, 'sawtooth', 0.09);
  }

  playTackle(): void {
    this.playTone(185, 95, 0.12, 'square', 0.14);
    this.playNoise(0.08, 0.12, 520);
  }

  playStumble(): void {
    this.playTone(220, 110, 0.16, 'sawtooth', 0.13);
  }

  playFlatten(): void {
    // Heavy metallic thud + comic pancake squeak
    this.playTone(130, 48, 0.34, 'sawtooth', 0.18, 0);
    this.playNoise(0.28, 0.17, 160);
    this.playTone(620, 210, 0.22, 'triangle', 0.1, 0.08);
  }

  playCheckpoint(): void {
    this.playTone(523.25, 659.25, 0.1, 'triangle', 0.12, 0);
    this.playTone(659.25, 1046.5, 0.16, 'triangle', 0.13, 0.08);
  }

  playPlayerFinish(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.14, 'triangle', 0.13, idx * 0.07);
    });
  }

  playRaceOver(): void {
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.02, 0.18, 'triangle', 0.14, idx * 0.08);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
