const { test } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { hashAtlas } = require('../tools/hash-atlas.cjs');

const ROOT = path.join(__dirname, '..');

test('Atlas files match baseline', () => {
  assert.deepStrictEqual(hashAtlas(ROOT), require('./atlas-baseline.json'));
});
