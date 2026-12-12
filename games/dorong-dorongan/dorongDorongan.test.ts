import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, PlayerPublic } from '@ramean/shared';
import {
  DORONG_ARENAS,
  DORONG_CONFIG,
  DORONG_MODES,
  DorongDoronganGame,
  getDorongArena,
  getLastDorongSummary,
  getSelectedDorongArenaId,
  getSelectedDorongMode,
  setSelectedDorongArenaId,
  setSelectedDorongMode,
} from './index';
import {
  BLOB_RADIUS,
  FIXED_DT,
  PUSH_COOLDOWN_SEC,
  buildDorongSummary,
  computeArenaResults,
  createArenaState,
  getAliveCount,
  hasGroundSupport,
  setPlayerPushHold,
  setPlayerStick,
  stepArenaPhysics,
  triggerPlayerJumpOrSlam,
  triggerPlayerPush,
} from './physics';

const PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Udin', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#FFD23F', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Bimo', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
];

describe('Dorong-dorongan 3D Arena Config & Levels', () => {
  it('defines 4 distinct progressive 3D arenas and 2 game modes', () => {
    expect(DORONG_ARENAS.map((a) => a.id)).toEqual([
      'pulau_awan',
      'gletser_licin',
      'palang_putar',
      'kawah_trampolin',
    ]);

    expect(getDorongArena('pulau_awan').wind.enabled).toBe(true);
    expect(getDorongArena('gletser_licin').drag).toBeLessThan(getDorongArena('pulau_awan').drag);
    expect(getDorongArena('gletser_licin').bumpers.length).toBeGreaterThanOrEqual(4);
    expect(getDorongArena('gletser_licin').iceSliders.enabled).toBe(true);
    expect(getDorongArena('palang_putar').sweepers).toHaveLength(2);
    expect(getDorongArena('kawah_trampolin').trampolines).toHaveLength(4);
    expect(getDorongArena('kawah_trampolin').bombs.enabled).toBe(true);

    expect(DORONG_MODES['last-standing'].durationSec).toBe(90);
    expect(DORONG_MODES['ko-mania'].durationSec).toBe(75);
  });

  it('safely returns default arena and mode in headless environment', () => {
    setSelectedDorongArenaId('palang_putar');
    setSelectedDorongMode('ko-mania');
    expect(typeof getSelectedDorongArenaId()).toBe('string');
    expect(typeof getSelectedDorongMode()).toBe('string');
  });
});

describe('Dorong-dorongan 3D Physics', () => {
  it('separates 3D blob-blob collisions elastically', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'pulau_awan', seed: 42 });
    const a = state.blobs[0]!;
    const b = state.blobs[1]!;

    a.x = -0.4;
    a.z = 0;
    a.vx = 5;
    b.x = 0.4;
    b.z = 0;
    b.vx = -5;

    stepArenaPhysics(state, FIXED_DT);

    expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeGreaterThanOrEqual(BLOB_RADIUS * 2 - 0.05);
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('supports tap push vs hold-to-charge Super Push with stronger 3D knockback', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'pulau_awan', seed: 99 });
    const pusher = state.blobs[0]!;
    const target = state.blobs[1]!;

    pusher.x = 0;
    pusher.z = 0;
    setPlayerStick(state, pusher.id, 1, 0);
    target.x = 1.8;
    target.z = 0;

    // 1. Quick tap push
    const tap = triggerPlayerPush(state, pusher.id, 0);
    expect(tap.triggered).toBe(true);
    expect(tap.isSuper).toBe(false);
    expect(tap.hits).toHaveLength(1);
    const tapVx = target.vx;
    expect(tapVx).toBeGreaterThan(10);
    expect(pusher.pushCooldown).toBeCloseTo(PUSH_COOLDOWN_SEC, 2);

    // Blocked during cooldown
    expect(triggerPlayerPush(state, pusher.id, 0).triggered).toBe(false);

    // Reset positions and advance past cooldown
    for (let i = 0; i < Math.ceil((PUSH_COOLDOWN_SEC + 0.1) / FIXED_DT); i += 1) {
      stepArenaPhysics(state, FIXED_DT);
    }
    pusher.x = 0;
    pusher.z = 0;
    pusher.vx = 0;
    pusher.vz = 0;
    target.x = 2.4;
    target.y = 0;
    target.z = 0;
    target.vx = 0;
    target.vy = 0;
    target.vz = 0;
    target.grounded = true;
    setPlayerStick(state, pusher.id, 1, 0);

    // 2. Hold A for 0.75s then release -> SUPER PUSH!
    setPlayerPushHold(state, pusher.id, true);
    expect(pusher.isChargingPush).toBe(true);
    for (let i = 0; i < Math.ceil(0.75 / FIXED_DT); i += 1) {
      stepArenaPhysics(state, FIXED_DT);
    }
    const superRes = setPlayerPushHold(state, pusher.id, false);
    expect(superRes.triggered).toBe(true);
    expect(superRes.isSuper).toBe(true);
    expect(superRes.hits).toHaveLength(1);
    expect(target.vx).toBeGreaterThan(tapVx * 1.25);
    expect(target.vy).toBeGreaterThan(6);
    expect(pusher.superPushes).toBe(1);
  });

  it('performs 3D jump on B and Ground Slam shockwave when pressing B mid-air', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'pulau_awan', seed: 7 });
    const jumper = state.blobs[0]!;
    const enemy = state.blobs[1]!;

    jumper.x = 0;
    jumper.z = 0;
    enemy.x = 2.1;
    enemy.z = 0;

    // Press B on ground -> 3D Jump
    const jumpRes = triggerPlayerJumpOrSlam(state, jumper.id);
    expect(jumpRes.action).toBe('jump');
    expect(jumper.vy).toBeCloseTo(DORONG_CONFIG.jumpVy, 1);
    expect(jumper.grounded).toBe(false);

    // Step upward to mid-air
    for (let i = 0; i < 10; i += 1) {
      stepArenaPhysics(state, FIXED_DT);
    }
    expect(jumper.y).toBeGreaterThan(1.0);

    // Press B again mid-air -> Ground Slam!
    const slamRes = triggerPlayerJumpOrSlam(state, jumper.id);
    expect(slamRes.action).toBe('slam');
    expect(jumper.isSlamming).toBe(true);
    expect(jumper.vy).toBeLessThan(-20);

    // Step until slam lands and knocks back nearby enemy
    let slamLanded = false;
    for (let i = 0; i < 30; i += 1) {
      const step = stepArenaPhysics(state, FIXED_DT);
      if (step.events.some((e) => e.type === 'slam_land')) {
        slamLanded = true;
        break;
      }
    }
    expect(slamLanded).toBe(true);
    expect(jumper.grounded).toBe(true);
    expect(enemy.vx).toBeGreaterThan(8);
    expect(enemy.vy).toBeGreaterThan(5);
    expect(jumper.slams).toBe(1);
    expect(jumper.slamHits).toBe(1);
  });

  it('transitions outer hex tiles solid -> warning -> fallen and eliminates falling players', () => {
    const state = createArenaState(PLAYERS, { arenaId: 'pulau_awan', seed: 11 });
    expect(state.tiles.every((t) => t.state === 'solid')).toBe(true);

    // Step past collapseStartSec + warning duration
    for (let i = 0; i < Math.ceil(9.5 / FIXED_DT); i += 1) {
      stepArenaPhysics(state, FIXED_DT);
    }
    const fallenCount = state.tiles.filter((t) => t.state === 'fallen').length;
    expect(fallenCount).toBeGreaterThan(0);

    // Push p2 off edge and verify KO credit to p1
    const p1 = state.blobs[0]!;
    const p2 = state.blobs[1]!;
    p1.x = 7.2;
    p1.y = 0;
    p1.z = 0;
    p2.x = 9.0;
    p2.y = 0;
    p2.z = 0;
    setPlayerStick(state, p1.id, 1, 0);

    const push = triggerPlayerPush(state, p1.id, 0.9);
    expect(push.hits).toHaveLength(1);

    let eliminated = false;
    for (let i = 0; i < 180; i += 1) {
      const res = stepArenaPhysics(state, FIXED_DT);
      if (res.eliminations.some((e) => e.playerId === p2.id)) {
        eliminated = true;
        break;
      }
    }

    expect(eliminated).toBe(true);
    expect(p2.alive).toBe(false);
    expect(p1.knockouts).toBe(1);
    expect(state.firstEliminatedId).toBe(p2.id);
    expect(hasGroundSupport(state, 30, 30)).toBe(false);
  });

  it('collides grounded players with 3D rotating sweeper bars, while jumping clears them', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'palang_putar', seed: 12 });
    const groundBlob = state.blobs[0]!;
    const jumpBlob = state.blobs[1]!;

    // Align sweeper 0 along +X axis
    state.sweepers[0]!.angle = 0;
    groundBlob.x = 4.0;
    groundBlob.y = 0;
    groundBlob.z = 0.05;
    groundBlob.vx = 0;
    groundBlob.vz = 0;

    // Place jumpBlob high in mid-air right above the bar!
    jumpBlob.x = -4.0;
    jumpBlob.y = 1.65;
    jumpBlob.z = 0.05;
    jumpBlob.grounded = false;
    jumpBlob.vx = 0;
    jumpBlob.vz = 0;

    const step = stepArenaPhysics(state, FIXED_DT);
    const sweeperHits = step.events.filter((e) => e.type === 'sweeper_hit');
    expect(sweeperHits.some((e) => e.playerId === groundBlob.id)).toBe(true);
    expect(sweeperHits.some((e) => e.playerId === jumpBlob.id)).toBe(false);
    expect(Math.hypot(groundBlob.vx, groundBlob.vz)).toBeGreaterThan(10);
  });

  it('launches players upward on Kawah Trampolin 3D trampolines and handles falling bombs', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'kawah_trampolin', seed: 55 });
    const p1 = state.blobs[0]!;
    const tr = state.trampolines[0]!;

    p1.x = tr.x;
    p1.y = 0;
    p1.z = tr.z;
    p1.vy = 0;

    const step = stepArenaPhysics(state, FIXED_DT);
    expect(step.events.some((e) => e.type === 'trampoline' && e.playerId === p1.id)).toBe(true);
    expect(p1.vy).toBeGreaterThan(14);
    expect(p1.grounded).toBe(false);

    // Advance enough for a bomb to spawn and explode
    let bombExploded = false;
    for (let i = 0; i < Math.ceil(7.5 / FIXED_DT); i += 1) {
      const s = stepArenaPhysics(state, FIXED_DT);
      if (s.events.some((e) => e.type === 'bomb_explode')) {
        bombExploded = true;
        break;
      }
    }
    expect(bombExploded).toBe(true);
  });

  it('bounces players off Gletser Licin ice bumpers with slippery low-friction glide', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), { arenaId: 'gletser_licin', seed: 21 });
    const p1 = state.blobs[0]!;
    const bmp = state.bumpers[0]!;

    p1.x = bmp.x + bmp.radius + 0.2;
    p1.z = bmp.z;
    p1.y = 0;

    const step = stepArenaPhysics(state, FIXED_DT);
    expect(step.events.some((e) => e.type === 'bumper' && e.playerId === p1.id)).toBe(true);
    expect(p1.vx).toBeGreaterThan(12);
  });

  it('respawns eliminated players with shield in KO Mania mode and scores KOs', () => {
    const state = createArenaState(PLAYERS.slice(0, 2), {
      arenaId: 'pulau_awan',
      mode: 'ko-mania',
      seed: 33,
    });
    const p1 = state.blobs[0]!;
    const p2 = state.blobs[1]!;

    // Credit p1 as last hitter and drop p2 into void
    p2.lastHitBy = p1.id;
    p2.lastHitAt = 0;
    p2.x = 20;
    p2.y = -5;
    p2.z = 0;
    p2.grounded = false;

    const koStep = stepArenaPhysics(state, FIXED_DT);
    expect(koStep.eliminations).toHaveLength(1);
    expect(koStep.eliminations[0]!.willRespawn).toBe(true);
    expect(p2.alive).toBe(false);
    expect(p1.knockouts).toBe(1);

    // Advance past respawnDelaySec
    let respawned = false;
    for (let i = 0; i < Math.ceil((DORONG_CONFIG.respawnDelaySec + 0.2) / FIXED_DT); i += 1) {
      const s = stepArenaPhysics(state, FIXED_DT);
      if (s.events.some((e) => e.type === 'respawn' && e.playerId === p2.id)) {
        respawned = true;
        break;
      }
    }
    expect(respawned).toBe(true);
    expect(p2.alive).toBe(true);
    expect(p2.shieldTimer).toBeGreaterThan(0);

    const results = computeArenaResults(state);
    expect(results[0]!.playerId).toBe(p1.id);
    const summary = buildDorongSummary(state, results);
    expect(summary.rajaPanggung?.playerId).toBe(p1.id);
    expect(summary.tukangBanting?.playerId).toBe(p1.id);
    expect(summary.korbanPertama?.playerId).toBe(p2.id);
  });

  it('runs DorongDoronganGame end-to-end with joystick+2buttons, legacy push alias, replay, and summary', () => {
    const game = new DorongDoronganGame({}, 'pulau_awan', 'last-standing');
    expect(game.meta.id).toBe('dorong-dorongan');
    expect(game.meta.controllerType).toBe('joystick+2buttons');
    expect(game.meta.badge).toBe('💥 3D Knockout');
    expect(game.meta.accentColor).toBe('#FF6B4A');
    expect(game.meta.minPlayers).toBe(2);
    expect(game.meta.maxPlayers).toBe(8);

    const onGameComplete = vi.fn();
    const hooks: GameHostHooks = {
      sendFeedback: vi.fn(),
      playSfx: vi.fn(),
      isReduceMotion: () => false,
      onGameComplete,
    };

    // Mount safely with null container (headless node test)
    game.mount(null as unknown as HTMLElement, hooks);
    game.start(PLAYERS.slice(0, 2));

    // Advance past 3s countdown
    for (let i = 0; i < 40; i += 1) {
      game.update(0.08);
    }

    // Exercise backward-compatible 'push' alias & 'b' jump
    game.onInput('p1', { type: 'button', buttonId: 'push', pressed: true });
    game.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });

    // Steer p2 outward off the island until eliminated & replay finishes
    game.onInput('p2', { type: 'joystick', x: 1, y: 0, angle: 0, force: 1 });
    for (let i = 0; i < 500 && onGameComplete.mock.calls.length === 0; i += 1) {
      game.update(1 / 30);
    }

    expect(onGameComplete).toHaveBeenCalledTimes(1);
    const results = game.getResults();
    expect(results).toHaveLength(2);
    expect(results[0]!.playerId).toBe('p1');
    expect(results[0]!.rank).toBe(1);
    expect(results[1]!.playerId).toBe('p2');

    const summary = getLastDorongSummary();
    expect(summary).not.toBeNull();
    expect(summary!.arenaId).toBe('pulau_awan');
    expect(summary!.rajaPanggung?.playerId).toBe('p1');
    expect(summary!.korbanPertama?.playerId).toBe('p2');
    expect(getAliveCount).toBeDefined();

    game.end();
  });
});
