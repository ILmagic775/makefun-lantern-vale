// Renderer for Lantern Vale. The static terrain (grass, river, roads, fields, coast)
// is pre-rendered once to an offscreen canvas; everything with height — trees, houses,
// landmarks, people, animals, the cart — is drawn each frame sorted by y so the
// courier walks behind rooftops and in front of fences like a proper 2.5D world.
// All art is procedural canvas drawing: gradients, shadows and outlines, no assets.

import { WORLD, PALETTE } from './config.js';
import { createRandom, clamp, dist } from './random.js';
import { objective } from './entities.js';

const TERRAIN_SCALE = 0.5;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(ctx, x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function shadow(ctx, x, y, rx, ry, alpha = 0.22) {
  ellipse(ctx, x, y, rx, ry, `rgba(24,44,24,${alpha})`);
}
function polyline(ctx, points, width, color, cap = 'round') {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = cap; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
}

// ---------------------------------------------------------------- terrain ----
function buildTerrain(world, seed) {
  const rng = createRandom(seed ^ 0x9e3779b9);
  const c = document.createElement('canvas');
  c.width = WORLD.w * TERRAIN_SCALE; c.height = WORLD.h * TERRAIN_SCALE;
  const ctx = c.getContext('2d');
  ctx.scale(TERRAIN_SCALE, TERRAIN_SCALE);

  // Base grass with a soft north-cool to south-warm gradient.
  const base = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  base.addColorStop(0, '#6fae52'); base.addColorStop(0.45, PALETTE.grassA);
  base.addColorStop(0.8, '#84bc5c'); base.addColorStop(1, '#9cc46a');
  ctx.fillStyle = base; ctx.fillRect(0, 0, WORLD.w, WORLD.h);

  // Layered grass patches from value noise — meadows, mossy woods floor, dry knolls.
  for (let i = 0; i < 2600; i += 1) {
    const x = rng.range(0, WORLD.w), y = rng.range(0, WORLD.h);
    const n = rng.noise2(x / 520, y / 520);
    const r = rng.range(46, 190);
    const colors = n > 0.62 ? ['rgba(168,217,124,0.35)', 'rgba(147,201,107,0.4)']
      : n < 0.36 ? ['rgba(63,125,62,0.34)', 'rgba(46,107,62,0.3)']
        : ['rgba(121,182,87,0.35)', 'rgba(199,214,120,0.22)'];
    ellipse(ctx, x, y, r, r * rng.range(0.45, 0.75), rng.pick(colors));
  }
  // Dry golden clearings on the western hills.
  for (let i = 0; i < 130; i += 1) {
    ellipse(ctx, rng.range(80, 1500), rng.range(120, 1500), rng.range(40, 130), rng.range(24, 70),
      'rgba(222,199,116,0.20)');
  }

  // Crop fields with ploughed rows.
  for (const f of world.fields) {
    ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.angle);
    const soil = f.crop === 'wheat' ? '#d9b95e' : f.crop === 'sunflower' ? '#8a6a3b' : '#5f9e4e';
    ctx.fillStyle = soil; rr(ctx, -f.w / 2, -f.h / 2, f.w, f.h, 18); ctx.fill();
    ctx.strokeStyle = 'rgba(90,60,30,0.35)'; ctx.lineWidth = 5; ctx.stroke();
    for (let y = -f.h / 2 + 16; y < f.h / 2 - 8; y += 26) {
      ctx.strokeStyle = f.crop === 'green' ? 'rgba(46,107,62,0.5)' : 'rgba(120,84,36,0.45)';
      ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(-f.w / 2 + 14, y); ctx.lineTo(f.w / 2 - 14, y); ctx.stroke();
      if (f.crop === 'wheat') {
        ctx.strokeStyle = 'rgba(246,214,120,0.8)'; ctx.lineWidth = 3;
        for (let x = -f.w / 2 + 24; x < f.w / 2 - 16; x += 30) {
          ctx.beginPath(); ctx.moveTo(x, y + 4); ctx.lineTo(x + 5, y - 12); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  // Village plaza: cobbled ellipse where the lanes meet.
  ellipse(ctx, 1580, 1590, 330, 262, '#cbb083');
  ellipse(ctx, 1580, 1590, 300, 236, '#d8bc8d');
  for (let i = 0; i < 520; i += 1) {
    const a = rng.range(0, Math.PI * 2), r = Math.sqrt(rng.next());
    ellipse(ctx, 1580 + Math.cos(a) * r * 292, 1590 + Math.sin(a) * r * 228,
      rng.range(7, 15), rng.range(5, 9), rng.pick(['rgba(180,150,105,0.55)', 'rgba(232,213,174,0.6)', 'rgba(160,128,88,0.45)']));
  }
  ellipse(ctx, 1580, 1590, 54, 40, '#b9d6dd'); // plaza fountain basin
  ellipse(ctx, 1580, 1586, 42, 30, '#7fc4d4');

  // Roads: dark edge, warm dirt, pale centre worn by cart wheels.
  for (const road of world.roads) {
    polyline(ctx, road, 62, PALETTE.roadEdge);
    polyline(ctx, road, 52, PALETTE.road);
    polyline(ctx, road, 34, '#e4c88f');
    ctx.setLineDash([4, 46]);
    polyline(ctx, road, 5, 'rgba(255,246,227,0.5)');
    ctx.setLineDash([]);
  }
  // Wheel ruts + scattered pebbles along the lanes.
  for (const road of world.roads) {
    for (let i = 2; i < road.length - 2; i += 3) {
      const p = road[i];
      ellipse(ctx, p.x + rng.range(-20, 20), p.y + rng.range(-20, 20), rng.range(3, 7), rng.range(2, 4),
        'rgba(150,116,72,0.5)');
    }
  }

  // River: sandy banks, deep channel, bright shallows, foam flecks.
  polyline(ctx, world.river, 216, '#e3cf9c');
  polyline(ctx, world.river, 196, '#cfe0b8');
  polyline(ctx, world.river, 172, PALETTE.waterDeep);
  polyline(ctx, world.river, 148, PALETTE.water);
  polyline(ctx, world.river, 96, '#57b6c9');
  polyline(ctx, world.river, 44, 'rgba(160,226,235,0.55)');
  for (let i = 4; i < world.river.length - 4; i += 2) {
    const p = world.river[i];
    ellipse(ctx, p.x + rng.range(-58, 58), p.y + rng.range(-58, 58), rng.range(8, 26), rng.range(3, 7),
      'rgba(255,255,255,0.28)');
  }
  // Lily pads in the slow bends.
  for (let i = 0; i < 46; i += 1) {
    const p = world.river[Math.floor(rng.range(8, world.river.length - 8))];
    const x = p.x + rng.range(-64, 64), y = p.y + rng.range(-64, 64);
    ellipse(ctx, x, y, rng.range(9, 17), rng.range(7, 12), 'rgba(64,145,84,0.85)');
    if (rng.chance(0.4)) ellipse(ctx, x + 4, y - 3, 4, 4, '#ffb7c5');
  }

  // Southern sea with a wavy foam shoreline and sandy beach.
  ctx.beginPath();
  ctx.moveTo(0, WORLD.h);
  for (let x = 0; x <= WORLD.w; x += 60) ctx.lineTo(x, world.coastY(x) + 34);
  ctx.lineTo(WORLD.w, WORLD.h); ctx.closePath();
  const sea = ctx.createLinearGradient(0, 2880, 0, WORLD.h);
  sea.addColorStop(0, '#57b6c9'); sea.addColorStop(0.4, '#2e8bab'); sea.addColorStop(1, '#1c5f82');
  ctx.fillStyle = sea; ctx.fill();
  ctx.beginPath();
  for (let x = 0; x <= WORLD.w; x += 60) {
    const y = world.coastY(x) - 6;
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  for (let x = WORLD.w; x >= 0; x -= 60) ctx.lineTo(x, world.coastY(x) + 52);
  ctx.closePath(); ctx.fillStyle = PALETTE.sand; ctx.fill();
  for (let i = 0; i < 240; i += 1) {
    const x = rng.range(0, WORLD.w);
    ellipse(ctx, x, world.coastY(x) + rng.range(30, 150), rng.range(14, 44), rng.range(3, 6),
      'rgba(255,255,255,0.35)');
  }

  // Mountain foothill shading (peaks themselves are drawn sorted, above terrain).
  for (const m of world.mountains) {
    ellipse(ctx, m.x, m.y + 60 * m.s, 230 * m.s, 96 * m.s, 'rgba(90,110,90,0.35)');
    ellipse(ctx, m.x, m.y + 40 * m.s, 180 * m.s, 74 * m.s, 'rgba(120,140,110,0.3)');
  }

  // Flower drifts and grass texture baked in for richness at any zoom.
  for (const f of world.flowers) {
    ellipse(ctx, f.x, f.y, f.s, f.s * 0.8, f.c);
    ellipse(ctx, f.x, f.y, f.s * 0.4, f.s * 0.35, '#fff3b0');
  }
  ctx.strokeStyle = 'rgba(46,107,62,0.55)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const g of world.grassTufts) {
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.lineTo(g.x + g.lean * 10 * g.s, g.y - 13 * g.s);
    ctx.moveTo(g.x + 5, g.y);
    ctx.lineTo(g.x + 5 - g.lean * 8 * g.s, g.y - 10 * g.s);
    ctx.stroke();
  }
  return c;
}

// ---------------------------------------------------------------- pieces -----
function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.1 + t.seed) * 2.2;
  shadow(ctx, t.x + 16 * t.s, t.y + 8 * t.s, 34 * t.s, 13 * t.s, 0.2);
  ctx.fillStyle = '#6b4226';
  ctx.fillRect(t.x - 5 * t.s, t.y - 26 * t.s, 10 * t.s, 28 * t.s);
  if (t.pine) {
    const layers = [[58, -34], [46, -74], [33, -110], [19, -142]];
    for (const [w, top] of layers) {
      const grad = ctx.createLinearGradient(t.x - w * t.s, 0, t.x + w * t.s, 0);
      grad.addColorStop(0, '#1f4d2c'); grad.addColorStop(0.55, '#2e6b3e'); grad.addColorStop(1, '#3f8a4f');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(t.x + sway, t.y + (top - 34) * t.s);
      ctx.lineTo(t.x - w * t.s, t.y + top * t.s + 34 * t.s);
      ctx.quadraticCurveTo(t.x, t.y + top * t.s + 22 * t.s, t.x + w * t.s, t.y + top * t.s + 34 * t.s);
      ctx.closePath(); ctx.fill();
    }
    ellipse(ctx, t.x - 12 * t.s, t.y - 96 * t.s, 9 * t.s, 20 * t.s, 'rgba(150,220,150,0.35)');
  } else {
    const autumn = t.seed % 9 < 1.4;
    const blobs = [[0, -78, 52], [-38, -58, 38], [38, -58, 40], [-16, -102, 40], [20, -104, 36], [0, -52, 44]];
    for (const [ox, oy, r] of blobs) {
      const grad = ctx.createRadialGradient(
        t.x + (ox - 12) * t.s + sway, t.y + (oy - 14) * t.s, 4,
        t.x + ox * t.s + sway, t.y + oy * t.s, r * t.s);
      if (autumn) { grad.addColorStop(0, '#f2a541'); grad.addColorStop(0.6, '#dd7e2e'); grad.addColorStop(1, '#b85c22'); }
      else { grad.addColorStop(0, '#8fd07a'); grad.addColorStop(0.55, '#4e9a51'); grad.addColorStop(1, '#2f7038'); }
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(t.x + ox * t.s + sway, t.y + oy * t.s, r * t.s, 0, Math.PI * 2); ctx.fill();
    }
    // Fruit / blossom dots.
    ctx.fillStyle = autumn ? 'rgba(255,220,150,0.8)' : 'rgba(255,183,197,0.75)';
    for (let i = 0; i < 7; i += 1) {
      const a = t.seed * 3 + i * 2.4;
      ellipse(ctx, t.x + Math.cos(a) * 40 * t.s + sway, t.y - 78 * t.s + Math.sin(a) * 34 * t.s, 3.4 * t.s, 3.4 * t.s, ctx.fillStyle);
    }
  }
}

function drawHouse(ctx, h, time, dusk) {
  const { x, y, w, h: hh } = h;
  shadow(ctx, x + 18, y + hh / 2 + 8, w * 0.62, 20, 0.24);
  // Walls with timber framing.
  const wallGrad = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  wallGrad.addColorStop(0, h.wall); wallGrad.addColorStop(1, '#e2cda6');
  ctx.fillStyle = wallGrad;
  rr(ctx, x - w / 2, y - hh / 2, w, hh, 6); ctx.fill();
  ctx.strokeStyle = PALETTE.timber; ctx.lineWidth = 4; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(122,74,43,0.65)';
  for (const fx of [-0.32, 0, 0.32]) {
    ctx.beginPath(); ctx.moveTo(x + fx * w, y - hh / 2 + 4); ctx.lineTo(x + fx * w, y + hh / 2 - 4); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(x - w / 2 + 4, y); ctx.lineTo(x + w / 2 - 4, y); ctx.stroke();
  // Roof: shaded slopes, ridge, shingle lines, eaves.
  const roofTop = y - hh / 2 - hh * 0.62;
  const roofGrad = ctx.createLinearGradient(x - w * 0.62, 0, x + w * 0.62, 0);
  roofGrad.addColorStop(0, h.roof); roofGrad.addColorStop(0.5, shade(h.roof, 26)); roofGrad.addColorStop(1, shade(h.roof, -24));
  ctx.fillStyle = roofGrad;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.62, y - hh / 2 + 6);
  ctx.lineTo(x, roofTop);
  ctx.lineTo(x + w * 0.62, y - hh / 2 + 6);
  ctx.quadraticCurveTo(x, y - hh / 2 - 8, x - w * 0.62, y - hh / 2 + 6);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(60,32,18,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 2.4;
  for (let i = 1; i <= 3; i += 1) {
    const t = i / 4;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.62 * (1 - t), y - hh / 2 + 6 + (roofTop - y + hh / 2 - 6) * t);
    ctx.lineTo(x + w * 0.62 * (1 - t), y - hh / 2 + 6 + (roofTop - y + hh / 2 - 6) * t);
    ctx.stroke();
  }
  ellipse(ctx, x, roofTop + 2, 12, 5, shade(h.roof, 40));
  if (h.chimney) {
    ctx.fillStyle = '#9a6a52';
    ctx.fillRect(x + w * 0.24, roofTop + 6, 17, 34);
    ctx.fillStyle = '#7c5240'; ctx.fillRect(x + w * 0.24 - 3, roofTop + 2, 23, 8);
  }
  // Door + windows (warm at dusk) + flower boxes.
  ctx.fillStyle = '#6b4226';
  rr(ctx, x - 15, y + hh / 2 - 52, 30, 52, 13); ctx.fill();
  ellipse(ctx, x + 8, y + hh / 2 - 26, 3.4, 3.4, '#f6bd60');
  for (const wx of [x - w * 0.33, x + w * 0.33]) {
    ctx.fillStyle = dusk > 0.25 ? '#ffd98a' : '#bfe3ec';
    rr(ctx, wx - 14, y - 8, 28, 32, 4); ctx.fill();
    ctx.strokeStyle = PALETTE.timber; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(wx, y - 8); ctx.lineTo(wx, y + 24);
    ctx.moveTo(wx - 14, y + 8); ctx.lineTo(wx + 14, y + 8); ctx.stroke();
    ctx.fillStyle = '#7a4a2b'; ctx.fillRect(wx - 17, y + 26, 34, 9);
    for (let i = 0; i < 4; i += 1) {
      ellipse(ctx, wx - 12 + i * 8, y + 25 + Math.sin(time * 2 + i + h.seed) * 1.2, 4.4, 4.4,
        ['#ef476f', '#ffd166', '#ffffff', '#c77dff'][i]);
    }
  }
  if (h.kind === 'barn') {
    ctx.strokeStyle = 'rgba(255,246,227,0.85)'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x - 22, y + hh / 2 - 58); ctx.lineTo(x + 22, y + hh / 2 - 2);
    ctx.moveTo(x + 22, y + hh / 2 - 58); ctx.lineTo(x - 22, y + hh / 2 - 2);
    ctx.stroke();
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawPerson(ctx, x, y, opts) {
  const { coat, skin, hat, dir, phase, moving, scale = 1, scarf = null, parcel = false } = opts;
  const bob = moving ? Math.abs(Math.sin(phase)) * 4 : Math.sin(phase * 0.4) * 1.2;
  const legSwing = moving ? Math.sin(phase) * 11 : 0;
  const face = Math.cos(dir) >= 0 ? 1 : -1;
  const front = Math.sin(dir) > -0.35;
  shadow(ctx, x + 4, y + 4, 20 * scale, 8 * scale, 0.26);
  ctx.save(); ctx.translate(x, y - bob); ctx.scale(scale * face, scale);
  // Legs + boots.
  ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-3, -26); ctx.lineTo(-3 + legSwing, -2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(5, -26); ctx.lineTo(5 - legSwing, -2); ctx.stroke();
  ctx.fillStyle = '#33241a';
  ellipse(ctx, -1 + legSwing, -1, 7, 4, '#33241a');
  ellipse(ctx, 7 - legSwing, -1, 7, 4, '#33241a');
  // Coat body with belt and satchel.
  const bodyGrad = ctx.createLinearGradient(-16, 0, 18, 0);
  bodyGrad.addColorStop(0, shade(coat.startsWith('#') ? coat : '#588157', -18));
  bodyGrad.addColorStop(0.55, coat); bodyGrad.addColorStop(1, shade(coat.startsWith('#') ? coat : '#588157', 22));
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-15, -24); ctx.quadraticCurveTo(-18, -58, -8, -66);
  ctx.lineTo(10, -66); ctx.quadraticCurveTo(19, -56, 16, -24);
  ctx.quadraticCurveTo(0, -17, -15, -24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,26,16,0.5)'; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.fillStyle = '#6b4226'; ctx.fillRect(-15, -38, 31, 7);
  ellipse(ctx, 2, -34.5, 4.4, 4.4, '#f6bd60');
  // Arms swinging.
  ctx.strokeStyle = shade(coat.startsWith('#') ? coat : '#588157', -8); ctx.lineWidth = 8;
  const armSwing = moving ? Math.sin(phase) * 9 : 2;
  ctx.beginPath(); ctx.moveTo(9, -60); ctx.lineTo(15 - armSwing * 0.6, -36); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9, -60); ctx.lineTo(-15 + armSwing * 0.6, -36); ctx.stroke();
  ellipse(ctx, 15 - armSwing * 0.6, -35, 4.6, 4.6, skin);
  ellipse(ctx, -15 + armSwing * 0.6, -35, 4.6, 4.6, skin);
  if (parcel) {
    ctx.fillStyle = '#c98f4e'; rr(ctx, -16, -96, 32, 26, 4); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.6; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.lineTo(0, -70); ctx.moveTo(-16, -83); ctx.lineTo(16, -83); ctx.stroke();
    ellipse(ctx, 0, -97, 6, 4, '#e4572e');
  }
  // Head, hair, face.
  ellipse(ctx, 1, -80, 14.5, 15.5, skin);
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath(); ctx.arc(0, -84, 14.5, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ellipse(ctx, -11, -72, 5, 10, '#5a3a22'); // side hair
  if (front) {
    ellipse(ctx, 6.5, -79, 2.1, 2.8, '#26301f');
    ellipse(ctx, 12, -73, 3.6, 2.6, 'rgba(244,140,120,0.65)');
    ctx.strokeStyle = '#8a4a3a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(8, -72, 4, 0.15 * Math.PI, 0.75 * Math.PI); ctx.stroke();
  }
  if (hat === 'cap') {
    ctx.fillStyle = '#c93b2e';
    ctx.beginPath(); ctx.arc(1, -88, 14, Math.PI, Math.PI * 2); ctx.fill();
    ellipse(ctx, 15, -87, 9, 3.6, '#a52e22');
    ellipse(ctx, 1, -101, 4.6, 4.6, '#f6bd60');
  } else if (hat === 'brim') {
    ellipse(ctx, 1, -90, 21, 6, '#d9a441');
    ctx.fillStyle = '#c98f2e'; rr(ctx, -10, -104, 22, 15, 6); ctx.fill();
  } else if (hat === 'bun') {
    ellipse(ctx, -9, -96, 7, 7, '#3a2a1c');
  } else if (hat === 'hood') {
    ctx.strokeStyle = coat; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(1, -80, 16, Math.PI * 0.75, Math.PI * 2.1); ctx.stroke();
  }
  if (scarf) {
    const flutter = Math.sin(phase * 1.7) * 5 - (moving ? 9 : 0);
    ctx.fillStyle = scarf;
    rr(ctx, -13, -68, 27, 9, 4.5); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-11, -62);
    ctx.quadraticCurveTo(-26, -56 + flutter, -34, -42 + flutter);
    ctx.lineTo(-22, -38 + flutter * 0.6);
    ctx.quadraticCurveTo(-17, -50, -8, -54);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f6bd60'; ctx.fillRect(-13, -63, 27, 3);
  }
  ctx.restore();
}

function drawCart(ctx, cart, state, time) {
  const { x, y, angle } = cart;
  shadow(ctx, x + 8, y + 20, 62, 20, 0.28);
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  // Shafts + bed.
  ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(38, -14); ctx.lineTo(74, -20); ctx.moveTo(38, 14); ctx.lineTo(74, 20); ctx.stroke();
  const bedGrad = ctx.createLinearGradient(0, -30, 0, 30);
  bedGrad.addColorStop(0, '#d94f3d'); bedGrad.addColorStop(0.55, '#c93b2e'); bedGrad.addColorStop(1, '#9c2a20');
  ctx.fillStyle = bedGrad; rr(ctx, -46, -30, 88, 60, 12); ctx.fill();
  ctx.strokeStyle = '#6e1d16'; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,180,0.5)'; ctx.lineWidth = 3;
  for (const yy of [-18, -6, 6, 18]) { ctx.beginPath(); ctx.moveTo(-42, yy); ctx.lineTo(38, yy); ctx.stroke(); }
  // Parcels piled in the back.
  const parcels = [[-32, -16, 30, 24, '#c98f4e'], [-30, 6, 26, 22, '#d9a45e'], [-6, -14, 24, 22, '#bd843f']];
  for (const [px, py, pw, ph, col] of parcels) {
    ctx.fillStyle = col; rr(ctx, px, py, pw, ph, 4); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + pw / 2, py); ctx.lineTo(px + pw / 2, py + ph); ctx.stroke();
  }
  if (state.carrying) {
    ctx.fillStyle = '#e8b96a'; rr(ctx, -16, -13, 30, 26, 4); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.6; ctx.stroke();
    ellipse(ctx, -1, 0, 6, 6, '#e4572e');
  }
  // Driver bench + lanterns.
  ctx.fillStyle = '#7a4a2b'; rr(ctx, 16, -24, 22, 48, 6); ctx.fill();
  for (const ly of [-34, 34]) {
    ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(40, ly * 0.8); ctx.lineTo(48, ly); ctx.stroke();
    const glow = ctx.createRadialGradient(50, ly, 2, 50, ly, 26);
    glow.addColorStop(0, 'rgba(255,214,120,0.95)'); glow.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(50, ly, 26, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a'; rr(ctx, 44, ly - 7, 12, 14, 3); ctx.fill();
    ctx.strokeStyle = '#6e1d16'; ctx.lineWidth = 2.4; ctx.stroke();
  }
  // Wheels with rotating spokes.
  for (const wy of [-34, 34]) {
    ctx.save(); ctx.translate(-8, wy);
    ctx.fillStyle = '#4a3628'; ctx.beginPath(); ctx.arc(0, 0, 19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a5a2b'; ctx.beginPath(); ctx.arc(0, 0, 14.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f3e2c2'; ctx.lineWidth = 3.4;
    for (let i = 0; i < 4; i += 1) {
      const a = cart.wheel + (i * Math.PI) / 2;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * -13, Math.sin(a) * -13);
      ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); ctx.stroke();
    }
    ellipse(ctx, 0, 0, 5, 5, '#f6bd60');
    ctx.restore();
  }
  ctx.restore();
  if (state.player.inCart) {
    drawPerson(ctx, x + Math.cos(angle) * 26, y + Math.sin(angle) * 26 - 6, {
      coat: '#1f7a6d', skin: '#f2c49b', hat: 'cap', dir: angle,
      phase: time * 6, moving: state.player.moving, scale: 0.92, scarf: '#e4572e',
    });
  }
}

function drawAnimal(ctx, a, kind, time) {
  const face = Math.cos(a.dir) >= 0 ? 1 : -1;
  const grazing = a.graze > 0;
  const bob = grazing ? 0 : Math.abs(Math.sin(a.phase * 2.4)) * 2.4;
  shadow(ctx, a.x + 5, a.y + 5, 26 * a.s, 9 * a.s, 0.22);
  ctx.save(); ctx.translate(a.x, a.y - bob); ctx.scale(a.s * face, a.s);
  if (kind === 'sheep') {
    ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const lx of [-14, 12]) { ctx.beginPath(); ctx.moveTo(lx, -12); ctx.lineTo(lx, 0); ctx.stroke(); }
    for (const [ox, oy, r] of [[0, -24, 24], [-18, -20, 17], [18, -21, 18], [0, -36, 19]]) {
      const g = ctx.createRadialGradient(ox - 6, oy - 8, 3, ox, oy, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ddd3c2');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
    const headY = grazing ? -12 : -30;
    ellipse(ctx, 30, headY, 10, 8, '#4a3a30');
    ellipse(ctx, 26, headY - 8, 6, 4, '#4a3a30');
    ellipse(ctx, 34, headY - 2, 2, 2, '#ffffff');
  } else { // deer
    ctx.strokeStyle = '#8a5a3b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (const lx of [-16, 14]) { ctx.beginPath(); ctx.moveTo(lx, -20); ctx.lineTo(lx + (grazing ? 0 : Math.sin(a.phase * 2.4) * 5), 0); ctx.stroke(); }
    const body = ctx.createLinearGradient(0, -52, 0, -20);
    body.addColorStop(0, '#c98a5a'); body.addColorStop(1, '#9c6538');
    ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, -36, 30, 17, 0, 0, Math.PI * 2); ctx.fill();
    ellipse(ctx, -6, -42, 4, 3, 'rgba(255,240,220,0.8)');
    ellipse(ctx, 8, -34, 3.4, 2.6, 'rgba(255,240,220,0.8)');
    const neckTop = grazing ? -34 : -64;
    ctx.strokeStyle = '#b57a4a'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.moveTo(24, -42); ctx.lineTo(38, neckTop + 8); ctx.stroke();
    ellipse(ctx, 42, neckTop, 11, 8, '#c98a5a');
    ellipse(ctx, 51, neckTop + 2, 4, 3.4, '#4a3020');
    ellipse(ctx, 40, neckTop - 3, 2.2, 2.2, '#26301f');
    if (!grazing) {
      ctx.strokeStyle = '#7a5a3b'; ctx.lineWidth = 3;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(36, neckTop - 6);
        ctx.quadraticCurveTo(30 + s * 4, neckTop - 24, 24 + s * 8, neckTop - 30); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(33, neckTop - 16); ctx.lineTo(26 + s * 6, neckTop - 22); ctx.stroke();
      }
    }
    ellipse(ctx, -30, -42, 6, 5, '#f3e2c2');
  }
  ctx.restore();
}

function drawLandmark(ctx, l, time, dusk) {
  const { x, y } = l;
  shadow(ctx, x + 22, y + 62, 96, 24, 0.24);
  if (l.kind === 'lighthouse') {
    // Rocky point + striped tower + rotating beam.
    for (const [ox, oy, r] of [[-58, 52, 44], [52, 58, 38], [0, 66, 52]]) {
      const g = ctx.createRadialGradient(x + ox - 10, y + oy - 12, 4, x + ox, y + oy, r);
      g.addColorStop(0, '#a8b0b8'); g.addColorStop(1, '#6e7a84');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x + ox, y + oy, r, r * 0.55, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (dusk > 0.12) {
      const beamA = time * 0.5;
      for (const s of [0, Math.PI]) {
        const grad = ctx.createRadialGradient(x, y - 168, 6, x + Math.cos(beamA + s) * 420, y - 168 + Math.sin(beamA + s) * 120, 420);
        grad.addColorStop(0, `rgba(255,230,150,${0.5 * dusk})`); grad.addColorStop(1, 'rgba(255,230,150,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.moveTo(x, y - 168);
        ctx.lineTo(x + Math.cos(beamA + s - 0.13) * 430, y - 168 + Math.sin(beamA + s - 0.13) * 130);
        ctx.lineTo(x + Math.cos(beamA + s + 0.13) * 430, y - 168 + Math.sin(beamA + s + 0.13) * 130);
        ctx.closePath(); ctx.fill();
      }
    }
    for (let i = 0; i < 5; i += 1) {
      const wTop = 30 - i * 2.4, wBot = 34 - i * 2.4, yy = y + 44 - i * 42;
      ctx.fillStyle = i % 2 ? '#f7f2e4' : '#c93b2e';
      ctx.beginPath();
      ctx.moveTo(x - wBot, yy); ctx.lineTo(x - wTop, yy - 42);
      ctx.lineTo(x + wTop, yy - 42); ctx.lineTo(x + wBot, yy); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70,40,30,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.fillStyle = '#3a4a56'; rr(ctx, x - 26, y - 196, 52, 34, 5); ctx.fill();
    const lampGlow = ctx.createRadialGradient(x, y - 179, 2, x, y - 179, 54);
    lampGlow.addColorStop(0, 'rgba(255,240,180,0.98)'); lampGlow.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = lampGlow; ctx.beginPath(); ctx.arc(x, y - 179, 54, 0, Math.PI * 2); ctx.fill();
    ellipse(ctx, x, y - 179, 13, 13, '#ffe9a8');
    ctx.fillStyle = '#26333e';
    ctx.beginPath(); ctx.moveTo(x - 32, y - 196); ctx.lineTo(x, y - 228); ctx.lineTo(x + 32, y - 196); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4a3628'; rr(ctx, x - 12, y + 8, 24, 38, 10); ctx.fill();
    return;
  }
  if (l.kind === 'windmill') {
    const tower = ctx.createLinearGradient(x - 52, 0, x + 52, 0);
    tower.addColorStop(0, '#e8dcc0'); tower.addColorStop(0.6, '#f7ecd4'); tower.addColorStop(1, '#cdbb96');
    ctx.fillStyle = tower;
    ctx.beginPath();
    ctx.moveTo(x - 54, y + 58); ctx.lineTo(x - 34, y - 118); ctx.lineTo(x + 34, y - 118); ctx.lineTo(x + 54, y + 58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(122,74,43,0.6)'; ctx.lineWidth = 3.4; ctx.stroke();
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath(); ctx.moveTo(x - 44, y - 116); ctx.lineTo(x, y - 168); ctx.lineTo(x + 44, y - 116); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4226'; rr(ctx, x - 14, y + 12, 28, 46, 12); ctx.fill();
    ctx.fillStyle = dusk > 0.25 ? '#ffd98a' : '#bfe3ec';
    rr(ctx, x - 11, y - 84, 22, 26, 4); ctx.fill(); ctx.strokeStyle = PALETTE.timber; ctx.lineWidth = 3; ctx.stroke();
    // Rotating sails.
    ctx.save(); ctx.translate(x, y - 128); ctx.rotate(time * 0.55);
    for (let i = 0; i < 4; i += 1) {
      ctx.save(); ctx.rotate((i * Math.PI) / 2);
      ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -118); ctx.stroke();
      const sail = ctx.createLinearGradient(0, -118, 34, -30);
      sail.addColorStop(0, '#fff6e3'); sail.addColorStop(1, '#e8d5ae');
      ctx.fillStyle = sail;
      ctx.beginPath(); ctx.moveTo(3, -116); ctx.lineTo(36, -104); ctx.lineTo(30, -34); ctx.lineTo(3, -40);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(122,74,43,0.7)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.restore();
    }
    ellipse(ctx, 0, 0, 11, 11, '#c93b2e');
    ctx.restore();
    return;
  }
  if (l.kind === 'shrine') {
    // Vermilion gate + stone lanterns under the ancient oak (tree drawn separately).
    ctx.fillStyle = '#c93b2e';
    ctx.fillRect(x - 62, y - 6, 13, 76); ctx.fillRect(x + 49, y - 6, 13, 76);
    rr(ctx, x - 84, y - 34, 168, 17, 7); ctx.fill();
    rr(ctx, x - 70, y - 8, 140, 11, 5); ctx.fill();
    ctx.fillStyle = '#9c2a20'; rr(ctx, x - 84, y - 40, 168, 9, 4); ctx.fill();
    for (const sx of [-92, 92]) {
      ctx.fillStyle = '#8d99a4';
      ctx.fillRect(x + sx - 6, y + 26, 12, 34);
      rr(ctx, x + sx - 14, y + 8, 28, 20, 4); ctx.fill();
      ctx.beginPath(); ctx.moveTo(x + sx - 19, y + 10); ctx.lineTo(x + sx, y - 6); ctx.lineTo(x + sx + 19, y + 10); ctx.closePath(); ctx.fill();
      const g = ctx.createRadialGradient(x + sx, y + 18, 2, x + sx, y + 18, 34);
      g.addColorStop(0, `rgba(255,214,120,${0.35 + dusk * 0.6})`); g.addColorStop(1, 'rgba(255,180,60,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + sx, y + 18, 34, 0, Math.PI * 2); ctx.fill();
      ellipse(ctx, x + sx, y + 18, 6, 7, '#ffe9a8');
    }
    // Prayer ribbons fluttering from a rope.
    ctx.strokeStyle = 'rgba(90,60,30,0.8)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x - 62, y + 8); ctx.quadraticCurveTo(x, y + 30, x + 62, y + 8); ctx.stroke();
    const ribbonColors = ['#ef476f', '#ffd166', '#7cc46a', '#4d96ff', '#c77dff'];
    for (let i = 0; i < 9; i += 1) {
      const t = i / 8, rx = x - 56 + t * 112, ry = y + 10 + Math.sin(t * Math.PI) * 17;
      ctx.fillStyle = ribbonColors[i % ribbonColors.length];
      const sway = Math.sin(time * 3 + i * 1.7) * 4;
      ctx.beginPath(); ctx.moveTo(rx - 4, ry); ctx.lineTo(rx + 4, ry);
      ctx.lineTo(rx + 2 + sway, ry + 20); ctx.lineTo(rx - 3 + sway, ry + 20); ctx.closePath(); ctx.fill();
    }
    return;
  }
  if (l.kind === 'market') {
    // Fountain centrepiece; stalls are drawn as their own sorted items.
    ellipse(ctx, x, y + 26, 74, 30, '#9db8c4');
    ellipse(ctx, x, y + 20, 64, 25, '#7fc4d4');
    ellipse(ctx, x, y + 18, 50, 19, '#a8dcea');
    ctx.fillStyle = '#8d99a4'; ctx.fillRect(x - 8, y - 34, 16, 52);
    ellipse(ctx, x, y - 38, 26, 10, '#9db8c4');
    ctx.strokeStyle = 'rgba(200,240,250,0.9)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (const s of [-1, 0, 1]) {
      ctx.beginPath(); ctx.moveTo(x, y - 52);
      ctx.quadraticCurveTo(x + s * 30, y - 74 + Math.sin(time * 6 + s) * 3, x + s * 46, y + 14);
      ctx.stroke();
    }
    ellipse(ctx, x, y - 56, 7, 9, '#dff6fb');
    // Bunting strung over the square.
    for (const [x1, y1, x2, y2] of [[x - 210, y - 96, x + 210, y - 96], [x - 190, y - 40, x + 190, y - 130]]) {
      ctx.strokeStyle = 'rgba(90,60,30,0.75)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(x1, y1);
      ctx.quadraticCurveTo((x1 + x2) / 2, Math.max(y1, y2) + 54, x2, y2); ctx.stroke();
      const cols = ['#e4572e', '#f2a541', '#588157', '#277da1', '#ef476f'];
      for (let i = 1; i < 12; i += 1) {
        const t = i / 12;
        const bx = x1 + (x2 - x1) * t;
        const by = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + 54) + t * t * y2;
        ctx.fillStyle = cols[i % cols.length];
        ctx.beginPath(); ctx.moveTo(bx - 9, by); ctx.lineTo(bx + 9, by); ctx.lineTo(bx, by + 19); ctx.closePath(); ctx.fill();
      }
    }
    return;
  }
  // Building landmarks share the cottage painter with a distinctive twist each.
  const big = { x, y, w: 168, h: 128, roof: '#b8452c', wall: '#f7ecd4', chimney: true, seed: x % 37, kind: 'cottage' };
  if (l.kind === 'post') big.roof = '#c93b2e';
  if (l.kind === 'cabin') { big.roof = '#386641'; big.wall = '#c9a06a'; }
  if (l.kind === 'mill') big.roof = '#3f6d8e';
  if (l.kind === 'farm') { big.roof = '#a52e22'; big.wall = '#d96a55'; }
  if (l.kind === 'harbor') big.roof = '#277da1';
  if (l.kind === 'lookout') { big.roof = '#5a6b8a'; big.w = 140; big.h = 110; }
  drawHouse(ctx, big, time, dusk);

  if (l.kind === 'post') {
    // Hanging envelope sign + clock + parcel crates by the door.
    ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x + 66, y - 66); ctx.lineTo(x + 104, y - 66); ctx.stroke();
    ctx.save(); ctx.translate(x + 104, y - 40); ctx.rotate(Math.sin(time * 1.6) * 0.06);
    ctx.fillStyle = '#fff6e3'; rr(ctx, -26, -17, 52, 34, 4); ctx.fill();
    ctx.strokeStyle = '#c93b2e'; ctx.lineWidth = 3; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-26, -17); ctx.lineTo(0, 4); ctx.lineTo(26, -17); ctx.stroke();
    ctx.restore();
    ellipse(ctx, x, y - 96, 19, 19, '#fff6e3');
    ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(x, y - 96, 19, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y - 96); ctx.lineTo(x + 8, y - 104);
    ctx.moveTo(x, y - 96); ctx.lineTo(x - 4, y - 110); ctx.stroke();
    for (const [ox, oy, s] of [[-96, 44, 34], [-62, 52, 26], [86, 50, 30]]) {
      ctx.fillStyle = '#c98f4e'; rr(ctx, x + ox, y + oy, s, s * 0.8, 3); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.4; ctx.stroke();
    }
  }
  if (l.kind === 'mill') {
    // Waterwheel turning in a side channel.
    ctx.save(); ctx.translate(x + 108, y + 6); ctx.rotate(time * 0.8);
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 5;
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * 46, Math.sin(a) * 46); ctx.stroke();
      ctx.fillStyle = '#a9714b';
      ctx.save(); ctx.translate(Math.cos(a) * 46, Math.sin(a) * 46); ctx.rotate(a);
      ctx.fillRect(-6, -13, 12, 26); ctx.restore();
    }
    ctx.restore();
    ellipse(ctx, x + 108, y + 6, 9, 9, '#4a3628');
    ellipse(ctx, x + 108, y + 56, 58, 13, 'rgba(87,182,201,0.75)');
  }
  if (l.kind === 'farm') {
    // Silo + hay bales.
    const silo = ctx.createLinearGradient(x + 92, 0, x + 138, 0);
    silo.addColorStop(0, '#c8ccd2'); silo.addColorStop(0.5, '#eef1f4'); silo.addColorStop(1, '#9aa2ac');
    ctx.fillStyle = silo; rr(ctx, x + 92, y - 96, 46, 158, 8); ctx.fill();
    ctx.fillStyle = '#b8452c';
    ctx.beginPath(); ctx.arc(x + 115, y - 96, 25, Math.PI, Math.PI * 2); ctx.fill();
    for (const [ox, oy] of [[-118, 52], [-84, 64], [150, 58]]) {
      const g = ctx.createRadialGradient(x + ox - 6, y + oy - 8, 3, x + ox, y + oy, 24);
      g.addColorStop(0, '#f6d67c'); g.addColorStop(1, '#d9a441');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + ox, y + oy, 23, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(150,100,30,0.6)'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(x + ox, y + oy, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + ox, y + oy, 6, 0, Math.PI * 2); ctx.stroke();
    }
  }
  if (l.kind === 'harbor') {
    // Dock planks reaching south, moored boats bobbing.
    ctx.fillStyle = '#8a5a2b';
    for (let i = 0; i < 7; i += 1) ctx.fillRect(x - 44 + (i % 2) * 6, y + 76 + i * 26, 96, 20);
    ctx.fillStyle = '#6b4226';
    for (const px of [-52, 52]) for (let i = 0; i < 4; i += 1) ctx.fillRect(x + px - 5, y + 84 + i * 52, 10, 30);
    for (const [ox, oy, col] of [[-118, 150, '#277da1'], [126, 178, '#c93b2e'], [104, 108, '#588157']]) {
      const bobY = Math.sin(time * 1.8 + ox) * 4;
      shadow(ctx, x + ox, y + oy + 16, 44, 12, 0.18);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x + ox - 46, y + oy + bobY); ctx.lineTo(x + ox + 46, y + oy + bobY);
      ctx.lineTo(x + ox + 30, y + oy + 22 + bobY); ctx.lineTo(x + ox - 30, y + oy + 22 + bobY);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(40,26,16,0.5)'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x + ox, y + oy + bobY); ctx.lineTo(x + ox, y + oy - 58 + bobY); ctx.stroke();
      ctx.fillStyle = '#fff6e3';
      ctx.beginPath(); ctx.moveTo(x + ox + 3, y + oy - 56 + bobY);
      ctx.lineTo(x + ox + 34, y + oy - 6 + bobY); ctx.lineTo(x + ox + 3, y + oy - 6 + bobY);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(122,74,43,0.6)'; ctx.lineWidth = 2; ctx.stroke();
    }
    // Crates and barrels.
    for (const [ox, oy] of [[-96, 58], [92, 62], [118, 44]]) {
      ctx.fillStyle = '#a9714b'; rr(ctx, x + ox - 15, y + oy - 20, 30, 34, 7); ctx.fill();
      ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 2.6; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + ox - 15, y + oy - 8); ctx.lineTo(x + ox + 15, y + oy - 8); ctx.stroke();
    }
  }
  if (l.kind === 'lookout') {
    // Telescope deck + star banner.
    ctx.fillStyle = '#7a4a2b'; rr(ctx, x - 84, y + 58, 168, 16, 5); ctx.fill();
    for (const px of [-72, -24, 24, 72]) ctx.fillRect(x + px - 5, y + 72, 10, 26);
    ctx.save(); ctx.translate(x + 44, y + 34); ctx.rotate(-0.5);
    ctx.fillStyle = '#c9a227'; rr(ctx, -8, -11, 74, 22, 9); ctx.fill();
    ctx.fillStyle = '#8a6a14'; rr(ctx, 52, -13, 16, 26, 5); ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#4a3628'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 44, y + 40); ctx.lineTo(x + 28, y + 62);
    ctx.moveTo(x + 44, y + 40); ctx.lineTo(x + 60, y + 62); ctx.stroke();
    ctx.strokeStyle = '#5a6b8a'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(x - 70, y + 58); ctx.lineTo(x - 70, y - 66); ctx.stroke();
    ctx.fillStyle = '#33415e';
    const wave = Math.sin(time * 4) * 5;
    ctx.beginPath(); ctx.moveTo(x - 70, y - 66); ctx.lineTo(x - 16, y - 54 + wave);
    ctx.lineTo(x - 70, y - 38); ctx.closePath(); ctx.fill();
    ellipse(ctx, x - 52, y - 52 + wave * 0.5, 5, 5, '#ffd166');
  }
  if (l.kind === 'cabin') {
    // Log ends + stacked firewood + antlers over the door.
    ctx.fillStyle = '#8a5a2b';
    for (let i = 0; i < 5; i += 1) {
      ellipse(ctx, x - 86, y - 44 + i * 24, 9, 9, '#a9714b');
      ellipse(ctx, x + 86, y - 44 + i * 24, 9, 9, '#a9714b');
    }
    for (let i = 0; i < 8; i += 1) {
      ellipse(ctx, x + 104 + (i % 4) * 17, y + 46 - Math.floor(i / 4) * 16, 8, 8, '#c98f4e');
      ellipse(ctx, x + 104 + (i % 4) * 17, y + 46 - Math.floor(i / 4) * 16, 3.4, 3.4, '#8a5a2b');
    }
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(x, y - 34);
      ctx.quadraticCurveTo(x + s * 26, y - 58, x + s * 40, y - 74); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + s * 20, y - 50); ctx.lineTo(x + s * 30, y - 66); ctx.stroke();
    }
  }
}

function drawStall(ctx, s, time, dusk) {
  shadow(ctx, s.x + 10, s.y + 30, 52, 15, 0.22);
  ctx.fillStyle = '#8a5a2b'; rr(ctx, s.x - 44, s.y - 2, 88, 34, 5); ctx.fill();
  ctx.strokeStyle = '#5f3c1e'; ctx.lineWidth = 3; ctx.stroke();
  const goodsColors = {
    fruit: ['#e4572e', '#f2a541', '#c93b2e', '#7cc46a'], bread: ['#e0aa5e', '#c98f4e', '#f0c078', '#b57a3a'],
    flowers: ['#ef476f', '#ffd166', '#c77dff', '#ffffff'], pots: ['#b5654a', '#8a5a7a', '#4d7a8a', '#c98f4e'],
    cloth: ['#277da1', '#b56576', '#588157', '#f2a541'],
  }[s.goods];
  for (let i = 0; i < 8; i += 1) {
    ellipse(ctx, s.x - 34 + i * 10, s.y + 4 + (i % 2) * 9, 6.4, 6.4, goodsColors[i % 4]);
  }
  ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 5;
  for (const px of [-42, 42]) { ctx.beginPath(); ctx.moveTo(s.x + px, s.y + 30); ctx.lineTo(s.x + px, s.y - 44); ctx.stroke(); }
  // Striped scalloped awning.
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i % 2 ? '#fff6e3' : s.awning;
    const ax = s.x - 54 + i * 18;
    ctx.beginPath();
    ctx.moveTo(ax, s.y - 44); ctx.lineTo(ax + 18, s.y - 44);
    ctx.lineTo(ax + 15, s.y - 72); ctx.lineTo(ax + 3, s.y - 72);
    ctx.closePath(); ctx.fill();
    ellipse(ctx, ax + 9, s.y - 43, 9, 6, ctx.fillStyle);
  }
  ctx.strokeStyle = 'rgba(70,40,20,0.4)'; ctx.lineWidth = 2.4;
  ctx.strokeRect(s.x - 54, s.y - 72, 108, 28);
  if (dusk > 0.2) {
    const g = ctx.createRadialGradient(s.x, s.y - 20, 4, s.x, s.y - 20, 70);
    g.addColorStop(0, `rgba(255,214,120,${0.4 * dusk})`); g.addColorStop(1, 'rgba(255,180,60,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, s.y - 20, 70, 0, Math.PI * 2); ctx.fill();
  }
}

function drawBridge(ctx, b, time) {
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
  shadow(ctx, 10, 26, b.len / 2, 30, 0.2);
  ctx.fillStyle = '#9c6a3f'; rr(ctx, -b.len / 2, -b.wid / 2, b.len, b.wid, 10); ctx.fill();
  for (let x = -b.len / 2 + 8; x < b.len / 2 - 6; x += 26) {
    ctx.fillStyle = (Math.floor(x / 26) % 2) ? '#a9714b' : '#8f5f36';
    ctx.fillRect(x, -b.wid / 2 + 5, 21, b.wid - 10);
  }
  ctx.strokeStyle = '#5f3c1e'; ctx.lineWidth = 4;
  rr(ctx, -b.len / 2, -b.wid / 2, b.len, b.wid, 10); ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-b.len / 2 + 6, side * (b.wid / 2 - 6));
    ctx.quadraticCurveTo(0, side * (b.wid / 2 - 16), b.len / 2 - 6, side * (b.wid / 2 - 6)); ctx.stroke();
    for (let x = -b.len / 2 + 16; x < b.len / 2; x += 44) {
      ctx.fillStyle = '#6b4226'; ctx.fillRect(x - 4, side * (b.wid / 2 - 6) - 16, 8, 22);
      ellipse(ctx, x, side * (b.wid / 2 - 6) - 19, 5.4, 5.4, '#ffd98a');
    }
  }
  ctx.restore();
}

function drawLanternPost(ctx, l, time, dusk) {
  shadow(ctx, l.x + 4, l.y + 3, 12, 5, 0.2);
  ctx.strokeStyle = '#3f4a3a'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(l.x, l.y - 52); ctx.stroke();
  const flicker = 0.85 + Math.sin(time * 7 + l.seed * 9) * 0.15;
  const glowR = 30 + dusk * 62;
  const g = ctx.createRadialGradient(l.x, l.y - 60, 2, l.x, l.y - 60, glowR);
  g.addColorStop(0, `rgba(255,222,140,${(0.4 + dusk * 0.55) * flicker})`);
  g.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(l.x, l.y - 60, glowR, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; rr(ctx, l.x - 8, l.y - 70, 16, 20, 4); ctx.fill();
  ctx.strokeStyle = '#2e3a2c'; ctx.lineWidth = 2.8; ctx.stroke();
  ctx.fillStyle = '#2e3a2c';
  ctx.beginPath(); ctx.moveTo(l.x - 12, l.y - 70); ctx.lineTo(l.x, l.y - 82); ctx.lineTo(l.x + 12, l.y - 70); ctx.closePath(); ctx.fill();
}

function drawMountain(ctx, m) {
  const w = 330 * m.s, h = 300 * m.s;
  shadow(ctx, m.x + 40 * m.s, m.y + 66 * m.s, w * 0.55, 34 * m.s, 0.2);
  const grad = ctx.createLinearGradient(m.x - w / 2, 0, m.x + w / 2, 0);
  grad.addColorStop(0, '#5d7186'); grad.addColorStop(0.48, '#8fa5b8'); grad.addColorStop(1, '#54687c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(m.x - w / 2, m.y + 70 * m.s);
  ctx.lineTo(m.x - w * 0.18, m.y - h * 0.52);
  ctx.lineTo(m.x, m.y - h);
  ctx.lineTo(m.x + w * 0.22, m.y - h * 0.44);
  ctx.lineTo(m.x + w / 2, m.y + 70 * m.s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(50,66,84,0.55)'; ctx.lineWidth = 3; ctx.stroke();
  // Shaded facet + snow cap + ridge sparkle.
  ctx.fillStyle = 'rgba(52,72,94,0.45)';
  ctx.beginPath();
  ctx.moveTo(m.x, m.y - h); ctx.lineTo(m.x + w * 0.22, m.y - h * 0.44);
  ctx.lineTo(m.x + w / 2, m.y + 70 * m.s); ctx.lineTo(m.x + w * 0.1, m.y + 70 * m.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f9fc';
  ctx.beginPath();
  ctx.moveTo(m.x - w * 0.13, m.y - h * 0.74);
  ctx.lineTo(m.x, m.y - h);
  ctx.lineTo(m.x + w * 0.14, m.y - h * 0.72);
  ctx.lineTo(m.x + w * 0.06, m.y - h * 0.8);
  ctx.lineTo(m.x, m.y - h * 0.7);
  ctx.lineTo(m.x - w * 0.06, m.y - h * 0.82);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i += 1) {
    const t = 0.3 + i * 0.17;
    ctx.beginPath();
    ctx.moveTo(m.x - w * 0.3 * (1 - t) - 20, m.y - h * t);
    ctx.lineTo(m.x - w * 0.3 * (1 - t) + 16, m.y - h * t - 14 * m.s);
    ctx.stroke();
  }
  // Pine specks on the lower slopes.
  ctx.fillStyle = 'rgba(31,77,44,0.8)';
  for (let i = 0; i < 12; i += 1) {
    const a = m.seed + i * 2.39;
    const px = m.x + Math.cos(a) * w * 0.34, py = m.y + 30 * m.s + Math.sin(a) * 30 * m.s;
    ctx.beginPath(); ctx.moveTo(px, py - 20 * m.s); ctx.lineTo(px - 8 * m.s, py); ctx.lineTo(px + 8 * m.s, py);
    ctx.closePath(); ctx.fill();
  }
}

function drawLabel(ctx, x, y, text, color) {
  ctx.font = '700 21px Georgia, serif';
  const w = ctx.measureText(text).width + 30;
  ctx.fillStyle = 'rgba(255,246,227,0.92)';
  rr(ctx, x - w / 2, y - 17, w, 34, 17); ctx.fill();
  ctx.strokeStyle = color; ctx.lineWidth = 2.6; ctx.stroke();
  ellipse(ctx, x - w / 2 + 15, y, 5.4, 5.4, color);
  ctx.fillStyle = '#33402a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 7, y + 1);
}

// ---------------------------------------------------------------- renderer ---
export function createRenderer(canvas, world, seed) {
  const ctx = canvas.getContext('2d');
  const terrain = buildTerrain(world, seed);
  const view = { w: 1280, h: 720, scale: 1 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    view.scale = canvas.height / 720;
    view.w = canvas.width / view.scale;
    view.h = 720;
  }
  resize();
  window.addEventListener('resize', resize);

  function duskAmount(dayT) {
    // 0 at noon, 1 deep dusk/night glow.
    if (dayT < 0.62) return clamp((dayT - 0.5) / 0.12, 0, 1) * 0.35;
    if (dayT < 0.86) return 0.35 + ((dayT - 0.62) / 0.24) * 0.65;
    return 1 - ((dayT - 0.86) / 0.14) * 0.8;
  }

  function draw(state) {
    const time = state.time;
    const dusk = duskAmount(state.dayT);
    const cam = state.camera;
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    // Sky-ish backdrop beyond the world edge.
    const sky = ctx.createLinearGradient(0, 0, 0, view.h);
    sky.addColorStop(0, dusk > 0.5 ? '#2c3e63' : '#a8d8ea');
    sky.addColorStop(1, dusk > 0.5 ? '#57406e' : '#e8f3d8');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, view.w, view.h);

    ctx.save();
    ctx.translate(view.w / 2, view.h / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
    const halfW = view.w / 2 / cam.zoom, halfH = view.h / 2 / cam.zoom;
    const bounds = { x1: cam.x - halfW - 220, x2: cam.x + halfW + 220, y1: cam.y - halfH - 260, y2: cam.y + halfH + 220 };
    const visible = (x, y, pad = 0) => x > bounds.x1 - pad && x < bounds.x2 + pad && y > bounds.y1 - pad && y < bounds.y2 + pad;

    ctx.drawImage(terrain, 0, 0, WORLD.w, WORLD.h);

    // Animated water sparkle over river and sea.
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    for (let i = 3; i < world.river.length - 3; i += 3) {
      const p = world.river[i];
      if (!visible(p.x, p.y)) continue;
      const off = Math.sin(time * 2.2 + i * 1.37) * 30;
      ctx.beginPath(); ctx.moveTo(p.x - 22 + off * 0.4, p.y + off * 0.3);
      ctx.lineTo(p.x + 18 + off * 0.4, p.y + off * 0.3); ctx.stroke();
    }
    // Ducks.
    for (const d of world.ducks) {
      if (!visible(d.x, d.y)) continue;
      ellipse(ctx, d.x, d.y + 4, 20, 6, 'rgba(255,255,255,0.35)');
      ellipse(ctx, d.x, d.y - 4, 15, 10, '#f7f2e4');
      ellipse(ctx, d.x + Math.cos(d.dir) * 13, d.y - 13, 7, 7, '#2e7a5a');
      ellipse(ctx, d.x + Math.cos(d.dir) * 20, d.y - 11, 5, 3, '#f2a541');
    }
    // Waypoint marker.
    if (state.waypoint) {
      const w = state.waypoint, pulse = 1 + Math.sin(time * 6) * 0.16;
      ctx.strokeStyle = 'rgba(228,87,46,0.9)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(w.x, w.y, 26 * pulse, 13 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.moveTo(w.x, w.y - 44 - Math.sin(time * 6) * 5);
      ctx.lineTo(w.x + 11, w.y - 26); ctx.lineTo(w.x - 11, w.y - 26); ctx.closePath(); ctx.fill();
    }
    // Objective beacon: a column of light + bouncing parcel at the doorstep.
    const obj = objective(state);
    if (obj && state.screen !== 'title') {
      const pulse = 1 + Math.sin(time * 4) * 0.12;
      const beam = ctx.createLinearGradient(0, obj.y - 260, 0, obj.y);
      beam.addColorStop(0, 'rgba(255,214,120,0)');
      beam.addColorStop(1, 'rgba(255,214,120,0.5)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(obj.x - 15, obj.y); ctx.lineTo(obj.x - 34, obj.y - 260);
      ctx.lineTo(obj.x + 34, obj.y - 260); ctx.lineTo(obj.x + 15, obj.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(246,189,96,0.95)'; ctx.lineWidth = 4.4;
      ctx.beginPath(); ctx.ellipse(obj.x, obj.y, 44 * pulse, 20 * pulse, 0, 0, Math.PI * 2); ctx.stroke();
      const bobY = Math.sin(time * 3.4) * 7;
      ctx.fillStyle = '#e8b96a'; rr(ctx, obj.x - 17, obj.y - 84 + bobY, 34, 28, 4); ctx.fill();
      ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(obj.x, obj.y - 84 + bobY); ctx.lineTo(obj.x, obj.y - 56 + bobY); ctx.stroke();
      ellipse(ctx, obj.x, obj.y - 86 + bobY, 7, 5, '#e4572e');
    }

    // Y-sorted world items.
    const items = [];
    for (const b of world.bridges) if (visible(b.x, b.y, 260)) items.push({ y: b.y + 30, draw: () => drawBridge(ctx, b, time) });
    for (const m of world.mountains) if (visible(m.x, m.y, 420)) items.push({ y: m.y + 70 * m.s, draw: () => drawMountain(ctx, m) });
    for (const h of world.houses) if (visible(h.x, h.y, 200)) items.push({ y: h.y + h.h / 2, draw: () => drawHouse(ctx, h, time, dusk) });
    for (const s of world.stalls) if (visible(s.x, s.y, 140)) items.push({ y: s.y + 32, draw: () => drawStall(ctx, s, time, dusk) });
    for (const l of world.landmarks) if (visible(l.x, l.y, 340)) items.push({ y: l.y + 64, draw: () => drawLandmark(ctx, l, time, dusk) });
    for (const t of world.trees) if (visible(t.x, t.y, 190)) items.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
    for (const r of world.rocks) {
      if (!visible(r.x, r.y, 80)) continue;
      items.push({
        y: r.y, draw: () => {
          shadow(ctx, r.x + 6 * r.s, r.y + 4 * r.s, 22 * r.s, 8 * r.s, 0.2);
          const g = ctx.createRadialGradient(r.x - 8 * r.s, r.y - 12 * r.s, 3, r.x, r.y, 26 * r.s);
          g.addColorStop(0, '#c4ccd2'); g.addColorStop(1, '#7e8a94');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(r.x - 24 * r.s, r.y + 4 * r.s);
          ctx.lineTo(r.x - 12 * r.s, r.y - 20 * r.s);
          ctx.lineTo(r.x + 8 * r.s, r.y - 26 * r.s);
          ctx.lineTo(r.x + 24 * r.s, r.y - 6 * r.s);
          ctx.lineTo(r.x + 16 * r.s, r.y + 6 * r.s);
          ctx.closePath(); ctx.fill();
          ellipse(ctx, r.x - 6 * r.s, r.y - 16 * r.s, 8 * r.s, 4 * r.s, 'rgba(255,255,255,0.5)');
        },
      });
    }
    for (const sf of world.sunflowers) {
      if (!visible(sf.x, sf.y, 60)) continue;
      items.push({
        y: sf.y, draw: () => {
          const sway = Math.sin(time * 1.8 + sf.seed * 7) * 3;
          ctx.strokeStyle = '#3f7a34'; ctx.lineWidth = 3.6; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(sf.x, sf.y);
          ctx.quadraticCurveTo(sf.x + sway * 0.4, sf.y - 22 * sf.s, sf.x + sway, sf.y - 40 * sf.s); ctx.stroke();
          ellipse(ctx, sf.x + 8 * sf.s, sf.y - 18 * sf.s, 9 * sf.s, 4.4 * sf.s, '#4e9a51');
          const hx = sf.x + sway, hy = sf.y - 44 * sf.s;
          for (let i = 0; i < 10; i += 1) {
            const a = (i / 10) * Math.PI * 2;
            ellipse(ctx, hx + Math.cos(a) * 11 * sf.s, hy + Math.sin(a) * 11 * sf.s, 6.4 * sf.s, 3.6 * sf.s, '#f6bd60');
          }
          ellipse(ctx, hx, hy, 9 * sf.s, 9 * sf.s, '#7a4a1e');
          ellipse(ctx, hx - 2, hy - 2, 4 * sf.s, 4 * sf.s, '#96602a');
        },
      });
    }
    for (const l of world.lanterns) if (visible(l.x, l.y, 120)) items.push({ y: l.y, draw: () => drawLanternPost(ctx, l, time, dusk) });
    for (const v of world.villagers) {
      if (!visible(v.x, v.y, 90)) continue;
      items.push({
        y: v.y, draw: () => drawPerson(ctx, v.x, v.y, {
          coat: v.coat, skin: v.skin, hat: v.hat, dir: v.dir,
          phase: v.phase, moving: v.moving, scale: 0.94,
        }),
      });
    }
    for (const s of world.sheep) if (visible(s.x, s.y, 90)) items.push({ y: s.y, draw: () => drawAnimal(ctx, s, 'sheep', time) });
    for (const d of world.deer) if (visible(d.x, d.y, 90)) items.push({ y: d.y, draw: () => drawAnimal(ctx, d, 'deer', time) });
    items.push({ y: state.cart.y + 26, draw: () => drawCart(ctx, state.cart, state, time) });
    if (!state.player.inCart) {
      items.push({
        y: state.player.y, draw: () => drawPerson(ctx, state.player.x, state.player.y, {
          coat: '#1f7a6d', skin: '#f2c49b', hat: 'cap', dir: state.player.dir,
          phase: state.player.walkPhase, moving: state.player.moving,
          scale: 1.06, scarf: '#e4572e', parcel: state.carrying,
        }),
      });
    }
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    // Landmark name labels float above the sorted scene.
    for (const l of world.landmarks) {
      if (!visible(l.x, l.y, 60)) continue;
      const labelY = l.kind === 'lighthouse' ? l.y - 258 : l.kind === 'windmill' ? l.y - 268 : l.y - 168;
      drawLabel(ctx, l.x, labelY, l.name, l.color);
    }

    // Particles.
    for (const pt of state.particles) {
      if (!visible(pt.x, pt.y, 60)) continue;
      const fade = 1 - pt.life / pt.maxLife;
      if (pt.kind === 'confetti') {
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot);
        ctx.fillStyle = `hsla(${pt.hue}, 85%, 62%, ${fade})`;
        ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
        ctx.restore();
      } else if (pt.kind === 'petal') {
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot + time);
        ctx.fillStyle = `hsla(${pt.hue}, 80%, 82%, ${fade * 0.9})`;
        ctx.beginPath(); ctx.ellipse(0, 0, pt.size, pt.size * 0.55, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (pt.kind === 'firefly') {
        const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 15);
        g.addColorStop(0, `rgba(255,240,160,${fade * (0.6 + 0.4 * Math.sin(time * 6 + pt.hue))})`);
        g.addColorStop(1, 'rgba(255,220,100,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(pt.x, pt.y, 15, 0, Math.PI * 2); ctx.fill();
      } else if (pt.kind === 'smoke') {
        ellipse(ctx, pt.x, pt.y, pt.size, pt.size * 0.78, `rgba(240,242,244,${fade * 0.4})`);
      } else if (pt.kind === 'dust') {
        ellipse(ctx, pt.x, pt.y, pt.size, pt.size * 0.6, `rgba(217,183,124,${fade * 0.45})`);
      } else { // sparkle
        ctx.fillStyle = `rgba(255,214,120,${fade})`;
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(pt.rot + time * 3);
        ctx.fillRect(-pt.size, -1.6, pt.size * 2, 3.2);
        ctx.fillRect(-1.6, -pt.size, 3.2, pt.size * 2);
        ctx.restore();
      }
    }
    // Floating reward labels.
    ctx.font = '800 27px Georgia, serif'; ctx.textAlign = 'center';
    for (const f of state.floaters) {
      ctx.globalAlpha = clamp(1 - f.life / 2.2, 0, 1);
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(60,40,10,0.85)';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }

    // Birds overhead with soft shadows.
    for (const b of world.birds) {
      if (!visible(b.x, b.y, 80)) continue;
      const flap = Math.sin(b.phase) * 7;
      shadow(ctx, b.x + 26, b.y + 44, 17 * b.alt, 6 * b.alt, 0.13);
      ctx.strokeStyle = 'rgba(38,48,56,0.9)'; ctx.lineWidth = 3.6 * b.alt; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(b.x - 17 * b.alt, b.y - flap);
      ctx.quadraticCurveTo(b.x - 6 * b.alt, b.y + 3, b.x, b.y);
      ctx.quadraticCurveTo(b.x + 6 * b.alt, b.y + 3, b.x + 17 * b.alt, b.y - flap);
      ctx.stroke();
    }

    // Drifting cloud shadows, then the clouds themselves.
    for (let i = 0; i < 7; i += 1) {
      const cx = ((i * 977 + time * 17) % (WORLD.w + 900)) - 450;
      const cy = 300 + ((i * 613) % 2600);
      if (!visible(cx, cy, 420)) continue;
      ellipse(ctx, cx + 90, cy + 130, 260, 74, 'rgba(30,60,40,0.10)');
      for (const [ox, oy, r] of [[0, 0, 120], [-110, 16, 82], [112, 14, 88], [-40, -34, 76], [52, -28, 70]]) {
        ellipse(ctx, cx + ox, cy + oy, r, r * 0.42, 'rgba(255,255,255,0.34)');
      }
    }
    ctx.restore();

    // Golden-hour / dusk colour grade + vignette in screen space.
    if (dusk > 0.03) {
      const grade = ctx.createLinearGradient(0, 0, view.w, view.h);
      grade.addColorStop(0, `rgba(255,150,70,${dusk * 0.16})`);
      grade.addColorStop(0.55, `rgba(120,70,140,${dusk * 0.13})`);
      grade.addColorStop(1, `rgba(30,40,90,${dusk * 0.24})`);
      ctx.fillStyle = grade; ctx.fillRect(0, 0, view.w, view.h);
    }
    const vig = ctx.createRadialGradient(view.w / 2, view.h / 2, view.h * 0.42, view.w / 2, view.h / 2, view.h * 0.95);
    vig.addColorStop(0, 'rgba(20,30,20,0)'); vig.addColorStop(1, 'rgba(20,30,20,0.26)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, view.w, view.h);
  }

  return {
    view,
    draw,
    /** Canvas-pixel click -> world coordinates (for click-to-walk). */
    toWorld(state, px, py) {
      const lx = px / view.scale, ly = py / view.scale;
      return {
        x: state.camera.x + (lx - view.w / 2) / state.camera.zoom,
        y: state.camera.y + (ly - view.h / 2) / state.camera.zoom,
        lx, ly,
      };
    },
    distTo: dist,
  };
}
