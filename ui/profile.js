// Survivor profile: the link reader, the saved name and look, and the avatar drawing.
// Pure functions only, so the menu and the tests follow the same rules.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaProfile = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const STORAGE_KEY = 'nusa.profile.v1';
  const NAME_MAX = 16;
  // Colours are fixed here, so a saved value outside them falls back to the default look.
  const SKIN_TONES = ['#f2d0b0', '#e3b08a', '#c98e62', '#9d6742', '#6b4129'];
  const HAIR_COLORS = ['#1c1815', '#4d3424', '#8a4a2b', '#8f8b84', '#c9a35e'];
  const JACKETS = ['#4b5a3c', '#2f3f57', '#8f2a22', '#6b6257', '#2a2622'];
  const HAIR_STYLES = ['short', 'tied', 'long', 'bald'];
  const ACCESSORIES = ['none', 'cap', 'mask'];
  const GENDERS = ['male', 'female'];
  const DEFAULT_LOOK = Object.freeze({
    gender: GENDERS[0],
    skin: SKIN_TONES[1],
    hair: 'short',
    hairColor: HAIR_COLORS[1],
    jacket: JACKETS[0],
    accessory: 'none',
  });
  const PLATFORMS = ['instagram', 'tiktok'];
  const INK = '#0e0d0b';
  const SHIRT = '#d9cdb3';
  const CAP = '#3b3a33';
  const MASK = '#c9bfa6';
  const LIP = '#b5524a';
  const GOLD = '#c9a35e';
  const INSTAGRAM_HOSTS = ['instagram.com', 'instagr.am'];
  const INSTAGRAM_POSTS = ['p', 'reel', 'reels', 'tv'];
  const INSTAGRAM_OTHER = ['stories', 'explore', 'accounts', 'direct', 'about', 'developer', 'legal', 'web', 'challenge', 'share', 'download'];
  const TIKTOK_POSTS = ['video', 'photo'];

  function fail(reason) {
    return { status: 'error', reason };
  }

  function validHandle(platform, handle) {
    if (platform === 'instagram') return /^[a-z0-9._]{1,30}$/.test(handle);
    if (platform === 'tiktok') return /^[a-z0-9._]{2,24}$/.test(handle);
    return false;
  }

  // The profile address is built from the checked username only, never from the pasted text.
  function profileUrl(social) {
    if (!social) return null;
    if (social.platform === 'instagram') return `https://www.instagram.com/${social.handle}/`;
    if (social.platform === 'tiktok') return `https://www.tiktok.com/@${social.handle}`;
    return null;
  }

  function accept(platform, handle) {
    if (!validHandle(platform, handle)) return fail('handle');
    return { status: 'ok', platform, handle, url: profileUrl({ platform, handle }) };
  }

  function decodePart(part) {
    try {
      return decodeURIComponent(part);
    } catch {
      return null;
    }
  }

  // Reads a pasted link. Returns { status: 'empty' }, { status: 'ok', platform, handle, url },
  // or { status: 'error', reason } where reason is one of host, post, short, notProfile, handle.
  function parseSocialLink(input) {
    const text = String(input == null ? '' : input).trim();
    if (!text) return { status: 'empty' };
    let url;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    } catch {
      return fail('host');
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return fail('host');
    const host = url.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const decoded = url.pathname.split('/').filter(Boolean).map(decodePart);
    if (decoded.includes(null)) return fail('handle');
    const parts = decoded.map((part) => part.toLowerCase());

    if (INSTAGRAM_HOSTS.includes(host)) {
      const first = parts[0] || '';
      if (!first) return fail('notProfile');
      if (INSTAGRAM_POSTS.includes(first)) return fail('post');
      if (INSTAGRAM_OTHER.includes(first)) return fail('notProfile');
      return accept('instagram', first);
    }
    if (host === 'vm.tiktok.com' || host === 'vt.tiktok.com' || (host === 'tiktok.com' && parts[0] === 't')) {
      return fail('short');
    }
    if (host === 'tiktok.com') {
      const first = parts[0] || '';
      if (!first.startsWith('@')) return fail('notProfile');
      if (TIKTOK_POSTS.includes(parts[1] || '')) return fail('post');
      return accept('tiktok', first.slice(1));
    }
    return fail('host');
  }

  // Removes control characters, trims the ends, and keeps at most NAME_MAX characters.
  function cleanName(name) {
    if (typeof name !== 'string') return '';
    const characters = Array.from(name.replace(/[\u0000-\u001f\u007f]/g, '').trim());
    return characters.slice(0, NAME_MAX).join('').trim();
  }

  // The name follows the username only while it is empty or still the last automatic value.
  function pickName(current, previousAuto, handle) {
    const typed = typeof current === 'string' ? current : '';
    if (!handle || (typed.trim() !== '' && typed !== previousAuto)) return { name: typed, changed: false };
    return { name: cleanName(handle), changed: true };
  }

  function normalizeLook(look) {
    const source = look && typeof look === 'object' ? look : {};
    const pick = (value, allowed, fallback) => (allowed.includes(value) ? value : fallback);
    return {
      gender: pick(source.gender, GENDERS, DEFAULT_LOOK.gender),
      skin: pick(source.skin, SKIN_TONES, DEFAULT_LOOK.skin),
      hair: pick(source.hair, HAIR_STYLES, DEFAULT_LOOK.hair),
      hairColor: pick(source.hairColor, HAIR_COLORS, DEFAULT_LOOK.hairColor),
      jacket: pick(source.jacket, JACKETS, DEFAULT_LOOK.jacket),
      accessory: pick(source.accessory, ACCESSORIES, DEFAULT_LOOK.accessory),
    };
  }

  function normalizeSocial(social) {
    if (!social || typeof social !== 'object') return null;
    if (!PLATFORMS.includes(social.platform) || typeof social.handle !== 'string') return null;
    const handle = social.handle.toLowerCase();
    return validHandle(social.platform, handle) ? { platform: social.platform, handle } : null;
  }

  function normalizeProfile(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    return {
      name: cleanName(source.name),
      look: normalizeLook(source.look),
      social: normalizeSocial(source.social),
    };
  }

  function loadProfile(storage) {
    let raw = null;
    try {
      raw = storage.getItem(STORAGE_KEY);
    } catch {
      raw = null;
    }
    try {
      return normalizeProfile(JSON.parse(raw));
    } catch {
      return normalizeProfile(null);
    }
  }

  function saveProfile(storage, profile) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(normalizeProfile(profile)));
      return true;
    } catch {
      return false;
    }
  }

  // A bust drawn in the comic's ink lines. Only palette colours and fixed shapes go in here.
  function avatarSvg(look) {
    const v = normalizeLook(look);
    const female = v.gender === 'female';
    // The build differs by gender: a woman's shoulders are narrower, a man's broader.
    const shoulders = ` transform="translate(100 0) scale(${female ? 0.8 : 1.06} 1) translate(-100 0)"`;
    // A woman's chin is narrower. A man has a short beard in his hair colour.
    const chin = female
      ? 'L128,116 C128,134 116,144 100,144 C84,144 72,134 72,116'
      : 'L132,118 C132,134 118,144 100,144 C82,144 68,134 68,118';
    const faceExtra = female
      ? `<circle cx="66" cy="121" r="3" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/><circle cx="134" cy="121" r="3" fill="${GOLD}" stroke="${INK}" stroke-width="1.5"/>`
      : `<path d="M68,104 L68,118 C68,134 82,144 100,144 C118,144 132,134 132,118 L132,104 C130,118 124,128 116,132 C110,134 105,135 100,135 C95,135 90,134 84,132 C76,128 70,118 68,104 Z" fill="${v.hairColor}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`;
    const brows = `<path d="M76,95 Q84,90 92,94 M108,94 Q116,90 124,95" fill="none" stroke="${INK}" stroke-width="${female ? 2.4 : 3.6}" stroke-linecap="round"/>`;
    const lashes = female
      ? `<path d="M80,104 L77,100 M84,102 L83,98 M120,104 L123,100 M116,102 L117,98" fill="none" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`
      : '';
    const lips = female ? `<path d="M90,126 Q100,134 110,126 Q100,119 90,126 Z" fill="${LIP}"/>` : '';
    const back = v.hair === 'long'
      ? `<path d="M58,104 C50,68 70,40 100,40 C130,40 150,68 142,104 L152,172 C134,182 66,182 48,172 Z" fill="${v.hairColor}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
      : '';
    const top = v.hair === 'bald'
      ? ''
      : `<path d="M66,100 C60,62 80,44 100,44 C122,44 140,62 134,100 C130,86 122,80 112,78 C104,84 90,84 82,78 C74,80 68,88 66,100 Z" fill="${v.hairColor}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    const bun = v.hair === 'tied'
      ? `<circle cx="100" cy="38" r="12" fill="${v.hairColor}" stroke="${INK}" stroke-width="3"/>`
      : '';
    const cap = v.accessory === 'cap'
      ? `<path d="M70,84 C70,58 84,46 100,46 C116,46 130,58 130,84 Z" fill="${CAP}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
        + `<path d="M60,84 L140,84 L148,93 L52,93 Z" fill="${CAP}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
      : '';
    const mask = v.accessory === 'mask'
      ? `<path d="M78,114 Q100,122 122,114 L124,132 Q100,144 76,132 Z" fill="${MASK}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
      : '';
    return '<svg viewBox="0 0 200 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">'
      + back
      + `<path d="M24,240 L24,198 C24,172 44,158 70,152 L88,148 L112,148 L130,152 C156,158 176,172 176,198 L176,240 Z" fill="${v.jacket}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"${shoulders}/>`
      + `<rect x="88" y="128" width="24" height="30" fill="${v.skin}"/>`
      + `<path d="M88,148 L100,170 L112,148 Z" fill="${SHIRT}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>`
      + `<ellipse cx="68" cy="106" rx="6" ry="10" fill="${v.skin}" stroke="${INK}" stroke-width="3"/>`
      + `<ellipse cx="132" cy="106" rx="6" ry="10" fill="${v.skin}" stroke="${INK}" stroke-width="3"/>`
      + `<path d="M68,100 C68,70 82,60 100,60 C118,60 132,70 132,100 ${chin} Z" fill="${v.skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
      + faceExtra
      + top + bun
      + brows
      + `<circle cx="84" cy="106" r="3.2" fill="${INK}"/><circle cx="116" cy="106" r="3.2" fill="${INK}"/>`
      + lashes
      + `<path d="M100,110 q-3,7 1,9" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>`
      + lips
      + `<path d="M91,126 Q100,131 109,126" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`
      + cap + mask
      + '</svg>';
  }

  return {
    STORAGE_KEY,
    NAME_MAX,
    SKIN_TONES,
    HAIR_COLORS,
    JACKETS,
    HAIR_STYLES,
    ACCESSORIES,
    GENDERS,
    DEFAULT_LOOK,
    parseSocialLink,
    profileUrl,
    cleanName,
    pickName,
    normalizeLook,
    normalizeProfile,
    loadProfile,
    saveProfile,
    avatarSvg,
  };
});
