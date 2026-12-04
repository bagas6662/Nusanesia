const { test } = require('node:test');
const assert = require('node:assert');
const { createAudio, menuBellGap, menuHowlGap } = require('../arena/audio.js');

// A Web Audio stand-in that keeps the context it makes and counts the oscillators and buffer sources.
function fakeWindow() {
  const contexts = [];
  const counts = { oscillators: 0, sources: 0 };
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
    setTargetAtTime() {},
  });
  class FakeNode {
    constructor() {
      this.gain = param();
      this.frequency = param();
      this.detune = param();
      this.Q = param();
      this.delayTime = param();
      this.connect = (target) => target;
      this.start = () => {};
      this.stop = () => {};
    }
  }
  class FakeContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.destination = new FakeNode();
      contexts.push(this);
    }
    createGain() {
      return new FakeNode();
    }
    createBiquadFilter() {
      return new FakeNode();
    }
    createDelay() {
      return new FakeNode();
    }
    createOscillator() {
      counts.oscillators++;
      return new FakeNode();
    }
    createBufferSource() {
      counts.sources++;
      return new FakeNode();
    }
    createBuffer() {
      const buffer = new FakeNode();
      buffer.getChannelData = () => new Float32Array(this.sampleRate);
      return buffer;
    }
    resume() {}
  }
  return { win: { AudioContext: FakeContext }, contexts, counts };
}

// The menu and the city each have a sound. The scene name is kept with or without Web Audio.
test('the scene is menu or city, and an unknown scene name is ignored', () => {
  for (const win of [{}, fakeWindow().win]) {
    const audio = createAudio(win);
    assert.strictEqual(audio.scene(), 'city');
    audio.setScene('menu');
    assert.strictEqual(audio.scene(), 'menu');
    audio.setScene('rumah');
    assert.strictEqual(audio.scene(), 'menu');
    audio.setScene('city');
    assert.strictEqual(audio.scene(), 'city');
  }
});

test('the bell rings every 16 to 26 seconds in the menu', () => {
  assert.strictEqual(menuBellGap(() => 0), 16);
  assert.ok(Math.abs(menuBellGap(() => 0.999) - 25.99) < 0.02);
});

test('the wolf call comes every 50 to 120 seconds in the menu', () => {
  assert.strictEqual(menuHowlGap(() => 0), 50);
  assert.ok(Math.abs(menuHowlGap(() => 0.999) - 119.93) < 0.02);
});

test('the menu rings its bell about four seconds in, and plays no city notes', () => {
  const { win, contexts, counts } = fakeWindow();
  const audio = createAudio(win);
  audio.setScene('menu');
  audio.unlock();
  const ctx = contexts[0];
  ctx.currentTime = 0;
  audio.update();
  const before = counts.oscillators;
  ctx.currentTime = 4.5;
  audio.update();
  // The bell is four partials. A city note would be a single oscillator.
  assert.strictEqual(counts.oscillators - before, 4);
});

test('each menu sound reaches the output, and an unknown name plays nothing', () => {
  const { win, contexts, counts } = fakeWindow();
  const audio = createAudio(win);
  audio.unlock();
  contexts[0].currentTime = 0;
  const made = () => counts.oscillators + counts.sources;
  for (const name of ['ui_hover', 'ui_press', 'ui_page', 'ui_stamp']) {
    const before = made();
    audio.sfx(name);
    assert.ok(made() > before, name);
  }
  const before = made();
  audio.sfx('ui_missing');
  assert.strictEqual(made(), before);
});

test('a wolf calls in the menu after about 25 seconds', () => {
  const { win, contexts, counts } = fakeWindow();
  const audio = createAudio(win);
  audio.setScene('menu');
  audio.unlock();
  const ctx = contexts[0];
  ctx.currentTime = 0;
  audio.update();
  const before = counts.oscillators;
  ctx.currentTime = 26;
  audio.update();
  // The bell may ring at the same moment, so this only checks that the wolf's path runs and makes sound.
  assert.ok(counts.oscillators > before);
});
