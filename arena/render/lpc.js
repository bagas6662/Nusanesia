// LPC survivors: picks the layers for a look, tints the colour layers, and stacks them into one sheet per look.
// Everything above the browser section is pure, so node runs it in the tests.
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaLpc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const INDEX_URL = 'assets/lpc/index.json';
  const LAYER_DIR = 'assets/lpc/';
  // Same defaults as DEFAULT_LOOK in ui/profile.js.
  const FALLBACK = {
    gender: 'male',
    hair: 'short',
    accessory: 'none',
    skin: '#e3b08a',
    hairColor: '#4d3424',
    jacket: '#4b5a3c',
    top: 'cardigan',
  };
  // Drawing order, bottom first. The hat is last, so it sits over the hair.
  const LAYER_ORDER = ['body', 'legs', 'feet', 'torso', 'head', 'hair', 'hat'];
  const BODIES = {
    male: {
      body: 'body-bodies-male.png',
      head: 'head-heads-human-male.png',
      legs: 'legs-pants-male.png',
      feet: 'feet-boots-basic-male.png',
    },
    female: {
      body: 'body-bodies-female.png',
      head: 'head-heads-human-female.png',
      legs: 'legs-pants-thin.png',
      feet: 'feet-boots-basic-thin.png',
    },
  };
  // One torso layer per clothing style. The body's suffix is added to the file name.
  const TOP_FILES = {
    cardigan: 'torso-clothes-longsleeve-longsleeve2_cardigan',
    buttoned: 'torso-clothes-longsleeve-longsleeve2_buttoned',
    polo: 'torso-clothes-longsleeve-longsleeve2_polo',
    longsleeve: 'torso-clothes-longsleeve-longsleeve',
    chainmail: 'torso-chainmail',
    leather: 'torso-armour-leather',
  };
  // One hair layer per style.
  const HAIR_FILES = {
    short: 'hair-parted_side_bangs.png',
    tied: 'hair-extensions-ties-high_bun.png',
    long: 'hair-curly_long.png',
    bald: 'hair-balding.png',
  };
  // The mask is a hood over the head and the sides of the face, the nearest LPC layer to a face covering.
  const HAT_FILES = { none: null, cap: 'hat-cloth-leather_cap.png', mask: 'hat-cloth-hood.png' };
  // Skin moves only where its hue is near the base and it has some colour, so eye whites keep their colour.
  const SKIN_BAND = { hue: 0.06, minSat: 0.15 };
  // The base colour is taken from mid-tones, so dark outlines and near-white highlights do not set it.
  const BASE_LIGHT = { min: 0.15, max: 0.85 };
  const LOOK_CAP = 6;
  const TINT_CAP = 12;

  const has = (table, key) => Object.prototype.hasOwnProperty.call(table, key);
  const clamp01 = (x) => Math.min(1, Math.max(0, x));

  function parseHex(hex) {
    const match = /^#([0-9a-f]{6})$/i.exec(typeof hex === 'string' ? hex : '');
    if (!match) return null;
    const n = parseInt(match[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function rgbToHsl(r, g, b) {
    const R = r / 255;
    const G = g / 255;
    const B = b / 255;
    const max = Math.max(R, G, B);
    const min = Math.min(R, G, B);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return { h: 0, s: 0, l };
    const s = d / (1 - Math.abs(2 * l - 1));
    let h;
    if (max === R) h = (G - B) / d;
    else if (max === G) h = (B - R) / d + 2;
    else h = (R - G) / d + 4;
    return { h: (((h / 6) % 1) + 1) % 1, s, l };
  }

  function hslToRgb(h, s, l) {
    const L = clamp01(l);
    const S = clamp01(s);
    if (S === 0) {
      const v = Math.round(L * 255);
      return [v, v, v];
    }
    const q = L < 0.5 ? L * (1 + S) : L + S - L * S;
    const p = 2 * L - q;
    const channel = (t) => {
      const u = ((t % 1) + 1) % 1;
      let v = p;
      if (u < 1 / 6) v = p + (q - p) * 6 * u;
      else if (u < 1 / 2) v = q;
      else if (u < 2 / 3) v = p + (q - p) * (2 / 3 - u) * 6;
      return Math.round(clamp01(v) * 255);
    };
    return [channel(h + 1 / 3), channel(h), channel(h - 1 / 3)];
  }

  function hexToHsl(hex) {
    const rgb = parseHex(hex);
    return rgb ? rgbToHsl(rgb[0], rgb[1], rgb[2]) : null;
  }

  // The most common opaque mid-tone of a layer, which stands for its base colour.
  function dominantColour(data) {
    const counts = new Map();
    let best = null;
    let bestCount = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const light = (Math.max(data[i], data[i + 1], data[i + 2]) + Math.min(data[i], data[i + 1], data[i + 2])) / 510;
      if (light < BASE_LIGHT.min || light > BASE_LIGHT.max) continue;
      const key = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
      const count = (counts.get(key) || 0) + 1;
      counts.set(key, count);
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    }
    return best === null ? null : rgbToHsl((best >> 16) & 255, (best >> 8) & 255, best & 255);
  }

  function inBand(c, base, band) {
    const d = Math.abs(c.h - base.h);
    return Math.min(d, 1 - d) <= band.hue && c.s >= band.minSat;
  }

  // Lightness below the base scales with the target, so darks stay dark. Above it, the range is squeezed
  // so highlights do not clip to white.
  function shiftLight(l, base, target) {
    if (l <= base.l) return (l * target.l) / base.l;
    return target.l + (l - base.l) * Math.min(1, (1 - target.l) / (1 - base.l));
  }

  // Every pixel takes the target hue and saturation, and its lightness follows shiftLight. The shading keeps
  // its order. A layer with several colours comes out as one colour family.
  function recolourPixels(data, base, target, band) {
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] === 0) continue;
      const c = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (band && !inBand(c, base, band)) continue;
      const [r, g, b] = hslToRgb(target.h, target.s, shiftLight(c.l, base, target));
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
    return data;
  }

  // Fills in anything missing or unknown, so one look always gets the same layers.
  function normalizeLook(look) {
    const v = look && typeof look === 'object' ? look : {};
    const colour = (value, fallback) => (parseHex(value) ? value : fallback);
    return {
      gender: v.gender === 'female' ? 'female' : 'male',
      hair: has(HAIR_FILES, v.hair) ? v.hair : FALLBACK.hair,
      accessory: has(HAT_FILES, v.accessory) ? v.accessory : FALLBACK.accessory,
      top: has(TOP_FILES, v.top) ? v.top : FALLBACK.top,
      skin: colour(v.skin, FALLBACK.skin),
      hairColor: colour(v.hairColor, FALLBACK.hairColor),
      jacket: colour(v.jacket, FALLBACK.jacket),
    };
  }

  // The layers of a look, bottom first. Colour layers carry the colour they are tinted to.
  function pickLayers(look) {
    const v = normalizeLook(look);
    const set = BODIES[v.gender];
    const parts = [
      { slot: 'body', file: set.body, tint: { kind: 'skin', hex: v.skin } },
      { slot: 'legs', file: set.legs },
      { slot: 'feet', file: set.feet },
      { slot: 'torso', file: `${TOP_FILES[v.top]}-${v.gender}.png`, tint: { kind: 'jacket', hex: v.jacket } },
      { slot: 'head', file: set.head, tint: { kind: 'skin', hex: v.skin } },
      { slot: 'hair', file: HAIR_FILES[v.hair], tint: { kind: 'hair', hex: v.hairColor } },
    ];
    if (HAT_FILES[v.accessory]) parts.push({ slot: 'hat', file: HAT_FILES[v.accessory] });
    return parts;
  }

  // The rectangle of one cell inside the sheet, past its gutter.
  function cellRect(layout, dir, frame) {
    return {
      x: frame * (layout.w + 2 * layout.pad) + layout.pad,
      y: dir * (layout.h + 2 * layout.pad) + layout.pad,
      w: layout.w,
      h: layout.h,
    };
  }

  function lookKey(look) {
    return JSON.stringify(normalizeLook(look));
  }

  // Browser only from here on. The tests use the functions above.
  let sheetIndex = null;
  let indexRequest = null;
  const images = new Map(); // file -> { image, ready, promise }
  const baseColours = new Map(); // file -> base colour, or null when the layer has no opaque pixels
  const tinted = new Map(); // file|kind|colour -> canvas, newest last
  const looks = new Map(); // look key -> cut sheet, newest last

  // Keeps at most `cap` entries, dropping the oldest first.
  function remember(map, key, value, cap) {
    map.delete(key);
    map.set(key, value);
    while (map.size > cap) map.delete(map.keys().next().value);
    return value;
  }

  function recall(map, key) {
    if (!map.has(key)) return undefined;
    const value = map.get(key);
    map.delete(key);
    map.set(key, value);
    return value;
  }

  function loadIndex() {
    if (!indexRequest) {
      indexRequest = fetch(INDEX_URL)
        .then((response) => response.json())
        .then((data) => {
          sheetIndex = data;
          return data;
        });
    }
    return indexRequest;
  }

  function loadLayer(file) {
    if (!images.has(file)) {
      const entry = { image: new Image(), ready: false, promise: null };
      entry.promise = new Promise((resolve, reject) => {
        entry.image.onload = () => {
          entry.ready = true;
          resolve();
        };
        entry.image.onerror = () => {
          console.error(`LPC layer did not load: ${file}`);
          reject(new Error(file));
        };
      });
      entry.promise.catch(() => {});
      entry.image.src = LAYER_DIR + file;
      images.set(file, entry);
    }
    return images.get(file);
  }

  function canvasOf(width, height) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function pixelsOf(image) {
    const canvas = canvasOf(image.naturalWidth, image.naturalHeight);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height);
  }

  function baseOf(file, image) {
    if (!baseColours.has(file)) baseColours.set(file, dominantColour(pixelsOf(image).data));
    return baseColours.get(file);
  }

  // The layer as an image, or a tinted canvas when it has a colour. Null while its PNG is still loading.
  function layerCanvas(part) {
    const entry = loadLayer(part.file);
    if (!entry.ready) return null;
    const target = part.tint ? hexToHsl(part.tint.hex) : null;
    if (!target) return entry.image;
    const key = `${part.file}|${part.tint.kind}|${part.tint.hex}`;
    const hit = recall(tinted, key);
    if (hit) return hit;
    const base = baseOf(part.file, entry.image);
    if (!base) return entry.image;
    const pixels = pixelsOf(entry.image);
    recolourPixels(pixels.data, base, target, part.tint.kind === 'skin' ? SKIN_BAND : null);
    const out = canvasOf(pixels.width, pixels.height);
    out.getContext('2d').putImageData(pixels, 0, 0);
    return remember(tinted, key, out, TINT_CAP);
  }

  // Stacks the layers into one cut sheet: a canvas per cell, indexed by direction and then frame.
  function buildSheet(sources, layout, heads) {
    const cells = layout.dirs.map((_, dir) =>
      Array.from({ length: layout.frames }, (_, frame) => {
        const rect = cellRect(layout, dir, frame);
        const canvas = canvasOf(layout.w, layout.h);
        const ctx = canvas.getContext('2d');
        for (const source of sources) ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
        return canvas;
      }),
    );
    return { layout, cells, heads: heads || null };
  }

  // The cut sheet for a look, or null while the index or one of its layers is still loading.
  function composed(look) {
    if (!sheetIndex) {
      loadIndex().catch(() => {});
      return null;
    }
    const key = lookKey(look);
    const hit = recall(looks, key);
    if (hit) return hit;
    const sources = pickLayers(look).map(layerCanvas);
    if (sources.some((source) => !source)) return null;
    const heads = sheetIndex.heads && sheetIndex.heads[normalizeLook(look).gender];
    return remember(looks, key, buildSheet(sources, sheetIndex.layout, heads), LOOK_CAP);
  }

  // The cut sheet for a look once its index and layers have loaded. Rejects if a layer fails.
  function composedAsync(look) {
    return loadIndex()
      .then(() => Promise.all(pickLayers(look).map((part) => loadLayer(part.file).promise)))
      .then(() => composed(look));
  }

  return {
    LAYER_ORDER,
    SKIN_BAND,
    normalizeLook,
    pickLayers,
    cellRect,
    parseHex,
    hexToHsl,
    rgbToHsl,
    hslToRgb,
    dominantColour,
    recolourPixels,
    composed,
    composedAsync,
  };
});
