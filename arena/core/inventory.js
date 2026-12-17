(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaInventory = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const EPS = 1e-9;

  function createInventory({ maxWeight, items }) {
    return { maxWeight, items, stacks: new Map() };
  }

  function knownItem(inv, id) {
    return Object.prototype.hasOwnProperty.call(inv.items, id) ? inv.items[id] : null;
  }

  function countItem(inv, id) {
    return inv.stacks.get(id) || 0;
  }

  function totalWeight(inv) {
    let sum = 0;
    for (const [id, qty] of inv.stacks) sum += inv.items[id].weight * qty;
    return sum;
  }

  // Atomic: a refused add changes nothing.
  function addItem(inv, id, qty = 1) {
    const def = knownItem(inv, id);
    if (!def || !(qty > 0)) return false;
    if (totalWeight(inv) + def.weight * qty > inv.maxWeight + EPS) return false;
    inv.stacks.set(id, countItem(inv, id) + qty);
    return true;
  }

  // Atomic: a refused removal changes nothing.
  function removeItem(inv, id, qty = 1) {
    const have = countItem(inv, id);
    if (!(qty > 0) || have < qty) return false;
    if (have === qty) inv.stacks.delete(id);
    else inv.stacks.set(id, have - qty);
    return true;
  }

  // Atomic: takes one takeId and puts one giveId in its place (giveId may be null). A refused swap changes nothing.
  function exchange(inv, takeId, giveId) {
    if (!removeItem(inv, takeId, 1)) return false;
    if (!giveId || addItem(inv, giveId, 1)) return true;
    addItem(inv, takeId, 1);
    return false;
  }

  return { createInventory, addItem, removeItem, countItem, totalWeight, exchange };
});
