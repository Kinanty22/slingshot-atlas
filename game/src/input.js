// Keyboard and mouse: click a planet to catch its orbit, click again (or Space) to
// release, L to land, M for the atlas map, N for the next system, P to pause.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MAP = 4;
export const ACTION_LAND = 8;
export const ACTION_NEXT = 16;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let click = null; // {x, y} in canvas pixels, consumed by the game each frame
  let clicked = false;

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') { actions |= ACTION_CONFIRM; e.preventDefault(); }
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyM' || e.code === 'Tab') { actions |= ACTION_MAP; e.preventDefault(); }
    if (e.code === 'KeyL') actions |= ACTION_LAND;
    if (e.code === 'KeyN') actions |= ACTION_NEXT;
  }
  function onKeyUp(e) { keys.delete(e.code); }
  function onMouse(e) {
    const r = canvas.getBoundingClientRect();
    click = { x: e.clientX - r.left, y: e.clientY - r.top };
    clicked = true;
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouse);

  return {
    takeActions() { const a = actions; actions = 0; return a; },
    takeClick() { const c = clicked ? click : null; clicked = false; click = null; return c; },
    keys,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('mousedown', onMouse);
    },
  };
}
