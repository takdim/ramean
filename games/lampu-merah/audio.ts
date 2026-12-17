import type { LightPhase } from './simulation';

export class LampuMerahAudioEngine {
  private ctx: AudioContext | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      this.ctx = new Ctor();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + durationSec);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playLightChange(phase: LightPhase): void {
    if (phase === 'green') {
      this.playTone(440, 660, 0.14, 'triangle', 0.12);
      this.playTone(660, 880, 0.16, 'triangle', 0.11, 0.09);
    } else if (phase === 'yellow') {
      // Tense creaking double-tick warning!
      this.playTone(540, 480, 0.1, 'square', 0.09, 0);
      this.playTone(540, 420, 0.12, 'square', 0.09, 0.18);
    } else if (phase === 'fakeout') {
      // Playful laugh arpeggio
      this.playTone(587, 740, 0.09, 'triangle', 0.1, 0);
      this.playTone(659, 880, 0.12, 'triangle', 0.1, 0.1);
    } else {
      // Dramatic RED LIGHT lock!
      this.playTone(220, 110, 0.28, 'sawtooth', 0.16, 0);
      this.playTone(880, 440, 0.18, 'square', 0.11, 0.02);
    }
  }

  playSprint(): void {
    this.playTone(320, 740, 0.14, 'sine', 0.1);
  }

  playFreeze(saved: boolean): void {
    this.playTone(saved ? 760 : 520, saved ? 1120 : 480, 0.1, 'triangle', 0.1);
  }

  playShove(hit: boolean): void {
    this.playTone(hit ? 280 : 210, 120, 0.12, 'square', hit ? 0.12 : 0.06);
  }

  playZap(): void {
    this.playTone(1180, 160, 0.28, 'sawtooth', 0.18, 0);
    this.playTone(260, 85, 0.3, 'square', 0.14, 0.05);
  }

  playCheckpoint(): void {
    this.playTone(523.25, 659.25, 0.12, 'triangle', 0.11, 0);
    this.playTone(659.25, 783.99, 0.16, 'triangle', 0.11, 0.09);
  }

  playCoin(golden: boolean): void {
    this.playTone(golden ? 880 : 660, golden ? 1320 : 990, 0.12, 'sine', 0.09);
  }

  playFinish(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, idx) => {
      this.playTone(n, n, 0.22, 'triangle', 0.13, idx * 0.08);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
