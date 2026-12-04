const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { buildTimeline, frameAt, frameRect, sizeFor } = require('../arena/core/fxtiming.js');

const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'vfx', 'blood-splat', 'manifest.json'), 'utf8'));

test('the timeline of blood-splat is 16 frames of 70 ms', () => {
  const t = buildTimeline(manifest.frames);
  assert.strictEqual(t.count, 16);
  assert.ok(Math.abs(t.total - 1.12) < 1e-9, `total ${t.total}`);
  assert.ok(Math.abs(t.starts[1] - 0.07) < 1e-9, `second frame starts at ${t.starts[1]}`);
});

test('frameAt picks the frame for a time and stops on the last frame when not looping', () => {
  const t = buildTimeline(manifest.frames);
  assert.strictEqual(frameAt(t, 0, false), 0);
  assert.strictEqual(frameAt(t, 0.075, false), 1);
  assert.strictEqual(frameAt(t, 1.2, false), 15);
});

test('frameAt wraps around when looping', () => {
  const t = buildTimeline(manifest.frames);
  assert.strictEqual(frameAt(t, 1.125, true), 0);
  assert.strictEqual(frameAt(t, 1.2, true), 1);
});

test('frameRect reads the frame rectangle on the sheet', () => {
  assert.deepStrictEqual(frameRect(manifest.frames[0]), { x: 0, y: 0, w: 128, h: 120 });
});

test('sizeFor scales a frame to a target height in world units', () => {
  const s = sizeFor(manifest.frames[0], 1.2);
  assert.ok(Math.abs(s.h - 1.2) < 1e-9, `h ${s.h}`);
  assert.ok(Math.abs(s.w - (128 / 120) * 1.2) < 1e-9, `w ${s.w}`);
});

test('an empty frame list gives no frame', () => {
  const t = buildTimeline([]);
  assert.strictEqual(frameAt(t, 0, false), -1);
});
