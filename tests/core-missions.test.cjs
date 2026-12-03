const { test } = require('node:test');
const assert = require('node:assert');
const { createMissions } = require('../arena/core/missions.js');
const { createInventory, addItem } = require('../arena/core/inventory.js');

test('createMissions(1) starts at the second step', () => {
  const m = createMissions(1);
  assert.strictEqual(m.current().id, 'cari_bekal');
});

test('createMissions(3) starts with nothing left to do', () => {
  assert.strictEqual(createMissions(3).current(), null);
});

test('position reports how many steps are done, so a save can restore them', () => {
  const m = createMissions();
  const inv = createInventory({ maxWeight: 15, items: { air: { weight: 0.5 } } });
  assert.strictEqual(m.position(), 0);
  addItem(inv, 'air', 1);
  m.update({ inv, atShelter: false });
  assert.strictEqual(m.position(), 1);
});
