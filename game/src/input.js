// Keyboard, mouse and touch input. Movement keys are held state; actions
// (interact, map, pause, help, confirm, sound) are edge-triggered once per press.
// Mouse clicks are reported in canvas pixels for the game to interpret
// (title button, HUD buttons, or click-to-walk waypoint). Touch drag steers.

export const ACTION_INTERACT = 'interact';
export const ACTION_MAP = 'map';
export const ACTION_PAUSE = 'pause';
export const ACTION_HELP = 'help';
export const ACTION_CONFIRM = 'confirm';
export const ACTION_SOUND = 'sound';

const KEY_ACTIONS = {
  KeyE: ACTION_INTERACT, KeyF: ACTION_INTERACT,
  KeyM: ACTION_MAP, Tab: ACTION_MAP,
  KeyP: ACTION_PAUSE, Escape: ACTION_PAUSE,
  KeyH: ACTION_HELP,
  Enter: ACTION_CONFIRM, Space: ACTION_CONFIRM,
  KeyN: ACTION_SOUND,
};

export function createInput(canvas, onFirstGesture) {
  const held = new Set();
  const pressed = new Set();
  const clicks = [];
  let touchVector = null;
  let gestured = false;

  const gesture = () => { if (!gestured) { gestured = true; onFirstGesture?.(); } };

  window.addEventListener('keydown', (e) => {
    gesture();
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      held.add(e.code);
      const action = KEY_ACTIONS[e.code];
      if (action) pressed.add(action);
    }
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    gesture();
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    if (e.pointerType === 'touch') {
      touchVector = { sx: x, sy: y, dx: 0, dy: 0, id: e.pointerId, moved: false };
    } else {
      clicks.push({ x, y });
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touchVector || e.pointerId !== touchVector.id) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    const y = (e.clientY - rect.top) * (canvas.height / rect.height);
    touchVector.dx = x - touchVector.sx;
    touchVector.dy = y - touchVector.sy;
    if (Math.hypot(touchVector.dx, touchVector.dy) > 14) touchVector.moved = true;
  });
  const endTouch = (e) => {
    if (!touchVector || e.pointerId !== touchVector.id) return;
    if (!touchVector.moved) clicks.push({ x: touchVector.sx, y: touchVector.sy });
    touchVector = null;
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  return {
    /** Normalised movement vector from keys or touch drag, plus sprint flag. */
    moveVector() {
      let x = 0, y = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) x -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) x += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) y -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) y += 1;
      if (x === 0 && y === 0 && touchVector && touchVector.moved) {
        x = touchVector.dx; y = touchVector.dy;
      }
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      const sprint = held.has('ShiftLeft') || held.has('ShiftRight') ||
        (touchVector?.moved && Math.hypot(touchVector.dx, touchVector.dy) > 120);
      return { x, y, sprint, active: len > 0.01 };
    },
    /** Consume an edge-triggered action (true once per press). */
    take(action) {
      if (!pressed.has(action)) return false;
      pressed.delete(action);
      return true;
    },
    /** Consume queued mouse/tap clicks in canvas pixels. */
    takeClicks() {
      const out = clicks.splice(0, clicks.length);
      return out;
    },
    clearTransient() { pressed.clear(); clicks.length = 0; },
  };
}
