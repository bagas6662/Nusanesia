(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaSave = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SAVE_KEY = 'nusa.pz.v1';
  const VERSION = 1;

  function serialize(state) {
    return JSON.stringify({ v: VERSION, ...state });
  }

  // Returns {ok: true, state} or {ok: false, reason}. Never throws.
  function parseSave(text) {
    if (typeof text !== 'string' || text.length === 0) return { ok: false, reason: 'kosong' };
    let obj;
    try {
      obj = JSON.parse(text);
    } catch {
      return { ok: false, reason: 'rusak' };
    }
    if (!obj || typeof obj !== 'object' || obj.v !== VERSION || !validValues(obj)) {
      return { ok: false, reason: 'format' };
    }
    return { ok: true, state: obj };
  }

  // Every number the game reads must be a finite number, so a damaged save cannot put NaN in play.
  function validValues(obj) {
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    const p = obj.player;
    const s = obj.stats;
    if (!p || !num(p.x) || !num(p.y) || (p.facing !== undefined && !num(p.facing))) return false;
    if (!s || typeof s !== 'object') return false;
    for (const k of ['hunger', 'thirst', 'fatigue', 'health', 'stamina', 'bleeding']) {
      if (!num(s[k])) return false;
    }
    if (typeof s.dead !== 'boolean') return false;
    if (!Array.isArray(obj.inventory)) return false;
    for (const e of obj.inventory) {
      if (!Array.isArray(e) || e.length !== 2 || typeof e[0] !== 'string' || !Number.isInteger(e[1]) || e[1] < 1) {
        return false;
      }
    }
    for (const k of ['openDoors', 'barricades', 'searched']) {
      if (obj[k] !== undefined && (!Array.isArray(obj[k]) || obj[k].some((v) => typeof v !== 'string'))) return false;
    }
    if (obj.missionIndex !== undefined && (!Number.isInteger(obj.missionIndex) || obj.missionIndex < 0 || obj.missionIndex > 3)) {
      return false;
    }
    // The city the survivor is in. Older saves have none and count as Bandung.
    for (const k of ['province', 'city']) {
      if (obj[k] !== undefined && typeof obj[k] !== 'string') return false;
    }
    // The clothes the survivor wears. Older saves have none.
    if (obj.worn !== undefined && obj.worn !== null && typeof obj.worn !== 'string') return false;
    return true;
  }

  return { SAVE_KEY, serialize, parseSave };
});
