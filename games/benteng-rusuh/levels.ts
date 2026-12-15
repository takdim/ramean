import type { BentengStageId } from './config';

export type PlatformKind = 'solid' | 'moving' | 'conveyor' | 'turntable';

export interface BentengPlatformSpec {
  id: string;
  kind: PlatformKind;
  x: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  thickness?: number;
  /** Optional round disc platform (used for sweeper turntables) */
  roundRadius?: number;
  /** Moving platform oscillation */
  moveAxis?: 'x' | 'z';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  /** Conveyor belt push speed in X/Z */
  conveyorVx?: number;
  conveyorVz?: number;
  /** Optional surface tint override */
  tintHex?: string;
}

export interface SteppingStoneSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  /** If true, this stone is a wobbly Takeshi trap stone that sinks when stepped on */
  fake: boolean;
}

export interface BounceBallSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  colorHex: string;
}

export interface SweeperSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  armLength: number;
  armRadius: number;
  barHeight: number;
  /** Angular speed in rad/s (positive or negative) */
  speed: number;
  initialAngle: number;
  /** Number of arms: 1, 2 (cross/bar), or 3 */
  arms: 1 | 2 | 3;
  colorHex: string;
}

export interface PuncherSpec {
  id: string;
  /** Side of the track the piston shoots out from */
  side: 'left' | 'right';
  /** Base X position of the wall housing */
  wallX: number;
  y: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  /** How far inward the piston extends */
  stroke: number;
  cycleSec: number;
  phaseOffset: number;
  colorHex: string;
}

export interface DoorRowSpec {
  id: string;
  z: number;
  y: number;
  doorCount: number;
  totalWidth: number;
  doorHeight: number;
  /** How many doors in this row are real (breakable); shuffled per seed */
  breakableCount: number;
}

export interface BoulderSpec {
  id: string;
  x: number;
  startZ: number;
  endZ: number;
  y: number;
  radius: number;
  speed: number;
  phaseOffset: number;
  colorHex: string;
}

export interface WindZoneSpec {
  id: string;
  zStart: number;
  zEnd: number;
  forceX: number;
  cycleSec: number;
  activeSec: number;
  phaseOffset: number;
}

export interface CheckpointSpec {
  index: number;
  z: number;
  y: number;
  width: number;
  label: string;
}

export interface CoinSpec {
  id: string;
  x: number;
  y: number;
  z: number;
  golden?: boolean;
}

export interface BentengStageDef {
  id: BentengStageId;
  name: string;
  emoji: string;
  tagline: string;
  mechanicSummary: string;
  finishZ: number;
  finishY: number;
  friction: number;
  /** Liquid style under the course */
  liquidType: 'mud' | 'water' | 'lava' | 'ice';
  liquidLabel: string;
  skyTopHex: string;
  skyBottomHex: string;
  fogHex: string;
  fogDensity: number;
  deckPrimaryHex: string;
  deckTrimHex: string;
  accentHex: string;
  liquidCrustHex: string;
  liquidBaseHex: string;
  liquidGlowHex: string;
  liquidHotHex: string;
  splashColorHex: string;
  zoneTitles: [string, string, string];
  checkpoints: CheckpointSpec[];
  platforms: BentengPlatformSpec[];
  stones: SteppingStoneSpec[];
  bounceBalls: BounceBallSpec[];
  sweepers: SweeperSpec[];
  punchers: PuncherSpec[];
  doorRows: DoorRowSpec[];
  boulders: BoulderSpec[];
  windZones: WindZoneSpec[];
  coins: CoinSpec[];
}

function buildTakeshiStage(): BentengStageDef {
  // Zone 1 (z 10..44): Batu Lompat Licin (Stepping Stones over mud pond)
  // Zone 2 (z 50..88): Palang Putar Maut (Dual Sweeper Turntables)
  // Zone 3 (z 94..134): Dinding Dorong & Pintu Misteri -> Gerbang Raja (z 138)
  const stones: SteppingStoneSpec[] = [];
  const rows: Array<{ z: number; xs: number[]; fakeIdxs: number[] }> = [
    { z: 13.4, xs: [-3.4, -1.1, 1.2, 3.4], fakeIdxs: [1] },
    { z: 17.0, xs: [-3.8, -1.5, 1.0, 3.5], fakeIdxs: [2] },
    { z: 20.6, xs: [-3.2, -0.8, 1.6, 3.8], fakeIdxs: [0, 3] },
    { z: 24.2, xs: [-3.6, -1.2, 1.3, 3.6], fakeIdxs: [1] },
    { z: 27.8, xs: [-3.0, -0.5, 2.0, 3.9], fakeIdxs: [2] },
    { z: 31.4, xs: [-3.5, -1.1, 1.2, 3.5], fakeIdxs: [0, 2] },
    { z: 35.0, xs: [-3.1, -0.6, 1.8, 3.8], fakeIdxs: [1] },
    { z: 38.6, xs: [-3.4, -1.0, 1.4, 3.6], fakeIdxs: [3] },
    { z: 42.2, xs: [-2.8, 0.0, 2.8], fakeIdxs: [1] },
  ];
  rows.forEach((row, rIdx) => {
    row.xs.forEach((x, cIdx) => {
      stones.push({
        id: `tk-stone-${rIdx}-${cIdx}`,
        x,
        y: 0.05,
        z: row.z,
        radius: 1.08,
        fake: row.fakeIdxs.includes(cIdx),
      });
    });
  });

  return {
    id: 'takeshi',
    name: 'Istana Lumpur Takeshi',
    emoji: '🏯',
    tagline: 'Batu loncat jebakan, palang putar busa, piston dinding & pintu rahasia di atas kolam lumpur!',
    mechanicSummary: 'Batu Palsu Ambles · Palang Putar · Piston Dinding · Pintu Misteri',
    finishZ: 138,
    finishY: 0.4,
    friction: 1.0,
    liquidType: 'mud',
    liquidLabel: 'Lumpur',
    skyTopHex: '#38BDF8',
    skyBottomHex: '#FEF3C7',
    fogHex: '#E0F2FE',
    fogDensity: 0.0045,
    deckPrimaryHex: '#D97706',
    deckTrimHex: '#7C2D12',
    accentHex: '#DC2626',
    liquidCrustHex: '#4A2E1B',
    liquidBaseHex: '#6B4226',
    liquidGlowHex: '#8B5A2B',
    liquidHotHex: '#A67242',
    splashColorHex: '#784421',
    zoneTitles: ['Batu Lompat Licin', 'Palang Putar Maut', 'Dinding Dorong & Pintu Misteri'],
    checkpoints: [
      { index: 1, z: 47.5, y: 0, width: 9.6, label: 'ZONA 2 · PALANG PUTAR' },
      { index: 2, z: 91.5, y: 0, width: 9.6, label: 'ZONA 3 · PINTU MISTERI' },
    ],
    platforms: [
      // Start deck
      { id: 'tk-start', kind: 'solid', x: 0, y: 0, z: 4.5, width: 10.6, depth: 10.5 },
      // Checkpoint 1 plaza
      { id: 'tk-cp1', kind: 'solid', x: 0, y: 0, z: 47.5, width: 10.2, depth: 6.4, tintHex: '#F59E0B' },
      // Zone 2: Turntable 1 + middle bridge + Turntable 2
      {
        id: 'tk-turn1',
        kind: 'turntable',
        x: 0,
        y: 0.1,
        z: 59.5,
        width: 11.4,
        depth: 11.4,
        roundRadius: 5.7,
        tintHex: '#EF4444',
      },
      { id: 'tk-mid2', kind: 'moving', x: 0, y: 0.1, z: 69.2, width: 4.4, depth: 4.4, moveAxis: 'x', moveAmp: 2.3, moveSpeed: 1.5, movePhase: 0, tintHex: '#FBBF24' },
      {
        id: 'tk-turn2',
        kind: 'turntable',
        x: 0,
        y: 0.1,
        z: 79.0,
        width: 11.4,
        depth: 11.4,
        roundRadius: 5.7,
        tintHex: '#DC2626',
      },
      // Checkpoint 2 plaza
      { id: 'tk-cp2', kind: 'solid', x: 0, y: 0, z: 91.5, width: 10.2, depth: 6.4, tintHex: '#F59E0B' },
      // Zone 3: Wall puncher corridor + Door Dash arena
      { id: 'tk-corridor', kind: 'solid', x: 0, y: 0.15, z: 104.5, width: 7.4, depth: 18.5, tintHex: '#B45309' },
      { id: 'tk-doors-deck', kind: 'solid', x: 0, y: 0.25, z: 123.5, width: 10.4, depth: 19.5, tintHex: '#D97706' },
      // Finish Throne Plaza
      { id: 'tk-finish', kind: 'solid', x: 0, y: 0.4, z: 141.0, width: 12.6, depth: 14.0, tintHex: '#FACC15' },
    ],
    stones,
    bounceBalls: [],
    sweepers: [
      {
        id: 'tk-sw-1',
        x: 0,
        y: 0.1,
        z: 59.5,
        armLength: 5.5,
        armRadius: 0.36,
        barHeight: 0.62,
        speed: 1.75,
        initialAngle: 0.4,
        arms: 2,
        colorHex: '#EF4444',
      },
      {
        id: 'tk-sw-2',
        x: 0,
        y: 0.1,
        z: 79.0,
        armLength: 5.5,
        armRadius: 0.36,
        barHeight: 0.62,
        speed: -2.1,
        initialAngle: 1.1,
        arms: 2,
        colorHex: '#FACC15',
      },
    ],
    punchers: [
      {
        id: 'tk-p1',
        side: 'left',
        wallX: -4.2,
        y: 0.15,
        z: 98.5,
        width: 3.1,
        depth: 2.3,
        height: 1.9,
        stroke: 3.1,
        cycleSec: 2.6,
        phaseOffset: 0.0,
        colorHex: '#DC2626',
      },
      {
        id: 'tk-p2',
        side: 'right',
        wallX: 4.2,
        y: 0.15,
        z: 103.5,
        width: 3.1,
        depth: 2.3,
        height: 1.9,
        stroke: 3.1,
        cycleSec: 2.6,
        phaseOffset: 1.3,
        colorHex: '#EF4444',
      },
      {
        id: 'tk-p3',
        side: 'left',
        wallX: -4.2,
        y: 0.15,
        z: 108.5,
        width: 3.1,
        depth: 2.3,
        height: 1.9,
        stroke: 3.1,
        cycleSec: 2.3,
        phaseOffset: 0.5,
        colorHex: '#F97316',
      },
      {
        id: 'tk-p4',
        side: 'right',
        wallX: 4.2,
        y: 0.15,
        z: 112.5,
        width: 3.1,
        depth: 2.3,
        height: 1.9,
        stroke: 3.1,
        cycleSec: 2.3,
        phaseOffset: 1.65,
        colorHex: '#DC2626',
      },
    ],
    doorRows: [
      { id: 'tk-door-1', z: 118.0, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'tk-door-2', z: 125.0, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'tk-door-3', z: 131.5, y: 0.25, doorCount: 3, totalWidth: 9.2, doorHeight: 2.7, breakableCount: 1 },
    ],
    boulders: [],
    windZones: [],
    coins: [
      { id: 'tk-c1', x: -3.2, y: 1.0, z: 20.6 },
      { id: 'tk-c2', x: 3.5, y: 1.0, z: 24.2 },
      { id: 'tk-c3', x: -3.5, y: 1.0, z: 31.4, golden: true },
      { id: 'tk-c4', x: 3.6, y: 1.2, z: 59.5 },
      { id: 'tk-c5', x: -3.6, y: 1.2, z: 79.0, golden: true },
      { id: 'tk-c6', x: 0, y: 1.2, z: 105.5 },
      { id: 'tk-c7', x: 0, y: 1.4, z: 128.0, golden: true },
    ],
  };
}

function buildWipeoutStage(): BentengStageDef {
  // Zone 1 (z 11..44): Empat Bola Merah Raksasa (Big Red Balls!)
  // Zone 2 (z 50..88): Jembatan Goyang & Palang Ganda
  // Zone 3 (z 94..134): Ban Berjalan Melawan + Tinju Busa + Pintu Pelampung
  return {
    id: 'wipeout',
    name: 'Taman Air Bola Merah',
    emoji: '🌊',
    tagline: 'Lompati deretan Bola Merah raksasa ala Wipeout, jembatan goyang, dan ban berjalan tinju!',
    mechanicSummary: 'Bola Merah Memantul · Platform Geser · Ban Berjalan · Tinju Busa',
    finishZ: 138,
    finishY: 0.4,
    friction: 0.96,
    liquidType: 'water',
    liquidLabel: 'Kolam Biru',
    skyTopHex: '#0284C7',
    skyBottomHex: '#BAE6FD',
    fogHex: '#E0F2FE',
    fogDensity: 0.004,
    deckPrimaryHex: '#0EA5E9',
    deckTrimHex: '#0369A1',
    accentHex: '#FACC15',
    liquidCrustHex: '#0369A1',
    liquidBaseHex: '#0284C7',
    liquidGlowHex: '#38BDF8',
    liquidHotHex: '#E0F2FE',
    splashColorHex: '#7DD3FC',
    zoneTitles: ['Bola Merah Raksasa', 'Jembatan Goyang & Kipas', 'Ban Berjalan Tinju'],
    checkpoints: [
      { index: 1, z: 47.5, y: 0.1, width: 10.0, label: 'ZONA 2 · JEMBATAN GOYANG' },
      { index: 2, z: 91.5, y: 0.1, width: 10.0, label: 'ZONA 3 · BAN BERJALAN' },
    ],
    platforms: [
      { id: 'wp-start', kind: 'solid', x: 0, y: 0.1, z: 4.5, width: 10.8, depth: 10.5, tintHex: '#0EA5E9' },
      // Side narrow balance ramps beside Big Red Balls (safer slower route vs fast Big Red Balls center)
      { id: 'wp-cp1', kind: 'solid', x: 0, y: 0.1, z: 47.5, width: 10.4, depth: 6.4, tintHex: '#FACC15' },
      // Zone 2: Shifting platforms + dual sweepers
      { id: 'wp-mv1', kind: 'moving', x: 0, y: 0.15, z: 55.2, width: 4.4, depth: 4.4, moveAxis: 'x', moveAmp: 2.8, moveSpeed: 1.65, movePhase: 0.2, tintHex: '#38BDF8' },
      { id: 'wp-turn1', kind: 'turntable', x: 0, y: 0.2, z: 66.2, width: 11.4, depth: 11.4, roundRadius: 5.7, tintHex: '#FB7185' },
      { id: 'wp-mv2', kind: 'moving', x: 0, y: 0.15, z: 76.2, width: 4.4, depth: 4.4, moveAxis: 'x', moveAmp: 2.9, moveSpeed: 1.85, movePhase: 2.3, tintHex: '#38BDF8' },
      { id: 'wp-mv3', kind: 'moving', x: 0, y: 0.15, z: 83.2, width: 4.8, depth: 4.2, moveAxis: 'x', moveAmp: 2.5, moveSpeed: 1.55, movePhase: 4.2, tintHex: '#22D3EE' },
      // Checkpoint 2
      { id: 'wp-cp2', kind: 'solid', x: 0, y: 0.1, z: 91.5, width: 10.4, depth: 6.4, tintHex: '#FACC15' },
      // Zone 3: Reverse conveyor + punchers + final doors
      {
        id: 'wp-conv1',
        kind: 'conveyor',
        x: 0,
        y: 0.15,
        z: 104.5,
        width: 7.8,
        depth: 18.0,
        conveyorVx: 0,
        conveyorVz: -2.8,
        tintHex: '#1E293B',
      },
      { id: 'wp-doors-deck', kind: 'solid', x: 0, y: 0.25, z: 123.5, width: 10.4, depth: 19.5, tintHex: '#0284C7' },
      { id: 'wp-finish', kind: 'solid', x: 0, y: 0.4, z: 141.0, width: 12.6, depth: 14.0, tintHex: '#FACC15' },
    ],
    stones: [
      // Fallback outer stepping buoys for players bouncing wide
      { id: 'wp-buoy-l1', x: -4.2, y: 0.0, z: 17.5, radius: 1.05, fake: false },
      { id: 'wp-buoy-r1', x: 4.2, y: 0.0, z: 22.5, radius: 1.05, fake: false },
      { id: 'wp-buoy-l2', x: -4.2, y: 0.0, z: 28.5, radius: 1.05, fake: false },
      { id: 'wp-buoy-r2', x: 4.2, y: 0.0, z: 34.5, radius: 1.05, fake: false },
    ],
    bounceBalls: [
      // Classic Wipeout Big Red Balls! 2 lanes so 8 players don't hopelessly jam
      { id: 'wp-ball-1a', x: -1.65, y: 0.25, z: 14.5, radius: 1.48, colorHex: '#EF4444' },
      { id: 'wp-ball-1b', x: 1.65, y: 0.25, z: 14.5, radius: 1.48, colorHex: '#EF4444' },
      { id: 'wp-ball-2a', x: -1.65, y: 0.35, z: 20.5, radius: 1.48, colorHex: '#DC2626' },
      { id: 'wp-ball-2b', x: 1.65, y: 0.35, z: 20.5, radius: 1.48, colorHex: '#DC2626' },
      { id: 'wp-ball-3a', x: -1.65, y: 0.45, z: 26.5, radius: 1.48, colorHex: '#EF4444' },
      { id: 'wp-ball-3b', x: 1.65, y: 0.45, z: 26.5, radius: 1.48, colorHex: '#EF4444' },
      { id: 'wp-ball-4a', x: -1.65, y: 0.35, z: 32.5, radius: 1.48, colorHex: '#DC2626' },
      { id: 'wp-ball-4b', x: 1.65, y: 0.35, z: 32.5, radius: 1.48, colorHex: '#DC2626' },
      { id: 'wp-ball-5', x: 0, y: 0.35, z: 38.8, radius: 1.65, colorHex: '#FACC15' },
    ],
    sweepers: [
      {
        id: 'wp-sw-1',
        x: 0,
        y: 0.2,
        z: 66.2,
        armLength: 5.5,
        armRadius: 0.36,
        barHeight: 0.62,
        speed: 2.0,
        initialAngle: 0,
        arms: 3,
        colorHex: '#FACC15',
      },
    ],
    punchers: [
      {
        id: 'wp-p1',
        side: 'left',
        wallX: -4.4,
        y: 0.15,
        z: 99.0,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.4,
        phaseOffset: 0.2,
        colorHex: '#F43F5E',
      },
      {
        id: 'wp-p2',
        side: 'right',
        wallX: 4.4,
        y: 0.15,
        z: 104.5,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.4,
        phaseOffset: 1.4,
        colorHex: '#FACC15',
      },
      {
        id: 'wp-p3',
        side: 'left',
        wallX: -4.4,
        y: 0.15,
        z: 110.0,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.2,
        phaseOffset: 0.7,
        colorHex: '#F43F5E',
      },
    ],
    doorRows: [
      { id: 'wp-door-1', z: 120.5, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'wp-door-2', z: 129.0, y: 0.25, doorCount: 3, totalWidth: 9.2, doorHeight: 2.7, breakableCount: 2 },
    ],
    boulders: [],
    windZones: [],
    coins: [
      { id: 'wp-c1', x: 0, y: 2.4, z: 17.5 },
      { id: 'wp-c2', x: 0, y: 2.5, z: 23.5, golden: true },
      { id: 'wp-c3', x: 0, y: 2.5, z: 29.5 },
      { id: 'wp-c4', x: 0, y: 2.5, z: 38.8, golden: true },
      { id: 'wp-c5', x: 3.4, y: 1.3, z: 66.2 },
      { id: 'wp-c6', x: 0, y: 1.2, z: 104.5 },
      { id: 'wp-c7', x: 0, y: 1.3, z: 125.0, golden: true },
    ],
  };
}

function buildKawahStage(): BentengStageDef {
  // Zone 1 (z 11..44): Jembatan Geser & Batu Obsidian Rapuh di atas Magma Cair
  // Zone 2 (z 50..88): Palang Api & Gelinding Batu Kawah (Rolling Boulders!)
  // Zone 3 (z 94..134): Piston Naga + Gerbang Naga (Door Dash)
  return {
    id: 'kawah',
    name: 'Benteng Naga Kawah',
    emoji: '🌋',
    tagline: 'Lompati jembatan geser di atas magma cair, hindari batu kawah menggelinding & gerbang naga!',
    mechanicSummary: 'Magma Cair · Batu Obsidian Rapuh · Bola Batu Menggelinding · Piston Naga',
    finishZ: 140,
    finishY: 0.4,
    friction: 0.98,
    liquidType: 'lava',
    liquidLabel: 'Magma',
    skyTopHex: '#1F1123',
    skyBottomHex: '#7C2D12',
    fogHex: '#431407',
    fogDensity: 0.0052,
    deckPrimaryHex: '#44403C',
    deckTrimHex: '#F97316',
    accentHex: '#FACC15',
    liquidCrustHex: '#27130E',
    liquidBaseHex: '#9A250C',
    liquidGlowHex: '#F97316',
    liquidHotHex: '#FEF08A',
    splashColorHex: '#FB923C',
    zoneTitles: ['Batu Obsidian Rapuh', 'Gelinding Batu Kawah', 'Piston & Gerbang Naga'],
    checkpoints: [
      { index: 1, z: 47.5, y: 0.1, width: 10.0, label: 'ZONA 2 · BATU KAWAH' },
      { index: 2, z: 93.5, y: 0.1, width: 10.0, label: 'ZONA 3 · GERBANG NAGA' },
    ],
    platforms: [
      { id: 'kw-start', kind: 'solid', x: 0, y: 0.1, z: 4.5, width: 10.6, depth: 10.5, tintHex: '#44403C' },
      { id: 'kw-mv1', kind: 'moving', x: 0, y: 0.1, z: 16.5, width: 4.6, depth: 4.2, moveAxis: 'x', moveAmp: 2.6, moveSpeed: 1.6, movePhase: 0, tintHex: '#57534E' },
      { id: 'kw-mv2', kind: 'moving', x: 0, y: 0.1, z: 34.5, width: 4.6, depth: 4.2, moveAxis: 'x', moveAmp: 2.6, moveSpeed: 1.75, movePhase: 2.4, tintHex: '#57534E' },
      { id: 'kw-cp1', kind: 'solid', x: 0, y: 0.1, z: 47.5, width: 10.2, depth: 6.4, tintHex: '#EA580C' },
      // Zone 2: Rolling boulder gauntlet + fire sweeper turntable
      { id: 'kw-ramp', kind: 'solid', x: 0, y: 0.15, z: 62.5, width: 8.6, depth: 21.5, tintHex: '#3F3A36' },
      { id: 'kw-turn1', kind: 'turntable', x: 0, y: 0.2, z: 81.2, width: 11.4, depth: 11.4, roundRadius: 5.7, tintHex: '#7C2D12' },
      { id: 'kw-cp2', kind: 'solid', x: 0, y: 0.1, z: 93.5, width: 10.2, depth: 6.4, tintHex: '#EA580C' },
      // Zone 3: Fast punchers + Dragon doors
      { id: 'kw-corridor', kind: 'solid', x: 0, y: 0.2, z: 106.5, width: 7.4, depth: 18.0, tintHex: '#44403C' },
      { id: 'kw-doors-deck', kind: 'solid', x: 0, y: 0.25, z: 125.5, width: 10.4, depth: 19.5, tintHex: '#57534E' },
      { id: 'kw-finish', kind: 'solid', x: 0, y: 0.4, z: 143.0, width: 12.6, depth: 14.0, tintHex: '#FACC15' },
    ],
    stones: [
      { id: 'kw-st-1', x: -3.0, y: 0.1, z: 22.8, radius: 1.12, fake: false },
      { id: 'kw-st-2', x: 0.0, y: 0.1, z: 22.8, radius: 1.12, fake: true },
      { id: 'kw-st-3', x: 3.0, y: 0.1, z: 22.8, radius: 1.12, fake: false },
      { id: 'kw-st-4', x: -2.2, y: 0.1, z: 26.8, radius: 1.12, fake: true },
      { id: 'kw-st-5', x: 0.4, y: 0.1, z: 26.8, radius: 1.12, fake: false },
      { id: 'kw-st-6', x: 3.2, y: 0.1, z: 26.8, radius: 1.12, fake: false },
      { id: 'kw-st-7', x: -2.8, y: 0.1, z: 40.5, radius: 1.12, fake: false },
      { id: 'kw-st-8', x: 0.0, y: 0.1, z: 40.5, radius: 1.12, fake: false },
      { id: 'kw-st-9', x: 2.8, y: 0.1, z: 40.5, radius: 1.12, fake: true },
    ],
    bounceBalls: [
      { id: 'kw-ball-1', x: 0, y: 0.2, z: 12.0, radius: 1.4, colorHex: '#F97316' },
      { id: 'kw-ball-2', x: 0, y: 0.2, z: 30.6, radius: 1.4, colorHex: '#F97316' },
    ],
    sweepers: [
      {
        id: 'kw-sw-1',
        x: 0,
        y: 0.2,
        z: 81.2,
        armLength: 5.5,
        armRadius: 0.38,
        barHeight: 0.62,
        speed: -2.25,
        initialAngle: 0.5,
        arms: 2,
        colorHex: '#FB923C',
      },
    ],
    punchers: [
      {
        id: 'kw-p1',
        side: 'left',
        wallX: -4.2,
        y: 0.2,
        z: 100.5,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.15,
        phaseOffset: 0.0,
        colorHex: '#EA580C',
      },
      {
        id: 'kw-p2',
        side: 'right',
        wallX: 4.2,
        y: 0.2,
        z: 105.5,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.15,
        phaseOffset: 1.05,
        colorHex: '#EF4444',
      },
      {
        id: 'kw-p3',
        side: 'left',
        wallX: -4.2,
        y: 0.2,
        z: 110.5,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.3,
        cycleSec: 2.0,
        phaseOffset: 0.4,
        colorHex: '#F97316',
      },
    ],
    doorRows: [
      { id: 'kw-door-1', z: 120.5, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'kw-door-2', z: 127.5, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'kw-door-3', z: 134.0, y: 0.25, doorCount: 3, totalWidth: 9.2, doorHeight: 2.7, breakableCount: 1 },
    ],
    boulders: [
      { id: 'kw-b1', x: -2.6, startZ: 72.5, endZ: 52.0, y: 0.15, radius: 1.15, speed: 7.4, phaseOffset: 0.0, colorHex: '#292524' },
      { id: 'kw-b2', x: 0.0, startZ: 72.5, endZ: 52.0, y: 0.15, radius: 1.15, speed: 8.2, phaseOffset: 1.1, colorHex: '#44403C' },
      { id: 'kw-b3', x: 2.6, startZ: 72.5, endZ: 52.0, y: 0.15, radius: 1.15, speed: 7.4, phaseOffset: 2.0, colorHex: '#292524' },
    ],
    windZones: [],
    coins: [
      { id: 'kw-c1', x: -3.0, y: 1.1, z: 22.8 },
      { id: 'kw-c2', x: 3.2, y: 1.1, z: 26.8, golden: true },
      { id: 'kw-c3', x: 0, y: 1.2, z: 62.5 },
      { id: 'kw-c4', x: -3.5, y: 1.3, z: 81.2, golden: true },
      { id: 'kw-c5', x: 0, y: 1.3, z: 105.5 },
      { id: 'kw-c6', x: 0, y: 1.4, z: 130.5, golden: true },
    ],
  };
}

function buildSaljuStage(): BentengStageDef {
  // Zone 1 (z 11..44): Pijakan Es Licin + Badai Angin Samping Berkala!
  // Zone 2 (z 50..88): Palang Es Ganda + Bola Salju Menggelinding
  // Zone 3 (z 94..134): Ban Es Menyamping + Piston Es + Pintu Kristal
  const stones: SteppingStoneSpec[] = [
    { id: 'sj-st-1', x: -3.0, y: 0.05, z: 14.5, radius: 1.15, fake: false },
    { id: 'sj-st-2', x: 0.0, y: 0.05, z: 14.5, radius: 1.15, fake: false },
    { id: 'sj-st-3', x: 3.0, y: 0.05, z: 14.5, radius: 1.15, fake: true },
    { id: 'sj-st-4', x: -2.8, y: 0.05, z: 18.8, radius: 1.15, fake: true },
    { id: 'sj-st-5', x: 0.2, y: 0.05, z: 18.8, radius: 1.15, fake: false },
    { id: 'sj-st-6', x: 3.1, y: 0.05, z: 18.8, radius: 1.15, fake: false },
    { id: 'sj-st-7', x: -2.6, y: 0.05, z: 37.5, radius: 1.15, fake: false },
    { id: 'sj-st-8', x: 0.2, y: 0.05, z: 37.5, radius: 1.15, fake: true },
    { id: 'sj-st-9', x: 2.9, y: 0.05, z: 37.5, radius: 1.15, fake: false },
    { id: 'sj-st-10', x: -1.8, y: 0.05, z: 41.5, radius: 1.18, fake: false },
    { id: 'sj-st-11', x: 1.8, y: 0.05, z: 41.5, radius: 1.18, fake: false },
  ];

  return {
    id: 'salju',
    name: 'Kastil Es Licin',
    emoji: '❄️',
    tagline: 'Lintasan es super licin berangin samping, bola salju raksasa, dan gerbang kristal!',
    mechanicSummary: 'Es Licin · Angin Samping · Bola Salju · Ban Es & Pintu Kristal',
    finishZ: 140,
    finishY: 0.4,
    friction: 0.46,
    liquidType: 'ice',
    liquidLabel: 'Danau Es',
    skyTopHex: '#1E3A8A',
    skyBottomHex: '#DBEAFE',
    fogHex: '#DBEAFE',
    fogDensity: 0.0044,
    deckPrimaryHex: '#BAE6FD',
    deckTrimHex: '#38BDF8',
    accentHex: '#6366F1',
    liquidCrustHex: '#0F172A',
    liquidBaseHex: '#1D4ED8',
    liquidGlowHex: '#60A5FA',
    liquidHotHex: '#E0F2FE',
    splashColorHex: '#E0F2FE',
    zoneTitles: ['Pijakan Es Berangin', 'Bola Salju & Palang Es', 'Ban Es & Pintu Kristal'],
    checkpoints: [
      { index: 1, z: 47.5, y: 0.1, width: 10.0, label: 'ZONA 2 · BOLA SALJU' },
      { index: 2, z: 93.5, y: 0.1, width: 10.0, label: 'ZONA 3 · PINTU KRISTAL' },
    ],
    platforms: [
      { id: 'sj-start', kind: 'solid', x: 0, y: 0.1, z: 4.5, width: 10.6, depth: 10.5, tintHex: '#E0F2FE' },
      // Icy crosswind bridge in the middle of Zone 1
      { id: 'sj-wind-bridge', kind: 'solid', x: 0, y: 0.1, z: 28.0, width: 6.8, depth: 13.5, tintHex: '#93C5FD' },
      { id: 'sj-cp1', kind: 'solid', x: 0, y: 0.1, z: 47.5, width: 10.2, depth: 6.4, tintHex: '#38BDF8' },
      // Zone 2: Turntable + Snowball run
      { id: 'sj-turn1', kind: 'turntable', x: 0, y: 0.15, z: 58.8, width: 11.4, depth: 11.4, roundRadius: 5.7, tintHex: '#7DD3FC' },
      { id: 'sj-snow-ramp', kind: 'solid', x: 0, y: 0.15, z: 77.5, width: 8.6, depth: 22.0, tintHex: '#DBEAFE' },
      { id: 'sj-cp2', kind: 'solid', x: 0, y: 0.1, z: 93.5, width: 10.2, depth: 6.4, tintHex: '#38BDF8' },
      // Zone 3: Sideways ice conveyors + punchers + Crystal doors
      {
        id: 'sj-conv1',
        kind: 'conveyor',
        x: 0,
        y: 0.15,
        z: 102.0,
        width: 8.2,
        depth: 9.2,
        conveyorVx: 3.1,
        conveyorVz: 0,
        tintHex: '#60A5FA',
      },
      {
        id: 'sj-conv2',
        kind: 'conveyor',
        x: 0,
        y: 0.15,
        z: 111.4,
        width: 8.2,
        depth: 9.2,
        conveyorVx: -3.1,
        conveyorVz: 0,
        tintHex: '#818CF8',
      },
      { id: 'sj-doors-deck', kind: 'solid', x: 0, y: 0.25, z: 126.0, width: 10.4, depth: 19.0, tintHex: '#BAE6FD' },
      { id: 'sj-finish', kind: 'solid', x: 0, y: 0.4, z: 143.0, width: 12.6, depth: 14.0, tintHex: '#FACC15' },
    ],
    stones,
    bounceBalls: [],
    sweepers: [
      {
        id: 'sj-sw-1',
        x: 0,
        y: 0.15,
        z: 58.8,
        armLength: 5.5,
        armRadius: 0.36,
        barHeight: 0.62,
        speed: 1.9,
        initialAngle: 0.3,
        arms: 2,
        colorHex: '#6366F1',
      },
    ],
    punchers: [
      {
        id: 'sj-p1',
        side: 'left',
        wallX: -4.6,
        y: 0.15,
        z: 102.0,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.2,
        cycleSec: 2.5,
        phaseOffset: 0.0,
        colorHex: '#0EA5E9',
      },
      {
        id: 'sj-p2',
        side: 'right',
        wallX: 4.6,
        y: 0.15,
        z: 111.4,
        width: 3.2,
        depth: 2.3,
        height: 1.9,
        stroke: 3.2,
        cycleSec: 2.5,
        phaseOffset: 1.25,
        colorHex: '#6366F1',
      },
    ],
    doorRows: [
      { id: 'sj-door-1', z: 121.5, y: 0.25, doorCount: 4, totalWidth: 9.6, doorHeight: 2.7, breakableCount: 2 },
      { id: 'sj-door-2', z: 129.0, y: 0.25, doorCount: 3, totalWidth: 9.2, doorHeight: 2.7, breakableCount: 1 },
    ],
    boulders: [
      { id: 'sj-b1', x: -2.4, startZ: 88.0, endZ: 67.0, y: 0.15, radius: 1.25, speed: 6.8, phaseOffset: 0.0, colorHex: '#F8FAFC' },
      { id: 'sj-b2', x: 2.4, startZ: 88.0, endZ: 67.0, y: 0.15, radius: 1.25, speed: 7.6, phaseOffset: 1.35, colorHex: '#E0F2FE' },
    ],
    windZones: [
      { id: 'sj-w1', zStart: 21.0, zEnd: 35.5, forceX: 5.2, cycleSec: 4.4, activeSec: 2.2, phaseOffset: 0.4 },
    ],
    coins: [
      { id: 'sj-c1', x: 0.2, y: 1.1, z: 18.8 },
      { id: 'sj-c2', x: -2.4, y: 1.2, z: 28.0, golden: true },
      { id: 'sj-c3', x: 3.5, y: 1.3, z: 58.8 },
      { id: 'sj-c4', x: 0, y: 1.2, z: 77.5, golden: true },
      { id: 'sj-c5', x: 0, y: 1.2, z: 106.5 },
      { id: 'sj-c6', x: 0, y: 1.4, z: 125.5, golden: true },
    ],
  };
}

export const BENTENG_STAGES: ReadonlyArray<BentengStageDef> = [
  buildTakeshiStage(),
  buildWipeoutStage(),
  buildKawahStage(),
  buildSaljuStage(),
];

export function getBentengStage(id: BentengStageId): BentengStageDef {
  return BENTENG_STAGES.find((s) => s.id === id) ?? BENTENG_STAGES[0]!;
}
