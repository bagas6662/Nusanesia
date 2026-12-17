(function (root, factory) {
  const inventory = typeof module === 'object' && module.exports ? require('./inventory.js') : root.ArenaInventory;
  const api = factory(inventory);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaMissions = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (I) {
  // The opening journal of the game, in order. A step counts once done, and a later step cannot skip it.
  // The names of the place come from the layout. Braga's are the default.
  const BRAGA_NAMES = { street: 'Jalan Braga', shop: 'Toko Braga', shelter: 'Pos Braga' };
  const STEPS = [
    { id: 'ambil_air', text: (n) => `Ambil air di depot ${n.street}, lalu kembali ke pos.` },
    { id: 'cari_bekal', text: (n) => `Cari bekal dan kunci sedan di ${n.shop}.` },
    { id: 'kembali_pos', text: (n) => `Kembali ke ${n.shelter}.` },
  ];

  function stepDone(id, inv, atShelter) {
    if (id === 'ambil_air') return I.countItem(inv, 'air') >= 1;
    if (id === 'cari_bekal') return I.countItem(inv, 'bekal') >= 1 && I.countItem(inv, 'kunci_sedan') >= 1;
    return Boolean(atShelter);
  }

  // startIndex restores a saved position. position() is what a save stores. names are the place's names.
  function createMissions(startIndex = 0, names = BRAGA_NAMES) {
    let index = startIndex;
    return {
      current() {
        return index < STEPS.length ? { id: STEPS[index].id, text: STEPS[index].text(names) } : null;
      },
      update({ inv, atShelter }) {
        while (index < STEPS.length && stepDone(STEPS[index].id, inv, atShelter)) index++;
      },
      position() {
        return index;
      },
    };
  }

  return { createMissions };
});
