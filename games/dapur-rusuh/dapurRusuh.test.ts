import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { DAPUR_RUSUH_CONFIG } from './config';
import {
  ALL_LEVELS,
  RECIPES,
  getLevelDefinition,
  getRecipesForLevel,
  matchRecipeExact,
  validateLevelData,
  validateRecipesData,
} from './data';
import { applyLevelResultPure, isLevelUnlocked } from './campaign';
import {
  buildDapurSummary,
  computeStars,
  createCleanPlate,
  createDapurState,
  interactPrimaryPure,
  replayDapurMatch,
  setDapurActionHold,
  setDapurStick,
  stepDapurSimulation,
  tileKey,
  type CookwareItem,
  type LoggedDapurInput,
} from './simulation';

function makeChefs(count: number): PlayerPublic[] {
  const names = ['Udin', 'Sasa', 'Bimo', 'Kiki'];
  const colors = ['#FF6B4A', '#4CC9F0', '#A6E22E', '#9B6BFF'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `Koki${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: 0,
  }));
}

function positionChefFacing(
  state: ReturnType<typeof createDapurState>,
  playerId: string,
  targetCol: number,
  targetRow: number,
) {
  const chef = state.chefs.find((c) => c.playerId === playerId)!;
  // Stand 0.7 tiles from the center of the target station on an adjacent floor side
  if (targetRow === 0) {
    chef.x = targetCol + 0.5;
    chef.y = 1.45;
    chef.facingX = 0;
    chef.facingY = -1;
  } else if (targetRow === state.level.rows - 1) {
    chef.x = targetCol + 0.5;
    chef.y = targetRow - 0.45;
    chef.facingX = 0;
    chef.facingY = 1;
  } else if (targetCol === 0) {
    chef.x = 1.45;
    chef.y = targetRow + 0.5;
    chef.facingX = -1;
    chef.facingY = 0;
  } else if (targetCol === state.level.cols - 1) {
    chef.x = targetCol - 0.45;
    chef.y = targetRow + 0.5;
    chef.facingX = 1;
    chef.facingY = 0;
  } else {
    chef.x = targetCol + 0.5;
    chef.y = targetRow + 1.45;
    chef.facingX = 0;
    chef.facingY = -1;
  }
}

describe('Dapur Rusuh cooperative simulation & pure kitchen rules', () => {
  const level = getLevelDefinition('warung-kota');

  it('validates level and recipe JSON with readable errors on malformed input', () => {
    expect(ALL_LEVELS.length).toBeGreaterThanOrEqual(5);
    expect(RECIPES.map((r) => r.id)).toEqual([
      'es_teh',
      'mie_rebus',
      'nasi_goreng',
      'sate',
      'bakso',
      'gado_gado',
    ]);

    expect(() => validateRecipesData({})).toThrow(/recipes/i);
    expect(() =>
      validateRecipesData({
        recipes: [
          {
            id: 'bad',
            name: 'Bad',
            icon: '❓',
            cookware: 'microwave',
            cookTimeSec: 1,
            baseScore: 10,
            orderDurationSec: 30,
            ingredients: [{ id: 'teh', prep: 'raw' }],
          },
        ],
      }),
    ).toThrow(/cookware/i);

    expect(() => validateLevelData({ id: 'x', name: 'X', cols: 2, rows: 2 })).toThrow(/cols/i);
    expect(() =>
      validateLevelData({
        ...level,
        starThresholds: [500, 300, 200],
      }),
    ).toThrow(/starThresholds/i);
  });

  it('matches recipes order-independently for Es Teh, Mie Rebus, and Nasi Goreng', () => {
    expect(
      matchRecipeExact(
        RECIPES,
        [
          { id: 'es', prep: 'raw' },
          { id: 'teh', prep: 'raw' },
        ],
        'none',
      )?.id,
    ).toBe('es_teh');

    expect(
      matchRecipeExact(
        RECIPES,
        [
          { id: 'sawi', prep: 'chopped' },
          { id: 'telur', prep: 'raw' },
          { id: 'mie', prep: 'raw' },
        ],
        'pot',
      )?.id,
    ).toBe('mie_rebus');

    expect(
      matchRecipeExact(
        RECIPES,
        [
          { id: 'telur', prep: 'raw' },
          { id: 'sawi', prep: 'chopped' },
          { id: 'nasi', prep: 'raw' },
        ],
        'pan',
      )?.id,
    ).toBe('nasi_goreng');

    // Unchopped sawi does NOT match Mie Rebus
    expect(
      matchRecipeExact(
        RECIPES,
        [
          { id: 'sawi', prep: 'raw' },
          { id: 'telur', prep: 'raw' },
          { id: 'mie', prep: 'raw' },
        ],
        'pot',
      ),
    ).toBeNull();
  });

  it('validates pick-up/place across stations, chopping on talenan, and teammate handover', () => {
    const state = createDapurState(makeChefs(2), level, 101, { countdownSec: 0 });
    const chef = state.chefs[0]!;

    // Pick up sawi from peti_bahan (col 3, row 8)
    positionChefFacing(state, 'p1', 3, 8);
    interactPrimaryPure(state, 'p1');
    expect(chef.heldItem).toEqual({ kind: 'ingredient', id: 'sawi', prep: 'raw' });

    // Place sawi onto talenan (col 4, row 0)
    positionChefFacing(state, 'p1', 4, 0);
    interactPrimaryPure(state, 'p1');
    expect(chef.heldItem).toBeNull();
    expect(state.stations.get(tileKey(4, 0))?.item).toEqual({
      kind: 'ingredient',
      id: 'sawi',
      prep: 'raw',
    });

    // Hold B for 2.0s -> chops sawi to 'chopped' and increments completedSteps!
    setDapurActionHold(state, 'p1', true);
    let chopped = false;
    for (let i = 0; i < 125; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'chop_complete')) chopped = true;
    }
    setDapurActionHold(state, 'p1', false);
    expect(chopped).toBe(true);
    expect(state.stations.get(tileKey(4, 0))?.item).toEqual({
      kind: 'ingredient',
      id: 'sawi',
      prep: 'chopped',
    });
    expect(chef.completedSteps).toBe(1);

    // Pick up chopped sawi and test direct handover to teammate p2 in open floor
    interactPrimaryPure(state, 'p1');
    chef.x = 5.0;
    chef.y = 2.5;
    chef.facingX = 1;
    chef.facingY = 0;
    state.chefs[1]!.x = 5.85;
    state.chefs[1]!.y = 2.5;
    const handoverEvs = interactPrimaryPure(state, 'p1');
    expect(handoverEvs.some((e) => e.type === 'handover')).toBe(true);
    expect(chef.heldItem).toBeNull();
    expect(state.chefs[1]!.heldItem).toEqual({
      kind: 'ingredient',
      id: 'sawi',
      prep: 'chopped',
    });

    // Non-choppable ingredient (teh) cannot be placed onto talenan
    chef.heldItem = { kind: 'ingredient', id: 'teh', prep: 'raw' };
    positionChefFacing(state, 'p1', 4, 0);
    interactPrimaryPure(state, 'p1');
    expect(chef.heldItem).not.toBeNull();
  });

  it('progresses stove cooking -> ready -> burn warning -> burnt (gosong) -> trash & 3s cleaning wait', () => {
    const state = createDapurState(makeChefs(2), level, 202, { countdownSec: 0 });
    const chef = state.chefs[0]!;
    const potStove = state.stations.get(tileKey(1, 0))!; // kompor with pot

    // Add mie + telur + chopped sawi to pot on stove
    positionChefFacing(state, 'p1', 1, 0);
    chef.heldItem = { kind: 'ingredient', id: 'mie', prep: 'raw' };
    interactPrimaryPure(state, 'p1');
    chef.heldItem = { kind: 'ingredient', id: 'telur', prep: 'raw' };
    interactPrimaryPure(state, 'p1');
    chef.heldItem = { kind: 'ingredient', id: 'sawi', prep: 'chopped' };
    interactPrimaryPure(state, 'p1');

    const pot = potStove.item as CookwareItem;
    expect(pot.state).toBe('cooking');
    expect(pot.dishId).toBe('mie_rebus');

    // Step 6.6s -> becomes ready
    let sawReady = false;
    for (let i = 0; i < 400; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'cook_ready')) sawReady = true;
    }
    expect(sawReady).toBe(true);
    expect(pot.state).toBe('ready');

    // Leave on stove past burnGraceSec (5.5s) -> warning then burnt (gosong)!
    let sawWarning = false;
    let sawBurnt = false;
    for (let i = 0; i < 360; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'burn_warning')) sawWarning = true;
      if (evs.some((e) => e.type === 'cook_burnt')) sawBurnt = true;
    }
    expect(sawWarning).toBe(true);
    expect(sawBurnt).toBe(true);
    expect(pot.state).toBe('burnt');

    // Pick up burnt pot, empty at tempat_sampah (col 12, row 6) -> enters 3s cleaning state!
    interactPrimaryPure(state, 'p1');
    expect(chef.heldItem?.kind).toBe('cookware');
    positionChefFacing(state, 'p1', 12, 6);
    interactPrimaryPure(state, 'p1');
    const heldAfterTrash = chef.heldItem as unknown as CookwareItem;
    expect(heldAfterTrash.state).toBe('cleaning');
    expect(heldAfterTrash.cleanTimerSec).toBe(DAPUR_RUSUH_CONFIG.burntCleanSec);

    // Wait 3.1s -> becomes clean & idle again!
    for (let i = 0; i < 190; i += 1) {
      stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    expect((chef.heldItem as unknown as CookwareItem).state).toBe('idle');
  });

  it('completes full dish serving, 5s dirty plate return, wastafel washing, wrong-dish rejection, and order expiry', () => {
    const state = createDapurState(makeChefs(2), level, 303, { countdownSec: 0 });
    const chef = state.chefs[0]!;
    const rack = state.stations.get(tileKey(11, 0))!;
    const dirtyCounter = state.stations.get(tileKey(12, 1))!;
    const sink = state.stations.get(tileKey(10, 0))!;
    expect(rack.cleanPlateCount).toBe(4);

    // Force an Es Teh order
    state.orders = [{ id: 1, recipeId: 'es_teh', timeRemainingSec: 30, durationSec: 45 }];

    // Take clean plate from rak_piring (4 -> 3)
    positionChefFacing(state, 'p1', 11, 0);
    interactPrimaryPure(state, 'p1');
    expect(rack.cleanPlateCount).toBe(3);

    // Assemble Es Teh (teh + es) and serve at loket_antar (col 12, row 3)
    positionChefFacing(state, 'p1', 0, 2); // teh
    interactPrimaryPure(state, 'p1');
    positionChefFacing(state, 'p1', 0, 3); // es
    interactPrimaryPure(state, 'p1');
    expect(chef.heldItem?.kind === 'plate' && chef.heldItem.dishId).toBe('es_teh');

    positionChefFacing(state, 'p1', 12, 3);
    const serveEvs = interactPrimaryPure(state, 'p1');
    expect(serveEvs.some((e) => e.type === 'order_served' && e.recipeId === 'es_teh')).toBe(true);
    expect(state.teamScore).toBeGreaterThanOrEqual(80);
    expect(state.ordersServed).toBe(1);
    expect(state.pendingPlateReturns).toHaveLength(1);

    // After 5.1s, dirty plate returns to meja_kotor!
    for (let i = 0; i < 310; i += 1) {
      stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    expect(dirtyCounter.dirtyPlateCount).toBe(1);

    // Pick up dirty plate, put in wastafel, hold B 2.2s -> clean plate back on rak_piring (3 -> 4)!
    positionChefFacing(state, 'p1', 12, 1);
    interactPrimaryPure(state, 'p1');
    positionChefFacing(state, 'p1', 10, 0);
    interactPrimaryPure(state, 'p1');
    expect(sink.dirtyPlateCount).toBe(1);

    setDapurActionHold(state, 'p1', true);
    for (let i = 0; i < 140; i += 1) {
      stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    setDapurActionHold(state, 'p1', false);
    expect(sink.dirtyPlateCount).toBe(0);
    expect(rack.cleanPlateCount).toBe(4);

    // Serving wrong dish -> rejected & immediately returned as dirty plate!
    state.orders = [{ id: 2, recipeId: 'mie_rebus', timeRemainingSec: 40, durationSec: 60 }];
    const wrongPlate = createCleanPlate();
    wrongPlate.dishId = 'es_teh';
    chef.heldItem = wrongPlate;
    positionChefFacing(state, 'p1', 12, 3);
    const rejEvs = interactPrimaryPure(state, 'p1');
    expect(rejEvs.some((e) => e.type === 'serve_rejected')).toBe(true);
    expect(dirtyCounter.dirtyPlateCount).toBe(1);

    // Expiring an order applies penalty and increments ordersMissed
    const scoreBefore = state.teamScore;
    state.orders = [{ id: 3, recipeId: 'es_teh', timeRemainingSec: 0.05, durationSec: 45 }];
    const expEvs = stepDapurSimulation(state, 0.1);
    expect(expEvs.some((e) => e.type === 'order_expired')).toBe(true);
    expect(state.ordersMissed).toBe(1);
    expect(state.teamScore).toBe(Math.max(0, scoreBefore - DAPUR_RUSUH_CONFIG.expiredOrderPenalty));
  });

  it('computes 1/2/3 star thresholds, MVP by completedSteps, and replays deterministically from seed + input log', () => {
    expect(computeStars(100, [250, 500, 850])).toBe(0);
    expect(computeStars(250, [250, 500, 850])).toBe(1);
    expect(computeStars(520, [250, 500, 850])).toBe(2);
    expect(computeStars(900, [250, 500, 850])).toBe(3);

    const chefs = makeChefs(3);
    const s = createDapurState(chefs, level, 555, { countdownSec: 0 });
    s.teamScore = 600;
    s.chefs[0]!.completedSteps = 3;
    s.chefs[1]!.completedSteps = 7;
    s.chefs[2]!.completedSteps = 4;
    const summary = buildDapurSummary(s);
    expect(summary.stars).toBe(2);
    expect(summary.mvpPlayerId).toBe('p2');
    expect(summary.mvpSteps).toBe(7);

    // Deterministic replay check
    const log: LoggedDapurInput[] = [
      { tick: 2, playerId: 'p1', kind: 'stick', x: -1, y: 0 },
      { tick: 40, playerId: 'p1', kind: 'a' },
      { tick: 50, playerId: 'p2', kind: 'stick', x: 0, y: -1 },
      { tick: 80, playerId: 'p2', kind: 'b', pressed: true },
      { tick: 120, playerId: 'p2', kind: 'b', pressed: false },
    ];
    const r1 = replayDapurMatch(chefs, level, 777, { countdownSec: 0 }, log, 160);
    const r2 = replayDapurMatch(chefs, level, 777, { countdownSec: 0 }, log, 160);
    expect(r1.chefs.map((c) => ({ x: c.x, y: c.y, held: c.heldItem }))).toEqual(
      r2.chefs.map((c) => ({ x: c.x, y: c.y, held: c.heldItem })),
    );
    expect(r1.orders).toEqual(r2.orders);
  });

  it('loads all 5 JSON campaign levels cleanly and supports Sate (grill), Bakso (simmer_pot), and Gado-gado (bowl)', () => {
    expect(ALL_LEVELS.length).toBe(5);
    expect(ALL_LEVELS.map((l) => l.id)).toEqual([
      'warung-kota',
      'gerobak-tengah',
      'dapur-pabrik',
      'gang-kucing',
      'pasar-malam',
    ]);

    // Verify every level has every ingredient crate & cookware needed by its allowed recipes
    for (const lvl of ALL_LEVELS) {
      const lvlRecipes = getRecipesForLevel(lvl, RECIPES);
      expect(lvlRecipes.length).toBeGreaterThanOrEqual(3);
      const crates = new Set(
        lvl.stations.filter((s) => s.type === 'peti_bahan').map((s) => s.ingredientId),
      );
      const cookware = new Set(lvl.stations.map((s) => s.cookware).filter(Boolean));
      for (const r of lvlRecipes) {
        if (r.cookware !== 'none') {
          expect(cookware.has(r.cookware)).toBe(true);
        }
        for (const ing of r.ingredients) {
          expect(crates.has(ing.id)).toBe(true);
        }
      }
    }

    // Sate on panggangan (grill)
    const sateMatch = matchRecipeExact(
      RECIPES,
      [
        { id: 'kacang', prep: 'raw' },
        { id: 'ayam', prep: 'chopped' },
      ],
      'grill',
    );
    expect(sateMatch?.id).toBe('sate');

    // Bakso in simmer_pot
    const baksoMatch = matchRecipeExact(
      RECIPES,
      [
        { id: 'sawi', prep: 'chopped' },
        { id: 'bakso', prep: 'raw' },
        { id: 'mie', prep: 'raw' },
      ],
      'simmer_pot',
    );
    expect(baksoMatch?.id).toBe('bakso');

    // Gado-gado cold instant assembly in bowl (ready immediately, never burns!)
    const lvl4 = getLevelDefinition('gang-kucing');
    const st4 = createDapurState(makeChefs(2), lvl4, 808, { countdownSec: 0 });
    const chef = st4.chefs[0]!;
    const bowlStation = st4.stations.get(tileKey(6, 0))!;
    expect(bowlStation.item?.kind).toBe('cookware');
    const bowl = bowlStation.item as CookwareItem;
    expect(bowl.cookware).toBe('bowl');

    positionChefFacing(st4, 'p1', 6, 0);
    chef.heldItem = { kind: 'ingredient', id: 'sawi', prep: 'chopped' };
    interactPrimaryPure(st4, 'p1');
    chef.heldItem = { kind: 'ingredient', id: 'tahu', prep: 'chopped' };
    interactPrimaryPure(st4, 'p1');
    chef.heldItem = { kind: 'ingredient', id: 'kacang', prep: 'raw' };
    interactPrimaryPure(st4, 'p1');

    expect(bowl.state).toBe('ready');
    expect(bowl.dishId).toBe('gado_gado');

    // Step 15 seconds — bowl must stay ready and never burn!
    for (let i = 0; i < 900; i += 1) {
      stepDapurSimulation(st4, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    expect(bowl.state).toBe('ready');
  });

  it('runs moving counter, conveyor belt, kucing lewat, and mati lampu hazards (2x frequency in Mode Kacau)', () => {
    // 1) Moving counter slides back and forth & doubles speed in Mode Kacau
    const lvl2 = getLevelDefinition('gerobak-tengah');
    const normalMc = createDapurState(makeChefs(2), lvl2, 11, { countdownSec: 0 });
    const chaosMc = createDapurState(makeChefs(2), lvl2, 11, { countdownSec: 0 }, undefined, {
      chaosMode: true,
    });
    for (let i = 0; i < 180; i += 1) {
      stepDapurSimulation(normalMc, DAPUR_RUSUH_CONFIG.fixedDt);
      stepDapurSimulation(chaosMc, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    // After 3s, normal (period 12s -> 1/4 period -> offset 1.5), chaos (period 6s -> 1/2 period -> offset 3.0)
    expect(normalMc.movingCounter!.offset).toBeCloseTo(1.5, 1);
    expect(chaosMc.movingCounter!.offset).toBeCloseTo(3.0, 1);

    // 2) Conveyor belt transports placed item to downstream tile
    const lvl3 = getLevelDefinition('dapur-pabrik');
    const cbState = createDapurState(makeChefs(2), lvl3, 22, { countdownSec: 0 });
    const startBelt = cbState.stations.get(tileKey(3, 4))!;
    const nextBelt = cbState.stations.get(tileKey(4, 4))!;
    startBelt.item = { kind: 'ingredient', id: 'bakso', prep: 'raw' };
    for (let i = 0; i < 90; i += 1) {
      stepDapurSimulation(cbState, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    expect(startBelt.item).toBeNull();
    expect(nextBelt.item?.kind).toBe('ingredient');

    // 3) Kucing lewat steals unattended item from counter and flees off-map
    const lvl4 = getLevelDefinition('gang-kucing');
    const catState = createDapurState(makeChefs(2), lvl4, 33, { countdownSec: 0 }, undefined, {
      chaosMode: true,
    });
    const counter = catState.stations.get(tileKey(5, 4))!;
    counter.item = { kind: 'ingredient', id: 'ayam', prep: 'raw' };
    let sawSpawn = false;
    let sawStole = false;
    for (let i = 0; i < 900; i += 1) {
      const evs = stepDapurSimulation(catState, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'cat_spawned')) sawSpawn = true;
      if (evs.some((e) => e.type === 'cat_stole')) sawStole = true;
    }
    expect(sawSpawn).toBe(true);
    expect(sawStole).toBe(true);
    expect(counter.item).toBeNull();

    // 4) Mati lampu dims for 5 seconds and pauses cooking stations while active
    const lvl5 = getLevelDefinition('pasar-malam');
    const mlState = createDapurState(makeChefs(2), lvl5, 44, { countdownSec: 0 }, undefined, {
      chaosMode: true,
    });
    const grillSt = mlState.stations.get(tileKey(1, 0))!;
    const grill = grillSt.item as CookwareItem;
    // Start grilling sate
    grill.ingredients = [
      { id: 'ayam', prep: 'chopped' },
      { id: 'kacang', prep: 'raw' },
    ];
    grill.state = 'cooking';
    grill.dishId = 'sate';
    grill.cookDurationSec = 6.5;
    grill.cookTimerSec = 1.0;

    // Fast-forward blackout cooldown right before trigger
    mlState.blackoutCooldownSec = 0.01;
    const startEvs = stepDapurSimulation(mlState, DAPUR_RUSUH_CONFIG.fixedDt);
    expect(startEvs.some((e) => e.type === 'blackout_start')).toBe(true);
    expect(mlState.blackoutRemainingSec).toBeCloseTo(5.0, 1);

    const timerAtBlackoutStart = grill.cookTimerSec;
    // Step 2 seconds during blackout -> cooking must stay paused!
    for (let i = 0; i < 120; i += 1) {
      stepDapurSimulation(mlState, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    expect(grill.cookTimerSec).toBe(timerAtBlackoutStart);

    // Finish remaining 3.1s of blackout -> blackout ends and cooking resumes!
    let sawEnd = false;
    for (let i = 0; i < 200; i += 1) {
      const evs = stepDapurSimulation(mlState, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'blackout_end')) sawEnd = true;
    }
    expect(sawEnd).toBe(true);
    expect(grill.cookTimerSec).toBeGreaterThan(timerAtBlackoutStart);
  });

  it('unlocks campaign levels sequentially when previous level earns >= 1 star', () => {
    let progress = {};
    expect(isLevelUnlocked(0, ALL_LEVELS, progress)).toBe(true);
    expect(isLevelUnlocked(1, ALL_LEVELS, progress)).toBe(false);

    // Earning 0 stars does NOT unlock level 2
    const r0 = applyLevelResultPure(progress, ALL_LEVELS, 'warung-kota', 0, 120);
    progress = r0.nextProgress;
    expect(r0.unlockedNextLevelName).toBeNull();
    expect(isLevelUnlocked(1, ALL_LEVELS, progress)).toBe(false);

    // Earning 1 star on level 1 unlocks level 2 (Gerobak Tengah), level 3 still locked
    const r1 = applyLevelResultPure(progress, ALL_LEVELS, 'warung-kota', 1, 300);
    progress = r1.nextProgress;
    expect(r1.unlockedNextLevelName).toBe('Gerobak Tengah');
    expect(isLevelUnlocked(1, ALL_LEVELS, progress)).toBe(true);
    expect(isLevelUnlocked(2, ALL_LEVELS, progress)).toBe(false);
  });

  it('supports 3D ingredient throwing (teammate catch, slam-dunk into pot, and floor pickup)', () => {
    const state = createDapurState(makeChefs(2), level, 909, { countdownSec: 0 });
    const p1 = state.chefs[0]!;
    const p2 = state.chefs[1]!;

    // 1) Throw chopped sawi from p1 to teammate p2 -> mid-flight catch!
    p1.x = 3.0;
    p1.y = 2.5;
    p1.facingX = 1;
    p1.facingY = 0;
    p1.heldItem = { kind: 'ingredient', id: 'sawi', prep: 'chopped' };

    p2.x = 5.4;
    p2.y = 2.5;
    p2.heldItem = null;

    setDapurActionHold(state, 'p1', true);
    let sawThrown = false;
    let sawCaught = false;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'item_thrown')) sawThrown = true;
      if (evs.some((e) => e.type === 'throw_caught')) sawCaught = true;
    }
    setDapurActionHold(state, 'p1', false);

    expect(sawThrown).toBe(true);
    expect(sawCaught).toBe(true);
    expect(p1.heldItem).toBeNull();
    expect(p2.heldItem).toEqual({ kind: 'ingredient', id: 'sawi', prep: 'chopped' });
    expect(state.throwsCompleted).toBe(1);

    // 2) Slam-dunk throw directly into pot on kompor (col 1, row 0)!
    p1.x = 1.5;
    p1.y = 2.5;
    p1.facingX = 0;
    p1.facingY = -1;
    p1.heldItem = { kind: 'ingredient', id: 'mie', prep: 'raw' };

    setDapurActionHold(state, 'p1', true);
    let sawDunk = false;
    for (let i = 0; i < 35; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'throw_dunked')) sawDunk = true;
    }
    setDapurActionHold(state, 'p1', false);

    expect(sawDunk).toBe(true);
    expect(state.dunkThrows).toBe(1);
    expect(state.teamScore).toBeGreaterThanOrEqual(DAPUR_RUSUH_CONFIG.throwDunkBonus);
    const pot = state.stations.get(tileKey(1, 0))!.item as CookwareItem;
    expect(pot.ingredients).toEqual([{ id: 'mie', prep: 'raw' }]);

    // 3) Throw onto open floor & pick up cleanly with Button A
    p2.x = 10.5;
    p2.y = 6.5;
    p1.x = 4.0;
    p1.y = 6.5;
    p1.facingX = 1;
    p1.facingY = 0;
    p1.heldItem = { kind: 'ingredient', id: 'telur', prep: 'raw' };

    setDapurActionHold(state, 'p1', true);
    for (let i = 0; i < 35; i += 1) {
      stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
    }
    setDapurActionHold(state, 'p1', false);

    expect(state.floorItems.length).toBe(1);
    const dropped = state.floorItems[0]!;
    p1.x = dropped.x - 0.3;
    p1.y = dropped.y;
    p1.heldItem = null;
    const pickEvs = interactPrimaryPure(state, 'p1');
    expect(pickEvs.some((e) => e.type === 'item_picked')).toBe(true);
    expect(p1.heldItem).toEqual({ kind: 'ingredient', id: 'telur', prep: 'raw' });
    expect(state.floorItems.length).toBe(0);
  });

  it('triggers Chef Dash on Button B and scares away Kucing Lewat while recovering stolen items', () => {
    const lvl4 = getLevelDefinition('gang-kucing');
    const state = createDapurState(makeChefs(2), lvl4, 414, { countdownSec: 0 });
    const chef = state.chefs[0]!;
    chef.x = 4.0;
    chef.y = 2.5;
    chef.facingX = 1;
    chef.facingY = 0;
    chef.heldItem = null;

    // Place alley cat right ahead carrying a stolen raw ayam
    state.cat = {
      x: 5.2,
      y: 2.5,
      facingX: -1,
      speedTilesPerSec: 2.5,
      phase: 'stalking',
      targetKey: null,
      exitX: -1,
      exitY: 2.5,
      stolenItem: { kind: 'ingredient', id: 'ayam', prep: 'raw' },
    };

    setDapurActionHold(state, 'p1', true);
    let sawDash = false;
    let sawChased = false;
    for (let i = 0; i < 15; i += 1) {
      const evs = stepDapurSimulation(state, DAPUR_RUSUH_CONFIG.fixedDt);
      if (evs.some((e) => e.type === 'chef_dash')) sawDash = true;
      if (evs.some((e) => e.type === 'cat_chased' && e.recoveredItem)) sawChased = true;
    }
    setDapurActionHold(state, 'p1', false);

    expect(sawDash).toBe(true);
    expect(sawChased).toBe(true);
    expect(state.catsChased).toBe(1);
    expect(state.dashesUsed).toBe(1);
    expect(chef.heldItem).toEqual({ kind: 'ingredient', id: 'ayam', prep: 'raw' });
    expect(state.cat?.phase).toBe('fleeing');
    expect(state.teamScore).toBeGreaterThanOrEqual(DAPUR_RUSUH_CONFIG.catChaseBonus);
  });
});
