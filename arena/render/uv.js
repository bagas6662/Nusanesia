(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaUv = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Texture coordinates for one vertex of a face. A tile is { u, v }: the metres one texture covers
  // across (u) and up or deep (v). Horizontal faces map x and z. Vertical faces map the direction
  // along the wall and the height, so one wall gets one continuous texture.
  function faceUv(normal, point, tile) {
    const nx = normal[0];
    const ny = normal[1];
    const nz = normal[2];
    const x = point[0];
    const y = point[1];
    const z = point[2];
    if (Math.abs(ny) > 0.5) return [x / tile.u, z / tile.v];
    return [(-nz * x + nx * z) / tile.u, y / tile.v];
  }

  return { faceUv };
});
