export type StageThemeId = 'sakura' | 'lagoon' | 'canyon' | 'neon' | 'cloud';
export type BlockStyle = 'grass' | 'wood' | 'stone' | 'neon' | 'cloud' | 'gold';

export interface Platform3DDef {
  id: string;
  /** Center X */
  x: number;
  /** Top surface Y */
  y: number;
  /** Center Z */
  z: number;
  /** Width along X */
  w: number;
  /** Thickness going down from y */
  h: number;
  /** Depth along Z */
  d: number;
  style: BlockStyle;
  /** Optional moving platform oscillation */
  moveX?: number;
  moveY?: number;
  moveZ?: number;
  moveSpeed?: number;
  movePhase?: number;
  /** Only active once all switches in stage are unlocked */
  requiresSwitches?: boolean;
}

export interface CrumbleBlockDef {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  style: BlockStyle;
}

export interface SeesawDef {
  id: string;
  /** Pivot center X */
  x: number;
  /** Pivot surface Y */
  y: number;
  /** Pivot center Z */
  z: number;
  /** Total plank length along X */
  length: number;
  /** Plank width along Z */
  width: number;
  /** Max tilt in radians */
  maxAngle: number;
}

export interface SpinnerDef {
  id: string;
  x: number;
  /** Base platform top Y */
  y: number;
  z: number;
  /** Arm length from center */
  radius: number;
  /** Angular speed (rad/s, negative for opposite spin) */
  speedRad: number;
  startAngle: number;
  /** Sweeper beam center height above y */
  beamHeight: number;
  /** Two opposing arms if true */
  doubleBar: boolean;
}

export interface Switch3DDef {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
}

export interface CrackedWall3DDef {
  id: string;
  x: number;
  /** Bottom Y (resting on platform) */
  y: number;
  z: number;
  /** Thickness along X */
  w: number;
  /** Height along Y */
  h: number;
  /** Span along Z */
  d: number;
}

export interface LaserGate3DDef {
  id: string;
  x: number;
  /** Base platform Y */
  y: number;
  z: number;
  /** Beam span along Z */
  spanZ: number;
  /** Beam height above y (if low, players can jump over!) */
  beamHeight: number;
  /** If true, laser is tall barrier; if false, low sweeping beam you can jump over */
  tall: boolean;
  onSec: number;
  offSec: number;
  phaseOffset: number;
}

export interface WindZone3DDef {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  fx: number;
  fz: number;
  /** Gust cycle in seconds (0 = constant wind) */
  gustPeriodSec: number;
  gustActiveSec: number;
}

export interface Enemy3DDef {
  id: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  radius: number;
  speed: number;
  phase: number;
}

export interface Coin3DDef {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface Checkpoint3DDef {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface Goal3DDef {
  x: number;
  y: number;
  z: number;
  radius: number;
  isWeddingArch?: boolean;
}

export interface TaliStageDef {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  hint: string;
  theme: StageThemeId;
  spawnPoints: Array<{ x: number; y: number; z: number }>;
  platforms: Platform3DDef[];
  crumbles: CrumbleBlockDef[];
  seesaws: SeesawDef[];
  spinners: SpinnerDef[];
  switches: Switch3DDef[];
  crackedWalls: CrackedWall3DDef[];
  lasers: LaserGate3DDef[];
  winds: WindZone3DDef[];
  enemies: Enemy3DDef[];
  coins: Coin3DDef[];
  checkpoint: Checkpoint3DDef;
  goal: Goal3DDef;
}

export const TALI_STAGES: readonly TaliStageDef[] = [
  // =========================================================================
  // STAGE 1: TAMAN LANGIT (Sakura Sky Islands — Jump, Anchor Vault, Ketepel, Seesaw)
  // =========================================================================
  {
    id: 'taman-langit',
    index: 0,
    name: 'Taman Langit',
    subtitle: 'Lompat Gendong, Ketepel 3D & Jungkat-Jungkit',
    hint: 'Tahan ⚓ B lalu pasangan tap 🦘 A dekat kamu buat LOMPAT GENDONG ke tebing tinggi!',
    theme: 'sakura',
    spawnPoints: [
      { x: -2.0, y: 0.1, z: 0.45 },
      { x: 0.4, y: 0.1, z: -0.45 },
      { x: -2.6, y: 0.1, z: -1.1 },
      { x: 0.9, y: 0.1, z: 1.0 },
    ],
    platforms: [
      { id: 's1-start', x: 0, y: 0, z: 0, w: 8.0, h: 3.4, d: 6.4, style: 'grass' },
      { id: 's1-mid', x: 10.5, y: 0.6, z: 0, w: 7.0, h: 3.8, d: 6.2, style: 'grass' },
      // High terrace (+2.5m above s1-mid — needs Anchor Vault!)
      { id: 's1-high', x: 17.6, y: 3.1, z: 0, w: 6.8, h: 6.0, d: 6.2, style: 'grass' },
      // Far landing island across 6.2m Ketepel chasm
      { id: 's1-far', x: 31.0, y: 2.4, z: 0, w: 7.6, h: 5.2, d: 6.2, style: 'stone' },
      // Upper switch island after seesaw
      { id: 's1-switch-isle', x: 45.5, y: 3.6, z: 0, w: 6.4, h: 5.8, d: 6.4, style: 'wood' },
      // Gate bridge unlocked by dual heart switches
      {
        id: 's1-bridge',
        x: 50.5,
        y: 3.6,
        z: 0,
        w: 4.4,
        h: 0.85,
        d: 3.8,
        style: 'gold',
        requiresSwitches: true,
      },
      { id: 's1-goal', x: 55.6, y: 3.6, z: 0, w: 7.0, h: 6.0, d: 6.6, style: 'gold' },
    ],
    crumbles: [],
    seesaws: [
      { id: 's1-see1', x: 38.5, y: 2.55, z: 0, length: 7.4, width: 3.4, maxAngle: 0.36 },
    ],
    spinners: [],
    switches: [
      { id: 's1-sw1', x: 45.6, y: 3.6, z: -1.8, radius: 0.85 },
      { id: 's1-sw2', x: 45.6, y: 3.6, z: 1.8, radius: 0.85 },
    ],
    crackedWalls: [
      { id: 's1-wall1', x: 29.0, y: 2.4, z: 0, w: 0.9, h: 2.8, d: 5.4 },
    ],
    lasers: [],
    winds: [],
    enemies: [],
    coins: [
      { id: 's1-c1', x: 5.5, y: 1.9, z: 0 },
      { id: 's1-c2', x: 14.0, y: 4.4, z: 0 },
      { id: 's1-c3', x: 23.4, y: 5.2, z: 0 },
      { id: 's1-c4', x: 25.4, y: 4.8, z: 0 },
      { id: 's1-c5', x: 38.5, y: 4.6, z: 0 },
      { id: 's1-c6', x: 50.5, y: 5.0, z: 0 },
    ],
    checkpoint: { id: 's1-cp', x: 17.6, y: 3.1, z: 0 },
    goal: { x: 56.8, y: 3.6, z: 0, radius: 1.9 },
  },

  // =========================================================================
  // STAGE 2: LAGUNA PALANG (Tropical Lagoon — Spinning Sweepers, Moving Rafts, Lift)
  // =========================================================================
  {
    id: 'laguna-palang',
    index: 1,
    name: 'Laguna Palang',
    subtitle: 'Palang Putar 3D, Rakit Melayang & Lift Laguna',
    hint: 'Lompati Palang Putar pakai 🦘 A! Regangkan tali buat sapu Awan Galau ⚡ di atas laguna!',
    theme: 'lagoon',
    spawnPoints: [
      { x: -1.9, y: 0.1, z: 0.45 },
      { x: 0.3, y: 0.1, z: -0.45 },
      { x: -2.5, y: 0.1, z: -1.0 },
      { x: 0.8, y: 0.1, z: 1.0 },
    ],
    platforms: [
      { id: 's2-start', x: 0, y: 0, z: 0, w: 7.6, h: 3.0, d: 6.0, style: 'wood' },
      { id: 's2-spin1', x: 10.5, y: 0, z: 0, w: 9.2, h: 3.2, d: 7.8, style: 'stone' },
      {
        id: 's2-raft1',
        x: 18.4,
        y: 0.2,
        z: 0,
        w: 4.2,
        h: 0.85,
        d: 3.8,
        style: 'wood',
        moveZ: 2.0,
        moveSpeed: 1.25,
        movePhase: 0,
      },
      {
        id: 's2-raft2',
        x: 24.4,
        y: 0.5,
        z: 0,
        w: 4.2,
        h: 0.85,
        d: 3.8,
        style: 'wood',
        moveX: 1.4,
        moveSpeed: 1.35,
        movePhase: 1.3,
      },
      { id: 's2-cp-pier', x: 31.4, y: 0.6, z: 0, w: 6.8, h: 3.4, d: 6.4, style: 'wood' },
      {
        id: 's2-lift',
        x: 37.4,
        y: 2.2,
        z: 0,
        w: 4.4,
        h: 0.9,
        d: 4.4,
        style: 'gold',
        moveY: 1.6,
        moveSpeed: 1.2,
        movePhase: -Math.PI / 2,
      },
      { id: 's2-spin2', x: 45.6, y: 3.6, z: 0, w: 9.6, h: 5.8, d: 7.8, style: 'stone' },
      { id: 's2-goal', x: 57.2, y: 3.6, z: 0, w: 7.0, h: 5.8, d: 6.4, style: 'gold' },
    ],
    crumbles: [],
    seesaws: [],
    spinners: [
      {
        id: 's2-bar1',
        x: 10.5,
        y: 0,
        z: 0,
        radius: 3.7,
        speedRad: 1.48,
        startAngle: 0.4,
        beamHeight: 0.62,
        doubleBar: false,
      },
      {
        id: 's2-bar2',
        x: 45.6,
        y: 3.6,
        z: 0,
        radius: 3.8,
        speedRad: -1.35,
        startAngle: 0.9,
        beamHeight: 0.62,
        doubleBar: true,
      },
    ],
    switches: [],
    crackedWalls: [],
    lasers: [],
    winds: [],
    enemies: [
      {
        id: 's2-e1',
        ax: 21.4,
        ay: 1.25,
        az: -2.2,
        bx: 21.4,
        by: 1.25,
        bz: 2.2,
        radius: 0.68,
        speed: 1.65,
        phase: 0,
      },
      {
        id: 's2-e2',
        ax: 45.6,
        ay: 4.8,
        az: -2.8,
        bx: 45.6,
        by: 4.8,
        bz: 2.8,
        radius: 0.68,
        speed: 1.8,
        phase: 1.7,
      },
    ],
    coins: [
      { id: 's2-c1', x: 10.5, y: 1.9, z: -2.0 },
      { id: 's2-c2', x: 10.5, y: 1.9, z: 2.0 },
      { id: 's2-c3', x: 21.4, y: 2.0, z: 0 },
      { id: 's2-c4', x: 37.4, y: 4.9, z: 0 },
      { id: 's2-c5', x: 45.6, y: 5.5, z: 0 },
      { id: 's2-c6', x: 52.1, y: 5.1, z: 0 },
    ],
    checkpoint: { id: 's2-cp', x: 31.4, y: 0.6, z: 0 },
    goal: { x: 58.3, y: 3.6, z: 0, radius: 1.9 },
  },

  // =========================================================================
  // STAGE 3: TEBING BADAI (Golden Canyon — Gusting Wind, Crumbles, Seesaw, Crystal Wall)
  // =========================================================================
  {
    id: 'tebing-badai',
    index: 2,
    name: 'Tebing Badai',
    subtitle: 'Angin Badai Berkala, Batu Rapuh & Tebing Jungkit',
    hint: 'Awas hembusan angin badai! Tahan ⚓ JANGKAR saat pita angin menyala, lalu kebut lewati batu rapuh!',
    theme: 'canyon',
    spawnPoints: [
      { x: -1.9, y: 0.1, z: 0.45 },
      { x: 0.3, y: 0.1, z: -0.45 },
      { x: -2.5, y: 0.1, z: -1.0 },
      { x: 0.8, y: 0.1, z: 1.0 },
    ],
    platforms: [
      { id: 's3-start', x: 0, y: 0, z: 0, w: 7.6, h: 4.2, d: 6.2, style: 'stone' },
      { id: 's3-wind-bridge', x: 10.0, y: 0.2, z: 0, w: 10.4, h: 1.2, d: 3.6, style: 'wood' },
      { id: 's3-cp-mesa', x: 31.2, y: 1.8, z: 0, w: 7.0, h: 5.5, d: 6.4, style: 'stone' },
      { id: 's3-spire', x: 44.6, y: 3.2, z: 0, w: 5.6, h: 6.2, d: 5.4, style: 'stone' },
      { id: 's3-spin-mesa', x: 52.2, y: 3.2, z: 0, w: 7.8, h: 6.2, d: 6.8, style: 'stone' },
      { id: 's3-goal', x: 60.8, y: 3.6, z: 0, w: 7.0, h: 6.5, d: 6.6, style: 'gold' },
    ],
    crumbles: [
      { id: 's3-cr1', x: 18.2, y: 0.4, z: 0, w: 3.2, h: 1.0, d: 3.6, style: 'stone' },
      { id: 's3-cr2', x: 22.0, y: 1.0, z: 0.5, w: 3.2, h: 1.0, d: 3.6, style: 'stone' },
      { id: 's3-cr3', x: 25.8, y: 1.6, z: -0.4, w: 3.2, h: 1.0, d: 3.6, style: 'stone' },
    ],
    seesaws: [
      { id: 's3-see1', x: 38.4, y: 2.05, z: 0, length: 7.2, width: 3.4, maxAngle: 0.36 },
    ],
    spinners: [
      {
        id: 's3-bar1',
        x: 52.2,
        y: 3.2,
        z: 0,
        radius: 3.2,
        speedRad: 1.62,
        startAngle: 0.2,
        beamHeight: 0.62,
        doubleBar: false,
      },
    ],
    switches: [],
    crackedWalls: [
      { id: 's3-wall1', x: 46.2, y: 3.2, z: 0, w: 0.9, h: 2.8, d: 4.8 },
    ],
    lasers: [],
    winds: [
      {
        id: 's3-w1',
        x: 10.0,
        y: 0.2,
        z: 0,
        w: 9.8,
        h: 4.5,
        d: 6.0,
        fx: 0,
        fz: 22.5,
        gustPeriodSec: 4.6,
        gustActiveSec: 2.0,
      },
      {
        id: 's3-w2',
        x: 44.6,
        y: 3.2,
        z: 0,
        w: 5.4,
        h: 4.5,
        d: 6.0,
        fx: -13.0,
        fz: 14.0,
        gustPeriodSec: 4.4,
        gustActiveSec: 1.8,
      },
    ],
    enemies: [
      {
        id: 's3-e1',
        ax: 31.2,
        ay: 2.9,
        az: -2.4,
        bx: 31.2,
        by: 2.9,
        bz: 2.4,
        radius: 0.68,
        speed: 1.9,
        phase: 0.3,
      },
    ],
    coins: [
      { id: 's3-c1', x: 10.0, y: 1.5, z: -0.9 },
      { id: 's3-c2', x: 18.2, y: 2.0, z: 0 },
      { id: 's3-c3', x: 25.8, y: 3.2, z: -0.4 },
      { id: 's3-c4', x: 38.4, y: 4.2, z: 0 },
      { id: 's3-c5', x: 52.2, y: 5.1, z: 0 },
      { id: 's3-c6', x: 56.8, y: 5.0, z: 0 },
    ],
    checkpoint: { id: 's3-cp', x: 31.0, y: 1.8, z: 0 },
    goal: { x: 62.0, y: 3.6, z: 0, radius: 1.9 },
  },

  // =========================================================================
  // STAGE 4: MENARA NEON (Cyberpunk Night — Pulsing Lasers, Twin Bridges, Lift & Sweeper)
  // =========================================================================
  {
    id: 'menara-neon',
    index: 3,
    name: 'Menara Neon',
    subtitle: 'Gerbang Laser, Jembatan Kembar & Ketepel Langit',
    hint: 'Lompati laser rendah & bagi jalur di Jembatan Kembar biar tali menyapu koin tengah!',
    theme: 'neon',
    spawnPoints: [
      { x: -1.9, y: 0.1, z: 0.45 },
      { x: 0.3, y: 0.1, z: -0.45 },
      { x: -2.5, y: 0.1, z: -1.0 },
      { x: 0.8, y: 0.1, z: 1.0 },
    ],
    platforms: [
      { id: 's4-start', x: 0, y: 0, z: 0, w: 7.6, h: 3.6, d: 6.4, style: 'neon' },
      { id: 's4-corridor', x: 11.0, y: 0, z: 0, w: 11.6, h: 3.4, d: 5.8, style: 'neon' },
      // South twin bridge (solid narrow rail)
      { id: 's4-south', x: 24.2, y: 0.6, z: 2.4, w: 11.6, h: 1.1, d: 2.5, style: 'neon' },
      { id: 's4-cp-deck', x: 34.8, y: 0.8, z: 0, w: 6.8, h: 4.2, d: 7.0, style: 'neon' },
      {
        id: 's4-lift',
        x: 41.0,
        y: 2.4,
        z: 0,
        w: 4.4,
        h: 0.9,
        d: 4.4,
        style: 'gold',
        moveY: 1.7,
        moveSpeed: 1.32,
        movePhase: -Math.PI / 2,
      },
      { id: 's4-sweep', x: 49.0, y: 4.0, z: 0, w: 9.2, h: 6.2, d: 7.6, style: 'neon' },
      // Far rooftop across 5.6m Ketepel jump
      { id: 's4-goal', x: 63.0, y: 3.6, z: 0, w: 7.8, h: 6.2, d: 6.8, style: 'gold' },
    ],
    crumbles: [
      // North twin bridge (3 crumbling neon pads)
      { id: 's4-cr1', x: 20.2, y: 0.6, z: -2.4, w: 3.2, h: 1.0, d: 2.5, style: 'neon' },
      { id: 's4-cr2', x: 24.2, y: 0.6, z: -2.4, w: 3.2, h: 1.0, d: 2.5, style: 'neon' },
      { id: 's4-cr3', x: 28.2, y: 0.6, z: -2.4, w: 3.2, h: 1.0, d: 2.5, style: 'neon' },
    ],
    seesaws: [],
    spinners: [
      {
        id: 's4-bar1',
        x: 49.0,
        y: 4.0,
        z: 0,
        radius: 3.6,
        speedRad: 1.58,
        startAngle: 0.5,
        beamHeight: 0.62,
        doubleBar: true,
      },
    ],
    switches: [],
    crackedWalls: [
      { id: 's4-wall1', x: 60.8, y: 3.6, z: 0, w: 0.9, h: 2.8, d: 5.6 },
    ],
    lasers: [
      {
        id: 's4-l1',
        x: 8.2,
        y: 0,
        z: 0,
        spanZ: 5.4,
        beamHeight: 0.68,
        tall: false,
        onSec: 2.0,
        offSec: 1.4,
        phaseOffset: 0,
      },
      {
        id: 's4-l2',
        x: 13.8,
        y: 0,
        z: 0,
        spanZ: 5.4,
        beamHeight: 1.1,
        tall: true,
        onSec: 1.7,
        offSec: 1.7,
        phaseOffset: 1.5,
      },
      {
        id: 's4-l3',
        x: 24.2,
        y: 0.6,
        z: 2.4,
        spanZ: 2.4,
        beamHeight: 0.65,
        tall: false,
        onSec: 1.8,
        offSec: 1.5,
        phaseOffset: 0.8,
      },
    ],
    winds: [],
    enemies: [
      {
        id: 's4-e1',
        ax: 11.0,
        ay: 1.1,
        az: -2.2,
        bx: 11.0,
        by: 1.1,
        bz: 2.2,
        radius: 0.65,
        speed: 1.9,
        phase: 0,
      },
    ],
    coins: [
      { id: 's4-c1', x: 8.2, y: 2.0, z: 0 },
      // Center chasm coins between twin bridges (rope sweep!)
      { id: 's4-c2', x: 20.8, y: 1.4, z: 0 },
      { id: 's4-c3', x: 24.2, y: 1.4, z: 0 },
      { id: 's4-c4', x: 27.6, y: 1.4, z: 0 },
      { id: 's4-c5', x: 49.0, y: 5.9, z: 0 },
      { id: 's4-c6', x: 56.4, y: 6.2, z: 0 },
    ],
    checkpoint: { id: 's4-cp', x: 34.6, y: 0.8, z: 0 },
    goal: { x: 64.5, y: 3.6, z: 0, radius: 1.9 },
  },

  // =========================================================================
  // STAGE 5: PUNCAK PELAMINAN (Rainbow Cloud Citadel — Grand Co-op Finale!)
  // =========================================================================
  {
    id: 'puncak-pelaminan',
    index: 4,
    name: 'Puncak Pelaminan',
    subtitle: 'Ujian Akhir Semua Mekanik Menuju Gerbang Pelaminan!',
    hint: 'Stage terakhir! Gabungkan Jungkat-Jungkit, Lompat Palang, Ketepel Cinta, & lift emas menuju Pelaminan!',
    theme: 'cloud',
    spawnPoints: [
      { x: -2.0, y: 0.1, z: 0.45 },
      { x: 0.4, y: 0.1, z: -0.45 },
      { x: -2.6, y: 0.1, z: -1.0 },
      { x: 0.9, y: 0.1, z: 1.0 },
    ],
    platforms: [
      { id: 's5-start', x: 0, y: 0, z: 0, w: 7.8, h: 3.2, d: 6.4, style: 'cloud' },
      { id: 's5-skydeck', x: 14.6, y: 1.8, z: 0, w: 6.8, h: 4.2, d: 6.4, style: 'cloud' },
      { id: 's5-spincloud', x: 24.4, y: 1.8, z: 0, w: 9.2, h: 4.4, d: 7.6, style: 'cloud' },
      { id: 's5-cp-sanct', x: 40.2, y: 3.2, z: 0, w: 6.8, h: 5.4, d: 6.6, style: 'gold' },
      {
        id: 's5-rainbow-bridge',
        x: 45.6,
        y: 3.2,
        z: 0,
        w: 4.6,
        h: 0.9,
        d: 3.8,
        style: 'gold',
        requiresSwitches: true,
      },
      { id: 's5-crystal-isle', x: 51.8, y: 3.2, z: 0, w: 7.4, h: 5.5, d: 6.4, style: 'cloud' },
      {
        id: 's5-lift',
        x: 58.6,
        y: 4.7,
        z: 0,
        w: 4.4,
        h: 0.9,
        d: 4.4,
        style: 'gold',
        moveY: 1.6,
        moveSpeed: 1.35,
        movePhase: -Math.PI / 2,
      },
      { id: 's5-altar', x: 66.4, y: 6.2, z: 0, w: 9.2, h: 7.5, d: 7.8, style: 'gold' },
    ],
    crumbles: [
      { id: 's5-cr1', x: 31.4, y: 2.2, z: -0.4, w: 3.0, h: 1.0, d: 3.6, style: 'cloud' },
      { id: 's5-cr2', x: 35.0, y: 2.8, z: 0.4, w: 3.0, h: 1.0, d: 3.6, style: 'cloud' },
    ],
    seesaws: [
      { id: 's5-see1', x: 7.8, y: 0.45, z: 0, length: 7.4, width: 3.4, maxAngle: 0.36 },
    ],
    spinners: [
      {
        id: 's5-bar1',
        x: 24.4,
        y: 1.8,
        z: 0,
        radius: 3.6,
        speedRad: -1.55,
        startAngle: 0.3,
        beamHeight: 0.62,
        doubleBar: true,
      },
    ],
    switches: [
      { id: 's5-sw1', x: 40.4, y: 3.2, z: -2.0, radius: 0.85 },
      { id: 's5-sw2', x: 40.4, y: 3.2, z: 2.0, radius: 0.85 },
    ],
    crackedWalls: [
      { id: 's5-wall1', x: 53.8, y: 3.2, z: 0, w: 0.9, h: 2.8, d: 5.4 },
    ],
    lasers: [
      {
        id: 's5-l1',
        x: 50.4,
        y: 3.2,
        z: 0,
        spanZ: 5.8,
        beamHeight: 0.68,
        tall: false,
        onSec: 1.9,
        offSec: 1.5,
        phaseOffset: 0.4,
      },
    ],
    winds: [
      {
        id: 's5-w1',
        x: 14.6,
        y: 1.8,
        z: 0,
        w: 6.4,
        h: 4.5,
        d: 6.2,
        fx: 0,
        fz: -19.5,
        gustPeriodSec: 4.2,
        gustActiveSec: 1.8,
      },
    ],
    enemies: [
      {
        id: 's5-e1',
        ax: 14.6,
        ay: 2.9,
        az: -2.2,
        bx: 14.6,
        by: 2.9,
        bz: 2.2,
        radius: 0.66,
        speed: 1.85,
        phase: 0.6,
      },
      {
        id: 's5-e2',
        ax: 64.0,
        ay: 7.4,
        az: -2.6,
        bx: 64.0,
        by: 7.4,
        bz: 2.6,
        radius: 0.68,
        speed: 2.0,
        phase: 1.4,
      },
    ],
    coins: [
      { id: 's5-c1', x: 7.8, y: 2.6, z: 0 },
      { id: 's5-c2', x: 24.4, y: 3.8, z: 0 },
      { id: 's5-c3', x: 33.2, y: 4.1, z: 0 },
      { id: 's5-c4', x: 45.6, y: 4.6, z: 0 },
      { id: 's5-c5', x: 58.6, y: 7.4, z: 0 },
      { id: 's5-c6', x: 65.0, y: 8.2, z: 0 },
    ],
    checkpoint: { id: 's5-cp', x: 39.8, y: 3.2, z: 0 },
    goal: { x: 68.0, y: 6.2, z: 0, radius: 2.1, isWeddingArch: true },
  },
];
