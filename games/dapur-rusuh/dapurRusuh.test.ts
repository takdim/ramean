import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import { DAPUR_RUSUH_CONFIG } from './config';
import {
  ALL_LEVELS,
  RECIPES,
  getLevelDefinition,
  matchRecipeExact,
  validateLevelData,
  validateRecipesData,
} from './data';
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
    expect(ALL_LEVELS.length).toBeGreaterThanOrEqual(1);
    expect(RECIPES.map((r) => r.id)).toEqual(['es_teh', 'mie_rebus', 'nasi_goreng']);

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
});
