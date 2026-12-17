// Plane geometry for the OSM pipeline. Positions are local metres: x east, y north.

// Metres per degree at lat0 and lon0 (WGS84 series). Accurate to about 0.1 % across a city.
function localProjection(lat0, lon0) {
  const phi = (lat0 * Math.PI) / 180;
  const mPerLat = 111132.92 - 559.82 * Math.cos(2 * phi) + 1.175 * Math.cos(4 * phi);
  const mPerLon = 111412.84 * Math.cos(phi) - 93.5 * Math.cos(3 * phi);
  return (lat, lon) => ({ x: (lon - lon0) * mPerLon, y: (lat - lat0) * mPerLat });
}

// Shoelace area of a closed or open ring, in square metres.
function ringArea(ring) {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    sum += (ring[j].x + ring[i].x) * (ring[j].y - ring[i].y);
  }
  return Math.abs(sum) / 2;
}

function bboxOf(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(a.x + t * dx - p.x, a.y + t * dy - p.y);
}

// Douglas-Peucker, iterative. Keeps both ends. A closed ring (same first and last point) works too.
function simplify(points, tolerance) {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = distToSegment(points[i], points[a], points[b]);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at !== -1 && worst > tolerance) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

// Even-odd ray test. The point is {x, y}, the ring an array of {x, y}.
function pointInRing(p, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i];
    const b = ring[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// Joins way segments (arrays of node ids) into closed rings, matching ends by node id.
// Returns { rings, open }. An open chain is a boundary that is missing a piece, for example at the edge of an extract.
function joinRings(ways) {
  const pool = ways.filter((w) => w.length > 1).map((w) => w.slice());
  const rings = [];
  const open = [];
  while (pool.length) {
    const ring = pool.pop();
    let grew = true;
    while (grew && ring[0] !== ring[ring.length - 1]) {
      grew = false;
      for (let i = 0; i < pool.length && !grew; i++) {
        const seg = pool[i];
        const last = ring[ring.length - 1];
        if (seg[0] === last) {
          for (let k = 1; k < seg.length; k++) ring.push(seg[k]);
        } else if (seg[seg.length - 1] === last) {
          for (let k = seg.length - 2; k >= 0; k--) ring.push(seg[k]);
        } else {
          continue;
        }
        pool.splice(i, 1);
        grew = true;
      }
    }
    if (ring.length > 3 && ring[0] === ring[ring.length - 1]) rings.push(ring);
    else open.push(ring);
  }
  return { rings, open };
}

module.exports = { localProjection, ringArea, bboxOf, simplify, pointInRing, joinRings };
