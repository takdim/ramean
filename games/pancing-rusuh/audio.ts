import { getSettings } from '../../apps/web/src/lib/settings';

export type CatchFanfareTier = 'junk' | 'normal' | 'rare' | 'boss';

/**
 * Procedural WebAudio synthesizer for Pancing Rusuh 3D.
 * Zero external audio assets required; respects global soundEnabled setting.
 */
export class PancingAudioEngine {
  private ctx: AudioContext | null = null;
  private lastReelClickAt = 0;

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
    osc.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration);
    }
    gain.gain.setValueAtTime(0.001, t0);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.002, peak), t0 + Math.min(0.015, duration * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.025);
  }

  private playNoise(
    duration: number,
    peak = 0.11,
    freqStart = 1200,
    freqEnd = 420,
    filterType: BiquadFilterType = 'bandpass',
    q = 1.2,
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
    filter.type = filterType;
    const t0 = ctx.currentTime + delay;
    filter.frequency.setValueAtTime(Math.max(60, freqStart), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(60, freqEnd), t0 + duration);
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.002, peak), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t0);
  }

  /** Whip whoosh when swinging fishing rod to cast */
  playCastWhoosh(): void {
    this.playNoise(0.22, 0.12, 420, 2100, 'bandpass', 1.8);
    this.playTone(220, 0.16, 'sine', 0, 0.06, 620);
  }

  /** Water bubble plop when bobber lands; adds golden chime on Sweet-Spot! */
  playBobberPlop(sweetSpot = false): void {
    this.playTone(250, 0.11, 'sine', 0, 0.14, 680);
    this.playNoise(0.14, 0.1, 1400, 480, 'bandpass', 1.3, 0.02);
    if (sweetSpot) {
      this.playTone(783.99, 0.09, 'triangle', 0.05, 0.13);
      this.playTone(1046.5, 0.11, 'triangle', 0.11, 0.14);
      this.playTone(1318.5, 0.2, 'sine', 0.17, 0.15);
    }
  }

  /** Soft underwater nibble ripple when fish approaches bobber */
  playFishApproach(): void {
    this.playTone(340, 0.07, 'sine', 0, 0.06, 480);
  }

  /** Urgent double bell + splash when STRIKE! happens */
  playStrikeAlarm(): void {
    this.playNoise(0.18, 0.13, 1800, 560, 'bandpass', 1.0);
    this.playTone(880, 0.09, 'square', 0, 0.11);
    this.playTone(1174.66, 0.13, 'square', 0.08, 0.12);
  }

  /** Crisp hook-set snap; triumphant sparkle chord if Quick-Strike Reflex! */
  playStrikeHit(quickStrike = false): void {
    this.playTone(460, 0.1, 'triangle', 0, 0.13, 920);
    this.playNoise(0.14, 0.11, 1600, 720, 'bandpass', 1.1);
    if (quickStrike) {
      this.playTone(659.25, 0.08, 'triangle', 0.04, 0.14);
      this.playTone(987.77, 0.1, 'triangle', 0.09, 0.15);
      this.playTone(1318.5, 0.22, 'sine', 0.14, 0.16);
    }
  }

  /** Ratcheting fishing reel click whose pitch & tempo rise with tension */
  playReelClick(tension: number): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const minGapMs = tension >= 0.8 ? 55 : tension >= 0.4 ? 80 : 110;
    if (now - this.lastReelClickAt < minGapMs) return;
    this.lastReelClickAt = now;

    const baseFreq = 720 + Math.max(0, Math.min(1, tension)) * 780;
    this.playTone(baseFreq, 0.026, 'square', 0, 0.048, baseFreq * 0.65);
  }

  /** Lively water breach splash when hooked fish leaps out of water */
  playFishJump(): void {
    this.playNoise(0.28, 0.14, 2100, 420, 'bandpass', 0.9);
    this.playTone(300, 0.14, 'sine', 0, 0.08, 560);
    this.playNoise(0.2, 0.12, 1300, 320, 'bandpass', 1.1, 0.18);
  }

  /** Taut line creak warning at red zone entry */
  playNearSnap(): void {
    this.playTone(980, 0.12, 'sawtooth', 0, 0.09, 1320);
    this.playTone(1120, 0.1, 'sawtooth', 0.08, 0.08, 1480);
  }

  /** Sharp snap twang when fishing line breaks */
  playLineSnap(): void {
    this.playTone(860, 0.07, 'sawtooth', 0, 0.16, 140);
    this.playNoise(0.14, 0.13, 2400, 600, 'highpass', 1.2);
    this.playTone(210, 0.22, 'triangle', 0.06, 0.11, 95);
  }

  /** Celebratory catch fanfare tiered by species rarity/boss/junk */
  playCatchFanfare(tier: CatchFanfareTier): void {
    if (tier === 'junk') {
      this.playTone(310, 0.14, 'sawtooth', 0, 0.1, 240);
      this.playTone(230, 0.24, 'sawtooth', 0.13, 0.1, 150);
      return;
    }
    if (tier === 'normal') {
      this.playTone(523.25, 0.08, 'triangle', 0, 0.13);
      this.playTone(659.25, 0.08, 'triangle', 0.07, 0.13);
      this.playTone(783.99, 0.18, 'triangle', 0.14, 0.15);
      return;
    }
    if (tier === 'rare') {
      this.playTone(587.33, 0.08, 'triangle', 0, 0.14);
      this.playTone(739.99, 0.08, 'triangle', 0.06, 0.14);
      this.playTone(880.0, 0.09, 'triangle', 0.12, 0.15);
      this.playTone(1174.66, 0.26, 'sine', 0.19, 0.17);
      return;
    }
    // Boss catch epic chord fanfare!
    this.playNoise(0.32, 0.16, 1800, 420, 'bandpass', 0.9);
    this.playTone(523.25, 0.1, 'triangle', 0, 0.16);
    this.playTone(659.25, 0.1, 'triangle', 0.08, 0.16);
    this.playTone(783.99, 0.1, 'triangle', 0.16, 0.17);
    this.playTone(1046.5, 0.34, 'triangle', 0.24, 0.19);
    this.playTone(1318.5, 0.34, 'sine', 0.24, 0.15);
  }

  /** Pelican squawk alert */
  playPelikanAlert(): void {
    this.playTone(640, 0.12, 'sawtooth', 0, 0.11, 410);
    this.playTone(720, 0.14, 'sawtooth', 0.14, 0.11, 460);
  }

  /** Upbeat shoo sound when pelican is scared away */
  playPelikanScared(): void {
    this.playNoise(0.16, 0.11, 900, 1900, 'bandpass', 1.4);
    this.playTone(620, 0.12, 'triangle', 0.04, 0.12, 980);
  }

  /** Rolling ocean wave surge */
  playOmbakSwell(): void {
    this.playNoise(0.65, 0.17, 360, 1100, 'lowpass', 0.8);
    this.playTone(110, 0.45, 'sine', 0.05, 0.09, 75);
  }

  /** Deep dramatic horn when Boss Ikan Raksasa spawns */
  playBossSpawn(): void {
    this.playTone(110, 0.42, 'sawtooth', 0, 0.15, 92);
    this.playTone(164.81, 0.45, 'triangle', 0.05, 0.13, 146.83);
    this.playNoise(0.45, 0.15, 700, 220, 'lowpass', 1.0, 0.08);
  }
}
