# Provenance aset: Nusanésia rebuild

Catatan internal untuk pengecekan lisensi. Tidak ada kredit yang ditampilkan di dalam game.

## PVFX Foundry 1.3 (efek visual)

- Sumber: https://nerijs.itch.io/pvfx-foundry (nerijs)
- Berkas sumber: arsip yang diberikan pengguna, `D:\WHAT IF\WABAH SILANG ASSET\pvfx-foundry-thirteen-spritesheets.zip` (41.062.216 byte). Isinya PVFX Foundry versi 1.3.0 penuh (`VERSION` dan `pack.json`), 10.170 entri.
- Versi di halaman itch: `PVFX-Foundry-1.3.0.zip`, 39 MB. Sumber asli tetap https://nerijs.itch.io/pvfx-foundry. Unduhan lewat browser sebelumnya tidak sampai ke disk; arsip ini diberikan pengguna.
- Lisensi: `LICENSE.txt` di dalam arsip menyatakan CC0 1.0 untuk `effects/**/sprite-sheet.png` dan `effects/**/manifest.json`. `README.md` menulis "Attribution is appreciated but not required." Kredit tidak wajib.
- `THIRD_PARTY_NOTICES.txt` menyebut toolkit pixelfx (MIT) yang dipakai pembuat efek. Toolkit itu tidak disertakan dalam arsip dan tidak ikut di repo ini. Karena yang dipakai hanya hasil PNG dan manifest, notice MIT tidak perlu ditampilkan di game. Ini penilaian teknis, bukan nasihat hukum.
- Harga: gratis. Tidak ada pembayaran dan tidak ada email yang diisi.
- Berkas yang disalin ke `assets/vfx/<efek>/` (varian `lit/grid`), masing-masing dicek SHA-256 terhadap `CHECKSUMS.sha256` dari arsip:
  - `blood-splat` (darah): `sprite-sheet.png` 19.752 byte, `manifest.json` 10.014 byte
  - `hit-spark` (percikan): `sprite-sheet.png` 6.585 byte, `manifest.json` 5.213 byte
  - `dust-puff` (debu): `sprite-sheet.png` 8.119 byte, `manifest.json` 8.700 byte
  - `footstep-puff` (jejak langkah): `sprite-sheet.png` 1.680 byte, `manifest.json` 5.792 byte
  - `interact-prompt-pulse` (prompt interaksi): `sprite-sheet.png` 3.396 byte, `manifest.json` 9.908 byte
  - `loot-beam` (sinar loot): `sprite-sheet.png` 14.922 byte, `manifest.json` 7.617 byte
- Semua PNG memakai tanda PNG yang benar. Manifest merujuk `sprite-sheet.png` di folder yang sama, jadi tiap efek dibiarkan dalam satu folder.
- Keputusan: efek dipasang per folder (sheet dan manifest), bukan satu file PNG per efek seperti di rencana, karena manifest memetakan frame ke sheet.
- Status Tugas 13: langkah verifikasi lisensi dan penyalinan selesai. Penggunaannya di renderer belum dilakukan (lihat catatan tugas 14).

## Paket 3D untuk manusia, zombie, dan gedung

- Dicek: halaman pertama https://itch.io/game-assets/tag-pixel-art/tag-zombies (2026-12-03).
- Yang gratis dan terlihat di halaman itu adalah sprite 2D (mis. "Post-Apocalypse Pixel Art - Asset Pack", "Urban Zombie Pixel Art Pack FREE", "Free Pixel Survival Items Pack").
- Diperbarui 2026-12-07: sprite penyintas dan zombie dari GegX (tiga paket gratis) dan ikon item dari Domin Dev (Free Pixel Survival Items Pack) sekarang dipakai. Lisensi dan daftar lengkapnya ada di `assets/CREDITS.md`. Paket Post-Apocalypse dan Urban Zombie tidak dipakai.
- Diperbarui 2026-12-17: sprite GegX dihapus, karena penyintas dan zombi sudah digambar dari LPC. Ikon item dari Domin Dev diganti dengan ikon buatan sendiri. Lihat `assets/CREDITS.md`.
- Paket 3D (voxel dan low-poly, mis. dari monogon) yang terlihat berada dalam bundel berbayar. Tidak dibeli.
- Keputusan: tidak ada paket 3D CC0 atau tanpa kewajiban kredit yang sudah diverifikasi. Model dibuat dari kode (kotak, silinder, dan tekstur piksel), sesuai cadangan di rencana.

## Paket berbayar

Tidak ada yang dibeli.
