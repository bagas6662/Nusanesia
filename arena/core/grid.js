(function (root, factory) {
  const geom = typeof module === 'object' && module.exports ? require('./geom.js') : root.ArenaGeom;
  const api = factory(geom);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaGrid = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  const SQRT2 = Math.SQRT2;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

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

  // A cell is blocked when its centre is within radius of a closed segment, or inside a solid polygon
  // (furniture and containers are solid all the way through, not only at their edges).
  function createGrid({ bounds, cell, segments, radius, solids = [] }) {
    const cols = Math.ceil((bounds.maxX - bounds.minX) / cell);
    const rows = Math.ceil((bounds.maxY - bounds.minY) / cell);
    const grid = { cell, minX: bounds.minX, minY: bounds.minY, cols, rows, blocked: new Uint8Array(cols * rows) };
    const pad = radius + cell;
    for (const s of segments) {
      if (s.open) continue;
      const i0 = Math.max(0, Math.floor((Math.min(s.a.x, s.b.x) - pad - grid.minX) / cell));
      const i1 = Math.min(cols - 1, Math.floor((Math.max(s.a.x, s.b.x) + pad - grid.minX) / cell));
      const j0 = Math.max(0, Math.floor((Math.min(s.a.y, s.b.y) - pad - grid.minY) / cell));
      const j1 = Math.min(rows - 1, Math.floor((Math.max(s.a.y, s.b.y) + pad - grid.minY) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * cols + i;
          if (G.distToSegment(centerOf(grid, idx), s.a, s.b) < radius) grid.blocked[idx] = 1;
        }
      }
    }
    for (const poly of solids) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of poly) {
        minX = Math.min(minX, p.x);
        maxX = Math.max(maxX, p.x);
        minY = Math.min(minY, p.y);
        maxY = Math.max(maxY, p.y);
      }
      const i0 = Math.max(0, Math.floor((minX - grid.minX) / cell));
      const i1 = Math.min(cols - 1, Math.floor((maxX - grid.minX) / cell));
      const j0 = Math.max(0, Math.floor((minY - grid.minY) / cell));
      const j1 = Math.min(rows - 1, Math.floor((maxY - grid.minY) / cell));
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * cols + i;
          if (G.pointInPolygon(centerOf(grid, idx), poly)) grid.blocked[idx] = 1;
        }
      }
    }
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
    const { cols, rows, blocked } = grid;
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
        for (const [di, dj] of DIRS) {
          const ni = ci + di;
          const nj = cj + dj;
          if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
          const next = nj * cols + ni;
          if (blocked[next] || region[next] !== -1) continue;
          if (di !== 0 && dj !== 0 && (blocked[cj * cols + ni] || blocked[nj * cols + ci])) continue;
          region[next] = id;
          queue[tail++] = next;
        }
      }
      id++;
    }
    return region;
  }

  // Region of the free cell nearest p, or -1 when none lies within maxRadius.
  function regionAt(grid, p, maxRadius = 10) {
    const c = nearestWalkable(grid, p, maxRadius);
    return c ? grid.region[indexOf(grid, c)] : -1;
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

  // A* over 8 neighbours. Diagonals need both orthogonal cells free, so no corners are cut.
  // Returns waypoints without the start cell and ending at the goal, [] when already there, or null.
  function findPath(grid, from, to) {
    const start = indexOf(grid, from);
    const goal = indexOf(grid, to);
    if (start < 0 || goal < 0 || grid.blocked[goal]) return null;
    if (start === goal) return [];
    const { cols, rows, blocked } = grid;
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
    cost[start] = 0;
    open.push(h(start), start);
    while (open.size > 0) {
      const cur = open.pop();
      if (closed[cur]) continue;
      if (cur === goal) break;
      closed[cur] = 1;
      const ci = cur % cols;
      const cj = (cur - ci) / cols;
      for (const [di, dj] of DIRS) {
        const ni = ci + di;
        const nj = cj + dj;
        if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue;
        const next = nj * cols + ni;
        if (blocked[next] || closed[next]) continue;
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
    if (came[goal] === -1) return null;
    const seq = [];
    for (let c = goal; c !== -1; c = came[c]) seq.push(c);
    seq.reverse();
    return reduce(grid, seq);
  }

  return { createGrid, findPath, nearestWalkable, isBlocked, regionAt };
});
