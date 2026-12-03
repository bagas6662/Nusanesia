(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? { H: require('./houses.js'), R: require('../core/rng.js') }
    : { H: root.ArenaHouses, R: root.ArenaRng };
  const api = factory(deps.H, deps.R);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaWorld = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (H, R) {
  // Same seed and same layout give the same houses, so a save can rely on the door and container ids.
  function buildWorld(layout, seed) {
    const rng = R.createRng(seed);
    const houses = [];
    const segments = [];
    for (const lot of layout.lots) {
      const house = H.buildHouse(lot, rng, layout.roads);
      if (!house) continue;
      houses.push(house);
      for (const s of house.walls) segments.push(s);
    }
    return { houses, segments, bounds: layout.bounds };
  }

  return { buildWorld };
});
