export class PindahanRusuhAudioEngine {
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

  private playNoise(durationSec: number, filterFreq: number, gainPeak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playGrab(coop: boolean, heavy: boolean): void {
    if (coop) {
      this.playTone(340, 520, 0.1, 'triangle', 0.11);
      this.playTone(520, 740, 0.12, 'triangle', 0.11, 0.07);
    } else if (heavy) {
      this.playTone(170, 130, 0.14, 'sawtooth', 0.09);
    } else {
      this.playTone(280, 440, 0.09, 'triangle', 0.09);
    }
  }

  playThrow(coop: boolean): void {
    this.playTone(coop ? 260 : 320, coop ? 680 : 540, 0.14, 'sine', 0.12);
  }

  playJump(): void {
    this.playTone(240, 490, 0.12, 'triangle', 0.09);
  }

  playSlap(hit: boolean): void {
    this.playNoise(0.08, 1200, hit ? 0.16 : 0.06);
    if (hit) {
      this.playTone(420, 180, 0.13, 'square', 0.1);
    }
  }

  playWindowSmash(): void {
    this.playNoise(0.28, 2200, 0.22);
    this.playTone(1480, 720, 0.14, 'triangle', 0.09);
    this.playTone(1920, 980, 0.16, 'sine', 0.08, 0.04);
  }

  playDeliver(coop: boolean): void {
    this.playTone(523.25, 523.25, 0.1, 'triangle', 0.12, 0);
    this.playTone(659.25, 659.25, 0.11, 'triangle', 0.12, 0.08);
    this.playTone(783.99, 1046.5, 0.2, 'triangle', 0.14, 0.16);
    if (coop) {
      this.playTone(1046.5, 1318.5, 0.22, 'sine', 0.11, 0.24);
    }
  }

  playPestHit(): void {
    this.playTone(300, 110, 0.22, 'sawtooth', 0.12);
    this.playNoise(0.12, 600, 0.1);
  }

  playDoorToggle(opened: boolean): void {
    this.playTone(opened ? 260 : 420, opened ? 440 : 240, 0.12, 'square', 0.06);
  }

  playMatchOver(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, n, 0.24, 'triangle', 0.13, idx * 0.1);
    });
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
