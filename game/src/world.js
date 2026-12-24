// World generation for Lantern Vale: a 4200x3200 open valley with a winding river,
// two bridges, a road network joining ten landmarks, forests, a village, farms,
// mountains, a coast with a lighthouse, villagers and animals. DOM-free: the same
// generator runs in the browser and in headless Node tests. All placement is seeded.

import { WORLD, LANDMARKS, landmarkById } from './config.js';
import { clamp, dist, distToPolyline, smoothPolyline } from './random.js';

// The river enters from the northern hills and leaves through the southern sea.
export const RIVER_CONTROL = [
  { x: 2920, y: -160 }, { x: 2680, y: 420 }, { x: 2980, y: 900 }, { x: 2540, y: 1400 },
  { x: 2780, y: 1920 }, { x: 2260, y: 2380 }, { x: 1720, y: 2760 }, { x: 1420, y: 3360 },
];
export const RIVER_WIDTH = 168;
export const COAST_Y = 2920; // sea begins (with a wavy edge) below this line

// Roads: polylines of control points between landmarks. Two cross the river on bridges.
export const ROAD_CONTROL = [
  [{ x: 1500, y: 1470 }, { x: 1640, y: 1580 }, { x: 1760, y: 1700 }],                                  // post -> market
  [{ x: 1500, y: 1400 }, { x: 1240, y: 1080 }, { x: 1060, y: 860 }, { x: 920, y: 760 }],               // post -> windmill
  [{ x: 1500, y: 1400 }, { x: 1780, y: 1180 }, { x: 1980, y: 960 }, { x: 2070, y: 880 }],              // post -> oak
  [{ x: 2070, y: 830 }, { x: 2480, y: 760 }, { x: 2870, y: 720 }, { x: 3380, y: 700 }],                // oak -> pine (bridge)
  [{ x: 1760, y: 1700 }, { x: 2060, y: 1660 }, { x: 2360, y: 1660 }],                                  // market -> mill
  [{ x: 1500, y: 1500 }, { x: 1220, y: 1820 }, { x: 980, y: 1980 }, { x: 900, y: 2060 }],               // village -> farm
  [{ x: 880, y: 2120 }, { x: 980, y: 2460 }, { x: 1140, y: 2720 }],                                     // farm -> harbor
  [{ x: 1180, y: 2760 }, { x: 860, y: 2720 }, { x: 600, y: 2660 }],                                     // harbor -> lighthouse
  [{ x: 2360, y: 1700 }, { x: 2620, y: 2020 }, { x: 3060, y: 2260 }, { x: 3500, y: 2400 }],             // mill -> snowcap (bridge)
  [{ x: 1760, y: 1760 }, { x: 1620, y: 2140 }, { x: 1380, y: 2520 }, { x: 1200, y: 2740 }],             // market -> harbor
];

// Bridges sit where roads cross the river; each is a rotated deck the player can walk/drive.
export const BRIDGES = [
  { x: 2870, y: 722, angle: -0.06, len: 330, wid: 92, name: 'Pinewatch Bridge' },
  { x: 2640, y: 2040, angle: 0.62, len: 340, wid: 92, name: 'Snowcap Bridge' },
];

const VILLAGE_HOUSES = [
  // x, y, w, h, roof colour index, wall tint — a ring of cottages around the plaza.
  [1320, 1280, 128, 104, 0], [1680, 1270, 118, 98, 1], [1240, 1520, 112, 96, 2],
  [1360, 1760, 124, 100, 1], [1620, 1900, 116, 94, 0], [1900, 1500, 120, 100, 2],
  [1960, 1860, 110, 92, 0], [1180, 1180, 104, 90, 1], [1860, 1180, 108, 92, 0],
  [1420, 1120, 112, 92, 2], [2050, 1640, 106, 90, 1], [1120, 1700, 108, 92, 0],
];
const ROOFS = ['#b8452c', '#3f6d8e', '#d98e32', '#7a4a8e', '#4e7a4a'];
const WALLS = ['#f3e2c2', '#f7ecd4', '#eed9b8', '#f2dcc8', '#e6e8d2'];
const COATS = ['#c93b2e', '#3f6d8e', '#588157', '#d98e32', '#7a4a8e', '#277da1', '#b56576', '#606c38'];

export function createWorld(rng) {
  const river = smoothPolyline(RIVER_CONTROL, 16);
  const roads = ROAD_CONTROL.map((r) => smoothPolyline(r, 10));

  const onRoad = (x, y, pad = 46) => roads.some((r) => distToPolyline(x, y, r).d < pad);
  const inRiver = (x, y, pad = 0) => distToPolyline(x, y, river).d < RIVER_WIDTH / 2 + pad;
  const nearLandmark = (x, y, pad = 150) => LANDMARKS.some((l) => dist(x, y, l.x, l.y) < pad);
  const coastY = (x) => COAST_Y + Math.sin(x / 420) * 46 + Math.sin(x / 173) * 22;

  // --- Buildings -------------------------------------------------------------
  const houses = VILLAGE_HOUSES.map(([x, y, w, h, roof], i) => ({
    x, y, w, h, roof: ROOFS[roof], wall: WALLS[i % WALLS.length],
    chimney: rng.chance(0.75), seed: rng.next() * 100, kind: 'cottage',
  }));
  // Outlying cottages and barns scattered along the lanes.
  const outposts = [
    [700, 1120], [2280, 1180], [3080, 1180], [660, 1700], [3220, 1760], [2560, 2620],
    [1980, 2380], [560, 980], [3680, 1080], [3900, 1980], [420, 2100], [2920, 420],
  ];
  for (const [x, y] of outposts) {
    if (inRiver(x, y, 60) || y > coastY(x) - 120) continue;
    houses.push({
      x, y, w: rng.int(96, 128), h: rng.int(84, 104),
      roof: rng.pick(ROOFS), wall: rng.pick(WALLS),
      chimney: rng.chance(0.7), seed: rng.next() * 100, kind: rng.chance(0.35) ? 'barn' : 'cottage',
    });
  }

  // Market stalls around Market Square.
  const stalls = [];
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    stalls.push({
      x: 1760 + Math.cos(a) * rng.range(120, 190), y: 1730 + Math.sin(a) * rng.range(90, 140),
      awning: rng.pick(['#e4572e', '#f2a541', '#588157', '#277da1', '#b56576']),
      goods: rng.pick(['fruit', 'bread', 'flowers', 'pots', 'cloth']), seed: rng.next() * 10,
    });
  }

  // --- Vegetation ------------------------------------------------------------
  // Forest density follows noise + named woods; clearings keep roads/village open.
  const trees = [];
  let guard = 0;
  while (trees.length < 1150 && guard < 30000) {
    guard += 1;
    const x = rng.range(60, WORLD.w - 60), y = rng.range(60, WORLD.h - 60);
    if (y > coastY(x) - 90 || inRiver(x, y, 26) || onRoad(x, y, 52) || nearLandmark(x, y, 165)) continue;
    if (houses.some((h) => Math.abs(x - h.x) < h.w / 2 + 44 && Math.abs(y - h.y) < h.h / 2 + 44)) continue;
    const woods = rng.noise2(x / 620, y / 620);
    const pineBias = clamp((x - 2300) / 1400, 0, 1) * 0.55 + clamp((900 - y) / 900, 0, 1) * 0.3;
    if (rng.next() > woods * 0.95 + pineBias * 0.35 - 0.12) continue;
    const pine = rng.chance(0.28 + pineBias);
    trees.push({ x, y, pine, s: rng.range(0.8, 1.45), seed: rng.next() * 100, hue: rng.range(-8, 10) });
  }
  // The Old Oak itself, plus a ring of guardian pines at Pinewatch.
  trees.push({ x: 2070, y: 790, pine: false, s: 2.6, seed: 7, hue: 0, ancient: true });
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2;
    trees.push({ x: 3380 + Math.cos(a) * 210, y: 680 + Math.sin(a) * 170, pine: true, s: rng.range(1.1, 1.5), seed: rng.next() * 100, hue: 0 });
  }

  const flowers = [];
  for (let i = 0; i < 2600; i += 1) {
    const x = rng.range(40, WORLD.w - 40), y = rng.range(40, WORLD.h - 40);
    if (y > coastY(x) - 40 || inRiver(x, y, 8) || onRoad(x, y, 30)) continue;
    if (rng.noise2(x / 480 + 9, y / 480) < 0.42) continue;
    flowers.push({ x, y, c: rng.pick(['#ffffff', '#ffd166', '#ef476f', '#c77dff', '#ff9e6d']), s: rng.range(2.2, 4.2) });
  }
  const grassTufts = [];
  for (let i = 0; i < 2200; i += 1) {
    const x = rng.range(30, WORLD.w - 30), y = rng.range(30, WORLD.h - 30);
    if (y > coastY(x) - 30 || inRiver(x, y, 4) || onRoad(x, y, 26)) continue;
    grassTufts.push({ x, y, s: rng.range(0.7, 1.5), lean: rng.range(-0.4, 0.4) });
  }
  const rocks = [];
  for (let i = 0; i < 170; i += 1) {
    const x = rng.range(50, WORLD.w - 50), y = rng.range(50, WORLD.h - 50);
    if (y > coastY(x) - 20 || onRoad(x, y, 40) || nearLandmark(x, y, 110)) continue;
    rocks.push({ x, y, s: rng.range(0.6, 1.9), seed: rng.next() * 100 });
  }
  // Sunflower rows + crop fields at the farm, wheat at the windmill.
  const sunflowers = [];
  for (let row = 0; row < 7; row += 1) {
    for (let col = 0; col < 16; col += 1) {
      sunflowers.push({ x: 640 + col * 34 + rng.range(-6, 6), y: 2240 + row * 40 + rng.range(-6, 6), s: rng.range(0.85, 1.25), seed: rng.next() * 10 });
    }
  }

  // --- Mountains (north-east rim and the Snowcap massif) ----------------------
  const mountains = [];
  const peaks = [
    [3560, 2260, 1.5], [3780, 2420, 1.25], [3340, 2480, 1.05], [3920, 2180, 1.1],
    [3680, 2620, 0.95], [3160, 2280, 0.8], [3980, 300, 1.3], [3720, 180, 1.0],
    [4040, 640, 1.15], [300, 320, 1.0], [120, 640, 0.85], [520, 180, 0.8],
  ];
  for (const [x, y, s] of peaks) mountains.push({ x, y, s, seed: rng.next() * 100 });

  // --- Lanterns along roads and in the village (they glow at dusk) ------------
  const lanterns = [];
  for (const road of roads) {
    for (let i = 4; i < road.length - 4; i += 9) {
      const p = road[i], q = road[i + 1];
      const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.PI / 2;
      lanterns.push({ x: p.x + Math.cos(a) * 44, y: p.y + Math.sin(a) * 44, seed: rng.next() * 10 });
    }
  }
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    lanterns.push({ x: 1580 + Math.cos(a) * 300, y: 1580 + Math.sin(a) * 250, seed: rng.next() * 10 });
  }

  // --- People and animals ------------------------------------------------------
  const villagers = [];
  const homes = [[1500, 1500], [1760, 1700], [920, 760], [880, 2080], [1180, 2720], [2070, 880], [2360, 1700]];
  for (let i = 0; i < 26; i += 1) {
    const home = homes[i % homes.length];
    villagers.push({
      x: home[0] + rng.range(-170, 170), y: home[1] + rng.range(-130, 130),
      homeX: home[0], homeY: home[1], coat: rng.pick(COATS), skin: rng.pick(['#f2c49b', '#d99e73', '#a9714b', '#f7d7b5']),
      hat: rng.pick(['cap', 'brim', 'bun', 'hood', 'none']), dir: rng.range(0, Math.PI * 2),
      speed: rng.range(26, 46), phase: rng.range(0, 10), wait: rng.range(0, 3), tx: 0, ty: 0, moving: false,
    });
  }
  const sheep = [];
  for (let i = 0; i < 16; i += 1) {
    sheep.push({ x: 620 + rng.range(0, 520), y: 1860 + rng.range(0, 260), dir: rng.range(0, 6.28), phase: rng.range(0, 10), graze: rng.range(0, 4), s: rng.range(0.85, 1.15) });
  }
  const deer = [];
  for (let i = 0; i < 9; i += 1) {
    deer.push({ x: rng.range(2900, 3800), y: rng.range(500, 1300), dir: rng.range(0, 6.28), phase: rng.range(0, 10), graze: rng.range(0, 4), s: rng.range(0.9, 1.15) });
  }
  const birds = [];
  for (let i = 0; i < 22; i += 1) {
    birds.push({ x: rng.range(0, WORLD.w), y: rng.range(0, WORLD.h), dir: rng.range(0, 6.28), speed: rng.range(55, 95), phase: rng.range(0, 10), alt: rng.range(0.7, 1.4) });
  }
  const ducks = [];
  for (let i = 0; i < 8; i += 1) {
    const p = river[Math.floor(rng.range(10, river.length - 10))];
    ducks.push({ x: p.x + rng.range(-40, 40), y: p.y + rng.range(-40, 40), dir: rng.range(0, 6.28), phase: rng.range(0, 10) });
  }

  const fields = [
    { x: 880, y: 2360, w: 560, h: 300, angle: 0.04, crop: 'sunflower' },
    { x: 1180, y: 620, w: 420, h: 260, angle: -0.1, crop: 'wheat' },
    { x: 620, y: 1420, w: 380, h: 300, angle: 0.07, crop: 'green' },
    { x: 3220, y: 1420, w: 460, h: 300, angle: -0.05, crop: 'wheat' },
    { x: 2260, y: 2520, w: 520, h: 280, angle: 0.03, crop: 'green' },
  ];

  return {
    river, roads, bridges: BRIDGES, houses, stalls, trees, flowers, grassTufts, rocks,
    sunflowers, mountains, lanterns, villagers, sheep, deer, birds, ducks, fields,
    landmarks: LANDMARKS, coastY, inRiver, onRoad,
  };
}

// --- Collision queries (used by movement and by headless tests) ----------------
export function onBridge(world, x, y) {
  return world.bridges.some((b) => {
    const dx = x - b.x, dy = y - b.y;
    const cos = Math.cos(-b.angle), sin = Math.sin(-b.angle);
    const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
    return Math.abs(lx) < b.len / 2 && Math.abs(ly) < b.wid / 2;
  });
}

export function isWater(world, x, y) {
  if (onBridge(world, x, y)) return false;
  if (y > world.coastY(x) + 26) return true;               // the southern sea
  return distToPolyline(x, y, world.river).d < RIVER_WIDTH / 2 - 6;
}

/** Can a circle of `radius` centred at (x,y) stand here? Water, buildings, tree
 *  trunks, mountain feet and the world edge all block; bridges and roads never do. */
export function isBlocked(world, x, y, radius = 16) {
  if (x < 46 + radius || y < 46 + radius || x > WORLD.w - 46 - radius || y > WORLD.h - 46 - radius) return true;
  if (isWater(world, x, y)) return true;
  for (const h of world.houses) {
    if (Math.abs(x - h.x) < h.w / 2 + radius * 0.7 && Math.abs(y - h.y) < h.h / 2 + radius * 0.7) return true;
  }
  for (const l of world.landmarks) {
    const r = l.kind === 'lighthouse' ? 52 : l.kind === 'windmill' ? 56 : l.kind === 'shrine' ? 40 : 62;
    if (l.kind !== 'market' && dist(x, y, l.x, l.y) < r + radius * 0.5) return true;
  }
  for (const m of world.mountains) {
    if (dist(x, y, m.x, m.y) < 128 * m.s + radius) return true;
  }
  for (const t of world.trees) {
    if (Math.abs(x - t.x) > 30 || Math.abs(y - t.y) > 30) continue;
    if (dist(x, y, t.x, t.y) < 11 * t.s + radius * 0.6) return true;
  }
  return false;
}

export { landmarkById };
