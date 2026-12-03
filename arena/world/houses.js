(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? { G: require('../core/geom.js') }
    : { G: root.ArenaGeom };
  const api = factory(deps.G);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaHouses = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  const DOOR_WIDTH = 1.0;
  const ROOM_MIN_LEN = 5;
  const WINDOW_PERIOD = 1.5;
  const MIN_LOT_AREA = 9;
  const MIN_SHORT_SIDE = 1.2;

  // Room types come from data/rooms.json. Node loads the file; the browser sets it with setRoomTypes.
  let roomTypes = null;
  function setRoomTypes(types) {
    roomTypes = types;
  }
  function types() {
    if (!roomTypes && typeof module === 'object' && module.exports) {
      roomTypes = require('../../data/rooms.json').types;
    }
    if (!roomTypes) throw new Error('room types not loaded');
    return roomTypes;
  }

  // Pieces of a side of length len: solid walls, and windows every WINDOW_PERIOD. gap is skipped.
  function sidePieces(len, gap) {
    const out = [];
    const step = 0.25;
    let cur = null;
    for (let s = 0; s < len - 1e-9; s += step) {
      const e = Math.min(len, s + step);
      const mid = (s + e) / 2;
      if (gap && mid >= gap[0] && mid < gap[1]) {
        cur = null;
        continue;
      }
      const phase = mid % WINDOW_PERIOD;
      const kind = phase >= 0.25 && phase < 1.25 ? 'window' : 'wall';
      if (cur && cur.kind === kind && Math.abs(cur.e - s) < 1e-9) cur.e = e;
      else {
        if (cur) out.push(cur);
        cur = { kind, s, e };
      }
    }
    if (cur) out.push(cur);
    return out;
  }

  // One rectangular house inside the lot's oriented box. Rooms split the long axis.
  // Returns null for lots that are too small to hold a door.
  function buildHouse(lot, rng, roads) {
    if (G.polygonArea(lot.poly) < MIN_LOT_AREA) return null;
    const box = G.orientedBox(lot.poly);
    let ax = box.ux;
    let ay = box.uy;
    let hw = box.hw;
    let hh = box.hh;
    if (hh > hw) {
      [ax, ay] = [-ay, ax];
      [hw, hh] = [hh, hw];
    }
    if (2 * hh < MIN_SHORT_SIDE) return null;
    const bx = -ay;
    const by = ax;
    const cx = box.cx;
    const cy = box.cy;
    const W = (lu, lv) => ({ x: cx + ax * lu + bx * lv, y: cy + ay * lu + by * lv });

    const n = Math.min(3, Math.max(1, Math.floor((2 * hw) / ROOM_MIN_LEN)));
    const step = (2 * hw) / n;
    const lu = (i) => -hw + i * step;
    const rooms = [];
    const spans = [];
    for (let i = 0; i < n; i++) {
      const lo = lu(i);
      const hi = lu(i + 1);
      spans.push({ lo, hi });
      rooms.push({
        id: `${lot.id}-r${i}`,
        type: null,
        poly: [W(lo, -hh), W(hi, -hh), W(hi, hh), W(lo, hh)],
      });
    }

    const walls = [];
    const doors = [];
    let doorCount = 0;
    const addDoor = (a, b, roomPair) => {
      const id = `${lot.id}-d${doorCount++}`;
      doors.push({ id, a, b, rooms: roomPair });
      walls.push({ a, b, kind: 'door', doorId: id, open: false });
    };

    // Partitions between rooms, each with one centred door.
    for (let i = 1; i < n; i++) {
      const u = lu(i);
      const d0 = W(u, -DOOR_WIDTH / 2);
      const d1 = W(u, DOOR_WIDTH / 2);
      walls.push({ a: W(u, -hh), b: d0, kind: 'wall', open: false });
      walls.push({ a: d1, b: W(u, hh), kind: 'wall', open: false });
      addDoor(d0, d1, [rooms[i - 1].id, rooms[i].id]);
    }

    // The front door faces the nearest road point.
    const sides = [
      { a: W(-hw, -hh), b: W(-hw, hh), out: { x: -ax, y: -ay }, lu: -hw },
      { a: W(hw, -hh), b: W(hw, hh), out: { x: ax, y: ay }, lu: hw },
      { a: W(-hw, -hh), b: W(hw, -hh), out: { x: -bx, y: -by }, lu: 0 },
      { a: W(-hw, hh), b: W(hw, hh), out: { x: bx, y: by }, lu: 0 },
    ];
    let nearest = null;
    let nearestD = Infinity;
    for (const road of roads) {
      for (const p of road.pts) {
        const d = Math.hypot(p.x - cx, p.y - cy);
        if (d < nearestD) {
          nearestD = d;
          nearest = p;
        }
      }
    }
    const toRoad = nearest ? { x: nearest.x - cx, y: nearest.y - cy } : { x: 0, y: 1 };
    let doorSide = sides[0];
    let bestDot = -Infinity;
    for (const s of sides) {
      const dot = s.out.x * toRoad.x + s.out.y * toRoad.y;
      if (dot > bestDot) {
        bestDot = dot;
        doorSide = s;
      }
    }

    const sideLen = Math.hypot(doorSide.b.x - doorSide.a.x, doorSide.b.y - doorSide.a.y);
    const dir = {
      x: (doorSide.b.x - doorSide.a.x) / sideLen,
      y: (doorSide.b.y - doorSide.a.y) / sideLen,
    };
    const t0 = sideLen / 2 - DOOR_WIDTH / 2;
    const t1 = sideLen / 2 + DOOR_WIDTH / 2;
    const at = (t) => ({ x: doorSide.a.x + dir.x * t, y: doorSide.a.y + dir.y * t });
    const doorRoomIndex = Math.min(n - 1, Math.max(0, Math.floor((doorSide.lu + hw) / step)));
    addDoor(at(t0), at(t1), [rooms[doorRoomIndex].id, 'outside']);

    // Exterior walls: windows on every side except the door gap.
    for (const s of sides) {
      const len = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
      const d = { x: (s.b.x - s.a.x) / len, y: (s.b.y - s.a.y) / len };
      const gap = s === doorSide ? [t0, t1] : null;
      for (const piece of sidePieces(len, gap)) {
        walls.push({
          a: { x: s.a.x + d.x * piece.s, y: s.a.y + d.y * piece.s },
          b: { x: s.a.x + d.x * piece.e, y: s.a.y + d.y * piece.e },
          kind: piece.kind,
          open: false,
        });
      }
    }

    // Room types: the door room is the front room; the rest are drawn by weight.
    const T = types();
    const pool = Object.keys(T).filter((k) => T[k].weight > 0);
    const pick = () => {
      let total = 0;
      for (const k of pool) total += T[k].weight;
      let r = rng() * total;
      for (const k of pool) {
        r -= T[k].weight;
        if (r < 0) return k;
      }
      return pool[pool.length - 1];
    };
    rooms.forEach((room, i) => {
      room.type = i === doorRoomIndex ? 'ruang_depan' : pick();
    });

    // Containers stand against the south wall of their room, spaced 0.9 apart.
    const containers = [];
    let containerCount = 0;
    rooms.forEach((room, i) => {
      const list = T[room.type].containers;
      const span = spans[i];
      const mid = (span.lo + span.hi) / 2;
      const usable = Math.max(0, (span.hi - span.lo) / 2 - 0.3);
      list.forEach((kind, k) => {
        const offset = list.length === 1 ? 0 : (k - (list.length - 1) / 2) * 0.9;
        const u = mid + Math.max(-usable, Math.min(usable, offset));
        containers.push({
          id: `${lot.id}-c${containerCount++}`,
          roomId: room.id,
          kind,
          pos: W(u, -hh + 0.4),
        });
      });
    });

    return {
      lotId: lot.id,
      rooms: rooms.map((r) => ({ id: r.id, type: r.type, poly: r.poly })),
      walls,
      doors,
      containers,
    };
  }

  return { buildHouse, setRoomTypes, sidePieces };
});
