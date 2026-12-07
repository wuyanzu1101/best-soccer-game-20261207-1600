// Keyboard and pointer input. Held keys steer the controlled player; one-shot presses
// (shoot release, pass click, pause, restart) are queued and taken once by the loop.
export const ACTION_PAUSE = 1;
export const ACTION_RESTART = 2;
export const ACTION_START = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);
const SHOOT = new Set(['Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const START = new Set(['Enter']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let shootHeld = false;
  let shootCharge = 0; // seconds Space has been held (advanced by the loop)
  let releasedCharge = null; // charge at the moment Space was released
  let click = null; // {x, y} in canvas pixels, consumed by the loop

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
      event.preventDefault();
    } else if (SPRINT.has(event.code)) {
      held.add(event.code);
    } else if (SHOOT.has(event.code)) {
      if (!event.repeat) {
        shootHeld = true;
        shootCharge = 0;
        releasedCharge = null;
      }
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (START.has(event.code)) {
      if (!event.repeat) actions |= ACTION_START;
    }
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SHOOT.has(event.code) && shootHeld) {
      shootHeld = false;
      releasedCharge = shootCharge;
    }
  });
  window.addEventListener('blur', () => {
    held.clear();
    shootHeld = false;
  });

  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  });

  function axis(neg, pos) {
    const hasNeg = [...neg].some((code) => held.has(code));
    const hasPos = [...pos].some((code) => held.has(code));
    return (hasPos ? 1 : 0) - (hasNeg ? 1 : 0);
  }

  return {
    /** Normalised steering vector for the controlled player. */
    move() {
      const x = axis(LEFT, RIGHT);
      const y = axis(UP, DOWN);
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprint() {
      return [...SPRINT].some((code) => held.has(code));
    },
    shootHeld() {
      return shootHeld;
    },
    /** Advance the charge while Space is held; returns the current charge 0..1. */
    charge(dt) {
      if (shootHeld) shootCharge = Math.min(shootCharge + dt, 1);
      return shootCharge;
    },
    /** The charge at the last Space release, or null when nothing was released. */
    takeShootRelease() {
      const taken = releasedCharge;
      releasedCharge = null;
      return taken;
    },
    /** Consume the latest click point, or null. */
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
