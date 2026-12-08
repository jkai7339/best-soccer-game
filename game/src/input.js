// Keyboard and mouse, read as one state each frame. Movement is WASD or the arrow keys;
// Space shoots (hold to charge) and tackles when defending, X or a left-click passes,
// P or Escape pauses, M mutes, R restarts a finished match, Enter confirms a menu button.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT_PRESS = 8;
export const ACTION_SHOOT_RELEASE = 16;
export const ACTION_RESTART = 32;
export const ACTION_MUTE = 64;
export const ACTION_CLICK = 128;

const MOVE_KEYS = {
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
};

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = VIEW.width / 2;
  let mouseY = VIEW.height / 2;
  let mouseDown = false;
  let mouseClicked = false;
  let shootPressed = false;
  let shootReleased = false;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    keys.add(event.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.code === 'Space') shootPressed = true;
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyX') actions |= ACTION_PASS;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
    if (event.code === 'Space') shootReleased = true;
  });
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    mouseX = p.x;
    mouseY = p.y;
    if (event.button === 0) {
      mouseDown = true;
      mouseClicked = true;
    }
  });
  window.addEventListener('mouseup', (event) => {
    if (event.button === 0) mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Normalised movement vector from the keys held this frame. */
    direction() {
      let x = 0;
      let y = 0;
      for (const code of keys) {
        const d = MOVE_KEYS[code];
        if (d) {
          x += d[0];
          y += d[1];
        }
      }
      const len = Math.hypot(x, y);
      return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
    },
    sprint() {
      return keys.has('ShiftLeft') || keys.has('ShiftRight');
    },
    mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
    /** True while Space is held down (for charging a shot). */
    shootHeldNow() {
      return keys.has('Space');
    },
    /** One-shot actions since the last call; also clears the click flag. A left-click is
     * both a confirm (menus) and a pass (in play); the caller uses whichever fits its screen. */
    takeActions() {
      let out = actions;
      actions = 0;
      if (shootPressed) {
        out |= ACTION_SHOOT_PRESS;
        shootPressed = false;
      }
      if (shootReleased) {
        out |= ACTION_SHOOT_RELEASE;
        shootReleased = false;
      }
      if (mouseClicked) {
        out |= ACTION_CONFIRM | ACTION_PASS | ACTION_CLICK;
        mouseClicked = false;
      }
      return out;
    },
  };
}
