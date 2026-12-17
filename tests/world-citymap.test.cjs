const { test } = require('node:test');
const assert = require('node:assert');
const C = require('../arena/world/citymap.js');
const { buildWorld } = require('../arena/world/world.js');

// One layer from rings of [x, y] in metres. The city file stores tenths of a metre.
function layer(rings, text = null) {
  const ends = [];
  const pts = [];
  for (const ring of rings) {
    for (const [x, y] of ring) pts.push(Math.round(x * 10), Math.round(y * 10));
    ends.push(pts.length / 2);
  }
  return { ends: Uint32Array.from(ends), pts: Int32Array.from(pts), text };
}

// A road layer with a class and a name per line, stored the way the city file stores them.
function roadsLayer(lines) {
  const strings = [];
  const idOf = (s) => {
    if (!s) return 0;
    if (!strings.includes(s)) strings.push(s);
    return strings.indexOf(s) + 1;
  };
  const tag = lines.map((l) => idOf(l.cls));
  const name = lines.map((l) => idOf(l.name));
  return layer(
    lines.map((l) => l.pts),
    { strings, tag: Uint32Array.from(tag), name: Uint32Array.from(name) },
  );
}

// Forty houses, 12 by 10 metres, in a block from x 200 to 360 and from y 30 to 110.
function block() {
  const rings = [];
  for (let ix = 0; ix < 8; ix++) {
    for (let iy = 0; iy < 5; iy++) {
      const x = 200 + ix * 20;
      const y = 30 + iy * 20;
      rings.push([[x, y], [x + 12, y], [x + 12, y + 10], [x, y + 10], [x, y]]);
    }
  }
  return rings;
}

// A primary street named Jalan Uji along y = 0, and an unnamed residential lane along x = 0.
function cityWith(buildingRings) {
  return {
    name: 'Kota Uji',
    layers: {
      roads: roadsLayer([
        { pts: [[-1000, 0], [1000, 0]], cls: 'primary', name: 'Jalan Uji' },
        { pts: [[0, -1000], [0, 1000]], cls: 'residential', name: '' },
      ]),
      buildings: layer(buildingRings),
    },
  };
}

test('the spawn sits on the named main street nearest the densest part of the city', () => {
  const layout = C.buildCityLayout(cityWith(block()));
  assert.ok(Math.abs(layout.spawns.north.y) < 1e-6, 'spawn is not on Jalan Uji');
  assert.ok(Math.abs(layout.spawns.north.x - 300) < 1e-6);
  assert.strictEqual(layout.title, 'Jalan Uji');
  assert.strictEqual(layout.names.street, 'Jalan Uji');
});

test('streets are cut to the window around the spawn', () => {
  const layout = C.buildCityLayout(cityWith(block()));
  const s = layout.spawns.north;
  for (const road of layout.roads) {
    for (const p of road.pts) {
      assert.ok(Math.abs(p.x - s.x) <= C.HALF_SIDE + 1e-6, `x ${p.x} is outside the window`);
      assert.ok(Math.abs(p.y - s.y) <= C.HALF_SIDE + 1e-6, `y ${p.y} is outside the window`);
    }
  }
  const main = layout.roads.find((r) => r.name === 'Jalan Uji');
  assert.ok(main, 'Jalan Uji is missing');
  const xs = main.pts.map((p) => p.x);
  assert.ok(Math.abs(Math.min(...xs) - 50) < 1e-6 && Math.abs(Math.max(...xs) - 550) < 1e-6);
});

test('the buildings become lots, nearest the spawn first, and at most the cap', () => {
  const all = C.buildCityLayout(cityWith(block()));
  assert.strictEqual(all.lots.length, 40);
  assert.deepStrictEqual(all.lots.map((l) => l.id), Array.from({ length: 40 }, (_, i) => i));
  assert.ok(all.lots.every((l) => l.poly.length === 4), 'a closing point was kept');
  const few = C.buildCityLayout(cityWith(block()), { maxLots: 10 });
  assert.strictEqual(few.lots.length, 10);
});

test('the water depot is on a street about 120 metres from the spawn', () => {
  const layout = C.buildCityLayout(cityWith(block()));
  const s = layout.spawns.north;
  const w = layout.landmarks.water;
  const d = Math.hypot(w.x - s.x, w.y - s.y);
  assert.ok(Math.abs(d - 120) < 6, `depot is ${d} m from the spawn`);
  assert.ok(Math.abs(w.y) < 1e-6, 'depot is not on the street');
});

test('the shelter is the spawn, and the shop lot is left for the game to choose', () => {
  const layout = C.buildCityLayout(cityWith(block()));
  assert.deepStrictEqual(layout.landmarks.shelter, layout.spawns.north);
  assert.strictEqual(layout.landmarks.tokoLotId, null);
});

test('the layout builds houses in the world', () => {
  const layout = C.buildCityLayout(cityWith(block()));
  const world = buildWorld(layout, 7);
  assert.ok(world.houses.length > 0, 'no houses were built');
  assert.ok(world.segments.length > 0, 'no walls were built');
});

test('a city with no streets or buildings still gives an arena at the origin', () => {
  const city = { name: 'Kosong', layers: { roads: layer([]), buildings: layer([]) } };
  const layout = C.buildCityLayout(city);
  assert.deepStrictEqual(layout.spawns.north, { x: 0, y: 0 });
  assert.strictEqual(layout.lots.length, 0);
  assert.strictEqual(layout.roads.length, 0);
  assert.strictEqual(layout.title, 'Jalan utama');
});

test('a segment is cut to the box, and a segment outside it is dropped', () => {
  const box = { x0: 0, x1: 10, y0: 0, y1: 10 };
  const cut = C.clipSegment({ x: -5, y: 5 }, { x: 15, y: 5 }, box);
  assert.deepStrictEqual(cut.a, { x: 0, y: 5 });
  assert.deepStrictEqual(cut.b, { x: 10, y: 5 });
  assert.strictEqual(C.clipSegment({ x: -5, y: 20 }, { x: 15, y: 20 }, box), null);
});
