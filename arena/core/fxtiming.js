(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Timing and frame rectangles for a PVFX sprite sheet. Pure, so it can be tested.

  function frameSeconds(frame) {
    const d = frame.duration || {};
    const ms = (d.numerator_ms || 100) / (d.denominator || 1);
    return ms / 1000;
  }

  // starts[i] is the time frame i begins. total is the length of one pass.
  function buildTimeline(frames) {
    const starts = [];
    let total = 0;
    for (const f of frames) {
      starts.push(total);
      total += frameSeconds(f);
    }
    return { starts, total, count: frames.length };
  }

  // Index of the frame shown at time t (seconds). Looping wraps; otherwise it holds the last frame.
  function frameAt(timeline, t, loop) {
    if (timeline.count === 0) return -1;
    if (!loop && t >= timeline.total) return timeline.count - 1;
    const time = loop && timeline.total > 0 ? t % timeline.total : t;
    let lo = 0;
    let hi = timeline.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (timeline.starts[mid] <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  // Rectangle of one frame on its sheet, in image pixels from the top-left corner.
  function frameRect(frame) {
    const s = frame.sheet;
    return { x: s.x, y: s.y, w: s.width, h: s.height };
  }

  // World size for a frame scaled to a target height (in world units), keeping its proportions.
  function sizeFor(frame, heightUnits) {
    const s = frame.sheet;
    const k = heightUnits / s.height;
    return { w: s.width * k, h: heightUnits };
  }

  return { buildTimeline, frameAt, frameRect, sizeFor };
});
