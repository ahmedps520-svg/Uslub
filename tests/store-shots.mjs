// App Store screenshots (1290×2796, iPhone 6.7"), Arabic + English, from the real web app with sample data.
//   NODE_PATH=$(npm root -g) node tests/store-shots.mjs   → store/appstore/screenshot-{ar,en}-{1..4}.png
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { start } from './dev-server.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const PORT = 8795, BASE = `http://localhost:${PORT}`;
const OUT = new URL('../store/appstore/', import.meta.url).pathname;
const TMP = new URL('./out/store/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(TMP, { recursive: true });
const JEDDAH = { latitude: 21.5629439, longitude: 39.166641 };

const { server } = await start(PORT);
const call = async (action, args = {}) => { const r = await fetch(`${BASE}/api`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, ...args }) }); const d = await r.json(); if (!r.ok) throw new Error(action + ': ' + d.message); return d; };
const admin = (await call('admin_login', { p_username: 'admin', p_password: 'Test-Admin-1' })).token;
const week = Object.fromEntries([0, 1, 2, 3, 4].map((d) => [d, ['10:00', '18:00']]));
await call('admin_save_office', { p_token: admin, p: { name: 'مكتب جدة', name_en: 'Jeddah office', lat: JEDDAH.latitude, lng: JEDDAH.longitude, radius: 250, schedule: week, shifts: [['10:00', '18:00'], ['11:00', '19:00']] } });
const office = (await call('admin_list', { p_token: admin })).offices[0];
const emp = await call('admin_save_employee', { p_token: admin, p: { name: 'سارة عبدالله القحطاني', name_en: 'Sara Al-Qahtani', national_id: '1012345678', pin: '1234', job_title: 'مهندسة معمارية', department: 'التصميم المعماري', office_id: office.id } });
// a month of history: mostly on time, a few late, one leave day
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const add = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monthStart = today.slice(0, 8) + '01';
for (let d = add(monthStart, -20); d < today; d = add(d, 1)) {
  const wd = new Date(d + 'T12:00:00Z').getUTCDay();
  if (wd === 5 || wd === 6) continue;
  const n = Number(d.slice(8));
  if (n % 11 === 0) continue;
  const late = n % 7 === 0, eleven = n % 3 === 0;
  await call('admin_fix_day', { p_token: admin, p_employee: emp.id, p_date: d, p_shift: eleven ? 1 : 0, p_in: eleven ? (late ? '11:32' : '10:54') : (late ? '10:31' : '09:52'), p_out: eleven ? '19:04' : '18:06' });
}
await call('admin_create_leave', { p_token: admin, p_employee: emp.id, p_kind: 'annual', p_from: add(today, 9), p_to: add(today, 11), p_reason: 'سفر عائلي' });
const tok = (await call('emp_login', { p_id: '1012345678', p_pin: '1234' })).token;
const lv = await call('emp_request_leave', { p_token: tok, p_kind: 'emergency', p_from: add(today, 3), p_to: add(today, 3), p_reason: 'موعد في المستشفى' });
await call('admin_save_holiday', { p_token: admin, p: { name: 'إجازة اليوم الوطني', name_en: 'National Day holiday', date_from: add(today, 16), date_to: add(today, 17) } });

const CAP = {
  ar: [['سجّل حضورك بلمسة واحدة', 'صورة سيلفي مع التحقق من وجودك داخل المكتب'], ['دوامك المرن بيدك', 'اختر دوام اليوم: من 10 إلى 6 أو من 11 إلى 7'],
       ['شهرك في لمحة', 'الحضور والتأخير وساعات العمل والإجازات'], ['اطلب إجازتك من هاتفك', 'وتابع رد الموارد البشرية مباشرة']],
  en: [['Check in with one tap', 'A selfie plus a check that you are at the office'], ['Your flexible shift', 'Pick today’s shift: 10 to 6 or 11 to 7'],
       ['Your month at a glance', 'Attendance, lateness, hours and leave'], ['Request leave from your phone', 'And see HR’s answer right away']],
};

const browser = await chromium.launch();
for (const lang of ['ar', 'en']) {
  const ctx = await browser.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    geolocation: { ...JEDDAH, accuracy: 9 }, permissions: ['geolocation', 'camera'], locale: lang === 'ar' ? 'ar-SA' : 'en-US' });
  await ctx.addInitScript(([l, t]) => { localStorage.setItem('usl.lang', l); localStorage.setItem('usl.emp.token', t); }, [lang, tok]);
  const page = await ctx.newPage();
  // show a calm morning: 9:56 AM in Jeddah, before the 10:00 shift
  await page.clock.setFixedTime(new Date(today + 'T06:56:00Z'));
  await page.route('**/api', async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    if (body && body.server_now) body.server_now = new Date(today + 'T06:56:00Z').toISOString();
    route.fulfill({ response: res, json: body });
  });
  await page.goto(BASE + '/attendance/index.html');
  await page.waitForSelector('#punchBtn'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${TMP}${lang}-1.png` });
  await page.evaluate(() => document.querySelector('.shift-seg').scrollIntoView({ block: 'center' })); await page.waitForTimeout(500);
  await page.screenshot({ path: `${TMP}${lang}-2.png` });
  await page.click('.tab[data-tab="log"]'); await page.waitForSelector('.cal'); await page.waitForTimeout(700);
  await page.screenshot({ path: `${TMP}${lang}-3.png` });
  await page.click('.tab[data-tab="excuses"]'); await page.waitForTimeout(1200);
  await page.screenshot({ path: `${TMP}${lang}-4.png` });
  await ctx.close();

  // framed marketing image
  for (let i = 1; i <= 4; i++) {
    const p = await browser.newPage({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 3 });
    const [h, sub] = CAP[lang][i - 1];
    const img = 'data:image/png;base64,' + fs.readFileSync(`${TMP}${lang}-${i}.png`).toString('base64');
    await p.setContent(`<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600&family=IBM+Plex+Sans:wght@500&display=swap" rel="stylesheet">
      <style>body{margin:0;width:430px;height:932px;overflow:hidden;background:${i % 2 ? '#f6f5f1' : '#2a2b2d'};font-family:'IBM Plex Sans Arabic',sans-serif;position:relative}
      .bar{position:absolute;top:0;bottom:0;inset-inline-start:0;width:6px;background:#af8c54}
      .cap{padding:62px 34px 0;color:${i % 2 ? '#1d1e20' : '#f6f5f1'}}
      .eb{font-family:'IBM Plex Sans',sans-serif;font-size:10px;letter-spacing:.32em;color:${i % 2 ? '#85653a' : '#c9a46a'};text-transform:uppercase;direction:ltr;display:inline-block}
      h1{font-size:${lang === 'ar' ? 33 : 31}px;font-weight:600;line-height:1.25;margin:10px 0 8px}
      p{margin:0;font-size:16px;color:${i % 2 ? '#74757a' : '#a9a8a4'}}
      .rule{width:40px;height:2px;background:#af8c54;margin-top:18px}
      .phone{position:absolute;left:50%;top:262px;transform:translateX(-50%);width:338px;height:735px;border-radius:46px;padding:9px;background:#1d1e20;box-shadow:0 30px 60px -20px rgba(0,0,0,.45)}
      .phone img{width:100%;height:100%;object-fit:cover;object-position:top;border-radius:38px;display:block}</style></head>
      <body><div class="bar"></div><div class="cap"><span class="eb">Uslub Al-Umran · Attendance</span><h1>${h}</h1><p>${sub}</p><div class="rule"></div></div>
      <div class="phone"><img src="${img}"></div></body></html>`);
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${OUT}screenshot-${lang}-${i}.png` });
    await p.close();
  }
  console.log('screenshots', lang, 'done');
}
await browser.close();
server.close();
void lv;
