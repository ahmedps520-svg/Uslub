// Uslub Brain + hub · browser walkthrough with screenshots in tests/out/brain/
//   NODE_PATH=$(npm root -g) node tests/brain-ui.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { start, addBrain, attachAttendance } from './brain-dev.mjs';

const PORT = 8790, O = `http://localhost:${PORT}`;
const OUT = new URL('./out/brain/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const { server, env } = await start(PORT);
const { key } = addBrain(env);
attachAttendance(env);
const errors = [];
const browser = await chromium.launch();

async function session(name, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return { ctx, page };
}
const shot = (page, f) => page.screenshot({ path: OUT + f, fullPage: true });
const noHScroll = async (page, label) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 1) errors.push(`${label}: horizontal overflow ${over}px`);
};

// desktop, Arabic
{
  const { ctx, page } = await session('desk', { viewport: { width: 1360, height: 900 } });
  await page.goto(O + '/brain/');
  await page.waitForSelector('#bLoginForm');
  await shot(page, '01-login.png');
  await page.click('#bMode');
  await page.fill('#bKey', `${O}/mcp/${key}`);
  await page.fill('#bPass', 'Strong-Pass-1');
  await page.click('#bLoginBtn');
  await page.waitForSelector('.hero-b');
  await shot(page, '02-overview.png');
  await page.click('#seeCtx');
  await page.waitForSelector('.ctx-pre');
  await shot(page, '03-context.png');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  await page.click('.nav [data-view="mem"]');
  await page.waitForSelector('.mem');
  await page.click('#memAdd');
  await page.fill('#fBody', 'رقم مكتب الأمانة للمراجعات ٠١٢٦٦٦٥٥٤٤');
  await page.fill('#fTags', 'أمانة, جدة');
  await page.check('#fPin');
  await page.click('#fSave');
  await page.waitForTimeout(500);
  await page.fill('#memQ', '0126665544');
  await page.waitForTimeout(700);
  const found = await page.locator('.mem').count();
  if (found !== 1) errors.push('memory search by phone: ' + found);
  await page.fill('#memQ', '');
  await page.waitForTimeout(600);
  await shot(page, '04-memory.png');
  await page.click('.nav [data-view="contacts"]');
  await page.click('#cAdd');
  await page.fill('#c_name', 'م. سعد القحطاني');
  await page.fill('#c_company', 'أمانة جدة');
  await page.fill('#c_phones', '0551112233');
  await page.click('#cSave');
  await page.waitForSelector('.ccard');
  await shot(page, '05-contacts.png');
  await page.click('.nav [data-view="sigs"]');
  await page.waitForSelector('.sig');
  await shot(page, '06-signatures.png');
  await page.click('.nav [data-view="profile"]');
  await page.fill('[data-pk="phones"]', '0500000000');
  await page.click('#pfSave');
  await page.waitForTimeout(600);
  await shot(page, '07-profile.png');
  await page.click('.nav [data-view="connect"]');
  await page.waitForSelector('#guide .g-step');
  await shot(page, '08-connect.png');
  await page.click('.nav [data-view="settings"]');
  await page.click('#attSeg [data-lv="full"]');
  await page.fill('#attCur', 'Strong-Pass-1');
  await page.click('#attBtn');
  await page.waitForSelector('#attSeg [data-lv="full"].on');
  await page.waitForTimeout(400);
  await shot(page, '09-settings.png');
  // English + dark
  await page.click('.side .lang-switch [data-lang="en"]');
  await page.click('[data-theme-set="dark"]');
  await page.click('.nav [data-view="home"]');
  await page.waitForTimeout(300);
  await shot(page, '10-overview-en-dark.png');
  await ctx.close();
}
// phone, Arabic
{
  const { ctx, page } = await session('phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(O + '/brain/');
  await page.waitForSelector('#bLoginForm');
  await page.fill('#bPass', 'Strong-Pass-1');
  await page.click('#bLoginBtn');
  await page.waitForSelector('.hero-b');
  await noHScroll(page, 'phone overview');
  await shot(page, '11-phone-overview.png');
  await page.click('.mnav [data-view="mem"]');
  await page.waitForSelector('.mem');
  await noHScroll(page, 'phone memory');
  await shot(page, '12-phone-memory.png');
  await page.click('.mnav [data-view="connect"]');
  await page.waitForSelector('#guide .g-step');
  await noHScroll(page, 'phone connect');
  await shot(page, '13-phone-connect.png');
  await page.goto(O + '/hub/');
  await page.waitForSelector('.sc');
  await page.evaluate(() => document.querySelectorAll('.rv').forEach((e) => e.classList.add('in')));
  await page.waitForTimeout(800);
  await noHScroll(page, 'phone hub');
  await shot(page, '14-phone-hub.png');
  await page.goto(O + '/brain/connect.html');
  await page.waitForSelector('.g-step');
  await noHScroll(page, 'phone connect page');
  await shot(page, '15-phone-connect-page.png');
  await ctx.close();
}
// hub desktop, light + dark English
{
  const { ctx, page } = await session('hub', { viewport: { width: 1360, height: 900 } });
  await page.goto(O + '/hub/');
  await page.waitForSelector('.sc');
  await page.evaluate(() => document.querySelectorAll('.rv').forEach((e) => e.classList.add('in')));
  await page.waitForTimeout(3000);
  await shot(page, '16-hub.png');
  await page.click('.lang-switch [data-lang="en"]');
  await page.click('[data-theme-set="dark"]');
  await page.evaluate(() => document.querySelectorAll('.rv').forEach((e) => e.classList.add('in')));
  await page.waitForTimeout(600);
  await shot(page, '17-hub-en-dark.png');
  await ctx.close();
}
await browser.close();
server.close();
console.log(errors.length ? 'PROBLEMS:\n' + errors.join('\n') : 'UI walkthrough OK');
console.log('screenshots in', OUT);
process.exit(errors.length ? 1 : 0);
