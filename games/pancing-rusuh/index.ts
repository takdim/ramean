import type {
  GameHostHooks,
  GameMeta,
  GameModule,
  GameResult,
  PlayerInputData,
  PlayerPublic,
} from '@ramean/shared';
import { generateMatchSeed } from '../_shared/prng';
import { PancingAudioEngine } from './audio';
import {
  BAIT_CATALOG,
  PANCING_VENUES,
  PANCING_VENUE_LIST,
  buildPancingConfig,
  getSelectedPancingMode,
  getSelectedPancingPreset,
  getSelectedPancingVenue,
  setSelectedPancingVenue,
  type PancingModeId,
  type PancingPresetId,
  type PancingRusuhConfig,
  type PancingVenueId,
  type PancingVenueMeta,
} from './config';
import { PancingRusuhRenderer } from './renderer';
import {
  buildPancingSummary,
  castLinePure,
  computePancingResults,
  createPancingState,
  scarePelikanPure,
  selectBaitPure,
  setReelInputPure,
  stepPancingSimulation,
  strikeHookPure,
  type FishPullDir,
  type LoggedPancingInput,
  type PancingMatchSummary,
  type PancingSimEvent,
  type PancingState,
} from './simulation';

export {
  PANCING_VENUES,
  PANCING_VENUE_LIST,
  getSelectedPancingVenue,
  setSelectedPancingVenue,
  type PancingVenueId,
  type PancingVenueMeta,
};

const HOW_TO_PLAY = [
  '1. Geser ke atas di HP untuk melempar kail — incar Riak Emas untuk bonus poin & gigitan cepat!',
  '2. Saat HP bergetar & muncul STRIKE!, tap TARIK! dalam 0,35 detik untuk bonus Refleks Kilat!',
  '3. Tahan GULUNG sambil banting arah berlawanan ikan, jaga tegangan jangan sampai putus!',
].join('\n');

let lastPancingSummary: PancingMatchSummary | null = null;

export function getLastPancingSummary(): PancingMatchSummary | null {
  return lastPancingSummary;
}

export interface FishingHudPacket {
  ph: string; // FisherPhase
  fd: FishPullDir; // fish pull direction
  fn: string; // target/caught species name
  fv: number; // species value
  bt: string; // bait id
  bl: 0 | 1; // bait locked for round
  pl: 0 | 1; // pelican targeting me
  bs: 0 | 1; // boss active
  dm: number; // bobber distance in meters
  nt: string; // short notice
  rd: number; // round number
}

export class PancingRusuhGame implements GameModule<HTMLElement> {
  readonly meta: GameMeta = {
    id: 'pancing-rusuh',
    name: 'Pancing Rusuh',
    tagline:
      'Lomba mancing 3D 2–8 pemain di 4 lokasi bertema — lempar, STRIKE!, atur tegangan, & lawan Ikan Raksasa!',
    description:
      'Mancing rame-rame dalam diorama 3D di layar TV dengan HP sebagai joran! Incar Riak Emas, tap cepat saat STRIKE! untuk Refleks Kilat, jaga meteran tegangan sambil lawan arah ikan, dan usir Pelikan pencuri.',
    howToPlay: HOW_TO_PLAY,
    minPlayers: 2,
    maxPlayers: 8,
    estimatedSeconds: 300, // ~5 min for 3 rounds of 90s
    controllerType: 'gesture+button',
    badge: '🎣 Mancing 3D',
    accentColor: '#0BA7CD',
  };

  private readonly configOverrides: Partial<PancingRusuhConfig>;
  private readonly explicitMode?: PancingModeId;
  private readonly explicitPreset?: PancingPresetId;
  private readonly explicitVenue?: PancingVenueId;
  private readonly renderer = new PancingRusuhRenderer();
  private readonly audio = new PancingAudioEngine();

  private hooks: GameHostHooks | null = null;
  private state: PancingState | null = null;
  private inputLog: LoggedPancingInput[] = [];
  private accumulator = 0;
  private feedbackTimer = 0;
  private completedSent = false;

  constructor(
    configOverrides: Partial<PancingRusuhConfig> = {},
    mode?: PancingModeId,
    preset?: PancingPresetId,
    venue?: PancingVenueId,
  ) {
    this.configOverrides = configOverrides;
    this.explicitMode = mode;
    this.explicitPreset = preset;
    this.explicitVenue = venue;
  }

  mount(container: HTMLElement, hooks: GameHostHooks): void {
    this.hooks = hooks;
    this.renderer.mount(container);
  }

  start(players: PlayerPublic[]): void {
    const seed = generateMatchSeed();
    const mode = this.explicitMode ?? getSelectedPancingMode();
    const preset = this.explicitPreset ?? getSelectedPancingPreset();
    const venue = this.explicitVenue ?? getSelectedPancingVenue();
    const cfg = buildPancingConfig(preset, this.configOverrides);

    this.state = createPancingState(players, seed, {
      mode,
      preset,
      venue,
      configOverrides: this.configOverrides,
    });
    this.inputLog = [];
    this.accumulator = 0;
    this.feedbackTimer = 0;
    this.completedSent = false;
    lastPancingSummary = null;
    this.renderer.resetVisuals();

    this.hooks?.playSfx('countdown');
    this.hooks?.sendFeedback({
      type: 'arena:countdown',
      secondsLeft: Math.ceil(cfg.countdownSec),
      gameName: `${this.meta.name} · Ronde 1/${cfg.totalRounds}`,
      instructions: HOW_TO_PLAY,
    });
  }

  onInput(playerId: string, data: PlayerInputData): void {
    if (!this.state) return;
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;

    if (data.type === 'choice') {
      const meta = BAIT_CATALOG[data.choiceIndex];
      if (meta && selectBaitPure(this.state, playerId, meta.id)) {
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'bait', bait: meta.id });
        this.hooks?.playSfx('pop');
        this.broadcastHudState();
      }
      return;
    }

    if (data.type === 'joystick') {
      if (data.action) {
        // Cast gesture (swipe up)
        const evs = castLinePure(this.state, playerId, data.x, data.force || data.y || 0.6);
        this.inputLog.push({
          tick: this.state.tick,
          playerId,
          kind: 'cast',
          aimX: data.x,
          power: data.force || data.y || 0.6,
        });
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      } else {
        const dir: FishPullDir = data.x < -0.25 ? -1 : data.x > 0.25 ? 1 : 0;
        setReelInputPure(this.state, playerId, undefined, dir, data.x);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'reel', rodDir: dir });
      }
      return;
    }

    if (data.type === 'button') {
      if (data.buttonId === 'strike' && data.pressed) {
        const evs = strikeHookPure(this.state, playerId);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'strike' });
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      } else if (data.buttonId === 'reel') {
        setReelInputPure(this.state, playerId, data.pressed);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'reel', reeling: data.pressed });
      } else if (data.buttonId === 'usir' && data.pressed) {
        const evs = scarePelikanPure(this.state, playerId);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'usir' });
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      } else if (data.buttonId === 'cast' && data.pressed) {
        const evs = castLinePure(this.state, playerId, 0, 0.62);
        this.inputLog.push({ tick: this.state.tick, playerId, kind: 'cast', aimX: 0, power: 0.62 });
        this.handleSimEvents(evs, reduceMotion);
        this.broadcastHudState();
      }
    }
  }

  update(rawDt: number): void {
    if (!this.state || this.state.phase === 'finished') return;

    const clampedDt = Math.min(Math.max(0, rawDt), this.state.config.maxAccumulatorDt);
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    const prevRound = this.state.round;

    this.accumulator += clampedDt;
    const fixedDt = this.state.config.fixedDt;
    const allEvents: PancingSimEvent[] = [];
    let finishedNow = false;

    while (this.accumulator >= fixedDt) {
      this.accumulator -= fixedDt;
      const evs = stepPancingSimulation(this.state, fixedDt);
      if (evs.length > 0) {
        allEvents.push(...evs);
        if (evs.some((e) => e.type === 'match_finished')) {
          finishedNow = true;
        }
      }
      if (finishedNow) {
        this.accumulator = 0;
        break;
      }
    }

    // Play procedural tension-reactive reel clicks when any player is actively reeling
    if (this.state.phase === 'playing') {
      let maxReelTension = -1;
      for (const p of this.state.players) {
        if (p.phase === 'reeling' && p.reelingHeld && p.tension > maxReelTension) {
          maxReelTension = p.tension;
        }
      }
      if (maxReelTension >= 0) {
        this.audio.playReelClick(maxReelTension);
      }
    }

    if (this.state.round !== prevRound && this.state.phase === 'countdown') {
      this.renderer.resetVisuals();
      this.hooks?.playSfx('countdown');
      this.hooks?.sendFeedback({
        type: 'arena:countdown',
        secondsLeft: Math.ceil(this.state.countdownRemainingSec),
        gameName: `${this.meta.name} · Ronde ${this.state.round}/${this.state.totalRounds}`,
        instructions: HOW_TO_PLAY,
      });
    }

    this.handleSimEvents(allEvents, reduceMotion);
    this.renderer.stepVisuals(this.state, clampedDt);

    this.feedbackTimer += clampedDt;
    if (this.feedbackTimer >= 0.08 || allEvents.length > 0) {
      this.feedbackTimer = 0;
      this.broadcastHudState();
    }

    if (finishedNow && !this.completedSent) {
      this.completedSent = true;
      lastPancingSummary = buildPancingSummary(this.state);
      this.hooks?.playSfx('fanfare');
      this.hooks?.onGameComplete(computePancingResults(this.state));
    }
  }

  render(): void {
    if (!this.state) return;
    const reduceMotion = this.hooks?.isReduceMotion() ?? false;
    this.renderer.render(this.state, reduceMotion);
  }

  end(): void {
    this.renderer.unmount();
    this.state = null;
    this.inputLog = [];
    this.hooks = null;
  }

  getResults(): GameResult[] {
    if (!this.state) return [];
    return computePancingResults(this.state);
  }

  private handleSimEvents(events: PancingSimEvent[], reduceMotion: boolean): void {
    if (!this.state || !this.hooks) return;
    const cfg = this.state.config;

    for (const ev of events) {
      switch (ev.type) {
        case 'countdown_tick':
          this.hooks.playSfx('countdown');
          this.hooks.sendFeedback({
            type: 'arena:countdown',
            secondsLeft: ev.secondsLeft,
            gameName: `${this.meta.name} · Ronde ${this.state.round}/${this.state.totalRounds}`,
            instructions: HOW_TO_PLAY,
          });
          break;
        case 'round_go':
          this.hooks.playSfx('go');
          this.renderer.showBanner(`🎣 LEMPAR KAIL RONDE ${ev.round}!`, '#FCD03D', 1.15);
          this.hooks.sendFeedback({ type: 'haptic', pattern: [35, 25, 45] });
          break;
        case 'line_cast':
          this.audio.playCastWhoosh();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [20] }, ev.playerId);
          break;
        case 'sweet_spot_cast':
          this.renderer.spawnBurst(
            ev.x,
            ev.y,
            '#FCD03D',
            12,
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [25, 18, 45] }, ev.playerId);
          break;
        case 'bobber_landed':
          this.audio.playBobberPlop(ev.sweetSpot);
          this.renderer.spawnSplash(
            ev.x,
            ev.y,
            ev.sweetSpot ? 48 : 32,
            ev.sweetSpot ? '#FCD03D' : '#FFFFFF',
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          break;
        case 'fish_approach':
          this.audio.playFishApproach();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [14] }, ev.playerId);
          break;
        case 'fish_bite':
          this.audio.playStrikeAlarm();
          this.renderer.spawnSplash(
            ev.x,
            ev.y,
            46,
            '#FCD03D',
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [65, 35, 65] }, ev.playerId);
          break;
        case 'strike_hit':
          this.audio.playStrikeHit(ev.quickStrike);
          if (ev.quickStrike) {
            this.renderer.triggerCameraShake(0.16, 0.22);
          }
          this.hooks.sendFeedback(
            { type: 'haptic', pattern: ev.quickStrike ? [35, 15, 55, 15, 40] : [40, 20, 50] },
            ev.playerId,
          );
          break;
        case 'strike_miss':
          this.hooks.playSfx('wrong');
          this.hooks.sendFeedback({ type: 'haptic', pattern: [90] }, ev.playerId);
          break;
        case 'fish_jump':
          this.audio.playFishJump();
          this.renderer.spawnSplash(
            ev.x,
            ev.y,
            ev.isBoss ? 68 : 42,
            '#E0F7FF',
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          break;
        case 'near_snap':
          this.audio.playNearSnap();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [45, 25, 45] }, ev.playerId);
          break;
        case 'line_snap':
          this.audio.playLineSnap();
          this.renderer.triggerCameraShake(0.24, 0.34);
          this.renderer.spawnBurst(
            ev.x,
            ev.y,
            '#FF4D36',
            12,
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [120, 40, 80] }, ev.playerId);
          break;
        case 'fish_caught': {
          const tier = ev.record.isBoss
            ? 'boss'
            : ev.record.isJunk
              ? 'junk'
              : ev.record.value >= 100
                ? 'rare'
                : 'normal';
          this.audio.playCatchFanfare(tier);
          this.renderer.spawnCaughtFishArc(
            this.state,
            ev.playerId,
            ev.record,
            ev.x,
            ev.y,
            reduceMotion,
          );
          this.renderer.spawnBurst(
            ev.x,
            ev.y,
            ev.record.isJunk ? '#94A3B8' : '#FCD03D',
            ev.record.isBoss ? 18 : 12,
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [30, 25, 60] }, ev.playerId);
          break;
        }
        case 'boss_spawned':
          this.audio.playBossSpawn();
          this.renderer.triggerCameraShake(0.38, 0.45);
          this.renderer.showBanner('🐋 IKAN RAKSASA MUNCUL! KEROYOK BARENG!', '#FF6B4A', 1.9);
          this.renderer.spawnSplash(
            ev.x,
            ev.y,
            78,
            '#FF6B4A',
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          this.hooks.sendFeedback({ type: 'haptic', pattern: [70, 40, 90] });
          break;
        case 'boss_caught':
          this.audio.playCatchFanfare('boss');
          this.renderer.triggerCameraShake(0.32, 0.4);
          this.renderer.showBanner(`🐋 BOSS TERTANGKAP! +${ev.totalValue} PTS!`, '#48BB78', 2.0);
          this.renderer.spawnBurst(
            ev.x,
            ev.y,
            '#FCD03D',
            22,
            reduceMotion,
            cfg.worldWidth,
            cfg.dockY,
            cfg.worldHeight,
          );
          break;
        case 'pelikan_telegraph':
          this.audio.playPelikanAlert();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [50, 30, 50] }, ev.targetPlayerId);
          break;
        case 'pelikan_scared':
          this.audio.playPelikanScared();
          this.hooks.sendFeedback({ type: 'haptic', pattern: [25, 20, 35] }, ev.playerId);
          break;
        case 'pelikan_stole':
          this.audio.playLineSnap();
          break;
        case 'ombak_telegraph':
          this.audio.playOmbakSwell();
          this.renderer.triggerCameraShake(0.2, 0.2);
          break;
        case 'round_finished':
          this.hooks.playSfx('fanfare');
          break;
        default:
          break;
      }
    }
  }

  private broadcastHudState(): void {
    if (!this.state || !this.hooks) return;
    if (this.state.phase !== 'playing' && this.state.phase !== 'countdown') return;

    const bossAlive = this.state.fish.some((f) => f.alive && f.isBoss);
    const sorted = [...this.state.players].sort((a, b) => b.roundScore - a.roundScore);
    const rankMap = new Map<string, number>();
    sorted.forEach((p, idx) => rankMap.set(p.playerId, idx + 1));

    for (const p of this.state.players) {
      const hooked =
        p.targetFishId !== null
          ? this.state.fish.find((f) => f.id === p.targetFishId) ?? null
          : null;
      const staminaPct = hooked ? Math.round((hooked.stamina / hooked.maxStamina) * 100) : 0;
      const pelicanOnMe =
        (this.state.pelikan.phase === 'telegraph' || this.state.pelikan.phase === 'active') &&
        this.state.pelikan.targetPlayerId === p.playerId;

      const distMeters =
        Math.round(
          (Math.max(0, p.bobberY - this.state.config.dockY) /
            (this.state.config.waterMaxY - this.state.config.dockY)) *
            250,
        ) / 10;

      const packet: FishingHudPacket = {
        ph: p.phase,
        fd: hooked?.pullDir ?? 0,
        fn: hooked?.species.name ?? p.lastCatch?.speciesName ?? '',
        fv: hooked?.species.value ?? p.lastCatch?.value ?? 0,
        bt: p.bait,
        bl: p.baitLockedForRound ? 1 : 0,
        pl: pelicanOnMe ? 1 : 0,
        bs: bossAlive ? 1 : 0,
        dm: distMeters,
        nt: p.lastNotice,
        rd: this.state.round,
      };

      if (this.state.phase === 'playing') {
        this.hooks.sendFeedback(
          {
            type: 'arena:state',
            phase: 'playing',
            alive: true,
            aliveCount: this.state.players.length,
            totalPlayers: this.state.players.length,
            timeLeftSec: Math.ceil(this.state.timeRemainingSec),
            arenaScalePct: Math.round(p.tension * 100),
            pushCooldownMs: staminaPct,
            pushCooldownTotalMs: 100,
            knockouts: p.catches.length,
            coins: p.roundScore,
            rank: rankMap.get(p.playerId) ?? 1,
            isRush: pelicanOnMe,
            stunned: p.tension >= this.state.config.redZoneThreshold,
            lastEvent: JSON.stringify(packet),
          },
          p.playerId,
        );
      }
    }
  }
}

export default new PancingRusuhGame();
