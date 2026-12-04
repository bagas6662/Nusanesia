(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaTiles = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Pixel tiles, 64 pixels square, painted in code so no image files are needed.
  // rumput, aspal and genting are the district tiles from the earlier version. The others follow their style.
  const NAMES = ['rumput', 'aspal', 'genting', 'dinding', 'jendela', 'pintu', 'peti', 'lantai', 'ubin'];

  function seeded(seed) {
    let s = seed >>> 0;
    return (n) => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 4294967296) * n);
    };
  }

  function rect(g, x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }

  // Rows of bricks or roof tiles. Each row is 8 pixels high, and every other row is offset by half a block.
  function courses(g, rnd, colors, seam) {
    for (let row = 0; row < 8; row++) {
      const y = row * 8;
      const shift = row % 2 ? 8 : 0;
      for (let x = shift - 16; x < 64; x += 16) {
        const x0 = Math.max(0, x);
        const x1 = Math.min(64, x + 16);
        if (x1 > x0) rect(g, x0, y, x1 - x0, 7, colors[rnd(colors.length)]);
      }
      for (let x = shift; x < 64; x += 16) rect(g, x, y, 1, 7, seam);
      rect(g, 0, y + 7, 64, 1, seam);
    }
  }

  const PAINT = {
    rumput(g, rnd) {
      rect(g, 0, 0, 64, 64, '#586348');
      for (let i = 0; i < 180; i++) rect(g, rnd(64), rnd(64), 1 + rnd(2), 1, rnd(2) ? '#6d7a52' : '#46503a');
      for (let i = 0; i < 40; i++) rect(g, rnd(64), rnd(64), 1, 2, '#74805a');
    },
    aspal(g, rnd) {
      rect(g, 0, 0, 64, 64, '#4b4a47');
      for (let i = 0; i < 220; i++) rect(g, rnd(64), rnd(64), 1 + rnd(2), 1, rnd(2) ? '#3c3b39' : '#5b5a55');
      for (let i = 0; i < 13; i++) rect(g, 21 + i, 28 + (i >> 2), 2, 1, '#393a37');
    },
    genting(g, rnd) {
      rect(g, 0, 0, 64, 64, '#8e4f38');
      courses(g, rnd, ['#9a5a40', '#8e4f38', '#7f4632'], '#5e3327');
      for (let row = 0; row < 8; row++) rect(g, 0, row * 8, 64, 1, '#b87656');
    },
    dinding(g, rnd) {
      rect(g, 0, 0, 64, 64, '#d5c39e');
      courses(g, rnd, ['#d5c39e', '#cdb995', '#dccca8'], '#b9a57f');
      rect(g, 0, 0, 64, 1, '#e6d9bb');
      rect(g, 0, 56, 64, 8, '#a8957a');
    },
    jendela(g) {
      rect(g, 0, 0, 64, 64, '#e8dcc0');
      rect(g, 4, 4, 56, 52, '#4f6f7a');
      rect(g, 6, 6, 3, 30, '#8fb0b5');
      rect(g, 10, 8, 1, 24, '#6b8f98');
      rect(g, 30, 4, 4, 52, '#e8dcc0');
      rect(g, 4, 30, 56, 3, '#e8dcc0');
      rect(g, 2, 56, 60, 6, '#8c7a62');
    },
    pintu(g, rnd) {
      rect(g, 0, 0, 64, 64, '#6e4a2f');
      for (let x = 0; x < 64; x += 16) rect(g, x, 0, 1, 64, '#55371f');
      for (const y of [8, 36]) {
        rect(g, 6, y, 26, 1, '#5b3b25');
        rect(g, 6, y + 22, 26, 1, '#5b3b25');
        rect(g, 6, y, 1, 23, '#5b3b25');
        rect(g, 31, y, 1, 23, '#5b3b25');
      }
      rect(g, 50, 30, 2, 5, '#d9b45c');
      for (let i = 0; i < 40; i++) rect(g, rnd(64), rnd(64), 1, 1, rnd(2) ? '#7a5636' : '#624028');
    },
    peti(g, rnd) {
      rect(g, 0, 0, 64, 64, '#8a6b3e');
      for (let y = 0; y < 64; y += 16) {
        rect(g, 0, y, 64, 1, '#6f5430');
        rect(g, 0, y + 1, 64, 1, '#a4824f');
      }
      for (const [x, y] of [[0, 0], [60, 0], [0, 60], [60, 60]]) rect(g, x, y, 4, 4, '#5e5a52');
      for (let i = 0; i < 30; i++) rect(g, rnd(64), rnd(64), 1, 1, '#7d5f36');
    },
    lantai(g, rnd) {
      // Wooden floor: planks run down the tile, with staggered joints.
      rect(g, 0, 0, 64, 64, '#8a6446');
      for (let x = 0; x < 64; x += 16) {
        rect(g, x, 0, 1, 64, '#6e4c33');
        for (let y = (x / 16) % 2 ? 20 : 8; y < 64; y += 28) rect(g, x + 1, y, 15, 1, '#6e4c33');
      }
      for (let i = 0; i < 90; i++) rect(g, rnd(64), rnd(64), 2 + rnd(4), 1, rnd(2) ? '#9a7150' : '#7a5739');
    },
    ubin(g, rnd) {
      // Tiled floor: light squares with darker grout, a few worn corners.
      rect(g, 0, 0, 64, 64, '#cfc7b6');
      for (let i = 0; i < 64; i += 16) {
        rect(g, i, 0, 1, 64, '#a79f8f');
        rect(g, 0, i, 64, 1, '#a79f8f');
      }
      for (let i = 0; i < 16; i++) rect(g, rnd(64), rnd(64), 1 + rnd(3), 1, rnd(2) ? '#bfb6a3' : '#e1dac9');
    },
  };

  // doc is the browser document (or a stand-in in tests). Returns the canvases and a GPU texture maker.
  function create(doc) {
    const canvases = new Map();
    NAMES.forEach((name, index) => {
      const c = doc.createElement('canvas');
      c.width = 64;
      c.height = 64;
      PAINT[name](c.getContext('2d'), seeded(8041 + index));
      canvases.set(name, c);
    });
    // Nearest filtering keeps the pixels sharp up close. Mipmaps soften them when the camera pulls back.
    function texture(T, name) {
      const tex = new T.CanvasTexture(canvases.get(name));
      tex.colorSpace = T.SRGBColorSpace;
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      tex.magFilter = T.NearestFilter;
      tex.minFilter = T.NearestMipmapLinearFilter;
      return tex;
    }
    return { names: NAMES, canvas: (name) => canvases.get(name), texture };
  }

  return { NAMES, create };
});
