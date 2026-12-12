import { getSettings } from '../../apps/web/src/lib/settings';
import type { PickupKind } from './simulation';

export type QuackStyle = 'normal' | 'panic' | 'golden' | 'cheeky';

/**
 * Procedural Web Audio synthesizer for Giring Bebek 3D:
 * - Formant-filtered duck quacks ("kwek-kwek!")
 * - Pastoral herder whistle / shout pulse
 * - Expressive Kucing Oyen meow & Terkam dash
 * - Atmospheric Serigala wolf howl & grab bark
 * - Crisp pickup & scoring chimes
 */
export class GiringAudioEngine {
  private ctx: AudioContext | null = null;
  private lastQuackAt = 0;

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!getSettings().soundEnabled) return null;
    } catch {
      // Fall back to enabled if settings cannot be read in isolated environments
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

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'triangle',
    delay = 0,
    peak = 0.11,
    endFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.025);
  }

  private playNoiseBurst(
    duration: number,
    peak = 0.08,
    freqStart = 1400,
    freqEnd = 600,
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
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, freqEnd), t0 + duration);
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
  }

  /**
   * Nasal bandpass-filtered duck quack ("KWEK!").
   */
  playDuckQuack(style: QuackStyle = 'normal', delay = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = performance.now();
    if (delay === 0 && style === 'panic' && now - this.lastQuackAt < 110) return;
    if (delay === 0) this.lastQuackAt = now;

    const t0 = ctx.currentTime + delay;
    const baseFreq =
      style === 'cheeky'
        ? 420
        : style === 'golden'
          ? 380
          : style === 'panic'
            ? 355
            : 295;
    const dur = style === 'panic' ? 0.12 : 0.14;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(baseFreq * 1.15, t0);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.82, t0 + dur);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 3.8;
    formant.frequency.setValueAtTime(baseFreq * 3.1, t0);
    formant.frequency.exponentialRampToValueAtTime(baseFreq * 4.5, t0 + dur * 0.35);
    formant.frequency.exponentialRampToValueAtTime(baseFreq * 2.1, t0 + dur);

    const gain = ctx.createGain();
    const peak = style === 'panic' ? 0.095 : 0.11;
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

    osc.connect(formant);
    formant.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  playHerderKwek(): void {
    // Crisp herder whistle + playful double quack echo
    this.playTone(980, 0.09, 'sine', 0, 0.1, 1480);
    this.playTone(1380, 0.11, 'triangle', 0.055, 0.09, 1060);
    this.playNoiseBurst(0.08, 0.05, 2400, 1200, 0);
    this.playDuckQuack('panic', 0.07);
    this.playDuckQuack('cheeky', 0.17);
  }

  playDuckScored(isGolden: boolean): void {
    this.playDuckQuack(isGolden ? 'golden' : 'normal', 0);
    if (isGolden) {
      this.playTone(659.25, 0.09, 'triangle', 0.04, 0.13);
      this.playTone(880, 0.09, 'triangle', 0.1, 0.14);
      this.playTone(1174.66, 0.11, 'sine', 0.16, 0.14);
      this.playTone(1567.98, 0.24, 'triangle', 0.22, 0.15);
    } else {
      this.playTone(587.33, 0.08, 'triangle', 0.05, 0.11);
      this.playTone(880, 0.14, 'triangle', 0.11, 0.12);
    }
  }

  playCatMeow(isDash = false): void {
    if (isDash) {
      this.playTone(520, 0.08, 'sawtooth', 0, 0.09, 980);
      this.playTone(860, 0.14, 'triangle', 0.05, 0.1, 410);
      this.playNoiseBurst(0.11, 0.08, 1900, 620, 0);
      return;
    }
    this.playTone(460, 0.12, 'triangle', 0, 0.11, 790);
    this.playTone(790, 0.22, 'sine', 0.1, 0.11, 420);
  }

  playWolfHowl(isGrab = false): void {
    if (isGrab) {
      this.playTone(230, 0.14, 'sawtooth', 0, 0.13, 110);
      this.playNoiseBurst(0.15, 0.1, 950, 320, 0.02);
      this.playDuckQuack('panic', 0.06);
      this.playDuckQuack('panic', 0.18);
      return;
    }
    // Resonant wolf howl: rising then long descending wail
    this.playTone(290, 0.28, 'sine', 0, 0.11, 560);
    this.playTone(560, 0.52, 'sine', 0.26, 0.12, 330);
    this.playTone(280, 0.45, 'triangle', 0.22, 0.06, 165);
  }

  playDuckSaved(): void {
    this.playDuckQuack('golden', 0);
    this.playTone(523.25, 0.09, 'triangle', 0.04, 0.13);
    this.playTone(659.25, 0.09, 'triangle', 0.11, 0.13);
    this.playTone(783.99, 0.1, 'triangle', 0.18, 0.14);
    this.playTone(1046.5, 0.24, 'triangle', 0.25, 0.15);
  }

  playPickup(kind: PickupKind): void {
    if (kind === 'jagung') {
      this.playTone(620, 0.07, 'triangle', 0, 0.12, 860);
      this.playTone(920, 0.12, 'sine', 0.06, 0.12, 1180);
    } else if (kind === 'peluit') {
      this.playTone(1150, 0.08, 'sine', 0, 0.11, 1520);
      this.playTone(1520, 0.11, 'sine', 0.08, 0.11, 1280);
      this.playTone(1280, 0.13, 'sine', 0.17, 0.1, 1680);
    } else if (kind === 'sepatu') {
      this.playNoiseBurst(0.14, 0.08, 900, 2600, 0);
      this.playTone(440, 0.09, 'triangle', 0, 0.12, 880);
      this.playTone(880, 0.14, 'triangle', 0.08, 0.13, 1320);
    } else {
      // pagar
      this.playTone(240, 0.09, 'square', 0, 0.09, 150);
      this.playTone(520, 0.12, 'triangle', 0.06, 0.11, 740);
    }
  }

  playCountdown(isGo: boolean): void {
    if (isGo) {
      this.playTone(659.25, 0.09, 'triangle', 0, 0.13);
      this.playTone(880, 0.1, 'triangle', 0.07, 0.14);
      this.playTone(1318.5, 0.22, 'triangle', 0.14, 0.15);
      this.playDuckQuack('normal', 0.1);
    } else {
      this.playTone(440, 0.08, 'triangle', 0, 0.1, 390);
    }
  }

  playRoundFanfare(): void {
    this.playTone(523.25, 0.11, 'triangle', 0, 0.13);
    this.playTone(659.25, 0.11, 'triangle', 0.09, 0.13);
    this.playTone(783.99, 0.12, 'triangle', 0.18, 0.14);
    this.playTone(1046.5, 0.3, 'triangle', 0.28, 0.16);
    this.playDuckQuack('golden', 0.2);
  }
}
