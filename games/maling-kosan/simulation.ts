import type { GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  LOOT_CATALOG,
  MALING_KOSAN_CONFIG,
  MALING_MODES,
  type LootTypeDef,
  type MalingKosanConfig,
  type MalingModeId,
} from './config';
import type {
  CctvDef,
  CreakZone,
  GuardDef,
  HideSpotDef,
  LaserGateDef,
  MalingMapDef,
  SwitchDef,
  WallRect,
} from './levels';

export type MalingMood = 'sneaky' | 'panicked' | 'greedy' | 'shoved' | 'cheeky' | 'hidden';

export type MalingPrimaryAction = 'pickup' | 'hide' | 'unhide' | 'switch' | 'roll';
export type MalingSecondaryAction = 'shove' | 'boost' | 'can' | 'aiming' | 'cooldown';

export interface MalingPlayerState {
  id: string;
  name: string;
  avatar: PlayerPublic['avatar'];
  color: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  kx: number;
  kz: number;
  facing: number; // radians in XZ plane (0 = +X, PI/2 = +Z)
  stickX: number;
  stickY: number;
  isSneaking: boolean;
  carriedLoot: Array<LootTypeDef['kind']>;
  score: number;
  rollTimer: number;
  rollCooldown: number;
  rollDirX: number;
  rollDirZ: number;
  stunTimer: number;
  invulnTimer: number;
  bustTimer: number;
  speedBoostTimer: number;
  hiddenInSpotId: string | null;
  spottedByGuardId: string | null;
  shoveCooldown: number;
  canCooldown: number;
  isAimingCan: boolean;
  canAimCharge: number; // 0..1
  lastShovedBy: string | null;
  lastShovedTimer: number;
  creakCooldown: number;
  mood: MalingMood;
  speechText: string | null;
  speechTimer: number;
  walkPhase: number;
  // Per-player stats for podium
  itemsBanked: number;
  jackpotsBanked: number;
  shovesLanded: number;
  betrayals: number;
  timesBusted: number;
  cansThrown: number;
  switchesFlipped: number;
}

export interface LootItem {
  id: string;
  kind: LootTypeDef['kind'];
  x: number;
  z: number;
  y: number;
  padId: string | null;
  /** Non-zero while scattering out of a shoved/busted thief */
  flightTimer: number;
  flightDuration: number;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  pickupLockTimer: number;
  bobPhase: number;
  isSultanSpecial?: boolean;
}

export interface LootPadRuntime {
  id: string;
  x: number;
  z: number;
  pool: Array<LootTypeDef['kind']>;
  isVault: boolean;
  activeLootId: string | null;
  respawnTimer: number;
}

export type GuardAiState = 'patrol' | 'suspicious' | 'chase';

export interface GuardRuntime {
  def: GuardDef;
  x: number;
  z: number;
  facing: number;
  aiState: GuardAiState;
  waypointIndex: number;
  investigateX: number;
  investigateZ: number;
  investigateWaitTimer: number;
  chaseTargetId: string | null;
  chaseLoseTimer: number;
  walkPhase: number;
  speechText: string | null;
  speechTimer: number;
}

export interface CctvRuntime {
  def: CctvDef;
  angle: number;
  alertTimer: number;
  alarmCooldown: number;
}

export interface LaserRuntime {
  def: LaserGateDef;
  active: boolean;
  warning: boolean;
}

export interface SwitchRuntime {
  def: SwitchDef;
  cooldown: number;
}

export interface DecoyCanProjectile {
  id: string;
  ownerId: string;
  startX: number;
  startZ: number;
  targetX: number;
  targetZ: number;
  x: number;
  y: number;
  z: number;
  elapsed: number;
  duration: number;
}

export interface SoundRing {
  id: string;
  x: number;
  z: number;
  radius: number;
  maxRadius: number;
  age: number;
  maxAge: number;
  kind: 'can' | 'creak' | 'alarm' | 'bank';
}

export type MalingSimEvent =
  | { type: 'countdown_tick'; secondsLeft: number }
  | { type: 'match_start' }
  | { type: 'pickup'; playerId: string; kind: LootTypeDef['kind']; isJackpot: boolean; x: number; z: number }
  | { type: 'bank'; playerId: string; points: number; count: number; combo: boolean; x: number; z: number }
  | { type: 'roll'; playerId: string; x: number; z: number }
  | { type: 'hide'; playerId: string; entering: boolean; spotId: string }
  | { type: 'shove'; attackerId: string; victimId: string; droppedKind: LootTypeDef['kind'] | null; x: number; z: number }
  | { type: 'boost'; helperId: string; targetId: string }
  | { type: 'can_throw'; playerId: string; x: number; z: number }
  | { type: 'can_land'; ownerId: string; x: number; z: number }
  | { type: 'creak'; playerId: string; x: number; z: number }
  | { type: 'guard_alert'; guardId: string; playerId: string; x: number; z: number }
  | { type: 'cctv_alarm'; cctvId: string; playerId: string; x: number; z: number }
  | { type: 'laser_zap'; laserId: string; playerId: string; x: number; z: number }
  | { type: 'bust'; guardId: string; playerId: string; lostItems: number; betrayerId: string | null; x: number; z: number }
  | { type: 'switch_flip'; playerId: string; switchId: string }
  | { type: 'sultan_rush' }
  | { type: 'match_end' };

export interface MalingMatchSummary {
  mapId: MalingMapDef['id'];
  mapName: string;
  mode: MalingModeId;
  modeLabel: string;
  teamScore: number;
  stars: number;
  starThresholds: [number, number, number];
  totalItemsBanked: number;
  totalBetrayals: number;
  totalBusts: number;
  totalCansThrown: number;
  kingThiefName: string | null;
  topBetrayerName: string | null;
  mostBustedName: string | null;
  canMasterName: string | null;
  sharedWin: boolean;
}

export interface MalingState {
  phase: 'countdown' | 'playing' | 'finished';
  map: MalingMapDef;
  mode: MalingModeId;
  config: MalingKosanConfig;
  rng: SeededRng;
  tick: number;
  elapsedSec: number;
  countdownTimer: number;
  lastCountdownInt: number;
  timeLeftSec: number;
  sultanRushActive: boolean;
  securityDisabledTimer: number;
  teamScore: number;
  nextEntitySeq: number;
  players: MalingPlayerState[];
  lootItems: LootItem[];
  lootPads: LootPadRuntime[];
  guards: GuardRuntime[];
  cctvs: CctvRuntime[];
  lasers: LaserRuntime[];
  switches: SwitchRuntime[];
  decoyCans: DecoyCanProjectile[];
  soundRings: SoundRing[];
  bannerText: string | null;
  bannerTone: 'gold' | 'red' | 'mint' | 'purple';
  bannerTimer: number;
  shakeIntensity: number;
}

// ---------------------------------------------------------------------------
// Geometry & Vision Raycast Helpers (shared with 3D renderer!)
// ---------------------------------------------------------------------------

export function getBagSlotsUsed(player: MalingPlayerState): number {
  let slots = 0;
  for (const kind of player.carriedLoot) {
    slots += LOOT_CATALOG[kind].weightSlots;
  }
  return slots;
}

export function getCarriedValue(player: MalingPlayerState, sultanRush: boolean): number {
  let sum = 0;
  for (const kind of player.carriedLoot) {
    sum += LOOT_CATALOG[kind].points;
  }
  const mult = (sultanRush ? 2 : 1) * (getBagSlotsUsed(player) >= 3 ? 1.35 : 1);
  return Math.round(sum * mult);
}

function segmentIntersectsRect(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  rect: WallRect,
): number | null {
  const minX = rect.x - rect.w / 2;
  const maxX = rect.x + rect.w / 2;
  const minZ = rect.z - rect.d / 2;
  const maxZ = rect.z + rect.d / 2;

  const dx = x2 - x1;
  const dz = z2 - z1;
  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < minX || x1 > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - x1) * inv;
    let t2 = (maxX - x1) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  if (Math.abs(dz) < 1e-8) {
    if (z1 < minZ || z1 > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - z1) * inv;
    let t2 = (maxZ - z1) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tMin = Math.max(tMin, t1);
    tMax = Math.min(tMax, t2);
    if (tMin > tMax) return null;
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

export function castVisionRay(
  ox: number,
  oz: number,
  angle: number,
  maxDist: number,
  walls: WallRect[],
): number {
  const ex = ox + Math.cos(angle) * maxDist;
  const ez = oz + Math.sin(angle) * maxDist;
  let bestT = 1;
  for (const w of walls) {
    if (w.blocksVision === false) continue;
    const t = segmentIntersectsRect(ox, oz, ex, ez, w);
    if (t !== null && t < bestT) {
      bestT = t;
    }
  }
  return maxDist * bestT;
}

export function hasLineOfSight(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  walls: WallRect[],
): boolean {
  for (const w of walls) {
    if (w.blocksVision === false) continue;
    const t = segmentIntersectsRect(x1, z1, x2, z2, w);
    if (t !== null && t > 0.01 && t < 0.99) {
      return false;
    }
  }
  return true;
}

function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function moveTowardsAngle(current: number, target: number, maxStep: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return normalizeAngle(current + Math.sign(diff) * maxStep);
}

function isPointInVisionCone(
  ox: number,
  oz: number,
  facing: number,
  range: number,
  halfAngleRad: number,
  tx: number,
  tz: number,
  walls: WallRect[],
): boolean {
  const dx = tx - ox;
  const dz = tz - oz;
  const distSq = dx * dx + dz * dz;
  if (distSq > range * range) return false;
  if (distSq < 0.55 * 0.55) return true; // Point-blank bump
  const angleToTarget = Math.atan2(dz, dx);
  const diff = Math.abs(normalizeAngle(angleToTarget - facing));
  if (diff > halfAngleRad) return false;
  return hasLineOfSight(ox, oz, tx, tz, walls);
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return (px - x1) ** 2 + (pz - z1) ** 2;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return (px - cx) ** 2 + (pz - cz) ** 2;
}

function resolveCircleVsWalls(
  x: number,
  z: number,
  radius: number,
  walls: WallRect[],
  mapW: number,
  mapD: number,
): { x: number; z: number } {
  let nx = x;
  let nz = z;

  for (let pass = 0; pass < 2; pass += 1) {
    for (const w of walls) {
      const minX = w.x - w.w / 2;
      const maxX = w.x + w.w / 2;
      const minZ = w.z - w.d / 2;
      const maxZ = w.z + w.d / 2;

      const closestX = Math.max(minX, Math.min(nx, maxX));
      const closestZ = Math.max(minZ, Math.min(nz, maxZ));
      const dx = nx - closestX;
      const dz = nz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          nx += (dx / dist) * overlap;
          nz += (dz / dist) * overlap;
        } else {
          // Inside rect: push out along shallowest axis
          const penLeft = Math.abs(nx - minX);
          const penRight = Math.abs(maxX - nx);
          const penTop = Math.abs(nz - minZ);
          const penBot = Math.abs(maxZ - nz);
          const minPen = Math.min(penLeft, penRight, penTop, penBot);
          if (minPen === penLeft) nx = minX - radius;
          else if (minPen === penRight) nx = maxX + radius;
          else if (minPen === penTop) nz = minZ - radius;
          else nz = maxZ + radius;
        }
      }
    }
  }

  const hw = mapW / 2 - radius;
  const hd = mapD / 2 - radius;
  nx = Math.max(-hw, Math.min(hw, nx));
  nz = Math.max(-hd, Math.min(hd, nz));
  return { x: nx, z: nz };
}

function isInsideZone(x: number, z: number, zone: { x: number; z: number; w: number; d: number }): boolean {
  return (
    Math.abs(x - zone.x) <= zone.w / 2 &&
    Math.abs(z - zone.z) <= zone.d / 2
  );
}

// ---------------------------------------------------------------------------
// State Factory
// ---------------------------------------------------------------------------

function spawnLootOnPad(state: MalingState, pad: LootPadRuntime): void {
  const kind = pad.pool[Math.floor(state.rng.next() * pad.pool.length)] ?? 'indomie';
  const id = `loot-${++state.nextEntitySeq}`;
  const item: LootItem = {
    id,
    kind,
    x: pad.x,
    z: pad.z,
    y: 0.35,
    padId: pad.id,
    flightTimer: 0,
    flightDuration: 0,
    startX: pad.x,
    startZ: pad.z,
    targetX: pad.x,
    targetZ: pad.z,
    pickupLockTimer: 0,
    bobPhase: state.rng.next() * Math.PI * 2,
  };
  state.lootItems.push(item);
  pad.activeLootId = id;
  pad.respawnTimer = 0;
}

export function createMalingState(
  players: PlayerPublic[],
  map: MalingMapDef,
  mode: MalingModeId,
  seed: number,
  configOverrides: Partial<MalingKosanConfig> = {},
): MalingState {
  const config: MalingKosanConfig = { ...MALING_KOSAN_CONFIG, ...configOverrides };
  const rng = createSeededRng(seed);

  const playerStates: MalingPlayerState[] = players.map((p, idx) => {
    const sp = map.spawnPoints[idx % map.spawnPoints.length] ?? { x: 0, z: map.depth / 2 - 2 };
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      x: sp.x,
      z: sp.z,
      vx: 0,
      vz: 0,
      kx: 0,
      kz: 0,
      facing: -Math.PI / 2, // Facing North into the building
      stickX: 0,
      stickY: 0,
      isSneaking: false,
      carriedLoot: [],
      score: 0,
      rollTimer: 0,
      rollCooldown: 0,
      rollDirX: 0,
      rollDirZ: -1,
      stunTimer: 0,
      invulnTimer: 0,
      bustTimer: 0,
      speedBoostTimer: 0,
      hiddenInSpotId: null,
      spottedByGuardId: null,
      shoveCooldown: 0,
      canCooldown: 0,
      isAimingCan: false,
      canAimCharge: 0,
      lastShovedBy: null,
      lastShovedTimer: 0,
      creakCooldown: 0,
      mood: 'sneaky',
      speechText: null,
      speechTimer: 0,
      walkPhase: 0,
      itemsBanked: 0,
      jackpotsBanked: 0,
      shovesLanded: 0,
      betrayals: 0,
      timesBusted: 0,
      cansThrown: 0,
      switchesFlipped: 0,
    };
  });

  const lootPads: LootPadRuntime[] = map.lootPads.map((pad) => ({
    id: pad.id,
    x: pad.x,
    z: pad.z,
    pool: pad.pool,
    isVault: Boolean(pad.isVault),
    activeLootId: null,
    respawnTimer: 0,
  }));

  const guards: GuardRuntime[] = map.guards.map((g) => {
    const start = g.patrol[0] ?? { x: 0, z: 0 };
    const next = g.patrol[1] ?? start;
    return {
      def: g,
      x: start.x,
      z: start.z,
      facing: Math.atan2(next.z - start.z, next.x - start.x),
      aiState: 'patrol',
      waypointIndex: 1 % g.patrol.length,
      investigateX: start.x,
      investigateZ: start.z,
      investigateWaitTimer: 0,
      chaseTargetId: null,
      chaseLoseTimer: 0,
      walkPhase: 0,
      speechText: null,
      speechTimer: 0,
    };
  });

  const cctvs: CctvRuntime[] = map.cctvs.map((c) => ({
    def: c,
    angle: c.baseAngle,
    alertTimer: 0,
    alarmCooldown: 0,
  }));

  const lasers: LaserRuntime[] = map.lasers.map((l) => ({
    def: l,
    active: true,
    warning: false,
  }));

  const switches: SwitchRuntime[] = map.switches.map((s) => ({
    def: s,
    cooldown: 0,
  }));

  const state: MalingState = {
    phase: config.countdownSec > 0 ? 'countdown' : 'playing',
    map,
    mode,
    config,
    rng,
    tick: 0,
    elapsedSec: 0,
    countdownTimer: config.countdownSec,
    lastCountdownInt: Math.ceil(config.countdownSec),
    timeLeftSec: config.matchDurationSec,
    sultanRushActive: false,
    securityDisabledTimer: 0,
    teamScore: 0,
    nextEntitySeq: 0,
    players: playerStates,
    lootItems: [],
    lootPads,
    guards,
    cctvs,
    lasers,
    switches,
    decoyCans: [],
    soundRings: [],
    bannerText: null,
    bannerTone: 'gold',
    bannerTimer: 0,
    shakeIntensity: 0,
  };

  for (const pad of state.lootPads) {
    spawnLootOnPad(state, pad);
  }

  return state;
}

// ---------------------------------------------------------------------------
// Input & Context Action Queries
// ---------------------------------------------------------------------------

function setSpeech(target: { speechText: string | null; speechTimer: number }, text: string, sec = 1.9): void {
  target.speechText = text;
  target.speechTimer = sec;
}

function setBanner(
  state: MalingState,
  text: string,
  tone: MalingState['bannerTone'],
  sec = 2.4,
): void {
  state.bannerText = text;
  state.bannerTone = tone;
  state.bannerTimer = sec;
}

function findNearestGrabbableLoot(state: MalingState, p: MalingPlayerState): LootItem | null {
  const used = getBagSlotsUsed(p);
  const rSq = state.config.interactRadius ** 2;
  let best: LootItem | null = null;
  let bestDist = Infinity;
  for (const item of state.lootItems) {
    if (item.flightTimer > 0 || item.pickupLockTimer > 0) continue;
    const def = LOOT_CATALOG[item.kind];
    if (used + def.weightSlots > state.config.maxBagSlots) continue;
    const dSq = (item.x - p.x) ** 2 + (item.z - p.z) ** 2;
    if (dSq <= rSq && dSq < bestDist) {
      best = item;
      bestDist = dSq;
    }
  }
  return best;
}

function findNearestHideSpot(state: MalingState, p: MalingPlayerState): HideSpotDef | null {
  const rSq = (state.config.interactRadius + 0.1) ** 2;
  let best: HideSpotDef | null = null;
  let bestDist = Infinity;
  for (const spot of state.map.hideSpots) {
    // Skip spot already occupied by someone else
    const occupiedByOther = state.players.some(
      (other) => other.id !== p.id && other.hiddenInSpotId === spot.id,
    );
    if (occupiedByOther) continue;
    const dSq = (spot.x - p.x) ** 2 + (spot.z - p.z) ** 2;
    if (dSq <= rSq && dSq < bestDist) {
      best = spot;
      bestDist = dSq;
    }
  }
  return best;
}

function findNearestActiveSwitch(state: MalingState, p: MalingPlayerState): SwitchRuntime | null {
  const rSq = (state.config.interactRadius + 0.15) ** 2;
  for (const sw of state.switches) {
    if (sw.cooldown > 0) continue;
    const dSq = (sw.def.x - p.x) ** 2 + (sw.def.z - p.z) ** 2;
    if (dSq <= rSq) return sw;
  }
  return null;
}

function findNearestShoveTarget(state: MalingState, p: MalingPlayerState): MalingPlayerState | null {
  const rSq = state.config.shoveRange ** 2;
  let best: MalingPlayerState | null = null;
  let bestDist = Infinity;
  for (const other of state.players) {
    if (other.id === p.id || other.bustTimer > 0) continue;
    const dSq = (other.x - p.x) ** 2 + (other.z - p.z) ** 2;
    if (dSq <= rSq && dSq < bestDist) {
      best = other;
      bestDist = dSq;
    }
  }
  return best;
}

export function getPlayerContextActions(
  state: MalingState,
  playerId: string,
): { primary: MalingPrimaryAction; secondary: MalingSecondaryAction } {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return { primary: 'roll', secondary: 'can' };

  let primary: MalingPrimaryAction = 'roll';
  if (p.hiddenInSpotId) {
    primary = 'unhide';
  } else if (findNearestGrabbableLoot(state, p)) {
    primary = 'pickup';
  } else if (findNearestActiveSwitch(state, p)) {
    primary = 'switch';
  } else if (findNearestHideSpot(state, p)) {
    primary = 'hide';
  }

  let secondary: MalingSecondaryAction = 'cooldown';
  if (p.isAimingCan) {
    secondary = 'aiming';
  } else if (p.shoveCooldown <= 0 && !p.hiddenInSpotId && findNearestShoveTarget(state, p)) {
    secondary = state.mode === 'komplotan' ? 'boost' : 'shove';
  } else if (p.canCooldown <= 0) {
    secondary = 'can';
  }

  return { primary, secondary };
}

export function computeCanLandingPoint(
  state: MalingState,
  p: MalingPlayerState,
): { x: number; z: number; dist: number } {
  const dist =
    state.config.canMinDist +
    (state.config.canMaxDist - state.config.canMinDist) * Math.max(0, Math.min(1, p.canAimCharge));
  const rawX = p.x + Math.cos(p.facing) * dist;
  const rawZ = p.z + Math.sin(p.facing) * dist;
  const clamped = resolveCircleVsWalls(
    rawX,
    rawZ,
    0.25,
    state.map.walls,
    state.map.width,
    state.map.depth,
  );
  return { x: clamped.x, z: clamped.z, dist };
}

export function setMalingStick(state: MalingState, playerId: string, x: number, y: number): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  const clampedX = Math.max(-1, Math.min(1, Number.isFinite(x) ? x : 0));
  const clampedY = Math.max(-1, Math.min(1, Number.isFinite(y) ? y : 0));
  p.stickX = clampedX;
  p.stickY = clampedY;
  const mag = Math.hypot(clampedX, clampedY);
  if (mag > 0.14) {
    p.facing = Math.atan2(clampedY, clampedX);
  }
}

export function triggerMalingPrimaryA(state: MalingState, playerId: string): MalingSimEvent[] {
  if (state.phase !== 'playing') return [];
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.bustTimer > 0 || p.stunTimer > 0) return [];

  const events: MalingSimEvent[] = [];

  // 1. If currently hiding, exit hiding spot
  if (p.hiddenInSpotId) {
    const spotId = p.hiddenInSpotId;
    p.hiddenInSpotId = null;
    p.mood = 'sneaky';
    setSpeech(p, 'Aman, lanjut!', 1.2);
    events.push({ type: 'hide', playerId: p.id, entering: false, spotId });
    return events;
  }

  // 2. Grab nearest loot
  const loot = findNearestGrabbableLoot(state, p);
  if (loot) {
    const def = LOOT_CATALOG[loot.kind];
    p.carriedLoot.push(loot.kind);
    state.lootItems = state.lootItems.filter((it) => it.id !== loot.id);
    if (loot.padId) {
      const pad = state.lootPads.find((pd) => pd.id === loot.padId);
      if (pad && pad.activeLootId === loot.id) {
        pad.activeLootId = null;
        pad.respawnTimer = pad.isVault ? 20 : 12.5;
      }
    }
    p.mood = def.isJackpot ? 'greedy' : 'sneaky';
    setSpeech(p, def.isJackpot ? `${def.emoji} JACKPOT!` : `${def.emoji} Sikat!`, 1.4);
    events.push({
      type: 'pickup',
      playerId: p.id,
      kind: loot.kind,
      isJackpot: Boolean(def.isJackpot),
      x: loot.x,
      z: loot.z,
    });
    return events;
  }

  // 3. Flip nearby security power switch
  const sw = findNearestActiveSwitch(state, p);
  if (sw) {
    sw.cooldown = state.config.switchCooldownSec;
    state.securityDisabledTimer = state.config.switchDisableSec;
    p.switchesFlipped += 1;
    setSpeech(p, '⚡ CCTV & Laser MATI!', 1.8);
    setBanner(
      state,
      `⚡ ${p.name} matikan CCTV & Laser (${state.config.switchDisableSec}d)!`,
      'mint',
      2.4,
    );
    events.push({ type: 'switch_flip', playerId: p.id, switchId: sw.def.id });
    return events;
  }

  // 4. Enter nearby hiding spot
  const spot = findNearestHideSpot(state, p);
  if (spot) {
    p.hiddenInSpotId = spot.id;
    p.x = spot.x;
    p.z = spot.z;
    p.vx = 0;
    p.vz = 0;
    p.isAimingCan = false;
    p.mood = 'hidden';
    setSpeech(p, '📦 Sssst, aman!', 1.5);
    events.push({ type: 'hide', playerId: p.id, entering: true, spotId: spot.id });
    return events;
  }

  // 5. Stealth Dodge Roll (💨 GULING!)
  if (p.rollCooldown <= 0 && p.rollTimer <= 0) {
    const mag = Math.hypot(p.stickX, p.stickY);
    p.rollDirX = mag > 0.15 ? p.stickX / mag : Math.cos(p.facing);
    p.rollDirZ = mag > 0.15 ? p.stickY / mag : Math.sin(p.facing);
    p.rollTimer = state.config.rollDurationSec;
    p.rollCooldown = state.config.rollCooldownSec;
    p.facing = Math.atan2(p.rollDirZ, p.rollDirX);
    setSpeech(p, '💨 Wush!', 0.85);
    events.push({ type: 'roll', playerId: p.id, x: p.x, z: p.z });
  }

  return events;
}

function scatterLootItem(
  state: MalingState,
  kind: LootTypeDef['kind'],
  originX: number,
  originZ: number,
  angle: number,
  dist: number,
): void {
  const dest = resolveCircleVsWalls(
    originX + Math.cos(angle) * dist,
    originZ + Math.sin(angle) * dist,
    0.4,
    state.map.walls,
    state.map.width,
    state.map.depth,
  );
  state.lootItems.push({
    id: `drop-${++state.nextEntitySeq}`,
    kind,
    x: originX,
    z: originZ,
    y: 0.7,
    padId: null,
    flightTimer: 0.42,
    flightDuration: 0.42,
    startX: originX,
    startZ: originZ,
    targetX: dest.x,
    targetZ: dest.z,
    pickupLockTimer: 0.55,
    bobPhase: state.rng.next() * Math.PI * 2,
  });
}

export function setMalingSecondaryB(
  state: MalingState,
  playerId: string,
  pressed: boolean,
): MalingSimEvent[] {
  if (state.phase !== 'playing') return [];
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p || p.bustTimer > 0) return [];

  const events: MalingSimEvent[] = [];

  if (pressed) {
    if (p.stunTimer > 0) return [];
    // Exiting hiding box automatically if pressing B
    if (p.hiddenInSpotId) {
      p.hiddenInSpotId = null;
    }

    // 1. Check shove/boost on nearby player first
    const target = findNearestShoveTarget(state, p);
    if (target && p.shoveCooldown <= 0) {
      p.shoveCooldown = state.config.shoveCooldownSec;

      if (state.mode === 'komplotan') {
        // Co-op mode: boost teammate to escape!
        target.speedBoostTimer = 2.6;
        target.stunTimer = 0;
        setSpeech(p, '🤝 Gas kabur bro!', 1.5);
        setSpeech(target, '💨 Makasih!', 1.3);
        events.push({ type: 'boost', helperId: p.id, targetId: target.id });
        return events;
      }

      // FFA mode: 💥 DORONG KHIANAT!
      const dx = target.x - p.x;
      const dz = target.z - p.z;
      const dist = Math.hypot(dx, dz) || 1;
      const nx = dx / dist;
      const nz = dz / dist;

      // Knock them out of hiding box if hiding!
      target.hiddenInSpotId = null;
      target.kx = nx * state.config.shoveImpulse;
      target.kz = nz * state.config.shoveImpulse;
      target.stunTimer = state.config.shoveStunSec;
      target.lastShovedBy = p.id;
      target.lastShovedTimer = state.config.betrayalWindowSec;
      target.mood = 'shoved';
      p.shovesLanded += 1;
      p.mood = 'cheeky';

      let droppedKind: LootTypeDef['kind'] | null = null;
      if (target.carriedLoot.length > 0) {
        droppedKind = target.carriedLoot.pop()!;
        scatterLootItem(state, droppedKind, target.x, target.z, Math.atan2(nz, nx) + 0.5, 2.2);
      }

      setSpeech(p, droppedKind ? '😈 Sini barangnya!' : '😈 Sana lu!', 1.5);
      setSpeech(target, 'WOOY JANGAN DORONG!', 1.6);
      state.shakeIntensity = Math.max(state.shakeIntensity, 0.35);
      events.push({
        type: 'shove',
        attackerId: p.id,
        victimId: target.id,
        droppedKind,
        x: target.x,
        z: target.z,
      });
      return events;
    }

    // 2. Otherwise start aiming 🥫 Kaleng Umpan!
    if (p.canCooldown <= 0) {
      p.isAimingCan = true;
      p.canAimCharge = 0.22;
    }
    return events;
  }

  // Released B -> launch decoy can if aiming!
  if (p.isAimingCan) {
    p.isAimingCan = false;
    if (p.canCooldown <= 0 && p.stunTimer <= 0) {
      const landing = computeCanLandingPoint(state, p);
      p.canCooldown = state.config.canRechargeSec;
      p.cansThrown += 1;
      state.decoyCans.push({
        id: `can-${++state.nextEntitySeq}`,
        ownerId: p.id,
        startX: p.x,
        startZ: p.z,
        targetX: landing.x,
        targetZ: landing.z,
        x: p.x,
        y: 0.9,
        z: p.z,
        elapsed: 0,
        duration: state.config.canFlightSec,
      });
      setSpeech(p, '🥫 Pancing dulu!', 1.2);
      events.push({ type: 'can_throw', playerId: p.id, x: p.x, z: p.z });
    }
    p.canAimCharge = 0;
  }

  return events;
}

// ---------------------------------------------------------------------------
// Guard & Noise Helpers
// ---------------------------------------------------------------------------

function emitSoundRing(
  state: MalingState,
  x: number,
  z: number,
  maxRadius: number,
  kind: SoundRing['kind'],
  alertGuards: boolean,
): void {
  state.soundRings.push({
    id: `snd-${++state.nextEntitySeq}`,
    x,
    z,
    radius: 0.4,
    maxRadius,
    age: 0,
    maxAge: kind === 'can' ? 1.15 : 0.9,
    kind,
  });

  if (!alertGuards) return;

  for (const g of state.guards) {
    const dist = Math.hypot(g.x - x, g.z - z);
    if (dist <= maxRadius + 1.8) {
      // Decoy can overrides suspicion or pulls idle guard; alarm pulls even from further away
      if (g.aiState !== 'chase' || kind === 'alarm') {
        if (g.aiState !== 'chase') {
          g.aiState = 'suspicious';
          g.investigateX = x;
          g.investigateZ = z;
          g.investigateWaitTimer = 2.0;
          setSpeech(g, kind === 'can' ? '❓ Suara apa tuh?!' : '❓ Siapa di situ?!', 1.7);
        }
      }
    }
  }
}

function bustPlayer(
  state: MalingState,
  guard: GuardRuntime,
  p: MalingPlayerState,
  events: MalingSimEvent[],
): void {
  const lostCount = p.carriedLoot.length;
  // Scatter all carried loot!
  p.carriedLoot.forEach((kind, idx) => {
    const angle = (idx / Math.max(1, lostCount)) * Math.PI * 2 + state.rng.next() * 0.7;
    scatterLootItem(state, kind, p.x, p.z, angle, 2.0 + state.rng.next() * 1.1);
  });
  p.carriedLoot = [];
  p.hiddenInSpotId = null;
  p.isAimingCan = false;
  p.spottedByGuardId = null;
  p.bustTimer = state.config.bustRespawnSec;
  p.timesBusted += 1;
  p.mood = 'shoved';

  if (state.mode === 'rebutan') {
    p.score = Math.max(0, p.score - state.config.bustPenaltyPoints);
  }

  // Check if another player betrayed them!
  let betrayerId: string | null = null;
  if (state.mode === 'rebutan' && p.lastShovedBy && p.lastShovedTimer > 0) {
    const betrayer = state.players.find((pl) => pl.id === p.lastShovedBy);
    if (betrayer && betrayer.id !== p.id) {
      betrayerId = betrayer.id;
      betrayer.score += state.config.betrayalBonusPoints;
      betrayer.betrayals += 1;
      betrayer.mood = 'cheeky';
      setSpeech(betrayer, `😈 KHIANAT +${state.config.betrayalBonusPoints}!`, 2.4);
      setBanner(
        state,
        `😈 KHIANAT! ${betrayer.name} dorong ${p.name} ke ${guard.def.name}! (+${state.config.betrayalBonusPoints})`,
        'purple',
        3.0,
      );
    }
  } else {
    setBanner(
      state,
      `🚨 ${p.name} TERCIDUK ${guard.def.name}!${lostCount > 0 ? ` ${lostCount} jarahan tumpah!` : ''}`,
      'red',
      2.4,
    );
  }

  p.lastShovedBy = null;
  p.lastShovedTimer = 0;

  setSpeech(guard, '🚨 KENA KAU MALING!', 2.0);
  setSpeech(p, 'AMPUN BUUU!! 😭', 2.2);
  state.shakeIntensity = Math.max(state.shakeIntensity, 0.55);

  // Guard briefly celebrates & returns to patrol
  guard.aiState = 'suspicious';
  guard.chaseTargetId = null;
  guard.investigateX = guard.x;
  guard.investigateZ = guard.z;
  guard.investigateWaitTimer = 1.4;

  events.push({
    type: 'bust',
    guardId: guard.def.id,
    playerId: p.id,
    lostItems: lostCount,
    betrayerId,
    x: p.x,
    z: p.z,
  });
}

// ---------------------------------------------------------------------------
// Fixed-Timestep Simulation Update
// ---------------------------------------------------------------------------

export function stepMalingSimulation(state: MalingState, dt: number): MalingSimEvent[] {
  if (state.phase === 'finished') return [];
  const events: MalingSimEvent[] = [];
  state.tick += 1;
  state.elapsedSec += dt;

  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.bannerTimer <= 0) state.bannerText = null;
  }
  state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 1.8);

  // 1. Countdown Phase
  if (state.phase === 'countdown') {
    state.countdownTimer -= dt;
    const ceilSec = Math.max(0, Math.ceil(state.countdownTimer));
    if (ceilSec < state.lastCountdownInt && ceilSec > 0) {
      state.lastCountdownInt = ceilSec;
      events.push({ type: 'countdown_tick', secondsLeft: ceilSec });
    }
    if (state.countdownTimer <= 0) {
      state.phase = 'playing';
      setBanner(state, `🕵️ OPERASI ${state.map.name.toUpperCase()} DIMULAI!`, 'gold', 2.4);
      events.push({ type: 'match_start' });
    }
    return events;
  }

  // 2. Match Timer & Sultan Rush Trigger
  state.timeLeftSec = Math.max(0, state.timeLeftSec - dt);
  if (!state.sultanRushActive && state.timeLeftSec <= state.config.sultanRushSec) {
    state.sultanRushActive = true;
    setBanner(state, '🚨 RONDE SULTAN! 2× POIN · BRANKAS EMAS MUNCUL!', 'gold', 3.4);
    state.shakeIntensity = Math.max(state.shakeIntensity, 0.4);

    // Spawn special golden Sultan Vault at map's sultanVaultPad
    const sv = state.map.sultanVaultPad;
    state.lootItems.push({
      id: `sultan-vault-${++state.nextEntitySeq}`,
      kind: sv.kind,
      x: sv.x,
      z: sv.z,
      y: 0.45,
      padId: null,
      flightTimer: 0,
      flightDuration: 0,
      startX: sv.x,
      startZ: sv.z,
      targetX: sv.x,
      targetZ: sv.z,
      pickupLockTimer: 0,
      bobPhase: 0,
      isSultanSpecial: true,
    });
    events.push({ type: 'sultan_rush' });
  }

  if (state.securityDisabledTimer > 0) {
    state.securityDisabledTimer = Math.max(0, state.securityDisabledTimer - dt);
  }

  for (const sw of state.switches) {
    if (sw.cooldown > 0) sw.cooldown = Math.max(0, sw.cooldown - dt);
  }

  // 3. Update Players
  for (let pIdx = 0; pIdx < state.players.length; pIdx += 1) {
    const p = state.players[pIdx]!;
    p.rollCooldown = Math.max(0, p.rollCooldown - dt);
    p.shoveCooldown = Math.max(0, p.shoveCooldown - dt);
    p.canCooldown = Math.max(0, p.canCooldown - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.speedBoostTimer = Math.max(0, p.speedBoostTimer - dt);
    p.creakCooldown = Math.max(0, p.creakCooldown - dt);
    if (p.lastShovedTimer > 0) {
      p.lastShovedTimer = Math.max(0, p.lastShovedTimer - dt);
      if (p.lastShovedTimer <= 0) p.lastShovedBy = null;
    }
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer <= 0) p.speechText = null;
    }

    // Handle busted respawn timer
    if (p.bustTimer > 0) {
      p.bustTimer = Math.max(0, p.bustTimer - dt);
      if (p.bustTimer <= 0) {
        const sp = state.map.spawnPoints[pIdx % state.map.spawnPoints.length] ?? { x: 0, z: state.map.depth / 2 - 2 };
        p.x = sp.x;
        p.z = sp.z;
        p.vx = 0;
        p.vz = 0;
        p.kx = 0;
        p.kz = 0;
        p.invulnTimer = state.config.bustInvulnSec;
        p.mood = 'sneaky';
        setSpeech(p, 'Balas dendam! 😤', 1.4);
      }
      continue;
    }

    // Charge decoy aim if holding B
    if (p.isAimingCan) {
      p.canAimCharge = Math.min(1, p.canAimCharge + dt * 1.15);
    }

    // Hidden inside cardboard box/closet
    if (p.hiddenInSpotId) {
      p.vx = 0;
      p.vz = 0;
      p.mood = 'hidden';
      continue;
    }

    // Movement & Roll & Knockback
    let moveVx = 0;
    let moveVz = 0;

    if (p.rollTimer > 0) {
      p.rollTimer = Math.max(0, p.rollTimer - dt);
      const spd = state.config.baseSpeed * state.config.rollSpeedMult;
      moveVx = p.rollDirX * spd;
      moveVz = p.rollDirZ * spd;
      p.isSneaking = false;
    } else if (p.stunTimer > 0) {
      p.stunTimer = Math.max(0, p.stunTimer - dt);
      p.isSneaking = false;
    } else {
      const mag = Math.hypot(p.stickX, p.stickY);
      const hasHeavy = p.carriedLoot.some((k) => LOOT_CATALOG[k].weightSlots >= 2);
      const bagPenalty = hasHeavy ? state.config.heavySlowFactor : Math.max(0.86, 1 - p.carriedLoot.length * 0.045);
      const boostMult = p.speedBoostTimer > 0 ? 1.35 : 1;
      const aimSlow = p.isAimingCan ? 0.55 : 1;

      p.isSneaking = mag > 0.1 && mag <= state.config.sneakStickThreshold;
      const speed = state.config.baseSpeed * bagPenalty * boostMult * aimSlow;
      if (mag > 0.08) {
        moveVx = p.stickX * speed;
        moveVz = p.stickY * speed;
      }
    }

    // Decay knockback
    p.kx *= Math.exp(-8.5 * dt);
    p.kz *= Math.exp(-8.5 * dt);
    if (Math.hypot(p.kx, p.kz) < 0.08) {
      p.kx = 0;
      p.kz = 0;
    }

    p.vx = moveVx + p.kx;
    p.vz = moveVz + p.kz;

    const resolved = resolveCircleVsWalls(
      p.x + p.vx * dt,
      p.z + p.vz * dt,
      state.config.playerRadius,
      state.map.walls,
      state.map.width,
      state.map.depth,
    );
    p.x = resolved.x;
    p.z = resolved.z;

    const speedNow = Math.hypot(p.vx, p.vz);
    if (speedNow > 0.4) {
      p.walkPhase += dt * (p.rollTimer > 0 ? 22 : speedNow * 2.3);
    }

    // Creaky floorboards check (running full speed without sneaking or rolling)
    if (speedNow > 3.1 && !p.isSneaking && p.rollTimer <= 0 && p.creakCooldown <= 0) {
      const onCreak = state.map.creakZones.some((cz: CreakZone) => isInsideZone(p.x, p.z, cz));
      if (onCreak) {
        p.creakCooldown = 1.65;
        emitSoundRing(state, p.x, p.z, state.config.creakSoundRadius, 'creak', true);
        setSpeech(p, '🪵 Krieet!!', 1.0);
        events.push({ type: 'creak', playerId: p.id, x: p.x, z: p.z });
      }
    }

    // Auto-bank carried loot upon entering Getaway Zone!
    if (p.carriedLoot.length > 0 && isInsideZone(p.x, p.z, state.map.getawayZone)) {
      const count = p.carriedLoot.length;
      const slotsUsed = getBagSlotsUsed(p);
      const combo = slotsUsed >= state.config.maxBagSlots;
      const jackpots = p.carriedLoot.filter((k) => LOOT_CATALOG[k].isJackpot).length;
      const points = getCarriedValue(p, state.sultanRushActive);

      p.score += points;
      state.teamScore += points;
      p.itemsBanked += count;
      p.jackpotsBanked += jackpots;
      p.carriedLoot = [];
      p.mood = 'cheeky';

      emitSoundRing(state, p.x, p.z, 3.2, 'bank', false);
      setSpeech(p, combo ? `💰 BORONGAN +${points}!` : `💰 +${points}!`, 1.9);
      if (combo || jackpots > 0 || state.sultanRushActive) {
        setBanner(
          state,
          `💰 ${p.name} setor ${count} jarahan (+${points} pts${combo ? ' · BONUS BORONGAN!' : ''})!`,
          'mint',
          2.2,
        );
      }

      events.push({ type: 'bank', playerId: p.id, points, count, combo, x: p.x, z: p.z });
    }
  }

  // Player-vs-player soft separation (for unhidden, unbusted players)
  const minSep = state.config.playerRadius * 1.95;
  for (let i = 0; i < state.players.length; i += 1) {
    const a = state.players[i]!;
    if (a.bustTimer > 0 || a.hiddenInSpotId) continue;
    for (let j = i + 1; j < state.players.length; j += 1) {
      const b = state.players[j]!;
      if (b.bustTimer > 0 || b.hiddenInSpotId) continue;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 1e-4 && dist < minSep) {
        const push = (minSep - dist) * 0.4;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // 4. Update Decoy Cans in Flight
  const remainingCans: DecoyCanProjectile[] = [];
  for (const can of state.decoyCans) {
    can.elapsed += dt;
    const t = Math.min(1, can.elapsed / can.duration);
    can.x = can.startX + (can.targetX - can.startX) * t;
    can.z = can.startZ + (can.targetZ - can.startZ) * t;
    can.y = 0.25 + 4 * 2.1 * t * (1 - t);
    if (t >= 1) {
      emitSoundRing(state, can.targetX, can.targetZ, state.config.canSoundRadius, 'can', true);
      events.push({ type: 'can_land', ownerId: can.ownerId, x: can.targetX, z: can.targetZ });
    } else {
      remainingCans.push(can);
    }
  }
  state.decoyCans = remainingCans;

  // 5. Update Loot Items (scattering flight + pad respawn)
  for (const item of state.lootItems) {
    item.bobPhase += dt * 3.0;
    if (item.pickupLockTimer > 0) item.pickupLockTimer = Math.max(0, item.pickupLockTimer - dt);
    if (item.flightTimer > 0) {
      item.flightTimer = Math.max(0, item.flightTimer - dt);
      const t = 1 - item.flightTimer / Math.max(0.01, item.flightDuration);
      item.x = item.startX + (item.targetX - item.startX) * t;
      item.z = item.startZ + (item.targetZ - item.startZ) * t;
      item.y = 0.35 + 4 * 1.45 * t * (1 - t);
    } else {
      item.y = 0.35;
    }
  }
  for (const pad of state.lootPads) {
    if (!pad.activeLootId && pad.respawnTimer > 0) {
      pad.respawnTimer -= dt;
      if (pad.respawnTimer <= 0) {
        spawnLootOnPad(state, pad);
      }
    }
  }

  // 6. Update CCTV Cameras
  for (const cam of state.cctvs) {
    if (cam.alertTimer > 0) cam.alertTimer = Math.max(0, cam.alertTimer - dt);
    if (cam.alarmCooldown > 0) cam.alarmCooldown = Math.max(0, cam.alarmCooldown - dt);
    if (state.securityDisabledTimer > 0) continue;

    cam.angle = cam.def.baseAngle + Math.sin(state.elapsedSec * cam.def.sweepSpeed) * cam.def.sweepAmp;
    for (const p of state.players) {
      if (p.bustTimer > 0 || p.hiddenInSpotId || p.invulnTimer > 0) continue;
      if (isInsideZone(p.x, p.z, state.map.getawayZone)) continue;
      if (
        isPointInVisionCone(
          cam.def.x,
          cam.def.z,
          cam.angle,
          cam.def.range,
          cam.def.halfAngleRad,
          p.x,
          p.z,
          state.map.walls,
        )
      ) {
        cam.alertTimer = 1.1;
        if (cam.alarmCooldown <= 0) {
          cam.alarmCooldown = 3.2;
          emitSoundRing(state, p.x, p.z, 11.5, 'alarm', true);
          setSpeech(p, '📹 KENA CCTV!!', 1.5);
          setBanner(state, `📹 ALARM CCTV! ${p.name} terekam kamera!`, 'red', 2.0);
          events.push({ type: 'cctv_alarm', cctvId: cam.def.id, playerId: p.id, x: p.x, z: p.z });
        }
      }
    }
  }

  // 7. Update Laser Gates
  for (const laser of state.lasers) {
    if (state.securityDisabledTimer > 0) {
      laser.active = false;
      laser.warning = false;
      continue;
    }
    const phase = (state.elapsedSec + laser.def.phaseOffsetSec) % laser.def.cycleSec;
    laser.active = phase < laser.def.onDurationSec;
    laser.warning = !laser.active && phase >= laser.def.cycleSec - 0.55;

    if (laser.active) {
      for (const p of state.players) {
        if (p.bustTimer > 0 || p.hiddenInSpotId || p.invulnTimer > 0 || p.rollTimer > 0 || p.stunTimer > 0) {
          continue;
        }
        const dSq = pointToSegmentDistSq(
          p.x,
          p.z,
          laser.def.x1,
          laser.def.z1,
          laser.def.x2,
          laser.def.z2,
        );
        if (dSq < (state.config.playerRadius * 0.85) ** 2) {
          p.stunTimer = 0.75;
          p.mood = 'shoved';
          emitSoundRing(state, p.x, p.z, 11.0, 'alarm', true);
          setSpeech(p, '⚡ KESETRUM LASER!', 1.5);
          state.shakeIntensity = Math.max(state.shakeIntensity, 0.35);
          events.push({ type: 'laser_zap', laserId: laser.def.id, playerId: p.id, x: p.x, z: p.z });
        }
      }
    }
  }

  // 8. Update Guards AI & Bust Checks
  for (const p of state.players) {
    p.spottedByGuardId = null;
  }

  const rushSpeedMult = state.sultanRushActive ? 1.15 : 1.0;

  for (const g of state.guards) {
    if (g.speechTimer > 0) {
      g.speechTimer = Math.max(0, g.speechTimer - dt);
      if (g.speechTimer <= 0) g.speechText = null;
    }

    // Check vision cone against all unhidden players outside safe getaway zone
    let spottedPlayer: MalingPlayerState | null = null;
    let closestSpottedDist = Infinity;
    for (const p of state.players) {
      if (p.bustTimer > 0 || p.hiddenInSpotId || p.invulnTimer > 0) continue;
      if (isInsideZone(p.x, p.z, state.map.getawayZone)) continue;
      const sneakShrink = p.isSneaking ? 0.8 : 1.0;
      const effectiveRange = g.def.visionRange * sneakShrink;
      if (
        isPointInVisionCone(
          g.x,
          g.z,
          g.facing,
          effectiveRange,
          g.def.visionHalfAngleRad,
          p.x,
          p.z,
          g.def.ghostly ? [] : state.map.walls,
        )
      ) {
        const d = Math.hypot(p.x - g.x, p.z - g.z);
        if (d < closestSpottedDist) {
          spottedPlayer = p;
          closestSpottedDist = d;
        }
      }
    }

    if (spottedPlayer) {
      const wasChasingThis = g.aiState === 'chase' && g.chaseTargetId === spottedPlayer.id;
      g.aiState = 'chase';
      g.chaseTargetId = spottedPlayer.id;
      g.investigateX = spottedPlayer.x;
      g.investigateZ = spottedPlayer.z;
      g.chaseLoseTimer = 2.0;
      spottedPlayer.spottedByGuardId = g.def.id;
      if (!wasChasingThis) {
        setSpeech(g, g.def.role === 'hantu' ? '👻 KETAHUAAAN!' : '🚨 MALINGGG!!', 1.8);
        setSpeech(spottedPlayer, '😱 KABURRR!', 1.3);
        events.push({
          type: 'guard_alert',
          guardId: g.def.id,
          playerId: spottedPlayer.id,
          x: g.x,
          z: g.z,
        });
      }
    }

    let targetX = g.x;
    let targetZ = g.z;
    let moveSpeed = g.def.speed * rushSpeedMult;

    if (g.aiState === 'chase') {
      const target = state.players.find((pl) => pl.id === g.chaseTargetId);
      if (
        !target ||
        target.bustTimer > 0 ||
        target.invulnTimer > 0 ||
        isInsideZone(target.x, target.z, state.map.getawayZone)
      ) {
        g.aiState = 'patrol';
        g.chaseTargetId = null;
      } else {
        target.spottedByGuardId = g.def.id;
        if (!spottedPlayer || spottedPlayer.id !== target.id) {
          g.chaseLoseTimer -= dt;
        }
        if (target.hiddenInSpotId) {
          // Lost line of sight into hiding spot
          g.chaseLoseTimer -= dt * 2.2;
        } else {
          g.investigateX = target.x;
          g.investigateZ = target.z;
        }
        targetX = g.investigateX;
        targetZ = g.investigateZ;
        moveSpeed = g.def.chaseSpeed * rushSpeedMult;

        if (g.chaseLoseTimer <= 0) {
          g.aiState = 'suspicious';
          g.chaseTargetId = null;
          g.investigateWaitTimer = 1.4;
          setSpeech(g, '❓ Kok hilang?!', 1.4);
        }
      }
    } else if (g.aiState === 'suspicious') {
      targetX = g.investigateX;
      targetZ = g.investigateZ;
      moveSpeed = g.def.speed * 1.15 * rushSpeedMult;
      const dist = Math.hypot(targetX - g.x, targetZ - g.z);
      if (dist < 0.75) {
        moveSpeed = 0;
        g.investigateWaitTimer -= dt;
        g.facing = normalizeAngle(g.facing + Math.sin(state.elapsedSec * 3.8) * dt * 2.2);
        if (g.investigateWaitTimer <= 0) {
          g.aiState = 'patrol';
        }
      }
    } else {
      const wp = g.def.patrol[g.waypointIndex] ?? g.def.patrol[0] ?? { x: g.x, z: g.z };
      targetX = wp.x;
      targetZ = wp.z;
      const dist = Math.hypot(targetX - g.x, targetZ - g.z);
      if (dist < 0.55) {
        g.waypointIndex = (g.waypointIndex + 1) % g.def.patrol.length;
      }
    }

    if (moveSpeed > 0.01) {
      const dx = targetX - g.x;
      const dz = targetZ - g.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const desiredAngle = Math.atan2(dz, dx);
        g.facing = moveTowardsAngle(g.facing, desiredAngle, dt * (g.aiState === 'chase' ? 8.5 : 5.2));
        const stepX = (dx / dist) * moveSpeed * dt;
        const stepZ = (dz / dist) * moveSpeed * dt;

        if (g.def.ghostly) {
          const hw = state.map.width / 2 - 0.6;
          const hd = state.map.depth / 2 - 0.6;
          g.x = Math.max(-hw, Math.min(hw, g.x + stepX));
          g.z = Math.max(-hd, Math.min(hd, g.z + stepZ));
        } else {
          const prevX = g.x;
          const prevZ = g.z;
          const res = resolveCircleVsWalls(
            g.x + stepX,
            g.z + stepZ,
            0.46,
            state.map.walls,
            state.map.width,
            state.map.depth,
          );
          g.x = res.x;
          g.z = res.z;
          // If blocked against a wall while investigating, slide or give up smoothly
          const moved = Math.hypot(g.x - prevX, g.z - prevZ);
          if (moved < moveSpeed * dt * 0.22 && g.aiState === 'suspicious') {
            g.investigateWaitTimer -= dt * 2.5;
          }
        }
        g.walkPhase += dt * moveSpeed * 2.6;
      }
    }

    // Prevent guard from camping inside the safe getaway zone
    if (isInsideZone(g.x, g.z, state.map.getawayZone)) {
      g.z = state.map.getawayZone.z - state.map.getawayZone.d / 2 - 0.55;
      if (g.aiState === 'chase') {
        g.aiState = 'patrol';
        g.chaseTargetId = null;
      }
    }

    // Catch check!
    for (const p of state.players) {
      if (p.bustTimer > 0 || p.hiddenInSpotId || p.invulnTimer > 0) continue;
      if (isInsideZone(p.x, p.z, state.map.getawayZone)) continue;
      const dist = Math.hypot(p.x - g.x, p.z - g.z);
      if (dist <= state.config.guardCatchRadius) {
        bustPlayer(state, g, p, events);
        break;
      }
    }
  }

  // Update dynamic moods for players
  for (const p of state.players) {
    if (p.bustTimer > 0 || p.stunTimer > 0) {
      p.mood = 'shoved';
    } else if (p.hiddenInSpotId) {
      p.mood = 'hidden';
    } else if (p.spottedByGuardId) {
      p.mood = 'panicked';
    } else if (p.carriedLoot.some((k) => LOOT_CATALOG[k].isJackpot)) {
      p.mood = 'greedy';
    } else if (p.mood !== 'cheeky' || p.speechTimer <= 0) {
      p.mood = 'sneaky';
    }
  }

  // 9. Update Sound Rings
  const activeRings: SoundRing[] = [];
  for (const r of state.soundRings) {
    r.age += dt;
    const t = Math.min(1, r.age / r.maxAge);
    r.radius = 0.4 + (r.maxRadius - 0.4) * t;
    if (r.age < r.maxAge) activeRings.push(r);
  }
  state.soundRings = activeRings;

  // 10. Check Match End
  if (state.timeLeftSec <= 0) {
    state.phase = 'finished';
    events.push({ type: 'match_end' });
  }

  return events;
}

// ---------------------------------------------------------------------------
// Results & Podium Summary
// ---------------------------------------------------------------------------

export function computeCoopStars(teamScore: number, thresholds: [number, number, number]): number {
  if (teamScore >= thresholds[2]) return 3;
  if (teamScore >= thresholds[1]) return 2;
  if (teamScore >= thresholds[0]) return 1;
  return 0;
}

export function computeMalingResults(state: MalingState): GameResult[] {
  if (state.mode === 'komplotan') {
    return state.players.map((p) => ({
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: state.teamScore,
      rank: 1,
    }));
  }

  const sorted = [...state.players].sort(
    (a, b) => b.score - a.score || b.itemsBanked - a.itemsBanked || a.timesBusted - b.timesBusted,
  );
  let currentRank = 1;
  return sorted.map((p, idx) => {
    const prev = idx > 0 ? sorted[idx - 1] : undefined;
    if (prev && prev.score > p.score) {
      currentRank = idx + 1;
    }
    return {
      playerId: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      score: p.score,
      rank: currentRank,
    };
  });
}

export function buildMalingSummary(state: MalingState): MalingMatchSummary {
  const results = computeMalingResults(state);
  const first = results[0];
  const second = results[1];
  const sharedWin =
    state.mode === 'rebutan' &&
    Boolean(first && second && first.score === second.score && first.score > 0);

  const byBanked = [...state.players].sort((a, b) => b.itemsBanked - a.itemsBanked || b.score - a.score);
  const byBetrayal = [...state.players].sort(
    (a, b) => b.betrayals * 3 + b.shovesLanded - (a.betrayals * 3 + a.shovesLanded),
  );
  const byBusted = [...state.players].sort((a, b) => b.timesBusted - a.timesBusted);
  const byCans = [...state.players].sort((a, b) => b.cansThrown - a.cansThrown);

  const totalItemsBanked = state.players.reduce((s, p) => s + p.itemsBanked, 0);
  const totalBetrayals = state.players.reduce((s, p) => s + p.betrayals, 0);
  const totalBusts = state.players.reduce((s, p) => s + p.timesBusted, 0);
  const totalCansThrown = state.players.reduce((s, p) => s + p.cansThrown, 0);

  return {
    mapId: state.map.id,
    mapName: state.map.name,
    mode: state.mode,
    modeLabel: MALING_MODES[state.mode].name,
    teamScore: state.teamScore,
    stars: computeCoopStars(state.teamScore, state.map.coopStarThresholds),
    starThresholds: state.map.coopStarThresholds,
    totalItemsBanked,
    totalBetrayals,
    totalBusts,
    totalCansThrown,
    kingThiefName: byBanked[0] && byBanked[0].itemsBanked > 0 ? byBanked[0].name : null,
    topBetrayerName:
      byBetrayal[0] && (byBetrayal[0].betrayals > 0 || byBetrayal[0].shovesLanded > 0)
        ? byBetrayal[0].name
        : null,
    mostBustedName: byBusted[0] && byBusted[0].timesBusted > 0 ? byBusted[0].name : null,
    canMasterName: byCans[0] && byCans[0].cansThrown > 0 ? byCans[0].name : null,
    sharedWin,
  };
}
