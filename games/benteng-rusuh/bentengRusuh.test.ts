import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { BENTENG_STAGES } from './levels';
import {
  FIXED_DT,
  buildBentengSummary,
  computeBentengResults,
  createBentengRusuhState,
  setBentengPlayerStick,
  stepBentengRusuh,
  triggerBentengJumpOrDive,
  triggerBentengShoveOrSmash,
  type BentengSimEvent,
} from './simulation';

function makePlayers(count = 3): PlayerPublic[] {
  const names = ['Budi', 'Siti', 'Joko', 'Rina'];
  const colors = ['#FF6B4A', '#FFD23F', '#4CC9F0', '#2EC4B6'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `P${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: Date.now(),
  }));
}

describe('Benteng Rusuh 3D simulation', () => {
  it('initializes all 4 themed stages with distinct obstacles and checkpoints', () => {
    const players = makePlayers(4);
    for (const stage of BENTENG_STAGES) {
      const state = createBentengRusuhState(players, {
        stageId: stage.id,
        mode: 'estafet',
        seed: 20261215,
      });
      expect(state.players).toHaveLength(4);
      expect(state.stage.checkpoints.length).toBeGreaterThanOrEqual(2);
      expect(state.doors.length).toBeGreaterThan(0);
      expect(state.sweepers.length).toBeGreaterThan(0);
    }

    const wipeout = createBentengRusuhState(players, {
      stageId: 'wipeout',
      mode: 'estafet',
      seed: 101,
    });
    expect(wipeout.bounceBalls.length).toBeGreaterThanOrEqual(5);

    const kawah = createBentengRusuhState(players, {
      stageId: 'kawah',
      mode: 'estafet',
      seed: 102,
    });
    expect(kawah.boulders.length).toBeGreaterThanOrEqual(3);

    const salju = createBentengRusuhState(players, {
      stageId: 'salju',
      mode: 'estafet',
      seed: 103,
    });
    expect(salju.windZones.length).toBeGreaterThanOrEqual(1);
    expect(salju.stage.friction).toBeLessThan(0.6);
  });

  it('supports active 3D jump, mid-air Terjang Dive, and opponent shove knockouts', () => {
    const state = createBentengRusuhState(makePlayers(2), {
      stageId: 'takeshi',
      mode: 'estafet',
      seed: 42,
    });
    const events: BentengSimEvent[] = [];
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // Jump + mid-air Dive forward (stickY = -1 pushes forward +Z)
    setBentengPlayerStick(state, p1.id, 0, -1);
    triggerBentengJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'jump' && e.playerId === p1.id)).toBe(true);
    expect(p1.vy).toBeGreaterThan(8);

    stepBentengRusuh(state, FIXED_DT, events);
    triggerBentengJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'dive' && e.playerId === p1.id)).toBe(true);
    expect(p1.diveUsed).toBe(true);
    expect(p1.vz).toBeGreaterThan(8);

    // Position p2 near edge of start deck and shove them into the mud pond!
    p1.x = 3.8;
    p1.y = 0;
    p1.z = 4.5;
    p1.grounded = true;
    p1.diveTimer = 0;
    p1.stunTimer = 0;

    p2.x = 4.9;
    p2.y = 0;
    p2.z = 4.5;
    p2.grounded = true;

    triggerBentengShoveOrSmash(state, p1.id, events);
    expect(events.some((e) => e.type === 'shove' && e.targetId === p2.id)).toBe(true);
    expect(p1.shovesLanded).toBe(1);
    expect(p2.vx).toBeGreaterThan(8);

    // Step until p2 falls into the mud pond and credits p1!
    for (let i = 0; i < 120; i += 1) {
      stepBentengRusuh(state, FIXED_DT, events);
    }
    const splashEvt = events.find((e) => e.type === 'splash' && e.playerId === p2.id);
    expect(splashEvt).toBeDefined();
    expect(p1.shoveKnockouts).toBeGreaterThanOrEqual(1);
    expect(p2.splashes).toBeGreaterThanOrEqual(1);
  });

  it('sinks fake stepping stones and launches players off Wipeout Big Red Balls', () => {
    const takeshi = createBentengRusuhState(makePlayers(2), {
      stageId: 'takeshi',
      mode: 'estafet',
      seed: 77,
    });
    const fakeStone = takeshi.stones.find((s) => s.fake)!;
    const p1 = takeshi.players[0]!;
    p1.x = fakeStone.x;
    p1.z = fakeStone.z;
    p1.y = fakeStone.y + 0.08;
    p1.vy = -1;

    const events: BentengSimEvent[] = [];
    for (let i = 0; i < 30; i += 1) {
      stepBentengRusuh(takeshi, FIXED_DT, events);
    }
    expect(fakeStone.state).toBe('sunk');
    expect(events.some((e) => e.type === 'stone_sink' && e.stoneId === fakeStone.id)).toBe(true);

    // Wipeout Big Red Bounce Ball test
    const wipeout = createBentengRusuhState(makePlayers(2), {
      stageId: 'wipeout',
      mode: 'estafet',
      seed: 88,
    });
    const ball = wipeout.bounceBalls[0]!;
    const wp1 = wipeout.players[0]!;
    wp1.x = ball.x;
    wp1.z = ball.z;
    wp1.y = ball.y + ball.radius * 0.85;
    wp1.vy = -2;
    const wEvents: BentengSimEvent[] = [];
    stepBentengRusuh(wipeout, FIXED_DT, wEvents);
    expect(wEvents.some((e) => e.type === 'bounce_ball' && e.ballId === ball.id)).toBe(true);
    expect(wp1.vy).toBeGreaterThan(10);
    expect(wp1.ballBounces).toBe(1);
    expect(ball.squashTimer).toBeGreaterThan(0);
  });

  it('handles Door Dash breakable vs locked doors and sweeper knockback', () => {
    const state = createBentengRusuhState(makePlayers(2), {
      stageId: 'takeshi',
      mode: 'estafet',
      seed: 99,
    });
    const breakableDoor = state.doors.find((d) => d.breakable)!;
    const lockedDoor = state.doors.find((d) => !d.breakable)!;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // P1 smashes breakable door with Button B
    p1.x = breakableDoor.x;
    p1.y = breakableDoor.y;
    p1.z = breakableDoor.z - 1.2;
    p1.grounded = true;
    const events: BentengSimEvent[] = [];
    triggerBentengShoveOrSmash(state, p1.id, events);
    expect(breakableDoor.broken).toBe(true);
    expect(p1.doorsBroken).toBe(1);
    expect(events.some((e) => e.type === 'door_break' && e.doorId === breakableDoor.id)).toBe(true);

    // P2 hits locked door and bonks back
    p2.x = lockedDoor.x;
    p2.y = lockedDoor.y;
    p2.z = lockedDoor.z - 1.1;
    p2.grounded = true;
    triggerBentengShoveOrSmash(state, p2.id, events);
    expect(lockedDoor.broken).toBe(false);
    expect(p2.doorBonks).toBe(1);
    expect(p2.stunTimer).toBeGreaterThan(0);
    expect(events.some((e) => e.type === 'door_bonk' && e.doorId === lockedDoor.id)).toBe(true);
  });

  it('tracks elimination lives in Gugur mode, finish ranking, and podium summary awards', () => {
    const state = createBentengRusuhState(makePlayers(2), {
      stageId: 'takeshi',
      mode: 'gugur',
      seed: 555,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    expect(p1.lives).toBe(3);

    // Force p1 across finish gate
    p1.x = 0;
    p1.y = state.stage.finishY;
    p1.z = state.stage.finishZ + 0.5;
    p1.doorsBroken = 2;

    // Drop p2 into mud pond 3 times until eliminated
    const events: BentengSimEvent[] = [];
    stepBentengRusuh(state, FIXED_DT, events);
    expect(p1.finished).toBe(true);
    expect(p1.finishRank).toBe(1);

    for (let drop = 0; drop < 3; drop += 1) {
      p2.respawnTimer = 0;
      p2.y = state.config.splashKillY - 0.2;
      stepBentengRusuh(state, FIXED_DT, events);
    }
    expect(p2.alive).toBe(false);
    expect(state.finished).toBe(true);

    const results = computeBentengResults(state);
    expect(results[0]?.playerId).toBe(p1.id);
    expect(results[0]?.rank).toBe(1);

    const summary = buildBentengSummary(state);
    expect(summary.stageName).toBe('Istana Lumpur Takeshi');
    expect(summary.finishersCount).toBe(1);
    expect(summary.awards.length).toBeGreaterThanOrEqual(2);
    expect(summary.awards[0]?.title).toBe('Raja Benteng');
  });
});
