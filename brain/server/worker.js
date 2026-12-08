/* Uslub Brain · remote MCP server on Cloudflare Workers (free plan) + D1.
 *
 * A persistent memory ("brain") that Claude connects to as a custom connector. Every new chat starts
 * with an always-current summary of the brain in the MCP `initialize` result (`instructions`), and the
 * model keeps it up to date with tools: remember, note, highlight, recall, profile, signatures,
 * contacts, projects, tasks, export, session summary, …
 *
 * Endpoints
 *   POST /mcp/<key>        MCP Streamable HTTP (JSON-RPC 2.0). The secret key in the URL selects the brain (no sign-in).
 *   POST /mcp              Same, with an OAuth 2.1 bearer token (fallback for clients that insist on signing in).
 *   /.well-known/…, /register, /authorize, /token     OAuth 2.1 + PKCE + dynamic client registration.
 *   POST /api              Brain dashboard (JSON { action, … }, Authorization: Bearer <session>).
 *
 *   GET  /f/<token>        Download an Excel file the tools created (link valid 7 days).
 *
 * Bindings (brain/server/deploy.py): DB (D1); ATTENDANCE (service binding to the attendance worker uslub-api);
 * vars PUBLIC_URL, DASH_URL, ALLOWED_ORIGINS, HASH_ITER; secrets BRAIN_SECRET (seals the connector key so the
 * dashboard can show it again) and ATTENDANCE_KEY (the attendance worker's BRAIN_SERVICE_KEY).
 */

import { buildXlsx } from './xlsx.js';
import { makeAttendance } from './attendance.js';

const VERSION = '1.1.0';
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const KINDS = ['memory', 'note', 'highlight', 'preference', 'task', 'project', 'summary'];
const CHANNELS = ['email', 'whatsapp', 'letter', 'sms', 'other'];
const LANGS = ['ar', 'en', 'both'];
const BRIEF_BUDGET = 9000;      // characters of brain summary in `instructions`
const FULL_BUDGET = 60000;      // characters returned by brain_load
const ACCESS_TTL = 8 * 3600e3;
const REFRESH_TTL = 180 * 86400e3;
const SESSION_TTL = 14 * 86400e3;
const enc = new TextEncoder();
const dec = new TextDecoder();
let ITER = 10000;

class Fail extends Error {
  constructor(code, status = 400, detail) { super(code); this.status = status; this.detail = detail; }
}

/* ───────── helpers ───────── */
const nowIso = () => new Date().toISOString();
const addMs = (ms) => new Date(Date.now() + ms).toISOString();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes) => { let s = ''; for (const x of bytes) s += String.fromCharCode(x); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0));
const b64u = (bytes) => b64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s) => { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); return unb64(s + '='.repeat((4 - (s.length % 4)) % 4)); };
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const randBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
const newSecret = (n = 32) => b64u(randBytes(n));
const ALPH = 'abcdefghijkmnpqrstuvwxyz23456789';
const rid = (prefix) => prefix + '_' + [...randBytes(8)].map((b) => ALPH[b % 32]).join('');
const str = (v, max = 200) => (v === null || v === undefined ? null : String(v).trim().slice(0, max) || null);
const escHtml = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => { s = String(s == null ? '' : s).replace(/\s+\n/g, '\n').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const oneLine = (s, n) => clip(String(s == null ? '' : s).replace(/\s*\n\s*/g, ' · '), n);
function timingSafe(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

// Arabic-aware normalisation for search: أإآٱ→ا, ة→ه, ى→ي, ؤ→و, ئ→ي, no diacritics/tatweel, Arabic digits → 0-9.
function norm(v) {
  return String(v == null ? '' : v).toLowerCase()
    .replace(/[ً-ْٰـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[^\p{L}\p{N}@.+_\-/#]+/gu, ' ').replace(/\s+/g, ' ').trim();
}
// Text stored for search: normalised words plus every number with its spaces removed (so 0599997373 finds "059 999 7373").
function searchText(...parts) {
  const n = norm(parts.filter(Boolean).join(' '));
  const nums = n.replace(/(\d)[\s\-.]+(?=\d)/g, '$1').match(/\d{5,}/g) || [];
  return n + ' ' + nums.join(' ');
}
function queryWords(q) {
  const words = norm(q).replace(/(\d)[\s\-.]+(?=\d)/g, '$1').split(' ').filter(Boolean).map((w) => {
    if (/^\+?\d{9,}$/.test(w)) return w.replace(/\D/g, '').slice(-9);
    if (/^\+\d/.test(w)) return w.slice(1);
    return w.replace(/^ال(?=\S{3,})/, '');          // "الغامدي" also finds "غامدي"
  });
  const long = words.filter((w) => w.length > 1);
  return [...new Set(long.length ? long : words)].slice(0, 12);
}
const likeEsc = (w) => '%' + w.replace(/[\\%_]/g, (c) => '\\' + c) + '%';

function tagList(v) {
  const arr = Array.isArray(v) ? v : String(v || '').split(/[,،#\n]/);
  return [...new Set(arr.map((t) => String(t).trim().replace(/^#/, '').replace(/,/g, ' ').slice(0, 40)).filter(Boolean))].slice(0, 12);
}
const tagsStore = (v) => { const l = tagList(v); return l.length ? ',' + l.join(',') + ',' : ''; };
const tagsOut = (s) => String(s || '').split(',').filter(Boolean);

function dueValue(v) {
  if (v === null || v === undefined || v === '') return null;
  const s = String(v).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s))) return s;
  const t = Date.parse(s);
  if (isNaN(t)) throw new Fail('bad_date', 400, 'Use a date like 2026-12-31 or an ISO time like 2026-12-31T09:00:00+03:00');
  return new Date(t).toISOString();
}
function riyadhDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function fmtWhen(iso) {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)).replace(',', '');
}
const dayOf = (iso) => (iso ? String(iso).slice(0, 10) : '');

/* ───────── crypto: passwords, sealed key ───────── */
async function pbkdf2(pw, salt, iter) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, k, 256));
}
async function hashPw(pw) {
  const salt = randBytes(16);
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(pw, salt, ITER))}`;
}
async function checkPw(pw, stored) {
  const [alg, it, s, h] = String(stored || '').split('$');
  if (alg !== 'pbkdf2' || !h) return false;
  return timingSafe(b64(await pbkdf2(String(pw), unb64(s), Math.min(100000, Number(it) || ITER))), h);
}
async function aesKey(env) {
  if (!env.BRAIN_SECRET) return null;
  const raw = await crypto.subtle.digest('SHA-256', enc.encode('uslub-brain-seal:' + env.BRAIN_SECRET));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
async function seal(env, text) {
  const k = await aesKey(env);
  if (!k) return null;
  const iv = randBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text)));
  return b64u(iv) + '.' + b64u(ct);
}
async function unseal(env, s) {
  const k = await aesKey(env);
  if (!k || !s) return null;
  try {
    const [iv, ct] = String(s).split('.');
    return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(iv) }, k, unb64u(ct)));
  } catch (e) { return null; }
}

/* ───────── D1 ───────── */
const q = (env, sql, ...a) => env.DB.prepare(sql).bind(...a);
const all = async (env, sql, ...a) => (await q(env, sql, ...a).all()).results || [];
const first = (env, sql, ...a) => q(env, sql, ...a).first();
const run = (env, sql, ...a) => q(env, sql, ...a).run();

/* ───────── HTTP ───────── */
const SEC_HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC_HEADERS, ...headers } });
}
const MCP_CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id',
  'access-control-expose-headers': 'mcp-session-id, mcp-protocol-version, www-authenticate',
  'access-control-max-age': '86400',
};
function apiCors(req, env) {
  const origin = req.headers.get('origin');
  const allowed = String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return {};
  return { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400', vary: 'origin' };
}
const base = (env, req) => String(env.PUBLIC_URL || new URL(req.url).origin).replace(/\/+$/, '');
const ip = (req) => req.headers.get('cf-connecting-ip') || 'local';

async function limited(env, k) {
  const r = await first(env, 'SELECT COUNT(*) AS n FROM attempts WHERE k = ? AND at > ?', k, addMs(-15 * 60e3));
  return (r && r.n) >= 8;
}
const failAttempt = (env, k) => run(env, 'INSERT INTO attempts (k, at) VALUES (?, ?)', k, nowIso());

/* ───────── brains ───────── */
async function brainByKey(env, key) {
  if (!/^[A-Za-z0-9_-]{24,128}$/.test(String(key || ''))) return null;
  const b = await first(env, 'SELECT * FROM brains WHERE key_hash = ?', await sha256(key));
  if (!b) return null;
  if (!b.key_enc && env.BRAIN_SECRET) {
    b.key_enc = await seal(env, key);
    await run(env, 'UPDATE brains SET key_enc = ? WHERE id = ?', b.key_enc, b.id);
  }
  await ensureSeeded(env, b);
  return b;
}
async function brainById(env, id) {
  const b = id && await first(env, 'SELECT * FROM brains WHERE id = ?', id);
  if (b) await ensureSeeded(env, b);
  return b || null;
}
async function brainByPassword(env, pw) {
  if (!pw) return null;
  const list = await all(env, 'SELECT * FROM brains WHERE pass_hash IS NOT NULL ORDER BY created_at LIMIT 20');
  for (const b of list) if (await checkPw(pw, b.pass_hash)) { await ensureSeeded(env, b); return b; }
  return null;
}
// The connector key itself (or a full connector URL) also works where a password is asked for.
function keyFrom(v) {
  const s = String(v || '').trim();
  const m = /\/mcp\/([A-Za-z0-9_-]{24,128})/.exec(s);
  return m ? m[1] : s;
}
async function brainBySecret(env, v) {
  const s = String(v || '').trim();
  if (!s) return null;
  return (await brainByKey(env, keyFrom(s))) || (await brainByPassword(env, s));
}

/* ───────── seed (company facts from the public profile and the landing page) ───────── */
const SITE = 'https://ahmedps520-svg.github.io/Uslub/';
function seedData(b) {
  const nameAr = b.owner_ar || '', nameEn = b.owner_en || '', titleAr = b.title_ar || '', titleEn = b.title_en || '';
  const profile = {
    name_ar: nameAr, name_en: nameEn, title_ar: titleAr, title_en: titleEn,
    'company.name_ar': 'شركة أسلوب العمران للاستشارات الهندسية',
    'company.name_en': 'Uslub Al-Umran Engineering Consultancy',
    'company.tagline': 'دقّة التصميم، وانضباط التنفيذ. · Precise design. Disciplined delivery.',
    'company.unified_no': '7003874224 (commercial registration / unified number · الرقم الموحد)',
    'company.vat': '311990365400003',
    'company.sce_licence': '5110005140 — Saudi Council of Engineers, architectural, civil and electrical · ترخيص الهيئة السعودية للمهندسين (معماري، مدني، كهربائي)',
    'company.jeddah_municipality_reg': '3900072049 (Jeddah Municipality registration · قيد أمانة جدة)',
    'company.office_jeddah': 'Jeddah, Al-Rawdah, Prince Saud Al-Faisal St, building 4451 (short address JERB4451) · 0599997373, 0556559209 · Sun–Thu 11:00–17:30 — جدة، حي الروضة، شارع الأمير سعود الفيصل، مبنى 4451',
    'company.office_makkah': 'Makkah, Al-Awali, corner of Ibrahim Al-Juffali St and Sheikh Mohammed bin Manea St · 0125506117, 0125506118 · Sat–Wed 8:30–18:00, Thu 8:00–14:00 — مكة المكرمة، حي العوالي، تقاطع شارع إبراهيم الجفالي مع شارع الشيخ محمد بن مانع',
    'company.email': 'info@uslub-sa.com',
    'company.domain': 'uslub-sa.com (website under construction; the current website is ' + SITE + ')',
    'company.instagram': '@uslub.alomran — https://www.instagram.com/uslub.alomran/',
    'company.services': 'Architectural & engineering design and facades · Building permits via Balady · Land surveying & survey decisions · Engineering supervision · Interior design · Project management · Engineering arbitration — التصميم المعماري والهندسي والواجهات · رخص البناء عبر منصة بلدي · الرفع المساحي والقرارات المساحية · الإشراف الهندسي · التصميم الداخلي · إدارة المشاريع · التحكيم الهندسي',
  };
  const items = [
    { kind: 'highlight', pinned: 1, title: 'Personal details still missing', tags: ['setup'],
      body: `${nameEn || 'The owner'}'s own mobile number, email address(es), LinkedIn/other social links and preferred sign-off are not saved yet. The first time they are relevant, ask him once, then save them with profile_set (phones, emails, social) and update his signatures with signature_set. Then delete this item with forget.` },
    { kind: 'memory', title: 'About Uslub Al-Umran', tags: ['company'],
      body: 'Uslub Al-Umran is a professional engineering consultancy licensed by the Saudi Council of Engineers in architectural, civil and electrical engineering, with offices in Jeddah (Al-Rawdah) and Makkah (Al-Awali). Designs combine authentic architectural identity with contemporary architecture, follow Saudi architectural character and design guidelines, comply with the Saudi Building Code and support Vision 2030. It supports owners through the whole project life cycle: land survey and survey decision, drawings and the building permit on Balady, then on-site engineering supervision through to final acceptance. Tagline: "Precise design. Disciplined delivery." (دقّة التصميم، وانضباط التنفيذ).' },
    { kind: 'memory', title: 'Uslub digital ecosystem (links)', tags: ['company', 'links'],
      body: `Public website: ${SITE}\nEcosystem hub: ${SITE}hub/\nAttendance app for employees: ${SITE}attendance/\nHR dashboard: ${SITE}attendance/admin.html\nBrain dashboard (this memory): ${SITE}brain/` },
  ];
  const office = (ar) => ar
    ? 'جدة: حي الروضة، شارع الأمير سعود الفيصل · 059 999 7373\nمكة المكرمة: حي العوالي · 012 550 6117'
    : 'Jeddah: Al-Rawdah, Prince Saud Al-Faisal St · +966 59 999 7373\nMakkah: Al-Awali · +966 12 550 6117';
  const signatures = [
    { label: 'Email · Arabic', lang: 'ar', channel: 'email',
      body: `مع خالص التحية والتقدير،\n\n${nameAr}\n${titleAr}\nشركة أسلوب العمران للاستشارات الهندسية\n${office(true)}\ninfo@uslub-sa.com · uslub-sa.com` },
    { label: 'Email · English', lang: 'en', channel: 'email',
      body: `Kind regards,\n\n${nameEn}\n${titleEn}\nUslub Al-Umran Engineering Consultancy\n${office(false)}\ninfo@uslub-sa.com · uslub-sa.com` },
    { label: 'WhatsApp', lang: 'ar', channel: 'whatsapp',
      body: `${nameAr} | ${titleAr}\nأسلوب العمران للاستشارات الهندسية\n059 999 7373 · info@uslub-sa.com` },
  ];
  return { profile, items, signatures };
}
async function ensureSeeded(env, b) {
  if (b.seeded) return;
  const claim = await run(env, 'UPDATE brains SET seeded = 1 WHERE id = ? AND seeded = 0', b.id);
  b.seeded = 1;
  if (!claim.meta || !claim.meta.changes) return;            // someone else seeded it
  const t = nowIso();
  const { profile, items, signatures } = seedData(b);
  const stmts = [];
  const pk = Object.entries(profile).filter(([, v]) => v);
  if (pk.length) stmts.push(q(env, 'INSERT OR IGNORE INTO profile (brain_id, key, value, updated_at) VALUES ' + pk.map(() => '(?,?,?,?)').join(','), ...pk.flatMap(([k, v]) => [b.id, k, v, t])));
  for (const it of items) {
    stmts.push(q(env, 'INSERT INTO items (id, brain_id, kind, title, body, tags, pinned, source, search, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      rid('m'), b.id, it.kind, it.title, it.body, tagsStore(it.tags), it.pinned || 0, 'seed', searchText(it.title, it.body, it.tags.join(' ')), t, t));
  }
  for (const s of signatures) {
    stmts.push(q(env, 'INSERT INTO signatures (id, brain_id, label, lang, channel, body, is_default, search, created_at, updated_at) VALUES (?,?,?,?,?,?,1,?,?,?)',
      rid('s'), b.id, s.label, s.lang, s.channel, s.body, searchText(s.label, s.body), t, t));
  }
  stmts.push(q(env, 'INSERT INTO history (brain_id, ref_type, action, via, summary, at) VALUES (?,?,?,?,?,?)', b.id, 'brain', 'create', 'seed', 'Brain created with company facts and starter signatures', t));
  await env.DB.batch(stmts);
}

/* ───────── history ───────── */
const hist = (env, b, ref_id, ref_type, action, via, summary, before) =>
  q(env, 'INSERT INTO history (brain_id, ref_id, ref_type, action, via, summary, before, at) VALUES (?,?,?,?,?,?,?,?)',
    b.id, ref_id, ref_type, action, via || 'chat', oneLine(summary, 160), before ? JSON.stringify(before) : null, nowIso());

/* ───────── items ───────── */
function itemOut(r) {
  if (!r) return null;
  let meta = null;
  try { meta = r.meta ? JSON.parse(r.meta) : null; } catch (e) { meta = null; }
  return { id: r.id, kind: r.kind, title: r.title, body: r.body, tags: tagsOut(r.tags), pinned: !!r.pinned, status: r.status, due_at: r.due_at, meta,
    source: r.source, created_at: r.created_at, updated_at: r.updated_at, deleted_at: r.deleted_at };
}
const itemSearch = (it) => searchText(it.title, it.body, tagsOut(it.tags).join(' '), it.meta, it.status, it.kind);
function cleanMeta(m) {
  if (!m || typeof m !== 'object') return null;
  const out = {};
  for (const [k, v] of Object.entries(m).slice(0, 20)) if (v !== null && v !== undefined && v !== '') out[String(k).slice(0, 40)] = String(v).slice(0, 500);
  return Object.keys(out).length ? JSON.stringify(out) : null;
}
async function addItem(env, b, a, via) {
  const kind = KINDS.includes(a.kind) ? a.kind : 'memory';
  const title = str(a.title, 200), body = str(a.body, 20000);
  if (!title && !body) throw new Fail('text_required', 400, 'Give the text to save.');
  const t = nowIso();
  const row = { id: rid('m'), kind, title, body, tags: tagsStore(a.tags), pinned: a.pinned ? 1 : 0, status: str(a.status, 30), due_at: dueValue(a.due_at),
    meta: cleanMeta(a.meta), source: via || 'chat', created_at: t, updated_at: t };
  if (kind === 'task' && !row.status) row.status = 'open';
  if (kind === 'project' && !row.status) row.status = 'active';
  await env.DB.batch([
    q(env, 'INSERT INTO items (id, brain_id, kind, title, body, tags, pinned, status, due_at, meta, source, search, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      row.id, b.id, row.kind, row.title, row.body, row.tags, row.pinned, row.status, row.due_at, row.meta, row.source, itemSearch(row), t, t),
    hist(env, b, row.id, 'item', 'create', via, `${kind}: ${title || body}`),
  ]);
  return itemOut(row);
}
async function getItem(env, b, id) {
  return first(env, 'SELECT * FROM items WHERE id = ? AND brain_id = ?', String(id || '').trim(), b.id);
}
async function updateItem(env, b, id, a, via) {
  const cur = await getItem(env, b, id);
  if (!cur) throw new Fail('not_found', 404, `No item with id ${id}.`);
  const next = { ...cur };
  if (a.title !== undefined) next.title = str(a.title, 200);
  if (a.body !== undefined) next.body = str(a.body, 20000);
  if (a.append) next.body = [next.body, str(a.append, 20000)].filter(Boolean).join('\n');
  if (a.kind !== undefined && KINDS.includes(a.kind)) next.kind = a.kind;
  if (a.tags !== undefined) next.tags = tagsStore(a.tags);
  if (a.add_tags) next.tags = tagsStore([...tagsOut(next.tags), ...tagList(a.add_tags)]);
  if (a.pinned !== undefined) next.pinned = a.pinned ? 1 : 0;
  if (a.status !== undefined) next.status = str(a.status, 30);
  if (a.due_at !== undefined) next.due_at = dueValue(a.due_at);
  if (a.meta !== undefined) {
    let old = {};
    try { old = cur.meta ? JSON.parse(cur.meta) : {}; } catch (e) { old = {}; }
    next.meta = a.meta === null ? null : cleanMeta({ ...old, ...a.meta });
  }
  if (!next.title && !next.body) throw new Fail('text_required', 400, 'An item needs a title or text.');
  next.updated_at = nowIso();
  const action = a.pinned !== undefined && Object.keys(a).length === 1 ? (next.pinned ? 'pin' : 'unpin') : 'update';
  await env.DB.batch([
    q(env, 'UPDATE items SET kind=?, title=?, body=?, tags=?, pinned=?, status=?, due_at=?, meta=?, search=?, updated_at=? WHERE id=? AND brain_id=?',
      next.kind, next.title, next.body, next.tags, next.pinned, next.status, next.due_at, next.meta, itemSearch(next), next.updated_at, cur.id, b.id),
    hist(env, b, cur.id, 'item', action, via, `${next.kind}: ${next.title || next.body}`, itemOut(cur)),
  ]);
  return itemOut(next);
}

/* ───────── contacts ───────── */
const listStr = (v, max = 400) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean).join(', ') : str(v, max));
function contactOut(r) {
  return r && { id: r.id, name: r.name, name_alt: r.name_alt, company: r.company, role: r.role, relation: r.relation, phones: r.phones, emails: r.emails,
    notes: r.notes, tags: tagsOut(r.tags), pinned: !!r.pinned, created_at: r.created_at, updated_at: r.updated_at, deleted_at: r.deleted_at };
}
const contactSearch = (c) => searchText(c.name, c.name_alt, c.company, c.role, c.relation, c.phones, c.emails, c.notes, tagsOut(c.tags).join(' '));
async function saveContact(env, b, a, via) {
  const t = nowIso();
  const fields = ['name', 'name_alt', 'company', 'role', 'relation', 'phones', 'emails', 'notes'];
  const val = (k, v) => (k === 'phones' || k === 'emails' ? listStr(v) : k === 'notes' ? str(v, 4000) : str(v, 200));
  let cur = a.id ? await first(env, 'SELECT * FROM contacts WHERE id = ? AND brain_id = ?', a.id, b.id) : null;
  if (a.id && !cur) throw new Fail('not_found', 404, `No contact with id ${a.id}.`);
  if (!cur && a.name) {   // same name → update instead of duplicating
    cur = await first(env, 'SELECT * FROM contacts WHERE brain_id = ? AND deleted_at IS NULL AND (lower(name) = lower(?) OR lower(name_alt) = lower(?))', b.id, String(a.name).trim(), String(a.name).trim());
  }
  if (cur) {
    const next = { ...cur };
    for (const k of fields) if (a[k] !== undefined) next[k] = val(k, a[k]);
    if (a.add_notes) next.notes = [next.notes, str(a.add_notes, 4000)].filter(Boolean).join('\n');
    if (a.tags !== undefined) next.tags = tagsStore(a.tags);
    if (a.pinned !== undefined) next.pinned = a.pinned ? 1 : 0;
    if (!next.name) throw new Fail('name_required');
    next.updated_at = t;
    await env.DB.batch([
      q(env, 'UPDATE contacts SET name=?, name_alt=?, company=?, role=?, relation=?, phones=?, emails=?, notes=?, tags=?, pinned=?, search=?, updated_at=? WHERE id=? AND brain_id=?',
        next.name, next.name_alt, next.company, next.role, next.relation, next.phones, next.emails, next.notes, next.tags, next.pinned, contactSearch(next), t, cur.id, b.id),
      hist(env, b, cur.id, 'contact', 'update', via, `contact: ${next.name}`, contactOut(cur)),
    ]);
    return { ...contactOut(next), updated: true };
  }
  const name = str(a.name, 200);
  if (!name) throw new Fail('name_required', 400, 'A contact needs a name.');
  const row = { id: rid('c'), name, tags: tagsStore(a.tags), pinned: a.pinned ? 1 : 0, created_at: t, updated_at: t };
  for (const k of fields.slice(1)) row[k] = a[k] !== undefined ? val(k, a[k]) : null;
  await env.DB.batch([
    q(env, 'INSERT INTO contacts (id, brain_id, name, name_alt, company, role, relation, phones, emails, notes, tags, pinned, search, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      row.id, b.id, row.name, row.name_alt, row.company, row.role, row.relation, row.phones, row.emails, row.notes, row.tags, row.pinned, contactSearch(row), t, t),
    hist(env, b, row.id, 'contact', 'create', via, `contact: ${name}`),
  ]);
  return { ...contactOut(row), created: true };
}

/* ───────── signatures ───────── */
function sigOut(r) { return r && { id: r.id, label: r.label, lang: r.lang, channel: r.channel, body: r.body, is_default: !!r.is_default, updated_at: r.updated_at, deleted_at: r.deleted_at }; }
async function saveSignature(env, b, a, via) {
  const lang = LANGS.includes(a.lang) ? a.lang : 'ar';
  const channel = CHANNELS.includes(a.channel) ? a.channel : 'email';
  const body = str(a.body, 4000);
  if (!body) throw new Fail('text_required', 400, 'Give the full signature text.');
  const t = nowIso();
  let cur = a.id ? await first(env, 'SELECT * FROM signatures WHERE id = ? AND brain_id = ?', a.id, b.id)
    : await first(env, 'SELECT * FROM signatures WHERE brain_id = ? AND lang = ? AND channel = ? AND deleted_at IS NULL ORDER BY is_default DESC, updated_at DESC', b.id, lang, channel);
  if (a.id && !cur) throw new Fail('not_found', 404);
  const label = str(a.label, 80) || (cur && cur.label) || `${channel === 'whatsapp' ? 'WhatsApp' : channel[0].toUpperCase() + channel.slice(1)} · ${lang === 'ar' ? 'Arabic' : lang === 'en' ? 'English' : 'Bilingual'}`;
  if (cur && !a.as_new) {
    await env.DB.batch([
      q(env, 'UPDATE signatures SET label=?, lang=?, channel=?, body=?, search=?, updated_at=?, deleted_at=NULL WHERE id=?', label, lang, channel, body, searchText(label, body), t, cur.id),
      hist(env, b, cur.id, 'signature', 'update', via, `signature: ${label}`, sigOut(cur)),
    ]);
    return sigOut({ ...cur, label, lang, channel, body, updated_at: t });
  }
  const id = rid('s');
  await env.DB.batch([
    q(env, 'INSERT INTO signatures (id, brain_id, label, lang, channel, body, is_default, search, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)', id, b.id, label, lang, channel, body, cur ? 0 : 1, searchText(label, body), t, t),
    hist(env, b, id, 'signature', 'create', via, `signature: ${label}`),
  ]);
  return sigOut({ id, label, lang, channel, body, is_default: cur ? 0 : 1, updated_at: t });
}

/* ───────── profile ───────── */
const PROFILE_KEYS = {
  name_ar: 'Name (Arabic)', name_en: 'Name (English)', title_ar: 'Title (Arabic)', title_en: 'Title (English)', nickname: 'Preferred form of address',
  phones: 'Phones', emails: 'Emails', websites: 'Websites', social: 'Social links', addresses: 'Addresses', bio: 'Bio', languages: 'Languages',
  timezone: 'Time zone', assistant_style: 'How Claude should work with him',
};
const keyOk = (k) => /^[a-z][a-z0-9_.]{0,47}$/.test(k);
async function profileAll(env, b) {
  const rows = await all(env, 'SELECT key, value, updated_at FROM profile WHERE brain_id = ? ORDER BY key', b.id);
  return Object.fromEntries(rows.map((r) => [r.key, r.value]));
}
async function profileSet(env, b, fields, via) {
  if (!fields || typeof fields !== 'object') throw new Fail('fields_required', 400, 'Pass fields as an object, e.g. {"phones": "0555…"}.');
  const t = nowIso();
  const before = await profileAll(env, b);
  const stmts = [];
  const changed = [];
  for (const [rawK, v] of Object.entries(fields).slice(0, 40)) {
    const k = String(rawK).trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (!keyOk(k)) throw new Fail('bad_key', 400, `Profile keys use a-z, 0-9, _ and . (got "${rawK}").`);
    const value = Array.isArray(v) ? v.map(String).filter(Boolean).join(', ') : v == null ? '' : String(v).trim().slice(0, 4000);
    if ((before[k] || '') === value) continue;
    changed.push(k);
    stmts.push(value
      ? q(env, 'INSERT INTO profile (brain_id, key, value, updated_at) VALUES (?,?,?,?) ON CONFLICT (brain_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at', b.id, k, value, t)
      : q(env, 'DELETE FROM profile WHERE brain_id = ? AND key = ?', b.id, k));
  }
  if (!changed.length) return { changed: [] };
  stmts.push(hist(env, b, 'profile', 'profile', 'update', via, 'profile: ' + changed.join(', '), Object.fromEntries(changed.map((k) => [k, before[k] || null]))));
  await env.DB.batch(stmts);
  return { changed };
}

/* ───────── delete / restore (any id) ───────── */
const TABLE = { m: ['items', 'item'], c: ['contacts', 'contact'], s: ['signatures', 'signature'] };
async function setDeleted(env, b, id, del, via) {
  id = String(id || '').trim();
  const tb = TABLE[id.split('_')[0]];
  if (!tb) throw new Fail('not_found', 404, `Unknown id "${id}". Ids look like m_…, c_… or s_….`);
  const cur = await first(env, `SELECT * FROM ${tb[0]} WHERE id = ? AND brain_id = ?`, id, b.id);
  if (!cur) throw new Fail('not_found', 404, `No item with id ${id}.`);
  const label = cur.title || cur.name || cur.label || oneLine(cur.body, 60);
  await env.DB.batch([
    q(env, `UPDATE ${tb[0]} SET deleted_at = ?, updated_at = ? WHERE id = ?`, del ? nowIso() : null, nowIso(), id),
    hist(env, b, id, tb[1], del ? 'delete' : 'restore', via, `${tb[1]}: ${label}`),
  ]);
  return { id, type: tb[1], label, deleted: !!del };
}

/* ───────── search ───────── */
async function search(env, b, query, o = {}) {
  const words = queryWords(query);
  const limit = Math.min(Math.max(Number(o.limit) || 15, 1), 50);
  if (!words.length) return [];
  const del = o.include_deleted ? '' : 'AND deleted_at IS NULL';
  const any = words.map(() => "search LIKE ? ESCAPE '\\'").join(' OR ');
  const params = words.map(likeEsc);
  const kinds = (Array.isArray(o.kinds) ? o.kinds : o.kinds ? String(o.kinds).split(',') : []).map((k) => k.trim()).filter(Boolean);
  const itemKinds = kinds.filter((k) => KINDS.includes(k));
  const want = (t) => !kinds.length || kinds.includes(t) || (t === 'item' && itemKinds.length);
  const stm = [];
  if (want('item')) stm.push(q(env, `SELECT * FROM items WHERE brain_id = ? ${del} ${itemKinds.length ? `AND kind IN (${itemKinds.map(() => '?').join(',')})` : ''} AND (${any}) ORDER BY pinned DESC, updated_at DESC LIMIT 200`, b.id, ...itemKinds, ...params));
  if (want('contact')) stm.push(q(env, `SELECT * FROM contacts WHERE brain_id = ? ${del} AND (${any}) ORDER BY pinned DESC, updated_at DESC LIMIT 100`, b.id, ...params));
  if (want('signature')) stm.push(q(env, `SELECT * FROM signatures WHERE brain_id = ? ${del} AND (${any}) LIMIT 30`, b.id, ...params));
  const res = stm.length ? await env.DB.batch(stm) : [];
  const rows = res.flatMap((r) => r.results || r || []);
  const score = (s) => words.reduce((n, w) => n + (String(s).includes(w) ? 1 : 0), 0);
  const out = rows.map((r) => {
    const type = r.id.startsWith('c_') ? 'contact' : r.id.startsWith('s_') ? 'signature' : 'item';
    return { type, s: score(r.search) * 10 + (r.pinned ? 3 : 0) + (norm(r.title || r.name || r.label).includes(words[0]) ? 2 : 0), r };
  });
  if (want('profile')) {
    const p = await profileAll(env, b);
    for (const [k, v] of Object.entries(p)) {
      const s = searchText(k.replace(/[._]/g, ' '), v);
      const sc = score(s);
      if (sc) out.push({ type: 'profile', s: sc * 10 + 1, r: { id: 'profile:' + k, key: k, value: v } });
    }
  }
  const need = words.length > 1 ? Math.min(words.length, 2) : 1;     // prefer results matching several words
  const strong = out.filter((x) => Math.floor(x.s / 10) >= need);
  return (strong.length ? strong : out).sort((x, y) => y.s - x.s || String(y.r.updated_at || '').localeCompare(String(x.r.updated_at || ''))).slice(0, limit)
    .map((x) => x.type === 'contact' ? { type: 'contact', ...contactOut(x.r) } : x.type === 'signature' ? { type: 'signature', ...sigOut(x.r) } : x.type === 'profile' ? { type: 'profile', ...x.r } : { type: 'item', ...itemOut(x.r) });
}

/* ───────── context (instructions, brain_load, resource) ───────── */
async function loadAll(env, b, full) {
  const L = full ? { pinned: 60, prefs: 60, contacts: 80, tasks: 40, projects: 30, recent: 25 } : { pinned: 14, prefs: 15, contacts: 12, tasks: 8, projects: 8, recent: 6 };
  const r = await env.DB.batch([
    q(env, 'SELECT key, value FROM profile WHERE brain_id = ? ORDER BY key', b.id),
    q(env, 'SELECT * FROM signatures WHERE brain_id = ? AND deleted_at IS NULL ORDER BY is_default DESC, lang, channel', b.id),
    q(env, "SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NULL AND pinned = 1 AND kind NOT IN ('task') ORDER BY updated_at DESC LIMIT ?", b.id, L.pinned),
    q(env, "SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NULL AND pinned = 0 AND kind = 'preference' ORDER BY updated_at DESC LIMIT ?", b.id, L.prefs),
    q(env, 'SELECT * FROM contacts WHERE brain_id = ? AND deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC LIMIT ?', b.id, L.contacts),
    q(env, "SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NULL AND kind = 'task' AND COALESCE(status,'open') NOT IN ('done','cancelled') ORDER BY CASE WHEN due_at IS NULL THEN 1 ELSE 0 END, due_at, pinned DESC LIMIT ?", b.id, L.tasks),
    q(env, "SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NULL AND kind = 'project' AND COALESCE(status,'active') NOT IN ('done','cancelled','archived') ORDER BY pinned DESC, updated_at DESC LIMIT ?", b.id, L.projects),
    q(env, "SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NULL AND pinned = 0 AND kind IN ('memory','note','highlight','summary') ORDER BY updated_at DESC LIMIT ?", b.id, L.recent),
    q(env, 'SELECT kind, COUNT(*) AS n FROM items WHERE brain_id = ? AND deleted_at IS NULL GROUP BY kind', b.id),
    q(env, 'SELECT COUNT(*) AS n FROM contacts WHERE brain_id = ? AND deleted_at IS NULL', b.id),
  ]);
  const R = (i) => r[i].results || [];
  return {
    profile: Object.fromEntries(R(0).map((x) => [x.key, x.value])), signatures: R(1), pinned: R(2), prefs: R(3), contacts: R(4), tasks: R(5), projects: R(6), recent: R(7),
    counts: Object.fromEntries(R(8).map((x) => [x.kind, x.n])), contactCount: (R(9)[0] || {}).n || 0,
  };
}
const ownerName = (p) => [p.name_en, p.name_ar].filter(Boolean).join(' / ') || 'the owner';

function itemLine(it, n) {
  const bits = [];
  if (it.kind === 'task') bits.push(it.due_at ? `due ${fmtWhen(it.due_at)}` : 'no due date');
  if (it.kind === 'project' && it.status) bits.push(it.status);
  if (it.meta) { try { const m = JSON.parse(it.meta); for (const [k, v] of Object.entries(m).slice(0, 4)) bits.push(`${k}: ${v}`); } catch (e) { /* ignore */ } }
  const tags = tagsOut(it.tags);
  const head = it.title ? `**${oneLine(it.title, 120)}**` : '';
  const body = it.body ? oneLine(it.body, n) : '';
  return `- [${it.id}] ${head}${head && body ? ' — ' : ''}${body}${bits.length ? ` (${bits.join('; ')})` : ''}${tags.length ? ` #${tags.join(' #')}` : ''}`;
}
function contactLine(c, full) {
  const parts = [c.name + (c.name_alt ? ` (${c.name_alt})` : ''), [c.role, c.company].filter(Boolean).join(', '), c.relation, c.phones, c.emails, full && c.notes ? oneLine(c.notes, 300) : ''].filter(Boolean);
  return `- [${c.id}] ${parts.join(' · ')}`;
}

async function buildContext(env, b, full) {
  const d = await loadAll(env, b, full);
  const p = d.profile;
  const out = [];
  const add = (s) => out.push(s);
  const personal = Object.entries(p).filter(([k]) => !k.startsWith('company.'));
  const ORDER = ['name_ar', 'name_en', 'tagline', 'services', 'office_jeddah', 'office_makkah', 'email', 'domain', 'instagram', 'unified_no', 'vat', 'sce_licence', 'jeddah_municipality_reg'];
  const rank = (k) => { const i = ORDER.indexOf(k.slice(8)); return i < 0 ? 99 : i; };
  const company = Object.entries(p).filter(([k]) => k.startsWith('company.')).sort((x, y) => rank(x[0]) - rank(y[0]) || x[0].localeCompare(y[0]));
  add(`## Who he is\n` + (personal.length ? personal.map(([k, v]) => `- ${PROFILE_KEYS[k] || k}: ${full ? v : clip(v, 400)}`).join('\n') : '- (no personal details saved yet)'));
  const missing = ['phones', 'emails'].filter((k) => !p[k]);
  if (missing.length) add(`(Not saved yet: ${missing.join(', ')}. Ask once when relevant, then save with profile_set.)`);
  if (company.length) add(`## Company\n` + company.map(([k, v]) => `- ${k.slice(8).replace(/_/g, ' ')}: ${full ? v : clip(v, 420)}`).join('\n'));
  if (d.pinned.length) add(`## Pinned & highlighted (most important)\n` + d.pinned.map((x) => itemLine(x, full ? 1500 : 320)).join('\n'));
  if (d.prefs.length) add(`## Standing preferences\n` + d.prefs.map((x) => itemLine(x, full ? 800 : 240)).join('\n'));
  if (d.signatures.length) {
    add(`## Signatures (use the one matching the language and channel)\n` + d.signatures.map((s) =>
      full ? `### [${s.id}] ${s.label} — ${s.lang}/${s.channel}\n\`\`\`\n${s.body}\n\`\`\`` : `- [${s.id}] ${s.label} (${s.lang}/${s.channel}): ${oneLine(s.body, 200)}`).join('\n'));
  }
  if (d.contacts.length) add(`## Key contacts${full ? '' : ` (${d.contactCount} saved; showing pinned and recent — use recall for others)`}\n` + d.contacts.map((c) => contactLine(c, full)).join('\n'));
  if (d.projects.length) add(`## Active projects\n` + d.projects.map((x) => itemLine(x, full ? 900 : 200)).join('\n'));
  if (d.tasks.length) add(`## Open tasks & reminders (today is ${riyadhDate()})\n` + d.tasks.map((x) => itemLine(x, full ? 600 : 160)).join('\n'));
  if (d.recent.length) add(`## Recent notes & memories\n` + d.recent.map((x) => `${itemLine(x, full ? 1200 : 220)} _(${dayOf(x.updated_at)})_`).join('\n'));
  const totals = Object.entries(d.counts).map(([k, n]) => `${n} ${n === 1 ? k : k === 'memory' ? 'memories' : k + 's'}`).join(', ');
  add(`_Brain totals: ${totals || 'empty'}${d.contactCount ? `, ${d.contactCount} contacts` : ''}, ${d.signatures.length} signatures._`);
  const budget = full ? FULL_BUDGET : BRIEF_BUDGET;
  let text = '';
  for (const s of out) {
    if (text.length + s.length + 2 > budget) { text += `\n\n_(…trimmed — ${full ? 'use recall / list_items for more' : 'call brain_load for everything'})_`; break; }
    text += (text ? '\n\n' : '') + s;
  }
  return { text, profile: p };
}

function instructionsText(ctx, b) {
  const who = ownerName(ctx.profile);
  return `# Uslub Brain — the persistent memory of ${who}
You are connected to **Uslub Brain** (عقل أسلوب), the private, persistent memory of ${who}${ctx.profile.title_en ? `, ${ctx.profile.title_en}` : ''} of Uslub Al-Umran Engineering Consultancy (شركة أسلوب العمران للاستشارات الهندسية). It already knows who he is, the company, his signatures, contacts and preferences, so never ask him to re-introduce himself or repeat anything saved here.

How to use it (do this without being asked):
1. At the start of every conversation, call \`brain_load\` once before your first answer, quietly (the summary below is trimmed). Then just help; don't recite the brain back unless asked.
2. Whenever he shares something lasting (a fact, a preference, a decision, a person, a number, an address, a project update) or says "remember / احفظ / تذكّر / سجّل", save it right away with the most specific tool: \`profile_set\` (his own details), \`contact_save\` (people and companies), \`signature_set\`, \`project_save\`, \`task_add\` (anything with a deadline), otherwise \`remember\`. Confirm in a few words ("Saved ✓ / تم الحفظ ✓"). Don't save small talk or one-off details.
3. "note / ملاحظة / دوّن" → \`note\`. "highlight / pin / important / مهم / ثبّت" → \`highlight\`. "forget / delete / احذف / انسَ" → \`forget\` (it can be restored). Correct outdated entries with \`update_item\` instead of adding duplicates.
4. Before answering about people, phone numbers, projects, clients, past decisions or "what did I say about…", call \`recall\` first (it handles Arabic spelling variants).
5. When drafting an email, letter or WhatsApp message for him, end it with his saved signature for that language and channel (\`signature_get\`).
6. At the end of a long or important conversation, or when he says "wrap up / لخّص / احفظ الجلسة", call \`session_summary\` with what was learned, decided and still open.
7. To make any list or table into a real Excel file, call \`make_excel\` (or \`export_brain\` with format excel) and give him the download link. To import a list he attaches (Excel/CSV), read it and map its columns, then use \`contacts_import\`${accessOf(b) === 'full' ? ' or \`attendance_import_employees\`' : ''}.
${accessOf(b) === 'off' ? '' : `8. He can ask about the company attendance system: use the attendance_* tools (\`attendance_today\`, \`attendance_employees\`, \`attendance_report\`, \`attendance_employee_log\`, \`attendance_excuses\`, \`attendance_issues\`) and \`attendance_export\` for Excel files (report, payroll, daily log, employee list, today, excuses). ${accessOf(b) === 'full' ? 'You can also add/update employees, import employee lists (always preview first and apply with confirm=true only after he agrees), approve or reject excuses and correct a day — confirm changes with him before making them.' : 'Access is read-only: you cannot change attendance data.'} Never reveal employee PINs except the one returned when you add a new employee.\n`}Reply in the language he writes in (Arabic or English). Dates and times are Saudi time (Asia/Riyadh); today is ${riyadhDate()}.

# Brain summary (as of this connection)
${ctx.text}`;
}

/* ───────── files (Excel downloads) ───────── */
const FILE_TTL = 7 * 86400e3;
const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
async function saveFile(env, b, name, bytes, mime = XLSX_MIME) {
  if (bytes.length > 1.3 * 1024 * 1024) throw new Fail('file_too_large', 400, 'The file is too large. Choose a shorter period or fewer rows.');
  const tok = newSecret(24);
  await env.DB.batch([
    q(env, 'DELETE FROM files WHERE expires_at < ?', nowIso()),
    q(env, 'INSERT INTO files (id_hash, brain_id, name, mime, size, data, created_at, expires_at) VALUES (?,?,?,?,?,?,?,?)',
      await sha256(tok), b.id, String(name).slice(0, 180), mime, bytes.length, b64(bytes), nowIso(), addMs(FILE_TTL)),
    hist(env, b, null, 'file', 'create', 'chat', 'file: ' + name),
  ]);
  return `${String(env.PUBLIC_URL || '').replace(/\/+$/, '')}/f/${tok}`;
}
async function serveFile(env, tok) {
  const f = /^[A-Za-z0-9_-]{20,64}$/.test(tok) && await first(env, 'SELECT * FROM files WHERE id_hash = ?', await sha256(tok));
  if (!f || f.expires_at < nowIso()) return page('Uslub Brain', `<span class="eyebrow">Uslub Brain</span><h1>انتهت صلاحية الرابط</h1><p class="en">This download link has expired or does not exist. Ask Claude to create the file again.</p>`, 404);
  const ascii = f.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return new Response(unb64(f.data), { headers: { 'content-type': f.mime, 'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(f.name)}`,
    'cache-control': 'private, no-store', ...SEC_HEADERS } });
}
// Excel from rows Claude composes (any list: contacts, projects, a comparison table…).
async function makeExcel(env, b, a) {
  const sheets = (Array.isArray(a.sheets) ? a.sheets : []).slice(0, 20).map((sh, i) => {
    const columns = (Array.isArray(sh.columns) ? sh.columns : []).slice(0, 60).map((c) => String(c == null ? '' : c).slice(0, 200));
    const rows = (Array.isArray(sh.rows) ? sh.rows : []).slice(0, 20000).map((r) => (Array.isArray(r) ? r : columns.map((c) => (r && typeof r === 'object' ? r[c] : '')))
      .slice(0, 60).map((v) => (v === null || v === undefined ? '' : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 'yes' : 'no') : String(v).slice(0, 32000))));
    const n = Math.max(columns.length, ...rows.map((r) => r.length), 1);
    while (columns.length < n) columns.push('');
    return { name: str(sh.name, 31) || `Sheet ${i + 1}`, headers: columns, rows, rtl: a.rtl !== undefined ? !!a.rtl : /[\u0600-\u06FF]/.test(columns.join('') + JSON.stringify(rows.slice(0, 5))) };
  });
  if (!sheets.length) throw new Fail('sheets_required', 400, 'Give at least one sheet with columns and rows.');
  const name = (str(a.file_name, 120) || 'Uslub').replace(/\.xlsx$/i, '').replace(/[\\/:*?"<>|]/g, '-') + '.xlsx';
  const url = await saveFile(env, b, name, await buildXlsx(sheets));
  return ok(`Excel file ready ✓ — ${name}\n${sheets.map((x) => `• ${x.name}: ${x.rows.length} rows × ${x.headers.length} columns`).join('\n')}\nDownload (valid 7 days): ${url}\n\nGive the user this link as a clickable link.`);
}
async function brainExcel(env, b) {
  const d = await exportJson(env, b);
  const live = d.items.filter((x) => !x.deleted_at);
  const sheet = (name, headers, rows) => ({ name, headers, rows, rtl: true });
  const items = (kind) => live.filter((x) => x.kind === kind);
  const sheets = [
    sheet('Contacts', ['Name', 'Other name', 'Company', 'Role', 'Relation', 'Phones', 'Emails', 'Notes', 'Tags'], d.contacts.filter((c) => !c.deleted_at).map((c) => [c.name, c.name_alt || '', c.company || '', c.role || '', c.relation || '', c.phones || '', c.emails || '', c.notes || '', c.tags.join(', ')])),
    sheet('Tasks', ['Task', 'Due', 'Status', 'Tags', 'Id'], items('task').map((x) => [x.body || x.title || '', x.due_at || '', x.status || '', x.tags.join(', '), x.id])),
    sheet('Projects', ['Project', 'Status', 'Client', 'Location', 'Service', 'Notes', 'Id'], items('project').map((x) => [x.title || '', x.status || '', (x.meta || {}).client || '', (x.meta || {}).location || '', (x.meta || {}).service || '', x.body || '', x.id])),
    sheet('Memory', ['Type', 'Title', 'Text', 'Pinned', 'Tags', 'Updated', 'Id'], live.filter((x) => !['task', 'project'].includes(x.kind)).map((x) => [x.kind, x.title || '', x.body || '', x.pinned ? 'yes' : '', x.tags.join(', '), dayOf(x.updated_at), x.id])),
    sheet('Profile', ['Key', 'Value'], d.profile.map((p) => [p.key, p.value])),
  ];
  const url = await saveFile(env, b, `Uslub Brain ${riyadhDate()}.xlsx`, await buildXlsx(sheets));
  return ok(`Excel export ready ✓ — ${sheets.map((x) => `${x.name} ${x.rows.length}`).join(' · ')}\nDownload (valid 7 days): ${url}`);
}
async function importContacts(env, b, a) {
  const rows = (Array.isArray(a.rows) ? a.rows : []).slice(0, 200);
  if (!rows.length) throw new Fail('rows_required', 400, 'No rows to import.');
  let created = 0, updated = 0;
  const errors = [];
  for (let i = 0; i < rows.length; i++) {
    try {
      const r = await saveContact(env, b, { ...rows[i], id: undefined, pinned: undefined }, 'chat');
      if (r.created) created++; else updated++;
    } catch (e) { errors.push(`row ${i + 1}: ${e.detail || e.message}`); }
  }
  return ok(`Contacts imported ✓ — ${created} new, ${updated} updated${errors.length ? `, ${errors.length} skipped (${errors.slice(0, 10).join('; ')})` : ''}.`);
}
const ATT = makeAttendance({ Fail, norm, saveFile });
const accessOf = (b) => (['read', 'full'].includes(b && b.attendance_access) ? b.attendance_access : 'off');

/* ───────── MCP: tools ───────── */
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const WR = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const DEL = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
const tagsSchema = { type: 'array', items: { type: 'string' }, description: 'Optional short tags, e.g. ["client", "jeddah"].' };

const TOOLS = [
  { name: 'brain_load', title: 'Load the brain', annotations: { ...RO, title: 'Load the brain' },
    description: 'Load everything saved in Uslub Brain: who the user is (name, title, phones, emails, websites), company facts, pinned/highlighted items, standing preferences, signatures, key contacts, active projects, open tasks and recent notes. Call this once at the START of every conversation, before answering, and whenever you need the full picture.',
    inputSchema: S({}) },
  { name: 'remember', title: 'Remember', annotations: { ...WR, title: 'Remember' },
    description: 'Save a lasting fact, preference, decision or piece of context to the user\'s permanent memory. Use it whenever the user says "remember", "احفظ" or "تذكّر", or shares something worth knowing in future chats. Write the text as a clear, self-contained statement (who/what/when). Use kind="preference" for how he likes things done. For people use contact_save, for his own details profile_set, for deadlines task_add.',
    inputSchema: S({ text: { type: 'string', description: 'The fact to remember, self-contained.' }, title: { type: 'string', description: 'Optional short title.' },
      kind: { type: 'string', enum: ['memory', 'preference'], description: 'memory (default) or preference.' }, tags: tagsSchema, pin: { type: 'boolean', description: 'Pin it so it is always in the start-of-chat summary.' } }, ['text']) },
  { name: 'note', title: 'Take a note', annotations: { ...WR, title: 'Take a note' },
    description: 'Save a note (meeting notes, ideas, a draft, a list, minutes). Use when the user says "note", "ملاحظة" or "دوّن", or wants something written down for later.',
    inputSchema: S({ text: { type: 'string', description: 'The note text (can be long, markdown allowed).' }, title: { type: 'string' }, tags: tagsSchema, project: { type: 'string', description: 'Optional project or client name this note belongs to.' } }, ['text']) },
  { name: 'highlight', title: 'Highlight / pin', annotations: { ...WR, title: 'Highlight / pin' },
    description: 'Mark something as important so it appears at the top of every new chat. Either pin an existing entry by id, or save new text as a pinned highlight. Use when the user says "highlight", "pin", "important", "مهم" or "ثبّت". Set unpin=true to remove the highlight.',
    inputSchema: S({ id: { type: 'string', description: 'Id of an existing item (m_…) or contact (c_…) to pin.' }, text: { type: 'string', description: 'New text to save as a pinned highlight.' }, title: { type: 'string' }, tags: tagsSchema, unpin: { type: 'boolean' } }) },
  { name: 'recall', title: 'Recall / search', annotations: { ...RO, title: 'Recall / search' },
    description: 'Search everything in the brain: memories, notes, highlights, tasks, projects, contacts, signatures and profile. Arabic-aware (أ/إ/آ, ة/ه, ى/ي and Arabic digits match), phone numbers match with or without spaces or +966. Use before answering any question about people, numbers, projects or what the user said before.',
    inputSchema: S({ query: { type: 'string', description: 'Words to look for (Arabic or English).' },
      types: { type: 'array', items: { type: 'string', enum: ['item', 'contact', 'signature', 'profile', ...KINDS] }, description: 'Optional filter.' },
      limit: { type: 'integer', minimum: 1, maximum: 50 }, include_deleted: { type: 'boolean' } }, ['query']) },
  { name: 'list_items', title: 'List items', annotations: { ...RO, title: 'List items' },
    description: 'List saved entries by kind (memory, note, highlight, preference, task, project, summary) or tag, newest first; pinned_only for highlights; deleted=true shows the trash (restorable with forget restore=true).',
    inputSchema: S({ kind: { type: 'string', enum: KINDS }, tag: { type: 'string' }, pinned_only: { type: 'boolean' }, status: { type: 'string' }, deleted: { type: 'boolean' },
      limit: { type: 'integer', minimum: 1, maximum: 100 }, offset: { type: 'integer', minimum: 0 } }) },
  { name: 'update_item', title: 'Update an entry', annotations: { ...WR, title: 'Update an entry' },
    description: 'Correct or extend a saved entry (m_… id) instead of saving a duplicate: change its text, title, tags, kind, status (task: open/done; project: active/on_hold/done), due date or project details, or append text. The previous version is kept in the history.',
    inputSchema: S({ id: { type: 'string' }, text: { type: 'string', description: 'Replace the text.' }, append: { type: 'string', description: 'Add text at the end.' }, title: { type: 'string' },
      tags: tagsSchema, kind: { type: 'string', enum: KINDS }, status: { type: 'string' }, due: { type: 'string', description: 'YYYY-MM-DD or ISO time; empty string clears it.' }, pin: { type: 'boolean' },
      details: { type: 'object', additionalProperties: { type: 'string' }, description: 'Project details to merge (client, location, plot, stage, value, …).' } }, ['id']) },
  { name: 'forget', title: 'Forget / restore', annotations: { ...DEL, title: 'Forget / restore' },
    description: 'Delete an entry (memory, note, task, project, contact or signature) by id. It goes to the trash and can be brought back with restore=true. Use when the user says "forget", "delete", "احذف" or "انسَ", or something is wrong and should not be kept.',
    inputSchema: S({ id: { type: 'string' }, restore: { type: 'boolean', description: 'true = bring a deleted entry back.' } }, ['id']) },
  { name: 'profile_get', title: 'Get profile', annotations: { ...RO, title: 'Get profile' },
    description: 'Get the user\'s own profile (name, title, phones, emails, websites, social links, addresses, bio) and the company facts (company.* keys: registration numbers, offices, phones, hours, email, services).',
    inputSchema: S({}) },
  { name: 'profile_set', title: 'Set profile details', annotations: { ...WR, title: 'Set profile details' },
    description: 'Save or change the user\'s own details or company facts. Keys: name_ar, name_en, title_ar, title_en, nickname, phones, emails, websites, social, addresses, bio, languages, assistant_style, or company.<anything> (e.g. company.office_jeddah). Values are text (lists may be arrays). An empty string removes a key. Put several numbers in one value, e.g. phones: "Mobile 05…, Office 012…".',
    inputSchema: S({ fields: { type: 'object', additionalProperties: { anyOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] }, description: 'Keys and values to save.' } }, ['fields']) },
  { name: 'signature_get', title: 'Get a signature', annotations: { ...RO, title: 'Get a signature' },
    description: 'Get the user\'s signature for a language (ar / en) and channel (email, whatsapp, letter, sms). Use it at the end of every email or message you draft for him. Without arguments, lists all signatures.',
    inputSchema: S({ lang: { type: 'string', enum: LANGS }, channel: { type: 'string', enum: CHANNELS } }) },
  { name: 'signature_set', title: 'Save a signature', annotations: { ...WR, title: 'Save a signature' },
    description: 'Save or replace the user\'s signature for a language and channel (email Arabic, email English, WhatsApp, letter…). Give the full signature text exactly as it should appear, with line breaks.',
    inputSchema: S({ lang: { type: 'string', enum: LANGS }, channel: { type: 'string', enum: CHANNELS }, text: { type: 'string', description: 'The full signature.' }, label: { type: 'string' } }, ['lang', 'channel', 'text']) },
  { name: 'contact_save', title: 'Save a contact', annotations: { ...WR, title: 'Save a contact' },
    description: 'Save or update a person or company the user deals with: name (Arabic and/or English), company, role, relation (client, contractor, employee, partner, government…), phones, emails, notes. Saving an existing name updates it instead of duplicating. Use contact_find or recall to look people up.',
    inputSchema: S({ id: { type: 'string', description: 'Existing contact id (c_…) to update.' }, name: { type: 'string' }, name_alt: { type: 'string', description: 'Name in the other language.' },
      company: { type: 'string' }, role: { type: 'string' }, relation: { type: 'string' }, phones: { type: 'string' }, emails: { type: 'string' },
      notes: { type: 'string', description: 'Replaces the notes.' }, add_notes: { type: 'string', description: 'Appends to the notes.' }, tags: tagsSchema, pin: { type: 'boolean' } }) },
  { name: 'contact_find', title: 'Find a contact', annotations: { ...RO, title: 'Find a contact' },
    description: 'Find people and companies by name, company, role or phone number (Arabic-aware). Empty query lists pinned and recent contacts.',
    inputSchema: S({ query: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 50 } }) },
  { name: 'project_save', title: 'Save a project / client', annotations: { ...WR, title: 'Save a project / client' },
    description: 'Create or update a project or client file: name, client, location, service (design, permit, survey, supervision, interior, arbitration…), status (active, on_hold, done), and notes. Updating by id merges the new details.',
    inputSchema: S({ id: { type: 'string', description: 'Existing project id (m_…) to update.' }, name: { type: 'string' }, client: { type: 'string' }, location: { type: 'string' }, service: { type: 'string' },
      status: { type: 'string', enum: ['active', 'on_hold', 'done', 'cancelled'] }, notes: { type: 'string' }, details: { type: 'object', additionalProperties: { type: 'string' } }, tags: tagsSchema, pin: { type: 'boolean' } }) },
  { name: 'task_add', title: 'Add a task / reminder', annotations: { ...WR, title: 'Add a task / reminder' },
    description: 'Save a task, follow-up or reminder, optionally with a due date (YYYY-MM-DD, or ISO time with +03:00). It shows up in every new chat until done. Mark it done later with task_done.',
    inputSchema: S({ text: { type: 'string' }, due: { type: 'string' }, project: { type: 'string' }, tags: tagsSchema, pin: { type: 'boolean' } }, ['text']) },
  { name: 'task_done', title: 'Complete a task', annotations: { ...WR, title: 'Complete a task' },
    description: 'Mark a task done (or reopen it with reopen=true).',
    inputSchema: S({ id: { type: 'string' }, reopen: { type: 'boolean' } }, ['id']) },
  { name: 'session_summary', title: 'Save session summary', annotations: { ...WR, title: 'Save session summary' },
    description: 'Call at the end of a long or important conversation (or when the user says "wrap up" / "لخّص") to save what was learned. Saves a dated summary plus each lasting learning, decision and follow-up as its own entry so future chats know them. Don\'t repeat facts that are already saved.',
    inputSchema: S({ summary: { type: 'string', description: 'A few sentences on what the conversation was about and its outcome.' }, title: { type: 'string' },
      learnings: { type: 'array', items: { type: 'string' }, description: 'New lasting facts about the user, company, people or preferences.' },
      decisions: { type: 'array', items: { type: 'string' } },
      todos: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, due: { type: 'string' } }, required: ['text'] } },
      preferences: { type: 'array', items: { type: 'string' }, description: 'How he likes things done (tone, format, language…).' }, tags: tagsSchema }, ['summary']) },
  { name: 'history', title: 'Recent activity', annotations: { ...RO, title: 'Recent activity' },
    description: 'Show recent changes to the brain (what was saved, edited or deleted, and from where), or the edit history of one entry by id, including previous versions.',
    inputSchema: S({ id: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 100 } }) },
  { name: 'export_brain', title: 'Export the brain', annotations: { ...RO, title: 'Export the brain' },
    description: 'Export the whole brain as Markdown (readable), JSON (complete backup) or an Excel file (contacts, tasks, projects, memory, profile — returns a download link).',
    inputSchema: S({ format: { type: 'string', enum: ['markdown', 'json', 'excel'] } }) },
  { name: 'make_excel', title: 'Make an Excel file', annotations: { ...RO, title: 'Make an Excel file' },
    description: 'Create a real Excel (.xlsx) file from any list or table you prepared in the chat (contacts, projects, a price comparison, a schedule…) and return a download link valid for 7 days. Sheets are right-to-left automatically when they contain Arabic. For attendance data prefer attendance_export. Give the user the link.',
    inputSchema: S({ file_name: { type: 'string' }, sheets: { type: 'array', maxItems: 20, items: { type: 'object', properties: { name: { type: 'string' }, columns: { type: 'array', items: { type: 'string' } },
      rows: { type: 'array', items: { type: 'array', items: { type: ['string', 'number', 'boolean', 'null'] } }, description: 'One array per row, in column order. Numbers stay numbers.' } }, required: ['columns', 'rows'] } },
      rtl: { type: 'boolean', description: 'Force right-to-left (default: automatic).' } }, ['sheets']) },
  { name: 'contacts_import', title: 'Import contacts', annotations: { ...WR, title: 'Import contacts' },
    description: 'Save many contacts at once (e.g. from an Excel sheet or list the user attached: read it and map the columns). Existing names are updated instead of duplicated. Up to 200 rows per call.',
    inputSchema: S({ rows: { type: 'array', maxItems: 200, items: { type: 'object', properties: { name: { type: 'string' }, name_alt: { type: 'string' }, company: { type: 'string' }, role: { type: 'string' },
      relation: { type: 'string' }, phones: { type: 'string' }, emails: { type: 'string' }, notes: { type: 'string' }, tags: tagsSchema }, required: ['name'] } } }, ['rows']) },
];
const toolsFor = (b) => [...TOOLS, ...ATT.tools(accessOf(b))];

function fmtItemFull(it) {
  const o = it.id ? it : itemOut(it);
  const lines = [`[${o.id}] ${o.kind}${o.pinned ? ' · pinned' : ''}${o.status ? ' · ' + o.status : ''}${o.due_at ? ' · due ' + fmtWhen(o.due_at) : ''}${o.deleted_at ? ' · DELETED' : ''}`];
  if (o.title) lines.push(`Title: ${o.title}`);
  if (o.body) lines.push(o.body);
  if (o.meta) lines.push('Details: ' + Object.entries(o.meta).map(([k, v]) => `${k}: ${v}`).join('; '));
  if (o.tags && o.tags.length) lines.push('Tags: ' + o.tags.join(', '));
  lines.push(`Updated ${fmtWhen(o.updated_at)}`);
  return lines.join('\n');
}
function fmtResult(x) {
  if (x.type === 'contact') return `[${x.id}] CONTACT ${x.name}${x.name_alt ? ` (${x.name_alt})` : ''}${x.pinned ? ' · pinned' : ''}${x.deleted_at ? ' · DELETED' : ''}\n` +
    [x.role && `Role: ${x.role}`, x.company && `Company: ${x.company}`, x.relation && `Relation: ${x.relation}`, x.phones && `Phones: ${x.phones}`, x.emails && `Emails: ${x.emails}`, x.notes && `Notes: ${x.notes}`].filter(Boolean).join('\n');
  if (x.type === 'signature') return `[${x.id}] SIGNATURE ${x.label} (${x.lang}/${x.channel})${x.deleted_at ? ' · DELETED' : ''}\n${x.body}`;
  if (x.type === 'profile') return `PROFILE ${x.key}: ${x.value}`;
  return fmtItemFull(x);
}
const ok = (text, extra) => ({ content: [{ type: 'text', text }], ...(extra || {}) });

async function callTool(env, b, name, a = {}) {
  a = a || {};
  const via = 'chat';
  switch (name) {
    case 'brain_load': {
      const ctx = await buildContext(env, b, true);
      return ok(`# Uslub Brain — ${ownerName(ctx.profile)}\n_Today: ${riyadhDate()} (Asia/Riyadh)._\n\n${ctx.text}`);
    }
    case 'remember': {
      const it = await addItem(env, b, { kind: a.kind === 'preference' ? 'preference' : 'memory', title: a.title, body: a.text, tags: a.tags, pinned: a.pin }, via);
      return ok(`Saved ✓ [${it.id}] ${it.kind}${it.pinned ? ' (pinned)' : ''}: ${oneLine(it.title || it.body, 200)}`);
    }
    case 'note': {
      const it = await addItem(env, b, { kind: 'note', title: a.title, body: a.text, tags: [...tagList(a.tags), ...(a.project ? [a.project] : [])], meta: a.project ? { project: a.project } : null }, via);
      return ok(`Note saved ✓ [${it.id}]${it.title ? ' ' + it.title : ''}`);
    }
    case 'highlight': {
      if (a.id) {
        const id = String(a.id).trim();
        if (id.startsWith('c_')) { const c = await saveContact(env, b, { id, pinned: !a.unpin }, via); return ok(`${a.unpin ? 'Unpinned' : 'Pinned ✓'} contact [${c.id}] ${c.name}`); }
        const it = await updateItem(env, b, id, { pinned: !a.unpin }, via);
        return ok(`${a.unpin ? 'Unpinned' : 'Highlighted ✓'} [${it.id}] ${oneLine(it.title || it.body, 160)}`);
      }
      if (!a.text) throw new Fail('text_required', 400, 'Give an id to pin, or text to save as a highlight.');
      const it = await addItem(env, b, { kind: 'highlight', title: a.title, body: a.text, tags: a.tags, pinned: 1 }, via);
      return ok(`Highlighted ✓ [${it.id}] ${oneLine(it.title || it.body, 160)} — it will appear at the top of every new chat.`);
    }
    case 'recall': {
      const res = await search(env, b, a.query, { kinds: a.types, limit: a.limit, include_deleted: a.include_deleted });
      if (!res.length) return ok(`Nothing found for "${a.query}". Try other words or a shorter query.`);
      return ok(`${res.length} result${res.length === 1 ? '' : 's'} for "${a.query}":\n\n` + res.map(fmtResult).join('\n\n---\n\n'));
    }
    case 'list_items': {
      const where = ['brain_id = ?', a.deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'];
      const args = [b.id];
      if (a.kind) { where.push('kind = ?'); args.push(a.kind); }
      if (a.pinned_only) where.push('pinned = 1');
      if (a.status) { where.push('status = ?'); args.push(a.status); }
      if (a.tag) { where.push("tags LIKE ? ESCAPE '\\'"); args.push(likeEsc(',' + String(a.tag).trim().replace(/^#/, '') + ',')); }
      const limit = Math.min(Number(a.limit) || 30, 100), offset = Math.max(Number(a.offset) || 0, 0);
      const rows = await all(env, `SELECT * FROM items WHERE ${where.join(' AND ')} ORDER BY ${a.kind === 'task' ? 'CASE WHEN due_at IS NULL THEN 1 ELSE 0 END, due_at,' : ''} pinned DESC, updated_at DESC LIMIT ? OFFSET ?`, ...args, limit + 1, offset);
      const more = rows.length > limit;
      if (!rows.length) return ok('No entries.');
      return ok(rows.slice(0, limit).map((r) => fmtItemFull(itemOut(r))).join('\n\n---\n\n') + (more ? `\n\n(more: call again with offset ${offset + limit})` : ''));
    }
    case 'update_item': {
      const patch = {};
      if (a.text !== undefined) patch.body = a.text;
      if (a.append !== undefined) patch.append = a.append;
      if (a.title !== undefined) patch.title = a.title;
      if (a.tags !== undefined) patch.tags = a.tags;
      if (a.kind !== undefined) patch.kind = a.kind;
      if (a.status !== undefined) patch.status = a.status;
      if (a.due !== undefined) patch.due_at = a.due;
      if (a.pin !== undefined) patch.pinned = a.pin;
      if (a.details !== undefined) patch.meta = a.details;
      const id = String(a.id || '').trim();
      if (id.startsWith('c_')) throw new Fail('use_contact_save', 400, 'This is a contact: use contact_save with its id.');
      if (id.startsWith('s_')) throw new Fail('use_signature_set', 400, 'This is a signature: use signature_set.');
      const it = await updateItem(env, b, id, patch, via);
      return ok(`Updated ✓\n${fmtItemFull(it)}`);
    }
    case 'forget': {
      const r = await setDeleted(env, b, a.id, !a.restore, via);
      return ok(r.deleted ? `Deleted [${r.id}] ${r.label}. (Restorable: forget with restore=true.)` : `Restored ✓ [${r.id}] ${r.label}`);
    }
    case 'profile_get': {
      const p = await profileAll(env, b);
      const rows = Object.entries(p);
      return ok(rows.length ? rows.map(([k, v]) => `${k}: ${v}`).join('\n') : 'The profile is empty.');
    }
    case 'profile_set': {
      const r = await profileSet(env, b, a.fields, via);
      return ok(r.changed.length ? `Profile saved ✓ (${r.changed.join(', ')})` : 'No changes — those values were already saved.');
    }
    case 'signature_get': {
      const rows = await all(env, 'SELECT * FROM signatures WHERE brain_id = ? AND deleted_at IS NULL ORDER BY is_default DESC, updated_at DESC', b.id);
      let pick = rows;
      if (a.lang || a.channel) {
        const score = (s) => (a.channel && s.channel === a.channel ? 2 : 0) + (a.lang && (s.lang === a.lang || s.lang === 'both') ? 1 : 0);
        const best = Math.max(0, ...rows.map(score));
        pick = rows.filter((s) => score(s) === best && best > 0).slice(0, 1);
      }
      if (!pick.length) return ok('No matching signature saved yet. Ask the user for it, then save it with signature_set.');
      return ok(pick.map((s) => `[${s.id}] ${s.label} (${s.lang}/${s.channel}):\n${s.body}`).join('\n\n---\n\n'));
    }
    case 'signature_set': {
      const s = await saveSignature(env, b, { lang: a.lang, channel: a.channel, body: a.text, label: a.label }, via);
      return ok(`Signature saved ✓ [${s.id}] ${s.label}`);
    }
    case 'contact_save': {
      const c = await saveContact(env, b, { ...a, pinned: a.pin }, via);
      return ok(`${c.created ? 'Contact saved ✓' : 'Contact updated ✓'}\n${fmtResult({ type: 'contact', ...c })}`);
    }
    case 'contact_find': {
      let res;
      if (a.query && String(a.query).trim()) res = await search(env, b, a.query, { kinds: ['contact'], limit: a.limit || 15 });
      else res = (await all(env, 'SELECT * FROM contacts WHERE brain_id = ? AND deleted_at IS NULL ORDER BY pinned DESC, updated_at DESC LIMIT ?', b.id, Math.min(Number(a.limit) || 20, 50))).map((r) => ({ type: 'contact', ...contactOut(r) }));
      return ok(res.length ? res.map(fmtResult).join('\n\n---\n\n') : 'No contacts found.');
    }
    case 'project_save': {
      const meta = { ...(a.details || {}) };
      for (const k of ['client', 'location', 'service']) if (a[k] !== undefined) meta[k] = a[k];
      if (a.id) {
        const patch = { meta };
        if (a.name !== undefined) patch.title = a.name;
        if (a.notes !== undefined) patch.append = a.notes;
        if (a.status !== undefined) patch.status = a.status;
        if (a.tags !== undefined) patch.add_tags = a.tags;
        if (a.pin !== undefined) patch.pinned = a.pin;
        const it = await updateItem(env, b, a.id, patch, via);
        return ok(`Project updated ✓\n${fmtItemFull(it)}`);
      }
      if (!a.name) throw new Fail('name_required', 400, 'A new project needs a name.');
      const existing = await first(env, "SELECT id FROM items WHERE brain_id = ? AND kind = 'project' AND deleted_at IS NULL AND lower(title) = lower(?)", b.id, String(a.name).trim());
      if (existing) return callTool(env, b, 'project_save', { ...a, id: existing.id });
      const it = await addItem(env, b, { kind: 'project', title: a.name, body: a.notes, status: a.status || 'active', meta, tags: a.tags, pinned: a.pin }, via);
      return ok(`Project saved ✓\n${fmtItemFull(it)}`);
    }
    case 'task_add': {
      const it = await addItem(env, b, { kind: 'task', body: a.text, due_at: a.due, tags: [...tagList(a.tags), ...(a.project ? [a.project] : [])], meta: a.project ? { project: a.project } : null, pinned: a.pin }, via);
      return ok(`Task saved ✓ [${it.id}] ${oneLine(it.body, 160)}${it.due_at ? ` — due ${fmtWhen(it.due_at)}` : ''}`);
    }
    case 'task_done': {
      const it = await updateItem(env, b, a.id, { status: a.reopen ? 'open' : 'done' }, via);
      return ok(`${a.reopen ? 'Reopened' : 'Done ✓'} [${it.id}] ${oneLine(it.title || it.body, 160)}`);
    }
    case 'session_summary': {
      const tags = tagList(a.tags);
      const made = [];
      const sum = await addItem(env, b, { kind: 'summary', title: a.title || `Session ${riyadhDate()}`, body: [a.summary,
        a.decisions && a.decisions.length ? 'Decisions:\n' + a.decisions.map((x) => '- ' + x).join('\n') : ''].filter(Boolean).join('\n\n'), tags: [...tags, 'session'] }, via);
      made.push(sum.id);
      for (const x of (a.learnings || []).slice(0, 20)) if (String(x).trim()) made.push((await addItem(env, b, { kind: 'memory', body: x, tags }, via)).id);
      for (const x of (a.preferences || []).slice(0, 10)) if (String(x).trim()) made.push((await addItem(env, b, { kind: 'preference', body: x, tags }, via)).id);
      for (const x of (a.decisions || []).slice(0, 10)) if (String(x).trim()) made.push((await addItem(env, b, { kind: 'memory', title: 'Decision', body: x, tags: [...tags, 'decision'] }, via)).id);
      for (const x of (a.todos || []).slice(0, 15)) if (x && String(x.text || x).trim()) made.push((await addItem(env, b, { kind: 'task', body: x.text || String(x), due_at: x.due, tags }, via)).id);
      return ok(`Session saved ✓ — ${made.length} entr${made.length === 1 ? 'y' : 'ies'} (${made.join(', ')}).`);
    }
    case 'history': {
      const lim = Math.min(Number(a.limit) || 20, 100);
      const rows = a.id ? await all(env, 'SELECT * FROM history WHERE brain_id = ? AND ref_id = ? ORDER BY id DESC LIMIT ?', b.id, a.id, lim)
        : await all(env, 'SELECT * FROM history WHERE brain_id = ? ORDER BY id DESC LIMIT ?', b.id, lim);
      if (!rows.length) return ok('No history.');
      return ok(rows.map((h) => `${fmtWhen(h.at)} · ${h.action} · ${h.via || ''} · ${h.summary || ''}${h.ref_id ? ` [${h.ref_id}]` : ''}${a.id && h.before ? `\n  previous: ${clip(h.before, 600)}` : ''}`).join('\n'));
    }
    case 'export_brain': {
      if (a.format === 'excel') return brainExcel(env, b);
      if (a.format === 'json') { const data = await exportJson(env, b); return ok(clip(JSON.stringify(data, null, 1), 140000)); }
      return ok(clip(await exportMarkdown(env, b), 140000));
    }
    case 'make_excel': return makeExcel(env, b, a);
    case 'contacts_import': return importContacts(env, b, a);
    default:
      if (ATT.has(name)) {
        if (!ATT.allowed(name, accessOf(b))) throw new Fail('attendance_access', 403, accessOf(b) === 'off'
          ? 'Access to the attendance system is turned off for this brain (Brain dashboard → Settings).'
          : 'This brain has read-only access to the attendance system; changes are turned off (Brain dashboard → Settings).');
        return ATT.call(env, b, name, a, (summary) => run(env, 'INSERT INTO history (brain_id, ref_type, action, via, summary, at) VALUES (?,?,?,?,?,?)', b.id, 'attendance', 'update', 'chat', oneLine(summary, 160), nowIso()));
      }
      throw new Fail('unknown_tool', 400, `Unknown tool ${name}`);
  }
}

async function exportJson(env, b) {
  const r = await env.DB.batch([
    q(env, 'SELECT key, value, updated_at FROM profile WHERE brain_id = ? ORDER BY key', b.id),
    q(env, 'SELECT * FROM items WHERE brain_id = ? ORDER BY created_at', b.id),
    q(env, 'SELECT * FROM contacts WHERE brain_id = ? ORDER BY name', b.id),
    q(env, 'SELECT * FROM signatures WHERE brain_id = ? ORDER BY lang, channel', b.id),
  ]);
  const R = (i) => r[i].results || [];
  return { exported_at: nowIso(), brain: b.id, version: VERSION, profile: R(0), items: R(1).map(itemOut), contacts: R(2).map(contactOut), signatures: R(3).map(sigOut) };
}
async function exportMarkdown(env, b) {
  const d = await exportJson(env, b);
  const live = (x) => !x.deleted_at;
  const out = [`# Uslub Brain export — ${riyadhDate()}`, '## Profile', ...d.profile.map((p) => `- **${p.key}**: ${p.value}`)];
  const groups = [['highlight', 'Highlights'], ['preference', 'Preferences'], ['project', 'Projects'], ['task', 'Tasks'], ['memory', 'Memories'], ['note', 'Notes'], ['summary', 'Session summaries']];
  for (const [k, h] of groups) {
    const list = d.items.filter((x) => live(x) && x.kind === k);
    if (list.length) out.push(`## ${h}`, ...list.map((x) => `### ${x.title || oneLine(x.body, 80)}${x.pinned ? ' 📌' : ''}\n${x.status ? `_${x.status}${x.due_at ? ' · due ' + fmtWhen(x.due_at) : ''}_\n` : ''}${x.body || ''}${x.meta ? '\n' + Object.entries(x.meta).map(([a, v]) => `- ${a}: ${v}`).join('\n') : ''}${x.tags.length ? `\nTags: ${x.tags.join(', ')}` : ''}\n_(id ${x.id} · ${dayOf(x.updated_at)})_`));
  }
  const cs = d.contacts.filter(live);
  if (cs.length) out.push('## Contacts', ...cs.map((c) => `- **${c.name}**${c.name_alt ? ` (${c.name_alt})` : ''} — ${[c.role, c.company, c.relation, c.phones, c.emails, c.notes].filter(Boolean).join(' · ')}`));
  const ss = d.signatures.filter(live);
  if (ss.length) out.push('## Signatures', ...ss.map((s) => `### ${s.label} (${s.lang}/${s.channel})\n\`\`\`\n${s.body}\n\`\`\``));
  return out.join('\n\n');
}

/* ───────── MCP: prompts & resources ───────── */
const PROMPTS = [
  { name: 'brief', title: 'Brief me · ملخص البداية', description: 'Start-of-chat briefing from the brain: who you are, what is pinned, open tasks and recent notes.',
    arguments: [{ name: 'focus', description: 'Optional topic, project or person to focus on.', required: false }] },
  { name: 'remember', title: 'Remember · احفظ', description: 'Save something to the brain permanently.', arguments: [{ name: 'text', description: 'What to remember.', required: true }] },
  { name: 'note', title: 'Note · ملاحظة', description: 'Save a note.', arguments: [{ name: 'text', description: 'The note.', required: true }, { name: 'title', description: 'Optional title.', required: false }] },
  { name: 'highlight', title: 'Highlight · ثبّت', description: 'Pin something so every new chat starts with it.', arguments: [{ name: 'text', description: 'What to highlight (or an id like m_…).', required: true }] },
  { name: 'recall', title: 'Recall · استرجع', description: 'Search the brain.', arguments: [{ name: 'query', description: 'What to look for.', required: true }] },
  { name: 'signature', title: 'Signature · التوقيع', description: 'Show or update a signature.',
    arguments: [{ name: 'lang', description: 'ar or en', required: false }, { name: 'channel', description: 'email, whatsapp, letter or sms', required: false }, { name: 'new_text', description: 'New signature text, to replace the saved one.', required: false }] },
  { name: 'attendance', title: 'Attendance · الحضور', description: 'Today\'s attendance, or a report / Excel file for a period.',
    arguments: [{ name: 'request', description: 'Optional: e.g. "this month report as Excel", "who is late today".', required: false }] },
  { name: 'wrapup', title: 'Wrap up · احفظ الجلسة', description: 'Save what was learned and decided in this conversation.', arguments: [] },
];
function promptMessages(name, a = {}) {
  const u = (text) => ({ description: (PROMPTS.find((p) => p.name === name) || {}).description, messages: [{ role: 'user', content: { type: 'text', text } }] });
  switch (name) {
    case 'brief': return u(`Call the Uslub Brain tool brain_load, then give me a short briefing in my language: who I am in one line, what is pinned or highlighted, open tasks with due dates (overdue first), active projects and the most recent notes.${a.focus ? ` Focus on: ${a.focus} (use recall for it).` : ''} Keep it brief and skimmable.`);
    case 'remember': return u(`Save this to my Uslub Brain using the most suitable tool (remember, profile_set, contact_save, signature_set, project_save or task_add), then confirm in one line:\n\n${a.text || ''}`);
    case 'note': return u(`Save this as a note in my Uslub Brain${a.title ? ` titled "${a.title}"` : ''} (tool: note), then confirm in one line:\n\n${a.text || ''}`);
    case 'highlight': return u(`Highlight this in my Uslub Brain so every new chat starts with it (tool: highlight; if it is an id, pin that entry), then confirm:\n\n${a.text || ''}`);
    case 'recall': return u(`Search my Uslub Brain (tool: recall) for: ${a.query || ''}\nThen answer from what you find, citing the saved details. If nothing is found, say so.`);
    case 'signature': return u(a.new_text
      ? `Save this as my ${a.lang || 'ar'} ${a.channel || 'email'} signature in Uslub Brain (tool: signature_set), then show it:\n\n${a.new_text}`
      : `Show my ${a.lang ? a.lang + ' ' : ''}${a.channel || ''} signature from Uslub Brain (tool: signature_get)${a.lang || a.channel ? '' : ' — list all of them'}, exactly as saved, in a code block so I can copy it.`);
    case 'attendance': return u(a.request
      ? `Using the Uslub Brain attendance tools, do this: ${a.request}. If it asks for a file, use attendance_export and give me the download link.`
      : 'Using the Uslub Brain attendance tools (attendance_today), give me today\'s attendance in a short summary: counts first, then who is absent, late or not started yet. Mention pending excuses.');
    case 'wrapup': return u('Review this whole conversation and call session_summary on Uslub Brain: a short summary, new lasting learnings about me, my company, people and preferences, decisions made, and follow-ups with due dates. Skip anything already saved. Then tell me in 2–3 lines what was saved.');
    default: throw new Fail('unknown_prompt', 400);
  }
}
const RESOURCES = [
  { uri: 'uslub-brain://context', name: 'context', title: 'Brain context · سياق العقل', description: 'Everything the brain knows, as one Markdown document (same as brain_load).', mimeType: 'text/markdown' },
  { uri: 'uslub-brain://profile', name: 'profile', title: 'Profile & company · الملف الشخصي', description: 'Profile and company facts as JSON.', mimeType: 'application/json' },
  { uri: 'uslub-brain://signatures', name: 'signatures', title: 'Signatures · التواقيع', description: 'All signatures, ready to copy.', mimeType: 'text/markdown' },
];
async function readResource(env, b, uri) {
  if (uri === 'uslub-brain://context') { const c = await buildContext(env, b, true); return { uri, mimeType: 'text/markdown', text: c.text }; }
  if (uri === 'uslub-brain://profile') return { uri, mimeType: 'application/json', text: JSON.stringify(await profileAll(env, b), null, 2) };
  if (uri === 'uslub-brain://signatures') {
    const rows = await all(env, 'SELECT * FROM signatures WHERE brain_id = ? AND deleted_at IS NULL ORDER BY lang, channel', b.id);
    return { uri, mimeType: 'text/markdown', text: rows.map((s) => `## ${s.label} (${s.lang}/${s.channel})\n\n\`\`\`\n${s.body}\n\`\`\``).join('\n\n') || 'No signatures yet.' };
  }
  throw new Fail('unknown_resource', 404);
}

/* ───────── MCP: JSON-RPC ───────── */
const rpcErr = (id, code, message, data) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message, ...(data ? { data } : {}) } });
async function handleRpc(env, b, msg) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') return rpcErr(null, -32600, 'Invalid Request');
  if (!msg.method) return null;                          // a response from the client: nothing to do
  const isNote = msg.id === undefined || msg.id === null;
  const p = msg.params || {};
  const done = (result) => (isNote ? null : { jsonrpc: '2.0', id: msg.id, result });
  try {
    switch (msg.method) {
      case 'initialize': {
        const asked = p.protocolVersion;
        const version = PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0];
        const ctx = await buildContext(env, b, false);
        await run(env, 'UPDATE brains SET last_seen_at = ? WHERE id = ?', nowIso(), b.id);
        return done({
          protocolVersion: version,
          capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false, subscribe: false }, logging: {} },
          serverInfo: { name: 'uslub-brain', title: 'Uslub Brain · عقل أسلوب', version: VERSION, websiteUrl: String(env.DASH_URL || SITE + 'brain/') },
          instructions: instructionsText(ctx, b),
        });
      }
      case 'notifications/initialized': case 'notifications/cancelled': case 'notifications/roots/list_changed': return null;
      case 'ping': return done({});
      case 'tools/list': return done({ tools: toolsFor(b) });
      case 'tools/call': {
        const tool = toolsFor(b).find((x) => x.name === p.name) || (ATT.has(p.name) ? { name: p.name } : null);   // hidden attendance tool → clear access message
        if (!tool) return isNote ? null : rpcErr(msg.id, -32602, `Unknown tool: ${p.name}`);
        try {
          return done(await callTool(env, b, p.name, p.arguments || {}));
        } catch (e) {
          if (!(e instanceof Fail)) console.error('tool', p.name, e && e.stack);
          return done({ content: [{ type: 'text', text: `Error: ${e instanceof Fail ? (e.detail || e.message) : 'the brain could not complete this, please try again'}` }], isError: true });
        }
      }
      case 'prompts/list': return done({ prompts: PROMPTS.filter((x) => x.name !== 'attendance' || accessOf(b) !== 'off') });
      case 'prompts/get': {
        if (!PROMPTS.find((x) => x.name === p.name)) return rpcErr(msg.id, -32602, `Unknown prompt: ${p.name}`);
        return done(promptMessages(p.name, p.arguments || {}));
      }
      case 'resources/list': return done({ resources: RESOURCES });
      case 'resources/templates/list': return done({ resourceTemplates: [] });
      case 'resources/read': {
        try { return done({ contents: [await readResource(env, b, p.uri)] }); } catch (e) { return rpcErr(msg.id, -32002, 'Resource not found', { uri: p.uri }); }
      }
      case 'logging/setLevel': return done({});
      case 'completion/complete': return done({ completion: { values: [], hasMore: false } });
      default: return isNote ? null : rpcErr(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  } catch (e) {
    console.error('rpc', msg.method, e && e.stack);
    return isNote ? null : rpcErr(msg.id, -32603, 'Internal error');
  }
}

async function mcpEntry(req, env, path) {
  let brain = null;
  const origin = base(env, req);
  if (path.startsWith('/mcp/')) {
    brain = await brainByKey(env, path.slice(5));
    if (!brain) return json(rpcErr(null, -32001, 'Unknown connector link. Check the link you pasted into Claude.'), 404, MCP_CORS);
  } else {
    const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '');
    if (m) {
      const tok = await first(env, "SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'access'", await sha256(m[1]));
      if (tok && tok.expires_at > nowIso()) brain = await brainById(env, tok.brain_id);
    }
    if (!brain) {
      return json(rpcErr(null, -32001, 'Sign-in required'), 401, { ...MCP_CORS,
        'www-authenticate': `Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp", scope="brain"${m ? ', error="invalid_token"' : ''}` });
    }
  }
  if (req.method === 'GET') return new Response('This MCP server does not open a server-sent event stream.', { status: 405, headers: { allow: 'POST, DELETE, OPTIONS', ...MCP_CORS } });
  if (req.method === 'DELETE') return new Response(null, { status: 204, headers: MCP_CORS });
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST, DELETE, OPTIONS', ...MCP_CORS } });
  let body;
  try { body = await req.json(); } catch (e) { return json(rpcErr(null, -32700, 'Parse error'), 400, MCP_CORS); }
  const version = req.headers.get('mcp-protocol-version');
  const hdr = { ...MCP_CORS, ...(version && PROTOCOLS.includes(version) ? { 'mcp-protocol-version': version } : {}) };
  if (Array.isArray(body)) {
    if (!body.length) return json(rpcErr(null, -32600, 'Invalid Request'), 400, hdr);
    const out = [];
    for (const m of body.slice(0, 20)) { const r = await handleRpc(env, brain, m); if (r) out.push(r); }
    return out.length ? json(out, 200, hdr) : new Response(null, { status: 202, headers: hdr });
  }
  const r = await handleRpc(env, brain, body);
  return r ? json(r, 200, hdr) : new Response(null, { status: 202, headers: hdr });
}

/* ───────── OAuth 2.1 (fallback sign-in) ───────── */
function protectedResource(env, req) {
  const o = base(env, req);
  return json({ resource: o + '/mcp', authorization_servers: [o], scopes_supported: ['brain'], bearer_methods_supported: ['header'], resource_name: 'Uslub Brain' }, 200, MCP_CORS);
}
function authServer(env, req) {
  const o = base(env, req);
  return json({
    issuer: o, authorization_endpoint: o + '/authorize', token_endpoint: o + '/token', registration_endpoint: o + '/register',
    response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['brain'],
    service_documentation: String(env.DASH_URL || SITE + 'brain/'),
  }, 200, MCP_CORS);
}
const isLoop = (h) => h === 'localhost' || h === '127.0.0.1' || h === '[::1]';
function redirectOk(uri) {
  try {
    const u = new URL(uri);
    if (u.hash) return false;
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && isLoop(u.hostname);
  } catch (e) { return false; }
}
function redirectMatches(registered, uri) {
  if (registered.includes(uri)) return true;
  let u;
  try { u = new URL(uri); } catch (e) { return false; }
  if (!isLoop(u.hostname)) return false;
  return registered.some((r) => { try { const x = new URL(r); return isLoop(x.hostname) && x.protocol === u.protocol && x.pathname === u.pathname; } catch (e) { return false; } });
}
async function register(req, env) {
  let a;
  try { a = await req.json(); } catch (e) { return json({ error: 'invalid_client_metadata', error_description: 'JSON body required' }, 400, MCP_CORS); }
  const uris = Array.isArray(a.redirect_uris) ? a.redirect_uris.map(String).slice(0, 10) : [];
  if (!uris.length || !uris.every((u) => u.length <= 500 && redirectOk(u))) return json({ error: 'invalid_redirect_uri', error_description: 'https (or http://localhost) redirect URIs are required' }, 400, MCP_CORS);
  const client_id = 'cl_' + newSecret(18);
  const t = Math.floor(Date.now() / 1000);
  await run(env, 'INSERT INTO oauth_clients (client_id, name, redirect_uris, created_at) VALUES (?,?,?,?)', client_id, str(a.client_name, 100), JSON.stringify(uris), nowIso());
  return json({ client_id, client_id_issued_at: t, client_name: a.client_name || undefined, redirect_uris: uris, token_endpoint_auth_method: 'none',
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], scope: 'brain' }, 201, MCP_CORS);
}
const MARK_SVG = `<svg class="mark" viewBox="460 482 682 372" aria-hidden="true"><polygon fill="#6d7075" points="836,517 921,491 921,623 836,634"/><polygon fill="#3b3b3b" points="921,491 946,508 946,626 921,612"/><polygon fill="#6d6e71" points="468,740 775,592 806,610 806,640 776,628"/><polygon fill="#7c7c7e" points="468,770 780,684 780,706"/><polygon fill="#af8c54" points="793,683 890,653 964,671 964,741 890,735 890,679 793,699"/><polygon fill="#58595b" points="979,678 1133,716 1133,766 979,746"/><polygon fill="#af8c54" points="468,815 890,767 890,791"/><polygon fill="#af8c54" points="890,767 1133,792 1133,845 890,845"/></svg>`;
function page(title, inner, status = 200) {
  const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(title)}</title><meta name="robots" content="noindex"><meta name="color-scheme" content="light dark">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{--bg:#f6f5f1;--surface:#fff;--ink:#1d1e20;--muted:#74757a;--line:#e7e3dc;--gold:#af8c54;--gold-ink:#85653a;--gold-soft:#f4eee3;--btn:#2a2b2d;--btn-fg:#f6f5f1;--bad:#b0413a}
@media (prefers-color-scheme:dark){:root{--bg:#111112;--surface:#19191b;--ink:#edebe7;--muted:#9a9995;--line:#2b2b2e;--gold:#c9a46a;--gold-ink:#d9b986;--gold-soft:rgba(201,164,106,.11);--btn:#edebe7;--btn-fg:#19191b;--bad:#e3786f}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px 16px;background:var(--bg);color:var(--ink);font:15px/1.6 'IBM Plex Sans Arabic','IBM Plex Sans',system-ui,sans-serif}
.card{width:100%;max-width:420px;background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:30px 26px;box-shadow:0 24px 64px -28px rgba(0,0,0,.35);position:relative;overflow:hidden}
.card:before{content:'';position:absolute;inset:0 0 auto 0;height:3px;background:var(--gold)}
.mark{width:74px;height:auto;margin-bottom:18px}.eyebrow{font-family:'IBM Plex Sans',sans-serif;font-size:10.5px;letter-spacing:.32em;text-transform:uppercase;color:var(--gold-ink);direction:ltr;display:block}
h1{font-size:21px;margin:8px 0 4px;font-weight:600}p{margin:0 0 14px;color:var(--muted)}.en{direction:ltr;text-align:left;font-family:'IBM Plex Sans',sans-serif;font-size:13.5px}
label{display:block;font-size:13px;font-weight:500;margin:18px 0 7px}input{width:100%;min-height:48px;padding:11px 14px;border-radius:12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font:inherit;font-size:16px;direction:ltr}
input:focus{outline:none;border-color:var(--gold);box-shadow:0 0 0 4px var(--gold-soft)}button{width:100%;min-height:48px;margin-top:16px;border:0;border-radius:12px;background:var(--btn);color:var(--btn-fg);font:inherit;font-weight:600;font-size:15px;cursor:pointer}
.err{background:rgba(176,65,58,.1);color:var(--bad);border-radius:10px;padding:10px 12px;font-size:13.5px;margin:12px 0 0}.app{display:inline-block;background:var(--gold-soft);color:var(--gold-ink);border-radius:999px;padding:2px 10px;font-weight:600;font-size:13px}
.hint{font-size:12px;color:var(--muted);margin-top:8px}
</style></head><body><main class="card">${MARK_SVG}${inner}</main></body></html>`;
  return new Response(html, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "frame-ancestors 'none'", ...SEC_HEADERS } });
}
async function authorizeCheck(env, p) {
  if (p.get('response_type') !== 'code') return 'unsupported response_type';
  const client = await first(env, 'SELECT * FROM oauth_clients WHERE client_id = ?', p.get('client_id') || '');
  if (!client) return 'unknown client — remove the connector in Claude and add it again';
  const uris = JSON.parse(client.redirect_uris || '[]');
  if (!p.get('redirect_uri') || !redirectMatches(uris, p.get('redirect_uri'))) return 'redirect_uri does not match the registered client';
  if (!p.get('code_challenge') || (p.get('code_challenge_method') || 'plain') !== 'S256') return 'PKCE (S256) is required';
  return { client };
}
function authorizeForm(p, client, error) {
  const hidden = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource']
    .filter((k) => p.get(k) !== null).map((k) => `<input type="hidden" name="${k}" value="${escHtml(p.get(k))}">`).join('');
  return page('Uslub Brain · تسجيل الدخول', `<span class="eyebrow">Uslub Brain</span>
<h1>ربط Claude بعقل أسلوب</h1><p><span class="app">${escHtml(client.name || 'Claude')}</span> يطلب الوصول إلى ذاكرتك الدائمة.</p>
<p class="en">${escHtml(client.name || 'Claude')} wants to connect to your Uslub Brain.</p>
<form method="post" action="/authorize">${hidden}
<label for="pw">كلمة مرور لوحة العقل · Brain password</label><input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<div class="hint">أو الصق رابط الموصل السري · or paste your secret connector link</div>
${error ? `<div class="err">${escHtml(error)}</div>` : ''}
<button type="submit">السماح والربط · Allow &amp; connect</button></form>`, error ? 401 : 200);
}
async function authorize(req, env) {
  const url = new URL(req.url);
  let p = url.searchParams;
  let form = null;
  if (req.method === 'POST') { form = await req.formData(); p = new URLSearchParams([...form.entries()].map(([k, v]) => [k, String(v)])); }
  const chk = await authorizeCheck(env, p);
  if (typeof chk === 'string') return page('Uslub Brain', `<span class="eyebrow">Uslub Brain</span><h1>تعذّر الربط</h1><p class="en">Cannot connect: ${escHtml(chk)}.</p>`, 400);
  if (req.method !== 'POST') return authorizeForm(p, chk.client);
  const k = 'oauth:' + ip(req);
  if (await limited(env, k)) return authorizeForm(p, chk.client, 'محاولات كثيرة، حاول بعد 15 دقيقة · Too many attempts, try again in 15 minutes');
  const brain = await brainBySecret(env, form.get('password'));
  if (!brain) { await failAttempt(env, k); return authorizeForm(p, chk.client, 'كلمة المرور غير صحيحة · Incorrect password'); }
  const code = newSecret(32);
  await run(env, 'INSERT INTO oauth_codes (code_hash, client_id, brain_id, redirect_uri, challenge, scope, expires_at) VALUES (?,?,?,?,?,?,?)',
    await sha256(code), chk.client.client_id, brain.id, p.get('redirect_uri'), p.get('code_challenge'), p.get('scope') || 'brain', addMs(10 * 60e3));
  const to = new URL(p.get('redirect_uri'));
  to.searchParams.set('code', code);
  if (p.get('state') !== null) to.searchParams.set('state', p.get('state'));
  to.searchParams.set('iss', base(env, req));
  await run(env, 'INSERT INTO history (brain_id, ref_type, action, via, summary, at) VALUES (?,?,?,?,?,?)', brain.id, 'brain', 'connect', 'oauth', `Connected: ${chk.client.name || 'Claude'}`, nowIso());
  return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store' } });
}
async function issueTokens(env, client_id, brain_id, scope) {
  const access = newSecret(32), refresh = newSecret(32), t = nowIso();
  await env.DB.batch([
    q(env, 'INSERT INTO oauth_tokens (token_hash, kind, client_id, brain_id, scope, expires_at, created_at) VALUES (?,?,?,?,?,?,?)', await sha256(access), 'access', client_id, brain_id, scope, addMs(ACCESS_TTL), t),
    q(env, 'INSERT INTO oauth_tokens (token_hash, kind, client_id, brain_id, scope, expires_at, created_at) VALUES (?,?,?,?,?,?,?)', await sha256(refresh), 'refresh', client_id, brain_id, scope, addMs(REFRESH_TTL), t),
  ]);
  return { access_token: access, token_type: 'Bearer', expires_in: Math.floor(ACCESS_TTL / 1000), refresh_token: refresh, scope: scope || 'brain' };
}
async function token(req, env) {
  const ct = req.headers.get('content-type') || '';
  let p;
  try { p = ct.includes('application/json') ? new URLSearchParams(Object.entries(await req.json()).map(([k, v]) => [k, String(v)])) : new URLSearchParams(await req.text()); } catch (e) { p = new URLSearchParams(); }
  const bad = (error, d, s = 400) => json({ error, error_description: d }, s, MCP_CORS);
  const grant = p.get('grant_type');
  if (grant === 'authorization_code') {
    const code = p.get('code') || '';
    const row = await first(env, 'SELECT * FROM oauth_codes WHERE code_hash = ?', await sha256(code));
    if (!row) return bad('invalid_grant', 'unknown or used code');
    await run(env, 'DELETE FROM oauth_codes WHERE code_hash = ?', row.code_hash);
    if (row.expires_at < nowIso()) return bad('invalid_grant', 'code expired');
    if (p.get('client_id') && p.get('client_id') !== row.client_id) return bad('invalid_grant', 'client mismatch');
    if (p.get('redirect_uri') && p.get('redirect_uri') !== row.redirect_uri) return bad('invalid_grant', 'redirect_uri mismatch');
    const verifier = p.get('code_verifier') || '';
    const challenge = b64u(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(verifier))));
    if (!verifier || !timingSafe(challenge, row.challenge)) return bad('invalid_grant', 'PKCE verification failed');
    return json(await issueTokens(env, row.client_id, row.brain_id, row.scope), 200, MCP_CORS);
  }
  if (grant === 'refresh_token') {
    const h = await sha256(p.get('refresh_token') || '');
    const row = await first(env, "SELECT * FROM oauth_tokens WHERE token_hash = ? AND kind = 'refresh'", h);
    if (!row || row.expires_at < nowIso()) return bad('invalid_grant', 'refresh token invalid or expired');
    if (p.get('client_id') && p.get('client_id') !== row.client_id) return bad('invalid_grant', 'client mismatch');
    if (!(await first(env, 'SELECT id FROM brains WHERE id = ?', row.brain_id))) return bad('invalid_grant', 'brain removed');
    await run(env, 'DELETE FROM oauth_tokens WHERE token_hash = ?', h);     // rotate
    return json(await issueTokens(env, row.client_id, row.brain_id, row.scope), 200, MCP_CORS);
  }
  return bad('unsupported_grant_type', 'authorization_code or refresh_token');
}

/* ───────── dashboard API ───────── */
async function sessionBrain(req, env) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get('authorization') || '');
  if (!m) throw new Fail('unauthorized', 401);
  const s = await first(env, 'SELECT * FROM sessions WHERE token_hash = ?', await sha256(m[1]));
  if (!s || s.expires_at < nowIso()) throw new Fail('unauthorized', 401);
  const b = await brainById(env, s.brain_id);
  if (!b) throw new Fail('unauthorized', 401);
  return { b, tokenHash: s.token_hash };
}
async function newSession(env, b) {
  const tok = newSecret(32);
  await run(env, 'INSERT INTO sessions (token_hash, brain_id, expires_at, created_at) VALUES (?,?,?,?)', await sha256(tok), b.id, addMs(SESSION_TTL), nowIso());
  return tok;
}
const checkNewPw = (pw) => { if (typeof pw !== 'string' || pw.length < 8 || pw.length > 200) throw new Fail('weak_password'); };

async function dashState(env, b) {
  const r = await env.DB.batch([
    q(env, 'SELECT key, value, updated_at FROM profile WHERE brain_id = ? ORDER BY key', b.id),
    q(env, 'SELECT * FROM signatures WHERE brain_id = ? AND deleted_at IS NULL ORDER BY lang, channel', b.id),
    q(env, 'SELECT kind, COUNT(*) AS n, SUM(pinned) AS p FROM items WHERE brain_id = ? AND deleted_at IS NULL GROUP BY kind', b.id),
    q(env, 'SELECT COUNT(*) AS n FROM contacts WHERE brain_id = ? AND deleted_at IS NULL', b.id),
    q(env, "SELECT (SELECT COUNT(*) FROM items WHERE brain_id = ?1 AND deleted_at IS NOT NULL) + (SELECT COUNT(*) FROM contacts WHERE brain_id = ?1 AND deleted_at IS NOT NULL) + (SELECT COUNT(*) FROM signatures WHERE brain_id = ?1 AND deleted_at IS NOT NULL) AS n", b.id),
    q(env, 'SELECT id, ref_id, ref_type, action, via, summary, at FROM history WHERE brain_id = ? ORDER BY id DESC LIMIT 40', b.id),
  ]);
  const R = (i) => r[i].results || [];
  const key = await unseal(env, b.key_enc);
  const o = String(env.PUBLIC_URL || '').replace(/\/+$/, '');
  return {
    brain: { id: b.id, created_at: b.created_at, last_seen_at: b.last_seen_at },
    attendance: { access: accessOf(b), ready: !!(env.ATTENDANCE_KEY && (env.ATTENDANCE || env.ATTENDANCE_URL)) },
    connector_url: key ? `${o}/mcp/${key}` : null, oauth_url: `${o}/mcp`,
    profile: R(0), signatures: R(1).map(sigOut),
    counts: Object.fromEntries(R(2).map((x) => [x.kind, x.n])), pinned: R(2).reduce((n, x) => n + (x.p || 0), 0), contacts: (R(3)[0] || {}).n || 0, trash: (R(4)[0] || {}).n || 0,
    activity: R(5),
  };
}

async function api(req, env) {
  const cors = apiCors(req, env);
  if (req.method !== 'POST') return json({ error: 'method' }, 405, cors);
  let a;
  try { a = await req.json(); } catch (e) { return json({ message: 'bad_json' }, 400, cors); }
  const action = String(a.action || '');
  try {
    const out = await apiAction(req, env, action, a);
    return json(out, 200, cors);
  } catch (e) {
    if (e instanceof Fail) return json({ message: e.message, detail: e.detail }, e.status, cors);
    console.error('api', action, e && e.stack);
    return json({ message: 'server_error' }, 500, cors);
  }
}
async function apiAction(req, env, action, a) {
  if (action === 'setup') {   // first visit or forgotten password: the connector key proves ownership
    const k = 'setup:' + ip(req);
    if (await limited(env, k)) throw new Fail('too_many_attempts', 429);
    const b = await brainByKey(env, keyFrom(a.key));
    if (!b) { await failAttempt(env, k); throw new Fail('invalid_key', 401); }
    checkNewPw(a.password);
    await env.DB.batch([
      q(env, 'UPDATE brains SET pass_hash = ? WHERE id = ?', await hashPw(a.password), b.id),
      q(env, 'DELETE FROM sessions WHERE brain_id = ?', b.id),
      hist(env, b, null, 'brain', 'password', 'dashboard', b.pass_hash ? 'Dashboard password reset with the connector key' : 'Dashboard password set'),
    ]);
    return { token: await newSession(env, b) };
  }
  if (action === 'login') {
    const k = 'login:' + ip(req);
    if (await limited(env, k)) throw new Fail('too_many_attempts', 429);
    const b = await brainByPassword(env, String(a.password || ''));
    if (!b) { await failAttempt(env, k); throw new Fail('invalid_login', 401); }
    return { token: await newSession(env, b) };
  }
  const { b, tokenHash } = await sessionBrain(req, env);
  const via = 'dashboard';
  switch (action) {
    case 'logout': await run(env, 'DELETE FROM sessions WHERE token_hash = ?', tokenHash); return { ok: true };
    case 'state': return dashState(env, b);
    case 'context': { const c = await buildContext(env, b, false); return { instructions: instructionsText(c, b), chars: instructionsText(c, b).length }; }
    case 'items': {
      const where = ['brain_id = ?', a.deleted ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL'];
      const args = [b.id];
      if (a.kind && KINDS.includes(a.kind)) { where.push('kind = ?'); args.push(a.kind); }
      if (a.pinned) where.push('pinned = 1');
      if (a.status) { where.push('status = ?'); args.push(String(a.status)); }
      const words = queryWords(a.q || '');
      for (const w of words) { where.push("search LIKE ? ESCAPE '\\'"); args.push(likeEsc(w)); }
      const limit = Math.min(Number(a.limit) || 60, 200), offset = Math.max(Number(a.offset) || 0, 0);
      const rows = await all(env, `SELECT * FROM items WHERE ${where.join(' AND ')} ORDER BY ${a.kind === 'task' ? "CASE WHEN status = 'done' THEN 1 ELSE 0 END, CASE WHEN due_at IS NULL THEN 1 ELSE 0 END, due_at," : ''} pinned DESC, updated_at DESC LIMIT ? OFFSET ?`, ...args, limit + 1, offset);
      return { items: rows.slice(0, limit).map(itemOut), more: rows.length > limit };
    }
    case 'item_save': {
      const f = { kind: a.kind, title: a.title, body: a.body, tags: a.tags, pinned: a.pinned, status: a.status, due_at: a.due_at, meta: a.meta };
      if (a.id) { const patch = {}; for (const [k, v] of Object.entries(f)) if (v !== undefined) patch[k] = v; return { item: await updateItem(env, b, a.id, patch, via) }; }
      return { item: await addItem(env, b, f, via) };
    }
    case 'pin': return { item: await updateItem(env, b, a.id, { pinned: !!a.pinned }, via) };
    case 'delete': return setDeleted(env, b, a.id, true, via);
    case 'restore': return setDeleted(env, b, a.id, false, via);
    case 'purge': {
      const id = String(a.id || '');
      const tb = TABLE[id.split('_')[0]];
      if (!tb) throw new Fail('not_found', 404);
      await env.DB.batch([q(env, `DELETE FROM ${tb[0]} WHERE id = ? AND brain_id = ? AND deleted_at IS NOT NULL`, id, b.id), hist(env, b, id, tb[1], 'purge', via, `${tb[1]} deleted permanently`)]);
      return { ok: true };
    }
    case 'trash': {
      const r = await env.DB.batch([
        q(env, 'SELECT * FROM items WHERE brain_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 200', b.id),
        q(env, 'SELECT * FROM contacts WHERE brain_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 200', b.id),
        q(env, 'SELECT * FROM signatures WHERE brain_id = ? AND deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 50', b.id),
      ]);
      return { items: (r[0].results || []).map(itemOut), contacts: (r[1].results || []).map(contactOut), signatures: (r[2].results || []).map(sigOut) };
    }
    case 'contacts': {
      const words = queryWords(a.q || '');
      const where = ['brain_id = ?', 'deleted_at IS NULL'], args = [b.id];
      for (const w of words) { where.push("search LIKE ? ESCAPE '\\'"); args.push(likeEsc(w)); }
      const rows = await all(env, `SELECT * FROM contacts WHERE ${where.join(' AND ')} ORDER BY pinned DESC, name COLLATE NOCASE LIMIT 500`, ...args);
      return { contacts: rows.map(contactOut) };
    }
    case 'contact_save': return { contact: await saveContact(env, b, { id: a.id, name: a.name, name_alt: a.name_alt, company: a.company, role: a.role, relation: a.relation, phones: a.phones, emails: a.emails, notes: a.notes, tags: a.tags, pinned: a.pinned }, via) };
    case 'profile_save': return profileSet(env, b, a.fields, via);
    case 'signature_save': return { signature: await saveSignature(env, b, { id: a.id, lang: a.lang, channel: a.channel, body: a.body, label: a.label, as_new: !a.id }, via) };
    case 'history': {
      const rows = a.id ? await all(env, 'SELECT * FROM history WHERE brain_id = ? AND ref_id = ? ORDER BY id DESC LIMIT 50', b.id, String(a.id))
        : await all(env, 'SELECT id, ref_id, ref_type, action, via, summary, at FROM history WHERE brain_id = ? ORDER BY id DESC LIMIT ?', b.id, Math.min(Number(a.limit) || 100, 300));
      return { history: rows };
    }
    case 'export': return a.format === 'markdown' ? { markdown: await exportMarkdown(env, b) } : exportJson(env, b);
    case 'change_password': {
      if (!(await checkPw(String(a.current || ''), b.pass_hash))) throw new Fail('wrong_password', 400);
      checkNewPw(a.password);
      await env.DB.batch([
        q(env, 'UPDATE brains SET pass_hash = ? WHERE id = ?', await hashPw(a.password), b.id),
        q(env, 'DELETE FROM sessions WHERE brain_id = ? AND token_hash != ?', b.id, tokenHash),
        hist(env, b, null, 'brain', 'password', via, 'Dashboard password changed'),
      ]);
      return { ok: true };
    }
    case 'attendance_access': {
      if (!['off', 'read', 'full'].includes(a.level)) throw new Fail('bad_level', 400);
      if (a.level !== 'off' && !(await checkPw(String(a.current || ''), b.pass_hash))) throw new Fail('wrong_password', 400);
      await env.DB.batch([q(env, 'UPDATE brains SET attendance_access = ? WHERE id = ?', a.level, b.id), hist(env, b, null, 'brain', 'update', via, 'Attendance access: ' + a.level)]);
      return { access: a.level };
    }
    case 'rotate_key': {
      if (!(await checkPw(String(a.current || ''), b.pass_hash))) throw new Fail('wrong_password', 400);
      const key = newSecret(32);
      await env.DB.batch([
        q(env, 'UPDATE brains SET key_hash = ?, key_enc = ? WHERE id = ?', await sha256(key), await seal(env, key), b.id),
        q(env, 'DELETE FROM oauth_tokens WHERE brain_id = ?', b.id),
        hist(env, b, null, 'brain', 'rotate_key', via, 'New connector link created; the old link and Claude sign-ins stopped working'),
      ]);
      return { connector_url: `${String(env.PUBLIC_URL || '').replace(/\/+$/, '')}/mcp/${key}` };
    }
    default: throw new Fail('unknown_action', 400);
  }
}

/* ───────── router ───────── */
async function cleanup(env) {
  const t = nowIso();
  await env.DB.batch([
    q(env, 'DELETE FROM oauth_codes WHERE expires_at < ?', t),
    q(env, 'DELETE FROM oauth_tokens WHERE expires_at < ?', t),
    q(env, 'DELETE FROM sessions WHERE expires_at < ?', t),
    q(env, 'DELETE FROM attempts WHERE at < ?', addMs(-86400e3)),
  ]);
}
export default {
  async fetch(req, env, ctx) {
    ITER = Math.min(100000, Number(env.HASH_ITER) || 10000);
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (ctx && ctx.waitUntil && Math.random() < 0.03) ctx.waitUntil(cleanup(env).catch(() => {}));
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: path === '/api' ? apiCors(req, env) : MCP_CORS });
      if (path === '/mcp' || path.startsWith('/mcp/')) return await mcpEntry(req, env, path);
      if (path === '/api') return await api(req, env);
      if (path === '/.well-known/oauth-protected-resource/mcp') return protectedResource(env, req);
      if (path === '/.well-known/oauth-authorization-server' || path === '/.well-known/openid-configuration') return authServer(env, req);
      if (path === '/register' && req.method === 'POST') return await register(req, env);
      if (path === '/authorize') return await authorize(req, env);
      if (path === '/token' && req.method === 'POST') return await token(req, env);
      if (path.startsWith('/f/') && req.method === 'GET') return await serveFile(env, path.slice(3).split('/')[0]);
      if (path === '/health') return json({ ok: true, service: 'uslub-brain', version: VERSION });
      if (path === '/') {
        const dash = String(env.DASH_URL || SITE + 'brain/');
        return page('Uslub Brain', `<span class="eyebrow">Uslub Brain</span><h1>عقل أسلوب</h1><p>خادم الذاكرة الدائمة لـ Claude.</p><p class="en">The persistent-memory server for Claude. Manage it from the <a href="${escHtml(dash)}" style="color:var(--gold-ink)">Brain dashboard</a>.</p>`);
      }
      return json({ error: 'not_found' }, 404, MCP_CORS);
    } catch (e) {
      console.error('fatal', e && e.stack);
      return json({ error: 'server_error' }, 500, MCP_CORS);
    }
  },
};

// exported for tests
export const _internal = { norm, searchText, queryWords, seedData, TOOLS, PROMPTS, hashPw, VERSION };
