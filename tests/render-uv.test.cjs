const { test } = require('node:test');
const assert = require('node:assert');
const { faceUv } = require('../arena/render/uv.js');

test('a horizontal face maps x and z onto the tile', () => {
  const [u, v] = faceUv([0, 1, 0], [3, 0, 5], { u: 2, v: 4 });
  assert.ok(Math.abs(u - 1.5) < 1e-9 && Math.abs(v - 1.25) < 1e-9, `${u}, ${v}`);
});

test('a wall maps its height onto v', () => {
  const low = faceUv([1, 0, 0], [2, 0.5, 4], { u: 2, v: 2 });
  const high = faceUv([1, 0, 0], [2, 1.5, 4], { u: 2, v: 2 });
  assert.ok(Math.abs(high[1] - low[1] - 0.5) < 1e-9, `${low[1]} -> ${high[1]}`);
});

test('points along one wall keep one texture scale', () => {
  // A wall facing +x runs along z: moving 3 m along z moves u by 3 / tile.u.
  const a = faceUv([1, 0, 0], [2, 1, 4], { u: 2, v: 2 });
  const b = faceUv([1, 0, 0], [2, 1, 7], { u: 2, v: 2 });
  assert.ok(Math.abs(Math.abs(b[0] - a[0]) - 1.5) < 1e-9, `${a[0]} -> ${b[0]}`);
  assert.ok(Math.abs(a[1] - b[1]) < 1e-9);
});
