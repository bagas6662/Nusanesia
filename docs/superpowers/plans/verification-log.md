# Verification log: Nusanésia rebuild (pz-rebuild)

Rencana: docs/superpowers/plans/2026-12-03-nusanesia-pz-rebuild.md
Ledger eksekusi: .superpowers/sdd/2026-12-03-nusanesia-pz-rebuild/progress.md (git-ignored)

## Task 1: Kunci Atlas dan cabang kerja

- Cabang `pz-rebuild` dibuat dari `main` (4097c43). Sebelum baseline ditulis, `git diff main -- atlas.js map.js regions.js places.js leaflet.js leaflet.css` kosong.
- Tes RED: `atlas-lock.test.cjs` gagal dengan MODULE_NOT_FOUND sebelum `tools/hash-atlas.cjs` ada. Log: `.superpowers/sdd/2026-12-03-nusanesia-pz-rebuild/task-1-red.log`.
- Baseline `tests/atlas-baseline.json` ditulis dari enam berkas Atlas (SHA-256).
- Tes GREEN: `atlas-lock` PASS. Log: `task-1-green.log`.
- Tidak ada commit.

## Task 3: Verifikasi Atlas awal (baseline, sebelum perubahan arena)

Dijalankan di server port 4190 dengan kode arena lama (belum diganti). Hasil per elemen:

- `#search`: ketik "Tangerang" menampilkan tiga hasil. Klik "Kota Tangerang" mengubah provinsi ke Banten (36) dan kota ke Kota Tangerang. Tombol masuk nonaktif dengan teks "Belum dapat dimainkan", sesuai perilaku lama.
- `#province` dan `#city`: diset ke Jawa Barat dan Kota Bandung. Tombol masuk aktif dengan teks "Masuk kawasan →".
- `#spawn`: diset ke Braga Selatan, lalu kembali ke Braga Utara.
- `#enter`: arena tampil (`#atlas` tersembunyi, `#game` tampil). Cuaca "Hujan · 30.6 °C" dari data nyata, jam tampil.
- `#back` ("Atlas ↗"): kembali ke Atlas. Tombol masuk berubah menjadi "Lanjutkan di Braga →" karena ada simpanan lama (`nusa.braga.v1`). Setelah rebuild, kunci berganti ke `nusa.pz.v1`, sehingga label ini juga berubah.
- `#plus` dan `#minus`: zoom Leaflet 8.5 menjadi 9.5, lalu kembali ke 8.5.
- `#home` dan `#locate`: diklik, tanpa error.
- Konsol: hanya peringatan deprecation three.js (`build/three.js`). Tidak ada error.

## Task 14 dan 15: render, HUD, input, simpanan, loader (cek browser, 2026-12-03)

Diuji di server port 4190 dengan kode baru. Konsol: hanya peringatan deprecation three.js (`build/three.js`). Tidak ada error WebGL atau JavaScript.

- Arena dimuat dari Atlas (`#enter` atau "Lanjutkan di Braga"). Semua modul `Arena*` tersedia. `THREE.REVISION` = 160.
- Render: scene tampil dengan jalan, dinding, jendela, dan atap. Pemain terlihat. Tidak ada ikon emoji di HUD.
- HUD: "Haus 100% · Lapar 100% · Tujuan 34 m", Kondisi 100, Stamina 100, catatan misi tampil.
- Ketuk tanah: jalan dimulai. "Tujuan" turun dari 34 ke 26 m dalam sekitar 6 detik (sekitar 1,3 m/s).
- Ransel (`#pack`): panel terbuka dengan isi awal (Bekal × 0, Air × 0, Perban × 0, Luka stabil) dan perkakas (Papan × 0, Paku × 0). `#closeBag` belum diuji.
- Catatan (`#journal`): menyembunyikan dan menampilkan `.task`, `aria-expanded` ikut berubah.
- Aksi (`#more`): membuka dan menutup daftar aksi tambahan. `aria-expanded` ikut berubah.
- Interaksi (`#use`) tanpa objek di dekat: pesan "Tidak ada yang bisa diinteraksi di dekat sini."
- Istirahat (`#rest`) jauh dari Pos Braga: pesan "Istirahat hanya bisa di Pos Braga."
- Zoom (`#nearer`): diklik. Perubahan zoom tidak diukur.
- Simpanan rusak: `localStorage['nusa.pz.v1'] = '{rusak'`, lalu masuk arena. Pesan "Data simpanan rusak, mulai baru." tampil, dan game tetap berjalan. Lihat juga ruling di ledger tentang simpanan yang ditulis ulang saat autosave.
- Kembali ke Atlas (`#back`): game berhenti dan menyimpan. Tombol masuk berubah menjadi "Lanjutkan di Braga →", dan simpanan dibaca dengan benar.
- Spawn: hanya Braga Utara yang diuji langsung di browser. Braga Selatan, Jalan Asia Afrika, dan Jalan Suniaraja belum diklik. Koordinatnya dicek di tes layout (di luar lot).

Belum diuji langsung di browser: Makan, Minum, Balut, Dorong, Teriak, Mengendap, Lari, buka dan tutup pintu, cari wadah, pasang dan lepas papan, mengisi air di depot, dan penyelesaian misi. Logikanya dicakup tes unit, tetapi jalur interaksi ini belum dijalankan di browser.

Performa:
- Frame rate tidak bisa diukur di browser pane. Pada halaman Atlas tanpa arena pun hasilnya sekitar 1 fps, karena pane tidak terlihat dan rAF dibatasi.
- Estimasi biaya JS per frame di Node dengan 15.682 segmen: 84 ms sebelum indeks spasial, sekitar 1,4 ms sesudahnya (`arena/core/spatial.js`).

## Task 16: verifikasi akhir

- Tes: `node --test "tests/**/*.test.cjs"` lulus, 83 dari 83 (termasuk `atlas-lock`).
- Atlas: `git diff main -- atlas.js map.js regions.js places.js leaflet.js leaflet.css` kosong. Atlas tampil dan berperilaku seperti baseline (Task 3).
- Tombol arena di browser (desktop): Interaksi, Dorong, Teriak, Mengendap, Lari, Ransel, Tutup inventaris, Catatan, Aksi, zoom, Makan, Minum, Balut luka, Pasang papan, Lepas papan, Istirahat. Setiap tombol memberi aksi atau pesan yang jelas. Tidak ada tombol mati.
- Tombol keyboard: I (ransel) dan C (mengendap) bekerja. Q (teriak) memunculkan "Kamu berteriak.". E (interaksi) mengembalikan pesan yang benar. Shift belum terkonfirmasi: alat uji tidak mengirim kode Shift yang sama dengan browser. Tombol panah dan WASD tidak diuji langsung. Ketuk tanah berjalan (34 m ke 26 m dalam sekitar 6 detik).
- Serangan terinfeksi: setelah Teriak, terinfeksi mendatangi pemain dan menyerang ("Kamu terluka."). Serangan sampai ke HUD.
- Tap wadah dan pintu, pasang dan lepas papan dengan bahan, minum dan makan dengan bahan, dan penyelesaian misi: belum diuji di browser. Logikanya diuji di tes unit.
- Layar 375 x 812: tidak ada overflow horizontal (scrollWidth 375). Semua tombol arena terlihat berukuran minimal 44 x 44 px.
- Performa: frame rate tidak bisa diukur di browser pane (lihat catatan Task 14 dan 15). Estimasi JS per frame di Node: 1,4 ms dengan indeks spasial, dari 84 ms tanpa indeks.
- Konsol: tidak ada error sepanjang sesi. Hanya peringatan deprecation three.js.
- Kasus tinjauan: 1 (tap tujuan tak terjangkau) terlihat di browser ("Tidak ada jalan ke sana."). 2, 3, 4 diuji di tes unit. 5 (simpanan rusak) terlihat di browser.
- Pemeriksaan salinan PZ: `data/*.json` memakai `"tuned": true` untuk nilai sendiri. `src` hanya berisi nama berkas atau keterangan singkat. Tidak ada file dari folder PZ yang disalin. Aset tidak diunduh (Task 13 terblokir).

## Deviasi dan keterbatasan (wajib dilaporkan)

- Gerak, kecepatan, dan AI zombie tidak 1:1 dengan PZ. Logika itu ada di kode Java terkompilasi (`zombie/*.class`) yang tidak dibaca. Nilai yang dipakai disetel sendiri dan diberi `"tuned": true`.
- Aset visual belum memakai aset itch. PVFX Foundry tidak tersimpan di disk, dan tidak ada paket 3D CC0 yang diverifikasi. Renderer memakai warna datar dan kotak. Gaya "3D pixel art" belum tercapai.
- Teks Atlas `Braga · Jalan dan bangunan mengikuti peta kawasan.` tidak diubah. Setelah gedung dibuat ulang, teks itu kurang tepat.
- Server di port 4188 yang sudah berjalan sebelumnya perlu di-restart agar subfolder `arena/`, `data/`, dan `assets/` bisa dilayani.
- Tabel ruang dan loot disusun sendiri. Nama tabel mengacu ke `ProceduralDistributions.lua`, tetapi strukturnya belum dicocokkan baris per baris.
- Barikade hanya untuk pintu. Jendela sudah memblokir gerak.
- Infected tidak disimpan. Mereka muncul ulang setiap game dimulai.
- Audio, kendaraan, pertanian, memancing, berkemah, dan multipemain belum ada. Itu v2.
- Tidak ada commit. Semua perubahan ada di cabang `pz-rebuild` sebagai berkas yang belum di-commit, dan `git rm` sudah men-stage penghapusan berkas arena lama.
