(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaStrings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  // Every line shown in the menu, the guide, the leaderboard, and the update notes. Both languages must have
  // the same keys: tests/ui-strings.test.cjs checks that.
  return {
    id: {
      app: {
        title: 'WABAH SILANG',
        kicker: 'Nusanésia · Jalan Braga, Bandung',
        blurb: 'Bertahan setelah wabah. Setiap pilihan punya harga.',
      },
      menu: {
        play: 'Main',
        scores: 'Papan skor',
        guide: 'Cara bermain',
        latest: 'Update terbaru',
        language: 'Bahasa',
        sound: 'Suara',
        soundOn: 'Nyala',
        soundOff: 'Mati',
        back: 'Kembali',
        toMenu: 'Menu',
      },
      scores: {
        title: 'Papan skor',
        intro: 'Waktu bertahan dicatat setiap kali permainanmu berakhir.',
        empty: 'Belum ada catatan. Mainkan sampai kamu tidak selamat, lalu catatanmu muncul di sini.',
        rank: 'No',
        time: 'Waktu bertahan',
        date: 'Tanggal',
        survivor: 'Penyintas',
      },
      guide: {
        title: 'Cara bermain',
        intro: 'Panduan singkat untuk memulai. Permainanmu tersimpan otomatis di browser ini.',
        sections: [
          { title: 'Tujuanmu', body: 'Bertahan hidup dan sampai ke tempat aman. Setiap langkah di Catatan adalah tujuan berikutnya.' },
          { title: 'Mulai', body: 'Pilih Main, lalu Masuk kawasan. Kamu akan berdiri di Jalan Braga, pusat kota Bandung.' },
          { title: 'Bergerak', body: 'Ketuk tanah untuk berjalan. Di komputer, klik kiri. Tombol panah atau WASD juga bisa dipakai.' },
          { title: 'Melihat pilihan', body: 'Ketuk benda di dekatmu: pintu, wadah, zombi, depot air, atau Pos Braga. Pilihannya langsung muncul. Ketuk salah satu pilihan untuk melakukannya. Kamu akan berjalan ke sana dulu.' },
          { title: 'Pintu', body: 'Buka atau tutup pintu. Pasang papan untuk mengunci pintu, dengan papan, dua paku, dan palu. Lepas papan untuk membukanya lagi.' },
          { title: 'Wadah', body: 'Periksa lemari, laci, atau rak untuk mencari barang. Barang yang kamu temukan masuk ke ransel.' },
          { title: 'Zombi', body: 'Zombi disebut Terinfeksi. Jangan berdiri terlalu dekat. Pilih Dorong untuk menjauhkannya sebentar, lalu pergi.' },
          { title: 'Air', body: 'Isi botol air di depot Jalan Braga. Air mencegah Haus habis.' },
          { title: 'Istirahat', body: 'Istirahat di Pos Braga untuk memulihkan tenaga. Pos Braga juga tempat kembali setelah mengambil air.' },
          { title: 'Ransel', body: 'Tekan Ransel atau tombol I. Di sana kamu bisa makan, minum, dan membalut luka.' },
          { title: 'Pelan atau cepat', body: 'Mengendap (C) membuat langkahmu lebih pelan. Lari (Shift) lebih cepat tapi lebih berisik. Teriak (Q) menarik perhatian, jadi pakai hanya saat terpaksa.' },
          { title: 'Kondisi', body: 'Kondisi adalah kesehatanmu. Stamina adalah tenagamu. Jaga Haus dan Lapar. Jika Kondisi habis, kamu tidak selamat.' },
          { title: 'Tombol', body: 'E memakai benda terdekat. M menyalakan atau mematikan suara. Esc menutup menu.' },
          { title: 'Misi pertama', body: 'Ambil air di depot Jalan Braga, lalu kembali ke pos.' },
          { title: 'Saran', body: 'Lihat sekeliling sebelum membuka pintu. Jangan lari ke tempat yang tidak kamu kenal. Simpan tenaga untuk perjalanan yang panjang.' },
        ],
      },
      updates: [
        {
          version: 'v0.3',
          date: '4 Des 2026',
          lines: [
            'Menu utama dengan Main, Papan skor, Cara bermain, dan pilihan bahasa.',
            'Ketuk objek untuk melihat pilihannya. Berlaku di layar sentuh dan di komputer.',
            'Rumah dengan denah berbeda. Pintu bisa dibuka dari luar kalau kamu bisa sampai ke sana.',
            'Suara sintetis dan efek visual baru. Tombol suara ada di menu utama.',
          ],
        },
      ],
    },
    en: {
      app: {
        title: 'WABAH SILANG',
        kicker: 'Nusanésia · Jalan Braga, Bandung',
        blurb: 'Survive after the outbreak. Every choice has a cost.',
      },
      menu: {
        play: 'Play',
        scores: 'Leaderboard',
        guide: 'How to play',
        latest: 'Latest update',
        language: 'Language',
        sound: 'Sound',
        soundOn: 'On',
        soundOff: 'Off',
        back: 'Back',
        toMenu: 'Menu',
      },
      scores: {
        title: 'Leaderboard',
        intro: 'Your survival time is recorded each time a game ends.',
        empty: 'No records yet. Play until you do not survive, and your record will show up here.',
        rank: 'No',
        time: 'Time survived',
        date: 'Date',
        survivor: 'Survivor',
      },
      guide: {
        title: 'How to play',
        intro: 'A short guide to get started. Your game is saved automatically in this browser.',
        sections: [
          { title: 'Your goal', body: 'Survive and reach a safe place. Each step in your Notes is the next goal.' },
          { title: 'Getting started', body: 'Choose Play, then Enter area. You start on Jalan Braga, in the centre of Bandung.' },
          { title: 'Moving', body: 'Tap the ground to walk. On a computer, left-click. The arrow keys or WASD also work.' },
          { title: 'Seeing your options', body: 'Tap something near you: a door, a container, a zombie, the water depot, or Pos Braga. Its options appear at once. Tap an option to do it. You walk there first.' },
          { title: 'Doors', body: 'Open or close a door. Board up a door with planks, two nails, and a hammer. Remove the planks to open it again.' },
          { title: 'Containers', body: 'Search cupboards, drawers, or shelves for items. Items you find go into your backpack.' },
          { title: 'Zombies', body: 'Zombies are called Infected. Do not stand too close. Choose Push to move one away for a moment, then leave.' },
          { title: 'Water', body: 'Fill your water bottle at the Jalan Braga depot. Water keeps Thirst from running out.' },
          { title: 'Resting', body: 'Rest at Pos Braga to recover energy. Pos Braga is also the place to return to after fetching water.' },
          { title: 'Backpack', body: 'Press Backpack or the I key. There you can eat, drink, and bandage wounds.' },
          { title: 'Quiet or fast', body: 'Sneak (C) makes you quieter. Run (Shift) is faster but louder. Shout (Q) draws attention, so use it only when you must.' },
          { title: 'Condition', body: 'Condition is your health. Stamina is your energy. Keep Thirst and Hunger up. If Condition runs out, you do not survive.' },
          { title: 'Keys', body: 'E uses the nearest thing. M turns sound on or off. Esc closes the menu.' },
          { title: 'First mission', body: 'Fetch water at the Jalan Braga depot, then return to the post.' },
          { title: 'Tips', body: 'Look around before you open a door. Do not run into places you do not know. Save energy for a long walk.' },
        ],
      },
      updates: [
        {
          version: 'v0.3',
          date: '4 Dec 2026',
          lines: [
            'Main menu with Play, Leaderboard, How to play, and a language choice.',
            'Tap an object to see its options. Works on touch screens and on computers.',
            'Houses with different layouts. You can open a door from outside if you can reach it.',
            'Synthesized sound and new visual effects. The sound switch is on the main menu.',
          ],
        },
      ],
    },
  };
});
