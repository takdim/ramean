import type { LootTypeDef, MalingMapId } from './config';

export interface WallRect {
  id: string;
  x: number; // center X
  z: number; // center Z
  w: number; // width along X
  d: number; // depth along Z
  h: number; // height along Y
  style: 'wall' | 'shelf' | 'crate' | 'marble' | 'hedge' | 'bed' | 'counter';
  blocksVision?: boolean; // default true
}

export interface CreakZone {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface HideSpotDef {
  id: string;
  x: number;
  z: number;
  kind: 'box' | 'closet' | 'barrel';
}

export interface GuardDef {
  id: string;
  name: string;
  role: 'ibu-kos' | 'satpam' | 'museum' | 'hantu';
  patrol: Array<{ x: number; z: number }>;
  speed: number;
  chaseSpeed: number;
  visionRange: number;
  visionHalfAngleRad: number;
  /** Spectral ghost warden can glide through thin shelves */
  ghostly?: boolean;
}

export interface CctvDef {
  id: string;
  x: number;
  z: number;
  baseAngle: number; // radians in XZ plane (atan2(dz, dx))
  sweepAmp: number; // radians +/- from baseAngle
  sweepSpeed: number; // rad/s
  range: number;
  halfAngleRad: number;
}

export interface LaserGateDef {
  id: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  cycleSec: number;
  onDurationSec: number;
  phaseOffsetSec: number;
}

export interface SwitchDef {
  id: string;
  x: number;
  z: number;
  label: string;
}

export interface LootPadDef {
  id: string;
  x: number;
  z: number;
  pool: Array<LootTypeDef['kind']>;
  isVault?: boolean;
}

export interface MapThemePalette {
  skyTop: string;
  skyBottom: string;
  fogColor: number;
  floorColor: number;
  floorTileAlt: number;
  wallColor: number;
  wallTopColor: number;
  ambientColor: number;
  ambientIntensity: number;
  moonColor: number;
  accentLightHex: number;
  accentLabel: string;
}

export interface MalingMapDef {
  id: MalingMapId;
  name: string;
  badge: string;
  difficulty: 'Santai' | 'Menantang' | 'Rusuh' | 'Horor' | 'Sultan';
  tagline: string;
  width: number; // world spans [-width/2, +width/2]
  depth: number; // world spans [-depth/2, +depth/2]
  coopStarThresholds: [number, number, number];
  palette: MapThemePalette;
  getawayZone: { x: number; z: number; w: number; d: number };
  spawnPoints: Array<{ x: number; z: number }>;
  walls: WallRect[];
  creakZones: CreakZone[];
  hideSpots: HideSpotDef[];
  guards: GuardDef[];
  cctvs: CctvDef[];
  lasers: LaserGateDef[];
  switches: SwitchDef[];
  lootPads: LootPadDef[];
  sultanVaultPad: { x: number; z: number; kind: LootTypeDef['kind'] };
}

function makePerimeterWalls(w: number, d: number, style: WallRect['style']): WallRect[] {
  const t = 0.8;
  const hw = w / 2;
  const hd = d / 2;
  const gateHalfW = 3.5;
  const southWingW = Math.max(2, hw + t - gateHalfW);
  const southWingCenterX = gateHalfW + southWingW / 2;
  return [
    { id: 'bound-n', x: 0, z: -hd - t / 2, w: w + t * 2, d: t, h: 2.4, style },
    // Open driveway gate on south wall so players see the getaway pickup truck!
    { id: 'bound-sl', x: -southWingCenterX, z: hd + t / 2, w: southWingW, d: t, h: 1.3, style },
    { id: 'bound-sr', x: southWingCenterX, z: hd + t / 2, w: southWingW, d: t, h: 1.3, style },
    { id: 'bound-w', x: -hw - t / 2, z: 0, w: t, d: d, h: 2.2, style },
    { id: 'bound-e', x: hw + t / 2, z: 0, w: t, d: d, h: 2.2, style },
  ];
}

export const MALING_MAPS: MalingMapDef[] = [
  // =========================================================================
  // MAP 1: KOSAN IBU GALAK — Warm midnight dorm courtyard, Ibu Kos, creaky wood
  // =========================================================================
  {
    id: 'kosan',
    name: 'Kosan Ibu Galak',
    badge: '🏠 Kosan Ibu Galak',
    difficulty: 'Santai',
    tagline: 'Lantai kayu berdecit, kardus sembunyi, & senter Ibu Kos berompi daster!',
    width: 24,
    depth: 16,
    coopStarThresholds: [1400, 2600, 3900],
    palette: {
      skyTop: '#0E153A',
      skyBottom: '#2B2D5C',
      fogColor: 0x181c3a,
      floorColor: 0x5c4b3b,
      floorTileAlt: 0x514233,
      wallColor: 0xe6d5b8,
      wallTopColor: 0xc29b6e,
      ambientColor: 0x7b89c9,
      ambientIntensity: 0.72,
      moonColor: 0xcfe0ff,
      accentLightHex: 0xffb703,
      accentLabel: 'Kosan Gang Melati',
    },
    getawayZone: { x: 0, z: 6.4, w: 6.4, d: 2.5 },
    spawnPoints: [
      { x: -2.2, z: 5.5 },
      { x: 2.2, z: 5.5 },
      { x: -0.9, z: 6.2 },
      { x: 0.9, z: 6.2 },
      { x: -3.2, z: 6.0 },
      { x: 3.2, z: 6.0 },
    ],
    walls: [
      ...makePerimeterWalls(24, 16, 'wall'),
      // Left bedroom divider with doorways
      { id: 'k-w1', x: -6.5, z: -2.8, w: 0.7, d: 6.2, h: 2.2, style: 'wall' },
      { id: 'k-w2', x: -9.4, z: 0.3, w: 4.0, d: 0.7, h: 2.1, style: 'wall' },
      // Right bedroom divider
      { id: 'k-w3', x: 6.5, z: -2.8, w: 0.7, d: 6.2, h: 2.2, style: 'wall' },
      { id: 'k-w4', x: 9.4, z: 0.3, w: 4.0, d: 0.7, h: 2.1, style: 'wall' },
      // Center lounge counter / sofa island
      { id: 'k-c1', x: 0, z: -1.2, w: 4.2, d: 1.5, h: 1.35, style: 'counter' },
      // Dorm beds (low cover, blocks vision nicely)
      { id: 'k-b1', x: -9.6, z: -5.4, w: 2.6, d: 1.7, h: 1.15, style: 'bed' },
      { id: 'k-b2', x: 9.6, z: -5.4, w: 2.6, d: 1.7, h: 1.15, style: 'bed' },
      // Porch pillars near getaway
      { id: 'k-p1', x: -5.2, z: 3.7, w: 1.3, d: 1.3, h: 1.8, style: 'wall' },
      { id: 'k-p2', x: 5.2, z: 3.7, w: 1.3, d: 1.3, h: 1.8, style: 'wall' },
    ],
    creakZones: [
      { id: 'kc1', x: -3.5, z: -3.2, w: 3.6, d: 2.4 },
      { id: 'kc2', x: 3.5, z: -3.2, w: 3.6, d: 2.4 },
      { id: 'kc3', x: 0, z: 2.1, w: 5.2, d: 1.8 },
    ],
    hideSpots: [
      { id: 'kh1', x: -4.2, z: 0.8, kind: 'box' },
      { id: 'kh2', x: 4.2, z: 0.8, kind: 'box' },
      { id: 'kh3', x: -10.4, z: -1.8, kind: 'closet' },
      { id: 'kh4', x: 10.4, z: -1.8, kind: 'closet' },
      { id: 'kh5', x: 0, z: -6.5, kind: 'box' },
    ],
    guards: [
      {
        id: 'ibu-kos-1',
        name: 'Ibu Kos',
        role: 'ibu-kos',
        patrol: [
          { x: -4.4, z: -5.2 },
          { x: 4.4, z: -5.2 },
          { x: 4.4, z: 1.6 },
          { x: -4.4, z: 1.6 },
        ],
        speed: 2.55,
        chaseSpeed: 4.35,
        visionRange: 5.8,
        visionHalfAngleRad: 0.44,
      },
      {
        id: 'satpam-1',
        name: 'Pak RT',
        role: 'satpam',
        patrol: [
          { x: -9.5, z: 3.6 },
          { x: -9.5, z: -2.2 },
          { x: -8.2, z: 3.6 },
          { x: 8.6, z: 3.6 },
          { x: 9.5, z: -2.2 },
        ],
        speed: 2.35,
        chaseSpeed: 4.2,
        visionRange: 5.4,
        visionHalfAngleRad: 0.4,
      },
    ],
    cctvs: [],
    lasers: [],
    switches: [],
    lootPads: [
      { id: 'kl1', x: -9.6, z: -3.2, pool: ['indomie', 'gitar', 'sepatu'] },
      { id: 'kl2', x: 9.6, z: -3.2, pool: ['indomie', 'ps5', 'sepatu'] },
      { id: 'kl3', x: -8.2, z: -6.2, pool: ['gitar', 'ps5'] },
      { id: 'kl4', x: 8.2, z: -6.2, pool: ['sendal', 'ps5'] },
      { id: 'kl5', x: 0, z: -4.4, pool: ['kulkas', 'piala'], isVault: true },
      { id: 'kl6', x: -3.5, z: -6.2, pool: ['indomie', 'sendal'] },
      { id: 'kl7', x: 3.5, z: -6.2, pool: ['indomie', 'sendal'] },
      { id: 'kl8', x: -9.5, z: 2.2, pool: ['sendal', 'indomie'] },
      { id: 'kl9', x: 9.5, z: 2.2, pool: ['gitar', 'sendal'] },
    ],
    sultanVaultPad: { x: 0, z: -6.0, kind: 'brankas' },
  },

  // =========================================================================
  // MAP 2: MINIMARKET MALAM — Neon aisles, 2 CCTV cameras, power switch
  // =========================================================================
  {
    id: 'minimarket',
    name: 'Minimarket Malam',
    badge: '🏪 Minimarket Malam',
    difficulty: 'Menantang',
    tagline: 'Lorong rak sempit, 2 kamera CCTV, & saklar listrik pemadam alarm!',
    width: 24,
    depth: 16,
    coopStarThresholds: [1700, 3100, 4600],
    palette: {
      skyTop: '#08182E',
      skyBottom: '#13315C',
      fogColor: 0x0f223d,
      floorColor: 0xd8e2ec,
      floorTileAlt: 0xc2d3e2,
      wallColor: 0x2ec4b6,
      wallTopColor: 0xff6b4a,
      ambientColor: 0x90d5ff,
      ambientIntensity: 0.82,
      moonColor: 0xd8f3ff,
      accentLightHex: 0x00f5d4,
      accentLabel: 'Indomaling 24 Jam',
    },
    getawayZone: { x: 0, z: 6.4, w: 6.4, d: 2.5 },
    spawnPoints: [
      { x: -2.2, z: 5.5 },
      { x: 2.2, z: 5.5 },
      { x: -0.9, z: 6.2 },
      { x: 0.9, z: 6.2 },
      { x: -3.2, z: 6.0 },
      { x: 3.2, z: 6.0 },
    ],
    walls: [
      ...makePerimeterWalls(24, 16, 'wall'),
      // 4 grocery aisles
      { id: 'm-s1', x: -7.5, z: -2.5, w: 1.4, d: 6.4, h: 1.9, style: 'shelf' },
      { id: 'm-s2', x: -2.5, z: -2.0, w: 1.4, d: 5.6, h: 1.9, style: 'shelf' },
      { id: 'm-s3', x: 2.5, z: -2.0, w: 1.4, d: 5.6, h: 1.9, style: 'shelf' },
      { id: 'm-s4', x: 7.5, z: -2.5, w: 1.4, d: 6.4, h: 1.9, style: 'shelf' },
      // Checkout counter near front
      { id: 'm-c1', x: -5.8, z: 3.2, w: 3.8, d: 1.2, h: 1.25, style: 'counter' },
      { id: 'm-c2', x: 5.8, z: 3.2, w: 3.8, d: 1.2, h: 1.25, style: 'counter' },
    ],
    creakZones: [
      { id: 'mc1', x: 0, z: -2.0, w: 2.8, d: 4.5 },
    ],
    hideSpots: [
      { id: 'mh1', x: -10.5, z: 1.2, kind: 'box' },
      { id: 'mh2', x: 10.5, z: 1.2, kind: 'box' },
      { id: 'mh3', x: -5.0, z: -6.4, kind: 'box' },
      { id: 'mh4', x: 5.0, z: -6.4, kind: 'box' },
    ],
    guards: [
      {
        id: 'mm-g1',
        name: 'Kasir Galak',
        role: 'satpam',
        patrol: [
          { x: -5.0, z: -6.0 },
          { x: -5.0, z: 1.8 },
          { x: 5.0, z: 1.8 },
          { x: 5.0, z: -6.0 },
        ],
        speed: 2.75,
        chaseSpeed: 4.5,
        visionRange: 6.0,
        visionHalfAngleRad: 0.42,
      },
      {
        id: 'mm-g2',
        name: 'Satpam Shift',
        role: 'satpam',
        patrol: [
          { x: 10.0, z: -5.8 },
          { x: 0.0, z: -6.4 },
          { x: -10.0, z: -5.8 },
          { x: -10.0, z: 2.2 },
          { x: 0.0, z: 2.5 },
          { x: 10.0, z: 2.2 },
        ],
        speed: 2.5,
        chaseSpeed: 4.4,
        visionRange: 5.6,
        visionHalfAngleRad: 0.4,
      },
    ],
    cctvs: [
      {
        id: 'mm-cam1',
        x: -11.4,
        z: -7.4,
        baseAngle: 0.72,
        sweepAmp: 0.55,
        sweepSpeed: 0.85,
        range: 7.5,
        halfAngleRad: 0.34,
      },
      {
        id: 'mm-cam2',
        x: 11.4,
        z: -7.4,
        baseAngle: Math.PI - 0.72,
        sweepAmp: 0.55,
        sweepSpeed: 0.9,
        range: 7.5,
        halfAngleRad: 0.34,
      },
    ],
    lasers: [],
    switches: [
      { id: 'mm-sw1', x: -10.4, z: 4.4, label: 'Saklar CCTV' },
    ],
    lootPads: [
      { id: 'ml1', x: -9.8, z: -4.5, pool: ['indomie', 'sendal', 'sepatu'] },
      { id: 'ml2', x: 9.8, z: -4.5, pool: ['indomie', 'ps5', 'sepatu'] },
      { id: 'ml3', x: -5.0, z: -2.2, pool: ['indomie', 'gitar'] },
      { id: 'ml4', x: 5.0, z: -2.2, pool: ['sepatu', 'ps5'] },
      { id: 'ml5', x: 0, z: -5.6, pool: ['kulkas', 'piala'], isVault: true },
      { id: 'ml6', x: 0, z: -1.8, pool: ['ps5', 'sepatu'] },
      { id: 'ml7', x: -9.5, z: -0.5, pool: ['indomie', 'sendal'] },
      { id: 'ml8', x: 9.5, z: -0.5, pool: ['indomie', 'gitar'] },
    ],
    sultanVaultPad: { x: 0, z: -6.4, kind: 'brankas' },
  },

  // =========================================================================
  // MAP 3: MUSEUM ANTIK — Marble gallery, pulsing laser gates, golden crown
  // =========================================================================
  {
    id: 'museum',
    name: 'Museum Antik',
    badge: '🏛️ Museum Antik',
    difficulty: 'Rusuh',
    tagline: 'Gerbang laser berkedip, CCTV galeri marmer, & Mahkota Antik berharga!',
    width: 24,
    depth: 16,
    coopStarThresholds: [2000, 3600, 5200],
    palette: {
      skyTop: '#1A1128',
      skyBottom: '#3B1E4A',
      fogColor: 0x241436,
      floorColor: 0xe8dfd1,
      floorTileAlt: 0xd6c8b4,
      wallColor: 0x8d5b4c,
      wallTopColor: 0xffd23f,
      ambientColor: 0xc9b1ff,
      ambientIntensity: 0.76,
      moonColor: 0xfff0d4,
      accentLightHex: 0xffd23f,
      accentLabel: 'Galeri Nusantara',
    },
    getawayZone: { x: 0, z: 6.4, w: 6.4, d: 2.5 },
    spawnPoints: [
      { x: -2.2, z: 5.5 },
      { x: 2.2, z: 5.5 },
      { x: -0.9, z: 6.2 },
      { x: 0.9, z: 6.2 },
      { x: -3.2, z: 6.0 },
      { x: 3.2, z: 6.0 },
    ],
    walls: [
      ...makePerimeterWalls(24, 16, 'marble'),
      // Central vault enclosure with 3 laser-guarded entries
      { id: 'mu-v1', x: -4.0, z: -5.4, w: 0.9, d: 3.4, h: 2.2, style: 'marble' },
      { id: 'mu-v2', x: 4.0, z: -5.4, w: 0.9, d: 3.4, h: 2.2, style: 'marble' },
      { id: 'mu-v3', x: -2.6, z: -3.5, w: 2.2, d: 0.9, h: 2.2, style: 'marble' },
      { id: 'mu-v4', x: 2.6, z: -3.5, w: 2.2, d: 0.9, h: 2.2, style: 'marble' },
      // Gallery pillars
      { id: 'mu-p1', x: -8.0, z: -1.8, w: 2.0, d: 2.0, h: 2.4, style: 'marble' },
      { id: 'mu-p2', x: 8.0, z: -1.8, w: 2.0, d: 2.0, h: 2.4, style: 'marble' },
      { id: 'mu-p3', x: -5.2, z: 2.5, w: 2.6, d: 1.2, h: 1.5, style: 'marble' },
      { id: 'mu-p4', x: 5.2, z: 2.5, w: 2.6, d: 1.2, h: 1.5, style: 'marble' },
    ],
    creakZones: [
      { id: 'muc1', x: -8.2, z: -5.4, w: 3.8, d: 2.2 },
      { id: 'muc2', x: 8.2, z: -5.4, w: 3.8, d: 2.2 },
    ],
    hideSpots: [
      { id: 'muh1', x: -10.5, z: 2.2, kind: 'closet' },
      { id: 'muh2', x: 10.5, z: 2.2, kind: 'closet' },
      { id: 'muh3', x: -5.6, z: -1.8, kind: 'box' },
      { id: 'muh4', x: 5.6, z: -1.8, kind: 'box' },
    ],
    guards: [
      {
        id: 'mu-g1',
        name: 'Kurator',
        role: 'museum',
        patrol: [
          { x: -5.4, z: -0.2 },
          { x: 5.4, z: -0.2 },
          { x: 5.4, z: 4.0 },
          { x: -5.4, z: 4.0 },
        ],
        speed: 2.75,
        chaseSpeed: 4.6,
        visionRange: 6.2,
        visionHalfAngleRad: 0.42,
      },
      {
        id: 'mu-g2',
        name: 'Satpam Galeri',
        role: 'museum',
        patrol: [
          { x: -10.2, z: -6.2 },
          { x: -10.2, z: 0.5 },
          { x: -5.6, z: 0.5 },
          { x: 5.6, z: 0.5 },
          { x: 10.2, z: 0.5 },
          { x: 10.2, z: -6.2 },
        ],
        speed: 2.6,
        chaseSpeed: 4.5,
        visionRange: 5.8,
        visionHalfAngleRad: 0.4,
      },
    ],
    cctvs: [
      {
        id: 'mu-cam1',
        x: 0,
        z: -7.5,
        baseAngle: Math.PI / 2,
        sweepAmp: 0.75,
        sweepSpeed: 0.95,
        range: 6.8,
        halfAngleRad: 0.32,
      },
    ],
    lasers: [
      {
        id: 'mu-las1',
        x1: -1.5,
        z1: -3.5,
        x2: 1.5,
        z2: -3.5,
        cycleSec: 4.6,
        onDurationSec: 2.6,
        phaseOffsetSec: 0,
      },
      {
        id: 'mu-las2',
        x1: -7.0,
        z1: -1.8,
        x2: -4.0,
        z2: -3.5,
        cycleSec: 5.0,
        onDurationSec: 2.5,
        phaseOffsetSec: 2.0,
      },
      {
        id: 'mu-las3',
        x1: 4.0,
        z1: -3.5,
        x2: 7.0,
        z2: -1.8,
        cycleSec: 5.0,
        onDurationSec: 2.5,
        phaseOffsetSec: 0.8,
      },
    ],
    switches: [
      { id: 'mu-sw1', x: -10.4, z: -3.0, label: 'Matikan Laser' },
      { id: 'mu-sw2', x: 10.4, z: -3.0, label: 'Matikan Laser' },
    ],
    lootPads: [
      { id: 'mul1', x: 0, z: -5.6, pool: ['mahkota', 'brankas'], isVault: true },
      { id: 'mul2', x: -2.2, z: -5.8, pool: ['piala', 'ps5'] },
      { id: 'mul3', x: 2.2, z: -5.8, pool: ['piala', 'ps5'] },
      { id: 'mul4', x: -9.8, z: -6.2, pool: ['gitar', 'ps5', 'sepatu'] },
      { id: 'mul5', x: 9.8, z: -6.2, pool: ['gitar', 'ps5', 'sepatu'] },
      { id: 'mul6', x: -8.0, z: 1.2, pool: ['sendal', 'sepatu'] },
      { id: 'mul7', x: 8.0, z: 1.2, pool: ['sendal', 'sepatu'] },
      { id: 'mul8', x: 0, z: 1.2, pool: ['indomie', 'gitar'] },
    ],
    sultanVaultPad: { x: 0, z: -5.6, kind: 'brankas' },
  },

  // =========================================================================
  // MAP 4: GUDANG ANGKER — Foggy warehouse, spectral ghost warden, wooden crates
  // =========================================================================
  {
    id: 'gudang',
    name: 'Gudang Angker',
    badge: '🏚️ Gudang Angker',
    difficulty: 'Horor',
    tagline: 'Peti kayu labirin, lantai berdecit di mana-mana, & Hantu Penjaga melayang!',
    width: 24,
    depth: 16,
    coopStarThresholds: [1900, 3400, 5000],
    palette: {
      skyTop: '#0B0718',
      skyBottom: '#261447',
      fogColor: 0x1a1033,
      floorColor: 0x3b3348,
      floorTileAlt: 0x312a3d,
      wallColor: 0x5c4d7d,
      wallTopColor: 0x9b5de5,
      ambientColor: 0x9b72cf,
      ambientIntensity: 0.64,
      moonColor: 0xb8f2e6,
      accentLightHex: 0x00f5d4,
      accentLabel: 'Gudang Tua Blok 13',
    },
    getawayZone: { x: 0, z: 6.4, w: 6.4, d: 2.5 },
    spawnPoints: [
      { x: -2.2, z: 5.5 },
      { x: 2.2, z: 5.5 },
      { x: -0.9, z: 6.2 },
      { x: 0.9, z: 6.2 },
      { x: -3.2, z: 6.0 },
      { x: 3.2, z: 6.0 },
    ],
    walls: [
      ...makePerimeterWalls(24, 16, 'crate'),
      // Warehouse crate labyrinth
      { id: 'g-c1', x: -7.2, z: -4.2, w: 2.8, d: 2.0, h: 1.8, style: 'crate' },
      { id: 'g-c2', x: 7.2, z: -4.2, w: 2.8, d: 2.0, h: 1.8, style: 'crate' },
      { id: 'g-c3', x: -2.8, z: -3.2, w: 2.0, d: 3.4, h: 1.9, style: 'crate' },
      { id: 'g-c4', x: 2.8, z: -3.2, w: 2.0, d: 3.4, h: 1.9, style: 'crate' },
      { id: 'g-c5', x: -6.8, z: 1.4, w: 3.0, d: 1.8, h: 1.7, style: 'crate' },
      { id: 'g-c6', x: 6.8, z: 1.4, w: 3.0, d: 1.8, h: 1.7, style: 'crate' },
      { id: 'g-c7', x: 0, z: 1.2, w: 2.4, d: 1.8, h: 1.6, style: 'crate' },
    ],
    creakZones: [
      { id: 'gc1', x: -4.8, z: -1.0, w: 3.0, d: 3.0 },
      { id: 'gc2', x: 4.8, z: -1.0, w: 3.0, d: 3.0 },
      { id: 'gc3', x: 0, z: -5.8, w: 4.5, d: 2.2 },
      { id: 'gc4', x: 0, z: 3.4, w: 5.5, d: 1.6 },
    ],
    hideSpots: [
      { id: 'gh1', x: -10.5, z: -1.2, kind: 'barrel' },
      { id: 'gh2', x: 10.5, z: -1.2, kind: 'barrel' },
      { id: 'gh3', x: -4.5, z: 3.2, kind: 'box' },
      { id: 'gh4', x: 4.5, z: 3.2, kind: 'box' },
      { id: 'gh5', x: 0, z: -1.4, kind: 'barrel' },
    ],
    guards: [
      {
        id: 'gu-ghost',
        name: 'Hantu Penjaga',
        role: 'hantu',
        patrol: [
          { x: -8.5, z: -5.8 },
          { x: 8.5, z: -5.8 },
          { x: 8.5, z: 3.2 },
          { x: -8.5, z: 3.2 },
        ],
        speed: 3.05,
        chaseSpeed: 4.65,
        visionRange: 5.8,
        visionHalfAngleRad: 0.46,
        ghostly: true,
      },
      {
        id: 'gu-g2',
        name: 'Mandor Gudang',
        role: 'ibu-kos',
        patrol: [
          { x: 0, z: -6.4 },
          { x: 0, z: -1.4 },
          { x: -4.8, z: -1.4 },
          { x: -4.8, z: -6.4 },
          { x: 4.8, z: -6.4 },
          { x: 4.8, z: -1.4 },
        ],
        speed: 2.65,
        chaseSpeed: 4.5,
        visionRange: 6.0,
        visionHalfAngleRad: 0.42,
      },
    ],
    cctvs: [],
    lasers: [
      {
        id: 'gu-las1',
        x1: -1.8,
        z1: -4.9,
        x2: 1.8,
        z2: -4.9,
        cycleSec: 4.2,
        onDurationSec: 2.2,
        phaseOffsetSec: 0,
      },
    ],
    switches: [
      { id: 'gu-sw1', x: -10.5, z: -6.2, label: 'Saklar Gudang' },
    ],
    lootPads: [
      { id: 'gl1', x: 0, z: -6.2, pool: ['mahkota', 'brankas'], isVault: true },
      { id: 'gl2', x: -10.2, z: -4.2, pool: ['kulkas', 'ps5'] },
      { id: 'gl3', x: 10.2, z: -4.2, pool: ['piala', 'ps5'] },
      { id: 'gl4', x: -5.0, z: -6.2, pool: ['gitar', 'sepatu'] },
      { id: 'gl5', x: 5.0, z: -6.2, pool: ['gitar', 'sepatu'] },
      { id: 'gl6', x: -9.8, z: 2.8, pool: ['indomie', 'sendal'] },
      { id: 'gl7', x: 9.8, z: 2.8, pool: ['indomie', 'sendal'] },
      { id: 'gl8', x: 0, z: -3.2, pool: ['ps5', 'sepatu'] },
    ],
    sultanVaultPad: { x: 0, z: -6.2, kind: 'brankas' },
  },

  // =========================================================================
  // MAP 5: RUMAH SULTAN — Grand mansion combining every hazard & biggest loot
  // =========================================================================
  {
    id: 'sultan',
    name: 'Rumah Sultan',
    badge: '🏰 Rumah Sultan',
    difficulty: 'Sultan',
    tagline: '3 penjaga, CCTV ganda, laser brankas, & harta berlian terbesar!',
    width: 26,
    depth: 17,
    coopStarThresholds: [2400, 4200, 6200],
    palette: {
      skyTop: '#070E26',
      skyBottom: '#1F3A5F',
      fogColor: 0x10203a,
      floorColor: 0x2f3e46,
      floorTileAlt: 0x26343c,
      wallColor: 0xf4e4c1,
      wallTopColor: 0xffc300,
      ambientColor: 0xa2d2ff,
      ambientIntensity: 0.78,
      moonColor: 0xfff5d6,
      accentLightHex: 0xffc300,
      accentLabel: 'Istana Sultan Andara',
    },
    getawayZone: { x: 0, z: 6.9, w: 6.8, d: 2.5 },
    spawnPoints: [
      { x: -2.4, z: 6.0 },
      { x: 2.4, z: 6.0 },
      { x: -1.0, z: 6.6 },
      { x: 1.0, z: 6.6 },
      { x: -3.4, z: 6.4 },
      { x: 3.4, z: 6.4 },
    ],
    walls: [
      ...makePerimeterWalls(26, 17, 'marble'),
      // Hedge garden wings
      { id: 's-h1', x: -8.6, z: 2.2, w: 4.2, d: 1.4, h: 1.6, style: 'hedge' },
      { id: 's-h2', x: 8.6, z: 2.2, w: 4.2, d: 1.4, h: 1.6, style: 'hedge' },
      // Inner mansion rooms
      { id: 's-w1', x: -5.8, z: -2.4, w: 1.0, d: 6.2, h: 2.3, style: 'marble' },
      { id: 's-w2', x: 5.8, z: -2.4, w: 1.0, d: 6.2, h: 2.3, style: 'marble' },
      { id: 's-w3', x: -2.8, z: -2.8, w: 2.4, d: 1.0, h: 2.2, style: 'marble' },
      { id: 's-w4', x: 2.8, z: -2.8, w: 2.4, d: 1.0, h: 2.2, style: 'marble' },
      // Center fountain pedestal
      { id: 's-f1', x: 0, z: 1.8, w: 2.6, d: 2.2, h: 1.35, style: 'marble' },
    ],
    creakZones: [
      { id: 'sc1', x: -3.2, z: 0.2, w: 3.2, d: 2.4 },
      { id: 'sc2', x: 3.2, z: 0.2, w: 3.2, d: 2.4 },
      { id: 'sc3', x: 0, z: -5.2, w: 4.6, d: 2.2 },
    ],
    hideSpots: [
      { id: 'sh1', x: -11.4, z: -0.2, kind: 'box' },
      { id: 'sh2', x: 11.4, z: -0.2, kind: 'box' },
      { id: 'sh3', x: -4.2, z: -4.8, kind: 'closet' },
      { id: 'sh4', x: 4.2, z: -4.8, kind: 'closet' },
      { id: 'sh5', x: -4.4, z: 4.4, kind: 'barrel' },
      { id: 'sh6', x: 4.4, z: 4.4, kind: 'barrel' },
    ],
    guards: [
      {
        id: 'su-g1',
        name: 'Bodyguard A',
        role: 'satpam',
        patrol: [
          { x: -3.6, z: -6.4 },
          { x: 3.6, z: -6.4 },
          { x: 3.6, z: -0.4 },
          { x: -3.6, z: -0.4 },
        ],
        speed: 2.85,
        chaseSpeed: 4.75,
        visionRange: 6.2,
        visionHalfAngleRad: 0.42,
      },
      {
        id: 'su-g2',
        name: 'Ibu Sultan',
        role: 'ibu-kos',
        patrol: [
          { x: -9.5, z: -6.2 },
          { x: -9.5, z: 0.0 },
          { x: -9.5, z: 4.4 },
          { x: -3.2, z: 4.4 },
          { x: -3.2, z: -0.2 },
        ],
        speed: 2.7,
        chaseSpeed: 4.55,
        visionRange: 5.9,
        visionHalfAngleRad: 0.42,
      },
      {
        id: 'su-g3',
        name: 'Bodyguard B',
        role: 'museum',
        patrol: [
          { x: 9.5, z: -6.2 },
          { x: 9.5, z: 0.0 },
          { x: 9.5, z: 4.4 },
          { x: 3.2, z: 4.4 },
          { x: 3.2, z: -0.2 },
        ],
        speed: 2.7,
        chaseSpeed: 4.55,
        visionRange: 5.9,
        visionHalfAngleRad: 0.42,
      },
    ],
    cctvs: [
      {
        id: 'su-cam1',
        x: -12.3,
        z: -7.8,
        baseAngle: 0.78,
        sweepAmp: 0.52,
        sweepSpeed: 0.95,
        range: 7.4,
        halfAngleRad: 0.32,
      },
      {
        id: 'su-cam2',
        x: 12.3,
        z: -7.8,
        baseAngle: Math.PI - 0.78,
        sweepAmp: 0.52,
        sweepSpeed: 0.95,
        range: 7.4,
        halfAngleRad: 0.32,
      },
    ],
    lasers: [
      {
        id: 'su-las1',
        x1: -1.6,
        z1: -2.8,
        x2: 1.6,
        z2: -2.8,
        cycleSec: 4.4,
        onDurationSec: 2.6,
        phaseOffsetSec: 0,
      },
      {
        id: 'su-las2',
        x1: -12.0,
        z1: -3.2,
        x2: -6.3,
        z2: -3.2,
        cycleSec: 5.2,
        onDurationSec: 2.5,
        phaseOffsetSec: 1.6,
      },
      {
        id: 'su-las3',
        x1: 6.3,
        z1: -3.2,
        x2: 12.0,
        z2: -3.2,
        cycleSec: 5.2,
        onDurationSec: 2.5,
        phaseOffsetSec: 3.2,
      },
    ],
    switches: [
      { id: 'su-sw1', x: -11.2, z: 4.2, label: 'Saklar Sistem' },
      { id: 'su-sw2', x: 11.2, z: 4.2, label: 'Saklar Sistem' },
    ],
    lootPads: [
      { id: 'sl1', x: 0, z: -6.4, pool: ['brankas', 'mahkota'], isVault: true },
      { id: 'sl2', x: -9.5, z: -6.4, pool: ['mahkota', 'kulkas'], isVault: true },
      { id: 'sl3', x: 9.5, z: -6.4, pool: ['piala', 'kulkas'], isVault: true },
      { id: 'sl4', x: -8.6, z: -1.4, pool: ['ps5', 'sepatu'] },
      { id: 'sl5', x: 8.6, z: -1.4, pool: ['ps5', 'sepatu'] },
      { id: 'sl6', x: -2.6, z: -5.2, pool: ['ps5', 'gitar'] },
      { id: 'sl7', x: 2.6, z: -5.2, pool: ['ps5', 'gitar'] },
      { id: 'sl8', x: -8.5, z: 4.2, pool: ['sendal', 'indomie'] },
      { id: 'sl9', x: 8.5, z: 4.2, pool: ['sendal', 'indomie'] },
    ],
    sultanVaultPad: { x: 0, z: -6.4, kind: 'brankas' },
  },
];

export function getMalingMap(id: MalingMapId): MalingMapDef {
  return MALING_MAPS.find((m) => m.id === id) ?? MALING_MAPS[0]!;
}
