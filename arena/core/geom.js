(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaGeom = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function closestPointOnSegment(p, a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return { x: a.x, y: a.y };
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    return { x: a.x + dx * t, y: a.y + dy * t };
  }

  function distToSegment(p, a, b) {
    const c = closestPointOnSegment(p, a, b);
    return Math.hypot(p.x - c.x, p.y - c.y);
  }

  function orient(p, q, r) {
    return Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  }

  // Proper crossing only. Parallel and collinear pairs return false.
  function segmentsIntersect(a, b, c, d) {
    const o1 = orient(a, b, c);
    const o2 = orient(a, b, d);
    if (o1 === 0 && o2 === 0) return false;
    const o3 = orient(c, d, a);
    const o4 = orient(c, d, b);
    return o1 !== o2 && o3 !== o4;
  }

  // Ray casting.
  function pointInPolygon(p, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function polygonArea(poly) {
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return Math.abs(sum) / 2;
  }

  // Rectangle aligned with the polygon's longest edge.
  function orientedBox(poly) {
    let best = 0;
    let bestLen = -1;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > bestLen) {
        bestLen = len;
        best = i;
      }
    }
    const a = poly[best];
    const b = poly[(best + 1) % poly.length];
    const ux = (b.x - a.x) / bestLen;
    const uy = (b.y - a.y) / bestLen;
    const vx = -uy;
    const vy = ux;
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const p of poly) {
      const pu = p.x * ux + p.y * uy;
      const pv = p.x * vx + p.y * vy;
      minU = Math.min(minU, pu);
      maxU = Math.max(maxU, pu);
      minV = Math.min(minV, pv);
      maxV = Math.max(maxV, pv);
    }
    const cu = (minU + maxU) / 2;
    const cv = (minV + maxV) / 2;
    return {
      cx: cu * ux + cv * vx,
      cy: cu * uy + cv * vy,
      ux,
      uy,
      hw: (maxU - minU) / 2,
      hh: (maxV - minV) / 2,
    };
  }

  return { closestPointOnSegment, distToSegment, segmentsIntersect, pointInPolygon, polygonArea, orientedBox };
});
