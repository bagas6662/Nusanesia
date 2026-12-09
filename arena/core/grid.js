(function (root, factory) {
  const geom = typeof module === 'object' && module.exports ? require('./geom.js') : root.ArenaGeom;
  const api = factory(geom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaGrid = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  const SQRT2 = Math.SQRT2;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  // OPP[k] is the direction back from a neighbour. Each edge is stored under one of FORWARD and mirrored.
  const OPP = [1, 0, 3, 2, 7, 6, 5, 4];
  const FORWARD = [0, 2, 4, 6];

  function centerOf(grid, idx) {
    const i = idx % grid.cols;
    const j = (idx - i) / grid.cols;
    return { x: grid.minX + (i + 0.5) * grid.cell, y: grid.minY + (j + 0.5) * grid.cell };
  }

  // Cell index for a point, or -1 outside the grid.
  function indexOf(grid, p) {
    const i = Math.floor((p.x - grid.minX) / grid.cell);
    const j = Math.floor((p.y - grid.minY) / grid.cell);
    if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) return -1;
    return j * grid.cols + i;
  }

  // Distance from point (px, py) to the segment (ax, ay)-(bx, by). Same result as geom.distToSegment.
  function pointSegment(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let cx = ax;
    let cy = ay;
    if (len2 !== 0) {
      const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
      cx = ax + dx * t;
      cy = ay + dy * t;
    }
    return Math.hypot(px - cx, py - cy);
  }

  function orientation(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  // Shortest distance between the segments (px, py)-(qx, qy) and (ax, ay)-(bx, by). Zero when they cross.
  function segmentGap(px, py, qx, qy, ax, ay, bx, by) {
    const crossing =
      orientation(px, py, qx, qy, ax, ay) * orientation(px, py, qx, qy, bx, by) < 0 &&
      orientation(ax, ay, bx, by, px, py) * orientation(ax, ay, bx, by, qx, qy) < 0;
    if (crossing) return 0;
    return Math.min(
      pointSegment(px, py, ax, ay, bx, by),
      pointSegment(qx, qy, ax, ay, bx, by),
      pointSegment(ax, ay, px, py, qx, qy),
      pointSegment(bx, by, px, py, qx, qy),
    );
  }

  // Cell columns (or rows) that the interval lo..hi touches, clipped to the grid.
  function cellSpan(lo, hi, origin, cell, count) {
    return [Math.max(0, Math.floor((lo - origin) / cell)), Math.min(count - 1, Math.floor((hi - origin) / cell))];
  }

  // Per cell, the segments whose box grown by radius reaches it, as a list: list[start[c]..start[c + 1]).
  function indexSegments(segments, cell, radius, cols, rows, minX, minY) {
    const n = cols * rows;
    const spans = segments.map((s) => [
      ...cellSpan(Math.min(s.a.x, s.b.x) - radius, Math.max(s.a.x, s.b.x) + radius, minX, cell, cols),
      ...cellSpan(Math.min(s.a.y, s.b.y) - radius, Math.max(s.a.y, s.b.y) + radius, minY, cell, rows),
    ]);
    const start = new Int32Array(n + 1);
    for (const [i0, i1, j0, j1] of spans) {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) start[j * cols + i + 1]++;
      }
    }
    for (let c = 0; c < n; c++) start[c + 1] += start[c];
    const fill = start.slice(0, n);
    const list = new Int32Array(start[n]);
    spans.forEach(([i0, i1, j0, j1], k) => {
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) list[fill[j * cols + i]++] = k;
      }
    });
    return { start, list };
  }

  // True when the straight line pq keeps radius clear of every closed wall. Only walls indexed near pq are checked.
  function lineClear(grid, p, q) {
    const r = grid.radius;
    const [i0, i1] = cellSpan(Math.min(p.x, q.x) - r, Math.max(p.x, q.x) + r, grid.minX, grid.cell, grid.cols);
    const [j0, j1] = cellSpan(Math.min(p.y, q.y) - r, Math.max(p.y, q.y) + r, grid.minY, grid.cell, grid.rows);
    const { start, list } = grid.wallIndex;
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const idx = j * grid.cols + i;
        for (let t = start[idx]; t < start[idx + 1]; t++) {
          const k = list[t];
          if (!grid.shut[k]) continue;
          const s = grid.segments[k];
          if (segmentGap(p.x, p.y, q.x, q.y, s.a.x, s.a.y, s.b.x, s.b.y) < r) return false;
        }
      }
    }
    return true;
  }

  // A cell is blocked when a closed wall is within radius of its centre, or its centre is inside a solid.
  // An edge is walkable only when its line keeps radius clear of every closed wall; geometry is cached in effectCache.
  const effectCache = new WeakMap();

  // Slots are cell indices for blocked cells, and n + cell * 8 + direction for blocked edges.
  function wallEffects(segments, solids, cell, radius, cols, rows, minX, minY) {
    const hit = effectCache.get(segments);
    if (hit && hit.solids === solids && hit.length === segments.length && hit.cell === cell && hit.radius === radius
      && hit.cols === cols && hit.rows === rows && hit.minX === minX && hit.minY === minY) return hit;
    const n = cols * rows;
    // An edge is at most one cell diagonal long, so a cell farther than this from a segment has no blocked edge.
    const reach = radius + cell * SQRT2;
    const perSegment = new Array(segments.length);
    for (let s = 0; s < segments.length; s++) {
      const seg = segments[s];
      const out = [];
      const i0 = Math.max(0, Math.floor((Math.min(seg.a.x, seg.b.x) - reach - minX) / cell));
      const i1 = Math.min(cols - 1, Math.floor((Math.max(seg.a.x, seg.b.x) + reach - minX) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(seg.a.y, seg.b.y) - reach - minY) / cell));
      const j1 = Math.min(rows - 1, Math.floor((Math.max(seg.a.y, seg.b.y) + reach - minY) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * cols + i;
          const cx = minX + (i + 0.5) * cell;
          const cy = minY + (j + 0.5) * cell;
          const d = pointSegment(cx, cy, seg.a.x, seg.a.y, seg.b.x, seg.b.y);
          if (d < radius) out.push(idx);
          if (d >= reach) continue;
          for (const k of FORWARD) {
            const ni = i + DIRS[k][0];
            const nj = j + DIRS[k][1];
            if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
            // Every point of an edge lies within half its length of the edge's midpoint, so a far midpoint clears it.
            const half = k < 4 ? cell / 2 : (cell * SQRT2) / 2;
            const mx = cx + (DIRS[k][0] * cell) / 2;
            const my = cy + (DIRS[k][1] * cell) / 2;
            if (pointSegment(mx, my, seg.a.x, seg.a.y, seg.b.x, seg.b.y) >= radius + half) continue;
            const fx = cx + DIRS[k][0] * cell;
            const fy = cy + DIRS[k][1] * cell;
            if (segmentGap(cx, cy, fx, fy, seg.a.x, seg.a.y, seg.b.x, seg.b.y) < radius) {
              out.push(n + idx * 8 + k);
              out.push(n + (nj * cols + ni) * 8 + OPP[k]);
            }
          }
        }
      }
      perSegment[s] = Int32Array.from(out);
    }
    const solidSlots = [];
    for (const poly of solids) {
      let bMinX = Infinity;
      let bMinY = Infinity;
      let bMaxX = -Infinity;
      let bMaxY = -Infinity;
      for (const p of poly) {
        bMinX = Math.min(bMinX, p.x);
        bMaxX = Math.max(bMaxX, p.x);
        bMinY = Math.min(bMinY, p.y);
        bMaxY = Math.max(bMaxY, p.y);
      }
      const i0 = Math.max(0, Math.floor((bMinX - minX) / cell));
      const i1 = Math.min(cols - 1, Math.floor((bMaxX - minX) / cell));
      const j0 = Math.max(0, Math.floor((bMinY - minY) / cell));
      const j1 = Math.min(rows - 1, Math.floor((bMaxY - minY) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const cx = minX + (i + 0.5) * cell;
          const cy = minY + (j + 0.5) * cell;
          if (G.pointInPolygon({ x: cx, y: cy }, poly)) solidSlots.push(j * cols + i);
        }
      }
    }
    const entry = {
      solids,
      length: segments.length,
      cell,
      radius,
      cols,
      rows,
      minX,
      minY,
      perSegment,
      solidSlots: Int32Array.from(solidSlots),
      wallIndex: indexSegments(segments, cell, radius, cols, rows, minX, minY),
    };
    effectCache.set(segments, entry);
    return entry;
  }

  function createGrid({ bounds, cell, segments, radius, solids = [] }) {
    const cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
    const rows = Math.ceil((bounds.maxY - bounds.minY) / cell);
    // Open or shut as of this build. A door toggle rebuilds the grid, so this snapshot matches the grid it belongs to.
    const shut = Uint8Array.from(segments, (s) => (s.open ? 0 : 1));
    const grid = {
      cell,
      minX: bounds.minX,
      minY: bounds.minY,
      cols,
      rows,
      blocked: new Uint8Array(cols * rows),
      edgeBlocked: new Uint8Array(cols * rows * 8), // per cell and direction, indexed like DIRS
      radius,
      segments, // lineClear reads these through wallIndex, and shut says which are walls
      shut,
    };
    const n = cols * rows;
    const effects = wallEffects(segments, solids, cell, radius, cols, rows, grid.minX, grid.minY);
    grid.wallIndex = effects.wallIndex;
    for (let s = 0; s < segments.length; s++) {
      if (segments[s].open) continue;
      for (const slot of effects.perSegment[s]) {
        if (slot < n) grid.blocked[slot] = 1;
        else grid.edgeBlocked[slot - n] = 1;
      }
    }
    for (const slot of effects.solidSlots) grid.blocked[slot] = 1;
    grid.region = labelRegions(grid);
    return grid;
  }

  function isBlocked(grid, p) {
    const idx = indexOf(grid, p);
    return idx < 0 || grid.blocked[idx] === 1;
  }

  // Closest free cell centre, searched in growing square rings around p.
  function nearestWalkable(grid, p, maxRadius = 10) {
    const ci = Math.floor((p.x - grid.minX) / grid.cell);
    const cj = Math.floor((p.y - grid.minY) / grid.cell);
    const maxK = Math.ceil(maxRadius / grid.cell);
    let best = null;
    let bestD = Infinity;
    for (let k = 0; k <= maxK; k++) {
      for (let j = cj - k; j <= cj + k; j++) {
        for (let i = ci - k; i <= ci + k; i++) {
          if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== k) continue;
          if (i < 0 || j < 0 || i >= grid.cols || j >= grid.rows) continue;
          const idx = j * grid.cols + i;
          if (grid.blocked[idx]) continue;
          const c = centerOf(grid, idx);
          const d = Math.hypot(c.x - p.x, c.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
      }
      // Every cell in ring k+1 or further is at least k cells away.
      if (best && bestD <= k * grid.cell) break;
    }
    return best;
  }

  // Gives every free cell a region id, so reachability is a lookup instead of a search. Steps match findPath.
  function labelRegions(grid) {
    const { cols, rows, blocked, edgeBlocked } = grid;
    const region = new Int32Array(cols * rows).fill(-1);
    const queue = new Int32Array(cols * rows);
    let id = 0;
    for (let s = 0; s < region.length; s++) {
      if (blocked[s] || region[s] !== -1) continue;
      let head = 0;
      let tail = 0;
      queue[tail++] = s;
      region[s] = id;
      while (head < tail) {
        const cur = queue[head++];
        const ci = cur % cols;
        const cj = (cur - ci) / cols;
        for (let k = 0; k < DIRS.length; k++) {
          const [di, dj] = DIRS[k];
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const next = nj * cols + ni;
          if (blocked[next] || region[next] !== -1 || edgeBlocked[cur * 8 + k]) continue;
          if (di !== 0 && dj !== 0 && (blocked[cj * cols + ni] || blocked[nj * cols + ci])) continue;
          region[next] = id;
          queue[tail++] = next;
        }
      }
      id++;
    }
    return region;
  }

  // Free cells around p (its own and eight neighbours) that a straight walk from p reaches, nearest first.
  function entryCells(grid, p) {
    const { cols, rows, blocked } = grid;
    const i0 = Math.floor((p.x - grid.minX) / grid.cell);
    const j0 = Math.floor((p.y - grid.minY) / grid.cell);
    const out = [];
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      for (let i = i0 - 1; i <= i0 + 1; i++) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) continue;
        const idx = j * cols + i;
        if (blocked[idx]) continue;
        // A diagonal entry needs both orthogonal cells free, as a diagonal step does.
        if (i !== i0 && j !== j0 && (blocked[j0 * cols + i] || blocked[j * cols + i0])) continue;
        const c = centerOf(grid, idx);
        if (lineClear(grid, p, c)) out.push({ idx, d: Math.hypot(c.x - p.x, c.y - p.y) });
      }
    }
    return out.sort((a, b) => a.d - b.d);
  }

  // Region the walk from p can reach, or -1 when no entry cell exists. A reachable goal is always routed.
  function regionAt(grid, p) {
    const own = indexOf(grid, p);
    if (own < 0) return -1;
    if (!grid.blocked[own] && lineClear(grid, p, centerOf(grid, own))) return grid.region[own];
    const entry = entryCells(grid, p)[0];
    return entry ? grid.region[entry.idx] : -1;
  }

  class MinHeap {
    constructor() {
      this.keys = [];
      this.vals = [];
    }

    get size() {
      return this.keys.length;
    }

    push(key, val) {
      const ks = this.keys;
      const vs = this.vals;
      ks.push(key);
      vs.push(val);
      let i = ks.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (ks[parent] <= ks[i]) break;
        [ks[parent], ks[i]] = [ks[i], ks[parent]];
        [vs[parent], vs[i]] = [vs[i], vs[parent]];
        i = parent;
      }
    }

    pop() {
      const ks = this.keys;
      const vs = this.vals;
      const top = vs[0];
      const lastKey = ks.pop();
      const lastVal = vs.pop();
      if (ks.length > 0) {
        ks[0] = lastKey;
        vs[0] = lastVal;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1;
          const r = l + 1;
          let m = i;
          if (l < ks.length && ks[l] < ks[m]) m = l;
          if (r < ks.length && ks[r] < ks[m]) m = r;
          if (m === i) break;
          [ks[m], ks[i]] = [ks[i], ks[m]];
          [vs[m], vs[i]] = [vs[i], vs[m]];
          i = m;
        }
      }
      return top;
    }
  }

  // Keeps only the cells where the direction of travel changes. Straight runs stay on the same line.
  function reduce(grid, seq) {
    const out = [];
    const dirOf = (a, b) => {
      const ax = a % grid.cols;
      const bx = b % grid.cols;
      const ay = Math.floor(a / grid.cols);
      const by = Math.floor(b / grid.cols);
      return Math.sign(bx - ax) + ',' + Math.sign(by - ay);
    };
    for (let i = 1; i < seq.length; i++) {
      const keep = i === seq.length - 1 || dirOf(seq[i - 1], seq[i]) !== dirOf(seq[i], seq[i + 1]);
      if (keep) out.push(centerOf(grid, seq[i]));
    }
    return out;
  }

  // A* over 8 neighbours from the entry cells of `from`. Edges use createGrid's clearance; diagonals cut no corners.
  // Returns waypoints ending at the goal, [] if already there, or null.
  function findPath(grid, from, to) {
    const start = indexOf(grid, from);
    const goal = indexOf(grid, to);
    if (start < 0 || goal < 0 || grid.blocked[goal]) return null;
    if (start === goal) return [];
    const { cols, rows, blocked, edgeBlocked } = grid;
    const n = cols * rows;
    const cost = new Float64Array(n).fill(Infinity);
    const came = new Int32Array(n).fill(-1);
    const closed = new Uint8Array(n);
    const open = new MinHeap();
    const goalI = goal % cols;
    const goalJ = Math.floor(goal / cols);
    const h = (idx) => {
      const dx = Math.abs((idx % cols) - goalI);
      const dy = Math.abs(Math.floor(idx / cols) - goalJ);
      return Math.max(dx, dy) + (SQRT2 - 1) * Math.min(dx, dy);
    };
    // Entry cells start at their distance from `from`, in cell units, and have no predecessor.
    for (const e of entryCells(grid, from)) {
      cost[e.idx] = e.d / grid.cell;
      open.push(cost[e.idx] + h(e.idx), e.idx);
    }
    while (open.size > 0) {
      const cur = open.pop();
      if (closed[cur]) continue;
      if (cur === goal) break;
      closed[cur] = 1;
      const ci = cur % cols;
      const cj = (cur - ci) / cols;
      for (let k = 0; k < DIRS.length; k++) {
        const [di, dj] = DIRS[k];
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const next = nj * cols + ni;
        if (blocked[next] || closed[next] || edgeBlocked[cur * 8 + k]) continue;
        const diagonal = di !== 0 && dj !== 0;
        if (diagonal && (blocked[cj * cols + ni] || blocked[nj * cols + ci])) continue;
        const g = cost[cur] + (diagonal ? SQRT2 : 1);
        if (g < cost[next]) {
          cost[next] = g;
          came[next] = cur;
          open.push(g + h(next), next);
        }
      }
    }
    if (cost[goal] === Infinity) return null;
    const seq = [];
    for (let c = goal; c !== -1; c = came[c]) seq.push(c);
    seq.reverse();
    const out = seq.length > 1 ? reduce(grid, seq) : [centerOf(grid, goal)];
    // The first leg runs from `from`, not from a cell centre. If it clips a wall, go through the entry cell first.
    if (!lineClear(grid, from, out[0])) out.unshift(centerOf(grid, seq[0]));
    return out;
  }

  // Where a walk along path ends, and the unit direction of its last stretch, from the corner before the goal or
  // from `from` when only the goal is left. Null when there is no stretch to point along.
  function pathEnd(path, from) {
    if (!path || !path.length) return null;
    const end = path[path.length - 1];
    const before = path.length > 1 ? path[path.length - 2] : from;
    const len = Math.hypot(end.x - before.x, end.y - before.y);
    if (len < 1e-6) return null;
    return { x: end.x, y: end.y, dx: (end.x - before.x) / len, dy: (end.y - before.y) / len };
  }

  return { createGrid, findPath, nearestWalkable, isBlocked, regionAt, pathEnd };
});
