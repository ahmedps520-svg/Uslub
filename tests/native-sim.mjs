// Simulates the iPhone app's window.UslNative bridge in Chromium and checks the web side of it:
// Face ID button + sign-in, the Face ID offer after a normal sign-in, reminders and theme sync.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { start } from './dev-server.mjs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const PORT = 8794, BASE = `http://localhost:${PORT}`;
const { server } = await start(PORT);
const call = async (action, args = {}) => { const r = await fetch(`${BASE}/api`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...args }) }); const d = await r.json(); if (!r.ok) throw new Error(d.message); return d; };
const admin = (await call('admin_login', { p_username: 'admin', p_password: 'Test-Admin-1' })).token;
await call('admin_save_office', { p_token: admin, p: { name: 'مكتب جدة', lat: 21.5629, lng: 39.1666, radius: 250, schedule: { 0: ['10:00', '18:00'] } } });
await call('admin_save_employee', { p_token: admin, p: { name: 'تجربة', national_id: '1222333444', pin: '2468', geofence_exempt: true } });

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, geolocation: { latitude: 40.7, longitude: -74 }, permissions: ['geolocation'] });
await ctx.addInitScript(() => {
  window.__calls = [];
  const saved = localStorage.getItem('sim.saved') === '1';
  window.UslNative = { platform: 'ios', haptic: (k) => window.__calls.push(['haptic', k]), call: (op, a) => {
    window.__calls.push([op, a]);
    if (op === 'bio.status') return Promise.resolve({ available: true, type: 'faceID', saved: localStorage.getItem('sim.saved') === '1' });
    if (op === 'bio.login') return Promise.resolve({ ok: true, id: '1222333444', pin: '2468' });
    if (op === 'bio.offer') { localStorage.setItem('sim.saved', '1'); return Promise.resolve({ enabled: true }); }
    return Promise.resolve(true);
  } };
});
const page = await ctx.newPage();
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.goto(BASE + '/attendance/index.html');
await page.waitForTimeout(600);
assert.equal(await page.$('#bioBtn'), null, 'no Face ID button before it is set up');
await page.fill('#loginId', '1222333444'); await page.fill('#pin', '2468'); await page.click('#loginBtn');
await page.waitForSelector('#punchBtn');
let calls = await page.evaluate(() => window.__calls.map((c) => c[0]));
assert.ok(calls.includes('bio.offer'), 'offers Face ID after a normal sign-in');
assert.ok(calls.includes('theme') && calls.includes('lang'), 'syncs theme and language');
assert.ok(calls.includes('remind.cancel'), 'no reminder while not checked in');
await page.waitForTimeout(1500);
assert.match(await page.textContent('#geo'), /أي مكان/, 'exempt employee sees "anywhere"');
// sign out → the login screen offers Face ID and signs in with it
await page.click('.tab[data-tab="me"]'); await page.waitForTimeout(500);
assert.ok(await page.$('#bioCard:not(.hidden)'), 'Face ID row in Account');
await page.click('#signOut'); await page.click('#cfOk'); await page.waitForTimeout(600);
await page.waitForSelector('#bioBtn');
await page.click('#bioBtn');
await page.waitForTimeout(1500);
await page.waitForSelector('#punchBtn');
calls = await page.evaluate(() => window.__calls.map((c) => c[0]));
assert.ok(calls.includes('bio.login'));
await browser.close(); server.close();
if (errors.length) { console.log('page errors:', errors); process.exit(1); }
console.log('native bridge simulation: all checks passed');
