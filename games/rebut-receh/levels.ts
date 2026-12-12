import type { RecehMapId } from './config';

export interface TerraceDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color?: number;
  topColor?: number;
  hasRamp?: 'north' | 'south' | 'east' | 'west';
}

export interface TrampolineDef {
  id: string;
  x: number;
  z: number;
  baseY: number;
  radius: number;
  bounceVy?: number;
}

export interface CannonDef {
  id: string;
  x: number;
  z: number;
  y: number;
  dirX: number;
  dirZ: number;
  intervalSec: number;
  phaseOffsetSec: number;
  speed: number;
}

export interface PuddleDef {
  id: string;
  x: number;
  z: number;
  radius: number;
}

export interface TotemDef {
  id: string;
  x: number;
  z: number;
  baseY: number;
  pillarRadius: number;
  armLength: number;
  armHeight: number;
  angularSpeed: number;
  initialAngle: number;
}

export interface FountainDef {
  id: string;
  x: number;
  z: number;
  baseY: number;
  intervalSec: number;
  burstCount: number;
}

export interface BoosterDef {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  dirX: number;
  dirZ: number;
  baseY: number;
}

export interface MapPropDef {
  kind:
    | 'palm'
    | 'stall'
    | 'lantern'
    | 'mast'
    | 'barrel'
    | 'pillar'
    | 'torch'
    | 'neon_tower'
    | 'arch';
  x: number;
  z: number;
  y?: number;
  scale?: number;
  color?: number;
  rotY?: number;
}

export interface VaultZoneDef {
  x: number;
  z: number;
  radius: number;
  y: number;
}

export interface RecehMapPalette {
  skyColor: number;
  fogColor: number;
  waterColor: number;
  floorColor: number;
  floorAltColor: number;
  rimColor: number;
  terraceColor: number;
  terraceTopColor: number;
  accentColor: number;
  sunColor: number;
  hemiSky: number;
  hemiGround: number;
  isNight: boolean;
}

export interface RecehMapDef {
  id: RecehMapId;
  name: string;
  badge: string;
  difficulty: 'Santai' | 'Menantang' | 'Rusuh' | 'Ekstrem';
  tagline: string;
  description: string;
  width: number;
  depth: number;
  palette: RecehMapPalette;
  terraces: TerraceDef[];
  trampolines: TrampolineDef[];
  cannons: CannonDef[];
  puddles: PuddleDef[];
  totems: TotemDef[];
  fountains: FountainDef[];
  boosters: BoosterDef[];
  props: MapPropDef[];
  vaults: {
    gold: VaultZoneDef;
    ruby: VaultZoneDef;
  };
  coinWeights: {
    silver: number;
    gold: number;
    diamond: number;
    crown: number;
  };
  magnetBias: number;
  giantCrateChance: number;
  bombRollSpeed: number;
}

export const RECEH_MAPS: RecehMapDef[] = [
  {
    id: 'pasar_koin',
    name: 'Pasar Koin Nusantara',
    badge: '🪙 Santai',
    difficulty: 'Santai',
    tagline: 'Alun-alun cerah bertingkat dengan 2 trampolin, peti jatuh, & bom menggelinding!',
    description:
      'Alun-alun pasar rakyat yang meriah! Lompat ke panggung tengah lewat 2 trampolin, pecahkan peti kayu dari langit, dan hindari bom menggelinding.',
    width: 24,
    depth: 16,
    palette: {
      skyColor: 0x62d0ff,
      fogColor: 0x7bd8ff,
      waterColor: 0x1ca7ec,
      floorColor: 0xffe8b6,
      floorAltColor: 0xf4d38e,
      rimColor: 0xd47b3f,
      terraceColor: 0xc96f32,
      terraceTopColor: 0xffd23f,
      accentColor: 0xff6b4a,
      sunColor: 0xfff5d6,
      hemiSky: 0xbfefff,
      hemiGround: 0xd99b52,
      isNight: false,
    },
    terraces: [
      {
        id: 'center_stage',
        x: 0,
        z: 0,
        w: 6.8,
        d: 5.0,
        h: 1.45,
        color: 0xc96f32,
        topColor: 0xffd23f,
        hasRamp: 'south',
      },
      {
        id: 'west_deck',
        x: -8.2,
        z: -4.2,
        w: 4.4,
        d: 3.8,
        h: 0.9,
        color: 0xb85d2b,
        topColor: 0xffb703,
      },
      {
        id: 'east_deck',
        x: 8.2,
        z: -4.2,
        w: 4.4,
        d: 3.8,
        h: 0.9,
        color: 0xb85d2b,
        topColor: 0xffb703,
      },
    ],
    trampolines: [
      { id: 'tramp_left', x: -5.4, z: 0.6, baseY: 0, radius: 1.15 },
      { id: 'tramp_right', x: 5.4, z: 0.6, baseY: 0, radius: 1.15 },
    ],
    cannons: [],
    puddles: [],
    totems: [],
    fountains: [],
    boosters: [],
    props: [
      { kind: 'arch', x: 0, z: -8.6, color: 0xff6b4a },
      { kind: 'stall', x: -9.8, z: -8.4, color: 0xff6b4a },
      { kind: 'stall', x: 9.8, z: -8.4, color: 0x2ec4b6 },
      { kind: 'palm', x: -13.2, z: -6.5, scale: 1.15 },
      { kind: 'palm', x: 13.2, z: -6.5, scale: 1.1 },
      { kind: 'palm', x: -13.0, z: 5.8, scale: 1.0 },
      { kind: 'palm', x: 13.0, z: 5.8, scale: 1.05 },
      { kind: 'lantern', x: -4.2, z: -8.2, color: 0xffd23f },
      { kind: 'lantern', x: 4.2, z: -8.2, color: 0xffd23f },
    ],
    vaults: {
      gold: { x: -9.6, z: 5.2, radius: 1.65, y: 0 },
      ruby: { x: 9.6, z: 5.2, radius: 1.65, y: 0 },
    },
    coinWeights: { silver: 0.56, gold: 0.30, diamond: 0.10, crown: 0.04 },
    magnetBias: 0.5,
    giantCrateChance: 0.2,
    bombRollSpeed: 3.8,
  },

  {
    id: 'teluk_bajak_laut',
    name: 'Teluk Bajak Laut',
    badge: '🏴‍☠️ Menantang',
    difficulty: 'Menantang',
    tagline: 'Geladak kapal & pulau pasir dengan meriam bom, peti raksasa, & genangan air!',
    description:
      'Rebutan harta di geladak kapal bajak laut! Lompati bom meriam yang menggelinding, waspadai genangan air lambat, & pecahkan peti harta raksasa.',
    width: 25,
    depth: 16.5,
    palette: {
      skyColor: 0xff9f68,
      fogColor: 0xffb385,
      waterColor: 0x0b7fab,
      floorColor: 0xc98a4b,
      floorAltColor: 0xb6773a,
      rimColor: 0x5c361c,
      terraceColor: 0x7c4a26,
      terraceTopColor: 0xe6b873,
      accentColor: 0xe63946,
      sunColor: 0xffd9a0,
      hemiSky: 0xffcf9f,
      hemiGround: 0x456b7d,
      isNight: false,
    },
    terraces: [
      {
        id: 'bow_deck',
        x: 0,
        z: -4.8,
        w: 8.6,
        d: 4.2,
        h: 1.55,
        color: 0x6b3e1f,
        topColor: 0xdca45a,
        hasRamp: 'south',
      },
      {
        id: 'port_platform',
        x: -8.6,
        z: 2.2,
        w: 4.6,
        d: 4.8,
        h: 1.1,
        color: 0x7a4824,
        topColor: 0xe2b169,
      },
      {
        id: 'starboard_platform',
        x: 8.6,
        z: 2.2,
        w: 4.6,
        d: 4.8,
        h: 1.1,
        color: 0x7a4824,
        topColor: 0xe2b169,
      },
    ],
    trampolines: [
      { id: 'net_left', x: -5.4, z: -2.4, baseY: 0, radius: 1.15 },
      { id: 'net_right', x: 5.4, z: -2.4, baseY: 0, radius: 1.15 },
    ],
    cannons: [
      {
        id: 'cannon_west',
        x: -11.4,
        z: -1.4,
        y: 0.7,
        dirX: 1,
        dirZ: 0.14,
        intervalSec: 5.4,
        phaseOffsetSec: 2.0,
        speed: 6.4,
      },
      {
        id: 'cannon_east',
        x: 11.4,
        z: 1.6,
        y: 0.7,
        dirX: -1,
        dirZ: -0.14,
        intervalSec: 5.4,
        phaseOffsetSec: 4.6,
        speed: 6.4,
      },
    ],
    puddles: [
      { id: 'puddle_center_left', x: -2.6, z: 2.8, radius: 2.25 },
      { id: 'puddle_center_right', x: 2.6, z: 2.8, radius: 2.25 },
    ],
    totems: [],
    fountains: [],
    boosters: [],
    props: [
      { kind: 'mast', x: 0, z: -7.5, scale: 1.2 },
      { kind: 'barrel', x: -10.8, z: -6.4 },
      { kind: 'barrel', x: 10.8, z: -6.4 },
      { kind: 'palm', x: -14.0, z: -4.2, scale: 1.2 },
      { kind: 'palm', x: 14.0, z: 4.2, scale: 1.15 },
      { kind: 'torch', x: -4.8, z: -7.8, color: 0xff6b4a },
      { kind: 'torch', x: 4.8, z: -7.8, color: 0xff6b4a },
    ],
    vaults: {
      gold: { x: -8.6, z: 2.2, radius: 1.55, y: 1.1 },
      ruby: { x: 8.6, z: 2.2, radius: 1.55, y: 1.1 },
    },
    coinWeights: { silver: 0.48, gold: 0.34, diamond: 0.13, crown: 0.05 },
    magnetBias: 0.45,
    giantCrateChance: 0.55,
    bombRollSpeed: 5.2,
  },

  {
    id: 'kuil_emas',
    name: 'Kuil Emas Kuno',
    badge: '🏛️ Rusuh',
    difficulty: 'Rusuh',
    tagline: 'Kuil bertingkat dengan totem putar pemantul, air mancur koin, & lompatan antar-teras!',
    description:
      'Naiki teras piramida emas! Lompati balok totem putar pemantul, panen semburan air mancur koin dari altar puncak, & manfaatkan 4 trampolin sudut.',
    width: 25,
    depth: 17,
    palette: {
      skyColor: 0xf4a261,
      fogColor: 0xe9c46a,
      waterColor: 0x2a9d8f,
      floorColor: 0xd6b87c,
      floorAltColor: 0xc2a162,
      rimColor: 0x6b5835,
      terraceColor: 0x8f7748,
      terraceTopColor: 0xffd166,
      accentColor: 0x2ec4b6,
      sunColor: 0xffe8a3,
      hemiSky: 0xffe4b5,
      hemiGround: 0x5c4f31,
      isNight: false,
    },
    terraces: [
      {
        id: 'temple_tier1',
        x: 0,
        z: 0,
        w: 11.4,
        d: 8.6,
        h: 1.1,
        color: 0x8f7748,
        topColor: 0xe6c97a,
        hasRamp: 'south',
      },
      {
        id: 'temple_altar',
        x: 0,
        z: 0,
        w: 5.2,
        d: 4.2,
        h: 2.15,
        color: 0xa68938,
        topColor: 0xffd23f,
      },
    ],
    trampolines: [
      { id: 'temple_tramp_nw', x: -8.2, z: -4.6, baseY: 0, radius: 1.15, bounceVy: 17.0 },
      { id: 'temple_tramp_ne', x: 8.2, z: -4.6, baseY: 0, radius: 1.15, bounceVy: 17.0 },
      { id: 'temple_tramp_sw', x: -8.2, z: 4.6, baseY: 0, radius: 1.15, bounceVy: 17.0 },
      { id: 'temple_tramp_se', x: 8.2, z: 4.6, baseY: 0, radius: 1.15, bounceVy: 17.0 },
    ],
    cannons: [],
    puddles: [],
    totems: [
      {
        id: 'totem_west',
        x: -7.6,
        z: 0,
        baseY: 0,
        pillarRadius: 0.62,
        armLength: 3.1,
        armHeight: 0.65,
        angularSpeed: 1.65,
        initialAngle: 0,
      },
      {
        id: 'totem_east',
        x: 7.6,
        z: 0,
        baseY: 0,
        pillarRadius: 0.62,
        armLength: 3.1,
        armHeight: 0.65,
        angularSpeed: -1.65,
        initialAngle: Math.PI / 2,
      },
    ],
    fountains: [
      {
        id: 'gold_fountain',
        x: 0,
        z: 0,
        baseY: 2.15,
        intervalSec: 5.2,
        burstCount: 6,
      },
    ],
    boosters: [],
    props: [
      { kind: 'pillar', x: -11.4, z: -7.4, scale: 1.25 },
      { kind: 'pillar', x: 11.4, z: -7.4, scale: 1.25 },
      { kind: 'pillar', x: -11.4, z: 7.4, scale: 1.1 },
      { kind: 'pillar', x: 11.4, z: 7.4, scale: 1.1 },
      { kind: 'torch', x: -2.4, z: -1.9, y: 2.15, color: 0xffd23f },
      { kind: 'torch', x: 2.4, z: -1.9, y: 2.15, color: 0xffd23f },
    ],
    vaults: {
      gold: { x: -10.2, z: 0, radius: 1.6, y: 0 },
      ruby: { x: 10.2, z: 0, radius: 1.6, y: 0 },
    },
    coinWeights: { silver: 0.38, gold: 0.42, diamond: 0.14, crown: 0.06 },
    magnetBias: 0.55,
    giantCrateChance: 0.35,
    bombRollSpeed: 5.0,
  },

  {
    id: 'kota_neon',
    name: 'Kota Neon Jackpot',
    badge: '⚡ Ekstrem',
    difficulty: 'Ekstrem',
    tagline: 'Plaza neon malam dengan jalur booster, menara trampolin, magnet, & hujan berlian 2×!',
    description:
      'Malam penuh jackpot di plaza cyber-neon! Meluncur di 4 jalur booster kecepatan, melesat ke menara trampolin, sedot koin pakai magnet, & panen hujan berlian!',
    width: 26,
    depth: 17,
    palette: {
      skyColor: 0x0e0b24,
      fogColor: 0x161136,
      waterColor: 0x1b1448,
      floorColor: 0x20194a,
      floorAltColor: 0x2a2161,
      rimColor: 0x00f5d4,
      terraceColor: 0x2e1f5e,
      terraceTopColor: 0xff2a85,
      accentColor: 0x00f5d4,
      sunColor: 0x8be9fd,
      hemiSky: 0x9b5de5,
      hemiGround: 0x120d2e,
      isNight: true,
    },
    terraces: [
      {
        id: 'neon_tower_center',
        x: 0,
        z: -0.6,
        w: 5.6,
        d: 4.4,
        h: 2.3,
        color: 0x351e6e,
        topColor: 0x00f5d4,
      },
      {
        id: 'neon_deck_left',
        x: -8.6,
        z: -3.2,
        w: 5.0,
        d: 5.0,
        h: 1.35,
        color: 0x2d1b5c,
        topColor: 0xff2a85,
        hasRamp: 'south',
      },
      {
        id: 'neon_deck_right',
        x: 8.6,
        z: -3.2,
        w: 5.0,
        d: 5.0,
        h: 1.35,
        color: 0x2d1b5c,
        topColor: 0xff2a85,
        hasRamp: 'south',
      },
    ],
    trampolines: [
      { id: 'neon_tramp_w', x: -4.6, z: -0.6, baseY: 0, radius: 1.15, bounceVy: 17.5 },
      { id: 'neon_tramp_e', x: 4.6, z: -0.6, baseY: 0, radius: 1.15, bounceVy: 17.5 },
      { id: 'neon_tramp_s', x: 0, z: 4.8, baseY: 0, radius: 1.2, bounceVy: 17.5 },
    ],
    cannons: [],
    puddles: [],
    totems: [],
    fountains: [],
    boosters: [
      { id: 'boost_north_l', x: -3.2, z: -6.2, w: 5.2, d: 1.8, dirX: 1, dirZ: 0, baseY: 0 },
      { id: 'boost_north_r', x: 3.2, z: -6.2, w: 5.2, d: 1.8, dirX: -1, dirZ: 0, baseY: 0 },
      { id: 'boost_south_l', x: -6.4, z: 5.6, w: 5.4, d: 1.8, dirX: 1, dirZ: 0, baseY: 0 },
      { id: 'boost_south_r', x: 6.4, z: 5.6, w: 5.4, d: 1.8, dirX: -1, dirZ: 0, baseY: 0 },
    ],
    props: [
      { kind: 'neon_tower', x: -13.6, z: -7.5, color: 0xff2a85, scale: 1.3 },
      { kind: 'neon_tower', x: 13.6, z: -7.5, color: 0x00f5d4, scale: 1.35 },
      { kind: 'neon_tower', x: -13.8, z: 6.2, color: 0xffd23f, scale: 1.1 },
      { kind: 'neon_tower', x: 13.8, z: 6.2, color: 0x9b5de5, scale: 1.15 },
      { kind: 'arch', x: 0, z: -8.9, color: 0x00f5d4 },
    ],
    vaults: {
      gold: { x: -10.2, z: 5.6, radius: 1.65, y: 0 },
      ruby: { x: 10.2, z: 5.6, radius: 1.65, y: 0 },
    },
    coinWeights: { silver: 0.28, gold: 0.34, diamond: 0.30, crown: 0.08 },
    magnetBias: 0.72,
    giantCrateChance: 0.4,
    bombRollSpeed: 6.0,
  },
];

export function getRecehMap(id: RecehMapId): RecehMapDef {
  return RECEH_MAPS.find((m) => m.id === id) ?? RECEH_MAPS[0]!;
}

/**
 * Compute terrain floor elevation at (x, z) including raised terraces and gentle ramps.
 */
export function sampleTerrainHeight(map: RecehMapDef, x: number, z: number, currentY = Infinity): number {
  let maxH = 0;
  for (const t of map.terraces) {
    const halfW = t.w * 0.5;
    const halfD = t.d * 0.5;
    if (
      x >= t.x - halfW &&
      x <= t.x + halfW &&
      z >= t.z - halfD &&
      z <= t.z + halfD
    ) {
      if (t.h <= currentY + 0.45) {
        if (t.h > maxH) maxH = t.h;
      }
    }

    // Optional south ramp for effortless walking onto key terraces (joystick-only friendly!)
    if (t.hasRamp === 'south') {
      const rampW = Math.min(2.8, t.w * 0.48);
      const rampLen = 2.4;
      const rampZMin = t.z + halfD;
      const rampZMax = rampZMin + rampLen;
      if (
        x >= t.x - rampW * 0.5 &&
        x <= t.x + rampW * 0.5 &&
        z >= rampZMin &&
        z <= rampZMax
      ) {
        const progress = 1 - (z - rampZMin) / rampLen;
        const rampH = Math.max(0, Math.min(t.h, progress * t.h));
        if (rampH <= currentY + 0.55 && rampH > maxH) {
          maxH = rampH;
        }
      }
    }
  }
  return maxH;
}
