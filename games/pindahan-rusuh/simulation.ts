import type { AvatarId, GameResult, PlayerPublic } from '@ramean/shared';
import { createSeededRng, type SeededRng } from '../_shared/prng';
import {
  PINDAHAN_RUSUH_CONFIG,
  type PindahanModeId,
  type PindahanRusuhConfig,
  type PindahanStageId,
} from './config';
import {
  getPindahanStage,
  type FurnitureKind,
  type PindahanStageDef,
  type TruckZoneDef,
} from './levels';

export const FIXED_DT = 1 / 60;

export type PindahanExpression = 'happy' | 'effort' | 'panic' | 'bonk' | 'slap' | 'victory';
export type PindahanPrimaryMode = 'grab' | 'coop_grab' | 'throw';
export type PindahanSecondaryMode = 'jump' | 'slap_pest' | 'slap_rival';

export interface PindahanPlayerState {
  id: string;
  name: string;
  avatar: AvatarId;
  color: string;
  team: 0 | 1;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingX: number;
  facingZ: number;
  stickX: number;
  stickY: number;
  grounded: boolean;
  holdingItemId: string | null;
  stunTimer: number;
  slapCooldown: number;
  slapAnimTimer: number;
  walkCycle: number;
  score: number;
  deliveredCount: number;
  coopLifts: number;
  windowThrows: number;
  slapsLanded: number;
  expression: PindahanExpression;
  speechText: string;
  speechTimer: number;
}

export interface PindahanItemState {
  id: string;
  kind: FurnitureKind;
  label: string;
  emoji: string;
  heavy: boolean;
  golden: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotY: number;
  width: number;
  height: number;
  depth: number;
  points: number;
  colorHex: string;
  accentHex: string;
  carrierIds: string[];
  lastHolderIds: string[];
  thrownTimer: number;
  brokeWindowOnThrow: boolean;
  delivered: boolean;
  deliveredToTeam: 0 | 1 | null;
  deliveredSlotIndex: number;
}

export interface PindahanWallState {
  id: string;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  kind: 'solid' | 'window' | 'sliding_door';
  colorHex?: string;
  buttonId?: string;
  slideAxis?: 'x' | 'z';
  slideDistance: number;
  openProgress: number;
  broken: boolean;
}

export interface PindahanPestState {
  id: string;
  kind: 'kucing' | 'hantu' | 'drone';
  homeX: number;
  homeZ: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  patrolRadius: number;
  speed: number;
  patrolAngle: number;
  banishTimer: number;
  hitCooldown: number;
}

export interface PindahanWindState {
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
  active: boolean;
}

export type PindahanSimEvent =
  | { type: 'grab'; playerId: string; itemId: string; coop: boolean; heavy: boolean; x: number; y: number; z: number }
  | { type: 'throw'; playerId: string; itemId: string; coop: boolean; x: number; y: number; z: number }
  | { type: 'jump'; playerId: string }
  | { type: 'slap'; attackerId: string; hitKind: 'miss' | 'pest' | 'rival'; targetId?: string; x: number; y: number; z: number }
  | { type: 'window_smash'; playerId: string | null; wallId: string; x: number; y: number; z: number }
  | { type: 'deliver'; itemId: string; label: string; team: 0 | 1; points: number; coop: boolean; windowBonus: boolean; carrierIds: string[]; x: number; y: number; z: number }
  | { type: 'pest_hit'; playerId: string; pestKind: 'kucing' | 'hantu' | 'drone'; x: number; y: number; z: number }
  | { type: 'door_toggle'; wallId: string; opened: boolean }
  | { type: 'wave_clear'; bonusPoints: number };

export interface PindahanAwardEntry {
  emoji: string;
  title: string;
  playerName: string;
  detail: string;
}

export interface PindahanMatchSummary {
  stageName: string;
  stageEmoji: string;
  mode: PindahanModeId;
  modeLabel: string;
  totalDelivered: number;
  targetDelivered: number;
  teamScores: [number, number];
  teamDelivered: [number, number];
  coopStars: 1 | 2 | 3;
  windowsSmashed: number;
  coopLiftDeliveries: number;
  timeLeftSec: number;
  awards: PindahanAwardEntry[];
}

export interface PindahanRusuhState {
  stage: PindahanStageDef;
  mode: PindahanModeId;
  config: PindahanRusuhConfig;
  prng: SeededRng;
  elapsed: number;
  timeLeftSec: number;
  finished: boolean;
  finishReason: 'target_reached' | 'timeout' | null;
  trucks: TruckZoneDef[];
  players: PindahanPlayerState[];
  items: PindahanItemState[];
  walls: PindahanWallState[];
  buttonPressed: Record<string, boolean>;
  pests: PindahanPestState[];
  windGates: PindahanWindState[];
  teamScores: [number, number];
  teamDelivered: [number, number];
  totalDelivered: number;
  windowsSmashed: number;
  coopLiftDeliveries: number;
  bannerText: string;
  bannerTimer: number;
  shakeIntensity: number;
  waveCount: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function setSpeech(p: PindahanPlayerState, text: string, duration = 1.65): void {
  p.speechText = text;
  p.speechTimer = duration;
}

function spawnItemsForStage(stage: PindahanStageDef, waveIndex: number): PindahanItemState[] {
  return stage.furniture.map((f) => ({
    id: waveIndex === 0 ? f.id : `${f.id}-w${waveIndex}`,
    kind: f.kind,
    label: f.label,
    emoji: f.emoji,
    heavy: f.heavy,
    golden: Boolean(f.golden),
    x: f.x,
    y: 0,
    z: f.z,
    vx: 0,
    vy: 0,
    vz: 0,
    rotY: 0,
    width: f.width,
    height: f.height,
    depth: f.depth,
    points: f.points,
    colorHex: f.colorHex,
    accentHex: f.accentHex,
    carrierIds: [],
    lastHolderIds: [],
    thrownTimer: 0,
    brokeWindowOnThrow: false,
    delivered: false,
    deliveredToTeam: null,
    deliveredSlotIndex: -1,
  }));
}

export function createPindahanRusuhState(
  playersPublic: PlayerPublic[],
  options: {
    stageId?: PindahanStageId;
    mode?: PindahanModeId;
    seed?: number;
    config?: Partial<PindahanRusuhConfig>;
  } = {},
): PindahanRusuhState {
  const stage = getPindahanStage(options.stageId ?? 'rumah');
  const mode: PindahanModeId = options.mode ?? 'coop';
  const config: PindahanRusuhConfig = { ...PINDAHAN_RUSUH_CONFIG, ...options.config };
  const prng = createSeededRng(options.seed ?? 20261217);
  const trucks: TruckZoneDef[] = mode === 'rival' ? [...stage.rivalTrucks] : [stage.coopTruck];

  const players: PindahanPlayerState[] = playersPublic.map((p, idx) => {
    const team: 0 | 1 = mode === 'rival' ? (idx % 2 === 0 ? 0 : 1) : 0;
    const sp = stage.playerSpawns[idx % stage.playerSpawns.length]!;
    return {
      id: p.id,
      name: p.name,
      avatar: p.avatar,
      color: p.color,
      team,
      x: sp.x,
      y: 0,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      facingX: 0,
      facingZ: -1,
      stickX: 0,
      stickY: 0,
      grounded: true,
      holdingItemId: null,
      stunTimer: 0,
      slapCooldown: 0,
      slapAnimTimer: 0,
      walkCycle: 0,
      score: 0,
      deliveredCount: 0,
      coopLifts: 0,
      windowThrows: 0,
      slapsLanded: 0,
      expression: 'happy',
      speechText: mode === 'rival' ? (team === 0 ? 'TIM ORANYE!' : 'TIM BIRU!') : 'GAS PINDAHAN!',
      speechTimer: 2.0,
    };
  });

  const walls: PindahanWallState[] = stage.walls.map((w) => ({
    id: w.id,
    baseX: w.x,
    baseZ: w.z,
    x: w.x,
    z: w.z,
    width: w.width,
    height: w.height,
    depth: w.depth,
    kind: w.kind,
    colorHex: w.colorHex,
    buttonId: w.buttonId,
    slideAxis: w.slideAxis,
    slideDistance: w.slideDistance ?? 0,
    openProgress: 0,
    broken: false,
  }));

  const pests: PindahanPestState[] = stage.pests.map((ps, idx) => ({
    id: ps.id,
    kind: ps.kind,
    homeX: ps.x,
    homeZ: ps.z,
    x: ps.x,
    y: ps.kind === 'kucing' ? 0 : 0.7,
    z: ps.z,
    vx: 0,
    vz: 0,
    facingX: 1,
    facingZ: 0,
    patrolRadius: ps.patrolRadius,
    speed: ps.speed,
    patrolAngle: idx * 2.1,
    banishTimer: 0,
    hitCooldown: 0,
  }));

  const windGates: PindahanWindState[] = stage.windGates.map((wg) => ({
    ...wg,
    active: false,
  }));

  const buttonPressed: Record<string, boolean> = {};
  for (const b of stage.buttons) {
    buttonPressed[b.id] = false;
  }

  return {
    stage,
    mode,
    config,
    prng,
    elapsed: 0,
    timeLeftSec: config.matchDurationSec,
    finished: false,
    finishReason: null,
    trucks,
    players,
    items: spawnItemsForStage(stage, 0),
    walls,
    buttonPressed,
    pests,
    windGates,
    teamScores: [0, 0],
    teamDelivered: [0, 0],
    totalDelivered: 0,
    windowsSmashed: 0,
    coopLiftDeliveries: 0,
    bannerText:
      mode === 'rival'
        ? '⚔️ DUEL 2 TRUK: REBUT PERABOT SEBANYAK-BANYAKNYA!'
        : `🚛 ANGKUT ${stage.targetDeliveriesCoop} PERABOT KE BAK TRUK!`,
    bannerTimer: 2.6,
    shakeIntensity: 0,
    waveCount: 1,
  };
}

export function setPindahanPlayerStick(
  state: PindahanRusuhState,
  playerId: string,
  x: number,
  y: number,
): void {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) return;
  const mag = Math.hypot(x, y);
  if (mag > 1) {
    p.stickX = x / mag;
    p.stickY = y / mag;
  } else if (mag < 0.08) {
    p.stickX = 0;
    p.stickY = 0;
  } else {
    p.stickX = x;
    p.stickY = y;
  }
}

function findGrabbableItem(
  state: PindahanRusuhState,
  player: PindahanPlayerState,
): PindahanItemState | null {
  let best: PindahanItemState | null = null;
  let bestDist = Infinity;

  for (const item of state.items) {
    if (item.delivered) continue;
    // Can grab if free, OR if heavy and only 1 carrier (and compatible team in rival mode)
    if (item.carrierIds.length >= 2) continue;
    if (item.carrierIds.length === 1) {
      if (!item.heavy) continue;
      const otherCarrier = state.players.find((pl) => pl.id === item.carrierIds[0]);
      if (state.mode === 'rival' && otherCarrier && otherCarrier.team !== player.team) {
        continue;
      }
    }
    const itemRadius = Math.max(item.width, item.depth) * 0.45;
    const dist = Math.hypot(item.x - player.x, item.z - player.z);
    if (dist <= state.config.grabRadius + itemRadius && dist < bestDist) {
      bestDist = dist;
      best = item;
    }
  }
  return best;
}

function findSlapTarget(
  state: PindahanRusuhState,
  player: PindahanPlayerState,
): { kind: 'pest'; pest: PindahanPestState } | { kind: 'rival'; rival: PindahanPlayerState } | null {
  let bestDist = state.config.slapRadius;
  let bestPest: PindahanPestState | null = null;
  for (const pest of state.pests) {
    if (pest.banishTimer > 0) continue;
    const dist = Math.hypot(pest.x - player.x, pest.z - player.z);
    if (dist < bestDist) {
      bestDist = dist;
      bestPest = pest;
    }
  }
  if (bestPest) return { kind: 'pest', pest: bestPest };

  if (state.mode === 'rival') {
    let bestRival: PindahanPlayerState | null = null;
    for (const other of state.players) {
      if (other.id === player.id || other.team === player.team || other.stunTimer > 0) continue;
      const dist = Math.hypot(other.x - player.x, other.z - player.z);
      if (dist < bestDist) {
        bestDist = dist;
        bestRival = other;
      }
    }
    if (bestRival) return { kind: 'rival', rival: bestRival };
  }
  return null;
}

export function getPindahanPrimaryMode(
  state: PindahanRusuhState,
  player: PindahanPlayerState,
): PindahanPrimaryMode {
  if (player.holdingItemId) return 'throw';
  const candidate = findGrabbableItem(state, player);
  if (candidate && candidate.heavy && candidate.carrierIds.length === 1) {
    return 'coop_grab';
  }
  return 'grab';
}

export function getPindahanSecondaryMode(
  state: PindahanRusuhState,
  player: PindahanPlayerState,
): PindahanSecondaryMode {
  const target = findSlapTarget(state, player);
  if (target?.kind === 'pest') return 'slap_pest';
  if (target?.kind === 'rival') return 'slap_rival';
  return 'jump';
}

function detachPlayerFromItem(state: PindahanRusuhState, player: PindahanPlayerState): void {
  if (!player.holdingItemId) return;
  const item = state.items.find((it) => it.id === player.holdingItemId);
  player.holdingItemId = null;
  if (!item) return;
  item.carrierIds = item.carrierIds.filter((id) => id !== player.id);
}

export function triggerPindahanGrabOrThrow(
  state: PindahanRusuhState,
  playerId: string,
  events: PindahanSimEvent[],
): void {
  if (state.finished) return;
  const player = state.players.find((pl) => pl.id === playerId);
  if (!player || player.stunTimer > 0) return;

  if (player.holdingItemId) {
    const item = state.items.find((it) => it.id === player.holdingItemId);
    if (!item) {
      player.holdingItemId = null;
      return;
    }

    const wasCoop = item.carrierIds.length >= 2;
    item.lastHolderIds = [...item.carrierIds];
    // Release all carriers on throw so heavy co-op throws feel super snappy!
    for (const cid of item.carrierIds) {
      const carrier = state.players.find((pl) => pl.id === cid);
      if (carrier) carrier.holdingItemId = null;
    }
    item.carrierIds = [];

    const dirX = Math.hypot(player.stickX, player.stickY) > 0.18 ? player.stickX : player.facingX;
    const dirZ = Math.hypot(player.stickX, player.stickY) > 0.18 ? player.stickY : player.facingZ;
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;

    const throwSpeed = !item.heavy
      ? state.config.throwLightSpeed
      : wasCoop
        ? state.config.throwHeavyCoopSpeed
        : state.config.throwHeavySoloSpeed;
    const throwUp = !item.heavy
      ? state.config.throwLightUp
      : wasCoop
        ? state.config.throwHeavyCoopUp
        : state.config.throwHeavySoloUp;

    item.vx = nx * throwSpeed + player.vx * 0.35;
    item.vz = nz * throwSpeed + player.vz * 0.35;
    item.vy = throwUp;
    item.y = Math.max(0.55, item.y);
    item.thrownTimer = 1.45;
    item.brokeWindowOnThrow = false;

    setSpeech(player, wasCoop ? 'LEMPAR BARENG!!' : 'HUP! LEMPAR!', 1.2);
    events.push({
      type: 'throw',
      playerId: player.id,
      itemId: item.id,
      coop: wasCoop,
      x: item.x,
      y: item.y + 0.4,
      z: item.z,
    });
    return;
  }

  const candidate = findGrabbableItem(state, player);
  if (!candidate) return;

  candidate.carrierIds.push(player.id);
  candidate.lastHolderIds = [...candidate.carrierIds];
  candidate.thrownTimer = 0;
  candidate.brokeWindowOnThrow = false;
  player.holdingItemId = candidate.id;

  const isCoop = candidate.carrierIds.length >= 2;
  if (isCoop) {
    player.coopLifts += 1;
    setSpeech(player, 'BANTU ANGKAT! 💪', 1.5);
    const partner = state.players.find((pl) => pl.id === candidate.carrierIds[0]);
    if (partner && partner.id !== player.id) {
      partner.coopLifts += 1;
      setSpeech(partner, 'NAH GITU DONG!', 1.4);
    }
  } else if (candidate.heavy) {
    setSpeech(player, 'BERAT WOI! BANTU!', 1.7);
  } else {
    setSpeech(player, `ANGKUT ${candidate.emoji}`, 1.1);
  }

  events.push({
    type: 'grab',
    playerId: player.id,
    itemId: candidate.id,
    coop: isCoop,
    heavy: candidate.heavy,
    x: candidate.x,
    y: candidate.y + 0.5,
    z: candidate.z,
  });
}

export function triggerPindahanJumpOrSlap(
  state: PindahanRusuhState,
  playerId: string,
  events: PindahanSimEvent[],
): void {
  if (state.finished) return;
  const player = state.players.find((pl) => pl.id === playerId);
  if (!player || player.stunTimer > 0) return;

  const target = findSlapTarget(state, player);
  if (target && player.slapCooldown <= 0) {
    player.slapCooldown = state.config.slapCooldownSec;
    player.slapAnimTimer = state.config.slapDurationSec;
    player.expression = 'slap';

    if (target.kind === 'pest') {
      const pest = target.pest;
      pest.banishTimer = state.config.pestBanishSec;
      player.score += 30;
      player.slapsLanded += 1;
      state.teamScores[player.team] += 30;
      const shout =
        pest.kind === 'kucing'
          ? 'HUS KUCING OYEN!'
          : pest.kind === 'hantu'
            ? 'PERGI HANTU!!'
            : 'GEBUK DRONE!';
      setSpeech(player, shout, 1.5);
      events.push({
        type: 'slap',
        attackerId: player.id,
        hitKind: 'pest',
        targetId: pest.id,
        x: pest.x,
        y: pest.y + 0.6,
        z: pest.z,
      });
      return;
    }

    if (target.kind === 'rival') {
      const rival = target.rival;
      const dx = rival.x - player.x;
      const dz = rival.z - player.z;
      const len = Math.hypot(dx, dz) || 1;
      rival.vx = (dx / len) * state.config.slapImpulse;
      rival.vz = (dz / len) * state.config.slapImpulse;
      rival.vy = 4.2;
      rival.grounded = false;
      rival.stunTimer = state.config.stunDurationSec;
      rival.expression = 'bonk';
      detachPlayerFromItem(state, rival);
      player.score += 35;
      player.slapsLanded += 1;
      state.teamScores[player.team] += 35;
      setSpeech(player, 'SINI BARANGNYA!', 1.4);
      setSpeech(rival, 'ADUH KENA TAMPAR!', 1.4);
      events.push({
        type: 'slap',
        attackerId: player.id,
        hitKind: 'rival',
        targetId: rival.id,
        x: rival.x,
        y: rival.y + 0.7,
        z: rival.z,
      });
      return;
    }
  }

  // Otherwise: 3D Jump!
  if (player.grounded) {
    player.vy = state.config.jumpVelocity;
    player.grounded = false;
    events.push({ type: 'jump', playerId: player.id });
  }
}

function resolveCircleVsWall(
  cx: number,
  cz: number,
  radius: number,
  wall: PindahanWallState,
): { hit: boolean; nx: number; nz: number; pushX: number; pushZ: number } {
  if (wall.broken) return { hit: false, nx: 0, nz: 0, pushX: 0, pushZ: 0 };
  const halfW = wall.width * 0.5;
  const halfD = wall.depth * 0.5;
  const closestX = clamp(cx, wall.x - halfW, wall.x + halfW);
  const closestZ = clamp(cz, wall.z - halfD, wall.z + halfD);
  const dx = cx - closestX;
  const dz = cz - closestZ;
  const distSq = dx * dx + dz * dz;

  if (distSq >= radius * radius) {
    return { hit: false, nx: 0, nz: 0, pushX: 0, pushZ: 0 };
  }

  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const overlap = radius - dist;
    const nx = dx / dist;
    const nz = dz / dist;
    return { hit: true, nx, nz, pushX: nx * overlap, pushZ: nz * overlap };
  }

  // Center inside wall box: push along shallowest axis
  const penX = halfW - Math.abs(cx - wall.x) + radius;
  const penZ = halfD - Math.abs(cz - wall.z) + radius;
  if (penX < penZ) {
    const sign = cx >= wall.x ? 1 : -1;
    return { hit: true, nx: sign, nz: 0, pushX: sign * penX, pushZ: 0 };
  }
  const sign = cz >= wall.z ? 1 : -1;
  return { hit: true, nx: 0, nz: sign, pushX: 0, pushZ: sign * penZ };
}

function isPointInsideRect(
  x: number,
  z: number,
  rx: number,
  rz: number,
  width: number,
  depth: number,
): boolean {
  return Math.abs(x - rx) <= width * 0.5 && Math.abs(z - rz) <= depth * 0.5;
}

export function stepPindahanRusuh(
  state: PindahanRusuhState,
  dt: number,
  events: PindahanSimEvent[],
): void {
  if (state.finished) return;

  state.elapsed += dt;
  state.timeLeftSec = Math.max(0, state.config.matchDurationSec - state.elapsed);
  if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  if (state.shakeIntensity > 0) state.shakeIntensity = Math.max(0, state.shakeIntensity - dt * 2.8);

  // 1. Update Wind Gates
  for (const wg of state.windGates) {
    const cycle = ((state.elapsed + wg.phaseOffset) % wg.periodSec) / wg.periodSec;
    wg.active = cycle < wg.activeRatio;
  }

  // 2. Update Floor Buttons & Sliding Doors
  for (const b of state.stage.buttons) {
    state.buttonPressed[b.id] = false;
  }
  for (const b of state.stage.buttons) {
    const pressedByPlayer = state.players.some(
      (p) => Math.hypot(p.x - b.x, p.z - b.z) <= b.radius + 0.35,
    );
    const pressedByItem = state.items.some(
      (it) => !it.delivered && it.y < 0.4 && Math.hypot(it.x - b.x, it.z - b.z) <= b.radius + 0.5,
    );
    if (pressedByPlayer || pressedByItem) {
      state.buttonPressed[b.id] = true;
    }
  }
  for (const w of state.walls) {
    if (w.kind === 'sliding_door' && w.buttonId) {
      const target = state.buttonPressed[w.buttonId] ? 1 : 0;
      const prevOpen = w.openProgress > 0.5;
      const rate = target > w.openProgress ? 3.4 : 1.5;
      w.openProgress = clamp(
        w.openProgress + Math.sign(target - w.openProgress) * rate * dt,
        0,
        1,
      );
      const nowOpen = w.openProgress > 0.5;
      if (nowOpen !== prevOpen) {
        events.push({ type: 'door_toggle', wallId: w.id, opened: nowOpen });
      }
      if (w.slideAxis === 'z') {
        w.z = w.baseZ + w.openProgress * w.slideDistance;
      } else {
        w.x = w.baseX + w.openProgress * w.slideDistance;
      }
    }
  }

  // 3. Update Players
  for (const p of state.players) {
    if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
    if (p.slapCooldown > 0) p.slapCooldown = Math.max(0, p.slapCooldown - dt);
    if (p.slapAnimTimer > 0) p.slapAnimTimer = Math.max(0, p.slapAnimTimer - dt);
    if (p.speechTimer > 0) {
      p.speechTimer = Math.max(0, p.speechTimer - dt);
      if (p.speechTimer <= 0) p.speechText = '';
    }

    let speedMult = 1;
    const heldItem = p.holdingItemId
      ? state.items.find((it) => it.id === p.holdingItemId && !it.delivered)
      : undefined;
    if (heldItem) {
      if (!heldItem.heavy) {
        speedMult = state.config.carryLightSpeedMult;
      } else if (heldItem.carrierIds.length >= 2) {
        speedMult = state.config.carryHeavyCoopSpeedMult;
      } else {
        speedMult = state.config.carryHeavySoloSpeedMult;
      }
    }

    if (p.stunTimer <= 0) {
      const targetVx = p.stickX * state.config.runSpeed * speedMult;
      const targetVz = p.stickY * state.config.runSpeed * speedMult;
      const accel = p.grounded ? state.config.groundAccel : state.config.groundAccel * 0.55;
      const blend = Math.min(1, accel * dt);
      p.vx += (targetVx - p.vx) * blend;
      p.vz += (targetVz - p.vz) * blend;

      const stickMag = Math.hypot(p.stickX, p.stickY);
      if (stickMag > 0.16) {
        p.facingX = p.stickX / stickMag;
        p.facingZ = p.stickY / stickMag;
      }
    } else {
      const drag = Math.exp(-5.2 * dt);
      p.vx *= drag;
      p.vz *= drag;
    }

    // Conveyor push on player
    for (const cv of state.stage.conveyors) {
      if (p.grounded && isPointInsideRect(p.x, p.z, cv.x, cv.z, cv.width, cv.depth)) {
        p.vx += cv.pushX * dt * 5.2;
        p.vz += cv.pushZ * dt * 5.2;
      }
    }
    // Wind gate push on player
    for (const wg of state.windGates) {
      if (wg.active && isPointInsideRect(p.x, p.z, wg.x, wg.z, wg.width, wg.depth)) {
        p.vx += wg.pushX * dt * 4.5;
        p.vz += wg.pushZ * dt * 4.5;
      }
    }

    // Integrate 3D position
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    p.vy -= state.config.gravity * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
    } else {
      p.grounded = false;
    }

    // Arena bounds
    const maxX = state.stage.arenaHalfW - state.config.playerRadius;
    const maxZ = state.stage.arenaHalfD - state.config.playerRadius;
    p.x = clamp(p.x, -maxX, maxX);
    p.z = clamp(p.z, -maxZ, maxZ);

    // Wall collisions for player
    for (const w of state.walls) {
      if (w.broken) continue;
      const res = resolveCircleVsWall(p.x, p.z, state.config.playerRadius, w);
      if (res.hit) {
        p.x += res.pushX;
        p.z += res.pushZ;
      }
    }

    // Walk animation
    const planarSpeed = Math.hypot(p.vx, p.vz);
    if (p.grounded && planarSpeed > 0.4) {
      p.walkCycle += dt * planarSpeed * 2.1;
    }

    // Dynamic facial expression
    const pestNear = state.pests.some(
      (ps) => ps.banishTimer <= 0 && Math.hypot(ps.x - p.x, ps.z - p.z) < 2.6,
    );
    if (p.stunTimer > 0) {
      p.expression = 'bonk';
    } else if (p.slapAnimTimer > 0) {
      p.expression = 'slap';
    } else if (pestNear) {
      p.expression = 'panic';
    } else if (heldItem && heldItem.heavy && heldItem.carrierIds.length === 1) {
      p.expression = 'effort';
    } else {
      p.expression = 'happy';
    }
  }

  // Player-to-player soft separation
  for (let i = 0; i < state.players.length; i++) {
    for (let j = i + 1; j < state.players.length; j++) {
      const a = state.players[i]!;
      const b = state.players[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const minDist = state.config.playerRadius * 1.9;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const push = (minDist - dist) * 0.45;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * push;
        a.z -= nz * push;
        b.x += nx * push;
        b.z += nz * push;
      }
    }
  }

  // 4. Update Pests (kucing, hantu, drone)
  for (const pest of state.pests) {
    if (pest.hitCooldown > 0) pest.hitCooldown = Math.max(0, pest.hitCooldown - dt);
    if (pest.banishTimer > 0) {
      pest.banishTimer = Math.max(0, pest.banishTimer - dt);
      continue;
    }

    // Chase nearest carrier within 4.6m of home, else patrol circle
    let targetX = pest.homeX + Math.cos(pest.patrolAngle) * pest.patrolRadius;
    let targetZ = pest.homeZ + Math.sin(pest.patrolAngle) * (pest.patrolRadius * 0.6);
    pest.patrolAngle += dt * 1.15;

    let chasePlayer: PindahanPlayerState | null = null;
    let bestChaseDist = 4.6;
    for (const p of state.players) {
      if (p.stunTimer > 0) continue;
      const dHome = Math.hypot(p.x - pest.homeX, p.z - pest.homeZ);
      const dPest = Math.hypot(p.x - pest.x, p.z - pest.z);
      if (dHome < pest.patrolRadius + 2.5 && dPest < bestChaseDist) {
        if (p.holdingItemId || dPest < 2.4) {
          bestChaseDist = dPest;
          chasePlayer = p;
        }
      }
    }
    if (chasePlayer) {
      targetX = chasePlayer.x;
      targetZ = chasePlayer.z;
    }

    const dx = targetX - pest.x;
    const dz = targetZ - pest.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.08) {
      const spd = chasePlayer ? pest.speed : pest.speed * 0.68;
      pest.vx = (dx / dist) * spd;
      pest.vz = (dz / dist) * spd;
      pest.facingX = dx / dist;
      pest.facingZ = dz / dist;
      pest.x += pest.vx * dt;
      pest.z += pest.vz * dt;
    }
    if (pest.kind === 'hantu' || pest.kind === 'drone') {
      pest.y = 0.72 + Math.sin(state.elapsed * 4.2 + pest.patrolAngle) * 0.22;
    }

    // Check pest collision with players (jumping over avoids kucing!)
    if (pest.hitCooldown <= 0) {
      for (const p of state.players) {
        if (p.stunTimer > 0) continue;
        if (pest.kind === 'kucing' && p.y > 0.65) continue;
        const d = Math.hypot(p.x - pest.x, p.z - pest.z);
        if (d < 0.92) {
          pest.hitCooldown = 1.6;
          p.stunTimer = state.config.stunDurationSec;
          p.expression = 'bonk';
          const nx = (p.x - pest.x) / (d || 1);
          const nz = (p.z - pest.z) / (d || 1);
          p.vx = nx * 8.5;
          p.vz = nz * 8.5;
          p.vy = 3.5;
          p.grounded = false;
          detachPlayerFromItem(state, p);
          const msg =
            pest.kind === 'kucing'
              ? 'MEONG! KESANDUNG!'
              : pest.kind === 'hantu'
                ? 'HANTUUU!! KAGET!'
                : 'KETABRAK DRONE!';
          setSpeech(p, msg, 1.55);
          state.shakeIntensity = Math.max(state.shakeIntensity, 0.45);
          events.push({
            type: 'pest_hit',
            playerId: p.id,
            pestKind: pest.kind,
            x: p.x,
            y: p.y + 0.6,
            z: p.z,
          });
          break;
        }
      }
    }
  }

  // 5. Update Furniture Items (carried + free physics + window smash + truck delivery!)
  for (const item of state.items) {
    if (item.delivered) continue;

    // Prune invalid carriers
    item.carrierIds = item.carrierIds.filter((cid) => {
      const carrier = state.players.find((pl) => pl.id === cid);
      return Boolean(carrier && carrier.holdingItemId === item.id && carrier.stunTimer <= 0);
    });

    if (item.carrierIds.length === 1) {
      const c = state.players.find((pl) => pl.id === item.carrierIds[0])!;
      const offset = 0.68 + Math.min(item.width, item.depth) * 0.35;
      const targetX = c.x + c.facingX * offset;
      const targetZ = c.z + c.facingZ * offset;
      item.x += (targetX - item.x) * Math.min(1, 18 * dt);
      item.z += (targetZ - item.z) * Math.min(1, 18 * dt);
      item.y = c.y + (item.heavy ? 0.35 : 0.78);
      item.vx = c.vx;
      item.vz = c.vz;
      item.vy = 0;
      item.rotY = Math.atan2(c.facingX, c.facingZ);
    } else if (item.carrierIds.length >= 2) {
      const c1 = state.players.find((pl) => pl.id === item.carrierIds[0])!;
      const c2 = state.players.find((pl) => pl.id === item.carrierIds[1])!;
      const midX = (c1.x + c2.x) * 0.5;
      const midZ = (c1.z + c2.z) * 0.5;
      // Gently tether both carriers if they drift too far apart
      const sep = Math.hypot(c2.x - c1.x, c2.z - c1.z);
      const maxSep = Math.max(item.width, item.depth) + 1.35;
      if (sep > maxSep) {
        const pull = (sep - maxSep) * 0.45;
        const nx = (c2.x - c1.x) / sep;
        const nz = (c2.z - c1.z) / sep;
        c1.x += nx * pull;
        c1.z += nz * pull;
        c2.x -= nx * pull;
        c2.z -= nz * pull;
      }
      item.x += (midX - item.x) * Math.min(1, 18 * dt);
      item.z += (midZ - item.z) * Math.min(1, 18 * dt);
      item.y = Math.max(c1.y, c2.y) + 0.58;
      item.vx = (c1.vx + c2.vx) * 0.5;
      item.vz = (c1.vz + c2.vz) * 0.5;
      item.vy = 0;
      item.rotY = Math.atan2(c2.x - c1.x, c2.z - c1.z);
    } else {
      // Free physics item!
      if (item.thrownTimer > 0) item.thrownTimer = Math.max(0, item.thrownTimer - dt);

      // Conveyor & Wind Gate influence on free items
      for (const cv of state.stage.conveyors) {
        if (item.y <= 0.15 && isPointInsideRect(item.x, item.z, cv.x, cv.z, cv.width, cv.depth)) {
          item.vx += cv.pushX * dt * 4.4;
          item.vz += cv.pushZ * dt * 4.4;
        }
      }
      for (const wg of state.windGates) {
        if (wg.active && isPointInsideRect(item.x, item.z, wg.x, wg.z, wg.width, wg.depth)) {
          item.vx += wg.pushX * dt * 4.0;
          item.vz += wg.pushZ * dt * 4.0;
        }
      }

      item.x += item.vx * dt;
      item.z += item.vz * dt;
      item.vy -= state.config.gravity * dt;
      item.y += item.vy * dt;

      if (item.y <= 0) {
        item.y = 0;
        if (item.vy < -2.6) {
          item.vy = -item.vy * state.config.itemBounce;
        } else {
          item.vy = 0;
        }
        const damp = Math.exp(-state.config.itemFriction * dt);
        item.vx *= damp;
        item.vz *= damp;
      } else {
        const airDamp = Math.exp(-0.9 * dt);
        item.vx *= airDamp;
        item.vz *= airDamp;
        item.rotY += dt * 4.5;
      }
    }

    // Wall collisions & BREAKABLE GLASS WINDOWS!
    const itemRadius = Math.min(item.width, item.depth) * 0.45;
    for (const w of state.walls) {
      if (w.broken) continue;
      const res = resolveCircleVsWall(item.x, item.z, itemRadius, w);
      if (res.hit) {
        const speed = Math.hypot(item.vx, item.vz);
        if (w.kind === 'window' && (item.thrownTimer > 0 || speed > 3.2)) {
          // SMASH GLASS WINDOW!
          w.broken = true;
          item.brokeWindowOnThrow = true;
          state.windowsSmashed += 1;
          state.shakeIntensity = Math.max(state.shakeIntensity, 0.72);
          const throwerId = item.lastHolderIds[0] ?? null;
          if (throwerId) {
            const thrower = state.players.find((pl) => pl.id === throwerId);
            if (thrower) {
              thrower.windowThrows += 1;
              thrower.score += 45;
              state.teamScores[thrower.team] += 45;
              setSpeech(thrower, 'PRANG!! TEMBUS KACA!', 1.8);
            }
          }
          state.bannerText = '🪟 PRANG!! JENDELA DITEROBOS (+45 BONUS)!';
          state.bannerTimer = 2.0;
          events.push({
            type: 'window_smash',
            playerId: throwerId,
            wallId: w.id,
            x: w.x,
            y: 1.1,
            z: w.z,
          });
          // Slight slowdown through glass, keeps flying into the street!
          item.vx *= 0.86;
          item.vz *= 0.86;
          continue;
        }

        // Solid wall or closed sliding door bounce/push out
        item.x += res.pushX;
        item.z += res.pushZ;
        if (item.carrierIds.length === 0) {
          const dot = item.vx * res.nx + item.vz * res.nz;
          if (dot < 0) {
            item.vx -= 1.55 * dot * res.nx;
            item.vz -= 1.55 * dot * res.nz;
          }
        }
      }
    }

    // Clamp item inside arena
    item.x = clamp(item.x, -state.stage.arenaHalfW + 0.6, state.stage.arenaHalfW - 0.6);
    item.z = clamp(item.z, -state.stage.arenaHalfD + 0.6, state.stage.arenaHalfD - 0.6);

    // Check Truck Delivery Zone!
    for (const truck of state.trucks) {
      if (isPointInsideRect(item.x, item.z, truck.x, truck.z, truck.width + 0.55, truck.depth + 0.55)) {
        item.delivered = true;
        item.deliveredToTeam = truck.team;
        item.deliveredSlotIndex = state.teamDelivered[truck.team];

        const activeHolders = item.carrierIds.length > 0 ? [...item.carrierIds] : [...item.lastHolderIds];
        const wasCoopDelivery = item.heavy && activeHolders.length >= 2;
        const windowBonus = item.brokeWindowOnThrow;

        // Release anyone holding it
        for (const cid of item.carrierIds) {
          const carrier = state.players.find((pl) => pl.id === cid);
          if (carrier) carrier.holdingItemId = null;
        }
        item.carrierIds = [];

        const totalPts =
          item.points + (wasCoopDelivery ? 50 : 0) + (windowBonus ? 30 : 0);

        state.totalDelivered += 1;
        state.teamDelivered[truck.team] += 1;
        state.teamScores[truck.team] += totalPts;
        if (wasCoopDelivery) state.coopLiftDeliveries += 1;

        const creditHolders =
          activeHolders.length > 0
            ? activeHolders
            : state.players.filter((pl) => pl.team === truck.team).map((pl) => pl.id);
        const perPlayerPts = Math.round(totalPts / Math.max(1, creditHolders.length));
        for (const hid of creditHolders) {
          const pl = state.players.find((u) => u.id === hid);
          if (pl) {
            pl.score += perPlayerPts;
            pl.deliveredCount += 1;
            setSpeech(pl, wasCoopDelivery ? 'KOMPAK!! +50' : 'MASUK TRUK!! ✅', 1.6);
          }
        }

        state.bannerText = `${item.emoji} ${item.label.toUpperCase()} MASUK TRUK! +${totalPts}`;
        state.bannerTimer = 1.9;
        state.shakeIntensity = Math.max(state.shakeIntensity, 0.35);
        events.push({
          type: 'deliver',
          itemId: item.id,
          label: item.label,
          team: truck.team,
          points: totalPts,
          coop: wasCoopDelivery,
          windowBonus,
          carrierIds: creditHolders,
          x: truck.x,
          y: 1.2,
          z: truck.z,
        });
        break;
      }
    }
  }

  // 6. Check Wave Restock or Completion Conditions
  const remainingItems = state.items.filter((it) => !it.delivered).length;
  if (state.mode === 'coop') {
    if (state.totalDelivered >= state.stage.targetDeliveriesCoop || remainingItems === 0) {
      const timeBonus = Math.round(state.timeLeftSec * 5);
      state.teamScores[0] += timeBonus;
      for (const p of state.players) {
        p.score += Math.round(timeBonus / Math.max(1, state.players.length));
        p.expression = 'victory';
        setSpeech(p, 'PINDAHAN BERES!! 🎉', 2.4);
      }
      state.finished = true;
      state.finishReason = 'target_reached';
      state.bannerText = `🎉 SEMUA PERABOT BERES! BONUS WAKTU +${timeBonus}`;
      state.bannerTimer = 3.0;
      events.push({ type: 'wave_clear', bonusPoints: timeBonus });
      return;
    }
  } else if (remainingItems === 0 && state.timeLeftSec > 4) {
    // Rival mode: spawn fresh wave of furniture so the duel stays lively!
    const newWave = spawnItemsForStage(state.stage, state.waveCount);
    state.waveCount += 1;
    state.items.push(...newWave);
    state.bannerText = '📦 PERABOT BARU DATANG! REBUT LAGI!';
    state.bannerTimer = 2.4;
    events.push({ type: 'wave_clear', bonusPoints: 0 });
  }

  if (state.timeLeftSec <= 0) {
    state.finished = true;
    state.finishReason = 'timeout';
    for (const p of state.players) {
      p.expression = 'victory';
    }
  }
}

export function computePindahanResults(state: PindahanRusuhState): GameResult[] {
  const winningTeam: 0 | 1 | -1 =
    state.mode === 'rival'
      ? state.teamScores[0] > state.teamScores[1]
        ? 0
        : state.teamScores[1] > state.teamScores[0]
          ? 1
          : -1
      : 0;

  const sorted = [...state.players].sort((a, b) => {
    if (state.mode === 'rival' && winningTeam !== -1) {
      const aWin = a.team === winningTeam ? 1 : 0;
      const bWin = b.team === winningTeam ? 1 : 0;
      if (bWin !== aWin) return bWin - aWin;
    }
    if (b.score !== a.score) return b.score - a.score;
    if (b.deliveredCount !== a.deliveredCount) return b.deliveredCount - a.deliveredCount;
    return b.coopLifts - a.coopLifts;
  });

  return sorted.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    avatar: p.avatar,
    color: p.color,
    score: p.score,
    rank: idx + 1,
  }));
}

export function buildPindahanSummary(state: PindahanRusuhState): PindahanMatchSummary {
  const target = state.stage.targetDeliveriesCoop;
  let coopStars: 1 | 2 | 3 = 1;
  if (state.totalDelivered >= target && state.timeLeftSec >= 20) coopStars = 3;
  else if (state.totalDelivered >= Math.ceil(target * 0.7)) coopStars = 2;

  const awards: PindahanAwardEntry[] = [];
  const topCarrier = [...state.players].sort((a, b) => b.deliveredCount - a.deliveredCount)[0];
  if (topCarrier && topCarrier.deliveredCount > 0) {
    awards.push({
      emoji: '🚛',
      title: 'Kuli Pindahan MVP',
      playerName: topCarrier.name,
      detail: `${topCarrier.deliveredCount} perabot masuk truk`,
    });
  }
  const topCoop = [...state.players].sort((a, b) => b.coopLifts - a.coopLifts)[0];
  if (topCoop && topCoop.coopLifts > 0) {
    awards.push({
      emoji: '💪',
      title: 'Partner Paling Kompak',
      playerName: topCoop.name,
      detail: `${topCoop.coopLifts}× angkat bareng`,
    });
  }
  const topGlass = [...state.players].sort((a, b) => b.windowThrows - a.windowThrows)[0];
  if (topGlass && topGlass.windowThrows > 0) {
    awards.push({
      emoji: '🪟',
      title: 'Pemecah Kaca Handal',
      playerName: topGlass.name,
      detail: `${topGlass.windowThrows} jendela diterobos`,
    });
  }
  const topSlap = [...state.players].sort((a, b) => b.slapsLanded - a.slapsLanded)[0];
  if (topSlap && topSlap.slapsLanded > 0) {
    awards.push({
      emoji: '👋',
      title: state.mode === 'rival' ? 'Tukang Rebut Licik' : 'Pawang Kucing & Hantu',
      playerName: topSlap.name,
      detail: `${topSlap.slapsLanded}× tamparan jitu`,
    });
  }

  return {
    stageName: state.stage.name,
    stageEmoji: state.stage.emoji,
    mode: state.mode,
    modeLabel: state.mode === 'rival' ? 'Duel 2 Truk Pindahan' : 'Tim Pindahan Kompak',
    totalDelivered: state.totalDelivered,
    targetDelivered: target,
    teamScores: [...state.teamScores] as [number, number],
    teamDelivered: [...state.teamDelivered] as [number, number],
    coopStars,
    windowsSmashed: state.windowsSmashed,
    coopLiftDeliveries: state.coopLiftDeliveries,
    timeLeftSec: Math.ceil(state.timeLeftSec),
    awards: awards.slice(0, 4),
  };
}
