(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaRender = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const WALL_H = 2.6;
  const WALL_T = 0.2;
  const DOOR_H = 2.2;
  const ROOF_Y = WALL_H + 0.05;
  const EYE = 0.85;
  const BASE_HALF = 40; // half the visible height, in world units, at zoom 1
  const ROAD_WIDTH = 3;
  const BG_ROAD_WIDTH = 3.5;
  const COLORS = {
    ground: 0x3a4437,
    road: 0x55524d,
    roadBack: 0x47443f,
    wall: 0xc9bca4,
    window: 0x7f9ca5,
    door: 0x6b4a32,
    roof: 0x5a3b33,
    container: 0x8a6b3e,
    player: 0xe9e2cf,
    infected: 0x7d8f63,
    dayBg: 0x1b2326,
    nightBg: 0x0f1619,
    rainBg: 0x20292c,
  };

  // Flat-shaded triangle buckets, one per material colour.
  function bucket() {
    return { p: [], n: [] };
  }

  function addTri(bk, a, b, c, inside) {
    const ux = b[0] - a[0];
    const uy = b[1] - a[1];
    const uz = b[2] - a[2];
    const vx = c[0] - a[0];
    const vy = c[1] - a[1];
    const vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    // Point the normal away from a point known to be inside the shape.
    const mx = (a[0] + b[0] + c[0]) / 3 - inside[0];
    const my = (a[1] + b[1] + c[1]) / 3 - inside[1];
    const mz = (a[2] + b[2] + c[2]) / 3 - inside[2];
    if (nx * mx + ny * my + nz * mz < 0) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    bk.p.push(...a, ...b, ...c);
    bk.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
  }

  function addQuad(bk, a, b, c, d, inside) {
    addTri(bk, a, b, c, inside);
    addTri(bk, a, c, d, inside);
  }

  // Box along the segment p0-p1 (x and y of the game become x and z here).
  function addBox(bk, p0, p1, y0, y1, thick) {
    const dx = p1.x - p0.x;
    const dz = p1.y - p0.y;
    const len = Math.hypot(dx, dz);
    if (len < 1e-6) return;
    const ux = dx / len;
    const uz = dz / len;
    const hx = (-uz * thick) / 2;
    const hz = (ux * thick) / 2;
    const cx = (p0.x + p1.x) / 2;
    const cz = (p0.y + p1.y) / 2;
    const cy = (y0 + y1) / 2;
    const inside = [cx, cy, cz];
    const b0 = [p0.x + hx, y0, p0.y + hz];
    const b1 = [p1.x + hx, y0, p1.y + hz];
    const b2 = [p1.x - hx, y0, p1.y - hz];
    const b3 = [p0.x - hx, y0, p0.y - hz];
    const t0 = [b0[0], y1, b0[2]];
    const t1 = [b1[0], y1, b1[2]];
    const t2 = [b2[0], y1, b2[2]];
    const t3 = [b3[0], y1, b3[2]];
    addQuad(bk, t0, t1, t2, t3, inside);
    addQuad(bk, b0, b3, b2, b1, inside);
    addQuad(bk, b0, b1, t1, t0, inside);
    addQuad(bk, b1, b2, t2, t1, inside);
    addQuad(bk, b2, b3, t3, t2, inside);
    addQuad(bk, b3, b0, t0, t3, inside);
  }

  function createRenderer(canvas, world, layout) {
    const T = root.THREE;
    const renderer = new T.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(1);
    canvas.style.imageRendering = 'pixelated';

    const scene = new T.Scene();
    scene.background = new T.Color(COLORS.dayBg);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const raycaster = new T.Raycaster();
    const ambient = new T.AmbientLight(0xffffff, 0.85);
    const sun = new T.DirectionalLight(0xfff1d6, 0.6);
    sun.position.set(-30, 60, 20);
    scene.add(ambient, sun);

    let zoom = 1;
    let size = { w: 1, h: 1 };
    let mood = null;

    function updateFrustum() {
      const half = BASE_HALF / zoom;
      const aspect = size.w / size.h;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.updateProjectionMatrix();
    }

    function resize() {
      size = {
        w: Math.max(1, Math.round(canvas.clientWidth / 3)),
        h: Math.max(1, Math.round(canvas.clientHeight / 3)),
      };
      renderer.setSize(size.w, size.h, false);
      updateFrustum();
    }

    // Static geometry, built once.
    const buckets = {};
    const bk = (key) => {
      if (!buckets[key]) buckets[key] = bucket();
      return buckets[key];
    };
    const b = world.bounds;
    const groundCenter = [(b.minX + b.maxX) / 2, -0.02, (b.minY + b.maxY) / 2];
    const gcorners = [
      [b.minX, 0, b.minY],
      [b.maxX, 0, b.minY],
      [b.maxX, 0, b.maxY],
      [b.minX, 0, b.maxY],
    ];
    addQuad(bk('ground'), gcorners[0], gcorners[1], gcorners[2], gcorners[3], [groundCenter[0], -1, groundCenter[2]]);

    function paintRoad(road, width, key) {
      const pts = road.pts;
      for (let i = 1; i < pts.length; i++) {
        const p0 = pts[i - 1];
        const p1 = pts[i];
        const dx = p1.x - p0.x;
        const dz = p1.y - p0.y;
        const len = Math.hypot(dx, dz);
        if (len < 1e-6) continue;
        const nx = (-dz / len) * (width / 2);
        const nz = (dx / len) * (width / 2);
        const inside = [(p0.x + p1.x) / 2, -1, (p0.y + p1.y) / 2];
        addQuad(
          bk(key),
          [p0.x + nx, 0.02, p0.y + nz],
          [p1.x + nx, 0.02, p1.y + nz],
          [p1.x - nx, 0.02, p1.y - nz],
          [p0.x - nx, 0.02, p0.y - nz],
          inside,
        );
      }
    }
    for (const road of (layout && layout.background) || []) paintRoad(road, BG_ROAD_WIDTH, 'roadBack');
    for (const road of (layout && layout.roads) || []) paintRoad(road, ROAD_WIDTH, 'road');

    for (const s of world.segments) {
      if (s.kind === 'door') continue;
      if (s.kind === 'window') addBox(bk('window'), s.a, s.b, 0, WALL_H, WALL_T);
      else addBox(bk('wall'), s.a, s.b, 0, WALL_H, WALL_T);
    }
    const roofMeshes = new Map();
    const doorMeshes = new Map();
    for (const h of world.houses) {
      for (const c of h.containers) {
        const x = c.pos.x;
        const y = c.pos.y;
        addBox(bk('container'), { x: x - 0.3, y }, { x: x + 0.3, y }, 0, 0.8, 0.5);
      }
    }

    function material(color) {
      return new T.MeshLambertMaterial({ color, side: T.DoubleSide });
    }
    function geometryOf(group) {
      const g = new T.BufferGeometry();
      g.setAttribute ? g.setAttribute('position', new T.BufferAttribute(new Float32Array(group.p), 3)) : g.addAttribute('position', new T.BufferAttribute(new Float32Array(group.p), 3));
      g.setAttribute ? g.setAttribute('normal', new T.BufferAttribute(new Float32Array(group.n), 3)) : g.addAttribute('normal', new T.BufferAttribute(new Float32Array(group.n), 3));
      return g;
    }
    for (const [key, group] of Object.entries(buckets)) {
      const color = COLORS[key];
      scene.add(new T.Mesh(geometryOf(group), material(color)));
    }

    // Walls and windows are merged above. Doors are separate so they can open and close.
    for (const s of world.segments) {
      if (s.kind !== 'door') continue;
      const group = bucket();
      addBox(group, s.a, s.b, 0, DOOR_H, 0.12);
      const mesh = new T.Mesh(geometryOf(group), material(COLORS.door));
      doorMeshes.set(s.doorId, mesh);
      scene.add(mesh);
    }

    // One flat roof per house, hidden while the player is inside it.
    for (const h of world.houses) {
      const group = bucket();
      const corners = [];
      for (const r of h.rooms) corners.push(...r.poly);
      const hull = convexHull(corners);
      if (hull.length >= 3) {
        const c = hull.reduce((acc, p) => ({ x: acc.x + p.x / hull.length, y: acc.y + p.y / hull.length }), { x: 0, y: 0 });
        for (let i = 1; i < hull.length - 1; i++) {
          addTri(
            group,
            [hull[0].x, ROOF_Y, hull[0].y],
            [hull[i].x, ROOF_Y, hull[i].y],
            [hull[i + 1].x, ROOF_Y, hull[i + 1].y],
            [c.x, ROOF_Y - 1, c.y],
          );
        }
        const roof = new T.Mesh(geometryOf(group), material(COLORS.roof));
        roofMeshes.set(h.lotId, roof);
        scene.add(roof);
      }
    }

    const player = new T.Mesh(new T.BoxGeometry(0.45, 1.7, 0.45), material(COLORS.player));
    scene.add(player);
    const infectedMeshes = new Map();
    const makeInfected = () => new T.Mesh(new T.BoxGeometry(0.5, 1.6, 0.5), material(COLORS.infected));

    function applyMood(night, rain) {
      mood = { night, rain };
      ambient.intensity = night ? 0.45 : 0.85;
      sun.intensity = night ? 0.15 : 0.6;
      const bg = night ? COLORS.nightBg : rain ? COLORS.rainBg : COLORS.dayBg;
      scene.background.set(bg);
    }
    applyMood(false, false);

    function frame(view) {
      const p = view.player;
      player.position.set(p.x, EYE, p.y);
      player.rotation.y = -p.facing + Math.PI / 2;
      const alive = new Set();
      for (const z of view.infected || []) {
        let m = infectedMeshes.get(z.id);
        if (!m) {
          m = makeInfected();
          infectedMeshes.set(z.id, m);
          scene.add(m);
        }
        m.visible = true;
        m.position.set(z.x, EYE, z.y);
        alive.add(z.id);
      }
      for (const [id, m] of infectedMeshes) if (!alive.has(id)) m.visible = false;
      for (const [lotId, roof] of roofMeshes) roof.visible = view.insideLotId !== lotId;
      const open = view.openDoorIds || new Set();
      for (const [id, m] of doorMeshes) m.visible = !open.has(id);
      const night = Boolean(view.night);
      const rain = Boolean(view.rain);
      if (!mood || mood.night !== night || mood.rain !== rain) applyMood(night, rain);
      camera.position.set(p.x + 60, 60, p.y + 60);
      camera.lookAt(p.x, 0, p.y);
      renderer.render(scene, camera);
    }

    function setZoom(z) {
      zoom = Math.max(0.5, Math.min(3, z));
      updateFrustum();
    }

    // Tap-to-walk needs the ground point under a screen position.
    function screenToWorld(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const ndc = new T.Vector2(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const target = new T.Vector3();
      const hit = raycaster.ray.intersectPlane(ground, target);
      return hit ? { x: hit.x, y: hit.z } : null;
    }

    function dispose() {
      renderer.dispose();
    }

    resize();
    return { frame, setZoom, resize, screenToWorld, dispose };
  }

  // Andrew's monotone chain. Used for the roof outline of each house.
  function convexHull(points) {
    const pts = points
      .map((p) => ({ x: p.x, y: p.y }))
      .sort((a, b) => a.x - b.x || a.y - b.y);
    if (pts.length < 3) return pts;
    const cross = (o, a, c) => (a.x - o.x) * (c.y - o.y) - (a.y - o.y) * (c.x - o.x);
    const lower = [];
    for (const p of pts) {
      while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
      lower.push(p);
    }
    const upper = [];
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
      upper.push(p);
    }
    upper.pop();
    lower.pop();
    return lower.concat(upper);
  }

  return { createRenderer, convexHull };
});
