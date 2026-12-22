// Uslub Brain ↔ attendance system: tools, access levels, Excel files, imports, and the service-key guard.
//   node tests/brain-attendance.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import worker from '../brain/server/worker.js';
import attWorker from '../worker/worker.js';
import { makeEnv, addBrain, attachAttendance } from './brain-dev.mjs';

const env = makeEnv(8790);
const { key } = addBrain(env);
const attEnv = attachAttendance(env, 'svc_test_key_1234567890');
const O = 'http://localhost:8790';
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('  ✓', name); };
const OUT = new URL('./out/brain/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

async function http(path, { method = 'POST', body, headers = {} } = {}) {
  const r = await worker.fetch(new Request(O + path, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }), env, { waitUntil() {} });
  return r;
}
let id = 1;
async function rpc(method, params) {
  const r = await http(`/mcp/${key}`, { body: { jsonrpc: '2.0', id: id++, method, params } });
  const j = await r.json();
  if (j.error) throw new Error(JSON.stringify(j.error));
  return j.result;
}
const tool = async (name, args = {}) => { const r = await rpc('tools/call', { name, arguments: args }); return { text: r.content[0].text, isError: !!r.isError }; };
const api = async (action, args = {}, token) => (await http('/api', { body: { action, ...args }, headers: token ? { authorization: 'Bearer ' + token } : {} })).json();
const attApi = async (body) => { const r = await attWorker.fetch(new Request('http://att/api', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }), attEnv); return { status: r.status, json: await r.json() }; };
const linkOf = (text) => (/(http:\/\/localhost:8790\/f\/[A-Za-z0-9_-]+)/.exec(text) || [])[1];
async function download(link, name) {
  const r = await worker.fetch(new Request(link), env, {});
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /attachment/);
  const buf = Buffer.from(await r.arrayBuffer());
  assert.equal(buf.slice(0, 2).toString(), 'PK');
  fs.writeFileSync(OUT + name, buf);
  // open it with a real Excel library
  return JSON.parse(execFileSync('python3', ['-I', '-c', `
import json, sys, openpyxl
wb = openpyxl.load_workbook(sys.argv[1])
print(json.dumps({ws.title: [[c for c in r] for r in ws.iter_rows(values_only=True)] for ws in wb.worksheets}, default=str))`, OUT + name]).toString());
}

// Attendance data: two offices (Jeddah Sun–Thu 11:00–17:30, Makkah), set up the way HR would.
const now = new Date().toISOString();
const sched = JSON.stringify({ 0: ['11:00', '17:30'], 1: ['11:00', '17:30'], 2: ['11:00', '17:30'], 3: ['11:00', '17:30'], 4: ['11:00', '17:30'] });
attEnv.DB.sql.prepare('INSERT INTO offices (id, name, name_en, lat, lng, radius, schedule, sort, created_at) VALUES (?,?,?,?,?,?,?,?,?)').run('o_jed', 'فرع جدة', 'Jeddah', 21.56, 39.16, 250, sched, 0, now);
attEnv.DB.sql.prepare('INSERT INTO offices (id, name, name_en, lat, lng, radius, schedule, sort, created_at) VALUES (?,?,?,?,?,?,?,?,?)').run('o_mak', 'فرع مكة', 'Makkah', 21.35, 39.89, 250, sched, 1, now);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Riyadh' }).format(new Date());
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
let workday = addDays(today, -1);
while ([5, 6].includes(new Date(workday + 'T12:00:00Z').getUTCDay())) workday = addDays(workday, -1);

console.log('Uslub Brain ↔ attendance');
let session;
await test('access is off by default: no attendance tools, calls refused', async () => {
  const { tools } = await rpc('tools/list', {});
  assert.ok(!tools.some((t) => t.name.startsWith('attendance_')));
  assert.ok(tools.some((t) => t.name === 'make_excel'));
  const r = await tool('attendance_today');
  assert.equal(r.isError, true);
  assert.match(r.text, /turned off/);
  const init = await rpc('initialize', {});
  assert.doesNotMatch(init.instructions, /attendance_today/);
});

await test('dashboard turns on full access (needs the password)', async () => {
  session = (await api('setup', { key, password: 'Strong-Pass-1' })).token;
  let r = await api('attendance_access', { level: 'full', current: 'wrong' }, session);
  assert.equal(r.message, 'wrong_password');
  r = await api('attendance_access', { level: 'full', current: 'Strong-Pass-1' }, session);
  assert.equal(r.access, 'full');
  const st = await api('state', {}, session);
  assert.deepEqual(st.attendance, { access: 'full', ready: true });
  const { tools } = await rpc('tools/list', {});
  assert.equal(tools.filter((t) => t.name.startsWith('attendance_')).length, 11);
  const init = await rpc('initialize', {});
  assert.match(init.instructions, /attendance_today/);
  assert.match(init.instructions, /confirm=true/);
});

let pinShown;
await test('add an employee from the chat (PIN shown once)', async () => {
  const r = await tool('attendance_save_employee', { name: 'أحمد الزهراني', name_en: 'Ahmed Alzahrani', national_id: '١٠١٢٣٤٥٦٧٨', phone: '0551234567', office: 'جدة', job_title: 'مهندس معماري', department: 'التصميم' });
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /Employee added/);
  pinShown = /PIN (\d{4})/.exec(r.text)[1];
  const bad = await tool('attendance_save_employee', { name: 'X', national_id: '123', office: 'Jeddah' });
  assert.equal(bad.isError, true);
  assert.match(bad.text, /10 digits/);
  const dup = await tool('attendance_save_employee', { name: 'Y', national_id: '2222222222', office: 'Riyadh' });
  assert.match(dup.text, /No office matches/);
});

await test('import employees: preview first, then apply', async () => {
  const rows = [
    { name: 'سارة القحطاني', national_id: '2000000001', office: 'Makkah', job_title: 'محاسبة', shift_start: '8:30', shift_end: '16:30' },
    { name: 'خالد العمري', national_id: '2000000002', office: 'مكة', phone: '0559998887' },
    { national_id: '1012345678', department: 'الإشراف' },                // updates Ahmed
    { name: 'Bad Row', national_id: '12' },
  ];
  let r = await tool('attendance_import_employees', { rows });
  assert.match(r.text, /PREVIEW/);
  assert.match(r.text, /2 new · 1 updated · 0 unchanged · 1 with errors/);
  let list = await tool('attendance_employees', {});
  assert.match(list.text, /^1 employee/);
  r = await tool('attendance_import_employees', { rows, confirm: true });
  assert.match(r.text, /2 new, 1 updated, 1 not imported/);
  list = await tool('attendance_employees', { include_ids: true });
  assert.match(list.text, /^3 employees/);
  assert.match(list.text, /الإشراف/);
  assert.match(list.text, /2000000001/);
  assert.doesNotMatch(list.text, new RegExp(`\\b${pinShown}\\b.*\\b${pinShown}\\b`));
  const onlyMakkah = await tool('attendance_employees', { office: 'makkah' });
  assert.match(onlyMakkah.text, /^2 employees/);
});

await test('correct a day, then report / log / today', async () => {
  // they joined a month ago (no absences are counted before an employee's start date)
  attEnv.DB.sql.prepare('UPDATE employees SET created_at = ?').run(new Date(Date.now() - 30 * 86400e3).toISOString());
  let r = await tool('attendance_fix_day', { employee: 'الزهراني', date: workday, check_in: '11:40', check_out: '17:00', note: 'نسي التسجيل' });
  assert.match(r.text, /Day corrected/);
  r = await tool('attendance_fix_day', { employee: 'سارة', date: workday, check_in: '10:55', check_out: '18:00' });
  assert.match(r.text, /Day corrected/);
  r = await tool('attendance_fix_day', { employee: 'ال', date: workday, check_in: '10:00' });
  assert.equal(r.isError, true);
  r = await tool('attendance_report', { from: workday, to: workday });
  assert.match(r.text, /أحمد الزهراني/);
  assert.match(r.text, /\| 1 \| 0:40 \|/);              // one late arrival, 40 minutes late
  assert.match(r.text, /Absent 1 days/);                 // خالد did not come
  r = await tool('attendance_employee_log', { employee: '1012345678', from: workday, to: workday });
  assert.match(r.text, /late/);
  assert.match(r.text, /نسي التسجيل/);
  r = await tool('attendance_today', { date: workday });
  assert.match(r.text, /Employees: 3/);
  assert.match(r.text, /Late arrivals: 1/);
  assert.match(r.text, /Absent: 1/);
});

await test('excuses: list and approve', async () => {
  const emp = attEnv.DB.sql.prepare("SELECT id FROM employees WHERE national_id = '2000000002'").get();
  attEnv.DB.sql.prepare("INSERT INTO excuses (id, employee_id, kind, date_from, date_to, note, pages, size_bytes, path, created_at, status) VALUES ('x1', ?, 'sick', ?, ?, 'مراجعة مستشفى', 1, 900, 'excuses/x1.pdf', ?, 'pending')").run(emp.id, workday, workday, now);
  let r = await tool('attendance_excuses', {});
  assert.match(r.text, /x1/);
  assert.match(r.text, /خالد العمري/);
  r = await tool('attendance_review_excuse', { id: 'x1', decision: 'approved', note: 'معتمد' });
  assert.match(r.text, /approved/);
  r = await tool('attendance_report', { from: workday, to: workday });
  assert.match(r.text, /Absent 0 days · Excused 1 days/);
});

await test('Excel exports open in a real Excel library', async () => {
  let r = await tool('attendance_export', { kind: 'report', from: addDays(workday, -3), to: workday });
  let wb = await download(linkOf(r.text), 'att-report.xlsx');
  assert.deepEqual(Object.keys(wb), ['الملخص', 'التفاصيل اليومية', 'كل البصمات']);
  assert.ok(wb['الملخص'][0].includes('مدة التأخير'));
  assert.ok(wb['الملخص'].some((row) => row.includes('أحمد الزهراني')));
  r = await tool('attendance_export', { kind: 'payroll', from: workday, to: workday, lang: 'en' });
  wb = await download(linkOf(r.text), 'att-payroll.xlsx');
  assert.ok(wb.Payroll[0].includes('Hours worked'));
  assert.ok(wb.Payroll.some((row) => row.includes('Ahmed Alzahrani')));
  r = await tool('attendance_export', { kind: 'employees' });
  wb = await download(linkOf(r.text), 'att-employees.xlsx');
  assert.equal(wb['الموظفون'].length, 4);
  assert.ok(!JSON.stringify(wb).includes(pinShown), 'no PINs in exports');
  for (const kind of ['today', 'excuses', 'daily']) {
    r = await tool('attendance_export', { kind, employee: kind === 'daily' ? 'سارة' : undefined, status: 'all' });
    assert.match(r.text, /Excel file ready/, kind + ': ' + r.text);
    await download(linkOf(r.text), `att-${kind}.xlsx`);
  }
  r = await http('/f/' + 'x'.repeat(32), { method: 'GET' });
  assert.equal(r.status, 404);
});

await test('make_excel, export_brain excel and contacts_import', async () => {
  let r = await tool('make_excel', { file_name: 'مقارنة عروض', sheets: [{ name: 'العروض', columns: ['المورد', 'السعر', 'المدة'], rows: [['مؤسسة البناء', 125000, '90 يوم'], ['شركة الإعمار', 118500, '120 يوم']] }] });
  let wb = await download(linkOf(r.text), 'make-excel.xlsx');
  assert.deepEqual(wb['العروض'][2], ['شركة الإعمار', 118500, '120 يوم']);
  r = await tool('contacts_import', { rows: [{ name: 'م. فهد', company: 'أمانة جدة', phones: '0501112222' }, { name: 'أ. ريم', emails: 'reem@example.com' }, { name: '' }] });
  assert.match(r.text, /2 new, 0 updated, 1 skipped/);
  r = await tool('export_brain', { format: 'excel' });
  wb = await download(linkOf(r.text), 'brain.xlsx');
  assert.ok(wb.Contacts.some((row) => row.includes('م. فهد')));
});

await test('flexible hours and no-check-in employees are reported fairly', async () => {
  const q = (sql, ...a) => attEnv.DB.sql.prepare(sql).run(...a);
  const mk = (n, nm, mode) => { q("INSERT INTO employees (id, code, name, name_en, national_id, pin_hash, office_id, active, created_at, attendance_mode) VALUES (?,?,?,?,?,'x','o_jed',1,?,?)", 'em' + n, '9' + n, nm, nm, '20900000' + n, addDays(today, -40) + 'T05:00:00.000Z', mode); };
  mk('01', 'Flexi Person', 'flexible'); mk('02', 'Records Only', 'none');
  q("INSERT INTO attendance (id, employee_id, work_date, check_in, check_out, worked_minutes, status) VALUES ('fx1','em01',?,?,?,180,'present')", workday, workday + 'T11:00:00.000Z', workday + 'T14:00:00.000Z'); // 14:00–17:00
  const cells = async (name) => { const r = await tool('attendance_report', { from: workday, to: workday, employee: name }); assert.ok(!r.isError, r.text); return r.text.split('\n').find((l) => l.includes(name) && l.startsWith('|')).split('|').map((x) => x.trim()).slice(1, -1); };
  // No., Name, Office, Workdays, Present, Late, Late time, Left early, Absent, Excused, No check-out, Hours, Overtime, Rate %
  assert.deepEqual((await cells('Flexi Person')).slice(3), ['1', '1', '0', '0:00', '0', '0', '0', '0', '3:00', '0:00', '100']);
  assert.deepEqual((await cells('Records Only')).slice(3, 9), ['0', '0', '0', '0:00', '0', '0']);
  q("UPDATE employees SET salary = 98765 WHERE id = 'em01'");                              // salaries never reach the connector
  const raw = await attApi({ action: 'admin_list', p_token: 'svc_test_key_1234567890' });
  assert.equal(raw.status, 200); assert.ok(raw.json.employees.length > 0);
  assert.ok(!/salary|98765/.test(JSON.stringify(raw)));
  await attApi({ action: 'admin_save_employee', p_token: 'svc_test_key_1234567890', p: { id: 'em01', salary: 1 } });
  assert.equal(attEnv.DB.sql.prepare("SELECT salary FROM employees WHERE id = 'em01'").get().salary, 98765);
  const d = await tool('attendance_today', { date: workday });
  assert.match(d.text, /No check-in needed: 1/);
  const l = await tool('attendance_employees', { search: 'Flexi' });
  assert.match(l.text, /flexible \(any time\)/);
  q("DELETE FROM attendance WHERE employee_id = 'em01'"); q("DELETE FROM employees WHERE id IN ('em01','em02')");
});

await test('read-only access hides and refuses changes', async () => {
  await api('attendance_access', { level: 'read', current: 'Strong-Pass-1' }, session);
  const { tools } = await rpc('tools/list', {});
  assert.ok(tools.some((t) => t.name === 'attendance_report'));
  assert.ok(!tools.some((t) => t.name === 'attendance_save_employee'));
  const r = await tool('attendance_save_employee', { name: 'Z', national_id: '3000000000' });
  assert.equal(r.isError, true);
  assert.match(r.text, /read-only/);
  await api('attendance_access', { level: 'full', current: 'Strong-Pass-1' }, session);
});

await test('attendance worker: service key only for allowed actions', async () => {
  let r = await attApi({ action: 'admin_list', p_token: 'svc_wrong_key' });
  assert.equal(r.status, 401);
  r = await attApi({ action: 'admin_save_settings', p_token: 'svc_test_key_1234567890', p_grace_minutes: 99 });
  assert.equal(r.status, 401);
  r = await attApi({ action: 'admin_delete_employee', p_token: 'svc_test_key_1234567890', p_id: 'x' });
  assert.equal(r.status, 401);
  r = await attApi({ action: 'admin_change_password', p_token: 'svc_test_key_1234567890', p_current: 'x', p_new: 'y' });
  assert.equal(r.status, 401);
  r = await attApi({ action: 'admin_list', p_token: 'svc_test_key_1234567890' });
  assert.equal(r.status, 200);
  delete attEnv.BRAIN_SERVICE_KEY;                       // key not configured → refused
  r = await attApi({ action: 'admin_list', p_token: 'svc_test_key_1234567890' });
  assert.equal(r.status, 401);
  attEnv.BRAIN_SERVICE_KEY = 'svc_test_key_1234567890';
  const t = await tool('attendance_employees');
  assert.match(t.text, /employees/);
});

await test('retries when the attendance database has a passing error', async () => {
  const real = env.ATTENDANCE.fetch;
  let n = 0;
  env.ATTENDANCE.fetch = async (req) => (++n <= 2 ? Response.json({ message: 'server_error' }, { status: 500 }) : real(req));
  const t = await tool('attendance_employees');
  assert.equal(t.isError, false, t.text);
  assert.equal(n, 3);
  n = -100;                                            // keeps failing → clear message, no crash
  env.ATTENDANCE.fetch = async () => Response.json({ message: 'server_error' }, { status: 500 });
  const t2 = await tool('attendance_today');
  assert.equal(t2.isError, true);
  assert.match(t2.text, /had an error/);
  env.ATTENDANCE.fetch = real;
});

await test('history records attendance changes and files', async () => {
  const h = await api('history', {}, session);
  const s = h.history.map((x) => x.summary).join('\n');
  assert.match(s, /attendance: added employee أحمد الزهراني/);
  assert.match(s, /attendance: imported employees \(2 new, 1 updated\)/);
  assert.match(s, /file: /);
});

console.log(`\n${passed} passed — Excel samples in ${OUT}`);
