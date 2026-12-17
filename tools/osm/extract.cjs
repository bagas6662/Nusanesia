'use strict';

// Builds one map per kota or kabupaten from an OpenStreetMap PBF extract.
// Each city gets its outline (with holes), roads, waterways, water, green areas and buildings,
// in metres from its own centre. The data is ODbL: show "© OpenStreetMap contributors" wherever it appears.

const fs = require('node:fs');
const path = require('node:path');
const { readPbf, tagsOf } = require('./pbf.cjs');
const G = require('./geo.cjs');

const PROVINCE_LEVEL = '4';
const CITY_LEVEL = '5';
const MARGIN_DEG = 0.02; // about 2 km, so a road crossing the batch edge still resolves
const TEST_DEG = 0.00005; // about 5 m, only used for point-in-city tests
const TOLERANCE_M = { outline: 2, roads: 0.5, waterways: 1, water: 1, green: 1, buildings: 0.3 };
const BATANG_ID = 9686825; // Kabupaten Batang: no tag in OSM names its kind, so it is set here
const LANGSA_ID = 8922311; // Kota Langsa: OSM tags it "Kabupaten Langsa", which does not exist, so it is set here
const LICENCE = 'Data © OpenStreetMap contributors, ODbL 1.0: https://www.openstreetmap.org/copyright';

const ROAD_CLASSES = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link',
  'secondary', 'secondary_link', 'tertiary', 'tertiary_link', 'unclassified',
  'residential', 'living_street', 'service', 'road',
]);
const WATERWAY_LINES = new Set(['river', 'canal']);
const WATER_LANDUSE = new Set(['reservoir', 'basin']);
const GREEN_LANDUSE = new Set([
  'forest', 'grass', 'meadow', 'farmland', 'orchard', 'village_green', 'recreation_ground', 'allotments',
]);
const GREEN_LEISURE = new Set(['park', 'garden']);
const INTERESTING = new Set(['highway', 'waterway', 'building', 'natural', 'water', 'landuse', 'leisure']);

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const toFlat = (points) => points.flatMap((p) => [p.x, p.y]);

function slug(text) {
  return (
    text
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'x'
  );
}

// Index of v in a sorted typed array, or -1.
function bsearch(arr, v) {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const x = arr[mid];
    if (x === v) return mid;
    if (x < v) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

// A typed array that grows as values are pushed, so a pass does not need its size up front.
class Grow {
  constructor(Type) {
    this.Type = Type;
    this.buf = new Type(1 << 16);
    this.n = 0;
  }

  push(v) {
    if (this.n === this.buf.length) {
      const bigger = new this.Type(this.buf.length * 2);
      bigger.set(this.buf);
      this.buf = bigger;
    }
    this.buf[this.n++] = v;
  }

  view() {
    return this.buf.subarray(0, this.n);
  }
}

// Node positions for one batch, in id order. The file lists nodes in id order, so the store is
// sorted as it fills. Fixed-size chunks mean growing never copies the batch.
const CHUNK_BITS = 22;
const CHUNK_MASK = (1 << CHUNK_BITS) - 1;

class NodeStore {
  constructor() {
    this.ids = [];
    this.lat = [];
    this.lon = [];
    this.n = 0;
    this.last = -Infinity;
  }

  // Coordinates are in units of 1e-7 degree.
  add(id, lat7, lon7) {
    if (id <= this.last) throw new Error('OSM: nodes are not in id order');
    this.last = id;
    const c = this.n >>> CHUNK_BITS;
    if (c === this.ids.length) {
      this.ids.push(new Float64Array(1 << CHUNK_BITS));
      this.lat.push(new Int32Array(1 << CHUNK_BITS));
      this.lon.push(new Int32Array(1 << CHUNK_BITS));
    }
    const o = this.n & CHUNK_MASK;
    this.ids[c][o] = id;
    this.lat[c][o] = lat7;
    this.lon[c][o] = lon7;
    this.n++;
  }

  idAt(i) {
    return this.ids[i >>> CHUNK_BITS][i & CHUNK_MASK];
  }

  latAt(i) {
    return this.lat[i >>> CHUNK_BITS][i & CHUNK_MASK];
  }

  lonAt(i) {
    return this.lon[i >>> CHUNK_BITS][i & CHUNK_MASK];
  }

  find(id) {
    let lo = 0;
    let hi = this.n - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1;
      const x = this.idAt(mid);
      if (x === id) return mid;
      if (x < id) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }
}

// The features of one kind in one city. Coordinates are integers in tenths of a metre and labels are
// small indexes, so a dense city does not hold one JavaScript object per feature.
class FeatureList {
  constructor() {
    this.pts = new Grow(Int32Array);
    this.ends = new Grow(Uint32Array);
    this.labelOf = new Grow(Uint32Array);
    this.labels = [];
    this.labelIndex = new Map();
  }

  add(flatMetres, label) {
    for (const v of flatMetres) this.pts.push(Math.round(v * 10));
    this.ends.push(this.pts.n);
    let id = this.labelIndex.get(label);
    if (id === undefined) {
      id = this.labels.length;
      this.labels.push(label);
      this.labelIndex.set(label, id);
    }
    this.labelOf.push(id);
  }

  // Yields { flat, label } with flat in metres.
  *each() {
    const pts = this.pts.view();
    const ends = this.ends.view();
    const labelOf = this.labelOf.view();
    let start = 0;
    for (let f = 0; f < ends.length; f++) {
      yield { flat: Array.from(pts.subarray(start, ends[f]), (v) => v / 10), label: this.labels[labelOf[f]] };
      start = ends[f];
    }
  }
}

// Which feature kind a way is, or null when the map does not use it.
function classify(tags, closed) {
  if (ROAD_CLASSES.has(tags.highway)) return 'roads';
  if (WATERWAY_LINES.has(tags.waterway)) return 'waterways';
  if (!closed) return null;
  if (tags.building && tags.building !== 'no') return 'buildings';
  if (tags.natural === 'water' || tags.water || WATER_LANDUSE.has(tags.landuse)) return 'water';
  if (GREEN_LANDUSE.has(tags.landuse) || GREEN_LEISURE.has(tags.leisure) || tags.natural === 'wood') return 'green';
  return null;
}

// Checks keys before building a tag object, since most ways are not kept.
function hasInteresting(way) {
  for (let i = 0; i < way.keys.length; i++) {
    if (INTERESTING.has(way.strings[way.keys[i]])) return true;
  }
  return false;
}

// Node refs to flat [lon, lat, ...] runs in degrees, using only nodes held in the batch.
// A line breaks where a node is missing and keeps each piece. An area needs every node.
function resolve(store, refs, isLine) {
  const runs = [];
  let run = [];
  for (const ref of refs) {
    const i = store.find(ref);
    if (i < 0) {
      if (!isLine) return [];
      if (run.length) runs.push(run);
      run = [];
    } else {
      run.push(store.lonAt(i) * 1e-7, store.latAt(i) * 1e-7);
    }
  }
  if (run.length) runs.push(run);
  if (!isLine && runs.length === 1) runs[0].length -= 2; // the closing node repeats the first
  return runs;
}

// Flat [lon, lat, ...] in degrees to simplified, rounded metres. Null when too few points survive.
function shapeFlat(flat, proj, tolerance, minPoints) {
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push(proj(flat[i + 1], flat[i]));
  const kept = G.simplify(pts, tolerance);
  if (kept.length < minPoints) return null;
  const out = [];
  for (const p of kept) out.push(round1(p.x), round1(p.y));
  return out;
}

function inside(city, p) {
  return city.test.outer.some((r) => G.pointInRing(p, r)) && !city.test.holes.some((r) => G.pointInRing(p, r));
}

// Gives a feature to the one city whose outline holds the centre of its points.
function place(cities, kind, tags, flat) {
  if (flat.length < 4) return;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < flat.length; i += 2) {
    sx += flat[i];
    sy += flat[i + 1];
  }
  const n = flat.length / 2;
  const centre = { x: sx / n, y: sy / n };
  for (const city of cities) {
    const b = city.deg;
    if (centre.x < b.minX || centre.x > b.maxX || centre.y < b.minY || centre.y > b.maxY) continue;
    if (!inside(city, centre)) continue;
    const line = kind === 'roads' || kind === 'waterways';
    const shaped = shapeFlat(flat, city.frame.proj, TOLERANCE_M[kind], line ? 2 : 3);
    if (shaped) city.features[kind].add(shaped, line ? JSON.stringify([tags.highway ?? null, tags.name ?? null]) : '');
    return;
  }
}

function areaM2(rings, proj) {
  return rings.reduce((sum, ring) => sum + G.ringArea(ring.map((p) => proj(p.y, p.x))), 0);
}

// Adds the bbox, the local projection, the area and the test shapes to a city.
function prepare(city) {
  city.deg = G.bboxOf(city.outer.flat());
  const lat0 = (city.deg.minY + city.deg.maxY) / 2;
  const lon0 = (city.deg.minX + city.deg.maxX) / 2;
  city.frame = { lat0, lon0, proj: G.localProjection(lat0, lon0) };
  const { proj } = city.frame;
  city.areaKm2 = (areaM2(city.outer, proj) - areaM2(city.holes, proj)) / 1e6;
  city.test = {
    outer: city.outer.map((r) => G.simplify(r, TEST_DEG)),
    holes: city.holes.map((r) => G.simplify(r, TEST_DEG)),
  };
  city.features = {
    roads: new FeatureList(),
    waterways: new FeatureList(),
    water: new FeatureList(),
    green: new FeatureList(),
    buildings: new FeatureList(),
  };
  return city;
}

// The province whose outline holds most of a city's outline points.
function provinceFor(city, provinces) {
  const all = city.outer.flat();
  const step = Math.max(1, Math.floor(all.length / 60));
  let best = null;
  let bestHits = 0;
  for (const province of provinces) {
    let hits = 0;
    for (let i = 0; i < all.length; i += step) {
      if (province.test.outer.some((r) => G.pointInRing(all[i], r))) hits++;
    }
    if (hits > bestHits) {
      best = province;
      bestHits = hits;
    }
  }
  return best;
}

// Every admin_level 5 relation is a kota or kabupaten. One whose tags do not say which is skipped.
function chooseCities(boundaries, provinces) {
  const skipped = [];
  const cities = [];
  for (const b of boundaries) {
    if (b.level !== CITY_LEVEL) continue;
    if (!b.kind || !b.outer.length) {
      skipped.push({ id: b.id, name: b.name, reason: b.kind ? b.problems.join('; ') : 'no kota or kabupaten tag' });
      continue;
    }
    const city = prepare(b);
    const province = provinceFor(city, provinces);
    city.province = province ? province.name : 'Tanpa provinsi';
    cities.push(city);
  }
  return { cities, skipped };
}

// The box that holds every city of a batch, widened so roads crossing its edge still resolve.
function batchBox(cities) {
  const box = { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity };
  for (const c of cities) {
    box.minLat = Math.min(box.minLat, c.deg.minY);
    box.maxLat = Math.max(box.maxLat, c.deg.maxY);
    box.minLon = Math.min(box.minLon, c.deg.minX);
    box.maxLon = Math.max(box.maxLon, c.deg.maxX);
  }
  return {
    minLat: box.minLat - MARGIN_DEG,
    maxLat: box.maxLat + MARGIN_DEG,
    minLon: box.minLon - MARGIN_DEG,
    maxLon: box.maxLon + MARGIN_DEG,
  };
}

// "Kota" or "Kabupaten" at the start of a tag value. Wikipedia values carry an "id:" prefix.
const kindWordOf = (text) => (/^(?:id:)?(Kota|Kabupaten)\b/.exec(text || '') || [])[1] || null;

// Kind and display name of an admin_level 5 relation, or null when no tag says which kind it is.
// The kind comes from the official name, then the name, then the Wikipedia title.
function cityTitle(t, id) {
  let word = kindWordOf(t.official_name) || kindWordOf(t.name) || kindWordOf(t.wikipedia);
  if (!word && id === BATANG_ID) word = 'Kabupaten';
  if (id === LANGSA_ID) word = 'Kota';
  if (!word) return null;
  let name = (t.name || '').replace(/^Kab /, 'Kabupaten ');
  if (!kindWordOf(name)) name = `${word} ${name}`;
  return { kind: word === 'Kota' ? 'kota' : 'kabupaten', name: name.trim() };
}

// Pass 1: boundary relations at the province and city levels.
function scanBoundaries(pbfPath) {
  const rels = [];
  readPbf(pbfPath, {
    relation: (r) => {
      if (!r.keys.length) return;
      const t = tagsOf(r);
      if (t.boundary !== 'administrative') return;
      if (t.admin_level !== PROVINCE_LEVEL && t.admin_level !== CITY_LEVEL) return;
      const outer = [];
      const inner = [];
      for (const m of r.members) {
        if (m.type !== 'way') continue;
        if (m.role === 'inner') inner.push(m.ref);
        else if (m.role === 'outer' || m.role === '') outer.push(m.ref);
      }
      const title = t.admin_level === CITY_LEVEL ? cityTitle(t, r.id) : null;
      rels.push({
        id: r.id,
        name: title?.name ?? (t.name || ''),
        kind: title?.kind ?? null,
        level: t.admin_level,
        outer,
        inner,
      });
    },
  });
  return rels;
}

// Pass 2: the refs of the member ways of those relations.
function scanWays(pbfPath, wanted) {
  const refs = new Map();
  readPbf(pbfPath, {
    way: (w) => {
      if (wanted.has(w.id)) refs.set(w.id, w.refs);
    },
  });
  return refs;
}

// Pass 3: positions of the nodes in ids (sorted, unique), merged in one walk of the file.
function scanNodeList(pbfPath, ids) {
  const lat = new Int32Array(ids.length);
  const lon = new Int32Array(ids.length);
  const found = new Uint8Array(ids.length);
  let at = 0;
  let last = -Infinity;
  readPbf(pbfPath, {
    node: (n) => {
      if (n.id <= last) throw new Error('OSM: nodes are not in id order, the merge cannot run');
      last = n.id;
      while (at < ids.length && ids[at] < n.id) at++;
      if (at < ids.length && ids[at] === n.id) {
        lat[at] = Math.round(n.lat * 1e7);
        lon[at] = Math.round(n.lon * 1e7);
        found[at] = 1;
      }
    },
  });
  return { ids, lat, lon, found };
}

// Joins member ways into closed rings of {x: lon, y: lat}. Anything that does not close is recorded.
function ringsOf(wayIds, wayRefs, nodes, problems) {
  const pieces = [];
  let missing = 0;
  for (const id of wayIds) {
    const refs = wayRefs.get(id);
    if (refs) pieces.push(refs);
    else missing++;
  }
  if (missing) problems.push(`${missing} member way(s) missing from the extract`);
  const { rings, open } = G.joinRings(pieces);
  if (open.length) problems.push(`${open.length} piece(s) do not close`);
  const out = [];
  for (const ring of rings) {
    const pts = [];
    for (const id of ring) {
      const i = bsearch(nodes.ids, id);
      if (i < 0 || !nodes.found[i]) break;
      pts.push({ x: nodes.lon[i] * 1e-7, y: nodes.lat[i] * 1e-7 });
    }
    if (pts.length === ring.length) out.push(pts);
    else problems.push('a node is missing from the extract');
  }
  return out;
}

function buildBoundaries(rels, wayRefs, nodes) {
  return rels.map((rel) => {
    const problems = [];
    const outer = ringsOf(rel.outer, wayRefs, nodes, problems);
    const holes = ringsOf(rel.inner, wayRefs, nodes, problems);
    if (!outer.length) problems.push('no closed outline');
    return { id: rel.id, name: rel.name, kind: rel.kind, level: rel.level, outer, holes, problems };
  });
}

// Two walks for one province batch: first the nodes inside its box, then the ways that use them.
function scanFeatures(pbfPath, cities) {
  const box = batchBox(cities);
  const store = new NodeStore();
  readPbf(pbfPath, {
    node: (n) => {
      if (n.lat < box.minLat || n.lat > box.maxLat || n.lon < box.minLon || n.lon > box.maxLon) return;
      store.add(n.id, Math.round(n.lat * 1e7), Math.round(n.lon * 1e7));
    },
  });
  readPbf(pbfPath, {
    way: (w) => {
      if (!hasInteresting(w)) return;
      const tags = tagsOf(w);
      const refs = w.refs;
      const closed = refs.length > 3 && refs[0] === refs[refs.length - 1];
      const kind = classify(tags, closed);
      if (!kind) return;
      for (const flat of resolve(store, refs, kind === 'roads' || kind === 'waterways')) {
        place(cities, kind, tags, flat);
      }
    },
  });
}

// Writes one city as JSON and returns its index entry.
function writeCity(city, outDir, written) {
  const { proj } = city.frame;
  const f = city.features;
  const lines = (list) => Array.from(list.each(), ({ flat, label }) => {
    const [c, n] = JSON.parse(label);
    return { c: c ?? undefined, n: n ?? undefined, p: flat };
  });
  const areas = (list) => Array.from(list.each(), ({ flat }) => flat);
  const rings = (list) => list.map((r) => shapeFlat(toFlat(r), proj, TOLERANCE_M.outline, 3)).filter(Boolean);
  const box = G.bboxOf(city.outer.flat().map((p) => proj(p.y, p.x)));
  const doc = {
    name: city.name,
    province: city.province,
    kind: city.kind,
    osmRelation: city.id,
    origin: { lat: Number(city.frame.lat0.toFixed(6)), lon: Number(city.frame.lon0.toFixed(6)) },
    areaKm2: round2(city.areaKm2),
    bbox: [round1(box.minX), round1(box.minY), round1(box.maxX), round1(box.maxY)],
    outline: rings(city.outer),
    holes: rings(city.holes),
    roads: lines(f.roads),
    waterways: lines(f.waterways),
    water: areas(f.water),
    green: areas(f.green),
    buildings: areas(f.buildings),
    problems: city.problems,
  };
  let rel = `${slug(city.province)}/${slug(city.name)}.json`;
  if (written.has(rel)) rel = `${slug(city.province)}/${slug(city.name)}-${city.id}.json`;
  written.add(rel);
  const text = JSON.stringify(doc);
  const file = path.join(outDir, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, 'utf8');
  return {
    name: city.name,
    province: city.province,
    file: rel,
    kind: city.kind,
    areaKm2: doc.areaKm2,
    roads: doc.roads.length,
    waterways: doc.waterways.length,
    water: doc.water.length,
    green: doc.green.length,
    buildings: doc.buildings.length,
    bytes: Buffer.byteLength(text, 'utf8'),
    buildingBytes: Buffer.byteLength(JSON.stringify(doc.buildings), 'utf8'),
    problems: city.problems,
  };
}

// Builds every city map in an OSM PBF extract. Writes one JSON file per city, plus index.json and report.json.
function extract(pbfPath, outDir, options = {}) {
  const log = options.log || (() => {});
  const passes = {};
  const timed = (label, fn) => {
    const started = Date.now();
    const result = fn();
    passes[label] = Number(((Date.now() - started) / 1000).toFixed(1));
    log(`${label}: ${passes[label]} s, rss ${Math.round(process.memoryUsage().rss / 1048576)} MB`);
    return result;
  };

  const rels = timed('relations', () => scanBoundaries(pbfPath));
  const wayIds = new Set();
  for (const r of rels) {
    for (const id of r.outer) wayIds.add(id);
    for (const id of r.inner) wayIds.add(id);
  }
  const wayRefs = timed('boundary ways', () => scanWays(pbfPath, wayIds));
  const nodeSet = new Set();
  for (const refs of wayRefs.values()) for (const id of refs) nodeSet.add(id);
  const nodeIds = Float64Array.from(nodeSet).sort();
  const nodes = timed('boundary nodes', () => scanNodeList(pbfPath, nodeIds));
  const boundaries = buildBoundaries(rels, wayRefs, nodes);

  const provinces = boundaries
    .filter((b) => b.level === PROVINCE_LEVEL && b.outer.length)
    .map((b) => ({ name: b.name, test: { outer: b.outer.map((r) => G.simplify(r, TEST_DEG * 10)) } }));
  const { cities, skipped } = chooseCities(boundaries, provinces);

  const groups = new Map();
  for (const c of cities) {
    if (!groups.has(c.province)) groups.set(c.province, []);
    groups.get(c.province).push(c);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const written = new Set();
  const index = [];
  for (const [province, list] of groups) {
    timed(`features ${province}`, () => scanFeatures(pbfPath, list));
    for (const city of list) {
      index.push(writeCity(city, outDir, written));
      city.features = null;
    }
  }
  index.sort((a, b) => a.file.localeCompare(b.file));

  const report = {
    licence: LICENCE,
    source: path.basename(pbfPath),
    cities: index.length,
    kinds: index.reduce((n, c) => ({ ...n, [c.kind]: (n[c.kind] || 0) + 1 }), {}),
    incomplete: index.filter((c) => c.problems.length).map((c) => ({ name: c.name, problems: c.problems })),
    skipped,
    totalBytes: index.reduce((sum, c) => sum + c.bytes, 0),
    buildingBytes: index.reduce((sum, c) => sum + c.buildingBytes, 0),
    passes,
  };
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1), 'utf8');
  return { ...report, index };
}

module.exports = { extract };

if (require.main === module) {
  const [pbfPath, outDir] = process.argv.slice(2);
  if (!pbfPath || !outDir) {
    console.error('usage: node tools/osm/extract.cjs <file.osm.pbf> <out-dir>');
    process.exit(2);
  }
  const report = extract(pbfPath, outDir, { log: (m) => console.log(m) });
  console.log(`cities ${report.cities}, incomplete ${report.incomplete.length}, bytes ${report.totalBytes}`);
}
