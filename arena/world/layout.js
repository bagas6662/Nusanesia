(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaLayout = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Assumption: one data unit is one metre. Checked against the real length of Jalan Braga in Task 16.
  const UNIT_METERS = 1;
  const SPAWNS = {
    north: { x: 214, y: 79 },
    south: { x: 247, y: 185 },
    asia: { x: 208, y: 497 },
    sunia: { x: 117, y: -69 },
  };
  const LANDMARKS = { shelter: { x: 212, y: 71 }, water: { x: 226, y: 111 }, tokoLotId: 41 };
  const NAMES = { street: 'Jalan Braga', shop: 'Toko Braga', shelter: 'Pos Braga' };

  function toPoints(list) {
    return list.map(([x, y]) => ({ x, y }));
  }

  // Roads and lots come from braga.js. Lot ids are the braga index. The background is district.js roads only.
  function buildLayout(braga, district) {
    const roads = [];
    const lots = [];
    braga.forEach((entry, index) => {
      if (entry.type === 'road') roads.push({ name: entry.name, pts: toPoints(entry.points), cls: entry.class || 'local' });
      if (entry.type === 'building') lots.push({ id: index, name: entry.name || '', poly: toPoints(entry.points) });
    });
    const background = district
      .filter((entry) => entry.type === 'road')
      .map((entry) => ({ name: entry.name, pts: toPoints(entry.points), cls: entry.class || 'local' }));

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    const shapes = [...roads.map((r) => r.pts), ...lots.map((l) => l.poly)];
    for (const shape of shapes) {
      for (const p of shape) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
    }
    const margin = 20;
    return {
      unitMeters: UNIT_METERS,
      title: NAMES.street,
      names: NAMES,
      roads,
      lots,
      background,
      spawns: SPAWNS,
      landmarks: LANDMARKS,
      bounds: { minX: minX - margin, minY: minY - margin, maxX: maxX + margin, maxY: maxY + margin },
    };
  }

  return { UNIT_METERS, SPAWNS, LANDMARKS, NAMES, buildLayout };
});
