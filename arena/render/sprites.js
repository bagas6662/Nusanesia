// Sprite sheets for the figures in the arena and the menu portrait. A sheet has a column per frame
// and 4 rows (south, east, north, west). Every cell has `pad` transparent pixels around it.
// Survivors and zombies are built from the LPC layers (lpc.js).
// The art and its licences are listed in assets/CREDITS.md.
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaSprites = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const LPC = root.ArenaLpc || require('./lpc.js');
  const DIRS = ['south', 'east', 'north', 'west'];
  // Frames in a walk cycle.
  const FRAMES = 12;
  const LPC_KEY = 'survivor/lpc';
  // Zombies wear the survivor base. A mark is [x, y, w, h] in cell pixels.
  const BLOOD = '#5c1212';
  // Red plus on a zombie's face.
  const CROSS = '#b3161c';
  // A brute is the same figure scaled up as a whole.
  const BRUTE = 1.1;
  const ZOMBIES = [
    {
      look: {
        gender: 'male', hair: 'bald', accessory: 'none', top: 'buttoned',
        skin: '#8b9e84', hairColor: '#4d3424', jacket: '#6e7468',
      },
      scale: 1,
      marks: [[56, 70, 4, 3], [66, 78, 5, 4]],
    },
    {
      look: {
        gender: 'male', hair: 'short', accessory: 'none', top: 'polo',
        skin: '#7d8f6f', hairColor: '#2b2420', jacket: '#4f5b6b',
      },
      scale: 1,
      marks: [[62, 66, 3, 5], [58, 80, 4, 3]],
    },
    {
      look: {
        gender: 'female', hair: 'tied', accessory: 'none', top: 'cardigan',
        skin: '#9aa58f', hairColor: '#3a2a20', jacket: '#7a5f47',
      },
      scale: 1,
      marks: [[60, 72, 5, 3]],
    },
    {
      look: {
        gender: 'female', hair: 'long', accessory: 'none', top: 'buttoned',
        skin: '#8b9e84', hairColor: '#55402e', jacket: '#5c6b7a',
      },
      scale: 1,
      marks: [[54, 74, 3, 4], [68, 68, 4, 3]],
    },
    {
      look: {
        gender: 'male', hair: 'short', accessory: 'cap', top: 'longsleeve',
        skin: '#9aa58f', hairColor: '#3d3a36', jacket: '#8a7f6a',
      },
      scale: 1,
      marks: [[64, 84, 4, 3]],
    },
    {
      look: {
        gender: 'male', hair: 'bald', accessory: 'none', top: 'leather',
        skin: '#7d8f6f', hairColor: '#3a2d24', jacket: '#5a4530',
      },
      scale: BRUTE,
      marks: [[50, 68, 5, 4], [70, 76, 6, 3], [60, 88, 4, 3]],
    },
    {
      look: {
        gender: 'female', hair: 'long', accessory: 'none', top: 'leather',
        skin: '#9aa58f', hairColor: '#2b2420', jacket: '#5a4530',
      },
      scale: BRUTE,
      marks: [[52, 70, 4, 4], [66, 84, 5, 3]],
    },
  ];
  const ZOMBIE_KEYS = ZOMBIES.map((_, i) => `infected/lpc-${i}`);
  // Ground directions as (x, z) in the arena: right on screen, and towards the camera.
  const RIGHT = [Math.SQRT1_2, -Math.SQRT1_2];
  const TOWARD = [Math.SQRT1_2, Math.SQRT1_2];
  // Centre angle of each direction, in DIRS order.
  const CENTRE = [Math.PI / 2, 0, -Math.PI / 2, Math.PI];

  // Every look shares one key, since the look picks its LPC layers.
  function survivorKey() {
    return LPC_KEY;
  }

  // The same id always gets the same sheet.
  function infectedKey(id) {
    const text = String(id);
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return ZOMBIE_KEYS[hash % ZOMBIE_KEYS.length];
  }

  // The zombie a key stands for, or null for any other key.
  function zombieOf(key) {
    const i = ZOMBIE_KEYS.indexOf(key);
    return i < 0 ? null : ZOMBIES[i];
  }

  // Angle of a ground move as seen on screen: 0 is right, PI/2 is towards the camera.
  function screenAngle(dx, dz) {
    return Math.atan2(dx * TOWARD[0] + dz * TOWARD[1], dx * RIGHT[0] + dz * RIGHT[1]);
  }

  // Index into DIRS for a screen angle.
  function directionOf(angle) {
    if (Math.abs(angle) < Math.PI / 4) return 1;
    if (angle >= Math.PI / 4 && angle < (3 * Math.PI) / 4) return 0;
    if (angle <= -Math.PI / 4 && angle > (-3 * Math.PI) / 4) return 2;
    return 3;
  }

  // Keeps the previous direction up to 0.2 rad past a boundary, so diagonal walking does not flicker.
  function stickyDirection(previous, angle) {
    const next = directionOf(angle);
    if (previous === undefined || previous === next) return next;
    const off = Math.atan2(Math.sin(angle - CENTRE[previous]), Math.cos(angle - CENTRE[previous]));
    return Math.abs(off) < Math.PI / 4 + 0.2 ? previous : next;
  }

  // Frame for a point in the walk cycle, where one whole cycle is 1 (not 2π).
  function frameIndex(cycle, frames = FRAMES) {
    const within = ((cycle % 1) + 1) % 1;
    return Math.min(frames - 1, Math.floor(within * frames));
  }

  // The menu bust: the head and shoulders, cut from the south-facing first frame.
  function portraitBox(head, layout) {
    const [top, cx] = head;
    const x0 = Math.max(0, Math.round(cx - 34));
    const y0 = Math.max(0, Math.round(top - 8));
    return { x: x0, y: y0, w: Math.min(layout.w, Math.round(cx + 34)) - x0, h: Math.min(layout.h, y0 + 100) - y0 };
  }

  // Row of the first blue pixel near the eyes, or 0 if there is none. Hair and caps do not move it.
  function eyeRow(canvas) {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    for (let y = 40; y < 66; y++) {
      for (let x = 40; x < 90; x++) {
        const i = (y * canvas.width + x) * 4;
        if (data[i + 3] > 0 && data[i + 2] > data[i] + 30 && data[i + 2] > data[i + 1]) return y;
      }
    }
    return 0;
  }

  // A bar of rows, one px tall and t px wide, from (x0, y0) down to (x1, y1). Its edges stay on the pixel grid.
  function slash(x0, y0, x1, y1, t) {
    const n = y1 - y0;
    const bars = [];
    for (let s = 0; s <= n; s++) bars.push([Math.round(x0 + ((x1 - x0) * s) / n), y0 + s, t, 1]);
    return bars;
  }

  // Red X on the face, from the row of the eyes. The back has no face. Sizes are for the LPC base.
  function crossMarks(eye, dir) {
    if (dir === 2) return [];
    const top = eye - 20;
    const bottom = eye + 7;
    if (dir === 0) return [...slash(50, top, 74, bottom, 4), ...slash(74, top, 50, bottom, 4)];
    if (dir === 1) return [...slash(57, top, 73, bottom, 4), ...slash(73, top, 57, bottom, 4)];
    return [...slash(52, top, 68, bottom, 4), ...slash(68, top, 52, bottom, 4)];
  }

  // Blood on the clothes: drops and smears, the same for a seed and direction every time.
  function spatter(seed, dir) {
    let s = (Math.imul(seed, 2654435761) + dir * 40503 + 12345) >>> 0;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    const marks = [];
    for (let i = 0; i < 20; i++) {
      const size = rnd() < 0.5 ? 2 : 3;
      marks.push([44 + Math.floor(rnd() * 40), 64 + Math.floor(rnd() * 44), size, size]);
    }
    for (let i = 0; i < 5; i++) marks.push([46 + Math.floor(rnd() * 36), 72 + Math.floor(rnd() * 32), 4, 4]);
    return marks;
  }

  // Zombies share the survivor base. Their marks go on copies, so the survivor sheets stay clean.
  const zombieSheets = new Map();

  // Each animation has its own marked copy, so an attack shows the marks on its rows too.
  function zombieSheet(key, anim) {
    const id = anim ? `${key}|${anim}` : key;
    if (!zombieSheets.has(id)) {
      const zombie = zombieOf(key);
      const seed = [...key].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);
      const base = LPC.composed(zombie.look, anim);
      if (!base) return null;
      const cells = base.cells.map((row, dir) =>
        row.map((cell) => {
          const canvas = document.createElement('canvas');
          canvas.width = cell.width;
          canvas.height = cell.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(cell, 0, 0);
          // Marks go only over drawn pixels, so none floats outside the figure.
          ctx.globalCompositeOperation = 'source-atop';
          ctx.fillStyle = BLOOD;
          for (const [x, y, w, h] of zombie.marks) ctx.fillRect(x, y, w, h);
          for (const [x, y, w, h] of spatter(seed, dir)) ctx.fillRect(x, y, w, h);
          ctx.fillStyle = CROSS;
          for (const [x, y, w, h] of crossMarks(eyeRow(canvas) || 58, dir)) ctx.fillRect(x, y, w, h);
          ctx.globalCompositeOperation = 'source-over';
          return canvas;
        }),
      );
      // Scale goes on the metres per pixel, so every proportion stays the same.
      const layout = { ...base.layout, mpp: base.layout.mpp * zombie.scale };
      zombieSheets.set(id, { layout, cells, heads: base.heads });
    }
    return zombieSheets.get(id);
  }

  // The cut sheet for a key, or null for a key that is neither an LPC survivor nor a zombie. An animation
  // name asks for an attack's rows, which only the LPC figures have.
  function sheet(key, look, anim) {
    if (key === LPC_KEY) return LPC.composed(look, anim);
    if (zombieOf(key)) return zombieSheet(key, anim);
    return null;
  }

  // The menu bust for a look as a canvas. Resolves to null if the sheet cannot load.
  function portraitAsync(look, scale = 3) {
    return LPC.composedAsync(look).then(
      (s) => (s ? drawBust(s, scale) : null),
      () => null,
    );
  }

  function drawBust(s, scale) {
    const head = (s.heads && s.heads[0][0]) || [10, s.layout.w / 2, 10];
    const box = portraitBox(head, s.layout);
    const out = document.createElement('canvas');
    out.width = box.w * scale;
    out.height = box.h * scale;
    const ctx = out.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(s.cells[0][0], box.x, box.y, box.w, box.h, 0, 0, out.width, out.height);
    return out;
  }

  return {
    DIRS,
    FRAMES,
    ZOMBIE_KEYS,
    survivorKey,
    infectedKey,
    zombieOf,
    screenAngle,
    directionOf,
    stickyDirection,
    frameIndex,
    crossMarks,
    spatter,
    portraitBox,
    sheet,
    portraitAsync,
  };
});
