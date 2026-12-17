const { test } = require('node:test');
const assert = require('node:assert');
const G = require('../tools/osm/geo.cjs');

const near = (actual, expected, tol = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} is not ${expected} (±${tol})`);

test('a 0.001 degree step is about 110.6 m north and 110.5 m east near Bandung', () => {
  const at = G.localProjection(-6.9, 107.6);
  const origin = at(-6.9, 107.6);
  const north = at(-6.899, 107.6);
  const east = at(-6.9, 107.601);
  near(origin.x, 0);
  near(origin.y, 0);
  near(north.y, 110.6, 0.5);
  near(east.x, 110.5, 0.5);
  near(north.x, 0);
  near(east.y, 0);
});

test('the shoelace area of a 1000 m square is one square kilometre', () => {
  const square = [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }, { x: 0, y: 1000 }];
  near(G.ringArea(square), 1e6);
  near(G.ringArea([...square, square[0]]), 1e6);
});

test('simplify drops points that lie on a straight line and keeps the ends', () => {
  const line = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: 3, y: 0 }];
  assert.deepStrictEqual(G.simplify(line, 0.01), [{ x: 0, y: 0 }, { x: 3, y: 0 }]);
});

test('simplify keeps a bump taller than the tolerance', () => {
  const bump = [{ x: 0, y: 0 }, { x: 1, y: 0.5 }, { x: 2, y: 0 }];
  assert.strictEqual(G.simplify(bump, 0.1).length, 3);
  assert.strictEqual(G.simplify(bump, 0.6).length, 2);
});

test('pointInRing tells inside from outside', () => {
  const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
  assert.ok(G.pointInRing({ x: 5, y: 5 }, square));
  assert.ok(!G.pointInRing({ x: 15, y: 5 }, square));
});

test('joinRings closes a boundary from shuffled and reversed pieces', () => {
  // The square 1-2-3-4-1, given as four pieces in a muddled order, two of them reversed.
  const pieces = [[3, 4], [2, 1], [2, 3], [4, 1]];
  const { rings, open } = G.joinRings(pieces);
  assert.strictEqual(open.length, 0);
  assert.strictEqual(rings.length, 1);
  const ring = rings[0];
  assert.strictEqual(ring[0], ring[ring.length - 1]);
  assert.deepStrictEqual([...new Set(ring)].sort(), [1, 2, 3, 4]);
});

test('joinRings reports pieces that cannot close as open, so the caller can refuse them', () => {
  const { rings, open } = G.joinRings([[1, 2], [2, 3]]);
  assert.strictEqual(rings.length, 0);
  assert.ok(open.length >= 1);
});

test('joinRings keeps two separate outer rings apart', () => {
  const { rings } = G.joinRings([[1, 2], [2, 3], [3, 1], [7, 8], [8, 9], [9, 7]]);
  assert.strictEqual(rings.length, 2);
});
