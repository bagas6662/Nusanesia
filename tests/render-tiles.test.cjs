const { test } = require('node:test');
const assert = require('node:assert');
const { create, NAMES } = require('../arena/render/tiles.js');

// A stand-in for the browser canvas: it records each rectangle painted.
function fakeDocument() {
  const calls = [];
  return {
    calls,
    createElement() {
      const g = {
        fillStyle: '',
        fillRect(x, y, w, h) {
          calls.push([x, y, w, h]);
        },
      };
      return { width: 0, height: 0, getContext: () => g };
    },
  };
}

test('every named tile is a 64 pixel square and gets painted', () => {
  const doc = fakeDocument();
  const tiles = create(doc);
  assert.deepStrictEqual(tiles.names, ['rumput', 'aspal', 'genting', 'dinding', 'jendela', 'pintu', 'peti', 'lantai', 'ubin']);
  assert.deepStrictEqual(NAMES, tiles.names);
  for (const name of NAMES) {
    const c = tiles.canvas(name);
    assert.strictEqual(c.width, 64, name);
    assert.strictEqual(c.height, 64, name);
  }
  assert.ok(doc.calls.length > 500, `only ${doc.calls.length} rectangles painted`);
});
