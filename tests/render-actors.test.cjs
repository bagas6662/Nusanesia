const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../three.min.js');
const {
  METRES_PER_PIXEL,
  streetActor,
  animateStreetActor,
  tintActor,
  poseOf,
  fitSprite,
} = require('../arena/render/actors.js');

const SURVIVOR = 'survivor/punk_biker';
const ZOMBIE = 'infected/brute';
const LOOK = { gender: 'male', hair: 'short', accessory: 'none', skin: '#6b4129', hairColor: '#c9a35e' };
// Unit directions on the ground as game (x, y), where game y is the arena's z.
const EAST = [Math.SQRT1_2, -Math.SQRT1_2]; // right on screen
const SOUTH = [Math.SQRT1_2, Math.SQRT1_2]; // towards the camera
const NORTH = [-Math.SQRT1_2, -Math.SQRT1_2];
const WEST = [-Math.SQRT1_2, Math.SQRT1_2];

// Walks a figure in one direction, 5 cm per frame, and returns the pose of its last frame.
function walk(h, [ux, uy], metres) {
  if (!h.last) poseOf(h, { x: 0, y: 0 }, 16);
  const { x, y } = h.last;
  let pose = null;
  for (let i = 1; i <= Math.round(metres / 0.05); i++) {
    pose = poseOf(h, { x: x + ux * 0.05 * i, y: y + uy * 0.05 * i }, 16);
  }
  return pose;
}

test('a figure is one sprite under its root, hidden until its sheet has loaded', () => {
  const scene = new T.Scene();
  const h = streetActor(T, scene, SURVIVOR, LOOK);
  assert.ok(h.sprite.isSprite);
  assert.strictEqual(h.sprite.visible, false);
  assert.ok(h.root.children.includes(h.sprite));
  assert.ok(scene.children.includes(h.root));
});

test('the sprite is sized from its cells, with the feet on the anchor point', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  fitSprite(h, { w: 84, h: 137, pad: 2, pivot: [42, 129] });
  assert.ok(Math.abs(h.sprite.scale.x - 84 * METRES_PER_PIXEL) < 1e-9);
  assert.ok(Math.abs(h.sprite.scale.y - 137 * METRES_PER_PIXEL) < 1e-9);
  assert.strictEqual(h.sprite.center.x, 0.5);
  assert.ok(Math.abs(h.sprite.center.y - (1 - 129 / 137)) < 1e-9);
});

test('a layout with its own metres per pixel is sized with it', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  fitSprite(h, { w: 128, h: 128, pad: 2, pivot: [64, 126], mpp: 0.022 });
  assert.ok(Math.abs(h.sprite.scale.y - 128 * 0.022) < 1e-9);
  assert.ok(Math.abs(h.height - 128 * 0.022) < 1e-9);
  assert.ok(Math.abs(h.sprite.center.y - (1 - 126 / 128)) < 1e-9);
});

test('a figure walking to the right of the screen faces east', () => {
  assert.strictEqual(walk(streetActor(T, new T.Scene(), SURVIVOR, LOOK), EAST, 0.4).dir, 1);
});

test('walking away from the camera faces north, and turning back faces south', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  assert.strictEqual(walk(h, NORTH, 0.4).dir, 2);
  assert.strictEqual(walk(h, SOUTH, 0.4).dir, 0);
});

test('a figure walking to the left of the screen faces west', () => {
  assert.strictEqual(walk(streetActor(T, new T.Scene(), SURVIVOR, LOOK), WEST, 0.4).dir, 3);
});

test('the walk cycle moves through the frames with the distance walked', () => {
  // 0.8 m is about 0.6 of a 1.3 m stride, which is frame 7 of 12.
  assert.strictEqual(walk(streetActor(T, new T.Scene(), SURVIVOR, LOOK), EAST, 0.8).frame, 7);
});

test('the walk cycle uses the frame count of the sheet it shows', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  h.sheet = { layout: { frames: 9 } };
  // 0.8 m is about 0.6 of a cycle, which is frame 5 of 9.
  assert.strictEqual(walk(h, EAST, 0.8).frame, 5);
});

test('a figure that stops comes to rest on frame 0 and keeps its facing', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  assert.strictEqual(walk(h, EAST, 0.8).frame, 7);
  let pose = null;
  for (let i = 0; i < 90; i++) pose = poseOf(h, h.last, 16);
  assert.strictEqual(pose.frame, 0);
  assert.strictEqual(pose.dir, 1);
});

test('a jump of more than a metre in one frame does not move the walk', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  poseOf(h, { x: 0, y: 0 }, 16);
  poseOf(h, { x: 5, y: 0 }, 16);
  assert.strictEqual(h.cycle, 0);
});

test('crouching squashes the figure, and standing up restores it', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  assert.strictEqual(poseOf(h, { x: 0, y: 0, sneaking: true }, 16).squash, 0.8);
  assert.strictEqual(poseOf(h, { x: 0, y: 0 }, 16).squash, 1);
});

test('only zombies stagger when stunned', () => {
  const zombie = streetActor(T, new T.Scene(), ZOMBIE, null);
  const survivor = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  assert.strictEqual(poseOf(zombie, { x: 0, y: 0, stun: 1 }, 16).stunned, true);
  assert.strictEqual(poseOf(survivor, { x: 0, y: 0, stun: 1 }, 16).stunned, false);
});

test('tinting dims the figure, and a stunned figure keeps the tint but loses green and blue', () => {
  const h = streetActor(T, new T.Scene(), ZOMBIE, null);
  tintActor(h, 0x808080);
  assert.ok(h.tint.r < 0.5);
  assert.strictEqual(h.stunTint.r, h.tint.r);
  assert.ok(h.stunTint.g < h.tint.g);
  assert.ok(h.stunTint.b < h.tint.b);
});

test('animating before the sheet has loaded keeps the sprite hidden', () => {
  const h = streetActor(T, new T.Scene(), SURVIVOR, LOOK);
  animateStreetActor(h, { x: 1, y: 2 }, 16, 0);
  assert.strictEqual(h.sprite.visible, false);
  assert.deepStrictEqual(h.root.position.toArray(), [1, 0, 2]);
});
