// Keyboard and pointer input. Held keys steer the survivor; one-shot presses
// (gather, attack, craft, eat, start, pause) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never
// counted twice. The mouse aims the axe: a click swings toward the pointer.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_GATHER = 4;
export const ACTION_ATTACK = 8;
export const ACTION_CRAFT_FIRE = 16;
export const ACTION_CRAFT_SHELTER = 32;
export const ACTION_COOK = 64;
export const ACTION_EAT = 128;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GATHER = new Set(['KeyE']);
const CRAFT_FIRE = new Set(['Digit1']);
const CRAFT_SHELTER = new Set(['Digit2']);
const COOK = new Set(['Digit3']);
const EAT = new Set(['Digit4', 'KeyQ']);

export function createInput(canvas) {
  let up = false;
  let down = false;
  let left = false;
  let right = false;
  let gather = false;
  let actions = 0;
  let pointerX = 0;
  let pointerY = 0;
  let pointerSeen = false;

  function releaseAll() {
    up = false;
    down = false;
    left = false;
    right = false;
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (GATHER.has(event.code)) {
      gather = true;
      if (!event.repeat) actions |= ACTION_GATHER;
    } else if (CRAFT_FIRE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CRAFT_FIRE;
    } else if (CRAFT_SHELTER.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CRAFT_SHELTER;
    } else if (COOK.has(event.code)) {
      if (!event.repeat) actions |= ACTION_COOK;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (GATHER.has(event.code)) gather = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => { releaseAll(); gather = false; });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = event.clientX - rect.left;
    pointerY = event.clientY - rect.top;
    pointerSeen = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    pointerX = event.clientX - rect.left;
    pointerY = event.clientY - rect.top;
    pointerSeen = true;
    actions |= ACTION_ATTACK;
  });

  return {
    /** Normalised steering vector from the held keys. */
    move() {
      const x = (right ? 1 : 0) - (left ? 1 : 0);
      const y = (down ? 1 : 0) - (up ? 1 : 0);
      if (x === 0 && y === 0) return { x: 0, y: 0 };
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    },
    /** Is the gather key held (used for holding E to keep chopping)? */
    gatherHeld() {
      return gather;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The pointer position in canvas pixels, or null before it moves. */
    pointer() {
      return pointerSeen ? { x: pointerX, y: pointerY } : null;
    },
  };
}
