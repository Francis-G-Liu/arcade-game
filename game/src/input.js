// Keyboard and mouse, read fresh every frame. Movement is WASD or arrows; the
// mouse aims; holding the mouse button (or J) fires; Shift or right-click
// dashes; Space, E or L spends a nova. One-shot actions (confirm, pause, mute)
// are queued as bit flags the main loop drains, so a tap between frames is
// never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas, toField) {
  const held = new Set();
  const aim = { x: 640, y: 200, seen: false };
  let mouseDown = false;
  let rightDown = false;
  let queued = 0;
  let dashQueued = false;
  let novaQueued = false;

  function onKeyDown(event) {
    if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'Enter' || event.code === 'Space') queued |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') queued |= ACTION_PAUSE;
    if (event.code === 'KeyM') queued |= ACTION_MUTE;
    if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'KeyK') dashQueued = true;
    if (event.code === 'Space' || event.code === 'KeyE' || event.code === 'KeyL') novaQueued = true;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function onMouseMove(event) {
    const p = toField(event.clientX, event.clientY);
    aim.x = p.x;
    aim.y = p.y;
    aim.seen = true;
  }

  function onMouseDown(event) {
    onMouseMove(event);
    if (event.button === 0) {
      mouseDown = true;
      queued |= ACTION_CONFIRM;
    }
    if (event.button === 2) {
      rightDown = true;
      dashQueued = true;
    }
    if (event.button === 1) novaQueued = true;
  }

  function onMouseUp(event) {
    if (event.button === 0) mouseDown = false;
    if (event.button === 2) rightDown = false;
  }

  function onBlur() {
    held.clear();
    mouseDown = false;
    rightDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  /** The world's input shape for this frame. Dash and nova are edge-triggered:
   *  one press, one dash, however long the key stays down. */
  function read() {
    let moveX = 0;
    let moveY = 0;
    for (const code of held) {
      const dir = MOVE_KEYS[code];
      if (dir) { moveX += dir[0]; moveY += dir[1]; }
    }
    const firing = mouseDown || held.has('KeyJ');
    const dash = dashQueued || rightDown;
    const nova = novaQueued;
    dashQueued = false;
    novaQueued = false;
    return { moveX, moveY, aimX: aim.x, aimY: aim.y, firing, dash, nova };
  }

  function takeActions() {
    const actions = queued;
    queued = 0;
    return actions;
  }

  return { read, takeActions, aim };
}
