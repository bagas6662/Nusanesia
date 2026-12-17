const { test } = require('node:test');
const assert = require('node:assert');
const { SAVE_KEY, serialize, parseSave } = require('../arena/core/save.js');

const state = {
  player: { x: 214, y: 79, facing: 0.5 },
  stats: { hunger: 80, thirst: 60, fatigue: 90, health: 100, stamina: 100, bleeding: 0, dead: false },
  inventory: [['bekal', 2], ['air', 1]],
  openDoors: ['41-d0'],
  barricades: [],
  searched: ['41-c0'],
  missionIndex: 1,
};

test('the save key is the agreed one', () => {
  assert.strictEqual(SAVE_KEY, 'nusa.pz.v1');
});

test('serialize then parse roundtrips the state', () => {
  const r = parseSave(serialize(state));
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.state, { v: 1, ...state });
});

test('review 5: corrupt text gives ok false', () => {
  const r = parseSave('{rusak');
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.reason, 'rusak');
});

test('review 5: null or empty text gives ok false', () => {
  assert.strictEqual(parseSave(null).ok, false);
  assert.strictEqual(parseSave('').ok, false);
});

test('a save with the wrong shape gives ok false', () => {
  assert.strictEqual(parseSave(JSON.stringify({ v: 2 })).ok, false);
  assert.strictEqual(parseSave(JSON.stringify({ v: 1, player: 'x' })).ok, false);
});

test('a save with bad values gives ok false, so the game never starts from NaN', () => {
  const bad = [
    { ...state, stats: { ...state.stats, hunger: 'x' } },
    { ...state, stats: { ...state.stats, health: null } },
    { ...state, player: { x: NaN, y: 1, facing: 0 } },
    { ...state, inventory: [['bekal', -1]] },
    { ...state, inventory: [['bekal']] },
    { ...state, inventory: [[42, 1]] },
    { ...state, openDoors: 'x' },
    { ...state, missionIndex: 9 },
  ];
  for (const s of bad) {
    assert.strictEqual(parseSave(JSON.stringify({ v: 1, ...s })).ok, false, JSON.stringify(s).slice(0, 80));
  }
});

test('the city is optional, so a save from before the map still loads', () => {
  assert.strictEqual(parseSave(serialize(state)).ok, true);
  assert.strictEqual(parseSave(serialize({ ...state, province: '32', city: 'Kota Bandung' })).ok, true);
});

test('a city or province that is not text gives ok false', () => {
  assert.strictEqual(parseSave(JSON.stringify({ v: 1, ...state, city: 7 })).ok, false);
  assert.strictEqual(parseSave(JSON.stringify({ v: 1, ...state, province: null })).ok, false);
});
