import { describe, expect, it } from 'vitest';
import type { GameResult, HostFeedbackPayload, PlayerPublic } from '@ramean/shared';
import tarkamBolaGame, {
  TARKAM_ARENAS,
  TARKAM_MODES,
  TarkamBolaGame,
  getLastTarkamBolaSummary,
  getSelectedTarkamArenaId,
  getSelectedTarkamMode,
  setSelectedTarkamArenaId,
  setSelectedTarkamMode,
} from './index';
import {
  FIXED_DT,
  buildTarkamSummary,
  computeTarkamResults,
  createTarkamBolaState,
  getTarkamPrimaryMode,
  getTarkamSecondaryMode,
  setTarkamPlayerStick,
  stepTarkamBola,
  triggerTarkamJumpOrHeader,
  triggerTarkamPrimaryAction,
  type TarkamSimEvent,
} from './simulation';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Bimo', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Raka', avatar: 'ambis', color: '#2EC4B6', connected: true, lastSeen: 0 },
  { id: 'p4', name: 'Dina', avatar: 'hype', color: '#FFD23F', connected: true, lastSeen: 0 },
];

describe('Tarkam Bola 3D', () => {
  it('exposes valid metadata, 4 distinct stadiums, both modes, and config persistence', () => {
    expect(tarkamBolaGame.meta.id).toBe('tarkam-bola');
    expect(tarkamBolaGame.meta.name).toBe('Tarkam Bola 3D');
    expect(tarkamBolaGame.meta.controllerType).toBe('joystick+2buttons');
    expect(tarkamBolaGame.meta.previewImage).toBe('/previews/tarkam-bola.jpg');

    expect(TARKAM_MODES.map((m) => m.id)).toEqual(['tim', 'rusuh']);
    expect(TARKAM_ARENAS.map((a) => a.id)).toEqual(['kampung', 'pantai', 'atap', 'es']);

    const pantai = TARKAM_ARENAS.find((a) => a.id === 'pantai')!;
    expect(pantai.bumpers.length).toBe(2);
    expect(pantai.trampolines.length).toBe(2);

    const atap = TARKAM_ARENAS.find((a) => a.id === 'atap')!;
    expect(atap.speedStrips.length).toBe(2);
    expect(atap.wallRestitution).toBeGreaterThan(1.0);

    const es = TARKAM_ARENAS.find((a) => a.id === 'es')!;
    expect(es.frictionMultiplier).toBeLessThan(0.5);
    expect(es.rotatingPylon).not.toBeNull();

    setSelectedTarkamArenaId('atap');
    setSelectedTarkamMode('rusuh');
    expect(getSelectedTarkamArenaId()).toBe('atap');
    expect(getSelectedTarkamMode()).toBe('rusuh');
    setSelectedTarkamArenaId('kampung');
    setSelectedTarkamMode('tim');
  });

  it('auto-assigns alternating red/blue teams and supports magnetic dribble, kick, super kick, and header', () => {
    const state = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'kampung', seed: 101 });
    expect(state.players.map((p) => p.team)).toEqual(['red', 'blue', 'red', 'blue']);

    const p1 = state.players[0]!;
    const ball = state.balls[0]!;
    // Move ball on ground right in front of p1
    p1.x = -1.0;
    p1.z = 0;
    p1.facingX = 1;
    p1.facingZ = 0;
    ball.x = -0.2;
    ball.y = ball.radius;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;

    expect(getTarkamPrimaryMode(state, p1.id)).toBe('kick');

    // Magnetic dribble follows player when moving
    setTarkamPlayerStick(state, p1.id, 1, 0);
    const events: TarkamSimEvent[] = [];
    for (let i = 0; i < 5; i += 1) {
      stepTarkamBola(state, FIXED_DT, events);
    }
    expect(ball.lastTouchPlayerId).toBe(p1.id);
    expect(ball.vx).toBeGreaterThan(0);

    // Normal kick
    p1.actionCooldown = 0;
    triggerTarkamPrimaryAction(state, p1.id, events);
    expect(events.some((e) => e.type === 'kick' && e.playerId === p1.id)).toBe(true);
    expect(ball.vx).toBeGreaterThan(10);

    // Super Kick when meter reaches 100
    ball.x = p1.x + 0.9;
    ball.y = ball.radius;
    ball.z = p1.z;
    p1.actionCooldown = 0;
    p1.superCharge = 100;
    expect(getTarkamPrimaryMode(state, p1.id)).toBe('super');
    triggerTarkamPrimaryAction(state, p1.id, events);
    expect(events.some((e) => e.type === 'super_kick' && e.playerId === p1.id)).toBe(true);
    expect(p1.superCharge).toBe(0);
    expect(p1.superKicks).toBe(1);
    expect(ball.fireTrailTimer).toBeGreaterThan(0);
    expect(ball.vx).toBeGreaterThan(20);

    // Jump & aerial header
    ball.x = p1.x + 0.8;
    ball.y = 1.9;
    ball.z = p1.z;
    expect(getTarkamSecondaryMode(state, p1.id)).toBe('header');
    triggerTarkamJumpOrHeader(state, p1.id, events);
    expect(events.some((e) => e.type === 'header' && e.playerId === p1.id)).toBe(true);
    expect(p1.headers).toBe(1);
    expect(p1.vy).toBeGreaterThan(5);
  });

  it('handles tackle stun/steal and defensive save detection', () => {
    const state = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'kampung', seed: 202 });
    const redP = state.players[0]!; // red
    const blueP = state.players[1]!; // blue
    const ball = state.balls[0]!;

    // Place red & blue close together, ball near blue, far enough from red so red chooses tackle
    redP.x = -3.0;
    redP.z = 0;
    blueP.x = -1.6;
    blueP.z = 0;
    ball.x = -0.4;
    ball.y = ball.radius;
    ball.z = 0;
    ball.lastTouchPlayerId = blueP.id;
    ball.lastTouchTeam = 'blue';

    expect(getTarkamPrimaryMode(state, redP.id)).toBe('tackle');
    const events: TarkamSimEvent[] = [];
    triggerTarkamPrimaryAction(state, redP.id, events);
    expect(events.some((e) => e.type === 'tackle' && e.playerId === redP.id && e.victimId === blueP.id)).toBe(true);
    expect(blueP.stunTimer).toBeGreaterThan(0.5);
    expect(redP.tackles).toBe(1);
    expect(ball.lastTouchPlayerId).toBe(redP.id);

    // Save detection: blue blasts shot toward red's left goal, red intercepts inside defensive third
    const keeper = state.players[2]!; // red
    keeper.x = -9.2;
    keeper.z = 0;
    keeper.facingX = 1;
    keeper.facingZ = 0;
    keeper.actionCooldown = 0;
    ball.x = -8.4;
    ball.y = ball.radius;
    ball.z = 0.2;
    ball.vx = -14;
    ball.vz = 0;
    ball.lastTouchPlayerId = blueP.id;
    ball.lastTouchTeam = 'blue';
    ball.dribbleLockTimer = 0;

    triggerTarkamPrimaryAction(state, keeper.id, events);
    expect(keeper.saves).toBe(1);
    expect(events.some((e) => e.type === 'save' && e.playerId === keeper.id)).toBe(true);
  });

  it('scores goals with assist credit, triggers celebration, resets kickoff, and supports Golden Goal overtime', () => {
    const state = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'kampung', seed: 303 });
    const red1 = state.players[0]!;
    const red2 = state.players[2]!;
    const ball = state.balls[0]!;

    // Set up previous touch by red1 (assist) and current touch by red2 (scorer) into right goal
    ball.prevTouchPlayerId = red1.id;
    ball.prevTouchTeam = 'red';
    ball.lastTouchPlayerId = red2.id;
    ball.lastTouchTeam = 'red';
    ball.x = state.config.fieldHalfWidth + 0.1;
    ball.y = 0.8;
    ball.z = 0;
    ball.vx = 18;
    ball.vy = 0;
    ball.vz = 0;

    const events: TarkamSimEvent[] = [];
    stepTarkamBola(state, FIXED_DT, events);

    expect(state.redScore).toBe(1);
    expect(red2.goals).toBe(1);
    expect(red1.assists).toBe(1);
    expect(state.goalCelebrationTimer).toBeGreaterThan(1.5);
    expect(events.some((e) => e.type === 'goal' && e.scoringTeam === 'red' && e.assistId === red1.id)).toBe(true);

    // Step through celebration -> should reset for kickoff
    for (let i = 0; i < 150; i += 1) {
      stepTarkamBola(state, FIXED_DT, events);
    }
    expect(state.goalCelebrationTimer).toBe(0);
    expect(Math.abs(state.balls[0]!.x)).toBeLessThan(0.5);

    // Tie score and expire regulation clock -> Golden Goal overtime!
    state.blueScore = 1;
    state.timeRemaining = 0.01;
    stepTarkamBola(state, FIXED_DT, events);
    expect(state.overtime).toBe(true);
    expect(state.finished).toBe(false);

    // Blue scores Golden Goal into left goal
    const blue1 = state.players[1]!;
    const b2 = state.balls[0]!;
    b2.lastTouchPlayerId = blue1.id;
    b2.lastTouchTeam = 'blue';
    b2.x = -state.config.fieldHalfWidth - 0.1;
    b2.y = 0.8;
    b2.z = 0;
    b2.vx = -18;
    stepTarkamBola(state, FIXED_DT, events);
    expect(state.isGoldenGoal).toBe(true);
    expect(state.blueScore).toBe(2);

    // Finish celebration -> match ends with Blue winning!
    for (let i = 0; i < 150; i += 1) {
      stepTarkamBola(state, FIXED_DT, events);
      if (state.finished) break;
    }
    expect(state.finished).toBe(true);
    const results = computeTarkamResults(state);
    // Blue team players (p2, p4) ranked above Red team players (p1, p3)
    const topTwoIds = results.slice(0, 2).map((r) => r.playerId).sort();
    expect(topTwoIds).toEqual(['p2', 'p4']);

    const summary = buildTarkamSummary(state);
    expect(summary.winnerTeam).toBe('blue');
    expect(summary.isGoldenGoal).toBe(true);
    expect(summary.redScore).toBe(1);
    expect(summary.blueScore).toBe(2);
    expect(summary.awards.length).toBeGreaterThan(0);
  });

  it('spawns Fire Ball (2x goals) and Bomb Ball (explodes) in Rusuh mode', () => {
    const state = createTarkamBolaState(MOCK_PLAYERS, {
      arenaId: 'kampung',
      mode: 'rusuh',
      seed: 404,
    });
    const events: TarkamSimEvent[] = [];

    // Advance until first extra ball (fire) spawns
    state.rusuhSpawnTimer = 0.01;
    stepTarkamBola(state, FIXED_DT, events);
    expect(state.balls.length).toBe(2);
    const fireBall = state.balls.find((b) => b.kind === 'fire');
    expect(fireBall).toBeDefined();

    // Score fire ball -> +2 goals!
    fireBall!.lastTouchPlayerId = 'p1';
    fireBall!.lastTouchTeam = 'red';
    fireBall!.x = state.config.fieldHalfWidth + 0.1;
    fireBall!.y = 0.7;
    fireBall!.z = 0;
    fireBall!.vx = 18;
    stepTarkamBola(state, FIXED_DT, events);
    expect(state.redScore).toBe(2);

    // Finish celebration & spawn second extra ball (bomb)
    for (let i = 0; i < 145; i += 1) {
      stepTarkamBola(state, FIXED_DT, events);
    }
    state.rusuhSpawnTimer = 0.01;
    stepTarkamBola(state, FIXED_DT, events);
    const bombBall = state.balls.find((b) => b.kind === 'bomb');
    expect(bombBall).toBeDefined();

    // Position player nearby and detonate bomb
    const victim = state.players[0]!;
    victim.x = bombBall!.x + 1.2;
    victim.z = bombBall!.z;
    bombBall!.fuseLeft = 0.01;
    stepTarkamBola(state, FIXED_DT, events);
    expect(events.some((e) => e.type === 'bomb_boom')).toBe(true);
    expect(victim.stunTimer).toBeGreaterThan(0);
    expect(state.balls.some((b) => b.kind === 'bomb')).toBe(false);
  });

  it('activates distinct arena hazards across Pantai, Atap, and Es stadiums', () => {
    // Pantai: sand trampoline + beach-ball bumper
    const pantai = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'pantai', seed: 505 });
    const pEvents: TarkamSimEvent[] = [];
    const tramp = pantai.arena.trampolines[0]!;
    pantai.players[0]!.x = tramp.x;
    pantai.players[0]!.z = tramp.z;
    stepTarkamBola(pantai, FIXED_DT, pEvents);
    expect(pantai.players[0]!.vy).toBeGreaterThan(10);

    const bumper = pantai.arena.bumpers[0]!;
    const pBall = pantai.balls[0]!;
    pBall.x = bumper.x + bumper.radius + pBall.radius - 0.15;
    pBall.z = bumper.z;
    pBall.y = pBall.radius;
    pBall.vx = -6;
    pBall.vz = 0;
    stepTarkamBola(pantai, FIXED_DT, pEvents);
    expect(pBall.vx).toBeGreaterThan(8);

    // Atap: speed strip boosts horizontal velocity & electric walls rebound faster
    const atap = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'atap', seed: 606 });
    const aEvents: TarkamSimEvent[] = [];
    const strip = atap.arena.speedStrips[0]!;
    atap.players[0]!.x = strip.x;
    atap.players[0]!.z = strip.z;
    atap.players[0]!.facingX = 1;
    atap.players[0]!.vx = 3;
    stepTarkamBola(atap, FIXED_DT, aEvents);
    expect(atap.players[0]!.vx).toBeGreaterThan(10);

    const aBall = atap.balls[0]!;
    aBall.x = 0;
    aBall.z = atap.config.fieldHalfDepth - aBall.radius + 0.05;
    aBall.y = aBall.radius;
    aBall.vz = 10;
    stepTarkamBola(atap, FIXED_DT, aEvents);
    expect(aBall.vz).toBeLessThan(-10);

    // Es: low friction preserves glide & rotating pylon rotates and deflects
    const es = createTarkamBolaState(MOCK_PLAYERS, { arenaId: 'es', seed: 707 });
    const eEvents: TarkamSimEvent[] = [];
    const startAngle = es.pylonAngle;
    const eBall = es.balls[0]!;
    eBall.x = 1.1;
    eBall.z = 0;
    eBall.y = eBall.radius;
    eBall.vx = -4;
    stepTarkamBola(es, FIXED_DT, eEvents);
    expect(es.pylonAngle).toBeGreaterThan(startAngle);
    expect(eEvents.some((e) => e.type === 'bounce')).toBe(true);
  });

  it('completes a full TarkamBolaGame lifecycle without DOM errors and emits formatted HUD state', () => {
    const game = new TarkamBolaGame(
      { countdownSec: 0.15, matchDurationSec: 2.5, overtimeMaxSec: 1.5 },
      'kampung',
      'tim',
    );
    let finalResults: GameResult[] | null = null;
    const feedbacks: HostFeedbackPayload[] = [];

    game.mount(null as unknown as HTMLElement, {
      sendFeedback: (payload) => feedbacks.push(payload),
      playSfx: () => {},
      isReduceMotion: () => false,
      onGameComplete: (res) => {
        finalResults = res;
      },
    });

    game.start(MOCK_PLAYERS);
    for (let i = 0; i < 140; i += 1) {
      game.onInput('p1', { type: 'joystick', x: 0.8, y: 0, angle: 0, force: 0.8 });
      if (i === 20) {
        game.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
      }
      if (i === 30) {
        game.onInput('p2', { type: 'button', buttonId: 'b', pressed: true });
      }
      game.update(0.05);
    }

    expect(finalResults).not.toBeNull();
    expect(finalResults!.length).toBe(4);
    expect(getLastTarkamBolaSummary()).not.toBeNull();

    const arenaStates = feedbacks.filter((f) => f.type === 'arena:state');
    expect(arenaStates.length).toBeGreaterThan(0);
    const sample = arenaStates[0]!;
    if (sample.type === 'arena:state') {
      const parts = (sample.lastEvent ?? '').split('|');
      expect(parts.length).toBe(6);
      expect(['super', 'kick', 'tackle', 'sprint', 'cooldown']).toContain(parts[1]);
      expect(['header', 'jump', 'air']).toContain(parts[2]);
      expect(['red', 'blue']).toContain(parts[3]);
      expect(Number.isFinite(Number(parts[4]))).toBe(true);
      expect(parts[5]).toMatch(/^\d+-\d+$/);
    }

    game.end();
  });
});
