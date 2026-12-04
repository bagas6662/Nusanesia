const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../arena/core/geom.js');
const L = require('../arena/world/layout.js');
const ArenaGrid = require('../arena/core/grid.js');
const { createRng } = require('../arena/core/rng.js');
const { buildHouse } = require('../arena/world/houses.js');
const { buildWorld, overlaps } = require('../arena/world/world.js');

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

// A point in a house's own frame: u along the front, v out from the front.
const localOf = (f, p) => ({
  u: (p.x - f.cx) * f.ax + (p.y - f.cy) * f.ay,
  v: (p.x - f.cx) * f.bx + (p.y - f.cy) * f.by,
});
const centreOf = (poly) => ({
  x: poly.reduce((s, p) => s + p.x, 0) / poly.length,
  y: poly.reduce((s, p) => s + p.y, 0) / poly.length,
});
const cornersOf = (p) =>
  [-p.hu, p.hu].flatMap((su) => [-p.hv, p.hv].map((sv) => ({ x: p.x + p.ax * su + p.bx * sv, y: p.y + p.ay * su + p.by * sv })));

test('every room is reachable from the outside door, or from an open porch', () => {
  const world = buildWorld({ ...layout, lots: layout.lots.slice(0, 200) }, 1);
  assert.ok(world.houses.length > 80, `only ${world.houses.length} houses`);
  for (const h of world.houses) {
    const start = ['outside', ...h.rooms.filter((r) => r.kind === 'porch').map((r) => r.id)];
    const seen = new Set(start);
    const queue = [...start];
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

test('every room but an open porch has a door', () => {
  for (const h of buildWorld(layout, 1).houses) {
    const closed = h.rooms.filter((r) => r.kind !== 'porch').length;
    assert.ok(h.doors.length >= closed, `lot ${h.lotId}: ${h.doors.length} doors, ${closed} closed rooms`);
  }
});

test('houses come in several plans', () => {
  const plans = new Set(buildWorld(layout, 1).houses.map((h) => h.plan));
  for (const name of ['rumah', 'L', 'T', 'teras', 'garasi']) assert.ok(plans.has(name), `no ${name} house`);
});

test('doors lie on their wall: 1.4 m wide, or 2.4 m for a garage', () => {
  for (const h of buildWorld(layout, 1).houses) {
    for (const d of h.doors) {
      const width = Math.hypot(d.b.x - d.a.x, d.b.y - d.a.y);
      assert.ok(
        Math.abs(width - 1.4) < 1e-6 || Math.abs(width - 2.4) < 1e-6,
        `door ${d.id} is ${width} wide`,
      );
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

test('a house fits in 18 by 12 metres', () => {
  for (const h of buildWorld(layout, 1).houses) {
    assert.ok(
      2 * h.frame.hw <= 18 + 1e-9 && 2 * h.frame.hh <= 12 + 1e-9,
      `lot ${h.lotId} is ${2 * h.frame.hw} by ${2 * h.frame.hh}`,
    );
  }
});

test('furniture stands inside its room', () => {
  let count = 0;
  for (const h of buildWorld(layout, 1).houses) {
    for (const p of h.props) {
      count++;
      const room = h.rooms.find((r) => r.id === p.roomId);
      for (const c of cornersOf(p)) assert.ok(G.pointInPolygon(c, room.poly), `${p.id} sticks out of ${room.id}`);
    }
  }
  assert.ok(count > 100, `only ${count} pieces of furniture`);
});

test('furniture keeps 0.9 m clear of every door', () => {
  for (const h of buildWorld(layout, 1).houses) {
    for (const p of h.props) {
      const pc = localOf(h.frame, p);
      for (const d of h.doors) {
        const m = localOf(h.frame, { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 });
        const clear = Math.abs(m.u - pc.u) >= p.hu + 0.9 - 1e-9 || Math.abs(m.v - pc.v) >= p.hv + 0.9 - 1e-9;
        assert.ok(clear, `${p.id} is in the way of ${d.id}`);
      }
    }
  }
});

test('each piece of furniture and each container has four solid sides', () => {
  for (const h of buildWorld(layout, 1).houses) {
    const sides = h.walls.filter((s) => s.kind === 'prop').length;
    assert.strictEqual(sides, 4 * (h.props.length + h.containers.length), `lot ${h.lotId}`);
  }
});

test('every room stays reachable on foot, furniture included', () => {
  const world = buildWorld(layout, 1);
  for (const h of world.houses) {
    const f = h.frame;
    // The game grids cells from the layout's bounds, so snap this local grid onto the same cell lines.
    const snap = (v, origin) => origin + Math.floor((v - origin) / 0.5) * 0.5;
    const bounds = {
      minX: snap(f.cx - 30, layout.bounds.minX),
      maxX: f.cx + 30,
      minY: snap(f.cy - 30, layout.bounds.minY),
      maxY: f.cy + 30,
    };
    const inBounds = (p) => p.x > bounds.minX && p.x < bounds.maxX && p.y > bounds.minY && p.y < bounds.maxY;
    const segments = world.segments.filter((s) => s.kind !== 'door' && (inBounds(s.a) || inBounds(s.b)));
    const solids = world.solids.filter((poly) => poly.some(inBounds));
    const grid = ArenaGrid.createGrid({ bounds, cell: 0.5, segments, radius: 0.3, solids });
    // Walking starts from the street side: the outside door, or the open front of a porch.
    let from = null;
    const door = h.doors.find((d) => d.rooms.includes('outside'));
    if (door) {
      const mid = { x: (door.a.x + door.b.x) / 2, y: (door.a.y + door.b.y) / 2 };
      const inner = h.rooms.find((r) => r.id === door.rooms.find((x) => x !== 'outside'));
      const c0 = centreOf(inner.poly);
      const dx = mid.x - c0.x;
      const dy = mid.y - c0.y;
      const len = Math.hypot(dx, dy) || 1;
      from = ArenaGrid.nearestWalkable(grid, { x: mid.x + (dx / len) * 1.5, y: mid.y + (dy / len) * 1.5 }, 4);
    } else {
      const porch = h.rooms.find((r) => r.kind === 'porch');
      if (porch) {
        const c = centreOf(porch.poly);
        from = ArenaGrid.nearestWalkable(grid, { x: c.x + f.bx * 4, y: c.y + f.by * 4 }, 4);
      }
    }
    assert.ok(from, `lot ${h.lotId}: nothing walkable at the street side`);
    for (const r of h.rooms) {
      const goal = ArenaGrid.nearestWalkable(grid, centreOf(r.poly), 3);
      assert.ok(goal && ArenaGrid.findPath(grid, from, goal), `room ${r.id} of lot ${h.lotId} cannot be reached`);
    }
  }
});

test('no two houses share ground', () => {
  const houses = buildWorld(layout, 1).houses;
  for (let i = 0; i < houses.length; i++) {
    for (let j = i + 1; j < houses.length; j++) {
      const shared = houses[i].parts.some((a) => houses[j].parts.some((b) => overlaps(a.poly, b.poly)));
      assert.ok(!shared, `lots ${houses[i].lotId} and ${houses[j].lotId} overlap`);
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
