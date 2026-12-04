(function (root, factory) {
  const deps = typeof module === 'object' && module.exports
    ? { G: require('../core/geom.js') }
    : { G: root.ArenaGeom };
  const api = factory(deps.G);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaHouses = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  // 1.4 m leaves a 0.8 m band for a walker of radius 0.3.
  const DOOR_WIDTH = 1.4;
  const GARAGE_DOOR = 2.4;
  const ROOM_MIN_LEN = 5;
  const WINDOW_PERIOD = 1.5;
  const MIN_LOT_AREA = 9;
  const MAX_HALF_LEN = 5;
  const MAX_HALF_WIDTH = 4;
  const SETBACK = 2; // the front of a house stands this far inside the road side of its lot
  const WALL_GAP = 0.15; // furniture stands this far off a wall
  const FURNITURE_GAP = 0.3; // and this far from other furniture and from containers
  const DOOR_CLEAR = 0.9; // and this far from the middle of a door
  const CONTAINER_LONG = 0.6;
  const CONTAINER_DEEP = 0.5;
  const APPROACH_DIST = 1.0; // a visitor starts this far outside the front door
  const WALK_RADIUS = 0.3; // the game's walker radius
  const LATTICE_CELL = 0.5; // the game's path grid cell
  const LATTICE_PAD = 2; // metres of ground checked around a house
  const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // Plans and their chances. Each plan is drawn in the house's own frame, with its front at +y.
  const PLANS = { rumah: 40, L: 20, T: 15, teras: 12, garasi: 13 };
  // Extra width and front depth a plan adds beyond its main body. They come out of the lot's room.
  const EXTRA_WIDTH = { L: 4, garasi: 3.5 };
  const EXTRA_FRONT = { T: 4, teras: 2.5 };

  // Room types come from data/rooms.json. Node reads the file; the browser passes it to setRoomTypes.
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

  const near = (a, b) => Math.abs(a - b) < 1e-9;

  // Pieces of a wall of length len: solid runs and windows. The gap, if any, is left open.
  function sidePieces(len, gap) {
    // Cut every quarter metre, and at both ends of the gap, so the gap is exactly the door's width.
    const cuts = [len];
    for (let s = 0; s < len - 1e-9; s += 0.25) cuts.push(s);
    if (gap) cuts.push(gap[0], gap[1]);
    const ends = [...new Set(cuts.filter((c) => c >= 0 && c <= len))].sort((a, b) => a - b);
    const out = [];
    let cur = null;
    for (let i = 0; i + 1 < ends.length; i++) {
      const s = ends[i];
      const e = ends[i + 1];
      if (e - s < 1e-9) continue;
      const mid = (s + e) / 2;
      if (gap && mid >= gap[0] && mid < gap[1]) {
        if (cur) out.push(cur);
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

  // The four solid sides of a rectangle with centre c, axes (ax, ay) and (bx, by), half sizes hu and hv.
  function rectSegments(c, ax, ay, bx, by, hu, hv) {
    const corner = (su, sv) => ({ x: c.x + ax * su + bx * sv, y: c.y + ay * su + by * sv });
    const p = [corner(-hu, -hv), corner(hu, -hv), corner(hu, hv), corner(-hu, hv)];
    return p.map((a, i) => ({ a, b: p[(i + 1) % 4], kind: 'prop', open: false }));
  }

  // Furniture for one room, in plan coordinates (x across the front, y from back to front).
  // A piece is pushed against a wall and may turn; each one placed is added to obstacles.
  function placeFurniture(rect, items, obstacles, rng) {
    const placed = [];
    const fits = (b) =>
      b.x - b.sx / 2 >= rect.x0 + 0.1 &&
      b.x + b.sx / 2 <= rect.x1 - 0.1 &&
      b.y - b.sy / 2 >= rect.y0 + 0.1 &&
      b.y + b.sy / 2 <= rect.y1 - 0.1;
    const clashes = (b, o) =>
      Math.abs(b.x - o.x) < (b.sx + o.sx) / 2 + o.gap && Math.abs(b.y - o.y) < (b.sy + o.sy) / 2 + o.gap;
    for (const item of items) {
      for (let attempt = 0; attempt < 16; attempt++) {
        const turned = rng() < 0.5;
        const sx = turned ? item.sy : item.sx;
        const sy = turned ? item.sx : item.sy;
        const wall = Math.floor(rng() * 4);
        let b;
        if (wall === 0 || wall === 1) {
          const y = wall === 0 ? rect.y1 - sy / 2 - WALL_GAP : rect.y0 + sy / 2 + WALL_GAP;
          b = { x: rect.x0 + sx / 2 + 0.2 + rng() * (rect.x1 - rect.x0 - sx - 0.4), y, sx, sy };
        } else {
          const x = wall === 2 ? rect.x1 - sx / 2 - WALL_GAP : rect.x0 + sx / 2 + WALL_GAP;
          b = { x, y: rect.y0 + sy / 2 + 0.2 + rng() * (rect.y1 - rect.y0 - sy - 0.4), sx, sy };
        }
        if (!fits(b) || obstacles.some((o) => clashes(b, o))) continue;
        obstacles.push({ x: b.x, y: b.y, sx, sy, gap: FURNITURE_GAP });
        placed.push({ kind: item.kind, color: item.color, h: item.h, x: b.x, y: b.y, sx, sy });
        break;
      }
    }
    return placed;
  }

  // The direction from (x, y) to the nearest road point. North when there is no road.
  function towardNearestRoad(x, y, roads) {
    let nearest = null;
    let nearestD = Infinity;
    for (const road of roads) {
      for (const p of road.pts) {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < nearestD) {
          nearestD = d;
          nearest = p;
        }
      }
    }
    return nearest ? { x: nearest.x - x, y: nearest.y - y } : { x: 0, y: 1 };
  }

  // The rooms and roof parts of a plan, in plan coordinates. A room has kind 'room', 'porch' (open to
  // the street) or 'garage'. The front room gets the front door.
  function drawPlan(name, L, W, rng, T) {
    const rooms = [];
    const parts = [];
    const pickType = () => {
      const pool = Object.keys(T).filter((k) => T[k].weight > 0);
      let total = 0;
      for (const k of pool) total += T[k].weight;
      let r = rng() * total;
      for (const k of pool) {
        r -= T[k].weight;
        if (r < 0) return k;
      }
      return pool[pool.length - 1];
    };
    const addMain = (hasFront) => {
      const n = Math.min(2, Math.max(1, Math.floor((2 * L) / ROOM_MIN_LEN)));
      const step = (2 * L) / n;
      const front = hasFront ? Math.floor(rng() * n) : -1;
      for (let i = 0; i < n; i++) {
        const isFront = i === front;
        rooms.push({
          x0: -L + i * step,
          x1: -L + (i + 1) * step,
          y0: -W,
          y1: W,
          kind: 'room',
          type: isFront ? 'ruang_depan' : pickType(),
          front: isFront,
        });
      }
      parts.push({ x0: -L, x1: L, y0: -W, y1: W, roof: 'gable' });
    };

    if (name === 'rumah') {
      addMain(true);
    } else if (name === 'L') {
      addMain(true);
      const wx = 3 + rng();
      const wy = 2.5 + rng() * Math.max(0, 2 * W - 3.5);
      rooms.push({ x0: L, x1: L + wx, y0: W - wy, y1: W, kind: 'room', type: pickType(), front: false });
      parts.push({ x0: L, x1: L + wx, y0: W - wy, y1: W, roof: 'gable' });
    } else if (name === 'T') {
      addMain(false);
      const c = 2 + rng() * Math.max(0, L - 2.5);
      const d = 2.5 + rng() * 1.5;
      rooms.push({ x0: -c, x1: c, y0: W, y1: W + d, kind: 'room', type: 'ruang_depan', front: true });
      parts.push({ x0: -c, x1: c, y0: W, y1: W + d, roof: 'gable' });
    } else if (name === 'teras') {
      addMain(true);
      const pd = 2 + rng() * 0.5;
      rooms.push({ x0: -L, x1: L, y0: W, y1: W + pd, kind: 'porch', type: 'teras', front: false });
      parts.push({ x0: -L, x1: L, y0: W, y1: W + pd, roof: 'flat' });
    } else if (name === 'garasi') {
      addMain(true);
      const gw = 3 + rng() * 0.5;
      const gd = Math.min(2 * W - 0.5, 4.5 + rng());
      rooms.push({ x0: L, x1: L + gw, y0: W - gd, y1: W, kind: 'garage', type: 'garasi', front: false });
      parts.push({ x0: L, x1: L + gw, y0: W - gd, y1: W, roof: 'gable' });
    }
    return { rooms, parts };
  }

  // Stretches where two rooms share a wall. lower and upper are the rooms on the low and high side.
  function sharedRuns(rooms) {
    const runs = [];
    for (let i = 0; i < rooms.length; i++) {
      for (let j = i + 1; j < rooms.length; j++) {
        const a = rooms[i];
        const b = rooms[j];
        if (near(a.y1, b.y0) || near(b.y1, a.y0)) {
          const lo = Math.max(a.x0, b.x0);
          const hi = Math.min(a.x1, b.x1);
          const lower = near(a.y1, b.y0) ? i : j;
          const upper = near(a.y1, b.y0) ? j : i;
          if (hi - lo > 1e-6) runs.push({ horizontal: true, line: rooms[lower].y1, lo, hi, lower, upper });
        }
        if (near(a.x1, b.x0) || near(b.x1, a.x0)) {
          const lo = Math.max(a.y0, b.y0);
          const hi = Math.min(a.y1, b.y1);
          const lower = near(a.x1, b.x0) ? i : j;
          const upper = near(a.x1, b.x0) ? j : i;
          if (hi - lo > 1e-6) runs.push({ horizontal: false, line: rooms[lower].x1, lo, hi, lower, upper });
        }
      }
    }
    return runs;
  }

  // The parts of [lo, hi] that no covered interval reaches.
  function subtract(lo, hi, covered) {
    let pieces = [[lo, hi]];
    for (const [c0, c1] of covered) {
      const next = [];
      for (const [p0, p1] of pieces) {
        if (c1 <= p0 || c0 >= p1) next.push([p0, p1]);
        else {
          if (c0 > p0) next.push([p0, c0]);
          if (c1 < p1) next.push([c1, p1]);
        }
      }
      pieces = next;
    }
    return pieces.filter(([p0, p1]) => p1 - p0 > 1e-6);
  }

  // Segments for one stretch of a wall line from lo to hi, with an opening at gap if given.
  // windows puts windows in the stretch instead of solid wall.
  function wallRun(line, horizontal, lo, hi, gap, windows) {
    const out = [];
    const len = hi - lo;
    const local = gap ? [gap[0] - lo, gap[1] - lo] : null;
    let pieces;
    if (windows) {
      pieces = sidePieces(len, local);
    } else {
      pieces = [];
      if (local) {
        if (local[0] > 1e-9) pieces.push({ kind: 'wall', s: 0, e: local[0] });
        if (local[1] < len - 1e-9) pieces.push({ kind: 'wall', s: local[1], e: len });
      } else {
        pieces.push({ kind: 'wall', s: 0, e: len });
      }
    }
    for (const p of pieces) {
      const a = horizontal ? { x: lo + p.s, y: line } : { x: line, y: lo + p.s };
      const b = horizontal ? { x: lo + p.e, y: line } : { x: line, y: lo + p.e };
      out.push({ a, b, kind: p.kind });
    }
    return out;
  }

  // Walls, doors and windows of a plan, in plan coordinates.
  function planWalls(rooms, frontY) {
    const runs = sharedRuns(rooms);
    const walls = [];
    const doors = [];
    let doorCount = 0;
    const doorId = () => `d${doorCount++}`;
    const covered = rooms.map(() => ({ N: [], S: [], E: [], W: [] }));
    for (const run of runs) {
      if (run.horizontal) {
        covered[run.lower].N.push([run.lo, run.hi]);
        covered[run.upper].S.push([run.lo, run.hi]);
      } else {
        covered[run.lower].E.push([run.lo, run.hi]);
        covered[run.upper].W.push([run.lo, run.hi]);
      }
      // A garage shares its wall with the house, but no door joins them.
      const solid = rooms[run.lower].kind === 'garage' || rooms[run.upper].kind === 'garage';
      const mid = (run.lo + run.hi) / 2;
      const openDoor = !solid && run.hi - run.lo >= DOOR_WIDTH + 0.4;
      const gap = openDoor ? [mid - DOOR_WIDTH / 2, mid + DOOR_WIDTH / 2] : null;
      if (gap) {
        const id = doorId();
        const p0 = run.horizontal ? { x: gap[0], y: run.line } : { x: run.line, y: gap[0] };
        const p1 = run.horizontal ? { x: gap[1], y: run.line } : { x: run.line, y: gap[1] };
        doors.push({ id, a: p0, b: p1, rooms: [run.lower, run.upper], width: DOOR_WIDTH, rel: [run.lower, run.upper] });
        walls.push({ a: p0, b: p1, kind: 'door', doorId: id, open: false });
      }
      for (const s of wallRun(run.line, run.horizontal, run.lo, run.hi, gap, false)) {
        walls.push({ a: s.a, b: s.b, kind: 'wall', open: false });
      }
    }
    // Outer walls: the sides of each room that no other room shares. Porches have none; garages have no windows.
    rooms.forEach((r, i) => {
      if (r.kind === 'porch') return;
      const sides = [
        { key: 'N', line: r.y1, horizontal: true, lo: r.x0, hi: r.x1 },
        { key: 'S', line: r.y0, horizontal: true, lo: r.x0, hi: r.x1 },
        { key: 'E', line: r.x1, horizontal: false, lo: r.y0, hi: r.y1 },
        { key: 'W', line: r.x0, horizontal: false, lo: r.y0, hi: r.y1 },
      ];
      for (const side of sides) {
        let gap = null;
        if (side.key === 'N' && near(r.y1, frontY)) {
          const mid = (r.x0 + r.x1) / 2;
          if (r.front) gap = [mid - DOOR_WIDTH / 2, mid + DOOR_WIDTH / 2];
          else if (r.kind === 'garage') gap = [mid - GARAGE_DOOR / 2, mid + GARAGE_DOOR / 2];
        }
        for (const [lo, hi] of subtract(side.lo, side.hi, covered[i][side.key])) {
          const hasGap = gap && gap[0] >= lo - 1e-9 && gap[1] <= hi + 1e-9 ? gap : null;
          if (hasGap) {
            const id = doorId();
            const p0 = side.horizontal ? { x: hasGap[0], y: side.line } : { x: side.line, y: hasGap[0] };
            const p1 = side.horizontal ? { x: hasGap[1], y: side.line } : { x: side.line, y: hasGap[1] };
            doors.push({ id, a: p0, b: p1, rooms: [i, -1], width: hasGap[1] - hasGap[0], rel: [i, -1] });
            walls.push({ a: p0, b: p1, kind: 'door', doorId: id, open: false });
          }
          for (const s of wallRun(side.line, side.horizontal, lo, hi, hasGap, r.kind === 'room')) {
            walls.push({ a: s.a, b: s.b, kind: s.kind, open: false });
          }
        }
      }
    });
    return { walls, doors };
  }

  // Containers stand against a wall of their room, 0.9 m apart, and never in front of a door.
  function placeContainers(rooms, doors, T) {
    const containers = [];
    rooms.forEach((r, ri) => {
      if (r.kind !== 'room') return;
      const list = T[r.type].containers;
      const cx = (r.x0 + r.x1) / 2;
      const cy = (r.y0 + r.y1) / 2;
      const spots = [
        { x: cx, y: r.y1 - 0.4, along: r.x1 - r.x0, horizontal: true },
        { x: cx, y: r.y0 + 0.4, along: r.x1 - r.x0, horizontal: true },
        { x: r.x1 - 0.4, y: cy, along: r.y1 - r.y0, horizontal: false },
        { x: r.x0 + 0.4, y: cy, along: r.y1 - r.y0, horizontal: false },
      ];
      const nearDoor = (x, y) =>
        doors.some((d) => Math.hypot((d.a.x + d.b.x) / 2 - x, (d.a.y + d.b.y) / 2 - y) < 1.1);
      const spot = spots.find((s) => !nearDoor(s.x, s.y) && s.along > 1.6);
      if (!spot) return;
      list.forEach((kind, k) => {
        const offset = list.length === 1 ? 0 : (k - (list.length - 1) / 2) * 0.9;
        const maxOff = spot.along / 2 - 0.5;
        const o = Math.max(-maxOff, Math.min(maxOff, offset));
        const x = spot.horizontal ? spot.x + o : spot.x;
        const y = spot.horizontal ? spot.y : spot.y + o;
        if (nearDoor(x, y)) return;
        containers.push({
          roomIndex: ri,
          kind,
          x,
          y,
          hu: spot.horizontal ? CONTAINER_LONG / 2 : CONTAINER_DEEP / 2,
          hv: spot.horizontal ? CONTAINER_DEEP / 2 : CONTAINER_LONG / 2,
        });
      });
    });
    return containers;
  }

  // Where a visitor starts: just outside the front door, or the middle of an open porch.
  function entryPoint(rooms, doors) {
    const door = doors.find((d) => d.rel[1] === -1 && rooms[d.rel[0]].front) || doors.find((d) => d.rel[1] === -1);
    if (door) {
      const mid = { x: (door.a.x + door.b.x) / 2, y: (door.a.y + door.b.y) / 2 };
      const r = rooms[door.rel[0]];
      const c = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 };
      const dx = mid.x - c.x;
      const dy = mid.y - c.y;
      const len = Math.hypot(dx, dy) || 1;
      return { x: mid.x + (dx / len) * APPROACH_DIST, y: mid.y + (dy / len) * APPROACH_DIST };
    }
    const porch = rooms.find((r) => r.kind === 'porch');
    return porch ? { x: (porch.x0 + porch.x1) / 2, y: (porch.y0 + porch.y1) / 2 } : null;
  }

  // Walkability on the game's own path grid: a cell is blocked within WALK_RADIUS of a wall, furniture or a
  // container, and doors count as open. Cells are checked in plan coordinates, where the walls are axis-aligned.
  function makeWalkCheck(lattice, area, toPlan, toWorld, walls, entry, rooms) {
    const cols = area.i1 - area.i0 + 1;
    const rows = area.j1 - area.j0 + 1;
    const n = cols * rows;
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const p = toPlan(
          lattice.minX + (i + area.i0 + 0.5) * lattice.cell,
          lattice.minY + (j + area.j0 + 0.5) * lattice.cell,
        );
        px[j * cols + i] = p.x;
        py[j * cols + i] = p.y;
      }
    }
    // Visits the cells whose centres may lie within WALK_RADIUS of the plan box [x0, x1] x [y0, y1].
    const nearBox = (x0, y0, x1, y1, visit) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of [
        [x0 - WALK_RADIUS, y0 - WALK_RADIUS],
        [x1 + WALK_RADIUS, y0 - WALK_RADIUS],
        [x1 + WALK_RADIUS, y1 + WALK_RADIUS],
        [x0 - WALK_RADIUS, y1 + WALK_RADIUS],
      ]) {
        const w = toWorld(x, y);
        minX = Math.min(minX, w.x);
        maxX = Math.max(maxX, w.x);
        minY = Math.min(minY, w.y);
        maxY = Math.max(maxY, w.y);
      }
      const i0 = Math.max(0, Math.floor((minX - lattice.minX) / lattice.cell) - 1 - area.i0);
      const i1 = Math.min(cols - 1, Math.floor((maxX - lattice.minX) / lattice.cell) + 1 - area.i0);
      const j0 = Math.max(0, Math.floor((minY - lattice.minY) / lattice.cell) - 1 - area.j0);
      const j1 = Math.min(rows - 1, Math.floor((maxY - lattice.minY) / lattice.cell) + 1 - area.j0);
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) visit(j * cols + i);
      }
    };
    const wallFree = new Uint8Array(n).fill(1);
    for (const w of walls) {
      nearBox(Math.min(w.a.x, w.b.x), Math.min(w.a.y, w.b.y), Math.max(w.a.x, w.b.x), Math.max(w.a.y, w.b.y), (k) => {
        if (wallFree[k] && G.distToSegment({ x: px[k], y: py[k] }, w.a, w.b) < WALK_RADIUS) wallFree[k] = 0;
      });
    }
    // The free cell nearest p, within maxD metres, or -1.
    const nearestFree = (free, p, maxD) => {
      let best = -1;
      let bestD = maxD;
      for (let k = 0; k < n; k++) {
        if (!free[k]) continue;
        const d = Math.hypot(px[k] - p.x, py[k] - p.y);
        if (d <= bestD) {
          bestD = d;
          best = k;
        }
      }
      return best;
    };
    return function walkable(pieces) {
      const free = Uint8Array.from(wallFree);
      for (const b of pieces) {
        nearBox(b.x - b.sx / 2, b.y - b.sy / 2, b.x + b.sx / 2, b.y + b.sy / 2, (k) => {
          if (Math.abs(px[k] - b.x) < b.sx / 2 + WALK_RADIUS && Math.abs(py[k] - b.y) < b.sy / 2 + WALK_RADIUS) {
            free[k] = 0;
          }
        });
      }
      const start = nearestFree(free, entry, 1.5);
      if (start < 0) return false;
      const seen = new Uint8Array(n);
      const queue = [start];
      seen[start] = 1;
      for (let q = 0; q < queue.length; q++) {
        const k = queue[q];
        const i = k % cols;
        const j = (k - i) / cols;
        for (const [di, dj] of NEIGHBOURS) {
          const ni = i + di;
          const nj = j + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const m = nj * cols + ni;
          if (free[m] && !seen[m]) {
            seen[m] = 1;
            queue.push(m);
          }
        }
      }
      // A room counts as reached when the free cell nearest its centre, inside the room, is reached.
      return rooms.every((r) => {
        const cx = (r.x0 + r.x1) / 2;
        const cy = (r.y0 + r.y1) / 2;
        let best = -1;
        let bestD = Infinity;
        for (let k = 0; k < n; k++) {
          if (!free[k] || px[k] < r.x0 || px[k] > r.x1 || py[k] < r.y0 || py[k] > r.y1) continue;
          const d = Math.hypot(px[k] - cx, py[k] - cy);
          if (d < bestD) {
            bestD = d;
            best = k;
          }
        }
        return best >= 0 && seen[best] === 1;
      });
    };
  }

  // One house inside its lot, or null when the lot is too small or no walkable layout fits.
  // lattice is the game's path grid, { minX, minY, cell }, so walkability is checked on the cells the game uses.
  function buildHouse(lot, rng, roads, lattice = { minX: 0, minY: 0, cell: LATTICE_CELL }) {
    if (G.polygonArea(lot.poly) < MIN_LOT_AREA) return null;
    const box = G.orientedBox(lot.poly);
    const ux = box.ux;
    const uy = box.uy;
    const px = -uy;
    const py = ux;
    // The four faces of the lot's box: outward normal, direction along the facade, and the half lengths of
    // the facade and of the depth.
    const faces = [
      { x: -ux, y: -uy, e1: { x: px, y: py }, facade: box.hh, depth: box.hw },
      { x: ux, y: uy, e1: { x: px, y: py }, facade: box.hh, depth: box.hw },
      { x: -px, y: -py, e1: { x: ux, y: uy }, facade: box.hw, depth: box.hh },
      { x: px, y: py, e1: { x: ux, y: uy }, facade: box.hw, depth: box.hh },
    ];
    const toRoad = towardNearestRoad(box.cx, box.cy, roads);
    let face = 0;
    let bestDot = -Infinity;
    faces.forEach((f, i) => {
      const dot = f.x * toRoad.x + f.y * toRoad.y;
      if (dot > bestDot) {
        bestDot = dot;
        face = i;
      }
    });
    const F = faces[face];
    const E1 = F.e1;
    const E2 = { x: F.x, y: F.y };
    const T = types();

    let total = 0;
    for (const k of Object.keys(PLANS)) total += PLANS[k];
    let pick = rng() * total;
    let planName = 'rumah';
    for (const k of Object.keys(PLANS)) {
      pick -= PLANS[k];
      if (pick < 0) {
        planName = k;
        break;
      }
    }
    const dimsFor = (name) => {
      const L = Math.min(F.facade - (EXTRA_WIDTH[name] || 0) / 2 - 0.1, MAX_HALF_LEN);
      const W = Math.min((2 * F.depth - SETBACK - (EXTRA_FRONT[name] || 0)) / 2 - 0.1, MAX_HALF_WIDTH);
      return 2 * L >= 4 && 2 * W >= 3 ? { L, W } : null;
    };
    let dims = dimsFor(planName);
    if (!dims) {
      planName = 'rumah';
      dims = dimsFor(planName);
    }

    // Draws the plan at this size and places it on the lot. fits is false when a part sticks out of the lot.
    const layoutPlan = (L, W) => {
      const plan = drawPlan(planName, L, W, rng, T);
      const rooms = plan.rooms;
      const frontY = Math.max(...rooms.map((r) => r.y1));
      const { walls: planSegs, doors: planDoors } = planWalls(rooms, frontY);
      const planContainers = placeContainers(rooms, planDoors, T);
      let xMin = Infinity;
      let xMax = -Infinity;
      let yMin = Infinity;
      let yMax = -Infinity;
      for (const p of rooms.concat(plan.parts)) {
        xMin = Math.min(xMin, p.x0);
        xMax = Math.max(xMax, p.x1);
        yMin = Math.min(yMin, p.y0);
        yMax = Math.max(yMax, p.y1);
      }
      const xc = (xMin + xMax) / 2;
      const yc = (yMin + yMax) / 2;
      // The plan's front sits SETBACK metres inside the road side of the lot.
      const shift = F.depth - SETBACK - (yMax - yc);
      const P = (x, y) => ({
        x: box.cx + E1.x * (x - xc) + E2.x * (y - yc + shift),
        y: box.cy + E1.y * (x - xc) + E2.y * (y - yc + shift),
      });
      // The inverse of P: a world point in plan coordinates.
      const Q = (wx, wy) => {
        const dx = wx - box.cx;
        const dy = wy - box.cy;
        return { x: xc + dx * E1.x + dy * E1.y, y: yc - shift + dx * E2.x + dy * E2.y };
      };
      const rectPoly = (r) => [P(r.x0, r.y0), P(r.x1, r.y0), P(r.x1, r.y1), P(r.x0, r.y1)];
      // Every part must stand on its own lot, not over a neighbour's.
      const fits = plan.parts.every((p) => rectPoly(p).every((c) => G.pointInPolygon(c, lot.poly)));
      return {
        plan,
        rooms,
        planSegs,
        planDoors,
        planContainers,
        xMin,
        xMax,
        yMin,
        yMax,
        xc,
        yc,
        P,
        Q,
        rectPoly,
        fits,
      };
    };
    let laid = null;
    while (dims && !laid) {
      const cand = layoutPlan(dims.L, dims.W);
      if (cand.fits) {
        laid = cand;
      } else {
        // Shrink by half a metre, and stop when the plan is below its smallest size.
        const L = dims.L - 0.5;
        const W = dims.W - 0.5;
        dims = 2 * L >= 4 && 2 * W >= 3 ? { L, W } : null;
      }
    }
    if (!laid) return null;
    const { plan, rooms, planSegs, planDoors, planContainers, xMin, xMax, yMin, yMax, xc, yc, P, Q, rectPoly } = laid;

    const doorZones = planDoors.map((d) => {
      const m = { x: (d.a.x + d.b.x) / 2, y: (d.a.y + d.b.y) / 2 };
      return { x: m.x, y: m.y, sx: 2 * DOOR_CLEAR, sy: 2 * DOOR_CLEAR, gap: 0 };
    });
    const containerZones = planContainers.map((c) => ({
      x: c.x,
      y: c.y,
      sx: 2 * c.hu,
      sy: 2 * c.hv,
      gap: FURNITURE_GAP,
    }));
    const planProps = [];
    const obstacles = [...doorZones, ...containerZones];

    const entry = entryPoint(rooms, planDoors);
    if (!entry) return null;
    const ring = rooms.flatMap((r) => [
      P(r.x0 - LATTICE_PAD, r.y0 - LATTICE_PAD),
      P(r.x1 + LATTICE_PAD, r.y0 - LATTICE_PAD),
      P(r.x1 + LATTICE_PAD, r.y1 + LATTICE_PAD),
      P(r.x0 - LATTICE_PAD, r.y1 + LATTICE_PAD),
    ]);
    const area = {
      i0: Math.floor((Math.min(...ring.map((p) => p.x)) - lattice.minX) / lattice.cell) - 1,
      i1: Math.ceil((Math.max(...ring.map((p) => p.x)) - lattice.minX) / lattice.cell) + 1,
      j0: Math.floor((Math.min(...ring.map((p) => p.y)) - lattice.minY) / lattice.cell) - 1,
      j1: Math.ceil((Math.max(...ring.map((p) => p.y)) - lattice.minY) / lattice.cell) + 1,
    };
    const walkable = makeWalkCheck(
      lattice,
      area,
      Q,
      P,
      planSegs.filter((s) => s.kind !== 'door'),
      entry,
      rooms,
    );

    rooms.forEach((r, i) => {
      if (r.kind !== 'room') return;
      const items = T[r.type].furniture || [];
      for (const piece of placeFurniture(r, items, obstacles, rng)) planProps.push({ roomIndex: i, ...piece });
      // The house must stay walkable: this room's newest pieces go first, then its containers.
      while (!walkable([...containerZones, ...planProps])) {
        let k = planProps.length - 1;
        while (k >= 0 && planProps[k].roomIndex !== i) k--;
        if (k >= 0) {
          planProps.splice(k, 1);
        } else {
          const j = planContainers.findIndex((c) => c.roomIndex === i);
          if (j < 0) break;
          planContainers.splice(j, 1);
          containerZones.splice(j, 1);
        }
        obstacles.length = 0;
        obstacles.push(
          ...doorZones,
          ...containerZones,
          ...planProps.map((p) => ({ x: p.x, y: p.y, sx: p.sx, sy: p.sy, gap: FURNITURE_GAP })),
        );
      }
    });
    if (!walkable([...containerZones, ...planProps])) return null;

    const roomsOut = rooms.map((r, i) => ({
      id: `${lot.id}-r${i}`,
      type: r.type,
      kind: r.kind,
      poly: rectPoly(r),
    }));
    const idOf = (k) => (k === -1 ? 'outside' : roomsOut[k].id);
    const doorsOut = planDoors.map((d) => ({
      id: d.id,
      a: P(d.a.x, d.a.y),
      b: P(d.b.x, d.b.y),
      rooms: [idOf(d.rel[0]), idOf(d.rel[1])],
      width: d.width,
    }));
    const wallsOut = planSegs.map((s) => {
      const out = { a: P(s.a.x, s.a.y), b: P(s.b.x, s.b.y), kind: s.kind, open: false };
      if (s.doorId) out.doorId = s.doorId;
      return out;
    });
    const containersOut = planContainers.map((c, k) => ({
      id: `${lot.id}-c${k}`,
      roomId: roomsOut[c.roomIndex].id,
      kind: c.kind,
      pos: P(c.x, c.y),
      hu: c.hu,
      hv: c.hv,
    }));
    const propsOut = planProps.map((p, k) => {
      const centre = P(p.x, p.y);
      return {
        id: `${lot.id}-f${k}`,
        roomId: roomsOut[p.roomIndex].id,
        kind: p.kind,
        color: p.color,
        x: centre.x,
        y: centre.y,
        ax: E1.x,
        ay: E1.y,
        bx: E2.x,
        by: E2.y,
        hu: p.sx / 2,
        hv: p.sy / 2,
        h: p.h,
      };
    });
    for (const c of containersOut) wallsOut.push(...rectSegments(c.pos, E1.x, E1.y, E2.x, E2.y, c.hu, c.hv));
    for (const p of propsOut) wallsOut.push(...rectSegments({ x: p.x, y: p.y }, E1.x, E1.y, E2.x, E2.y, p.hu, p.hv));
    const partsOut = plan.parts.map((p) => ({ poly: rectPoly(p), roof: p.roof }));
    const centre = P(xc, yc);
    return {
      lotId: lot.id,
      plan: planName,
      frame: {
        cx: centre.x,
        cy: centre.y,
        ax: E1.x,
        ay: E1.y,
        bx: E2.x,
        by: E2.y,
        hw: (xMax - xMin) / 2,
        hh: (yMax - yMin) / 2,
      },
      rooms: roomsOut,
      parts: partsOut,
      walls: wallsOut,
      doors: doorsOut,
      containers: containersOut,
      props: propsOut,
    };
  }

  return { buildHouse, setRoomTypes, sidePieces };
});
