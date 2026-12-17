// Figures in the arena. Each one is a sprite that shows a cell of its sheet: the walk cycle moves with
// the distance walked, and the direction comes from which way the figure moves on screen.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaActors = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const SPRITES = root.ArenaSprites || require('./sprites.js');
  // A survivor from feet to crown (about 121 px) comes out near 2.1 m, as the old figures did.
  const METRES_PER_PIXEL = 0.0175;
  // Metres walked per full walk cycle, whatever its frame count.
  const STRIDE = { walk: 1.3, run: 1.6, crouch: 1.0, infected: 1.4 };
  // Cycles per second used to come to rest on frame 0 after a stop.
  const SETTLE_RATE = 2;
  // Share of full height when crouching.
  const CROUCH_SQUASH = 0.8;
  // A stunned figure keeps its red and loses this share of its green and blue.
  const STUN_FADE = 0.45;
  const STUN_WOBBLE = 0.3; // tilt, in radians
  const STUN_SPEED = 0.02; // radians per millisecond
  const TEXTURES = new WeakMap();

  // Sets the colour the sprite is multiplied with, e.g. to dim it at night.
  function tintActor(h, hex) {
    h.tint.set(hex);
    h.stunTint.set(hex);
    h.stunTint.g *= STUN_FADE;
    h.stunTint.b *= STUN_FADE;
  }

  // A figure in the scene, showing the sheet for `key` (see sprites.js). A survivor shows its look.
  function streetActor(T, scene, key, look) {
    const group = new T.Group();
    const sprite = new T.Sprite(new T.SpriteMaterial({ alphaTest: 0.5 }));
    sprite.visible = false;
    group.add(sprite);
    scene.add(group);
    const h = {
      T,
      root: group,
      sprite,
      key,
      look: look || null,
      infected: !key.startsWith('survivor/'),
      sheet: null,
      height: 0,
      dir: 0,
      cycle: 0,
      last: null,
      speed: 0,
      tint: new T.Color(),
      stunTint: new T.Color(),
    };
    tintActor(h, 0xffffff);
    return h;
  }

  // Sizes the sprite to its sheet's cells, with the feet on the anchor point.
  function fitSprite(h, layout) {
    const metres = layout.mpp || METRES_PER_PIXEL;
    h.height = layout.h * metres;
    h.sprite.scale.set(layout.w * metres, h.height, 1);
    h.sprite.center.set(layout.pivot[0] / layout.w, 1 - layout.pivot[1] / layout.h);
  }

  // One texture per cell, made once per sheet. The sprites are drawn near their pixel size (no mipmaps)
  // and keep their sRGB colours.
  function texturesOf(T, sheet) {
    if (!TEXTURES.has(sheet)) {
      const made = sheet.cells.map((row) =>
        row.map((canvas) => {
          const tex = new T.CanvasTexture(canvas);
          tex.colorSpace = T.SRGBColorSpace;
          tex.generateMipmaps = false;
          tex.minFilter = T.LinearFilter;
          tex.magFilter = T.LinearFilter;
          return tex;
        }),
      );
      TEXTURES.set(sheet, made);
    }
    return TEXTURES.get(sheet);
  }

  // Where a figure is in its walk: facing, frame and pose. A move of more than a metre in one frame
  // counts as a teleport, not a step.
  function poseOf(h, p, ms) {
    const dt = Math.max(0.001, Math.min(0.1, ms / 1000));
    const dx = h.last ? p.x - h.last.x : 0;
    const dz = h.last ? p.y - h.last.y : 0;
    h.last = { x: p.x, y: p.y };
    const moved = Math.hypot(dx, dz);
    const step = moved > 1 ? 0 : moved;
    h.speed += (Math.min(5, step / dt) - h.speed) * (1 - Math.exp(-dt * 13));
    if (step > 0.0001) h.dir = SPRITES.stickyDirection(h.dir, SPRITES.screenAngle(dx, dz));
    const crouch = !h.infected && Boolean(p.sneaking);
    const run = !h.infected && h.speed > 3;
    if (step > 0) {
      const stride = h.infected ? STRIDE.infected : crouch ? STRIDE.crouch : run ? STRIDE.run : STRIDE.walk;
      h.cycle += step / stride;
    } else {
      // After a stop, finish on the nearest whole cycle, which is frame 0.
      const rest = Math.round(h.cycle) - h.cycle;
      const settle = dt * SETTLE_RATE;
      h.cycle = Math.abs(rest) <= settle ? Math.round(h.cycle) : h.cycle + Math.sign(rest) * settle;
    }
    // Until the sheet loads, assume the default frame count.
    const frames = h.sheet ? h.sheet.layout.frames : SPRITES.FRAMES;
    return {
      dir: h.dir,
      frame: SPRITES.frameIndex(h.cycle, frames),
      squash: crouch ? CROUCH_SQUASH : 1,
      stunned: h.infected && Number(p.stun) > 0,
    };
  }

  // Shows the figure in the pose `p` asks for. It stays hidden until its sheet has loaded.
  function animateStreetActor(h, p, ms, t) {
    const pose = poseOf(h, p, ms);
    h.root.position.set(p.x, 0, p.y);
    if (!h.sheet) {
      h.sheet = SPRITES.sheet(h.key, h.look);
      if (!h.sheet) {
        h.sprite.visible = false;
        return;
      }
      fitSprite(h, h.sheet.layout);
    }
    const { material } = h.sprite;
    h.sprite.visible = true;
    material.map = texturesOf(h.T, h.sheet)[pose.dir][pose.frame];
    material.color.copy(pose.stunned ? h.stunTint : h.tint);
    material.rotation = pose.stunned ? STUN_WOBBLE * Math.sin(t * STUN_SPEED) : 0;
    h.sprite.scale.y = h.height * pose.squash;
  }

  return { METRES_PER_PIXEL, streetActor, animateStreetActor, tintActor, poseOf, fitSprite };
});
