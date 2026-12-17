# Kredit aset

Catatan internal untuk pengecekan lisensi. Tidak ditampilkan di dalam game. Kredit OpenStreetMap tetap ada di atlas, di "Sumber peta".

## Sprite penyintas dan zombie (GegX, dihapus)

Sprite GegX (Biker Gang, Brute Zombies, dan Office Zombies dari gegx.itch.io, tiga paket gratis) sudah dihapus dari repo pada 2026-12-17. Lisensinya melarang aset didistribusikan ulang sebagai aset, dan repo ini publik. Penyintas dan zombi sekarang digambar dari lapisan LPC di bawah.

## Sprite penyintas LPC

Folder: `assets/lpc/`. Sumber: Universal LPC Spritesheet Character Generator, master commit 86a3719. Setiap file dipilih karena punya lisensi OGA-BY 3.0 (kredit wajib, tanpa share-alike). Banyak file juga ditawarkan di bawah CC-BY-SA 3.0 atau GPL 3.0; yang dipakai hanya pilihan OGA-BY 3.0.

Diubah dari aslinya: diperbesar 2x dengan nearest, disusun ulang ke urutan arah game (south, east, north, west), 9 frame, celah transparan 2 px. File PNG tidak diubah warnanya. Saat tampil, warna rambut, kulit, dan jaket diganti sesuai pilihan pemain (`arena/render/lpc.js`). Rambut dan kulit hanya punya satu warna bawaan (tidak ada varian warna di unduhan ini).

Mata: kepala (`head`) sudah punya mata, jadi folder `eyes` tidak dipakai.

Lisensi OGA-BY 3.0 mengizinkan pembagian ulang dengan kredit, jadi file ini tidak menghalangi repo publik.

Pengarang (nama seperti tertulis di CREDITS.csv): Benjamin K. Smith (BenCreating), bluecarrot16, Bluecarrot16, Durrani, Eliza Wyatt (ElizaWy), ElizaWy, Evert, JaidynReiman, Joe White, Johannes Sjölund (wulax), Manuel Riecke (MrBeast), Marcel van de Steeg (MadMarcel), Matthew Krohn (makrohn), Matthew Krohn (Makrohn), Michael Whitlock (bigbeargames), MuffinElZangano, Napsio (Vitruvian Studio), Nila122, Page, Pierre Vigier (pvigier), Stephen Challener (Redshrike), TheraHedwig.

Tautan per file, catatan asal, dan nama lengkap ada di `assets/lpc/CREDITS.csv`. Layout dan daftar lapisan ada di `assets/lpc/index.json`.

Daftar file (43):

- Badan: body-bodies-male.png, body-bodies-female.png
- Kepala: head-heads-human-male.png, head-heads-human-female.png
- Rambut: hair-balding.png, hair-buzzcut.png, hair-curly_short.png, hair-curly_long.png, hair-parted_side_bangs.png, hair-plain.png, hair-page.png, hair-halfmessy.png, hair-swoop_side.png, hair-half_up.png, hair-extensions-ties-high_bun.png
- Baju: torso-clothes-longsleeve-longsleeve2_buttoned-male.png, torso-clothes-longsleeve-longsleeve2_buttoned-female.png, torso-clothes-longsleeve-longsleeve2_polo-male.png, torso-clothes-longsleeve-longsleeve2_polo-female.png, torso-clothes-longsleeve-longsleeve-male.png, torso-clothes-longsleeve-longsleeve-female.png, torso-clothes-longsleeve-longsleeve2_cardigan-male.png, torso-clothes-longsleeve-longsleeve2_cardigan-female.png, torso-chainmail-male.png, torso-chainmail-female.png, torso-armour-leather-male.png, torso-armour-leather-female.png
- Celana: legs-pants-male.png, legs-pants-thin.png, legs-pants2-male.png, legs-pants2-thin.png, legs-cuffed-male.png, legs-cuffed-thin.png
- Sepatu: feet-boots-basic-male.png, feet-boots-basic-thin.png, feet-boots-revised-male.png, feet-boots-revised-thin.png, feet-boots-fold-male.png, feet-boots-fold-thin.png
- Topi: hat-cloth-bandana.png, hat-cloth-bandana2.png, hat-cloth-leather_cap.png, hat-cloth-hood.png

## Dinding kota

Folder: `assets/city/lpc-walls/`. Sumber: OpenGameArt, "[LPC] Walls" oleh bluecarrot16 dan 18 kontributor lain (https://opengameart.org/content/lpc-walls). Lisensi: CC-BY-SA 3.0. Kredit wajib, dan turunannya harus tetap CC-BY-SA 3.0. Dipakai untuk bangunan kota.

Isi: `walls.png` (2048×3072, 6.144 slot 32×32), `walls.tsx` (definisi tile dan Wang set untuk Tiled), dan `CREDITS-walls.txt` (daftar pengarang dan lisensi, salinan dari zip). Berkasnya tidak diubah. Daftar pengarang lengkap ada di `CREDITS-walls.txt`.

## Jalan dan aksesori jalan

Folder: `assets/city/lpc-streets/` (`terrains/` dan `decor/`). Sumber: OpenGameArt, "LPC Modern Streets" oleh Faufilage (https://opengameart.org/node/183431). Lisensi: CC0. Tidak wajib kredit, tetapi tetap dicantumkan di sini.

Dipakai di game: `base_road_tile.png` (permukaan jalan), `cracks_transparent.png` (retak aspal), `traffic_cones.png` (kerucut lalu lintas), dan `trash_bins.png` (tong sampah). File lain di kedua folder itu sudah disalin tetapi belum dipakai. Berkasnya tidak diubah.

## Perabot kota (LPC Home Objects)

Folder: `assets/city/lpc-home-objects/`. Sumber: OpenGameArt, "Home Objects" oleh Jannax (https://opengameart.org/content/home-objects). Lisensi: CC0.

Diganti nama: "House Objects 1.png" menjadi `house-objects-1.png`, dan "House Objects 1 Revised.png" menjadi `house-objects-1-revised.png`. Isinya tidak diubah. Dipakai: rak buku, lemari baju, rak toko, meja dapur, ranjang, meja kasir, dan meja belajar.

## Perabot lunak (LPC Upholstery)

Folder: `assets/city/lpc-upholstery/`. Sumber: OpenGameArt, "[LPC] Upholstery" oleh bluecarrot16 dan Lanea Zimmerman (Sharm) (https://opengameart.org/content/lpc-upholstery). Lisensi yang dipilih: OGA-BY 3.0. Kredit wajib, dan halaman sumber meminta tautan balik. Dipakai: sofa.

## Ikon item

Folder: `assets/items/`. Semua ikon digambar sendiri, tidak ada aset pihak ketiga: bekal, air, perban, papan, paku, kunci_sedan, kaos, dan palu.

Sebelumnya tujuh ikon itu dipotong dari Domin Dev, Free Pixel Survival Items Pack (domin-dev.itch.io). Ikon itu diganti pada 2026-12-17, karena lisensinya melarang grafiknya diunggah ke repositori publik.

## Efek visual

Folder: `assets/vfx/`. PVFX Foundry 1.3 oleh nerijs, lisensi CC0 untuk efek. Rincian di `docs/superpowers/plans/assets-provenance.md`.

## Font, pustaka, dan peta

- Font: lisensi OFL di `assets/fonts/OFL-licenses.txt`.
- Three.js: `LICENSE-three.txt`. Leaflet: `LICENSE-leaflet.txt`.
- Batas wilayah: `LICENSE-peta.txt`, sesuai tautan "Lisensi batas" di atlas.
- Data jalan dan bangunan: OpenStreetMap, ODbL.

## Repo publik

Remote `baru` (`bagas6662/Nusanesia`) berstatus publik. Sprite GegX dan ikon Domin Dev tidak ada di cabang bersih yang dibuat dari `baru/pz-rebuild`. Commit lokal lama yang masih memuatnya belum di-push dan tidak boleh ikut di-push.

Belum tercatat sumber dan lisensinya: `assets/menu/` (menu-tall dan menu-wide, jpg dan mp4). Berkas ini sudah ada di `baru/pz-rebuild`, jadi perlu dicek.
