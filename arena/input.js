(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaInput = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Movement keys by physical code. Names match the directions the game uses.
  const MOVE_KEYS = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };
  const LONG_PRESS_MS = 450; // a touch held this long opens the context menu, as a right click does
  const DRAG_PX = 10; // a touch that moves further than this is a drag, not a tap or a press

  function isTyping(target) {
    return Boolean(target && target.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  }

  // handlers: { onTap(x, y), onContext(x, y), onKey(code) }. A left click, or a short touch, taps. A right
  // click, or a long touch, opens the context menu. Returns { keys, dispose }.
  function createInput(win, canvas, handlers) {
    const keys = new Set();
    let press = null; // the touch in progress: { id, x, y, fired, timer }
    const onKeyDown = (e) => {
      if (isTyping(e.target)) return;
      const move = MOVE_KEYS[e.code];
      if (move) {
        keys.add(move);
        e.preventDefault();
        return;
      }
      if (handlers.onKey) handlers.onKey(e.code);
    };
    const onKeyUp = (e) => {
      const move = MOVE_KEYS[e.code];
      if (move) keys.delete(move);
    };
    const onBlur = () => keys.clear();
    const endPress = () => {
      if (press) clearTimeout(press.timer);
      press = null;
    };
    const onPointerDown = (e) => {
      if (e.pointerType === 'touch') {
        endPress();
        const touch = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false, timer: 0 };
        touch.timer = setTimeout(() => {
          touch.fired = true;
          if (handlers.onContext) handlers.onContext(touch.x, touch.y);
        }, LONG_PRESS_MS);
        press = touch;
        return;
      }
      if (e.button === 0 && handlers.onTap) handlers.onTap(e.clientX, e.clientY);
    };
    const onPointerMove = (e) => {
      if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) > DRAG_PX) {
        endPress();
      }
    };
    const onPointerUp = (e) => {
      if (!press || e.pointerId !== press.id) return;
      const done = press;
      endPress();
      if (!done.fired && handlers.onTap) handlers.onTap(done.x, done.y);
    };
    const onContextMenu = (e) => {
      e.preventDefault();
      if (handlers.onContext) handlers.onContext(e.clientX, e.clientY);
    };
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', endPress);
    canvas.addEventListener('contextmenu', onContextMenu);
    return {
      keys,
      dispose() {
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('keyup', onKeyUp);
        win.removeEventListener('blur', onBlur);
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointercancel', endPress);
        canvas.removeEventListener('contextmenu', onContextMenu);
        endPress();
      },
    };
  }

  // The on-screen arrows hold a direction while pressed, for touch screens.
  function bindPad(doc, keys) {
    for (const button of doc.querySelectorAll('[data-key]')) {
      const move = MOVE_KEYS[button.dataset.key];
      if (!move) continue;
      const press = () => keys.add(move);
      const release = () => keys.delete(move);
      button.addEventListener('pointerdown', press);
      button.addEventListener('pointerup', release);
      button.addEventListener('pointerleave', release);
      button.addEventListener('pointercancel', release);
    }
  }

  return { createInput, bindPad, MOVE_KEYS };
});
