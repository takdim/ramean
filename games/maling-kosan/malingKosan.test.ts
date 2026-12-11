import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { getMalingMap, MALING_MAPS } from './levels';
import {
  buildMalingSummary,
  computeMalingResults,
  createMalingState,
  getBagSlotsUsed,
  getPlayerContextActions,
  hasLineOfSight,
  setMalingSecondaryB,
  setMalingStick,
  stepMalingSimulation,
  triggerMalingPrimaryA,
  type MalingSimEvent,
} from './simulation';

const MOCK_PLAYERS: PlayerPublic[] = [
  { id: 'p1', name: 'Budi', avatar: 'ceria', color: '#FF6B4A', connected: true, lastSeen: 0 },
  { id: 'p2', name: 'Siti', avatar: 'centil', color: '#4CC9F0', connected: true, lastSeen: 0 },
  { id: 'p3', name: 'Doni', avatar: 'ambis', color: '#FFD23F', connected: true, lastSeen: 0 },
];

function stepSeconds(state: ReturnType<typeof createMalingState>, seconds: number): MalingSimEvent[] {
  const all: MalingSimEvent[] = [];
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) {
    all.push(...stepMalingSimulation(state, 1 / 60));
  }
  return all;
}

describe('Maling Kosan 3D simulation', () => {
  it('validates all 5 themed maps have guards, loot pads, hide spots, and getaway zones', () => {
    expect(MALING_MAPS).toHaveLength(5);
    for (const map of MALING_MAPS) {
      expect(map.guards.length).toBeGreaterThanOrEqual(2);
      expect(map.lootPads.length).toBeGreaterThanOrEqual(8);
      expect(map.hideSpots.length).toBeGreaterThanOrEqual(4);
      expect(map.getawayZone.w).toBeGreaterThan(4);
    }
  });

  it('picks up loot respecting 3-slot bag weight and auto-banks with Borongan combo in getaway zone', () => {
    const map = getMalingMap('kosan');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 42, {
      countdownSec: 0,
    });
    const p1 = state.players[0]!;

    // Place 2 items totaling 3 slots (1-slot indomie + 2-slot kulkas) near p1
    state.lootItems = [
      {
        id: 'test-1',
        kind: 'indomie',
        x: 0,
        z: 3.0,
        y: 0.35,
        padId: null,
        flightTimer: 0,
        flightDuration: 0,
        startX: 0,
        startZ: 3.0,
        targetX: 0,
        targetZ: 3.0,
        pickupLockTimer: 0,
        bobPhase: 0,
      },
      {
        id: 'test-2',
        kind: 'kulkas',
        x: 0.4,
        z: 3.0,
        y: 0.35,
        padId: null,
        flightTimer: 0,
        flightDuration: 0,
        startX: 0.4,
        startZ: 3.0,
        targetX: 0.4,
        targetZ: 3.0,
        pickupLockTimer: 0,
        bobPhase: 0,
      },
    ];
    p1.x = 0.2;
    p1.z = 3.2;

    expect(getPlayerContextActions(state, p1.id).primary).toBe('pickup');
    const ev1 = triggerMalingPrimaryA(state, p1.id);
    const ev2 = triggerMalingPrimaryA(state, p1.id);
    expect(ev1.some((e) => e.type === 'pickup')).toBe(true);
    expect(ev2.some((e) => e.type === 'pickup')).toBe(true);
    expect(getBagSlotsUsed(p1)).toBe(3);

    // Move player into getaway zone -> auto-banks with 1.35x Borongan combo!
    p1.x = map.getawayZone.x;
    p1.z = map.getawayZone.z;
    const bankEvs = stepMalingSimulation(state, 1 / 60);
    const bankEv = bankEvs.find((e) => e.type === 'bank');
    expect(bankEv).toBeDefined();
    expect(bankEv?.type === 'bank' && bankEv.combo).toBe(true);
    // (100 + 380) * 1.35 = 648
    expect(p1.score).toBe(648);
    expect(p1.carriedLoot).toHaveLength(0);
    expect(p1.itemsBanked).toBe(2);
  });

  it('allows hiding in a cardboard box to evade a guard flashlight right in front of it', () => {
    const map = getMalingMap('kosan');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 99, {
      countdownSec: 0,
    });
    const p1 = state.players[0]!;
    const spot = map.hideSpots[0]!;
    p1.x = spot.x + 0.3;
    p1.z = spot.z;
    // Clear loot nearby so primary A targets hide spot
    state.lootItems = [];

    expect(getPlayerContextActions(state, p1.id).primary).toBe('hide');
    const enterEvs = triggerMalingPrimaryA(state, p1.id);
    expect(enterEvs.some((e) => e.type === 'hide' && e.entering)).toBe(true);
    expect(p1.hiddenInSpotId).toBe(spot.id);
    expect(getPlayerContextActions(state, p1.id).primary).toBe('unhide');

    // Point guard directly at the hiding spot at close range
    const guard = state.guards[0]!;
    guard.x = spot.x;
    guard.z = spot.z - 2.0;
    guard.facing = Math.PI / 2;

    stepSeconds(state, 0.4);
    expect(p1.bustTimer).toBe(0);
    expect(guard.aiState).not.toBe('chase');

    // Tap A again to exit
    const exitEvs = triggerMalingPrimaryA(state, p1.id);
    expect(exitEvs.some((e) => e.type === 'hide' && !e.entering)).toBe(true);
    expect(p1.hiddenInSpotId).toBeNull();
  });

  it('shoves rival player, knocks 1 loot loose, and awards Betrayal Bonus when guard busts victim', () => {
    const map = getMalingMap('kosan');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 7, {
      countdownSec: 0,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    p1.x = 0;
    p1.z = 1.0;
    p2.x = 1.1;
    p2.z = 1.0;
    p2.carriedLoot = ['indomie', 'gitar'];

    expect(getPlayerContextActions(state, p1.id).secondary).toBe('shove');
    const shoveEvs = setMalingSecondaryB(state, p1.id, true);
    expect(shoveEvs.some((e) => e.type === 'shove' && e.droppedKind === 'gitar')).toBe(true);
    expect(p2.carriedLoot).toEqual(['indomie']);
    expect(p2.lastShovedBy).toBe(p1.id);
    expect(p1.shovesLanded).toBe(1);

    // Move guard right onto shoved victim -> Bust + Betrayal Bonus!
    const guard = state.guards[0]!;
    guard.x = p2.x + 0.3;
    guard.z = p2.z;
    const bustEvs = stepMalingSimulation(state, 1 / 60);
    const bust = bustEvs.find((e) => e.type === 'bust');
    expect(bust).toBeDefined();
    expect(bust?.type === 'bust' && bust.betrayerId).toBe(p1.id);
    expect(p1.betrayals).toBe(1);
    expect(p1.score).toBe(state.config.betrayalBonusPoints);
    expect(p2.bustTimer).toBeGreaterThan(0);
    expect(p2.carriedLoot).toHaveLength(0);
  });

  it('throws parabolic Decoy Can on B release and lures patrolling guard to investigate', () => {
    const map = getMalingMap('kosan');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 12, {
      countdownSec: 0,
    });
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;
    // Keep p2 far away so B aims decoy can instead of shoving
    p1.x = 0;
    p1.z = 2.0;
    p1.facing = -Math.PI / 2;
    p2.x = -8.0;
    p2.z = 5.0;

    // Place guard within sound radius of landing spot (~0, -1.5)
    const guard = state.guards[0]!;
    guard.x = 2.5;
    guard.z = -1.5;
    guard.facing = 0; // Looking away

    setMalingSecondaryB(state, p1.id, true);
    expect(p1.isAimingCan).toBe(true);
    stepSeconds(state, 0.25);
    const throwEvs = setMalingSecondaryB(state, p1.id, false);
    expect(throwEvs.some((e) => e.type === 'can_throw')).toBe(true);
    expect(p1.cansThrown).toBe(1);

    // Step until can lands
    const flightEvs = stepSeconds(state, 0.7);
    expect(flightEvs.some((e) => e.type === 'can_land')).toBe(true);
    expect(guard.aiState).toBe('suspicious');
  });

  it('emits creak noise when running on creaky boards but stays silent when sneaking slowly', () => {
    const map = getMalingMap('kosan');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 55, {
      countdownSec: 0,
    });
    const p1 = state.players[0]!;
    const cz = map.creakZones[0]!;
    // Move guards far away
    state.guards.forEach((g) => {
      g.x = 10;
      g.z = 4;
    });

    p1.x = cz.x;
    p1.z = cz.z;
    // Slow sneak (stick magnitude <= 0.52) -> no creak!
    setMalingStick(state, p1.id, 0.35, 0);
    const sneakEvs = stepSeconds(state, 0.3);
    expect(sneakEvs.some((e) => e.type === 'creak')).toBe(false);

    // Full sprint -> triggers creak!
    p1.x = cz.x;
    p1.z = cz.z;
    setMalingStick(state, p1.id, 1.0, 0);
    const runEvs = stepSeconds(state, 0.2);
    expect(runEvs.some((e) => e.type === 'creak')).toBe(true);
  });

  it('blocks guard line-of-sight behind walls, disables lasers via switch, and dodges lasers via roll', () => {
    const map = getMalingMap('museum');
    const state = createMalingState(MOCK_PLAYERS.slice(0, 2), map, 'rebutan', 77, {
      countdownSec: 0,
    });

    // Wall blocks line of sight across central vault wall mu-v1 (x=-4.0, z=-5.4)
    expect(hasLineOfSight(-5.5, -5.4, -2.5, -5.4, map.walls)).toBe(false);
    expect(hasLineOfSight(-1.0, 2.0, 1.0, 2.0, map.walls)).toBe(true);

    // Dodge roll passes through active laser mu-las1 (z=-3.5) without zap!
    const p1 = state.players[0]!;
    state.lootItems = [];
    p1.x = 0;
    p1.z = -3.1;
    p1.facing = -Math.PI / 2;
    setMalingStick(state, p1.id, 0, -1);
    const rollEvs = triggerMalingPrimaryA(state, p1.id);
    expect(rollEvs.some((e) => e.type === 'roll')).toBe(true);
    const moveEvs = stepSeconds(state, 0.25);
    expect(moveEvs.some((e) => e.type === 'laser_zap')).toBe(false);

    // Flip power switch -> disables CCTV & Lasers
    const sw = state.switches[0]!;
    p1.x = sw.def.x;
    p1.z = sw.def.z;
    p1.rollTimer = 0;
    const swEvs = triggerMalingPrimaryA(state, p1.id);
    expect(swEvs.some((e) => e.type === 'switch_flip')).toBe(true);
    expect(state.securityDisabledTimer).toBeGreaterThan(4);
    stepMalingSimulation(state, 1 / 60);
    expect(state.lasers.every((l) => !l.active)).toBe(true);
  });

  it('triggers Sultan Rush 2x points in final 25s and builds co-op Komplotan summary & stars', () => {
    const map = getMalingMap('sultan');
    const state = createMalingState(MOCK_PLAYERS, map, 'komplotan', 123, {
      countdownSec: 0,
      matchDurationSec: 26,
      sultanRushSec: 25,
    });

    const rushEvs = stepSeconds(state, 1.2);
    expect(rushEvs.some((e) => e.type === 'sultan_rush')).toBe(true);
    expect(state.sultanRushActive).toBe(true);
    expect(state.lootItems.some((it) => it.isSultanSpecial)).toBe(true);

    // Co-op bank score triggers stars
    const p1 = state.players[0]!;
    p1.carriedLoot = ['brankas'];
    p1.x = map.getawayZone.x;
    p1.z = map.getawayZone.z;
    stepMalingSimulation(state, 1 / 60);
    // 600 * 2x (Sultan Rush) = 1200
    expect(state.teamScore).toBe(1200);

    // Boost another player in komplotan mode
    const p2 = state.players[1]!;
    p2.x = p1.x + 0.8;
    p2.z = p1.z;
    const boostEvs = setMalingSecondaryB(state, p1.id, true);
    expect(boostEvs.some((e) => e.type === 'boost')).toBe(true);
    expect(p2.speedBoostTimer).toBeGreaterThan(0);

    state.teamScore = 4500;
    const results = computeMalingResults(state);
    expect(results.every((r) => r.rank === 1 && r.score === 4500)).toBe(true);

    const summary = buildMalingSummary(state);
    expect(summary.stars).toBe(2);
    expect(summary.kingThiefName).toBe('Budi');
  });
});
