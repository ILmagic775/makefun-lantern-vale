// Boot and the main loop for Lantern Vale — Courier of the Floating Isles.
// An open-world parcel-delivery game: explore a 4200x3200 valley on foot or in
// your red cart, collect parcels at named landmarks and deliver them across
// bridges, forests, farmland and coast, guided by quest HUD, minimap and map.
//
// ?seed=N fixes the world. ?shot=start|play|map|end (with &seed=N) stages that
// scene deterministically, paints it and sets window.__shotReady.

import { BEST_KEY, WORLD } from './config.js';
import { createRandom, clamp } from './random.js';
import { createWorld, isBlocked } from './world.js';
import {
  createState, update, interact, startRun, objective,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_MAP, SCREEN_PAUSE, SCREEN_HELP, SCREEN_WIN,
} from './entities.js';
import {
  createInput, ACTION_INTERACT, ACTION_MAP, ACTION_PAUSE,
  ACTION_HELP, ACTION_CONFIRM, ACTION_SOUND,
} from './input.js';
import { createRenderer } from './render.js';
import {
  drawHUD, drawTitle, drawMap, drawPause, drawHelp, drawWin,
  titleStartRect, winRestartRect, hudButtons,
} from './hud.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const rng = createRandom(seed);
const world = createWorld(rng);
const state = createState(world, rng);
const renderer = createRenderer(canvas, world, seed);
const audio = createAudio();
const input = createInput(canvas, () => audio.unlock());

state.screen = SCREEN_TITLE;
state.dayT = 0.67;
state.camera = { x: 2020, y: 1330, zoom: 0.52 };
let helpReturn = SCREEN_PLAY;
let targetZoom = 0.52;
let mapRect = null;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private mode */ }
}
let best = readBest();

function announce(text) { if (statusEl) statusEl.textContent = text; }

function beginRun() {
  startRun(state);
  state.camera.zoom = 0.52; // ease in from the title vista
  targetZoom = 1;
  audio.unlock(); audio.uiClick(); audio.bell();
  announce(objective(state)?.label ?? '');
}

function handleEvents(events) {
  for (const e of events) {
    if (e === 'pickup') audio.pickup();
    else if (e === 'deliver') audio.deliver();
    else if (e === 'coin') audio.coin();
    else if (e === 'bell') audio.bell();
    else if (e === 'cartStart' || e === 'cartExit') audio.cartStart();
    else if (e === 'step') audio.step(state.player.sprinting);
    else if (e === 'splash') audio.splash();
    else if (e === 'chat') audio.uiClick();
    else if (e === 'win') {
      audio.fanfareWin();
      if (state.coins > best) { best = state.coins; saveBest(best); }
      announce(`All parcels delivered. ${state.coins} coins earned.`);
    }
  }
  const obj = objective(state);
  if (events.includes('pickup') || events.includes('deliver')) announce(obj?.label ?? '');
}

const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function handleClicks() {
  for (const click of input.takeClicks()) {
    const { lx, ly } = renderer.toWorld(state, click.x, click.y);
    if (state.screen === SCREEN_TITLE) {
      if (inRect(lx, ly, titleStartRect(renderer.view))) beginRun();
    } else if (state.screen === SCREEN_WIN) {
      if (inRect(lx, ly, winRestartRect(renderer.view))) beginRun();
    } else if (state.screen === SCREEN_PAUSE || state.screen === SCREEN_HELP) {
      state.screen = state.screen === SCREEN_HELP ? helpReturn : SCREEN_PLAY;
      audio.uiClick();
    } else if (state.screen === SCREEN_MAP) {
      if (mapRect && inRect(lx, ly, mapRect)) {
        const wx = ((lx - mapRect.x) / mapRect.w) * WORLD.w;
        const wy = ((ly - mapRect.y) / mapRect.h) * WORLD.h;
        setWaypoint(wx, wy);
      }
      state.screen = SCREEN_PLAY;
      targetZoom = 1;
      audio.uiClick();
    } else if (state.screen === SCREEN_PLAY) {
      const button = hudButtons(renderer.view).find((b) => inRect(lx, ly, b));
      if (button?.id === 'map') { state.screen = SCREEN_MAP; audio.uiClick(); }
      else if (button?.id === 'sound') { audio.toggle(); audio.uiClick(); }
      else {
        const w = renderer.toWorld(state, click.x, click.y);
        setWaypoint(w.x, w.y);
      }
    }
  }
}

function setWaypoint(wx, wy) {
  // Nudge to nearby standable ground if the click landed in water or a rooftop.
  let tx = clamp(wx, 70, WORLD.w - 70), ty = clamp(wy, 70, WORLD.h - 70);
  if (isBlocked(world, tx, ty, 16)) {
    let found = false;
    for (let r = 40; r <= 320 && !found; r += 40) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 6) {
        const cx = tx + Math.cos(a) * r, cy = ty + Math.sin(a) * r;
        if (!isBlocked(world, cx, cy, 16)) { tx = cx; ty = cy; found = true; break; }
      }
    }
    if (!found) return;
  }
  state.waypoint = { x: tx, y: ty };
  audio.uiClick();
}

function handleActions() {
  if (input.take(ACTION_SOUND)) { audio.unlock(); audio.toggle(); }
  if (input.take(ACTION_CONFIRM)) {
    if (state.screen === SCREEN_TITLE || state.screen === SCREEN_WIN) beginRun();
    else if (state.screen === SCREEN_PAUSE) state.screen = SCREEN_PLAY;
  }
  if (input.take(ACTION_HELP)) {
    if (state.screen === SCREEN_HELP) state.screen = helpReturn;
    else if (state.screen === SCREEN_PLAY || state.screen === SCREEN_PAUSE) {
      helpReturn = state.screen; state.screen = SCREEN_HELP;
    }
    audio.uiClick();
  }
  if (input.take(ACTION_PAUSE)) {
    if (state.screen === SCREEN_PLAY) state.screen = SCREEN_PAUSE;
    else if (state.screen === SCREEN_PAUSE || state.screen === SCREEN_MAP) {
      state.screen = SCREEN_PLAY; targetZoom = 1;
    } else if (state.screen === SCREEN_HELP) state.screen = helpReturn;
    audio.uiClick();
  }
  if (input.take(ACTION_MAP)) {
    if (state.screen === SCREEN_PLAY) state.screen = SCREEN_MAP;
    else if (state.screen === SCREEN_MAP) { state.screen = SCREEN_PLAY; targetZoom = 1; }
    audio.uiClick();
  }
  if (input.take(ACTION_INTERACT) && state.screen === SCREEN_PLAY) {
    handleEvents(interact(state));
  }
}

// Mouse wheel / +/- zoom while exploring.
window.addEventListener('wheel', (e) => {
  if (state.screen !== SCREEN_PLAY) return;
  targetZoom = clamp(targetZoom * (e.deltaY < 0 ? 1.09 : 0.92), 0.68, 1.35);
}, { passive: true });
window.addEventListener('keydown', (e) => {
  if (state.screen !== SCREEN_PLAY) return;
  if (e.code === 'Equal' || e.code === 'NumpadAdd') targetZoom = clamp(targetZoom * 1.1, 0.68, 1.35);
  if (e.code === 'Minus' || e.code === 'NumpadSubtract') targetZoom = clamp(targetZoom * 0.9, 0.68, 1.35);
});

function draw() {
  const ctx = canvas.getContext('2d');
  renderer.draw(state);
  ctx.setTransform(renderer.view.scale, 0, 0, renderer.view.scale, 0, 0);
  if (state.screen === SCREEN_TITLE) drawTitle(ctx, state, renderer.view, best);
  else if (state.screen === SCREEN_WIN) {
    drawHUD(ctx, state, renderer.view, audio.enabled);
    drawWin(ctx, state, renderer.view, best);
  } else {
    drawHUD(ctx, state, renderer.view, audio.enabled);
    if (state.screen === SCREEN_MAP) mapRect = drawMap(ctx, state, renderer.view);
    if (state.screen === SCREEN_PAUSE) drawPause(ctx, renderer.view);
    if (state.screen === SCREEN_HELP) drawHelp(ctx, renderer.view);
  }
}

if (shot && ['start', 'play', 'map', 'end'].includes(shot)) {
  stageShot(state, shot);
  draw();
  requestAnimationFrame(() => {
    draw();
    window.__shotReady = true;
  });
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    handleActions();
    handleClicks();
    if (state.screen === SCREEN_PLAY) {
      handleEvents(update(state, dt, input.moveVector()));
    } else if (state.screen === SCREEN_TITLE || state.screen === SCREEN_WIN) {
      // Living backdrop: villagers wander, petals drift, camera slowly pans.
      update(state, dt, { x: 0, y: 0, sprint: false });
      if (state.screen === SCREEN_TITLE) {
        state.camera.x = 2020 + Math.sin(state.time * 0.05) * 130;
        state.camera.y = 1330 + Math.cos(state.time * 0.04) * 60;
        state.camera.zoom = 0.52;
      }
    } else if (state.screen === SCREEN_MAP) {
      state.time += dt; // route dashes keep flowing
      state.elapsed += dt;
    }
    if (state.screen === SCREEN_PLAY) {
      state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 3.2);
    }
    audio.update(dt, state.screen === SCREEN_PLAY);
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.__lanternVale = { state, world, seed };
announce('Lantern Vale. Press Enter to start delivering.');
