const { test } = require('node:test');
const assert = require('node:assert');
const { createInput } = require('../arena/input.js');

// A stand-in for a window or canvas: it records listeners and fires events at them.
function fakeTarget() {
  const listeners = {};
  return {
    addEventListener(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((f) => f !== fn);
    },
    fire(type, event) {
      for (const fn of listeners[type] || []) fn(event);
    },
  };
}

// A pointer event at (x, y). preventDefault records itself, as a browser's event would.
function pointer(x, y, extra = {}) {
  return {
    button: 0,
    pointerType: 'mouse',
    pointerId: 1,
    clientX: x,
    clientY: y,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
    ...extra,
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a left click taps where the pointer is', () => {
  const canvas = fakeTarget();
  const taps = [];
  createInput(fakeTarget(), canvas, { onTap: (x, y) => taps.push([x, y]) });
  canvas.fire('pointerdown', pointer(30, 40));
  assert.deepStrictEqual(taps, [[30, 40]]);
});

test('a right click opens the context menu and does not tap', () => {
  const canvas = fakeTarget();
  const log = [];
  createInput(fakeTarget(), canvas, {
    onTap: () => log.push('tap'),
    onContext: (x, y) => log.push(['menu', x, y]),
  });
  canvas.fire('pointerdown', pointer(0, 0, { button: 2 }));
  const click = pointer(5, 6, { button: 2 });
  canvas.fire('contextmenu', click);
  assert.deepStrictEqual(log, [['menu', 5, 6]]);
  assert.strictEqual(click.defaultPrevented, true);
});

test('a short touch taps on release, and a long touch opens the menu', async () => {
  const canvas = fakeTarget();
  const log = [];
  createInput(fakeTarget(), canvas, {
    onTap: (x, y) => log.push(['tap', x, y]),
    onContext: (x, y) => log.push(['menu', x, y]),
  });
  const touch = (id, x, y) => pointer(x, y, { pointerType: 'touch', pointerId: id });
  canvas.fire('pointerdown', touch(2, 1, 2));
  canvas.fire('pointerup', touch(2, 1, 2));
  canvas.fire('pointerdown', touch(3, 7, 8));
  await wait(600);
  canvas.fire('pointerup', touch(3, 7, 8));
  assert.deepStrictEqual(log, [
    ['tap', 1, 2],
    ['menu', 7, 8],
  ]);
});

test('a touch that drags is neither a tap nor a long press', async () => {
  const canvas = fakeTarget();
  const log = [];
  createInput(fakeTarget(), canvas, {
    onTap: () => log.push('tap'),
    onContext: () => log.push('menu'),
  });
  const touch = (x, y) => pointer(x, y, { pointerType: 'touch', pointerId: 4 });
  canvas.fire('pointerdown', touch(0, 0));
  canvas.fire('pointermove', touch(30, 0));
  await wait(600);
  canvas.fire('pointerup', touch(30, 0));
  assert.deepStrictEqual(log, []);
});
