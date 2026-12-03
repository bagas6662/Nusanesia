const { test } = require('node:test');
const assert = require('node:assert');
const { createRng } = require('../arena/core/rng.js');
const G = require('../arena/core/geom.js');

test('rng deterministic and in [0,1)', () => {
  const a = createRng(7);
  const b = createRng(7);
  for (let i = 0; i < 1000; i++) {
    const x = a();
    assert.strictEqual(x, b());
    assert.ok(x >= 0 && x < 1, `value ${x} out of range`);
  }
});

test('closest point clamps to segment ends', () => {
  assert.deepStrictEqual(G.closestPointOnSegment({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 4, y: 0 }), { x: 4, y: 0 });
  assert.deepStrictEqual(G.closestPointOnSegment({ x: -3, y: 1 }, { x: 0, y: 0 }, { x: 4, y: 0 }), { x: 0, y: 0 });
});

test('distToSegment is the perpendicular distance inside the segment', () => {
  assert.strictEqual(G.distToSegment({ x: 2, y: 3 }, { x: 0, y: 0 }, { x: 4, y: 0 }), 3);
});

test('segmentsIntersect detects a crossing and ignores parallel segments', () => {
  assert.strictEqual(G.segmentsIntersect({ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }, { x: 2, y: 0 }), true);
  assert.strictEqual(G.segmentsIntersect({ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 0, y: 1 }, { x: 2, y: 1 }), false);
});

test('pointInPolygon on a 2x2 square', () => {
  const square = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];
  assert.strictEqual(G.pointInPolygon({ x: 1, y: 1 }, square), true);
  assert.strictEqual(G.pointInPolygon({ x: 3, y: 1 }, square), false);
});

test('polygonArea of a 2x2 square is 4', () => {
  assert.strictEqual(G.polygonArea([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }]), 4);
});

test('orientedBox of a 4x2 rectangle has half-sizes 2 and 1', () => {
  const rect = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 0, y: 2 }];
  const box = G.orientedBox(rect);
  assert.strictEqual(box.hw, 2);
  assert.strictEqual(box.hh, 1);
  assert.strictEqual(Math.abs(box.ux), 1);
  assert.ok(Math.abs(box.cx - 2) < 1e-9 && Math.abs(box.cy - 1) < 1e-9);
});
