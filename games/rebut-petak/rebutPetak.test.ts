import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { getGridDimensions, REBUT_PETAK_CONFIG } from './config';
import {
  claimArea3x3Pure,
  claimTilePure,
  collectTilesAlongPath,
  computeOwnerScoresPure,
  computePetakResults,
  createPetakState,
  getTile,
  lockOwnedRadiusPure,
  recalculateScoresAndRanks,
  replayPetakMatch,
  setPetakStick,
  stepPetakSimulation,
  triggerPetakDash,
  type LoggedPetakInput,
} from './simulation';

function makePlayers(count: number): PlayerPublic[] {
  const names = ['Udin', 'Sasa', 'Bimo', 'Kiki', 'Ayu', 'Deni', 'Fajar', 'Gita'];
  const colors = [
    '#FF6B4A',
    '#4CC9F0',
    '#A6E22E',
    '#9B6BFF',
    '#FFD23F',
    '#2EC4B6',
    '#FF4D8D',
    '#FF9F1C',
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Pemain${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: 0,
  }));
}

describe('Rebut Petak deterministic simulation & pure claim logic', () => {
  it('scales grid dimensions accurately by player count (2-3: 12x8, 4-5: 14x9, 6-8: 16x10)', () => {
    expect(getGridDimensions(2)).toEqual({ cols: 12, rows: 8 });
    expect(getGridDimensions(3)).toEqual({ cols: 12, rows: 8 });
    expect(getGridDimensions(4)).toEqual({ cols: 14, rows: 9 });
    expect(getGridDimensions(5)).toEqual({ cols: 14, rows: 9 });
    expect(getGridDimensions(6)).toEqual({ cols: 16, rows: 10 });
    expect(getGridDimensions(8)).toEqual({ cols: 16, rows: 10 });
  });

  it('enforces tile lock cooldown (1.5s normal, 3s golden) and ignores re-stepping own tile', () => {
    const state = createPetakState(makePlayers(2), 101, { countdownSec: 0 });
    const tile = getTile(state.tiles, state.cols, state.rows, 5, 4)!;
    const opts = {
      inOvertime: false,
      tileLockSec: REBUT_PETAK_CONFIG.tileLockSec,
      goldenLockSec: REBUT_PETAK_CONFIG.goldenLockSec,
      tilePopDurationSec: REBUT_PETAK_CONFIG.tilePopDurationSec,
    };

    // First claim by p1 -> locks for 1.5s
    const c1 = claimTilePure(tile, 'p1', '#FF6B4A', 0, opts);
    expect(c1.claimed).toBe(true);
    expect(tile.ownerId).toBe('p1');
    expect(tile.lockTimerSec).toBe(1.5);

    // Re-stepping own tile -> no-op
    const selfStep = claimTilePure(tile, 'p1', '#FF6B4A', 0, opts);
    expect(selfStep.claimed).toBe(false);
    expect(selfStep.alreadyOwned).toBe(true);

    // Opponent p2 trying to steal during lock -> blocked!
    const blocked = claimTilePure(tile, 'p2', '#4CC9F0', 1, opts);
    expect(blocked.claimed).toBe(false);
    expect(blocked.blockedByLock).toBe(true);
    expect(tile.ownerId).toBe('p1');

    // After lock expires -> p2 can steal cleanly
    tile.lockTimerSec = 0;
    const stolen = claimTilePure(tile, 'p2', '#4CC9F0', 1, opts);
    expect(stolen.claimed).toBe(true);
    expect(stolen.previousOwnerKey).toBe('p1');
    expect(tile.ownerId).toBe('p2');

    // Golden tile locks for 3.0s and counts as 3 in score
    tile.golden = true;
    tile.lockTimerSec = 0;
    claimTilePure(tile, 'p1', '#FF6B4A', 0, opts);
    expect(tile.lockTimerSec).toBe(3.0);
    const { scoresByOwner } = computeOwnerScoresPure([tile], REBUT_PETAK_CONFIG);
    expect(scoresByOwner.get('p1')).toBe(3);
  });

  it('claims every unlocked tile along a dash path, including clamped wall edges', () => {
    // Swept path along top wall edge (y ≈ 0.36) from x = 0.4 to x = 4.6
    const swept = collectTilesAlongPath(0.4, 0.36, 4.6, 0.36, 12, 8);
    expect(swept).toEqual([
      { col: 0, row: 0 },
      { col: 1, row: 0 },
      { col: 2, row: 0 },
      { col: 3, row: 0 },
      { col: 4, row: 0 },
    ]);

    // Full dash simulation along top wall edge
    const state = createPetakState(makePlayers(2), 202, { countdownSec: 0 });
    const p1 = state.players[0]!;
    p1.x = 0.5;
    p1.y = REBUT_PETAK_CONFIG.playerRadius; // right against top wall
    p1.facingX = 1;
    p1.facingY = 0;
    setPetakStick(state, 'p1', 1, 0);

    expect(triggerPetakDash(state, 'p1')).toBe(true);
    expect(p1.dashCooldownSec).toBe(REBUT_PETAK_CONFIG.dashCooldownSec);

    // Run full 0.35s dash (~21 ticks)
    for (let i = 0; i < 22; i += 1) {
      stepPetakSimulation(state, REBUT_PETAK_CONFIG.fixedDt);
    }

    // Multiple contiguous tiles along row 0 were claimed by p1 without ever leaving arena
    expect(p1.y).toBeGreaterThanOrEqual(REBUT_PETAK_CONFIG.playerRadius);
    expect(getTile(state.tiles, state.cols, state.rows, 1, 0)?.ownerId).toBe('p1');
    expect(getTile(state.tiles, state.cols, state.rows, 2, 0)?.ownerId).toBe('p1');
    expect(getTile(state.tiles, state.cols, state.rows, 3, 0)?.ownerId).toBe('p1');
  });

  it('Bom Cat 3x3 area claim respects opponent locks and Perisai locks owned tiles in radius 2 for 5s', () => {
    const state = createPetakState(makePlayers(2), 303, { countdownSec: 0 });
    // Clear tiles for deterministic test
    for (const t of state.tiles) {
      t.ownerId = null;
      t.lockTimerSec = 0;
    }

    // Put a locked p2 tile at (5, 5) and an unlocked p2 tile at (6, 5)
    const lockedOpp = getTile(state.tiles, state.cols, state.rows, 5, 5)!;
    lockedOpp.ownerId = 'p2';
    lockedOpp.lockTimerSec = 1.2;

    const unlockedOpp = getTile(state.tiles, state.cols, state.rows, 6, 5)!;
    unlockedOpp.ownerId = 'p2';
    unlockedOpp.lockTimerSec = 0;

    // p1 detonates Bom Cat at (5, 4) -> covers cols 4..6, rows 3..5 (9 tiles)
    const claimed = claimArea3x3Pure(
      state.tiles,
      state.cols,
      state.rows,
      5,
      4,
      'p1',
      '#FF6B4A',
      0,
      1,
      {
        inOvertime: false,
        tileLockSec: 1.5,
        goldenLockSec: 3.0,
        tilePopDurationSec: 0.24,
      },
    );

    // 8 claimed, 1 locked opponent tile at (5,5) preserved!
    expect(claimed).toHaveLength(8);
    expect(lockedOpp.ownerId).toBe('p2');
    expect(unlockedOpp.ownerId).toBe('p1');

    // Perisai at (5, 4) locks all p1-owned tiles within radius 2 for 5s
    const lockedCount = lockOwnedRadiusPure(
      state.tiles,
      state.cols,
      state.rows,
      5,
      4,
      'p1',
      2,
      5.0,
    );
    expect(lockedCount).toBe(8);
    expect(unlockedOpp.lockTimerSec).toBe(5.0);
    expect(lockedOpp.ownerId).toBe('p2'); // untouched
  });

  it('handles tie -> 10s Sudden-Death Overtime (2x claims) -> shared win if still tied', () => {
    const state = createPetakState(makePlayers(2), 404, {
      countdownSec: 0,
      matchDurationSec: 1,
      overtimeDurationSec: 2,
      endZoomOutSec: 0,
    });

    // Keep both players stationary on their 1 starting tile (1 vs 1 tie!)
    for (let i = 0; i < 62; i += 1) {
      stepPetakSimulation(state, REBUT_PETAK_CONFIG.fixedDt);
    }

    expect(state.phase).toBe('overtime');
    expect(state.wasOvertime).toBe(true);

    // Verify overtime claim is worth 2x!
    const tile = getTile(state.tiles, state.cols, state.rows, 0, 0)!;
    claimTilePure(tile, 'p1', '#FF6B4A', 0, {
      inOvertime: true,
      tileLockSec: 1.5,
      goldenLockSec: 3.0,
      tilePopDurationSec: 0.24,
    });
    expect(tile.overtimeDouble).toBe(true);
    const { scoresByOwner } = computeOwnerScoresPure([tile], REBUT_PETAK_CONFIG);
    expect(scoresByOwner.get('p1')).toBe(2);

    // Now test shared win when still tied after overtime finishes
    const tiedState = createPetakState(makePlayers(2), 405, {
      countdownSec: 0,
      matchDurationSec: 0.5,
      overtimeDurationSec: 0.5,
      endZoomOutSec: 0,
      pickupSpawnIntervalSec: 99,
    });
    for (let i = 0; i < 65; i += 1) {
      stepPetakSimulation(tiedState, REBUT_PETAK_CONFIG.fixedDt);
    }
    expect(tiedState.phase).toBe('finished');
    expect(tiedState.sharedWin).toBe(true);
    const results = computePetakResults(tiedState);
    expect(results[0]!.rank).toBe(1);
    expect(results[1]!.rank).toBe(1);
  });

  it('supports optional auto-balanced Team Mode with shared team score & non-stealing teammates', () => {
    const state = createPetakState(makePlayers(4), 505, {
      countdownSec: 0,
      teamMode: true,
    });

    const teamA = state.players.filter((p) => p.teamId === 'team-A');
    const teamB = state.players.filter((p) => p.teamId === 'team-B');
    expect(teamA).toHaveLength(2);
    expect(teamB).toHaveLength(2);

    // Teammates share ownerKey ('team-A') so stepping on teammate's tile is a no-op
    const tile = getTile(state.tiles, state.cols, state.rows, 3, 3)!;
    claimTilePure(tile, teamA[0]!.ownerKey, teamA[0]!.color, teamA[0]!.patternIndex, {
      inOvertime: false,
      tileLockSec: 1.5,
      goldenLockSec: 3.0,
      tilePopDurationSec: 0.24,
    });
    const mateStep = claimTilePure(tile, teamA[1]!.ownerKey, teamA[1]!.color, teamA[1]!.patternIndex, {
      inOvertime: false,
      tileLockSec: 1.5,
      goldenLockSec: 3.0,
      tilePopDurationSec: 0.24,
    });
    expect(mateStep.alreadyOwned).toBe(true);

    recalculateScoresAndRanks(state);
    // Both Team A players share identical team score (2 starting tiles + 1 claimed = 3)
    expect(teamA[0]!.score).toBe(teamA[1]!.score);
    expect(teamA[0]!.score).toBeGreaterThan(teamB[0]!.score);
  });

  it('activates rubber-banding (<50% of leader) and replays deterministically from seed + input log', () => {
    const players = makePlayers(3);
    const state = createPetakState(players, 606, { countdownSec: 0 });
    // Give p1 10 tiles, p2 2 tiles (<50% of 10)
    for (let c = 0; c < 10; c += 1) {
      const t = getTile(state.tiles, state.cols, state.rows, c, 0)!;
      t.ownerId = 'p1';
      t.ownerColor = '#FF6B4A';
    }
    recalculateScoresAndRanks(state);
    expect(state.players[0]!.rubberBandActive).toBe(false);
    expect(state.players[1]!.rubberBandActive).toBe(true);

    // Deterministic replay check
    const log: LoggedPetakInput[] = [
      { tick: 2, playerId: 'p1', kind: 'stick', x: 1, y: 0.2 },
      { tick: 15, playerId: 'p1', kind: 'dash' },
      { tick: 30, playerId: 'p2', kind: 'stick', x: -0.7, y: 0.7 },
      { tick: 60, playerId: 'p3', kind: 'stick', x: 0, y: -1 },
    ];
    const r1 = replayPetakMatch(players, 999, { countdownSec: 0 }, log, 180);
    const r2 = replayPetakMatch(players, 999, { countdownSec: 0 }, log, 180);
    expect(r1.tiles.map((t) => t.ownerId)).toEqual(r2.tiles.map((t) => t.ownerId));
    expect(r1.players.map((p) => ({ x: p.x, y: p.y, score: p.score }))).toEqual(
      r2.players.map((p) => ({ x: p.x, y: p.y, score: p.score })),
    );
  });
});
