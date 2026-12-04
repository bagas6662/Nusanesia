const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../three.min.js');
const { streetActor, animateStreetActor } = require('../arena/render/actors.js');

const STILL = { x: 0, y: 0, sneaking: false, stun: 0, target: false, memory: 0 };

test('a figure has two legs, two arms and one root in the scene', () => {
  const scene = new T.Scene();
  const h = streetActor(T, scene, 0);
  assert.strictEqual(h.legs.length, 2);
  assert.strictEqual(h.arms.length, 2);
  assert.ok(scene.children.includes(h.root));
});

test('crouching lowers the hips', () => {
  const scene = new T.Scene();
  const standing = streetActor(T, scene, 0);
  const crouching = streetActor(T, scene, 0);
  for (let i = 0; i < 60; i++) {
    animateStreetActor(standing, STILL, 16, i * 16, false, false);
    animateStreetActor(crouching, { ...STILL, sneaking: true }, 16, i * 16, false, false);
  }
  assert.ok(
    crouching.hips.position.y < standing.hips.position.y - 0.1,
    `${crouching.hips.position.y} vs ${standing.hips.position.y}`,
  );
});
