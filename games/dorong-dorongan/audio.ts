import { getSettings } from '../../apps/web/src/lib/settings';

export class DorongAudioEngine {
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
    gainPeak = 0.16,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private noiseBurst(duration: number, gainPeak = 0.12, filterFreq = 850, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playPush(isSuper: boolean): void {
    if (isSuper) {
      this.tone(240, 720, 0.14, 'sawtooth', 0.18, 0);
      this.tone(180, 58, 0.24, 'triangle', 0.22, 0.04);
      this.noiseBurst(0.18, 0.16, 1200, 0.02);
    } else {
      this.tone(310, 140, 0.11, 'triangle', 0.14, 0);
      this.noiseBurst(0.09, 0.09, 1050, 0);
    }
  }

  playHit(heavy: boolean): void {
    if (heavy) {
      this.tone(180, 48, 0.22, 'sawtooth', 0.22, 0);
      this.tone(520, 210, 0.12, 'square', 0.13, 0.02);
      this.noiseBurst(0.14, 0.14, 900, 0);
    } else {
      this.tone(260, 95, 0.13, 'triangle', 0.16, 0);
      this.tone(420, 220, 0.08, 'square', 0.09, 0.01);
    }
  }

  playJump(): void {
    this.tone(280, 640, 0.13, 'sine', 0.14, 0);
    this.tone(420, 760, 0.09, 'triangle', 0.09, 0.04);
  }

  playSlamLaunch(): void {
    this.tone(560, 180, 0.14, 'sawtooth', 0.12, 0);
  }

  playSlamImpact(): void {
    this.tone(135, 38, 0.32, 'triangle', 0.25, 0);
    this.tone(220, 62, 0.24, 'sawtooth', 0.16, 0.01);
    this.noiseBurst(0.24, 0.2, 520, 0);
  }

  playTrampoline(): void {
    this.tone(210, 880, 0.22, 'sine', 0.17, 0);
    this.tone(320, 1080, 0.18, 'triangle', 0.11, 0.05);
  }

  playBumper(): void {
    this.tone(660, 1180, 0.11, 'triangle', 0.16, 0);
    this.tone(980, 740, 0.12, 'sine', 0.12, 0.06);
  }

  playSweeperHit(): void {
    this.tone(360, 110, 0.18, 'sawtooth', 0.18, 0);
    this.tone(740, 320, 0.12, 'square', 0.11, 0.02);
  }

  playTileCrack(): void {
    this.tone(480, 180, 0.09, 'square', 0.08, 0);
    this.noiseBurst(0.08, 0.08, 1600, 0.01);
  }

  playBombExplode(): void {
    this.tone(150, 36, 0.36, 'sawtooth', 0.24, 0);
    this.noiseBurst(0.32, 0.22, 480, 0);
  }

  playWindGust(): void {
    this.noiseBurst(0.65, 0.12, 720, 0);
    this.tone(240, 410, 0.45, 'sine', 0.06, 0.05);
  }

  playKoFall(): void {
    // Classic cartoonish falling whistle + referee tweet
    this.tone(860, 190, 0.36, 'sine', 0.17, 0);
    this.tone(1520, 1680, 0.09, 'square', 0.11, 0.24);
    this.tone(1680, 1460, 0.14, 'square', 0.11, 0.34);
  }

  playRespawn(): void {
    this.tone(440, 660, 0.1, 'triangle', 0.13, 0);
    this.tone(660, 880, 0.13, 'sine', 0.14, 0.08);
  }

  playFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.01, idx === 3 ? 0.38 : 0.14, 'triangle', 0.18, idx * 0.11);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
