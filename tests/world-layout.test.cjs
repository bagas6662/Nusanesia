const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../arena/core/geom.js');
const L = require('../arena/world/layout.js');

const load = (file, name) =>
  new Function(fs.readFileSync(path.join(__dirname, '..', file), 'utf8') + `\nreturn ${name};`)();
const braga = load('braga.js', 'braga');
const district = load('district.js', 'district');
const layout = L.buildLayout(braga, district);

test('one lot per building entry in braga.js', () => {
  const buildings = braga.filter((e) => e.type === 'building');
  assert.strictEqual(layout.lots.length, buildings.length);
  assert.strictEqual(layout.lots.length, 158);
});

test('lot ids keep the braga index, so Toko Braga stays lot 41', () => {
  const lot = layout.lots.find((l) => l.id === 41);
  assert.ok(lot, 'no lot with id 41');
  assert.deepStrictEqual(lot.poly, braga[41].points.map(([x, y]) => ({ x, y })));
});

test('background holds the district roads only', () => {
  assert.strictEqual(layout.background.length, district.filter((e) => e.type === 'road').length);
  assert.ok(layout.background.every((r) => r.pts.length >= 2));
});

test('spawns sit on the street, outside every lot', () => {
  for (const [key, p] of Object.entries(layout.spawns)) {
    const inside = layout.lots.find((lot) => G.pointInPolygon(p, lot.poly));
    assert.ok(!inside, `spawn ${key} is inside lot ${inside && inside.id}`);
  }
});

test('UNIT_METERS is 1 (assumption, checked in Task 16)', () => {
  assert.strictEqual(L.UNIT_METERS, 1);
  assert.strictEqual(layout.unitMeters, 1);
});
