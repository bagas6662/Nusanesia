const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { readPbf, tagsOf } = require('../tools/osm/pbf.cjs');

// Writers for the test files, written from the same format spec as the reader.
const varint = (n) => {
  const out = [];
  let v = n;
  do {
    const low = v % 128;
    v = Math.floor(v / 128);
    out.push(v > 0 ? low + 128 : low);
  } while (v > 0);
  return Buffer.from(out);
};
const zig = (n) => (n >= 0 ? 2 * n : -2 * n - 1);
const signed = (n) => varint(zig(n));
const key = (field, wire) => varint(field * 8 + wire);
const bytesField = (field, buf) => Buffer.concat([key(field, 2), varint(buf.length), buf]);
const intField = (field, n) => Buffer.concat([key(field, 0), varint(n)]);
const packed = (field, values, enc = varint) => bytesField(field, Buffer.concat(values.map((v) => enc(v))));
const deltas = (values) => values.map((v, i) => (i ? v - values[i - 1] : v));

const STRINGS = [
  '', 'highway', 'residential', 'name', 'Jalan Braga', 'boundary', 'administrative',
  'admin_level', '5', 'outer', 'Kota Bandung', 'type', 'multipolygon', 'admin_centre',
];

const headerBlock = (features) => Buffer.concat(features.map((f) => bytesField(4, Buffer.from(f, 'utf8'))));

function dataBlock(groups, { granularity, latOffset, lonOffset } = {}) {
  const table = Buffer.concat(STRINGS.map((s) => bytesField(1, Buffer.from(s, 'utf8'))));
  const parts = [bytesField(1, table), ...groups.map((g) => bytesField(2, g))];
  if (granularity !== undefined) parts.push(intField(17, granularity));
  if (latOffset !== undefined) parts.push(intField(19, latOffset));
  if (lonOffset !== undefined) parts.push(intField(20, lonOffset));
  return Buffer.concat(parts);
}

// The Blob message: zlib-compressed unless raw is true.
function blob(data, raw = false) {
  return raw
    ? bytesField(1, data)
    : Buffer.concat([intField(2, data.length), bytesField(3, zlib.deflateSync(data))]);
}

// One blob on disk: a 4-byte big-endian BlobHeader length, the BlobHeader, then the Blob.
function pbfFile(blobs) {
  return Buffer.concat(blobs.flatMap(({ type, body }) => {
    const header = Buffer.concat([bytesField(1, Buffer.from(type, 'utf8')), intField(3, body.length)]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.length);
    return [length, header, body];
  }));
}

const dense = Buffer.concat([
  packed(1, deltas([1001, 1002, 1003]), signed),
  packed(8, deltas([-69147444, -69150000, -69160000]), signed),
  packed(9, deltas([1076098143, 1076100000, 1076090000]), signed),
  packed(10, [1, 2, 3, 4, 0, 0, 1, 2, 0]),
]);
const wayOne = Buffer.concat([
  intField(1, 5001),
  packed(2, [1]),
  packed(3, [2]),
  packed(8, deltas([1001, 1002, 1003]), signed),
]);
const wayTwo = Buffer.concat([
  intField(1, 5002),
  packed(2, [3]),
  packed(3, [4]),
  packed(8, deltas([1003, 1001]), signed),
]);
const relationOne = Buffer.concat([
  intField(1, 9001),
  packed(2, [5, 7, 3, 11]),
  packed(3, [6, 8, 10, 12]),
  packed(8, [9, 9, 13]),
  packed(9, deltas([5001, 5002, 1002]), signed),
  packed(10, [1, 1, 0]),
]);

const standardFile = () => pbfFile([
  { type: 'OSMHeader', body: blob(headerBlock(['OsmSchema-V0.6', 'DenseNodes'])) },
  {
    type: 'OSMData',
    body: blob(dataBlock([
      bytesField(2, dense),
      Buffer.concat([bytesField(3, wayOne), bytesField(3, wayTwo)]),
      bytesField(4, relationOne),
    ])),
  },
]);

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} is not ${expected}`);

test('dense nodes decode to coordinates and tags', () => {
  const nodes = [];
  readPbf(standardFile(), { node: (n) => nodes.push({ id: n.id, lat: n.lat, lon: n.lon, tags: tagsOf(n) }) });
  assert.deepStrictEqual(nodes.map((n) => n.id), [1001, 1002, 1003]);
  near(nodes[0].lat, -6.9147444);
  near(nodes[0].lon, 107.6098143);
  near(nodes[1].lat, -6.915);
  near(nodes[2].lon, 107.609);
  assert.deepStrictEqual(nodes.map((n) => n.tags), [
    { highway: 'residential', name: 'Jalan Braga' },
    {},
    { highway: 'residential' },
  ]);
});

test('ways keep their node references in order, with tags', () => {
  const ways = [];
  readPbf(standardFile(), { way: (w) => ways.push({ id: w.id, refs: w.refs, tags: tagsOf(w) }) });
  assert.deepStrictEqual(ways, [
    { id: 5001, refs: [1001, 1002, 1003], tags: { highway: 'residential' } },
    { id: 5002, refs: [1003, 1001], tags: { name: 'Jalan Braga' } },
  ]);
});

test('relations list members with their type and role', () => {
  const found = [];
  readPbf(standardFile(), { relation: (r) => found.push({ id: r.id, members: r.members, tags: tagsOf(r) }) });
  assert.deepStrictEqual(found, [{
    id: 9001,
    members: [
      { type: 'way', ref: 5001, role: 'outer' },
      { type: 'way', ref: 5002, role: 'outer' },
      { type: 'node', ref: 1002, role: 'admin_centre' },
    ],
    tags: { boundary: 'administrative', admin_level: '5', name: 'Kota Bandung', type: 'multipolygon' },
  }]);
});

test('plain nodes use the block granularity and offsets, and raw blobs are read', () => {
  const plain = Buffer.concat([intField(1, zig(42)), intField(8, zig(-70000000)), intField(9, zig(1070000000))]);
  const file = pbfFile([
    { type: 'OSMHeader', body: blob(headerBlock(['OsmSchema-V0.6'])) },
    {
      type: 'OSMData',
      body: blob(dataBlock([bytesField(1, plain)], { granularity: 100, latOffset: 85255600, lonOffset: 609814300 }), true),
    },
  ]);
  const nodes = [];
  readPbf(file, { node: (n) => nodes.push(n) });
  assert.strictEqual(nodes.length, 1);
  assert.strictEqual(nodes[0].id, 42);
  near(nodes[0].lat, -6.9147444);
  near(nodes[0].lon, 107.6098143);
});

test('a file that needs a feature this reader lacks is refused', () => {
  const file = pbfFile([{ type: 'OSMHeader', body: blob(headerBlock(['HistoricalInformation'])) }]);
  assert.throws(() => readPbf(file, {}), /needs features this reader lacks: HistoricalInformation/);
});

test('data before the header is refused', () => {
  const file = pbfFile([{ type: 'OSMData', body: blob(dataBlock([])) }]);
  assert.throws(() => readPbf(file, {}), /before the header/);
});

test('a file with no header blob is refused', () => {
  assert.throws(() => readPbf(pbfFile([]), {}), /no header blob/);
});

test('a truncated file is refused', () => {
  const full = standardFile();
  assert.throws(() => readPbf(full.subarray(0, full.length - 20), {}), /PBF:/);
});

test('a blob that does not inflate is refused', () => {
  const broken = Buffer.concat([intField(2, 5), bytesField(3, Buffer.from('not zlib at all'))]);
  const file = pbfFile([
    { type: 'OSMHeader', body: blob(headerBlock(['OsmSchema-V0.6'])) },
    { type: 'OSMData', body: broken },
  ]);
  assert.throws(() => readPbf(file, {}));
});

test('a file on disk reads the same as the same bytes in memory', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pbf-'));
  const diskFile = path.join(dir, 'sample.osm.pbf');
  try {
    fs.writeFileSync(diskFile, standardFile());
    const ids = [];
    readPbf(diskFile, { node: (n) => ids.push(n.id) });
    assert.deepStrictEqual(ids, [1001, 1002, 1003]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
