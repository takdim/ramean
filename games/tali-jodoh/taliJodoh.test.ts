import { describe, expect, it } from 'vitest';
import type { GameResult, PlayerPublic } from '@ramean/shared';
import { TaliJodohSimulation, type TaliMatchSummary } from './simulation';

function makePlayers(): PlayerPublic[] {
  return [
    {
      id: 'p1',
      name: 'Ayu',
      avatar: 'ceria',
      color: '#FF6B9D',
      connected: true,
      lastSeen: Date.now(),
    },
    {
      id: 'p2',
      name: 'Bima',
      avatar: 'ambis',
      color: '#4ECDC4',
      connected: true,
      lastSeen: Date.now(),
    },
  ];
}

function createSim() {
  let completed: { results: GameResult[]; summary: TaliMatchSummary } | null = null;
  const sim = new TaliJodohSimulation({
    sendFeedback: () => {},
    playSfx: () => {},
    onComplete: (results, summary) => {
      completed = { results, summary };
    },
  });
  sim.start(makePlayers(), 'petualangan');
  // Skip 3s countdown
  for (let i = 0; i < 70; i += 1) sim.update(0.05);
  return { sim, getCompleted: () => completed };
}

describe('Tali Jodoh 3D Simulation', () => {
  it('supports real 3D jumping and Lompat Gendong (Anchor Vault) to climb high cliffs', () => {
    const { sim } = createSim();
    const [p1, p2] = sim.bodies;
    expect(p1!.onGround).toBe(true);

    // 1. Normal jump peak height (~2.08)
    sim.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
    let maxNormalY = 0;
    for (let i = 0; i < 30; i += 1) {
      sim.update(0.03);
      maxNormalY = Math.max(maxNormalY, p1!.y);
    }
    expect(maxNormalY).toBeGreaterThan(1.7);
    expect(maxNormalY).toBeLessThan(2.35);

    // Wait for landing
    for (let i = 0; i < 20; i += 1) sim.update(0.03);
    expect(p1!.onGround).toBe(true);

    // 2. Anchor Vault (p2 anchors nearby, p1 taps A) -> climbs > 3.2m!
    p2!.x = p1!.x + 1.0;
    p2!.z = p1!.z;
    sim.onInput('p2', { type: 'button', buttonId: 'b', pressed: true });
    sim.update(0.02);
    sim.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });

    let maxVaultY = 0;
    for (let i = 0; i < 40; i += 1) {
      sim.update(0.03);
      maxVaultY = Math.max(maxVaultY, p1!.y);
    }
    expect(maxVaultY).toBeGreaterThan(3.2);
    expect(sim.totalVaults).toBe(1);
  });

  it('fires 3D Ketepel Cinta along a parabolic arc and smashes Cracked Crystal Walls', () => {
    const { sim } = createSim();
    const [p1, p2] = sim.bodies;

    // Position on Stage 1 high terrace edge aiming straight at far island's Cracked Wall (x=29, y=2.4)
    p1!.x = 20.6;
    p1!.y = 3.1;
    p1!.z = 0;
    p2!.x = 15.2;
    p2!.y = 3.1;
    p2!.z = 0;
    p1!.onGround = true;
    p2!.onGround = true;

    sim.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });
    sim.update(0.02);
    expect(sim.slingshotPreview).not.toBeNull();
    expect(sim.slingshotPreview!.arcPoints.length).toBeGreaterThan(10);

    // Fire Ketepel 3D!
    sim.onInput('p2', { type: 'button', buttonId: 'a', pressed: true });
    expect(sim.totalSlingshots).toBe(1);
    expect(p2!.vy).toBeGreaterThan(10);

    // Simulate flight across the chasm into the Cracked Crystal Wall
    for (let i = 0; i < 45; i += 1) {
      sim.update(0.025);
    }
    expect(sim.totalWallsBroken).toBe(1);
    expect(sim.brokenWallIds.has('s1-wall1')).toBe(true);
  });

  it('tilts 3D Jungkat-Jungkit seesaws dynamically with heavier weight when anchored', () => {
    const { sim } = createSim();
    const [p1, p2] = sim.bodies;

    // Place p1 on left end of Stage 1 seesaw (center x=38.5, length=7.4 -> left end ~35.5)
    p1!.x = 35.6;
    p1!.y = 2.6;
    p1!.z = 0;
    p2!.x = 38.5;
    p2!.y = 2.6;
    p2!.z = 0;
    sim.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });

    for (let i = 0; i < 30; i += 1) {
      sim.update(0.03);
    }
    // Left side pushed down => positive angle (right end rises up!)
    const angle = sim.getSeesawAngle('s1-see1');
    expect(angle).toBeGreaterThan(0.18);
  });

  it('bonks players standing in a 3D Palang Putar spinner beam and lets jumpers clear it', () => {
    const { sim } = createSim();
    sim.jumpToStage(1); // Stage 2: Laguna Palang (has spinner s2-bar1 at x=10.5, y=0, z=0)
    const [p1, p2] = sim.bodies;

    // Place p1 directly on the spinning beam's sweep radius
    p1!.x = 12.2;
    p1!.y = 0;
    p1!.z = 0;
    p2!.x = 12.5;
    p2!.y = 0;
    p2!.z = 0.6;
    p1!.hitInvulnSec = 0;
    p2!.hitInvulnSec = 0;

    // Rotate spinner until it hits p1
    let gotBonked = false;
    for (let i = 0; i < 150; i += 1) {
      sim.update(0.03);
      if (p1!.dizzySec > 0) {
        gotBonked = true;
        break;
      }
    }
    expect(gotBonked).toBe(true);
  });

  it('triggers pendulum dangling below a cliff and lets partner hoist-rescue with button A', () => {
    const { sim } = createSim();
    const [p1, p2] = sim.bodies;

    // p1 stands anchored on edge of start island; p2 drops into the chasm right beside them
    p1!.x = 3.2;
    p1!.y = 0;
    p1!.z = 0;
    p1!.onGround = true;
    sim.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });

    p2!.x = 5.4;
    p2!.y = -2.8;
    p2!.z = 0;
    p2!.onGround = false;
    p2!.vy = -2;

    for (let i = 0; i < 12; i += 1) {
      sim.update(0.03);
    }
    expect(p2!.dangling).toBe(true);

    // p1 taps A to hoist rescue p2!
    sim.onInput('p1', { type: 'button', buttonId: 'a', pressed: true });
    expect(sim.totalRescues).toBe(1);
    expect(p2!.dangling).toBe(false);
    expect(p2!.vy).toBeGreaterThan(10);
  });

  it('clotheslines Awan Galau enemies with the taut 3D rope and sweeps mid-chasm coins', () => {
    const { sim } = createSim();
    sim.jumpToStage(1); // Stage 2 has enemy s2-e1 patrolling around x=21.4, y=1.25
    const [p1, p2] = sim.bodies;
    const enemy = sim.stage.enemies[0]!;
    const pos = sim.getEnemyPos(enemy);

    // Stretch rope horizontally straight across the enemy
    p1!.x = pos.x - 2.6;
    p1!.y = pos.y - 0.65;
    p1!.z = pos.z;
    p2!.x = pos.x + 2.6;
    p2!.y = pos.y - 0.65;
    p2!.z = pos.z;
    sim.onInput('p1', { type: 'button', buttonId: 'b', pressed: true });

    sim.update(0.02);
    expect(sim.totalDeflects).toBe(1);
    expect(sim.defeatedEnemyIds.has(enemy.id)).toBe(true);
  });

  it('unlocks dual heart switches, activates checkpoint, and clears stage at the Goal Gate', () => {
    const { sim } = createSim();
    const [p1, p2] = sim.bodies;

    // 1. Trigger checkpoint on Stage 1
    p1!.x = sim.stage.checkpoint.x;
    p1!.y = sim.stage.checkpoint.y;
    p1!.z = sim.stage.checkpoint.z;
    p2!.x = sim.stage.checkpoint.x - 1;
    p2!.y = sim.stage.checkpoint.y;
    p2!.z = sim.stage.checkpoint.z;
    sim.update(0.02);
    expect(sim.checkpointReached).toBe(true);

    // 2. Stand on both simultaneous heart switches
    const [sw1, sw2] = sim.stage.switches;
    p1!.x = sw1!.x;
    p1!.y = sw1!.y;
    p1!.z = sw1!.z;
    p1!.onGround = true;
    p2!.x = sw2!.x;
    p2!.y = sw2!.y;
    p2!.z = sw2!.z;
    p2!.onGround = true;
    sim.update(0.02);
    expect(sim.bridgesUnlocked).toBe(true);

    // 3. Enter Goal Gate together -> Stage Clear!
    p1!.x = sim.stage.goal.x;
    p1!.y = sim.stage.goal.y;
    p1!.z = sim.stage.goal.z - 0.4;
    p2!.x = sim.stage.goal.x;
    p2!.y = sim.stage.goal.y;
    p2!.z = sim.stage.goal.z + 0.4;
    sim.update(0.02);
    expect(sim.phase).toBe('stage_clear');
    expect(sim.stagesCleared).toBe(1);
  });
});
