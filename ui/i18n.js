(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaI18n = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const LANGS = ['id', 'en'];
  const KEY = 'nusa.lang';

  function normalize(lang) {
    return LANGS.includes(lang) ? lang : 'id';
  }

  // The first visit follows the browser's language. Indonesian is the default for everything else.
  function detect(navLang) {
    return typeof navLang === 'string' && navLang.toLowerCase().startsWith('en') ? 'en' : 'id';
  }

  function load(storage, navLang) {
    let saved = null;
    try {
      saved = storage.getItem(KEY);
    } catch {
      saved = null;
    }
    return LANGS.includes(saved) ? saved : detect(navLang);
  }

  function save(storage, lang) {
    storage.setItem(KEY, normalize(lang));
  }

  // Looks a dotted key up in one language. A missing line falls back to Indonesian, so it never shows blank.
  function lookup(dict, lang, key) {
    const path = key.split('.');
    const pick = (l) => path.reduce((node, part) => (node && node[part] !== undefined ? node[part] : undefined), dict[l]);
    const value = pick(normalize(lang));
    return value !== undefined ? value : pick('id');
  }

  // For a single line of text. A key with no line comes back as the key itself, so the gap shows up.
  function t(dict, lang, key) {
    const value = lookup(dict, lang, key);
    return typeof value === 'string' ? value : key;
  }

  return { LANGS, KEY, normalize, detect, load, save, lookup, t };
});
