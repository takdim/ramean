import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import {
  ARENA_MIN_RADIUS,
  ARENA_START_RADIUS,
  BLOB_RADIUS,
  FIXED_DT,
  MATCH_DURATION_SEC,
  PUSH_COOLDOWN_SEC,
  computeArenaRadius,
  computeArenaResults,
  createArenaState,
  getAliveCount,
  setPlayerStick,
  stepArenaPhysics,
  triggerPlayerPush,
} from './physics';

const PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Udin', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#FFD23F', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Bimo', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
];

describe('Dorong-dorongan physics', () => {
  it('shrinks arena linearly after grace period down to min radius at 90s', () => {
    expect(computeArenaRadius(0)).toBe(ARENA_START_RADIUS);
    expect(computeArenaRadius(5)).toBe(ARENA_START_RADIUS);
    expect(computeArenaRadius(47.5)).toBeCloseTo((ARENA_START_RADIUS + ARENA_MIN_RADIUS) / 2, 1);
    expect(computeArenaRadius(MATCH_DURATION_SEC)).toBe(ARENA_MIN_RADIUS);
  });

  it('moves blobs from joystick input and separates circle-circle collisions', () => {
    const state = createArenaState(PLAYERS.slice(0, 2));
    const a = state.blobs[0]!;
    const b = state.blobs[1]!;

    // Place overlapping horizontally and moving toward each other
    a.x = -10;
    a.y = 0;
    a.vx = 120;
    b.x = 10;
    b.y = 0;
    b.vx = -120;

    stepArenaPhysics(state, FIXED_DT);

    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(BLOB_RADIUS * 2 - 1);
    // Elastic rebound flips velocities
    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
  });

  it('applies knockback on push and enforces push cooldown', () => {
    const state = createArenaState(PLAYERS.slice(0, 2));
    const pusher = state.blobs[0]!;
    const target = state.blobs[1]!;

    pusher.x = 0;
    pusher.y = 0;
    setPlayerStick(state, pusher.id, 1, 0); // face right
    target.x = 60;
    target.y = 0;

    const first = triggerPlayerPush(state, pusher.id);
    expect(first.triggered).toBe(true);
    expect(first.hits).toHaveLength(1);
    expect(target.vx).toBeGreaterThan(500);
    expect(pusher.pushCooldown).toBeCloseTo(PUSH_COOLDOWN_SEC, 2);

    // Immediate second push is blocked by cooldown
    const blocked = triggerPlayerPush(state, pusher.id);
    expect(blocked.triggered).toBe(false);

    // Advance past cooldown -> allowed again
    for (let i = 0; i < Math.ceil((PUSH_COOLDOWN_SEC + 0.1) / FIXED_DT); i += 1) {
      stepArenaPhysics(state, FIXED_DT);
    }
    const readyAgain = triggerPlayerPush(state, pusher.id);
    expect(readyAgain.triggered).toBe(true);
  });

  it('eliminates pushed blob off the island, awards KO credit, and ranks last survivor #1', () => {
    const state = createArenaState(PLAYERS);
    const p1 = state.blobs[0]!;
    const p2 = state.blobs[1]!;
    const p3 = state.blobs[2]!;

    // Position p1 safely at center, p2 near edge about to get shoved out by p1
    p1.x = ARENA_START_RADIUS - 85;
    p1.y = 0;
    setPlayerStick(state, p1.id, 1, 0);
    p2.x = ARENA_START_RADIUS - 25;
    p2.y = 0;

    // Position p3 safely at center
    p3.x = 0;
    p3.y = 0;

    const push = triggerPlayerPush(state, p1.id);
    expect(push.hits).toHaveLength(1);

    // Step until p2 falls out
    let p2Eliminated = false;
    for (let i = 0; i < 60; i += 1) {
      const ev = stepArenaPhysics(state, FIXED_DT);
      if (ev.eliminations.some((e) => e.playerId === p2.id)) {
        p2Eliminated = true;
        break;
      }
    }

    expect(p2Eliminated).toBe(true);
    expect(p2.alive).toBe(false);
    expect(p1.knockouts).toBe(1);
    expect(getAliveCount(state)).toBe(2);

    // Also push p3 out later so p1 is last survivor
    p3.x = ARENA_START_RADIUS + 40;
    stepArenaPhysics(state, FIXED_DT);
    expect(getAliveCount(state)).toBe(1);

    const results = computeArenaResults(state);
    expect(results[0]!.playerId).toBe(p1.id);
    expect(results[0]!.rank).toBe(1);
    expect(results[1]!.playerId).toBe(p3.id);
    expect(results[2]!.playerId).toBe(p2.id);
  });
});
