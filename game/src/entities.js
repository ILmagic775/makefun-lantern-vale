// Game state and simulation: the courier, her little red delivery cart, the parcel
// quest chain, wandering villagers, animals, particles and the day cycle.
// DOM-free — update() returns event names ('pickup', 'deliver', ...) for audio/HUD,
// so the whole quest loop can be driven headlessly in Node tests.

import { PLAYER, QUESTS, TOTAL_DELIVERIES, VILLAGER_LINES, landmarkById } from './config.js';
import { clamp, dist } from './random.js';
import { isBlocked, isWater } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_MAP = 'map';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_HELP = 'help';
export const SCREEN_WIN = 'win';

export function createState(world, rng) {
  return {
    world, rng,
    screen: SCREEN_TITLE,
    time: 0,                 // animation clock (seconds)
    dayT: 0.36,              // 0 dawn … 0.5 noon … 1 dusk, then wraps through night glow
    elapsed: 0,              // quest timer
    coins: 0,
    deliveries: 0,
    questIndex: 0,
    carrying: false,         // parcel picked up, heading to `to`
    player: {
      x: 1500, y: 1585, dir: Math.PI / 2, facing: 1, walkPhase: 0,
      moving: false, sprinting: false, stamina: 1, inCart: false, stepAcc: 0,
    },
    cart: { x: 1615, y: 1585, angle: 0, wheel: 0, speed: 0 },
    waypoint: null,          // click-to-walk target {x,y}
    toast: null,             // {title, body, until}
    dialogue: null,          // {speaker, body, until}
    particles: [],           // petals, fireflies, sparkles, confetti, smoke
    floaters: [],            // rising "+30 coins" labels
    camera: { x: 1500, y: 1500, zoom: 0.62 },
    celebrate: 0,
    talkedTo: new Set(),
  };
}

export function currentQuest(state) {
  return state.questIndex < QUESTS.length ? QUESTS[state.questIndex] : null;
}

/** Where the player should head right now, and why. */
export function objective(state) {
  const q = currentQuest(state);
  if (!q) return null;
  const target = landmarkById(state.carrying ? q.to : q.from);
  return {
    quest: q, target,
    x: target.x, y: target.y + 96, // the doorstep, south of the building
    label: state.carrying
      ? `Deliver ${q.parcel} to ${target.name}`
      : `Pick up ${q.parcel} at ${target.name}`,
  };
}

function toast(state, title, body, seconds = 4) {
  state.toast = { title, body, until: state.time + seconds };
}
function say(state, speaker, body, seconds = 4.5) {
  state.dialogue = { speaker, body, until: state.time + seconds };
}

export function burst(state, x, y, kind, n = 22) {
  for (let i = 0; i < n; i += 1) {
    const a = state.rng.range(0, Math.PI * 2), sp = state.rng.range(30, 150);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
      life: 0, maxLife: state.rng.range(0.7, 1.6), kind,
      size: state.rng.range(3, 7), hue: state.rng.range(0, 360), rot: state.rng.range(0, 6.28),
    });
  }
}

/** The interact verb: pickup / deliver / enter cart / exit cart / chat. */
export function interact(state) {
  const p = state.player;
  const events = [];
  if (p.inCart) {
    // Hop out beside the cart (only where the ground is standable).
    for (const [ox, oy] of [[0, 52], [0, -52], [52, 0], [-52, 0]]) {
      if (!isBlocked(state.world, state.cart.x + ox, state.cart.y + oy, 14)) {
        p.x = state.cart.x + ox; p.y = state.cart.y + oy; p.inCart = false;
        events.push('cartExit');
        return events;
      }
    }
    toast(state, 'No room to hop out', 'Find a clear patch of lane first.');
    return events;
  }
  const obj = objective(state);
  if (obj && dist(p.x, p.y, obj.x, obj.y) < 130) {
    if (!state.carrying) {
      state.carrying = true;
      toast(state, 'Parcel collected', `${obj.quest.parcel} — deliver it to ${landmarkById(obj.quest.to).name}.`);
      say(state, landmarkById(obj.quest.from).keeper, 'Safe travels, courier. Mind the bridges!');
      burst(state, p.x, p.y - 30, 'sparkle', 16);
      events.push('pickup');
      return events;
    }
    // Delivery!
    state.carrying = false;
    state.deliveries += 1;
    const reward = obj.quest.reward;
    state.coins += reward;
    state.floaters.push({ x: p.x, y: p.y - 70, text: `+${reward} coins`, life: 0, color: '#ffd166' });
    burst(state, p.x, p.y - 40, 'confetti', 30);
    say(state, obj.target.keeper, obj.quest.line, 5);
    events.push('deliver', 'coin');
    state.questIndex += 1;
    if (state.deliveries >= TOTAL_DELIVERIES) {
      state.screen = SCREEN_WIN;
      state.celebrate = 6;
      events.push('win');
    } else {
      const next = currentQuest(state);
      toast(state, `Delivery ${state.deliveries} of ${TOTAL_DELIVERIES} complete`,
        `Next: ${next.parcel}, from ${landmarkById(next.from).name}.`, 5);
    }
    return events;
  }
  if (dist(p.x, p.y, state.cart.x, state.cart.y) < 86) {
    p.inCart = true; p.x = state.cart.x; p.y = state.cart.y;
    state.waypoint = null;
    toast(state, 'In the delivery cart', 'Faster on the lanes! Press E to hop out.');
    events.push('cartStart', 'bell');
    return events;
  }
  // Chat with the nearest villager.
  let best = null, bestD = 92;
  for (const v of state.world.villagers) {
    const d = dist(p.x, p.y, v.x, v.y);
    if (d < bestD) { bestD = d; best = v; }
  }
  if (best) {
    say(state, 'Villager', state.rng.pick(VILLAGER_LINES), 3.5);
    best.wait = Math.max(best.wait, 2);
    events.push('chat');
    return events;
  }
  return events;
}

/** Context hint for the HUD: what E will do here, if anything. */
export function interactHint(state) {
  const p = state.player;
  if (p.inCart) return 'E — hop out of the cart';
  const obj = objective(state);
  if (obj && dist(p.x, p.y, obj.x, obj.y) < 130) {
    return state.carrying ? `E — deliver to ${obj.target.keeper}` : 'E — collect the parcel';
  }
  if (dist(p.x, p.y, state.cart.x, state.cart.y) < 86) return 'E — ride the delivery cart';
  for (const v of state.world.villagers) {
    if (dist(p.x, p.y, v.x, v.y) < 92) return 'E — say hello';
  }
  return null;
}

function tryMove(state, ent, dx, dy, radius) {
  const world = state.world;
  if (!isBlocked(world, ent.x + dx, ent.y + dy, radius)) { ent.x += dx; ent.y += dy; return true; }
  if (!isBlocked(world, ent.x + dx, ent.y, radius)) { ent.x += dx; return true; }
  if (!isBlocked(world, ent.x, ent.y + dy, radius)) { ent.y += dy; return true; }
  return false;
}

export function update(state, dt, input) {
  const events = [];
  const world = state.world;
  const p = state.player;
  state.time += dt;
  state.dayT = (state.dayT + dt / 240) % 1; // a full day every four minutes
  if (state.screen === SCREEN_PLAY || state.screen === SCREEN_MAP) state.elapsed += dt;
  if (state.toast && state.time > state.toast.until) state.toast = null;
  if (state.dialogue && state.time > state.dialogue.until) state.dialogue = null;

  // --- Player / cart movement -------------------------------------------------
  let mx = input?.x ?? 0, my = input?.y ?? 0;
  if ((mx !== 0 || my !== 0)) state.waypoint = null;
  if (mx === 0 && my === 0 && state.waypoint) {
    const dx = state.waypoint.x - p.x, dy = state.waypoint.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 22) state.waypoint = null;
    else { mx = dx / d; my = dy / d; }
  }
  const prevX = p.x, prevY = p.y;
  const wantSprint = !!(input?.sprint) && !p.inCart;
  p.sprinting = wantSprint && p.stamina > 0.02 && (mx !== 0 || my !== 0);
  p.stamina = clamp(p.stamina + (p.sprinting ? -dt / 3.2 : dt / 2.4), 0, 1);
  const speed = p.inCart ? PLAYER.cart : p.sprinting ? PLAYER.sprint : PLAYER.walk;
  p.moving = mx !== 0 || my !== 0;
  if (p.moving) {
    const targetDir = Math.atan2(my, mx);
    let diff = targetDir - p.dir;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    p.dir += diff * Math.min(1, dt * (p.inCart ? 7 : 14));
    if (Math.abs(mx) > 0.12) p.facing = mx > 0 ? 1 : -1;
    const moved = tryMove(state, p, mx * speed * dt, my * speed * dt, p.inCart ? 22 : PLAYER.radius);
    if (!moved && state.waypoint) state.waypoint = null;
    p.walkPhase += dt * (p.sprinting ? 13 : 9.5);
    p.stepAcc += speed * dt;
    if (!p.inCart && p.stepAcc > 74) { p.stepAcc = 0; events.push('step'); }
    if (p.inCart) {
      state.cart.x = p.x; state.cart.y = p.y;
      state.cart.angle = p.dir;
      state.cart.wheel += (speed * dt) / 17;
      state.cart.speed = speed;
      if (state.rng.chance(dt * 2.2)) events.push('bell');
      if (state.rng.chance(dt * 14)) {
        state.particles.push({
          x: p.x - Math.cos(p.dir) * 40, y: p.y - Math.sin(p.dir) * 40 + 14,
          vx: state.rng.range(-14, 14), vy: state.rng.range(-26, -6),
          life: 0, maxLife: 0.8, kind: 'dust', size: state.rng.range(4, 9), hue: 40, rot: 0,
        });
      }
    }
  } else if (p.inCart) {
    state.cart.speed = 0;
  }
  // Click-to-walk gives up gracefully if a rooftop or riverbank blocks the way.
  if (state.waypoint && p.moving) {
    const progress = Math.hypot(p.x - prevX, p.y - prevY);
    state.waypointStuck = progress < speed * dt * 0.3 ? (state.waypointStuck ?? 0) + dt : 0;
    if (state.waypointStuck > 0.8) { state.waypoint = null; state.waypointStuck = 0; }
  } else state.waypointStuck = 0;
  if (isWater(world, p.x, p.y)) events.push('splash'); // should not happen; collision prevents it

  // --- Villagers wander between home and nearby spots --------------------------
  for (const v of world.villagers) {
    v.phase += dt * (v.moving ? 8 : 1.5);
    if (v.wait > 0) { v.wait -= dt; v.moving = false; continue; }
    if (!v.moving) {
      v.tx = v.homeX + state.rng.range(-230, 230);
      v.ty = v.homeY + state.rng.range(-170, 170);
      if (isBlocked(world, v.tx, v.ty, 12)) { v.wait = 1; continue; }
      v.moving = true;
    }
    const dx = v.tx - v.x, dy = v.ty - v.y, d = Math.hypot(dx, dy);
    if (d < 12) { v.moving = false; v.wait = state.rng.range(1.5, 5); continue; }
    v.dir = Math.atan2(dy, dx);
    if (!tryMove(state, v, (dx / d) * v.speed * dt, (dy / d) * v.speed * dt, 12)) {
      v.moving = false; v.wait = 1;
    }
  }

  // --- Animals ------------------------------------------------------------------
  for (const s of [...world.sheep, ...world.deer]) {
    s.phase += dt * 2;
    s.graze -= dt;
    if (s.graze < -3) { s.graze = state.rng.range(2, 6); s.dir = state.rng.range(0, Math.PI * 2); }
    if (s.graze < 0) { // amble
      const nx = s.x + Math.cos(s.dir) * 17 * dt, ny = s.y + Math.sin(s.dir) * 17 * dt;
      if (!isBlocked(world, nx, ny, 12)) { s.x = nx; s.y = ny; } else s.dir += Math.PI / 2;
    }
    // Startle away from a fast cart.
    if (p.inCart && p.moving && dist(p.x, p.y, s.x, s.y) < 130) {
      s.dir = Math.atan2(s.y - p.y, s.x - p.x);
      s.graze = -1.2;
    }
  }
  for (const b of world.birds) {
    b.phase += dt * 9;
    b.x += Math.cos(b.dir) * b.speed * dt;
    b.y += Math.sin(b.dir) * b.speed * dt;
    if (state.rng.chance(dt * 0.25)) b.dir += state.rng.range(-0.9, 0.9);
    if (b.x < -80) b.x = 4280; if (b.x > 4280) b.x = -80;
    if (b.y < -80) b.y = 3280; if (b.y > 3280) b.y = -80;
  }
  for (const d of world.ducks) {
    d.phase += dt * 3;
    d.x += Math.cos(d.dir) * 13 * dt;
    d.y += Math.sin(d.dir) * 13 * dt;
    if (!isWater(world, d.x, d.y)) d.dir += Math.PI * 0.8;
  }

  // --- Particles & floaters ------------------------------------------------------
  for (const pt of state.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    if (pt.kind === 'confetti' || pt.kind === 'petal') {
      pt.vy += 130 * dt; pt.vx *= (1 - dt * 1.4); pt.rot += dt * 6;
    } else if (pt.kind === 'smoke' || pt.kind === 'dust') {
      pt.vy -= 12 * dt; pt.size += dt * 7;
    } else {
      pt.vy += 40 * dt;
    }
  }
  state.particles = state.particles.filter((pt) => pt.life < pt.maxLife);
  for (const f of state.floaters) { f.life += dt; f.y -= 42 * dt; }
  state.floaters = state.floaters.filter((f) => f.life < 2.2);

  // Ambient drifting petals / fireflies near the camera, chimney smoke.
  if (state.rng.chance(dt * 7)) {
    const dusk = state.dayT > 0.78 || state.dayT < 0.08;
    state.particles.push({
      x: state.camera.x + state.rng.range(-760, 760),
      y: state.camera.y + state.rng.range(-480, 480),
      vx: state.rng.range(-24, 6), vy: state.rng.range(4, 26),
      life: 0, maxLife: state.rng.range(3, 6), kind: dusk ? 'firefly' : 'petal',
      size: state.rng.range(2.5, 5), hue: state.rng.range(300, 350), rot: state.rng.range(0, 6.28),
    });
  }
  if (state.rng.chance(dt * 10)) {
    const h = state.rng.pick(world.houses);
    if (h?.chimney) {
      state.particles.push({
        x: h.x + h.w * 0.28, y: h.y - h.h / 2 - 58,
        vx: state.rng.range(4, 14), vy: state.rng.range(-34, -22),
        life: 0, maxLife: state.rng.range(2.4, 4), kind: 'smoke',
        size: state.rng.range(6, 11), hue: 0, rot: 0,
      });
    }
  }
  if (state.celebrate > 0) {
    state.celebrate -= dt;
    if (state.rng.chance(dt * 9)) {
      burst(state, p.x + state.rng.range(-320, 320), p.y + state.rng.range(-240, 40), 'confetti', 18);
    }
  }

  // --- Camera follows (snappier in the cart, gentle on foot) ---------------------
  const lookAhead = p.inCart ? 90 : 34;
  const tx = p.x + Math.cos(p.dir) * (p.moving ? lookAhead : 0);
  const ty = p.y + Math.sin(p.dir) * (p.moving ? lookAhead : 0);
  const k = 1 - Math.exp(-dt * 4.2);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;

  return events;
}

export function startRun(state) {
  const fresh = createState(state.world, state.rng);
  fresh.screen = SCREEN_PLAY;
  fresh.camera = { x: fresh.player.x, y: fresh.player.y, zoom: 1 };
  Object.assign(state, fresh);
  toast(state, 'The day’s parcels await',
    'Collect the first parcel at Lantern Post Office. Your red cart is beside you — press E to ride.', 6);
}
