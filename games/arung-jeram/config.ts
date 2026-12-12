export type RiverId = 'citarik' | 'rawa' | 'lahar' | 'lampion' | 'nusantara';
export type ArungModeId = 'kompak' | 'rebutan' | 'solo';

export interface ArungModeMeta {
  id: ArungModeId;
  label: string;
  badge: string;
  description: string;
}

export const ARUNG_MODES: Record<ArungModeId, ArungModeMeta> = {
  kompak: {
    id: 'kompak',
    label: 'Ekspedisi Kompak',
    badge: '🚣 Ekspedisi Kompak',
    description: 'Kerja sama 1 perahu! Kejar 3 bintang, jaga perahu tetap kering, dan taklukkan jeram bareng.',
  },
  rebutan: {
    id: 'rebutan',
    label: 'Rebutan Harta',
    badge: '👑 Rebutan Harta',
    description: 'Satu perahu tapi saling sikut skor! Sabet peti harta, usir buaya, & jadi Kapten Sungai.',
  },
  solo: {
    id: 'solo',
    label: '1 Orang 1 Perahu',
    badge: '🏎️ 1 Orang 1 Perahu',
    description: 'Tiap pemain pegang perahu sendiri! Balapan salip-menyalip, kombo dayung turbo, senggol lawan, & jadi juara tercepat!',
  },
};

export interface ArungJeramConfig {
  fixedDt: number;
  maxAccumulatorDt: number;
  countdownSec: number;
  matchDurationSec: number;
  baseCurrentSpeed: number;
  paddleForwardImpulse: number;
  paddleTurnImpulse: number;
  paddleCooldownSec: number;
  brakeForwardImpulse: number;
  brakeTurnImpulse: number;
  syncWindowSec: number;
  syncBoostSpeed: number;
  syncBoostDurationSec: number;
  leanAccelX: number;
  lateralDrag: number;
  forwardDrag: number;
  yawDrag: number;
  raftRadius: number;
  raftHopVelocityY: number;
  superHopVelocityY: number;
  hopSyncWindowSec: number;
  hopCooldownSec: number;
  gravityY: number;
  bailAmount: number;
  bailCooldownSec: number;
  maxWaterLevel: number;
  capsizeRespawnSec: number;
  whackRange: number;
  whackCooldownSec: number;
  ringMinRange: number;
  ringMaxRange: number;
  ringChargeSec: number;
  ringFlightSec: number;
  ringCatchRadius: number;
  ringCooldownSec: number;
  overboardSwimSpeed: number;
  overboardAutoRescueDist: number;
  overboardHandRescueDist: number;
  overboardTimeoutSec: number;
}

export const ARUNG_JERAM_CONFIG: ArungJeramConfig = {
  fixedDt: 1 / 60,
  maxAccumulatorDt: 0.1,
  countdownSec: 3,
  matchDurationSec: 120,
  baseCurrentSpeed: 7.4,
  paddleForwardImpulse: 4.3,
  paddleTurnImpulse: 1.45,
  paddleCooldownSec: 0.26,
  brakeForwardImpulse: -3.4,
  brakeTurnImpulse: 1.9,
  syncWindowSec: 0.45,
  syncBoostSpeed: 6.2,
  syncBoostDurationSec: 1.5,
  leanAccelX: 11.5,
  lateralDrag: 3.1,
  forwardDrag: 2.2,
  yawDrag: 4.4,
  raftRadius: 1.55,
  raftHopVelocityY: 7.2,
  superHopVelocityY: 10.2,
  hopSyncWindowSec: 0.48,
  hopCooldownSec: 1.15,
  gravityY: 22.0,
  bailAmount: 22,
  bailCooldownSec: 0.42,
  maxWaterLevel: 100,
  capsizeRespawnSec: 2.1,
  whackRange: 4.6,
  whackCooldownSec: 0.5,
  ringMinRange: 4.0,
  ringMaxRange: 13.5,
  ringChargeSec: 0.85,
  ringFlightSec: 0.58,
  ringCatchRadius: 3.2,
  ringCooldownSec: 2.2,
  overboardSwimSpeed: 7.2,
  overboardAutoRescueDist: 2.35,
  overboardHandRescueDist: 4.1,
  overboardTimeoutSec: 9.0,
};

const RIVER_STORAGE_KEY = 'ramean:arungJeram:riverId';
const MODE_STORAGE_KEY = 'ramean:arungJeram:mode';
const VALID_RIVERS: RiverId[] = ['citarik', 'rawa', 'lahar', 'lampion', 'nusantara'];

let inMemoryRiverId: RiverId = 'citarik';
let inMemoryMode: ArungModeId = 'kompak';

export function getSelectedArungRiverId(): RiverId {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(RIVER_STORAGE_KEY) as RiverId | null;
      if (saved && VALID_RIVERS.includes(saved)) {
        inMemoryRiverId = saved;
        return saved;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return inMemoryRiverId;
}

export function setSelectedArungRiverId(id: RiverId): void {
  inMemoryRiverId = id;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RIVER_STORAGE_KEY, id);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getSelectedArungMode(): ArungModeId {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(MODE_STORAGE_KEY) as ArungModeId | null;
      if (saved === 'kompak' || saved === 'rebutan' || saved === 'solo') {
        inMemoryMode = saved;
        return saved;
      }
    }
  } catch {
    // Ignore storage errors
  }
  return inMemoryMode;
}

export function setSelectedArungMode(mode: ArungModeId): void {
  inMemoryMode = mode;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage errors
  }
}
