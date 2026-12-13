import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, PlayerPublic } from '@ramean/shared';
import { UBIN_ARENAS } from './levels';
import {
  FIXED_DT,
  buildUbinSummary,
  computeUbinResults,
  createUbinLavaState,
  getUbinPrimaryMode,
  getUbinSecondaryMode,
  setUbinPlayerStick,
  stepUbinLava,
  triggerUbinJumpOrDive,
  triggerUbinShoveOrDash,
  type UbinSimEvent,
} from './simulation';
import { UbinLavaGame, getLastUbinLavaSummary } from './index';

function makePlayers(count = 3): PlayerPublic[] {
  const colors = ['#EF4444', '#3B82F6', '#22C55E', '#F59E0B'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `Pemain ${i + 1}`,
    avatar: 'ceria',
    color: colors[i % colors.length]!,
    connected: true,
    lastSeen: Date.now(),
  }));
}

describe('Ubin Lava 3D', () => {
  it('validates all 4 themed arenas and both modes tile layouts', () => {
    expect(UBIN_ARENAS).toHaveLength(4);
    for (const arena of UBIN_ARENAS) {
      const sRuntuh = createUbinLavaState(makePlayers(4), {
        arenaId: arena.id,
        mode: 'runtuh',
        seed: 42,
      });
      // 3 layers * 37 hex tiles = 111
      expect(sRuntuh.tiles.length).toBe(111);
      expect(sRuntuh.players.every((p) => p.currentLayer === 2 && p.alive)).toBe(true);

      const sWarna = createUbinLavaState(makePlayers(4), {
        arenaId: arena.id,
        mode: 'warna',
        seed: 42,
      });
      // 1 layer * 61 hex tiles = 61
      expect(sWarna.tiles.length).toBe(61);
      const uniqueColors = new Set(sWarna.tiles.map((t) => t.colorId));
      expect(uniqueColors.size).toBe(6);
    }
  });

  it('crumbles stepped tiles in runtuh mode and drops players through floors to lava', () => {
    const state = createUbinLavaState(makePlayers(2), {
      arenaId: 'kawah',
      mode: 'runtuh',
      seed: 10,
      config: { tileCrumbleSec: 0.25 },
    });
    const events: UbinSimEvent[] = [];
    const p1 = state.players[0]!;
    // Stand still on top floor so tile underneath crumbles and drops
    for (let i = 0; i < 40; i += 1) {
      stepUbinLava(state, FIXED_DT, events);
    }
    expect(events.some((e) => e.type === 'tile_crack')).toBe(true);
    expect(p1.tilesTriggered).toBeGreaterThan(0);

    // Keep standing still until p1 drops below top layer
    for (let i = 0; i < 90; i += 1) {
      stepUbinLava(state, FIXED_DT, events);
    }
    expect(p1.y).toBeLessThan(state.config.layerHeight * 2 - 0.5);
  });

  it('supports jump, mid-air dive, shove sabotage into lava, and dash', () => {
    const state = createUbinLavaState(makePlayers(2), {
      arenaId: 'kawah',
      mode: 'runtuh',
      seed: 22,
    });
    const events: UbinSimEvent[] = [];
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // Jump then mid-air Dive
    expect(getUbinPrimaryMode(state, p1.id)).toBe('jump');
    triggerUbinJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'jump' && e.playerId === p1.id)).toBe(true);
    expect(getUbinPrimaryMode(state, p1.id)).toBe('dive');

    setUbinPlayerStick(state, p1.id, 1, 0);
    triggerUbinJumpOrDive(state, p1.id, events);
    expect(events.some((e) => e.type === 'dive' && e.playerId === p1.id)).toBe(true);
    expect(p1.divesUsedCount).toBe(1);
    expect(getUbinPrimaryMode(state, p1.id)).toBe('air');

    // Dash when far from rival
    p1.x = -4;
    p1.z = 0;
    p2.x = 4;
    p2.z = 0;
    expect(getUbinSecondaryMode(state, p1.id)).toBe('dash');
    triggerUbinShoveOrDash(state, p1.id, events);
    expect(events.some((e) => e.type === 'dash' && e.playerId === p1.id)).toBe(true);

    // Shove when close + sabotage KO credit when victim hits lava
    p1.actionCooldown = 0;
    p1.x = 0;
    p1.y = 0;
    p1.z = 0;
    p2.x = 1.1;
    p2.y = 0;
    p2.z = 0;
    expect(getUbinSecondaryMode(state, p1.id)).toBe('shove');
    triggerUbinShoveOrDash(state, p1.id, events);
    expect(events.some((e) => e.type === 'shove' && e.targetId === p2.id)).toBe(true);
    expect(p2.lastShovedBy).toBe(p1.id);

    // Move p2 over lava edge to fall into magma
    p2.x = 9.8;
    p2.z = 0;
    p2.y = -2.5;
    p2.vy = -5;
    for (let i = 0; i < 12; i += 1) {
      stepUbinLava(state, FIXED_DT, events);
    }
    expect(p2.alive).toBe(false);
    expect(p1.sabotageKOs).toBe(1);
    expect(events.some((e) => e.type === 'sabotage' && e.shoverId === p1.id)).toBe(true);
  });

  it('runs Cari Warna Aman wave cycle: announce -> drop non-safe -> survive -> reshuffle', () => {
    const state = createUbinLavaState(makePlayers(2), {
      arenaId: 'kawah',
      mode: 'warna',
      seed: 99,
      config: {
        warnaBaseAnnounceSec: 0.4,
        warnaMinAnnounceSec: 0.3,
        warnaDropHoldSec: 0.35,
        warnaResetSec: 0.2,
      },
    });
    const events: UbinSimEvent[] = [];
    const safeTile = state.tiles.find((t) => t.colorId === state.safeColorId)!;
    const unsafeTile = state.tiles.find((t) => t.colorId !== state.safeColorId)!;

    // Place p1 on safe tile, p2 on unsafe tile
    const wp1 = state.players[0]!;
    const wp2 = state.players[1]!;
    wp1.x = safeTile.x;
    wp1.z = safeTile.z;
    wp1.y = 0;
    wp2.x = unsafeTile.x;
    wp2.z = unsafeTile.z;
    wp2.y = 0;

    // Step past announce phase into drop phase
    for (let i = 0; i < 32; i += 1) {
      stepUbinLava(state, FIXED_DT, events);
    }
    expect(events.some((e) => e.type === 'tiles_drop')).toBe(true);
    expect(safeTile.state).toBe('solid');
    expect(unsafeTile.state === 'falling' || unsafeTile.state === 'gone').toBe(true);

    // Step through drop so p1 survives wave and p2 drops into lava
    for (let i = 0; i < 65; i += 1) {
      stepUbinLava(state, FIXED_DT, events);
    }
    expect(wp1.alive).toBe(true);
    expect(wp2.alive).toBe(false);
  });

  it('activates arena hazards (bounce pads, sweeper, wind, meteors) and runs full UbinLavaGame lifecycle', () => {
    // Bounce pad check on Pabrik
    const sPabrik = createUbinLavaState(makePlayers(2), {
      arenaId: 'pabrik',
      mode: 'runtuh',
      seed: 7,
    });
    const evPabrik: UbinSimEvent[] = [];
    const pad0 = sPabrik.arena.bouncePads[0]!;
    const pp0 = sPabrik.players[0]!;
    pp0.x = pad0.x;
    pp0.z = pad0.z;
    pp0.y = pad0.layer * sPabrik.config.layerHeight + 0.05;
    pp0.vy = -0.2;
    stepUbinLava(sPabrik, FIXED_DT, evPabrik);
    expect(evPabrik.some((e) => e.type === 'bounce')).toBe(true);
    expect(pp0.vy).toBeGreaterThan(10);

    // Meteor check on Es & Api
    const sEs = createUbinLavaState(makePlayers(2), {
      arenaId: 'es_api',
      mode: 'runtuh',
      seed: 5,
    });
    sEs.meteorSpawnTimer = 0.05;
    const evEs: UbinSimEvent[] = [];
    for (let i = 0; i < 110; i += 1) {
      stepUbinLava(sEs, FIXED_DT, evEs);
    }
    expect(evEs.some((e) => e.type === 'meteor_hit')).toBe(true);

    // Full GameModule lifecycle
    const onGameComplete = vi.fn();
    const hooks: GameHostHooks = {
      sendFeedback: vi.fn(),
      playSfx: vi.fn(),
      onGameComplete,
      isReduceMotion: () => false,
    };

    const game = new UbinLavaGame(
      { countdownSec: 0.1, totalRounds: 1, maxRoundDurationSec: 0.4, roundIntermissionSec: 0.1 },
      'candi',
      'runtuh',
    );
    game.mount(null as unknown as HTMLElement, hooks);
    game.start(makePlayers(2));
    for (let i = 0; i < 45; i += 1) {
      game.update(0.05);
    }
    expect(onGameComplete).toHaveBeenCalledTimes(1);
    const results = game.getResults();
    expect(results).toHaveLength(2);
    expect(results[0]?.rank).toBe(1);
    expect(getLastUbinLavaSummary()).not.toBeNull();

    const summary = buildUbinSummary(sPabrik);
    expect(summary.arenaName).toBe('Pabrik Peleburan');
    expect(computeUbinResults(sPabrik)).toHaveLength(2);
    game.end();
  });
});
