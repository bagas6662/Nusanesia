'use strict';

// Test-only writer for small OSM PBF files: plain nodes, ways and relations in one data blob.
// tools/osm/pbf.cjs reads these back. Nothing in the game or the tools uses it.

const zlib = require('node:zlib');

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
const key = (field, wire) => varint(field * 8 + wire);
const bytesField = (field, buf) => Buffer.concat([key(field, 2), varint(buf.length), buf]);
const intField = (field, n) => Buffer.concat([key(field, 0), varint(n)]);
const packed = (field, values, enc) => bytesField(field, Buffer.concat(values.map((v) => enc(v))));
const signed = (v) => varint(zig(v));
const deltas = (values) => values.map((v, i) => (i ? v - values[i - 1] : v));
const blob = (data) => Buffer.concat([intField(2, data.length), bytesField(3, zlib.deflateSync(data))]);

function pbfFile(blobs) {
  return Buffer.concat(blobs.flatMap(({ type, body }) => {
    const header = Buffer.concat([bytesField(1, Buffer.from(type, 'utf8')), intField(3, body.length)]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(header.length);
    return [length, header, body];
  }));
}

const MEMBER_CODE = { node: 0, way: 1, relation: 2 };

// nodes: [{id, lat, lon, tags?}], ways: [{id, refs, tags?}], relations: [{id, tags?, members: [{type, ref, role}]}]
// Coordinates are written in 1e-7 degree units, the default granularity of the format.
function buildPbf({ nodes = [], ways = [], relations = [] }) {
  const table = [''];
  const slots = new Map([['', 0]]);
  const slot = (text) => {
    if (!slots.has(text)) {
      slots.set(text, table.length);
      table.push(text);
    }
    return slots.get(text);
  };
  const tags = (t = {}) => {
    const keys = Object.keys(t);
    return Buffer.concat([
      packed(2, keys.map((k) => slot(k)), varint),
      packed(3, keys.map((k) => slot(t[k])), varint),
    ]);
  };

  const nodeItems = [...nodes]
    .sort((a, b) => a.id - b.id)
    .map((n) => bytesField(1, Buffer.concat([
      intField(1, zig(n.id)),
      tags(n.tags),
      intField(8, zig(Math.round(n.lat * 1e7))),
      intField(9, zig(Math.round(n.lon * 1e7))),
    ])));
  const wayItems = ways.map((w) => bytesField(3, Buffer.concat([
    intField(1, w.id),
    tags(w.tags),
    packed(8, deltas(w.refs), signed),
  ])));
  const relationItems = relations.map((r) => {
    const members = r.members || [];
    return bytesField(4, Buffer.concat([
      intField(1, r.id),
      tags(r.tags),
      packed(8, members.map((m) => slot(m.role || '')), varint),
      packed(9, deltas(members.map((m) => m.ref)), signed),
      packed(10, members.map((m) => MEMBER_CODE[m.type]), varint),
    ]));
  });

  const stringTable = bytesField(1, Buffer.concat(table.map((s) => bytesField(1, Buffer.from(s, 'utf8')))));
  const groups = [nodeItems, wayItems, relationItems]
    .filter((items) => items.length)
    .map((items) => bytesField(2, Buffer.concat(items)));
  const header = bytesField(4, Buffer.from('OsmSchema-V0.6', 'utf8'));
  return pbfFile([
    { type: 'OSMHeader', body: blob(header) },
    { type: 'OSMData', body: blob(Buffer.concat([stringTable, ...groups])) },
  ]);
}

module.exports = { buildPbf };
