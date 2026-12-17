const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const CityBin = require('../arena/core/citybin.js');
const { publishKota, atlasName, originOf } = require('../tools/osm/publish-kota.cjs');

const REGIONS = [
  { code: '31', name: 'DKI Jakarta', cities: ['Kabupaten Administrasi Kepulauan Seribu', 'Kota Administrasi Jakarta Utara '] },
  { code: '32', name: 'Jawa Barat', cities: ['Kabupaten Bogor', 'Kota Bandung'] },
];

function city(name, province, lat, lon) {
  const empty = { ends: Uint32Array.from([]), pts: Int32Array.from([]), text: null };
  return {
    name,
    province,
    kind: 'kota',
    osmRelation: 1,
    origin: { lat, lon },
    areaKm2: 1,
    bbox: [0, 0, 0, 0],
    problems: [],
    layers: { outline: empty, holes: empty, roads: empty, waterways: empty, water: empty, green: empty, buildings: empty },
  };
}

// An extract folder with a kota, a kabupaten and a Jakarta kota, as the extract writes them.
function extractFolder() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nsc-publish-'));
  const src = path.join(root, 'in');
  fs.mkdirSync(path.join(src, 'jawa-barat'), { recursive: true });
  fs.mkdirSync(path.join(src, 'dki-jakarta'), { recursive: true });
  const entries = [
    ['Kota Bandung', 'Jawa Barat', 'kota', 'jawa-barat/kota-bandung.bin', -6.9, 107.6],
    ['Kabupaten Bogor', 'Jawa Barat', 'kabupaten', 'jawa-barat/kabupaten-bogor.bin', -6.6, 106.8],
    ['Kota Jakarta Utara', 'Daerah Khusus Ibukota Jakarta', 'kota', 'dki-jakarta/kota-jakarta-utara.bin', -6.1, 106.9],
  ];
  const index = entries.map(([name, province, kind, file, lat, lon]) => {
    const bytes = CityBin.encode(city(name, province, lat, lon));
    fs.writeFileSync(path.join(src, file), bytes);
    return { name, province, kind, file, bytes: bytes.length, buildingBytes: 0, buildings: 0 };
  });
  fs.writeFileSync(path.join(src, 'index.json'), JSON.stringify(index));
  return { src, dst: path.join(root, 'out') };
}

test('only kota are copied, with atlas names, codes and origins', () => {
  const { src, dst } = extractFolder();
  const out = publishKota(src, dst, REGIONS);
  // Sorted by province code, so Jakarta (31) comes before Jawa Barat (32).
  assert.deepStrictEqual(out.map((c) => c.name), ['Kota Administrasi Jakarta Utara', 'Kota Bandung']);
  assert.deepStrictEqual(out.map((c) => c.province), ['31', '32']);
  assert.ok(fs.existsSync(path.join(dst, 'jawa-barat', 'kota-bandung.bin')));
  assert.ok(!fs.existsSync(path.join(dst, 'jawa-barat', 'kabupaten-bogor.bin')));
  const index = JSON.parse(fs.readFileSync(path.join(dst, 'index.json'), 'utf8'));
  assert.strictEqual(index[1].lat, -6.9);
  assert.strictEqual(index[1].lon, 107.6);
});

test('atlas names follow the atlas spelling of Jakarta and ignore spacing', () => {
  assert.strictEqual(atlasName('Kota Jakarta Utara', REGIONS[0].cities), 'Kota Administrasi Jakarta Utara');
  assert.strictEqual(atlasName('Kota  Bandung', REGIONS[1].cities), 'Kota Bandung');
  assert.throws(() => atlasName('Kota Antah', REGIONS[1].cities), /no atlas name/);
});

test('a kota OSM spells differently takes the atlas spelling', () => {
  assert.strictEqual(atlasName('Kota Baubau', ['Kota Bau Bau']), 'Kota Bau Bau');
});

test('a file that is not a city is refused, and the output folder must not be the input folder', () => {
  const { src } = extractFolder();
  fs.writeFileSync(path.join(src, 'jawa-barat', 'kota-bandung.bin'), Buffer.from('not a city file at all'));
  assert.throws(() => originOf(path.join(src, 'jawa-barat', 'kota-bandung.bin')), /not a city file/);
  assert.throws(() => publishKota(src, src, REGIONS), /must not be the input folder/);
});
