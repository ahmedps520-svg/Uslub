// Uslub Brain · end-to-end tests against the Worker with a local D1 (node:sqlite).
//   node tests/brain.test.mjs
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import worker from '../brain/server/worker.js';
import { makeEnv, addBrain } from './brain-dev.mjs';

const env = makeEnv(8790);
const { key, id: brainId } = addBrain(env);
const O = 'http://localhost:8790';
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };

async function call(path, { method = 'POST', body, headers = {}, form } = {}) {
  const init = { method, headers: { ...headers }, redirect: 'manual' };
  if (form) { init.body = new URLSearchParams(form).toString(); init.headers['content-type'] = 'application/x-www-form-urlencoded'; }
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['content-type'] = 'application/json'; }
  const r = await worker.fetch(new Request(O + path, init), env, { waitUntil() {} });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch (e) { /* html */ }
  return { status: r.status, headers: r.headers, json, text };
}
let nextId = 1;
async function rpc(method, params, url = `/mcp/${key}`, headers = {}) {
  const r = await call(url, { body: { jsonrpc: '2.0', id: nextId++, method, params }, headers: { accept: 'application/json, text/event-stream', ...headers } });
  assert.equal(r.status, 200, r.text);
  if (r.json.error) throw new Error(JSON.stringify(r.json.error));
  return r.json.result;
}
const tool = async (name, args, url, headers) => {
  const r = await rpc('tools/call', { name, arguments: args }, url, headers);
  return { text: r.content[0].text, isError: !!r.isError };
};
const idOf = (s) => (/\[(m_[a-z0-9]+|c_[a-z0-9]+|s_[a-z0-9]+)\]/.exec(s) || [])[1];

console.log('Uslub Brain');

await test('normalisation (Arabic letters and digits)', async () => {
  const { norm, queryWords } = (await import('../brain/server/worker.js'))._internal;
  assert.equal(norm('أحمد إبراهيم آمنة مكّة'), 'احمد ابراهيم امنه مكه');
  assert.equal(norm('مستشفى ٠٥٥'), 'مستشفي 055');
  assert.deepEqual(queryWords('+966 59 999 7373'), ['599997373']);
  assert.deepEqual(queryWords('0599997373'), ['599997373']);
});

await test('initialize negotiates the version and puts the brain in instructions', async () => {
  const r = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(r.protocolVersion, '2025-06-18');
  assert.ok(r.capabilities.tools && r.capabilities.prompts && r.capabilities.resources);
  assert.equal(r.serverInfo.name, 'uslub-brain');
  assert.match(r.instructions, /Meshari Alghamdi/);
  assert.match(r.instructions, /brain_load/);
  assert.match(r.instructions, /7003874224/);
  assert.match(r.instructions, /Personal details still missing/);
  assert.ok(r.instructions.length < 14000, 'instructions length ' + r.instructions.length);
  const unknown = await rpc('initialize', { protocolVersion: '1999-01-01' });
  assert.equal(unknown.protocolVersion, '2025-11-25');
  const n = await call(`/mcp/${key}`, { body: { jsonrpc: '2.0', method: 'notifications/initialized' } });
  assert.equal(n.status, 202);
});

await test('tools / prompts / resources lists are valid', async () => {
  const { tools } = await rpc('tools/list', {});
  const names = tools.map((t) => t.name);
  for (const n of ['brain_load', 'remember', 'note', 'highlight', 'recall', 'list_items', 'update_item', 'forget', 'profile_get', 'profile_set', 'signature_get', 'signature_set', 'contact_save', 'contact_find', 'project_save', 'task_add', 'task_done', 'session_summary', 'history', 'export_brain']) assert.ok(names.includes(n), n);
  for (const t of tools) {
    assert.equal(t.inputSchema.type, 'object');
    assert.equal(typeof t.annotations.readOnlyHint, 'boolean', t.name);
    assert.equal(typeof t.annotations.destructiveHint, 'boolean', t.name);
  }
  const { prompts } = await rpc('prompts/list', {});
  assert.deepEqual(prompts.map((p) => p.name).sort(), ['brief', 'highlight', 'note', 'recall', 'remember', 'signature', 'wrapup']);
  const g = await rpc('prompts/get', { name: 'remember', arguments: { text: 'X' } });
  assert.equal(g.messages[0].role, 'user');
  const { resources } = await rpc('resources/list', {});
  const read = await rpc('resources/read', { uri: resources[0].uri });
  assert.match(read.contents[0].text, /Uslub Al-Umran/);
  assert.deepEqual(await rpc('ping', {}), {});
});

let memId, contactId, taskId;
await test('remember → shows up in a NEW initialize', async () => {
  const r = await tool('remember', { text: 'Meshari prefers short replies with bullet points, Arabic for clients.', kind: 'preference', tags: ['style'] });
  memId = idOf(r.text);
  assert.ok(memId, r.text);
  const init = await rpc('initialize', { protocolVersion: '2025-11-25' });
  assert.match(init.instructions, /prefers short replies/);
  assert.match(init.instructions, /Standing preferences/);
});

await test('profile_set / contact_save / signature_set / task_add / project_save', async () => {
  let r = await tool('profile_set', { fields: { phones: 'Mobile ٠٥٥٥١٢٣٤٥٦', emails: ['meshari@uslub-sa.com'] } });
  assert.match(r.text, /phones/);
  r = await tool('contact_save', { name: 'م. أحمد الزهراني', company: 'مؤسسة البناء', role: 'مقاول', phones: '+966 55 123 9876', relation: 'contractor' });
  contactId = idOf(r.text);
  assert.ok(contactId);
  r = await tool('contact_save', { name: 'م. أحمد الزهراني', add_notes: 'Prefers WhatsApp' });
  assert.match(r.text, /updated/);
  r = await tool('signature_set', { lang: 'en', channel: 'email', text: 'Best regards,\nMeshari Alghamdi\nCEO' });
  assert.match(r.text, /Signature saved/);
  r = await tool('signature_get', { lang: 'en', channel: 'email' });
  assert.match(r.text, /Best regards/);
  r = await tool('task_add', { text: 'Send the Al-Rawdah villa permit drawings to Balady', due: '2026-12-20' });
  taskId = idOf(r.text);
  r = await tool('project_save', { name: 'فيلا الروضة', client: 'أ. خالد', location: 'جدة - الروضة', service: 'permit' });
  assert.match(r.text, /Project saved/);
  r = await tool('project_save', { name: 'فيلا الروضة', status: 'on_hold' });
  assert.match(r.text, /Project updated/);
  const init = await rpc('initialize', {});
  assert.match(init.instructions, /meshari@uslub-sa.com/);
  assert.match(init.instructions, /Balady/);
  assert.doesNotMatch(init.instructions, /Not saved yet/);
});

await test('recall is Arabic-aware and finds phones in any format', async () => {
  let r = await tool('recall', { query: 'احمد الزهراني' });          // no hamza, with "ال"
  assert.match(r.text, /الزهراني/);
  r = await tool('recall', { query: '0551239876' });
  assert.match(r.text, /الزهراني/);
  r = await tool('recall', { query: '0555123456' });                 // saved with Arabic digits
  assert.match(r.text, /PROFILE phones/);
  r = await tool('recall', { query: 'فيلا الروضه' });                 // ة written as ه
  assert.match(r.text, /فيلا الروضة/);
  r = await tool('recall', { query: 'bullet points' });
  assert.match(r.text, new RegExp(memId));
  r = await tool('recall', { query: 'zzzzqqq' });
  assert.match(r.text, /Nothing found/);
});

await test('highlight, update_item, task_done, history', async () => {
  let r = await tool('highlight', { text: 'Board meeting every Sunday 9:00 in Jeddah office' });
  const hid = idOf(r.text);
  r = await tool('highlight', { id: memId });
  assert.match(r.text, /Highlighted/);
  r = await tool('update_item', { id: memId, append: 'English for internal emails.' });
  assert.match(r.text, /English for internal/);
  r = await tool('task_done', { id: taskId });
  assert.match(r.text, /Done/);
  const init = await rpc('initialize', {});
  assert.match(init.instructions, /Board meeting every Sunday/);
  assert.doesNotMatch(init.instructions, /Send the Al-Rawdah villa permit/);
  r = await tool('history', { id: memId });
  assert.match(r.text, /previous/);
  assert.ok(hid);
});

await test('forget (soft delete) and restore', async () => {
  let r = await tool('forget', { id: contactId });
  assert.match(r.text, /Deleted/);
  r = await tool('recall', { query: 'الزهراني' });
  assert.doesNotMatch(r.text, /CONTACT/);
  r = await tool('recall', { query: 'الزهراني', include_deleted: true });
  assert.match(r.text, /DELETED/);
  r = await tool('forget', { id: contactId, restore: true });
  assert.match(r.text, /Restored/);
  r = await tool('forget', { id: 'm_nothere1' });
  assert.equal(r.isError, true);
});

await test('session_summary saves summary + learnings + todos', async () => {
  const r = await tool('session_summary', { summary: 'Discussed the Makkah office expansion.', learnings: ['Makkah office will add 2 engineers in Q1 2027'], decisions: ['Hire through LinkedIn'], todos: [{ text: 'Draft job ads', due: '2027-01-05' }], preferences: ['Use Hijri and Gregorian dates in letters'] });
  assert.match(r.text, /Session saved/);
  const load = await tool('brain_load', {});
  assert.match(load.text, /Makkah office will add 2 engineers/);
  assert.match(load.text, /Draft job ads/);
  assert.match(load.text, /Hijri and Gregorian/);
});

await test('export JSON and Markdown', async () => {
  let r = await tool('export_brain', { format: 'json' });
  const data = JSON.parse(r.text);
  assert.ok(data.items.length > 5 && data.contacts.length === 1 && data.signatures.length >= 3);
  r = await tool('export_brain', { format: 'markdown' });
  assert.match(r.text, /## Contacts/);
});

await test('bad requests: unknown key, parse error, unknown method, GET', async () => {
  let r = await call('/mcp/' + 'x'.repeat(43), { body: { jsonrpc: '2.0', id: 1, method: 'ping' } });
  assert.equal(r.status, 404);
  r = await worker.fetch(new Request(`${O}/mcp/${key}`, { method: 'POST', body: '{nope', headers: { 'content-type': 'application/json' } }), env, {});
  assert.equal(r.status, 400);
  r = await call(`/mcp/${key}`, { body: { jsonrpc: '2.0', id: 9, method: 'nope/nope' } });
  assert.equal(r.json.error.code, -32601);
  r = await call(`/mcp/${key}`, { method: 'GET' });
  assert.equal(r.status, 405);
  r = await call(`/mcp/${key}`, { body: [{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', id: 2, method: 'tools/list' }] });
  assert.equal(r.json.length, 2);
  r = await call('/.well-known/oauth-protected-resource/mcp/' + key, { method: 'GET' });
  assert.equal(r.status, 404, 'the secret link must look authless');
});

// ── dashboard ──
let session;
await test('dashboard: set-up needs the key, then password sign-in', async () => {
  let r = await call('/api', { body: { action: 'login', password: 'whatever-123' } });
  assert.equal(r.status, 401);
  r = await call('/api', { body: { action: 'setup', key: 'wrong-key-wrong-key-wrong-key-123', password: 'Strong-Pass-1' } });
  assert.equal(r.json.message, 'invalid_key');
  r = await call('/api', { body: { action: 'setup', key: `${O}/mcp/${key}`, password: 'short' } });
  assert.equal(r.json.message, 'weak_password');
  r = await call('/api', { body: { action: 'setup', key: `${O}/mcp/${key}`, password: 'Strong-Pass-1' } });
  assert.ok(r.json.token);
  r = await call('/api', { body: { action: 'login', password: 'Strong-Pass-1' } });
  assert.ok(r.json.token);
  session = { authorization: 'Bearer ' + r.json.token };
  r = await call('/api', { body: { action: 'state' }, headers: session });
  assert.equal(r.json.connector_url, `${O}/mcp/${key}`);
  assert.ok(r.json.activity.length > 5);
  assert.ok(r.json.profile.find((p) => p.key === 'company.vat'));
  r = await call('/api', { body: { action: 'state' } });
  assert.equal(r.status, 401);
});

await test('dashboard: items, edit, pin, delete, restore, contacts, signatures, export', async () => {
  let r = await call('/api', { body: { action: 'items', q: 'board meeting' }, headers: session });
  assert.equal(r.json.items.length, 1);
  const it = r.json.items[0];
  r = await call('/api', { body: { action: 'item_save', id: it.id, body: 'Board meeting every Sunday 10:00', pinned: false }, headers: session });
  assert.equal(r.json.item.pinned, false);
  r = await call('/api', { body: { action: 'item_save', kind: 'note', title: 'From dashboard', body: 'نص الملاحظة' }, headers: session });
  const nid = r.json.item.id;
  r = await call('/api', { body: { action: 'delete', id: nid }, headers: session });
  r = await call('/api', { body: { action: 'trash' }, headers: session });
  assert.ok(r.json.items.find((x) => x.id === nid));
  r = await call('/api', { body: { action: 'restore', id: nid }, headers: session });
  r = await call('/api', { body: { action: 'contacts', q: 'زهراني' }, headers: session });
  assert.equal(r.json.contacts.length, 1);
  r = await call('/api', { body: { action: 'profile_save', fields: { name_en: 'Eng. Meshari Alghamdi' } }, headers: session });
  assert.deepEqual(r.json.changed, ['name_en']);
  r = await call('/api', { body: { action: 'signature_save', lang: 'ar', channel: 'letter', body: 'مشاري' }, headers: session });
  assert.ok(r.json.signature.id);
  r = await call('/api', { body: { action: 'export', format: 'markdown' }, headers: session });
  assert.match(r.json.markdown, /Eng. Meshari/);
  const init = await rpc('initialize', {});
  assert.match(init.instructions, /Eng. Meshari Alghamdi/);
});

await test('dashboard: rotate key invalidates the old link', async () => {
  let r = await call('/api', { body: { action: 'rotate_key', current: 'nope' }, headers: session });
  assert.equal(r.json.message, 'wrong_password');
  r = await call('/api', { body: { action: 'rotate_key', current: 'Strong-Pass-1' }, headers: session });
  const newUrl = r.json.connector_url;
  r = await call(`/mcp/${key}`, { body: { jsonrpc: '2.0', id: 1, method: 'ping' } });
  assert.equal(r.status, 404);
  r = await call(new URL(newUrl).pathname, { body: { jsonrpc: '2.0', id: 1, method: 'ping' } });
  assert.equal(r.status, 200);
});

// ── OAuth 2.1 fallback ──
await test('OAuth: 401 + metadata + DCR + PKCE + refresh rotation', async () => {
  let r = await call('/mcp', { body: { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} } });
  assert.equal(r.status, 401);
  const wa = r.headers.get('www-authenticate');
  assert.match(wa, /resource_metadata="http:\/\/localhost:8790\/\.well-known\/oauth-protected-resource\/mcp"/);
  r = await call('/.well-known/oauth-protected-resource/mcp', { method: 'GET' });
  assert.equal(r.json.resource, O + '/mcp');
  r = await call('/.well-known/oauth-authorization-server', { method: 'GET' });
  assert.deepEqual(r.json.code_challenge_methods_supported, ['S256']);
  r = await call('/register', { body: { client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback', 'http://localhost/callback'] } });
  assert.equal(r.status, 201);
  const cid = r.json.client_id;
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const qs = new URLSearchParams({ response_type: 'code', client_id: cid, redirect_uri: 'http://localhost:33418/callback', code_challenge: challenge, code_challenge_method: 'S256', state: 'st8', scope: 'brain' });
  r = await call('/authorize?' + qs, { method: 'GET' });
  assert.equal(r.status, 200);
  assert.match(r.text, /Allow/);
  r = await call('/authorize', { form: { ...Object.fromEntries(qs), password: 'bad-password' } });
  assert.equal(r.status, 401);
  r = await call('/authorize', { form: { ...Object.fromEntries(qs), password: 'Strong-Pass-1' } });
  assert.equal(r.status, 302);
  const loc = new URL(r.headers.get('location'));
  assert.equal(loc.searchParams.get('state'), 'st8');
  const code = loc.searchParams.get('code');
  r = await call('/token', { form: { grant_type: 'authorization_code', code, code_verifier: 'wrong', client_id: cid, redirect_uri: 'http://localhost:33418/callback' } });
  assert.equal(r.json.error, 'invalid_grant');
  // the code was consumed by the failed attempt: get a fresh one
  r = await call('/authorize', { form: { ...Object.fromEntries(qs), password: 'Strong-Pass-1' } });
  const code2 = new URL(r.headers.get('location')).searchParams.get('code');
  r = await call('/token', { form: { grant_type: 'authorization_code', code: code2, code_verifier: verifier, client_id: cid, redirect_uri: 'http://localhost:33418/callback' } });
  assert.ok(r.json.access_token && r.json.refresh_token);
  const auth = { authorization: 'Bearer ' + r.json.access_token };
  const init = await rpc('initialize', { protocolVersion: '2025-11-25' }, '/mcp', auth);
  assert.match(init.instructions, /Meshari/);
  const rt = r.json.refresh_token;
  r = await call('/token', { form: { grant_type: 'refresh_token', refresh_token: rt, client_id: cid } });
  assert.ok(r.json.access_token);
  r = await call('/token', { form: { grant_type: 'refresh_token', refresh_token: rt, client_id: cid } });
  assert.equal(r.json.error, 'invalid_grant', 'old refresh token must be rotated out');
  r = await call('/authorize?' + new URLSearchParams({ ...Object.fromEntries(qs), redirect_uri: 'https://evil.example/cb' }), { method: 'GET' });
  assert.equal(r.status, 400);
});

await test('D1 limits: initialize and brain_load stay well under 50 queries', async () => {
  const st = await call('/api', { body: { action: 'state' }, headers: session });
  const path = new URL(st.json.connector_url).pathname;
  const before = env.DB.queries;
  await rpc('initialize', {}, path);
  await tool('brain_load', {}, path);
  assert.ok(env.DB.queries - before < 30, `queries for two requests: ${env.DB.queries - before}`);
});

console.log(`\n${passed} passed`);
void brainId;
