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

  function isTyping(target) {
    return Boolean(target && target.tagName && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
  }

  // handlers: { onTap(clientX, clientY), onKey(code) }. Returns { keys, dispose }.
  function createInput(win, canvas, handlers) {
    const keys = new Set();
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
    const onTap = (e) => {
      if (handlers.onTap) handlers.onTap(e.clientX, e.clientY);
    };
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onTap);
    return {
      keys,
      dispose() {
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('keyup', onKeyUp);
        win.removeEventListener('blur', onBlur);
        canvas.removeEventListener('pointerdown', onTap);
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
