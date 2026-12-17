(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaDrops = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Bags that fell where a survivor died. Stored apart from the living save, so a death does not erase them.
  const DROP_KEY = 'nusa.drop.v1';
  const VERSION = 1;
  const NEAR_METRES = 2;
  // Clockwise from straight ahead, 45 degrees a step.
  const SIDES = ['depan', 'depan kanan', 'kanan', 'belakang kanan', 'belakang', 'belakang kiri', 'kiri', 'depan kiri'];

  // Returns the stored piles, or [] when the text is missing or damaged. Never throws.
  // isKnownItem, when given, drops every pile that holds an item the game does not know.
  function parseDrops(text, isKnownItem) {
    if (typeof text !== 'string' || text.length === 0) return [];
    let obj;
    try {
      obj = JSON.parse(text);
    } catch {
      return [];
    }
    if (!obj || typeof obj !== 'object' || obj.v !== VERSION || !Array.isArray(obj.piles)) return [];
    return obj.piles.filter((p) => validPile(p, isKnownItem));
  }

  function validPile(p, isKnownItem) {
    if (!p || typeof p !== 'object') return false;
    if (typeof p.id !== 'string' || p.id === '') return false;
    if (typeof p.province !== 'string' || typeof p.city !== 'string') return false;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
    if (!Array.isArray(p.items) || p.items.length === 0) return false;
    return p.items.every(
      (e) =>
        Array.isArray(e) &&
        e.length === 2 &&
        typeof e[0] === 'string' &&
        Number.isInteger(e[1]) &&
        e[1] >= 1 &&
        (!isKnownItem || isKnownItem(e[0])),
    );
  }

  function serializeDrops(piles) {
    return JSON.stringify({ v: VERSION, piles });
  }

  // Replaces the pile with the same id and keeps its place, or adds it. A pile with nothing left is removed.
  function replacePile(piles, pile) {
    if (pile.items.length === 0) return piles.filter((p) => p.id !== pile.id);
    if (!piles.some((p) => p.id === pile.id)) return [...piles, pile];
    return piles.map((p) => (p.id === pile.id ? pile : p));
  }

  // The piles in one city.
  function pilesIn(piles, province, city) {
    return piles.filter((p) => p.province === province && p.city === city);
  }

  // The pile nearest to a point, within range. Null when none is.
  function nearestPile(piles, from, range) {
    let best = null;
    let bestD = range;
    for (const p of piles) {
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d <= bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // Where a pile lies as the player sees it. The camera looks along (-1, -1) and its right is (1, -1), so on
  // screen up is (-1, -1) and right is (1, -1). degrees is clockwise from straight ahead, and the guide arrow
  // turns by it. unitMetres converts game units to metres.
  function guideTo(from, pile, unitMetres) {
    const dx = pile.x - from.x;
    const dy = pile.y - from.y;
    const up = (-dx - dy) / Math.SQRT2;
    const right = (dx - dy) / Math.SQRT2;
    const degrees = (Math.atan2(right, up) * 180) / Math.PI;
    const side = SIDES[((Math.round(degrees / 45) % 8) + 8) % 8];
    return { degrees, metres: Math.hypot(dx, dy) * unitMetres, side };
  }

  // The line the guide shows. A bag within reach of a hand counts as here.
  function guideText(guide) {
    if (guide.metres < NEAR_METRES) return 'Tasmu ada di dekatmu.';
    return `Tasmu ada ${Math.round(guide.metres)} m di ${guide.side}.`;
  }

  return { DROP_KEY, NEAR_METRES, parseDrops, serializeDrops, replacePile, pilesIn, nearestPile, guideTo, guideText };
});
