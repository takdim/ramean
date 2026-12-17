export type LampuStageId = 'taman' | 'pasar' | 'es' | 'pabrik';
export type LampuModeId = 'balap' | 'gugur';

export interface LampuModeDef {
  id: LampuModeId;
  label: string;
  emoji: string;
  tagline: string;
}

export const LAMPU_MODES: ReadonlyArray<LampuModeDef> = [
  {
    id: 'balap',
    label: 'Balap Tahan Gerak',
    emoji: '🏁',
    tagline:
      'Berlomba sampai garis finis melewati 2 checkpoint! Ketahuan gerak saat lampu merah mundur ke checkpoint terakhir.',
  },
  {
    id: 'gugur',
    label: '2 Nyawa Gugur',
    emoji: '💀',
    tagline:
      'Setiap pemain cuma punya 2 nyawa! Ketahuan gerak dua kali langsung gugur jadi penonton. Finis atau bertahan terakhir!',
  },
];

export interface LampuMerahConfig {
  countdownSec: number;
  maxMatchSec: number;
  finishGraceSec: number;
  livesInElimination: number;
  playerRadius: number;
  runSpeed: number;
  sprintSpeedMult: number;
  sprintDurationSec: number;
  sprintCooldownSec: number;
  groundAccel: number;
  groundFriction: number;
  shoveRadius: number;
  shoveImpulse: number;
  shoveCooldownSec: number;
  shoveDurationSec: number;
  redGraceSec: number;
  moveDetectThreshold: number;
  zapStunSec: number;
  invulnAfterZapSec: number;
}

export const LAMPU_MERAH_CONFIG: LampuMerahConfig = {
  countdownSec: 3,
  maxMatchSec: 90,
  finishGraceSec: 12,
  livesInElimination: 2,
  playerRadius: 0.46,
  runSpeed: 7.4,
  sprintSpeedMult: 1.58,
  sprintDurationSec: 0.38,
  sprintCooldownSec: 1.85,
  groundAccel: 34,
  groundFriction: 18,
  shoveRadius: 1.85,
  shoveImpulse: 10.2,
  shoveCooldownSec: 1.35,
  shoveDurationSec: 0.24,
  redGraceSec: 0.17,
  moveDetectThreshold: 0.62,
  zapStunSec: 0.9,
  invulnAfterZapSec: 1.35,
};

const STORAGE_STAGE_KEY = 'ramean:lampuMerah:stage';
const STORAGE_MODE_KEY = 'ramean:lampuMerah:mode';

let selectedStageId: LampuStageId = 'taman';
let selectedMode: LampuModeId = 'balap';

function isValidStageId(val: unknown): val is LampuStageId {
  return val === 'taman' || val === 'pasar' || val === 'es' || val === 'pabrik';
}

function isValidMode(val: unknown): val is LampuModeId {
  return val === 'balap' || val === 'gugur';
}

export function getSelectedLampuStageId(): LampuStageId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_STAGE_KEY);
      if (isValidStageId(saved)) selectedStageId = saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return selectedStageId;
}

export function setSelectedLampuStageId(stageId: LampuStageId): void {
  if (!isValidStageId(stageId)) return;
  selectedStageId = stageId;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_STAGE_KEY, stageId);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function getSelectedLampuMode(): LampuModeId {
  try {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(STORAGE_MODE_KEY);
      if (isValidMode(saved)) selectedMode = saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return selectedMode;
}

export function setSelectedLampuMode(mode: LampuModeId): void {
  if (!isValidMode(mode)) return;
  selectedMode = mode;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_MODE_KEY, mode);
    }
  } catch {
    // Ignore storage write errors
  }
}
