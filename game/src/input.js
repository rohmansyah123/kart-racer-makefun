// Keyboard and mouse input. Held keys give throttle / steering / drift;
// one-shot presses (confirm, pause, use item, restart, mute) are queued
// as bit flags and taken once by the loop, so a press between two
// frames is never lost and never counted twice. The mouse steers by
// holding the button and moving left/right of the kart, and a click
// also confirms menus and fires the held item.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ITEM = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const DRIFT = new Set(['ShiftLeft', 'ShiftRight', 'KeyX']);
const CONFIRM = new Set(['Space', 'Enter']);
const ITEM_KEYS = new Set(['Space', 'KeyE', 'KeyF']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const MUTE = new Set(['KeyM']);

export function createInput(target) {
  const held = { up: false, down: false, left: false, right: false, drift: false };
  let actions = 0;
  let pointerDown = false;
  let pointerX = 0.5; // 0..1 across the window

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (DRIFT.has(event.code)) held.drift = true;
    else if (CONFIRM.has(event.code)) { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (PAUSE.has(event.code)) { if (!event.repeat) actions |= ACTION_PAUSE; }
    else if (RESTART.has(event.code)) { if (!event.repeat) actions |= ACTION_RESTART; }
    else if (MUTE.has(event.code)) { if (!event.repeat) actions |= ACTION_MUTE; }
    else if (!ITEM_KEYS.has(event.code)) return;
    if (ITEM_KEYS.has(event.code) && !event.repeat) actions |= ACTION_ITEM;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (DRIFT.has(event.code)) held.drift = false;
  });
  // A key released while the tab is hidden never sends keyup.
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.drift = false;
    pointerDown = false;
  });

  target.addEventListener('pointerdown', (event) => {
    pointerDown = true;
    pointerX = event.clientX / Math.max(1, window.innerWidth);
    actions |= ACTION_CONFIRM | ACTION_ITEM;
  });
  window.addEventListener('pointermove', (event) => {
    pointerX = event.clientX / Math.max(1, window.innerWidth);
  });
  window.addEventListener('pointerup', () => { pointerDown = false; });

  return {
    /** The player's driving control for this step. */
    control() {
      let steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      let throttle = (held.up ? 1 : 0) - (held.down ? 1 : 0);
      if (pointerDown) {
        // Hold the mouse to drive: steer toward the pointer's side of
        // the screen, throttle open unless the pointer is low.
        steer = Math.max(-1, Math.min(1, (pointerX - 0.5) * 2.6));
        if (throttle === 0) throttle = 1;
      }
      return { throttle, steer, drift: held.drift || (pointerDown && Math.abs(steer) > 0.92) };
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
