const { test } = require('node:test');
const assert = require('node:assert');
const { createStats, tickStats, eat, drink, bandage, hit } = require('../arena/core/stats.js');
const config = require('../data/stats.json');

const fresh = () => createStats(config);
const idle = { running: false, sneaking: false, resting: false, walking: false };

test('hunger reaches 0 after 6 hours and never goes negative', () => {
  const S = fresh();
  let min = Infinity;
  for (let t = 0; t < 21600; t += 60) {
    // Keeps thirst from killing the character before hunger runs out. Thirst alone is fatal at about 5 hours.
    drink(S, { thirst: 100 });
    tickStats(S, 60, idle);
    min = Math.min(min, S.hunger);
  }
  assert.ok(S.hunger <= 1e-9 && S.hunger >= 0, `hunger ${S.hunger}`);
  assert.ok(min >= 0, `hunger went to ${min}`);
});

test('an hour of idle time drains each need at its data rate', () => {
  const S = fresh();
  tickStats(S, 3600, idle);
  assert.ok(Math.abs(S.hunger - 100 * (1 - 1 / 6)) < 0.01, `hunger ${S.hunger}`);
  assert.ok(Math.abs(S.thirst - 75) < 0.01, `thirst ${S.thirst}`);
  assert.ok(Math.abs(S.fatigue - 100 * (1 - 1 / 16)) < 0.01, `fatigue ${S.fatigue}`);
});

test('review 4: eating at full hunger stays at 100', () => {
  const S = fresh();
  eat(S, { hunger: 35 });
  assert.strictEqual(S.hunger, 100);
});

test('review 4: health at 0 means dead, and a dead character stays dead', () => {
  const S = fresh();
  hit(S, 200, 0);
  assert.strictEqual(S.health, 0);
  assert.strictEqual(S.dead, true);
  eat(S, { hunger: 35 });
  drink(S, { thirst: 40 });
  tickStats(S, 60, idle);
  assert.strictEqual(S.dead, true);
  assert.strictEqual(S.health, 0);
  assert.strictEqual(S.hunger, 100);
});

test('bleeding costs health per second, and bandage stops it', () => {
  const S = fresh();
  hit(S, 10, 15);
  assert.strictEqual(S.health, 90);
  tickStats(S, 10, idle);
  assert.ok(Math.abs(S.health - (90 - config.bleedPerSec * 10)) < 1e-9, `health ${S.health}`);
  assert.ok(Math.abs(S.bleeding - 5) < 1e-9, `bleeding ${S.bleeding}`);
  bandage(S);
  const before = S.health;
  tickStats(S, 10, idle);
  assert.strictEqual(S.health, before);
  assert.strictEqual(S.bleeding, 0);
});

test('stamina drains while running, recovers while walking, and stays within 0..100', () => {
  const S = fresh();
  tickStats(S, 2, { ...idle, running: true });
  assert.ok(Math.abs(S.stamina - (100 - config.drainRun * 2)) < 1e-9, `stamina ${S.stamina}`);
  tickStats(S, 1, { ...idle, walking: true });
  assert.ok(Math.abs(S.stamina - (50 + config.recoverWalk)) < 1e-9, `stamina ${S.stamina}`);
  tickStats(S, 100, { ...idle, running: true });
  assert.strictEqual(S.stamina, 0);
  tickStats(S, 100, { ...idle, walking: true });
  assert.strictEqual(S.stamina, 100);
});
