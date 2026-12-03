const { test } = require('node:test');
const assert = require('node:assert');
const { createActionQueue } = require('../arena/core/actions.js');
const actions = require('../data/actions.json');

test('start rejects while an action is active', () => {
  const q = createActionQueue();
  assert.strictEqual(q.start({ id: 'eat', duration: 1, onComplete() {} }), true);
  assert.strictEqual(q.start({ id: 'drink', duration: 1, onComplete() {} }), false);
  assert.strictEqual(q.active.id, 'eat');
});

test('tick completes once and reports progress', () => {
  const q = createActionQueue();
  let done = 0;
  q.start({ id: 'eat', duration: 1.0, onComplete: () => { done++; } });
  const p = q.tick(0.4).progress;
  assert.ok(Math.abs(p - 0.4) < 1e-9, `progress was ${p}`);
  q.tick(0.7);
  assert.strictEqual(done, 1);
  q.tick(1);
  assert.strictEqual(done, 1);
  assert.strictEqual(q.active, null);
});

test('cancel calls onCancel with the reason and never onComplete', () => {
  const q = createActionQueue();
  const calls = [];
  q.start({
    id: 'eat',
    duration: 1,
    onComplete: () => calls.push('done'),
    onCancel: (reason) => calls.push('cancel:' + reason),
  });
  q.tick(0.3);
  assert.strictEqual(q.cancel('moved'), true);
  assert.deepStrictEqual(calls, ['cancel:moved']);
  assert.strictEqual(q.tick(1).progress, null);
  assert.strictEqual(q.active, null);
  assert.strictEqual(q.cancel('again'), false);
});

test('review 3: items are used up only when the action completes', () => {
  const q = createActionQueue();
  const inv = { eat: 3 };
  q.start({ id: 'eat', duration: 1.4, onComplete: () => { inv.eat -= 1; } });
  q.tick(0.5);
  q.cancel('hit');
  assert.strictEqual(inv.eat, 3);
  q.start({ id: 'eat', duration: 1.4, onComplete: () => { inv.eat -= 1; } });
  q.tick(1.5);
  assert.strictEqual(inv.eat, 2);
});

test('spam clicks do not stack', () => {
  const q = createActionQueue();
  let accepted = 0;
  for (let i = 0; i < 20; i++) {
    if (q.start({ id: 'eat', duration: 1, onComplete() {} })) accepted++;
  }
  assert.strictEqual(accepted, 1);
});

test('actions.json keeps the game durations for eat, drink and bandage', () => {
  assert.strictEqual(actions.eat.duration, 1.4);
  assert.strictEqual(actions.drink.duration, 1.0);
  assert.strictEqual(actions.bandage.duration, 2.3);
});
