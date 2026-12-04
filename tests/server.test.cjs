const { test, before, after } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createServer } = require('../server.cjs');

let root;
let server;
let base;

before(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nusa-server-'));
  const files = {
    'index.html': '<!doctype html>',
    'atlas.js': 'const atlas = 1;',
    'server.cjs': 'secret',
    'arena/core/x.js': 'const x = 1;',
    'assets/a.png': 'png',
    'assets/clip.mp4': 'mp4',
    'data/items.json': '{}',
    'secret/x.js': 'nope',
  };
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), body);
  }
  server = createServer(root);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function get(urlPath) {
  const res = await fetch(base + urlPath);
  await res.arrayBuffer();
  return { status: res.status, type: res.headers.get('content-type') };
}

test('serves a subfolder js file as text/javascript', async () => {
  const r = await get('/arena/core/x.js');
  assert.strictEqual(r.status, 200);
  assert.match(r.type, /^text\/javascript/);
});

test('serves png and json with their own types', async () => {
  assert.deepStrictEqual(await get('/assets/a.png'), { status: 200, type: 'image/png' });
  assert.deepStrictEqual(await get('/data/items.json'), { status: 200, type: 'application/json' });
});

test('rejects encoded traversal out of the root', async () => {
  assert.strictEqual((await get('/..%2fserver.cjs')).status, 404);
  assert.strictEqual((await get('/arena/..%2F..%2Fserver.cjs')).status, 404);
});

test('rejects backslash, NUL and unknown extensions', async () => {
  assert.strictEqual((await get('/arena%5Cx.js')).status, 404);
  assert.strictEqual((await get('/atlas.js%00.txt')).status, 404);
  assert.strictEqual((await get('/server.cjs')).status, 404);
});

test('rejects folders that are not on the allowlist', async () => {
  assert.strictEqual((await get('/secret/x.js')).status, 404);
});

test('keeps serving root files such as atlas.js', async () => {
  assert.strictEqual((await get('/atlas.js')).status, 200);
});

test('serves mp4 video with the video/mp4 type', async () => {
  assert.deepStrictEqual(await get('/assets/clip.mp4'), { status: 200, type: 'video/mp4' });
});

test('answers a byte range with 206, which iPhone needs to play video', async () => {
  const res = await fetch(base + '/assets/clip.mp4', { headers: { Range: 'bytes=0-1' } });
  const body = await res.arrayBuffer();
  assert.strictEqual(res.status, 206);
  assert.strictEqual(res.headers.get('content-range'), 'bytes 0-1/3');
  assert.strictEqual(res.headers.get('accept-ranges'), 'bytes');
  assert.strictEqual(body.byteLength, 2);
});
