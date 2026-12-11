import type { RiverId } from './config';

export interface RiverPalette {
  skyTop: string;
  skyBottom: string;
  fogColor: number;
  waterColor: number;
  waterDeepColor: number;
  foamColor: number;
  bankTopColor: number;
  bankWallColor: number;
  rockColor: number;
  ambientColor: number;
  ambientIntensity: number;
  sunColor: number;
  sunIntensity: number;
  decorTheme: 'pine' | 'mangrove' | 'volcano' | 'lantern' | 'storm';
}

export interface RiverRockDef {
  id: string;
  s: number; // distance downstream from start (0..length)
  offsetX: number; // offset from river centerX(s)
  radius: number;
  height: number; // low rocks (<= 1.15) can be jumped over!
  kind: 'boulder' | 'pillar' | 'island';
}

export interface RiverLogDef {
  id: string;
  s: number;
  offsetX: number;
  width: number; // horizontal span across river
  breakable: boolean; // breakable with Sync Boost or Whack!
}

export interface RiverWhirlpoolDef {
  id: string;
  s: number;
  offsetX: number;
  radius: number;
  spinDir: 1 | -1;
  pullStrength: number;
}

export interface RiverRampDef {
  id: string;
  s: number;
  offsetX: number;
  width: number;
  boostY: number;
  boostFwd: number;
}

export interface RiverCrocDef {
  id: string;
  s: number;
  offsetX: number;
  patrolSpan: number;
  speed: number;
  phase: number;
}

export interface RiverGeyserDef {
  id: string;
  s: number;
  offsetX: number;
  radius: number;
  periodSec: number;
  activeSec: number;
  phaseSec: number;
}

export interface RiverGateDef {
  id: string;
  s: number;
  gapOffsetX: number; // open side or moving gate
  periodSec: number;
  phaseSec: number;
  kind: 'bamboo' | 'sluice';
}

export interface RiverWaterfallDef {
  id: string;
  s: number;
  dropHeight: number;
  length: number;
  label: string;
}

export interface RiverTreasureDef {
  id: string;
  s: number;
  offsetX: number;
  altitude: number; // 0 on water, > 1.2 needs a 3D jump or ramp!
  kind: 'coin' | 'chest' | 'crown';
  points: number;
}

export interface RiverCheckpointDef {
  id: string;
  s: number;
  label: string;
}

export interface RiverCurveHarmonic {
  amp: number;
  freq: number;
  phase: number;
}

export interface RiverLevelDef {
  id: RiverId;
  name: string;
  badge: string;
  difficulty: 'Santai' | 'Menantang' | 'Rusuh' | 'Cepat' | 'Ekstrem';
  tagline: string;
  length: number;
  baseHalfWidth: number;
  widthVariation: number;
  currentMultiplier: number;
  crossCurrentAmp: number;
  starThresholds: [number, number, number];
  palette: RiverPalette;
  curve: RiverCurveHarmonic[];
  waterfalls: RiverWaterfallDef[];
  checkpoints: RiverCheckpointDef[];
  rocks: RiverRockDef[];
  logs: RiverLogDef[];
  whirlpools: RiverWhirlpoolDef[];
  ramps: RiverRampDef[];
  crocs: RiverCrocDef[];
  geysers: RiverGeyserDef[];
  gates: RiverGateDef[];
  treasures: RiverTreasureDef[];
}

export function sampleRiverCenterX(river: RiverLevelDef, s: number): number {
  let x = 0;
  for (const h of river.curve) {
    x += Math.sin(s * h.freq + h.phase) * h.amp;
  }
  return x;
}

export function sampleRiverHalfWidth(river: RiverLevelDef, s: number): number {
  const wave = Math.sin(s * 0.045 + 0.7) * river.widthVariation;
  // Widen gently near start & finish docks
  const endBonus = s < 18 || s > river.length - 22 ? 1.8 : 0;
  return Math.max(5.2, river.baseHalfWidth + wave + endBonus);
}

export function sampleRiverElevation(river: RiverLevelDef, s: number): number {
  // Gentle natural downhill slope plus dramatic 3D waterfall drops
  let y = -s * 0.032;
  for (const wf of river.waterfalls) {
    if (s <= wf.s) continue;
    const t = Math.min(1, (s - wf.s) / Math.max(1, wf.length));
    // Smooth cubic S-drop
    const smooth = t * t * (3 - 2 * t);
    y -= wf.dropHeight * smooth;
  }
  return y;
}

export function sampleRiverSlope(river: RiverLevelDef, s: number): number {
  const eps = 0.6;
  const y0 = sampleRiverElevation(river, Math.max(0, s - eps));
  const y1 = sampleRiverElevation(river, Math.min(river.length, s + eps));
  return (y1 - y0) / (eps * 2);
}

export const ARUNG_RIVERS: RiverLevelDef[] = [
  // -------------------------------------------------------------------------
  // 1. SUNGAI CITARIK — Lembah Hijau (Intro: Batu, Jalur Cabang, Ramp, Kayu)
  // -------------------------------------------------------------------------
  {
    id: 'citarik',
    name: 'Sungai Citarik',
    badge: '🌿 Sungai Citarik',
    difficulty: 'Santai',
    tagline: 'Lembah pinus jernih, ramp lompat 3D, pulau cabang, & batang kayu dobrak!',
    length: 265,
    baseHalfWidth: 7.4,
    widthVariation: 1.1,
    currentMultiplier: 1.0,
    crossCurrentAmp: 0,
    starThresholds: [900, 1750, 2550],
    palette: {
      skyTop: '#29B6F6',
      skyBottom: '#B3E5FC',
      fogColor: 0x9ce2fa,
      waterColor: 0x00b4d8,
      waterDeepColor: 0x0077b6,
      foamColor: 0xe8fbff,
      bankTopColor: 0x4caf50,
      bankWallColor: 0x7c5c43,
      rockColor: 0x7a8594,
      ambientColor: 0xdcf4ff,
      ambientIntensity: 0.85,
      sunColor: 0xfff6dd,
      sunIntensity: 1.25,
      decorTheme: 'pine',
    },
    curve: [
      { amp: 5.5, freq: 0.026, phase: 0 },
      { amp: 2.2, freq: 0.062, phase: 1.1 },
    ],
    waterfalls: [
      { id: 'wf-c1', s: 176, dropHeight: 3.8, length: 9, label: 'Curug Citarik' },
    ],
    checkpoints: [
      { id: 'cp-c1', s: 95, label: 'Pos Jembatan Bambu' },
      { id: 'cp-c2', s: 192, label: 'Pos Curug Hijau' },
    ],
    rocks: [
      { id: 'r-c1', s: 32, offsetX: -2.6, radius: 1.45, height: 1.5, kind: 'boulder' },
      { id: 'r-c2', s: 52, offsetX: 2.8, radius: 1.5, height: 1.6, kind: 'boulder' },
      { id: 'r-c3', s: 74, offsetX: 0, radius: 2.2, height: 2.0, kind: 'island' },
      { id: 'r-c4', s: 112, offsetX: -3.1, radius: 1.4, height: 1.0, kind: 'boulder' },
      { id: 'r-c5', s: 132, offsetX: 2.6, radius: 1.55, height: 1.65, kind: 'boulder' },
      { id: 'r-c6', s: 156, offsetX: -1.6, radius: 1.35, height: 0.95, kind: 'boulder' },
      { id: 'r-c7', s: 205, offsetX: 0.2, radius: 2.15, height: 2.1, kind: 'island' },
      { id: 'r-c8', s: 230, offsetX: -2.8, radius: 1.4, height: 1.5, kind: 'boulder' },
      { id: 'r-c9', s: 244, offsetX: 2.4, radius: 1.35, height: 1.0, kind: 'boulder' },
    ],
    logs: [
      { id: 'l-c1', s: 86, offsetX: 2.2, width: 4.0, breakable: true },
      { id: 'l-c2', s: 146, offsetX: -2.0, width: 4.2, breakable: true },
      { id: 'l-c3', s: 220, offsetX: 1.2, width: 4.5, breakable: true },
    ],
    whirlpools: [
      { id: 'w-c1', s: 122, offsetX: 2.4, radius: 2.7, spinDir: 1, pullStrength: 4.2 },
    ],
    ramps: [
      { id: 'rm-c1', s: 44, offsetX: -1.8, width: 3.6, boostY: 9.2, boostFwd: 5.0 },
      { id: 'rm-c2', s: 106, offsetX: 2.1, width: 3.6, boostY: 9.5, boostFwd: 5.2 },
      { id: 'rm-c3', s: 169, offsetX: 0, width: 4.2, boostY: 10.0, boostFwd: 5.8 },
      { id: 'rm-c4', s: 236, offsetX: 0.2, width: 3.8, boostY: 9.4, boostFwd: 5.2 },
    ],
    crocs: [],
    geysers: [],
    gates: [],
    treasures: [
      { id: 't-c1', s: 24, offsetX: 1.8, altitude: 0, kind: 'coin', points: 100 },
      { id: 't-c2', s: 49, offsetX: -1.8, altitude: 2.4, kind: 'chest', points: 240 },
      { id: 't-c3', s: 74, offsetX: 3.9, altitude: 0, kind: 'chest', points: 220 },
      { id: 't-c4', s: 112, offsetX: 2.1, altitude: 2.4, kind: 'coin', points: 120 },
      { id: 't-c5', s: 138, offsetX: -2.4, altitude: 0, kind: 'coin', points: 100 },
      { id: 't-c6', s: 175, offsetX: 0, altitude: 2.7, kind: 'crown', points: 360 },
      { id: 't-c7', s: 205, offsetX: -4.0, altitude: 0, kind: 'chest', points: 240 },
      { id: 't-c8', s: 242, offsetX: 0.2, altitude: 2.4, kind: 'crown', points: 350 },
    ],
  },

  // -------------------------------------------------------------------------
  // 2. RAWA BUAYA — Hutan Bakau Senja (Buaya Patroli & Pusaran Air!)
  // -------------------------------------------------------------------------
  {
    id: 'rawa',
    name: 'Rawa Buaya',
    badge: '🐊 Rawa Buaya',
    difficulty: 'Menantang',
    tagline: 'Hutan bakau senja! Usir buaya berpatroli pakai dayung & lawan pusaran air.',
    length: 285,
    baseHalfWidth: 7.2,
    widthVariation: 1.2,
    currentMultiplier: 1.06,
    crossCurrentAmp: 1.2,
    starThresholds: [1050, 1950, 2850],
    palette: {
      skyTop: '#FF8A5B',
      skyBottom: '#FFD29D',
      fogColor: 0xe6b98a,
      waterColor: 0x1b998b,
      waterDeepColor: 0x0f5c54,
      foamColor: 0xdffbf2,
      bankTopColor: 0x3b6e3c,
      bankWallColor: 0x4b3b2b,
      rockColor: 0x5c665f,
      ambientColor: 0xffe4c4,
      ambientIntensity: 0.8,
      sunColor: 0xffb36b,
      sunIntensity: 1.25,
      decorTheme: 'mangrove',
    },
    curve: [
      { amp: 6.4, freq: 0.029, phase: 0.5 },
      { amp: 2.5, freq: 0.068, phase: 2.2 },
    ],
    waterfalls: [
      { id: 'wf-r1', s: 196, dropHeight: 4.2, length: 9, label: 'Jeram Bakau' },
    ],
    checkpoints: [
      { id: 'cp-r1', s: 100, label: 'Pos Dermaga Rawa' },
      { id: 'cp-r2', s: 210, label: 'Pos Sarang Buaya' },
    ],
    rocks: [
      { id: 'r-r1', s: 36, offsetX: 2.6, radius: 1.5, height: 1.6, kind: 'boulder' },
      { id: 'r-r2', s: 78, offsetX: -2.4, radius: 1.4, height: 1.0, kind: 'boulder' },
      { id: 'r-r3', s: 118, offsetX: 0, radius: 2.1, height: 1.9, kind: 'island' },
      { id: 'r-r4', s: 162, offsetX: 3.0, radius: 1.45, height: 1.6, kind: 'boulder' },
      { id: 'r-r5', s: 224, offsetX: -2.6, radius: 1.5, height: 1.5, kind: 'boulder' },
      { id: 'r-r6', s: 254, offsetX: 2.0, radius: 1.35, height: 1.0, kind: 'boulder' },
    ],
    logs: [
      { id: 'l-r1', s: 66, offsetX: 1.8, width: 4.2, breakable: true },
      { id: 'l-r2', s: 152, offsetX: -1.8, width: 4.4, breakable: true },
      { id: 'l-r3', s: 242, offsetX: -0.5, width: 4.6, breakable: true },
    ],
    whirlpools: [
      { id: 'w-r1', s: 56, offsetX: -2.2, radius: 3.1, spinDir: 1, pullStrength: 5.5 },
      { id: 'w-r2', s: 142, offsetX: 2.1, radius: 3.3, spinDir: -1, pullStrength: 5.8 },
      { id: 'w-r3', s: 234, offsetX: 2.3, radius: 3.2, spinDir: 1, pullStrength: 6.0 },
    ],
    ramps: [
      { id: 'rm-r1', s: 90, offsetX: 0, width: 3.8, boostY: 9.6, boostFwd: 5.2 },
      { id: 'rm-r2', s: 189, offsetX: -0.6, width: 4.0, boostY: 10.2, boostFwd: 5.6 },
      { id: 'rm-r3', s: 260, offsetX: -1.6, width: 3.6, boostY: 9.5, boostFwd: 5.2 },
    ],
    crocs: [
      { id: 'c-r1', s: 44, offsetX: 0, patrolSpan: 3.8, speed: 2.2, phase: 0 },
      { id: 'c-r2', s: 108, offsetX: -0.5, patrolSpan: 4.2, speed: 2.6, phase: 1.4 },
      { id: 'c-r3', s: 174, offsetX: 0.4, patrolSpan: 4.1, speed: 2.8, phase: 2.6 },
      { id: 'c-r4', s: 218, offsetX: 0.2, patrolSpan: 4.3, speed: 3.0, phase: 0.8 },
      { id: 'c-r5', s: 250, offsetX: -0.4, patrolSpan: 3.8, speed: 3.1, phase: 1.9 },
    ],
    geysers: [],
    gates: [],
    treasures: [
      { id: 't-r1', s: 30, offsetX: -2.2, altitude: 0, kind: 'coin', points: 110 },
      { id: 't-r2', s: 56, offsetX: -2.2, altitude: 0, kind: 'chest', points: 250 },
      { id: 't-r3', s: 96, offsetX: 0, altitude: 2.5, kind: 'crown', points: 350 },
      { id: 't-r4', s: 118, offsetX: 3.8, altitude: 0, kind: 'chest', points: 250 },
      { id: 't-r5', s: 164, offsetX: -2.4, altitude: 0, kind: 'coin', points: 120 },
      { id: 't-r6', s: 195, offsetX: -0.6, altitude: 2.8, kind: 'crown', points: 380 },
      { id: 't-r7', s: 234, offsetX: 2.3, altitude: 0, kind: 'chest', points: 260 },
      { id: 't-r8', s: 266, offsetX: -1.6, altitude: 2.4, kind: 'crown', points: 380 },
    ],
  },

  // -------------------------------------------------------------------------
  // 3. NGARAI LAHAR — Tebing Vulkanik (Geyser Air Panas & Arus Silang!)
  // -------------------------------------------------------------------------
  {
    id: 'lahar',
    name: 'Ngarai Lahar',
    badge: '🌋 Ngarai Lahar',
    difficulty: 'Rusuh',
    tagline: 'Ngarai vulkanik penuh geyser air panas berkala, arus menyamping, & batu terjal!',
    length: 300,
    baseHalfWidth: 6.7,
    widthVariation: 1.0,
    currentMultiplier: 1.15,
    crossCurrentAmp: 2.6,
    starThresholds: [1150, 2100, 3050],
    palette: {
      skyTop: '#2B1124',
      skyBottom: '#D64933',
      fogColor: 0x6b2824,
      waterColor: 0x168aad,
      waterDeepColor: 0x184e77,
      foamColor: 0xffd6a5,
      bankTopColor: 0x43353a,
      bankWallColor: 0x2a1f24,
      rockColor: 0x3b2c32,
      ambientColor: 0xffb48a,
      ambientIntensity: 0.72,
      sunColor: 0xff6b35,
      sunIntensity: 1.35,
      decorTheme: 'volcano',
    },
    curve: [
      { amp: 7.2, freq: 0.031, phase: 0.9 },
      { amp: 3.1, freq: 0.072, phase: 0.2 },
    ],
    waterfalls: [
      { id: 'wf-l1', s: 128, dropHeight: 4.5, length: 9, label: 'Terjun Kaldera' },
      { id: 'wf-l2', s: 232, dropHeight: 5.0, length: 10, label: 'Jurang Magma' },
    ],
    checkpoints: [
      { id: 'cp-l1', s: 105, label: 'Pos Batu Basalt' },
      { id: 'cp-l2', s: 208, label: 'Pos Kawah Panas' },
    ],
    rocks: [
      { id: 'r-l1', s: 32, offsetX: -2.1, radius: 1.5, height: 1.8, kind: 'pillar' },
      { id: 'r-l2', s: 64, offsetX: 2.2, radius: 1.55, height: 1.8, kind: 'pillar' },
      { id: 'r-l3', s: 90, offsetX: 0, radius: 2.0, height: 2.2, kind: 'island' },
      { id: 'r-l4', s: 152, offsetX: -2.4, radius: 1.5, height: 1.0, kind: 'boulder' },
      { id: 'r-l5', s: 184, offsetX: 2.5, radius: 1.6, height: 1.9, kind: 'pillar' },
      { id: 'r-l6', s: 254, offsetX: -1.8, radius: 1.5, height: 1.8, kind: 'pillar' },
      { id: 'r-l7', s: 274, offsetX: 1.9, radius: 1.4, height: 1.0, kind: 'boulder' },
    ],
    logs: [
      { id: 'l-l1', s: 78, offsetX: -1.8, width: 4.0, breakable: true },
      { id: 'l-l2', s: 196, offsetX: 0.6, width: 4.4, breakable: true },
    ],
    whirlpools: [
      { id: 'w-l1', s: 168, offsetX: -1.8, radius: 3.1, spinDir: -1, pullStrength: 6.2 },
      { id: 'w-l2', s: 266, offsetX: -0.6, radius: 3.0, spinDir: 1, pullStrength: 6.4 },
    ],
    ramps: [
      { id: 'rm-l1', s: 52, offsetX: -1.5, width: 3.5, boostY: 9.8, boostFwd: 5.5 },
      { id: 'rm-l2', s: 121, offsetX: 0, width: 4.0, boostY: 10.4, boostFwd: 5.8 },
      { id: 'rm-l3', s: 225, offsetX: 0.5, width: 4.0, boostY: 10.6, boostFwd: 6.0 },
    ],
    crocs: [
      { id: 'c-l1', s: 146, offsetX: 1.0, patrolSpan: 3.5, speed: 2.7, phase: 0.6 },
    ],
    geysers: [
      { id: 'g-l1', s: 42, offsetX: 1.4, radius: 2.2, periodSec: 4.2, activeSec: 1.5, phaseSec: 0 },
      { id: 'g-l2', s: 74, offsetX: 2.0, radius: 2.3, periodSec: 3.8, activeSec: 1.5, phaseSec: 1.3 },
      { id: 'g-l3', s: 114, offsetX: -2.0, radius: 2.2, periodSec: 4.0, activeSec: 1.6, phaseSec: 2.0 },
      { id: 'g-l4', s: 160, offsetX: 1.8, radius: 2.4, periodSec: 3.6, activeSec: 1.5, phaseSec: 0.7 },
      { id: 'g-l5', s: 190, offsetX: -1.6, radius: 2.4, periodSec: 3.6, activeSec: 1.5, phaseSec: 2.2 },
      { id: 'g-l6', s: 248, offsetX: 1.6, radius: 2.4, periodSec: 3.4, activeSec: 1.5, phaseSec: 1.1 },
    ],
    gates: [],
    treasures: [
      { id: 't-l1', s: 57, offsetX: -1.5, altitude: 2.5, kind: 'chest', points: 260 },
      { id: 't-l2', s: 90, offsetX: -3.5, altitude: 0, kind: 'chest', points: 260 },
      { id: 't-l3', s: 127, offsetX: 0, altitude: 2.9, kind: 'crown', points: 400 },
      { id: 't-l4', s: 168, offsetX: -1.8, altitude: 0, kind: 'chest', points: 280 },
      { id: 't-l5', s: 202, offsetX: 1.8, altitude: 0, kind: 'coin', points: 130 },
      { id: 't-l6', s: 231, offsetX: 0.5, altitude: 3.0, kind: 'crown', points: 420 },
      { id: 't-l7', s: 279, offsetX: -1.2, altitude: 0, kind: 'crown', points: 400 },
    ],
  },

  // -------------------------------------------------------------------------
  // 4. SUNGAI LAMPION — Pasar Terapung Malam (Gerbang Pintu Air & Lampion!)
  // -------------------------------------------------------------------------
  {
    id: 'lampion',
    name: 'Sungai Lampion',
    badge: '🏮 Sungai Lampion',
    difficulty: 'Cepat',
    tagline: 'Pasar terapung malam berkilau! Terobos pintu air buka-tutup & sabet lampion emas.',
    length: 315,
    baseHalfWidth: 7.3,
    widthVariation: 1.0,
    currentMultiplier: 1.2,
    crossCurrentAmp: 1.8,
    starThresholds: [1250, 2250, 3250],
    palette: {
      skyTop: '#0B132B',
      skyBottom: '#1C2541',
      fogColor: 0x16213e,
      waterColor: 0x0f7699,
      waterDeepColor: 0x0a3d5c,
      foamColor: 0xffe8a3,
      bankTopColor: 0x2d4a3e,
      bankWallColor: 0x402a1d,
      rockColor: 0x4a5568,
      ambientColor: 0x8ea8e6,
      ambientIntensity: 0.78,
      sunColor: 0xffc857,
      sunIntensity: 1.2,
      decorTheme: 'lantern',
    },
    curve: [
      { amp: 6.0, freq: 0.028, phase: 1.4 },
      { amp: 2.6, freq: 0.065, phase: 0.4 },
    ],
    waterfalls: [
      { id: 'wf-lp1', s: 214, dropHeight: 4.4, length: 9, label: 'Bendungan Lampion' },
    ],
    checkpoints: [
      { id: 'cp-lp1', s: 112, label: 'Pos Dermaga Lampion' },
      { id: 'cp-lp2', s: 228, label: 'Pos Jembatan Naga' },
    ],
    rocks: [
      { id: 'r-lp1', s: 38, offsetX: -2.8, radius: 1.4, height: 1.5, kind: 'boulder' },
      { id: 'r-lp2', s: 94, offsetX: 0, radius: 2.1, height: 2.0, kind: 'island' },
      { id: 'r-lp3', s: 158, offsetX: 2.9, radius: 1.45, height: 1.5, kind: 'boulder' },
      { id: 'r-lp4', s: 244, offsetX: -2.4, radius: 1.5, height: 1.1, kind: 'boulder' },
      { id: 'r-lp5', s: 280, offsetX: 2.2, radius: 1.5, height: 1.6, kind: 'boulder' },
    ],
    logs: [
      { id: 'l-lp1', s: 80, offsetX: 2.0, width: 4.1, breakable: true },
      { id: 'l-lp2', s: 192, offsetX: -1.5, width: 4.4, breakable: true },
      { id: 'l-lp3', s: 268, offsetX: 0.4, width: 4.5, breakable: true },
    ],
    whirlpools: [
      { id: 'w-lp1', s: 132, offsetX: -2.4, radius: 3.1, spinDir: 1, pullStrength: 5.8 },
      { id: 'w-lp2', s: 256, offsetX: 2.2, radius: 3.2, spinDir: -1, pullStrength: 6.2 },
    ],
    ramps: [
      { id: 'rm-lp1', s: 64, offsetX: -1.8, width: 3.8, boostY: 9.8, boostFwd: 5.5 },
      { id: 'rm-lp2', s: 174, offsetX: 0.4, width: 3.8, boostY: 10.0, boostFwd: 5.8 },
      { id: 'rm-lp3', s: 207, offsetX: 0, width: 4.2, boostY: 10.4, boostFwd: 6.0 },
      { id: 'rm-lp4', s: 290, offsetX: -0.8, width: 3.8, boostY: 9.8, boostFwd: 5.6 },
    ],
    crocs: [
      { id: 'c-lp1', s: 146, offsetX: 0, patrolSpan: 4.0, speed: 2.6, phase: 1.0 },
      { id: 'c-lp2', s: 274, offsetX: -0.5, patrolSpan: 3.8, speed: 2.9, phase: 2.1 },
    ],
    geysers: [
      { id: 'g-lp1', s: 184, offsetX: 2.1, radius: 2.2, periodSec: 3.8, activeSec: 1.4, phaseSec: 0.5 },
    ],
    gates: [
      { id: 'gt-lp1', s: 52, gapOffsetX: 2.2, periodSec: 5.2, phaseSec: 0, kind: 'bamboo' },
      { id: 'gt-lp2', s: 122, gapOffsetX: -2.3, periodSec: 4.8, phaseSec: 1.4, kind: 'sluice' },
      { id: 'gt-lp3', s: 166, gapOffsetX: 2.1, periodSec: 4.6, phaseSec: 2.2, kind: 'bamboo' },
      { id: 'gt-lp4', s: 238, gapOffsetX: -2.0, periodSec: 4.4, phaseSec: 0.8, kind: 'sluice' },
      { id: 'gt-lp5', s: 286, gapOffsetX: 1.8, periodSec: 4.2, phaseSec: 1.9, kind: 'bamboo' },
    ],
    treasures: [
      { id: 't-lp1', s: 52, offsetX: 2.2, altitude: 0, kind: 'coin', points: 130 },
      { id: 't-lp2', s: 70, offsetX: -1.8, altitude: 2.5, kind: 'chest', points: 280 },
      { id: 't-lp3', s: 94, offsetX: 3.8, altitude: 0, kind: 'chest', points: 260 },
      { id: 't-lp4', s: 122, offsetX: -2.3, altitude: 0, kind: 'coin', points: 140 },
      { id: 't-lp5', s: 180, offsetX: 0.4, altitude: 2.6, kind: 'crown', points: 400 },
      { id: 't-lp6', s: 213, offsetX: 0, altitude: 2.9, kind: 'crown', points: 430 },
      { id: 't-lp7', s: 256, offsetX: 2.2, altitude: 0, kind: 'chest', points: 280 },
      { id: 't-lp8', s: 296, offsetX: -0.8, altitude: 2.5, kind: 'crown', points: 420 },
    ],
  },

  // -------------------------------------------------------------------------
  // 5. AIR TERJUN NUSANTARA — Puncak Badai Pelangi (3 Air Terjun & Semua Hazard!)
  // -------------------------------------------------------------------------
  {
    id: 'nusantara',
    name: 'Air Terjun Nusantara',
    badge: '⛈️ Air Terjun Nusantara',
    difficulty: 'Ekstrem',
    tagline: '3 tingkat air terjun raksasa! Gabungan pusaran, buaya, geyser, & pintu air badai!',
    length: 345,
    baseHalfWidth: 6.9,
    widthVariation: 1.2,
    currentMultiplier: 1.26,
    crossCurrentAmp: 2.8,
    starThresholds: [1450, 2550, 3700],
    palette: {
      skyTop: '#1A2A6C',
      skyBottom: '#6DD5FA',
      fogColor: 0x4b79a1,
      waterColor: 0x00a8e8,
      waterDeepColor: 0x003459,
      foamColor: 0xffffff,
      bankTopColor: 0x2f855a,
      bankWallColor: 0x3b4252,
      rockColor: 0x4c566a,
      ambientColor: 0xc2e2ff,
      ambientIntensity: 0.82,
      sunColor: 0xfff0b5,
      sunIntensity: 1.3,
      decorTheme: 'storm',
    },
    curve: [
      { amp: 7.5, freq: 0.029, phase: 0.3 },
      { amp: 3.0, freq: 0.069, phase: 1.8 },
    ],
    waterfalls: [
      { id: 'wf-n1', s: 94, dropHeight: 4.8, length: 9, label: 'Air Terjun Tingkat 1' },
      { id: 'wf-n2', s: 198, dropHeight: 5.5, length: 10, label: 'Air Terjun Tingkat 2' },
      { id: 'wf-n3', s: 292, dropHeight: 6.2, length: 11, label: 'Air Terjun Nusantara' },
    ],
    checkpoints: [
      { id: 'cp-n1', s: 112, label: 'Pos Pelangi Pertama' },
      { id: 'cp-n2', s: 218, label: 'Pos Tebing Badai' },
    ],
    rocks: [
      { id: 'r-n1', s: 34, offsetX: -2.2, radius: 1.45, height: 1.6, kind: 'boulder' },
      { id: 'r-n2', s: 68, offsetX: 2.4, radius: 1.5, height: 1.7, kind: 'pillar' },
      { id: 'r-n3', s: 136, offsetX: 0, radius: 2.1, height: 2.2, kind: 'island' },
      { id: 'r-n4', s: 174, offsetX: -2.5, radius: 1.45, height: 1.0, kind: 'boulder' },
      { id: 'r-n5', s: 244, offsetX: 2.4, radius: 1.55, height: 1.8, kind: 'pillar' },
      { id: 'r-n6', s: 274, offsetX: -2.2, radius: 1.4, height: 1.0, kind: 'boulder' },
      { id: 'r-n7', s: 320, offsetX: 0.3, radius: 1.9, height: 1.9, kind: 'island' },
    ],
    logs: [
      { id: 'l-n1', s: 56, offsetX: 1.6, width: 4.3, breakable: true },
      { id: 'l-n2', s: 162, offsetX: -1.4, width: 4.5, breakable: true },
      { id: 'l-n3', s: 266, offsetX: 1.0, width: 4.6, breakable: true },
    ],
    whirlpools: [
      { id: 'w-n1', s: 78, offsetX: -2.1, radius: 3.1, spinDir: 1, pullStrength: 6.2 },
      { id: 'w-n2', s: 180, offsetX: 2.2, radius: 3.3, spinDir: -1, pullStrength: 6.6 },
      { id: 'w-n3', s: 258, offsetX: -2.0, radius: 3.2, spinDir: 1, pullStrength: 6.8 },
    ],
    ramps: [
      { id: 'rm-n1', s: 87, offsetX: 0, width: 4.2, boostY: 10.6, boostFwd: 6.0 },
      { id: 'rm-n2', s: 191, offsetX: -0.4, width: 4.2, boostY: 11.0, boostFwd: 6.2 },
      { id: 'rm-n3', s: 285, offsetX: 0.2, width: 4.4, boostY: 11.4, boostFwd: 6.6 },
    ],
    crocs: [
      { id: 'c-n1', s: 46, offsetX: 0.2, patrolSpan: 4.0, speed: 2.6, phase: 0.3 },
      { id: 'c-n2', s: 150, offsetX: -0.3, patrolSpan: 4.2, speed: 3.0, phase: 1.5 },
      { id: 'c-n3', s: 234, offsetX: 0.4, patrolSpan: 4.3, speed: 3.2, phase: 2.3 },
    ],
    geysers: [
      { id: 'g-n1', s: 62, offsetX: -2.0, radius: 2.3, periodSec: 3.8, activeSec: 1.5, phaseSec: 0 },
      { id: 'g-n2', s: 168, offsetX: 2.0, radius: 2.3, periodSec: 3.6, activeSec: 1.5, phaseSec: 1.2 },
      { id: 'g-n3', s: 250, offsetX: -1.6, radius: 2.4, periodSec: 3.4, activeSec: 1.5, phaseSec: 0.7 },
    ],
    gates: [
      { id: 'gt-n1', s: 124, gapOffsetX: 2.2, periodSec: 4.5, phaseSec: 0.4, kind: 'sluice' },
      { id: 'gt-n2', s: 226, gapOffsetX: -2.1, periodSec: 4.2, phaseSec: 1.6, kind: 'bamboo' },
      { id: 'gt-n3', s: 310, gapOffsetX: 2.0, periodSec: 4.0, phaseSec: 0.9, kind: 'sluice' },
    ],
    treasures: [
      { id: 't-n1', s: 40, offsetX: 2.0, altitude: 0, kind: 'coin', points: 130 },
      { id: 't-n2', s: 93, offsetX: 0, altitude: 2.8, kind: 'crown', points: 420 },
      { id: 't-n3', s: 136, offsetX: -3.7, altitude: 0, kind: 'chest', points: 300 },
      { id: 't-n4', s: 197, offsetX: -0.4, altitude: 3.0, kind: 'crown', points: 460 },
      { id: 't-n5', s: 244, offsetX: -2.4, altitude: 0, kind: 'chest', points: 300 },
      { id: 't-n6', s: 291, offsetX: 0.2, altitude: 3.2, kind: 'crown', points: 520 },
      { id: 't-n7', s: 320, offsetX: 3.7, altitude: 0, kind: 'crown', points: 450 },
    ],
  },
];

export function getArungRiver(id: RiverId): RiverLevelDef {
  return ARUNG_RIVERS.find((r) => r.id === id) ?? ARUNG_RIVERS[0]!;
}
