import type { PindahanStageId } from './config';

export type FurnitureKind =
  | 'kardus'
  | 'tv'
  | 'kursi'
  | 'kipas'
  | 'sofa'
  | 'kulkas'
  | 'mesin_cuci'
  | 'piano'
  | 'brankas';

export interface FurnitureSpawnDef {
  id: string;
  kind: FurnitureKind;
  label: string;
  emoji: string;
  heavy: boolean;
  golden?: boolean;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  points: number;
  colorHex: string;
  accentHex: string;
}

export interface WallBoxDef {
  id: string;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  kind: 'solid' | 'window' | 'sliding_door';
  colorHex?: string;
  /** For sliding_door: linked button id */
  buttonId?: string;
  slideAxis?: 'x' | 'z';
  slideDistance?: number;
}

export interface FloorButtonDef {
  id: string;
  x: number;
  z: number;
  radius: number;
  colorHex: string;
}

export interface ConveyorDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  pushX: number;
  pushZ: number;
}

export interface PestSpawnDef {
  id: string;
  kind: 'kucing' | 'hantu' | 'drone';
  x: number;
  z: number;
  patrolRadius: number;
  speed: number;
}

export interface WindGateDef {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  pushX: number;
  pushZ: number;
  periodSec: number;
  activeRatio: number;
  phaseOffset: number;
}

export interface TruckZoneDef {
  team: 0 | 1;
  label: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  bodyColorHex: string;
  cabSide: 'left' | 'right' | 'top';
}

export interface PindahanStageDef {
  id: PindahanStageId;
  name: string;
  emoji: string;
  badge: string;
  mechanicSummary: string;
  arenaHalfW: number;
  arenaHalfD: number;
  skyTopHex: string;
  skyBottomHex: string;
  fogHex: string;
  grassHex: string;
  floorHex: string;
  floorTileAltHex: string;
  roadHex: string;
  wallHex: string;
  accentHex: string;
  targetDeliveriesCoop: number;
  coopTruck: TruckZoneDef;
  rivalTrucks: [TruckZoneDef, TruckZoneDef];
  playerSpawns: ReadonlyArray<{ x: number; z: number }>;
  walls: ReadonlyArray<WallBoxDef>;
  buttons: ReadonlyArray<FloorButtonDef>;
  conveyors: ReadonlyArray<ConveyorDef>;
  pests: ReadonlyArray<PestSpawnDef>;
  windGates: ReadonlyArray<WindGateDef>;
  furniture: ReadonlyArray<FurnitureSpawnDef>;
}

const SPAWNS_CENTER: ReadonlyArray<{ x: number; z: number }> = [
  { x: -3.2, z: 3.4 },
  { x: 3.2, z: 3.4 },
  { x: -1.6, z: 4.5 },
  { x: 1.6, z: 4.5 },
  { x: -4.4, z: 4.6 },
  { x: 4.4, z: 4.6 },
  { x: -2.2, z: 2.6 },
  { x: 2.2, z: 2.6 },
];

export const PINDAHAN_STAGES: ReadonlyArray<PindahanStageDef> = [
  {
    id: 'rumah',
    name: 'Rumah Cluster Komplek',
    emoji: '🏡',
    badge: '🪟 Kaca Bisa Diterobos',
    mechanicSummary:
      'Lempar barang ringan menembus jendela kaca depan biar hemat jalan, angkat sofa & kulkas berdua ke truk!',
    arenaHalfW: 11.5,
    arenaHalfD: 8.6,
    skyTopHex: '#38BDF8',
    skyBottomHex: '#E0F2FE',
    fogHex: '#CFEFFF',
    grassHex: '#4ADE80',
    floorHex: '#FDE68A',
    floorTileAltHex: '#FCD34D',
    roadHex: '#334155',
    wallHex: '#FFF7ED',
    accentHex: '#EA580C',
    targetDeliveriesCoop: 10,
    coopTruck: {
      team: 0,
      label: 'TRUK PINDAHAN',
      x: 0,
      z: 6.45,
      width: 5.4,
      depth: 2.9,
      bodyColorHex: '#F97316',
      cabSide: 'right',
    },
    rivalTrucks: [
      {
        team: 0,
        label: 'TRUK ORANYE',
        x: -6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#F97316',
        cabSide: 'left',
      },
      {
        team: 1,
        label: 'TRUK BIRU',
        x: 6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#0284C7',
        cabSide: 'right',
      },
    ],
    playerSpawns: SPAWNS_CENTER,
    walls: [
      // Back wall of house
      { id: 'w-back', x: 0, z: -7.2, width: 18.4, height: 2.3, depth: 0.6, kind: 'solid' },
      // Left & right exterior walls
      { id: 'w-left', x: -9.0, z: -2.2, width: 0.6, height: 2.3, depth: 10.2, kind: 'solid' },
      { id: 'w-right', x: 9.0, z: -2.2, width: 0.6, height: 2.3, depth: 10.2, kind: 'solid' },
      // Front wall segments with wide center door and 2 breakable glass windows!
      { id: 'w-front-l', x: -7.6, z: 2.6, width: 3.2, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'win-left', x: -4.4, z: 2.6, width: 3.1, height: 1.9, depth: 0.28, kind: 'window' },
      { id: 'w-front-cl', x: -2.25, z: 2.6, width: 1.2, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'w-front-cr', x: 2.25, z: 2.6, width: 1.2, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'win-right', x: 4.4, z: 2.6, width: 3.1, height: 1.9, depth: 0.28, kind: 'window' },
      { id: 'w-front-r', x: 7.6, z: 2.6, width: 3.2, height: 2.2, depth: 0.55, kind: 'solid' },
      // Interior bedroom divider with doorway gap
      { id: 'w-mid-1', x: -2.6, z: -3.9, width: 0.45, height: 1.9, depth: 3.4, kind: 'solid' },
      { id: 'w-mid-2', x: 3.0, z: -4.2, width: 0.45, height: 1.9, depth: 3.0, kind: 'solid' },
    ],
    buttons: [],
    conveyors: [],
    pests: [],
    windGates: [],
    furniture: [
      { id: 'f1', kind: 'kardus', label: 'Kardus Indomie', emoji: '📦', heavy: false, x: -5.4, z: 0.4, width: 0.95, height: 0.85, depth: 0.95, points: 100, colorHex: '#D97706', accentHex: '#FDE68A' },
      { id: 'f2', kind: 'tv', label: 'TV Ruang Tamu', emoji: '📺', heavy: false, x: 0, z: -0.4, width: 1.2, height: 0.95, depth: 0.65, points: 120, colorHex: '#1E293B', accentHex: '#38BDF8' },
      { id: 'f3', kind: 'kursi', label: 'Kursi Rotan', emoji: '🪑', heavy: false, x: 5.5, z: 0.2, width: 0.9, height: 1.0, depth: 0.9, points: 100, colorHex: '#B45309', accentHex: '#FBBF24' },
      { id: 'f4', kind: 'kipas', label: 'Kipas Angin', emoji: '🌀', heavy: false, x: -6.8, z: -2.2, width: 0.85, height: 1.15, depth: 0.85, points: 110, colorHex: '#0EA5E9', accentHex: '#E0F2FE' },
      { id: 'f5', kind: 'kardus', label: 'Kardus Piring', emoji: '📦', heavy: false, x: 6.4, z: -2.0, width: 0.95, height: 0.85, depth: 0.95, points: 100, colorHex: '#C2410C', accentHex: '#FED7AA' },
      { id: 'f6', kind: 'sofa', label: 'Sofa Ruang Tamu', emoji: '🛋️', heavy: true, x: 0.1, z: -2.8, width: 2.15, height: 1.05, depth: 1.1, points: 220, colorHex: '#DC2626', accentHex: '#FCA5A5' },
      { id: 'f7', kind: 'kulkas', label: 'Kulkas 2 Pintu', emoji: '🧊', heavy: true, x: -6.8, z: -5.5, width: 1.15, height: 1.85, depth: 1.1, points: 240, colorHex: '#E2E8F0', accentHex: '#64748B' },
      { id: 'f8', kind: 'mesin_cuci', label: 'Mesin Cuci', emoji: '🫧', heavy: true, x: 6.8, z: -5.3, width: 1.2, height: 1.25, depth: 1.15, points: 220, colorHex: '#F8FAFC', accentHex: '#38BDF8' },
      { id: 'f9', kind: 'tv', label: 'Monitor Gaming', emoji: '🖥️', heavy: false, x: -1.1, z: -5.5, width: 1.15, height: 0.9, depth: 0.65, points: 130, colorHex: '#312E81', accentHex: '#A855F7' },
      { id: 'f10', kind: 'kursi', label: 'Kursi Gaming', emoji: '💺', heavy: false, x: 1.4, z: -5.4, width: 0.95, height: 1.15, depth: 0.95, points: 120, colorHex: '#EF4444', accentHex: '#111827' },
      { id: 'f11', kind: 'brankas', label: 'Brankas Emas', emoji: '💰', heavy: true, golden: true, x: 0, z: -5.8, width: 1.25, height: 1.25, depth: 1.15, points: 340, colorHex: '#FACC15', accentHex: '#FEF08A' },
      { id: 'f12', kind: 'kardus', label: 'Kardus Sepatu', emoji: '📦', heavy: false, x: -4.2, z: -5.2, width: 0.9, height: 0.85, depth: 0.9, points: 100, colorHex: '#D97706', accentHex: '#FDE68A' },
    ],
  },
  {
    id: 'kosan',
    name: 'Kosan Lorong Sempit',
    emoji: '🏢',
    badge: '🐈 Kucing Oyen & Pintu Geser',
    mechanicSummary:
      'Injak tombol lantai buat buka pagar geser kamar, dan tampar kucing oyen iseng biar tidak menjegal pembawa barang!',
    arenaHalfW: 11.5,
    arenaHalfD: 8.6,
    skyTopHex: '#F59E0B',
    skyBottomHex: '#FEF3C7',
    fogHex: '#FDE68A',
    grassHex: '#65A30D',
    floorHex: '#E5E7EB',
    floorTileAltHex: '#D1D5DB',
    roadHex: '#374151',
    wallHex: '#FEF9C3',
    accentHex: '#D97706',
    targetDeliveriesCoop: 10,
    coopTruck: {
      team: 0,
      label: 'PICKUP KOSAN',
      x: 0,
      z: 6.45,
      width: 5.4,
      depth: 2.9,
      bodyColorHex: '#EAB308',
      cabSide: 'right',
    },
    rivalTrucks: [
      {
        team: 0,
        label: 'PICKUP ORANYE',
        x: -6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#F97316',
        cabSide: 'left',
      },
      {
        team: 1,
        label: 'PICKUP BIRU',
        x: 6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#0284C7',
        cabSide: 'right',
      },
    ],
    playerSpawns: SPAWNS_CENTER,
    walls: [
      { id: 'k-back', x: 0, z: -7.2, width: 18.4, height: 2.3, depth: 0.6, kind: 'solid' },
      { id: 'k-left', x: -9.0, z: -2.2, width: 0.6, height: 2.3, depth: 10.2, kind: 'solid' },
      { id: 'k-right', x: 9.0, z: -2.2, width: 0.6, height: 2.3, depth: 10.2, kind: 'solid' },
      // Front wall with glass windows and center sliding gate controlled by button!
      { id: 'k-front-l', x: -6.9, z: 2.6, width: 4.6, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'k-win-l', x: -3.2, z: 2.6, width: 2.4, height: 1.9, depth: 0.28, kind: 'window' },
      {
        id: 'k-gate',
        x: 0,
        z: 2.6,
        width: 3.4,
        height: 2.1,
        depth: 0.42,
        kind: 'sliding_door',
        buttonId: 'btn-gate',
        slideAxis: 'x',
        slideDistance: 3.3,
        colorHex: '#0EA5E9',
      },
      { id: 'k-win-r', x: 3.2, z: 2.6, width: 2.4, height: 1.9, depth: 0.28, kind: 'window' },
      { id: 'k-front-r', x: 6.9, z: 2.6, width: 4.6, height: 2.2, depth: 0.55, kind: 'solid' },
      // Kosan hallway partition
      { id: 'k-room-l', x: -4.2, z: -2.5, width: 4.2, height: 1.9, depth: 0.45, kind: 'solid' },
      { id: 'k-room-r', x: 4.2, z: -2.5, width: 4.2, height: 1.9, depth: 0.45, kind: 'solid' },
    ],
    buttons: [
      { id: 'btn-gate', x: -1.8, z: 1.0, radius: 0.95, colorHex: '#0EA5E9' },
      { id: 'btn-gate', x: 1.8, z: 3.9, radius: 0.95, colorHex: '#0EA5E9' },
    ],
    conveyors: [],
    pests: [
      { id: 'cat-1', kind: 'kucing', x: -2.4, z: -0.6, patrolRadius: 3.4, speed: 3.5 },
      { id: 'cat-2', kind: 'kucing', x: 3.4, z: -4.6, patrolRadius: 3.2, speed: 3.8 },
    ],
    windGates: [],
    furniture: [
      { id: 'kf1', kind: 'kardus', label: 'Kardus Baju', emoji: '📦', heavy: false, x: -6.4, z: 0.6, width: 0.95, height: 0.85, depth: 0.95, points: 100, colorHex: '#D97706', accentHex: '#FDE68A' },
      { id: 'kf2', kind: 'kipas', label: 'Kipas Kosan', emoji: '🌀', heavy: false, x: 6.4, z: 0.5, width: 0.85, height: 1.15, depth: 0.85, points: 110, colorHex: '#06B6D4', accentHex: '#CFFAFE' },
      { id: 'kf3', kind: 'tv', label: 'TV Tabung', emoji: '📺', heavy: false, x: 0.1, z: -0.8, width: 1.15, height: 0.95, depth: 0.7, points: 120, colorHex: '#334155', accentHex: '#FACC15' },
      { id: 'kf4', kind: 'kursi', label: 'Kursi Belajar', emoji: '🪑', heavy: false, x: -6.6, z: -5.2, width: 0.9, height: 1.0, depth: 0.9, points: 100, colorHex: '#9333EA', accentHex: '#E9D5FF' },
      { id: 'kf5', kind: 'kardus', label: 'Kardus Skripsi', emoji: '📦', heavy: false, x: 6.8, z: -5.1, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#EA580C', accentHex: '#FFEDD5' },
      { id: 'kf6', kind: 'kulkas', label: 'Kulkas Mini Kos', emoji: '🧊', heavy: true, x: -6.6, z: -4.0, width: 1.15, height: 1.65, depth: 1.1, points: 230, colorHex: '#E0F2FE', accentHex: '#0284C7' },
      { id: 'kf7', kind: 'sofa', label: 'Kasur Lipat Besar', emoji: '🛋️', heavy: true, x: 0.0, z: -5.2, width: 2.1, height: 1.0, depth: 1.15, points: 230, colorHex: '#2563EB', accentHex: '#93C5FD' },
      { id: 'kf8', kind: 'mesin_cuci', label: 'Mesin Cuci Bersama', emoji: '🫧', heavy: true, x: 6.5, z: -3.8, width: 1.2, height: 1.25, depth: 1.15, points: 220, colorHex: '#F1F5F9', accentHex: '#10B981' },
      { id: 'kf9', kind: 'tv', label: 'PC Rakit Anak Kos', emoji: '🖥️', heavy: false, x: -3.2, z: -5.4, width: 1.1, height: 0.95, depth: 0.7, points: 140, colorHex: '#0F172A', accentHex: '#22C55E' },
      { id: 'kf10', kind: 'brankas', label: 'Tabungan Kos Emas', emoji: '💰', heavy: true, golden: true, x: 3.1, z: -5.6, width: 1.25, height: 1.25, depth: 1.15, points: 350, colorHex: '#FACC15', accentHex: '#FEF9C3' },
      { id: 'kf11', kind: 'kursi', label: 'Bangku Galon', emoji: '🪑', heavy: false, x: 3.5, z: 0.4, width: 0.9, height: 0.95, depth: 0.9, points: 100, colorHex: '#EF4444', accentHex: '#FECACA' },
      { id: 'kf12', kind: 'kardus', label: 'Kardus Mie Instan', emoji: '📦', heavy: false, x: -3.6, z: -0.7, width: 0.9, height: 0.85, depth: 0.9, points: 100, colorHex: '#B45309', accentHex: '#FDE68A' },
    ],
  },
  {
    id: 'angker',
    name: 'Rumah Tua Berhantu',
    emoji: '👻',
    badge: '👻 Hantu Patroli & Piano',
    mechanicSummary:
      'Hantu usil gentayangan bikin pembawa barang kaget & lepas! Tampar hantu (Tombol B) buat mengusirnya sebentar!',
    arenaHalfW: 11.5,
    arenaHalfD: 8.6,
    skyTopHex: '#1E1B4B',
    skyBottomHex: '#4C1D95',
    fogHex: '#312E81',
    grassHex: '#1E3A2F',
    floorHex: '#47362A',
    floorTileAltHex: '#3B2C22',
    roadHex: '#1E293B',
    wallHex: '#CBD5E1',
    accentHex: '#A855F7',
    targetDeliveriesCoop: 10,
    coopTruck: {
      team: 0,
      label: 'TRUK ANTIK',
      x: 0,
      z: 6.45,
      width: 5.4,
      depth: 2.9,
      bodyColorHex: '#9333EA',
      cabSide: 'right',
    },
    rivalTrucks: [
      {
        team: 0,
        label: 'TRUK ORANYE',
        x: -6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#F97316',
        cabSide: 'left',
      },
      {
        team: 1,
        label: 'TRUK BIRU',
        x: 6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#0284C7',
        cabSide: 'right',
      },
    ],
    playerSpawns: SPAWNS_CENTER,
    walls: [
      { id: 'a-back', x: 0, z: -7.2, width: 18.4, height: 2.4, depth: 0.6, kind: 'solid' },
      { id: 'a-left', x: -9.0, z: -2.2, width: 0.6, height: 2.4, depth: 10.2, kind: 'solid' },
      { id: 'a-right', x: 9.0, z: -2.2, width: 0.6, height: 2.4, depth: 10.2, kind: 'solid' },
      { id: 'a-front-l', x: -7.5, z: 2.6, width: 3.4, height: 2.3, depth: 0.55, kind: 'solid' },
      { id: 'a-win-l', x: -4.2, z: 2.6, width: 3.1, height: 1.95, depth: 0.28, kind: 'window' },
      { id: 'a-front-cl', x: -2.2, z: 2.6, width: 1.1, height: 2.3, depth: 0.55, kind: 'solid' },
      { id: 'a-front-cr', x: 2.2, z: 2.6, width: 1.1, height: 2.3, depth: 0.55, kind: 'solid' },
      { id: 'a-win-r', x: 4.2, z: 2.6, width: 3.1, height: 1.95, depth: 0.28, kind: 'window' },
      { id: 'a-front-r', x: 7.5, z: 2.6, width: 3.4, height: 2.3, depth: 0.55, kind: 'solid' },
      // Central foyer pillar
      { id: 'a-pillar-l', x: -3.4, z: -2.4, width: 1.2, height: 2.1, depth: 1.2, kind: 'solid' },
      { id: 'a-pillar-r', x: 3.4, z: -2.4, width: 1.2, height: 2.1, depth: 1.2, kind: 'solid' },
    ],
    buttons: [],
    conveyors: [],
    pests: [
      { id: 'ghost-1', kind: 'hantu', x: -4.8, z: -2.5, patrolRadius: 3.6, speed: 3.4 },
      { id: 'ghost-2', kind: 'hantu', x: 4.8, z: -2.5, patrolRadius: 3.6, speed: 3.4 },
      { id: 'ghost-3', kind: 'hantu', x: 0, z: -5.0, patrolRadius: 3.2, speed: 3.7 },
    ],
    windGates: [],
    furniture: [
      { id: 'af1', kind: 'piano', label: 'Piano Antik', emoji: '🎹', heavy: true, x: 0, z: -4.8, width: 2.1, height: 1.4, depth: 1.15, points: 280, colorHex: '#18181B', accentHex: '#F8FAFC' },
      { id: 'af2', kind: 'brankas', label: 'Peti Harta Tua', emoji: '💰', heavy: true, golden: true, x: 0, z: -1.2, width: 1.25, height: 1.2, depth: 1.15, points: 360, colorHex: '#FACC15', accentHex: '#FDE047' },
      { id: 'af3', kind: 'sofa', label: 'Sofa Beludru', emoji: '🛋️', heavy: true, x: -6.2, z: -4.9, width: 2.05, height: 1.05, depth: 1.1, points: 230, colorHex: '#7F1D1D', accentHex: '#F87171' },
      { id: 'af4', kind: 'kulkas', label: 'Lemari Jam Antik', emoji: '🕰️', heavy: true, x: 6.4, z: -4.9, width: 1.15, height: 1.9, depth: 1.1, points: 240, colorHex: '#78350F', accentHex: '#FBBF24' },
      { id: 'af5', kind: 'tv', label: 'TV Hitam Putih', emoji: '📺', heavy: false, x: -5.8, z: 0.4, width: 1.15, height: 0.95, depth: 0.7, points: 130, colorHex: '#334155', accentHex: '#A78BFA' },
      { id: 'af6', kind: 'kursi', label: 'Kursi Goyang', emoji: '🪑', heavy: false, x: 5.8, z: 0.4, width: 0.95, height: 1.05, depth: 0.95, points: 120, colorHex: '#92400E', accentHex: '#FCD34D' },
      { id: 'af7', kind: 'kardus', label: 'Kardus Buku Tua', emoji: '📦', heavy: false, x: -2.4, z: 0.2, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#A16207', accentHex: '#FEF08A' },
      { id: 'af8', kind: 'kardus', label: 'Kardus Keramik', emoji: '📦', heavy: false, x: 2.4, z: 0.2, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#A16207', accentHex: '#FEF08A' },
      { id: 'af9', kind: 'kipas', label: 'Lampu Gantung', emoji: '🕯️', heavy: false, x: -6.8, z: -2.2, width: 0.9, height: 1.15, depth: 0.9, points: 130, colorHex: '#CA8A04', accentHex: '#FEF9C3' },
      { id: 'af10', kind: 'kursi', label: 'Bangku Organ', emoji: '🪑', heavy: false, x: 6.8, z: -2.2, width: 0.9, height: 1.0, depth: 0.9, points: 120, colorHex: '#581C87', accentHex: '#E9D5FF' },
      { id: 'af11', kind: 'kardus', label: 'Kardus Piringan', emoji: '📦', heavy: false, x: -3.2, z: -5.6, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#B45309', accentHex: '#FDE68A' },
      { id: 'af12', kind: 'tv', label: 'Radio Antik', emoji: '📻', heavy: false, x: 3.2, z: -5.6, width: 1.1, height: 0.9, depth: 0.7, points: 130, colorHex: '#713F12', accentHex: '#FACC15' },
    ],
  },
  {
    id: 'pabrik',
    name: 'Gudang Ekspedisi Konveyor',
    emoji: '🏭',
    badge: '⚙️ Ban Berjalan & Kipas Raksasa',
    mechanicSummary:
      'Manfaatkan ban berjalan buat mengantar paket lebih cepat, tapi awas semburan kipas raksasa dan drone nakal!',
    arenaHalfW: 11.5,
    arenaHalfD: 8.6,
    skyTopHex: '#0F172A',
    skyBottomHex: '#1E3A8A',
    fogHex: '#1E293B',
    grassHex: '#1E293B',
    floorHex: '#334155',
    floorTileAltHex: '#475569',
    roadHex: '#0F172A',
    wallHex: '#64748B',
    accentHex: '#06B6D4',
    targetDeliveriesCoop: 11,
    coopTruck: {
      team: 0,
      label: 'KONTAINER KILAT',
      x: 0,
      z: 6.45,
      width: 5.6,
      depth: 2.9,
      bodyColorHex: '#06B6D4',
      cabSide: 'right',
    },
    rivalTrucks: [
      {
        team: 0,
        label: 'EKSPEDISI ORANYE',
        x: -6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#F97316',
        cabSide: 'left',
      },
      {
        team: 1,
        label: 'EKSPEDISI BIRU',
        x: 6.2,
        z: 6.45,
        width: 4.6,
        depth: 2.8,
        bodyColorHex: '#0284C7',
        cabSide: 'right',
      },
    ],
    playerSpawns: SPAWNS_CENTER,
    walls: [
      { id: 'p-back', x: 0, z: -7.2, width: 18.4, height: 2.4, depth: 0.6, kind: 'solid' },
      { id: 'p-left', x: -9.0, z: -2.2, width: 0.6, height: 2.4, depth: 10.2, kind: 'solid' },
      { id: 'p-right', x: 9.0, z: -2.2, width: 0.6, height: 2.4, depth: 10.2, kind: 'solid' },
      { id: 'p-front-l', x: -7.6, z: 2.6, width: 3.2, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'p-win-l', x: -4.5, z: 2.6, width: 2.9, height: 1.9, depth: 0.28, kind: 'window' },
      { id: 'p-front-r', x: 7.6, z: 2.6, width: 3.2, height: 2.2, depth: 0.55, kind: 'solid' },
      { id: 'p-win-r', x: 4.5, z: 2.6, width: 2.9, height: 1.9, depth: 0.28, kind: 'window' },
    ],
    buttons: [],
    conveyors: [
      // Left lane pushes south toward loading dock
      { id: 'cv-l', x: -5.6, z: -1.5, width: 2.6, depth: 6.4, pushX: 0, pushZ: 4.2 },
      // Right lane pushes south toward loading dock
      { id: 'cv-r', x: 5.6, z: -1.5, width: 2.6, depth: 6.4, pushX: 0, pushZ: 4.2 },
      // Center cross-conveyor pushing sideways
      { id: 'cv-c', x: 0, z: -3.2, width: 7.4, depth: 2.2, pushX: 4.0, pushZ: 0 },
    ],
    pests: [
      { id: 'drone-1', kind: 'drone', x: 0, z: 0.2, patrolRadius: 4.2, speed: 4.1 },
    ],
    windGates: [
      {
        id: 'wg-1',
        x: 0,
        z: 1.4,
        width: 5.2,
        depth: 2.1,
        pushX: 0,
        pushZ: -6.8,
        periodSec: 4.6,
        activeRatio: 0.42,
        phaseOffset: 0.4,
      },
    ],
    furniture: [
      { id: 'pf1', kind: 'kardus', label: 'Paket Flash Sale', emoji: '📦', heavy: false, x: -5.6, z: -5.2, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#F97316', accentHex: '#FFEDD5' },
      { id: 'pf2', kind: 'kardus', label: 'Paket Elektronik', emoji: '📦', heavy: false, x: 5.6, z: -5.2, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#0EA5E9', accentHex: '#E0F2FE' },
      { id: 'pf3', kind: 'tv', label: 'Smart TV 65 Inch', emoji: '📺', heavy: false, x: -2.4, z: -5.4, width: 1.2, height: 0.95, depth: 0.65, points: 140, colorHex: '#0F172A', accentHex: '#22D3EE' },
      { id: 'pf4', kind: 'tv', label: 'Monitor Ultrawide', emoji: '🖥️', heavy: false, x: 2.4, z: -5.4, width: 1.2, height: 0.95, depth: 0.65, points: 140, colorHex: '#1E1B4B', accentHex: '#F43F5E' },
      { id: 'pf5', kind: 'kulkas', label: 'Chiller Pabrik', emoji: '🧊', heavy: true, x: -7.4, z: -3.2, width: 1.2, height: 1.8, depth: 1.15, points: 250, colorHex: '#E2E8F0', accentHex: '#06B6D4' },
      { id: 'pf6', kind: 'mesin_cuci', label: 'Mesin Pengering', emoji: '🫧', heavy: true, x: 7.4, z: -3.2, width: 1.2, height: 1.3, depth: 1.15, points: 240, colorHex: '#F8FAFC', accentHex: '#F59E0B' },
      { id: 'pf7', kind: 'sofa', label: 'Sofa Ekspor', emoji: '🛋️', heavy: true, x: 0, z: -5.7, width: 2.1, height: 1.05, depth: 1.1, points: 250, colorHex: '#EF4444', accentHex: '#FCA5A5' },
      { id: 'pf8', kind: 'brankas', label: 'Kargo Emas VIP', emoji: '💰', heavy: true, golden: true, x: 0, z: -3.2, width: 1.25, height: 1.25, depth: 1.15, points: 380, colorHex: '#FACC15', accentHex: '#FEF08A' },
      { id: 'pf9', kind: 'kipas', label: 'Turbin Mini', emoji: '🌀', heavy: false, x: -5.6, z: -0.6, width: 0.9, height: 1.15, depth: 0.9, points: 120, colorHex: '#14B8A6', accentHex: '#CCFBF1' },
      { id: 'pf10', kind: 'kursi', label: 'Kursi Kantor', emoji: '🪑', heavy: false, x: 5.6, z: -0.6, width: 0.9, height: 1.05, depth: 0.9, points: 120, colorHex: '#6366F1', accentHex: '#E0E7FF' },
      { id: 'pf11', kind: 'kardus', label: 'Paket COD Kilat', emoji: '📦', heavy: false, x: -2.6, z: -0.6, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#EA580C', accentHex: '#FED7AA' },
      { id: 'pf12', kind: 'kardus', label: 'Paket Fragile', emoji: '📦', heavy: false, x: 2.6, z: -0.6, width: 0.95, height: 0.85, depth: 0.95, points: 110, colorHex: '#E11D48', accentHex: '#FFE4E6' },
    ],
  },
];

export function getPindahanStage(stageId: PindahanStageId): PindahanStageDef {
  return PINDAHAN_STAGES.find((s) => s.id === stageId) ?? PINDAHAN_STAGES[0]!;
}
