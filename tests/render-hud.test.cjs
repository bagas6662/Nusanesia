const { test } = require('node:test');
const assert = require('node:assert');
const { formatStats } = require('../arena/render/hud.js');

test('formatStats shows thirst, hunger and the objective in the game wording', () => {
  assert.strictEqual(
    formatStats({ hunger: 12.4, thirst: 70.2 }, { distanceMeters: 34.1 }),
    'Haus 70% · Lapar 12% · Tujuan 34 m',
  );
});

test('formatStats keeps 0 and 100 at the edges', () => {
  assert.strictEqual(
    formatStats({ hunger: 0, thirst: 100 }, { distanceMeters: 0 }),
    'Haus 100% · Lapar 0% · Tujuan 0 m',
  );
});
