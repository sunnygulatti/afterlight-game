import type { SectorDef, SectorId } from '../types';

/**
 * Three handcrafted, mathematically verified sectors (9 Signal Fragments total).
 *
 * Player jump envelope:
 * - Max vertical reach: ~121 px  -> mandatory step-ups kept <= 98 px
 * - Max flat jump span: ~243 px  -> mandatory gaps kept <= 165 px
 *
 * Chrono Shift mechanic rules:
 * - 'phase' platforms materialize into solid walkways while Chrono Shift is active.
 * - 'drone', 'laser', 'shock', 'barrier' hazards enter harmless cyan stasis while active.
 * - 'moving' & 'piston' platforms freeze in position while active.
 * - Deep 'water' stays hazardous regardless of time state.
 */

export const SECTOR_1: SectorDef = {
  id: 1,
  code: 'SECTOR 01',
  title: 'THE QUIET DISTRICT',
  subtitle: '02:17 AM — Surface Perimeter',
  objective: 'Recover 3 Signal Fragments and activate the Sector Relay',
  worldWidth: 3320,
  worldHeight: 820,
  spawn: { x: 110, y: 560 },
  exit: { x: 3140, y: 560, label: 'DESCEND TO ARCHIVE' },
  palette: {
    skyTop: '#040812',
    skyBottom: '#0d1d34',
    fog: '#132842',
    accent: '#4de0e8',
    accentWarm: '#f5b864',
    platformTop: '#315075',
    platformBody: '#0c1626',
  },
  platforms: [
    // Opening street promenade
    { x: 0, y: 610, w: 620, h: 220, kind: 'solid', style: 'concrete' },
    // Elevated curb & broken overpass intro
    { x: 680, y: 570, w: 220, h: 260, kind: 'solid', style: 'concrete' },
    { x: 960, y: 520, w: 180, h: 310, kind: 'solid', style: 'concrete' },
    // Optional upper balcony for Fragment 1 (easy step from 960)
    { x: 860, y: 425, w: 170, h: 22, kind: 'oneway', style: 'metal' },
    { x: 1090, y: 350, w: 180, h: 22, kind: 'oneway', style: 'metal' },

    // First Chrono Phase Bridge crossing (teaches Shift cleanly)
    { x: 1210, y: 520, w: 170, h: 22, kind: 'phase', style: 'bridge' },
    { x: 1450, y: 520, w: 170, h: 22, kind: 'phase', style: 'bridge' },
    // Safety street below so falling early isn't cheap
    { x: 1140, y: 680, w: 560, h: 160, kind: 'solid', style: 'concrete' },
    { x: 1580, y: 595, w: 110, h: 22, kind: 'oneway', style: 'metal' },

    // Mid-district plaza + Checkpoint 1
    { x: 1690, y: 520, w: 320, h: 320, kind: 'solid', style: 'concrete' },
    // Drone corridor & Laser Gate
    { x: 2010, y: 520, w: 360, h: 320, kind: 'solid', style: 'concrete' },
    // Elevated catwalk for Fragment 2 above drone plaza
    { x: 2060, y: 425, w: 160, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2260, y: 360, w: 160, h: 22, kind: 'solid', style: 'metal' },

    // Moving monorail maintenance platform
    {
      x: 2450,
      y: 520,
      w: 130,
      h: 24,
      kind: 'moving',
      style: 'metal',
      moveX: 140,
      moveY: 0,
      speed: 1.0,
      phaseOffset: 0,
    },
    // Safety floor below gap
    { x: 2370, y: 690, w: 380, h: 150, kind: 'solid', style: 'concrete' },
    { x: 2480, y: 605, w: 120, h: 20, kind: 'phase', style: 'bridge' },

    // East tower approach + Checkpoint 2 + Fragment 3 puzzle
    { x: 2740, y: 520, w: 190, h: 320, kind: 'solid', style: 'concrete' },
    { x: 2930, y: 560, w: 390, h: 280, kind: 'solid', style: 'concrete' },
    // Phase steps up to Fragment 3 alcove
    { x: 2830, y: 425, w: 130, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2990, y: 345, w: 160, h: 22, kind: 'solid', style: 'metal' },
  ],
  hazards: [
    // Patrolling street drone
    {
      id: 's1_d1',
      x: 1890,
      y: 472,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 250,
      moveY: 0,
      speed: 1.25,
      phaseOffset: 0,
    },
    // Pulsing transit laser gate
    {
      id: 's1_l1',
      x: 2295,
      y: 422,
      w: 18,
      h: 98,
      kind: 'laser',
      cycleOn: 2.2,
      cycleOff: 1.4,
      phaseOffset: 0,
      vertical: true,
    },
    // Second drone guarding east bridge
    {
      id: 's1_d2',
      x: 2765,
      y: 465,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 115,
      moveY: 0,
      speed: 1.4,
      phaseOffset: 1.1,
    },
  ],
  fragments: [
    {
      id: 's1_f1',
      x: 1180,
      y: 300,
      label: 'FRAGMENT I — ECHO',
      hint: 'Overpass Rooftop',
    },
    {
      id: 's1_f2',
      x: 2340,
      y: 310,
      label: 'FRAGMENT II — PULSE',
      hint: 'Above the Transit Gate',
    },
    {
      id: 's1_f3',
      x: 3070,
      y: 295,
      label: 'FRAGMENT III — DRIFT',
      hint: 'East Relay Balcony',
    },
  ],
  checkpoints: [
    { id: 's1_cp1', x: 1750, y: 520, label: 'TRANSIT PLAZA' },
    { id: 's1_cp2', x: 2790, y: 520, label: 'EAST APPROACH' },
  ],
  terminals: [
    {
      id: 's1_t1',
      x: 340,
      y: 610,
      title: 'LOG 02:17 // WATCHTOWER',
      message:
        'At 02:17:04 the city grid stopped breathing. Rain hung mid-air. Only the underground signal still pulses.',
    },
    {
      id: 's1_t2',
      x: 1815,
      y: 520,
      title: 'FIELD NOTE // CHRONO SHIFT',
      message:
        'Press SHIFT to suspend local time. Phase bridges solidify and patrol drones lock into cyan stasis.',
    },
  ],
  props: [
    { x: 190, y: 610, kind: 'lamp' },
    { x: 470, y: 610, kind: 'clock', text: '02:17' },
    { x: 760, y: 570, kind: 'lamp' },
    { x: 1020, y: 520, kind: 'sign', text: 'ARCHIVE ->' },
    { x: 1860, y: 520, kind: 'lamp' },
    { x: 2150, y: 520, kind: 'silhouette' },
    { x: 2880, y: 520, kind: 'lamp' },
    { x: 3030, y: 560, kind: 'antenna' },
  ],
};

export const SECTOR_2: SectorDef = {
  id: 2,
  code: 'SECTOR 02',
  title: 'THE FLOODED ARCHIVE',
  subtitle: '02:17 AM — Subterranean Vaults',
  objective: 'Recover 3 Signal Fragments across the flooded stacks',
  worldWidth: 3560,
  worldHeight: 860,
  spawn: { x: 110, y: 520 },
  exit: { x: 3360, y: 470, label: 'DESCEND TO CORE' },
  waterLevel: 735,
  palette: {
    skyTop: '#040a14',
    skyBottom: '#082030',
    fog: '#0d2c3f',
    accent: '#4de0e8',
    accentWarm: '#f5b864',
    platformTop: '#2a5f78',
    platformBody: '#091826',
    water: 'rgba(18, 92, 118, 0.56)',
  },
  platforms: [
    // Entry pier
    { x: 0, y: 575, w: 340, h: 300, kind: 'solid', style: 'archive' },
    // First crossing over flooded floor
    { x: 420, y: 560, w: 160, h: 26, kind: 'solid', style: 'archive' },
    { x: 645, y: 520, w: 150, h: 22, kind: 'phase', style: 'bridge' },
    { x: 860, y: 485, w: 220, h: 400, kind: 'solid', style: 'archive' },

    // Sub-vault dip for Fragment 1
    { x: 1140, y: 555, w: 180, h: 24, kind: 'solid', style: 'archive' },
    { x: 1380, y: 615, w: 160, h: 24, kind: 'phase', style: 'bridge' },
    { x: 1180, y: 460, w: 180, h: 22, kind: 'oneway', style: 'metal' },
    { x: 1410, y: 385, w: 160, h: 22, kind: 'solid', style: 'archive' },

    // Checkpoint 1 island
    { x: 1590, y: 520, w: 240, h: 360, kind: 'solid', style: 'archive' },

    // Moving submerged barge 1 & 2
    {
      x: 1900,
      y: 530,
      w: 140,
      h: 24,
      kind: 'moving',
      style: 'metal',
      moveX: 160,
      moveY: 0,
      speed: 1.15,
      phaseOffset: 0,
    },
    { x: 2210, y: 495, w: 220, h: 380, kind: 'solid', style: 'archive' },
    // Upper phase shelf for Fragment 2
    { x: 2130, y: 395, w: 140, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2300, y: 320, w: 150, h: 22, kind: 'oneway', style: 'metal' },

    // Flooded electrical conduit gauntlet
    { x: 2500, y: 535, w: 130, h: 24, kind: 'solid', style: 'archive' },
    { x: 2700, y: 535, w: 140, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2910, y: 490, w: 210, h: 380, kind: 'solid', style: 'archive' },
    // Vertical piston elevator for Fragment 3
    {
      x: 2960,
      y: 360,
      w: 120,
      h: 22,
      kind: 'piston',
      style: 'metal',
      moveX: 0,
      moveY: 110,
      speed: 1.25,
      phaseOffset: 0.4,
    },
    { x: 3110, y: 270, w: 150, h: 22, kind: 'solid', style: 'archive' },

    // Final exit chamber
    { x: 3200, y: 470, w: 360, h: 410, kind: 'solid', style: 'archive' },
  ],
  hazards: [
    // Deep flooded floor across entire archive
    {
      id: 's2_water',
      x: 0,
      y: 745,
      w: 3560,
      h: 120,
      kind: 'water',
    },
    // Electrical water shock pylon 1
    {
      id: 's2_sh1',
      x: 960,
      y: 385,
      w: 22,
      h: 100,
      kind: 'shock',
      cycleOn: 1.8,
      cycleOff: 1.4,
      phaseOffset: 0,
      vertical: true,
    },
    // Patrol drone in mid-archive
    {
      id: 's2_d1',
      x: 1940,
      y: 455,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 210,
      moveY: 0,
      speed: 1.35,
      phaseOffset: 0.7,
    },
    // Phase barrier gate on island
    {
      id: 's2_b1',
      x: 2350,
      y: 395,
      w: 20,
      h: 100,
      kind: 'barrier',
      vertical: true,
    },
    // Shock arc guarding east pier
    {
      id: 's2_sh2',
      x: 2560,
      y: 435,
      w: 22,
      h: 100,
      kind: 'shock',
      cycleOn: 1.7,
      cycleOff: 1.2,
      phaseOffset: 0.9,
      vertical: true,
    },
    {
      id: 's2_d2',
      x: 2680,
      y: 468,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 190,
      moveY: 0,
      speed: 1.5,
      phaseOffset: 1.8,
    },
  ],
  fragments: [
    {
      id: 's2_f1',
      x: 1490,
      y: 335,
      label: 'FRAGMENT IV — TIDE',
      hint: 'Upper Archive Stack',
    },
    {
      id: 's2_f2',
      x: 2375,
      y: 270,
      label: 'FRAGMENT V — MEMORY',
      hint: 'Above the Phase Lock',
    },
    {
      id: 's2_f3',
      x: 3185,
      y: 220,
      label: 'FRAGMENT VI — CIPHER',
      hint: 'Apex Lift Platform',
    },
  ],
  checkpoints: [
    { id: 's2_cp1', x: 1650, y: 520, label: 'FLOODED ATRIUM' },
    { id: 's2_cp2', x: 2945, y: 490, label: 'CONDUIT LOCK' },
  ],
  terminals: [
    {
      id: 's2_t1',
      x: 220,
      y: 575,
      title: 'ARCHIVE 04 // HYDRO-SEAL',
      message:
        'When the city paused, the pumps failed. Amber barriers de-phase whenever time is suspended.',
    },
    {
      id: 's2_t2',
      x: 1735,
      y: 520,
      title: 'ARCHIVE 09 // THE SIGNAL',
      message:
        'The fragments are not data—they are pieces of a single heartbeat trying to restart the clock.',
    },
  ],
  props: [
    { x: 150, y: 575, kind: 'pillar' },
    { x: 920, y: 485, kind: 'shelf' },
    { x: 1690, y: 520, kind: 'lamp' },
    { x: 2260, y: 495, kind: 'shelf' },
    { x: 3000, y: 490, kind: 'pipe' },
    { x: 3280, y: 470, kind: 'pillar' },
  ],
};

export const SECTOR_3: SectorDef = {
  id: 3,
  code: 'SECTOR 03',
  title: 'THE LAST SIGNAL',
  subtitle: '02:17 AM — Geothermal Core',
  objective: 'Recover the final 3 Fragments and restore the Core Relay',
  worldWidth: 3680,
  worldHeight: 880,
  spawn: { x: 100, y: 560 },
  exit: { x: 3440, y: 310, label: 'RESTORE THE SIGNAL', isFinalRelay: true },
  palette: {
    skyTop: '#050814',
    skyBottom: '#161b2f',
    fog: '#1e2438',
    accent: '#4de0e8',
    accentWarm: '#ffcf7c',
    platformTop: '#4a5a7a',
    platformBody: '#0c111f',
  },
  platforms: [
    // Entry catwalk
    { x: 0, y: 610, w: 320, h: 290, kind: 'solid', style: 'core' },
    // Phase bridge over turbine void
    { x: 390, y: 590, w: 145, h: 22, kind: 'phase', style: 'bridge' },
    { x: 605, y: 545, w: 170, h: 350, kind: 'solid', style: 'core' },
    // Piston elevator shaft
    {
      x: 840,
      y: 440,
      w: 120,
      h: 22,
      kind: 'piston',
      style: 'metal',
      moveX: 0,
      moveY: 110,
      speed: 1.25,
      phaseOffset: 0,
    },
    // Upper ring platform with Fragment 1
    { x: 1020, y: 370, w: 200, h: 24, kind: 'solid', style: 'core' },
    // Lower main floor continuation
    { x: 1010, y: 560, w: 380, h: 340, kind: 'solid', style: 'core' },

    // Laser & barrier corridor + Checkpoint 1
    { x: 1470, y: 540, w: 300, h: 360, kind: 'solid', style: 'core' },
    { x: 1840, y: 515, w: 150, h: 22, kind: 'phase', style: 'bridge' },
    {
      x: 2055,
      y: 490,
      w: 140,
      h: 22,
      kind: 'moving',
      style: 'metal',
      moveX: 150,
      moveY: 0,
      speed: 1.2,
      phaseOffset: 0.3,
    },
    { x: 2370, y: 490, w: 230, h: 410, kind: 'solid', style: 'core' },
    // Fragment 2 aerial phase gauntlet
    { x: 2280, y: 390, w: 140, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2460, y: 315, w: 160, h: 22, kind: 'oneway', style: 'metal' },

    // Final ascent toward the Core Signal Relay
    { x: 2680, y: 490, w: 160, h: 22, kind: 'phase', style: 'bridge' },
    { x: 2905, y: 445, w: 150, h: 22, kind: 'solid', style: 'core' },
    { x: 3115, y: 380, w: 140, h: 22, kind: 'phase', style: 'bridge' },
    // High spur for Fragment 3
    { x: 2960, y: 295, w: 150, h: 22, kind: 'oneway', style: 'metal' },
    { x: 3175, y: 230, w: 140, h: 22, kind: 'phase', style: 'bridge' },
    // Core Relay Summit
    { x: 3290, y: 310, w: 390, h: 590, kind: 'solid', style: 'core' },
  ],
  hazards: [
    // Deep abyss electrical haze at base of core
    { id: 's3_void', x: 0, y: 800, w: 3680, h: 120, kind: 'water' },
    // Laser pair in Sector 3 corridor
    {
      id: 's3_l1',
      x: 1180,
      y: 460,
      w: 18,
      h: 100,
      kind: 'laser',
      cycleOn: 1.9,
      cycleOff: 1.1,
      phaseOffset: 0,
      vertical: true,
    },
    {
      id: 's3_b1',
      x: 1665,
      y: 440,
      w: 20,
      h: 100,
      kind: 'barrier',
      vertical: true,
    },
    // Twin patrol drones
    {
      id: 's3_d1',
      x: 1890,
      y: 430,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 240,
      moveY: 0,
      speed: 1.45,
      phaseOffset: 0,
    },
    {
      id: 's3_sh1',
      x: 2480,
      y: 390,
      w: 22,
      h: 100,
      kind: 'shock',
      cycleOn: 1.7,
      cycleOff: 1.2,
      phaseOffset: 0.5,
      vertical: true,
    },
    {
      id: 's3_d2',
      x: 2860,
      y: 365,
      w: 52,
      h: 32,
      kind: 'drone',
      moveX: 165,
      moveY: 0,
      speed: 1.55,
      phaseOffset: 1.2,
    },
    {
      id: 's3_l2',
      x: 3325,
      y: 210,
      w: 18,
      h: 100,
      kind: 'laser',
      cycleOn: 1.6,
      cycleOff: 1.2,
      phaseOffset: 0.7,
      vertical: true,
    },
  ],
  fragments: [
    {
      id: 's3_f1',
      x: 1120,
      y: 315,
      label: 'FRAGMENT VII — CORE',
      hint: 'Turbine Upper Ring',
    },
    {
      id: 's3_f2',
      x: 2540,
      y: 265,
      label: 'FRAGMENT VIII — ARC',
      hint: 'Suspended Phase Deck',
    },
    {
      id: 's3_f3',
      x: 3245,
      y: 215,
      label: 'FRAGMENT IX — DAWN',
      hint: 'Above the Relay Gate',
    },
  ],
  checkpoints: [
    { id: 's3_cp1', x: 1525, y: 540, label: 'TURBINE CORRIDOR' },
    { id: 's3_cp2', x: 2415, y: 490, label: 'ASCENT DECK' },
  ],
  terminals: [
    {
      id: 's3_t1',
      x: 210,
      y: 610,
      title: 'CORE RELAY // FINAL LOG',
      message:
        'You reached the heart beneath the city. Gather the last three fragments and wake the morning.',
    },
    {
      id: 's3_t2',
      x: 1595,
      y: 540,
      title: 'PROTOCOL // 02:18 AM',
      message:
        'Time is not broken—only waiting for a steady hand to carry the signal forward.',
    },
  ],
  props: [
    { x: 140, y: 610, kind: 'pipe' },
    { x: 685, y: 545, kind: 'lamp' },
    { x: 1560, y: 540, kind: 'console' },
    { x: 2450, y: 490, kind: 'lamp' },
    { x: 3360, y: 310, kind: 'antenna' },
    { x: 3560, y: 310, kind: 'clock', text: '02:17' },
  ],
};

export const SECTORS: Record<SectorId, SectorDef> = {
  1: SECTOR_1,
  2: SECTOR_2,
  3: SECTOR_3,
};

export function getSectorDef(id: SectorId): SectorDef {
  return SECTORS[id];
}
