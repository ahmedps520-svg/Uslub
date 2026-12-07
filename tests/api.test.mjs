// API tests against the real worker code with a local D1/R2:  node tests/api.test.mjs
import assert from 'node:assert/strict';
import { start } from './dev-server.mjs';
import { fence, coordsIn, localToIso } from '../worker/worker.js';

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
await t('fence: inside, edge with accuracy, outside, weak gps', () => {
  const s = { office_lat: OFFICE.lat, office_lng: OFFICE.lng, office_radius: 250 };
  assert.equal(fence(s, OFFICE.lat, OFFICE.lng, 10).ok, true);
  assert.equal(fence(s, OFFICE.lat + 0.0025, OFFICE.lng, 30).ok, true);   // ~278 m, +30 m accuracy
  const far = fence(s, OFFICE.lat + 0.01, OFFICE.lng, 20);                // ~1.1 km
  assert.equal(far.reason, 'out_of_range');
  assert.equal(fence(s, OFFICE.lat + 0.004, OFFICE.lng, 400).reason, 'location_weak');
  assert.equal(fence({}, 0, 0, 5).ok, true);                                // office not set yet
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
await t('settings: office + hours', async () => {
  const r = await call('admin_save_settings', { p_token: admin, p: { office_lat: OFFICE.lat, office_lng: OFFICE.lng, office_radius: 250, grace_minutes: 15, weekend_days: [5, 6], default_start: '08:00', default_end: '17:00' } });
  assert.equal(r.settings.office.radius, 250);
  await fails(call('admin_save_settings', { p_token: admin, p: { company_email: 'hr@x.com' } }), 'password_required');
  await call('admin_save_settings', { p_token: admin, p: { company_email: 'hr@x.com', current_password: 'Better-Pass-2' } });
});
await t('employees: create, duplicate, import', async () => {
  const e = await call('admin_save_employee', { p_token: admin, p: { name: 'سارة أحمد', name_en: 'Sara Ahmed', national_id: '1012345678', phone: '0501234567', pin: '4321', department: 'التصميم' } });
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
});
await t('punch: refused outside, logged for HR', async () => {
  const e = await fails(call('emp_punch', { p_token: emp, p_type: 'in', p_lat: OFFICE.lat + 0.02, p_lng: OFFICE.lng, p_accuracy: 15, p_photo: jpeg }), 'out_of_range');
  assert.equal(e.status, 403);
  assert.ok(e.data.distance > 2000);
  const iss = await call('admin_issues', { p_token: admin });
  assert.equal(iss.rejects.length, 1);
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
  assert.equal(row.rejects, 1);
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
await t('pin reset signs the employee out', async () => {
  const r = await call('admin_reset_pin', { p_token: admin, p_id: empId });
  assert.match(r.pin, /^\d{4}$/);
  await fails(call('emp_me', { p_token: emp }), 'unauthorized');
});
await t('sessions + delete employee', async () => {
  const s = await call('admin_sessions', { p_token: admin });
  assert.equal(s.items.filter((x) => x.current).length, 1);
  await call('admin_delete_employee', { p_token: admin, p_id: empId });
  const l = await call('admin_list', { p_token: admin });
  assert.equal(l.employees.length, 1);
});
await t('rate limit on employee login', async () => {
  for (let i = 0; i < 6; i++) await fails(call('emp_login', { p_id: '2012345678', p_pin: '9' + i }), 'invalid_login');
  await fails(call('emp_login', { p_id: '2012345678', p_pin: '1' }), 'too_many_attempts');
});

console.log(`\n${ok} passed`);
server.close();
