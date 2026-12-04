// The main menu: Play, Leaderboard, How to play, the latest update, the language, and the sound switch.
// Loaded after the text, language, score, and audio modules, and before app.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const storage = window.localStorage;
  const strings = window.ArenaStrings;
  const I = window.ArenaI18n;
  const SOUND_KEY = 'nusa.sound';
  const SCREENS = ['menu', 'guide', 'scores'];

  let lang = I.load(storage, navigator.language);
  let soundOn = readSound() !== 'off';

  // One sound source for the menu and the arena, so the sound switch applies to both.
  const audio = window.ArenaAudio ? window.ArenaAudio.createAudio(window) : null;
  window.nusaAudio = audio;
  if (audio) audio.setMuted(!soundOn);

  function readSound() {
    try {
      return storage.getItem(SOUND_KEY);
    } catch {
      return null;
    }
  }

  function writeSound(value) {
    try {
      storage.setItem(SOUND_KEY, value);
    } catch {
      // Private browsing can refuse storage; the switch still works for this visit.
    }
  }

  function setLang(next) {
    lang = I.normalize(next);
    try {
      I.save(storage, lang);
    } catch {
      // The choice still applies for this visit.
    }
    document.documentElement.lang = lang;
    for (const node of document.querySelectorAll('[data-i18n]')) {
      node.textContent = I.t(strings, lang, node.dataset.i18n);
    }
    for (const button of document.querySelectorAll('.lang')) {
      button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
    }
    renderGuide();
    renderLatest();
    renderSoundLabel();
    if (!$('scores').hidden) renderScores();
  }

  function renderGuide() {
    const sections = I.lookup(strings, lang, 'guide.sections');
    $('guideList').replaceChildren(
      ...sections.map((section) => {
        const item = document.createElement('li');
        const heading = document.createElement('h3');
        heading.textContent = section.title;
        const body = document.createElement('p');
        body.textContent = section.body;
        item.append(heading, body);
        return item;
      }),
    );
  }

  function renderLatest() {
    const latest = I.lookup(strings, lang, 'updates')[0];
    $('latestMeta').textContent = `${latest.version} · ${latest.date}`;
    $('latestLines').replaceChildren(
      ...latest.lines.map((line) => {
        const item = document.createElement('li');
        item.textContent = line;
        return item;
      }),
    );
  }

  function renderScores() {
    const records = window.ArenaScores.loadScores(storage);
    $('scoresEmpty').hidden = records.length > 0;
    $('scoresTable').hidden = records.length === 0;
    const day = new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    $('scoresBody').replaceChildren(
      ...records.map((record, index) => {
        const row = document.createElement('tr');
        const when = new Date(record.at);
        const cells = [
          String(index + 1),
          I.t(strings, lang, 'scores.survivor'),
          window.ArenaScores.formatDuration(record.seconds),
          Number.isNaN(when.getTime()) ? '-' : day.format(when),
        ];
        cells.forEach((text, column) => {
          const cell = document.createElement('td');
          cell.textContent = text;
          if (column === 0) cell.className = 'rank';
          row.append(cell);
        });
        return row;
      }),
    );
  }

  function renderSoundLabel() {
    $('btnSound').setAttribute('aria-pressed', String(soundOn));
    $('soundState').textContent = I.t(strings, lang, soundOn ? 'menu.soundOn' : 'menu.soundOff');
  }

  // Browsers only start sound after a click, so the first real press on the menu starts the menu's rain.
  function unlockSound() {
    if (!audio) return;
    audio.unlock();
    audio.setWeather({ rain: true, night: true });
  }

  function show(id) {
    for (const screen of SCREENS) $(screen).hidden = screen !== id;
    $('atlas').hidden = true;
    if (id === 'scores') renderScores();
    const screen = $(id);
    screen.scrollTop = 0;
    const heading = screen.querySelector('h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }

  function showAtlas() {
    for (const screen of SCREENS) $(screen).hidden = true;
    $('atlas').hidden = false;
    if (typeof worldMap !== 'undefined') worldMap.invalidateSize();
    // The map was made while hidden, so its view can be zoomed in too far. The home button sets the national view.
    $('home').click();
    $('enter').focus();
  }

  function init() {
    setLang(lang);
    renderSoundLabel();
    show('menu');

    for (const button of document.querySelectorAll('.lang')) {
      button.addEventListener('click', () => setLang(button.dataset.lang));
    }
    $('btnPlay').addEventListener('click', () => {
      unlockSound();
      showAtlas();
    });
    $('btnScores').addEventListener('click', () => show('scores'));
    $('btnGuide').addEventListener('click', () => show('guide'));
    $('btnSound').addEventListener('click', () => {
      soundOn = !soundOn;
      if (audio) audio.setMuted(!soundOn);
      writeSound(soundOn ? 'on' : 'off');
      renderSoundLabel();
      unlockSound();
    });
    for (const button of document.querySelectorAll('[data-back]')) {
      button.addEventListener('click', () => show(button.dataset.back));
    }
    $('toMenu').addEventListener('click', () => show('menu'));
  }

  // The game reads and writes the same sound setting, so its M key is reflected here too.
  window.nusaSoundSaved = (muted) => {
    soundOn = !muted;
    writeSound(soundOn ? 'on' : 'off');
    renderSoundLabel();
  };

  init();
})();
