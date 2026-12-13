import type { MortirArenaId } from './config';

export interface MortirCrateDef {
  id: string;
  x: number;
  z: number;
  size: number;
}

export interface MortirArenaDef {
  id: MortirArenaId;
  name: string;
  emoji: string;
  subtitle: string;
  mechanicSummary: string;
  halfWidth: number;
  halfDepth: number;
  shape: 'rect' | 'octagon';
  hasEdgeVoid: boolean;
  gravityScale: number;
  hasLaser: boolean;
  dualLaserFromWave: number;
  laserStartWave: number;
  hasRollingBalls: boolean;
  hasLavaCraters: boolean;
  windForceX: number;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  floorColor: string;
  floorAccent: string;
  borderColor: string;
  ambientLight: string;
  sunLight: string;
  crates: MortirCrateDef[];
}

export const MORTIR_ARENAS: ReadonlyArray<MortirArenaDef> = [
  {
    id: 'benteng',
    name: 'Benteng Meriam',
    emoji: '🏰',
    subtitle: 'Meriam keliling, peti hancur, & laser pusat',
    mechanicSummary: 'Hindari lingkaran merah mortir, lompati laser sapu pusat, & sikut teman ke zona ledakan!',
    halfWidth: 10.2,
    halfDepth: 7.6,
    shape: 'rect',
    hasEdgeVoid: false,
    gravityScale: 1,
    hasLaser: true,
    laserStartWave: 2,
    dualLaserFromWave: 4,
    hasRollingBalls: false,
    hasLavaCraters: false,
    windForceX: 0,
    skyTop: '#2E1F47',
    skyBottom: '#E07A5F',
    fogColor: '#7A4252',
    floorColor: '#D6C7B2',
    floorAccent: '#C0AE95',
    borderColor: '#7C5336',
    ambientLight: '#FFE4C4',
    sunLight: '#FFD166',
    crates: [
      { id: 'c1', x: -4.2, z: -2.6, size: 1.15 },
      { id: 'c2', x: 4.2, z: -2.6, size: 1.15 },
      { id: 'c3', x: -4.2, z: 2.6, size: 1.15 },
      { id: 'c4', x: 4.2, z: 2.6, size: 1.15 },
    ],
  },
  {
    id: 'kapal',
    name: 'Kapal Induk Badai',
    emoji: '🚢',
    subtitle: 'Bola meriam menggelinding & karpet bom',
    mechanicSummary: 'Lompati bola meriam besi yang menggelinding melintasi dek & hindari hujan bom barisan!',
    halfWidth: 11.2,
    halfDepth: 7.2,
    shape: 'rect',
    hasEdgeVoid: true,
    gravityScale: 1,
    hasLaser: false,
    laserStartWave: 99,
    dualLaserFromWave: 99,
    hasRollingBalls: true,
    hasLavaCraters: false,
    windForceX: 1.4,
    skyTop: '#0F172A',
    skyBottom: '#1E3A5F',
    fogColor: '#162A45',
    floorColor: '#475569',
    floorAccent: '#334155',
    borderColor: '#F59E0B',
    ambientLight: '#CBD5E1',
    sunLight: '#93C5FD',
    crates: [
      { id: 'k1', x: -5.5, z: 0, size: 1.2 },
      { id: 'k2', x: 5.5, z: 0, size: 1.2 },
    ],
  },
  {
    id: 'kawah',
    name: 'Kawah Gunung Berapi',
    emoji: '🌋',
    subtitle: 'Ledakan mortir membakar kawah lava sementara',
    mechanicSummary: 'Tiap ledakan mortir melelehkan kawah lava menyala! Lompati lubang lava & jangan terlempar keluar!',
    halfWidth: 9.8,
    halfDepth: 7.6,
    shape: 'octagon',
    hasEdgeVoid: true,
    gravityScale: 1,
    hasLaser: true,
    laserStartWave: 3,
    dualLaserFromWave: 99,
    hasRollingBalls: false,
    hasLavaCraters: true,
    windForceX: 0,
    skyTop: '#240B0C',
    skyBottom: '#7C2D12',
    fogColor: '#451513',
    floorColor: '#57534E',
    floorAccent: '#44403C',
    borderColor: '#EA580C',
    ambientLight: '#FDBA74',
    sunLight: '#FDE68A',
    crates: [],
  },
  {
    id: 'stasiun',
    name: 'Stasiun Orbital',
    emoji: '🛸',
    subtitle: 'Gravitasi ringan, laser ganda, & mortir sniper',
    mechanicSummary: 'Gravitasi ringan bikin lompatan super tinggi! Lompati laser silang ganda & hindari kunci sniper!',
    halfWidth: 10.4,
    halfDepth: 7.8,
    shape: 'octagon',
    hasEdgeVoid: true,
    gravityScale: 0.72,
    hasLaser: true,
    laserStartWave: 1,
    dualLaserFromWave: 2,
    hasRollingBalls: false,
    hasLavaCraters: false,
    windForceX: 0,
    skyTop: '#070B1E',
    skyBottom: '#1B1A4B',
    fogColor: '#101433',
    floorColor: '#252B4D',
    floorAccent: '#333C6B',
    borderColor: '#38BDF8',
    ambientLight: '#C7D2FE',
    sunLight: '#7DD3FC',
    crates: [
      { id: 's1', x: 0, z: -4.2, size: 1.1 },
      { id: 's2', x: 0, z: 4.2, size: 1.1 },
    ],
  },
];

export function getMortirArena(id: MortirArenaId): MortirArenaDef {
  return MORTIR_ARENAS.find((a) => a.id === id) ?? MORTIR_ARENAS[0]!;
}
