import { getSettings } from '../../apps/web/src/lib/settings';
import type { CoinKind, PowerupKind } from './simulation';

export class RecehAudioEngine {
  private ctx: AudioContext | null = null;

  private getCtx(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!getSettings().soundEnabled) return null;
    } catch {
      return null;
    }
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
    osc.frequency.setValueAtTime(Math.max(40, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, gainPeak = 0.14, cutoffHz = 900, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.frequency.exponentialRampToValueAtTime(140, now + duration);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  /** Denting koin naik nada saat kombo (perak/emas/berlian/mahkota + kilau Fever) */
  playCoin(kind: CoinKind, combo: number, isFever: boolean): void {
    const semitoneShift = Math.min(12, Math.max(0, combo - 1));
    const comboMult = Math.pow(2, semitoneShift / 12);
    const feverMult = isFever ? 1.12 : 1.0;

    if (kind === 'crown') {
      const f = 660 * comboMult * feverMult;
      this.tone(f, f * 1.25, 0.1, 'triangle', 0.16, 0);
      this.tone(f * 1.25, f * 1.5, 0.12, 'sine', 0.16, 0.07);
      this.tone(f * 1.5, f * 2.0, 0.22, 'triangle', 0.18, 0.14);
    } else if (kind === 'diamond') {
      const f = 780 * comboMult * feverMult;
      this.tone(f, f * 1.5, 0.11, 'sine', 0.16, 0);
      this.tone(f * 1.5, f * 2.0, 0.16, 'triangle', 0.15, 0.06);
    } else if (kind === 'gold') {
      const f = 620 * comboMult * feverMult;
      this.tone(f, f * 1.33, 0.09, 'triangle', 0.14, 0);
      this.tone(f * 1.33, f * 1.66, 0.12, 'sine', 0.13, 0.055);
    } else {
      const f = 540 * comboMult * feverMult;
      this.tone(f, f * 1.35, 0.09, 'sine', 0.12, 0);
    }
  }

  /** Dash whoosh */
  playDash(): void {
    this.tone(260, 640, 0.12, 'sine', 0.11, 0);
    this.noiseBurst(0.14, 0.09, 1800, 0);
  }

  /** Rampok koin lawan: sabetan + gemerincing koin */
  playSteal(): void {
    this.tone(180, 75, 0.12, 'sawtooth', 0.17, 0);
    this.tone(880, 1240, 0.08, 'triangle', 0.14, 0.04);
    this.tone(1120, 1560, 0.12, 'sine', 0.14, 0.1);
  }

  /** Lompat 3D */
  playJump(): void {
    this.tone(240, 560, 0.13, 'sine', 0.12, 0);
  }

  /** Trampolin boing! */
  playTrampoline(): void {
    this.tone(170, 720, 0.2, 'sine', 0.17, 0);
    this.tone(320, 960, 0.18, 'triangle', 0.12, 0.04);
  }

  /** Peti kayu retak / kena senggol biasa */
  playCrateHit(): void {
    this.tone(210, 120, 0.09, 'square', 0.11, 0);
    this.noiseBurst(0.08, 0.1, 1200, 0);
  }

  /** Peti harta pecah + hujan koin */
  playCrateSmash(giant: boolean): void {
    this.noiseBurst(giant ? 0.24 : 0.18, giant ? 0.18 : 0.14, 1500, 0);
    this.tone(160, 70, 0.15, 'sawtooth', 0.16, 0);
    this.tone(740, 1046, 0.1, 'triangle', 0.14, 0.05);
    this.tone(988, 1480, 0.14, 'sine', 0.14, 0.11);
    if (giant) {
      this.tone(1318, 1975, 0.2, 'triangle', 0.15, 0.17);
    }
  }

  /** Bom meledak */
  playBombExplode(): void {
    this.tone(135, 38, 0.34, 'sawtooth', 0.22, 0);
    this.noiseBurst(0.36, 0.22, 620, 0);
  }

  /** Meriam bajak laut menembak */
  playCannonFire(): void {
    this.tone(120, 48, 0.22, 'sawtooth', 0.18, 0);
    this.noiseBurst(0.2, 0.16, 700, 0);
  }

  /** Power-up Magnet hum / Perisai emas */
  playPowerup(kind: PowerupKind): void {
    if (kind === 'magnet') {
      // Resonant rising magnet hum
      this.tone(190, 420, 0.28, 'sawtooth', 0.1, 0);
      this.tone(380, 840, 0.28, 'sine', 0.12, 0.04);
      this.tone(620, 930, 0.2, 'triangle', 0.11, 0.15);
    } else {
      // Shimmering golden shield chime
      this.tone(523, 784, 0.14, 'triangle', 0.14, 0);
      this.tone(784, 1046, 0.16, 'sine', 0.15, 0.08);
      this.tone(1046, 1568, 0.22, 'sine', 0.13, 0.16);
    }
  }

  /** Perisai menangkis bom atau rampokan */
  playShieldBlock(): void {
    this.tone(920, 1380, 0.12, 'triangle', 0.16, 0);
    this.tone(640, 420, 0.16, 'sine', 0.13, 0.05);
  }

  /** Terpantul totem putar */
  playTotemBonk(): void {
    this.tone(280, 140, 0.15, 'square', 0.15, 0);
    this.tone(420, 210, 0.12, 'triangle', 0.11, 0.04);
  }

  /** Semburan air mancur koin emas */
  playFountain(): void {
    this.tone(520, 880, 0.12, 'sine', 0.12, 0);
    this.tone(740, 1180, 0.14, 'triangle', 0.12, 0.07);
    this.tone(960, 1520, 0.18, 'sine', 0.13, 0.14);
  }

  /** Setor ke brankas tim */
  playVaultDeposit(): void {
    this.tone(660, 880, 0.1, 'triangle', 0.16, 0);
    this.tone(880, 1320, 0.12, 'triangle', 0.16, 0.08);
    this.tone(1320, 1760, 0.22, 'sine', 0.17, 0.16);
  }

  /** Sirine meriah Fever 2× */
  playFeverSiren(): void {
    this.tone(523.25, 783.99, 0.16, 'sawtooth', 0.15, 0);
    this.tone(783.99, 1046.5, 0.18, 'sawtooth', 0.16, 0.15);
    this.tone(659.25, 987.77, 0.16, 'sawtooth', 0.15, 0.32);
    this.tone(987.77, 1318.5, 0.26, 'triangle', 0.18, 0.47);
  }
}
