(function (root, factory) {
  const geom = typeof module === 'object' && module.exports ? require('./geom.js') : root.ArenaGeom;
  const api = factory(geom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaCollide = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  // A closed segment blocks a circle of this radius when its centre comes within radius of it.
  function blockedBy(p, radius, segments) {
    for (const s of segments) {
      if (!s.open && G.distToSegment(p, s.a, s.b) < radius) return true;
    }
    return false;
  }

  // Moves along one axis as far as allowed. Bisection finds the exact contact point.
  function slideAxis(pos, dx, dy, radius, segments) {
    const target = { x: pos.x + dx, y: pos.y + dy };
    if (!blockedBy(target, radius, segments)) return { p: target, blocked: false };
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (blockedBy({ x: pos.x + dx * mid, y: pos.y + dy * mid }, radius, segments)) hi = mid;
      else lo = mid;
    }
    return { p: { x: pos.x + dx * lo, y: pos.y + dy * lo }, blocked: true };
  }

  // Substeps of at most radius/2 keep a thin wall from being skipped in one step.
  function moveAndSlide(pos, delta, radius, segments) {
    const len = Math.max(Math.abs(delta.x), Math.abs(delta.y));
    const steps = Math.max(1, Math.ceil(len / (radius * 0.5)));
    const sx = delta.x / steps;
    const sy = delta.y / steps;
    let p = { x: pos.x, y: pos.y };
    const blocked = { x: false, y: false };
    for (let i = 0; i < steps; i++) {
      const rx = slideAxis(p, sx, 0, radius, segments);
      p = rx.p;
      if (rx.blocked) blocked.x = true;
      const ry = slideAxis(p, 0, sy, radius, segments);
      p = ry.p;
      if (ry.blocked) blocked.y = true;
    }
    return { x: p.x, y: p.y, blocked };
  }

  // Pushes the centre out of any closed segment it overlaps. The push follows the segment normal,
  // or the direction toward prefer when the centre sits exactly on the segment.
  function pushOutOfSegments(pos, radius, segments, prefer) {
    let p = { x: pos.x, y: pos.y };
    for (let iter = 0; iter < 3; iter++) {
      for (const s of segments) {
        if (s.open) continue;
        const c = G.closestPointOnSegment(p, s.a, s.b);
        let dx = p.x - c.x;
        let dy = p.y - c.y;
        let d = Math.hypot(dx, dy);
        if (d >= radius) continue;
        if (d < 1e-9) {
          dx = prefer.x - c.x;
          dy = prefer.y - c.y;
          d = Math.hypot(dx, dy);
          if (d < 1e-9) {
            dx = 1;
            dy = 0;
            d = 1;
          }
        }
        p = { x: c.x + (dx / d) * radius, y: c.y + (dy / d) * radius };
      }
    }
    return p;
  }

  return { moveAndSlide, pushOutOfSegments };
});
