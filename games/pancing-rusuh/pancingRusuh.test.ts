import { describe, expect, it } from 'vitest';
import type { PlayerPublic } from '@ramean/shared';
import {
  BOSS_SPECIES,
  PANCING_RUSUH_CONFIG,
  PANCING_VENUES,
  PANCING_VENUE_LIST,
  SPECIES_LIST,
  buildPancingConfig,
  getSelectedPancingVenue,
  setSelectedPancingVenue,
} from './config';
import {
  buildPancingSummary,
  castLinePure,
  computeBossRewardSplitPure,
  computeFisherMoodPure,
  computeTensionStepPure,
  createPancingState,
  replayPancingMatch,
  resolveBiteRollPure,
  scarePelikanPure,
  selectBaitPure,
  setReelInputPure,
  stepPancingSimulation,
  strikeHookPure,
  type FisherPhase,
  type LoggedPancingInput,
} from './simulation';

function makePlayers(count: number): PlayerPublic[] {
  const names = ['Udin', 'Sasa', 'Bimo', 'Kiki', 'Rara', 'Dito', 'Tia', 'Gani'];
  const colors = ['#FF6B4A', '#4CC9F0', '#FCD03D', '#2EC4B6', '#A855F7', '#FB7185', '#84CC16', '#F97316'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: names[i] ?? `P${i + 1}`,
    avatar: 'ceria',
    color: colors[i] ?? '#FF6B4A',
    connected: true,
    lastSeen: 0,
  }));
}

describe('Pancing Rusuh deterministic fishing simulation, tension, hazards, and boss', () => {
  it('loads all species + junk + boss and guarantees bite within 10s via pacing guard', () => {
    expect(SPECIES_LIST.map((s) => s.id)).toEqual([
      'teri',
      'lele',
      'bandeng',
      'gurame',
      'kakap',
      'tuna',
      'koi_emas',
      'sandal_jepit',
      'kaleng',
    ]);
    expect(BOSS_SPECIES.id).toBe('ikan_raksasa');

    const cfg = buildPancingConfig('normal');
    // Pacing guard guarantees bite at pacingMaxWaitSec (9.5s < 10s) even with worst RNG roll 0.999
    expect(resolveBiteRollPure(SPECIES_LIST[6]!, 'cacing', 9.5, 0.999, cfg)).toBe(true);

    // Measure average time to first bite across 12 seeded casts
    let totalWait = 0;
    let maxWait = 0;
    for (let s = 1; s <= 12; s += 1) {
      const st = createPancingState(makePlayers(2), s * 101, {
        preset: 'normal',
        configOverrides: { countdownSec: 0 },
      });
      castLinePure(st, 'p1', 0, 0.5);
      let bitAt = 0;
      for (let t = 0; t < 700; t += 1) {
        const evs = stepPancingSimulation(st, cfg.fixedDt);
        if (evs.some((e) => e.type === 'fish_bite' && e.playerId === 'p1')) {
          bitAt = st.players[0]!.waitElapsedSec;
          break;
        }
      }
      expect(bitAt).toBeGreaterThan(0);
      expect(bitAt).toBeLessThanOrEqual(10);
      totalWait += bitAt;
      if (bitAt > maxWait) maxWait = bitAt;
    }
    expect(totalWait / 12).toBeLessThan(6.0);
    expect(maxWait).toBeLessThanOrEqual(10.0);
  });

  it('resolves tension, counter-direction, snap (>0.8s red zone), and catch cleanly', () => {
    const cfg = buildPancingConfig('normal');

    // Countering fish pull (fish right +1, rod left -1) yields lower tension & faster stamina drain
    const matched = computeTensionStepPure({
      tension: 0.5,
      redZoneSec: 0,
      stamina: 60,
      fishStrength: 1.0,
      fishDir: 1,
      rodDir: -1,
      reeling: true,
      dt: 0.2,
      cfg,
    });
    const wrong = computeTensionStepPure({
      tension: 0.5,
      redZoneSec: 0,
      stamina: 60,
      fishStrength: 1.0,
      fishDir: 1,
      rodDir: 1,
      reeling: true,
      dt: 0.2,
      cfg,
    });
    expect(matched.counterMatched).toBe(true);
    expect(matched.tension).toBeLessThan(wrong.tension);
    expect(matched.stamina).toBeLessThan(wrong.stamina);

    // Staying in red zone > 0.8s snaps the line
    let t = 0.88;
    let red = 0;
    let stamina = 100;
    let snapped = false;
    for (let i = 0; i < 60; i += 1) {
      const res = computeTensionStepPure({
        tension: t,
        redZoneSec: red,
        stamina,
        fishStrength: 1.2,
        fishDir: 1,
        rodDir: 1,
        reeling: true,
        dt: cfg.fixedDt,
        cfg,
      });
      t = res.tension;
      red = res.redZoneSec;
      stamina = res.stamina;
      if (res.snapped) {
        snapped = true;
        break;
      }
    }
    expect(snapped).toBe(true);

    // Reeling in optimal zone catches fish when stamina hits 0
    const caughtStep = computeTensionStepPure({
      tension: 0.55,
      redZoneSec: 0,
      stamina: 2,
      fishStrength: 0.6,
      fishDir: 0,
      rodDir: 0,
      reeling: true,
      dt: 0.2,
      cfg,
    });
    expect(caughtStep.caught).toBe(true);
    expect(caughtStep.snapped).toBe(false);
  });

  it('awards first valid strike when two bobbers compete for one fish, and splits Boss reward by contribution', () => {
    const st = createPancingState(makePlayers(2), 555, {
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const f0 = st.fish[0]!;
    st.players[0]!.phase = 'biting';
    st.players[0]!.phaseTimerSec = 1.2;
    st.players[0]!.targetFishId = f0.id;
    st.players[1]!.phase = 'biting';
    st.players[1]!.phaseTimerSec = 1.2;
    st.players[1]!.targetFishId = f0.id;

    // p1 strikes first -> wins fish, p2 cleanly returns to waiting
    const s1 = strikeHookPure(st, 'p1');
    expect(s1.some((e) => e.type === 'strike_hit')).toBe(true);
    expect(st.players[0]!.phase).toBe('reeling');
    expect(st.players[1]!.phase).toBe('waiting');

    // Pure boss reward split check
    const split = computeBossRewardSplitPure(260, { p1: 75, p2: 25 });
    expect(split.p1).toBeGreaterThan(split.p2!);
    expect(split.p1! + split.p2!).toBe(260);

    // Live boss spawn after 40s & co-hook test
    const bossSt = createPancingState(makePlayers(2), 777, {
      preset: 'normal',
      configOverrides: { countdownSec: 0, bossSpawnTimeSec: 0.2 },
    });
    let spawned = false;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepPancingSimulation(bossSt, bossSt.config.fixedDt);
      if (evs.some((e) => e.type === 'boss_spawned')) spawned = true;
    }
    expect(spawned).toBe(true);
    const boss = bossSt.fish.find((f) => f.isBoss)!;
    expect(boss).toBeDefined();

    // Both players hook the boss simultaneously!
    bossSt.players[0]!.phase = 'biting';
    bossSt.players[0]!.targetFishId = boss.id;
    bossSt.players[1]!.phase = 'biting';
    bossSt.players[1]!.targetFishId = boss.id;
    strikeHookPure(bossSt, 'p1');
    strikeHookPure(bossSt, 'p2');
    expect(boss.hookedByPlayerIds).toEqual(['p1', 'p2']);

    // Both reel gently until boss stamina reaches 0 -> both earn reward!
    boss.stamina = 8;
    setReelInputPure(bossSt, 'p1', true, 0);
    setReelInputPure(bossSt, 'p2', true, 0);
    let bossCaught = false;
    for (let i = 0; i < 60; i += 1) {
      const evs = stepPancingSimulation(bossSt, bossSt.config.fixedDt);
      if (evs.some((e) => e.type === 'boss_caught')) {
        bossCaught = true;
        break;
      }
    }
    expect(bossCaught).toBe(true);
    expect(bossSt.players[0]!.roundScore).toBeGreaterThan(0);
    expect(bossSt.players[1]!.roundScore).toBeGreaterThan(0);
  });

  it('runs Pelikan (scare + steal), Ubur-ubur (snap), and Ombak (bobber push) hazard state machines', () => {
    const st = createPancingState(makePlayers(2), 888, {
      preset: 'rusuh',
      configOverrides: {
        countdownSec: 0,
        hazardTelegraphSec: 0.2,
        pelikanSwoopSec: 0.5,
      },
    });
    const p1 = st.players[0]!;
    const p2 = st.players[1]!;

    // 1) Pelikan targets reeling p1 -> p1 scares it away with Usir!
    p1.phase = 'reeling';
    p1.phaseTimerSec = 20;
    p1.targetFishId = st.fish[0]!.id;
    st.pelikan.cooldownSec = 0.01;
    stepPancingSimulation(st, st.config.fixedDt);
    expect(st.pelikan.phase).toBe('telegraph');
    const scareEvs = scarePelikanPure(st, p1.playerId);
    expect(scareEvs.some((e) => e.type === 'pelikan_scared')).toBe(true);
    expect(st.pelikan.phase).toBe('idle');
    expect(p1.pelicansScared).toBe(1);

    // Pelikan steals if player ignores Usir!
    st.pelikan.cooldownSec = 0.01;
    let stole = false;
    for (let i = 0; i < 60; i += 1) {
      const evs = stepPancingSimulation(st, st.config.fixedDt);
      if (evs.some((e) => e.type === 'pelikan_stole')) {
        stole = true;
        break;
      }
    }
    expect(stole).toBe(true);
    expect(p1.phase).toBe('idle_cast');
    expect(p1.lostFish).toBeGreaterThanOrEqual(1);

    // 2) Ubur-ubur snaps bobber on touch
    p2.phase = 'waiting';
    p2.phaseTimerSec = 15;
    p2.bobberX = 500;
    p2.bobberY = 380;
    st.ubur.phase = 'active';
    st.ubur.x = 495;
    st.ubur.baseY = 380;
    st.ubur.y = 380;
    st.ubur.vx = 100;
    const uburEvs = stepPancingSimulation(st, st.config.fixedDt);
    expect(uburEvs.some((e) => e.type === 'line_snap' && e.playerId === 'p2')).toBe(true);
    expect(p2.phase).toBe('idle_cast');

    // 3) Ombak pushes waiting bobber sideways
    p2.phase = 'waiting';
    p2.phaseTimerSec = 15;
    p2.bobberX = 500;
    p2.bobberY = 380;
    st.ombak.phase = 'active';
    st.ombak.dir = 1;
    st.ombak.timerSec = 1.5;
    const beforeX = p2.bobberX;
    for (let i = 0; i < 30; i += 1) {
      stepPancingSimulation(st, st.config.fixedDt);
    }
    expect(p2.bobberX).toBeGreaterThan(beforeX + 20);
  });

  it('reproduces identical catches and scores from the same seed and input log', () => {
    const players = makePlayers(3);
    const log: LoggedPancingInput[] = [
      { tick: 1, playerId: 'p1', kind: 'bait', bait: 'udang' },
      { tick: 2, playerId: 'p2', kind: 'bait', bait: 'roti' },
      { tick: 5, playerId: 'p1', kind: 'cast', aimX: 0.2, power: 0.7 },
      { tick: 8, playerId: 'p2', kind: 'cast', aimX: -0.3, power: 0.45 },
      { tick: 12, playerId: 'p3', kind: 'cast', aimX: 0, power: 0.85 },
    ];
    // Add periodic strike/reel actions
    for (let t = 60; t < 1800; t += 40) {
      log.push({ tick: t, playerId: 'p1', kind: 'strike' });
      log.push({ tick: t + 2, playerId: 'p1', kind: 'reel', reeling: true, rodDir: 0 });
      log.push({ tick: t + 20, playerId: 'p1', kind: 'reel', reeling: false, rodDir: 0 });
      log.push({ tick: t + 5, playerId: 'p2', kind: 'strike' });
      log.push({ tick: t + 7, playerId: 'p2', kind: 'reel', reeling: true, rodDir: -1 });
    }

    const r1 = replayPancingMatch(
      players,
      314159,
      { preset: 'normal', configOverrides: { countdownSec: 0 } },
      log,
      1800,
    );
    const r2 = replayPancingMatch(
      players,
      314159,
      { preset: 'normal', configOverrides: { countdownSec: 0 } },
      log,
      1800,
    );

    expect(r1.players.map((p) => ({ score: p.roundScore, catches: p.catches, lost: p.lostFish }))).toEqual(
      r2.players.map((p) => ({ score: p.roundScore, catches: p.catches, lost: p.lostFish })),
    );
    expect(r1.fish.map((f) => ({ id: f.id, x: f.x, y: f.y }))).toEqual(
      r2.fish.map((f) => ({ id: f.id, x: f.x, y: f.y })),
    );
  });

  it('property test: no player ever remains stuck in any phase without input (all phases time out to idle_cast)', () => {
    const intermediatePhases: FisherPhase[] = [
      'casting',
      'waiting',
      'biting',
      'reeling',
      'catch_popup',
    ];

    for (const startPhase of intermediatePhases) {
      const st = createPancingState(makePlayers(2), 909, {
        preset: 'normal',
        configOverrides: { countdownSec: 0, roundDurationSec: 120 },
      });
      const p = st.players[0]!;
      selectBaitPure(st, p.playerId, 'udang');
      p.phase = startPhase;
      p.phaseTimerSec =
        startPhase === 'casting'
          ? st.config.castAnimSec
          : startPhase === 'waiting'
            ? st.config.waitTimeoutSec
            : startPhase === 'biting'
              ? st.config.strikeWindowSec
              : startPhase === 'reeling'
                ? st.config.reelTimeoutSec
                : st.config.catchPopupSec;
      if (startPhase === 'biting' || startPhase === 'reeling') {
        p.targetFishId = st.fish[0]!.id;
        if (startPhase === 'reeling') st.fish[0]!.hookedByPlayerIds.push(p.playerId);
      }

      // Step up to 30 seconds (1800 ticks) with ZERO user input -> MUST reach idle_cast!
      let returnedToIdle = false;
      for (let i = 0; i < 1800; i += 1) {
        stepPancingSimulation(st, st.config.fixedDt);
        if (p.phase === 'idle_cast') {
          returnedToIdle = true;
          break;
        }
      }
      expect(returnedToIdle).toBe(true);
    }

    const finalState = createPancingState(makePlayers(2), 111, {
      preset: 'normal',
      configOverrides: { countdownSec: 0, roundDurationSec: 1, totalRounds: 1 },
    });
    for (let i = 0; i < 80; i += 1) {
      stepPancingSimulation(finalState, finalState.config.fixedDt);
    }
    const summary = buildPancingSummary(finalState);
    expect(summary.rounds.length).toBe(1);
  });

  it('supports all 4 themed 3D venues with selection persistence and summary propagation', () => {
    expect(PANCING_VENUE_LIST.map((v) => v.id)).toEqual([
      'dermaga_senja',
      'teluk_karang',
      'samudra_badai',
      'kolam_lampion',
    ]);
    expect(PANCING_VENUES.samudra_badai.hasLightning).toBe(true);
    expect(PANCING_VENUES.kolam_lampion.isNight).toBe(true);

    const prev = getSelectedPancingVenue();
    setSelectedPancingVenue('kolam_lampion');
    expect(getSelectedPancingVenue()).toBe('kolam_lampion');

    const st = createPancingState(makePlayers(2), 404, {
      venue: 'teluk_karang',
      configOverrides: { countdownSec: 0 },
    });
    expect(st.venue).toBe('teluk_karang');
    expect(buildPancingSummary(st).venue).toBe('teluk_karang');

    setSelectedPancingVenue(prev);
  });

  it('awards Sweet-Spot Cast Bonus on golden ripple hits and boosts bite chance + catch score', () => {
    const cfg = buildPancingConfig('normal');
    // Pure bite roll boost check: a roll just above normal probability succeeds with sweetSpotActive
    const normalProb =
      SPECIES_LIST[4]!.bite_rate * 1.0 * 1.0 * cfg.biteCheckIntervalSec; // kakap w/ cacing ~0.135
    const testRoll = normalProb + 0.05;
    expect(resolveBiteRollPure(SPECIES_LIST[4]!, 'cacing', 0, testRoll, cfg, false)).toBe(false);
    expect(resolveBiteRollPure(SPECIES_LIST[4]!, 'cacing', 0, testRoll, cfg, true)).toBe(true);

    const st = createPancingState(makePlayers(2), 606, {
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const p1 = st.players[0]!;
    // Place a golden ripple directly at p1's straight cast landing point (power 0.5)
    const waterSpan = cfg.waterMaxY - cfg.waterMinY;
    const targetY =
      cfg.waterMinY + (cfg.minCastDepth + (cfg.maxCastDepth - cfg.minCastDepth) * 0.5) * waterSpan;
    st.sweetSpots = [
      {
        id: 99,
        x: p1.dockX,
        y: targetY,
        radius: cfg.sweetSpotRadius,
        lifeSec: 10,
        maxLifeSec: 10,
        bonusPoints: cfg.sweetSpotBonusPoints,
      },
    ];

    const castEvs = castLinePure(st, p1.playerId, 0, 0.5);
    expect(castEvs.some((e) => e.type === 'sweet_spot_cast' && e.playerId === p1.playerId)).toBe(true);
    expect(p1.sweetSpotCast).toBe(true);
    expect(p1.sweetSpotHits).toBe(1);

    // Finish catching a non-junk fish and verify bonus points (+25) are added
    const fish = st.fish.find((f) => !f.species.isJunk)!;
    const baseValue = fish.species.value;
    p1.phase = 'reeling';
    p1.phaseTimerSec = 20;
    p1.targetFishId = fish.id;
    p1.tension = 0.55;
    fish.hookedByPlayerIds.push(p1.playerId);
    fish.stamina = 2;
    setReelInputPure(st, p1.playerId, true, 0);

    let caughtVal = 0;
    for (let i = 0; i < 30; i += 1) {
      const evs = stepPancingSimulation(st, cfg.fixedDt);
      const cEv = evs.find((e) => e.type === 'fish_caught' && e.playerId === p1.playerId);
      if (cEv && cEv.type === 'fish_caught') {
        caughtVal = cEv.record.value;
        expect(cEv.record.sweetSpotBonus).toBe(true);
        break;
      }
    }
    expect(caughtVal).toBe(baseValue + cfg.sweetSpotBonusPoints);
  });

  it('triggers Quick-Strike Reflex Bonus within 0.35s, updates dynamic moods, and emits fish jumps', () => {
    const cfg = buildPancingConfig('normal');
    const st = createPancingState(makePlayers(2), 707, {
      preset: 'normal',
      configOverrides: { countdownSec: 0 },
    });
    const p1 = st.players[0]!;
    const p2 = st.players[1]!;
    const f1 = st.fish.find((f) => !f.species.isJunk)!;
    const f2 = st.fish.find((f) => !f.species.isJunk && f.id !== f1.id)!;

    // Fast reflex strike (0.15s <= 0.35s)
    p1.phase = 'biting';
    p1.phaseTimerSec = cfg.strikeWindowSec;
    p1.biteElapsedSec = 0.15;
    p1.targetFishId = f1.id;
    expect(computeFisherMoodPure(p1, st)).toBe('shock');

    const startStamina = f1.stamina;
    const fastEvs = strikeHookPure(st, p1.playerId);
    const fastHit = fastEvs.find((e) => e.type === 'strike_hit');
    expect(fastHit && fastHit.type === 'strike_hit' && fastHit.quickStrike).toBe(true);
    expect(p1.quickStrikeBonus).toBe(true);
    expect(p1.quickStrikes).toBe(1);
    expect(f1.stamina).toBeLessThan(startStamina);
    expect(p1.tension).toBeGreaterThanOrEqual(cfg.optimalZoneMin);
    expect(computeFisherMoodPure(p1, st)).toBe('strain');

    // Slow strike (0.6s > 0.35s) does NOT trigger quickStrike
    p2.phase = 'biting';
    p2.phaseTimerSec = cfg.strikeWindowSec;
    p2.biteElapsedSec = 0.6;
    p2.targetFishId = f2.id;
    const slowEvs = strikeHookPure(st, p2.playerId);
    const slowHit = slowEvs.find((e) => e.type === 'strike_hit');
    expect(slowHit && slowHit.type === 'strike_hit' && slowHit.quickStrike).toBe(false);
    expect(p2.quickStrikeBonus).toBe(false);

    // High tension triggers panic mood
    p1.tension = cfg.redZoneThreshold + 0.05;
    expect(computeFisherMoodPure(p1, st)).toBe('panic');

    // Fish breaches/jumps out of water during reel fight
    f1.jumpCooldownSec = 0.01;
    let jumped = false;
    for (let i = 0; i < 10; i += 1) {
      const evs = stepPancingSimulation(st, cfg.fixedDt);
      if (evs.some((e) => e.type === 'fish_jump' && e.fishId === f1.id)) {
        jumped = true;
        break;
      }
    }
    expect(jumped).toBe(true);
    expect(f1.jumpPhase).toBeGreaterThan(0);
  });
});
