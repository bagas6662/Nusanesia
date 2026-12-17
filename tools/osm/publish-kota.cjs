'use strict';

// Copies the kota city maps from an extract into data/kota, with an index the atlas and the game read.
// Usage: node tools/osm/publish-kota.cjs <java-bin-dir> <out-dir>
// Kabupaten are not copied: the atlas does not play them yet.

const fs = require('node:fs');
const path = require('node:path');

const REGIONS_FILE = path.join(__dirname, '..', '..', 'regions.js');
// The extract names a province as OSM does. The atlas uses these names for its codes.
const PROVINCE_ALIAS = { 'Daerah Khusus Ibukota Jakarta': 'DKI Jakarta' };
// OSM spells these kota differently from regions.js. The atlas spelling is kept.
const CITY_ALIAS = {
  'Kota Lubuklinggau': 'Kota Lubuk Linggau',
  'Kota Tanjung Balai': 'Kota Tanjungbalai',
  'Kota Baubau': 'Kota Bau Bau',
  'Kota Palangka Raya': 'Kota Palangkaraya',
  'Kota Pangkalpinang': 'Kota Pangkal Pinang',
  'Kota Tanjungpinang': 'Kota Tanjung Pinang',
};
// The extract left these kota under "Tanpa provinsi", so they are placed here.
const CITY_PROVINCE = {
  'Kota Batam': 'Kepulauan Riau',
  'Kota Tanjungpinang': 'Kepulauan Riau',
  'Kota Tarakan': 'Kalimantan Utara',
};

// regions.js is a browser script with one array literal, so the array is read as JSON.
function loadRegions(file = REGIONS_FILE) {
  const text = fs.readFileSync(file, 'utf8');
  return JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
}

const lower = (s) => s.replace(/\s+/g, ' ').trim().toLowerCase();

// The name the atlas uses for a kota. The atlas writes Jakarta's kota as "Kota Administrasi Jakarta ...".
function atlasName(osmName, cities) {
  const name = CITY_ALIAS[osmName] || osmName;
  const wanted = [lower(name), lower(name).replace(/^kota /, 'kota administrasi ')];
  for (const want of wanted) {
    const hit = cities.find((c) => lower(c) === want);
    if (hit) return hit.trim();
  }
  throw new Error(`no atlas name for ${osmName}`);
}

// The origin of a city file, from its header: magic, version, then the origin as two doubles.
function originOf(file) {
  const fd = fs.openSync(file, 'r');
  try {
    const head = Buffer.alloc(22);
    fs.readSync(fd, head, 0, head.length, 0);
    if (head.toString('latin1', 0, 4) !== 'NSCB') throw new Error(`${file} is not a city file`);
    return { lat: head.readDoubleLE(6), lon: head.readDoubleLE(14) };
  } finally {
    fs.closeSync(fd);
  }
}

function publishKota(inDir, outDir, regions = loadRegions()) {
  if (path.resolve(inDir) === path.resolve(outDir)) throw new Error('the output folder must not be the input folder');
  const index = JSON.parse(fs.readFileSync(path.join(inDir, 'index.json'), 'utf8'));
  const out = [];
  for (const entry of index) {
    if (entry.kind !== 'kota') continue;
    const province = regions.find((r) => r.name === (CITY_PROVINCE[entry.name] || PROVINCE_ALIAS[entry.province] || entry.province));
    if (!province) throw new Error(`no province for ${entry.name}: ${entry.province}`);
    const src = path.join(inDir, entry.file);
    const dst = path.join(outDir, entry.file);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    if (fs.statSync(dst).size !== entry.bytes) throw new Error(`${entry.file} was not copied whole`);
    const { lat, lon } = originOf(dst);
    out.push({
      name: atlasName(entry.name, province.cities),
      province: province.code,
      file: entry.file.replace(/\\/g, '/'),
      bytes: entry.bytes,
      buildings: entry.buildings,
      lat,
      lon,
    });
  }
  out.sort((a, b) => a.province.localeCompare(b.province) || a.name.localeCompare(b.name));
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(out, null, 1), 'utf8');
  return out;
}

module.exports = { publishKota, atlasName, originOf, loadRegions };

if (require.main === module) {
  const [inDir, outDir] = process.argv.slice(2);
  if (!inDir || !outDir) {
    console.error('usage: node tools/osm/publish-kota.cjs <java-bin-dir> <out-dir>');
    process.exit(2);
  }
  const out = publishKota(inDir, outDir);
  const bytes = out.reduce((sum, c) => sum + c.bytes, 0);
  console.log(`kota ${out.length}, bytes ${bytes}`);
}
