const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const S = require('../arena/render/sprites.js');
const LPC = require('../arena/render/lpc.js');

// Width and height from the IHDR chunk at the start of a PNG.
function pngSize(file) {
  const fd = fs.openSync(file, 'r');
  const head = Buffer.alloc(24);
  fs.readSync(fd, head, 0, 24, 0);
  fs.closeSync(fd);
  return { width: head.readUInt32BE(16), height: head.readUInt32BE(20) };
}

test('survivors use the LPC key, whatever the look', () => {
  for (const gender of ['male', 'female']) {
    for (const hair of ['short', 'tied', 'long', 'bald']) {
      assert.strictEqual(S.survivorKey({ gender, hair }), 'survivor/lpc');
    }
  }
  assert.strictEqual(S.survivorKey({}), 'survivor/lpc');
});

test('only LPC survivors and LPC zombies have a sheet; the old GegX keys have none', () => {
  assert.strictEqual(S.sheet('survivor/punk_biker'), null);
  assert.strictEqual(S.sheet('infected/brute'), null);
});

test('an infected id always gets the same zombie, and the ids use every zombie', () => {
  assert.strictEqual(S.infectedKey(7), S.infectedKey('7'));
  const used = new Set();
  for (let id = 1; id <= 200; id++) {
    assert.ok(S.ZOMBIE_KEYS.includes(S.infectedKey(id)));
    used.add(S.infectedKey(id));
  }
  assert.strictEqual(used.size, S.ZOMBIE_KEYS.length);
});

test('each zombie wears a look the LPC layers can draw, with its marks inside the cell', () => {
  const index = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'lpc', 'index.json'), 'utf8'));
  const files = new Set(index.layers.map((layer) => layer.file));
  const { w, h } = index.layout;
  for (const key of S.ZOMBIE_KEYS) {
    const zombie = S.zombieOf(key);
    assert.deepStrictEqual(LPC.normalizeLook(zombie.look), zombie.look, key);
    for (const part of LPC.pickLayers(zombie.look)) assert.ok(files.has(part.file), `${key} ${part.file}`);
    for (const [x, y, mw, mh] of zombie.marks) {
      assert.ok(x >= 0 && y >= 0 && x + mw <= w && y + mh <= h, `${key} mark ${x},${y}`);
    }
  }
});

test('only a brute is scaled up, as a whole, and the other zombies keep the survivor size', () => {
  const scales = S.ZOMBIE_KEYS.map((key) => S.zombieOf(key).scale);
  assert.ok(scales.every((scale) => scale === 1 || scale === 1.1));
  assert.ok(scales.includes(1.1));
  assert.strictEqual(S.zombieOf('survivor/lpc'), null);
  assert.strictEqual(S.zombieOf('infected/brute'), null);
});

test('the red X sits on the face from the front and the sides, and not from behind', () => {
  assert.deepStrictEqual(S.crossMarks(58, 2), []);
  const rows = new Map();
  for (const [x, y] of S.crossMarks(58, 0)) rows.set(y, [...(rows.get(y) || []), x]);
  // The two arms of the X mirror each other about the centre of the face (x = 63.5).
  for (const xs of rows.values()) {
    assert.strictEqual(xs.length, 2);
    assert.ok(Math.abs(xs[0] + xs[1] - 124) <= 1, `arms ${xs}`);
  }
  for (const dir of [0, 1, 3]) {
    for (const [x, y, w, h] of S.crossMarks(58, dir)) {
      assert.ok(x >= 0 && y >= 0 && x + w <= 128 && y + h <= 128, `dir ${dir}`);
    }
  }
});

test('blood on the clothes is the same for a seed and direction, and stays in the cell', () => {
  assert.deepStrictEqual(S.spatter(3, 0), S.spatter(3, 0));
  assert.notDeepStrictEqual(S.spatter(3, 0), S.spatter(4, 0));
  for (const [x, y, w, h] of S.spatter(3, 1)) {
    assert.ok(x >= 0 && y >= 0 && x + w <= 128 && y + h <= 128);
  }
});

test('the LPC layers have 9 frames by 4 rows at the pitch their layout says', () => {
  const lpc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'lpc', 'index.json'), 'utf8'));
  const { w, h, pad, frames, dirs } = lpc.layout;
  assert.strictEqual(frames, 9);
  for (const layer of lpc.layers) {
    const { width, height } = pngSize(path.join(__dirname, '..', 'assets', 'lpc', layer.file));
    assert.strictEqual(width, frames * (w + 2 * pad), layer.file);
    assert.strictEqual(height, dirs.length * (h + 2 * pad), layer.file);
  }
});

test('screen directions: right is east, towards the camera is south, away is north, left is west', () => {
  const r = Math.SQRT1_2;
  assert.strictEqual(S.directionOf(S.screenAngle(r, -r)), 1);
  assert.strictEqual(S.directionOf(S.screenAngle(r, r)), 0);
  assert.strictEqual(S.directionOf(S.screenAngle(-r, -r)), 2);
  assert.strictEqual(S.directionOf(S.screenAngle(-r, r)), 3);
});

test('a facing holds for a little past a boundary, then changes', () => {
  assert.strictEqual(S.stickyDirection(1, 0.85), 1);
  assert.strictEqual(S.stickyDirection(1, 1.1), 0);
  assert.strictEqual(S.stickyDirection(0, 0.7), 0);
  assert.strictEqual(S.stickyDirection(undefined, 0.85), 0);
});

test('the frame index wraps every cycle over 12 frames', () => {
  assert.strictEqual(S.frameIndex(0), 0);
  assert.strictEqual(S.frameIndex(0.5), 6);
  assert.strictEqual(S.frameIndex(0.999), 11);
  assert.strictEqual(S.frameIndex(1), 0);
  assert.strictEqual(S.frameIndex(2.25), 3);
  assert.strictEqual(S.frameIndex(-0.25), 9);
});

test('a sheet with 9 frames wraps over 9', () => {
  assert.strictEqual(S.frameIndex(0.5, 9), 4);
  assert.strictEqual(S.frameIndex(0.999, 9), 8);
  assert.strictEqual(S.frameIndex(1, 9), 0);
});

test('the menu bust stays inside its cell', () => {
  const layout = { w: 84, h: 137, pad: 2 };
  for (const head of [[8, 44.7, 6.3], [11, 50.3, 12.7], [10, 41, 10]]) {
    const b = S.portraitBox(head, layout);
    assert.ok(b.x >= 0 && b.y >= 0);
    assert.ok(b.x + b.w <= layout.w && b.y + b.h <= layout.h);
    assert.ok(b.w > 0 && b.h > 0);
  }
});

test('the LPC menu bust fits its cell at every head point', () => {
  const lpc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'lpc', 'index.json'), 'utf8'));
  const { w, h } = lpc.layout;
  for (const body of ['male', 'female']) {
    for (const row of lpc.heads[body]) {
      for (const head of row) {
        const b = S.portraitBox(head, lpc.layout);
        assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= w && b.y + b.h <= h, `${body} ${head}`);
      }
    }
  }
});
