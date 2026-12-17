const { test } = require('node:test');
const assert = require('node:assert');
const C = require('../arena/core/citybin.js');

// Builds a layer from rings, each one a flat [x, y, ...] list in tenths of a metre.
function layerOf(rings, text = null) {
  const ends = [];
  const pts = [];
  for (const ring of rings) {
    for (const v of ring) pts.push(v);
    ends.push(pts.length / 2);
  }
  return { ends: Uint32Array.from(ends), pts: Int32Array.from(pts), text };
}

function sampleCity() {
  return {
    name: 'Kota Uji',
    province: 'Jawa Barat',
    kind: 'kota',
    osmRelation: 13290062,
    origin: { lat: -6.903301, lon: 107.642441 },
    areaKm2: 167.37,
    bbox: [-10729, -7348.4, 10729, 7348.4],
    problems: ['2 piece(s) do not close'],
    layers: {
      outline: layerOf([[-100, -200, 300, -200, 300, 400, -100, 400, -100, -200]]),
      holes: layerOf([]),
      roads: layerOf(
        [[0, 0, 101, 0, 200, 50], [-3514, -408, -3510, -638]],
        { strings: ['primary', 'Jalan Merdéka', '', 'Gang 1'], tag: Uint32Array.from([1, 0]), name: Uint32Array.from([2, 4]) },
      ),
      waterways: layerOf(
        [[123, -5945, 1325, -6154]],
        { strings: ['Ci Cadas'], tag: Uint32Array.from([0]), name: Uint32Array.from([1]) },
      ),
      water: layerOf([[-2314, 4326, -2307, 4319, -2289, 4318]]),
      green: layerOf([]),
      buildings: layerOf([
        [2147483647, -2147483648, 2147483647, 0, 5, -2147483648],
        [],
        [-50, 33, -40, 33, -40, 99],
      ]),
    },
  };
}

test('a city survives a round trip unchanged', () => {
  const city = sampleCity();
  assert.deepStrictEqual(C.decode(C.encode(city)), city);
});

test('the layer sections add up to less than the file, the rest being the header', () => {
  const sections = {};
  const bytes = C.encode(sampleCity(), sections);
  assert.deepStrictEqual(Object.keys(sections), C.LAYERS);
  const layerBytes = Object.values(sections).reduce((sum, n) => sum + n, 0);
  assert.ok(sections.buildings > 0);
  assert.ok(layerBytes < bytes.length);
});

test('a damaged file is refused, never read as a shorter city', () => {
  const bytes = C.encode(sampleCity());
  const badMagic = Uint8Array.from(bytes);
  badMagic[0] = 0;
  assert.throws(() => C.decode(badMagic), /not a city file/);
  const badVersion = Uint8Array.from(bytes);
  badVersion[4] = 2;
  assert.throws(() => C.decode(badVersion), /version 2/);
  assert.throws(() => C.decode(bytes.subarray(0, bytes.length - 1)), /citybin/);
  const padded = new Uint8Array(bytes.length + 1);
  padded.set(bytes);
  assert.throws(() => C.decode(padded), /extra bytes/);
  assert.throws(() => C.decode(new Uint8Array(0)), /citybin/);
});

test('a tag past the string table is refused', () => {
  const city = sampleCity();
  city.layers.roads.text.tag[0] = 9;
  assert.throws(() => C.decode(C.encode(city)), /past the table/);
});

test('a value the format cannot hold is refused when encoding', () => {
  const city = sampleCity();
  city.osmRelation = 1.5;
  assert.throws(() => C.encode(city), /cannot store 1\.5/);
});
