import type { SfxName } from '@ramean/shared';
import { getSettings, subscribeSettings } from './settings';

export type AppSfxCue =
  | SfxName
  | 'ui_click'
  | 'join'
  | 'coin'
  | 'coin_gold'
  | 'bomb'
  | 'push'
  | 'push_hit'
  | 'win';

export type MusicTrackId =
  | 'none'
  | 'lobby'
  | 'kuis-cepat'
  | 'dorong-dorongan'
  | 'rebut-receh'
  | 'coret-cepat'
  | 'tali-jodoh'
  | 'maling-kosan'
  | 'arung-jeram'
  | 'tetris-battle'
  | 'bom-kampung'
  | 'lomba-17an'
  | 'oper-mercon'
  | 'hujan-mortir'
  | 'ubin-lava'
  | 'tarkam-bola'
  | 'kejar-kaleng'
  | 'benteng-rusuh'
  | 'pindahan-rusuh'
  | 'lampu-merah';

export type AudioRole = 'host' | 'phone';

let audioCtx: AudioContext | null = null;
let unlocked = false;
let audioRole: AudioRole = 'host';
let phoneTappedOnce = false;

let activeTrack: MusicTrackId = 'none';
let bgmTimer: number | null = null;
let bgmStep = 0;

interface TrackPattern {
  bpm: number;
  wave: OscillatorType;
  bassWave: OscillatorType;
  gain: number;
  melody: ReadonlyArray<number | null>;
  bass: ReadonlyArray<number | null>;
}

const TRACKS: Record<Exclude<MusicTrackId, 'none'>, TrackPattern> = {
  // Upbeat playful party groove (C major)
  lobby: {
    bpm: 112,
    wave: 'triangle',
    bassWave: 'sine',
    gain: 0.045,
    melody: [523.25, null, 659.25, 783.99, null, 659.25, 587.33, 659.25, 523.25, null, 783.99, 880, 783.99, null, 659.25, null],
    bass: [130.81, null, null, null, 196, null, null, null, 220, null, null, null, 174.61, null, 196, null],
  },
  // Snappy trivia game-show pulse (D minor / F)
  'kuis-cepat': {
    bpm: 126,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.032,
    melody: [587.33, null, 698.46, null, 880, 783.99, 698.46, null, 659.25, null, 783.99, null, 880, null, 659.25, null],
    bass: [146.83, null, 146.83, null, 174.61, null, 174.61, null, 164.81, null, 164.81, null, 220, null, 196, null],
  },
  // High-energy sumo arcade groove (E minor)
  'dorong-dorongan': {
    bpm: 142,
    wave: 'sawtooth',
    bassWave: 'square',
    gain: 0.028,
    melody: [329.63, 392, 493.88, null, 587.33, 493.88, 392, null, 329.63, 392, 659.25, 587.33, 493.88, null, 392, null],
    bass: [82.41, null, 82.41, 98, 123.47, null, 98, null, 82.41, null, 82.41, 110, 123.47, null, 110, null],
  },
  // Bouncy coin-collect chiptune (G major)
  'rebut-receh': {
    bpm: 136,
    wave: 'triangle',
    bassWave: 'triangle',
    gain: 0.042,
    melody: [783.99, 987.77, 1174.66, null, 987.77, 1174.66, 1318.51, null, 1174.66, 987.77, 880, 987.77, 783.99, null, 587.33, null],
    bass: [196, null, 246.94, null, 293.66, null, 246.94, null, 220, null, 261.63, null, 196, null, 146.83, null],
  },
  // Whimsical sketchbook lounge groove (F major)
  'coret-cepat': {
    bpm: 118,
    wave: 'triangle',
    bassWave: 'sine',
    gain: 0.036,
    melody: [698.46, null, 880, 783.99, null, 659.25, 587.33, null, 698.46, null, 880, 1046.5, 880, null, 783.99, null],
    bass: [174.61, null, null, 220, 261.63, null, null, 220, 196, null, null, 261.63, 174.61, null, 196, null],
  },
  // Romantic bouncy adventure theme (A major / F#m)
  'tali-jodoh': {
    bpm: 124,
    wave: 'triangle',
    bassWave: 'sine',
    gain: 0.038,
    melody: [440, 554.37, 659.25, null, 880, 739.99, 659.25, null, 554.37, 659.25, 739.99, null, 659.25, 554.37, 493.88, null],
    bass: [220, null, 220, null, 185, null, 185, null, 146.83, null, 146.83, null, 164.81, null, 164.81, null],
  },
  // Sneaky midnight heist groove (E minor chromatic tiptoe)
  'maling-kosan': {
    bpm: 118,
    wave: 'triangle',
    bassWave: 'triangle',
    gain: 0.038,
    melody: [329.63, null, 349.23, 392, null, 493.88, 466.16, null, 392, null, 349.23, 329.63, null, 293.66, 311.13, null],
    bass: [164.81, null, 196, null, 146.83, null, 164.81, null, 130.81, null, 146.83, null, 123.47, null, 155.56, null],
  },
  // High-energy tropical white-water rafting adventure (D major)
  'arung-jeram': {
    bpm: 138,
    wave: 'triangle',
    bassWave: 'triangle',
    gain: 0.04,
    melody: [587.33, 739.99, 880, null, 987.77, 880, 739.99, null, 659.25, 739.99, 880, 1174.66, 987.77, null, 880, null],
    bass: [146.83, null, 220, null, 196, null, 220, null, 164.81, null, 220, null, 146.83, null, 164.81, null],
  },
  // Punchy synth-arcade block battle groove (A minor)
  'tetris-battle': {
    bpm: 146,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.03,
    melody: [659.25, null, 493.88, 523.25, 587.33, null, 523.25, 493.88, 440, null, 440, 523.25, 659.25, null, 587.33, 523.25],
    bass: [164.81, null, 164.81, null, 146.83, null, 146.83, null, 110, null, 130.81, null, 164.81, null, 123.47, null],
  },
  // Bouncy retro Bomberman-inspired festive kampung arcade theme (C major / G)
  'bom-kampung': {
    bpm: 142,
    wave: 'triangle',
    bassWave: 'square',
    gain: 0.035,
    melody: [523.25, 659.25, 783.99, null, 880, 783.99, 659.25, 523.25, 587.33, 698.46, 880, null, 783.99, 659.25, 587.33, null],
    bass: [130.81, null, 196, null, 174.61, null, 196, null, 146.83, null, 196, null, 130.81, 146.83, 164.81, 196],
  },
  // Upbeat festive 17 Agustus carnival obstacle march (F major)
  'lomba-17an': {
    bpm: 146,
    wave: 'triangle',
    bassWave: 'triangle',
    gain: 0.04,
    melody: [698.46, 880, 1046.5, null, 1174.66, 1046.5, 880, 698.46, 783.99, 987.77, 1174.66, null, 1046.5, 880, 783.99, null],
    bass: [174.61, null, 261.63, null, 233.08, null, 261.63, null, 196, null, 261.63, null, 174.61, 196, 220, 261.63],
  },
  // Frantic Pasar Malam hot-potato chase theme (D minor / A)
  'oper-mercon': {
    bpm: 152,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.032,
    melody: [587.33, 698.46, 880, 783.99, 698.46, null, 659.25, 587.33, 523.25, 659.25, 783.99, null, 880, 783.99, 659.25, null],
    bass: [146.83, null, 220, null, 174.61, null, 220, null, 130.81, null, 196, null, 164.81, 174.61, 196, 220],
  },
  // High-stakes artillery survival drum-march groove (C minor / G)
  'hujan-mortir': {
    bpm: 148,
    wave: 'sawtooth',
    bassWave: 'square',
    gain: 0.028,
    melody: [523.25, null, 622.25, 783.99, null, 698.46, 622.25, 587.33, 523.25, null, 783.99, 932.33, 783.99, null, 622.25, null],
    bass: [130.81, 130.81, null, 155.56, 196, null, 174.61, null, 130.81, 130.81, null, 196, 174.61, null, 155.56, 146.83],
  },
  // Volcanic lava bounce-arcade pulse (E minor / B)
  'ubin-lava': {
    bpm: 144,
    wave: 'triangle',
    bassWave: 'square',
    gain: 0.034,
    melody: [659.25, 783.99, 987.77, null, 880, 783.99, 659.25, 587.33, 659.25, null, 987.77, 1174.66, 987.77, null, 783.99, null],
    bass: [164.81, null, 164.81, 196, 246.94, null, 196, null, 146.83, null, 164.81, 196, 246.94, null, 220, 196],
  },
  // Energetic Indonesian tarkam stadium brass-chant groove (G major)
  'tarkam-bola': {
    bpm: 150,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.031,
    melody: [783.99, null, 987.77, 1174.66, null, 987.77, 880, 987.77, 783.99, 880, 987.77, null, 1174.66, 1318.51, 1174.66, null],
    bass: [196, null, 246.94, null, 293.66, null, 246.94, null, 220, null, 293.66, null, 196, 220, 246.94, 293.66],
  },
  // Pepsiman-inspired high-octane funky brass downhill sprint groove (Bb major / F)
  'kejar-kaleng': {
    bpm: 158,
    wave: 'sawtooth',
    bassWave: 'square',
    gain: 0.03,
    melody: [466.16, null, 587.33, 698.46, 932.33, null, 880, 698.46, 587.33, 698.46, 932.33, null, 1046.5, 932.33, 783.99, null],
    bass: [116.54, 116.54, null, 146.83, 174.61, null, 155.56, 146.83, 116.54, 116.54, null, 174.61, 196, 174.61, 155.56, 146.83],
  },
  // Takeshi's Castle / Wipeout bouncy festive game-show pentatonic march (D major)
  'benteng-rusuh': {
    bpm: 152,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.031,
    melody: [587.33, 659.25, 739.99, null, 880, 739.99, 659.25, 587.33, 880, null, 987.77, 1174.66, 987.77, 880, 739.99, null],
    bass: [146.83, null, 220, null, 146.83, 185, 220, null, 196, null, 220, null, 146.83, 164.81, 185, 220],
  },
  // Funky Moving-Out slapstick furniture groove (G major / E minor)
  'pindahan-rusuh': {
    bpm: 138,
    wave: 'triangle',
    bassWave: 'triangle',
    gain: 0.038,
    melody: [392, 493.88, 587.33, null, 659.25, 587.33, 493.88, null, 440, 523.25, 659.25, null, 783.99, 659.25, 587.33, null],
    bass: [196, null, 246.94, null, 164.81, null, 196, null, 220, null, 261.63, null, 146.83, 174.61, 196, null],
  },
  // Suspenseful playful Red-Light playground tick-tock groove (A minor / C)
  'lampu-merah': {
    bpm: 132,
    wave: 'square',
    bassWave: 'triangle',
    gain: 0.029,
    melody: [440, null, 523.25, null, 659.25, 587.33, 523.25, null, 440, null, 493.88, 523.25, 659.25, null, 440, null],
    bass: [110, null, 110, null, 130.81, null, 146.83, null, 164.81, null, 130.81, null, 110, null, 164.81, null],
  },
};

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function canPlayAudio(): boolean {
  if (!getSettings().soundEnabled) return false;
  if (audioRole === 'phone' && !phoneTappedOnce) return false;
  return true;
}

/**
 * Sets whether this page acts as the shared host TV (sound ON by default) or
 * a player's phone (muted until the player's first tap).
 */
export function configureAudioRole(role: AudioRole): void {
  audioRole = role;
  if (role === 'phone') {
    stopMusic();
  } else {
    phoneTappedOnce = true;
    if (activeTrack !== 'none' && unlocked && canPlayAudio()) {
      startSequencer();
    }
  }
}

/**
 * Unlocks Web Audio on the first user gesture (required by Safari iOS) and
 * marks phone audio as tapped.
 */
export function unlockAudio(): void {
  phoneTappedOnce = true;
  const ctx = getAudioContext();
  if (!ctx) return;

  if (!unlocked) {
    // Play an inaudible 1-sample buffer to reliably unlock Safari iOS AudioContext
    try {
      const buffer = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore if context isn't ready
    }
    unlocked = true;
  }

  if (audioRole === 'host' && activeTrack !== 'none' && canPlayAudio()) {
    startSequencer();
  }
}

// Automatically unlock on the very first user gesture anywhere in the app
if (typeof window !== 'undefined') {
  const onFirstGesture = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', onFirstGesture, true);
    window.removeEventListener('keydown', onFirstGesture, true);
  };
  window.addEventListener('pointerdown', onFirstGesture, true);
  window.addEventListener('keydown', onFirstGesture, true);

  subscribeSettings((next) => {
    if (!next.soundEnabled) {
      stopSequencer();
    } else if (audioRole === 'host' && activeTrack !== 'none' && unlocked) {
      startSequencer();
    }
  });
}

function playTone(
  ctx: AudioContext,
  freq: number,
  duration: number,
  type: OscillatorType = 'triangle',
  startDelay = 0,
  gainPeak = 0.14,
  endFreq?: number,
): void {
  const start = ctx.currentTime + startDelay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
  }

  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  duration: number,
  gainPeak: number,
  filterFreq = 800,
  startDelay = 0,
): void {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * duration));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frameCount; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / frameCount);
  }

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterFreq, ctx.currentTime + startDelay);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainPeak, ctx.currentTime + startDelay);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startDelay + duration);

  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(ctx.currentTime + startDelay);
}

export function playCue(cue: AppSfxCue): void {
  if (!canPlayAudio()) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (cue) {
    case 'ui_click':
    case 'pop':
      playTone(ctx, 540, 0.055, 'sine', 0, 0.11, 760);
      break;
    case 'join':
      playTone(ctx, 523.25, 0.09, 'triangle', 0, 0.13);
      playTone(ctx, 783.99, 0.14, 'triangle', 0.07, 0.14);
      break;
    case 'tick':
      playTone(ctx, 880, 0.045, 'square', 0, 0.055);
      break;
    case 'countdown':
      playTone(ctx, 440, 0.13, 'triangle', 0, 0.14);
      break;
    case 'go':
      playTone(ctx, 523.25, 0.1, 'triangle', 0, 0.15);
      playTone(ctx, 659.25, 0.1, 'triangle', 0.07, 0.15);
      playTone(ctx, 1046.5, 0.24, 'triangle', 0.14, 0.17);
      break;
    case 'correct':
      playTone(ctx, 587.33, 0.11, 'triangle', 0, 0.15);
      playTone(ctx, 880, 0.2, 'triangle', 0.09, 0.17);
      break;
    case 'wrong':
      playTone(ctx, 250, 0.15, 'sawtooth', 0, 0.09, 175);
      playTone(ctx, 180, 0.22, 'sawtooth', 0.12, 0.09, 130);
      break;
    case 'coin':
      playTone(ctx, 987.77, 0.07, 'sine', 0, 0.13);
      playTone(ctx, 1318.51, 0.16, 'sine', 0.055, 0.14);
      break;
    case 'coin_gold':
      playTone(ctx, 987.77, 0.07, 'triangle', 0, 0.14);
      playTone(ctx, 1318.51, 0.08, 'triangle', 0.06, 0.15);
      playTone(ctx, 1760, 0.22, 'triangle', 0.12, 0.16);
      break;
    case 'bomb':
      playTone(ctx, 150, 0.28, 'sawtooth', 0, 0.18, 42);
      playNoiseBurst(ctx, 0.26, 0.2, 650, 0);
      break;
    case 'push':
      playTone(ctx, 260, 0.11, 'triangle', 0, 0.14, 110);
      playNoiseBurst(ctx, 0.09, 0.09, 1400, 0);
      break;
    case 'push_hit':
      playTone(ctx, 200, 0.14, 'square', 0, 0.15, 75);
      playNoiseBurst(ctx, 0.13, 0.15, 1100, 0);
      break;
    case 'buzz':
      playTone(ctx, 660, 0.08, 'square', 0, 0.09);
      playTone(ctx, 990, 0.1, 'square', 0.08, 0.09);
      break;
    case 'win':
    case 'fanfare':
      playTone(ctx, 523.25, 0.12, 'triangle', 0, 0.15);
      playTone(ctx, 659.25, 0.12, 'triangle', 0.1, 0.15);
      playTone(ctx, 783.99, 0.12, 'triangle', 0.2, 0.16);
      playTone(ctx, 1046.5, 0.14, 'triangle', 0.3, 0.18);
      playTone(ctx, 1318.51, 0.38, 'triangle', 0.42, 0.19);
      break;
  }
}

/**
 * Plays a game or UI sound effect. Accepts an optional active gameId so games
 * get dedicated coin, bomb, and push sound effects without changing SfxName.
 */
export function playSfx(name: SfxName, gameId?: string | null): void {
  if (gameId === 'rebut-receh') {
    if (name === 'pop') return playCue('coin');
    if (name === 'correct') return playCue('coin_gold');
    if (name === 'wrong') return playCue('bomb');
  } else if (gameId === 'dorong-dorongan') {
    if (name === 'pop') return playCue('push');
    if (name === 'buzz') return playCue('push_hit');
    if (name === 'wrong') return playCue('bomb');
  }
  playCue(name);
}

function stopSequencer(): void {
  if (bgmTimer !== null) {
    window.clearInterval(bgmTimer);
    bgmTimer = null;
  }
}

function startSequencer(): void {
  stopSequencer();
  if (activeTrack === 'none' || audioRole !== 'host' || !canPlayAudio()) return;

  const pattern = TRACKS[activeTrack];
  const stepMs = Math.round((60_000 / pattern.bpm) / 2); // 8th-note steps

  const tick = () => {
    if (!canPlayAudio() || activeTrack === 'none' || audioRole !== 'host') {
      stopSequencer();
      return;
    }
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'running') return;

    const idx = bgmStep % pattern.melody.length;
    const note = pattern.melody[idx];
    const bass = pattern.bass[idx];
    const noteSec = (stepMs / 1000) * 0.82;

    if (note) {
      playTone(ctx, note, noteSec, pattern.wave, 0, pattern.gain);
    }
    if (bass) {
      playTone(ctx, bass, noteSec * 1.4, pattern.bassWave, 0, pattern.gain * 0.9);
    }
    bgmStep = (bgmStep + 1) % pattern.melody.length;
  };

  bgmTimer = window.setInterval(tick, stepMs);
  tick();
}

/**
 * Switches the host's looping background music track (lobby or per-game).
 */
export function setMusicTrack(track: MusicTrackId): void {
  if (activeTrack === track) {
    if (track !== 'none' && audioRole === 'host' && unlocked && canPlayAudio() && bgmTimer === null) {
      startSequencer();
    }
    return;
  }
  activeTrack = track;
  bgmStep = 0;

  if (track === 'none') {
    stopSequencer();
    return;
  }

  if (audioRole === 'host' && unlocked && canPlayAudio()) {
    startSequencer();
  }
}

export function stopMusic(): void {
  activeTrack = 'none';
  stopSequencer();
}

export function triggerHaptic(pattern: number | number[]): void {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Silent fallback on unsupported browsers/devices
    }
  }
}
