(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ArenaAudio = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  // Every sound here is made in the browser from oscillators and noise. Nothing is copied from another
  // game: the rain, thunder, drones, plucked notes, footsteps, doors and groans only aim for the same mood.
  const ROOT = 146.83; // D3, the drone's base note
  const SCALE = [0, 2, 3, 5, 7, 8, 10]; // natural minor
  const SFX_GAIN = 0.8;
  const MUSIC_GAIN = 0.16;
  const RAIN_GAIN = 0.2;
  const NEAR = 6; // metres: sounds this close are at full volume
  const FAR = 30; // metres: sounds this far are silent
  const SCENES = ['menu', 'city'];
  const SCENE_FADE = 0.35; // seconds: the time constant of the fade between the menu and the city

  // Volume of a sound made dist metres from the player.
  function attenuation(dist) {
    if (!(dist >= 0)) return 1;
    if (dist <= NEAR) return 1;
    if (dist >= FAR) return 0;
    return 1 - (dist - NEAR) / (FAR - NEAR);
  }

  function semitones(base, n) {
    return base * Math.pow(2, n / 12);
  }

  // Seconds until the next bell in the menu: every 16 to 26 seconds.
  function menuBellGap(rand) {
    return 16 + rand() * 10;
  }

  // Seconds until the next wolf call in the menu: every 50 to 120 seconds.
  function menuHowlGap(rand) {
    return 50 + rand() * 70;
  }

  // A stand-in with the same methods, for browsers without Web Audio and for tests.
  function silent() {
    const noop = () => {};
    let muted = false;
    let scene = 'city';
    return {
      unlock: noop,
      setWeather: noop,
      setTense: noop,
      sfx: noop,
      update: noop,
      setScene(name) {
        if (SCENES.includes(name)) scene = name;
      },
      scene: () => scene,
      toggleMute: () => (muted = !muted),
      setMuted: (flag) => (muted = Boolean(flag)),
      isMuted: () => muted,
      available: false,
    };
  }

  function createAudio(win) {
    const AC = win && (win.AudioContext || win.webkitAudioContext);
    if (!AC) return silent();

    let ctx = null;
    let master = null;
    let cityBus = null;
    let menuBus = null;
    let musicBus = null;
    let sfxBus = null;
    let rainBus = null;
    let delay = null;
    let noiseBuf = null;
    let weather = { rain: false, night: false };
    let tense = false;
    let muted = false;
    let scene = 'city';
    let nextNote = 0;
    let nextThunder = 0;
    let nextBeat = 0;
    let nextBell = -1;
    let nextHowl = -1;

    function ensure() {
      if (ctx) return true;
      try {
        ctx = new AC();
      } catch {
        return false;
      }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      // The city's music and rain share one bus and the menu has its own, so setScene can fade between them.
      cityBus = ctx.createGain();
      cityBus.gain.value = scene === 'city' ? 1 : 0;
      cityBus.connect(master);
      menuBus = ctx.createGain();
      menuBus.gain.value = scene === 'menu' ? 1 : 0;
      menuBus.connect(master);
      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_GAIN;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_GAIN;
      musicBus.connect(cityBus);
      rainBus = ctx.createGain();
      rainBus.gain.value = 0;
      rainBus.connect(cityBus);
      // A short echo for the plucked notes.
      delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.38;
      delay.connect(feedback);
      feedback.connect(delay);
      const echoOut = ctx.createGain();
      echoOut.gain.value = 0.5;
      delay.connect(echoOut);
      echoOut.connect(musicBus);
      // One second of white noise, reused by every noise sound.
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      startRain();
      startDrone();
      startMenu();
      return true;
    }

    function noiseSource(loop) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = loop;
      return src;
    }

    function startRain() {
      const src = noiseSource(true);
      const high = ctx.createBiquadFilter();
      high.type = 'highpass';
      high.frequency.value = 500;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 5200;
      src.connect(high);
      high.connect(low);
      low.connect(rainBus);
      src.start();
    }

    // Two detuned saws through a slowly moving low-pass: the bed of the music.
    function startDrone() {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 360;
      filter.Q.value = 3;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 120;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      for (const [freq, detune] of [[ROOT / 2, -6], [(ROOT / 2) * 1.5, 5]]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start();
      }
      const out = ctx.createGain();
      out.gain.value = 0.5;
      filter.connect(out);
      out.connect(musicBus);
    }

    // The menu's bed: wind over noise, and a tritone drone with its upper note a little flat.
    function startMenu() {
      const wind = noiseSource(true);
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 700;
      band.Q.value = 0.6;
      const swell = ctx.createGain();
      swell.gain.value = 0.05;
      const swellLfo = ctx.createOscillator();
      swellLfo.frequency.value = 0.07;
      const swellDepth = ctx.createGain();
      swellDepth.gain.value = 0.03;
      swellLfo.connect(swellDepth);
      swellDepth.connect(swell.gain);
      wind.connect(band);
      band.connect(swell);
      swell.connect(menuBus);
      wind.start();
      swellLfo.start();

      const pad = ctx.createBiquadFilter();
      pad.type = 'lowpass';
      pad.frequency.value = 380;
      pad.Q.value = 2;
      const padLfo = ctx.createOscillator();
      padLfo.frequency.value = 0.035;
      const padDepth = ctx.createGain();
      padDepth.gain.value = 140;
      padLfo.connect(padDepth);
      padDepth.connect(pad.frequency);
      for (const [freq, detune] of [[ROOT / 2, 0], [semitones(ROOT / 2, 6), -8]]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(pad);
        osc.start();
      }
      const padOut = ctx.createGain();
      padOut.gain.value = 0.1;
      pad.connect(padOut);
      padOut.connect(menuBus);
      padLfo.start();
    }

    // A bell: four partials that do not sit on whole multiples, so it rings like metal.
    function bell(t) {
      for (const [ratio, peak, dur] of [[1, 0.2, 6], [2.32, 0.08, 4], [4.25, 0.04, 2.5], [6.63, 0.02, 1.5]]) {
        tone('sine', semitones(ROOT, 12) * ratio, t, dur, peak, menuBus);
      }
    }

    // A wolf far off in the snow: a sawtooth glides up and down behind a low-pass, with a shake.
    function howl(t) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, t);
      osc.frequency.linearRampToValueAtTime(480, t + 1.6);
      osc.frequency.linearRampToValueAtTime(330, t + 4.2);
      const shake = ctx.createOscillator();
      shake.frequency.value = 5.2;
      const depth = ctx.createGain();
      depth.gain.value = 12;
      shake.connect(depth);
      depth.connect(osc.frequency);
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 800;
      const g = ctx.createGain();
      osc.connect(low);
      low.connect(g);
      g.connect(menuBus);
      envelope(g, t, 1.2, 1.6, 2.4, 0.05);
      osc.start(t);
      shake.start(t);
      osc.stop(t + 5.4);
      shake.stop(t + 5.4);
    }

    // A short envelope on a gain node, starting at time t.
    function envelope(gainNode, t, attack, hold, release, peak) {
      gainNode.gain.setValueAtTime(0.0001, t);
      gainNode.gain.exponentialRampToValueAtTime(peak, t + attack);
      gainNode.gain.setValueAtTime(peak, t + attack + hold);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
      return t + attack + hold + release;
    }

    function tone(type, freq, t, dur, peak, out, glideTo) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
      const g = ctx.createGain();
      osc.connect(g);
      g.connect(out);
      envelope(g, t, 0.005, dur * 0.3, dur * 0.7, peak);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }

    function burst(t, dur, filterType, freq, q, peak, out) {
      const src = noiseSource(false);
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.value = freq;
      f.Q.value = q;
      const g = ctx.createGain();
      src.connect(f);
      f.connect(g);
      g.connect(out);
      envelope(g, t, 0.002, dur * 0.2, dur * 0.8, peak);
      src.start(t, Math.random() * 0.5);
      src.stop(t + dur + 0.05);
    }

    const SOUNDS = {
      footstep(t, out) {
        burst(t, 0.07, 'bandpass', 500 + Math.random() * 400, 1.2, 0.5, out);
      },
      run_step(t, out) {
        burst(t, 0.09, 'bandpass', 420 + Math.random() * 300, 1.0, 0.8, out);
      },
      door_open(t, out) {
        tone('sawtooth', 150, t, 0.5, 0.12, out, 230);
        burst(t, 0.45, 'bandpass', 1600, 2, 0.1, out);
      },
      door_close(t, out) {
        burst(t, 0.14, 'lowpass', 320, 0.7, 0.9, out);
        tone('sine', 72, t, 0.18, 0.5, out);
      },
      rustle(t, out) {
        for (let i = 0; i < 5; i++) burst(t + i * 0.16 + Math.random() * 0.05, 0.1, 'bandpass', 2400 + Math.random() * 1200, 2.5, 0.35, out);
      },
      pickup(t, out) {
        tone('sine', 880, t, 0.07, 0.25, out);
        tone('sine', 1320, t + 0.07, 0.1, 0.25, out);
      },
      hit(t, out) {
        burst(t, 0.06, 'lowpass', 1200, 0.7, 0.9, out);
        tone('sine', 110, t, 0.2, 0.7, out, 55);
      },
      groan(t, out) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(110, t);
        osc.frequency.exponentialRampToValueAtTime(72, t + 1.3);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 5.5;
        const depth = ctx.createGain();
        depth.gain.value = 7;
        lfo.connect(depth);
        depth.connect(osc.frequency);
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.Q.value = 3;
        band.frequency.setValueAtTime(420, t);
        band.frequency.linearRampToValueAtTime(860, t + 0.9);
        const g = ctx.createGain();
        osc.connect(band);
        band.connect(g);
        g.connect(out);
        envelope(g, t, 0.25, 0.7, 0.5, 0.35);
        osc.start(t);
        lfo.start(t);
        osc.stop(t + 1.5);
        lfo.stop(t + 1.5);
      },
      heartbeat(t, out) {
        tone('sine', 56, t, 0.14, 0.7, out, 44);
      },
      ui(t, out) {
        tone('sine', 1180, t, 0.05, 0.12, out);
      },
      error(t, out) {
        tone('square', 220, t, 0.1, 0.08, out);
      },
      chime(t, out) {
        tone('sine', 440, t, 0.14, 0.2, out);
        tone('sine', 554, t + 0.14, 0.14, 0.2, out);
        tone('sine', 659, t + 0.28, 0.2, 0.2, out);
      },
      hammer(t, out) {
        for (let i = 0; i < 3; i++) {
          burst(t + i * 0.2, 0.03, 'bandpass', 2000, 3, 0.9, out);
          tone('sine', 300, t + i * 0.2, 0.05, 0.3, out, 200);
        }
      },
      clink(t, out) {
        tone('sine', 2400, t, 0.3, 0.12, out);
        tone('sine', 3100, t + 0.02, 0.25, 0.1, out);
      },
      // Menu sounds: a dry tick, a heavy press, a paper page, and an ink stamp.
      ui_hover(t, out) {
        burst(t, 0.03, 'highpass', 3000, 1.5, 0.35, out);
      },
      ui_press(t, out) {
        tone('sine', 120, t, 0.16, 0.6, out, 60);
        burst(t, 0.04, 'bandpass', 1800, 2, 0.4, out);
      },
      ui_page(t, out) {
        burst(t, 0.28, 'bandpass', 1100, 0.9, 0.3, out);
      },
      ui_stamp(t, out) {
        burst(t, 0.12, 'lowpass', 900, 0.8, 0.9, out);
        tone('sine', 90, t, 0.3, 0.7, out, 45);
      },
    };

    function pluck(t) {
      const degree = SCALE[Math.floor(Math.random() * SCALE.length)];
      const octave = Math.random() < 0.3 ? 2 : 1;
      const freq = semitones(ROOT * octave, degree);
      const osc = ctx.createOscillator();
      osc.type = Math.random() < 0.5 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      const g = ctx.createGain();
      osc.connect(g);
      g.connect(musicBus);
      g.connect(delay);
      envelope(g, t, 0.02, 0.1, 2.4, 0.22);
      osc.start(t);
      osc.stop(t + 2.7);
    }

    function thunder(t) {
      const src = noiseSource(false);
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 160;
      const g = ctx.createGain();
      src.connect(low);
      low.connect(g);
      g.connect(cityBus);
      envelope(g, t, 0.25, 0.4, 3.2, 0.8);
      src.start(t, Math.random() * 0.5);
      src.stop(t + 4.0);
    }

    return {
      available: true,
      // Browsers only start audio after a click or key press, so this is called from one.
      unlock() {
        if (!ensure()) return;
        if (ctx.state === 'suspended') ctx.resume();
      },
      setWeather(w) {
        weather = { rain: Boolean(w.rain), night: Boolean(w.night) };
        if (ctx) rainBus.gain.setTargetAtTime(weather.rain ? RAIN_GAIN : 0, ctx.currentTime, 1.5);
      },
      setTense(flag) {
        tense = Boolean(flag);
        if (ctx) musicBus.gain.setTargetAtTime(tense ? MUSIC_GAIN * 1.6 : MUSIC_GAIN, ctx.currentTime, 2);
      },
      // The menu and the city each have their own sound. setScene fades from one to the other.
      setScene(name) {
        if (!SCENES.includes(name)) return;
        scene = name;
        // The menu starts its bell and wolf timers again each time it returns.
        if (name === 'menu') nextBell = -1;
        if (!ctx) return;
        cityBus.gain.setTargetAtTime(name === 'city' ? 1 : 0, ctx.currentTime, SCENE_FADE);
        menuBus.gain.setTargetAtTime(name === 'menu' ? 1 : 0, ctx.currentTime, SCENE_FADE);
      },
      scene() {
        return scene;
      },
      sfx(name, opts = {}) {
        if (!ctx || muted || !SOUNDS[name]) return;
        const g = ctx.createGain();
        g.gain.value = attenuation(opts.dist) * (opts.gain ?? 1);
        g.connect(sfxBus);
        SOUNDS[name](ctx.currentTime + 0.01, g);
      },
      // Called from the arena's frame loop and from the menu's timer: the menu's bell and wolves, or the city's sounds.
      update() {
        if (!ctx || muted || ctx.state !== 'running') return;
        const t = ctx.currentTime;
        if (scene === 'menu') {
          if (nextBell < 0) {
            nextBell = t + 4;
            nextHowl = t + 25;
          }
          if (t >= nextBell) {
            bell(t + 0.02);
            nextBell = t + menuBellGap(Math.random);
          }
          if (t >= nextHowl) {
            howl(t + 0.02);
            nextHowl = t + menuHowlGap(Math.random);
          }
          return;
        }
        if (t >= nextNote) {
          pluck(t + 0.02);
          nextNote = t + (tense ? 1.2 + Math.random() * 1.8 : 2.8 + Math.random() * 3.5);
        }
        if (tense && t >= nextBeat) {
          const g = ctx.createGain();
          g.gain.value = 0.5;
          g.connect(sfxBus);
          SOUNDS.heartbeat(t, g);
          nextBeat = t + 0.9;
        }
        if (weather.rain && t >= nextThunder) {
          thunder(t + 0.05);
          nextThunder = t + 25 + Math.random() * 45;
        }
      },
      toggleMute() {
        muted = !muted;
        if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.2);
        return muted;
      },
      // The menu's sound switch: sets the flag directly, so a saved choice can be applied before any click.
      setMuted(flag) {
        muted = Boolean(flag);
        if (master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.2);
        return muted;
      },
      isMuted() {
        return muted;
      },
    };
  }

  return { createAudio, attenuation, menuBellGap, menuHowlGap };
});
