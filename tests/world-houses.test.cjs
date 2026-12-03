const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../arena/core/geom.js');
const L = require('../arena/world/layout.js');
const { createRng } = require('../arena/core/rng.js');
const { buildHouse } = require('../arena/world/houses.js');
const { buildWorld } = require('../arena/world/world.js');

const load = (file, name) =>
  new Function(fs.readFileSync(path.join(__dirname, '..', file), 'utf8') + `\nreturn ${name};`)();
const braga = load('braga.js', 'braga');
const district = load('district.js', 'district');
const layout = L.buildLayout(braga, district);

const edgeDistance = (p, poly) => {
  let d = Infinity;
  for (let i = 0; i < poly.length; i++) d = Math.min(d, G.distToSegment(p, poly[i], poly[(i + 1) % poly.length]));
  return d;
};

test('every room is reachable from the outside door', () => {
  const world = buildWorld({ ...layout, lots: layout.lots.slice(0, 200) }, 1);
  assert.ok(world.houses.length > 100, `only ${world.houses.length} houses`);
  for (const h of world.houses) {
    const seen = new Set(['outside']);
    const queue = ['outside'];
    while (queue.length) {
      const cur = queue.shift();
      for (const d of h.doors) {
        const [r1, r2] = d.rooms;
        if (r1 === cur && !seen.has(r2)) {
          seen.add(r2);
          queue.push(r2);
        }
        if (r2 === cur && !seen.has(r1)) {
          seen.add(r1);
          queue.push(r1);
        }
      }
    }
    for (const r of h.rooms) assert.ok(seen.has(r.id), `room ${r.id} of lot ${h.lotId} is unreachable`);
  }
});

test('door count is at least the room count', () => {
  for (const h of buildWorld(layout, 1).houses) {
    assert.ok(h.doors.length >= h.rooms.length, `lot ${h.lotId}: ${h.doors.length} doors, ${h.rooms.length} rooms`);
  }
});

test('doors lie on their wall and are 1.0 wide', () => {
  for (const h of buildWorld(layout, 1).houses) {
    for (const d of h.doors) {
      const width = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
      assert.ok(Math.abs(width - 1) < 1e-6, `door ${d.id} is ${width} wide`);
      const mid = { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 };
      const roomId = d.rooms.find((r) => r !== 'outside');
      const room = h.rooms.find((r) => r.id === roomId);
      assert.ok(edgeDistance(mid, room.poly) < 1e-6, `door ${d.id} is off its room wall`);
    }
  }
});

test('door segments carry their doorId and start closed', () => {
  const doors = buildWorld(layout, 1).segments.filter((s) => s.kind === 'door');
  assert.ok(doors.length > 0);
  assert.ok(doors.every((s) => typeof s.doorId === 'string' && s.open === false));
});

test('containers have ids and sit inside their room', () => {
  for (const h of buildWorld(layout, 1).houses) {
    for (const c of h.containers) {
      assert.strictEqual(typeof c.id, 'string');
      const room = h.rooms.find((r) => r.id === c.roomId);
      assert.ok(room && G.pointInPolygon(c.pos, room.poly), `container ${c.id} is outside its room`);
    }
  }
});

test('reproducible for the same seed', () => {
  assert.deepStrictEqual(buildWorld(layout, 1), buildWorld(layout, 1));
});

test('buildWorld runs under 500 ms', () => {
  const t0 = Date.now();
  buildWorld(layout, 1);
  const ms = Date.now() - t0;
  assert.ok(ms < 500, `took ${ms} ms`);
});

test('a lot under 9 square units gets no house', () => {
  const tiny = { id: 1, name: '', poly: [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }] };
  assert.strictEqual(buildHouse(tiny, createRng(1), layout.roads), null);
});
