// Uslub Brain · local harness: brain/server/worker.js against an in-memory D1 (node:sqlite), plus a static
// file server for the repository, on one port.
//   node tests/brain-dev.mjs [port]      → prints a test connector link and serves http://localhost:8790/brain/
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import worker from '../brain/server/worker.js';
import attWorker from '../worker/worker.js';
import { makeEnv as makeAttEnv } from './dev-server.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

// Behaves like Cloudflare D1: prepare/bind/all/first/run, and batch() returning [{ results }] in one transaction.
export function fakeD1() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(fs.readFileSync(path.join(ROOT, 'brain/server/schema.sql'), 'utf8'));
  let queries = 0;
  const stmt = (q) => {
    let args = [];
    const exec = () => {
      queries++;
      const p = sql.prepare(q);
      if (/^\s*(select|with)/i.test(q)) return { results: p.all(...args) };
      const r = p.run(...args);
      return { results: [], meta: { changes: Number(r.changes) } };
    };
    const self = {
      bind(...a) { args = a.map((x) => (x === undefined ? null : typeof x === 'boolean' ? Number(x) : x)); return self; },
      async all() { return exec(); },
      async first() { return exec().results[0] || null; },
      async run() { return exec(); },
      _exec: exec,
    };
    return self;
  };
  return {
    sql,
    get queries() { return queries; },
    prepare: stmt,
    async batch(list) {
      sql.exec('BEGIN');
      try { const out = list.map((s) => s._exec()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; }
    },
  };
}

export function makeEnv(port = 8790) {
  return {
    DB: fakeD1(), PUBLIC_URL: `http://localhost:${port}`, DASH_URL: `http://localhost:${port}/brain/`,
    ALLOWED_ORIGINS: `http://localhost:${port}`, HASH_ITER: '1000', BRAIN_SECRET: 'test-secret',
  };
}

// Link a local attendance worker (worker/worker.js on its own in-memory D1) the way production does:
// a service binding plus one shared key (ATTENDANCE_KEY here = BRAIN_SERVICE_KEY there).
export function attachAttendance(env, key = 'svc_' + randomBytes(16).toString('base64url')) {
  const attEnv = makeAttEnv(8899);
  attEnv.BRAIN_SERVICE_KEY = key;
  env.ATTENDANCE = { fetch: (req) => attWorker.fetch(req, attEnv) };
  env.ATTENDANCE_KEY = key;
  return attEnv;
}

export function addBrain(env, spec = ['مشاري الغامدي', 'Meshari Alghamdi', 'الرئيس التنفيذي', 'Chief Executive Officer (CEO)']) {
  const key = randomBytes(32).toString('base64url');
  const id = 'b_' + randomBytes(6).toString('hex');
  env.DB.sql.prepare('INSERT INTO brains (id, owner_ar, owner_en, title_ar, title_en, key_hash, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(id, ...spec, createHash('sha256').update(key).digest('hex'), new Date().toISOString());
  return { id, key };
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };

export function start(port = 8790, env = makeEnv(port)) {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://localhost:${port}`);
    const p = url.pathname;
    if (p === '/api' || p === '/mcp' || p.startsWith('/mcp/') || p.startsWith('/.well-known/') || ['/register', '/authorize', '/token', '/health'].includes(p)) {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const r = await worker.fetch(new Request(url, { method: req.method, headers: req.headers, body: ['POST', 'PUT'].includes(req.method) ? Buffer.concat(chunks) : undefined, redirect: 'manual' }), env, { waitUntil() {} });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    let f = path.join(ROOT, decodeURIComponent(p));
    if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok) => server.listen(port, () => ok({ server, env })));
}

if (process.argv[1] && process.argv[1].endsWith('brain-dev.mjs')) {
  const port = Number(process.argv[2]) || 8790;
  start(port).then(({ env }) => {
    const { key } = addBrain(env);
    attachAttendance(env);
    env.DB.sql.prepare("UPDATE brains SET attendance_access = 'full'").run();
    console.log(`brain dev server on http://localhost:${port}/brain/`);
    console.log(`connector link: http://localhost:${port}/mcp/${key}`);
  });
}
