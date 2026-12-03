# Nusanésia: Rebuild dengan Aturan Project Zomboid

- Tanggal: 2026-12-03
- Status: draf, menunggu persetujuan. Belum ada kode yang diubah.
- Cabang kerja: `pz-rebuild` (dibuat dari `main` saat implementasi dimulai)
- Sumber data (hanya dibaca): `D:\PROJECT ZOMBIE\Project.Zomboid.v41.20\Project.Zomboid.v41.20`

## 1. Tujuan dan alasan

Arena Jalan Braga di Nusanésia dibuat ulang dengan aturan Project Zomboid (PZ) untuk gedung, avatar, gerak, interaksi, dan bertahan hidup. Atlas (peta Indonesia dan pilihan lokasi awal) tetap sama. Visual memakai 3D pixel art dengan aset itch.io, tanpa mencantumkan kredit.

"1:1 untuk semuanya" tidak bisa dicapai secara literal. Gerak dan AI PZ ada di kode Java terkompilasi, dan tidak ada nilai kecepatan yang bisa dibaca. Bagian 7 memisahkan yang bisa 1:1 dari yang hanya mirip.

## 2. Tujuan

- Atlas berjalan persis seperti sekarang.
- Arena dibuat ulang dengan gedung yang punya ruangan, pintu, jendela, wadah, dan loot.
- Gerak, aksi berwaktu, dan bertahan hidup memakai nilai dari PZ yang bisa dibaca.
- Terinfeksi (zombie) punya penglihatan, pendengaran, mengejar, dan menyerang.
- Berjalan di browser, dengan keyboard dan sentuhan.

## 3. Bukan tujuan (v1)

- Memakai file apa pun dari folder PZ: tekstur, model, animasi, suara, musik, `media/maps`, atau `zombie/*.class`.
- Mendekompilasi kode Java PZ.
- Multipemain.
- Kendaraan, pertanian, memancing, berkemah, dan bangunan bertahap. Masuk v2.
- Audio. Belum ada sumber CC0 yang dipilih.

## 4. Batasan

- **Atlas dikunci.** `atlas.js`, `map.js`, `regions.js`, `places.js`, `leaflet.js`, dan `leaflet.css` harus identik sebelum dan sesudah (SHA-256). `index.html` dan `app.js` berisi kode Atlas dan arena. Di sana hanya bagian Atlas yang tidak boleh berubah, dan ini diuji dengan diff.
- **`server.cjs` harus diubah.** Sekarang server menolak path yang berisi subfolder (`name !== path.basename(name)`). Server harus melayani `arena/`, `data/`, dan `assets/`, tetapi tetap menolak path yang keluar dari folder proyek. MIME ditambah untuk `.png`, `.glb`, `.json`, `.ogg`, dan `.wav`. `Main di Wi-Fi.cmd` tetap jalan.
- **Three.js.** v1 memakai `three.min.js` yang sudah ada.
- **Aset.** Hanya CC0 atau lisensi yang tidak mewajibkan kredit. Paket CC BY tidak dipakai kecuali kamu setuju. Paket berbayar tidak dibeli tanpa persetujuanmu.
- **Git.** Kerja di cabang `pz-rebuild`. Tidak ada commit sampai kamu minta.

## 5. Pendekatan yang dipertimbangkan

**A. Port data dan aturan (direkomendasikan).** Nilai dan logika dibaca dari `media/scripts` (teks) dan `media/lua` (aksi berwaktu, profesi, trait, distribusi loot). Semuanya ditulis ulang dengan nama dan skema kita. Gerak dan AI ditulis sendiri.

**B. Dekompilasi `zombie/*.class`.** Paling dekat dengan "1:1 semuanya", tetapi hasilnya sulit dibaca, memakan banyak waktu, dan menyalin ekspresi kode PZ. Tidak direkomendasikan.

**C. Pakai aset dan peta PZ langsung.** Visualnya langsung sama, tetapi bertentangan dengan rencana aset itch. Syarat PZ juga membatasi pemakaian aset untuk karya non-komersial yang mempromosikan PZ, dengan teks atribusi TIS yang wajib dicantumkan. Tidak direkomendasikan.

## 6. Keputusan yang saya ambil

1. **Atlas** = `atlas.js`, `map.js`, `regions.js`, `places.js`, `leaflet.*`, dan bagian Atlas di `index.html` dan `app.js`. Dikunci. Alasan: ini yang kamu sebut peta.
2. **Arena** = `braga.js`, `district.js`, `tiles.js`, `blocks.js`, `street.js`, `actors.js`, `refuge.js`, `sedan.js`, `navigation.js`, `touch.js`, `game.js`, dan bagian arena di `index.html`, `app.js`, serta `style.css`. Dibuat ulang. Alasan: daftar loader di `app.js` memuat file-file ini khusus untuk arena.
3. **Jalur jalan** dari `braga.js` dan `district.js` dipakai sebagai acuan. Posisi kavling gedung dari data yang sama tetap dipakai, tetapi isi gedungnya dibuat ulang. Jalan di `district.js` dirender sebagai latar jauh tanpa gedung. Alasan: Atlas tetap menunjuk ke tempat yang sama. (Lihat pertanyaan 1.)
4. **Nama dan titik spawn** tetap: Braga Utara, Braga Selatan, Jalan Asia Afrika, Jalan Suniaraja, Pos Braga, Toko Braga, dan depot Jalan Braga.
5. **Misi awal tetap.** Ambil air di depot, cari bekal dan kunci sedan di Toko Braga, lalu kembali ke Pos Braga. Kunci sedan tetap sebagai item misi tanpa fungsi sampai v2.
6. **Pos Braga** tetap jadi tempat aman dan tempat istirahat (`refuge.js`).
7. **Interior.** Saat pemain masuk gedung, atap disembunyikan. Alasan: di kamera isometrik, interior tertutup tidak terlihat.
8. **Ruangan dan loot.** Tipe ruangan dan bobot loot diambil dari `ProceduralDistributions.lua` dan `SuburbsDistributions.lua`. Geometri gedung dibuat sendiri, bukan dari peta PZ.
9. **Aksi berwaktu.** Setiap aksi punya durasi, syarat alat atau item, dan bisa dibatalkan saat pemain bergerak atau terkena serangan. Dasarnya sekitar 90 file `IS*Action*.lua` di `media/lua`.
10. **Barikade** memakai papan, paku, dan palu, mengikuti `ISBarricadeAction`. Ini sudah ada di game sekarang.
11. **Dorong terinfeksi** tetap ada sebagai aksi, seperti di game sekarang.
12. **Kecepatan gerak, tabrakan, dan AI.** Lua tidak memuat konstanta kecepatan jalan atau lari. Nilainya ditetapkan sendiri dan dicatat di `data/stats.json` sebagai "disetel sendiri".
13. **Nama stat.** Dari Lua atau script bila ada. Kalau tidak, disetel sendiri dan diberi tanda.
14. **Istilah.** Zombie disebut "terinfeksi" di antarmuka, seperti di game sekarang.
15. **Waktu dan cuaca.** Jam WIB dan cuaca real-time dari `app.js` tetap dipakai. Siang dan malam mengikuti jam itu. Waktu tidak dipercepat.
16. **Simpan.** Kunci `nusa.pz.v1`, disimpan saat keluar dan setiap 10 detik. Tidak ada migrasi dari `nusa.braga.v1`.
17. **Kamera dan gaya.** Isometrik ortografik seperti tampilan Braga sekarang. Render sekitar sepertiga resolusi layar dengan filter nearest. Antarmuka tetap berbahasa Indonesia.
18. **Model 3D.** Pakai model low-poly atau voxel CC0 bila ada. Kalau tidak ada, buat model sederhana dari kode: kotak, silinder, dan tekstur piksel.
19. **VFX.** PVFX Foundry 1.3 (CC0) untuk darah, percikan, debu, jejak langkah, prompt interaksi, dan sinar loot.
20. **Three.js** tetap `three.min.js` yang ada. **Audio** ditunda ke v2.

## 7. Yang 1:1 dan yang tidak

| Bagian | Sumber di folder PZ | Cara | Kecocokan |
|---|---|---|---|
| Nilai item dan makanan | `media/scripts` (teks) | Diketik ulang untuk subset v1 | Nilai 1:1 |
| Resep kerajinan | `scripts/recipes.txt`, `evolvedrecipes.txt`, `ISCraftAction` | Logika ditulis ulang, subset v1 | Logika 1:1 untuk subset |
| Aksi berwaktu | `IS*Action*.lua` (sekitar 90 file) | Aturan durasi, syarat, dan pembatalan di-port | 1:1 untuk aksi yang dipilih |
| Ruangan dan loot | `ProceduralDistributions.lua`, `SuburbsDistributions.lua` | Tipe ruangan dan bobot dipakai, gedung dibuat sendiri | Bobot 1:1, bangunan tidak |
| Profesi dan trait | file Lua (29 dan 38 file menyebutnya) | Nilai subset v1 | Nilai 1:1 untuk subset |
| Kecepatan gerak dan tabrakan | kode Java `zombie/*.class` | Ditulis sendiri dan disetel | Mirip, tidak 1:1 |
| AI terinfeksi | kode Java | Ditulis sendiri, sederhana | Mirip, tidak 1:1 |
| Peta dunia | `media/maps` (biner) | Tidak dipakai | Tidak berlaku |
| Visual, suara, musik | `textures`, `models_X`, `anims_X`, `sound`, `music` | Tidak dipakai, pakai aset itch | Tidak berlaku |

## 8. Gaya visual

Design Read: game survival isometrik untuk pemain yang mengenal PZ, dengan suasana Bandung yang hangat dan kusam. Dial: ENERGY 2, RHYTHM 2, MOTION 2.

- Satu aksen warna, merah, hanya untuk pendarahan dan bahaya.
- Tanpa grid latar dan tanpa emoji di HUD.
- Glow hanya untuk satu elemen: prompt interaksi.
- Kontras teks HUD minimal 4.5:1.
- Semua menu bisa dipakai dengan keyboard, dengan fokus yang terlihat.
- Referensi Witchbrook belum saya lihat. Lihat pertanyaan 2.

## 9. Data dan aturan

- Folder `data/`: `items.json`, `recipes.json`, `rooms.json`, `loot.json`, `stats.json`, `actions.json`.
- Nilai diketik ulang dengan nama kita sendiri. Tidak ada file PZ yang disalin ke repo.
- Setiap nilai yang berasal dari PZ diberi kolom `src` berisi nama file sumbernya. Teks aslinya tidak disalin.

## 10. Tahapan dan kriteria selesai

- **T0 Pagar.** Buat cabang `pz-rebuild`. Catat SHA-256 file Atlas. Ubah `server.cjs`. Selesai bila file Atlas identik, `arena/x.js` bisa dilayani, path `../` ditolak, dan `Main di Wi-Fi.cmd` tetap jalan.
- **T1 Atlas.** Pilihan provinsi, kota, spawn, dan tombol masuk sama seperti sekarang. Selesai bila tidak ada error konsol.
- **T2 Dunia.** Jalan dan gedung dibuat ulang, kamera isometrik, tabrakan dengan dinding dan pintu. Selesai bila pemain bisa mencapai tiap titik spawn tanpa menembus dinding.
- **T3 Gerak.** Ketuk untuk jalan, WASD atau panah, lari dengan stamina, dan kontrol sentuh. Selesai bila tes gerak lulus dan keyboard serta sentuhan bekerja.
- **T4 Interaksi.** Pintu buka, tutup, dan kunci; buka wadah; ambil dan jatuhkan; makan, minum, balut, pasang papan, dorong. Ada progress bar, dan aksi batal saat pemain bergerak atau terkena serangan. Selesai bila tiap aksi bisa dijalankan dan dibatalkan, dan tes durasi lulus.
- **T5 Inventaris (subset).** Ransel, bobot, dan item yang sudah ada di game: bekal, air, perban, papan, paku, palu, kunci sedan. Resep ditambah bila diperlukan. Selesai bila resep dengan bahan bisa dibuat dan resep tanpa bahan ditolak.
- **T6 Bertahan hidup.** Kondisi, stamina, lapar, haus, lelah, dan pendarahan. HUD tetap seperti sekarang. Selesai bila angka HUD sesuai data dan tes penurunan lulus.
- **T7 Terinfeksi.** Penglihatan, pendengaran, mengejar, menyerang, dan berkeliaran. Selesai bila terinfeksi mendeteksi pemain dalam jarak dan sudut yang ditentukan, dan pemain bisa menghindar.
- **T8 Pemeriksaan akhir.** Klik setiap kontrol dan catat hasilnya (R-35). Konsol bersih. Layar sempit diuji. Waktu frame dicatat.

## 11. Verifikasi

- `node --test` untuk logika murni: tabrakan, durasi aksi, penurunan stat, dan bobot loot.
- Browser: setiap aksi dijalankan dan hasilnya dicatat per elemen, dengan pemeriksaan konsol.
- Atlas: hash dibandingkan sebelum dan sesudah tiap tahap.
- Performa: waktu frame dicatat di Chrome. Target 60 fps di laptop biasa. Kalau meleset, angkanya saya laporkan.

## 12. Risiko

- "1:1" tidak tercapai untuk gerak dan AI. Hasilnya mirip, bukan identik. Kamu bisa membandingkan di PZ dan memberi angkanya.
- Lisensi: aturan dan angka yang ditulis ulang tidak membawa file PZ. Kalau game dirilis publik, perlu dicek lagi. Ini bukan nasihat hukum.
- Aset: paket 3D CC0 untuk manusia, zombie, dan gedung belum ditemukan. Mungkin perlu model buatan sendiri.
- Cakupan: sebagian besar sistem baru. Tiap tahap bisa diuji sendiri.

## 13. Pertanyaan terbuka

1. **Jalur jalan:** ikut jalan Braga asli sebagai acuan (default), atau bebas?
2. **Visual:** isometrik 3D pixel seperti sekarang (default). Kalau gaya Witchbrook harus persis, kirim 2 sampai 3 screenshot.
3. **Cakupan v1:** T0 sampai T8 (default). Kendaraan, pertanian, memancing, berkemah, dan audio masuk v2.
