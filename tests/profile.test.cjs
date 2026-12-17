const { test } = require('node:test');
const assert = require('node:assert');
const P = require('../ui/profile.js');

// A profile link fills in the username. Anything else is refused with a reason the form can show.
test('an empty link is allowed and means no social profile', () => {
  assert.deepStrictEqual(P.parseSocialLink('   '), { status: 'empty' });
});

test('reads the username from an Instagram profile link', () => {
  assert.deepStrictEqual(P.parseSocialLink('https://www.instagram.com/Nama.Baru/?igsh=abc'), {
    status: 'ok',
    platform: 'instagram',
    handle: 'nama.baru',
    url: 'https://www.instagram.com/nama.baru/',
  });
});

test('accepts an Instagram link pasted without https and with spaces around it', () => {
  const found = P.parseSocialLink('  instagram.com/nama  ');
  assert.strictEqual(found.status, 'ok');
  assert.strictEqual(found.handle, 'nama');
});

test('reads the username from a TikTok profile link, including the mobile address', () => {
  assert.deepStrictEqual(P.parseSocialLink('https://www.tiktok.com/@Nama_Baru'), {
    status: 'ok',
    platform: 'tiktok',
    handle: 'nama_baru',
    url: 'https://www.tiktok.com/@nama_baru',
  });
  assert.strictEqual(P.parseSocialLink('https://m.tiktok.com/@nama').handle, 'nama');
});

test('a post or video link is not a profile, so it is refused', () => {
  assert.deepStrictEqual(P.parseSocialLink('https://www.instagram.com/p/ABC123/'), { status: 'error', reason: 'post' });
  assert.deepStrictEqual(P.parseSocialLink('https://www.tiktok.com/@nama/video/123456'), { status: 'error', reason: 'post' });
});

test('short links are refused, because the username is not in them', () => {
  assert.deepStrictEqual(P.parseSocialLink('https://vm.tiktok.com/ZMabc12/'), { status: 'error', reason: 'short' });
});

test('pages that are not profiles are refused', () => {
  assert.deepStrictEqual(P.parseSocialLink('instagram.com/explore/'), { status: 'error', reason: 'notProfile' });
  assert.deepStrictEqual(P.parseSocialLink('tiktok.com/discover'), { status: 'error', reason: 'notProfile' });
});

test('other sites and unsafe addresses are refused', () => {
  assert.deepStrictEqual(P.parseSocialLink('https://example.com/nama'), { status: 'error', reason: 'host' });
  assert.deepStrictEqual(P.parseSocialLink('javascript:alert(1)'), { status: 'error', reason: 'host' });
  assert.deepStrictEqual(P.parseSocialLink('data:text/html,hello'), { status: 'error', reason: 'host' });
});

test('a username the platform would not allow is refused', () => {
  assert.deepStrictEqual(P.parseSocialLink('instagram.com/na%20me'), { status: 'error', reason: 'handle' });
  assert.deepStrictEqual(P.parseSocialLink('instagram.com/' + 'a'.repeat(31)), { status: 'error', reason: 'handle' });
  assert.deepStrictEqual(P.parseSocialLink('tiktok.com/@a'), { status: 'error', reason: 'handle' });
});

test('the profile address is built from the username, not from the pasted text', () => {
  assert.strictEqual(P.profileUrl({ platform: 'instagram', handle: 'nama' }), 'https://www.instagram.com/nama/');
  assert.strictEqual(P.profileUrl({ platform: 'tiktok', handle: 'nama' }), 'https://www.tiktok.com/@nama');
  assert.strictEqual(P.profileUrl(null), null);
});

// The name follows the username only while it is empty or still the last automatic one.
test('the name takes the username when it is empty or still the last automatic one', () => {
  assert.deepStrictEqual(P.pickName('', null, 'nama'), { name: 'nama', changed: true });
  assert.deepStrictEqual(P.pickName('nama', 'nama', 'nama.baru'), { name: 'nama.baru', changed: true });
});

test('a name the player typed is kept when a link is added or changed', () => {
  assert.deepStrictEqual(P.pickName('Bu Rini', 'nama', 'nama.baru'), { name: 'Bu Rini', changed: false });
  assert.deepStrictEqual(P.pickName('nama', 'nama', null), { name: 'nama', changed: false });
});

test('a username longer than the name limit is cut to the limit', () => {
  assert.strictEqual(P.pickName('', null, 'a'.repeat(30)).name.length, P.NAME_MAX);
});

test('a name loses control characters and spaces at the ends, and stops at the limit', () => {
  assert.strictEqual(P.cleanName('  Ba\u0007ri  '), 'Bari');
  assert.strictEqual(P.cleanName('x'.repeat(40)).length, P.NAME_MAX);
  assert.strictEqual(P.cleanName(42), '');
});

// A saved profile is checked on every load, so broken data cannot break the menu or the avatar.
test('a saved profile is cleaned, so broken values fall back to the defaults', () => {
  const clean = P.normalizeProfile({
    name: 'x'.repeat(40),
    look: { skin: '#123456', hair: 'mohawk', hairColor: P.HAIR_COLORS[4], jacket: 'neon', accessory: 'cap' },
    social: { platform: 'myspace', handle: 'a' },
  });
  assert.strictEqual(clean.name.length, P.NAME_MAX);
  assert.strictEqual(clean.look.skin, P.DEFAULT_LOOK.skin);
  assert.strictEqual(clean.look.hair, P.DEFAULT_LOOK.hair);
  assert.strictEqual(clean.look.hairColor, P.HAIR_COLORS[4]);
  assert.strictEqual(clean.look.jacket, P.DEFAULT_LOOK.jacket);
  assert.strictEqual(clean.look.accessory, 'cap');
  assert.strictEqual(clean.social, null);
});

test('an empty or missing profile is a new profile with the default look', () => {
  assert.deepStrictEqual(P.normalizeProfile(null), { name: '', look: P.DEFAULT_LOOK, social: null });
});

test('a saved username is kept in lower case', () => {
  assert.deepStrictEqual(P.normalizeProfile({ social: { platform: 'instagram', handle: 'Nama' } }).social, {
    platform: 'instagram',
    handle: 'nama',
  });
});

test('a profile is saved and loaded back, and broken saved data loads as a new profile', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
  };
  const profile = { name: 'Rini', look: { ...P.DEFAULT_LOOK, hair: 'long' }, social: { platform: 'tiktok', handle: 'rini' } };
  assert.strictEqual(P.STORAGE_KEY, 'nusa.profile.v1');
  P.saveProfile(storage, profile);
  assert.deepStrictEqual(P.loadProfile(storage), profile);
  store.set(P.STORAGE_KEY, '{not json');
  assert.deepStrictEqual(P.loadProfile(storage), P.normalizeProfile(null));
});

// Gender has two choices, and an unknown value falls back to male.
test('gender has two choices, and an unknown gender falls back to male', () => {
  assert.deepStrictEqual(P.GENDERS, ['male', 'female']);
  assert.strictEqual(P.normalizeLook({ gender: 'other' }).gender, 'male');
  assert.strictEqual(P.normalizeLook({ gender: 'female' }).gender, 'female');
});

test('a save from before gender existed loads as male, with the rest of its look kept', () => {
  const old = { skin: P.SKIN_TONES[2], hair: 'long', hairColor: P.HAIR_COLORS[3], jacket: P.JACKETS[1], accessory: 'mask' };
  assert.deepStrictEqual(P.normalizeLook(old), { gender: 'male', top: P.DEFAULT_LOOK.top, ...old });
});

// The clothing style has six choices, and an unknown one falls back to the cardigan.
test('the clothing style has six choices, and an unknown one falls back to the cardigan', () => {
  assert.deepStrictEqual(P.TOPS, ['cardigan', 'buttoned', 'polo', 'longsleeve', 'chainmail', 'leather']);
  assert.strictEqual(P.DEFAULT_LOOK.top, 'cardigan');
  for (const top of P.TOPS) assert.strictEqual(P.normalizeLook({ top }).top, top);
  assert.strictEqual(P.normalizeLook({ top: 'hoodie' }).top, 'cardigan');
  assert.strictEqual(P.normalizeLook({ top: 'constructor' }).top, 'cardigan');
});

// The game cannot check an Instagram follow, so the player confirms it. The confirmation stays until it is unticked.
test('the follow confirmation is kept until it is unticked, and another account does not count', () => {
  const store = new Map();
  const storage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };
  assert.strictEqual(P.FOLLOW_ACCOUNT, 'wabahsilang');
  assert.strictEqual(P.FOLLOW_URL, 'https://www.instagram.com/wabahsilang/');
  assert.strictEqual(P.loadFollow(storage), false);
  P.saveFollow(storage, true);
  assert.strictEqual(P.loadFollow(storage), true);
  store.set(P.FOLLOW_STORAGE_KEY, 'someone-else');
  assert.strictEqual(P.loadFollow(storage), false);
  P.saveFollow(storage, true);
  P.saveFollow(storage, false);
  assert.strictEqual(P.loadFollow(storage), false);
  assert.strictEqual(store.has(P.FOLLOW_STORAGE_KEY), false);
});

test('a browser that refuses storage counts as not followed, and does not throw', () => {
  const refusing = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('denied'); },
    removeItem: () => { throw new Error('denied'); },
  };
  assert.strictEqual(P.loadFollow(refusing), false);
  assert.doesNotThrow(() => P.saveFollow(refusing, true));
});
