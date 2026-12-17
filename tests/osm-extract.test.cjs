const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildPbf } = require('./helpers/pbf-writer.cjs');
const { extract } = require('../tools/osm/extract.cjs');

// Jawa Tes (admin 4) holds Kota Uji (admin 5) and Kabupaten Tes (admin 5), which has Kota Uji as a hole.
// Kota Uji is a square of 0.05 by 0.05 degrees centred on lat -6.875, lon 107.625.
const node = (id, lat, lon, tags) => ({ id, lat, lon, tags });
const NODES = [
  node(101, -6.9, 107.6), node(102, -6.9, 107.65), node(103, -6.85, 107.65), node(104, -6.85, 107.6),
  node(201, -6.95, 107.55), node(202, -6.95, 107.7), node(203, -6.8, 107.7), node(204, -6.8, 107.55),
  node(301, -7, 107.5), node(302, -7, 107.9), node(303, -6.7, 107.9), node(304, -6.7, 107.5),
  node(401, -6.88, 107.62), node(402, -6.87, 107.63),
  node(403, -6.875, 107.615), node(404, -6.875, 107.625),
  node(405, -6.93, 107.58), node(406, -6.92, 107.59),
  node(407, -6.88, 107.62), node(408, -6.88, 107.621), node(409, -6.881, 107.621), node(410, -6.881, 107.62),
  node(411, -6.5, 107), node(412, -6.5, 107.01), node(413, -6.49, 107.01), node(414, -6.49, 107),
  node(415, -6.87, 107.64), node(416, -6.87, 107.645), node(417, -6.865, 107.645), node(418, -6.865, 107.64),
  node(419, -6.89, 107.6), node(420, -6.86, 107.63),
  node(421, -6.86, 107.61), node(422, -6.86, 107.62), node(423, -6.855, 107.62), node(424, -6.855, 107.61),
  node(425, -6.78, 107.8), node(426, -6.78, 107.85), node(427, -6.74, 107.85), node(428, -6.74, 107.8),
  node(429, -6.72, 107.8), node(430, -6.72, 107.85), node(431, -6.71, 107.85), node(432, -6.71, 107.8),
];

// Ways 1 and 2 form the Kota Uji outline in two pieces, one reversed, so the join has to work.
const WAYS = [
  { id: 1, refs: [101, 102, 103] },
  { id: 2, refs: [103, 104, 101] },
  { id: 3, refs: [201, 202, 203, 204, 201] },
  { id: 4, refs: [301, 302, 303, 304, 301] },
  { id: 9, refs: [101, 102] }, // open piece, so its city must be skipped
  { id: 501, refs: [401, 402], tags: { highway: 'residential', name: 'Jalan Tes' } },
  { id: 502, refs: [403, 404], tags: { highway: 'footway' } },
  { id: 503, refs: [405, 406], tags: { highway: 'primary', name: 'Jalan Kab' } },
  { id: 504, refs: [407, 408, 409, 410, 407], tags: { building: 'yes' } },
  { id: 505, refs: [411, 412, 413, 414, 411], tags: { building: 'yes' } },
  { id: 506, refs: [415, 416, 417, 418, 415], tags: { natural: 'water' } },
  { id: 507, refs: [419, 420], tags: { waterway: 'river', name: 'Sungai Tes' } },
  { id: 508, refs: [421, 422, 423, 424, 421], tags: { landuse: 'forest' } },
  { id: 10, refs: [425, 426, 427, 428, 425] }, // Kabupaten Tes Dua: named without its kind word
  { id: 11, refs: [429, 430, 431, 432, 429] }, // Tes Tiga: no tag says what kind it is
];

const RELATIONS = [
  { id: 900, tags: { boundary: 'administrative', admin_level: '4', name: 'Jawa Tes' },
    members: [{ type: 'way', ref: 4, role: 'outer' }] },
  { id: 901, tags: { boundary: 'administrative', admin_level: '5', name: 'Kota Uji' },
    members: [{ type: 'way', ref: 1, role: 'outer' }, { type: 'way', ref: 2, role: 'outer' }] },
  { id: 902, tags: { boundary: 'administrative', admin_level: '5', name: 'Kabupaten Tes' },
    members: [{ type: 'way', ref: 3, role: 'outer' }, { type: 'way', ref: 1, role: 'inner' }, { type: 'way', ref: 2, role: 'inner' }] },
  { id: 903, tags: { boundary: 'administrative', admin_level: '5', name: 'Kota Putus' },
    members: [{ type: 'way', ref: 9, role: 'outer' }] },
  { id: 904, tags: { boundary: 'administrative', admin_level: '5', name: 'Tes Dua', official_name: 'Kabupaten Tes Dua' },
    members: [{ type: 'way', ref: 10, role: 'outer' }] },
  { id: 905, tags: { boundary: 'administrative', admin_level: '5', name: 'Tes Tiga' },
    members: [{ type: 'way', ref: 11, role: 'outer' }] },
];

const FIXTURE = { nodes: NODES, ways: WAYS, relations: RELATIONS };

// Runs the extract on a fresh fixture file, then removes everything it wrote.
function withFixture(check) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'osm-extract-'));
  try {
    const pbf = path.join(dir, 'sample.osm.pbf');
    fs.writeFileSync(pbf, buildPbf(FIXTURE));
    const out = path.join(dir, 'out');
    check(extract(pbf, out), out);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const readCity = (out, file) => JSON.parse(fs.readFileSync(path.join(out, file), 'utf8'));

test('each kota or kabupaten gets its outline, holes and features, in metres', () => {
  withFixture((report, out) => {
    assert.strictEqual(report.cities, 3);
    assert.deepStrictEqual(report.kinds, { kota: 1, kabupaten: 2 });
    assert.deepStrictEqual(report.incomplete, []);

    const uji = readCity(out, path.join('jawa-tes', 'kota-uji.json'));
    assert.strictEqual(uji.province, 'Jawa Tes');
    assert.strictEqual(uji.kind, 'kota');
    assert.ok(Math.abs(uji.areaKm2 - 30.56) < 0.05, `Kota Uji area ${uji.areaKm2}`);
    assert.strictEqual(uji.outline.length, 1);
    assert.strictEqual(uji.holes.length, 0);
    assert.deepStrictEqual(uji.roads.map((r) => r.n), ['Jalan Tes']);
    assert.strictEqual(uji.waterways.length, 1);
    assert.strictEqual(uji.water.length, 1);
    assert.strictEqual(uji.green.length, 1);
    assert.strictEqual(uji.buildings.length, 1);

    const tes = readCity(out, path.join('jawa-tes', 'kabupaten-tes.json'));
    assert.ok(Math.abs(tes.areaKm2 - 244.46) < 0.2, `Kabupaten Tes area ${tes.areaKm2}`);
    assert.strictEqual(tes.holes.length, 1, 'Kota Uji is a hole in Kabupaten Tes');
    assert.deepStrictEqual(tes.roads.map((r) => r.n), ['Jalan Kab']);
    assert.strictEqual(tes.buildings.length, 0);
    assert.strictEqual(tes.kind, 'kabupaten');

    // Named "Tes Dua" in OSM; the kind word comes from its official name.
    const dua = readCity(out, path.join('jawa-tes', 'kabupaten-tes-dua.json'));
    assert.strictEqual(dua.name, 'Kabupaten Tes Dua');
    assert.strictEqual(dua.kind, 'kabupaten');
  });
});

test('a city whose outline does not close is skipped and named in the report', () => {
  withFixture((report, out) => {
    assert.deepStrictEqual(report.skipped.map((s) => s.name), ['Kota Putus', 'Tes Tiga']);
    assert.match(report.skipped[1].reason, /no kota or kabupaten tag/);
    assert.ok(!fs.existsSync(path.join(out, 'jawa-tes', 'kota-putus.json')));
    assert.match(report.skipped[0].reason, /do not close/);
  });
});

test('index.json lists the written cities with their file and size', () => {
  withFixture((_report, out) => {
    const index = JSON.parse(fs.readFileSync(path.join(out, 'index.json'), 'utf8'));
    assert.deepStrictEqual(index.map((c) => c.file).sort(), [
      'jawa-tes/kabupaten-tes-dua.json',
      'jawa-tes/kabupaten-tes.json',
      'jawa-tes/kota-uji.json',
    ]);
    for (const entry of index) {
      assert.strictEqual(entry.bytes, fs.statSync(path.join(out, entry.file)).size);
    }
  });
});
