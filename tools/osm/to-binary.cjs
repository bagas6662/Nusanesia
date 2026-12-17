'use strict';

// Converts the JSON city maps from extract.cjs into the binary format of arena/core/citybin.js.
// Each city is encoded, decoded again and compared with its JSON before its file is written.

const fs = require('node:fs');
const path = require('node:path');
const CityBin = require('../../arena/core/citybin.js');

const INT32_MAX = 2147483647;
const CITY_KEYS = ['name', 'province', 'kind', 'osmRelation', 'origin', 'areaKm2', 'bbox', 'outline', 'holes', 'roads', 'waterways', 'water', 'green', 'buildings', 'problems'];
const LINE_KEYS = ['c', 'n', 'p'];
const LINE_LAYERS = ['roads', 'waterways'];

function checkKeys(obj, allowed, where) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) throw new Error(`${where}: unknown key "${key}"`);
  }
}

// Collects one layer's entries. Coordinates are stored in whole tenths of a metre, and anything finer is refused.
class LayerBuilder {
  constructor(key, lines) {
    this.key = key;
    this.lines = lines;
    this.ends = [];
    this.pts = [];
    this.strings = [];
    this.ids = new Map();
    this.tag = [];
    this.name = [];
  }

  // 0 for no text, otherwise the string's place in the table, counted from 1.
  textId(s) {
    if (s === undefined) return 0;
    let id = this.ids.get(s);
    if (id === undefined) {
      this.strings.push(s);
      id = this.strings.length;
      this.ids.set(s, id);
    }
    return id;
  }

  add(flat, tag, name) {
    if (!Array.isArray(flat) || flat.length % 2 !== 0) {
      throw new Error(`${this.key} entry ${this.ends.length}: coordinates are not x, y pairs`);
    }
    for (let i = 0; i < flat.length; i++) {
      const t = Math.round(flat[i] * 10);
      if (!(Math.abs(flat[i] * 10 - t) < 1e-6) || Math.abs(t) > INT32_MAX) {
        throw new Error(`${this.key} entry ${this.ends.length}: ${flat[i]} is not a whole tenth of a metre`);
      }
      this.pts.push(t);
    }
    this.ends.push(this.pts.length / 2);
    if (this.lines) {
      this.tag.push(this.textId(tag));
      this.name.push(this.textId(name));
    }
  }

  finish() {
    return {
      ends: Uint32Array.from(this.ends),
      pts: Int32Array.from(this.pts),
      text: this.lines
        ? { strings: this.strings, tag: Uint32Array.from(this.tag), name: Uint32Array.from(this.name) }
        : null,
    };
  }
}

function layerOf(list, key) {
  if (!Array.isArray(list)) throw new Error(`${key}: not a list`);
  const lines = LINE_LAYERS.includes(key);
  const builder = new LayerBuilder(key, lines);
  for (const item of list) {
    if (lines) {
      if (!item || typeof item !== 'object') throw new Error(`${key}: an entry is not an object`);
      checkKeys(item, LINE_KEYS, key);
      builder.add(item.p, item.c, item.n);
    } else {
      builder.add(item);
    }
  }
  return builder.finish();
}

function cityFromJson(doc, file) {
  checkKeys(doc, CITY_KEYS, file);
  for (const key of CITY_KEYS) {
    if (!(key in doc)) throw new Error(`${file}: missing "${key}"`);
  }
  if (doc.bbox.length !== 4) throw new Error(`${file}: bbox does not have four values`);
  const layers = {};
  for (const key of CityBin.LAYERS) layers[key] = layerOf(doc[key], key);
  return {
    name: doc.name,
    province: doc.province,
    kind: doc.kind,
    osmRelation: doc.osmRelation,
    origin: { lat: doc.origin.lat, lon: doc.origin.lon },
    areaKm2: doc.areaKm2,
    bbox: doc.bbox,
    problems: doc.problems,
    layers,
  };
}

function verifyLayer(list, layer, lines, where) {
  if (layer.ends.length !== list.length) throw new Error(`${where}: entry count differs`);
  let from = 0;
  for (let e = 0; e < list.length; e++) {
    const item = lines ? list[e].p : list[e];
    const end = layer.ends[e];
    if (item.length !== (end - from) * 2) throw new Error(`${where}: entry ${e} point count differs`);
    for (let k = 0; k < item.length; k++) {
      if (item[k] !== layer.pts[2 * from + k] / 10) throw new Error(`${where}: entry ${e} value ${k} differs`);
    }
    if (lines) {
      const tagOk = list[e].c === undefined
        ? layer.text.tag[e] === 0
        : layer.text.strings[layer.text.tag[e] - 1] === list[e].c;
      const nameOk = list[e].n === undefined
        ? layer.text.name[e] === 0
        : layer.text.strings[layer.text.name[e] - 1] === list[e].n;
      if (!tagOk || !nameOk) throw new Error(`${where}: entry ${e} tag or name differs`);
    }
    from = end;
  }
  if (from * 2 !== layer.pts.length) throw new Error(`${where}: point total differs`);
}

// Checks the decoded city against the JSON it came from. Any difference throws.
function verify(doc, back, file) {
  const same = (a, b, what) => {
    if (a !== b) throw new Error(`${file}: ${what} differs after conversion`);
  };
  same(doc.name, back.name, 'name');
  same(doc.province, back.province, 'province');
  same(doc.kind, back.kind, 'kind');
  same(doc.osmRelation, back.osmRelation, 'osmRelation');
  same(doc.origin.lat, back.origin.lat, 'origin.lat');
  same(doc.origin.lon, back.origin.lon, 'origin.lon');
  same(doc.areaKm2, back.areaKm2, 'areaKm2');
  for (let i = 0; i < 4; i++) same(doc.bbox[i], back.bbox[i], 'bbox');
  same(doc.problems.length, back.problems.length, 'problem count');
  for (let i = 0; i < doc.problems.length; i++) same(doc.problems[i], back.problems[i], 'problem');
  for (const key of CityBin.LAYERS) {
    verifyLayer(doc[key], back.layers[key], LINE_LAYERS.includes(key), `${file}: ${key}`);
  }
}

// Converts every city of an extract folder. Writes one .bin per city, plus index.json and report.json.
function convertDir(inDir, outDir, options = {}) {
  const log = options.log || (() => {});
  if (path.resolve(inDir) === path.resolve(outDir)) throw new Error('the output folder must not be the input folder');
  const index = JSON.parse(fs.readFileSync(path.join(inDir, 'index.json'), 'utf8'));
  const report = JSON.parse(fs.readFileSync(path.join(inDir, 'report.json'), 'utf8'));
  const out = [];
  for (const entry of index) {
    const doc = JSON.parse(fs.readFileSync(path.join(inDir, entry.file), 'utf8'));
    const sections = {};
    const bytes = CityBin.encode(cityFromJson(doc, entry.file), sections);
    verify(doc, CityBin.decode(bytes), entry.file);
    const file = entry.file.replace(/\.json$/, '.bin');
    const target = path.join(outDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    out.push({ ...entry, file, bytes: bytes.length, buildingBytes: sections.buildings });
    log(`${file} ${bytes.length}`);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const result = {
    ...report,
    format: `NSCB v${CityBin.VERSION}`,
    cities: out.length,
    totalBytes: out.reduce((sum, c) => sum + c.bytes, 0),
    buildingBytes: out.reduce((sum, c) => sum + c.buildingBytes, 0),
  };
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(out, null, 1), 'utf8');
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(result, null, 1), 'utf8');
  return result;
}

module.exports = { convertDir };

if (require.main === module) {
  const [inDir, outDir] = process.argv.slice(2);
  if (!inDir || !outDir) {
    console.error('usage: node tools/osm/to-binary.cjs <json-dir> <bin-dir>');
    process.exit(2);
  }
  const report = convertDir(inDir, outDir, { log: (m) => console.log(m) });
  console.log(`cities ${report.cities}, bytes ${report.totalBytes}, buildings ${report.buildingBytes}`);
}
