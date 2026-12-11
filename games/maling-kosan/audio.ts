import { getSettings } from '../../apps/web/src/lib/settings';

export class MalingAudioEngine {
  private ctx: AudioContext | null = null;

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
    gainPeak = 0.14,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPickup(isJackpot: boolean): void {
    if (isJackpot) {
      this.tone(523.25, 659.25, 0.11, 'triangle', 0.16, 0);
      this.tone(659.25, 880, 0.12, 'triangle', 0.16, 0.09);
      this.tone(880, 1174.66, 0.2, 'sine', 0.18, 0.18);
    } else {
      this.tone(420, 740, 0.11, 'triangle', 0.14, 0);
      this.tone(660, 880, 0.08, 'sine', 0.1, 0.06);
    }
  }

  playBank(combo: boolean): void {
    // Cash register cha-ching
    this.tone(784, 1046.5, 0.1, 'triangle', 0.17, 0);
    this.tone(1046.5, 1318.5, 0.12, 'sine', 0.16, 0.08);
    if (combo) {
      this.tone(1318.5, 1760, 0.22, 'triangle', 0.18, 0.16);
    }
  }

  playRoll(): void {
    this.tone(240, 520, 0.12, 'sine', 0.11, 0);
    this.tone(420, 160, 0.12, 'triangle', 0.08, 0.08);
  }

  playHide(entering: boolean): void {
    if (entering) {
      this.tone(360, 190, 0.12, 'triangle', 0.12, 0);
    } else {
      this.tone(210, 440, 0.12, 'triangle', 0.12, 0);
    }
  }

  playShove(): void {
    this.tone(190, 75, 0.14, 'sawtooth', 0.18, 0);
    this.tone(440, 260, 0.1, 'square', 0.1, 0.03);
  }

  playCanThrow(): void {
    this.tone(310, 620, 0.13, 'sine', 0.11, 0);
  }

  playCanClank(): void {
    // Metallic klontang!
    this.tone(1280, 920, 0.09, 'square', 0.13, 0);
    this.tone(1620, 1140, 0.11, 'triangle', 0.12, 0.05);
    this.tone(1040, 780, 0.09, 'square', 0.08, 0.12);
  }

  playCreak(): void {
    this.tone(280, 195, 0.14, 'sawtooth', 0.07, 0);
    this.tone(210, 250, 0.1, 'sawtooth', 0.06, 0.1);
  }

  playAlert(): void {
    // Guard whistle PRIIIT!
    this.tone(1450, 1820, 0.12, 'square', 0.14, 0);
    this.tone(1820, 1520, 0.16, 'square', 0.13, 0.11);
  }

  playBust(): void {
    this.tone(520, 220, 0.18, 'sawtooth', 0.16, 0);
    this.tone(360, 120, 0.28, 'square', 0.15, 0.14);
  }

  playBetrayal(): void {
    this.tone(440, 660, 0.09, 'square', 0.12, 0);
    this.tone(660, 880, 0.09, 'square', 0.13, 0.08);
    this.tone(880, 1175, 0.18, 'triangle', 0.16, 0.16);
  }

  playSwitch(): void {
    this.tone(620, 260, 0.16, 'sawtooth', 0.13, 0);
    this.tone(260, 140, 0.14, 'sine', 0.11, 0.12);
  }

  playSultanRush(): void {
    this.tone(587.33, 880, 0.14, 'sawtooth', 0.14, 0);
    this.tone(880, 1174.66, 0.16, 'sawtooth', 0.15, 0.14);
    this.tone(587.33, 880, 0.14, 'sawtooth', 0.14, 0.3);
  }
}
