const { test } = require('node:test');
const assert = require('node:assert');
const I = require('../arena/core/inventory.js');
const S = require('../arena/core/save.js');
const P = require('../ui/profile.js');
const items = require('../data/items.json').items;
const loot = require('../data/loot.json');

const clothes = Object.keys(items).filter((id) => items[id].top);

test('each top the menu offers has exactly one clothing item', () => {
  assert.deepStrictEqual(clothes.map((id) => items[id].top).sort(), [...P.TOPS].sort());
});

test('every top weighs the same, so wearing one always fits once the other comes off', () => {
  for (const id of clothes) assert.strictEqual(items[id].weight, items[clothes[0]].weight, id);
});

test('every top can be found in a container', () => {
  const found = new Set(Object.values(loot.tables).flatMap((table) => table.entries.map((e) => e.id)));
  for (const id of clothes) assert.ok(found.has(id), id);
});

test('exchange takes one item and puts another in its place', () => {
  const inv = I.createInventory({ maxWeight: 1, items });
  I.addItem(inv, 'baju_polo', 1);
  assert.strictEqual(I.exchange(inv, 'baju_polo', 'baju_kulit'), true);
  assert.strictEqual(I.countItem(inv, 'baju_polo'), 0);
  assert.strictEqual(I.countItem(inv, 'baju_kulit'), 1);
  assert.strictEqual(I.exchange(inv, 'baju_kulit', null), true);
  assert.strictEqual(I.countItem(inv, 'baju_kulit'), 0);
});

test('a refused exchange changes nothing, so the item taken is never lost', () => {
  const heavy = { a: { weight: 0.5 }, b: { weight: 1 }, c: { weight: 0.5 } };
  const inv = I.createInventory({ maxWeight: 1, items: heavy });
  I.addItem(inv, 'a', 1);
  I.addItem(inv, 'c', 1);
  assert.strictEqual(I.exchange(inv, 'a', 'b'), false);
  assert.strictEqual(I.countItem(inv, 'a'), 1);
  assert.strictEqual(I.countItem(inv, 'b'), 0);
  assert.strictEqual(I.exchange(inv, 'b', 'a'), false);
});

test('a save keeps the top being worn, and refuses a top that is not text', () => {
  const life = {
    player: { x: 1, y: 2 },
    stats: { hunger: 50, thirst: 50, fatigue: 0, health: 100, stamina: 100, bleeding: 0, dead: false },
    inventory: [],
  };
  const read = (extra) => S.parseSave(S.serialize({ ...life, ...extra }));
  assert.strictEqual(read({ worn: 'baju_polo' }).state.worn, 'baju_polo');
  assert.strictEqual(read({ worn: null }).ok, true);
  assert.strictEqual(read({}).ok, true);
  assert.strictEqual(read({ worn: 4 }).ok, false);
});
