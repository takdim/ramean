export type TaliModeId = 'petualangan' | 'romantis' | 'chaos';

export interface TaliModeMeta {
  id: TaliModeId;
  label: string;
  badge: string;
  durationSec: number;
  windMultiplier: number;
  spinnerSpeedMultiplier: number;
  crumbleSeconds: number;
  hangGraceSeconds: number;
  ropeRestLength: number;
  description: string;
}

export const TALI_MODES: Record<TaliModeId, TaliModeMeta> = {
  petualangan: {
    id: 'petualangan',
    label: 'Petualangan 3D (5 Stage)',
    badge: '💕 Normal 3D',
    durationSec: 270,
    windMultiplier: 1.0,
    spinnerSpeedMultiplier: 1.0,
    crumbleSeconds: 1.25,
    hangGraceSeconds: 4.8,
    ropeRestLength: 5.2,
    description:
      '5 lintasan 3D penuh tantangan: lompat palang putar, jungkat-jungkit, ayunan tebing, ketepel 3D, & laser!',
  },
  romantis: {
    id: 'romantis',
    label: 'Santai Romantis 3D',
    badge: '🌸 Santai',
    durationSec: 340,
    windMultiplier: 0.72,
    spinnerSpeedMultiplier: 0.78,
    crumbleSeconds: 1.8,
    hangGraceSeconds: 6.5,
    ropeRestLength: 5.8,
    description: 'Palang lebih pelan, angin lembut, waktu lega, cocok buat pasangan pemula.',
  },
  chaos: {
    id: 'chaos',
    label: 'Uji Kesabaran 3D',
    badge: '🔥 Ekstrem',
    durationSec: 225,
    windMultiplier: 1.35,
    spinnerSpeedMultiplier: 1.32,
    crumbleSeconds: 0.85,
    hangGraceSeconds: 3.4,
    ropeRestLength: 4.8,
    description: 'Palang ngebut, angin badai, blok cepat ambruk, & musuh agresif! Uji kekompakan maksimal!',
  },
};

export const TALI_PHYSICS = {
  playerRadius: 0.52,
  playerHeight: 1.35,
  gravity: -27.5,
  jumpSpeed: 10.7,
  vaultJumpSpeed: 14.4,
  swingJumpSpeed: 10.4,
  vaultProximity: 2.35,
  coyoteSec: 0.16,
  jumpBufferSec: 0.14,
  moveAccel: 40,
  airAccel: 20,
  maxSpeed: 6.8,
  groundDrag: 9.2,
  airDrag: 1.4,
  anchorDrag: 28,
  anchorMassMultiplier: 9.5,
  anchorSeesawWeight: 3.2,
  springStiffness: 22,
  springDamping: 3.2,
  ropeMaxStretchRatio: 1.52,
  airborneMaxStretchRatio: 2.15,
  slingshotMinTension: 0.18,
  slingshotHorizSpeed: 13.5,
  slingshotExtraHorizSpeed: 6.8,
  slingshotUpSpeed: 11.4,
  slingshotExtraUpSpeed: 3.2,
  slingshotLaunchSec: 0.95,
  hoistUpSpeed: 13.2,
  hoistPullSpeed: 7.4,
  pullCooldownSec: 0.75,
  tugImpulse: 8.6,
  hugDistance: 1.65,
  abyssY: -9.5,
  countdownSec: 3,
  stageClearBannerSec: 2.3,
} as const;

let selectedMode: TaliModeId = 'petualangan';

export function getSelectedTaliMode(): TaliModeId {
  return selectedMode;
}

export function setSelectedTaliMode(mode: TaliModeId): void {
  selectedMode = mode;
}
