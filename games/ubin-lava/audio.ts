import { getSettings } from '../../apps/web/src/lib/settings';

export class UbinLavaAudioEngine {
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

  private playNoise(duration: number, gainPeak = 0.14, highpassHz = 260): void {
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
    this.playTone(300, 620, 0.11, 'triangle', 0.11);
  }

  playDive(): void {
    this.playTone(540, 260, 0.14, 'sawtooth', 0.09);
  }

  playShove(): void {
    this.playTone(170, 95, 0.12, 'square', 0.14);
    this.playNoise(0.09, 0.12, 420);
  }

  playDash(): void {
    this.playTone(360, 740, 0.1, 'triangle', 0.09);
  }

  playBounce(): void {
    this.playTone(220, 820, 0.2, 'triangle', 0.15);
    this.playTone(440, 1080, 0.16, 'sine', 0.09, 0.04);
  }

  playTileCrack(): void {
    this.playTone(420, 290, 0.06, 'square', 0.05);
  }

  playTilesDrop(): void {
    this.playTone(240, 80, 0.26, 'sawtooth', 0.13);
    this.playNoise(0.24, 0.14, 180);
  }

  playColorCall(): void {
    this.playTone(523.25, 659.25, 0.09, 'triangle', 0.12, 0);
    this.playTone(659.25, 783.99, 0.12, 'triangle', 0.13, 0.09);
  }

  playTick(urgent: boolean): void {
    this.playTone(urgent ? 940 : 620, urgent ? 1140 : 580, 0.055, urgent ? 'square' : 'triangle', 0.08);
  }

  playGem(): void {
    this.playTone(784, 1046.5, 0.09, 'sine', 0.12, 0);
    this.playTone(1046.5, 1568, 0.14, 'triangle', 0.13, 0.07);
  }

  playLavaSplash(): void {
    this.playTone(190, 65, 0.34, 'sawtooth', 0.16);
    this.playNoise(0.32, 0.18, 220);
  }

  playSabotage(): void {
    this.playTone(587.33, 880, 0.09, 'square', 0.11, 0);
    this.playTone(880, 1174.66, 0.15, 'triangle', 0.14, 0.08);
  }

  playMeteor(): void {
    this.playTone(320, 75, 0.24, 'sawtooth', 0.12);
    this.playNoise(0.18, 0.14, 150);
  }

  playRoundWin(): void {
    this.playTone(523.25, 523.25, 0.12, 'triangle', 0.13, 0);
    this.playTone(659.25, 659.25, 0.12, 'triangle', 0.13, 0.11);
    this.playTone(783.99, 1046.5, 0.28, 'triangle', 0.16, 0.22);
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
