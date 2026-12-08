// Browser walkthrough with screenshots:  node tests/ui.mjs [employee|admin|all]
// Uses the local dev server (real worker code, in-memory D1/R2), a fake camera and a fixed GPS position.
import { createRequire } from 'node:module';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
import { start } from './dev-server.mjs';

const PORT = 8790, BASE = `http://localhost:${PORT}`;
const OUT = new URL('./out/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const OFFICE = { latitude: 21.5559, longitude: 39.1621 };
const which = process.argv[2] || 'all';

const { server } = await start(PORT);
const call = async (action, args = {}) => {
  const r = await fetch(`${BASE}/api`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...args }) });
  const d = await r.json(); if (!r.ok) throw new Error(action + ': ' + d.message); return d;
};
// seed
const admin = (await call('admin_login', { p_username: 'admin', p_password: 'Test-Admin-1' })).token;
const WEEK = (days, a, b) => Object.fromEntries(days.map((d) => [d, [a, b]]));
await call('admin_save_office', { p_token: admin, p: { name: 'مكتب جدة', name_en: 'Jeddah office', address: 'حي الروضة، شارع الأمير سعود الفيصل', lat: OFFICE.latitude, lng: OFFICE.longitude, radius: 250, schedule: WEEK([0, 1, 2, 3, 4], '10:00', '18:00'), shifts: [['10:00', '18:00'], ['11:00', '19:00']] } });
await call('admin_save_office', { p_token: admin, p: { name: 'مكتب مكة المكرمة', name_en: 'Makkah office', address: 'حي العوالي', lat: 21.3554723, lng: 39.8900609, radius: 250, schedule: { ...WEEK([6, 0, 1, 2, 3], '08:30', '18:00'), 4: ['08:00', '14:00'] } } });
const OFFS = (await call('admin_list', { p_token: admin })).offices;
const people = [
  ['سارة عبدالله القحطاني', 'Sara Al-Qahtani', '1012345678', 'مهندسة معمارية', 'التصميم المعماري'],
  ['محمد أحمد الغامدي', 'Mohammed Al-Ghamdi', '1023456789', 'مهندس إنشائي', 'الإنشائي'],
  ['خالد سعيد الزهراني', 'Khalid Al-Zahrani', '1034567890', 'مهندس كهرباء', 'الكهرباء'],
  ['نورة فهد العتيبي', 'Noura Al-Otaibi', '1045678901', 'مساحة', 'المساحة'],
  ['عبدالرحمن علي الشهري', 'Abdulrahman Al-Shehri', '1056789012', 'مشرف موقع', 'الإشراف الهندسي'],
  ['ريم ناصر الحربي', 'Reem Al-Harbi', '1067890123', 'أخصائية موارد بشرية', 'الإدارة'],
];
const ids = [];
for (const [name, name_en, nid, job, dept] of people) {
  const e = await call('admin_save_employee', { p_token: admin, p: { name, name_en, national_id: nid, job_title: job, department: dept, pin: '1234', phone: '05' + nid.slice(2), office_id: OFFS[ids.length % 3 === 2 ? 1 : 0].id } });
  ids.push(e.id);
}
// some history for the first employee
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
for (let i = 1; i <= 24; i++) {
  const d = addDays(today, -i); const wd = new Date(d + 'T12:00:00Z').getUTCDay();
  if (wd === 5 || wd === 6) continue;
  for (let k = 0; k < ids.length; k++) {
    if ((i + k) % 9 === 0) continue;
    const late = (i + k) % 5 === 0;
    await call('admin_fix_day', { p_token: admin, p_employee: ids[k], p_date: d, p_in: late ? '08:4' + (k % 6) : '07:5' + (k % 6), p_out: '17:0' + (k % 9) });
  }
}
// three colleagues already in today
const jpeg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]).toString('base64');
{
  const tk = (await call('emp_login', { p_id: people[3][2], p_pin: '1234' })).token;
  await call('emp_request_leave', { p_token: tk, p_kind: 'annual', p_from: addDays(today, 3), p_to: addDays(today, 5), p_reason: 'سفر عائلي' });
  await call('emp_request_leave', { p_token: (await call('emp_login', { p_id: people[0][2], p_pin: '1234' })).token, p_kind: 'emergency', p_from: addDays(today, 10), p_to: addDays(today, 10), p_reason: 'موعد في المستشفى' });
  await call('admin_create_leave', { p_token: admin, p_employee: ids[5], p_kind: 'annual', p_from: today, p_to: addDays(today, 2), p_reason: 'طلب شفهي' });
  await call('admin_save_holiday', { p_token: admin, p: { name: 'إجازة اليوم الوطني', name_en: 'National Day holiday', date_from: addDays(today, 14), date_to: addDays(today, 15) } });
}
for (const k of [1, 2, 3]) {
  const tok = (await call('emp_login', { p_id: people[k][2], p_pin: '1234' })).token;
  await call('emp_punch', { p_token: tok, p_type: 'in', p_lat: OFFS[k % 3 === 2 ? 1 : 0].lat + 0.0002 * k, p_lng: OFFS[k % 3 === 2 ? 1 : 0].lng, p_accuracy: 14, p_photo: jpeg });
}
const t5 = (await call('emp_login', { p_id: people[4][2], p_pin: '1234' })).token;
await call('emp_punch', { p_token: t5, p_type: 'in', p_lat: OFFICE.latitude + 0.03, p_lng: OFFICE.longitude, p_accuracy: 10, p_photo: jpeg }).catch(() => {});

const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
const errors = [];
const shot = async (page, name) => { await page.waitForTimeout(450); await page.screenshot({ path: OUT + name + '.png', fullPage: false }); console.log('📸', name); };

if (which === 'employee' || which === 'all') {
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, geolocation: { ...OFFICE, accuracy: 12 }, permissions: ['geolocation', 'camera'] });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push('employee: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('employee console: ' + m.text()); });
  await page.goto(BASE + '/attendance/index.html');
  await shot(page, 'e1-login');
  await page.fill('#loginId', '1012345678'); await page.fill('#pin', '1234');
  await page.click('#loginBtn');
  await page.waitForSelector('#punchBtn');
  await page.waitForTimeout(1200);
  await shot(page, 'e2-home');
  await page.click('#punchBtn');
  await page.waitForSelector('#shutter');
  await page.waitForTimeout(1500);
  await shot(page, 'e3-selfie');
  await page.click('#shutter');
  await page.waitForSelector('#usePhoto');
  await page.click('#usePhoto');
  await page.waitForSelector('.punch.success', { timeout: 8000 });
  await shot(page, 'e4-checked-in');
  await page.waitForTimeout(2200);
  await page.evaluate(() => window.scrollTo(0, 500));
  await shot(page, 'e5-home-scrolled');
  await page.click('.tab[data-tab="log"]');
  await page.waitForSelector('.cal');
  await shot(page, 'e6-log');
  await page.click('.tab[data-tab="excuses"]');
  await page.waitForTimeout(600);
  await shot(page, 'e7-excuses');
  await page.click('#exNew');
  await page.waitForTimeout(500);
  await shot(page, 'e8-excuse-new');
  await page.keyboard.press('Escape');
  await page.click('.tab[data-tab="me"]');
  await shot(page, 'e9-account');
  // English + dark
  await page.click('.topbar .lang-switch [data-lang="en"]');
  await page.click('[data-theme-set="dark"]');
  await page.click('.tab[data-tab="home"]');
  await page.waitForTimeout(900);
  await shot(page, 'e10-home-en-dark');
  // outside the office
  await ctx.setGeolocation({ latitude: OFFICE.latitude + 0.012, longitude: OFFICE.longitude + 0.004, accuracy: 18 });
  await page.reload(); await page.waitForSelector('#punchBtn'); await page.waitForTimeout(1500);
  await shot(page, 'e11-outside-en-dark');
  await page.click('#punchBtn');
  await page.waitForTimeout(1200);
  await shot(page, 'e12-outside-sheet');
  await ctx.close();
}

if (which === 'admin' || which === 'all') {
  for (const [label, opts] of [['desk', { viewport: { width: 1440, height: 900 } }], ['phone', { ...devices['iPhone 13'], deviceScaleFactor: 1 }]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(`admin ${label}: ` + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/tile|leaflet|Failed to load resource/i.test(m.text())) errors.push(`admin ${label} console: ` + m.text()); });
    await page.goto(BASE + '/attendance/admin.html');
    await shot(page, `a1-login-${label}`);
    await page.fill('#aUser', 'admin'); await page.fill('#aPass', 'Test-Admin-1');
    await page.click('#aLoginBtn');
    await page.waitForTimeout(1500);
    if (await page.$('#pwNew')) { await shot(page, `a2-force-change-${label}`); await page.keyboard.press('Escape'); }
    await page.waitForSelector('.kpis', { timeout: 15000 });
    await page.waitForTimeout(1200);
    await shot(page, `a3-today-${label}`);
    for (const v of ['employees', 'records', 'reports', 'excuses', 'settings']) {
      await page.click(label === 'desk' ? `.side [data-nav="${v}"]` : `.mnav [data-nav="${v}"]`);
      await page.waitForTimeout(1200);
      await shot(page, `a4-${v}-${label}`);
    }
    if (label === 'desk') {
      await page.click('.side [data-nav="today"]'); await page.waitForTimeout(900);
      const row = await page.$('[data-emp]'); if (row) { await row.click(); await page.waitForTimeout(1200); await shot(page, 'a5-day-detail'); await page.keyboard.press('Escape'); }
      await page.click('.side [data-nav="settings"]'); await page.waitForTimeout(1200);
      await page.click('[data-eoffice]'); await page.waitForTimeout(1500); await page.evaluate(() => { const s = document.querySelector('.sheet'); s.scrollTop = s.scrollHeight; }); await shot(page, 'a8-office-edit'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.click('.side [data-nav="excuses"]'); await page.waitForTimeout(1200); await shot(page, 'a9-leave-requests');
      await page.click('[data-lt="holidays"]'); await page.waitForTimeout(1000); await shot(page, 'a10-holidays');
      await page.click('#hdAdd'); await page.waitForTimeout(500); await shot(page, 'a11-holiday-add'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.click('[data-lt="requests"]'); await page.waitForTimeout(800); await page.click('#lvAdd'); await page.waitForTimeout(500); await shot(page, 'a12-leave-add'); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.click('[data-la="rejected"]'); await page.waitForTimeout(500); await page.fill('#atx', 'ضغط عمل في المشروع'); await page.click('#atxOk'); await page.waitForTimeout(1000);
      await page.click('[data-ls="all"]'); await page.waitForTimeout(1000); await shot(page, 'a13-leave-all');
      await page.click('.side [data-nav="employees"]'); await page.waitForTimeout(800);
      const er = await page.$('[data-edit]'); if (er) { await er.click(); await page.waitForTimeout(700); await shot(page, 'a6-employee-edit'); await page.keyboard.press('Escape'); }
      await page.click('.side .lang-switch [data-lang="en"]'); await page.click('.side [data-nav="today"]'); await page.waitForTimeout(1000);
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await shot(page, 'a7-today-en-dark');
    }
    await ctx.close();
  }
}

await browser.close();
server.close();
if (errors.length) { console.log('\nERRORS:\n' + errors.join('\n')); process.exitCode = 1; } else console.log('\nno page errors');
