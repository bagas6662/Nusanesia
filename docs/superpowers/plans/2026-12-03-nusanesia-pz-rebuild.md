# Nusanésia Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bangun ulang arena Jalan Braga di Nusanésia dengan aturan Project Zomboid (gedung, gerak, interaksi, bertahan hidup, terinfeksi), sambil mengunci Atlas tanpa perubahan.

**Architecture:** Kode arena baru berupa modul JavaScript kecil di folder `arena/`. Modul logika murni (`arena/core/`, `arena/world/`) diuji dengan `node:test`. Modul render dan HUD dipakai di browser. Setiap modul memakai pola UMD: di browser membuat satu global, di Node jadi `module.exports`. Data permainan ada di `data/*.json`, diketik ulang dari nilai yang dibaca di folder PZ. `app.js` hanya berubah pada daftar loader arena, kunci simpanan, dan fungsi `hasLocalSession`.

**Tech Stack:** JavaScript browser tanpa build step. three.js dari `three.min.js` yang sudah ada (global `THREE`). Node.js 26 untuk tes (`node --test`). Server `server.cjs` memakai `node:http`.

**Spec:** `docs/superpowers/specs/2026-12-03-nusanesia-pz-rebuild-design.md`

## Global Constraints

- Atlas identik dengan baseline dari `main` (SHA-256 di `tests/atlas-baseline.json`): `atlas.js`, `map.js`, `regions.js`, `places.js`, `leaflet.js`, `leaflet.css`. Di `index.html`, `app.js`, dan `style.css`, hanya kode Atlas yang tidak boleh berubah (dicek dengan `git diff`). Teks Atlas tidak diubah, termasuk `Braga · Jalan dan bangunan mengikuti peta kawasan.`. Teks itu bisa jadi kurang tepat setelah gedung dibuat ulang. Catat di laporan akhir.
- Tidak ada file dari `D:\PROJECT ZOMBIE\...` yang disalin ke repo. Folder itu hanya dibaca. Nilai yang diambil diketik ulang dan diberi kolom `src` berisi nama file sumber saja.
- Aset: hanya CC0, atau lisensi yang tidak mewajibkan kredit. Tidak ada CC BY. Tidak ada pembelian. Hanya PVFX Foundry 1.3 (CC0) dan paket gratis yang lisensinya sudah diperiksa.
- Tidak ada kredit di antarmuka game.
- Server menolak `..`, backslash, NUL, dan path di luar folder proyek. Subfolder yang diizinkan: `arena/`, `data/`, `assets/`. Ekstensi yang dilayani: `.html .css .js .txt .png .glb .json .ogg .wav`.
- Git: kerja di cabang `pz-rebuild` dari `main`. Tidak ada commit sampai pengguna minta, jadi langkah "Commit" pada template dilewati.
- Modul arena memakai pola UMD:
  ```js
  (function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.ArenaNama = api;
  })(typeof globalThis !== 'undefined' ? globalThis : this, function () { /* ... */ return api; });
  ```
  Satu modul, satu nama global (`ArenaRng`, `ArenaGeom`, dan seterusnya).
- Satuan: unit data Braga. Asumsi 1 unit = 1 meter, diatur lewat `UNIT_METERS` di `arena/world/layout.js` dan dicek di Task 7.
- Render: resolusi canvas sekitar sepertiga ukuran layar, filter nearest, CSS `image-rendering: pixelated`.
- Simpanan: kunci `nusa.pz.v1`, disimpan saat `pagehide` dan setiap 10 detik.
- Kontras teks HUD minimal 4.5:1. Semua menu bisa dipakai keyboard, dengan fokus yang terlihat.
- Teks UI baru berbahasa Indonesia, tanpa tanda em dash (R-02), tanpa emoji di HUD.
- Setiap tombol punya perilaku nyata. Tombol yang belum punya perilaku dihapus (R-26). `#seat` (Mobil, v2) dihapus dari `index.html`.
- Three.js: pakai `three.min.js` apa adanya. Versinya dicek dengan `THREE.REVISION` di Task 14.
- Target 60 fps di laptop biasa. Angka yang terukur dilaporkan apa adanya.
- Nilai gerak, stat, dan AI yang tidak ada di sumber yang bisa dibaca diberi tanda `"tuned": true` di JSON.

## Review Focus

1. Ketuk di dalam tembok, atau tujuan yang tidak terjangkau: pemain jalan ke titik terdekat yang bisa dijangkau tanpa error. Diuji di Task 6.
2. Pintu ditutup saat pemain berdiri di ambang: pemain tidak terjebak dan terdorong ke sisi tempat ia datang. Diuji di Task 5.
3. Aksi berwaktu dibatalkan karena gerak atau serangan: progres hilang, item tidak berkurang, dan klik berulang tidak menumpuk aksi. Diuji di Task 9.
4. Stat di batas: 0 dan 100 tidak terlewati, makan saat kenyang tidak melewati 100, dan kesehatan 0 berarti mati. Diuji di Task 11.
5. Simpanan rusak atau tidak ada: game mulai baru dengan pesan, tidak macet. Diuji di Task 15.

---

## Task 1: Kunci Atlas dan cabang kerja (T0a)

**Files:**
- Create: `tools/hash-atlas.cjs`, `tests/atlas-lock.test.cjs`, `tests/atlas-baseline.json`

**Interfaces:**
- Consumes: none.
- Produces: `hashAtlas(root: string) -> {[file: string]: string}` (SHA-256 hex) dari `tools/hash-atlas.cjs`. Modul ini diekspor, dan CLI `node tools/hash-atlas.cjs --write` menulis baseline.

- [ ] **Step 1: Tulis `tools/hash-atlas.cjs`**

Baca enam berkas dari root dengan `crypto.createHash('sha256')`. Flag `--write` menulis JSON ke `tests/atlas-baseline.json`. Ekspor `hashAtlas`.

- [ ] **Step 2: Catat baseline dari `main`**

Jalankan `git branch --show-current` (harus `main`), lalu `node tools/hash-atlas.cjs --write`. Expected: `tests/atlas-baseline.json` berisi enam kunci.

- [ ] **Step 3: Tulis tes penguncian**

```js
test('Atlas files match baseline', () => {
  assert.deepStrictEqual(hashAtlas(ROOT), require('./atlas-baseline.json'));
});
```

`ROOT` adalah `path.join(__dirname, '..')`.

- [ ] **Step 4: Jalankan tes**

Run: `node --test "tests/**/*.test.cjs"`. Expected: PASS. Tes ini gagal jika salah satu berkas Atlas berubah dari baseline.

- [ ] **Step 5: Buat cabang dan jalankan tes lagi**

Run: `git switch -c pz-rebuild`, lalu `node --test "tests/**/*.test.cjs"`. Expected: PASS.

- [ ] **Step 6: Catat hasil**

Tidak ada commit. Catat di `docs/superpowers/plans/verification-log.md` bahwa baseline diambil dari `main` dan cabang dibuat.

## Task 2: Server dengan subfolder aman dan MIME (T0b)

**Files:**
- Modify: `server.cjs` (seluruh isi)
- Create: `tests/server.test.cjs`

**Interfaces:**
- Consumes: none.
- Produces: `resolveRequest(urlPath: string) -> {file: string, type: string} | null`; `createServer(root: string) -> http.Server`. CLI `node server.cjs` memakai `127.0.0.1:4188`, `node server.cjs --wifi` memakai `0.0.0.0:4189`, dan `NUSA_PORT` mengganti port.

- [ ] **Step 1: Tulis tes (gagal dulu)**

Fixture dibuat di folder sementara dengan `arena/core/x.js`, `assets/a.png`, `data/items.json`, dan `atlas.js`. Tes:

```js
test('serves subfolder js', ...)      // GET /arena/core/x.js -> 200, text/javascript
test('serves png and json types', ...) // /assets/a.png -> image/png, /data/items.json -> application/json
test('rejects traversal', ...)         // /..%2fserver.cjs, /arena/../server.cjs -> 404
test('rejects backslash, NUL, unknown ext', ...) // /arena\x.js, /x%00.js, /server.cjs -> 404
test('keeps atlas.js served', ...)     // /atlas.js -> 200
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**

Expected: FAIL karena `createServer` belum ada.

- [ ] **Step 3: Implementasi `resolveRequest` dan `createServer`**

`resolveRequest`: decode dengan `decodeURIComponent` (gagal berarti `null`), tolak jika mengandung `\`, `..`, atau NUL. Izinkan berkas di root, atau berkas dengan prefiks `arena/`, `data/`, `assets/`. Ekstensi harus ada di tabel MIME. `path.resolve(root, rel)` harus berada di dalam root. CLI hanya jalan saat `require.main === module`.

- [ ] **Step 4: Jalankan tes, harus lulus**

Expected: PASS.

- [ ] **Step 5: Cek manual**

Run: `$env:NUSA_PORT=4190; node server.cjs`. Di tempat lain, `Invoke-WebRequest http://127.0.0.1:4190/index.html` mengembalikan 200. Hentikan proses. Cek juga `node server.cjs --wifi` jalan (hentikan setelah terlihat "Nusanésia"). Server di port 4188 tidak disentuh. Catat di laporan bahwa server 4188 yang sudah berjalan harus di-restart agar subfolder bisa dilayani.

## Task 3: Verifikasi Atlas awal (T1)

**Files:** none (verifikasi saja).

- [ ] **Step 1: Tes penguncian lulus**

Run: `node --test "tests/**/*.test.cjs"`. Expected: `atlas-lock` PASS.

- [ ] **Step 2: Uji Atlas di browser**

Jalankan `$env:NUSA_PORT=4190; node server.cjs` di latar belakang, lalu buka `http://127.0.0.1:4190/` dengan Browser pane. Uji tiap elemen: `#province`, `#city`, `#spawn`, `#search`, `#plus`, `#minus`, `#home`, `#locate`, `#enter` (masuk), `#back` (kembali). Expected: setiap elemen berperilaku seperti sebelum perubahan, dan konsol tidak punya error.

- [ ] **Step 3: Catat hasil**

Tulis hasil per elemen ke `docs/superpowers/plans/verification-log.md`.

## Task 4: Utilitas geometri dan RNG

**Files:**
- Create: `arena/core/rng.js`, `arena/core/geom.js`, `tests/core-geom.test.cjs`

**Interfaces:**
- Produces (`ArenaRng`): `createRng(seed: number) -> () => number`. Algoritma mulberry32, nilai di [0, 1).
- Produces (`ArenaGeom`): `closestPointOnSegment(p, a, b) -> {x, y}`, `distToSegment(p, a, b) -> number`, `segmentsIntersect(a, b, c, d) -> boolean`, `pointInPolygon(p, poly: {x, y}[]) -> boolean`, `orientedBox(poly) -> {cx, cy, ux, uy, hw, hh}` (`ux, uy` adalah arah tepi terpanjang), `polygonArea(poly) -> number`.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('rng deterministic and in [0,1)', () => { /* dua RNG seed 7 menghasilkan 1000 nilai sama, semuanya 0 <= x < 1 */ });
test('closest point clamps to segment ends', () => {
  assert.deepStrictEqual(closestPointOnSegment({x:5,y:5},{x:0,y:0},{x:4,y:0}), {x:4,y:0});
});
test('segmentsIntersect crosses, ignores parallel', () => { /* silang: true; sejajar: false */ });
test('pointInPolygon square', () => { /* (1,1) di kotak 0..2: true; (3,1): false */ });
test('orientedBox of 4x2 rectangle', () => { /* hw 2, hh 1 */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi kedua modul dengan pola UMD**
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 5: Tabrakan dan dorongan keluar

**Files:**
- Create: `arena/core/collide.js`, `tests/core-collide.test.cjs`

**Interfaces:**
- Consumes: `ArenaGeom.closestPointOnSegment`, `ArenaGeom.distToSegment`.
- Produces (`ArenaCollide`): `moveAndSlide(pos, delta, radius, segments) -> {x, y, blocked: {x: boolean, y: boolean}}`, `pushOutOfSegments(pos, radius, segments, prefer: {x,y}) -> {x, y}`. `segments` berisi `{a, b, kind: 'wall'|'door'|'window', open: boolean}`. Segmen dengan `open: true` diabaikan.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
const wall = [{a:{x:1,y:-5}, b:{x:1,y:5}, kind:'wall', open:false}];
test('stops at wall', () => { /* moveAndSlide({0,0}, {2,0}, 0.3, wall).x ≈ 0.7, blocked.x true */ });
test('slides along wall', () => { /* moveAndSlide({0,0}, {1,1}, 0.3, wall): y ≈ 1, x ≈ 0.7 */ });
test('open door passes', () => { /* segmen open: true -> x ≈ 2 */ });
test('no tunneling in small steps', () => { /* 60 langkah delta {0.1,0} tidak melewati x = 1 */ });
test('review 2: closed door in doorway pushes back to prefer side', () => {
  const door = [{a:{x:1,y:-0.5}, b:{x:1,y:0.5}, kind:'door', open:false}];
  const p = pushOutOfSegments({x:1,y:0}, 0.3, door, {x:0,y:0});
  // |p.x - 1| >= 0.3 dan p.x < 1 (sisi asal pemain)
});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi.** `moveAndSlide` memisahkan gerak per sumbu. Setiap sumbu diuji terhadap segmen. Jika jarak ke segmen kurang dari radius, posisi dikoreksi ke radius. `pushOutOfSegments` mengulang 3 kali. Arah dorongan adalah normal dari titik terdekat ke pos. Jika pos tepat di titik itu, arah diambil dari `prefer`.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 6: Grid dan pencarian jalur

**Files:**
- Create: `arena/core/grid.js`, `tests/core-grid.test.cjs`

**Interfaces:**
- Consumes: `ArenaGeom.distToSegment`.
- Produces (`ArenaGrid`): `createGrid({bounds: {minX, minY, maxX, maxY}, cell: number, segments, radius}) -> Grid`, dengan `Grid = {cell, minX, minY, cols, rows, blocked: Uint8Array}`. Sel diblokir jika pusatnya berjarak kurang dari `radius` dari segmen dengan `open: false`. `findPath(grid, from, to) -> {x, y}[] | null` (A*, 8 arah, tanpa memotong sudut tembok; titik awal tidak ikut, titik akhir ikut). `nearestWalkable(grid, p, maxRadius = 10) -> {x, y} | null`.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('open field path ends at target cell', () => { /* dari (0,0) ke (5,0) ada jalur, titik terakhir dekat (5,0) */ });
test('path goes through a gap', () => { /* tembok x=2 dari y=-3..3, celah di y 3..4: jalur ada */ });
test('no path into enclosed room returns null', () => { /* kotak tertutup: findPath -> null */ });
test('no corner cutting', () => { /* dua tembok menyilang di sudut: diagonal ditolak */ });
test('review 1: target inside wall goes to nearest walkable', () => {
  // nearestWalkable di dalam tembok mengembalikan titik walkable dalam 1 unit;
  // findPath ke titik itu berhasil dan tidak melewati sel diblokir
});
test('600x1000 grid path under 500 ms', () => { /* ukur findPath antar dua sudut */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi A* dengan heap biner.** Heuristik oktil. Cell size dari parameter. Hasil jalur direduksi (buang titik yang segaris).
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 7: Tata letak Braga

**Files:**
- Create: `arena/world/layout.js`, `tests/world-layout.test.cjs`

**Interfaces:**
- Consumes: global `braga` dari `braga.js` (37 entri `road`, 158 entri `building`) dan `district` dari `district.js`. Tes memuat keduanya dengan `new Function(src + '\nreturn NAMA;')()`.
- Produces (`ArenaLayout`): `UNIT_METERS = 1`, `SPAWNS = {north: {x:214,y:79}, south: {x:247,y:185}, asia: {x:208,y:497}, sunia: {x:117,y:-69}}`, `LANDMARKS = {shelter: {x:212,y:71}, water: {x:226,y:111}, tokoLotId: 41}`, dan `buildLayout(braga, district) -> {unitMeters, roads: [{name, pts, cls}], lots: [{id, name, poly}], background: [{name, pts, cls}], spawns, landmarks, bounds}`.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('one lot per building entry', () => { /* lots.length === 158 */ });
test('lot ids keep braga index', () => { /* lots[41].id === 41 dan poli sama dengan braga[41] */ });
test('background has only roads', () => { /* background.every(r => r.pts.length >= 2) dan tidak ada entri building */ });
test('spawn not inside any lot except landmarks', () => { /* untuk tiap spawn: pointInPolygon false terhadap semua lot */ });
test('UNIT_METERS is 1 (assumption, checked in Task 16)', () => { assert.strictEqual(UNIT_METERS, 1); });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi.** `roads` diambil dari entri `road` di `braga`. `background` diambil dari entri `road` di `district`, tanpa entri `building`. Jika tes spawn gagal, geser spawn ke titik jalan terdekat yang tidak berada di dalam lot. Catat pergeseran di `layout.js` sebagai komentar satu baris.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 8: Rumah, ruangan, dan dunia

**Files:**
- Create: `arena/world/houses.js`, `arena/world/world.js`, `data/rooms.json`, `tests/world-houses.test.cjs`

**Interfaces:**
- Consumes: `ArenaRng.createRng`, `ArenaGeom.orientedBox`, `ArenaGeom.polygonArea`, `ArenaGeom.pointInPolygon`, layout dari Task 7.
- Produces (`ArenaHouses`): `buildHouse(lot, rng, roads) -> House | null`, dengan `House = {lotId, rooms: [{id, type, poly}], walls: Segment[], doors: [{id, a, b, rooms: [id|'outside', id|'outside']}], containers: [{roomId, kind, pos}]}`. Mengembalikan `null` untuk lot di bawah 9 unit².
- Produces (`ArenaWorld`): `buildWorld(layout, seed) -> {houses: House[], segments: Segment[], bounds}`. `segments` berisi semua dinding, pintu (`open: false` di awal), dan jendela.
- Data `data/rooms.json`: `{types: {ruang_depan: {weight, containers: [...]}, kamar: {...}, dapur: {...}, toko: {...}}, src: 'struktur tipe ruangan dari media/lua/server/Items/ProceduralDistributions.lua (dibaca, diketik ulang)'}`.

Aturan pasti (nilai bisa diubah, tes tidak bergantung pada nilai ini):
- Sumbu panjang dibagi menjadi `n = clamp(floor(L / 5), 1, 3)` ruangan.
- Pintu depan: di dinding luar yang menghadap jalan terdekat, lebar 1.0, di ruangan pertama.
- Dinding sekat antar ruangan memakai satu pintu di tengah, lebar 1.0.
- Jendela: dinding luar selain sisi pintu, setiap 1.5 unit. Jendela ikut memblokir gerak. Tidak ada pemanjatan di v1.
- Ketebalan dinding 0.2, tetapi tabrakan memakai garis tengah dengan radius 0.1.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('every room reachable from front door', () => { /* 200 lot dari layout nyata, seed 1: BFS antar ruangan dari ruang depan mencapai semua */ });
test('door count >= rooms', () => { /* doors.length >= rooms.length (pintu luar + sekat) */ });
test('doors lie on their wall and are 1.0 wide', () => { /* jarak titik tengah pintu ke dinding < 1e-6, panjang 1.0 */ });
test('containers inside their room', () => { /* pointInPolygon(container.pos, room.poly) */ });
test('reproducible for same seed', () => { /* buildWorld(layout, 1) deepStrictEqual buildWorld(layout, 1) */ });
test('buildWorld under 500 ms', () => { /* ukur buildWorld untuk seluruh layout */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi `buildHouse` dan `buildWorld`** sesuai aturan di atas. Ruangan dipilih dari `rooms.json` dengan bobot dan RNG.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 9: Aksi berwaktu

**Files:**
- Create: `arena/core/actions.js`, `data/actions.json`, `tests/core-actions.test.cjs`

**Interfaces:**
- Produces (`ArenaActions`): `createActionQueue() -> Q`, dengan `Q.start(action: {id, duration, onComplete, onCancel?}) -> boolean` (false jika ada aksi aktif), `Q.tick(dt) -> {progress: number | null}`, `Q.cancel(reason: string) -> boolean`, dan getter `Q.active`.
- Data `data/actions.json`: `{eat: {duration: 1.4}, drink: {duration: 1.0}, bandage: {duration: 2.3}, barricade: {duration: 4.0}, search: {duration: 1.5}, open_door: {duration: 0.5}, pick: {duration: 0.6}, rest: {duration: 30}, push: {duration: 0.4}}`. Nilai eat, drink, dan bandage sama dengan game sekarang. Sisanya `"tuned": true`.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('start rejects while active', () => { /* start true, start lagi false */ });
test('tick completes once', () => { /* duration 1.0: tick(0.4) progress 0.4; tick(0.7) onComplete dipanggil 1 kali; tick lagi tidak memanggil lagi */ });
test('cancel calls onCancel, not onComplete', () => { /* cancel('moved') -> onCancel('moved'), onComplete 0 kali, progress null */ });
test('review 3: consumption only in onComplete', () => {
  // inventaris palsu: start eat, cancel sebelum selesai -> jumlah tidak berubah;
  // start eat lagi dan selesaikan -> jumlah berkurang 1
});
test('spam clicks do not stack', () => { /* 20 start berturut-turut: hanya satu aksi aktif */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi.** Satu slot aksi. `tick` mengurangi sisa waktu. Ketika sisa waktu habis, panggil `onComplete` sebelum mengosongkan slot.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 10: Inventaris, resep, loot, dan misi

**Files:**
- Create: `arena/core/inventory.js`, `arena/core/recipes.js`, `arena/core/loot.js`, `arena/core/missions.js`, `data/items.json`, `data/recipes.json`, `data/loot.json`, `tests/core-inventory.test.cjs`

**Interfaces:**
- Produces (`ArenaInventory`): `createInventory({maxWeight, items}) -> Inv` (`items` memetakan id ke `{weight}`), `addItem(inv, id, qty = 1) -> boolean`, `removeItem(inv, id, qty = 1) -> boolean`, `countItem(inv, id) -> number`, `totalWeight(inv) -> number`. Keduanya atomik: gagal tidak mengubah apa pun.
- Produces (`ArenaRecipes`): `craft(recipe, inv) -> {ok: boolean, reason?: string}`. Urutannya: cek bahan, kurangi bahan, tambah hasil. Jika tambah hasil gagal karena bobot, bahan dikembalikan (rollback).
- Produces (`ArenaLoot`): `rollLoot(table: {entries: [{id, weight, min, max}]}, rng) -> [{id, qty}]`.
- Produces (`ArenaMissions`): `createMissions() -> M`, `M.current() -> {id, text}`, `M.update({inv, atShelter}) -> void`. Tiga langkah berurutan: `ambil_air` (inv punya `air` minimal 1), `cari_bekal` (inv punya `bekal` dan `kunci_sedan`), `kembali_pos` (`atShelter` true). Setelah langkah terakhir, `current()` mengembalikan `null`.
- Data: `items.json` berisi `bekal` (0.4), `air` (0.5), `perban` (0.1), `papan` (2.0), `paku` (0.02), `palu` (1.0), `kunci_sedan` (0.05), `kaos` (0.2), masing-masing dengan `name` dan `kind`. `recipes.json`: `perban_dari_kaos` dengan bahan `kaos: 1` dan hasil `perban: 2`. `loot.json`: tabel `dapur`, `kamar`, `toko`, `gudang`, masing-masing dengan `entries`, dan `src` berisi nama file sumber saja.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('addItem over max weight fails and changes nothing', () => {});
test('removeItem more than owned fails and changes nothing', () => {});
test('craft fails without ingredient and removes nothing', () => {});
test('craft rolls back when result exceeds weight', () => { /* bahan tetap ada */ });
test('craft success: kaos 1 -> perban 2', () => {});
test('rollLoot deterministic per seed and qty within min..max', () => {});
test('rollLoot on empty table returns []', () => {});
test('missions advance in order and cannot skip', () => { /* hanya air: current cari_bekal; kembali_pos butuh atShelter */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi modul dan isi data JSON**
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 11: Stat bertahan hidup

**Files:**
- Create: `arena/core/stats.js`, `data/stats.json`, `tests/core-stats.test.cjs`

**Interfaces:**
- Produces (`ArenaStats`): `createStats(config) -> S`, dengan `S = {hunger, thirst, fatigue, health, stamina, bleeding, dead}`. `bleeding` adalah sisa detik. `tickStats(S, dt, ctx: {running, sneaking, resting, walking}) -> S` (mengubah S dan mengembalikannya). `eat(S, food: {hunger}) -> S`, `drink(S, drink: {thirst}) -> S`, `bandage(S) -> S`, `hit(S, damage, bleedSeconds) -> S`. Semua nilai dibatasi 0 sampai 100, kecuali `bleeding` yang minimal 0.
- Data `stats.json`: `max: 100`. Lapar habis dalam 6 jam (`hungerPerSec: 100/21600`). Haus habis dalam 4 jam (`thirstPerSec: 100/14400`). Lelah habis dalam 16 jam (`fatiguePerSec: 100/57600`). Stamina: `drainRun: 25`, `recoverWalk: 15`, `recoverRest: 30`. Kesehatan pulih `0.2`/detik hanya saat istirahat dan lapar serta haus di atas 0. Pendarahan `0.5`/detik. Kecepatan `walk: 1.4`, `run: 3.2`, `sneak: 0.8`. Radius bunyi `walk: 3`, `run: 8`, `sneak: 1`, `call: 20`. Semua nilai ini `"tuned": true`.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('hunger reaches 0 after 6 hours and never negative', () => { /* tickStats 21600 detik dalam langkah 60 */ });
test('review 4: eating at full clamps to 100', () => { /* eat(hunger 100, {hunger: 35}).hunger === 100 */ });
test('review 4: health 0 means dead and stays dead', () => { /* hit damage 200 -> dead true; eat setelah itu tetap dead */ });
test('bleeding costs health per second; bandage stops it', () => {});
test('stamina drains when running, recovers when walking, stays 0..100', () => {});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi.** `tickStats` mengurangi `bleeding` dengan `dt`, dan mengurangi `health` sebesar `0.5 * dt` selama masih berdarah.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 12: Terinfeksi (AI)

**Files:**
- Create: `arena/core/infected.js`, `tests/core-infected.test.cjs`
- Modify: `data/stats.json` (tambah bagian `infected`)

**Interfaces:**
- Consumes: `ArenaGeom.segmentsIntersect`, `ArenaCollide.moveAndSlide`.
- Produces (`ArenaInfected`): `createInfected(id, pos) -> I`, dengan `I = {id, pos, facing, state: 'wander'|'alert'|'chase', lostTimer, cooldown, alertPos, attackReady}`. `updateInfected(I, dt, ctx: {player: {pos, noise, hidden}, segments, rng, config}) -> I`.
- Konfigurasi `infected` di `stats.json`: `sightRange: 10`, `sightHalfAngleDeg: 60`, `speed: 1.0`, `loseAfter: 6`, `alertFor: 4`, `attackRange: 1.0`, `attackCooldown: 1.2`, `damage: 8`, `bleedSeconds: 15`. Semua `"tuned": true`.

Aturan: pemain terlihat jika berada dalam jarak dan sudut pandang, tidak `hidden`, dan garis pandang tidak bersilangan dengan segmen tertutup. Jika tidak terlihat tetapi `noise` lebih besar dari jarak, masuk `alert` menuju `alertPos`. `chase` bergerak menuju pemain dengan `moveAndSlide`. Setelah `loseAfter` detik tanpa melihat pemain, kembali ke `wander`. `attackReady` menjadi true sekali per `attackCooldown` saat pemain dalam jarak serang.

- [ ] **Step 1: Tulis tes (gagal dulu)**

```js
test('sees player in cone with clear line', () => { /* state chase */ });
test('does not see through closed wall', () => { /* state tetap wander */ });
test('outside cone is not seen', () => { /* di belakang: tidak chase */ });
test('hears noise and goes to alert', () => { /* noise 8, jarak 6: state alert, alertPos = pos pemain */ });
test('loses track after loseAfter seconds', () => { /* hidden true, tick 6 detik: wander */ });
test('attackReady once per cooldown', () => { /* dalam jarak serang: true sekali, lalu false sampai 1.2 detik */ });
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi.** Gunakan `rng` hanya untuk arah berkeliaran.
- [ ] **Step 4: Jalankan tes, harus lulus**

## Task 13: Aset CC0

**Files:**
- Create: `assets/vfx/*.png` (salinan sheet terpilih), `assets/props/*` jika ada paket gratis yang cocok, `docs/superpowers/plans/assets-provenance.md`

**Interfaces:** none (berkas aset dipakai di Task 14).

- [ ] **Step 1: Verifikasi lisensi PVFX Foundry**

Halaman `https://nerijs.itch.io/pvfx-foundry` sudah dibaca pada 2026-12-03. Teksnya menyebut lisensi CC0 1.0 dan kredit "appreciated" (tidak wajib). Catat di provenance.

- [ ] **Step 2: Unduh paket VFX dengan izin yang sudah ada**

Pengguna sudah meminta pengambilan aset dari halaman ini. Sebelum mengunduh, sebutkan nama berkas, sumber, dan ukuran di pesan: `PVFX-Foundry-1.3.0.zip`, 39 MB, dari `nerijs.itch.io/pvfx-foundry`. Unduh ke folder baru kosong di scratchpad. Ekstrak ke folder baru kosong lain. Jangan jalankan skrip dari arsip.

- [ ] **Step 3: Salin sheet yang dipakai**

Ambil sheet untuk darah, percikan, debu, jejak langkah, prompt interaksi, dan sinar loot. Nama sheet di pack belum saya verifikasi. Cocokkan dengan `pack.json` di arsip sebelum menyalin. Salin ke `assets/vfx/`.

- [ ] **Step 4: Cari paket 3D gratis**

Cari di tag zombie dan survival paket gratis dengan lisensi CC0 atau tanpa kewajiban kredit untuk manusia, zombie, dan gedung. Periksa lisensi di halaman paket sebelum mengunduh. Paket berbayar tidak diunduh. Jika tidak ada yang cocok, catat di provenance bahwa model dibuat dari kode (kotak, silinder, dan tekstur piksel).

- [ ] **Step 5: Tulis provenance**

Untuk tiap berkas: sumber URL, lisensi, tanggal diperiksa, dan nama berkas. Provenance hanya untuk pengecekan internal. Tidak ada kredit di game.

## Task 14: Render 3D dan HUD

**Files:**
- Create: `arena/render/scene.js`, `arena/render/hud.js`, `tests/render-hud.test.cjs`
- Modify: `index.html` (hapus `<button id="seat">` dan biarkan id lain), `style.css` (hanya selector arena)

**Interfaces:**
- Consumes: `World` dari Task 8, `THREE` (global dari `three.min.js`).
- Produces (`ArenaRender`): `createRenderer(canvas, world) -> R`, dengan `R.frame(view, dt)`, `R.setZoom(z)`, `R.resize()`, `R.dispose()`. `view = {player: {x, y, facing}, infected: [{id, x, y, state}], insideLotId: number | null, night: boolean, rain: boolean}`.
- Produces (`ArenaHud`): `formatStats(S, objective: {distanceMeters}) -> string` (pure, diuji), dan `createHud(doc) -> H`. `H` memiliki `vitals(S)`, `message(text)`, `progress(p | null)`, `bag(inv)`, `clock(text)`, `weather(text)`. `formatStats` menghasilkan `Haus 70% · Lapar 12% · Tujuan 34 m`.

Langkah:
- [ ] **Step 1: Tulis tes `formatStats` (gagal dulu)**
- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi `formatStats` dan `createHud`.** Bind ke id yang sudah ada di `index.html`: `#watch`, `#weather`, `#message`, `#progress`, `#contents`, `#supplies`, `#life`, `#lifeN`, `#breath`, `#breathN`, `#stats`. Teks yang diisi JavaScript tidak menyertakan HTML mentah. Istilah zombie di antarmuka: "terinfeksi".
- [ ] **Step 4: Jalankan tes, harus lulus**
- [ ] **Step 5: Implementasi `createRenderer`.** Kamera `THREE.OrthographicCamera` isometrik. Canvas memakai sepertiga ukuran layar, `renderer.setPixelRatio(1)`, `imageRendering = 'pixelated'`. Jalan dan lot dirender sebagai mesh datar, dinding sebagai kotak, pintu dan jendela dengan warna berbeda. Atap setiap lot disembunyikan saat `insideLotId` sama dengan id lot itu. Malam: warna ambient diturunkan. Hujan: saturasi diturunkan, tanpa partikel di v1.
- [ ] **Step 6: Cek di browser**

Buka arena dari Atlas. Expected: scene tampil, tidak ada error WebGL di konsol. Catat `THREE.REVISION`. Simpan screenshot ke scratchpad, lalu periksa dengan `Read`.

## Task 15: Input, game, simpanan, loader, dan pembersihan

**Files:**
- Create: `arena/core/save.js`, `arena/input.js`, `arena/game.js`, `tests/core-save.test.cjs`
- Modify: `app.js` (hanya daftar di `loadArea`, kunci di `hasLocalSession`)
- Delete (`git rm`): `tiles.js`, `blocks.js`, `actors.js`, `street.js`, `refuge.js`, `sedan.js`, `navigation.js`, `touch.js`, `game.js`

**Interfaces:**
- Produces (`ArenaSave`): `SAVE_KEY = 'nusa.pz.v1'`, `serialize(state) -> string`, `parseSave(text) -> {ok: true, state} | {ok: false, reason: string}`. Teks yang rusak atau null menghasilkan `ok: false`.
- Produces (`gameWorld`, global, dari `arena/game.js`): `start(spawnKey)`, `stop()`, `hasSave() -> boolean`, `weather(rain: boolean, night: boolean)`. `spawnKey` adalah `north`, `south`, `asia`, atau `sunia`.
- `loadArea` di `app.js` memuat, dalam urutan: `braga.js`, `district.js`, `three.min.js`, lalu `arena/core/rng.js`, `geom.js`, `collide.js`, `grid.js`, `actions.js`, `inventory.js`, `recipes.js`, `loot.js`, `missions.js`, `stats.js`, `infected.js`, `save.js`, `arena/world/layout.js`, `houses.js`, `world.js`, `arena/render/scene.js`, `hud.js`, `arena/input.js`, `arena/game.js`.
- `game.js` mengambil data dengan `fetch('data/*.json')` sebelum `start` selesai.

Langkah:
- [ ] **Step 1: Tulis tes `save` (gagal dulu)**

```js
test('serialize then parse roundtrips', () => {});
test('review 5: corrupt text gives ok false', () => { /* parseSave('{rusak') -> ok false */ });
test('review 5: null or empty gives ok false', () => {});
```

- [ ] **Step 2: Jalankan tes, pastikan gagal**
- [ ] **Step 3: Implementasi `save.js`**
- [ ] **Step 4: Jalankan tes, harus lulus**
- [ ] **Step 5: Implementasi `arena/input.js` dan `arena/game.js`.** Loop memakai `requestAnimationFrame`, `dt` dibatasi 0.05 detik. Urutan per frame: input, gerak dengan `moveAndSlide`, aksi, stat, terinfeksi, render, HUD. Tombol: panah dan WASD untuk gerak, Shift lari, C mengendap, Q teriak, E interaksi, I ransel. Ketuk tanah membuat jalur dengan `findPath`. Ketuk objek berjalan ke objek lalu memulai interaksi. Tombol `#pack`, `#journal`, `#nearer`, `#farther`, `#eat`, `#drink`, `#dress`, `#rest`, `#build`, `#unbuild`, `#closeBag`, `#use`, `#push`, `#more`, `#quiet`, `#run`, `#call`, dan tombol arah `data-key` punya perilaku nyata. Istirahat hanya bisa di Pos Braga (dalam 2 unit dari `shelter`), jika tidak, tampilkan pesan.
- [ ] **Step 6: Terapkan perubahan `app.js`**

Ganti daftar di `loadArea` dan kunci di `hasLocalSession` menjadi `nusa.pz.v1`. Tidak ada baris lain di `app.js` yang berubah. `git diff app.js` harus menunjukkan hanya dua baris itu.

- [ ] **Step 7: Hapus berkas arena lama**

Run: `git rm tiles.js blocks.js actors.js street.js refuge.js sedan.js navigation.js touch.js game.js`. `braga.js`, `district.js`, dan `three.min.js` tetap.

- [ ] **Step 8: Uji di browser**

Buka Atlas, masuk arena dari setiap titik spawn, uji gerak, interaksi, dan `#back`. Expected: tidak ada error konsol, data dimuat, dan simpanan rusak (`localStorage['nusa.pz.v1'] = '{rusak'`) menampilkan "Data simpanan rusak, mulai baru." lalu game tetap jalan.

## Task 16: Verifikasi akhir (T8)

**Files:**
- Modify: `docs/superpowers/plans/verification-log.md`

**Interfaces:** none.

- [ ] **Step 1: Semua tes lulus**

Run: `node --test "tests/**/*.test.cjs"`. Expected: semua PASS, jumlah tes dicatat.

- [ ] **Step 2: Klik semua kontrol di browser (R-35)**

Uji dan catat hasil per elemen: Atlas (`#province`, `#city`, `#spawn`, `#search`, `#plus`, `#minus`, `#home`, `#locate`, `#enter`, sumber peta), arena (`#back`, `#pack`, `#journal`, `#nearer`, `#farther`, `#eat`, `#drink`, `#dress`, `#rest`, `#build`, `#unbuild`, `#closeBag`, `#use`, `#push`, `#more`, `#quiet`, `#run`, `#call`, empat tombol panah), tap tanah, tap wadah, dan tombol keyboard (WASD, E, I, C, Q, Shift).

- [ ] **Step 3: Uji lima tinjauan**

Ulangi kasus Review Focus 1 sampai 5, catat hasilnya.

- [ ] **Step 4: Uji layar sempit**

Browser pada 375 x 812: tidak ada overflow horizontal, target sentuh minimal 44 px (R-03).

- [ ] **Step 5: Ukur performa**

Catat waktu frame selama 30 detik di Chrome. Target 60 fps.

- [ ] **Step 6: Cek Atlas**

Run: `node --test "tests/**/*.test.cjs"` (termasuk `atlas-lock`), dan `git diff main -- atlas.js map.js regions.js places.js leaflet.js leaflet.css` harus kosong.

- [ ] **Step 7: Cek tidak ada salinan PZ**

Periksa `git status` dan daftar berkas baru. Setiap nilai yang berasal dari PZ punya kolom `src` berisi nama berkas saja. Setiap nilai yang disetel sendiri punya `"tuned": true`.

- [ ] **Step 8: Laporan akhir**

Tulis di `verification-log.md`: apa yang lulus, apa yang tidak, dan deviasi dari spec. Deviasi yang wajib dilaporkan: gerak dan AI tidak 1:1, nilai `tuned`, cakupan aset, teks Atlas yang kurang tepat, dan server di 4188 perlu di-restart.

---

## Self-Review (dicatat di sini)

- **Cakupan spec:** G1 Atlas ada di Task 1, 3, 16. G2 gedung ada di Task 7, 8, 10. G3 gerak, aksi, dan bertahan hidup ada di Task 5, 6, 9, 11, 15. G4 terinfeksi ada di Task 12, 15. G5 keyboard dan sentuh ada di Task 15. Batasan: Atlas di Task 1, server di Task 2, three.min.js di Task 14, aset di Task 13, cabang dan tanpa commit di Task 1, kunci dan interval di Task 15, skala render di Task 14. Tahap T0 sampai T8 dipetakan ke Task 1 sampai 16.
- **Tipe dan nama:** `moveAndSlide`, `pushOutOfSegments`, `findPath`, `nearestWalkable`, `buildLayout`, `buildHouse`, `buildWorld`, `createActionQueue`, `tickStats`, `updateInfected`, `formatStats`, `serialize`, dan `parseSave` dipakai dengan nama dan argumen yang sama di tiap task. Segmen memakai `{a, b, kind, open}` di semua modul.
- **Review Focus:** lima kasus punya tes di task pemilik (6, 5, 9, 11, 15).
- **Proporsi:** rencana ini sekitar dua kali panjang spec. Tiap langkah menentukan satu hal yang bisa dikerjakan. Nilai ditulis di data JSON, bukan di rencana.
