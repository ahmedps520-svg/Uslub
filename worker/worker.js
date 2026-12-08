/* Uslub Al-Umran · Attendance — Cloudflare Worker (free plan).
 *
 * One endpoint, POST /api with { action, ...args }. Employees sign in with their national ID /
 * Iqama + PIN; HR signs in with a username + password. Every check-in/out carries a live selfie
 * and the phone's GPS position, and is accepted only inside the office area (geofence around the
 * office pin, GPS accuracy taken into account). Refused attempts are logged for HR.
 *
 * Bindings (worker/deploy.py): DB (D1), FILES (R2) or KV (Workers KV) for photos/PDFs, vars PUBLIC_URL, SITE_URL, ALLOWED_ORIGINS,
 * HASH_ITER; secrets PIN_KEY, FILE_KEY, BREVO_API_KEY (set in the Cloudflare dashboard).
 */

const MAX_PHOTO_BYTES = 600 * 1024;
const MAX_PDF_BYTES = 12 * 1024 * 1024;
const ACC_TOLERANCE = 75;   // up to this much GPS uncertainty (m) is added to the office radius
const WEAK_GPS = 150;       // accuracy worse than this (m) cannot prove someone is away
const enc = new TextEncoder();
let ITER = 10000;           // PBKDF2 rounds (HASH_ITER); Workers allow at most 100,000

class Fail extends Error {
  constructor(code, status = 400, extra) { super(code); this.status = status; this.extra = extra; }
}

/* ───────── small helpers ───────── */
const b64 = (buf) => Buffer.from(buf).toString('base64');
const hex = (buf) => Buffer.from(buf).toString('hex');
const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const addMs = (ms) => new Date(Date.now() + ms).toISOString();
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const newToken = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const str = (v, max = 120) => (v === null || v === undefined ? null : String(v).trim().slice(0, max) || null);
const validHm = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const hmToMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
const digits = (v) => String(v == null ? '' : v)
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
  .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/\D/g, '');
const phoneKey = (v) => { const d = digits(v); return d.length >= 9 ? d.slice(-9) : null; };
const sameUser = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const escHtml = (v) => String(v == null ? '' : v).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function localParts(tz, d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(d).map((x) => [x.type, x.value]));
  const hour = p.hour === '24' ? '00' : p.hour;
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: Number(hour) * 60 + Number(p.minute) };
}
function addDays(iso, n) {
  const d = new Date(iso + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const weekendList = (s) => String(s.weekend_days == null ? '5,6' : s.weekend_days).split(',').filter((x) => x !== '').map(Number);
// UTC instant for a local wall-clock time on a date (HR corrections are typed in local time).
function localToIso(tz, date, hm) {
  const guess = Date.parse(`${date}T${hm}:00Z`);
  const lp = localParts(tz, new Date(guess));
  const diff = (Date.parse(`${lp.date}T00:00:00Z`) + lp.minutes * 60000) - guess;
  return new Date(guess - diff).toISOString();
}

// Great-circle distance in metres.
function distanceM(lat1, lng1, lat2, lng2) {
  const R = 6371000, r = (x) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
// Which office is this position in? The candidates are the employee's own office, or every office
// when the employee has none. Accuracy is the phone's own uncertainty radius. Returns the matching
// office, or (when refused) the nearest candidate with its distance.
function fence(offices, e, lat, lng, acc) {
  let cand = offices || [];
  if (e && e.office_id) { const own = cand.filter((o) => o.id === e.office_id); if (own.length) cand = own; }
  if (!cand.length) return { ok: true, distance: null, office: null, configured: false };
  const a = acc != null && isFinite(acc) ? Math.max(0, acc) : WEAK_GPS;
  let best = null;
  for (const o of cand) {
    const d = Math.round(distanceM(Number(o.lat), Number(o.lng), lat, lng));
    const radius = Number(o.radius) || 250;
    const r = { office: o, distance: d, radius, inside: d <= radius + Math.min(a, ACC_TOLERANCE), margin: d - radius };
    if (!best || (r.inside && !best.inside) || (r.inside === best.inside && r.margin < best.margin)) best = r;
  }
  if (best.inside) return { ok: true, distance: best.distance, office: best.office, configured: true };
  const out = { ok: false, distance: best.distance, accuracy: Math.round(a), radius: best.radius, office: best.office,
    office_name: best.office.name, office_name_en: best.office.name_en || null };
  // Far by the reading, but the reading itself is too vague to be sure: ask for a better fix.
  out.reason = a > WEAK_GPS && best.distance - a <= best.radius ? 'location_weak' : 'out_of_range';
  return out;
}

// Weekly schedule: { "0": ["08:00","17:00"], … } keyed by weekday (0 = Sunday); a missing day is a day off.
function parseSched(v) {
  try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; }
}
function cleanSched(v) {
  const o = parseSched(v);
  if (!o) return null;
  const out = {};
  for (let d = 0; d <= 6; d++) {
    const x = o[d];
    if (Array.isArray(x) && validHm(String(x[0])) && validHm(String(x[1]))) out[d] = [String(x[0]), String(x[1])];
  }
  return out;
}
// An employee's hours on a date: { start, end }, or null on a day off. Office schedule unless the
// employee has custom hours (then the office's working days with the employee's own times). Without an
// office: the company weekend and the employee's own times.
function schedFor(e, office, s, date) {
  const wd = weekday(date);
  const sch = office ? parseSched(office.schedule) : null;
  if (sch && Object.keys(sch).length) {
    const day = sch[wd];
    if (!day) return null;
    return Number(e.custom_hours) ? { start: e.shift_start, end: e.shift_end } : { start: day[0], end: day[1] };
  }
  if (weekendList(s).includes(wd)) return null;
  return { start: e.shift_start, end: e.shift_end };
}
const officeOf = (offs, id) => (id ? offs.find((o) => o.id === id) || null : null);

// Flexible shifts: an office may offer several start/end pairs ([["10:00","18:00"],["11:00","19:00"]]);
// the employee picks one each day at check-in, and lateness counts against the shift picked.
function parseShifts(v) {
  try {
    const a = typeof v === 'string' ? JSON.parse(v) : v;
    return Array.isArray(a) ? a.filter((x) => Array.isArray(x) && validHm(String(x[0])) && validHm(String(x[1]))).slice(0, 4).map((x) => [String(x[0]), String(x[1])]) : [];
  } catch { return []; }
}
// Every shift the employee may pick on a date ([] = day off); the first one is the default.
function shiftsFor(e, office, s, date) {
  const base = schedFor(e, office, s, date);
  if (!base) return [];
  if (office && !Number(e.custom_hours)) {
    const opts = parseShifts(office.shifts);
    if (opts.length) return opts.map(([start, end]) => ({ start, end }));
  }
  return [base];
}
const pickShift = (opts, i) => opts[Math.max(0, Math.min(opts.length - 1, Number(i) || 0))] || null;
// The latest a shift may start today: until then an employee without a check-in is "not yet", not absent.
const lastStart = (opts) => opts.reduce((m, o) => Math.max(m, hmToMin(o.start)), 0);
const lateFor = (minutes, shift, grace) => (shift && minutes > hmToMin(shift.start) + Number(grace) ? 'late' : 'present');

// Public holidays / long weekends (for everyone, or one office) and approved leave.
const holidayOn = (hols, officeId, date) => hols.find((h) => h.date_from <= date && h.date_to >= date && (!h.office_id || h.office_id === officeId)) || null;
const leaveOn = (leaves, empId, date) => leaves.find((l) => l.employee_id === empId && l.status === 'approved' && l.date_from <= date && l.date_to >= date) || null;
const LEAVE_KINDS = ['annual', 'emergency', 'unpaid', 'other'];

/* ───────── secrets: PBKDF2 hashes, AES-GCM for PINs ───────── */
async function pbkdf2(secret, salt, iter) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, key, 256);
}
async function hashSecret(secret) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(secret, salt, ITER))}`;
}
async function verifySecret(secret, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [kind, iter, salt, hash] = stored.split('$');
  if (kind !== 'pbkdf2') return false;
  let got;
  try { got = Buffer.from(await pbkdf2(secret, Buffer.from(salt, 'base64'), Number(iter))); } catch { return false; }
  const want = Buffer.from(hash, 'base64');
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < got.length; i++) diff |= got[i] ^ want[i];
  return diff === 0;
}
let pinKeyP = null;
function pinKey(env) {
  if (!env.PIN_KEY) return Promise.resolve(null);
  if (!pinKeyP) pinKeyP = crypto.subtle.importKey('raw', Buffer.from(env.PIN_KEY, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return pinKeyP;
}
async function encryptPin(env, pin) {
  const key = await pinKey(env);
  if (!key) return null;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `v1:${b64(iv)}:${b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(pin)))}`;
}
async function decryptPin(env, stored) {
  try {
    const key = await pinKey(env);
    if (!key || !stored) return null;
    const [, iv, ct] = stored.split(':');
    return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64') }, key, Buffer.from(ct, 'base64')));
  } catch { return null; }
}
const randomPin = () => String(1000 + rand(9000));
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newRecoveryCode() {
  const c = Array.from(crypto.getRandomValues(new Uint8Array(12)), (x) => RECOVERY_ALPHABET[x % RECOVERY_ALPHABET.length]).join('');
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8)}`;
}
const cleanCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

/* ───────── database (D1) + files (R2) ───────── */
function makeDb(env) {
  const D = env.DB;
  const norm = (a) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
  const st = (sql, a) => D.prepare(sql).bind(...norm(a));
  const wrap = async (p, sql) => {
    try { return await p; } catch (e) {
      const msg = String((e && e.message) || e);
      console.error('d1', msg, sql.slice(0, 160));
      if (/UNIQUE constraint/i.test(msg)) throw new Fail('conflict', 409);
      throw new Fail('server_error', 500);
    }
  };
  const db = {
    env,
    all: async (sql, ...a) => ((await wrap(st(sql, a).all(), sql)).results || []),
    first: async (sql, ...a) => (await wrap(st(sql, a).first(), sql)) || null,
    run: (sql, ...a) => wrap(st(sql, a).run(), sql),
    batch: (list) => (list.length ? wrap(D.batch(list.map(([sql, ...a]) => st(sql, a))), 'batch') : Promise.resolve([])),
    // INSERT one row (or many, chunked under D1's 100 bound values per statement)
    async insert(table, rows) {
      rows = Array.isArray(rows) ? rows : [rows];
      if (!rows.length) return;
      const cols = Object.keys(rows[0]);
      const per = Math.max(1, Math.floor(100 / cols.length));
      const stmts = [];
      for (let i = 0; i < rows.length; i += per) {
        const part = rows.slice(i, i + per);
        stmts.push([`INSERT INTO ${table} (${cols.join(',')}) VALUES ${part.map(() => `(${cols.map(() => '?').join(',')})`).join(',')}`,
          ...part.flatMap((r) => cols.map((c) => r[c]))]);
      }
      await db.batch(stmts);
    },
    update(table, patch, where, ...args) {
      const keys = Object.keys(patch);
      if (!keys.length) return Promise.resolve();
      return db.run(`UPDATE ${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE ${where}`, ...keys.map((k) => patch[k]), ...args);
    },
    async upload(path, bytes, type) {
      try { await blobs(env).put(path, bytes, type); }
      catch (e) { console.error('file put', e && e.message); throw new Fail('upload_failed', 500); }
    },
    async signed(path, seconds = 3600) {
      if (!path) return null;
      const exp = Math.floor(Date.now() / 1000) + seconds;
      const sig = await hmac(env.FILE_KEY, `${path}|${exp}`);
      return `${env.PUBLIC_URL}/files/${path.split('/').map(encodeURIComponent).join('/')}?exp=${exp}&sig=${sig}`;
    },
    removeFiles(paths) {
      paths = paths.filter(Boolean);
      if (!paths.length) return Promise.resolve();
      return blobs(env).del(paths).catch(() => {});
    },
  };
  return db;
}

// File storage: R2 (FILES) when the account has it, otherwise Workers KV (KV) — both free tiers.
// KV values carry their content type as metadata.
function blobs(env) {
  if (env.FILES) return {
    put: (k, b, type) => env.FILES.put(k, b, { httpMetadata: { contentType: type } }),
    get: async (k) => { const o = await env.FILES.get(k); return o && { body: o.body, type: o.httpMetadata && o.httpMetadata.contentType }; },
    del: (ks) => env.FILES.delete(ks),
  };
  return {
    put: (k, b, type) => env.KV.put(k, b, { metadata: { type } }),
    get: async (k) => { const r = await env.KV.getWithMetadata(k, { type: 'arrayBuffer' }); return r && r.value ? { body: r.value, type: r.metadata && r.metadata.type } : null; },
    del: (ks) => Promise.all(ks.map((k) => env.KV.delete(k))),
  };
}

async function serveFile(env, url) {
  const key = url.pathname.slice('/files/'.length).split('/').map(decodeURIComponent).join('/');
  const exp = Number(url.searchParams.get('exp'));
  const sig = url.searchParams.get('sig') || '';
  if (!exp || exp < Date.now() / 1000) return new Response('Link expired', { status: 403 });
  if (sig !== await hmac(env.FILE_KEY, `${key}|${exp}`)) return new Response('Forbidden', { status: 403 });
  const obj = await blobs(env).get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  h.set('content-type', obj.type || 'application/octet-stream');
  h.set('cache-control', 'private, max-age=600');
  h.set('x-content-type-options', 'nosniff');
  return new Response(obj.body, { headers: h });
}

/* ───────── settings, sessions, rate limits ───────── */
let settingsCache = null;
async function settings(db, fresh = false) {
  if (!fresh && settingsCache && Date.now() - settingsCache.t < 20e3) return settingsCache.v;
  const v = (await db.first('SELECT * FROM settings WHERE id = 1')) || {};
  settingsCache = { v, t: Date.now() };
  return v;
}
let officesCache = null;
async function offices(db, fresh = false) {
  if (!fresh && officesCache && Date.now() - officesCache.t < 20e3) return officesCache.v;
  const v = await db.all('SELECT * FROM offices ORDER BY sort, created_at');
  officesCache = { v, t: Date.now() };
  return v;
}
async function saveSettings(db, patch) {
  await db.update('settings', patch, 'id = 1');
  settingsCache = null;
}

async function checkRate(db, ident, max, windowMs) {
  const r = await db.first('SELECT COUNT(*) AS n FROM login_attempts WHERE ident = ? AND at >= ?', ident, new Date(Date.now() - windowMs).toISOString());
  if (r && r.n >= max) throw new Fail('too_many_attempts', 429);
}
const recordFail = (db, ident) => db.run('INSERT INTO login_attempts (ident, at) VALUES (?, ?)', ident, nowIso());
const clearFails = (db, ident) => db.run('DELETE FROM login_attempts WHERE ident = ?', ident);

async function newSession(db, kind, employeeId, ttlMs, meta) {
  const token = newToken();
  await db.batch([
    ['DELETE FROM sessions WHERE expires_at < ?', nowIso()],
    ['DELETE FROM login_attempts WHERE at < ?', addMs(-86400e3)],
    ['INSERT INTO sessions (token_hash, kind, employee_id, expires_at, created_at, device, ip) VALUES (?,?,?,?,?,?,?)',
      await sha256(token), kind, employeeId, addMs(ttlMs), nowIso(), str(meta.ua, 300), str(meta.ip, 60)],
  ]);
  return token;
}
async function session(db, token, kind) {
  if (!token || typeof token !== 'string' || token.length > 100) throw new Fail('unauthorized', 401);
  const s = await db.first('SELECT * FROM sessions WHERE token_hash = ? AND kind = ?', await sha256(token), kind);
  if (!s || s.expires_at < nowIso()) throw new Fail('unauthorized', 401);
  return s;
}
async function requireEmployee(db, token) {
  const s = await session(db, token, 'employee');
  const e = await db.first('SELECT * FROM employees WHERE id = ?', s.employee_id);
  if (!e || !Number(e.active)) throw new Fail('unauthorized', 401);
  return e;
}
// HR sign-in, or the Uslub Brain service key (checked in handleApi, limited to SERVICE_ACTIONS).
const requireAdmin = (db, token) => (db.service ? Promise.resolve({ kind: 'admin', service: true }) : session(db, token, 'admin'));

function deviceLabel(ua) {
  ua = String(ua || '');
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android'
    : /Windows/.test(ua) ? 'Windows' : /Macintosh|Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '—';
  const br = /EdgA?\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /CriOS|Chrome\//.test(ua) ? 'Chrome'
    : /FxiOS|Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  return br ? `${os} · ${br}` : os;
}

/* ───────── email (Brevo) ───────── */
async function sendEmail(env, s, { to, subject, text, html }) {
  const sender = s.email_sender || env.BREVO_SENDER;
  if (!env.BREVO_API_KEY || !sender) throw new Fail('email_not_configured', 503);
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: s.company_en || 'Uslub Al-Umran', email: sender },
      to: [{ email: to }], subject, htmlContent: html, textContent: text,
    }),
  });
  if (!res.ok) {
    console.error('brevo', res.status, (await res.text()).slice(0, 300));
    throw new Fail('email_failed', 502);
  }
  return 'accepted';
}
function maskEmail(e) {
  const [u, d] = String(e || '').split('@');
  if (!d) return '';
  return (u.length <= 2 ? u[0] + '*' : u[0] + '*'.repeat(Math.min(6, u.length - 2)) + u[u.length - 1]) + '@' + d;
}

const MAIL = { gold: '#af8c54', ink: '#1f2022', muted: '#6d6e71', line: '#e7e3dc', bg: '#f4f2ee', paper: '#faf9f6' };
const MAIL_AR = "'IBM Plex Sans Arabic',Tahoma,'Segoe UI',Arial,sans-serif";
const MAIL_EN = "'IBM Plex Sans','Segoe UI',Helvetica,Arial,sans-serif";
function mailTime(s, lang = 'ar') {
  try {
    return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { timeZone: s.timezone, dateStyle: 'full', timeStyle: 'short' }).format(new Date());
  } catch { return nowIso().slice(0, 16).replace('T', ' '); }
}
function mailTable(rows) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;margin:0 0 22px">
${rows.map(([k, v]) => `<tr><td style="padding:11px 0;border-bottom:1px solid ${MAIL.line};font:13px ${MAIL_AR};color:${MAIL.muted};white-space:nowrap" width="1%">${escHtml(k)}</td><td style="padding:11px 0 11px 0;padding-right:18px;border-bottom:1px solid ${MAIL.line};font:600 14px ${MAIL_AR};color:${MAIL.ink};text-align:left" dir="auto">${escHtml(v)}</td></tr>`).join('')}
</table>`;
}
const mailP = (html) => `<p style="margin:0 0 18px;font:15px/1.85 ${MAIL_AR};color:#3a3b3d">${html}</p>`;
function mailLayout(env, s, { eyebrow, title, preheader, bodyHtml, enHtml, button }) {
  const site = String(env.SITE_URL || '').replace(/\/?$/, '/');
  const btn = button ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px"><tr><td style="background:${MAIL.ink};border-radius:10px">
  <a href="${escHtml(button.url)}" style="display:inline-block;padding:13px 26px;font:600 14px ${MAIL_AR};color:#ffffff;text-decoration:none">${escHtml(button.label)}</a></td></tr></table>` : '';
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><title>${escHtml(title)}</title></head>
<body style="margin:0;padding:0;background:${MAIL.bg}">
<div style="display:none;max-height:0;overflow:hidden">${escHtml(preheader || title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${MAIL.bg}"><tr><td align="center" style="padding:36px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid ${MAIL.line};border-radius:4px">
<tr><td style="height:4px;background:${MAIL.gold};font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td style="padding:30px 36px 8px" align="right">
  <img src="${site}assets/brand/logo-email.png" width="150" alt="${escHtml(s.company_en)}" style="display:block;border:0;width:150px;height:auto">
</td></tr>
<tr><td style="padding:22px 36px 6px;text-align:right" dir="rtl">
  <div style="font:600 11px ${MAIL_EN};letter-spacing:3px;color:${MAIL.gold};text-transform:uppercase;margin:0 0 10px" dir="ltr" align="right">${escHtml(eyebrow || 'ATTENDANCE')}</div>
  <h1 style="margin:0 0 14px;font:600 23px/1.45 ${MAIL_AR};color:${MAIL.ink}">${escHtml(title)}</h1>
  <div style="width:48px;height:2px;background:${MAIL.gold};margin:0 0 22px"></div>
  ${bodyHtml}${btn}
</td></tr>
${enHtml ? `<tr><td style="padding:0 36px 28px"><div style="border-top:1px solid ${MAIL.line};padding-top:18px;font:13px/1.75 ${MAIL_EN};color:${MAIL.muted};text-align:left" dir="ltr">${enHtml}</div></td></tr>` : ''}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr><td style="padding:20px 10px;text-align:center;font:12px/1.9 ${MAIL_AR};color:${MAIL.muted}">
  <div style="color:${MAIL.ink};font-weight:600">${escHtml(s.company_ar)}</div>
  <div dir="ltr" style="font-family:${MAIL_EN}">${escHtml(s.company_en)}</div>
  <div>رسالة آلية من نظام الحضور · Automated message, please do not reply</div>
</td></tr></table>
</td></tr></table></body></html>`;
}

function codeEmail(env, s, code, minutes) {
  const bodyHtml = `${mailP('طُلب استرداد كلمة مرور لوحة الموارد البشرية. أدخل الرمز التالي لاختيار كلمة مرور جديدة:')}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px"><tr><td align="center" style="background:${MAIL.paper};border:1px solid ${MAIL.line};padding:22px 10px">
<div dir="ltr" style="font:600 36px/1.2 'SF Mono',Menlo,Consolas,monospace;letter-spacing:10px;color:${MAIL.ink};padding-left:10px">${code}</div>
<div style="margin-top:8px;font:12px ${MAIL_AR};color:${MAIL.muted}">صالح ${minutes} دقائق · لمرة واحدة</div></td></tr></table>
${mailP('إذا لم تطلب هذا الرمز فتجاهل الرسالة، ولن يتغير شيء. لا تشارك الرمز مع أي أحد.')}`;
  return {
    subject: `${code} · رمز استرداد كلمة المرور | Password recovery`,
    text: `رمز استرداد كلمة المرور: ${code} (صالح ${minutes} دقائق)\nPassword recovery code: ${code} (valid ${minutes} minutes)`,
    html: mailLayout(env, s, { eyebrow: 'Account security', title: 'رمز استرداد كلمة المرور', preheader: `${code}`, bodyHtml,
      enHtml: `<b style="color:${MAIL.ink}">Password recovery code: <span dir="ltr">${code}</span></b><br>Valid for ${minutes} minutes, once. If you did not ask for it, ignore this email.` }),
  };
}
function testEmail(env, s) {
  const bodyHtml = `${mailP('وصلت هذه الرسالة من لوحة الموارد البشرية، وهذا يعني أن البريد يعمل وأن التنبيهات ورموز الاسترداد ستصل إلى هذا العنوان.')}
${mailTable([['المستلم', s.company_email || ''], ['وقت الإرسال', mailTime(s)]])}`;
  return {
    subject: 'رسالة تجريبية · Test email ✓',
    text: 'البريد يعمل. Email is working.',
    html: mailLayout(env, s, { eyebrow: 'Test message', title: 'البريد يعمل بشكل صحيح', bodyHtml,
      button: { label: 'فتح لوحة الموارد البشرية', url: `${String(env.SITE_URL || '').replace(/\/?$/, '/')}admin.html` },
      enHtml: '<b style="color:#1f2022">Email is set up correctly.</b> Alerts and recovery codes will reach this inbox.' }),
  };
}
function loginAlertEmail(env, s, meta) {
  const dev = deviceLabel(meta.ua), when = mailTime(s);
  const bodyHtml = `${mailP('تم تسجيل الدخول إلى لوحة الموارد البشرية الآن:')}
${mailTable([['الوقت', when], ['الجهاز', dev], ['عنوان IP', meta.ip || '—']])}
${mailP('<b>لم تكن أنت؟</b> غيّر كلمة المرور فوراً من الإعدادات ← الأمان، وسيُسجَّل الخروج من جميع الأجهزة الأخرى.')}`;
  return {
    subject: 'تسجيل دخول جديد إلى لوحة الموارد البشرية | New sign-in',
    text: `تسجيل دخول جديد: ${when} · ${dev} · ${meta.ip || ''}`,
    html: mailLayout(env, s, { eyebrow: 'Security alert', title: 'تسجيل دخول جديد', bodyHtml,
      enHtml: `<b style="color:#1f2022">New sign-in to the HR dashboard</b><br>${escHtml(dev)} · ${escHtml(meta.ip || '')}<br>If this wasn't you, change the password in Settings → Security.` }),
  };
}
const LEAVE_AR = { annual: 'إجازة سنوية', emergency: 'إجازة اضطرارية', unpaid: 'إجازة بدون راتب', other: 'إجازة أخرى' };
function leaveEmail(env, s, e, l) {
  const days = Math.round((Date.parse(l.date_to) - Date.parse(l.date_from)) / 86400e3) + 1;
  const bodyHtml = `${mailP(`أرسل <b>${escHtml(e.name)}</b> طلب إجازة جديد بانتظار موافقتك:`)}
${mailTable([['النوع', LEAVE_AR[l.kind] || l.kind], ['من', l.date_from], ['إلى', l.date_to], ['عدد الأيام', String(days)], ['السبب', l.reason || '—']])}`;
  return {
    subject: `طلب إجازة: ${e.name} · ${l.date_from} | Leave request`,
    text: `طلب إجازة من ${e.name}: ${l.date_from} → ${l.date_to} (${days})`,
    html: mailLayout(env, s, { eyebrow: 'Leave request', title: 'طلب إجازة جديد', bodyHtml,
      button: { label: 'مراجعة الطلب', url: `${String(env.SITE_URL || '').replace(/\/?$/, '/')}admin.html` },
      enHtml: `<b style="color:#1f2022">${escHtml(e.name_en || e.name)}</b> requested leave ${escHtml(l.date_from)} → ${escHtml(l.date_to)} (${days} day(s)).` }),
  };
}
function digestEmail(env, s, d) {
  const list = (title, rows) => rows.length ? `<div style="font:600 14px ${MAIL_AR};color:${MAIL.ink};margin:0 0 8px">${escHtml(title)} (${rows.length})</div>
<div style="font:14px/1.9 ${MAIL_AR};color:#3a3b3d;margin:0 0 20px">${rows.map(escHtml).join('<br>')}</div>` : '';
  const bodyHtml = `${mailTable([['الحاضرون', String(d.present)], ['المتأخرون', String(d.late.length)], ['لم يسجلوا بعد', String(d.absent.length)], ['بعذر', String(d.excused.length)]])}
${list('المتأخرون', d.late)}${list('لم يسجلوا حضورهم بعد', d.absent)}${list('بعذر معتمد', d.excused)}`;
  return {
    subject: `ملخص الحضور · ${d.date} | Attendance summary`,
    text: `الحاضرون ${d.present} · المتأخرون ${d.late.length} · لم يسجلوا ${d.absent.length}`,
    html: mailLayout(env, s, { eyebrow: 'Daily summary', title: `ملخص حضور اليوم`, preheader: `${d.present} حاضر · ${d.late.length} متأخر · ${d.absent.length} لم يسجل`, bodyHtml,
      button: { label: 'فتح لوحة الموارد البشرية', url: `${String(env.SITE_URL || '').replace(/\/?$/, '/')}admin.html` },
      enHtml: `Present ${d.present} · Late ${d.late.length} · Not checked in ${d.absent.length} · Excused ${d.excused.length}` }),
  };
}

/* ───────── decoding uploads ───────── */
function decodePhoto(v) {
  if (typeof v !== 'string' || v.length < 100) throw new Fail('photo_required');
  const m = /^data:(image\/(?:jpeg|webp));base64,(.+)$/.exec(v);
  const bytes = Buffer.from(m ? m[2] : v, 'base64');
  if (bytes.length < 2000 || bytes.length > MAX_PHOTO_BYTES) throw new Fail('photo_required');
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  const isWebp = bytes.slice(0, 4).toString() === 'RIFF' && bytes.slice(8, 12).toString() === 'WEBP';
  if (!isJpeg && !isWebp) throw new Fail('photo_required');
  return { bytes, type: isWebp ? 'image/webp' : 'image/jpeg', ext: isWebp ? 'webp' : 'jpg' };
}
function decodePdf(v) {
  if (typeof v !== 'string' || v.length < 200) throw new Fail('pdf_required');
  const m = /^data:application\/pdf;base64,(.+)$/.exec(v);
  const bytes = Buffer.from(m ? m[1] : v, 'base64');
  if (bytes.length > MAX_PDF_BYTES) throw new Fail('pdf_too_large');
  if (bytes.length < 500 || bytes.slice(0, 5).toString() !== '%PDF-') throw new Fail('pdf_required');
  return bytes;
}

/* ───────── shapes returned to the website ───────── */
function empOut(e) {
  return {
    id: e.id, code: e.code, name: e.name, name_en: e.name_en || null, national_id: e.national_id || null, phone: e.phone || null,
    email: e.email || null, job_title: e.job_title || null, department: e.department || null,
    shift_start: e.shift_start, shift_end: e.shift_end, office_id: e.office_id || null, custom_hours: !!Number(e.custom_hours),
    geofence_exempt: !!Number(e.geofence_exempt),
    active: !!Number(e.active), created_at: e.created_at,
  };
}
function officeOut(o) {
  return { id: o.id, name: o.name, name_en: o.name_en || null, address: o.address || null, lat: Number(o.lat), lng: Number(o.lng),
    radius: Number(o.radius) || 250, schedule: parseSched(o.schedule) || {}, shifts: parseShifts(o.shifts) };
}
async function excuseOut(db, x, emp) {
  return {
    id: x.id, employee_id: x.employee_id, kind: x.kind, date_from: x.date_from, date_to: x.date_to, note: x.note,
    pages: Number(x.pages), size_bytes: Number(x.size_bytes), created_at: x.created_at, status: x.status,
    reviewed_at: x.reviewed_at, review_note: x.review_note, url: await db.signed(x.path),
    name: emp ? emp.name : undefined, name_en: emp ? emp.name_en : undefined,
  };
}

// Validates employee fields. `cur` = existing row when updating (only fields present change).
async function employeeRow(db, p, cur, all, s, offs) {
  const has = (k) => Object.prototype.hasOwnProperty.call(p, k) && p[k] !== undefined && p[k] !== null;
  const others = all.filter((x) => !cur || x.id !== cur.id);
  const row = {};
  if (!cur || has('name')) { row.name = str(p.name); if (!row.name) throw new Fail('missing_fields'); }
  if (!cur || has('name_en')) row.name_en = str(p.name_en);
  if (!cur || has('national_id')) {
    const nid = digits(p.national_id);
    if (!/^\d{10}$/.test(nid)) throw new Fail('bad_national_id');
    if (others.some((x) => x.national_id === nid)) throw new Fail('duplicate_national_id');
    row.national_id = nid;
  }
  if (!cur || has('phone')) {
    const phone = str(p.phone, 30);
    const key = phone ? phoneKey(phone) : null;
    if (phone && !key) throw new Fail('bad_phone');
    if (key && others.some((x) => x.phone_key === key)) throw new Fail('duplicate_phone');
    const pd = digits(phone);
    row.phone = phone ? (/^5\d{8}$/.test(pd) ? '0' + pd : (phone.trim().startsWith('+') ? '+' : '') + pd) : null;
    row.phone_key = key;
  }
  if (!cur || has('email')) {
    const email = str(p.email, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fail('bad_email');
    row.email = email;
  }
  if (!cur || (has('code') && str(p.code, 40))) {
    let code = str(p.code, 40);
    if (!code) code = String(Math.max(100, ...all.map((x) => Number(x.code) || 0)) + 1);
    if (others.some((x) => String(x.code) === code)) throw new Fail('duplicate_code');
    row.code = code;
  }
  if (!cur || has('job_title')) row.job_title = str(p.job_title);
  if (!cur || has('department')) row.department = str(p.department);
  for (const [k, dflt] of [['shift_start', s.default_start || '08:00'], ['shift_end', s.default_end || '17:00']]) {
    const v = has(k) ? String(p[k]).slice(0, 5) : '';
    if (validHm(v)) row[k] = v; else if (!cur) row[k] = dflt;
  }
  if (!cur || has('office_id')) {
    const oid = str(p.office_id, 64);
    if (oid && !(offs || []).some((o) => o.id === oid)) throw new Fail('bad_office');
    row.office_id = oid;
  }
  if (!cur || has('geofence_exempt')) row.geofence_exempt = p.geofence_exempt === true || p.geofence_exempt === 1 || p.geofence_exempt === '1' ? 1 : 0;
  if (!cur || has('custom_hours')) row.custom_hours = p.custom_hours === true || p.custom_hours === 1 || p.custom_hours === '1' ? 1 : 0;
  if (!cur || has('active')) row.active = p.active === false || p.active === 'false' || p.active === 0 ? 0 : 1;
  const pin = has('pin') ? digits(p.pin) : '';
  if (has('pin') && String(p.pin).trim() && !/^\d{4,8}$/.test(pin)) throw new Fail('bad_pin');
  if (!cur && !pin) throw new Fail('bad_pin');
  if (pin) { row.pin_hash = await hashSecret(pin); row.pin_enc = await encryptPin(db.env, pin); row._pin = pin; }
  return row;
}

/* ───────── actions ───────── */
const actions = {
  /* ── employee ── */
  async emp_login(db, a) {
    const raw = digits(a.p_id);
    const ident = 'emp:' + (raw.slice(-10) || 'x');
    await checkRate(db, ident, 6, 10 * 60e3);
    let e = /^\d{10}$/.test(raw) ? await db.first('SELECT * FROM employees WHERE national_id = ?', raw) : null;
    if (!e && phoneKey(raw)) e = await db.first('SELECT * FROM employees WHERE phone_key = ?', phoneKey(raw));
    if (!e || !Number(e.active) || !(await verifySecret(digits(a.p_pin), e.pin_hash))) {
      await recordFail(db, ident);
      throw new Fail('invalid_login', 401);
    }
    await clearFails(db, ident);
    return { token: await newSession(db, 'employee', e.id, 90 * 86400e3, a.__meta) };
  },

  async emp_logout(db, a) {
    if (a.p_token) await db.run('DELETE FROM sessions WHERE token_hash = ?', await sha256(String(a.p_token)));
    return { ok: true };
  },

  async emp_me(db, a) {
    const [e, s, offs] = await Promise.all([requireEmployee(db, a.p_token), settings(db), offices(db)]);
    const today = localParts(s.timezone).date;
    const from = addDays(today, -62);
    const own = officeOf(offs, e.office_id);
    const week = {};
    for (let i = 0; i < 7; i++) { const d = addDays(today, i); const x = schedFor(e, own, s, d); week[weekday(d)] = x ? [x.start, x.end] : null; }
    const [hist, prints, exc, leaves, hols] = await Promise.all([
      db.all('SELECT work_date, check_in, check_out, last_in, worked_minutes, status, edited, shift_start, shift_end FROM attendance WHERE employee_id = ? AND work_date > ? ORDER BY work_date DESC', e.id, from),
      db.all('SELECT type, at, distance, source FROM punches WHERE employee_id = ? AND work_date = ? ORDER BY at', e.id, today),
      db.all("SELECT id, kind, date_from, date_to, status FROM excuses WHERE employee_id = ? AND date_to >= ? AND status != 'rejected' ORDER BY date_from DESC", e.id, from),
      db.all("SELECT id, kind, date_from, date_to, status FROM leaves WHERE employee_id = ? AND date_to >= ? AND status != 'rejected' ORDER BY date_from", e.id, from),
      db.all('SELECT id, name, name_en, date_from, date_to, office_id FROM holidays WHERE date_to >= ? AND (office_id IS NULL OR office_id = ?) ORDER BY date_from', from, e.office_id || ''),
    ]);
    return {
      shifts: shiftsFor(e, own, s, today), holidays: hols, leaves,
      employee: empOut(e), server_now: nowIso(), today_date: today,
      company: { ar: s.company_ar, en: s.company_en }, timezone: s.timezone, grace_minutes: Number(s.grace_minutes),
      weekend_days: weekendList(s), week, office: own ? officeOut(own) : null, offices: offs.map(officeOut),
      today: hist.find((h) => h.work_date === today) || null, today_punches: prints, history: hist, excuses: exc,
    };
  },

  // Check-in / check-out: live selfie + GPS position inside the office area.
  async emp_punch(db, a) {
    const [e, s, offs] = await Promise.all([requireEmployee(db, a.p_token), settings(db), offices(db)]);
    const type = a.p_type;
    if (type !== 'in' && type !== 'out') throw new Fail('bad_type');
    const lat = num(a.p_lat), lng = num(a.p_lng), acc = num(a.p_accuracy);
    if (lat === null || lng === null || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Fail('location_required');
    const accuracy = acc !== null && isFinite(acc) ? Math.round(acc) : null;
    let f = fence(offs, e, lat, lng, accuracy);
    // Employees HR allows to work away from the office: accepted anywhere, distance still recorded.
    if (!f.ok && Number(e.geofence_exempt)) f = { ok: true, distance: f.distance, office: null, exempt: true };
    if (!f.ok) {
      await db.insert('geo_rejects', { id: uuid(), employee_id: e.id, at: nowIso(), type, lat, lng, accuracy, distance: f.distance, reason: f.reason, device: str(a.__meta.ua, 300), office_id: f.office.id });
      throw new Fail(f.reason, 403, { distance: f.distance, accuracy: f.accuracy, radius: f.radius, office_name: f.office_name, office_name_en: f.office_name_en });
    }
    const officeId = f.office ? f.office.id : null;
    const photo = decodePhoto(a.p_photo);
    const local = localParts(s.timezone);
    const rec = await db.first('SELECT * FROM attendance WHERE employee_id = ? AND work_date = ?', e.id, local.date);
    const isIn = !!(rec && rec.last_in);
    if (type === 'in' && isIn) throw new Fail('already_checked_in');
    if (type === 'out' && !isIn) throw new Fail('not_checked_in');

    const at = nowIso();
    const path = `selfies/${e.id}/${local.date}-${type}-${hex(crypto.getRandomValues(new Uint8Array(4)))}.${photo.ext}`;
    await db.upload(path, photo.bytes, photo.type);
    const punch = ['INSERT INTO punches (id, employee_id, work_date, type, at, lat, lng, accuracy, distance, photo, office_id) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      uuid(), e.id, local.date, type, at, lat, lng, accuracy, f.distance, path, officeId];
    let day;
    if (type === 'in' && !rec) {
      const shift = pickShift(shiftsFor(e, officeOf(offs, e.office_id) || f.office, s, local.date), a.p_shift);
      const status = lateFor(local.minutes, shift, s.grace_minutes);
      day = ['INSERT INTO attendance (id, employee_id, work_date, check_in, last_in, worked_minutes, status, in_photo, in_distance, office_id, shift_start, shift_end) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)',
        uuid(), e.id, local.date, at, at, status, path, f.distance, officeId, shift ? shift.start : null, shift ? shift.end : null];
    } else if (type === 'in') {
      day = ['UPDATE attendance SET last_in = ?, check_out = NULL WHERE id = ?', at, rec.id];
    } else {
      const minutes = Math.max(0, Math.round((Date.parse(at) - Date.parse(rec.last_in)) / 60000));
      day = ['UPDATE attendance SET check_out = ?, last_in = NULL, worked_minutes = worked_minutes + ?, out_photo = ?, out_distance = ? WHERE id = ?',
        at, minutes, path, f.distance, rec.id];
    }
    try { await db.batch([punch, day]); } catch (err) {
      db.removeFiles([path]);
      if (err.status === 409) throw new Fail('already_checked_in');
      throw err;
    }
    const row = await db.first('SELECT check_in, check_out, worked_minutes, status, shift_start, shift_end FROM attendance WHERE employee_id = ? AND work_date = ?', e.id, local.date);
    return { ok: true, type, at, distance: f.distance, office_id: officeId, ...row };
  },

  // Change today's shift after checking in (e.g. picked 10–6 but staying 11–7). Lateness is re-checked.
  async emp_set_shift(db, a) {
    const [e, s, offs] = await Promise.all([requireEmployee(db, a.p_token), settings(db), offices(db)]);
    const local = localParts(s.timezone);
    const rec = await db.first('SELECT * FROM attendance WHERE employee_id = ? AND work_date = ?', e.id, local.date);
    const opts = shiftsFor(e, officeOf(offs, e.office_id || (rec && rec.office_id)), s, local.date);
    const shift = pickShift(opts, a.p_shift);
    if (!shift) throw new Fail('no_shift');
    if (!rec || !rec.check_in) return { ok: true, shift };
    const status = lateFor(localParts(s.timezone, new Date(rec.check_in)).minutes, shift, s.grace_minutes);
    await db.update('attendance', { shift_start: shift.start, shift_end: shift.end, status }, 'id = ?', rec.id);
    return { ok: true, shift, status };
  },

  async emp_client_log(db, a) {
    const e = await requireEmployee(db, a.p_token);
    const r = await db.first('SELECT COUNT(*) AS n FROM client_logs WHERE employee_id = ? AND at >= ?', e.id, addMs(-86400e3));
    if (r && r.n >= 30) return { ok: true };
    await db.insert('client_logs', { id: uuid(), employee_id: e.id, at: nowIso(), kind: str(a.p_kind, 40) || 'location',
      code: str(a.p_code, 20), message: str(a.p_message, 200), device: str(a.__meta.ua, 300), platform: str(a.p_platform, 40), permission: str(a.p_permission, 20) });
    return { ok: true };
  },

  async emp_history(db, a) {
    const e = await requireEmployee(db, a.p_token);
    if (!validDate(a.p_from) || !validDate(a.p_to)) throw new Fail('missing_fields');
    const [days, exc] = await Promise.all([
      db.all('SELECT work_date, check_in, check_out, last_in, worked_minutes, status, edited, shift_start, shift_end FROM attendance WHERE employee_id = ? AND work_date BETWEEN ? AND ? ORDER BY work_date', e.id, a.p_from, a.p_to),
      db.all("SELECT id, kind, date_from, date_to, status FROM excuses WHERE employee_id = ? AND date_to >= ? AND date_from <= ? AND status != 'rejected'", e.id, a.p_from, a.p_to),
    ]);
    const [leaves, hols] = await Promise.all([
      db.all("SELECT id, kind, date_from, date_to, status FROM leaves WHERE employee_id = ? AND date_to >= ? AND date_from <= ? AND status != 'rejected'", e.id, a.p_from, a.p_to),
      db.all('SELECT id, name, name_en, date_from, date_to FROM holidays WHERE date_to >= ? AND date_from <= ? AND (office_id IS NULL OR office_id = ?)', a.p_from, a.p_to, e.office_id || ''),
    ]);
    return { days, excuses: exc, leaves, holidays: hols };
  },

  // Leave requests from the app: HR approves or rejects them (with a reason).
  async emp_request_leave(db, a) {
    const [e, s] = await Promise.all([requireEmployee(db, a.p_token), settings(db)]);
    if (!validDate(a.p_from) || !validDate(a.p_to) || a.p_to < a.p_from) throw new Fail('bad_dates');
    if ((Date.parse(a.p_to) - Date.parse(a.p_from)) / 86400e3 > 90) throw new Fail('bad_dates');
    if (a.p_to < addDays(localParts(s.timezone).date, -30)) throw new Fail('bad_dates');
    const recent = await db.first('SELECT COUNT(*) AS n FROM leaves WHERE employee_id = ? AND created_at >= ?', e.id, addMs(-86400e3));
    if (recent && recent.n >= 10) throw new Fail('too_many_attempts', 429);
    const overlap = await db.first("SELECT id FROM leaves WHERE employee_id = ? AND status != 'rejected' AND date_from <= ? AND date_to >= ?", e.id, a.p_to, a.p_from);
    if (overlap) throw new Fail('leave_overlap');
    const row = { id: uuid(), employee_id: e.id, kind: LEAVE_KINDS.includes(a.p_kind) ? a.p_kind : 'annual', date_from: a.p_from, date_to: a.p_to,
      reason: str(a.p_reason, 300), status: 'pending', created_by: 'employee', created_at: nowIso() };
    await db.insert('leaves', row);
    if (s.company_email) {
      try { await sendEmail(db.env, s, { to: s.company_email, ...leaveEmail(db.env, s, e, row) }); } catch (err) { console.error('leave email', err && err.message); }
    }
    return row;
  },
  async emp_leaves(db, a) {
    const e = await requireEmployee(db, a.p_token);
    return db.all('SELECT id, kind, date_from, date_to, reason, status, review_note, created_by, created_at, reviewed_at FROM leaves WHERE employee_id = ? ORDER BY date_from DESC LIMIT 60', e.id);
  },
  async emp_cancel_leave(db, a) {
    const e = await requireEmployee(db, a.p_token);
    const r = await db.run("DELETE FROM leaves WHERE id = ? AND employee_id = ? AND status = 'pending'", str(a.p_id, 64), e.id);
    if (!r || !r.meta || !r.meta.changes) throw new Fail('not_found', 404);
    return { ok: true };
  },

  async emp_upload_excuse(db, a) {
    const e = await requireEmployee(db, a.p_token);
    if (!validDate(a.p_from) || !validDate(a.p_to) || a.p_to < a.p_from) throw new Fail('bad_dates');
    const recent = await db.first('SELECT COUNT(*) AS n FROM excuses WHERE employee_id = ? AND created_at >= ?', e.id, addMs(-86400e3));
    if (recent && recent.n >= 10) throw new Fail('too_many_attempts', 429);
    const pdf = decodePdf(a.p_pdf);
    const id = uuid(), created_at = nowIso();
    const path = `excuses/${e.id}/${created_at.slice(0, 10)}-${hex(crypto.getRandomValues(new Uint8Array(6)))}.pdf`;
    await db.upload(path, pdf, 'application/pdf');
    const row = { id, employee_id: e.id, kind: a.p_kind === 'other' ? 'other' : 'sick', date_from: a.p_from, date_to: a.p_to,
      note: str(a.p_note, 300), pages: Math.min(60, Math.max(1, Math.round(Number(a.p_pages) || 1))), size_bytes: pdf.length, path, created_at, status: 'pending' };
    try { await db.insert('excuses', row); } catch (err) { db.removeFiles([path]); throw err; }
    return excuseOut(db, row);
  },

  async emp_excuses(db, a) {
    const e = await requireEmployee(db, a.p_token);
    const rows = await db.all('SELECT * FROM excuses WHERE employee_id = ? ORDER BY created_at DESC LIMIT 60', e.id);
    return Promise.all(rows.map((x) => excuseOut(db, x)));
  },

  /* ── admin: access ── */
  async admin_login(db, a) {
    await checkRate(db, 'admin', 8, 15 * 60e3);
    const s = await settings(db, true);
    if (!(await verifySecret(String(a.p_password || ''), s.admin_pass_hash)) || !sameUser(a.p_username, s.admin_username)) {
      await recordFail(db, 'admin');
      throw new Fail('invalid_login', 401);
    }
    await clearFails(db, 'admin');
    const token = await newSession(db, 'admin', null, 7 * 86400e3, a.__meta);
    if (s.company_email) {
      try { await sendEmail(db.env, s, { to: s.company_email, ...loginAlertEmail(db.env, s, a.__meta) }); }
      catch (e) { console.error('login alert', e && e.message); }
    }
    return { token, must_change_password: !!Number(s.must_change_password) };
  },
  async admin_logout(db, a) {
    if (a.p_token) await db.run("DELETE FROM sessions WHERE token_hash = ? AND kind = 'admin'", await sha256(String(a.p_token)));
    return { ok: true };
  },
  async admin_forgot_send(db, a) {
    await checkRate(db, 'admin_forgot', 4, 15 * 60e3);
    await recordFail(db, 'admin_forgot');
    const s = await settings(db, true);
    if (!sameUser(a.p_username, s.admin_username)) throw new Fail('invalid_recovery', 401);
    if (!s.company_email) throw new Fail('no_company_email');
    const code = String(100000 + rand(900000));
    await saveSettings(db, { email_code_hash: await hashSecret(code), email_code_expires: addMs(10 * 60e3), email_code_tries: 0 });
    await sendEmail(db.env, s, { to: s.company_email, ...codeEmail(db.env, s, code, 10) });
    return { ok: true, email: maskEmail(s.company_email) };
  },
  async admin_forgot_reset(db, a) {
    await checkRate(db, 'admin_recover', 8, 30 * 60e3);
    const s = await settings(db, true);
    const code = digits(a.p_code);
    if (!(s.email_code_hash && s.email_code_expires > nowIso() && Number(s.email_code_tries || 0) < 5)) throw new Fail('code_expired');
    if (!sameUser(a.p_username, s.admin_username) || code.length !== 6 || !(await verifySecret(code, s.email_code_hash))) {
      await saveSettings(db, { email_code_tries: Number(s.email_code_tries || 0) + 1 });
      await recordFail(db, 'admin_recover');
      throw new Fail('invalid_recovery', 401);
    }
    const pass = String(a.p_new_password || '');
    if (pass.length < 8) throw new Fail('weak_password');
    await saveSettings(db, { admin_pass_hash: await hashSecret(pass), email_code_hash: null, email_code_expires: null, email_code_tries: 0, must_change_password: 0 });
    await db.batch([["DELETE FROM sessions WHERE kind = 'admin'"], ["DELETE FROM login_attempts WHERE ident IN ('admin','admin_recover','admin_forgot')"]]);
    return { ok: true };
  },
  async admin_recover(db, a) {
    await checkRate(db, 'admin_recover', 5, 30 * 60e3);
    const s = await settings(db, true);
    const code = cleanCode(a.p_code);
    if (!(s.recovery_hash && code.length === 12 && (await verifySecret(code, s.recovery_hash)) && sameUser(a.p_username, s.admin_username))) {
      await recordFail(db, 'admin_recover');
      throw new Fail('invalid_recovery', 401);
    }
    const pass = String(a.p_new_password || '');
    if (pass.length < 8) throw new Fail('weak_password');
    const next = newRecoveryCode();
    await saveSettings(db, { admin_pass_hash: await hashSecret(pass), recovery_hash: await hashSecret(cleanCode(next)), must_change_password: 0 });
    await db.batch([["DELETE FROM sessions WHERE kind = 'admin'"], ["DELETE FROM login_attempts WHERE ident IN ('admin','admin_recover')"]]);
    return { ok: true, recovery_code: next };
  },
  async admin_change_password(db, a) {
    const sess = await requireAdmin(db, a.p_token);
    await checkRate(db, 'admin_pw', 8, 15 * 60e3);
    const s = await settings(db, true);
    if (!(await verifySecret(String(a.p_current || ''), s.admin_pass_hash))) { await recordFail(db, 'admin_pw'); throw new Fail('wrong_password', 401); }
    const pass = String(a.p_new || '');
    if (pass.length < 8) throw new Fail('weak_password');
    if (pass === String(a.p_current)) throw new Fail('same_password');
    await saveSettings(db, { admin_pass_hash: await hashSecret(pass), must_change_password: 0 });
    await db.batch([["DELETE FROM sessions WHERE kind = 'admin' AND token_hash != ?", sess.token_hash], ["DELETE FROM login_attempts WHERE ident = 'admin_pw'"]]);
    return { ok: true };
  },
  async admin_new_recovery_code(db, a) {
    await requireAdmin(db, a.p_token);
    await checkRate(db, 'admin_pw', 8, 15 * 60e3);
    const s = await settings(db, true);
    if (!(await verifySecret(String(a.p_password || ''), s.admin_pass_hash))) { await recordFail(db, 'admin_pw'); throw new Fail('wrong_password', 401); }
    const code = newRecoveryCode();
    await saveSettings(db, { recovery_hash: await hashSecret(cleanCode(code)) });
    return { ok: true, recovery_code: code };
  },
  async admin_test_email(db, a) {
    await requireAdmin(db, a.p_token);
    await checkRate(db, 'admin_test_email', 5, 15 * 60e3);
    await recordFail(db, 'admin_test_email');
    const s = await settings(db, true);
    if (!s.company_email) throw new Fail('no_company_email');
    await sendEmail(db.env, s, { to: s.company_email, ...testEmail(db.env, s) });
    return { ok: true, email: s.company_email };
  },
  async admin_sessions(db, a) {
    await requireAdmin(db, a.p_token);
    const mine = await sha256(String(a.p_token));
    const rows = await db.all("SELECT token_hash, created_at, device, ip, expires_at FROM sessions WHERE kind = 'admin' AND expires_at > ? ORDER BY created_at DESC", nowIso());
    return { items: rows.map((r) => ({ id: r.token_hash.slice(0, 16), current: r.token_hash === mine, created_at: r.created_at, device: deviceLabel(r.device), ip: r.ip, expires_at: r.expires_at })) };
  },
  async admin_end_session(db, a) {
    await requireAdmin(db, a.p_token);
    const mine = await sha256(String(a.p_token));
    const r = a.p_all
      ? await db.run("DELETE FROM sessions WHERE kind = 'admin' AND token_hash != ?", mine)
      : await db.run("DELETE FROM sessions WHERE kind = 'admin' AND token_hash != ? AND substr(token_hash, 1, 16) = ?", mine, String(a.p_id || ''));
    return { ok: true, ended: (r && r.meta && r.meta.changes) || 0 };
  },

  /* ── admin: today ── */
  async admin_overview(db, a) {
    const [, s, offs] = await Promise.all([requireAdmin(db, a.p_token), settings(db), offices(db)]);
    const local = localParts(s.timezone);
    const date = validDate(a.p_date) ? a.p_date : local.date;
    const [emps, att, week, exc, rejects, leaves, hols] = await Promise.all([
      db.all('SELECT * FROM employees WHERE active = 1 ORDER BY name'),
      db.all('SELECT * FROM attendance WHERE work_date = ?', date),
      db.all("SELECT a.work_date, a.status, COUNT(*) AS n FROM attendance a JOIN employees e ON e.id = a.employee_id AND e.active = 1 WHERE a.work_date BETWEEN ? AND ? GROUP BY a.work_date, a.status", addDays(date, -13), date),
      db.all("SELECT employee_id, kind, status FROM excuses WHERE date_from <= ? AND date_to >= ? AND status != 'rejected'", date, date),
      db.all('SELECT employee_id, at, distance, reason FROM geo_rejects WHERE at >= ? ORDER BY at DESC', localToIso(s.timezone, date, '00:00')),
      db.all("SELECT * FROM leaves WHERE status = 'approved' AND date_from <= ? AND date_to >= ?", date, date),
      db.all('SELECT * FROM holidays WHERE date_from <= ? AND date_to >= ?', date, date),
    ]);
    const attBy = Object.fromEntries(att.map((r) => [r.employee_id, r]));
    const excBy = {}; exc.forEach((x) => { if (!excBy[x.employee_id] || x.status === 'approved') excBy[x.employee_id] = x; });
    const isToday = date === local.date;
    let working = 0;
    const rows = await Promise.all(emps.map(async (e) => {
      const r = attBy[e.id];
      const opts = shiftsFor(e, officeOf(offs, e.office_id), s, date);
      const sched = opts[0] || null;
      const hol = holidayOn(hols, e.office_id, date), lv = leaveOn(leaves, e.id, date);
      if (sched && !hol) working++;
      let state;
      if (r && r.last_in) state = 'in';
      else if (r && r.check_in) state = 'left';
      else if (hol) state = 'holiday';
      else if (lv) state = 'leave';
      else if (excBy[e.id]) state = 'excused';
      else if (!sched) state = 'off';
      else if (isToday && local.minutes < lastStart(opts) + Number(s.grace_minutes)) state = 'not_yet';
      else state = 'absent';
      return {
        ...empOut(e), state, status: r ? r.status : null, excuse: excBy[e.id] || null, sched, shifts: opts,
        holiday: hol ? { name: hol.name, name_en: hol.name_en } : null, leave: lv ? { kind: lv.kind, date_from: lv.date_from, date_to: lv.date_to } : null,
        shift_start: r ? r.shift_start : null, shift_end: r ? r.shift_end : null,
        at_office: r ? r.office_id || null : null,
        attendance_id: r ? r.id : null, check_in: r ? r.check_in : null, check_out: r ? r.check_out : null, last_in: r ? r.last_in : null,
        worked_minutes: r ? Number(r.worked_minutes || 0) : 0, in_distance: r ? r.in_distance : null, edited: r ? !!r.edited : false,
        in_photo_url: r ? await db.signed(r.in_photo) : null,
        rejects: rejects.filter((x) => x.employee_id === e.id && localParts(s.timezone, new Date(x.at)).date === date).length,
      };
    }));
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const d = addDays(date, -i);
      const g = (st) => Number((week.find((w) => w.work_date === d && w.status === st) || {}).n || 0);
      days.push({ d, present: g('present'), late: g('late'), weekend: weekendList(s).includes(weekday(d)) });
    }
    return { date, today: local.date, timezone: s.timezone, weekend: emps.length > 0 && working === 0, rows, days, total: emps.length,
      offices: offs.map(officeOut), rejects_today: rejects.filter((x) => localParts(s.timezone, new Date(x.at)).date === date).length, setup: setupState(db.env, s, offs) };
  },

  // One employee's day: every check-in/out with photo, distance and position.
  async admin_day(db, a) {
    const [, s, offs] = await Promise.all([requireAdmin(db, a.p_token), settings(db), offices(db)]);
    const id = str(a.p_employee, 64);
    if (!id || !validDate(a.p_date)) throw new Fail('missing_fields');
    const [emp, prints, rec, rej] = await Promise.all([
      db.first('SELECT * FROM employees WHERE id = ?', id),
      db.all('SELECT * FROM punches WHERE employee_id = ? AND work_date = ? ORDER BY at', id, a.p_date),
      db.first('SELECT * FROM attendance WHERE employee_id = ? AND work_date = ?', id, a.p_date),
      db.all('SELECT at, type, distance, accuracy, reason, lat, lng, office_id FROM geo_rejects WHERE employee_id = ? AND at BETWEEN ? AND ? ORDER BY at',
        id, localToIso(s.timezone, a.p_date, '00:00'), localToIso(s.timezone, addDays(a.p_date, 1), '00:00')),
    ]);
    if (!emp) throw new Fail('not_found', 404);
    return {
      employee: empOut(emp), date: a.p_date, sched: schedFor(emp, officeOf(offs, emp.office_id), s, a.p_date), shifts: shiftsFor(emp, officeOf(offs, emp.office_id), s, a.p_date), offices: offs.map(officeOut),
      attendance: rec ? { id: rec.id, check_in: rec.check_in, check_out: rec.check_out, last_in: rec.last_in, worked_minutes: Number(rec.worked_minutes || 0), status: rec.status, edited: !!rec.edited, note: rec.note,
        shift_start: rec.shift_start, shift_end: rec.shift_end } : null,
      punches: await Promise.all(prints.map(async (p) => ({ id: p.id, type: p.type, at: p.at, lat: p.lat, lng: p.lng, accuracy: p.accuracy, distance: p.distance, source: p.source, office_id: p.office_id, photo_url: await db.signed(p.photo) }))),
      rejects: rej,
    };
  },

  // HR correction of a day: first check-in and last check-out typed in local time (e.g. a forgotten check-out).
  async admin_fix_day(db, a) {
    const [, s, offs] = await Promise.all([requireAdmin(db, a.p_token), settings(db), offices(db)]);
    const id = str(a.p_employee, 64), date = a.p_date;
    if (!id || !validDate(date)) throw new Fail('missing_fields');
    const emp = await db.first('SELECT * FROM employees WHERE id = ?', id);
    if (!emp) throw new Fail('not_found', 404);
    const inHm = String(a.p_in || ''), outHm = String(a.p_out || '');
    if (!validHm(inHm) || (outHm && !validHm(outHm))) throw new Fail('bad_time');
    const inIso = localToIso(s.timezone, date, inHm);
    const outIso = outHm ? localToIso(s.timezone, hmToMin(outHm) < hmToMin(inHm) ? addDays(date, 1) : date, outHm) : null;
    if (outIso && outIso <= inIso) throw new Fail('bad_time');
    const note = str(a.p_note, 200);
    const shift = pickShift(shiftsFor(emp, officeOf(offs, emp.office_id), s, date), a.p_shift);
    const status = lateFor(hmToMin(inHm), shift, s.grace_minutes);
    const worked = outIso ? Math.round((Date.parse(outIso) - Date.parse(inIso)) / 60000) : 0;
    const rec = await db.first('SELECT id FROM attendance WHERE employee_id = ? AND work_date = ?', id, date);
    const stmts = [];
    if (rec) {
      stmts.push(['UPDATE attendance SET check_in = ?, check_out = ?, last_in = ?, worked_minutes = ?, status = ?, edited = 1, note = ?, shift_start = ?, shift_end = ? WHERE id = ?',
        inIso, outIso, outIso ? null : (date === localParts(s.timezone).date ? inIso : null), worked, status, note, shift ? shift.start : null, shift ? shift.end : null, rec.id]);
    } else {
      stmts.push(['INSERT INTO attendance (id, employee_id, work_date, check_in, check_out, last_in, worked_minutes, status, edited, note, shift_start, shift_end) VALUES (?,?,?,?,?,?,?,?,1,?,?,?)',
        uuid(), id, date, inIso, outIso, outIso ? null : (date === localParts(s.timezone).date ? inIso : null), worked, status, note, shift ? shift.start : null, shift ? shift.end : null]);
    }
    stmts.push(["DELETE FROM punches WHERE employee_id = ? AND work_date = ? AND source = 'hr'", id, date]);
    stmts.push(["INSERT INTO punches (id, employee_id, work_date, type, at, source) VALUES (?,?,?,?,?,'hr')", uuid(), id, date, 'in', inIso]);
    if (outIso) stmts.push(["INSERT INTO punches (id, employee_id, work_date, type, at, source) VALUES (?,?,?,?,?,'hr')", uuid(), id, date, 'out', outIso]);
    await db.batch(stmts);
    return { ok: true };
  },

  async admin_delete_day(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_employee, 64);
    if (!id || !validDate(a.p_date)) throw new Fail('missing_fields');
    const prints = await db.all('SELECT photo FROM punches WHERE employee_id = ? AND work_date = ?', id, a.p_date);
    await db.removeFiles(prints.map((p) => p.photo));
    await db.batch([['DELETE FROM punches WHERE employee_id = ? AND work_date = ?', id, a.p_date], ['DELETE FROM attendance WHERE employee_id = ? AND work_date = ?', id, a.p_date]]);
    return { ok: true };
  },

  /* ── admin: employees ── */
  async admin_list(db, a) {
    const [, emps, s, offs] = await Promise.all([requireAdmin(db, a.p_token), db.all('SELECT * FROM employees ORDER BY created_at'), settings(db, true), offices(db, true)]);
    return {
      employees: await Promise.all(emps.map(async (e) => ({ ...empOut(e), pin: await decryptPin(db.env, e.pin_enc) }))),
      offices: offs.map((o) => ({ ...officeOut(o), employees: emps.filter((e) => e.office_id === o.id && Number(e.active)).length })),
      settings: settingsOut(db.env, s, offs),
    };
  },
  async admin_save_employee(db, a) {
    await requireAdmin(db, a.p_token);
    const s = await settings(db);
    const p = a.p || {};
    const id = str(p.id, 64);
    const all = await db.all('SELECT id, code, national_id, phone_key FROM employees');
    const cur = id ? await db.first('SELECT * FROM employees WHERE id = ?', id) : null;
    if (id && !cur) throw new Fail('not_found', 404);
    const row = await employeeRow(db, p, cur, all, s, await offices(db));
    const pin = row._pin || null; delete row._pin;
    let saved;
    if (!cur) { saved = { id: uuid(), created_at: nowIso(), ...row }; await db.insert('employees', saved); }
    else {
      await db.update('employees', row, 'id = ?', id);
      if (pin || row.active === 0) await db.run('DELETE FROM sessions WHERE employee_id = ?', id);
      saved = await db.first('SELECT * FROM employees WHERE id = ?', id);
    }
    return { ...empOut(saved), pin: pin || await decryptPin(db.env, saved.pin_enc) };
  },
  // Up to 60 rows per call; a row matches an existing employee by national ID.
  async admin_import_employees(db, a) {
    await requireAdmin(db, a.p_token);
    const s = await settings(db);
    const rows = Array.isArray(a.p_rows) ? a.p_rows.slice(0, 60) : [];
    const all = await db.all('SELECT id, code, national_id, phone_key FROM employees');
    const results = [], inserts = [], updates = [], seen = new Set();
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i] && typeof rows[i] === 'object' ? { ...rows[i] } : {};
      try {
        const nid = digits(p.national_id);
        if (nid && seen.has(nid)) throw new Fail('duplicate_national_id');
        if (nid) seen.add(nid);
        const cur = (nid && all.find((x) => x.national_id === nid)) || null;
        if (!cur && !String(p.pin || '').trim()) p.pin = randomPin();
        if (cur) for (const k of Object.keys(p)) if (p[k] === '' || p[k] == null) delete p[k];
        const row = await employeeRow(db, p, cur, all, s, await offices(db));
        delete row._pin;
        if (cur) { Object.assign(cur, row); if (Object.keys(row).length) updates.push([cur.id, row]); }
        else { const id = uuid(); all.push({ id, ...row }); inserts.push({ id, created_at: nowIso(), ...row }); }
        results[i] = { ok: true, action: cur ? 'updated' : 'created' };
      } catch (err) { results[i] = { ok: false, error: err instanceof Fail ? err.message : 'server_error' }; }
    }
    // inserts: one statement per row keeps column sets consistent
    await db.batch([
      ...inserts.map((r) => { const c = Object.keys(r); return [`INSERT INTO employees (${c.join(',')}) VALUES (${c.map(() => '?').join(',')})`, ...c.map((k) => r[k])]; }),
      ...updates.map(([id, r]) => { const c = Object.keys(r); return [`UPDATE employees SET ${c.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...c.map((k) => r[k]), id]; }),
    ]);
    return { results };
  },
  async admin_reset_pin(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_id, 64);
    const pin = digits(a.p_pin) || randomPin();
    if (!/^\d{4,8}$/.test(pin)) throw new Fail('bad_pin');
    const e = await db.first('SELECT id FROM employees WHERE id = ?', id);
    if (!e) throw new Fail('not_found', 404);
    await db.batch([['UPDATE employees SET pin_hash = ?, pin_enc = ? WHERE id = ?', await hashSecret(pin), await encryptPin(db.env, pin), id], ['DELETE FROM sessions WHERE employee_id = ?', id]]);
    return { ok: true, pin };
  },
  async admin_delete_employee(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_id, 64);
    if (!id) throw new Fail('missing_fields');
    const [prints, exc] = await Promise.all([db.all('SELECT photo FROM punches WHERE employee_id = ?', id), db.all('SELECT path FROM excuses WHERE employee_id = ?', id)]);
    await db.removeFiles([...prints.map((p) => p.photo), ...exc.map((x) => x.path)]);
    await db.batch(['sessions', 'punches', 'attendance', 'excuses', 'leaves', 'geo_rejects', 'client_logs'].map((t) => [`DELETE FROM ${t} WHERE employee_id = ?`, id])
      .concat([['DELETE FROM employees WHERE id = ?', id]]));
    return { ok: true };
  },

  /* ── admin: records & reports ── */
  // Check-ins/outs, newest first, with photos. Page with p_before (the last `at` seen).
  async admin_punches(db, a) {
    await requireAdmin(db, a.p_token);
    const limit = Math.min(100, Math.max(1, Math.round(Number(a.p_limit) || 40)));
    const where = ['1 = 1'], args = [];
    if (validDate(a.p_from)) { where.push('p.work_date >= ?'); args.push(a.p_from); }
    if (validDate(a.p_to)) { where.push('p.work_date <= ?'); args.push(a.p_to); }
    if (a.p_employee) { where.push('p.employee_id = ?'); args.push(String(a.p_employee)); }
    if (a.p_before && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(a.p_before)) { where.push('p.at < ?'); args.push(a.p_before); }
    const rows = await db.all(`SELECT p.*, e.name, e.name_en, e.code FROM punches p JOIN employees e ON e.id = p.employee_id WHERE ${where.join(' AND ')} ORDER BY p.at DESC LIMIT ${limit}`, ...args);
    const items = await Promise.all(rows.map(async (p) => ({ id: p.id, employee_id: p.employee_id, name: p.name, name_en: p.name_en, code: p.code, type: p.type, at: p.at, work_date: p.work_date,
      lat: p.lat, lng: p.lng, accuracy: p.accuracy, distance: p.distance, source: p.source, office_id: p.office_id, photo_url: await db.signed(p.photo) })));
    return { items, next_before: rows.length === limit ? rows[rows.length - 1].at : null };
  },
  // Daily summaries for a date range (reports, Excel, payroll). No photos, so it stays fast.
  async admin_report(db, a) {
    const [, s, offs] = await Promise.all([requireAdmin(db, a.p_token), settings(db), offices(db)]);
    if (!validDate(a.p_from) || !validDate(a.p_to) || a.p_to < a.p_from) throw new Fail('missing_fields');
    if ((Date.parse(a.p_to) - Date.parse(a.p_from)) / 86400e3 > 400) throw new Fail('range_too_long');
    const empFilter = a.p_employee ? ' AND employee_id = ?' : '';
    const args = a.p_employee ? [String(a.p_employee)] : [];
    const [leaves, hols] = await Promise.all([
      db.all(`SELECT id, employee_id, kind, date_from, date_to, status FROM leaves WHERE status = 'approved' AND date_to >= ? AND date_from <= ?${empFilter}`, a.p_from, a.p_to, ...args),
      db.all('SELECT * FROM holidays WHERE date_to >= ? AND date_from <= ?', a.p_from, a.p_to),
    ]);
    const [days, exc, punches] = await Promise.all([
      db.all(`SELECT employee_id, work_date, check_in, check_out, last_in, worked_minutes, status, edited, note, office_id, shift_start, shift_end FROM attendance WHERE work_date BETWEEN ? AND ?${empFilter} ORDER BY work_date`, a.p_from, a.p_to, ...args),
      db.all(`SELECT id, employee_id, kind, date_from, date_to, status FROM excuses WHERE status = 'approved' AND date_to >= ? AND date_from <= ?${empFilter}`, a.p_from, a.p_to, ...args),
      a.p_punches ? db.all(`SELECT employee_id, work_date, type, at, distance, source, office_id FROM punches WHERE work_date BETWEEN ? AND ?${empFilter} ORDER BY at`, a.p_from, a.p_to, ...args) : Promise.resolve(null),
    ]);
    return { from: a.p_from, to: a.p_to, today: localParts(s.timezone).date, timezone: s.timezone, grace_minutes: Number(s.grace_minutes), weekend_days: weekendList(s), offices: offs.map(officeOut), leaves, holidays: hols, days, excuses: exc, punches };
  },

  /* ── admin: leave & holidays ── */
  async admin_leaves(db, a) {
    const [, s] = await Promise.all([requireAdmin(db, a.p_token), settings(db)]);
    const where = ['1 = 1'], args = [];
    if (['pending', 'approved', 'rejected'].includes(a.p_status)) { where.push('l.status = ?'); args.push(a.p_status); }
    if (a.p_scope === 'upcoming') { where.push('l.date_to >= ?'); args.push(localParts(s.timezone).date); }
    if (a.p_employee) { where.push('l.employee_id = ?'); args.push(String(a.p_employee)); }
    const [rows, pending] = await Promise.all([
      db.all(`SELECT l.*, e.name, e.name_en, e.office_id FROM leaves l JOIN employees e ON e.id = l.employee_id WHERE ${where.join(' AND ')} ORDER BY ${a.p_status === 'pending' ? 'l.date_from' : 'l.date_from DESC'} LIMIT 200`, ...args),
      db.first("SELECT COUNT(*) AS n FROM leaves WHERE status = 'pending'"),
    ]);
    return { items: rows, pending: pending ? pending.n : 0 };
  },
  async admin_review_leave(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_id, 64);
    if (!id || !['approved', 'rejected', 'pending'].includes(a.p_status)) throw new Fail('missing_fields');
    if (a.p_status === 'rejected' && !str(a.p_note, 300)) throw new Fail('reason_required');
    await db.update('leaves', { status: a.p_status, review_note: str(a.p_note, 300), reviewed_at: a.p_status === 'pending' ? null : nowIso() }, 'id = ?', id);
    return { ok: true };
  },
  // HR records leave for an employee (e.g. asked in person): approved straight away.
  async admin_create_leave(db, a) {
    await requireAdmin(db, a.p_token);
    const emp = await db.first('SELECT id FROM employees WHERE id = ?', str(a.p_employee, 64));
    if (!emp) throw new Fail('not_found', 404);
    if (!validDate(a.p_from) || !validDate(a.p_to) || a.p_to < a.p_from || (Date.parse(a.p_to) - Date.parse(a.p_from)) / 86400e3 > 366) throw new Fail('bad_dates');
    const row = { id: uuid(), employee_id: emp.id, kind: LEAVE_KINDS.includes(a.p_kind) ? a.p_kind : 'annual', date_from: a.p_from, date_to: a.p_to,
      reason: str(a.p_reason, 300), status: 'approved', review_note: null, created_by: 'hr', created_at: nowIso(), reviewed_at: nowIso() };
    await db.insert('leaves', row);
    return row;
  },
  async admin_delete_leave(db, a) {
    await requireAdmin(db, a.p_token);
    await db.run('DELETE FROM leaves WHERE id = ?', str(a.p_id, 64));
    return { ok: true };
  },
  async admin_holidays(db, a) {
    await requireAdmin(db, a.p_token);
    return { items: await db.all('SELECT * FROM holidays ORDER BY date_from DESC LIMIT 200') };
  },
  // A public holiday or long weekend: a day off for everyone, or for one office.
  async admin_save_holiday(db, a) {
    await requireAdmin(db, a.p_token);
    const p = a.p || {};
    const name = str(p.name, 80);
    if (!name) throw new Fail('missing_fields');
    if (!validDate(p.date_from) || !validDate(p.date_to) || p.date_to < p.date_from || (Date.parse(p.date_to) - Date.parse(p.date_from)) / 86400e3 > 60) throw new Fail('bad_dates');
    const office = str(p.office_id, 64);
    if (office && !(await db.first('SELECT id FROM offices WHERE id = ?', office))) throw new Fail('bad_office');
    const row = { name, name_en: str(p.name_en, 80), date_from: p.date_from, date_to: p.date_to, office_id: office };
    const id = str(p.id, 64);
    if (id) await db.update('holidays', row, 'id = ?', id);
    else await db.insert('holidays', { id: uuid(), created_at: nowIso(), ...row });
    return { ok: true };
  },
  async admin_delete_holiday(db, a) {
    await requireAdmin(db, a.p_token);
    await db.run('DELETE FROM holidays WHERE id = ?', str(a.p_id, 64));
    return { ok: true };
  },

  /* ── admin: excuses ── */
  async admin_excuses(db, a) {
    await requireAdmin(db, a.p_token);
    const limit = Math.min(100, Math.max(1, Math.round(Number(a.p_limit) || 40)));
    const where = ['1 = 1'], args = [];
    if (['pending', 'approved', 'rejected'].includes(a.p_status)) { where.push('x.status = ?'); args.push(a.p_status); }
    if (a.p_employee) { where.push('x.employee_id = ?'); args.push(String(a.p_employee)); }
    if (a.p_before && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(a.p_before)) { where.push('x.created_at < ?'); args.push(a.p_before); }
    const rows = await db.all(`SELECT x.*, e.name, e.name_en FROM excuses x JOIN employees e ON e.id = x.employee_id WHERE ${where.join(' AND ')} ORDER BY x.created_at DESC LIMIT ${limit}`, ...args);
    const pending = await db.first("SELECT COUNT(*) AS n FROM excuses WHERE status = 'pending'");
    return { items: await Promise.all(rows.map((x) => excuseOut(db, x, x))), next_before: rows.length === limit ? rows[rows.length - 1].created_at : null, pending: pending ? pending.n : 0 };
  },
  async admin_review_excuse(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_id, 64);
    if (!id || !['approved', 'rejected', 'pending'].includes(a.p_status)) throw new Fail('missing_fields');
    await db.update('excuses', { status: a.p_status, review_note: str(a.p_note, 200), reviewed_at: a.p_status === 'pending' ? null : nowIso() }, 'id = ?', id);
    return { ok: true };
  },
  async admin_delete_excuse(db, a) {
    await requireAdmin(db, a.p_token);
    const x = await db.first('SELECT path FROM excuses WHERE id = ?', str(a.p_id, 64));
    if (x) { await db.removeFiles([x.path]); await db.run('DELETE FROM excuses WHERE id = ?', str(a.p_id, 64)); }
    return { ok: true };
  },

  /* ── admin: location issues ── */
  async admin_issues(db, a) {
    await requireAdmin(db, a.p_token);
    const [rej, logs] = await Promise.all([
      db.all('SELECT r.*, e.name, e.name_en, o.name AS office_name, o.name_en AS office_name_en FROM geo_rejects r LEFT JOIN employees e ON e.id = r.employee_id LEFT JOIN offices o ON o.id = r.office_id ORDER BY r.at DESC LIMIT 150'),
      db.all('SELECT l.*, e.name, e.name_en FROM client_logs l LEFT JOIN employees e ON e.id = l.employee_id ORDER BY l.at DESC LIMIT 100'),
    ]);
    return { rejects: rej.map((r) => ({ ...r, device: deviceLabel(r.device) })), logs: logs.map((r) => ({ ...r, device: deviceLabel(r.device) })) };
  },

  /* ── admin: offices ── */
  async admin_save_office(db, a) {
    await requireAdmin(db, a.p_token);
    const p = a.p || {};
    const id = str(p.id, 64);
    const cur = id ? await db.first('SELECT * FROM offices WHERE id = ?', id) : null;
    if (id && !cur) throw new Fail('not_found', 404);
    const name = str(p.name, 80);
    if (!name) throw new Fail('missing_fields');
    const lat = num(p.lat), lng = num(p.lng);
    if (lat === null || lng === null || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Fail('bad_location');
    const radius = Math.round(Number(p.radius == null ? 250 : p.radius));
    if (!isFinite(radius) || radius < 30 || radius > 2000) throw new Fail('bad_radius');
    const sched = p.schedule === undefined ? (cur ? cur.schedule : null) : JSON.stringify(cleanSched(p.schedule) || {});
    const shifts = p.shifts === undefined ? (cur ? cur.shifts : null) : JSON.stringify(parseShifts(p.shifts));
    const row = { name, name_en: str(p.name_en, 80), address: str(p.address, 200), lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, radius, schedule: sched, shifts };
    if (cur) await db.update('offices', row, 'id = ?', id);
    else {
      const n = await db.first('SELECT COUNT(*) AS n FROM offices');
      if (n && n.n >= 20) throw new Fail('too_many_offices');
      await db.insert('offices', { id: uuid(), sort: n ? n.n : 0, created_at: nowIso(), ...row });
    }
    officesCache = null;
    return { ok: true };
  },
  async admin_delete_office(db, a) {
    await requireAdmin(db, a.p_token);
    const id = str(a.p_id, 64);
    if (!id) throw new Fail('missing_fields');
    await db.batch([['UPDATE employees SET office_id = NULL WHERE office_id = ?', id], ['DELETE FROM offices WHERE id = ?', id]]);
    officesCache = null;
    return { ok: true };
  },

  /* ── admin: settings ── */
  async admin_save_settings(db, a) {
    await requireAdmin(db, a.p_token);
    const p = a.p || {};
    const cur = await settings(db, true);
    const patch = {};
    if (p.company_ar !== undefined) { if (!str(p.company_ar)) throw new Fail('missing_fields'); patch.company_ar = str(p.company_ar, 150); }
    if (p.company_en !== undefined) { if (!str(p.company_en)) throw new Fail('missing_fields'); patch.company_en = str(p.company_en, 150); }
    if (p.grace_minutes !== undefined && p.grace_minutes !== '') {
      const g = Math.round(Number(p.grace_minutes));
      if (!isFinite(g) || g < 0 || g > 240) throw new Fail('bad_number');
      patch.grace_minutes = g;
    }
    if (p.weekend_days !== undefined) {
      const days = (Array.isArray(p.weekend_days) ? p.weekend_days : String(p.weekend_days).split(',')).map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6);
      patch.weekend_days = Array.from(new Set(days)).sort().join(',');
    }
    for (const k of ['default_start', 'default_end']) if (p[k] !== undefined) { if (!validHm(String(p[k]))) throw new Fail('bad_time'); patch[k] = p[k]; }
    if (p.office_lat !== undefined || p.office_lng !== undefined) {
      if (p.office_lat === null && p.office_lng === null) { patch.office_lat = null; patch.office_lng = null; }
      else {
        const lat = num(p.office_lat), lng = num(p.office_lng);
        if (lat === null || lng === null || !isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Fail('bad_location');
        patch.office_lat = Math.round(lat * 1e6) / 1e6; patch.office_lng = Math.round(lng * 1e6) / 1e6;
      }
    }
    if (p.office_radius !== undefined) {
      const r = Math.round(Number(p.office_radius));
      if (!isFinite(r) || r < 30 || r > 2000) throw new Fail('bad_radius');
      patch.office_radius = r;
    }
    if (p.office_label !== undefined) patch.office_label = str(p.office_label, 120);
    if (p.company_phone !== undefined) patch.company_phone = str(p.company_phone, 30);
    if (p.email_sender !== undefined) {
      const snd = str(p.email_sender, 120);
      if (snd && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(snd)) throw new Fail('bad_email');
      patch.email_sender = snd;
    }
    if (p.digest_enabled !== undefined) patch.digest_enabled = p.digest_enabled ? 1 : 0;
    if (p.admin_username !== undefined) {
      const u = String(p.admin_username || '').trim();
      if (!/^[A-Za-z0-9._@-]{3,40}$/.test(u)) throw new Fail('bad_username');
      patch.admin_username = u;
    }
    if (p.company_email !== undefined) {
      const email = str(p.company_email, 120);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Fail('bad_email');
      if ((email || null) !== (cur.company_email || null)) {
        // the HR email receives recovery codes, so changing it needs the password
        await checkRate(db, 'admin_pw', 8, 15 * 60e3);
        if (!(await verifySecret(String(p.current_password || ''), cur.admin_pass_hash))) {
          if (p.current_password) await recordFail(db, 'admin_pw');
          throw new Fail(p.current_password ? 'wrong_password' : 'password_required', 401);
        }
        Object.assign(patch, { company_email: email, email_code_hash: null, email_code_expires: null, email_code_tries: 0 });
      }
    }
    if (Object.keys(patch).length) await saveSettings(db, patch);
    return { ok: true, settings: settingsOut(db.env, await settings(db, true), await offices(db)) };
  },

  // Turns a pasted Google Maps link (also short maps.app.goo.gl links) into coordinates.
  async admin_resolve_map(db, a) {
    await requireAdmin(db, a.p_token);
    let url = String(a.p_url || '').trim();
    const direct = coordsIn(url);
    if (direct) return direct;
    if (!/^https:\/\/(maps\.app\.goo\.gl|goo\.gl|maps\.google\.[a-z.]+|www\.google\.[a-z.]+|google\.[a-z.]+)\//i.test(url)) throw new Fail('bad_map_link');
    for (let i = 0; i < 5; i++) {
      const res = await fetch(url, { redirect: 'manual', headers: { 'user-agent': 'Mozilla/5.0 (compatible; UslubAttendance/1.0)' } });
      const loc = res.headers.get('location');
      if (!loc) {
        const body = res.status === 200 ? (await res.text()).slice(0, 400000) : '';
        const c = coordsIn(body);
        if (c) return c;
        break;
      }
      url = new URL(loc, url).toString();
      const c = coordsIn(decodeURIComponent(url));
      if (c) return c;
    }
    throw new Fail('bad_map_link');
  },
};

function coordsIn(text) {
  const t = String(text || '');
  const pats = [/!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, /[?&](?:q|query|ll|center|destination)=(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*[, ]\s*(-?\d{1,3}\.\d+)\s*$/, /\/search\/(-?\d{1,2}\.\d+),\+?(-?\d{1,3}\.\d+)/];
  for (const p of pats) {
    const m = p.exec(t);
    if (m) {
      const lat = Number(m[1]), lng = Number(m[2]);
      if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
    }
  }
  return null;
}

function settingsOut(env, s, offs) {
  return {
    company_ar: s.company_ar, company_en: s.company_en, timezone: s.timezone, grace_minutes: Number(s.grace_minutes),
    weekend_days: weekendList(s), default_start: s.default_start, default_end: s.default_end,
    company_email: s.company_email || '', email_sender: s.email_sender || '', company_phone: s.company_phone || '', admin_username: s.admin_username,
    digest_enabled: !!Number(s.digest_enabled), has_recovery_code: !!s.recovery_hash, must_change_password: !!Number(s.must_change_password),
    setup: setupState(env, s, offs),
  };
}
function setupState(env, s, offs) {
  return {
    office: !!(offs && offs.length), email: !!s.company_email, email_service: !!env.BREVO_API_KEY, email_sender: !!(s.email_sender || env.BREVO_SENDER),
    password: !Number(s.must_change_password), recovery: !!s.recovery_hash,
  };
}

/* ───────── morning summary email (cron) ───────── */
async function morningDigest(env) {
  const db = makeDb(env);
  const [s, offs] = await Promise.all([settings(db, true), offices(db, true)]);
  if (!Number(s.digest_enabled) || !s.company_email || !env.BREVO_API_KEY || !(s.email_sender || env.BREVO_SENDER)) return;
  const local = localParts(s.timezone);
  if (s.last_digest === local.date) return;
  const [emps, att, exc, leaves, hols] = await Promise.all([
    db.all('SELECT * FROM employees WHERE active = 1 ORDER BY name'),
    db.all('SELECT employee_id, status, check_in FROM attendance WHERE work_date = ?', local.date),
    db.all("SELECT employee_id FROM excuses WHERE status = 'approved' AND date_from <= ? AND date_to >= ?", local.date, local.date),
    db.all("SELECT * FROM leaves WHERE status = 'approved' AND date_from <= ? AND date_to >= ?", local.date, local.date),
    db.all('SELECT * FROM holidays WHERE date_from <= ? AND date_to >= ?', local.date, local.date),
  ]);
  const by = Object.fromEntries(att.map((r) => [r.employee_id, r]));
  const excused = new Set(exc.map((x) => x.employee_id));
  const d = { date: local.date, present: 0, late: [], absent: [], excused: [] };
  let working = 0;
  for (const e of emps) {
    const r = by[e.id];
    const opts = holidayOn(hols, e.office_id, local.date) ? [] : shiftsFor(e, officeOf(offs, e.office_id), s, local.date);
    if (opts.length) working++;
    if (r && r.check_in) { d.present++; if (r.status === 'late') d.late.push(e.name); }
    else if (!opts.length) continue;
    else if (excused.has(e.id) || leaveOn(leaves, e.id, local.date)) d.excused.push(e.name);
    else if (local.minutes >= lastStart(opts) + Number(s.grace_minutes)) d.absent.push(e.name);
  }
  if (!working) return;
  await saveSettings(db, { last_digest: local.date });
  await sendEmail(env, s, { to: s.company_email, ...digestEmail(env, s, d) });
}

/* ───────── entry ───────── */
function cors(req, env, res) {
  const origin = req.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
  const h = new Headers(res.headers);
  if (origin && allowed.includes(origin)) { h.set('access-control-allow-origin', origin); h.set('vary', 'Origin'); }
  return new Response(res.body, { status: res.status, headers: h });
}

// HR actions Uslub Brain may call: read attendance, employees, reports and excuses; add/update and import
// employees; review excuses; correct a day. Never settings, passwords, PIN resets or deletions.
const SERVICE_ACTIONS = new Set(['admin_overview', 'admin_day', 'admin_list', 'admin_report', 'admin_punches', 'admin_excuses', 'admin_issues',
  'admin_review_excuse', 'admin_save_employee', 'admin_import_employees', 'admin_fix_day']);

async function handleApi(req, env) {
  if (req.method !== 'POST') return Response.json({ message: 'method_not_allowed' }, { status: 405 });
  let body;
  try { body = await req.json(); } catch { return Response.json({ message: 'bad_request' }, { status: 400 }); }
  const name = String(body && body.action);
  if (!Object.prototype.hasOwnProperty.call(actions, name)) return Response.json({ message: 'unknown_action' }, { status: 400 });
  body.__meta = {
    ua: req.headers.get('user-agent') || '',
    ip: (req.headers.get('cf-connecting-ip') || (req.headers.get('x-forwarded-for') || '').split(',')[0] || '').trim(),
  };
  if (Number(env.HASH_ITER) > 0) ITER = Math.min(100000, Number(env.HASH_ITER));
  const db = makeDb(env);
  // Uslub Brain (the CEO's Claude connector) calls a fixed set of HR actions with a shared service key.
  if (typeof body.p_token === 'string' && body.p_token.startsWith('svc_')) {
    const okKey = env.BRAIN_SERVICE_KEY && (await sha256(body.p_token)) === (await sha256(env.BRAIN_SERVICE_KEY));
    if (!okKey || !SERVICE_ACTIONS.has(name)) return Response.json({ message: 'unauthorized' }, { status: 401 });
    db.service = true;
  }
  try {
    return Response.json(await actions[name](db, body));
  } catch (err) {
    if (err instanceof Fail) return Response.json({ message: err.message, ...(err.extra || {}) }, { status: err.status });
    console.error('unhandled', err && err.stack ? err.stack : String(err));
    return Response.json({ message: 'server_error' }, { status: 500 });
  }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/files/') && req.method === 'GET') return serveFile(env, url);
    if (url.pathname === '/api') {
      if (req.method === 'OPTIONS') {
        return cors(req, env, new Response(null, { status: 204, headers: {
          'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400',
        } }));
      }
      return cors(req, env, await handleApi(req, env));
    }
    if (url.pathname === '/' || url.pathname === '/health') return Response.json({ ok: true, service: 'uslub-attendance' });
    return new Response('Not found', { status: 404 });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(morningDigest(env).catch((e) => console.error('digest', e && e.message)));
  },
};

// for local tests
export { actions, fence, schedFor, shiftsFor, coordsIn, localToIso, Fail, makeDb };
