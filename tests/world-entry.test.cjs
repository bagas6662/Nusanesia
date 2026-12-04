const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../arena/core/geom.js');
const L = require('../arena/world/layout.js');
const ArenaGrid = require('../arena/core/grid.js');
const { buildWorld } = require('../arena/world/world.js');

const load = (file, name) =>
  new Function(fs.readFileSync(path.join(__dirname, '..', file), 'utf8') + `\nreturn ${name};`)();
const layout = L.buildLayout(load('braga.js', 'braga'), load('district.js', 'district'));

// The two points 0.7 m either side of a door, as the game places them.
const sidesOf = (d) => {
  const len = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
  const nx = -(d.b.y - d.a.y) / len;
  const ny = (d.b.x - d.a.x) / len;
  const mx = (d.a.x + d.b.x) / 2;
  const my = (d.a.y + d.b.y) / 2;
  return [
    { x: mx + nx * 0.7, y: my + ny * 0.7 },
    { x: mx - nx * 0.7, y: my - ny * 0.7 },
  ];
};

test('a shut entry cuts a house off from the street, and opening it joins them', () => {
  const world = buildWorld({ ...layout, lots: layout.lots.slice(0, 200) }, 1);
  const inside = (h, p) => h.rooms.some((r) => G.pointInPolygon(p, r.poly));
  const house = world.houses.find(
    (h) =>
      h.rooms.every((r) => r.kind !== 'porch') &&
      h.doors.some((d) => d.rooms.includes('outside')) &&
      h.doors.some((d) => !d.rooms.includes('outside')),
  );
  assert.ok(house, 'no house with an entry and an inner door');
  const entry = house.doors.find((d) => d.rooms.includes('outside'));
  const inner = house.doors.filter((d) => !d.rooms.includes('outside'));
  const [s1, s2] = sidesOf(entry);
  const street = inside(house, s1) ? s2 : s1;
  const room = inside(house, s1) ? s1 : s2;
  assert.ok(!inside(house, street), 'the street side of the entry is inside the house');

  const build = () =>
    ArenaGrid.createGrid({ bounds: world.bounds, cell: 0.5, segments: world.segments, radius: 0.3, solids: world.solids });
  const shut = build();
  const streetRegion = ArenaGrid.regionAt(shut, street, 1);
  assert.ok(streetRegion >= 0, 'no walkable cell by the street');
  assert.notStrictEqual(ArenaGrid.regionAt(shut, room, 1), streetRegion, 'a shut entry lets the street into the house');
  for (const d of inner) {
    for (const p of sidesOf(d)) {
      assert.notStrictEqual(ArenaGrid.regionAt(shut, p, 1), streetRegion, `inner door ${d.id} is reachable from the street`);
    }
  }

  world.segments.find((s) => s.doorId === entry.id).open = true;
  const opened = build();
  assert.strictEqual(
    ArenaGrid.regionAt(opened, room, 1),
    ArenaGrid.regionAt(opened, street, 1),
    'opening the entry should join the house to the street',
  );
});
