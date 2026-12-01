import type { SfxName } from '@ramean/shared';
import { getSettings } from './settings';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

// Unlock Web Audio on first user gesture (required by Safari iOS)
export function unlockAudio(): void {
  getAudioContext();
}

function playTone(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  startDelay = 0,
  gainPeak = 0.14,
): void {
  const start = ctx.currentTime + startDelay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playSfx(name: SfxName): void {
  if (!getSettings().soundEnabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (name) {
    case 'pop':
      playTone(ctx, 520, 0.07, 'sine', 0, 0.12);
      playTone(ctx, 740, 0.08, 'sine', 0.04, 0.1);
      break;
    case 'tick':
      playTone(ctx, 880, 0.05, 'square', 0, 0.06);
      break;
    case 'countdown':
      playTone(ctx, 440, 0.14, 'triangle', 0, 0.15);
      break;
    case 'go':
      playTone(ctx, 523.25, 0.12, 'triangle', 0, 0.16);
      playTone(ctx, 659.25, 0.12, 'triangle', 0.08, 0.16);
      playTone(ctx, 1046.5, 0.28, 'triangle', 0.16, 0.18);
      break;
    case 'correct':
      playTone(ctx, 587.33, 0.12, 'triangle', 0, 0.16);
      playTone(ctx, 880, 0.22, 'triangle', 0.1, 0.18);
      break;
    case 'wrong':
      playTone(ctx, 240, 0.16, 'sawtooth', 0, 0.1);
      playTone(ctx, 180, 0.22, 'sawtooth', 0.12, 0.1);
      break;
    case 'buzz':
      playTone(ctx, 660, 0.08, 'square', 0, 0.09);
      playTone(ctx, 990, 0.1, 'square', 0.08, 0.09);
      break;
    case 'fanfare':
      playTone(ctx, 523.25, 0.14, 'triangle', 0, 0.15);
      playTone(ctx, 659.25, 0.14, 'triangle', 0.12, 0.15);
      playTone(ctx, 783.99, 0.14, 'triangle', 0.24, 0.16);
      playTone(ctx, 1046.5, 0.4, 'triangle', 0.36, 0.2);
      break;
  }
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported devices
    }
  }
}
