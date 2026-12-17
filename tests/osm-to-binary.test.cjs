const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { convertDir } = require('../tools/osm/to-binary.cjs');
const CityBin = require('../arena/core/citybin.js');

function uji() {
  return {
    name: 'Kota Uji',
    province: 'Jawa Barat',
    kind: 'kota',
    osmRelation: 42,
    origin: { lat: -6.9, lon: 107.6 },
    areaKm2: 30.56,
    bbox: [-100, -200, 300.5, 400.1],
    outline: [[-100, -200, 300.5, -200, 300.5, 400.1, -100, 400.1]],
    holes: [],
    roads: [{ c: 'primary', n: 'Jalan Braga', p: [0, 0, 10.1, 0, 20, 5] }, { p: [1, 1, 2, 2] }],
    waterways: [{ n: 'Ci Cadas', p: [-5, 5, -6.5, 7] }],
    water: [],
    green: [[1, 1, 2, 1, 2, 2]],
    buildings: [[10, 10, 12, 10, 12, 12, 10, 12], [-50.2, 3.3, -40, 3.3, -40, 9.9]],
    problems: ['a test problem'],
  };
}

// Writes one city into a fresh extract folder and returns the input and output folders.
function folderWith(doc) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nsc-convert-'));
  const src = path.join(root, 'in');
  const dst = path.join(root, 'out');
  fs.mkdirSync(path.join(src, 'jawa-barat'), { recursive: true });
  fs.writeFileSync(path.join(src, 'jawa-barat', 'kota-uji.json'), JSON.stringify(doc));
  fs.writeFileSync(path.join(src, 'index.json'), JSON.stringify([
    { name: doc.name, province: doc.province, kind: doc.kind, file: 'jawa-barat/kota-uji.json', bytes: 0, buildingBytes: 0 },
  ]));
  fs.writeFileSync(path.join(src, 'report.json'), JSON.stringify({
    licence: 'test', source: 'test.osm.pbf', cities: 1, incomplete: [], skipped: [], totalBytes: 0, buildingBytes: 0, passes: {},
  }));
  return { src, dst };
}

test('a city folder converts to binary and decodes to the same values', () => {
  const { src, dst } = folderWith(uji());
  const report = convertDir(src, dst);
  assert.strictEqual(report.cities, 1);
  assert.strictEqual(report.format, 'NSCB v1');
  const index = JSON.parse(fs.readFileSync(path.join(dst, 'index.json'), 'utf8'));
  assert.strictEqual(index[0].file, 'jawa-barat/kota-uji.bin');
  const bytes = fs.readFileSync(path.join(dst, 'jawa-barat', 'kota-uji.bin'));
  assert.strictEqual(index[0].bytes, bytes.length);
  const back = CityBin.decode(bytes);
  assert.strictEqual(back.name, 'Kota Uji');
  assert.deepStrictEqual(back.problems, ['a test problem']);
  assert.deepStrictEqual(Array.from(back.layers.buildings.pts.subarray(0, 4)), [100, 100, 120, 100]);
  assert.deepStrictEqual(back.layers.roads.text.strings, ['primary', 'Jalan Braga']);
  assert.deepStrictEqual(Array.from(back.layers.roads.text.tag), [1, 0]);
  assert.deepStrictEqual(Array.from(back.layers.roads.text.name), [2, 0]);
});

test('a value finer than a tenth of a metre is refused', () => {
  const doc = uji();
  doc.buildings = [[10.05, 10, 12, 10, 12, 12]];
  const { src, dst } = folderWith(doc);
  assert.throws(() => convertDir(src, dst), /not a whole tenth of a metre/);
});

test('the output folder must not be the input folder', () => {
  const { src } = folderWith(uji());
  assert.throws(() => convertDir(src, src), /must not be the input folder/);
});
