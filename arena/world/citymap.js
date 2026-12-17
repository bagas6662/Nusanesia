(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaCityMap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // The arena is a square of this half side around the spawn, in metres. A browser cannot hold a whole city.
  const HALF_SIDE = 250;
  // At most this many buildings, the ones nearest the spawn first.
  const MAX_LOTS = 600;
  // The densest part of the city is the cell with the most building centres. Cells are this wide, in metres.
  const CELL = 200;
  // The water depot is about this far from the spawn, along a street.
  const WATER_AT = 120;
  // A street that is not major, or has no name, is this many metres less preferred as the spawn.
  const MAJOR_BONUS = 150;
  const NAME_BONUS = 100;
  const MAJOR = ['trunk', 'primary', 'secondary', 'tertiary'];
  // Metres between the samples taken along a street when looking for the depot.
  const SAMPLE = 5;

  // Entry i of a layer as points in metres. The file stores tenths of a metre.
  function pointsOf(layer, i) {
    const from = i === 0 ? 0 : layer.ends[i - 1];
    const out = [];
    for (let k = from; k < layer.ends[i]; k++) out.push({ x: layer.pts[2 * k] / 10, y: layer.pts[2 * k + 1] / 10 });
    return out;
  }

  // The text an entry carries under one field ('tag' or 'name'), or '' when it has none.
  function textOf(layer, field, i) {
    if (!layer.text) return '';
    const ref = layer.text[field][i];
    return ref ? layer.text.strings[ref - 1] : '';
  }

  function samePoint(a, b) {
    return Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;
  }

  // The centre of the cell with the most building centres. The origin when there are no buildings.
  function densestCentre(buildings) {
    const counts = new Map();
    let best = { x: 0, y: 0 };
    let bestCount = 0;
    for (let i = 0; i < buildings.ends.length; i++) {
      const from = i === 0 ? 0 : buildings.ends[i - 1];
      const to = buildings.ends[i];
      if (to - from < 1) continue;
      let sx = 0;
      let sy = 0;
      for (let k = from; k < to; k++) {
        sx += buildings.pts[2 * k];
        sy += buildings.pts[2 * k + 1];
      }
      const cx = sx / (to - from) / 10;
      const cy = sy / (to - from) / 10;
      const ix = Math.floor(cx / CELL);
      const iy = Math.floor(cy / CELL);
      const key = ix * 1000003 + iy;
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      if (n > bestCount) {
        bestCount = n;
        best = { x: (ix + 0.5) * CELL, y: (iy + 0.5) * CELL };
      }
    }
    return best;
  }

  // The point on a line segment nearest to p.
  function projectOn(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return { x: a.x + t * dx, y: a.y + t * dy };
  }

  // The point on a street nearest to p, with its name. A major street and a named one win when not much farther.
  function nearestOnStreets(roads, p) {
    let best = null;
    for (let i = 0; i < roads.ends.length; i++) {
      const pts = pointsOf(roads, i);
      const name = textOf(roads, 'name', i);
      const major = MAJOR.includes(textOf(roads, 'tag', i));
      const penalty = (major ? 0 : MAJOR_BONUS) + (name ? 0 : NAME_BONUS);
      for (let k = 0; k + 1 < pts.length; k++) {
        const q = projectOn(p, pts[k], pts[k + 1]);
        const score = Math.hypot(q.x - p.x, q.y - p.y) + penalty;
        if (!best || score < best.score) best = { score, x: q.x, y: q.y, name };
      }
    }
    return best;
  }

  // The part of segment a-b inside the box, or null when none of it is inside (Liang-Barsky).
  function clipSegment(a, b, box) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    let t0 = 0;
    let t1 = 1;
    const edges = [
      [-dx, a.x - box.x0],
      [dx, box.x1 - a.x],
      [-dy, a.y - box.y0],
      [dy, box.y1 - a.y],
    ];
    for (const [p, q] of edges) {
      if (p === 0) {
        if (q < 0) return null;
        continue;
      }
      const r = q / p;
      if (p < 0) {
        if (r > t1) return null;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return null;
        if (r < t1) t1 = r;
      }
    }
    return {
      a: { x: a.x + t0 * dx, y: a.y + t0 * dy },
      b: { x: a.x + t1 * dx, y: a.y + t1 * dy },
    };
  }

  // The streets inside the box, cut at its edges. Each piece keeps its name and class.
  function streetsIn(roads, box) {
    const lines = [];
    for (let i = 0; i < roads.ends.length; i++) {
      const pts = pointsOf(roads, i);
      const name = textOf(roads, 'name', i);
      const cls = textOf(roads, 'tag', i);
      let line = null;
      for (let k = 0; k + 1 < pts.length; k++) {
        const piece = clipSegment(pts[k], pts[k + 1], box);
        if (!piece || samePoint(piece.a, piece.b)) {
          line = null;
          continue;
        }
        if (line && samePoint(line.pts[line.pts.length - 1], piece.a)) {
          line.pts.push(piece.b);
        } else {
          line = { name, cls, pts: [piece.a, piece.b] };
          lines.push(line);
        }
      }
    }
    return lines;
  }

  // A building outline in metres, without the point that repeats the first one.
  function ringOf(layer, i) {
    const pts = pointsOf(layer, i);
    if (pts.length > 1 && samePoint(pts[0], pts[pts.length - 1])) pts.pop();
    return pts;
  }

  // The buildings whose centres lie in the window, nearest the spawn first, at most maxLots of them.
  function lotsIn(buildings, spawn, halfSide, maxLots) {
    const near = [];
    for (let i = 0; i < buildings.ends.length; i++) {
      const from = i === 0 ? 0 : buildings.ends[i - 1];
      const to = buildings.ends[i];
      if (to - from < 3) continue;
      let sx = 0;
      let sy = 0;
      for (let k = from; k < to; k++) {
        sx += buildings.pts[2 * k];
        sy += buildings.pts[2 * k + 1];
      }
      const cx = sx / (to - from) / 10;
      const cy = sy / (to - from) / 10;
      if (Math.abs(cx - spawn.x) > halfSide || Math.abs(cy - spawn.y) > halfSide) continue;
      near.push({ i, d: Math.hypot(cx - spawn.x, cy - spawn.y) });
    }
    near.sort((a, b) => a.d - b.d);
    const lots = [];
    for (const { i } of near) {
      if (lots.length === maxLots) break;
      const poly = ringOf(buildings, i);
      if (poly.length >= 3) lots.push({ id: lots.length, name: '', poly });
    }
    return lots;
  }

  // A point on a street about WATER_AT metres from the spawn, for the water depot.
  function waterPoint(streets, spawn) {
    let best = null;
    let bestGap = Infinity;
    for (const line of streets) {
      for (let k = 0; k + 1 < line.pts.length; k++) {
        const a = line.pts[k];
        const b = line.pts[k + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / SAMPLE));
        for (let s = 0; s <= steps; s++) {
          const p = { x: a.x + ((b.x - a.x) * s) / steps, y: a.y + ((b.y - a.y) * s) / steps };
          const gap = Math.abs(Math.hypot(p.x - spawn.x, p.y - spawn.y) - WATER_AT);
          if (gap < bestGap) {
            bestGap = gap;
            best = p;
          }
        }
      }
    }
    return best || { x: spawn.x + WATER_AT, y: spawn.y };
  }

  // The bounds of everything drawn, with a margin. The box is used when nothing is drawn.
  function boundsOf(shapes, box) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const shape of shapes) {
      for (const p of shape) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
    }
    if (minX === Infinity) return { minX: box.x0, minY: box.y0, maxX: box.x1, maxY: box.y1 };
    const margin = 20;
    return { minX: minX - margin, minY: minY - margin, maxX: maxX + margin, maxY: maxY + margin };
  }

  // The arena for one decoded city (arena/core/citybin.js): the streets and buildings in a square around its
  // densest part. The layout has the same shape as arena/world/layout.js, in metres.
  function buildCityLayout(city, options = {}) {
    const halfSide = options.halfSide || HALF_SIDE;
    const maxLots = options.maxLots || MAX_LOTS;
    const roads = city.layers.roads;
    const buildings = city.layers.buildings;
    const centre = densestCentre(buildings);
    const near = nearestOnStreets(roads, centre);
    const spawn = near ? { x: near.x, y: near.y } : centre;
    const street = near && near.name ? near.name : 'Jalan utama';
    const box = { x0: spawn.x - halfSide, x1: spawn.x + halfSide, y0: spawn.y - halfSide, y1: spawn.y + halfSide };
    const streets = streetsIn(roads, box);
    const lots = lotsIn(buildings, spawn, halfSide, maxLots);
    const water = waterPoint(streets, spawn);
    return {
      unitMeters: 1,
      title: street,
      names: { street, shop: 'toko terdekat', shelter: 'Pos Penyintas' },
      roads: streets.map((s) => ({ name: s.name, cls: s.cls || 'local', pts: s.pts })),
      lots,
      background: [],
      spawns: { north: spawn },
      landmarks: { shelter: { x: spawn.x, y: spawn.y }, water, tokoLotId: null },
      bounds: boundsOf([...streets.map((s) => s.pts), ...lots.map((l) => l.poly)], box),
    };
  }

  return { buildCityLayout, densestCentre, clipSegment, HALF_SIDE, MAX_LOTS };
});
