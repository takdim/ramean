import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { LOMBA_STAGES } from './levels';
import {
  FIXED_DT,
  advanceToNextRound,
  buildLombaSummary,
  computeLombaResults,
  createLomba17State,
  getLombaPrimaryMode,
  getLombaSecondaryMode,
  setLombaPlayerStick,
  stepLomba17,
  triggerLombaJumpOrDive,
  triggerLombaShoveOrSprint,
  type LombaSimEvent,
} from './simulation';
import { Lomba17Game } from './index';

function makePlayers(count = 4): PlayerPublic[] {
  const colors = ['#FF595E', '#1982C4', '#8AC926', '#FFCA3A', '#6A4C93', '#FF924C'] as const;
  const avatars = ['ceria', 'ambis', 'hype', 'melet', 'kalem', 'kaget'] as const;
  return Array.from({ length: count }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `Warga ${i + 1}`,
    avatar: avatars[i % avatars.length]!,
    color: colors[i % colors.length]!,
    connected: true,
    lastSeen: Date.now(),
  }));
}

describe('Lomba 17-an 3D simulation & stages', () => {
  it('defines 4 distinct themed stages with valid geometry, checkpoints, and hazards', () => {
    expect(LOMBA_STAGES).toHaveLength(4);
    const ids = LOMBA_STAGES.map((s) => s.id);
    expect(ids).toEqual(['kampung', 'jembatan', 'panggung', 'mahkota']);

    for (const stage of LOMBA_STAGES) {
      expect(stage.platforms.some((p) => p.kind === 'finish')).toBe(true);
      expect(stage.checkpoints.length).toBeGreaterThanOrEqual(2);
      expect(stage.pickups.length).toBeGreaterThanOrEqual(5);
    }

    // Jembatan glass bridge always guarantees at least 1 real glass tile per row
    const jemState = createLomba17State(makePlayers(3), {
      stageId: 'jembatan',
      mode: 'cepat',
      seed: 1708,
    });
    for (let row = 0; row < 4; row++) {
      const rowTiles = jemState.platforms.filter(
        (p) => p.def.kind === 'glass' && p.def.glassRow === row,
      );
      expect(rowTiles.length).toBe(3);
      expect(rowTiles.some((p) => p.isRealGlass)).toBe(true);
    }
    // Every gate row has both breakable and solid doors
    for (const rowId of ['j-gr-1', 'j-gr-2', 'j-gr-3']) {
      const doors = jemState.doors.filter((d) => d.rowId === rowId);
      expect(doors).toHaveLength(3);
      expect(doors.filter((d) => d.breakable).length).toBe(2);
      expect(doors.filter((d) => !d.breakable).length).toBe(1);
    }
  });

  it('supports 3D jump, mid-air dive, shove on nearby opponents, and sprint when alone', () => {
    const state = createLomba17State(makePlayers(2), {
      stageId: 'kampung',
      mode: 'cepat',
      seed: 42,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    const events: LombaSimEvent[] = [];

    // Jump from ground
    expect(getLombaPrimaryMode(p1)).toBe('jump');
    triggerLombaJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'jump' && e.playerId === p1.id)).toBe(true);
    expect(p1.vy).toBeGreaterThan(10);
    expect(p1.grounded).toBe(false);

    // Mid-air Dive!
    expect(getLombaPrimaryMode(p1)).toBe('dive');
    setLombaPlayerStick(state, p1.id, 0, -1); // stick up = forward (+Z)
    triggerLombaJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'dive' && e.playerId === p1.id)).toBe(true);
    expect(p1.diving).toBe(true);
    expect(p1.vz).toBeGreaterThan(8);

    // Shove nearby opponent
    p1.x = 0;
    p1.y = 0;
    p1.z = 4;
    p1.stunTimer = 0;
    p1.shoveCooldown = 0;
    p2.x = 0.8;
    p2.y = 0;
    p2.z = 4.4;
    p2.invulnTimer = 0;
    expect(getLombaSecondaryMode(state, p1)).toBe('shove');
    const shoveEvents: LombaSimEvent[] = [];
    triggerLombaShoveOrSprint(state, p1.id, shoveEvents);
    expect(shoveEvents.some((e) => e.type === 'shove' && e.hitCount === 1)).toBe(true);
    expect(p1.shovesLanded).toBe(1);
    expect(p2.stunTimer).toBeGreaterThan(0);
    expect(Math.hypot(p2.vx, p2.vz)).toBeGreaterThan(8);

    // Sprint when opponent is far away
    p2.z = 20;
    p1.shoveCooldown = 0;
    expect(getLombaSecondaryMode(state, p1)).toBe('sprint');
    const sprintEvents: LombaSimEvent[] = [];
    triggerLombaShoveOrSprint(state, p1.id, sprintEvents);
    expect(sprintEvents.some((e) => e.type === 'sprint' && e.playerId === p1.id)).toBe(true);
  });

  it('handles trampoline launch, fake glass shatter, breakable vs locked doors, crumble tiles, and wind', () => {
    // 1. Trampoline on Kampung stage
    const kState = createLomba17State(makePlayers(2), { stageId: 'kampung', mode: 'cepat', seed: 10 });
    const kp = kState.players[0]!;
    const tramp = kState.platforms.find((pl) => pl.def.kind === 'trampoline')!;
    kp.x = tramp.x;
    kp.z = tramp.z;
    kp.y = tramp.y + 0.08;
    kp.vy = -1;
    const kEv = stepLomba17(kState, FIXED_DT);
    expect(kEv.some((e) => e.type === 'trampoline' && e.playerId === kp.id)).toBe(true);
    expect(kp.vy).toBeGreaterThan(14);

    // 2. Fake glass shatter & gate doors on Jembatan stage
    const jState = createLomba17State(makePlayers(2), { stageId: 'jembatan', mode: 'cepat', seed: 99 });
    const jp = jState.players[0]!;
    const fakeGlass = jState.platforms.find((pl) => pl.def.kind === 'glass' && !pl.isRealGlass)!;
    jp.x = fakeGlass.x;
    jp.z = fakeGlass.z;
    jp.y = fakeGlass.y + 0.05;
    jp.vy = -1;
    const jEv = stepLomba17(jState, FIXED_DT);
    expect(jEv.some((e) => e.type === 'glass_break')).toBe(true);
    expect(fakeGlass.broken).toBe(true);

    // Breakable door vs solid door
    const breakDoor = jState.doors.find((d) => d.breakable)!;
    jp.x = breakDoor.x;
    jp.y = breakDoor.y + 0.1;
    jp.z = breakDoor.z - 0.1;
    jp.vz = 5;
    const dEv = stepLomba17(jState, FIXED_DT);
    expect(dEv.some((e) => e.type === 'door_break')).toBe(true);
    expect(breakDoor.broken).toBe(true);

    const solidDoor = jState.doors.find((d) => !d.breakable)!;
    jp.x = solidDoor.x;
    jp.y = solidDoor.y + 0.1;
    jp.z = solidDoor.z - 0.3;
    jp.vz = 5;
    const bEv = stepLomba17(jState, FIXED_DT);
    expect(bEv.some((e) => e.type === 'door_bump')).toBe(true);
    expect(solidDoor.broken).toBe(false);

    // 3. Crumble tile & wind zone on Panggung stage
    const pState = createLomba17State(makePlayers(2), { stageId: 'panggung', mode: 'cepat', seed: 7 });
    const pp = pState.players[0]!;
    const wz = pState.stage.windZones[0]!;
    pp.x = wz.x;
    pp.y = wz.y;
    pp.z = wz.z;
    pp.vx = 0;
    stepLomba17(pState, FIXED_DT);
    expect(Math.sign(pp.vx)).toBe(Math.sign(wz.forceX));

    const crumble = pState.platforms.find((pl) => pl.def.kind === 'crumble')!;
    pp.x = crumble.x;
    pp.z = crumble.z;
    pp.y = crumble.y + 0.05;
    pp.vy = -1;
    stepLomba17(pState, FIXED_DT);
    expect(crumble.crumbleState).toBe('shaking');
    for (let i = 0; i < 70; i++) {
      stepLomba17(pState, FIXED_DT);
    }
    expect(crumble.crumbleState).toBe('gone');
  });

  it('tracks checkpoints, respawns fallen players at checkpoint, and awards Crown on Mahkota summit', () => {
    const state = createLomba17State(makePlayers(2), {
      stageId: 'mahkota',
      mode: 'cepat',
      seed: 17081945,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    const cp0 = state.stage.checkpoints[0]!;

    // Cross checkpoint 0
    p1.x = 0;
    p1.y = cp0.y + 0.1;
    p1.z = cp0.z;
    const cpEv = stepLomba17(state, FIXED_DT);
    expect(cpEv.some((e) => e.type === 'checkpoint' && e.playerId === p1.id)).toBe(true);
    expect(p1.checkpointIndex).toBe(0);

    // Fall into abyss -> respawns near checkpoint 0
    p1.y = state.stage.fallLimitY - 0.5;
    const fallEv = stepLomba17(state, FIXED_DT);
    expect(fallEv.some((e) => e.type === 'fall' && e.playerId === p1.id)).toBe(true);
    expect(p1.fallsCount).toBe(1);
    expect(p1.z).toBeCloseTo(cp0.z, 1);

    // Grab Golden Crown at summit!
    const crown = state.stage.crownPos!;
    p1.x = crown.x;
    p1.y = crown.y - 0.5;
    p1.z = crown.z;
    const finEv = stepLomba17(state, FIXED_DT);
    expect(finEv.some((e) => e.type === 'player_finish' && e.crown)).toBe(true);
    expect(state.crownTakenBy).toBe(p1.id);
    expect(p1.crownsGrabbed).toBe(1);

    // Second player finishes -> match finishes cleanly
    p2.x = crown.x;
    p2.y = crown.y - 0.5;
    p2.z = crown.z;
    stepLomba17(state, FIXED_DT);
    expect(state.finished).toBe(true);

    const results = computeLombaResults(state);
    expect(results[0]!.playerId).toBe(p1.id);
    expect(results[0]!.rank).toBe(1);

    const summary = buildLombaSummary(state);
    expect(summary.crownWinnerName).toBe(p1.name);
    expect(summary.stagesPlayed[0]!.id).toBe('mahkota');
  });

  it('progresses through all 3 rounds in Tournament mode and completes Lomba17Game module cleanly', () => {
    const state = createLomba17State(makePlayers(2), {
      stageId: 'kampung',
      mode: 'turnamen',
      seed: 2026,
    });
    expect(state.totalRounds).toBe(3);
    expect(state.stage.id).toBe('kampung');
    expect(advanceToNextRound(state)).toBe(true);
    expect(state.roundIndex).toBe(1);
    expect(state.stage.id).toBe('jembatan');
    expect(advanceToNextRound(state)).toBe(true);
    expect(state.roundIndex).toBe(2);
    expect(state.stage.id).toBe('mahkota');
    expect(advanceToNextRound(state)).toBe(false);
    expect(state.finished).toBe(true);

    // Test Lomba17Game GameModule lifecycle without DOM crash
    let completed = false;
    const game = new Lomba17Game({ countdownSec: 0.2, maxRoundDurationSec: 2 }, 'kampung', 'cepat');
    game.mount(null as unknown as HTMLElement, {
      sendFeedback: () => {},
      playSfx: () => {},
      onGameComplete: () => {
        completed = true;
      },
      isReduceMotion: () => false,
    });
    game.start(makePlayers(2));
    game.update(0.3); // finish countdown
    game.onInput('p-1', { type: 'joystick', x: 0, y: -1, angle: Math.PI / 2, force: 1 });
    game.onInput('p-1', { type: 'button', buttonId: 'a', pressed: true });
    for (let i = 0; i < 60; i++) {
      game.update(0.08);
    }
    expect(completed).toBe(true);
    expect(game.getResults()).toHaveLength(2);
    game.end();
  });
});
