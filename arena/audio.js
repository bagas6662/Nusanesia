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

  // A stand-in with the same methods, for browsers without Web Audio and for tests.
  function silent() {
    const noop = () => {};
    let muted = false;
    return {
      unlock: noop,
      setWeather: noop,
      setTense: noop,
      sfx: noop,
      update: noop,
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
    let musicBus = null;
    let sfxBus = null;
    let rainBus = null;
    let delay = null;
    let noiseBuf = null;
    let weather = { rain: false, night: false };
    let tense = false;
    let muted = false;
    let nextNote = 0;
    let nextThunder = 0;
    let nextBeat = 0;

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
      sfxBus = ctx.createGain();
      sfxBus.gain.value = SFX_GAIN;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = MUSIC_GAIN;
      musicBus.connect(master);
      rainBus = ctx.createGain();
      rainBus.gain.value = 0;
      rainBus.connect(master);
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
      g.connect(sfxBus);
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
      sfx(name, opts = {}) {
        if (!ctx || muted || !SOUNDS[name]) return;
        const g = ctx.createGain();
        g.gain.value = attenuation(opts.dist) * (opts.gain ?? 1);
        g.connect(sfxBus);
        SOUNDS[name](ctx.currentTime + 0.01, g);
      },
      // Called every frame: plucked notes, heartbeat while tense, thunder while it rains.
      update() {
        if (!ctx || muted || ctx.state !== 'running') return;
        const t = ctx.currentTime;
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

  return { createAudio, attenuation };
});
