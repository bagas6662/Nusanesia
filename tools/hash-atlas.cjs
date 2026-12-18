const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const ATLAS_FILES = ['atlas.js', 'map.js', 'regions.js', 'places.js', 'leaflet.js', 'leaflet.css'];

function hashAtlas(root) {
  const out = {};
  for (const name of ATLAS_FILES) {
    // Windows autocrlf checkouts write CRLF; fold it so hashes match the repo.
    const text = fs.readFileSync(path.join(root, name), 'latin1').replace(/\r\n/g, '\n');
    out[name] = crypto.createHash('sha256').update(text, 'latin1').digest('hex');
  }
  return out;
}

module.exports = { hashAtlas, ATLAS_FILES };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const result = hashAtlas(root);
  if (process.argv.includes('--write')) {
    fs.writeFileSync(path.join(root, 'tests', 'atlas-baseline.json'), JSON.stringify(result, null, 2) + '\n');
    console.log('baseline written: ' + Object.keys(result).length + ' files');
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
}
