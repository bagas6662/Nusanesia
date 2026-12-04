(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaVfx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  // Plays PVFX Foundry sprite sheets (assets/vfx/<name>/) as sprites in the arena scene.
  // Sheets and manifests come from the pack, which is CC0 (see docs/superpowers/plans/assets-provenance.md).

  function loadTexture(T, url) {
    return new Promise((resolve, reject) => {
      new T.TextureLoader().load(url, resolve, undefined, reject);
    });
  }

  function createEffects(renderer) {
    const T = root.THREE;
    const FX = root.ArenaFx;
    const catalog = new Map();
    const active = new Set();

    // Loads the manifest and the sheet for each name. A missing effect is skipped, and the game goes on.
    async function load(names) {
      await Promise.all(
        names.map(async (name) => {
          try {
            const res = await fetch(`assets/vfx/${name}/manifest.json`);
            if (!res.ok) throw new Error(`${name} ${res.status}`);
            const manifest = await res.json();
            const texture = await loadTexture(T, `assets/vfx/${name}/sprite-sheet.png`);
            texture.magFilter = T.NearestFilter;
            texture.minFilter = T.NearestFilter;
            texture.generateMipmaps = false;
            catalog.set(name, {
              manifest,
              timeline: FX.buildTimeline(manifest.frames),
              texture,
              sheetW: texture.image.width,
              sheetH: texture.image.height,
            });
          } catch {
            // Without this effect the game still plays.
          }
        }),
      );
    }

    // Starts an effect at world position (x, y). Options: height (world units), y (height above ground),
    // loop (repeat until stopped), seconds (remove after this long).
    function play(name, x, y, opts = {}) {
      const asset = catalog.get(name);
      if (!asset) return null;
      const texture = asset.texture.clone();
      texture.needsUpdate = true;
      const material = new T.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
      const sprite = new T.Sprite(material);
      const size = FX.sizeFor(asset.manifest.frames[0], opts.height || 1);
      sprite.scale.set(size.w, size.h, 1);
      sprite.position.set(x, opts.y === undefined ? 0.5 : opts.y, y);
      renderer.scene.add(sprite);
      const handle = {
        name,
        asset,
        sprite,
        texture,
        loop: Boolean(opts.loop),
        life: opts.seconds === undefined ? null : opts.seconds,
        t: 0,
        index: -1,
      };
      active.add(handle);
      showFrame(handle);
      return handle;
    }

    function showFrame(h) {
      const index = FX.frameAt(h.asset.timeline, h.t, h.loop);
      if (index === h.index) return;
      h.index = index;
      const r = FX.frameRect(h.asset.manifest.frames[index]);
      const W = h.asset.sheetW;
      const H = h.asset.sheetH;
      h.texture.offset.set(r.x / W, 1 - (r.y + r.h) / H);
      h.texture.repeat.set(r.w / W, r.h / H);
    }

    function remove(h) {
      renderer.scene.remove(h.sprite);
      h.sprite.material.dispose();
      h.texture.dispose();
      active.delete(h);
    }

    function move(h, x, y) {
      if (h) h.sprite.position.x = x;
      if (h) h.sprite.position.z = y;
    }

    function stop(h) {
      if (h && active.has(h)) remove(h);
    }

    function update(dt) {
      for (const h of [...active]) {
        h.t += dt;
        const finished = !h.loop && h.asset.timeline.total > 0 && h.t >= h.asset.timeline.total;
        const expired = h.life !== null && h.t >= h.life;
        if (finished || expired) {
          remove(h);
        } else {
          showFrame(h);
        }
      }
    }

    return { load, play, move, stop, update };
  }

  return { createEffects };
});
