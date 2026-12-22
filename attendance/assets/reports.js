/* Uslub Al-Umran · HR reports: period summary, payroll, Excel export/import, employee history, print. */
(function () {
  const U = window.U, I = window.I18N, t = I.t, esc = U.esc, A = window.UslAdmin, X = window.UslXlsx;
  const $ = A.$, $$ = A.$$;
  const xdl = (n, sh) => X.download(n, sh.map((s) => ({ ...s, rtl: I.lang !== 'en' })));

  I.add({
    rp_title: ['التقارير', 'Reports'], rp_sub: ['ملخص الحضور والتأخير والغياب لأي فترة، جاهز للرواتب', 'Attendance, lateness and absence for any period, payroll-ready'],
    p_this: ['هذا الشهر', 'This month'], p_last: ['الشهر الماضي', 'Last month'], p_3m: ['آخر 3 أشهر', 'Last 3 months'], p_year: ['هذه السنة', 'This year'], p_custom: ['فترة مخصصة', 'Custom'],
    rk_rate: ['نسبة الحضور', 'Attendance rate'], rk_late: ['ساعات التأخير', 'Late hours'], rk_absent: ['أيام الغياب', 'Absent days'], rk_excused: ['أيام إجازة / عذر', 'Leave / excused days'], rk_hours: ['ساعات العمل', 'Hours worked'],
    c_workdays: ['أيام العمل', 'Workdays'], c_present: ['حضور', 'Present'], c_late: ['تأخير', 'Late'], c_late_t: ['مدة التأخير', 'Late time'], c_early: ['خروج مبكر', 'Left early'],
    c_absent: ['غياب', 'Absent'], c_excused: ['بعذر', 'Excused'], c_leave: ['إجازة', 'Leave'], h_shift: ['الدوام', 'Shift'], h_leave_days: ['أيام الإجازة', 'Leave days'], c_open: ['بلا انصراف', 'No check-out'], c_hours: ['الساعات', 'Hours'], c_over: ['إضافي', 'Overtime'],
    x_report: ['تقرير Excel', 'Excel report'], x_payroll: ['ملف الرواتب', 'Payroll file'], x_print: ['طباعة', 'Print'],
    sh_summary: ['الملخص', 'Summary'], sh_daily: ['التفاصيل اليومية', 'Daily detail'], sh_punches: ['كل البصمات', 'All check-ins'], sh_payroll: ['الرواتب', 'Payroll'],
    h_code: ['الرقم الوظيفي', 'Emp. no.'], h_name: ['الاسم', 'Name'], h_id: ['رقم الهوية', 'ID number'], h_dept: ['القسم', 'Department'], h_job: ['المسمى', 'Job title'],
    h_date: ['التاريخ', 'Date'], h_day: ['اليوم', 'Day'], h_status: ['الحالة', 'Status'], h_in: ['الحضور', 'Check-in'], h_out: ['الانصراف', 'Check-out'],
    h_worked: ['مدة العمل', 'Worked'], h_late_min: ['دقائق التأخير', 'Late (min)'], h_early_min: ['دقائق الخروج المبكر', 'Early leave (min)'], h_note: ['ملاحظة', 'Note'],
    h_type: ['النوع', 'Type'], h_time: ['الوقت', 'Time'], h_dist: ['المسافة من المكتب (م)', 'Distance from office (m)'], h_source: ['المصدر', 'Source'],
    h_late_h: ['ساعات التأخير', 'Late hours'], h_early_h: ['ساعات الخروج المبكر', 'Early-leave hours'], h_over_h: ['ساعات إضافية', 'Overtime hours'], h_hours_dec: ['ساعات العمل', 'Hours worked'],
    h_absent_days: ['أيام الغياب بدون عذر', 'Unexcused absent days'], h_excused_days: ['أيام الغياب بعذر', 'Excused days'], h_rate: ['نسبة الحضور %', 'Attendance %'],
    hist_title: ['سجل الحضور', 'Attendance history'], hist_export: ['تصدير Excel', 'Export Excel'],
    print_title: ['تقرير الحضور والانصراف', 'Attendance report'], print_period: ['الفترة', 'Period'], print_by: ['أُعدّ بتاريخ', 'Prepared on'],
    sig_hr: ['مدير الموارد البشرية', 'HR Manager'], sig_gm: ['المدير العام', 'General Manager'],
    no_data: ['لا توجد بيانات', 'No data'], src_app: ['التطبيق', 'App'], src_hr: ['الموارد البشرية', 'HR'],
    // import
    im_title: ['استيراد الموظفين من Excel', 'Import employees from Excel'],
    im_1: ['حمّل القالب واملأه: سطر لكل موظف.', 'Download the template and fill one row per employee.'],
    im_2: ['الأعمدة المطلوبة: الاسم ورقم الهوية. إذا تُرك الرمز السري فارغاً يُنشأ تلقائياً.', 'Required: name and ID number. A PIN is generated when left empty.'],
    im_3: ['الموظف الموجود (نفس رقم الهوية) تُحدَّث بياناته، والخلايا الفارغة لا تغيّر شيئاً.', 'Existing employees (same ID) are updated; empty cells change nothing.'],
    im_tpl: ['تحميل القالب', 'Download template'], im_pick: ['اختيار ملف Excel', 'Choose Excel file'], im_rows: ['{n} صف جاهز للاستيراد', '{n} rows ready to import'],
    im_go: ['استيراد', 'Import'], im_done: ['تم: {c} جديد، {u} محدّث، {f} أخطاء', 'Done: {c} new, {u} updated, {f} errors'], im_row: ['صف {n}', 'Row {n}'],
    im_nocols: ['لم نجد أعمدة الاسم ورقم الهوية في الملف', 'Could not find the name and ID columns in the file'],
  });

  const S = () => A.state;
  const tz = () => S().tz;
  const settings = () => S().list.settings;
  const spanMin = (x) => ((U.hmToMin(x.end) - U.hmToMin(x.start)) + 1440) % 1440 || 1440;
  const offName = (id) => U.officeName((S().list.offices || []).find((o) => o.id === id)) || '';
  const hhmm = (m) => { m = Math.max(0, Math.round(m)); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const dec = (m) => Math.round((Math.max(0, m) / 60) * 100) / 100;
  const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz() }) : '');
  const dayName = (d) => new Date(d + 'T12:00:00Z').toLocaleDateString(I.locale, { weekday: 'long', timeZone: 'UTC' });
  const empName = (e) => U.displayName(e);

  function presets() {
    const today = U.todayISO(tz()), y = Number(today.slice(0, 4)), m = Number(today.slice(5, 7));
    const ym = (yy, mm) => { const d = new Date(Date.UTC(yy, mm - 1, 1)); return d.toISOString().slice(0, 7); };
    const last = (s) => { const [yy, mm] = s.split('-').map(Number); return `${s}-${String(new Date(Date.UTC(yy, mm, 0)).getUTCDate()).padStart(2, '0')}`; };
    const lm = ym(y, m - 1);
    return { this: [today.slice(0, 8) + '01', today], last: [lm + '-01', last(lm)], '3m': [ym(y, m - 2) + '-01', today], year: [`${y}-01-01`, today] };
  }

  /* ── the calculation: one row per employee per day ── */
  function compute(data, emps) {
    const s = { weekend: data.weekend_days || settings().weekend_days, grace: data.grace_minutes, today: data.today };
    const nowMin = U.localMinutes(new Date().toISOString(), tz());
    const att = new Map(data.days.map((d) => [d.employee_id + '|' + d.work_date, d]));
    const exc = data.excuses || [];
    const days = [];
    for (let d = data.from; d <= data.to && d <= s.today; d = U.addDays(d, 1)) days.push(d);
    const offs = data.offices || [];
    const hols = data.holidays || [], leaves = data.leaves || [];
    return emps.map((e) => {
      const hired = (e.created_at || '').slice(0, 10);
      const off = offs.find((o) => o.id === e.office_id) || null;
      const st = { e, workdays: 0, present: 0, late: 0, lateMin: 0, early: 0, earlyMin: 0, absent: 0, excused: 0, leave: 0, holiday: 0, open: 0, worked: 0, over: 0, rows: [] };
      for (const d of days) {
        const r = att.get(e.id + '|' + d);
        const base = U.schedFor(e, off, { weekend_days: s.weekend }, d);
        const hol = hols.find((h) => h.date_from <= d && h.date_to >= d && (!h.office_id || h.office_id === e.office_id));
        const lv = leaves.find((l) => l.employee_id === e.id && l.date_from <= d && l.date_to >= d);
        // the shift actually picked that day (flexible shifts), else the default
        // checked in without set hours (flexible hours): the time worked counts, never late, early or overtime
        const free = !!r && !r.shift_start && (!!base || e.attendance_mode !== 'normal');
        const sched = r && r.shift_start ? { start: r.shift_start, end: r.shift_end } : free ? null : base;
        const lastStartMin = Math.max(U.hmToMin(base ? base.start : '00:00'), ...((off && !e.custom_hours && off.shifts) || []).map((x) => U.hmToMin(x[0])));
        const weekend = !base || !!hol;
        const excused = exc.some((x) => x.employee_id === e.id && x.date_from <= d && x.date_to >= d);
        const row = { date: d, status: '', in: r && r.check_in, out: r && !r.last_in ? r.check_out : null, worked: 0, lateMin: 0, earlyMin: 0,
          shift: r && r.shift_start ? `${r.shift_start}–${r.shift_end}` : '', note: r ? r.note || (r.edited ? t('edited_by_hr') : '') : hol ? (I.lang === 'en' && hol.name_en ? hol.name_en : hol.name) : lv ? t('lv_' + lv.kind) : '' };
        if (r && r.check_in) {
          if (!weekend) st.workdays++;
          st.present++;
          row.worked = Number(r.worked_minutes || 0) + (r.last_in && d === s.today ? Math.max(0, (Date.now() - Date.parse(r.last_in)) / 60000) : 0);
          row.status = r.status;
          if (r.status === 'late' && sched) { row.lateMin = Math.max(0, U.localMinutes(r.check_in, tz()) - U.hmToMin(sched.start)); st.late++; st.lateMin += row.lateMin; }
          if (r.last_in && d < s.today) { row.status = 'open'; st.open++; }
          if (row.out && sched) {
            const om = U.localMinutes(row.out, tz()), endM = U.hmToMin(sched.end);
            if (om < endM && om > U.hmToMin(sched.start)) { row.earlyMin = endM - om; st.early++; st.earlyMin += row.earlyMin; }
          }
          st.worked += row.worked;
          st.over += free ? 0 : sched ? Math.max(0, row.worked - spanMin(sched)) : row.worked; // work on a day off counts as overtime
        } else if (hol && base) { row.status = 'holiday'; st.holiday++; }
        else if (weekend) row.status = 'off';
        else if (d < hired) row.status = '';
        else if (lv) { row.status = 'leave'; st.leave++; st.workdays++; }
        else if (excused) { row.status = 'excused'; st.excused++; st.workdays++; }
        else if (U.exemptOn(e, d)) row.status = '';   // no check-in needed: not a workday, not an absence
        else if (d === s.today && (e.attendance_mode === 'flexible' || nowMin < lastStartMin + Number(s.grace || 0))) row.status = 'not_yet';
        else { row.status = 'absent'; st.absent++; st.workdays++; }
        if (row.status) st.rows.push(row);
      }
      const expected = st.workdays - st.leave - st.excused;   // leave and approved excuses are not held against attendance
      st.rate = expected > 0 ? Math.min(100, Math.round((Math.min(st.present, expected) / expected) * 100)) : e.attendance_mode === 'none' ? '' : 0;
      return st;
    });
  }

  const modeWord = (e) => (e.attendance_mode === 'flexible' ? t('st_flexible') : e.attendance_mode === 'none' ? t('st_exempt') : '');
  let cur = null; // { from, to, preset, emp, data, stats }
  function render(v) {
    if (!cur) { const p = presets().this; cur = { from: p[0], to: p[1], preset: 'this', emp: '', office: '' }; }
    const offs = S().list.offices || [];
    const emps = S().list.employees.slice().sort((a, b) => empName(a).localeCompare(empName(b), I.lang));
    const today = U.todayISO(tz());
    v.innerHTML = A.head('Reports', t('rp_title'), esc(t('rp_sub')),
      `<button class="btn ghost sm" id="xPrint">${U.ICONS.printer}${esc(t('x_print'))}</button><button class="btn ghost sm" id="xPay">${U.ICONS.excel}${esc(t('x_payroll'))}</button>
       <button class="btn gold sm" id="xRep">${U.ICONS.download}${esc(t('x_report'))}</button>`)
      + `<section class="card" style="margin-bottom:14px"><div class="chips" style="margin-bottom:12px">${['this', 'last', '3m', 'year', 'custom'].map((p) => `<button class="chip ${cur.preset === p ? 'on' : ''}" data-p="${p}">${esc(t('p_' + p))}</button>`).join('')}</div>
        <div class="toolbar" style="margin:0"><label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_from'))}</span><input class="input num" type="date" id="pFrom" value="${cur.from}" max="${today}"></label>
        <label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_to'))}</span><input class="input num" type="date" id="pTo" value="${cur.to}" max="${today}"></label>
        <label class="field" style="margin:0;flex:1;min-width:200px"><span>${esc(t('rec_emp'))}</span><select class="input" id="pEmp"><option value="">${esc(t('all_emps'))}</option>
        ${emps.map((e) => `<option value="${e.id}" ${cur.emp === e.id ? 'selected' : ''}>${esc(empName(e))}</option>`).join('')}</select></label>
        ${offs.length > 1 ? `<label class="field" style="margin:0;min-width:170px"><span>${esc(t('col_office'))}</span><select class="input" id="pOff"><option value="">${esc(t('all_offices'))}</option>
          ${offs.map((o) => `<option value="${o.id}" ${cur.office === o.id ? 'selected' : ''}>${esc(U.officeName(o))}</option>`).join('')}</select></label>` : ''}</div></section>
      <div id="pBody">${A.skeleton()}</div>`;
    $$('.chip[data-p]').forEach((b) => { b.onclick = () => {
      cur.preset = b.dataset.p;
      if (cur.preset !== 'custom') { const p = presets()[cur.preset]; cur.from = p[0]; cur.to = p[1]; }
      cur.data = null; render(v);
    }; });
    const onRange = () => { cur.from = $('#pFrom').value; cur.to = $('#pTo').value; cur.preset = 'custom'; cur.data = null; render(v); };
    $('#pFrom').onchange = onRange; $('#pTo').onchange = onRange;
    $('#pEmp').onchange = () => { cur.emp = $('#pEmp').value; draw(); };
    const po = $('#pOff'); if (po) po.onchange = () => { cur.office = po.value; draw(); };
    $('#xRep').onclick = (ev) => exportReport(ev.currentTarget);
    $('#xPay').onclick = (ev) => exportPayroll(ev.currentTarget);
    $('#xPrint').onclick = () => printReport();
    load();
  }
  async function load() {
    try {
      if (!cur.data) cur.data = await A.call('admin_report', { p_from: cur.from, p_to: cur.to });
    } catch (e) { $('#pBody').innerHTML = `<div class="card empty">${esc(U.errorText(e))}</div>`; return; }
    if (S().view === 'reports') draw();
  }
  function people() {
    return S().list.employees.filter((e) => (cur.emp ? e.id === cur.emp : e.active || cur.data.days.some((d) => d.employee_id === e.id)) && (!cur.office || e.office_id === cur.office));
  }
  function draw() {
    const stats = compute(cur.data, people()).sort((a, b) => empName(a.e).localeCompare(empName(b.e), I.lang));
    cur.stats = stats;
    const sum = (k) => stats.reduce((x, s) => x + s[k], 0);
    const wd = stats.reduce((x, s) => x + s.workdays - s.leave - s.excused, 0), pr = stats.reduce((x, s) => x + Math.min(s.present, s.workdays - s.leave - s.excused), 0);
    const tile = (k, v, cls) => `<div class="kpi ${cls}" style="cursor:default"><div class="k"><i></i>${esc(t(k))}</div><div class="v num">${v}</div></div>`;
    $('#pBody').innerHTML = `<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
        ${tile('rk_rate', (wd ? Math.round((pr / wd) * 100) : 0) + '<small>%</small>', 'ok')}${tile('rk_hours', esc(hhmm(sum('worked'))), '')}
        ${tile('rk_late', esc(hhmm(sum('lateMin'))), 'warn')}${tile('rk_absent', U.n(sum('absent')), 'bad')}${tile('rk_excused', U.n(sum('excused') + sum('leave')), 'info')}</div>
      <section class="card" style="margin-top:14px">${stats.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${esc(t('col_emp'))}</th>
        ${['c_workdays', 'c_present', 'c_late', 'c_late_t', 'c_early', 'c_absent', 'c_leave', 'c_excused', 'c_open', 'c_hours', 'c_over'].map((k) => `<th class="r">${esc(t(k))}</th>`).join('')}</tr></thead>
        <tbody>${stats.map((s) => `<tr class="tap" data-h="${s.e.id}"><td><div class="name">${A.avatar(s.e)}<div><b>${esc(empName(s.e))}</b><small>${esc([offName(s.e.office_id), s.e.department, modeWord(s.e)].filter(Boolean).join(' · '))}</small></div></div></td>
          <td class="r num">${U.n(s.workdays)}</td><td class="r num">${U.n(s.present)}</td><td class="r num" style="${s.late ? 'color:var(--warn);font-weight:600' : ''}">${U.n(s.late)}</td>
          <td class="r num">${esc(hhmm(s.lateMin))}</td><td class="r num">${U.n(s.early)}</td><td class="r num" style="${s.absent ? 'color:var(--bad);font-weight:600' : ''}">${U.n(s.absent)}</td><td class="r num">${U.n(s.leave)}</td>
          <td class="r num">${U.n(s.excused)}</td><td class="r num" style="${s.open ? 'color:var(--warn)' : ''}">${U.n(s.open)}</td><td class="r num"><b>${esc(hhmm(s.worked))}</b></td><td class="r num">${esc(hhmm(s.over))}</td></tr>`).join('')}</tbody></table></div>`
        : `<div class="empty">${esc(t('no_data'))}</div>`}</section>`;
    $$('#pBody [data-h]').forEach((r) => { r.onclick = () => historySheet(S().list.employees.find((e) => e.id === r.dataset.h), cur.from, cur.to); });
  }

  /* ── Excel ── */
  const ST = (s) => (s ? t('st_' + s) : '');
  function dailySheet(stats) {
    const rows = [];
    stats.forEach((s) => s.rows.forEach((r) => rows.push([s.e.code, empName(s.e), offName(s.e.office_id), r.date, dayName(r.date), ST(r.status), r.shift, clock(r.in), clock(r.out), r.in ? hhmm(r.worked) : '', r.lateMin || '', r.earlyMin || '', r.note || ''])));
    rows.sort((a, b) => (a[3] === b[3] ? String(a[1]).localeCompare(String(b[1]), I.lang) : a[3] < b[3] ? -1 : 1));
    return { name: t('sh_daily'), headers: ['h_code', 'h_name', 'col_office', 'h_date', 'h_day', 'h_status', 'h_shift', 'h_in', 'h_out', 'h_worked', 'h_late_min', 'h_early_min', 'h_note'].map(t), rows };
  }
  function summarySheet(stats) {
    return { name: t('sh_summary'), headers: ['h_code', 'h_name', 'col_office', 'h_dept', 'c_workdays', 'c_present', 'c_late', 'c_late_t', 'c_early', 'c_absent', 'c_leave', 'c_excused', 'c_open', 'c_hours', 'c_over', 'h_rate'].map(t),
      rows: stats.map((s) => [s.e.code, empName(s.e), offName(s.e.office_id), s.e.department || '', s.workdays, s.present, s.late, hhmm(s.lateMin), s.early, s.absent, s.leave, s.excused, s.open, hhmm(s.worked), hhmm(s.over), s.rate]) };
  }
  const fname = (k) => `${t('company')} - ${t(k)} ${cur.from}_${cur.to}.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
  async function exportReport(btn) {
    if (!cur.stats) return;
    U.busy(btn, true);
    try {
      const full = await A.call('admin_report', { p_from: cur.from, p_to: cur.to, p_employee: cur.emp || null, p_punches: true });
      const emps = new Map(S().list.employees.map((e) => [e.id, e]));
      const punches = { name: t('sh_punches'), headers: ['h_code', 'h_name', 'h_date', 'h_type', 'h_time', 'col_office', 'h_dist', 'h_source'].map(t),
        rows: (full.punches || []).map((p) => { const e = emps.get(p.employee_id) || {}; return [e.code || '', empName(e), p.work_date, t(p.type === 'in' ? 'in_word' : 'out_word'), clock(p.at), offName(p.office_id), p.distance == null ? '' : p.distance, t(p.source === 'hr' ? 'src_hr' : 'src_app')]; }) };
      xdl(fname('x_report'), [summarySheet(cur.stats), dailySheet(cur.stats), punches]);
    } catch (e) { A.fail(e); } finally { U.busy(btn, false); }
  }
  function exportPayroll(btn) {
    if (!cur.stats) return;
    const sh = { name: t('sh_payroll'), headers: ['h_code', 'h_name', 'h_id', 'col_office', 'h_dept', 'h_job', 'c_workdays', 'c_present', 'h_absent_days', 'h_leave_days', 'h_excused_days', 'h_late_h', 'h_early_h', 'h_hours_dec', 'h_over_h'].map(t),
      rows: cur.stats.map((s) => [s.e.code, empName(s.e), s.e.national_id || '', offName(s.e.office_id), s.e.department || '', s.e.job_title || '', s.workdays, s.present, s.absent, s.leave, s.excused, dec(s.lateMin), dec(s.earlyMin), dec(s.worked), dec(s.over)]) };
    xdl(fname('x_payroll'), [sh]);
    U.busy(btn, false);
  }
  function exportEmployees() {
    const list = S().list.employees;
    xdl(`${t('company')} - ${t('emp_title')}.xlsx`, [{ name: t('emp_title'), headers: TPL.map((c) => c[1]), rows: list.map((e) => [e.name, e.name_en || '', e.national_id || '', e.phone || '', e.email || '', e.job_title || '', e.department || '', e.code, offName(e.office_id), e.shift_start, e.shift_end, e.pin || '', e.active ? 1 : 0]) }]);
  }

  /* ── print ── */
  function printReport() {
    if (!cur.stats) return;
    const s = settings();
    const rows = cur.stats.map((x) => `<tr><td>${esc(x.e.code)}</td><td class="n">${esc(empName(x.e))}</td><td>${esc(offName(x.e.office_id))}</td><td>${x.workdays}</td><td>${x.present}</td><td>${x.late}</td><td>${hhmm(x.lateMin)}</td><td>${x.absent}</td><td>${x.leave}</td><td>${x.excused}</td><td>${x.open}</td><td><b>${hhmm(x.worked)}</b></td></tr>`).join('');
    const w = window.open('', '_blank');
    if (!w) return;
    const dir = I.lang === 'en' ? 'ltr' : 'rtl';
    w.document.write(`<!doctype html><html lang="${I.lang}" dir="${dir}"><head><meta charset="utf-8"><title>${esc(t('print_title'))}</title>
      <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600&display=swap" rel="stylesheet">
      <style>@page{size:A4 landscape;margin:14mm}body{font-family:'IBM Plex Sans Arabic',Tahoma,sans-serif;color:#1d1e20;margin:0;font-size:12px}
      header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #af8c54;padding-bottom:12px;margin-bottom:18px}
      header img{height:64px}.eb{font-size:9px;letter-spacing:.3em;color:#85653a;text-transform:uppercase}h1{font-size:20px;margin:4px 0 2px}
      table{width:100%;border-collapse:collapse}th{background:#f4eee3;color:#5e4a2a;font-weight:600;font-size:11px;padding:8px 6px;border-bottom:1px solid #dccbad}
      td{padding:7px 6px;border-bottom:1px solid #eee;text-align:center}td.n{text-align:start;font-weight:600}
      .sig{display:flex;gap:60px;margin-top:46px}.sig div{flex:1;border-top:1px solid #999;padding-top:6px;text-align:center;color:#555}
      footer{margin-top:24px;font-size:10px;color:#888;display:flex;justify-content:space-between}</style></head><body>
      <header><div><div class="eb">Attendance report</div><h1>${esc(t('print_title'))}</h1><div>${esc(t('print_period'))}: <b dir="ltr">${cur.from} → ${cur.to}</b></div></div><img src="${new URL('assets/brand/logo-full.png', location.href).href}" alt=""></header>
      <table><thead><tr><th>${esc(t('h_code'))}</th><th>${esc(t('h_name'))}</th><th>${esc(t('col_office'))}</th><th>${esc(t('c_workdays'))}</th><th>${esc(t('c_present'))}</th><th>${esc(t('c_late'))}</th><th>${esc(t('c_late_t'))}</th>
      <th>${esc(t('c_absent'))}</th><th>${esc(t('c_leave'))}</th><th>${esc(t('c_excused'))}</th><th>${esc(t('c_open'))}</th><th>${esc(t('c_hours'))}</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="sig"><div>${esc(t('sig_hr'))}</div><div>${esc(t('sig_gm'))}</div></div>
      <footer><span>${esc(I.lang === 'en' ? s.company_en : s.company_ar)}</span><span>${esc(t('print_by'))} ${esc(new Date().toLocaleString(I.locale, { timeZone: tz() }))}</span></footer>
      <script>window.onload=function(){setTimeout(function(){window.print()},500)}<\/script></body></html>`);
    w.document.close();
  }

  /* ── one employee's history ── */
  async function historySheet(e, from, to) {
    if (!e) return;
    const p = presets();
    let range = from ? [from, to] : p.this, data;
    U.sheet(`<div class="sheet-head">${A.avatar(e)}<div style="flex:1"><span class="eyebrow">History</span><h3 style="margin-top:4px">${esc(empName(e))}</h3><div class="muted small">${esc([e.job_title, e.department].filter(Boolean).join(' · '))}</div></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="chips" id="hChips" style="margin-bottom:10px">${['this', 'last', '3m', 'year'].map((k) => `<button class="chip" data-p="${k}">${esc(t('p_' + k))}</button>`).join('')}</div>
      <div id="hBody">${A.skeleton()}</div>`, (el) => {
      const load = async () => {
        $$('#hChips .chip', el).forEach((b) => b.classList.toggle('on', p[b.dataset.p][0] === range[0] && p[b.dataset.p][1] === range[1]));
        $('#hBody', el).innerHTML = A.skeleton();
        try { data = await A.call('admin_report', { p_from: range[0], p_to: range[1], p_employee: e.id }); } catch (err) { $('#hBody', el).innerHTML = `<div class="empty">${esc(U.errorText(err))}</div>`; return; }
        const st = compute(data, [e])[0];
        $('#hBody', el).innerHTML = `<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(110px,1fr));margin-bottom:12px">
          ${[['c_present', U.n(st.present), 'ok'], ['c_late', U.n(st.late), 'warn'], ['c_absent', U.n(st.absent), 'bad'], ['c_leave', U.n(st.leave), 'info'], ['c_hours', esc(hhmm(st.worked)), '']]
            .map(([k, v, c]) => `<div class="kpi ${c}" style="cursor:default;padding:12px"><div class="k"><i></i>${esc(t(k))}</div><div class="v num" style="font-size:22px">${v}</div></div>`).join('')}</div>
          <div class="list">${st.rows.slice().reverse().map((r) => `<div class="li ${r.in ? 'tap' : ''}" data-d="${r.date}"><div class="main"><div class="t">${esc(U.fmtDate(r.date, { year: 'numeric' }))}</div>
            <div class="s num">${r.in ? `${U.fmtTime(r.in, tz())} → ${r.out ? U.fmtTime(r.out, tz()) : '—'} · ${esc(U.fmtMinutes(r.worked))}${r.lateMin ? ' · +' + esc(U.fmtMinutes(r.lateMin)) : ''}${r.shift ? ` · <span dir="ltr">${esc(r.shift)}</span>` : ''}` : ''}${r.note ? ' · ' + esc(r.note) : ''}</div></div>
            ${U.pill(r.status === 'open' ? 'open' : r.status)}</div>`).join('') || `<div class="empty">${esc(t('no_data'))}</div>`}</div>
          <button class="btn ghost block" id="hX" style="margin-top:14px">${U.ICONS.download}${esc(t('hist_export'))}</button>`;
        $$('#hBody [data-d]', el).forEach((r) => { r.onclick = () => A.dayDetail(e.id, r.dataset.d, load); });
        $('#hX', el).onclick = () => xdl(`${empName(e)} ${range[0]}_${range[1]}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), [summarySheet([st]), dailySheet([st])]);
      };
      $$('#hChips .chip', el).forEach((b) => { b.onclick = () => { range = p[b.dataset.p]; load(); }; });
      load();
    }, null, 'wide');
  }

  /* ── import ── */
  const TPL = [['name', 'الاسم (عربي) / Name (Arabic)', /اسم|name/i], ['name_en', 'الاسم (إنجليزي) / Name (English)', /انجليزي|إنجليزي|english|name_en/i],
    ['national_id', 'رقم الهوية / National ID', /هوي|اقام|إقام|national|iqama|\bid\b/i], ['phone', 'الجوال / Mobile', /جوال|هاتف|mobile|phone/i], ['email', 'البريد / Email', /بريد|ايميل|إيميل|email/i],
    ['job_title', 'المسمى / Job title', /مسمى|وظيف(?!ي)|job|title/i], ['department', 'القسم / Department', /قسم|ادار|إدار|depart/i], ['code', 'الرقم الوظيفي / Emp. no.', /رقم وظيفي|الرقم الوظيفي|code|emp/i], ['office', 'المكتب / Office', /مكتب|فرع|office|branch/i],
    ['shift_start', 'بداية الدوام / Shift start', /بداي|start/i], ['shift_end', 'نهاية الدوام / Shift end', /نهاي|end/i], ['pin', 'الرمز السري / PIN', /رمز|pin/i], ['active', 'نشط / Active', /نشط|active/i]];
  function mapColumns(header) {
    const used = new Set(), map = {};
    const norm = header.map((h) => String(h || '').trim());
    // exact template headers first, then keyword matches (name_en before name, etc.)
    TPL.forEach(([k, label]) => { const i = norm.indexOf(label); if (i >= 0) { map[k] = i; used.add(i); } });
    ['name_en', 'national_id', 'phone', 'email', 'code', 'office', 'shift_start', 'shift_end', 'pin', 'job_title', 'department', 'active', 'name'].forEach((k) => {
      if (map[k] != null) return;
      const re = TPL.find((x) => x[0] === k)[2];
      const i = norm.findIndex((h, j) => !used.has(j) && re.test(h));
      if (i >= 0) { map[k] = i; used.add(i); }
    });
    return map;
  }
  const cleanTime = (v) => {
    if (v == null || v === '') return '';
    const n = Number(v);
    if (isFinite(n) && n > 0 && n < 1) { const m = Math.round(n * 1440); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
    const m = /^(\d{1,2}):(\d{2})/.exec(String(v).trim());
    return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '';
  };
  function importSheet() {
    let rows = null;
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Import</span><h3 style="margin-top:6px">${esc(t('im_title'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <ol class="steps">${['im_1', 'im_2', 'im_3'].map((k, i) => `<li><span class="n num">${i + 1}</span><span>${esc(t(k))}</span></li>`).join('')}</ol>
      <div class="grid-2"><button class="btn ghost" id="imTpl">${U.ICONS.download}${esc(t('im_tpl'))}</button><button class="btn" id="imPick">${U.ICONS.upload}${esc(t('im_pick'))}</button></div>
      <input type="file" id="imFile" accept=".xlsx,.csv" class="hidden"><div id="imOut" style="margin-top:14px"></div>`, (el) => {
      $('#imTpl', el).onclick = () => xdl(`${t('company')} - template.xlsx`, [{ name: 'Employees', headers: TPL.map((c) => c[1]),
        rows: [['سارة عبدالله القحطاني', 'Sara Al-Qahtani', '1012345678', '0501234567', '', 'مهندسة معمارية', 'التصميم المعماري', '', ((S().list.offices || [])[0] || {}).name || '', settings().default_start, settings().default_end, '', 1]] }]);
      $('#imPick', el).onclick = () => $('#imFile', el).click();
      $('#imFile', el).onchange = async (ev) => {
        const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
        if (!f) return;
        let table;
        try { table = await X.read(f); } catch (e) { return U.toast(t('e.unknown'), 'bad'); }
        const hi = table.findIndex((r) => r.filter((c) => String(c || '').trim()).length >= 2);
        const map = mapColumns(table[hi] || []);
        if (map.name == null || map.national_id == null) { $('#imOut', el).innerHTML = `<div class="note warn">${U.ICONS.alert}<span>${esc(t('im_nocols'))}</span></div>`; return; }
        rows = table.slice(hi + 1).map((r, i) => {
          const o = { __row: hi + i + 2 };
          Object.entries(map).forEach(([k, j]) => { o[k] = r[j] == null ? '' : String(r[j]).trim(); });
          o.shift_start = cleanTime(o.shift_start); o.shift_end = cleanTime(o.shift_end);
          if (o.office !== undefined) {
            const q = U.norm(o.office);
            const hit = q && (S().list.offices || []).find((x) => [x.name, x.name_en, x.id].some((n) => n && (U.norm(n) === q || U.norm(n).includes(q) || q.includes(U.norm(n)))));
            if (hit) o.office_id = hit.id;
            delete o.office;
          }
          if (o.active !== undefined) o.active = o.active === '' ? undefined : !/^(0|no|false|لا|موقوف)$/i.test(o.active);
          return o;
        }).filter((o) => o.name || o.national_id);
        $('#imOut', el).innerHTML = `<div class="note">${U.ICONS.info}<span>${esc(t('im_rows', { n: U.n(rows.length) }))}</span></div><button class="btn gold block" id="imGo">${esc(t('im_go'))}</button>`;
        $('#imGo', el).onclick = async (e2) => {
          const b = e2.currentTarget; U.busy(b, true);
          const res = [];
          try {
            for (let i = 0; i < rows.length; i += 60) {
              const part = rows.slice(i, i + 60);
              const r = await A.call('admin_import_employees', { p_rows: part.map(({ __row, ...x }) => x) });
              r.results.forEach((x, j) => res.push({ ...x, row: part[j].__row, name: part[j].name }));
            }
          } catch (err) { U.busy(b, false); return A.fail(err); }
          const c = res.filter((x) => x.ok && x.action === 'created').length, u = res.filter((x) => x.ok && x.action === 'updated').length, bad = res.filter((x) => !x.ok);
          await A.ensureList(true); S().ov = null;
          $('#imOut', el).innerHTML = `<div class="note ${bad.length ? 'warn' : ''}">${bad.length ? U.ICONS.alert : U.ICONS.check}<span>${esc(t('im_done', { c, u, f: bad.length }))}</span></div>
            ${bad.length ? `<div class="list">${bad.map((x) => `<div class="li"><div class="main"><div class="t">${esc(t('im_row', { n: x.row }))} · ${esc(x.name || '')}</div><div class="s">${esc(U.errorText({ code: x.error }))}</div></div></div>`).join('')}</div>` : ''}`;
          if (S().view === 'employees') A.render();
        };
      };
    }, null, 'wide');
  }

  A.reports = { render, importSheet, exportEmployees, historySheet };
})();
