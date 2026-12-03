// The arena game. Loaded by app.js after the modules it uses. Exposes one global, gameWorld.
const gameWorld = (() => {
  const CELL = 0.5;
  const RADIUS = 0.3;
  const SEED = 2026;
  const MAX_WEIGHT = 15;
  const RANGE = 1.2;
  const SHELTER_RANGE = 2;
  const INFECTED_COUNT = 24;
  const SAVE_EVERY = 10;
  const DIRS = { up: [-1, -1], down: [1, 1], left: [-1, 1], right: [1, -1] };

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

  const $ = (id) => document.getElementById(id);
  const now = () => performance.now();
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function msg(text) {
    hud.message(text);
    statusUntil = now() + 4000;
  }

  function centroid(poly) {
    const n = poly.length;
    return { x: poly.reduce((s, p) => s + p.x, 0) / n, y: poly.reduce((s, p) => s + p.y, 0) / n };
  }

  function rebuildGrid() {
    grid = ArenaGrid.createGrid({ bounds: world.bounds, cell: CELL, segments: world.segments, radius: RADIUS });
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

  async function boot() {
    data = await loadData();
    ArenaHouses.setRoomTypes(data.rooms.types);
    layout = ArenaLayout.buildLayout(braga, district);
    world = ArenaWorld.buildWorld(layout, SEED);
    houses = world.houses;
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
    renderer = ArenaRender.createRenderer($('board'), world, layout);
    hud = ArenaHud.createHud(document, ArenaInventory);
    input = ArenaInput.createInput(window, $('board'), { onTap: tap, onKey: key });
    ArenaInput.bindPad(document, input.keys);
    bindButtons();
    // Only a running game saves on unload. A stopped game must not overwrite a save that was changed since.
    window.addEventListener('pagehide', () => {
      if (running) save();
    });
    booted = true;
  }

  function freshState(spawnKey) {
    const sp = layout.spawns[spawnKey] || layout.spawns.north;
    const snap = ArenaGrid.nearestWalkable(grid, sp) || sp;
    return {
      player: { x: snap.x, y: snap.y, facing: 0 },
      stats: ArenaStats.createStats(data.stats),
      openDoors: new Set(),
      barricades: new Set(),
      searched: new Set(),
      missions: ArenaMissions.createMissions(0),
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
    };
  }

  function restoreState(saved) {
    const s = freshState('north');
    s.player = { x: saved.player.x, y: saved.player.y, facing: saved.player.facing || 0 };
    s.lastFree = { x: s.player.x, y: s.player.y };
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
    s.missions = ArenaMissions.createMissions(saved.missionIndex || 0);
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
      s.infected.push(ArenaInfected.createInfected(`z${i}`, snap));
    }
  }

  function newOrLoad(spawnKey) {
    queue = ArenaActions.createActionQueue();
    inv = ArenaInventory.createInventory({ maxWeight: MAX_WEIGHT, items: data.items.items });
    infectedRng = ArenaRng.createRng(SEED + 1);
    const raw = localStorage.getItem(ArenaSave.SAVE_KEY);
    const parsed = ArenaSave.parseSave(raw);
    if (parsed.ok && !parsed.state.stats.dead) {
      state = restoreState(parsed.state);
    } else {
      state = freshState(spawnKey);
      if (raw !== null) msg('Data simpanan rusak, mulai baru.');
    }
    spawnInfected(state);
  }

  function save() {
    if (!state) return;
    if (state.stats.dead) {
      localStorage.removeItem(ArenaSave.SAVE_KEY);
      return;
    }
    const s = state.stats;
    const payload = {
      player: { x: state.player.x, y: state.player.y, facing: state.player.facing },
      stats: { hunger: s.hunger, thirst: s.thirst, fatigue: s.fatigue, health: s.health, stamina: s.stamina, bleeding: s.bleeding, dead: s.dead },
      inventory: [...inv.stacks],
      openDoors: [...state.openDoors],
      barricades: [...state.barricades],
      searched: [...state.searched],
      missionIndex: state.missions.position(),
    };
    try {
      localStorage.setItem(ArenaSave.SAVE_KEY, ArenaSave.serialize(payload));
    } catch {
      // A full or blocked store must not stop the game.
    }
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
      if (d <= bestD) {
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
        if (d <= bestD) {
          bestD = d;
          best = c;
        }
      }
    }
    return best;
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

  function tap(clientX, clientY) {
    if (!running || state.stats.dead) return;
    const w = renderer.screenToWorld(clientX, clientY);
    if (!w) return;
    const snap = ArenaGrid.nearestWalkable(grid, w);
    if (!snap) {
      msg('Tujuan itu tidak bisa dijangkau.');
      return;
    }
    const path = ArenaGrid.findPath(grid, state.player, snap);
    if (path === null) {
      msg('Tidak ada jalan ke sana.');
      return;
    }
    const obj = nearWater(w) || nearestDoor(1.0) || nearestContainer(1.0) || nearestInfected(1.0);
    state.path = path.length ? path : null;
    state.pathStall = 0;
    state.afterPath = obj ? use : null;
    const rect = $('board').getBoundingClientRect();
    const marker = $('walkMarker');
    marker.hidden = false;
    marker.style.left = `${clientX - rect.left}px`;
    marker.style.top = `${clientY - rect.top}px`;
    if (!path.length) {
      marker.hidden = true;
      if (state.afterPath) use();
    }
  }

  function key(code) {
    if (code === 'KeyE') use();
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

  function rest() {
    if (!nearShelter()) return msg('Istirahat hanya bisa di Pos Braga.');
    startAction('rest', () => msg('Kamu selesai beristirahat.'));
  }

  function build() {
    const door = nearestDoor(RANGE);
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
      msg('Papan terpasang.');
    });
  }

  function unbuild() {
    const door = nearestDoor(RANGE);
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
      msg(names.length ? `Kamu menemukan ${names.join(', ')}.` : 'Tidak ada yang berguna di sini.');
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

  function use() {
    if (!state || state.stats.dead) return;
    if (nearWater(state.player)) return fillWater();
    const door = nearestDoor(RANGE);
    if (door) return openDoor(door);
    const c = nearestContainer(RANGE);
    if (c) return search(c);
    msg('Tidak ada yang bisa diinteraksi di dekat sini.');
  }

  function push() {
    const z = nearestInfected(RANGE);
    if (!z) return msg('Tidak ada terinfeksi di dekatmu.');
    startAction('push', () => {
      const dx = z.pos.x - state.player.x;
      const dy = z.pos.y - state.player.y;
      const d = Math.hypot(dx, dy) || 1;
      const r = ArenaCollide.moveAndSlide(z.pos, { x: (dx / d) * 1.2, y: (dy / d) * 1.2 }, RADIUS, index.near(z.pos, 3));
      z.pos = { x: r.x, y: r.y };
      z.stun = 2;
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
    on('build', build);
    on('unbuild', unbuild);
    on('use', use);
    on('push', push);
    on('more', toggleMore);
    on('quiet', toggleQuiet);
    on('run', toggleRun);
    on('call', call);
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
    hud.vitals(state.stats, { distanceMeters: dist(state.player, objectivePos()) * layout.unitMeters });
    hud.bag(inv, state.stats);
    if (t > statusUntil && !state.stats.dead) hud.message(missionText());
  }

  function update(dt) {
    if (state.stats.dead) {
      const notice = ArenaStats.deathNotice(state.stats, state.deathShown);
      if (notice) {
        state.deathShown = true;
        msg(notice);
        save();
      }
      cancelAction('mati');
      return;
    }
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
        cancelAction('hit');
        msg('Kamu terluka.');
      }
    }

    const r2 = queue.tick(dt);
    hud.progress(r2.progress);
    state.missions.update({ inv, atShelter: nearShelter() });
  }

  function render() {
    renderer.frame({
      player: state.player,
      infected: state.infected.map((z) => ({ id: z.id, x: z.pos.x, y: z.pos.y, state: z.state })),
      insideLotId: insideLotId(state.player),
      night: weatherState.night,
      rain: weatherState.rain,
      openDoorIds: state.openDoors,
    });
  }

  function frame(t) {
    if (!running) return;
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    update(dt);
    render();
    updateHud(t);
    raf = requestAnimationFrame(frame);
  }

  async function start(spawnKey) {
    try {
      if (!booted) {
        if (!booting) booting = boot();
        await booting;
      }
    } catch {
      $('message').textContent = 'Data kawasan gagal dimuat.';
      return;
    }
    newOrLoad(spawnKey);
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
    cancelAnimationFrame(raf);
    clearInterval(saveTimer);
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
    },
  };
})();
