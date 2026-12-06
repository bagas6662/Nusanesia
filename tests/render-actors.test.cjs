const { test } = require('node:test');
const assert = require('node:assert');
const T = require('../three.min.js');
const { streetActor, animateStreetActor } = require('../arena/render/actors.js');
const { DEFAULT_LOOK } = require('../ui/profile.js');

const STILL = { x: 0, y: 0, sneaking: false, stun: 0, target: false, memory: 0 };
const LOOK = { skin: '#6b4129', hair: 'long', hairColor: '#c9a35e', jacket: '#2f3f57', accessory: 'none' };

// The colours a figure paints with, as hex strings: the colours a viewer sees.
function paints(scene) {
  const hexes = new Set();
  scene.traverse((o) => {
    if (o.isMesh) hexes.add(o.material.color.getHexString());
  });
  return hexes;
}
const hex = (value) => new T.Color(value).getHexString();

function survivor(look) {
  const scene = new T.Scene();
  streetActor(T, scene, 0, look);
  return paints(scene);
}

test('a figure has two legs, two arms and one root in the scene', () => {
  const scene = new T.Scene();
  const h = streetActor(T, scene, 0, DEFAULT_LOOK);
  assert.strictEqual(h.legs.length, 2);
  assert.strictEqual(h.arms.length, 2);
  assert.ok(scene.children.includes(h.root));
});

test('crouching lowers the hips', () => {
  const scene = new T.Scene();
  const standing = streetActor(T, scene, 0, DEFAULT_LOOK);
  const crouching = streetActor(T, scene, 0, DEFAULT_LOOK);
  for (let i = 0; i < 60; i++) {
    animateStreetActor(standing, STILL, 16, i * 16, false, false);
    animateStreetActor(crouching, { ...STILL, sneaking: true }, 16, i * 16, false, false);
  }
  assert.ok(
    crouching.hips.position.y < standing.hips.position.y - 0.1,
    `${crouching.hips.position.y} vs ${standing.hips.position.y}`,
  );
});

test('the survivor paints the saved skin, jacket and hair colours', () => {
  const colours = survivor(LOOK);
  assert.ok(colours.has(hex(LOOK.skin)), 'skin');
  assert.ok(colours.has(hex(LOOK.jacket)), 'jacket');
  assert.ok(colours.has(hex(LOOK.hairColor)), 'hair');
});

test('every hair style but bald is painted in the saved hair colour', () => {
  for (const hair of ['short', 'tied', 'long']) {
    assert.ok(survivor({ ...LOOK, hair }).has(hex(LOOK.hairColor)), hair);
  }
  assert.ok(!survivor({ ...LOOK, hair: 'bald' }).has(hex(LOOK.hairColor)), 'bald');
});

test('a cap and a mask appear only when chosen', () => {
  assert.ok(!survivor({ ...LOOK, accessory: 'none' }).has(hex('#3b3a33')), 'none has no cap');
  assert.ok(survivor({ ...LOOK, accessory: 'cap' }).has(hex('#3b3a33')), 'cap');
  assert.ok(!survivor({ ...LOOK, accessory: 'none' }).has(hex('#c9bfa6')), 'none has no mask');
  assert.ok(survivor({ ...LOOK, accessory: 'mask' }).has(hex('#c9bfa6')), 'mask');
});

test('zombies keep their own colours and need no look', () => {
  const scene = new T.Scene();
  streetActor(T, scene, 1);
  const colours = paints(scene);
  assert.ok(colours.has(hex('#8a8072')));
  assert.ok(!colours.has(hex(LOOK.jacket)));
});

test('a female survivor has narrower shoulders, a smaller head and wider hips', () => {
  const male = streetActor(T, new T.Scene(), 0, LOOK);
  const female = streetActor(T, new T.Scene(), 0, { ...LOOK, gender: 'female' });
  assert.ok(Math.abs(female.arms[1].shoulder.position.x) < Math.abs(male.arms[1].shoulder.position.x), 'shoulders');
  assert.ok(female.head.scale.x < male.head.scale.x, 'head');
  assert.ok(Math.abs(female.legs[1].hip.position.x) > Math.abs(male.legs[1].hip.position.x), 'hips');
});
