import { getSettings } from '../../apps/web/src/lib/settings';

export class TetrisAudioEngine {
  private ctx: AudioContext | null = null;
  private lastMoveAt = 0;

  private getCtx(): AudioContext | null {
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

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainPeak = 0.12,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove(): void {
    const now = performance.now();
    if (now - this.lastMoveAt < 35) return;
    this.lastMoveAt = now;
    this.tone(420, 480, 0.038, 'triangle', 0.055);
  }

  playRotate(): void {
    this.tone(520, 760, 0.055, 'sine', 0.08);
  }

  playHold(): void {
    this.tone(360, 580, 0.07, 'triangle', 0.085);
    this.tone(580, 740, 0.06, 'sine', 0.065, 0.04);
  }

  playHardDrop(): void {
    this.tone(175, 58, 0.11, 'sawtooth', 0.14);
    this.tone(320, 120, 0.07, 'triangle', 0.1, 0.01);
  }

  playLock(): void {
    this.tone(210, 110, 0.06, 'triangle', 0.07);
  }

  playLineClear(lines: number, combo: number, isTSpin: boolean, isB2B: boolean): void {
    const comboMult = Math.pow(1.06, Math.min(combo, 10));
    if (lines >= 4) {
      this.playTetris(comboMult);
      return;
    }

    const base = (isTSpin ? 587.33 : 440) * comboMult;
    this.tone(base, base * 1.25, 0.11, 'triangle', 0.14, 0);
    if (lines >= 2 || isTSpin) {
      this.tone(base * 1.25, base * 1.5, 0.13, 'sine', 0.14, 0.065);
    }
    if (lines >= 3 || isB2B) {
      this.tone(base * 1.5, base * 2.0, 0.18, 'triangle', 0.15, 0.13);
    }
  }

  playTetris(pitchMult = 1): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n * pitchMult, n * pitchMult * 1.03, 0.14, 'square', 0.11, idx * 0.065);
      this.tone(n * pitchMult * 0.5, n * pitchMult * 0.5, 0.16, 'triangle', 0.12, idx * 0.065);
    });
  }

  playAllClear(): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.18, 'triangle', 0.14, idx * 0.055);
    });
  }

  playCancel(): void {
    this.tone(680, 1080, 0.09, 'sine', 0.11, 0);
    this.tone(920, 1380, 0.1, 'triangle', 0.09, 0.05);
  }

  playGarbageWarning(): void {
    this.tone(240, 180, 0.12, 'sawtooth', 0.1, 0);
    this.tone(310, 220, 0.12, 'square', 0.09, 0.09);
  }

  playGarbageRise(): void {
    this.tone(130, 62, 0.16, 'sawtooth', 0.14, 0);
    this.tone(95, 50, 0.18, 'square', 0.1, 0.04);
  }

  playKo(): void {
    // Dramatic arcade explosion + rising KO chime
    this.tone(180, 44, 0.34, 'sawtooth', 0.18, 0);
    this.tone(120, 40, 0.38, 'square', 0.14, 0.04);
    this.tone(587.33, 880, 0.15, 'triangle', 0.14, 0.12);
    this.tone(880, 1318.5, 0.24, 'triangle', 0.16, 0.22);
  }

  playTargetSwitch(): void {
    this.tone(620, 880, 0.05, 'sine', 0.07);
  }
}
