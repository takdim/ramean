export type BomModeId = 'battle' | 'chaos';
export type BomArenaId =
  | 'gang-senggol'
  | 'pasar-malam'
  | 'pabrik-es'
  | 'benteng-mercon';

export type BomPowerUpType = 'bomb' | 'fire' | 'speed' | 'glove' | 'shield' | 'super';

export interface BomModeOption {
  id: BomModeId;
  emoji: string;
  label: string;
  tagline: string;
}

export interface BomPowerUpMeta {
  id: BomPowerUpType;
  emoji: string;
  label: string;
  color: string;
  shortDesc: string;
}

export interface BomKampungConfig {
  countdownSec: number;
  battleDurationSec: number;
  chaosDurationSec: number;
  suddenDeathStartSec: number;
  bombFuseSec: number;
  explosionDurationSec: number;
  dashCooldownSec: number;
  dashDurationSec: number;
  ghostThrowCooldownSec: number;
  chaosRespawnSec: number;
  baseMoveSpeed: number; // tiles per second
  maxMoveSpeed: number;
  kickSlideSpeed: number; // tiles per second
  throwFlightSec: number;
  throwDistanceTiles: number;
  gridCols: number;
  gridRows: number;
}

export const BOM_KAMPUNG_CONFIG: BomKampungConfig = {
  countdownSec: 3,
  battleDurationSec: 95,
  chaosDurationSec: 90,
  suddenDeathStartSec: 32,
  bombFuseSec: 2.35,
  explosionDurationSec: 0.52,
  dashCooldownSec: 2.4,
  dashDurationSec: 0.22,
  ghostThrowCooldownSec: 3.1,
  chaosRespawnSec: 2.2,
  baseMoveSpeed: 4.35,
  maxMoveSpeed: 6.4,
  kickSlideSpeed: 9.2,
  throwFlightSec: 0.44,
  throwDistanceTiles: 3,
  gridCols: 13,
  gridRows: 11,
};

export const BOM_MODES: BomModeOption[] = [
  {
    id: 'battle',
    emoji: '💥',
    label: 'Battle Royale',
    tagline: 'Bertahan terakhir! Yang kalah jadi 👻 Hantu Pelempar Bom di pinggir!',
  },
  {
    id: 'chaos',
    emoji: '🔥',
    label: 'Chaos Mania 90d',
    tagline: 'Respawn cepat 90 detik! Kejar poin KO, ledakan berantai, & Mahkota Kampung!',
  },
];

export const BOM_POWERUPS: Record<BomPowerUpType, BomPowerUpMeta> = {
  bomb: {
    id: 'bomb',
    emoji: '💣',
    label: '+1 Bom',
    color: '#FF6B4A',
    shortDesc: 'Tambah kapasitas bom aktif',
  },
  fire: {
    id: 'fire',
    emoji: '🔥',
    label: '+1 Api',
    color: '#FF9F1C',
    shortDesc: 'Ledakan lebih panjang',
  },
  speed: {
    id: 'speed',
    emoji: '👟',
    label: 'Lari Kilat',
    color: '#4CC9F0',
    shortDesc: 'Langkah lebih gesit',
  },
  glove: {
    id: 'glove',
    emoji: '🧤',
    label: 'Sarung Lempar',
    color: '#C77DFF',
    shortDesc: 'Lempar bom 3D melewati tembok',
  },
  shield: {
    id: 'shield',
    emoji: '🛡️',
    label: 'Helm Perisai',
    color: '#2EC4B6',
    shortDesc: 'Tahan 1 ledakan tanpa KO',
  },
  super: {
    id: 'super',
    emoji: '🧨',
    label: 'Bom Mercon',
    color: '#FFD23F',
    shortDesc: 'Api menembus deretan peti!',
  },
};

export const BOM_SCORES = {
  crateBreak: 15,
  powerUpCollect: 35,
  kickOrThrow: 20,
  chainReaction: 80,
  koOpponent: 220,
  ghostKoOpponent: 140,
  crownPickup: 110,
  survivorWinBonus: 320,
  survivalPerSec: 3,
};

let selectedBomMode: BomModeId = 'battle';
let selectedBomArenaId: BomArenaId = 'gang-senggol';

export function getSelectedBomMode(): BomModeId {
  return selectedBomMode;
}

export function setSelectedBomMode(mode: BomModeId): void {
  selectedBomMode = mode;
}

export function getSelectedBomArenaId(): BomArenaId {
  return selectedBomArenaId;
}

export function setSelectedBomArenaId(id: BomArenaId): void {
  selectedBomArenaId = id;
}
