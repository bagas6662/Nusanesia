const { test } = require('node:test');
const assert = require('node:assert');
const { createSegmentIndex } = require('../arena/core/spatial.js');
const { createRng } = require('../arena/core/rng.js');

function randomSegments(n, rng) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = rng() * 400 - 100;
    const y = rng() * 600 - 100;
    const dx = (rng() - 0.5) * 8;
    const dy = (rng() - 0.5) * 8;
    out.push({ a: { x, y }, b: { x: x + dx, y: y + dy }, kind: 'wall', open: false });
  }
  return out;
}

const touchesSquare = (s, p, r) =>
  Math.max(s.a.x, s.b.x) >= p.x - r &&
  Math.min(s.a.x, s.b.x) <= p.x + r &&
  Math.max(s.a.y, s.b.y) >= p.y - r &&
  Math.min(s.a.y, s.b.y) <= p.y + r;

test('near returns every segment whose box touches the query square', () => {
  const rng = createRng(5);
  const segs = randomSegments(500, rng);
  const index = createSegmentIndex(segs, 10);
  for (let q = 0; q < 200; q++) {
    const p = { x: rng() * 400 - 100, y: rng() * 600 - 100 };
    const r = 1 + rng() * 15;
    const got = new Set(index.near(p, r));
    for (const s of segs) {
      if (touchesSquare(s, p, r)) assert.ok(got.has(s), `missed a segment near ${p.x},${p.y}`);
    }
  }
});

test('near returns each segment at most once', () => {
  const segs = randomSegments(200, createRng(9));
  const index = createSegmentIndex(segs, 10);
  const list = index.near({ x: 0, y: 0 }, 50);
  assert.strictEqual(new Set(list).size, list.length);
});

test('1000 queries over 15,000 segments stay fast', () => {
  const segs = randomSegments(15000, createRng(3));
  const index = createSegmentIndex(segs, 4);
  const t0 = Date.now();
  let hits = 0;
  for (let q = 0; q < 1000; q++) hits += index.near({ x: (q * 7) % 300, y: (q * 13) % 500 }, 4).length;
  const ms = Date.now() - t0;
  assert.ok(ms < 200, `took ${ms} ms for 1000 queries (${hits} hits)`);
});
