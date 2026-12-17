const { test } = require('node:test');
const assert = require('node:assert');
const { formatStats, createHud } = require('../arena/render/hud.js');
const I = require('../arena/core/inventory.js');
const items = require('../data/items.json').items;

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

// Stands in for the page: elements keep their children and their text.
function fakePage() {
  const byId = new Map();
  const element = () => ({
    textContent: '',
    className: '',
    children: [],
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
  });
  return {
    createElement: element,
    getElementById(id) {
      if (!byId.has(id)) byId.set(id, element());
      return byId.get(id);
    },
  };
}

test('the bag shows each item with its picture, name and count, and dims the ones not carried', () => {
  const page = fakePage();
  const hud = createHud(page);
  const inv = I.createInventory({ maxWeight: 20, items });
  I.addItem(inv, 'bekal', 2);
  hud.bag(inv, { bleeding: 1 }, items);
  const pack = page.getElementById('contents').children;
  assert.deepStrictEqual(pack.map((tile) => tile.children[1].textContent), ['Bekal', 'Air', 'Perban', 'Kaos']);
  assert.strictEqual(pack[0].children[0].src, 'assets/items/bekal.png');
  assert.strictEqual(pack[0].children[2].textContent, '× 2');
  assert.strictEqual(pack[1].className, 'empty');
  assert.strictEqual(page.getElementById('wound').textContent, 'Luka terbuka');
  assert.strictEqual(page.getElementById('supplies').children.length, 4);
  I.addItem(inv, 'air', 1);
  hud.bag(inv, { bleeding: 0 }, items);
  assert.strictEqual(pack[1].className, '');
  assert.strictEqual(pack[1].children[2].textContent, '× 1');
  assert.strictEqual(page.getElementById('wound').textContent, 'Luka stabil');
});

test('the bag lists the six tops, a carried one can be put on, and the top worn is named', () => {
  const page = fakePage();
  const worn = [];
  const hud = createHud(page, (id) => worn.push(id));
  const inv = I.createInventory({ maxWeight: 20, items });
  I.addItem(inv, 'baju_polo', 1);
  hud.bag(inv, { bleeding: 0 }, items, 'baju_kulit');
  const clothes = page.getElementById('clothes').children;
  assert.strictEqual(clothes.length, 6);
  const button = (name) => clothes.map((tile) => tile.children[0]).find((b) => b.children[1].textContent === name);
  assert.strictEqual(button('Polo').disabled, false);
  assert.strictEqual(button('Polo').children[0].src, 'assets/items/kaos.png');
  assert.strictEqual(button('Polo').children[2].textContent, '× 1');
  assert.strictEqual(button('Polo').children[3].textContent, 'Pakai');
  assert.strictEqual(button('Kardigan').disabled, true);
  button('Polo').onclick();
  assert.deepStrictEqual(worn, ['baju_polo']);
  assert.strictEqual(page.getElementById('worn').textContent, 'Dipakai: Zirah kulit');
  hud.bag(inv, { bleeding: 0 }, items, null);
  assert.strictEqual(page.getElementById('worn').textContent, 'Belum memakai baju khusus.');
});
