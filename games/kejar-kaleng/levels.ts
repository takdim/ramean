import type { KejarStageId } from './config';

export type KejarObstacleKind =
  | 'low_hurdle' // Jump over! (police barricade / caution rail)
  | 'high_bar' // Slide under! (overhead truck beam / banner / laser bar)
  | 'crate_wall' // Breakable with Fizz Boost, or dodge/jump!
  | 'tall_block' // Must dodge around (van / pillar / chalet rock)
  | 'moving_bar' // Moves left-right across the lane!
  | 'gap' // Pit / missing overpass slab — MUST jump or air-dive over!
  | 'spring_pad' // Launches runner high & forward!
  | 'boost_pad' // Instant speed pad on the road!
  | 'conveyor' // Sideways belt pushing runner left or right!
  | 'steam_vent' // Periodic blinking steam jet — knocks runner up when active!
  | 'snowball'; // Rolling snowball crossing the track!

export interface KejarObstacleSpec {
  id: string;
  kind: KejarObstacleKind;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  /** For high_bar: clearance height from ground (player can slide under if playerHeight <= clearance) */
  clearanceY?: number;
  /** For moving_bar / snowball / conveyor */
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  /** Conveyor push direction (-1 left, +1 right) */
  pushDir?: -1 | 1;
  /** Steam vent cycle period (seconds) */
  cycleSec?: number;
  cycleOffset?: number;
}

export interface KejarCanPickupSpec {
  id: string;
  x: number;
  z: number;
  yOffset: number;
  golden: boolean;
}

export interface KejarStageDef {
  id: KejarStageId;
  name: string;
  emoji: string;
  tagline: string;
  mechanicSummary: string;
  courseLength: number;
  checkpoints: number[];
  friction: number;
  canBrandTitle: string;
  canBrandSub: string;
  canPrimaryHex: string;
  canSecondaryHex: string;
  canStripeHex: string;
  skyTopHex: string;
  skyBottomHex: string;
  fogHex: string;
  roadHex: string;
  roadEdgeHex: string;
  sidewalkHex: string;
  propAccentHex: string;
  propSecondaryHex: string;
  sunColorHex: string;
  ambientHex: string;
  obstacles: KejarObstacleSpec[];
  pickups: KejarCanPickupSpec[];
}

function buildKotaStage(): { obstacles: KejarObstacleSpec[]; pickups: KejarCanPickupSpec[] } {
  const obstacles: KejarObstacleSpec[] = [];
  const pickups: KejarCanPickupSpec[] = [];
  let oid = 1;
  let pid = 1;

  const addObs = (o: Omit<KejarObstacleSpec, 'id'>) => {
    obstacles.push({ id: `k_o_${oid++}`, ...o });
  };
  const addCan = (x: number, z: number, yOffset = 0.75, golden = false) => {
    pickups.push({ id: `k_c_${pid++}`, x, z, yOffset, golden });
  };

  // Opening sprint & warm-up cans
  addCan(0, 14);
  addCan(0, 18);
  addCan(0, 22);

  // Section 1: Classic Pepsiman low hurdles & first overhead bar
  addObs({ kind: 'low_hurdle', x: -2.4, z: 30, width: 3.4, depth: 0.9, height: 1.05 });
  addObs({ kind: 'low_hurdle', x: 2.4, z: 30, width: 3.4, depth: 0.9, height: 1.05 });
  addCan(0, 30, 0.75);
  addCan(-2.4, 30, 2.2, true);

  addObs({ kind: 'boost_pad', x: 0, z: 42, width: 2.8, depth: 4.5, height: 0.12 });
  addObs({ kind: 'crate_wall', x: -2.8, z: 54, width: 2.6, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 2.8, z: 54, width: 2.6, depth: 1.2, height: 1.6 });
  addCan(-2.8, 50);
  addCan(2.8, 50);
  addCan(0, 56);

  // Overhead delivery banner — SLIDE UNDER!
  addObs({ kind: 'high_bar', x: 0, z: 68, width: 10.4, depth: 1.4, height: 2.4, clearanceY: 1.08 });
  addCan(-2.2, 68, 0.55);
  addCan(2.2, 68, 0.55);

  // Parked soda vans + crate alley (Checkpoint 1 at 82m)
  addObs({ kind: 'tall_block', x: -3.1, z: 88, width: 2.5, depth: 4.4, height: 2.6 });
  addObs({ kind: 'crate_wall', x: 0.4, z: 90, width: 2.4, depth: 1.2, height: 1.5 });
  addObs({ kind: 'tall_block', x: 3.3, z: 98, width: 2.5, depth: 4.4, height: 2.6 });
  addCan(0.4, 86);
  addCan(-2.5, 98);
  addCan(-2.5, 102);

  // Spring pad over double barricade + high golden can!
  addObs({ kind: 'spring_pad', x: 0, z: 112, width: 2.6, depth: 2.2, height: 0.25 });
  addObs({ kind: 'tall_block', x: 0, z: 118, width: 4.2, depth: 3.4, height: 2.4 });
  addCan(0, 118, 3.6, true);
  addObs({ kind: 'low_hurdle', x: -3.8, z: 118, width: 2.2, depth: 0.9, height: 1.05 });
  addObs({ kind: 'low_hurdle', x: 3.8, z: 118, width: 2.2, depth: 0.9, height: 1.05 });

  // Alternating slide & jump rhythm (Pepsiman signature!)
  addObs({ kind: 'high_bar', x: 0, z: 134, width: 10.4, depth: 1.4, height: 2.4, clearanceY: 1.08 });
  addCan(0, 134, 0.55);
  addObs({ kind: 'low_hurdle', x: 0, z: 146, width: 10.2, depth: 0.9, height: 1.05 });
  addCan(-2.6, 146, 2.2);
  addCan(2.6, 146, 2.2);
  addObs({ kind: 'high_bar', x: 0, z: 158, width: 10.4, depth: 1.4, height: 2.4, clearanceY: 1.08 });
  addCan(0, 158, 0.55, true);

  // Checkpoint 2 at 166m — Downtown Traffic Slalom
  addObs({ kind: 'boost_pad', x: -3.2, z: 174, width: 2.4, depth: 4.5, height: 0.12 });
  addObs({ kind: 'boost_pad', x: 3.2, z: 174, width: 2.4, depth: 4.5, height: 0.12 });
  addObs({ kind: 'moving_bar', x: 0, z: 186, width: 4.0, depth: 1.0, height: 1.35, moveAmp: 3.0, moveSpeed: 2.1, movePhase: 0 });
  addCan(0, 182);
  addObs({ kind: 'crate_wall', x: -3.0, z: 198, width: 2.8, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 0, z: 198, width: 2.8, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 3.0, z: 198, width: 2.8, depth: 1.2, height: 1.6 });
  addCan(-3.0, 194);
  addCan(3.0, 194);

  // Final sprint gauntlet to Finish (248m)
  addObs({ kind: 'tall_block', x: -2.8, z: 214, width: 2.6, depth: 3.8, height: 2.5 });
  addObs({ kind: 'tall_block', x: 2.8, z: 214, width: 2.6, depth: 3.8, height: 2.5 });
  addObs({ kind: 'boost_pad', x: 0, z: 214, width: 2.4, depth: 5.0, height: 0.12 });
  addCan(0, 214, 0.75, true);

  addObs({ kind: 'low_hurdle', x: 0, z: 228, width: 10.2, depth: 0.9, height: 1.05 });
  addObs({ kind: 'high_bar', x: 0, z: 238, width: 10.4, depth: 1.4, height: 2.4, clearanceY: 1.08 });
  addCan(0, 238, 0.55);

  return { obstacles, pickups };
}

function buildLayangStage(): { obstacles: KejarObstacleSpec[]; pickups: KejarCanPickupSpec[] } {
  const obstacles: KejarObstacleSpec[] = [];
  const pickups: KejarCanPickupSpec[] = [];
  let oid = 1;
  let pid = 1;

  const addObs = (o: Omit<KejarObstacleSpec, 'id'>) => {
    obstacles.push({ id: `l_o_${oid++}`, ...o });
  };
  const addCan = (x: number, z: number, yOffset = 0.75, golden = false) => {
    pickups.push({ id: `l_c_${pid++}`, x, z, yOffset, golden });
  };

  addCan(-2.2, 14);
  addCan(2.2, 14);
  addCan(0, 20);

  // First overpass pit (jump over or take side planks!)
  addObs({ kind: 'gap', x: 0, z: 32, width: 5.6, depth: 4.2, height: 0.2 });
  addCan(0, 32, 2.2, true);
  addCan(-4.0, 32);
  addCan(4.0, 32);

  // Moving steel crane beam + low hurdle
  addObs({ kind: 'moving_bar', x: 0, z: 48, width: 4.4, depth: 1.1, height: 1.35, moveAmp: 2.9, moveSpeed: 2.0, movePhase: 0.4 });
  addObs({ kind: 'boost_pad', x: 0, z: 60, width: 2.8, depth: 4.5, height: 0.12 });
  addCan(0, 60);

  // Full-width gap with spring pads!
  addObs({ kind: 'spring_pad', x: -2.8, z: 72, width: 2.4, depth: 2.2, height: 0.25 });
  addObs({ kind: 'spring_pad', x: 2.8, z: 72, width: 2.4, depth: 2.2, height: 0.25 });
  addObs({ kind: 'gap', x: 0, z: 78, width: 10.6, depth: 5.4, height: 0.2 });
  addCan(-2.8, 78, 3.3, true);
  addCan(2.8, 78, 3.3, true);

  // Checkpoint 1 at 88m — Steel Girder Slide & Dodge
  addObs({ kind: 'high_bar', x: 0, z: 98, width: 10.4, depth: 1.5, height: 2.4, clearanceY: 1.08 });
  addCan(-2.4, 98, 0.55);
  addCan(2.4, 98, 0.55);

  addObs({ kind: 'tall_block', x: -3.2, z: 112, width: 2.8, depth: 3.4, height: 2.6 });
  addObs({ kind: 'gap', x: 2.4, z: 114, width: 4.8, depth: 4.4, height: 0.2 });
  addCan(0, 112);

  addObs({ kind: 'moving_bar', x: 0, z: 130, width: 4.6, depth: 1.1, height: 1.35, moveAmp: 2.8, moveSpeed: 2.5, movePhase: 1.2 });
  addObs({ kind: 'moving_bar', x: 0, z: 144, width: 4.6, depth: 1.1, height: 1.35, moveAmp: 2.8, moveSpeed: 2.5, movePhase: 4.3 });
  addCan(-2.6, 137);
  addCan(2.6, 137);

  // Crate barricade + bridge gap (Checkpoint 2 at 162m)
  addObs({ kind: 'crate_wall', x: -2.8, z: 170, width: 2.6, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 0, z: 170, width: 2.6, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 2.8, z: 170, width: 2.6, depth: 1.2, height: 1.6 });
  addCan(0, 166);

  addObs({ kind: 'gap', x: -2.9, z: 186, width: 4.4, depth: 4.6, height: 0.2 });
  addObs({ kind: 'gap', x: 2.9, z: 186, width: 4.4, depth: 4.6, height: 0.2 });
  addObs({ kind: 'boost_pad', x: 0, z: 186, width: 2.0, depth: 5.0, height: 0.12 });
  addCan(0, 186, 0.75, true);

  // Mega Spring Jump before final slide!
  addObs({ kind: 'low_hurdle', x: 0, z: 204, width: 10.2, depth: 0.9, height: 1.05 });
  addObs({ kind: 'spring_pad', x: 0, z: 218, width: 3.0, depth: 2.2, height: 0.25 });
  addObs({ kind: 'gap', x: 0, z: 224, width: 10.6, depth: 5.6, height: 0.2 });
  addCan(0, 224, 3.6, true);
  addObs({ kind: 'high_bar', x: 0, z: 242, width: 10.4, depth: 1.5, height: 2.4, clearanceY: 1.08 });
  addCan(0, 242, 0.55);

  return { obstacles, pickups };
}

function buildPabrikStage(): { obstacles: KejarObstacleSpec[]; pickups: KejarCanPickupSpec[] } {
  const obstacles: KejarObstacleSpec[] = [];
  const pickups: KejarCanPickupSpec[] = [];
  let oid = 1;
  let pid = 1;

  const addObs = (o: Omit<KejarObstacleSpec, 'id'>) => {
    obstacles.push({ id: `p_o_${oid++}`, ...o });
  };
  const addCan = (x: number, z: number, yOffset = 0.75, golden = false) => {
    pickups.push({ id: `p_c_${pid++}`, x, z, yOffset, golden });
  };

  addCan(0, 15);
  addCan(-2.2, 20);
  addCan(2.2, 20);

  // Sideways Conveyor Belts pushing toward vats/blocks!
  addObs({ kind: 'conveyor', x: 0, z: 32, width: 10.4, depth: 6.5, height: 0.14, pushDir: 1 });
  addObs({ kind: 'tall_block', x: 3.4, z: 36, width: 2.5, depth: 2.8, height: 2.4 });
  addCan(-2.5, 32);

  // Periodic Neon Steam Vents
  addObs({ kind: 'steam_vent', x: -3.0, z: 50, width: 2.4, depth: 2.4, height: 2.2, cycleSec: 3.0, cycleOffset: 0 });
  addObs({ kind: 'steam_vent', x: 0, z: 50, width: 2.4, depth: 2.4, height: 2.2, cycleSec: 3.0, cycleOffset: 1.5 });
  addObs({ kind: 'steam_vent', x: 3.0, z: 50, width: 2.4, depth: 2.4, height: 2.2, cycleSec: 3.0, cycleOffset: 0 });
  addCan(0, 50, 0.85, true);

  // Laser Overhead Bar + Boost Rail
  addObs({ kind: 'high_bar', x: 0, z: 66, width: 10.4, depth: 1.2, height: 2.3, clearanceY: 1.08 });
  addObs({ kind: 'boost_pad', x: 0, z: 76, width: 2.8, depth: 5.0, height: 0.12 });
  addCan(0, 66, 0.55);

  // Checkpoint 1 at 86m — Reverse Conveyor + Crates
  addObs({ kind: 'conveyor', x: 0, z: 98, width: 10.4, depth: 7.0, height: 0.14, pushDir: -1 });
  addObs({ kind: 'crate_wall', x: -3.2, z: 100, width: 2.6, depth: 1.2, height: 1.6 });
  addObs({ kind: 'crate_wall', x: 0.2, z: 100, width: 2.6, depth: 1.2, height: 1.6 });
  addCan(3.2, 98);
  addCan(0.2, 94);

  // Steam corridor + jump hurdles
  addObs({ kind: 'low_hurdle', x: 0, z: 118, width: 10.2, depth: 0.9, height: 1.05 });
  addObs({ kind: 'steam_vent', x: -2.4, z: 132, width: 2.6, depth: 2.6, height: 2.2, cycleSec: 2.8, cycleOffset: 0.6 });
  addObs({ kind: 'steam_vent', x: 2.4, z: 132, width: 2.6, depth: 2.6, height: 2.2, cycleSec: 2.8, cycleOffset: 2.0 });
  addCan(-2.4, 126);
  addCan(2.4, 126);

  // Moving piston + Laser slide
  addObs({ kind: 'moving_bar', x: 0, z: 148, width: 4.5, depth: 1.1, height: 1.35, moveAmp: 2.8, moveSpeed: 2.4, movePhase: 0.2 });
  addObs({ kind: 'high_bar', x: 0, z: 160, width: 10.4, depth: 1.2, height: 2.3, clearanceY: 1.08 });
  addCan(0, 160, 0.55, true);

  // Checkpoint 2 at 170m — Twin Conveyor S-Curve + Spring
  addObs({ kind: 'conveyor', x: 0, z: 182, width: 10.4, depth: 6.0, height: 0.14, pushDir: 1 });
  addObs({ kind: 'conveyor', x: 0, z: 192, width: 10.4, depth: 6.0, height: 0.14, pushDir: -1 });
  addObs({ kind: 'tall_block', x: 3.1, z: 185, width: 2.4, depth: 2.4, height: 2.4 });
  addObs({ kind: 'tall_block', x: -3.1, z: 195, width: 2.4, depth: 2.4, height: 2.4 });
  addCan(0, 187);

  addObs({ kind: 'spring_pad', x: 0, z: 210, width: 2.8, depth: 2.2, height: 0.25 });
  addObs({ kind: 'steam_vent', x: 0, z: 217, width: 5.5, depth: 3.2, height: 2.2, cycleSec: 2.4, cycleOffset: 0 });
  addCan(0, 217, 3.5, true);

  addObs({ kind: 'boost_pad', x: -2.8, z: 230, width: 2.4, depth: 4.5, height: 0.12 });
  addObs({ kind: 'boost_pad', x: 2.8, z: 230, width: 2.4, depth: 4.5, height: 0.12 });
  addObs({ kind: 'high_bar', x: 0, z: 242, width: 10.4, depth: 1.2, height: 2.3, clearanceY: 1.08 });
  addCan(0, 242, 0.55);

  return { obstacles, pickups };
}

function buildSaljuStage(): { obstacles: KejarObstacleSpec[]; pickups: KejarCanPickupSpec[] } {
  const obstacles: KejarObstacleSpec[] = [];
  const pickups: KejarCanPickupSpec[] = [];
  let oid = 1;
  let pid = 1;

  const addObs = (o: Omit<KejarObstacleSpec, 'id'>) => {
    obstacles.push({ id: `s_o_${oid++}`, ...o });
  };
  const addCan = (x: number, z: number, yOffset = 0.75, golden = false) => {
    pickups.push({ id: `s_c_${pid++}`, x, z, yOffset, golden });
  };

  addCan(0, 14);
  addCan(-2.4, 20);
  addCan(2.4, 20);

  // Rolling Snowballs crossing the slippery slope!
  addObs({ kind: 'snowball', x: 0, z: 32, width: 2.2, depth: 2.2, height: 1.5, moveAmp: 4.0, moveSpeed: 2.2, movePhase: 0 });
  addCan(0, 32, 2.3);

  addObs({ kind: 'low_hurdle', x: -2.6, z: 46, width: 3.8, depth: 0.9, height: 1.05 });
  addObs({ kind: 'boost_pad', x: 2.8, z: 46, width: 2.4, depth: 4.5, height: 0.12 });
  addCan(2.8, 46);

  // Wooden Alpine Arch — Slide under!
  addObs({ kind: 'high_bar', x: 0, z: 62, width: 10.4, depth: 1.5, height: 2.4, clearanceY: 1.08 });
  addCan(-2.2, 62, 0.55);
  addCan(2.2, 62, 0.55);

  // Icy Crevasse + Spring
  addObs({ kind: 'spring_pad', x: 0, z: 75, width: 3.0, depth: 2.2, height: 0.25 });
  addObs({ kind: 'gap', x: 0, z: 81, width: 6.4, depth: 4.6, height: 0.2 });
  addCan(0, 81, 3.4, true);

  // Checkpoint 1 at 90m — Pine Slalom & Twin Snowballs
  addObs({ kind: 'tall_block', x: -3.2, z: 102, width: 2.4, depth: 2.6, height: 2.8 });
  addObs({ kind: 'tall_block', x: 3.2, z: 102, width: 2.4, depth: 2.6, height: 2.8 });
  addObs({ kind: 'snowball', x: 0, z: 116, width: 2.2, depth: 2.2, height: 1.5, moveAmp: 4.1, moveSpeed: 2.5, movePhase: 1.4 });
  addObs({ kind: 'snowball', x: 0, z: 128, width: 2.2, depth: 2.2, height: 1.5, moveAmp: 4.1, moveSpeed: 2.5, movePhase: 4.5 });
  addCan(0, 108);
  addCan(0, 122, 0.75, true);

  // Ice crate wall + ski ramp
  addObs({ kind: 'crate_wall', x: -2.8, z: 144, width: 2.6, depth: 1.2, height: 1.55 });
  addObs({ kind: 'crate_wall', x: 0, z: 144, width: 2.6, depth: 1.2, height: 1.55 });
  addObs({ kind: 'crate_wall', x: 2.8, z: 144, width: 2.6, depth: 1.2, height: 1.55 });
  addCan(-2.8, 140);
  addCan(2.8, 140);

  // Checkpoint 2 at 164m — Slippery S-Gauntlet
  addObs({ kind: 'high_bar', x: 0, z: 174, width: 10.4, depth: 1.5, height: 2.4, clearanceY: 1.08 });
  addObs({ kind: 'low_hurdle', x: 0, z: 186, width: 10.2, depth: 0.9, height: 1.05 });
  addCan(0, 186, 2.2);

  addObs({ kind: 'snowball', x: 0, z: 202, width: 2.3, depth: 2.3, height: 1.55, moveAmp: 4.0, moveSpeed: 2.8, movePhase: 0.8 });
  addObs({ kind: 'spring_pad', x: -3.0, z: 216, width: 2.4, depth: 2.2, height: 0.25 });
  addObs({ kind: 'spring_pad', x: 3.0, z: 216, width: 2.4, depth: 2.2, height: 0.25 });
  addObs({ kind: 'gap', x: 0, z: 222, width: 10.6, depth: 5.2, height: 0.2 });
  addCan(-3.0, 222, 3.5, true);
  addCan(3.0, 222, 3.5, true);

  addObs({ kind: 'boost_pad', x: 0, z: 236, width: 3.2, depth: 5.0, height: 0.12 });
  addCan(0, 238);

  return { obstacles, pickups };
}

const kotaData = buildKotaStage();
const layangData = buildLayangStage();
const pabrikData = buildPabrikStage();
const saljuData = buildSaljuStage();

export const KEJAR_STAGES: ReadonlyArray<KejarStageDef> = [
  {
    id: 'kota',
    name: 'Jalanan Kota San Sodo',
    emoji: '🏙️',
    tagline: 'Turunan kota klasik ala Pepsiman dengan truk, barikade, & kardus!',
    mechanicSummary: 'Lompati barikade, slide di bawah palang truk, & dobrak kardus pakai Fizz Turbo!',
    courseLength: 256,
    checkpoints: [82, 166],
    friction: 1.0,
    canBrandTitle: 'SODA RUSH',
    canBrandSub: 'MAX FIZZ',
    canPrimaryHex: '#1D4ED8',
    canSecondaryHex: '#EF4444',
    canStripeHex: '#FFFFFF',
    skyTopHex: '#38BDF8',
    skyBottomHex: '#FEF3C7',
    fogHex: '#DBEAFE',
    roadHex: '#334155',
    roadEdgeHex: '#EF4444',
    sidewalkHex: '#E2E8F0',
    propAccentHex: '#F97316',
    propSecondaryHex: '#3B82F6',
    sunColorHex: '#FFF7ED',
    ambientHex: '#BAE6FD',
    obstacles: kotaData.obstacles,
    pickups: kotaData.pickups,
  },
  {
    id: 'layang',
    name: 'Proyek Jalan Layang',
    emoji: '🏗️',
    tagline: 'Jalan layang belum jadi penuh jurang putus & balok baja berayun!',
    mechanicSummary: 'Lompat & Terjang Dive melewati jurang jalan putus, manfaatkan pegas raksasa!',
    courseLength: 258,
    checkpoints: [88, 162],
    friction: 0.96,
    canBrandTitle: 'TURBO COLA',
    canBrandSub: 'VOLT ZERO',
    canPrimaryHex: '#F59E0B',
    canSecondaryHex: '#18181B',
    canStripeHex: '#FEF08A',
    skyTopHex: '#EA580C',
    skyBottomHex: '#FDE68A',
    fogHex: '#FED7AA',
    roadHex: '#475569',
    roadEdgeHex: '#FACC15',
    sidewalkHex: '#94A3B8',
    propAccentHex: '#FACC15',
    propSecondaryHex: '#DC2626',
    sunColorHex: '#FDE68A',
    ambientHex: '#FDBA74',
    obstacles: layangData.obstacles,
    pickups: layangData.pickups,
  },
  {
    id: 'pabrik',
    name: 'Lereng Pabrik Soda',
    emoji: '🏭',
    tagline: 'Jalur neon pabrik malam dengan sabuk konveyor & semburan uap soda!',
    mechanicSummary: 'Lawan tarikan sabuk konveyor menyamping & hindari semburan uap soda berkala!',
    courseLength: 260,
    checkpoints: [86, 170],
    friction: 0.94,
    canBrandTitle: 'NEON BERRY',
    canBrandSub: 'CYBER POP',
    canPrimaryHex: '#7C3AED',
    canSecondaryHex: '#EC4899',
    canStripeHex: '#22D3EE',
    skyTopHex: '#0F172A',
    skyBottomHex: '#312E81',
    fogHex: '#1E1B4B',
    roadHex: '#1E293B',
    roadEdgeHex: '#22D3EE',
    sidewalkHex: '#334155',
    propAccentHex: '#EC4899',
    propSecondaryHex: '#22D3EE',
    sunColorHex: '#C4B5FD',
    ambientHex: '#6366F1',
    obstacles: pabrikData.obstacles,
    pickups: pabrikData.pickups,
  },
  {
    id: 'salju',
    name: 'Bukit Salju Es Soda',
    emoji: '❄️',
    tagline: 'Lintasan es super licin dengan bola salju melintang & jurang es!',
    mechanicSummary: 'Kendalikan drift di jalanan es super licin & lompati bola salju yang melintang!',
    courseLength: 254,
    checkpoints: [90, 164],
    friction: 0.44,
    canBrandTitle: 'ICE SODA',
    canBrandSub: 'ARCTIC COOL',
    canPrimaryHex: '#0284C7',
    canSecondaryHex: '#E0F2FE',
    canStripeHex: '#38BDF8',
    skyTopHex: '#0EA5E9',
    skyBottomHex: '#E0F2FE',
    fogHex: '#E0F2FE',
    roadHex: '#BAE6FD',
    roadEdgeHex: '#0284C7',
    sidewalkHex: '#F8FAFC',
    propAccentHex: '#10B981',
    propSecondaryHex: '#EF4444',
    sunColorHex: '#FFFFFF',
    ambientHex: '#BAE6FD',
    obstacles: saljuData.obstacles,
    pickups: saljuData.pickups,
  },
];

export function getKejarStage(id: KejarStageId): KejarStageDef {
  return KEJAR_STAGES.find((s) => s.id === id) ?? KEJAR_STAGES[0]!;
}
