const { test } = require('node:test');
const assert = require('node:assert');
const { createInventory, addItem, removeItem, countItem, totalWeight } = require('../arena/core/inventory.js');
const { craft } = require('../arena/core/recipes.js');
const { rollLoot } = require('../arena/core/loot.js');
const { createMissions } = require('../arena/core/missions.js');
const { createRng } = require('../arena/core/rng.js');
const itemDefs = require('../data/items.json').items;
const recipes = require('../data/recipes.json');
const loot = require('../data/loot.json');

const fresh = (maxWeight = 15) => createInventory({ maxWeight, items: itemDefs });

test('addItem over the max weight fails and changes nothing', () => {
  const inv = fresh(3);
  assert.strictEqual(addItem(inv, 'papan', 1), true);
  assert.strictEqual(addItem(inv, 'palu', 2), false);
  assert.strictEqual(countItem(inv, 'palu'), 0);
  assert.ok(Math.abs(totalWeight(inv) - 2.0) < 1e-9);
});

test('removeItem more than owned fails and changes nothing', () => {
  const inv = fresh();
  addItem(inv, 'paku', 2);
  assert.strictEqual(removeItem(inv, 'paku', 3), false);
  assert.strictEqual(countItem(inv, 'paku'), 2);
});

test('craft fails without the ingredient and removes nothing', () => {
  const inv = fresh();
  const result = craft(recipes.perban_dari_kaos, inv);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(countItem(inv, 'perban'), 0);
});

test('craft rolls back when the result exceeds the weight limit', () => {
  const inv = fresh(1.5);
  addItem(inv, 'kaos', 1);
  addItem(inv, 'paku', 50);
  const result = craft({ inputs: { kaos: 1 }, outputs: { palu: 1 } }, inv);
  assert.strictEqual(result.ok, false);
  assert.strictEqual(countItem(inv, 'kaos'), 1);
  assert.strictEqual(countItem(inv, 'palu'), 0);
  assert.strictEqual(countItem(inv, 'paku'), 50);
});

test('craft success: kaos 1 becomes perban 2', () => {
  const inv = fresh();
  addItem(inv, 'kaos', 1);
  assert.deepStrictEqual(craft(recipes.perban_dari_kaos, inv), { ok: true });
  assert.strictEqual(countItem(inv, 'kaos'), 0);
  assert.strictEqual(countItem(inv, 'perban'), 2);
});

test('rollLoot is deterministic per seed and quantities stay in min..max', () => {
  const table = {
    rolls: 1,
    entries: [
      { id: 'paku', weight: 1, min: 2, max: 5 },
      { id: 'perban', weight: 1, min: 1, max: 1 },
    ],
  };
  const a = rollLoot(table, createRng(3));
  const b = rollLoot(table, createRng(3));
  assert.deepStrictEqual(a, b);
  for (const { id, qty } of a) {
    const entry = table.entries.find((e) => e.id === id);
    assert.ok(qty >= entry.min && qty <= entry.max, `${id} qty ${qty}`);
  }
});

test('rollLoot on an empty table returns []', () => {
  assert.deepStrictEqual(rollLoot({ entries: [] }, createRng(1)), []);
});

test('missions advance in order and cannot skip a step', () => {
  const m = createMissions();
  const inv = fresh();
  addItem(inv, 'air', 1);
  m.update({ inv, atShelter: false });
  assert.strictEqual(m.current().id, 'cari_bekal');
  m.update({ inv, atShelter: true });
  assert.strictEqual(m.current().id, 'cari_bekal');
  addItem(inv, 'bekal', 1);
  addItem(inv, 'kunci_sedan', 1);
  m.update({ inv, atShelter: false });
  assert.strictEqual(m.current().id, 'kembali_pos');
  m.update({ inv, atShelter: true });
  assert.strictEqual(m.current(), null);
});

test('loot tables and recipes only name known items', () => {
  const known = (id) => Object.prototype.hasOwnProperty.call(itemDefs, id);
  for (const table of Object.values(loot.tables)) {
    for (const e of table.entries) assert.ok(known(e.id), `loot names unknown item ${e.id}`);
  }
  for (const r of Object.values(recipes)) {
    for (const id of [...Object.keys(r.inputs), ...Object.keys(r.outputs)]) {
      assert.ok(known(id), `recipe names unknown item ${id}`);
    }
  }
});
