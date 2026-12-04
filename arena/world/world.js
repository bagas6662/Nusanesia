(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? { H: require('./houses.js'), R: require('../core/rng.js'), G: require('../core/geom.js') }
    : { H: root.ArenaHouses, R: root.ArenaRng, G: root.ArenaGeom };
  const api = factory(deps.H, deps.R, deps.G);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaWorld = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, R, G) {
  // A front door needs this much clear ground in front of it. Neighbouring walls must stay this far away.
  const APPROACH = 1.0;

  // Corners of a house footprint, in order around the rectangle.
  function corners(f) {
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([su, sv]) => ({
      x: f.cx + f.ax * f.hw * su + f.bx * f.hh * sv,
      y: f.cy + f.ay * f.hw * su + f.by * f.hh * sv,
    }));
  }

  function project(poly, nx, ny) {
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of poly) {
      const d = v.x * nx + v.y * ny;
      lo = Math.min(lo, d);
      hi = Math.max(hi, d);
    }
    return [lo, hi];
  }

  // Separating-axis test for two convex quadrilaterals. Houses that only touch do not overlap.
  function overlaps(p, q) {
    for (const poly of [p, q]) {
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const nx = b.y - a.y;
        const ny = a.x - b.x;
        const [p0, p1] = project(p, nx, ny);
        const [q0, q1] = project(q, nx, ny);
        if (p1 <= q0 + 1e-9 || q1 <= p0 + 1e-9) return false;
      }
    }
    return true;
  }

  function centroid(poly) {
    return { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
  }

  // The point just outside each front door, and the door's middle. Porch houses have none: they open on the street.
  function approachPoints(house) {
    const out = [];
    for (const d of house.doors) {
      if (!d.rooms.includes('outside')) continue;
      const mid = { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 };
      const room = house.rooms.find((r) => r.id === d.rooms.find((x) => x !== 'outside'));
      const c = centroid(room.poly);
      const dx = mid.x - c.x;
      const dy = mid.y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      out.push({ x: mid.x + (dx / len) * APPROACH, y: mid.y + (dy / len) * APPROACH });
    }
    return out;
  }

  // Corners of a box with centre (x, y), axes (ax, ay) and (bx, by), and half sizes hu and hv.
  function boxPoly(x, y, ax, ay, bx, by, hu, hv) {
    return [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([su, sv]) => ({ x: x + ax * hu * su + bx * hv * sv, y: y + ay * hu * su + by * hv * sv }));
  }

  // Same seed and same layout give the same houses, so a save can rely on the door and container ids.
  // Lots can overlap in the source data. A house that would share ground with an earlier one, or that
  // would stand in the way of an earlier house's front door, is left out.
  function buildWorld(layout, seed) {
    const rng = R.createRng(seed);
    const houses = [];
    const segments = [];
    const footprints = [];
    const approaches = [];
    const solids = [];
    // The game's path grid starts at the layout's corner and has 0.5 m cells.
    const lattice = { minX: layout.bounds.minX, minY: layout.bounds.minY, cell: 0.5 };
    for (const lot of layout.lots) {
      const house = H.buildHouse(lot, rng, layout.roads, lattice);
      if (!house) continue;
      // A house is the outline of each of its parts, so an L or T shape does not block the space in its corner.
      const shapes = house.parts.map((p) => p.poly);
      if (footprints.some((other) => other.some((a) => shapes.some((b) => overlaps(a, b))))) continue;
      const walls = house.walls.filter((s) => s.kind !== 'door');
      const own = approachPoints(house);
      const blocksAnother = own.some((p) => segments.some((s) => G.distToSegment(p, s.a, s.b) < APPROACH));
      const blockedByAnother = approaches.some((q) => walls.some((s) => G.distToSegment(q, s.a, s.b) < APPROACH));
      if (blocksAnother || blockedByAnother) continue;
      footprints.push(shapes);
      approaches.push(...own);
      houses.push(house);
      for (const s of house.walls) segments.push(s);
      const f = house.frame;
      for (const p of house.props) solids.push(boxPoly(p.x, p.y, p.ax, p.ay, p.bx, p.by, p.hu, p.hv));
      for (const c of house.containers) solids.push(boxPoly(c.pos.x, c.pos.y, f.ax, f.ay, f.bx, f.by, c.hu, c.hv));
    }
    return { houses, segments, solids, bounds: layout.bounds };
  }

  return { buildWorld, overlaps, corners, boxPoly };
});
