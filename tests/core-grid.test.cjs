const { test } = require('node:test');
const assert = require('node:assert');
const { createGrid, findPath, nearestWalkable, isBlocked, regionAt } = require('../arena/core/grid.js');

const wallSeg = (x, y0, y1) => ({ a: { x, y: y0 }, b: { x, y: y1 }, kind: 'wall', open: false });
const pointSeg = (x, y) => ({ a: { x, y }, b: { x, y }, kind: 'wall', open: false });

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
