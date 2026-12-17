const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const L = require('../arena/render/lpc.js');
const P = require('../ui/profile.js');

const index = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'lpc', 'index.json'), 'utf8'));
const layerOf = new Map(index.layers.map((layer) => [layer.file, layer]));
const DEFAULT = {
  gender: 'male',
  hair: 'short',
  accessory: 'none',
  skin: '#e3b08a',
  hairColor: '#4d3424',
  jacket: '#4b5a3c',
  top: 'cardigan',
};
const files = (look) => L.pickLayers(look).map((part) => part.file);
const slots = (look) => L.pickLayers(look).map((part) => part.slot);

test('layers come bottom first, and a hat is always the last one', () => {
  assert.deepStrictEqual(L.LAYER_ORDER, ['body', 'legs', 'feet', 'torso', 'head', 'hair', 'hat']);
  assert.deepStrictEqual(slots({ accessory: 'cap' }), L.LAYER_ORDER);
  assert.deepStrictEqual(slots({ accessory: 'none' }), L.LAYER_ORDER.slice(0, -1));
});

test('a male survivor is built from the male body, head, legs, boots and cardigan', () => {
  assert.deepStrictEqual(files({ gender: 'male' }), [
    'body-bodies-male.png',
    'legs-pants-male.png',
    'feet-boots-basic-male.png',
    'torso-clothes-longsleeve-longsleeve2_cardigan-male.png',
    'head-heads-human-male.png',
    'hair-parted_side_bangs.png',
  ]);
});

test('a female survivor uses the female body and the thin legs and boots', () => {
  assert.deepStrictEqual(files({ gender: 'female', hair: 'long', accessory: 'cap' }), [
    'body-bodies-female.png',
    'legs-pants-thin.png',
    'feet-boots-basic-thin.png',
    'torso-clothes-longsleeve-longsleeve2_cardigan-female.png',
    'head-heads-human-female.png',
    'hair-curly_long.png',
    'hat-cloth-leather_cap.png',
  ]);
});

test('each hair style has its own layer', () => {
  const hairOf = (hair) => L.pickLayers({ hair }).find((part) => part.slot === 'hair').file;
  assert.strictEqual(hairOf('short'), 'hair-parted_side_bangs.png');
  assert.strictEqual(hairOf('tied'), 'hair-extensions-ties-high_bun.png');
  assert.strictEqual(hairOf('long'), 'hair-curly_long.png');
  assert.strictEqual(hairOf('bald'), 'hair-balding.png');
});

test('the accessory sets the hat, and none sets no hat', () => {
  const hatOf = (accessory) => L.pickLayers({ accessory }).find((part) => part.slot === 'hat');
  assert.strictEqual(hatOf('cap').file, 'hat-cloth-leather_cap.png');
  assert.strictEqual(hatOf('mask').file, 'hat-cloth-hood.png');
  assert.strictEqual(hatOf('none'), undefined);
});

test('each clothing style has its own torso layer for each body, and keeps the jacket colour', () => {
  const expected = {
    cardigan: 'torso-clothes-longsleeve-longsleeve2_cardigan',
    buttoned: 'torso-clothes-longsleeve-longsleeve2_buttoned',
    polo: 'torso-clothes-longsleeve-longsleeve2_polo',
    longsleeve: 'torso-clothes-longsleeve-longsleeve',
    chainmail: 'torso-chainmail',
    leather: 'torso-armour-leather',
  };
  for (const [top, base] of Object.entries(expected)) {
    for (const gender of ['male', 'female']) {
      const torso = L.pickLayers({ gender, top, jacket: '#2f3f57' }).find((part) => part.slot === 'torso');
      assert.strictEqual(torso.file, `${base}-${gender}.png`, `${top} ${gender}`);
      assert.deepStrictEqual(torso.tint, { kind: 'jacket', hex: '#2f3f57' }, `${top} ${gender}`);
    }
  }
});

test('every clothing style in the profile list is known to the renderer', () => {
  for (const top of P.TOPS) assert.strictEqual(L.normalizeLook({ top }).top, top, top);
});

test('every layer a look can reach is in the LPC index, in its slot, for its body', () => {
  for (const gender of ['male', 'female']) {
    for (const top of P.TOPS) {
      for (const hair of ['short', 'tied', 'long', 'bald']) {
        for (const accessory of ['none', 'cap', 'mask']) {
          for (const part of L.pickLayers({ gender, top, hair, accessory })) {
            const layer = layerOf.get(part.file);
            const label = `${gender} ${top} ${hair} ${accessory} ${part.file}`;
            assert.ok(layer, label);
            assert.strictEqual(layer.slot, part.slot, label);
            const bodyFits = layer.body === 'any' || layer.body === gender || (gender === 'female' && layer.body === 'thin');
            assert.ok(bodyFits, label);
          }
        }
      }
    }
  }
});

test('a partial or unknown look gets the default look', () => {
  assert.deepStrictEqual(L.pickLayers({}), L.pickLayers(DEFAULT));
  assert.deepStrictEqual(L.normalizeLook({ hair: 'constructor', accessory: 'toString', top: 'constructor', gender: 'x', skin: 'red' }), DEFAULT);
});

test('the look colours reach the layers they belong to', () => {
  const parts = L.pickLayers({ skin: '#6b4129', hairColor: '#c9a35e', jacket: '#2f3f57' });
  const tintOf = (slot) => parts.find((part) => part.slot === slot).tint;
  assert.deepStrictEqual(tintOf('body'), { kind: 'skin', hex: '#6b4129' });
  assert.deepStrictEqual(tintOf('head'), { kind: 'skin', hex: '#6b4129' });
  assert.deepStrictEqual(tintOf('hair'), { kind: 'hair', hex: '#c9a35e' });
  assert.deepStrictEqual(tintOf('torso'), { kind: 'jacket', hex: '#2f3f57' });
  assert.strictEqual(parts.find((part) => part.slot === 'legs').tint, undefined);
});

test('a cell sits past its gutter, and every cell stays inside the sheet', () => {
  assert.deepStrictEqual(L.cellRect({ w: 128, h: 128, pad: 2 }, 2, 8), { x: 1058, y: 266, w: 128, h: 128 });
  const { w, h, pad, frames, dirs } = index.layout;
  for (let dir = 0; dir < dirs.length; dir++) {
    for (let frame = 0; frame < frames; frame++) {
      const rect = L.cellRect(index.layout, dir, frame);
      assert.ok(rect.x + rect.w <= frames * (w + 2 * pad), `frame ${frame}`);
      assert.ok(rect.y + rect.h <= dirs.length * (h + 2 * pad), `dir ${dir}`);
    }
  }
});

test('hex colours read as rgb, and anything else is refused', () => {
  assert.deepStrictEqual(L.parseHex('#6b4129'), [107, 65, 41]);
  assert.strictEqual(L.parseHex('6b4129'), null);
  assert.strictEqual(L.parseHex('#6b412'), null);
  assert.strictEqual(L.parseHex(undefined), null);
  assert.strictEqual(L.hexToHsl('nope'), null);
});

test('colours survive the trip to hue, saturation and lightness and back', () => {
  for (const hex of ['#e3b08a', '#4b5a3c', '#c9a35e', '#2a2622', '#8f8b84']) {
    const rgb = L.parseHex(hex);
    const hsl = L.rgbToHsl(...rgb);
    const back = L.hslToRgb(hsl.h, hsl.s, hsl.l);
    back.forEach((v, i) => assert.ok(Math.abs(v - rgb[i]) <= 1, `${hex} channel ${i}`));
  }
});

test('the most common opaque colour is the base colour', () => {
  const data = new Uint8ClampedArray([
    200, 100, 50, 255, 200, 100, 50, 255, 10, 20, 30, 255, 200, 100, 50, 255, 0, 0, 0, 0,
  ]);
  assert.deepStrictEqual(L.dominantColour(data), L.rgbToHsl(200, 100, 50));
  assert.strictEqual(L.dominantColour(new Uint8ClampedArray(8)), null);
});

test('the base colour is a mid-tone, not the dark outline', () => {
  const data = new Uint8ClampedArray([10, 8, 6, 255, 10, 8, 6, 255, 10, 8, 6, 255, 200, 100, 50, 255]);
  assert.deepStrictEqual(L.dominantColour(data), L.rgbToHsl(200, 100, 50));
});

test('recolouring moves the base colour onto the target', () => {
  const data = new Uint8ClampedArray([227, 176, 138, 255]);
  L.recolourPixels(data, L.hexToHsl('#e3b08a'), L.hexToHsl('#6b4129'), null);
  [107, 65, 41].forEach((v, i) => assert.ok(Math.abs(data[i] - v) <= 2, `channel ${i} is ${data[i]}`));
  assert.strictEqual(data[3], 255);
});

test('darker shades stay darker after recolouring', () => {
  const data = new Uint8ClampedArray([227, 176, 138, 255, 150, 110, 80, 255]);
  L.recolourPixels(data, L.hexToHsl('#e3b08a'), L.hexToHsl('#f2d0b0'), null);
  const light = L.rgbToHsl(data[0], data[1], data[2]).l;
  const dark = L.rgbToHsl(data[4], data[5], data[6]).l;
  assert.ok(dark < light);
});

test('transparent pixels are left as they are', () => {
  const data = new Uint8ClampedArray([9, 8, 7, 0]);
  L.recolourPixels(data, L.hexToHsl('#e3b08a'), L.hexToHsl('#6b4129'), null);
  assert.deepStrictEqual([...data], [9, 8, 7, 0]);
});

test('the skin band leaves eye whites and far hues alone', () => {
  const data = new Uint8ClampedArray([240, 240, 240, 255, 40, 90, 160, 255, 227, 176, 138, 255]);
  L.recolourPixels(data, L.hexToHsl('#e3b08a'), L.hexToHsl('#6b4129'), L.SKIN_BAND);
  assert.deepStrictEqual([...data.slice(0, 4)], [240, 240, 240, 255]);
  assert.deepStrictEqual([...data.slice(4, 8)], [40, 90, 160, 255]);
  assert.ok(Math.abs(data[8] - 107) <= 2);
});

test('each body has a head point for every direction and frame, inside the cell', () => {
  for (const body of ['male', 'female']) {
    const grid = index.heads[body];
    assert.strictEqual(grid.length, index.layout.dirs.length, body);
    for (const row of grid) {
      assert.strictEqual(row.length, index.layout.frames, body);
      for (const [top, cx, hw] of row) {
        assert.ok(top >= 0 && top < index.layout.h, `${body} top ${top}`);
        assert.ok(cx > 0 && cx < index.layout.w, `${body} centre ${cx}`);
        assert.ok(hw > 0 && hw < index.layout.w / 2, `${body} half width ${hw}`);
      }
    }
  }
});
