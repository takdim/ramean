import { describe, expect, it, vi } from 'vitest';
import type { GameHostHooks, PlayerPublic } from '@ramean/shared';
import {
  getSelectedRecehMapId,
  getSelectedRecehMode,
  REBUT_RECEH_CONFIG,
  RECEH_MODES,
  setSelectedRecehMapId,
  setSelectedRecehMode,
} from './config';
import { getRecehMap, RECEH_MAPS, sampleTerrainHeight } from './levels';
import {
  buildRecehSummary,
  computeRecehResults,
  createRecehState,
  getPlayerTotalScore,
  setRecehPlayerStick,
  stepRecehSimulation,
  triggerRecehDash,
  triggerRecehJump,
  type RecehState,
} from './simulation';
import { getLastRebutRecehSummary, RebutRecehGame } from './index';

const PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Udin', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Sasa', avatar: 'centil', color: '#FFD23F', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Bimo', avatar: 'kaget', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p4', name: 'Rara', avatar: 'ceria', color: '#4DE3A1', connected: true, lastSeen: 0 },
];

function startPlaying(state: RecehState): void {
  state.phase = 'playing';
  state.countdownTimer = 0;
}

describe('Rebut Receh 3D — Maps, Config & Determinism', () => {
  it('defines 4 distinct multi-level 3D treasure islands and 2 modes', () => {
    expect(RECEH_MAPS.map((m) => m.id)).toEqual([
      'pasar_koin',
      'teluk_bajak_laut',
      'kuil_emas',
      'kota_neon',
    ]);
    expect(Object.keys(RECEH_MODES)).toEqual(['rebutan', 'tim-emas']);

    const pasar = getRecehMap('pasar_koin');
    expect(pasar.terraces.length).toBeGreaterThanOrEqual(3);
    expect(pasar.trampolines.length).toBeGreaterThanOrEqual(2);

    const teluk = getRecehMap('teluk_bajak_laut');
    expect(teluk.cannons.length).toBeGreaterThanOrEqual(2);
    expect(teluk.puddles.length).toBeGreaterThanOrEqual(2);

    const kuil = getRecehMap('kuil_emas');
    expect(kuil.totems.length).toBeGreaterThanOrEqual(2);
    expect(kuil.fountains.length).toBeGreaterThanOrEqual(1);

    const neon = getRecehMap('kota_neon');
    expect(neon.boosters.length).toBeGreaterThanOrEqual(4);
    expect(neon.palette.isNight).toBe(true);

    // Safe storage helpers in Node environment
    setSelectedRecehMapId('kota_neon');
    setSelectedRecehMode('tim-emas');
    expect(typeof getSelectedRecehMapId()).toBe('string');
    expect(typeof getSelectedRecehMode()).toBe('string');
  });

  it('spawns coins, crates, and rolling bombs deterministically from a seed', () => {
    const runA = createRecehState(PLAYERS.slice(0, 3), 1337, REBUT_RECEH_CONFIG, 'pasar_koin');
    const runB = createRecehState(PLAYERS.slice(0, 3), 1337, REBUT_RECEH_CONFIG, 'pasar_koin');
    const runDiff = createRecehState(PLAYERS.slice(0, 3), 9999, REBUT_RECEH_CONFIG, 'pasar_koin');

    expect(runA.coins).toEqual(runB.coins);
    expect(runA.coins).not.toEqual(runDiff.coins);

    startPlaying(runA);
    startPlaying(runB);
    setRecehPlayerStick(runA, 'p1', 0.9, 0.2);
    setRecehPlayerStick(runB, 'p1', 0.9, 0.2);

    for (let i = 0; i < 600; i += 1) {
      stepRecehSimulation(runA, REBUT_RECEH_CONFIG.fixedDt);
      stepRecehSimulation(runB, REBUT_RECEH_CONFIG.fixedDt);
    }

    expect(runA.coins).toEqual(runB.coins);
    expect(runA.bombs).toEqual(runB.bombs);
    expect(runA.crates).toEqual(runB.crates);
    expect(runA.bombs.length).toBeGreaterThan(0);
    expect(computeRecehResults(runA)).toEqual(computeRecehResults(runB));
  });
});

describe('Rebut Receh 3D — Core Active Mechanics', () => {
  it('awards silver (+1), gold (+3), diamond (+5), crown (+8) and doubles all values during FEVER 2x', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 42);
    startPlaying(state);
    const p1 = state.players[0]!;
    p1.x = 0;
    p1.y = 1.45;
    p1.z = 0;

    state.coins = [
      {
        id: 10,
        kind: 'silver',
        x: 0.1,
        y: 1.9,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.36,
        baseValue: 1,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        magnetizedById: null,
        age: 0,
        lifetime: 20,
      },
      {
        id: 11,
        kind: 'gold',
        x: -0.1,
        y: 1.9,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.44,
        baseValue: 3,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        magnetizedById: null,
        age: 0,
        lifetime: 20,
      },
      {
        id: 12,
        kind: 'diamond',
        x: 0,
        y: 1.9,
        z: 0.1,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.48,
        baseValue: 5,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        magnetizedById: null,
        age: 0,
        lifetime: 20,
      },
    ];

    const ev = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(ev.filter((e) => e.type === 'coin_pickup')).toHaveLength(3);
    expect(p1.coins).toBe(9);

    // Trigger FEVER 2x (last 15s of 60s match)
    state.elapsedSec = REBUT_RECEH_CONFIG.matchDurationSec - REBUT_RECEH_CONFIG.feverLastSec + 0.1;
    state.coins = [
      {
        id: 13,
        kind: 'crown',
        x: p1.x,
        y: p1.y + 0.5,
        z: p1.z,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.56,
        baseValue: 8,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        magnetizedById: null,
        age: 0,
        lifetime: 20,
      },
    ];

    const feverEv = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(state.isFever).toBe(true);
    expect(feverEv.some((e) => e.type === 'fever_start')).toBe(true);
    // Crown baseValue 8 * 2x FEVER = 16!
    expect(p1.coins).toBe(9 + 16);
  });

  it('supports 3D jumping onto raised terraces, trampoline launches, and jumping over rolling bombs', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 55, REBUT_RECEH_CONFIG, 'pasar_koin');
    startPlaying(state);
    const p1 = state.players[0]!;
    state.coins = [];
    state.crates = [];
    state.bombs = [];

    // 1. Jump 3D with Button B
    p1.x = 0;
    p1.z = 5.5;
    p1.y = 0;
    p1.grounded = true;
    const jumpEvs = triggerRecehJump(state, p1.id);
    expect(jumpEvs.some((e) => e.type === 'jump')).toBe(true);
    expect(p1.vy).toBeGreaterThan(10);

    // Step through jump arc and verify elevation rises above ground
    for (let i = 0; i < 12; i += 1) {
      stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    }
    expect(p1.y).toBeGreaterThan(1.4);

    // 2. Jumping over a rolling bomb avoids blast!
    p1.x = 4;
    p1.z = 4;
    p1.y = 1.65;
    p1.vy = 2;
    p1.grounded = false;
    p1.coins = 10;
    state.bombs = [
      {
        id: 200,
        x: 4,
        y: 0,
        z: 4,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: REBUT_RECEH_CONFIG.bombRadius,
        age: REBUT_RECEH_CONFIG.bombLifetimeSec - 0.005,
        lifetime: REBUT_RECEH_CONFIG.bombLifetimeSec,
        rolling: true,
        source: 'spawn',
      },
    ];
    const evadeEvs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(evadeEvs.some((e) => e.type === 'bomb_explode')).toBe(true);
    expect(evadeEvs.some((e) => e.type === 'bomb_hit')).toBe(false);
    expect(p1.coins).toBe(10);

    // 3. Trampoline launches player high into air
    const tramp = state.map.trampolines[0]!;
    p1.x = tramp.x;
    p1.z = tramp.z;
    p1.y = tramp.baseY;
    p1.vy = 0;
    p1.grounded = true;
    const trampEvs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(trampEvs.some((e) => e.type === 'trampoline')).toBe(true);
    expect(p1.vy).toBeGreaterThan(14);

    // 4. Terrace height sampling works on central stage
    expect(sampleTerrainHeight(state.map, 0, 0, 5)).toBeCloseTo(1.45, 2);
  });

  it('steals 2-3 coins directly on Dash/Senggol (Button A) with 3D coin scatter & smashes crates in 1 hit', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 88, REBUT_RECEH_CONFIG, 'pasar_koin');
    startPlaying(state);
    const attacker = state.players[0]!;
    const victim = state.players[1]!;

    state.coins = [];
    state.bombs = [];
    state.crates = [];

    attacker.x = -3;
    attacker.y = 0;
    attacker.z = 5;
    attacker.fx = 1;
    attacker.fz = 0;
    attacker.coins = 0;

    victim.x = -1.6;
    victim.y = 0;
    victim.z = 5;
    victim.coins = 10;

    const dashEvs = triggerRecehDash(state, attacker.id);
    expect(dashEvs.some((e) => e.type === 'dash')).toBe(true);

    let stealEvFound = false;
    for (let i = 0; i < 12; i += 1) {
      const evs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
      const steal = evs.find((e) => e.type === 'dash_steal');
      if (steal && steal.type === 'dash_steal') {
        stealEvFound = true;
        expect(steal.stolenCount).toBeGreaterThanOrEqual(REBUT_RECEH_CONFIG.dashStealMin);
        expect(steal.stolenCount).toBeLessThanOrEqual(REBUT_RECEH_CONFIG.dashStealMax);
        expect(steal.scatteredCount).toBeGreaterThan(0);
      }
    }
    expect(stealEvFound).toBe(true);
    expect(attacker.coins).toBeGreaterThanOrEqual(2);
    expect(attacker.stealsCount).toBe(1);
    expect(victim.coins).toBeLessThan(10);
    expect(state.coins.some((c) => c.dropped && c.lockedForPlayerId === victim.id)).toBe(true);

    // Now test 1-hit Dash crate smash
    attacker.dashCooldown = 0;
    attacker.dashTimer = 0;
    attacker.x = 3;
    attacker.y = 0;
    attacker.z = 5;
    attacker.fx = 1;
    attacker.fz = 0;
    state.coins = [];
    state.crates = [
      {
        id: 777,
        x: 4.3,
        y: 0,
        z: 5,
        vy: 0,
        targetY: 0,
        radius: REBUT_RECEH_CONFIG.crateRadius,
        hp: 2,
        maxHp: 2,
        falling: false,
        giant: false,
        hitFlashTimer: 0,
        age: 1,
      },
    ];

    triggerRecehDash(state, attacker.id);
    let crateSmashed = false;
    let coinsSpawnedFromCrate = 0;
    let pickedAfterSmash = 0;
    for (let i = 0; i < 12; i += 1) {
      const evs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
      for (const e of evs) {
        if (e.type === 'crate_smash') {
          crateSmashed = true;
          coinsSpawnedFromCrate = e.coinsSpawned;
        } else if (e.type === 'coin_pickup') {
          pickedAfterSmash += 1;
        }
      }
    }
    expect(crateSmashed).toBe(true);
    expect(state.crates).toHaveLength(0);
    expect(coinsSpawnedFromCrate).toBeGreaterThanOrEqual(5);
    expect(state.coins.length + pickedAfterSmash).toBeGreaterThanOrEqual(5);
    expect(attacker.cratesSmashed).toBe(1);
  });

  it('handles Magnet coin pull, Golden Shield protection against bombs, and bomb coin drop', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 99);
    startPlaying(state);
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    // 1. Magnet pulls distant coins directly into player
    p1.x = -6;
    p1.y = 0;
    p1.z = 5;
    p1.magnetTimer = 5;
    p1.coins = 0;
    state.coins = [
      {
        id: 301,
        kind: 'gold',
        x: -2.6,
        y: 0.45,
        z: 5,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: 0.44,
        baseValue: 3,
        dropped: false,
        lockedForPlayerId: null,
        lockTimer: 0,
        magnetizedById: null,
        age: 0,
        lifetime: 20,
      },
    ];
    for (let i = 0; i < 30; i += 1) {
      stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    }
    expect(p1.coins).toBe(3);
    expect(p1.magnetCollected).toBe(3);

    // 2. Golden Shield blocks bomb explosion cleanly
    p1.shieldTimer = 5;
    p1.coins = 12;
    p1.x = 5;
    p1.z = 5;
    p1.y = 0;
    p2.x = -8;
    p2.z = -5;
    state.bombs = [
      {
        id: 302,
        x: 5.2,
        y: 0,
        z: 5,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: REBUT_RECEH_CONFIG.bombRadius,
        age: 0,
        lifetime: 5,
        rolling: true,
        source: 'spawn',
      },
    ];
    const shieldEvs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(shieldEvs.some((e) => e.type === 'bomb_blocked')).toBe(true);
    expect(p1.coins).toBe(12);
    expect(p1.shieldTimer).toBe(0);

    // 3. Without shield, bomb scatters coins that rival can grab immediately
    p1.invulnTimer = 0;
    state.coins = [];
    state.bombs = [
      {
        id: 303,
        x: 5.2,
        y: 0,
        z: 5,
        vx: 0,
        vy: 0,
        vz: 0,
        radius: REBUT_RECEH_CONFIG.bombRadius,
        age: 0,
        lifetime: 5,
        rolling: true,
        source: 'spawn',
      },
    ];
    const hitEvs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    const hit = hitEvs.find((e) => e.type === 'bomb_hit');
    expect(hit && hit.type === 'bomb_hit' ? hit.droppedCount : 0).toBeGreaterThanOrEqual(2);
    expect(p1.coins).toBeLessThan(12);
    expect(p1.stunTimer).toBeGreaterThan(0);
    expect(p1.mood).toBe('dizzy');

    const dropped = state.coins.find((c) => c.dropped)!;
    expect(dropped.lockedForPlayerId).toBe(p1.id);
    p2.x = dropped.x;
    p2.y = dropped.y;
    p2.z = dropped.z;
    const grabEvs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(grabEvs.some((e) => e.type === 'coin_pickup' && e.playerId === p2.id)).toBe(true);
  });
});

describe('Rebut Receh 3D — Island Hazards & Team Vault Mode', () => {
  it('fires cannon bombs and slows players in puddles on Teluk Bajak Laut', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 101, REBUT_RECEH_CONFIG, 'teluk_bajak_laut');
    startPlaying(state);
    const p1 = state.players[0]!;
    const pud = state.map.puddles[0]!;
    p1.x = pud.x;
    p1.y = 0;
    p1.z = pud.z;
    state.cannonTimers[0] = 0.01;

    const evs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(p1.inPuddle).toBe(true);
    expect(evs.some((e) => e.type === 'cannon_fire')).toBe(true);
    expect(state.bombs.some((b) => b.source === 'cannon')).toBe(true);
  });

  it('triggers rotating totem bonks & golden coin fountain bursts on Kuil Emas', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 202, REBUT_RECEH_CONFIG, 'kuil_emas');
    startPlaying(state);
    const p1 = state.players[0]!;
    const totem = state.map.totems[0]!;
    state.totemAngles[0] = 0;
    p1.x = totem.x + 1.8;
    p1.y = 0;
    p1.z = totem.z;
    state.fountainTimers[0] = 0.01;

    const evs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(evs.some((e) => e.type === 'totem_bonk')).toBe(true);
    expect(evs.some((e) => e.type === 'fountain_burst')).toBe(true);
  });

  it('boosts player speed on Kota Neon booster lanes', () => {
    const state = createRecehState(PLAYERS.slice(0, 2), 303, REBUT_RECEH_CONFIG, 'kota_neon');
    startPlaying(state);
    const p1 = state.players[0]!;
    const booster = state.map.boosters[0]!;
    p1.x = booster.x;
    p1.y = booster.baseY;
    p1.z = booster.z;

    stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(p1.onBooster).toBe(true);
    expect(p1.speedBoostTimer).toBeGreaterThan(0);
  });

  it('supports tim-emas 2-team mode with Vault deposit +20% bonus and team ranking', () => {
    const state = createRecehState(PLAYERS, 404, REBUT_RECEH_CONFIG, 'pasar_koin', 'tim-emas');
    startPlaying(state);

    const goldPlayers = state.players.filter((p) => p.team === 'gold');
    const rubyPlayers = state.players.filter((p) => p.team === 'ruby');
    expect(goldPlayers).toHaveLength(2);
    expect(rubyPlayers).toHaveLength(2);

    const g1 = goldPlayers[0]!;
    g1.coins = 10;
    g1.x = state.map.vaults.gold.x;
    g1.y = state.map.vaults.gold.y;
    g1.z = state.map.vaults.gold.z;

    const evs = stepRecehSimulation(state, REBUT_RECEH_CONFIG.fixedDt);
    expect(evs.some((e) => e.type === 'vault_deposit')).toBe(true);
    expect(g1.coins).toBe(0);
    expect(g1.bankedCoins).toBe(12); // 10 + 20% bonus
    expect(getPlayerTotalScore(g1)).toBe(12);
    expect(state.teamScores.gold).toBeGreaterThan(state.teamScores.ruby);

    const results = computeRecehResults(state);
    expect(results[0]!.rank).toBe(1);
    const summary = buildRecehSummary(state);
    expect(summary.winningTeam).toBe('gold');
    expect(summary.teamScores?.gold).toBe(12);
  });
});

describe('RebutRecehGame Module Lifecycle & Summary', () => {
  it('runs a full 60s match deterministically, exposes upgraded meta & podium awards summary', () => {
    const runMatch = (seed: number) => {
      const game = new RebutRecehGame(seed, {}, 'pasar_koin', 'rebutan');
      expect(game.meta.id).toBe('rebut-receh');
      expect(game.meta.controllerType).toBe('joystick+2buttons');
      expect(game.meta.badge).toBe('🪙 3D Harta');
      expect(game.meta.accentColor).toBe('#FFD23F');
      expect(game.meta.estimatedSeconds).toBe(60);
      expect(game.meta.minPlayers).toBe(2);
      expect(game.meta.maxPlayers).toBe(8);

      const onGameComplete = vi.fn();
      const hooks: GameHostHooks = {
        sendFeedback: vi.fn(),
        playSfx: vi.fn(),
        isReduceMotion: () => false,
        onGameComplete,
      };

      // Safe null container mount guard
      game.mount(null as unknown as HTMLElement, hooks);
      game.start(PLAYERS.slice(0, 3));
      expect(game.getCurrentSeed()).toBe(seed);

      // Step through 3s countdown
      for (let i = 0; i < 40; i += 1) {
        game.update(0.08);
      }

      // Active player inputs (joystick + A dash + B jump)
      game.onInput('p1', { type: 'joystick', x: 0.85, y: 0.35, angle: 0, force: 1 });
      game.onInput('p2', { type: 'joystick', x: -0.75, y: 0.55, angle: 0, force: 1 });
      game.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
      game.onInput('p2', { type: 'button', buttonId: 'b', pressed: true });

      for (let i = 0; i < 65 * 20 && onGameComplete.mock.calls.length === 0; i += 1) {
        if (i % 45 === 0) {
          game.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
          game.onInput('p2', { type: 'button', buttonId: 'b', pressed: true });
        }
        game.update(0.05);
      }

      expect(onGameComplete).toHaveBeenCalledTimes(1);
      const summary = getLastRebutRecehSummary();
      expect(summary).not.toBeNull();
      expect(summary!.mapId).toBe('pasar_koin');
      expect(summary!.feverTriggered).toBe(true);
      const results = game.getResults();
      game.end();
      return results;
    };

    const resultsA = runMatch(2026);
    const resultsB = runMatch(2026);
    expect(resultsA).toHaveLength(3);
    expect(resultsA).toEqual(resultsB);
  });
});
