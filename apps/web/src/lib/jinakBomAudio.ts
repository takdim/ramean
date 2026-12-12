import type { SimonColor } from '@games-mabar/jinak-bom/modules';
import { getSettings } from './settings';

let bombAudioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!getSettings().soundEnabled) return null;
  if (!bombAudioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    bombAudioCtx = new Ctx();
  }
  if (bombAudioCtx.state === 'suspended') {
    void bombAudioCtx.resume().catch(() => {});
  }
  return bombAudioCtx;
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType = 'sine',
  gainValue = 0.08,
  delaySec = 0,
  endFreq?: number,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainValue, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function playNoiseBurst(duration: number, gainValue = 0.08, highpassHz = 900): void {
  const ctx = getCtx();
  if (!ctx) return;
  const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = highpassHz;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

export function playBombTick(urgent: boolean, strikes: number): void {
  const baseFreq = urgent ? 1320 : strikes >= 2 ? 1050 : strikes === 1 ? 920 : 800;
  playTone(baseFreq, 0.045, 'square', urgent ? 0.055 : 0.032);
  if (urgent) {
    playTone(baseFreq * 1.25, 0.04, 'triangle', 0.04, 0.09);
  }
}

export function playWireSnip(): void {
  playNoiseBurst(0.09, 0.13, 1800);
  playTone(620, 0.07, 'sawtooth', 0.06, 0, 140);
}

export function playSwitchClack(on: boolean): void {
  playNoiseBurst(0.03, 0.07, 1400);
  playTone(on ? 520 : 340, 0.04, 'triangle', 0.07, 0, on ? 720 : 220);
}

export function playDialClick(): void {
  playTone(680, 0.025, 'triangle', 0.05, 0, 420);
}

export function playButtonPress(holding: boolean): void {
  playTone(holding ? 260 : 440, holding ? 0.14 : 0.06, 'sawtooth', 0.07, 0, holding ? 320 : 280);
}

export function playSimonNote(color: SimonColor): void {
  const freqMap: Record<SimonColor, number> = {
    merah: 392.0, // G4
    biru: 523.25, // C5
    hijau: 659.25, // E5
    kuning: 783.99, // G5
  };
  playTone(freqMap[color], 0.24, 'triangle', 0.1);
}

export function playMorseBeep(isDash: boolean): void {
  playTone(700, isDash ? 0.26 : 0.085, 'sine', 0.065);
}

export function playModuleClear(): void {
  playTone(523.25, 0.1, 'triangle', 0.1, 0);
  playTone(659.25, 0.1, 'triangle', 0.1, 0.08);
  playTone(1046.5, 0.22, 'triangle', 0.11, 0.16);
}

export function playStrikeBuzzer(): void {
  playTone(150, 0.34, 'sawtooth', 0.14, 0, 108);
  playTone(195, 0.34, 'square', 0.09, 0.02, 138);
  playNoiseBurst(0.2, 0.11, 450);
}

export function playValveAlarm(): void {
  playTone(980, 0.1, 'sawtooth', 0.09, 0);
  playTone(1240, 0.12, 'sawtooth', 0.09, 0.13);
}

export function playValveHiss(): void {
  playNoiseBurst(0.28, 0.12, 2200);
  playTone(480, 0.16, 'sine', 0.06, 0.04, 720);
}

export function playBriefcaseOpen(): void {
  playNoiseBurst(0.06, 0.09, 1200);
  playTone(300, 0.12, 'sawtooth', 0.08, 0.03, 540);
  playTone(620, 0.18, 'triangle', 0.09, 0.15);
}

export function playBombExplode(): void {
  playNoiseBurst(0.65, 0.24, 120);
  playTone(130, 0.55, 'sawtooth', 0.18, 0, 28);
  playTone(75, 0.65, 'sine', 0.2, 0.02, 22);
}

export function playBombDefused(): void {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    playTone(freq, idx === 3 ? 0.36 : 0.12, 'triangle', 0.11, idx * 0.1);
  });
}
