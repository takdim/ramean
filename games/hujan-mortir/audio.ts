import { getSettings } from '../../apps/web/src/lib/settings';

export class HujanMortirAudioEngine {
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

  private playNoise(duration: number, gainPeak = 0.16, lowpassHz = 600): void {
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
    filter.type = 'lowpass';
    filter.frequency.value = lowpassHz;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playWhistle(): void {
    this.playTone(960, 340, 0.24, 'sine', 0.06);
  }

  playMortarBoom(): void {
    this.playTone(130, 38, 0.38, 'sawtooth', 0.19);
    this.playNoise(0.36, 0.2, 520);
  }

  playLaserZap(): void {
    this.playTone(740, 220, 0.18, 'sawtooth', 0.14);
    this.playTone(1240, 420, 0.12, 'square', 0.08, 0.02);
  }

  playJump(): void {
    this.playTone(280, 620, 0.13, 'triangle', 0.12);
  }

  playShove(): void {
    this.playTone(220, 90, 0.15, 'square', 0.14);
    this.playTone(390, 170, 0.1, 'triangle', 0.1, 0.02);
  }

  playDash(): void {
    this.playTone(380, 700, 0.11, 'sine', 0.09);
  }

  playHelmetBlock(): void {
    this.playTone(920, 1380, 0.11, 'triangle', 0.15);
    this.playTone(620, 880, 0.14, 'square', 0.08, 0.03);
  }

  playCloseCall(): void {
    this.playTone(660, 990, 0.12, 'sine', 0.11);
  }

  playSabotage(): void {
    this.playTone(523.25, 659.25, 0.11, 'triangle', 0.14, 0);
    this.playTone(783.99, 1046.5, 0.15, 'triangle', 0.15, 0.07);
  }

  playPickup(): void {
    this.playTone(520, 980, 0.14, 'sine', 0.12);
  }

  playWaveUp(): void {
    this.playTone(392, 523.25, 0.14, 'square', 0.11, 0);
    this.playTone(523.25, 783.99, 0.18, 'square', 0.12, 0.11);
  }

  playFall(): void {
    this.playTone(460, 110, 0.32, 'sine', 0.14);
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
