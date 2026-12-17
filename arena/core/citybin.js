(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaCityBin = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // One city map per file. Every coordinate is a whole tenth of a metre from the city origin.
  const MAGIC = [0x4e, 0x53, 0x43, 0x42]; // "NSCB"
  const VERSION = 1;
  // Layer order in the file. Roads and waterways are lines, and may carry a tag and a name.
  const LAYERS = ['outline', 'holes', 'roads', 'waterways', 'water', 'green', 'buildings'];
  const INT32_MAX = 2147483647;
  const ENCODER = new TextEncoder();
  const DECODER = new TextDecoder('utf-8', { fatal: true });

  class Writer {
    constructor() {
      this.buf = new Uint8Array(1 << 16);
      this.n = 0;
    }

    byte(b) {
      if (this.n === this.buf.length) {
        const bigger = new Uint8Array(this.buf.length * 2);
        bigger.set(this.buf);
        this.buf = bigger;
      }
      this.buf[this.n++] = b;
    }

    // Seven bits a byte, low bits first. The high bit says another byte follows.
    uint(v) {
      if (!Number.isSafeInteger(v) || v < 0) throw new Error(`citybin: cannot store ${v}`);
      let rest = v;
      while (rest >= 128) {
        this.byte((rest % 128) | 128);
        rest = Math.floor(rest / 128);
      }
      this.byte(rest);
    }

    // Zigzag: 0, -1, 1, -2 map to 0, 1, 2, 3, so small steps of either sign stay short.
    int(v) {
      if (!Number.isSafeInteger(v)) throw new Error(`citybin: cannot store ${v}`);
      this.uint(v >= 0 ? v * 2 : -v * 2 - 1);
    }

    u16(v) {
      this.byte(v & 255);
      this.byte(v >>> 8);
    }

    f64(v) {
      const view = new DataView(new ArrayBuffer(8));
      view.setFloat64(0, v, true);
      for (let i = 0; i < 8; i++) this.byte(view.getUint8(i));
    }

    str(s) {
      if (typeof s !== 'string') throw new Error(`citybin: cannot store ${s}`);
      const bytes = ENCODER.encode(s);
      this.uint(bytes.length);
      for (const b of bytes) this.byte(b);
    }
  }

  class Reader {
    constructor(bytes) {
      this.b = bytes;
      this.p = 0;
    }

    fail(message) {
      throw new Error(`citybin: ${message}`);
    }

    byte() {
      if (this.p >= this.b.length) this.fail('the file ends early');
      return this.b[this.p++];
    }

    uint() {
      let v = 0;
      let scale = 1;
      for (;;) {
        const b = this.byte();
        v += (b & 127) * scale;
        if (b < 128) return v;
        scale *= 128;
        if (scale > 2 ** 53) this.fail('a number is too long');
      }
    }

    int() {
      const z = this.uint();
      return z % 2 === 0 ? z / 2 : -(z + 1) / 2;
    }

    // A count from the file. Each item takes at least `size` bytes, so a count that cannot fit is damage.
    count(size) {
      const n = this.uint();
      if (n * size > this.b.length - this.p) this.fail('a count is larger than the file');
      return n;
    }

    u16() {
      return this.byte() | (this.byte() << 8);
    }

    f64() {
      if (this.p + 8 > this.b.length) this.fail('the file ends early');
      const view = new DataView(this.b.buffer, this.b.byteOffset + this.p, 8);
      this.p += 8;
      return view.getFloat64(0, true);
    }

    str() {
      const n = this.count(1);
      const s = DECODER.decode(this.b.subarray(this.p, this.p + n));
      this.p += n;
      return s;
    }
  }

  // All counts come before the coordinates, so the reader sizes its arrays once.
  // Each ring starts from zero, so its first point is stored as is and the rest as steps.
  function writeLayer(w, layer) {
    const { ends, pts, text } = layer;
    const n = ends.length;
    w.uint(n);
    w.uint(text ? 1 : 0);
    if (text) {
      w.uint(text.strings.length);
      for (const s of text.strings) w.str(s);
      for (let e = 0; e < n; e++) w.uint(text.tag[e]);
      for (let e = 0; e < n; e++) w.uint(text.name[e]);
    }
    let from = 0;
    for (let e = 0; e < n; e++) {
      w.uint(ends[e] - from);
      from = ends[e];
    }
    from = 0;
    for (let e = 0; e < n; e++) {
      let px = 0;
      let py = 0;
      for (let i = from; i < ends[e]; i++) {
        const x = pts[2 * i];
        const y = pts[2 * i + 1];
        w.int(x - px);
        w.int(y - py);
        px = x;
        py = y;
      }
      from = ends[e];
    }
  }

  // A tag or name is 0 for none, or k for strings[k - 1].
  function readRefs(r, n, limit) {
    const refs = new Uint32Array(n);
    for (let e = 0; e < n; e++) {
      refs[e] = r.uint();
      if (refs[e] > limit) r.fail('a tag or name refers past the table');
    }
    return refs;
  }

  function readLayer(r) {
    const n = r.count(1);
    const flag = r.uint();
    if (flag > 1) r.fail('a layer flag is not 0 or 1');
    let text = null;
    if (flag === 1) {
      const count = r.count(1);
      const strings = [];
      for (let i = 0; i < count; i++) strings.push(r.str());
      const tag = readRefs(r, n, count);
      const name = readRefs(r, n, count);
      text = { strings, tag, name };
    }
    const ends = new Uint32Array(n);
    let total = 0;
    for (let e = 0; e < n; e++) {
      total += r.uint();
      ends[e] = total;
    }
    // Every point takes at least two bytes, so a point total larger than the rest of the file is damage.
    if (total * 2 > r.b.length - r.p) r.fail('a point count is larger than the file');
    const pts = new Int32Array(total * 2);
    let from = 0;
    for (let e = 0; e < n; e++) {
      let x = 0;
      let y = 0;
      for (let i = from; i < ends[e]; i++) {
        x += r.int();
        y += r.int();
        if (x > INT32_MAX || x < -INT32_MAX - 1 || y > INT32_MAX || y < -INT32_MAX - 1) {
          r.fail('a coordinate is out of range');
        }
        pts[2 * i] = x;
        pts[2 * i + 1] = y;
      }
      from = ends[e];
    }
    return { ends, pts, text };
  }

  // Writes one city. When `sections` is given it receives the bytes each layer takes.
  function encode(city, sections) {
    const w = new Writer();
    for (const b of MAGIC) w.byte(b);
    w.u16(VERSION);
    w.f64(city.origin.lat);
    w.f64(city.origin.lon);
    w.f64(city.areaKm2);
    for (let i = 0; i < 4; i++) w.f64(city.bbox[i]);
    w.uint(city.osmRelation);
    w.str(city.name);
    w.str(city.province);
    w.str(city.kind);
    w.uint(city.problems.length);
    for (const p of city.problems) w.str(p);
    for (const key of LAYERS) {
      const before = w.n;
      writeLayer(w, city.layers[key]);
      if (sections) sections[key] = w.n - before;
    }
    return w.buf.slice(0, w.n);
  }

  // Reads a city written by encode. Throws when the bytes are not one whole, valid city.
  function decode(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    const r = new Reader(bytes);
    for (const b of MAGIC) {
      if (r.byte() !== b) r.fail('not a city file');
    }
    const version = r.u16();
    if (version !== VERSION) r.fail(`version ${version} is not supported`);
    const origin = { lat: r.f64(), lon: r.f64() };
    const areaKm2 = r.f64();
    const bbox = [r.f64(), r.f64(), r.f64(), r.f64()];
    const osmRelation = r.uint();
    const name = r.str();
    const province = r.str();
    const kind = r.str();
    const problems = [];
    const problemCount = r.count(1);
    for (let i = 0; i < problemCount; i++) problems.push(r.str());
    const layers = {};
    for (const key of LAYERS) layers[key] = readLayer(r);
    if (r.p !== bytes.length) r.fail('extra bytes after the last layer');
    return { name, province, kind, osmRelation, origin, areaKm2, bbox, problems, layers };
  }

  return { VERSION, LAYERS, encode, decode };
});
