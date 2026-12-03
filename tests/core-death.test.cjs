const { test } = require('node:test');
const assert = require('node:assert');
const { createStats, hit, deathNotice } = require('../arena/core/stats.js');
const config = require('../data/stats.json');

test('a character who has just died gets the notice once', () => {
  const S = createStats(config);
  hit(S, 200, 0);
  assert.ok(deathNotice(S, false), 'no notice for a death that has not been shown');
  assert.strictEqual(deathNotice(S, true), null, 'the notice repeats after it was shown');
});

test('a living character gets no notice', () => {
  const S = createStats(config);
  assert.strictEqual(deathNotice(S, false), null);
});
