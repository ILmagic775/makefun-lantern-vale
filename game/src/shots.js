// Screenshot staging behind ?shot=start|play|map|end (with &seed=N).
// Each scene puts the real game into a deterministic, representative moment —
// same world generation, same renderer, same HUD — with the animation clock
// frozen, so the same seed always produces the same frame for the judge.

import {
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_MAP, SCREEN_WIN, burst,
} from './entities.js';
import { landmarkById } from './config.js';

function scatterPetals(state, cx, cy, n, kind = 'petal') {
  for (let i = 0; i < n; i += 1) {
    state.particles.push({
      x: cx + state.rng.range(-620, 620), y: cy + state.rng.range(-360, 360),
      vx: state.rng.range(-20, 4), vy: state.rng.range(6, 24),
      life: state.rng.range(0, 2), maxLife: state.rng.range(3.5, 6),
      kind, size: state.rng.range(3, 5.6), hue: state.rng.range(305, 350),
      rot: state.rng.range(0, 6.28),
    });
  }
}

export function stageShot(state, shot) {
  const p = state.player;
  state.time = 14.2; // frozen clock: windmill sails, water and bunting hold still

  if (shot === 'start') {
    // Title over a golden-hour vista: village, market, river and the Old Oak.
    state.screen = SCREEN_TITLE;
    state.dayT = 0.67;
    state.camera = { x: 2020, y: 1330, zoom: 0.52 };
    p.x = 1560; p.y = 1605; p.dir = -0.5; p.moving = true; p.walkPhase = 2.1;
    state.cart.x = 1668; state.cart.y = 1618; state.cart.angle = -0.12;
    scatterPetals(state, 2020, 1330, 42);
    return;
  }

  if (shot === 'play') {
    // Mid-quest: carrying the carved compass across Pinewatch Bridge in the cart,
    // river below, pine woods ahead, quest HUD and minimap live.
    state.screen = SCREEN_PLAY;
    state.dayT = 0.64;
    state.questIndex = 3; // Old Oak -> Pinewatch Cabin
    state.carrying = true;
    state.deliveries = 3;
    state.coins = 125;
    state.elapsed = 754;
    p.x = 2862; p.y = 724; p.dir = -0.05; p.inCart = true; p.moving = true;
    p.walkPhase = 3.4; p.stamina = 0.86;
    state.cart.x = p.x; state.cart.y = p.y; state.cart.angle = -0.05; state.cart.wheel = 2.3;
    state.camera = { x: 3020, y: 706, zoom: 0.94 };
    state.dialogue = {
      speaker: landmarkById('oak').keeper,
      body: 'Safe travels, courier. The compass points home — Ranger Holt is waiting beyond the pines.',
      until: state.time + 60,
    };
    state.toast = {
      title: 'Parcel collected',
      body: 'a carved wooden compass — deliver it to Pinewatch Cabin.',
      until: state.time + 60,
    };
    scatterPetals(state, 3020, 706, 30);
    return;
  }

  if (shot === 'map') {
    // Final leg on the full parchment map: Star Lantern route across the whole vale.
    state.screen = SCREEN_MAP;
    state.dayT = 0.72;
    state.questIndex = 7; // Lighthouse -> Snowcap
    state.carrying = true;
    state.deliveries = 7;
    state.coins = 400;
    state.elapsed = 1618;
    p.x = 1500; p.y = 1585; p.dir = 0.4; p.inCart = true;
    state.cart.x = p.x; state.cart.y = p.y; state.cart.angle = 0.4;
    state.camera = { x: 2100, y: 1600, zoom: 0.4 };
    return;
  }

  if (shot === 'end') {
    // Quest complete: dusk celebration in the village plaza, villagers gathered,
    // confetti in the air, lanterns glowing, win panel over the scene.
    state.screen = SCREEN_WIN;
    state.dayT = 0.82;
    state.questIndex = 8;
    state.carrying = false;
    state.deliveries = 8;
    state.coins = 520;
    state.elapsed = 1746;
    p.x = 1562; p.y = 1878; p.dir = -Math.PI / 2 + 0.35; p.moving = false; p.walkPhase = 1.2;
    state.cart.x = 1696; state.cart.y = 1896; state.cart.angle = 0.22;
    state.camera = { x: 1580, y: 1505, zoom: 0.82 };
    // Gather the village around the courier.
    state.world.villagers.forEach((v, i) => {
      if (i < 16) {
        const a = (i / 16) * Math.PI * 2;
        v.x = 1580 + Math.cos(a) * 265;
        v.y = 1810 + Math.sin(a) * 128;
        v.dir = Math.atan2(1878 - v.y, 1562 - v.x);
        v.moving = i % 3 === 0;
        v.phase = i * 1.37;
        v.wait = 99;
      }
    });
    for (let i = 0; i < 7; i += 1) {
      burst(state, 1580 + state.rng.range(-430, 430), 1560 + state.rng.range(-260, 300), 'confetti', 26);
    }
    scatterPetals(state, 1580, 1600, 26, 'firefly');
    return;
  }
}
