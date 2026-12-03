(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaSpatial = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Buckets segments by the grid cells their boxes cover, so a query reads only nearby segments.
  // near() may return a few segments beyond the square; it never misses one that touches it.
  function createSegmentIndex(segments, cell = 4) {
    const buckets = new Map();
    const key = (i, j) => i + ',' + j;
    for (const s of segments) {
      const i0 = Math.floor(Math.min(s.a.x, s.b.x) / cell);
      const i1 = Math.floor(Math.max(s.a.x, s.b.x) / cell);
      const j0 = Math.floor(Math.min(s.a.y, s.b.y) / cell);
      const j1 = Math.floor(Math.max(s.a.y, s.b.y) / cell);
      for (let i = i0; i <= i1; i++) {
        for (let j = j0; j <= j1; j++) {
          const k = key(i, j);
          let list = buckets.get(k);
          if (!list) {
            list = [];
            buckets.set(k, list);
          }
          list.push(s);
        }
      }
    }
    return {
      near(p, r) {
        const seen = new Set();
        const out = [];
        const i0 = Math.floor((p.x - r) / cell);
        const i1 = Math.floor((p.x + r) / cell);
        const j0 = Math.floor((p.y - r) / cell);
        const j1 = Math.floor((p.y + r) / cell);
        for (let i = i0; i <= i1; i++) {
          for (let j = j0; j <= j1; j++) {
            const list = buckets.get(key(i, j));
            if (!list) continue;
            for (const s of list) {
              if (!seen.has(s)) {
                seen.add(s);
                out.push(s);
              }
            }
          }
        }
        return out;
      },
    };
  }

  return { createSegmentIndex };
});
