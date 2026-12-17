const { test } = require('node:test');
const assert = require('node:assert');
const D = require('../arena/core/drops.js');

const bag = (id, x, y, items = [['bekal', 2]]) => ({ id, province: '32', city: 'Kota Bandung', x, y, items });

test('the storage key is the agreed one', () => {
  assert.strictEqual(D.DROP_KEY, 'nusa.drop.v1');
});

test('a missing or damaged list reads as no bags, and never throws', () => {
  assert.deepStrictEqual(D.parseDrops(null), []);
  assert.deepStrictEqual(D.parseDrops('{rusak'), []);
  assert.deepStrictEqual(D.parseDrops(JSON.stringify({ v: 2, piles: [] })), []);
  assert.deepStrictEqual(D.parseDrops(JSON.stringify({ v: 1, piles: 'x' })), []);
});

test('a damaged bag is dropped and the good ones are kept', () => {
  const good = bag('p1', 214, 79);
  const text = JSON.stringify({
    v: 1,
    piles: [
      good,
      { ...good, id: 'p2', x: null },
      { ...good, id: 'p3', items: [['bekal', 0]] },
      { ...good, id: 'p4', items: [[7, 1]] },
      { ...good, id: 'p5', items: [] },
    ],
  });
  assert.deepStrictEqual(D.parseDrops(text).map((p) => p.id), ['p1']);
});

test('a bag holding an item the game does not know is dropped when the check is given', () => {
  const text = D.serializeDrops([bag('p1', 0, 0), bag('p2', 1, 1, [['zat', 1]])]);
  assert.deepStrictEqual(D.parseDrops(text).map((p) => p.id), ['p1', 'p2']);
  assert.deepStrictEqual(D.parseDrops(text, (id) => id === 'bekal').map((p) => p.id), ['p1']);
});

test('a list of bags survives a round trip', () => {
  const piles = [bag('p1', 1.5, -2), bag('p2', 10, 4, [['air', 1], ['perban', 3]])];
  assert.deepStrictEqual(D.parseDrops(D.serializeDrops(piles)), piles);
});

test('replacing a bag keeps its place, and a bag with nothing left is removed', () => {
  const list = [bag('p1', 0, 0), bag('p2', 5, 5)];
  assert.deepStrictEqual(D.replacePile(list, bag('p1', 0, 0, [['air', 1]])).map((p) => p.id), ['p1', 'p2']);
  assert.deepStrictEqual(D.replacePile(list, { ...bag('p1', 0, 0), items: [] }).map((p) => p.id), ['p2']);
  assert.deepStrictEqual(D.replacePile(list, bag('p3', 9, 9)).map((p) => p.id), ['p1', 'p2', 'p3']);
});

test('only the bags of one city are in its list', () => {
  const list = [bag('p1', 0, 0), { ...bag('p2', 0, 0), city: 'Kota Cimahi' }, { ...bag('p3', 0, 0), province: '31' }];
  assert.deepStrictEqual(D.pilesIn(list, '32', 'Kota Bandung').map((p) => p.id), ['p1']);
});

test('the nearest bag within range is chosen, and none beyond range', () => {
  const list = [bag('far', 30, 0), bag('near', 3, 4), bag('mid', 6, 0)];
  assert.strictEqual(D.nearestPile(list, { x: 0, y: 0 }, 10).id, 'near');
  assert.strictEqual(D.nearestPile(list, { x: 0, y: 0 }, 5.5).id, 'near');
  assert.strictEqual(D.nearestPile(list, { x: 0, y: 0 }, 4.5), null);
});

test('the guide follows the camera: up on screen is (-1, -1), right is (1, -1)', () => {
  const from = { x: 0, y: 0 };
  const side = (x, y) => D.guideTo(from, { x, y }, 1).side;
  assert.strictEqual(side(-10, -10), 'depan');
  assert.strictEqual(side(10, -10), 'kanan');
  assert.strictEqual(side(-10, 10), 'kiri');
  assert.strictEqual(side(10, 10), 'belakang');
  assert.strictEqual(side(-10, 0), 'depan kiri');
  assert.strictEqual(side(0, -10), 'depan kanan');
});

test('the guide measures in metres and turns clockwise from ahead', () => {
  const from = { x: 0, y: 0 };
  assert.strictEqual(D.guideTo(from, { x: 3, y: 4 }, 1).metres, 5);
  assert.strictEqual(D.guideTo(from, { x: 3, y: 4 }, 2).metres, 10);
  assert.ok(Math.abs(D.guideTo(from, { x: 10, y: -10 }, 1).degrees - 90) < 1e-9);
  assert.ok(Math.abs(D.guideTo(from, { x: -10, y: -10 }, 1).degrees) < 1e-9);
});

test('the guide text gives the distance and the side, and says when the bag is here', () => {
  assert.strictEqual(D.guideText({ metres: 0.4, degrees: 0, side: 'depan' }), 'Tasmu ada di dekatmu.');
  assert.strictEqual(D.guideText({ metres: 37.6, degrees: -45, side: 'depan kiri' }), 'Tasmu ada 38 m di depan kiri.');
});
