import { getSettings } from '../../apps/web/src/lib/settings';

export class Lomba17AudioEngine {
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
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playJump(): void {
    this.playTone(280, 620, 0.13, 'triangle', 0.13);
  }

  playDive(): void {
    this.playTone(540, 260, 0.16, 'sawtooth', 0.08);
    this.playTone(420, 740, 0.12, 'triangle', 0.09, 0.03);
  }

  playShove(): void {
    this.playTone(220, 95, 0.15, 'square', 0.14);
    this.playTone(380, 180, 0.1, 'triangle', 0.11, 0.02);
  }

  playSprint(): void {
    this.playTone(360, 680, 0.12, 'sine', 0.09);
  }

  playBonk(): void {
    this.playTone(170, 72, 0.22, 'sawtooth', 0.16);
    this.playTone(440, 190, 0.14, 'triangle', 0.1, 0.02);
  }

  playTrampoline(): void {
    this.playTone(180, 820, 0.24, 'sine', 0.16);
    this.playTone(320, 980, 0.18, 'triangle', 0.1, 0.05);
  }

  playGlassBreak(): void {
    this.playTone(1450, 620, 0.11, 'square', 0.09);
    this.playTone(1880, 910, 0.12, 'triangle', 0.08, 0.03);
    this.playTone(1120, 420, 0.13, 'sawtooth', 0.07, 0.06);
  }

  playDoorBreak(): void {
    this.playTone(210, 88, 0.16, 'square', 0.15);
    this.playTone(480, 760, 0.12, 'triangle', 0.1, 0.04);
  }

  playDoorBump(): void {
    this.playTone(125, 65, 0.18, 'square', 0.14);
  }

  playSplash(): void {
    this.playTone(420, 120, 0.25, 'sine', 0.13);
    this.playTone(280, 90, 0.22, 'triangle', 0.1, 0.05);
  }

  playCheckpoint(): void {
    this.playTone(523.25, 523.25, 0.1, 'triangle', 0.12, 0);
    this.playTone(659.25, 659.25, 0.1, 'triangle', 0.12, 0.08);
    this.playTone(783.99, 783.99, 0.18, 'triangle', 0.14, 0.16);
  }

  playStar(): void {
    this.playTone(880, 1320, 0.14, 'sine', 0.11);
  }

  playJamu(): void {
    this.playTone(440, 880, 0.12, 'triangle', 0.11, 0);
    this.playTone(660, 1180, 0.16, 'triangle', 0.12, 0.08);
  }

  playFinish(isCrown: boolean): void {
    const notes = isCrown
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
      : [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n * 1.01, 0.16, 'triangle', 0.14, idx * 0.085);
    });
  }

  playRoundComplete(): void {
    [392, 523.25, 659.25, 783.99].forEach((n, idx) => {
      this.playTone(n, n, 0.15, 'triangle', 0.12, idx * 0.09);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
