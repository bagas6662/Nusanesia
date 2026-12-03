const { test } = require('node:test');
const assert = require('node:assert');
const C = require('../arena/core/collide.js');

const near = (a, b, eps = 1e-3) => Math.abs(a - b) <= eps;
const wall = [{ a: { x: 1, y: -5 }, b: { x: 1, y: 5 }, kind: 'wall', open: false }];

test('stops at wall', () => {
  const r = C.moveAndSlide({ x: 0, y: 0 }, { x: 2, y: 0 }, 0.3, wall);
  assert.ok(near(r.x, 0.7), `x was ${r.x}`);
  assert.strictEqual(r.blocked.x, true);
});

test('slides along wall', () => {
  const r = C.moveAndSlide({ x: 0, y: 0 }, { x: 1, y: 1 }, 0.3, wall);
  assert.ok(near(r.x, 0.7), `x was ${r.x}`);
  assert.ok(near(r.y, 1), `y was ${r.y}`);
});

test('open door passes', () => {
  const door = [{ a: { x: 1, y: -5 }, b: { x: 1, y: 5 }, kind: 'door', open: true }];
  const r = C.moveAndSlide({ x: 0, y: 0 }, { x: 2, y: 0 }, 0.3, door);
  assert.ok(near(r.x, 2), `x was ${r.x}`);
});

test('no tunneling in small steps', () => {
  let p = { x: 0, y: 0 };
  for (let i = 0; i < 60; i++) {
    p = C.moveAndSlide(p, { x: 0.1, y: 0 }, 0.3, wall);
    assert.ok(p.x <= 0.7 + 1e-6, `step ${i} crossed the wall at x=${p.x}`);
  }
});

test('review 2: closed door in a doorway pushes back to the side the player came from', () => {
  const door = [{ a: { x: 1, y: -0.5 }, b: { x: 1, y: 0.5 }, kind: 'door', open: false }];
  const p = C.pushOutOfSegments({ x: 1, y: 0 }, 0.3, door, { x: 0, y: 0 });
  assert.ok(Math.abs(p.x - 1) >= 0.3 - 1e-9, `x was ${p.x}`);
  assert.ok(p.x < 1, `pushed to the wrong side: x=${p.x}`);
});
