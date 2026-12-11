import type {
  GameResult,
  HostFeedbackPayload,
  PlayerInputData,
  PlayerPublic,
  SfxName,
} from '@ramean/shared';
import { TALI_MODES, TALI_PHYSICS, type TaliModeId, type TaliModeMeta } from './config';
import {
  TALI_STAGES,
  type Enemy3DDef,
  type LaserGate3DDef,
  type Platform3DDef,
  type TaliStageDef,
  type WindZone3DDef,
} from './levels';

export type TaliPhase = 'countdown' | 'playing' | 'stage_clear' | 'finished';
export type TaliMood = 'happy' | 'love' | 'anchor' | 'panic' | 'fly' | 'dizzy';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TaliPlayerBody {
  player: PlayerPublic;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingYaw: number;
  stickX: number;
  stickY: number;
  anchored: boolean;
  onGround: boolean;
  dangling: boolean;
  coyoteSec: number;
  jumpBufferSec: number;
  slingshotSec: number;
  pullCooldown: number;
  hangingSec: number;
  dizzySec: number;
  hitInvulnSec: number;
  hugBoostSec: number;
  squash: number; // >1 stretch vertically (jump), <1 squash (land/anchor)
  walkCycle: number;
  groundBelowY: number | null;
  standingPlatformId: string | null;
  rescuesMade: number;
  vaultsMade: number;
  fallsCount: number;
  coinsCollected: number;
  inGoal: boolean;
  speechText: string | null;
  speechTimer: number;
  mood: TaliMood;
}

export interface CrumbleBlockState {
  id: string;
  state: 'solid' | 'shaking' | 'gone';
  timer: number;
  dropOffset: number;
}

export interface SeesawState {
  id: string;
  angle: number;
  angularVel: number;
}

export interface PlatformRuntime {
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface RopeLinkVisual {
  aId: string;
  bId: string;
  tension01: number;
  snappedWarning: boolean;
  slingshotReady: boolean;
  danglingLink: boolean;
}

export interface SlingshotPreview {
  launcherId: string;
  flyerId: string;
  from: Vec3;
  anchor: Vec3;
  ux: number;
  uz: number;
  horizSpeed: number;
  upSpeed: number;
  tension01: number;
  arcPoints: Vec3[];
}

export interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  color: string;
  size: number;
  age: number;
  life: number;
  shape: 'sphere' | 'heart' | 'shard' | 'spark';
}

export interface FloatingPopup3D {
  id: number;
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  age: number;
  life: number;
}

export interface TaliMatchSummary {
  modeId: TaliModeId;
  modeLabel: string;
  stagesCleared: number;
  totalStages: number;
  teamScore: number;
  stars: 0 | 1 | 2 | 3;
  compatibilityPct: number;
  coupleTitle: string;
  totalRescues: number;
  totalVaults: number;
  totalFalls: number;
  totalCoins: number;
  totalSlingshots: number;
  totalDeflects: number;
  totalWallsBroken: number;
  elapsedSec: number;
  heroRescuerName: string | null;
}

export interface TaliSimCallbacks {
  sendFeedback: (payload: HostFeedbackPayload, targetPlayerId?: string) => void;
  playSfx: (name: SfxName) => void;
  onComplete: (results: GameResult[], summary: TaliMatchSummary) => void;
}

const HANG_LINES = ['PEGANGIN WOY! 😱', 'JANGAN DILEPAS!', 'AYUNIN AKU! 🆘'] as const;
const LAUNCH_LINES = ['MELUNCUUUR! 🚀', 'TERBANG 3D! ✨', 'WEEEEE! 💕'] as const;
const VAULT_LINES = ['LOMPAT GENDONG! ⬆️', 'TINGGI BANGET! ✨', 'GAS NAIK! 🚀'] as const;
const ANCHOR_LINES = ['SINI AKU TAHAN! ⚓', 'AMAN, GAS!', 'PEGANG KUAT!'] as const;
const HUG_LINES = ['Cie nempel 💕', 'Bucin dikit~', 'Sehati nih ✨'] as const;
const DEFLECT_LINES = ['HUSH GALAU! ⚡', 'SAPU BERSIH!', 'MINGGIR! 💥'] as const;
const BONK_LINES = ['ADUH PALANG! 😵', 'KEPENTOK! 💫', 'AWAS WOY!'] as const;

function pickLine(lines: readonly string[], seed: number): string {
  return lines[Math.abs(Math.floor(seed)) % lines.length]!;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function distPointToSegment3D(
  px: number,
  py: number,
  pz: number,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
): { dist: number; t: number; cx: number; cy: number; cz: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const abz = bz - az;
  const lenSq = abx * abx + aby * aby + abz * abz;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - ax, py - ay, pz - az), t: 0, cx: ax, cy: ay, cz: az };
  }
  const t = clamp(((px - ax) * abx + (py - ay) * aby + (pz - az) * abz) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const cz = az + abz * t;
  return { dist: Math.hypot(px - cx, py - cy, pz - cz), t, cx, cy, cz };
}

function distPointToSegment2D(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): { dist: number; t: number } {
  const abx = bx - ax;
  const abz = bz - az;
  const lenSq = abx * abx + abz * abz;
  if (lenSq < 1e-6) return { dist: Math.hypot(px - ax, pz - az), t: 0 };
  const t = clamp(((px - ax) * abx + (pz - az) * abz) / lenSq, 0, 1);
  return { dist: Math.hypot(px - (ax + abx * t), pz - (az + abz * t)), t };
}

export function computeCoupleTitle(
  stagesCleared: number,
  totalStages: number,
  rescues: number,
  falls: number,
): string {
  if (stagesCleared >= totalStages && falls === 0) return '💎 Jodoh Sempurna Anti-Badai';
  if (stagesCleared >= totalStages && rescues >= 2) return '🧲 Pasangan Saling Menyelamatkan';
  if (stagesCleared >= totalStages) return '💞 Sehati Sampai Pelaminan';
  if (rescues >= 2) return '🦸 Drama Tapi Saling Jaga';
  if (stagesCleared >= 3) return '✨ Couple Akrobatik 3D';
  if (falls >= 6) return '😂 Saling Tarik Masuk Jurang';
  return '🌸 Pasangan Butuh Latihan Bareng';
}

export class TaliJodohSimulation {
  phase: TaliPhase = 'countdown';
  mode: TaliModeMeta = TALI_MODES.petualangan;
  stageIndex = 0;
  stage: TaliStageDef = TALI_STAGES[0]!;
  countdownLeft: number = TALI_PHYSICS.countdownSec;
  timeLeftSec: number = TALI_MODES.petualangan.durationSec;
  elapsedSec = 0;
  stageTimeSec = 0;
  stageClearTimer = 0;

  bodies: TaliPlayerBody[] = [];
  ropeLinks: RopeLinkVisual[] = [];
  slingshotPreview: SlingshotPreview | null = null;
  particles: Particle3D[] = [];
  popups: FloatingPopup3D[] = [];

  platformRuntime = new Map<string, PlatformRuntime>();
  crumbleStates = new Map<string, CrumbleBlockState>();
  seesawStates = new Map<string, SeesawState>();
  spinnerAngles = new Map<string, number>();
  pressedSwitchIds = new Set<string>();
  bridgesUnlocked = false;
  bridgeAnimProgress = 0;
  brokenWallIds = new Set<string>();
  defeatedEnemyIds = new Set<string>();
  collectedCoinIds = new Set<string>();
  checkpointReached = false;

  teamScore = 0;
  stagesCleared = 0;
  totalRescues = 0;
  totalVaults = 0;
  totalFalls = 0;
  totalCoins = 0;
  totalSlingshots = 0;
  totalDeflects = 0;
  totalWallsBroken = 0;
  screenShake = 0;
  bannerText: string | null = null;
  bannerSubtext: string | null = null;

  private callbacks: TaliSimCallbacks;
  private hudSyncTimer = 0;
  private lastCountdownInt: number = TALI_PHYSICS.countdownSec;
  private hugSpeechCooldown = 0;
  private popupSeq = 1;
  private finishedEmitted = false;
  private finalResults: GameResult[] = [];

  constructor(callbacks: TaliSimCallbacks) {
    this.callbacks = callbacks;
  }

  start(players: PlayerPublic[], modeId: TaliModeId = 'petualangan'): void {
    this.mode = TALI_MODES[modeId] ?? TALI_MODES.petualangan;
    this.phase = 'countdown';
    this.stageIndex = 0;
    this.stage = TALI_STAGES[0]!;
    this.countdownLeft = TALI_PHYSICS.countdownSec;
    this.lastCountdownInt = TALI_PHYSICS.countdownSec;
    this.timeLeftSec = this.mode.durationSec;
    this.elapsedSec = 0;
    this.stageTimeSec = 0;
    this.stageClearTimer = 0;
    this.teamScore = 0;
    this.stagesCleared = 0;
    this.totalRescues = 0;
    this.totalVaults = 0;
    this.totalFalls = 0;
    this.totalCoins = 0;
    this.totalSlingshots = 0;
    this.totalDeflects = 0;
    this.totalWallsBroken = 0;
    this.screenShake = 0;
    this.particles = [];
    this.popups = [];
    this.slingshotPreview = null;
    this.finishedEmitted = false;
    this.finalResults = [];

    const activePlayers = players.slice(0, 4);
    this.bodies = activePlayers.map((player) => ({
      player,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingYaw: 0.35,
      stickX: 0,
      stickY: 0,
      anchored: false,
      onGround: true,
      dangling: false,
      coyoteSec: 0,
      jumpBufferSec: 0,
      slingshotSec: 0,
      pullCooldown: 0,
      hangingSec: 0,
      dizzySec: 0,
      hitInvulnSec: 0,
      hugBoostSec: 0,
      squash: 1,
      walkCycle: 0,
      groundBelowY: 0,
      standingPlatformId: null,
      rescuesMade: 0,
      vaultsMade: 0,
      fallsCount: 0,
      coinsCollected: 0,
      inGoal: false,
      speechText: null,
      speechTimer: 0,
      mood: 'happy',
    }));

    this.loadStage(0);
    this.syncHudToPhones();
  }

  /** Helper for tests and stage preview captures */
  jumpToStage(index: number): void {
    const safeIdx = clamp(index, 0, TALI_STAGES.length - 1);
    this.phase = 'playing';
    this.countdownLeft = 0;
    this.loadStage(safeIdx);
  }

  loadStage(index: number): void {
    this.stageIndex = index;
    this.stage = TALI_STAGES[index] ?? TALI_STAGES[0]!;
    this.stageTimeSec = 0;
    this.platformRuntime.clear();
    this.crumbleStates.clear();
    this.seesawStates.clear();
    this.spinnerAngles.clear();
    this.pressedSwitchIds.clear();
    this.bridgesUnlocked = this.stage.switches.length === 0;
    this.bridgeAnimProgress = this.bridgesUnlocked ? 1 : 0;
    this.brokenWallIds.clear();
    this.defeatedEnemyIds.clear();
    this.collectedCoinIds.clear();
    this.checkpointReached = false;
    this.slingshotPreview = null;
    this.bannerText = `Stage ${index + 1}/${TALI_STAGES.length}: ${this.stage.name}`;
    this.bannerSubtext = this.stage.subtitle;

    for (const p of this.stage.platforms) {
      this.platformRuntime.set(p.id, { x: p.x, y: p.y, z: p.z, dx: 0, dy: 0, dz: 0 });
    }
    for (const c of this.stage.crumbles) {
      this.crumbleStates.set(c.id, { id: c.id, state: 'solid', timer: 0, dropOffset: 0 });
    }
    for (const s of this.stage.seesaws) {
      this.seesawStates.set(s.id, { id: s.id, angle: 0, angularVel: 0 });
    }
    for (const sp of this.stage.spinners) {
      this.spinnerAngles.set(sp.id, sp.startAngle);
    }

    this.placeBodiesAtSpawn(false);
    this.rebuildRopeVisuals();
  }

  private placeBodiesAtSpawn(useCheckpoint: boolean): void {
    const cp = this.stage.checkpoint;
    this.bodies.forEach((b, idx) => {
      if (useCheckpoint && this.checkpointReached) {
        const zOff = idx % 2 === 0 ? -1.0 : 1.0;
        const xOff = idx >= 2 ? -0.9 : 0;
        b.x = cp.x + xOff;
        b.y = cp.y + 0.08;
        b.z = cp.z + zOff;
      } else {
        const sp = this.stage.spawnPoints[idx % this.stage.spawnPoints.length]!;
        b.x = sp.x;
        b.y = sp.y;
        b.z = sp.z;
      }
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.anchored = false;
      b.onGround = true;
      b.dangling = false;
      b.coyoteSec = TALI_PHYSICS.coyoteSec;
      b.jumpBufferSec = 0;
      b.slingshotSec = 0;
      b.hangingSec = 0;
      b.dizzySec = 0;
      b.hitInvulnSec = 0.6;
      b.squash = 1;
      b.groundBelowY = b.y;
      b.standingPlatformId = null;
      b.inGoal = false;
      b.mood = 'happy';
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    const body = this.bodies.find((b) => b.player.id === playerId);
    if (!body) return;

    if (data.type === 'joystick') {
      body.stickX = clamp(data.x, -1, 1);
      body.stickY = clamp(data.y, -1, 1);
      return;
    }

    if (data.type === 'button') {
      if (data.buttonId === 'b') {
        const wasAnchored = body.anchored;
        body.anchored = Boolean(data.pressed);
        if (body.anchored && !wasAnchored && this.phase === 'playing' && body.onGround) {
          body.squash = 0.76;
          this.callbacks.playSfx('pop');
          this.setSpeech(body, pickLine(ANCHOR_LINES, this.elapsedSec * 10 + body.x), 1.3);
        }
        return;
      }

      if (data.buttonId === 'a' && data.pressed) {
        if (this.phase === 'playing') {
          this.triggerActionA(body);
        }
      }
    }
  }

  private setSpeech(body: TaliPlayerBody, text: string, duration = 1.6): void {
    body.speechText = text;
    body.speechTimer = duration;
  }

  private addPopup(x: number, y: number, z: number, text: string, color: string): void {
    this.popups.push({
      id: this.popupSeq++,
      x,
      y,
      z,
      text,
      color,
      age: 0,
      life: 1.35,
    });
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    color: string,
    count = 10,
    shape: Particle3D['shape'] = 'sphere',
    speedScale = 4.2,
  ): void {
    for (let i = 0; i < count; i += 1) {
      const a = (Math.PI * 2 * i) / count + (i % 3) * 0.2;
      const elev = 0.25 + ((i * 37) % 10) * 0.08;
      const spd = speedScale * (0.55 + ((i * 53) % 10) * 0.08);
      this.particles.push({
        x,
        y,
        z,
        vx: Math.cos(a) * spd,
        vy: elev * spd + 2.0,
        vz: Math.sin(a) * spd,
        color,
        size: shape === 'shard' ? 0.24 : 0.17 + (i % 3) * 0.05,
        age: 0,
        life: 0.55 + (i % 4) * 0.14,
        shape,
      });
    }
  }

  private triggerActionA(actor: TaliPlayerBody): void {
    if (actor.dizzySec > 0) return;

    // 1. Fire 3D Ketepel Cinta (Slingshot) if charged and actor is either launcher or flyer!
    if (
      this.slingshotPreview &&
      (this.slingshotPreview.launcherId === actor.player.id ||
        this.slingshotPreview.flyerId === actor.player.id)
    ) {
      const flyer = this.bodies.find((b) => b.player.id === this.slingshotPreview?.flyerId);
      if (flyer) {
        const p = this.slingshotPreview;
        flyer.vx = p.ux * p.horizSpeed;
        flyer.vz = p.uz * p.horizSpeed;
        flyer.vy = p.upSpeed;
        flyer.onGround = false;
        flyer.dangling = false;
        flyer.anchored = false;
        flyer.coyoteSec = 0;
        flyer.slingshotSec = TALI_PHYSICS.slingshotLaunchSec;
        flyer.squash = 1.42;
        flyer.facingYaw = Math.atan2(p.ux, p.uz);
        this.totalSlingshots += 1;
        this.teamScore += 90;
        this.screenShake = Math.max(this.screenShake, 0.22);
        this.slingshotPreview = null;
        this.callbacks.playSfx('go');
        this.setSpeech(flyer, pickLine(LAUNCH_LINES, this.elapsedSec * 7), 1.7);
        this.addPopup(flyer.x, flyer.y + 1.8, flyer.z, '🚀 KETEPEL 3D! +90', '#FF4D8D');
        this.spawnBurst(flyer.x, flyer.y + 0.5, flyer.z, '#FFD93D', 14, 'heart', 5.2);
        return;
      }
    }

    // 2. Hoist / Rescue a dangling partner if actor is on solid ground!
    if (actor.onGround && actor.pullCooldown <= 0) {
      const danglingPartner = this.bodies.find(
        (b) => b.player.id !== actor.player.id && b.dangling,
      );
      if (danglingPartner) {
        const dx = actor.x - danglingPartner.x;
        const dz = actor.z - danglingPartner.z;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        danglingPartner.vx = (dx / horiz) * TALI_PHYSICS.hoistPullSpeed;
        danglingPartner.vz = (dz / horiz) * TALI_PHYSICS.hoistPullSpeed;
        danglingPartner.vy = TALI_PHYSICS.hoistUpSpeed;
        danglingPartner.dangling = false;
        danglingPartner.hangingSec = 0;
        danglingPartner.slingshotSec = 0.45;
        danglingPartner.squash = 1.35;
        actor.pullCooldown = TALI_PHYSICS.pullCooldownSec;
        actor.rescuesMade += 1;
        this.totalRescues += 1;
        this.teamScore += 150;
        this.callbacks.playSfx('correct');
        this.setSpeech(actor, 'NAIK AYANG! 🧲', 1.5);
        this.setSpeech(danglingPartner, 'MAKASIH!! 💕', 1.6);
        this.addPopup(
          danglingPartner.x,
          danglingPartner.y + 1.8,
          danglingPartner.z,
          '💞 SELAMAT! +150',
          '#FF6B9D',
        );
        this.spawnBurst(danglingPartner.x, danglingPartner.y + 0.8, danglingPartner.z, '#FF80AB', 14, 'heart');
        return;
      }
    }

    // 3. If actor is HOLDING ANCHOR (B), tap A hoists/tugs partner toward actor (great for pulling partner up cliffs!)
    if (actor.anchored && actor.onGround && actor.pullCooldown <= 0) {
      let bestTarget: TaliPlayerBody | null = null;
      let bestDist = 0;
      for (const other of this.bodies) {
        if (other.player.id === actor.player.id) continue;
        const d = Math.hypot(other.x - actor.x, other.y - actor.y, other.z - actor.z);
        if (d > 1.3 && d > bestDist) {
          bestDist = d;
          bestTarget = other;
        }
      }
      if (bestTarget) {
        const dx = actor.x - bestTarget.x;
        const dy = actor.y - bestTarget.y;
        const dz = actor.z - bestTarget.z;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        const needsLift = dy > 0.45 || !bestTarget.onGround;
        bestTarget.vx = (dx / horiz) * TALI_PHYSICS.tugImpulse;
        bestTarget.vz = (dz / horiz) * TALI_PHYSICS.tugImpulse;
        bestTarget.vy = needsLift
          ? clamp(Math.sqrt(2 * Math.abs(TALI_PHYSICS.gravity) * (Math.max(1.2, dy) + 1.5)), 9.5, 14.5)
          : 7.4;
        bestTarget.onGround = false;
        bestTarget.dangling = false;
        bestTarget.anchored = false;
        bestTarget.slingshotSec = 0.45;
        bestTarget.squash = 1.32;
        actor.pullCooldown = TALI_PHYSICS.pullCooldownSec;
        this.callbacks.playSfx('pop');
        this.setSpeech(actor, 'SINI AKU TARIK! 🧲', 1.3);
        this.addPopup(bestTarget.x, bestTarget.y + 1.6, bestTarget.z, '🧲 TARIK NAIK!', '#4ECDC4');
        this.spawnBurst(bestTarget.x, bestTarget.y + 0.5, bestTarget.z, '#FFD93D', 8, 'spark');
        return;
      }
    }

    // 4. If actor is currently DANGLING on the rope, tap A performs a Pendulum Swing-Jump!
    if (actor.dangling) {
      actor.vy = TALI_PHYSICS.swingJumpSpeed;
      actor.vx += actor.stickX * 4.2;
      actor.vz += actor.stickY * 3.2;
      actor.dangling = false;
      actor.hangingSec = 0;
      actor.slingshotSec = 0.32;
      actor.squash = 1.35;
      this.callbacks.playSfx('pop');
      this.setSpeech(actor, 'AYUN LOMPAT! 🌀', 1.3);
      this.spawnBurst(actor.x, actor.y + 0.4, actor.z, '#7CE0FF', 8, 'spark');
      return;
    }

    // 5. Normal 3D Jump OR Super Anchor Vault Jump (Lompat Gendong!)
    if (actor.onGround || actor.coyoteSec > 0) {
      this.performJump(actor);
    } else {
      // Buffer jump slightly before landing
      actor.jumpBufferSec = TALI_PHYSICS.jumpBufferSec;
    }
  }

  private performJump(actor: TaliPlayerBody): void {
    // Check if an anchored partner is nearby for Super Vault Jump (Lompat Gendong!)
    const anchoredBuddy = this.bodies.find(
      (other) =>
        other.player.id !== actor.player.id &&
        other.anchored &&
        other.onGround &&
        Math.hypot(other.x - actor.x, other.y - actor.y, other.z - actor.z) <=
          TALI_PHYSICS.vaultProximity,
    );

    if (anchoredBuddy) {
      actor.vy = TALI_PHYSICS.vaultJumpSpeed;
      actor.onGround = false;
      actor.coyoteSec = 0;
      actor.jumpBufferSec = 0;
      actor.squash = 1.44;
      actor.vaultsMade += 1;
      this.totalVaults += 1;
      this.teamScore += 60;
      this.callbacks.playSfx('go');
      this.setSpeech(actor, pickLine(VAULT_LINES, this.elapsedSec * 9), 1.5);
      this.addPopup(actor.x, actor.y + 1.8, actor.z, '⬆️ LOMPAT GENDONG! +60', '#FFD93D');
      this.spawnBurst(actor.x, actor.y + 0.2, actor.z, '#FFD93D', 12, 'heart', 4.6);
      return;
    }

    actor.vy = TALI_PHYSICS.jumpSpeed;
    actor.onGround = false;
    actor.coyoteSec = 0;
    actor.jumpBufferSec = 0;
    actor.squash = 1.28;
    this.callbacks.playSfx('pop');
    this.spawnBurst(actor.x, actor.y + 0.1, actor.z, '#FFFFFF', 5, 'sphere', 2.4);
  }

  getPlatformRuntime(id: string): PlatformRuntime {
    const rt = this.platformRuntime.get(id);
    if (rt) return rt;
    const def = this.stage.platforms.find((p) => p.id === id);
    return def
      ? { x: def.x, y: def.y, z: def.z, dx: 0, dy: 0, dz: 0 }
      : { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0 };
  }

  getSeesawAngle(id: string): number {
    return this.seesawStates.get(id)?.angle ?? 0;
  }

  getSpinnerAngle(id: string): number {
    return this.spinnerAngles.get(id) ?? 0;
  }

  getEnemyPos(enemy: Enemy3DDef): Vec3 {
    const t = 0.5 + 0.5 * Math.sin(this.stageTimeSec * enemy.speed + enemy.phase);
    return {
      x: enemy.ax + (enemy.bx - enemy.ax) * t,
      y: enemy.ay + (enemy.by - enemy.ay) * t + Math.sin(this.stageTimeSec * 4.5 + enemy.phase) * 0.16,
      z: enemy.az + (enemy.bz - enemy.az) * t,
    };
  }

  isLaserActive(laser: LaserGate3DDef): boolean {
    const period = laser.onSec + laser.offSec;
    const t = ((this.stageTimeSec + laser.phaseOffset) % period + period) % period;
    return t < laser.onSec;
  }

  isLaserWarning(laser: LaserGate3DDef): boolean {
    const period = laser.onSec + laser.offSec;
    const t = ((this.stageTimeSec + laser.phaseOffset) % period + period) % period;
    return t >= period - 0.55 && t < period;
  }

  isWindGusting(wind: WindZone3DDef): { active: boolean; warning: boolean; strength: number } {
    if (wind.gustPeriodSec <= 0) {
      return { active: true, warning: false, strength: 1 };
    }
    const t = this.stageTimeSec % wind.gustPeriodSec;
    if (t < wind.gustActiveSec) {
      const ramp = Math.min(1, t / 0.28, (wind.gustActiveSec - t) / 0.25);
      return { active: true, warning: false, strength: clamp(ramp, 0.2, 1) };
    }
    const timeToNext = wind.gustPeriodSec - t;
    return { active: false, warning: timeToNext <= 0.75, strength: 0 };
  }

  private isPlatformActive(p: Platform3DDef): boolean {
    if (!p.requiresSwitches) return true;
    return this.bridgesUnlocked && this.bridgeAnimProgress > 0.35;
  }

  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.05);
    if (dt <= 0 || this.phase === 'finished') return;

    this.screenShake = Math.max(0, this.screenShake - dt * 1.8);
    this.hugSpeechCooldown = Math.max(0, this.hugSpeechCooldown - dt);
    this.updateParticlesAndPopups(dt);

    if (this.phase === 'countdown') {
      this.countdownLeft = Math.max(0, this.countdownLeft - dt);
      const ceilSec = Math.ceil(this.countdownLeft);
      if (ceilSec !== this.lastCountdownInt && ceilSec > 0) {
        this.lastCountdownInt = ceilSec;
        this.callbacks.playSfx('tick');
        this.syncHudToPhones();
      }
      if (this.countdownLeft <= 0) {
        this.phase = 'playing';
        this.bannerText = null;
        this.bannerSubtext = null;
        this.callbacks.playSfx('go');
        this.syncHudToPhones();
      }
      return;
    }

    if (this.phase === 'stage_clear') {
      this.stageClearTimer -= dt;
      if (this.stageClearTimer <= 0) {
        if (this.stageIndex + 1 < TALI_STAGES.length) {
          this.phase = 'playing';
          this.loadStage(this.stageIndex + 1);
          this.bannerText = null;
          this.bannerSubtext = null;
          this.callbacks.playSfx('go');
          this.syncHudToPhones();
        } else {
          this.finishMatch();
        }
      }
      return;
    }

    // Playing phase
    this.elapsedSec += dt;
    this.stageTimeSec += dt;
    this.timeLeftSec = Math.max(0, this.timeLeftSec - dt);
    if (this.timeLeftSec <= 0) {
      this.finishMatch();
      return;
    }

    // 1. Update moving platforms, bridges, spinners, crumbles
    this.updateMovingPlatforms();
    if (this.bridgesUnlocked && this.bridgeAnimProgress < 1) {
      this.bridgeAnimProgress = Math.min(1, this.bridgeAnimProgress + dt * 2.2);
    }
    for (const sp of this.stage.spinners) {
      const cur = this.spinnerAngles.get(sp.id) ?? sp.startAngle;
      this.spinnerAngles.set(sp.id, cur + sp.speedRad * this.mode.spinnerSpeedMultiplier * dt);
    }
    this.updateCrumbles(dt);

    // 2. Carry players standing on moving platforms
    for (const b of this.bodies) {
      if (b.onGround && b.standingPlatformId) {
        const rt = this.platformRuntime.get(b.standingPlatformId);
        if (rt) {
          b.x += rt.dx;
          b.y += rt.dy;
          b.z += rt.dz;
        }
      }
    }

    // 3. Player controls, gravity, winds, and timers
    for (const b of this.bodies) {
      b.pullCooldown = Math.max(0, b.pullCooldown - dt);
      b.dizzySec = Math.max(0, b.dizzySec - dt);
      b.hitInvulnSec = Math.max(0, b.hitInvulnSec - dt);
      b.hugBoostSec = Math.max(0, b.hugBoostSec - dt);
      b.slingshotSec = Math.max(0, b.slingshotSec - dt);
      b.jumpBufferSec = Math.max(0, b.jumpBufferSec - dt);
      if (b.speechTimer > 0) {
        b.speechTimer = Math.max(0, b.speechTimer - dt);
        if (b.speechTimer <= 0) b.speechText = null;
      }

      // Smooth squash-and-stretch recovery
      const targetSquash = b.anchored && b.onGround ? 0.84 : 1.0;
      b.squash += (targetSquash - b.squash) * Math.min(1, dt * 12);

      // Horizontal movement input
      const canSteer = b.dizzySec <= 0;
      if (canSteer) {
        const inputMag = Math.hypot(b.stickX, b.stickY);
        if (inputMag > 0.08) {
          b.facingYaw = Math.atan2(b.stickX, b.stickY);
        }

        if (b.anchored && b.onGround) {
          // Anchored strongly brakes horizontal velocity
          const damp = Math.exp(-TALI_PHYSICS.anchorDrag * dt);
          b.vx *= damp;
          b.vz *= damp;
        } else if (b.slingshotSec <= 0) {
          const accel = b.onGround
            ? TALI_PHYSICS.moveAccel
            : b.dangling
              ? TALI_PHYSICS.airAccel * 1.15
              : TALI_PHYSICS.airAccel;
          b.vx += b.stickX * accel * dt;
          b.vz += b.stickY * accel * dt;

          const drag = b.onGround ? TALI_PHYSICS.groundDrag : TALI_PHYSICS.airDrag;
          const damp = Math.exp(-drag * dt);
          b.vx *= damp;
          b.vz *= damp;

          const speed = Math.hypot(b.vx, b.vz);
          const maxSpd = TALI_PHYSICS.maxSpeed;
          if (speed > maxSpd && b.onGround) {
            b.vx = (b.vx / speed) * maxSpd;
            b.vz = (b.vz / speed) * maxSpd;
          }
        }
      } else {
        const damp = Math.exp(-3.5 * dt);
        b.vx *= damp;
        b.vz *= damp;
      }

      // Wind zones
      this.applyWindsToBody(b, dt);

      // Gravity!
      b.vy += TALI_PHYSICS.gravity * dt;
      b.vy = Math.max(b.vy, -24);
    }

    // 4. 3D Elastic Rope Constraints & Pendulum Dangling!
    this.applyRopePhysics3D(dt);

    // 5. Integrate position & resolve 3D Platform / Seesaw / Cracked Wall collisions
    const seesawTorques = new Map<string, number>();
    for (const s of this.stage.seesaws) {
      seesawTorques.set(s.id, 0);
    }

    for (const b of this.bodies) {
      const prevX = b.x;
      const prevY = b.y;
      const prevZ = b.z;
      const wasOnGround = b.onGround;

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;

      b.onGround = false;
      b.standingPlatformId = null;

      // Cracked Crystal Walls collision (or SMASH during Ketepel Cinta!)
      this.resolveCrackedWalls(b, prevX);

      // Static & Moving Platforms collision
      this.resolvePlatforms(b, prevX, prevY, prevZ);

      // Crumbling Blocks collision
      this.resolveCrumbles(b, prevY);

      // Seesaws collision & torque accumulation
      this.resolveSeesaws(b, prevY, seesawTorques, dt);

      // Landing feedback & coyote time / jump buffer
      if (b.onGround) {
        b.coyoteSec = TALI_PHYSICS.coyoteSec;
        b.dangling = false;
        b.hangingSec = 0;
        if (!wasOnGround && b.vy <= -5) {
          b.squash = 0.74;
          this.spawnBurst(b.x, b.y + 0.08, b.z, '#FFFFFF', 5, 'sphere', 2.0);
        }
        if (b.jumpBufferSec > 0 && !b.anchored) {
          this.performJump(b);
        }
        const horizSpeed = Math.hypot(b.vx, b.vz);
        if (horizSpeed > 0.4) {
          b.walkCycle += dt * horizSpeed * 2.1;
        }
      } else {
        b.coyoteSec = Math.max(0, b.coyoteSec - dt);
        b.anchored = false;
      }

      // Compute ground-below shadow projection for accurate 3D platforming!
      b.groundBelowY = this.findGroundBelow(b.x, b.y, b.z);
    }

    // 6. Update Seesaw angular physics
    for (const s of this.stage.seesaws) {
      const st = this.seesawStates.get(s.id);
      if (!st) continue;
      const torque = seesawTorques.get(s.id) ?? 0;
      const angularAccel = torque * 0.72 - st.angle * 3.8 - st.angularVel * 3.2;
      st.angularVel += angularAccel * dt;
      st.angle += st.angularVel * dt;
      if (st.angle > s.maxAngle) {
        st.angle = s.maxAngle;
        st.angularVel = Math.min(0, st.angularVel);
      } else if (st.angle < -s.maxAngle) {
        st.angle = -s.maxAngle;
        st.angularVel = Math.max(0, st.angularVel);
      }
    }

    // 7. Update dangling status, abyss fall check, & Slingshot 3D preview
    this.updateDanglingAndFalls(dt);
    this.updateSlingshotPreview();
    this.rebuildRopeVisuals();

    // 8. Check Spinners, Lasers, Enemies (including Rope Sweep!), Coins (including Rope Sweep!), Switches, Checkpoint, Hug & Goal
    this.updateSpinners();
    this.updateLasers();
    this.updateEnemiesAndRopeSweep();
    this.updateCoinsAndRopeSweep();
    this.updateSwitches();
    this.updateCheckpoint();
    this.updateHugBonus();
    this.updateMoods();
    this.checkGoal();

    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.14) {
      this.hudSyncTimer = 0;
      this.syncHudToPhones();
    }
  }

  private updateMovingPlatforms(): void {
    for (const p of this.stage.platforms) {
      const prev = this.platformRuntime.get(p.id) ?? {
        x: p.x,
        y: p.y,
        z: p.z,
        dx: 0,
        dy: 0,
        dz: 0,
      };
      const phase = this.stageTimeSec * (p.moveSpeed ?? 0) + (p.movePhase ?? 0);
      const s = Math.sin(phase);
      const nx = p.x + (p.moveX ? s * p.moveX : 0);
      let ny = p.y + (p.moveY ? s * p.moveY : 0);
      const nz = p.z + (p.moveZ ? s * p.moveZ : 0);

      // Gate bridge slides up smoothly when unlocked
      if (p.requiresSwitches) {
        ny = p.y - (1 - this.bridgeAnimProgress) * 3.2;
      }

      this.platformRuntime.set(p.id, {
        x: nx,
        y: ny,
        z: nz,
        dx: nx - prev.x,
        dy: ny - prev.y,
        dz: nz - prev.z,
      });
    }
  }

  private updateCrumbles(dt: number): void {
    for (const c of this.stage.crumbles) {
      const st = this.crumbleStates.get(c.id);
      if (!st) continue;
      if (st.state === 'shaking') {
        st.timer += dt;
        if (st.timer >= this.mode.crumbleSeconds) {
          st.state = 'gone';
          st.timer = 0;
          this.callbacks.playSfx('buzz');
          this.spawnBurst(c.x, c.y - 0.3, c.z, '#B8A9C9', 8, 'shard', 3.5);
        }
      } else if (st.state === 'gone') {
        st.timer += dt;
        st.dropOffset = Math.min(10, st.dropOffset + dt * 16);
        if (st.timer >= 3.2) {
          st.state = 'solid';
          st.timer = 0;
          st.dropOffset = 0;
        }
      }
    }
  }

  private applyWindsToBody(b: TaliPlayerBody, dt: number): void {
    for (const w of this.stage.winds) {
      const gust = this.isWindGusting(w);
      if (!gust.active) continue;
      const inX = Math.abs(b.x - w.x) <= w.w * 0.5 + 0.3;
      const inZ = Math.abs(b.z - w.z) <= w.d * 0.5 + 0.3;
      const inY = b.y >= w.y - 0.5 && b.y <= w.y + w.h;
      if (inX && inZ && inY) {
        const resist = b.anchored ? 0.1 : b.hugBoostSec > 0 ? 0.38 : 1.0;
        const mult = this.mode.windMultiplier * gust.strength * resist;
        b.vx += w.fx * mult * dt;
        b.vz += w.fz * mult * dt;
      }
    }
  }

  private applyRopePhysics3D(dt: number): void {
    const restLen = this.mode.ropeRestLength;

    for (let i = 0; i < this.bodies.length - 1; i += 1) {
      const a = this.bodies[i]!;
      const b = this.bodies[i + 1]!;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist < 1e-4) continue;

      const nx = dx / dist;
      const ny = dy / dist;
      const nz = dz / dist;

      const eitherLaunching = a.slingshotSec > 0 || b.slingshotSec > 0;
      const maxLen =
        restLen *
        (eitherLaunching ? TALI_PHYSICS.airborneMaxStretchRatio : TALI_PHYSICS.ropeMaxStretchRatio);

      if (dist > restLen) {
        const stretch = dist - restLen;
        const massA = a.anchored && a.onGround ? TALI_PHYSICS.anchorMassMultiplier : 1;
        const massB = b.anchored && b.onGround ? TALI_PHYSICS.anchorMassMultiplier : 1;
        const invA = 1 / massA;
        const invB = 1 / massB;
        const invSum = invA + invB;

        const relV = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
        const springMult = eitherLaunching ? 0.16 : 1.0;
        const force =
          (stretch * TALI_PHYSICS.springStiffness + Math.max(0, relV) * TALI_PHYSICS.springDamping) *
          springMult;

        const accelA = (force * invA) / invSum;
        const accelB = (force * invB) / invSum;

        a.vx += nx * accelA * dt;
        a.vy += ny * accelA * dt * (a.onGround ? 0.15 : 1.0);
        a.vz += nz * accelA * dt;

        b.vx -= nx * accelB * dt;
        b.vy -= ny * accelB * dt * (b.onGround ? 0.15 : 1.0);
        b.vz -= nz * accelB * dt;

        // Hard pendulum tether clamp at maxLen so dangling character swings cleanly!
        if (dist > maxLen) {
          const excess = dist - maxLen;
          const shareA = invA / invSum;
          const shareB = invB / invSum;
          a.x += nx * excess * shareA;
          if (!a.onGround) a.y += ny * excess * shareA;
          a.z += nz * excess * shareA;

          b.x -= nx * excess * shareB;
          if (!b.onGround) b.y -= ny * excess * shareB;
          b.z -= nz * excess * shareB;

          // Remove separating radial velocity for true pendulum arc
          const sepVel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny + (b.vz - a.vz) * nz;
          if (sepVel > 0) {
            a.vx += nx * sepVel * shareA;
            if (!a.onGround) a.vy += ny * sepVel * shareA;
            a.vz += nz * sepVel * shareA;

            b.vx -= nx * sepVel * shareB;
            if (!b.onGround) b.vy -= ny * sepVel * shareB;
            b.vz -= nz * sepVel * shareB;
          }
        }
      }
    }
  }

  private resolveCrackedWalls(b: TaliPlayerBody, prevX: number): void {
    const r = TALI_PHYSICS.playerRadius;
    for (const wall of this.stage.crackedWalls) {
      if (this.brokenWallIds.has(wall.id)) continue;
      const inY = b.y < wall.y + wall.h && b.y + TALI_PHYSICS.playerHeight > wall.y;
      const inZ = Math.abs(b.z - wall.z) <= wall.d * 0.5 + r * 0.7;
      const inX = Math.abs(b.x - wall.x) <= wall.w * 0.5 + r;
      if (!inX || !inY || !inZ) continue;

      // Smash through if launching via Ketepel Cinta!
      if (b.slingshotSec > 0) {
        this.brokenWallIds.add(wall.id);
        this.totalWallsBroken += 1;
        this.teamScore += 200;
        this.screenShake = Math.max(this.screenShake, 0.36);
        this.callbacks.playSfx('buzz');
        this.setSpeech(b, 'DOBRAK KRISTAL! 💥', 1.8);
        this.addPopup(wall.x, wall.y + 2.2, wall.z, '💥 DOBRAK! +200', '#FF6B4A');
        this.spawnBurst(wall.x, wall.y + 1.3, wall.z, '#FF9EBB', 18, 'shard', 6.5);
        continue;
      }

      // Solid pushback
      if (prevX <= wall.x) {
        b.x = wall.x - wall.w * 0.5 - r - 0.01;
        b.vx = Math.min(0, b.vx);
      } else {
        b.x = wall.x + wall.w * 0.5 + r + 0.01;
        b.vx = Math.max(0, b.vx);
      }
    }
  }

  private resolveBoxCollision(
    b: TaliPlayerBody,
    prevX: number,
    prevY: number,
    prevZ: number,
    bx: number,
    byTop: number,
    bz: number,
    w: number,
    h: number,
    d: number,
    platformId: string | null,
  ): boolean {
    const r = TALI_PHYSICS.playerRadius;
    const halfW = w * 0.5;
    const halfD = d * 0.5;
    const edgePad = r * 0.62;

    const withinX = b.x >= bx - halfW - edgePad && b.x <= bx + halfW + edgePad;
    const withinZ = b.z >= bz - halfD - edgePad && b.z <= bz + halfD + edgePad;

    // 1. Top surface landing
    if (withinX && withinZ && prevY >= byTop - 0.42 && b.y <= byTop + 0.08 && b.vy <= 1.2) {
      b.y = byTop;
      b.vy = 0;
      b.onGround = true;
      b.standingPlatformId = platformId;
      return true;
    }

    // 2. Side wall collision (prevents clipping through tall cliff faces!)
    const solidX = b.x >= bx - halfW - r && b.x <= bx + halfW + r;
    const solidZ = b.z >= bz - halfD - r && b.z <= bz + halfD + r;
    const solidY = b.y < byTop - 0.22 && b.y + TALI_PHYSICS.playerHeight > byTop - h + 0.1;

    if (solidX && solidZ && solidY) {
      const penLeft = Math.abs(b.x - (bx - halfW - r));
      const penRight = Math.abs(b.x - (bx + halfW + r));
      const penBack = Math.abs(b.z - (bz - halfD - r));
      const penFront = Math.abs(b.z - (bz + halfD + r));
      const minPen = Math.min(penLeft, penRight, penBack, penFront);

      if (minPen === penLeft && prevX <= bx - halfW) {
        b.x = bx - halfW - r - 0.005;
        b.vx = Math.min(0, b.vx);
      } else if (minPen === penRight && prevX >= bx + halfW) {
        b.x = bx + halfW + r + 0.005;
        b.vx = Math.max(0, b.vx);
      } else if (minPen === penBack && prevZ <= bz - halfD) {
        b.z = bz - halfD - r - 0.005;
        b.vz = Math.min(0, b.vz);
      } else if (minPen === penFront && prevZ >= bz + halfD) {
        b.z = bz + halfD + r + 0.005;
        b.vz = Math.max(0, b.vz);
      }
    }

    return false;
  }

  private resolvePlatforms(b: TaliPlayerBody, prevX: number, prevY: number, prevZ: number): void {
    for (const p of this.stage.platforms) {
      if (!this.isPlatformActive(p)) continue;
      const rt = this.getPlatformRuntime(p.id);
      this.resolveBoxCollision(b, prevX, prevY, prevZ, rt.x, rt.y, rt.z, p.w, p.h, p.d, p.id);
    }
  }

  private resolveCrumbles(b: TaliPlayerBody, prevY: number): void {
    for (const c of this.stage.crumbles) {
      const st = this.crumbleStates.get(c.id);
      if (!st || st.state === 'gone') continue;
      const landed = this.resolveBoxCollision(
        b,
        b.x,
        prevY,
        b.z,
        c.x,
        c.y,
        c.z,
        c.w,
        c.h,
        c.d,
        null,
      );
      if (landed && st.state === 'solid') {
        st.state = 'shaking';
        st.timer = 0;
        this.callbacks.playSfx('tick');
      }
    }
  }

  private resolveSeesaws(
    b: TaliPlayerBody,
    prevY: number,
    torques: Map<string, number>,
    dt: number,
  ): void {
    const r = TALI_PHYSICS.playerRadius;
    for (const s of this.stage.seesaws) {
      const st = this.seesawStates.get(s.id);
      if (!st) continue;
      const halfL = s.length * 0.5;
      const halfW = s.width * 0.5;
      if (Math.abs(b.x - s.x) > halfL + r * 0.5 || Math.abs(b.z - s.z) > halfW + r * 0.5) {
        continue;
      }
      const dx = clamp(b.x - s.x, -halfL, halfL);
      const surfY = s.y + dx * Math.tan(st.angle);
      if (prevY >= surfY - 0.6 && b.y <= surfY + 0.32 && b.vy <= 2.4) {
        b.y = surfY;
        b.vy = Math.max(0, b.vy);
        b.onGround = true;

        // Apply torque to seesaw (anchored players weigh 3.2x more!)
        const weight = b.anchored ? TALI_PHYSICS.anchorSeesawWeight : 1.0;
        // Positive dx (right side) tilts plank DOWN on right -> negative angle
        torques.set(s.id, (torques.get(s.id) ?? 0) - dx * weight);

        // Downhill slide on steep tilt unless anchored
        if (Math.abs(st.angle) > 0.2 && !b.anchored) {
          b.vx -= Math.sin(st.angle) * 9.5 * dt;
        }
      }
    }
  }

  private findGroundBelow(x: number, y: number, z: number): number | null {
    let bestY: number | null = null;

    for (const p of this.stage.platforms) {
      if (!this.isPlatformActive(p)) continue;
      const rt = this.getPlatformRuntime(p.id);
      if (
        Math.abs(x - rt.x) <= p.w * 0.5 + 0.2 &&
        Math.abs(z - rt.z) <= p.d * 0.5 + 0.2 &&
        rt.y <= y + 0.25
      ) {
        if (bestY === null || rt.y > bestY) bestY = rt.y;
      }
    }

    for (const c of this.stage.crumbles) {
      const st = this.crumbleStates.get(c.id);
      if (!st || st.state === 'gone') continue;
      if (
        Math.abs(x - c.x) <= c.w * 0.5 + 0.2 &&
        Math.abs(z - c.z) <= c.d * 0.5 + 0.2 &&
        c.y <= y + 0.25
      ) {
        if (bestY === null || c.y > bestY) bestY = c.y;
      }
    }

    for (const s of this.stage.seesaws) {
      const st = this.seesawStates.get(s.id);
      if (!st) continue;
      if (Math.abs(x - s.x) <= s.length * 0.5 + 0.2 && Math.abs(z - s.z) <= s.width * 0.5 + 0.2) {
        const surfY = s.y + clamp(x - s.x, -s.length * 0.5, s.length * 0.5) * Math.tan(st.angle);
        if (surfY <= y + 0.35 && (bestY === null || surfY > bestY)) {
          bestY = surfY;
        }
      }
    }

    return bestY;
  }

  private updateDanglingAndFalls(dt: number): void {
    const restLen = this.mode.ropeRestLength;
    let triggerTeamRespawn = false;

    for (let i = 0; i < this.bodies.length; i += 1) {
      const b = this.bodies[i]!;
      const neighbors = [this.bodies[i - 1], this.bodies[i + 1]].filter(
        (n): n is TaliPlayerBody => Boolean(n),
      );

      // Check if dangling on rope below a grounded neighbor!
      const belayer = neighbors.find((n) => {
        if (!n.onGround) return false;
        const d = Math.hypot(b.x - n.x, b.y - n.y, b.z - n.z);
        return b.y < n.y - 0.85 && d >= restLen * 0.72;
      });

      if (!b.onGround && b.slingshotSec <= 0 && belayer) {
        const wasDangling = b.dangling;
        b.dangling = true;
        b.hangingSec += dt;
        if (!wasDangling) {
          this.callbacks.playSfx('wrong');
          this.setSpeech(b, pickLine(HANG_LINES, this.elapsedSec * 7 + i), 1.9);
        }

        // If belayer is NOT holding anchor (B), hanging weight pulls them toward the edge!
        if (!belayer.anchored) {
          const dx = b.x - belayer.x;
          const dz = b.z - belayer.z;
          const horiz = Math.max(0.01, Math.hypot(dx, dz));
          belayer.vx += (dx / horiz) * 14.5 * dt;
          belayer.vz += (dz / horiz) * 14.5 * dt;
        }

        if (b.hangingSec >= this.mode.hangGraceSeconds) {
          triggerTeamRespawn = true;
        }
      } else {
        b.dangling = false;
        b.hangingSec = Math.max(0, b.hangingSec - dt * 2.5);
      }

      if (b.y < TALI_PHYSICS.abyssY) {
        triggerTeamRespawn = true;
      }
    }

    if (triggerTeamRespawn) {
      this.totalFalls += 1;
      for (const b of this.bodies) {
        b.fallsCount += 1;
      }
      this.teamScore = Math.max(0, this.teamScore - 60);
      this.screenShake = 0.35;
      this.callbacks.playSfx('wrong');
      this.placeBodiesAtSpawn(this.checkpointReached);
      const lead = this.bodies[0];
      if (lead) {
        this.addPopup(
          lead.x,
          lead.y + 2.1,
          lead.z,
          this.checkpointReached ? '💔 JATUH! ULANG CHECKPOINT' : '💔 JATUH! ULANG STAGE',
          '#FF4D6D',
        );
      }
    }
  }

  private updateSlingshotPreview(): void {
    this.slingshotPreview = null;
    const restLen = this.mode.ropeRestLength;

    for (let i = 0; i < this.bodies.length - 1; i += 1) {
      const a = this.bodies[i]!;
      const b = this.bodies[i + 1]!;
      const aAnchor = a.anchored && a.onGround;
      const bAnchor = b.anchored && b.onGround;
      if (aAnchor === bAnchor) continue;

      const launcher = aAnchor ? a : b;
      const flyer = aAnchor ? b : a;
      if (!flyer.onGround || flyer.dizzySec > 0) continue;

      const dx = launcher.x - flyer.x;
      const dz = launcher.z - flyer.z;
      const horizDist = Math.hypot(dx, dz);
      const minDist = restLen * 0.68;
      if (horizDist < minDist) continue;

      const maxSpan = restLen * TALI_PHYSICS.ropeMaxStretchRatio;
      const tension01 = clamp((horizDist - minDist) / Math.max(0.5, maxSpan - minDist), 0, 1);
      if (tension01 < TALI_PHYSICS.slingshotMinTension) continue;

      const ux = dx / Math.max(0.001, horizDist);
      const uz = dz / Math.max(0.001, horizDist);
      const horizSpeed =
        TALI_PHYSICS.slingshotHorizSpeed + tension01 * TALI_PHYSICS.slingshotExtraHorizSpeed;
      const upSpeed =
        TALI_PHYSICS.slingshotUpSpeed + tension01 * TALI_PHYSICS.slingshotExtraUpSpeed;

      const arcPoints: Vec3[] = [];
      const steps = 14;
      const totalT = (2 * upSpeed) / Math.abs(TALI_PHYSICS.gravity);
      for (let s = 0; s <= steps; s += 1) {
        const t = (totalT * s) / steps;
        arcPoints.push({
          x: flyer.x + ux * horizSpeed * t,
          y: flyer.y + 0.5 + upSpeed * t + 0.5 * TALI_PHYSICS.gravity * t * t,
          z: flyer.z + uz * horizSpeed * t,
        });
      }

      this.slingshotPreview = {
        launcherId: launcher.player.id,
        flyerId: flyer.player.id,
        from: { x: flyer.x, y: flyer.y + 0.5, z: flyer.z },
        anchor: { x: launcher.x, y: launcher.y + 0.5, z: launcher.z },
        ux,
        uz,
        horizSpeed,
        upSpeed,
        tension01,
        arcPoints,
      };
      return;
    }
  }

  private rebuildRopeVisuals(): void {
    const restLen = this.mode.ropeRestLength;
    const maxLen = restLen * TALI_PHYSICS.ropeMaxStretchRatio;
    this.ropeLinks = [];

    for (let i = 0; i < this.bodies.length - 1; i += 1) {
      const a = this.bodies[i]!;
      const b = this.bodies[i + 1]!;
      const dist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const tension01 = clamp((dist - restLen * 0.72) / Math.max(0.5, maxLen - restLen * 0.72), 0, 1);
      const isSlingshot =
        Boolean(this.slingshotPreview) &&
        ((this.slingshotPreview!.launcherId === a.player.id &&
          this.slingshotPreview!.flyerId === b.player.id) ||
          (this.slingshotPreview!.launcherId === b.player.id &&
            this.slingshotPreview!.flyerId === a.player.id));

      this.ropeLinks.push({
        aId: a.player.id,
        bId: b.player.id,
        tension01,
        snappedWarning: tension01 > 0.85 || a.dangling || b.dangling,
        slingshotReady: isSlingshot,
        danglingLink: a.dangling || b.dangling,
      });
    }
  }

  private updateSpinners(): void {
    for (const sp of this.stage.spinners) {
      const angle = this.spinnerAngles.get(sp.id) ?? sp.startAngle;
      const arms = sp.doubleBar ? [angle, angle + Math.PI] : [angle];

      for (const armAngle of arms) {
        const ax = sp.x;
        const az = sp.z;
        const bx = sp.x + Math.cos(armAngle) * sp.radius;
        const bz = sp.z + Math.sin(armAngle) * sp.radius;
        const barY = sp.y + sp.beamHeight;

        for (const b of this.bodies) {
          if (b.hitInvulnSec > 0) continue;
          // Player cleared the beam vertically by jumping!
          if (b.y >= barY + 0.34 || b.y + TALI_PHYSICS.playerHeight < barY - 0.25) {
            continue;
          }
          const { dist } = distPointToSegment2D(b.x, b.z, ax, az, bx, bz);
          if (dist < TALI_PHYSICS.playerRadius + 0.26) {
            // Knockback tangential to spin + slightly outward + upward pop!
            const spinDir = sp.speedRad >= 0 ? 1 : -1;
            const tangX = -Math.sin(armAngle) * spinDir;
            const tangZ = Math.cos(armAngle) * spinDir;
            const outX = Math.cos(armAngle);
            const outZ = Math.sin(armAngle);
            const resist = b.anchored ? 0.45 : 1.0;

            b.vx = (tangX * 8.2 + outX * 4.5) * resist;
            b.vz = (tangZ * 8.2 + outZ * 4.5) * resist;
            b.vy = 6.2 * resist;
            b.onGround = false;
            b.anchored = false;
            b.dizzySec = 0.65;
            b.hitInvulnSec = 0.95;
            this.screenShake = Math.max(this.screenShake, 0.24);
            this.callbacks.playSfx('buzz');
            this.setSpeech(b, pickLine(BONK_LINES, this.elapsedSec * 10), 1.4);
            this.spawnBurst(b.x, b.y + 0.7, b.z, '#FFD93D', 10, 'spark', 4.8);
          }
        }
      }
    }
  }

  private updateLasers(): void {
    for (const laser of this.stage.lasers) {
      if (!this.isLaserActive(laser)) continue;
      const beamY = laser.y + laser.beamHeight;
      const topY = laser.tall ? laser.y + 2.6 : beamY + 0.28;
      const botY = laser.tall ? laser.y + 0.15 : beamY - 0.22;

      for (const b of this.bodies) {
        if (b.hitInvulnSec > 0) continue;
        const inX = Math.abs(b.x - laser.x) <= TALI_PHYSICS.playerRadius + 0.18;
        const inZ = Math.abs(b.z - laser.z) <= laser.spanZ * 0.5 + 0.2;
        const inY = b.y < topY && b.y + TALI_PHYSICS.playerHeight > botY;
        if (inX && inZ && inY) {
          const pushDir = b.x < laser.x ? -1 : 1;
          b.vx = pushDir * 8.8;
          b.vy = 5.6;
          b.onGround = false;
          b.dizzySec = 0.7;
          b.hitInvulnSec = 1.0;
          this.screenShake = Math.max(this.screenShake, 0.22);
          this.callbacks.playSfx('wrong');
          this.setSpeech(b, 'ZAP! AWAS LASER! ⚡', 1.4);
          this.spawnBurst(b.x, b.y + 0.7, b.z, '#FF2E93', 12, 'spark', 5.0);
        }
      }
    }
  }

  private updateEnemiesAndRopeSweep(): void {
    for (const enemy of this.stage.enemies) {
      if (this.defeatedEnemyIds.has(enemy.id)) continue;
      const pos = this.getEnemyPos(enemy);

      // 1. Check taut rope clothesline sweep!
      let swept = false;
      for (let i = 0; i < this.bodies.length - 1; i += 1) {
        const a = this.bodies[i]!;
        const b = this.bodies[i + 1]!;
        const link = this.ropeLinks[i];
        const segDist = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
        if (segDist < 1.8 || (link && link.tension01 < 0.08 && !a.anchored && !b.anchored)) {
          continue;
        }
        const { dist, t } = distPointToSegment3D(
          pos.x,
          pos.y,
          pos.z,
          a.x,
          a.y + 0.65,
          a.z,
          b.x,
          b.y + 0.65,
          b.z,
        );
        if (dist <= enemy.radius + 0.45 && t > 0.12 && t < 0.88) {
          this.defeatedEnemyIds.add(enemy.id);
          this.totalDeflects += 1;
          this.teamScore += 150;
          this.screenShake = Math.max(this.screenShake, 0.2);
          this.callbacks.playSfx('correct');
          this.setSpeech(a, pickLine(DEFLECT_LINES, this.elapsedSec * 9), 1.5);
          this.addPopup(pos.x, pos.y + 1.2, pos.z, '⚡ TANGKIS! +150', '#7CE0FF');
          this.spawnBurst(pos.x, pos.y, pos.z, '#9B7CFF', 14, 'spark', 5.6);
          swept = true;
          break;
        }
      }
      if (swept) continue;

      // 2. Direct enemy touch -> knockback + dizzy
      for (const b of this.bodies) {
        if (b.hitInvulnSec > 0) continue;
        const d = Math.hypot(b.x - pos.x, b.y + 0.65 - pos.y, b.z - pos.z);
        if (d < enemy.radius + TALI_PHYSICS.playerRadius) {
          const dx = b.x - pos.x;
          const dz = b.z - pos.z;
          const h = Math.max(0.01, Math.hypot(dx, dz));
          b.vx = (dx / h) * 7.8;
          b.vz = (dz / h) * 7.8;
          b.vy = 5.5;
          b.onGround = false;
          b.dizzySec = 0.7;
          b.hitInvulnSec = 1.0;
          this.callbacks.playSfx('buzz');
          this.setSpeech(b, 'AWAN GALAU! ☁️', 1.4);
          this.spawnBurst(pos.x, pos.y, pos.z, '#B8A9FF', 10, 'spark');
        }
      }
    }
  }

  private updateCoinsAndRopeSweep(): void {
    for (const coin of this.stage.coins) {
      if (this.collectedCoinIds.has(coin.id)) continue;

      let collector: TaliPlayerBody | null = null;
      let viaRope = false;

      for (const b of this.bodies) {
        if (Math.hypot(b.x - coin.x, b.y + 0.65 - coin.y, b.z - coin.z) <= 1.08) {
          collector = b;
          break;
        }
      }

      if (!collector) {
        for (let i = 0; i < this.bodies.length - 1; i += 1) {
          const a = this.bodies[i]!;
          const b = this.bodies[i + 1]!;
          const { dist } = distPointToSegment3D(
            coin.x,
            coin.y,
            coin.z,
            a.x,
            a.y + 0.65,
            a.z,
            b.x,
            b.y + 0.65,
            b.z,
          );
          if (dist <= 0.75) {
            collector = a;
            viaRope = true;
            break;
          }
        }
      }

      if (collector) {
        this.collectedCoinIds.add(coin.id);
        collector.coinsCollected += 1;
        this.totalCoins += 1;
        const pts = viaRope ? 80 : 50;
        this.teamScore += pts;
        this.callbacks.playSfx('correct');
        this.addPopup(
          coin.x,
          coin.y + 0.9,
          coin.z,
          viaRope ? `✨ SAPU KOIN +${pts}` : `💛 +${pts}`,
          '#FFD93D',
        );
        this.spawnBurst(coin.x, coin.y, coin.z, '#FFD93D', 8, 'heart', 3.8);
      }
    }
  }

  private updateSwitches(): void {
    if (this.stage.switches.length === 0 || this.bridgesUnlocked) return;
    this.pressedSwitchIds.clear();

    for (const sw of this.stage.switches) {
      const pressed = this.bodies.some(
        (b) =>
          b.onGround &&
          Math.abs(b.y - sw.y) <= 0.5 &&
          Math.hypot(b.x - sw.x, b.z - sw.z) <= sw.radius + 0.35,
      );
      if (pressed) {
        this.pressedSwitchIds.add(sw.id);
      }
    }

    if (this.pressedSwitchIds.size >= this.stage.switches.length) {
      this.bridgesUnlocked = true;
      this.teamScore += 180;
      this.callbacks.playSfx('correct');
      const sw = this.stage.switches[0]!;
      this.addPopup(sw.x + 3.5, sw.y + 2.2, 0, '🌉 JEMBATAN TERBUKA! +180', '#6EE7B7');
      this.spawnBurst(sw.x + 4, sw.y + 1, 0, '#6EE7B7', 16, 'heart', 5.2);
    }
  }

  private updateCheckpoint(): void {
    if (this.checkpointReached) return;
    const cp = this.stage.checkpoint;
    const hit = this.bodies.some(
      (b) => Math.abs(b.y - cp.y) <= 1.6 && Math.hypot(b.x - cp.x, b.z - cp.z) <= 1.85,
    );
    if (hit) {
      this.checkpointReached = true;
      this.teamScore += 100;
      this.callbacks.playSfx('correct');
      this.addPopup(cp.x, cp.y + 2.4, cp.z, '🚩 CHECKPOINT HATI! +100', '#FF80AB');
      this.spawnBurst(cp.x, cp.y + 1.4, cp.z, '#FF80AB', 14, 'heart', 4.8);
    }
  }

  private updateHugBonus(): void {
    for (let i = 0; i < this.bodies.length - 1; i += 1) {
      const a = this.bodies[i]!;
      const b = this.bodies[i + 1]!;
      if (!a.onGround || !b.onGround) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d <= TALI_PHYSICS.hugDistance) {
        a.hugBoostSec = 0.6;
        b.hugBoostSec = 0.6;
        if (this.hugSpeechCooldown <= 0) {
          this.hugSpeechCooldown = 5.5;
          this.setSpeech(a, pickLine(HUG_LINES, this.elapsedSec * 5), 1.4);
          this.spawnBurst((a.x + b.x) * 0.5, a.y + 1.3, (a.z + b.z) * 0.5, '#FF6B9D', 4, 'heart', 2.4);
        }
      }
    }
  }

  private updateMoods(): void {
    for (const b of this.bodies) {
      if (b.dizzySec > 0) b.mood = 'dizzy';
      else if (b.dangling) b.mood = 'panic';
      else if (b.slingshotSec > 0 || !b.onGround) b.mood = 'fly';
      else if (b.anchored) b.mood = 'anchor';
      else if (b.hugBoostSec > 0) b.mood = 'love';
      else b.mood = 'happy';
    }
  }

  private checkGoal(): void {
    const g = this.stage.goal;
    let allInGoal = this.bodies.length > 0;
    for (const b of this.bodies) {
      const dist = Math.hypot(b.x - g.x, b.z - g.z);
      b.inGoal = dist <= g.radius && Math.abs(b.y - g.y) <= 1.8;
      if (!b.inGoal) allInGoal = false;
    }

    if (allInGoal) {
      this.stagesCleared += 1;
      const stageBonus = 300 + Math.round(this.timeLeftSec * 2);
      this.teamScore += stageBonus;
      this.phase = 'stage_clear';
      this.stageClearTimer = TALI_PHYSICS.stageClearBannerSec;
      this.bannerText =
        this.stageIndex + 1 >= TALI_STAGES.length
          ? '💒 SAH!! SAMPAI PELAMINAN!'
          : `🎉 STAGE ${this.stageIndex + 1} LOLOS!`;
      this.bannerSubtext = `+${stageBonus} Poin Kekompakan!`;
      this.callbacks.playSfx('fanfare');
      this.spawnBurst(g.x, g.y + 2.0, g.z, '#FFD93D', 24, 'heart', 6.4);
      this.spawnBurst(g.x, g.y + 2.2, g.z, '#FF6B9D', 20, 'spark', 5.8);
      this.syncHudToPhones();
    }
  }

  private updateParticlesAndPopups(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 12.0 * dt;
    }

    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const pop = this.popups[i]!;
      pop.age += dt;
      pop.y += dt * 1.45;
      if (pop.age >= pop.life) {
        this.popups.splice(i, 1);
      }
    }
  }

  private computeStars(): 0 | 1 | 2 | 3 {
    if (this.stagesCleared >= TALI_STAGES.length && this.totalFalls <= 2) return 3;
    if (this.stagesCleared >= TALI_STAGES.length || this.stagesCleared >= 3) return 2;
    if (this.stagesCleared >= 1) return 1;
    return 0;
  }

  private computeCompatibilityPct(): number {
    const stagePart = (this.stagesCleared / TALI_STAGES.length) * 65;
    const coopPart = Math.min(
      25,
      this.totalRescues * 6 +
        this.totalVaults * 4 +
        this.totalSlingshots * 4 +
        this.totalDeflects * 4 +
        this.totalWallsBroken * 5,
    );
    const fallPenalty = Math.min(28, this.totalFalls * 4);
    const base = 18 + stagePart + coopPart - fallPenalty;
    return Math.round(clamp(base, 25, 100));
  }

  private syncHudToPhones(): void {
    const anyDangling = this.bodies.some((b) => b.dangling);
    const stars = this.computeStars();

    for (const b of this.bodies) {
      const canSlingshot =
        Boolean(this.slingshotPreview) &&
        (this.slingshotPreview!.launcherId === b.player.id ||
          this.slingshotPreview!.flyerId === b.player.id);

      const nearAnchored = this.bodies.some(
        (o) =>
          o.player.id !== b.player.id &&
          o.anchored &&
          o.onGround &&
          Math.hypot(o.x - b.x, o.y - b.y, o.z - b.z) <= TALI_PHYSICS.vaultProximity,
      );

      let statusLabel = `🏔️ Stage ${this.stageIndex + 1}/5 · ${this.stage.name}`;
      if (canSlingshot) {
        statusLabel = '🚀 KETEPEL SIAP! Tap A!';
      } else if (b.dangling) {
        statusLabel = '🆘 BERGANTUNG! Ayun / Minta Tarik!';
      } else if (anyDangling && b.onGround) {
        statusLabel = '🧲 PASANGAN JATUH! Tap A TARIK!';
      } else if (nearAnchored && !b.anchored && b.onGround) {
        statusLabel = '⬆️ LOMPAT GENDONG SIAP! Tap A!';
      } else if (b.anchored) {
        statusLabel = '⚓ JANGKAR AKTIF · Tap A Tarik!';
      }

      if (this.phase === 'countdown') {
        const payload: HostFeedbackPayload = {
          type: 'arena:countdown',
          secondsLeft: Math.ceil(this.countdownLeft),
          gameName: 'Tali Jodoh 3D',
          instructions:
            'Tap 🦘 A untuk LOMPAT (atau LOMPAT GENDONG dekat jangkar) · Tahan ⚓ B untuk JANGKAR, KETEPEL 3D, & TARIK pasangan!',
        };
        this.callbacks.sendFeedback(payload, b.player.id);
        continue;
      }

      const payload: HostFeedbackPayload = {
        type: 'arena:state',
        phase: 'playing',
        alive: true,
        aliveCount: this.bodies.length,
        totalPlayers: this.bodies.length,
        timeLeftSec: this.timeLeftSec,
        arenaScalePct: 100,
        pushCooldownMs: Math.round(b.pullCooldown * 1000),
        pushCooldownTotalMs: Math.round(TALI_PHYSICS.pullCooldownSec * 1000),
        knockouts: this.totalRescues + this.totalVaults,
        coins: this.teamScore,
        rank: stars,
        isRush: anyDangling,
        stunned: b.dangling || b.dizzySec > 0,
        lastEvent: statusLabel,
      };
      this.callbacks.sendFeedback(payload, b.player.id);
    }
  }

  private finishMatch(): void {
    if (this.finishedEmitted) return;
    this.finishedEmitted = true;
    this.phase = 'finished';

    let heroRescuerName: string | null = null;
    let bestHeroScore = 0;
    for (const b of this.bodies) {
      const heroScore = b.rescuesMade * 2 + b.vaultsMade;
      if (heroScore > bestHeroScore) {
        bestHeroScore = heroScore;
        heroRescuerName = b.player.name;
      }
    }

    const summary: TaliMatchSummary = {
      modeId: this.mode.id,
      modeLabel: this.mode.label,
      stagesCleared: this.stagesCleared,
      totalStages: TALI_STAGES.length,
      teamScore: this.teamScore,
      stars: this.computeStars(),
      compatibilityPct: this.computeCompatibilityPct(),
      coupleTitle: computeCoupleTitle(
        this.stagesCleared,
        TALI_STAGES.length,
        this.totalRescues,
        this.totalFalls,
      ),
      totalRescues: this.totalRescues,
      totalVaults: this.totalVaults,
      totalFalls: this.totalFalls,
      totalCoins: this.totalCoins,
      totalSlingshots: this.totalSlingshots,
      totalDeflects: this.totalDeflects,
      totalWallsBroken: this.totalWallsBroken,
      elapsedSec: Math.round(this.elapsedSec),
      heroRescuerName,
    };

    const sorted = [...this.bodies].sort(
      (a, b) =>
        b.rescuesMade * 120 +
        b.vaultsMade * 60 +
        b.coinsCollected * 50 -
        (a.rescuesMade * 120 + a.vaultsMade * 60 + a.coinsCollected * 50),
    );

    this.finalResults = sorted.map((b, idx) => ({
      playerId: b.player.id,
      name: b.player.name,
      avatar: b.player.avatar,
      color: b.player.color,
      score: this.teamScore + b.rescuesMade * 50 + b.coinsCollected * 25,
      rank: idx + 1,
    }));

    this.callbacks.onComplete(this.finalResults, summary);
  }

  getResults(): GameResult[] {
    return this.finalResults;
  }
}
