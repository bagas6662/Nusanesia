(function (root, factory) {
  const inventory = typeof module === 'object' && module.exports ? require('./inventory.js') : root.ArenaInventory;
  const api = factory(inventory);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaRecipes = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I) {
  // Checks every ingredient, takes them, then adds the outputs. If an output does not fit, the
  // inventory is restored to its state before the craft.
  function craft(recipe, inv) {
    for (const [id, qty] of Object.entries(recipe.inputs)) {
      if (I.countItem(inv, id) < qty) return { ok: false, reason: 'kurang ' + id };
    }
    const before = new Map(inv.stacks);
    for (const [id, qty] of Object.entries(recipe.inputs)) I.removeItem(inv, id, qty);
    for (const [id, qty] of Object.entries(recipe.outputs)) {
      if (!I.addItem(inv, id, qty)) {
        inv.stacks = before;
        return { ok: false, reason: 'bobot' };
      }
    }
    return { ok: true };
  }

  return { craft };
});
