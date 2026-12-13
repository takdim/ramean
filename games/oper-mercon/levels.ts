import type { OperArenaId } from './config';

export interface OperPillarDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  color: string;
}

export interface OperBouncePadDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  boostY: number;
  boostOutward: number;
}

export interface OperConveyorDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  pushX: number;
  pushZ: number;
}

export interface OperPortalPairDef {
  id: string;
  color: string;
  a: { x: number; z: number };
  b: { x: number; z: number };
  radius: number;
}

export interface OperWindBlowerDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  forceX: number;
  forceZ: number;
  periodSec: number;
  phaseOffset: number;
}

export interface OperHazardPitDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
}

export interface OperArenaDef {
  id: OperArenaId;
  name: string;
  emoji: string;
  subtitle: string;
  mechanicSummary: string;
  halfWidth: number;
  halfDepth: number;
  shape: 'rect' | 'octagon';
  hasEdgeVoid: boolean;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  floorColor: string;
  floorAccent: string;
  borderColor: string;
  ambientLight: string;
  sunLight: string;
  pillars: OperPillarDef[];
  bouncePads: OperBouncePadDef[];
  conveyors: OperConveyorDef[];
  portals: OperPortalPairDef[];
  windBlowers: OperWindBlowerDef[];
  hazardPits: OperHazardPitDef[];
}

export const OPER_ARENAS: ReadonlyArray<OperArenaDef> = [
  {
    id: 'alun',
    name: 'Alun-Alun Pasar Malam',
    emoji: '🏮',
    subtitle: 'Trampolin sudut & pilar lampion',
    mechanicSummary: 'Gunakan 4 trampolin sudut untuk kabur melambung atau kejar target lewat udara!',
    halfWidth: 10.5,
    halfDepth: 7.8,
    shape: 'rect',
    hasEdgeVoid: false,
    skyTop: '#16113A',
    skyBottom: '#3B1E54',
    fogColor: '#251747',
    floorColor: '#EADBC8',
    floorAccent: '#D7C0A1',
    borderColor: '#FF6B4A',
    ambientLight: '#FFE6C7',
    sunLight: '#FFD27D',
    pillars: [
      { id: 'center', x: 0, z: 0, radius: 1.45, height: 1.6, color: '#D9483B' },
      { id: 'p-nw', x: -4.8, z: -2.9, radius: 0.85, height: 2.1, color: '#F4A261' },
      { id: 'p-ne', x: 4.8, z: -2.9, radius: 0.85, height: 2.1, color: '#F4A261' },
      { id: 'p-sw', x: -4.8, z: 2.9, radius: 0.85, height: 2.1, color: '#F4A261' },
      { id: 'p-se', x: 4.8, z: 2.9, radius: 0.85, height: 2.1, color: '#F4A261' },
    ],
    bouncePads: [
      { id: 'b-nw', x: -8.3, z: -5.6, radius: 1.25, boostY: 13.4, boostOutward: 6.8 },
      { id: 'b-ne', x: 8.3, z: -5.6, radius: 1.25, boostY: 13.4, boostOutward: 6.8 },
      { id: 'b-sw', x: -8.3, z: 5.6, radius: 1.25, boostY: 13.4, boostOutward: 6.8 },
      { id: 'b-se', x: 8.3, z: 5.6, radius: 1.25, boostY: 13.4, boostOutward: 6.8 },
    ],
    conveyors: [],
    portals: [],
    windBlowers: [],
    hazardPits: [],
  },
  {
    id: 'gudang',
    name: 'Gudang Petasan',
    emoji: '🚂',
    subtitle: '4 ban berjalan super ngebut',
    mechanicSummary: 'Manfaatkan 4 ban berjalan cepat untuk menyalip atau mengecoh pemegang mercon!',
    halfWidth: 11.2,
    halfDepth: 8.0,
    shape: 'rect',
    hasEdgeVoid: false,
    skyTop: '#1E242B',
    skyBottom: '#394652',
    fogColor: '#2A343E',
    floorColor: '#CBD5E1',
    floorAccent: '#94A3B8',
    borderColor: '#F59E0B',
    ambientLight: '#E2E8F0',
    sunLight: '#FFF3C4',
    pillars: [
      { id: 'crate-1', x: -3.2, z: 0, radius: 1.05, height: 1.75, color: '#B45309' },
      { id: 'crate-2', x: 3.2, z: 0, radius: 1.05, height: 1.75, color: '#B45309' },
    ],
    bouncePads: [
      { id: 'b-mid-n', x: 0, z: -5.9, radius: 1.1, boostY: 12.6, boostOutward: 5.0 },
      { id: 'b-mid-s', x: 0, z: 5.9, radius: 1.1, boostY: 12.6, boostOutward: 5.0 },
    ],
    conveyors: [
      { id: 'conv-n', x: 0, z: -3.6, width: 14.4, depth: 2.1, pushX: 5.2, pushZ: 0 },
      { id: 'conv-s', x: 0, z: 3.6, width: 14.4, depth: 2.1, pushX: -5.2, pushZ: 0 },
      { id: 'conv-w', x: -7.8, z: 0, width: 2.1, depth: 8.4, pushX: 0, pushZ: -4.8 },
      { id: 'conv-e', x: 7.8, z: 0, width: 2.1, depth: 8.4, pushX: 0, pushZ: 4.8 },
    ],
    portals: [],
    windBlowers: [],
    hazardPits: [],
  },
  {
    id: 'portal',
    name: 'Taman Portal Neon',
    emoji: '🌀',
    subtitle: '2 pasang portal warp & hembusan kipas',
    mechanicSummary: 'Masuk portal biru/ungu untuk teleport lintas arena & hindari tiupan kipas raksasa!',
    halfWidth: 10.8,
    halfDepth: 8.2,
    shape: 'rect',
    hasEdgeVoid: false,
    skyTop: '#0B1026',
    skyBottom: '#1F1B4D',
    fogColor: '#15153B',
    floorColor: '#2B2F52',
    floorAccent: '#3D4273',
    borderColor: '#38BDF8',
    ambientLight: '#C7D2FE',
    sunLight: '#93C5FD',
    pillars: [
      { id: 'ob-c', x: 0, z: 0, radius: 1.2, height: 2.5, color: '#6366F1' },
      { id: 'ob-n', x: 0, z: -4.6, radius: 0.75, height: 1.9, color: '#22D3EE' },
      { id: 'ob-s', x: 0, z: 4.6, radius: 0.75, height: 1.9, color: '#22D3EE' },
    ],
    bouncePads: [],
    conveyors: [],
    portals: [
      {
        id: 'portal-cyan',
        color: '#22D3EE',
        a: { x: -8.1, z: -5.5 },
        b: { x: 8.1, z: 5.5 },
        radius: 1.15,
      },
      {
        id: 'portal-violet',
        color: '#C084FC',
        a: { x: 8.1, z: -5.5 },
        b: { x: -8.1, z: 5.5 },
        radius: 1.15,
      },
    ],
    windBlowers: [
      {
        id: 'wind-w',
        x: -4.5,
        z: 0,
        width: 4.4,
        depth: 4.8,
        forceX: 0,
        forceZ: 7.4,
        periodSec: 7.5,
        phaseOffset: 0,
      },
      {
        id: 'wind-e',
        x: 4.5,
        z: 0,
        width: 4.4,
        depth: 4.8,
        forceX: 0,
        forceZ: -7.4,
        periodSec: 7.5,
        phaseOffset: 3.75,
      },
    ],
    hazardPits: [],
  },
  {
    id: 'pulau',
    name: 'Pulau Kawah Lava',
    emoji: '🌋',
    subtitle: 'Tepi jurang lava & trampolin pusat',
    mechanicSummary: 'Awas jatuh ke lava di pinggir & lubang lahar! Pakai trampolin tengah untuk lompat jauh!',
    halfWidth: 10.0,
    halfDepth: 7.8,
    shape: 'octagon',
    hasEdgeVoid: true,
    skyTop: '#2B0D0E',
    skyBottom: '#7C2D12',
    fogColor: '#451513',
    floorColor: '#57534E',
    floorAccent: '#44403C',
    borderColor: '#FB923C',
    ambientLight: '#FDBA74',
    sunLight: '#FDE68A',
    pillars: [
      { id: 'rock-w', x: -5.6, z: 0, radius: 0.95, height: 1.9, color: '#292524' },
      { id: 'rock-e', x: 5.6, z: 0, radius: 0.95, height: 1.9, color: '#292524' },
    ],
    bouncePads: [
      { id: 'b-center', x: 0, z: 0, radius: 1.45, boostY: 14.2, boostOutward: 4.5 },
    ],
    conveyors: [],
    portals: [],
    windBlowers: [],
    hazardPits: [
      { id: 'lava-nw', x: -3.2, z: -3.2, width: 2.3, depth: 2.0 },
      { id: 'lava-ne', x: 3.2, z: -3.2, width: 2.3, depth: 2.0 },
      { id: 'lava-sw', x: -3.2, z: 3.2, width: 2.3, depth: 2.0 },
      { id: 'lava-se', x: 3.2, z: 3.2, width: 2.3, depth: 2.0 },
    ],
  },
];

export function getOperArena(id: OperArenaId): OperArenaDef {
  return OPER_ARENAS.find((a) => a.id === id) ?? OPER_ARENAS[0]!;
}
