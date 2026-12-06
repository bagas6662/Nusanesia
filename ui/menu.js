// The main menu: Play, Leaderboard, How to play, the latest update, the language, and the sound switch.
// Loaded after the text, language, score, and audio modules, and before app.js.
(function () {
  const $ = (id) => document.getElementById(id);
  const storage = window.localStorage;
  const strings = window.ArenaStrings;
  const I = window.ArenaI18n;
  const SOUND_KEY = 'nusa.sound';
  const SCREENS = ['menu', 'guide', 'scores', 'character', 'profile'];
  const PROFILE = window.ArenaProfile;
  // The look choices, one row of buttons per part of the look, in the order the page shows them.
  const CHOICE_GROUPS = [
    { id: 'genderChoices', key: 'gender', values: PROFILE.GENDERS, label: (v) => I.t(strings, lang, `character.gender.${v}`) },
    { id: 'hairChoices', key: 'hair', values: PROFILE.HAIR_STYLES, label: (v) => I.t(strings, lang, `character.hair.${v}`) },
    { id: 'hairColorChoices', key: 'hairColor', values: PROFILE.HAIR_COLORS, swatch: true },
    { id: 'skinChoices', key: 'skin', values: PROFILE.SKIN_TONES, swatch: true },
    { id: 'jacketChoices', key: 'jacket', values: PROFILE.JACKETS, swatch: true },
    { id: 'accessoryChoices', key: 'accessory', values: PROFILE.ACCESSORIES, label: (v) => I.t(strings, lang, `character.accessory.${v}`) },
  ];

  let lang = I.load(storage, navigator.language);
  let soundOn = readSound() !== 'off';
  let profile = PROFILE.loadProfile(storage);
  // The name the link last wrote, so a name typed by hand is never replaced.
  let autoName = null;
  // The last reading of the link box, kept so its message can be shown again in the other language.
  let socialState = { status: 'empty' };
  // Where the character form goes when saved: the map after Play, the menu after Edit profile.
  let afterCharacter = 'atlas';

  // One sound source for the menu and the arena, so the sound switch applies to both.
  const audio = window.ArenaAudio ? window.ArenaAudio.createAudio(window) : null;
  window.nusaAudio = audio;
  if (audio) audio.setMuted(!soundOn);
  if (audio) audio.setScene('menu');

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
    renderMenuProfile();
    renderSocialStatus();
    buildChoices();
    markChoices();
    $('character').setAttribute('aria-label', I.t(strings, lang, 'character.title'));
    $('profile').setAttribute('aria-label', I.t(strings, lang, 'profile.title'));
    if (!$('profile').hidden) renderProfile();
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

  // The survivor's name on the menu, and the default when the name is still empty.
  function displayName(name) {
    return name || I.t(strings, lang, 'character.defaultName');
  }

  function saveProfile() {
    PROFILE.saveProfile(storage, profile);
  }

  function renderMenuProfile() {
    const name = displayName(profile.name);
    $('menuName').textContent = name;
    $('menuAvatar').innerHTML = PROFILE.avatarSvg(profile.look);
    $('btnProfile').setAttribute('aria-label', `${I.t(strings, lang, 'menu.profile')}: ${name}`);
  }

  // Builds the choice buttons once per language. A pick only changes their pressed state, so the
  // button the player is on keeps keyboard focus.
  function buildChoices() {
    for (const group of CHOICE_GROUPS) {
      $(group.id).replaceChildren(...group.values.map((value, index) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.value = value;
        if (group.swatch) {
          button.className = 'swatch';
          button.style.setProperty('--sw', value);
          button.setAttribute('aria-label', I.t(strings, lang, 'character.swatch').replace('{n}', String(index + 1)));
        } else {
          button.className = 'chip';
          button.textContent = group.label(value);
        }
        button.addEventListener('click', () => pickLook(group.key, value));
        return button;
      }));
    }
  }

  function markChoices() {
    for (const group of CHOICE_GROUPS) {
      for (const button of $(group.id).children) {
        button.setAttribute('aria-pressed', String(button.dataset.value === profile.look[group.key]));
      }
    }
    $('lookPreview').innerHTML = PROFILE.avatarSvg(profile.look);
  }

  function pickLook(key, value) {
    profile.look = { ...profile.look, [key]: value };
    saveProfile();
    markChoices();
    renderMenuProfile();
  }

  // The status line under the link box: what the link reads as, or why it cannot be used.
  function renderSocialStatus() {
    const box = $('socialStatus');
    box.classList.toggle('error', socialState.status === 'error');
    if (socialState.status === 'ok') {
      box.textContent = I.t(strings, lang, `character.read.${socialState.platform}`).replace('{handle}', socialState.handle);
    } else if (socialState.status === 'error') {
      box.textContent = I.t(strings, lang, `character.error.${socialState.reason}`);
    } else {
      box.textContent = '';
    }
  }

  function onSocialInput() {
    const reading = PROFILE.parseSocialLink($('socialInput').value);
    socialState = reading;
    $('formStatus').textContent = '';
    renderSocialStatus();
    if (reading.status === 'error') return;
    profile.social = reading.status === 'ok' ? { platform: reading.platform, handle: reading.handle } : null;
    if (reading.status === 'ok') {
      const picked = PROFILE.pickName($('nameInput').value, autoName, reading.handle);
      if (picked.changed) {
        $('nameInput').value = picked.name;
        autoName = picked.name;
      }
    }
    profile.name = PROFILE.cleanName($('nameInput').value);
    saveProfile();
    renderMenuProfile();
  }

  function onNameInput() {
    profile.name = PROFILE.cleanName($('nameInput').value);
    saveProfile();
    renderMenuProfile();
  }

  function openCharacter(next = 'atlas') {
    afterCharacter = next;
    const submit = $('characterSubmit');
    submit.dataset.i18n = next === 'menu' ? 'character.save' : 'character.next';
    submit.textContent = I.t(strings, lang, submit.dataset.i18n);
    const social = profile.social;
    $('nameInput').value = profile.name;
    $('socialInput').value = PROFILE.profileUrl(social) || '';
    socialState = social ? { status: 'ok', platform: social.platform, handle: social.handle } : { status: 'empty' };
    autoName = social && profile.name === social.handle ? profile.name : null;
    $('formStatus').textContent = '';
    markChoices();
    renderSocialStatus();
    show('character');
  }

  function onCharacterSubmit(event) {
    event.preventDefault();
    if (socialState.status === 'error') {
      $('formStatus').textContent = I.t(strings, lang, 'character.error.form');
      $('socialInput').focus();
      return;
    }
    profile.name = PROFILE.cleanName($('nameInput').value);
    saveProfile();
    renderMenuProfile();
    if (afterCharacter === 'menu') show('menu');
    else showAtlas();
  }

  // The profile page: the avatar, the name, and a link for the social profile the player gave.
  function renderProfile() {
    const social = profile.social;
    $('profileName').textContent = displayName(profile.name);
    $('profileAvatar').innerHTML = PROFILE.avatarSvg(profile.look);
    $('profileEmpty').hidden = Boolean(social);
    $('profileLinks').replaceChildren(...(social ? [profileLink(social)] : []));
  }

  function profileLink(social) {
    const link = document.createElement('a');
    link.href = PROFILE.profileUrl(social);
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.append(I.t(strings, lang, `profile.open.${social.platform}`), ' ');
    const handle = document.createElement('small');
    handle.textContent = `@${social.handle}`;
    link.append(handle);
    return link;
  }

  function openProfile() {
    renderProfile();
    show('profile');
  }

  // Browsers only start sound after a click or a key press, so the first one unlocks it.
  function unlockSound() {
    if (!audio) return;
    audio.unlock();
  }

  // A button on the menu or the atlas. Buttons in the arena keep their own silence.
  function menuButton(target) {
    const button = target.closest?.('button');
    return button && !$('game').contains(button) ? button : null;
  }

  function uiSound(name) {
    if (audio) audio.sfx(name);
  }

  function show(id) {
    uiSound('ui_page');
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
    uiSound('ui_stamp');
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
    // Phones play the tall clip, so its still has to be the poster until the video starts.
    const clip = document.querySelector('.menu-art video');
    if (clip && window.matchMedia('(max-width: 899px) and (orientation: portrait)').matches) clip.poster = 'assets/menu/menu-tall.jpg';

    // The first click or key press unlocks sound. The capture phase runs this before a button's own handler.
    window.addEventListener('click', (event) => {
      unlockSound();
      if (menuButton(event.target)) uiSound('ui_press');
    }, true);
    window.addEventListener('keydown', unlockSound, true);
    document.addEventListener('pointerover', (event) => {
      const button = menuButton(event.target);
      if (button && event.pointerType === 'mouse' && !button.contains(event.relatedTarget)) uiSound('ui_hover');
    });
    // Nothing else runs while the menu is open, so its bells and wolves are timed here.
    setInterval(() => {
      if (audio) audio.update();
    }, 200);

    for (const button of document.querySelectorAll('.lang')) {
      button.addEventListener('click', () => setLang(button.dataset.lang));
    }
    $('btnPlay').addEventListener('click', () => openCharacter());
    $('btnProfile').addEventListener('click', () => openProfile());
    $('btnEditProfile').addEventListener('click', () => openCharacter('menu'));
    $('nameInput').addEventListener('input', onNameInput);
    $('socialInput').addEventListener('input', onSocialInput);
    $('characterForm').addEventListener('submit', onCharacterSubmit);
    $('btnScores').addEventListener('click', () => show('scores'));
    $('btnGuide').addEventListener('click', () => show('guide'));
    $('btnSound').addEventListener('click', () => {
      soundOn = !soundOn;
      if (audio) audio.setMuted(!soundOn);
      writeSound(soundOn ? 'on' : 'off');
      renderSoundLabel();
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
