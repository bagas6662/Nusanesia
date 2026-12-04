const { test } = require('node:test');
const assert = require('node:assert');
const S = require('../ui/scores.js');

// A stand-in for localStorage: only getItem and setItem, as the scores module uses them.
function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      data.set(k, String(v));
    },
  };
}

test('addScore keeps the longest survivals first and caps the list', () => {
  let list = [];
  for (const seconds of [30, 90, 10, 200, 45]) {
    list = S.addScore(list, { seconds, at: '2026-12-04T10:00:00.000Z' }, 3);
  }
  assert.deepStrictEqual(
    list.map((r) => r.seconds),
    [200, 90, 45],
  );
});

test('addScore ignores entries without a usable time', () => {
  const before = [{ seconds: 5, at: 'x' }];
  assert.deepStrictEqual(S.addScore(before, { seconds: NaN, at: 'x' }), before);
  assert.deepStrictEqual(S.addScore(before, { seconds: -3, at: 'x' }), before);
});

test('loadScores returns an empty list for broken or foreign data', () => {
  assert.deepStrictEqual(S.loadScores(memoryStorage({ [S.KEY]: '{not json' })), []);
  assert.deepStrictEqual(S.loadScores(memoryStorage({ [S.KEY]: '{"a":1}' })), []);
  assert.deepStrictEqual(S.loadScores(memoryStorage()), []);
});

test('loadScores drops records that do not match', () => {
  const raw = JSON.stringify([{ seconds: 12, at: 'ok' }, { seconds: 'x', at: 'bad' }, null]);
  assert.deepStrictEqual(S.loadScores(memoryStorage({ [S.KEY]: raw })), [{ seconds: 12, at: 'ok' }]);
});

test('saved scores come back the same', () => {
  const storage = memoryStorage();
  const list = [{ seconds: 75, at: '2026-12-04T10:00:00.000Z' }];
  S.saveScores(storage, list);
  assert.deepStrictEqual(S.loadScores(storage), list);
});

test('formatDuration shows minutes and seconds, and hours when needed', () => {
  assert.strictEqual(S.formatDuration(0), '00:00');
  assert.strictEqual(S.formatDuration(65), '01:05');
  assert.strictEqual(S.formatDuration(3723), '1:02:03');
});
