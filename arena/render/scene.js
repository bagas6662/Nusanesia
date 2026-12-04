(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaRender = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  const WALL_H = 2.6;
  const WALL_T = 0.2;
  const DOOR_H = 2.2;
  const SILL_H = 0.9; // the glass starts here
  const LINTEL_H = 2.1; // and stops here
  const ROOF_Y = WALL_H + 0.05;
  const FLAT_ROOF_Y = 2.5; // porch roofs sit lower than the house roofs
  const RIDGE_PITCH = 0.6; // ridge height above the eaves, as a share of half the house width
  const BASE_HALF = 16; // half the visible height at zoom 1, in metres
  const ROAD_WIDTH = 3;
  const BG_ROAD_WIDTH = 3.5;
  const GROUND_PAD = 400; // the grass runs this far past the district bounds
  const SHADOW_HALF = 60; // the shadow camera covers this many metres around its centre
  const SHADOW_RECENTRE = 20; // the shadow centre follows the player this far, then the shadows are redrawn
  const VIEW_RADIUS = 48; // houses farther than this are not drawn
  const DOOR_SWING = Math.PI / 2;
  const DOOR_SPEED = 12; // how fast a door swings, per second (exponential)
  const FOLLOW_PLAYER = 16; // how fast the drawn player catches up with the simulated one
  const FOLLOW_INFECTED = 14;
  const CAMERA_OFFSET = 60; // the camera sits this far along each horizontal axis from its target
  const RAIN_DROPS = 900;
  const RAIN_BOX = 40; // rain falls inside this many metres around the player
  const RAIN_TOP = 14;
  const SHAKE_TIME = 0.3;
  const SHAKE_AMOUNT = 0.35;
  const ACTOR_SCALE = 1.2; // figures are a little larger than life, so they read at this zoom
  const ZERO = [0, 0, 0];

  // Metres one texture tile covers, per surface. prop uses vertex colours, so its size does not matter.
  const TILE = {
    ground: { u: 3, v: 3 },
    road: { u: 4, v: 4 },
    roadBack: { u: 4, v: 4 },
    wall: { u: 2.6, v: 2.6 },
    glass: { u: 1, v: 1.2 },
    door: { u: 1, v: 2.2 },
    roof: { u: 4.5, v: 4.5 },
    roofGrey: { u: 4.5, v: 4.5 },
    roofBrown: { u: 4.5, v: 4.5 },
    container: { u: 0.6, v: 0.8 },
    lantai: { u: 2, v: 2 },
    ubin: { u: 1.5, v: 1.5 },
    prop: { u: 1, v: 1 },
  };
  const TEXTURE = {
    ground: 'rumput',
    road: 'aspal',
    roadBack: 'aspal',
    wall: 'dinding',
    glass: 'jendela',
    door: 'pintu',
    roof: 'genting',
    roofGrey: 'genting',
    roofBrown: 'genting',
    container: 'peti',
    lantai: 'lantai',
    ubin: 'ubin',
  };
  // Multiplies the texture colour. Background roads are darker than the streets in the arena.
  const TINT = { roadBack: 0x9d9892, roofGrey: 0xa9b2b3, roofBrown: 0xd2b59a };
  const ROOF_VARIANTS = ['roof', 'roofGrey', 'roofBrown'];
  const MOOD = {
    day: { bg: 0x9fb4ae, hemi: 0.85, sun: 1.15 },
    rain: { bg: 0x7d8d8f, hemi: 0.85, sun: 0.85 },
    night: { bg: 0x1c2430, hemi: 0.5, sun: 0.25 },
  };
  const SUN_COLOR = 0xffe2b8;
  const NIGHT_WINDOW = 0xffb35c;
  // Sky light is cool and bounces up from warm earth, so shadows take on colour instead of going grey.
  const SKY_COLOR = 0xcfd8ff;
  const EARTH_COLOR = 0x6e5a40;

  // Triangles grouped by surface. One surface uses one texture, so each group becomes one mesh.
  // A group with rgb set stores a colour per vertex instead, for furniture.
  function bucket(key) {
    return { p: [], n: [], uv: [], col: [], tile: TILE[key], rgb: null };
  }

  function addTri(bk, a, b, c, inside, org) {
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
    // Vertex order decides which side the GPU treats as the front. Reverse it when the normal was
    // flipped, so the lit side and the normal agree.
    const flip = nx * mx + ny * my + nz * mz < 0;
    if (flip) {
      nx = -nx;
      ny = -ny;
      nz = -nz;
    }
    const [v1, v2] = flip ? [c, b] : [b, c];
    bk.p.push(...a, ...v1, ...v2);
    bk.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    for (const q of [a, v1, v2]) {
      const uv = root.ArenaUv.faceUv([nx, ny, nz], [q[0] - org[0], q[1] - org[1], q[2] - org[2]], bk.tile);
      bk.uv.push(uv[0], uv[1]);
      if (bk.rgb) bk.col.push(bk.rgb[0], bk.rgb[1], bk.rgb[2]);
    }
  }

  function addQuad(bk, a, b, c, d, inside, org = ZERO) {
    addTri(bk, a, b, c, inside, org);
    addTri(bk, a, c, d, inside, org);
  }

  // Box along the segment p0-p1 (x and y of the game become x and z here). A local box starts its
  // texture at its own corner (windows, doors, crates). Otherwise the texture comes from the world
  // origin, so neighbouring walls and roofs line up.
  function addBox(bk, p0, p1, y0, y1, thick, local = false) {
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
    const org = local ? [p0.x, y0, p0.y] : ZERO;
    const b0 = [p0.x + hx, y0, p0.y + hz];
    const b1 = [p1.x + hx, y0, p1.y + hz];
    const b2 = [p1.x - hx, y0, p1.y - hz];
    const b3 = [p0.x - hx, y0, p0.y - hz];
    const t0 = [b0[0], y1, b0[2]];
    const t1 = [b1[0], y1, b1[2]];
    const t2 = [b2[0], y1, b2[2]];
    const t3 = [b3[0], y1, b3[2]];
    addQuad(bk, t0, t1, t2, t3, inside, org);
    addQuad(bk, b0, b3, b2, b1, inside, org);
    addQuad(bk, b0, b1, t1, t0, inside, org);
    addQuad(bk, b1, b2, t2, t1, inside, org);
    addQuad(bk, b2, b3, t3, t2, inside, org);
    addQuad(bk, b3, b0, t0, t3, inside, org);
  }

  // Roof geometry for one house. A rectangle gets two slopes and a gable at each end. Any other
  // shape gets a flat roof. Returns null when there is nothing to cover.
  function roofOf(hull, kind) {
    const group = bucket('roof');
    if (hull.length !== 4) return null;
    const c = hull.reduce((acc, p) => ({ x: acc.x + p.x / 4, y: acc.y + p.y / 4 }), { x: 0, y: 0 });
    const at = (p, y) => [p.x, y, p.y];
    if (kind === 'flat') {
      // A porch roof: one flat plane, seen from above.
      const inside = [c.x, FLAT_ROOF_Y - 1, c.y];
      addQuad(group, at(hull[0], FLAT_ROOF_Y), at(hull[1], FLAT_ROOF_Y), at(hull[2], FLAT_ROOF_Y), at(hull[3], FLAT_ROOF_Y), inside);
      return group;
    }
    const inside = [c.x, ROOF_Y - 0.5, c.y];
    let [p0, p1, p2, p3] = hull;
    // Make p0-p1 the long side, so the ridge runs along it.
    if (Math.hypot(p1.x - p0.x, p1.y - p0.y) < Math.hypot(p2.x - p1.x, p2.y - p1.y)) {
      [p0, p1, p2, p3] = [p1, p2, p3, p0];
    }
    const rise = (Math.hypot(p2.x - p1.x, p2.y - p1.y) / 2) * RIDGE_PITCH;
    const r1 = [(p1.x + p2.x) / 2, ROOF_Y + rise, (p1.y + p2.y) / 2];
    const r2 = [(p3.x + p0.x) / 2, ROOF_Y + rise, (p3.y + p0.y) / 2];
    const e0 = at(p0, ROOF_Y);
    const e1 = at(p1, ROOF_Y);
    const e2 = at(p2, ROOF_Y);
    const e3 = at(p3, ROOF_Y);
    addQuad(group, e0, e1, r1, r2, inside);
    addQuad(group, e2, e3, r2, r1, inside);
    addTri(group, e1, e2, r1, inside, ZERO);
    addTri(group, e3, e0, r2, inside, ZERO);
    return group;
  }

  // The drawn position of a follower: it snaps when far away, and eases toward its target otherwise.
  function follow(spot, target, dt, rate) {
    if (!spot || Math.hypot(target.x - spot.x, target.y - spot.y) > 8) return { x: target.x, y: target.y };
    const k = 1 - Math.exp(-dt * rate);
    return { x: spot.x + (target.x - spot.x) * k, y: spot.y + (target.y - spot.y) * k };
  }

  function colourOf(T, hex) {
    const c = new T.Color(hex);
    return [c.r, c.g, c.b];
  }

  function createRenderer(canvas, world, layout) {
    const T = root.THREE;
    const renderer = new T.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    // The shadows of the still scene are drawn only when something in it changes (see frame).
    renderer.shadowMap.autoUpdate = false;
    // Smooth upscaling: the pixels are kept fine, and the edges are not stepped.
    canvas.style.imageRendering = 'auto';

    const scene = new T.Scene();
    scene.background = new T.Color(MOOD.day.bg);
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);
    const ground = new T.Plane(new T.Vector3(0, 1, 0), 0);
    const raycaster = new T.Raycaster();
    const hemi = new T.HemisphereLight(SKY_COLOR, EARTH_COLOR, MOOD.day.hemi);
    const sun = new T.DirectionalLight(SUN_COLOR, MOOD.day.sun);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.02;
    const shadowCam = sun.shadow.camera;
    shadowCam.left = -SHADOW_HALF;
    shadowCam.right = SHADOW_HALF;
    shadowCam.top = SHADOW_HALF;
    shadowCam.bottom = -SHADOW_HALF;
    shadowCam.near = 1;
    shadowCam.far = 220;
    shadowCam.updateProjectionMatrix();
    scene.add(hemi, sun, sun.target);

    let zoom = 1;
    let size = { w: 1, h: 1 };
    let mood = null;
    let lastTime = null;
    let visPlayer = null;
    const visInfected = new Map();
    let shake = { t: 0, amp: 0 };
    let lastHits = null;
    let shadowCentre = null;
    let shadowDirty = true;

    function updateFrustum() {
      const half = BASE_HALF / zoom;
      const aspect = size.w / size.h;
      camera.left = -half * aspect;
      camera.right = half * aspect;
      camera.top = half;
      camera.bottom = -half;
      camera.updateProjectionMatrix();
    }

    // Draw at up to 1.5 pixels per CSS pixel: fine enough for detail, and cheap enough for weak screens.
    function resize() {
      const dpr = Math.min(root.devicePixelRatio || 1, 1.5);
      size = {
        w: Math.max(1, Math.round(canvas.clientWidth * dpr)),
        h: Math.max(1, Math.round(canvas.clientHeight * dpr)),
      };
      renderer.setSize(size.w, size.h, false);
      updateFrustum();
    }

    // Textures and materials are made once per tile name, not once per mesh.
    const tiles = root.ArenaTiles.create(root.document);
    const textures = new Map();
    const materials = new Map();
    function texture(name) {
      if (!textures.has(name)) {
        const tex = tiles.texture(T, name);
        tex.magFilter = T.LinearFilter;
        tex.minFilter = T.LinearMipmapLinearFilter;
        textures.set(name, tex);
      }
      return textures.get(name);
    }
    function material(key) {
      if (!materials.has(key)) {
        materials.set(
          key,
          new T.MeshLambertMaterial({ map: texture(TEXTURE[key]), color: TINT[key] ?? 0xffffff, side: T.DoubleSide }),
        );
      }
      return materials.get(key);
    }
    const propMaterial = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
    const glassMaterial = material('glass');

    function geometryOf(group) {
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(group.p, 3));
      g.setAttribute('normal', new T.Float32BufferAttribute(group.n, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(group.uv, 2));
      if (group.col.length) g.setAttribute('color', new T.Float32BufferAttribute(group.col, 3));
      return g;
    }
    function meshOf(group, mat, castShadow) {
      const mesh = new T.Mesh(geometryOf(group), mat);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      return mesh;
    }

    // Static ground: grass well past the district, then the roads on top.
    const b = world.bounds;
    const x0 = b.minX - GROUND_PAD;
    const x1 = b.maxX + GROUND_PAD;
    const z0 = b.minY - GROUND_PAD;
    const z1 = b.maxY + GROUND_PAD;
    const streets = { ground: bucket('ground'), road: bucket('road'), roadBack: bucket('roadBack') };
    addQuad(
      streets.ground,
      [x0, 0, z0],
      [x1, 0, z0],
      [x1, 0, z1],
      [x0, 0, z1],
      [(b.minX + b.maxX) / 2, -1, (b.minY + b.maxY) / 2],
    );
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
          streets[key],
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
    for (const [key, group] of Object.entries(streets)) {
      scene.add(meshOf(group, material(key), false));
    }

    // Each house is a group: walls, glass, floors, furniture, containers, a roof and its doors. Doors
    // hinge on their own pivots so they can swing. Walls get their own material, so they can fade.
    const houseViews = [];
    const furnitureColours = new Map();
    const colourFor = (hex) => {
      if (!furnitureColours.has(hex)) furnitureColours.set(hex, colourOf(T, hex));
      return furnitureColours.get(hex);
    };
    const variantOf = (index) => ROOF_VARIANTS[index % ROOF_VARIANTS.length];

    for (const [index, h] of world.houses.entries()) {
      const group = new T.Group();
      const f = h.frame;
      const walls = bucket('wall');
      const glass = bucket('glass');
      const wood = bucket('lantai');
      const tile = bucket('ubin');
      const furniture = bucket('prop');
      const crates = bucket('container');
      for (const s of h.walls) {
        if (s.kind === 'wall') {
          addBox(walls, s.a, s.b, 0, WALL_H, WALL_T);
        } else if (s.kind === 'window') {
          addBox(walls, s.a, s.b, 0, SILL_H, WALL_T);
          addBox(glass, s.a, s.b, SILL_H, LINTEL_H, WALL_T * 0.6, true);
          addBox(walls, s.a, s.b, LINTEL_H, WALL_H, WALL_T);
        }
      }
      for (const room of h.rooms) {
        const cx = room.poly.reduce((s, p) => s + p.x, 0) / room.poly.length;
        const cy = room.poly.reduce((s, p) => s + p.y, 0) / room.poly.length;
        const floor = room.type === 'dapur' || room.type === 'toko' || room.type === 'garasi' ? tile : wood;
        const q = room.poly.map((p) => [p.x, 0.02, p.y]);
        addQuad(floor, q[0], q[1], q[2], q[3], [cx, -1, cy]);
      }
      for (const c of h.containers) {
        addBox(
          crates,
          { x: c.pos.x - f.ax * c.hu, y: c.pos.y - f.ay * c.hu },
          { x: c.pos.x + f.ax * c.hu, y: c.pos.y + f.ay * c.hu },
          0,
          0.8,
          c.hv * 2,
          true,
        );
      }
      for (const p of h.props) {
        furniture.rgb = colourFor(p.color);
        addBox(
          furniture,
          { x: p.x - p.ax * p.hu, y: p.y - p.ay * p.hu },
          { x: p.x + p.ax * p.hu, y: p.y + p.ay * p.hu },
          0,
          p.h,
          p.hv * 2,
        );
      }

      const wallMat = material('wall').clone();
      const parts = [
        meshOf(walls, wallMat, true),
        meshOf(glass, glassMaterial, false),
        meshOf(wood, material('lantai'), false),
        meshOf(tile, material('ubin'), false),
        meshOf(furniture, propMaterial, true),
        meshOf(crates, material('container'), true),
      ];
      for (const mesh of parts) if (mesh.geometry.attributes.position.count > 0) group.add(mesh);

      // Each part of the house has its own roof: a gable for the rooms, a flat plane for a porch.
      const roofs = [];
      for (const part of h.parts || []) {
        const geom = roofOf(part.poly, part.roof);
        if (!geom) continue;
        const mesh = meshOf(geom, material(variantOf(index)), true);
        group.add(mesh);
        roofs.push(mesh);
      }

      const doors = [];
      for (const door of h.doors) {
        const dx = door.b.x - door.a.x;
        const dy = door.b.y - door.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const pivot = new T.Group();
        pivot.position.set(door.a.x, 0, door.a.y);
        const leaf = bucket('door');
        addBox(leaf, { x: 0, y: 0 }, { x: dx, y: dy }, 0, DOOR_H, 0.12, true);
        pivot.add(meshOf(leaf, material('door'), true));
        group.add(pivot);
        // The door swings into the room it belongs to, not through a wall.
        const room = h.rooms.find((r) => r.id === door.rooms.find((x) => x !== 'outside'));
        const rc = room ? room.poly.reduce((s, p) => ({ x: s.x + p.x / 4, y: s.y + p.y / 4 }), { x: 0, y: 0 }) : null;
        const mid = { x: (door.a.x + door.b.x) / 2, y: (door.a.y + door.b.y) / 2 };
        const n2 = { x: -dy / len, y: dx / len };
        const inward = rc ? n2.x * (rc.x - mid.x) + n2.y * (rc.y - mid.y) > 0 : true;
        doors.push({ id: door.id, pivot, sign: inward ? -1 : 1, angle: 0 });
      }
      scene.add(group);
      houseViews.push({
        lotId: h.lotId,
        centre: { x: f.cx, y: f.cy },
        group,
        wallMat,
        roofs,
        doors,
        inside: false,
      });
    }

    // Rain: thin streaks that fall around the player. Only drawn while it rains.
    const rainPositions = new Float32Array(RAIN_DROPS * 6);
    const rainDrop = new Float32Array(RAIN_DROPS * 3);
    for (let i = 0; i < RAIN_DROPS; i++) {
      rainDrop[i * 3] = (Math.random() * 2 - 1) * RAIN_BOX;
      rainDrop[i * 3 + 1] = Math.random() * RAIN_TOP;
      rainDrop[i * 3 + 2] = (Math.random() * 2 - 1) * RAIN_BOX;
    }
    const rainGeometry = new T.BufferGeometry();
    rainGeometry.setAttribute('position', new T.BufferAttribute(rainPositions, 3));
    const rain = new T.LineSegments(
      rainGeometry,
      new T.LineBasicMaterial({ color: 0xdfe9ee, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    rain.frustumCulled = false;
    rain.visible = false;
    scene.add(rain);

    // Figures are animated meshes. They do not cast shadows: each one gets a soft round shadow on the
    // ground under its feet, which costs almost nothing to move.
    const blobGeometry = new T.CircleGeometry(0.5, 16);
    blobGeometry.rotateX(-Math.PI / 2);
    const blobMaterial = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false });
    function figure(type, look) {
      const actor = streetActor(T, scene, type, look);
      actor.root.scale.setScalar(ACTOR_SCALE);
      actor.root.traverse((o) => {
        if (o.isMesh) o.castShadow = false;
      });
      const blob = new T.Mesh(blobGeometry, blobMaterial);
      blob.scale.setScalar(ACTOR_SCALE);
      blob.renderOrder = 1;
      scene.add(blob);
      return { actor, blob };
    }
    // The survivor is rebuilt only when its look changes, so each game start shows the look saved last.
    let playerFigure = null;
    let playerKey = '';
    function setSurvivor(look) {
      const key = JSON.stringify(look);
      if (playerFigure && key === playerKey) return;
      if (playerFigure) {
        scene.remove(playerFigure.actor.root);
        scene.remove(playerFigure.blob);
        playerFigure.actor.root.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
      }
      playerFigure = figure(0, look);
      playerKey = key;
    }
    const infectedFigures = new Map();

    function applyMood(key) {
      mood = key;
      const m = MOOD[key];
      hemi.intensity = m.hemi;
      sun.intensity = m.sun;
      scene.background.set(m.bg);
      glassMaterial.emissive.set(key === 'night' ? NIGHT_WINDOW : 0x000000);
      glassMaterial.emissiveIntensity = key === 'night' ? 0.9 : 0;
      shadowDirty = true;
    }
    applyMood('day');

    function updateHouses(view, dt, player) {
      const open = view.openDoorIds || new Set();
      for (const hv of houseViews) {
        const near = Math.hypot(hv.centre.x - player.x, hv.centre.y - player.y) < VIEW_RADIUS;
        if (hv.group.visible !== near) shadowDirty = true;
        hv.group.visible = near;
        const inside = hv.lotId === view.insideLotId;
        for (const roof of hv.roofs) roof.visible = !inside;
        if (hv.inside !== inside) {
          hv.inside = inside;
          hv.wallMat.transparent = inside;
          hv.wallMat.opacity = inside ? 0.22 : 1;
          hv.wallMat.depthWrite = !inside;
          hv.wallMat.needsUpdate = true;
        }
        for (const d of hv.doors) {
          const target = open.has(d.id) ? d.sign * DOOR_SWING : 0;
          if (Math.abs(target - d.angle) > 0.002) shadowDirty = true;
          d.angle += (target - d.angle) * (1 - Math.exp(-dt * DOOR_SPEED));
          d.pivot.rotation.y = d.angle;
        }
      }
    }

    function updateRain(dt, player) {
      rain.visible = true;
      for (let i = 0; i < RAIN_DROPS; i++) {
        const k = i * 3;
        rainDrop[k + 1] -= 16 * dt;
        rainDrop[k] += 2.5 * dt;
        if (rainDrop[k + 1] < 0) rainDrop[k + 1] += RAIN_TOP;
        if (rainDrop[k] > RAIN_BOX) rainDrop[k] -= 2 * RAIN_BOX;
        const tx = player.x + rainDrop[k];
        const ty = rainDrop[k + 1];
        const tz = player.y + rainDrop[k + 2];
        const o = i * 6;
        rainPositions[o] = tx;
        rainPositions[o + 1] = ty;
        rainPositions[o + 2] = tz;
        rainPositions[o + 3] = tx - 0.12;
        rainPositions[o + 4] = ty - 0.8;
        rainPositions[o + 5] = tz;
      }
      rainGeometry.attributes.position.needsUpdate = true;
    }

    function frame(view) {
      const now = performance.now();
      const dt = lastTime === null ? 1 / 60 : Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      const p = view.player;
      visPlayer = follow(visPlayer, p, dt, FOLLOW_PLAYER);
      animateStreetActor(
        playerFigure.actor,
        { x: visPlayer.x, y: visPlayer.y, sneaking: Boolean(p.sneaking), stun: 0, target: false, memory: 0 },
        dt * 1000,
        now,
        false,
        false,
      );
      playerFigure.blob.position.set(visPlayer.x, 0.03, visPlayer.y);

      const alive = new Set();
      for (const z of view.infected || []) {
        let figureOf = infectedFigures.get(z.id);
        if (!figureOf) {
          figureOf = figure(1 + ((Number(z.id) || 0) % 2));
          infectedFigures.set(z.id, figureOf);
        }
        figureOf.actor.root.visible = true;
        figureOf.blob.visible = true;
        const spot = follow(visInfected.get(z.id), z, dt, FOLLOW_INFECTED);
        visInfected.set(z.id, spot);
        figureOf.blob.position.set(spot.x, 0.03, spot.y);
        const hunting = z.state === 'chase';
        animateStreetActor(
          figureOf.actor,
          { x: spot.x, y: spot.y, sneaking: false, stun: z.stun || 0, target: hunting, memory: hunting ? 1 : 0 },
          dt * 1000,
          now,
          false,
          false,
        );
        alive.add(z.id);
      }
      for (const [id, figureOf] of infectedFigures) {
        if (alive.has(id)) continue;
        figureOf.actor.root.visible = false;
        figureOf.blob.visible = false;
      }
      for (const id of [...visInfected.keys()]) if (!alive.has(id)) visInfected.delete(id);

      // A hit shakes the camera for a moment.
      if (view.hits !== undefined && view.hits !== lastHits) {
        if (lastHits !== null) shake = { t: SHAKE_TIME, amp: SHAKE_AMOUNT };
        lastHits = view.hits;
      }
      let ox = 0;
      let oy = 0;
      if (shake.t > 0) {
        shake.t = Math.max(0, shake.t - dt);
        const k = (shake.t / SHAKE_TIME) * shake.amp;
        ox = (Math.random() * 2 - 1) * k;
        oy = (Math.random() * 2 - 1) * k;
      }

      updateHouses(view, dt, visPlayer);
      const key = view.night ? 'night' : view.rain ? 'rain' : 'day';
      if (mood !== key) applyMood(key);
      if (view.rain) updateRain(dt, visPlayer);
      else rain.visible = false;

      // The sun's shadow camera stays over the player, and the shadows are redrawn only when it moves on
      // or when something in the scene changes.
      if (!shadowCentre || Math.hypot(visPlayer.x - shadowCentre.x, visPlayer.y - shadowCentre.y) > SHADOW_RECENTRE) {
        shadowCentre = { x: visPlayer.x, y: visPlayer.y };
        sun.position.set(shadowCentre.x - 30, 60, shadowCentre.y + 20);
        sun.target.position.set(shadowCentre.x, 0, shadowCentre.y);
        shadowDirty = true;
      }
      renderer.shadowMap.needsUpdate = shadowDirty;
      shadowDirty = false;

      camera.position.set(visPlayer.x + CAMERA_OFFSET + ox, 60, visPlayer.y + CAMERA_OFFSET + oy);
      camera.lookAt(visPlayer.x + ox, 0, visPlayer.y + oy);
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
    return { frame, setZoom, resize, screenToWorld, dispose, scene, setSurvivor };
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
