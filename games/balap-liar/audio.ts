import type { PickupKind } from './track';

function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return localStorage.getItem('ramean:soundEnabled') !== 'false';
  } catch {
    return true;
  }
}

/**
 * Procedural Web Audio racing sound engine (zero external assets).
 * - Continuous speed-scaled engine synth (pitch & filter scale with speed + nitro + slow-mo)
 * - Collision crunch/thud scaled by impact intensity
 * - Boost pad whoosh, oil slip chirp, and shield chime
 * Always respects Ramean's global sound toggle (`ramean:soundEnabled`).
 */
export class BalapAudioEngine {
  private ctx: AudioContext | null = null;
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private running = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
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

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer) return this.noiseBuffer;
    const length = Math.floor(ctx.sampleRate * 0.25);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic PRNG noise so audio synthesis never depends on external files
    let s = 0x12345678;
    for (let i = 0; i < length; i += 1) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = (s / 0xffffffff) * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  startEngine(): void {
    if (this.running) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      const mainOsc = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      mainOsc.type = 'sawtooth';
      subOsc.type = 'triangle';
      mainOsc.frequency.setValueAtTime(68, ctx.currentTime);
      subOsc.frequency.setValueAtTime(34, ctx.currentTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(240, ctx.currentTime);
      filter.Q.setValueAtTime(2.2, ctx.currentTime);

      gain.gain.setValueAtTime(0.0001, ctx.currentTime);

      mainOsc.connect(filter);
      subOsc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      mainOsc.start();
      subOsc.start();

      this.engineOscMain = mainOsc;
      this.engineOscSub = subOsc;
      this.engineFilter = filter;
      this.engineGain = gain;
      this.running = true;
    } catch {
      this.stopEngine();
    }
  }

  /**
   * Smoothly scales engine pitch, filter cutoff, and gain with normalized speed [0..1.4].
   */
  updateEngine(speedRatio: number, boosting: boolean, active: boolean, slowMo = false): void {
    if (!this.running || !this.ctx || !this.engineGain || !this.engineOscMain || !this.engineOscSub || !this.engineFilter) {
      if (active && isSoundEnabled()) {
        this.startEngine();
      }
      return;
    }

    const now = this.ctx.currentTime;
    if (!active || !isSoundEnabled()) {
      this.engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }

    const clamped = Math.max(0, Math.min(1.5, speedRatio));
    const slowScale = slowMo ? 0.58 : 1;
    const baseFreq = (66 + clamped * 145 + (boosting ? 38 : 0)) * slowScale;
    const filterFreq = (220 + clamped * 920 + (boosting ? 450 : 0)) * slowScale;
    const targetGain = slowMo ? 0.028 : 0.022 + Math.min(0.03, clamped * 0.024);

    this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.06);
    this.engineGain.gain.setTargetAtTime(targetGain, now, 0.07);
  }

  playCollision(intensity = 0.6): void {
    if (!isSoundEnabled()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1, intensity));

    // Low impact thud
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(145 + clamped * 50, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.18 * clamped, now + 0.01);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);

    // Metallic/rubber noise crunch
    const src = ctx.createBufferSource();
    src.buffer = this.getNoiseBuffer(ctx);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.setValueAtTime(700 + clamped * 500, now);
    band.Q.setValueAtTime(1.4, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.12 * clamped, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    src.connect(band);
    band.connect(nGain);
    nGain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.13);
  }

  playPickup(kind: PickupKind, blocked = false): void {
    if (!isSoundEnabled()) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'boost') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(840, now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (kind === 'oil') {
      osc.type = blocked ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(blocked ? 660 : 420, now);
      osc.frequency.exponentialRampToValueAtTime(blocked ? 990 : 150, now + 0.22);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    } else {
      // Shield bright dual chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(783.99, now + 0.07);
      osc.frequency.setValueAtTime(1046.5, now + 0.14);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.29);
    }
  }

  stopEngine(): void {
    this.running = false;
    try {
      this.engineOscMain?.stop();
      this.engineOscSub?.stop();
    } catch {
      // Ignore already stopped
    }
    this.engineOscMain?.disconnect();
    this.engineOscSub?.disconnect();
    this.engineFilter?.disconnect();
    this.engineGain?.disconnect();
    this.engineOscMain = null;
    this.engineOscSub = null;
    this.engineFilter = null;
    this.engineGain = null;
  }

  dispose(): void {
    this.stopEngine();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.noiseBuffer = null;
  }
}
