// Screen-space UI for Lantern Vale: quest panel, minimap, stamina, dialogue and
// toast, the title screen over the valley vista, the full parchment map with the
// delivery route, pause/help overlays and the win celebration panel.
// Drawn in a 1280x720 logical space (wider windows simply get more room).

import { TITLE, SUBTITLE, TOTAL_DELIVERIES, WORLD } from './config.js';
import { clamp, dist, formatTime } from './random.js';
import { objective, interactHint } from './entities.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(ctx, x, y, w, h, r = 18, alpha = 0.92) {
  ctx.save();
  ctx.shadowColor = 'rgba(20,34,20,0.4)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  ctx.fillStyle = `rgba(255,246,227,${alpha})`;
  rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.6; rr(ctx, x, y, w, h, r); ctx.stroke();
  ctx.strokeStyle = 'rgba(160,120,60,0.35)'; ctx.lineWidth = 1.4;
  rr(ctx, x + 5, y + 5, w - 10, h - 10, r - 4); ctx.stroke();
}
function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 3) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines += 1; line = word;
      if (lines >= maxLines) return lines;
    } else line = test;
  }
  if (line && lines < maxLines) { ctx.fillText(line, x, y + lines * lineHeight); lines += 1; }
  return lines;
}
function parcelIcon(ctx, x, y, s = 1) {
  ctx.fillStyle = '#e8b96a'; rr(ctx, x - 15 * s, y - 12 * s, 30 * s, 24 * s, 4 * s); ctx.fill();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.4 * s; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - 12 * s); ctx.lineTo(x, y + 12 * s);
  ctx.moveTo(x - 15 * s, y); ctx.lineTo(x + 15 * s, y); ctx.stroke();
  ctx.fillStyle = '#e4572e';
  ctx.beginPath(); ctx.ellipse(x, y - 13 * s, 6 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
}
function coinIcon(ctx, x, y, r = 10) {
  const g = ctx.createRadialGradient(x - 3, y - 3, 2, x, y, r);
  g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#d9a441');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#a8741a'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#a8741a'; ctx.font = `800 ${r * 1.15}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('◍', x, y + 1);
}

// ------------------------------------------------------------- minimap -------
function drawWorldMini(ctx, state, x, y, w, h, detailed) {
  const sx = w / WORLD.w, sy = h / WORLD.h;
  const px = (wx) => x + wx * sx, py = (wy) => y + wy * sy;
  ctx.save();
  rr(ctx, x, y, w, h, detailed ? 14 : 16); ctx.clip();
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#7db85e'); g.addColorStop(0.75, '#8fc46a'); g.addColorStop(1, '#a8d97c');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  // Forest shading blobs.
  ctx.fillStyle = 'rgba(46,107,62,0.4)';
  for (let i = 0; i < state.world.trees.length; i += 14) {
    const t = state.world.trees[i];
    ctx.beginPath(); ctx.arc(px(t.x), py(t.y), detailed ? 7 : 3.4, 0, Math.PI * 2); ctx.fill();
  }
  // Sea + beach.
  ctx.beginPath(); ctx.moveTo(x, y + h);
  for (let wx = 0; wx <= WORLD.w; wx += 140) ctx.lineTo(px(wx), py(state.world.coastY(wx) + 30));
  ctx.lineTo(x + w, y + h); ctx.closePath();
  ctx.fillStyle = '#2e8bab'; ctx.fill();
  // Roads, then river over them (bridges redrawn after).
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const road of state.world.roads) {
    ctx.strokeStyle = 'rgba(217,183,124,0.95)';
    ctx.lineWidth = detailed ? 5 : 2.6;
    ctx.beginPath();
    road.forEach((p, i) => (i ? ctx.lineTo(px(p.x), py(p.y)) : ctx.moveTo(px(p.x), py(p.y))));
    ctx.stroke();
  }
  ctx.strokeStyle = '#3d9db8'; ctx.lineWidth = detailed ? 15 : 7;
  ctx.beginPath();
  state.world.river.forEach((p, i) => (i ? ctx.lineTo(px(p.x), py(p.y)) : ctx.moveTo(px(p.x), py(p.y))));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,226,235,0.8)'; ctx.lineWidth = detailed ? 6 : 3;
  ctx.stroke();
  for (const b of state.world.bridges) {
    ctx.save(); ctx.translate(px(b.x), py(b.y)); ctx.rotate(b.angle);
    ctx.fillStyle = '#a9714b';
    ctx.fillRect(-b.len * sx / 2, -(detailed ? 5 : 3), b.len * sx, detailed ? 10 : 6);
    ctx.restore();
  }
  // Mountains.
  for (const m of state.world.mountains) {
    const mw = (detailed ? 34 : 15) * m.s, mh = (detailed ? 30 : 13) * m.s;
    ctx.fillStyle = '#7e93a8';
    ctx.beginPath();
    ctx.moveTo(px(m.x) - mw / 2, py(m.y) + mh / 2);
    ctx.lineTo(px(m.x), py(m.y) - mh / 2);
    ctx.lineTo(px(m.x) + mw / 2, py(m.y) + mh / 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(px(m.x) - mw * 0.14, py(m.y) - mh * 0.22);
    ctx.lineTo(px(m.x), py(m.y) - mh / 2);
    ctx.lineTo(px(m.x) + mw * 0.14, py(m.y) - mh * 0.22);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  return { px, py };
}

function drawMarkers(ctx, state, proj, detailed) {
  const { px, py } = proj;
  const obj = objective(state);
  // Route line from courier to objective.
  if (obj) {
    ctx.save();
    ctx.strokeStyle = '#e4572e'; ctx.lineWidth = detailed ? 4.4 : 2.6;
    ctx.setLineDash([detailed ? 13 : 7, detailed ? 10 : 6]);
    ctx.lineDashOffset = -state.time * 34;
    ctx.beginPath();
    ctx.moveTo(px(state.player.x), py(state.player.y));
    const midX = (state.player.x + obj.x) / 2, midY = Math.min(state.player.y, obj.y) - 260;
    ctx.quadraticCurveTo(px(midX), py(midY), px(obj.x), py(obj.y));
    ctx.stroke();
    ctx.restore();
    const pulse = 1 + Math.sin(state.time * 5) * 0.22;
    ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px(obj.x), py(obj.y), (detailed ? 17 : 10) * pulse, 0, Math.PI * 2); ctx.stroke();
  }
  for (const l of state.world.landmarks) {
    const r = detailed ? 14 : 7.5;
    ctx.fillStyle = '#fff6e3';
    ctx.beginPath(); ctx.arc(px(l.x), py(l.y), r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = l.color; ctx.lineWidth = detailed ? 3.4 : 2.2; ctx.stroke();
    ctx.fillStyle = l.color;
    ctx.font = `${detailed ? 17 : 10}px Georgia, serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(l.icon, px(l.x), py(l.y) + 1);
    if (detailed) {
      ctx.font = '700 19px Georgia, serif';
      const tw = ctx.measureText(l.name).width;
      ctx.fillStyle = 'rgba(255,246,227,0.9)';
      rr(ctx, px(l.x) - tw / 2 - 9, py(l.y) + 17, tw + 18, 27, 13); ctx.fill();
      ctx.fillStyle = '#33402a';
      ctx.fillText(l.name, px(l.x), py(l.y) + 31);
    }
  }
  // Cart marker.
  if (!state.player.inCart) {
    ctx.fillStyle = '#c93b2e';
    rr(ctx, px(state.cart.x) - 6, py(state.cart.y) - 4, 12, 8, 2); ctx.fill();
  }
  // Player arrow.
  ctx.save();
  ctx.translate(px(state.player.x), py(state.player.y));
  ctx.rotate(state.player.dir);
  ctx.fillStyle = '#1f7a6d';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  const s = detailed ? 15 : 10;
  ctx.beginPath();
  ctx.moveTo(s, 0); ctx.lineTo(-s * 0.75, -s * 0.62); ctx.lineTo(-s * 0.35, 0); ctx.lineTo(-s * 0.75, s * 0.62);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ HUD ------
export function hudButtons(view) {
  return [
    { id: 'map', x: view.w - 252, y: 196, w: 104, h: 38, label: 'Map  M' },
    { id: 'sound', x: view.w - 136, y: 196, w: 104, h: 38, label: 'Sound  N' },
  ];
}

export function drawHUD(ctx, state, view, soundOn) {
  const obj = objective(state);
  ctx.textBaseline = 'alphabetic';

  // Quest panel (top-left).
  panel(ctx, 18, 18, 392, 138);
  parcelIcon(ctx, 52, 52, 1.15);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8a5a2b'; ctx.font = '800 15px Georgia, serif';
  ctx.fillText(state.carrying ? 'DELIVERING' : 'NEXT PARCEL', 84, 44);
  ctx.fillStyle = '#33402a'; ctx.font = '700 20px Georgia, serif';
  if (obj) wrapText(ctx, obj.label, 84, 70, 312, 24, 2);
  // Delivery pips.
  for (let i = 0; i < TOTAL_DELIVERIES; i += 1) {
    const cx = 44 + i * 34, cy = 128;
    ctx.fillStyle = i < state.deliveries ? '#e4572e' : 'rgba(160,120,60,0.3)';
    ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();
    if (i < state.deliveries) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(cx - 4.5, cy); ctx.lineTo(cx - 1, cy + 4); ctx.lineTo(cx + 5, cy - 4.5); ctx.stroke();
    }
  }
  ctx.fillStyle = '#6b5a3a'; ctx.font = '700 16px Georgia, serif';
  ctx.fillText(`${state.deliveries}/${TOTAL_DELIVERIES} delivered`, 44 + TOTAL_DELIVERIES * 34 + 2, 134);

  // Coins + timer (top-centre pill).
  panel(ctx, view.w / 2 - 138, 18, 276, 52, 26);
  coinIcon(ctx, view.w / 2 - 102, 44, 12);
  ctx.fillStyle = '#33402a'; ctx.font = '800 23px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(String(state.coins), view.w / 2 - 82, 52);
  ctx.fillStyle = '#8a5a2b'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('coins', view.w / 2 - 82 + ctx.measureText(String(state.coins)).width + 8, 52);
  ctx.fillStyle = '#33402a'; ctx.font = '800 23px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText(formatTime(state.elapsed), view.w / 2 + 112, 52);
  ctx.fillStyle = '#8a5a2b'; ctx.font = '700 15px Georgia, serif';
  ctx.fillText('⏱', view.w / 2 + 52, 52);

  // Minimap (top-right) + buttons.
  panel(ctx, view.w - 264, 18, 246, 168, 18);
  const proj = drawWorldMini(ctx, state, view.w - 252, 30, 222, 144, false);
  drawMarkers(ctx, state, proj, false);
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.4;
  rr(ctx, view.w - 252, 30, 222, 144, 16); ctx.stroke();
  ctx.fillStyle = '#33402a'; ctx.font = '800 16px Georgia, serif'; ctx.textAlign = 'right';
  ctx.fillText('N ↑', view.w - 40, 52);
  for (const b of hudButtons(view)) {
    panel(ctx, b.x, b.y, b.w, b.h, 19, 0.94);
    ctx.fillStyle = '#33402a'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText(b.id === 'sound' && !soundOn ? 'Muted  N' : b.label, b.x + b.w / 2, b.y + 25);
  }

  // Distance + direction to objective, under the quest panel.
  if (obj) {
    const d = Math.round(dist(state.player.x, state.player.y, obj.x, obj.y) / 10);
    const ang = Math.atan2(obj.y - state.player.y, obj.x - state.player.x);
    panel(ctx, 18, 166, 208, 46, 23, 0.9);
    ctx.save(); ctx.translate(46, 189); ctx.rotate(ang);
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#33402a'; ctx.font = '800 20px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(`${d} m`, 72, 196);
    ctx.fillStyle = '#8a5a2b'; ctx.font = '700 15px Georgia, serif';
    ctx.fillText(state.player.inCart ? 'by cart' : 'on foot', 72 + ctx.measureText(`${d} m`).width + 10, 196);
    // Edge-of-screen guide arrow when the target is off-view.
    const dx = obj.x - state.camera.x, dy = obj.y - state.camera.y;
    const viewHalfW = view.w / 2 / state.camera.zoom, viewHalfH = view.h / 2 / state.camera.zoom;
    if (Math.abs(dx) > viewHalfW * 0.92 || Math.abs(dy) > viewHalfH * 0.92) {
      const a = Math.atan2(dy, dx);
      const ex = clamp(view.w / 2 + Math.cos(a) * (view.w / 2 - 74), 64, view.w - 64);
      const ey = clamp(view.h / 2 + Math.sin(a) * (view.h / 2 - 74), 120, view.h - 90);
      ctx.save(); ctx.translate(ex, ey);
      ctx.fillStyle = 'rgba(255,246,227,0.94)';
      ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e4572e'; ctx.lineWidth = 3; ctx.stroke();
      ctx.rotate(a);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.moveTo(17, 0); ctx.lineTo(-10, -10); ctx.lineTo(-4, 0); ctx.lineTo(-10, 10);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  // Stamina + controls (bottom-left).
  panel(ctx, 18, view.h - 96, 300, 78, 16, 0.88);
  ctx.fillStyle = '#6b5a3a'; ctx.font = '800 14px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText(state.player.inCart ? 'CART SPEED' : 'STAMINA  (Shift to sprint)', 36, view.h - 70);
  ctx.fillStyle = 'rgba(160,120,60,0.3)';
  rr(ctx, 36, view.h - 62, 264, 13, 6.5); ctx.fill();
  const fill = state.player.inCart ? (state.player.moving ? 1 : 0.18) : state.player.stamina;
  const grad = ctx.createLinearGradient(36, 0, 300, 0);
  grad.addColorStop(0, '#7cc46a'); grad.addColorStop(1, '#f6bd60');
  ctx.fillStyle = grad;
  if (fill > 0.01) { rr(ctx, 36, view.h - 62, 264 * clamp(fill, 0, 1), 13, 6.5); ctx.fill(); }
  ctx.fillStyle = '#6b5a3a'; ctx.font = '600 15px Georgia, serif';
  ctx.fillText('WASD move · E interact · M map · H help', 36, view.h - 30);

  // Interact prompt (bottom-centre pill, gently bobbing).
  const hint = interactHint(state);
  if (hint) {
    ctx.font = '800 20px Georgia, serif';
    const w = ctx.measureText(hint).width + 52;
    const bob = Math.sin(state.time * 4) * 3;
    panel(ctx, view.w / 2 - w / 2, view.h - 92 + bob, w, 48, 24, 0.96);
    ctx.fillStyle = '#33402a'; ctx.textAlign = 'center';
    ctx.fillText(hint, view.w / 2, view.h - 61 + bob);
  }

  // Toast (top-centre, below the coin pill).
  if (state.toast) {
    ctx.font = '700 19px Georgia, serif';
    const w = Math.min(640, Math.max(ctx.measureText(state.toast.title).width,
      ctx.measureText(state.toast.body).width) + 64);
    panel(ctx, view.w / 2 - w / 2, 84, w, 76, 18, 0.95);
    parcelIcon(ctx, view.w / 2 - w / 2 + 34, 122, 0.95);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b8452c'; ctx.font = '800 20px Georgia, serif';
    ctx.fillText(state.toast.title, view.w / 2 - w / 2 + 62, 116);
    ctx.fillStyle = '#4a4232'; ctx.font = '600 17px Georgia, serif';
    wrapText(ctx, state.toast.body, view.w / 2 - w / 2 + 62, 140, w - 84, 21, 1);
  }

  // Dialogue (bottom panel with speaker name).
  if (state.dialogue) {
    const w = 680, x = view.w / 2 - w / 2, y = view.h - 196;
    panel(ctx, x, y, w, 92, 20, 0.97);
    ctx.fillStyle = '#1f7a6d';
    rr(ctx, x + 22, y - 16, ctx.measureText(state.dialogue.speaker).width + 120, 34, 17); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.font = '800 18px Georgia, serif'; ctx.textAlign = 'left';
    ctx.fillText(state.dialogue.speaker, x + 40, y + 7);
    ctx.fillStyle = '#33402a'; ctx.font = 'italic 600 21px Georgia, serif';
    wrapText(ctx, `“${state.dialogue.body}”`, x + 34, y + 48, w - 68, 27, 2);
  }
}

// ---------------------------------------------------------------- title ------
export function titleStartRect(view) {
  return { x: 92, y: view.h - 196, w: 330, h: 64 };
}
export function drawTitle(ctx, state, view, best) {
  // Soft dark wash on the left so the title reads over the vista.
  const wash = ctx.createLinearGradient(0, 0, view.w * 0.72, 0);
  wash.addColorStop(0, 'rgba(18,38,28,0.78)');
  wash.addColorStop(0.62, 'rgba(18,38,28,0.52)');
  wash.addColorStop(1, 'rgba(18,38,28,0)');
  ctx.fillStyle = wash; ctx.fillRect(0, 0, view.w, view.h);

  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  // Lantern crest.
  const lx = 118, ly = 92;
  const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, 74);
  glow.addColorStop(0, 'rgba(255,222,140,0.9)'); glow.addColorStop(1, 'rgba(255,180,60,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(lx, ly, 74, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; rr(ctx, lx - 17, ly - 24, 34, 46, 9); ctx.fill();
  ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.fillStyle = '#c93b2e';
  ctx.beginPath(); ctx.moveTo(lx - 24, ly - 24); ctx.lineTo(lx, ly - 44); ctx.lineTo(lx + 24, ly - 24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#7a4a1e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(lx, ly - 44); ctx.lineTo(lx, ly - 58); ctx.stroke();
  parcelIcon(ctx, lx + 52, ly + 8, 0.9);

  ctx.fillStyle = '#ffd98a'; ctx.font = '800 21px Georgia, serif';
  ctx.fillText('A N   O P E N - W O R L D   D E L I V E R Y   T A L E', 92, 168);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  ctx.fillStyle = '#fff6e3'; ctx.font = '900 96px Georgia, serif';
  ctx.fillText(TITLE, 86, 262);
  ctx.restore();
  ctx.fillStyle = '#f6bd60'; ctx.font = 'italic 700 36px Georgia, serif';
  ctx.fillText(SUBTITLE, 92, 312);
  ctx.strokeStyle = 'rgba(246,189,96,0.85)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(94, 334); ctx.lineTo(470, 334); ctx.stroke();
  ellipseDot(ctx, 486, 334, 5, '#f6bd60');

  ctx.fillStyle = 'rgba(255,246,227,0.96)'; ctx.font = '600 21px Georgia, serif';
  wrapText(ctx,
    'Eight parcels, one red cart, and a whole valley to cross — river bridges, pine woods, ' +
    'a sunflower farm, the lighthouse coast and the Star Lantern waiting at Snowcap.',
    92, 372, 520, 30, 3);

  const features = [
    '✦  4200 × 3200 open valley · 10 named landmarks',
    '✦  Ride the cart, sprint the lanes, follow the route',
    '✦  Villagers, sheep, deer, ducks & a day-night sky',
  ];
  ctx.font = '700 19px Georgia, serif'; ctx.fillStyle = '#ffe9a8';
  features.forEach((f, i) => ctx.fillText(f, 92, 478 + i * 30));

  const btn = titleStartRect(view);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  const bg = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  bg.addColorStop(0, '#f2a541'); bg.addColorStop(1, '#e4572e');
  ctx.fillStyle = bg; rr(ctx, btn.x, btn.y, btn.w, btn.h, 32); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#fff6e3'; ctx.lineWidth = 3; rr(ctx, btn.x, btn.y, btn.w, btn.h, 32); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 27px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('▶  Start delivering', btn.x + btn.w / 2, btn.y + 42);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,246,227,0.9)'; ctx.font = '600 17px Georgia, serif';
  ctx.fillText('Enter or click · WASD move · Shift sprint · E interact · M map',
    92, view.h - 104);
  if (best > 0) {
    coinIcon(ctx, 104, view.h - 66, 10);
    ctx.fillStyle = '#ffd98a'; ctx.font = '700 18px Georgia, serif';
    ctx.fillText(`Best haul so far: ${best} coins`, 124, view.h - 59);
  }
  // Route preview chip, bottom-right.
  panel(ctx, view.w - 330, view.h - 96, 312, 78, 16, 0.9);
  ctx.fillStyle = '#8a5a2b'; ctx.font = '800 14px Georgia, serif';
  ctx.fillText('TODAY’S ROUTE', view.w - 306, view.h - 68);
  ctx.fillStyle = '#33402a'; ctx.font = '700 17px Georgia, serif';
  ctx.fillText('Post Office → Market → Windmill →', view.w - 306, view.h - 44);
  ctx.fillText('Old Oak → Pinewatch → … → Snowcap ★', view.w - 306, view.h - 22);
}
function ellipseDot(ctx, x, y, r, color) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

// ------------------------------------------------------------------ map ------
export function drawMap(ctx, state, view) {
  ctx.fillStyle = 'rgba(18,34,26,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const mx = 56, my = 44, mw = view.w - 112, mh = view.h - 88;
  panel(ctx, mx, my, mw, mh, 24, 0.98);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#33402a'; ctx.font = '900 34px Georgia, serif';
  ctx.fillText('Map of Lantern Vale', mx + 34, my + 52);
  const obj = objective(state);
  ctx.fillStyle = '#8a5a2b'; ctx.font = '700 18px Georgia, serif';
  ctx.fillText(obj ? `Route: ${state.carrying ? 'deliver to' : 'collect at'} ${obj.target.name} — follow the red dashed line`
    : 'All parcels delivered!', mx + 34, my + 80);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6b5a3a'; ctx.font = '700 17px Georgia, serif';
  ctx.fillText('M / Esc to close · click map to set a waypoint', mx + mw - 34, my + 52);

  const ix = mx + 30, iy = my + 98, iw = mw - 60, ih = mh - 150;
  const proj = drawWorldMini(ctx, state, ix, iy, iw, ih, true);
  drawMarkers(ctx, state, proj, true);
  ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 3;
  rr(ctx, ix, iy, iw, ih, 14); ctx.stroke();

  // Legend row.
  const ly = my + mh - 30;
  ctx.textAlign = 'left'; ctx.font = '700 16px Georgia, serif'; ctx.fillStyle = '#4a4232';
  const legend = [
    ['#1f7a6d', 'You'], ['#e4572e', 'Route & target'], ['#c93b2e', 'Your cart'],
    ['#3d9db8', 'River'], ['#d9b77c', 'Lanes & bridges'], ['#7e93a8', 'Mountains'],
  ];
  let lx = mx + 34;
  for (const [color, label] of legend) {
    ellipseDot(ctx, lx + 7, ly - 5, 7, color);
    ctx.fillText(label, lx + 20, ly);
    lx += ctx.measureText(label).width + 52;
  }
  return { x: ix, y: iy, w: iw, h: ih };
}

// ------------------------------------------------------------- overlays ------
export function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(18,34,26,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
  const w = 460, h = 300, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 24, 0.97);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#33402a'; ctx.font = '900 44px Georgia, serif';
  ctx.fillText('Paused', view.w / 2, y + 78);
  ctx.font = '600 20px Georgia, serif'; ctx.fillStyle = '#4a4232';
  const lines = ['The valley holds its breath…', '', 'P / Esc — resume', 'M — map', 'H — help', 'N — sound on/off'];
  lines.forEach((line, i) => ctx.fillText(line, view.w / 2, y + 126 + i * 30));
}

export function drawHelp(ctx, view) {
  ctx.fillStyle = 'rgba(18,34,26,0.55)'; ctx.fillRect(0, 0, view.w, view.h);
  const w = 640, h = 520, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 24, 0.98);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#33402a'; ctx.font = '900 38px Georgia, serif';
  ctx.fillText('How to courier', x + 44, y + 66);
  const rows = [
    ['WASD / Arrows', 'Walk the lanes (or click to set a waypoint)'],
    ['Shift', 'Sprint — watch your stamina'],
    ['E', 'Collect / deliver parcels, ride or leave the cart, chat'],
    ['M', 'Full map with your delivery route'],
    ['P / Esc', 'Pause'], ['N', 'Sound on/off'], ['H', 'This help'],
  ];
  ctx.font = '700 20px Georgia, serif';
  rows.forEach(([key, desc], i) => {
    const ry = y + 118 + i * 40;
    ctx.fillStyle = '#1f7a6d'; rr(ctx, x + 44, ry - 24, 168, 34, 10); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(key, x + 128, ry);
    ctx.fillStyle = '#4a4232'; ctx.textAlign = 'left'; ctx.font = '600 19px Georgia, serif';
    ctx.fillText(desc, x + 232, ry);
    ctx.font = '700 20px Georgia, serif';
  });
  ctx.fillStyle = '#8a5a2b'; ctx.font = 'italic 600 19px Georgia, serif';
  wrapText(ctx, 'Deliver all eight parcels before dusk deepens. The cart is fast on lanes; ' +
    'bridges cross the river at Pinewatch and Snowcap. Water, rooftops and tree trunks block your way.',
    x + 44, y + 118 + rows.length * 40 + 16, w - 88, 27, 3);
  ctx.fillStyle = '#6b5a3a'; ctx.font = '700 17px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('Press H or Esc to return', view.w / 2, y + h - 30);
}

export function winRestartRect(view) {
  return { x: view.w / 2 - 170, y: view.h / 2 + 128, w: 340, h: 62 };
}
export function drawWin(ctx, state, view, best) {
  const w = 660, h = 430, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2 - 24;
  panel(ctx, x, y, w, h, 28, 0.96);
  ctx.textAlign = 'center';
  // Three stars.
  for (let i = 0; i < 3; i += 1) {
    const sx = view.w / 2 + (i - 1) * 86, sy = y + 72 + (i === 1 ? -14 : 6);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate((i - 1) * 0.18);
    ctx.fillStyle = '#f6bd60'; ctx.strokeStyle = '#a8741a'; ctx.lineWidth = 3;
    ctx.beginPath();
    for (let k = 0; k < 10; k += 1) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 17 : 38;
      const px2 = Math.cos(a) * r, py2 = Math.sin(a) * r;
      if (k === 0) ctx.moveTo(px2, py2); else ctx.lineTo(px2, py2);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#33402a'; ctx.font = '900 48px Georgia, serif';
  ctx.fillText('The Star Lantern shines!', view.w / 2, y + 168);
  ctx.fillStyle = '#4a4232'; ctx.font = '600 21px Georgia, serif';
  wrapText(ctx, 'Every parcel delivered, every lantern lit. The whole vale is celebrating its courier.',
    view.w / 2 - 270, y + 206, 540, 29, 2);
  ctx.textAlign = 'center';
  // Stat chips.
  const stats = [
    [`${state.deliveries}/${TOTAL_DELIVERIES}`, 'deliveries'],
    [`${state.coins}`, 'coins earned'],
    [formatTime(state.elapsed), 'on the lanes'],
  ];
  stats.forEach(([value, label], i) => {
    const cx = view.w / 2 + (i - 1) * 196;
    ctx.fillStyle = 'rgba(246,189,96,0.25)';
    rr(ctx, cx - 86, y + 252, 172, 78, 16); ctx.fill();
    ctx.strokeStyle = '#c9a86a'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#33402a'; ctx.font = '900 34px Georgia, serif';
    ctx.fillText(value, cx, y + 294);
    ctx.fillStyle = '#8a5a2b'; ctx.font = '700 15px Georgia, serif';
    ctx.fillText(label, cx, y + 318);
  });
  if (best > 0) {
    ctx.fillStyle = '#8a5a2b'; ctx.font = '700 17px Georgia, serif';
    ctx.fillText(state.coins >= best ? '★ A new best haul!' : `Best haul: ${best} coins`, view.w / 2, y + 356);
  }
  const btn = winRestartRect(view);
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
  const bg = ctx.createLinearGradient(btn.x, btn.y, btn.x, btn.y + btn.h);
  bg.addColorStop(0, '#f2a541'); bg.addColorStop(1, '#e4572e');
  ctx.fillStyle = bg; rr(ctx, btn.x, btn.y, btn.w, btn.h, 31); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#fff6e3'; ctx.lineWidth = 3; rr(ctx, btn.x, btn.y, btn.w, btn.h, 31); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 25px Georgia, serif';
  ctx.fillText('↻  Deliver again tomorrow', view.w / 2, btn.y + 41);
}
