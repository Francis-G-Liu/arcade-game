// Keyboard and mouse, read fresh every frame. Held keys steer the moth; the mouse aims
// the reticle and its buttons fire the pulse and the dash. One-shot presses (start,
// pause, mute) are queued as bit flags and taken once by the loop, so a press between
// two frames is never lost and never counted twice.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const PULSE_KEYS = new Set(['Space']);
const DASH_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'KeyK']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

/**
 * `toField(clientX, clientY)` converts a pointer position to playfield coordinates;
 * the renderer owns that mapping and hands it in.
 */
export function createInput(canvas, toField) {
  const held = { left: false, right: false, up: false, down: false };
  let pulseQueued = false;
  let dashQueued = false;
  let actions = 0;
  const aim = { x: 640, y: 200, seen: false };
  let touchMove = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (PULSE_KEYS.has(event.code)) {
      if (!event.repeat) { pulseQueued = true; actions |= ACTION_CONFIRM; }
    } else if (DASH_KEYS.has(event.code)) {
      if (!event.repeat) dashQueued = true;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyM') {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
    else if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.left = held.right = held.up = held.down = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = toField(event.clientX, event.clientY);
    aim.x = p.x;
    aim.y = p.y;
    aim.seen = true;
    if (touchMove && event.pointerType === 'touch') touchMove = p;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = toField(event.clientX, event.clientY);
    aim.x = p.x;
    aim.y = p.y;
    aim.seen = true;
    if (event.pointerType === 'touch') {
      touchMove = p;
      actions |= ACTION_CONFIRM;
      return;
    }
    if (event.button === 2) dashQueued = true;
    else {
      pulseQueued = true;
      actions |= ACTION_CONFIRM;
    }
  });
  canvas.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch') touchMove = null;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    aim,
    /** The steering the world wants this step, plus any queued pulse or dash. */
    read(player) {
      let moveX = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      let moveY = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (touchMove && player) {
        const dx = touchMove.x - player.x;
        const dy = touchMove.y - player.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > 18) { moveX = dx / d; moveY = dy / d; }
        else { moveX = 0; moveY = 0; }
      }
      const out = { moveX, moveY, pulse: pulseQueued, dash: dashQueued };
      pulseQueued = false;
      dashQueued = false;
      return out;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
