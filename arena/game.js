// The arena game. Loaded by app.js after the modules it uses. Exposes one global, gameWorld.
const gameWorld = (() => {
  const CELL = 0.5;
  const RADIUS = 0.3;
  const SEED = 2026;
  const MAX_WEIGHT = 15;
  const RANGE = 1.2;
  const SHELTER_RANGE = 2;
  const DOOR_TAP = 1.2;
  const INFECTED_COUNT = 60;
  const SAVE_EVERY = 10;
  const DIRS = { up: [-1, -1], down: [1, 1], left: [-1, 1], right: [1, -1] };
  // The hand-made street. Every other city is built from its map file.
  const BRAGA = { province: '32', city: 'Kota Bandung' };

  let data = null;
  let layout = null;
  let world = null;
  let grid = null;
  let renderer = null;
  let hud = null;
  let inv = null;
  let queue = null;
  let input = null;
  let booting = null;
  let booted = false;
  let state = null;
  let roomType = new Map();
  let doorById = new Map();
  let houses = [];
  let running = false;
  let raf = 0;
  let last = 0;
  let uiTimer = 0;
  let saveTimer = 0;
  let weatherState = { rain: false, night: false };
  let statusUntil = 0;
  let infectedRng = null;
  let zoomLevel = 1;
  let index = null;
  let effects = null;
  let promptFx = null;
  let stepTimer = 0;
  let audio = null;
  let tenseNow = false;
  let place = null; // { province, city } of the survivor
  let piles = []; // the bags on the ground, as the drop store holds them
  const pileFx = new Map(); // bag id -> the beacon shown for it
  let cityMaps = []; // the city maps in data/kota, as their index lists them
  let builtFor = null; // the place the streets and renderer were built for, as "province|city"

  const $ = (id) => document.getElementById(id);
  const now = () => performance.now();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function msg(text) {
    hud.message(text);
    statusUntil = now() + 4000;
  }

  const isKnownItem = (id) => Object.prototype.hasOwnProperty.call(data.items.items, id);

  function centroid(poly) {
    const n = poly.length;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }

  function rebuildGrid() {
    grid = ArenaGrid.createGrid({ bounds: world.bounds, cell: CELL, segments: world.segments, radius: RADIUS, solids: world.solids });
  }

  async function loadData() {
    const names = ['items', 'recipes', 'loot', 'rooms', 'stats', 'actions'];
    const parts = await Promise.all(
      names.map((n) =>
        fetch(`data/${n}.json`).then((r) => {
          if (!r.ok) throw new Error(`data/${n}.json ${r.status}`);
          return r.json();
        }),
      ),
    );
    return Object.fromEntries(names.map((n, i) => [n, parts[i]]));
  }

  // The layout of one city. Braga is the hand-made street; every other city is read from its map file.
  async function layoutFor(target) {
    if (target.province === BRAGA.province && target.city === BRAGA.city) return ArenaLayout.buildLayout(braga, district);
    const entry = cityMaps.find((c) => c.province === target.province && c.name === target.city);
    if (!entry) throw new Error(`no map for ${target.city}`);
    const res = await fetch(`data/kota/${entry.file}`);
    if (!res.ok) throw new Error(`data/kota/${entry.file} ${res.status}`);
    return ArenaCityMap.buildCityLayout(ArenaCityBin.decode(new Uint8Array(await res.arrayBuffer())));
  }

  // The lot of the house nearest a point. A city without a shop lot of its own gets its shop there.
  function nearestLot(list, from) {
    let best = null;
    let bestD = Infinity;
    for (const h of list) {
      const d = Math.hypot(h.frame.cx - from.x, h.frame.cy - from.y);
      if (d < bestD) {
        bestD = d;
        best = h.lotId;
      }
    }
    return best;
  }

  // Frees the scene of the city before. The canvas stays, and the next renderer draws on it.
  function disposeRenderer() {
    if (!renderer) return;
    renderer.scene.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) {
        for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
        m.dispose();
      }
    });
    renderer.dispose();
    renderer = null;
    effects = null;
  }

  // Builds one city's streets, houses and renderer. Runs again when the survivor enters another city.
  async function buildCity(target) {
    builtFor = null; // a build that fails part way must not leave the old city marked as built
    layout = await layoutFor(target);
    world = ArenaWorld.buildWorld(layout, SEED);
    houses = world.houses;
    if (layout.landmarks.tokoLotId == null) layout.landmarks.tokoLotId = nearestLot(houses, layout.spawns.north);
    roomType.clear();
    doorById.clear();
    // The shop lot is always a shop, so its shelves always hold the mission's food and car key.
    for (const h of houses) {
      for (const r of h.rooms) {
        if (h.lotId === layout.landmarks.tokoLotId) r.type = 'toko';
        roomType.set(r.id, r.type);
      }
    }
    for (const s of world.segments) if (s.kind === 'door') doorById.set(s.doorId, s);
    rebuildGrid();
    index = ArenaSpatial.createSegmentIndex(world.segments, 4);
    disposeRenderer();
    renderer = ArenaRender.createRenderer($('board'), world, layout);
    renderer.setZoom(zoomLevel);
    effects = ArenaVfx.createEffects(renderer);
    effects.load(['blood-splat', 'hit-spark', 'dust-puff', 'footstep-puff', 'interact-prompt-pulse', 'loot-beam']);
    builtFor = `${target.province}|${target.city}`;
  }

  // The place of a living survivor's save, or null when there is none.
  function savedPlace() {
    const parsed = ArenaSave.parseSave(localStorage.getItem(ArenaSave.SAVE_KEY));
    if (!parsed.ok || parsed.state.stats.dead) return null;
    return { province: parsed.state.province || BRAGA.province, city: parsed.state.city || BRAGA.city };
  }

  // The header and the canvas label name the place the survivor is in.
  function showPlace() {
    $('placeCity').textContent = place.city.toUpperCase();
    $('placeStreet').textContent = layout.title;
    $('board').setAttribute('aria-label', `${layout.title}, arena survival`);
  }

  async function boot() {
    data = await loadData();
    ArenaHouses.setRoomTypes(data.rooms.types);
    cityMaps = await fetch('data/kota/index.json').then((r) => (r.ok ? r.json() : [])).catch(() => []);
    hud = ArenaHud.createHud(document, wear);
    audio = window.nusaAudio || ArenaAudio.createAudio(window);
    input = ArenaInput.createInput(window, $('board'), { onTap: tap, onContext: contextAt, onKey: key });
    ArenaInput.bindPad(document, input.keys);
    bindButtons();
    // Only a running game saves on unload. A stopped game must not overwrite a save that was changed since.
    window.addEventListener('pagehide', () => {
      if (running) save();
    });
    booted = true;
  }

  // Clothes are the items that name a top. Any other id, or an unknown one, is not clothes.
  function isClothes(id) {
    return typeof id === 'string' && Object.prototype.hasOwnProperty.call(data.items.items, id) && Boolean(data.items.items[id].top);
  }

  // A new life starts at the north spawn of the city. The survivor does not pick a spawn.
  function freshState() {
    const sp = layout.spawns.north;
    const snap = ArenaGrid.nearestWalkable(grid, sp) || sp;
    return {
      player: { x: snap.x, y: snap.y, facing: 0 },
      stats: ArenaStats.createStats(data.stats),
      openDoors: new Set(),
      barricades: new Set(),
      searched: new Set(),
      missions: ArenaMissions.createMissions(0, layout.names),
      lastFree: { x: snap.x, y: snap.y },
      path: null,
      afterPath: null,
      pathStall: 0,
      sneak: false,
      run: false,
      noise: 0,
      noiseTimer: 0,
      infected: [],
      deathShown: false,
      dropped: false,
      bagLost: false,
      lived: 0,
      worn: null,
    };
  }

  function restoreState(saved) {
    const s = freshState();
    s.player = { x: saved.player.x, y: saved.player.y, facing: saved.player.facing || 0 };
    s.lastFree = { x: s.player.x, y: s.player.y };
    s.lived = saved.lived || 0;
    s.worn = isClothes(saved.worn) ? saved.worn : null;
    for (const k of ['hunger', 'thirst', 'fatigue', 'health', 'stamina', 'bleeding', 'dead']) {
      if (k in saved.stats) s.stats[k] = saved.stats[k];
    }
    for (const [id, qty] of saved.inventory) ArenaInventory.addItem(inv, id, qty);
    for (const id of saved.barricades || []) {
      const seg = doorById.get(id);
      if (seg) {
        seg.barricaded = true;
        seg.open = false;
        s.barricades.add(id);
      }
    }
    for (const id of saved.openDoors || []) {
      const seg = doorById.get(id);
      if (seg && !seg.barricaded) {
        seg.open = true;
        s.openDoors.add(id);
      }
    }
    for (const id of saved.searched || []) s.searched.add(id);
    s.missions = ArenaMissions.createMissions(saved.missionIndex || 0, layout.names);
    return s;
  }

  function spawnInfected(s) {
    const rng = infectedRng;
    const pts = [];
    for (const road of layout.roads) for (const p of road.pts) pts.push(p);
    s.infected = [];
    for (let i = 0; i < INFECTED_COUNT && pts.length; i++) {
      const p = pts[Math.floor(rng() * pts.length)];
      const snap = ArenaGrid.nearestWalkable(grid, p, 4);
      if (!snap || dist(snap, s.player) < 10) continue;
      s.infected.push(ArenaInfected.createInfected(`z${i}`, snap, ArenaInfected.rollTraits(rng)));
    }
  }

  function newOrLoad(chosen) {
    queue = ArenaActions.createActionQueue();
    inv = ArenaInventory.createInventory({ maxWeight: MAX_WEIGHT, items: data.items.items });
    infectedRng = ArenaRng.createRng(SEED + 1);
    const raw = localStorage.getItem(ArenaSave.SAVE_KEY);
    const parsed = ArenaSave.parseSave(raw);
    // A living survivor stays in its city. The atlas keeps that choice locked until a death.
    if (parsed.ok && !parsed.state.stats.dead) {
      place = { province: parsed.state.province || BRAGA.province, city: parsed.state.city || BRAGA.city };
      state = restoreState(parsed.state);
    } else {
      place = chosen;
      state = freshState();
      if (raw !== null) msg('Data simpanan rusak, mulai baru.');
    }
    spawnInfected(state);
    piles = ArenaDrops.parseDrops(localStorage.getItem(ArenaDrops.DROP_KEY), isKnownItem);
    syncPileFx();
  }

  function save() {
    if (!state) return;
    if (state.stats.dead) {
      if (!state.dropped) dropBag();
      localStorage.removeItem(ArenaSave.SAVE_KEY);
      return;
    }
    const s = state.stats;
    const payload = {
      province: place.province,
      city: place.city,
      player: { x: state.player.x, y: state.player.y, facing: state.player.facing },
      stats: { hunger: s.hunger, thirst: s.thirst, fatigue: s.fatigue, health: s.health, stamina: s.stamina, bleeding: s.bleeding, dead: s.dead },
      inventory: [...inv.stacks],
      openDoors: [...state.openDoors],
      lived: state.lived,
      barricades: [...state.barricades],
      searched: [...state.searched],
      missionIndex: state.missions.position(),
      worn: state.worn,
    };
    try {
      localStorage.setItem(ArenaSave.SAVE_KEY, ArenaSave.serialize(payload));
    } catch {
      // A full or blocked store must not stop the game.
    }
  }

  // The bag falls where the survivor died. It is written once per death, and then it is the only record of it.
  function dropBag() {
    state.dropped = true;
    const items = [...inv.stacks].map(([id, qty]) => [id, qty]);
    // The top being worn falls with the bag, so the next life starts from the profile look.
    if (state.worn) {
      const same = items.find(([id]) => id === state.worn);
      if (same) same[1] += 1;
      else items.push([state.worn, 1]);
    }
    inv.stacks.clear();
    if (!items.length) return;
    const pile = {
      id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      province: place.province,
      city: place.city,
      x: state.player.x,
      y: state.player.y,
      items,
    };
    try {
      changePiles((list) => ArenaDrops.replacePile(list, pile));
    } catch {
      state.bagLost = true;
    }
  }

  // Reads the stored bags, applies one change and writes them back, so bags stored by another tab survive.
  function changePiles(change) {
    const next = change(ArenaDrops.parseDrops(localStorage.getItem(ArenaDrops.DROP_KEY), isKnownItem));
    localStorage.setItem(ArenaDrops.DROP_KEY, ArenaDrops.serializeDrops(next));
    piles = next;
    syncPileFx();
  }

  function clampToBounds(p) {
    const b = world.bounds;
    return { x: clamp(p.x, b.minX, b.maxX), y: clamp(p.y, b.minY, b.maxY) };
  }

  function nearClosedSegment(p) {
    for (const s of index.near(p, RADIUS + 1)) {
      if (!s.open && ArenaGeom.distToSegment(p, s.a, s.b) < RADIUS) return true;
    }
    return false;
  }

  function keyDirection() {
    let x = 0;
    let y = 0;
    for (const k of input.keys) {
      const d = DIRS[k];
      if (!d) continue;
      x += d[0];
      y += d[1];
    }
    const l = Math.hypot(x, y);
    return l < 1e-9 ? null : { x: x / l, y: y / l };
  }

  function pathDirection() {
    const p = state.player;
    while (state.path && state.path.length) {
      const wp = state.path[0];
      const d = dist(wp, p);
      if (d > 0.15) return { x: (wp.x - p.x) / d, y: (wp.y - p.y) / d };
      state.path.shift();
    }
    state.path = null;
    if (state.afterPath) {
      const after = state.afterPath;
      state.afterPath = null;
      after();
    }
    return null;
  }

  // Plays an effect if it is loaded. Without it the game simply shows no effect.
  function fx(name, x, y, opts) {
    return effects ? effects.play(name, x, y, opts) : null;
  }

  function interactTarget() {
    if (!state || state.stats.dead || queue.active) return null;
    if (nearWater(state.player)) return layout.landmarks.water;
    const door = nearestDoor(RANGE);
    if (door) return { x: (door.a.x + door.b.x) / 2, y: (door.a.y + door.b.y) / 2 };
    const c = nearestContainer(RANGE);
    if (c) return c.pos;
    const pile = pileInReach(RANGE);
    return pile ? { x: pile.x, y: pile.y } : null;
  }

  function cancelAction(reason) {
    if (!queue.active) return;
    queue.cancel(reason);
    hud.progress(null);
  }

  function startAction(id, onComplete) {
    const def = data.actions[id];
    if (!def || state.stats.dead) return false;
    const ok = queue.start({
      id,
      duration: def.duration,
      onComplete: () => {
        hud.progress(null);
        onComplete();
      },
      onCancel: (reason) => {
        hud.progress(null);
        msg(reason === 'moved' ? 'Aksi dibatalkan karena bergerak.' : 'Aksi dibatalkan.');
      },
    });
    if (!ok) msg('Kamu sedang melakukan sesuatu.');
    return ok;
  }

  function nearestDoor(range) {
    let best = null;
    let bestD = range;
    for (const s of world.segments) {
      if (s.kind !== 'door') continue;
      const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      const d = dist(mid, state.player);
      if (d <= bestD && reachable(doorTarget(s, mid, d))) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  function nearestContainer(range) {
    let best = null;
    let bestD = range;
    for (const h of houses) {
      for (const c of h.containers) {
        const d = dist(c.pos, state.player);
        if (d <= bestD && reachable(containerTarget(c, d))) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
  }

  // One beacon for each bag in this city. A beacon is an effect that loops until it is stopped.
  function syncPileFx() {
    if (!place || !effects) return;
    const here = ArenaDrops.pilesIn(piles, place.province, place.city);
    for (const [id, handle] of pileFx) {
      if (!here.some((p) => p.id === id)) {
        effects.stop(handle);
        pileFx.delete(id);
      }
    }
    for (const p of here) {
      if (!pileFx.has(p.id)) pileFx.set(p.id, fx('loot-beam', p.x, p.y, { loop: true, height: 2.5, y: 1.25 }));
    }
  }

  function pileTarget(p, d) {
    return {
      kind: 'pile',
      title: 'Tas jatuh',
      pos: { x: p.x, y: p.y },
      reach: RANGE,
      d,
      options: [{ label: 'Ambil barang', run: () => takePile(p.id) }],
    };
  }

  // The nearest bag in reach, or null. A bag behind a wall or a shut door is not in reach.
  function pileInReach(range) {
    if (!place) return null;
    let best = null;
    let bestD = range;
    for (const p of ArenaDrops.pilesIn(piles, place.province, place.city)) {
      const d = dist(p, state.player);
      if (d <= bestD && reachable(pileTarget(p, d))) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  // What the guide shows for the nearest bag in this city, or null when there is none.
  // Within reach there is no direction to point at, so degrees is null and the arrow hides.
  function pileGuide() {
    if (!place || !state) return null;
    const pile = ArenaDrops.nearestPile(ArenaDrops.pilesIn(piles, place.province, place.city), state.player, Infinity);
    if (!pile) return null;
    const guide = ArenaDrops.guideTo(state.player, pile, layout.unitMeters);
    const near = guide.metres < ArenaDrops.NEAR_METRES;
    return { degrees: near ? null : guide.degrees, text: ArenaDrops.guideText(guide) };
  }

  function nearestInfected(range) {
    let best = null;
    let bestD = range;
    for (const z of state.infected) {
      const d = dist(z.pos, state.player);
      if (d <= bestD) {
        bestD = d;
        best = z;
      }
    }
    return best;
  }

  function nearShelter() {
    return dist(state.player, layout.landmarks.shelter) <= SHELTER_RANGE;
  }

  function insideLotId(p) {
    for (const h of houses) {
      for (const r of h.rooms) if (ArenaGeom.pointInPolygon(p, r.poly)) return h.lotId;
    }
    return null;
  }

  // A left click or a short touch opens the options of the nearest thing under the pointer, or walks to the ground.
  function tap(clientX, clientY) {
    if (!running || state.stats.dead) return;
    hideMenu();
    audio.unlock();
    const w = renderer.screenToWorld(clientX, clientY);
    if (!w) return;
    if (targetsNear(w).length) return contextAt(clientX, clientY);
    walkTo(w, clientX, clientY);
  }

  // The context menu lists the options of the nearest things, then walking to the ground there.
  function contextAt(clientX, clientY) {
    if (!running || state.stats.dead) return;
    const w = renderer.screenToWorld(clientX, clientY);
    if (!w) return;
    audio.unlock();
    const sections = targetsNear(w)
      .slice(0, 3)
      .map((t) => ({
        title: t.title,
        items: t.options.map((o) => ({ label: o.label, run: () => goAndAct(t, o.run) })),
      }));
    sections.push({ title: 'Tanah', items: [{ label: 'Jalan ke sini', run: () => walkTo(w, clientX, clientY) }] });
    showMenu(clientX, clientY, sections);
  }

  // Things a pointer can act on, nearest first. Each has a title, the point to stand near, how close one must
  // be to act, and its options. The camera looks down along (1, 1), so a tap lands on the ground behind anything
  // that stands up. Such things are also found one metre further along that diagonal.
  function targetsNear(w) {
    const lifted = { x: w.x + 1, y: w.y + 1 };
    const gap = (p) => Math.min(dist(p, w), dist(p, lifted));
    const out = [];
    for (const s of world.segments) {
      if (s.kind !== 'door') continue;
      const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
      const d = gap(mid);
      if (d <= DOOR_TAP) out.push(doorTarget(s, mid, d));
    }
    for (const h of houses) {
      for (const c of h.containers) {
        const d = gap(c.pos);
        if (d <= 1.0) out.push(containerTarget(c, d));
      }
    }
    for (const z of state.infected) {
      const d = gap(z.pos);
      if (d <= 1.0) out.push(infectedTarget(z, d));
    }
    for (const p of place ? ArenaDrops.pilesIn(piles, place.province, place.city) : []) {
      const d = gap(p);
      if (d <= 1.0) out.push(pileTarget(p, d));
    }
    const waterD = dist(layout.landmarks.water, w);
    if (waterD <= 1.6) out.push(waterTarget(waterD));
    const shelterD = dist(layout.landmarks.shelter, w);
    if (shelterD <= 1.6) out.push(shelterTarget(shelterD));
    return out.filter((t) => reachable(t)).sort((a, b) => a.d - b.d);
  }

  function doorTarget(s, mid, d) {
    const options = s.barricaded
      ? [{ label: 'Lepas papan', run: () => unbuild(s) }]
      : [
          { label: s.open ? 'Tutup pintu' : 'Buka pintu', run: () => openDoor(s) },
          { label: 'Pasang papan', run: () => build(s) },
        ];
    return { kind: 'door', title: 'Pintu', pos: mid, reach: RANGE, d, door: s, options };
  }

  function containerTarget(c, d) {
    const done = state.searched.has(c.id);
    return {
      kind: 'container',
      title: 'Wadah',
      pos: c.pos,
      reach: RANGE,
      d,
      options: [{ label: done ? 'Sudah diperiksa' : 'Periksa', run: () => search(c) }],
    };
  }

  function infectedTarget(z, d) {
    return {
      kind: 'infected',
      title: 'Terinfeksi',
      pos: z.pos,
      reach: RANGE,
      d,
      options: [{ label: 'Dorong', run: () => push(z) }],
    };
  }

  function waterTarget(d) {
    return {
      kind: 'water',
      title: 'Depot air',
      pos: layout.landmarks.water,
      reach: RANGE + 1,
      d,
      options: [{ label: 'Isi botol air', run: () => fillWater() }],
    };
  }

  function shelterTarget(d) {
    return {
      kind: 'shelter',
      title: layout.names.shelter,
      pos: layout.landmarks.shelter,
      reach: SHELTER_RANGE,
      d,
      options: [{ label: 'Istirahat', run: () => rest() }],
    };
  }

  // Walks to a spot within reach of the target, then runs the action. Acts at once when already in reach.
  function goAndAct(target, run) {
    if (dist(state.player, target.pos) <= target.reach) return run();
    const best = standFor(target);
    if (!best) return msg('Tidak ada jalan ke sana.');
    beginPath(best.path, () => {
      if (dist(state.player, target.pos) <= target.reach + 0.6) run();
      else msg('Terlalu jauh dari sana.');
    });
    return undefined;
  }

  // Free spots within reach of the target, nearest to the visitor first. Both sides of a door count.
  function standCells(target) {
    const centres = target.door ? doorSides(target.door) : [target.pos];
    const cells = [];
    for (const c of centres) {
      for (const p of ringPoints(c, target.reach)) {
        const cell = ArenaGrid.nearestWalkable(grid, p, 0.6);
        if (cell && dist(cell, target.pos) <= target.reach && !cells.some((q) => dist(q, cell) < 0.25)) {
          cells.push(cell);
        }
      }
    }
    return cells.sort((a, b) => dist(a, state.player) - dist(b, state.player));
  }

  // Whether a spot in reach of the target lies in the visitor's walkable region. A shut door splits regions.
  function reachable(target) {
    const here = ArenaGrid.regionAt(grid, state.player, 2);
    return standCells(target).some((c) => ArenaGrid.regionAt(grid, c) === here);
  }

  // A walk to a free spot within reach of the target, as { path, len }, or null.
  function standFor(target) {
    const here = ArenaGrid.regionAt(grid, state.player, 2);
    const cells = standCells(target).filter((c) => ArenaGrid.regionAt(grid, c) === here);
    for (const cell of cells.slice(0, 2)) {
      const path = ArenaGrid.findPath(grid, state.player, cell);
      if (path !== null) return { path, len: pathLength(state.player, path) };
    }
    return null;
  }

  // Points on two rings around c, eight directions each, at half and nearly all of radius r.
  function ringPoints(c, r) {
    const out = [];
    for (const f of [0.5, 0.9]) {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        out.push({ x: c.x + Math.cos(a) * r * f, y: c.y + Math.sin(a) * r * f });
      }
    }
    return out;
  }

  // The two points 0.7 m either side of a door's opening.
  function doorSides(s) {
    const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
    const len = dist(s.a, s.b) || 1;
    const nx = -(s.b.y - s.a.y) / len;
    const ny = (s.b.x - s.a.x) / len;
    return [
      { x: mid.x + nx * 0.7, y: mid.y + ny * 0.7 },
      { x: mid.x - nx * 0.7, y: mid.y - ny * 0.7 },
    ];
  }

  function pathLength(from, path) {
    let total = 0;
    let prev = from;
    for (const p of path) {
      total += dist(prev, p);
      prev = p;
    }
    return total;
  }

  // Starts a walk. after runs when the walk ends; a path with no steps runs it at once.
  function beginPath(path, after) {
    state.pathStall = 0;
    if (!path.length) {
      state.path = null;
      state.afterPath = null;
      if (after) after();
      return;
    }
    state.path = path;
    state.afterPath = after;
  }

  // Walks to the ground under the pointer and shows the walk marker there.
  function walkTo(w, clientX, clientY) {
    const snap = ArenaGrid.nearestWalkable(grid, w);
    if (!snap) return msg('Tujuan itu tidak bisa dijangkau.');
    const path = ArenaGrid.findPath(grid, state.player, snap);
    if (path === null) return msg('Tidak ada jalan ke sana.');
    const rect = $('board').getBoundingClientRect();
    const marker = $('walkMarker');
    marker.hidden = path.length === 0;
    marker.style.left = `${clientX - rect.left}px`;
    marker.style.top = `${clientY - rect.top}px`;
    beginPath(path, null);
    return undefined;
  }

  // Opens the context menu at the pointer. sections: [{ title, items: [{ label, run }] }].
  function showMenu(clientX, clientY, sections) {
    const menu = $('ctxMenu');
    const nodes = [];
    for (const section of sections) {
      const title = document.createElement('div');
      title.className = 'ctx-title';
      title.textContent = section.title;
      nodes.push(title);
      for (const item of section.items) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'ctx-item';
        button.setAttribute('role', 'menuitem');
        button.textContent = item.label;
        button.addEventListener('click', () => {
          hideMenu();
          item.run();
        });
        nodes.push(button);
      }
    }
    menu.replaceChildren(...nodes);
    menu.hidden = false;
    // Placed the same way as the walk marker, and kept inside the board.
    const board = $('board').getBoundingClientRect();
    menu.style.left = `${clamp(clientX - board.left, 4, board.width - menu.offsetWidth - 4)}px`;
    menu.style.top = `${clamp(clientY - board.top, 4, board.height - menu.offsetHeight - 4)}px`;
    audio.sfx('ui');
  }

  function hideMenu() {
    const menu = $('ctxMenu');
    if (menu.hidden) return;
    menu.hidden = true;
    menu.replaceChildren();
  }

  function key(code) {
    if (code === 'Escape') hideMenu();
    else if (code === 'KeyM') toggleMute();
    else if (code === 'KeyE') use();
    else if (code === 'KeyI') toggleBag();
    else if (code === 'KeyC') toggleQuiet();
    else if (code === 'KeyQ') call();
    else if (code === 'ShiftLeft' || code === 'ShiftRight') toggleRun();
  }

  function eat() {
    if (ArenaInventory.countItem(inv, 'bekal') < 1) return msg('Tidak ada bekal.');
    startAction('eat', () => {
      ArenaInventory.removeItem(inv, 'bekal', 1);
      state.stats = ArenaStats.eat(state.stats, { hunger: data.items.items.bekal.hunger });
      msg('Kamu makan bekal.');
    });
  }

  function drink() {
    if (ArenaInventory.countItem(inv, 'air') < 1) return msg('Tidak ada air.');
    startAction('drink', () => {
      ArenaInventory.removeItem(inv, 'air', 1);
      state.stats = ArenaStats.drink(state.stats, { thirst: data.items.items.air.thirst });
      msg('Kamu minum air.');
    });
  }

  function dress() {
    if (!state.stats.bleeding) return msg('Tidak ada luka terbuka.');
    if (ArenaInventory.countItem(inv, 'perban') < 1) return msg('Tidak ada perban.');
    startAction('bandage', () => {
      ArenaInventory.removeItem(inv, 'perban', 1);
      state.stats = ArenaStats.bandage(state.stats);
      msg('Luka dibalut.');
    });
  }

  // Puts on a top from the bag. The top already worn goes back into the bag.
  function wear(id) {
    if (!isClothes(id)) return;
    if (ArenaInventory.countItem(inv, id) < 1) return msg('Baju itu tidak ada di ransel.');
    startAction('wear', () => {
      if (!ArenaInventory.exchange(inv, id, state.worn)) return msg('Ransel tidak muat untuk menukar baju.');
      state.worn = id;
      renderer.setSurvivor(wornLook());
      msg(`Kamu memakai ${data.items.items[id].name}.`);
    });
  }

  // The figure wears the top of the item worn in this life, or the profile look when nothing is worn.
  function wornLook() {
    const look = ArenaProfile.loadProfile(window.localStorage).look;
    return state.worn ? { ...look, top: data.items.items[state.worn].top } : look;
  }

  function rest() {
    if (!nearShelter()) return msg(`Istirahat hanya bisa di ${layout.names.shelter}.`);
    startAction('rest', () => msg('Kamu selesai beristirahat.'));
  }

  function build(door = nearestDoor(RANGE)) {
    if (!door) return msg('Tidak ada pintu di dekatmu.');
    if (door.barricaded) return msg('Pintu ini sudah terpasang papan.');
    if (ArenaInventory.countItem(inv, 'papan') < 1 || ArenaInventory.countItem(inv, 'paku') < 2) {
      return msg('Butuh papan dan dua paku.');
    }
    if (ArenaInventory.countItem(inv, 'palu') < 1) return msg('Butuh palu.');
    startAction('barricade', () => {
      if (!ArenaInventory.removeItem(inv, 'papan', 1) || !ArenaInventory.removeItem(inv, 'paku', 2)) {
        return msg('Bahan tidak cukup.');
      }
      door.barricaded = true;
      door.open = false;
      state.openDoors.delete(door.doorId);
      state.barricades.add(door.doorId);
      rebuildGrid();
      audio.sfx('hammer');
      msg('Papan terpasang.');
    });
  }

  function unbuild(door = nearestDoor(RANGE)) {
    if (!door || !door.barricaded) return msg('Tidak ada papan di pintu dekatmu.');
    startAction('unbarricade', () => {
      door.barricaded = false;
      state.barricades.delete(door.doorId);
      ArenaInventory.addItem(inv, 'papan', 1);
      msg('Papan dilepas.');
    });
  }

  function openDoor(door) {
    if (door.barricaded) return msg('Pintu ini terpasang papan.');
    startAction('open_door', () => {
      door.open = !door.open;
      const mid = { x: (door.a.x + door.b.x) / 2, y: (door.a.y + door.b.y) / 2 };
      audio.sfx(door.open ? 'door_open' : 'door_close', { dist: dist(mid, state.player) });
      fx('dust-puff', mid.x, mid.y, { height: 0.9, y: 0.3 });
      if (door.open) state.openDoors.add(door.doorId);
      else state.openDoors.delete(door.doorId);
      rebuildGrid();
      msg(door.open ? 'Pintu terbuka.' : 'Pintu tertutup.');
    });
  }

  function search(container) {
    if (state.searched.has(container.id)) return msg('Wadah ini sudah diperiksa.');
    const type = roomType.get(container.roomId);
    const tableName = data.rooms.types[type].loot;
    startAction('search', () => {
      state.searched.add(container.id);
      const found = ArenaLoot.rollLoot(data.loot.tables[tableName], Math.random);
      const names = [];
      for (const { id, qty } of found) {
        if (ArenaInventory.addItem(inv, id, qty)) names.push(`${data.items.items[id].name} × ${qty}`);
      }
      audio.sfx(names.length ? 'pickup' : 'rustle');
      msg(names.length ? `Kamu menemukan ${names.join(', ')}.` : 'Tidak ada yang berguna di sini.');
      if (names.length) fx('loot-beam', container.pos.x, container.pos.y, { height: 2.5, y: 1.25, seconds: 1.5 });
    });
  }

  function nearWater(p) {
    return dist(p, layout.landmarks.water) <= RANGE + 1;
  }

  function fillWater() {
    startAction('pick', () => {
      if (ArenaInventory.addItem(inv, 'air', 1)) msg('Kamu mengisi botol air dari depot.');
      else msg('Ransel penuh.');
    });
  }

  // Puts the bag's items back in the pack, as many as fit. What does not fit stays on the ground.
  function takePile(id) {
    startAction('pick', () => {
      // Another tab may have taken the bag since this one last read the store.
      piles = ArenaDrops.parseDrops(localStorage.getItem(ArenaDrops.DROP_KEY), isKnownItem);
      syncPileFx();
      const pile = piles.find((p) => p.id === id);
      if (!pile) return msg('Tas itu sudah diambil.');
      const took = [];
      const kept = [];
      for (const [itemId, qty] of pile.items) {
        let n = 0;
        while (n < qty && ArenaInventory.addItem(inv, itemId, 1)) n += 1;
        if (n) took.push([itemId, n]);
        if (qty > n) kept.push([itemId, qty - n]);
      }
      try {
        changePiles((list) => ArenaDrops.replacePile(list, { ...pile, items: kept }));
      } catch {
        for (const [itemId, n] of took) ArenaInventory.removeItem(inv, itemId, n);
        return msg('Tas tidak bisa diambil. Browser menolak menyimpan perubahannya.');
      }
      if (!took.length) return msg('Ransel penuh. Tidak ada yang bisa diambil.');
      audio.sfx('pickup');
      const names = took.map(([itemId, n]) => `${data.items.items[itemId].name} × ${n}`).join(', ');
      msg(kept.length ? `Kamu mengambil ${names}. Ransel penuh, sisanya masih di tanah.` : `Kamu mengambil ${names}.`);
    });
  }

  function use() {
    if (!state || state.stats.dead) return;
    if (nearWater(state.player)) return fillWater();
    const door = nearestDoor(RANGE);
    if (door) return openDoor(door);
    const c = nearestContainer(RANGE);
    if (c) return search(c);
    const pile = pileInReach(RANGE);
    if (pile) return takePile(pile.id);
    msg('Tidak ada yang bisa diinteraksi di dekat sini.');
  }

  function push(z = nearestInfected(RANGE)) {
    if (!z) return msg('Tidak ada terinfeksi di dekatmu.');
    startAction('push', () => {
      const dx = z.pos.x - state.player.x;
      const dy = z.pos.y - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      const r = ArenaCollide.moveAndSlide(z.pos, { x: (dx / d) * 1.2, y: (dy / d) * 1.2 }, RADIUS, index.near(z.pos, 3));
      z.pos = { x: r.x, y: r.y };
      z.stun = 2;
      fx('hit-spark', z.pos.x, z.pos.y, { height: 0.9, y: 0.9, seconds: 0.6 });
      msg('Terinfeksi terhuyung.');
    });
  }

  function call() {
    state.noise = data.stats.noise.call;
    state.noiseTimer = 1;
    msg('Kamu berteriak.');
  }

  function toggleQuiet() {
    state.sneak = !state.sneak;
    $('quiet').setAttribute('aria-pressed', String(state.sneak));
  }

  function toggleMute() {
    const muted = audio.toggleMute();
    if (window.nusaSoundSaved) window.nusaSoundSaved(muted);
    msg(muted ? 'Suara dimatikan.' : 'Suara dinyalakan.');
  }

  function toggleRun() {
    state.run = !state.run;
    $('run').setAttribute('aria-pressed', String(state.run));
  }

  function toggleBag() {
    const bag = $('bag');
    bag.hidden = !bag.hidden;
  }

  function toggleMore() {
    const extra = $('extraActions');
    extra.hidden = !extra.hidden;
    $('more').setAttribute('aria-expanded', String(!extra.hidden));
  }

  function toggleJournal() {
    const note = document.querySelector('.task');
    note.hidden = !note.hidden;
    $('journal').setAttribute('aria-expanded', String(!note.hidden));
  }

  function zoomBy(factor) {
    zoomLevel *= factor;
    renderer.setZoom(zoomLevel);
  }

  function bindButtons() {
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('pack', toggleBag);
    on('closeBag', () => {
      $('bag').hidden = true;
    });
    on('journal', toggleJournal);
    on('nearer', () => zoomBy(1.25));
    on('farther', () => zoomBy(0.8));
    on('eat', eat);
    on('drink', drink);
    on('dress', dress);
    on('rest', rest);
    on('build', () => build());
    on('unbuild', () => unbuild());
    on('more', toggleMore);
    on('quiet', toggleQuiet);
    on('run', toggleRun);
    on('call', call);
    // A press outside the context menu closes it. Presses inside reach the menu's own buttons.
    document.addEventListener('pointerdown', (e) => {
      const menu = $('ctxMenu');
      if (!menu.hidden && !menu.contains(e.target)) hideMenu();
    });
  }

  function missionText() {
    const m = state.missions.current();
    return m ? m.text : 'Catatan selesai. Terus bertahan.';
  }

  function objectivePos() {
    const m = state.missions.current();
    if (!m) return layout.landmarks.shelter;
    if (m.id === 'ambil_air') return layout.landmarks.water;
    if (m.id === 'cari_bekal') {
      const lot = layout.lots.find((l) => l.id === layout.landmarks.tokoLotId);
      return lot ? centroid(lot.poly) : layout.landmarks.shelter;
    }
    return layout.landmarks.shelter;
  }

  function updateHud(t) {
    if (t - uiTimer < 100) return;
    uiTimer = t;
    const target = interactTarget();
    if (target && effects) {
      if (promptFx) effects.move(promptFx, target.x, target.y);
      else promptFx = fx('interact-prompt-pulse', target.x, target.y, { loop: true, height: 0.7, y: 1.9 });
    } else if (promptFx) {
      effects.stop(promptFx);
      promptFx = null;
    }
    hud.vitals(state.stats, { distanceMeters: dist(state.player, objectivePos()) * layout.unitMeters });
    hud.bag(inv, state.stats, data.items.items, state.worn);
    hud.guide(pileGuide());
    if (t > statusUntil && !state.stats.dead) hud.message(missionText());
  }

  // Adds this life to the leaderboard. Called once, when the death notice shows.
  function recordScore() {
    if (typeof ArenaScores === 'undefined') return;
    try {
      const storage = window.localStorage;
      const list = ArenaScores.addScore(ArenaScores.loadScores(storage), { seconds: state.lived, at: new Date().toISOString() });
      ArenaScores.saveScores(storage, list);
    } catch {
      // A full or blocked storage must not stop the death notice.
    }
  }

  function update(dt) {
    if (state.stats.dead) {
      const notice = ArenaStats.deathNotice(state.stats, state.deathShown);
      if (notice) {
        state.deathShown = true;
        recordScore();
        save();
        msg(state.bagLost ? `${notice} Tasmu tidak bisa disimpan di browser ini.` : notice);
      }
      cancelAction('mati');
      return;
    }
    state.lived += dt;
    let want = keyDirection();
    if (want) {
      state.path = null;
      state.afterPath = null;
    } else if (state.path) {
      want = pathDirection();
    }
    const running = Boolean(want) && state.run && !state.sneak && state.stats.stamina > 5;
    const speed = state.sneak ? data.stats.speed.sneak : running ? data.stats.speed.run : data.stats.speed.walk;

    const p0 = clampToBounds(state.player);
    const near = index.near(p0, 4);
    const pushed = ArenaCollide.pushOutOfSegments(p0, RADIUS, near, state.lastFree);
    const r = want
      ? ArenaCollide.moveAndSlide(pushed, { x: want.x * speed * dt, y: want.y * speed * dt }, RADIUS, near)
      : pushed;
    const moved = clampToBounds({ x: r.x, y: r.y });
    const travelled = dist(moved, state.player);
    state.player = { x: moved.x, y: moved.y, facing: want ? Math.atan2(want.y, want.x) : state.player.facing };
    if (!nearClosedSegment(state.player)) state.lastFree = { x: moved.x, y: moved.y };
    if (want && travelled > 1e-4) cancelAction('moved');
    if (state.path) {
      state.pathStall = travelled < 1e-4 ? state.pathStall + dt : 0;
      if (state.pathStall > 0.5) {
        state.path = null;
        state.afterPath = null;
        msg('Jalan terhalang.');
      }
    }
    if (want && travelled > 1e-4) $('walkMarker').hidden = true;
    if (want && !state.sneak && travelled > 1e-4) {
      stepTimer += dt;
      if (stepTimer >= (running ? 0.35 : 0.5)) {
        stepTimer = 0;
        audio.sfx(running ? 'run_step' : 'footstep');
        if (running) fx('dust-puff', state.player.x, state.player.y, { height: 0.9, y: 0.3 });
        else fx('footstep-puff', state.player.x, state.player.y, { height: 0.45, y: 0.1 });
      }
    } else {
      stepTimer = 0;
    }

    if (state.noiseTimer > 0) {
      state.noiseTimer -= dt;
      if (state.noiseTimer <= 0) state.noise = 0;
    } else {
      const n = data.stats.noise;
      state.noise = state.sneak ? n.sneak : running ? n.run : want ? n.walk : 0;
    }

    const rest = queue.active && queue.active.id === 'rest';
    state.stats = ArenaStats.tickStats(state.stats, dt, {
      running,
      sneaking: state.sneak,
      resting: Boolean(rest),
      walking: Boolean(want),
    });

    const viewer = { pos: { x: state.player.x, y: state.player.y }, noise: state.noise, hidden: state.sneak };
    for (const z of state.infected) {
      ArenaInfected.updateInfected(z, dt, {
        player: viewer,
        segments: index.near(z.pos, data.stats.infected.sightRange + 2),
        rng: infectedRng,
        config: data.stats.infected,
      });
      if (z.attackReady) {
        state.stats = ArenaStats.hit(state.stats, data.stats.infected.damage, data.stats.infected.bleedSeconds);
        state.hitSerial = (state.hitSerial || 0) + 1;
        fx('blood-splat', state.player.x, state.player.y, { height: 1.2, y: 1.0, seconds: 1.2 });
        audio.sfx('hit');
        cancelAction('hit');
        msg('Kamu terluka.');
      }
      const d = dist(z.pos, state.player);
      if (d < 25 && Math.random() < dt * 0.03) audio.sfx('groan', { dist: d, gain: 0.7 });
    }
    const tense = state.infected.some((z) => dist(z.pos, state.player) < 12);
    if (tense !== tenseNow) {
      tenseNow = tense;
      audio.setTense(tense);
    }

    const r2 = queue.tick(dt);
    hud.progress(r2.progress);
    state.missions.update({ inv, atShelter: nearShelter() });
  }

  function render() {
    renderer.frame({
      player: { x: state.player.x, y: state.player.y, facing: state.player.facing, sneaking: state.sneak },
      infected: state.infected.map((z) => ({ id: z.id, x: z.pos.x, y: z.pos.y, state: z.state, stun: z.stun })),
      insideLotId: insideLotId(state.player),
      night: weatherState.night,
      rain: weatherState.rain,
      openDoorIds: state.openDoors,
      hits: state.hitSerial || 0,
    });
  }

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    update(dt);
    if (effects) effects.update(dt);
    audio.update();
    render();
    updateHud(t);
    raf = requestAnimationFrame(frame);
  }

  async function start(chosen) {
    try {
      if (!booted) {
        if (!booting) booting = boot();
        await booting;
      }
      // A living survivor stays in its city, so the map built is the one in its save.
      const target = savedPlace() || chosen;
      if (builtFor !== `${target.province}|${target.city}`) await buildCity(target);
    } catch {
      $('message').textContent = 'Data kawasan gagal dimuat.';
      return;
    }
    newOrLoad(chosen);
    showPlace();
    audio.unlock();
    audio.setWeather(weatherState);
    renderer.setSurvivor(wornLook());
    renderer.resize();
    running = true;
    last = now();
    uiTimer = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
    clearInterval(saveTimer);
    saveTimer = setInterval(save, SAVE_EVERY * 1000);
  }

  function stop() {
    running = false;
    hideMenu();
    cancelAnimationFrame(raf);
    clearInterval(saveTimer);
    if (effects && promptFx) {
      effects.stop(promptFx);
      promptFx = null;
    }
    if (effects) for (const handle of pileFx.values()) effects.stop(handle);
    pileFx.clear();
    if (state) save();
  }

  return {
    start,
    stop,
    hasSave() {
      return ArenaSave.parseSave(localStorage.getItem(ArenaSave.SAVE_KEY)).ok;
    },
    weather(rain, night) {
      weatherState = { rain: Boolean(rain), night: Boolean(night) };
      if (audio) audio.setWeather(weatherState);
    },
  };
})();
