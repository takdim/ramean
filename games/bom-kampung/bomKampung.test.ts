import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { BOM_ARENAS } from './levels';
import {
  FIXED_DT,
  buildBomSummary,
  computeBomResults,
  createBomKampungState,
  detonateBomb,
  getBomSecondaryMode,
  setBomPlayerStick,
  stepBomKampung,
  triggerBomPlace,
  triggerBomSecondary,
  type BomSimEvent,
} from './simulation';

function makePlayers(count = 3): PlayerPublic[] {
  const colors = ['#FF6B4A', '#4CC9F0', '#FFD23F', '#2EC4B6'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    avatar: 'ceria',
    color: colors[i % colors.length]!,
    connected: true,
    lastSeen: Date.now(),
  }));
}

describe('Bom Kampung 3D Simulation', () => {
  it('creates 4 distinct themed arenas with guaranteed safe spawn zones', () => {
    const players = makePlayers(4);
    for (const arena of BOM_ARENAS) {
      const state = createBomKampungState(players, { arenaId: arena.id, seed: 42 });
      expect(state.arena.id).toBe(arena.id);
      expect(state.players.length).toBe(4);
      for (const p of state.players) {
        const col = Math.round(p.x);
        const row = Math.round(p.y);
        expect(state.grid[row]![col]).toBe('empty');
      }
    }
    const pasar = createBomKampungState(players, { arenaId: 'pasar-malam', seed: 42 });
    expect(pasar.arena.portals.length).toBeGreaterThanOrEqual(2);
    const es = createBomKampungState(players, { arenaId: 'pabrik-es', seed: 42 });
    expect(es.arena.conveyors.length).toBeGreaterThanOrEqual(10);
    const mercon = createBomKampungState(players, { arenaId: 'benteng-mercon', seed: 42 });
    expect(mercon.grid[5]![6]).toBe('barrel');
  });

  it('places bombs, destroys crates, and triggers Chain Reaction bonus across linked bombs', () => {
    const state = createBomKampungState(makePlayers(2), { arenaId: 'gang-senggol', seed: 77 });
    const p1 = state.players[0]!;
    p1.maxBombs = 3;
    p1.fireRange = 3;
    p1.x = 1;
    p1.y = 1;
    // Place a crate at (3,1) and a second bomb at (2,1)
    state.grid[1]![2] = 'empty';
    state.grid[1]![3] = 'crate';

    const ev: BomSimEvent[] = [];
    expect(triggerBomPlace(state, p1.id, ev)).toBe(true);
    p1.x = 2;
    p1.y = 1;
    expect(triggerBomPlace(state, p1.id, ev)).toBe(true);
    expect(state.bombs.length).toBe(2);

    // Move p1 safely away and detonate bomb 1 -> should chain-detonate bomb 2 & break crate
    p1.x = 1;
    p1.y = 3;
    const firstBomb = state.bombs[0]!;
    detonateBomb(state, firstBomb, false, ev);

    expect(state.bombs.length).toBe(0);
    expect(state.grid[1]![3]).toBe('empty');
    expect(p1.cratesBroken).toBeGreaterThanOrEqual(1);
    expect(p1.chainReactions).toBeGreaterThanOrEqual(1);
    expect(state.totalChainReactions).toBeGreaterThanOrEqual(1);
    expect(ev.some((e) => e.type === 'chain_reaction')).toBe(true);
  });

  it('supports contextual B button: Kick sliding bomb, Parabolic 3D Throw over walls, and Dodge Dash', () => {
    const state = createBomKampungState(makePlayers(2), { arenaId: 'gang-senggol', seed: 99 });
    const p1 = state.players[0]!;
    // Clear top corridor
    for (let c = 1; c <= 7; c++) state.grid[1]![c] = 'empty';
    p1.x = 1;
    p1.y = 1;
    p1.facingX = 1;
    p1.facingY = 0;

    // 1) Dodge Dash when no bomb nearby
    expect(getBomSecondaryMode(state, p1)).toBe('dash');
    const dashEv: BomSimEvent[] = [];
    expect(triggerBomSecondary(state, p1.id, dashEv)).toBe(true);
    expect(dashEv[0]?.type).toBe('dash');
    expect(p1.dashTimer).toBeGreaterThan(0);

    // 2) Place bomb while standing on it -> B throws it in a 3D parabolic arc!
    p1.dashTimer = 0;
    p1.dashCooldown = 0;
    p1.x = 1;
    p1.y = 1;
    const throwEv: BomSimEvent[] = [];
    triggerBomPlace(state, p1.id, throwEv);
    expect(getBomSecondaryMode(state, p1)).toBe('throw');
    expect(triggerBomSecondary(state, p1.id, throwEv)).toBe(true);
    expect(throwEv.some((e) => e.type === 'throw')).toBe(true);
    expect(state.bombs[0]!.flying).toBe(true);

    // Step until bomb lands at target tile
    for (let i = 0; i < 40; i++) stepBomKampung(state, FIXED_DT);
    expect(state.bombs[0]!.flying).toBe(false);
    expect(state.bombs[0]!.x).toBeGreaterThanOrEqual(3);

    // 3) Stand adjacent to bomb -> B kicks it sliding fast!
    const bomb = state.bombs[0]!;
    bomb.fuse = 2.0;
    p1.x = bomb.x - 1;
    p1.y = bomb.y;
    p1.facingX = 1;
    p1.facingY = 0;
    expect(getBomSecondaryMode(state, p1)).toBe('kick');
    const kickEv: BomSimEvent[] = [];
    expect(triggerBomSecondary(state, p1.id, kickEv)).toBe(true);
    expect(kickEv[0]?.type).toBe('kick');
    expect(bomb.slideDx).toBe(1);
    const startX = bomb.x;
    for (let i = 0; i < 12; i++) stepBomKampung(state, FIXED_DT);
    expect(bomb.x).toBeGreaterThan(startX + 0.5);
  });

  it('warps players and kicked bombs through Pasar Malam portals', () => {
    const state = createBomKampungState(makePlayers(2), { arenaId: 'pasar-malam', seed: 101 });
    const portal = state.arena.portals[0]!;
    const p1 = state.players[0]!;
    p1.x = portal.a.col;
    p1.y = portal.a.row;
    p1.portalCooldown = 0;

    const events = stepBomKampung(state, FIXED_DT);
    expect(events.some((e) => e.type === 'portal')).toBe(true);
    expect(Math.round(p1.x)).toBe(portal.b.col);
    expect(Math.round(p1.y)).toBe(portal.b.row);
  });

  it('slides bombs automatically on Pabrik Es conveyor belts', () => {
    const state = createBomKampungState(makePlayers(2), { arenaId: 'pabrik-es', seed: 55 });
    const conv = state.arena.conveyors[0]!; // (3,3) dx=1
    state.grid[conv.row]![conv.col] = 'empty';
    state.grid[conv.row]![conv.col + 1] = 'empty';
    const p1 = state.players[0]!;
    p1.x = conv.col;
    p1.y = conv.row;
    const ev: BomSimEvent[] = [];
    triggerBomPlace(state, p1.id, ev);
    // Move p1 away so it doesn't block bomb
    p1.x = 1;
    p1.y = 1;
    const bomb = state.bombs[0]!;
    const startX = bomb.x;
    for (let i = 0; i < 20; i++) stepBomKampung(state, FIXED_DT);
    expect(bomb.x).toBeGreaterThan(startX + 0.4);
  });

  it('detonates Benteng Mercon explosive barrels in a 3x3 area', () => {
    const state = createBomKampungState(makePlayers(2), { arenaId: 'benteng-mercon', seed: 12 });
    const p1 = state.players[0]!;
    // Barrel is at (6, 5); place bomb at (5, 5)
    state.grid[5]![5] = 'empty';
    p1.x = 5;
    p1.y = 5;
    const ev: BomSimEvent[] = [];
    triggerBomPlace(state, p1.id, ev);
    p1.x = 1;
    p1.y = 1;
    detonateBomb(state, state.bombs[0]!, false, ev);

    expect(state.grid[5]![6]).toBe('empty');
    expect(ev.some((e) => e.type === 'barrel_boom')).toBe(true);
    expect(state.explosions.some((ex) => ex.isBarrel && ex.tiles.length >= 5)).toBe(true);
  });

  it('blocks one explosion with Helmet Shield and turns Battle Royale KO into Revenge Ghost', () => {
    const state = createBomKampungState(makePlayers(3), {
      arenaId: 'gang-senggol',
      mode: 'battle',
      seed: 19,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    p1.invulnTimer = 0;
    p2.invulnTimer = 0;
    p2.hasShield = true;

    state.grid[1]![2] = 'empty';
    state.grid[1]![3] = 'empty';
    p1.x = 1;
    p1.y = 1;
    p2.x = 2;
    p2.y = 1;

    const ev: BomSimEvent[] = [];
    triggerBomPlace(state, p1.id, ev);
    p1.x = 1;
    p1.y = 5;
    detonateBomb(state, state.bombs[0]!, false, ev);
    const stepEv = stepBomKampung(state, FIXED_DT);

    // Shield absorbed hit #1!
    expect(p2.alive).toBe(true);
    expect(p2.hasShield).toBe(false);
    expect(stepEv.some((e) => e.type === 'shield_break')).toBe(true);

    // Let explosion #1 finish, then hit #2 without shield eliminates p2 -> becomes Revenge Ghost!
    for (let i = 0; i < 40; i++) stepBomKampung(state, FIXED_DT);
    p2.invulnTimer = 0;
    p1.x = 2;
    p1.y = 1;
    expect(triggerBomPlace(state, p1.id, ev)).toBe(true);
    p1.x = 1;
    p1.y = 5;
    detonateBomb(state, state.bombs[0]!, false, ev);
    stepBomKampung(state, FIXED_DT);

    expect(p2.alive).toBe(false);
    expect(p2.isGhost).toBe(true);
    expect(p1.kos).toBe(1);

    // Ghost can throw a 3D Ghost Bomb into the arena!
    p2.ghostThrowCooldown = 0;
    const ghostEv: BomSimEvent[] = [];
    expect(triggerBomPlace(state, p2.id, ghostEv)).toBe(true);
    expect(state.bombs.some((b) => b.isGhostBomb && b.flying)).toBe(true);
  });

  it('triggers Sudden Death falling iron blocks and produces ranked podium summary & awards', () => {
    const state = createBomKampungState(makePlayers(3), {
      arenaId: 'gang-senggol',
      mode: 'battle',
      seed: 33,
      config: { battleDurationSec: 34, suddenDeathStartSec: 32 },
    });
    setBomPlayerStick(state, state.players[0]!.id, 1, 0);

    let sdTriggered = false;
    let ironDropped = false;
    for (let i = 0; i < 240; i++) {
      const ev = stepBomKampung(state, FIXED_DT);
      if (ev.some((e) => e.type === 'sudden_death_start')) sdTriggered = true;
      if (ev.some((e) => e.type === 'iron_drop')) ironDropped = true;
    }

    expect(sdTriggered).toBe(true);
    expect(ironDropped).toBe(true);

    const results = computeBomResults(state);
    expect(results.length).toBe(3);
    expect(results[0]!.rank).toBe(1);

    const summary = buildBomSummary(state);
    expect(summary.arenaId).toBe('gang-senggol');
    expect(summary.suddenDeathTriggered).toBe(true);
    expect(summary.players.length).toBe(3);
  });

  it('respawns eliminated players quickly in Chaos Mania mode', () => {
    const state = createBomKampungState(makePlayers(2), {
      arenaId: 'gang-senggol',
      mode: 'chaos',
      seed: 88,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    p2.invulnTimer = 0;
    state.grid[1]![2] = 'empty';
    p1.x = 1;
    p1.y = 1;
    p2.x = 2;
    p2.y = 1;

    const ev: BomSimEvent[] = [];
    triggerBomPlace(state, p1.id, ev);
    p1.x = 1;
    p1.y = 3;
    detonateBomb(state, state.bombs[0]!, false, ev);
    stepBomKampung(state, FIXED_DT);

    expect(p2.alive).toBe(false);
    expect(p2.isGhost).toBe(false);
    expect(p2.respawnTimer).toBeGreaterThan(0);

    // Step 2.5 seconds -> p2 respawns alive with brief shield invulnerability!
    for (let i = 0; i < 150; i++) stepBomKampung(state, FIXED_DT);
    expect(p2.alive).toBe(true);
    expect(p2.invulnTimer).toBeGreaterThan(0);
  });
});
