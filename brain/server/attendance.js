/* Uslub Brain · attendance tools: read and manage the company attendance system (uslub-api worker) from Claude.
 *
 * The Brain calls a fixed set of HR actions on the attendance worker through a Cloudflare service binding
 * (env.ATTENDANCE, or env.ATTENDANCE_URL as a fallback) with a shared key (env.ATTENDANCE_KEY, which the
 * attendance worker knows as BRAIN_SERVICE_KEY). Each brain has an access level: off / read / full.
 * Employee PINs are never returned, except the PIN of an employee just created from the chat.
 */
import { buildXlsx } from './xlsx.js';

const DAY = 86400e3;
const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s));
const validHm = (s) => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const weekday = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
const hmToMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const hhmm = (m) => { m = Math.max(0, Math.round(m || 0)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const dec = (m) => Math.round((Math.max(0, m || 0) / 60) * 100) / 100;
const digits = (v) => String(v == null ? '' : v).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');
const fixHm = (v) => {
  const m = /^(\d{1,2})[:.٫](\d{2})$/.exec(String(v == null ? '' : v).trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${m[1].padStart(2, '0')}:${m[2]}`;
};
const mdEsc = (v) => String(v == null ? '' : v).replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ');
function table(headers, rows) {
  if (!rows.length) return '_(none)_';
  return `| ${headers.join(' | ')} |\n|${headers.map(() => '---').join('|')}|\n` + rows.map((r) => `| ${r.map(mdEsc).join(' | ')} |`).join('\n');
}
function localDate(tz, d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz || 'Asia/Riyadh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
function localMinutes(iso, tz) {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
  const g = (k) => Number((p.find((x) => x.type === k) || {}).value || 0);
  return (g('hour') % 24) * 60 + g('minute');
}
const clock = (iso, tz) => (iso ? new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Riyadh', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso)) : '');
function parseSched(v) { try { const o = typeof v === 'string' ? JSON.parse(v) : v; return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch (e) { return null; } }
// Same rule as worker/worker.js → schedFor (office week, custom hours, company weekend).
const exemptOn = (e, date) => e.attendance_mode === 'none' || (e.exempt_periods || []).some((x) => x[0] <= date && (!x[1] || x[1] >= date));
// minutes of [a, b) covered by approved permissions / work missions (same rule as worker/worker.js)
function coveredMin(a, b, list) {
  const iv = list.map((p) => [Math.max(a, hmToMin(p.time_from)), Math.min(b, hmToMin(p.time_to))]).filter((x) => x[1] > x[0]).sort((x, y) => x[0] - y[0]);
  let n = 0, end = a;
  for (const [f, t] of iv) { const s = Math.max(f, end); if (t > s) { n += t - s; end = t; } }
  return n;
}
function schedFor(e, office, weekendDays, date) {
  const wd = weekday(date);
  const sch = office ? parseSched(office.schedule) : null;
  if (sch && Object.keys(sch).length) {
    const day = sch[wd];
    if (!day) return null;
    return e.custom_hours ? { start: e.shift_start, end: e.shift_end } : { start: day[0], end: day[1] };
  }
  if ((weekendDays || []).includes(wd)) return null;
  return { start: e.shift_start, end: e.shift_end };
}

/* ── labels (Excel files and lists) ── */
const L = {
  ar: {
    company: 'أسلوب العمران', present: 'في الوقت', late: 'متأخر', absent: 'غائب', excused: 'بعذر', off: 'إجازة أسبوعية', in: 'في المكتب', left: 'انصرف', not_yet: 'لم يبدأ دوامه', exempt: 'بدون تسجيل', before: 'لم يبدأ الاحتساب', mission: 'مهمة عمل', permission: 'مستأذن', open: 'لم يسجل انصراف',
    edited: 'معدّل من الموارد البشرية', pending: 'قيد المراجعة', approved: 'معتمد', rejected: 'مرفوض', sick: 'إجازة مرضية', other: 'عذر آخر', yes: 'نعم', no: 'لا', app: 'التطبيق', hr: 'الموارد البشرية',
    in_word: 'حضور', out_word: 'انصراف',
    h_code: 'الرقم الوظيفي', h_name: 'الاسم', h_name_en: 'الاسم (إنجليزي)', h_id: 'رقم الهوية', h_phone: 'الجوال', h_email: 'البريد', h_job: 'المسمى', h_dept: 'القسم', h_office: 'المكتب',
    h_start: 'بداية الدوام', h_end: 'نهاية الدوام', h_active: 'نشط', h_date: 'التاريخ', h_day: 'اليوم', h_status: 'الحالة', h_in: 'الحضور', h_out: 'الانصراف', h_worked: 'مدة العمل',
    h_late_min: 'دقائق التأخير', h_early_min: 'دقائق الخروج المبكر', h_note: 'ملاحظة', h_type: 'النوع', h_time: 'الوقت', h_dist: 'المسافة من المكتب (م)', h_source: 'المصدر',
    c_workdays: 'أيام العمل', c_present: 'حضور', c_late: 'تأخير', c_late_t: 'مدة التأخير', c_early: 'خروج مبكر', c_absent: 'غياب', c_excused: 'بعذر', c_open: 'بلا انصراف',
    c_hours: 'الساعات', c_over: 'إضافي', h_rate: 'نسبة الحضور %', h_absent_days: 'أيام الغياب بدون عذر', h_excused_days: 'أيام الغياب بعذر', h_late_h: 'ساعات التأخير',
    h_early_h: 'ساعات الخروج المبكر', h_hours_dec: 'ساعات العمل', h_over_h: 'ساعات إضافية', h_from: 'من', h_to: 'إلى', h_kind: 'النوع', h_submitted: 'تاريخ الرفع', h_pdf: 'الملف',
    sh_summary: 'الملخص', sh_daily: 'التفاصيل اليومية', sh_punches: 'كل البصمات', sh_payroll: 'الرواتب', sh_employees: 'الموظفون', sh_today: 'حضور اليوم', sh_excuses: 'الأعذار',
    f_report: 'تقرير الحضور', f_payroll: 'ملف الرواتب', f_daily: 'سجل الحضور', f_employees: 'الموظفون', f_today: 'حضور', f_excuses: 'الأعذار', open_pdf: 'فتح',
  },
  en: {
    company: 'Uslub Al-Umran', present: 'On time', late: 'Late', absent: 'Absent', excused: 'Excused', off: 'Weekend', in: 'In office', left: 'Left', not_yet: 'Not started', exempt: 'No check-in needed', before: 'Not counted yet', mission: 'Work mission', permission: 'On permission', open: 'No check-out',
    edited: 'Corrected by HR', pending: 'Under review', approved: 'Approved', rejected: 'Rejected', sick: 'Sick leave', other: 'Other excuse', yes: 'Yes', no: 'No', app: 'App', hr: 'HR',
    in_word: 'Check-in', out_word: 'Check-out',
    h_code: 'Emp. no.', h_name: 'Name', h_name_en: 'Name (English)', h_id: 'ID number', h_phone: 'Mobile', h_email: 'Email', h_job: 'Job title', h_dept: 'Department', h_office: 'Office',
    h_start: 'Shift start', h_end: 'Shift end', h_active: 'Active', h_date: 'Date', h_day: 'Day', h_status: 'Status', h_in: 'Check-in', h_out: 'Check-out', h_worked: 'Worked',
    h_late_min: 'Late (min)', h_early_min: 'Early leave (min)', h_note: 'Note', h_type: 'Type', h_time: 'Time', h_dist: 'Distance from office (m)', h_source: 'Source',
    c_workdays: 'Workdays', c_present: 'Present', c_late: 'Late', c_late_t: 'Late time', c_early: 'Left early', c_absent: 'Absent', c_excused: 'Excused', c_open: 'No check-out',
    c_hours: 'Hours', c_over: 'Overtime', h_rate: 'Attendance %', h_absent_days: 'Unexcused absent days', h_excused_days: 'Excused days', h_late_h: 'Late hours',
    h_early_h: 'Early-leave hours', h_hours_dec: 'Hours worked', h_over_h: 'Overtime hours', h_from: 'From', h_to: 'To', h_kind: 'Type', h_submitted: 'Submitted', h_pdf: 'File',
    sh_summary: 'Summary', sh_daily: 'Daily detail', sh_punches: 'All check-ins', sh_payroll: 'Payroll', sh_employees: 'Employees', sh_today: 'Today', sh_excuses: 'Excuses',
    f_report: 'Attendance report', f_payroll: 'Payroll file', f_daily: 'Attendance log', f_employees: 'Employees', f_today: 'Attendance', f_excuses: 'Excuses', open_pdf: 'Open',
  },
};

const ERR = {
  missing_fields: 'Some required fields are missing.', bad_national_id: 'The ID / Iqama number must be 10 digits.', duplicate_national_id: 'That ID number belongs to another employee.',
  bad_phone: 'Invalid mobile number.', duplicate_phone: 'That mobile number belongs to another employee.', duplicate_code: 'That employee number is already used.',
  bad_pin: 'The PIN must be 4 to 8 digits.', bad_email: 'Invalid email address.', bad_office: 'Unknown office.', bad_time: 'Invalid time (use HH:MM, check-out after check-in).',
  not_found: 'Not found in the attendance system.', range_too_long: 'The period is too long (one year at most).', conflict: 'Data conflict, try again.',
  unauthorized: 'The attendance system refused the Brain’s service key (it must be set up again on the server).', server_error: 'The attendance system had an error. Try again shortly.',
};

export function makeAttendance(H) {
  const { Fail, norm } = H;

  async function att(env, action, args = {}) {
    if (!env.ATTENDANCE_KEY || (!env.ATTENDANCE && !env.ATTENDANCE_URL)) throw new Fail('attendance_not_configured', 503, 'The attendance link is not set up on the Brain server yet.');
    const init = { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, p_token: env.ATTENDANCE_KEY, ...args }) };
    // D1 sometimes answers "internal error" for a few seconds: retry server errors (every action used here is safe to repeat).
    let res = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await new Promise((ok) => setTimeout(ok, 300 * attempt * attempt));
      try {
        res = env.ATTENDANCE ? await env.ATTENDANCE.fetch(new Request('https://uslub-api/api', init))
          : await fetch(String(env.ATTENDANCE_URL).replace(/\/+$/, '') + '/api', init);
      } catch (e) { res = null; continue; }
      if (res.status < 500) break;
    }
    if (!res) throw new Fail('attendance_unreachable', 502, 'Could not reach the attendance system. Try again shortly.');
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) { const code = (data && data.message) || 'server_error'; throw new Fail('attendance_' + code, res.status >= 500 ? 502 : 400, ERR[code] || `Attendance system: ${code}`); }
    return data;
  }

  // Employees (without PINs), offices and settings.
  async function base(env) {
    const r = await att(env, 'admin_list');
    const employees = r.employees.map((e) => { const x = { ...e }; delete x.pin; return x; });
    return { employees, offices: r.offices || [], settings: r.settings || {}, tz: (r.settings && r.settings.timezone) || 'Asia/Riyadh' };
  }
  const nameOf = (e, lang) => (e ? (lang === 'en' && e.name_en ? e.name_en : e.name) : '');
  const officeName = (offs, id, lang) => { const o = (offs || []).find((x) => x.id === id); return o ? (lang === 'en' && o.name_en ? o.name_en : o.name) : ''; };
  function findOffice(offs, ref) {
    if (!ref) return null;
    const q = norm(ref).replace(/^(فرع|مكتب|office|branch)\s+/, '');
    const hit = offs.filter((o) => o.id === ref || norm(o.name).includes(q) || norm(o.name_en).includes(q) || q.includes(norm(o.name)) || (o.name_en && q.includes(norm(o.name_en))));
    if (!hit.length) throw new Fail('bad_office', 400, `No office matches "${ref}". Offices: ${offs.map((o) => `${o.name}${o.name_en ? ' / ' + o.name_en : ''}`).join(', ') || 'none yet'}.`);
    return hit[0];
  }
  function findEmployee(emps, ref) {
    const s = String(ref || '').trim();
    if (!s) throw new Fail('employee_required', 400, 'Say which employee (name, employee number or ID number).');
    const d = digits(s);
    let hit = emps.filter((e) => e.id === s || String(e.code) === s || (d.length >= 3 && (String(e.code) === d || e.national_id === d || digits(e.phone).endsWith(d.slice(-9)))));
    if (!hit.length) {
      const words = norm(s).split(' ').filter(Boolean).map((w) => w.replace(/^ال(?=\S{3,})/, ''));
      hit = emps.filter((e) => { const h = norm(`${e.name} ${e.name_en || ''}`); return words.every((w) => h.includes(w)); });
    }
    if (!hit.length) throw new Fail('not_found', 404, `No employee matches "${s}". Use attendance_employees to see the list.`);
    if (hit.length > 1) {
      const exact = hit.filter((e) => norm(e.name) === norm(s) || norm(e.name_en) === norm(s));
      if (exact.length === 1) return exact[0];
      throw new Fail('ambiguous', 400, `Several employees match "${s}": ${hit.slice(0, 8).map((e) => `${e.name} (no. ${e.code})`).join(', ')}. Which one?`);
    }
    return hit[0];
  }
  function period(a, tz) {
    const today = localDate(tz);
    if (a.from || a.to) {
      let from = validDate(a.from) ? a.from : today, to = validDate(a.to) ? a.to : today;
      if (to < from) [from, to] = [to, from];
      return { from, to };
    }
    const p = String(a.period || 'this_month');
    const monthStart = (iso) => iso.slice(0, 8) + '01';
    const lastOfMonth = (iso) => { const [y, m] = iso.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
    const sunday = (iso) => addDays(iso, -weekday(iso));
    switch (p) {
      case 'today': return { from: today, to: today };
      case 'yesterday': return { from: addDays(today, -1), to: addDays(today, -1) };
      case 'this_week': return { from: sunday(today), to: today };
      case 'last_week': { const s = addDays(sunday(today), -7); return { from: s, to: addDays(s, 6) }; }
      case 'last_7_days': return { from: addDays(today, -6), to: today };
      case 'last_30_days': return { from: addDays(today, -29), to: today };
      case 'last_month': { const lm = addDays(monthStart(today), -1); return { from: monthStart(lm), to: lastOfMonth(lm) }; }
      case 'last_3_months': { let s = monthStart(today); for (let i = 0; i < 2; i++) s = monthStart(addDays(s, -1)); return { from: s, to: today }; }
      case 'this_year': return { from: today.slice(0, 4) + '-01-01', to: today };
      default: return { from: monthStart(today), to: today };
    }
  }

  // Per employee, per day — the same rules as the HR dashboard (attendance/assets/reports.js → compute).
  function compute(rep, emps, offs, tz) {
    const weekend = rep.weekend_days || [5, 6];
    const today = rep.today;
    const nowMin = localMinutes(new Date().toISOString(), tz);
    const att = new Map((rep.days || []).map((d) => [d.employee_id + '|' + d.work_date, d]));
    const exc = rep.excuses || [];
    const days = [];
    for (let d = [rep.from, rep.start_date || ''].sort()[1]; d <= rep.to && d <= today; d = addDays(d, 1)) days.push(d); // nothing before "start fresh" counts
    return emps.map((e) => {
      const hired = (e.created_at || '').slice(0, 10);
      const off = offs.find((o) => o.id === e.office_id) || null;
      const st = { e, workdays: 0, present: 0, late: 0, lateMin: 0, early: 0, earlyMin: 0, absent: 0, excused: 0, open: 0, worked: 0, over: 0, rows: [] };
      for (const d of days) {
        const r = att.get(e.id + '|' + d);
        const due = schedFor(e, off, weekend, d);
        // checked in without set hours (flexible hours): never late, early or overtime
        const free = !!r && !r.shift_start && (!!due || e.attendance_mode !== 'normal');
        const sched = r && r.shift_start ? { start: r.shift_start, end: r.shift_end } : free ? null : due;
        const excused = exc.some((x) => x.employee_id === e.id && x.date_from <= d && x.date_to >= d);
        const pm = (rep.permits || []).filter((p) => p.employee_id === e.id && p.date_from <= d && p.date_to >= d);
        const row = { date: d, status: '', in: r && r.check_in, out: r && !r.last_in ? r.check_out : null, worked: 0, lateMin: 0, earlyMin: 0, note: r ? r.note || (r.edited ? 'edited' : '') : '', edited: r && r.edited };
        if (r && r.check_in) {
          if (due) st.workdays++;
          st.present++;
          row.worked = Number(r.worked_minutes || 0) + (r.last_in && d === today ? Math.max(0, (Date.now() - Date.parse(r.last_in)) / 60000) : 0);
          row.status = r.status;
          if (r.status === 'late' && sched) { row.lateMin = Math.max(0, localMinutes(r.check_in, tz) - hmToMin(sched.start) - coveredMin(hmToMin(sched.start), localMinutes(r.check_in, tz), pm)); st.late++; st.lateMin += row.lateMin; }
          if (r.last_in && d < today) { row.status = 'open'; st.open++; }
          if (row.out && sched) {
            const om = localMinutes(row.out, tz), endM = hmToMin(sched.end);
            if (om < endM && om > hmToMin(sched.start)) { row.earlyMin = endM - om - coveredMin(om, endM, pm); if (row.earlyMin) { st.early++; st.earlyMin += row.earlyMin; } }
          }
          st.worked += row.worked;
          const span = sched ? (((hmToMin(sched.end) - hmToMin(sched.start)) + 1440) % 1440 || 1440) : 0;
          st.over += free ? 0 : sched ? Math.max(0, row.worked - span) : row.worked;
        } else if (!due) row.status = 'off';
        else if (d < hired) row.status = '';
        else if (excused) { row.status = 'excused'; st.excused++; st.workdays++; }
        else if (exemptOn(e, d)) row.status = '';   // no check-in needed: not a workday, not an absence
        else if (pm.some((p) => p.kind === 'mission') || coveredMin(hmToMin(due.start), hmToMin(due.end), pm) >= hmToMin(due.end) - hmToMin(due.start)) row.status = pm.some((p) => p.kind === 'mission') ? 'mission' : 'permission'; // not an absence
        else if (d === today && (e.attendance_mode === 'flexible' || nowMin < hmToMin(due.end))) row.status = 'not_yet';
        else { row.status = 'absent'; st.absent++; st.workdays++; }
        if (row.status) st.rows.push(row);
      }
      st.rate = st.workdays ? Math.round((Math.min(st.present, st.workdays) / st.workdays) * 100) : e.attendance_mode === 'none' ? '' : 0;
      return st;
    });
  }
  async function reportData(env, a) {
    const B = await base(env);
    const { from, to } = period(a, B.tz);
    if ((Date.parse(to) - Date.parse(from)) / DAY > 400) throw new Fail('range_too_long', 400, ERR.range_too_long);
    const emp = a.employee ? findEmployee(B.employees, a.employee) : null;
    const office = a.office ? findOffice(B.offices, a.office) : null;
    const rep = await att(env, 'admin_report', { p_from: from, p_to: to, p_employee: emp ? emp.id : null, p_punches: !!a.punches });
    const people = B.employees.filter((e) => (emp ? e.id === emp.id : e.active || rep.days.some((d) => d.employee_id === e.id)) && (!office || e.office_id === office.id));
    const stats = compute(rep, people, rep.offices || B.offices, B.tz).sort((x, y) => String(x.e.name).localeCompare(String(y.e.name), 'ar'));
    return { B, rep, stats, from, to, emp, office };
  }
  const totals = (stats) => {
    const sum = (k) => stats.reduce((x, s) => x + s[k], 0);
    const wd = sum('workdays'), pr = stats.reduce((x, s) => x + Math.min(s.present, s.workdays), 0);
    return { rate: wd ? Math.round((pr / wd) * 100) : 0, worked: sum('worked'), lateMin: sum('lateMin'), late: sum('late'), absent: sum('absent'), excused: sum('excused'), open: sum('open'), early: sum('early') };
  };

  /* ── sheets ── */
  const dayName = (d, lang) => new Date(d + 'T12:00:00Z').toLocaleDateString(lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', { weekday: 'long', timeZone: 'UTC' });
  const ST = (lang, s) => (s ? L[lang][s] || s : '');
  function summarySheet(lang, stats, offs) {
    const T = L[lang];
    return { name: T.sh_summary, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_office, T.h_dept, T.c_workdays, T.c_present, T.c_late, T.c_late_t, T.c_early, T.c_absent, T.c_excused, T.c_open, T.c_hours, T.c_over, T.h_rate],
      rows: stats.map((s) => [s.e.code, nameOf(s.e, lang), officeName(offs, s.e.office_id, lang), s.e.department || '', s.workdays, s.present, s.late, hhmm(s.lateMin), s.early, s.absent, s.excused, s.open, hhmm(s.worked), hhmm(s.over), s.rate]) };
  }
  function dailySheet(lang, stats, offs, tz) {
    const T = L[lang];
    const rows = [];
    stats.forEach((s) => s.rows.forEach((r) => rows.push([s.e.code, nameOf(s.e, lang), officeName(offs, s.e.office_id, lang), r.date, dayName(r.date, lang), ST(lang, r.status), clock(r.in, tz), clock(r.out, tz),
      r.in ? hhmm(r.worked) : '', r.lateMin || '', r.earlyMin || '', r.note === 'edited' ? T.edited : r.note || ''])));
    rows.sort((a, b) => (a[3] === b[3] ? String(a[1]).localeCompare(String(b[1]), 'ar') : a[3] < b[3] ? -1 : 1));
    return { name: T.sh_daily, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_office, T.h_date, T.h_day, T.h_status, T.h_in, T.h_out, T.h_worked, T.h_late_min, T.h_early_min, T.h_note], rows };
  }
  function payrollSheet(lang, stats, offs) {
    const T = L[lang];
    return { name: T.sh_payroll, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_id, T.h_office, T.h_dept, T.h_job, T.c_workdays, T.c_present, T.h_absent_days, T.h_excused_days, T.h_late_h, T.h_early_h, T.h_hours_dec, T.h_over_h],
      rows: stats.map((s) => [s.e.code, nameOf(s.e, lang), s.e.national_id || '', officeName(offs, s.e.office_id, lang), s.e.department || '', s.e.job_title || '', s.workdays, s.present, s.absent, s.excused, dec(s.lateMin), dec(s.earlyMin), dec(s.worked), dec(s.over)]) };
  }
  function employeesSheet(lang, emps, offs) {
    const T = L[lang];
    return { name: T.sh_employees, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_name_en, T.h_id, T.h_phone, T.h_email, T.h_job, T.h_dept, T.h_office, T.h_start, T.h_end, T.h_active],
      rows: emps.map((e) => [e.code, e.name, e.name_en || '', e.national_id || '', e.phone || '', e.email || '', e.job_title || '', e.department || '', officeName(offs, e.office_id, lang), e.shift_start, e.shift_end, e.active ? T.yes : T.no]) };
  }
  const STATE_ORDER = ['absent', 'not_yet', 'in', 'left', 'mission', 'permission', 'excused', 'off', 'before', 'exempt'];
  const hoursOf = (e) => (e.attendance_mode === 'flexible' ? 'flexible (any time)' : e.attendance_mode === 'none' ? 'no check-in needed' : `${e.shift_start}–${e.shift_end}`);

  /* ── tools ── */
  const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
  const WR = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
  const S = (props, required = []) => ({ type: 'object', properties: props, required, additionalProperties: false });
  const PERIOD = { type: 'string', enum: ['today', 'yesterday', 'this_week', 'last_week', 'last_7_days', 'last_30_days', 'this_month', 'last_month', 'last_3_months', 'this_year'], description: 'A named period (default this_month). Or give from/to.' };
  const DATE = (d) => ({ type: 'string', description: d + ' (YYYY-MM-DD)' });
  const LANG = { type: 'string', enum: ['ar', 'en'], description: 'Language of the Excel headers and labels (default ar).' };
  const EMP = { type: 'string', description: 'Employee name (Arabic or English, partial is fine), employee number or ID number.' };
  const EMP_FIELDS = {
    name: { type: 'string', description: 'Arabic full name.' }, name_en: { type: 'string' }, national_id: { type: 'string', description: 'National ID / Iqama, 10 digits (the sign-in number).' },
    phone: { type: 'string' }, email: { type: 'string' }, job_title: { type: 'string' }, department: { type: 'string' }, code: { type: 'string', description: 'Employee number (auto when empty).' },
    office: { type: 'string', description: 'Office name, e.g. Jeddah / جدة or Makkah / مكة.' }, shift_start: { type: 'string', description: 'HH:MM' }, shift_end: { type: 'string', description: 'HH:MM' },
    active: { type: 'boolean' },
  };
  const TOOLS = [
    { level: 'read', name: 'attendance_today', title: 'Attendance today', annotations: { ...RO, title: 'Attendance today' },
      description: 'Live attendance from the company attendance system for today (or a given date): who is in the office, who left, who is late, absent, excused or off, check-in/out times and hours, plus pending excuses and refused check-ins. Use for "who came today?", "مين حضر اليوم؟", "who is late?".',
      inputSchema: S({ date: DATE('Optional day, default today'), office: { type: 'string', description: 'Optional office filter (Jeddah / Makkah…).' } }) },
    { level: 'read', name: 'attendance_employees', title: 'Employees', annotations: { ...RO, title: 'Employees' },
      description: 'List employees from the attendance system (employee number, name, job title, department, office, mobile, email, working hours, active). Filter by a search text, office or department. ID numbers only when include_ids=true. PINs are never shown.',
      inputSchema: S({ search: { type: 'string' }, office: { type: 'string' }, department: { type: 'string' }, include_inactive: { type: 'boolean' }, include_ids: { type: 'boolean' } }) },
    { level: 'read', name: 'attendance_report', title: 'Attendance report', annotations: { ...RO, title: 'Attendance report' },
      description: 'Attendance summary for a period, per employee: workdays, present, late count and late time, left early, absent, excused, missing check-outs, hours worked, overtime and attendance %. Same rules as the HR dashboard. For a file, use attendance_export.',
      inputSchema: S({ period: PERIOD, from: DATE('Start'), to: DATE('End'), employee: EMP, office: { type: 'string' } }) },
    { level: 'read', name: 'attendance_employee_log', title: 'Employee attendance log', annotations: { ...RO, title: 'Employee attendance log' },
      description: 'Day-by-day attendance of one employee for a period: status, check-in, check-out, hours, late and early minutes, HR notes.',
      inputSchema: S({ employee: EMP, period: PERIOD, from: DATE('Start'), to: DATE('End') }, ['employee']) },
    { level: 'read', name: 'attendance_excuses', title: 'Excuses', annotations: { ...RO, title: 'Excuses' },
      description: 'Sick notes and other excuses uploaded by employees (pending, approved or rejected), with dates and a link to the PDF.',
      inputSchema: S({ status: { type: 'string', enum: ['pending', 'approved', 'rejected', 'all'], description: 'Default pending.' }, employee: EMP, limit: { type: 'integer', minimum: 1, maximum: 100 } }) },
    { level: 'read', name: 'attendance_issues', title: 'Check-in problems', annotations: { ...RO, title: 'Check-in problems' },
      description: 'Recent refused check-ins (outside the office area or weak GPS) and phone problems (location or camera permission), newest first.',
      inputSchema: S({ limit: { type: 'integer', minimum: 1, maximum: 100 } }) },
    { level: 'read', name: 'attendance_export', title: 'Attendance → Excel', annotations: { ...RO, title: 'Attendance → Excel' },
      description: 'Create a real Excel (.xlsx) file from the attendance system and return a download link (valid 7 days). kind: report (summary + daily detail + all check-ins), payroll (payroll-ready hours and days), daily (day-by-day log), employees (staff list with ID numbers), today (today\'s attendance), excuses. Give the user the link.',
      inputSchema: S({ kind: { type: 'string', enum: ['report', 'payroll', 'daily', 'employees', 'today', 'excuses'] }, period: PERIOD, from: DATE('Start'), to: DATE('End'), date: DATE('For kind=today'),
        employee: EMP, office: { type: 'string' }, lang: LANG }, ['kind']) },
    { level: 'full', name: 'attendance_save_employee', title: 'Add / update an employee', annotations: { ...WR, title: 'Add / update an employee' },
      description: 'Add a new employee to the attendance system, or update an existing one (give `employee` to pick who). New employees need name and national_id; a PIN is created automatically and returned once so it can be shared with the employee privately. Set active=false to deactivate. Confirm the details with the user before saving.',
      inputSchema: S({ employee: { type: 'string', description: 'Existing employee to update (name, number or ID). Omit to add a new one.' }, ...EMP_FIELDS,
        pin: { type: 'string', description: 'Optional new 4–8 digit PIN.' } }) },
    { level: 'full', name: 'attendance_import_employees', title: 'Import employees', annotations: { ...WR, title: 'Import employees' },
      description: 'Import or update many employees at once (e.g. from an Excel sheet the user attached: read it, map its columns to these fields). Rows match existing employees by national ID; empty values change nothing. ALWAYS call first without confirm to get a preview, show it to the user, and call again with confirm=true only after they agree. New employees get automatic PINs (shown in the HR dashboard).',
      inputSchema: S({ rows: { type: 'array', maxItems: 500, items: { type: 'object', properties: { ...EMP_FIELDS, pin: { type: 'string' } }, additionalProperties: false } },
        confirm: { type: 'boolean', description: 'false/omitted = preview only; true = apply.' } }, ['rows']) },
    { level: 'full', name: 'attendance_review_excuse', title: 'Approve / reject an excuse', annotations: { ...WR, title: 'Approve / reject an excuse' },
      description: 'Approve or reject an employee\'s excuse (id from attendance_excuses), with an optional note. Approved excuses turn those absences into excused days.',
      inputSchema: S({ id: { type: 'string' }, decision: { type: 'string', enum: ['approved', 'rejected', 'pending'] }, note: { type: 'string' } }, ['id', 'decision']) },
    { level: 'full', name: 'attendance_fix_day', title: 'Correct a day', annotations: { ...WR, title: 'Correct a day' },
      description: 'HR correction of one employee\'s day: set the first check-in and (optionally) the last check-out in local time, e.g. a forgotten check-out. Replaces earlier HR corrections for that day. Confirm with the user first.',
      inputSchema: S({ employee: EMP, date: DATE('The day'), check_in: { type: 'string', description: 'HH:MM (24h, Saudi time)' }, check_out: { type: 'string', description: 'HH:MM, optional' }, note: { type: 'string' } }, ['employee', 'date', 'check_in']) },
  ];

  const ok = (text) => ({ content: [{ type: 'text', text }] });
  const pick = (a, keys) => Object.fromEntries(keys.filter((k) => a[k] !== undefined && a[k] !== null && a[k] !== '').map((k) => [k, a[k]]));
  function empPayload(a, offices) {
    const p = pick(a, ['name', 'name_en', 'national_id', 'phone', 'email', 'job_title', 'department', 'code', 'pin']);
    if (p.national_id) p.national_id = digits(p.national_id);
    if (p.pin) p.pin = digits(p.pin);
    for (const k of ['shift_start', 'shift_end']) if (a[k]) { const v = fixHm(a[k]); if (!v) throw new Fail('bad_time', 400, `${k} must be HH:MM.`); p[k] = v; }
    if (a.office) p.office_id = findOffice(offices, a.office).id;
    if (a.active !== undefined && a.active !== null && a.active !== '') {
      const v = String(a.active).trim().toLowerCase();
      p.active = !['false', '0', 'no', 'لا', 'غير نشط', 'inactive'].includes(v);
    }
    return p;
  }

  async function call(env, b, name, a, log) {
    a = a || {};
    const lang = a.lang === 'en' ? 'en' : 'ar';
    switch (name) {
      case 'attendance_today': {
        const B = await base(env);
        const date = validDate(a.date) ? a.date : localDate(B.tz);
        const [ov, exc] = await Promise.all([att(env, 'admin_overview', { p_date: date }), att(env, 'admin_excuses', { p_status: 'pending', p_limit: 1 })]);
        const office = a.office ? findOffice(B.offices, a.office) : null;
        const rows = ov.rows.filter((r) => !office || r.office_id === office.id || r.at_office === office.id);
        const c = (st) => rows.filter((r) => r.state === st).length;
        const late = rows.filter((r) => r.status === 'late').length;
        rows.sort((x, y) => STATE_ORDER.indexOf(x.state) - STATE_ORDER.indexOf(y.state) || String(x.name).localeCompare(String(y.name), 'ar'));
        const line = `Employees: ${rows.length} · In office now: ${c('in')} · Left: ${c('left')} · Late arrivals: ${late} · Absent: ${c('absent')} · Not started yet: ${c('not_yet')} · Excused: ${c('excused')} · Day off: ${c('off')}${c('exempt') ? ` · No check-in needed: ${c('exempt')}` : ''}`;
        return ok(`# Attendance ${date === ov.today ? 'today' : ''} ${date} (${dayName(date, 'en')}, ${B.tz})${office ? ` — ${office.name}` : ''}\n${line}\nPending excuses: ${exc.pending || 0} · Refused check-in attempts that day: ${ov.rejects_today || 0}\n\n` +
          table(['No.', 'Name', 'State', 'Status', 'In', 'Out', 'Worked', 'Office', 'Schedule'], rows.map((r) => [r.code, r.name + (r.name_en ? ` (${r.name_en})` : ''), r.state, r.status || '', clock(r.check_in, B.tz), r.last_in ? '' : clock(r.check_out, B.tz),
            r.check_in ? hhmm(r.worked_minutes) : '', officeName(B.offices, r.at_office || r.office_id, 'en'), r.sched ? `${r.sched.start}–${r.sched.end}` : r.attendance_mode && r.attendance_mode !== 'normal' ? hoursOf(r) : 'off'])));
      }
      case 'attendance_employees': {
        const B = await base(env);
        let list = B.employees.filter((e) => a.include_inactive || e.active);
        if (a.office) { const o = findOffice(B.offices, a.office); list = list.filter((e) => e.office_id === o.id); }
        if (a.department) { const q = norm(a.department); list = list.filter((e) => norm(e.department).includes(q)); }
        if (a.search) { const ws = norm(a.search).split(' ').filter(Boolean); list = list.filter((e) => { const h = norm([e.name, e.name_en, e.code, e.job_title, e.department, e.phone, e.email, e.national_id].join(' ')); return ws.every((w) => h.includes(w)); }); }
        list.sort((x, y) => String(x.name).localeCompare(String(y.name), 'ar'));
        const cols = ['No.', 'Name', 'English name', ...(a.include_ids ? ['ID number'] : []), 'Job title', 'Department', 'Office', 'Mobile', 'Email', 'Hours', 'Active'];
        return ok(`${list.length} employee${list.length === 1 ? '' : 's'} (offices: ${B.offices.map((o) => `${o.name}${o.name_en ? ' / ' + o.name_en : ''}`).join(', ') || 'none'})\n\n` +
          table(cols, list.map((e) => [e.code, e.name, e.name_en || '', ...(a.include_ids ? [e.national_id || ''] : []), e.job_title || '', e.department || '', officeName(B.offices, e.office_id, 'en'), e.phone || '', e.email || '', hoursOf(e), e.active ? 'yes' : 'no'])));
      }
      case 'attendance_report': {
        const { stats, from, to, emp, office, rep, B } = await reportData(env, a);
        const tt = totals(stats);
        return ok(`# Attendance report ${from} → ${to}${emp ? ` — ${emp.name}` : ''}${office ? ` — ${office.name}` : ''}\n(today is ${rep.today}; grace ${rep.grace_minutes} min; ${B.tz})\n` +
          `Attendance rate ${tt.rate}% · Hours worked ${hhmm(tt.worked)} · Late ${tt.late} times (${hhmm(tt.lateMin)}) · Absent ${tt.absent} days · Excused ${tt.excused} days · Missing check-outs ${tt.open}\n\n` +
          table(['No.', 'Name', 'Office', 'Workdays', 'Present', 'Late', 'Late time', 'Left early', 'Absent', 'Excused', 'No check-out', 'Hours', 'Overtime', 'Rate %'],
            stats.map((s) => [s.e.code, s.e.name, officeName(B.offices, s.e.office_id, 'en'), s.workdays, s.present, s.late, hhmm(s.lateMin), s.early, s.absent, s.excused, s.open, hhmm(s.worked), hhmm(s.over), s.rate])) +
          '\n\nFor an Excel file call attendance_export (kind report or payroll).');
      }
      case 'attendance_employee_log': {
        const { stats, from, to, B } = await reportData(env, { ...a, employee: a.employee });
        const st = stats[0];
        if (!st) return ok('No data for that employee in this period.');
        return ok(`# ${st.e.name}${st.e.name_en ? ` (${st.e.name_en})` : ''} — no. ${st.e.code} · ${from} → ${to}\nPresent ${st.present} · Late ${st.late} (${hhmm(st.lateMin)}) · Absent ${st.absent} · Excused ${st.excused} · Hours ${hhmm(st.worked)} · Rate ${st.rate}%\n\n` +
          table(['Date', 'Day', 'Status', 'In', 'Out', 'Worked', 'Late min', 'Early min', 'Note'], st.rows.map((r) => [r.date, dayName(r.date, 'en'), r.status, clock(r.in, B.tz), clock(r.out, B.tz), r.in ? hhmm(r.worked) : '', r.lateMin || '', r.earlyMin || '', r.note === 'edited' ? 'corrected by HR' : r.note || ''])));
      }
      case 'attendance_excuses': {
        const args = { p_limit: Math.min(Number(a.limit) || 30, 100) };
        if (a.status !== 'all') args.p_status = a.status || 'pending';
        if (a.employee) { const B = await base(env); args.p_employee = findEmployee(B.employees, a.employee).id; }
        const r = await att(env, 'admin_excuses', args);
        if (!r.items.length) return ok(`No ${a.status === 'all' ? '' : (a.status || 'pending') + ' '}excuses. (Pending in total: ${r.pending})`);
        return ok(`${r.items.length} excuse${r.items.length === 1 ? '' : 's'} (pending in total: ${r.pending}). PDF links are valid for 1 hour.\n\n` +
          table(['Id', 'Employee', 'Type', 'From', 'To', 'Status', 'Uploaded', 'Note', 'PDF'], r.items.map((x) => [x.id, x.name, x.kind, x.date_from, x.date_to, x.status, (x.created_at || '').slice(0, 10), [x.note, x.review_note].filter(Boolean).join(' — '), x.url || ''])));
      }
      case 'attendance_issues': {
        const r = await att(env, 'admin_issues');
        const lim = Math.min(Number(a.limit) || 25, 100);
        return ok(`## Refused check-ins\n${table(['When', 'Employee', 'Reason', 'Distance (m)', 'Office', 'Device'], r.rejects.slice(0, lim).map((x) => [x.at.slice(0, 16).replace('T', ' ') + 'Z', x.name || '', x.reason, x.distance ?? '', x.office_name || '', x.device || '']))}\n\n` +
          `## Phone problems\n${table(['When', 'Employee', 'Kind', 'Code', 'Message', 'Device'], r.logs.slice(0, lim).map((x) => [x.at.slice(0, 16).replace('T', ' ') + 'Z', x.name || '', x.kind, x.code || '', x.message || '', x.device || '']))}`);
      }
      case 'attendance_export': {
        const T = L[lang];
        const kind = a.kind;
        let sheets, fileLabel, range = '';
        if (kind === 'employees') {
          const B = await base(env);
          let list = B.employees.filter((e) => e.active || a.include_inactive);
          if (a.office) { const o = findOffice(B.offices, a.office); list = list.filter((e) => e.office_id === o.id); }
          list.sort((x, y) => String(x.name).localeCompare(String(y.name), 'ar'));
          sheets = [employeesSheet(lang, list, B.offices)];
          fileLabel = T.f_employees;
        } else if (kind === 'today') {
          const B = await base(env);
          const date = validDate(a.date) ? a.date : localDate(B.tz);
          const ov = await att(env, 'admin_overview', { p_date: date });
          const office = a.office ? findOffice(B.offices, a.office) : null;
          const rows = ov.rows.filter((r) => !office || r.office_id === office.id || r.at_office === office.id)
            .sort((x, y) => STATE_ORDER.indexOf(x.state) - STATE_ORDER.indexOf(y.state) || String(x.name).localeCompare(String(y.name), 'ar'));
          sheets = [{ name: T.sh_today, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_office, T.h_status, T.c_late, T.h_in, T.h_out, T.h_worked, T.h_start, T.h_end],
            rows: rows.map((r) => [r.code, nameOf(r, lang), officeName(B.offices, r.at_office || r.office_id, lang), ST(lang, r.state), r.status === 'late' ? T.yes : '', clock(r.check_in, B.tz), r.last_in ? '' : clock(r.check_out, B.tz),
              r.check_in ? hhmm(r.worked_minutes) : '', r.sched ? r.sched.start : '', r.sched ? r.sched.end : '']) }];
          fileLabel = T.f_today; range = date;
        } else if (kind === 'excuses') {
          const args = { p_limit: 100 };
          if (a.status && a.status !== 'all') args.p_status = a.status;
          const r = await att(env, 'admin_excuses', args);
          sheets = [{ name: T.sh_excuses, rtl: lang !== 'en', headers: [T.h_name, T.h_kind, T.h_from, T.h_to, T.h_status, T.h_submitted, T.h_note, T.h_pdf],
            rows: r.items.map((x) => [nameOf(x, lang), T[x.kind] || x.kind, x.date_from, x.date_to, T[x.status] || x.status, (x.created_at || '').slice(0, 10), [x.note, x.review_note].filter(Boolean).join(' — '), x.url ? { text: T.open_pdf, url: x.url } : '']) }];
          fileLabel = T.f_excuses;
        } else if (['report', 'payroll', 'daily'].includes(kind)) {
          const { stats, from, to, rep, B, emp } = await reportData(env, { ...a, punches: kind === 'report' });
          const offs = rep.offices || B.offices;
          range = `${from}_${to}`;
          if (kind === 'payroll') { sheets = [payrollSheet(lang, stats, offs)]; fileLabel = T.f_payroll; }
          else if (kind === 'daily') { sheets = [dailySheet(lang, stats, offs, B.tz)]; fileLabel = emp ? `${T.f_daily} - ${nameOf(emp, lang)}` : T.f_daily; }
          else {
            const byId = new Map(B.employees.map((e) => [e.id, e]));
            const punches = { name: T.sh_punches, rtl: lang !== 'en', headers: [T.h_code, T.h_name, T.h_date, T.h_type, T.h_time, T.h_office, T.h_dist, T.h_source],
              rows: (rep.punches || []).map((p) => { const e = byId.get(p.employee_id) || {}; return [e.code || '', nameOf(e, lang), p.work_date, p.type === 'in' ? T.in_word : T.out_word, clock(p.at, B.tz), officeName(offs, p.office_id, lang), p.distance == null ? '' : p.distance, p.source === 'hr' ? T.hr : T.app]; }) };
            sheets = [summarySheet(lang, stats, offs), dailySheet(lang, stats, offs, B.tz), punches];
            fileLabel = emp ? `${T.f_report} - ${nameOf(emp, lang)}` : T.f_report;
          }
        } else throw new Fail('bad_kind', 400, 'kind must be report, payroll, daily, employees, today or excuses.');
        const bytes = await buildXlsx(sheets);
        const fname = `${T.company} - ${fileLabel}${range ? ' ' + range : ''}.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
        const url = await H.saveFile(env, b, fname, bytes);
        const rowsN = sheets.reduce((n, s) => n + s.rows.length, 0);
        return ok(`Excel file ready ✓ — ${fname}\n${sheets.map((s) => `• ${s.name}: ${s.rows.length} rows`).join('\n')}\nDownload (valid 7 days): ${url}\n\nGive the user this link as a clickable link.${rowsN ? '' : ' (The file has no data rows for this selection.)'}`);
      }
      case 'attendance_save_employee': {
        const B = await base(env);
        const p = empPayload(a, B.offices);
        let cur = null;
        if (a.employee) { cur = findEmployee(B.employees, a.employee); p.id = cur.id; }
        else if (p.national_id) { const same = B.employees.find((e) => e.national_id === p.national_id); if (same) { cur = same; p.id = same.id; } }
        if (!cur) {
          if (!p.name || !p.national_id) throw new Fail('missing_fields', 400, 'A new employee needs at least name and national_id (10 digits).');
          if (!p.pin) p.pin = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
        }
        const r = await att(env, 'admin_save_employee', { p });
        await log(`attendance: ${cur ? 'updated' : 'added'} employee ${r.name} (no. ${r.code})`);
        const lines = [`${cur ? 'Employee updated ✓' : 'Employee added ✓'} — ${r.name}${r.name_en ? ` (${r.name_en})` : ''}, no. ${r.code}`,
          `Office: ${officeName(B.offices, r.office_id, 'en') || 'any'} · Hours ${r.shift_start}–${r.shift_end} · Active: ${r.active ? 'yes' : 'no'}`,
          [r.job_title, r.department, r.phone, r.email].filter(Boolean).join(' · ')];
        if (!cur || p.pin) lines.push(`Sign-in for the attendance app: ID ${r.national_id} + PIN ${r.pin}. Tell the user to share the PIN with the employee privately; don't repeat it elsewhere.`);
        return ok(lines.filter(Boolean).join('\n'));
      }
      case 'attendance_import_employees': {
        const B = await base(env);
        const rows = Array.isArray(a.rows) ? a.rows.slice(0, 500) : [];
        if (!rows.length) throw new Fail('rows_required', 400, 'No rows to import.');
        const seen = new Set();
        const plan = rows.map((row, i) => {
          try {
            const p = empPayload(row || {}, B.offices);
            const nid = p.national_id;
            if (!nid && !p.name) throw new Fail('missing_fields', 400, 'empty row');
            if (nid && !/^\d{10}$/.test(nid)) throw new Fail('bad_national_id', 400, ERR.bad_national_id);
            if (nid && seen.has(nid)) throw new Fail('duplicate', 400, 'same ID number twice in the list');
            if (nid) seen.add(nid);
            const cur = nid ? B.employees.find((e) => e.national_id === nid) : null;
            if (!cur && (!p.name || !nid)) throw new Fail('missing_fields', 400, 'new employees need name and national ID');
            if (p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) throw new Fail('bad_email', 400, ERR.bad_email);
            const changes = cur ? Object.keys(p).filter((k) => k !== 'pin' && String(p[k]) !== String(k === 'active' ? !!cur.active : cur[k] ?? '')) : Object.keys(p);
            return { i, p, cur, action: cur ? (changes.length ? 'update' : 'no change') : 'create', changes };
          } catch (e) { return { i, error: e.detail || e.message, p: row || {} }; }
        });
        const count = (x) => plan.filter((r) => r.action === x).length;
        const errors = plan.filter((r) => r.error);
        const summary = `${count('create')} new · ${count('update')} updated · ${count('no change')} unchanged · ${errors.length} with errors (of ${plan.length} rows)`;
        if (!a.confirm) {
          return ok(`PREVIEW — nothing has been changed yet.\n${summary}\n\n` +
            table(['Row', 'Action', 'Name', 'ID number', 'Office', 'Changes / error'], plan.map((r) => [r.i + 1, r.error ? 'ERROR' : r.action, r.p.name || (r.cur && r.cur.name) || '', r.p.national_id || '', r.p.office_id ? officeName(B.offices, r.p.office_id, 'en') : (r.p.office || ''),
              r.error || (r.action === 'update' ? r.changes.join(', ') : '')])) +
            `\n\nShow this preview to the user. If they agree, call attendance_import_employees again with the same rows and confirm=true${errors.length ? ' (rows with errors will be skipped unless fixed)' : ''}.`);
        }
        const todo = plan.filter((r) => !r.error && r.action !== 'no change');
        const results = [];
        for (let k = 0; k < todo.length; k += 60) {
          const chunk = todo.slice(k, k + 60);
          const r = await att(env, 'admin_import_employees', { p_rows: chunk.map((x) => x.p) });
          r.results.forEach((res, j) => results.push({ row: chunk[j], res }));
        }
        const done = results.filter((x) => x.res.ok);
        const failed = results.filter((x) => !x.res.ok);
        await log(`attendance: imported employees (${done.filter((x) => x.res.action === 'created').length} new, ${done.filter((x) => x.res.action === 'updated').length} updated)`);
        return ok(`Import done ✓ — ${done.filter((x) => x.res.action === 'created').length} new, ${done.filter((x) => x.res.action === 'updated').length} updated, ${failed.length + errors.length} not imported.\n` +
          (failed.length || errors.length ? table(['Row', 'Name', 'Problem'], [...errors.map((r) => [r.i + 1, r.p.name || '', r.error]), ...failed.map((x) => [x.row.i + 1, x.row.p.name || '', ERR[x.res.error] || x.res.error])]) + '\n' : '') +
          'New employees received automatic PINs: HR can see and share them in the HR dashboard → Employees.');
      }
      case 'attendance_review_excuse': {
        await att(env, 'admin_review_excuse', { p_id: String(a.id || ''), p_status: a.decision, p_note: a.note || null });
        await log(`attendance: excuse ${a.id} → ${a.decision}`);
        return ok(`Excuse ${a.decision === 'approved' ? 'approved ✓' : a.decision === 'rejected' ? 'rejected' : 'set back to pending'}${a.note ? ` (note: ${a.note})` : ''}.`);
      }
      case 'attendance_fix_day': {
        const B = await base(env);
        const e = findEmployee(B.employees, a.employee);
        if (!validDate(a.date)) throw new Fail('bad_date', 400, 'date must be YYYY-MM-DD.');
        const pin = fixHm(a.check_in), pout = a.check_out ? fixHm(a.check_out) : '';
        if (!pin || (a.check_out && !pout)) throw new Fail('bad_time', 400, ERR.bad_time);
        await att(env, 'admin_fix_day', { p_employee: e.id, p_date: a.date, p_in: pin, p_out: pout || '', p_note: a.note || 'Corrected via Claude' });
        await log(`attendance: corrected ${e.name} on ${a.date} (${pin}–${pout || '…'})`);
        return ok(`Day corrected ✓ — ${e.name}, ${a.date}: in ${pin}${pout ? `, out ${pout}` : ', no check-out'}.`);
      }
      default: throw new Fail('unknown_tool', 400, `Unknown tool ${name}`);
    }
  }

  const LEVEL = { off: 0, read: 1, full: 2 };
  return {
    tools: (level) => TOOLS.filter((t) => (LEVEL[level] || 0) >= LEVEL[t.level]).map(({ level: _l, ...t }) => t),
    has: (name) => TOOLS.some((t) => t.name === name),
    allowed: (name, level) => { const t = TOOLS.find((x) => x.name === name); return !!t && (LEVEL[level] || 0) >= LEVEL[t.level]; },
    call,
    _internal: { compute, period, findEmployee, fixHm, schedFor },
  };
}
