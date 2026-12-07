// Local development server: runs worker/worker.js against an in-memory D1 (node:sqlite) and R2
// (a Map), and serves the website from the repository root on the same port.
//   node tests/dev-server.mjs [port] [--seed]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import worker from '../worker/worker.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const PORT = Number(process.argv[2]) || 8787;

export function fakeD1(file = ':memory:') {
  const sql = new DatabaseSync(file);
  sql.exec(fs.readFileSync(path.join(ROOT, 'worker/schema.sql'), 'utf8'));
  const stmt = (q) => {
    let args = [];
    const self = {
      bind(...a) { args = a; return self; },
      async all() { return { results: sql.prepare(q).all(...args) }; },
      async first() { return sql.prepare(q).get(...args) || null; },
      async run() { const r = sql.prepare(q).run(...args); return { meta: { changes: r.changes } }; },
      _run() { const p = sql.prepare(q); return /^\s*(select|with)/i.test(q) ? p.all(...args) : p.run(...args); },
    };
    return self;
  };
  return {
    sql,
    prepare: stmt,
    async batch(list) {
      sql.exec('BEGIN');
      try { const out = list.map((s) => s._run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
}

export function fakeR2() {
  const m = new Map();
  return {
    m,
    async put(k, v, o) { m.set(k, { body: Buffer.from(v), type: o && o.httpMetadata && o.httpMetadata.contentType }); },
    async get(k) { const x = m.get(k); return x ? { body: x.body, writeHttpMetadata: (h) => h.set('content-type', x.type || 'application/octet-stream') } : null; },
    async delete(keys) { [].concat(keys).forEach((k) => m.delete(k)); },
  };
}
export function fakeKV() {
  const m = new Map();
  return {
    m,
    async put(k, v, o) { m.set(k, { v: Buffer.from(v), meta: o && o.metadata }); },
    async getWithMetadata(k) { const x = m.get(k); return x ? { value: x.v.buffer.slice(x.v.byteOffset, x.v.byteOffset + x.v.length), metadata: x.meta } : { value: null, metadata: null }; },
    async delete(k) { m.delete(k); },
  };
}

export function hashPw(pw, iter = 10000) {
  const salt = randomBytes(16);
  return `pbkdf2$${iter}$${salt.toString('base64')}$${pbkdf2Sync(pw, salt, iter, 32, 'sha256').toString('base64')}`;
}

export function makeEnv(port) {
  const DB = fakeD1();
  DB.sql.prepare('UPDATE settings SET admin_pass_hash = ? WHERE id = 1').run(hashPw('Test-Admin-1'));
  return {
    DB, ...(process.env.USE_R2 ? { FILES: fakeR2() } : { KV: fakeKV() }), PUBLIC_URL: `http://localhost:${port}`, SITE_URL: `http://localhost:${port}/attendance/`,
    ALLOWED_ORIGINS: `http://localhost:${port}`, HASH_ITER: '1000', PIN_KEY: randomBytes(32).toString('base64'), FILE_KEY: 'test-file-key',
    BREVO_SENDER: 'hr@example.com',
  };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };

export function start(port = PORT, env = makeEnv(port)) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    if (url.pathname === '/api' || url.pathname.startsWith('/files/') || url.pathname === '/health') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), env);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
      return;
    }
    let p = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
    if (!fs.existsSync(p)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(p).pipe(res);
  });
  return new Promise((ok) => server.listen(port, () => ok({ server, env })));
}

if (process.argv[1] && process.argv[1].endsWith('dev-server.mjs')) {
  start().then(() => console.log(`dev server on http://localhost:${PORT}  (admin / Test-Admin-1)`));
}
