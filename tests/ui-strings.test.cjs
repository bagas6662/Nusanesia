const { test } = require('node:test');
const assert = require('node:assert');
const S = require('../ui/strings.js');
const I = require('../ui/i18n.js');
const P = require('../ui/profile.js');

// The shape of a dictionary: its keys, the length of each list, and the type of each value.
function shape(node) {
  if (Array.isArray(node)) return node.map(shape);
  if (node && typeof node === 'object') {
    return Object.fromEntries(Object.keys(node).sort().map((k) => [k, shape(node[k])]));
  }
  return typeof node;
}

function allStrings(node, out = []) {
  if (typeof node === 'string') out.push(node);
  else if (Array.isArray(node)) node.forEach((n) => allStrings(n, out));
  else if (node && typeof node === 'object') Object.values(node).forEach((n) => allStrings(n, out));
  return out;
}

test('Indonesian and English have the same keys and list lengths', () => {
  assert.deepStrictEqual(shape(S.en), shape(S.id));
});

test('every line of text is filled in', () => {
  for (const lang of ['id', 'en']) {
    for (const text of allStrings(S[lang])) assert.ok(text.trim().length > 0, `empty text in ${lang}`);
  }
});

test('no line of text uses an em dash', () => {
  for (const lang of ['id', 'en']) {
    for (const text of allStrings(S[lang])) assert.ok(!text.includes('—'), `em dash in ${lang}: ${text}`);
  }
});

test('the browser language picks the first visit, and a saved choice wins', () => {
  assert.strictEqual(I.detect('en-US'), 'en');
  assert.strictEqual(I.detect('id-ID'), 'id');
  assert.strictEqual(I.detect('fr-FR'), 'id');
  const saved = new Map([[I.KEY, 'en']]);
  const storage = { getItem: (k) => (saved.has(k) ? saved.get(k) : null), setItem: (k, v) => saved.set(k, v) };
  assert.strictEqual(I.load(storage, 'id-ID'), 'en');
  I.save(storage, 'id');
  assert.strictEqual(I.load(storage, 'en-US'), 'id');
});

test('t returns the chosen language, and falls back to Indonesian for a missing line', () => {
  assert.strictEqual(I.t(S, 'en', 'menu.play'), 'Play');
  assert.strictEqual(I.t(S, 'id', 'menu.play'), 'Main');
  const partial = { id: { x: { y: 'cadangan' } }, en: {} };
  assert.strictEqual(I.t(partial, 'en', 'x.y'), 'cadangan');
  assert.strictEqual(I.t(partial, 'en', 'x.tidakAda'), 'x.tidakAda');
});

test('every colour swatch has a name in both languages', () => {
  const colours = { skin: P.SKIN_TONES, hairColor: P.HAIR_COLORS, jacket: P.JACKETS };
  for (const lang of ['id', 'en']) {
    for (const [part, list] of Object.entries(colours)) {
      assert.strictEqual(S[lang].character.swatch[part].length, list.length, `${lang} ${part}`);
    }
  }
});
