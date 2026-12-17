// Reads OpenStreetMap PBF files without dependencies. Spec: https://wiki.openstreetmap.org/wiki/PBF_Format
// Only zlib and raw blobs are read, which is what Geofabrik ships. Other compressions throw.
const fs = require('node:fs');
const zlib = require('node:zlib');

const MAX_HEADER = 64 * 1024;
const MAX_BLOB = 32 * 1024 * 1024;
const FEATURES = new Set(['OsmSchema-V0.6', 'DenseNodes']);
const MEMBER_TYPES = ['node', 'way', 'relation'];
const NO_TAGS = [];

// Protobuf reader. A sub-message is a view of its parent buffer, so one reader covers one message.
class Wire {
  constructor(buf) {
    this.buf = buf;
    this.pos = 0;
    this.wire = 0;
  }

  more() {
    return this.pos < this.buf.length;
  }

  // Returns the field number of the next key. The wire type is left in this.wire.
  key() {
    const k = this.varint();
    this.wire = k % 8;
    return Math.floor(k / 8);
  }

  varint() {
    let value = 0;
    let scale = 1;
    for (let i = 0; i < 10; i++) {
      if (this.pos >= this.buf.length) throw new Error('PBF: message ends inside a number');
      const byte = this.buf[this.pos++];
      value += (byte & 0x7f) * scale;
      if (byte < 0x80) {
        if (value > Number.MAX_SAFE_INTEGER) throw new Error('PBF: number is too large');
        return value;
      }
      scale *= 128;
    }
    throw new Error('PBF: number is too long');
  }

  zigzag() {
    const n = this.varint();
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
  }

  fixed(n) {
    if (this.pos + n > this.buf.length) throw new Error('PBF: field runs past its message');
    this.pos += n;
  }

  bytes() {
    const len = this.varint();
    this.fixed(len);
    return this.buf.subarray(this.pos - len, this.pos);
  }

  // A packed repeated field: every value sits in one length-delimited block.
  packed(read) {
    const inner = new Wire(this.bytes());
    const out = [];
    while (inner.more()) out.push(read.call(inner));
    return out;
  }

  skip() {
    if (this.wire === 0) this.varint();
    else if (this.wire === 1) this.fixed(8);
    else if (this.wire === 2) this.bytes();
    else if (this.wire === 5) this.fixed(4);
    else throw new Error(`PBF: unknown wire type ${this.wire}`);
  }
}

// Delta-coded values become absolute, in place.
function cumulative(values) {
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    values[i] = sum;
  }
  return values;
}

function parseBlobHeader(buf) {
  const w = new Wire(buf);
  const out = { type: '', datasize: 0 };
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 2) out.type = w.bytes().toString('utf8');
    else if (f === 3 && w.wire === 0) out.datasize = w.varint();
    else w.skip();
  }
  return out;
}

function readBlob(buf) {
  const w = new Wire(buf);
  let raw = null;
  let zipped = null;
  let rawSize = 0;
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 2) raw = w.bytes();
    else if (f === 2 && w.wire === 0) rawSize = w.varint();
    else if (f === 3 && w.wire === 2) zipped = w.bytes();
    else if (f >= 4 && f <= 7) throw new Error('PBF: this compression is not supported');
    else w.skip();
  }
  if (raw) return raw;
  if (!zipped) throw new Error('PBF: blob holds no data');
  const data = zlib.inflateSync(zipped);
  if (rawSize && data.length !== rawSize) throw new Error('PBF: blob size does not match its header');
  return data;
}

function checkHeader(data) {
  const w = new Wire(data);
  const required = [];
  while (w.more()) {
    if (w.key() === 4 && w.wire === 2) required.push(w.bytes().toString('utf8'));
    else w.skip();
  }
  const missing = required.filter((name) => !FEATURES.has(name));
  if (missing.length) throw new Error(`PBF: file needs features this reader lacks: ${missing.join(', ')}`);
}

function parseStrings(buf) {
  const w = new Wire(buf);
  const out = [];
  while (w.more()) {
    if (w.key() === 1 && w.wire === 2) out.push(w.bytes().toString('utf8'));
    else w.skip();
  }
  return out;
}

function plainNode(buf, geo, strings, onNode) {
  const w = new Wire(buf);
  const e = { id: 0, lat: 0, lon: 0, keys: NO_TAGS, vals: NO_TAGS, strings };
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 0) e.id = w.zigzag();
    else if (f === 2 && w.wire === 2) e.keys = w.packed(Wire.prototype.varint);
    else if (f === 3 && w.wire === 2) e.vals = w.packed(Wire.prototype.varint);
    else if (f === 8 && w.wire === 0) e.lat = 1e-9 * (geo.latOffset + geo.granularity * w.zigzag());
    else if (f === 9 && w.wire === 0) e.lon = 1e-9 * (geo.lonOffset + geo.granularity * w.zigzag());
    else w.skip();
  }
  onNode(e);
}

function denseNodes(buf, geo, strings, onNode) {
  const w = new Wire(buf);
  let ids = [];
  let lats = [];
  let lons = [];
  let kv = [];
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 2) ids = cumulative(w.packed(Wire.prototype.zigzag));
    else if (f === 8 && w.wire === 2) lats = cumulative(w.packed(Wire.prototype.zigzag));
    else if (f === 9 && w.wire === 2) lons = cumulative(w.packed(Wire.prototype.zigzag));
    else if (f === 10 && w.wire === 2) kv = w.packed(Wire.prototype.varint);
    else w.skip();
  }
  if (lats.length !== ids.length || lons.length !== ids.length) {
    throw new Error('PBF: dense node arrays differ in length');
  }
  let k = 0;
  for (let i = 0; i < ids.length; i++) {
    let keys = NO_TAGS;
    let vals = NO_TAGS;
    while (k < kv.length && kv[k] !== 0) {
      if (k + 1 >= kv.length) throw new Error('PBF: node tag has no value');
      if (keys === NO_TAGS) {
        keys = [];
        vals = [];
      }
      keys.push(kv[k]);
      vals.push(kv[k + 1]);
      k += 2;
    }
    // The 0 that ends this node's tags. It is absent when the block has no tags at all.
    if (k < kv.length) k++;
    onNode({
      id: ids[i],
      lat: 1e-9 * (geo.latOffset + geo.granularity * lats[i]),
      lon: 1e-9 * (geo.lonOffset + geo.granularity * lons[i]),
      keys,
      vals,
      strings,
    });
  }
  if (k !== kv.length) throw new Error('PBF: dense node tags do not add up');
}

function way(buf, strings, onWay) {
  const w = new Wire(buf);
  const e = { id: 0, refs: [], keys: NO_TAGS, vals: NO_TAGS, strings };
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 0) e.id = w.varint();
    else if (f === 2 && w.wire === 2) e.keys = w.packed(Wire.prototype.varint);
    else if (f === 3 && w.wire === 2) e.vals = w.packed(Wire.prototype.varint);
    else if (f === 8 && w.wire === 2) e.refs = cumulative(w.packed(Wire.prototype.zigzag));
    else w.skip();
  }
  onWay(e);
}

function relation(buf, strings, onRelation) {
  const w = new Wire(buf);
  const e = { id: 0, members: [], keys: NO_TAGS, vals: NO_TAGS, strings };
  let roles = [];
  let refs = [];
  let types = [];
  while (w.more()) {
    const f = w.key();
    if (f === 1 && w.wire === 0) e.id = w.varint();
    else if (f === 2 && w.wire === 2) e.keys = w.packed(Wire.prototype.varint);
    else if (f === 3 && w.wire === 2) e.vals = w.packed(Wire.prototype.varint);
    else if (f === 8 && w.wire === 2) roles = w.packed(Wire.prototype.varint);
    else if (f === 9 && w.wire === 2) refs = cumulative(w.packed(Wire.prototype.zigzag));
    else if (f === 10 && w.wire === 2) types = w.packed(Wire.prototype.varint);
    else w.skip();
  }
  if (roles.length !== refs.length || types.length !== refs.length) {
    throw new Error('PBF: relation member lists differ in length');
  }
  for (let i = 0; i < refs.length; i++) {
    const type = MEMBER_TYPES[types[i]];
    const role = strings[roles[i]];
    if (type === undefined) throw new Error('PBF: unknown relation member type');
    if (role === undefined) throw new Error('PBF: role index is outside the string table');
    e.members.push({ type, ref: refs[i], role });
  }
  onRelation(e);
}

function eachGroup(buf, geo, strings, handlers) {
  const group = new Wire(buf);
  while (group.more()) {
    const f = group.key();
    if (f === 1 && group.wire === 2 && handlers.node) plainNode(group.bytes(), geo, strings, handlers.node);
    else if (f === 2 && group.wire === 2 && handlers.node) denseNodes(group.bytes(), geo, strings, handlers.node);
    else if (f === 3 && group.wire === 2 && handlers.way) way(group.bytes(), strings, handlers.way);
    else if (f === 4 && group.wire === 2 && handlers.relation) relation(group.bytes(), strings, handlers.relation);
    else group.skip();
  }
}

function eachEntity(data, handlers) {
  const block = new Wire(data);
  let strings = [];
  let granularity = 100;
  let latOffset = 0;
  let lonOffset = 0;
  const groups = [];
  while (block.more()) {
    const f = block.key();
    if (f === 1 && block.wire === 2) strings = parseStrings(block.bytes());
    else if (f === 2 && block.wire === 2) groups.push(block.bytes());
    else if (f === 17 && block.wire === 0) granularity = block.varint();
    else if (f === 19 && block.wire === 0) latOffset = block.varint();
    else if (f === 20 && block.wire === 0) lonOffset = block.varint();
    else block.skip();
  }
  const geo = { granularity, latOffset, lonOffset };
  for (const group of groups) eachGroup(group, geo, strings, handlers);
}

// A source is a file path, or a buffer that already holds the whole file.
function openSource(source) {
  if (Buffer.isBuffer(source)) {
    return {
      size: source.length,
      read(at, len) {
        if (at + len > source.length) throw new Error('PBF: file ends early');
        return source.subarray(at, at + len);
      },
      close() {},
    };
  }
  const fd = fs.openSync(source, 'r');
  return {
    size: fs.fstatSync(fd).size,
    read(at, len) {
      const out = Buffer.alloc(len);
      let got = 0;
      while (got < len) {
        const n = fs.readSync(fd, out, got, len - got, at + got);
        if (n === 0) throw new Error('PBF: file ends early');
        got += n;
      }
      return out;
    },
    close() {
      fs.closeSync(fd);
    },
  };
}

function eachBlob(source, onBlob) {
  const file = openSource(source);
  try {
    let at = 0;
    while (at < file.size) {
      const headerLen = file.read(at, 4).readUInt32BE(0);
      if (headerLen > MAX_HEADER) throw new Error('PBF: blob header is too large');
      const header = parseBlobHeader(file.read(at + 4, headerLen));
      if (header.datasize > MAX_BLOB) throw new Error('PBF: blob is too large');
      onBlob(header.type, readBlob(file.read(at + 4 + headerLen, header.datasize)));
      at += 4 + headerLen + header.datasize;
    }
  } finally {
    file.close();
  }
}

// Calls handlers.node, handlers.way and handlers.relation for every entity, in file order.
// A missing handler skips that kind.
function readPbf(source, handlers = {}) {
  let headerSeen = false;
  eachBlob(source, (type, data) => {
    if (type === 'OSMHeader') {
      checkHeader(data);
      headerSeen = true;
    } else if (type === 'OSMData') {
      if (!headerSeen) throw new Error('PBF: data blob comes before the header');
      eachEntity(data, handlers);
    }
  });
  if (!headerSeen) throw new Error('PBF: file has no header blob');
}

// Tags as a plain object. Built on request, so passes that ignore tags pay nothing for them.
function tagsOf(entity) {
  const out = {};
  for (let i = 0; i < entity.keys.length; i++) {
    const k = entity.strings[entity.keys[i]];
    const v = entity.strings[entity.vals[i]];
    if (k === undefined || v === undefined) throw new Error('PBF: tag index is outside the string table');
    out[k] = v;
  }
  return out;
}

module.exports = { readPbf, tagsOf };
