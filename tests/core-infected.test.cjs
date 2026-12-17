const { test } = require('node:test');
const assert = require('node:assert');
const { createInfected, updateInfected, rollTraits } = require('../arena/core/infected.js');
const { createRng } = require('../arena/core/rng.js');
const cfg = require('../data/stats.json').infected;

const wall = (x, y0, y1) => ({ a: { x, y: y0 }, b: { x, y: y1 }, kind: 'wall', open: false });
const P = (x, y, extra = {}) => ({ pos: { x, y }, noise: 0, hidden: false, ...extra });
const step = (I, dt, player, segments = [], rng = createRng(1)) =>
  updateInfected(I, dt, { player, segments, rng, config: cfg });

test('sees the player in its cone with a clear line', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 0.1, P(5, 0));
  assert.strictEqual(I.state, 'chase');
});

test('chases at its speed toward a visible player', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 1, P(5, 0));
  assert.ok(Math.abs(I.pos.x - cfg.speed) < 1e-9, `moved to x=${I.pos.x}`);
  assert.ok(Math.abs(I.pos.y) < 1e-9);
});

test('does not see through a closed wall', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 0.1, P(5, 0), [wall(2, -5, 5)]);
  assert.strictEqual(I.state, 'wander');
});

test('a player outside the cone is not seen', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 0.1, P(-3, 0));
  assert.strictEqual(I.state, 'wander');
});

test('hears a noise inside its radius and goes to the alert point', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 0.1, P(-6, 0, { noise: 8 }));
  assert.strictEqual(I.state, 'alert');
  assert.deepStrictEqual(I.alertPos, { x: -6, y: 0 });
});

test('loses track after loseAfter seconds out of sight', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  step(I, 0.1, P(5, 0));
  assert.strictEqual(I.state, 'chase');
  for (let t = 0; t < 5; t += 0.5) step(I, 0.5, P(5, 0, { hidden: true }));
  assert.strictEqual(I.state, 'chase');
  for (let t = 0; t < 2; t += 0.5) step(I, 0.5, P(5, 0, { hidden: true }));
  assert.strictEqual(I.state, 'wander');
});

test('attacks once per cooldown while in range', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  const flags = [];
  for (let i = 0; i < 14; i++) {
    step(I, 0.1, P(0.5, 0));
    flags.push(I.attackReady);
  }
  assert.strictEqual(flags[0], true);
  assert.ok(flags.slice(1, 12).every((f) => f === false), `early repeat: ${flags}`);
  assert.ok(flags.slice(12).some((f) => f === true), 'no attack after the cooldown');
});

test('a stunned infected neither moves nor attacks', () => {
  const I = createInfected('z1', { x: 0, y: 0 });
  I.stun = 1;
  step(I, 0.5, P(0.5, 0));
  assert.deepStrictEqual(I.pos, { x: 0, y: 0 });
  assert.strictEqual(I.attackReady, false);
  assert.strictEqual(I.stun, 0.5);
});

test('rollTraits: most zombies shamble, and about one in eight sprints', () => {
  const rng = createRng(7);
  const paces = Array.from({ length: 2000 }, () => rollTraits(rng).pace);
  const sprinters = paces.filter((p) => p >= 1.5).length;
  assert.ok(sprinters > 180 && sprinters < 320, `sprinters: ${sprinters}`);
  assert.ok(paces.every((p) => p >= 0.75 && p < 1.8), 'pace out of range');
});
