const { test } = require('node:test');
const assert = require('node:assert');
const { createAudio } = require('../arena/audio.js');

// No Web Audio in Node, so createAudio hands back the silent stand-in. Its mute flag must still behave.
test('setMuted sets the flag that isMuted reports, and returns it', () => {
  const audio = createAudio({});
  assert.strictEqual(audio.isMuted(), false);
  assert.strictEqual(audio.setMuted(true), true);
  assert.strictEqual(audio.isMuted(), true);
  assert.strictEqual(audio.setMuted(false), false);
  assert.strictEqual(audio.isMuted(), false);
});

test('toggleMute flips the same flag setMuted sets', () => {
  const audio = createAudio({});
  audio.setMuted(true);
  assert.strictEqual(audio.toggleMute(), false);
  assert.strictEqual(audio.isMuted(), false);
});
