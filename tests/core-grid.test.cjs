const { test } = require('node:test');
const assert = require('node:assert');
const { createGrid, findPath, nearestWalkable, isBlocked, regionAt, pathEnd } = require('../arena/core/grid.js');
const { distToSegment } = require('../arena/core/geom.js');

const wallSeg = (x, y0, y1) => ({ a: { x, y: y0 }, b: { x, y: y1 }, kind: 'wall', open: false });
const pointSeg = (x, y) => ({ a: { x, y }, b: { x, y }, kind: 'wall', open: false });

// Closest approach of the straight walk p to q to the wall, sampled finely.
function legGap(p, q, wall) {
  let best = Infinity;
  for (let k = 0; k <= 200; k++) {
    const t = k / 200;
    best = Math.min(best, distToSegment({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, wall.a, wall.b));
  }
  return best;
}

test('pathEnd: a walk ends at its last point, pointing along the last stretch', () => {
  assert.deepStrictEqual(pathEnd([{ x: 1, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 3 }], { x: 0, y: 0 }), { x: 4, y: 3, dx: 0, dy: 1 });
  assert.deepStrictEqual(pathEnd([{ x: 4, y: 3 }], { x: 4, y: 0 }), { x: 4, y: 3, dx: 0, dy: 1 });
  assert.strictEqual(pathEnd([], { x: 0, y: 0 }), null);
  assert.strictEqual(pathEnd([{ x: 2, y: 2 }], { x: 2, y: 2 }), null);
});

test('open field path ends at the target cell', () => {
  const g = createGrid({ bounds: { minX: -5, minY: -5, maxX: 10, maxY: 5 }, cell: 0.5, segments: [], radius: 0.3 });
  const path = findPath(g, { x: 0, y: 0 }, { x: 5, y: 0 });
  assert.ok(path && path.length > 0, 'no path found');
  const last = path[path.length - 1];
  assert.ok(Math.hypot(last.x - 5, last.y) <= 0.5, `ends at ${last.x},${last.y}`);
});

test('path goes through a gap in the wall', () => {
  const segs = [wallSeg(2, -5, -1), wallSeg(2, 1, 5)];
  const g = createGrid({ bounds: { minX: -5, minY: -5, maxX: 10, maxY: 5 }, cell: 0.5, segments: segs, radius: 0.3 });
  const path = findPath(g, { x: 0, y: 0 }, { x: 4, y: 0 });
  assert.ok(path, 'no path found');
  const pts = [{ x: 0, y: 0 }, ...path];
  let crossY = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    if ((a.x - 2) * (b.x - 2) < 0) crossY = a.y + ((2 - a.x) / (b.x - a.x)) * (b.y - a.y);
  }
  assert.ok(crossY !== null, 'path never crosses the wall line');
  assert.ok(Math.abs(crossY) < 1.0, `crossed the wall at y=${crossY}`);
});

test('no path into an enclosed room returns null', () => {
  const segs = [
    wallSeg(0, 0, 4),
    wallSeg(4, 0, 4),
    { a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, kind: 'wall', open: false },
    { a: { x: 0, y: 4 }, b: { x: 4, y: 4 }, kind: 'wall', open: false },
  ];
  const g = createGrid({ bounds: { minX: -2, minY: -2, maxX: 8, maxY: 8 }, cell: 0.5, segments: segs, radius: 0.3 });
  assert.strictEqual(findPath(g, { x: 2, y: 2 }, { x: 7, y: 7 }), null);
});

test('no corner cutting between two blocked orthogonal cells', () => {
  const g = createGrid({
    bounds: { minX: 0, minY: 0, maxX: 2, maxY: 2 },
    cell: 1,
    segments: [pointSeg(1.5, 0.5), pointSeg(0.5, 1.5)],
    radius: 0.1,
  });
  assert.strictEqual(findPath(g, { x: 0.5, y: 0.5 }, { x: 1.5, y: 1.5 }), null);
});

test('review 1: a target inside a wall goes to the nearest walkable point', () => {
  const g = createGrid({
    bounds: { minX: -5, minY: -5, maxX: 10, maxY: 5 },
    cell: 0.5,
    segments: [wallSeg(2, -5, 1)],
    radius: 0.3,
  });
  assert.strictEqual(isBlocked(g, { x: 2, y: 0 }), true);
  const snap = nearestWalkable(g, { x: 2, y: 0 });
  assert.ok(snap, 'no walkable point found');
  assert.ok(Math.hypot(snap.x - 2, snap.y) <= 1.0, `snap too far: ${snap.x},${snap.y}`);
  assert.strictEqual(isBlocked(g, snap), false);
  const path = findPath(g, { x: 0, y: 0 }, snap);
  assert.ok(path && path.length > 0, 'no path to the snapped point');
  for (const p of path) assert.strictEqual(isBlocked(g, p), false, `path enters a blocked cell at ${p.x},${p.y}`);
});

test('600x1000 grid path under 500 ms', () => {
  const g = createGrid({ bounds: { minX: 0, minY: 0, maxX: 300, maxY: 500 }, cell: 0.5, segments: [], radius: 0.3 });
  const t0 = Date.now();
  const path = findPath(g, { x: 0.25, y: 0.25 }, { x: 299.75, y: 499.75 });
  const ms = Date.now() - t0;
  assert.ok(path, 'no path found');
  assert.ok(ms < 500, `took ${ms} ms`);
});

test('a closed wall splits the walkable cells into two regions', () => {
  const g = createGrid({ bounds: { minX: -5, minY: -5, maxX: 10, maxY: 5 }, cell: 0.5, segments: [wallSeg(2, -5, 5)], radius: 0.3 });
  const west = regionAt(g, { x: 0, y: 0 });
  const east = regionAt(g, { x: 4, y: 0 });
  assert.ok(west >= 0 && east >= 0, 'a free point has no region');
  assert.notStrictEqual(west, east);
});

test('two free spots share a region exactly when a path joins them', () => {
  const pts = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: -3, y: 3 }, { x: 6, y: -3 }];
  const walls = [wallSeg(2, -5, -1), wallSeg(2, 1, 5)];
  const door = { a: { x: 2, y: -1 }, b: { x: 2, y: 1 }, kind: 'door', open: false };
  const bounds = { minX: -5, minY: -5, maxX: 10, maxY: 5 };
  const grids = [
    ['shut', createGrid({ bounds, cell: 0.5, segments: [...walls, door], radius: 0.3 })],
    ['open', createGrid({ bounds, cell: 0.5, segments: [...walls, { ...door, open: true }], radius: 0.3 })],
  ];
  for (const [name, g] of grids) {
    for (const a of pts) {
      for (const b of pts) {
        const same = regionAt(g, a) === regionAt(g, b);
        const joined = findPath(g, a, nearestWalkable(g, b)) !== null;
        assert.strictEqual(same, joined, `${name} door: ${a.x},${a.y} to ${b.x},${b.y}`);
      }
    }
  }
});

test('a window is a wall while shut, and a way through once open', () => {
  const walls = [wallSeg(2, -5, -1), wallSeg(2, 1, 5)];
  const win = { a: { x: 2, y: -1 }, b: { x: 2, y: 1 }, kind: 'window', windowId: 'w0', open: false };
  const bounds = { minX: -5, minY: -5, maxX: 10, maxY: 5 };
  const shut = createGrid({ bounds, cell: 0.5, segments: [...walls, win], radius: 0.3 });
  const open = createGrid({ bounds, cell: 0.5, segments: [...walls, { ...win, open: true }], radius: 0.3 });
  const west = { x: 0, y: 0 };
  const east = { x: 4, y: 0 };
  assert.notStrictEqual(regionAt(shut, west), regionAt(shut, east), 'a shut window joins the two sides');
  assert.strictEqual(regionAt(open, west), regionAt(open, east), 'an open window does not join the two sides');
});

// The wall ends at (0, 0). The straight line between the lattice points (0.25, 0.75) and (0.25, -0.75) passes it
// 0.25 away, closer than the radius, so the walk must go round through x = 0.75.
test('a path never brushes a wall end: every leg keeps the radius clear of the wall', () => {
  const wall = { a: { x: -3, y: 0 }, b: { x: 0, y: 0 }, kind: 'wall', open: false };
  const g = createGrid({ bounds: { minX: -4, minY: -2, maxX: 2, maxY: 2 }, cell: 0.5, segments: [wall], radius: 0.3 });
  const from = { x: 0.25, y: 0.75 };
  const path = findPath(g, from, { x: 0.25, y: -0.75 });
  assert.ok(path && path.length > 0, 'no path around the wall end');
  let prev = from;
  for (const p of path) {
    const gap = legGap(prev, p, wall);
    assert.ok(gap >= 0.3 - 1e-6, `leg ${prev.x},${prev.y} to ${p.x},${p.y} passes ${gap.toFixed(3)} m from the wall`);
    prev = p;
  }
});

test('paths from spots around a wall end keep every leg clear of it', () => {
  const wall = { a: { x: -3, y: 0 }, b: { x: 0, y: 0 }, kind: 'wall', open: false };
  const g = createGrid({ bounds: { minX: -4, minY: -2, maxX: 2, maxY: 2 }, cell: 0.5, segments: [wall], radius: 0.3 });
  const goals = [{ x: 0.25, y: -0.75 }, { x: 1.25, y: -1.25 }, { x: -0.75, y: -0.75 }];
  let checked = 0;
  for (let x = -0.4; x <= 0.61; x += 0.1) {
    for (let y = -0.4; y <= 0.61; y += 0.1) {
      const from = { x, y };
      if (distToSegment(from, wall.a, wall.b) < 0.3) continue;
      for (const to of goals) {
        const path = findPath(g, from, to);
        if (!path) continue;
        checked++;
        let prev = from;
        for (const p of path) {
          const gap = legGap(prev, p, wall);
          assert.ok(gap >= 0.3 - 1e-6, `from ${x.toFixed(1)},${y.toFixed(1)}: leg to ${p.x},${p.y} passes ${gap.toFixed(3)} m from the wall`);
          prev = p;
        }
      }
    }
  }
  assert.ok(checked > 50, `only ${checked} routes were checked`);
});

// A goal in the same region as a point is always routed from it, also by a wall end where the point's own cell is blocked.
test('a goal in the same region as a point is always routed from it, also by a wall end', () => {
  const wall = { a: { x: -3, y: 0 }, b: { x: 0, y: 0 }, kind: 'wall', open: false };
  const g = createGrid({ bounds: { minX: -4, minY: -2, maxX: 2, maxY: 2 }, cell: 0.5, segments: [wall], radius: 0.3 });
  let checked = 0;
  for (let x = -0.6; x <= 0.61; x += 0.1) {
    for (let y = -0.6; y <= 0.61; y += 0.1) {
      const from = { x, y };
      if (distToSegment(from, wall.a, wall.b) < 0.3) continue;
      const here = regionAt(g, from);
      for (let idx = 0; idx < g.cols * g.rows; idx++) {
        if (here < 0 || g.blocked[idx] || g.region[idx] !== here) continue;
        const to = { x: g.minX + ((idx % g.cols) + 0.5) * g.cell, y: g.minY + (Math.floor(idx / g.cols) + 0.5) * g.cell };
        checked++;
        assert.ok(findPath(g, from, to) !== null, `from ${x.toFixed(1)},${y.toFixed(1)} has no route to ${to.x},${to.y}`);
      }
    }
  }
  assert.ok(checked > 1000, `only ${checked} pairs were checked`);
});
