// API tests against the real worker code with a local D1/R2:  node tests/api.test.mjs
import assert from 'node:assert/strict';
import { start } from './dev-server.mjs';
import { fence, schedFor, coordsIn, localToIso } from '../worker/worker.js';

const PORT = 8899;
const { server } = await start(PORT);
const call = async (action, args = {}) => {
  const r = await fetch(`http://localhost:${PORT}/api`, { method: 'POST', headers: { 'content-type': 'application/json', origin: `http://localhost:${PORT}` }, body: JSON.stringify({ action, ...args }) });
  const d = await r.json();
  if (!r.ok) { const e = new Error(d.message); e.code = d.message; e.data = d; e.status = r.status; throw e; }
  return d;
};
const fails = async (p, code) => { try { await p; } catch (e) { assert.equal(e.code, code); return e; } assert.fail('expected ' + code); };
const jpeg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]).toString('base64');
const pdf = 'data:application/pdf;base64,' + Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(800, 32)]).toString('base64');
const OFFICE = { lat: 21.556, lng: 39.162 };
let ok = 0;
const t = async (name, fn) => { await fn(); ok++; console.log('✓', name); };

// pure helpers
const MAKKAH = { lat: 21.3554723, lng: 39.8900609 };
await t('fence: inside, edge with accuracy, outside, weak gps, two offices', () => {
  const offs = [{ id: 'j', name: 'جدة', lat: OFFICE.lat, lng: OFFICE.lng, radius: 250 }, { id: 'm', name: 'مكة', lat: MAKKAH.lat, lng: MAKKAH.lng, radius: 250 }];
  assert.equal(fence(offs, {}, OFFICE.lat, OFFICE.lng, 10).office.id, 'j');
  assert.equal(fence(offs, {}, MAKKAH.lat, MAKKAH.lng, 10).office.id, 'm');            // unassigned: any office
  const wrong = fence(offs, { office_id: 'j' }, MAKKAH.lat, MAKKAH.lng, 10);            // assigned to Jeddah, standing in Makkah
  assert.equal(wrong.reason, 'out_of_range'); assert.equal(wrong.office.id, 'j');
  assert.equal(fence(offs, { office_id: 'j' }, OFFICE.lat + 0.0025, OFFICE.lng, 30).ok, true);   // ~278 m, +30 m accuracy
  assert.equal(fence(offs, {}, OFFICE.lat + 0.01, OFFICE.lng, 20).reason, 'out_of_range');
  assert.equal(fence(offs, { office_id: 'j' }, OFFICE.lat + 0.004, OFFICE.lng, 400).reason, 'location_weak');
  assert.equal(fence([], {}, 0, 0, 5).ok, true);                                              // no office yet
});
await t('schedules: office week, custom hours, company default', () => {
  const s = { weekend_days: '5,6' };
  const off = { schedule: '{"4":["08:00","14:00"],"6":["08:30","18:00"]}' };
  const e = { shift_start: '07:00', shift_end: '15:00', custom_hours: 0 };
  assert.deepEqual(schedFor(e, off, s, '2026-12-10'), { start: '08:00', end: '14:00' });  // Thursday
  assert.deepEqual(schedFor(e, off, s, '2026-12-12'), { start: '08:30', end: '18:00' });  // Saturday works in this office
  assert.equal(schedFor(e, off, s, '2026-12-11'), null);                                   // Friday off
  assert.deepEqual(schedFor({ ...e, custom_hours: 1 }, off, s, '2026-12-10'), { start: '07:00', end: '15:00' });
  assert.equal(schedFor(e, null, s, '2026-12-12'), null);                                  // company weekend
  assert.deepEqual(schedFor(e, null, s, '2026-12-07'), { start: '07:00', end: '15:00' });
});
await t('maps links → coordinates', () => {
  assert.deepEqual(coordsIn('https://www.google.com/maps/place/X/@21.5433,39.1728,17z/data=!3d21.54331!4d39.17281'), { lat: 21.54331, lng: 39.17281 });
  assert.deepEqual(coordsIn('https://maps.google.com/?q=21.5,39.2'), { lat: 21.5, lng: 39.2 });
  assert.deepEqual(coordsIn(' 21.55, 39.16 '), { lat: 21.55, lng: 39.16 });
});
await t('local time → UTC (Riyadh +3)', () => assert.equal(localToIso('Asia/Riyadh', '2026-12-07', '08:30'), '2026-12-07T05:30:00.000Z'));

let admin, emp, empId;
await t('admin login + forced password change', async () => {
  await fails(call('admin_login', { p_username: 'admin', p_password: 'nope' }), 'invalid_login');
  const r = await call('admin_login', { p_username: 'ADMIN', p_password: 'Test-Admin-1' });
  assert.equal(r.must_change_password, true);
  admin = r.token;
  await fails(call('admin_change_password', { p_token: admin, p_current: 'Test-Admin-1', p_new: 'short' }), 'weak_password');
  await call('admin_change_password', { p_token: admin, p_current: 'Test-Admin-1', p_new: 'Better-Pass-2' });
  const l = await call('admin_list', { p_token: admin });
  assert.equal(l.settings.must_change_password, false);
  assert.equal(l.settings.setup.office, false);
});
const ALLWEEK = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, ['08:00', '17:00']]));
let JED;
await t('offices + settings', async () => {
  await fails(call('admin_save_office', { p_token: admin, p: { name: 'x', lat: 200, lng: 0 } }), 'bad_location');
  await call('admin_save_office', { p_token: admin, p: { name: 'مكتب جدة', name_en: 'Jeddah office', lat: OFFICE.lat, lng: OFFICE.lng, radius: 250, schedule: ALLWEEK } });
  await call('admin_save_office', { p_token: admin, p: { name: 'مكتب مكة', lat: MAKKAH.lat, lng: MAKKAH.lng, radius: 200, schedule: ALLWEEK } });
  const l = await call('admin_list', { p_token: admin });
  assert.equal(l.offices.length, 2);
  assert.equal(l.settings.setup.office, true);
  JED = l.offices.find((o) => o.name_en === 'Jeddah office').id;
  const r = await call('admin_save_settings', { p_token: admin, p: { grace_minutes: 15, weekend_days: [5, 6], default_start: '08:00', default_end: '17:00' } });
  assert.equal(r.settings.grace_minutes, 15);
});
await t('employees: create, duplicate, import', async () => {
  const e = await call('admin_save_employee', { p_token: admin, p: { name: 'سارة أحمد', name_en: 'Sara Ahmed', national_id: '1012345678', phone: '0501234567', pin: '4321', department: 'التصميم', office_id: JED } });
  assert.equal(e.office_id, JED);
  await fails(call('admin_save_employee', { p_token: admin, p: { name: 'y', national_id: '1112223334', pin: '1111', office_id: 'nope' } }), 'bad_office');
  empId = e.id;
  assert.equal(e.pin, '4321');
  assert.equal(e.shift_start, '08:00');
  await fails(call('admin_save_employee', { p_token: admin, p: { name: 'x', national_id: '1012345678', pin: '1111' } }), 'duplicate_national_id');
  const imp = await call('admin_import_employees', { p_token: admin, p_rows: [{ name: 'خالد', national_id: '2012345678' }, { name: 'bad', national_id: '12' }, { name: 'سارة أحمد', national_id: '1012345678', job_title: 'مهندسة' }] });
  assert.deepEqual(imp.results.map((r) => r.ok), [true, false, true]);
  assert.equal(imp.results[2].action, 'updated');
});
await t('employee login + me', async () => {
  await fails(call('emp_login', { p_id: '1012345678', p_pin: '0000' }), 'invalid_login');
  emp = (await call('emp_login', { p_id: '١٠١٢٣٤٥٦٧٨', p_pin: '4321' })).token;
  const me = await call('emp_me', { p_token: emp });
  assert.equal(me.employee.name_en, 'Sara Ahmed');
  assert.equal(me.office.radius, 250);
  assert.equal(me.offices.length, 2);
  assert.deepEqual(me.week[1], ['08:00', '17:00']);
});
await t('punch: refused outside, logged for HR', async () => {
  const e = await fails(call('emp_punch', { p_token: emp, p_type: 'in', p_lat: OFFICE.lat + 0.02, p_lng: OFFICE.lng, p_accuracy: 15, p_photo: jpeg }), 'out_of_range');
  assert.equal(e.status, 403);
  assert.ok(e.data.distance > 2000);
  assert.equal(e.data.office_name_en, 'Jeddah office');
  // assigned to Jeddah, so the Makkah office does not count
  await fails(call('emp_punch', { p_token: emp, p_type: 'in', p_lat: MAKKAH.lat, p_lng: MAKKAH.lng, p_accuracy: 10, p_photo: jpeg }), 'out_of_range');
  const iss = await call('admin_issues', { p_token: admin });
  assert.equal(iss.rejects.length, 2);
  assert.equal(iss.rejects[0].office_name, 'مكتب جدة');
});
await t('punch in/out inside the office', async () => {
  await fails(call('emp_punch', { p_token: emp, p_type: 'out', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg }), 'not_checked_in');
  await fails(call('emp_punch', { p_token: emp, p_type: 'in', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: 'x' }), 'photo_required');
  const r = await call('emp_punch', { p_token: emp, p_type: 'in', p_lat: OFFICE.lat + 0.0003, p_lng: OFFICE.lng, p_accuracy: 12, p_photo: jpeg });
  assert.ok(r.distance > 20 && r.distance < 50);
  await fails(call('emp_punch', { p_token: emp, p_type: 'in', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg }), 'already_checked_in');
  const o = await call('emp_punch', { p_token: emp, p_type: 'out', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg });
  assert.ok(o.check_out);
});
await t('overview + day detail with signed photo', async () => {
  const o = await call('admin_overview', { p_token: admin });
  const row = o.rows.find((r) => r.id === empId);
  assert.equal(row.state, 'left');
  assert.equal(row.rejects, 2);
  assert.equal(row.at_office, JED);
  assert.equal(o.offices.length, 2);
  assert.equal(o.days.length, 14);
  const d = await call('admin_day', { p_token: admin, p_employee: empId, p_date: o.today });
  assert.equal(d.punches.length, 2);
  const img = await fetch(d.punches[0].photo_url);
  assert.equal(img.status, 200);
  const bad = await fetch(d.punches[0].photo_url.replace(/sig=../, 'sig=00'));
  assert.equal(bad.status, 403);
});
await t('HR correction + report', async () => {
  await call('admin_fix_day', { p_token: admin, p_employee: empId, p_date: '2026-11-02', p_in: '08:40', p_out: '17:05', p_note: 'نسي البصمة' });
  const rep = await call('admin_report', { p_token: admin, p_from: '2026-11-01', p_to: '2026-11-30', p_punches: true });
  const day = rep.days.find((d) => d.work_date === '2026-11-02');
  assert.equal(day.status, 'late');
  assert.equal(day.worked_minutes, 505);
  assert.equal(day.edited, 1);
  assert.equal(rep.punches.length, 2);
});
await t('excuse: upload, review, appears in report', async () => {
  const x = await call('emp_upload_excuse', { p_token: emp, p_from: '2026-11-04', p_to: '2026-11-05', p_kind: 'sick', p_pdf: pdf, p_pages: 1, p_note: 'زيارة طبيب' });
  assert.equal(x.status, 'pending');
  const list = await call('admin_excuses', { p_token: admin, p_status: 'pending' });
  assert.equal(list.pending, 1);
  await call('admin_review_excuse', { p_token: admin, p_id: x.id, p_status: 'approved' });
  const rep = await call('admin_report', { p_token: admin, p_from: '2026-11-01', p_to: '2026-11-30' });
  assert.equal(rep.excuses.length, 1);
  const mine = await call('emp_excuses', { p_token: emp });
  assert.equal(mine[0].status, 'approved');
});
await t('flexible shifts: pick 10–6 or 11–7, lateness against the pick', async () => {
  await call('admin_save_office', { p_token: admin, p: { id: JED, name: 'مكتب جدة', name_en: 'Jeddah office', lat: OFFICE.lat, lng: OFFICE.lng, radius: 250, schedule: ALLWEEK, shifts: [['10:00', '18:00'], ['11:00', '19:00'], ['bad', 'x']] } });
  const l = await call('admin_list', { p_token: admin });
  assert.deepEqual(l.offices.find((o) => o.id === JED).shifts, [['10:00', '18:00'], ['11:00', '19:00']]);
  const me = await call('emp_me', { p_token: emp });
  assert.equal(me.shifts.length, 2);
  // HR enters a 10:40 arrival: late for 10:00 (grace 15), on time for 11:00
  await call('admin_fix_day', { p_token: admin, p_employee: empId, p_date: '2026-11-09', p_in: '10:40', p_out: '18:00', p_shift: 0 });
  await call('admin_fix_day', { p_token: admin, p_employee: empId, p_date: '2026-11-10', p_in: '10:40', p_out: '19:00', p_shift: 1 });
  const rep = await call('admin_report', { p_token: admin, p_from: '2026-11-09', p_to: '2026-11-10' });
  const d9 = rep.days.find((d) => d.work_date === '2026-11-09'), d10 = rep.days.find((d) => d.work_date === '2026-11-10');
  assert.equal(d9.status, 'late'); assert.equal(d9.shift_start, '10:00');
  assert.equal(d10.status, 'present'); assert.equal(d10.shift_start, '11:00');
});
await t('leave: request, overlap, reject needs a reason, approve, HR-entered, cancel', async () => {
  const r = await call('emp_request_leave', { p_token: emp, p_kind: 'annual', p_from: '2026-12-20', p_to: '2026-12-22', p_reason: 'سفر' });
  assert.equal(r.status, 'pending');
  await fails(call('emp_request_leave', { p_token: emp, p_from: '2026-12-22', p_to: '2026-12-23' }), 'leave_overlap');
  const list = await call('admin_leaves', { p_token: admin, p_status: 'pending' });
  assert.equal(list.pending, 1);
  await fails(call('admin_review_leave', { p_token: admin, p_id: r.id, p_status: 'rejected' }), 'reason_required');
  await call('admin_review_leave', { p_token: admin, p_id: r.id, p_status: 'approved', p_note: 'موافق' });
  const hr = await call('admin_create_leave', { p_token: admin, p_employee: empId, p_kind: 'emergency', p_from: '2026-11-11', p_to: '2026-11-11', p_reason: 'طلب شفهي' });
  assert.equal(hr.status, 'approved'); assert.equal(hr.created_by, 'hr');
  const mine = await call('emp_leaves', { p_token: emp });
  assert.equal(mine.length, 2);
  const p2 = await call('emp_request_leave', { p_token: emp, p_from: '2027-01-05', p_to: '2027-01-05' });
  await call('emp_cancel_leave', { p_token: emp, p_id: p2.id });
  await fails(call('emp_cancel_leave', { p_token: emp, p_id: r.id }), 'not_found');   // approved: cannot cancel
  const rep = await call('admin_report', { p_token: admin, p_from: '2026-11-01', p_to: '2026-12-31' });
  assert.equal(rep.leaves.length, 2);
});
await t('holidays: everyone or one office, shown in overview and the app', async () => {
  const day = (await call('admin_overview', { p_token: admin })).today;
  await call('admin_save_holiday', { p_token: admin, p: { name: 'إجازة مطوّلة', name_en: 'Long weekend', date_from: day, date_to: day } });
  await call('admin_save_holiday', { p_token: admin, p: { name: 'مكة فقط', date_from: '2026-12-01', date_to: '2026-12-02', office_id: 'nope' } }).catch((e) => assert.equal(e.code, 'bad_office'));
  const h = await call('admin_holidays', { p_token: admin });
  assert.equal(h.items.length, 1);
  const o = await call('admin_overview', { p_token: admin });
  const other = o.rows.find((x) => x.id !== empId);
  assert.equal(other.state, 'holiday');
  const me = await call('emp_me', { p_token: emp });
  assert.equal(me.holidays.length, 1);
  await call('admin_delete_holiday', { p_token: admin, p_id: h.items[0].id });
});
await t('check in from anywhere when HR allows it', async () => {
  const k = await call('admin_save_employee', { p_token: admin, p: { name: 'حساب المراجعة', national_id: '1555555555', pin: '5555', geofence_exempt: true } });
  assert.equal(k.geofence_exempt, true);
  const tok = (await call('emp_login', { p_id: '1555555555', p_pin: '5555' })).token;
  const r = await call('emp_punch', { p_token: tok, p_type: 'in', p_lat: 40.71, p_lng: -74.0, p_accuracy: 10, p_photo: jpeg });   // New York
  assert.equal(r.ok, true); assert.ok(r.distance > 1000000);
  await call('admin_delete_employee', { p_token: admin, p_id: k.id });
});
await t('pin reset signs the employee out', async () => {
  const r = await call('admin_reset_pin', { p_token: admin, p_id: empId });
  assert.match(r.pin, /^\d{4}$/);
  await fails(call('emp_me', { p_token: emp }), 'unauthorized');
});
await t('sessions + delete employee', async () => {
  const s = await call('admin_sessions', { p_token: admin });
  assert.equal(s.items.filter((x) => x.current).length, 1);
  await call('admin_delete_office', { p_token: admin, p_id: JED });
  assert.equal((await call('admin_list', { p_token: admin })).employees.find((x) => x.id === empId).office_id, null);
  await call('admin_delete_employee', { p_token: admin, p_id: empId });
  const l = await call('admin_list', { p_token: admin });
  assert.equal(l.employees.length, 1);
});
await t('flexible hours: any time, never late; a day without a check-in is still absent', async () => {
  await call('admin_save_office', { p_token: admin, p: { name: 'مكتب جدة 2', name_en: 'Jeddah 2', lat: OFFICE.lat, lng: OFFICE.lng, radius: 250, schedule: ALLWEEK, shifts: [] } });
  JED = (await call('admin_list', { p_token: admin })).offices.find((o) => o.name_en === 'Jeddah 2').id;
  const p = { name: 'موظف مرن', national_id: '1055555555', pin: '5555', office_id: JED, custom_hours: true, shift_start: '00:00', shift_end: '00:01' };
  const e = await call('admin_save_employee', { p_token: admin, p });
  assert.equal(e.attendance_mode, 'normal');
  const tk = (await call('emp_login', { p_id: p.national_id, p_pin: p.pin })).token;
  assert.equal((await call('emp_punch', { p_token: tk, p_type: 'in', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg })).status, 'late');
  await call('admin_save_employee', { p_token: admin, p: { id: e.id, attendance_mode: 'flexible' } });
  let me = await call('emp_me', { p_token: tk });                                      // today's late mark is lifted
  assert.equal(me.today.status, 'present'); assert.equal(me.today.shift_start, null); assert.deepEqual(me.shifts, []); assert.equal(me.employee.attendance_mode, 'flexible');
  await call('emp_punch', { p_token: tk, p_type: 'out', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg });
  const { today_date: today } = me, day = (n) => new Date(Date.parse(today) + n * 86400e3).toISOString().slice(0, 10);
  const st = async (d) => (await call('admin_overview', { p_token: admin, p_date: d })).rows.find((r) => r.id === e.id).state;
  assert.equal(await st(today), 'left'); assert.equal(await st(day(-1)), 'absent');
  await call('admin_delete_day', { p_token: admin, p_employee: e.id, p_date: today });
  assert.equal(await st(today), 'not_yet');                                             // never absent before the day is over
  await call('admin_fix_day', { p_token: admin, p_employee: e.id, p_date: today, p_in: '14:00', p_out: '16:00' });
  assert.equal((await call('admin_day', { p_token: admin, p_employee: e.id, p_date: today })).attendance.status, 'present');
  await fails(call('emp_set_shift', { p_token: tk, p_shift: 0 }), 'no_shift');
  await fails(call('emp_punch', { p_token: tk, p_type: 'in', p_lat: MAKKAH.lat, p_lng: MAKKAH.lng, p_accuracy: 10, p_photo: jpeg }), 'out_of_range'); // still only at the office
  await call('admin_delete_employee', { p_token: admin, p_id: e.id });
});
await t('no check-in needed: in the records, never absent; the period is remembered', async () => {
  const e = await call('admin_save_employee', { p_token: admin, p: { name: 'المدير', national_id: '1066666666', pin: '6666', office_id: JED, attendance_mode: 'none' } });
  assert.equal(e.attendance_mode, 'none'); assert.equal(e.exempt_periods.length, 1); assert.equal(e.exempt_periods[0][1], null);
  const today = e.exempt_periods[0][0], ago = (n) => new Date(Date.parse(today) - n * 86400e3).toISOString().slice(0, 10);
  const st = async (d) => (await call('admin_overview', { p_token: admin, p_date: d })).rows.find((r) => r.id === e.id).state;
  assert.equal(await st(today), 'exempt'); assert.equal(await st(ago(1)), 'exempt');
  assert.ok((await call('admin_list', { p_token: admin })).employees.some((x) => x.id === e.id));
  const tk = (await call('emp_login', { p_id: '1066666666', p_pin: '6666' })).token;    // can still sign in, e.g. to request leave
  assert.equal((await call('emp_me', { p_token: tk })).employee.attendance_mode, 'none');
  await call('admin_save_employee', { p_token: admin, p: { id: e.id, name: 'المدير العام' } }); // other edits keep the option
  assert.equal((await call('admin_list', { p_token: admin })).employees.find((x) => x.id === e.id).attendance_mode, 'none');
  let x = await call('admin_save_employee', { p_token: admin, p: { id: e.id, attendance_mode: 'normal' } });
  assert.deepEqual(x.exempt_periods, []);                                                // switched on and off the same day: nothing to remember
  await fails(call('admin_save_employee', { p_token: admin, p: { id: e.id, attendance_mode: 'whatever' } }), 'missing_fields');
  await call('admin_delete_employee', { p_token: admin, p_id: e.id });
});
await t('salary: HR dashboard only', async () => {
  const e = await call('admin_save_employee', { p_token: admin, p: { name: 'راتب', national_id: '1077777777', pin: '7777', salary: '7,200.50' } });
  const inList = async () => (await call('admin_list', { p_token: admin })).employees.find((x) => x.id === e.id);
  assert.equal((await inList()).salary, 7200.5);
  await call('admin_import_employees', { p_token: admin, p_rows: [{ national_id: '1077777777', salary: '٨٠٠٠' }] });
  assert.equal((await inList()).salary, 8000);
  await call('admin_import_employees', { p_token: admin, p_rows: [{ national_id: '1077777777', salary: '' }] });        // an empty cell changes nothing
  assert.equal((await inList()).salary, 8000);
  await fails(call('admin_save_employee', { p_token: admin, p: { id: e.id, salary: 'abc' } }), 'bad_salary');
  await fails(call('admin_save_employee', { p_token: admin, p: { id: e.id, salary: '-5' } }), 'bad_salary');
  const login = await call('emp_login', { p_id: '1077777777', p_pin: '7777' });
  const seen = JSON.stringify([login, await call('emp_me', { p_token: login.token }), await call('admin_overview', { p_token: admin }), await call('admin_day', { p_token: admin, p_employee: e.id, p_date: '2026-12-22' })]);
  assert.ok(!/salary|8000/.test(seen));
  await call('admin_save_employee', { p_token: admin, p: { id: e.id, salary: '' } });
  assert.equal((await inList()).salary, null);
  await call('admin_delete_employee', { p_token: admin, p_id: e.id });
});
await t('rate limit on employee login', async () => {
  for (let i = 0; i < 6; i++) await fails(call('emp_login', { p_id: '2012345678', p_pin: '9' + i }), 'invalid_login');
  await fails(call('emp_login', { p_id: '2012345678', p_pin: '1' }), 'too_many_attempts');
});

await t('no email features; a forgotten HR password is reset with the recovery code', async () => {
  for (const a of ['admin_forgot_send', 'admin_forgot_reset', 'admin_test_email']) await fails(call(a, { p_token: admin, p_username: 'admin' }), 'unknown_action');
  const st = (await call('admin_list', { p_token: admin })).settings;
  assert.deepEqual(Object.keys(st).filter((k) => /email|digest/.test(k)), []);
  assert.deepEqual(Object.keys(st.setup).sort(), ['office', 'password', 'recovery']);
  assert.equal(st.setup.recovery, false);
  const { recovery_code } = await call('admin_new_recovery_code', { p_token: admin, p_password: 'Better-Pass-2' });
  await fails(call('admin_recover', { p_username: 'admin', p_code: 'AAAA-BBBB-CCCC', p_new_password: 'Third-Pass-3' }), 'invalid_recovery');
  const r = await call('admin_recover', { p_username: 'admin', p_code: recovery_code, p_new_password: 'Third-Pass-3' });
  assert.ok(r.recovery_code && r.recovery_code !== recovery_code);
  await fails(call('admin_list', { p_token: admin }), 'unauthorized');                       // every old session is signed out
  await fails(call('admin_recover', { p_username: 'admin', p_code: recovery_code, p_new_password: 'Fourth-Pass-4' }), 'invalid_recovery'); // single use
  assert.ok((await call('admin_login', { p_username: 'admin', p_password: 'Third-Pass-3' })).token);
});

await t('permission and work mission: request, approve or reject, lateness and check-in place follow', async () => {
  const tk = (await call('admin_login', { p_username: 'admin', p_password: 'Third-Pass-3' })).token;
  const e = await call('admin_save_employee', { p_token: tk, p: { name: 'مهمة', national_id: '1099999999', pin: '9999', office_id: JED, custom_hours: true, shift_start: '10:00', shift_end: '18:00' } });
  const et = (await call('emp_login', { p_id: '1099999999', p_pin: '9999' })).token, today = (await call('emp_me', { p_token: et })).today_date;
  const day = (n) => new Date(Date.parse(today) + n * 86400e3).toISOString().slice(0, 10), st = async (d) => (await call('admin_overview', { p_token: tk, p_date: d })).rows.find((x) => x.id === e.id);
  const ask = (a) => call('emp_request_permit', { p_token: et, p_kind: 'permission', p_from: day(-1), p_time_from: '10:00', p_time_to: '12:00', p_reason: 'موعد', ...a });
  const review = (id, p_status, p_note) => call('admin_review_permit', { p_token: tk, p_id: id, p_status, p_note });
  // permission: in at 12:10 on a 10:00 shift
  await call('admin_fix_day', { p_token: tk, p_employee: e.id, p_date: day(-1), p_in: '12:10', p_out: '18:00' });
  assert.equal((await st(day(-1))).status, 'late');
  await fails(ask({ p_time_to: '09:00' }), 'bad_time'); await fails(ask({ p_reason: ' ' }), 'reason_required'); await fails(ask({ p_from: day(-30) }), 'bad_dates');
  const p = await ask({}); assert.equal(p.status, 'pending');
  await fails(ask({ p_time_from: '11:00', p_time_to: '13:00' }), 'permit_overlap');
  assert.equal((await call('admin_permits', { p_token: tk, p_status: 'pending' })).pending, 1);
  assert.equal((await st(day(-1))).status, 'late');                                       // nothing changes until HR answers
  await review(p.id, 'approved'); assert.equal((await st(day(-1))).status, 'present');       // 10 minutes past the permission: inside the grace
  await fails(review(p.id, 'rejected', ''), 'reason_required');
  await review(p.id, 'rejected', 'ضغط عمل'); assert.equal((await st(day(-1))).status, 'late');
  assert.equal((await call('emp_permits', { p_token: et }))[0].review_note, 'ضغط عمل');
  // mission, 65 km from the office
  const SITE = { p_lat: MAKKAH.lat, p_lng: MAKKAH.lng, p_accuracy: 12 }, mission = { p_kind: 'mission', p_from: day(-2), p_to: today, p_reason: null };
  await fails(ask({ ...mission, ...SITE }), 'place_required'); await fails(ask({ ...mission, p_place: 'موقع' }), 'location_required'); await fails(ask({ ...mission, p_place: 'موقع', p_map_link: 'https://evil.example/somewhere' }), 'bad_map_link');
  const m = await ask({ ...mission, p_place: 'موقع مشروع مكة', p_time_to: '18:00', ...SITE });
  const punch = (type, c) => call('emp_punch', { p_token: et, p_type: type, p_lat: c.lat, p_lng: c.lng, p_accuracy: 10, p_photo: jpeg });
  await fails(punch('in', MAKKAH), 'out_of_range'); assert.equal((await st(day(-2))).state, 'absent');
  await review(m.id, 'approved');
  assert.equal((await st(day(-2))).state, 'mission');                                      // on a mission: not absent
  await fails(punch('in', { lat: 24.7136, lng: 46.6753 }), 'out_of_range');                  // approved for that place only
  const r = await punch('in', MAKKAH); assert.equal(r.office_id, null); assert.ok(r.distance < 5);
  await punch('out', OFFICE);                                                              // the office keeps working too
  const rep = await call('admin_report', { p_token: tk, p_from: day(-2), p_to: today }); assert.equal(rep.permits.filter((x) => x.employee_id === e.id).length, 1);
  const other = await ask({ p_from: day(5), p_reason: 'x' }); await call('emp_cancel_permit', { p_token: et, p_id: other.id }); await fails(call('emp_cancel_permit', { p_token: et, p_id: m.id }), 'not_found'); // only a pending one
  const link = await ask({ ...mission, p_from: day(9), p_to: day(9), p_place: 'أبحر', p_map_link: 'https://www.google.com/maps/@21.7,39.1,15z' }); assert.equal(link.lat, 21.7);
  await call('admin_delete_employee', { p_token: tk, p_id: e.id }); assert.equal((await call('admin_permits', { p_token: tk })).items.length, 0);
});
await t('start fresh: records go, employees stay, nothing earlier counts', async () => {
  const tk = (await call('admin_login', { p_username: 'admin', p_password: 'Third-Pass-3' })).token;
  const e = await call('admin_save_employee', { p_token: tk, p: { name: 'بداية', national_id: '1088888888', pin: '8888', salary: 5000, office_id: JED } });
  const et = (await call('emp_login', { p_id: '1088888888', p_pin: '8888' })).token;
  await call('emp_punch', { p_token: et, p_type: 'in', p_lat: OFFICE.lat, p_lng: OFFICE.lng, p_accuracy: 10, p_photo: jpeg });
  const today = (await call('emp_me', { p_token: et })).today_date, day = (n) => new Date(Date.parse(today) + n * 86400e3).toISOString().slice(0, 10);
  const leave = await call('emp_request_leave', { p_token: et, p_kind: 'annual', p_from: day(10), p_to: day(11) });
  const photo = (await call('admin_day', { p_token: tk, p_employee: e.id, p_date: today })).punches[0].photo_url;
  assert.equal((await fetch(photo)).status, 200);
  const before = (await call('admin_list', { p_token: tk })).employees;
  await fails(call('admin_reset_records', { p_token: tk, p_password: 'wrong' }), 'wrong_password');
  await fails(call('admin_reset_records', { p_token: et, p_password: 'Third-Pass-3' }), 'unauthorized');                     // not with an employee session
  await fails(call('admin_reset_records', { p_token: tk, p_password: 'Third-Pass-3', p_from: day(-1) }), 'bad_dates');
  assert.ok((await call('emp_me', { p_token: et })).today);                                                                 // nothing touched by the refused tries
  const r = await call('admin_reset_records', { p_token: tk, p_password: 'Third-Pass-3', p_from: day(3) });
  assert.ok(r.days >= 1 && r.punches >= 1); assert.equal(r.files_left, 0); assert.equal(r.start_date, day(3));
  assert.deepEqual((await call('admin_list', { p_token: tk })).employees, before);                                          // names, IDs, PINs, salaries, offices: identical
  assert.equal((await fetch(photo)).status, 404);                                                                           // the selfie is gone from storage
  const rep = await call('admin_report', { p_token: tk, p_from: day(-30), p_to: today, p_punches: true });
  assert.equal(rep.days.length, 0); assert.equal(rep.punches.length, 0); assert.equal(rep.start_date, day(3));
  const me = await call('emp_me', { p_token: et });                                                                         // employees stay signed in
  assert.equal(me.today, null); assert.equal(me.count_from, day(3)); assert.equal(me.leaves.length, 1);                     // leave is kept unless asked
  assert.equal((await call('admin_overview', { p_token: tk, p_date: today })).rows.find((x) => x.id === e.id).state, 'before');
  assert.ok(leave.id);
  await call('admin_reset_records', { p_token: tk, p_password: 'Third-Pass-3', p_leaves: true });
  assert.equal((await call('emp_me', { p_token: et })).leaves.length, 0);
  assert.equal((await call('admin_list', { p_token: tk })).settings.start_date, today);
});

console.log(`\n${ok} passed`);
server.close();
