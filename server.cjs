const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.txt': 'text/plain',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
  '.json': 'application/json',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.bin': 'application/octet-stream',
};
const FOLDERS = ['arena/', 'data/', 'assets/', 'ui/'];

// Root-relative file for a request path, or null when the request must be refused.
function resolveRequest(urlPath) {
  if (!urlPath.startsWith('/')) return null;
  let rel;
  try {
    rel = decodeURIComponent(urlPath.slice(1)) || 'index.html';
  } catch {
    return null;
  }
  if (/[\\\0]/.test(rel)) return null;
  const parts = rel.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) return null;
  if (parts.length > 1 && !FOLDERS.some((folder) => rel.startsWith(folder))) return null;
  const type = TYPES[path.extname(rel)];
  if (!type) return null;
  return { file: rel, type };
}

// The bytes a Range header asks for: { start, end }, 'unsatisfiable', or null for the whole file.
function byteRange(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header || '');
  if (!match || (match[1] === '' && match[2] === '')) return null;
  let start;
  let end;
  if (match[1] === '') {
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] === '' ? size - 1 : Math.min(Number(match[2]), size - 1);
  }
  if (start > end || start >= size) return 'unsatisfiable';
  return { start, end };
}

function createServer(root) {
  const base = path.resolve(root);
  return http.createServer((req, res) => {
    if (!req.url.startsWith('/') || req.url.startsWith('//') || req.url.includes('\\')) {
      res.writeHead(404).end();
      return;
    }
    const hit = resolveRequest(new URL(req.url, 'http://localhost').pathname);
    if (!hit) {
      res.writeHead(404).end();
      return;
    }
    const full = path.resolve(base, hit.file);
    if (!full.startsWith(base + path.sep)) {
      res.writeHead(404).end();
      return;
    }
    fs.readFile(full, (error, data) => {
      if (error) {
        res.writeHead(404).end();
        return;
      }
      const range = byteRange(req.headers.range, data.length);
      if (range === 'unsatisfiable') {
        res.writeHead(416, { 'Content-Range': `bytes */${data.length}` }).end();
      } else if (range) {
        res.writeHead(206, {
          'Content-Type': hit.type,
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes ${range.start}-${range.end}/${data.length}`,
          'Content-Length': range.end - range.start + 1,
        }).end(data.subarray(range.start, range.end + 1));
      } else {
        res.writeHead(200, { 'Content-Type': hit.type, 'Accept-Ranges': 'bytes' }).end(data);
      }
    });
  });
}

if (require.main === module) {
  const mobile = process.argv.includes('--wifi');
  const port = Number(process.env.NUSA_PORT || (mobile ? 4189 : 4188));
  createServer(__dirname).listen(port, mobile ? '0.0.0.0' : '127.0.0.1', () => {
    console.log('Nusanésia · http://127.0.0.1:' + port);
    if (mobile) {
      const interfaces = require('node:os').networkInterfaces();
      for (const addresses of Object.values(interfaces)) {
        for (const address of addresses || []) {
          if (address.family === 'IPv4' && !address.internal) {
            console.log('Ponsel pada Wi-Fi yang sama · http://' + address.address + ':' + port);
          }
        }
      }
    }
  });
}

module.exports = { createServer, resolveRequest };
