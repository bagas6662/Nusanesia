const { test } = require('node:test');
const assert = require('node:assert');
const { createAudio, attenuation } = require('../arena/audio.js');

test('a sound made within 6 metres is at full volume and fades to silence by 30 metres', () => {
  assert.strictEqual(attenuation(0), 1);
  assert.strictEqual(attenuation(6), 1);
  assert.strictEqual(attenuation(30), 0);
  assert.ok(Math.abs(attenuation(18) - 0.5) < 1e-9, `${attenuation(18)}`);
});

test('a sound with no distance is at full volume', () => {
  assert.strictEqual(attenuation(undefined), 1);
  assert.strictEqual(attenuation(NaN), 1);
});

test('without Web Audio the sound calls do nothing, but the mute flag still works', () => {
  const a = createAudio({});
  assert.strictEqual(a.available, false);
  a.unlock();
  a.setWeather({ rain: true, night: false });
  a.setTense(true);
  a.sfx('footstep', { dist: 2 });
  a.update(0.016);
  assert.strictEqual(a.toggleMute(), true);
  assert.strictEqual(a.isMuted(), true);
});
