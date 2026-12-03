(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaLoot = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Each roll picks an entry by weight and a quantity from min to max. Repeated ids are merged.
  function rollLoot(table, rng) {
    const entries = table.entries || [];
    const total = entries.reduce((sum, e) => sum + e.weight, 0);
    if (!entries.length || total <= 0) return [];
    const rolls = table.rolls || 1;
    const merged = new Map();
    for (let r = 0; r < rolls; r++) {
      let pick = rng() * total;
      let chosen = entries[entries.length - 1];
      for (const e of entries) {
        pick -= e.weight;
        if (pick < 0) {
          chosen = e;
          break;
        }
      }
      const qty = chosen.min + Math.floor(rng() * (chosen.max - chosen.min + 1));
      merged.set(chosen.id, (merged.get(chosen.id) || 0) + qty);
    }
    return [...merged].map(([id, qty]) => ({ id, qty }));
  }

  return { rollLoot };
});
