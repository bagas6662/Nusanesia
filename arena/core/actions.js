(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaActions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // One action at a time. Effects belong in onComplete, so a cancelled action uses up nothing.
  function createActionQueue() {
    let current = null;
    return {
      start(action) {
        if (current) return false;
        current = {
          id: action.id,
          duration: action.duration,
          left: action.duration,
          onComplete: action.onComplete,
          onCancel: action.onCancel || null,
        };
        return true;
      },
      tick(dt) {
        if (!current) return { progress: null };
        current.left -= dt;
        if (current.left <= 0) {
          // The slot stays occupied while onComplete runs, then it is cleared.
          current.onComplete();
          current = null;
          return { progress: null };
        }
        return { progress: 1 - current.left / current.duration };
      },
      cancel(reason) {
        if (!current) return false;
        const cancelled = current;
        current = null;
        if (cancelled.onCancel) cancelled.onCancel(reason);
        return true;
      },
      get active() {
        return current ? { id: current.id, duration: current.duration } : null;
      },
    };
  }

  return { createActionQueue };
});
