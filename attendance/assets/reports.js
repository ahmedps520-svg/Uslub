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
    c_mission: ['أيام مهمات العمل', 'Mission days'], c_permit: ['أيام فيها استئذان', 'Days with permission'],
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
    rs_title: ['البدء من جديد', 'Start fresh'], rs_btn: ['تصفير السجلات', 'Reset records'],
    rs_desc: ['يحذف كل سجلات الحضور والتأخير والغياب والصور، ويبدأ الاحتساب من تاريخ تختاره. بيانات الموظفين تبقى كما هي.', 'Deletes every attendance, lateness and absence record with its photos, and starts counting from a date you choose. Employee details stay as they are.'],
    rs_since: ['يُحتسب الحضور منذ {d}', 'Attendance is counted since {d}'],
    rs_del: ['سيُحذف نهائياً', 'Deleted for good'], rs_del_l: ['الحضور والانصراف، التأخير، الغياب، صور السيلفي، والمحاولات المرفوضة', 'Check-ins and check-outs, lateness, absence, selfies and refused attempts'],
    rs_keep: ['سيبقى كما هو', 'Kept'], rs_keep_l: ['الموظفون (الاسم، الهوية، الرمز السري، الراتب، المكتب)، المكاتب، الإجازات الرسمية، والإعدادات', 'Employees (name, ID, PIN, salary, office), offices, official holidays and settings'],
    rs_from: ['ابدأ الاحتساب من', 'Start counting from'], rs_from_h: ['لا يُحتسب أي تأخير أو غياب قبل هذا اليوم. اختر أول يوم سيستخدم فيه الموظفون التطبيق.', 'Nothing before this day counts as late or absent. Pick the first day staff will use the app.'],
    rs_leaves: ['حذف طلبات الإجازة والاستئذان والمهمات والأعذار الطبية أيضاً', 'Also delete leave, permission and mission requests, and sick notes'], rs_backup: ['تنزيل نسخة احتياطية أولاً (Excel)', 'Download a backup first (Excel)'],
    rs_go: ['حذف السجلات والبدء من جديد', 'Delete records and start fresh'], rs_done: ['تم التصفير. يبدأ الاحتساب من {d}', 'Done. Counting starts from {d}'], rs_pw: ['كلمة مرور لوحة الموارد البشرية', 'HR dashboard password'],
    rs_warn: ['لا يمكن التراجع عن هذه الخطوة. حضور اليوم سيُحذف أيضاً.', 'This cannot be undone. Today’s check-ins are deleted too.'],
    tab_att: ['الحضور', 'Attendance'], tab_pay: ['الرواتب', 'Payroll'], py_title: ['الرواتب', 'Payroll'], py_sub: ['الراتب بعد خصم التأخير والغياب', 'Salaries after lateness and absence'],
    py_month: ['الشهر', 'Month'], py_from: ['احتساب الحضور من', 'Count attendance from'], py_to: ['إلى', 'To'], py_export: ['تصدير Excel', 'Export Excel'],
    py_salary: ['الراتب', 'Salary'], py_day: ['قيمة اليوم', 'Day value'], py_hour: ['قيمة الساعة', 'Hour value'], py_min: ['قيمة الدقيقة', 'Minute value'], py_dim: ['أيام الشهر', 'Days in month'],
    py_late: ['مدة التأخير', 'Late time'], py_late_min: ['دقائق التأخير', 'Late minutes'], py_late_cut: ['خصم التأخير', 'Lateness deduction'], py_abs: ['أيام الغياب', 'Absent days'], py_abs_cut: ['خصم الغياب', 'Absence deduction'],
    py_unpaid: ['إجازة بدون راتب (يوم)', 'Unpaid leave (days)'], py_unpaid_cut: ['خصم الإجازة بدون راتب', 'Unpaid leave deduction'], py_cut: ['إجمالي الخصم', 'Total deductions'], py_net: ['صافي الراتب', 'Net salary'],
    py_total: ['الإجمالي', 'Total'], py_salaries: ['إجمالي الرواتب', 'Total salaries'], py_other_cut: ['خصم الغياب والإجازة بدون راتب', 'Absence and unpaid leave'], py_add: ['أضف الراتب', 'Add salary'], py_edit: ['تعديل الراتب', 'Edit salary'], py_missing: ['{n} موظف بدون راتب مسجّل، ولا يدخل في الإجمالي.', '{n} employee(s) have no salary entered and are left out of the totals.'],
    py_rule: ['قيمة اليوم = الراتب ÷ {d} يوماً، والساعة = اليوم ÷ 8، والدقيقة = الساعة ÷ 60. يُخصم التأخير بالدقيقة من بداية الدوام إذا تجاوز {g} دقيقة سماح، ويُخصم الغياب باليوم. الخروج المبكر والساعات الإضافية لا تغيّر الراتب.', 'Day = salary ÷ {d} days, hour = day ÷ 8, minute = hour ÷ 60. Lateness past the {g}-minute grace is deducted by the minute from the shift start, and absence by the day. Leaving early and overtime do not change the salary.'],
    py_partial: ['الشهر لم ينتهِ بعد: الأرقام حتى {d}.', 'The month is not over: figures are up to {d}.'], py_days_word: ['يوم', 'day(s)'],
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
    // nothing before the "start fresh" date counts
    for (let d = [data.from, data.start_date || ''].sort()[1]; d <= data.to && d <= s.today; d = U.addDays(d, 1)) days.push(d);
    const offs = data.offices || [];
    const hols = data.holidays || [], leaves = data.leaves || [], permits = data.permits || [];
    return emps.map((e) => {
      const hired = (e.created_at || '').slice(0, 10);
      const off = offs.find((o) => o.id === e.office_id) || null;
      const st = { e, workdays: 0, present: 0, late: 0, lateMin: 0, early: 0, earlyMin: 0, absent: 0, excused: 0, leave: 0, unpaid: 0, mission: 0, permit: 0, holiday: 0, open: 0, worked: 0, over: 0, rows: [] };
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
        const pm = U.permitsOn(permits, e.id, d);   // approved permission / mission hours never count as late, early or absent
        const row = { date: d, status: '', in: r && r.check_in, out: r && !r.last_in ? r.check_out : null, worked: 0, lateMin: 0, earlyMin: 0,
          shift: r && r.shift_start ? `${r.shift_start}–${r.shift_end}` : '', note: r ? r.note || (r.edited ? t('edited_by_hr') : '') : hol ? (I.lang === 'en' && hol.name_en ? hol.name_en : hol.name) : lv ? t('lv_' + lv.kind) : '' };
        if (r && r.check_in) {
          if (!weekend) st.workdays++;
          st.present++;
          row.worked = Number(r.worked_minutes || 0) + (r.last_in && d === s.today ? Math.max(0, (Date.now() - Date.parse(r.last_in)) / 60000) : 0);
          row.status = r.status;
          if (r.status === 'late' && sched) { row.lateMin = Math.max(0, U.localMinutes(r.check_in, tz()) - U.hmToMin(sched.start) - U.coveredMin(U.hmToMin(sched.start), U.localMinutes(r.check_in, tz()), pm)); st.late++; st.lateMin += row.lateMin; }
          if (r.last_in && d < s.today) { row.status = 'open'; st.open++; }
          if (row.out && sched) {
            const om = U.localMinutes(row.out, tz()), endM = U.hmToMin(sched.end);
            if (om < endM && om > U.hmToMin(sched.start)) { row.earlyMin = endM - om - U.coveredMin(om, endM, pm); if (row.earlyMin) { st.early++; st.earlyMin += row.earlyMin; } }
          }
          st.worked += row.worked;
          st.over += free ? 0 : sched ? Math.max(0, row.worked - spanMin(sched)) : row.worked; // work on a day off counts as overtime
        } else if (hol && base) { row.status = 'holiday'; st.holiday++; }
        else if (weekend) row.status = 'off';
        else if (d < hired) row.status = '';
        else if (lv) { row.status = 'leave'; st.leave++; st.workdays++; if (lv.kind === 'unpaid') st.unpaid++; }
        else if (excused) { row.status = 'excused'; st.excused++; st.workdays++; }
        else if (U.exemptOn(e, d)) row.status = '';   // no check-in needed: not a workday, not an absence
        else if (pm.some((p) => p.kind === 'mission')) { row.status = 'mission'; st.mission++; st.workdays++; }
        else if (U.coveredMin(U.hmToMin(base.start), U.hmToMin(base.end), pm) >= U.hmToMin(base.end) - U.hmToMin(base.start)) { row.status = 'permission'; st.excused++; st.workdays++; }
        else if (d === s.today && (e.attendance_mode === 'flexible' || nowMin - lastStartMin - U.coveredMin(lastStartMin, nowMin, pm) < Number(s.grace || 0))) row.status = 'not_yet';
        else { row.status = 'absent'; st.absent++; st.workdays++; }
        if (row.status && pm.length) { row.note = [row.note, ...pm.map(U.permitText)].filter(Boolean).join(' | '); if (pm.some((p) => p.kind === 'permission')) st.permit++; }
        if (row.status) st.rows.push(row);
      }
      const expected = st.workdays - st.leave - st.excused - st.mission;   // leave and approved excuses are not held against attendance
      st.rate = expected > 0 ? Math.min(100, Math.round((Math.min(st.present, expected) / expected) * 100)) : e.attendance_mode === 'none' ? '' : 0;
      return st;
    });
  }

  const modeWord = (e) => (e.attendance_mode === 'flexible' ? t('st_flexible') : e.attendance_mode === 'none' ? t('st_exempt') : '');
  let cur = null; // { from, to, preset, emp, data, stats }
  let tab = 'att'; // 'att' = attendance report, 'pay' = payroll
  const tabs = () => `<div class="seg" id="rTabs" style="margin-bottom:14px">${['att', 'pay'].map((k) => `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${esc(t('tab_' + k))}</button>`).join('')}</div>`;
  const bindTabs = (v) => $$('#rTabs [data-tab]').forEach((b) => { b.onclick = () => { if (tab !== b.dataset.tab) { tab = b.dataset.tab; render(v); } }; $('#rsOpen').onclick = resetSheet; });
  function render(v) {
    if (tab === 'pay') return renderPay(v);
    if (!cur) { const p = presets().this; cur = { from: p[0], to: p[1], preset: 'this', emp: '', office: '' }; }
    const offs = S().list.offices || [];
    const emps = S().list.employees.slice().sort((a, b) => empName(a).localeCompare(empName(b), I.lang));
    const today = U.todayISO(tz());
    v.innerHTML = A.head('Reports', t('rp_title'), esc(t('rp_sub')),
      `<button class="btn ghost sm" id="xPrint">${U.ICONS.printer}${esc(t('x_print'))}</button>
       <button class="btn gold sm" id="xRep">${U.ICONS.download}${esc(t('x_report'))}</button>`)
      + tabs() + `<section class="card" style="margin-bottom:14px"><div class="chips" style="margin-bottom:12px">${['this', 'last', '3m', 'year', 'custom'].map((p) => `<button class="chip ${cur.preset === p ? 'on' : ''}" data-p="${p}">${esc(t('p_' + p))}</button>`).join('')}</div>
        <div class="toolbar" style="margin:0"><label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_from'))}</span><input class="input num" type="date" id="pFrom" value="${cur.from}" max="${today}"></label>
        <label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_to'))}</span><input class="input num" type="date" id="pTo" value="${cur.to}" max="${today}"></label>
        <label class="field" style="margin:0;flex:1;min-width:200px"><span>${esc(t('rec_emp'))}</span><select class="input" id="pEmp"><option value="">${esc(t('all_emps'))}</option>
        ${emps.map((e) => `<option value="${e.id}" ${cur.emp === e.id ? 'selected' : ''}>${esc(empName(e))}</option>`).join('')}</select></label>
        ${offs.length > 1 ? `<label class="field" style="margin:0;min-width:170px"><span>${esc(t('col_office'))}</span><select class="input" id="pOff"><option value="">${esc(t('all_offices'))}</option>
          ${offs.map((o) => `<option value="${o.id}" ${cur.office === o.id ? 'selected' : ''}>${esc(U.officeName(o))}</option>`).join('')}</select></label>` : ''}</div></section>
      <div id="pBody">${A.skeleton()}</div>${resetCard()}`;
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
    bindTabs(v);
    $('#xPrint').onclick = () => printReport();
    load();
  }
  async function load() {
    try {
      if (!cur.data) cur.data = await A.call('admin_report', { p_from: cur.from, p_to: cur.to });
    } catch (e) { $('#pBody').innerHTML = `<div class="card empty">${esc(U.errorText(e))}</div>`; return; }
    if (S().view === 'reports' && tab === 'att') draw();
  }
  function people() {
    return S().list.employees.filter((e) => (cur.emp ? e.id === cur.emp : e.active || cur.data.days.some((d) => d.employee_id === e.id)) && (!cur.office || e.office_id === cur.office));
  }
  function draw() {
    const stats = compute(cur.data, people()).sort((a, b) => empName(a.e).localeCompare(empName(b.e), I.lang));
    cur.stats = stats;
    const sum = (k) => stats.reduce((x, s) => x + s[k], 0);
    const due = (s) => s.workdays - s.leave - s.excused - s.mission, wd = stats.reduce((x, s) => x + due(s), 0), pr = stats.reduce((x, s) => x + Math.min(s.present, due(s)), 0);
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
    return { name: t('sh_summary'), headers: ['h_code', 'h_name', 'col_office', 'h_dept', 'c_workdays', 'c_present', 'c_late', 'c_late_t', 'c_early', 'c_absent', 'c_leave', 'c_excused', 'c_mission', 'c_permit', 'c_open', 'c_hours', 'c_over', 'h_rate'].map(t),
      rows: stats.map((s) => [s.e.code, empName(s.e), offName(s.e.office_id), s.e.department || '', s.workdays, s.present, s.late, hhmm(s.lateMin), s.early, s.absent, s.leave, s.excused, s.mission, s.permit, s.open, hhmm(s.worked), hhmm(s.over), s.rate]) };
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
  /* ── start fresh: delete the attendance records, keep the employees ── */
  function resetCard() {
    const since = settings().start_date;
    return `<section class="card reset-card"><div style="flex:1;min-width:220px"><h3 style="font-size:16px">${esc(t('rs_title'))}</h3><p class="muted small" style="margin-top:4px">${esc(t('rs_desc'))}</p>
      ${since ? `<p class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(t('rs_since', { d: U.fmtDate(since, { year: 'numeric' }) }))}</p>` : ''}</div><button class="btn danger-ghost" id="rsOpen">${U.ICONS.trash}${esc(t('rs_btn'))}</button></section>`;
  }
  async function backup(btn) {
    U.busy(btn, true);
    try {
      const today = U.todayISO(tz()), full = await A.call('admin_report', { p_from: U.addDays(today, -399), p_to: today, p_punches: true });
      const list = S().list.employees, emps = new Map(list.map((e) => [e.id, e])), stats = compute(full, list);
      const punches = { name: t('sh_punches'), headers: ['h_code', 'h_name', 'h_date', 'h_type', 'h_time', 'col_office', 'h_dist', 'h_source'].map(t),
        rows: (full.punches || []).map((p) => { const e = emps.get(p.employee_id) || {}; return [e.code || '', empName(e), p.work_date, t(p.type === 'in' ? 'in_word' : 'out_word'), clock(p.at), offName(p.office_id), p.distance == null ? '' : p.distance, t(p.source === 'hr' ? 'src_hr' : 'src_app')]; }) };
      xdl(`${t('company')} - backup ${today}.xlsx`, [summarySheet(stats), dailySheet(stats), punches]);
    } catch (e) { A.fail(e); } finally { U.busy(btn, false); }
  }
  function resetSheet() {
    const today = U.todayISO(tz());
    // once the workday has begun, start tomorrow: otherwise everyone would be absent today straight away
    const first = Math.min(...[settings().default_start].concat(...(S().list.offices || []).map((o) => Object.values(o.schedule || {}).map((x) => x[0]))).filter(Boolean).map(U.hmToMin));
    const start = U.localMinutes(new Date().toISOString(), tz()) < first ? today : U.addDays(today, 1);
    U.sheet(`<div class="sheet-head"><div style="flex:1"><span class="eyebrow">Reset</span><h3 style="margin-top:4px">${esc(t('rs_title'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="rs-lists"><div class="del"><b>${esc(t('rs_del'))}</b><p>${esc(t('rs_del_l'))}</p></div><div class="keep"><b>${esc(t('rs_keep'))}</b><p>${esc(t('rs_keep_l'))}</p></div></div>
      <button class="btn ghost block" id="rsBackup" style="margin-bottom:16px">${U.ICONS.download}${esc(t('rs_backup'))}</button>
      <label class="field"><span>${esc(t('rs_from'))}</span><input class="input num" type="date" id="rsFrom" value="${start}" min="${today}" max="${U.addDays(today, 60)}"><small class="field-hint">${esc(t('rs_from_h'))}</small></label>
      <label class="check" style="margin-bottom:16px"><input type="checkbox" id="rsLeaves">${esc(t('rs_leaves'))}</label>
      <label class="field"><span>${esc(t('rs_pw'))}</span><input class="input ltr" type="password" id="rsPw" autocomplete="off"></label>
      <div class="note warn" style="margin-bottom:14px">${U.ICONS.alert}<span>${esc(t('rs_warn'))}</span></div>
      <button class="btn danger block" id="rsGo">${U.ICONS.trash}${esc(t('rs_go'))}</button>`, (el, close) => {
      $('#rsBackup', el).onclick = (ev) => backup(ev.currentTarget);
      $('#rsGo', el).onclick = async (ev) => {
        const b = ev.currentTarget, pw = $('#rsPw', el).value;
        if (!pw) { $('#rsPw', el).focus(); return; }
        U.busy(b, true);
        try {
          const r = await A.call('admin_reset_records', { p_password: pw, p_from: $('#rsFrom', el).value, p_leaves: $('#rsLeaves', el).checked });
          for (let left = r.files_left, i = 0; left > 0 && i < 20; i++) { const n = (await A.call('admin_purge_files')).files_left; if (n >= left) break; left = n; }
          S().ov = null; cur = null; pay = null; await A.ensureList(true);
          close(); U.toast(t('rs_done', { d: U.fmtDate(r.start_date) }), 'ok'); A.render();
        } catch (e) { U.busy(b, false); A.fail(e); }
      };
    });
  }

  /* ── payroll: salary ÷ days in the month ÷ 8 hours ÷ 60 = the value of a minute ── */
  const WORK_HOURS = 8;
  let pay = null; // { month, from, to, data, stats }
  const money = (x) => Number(x || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const minus = (x) => `<span dir="ltr">−${money(x)}</span>`;
  const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
  const daysIn = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  const hasPay = (s) => s.e.salary != null && s.e.salary > 0;
  function payOf(s) {
    const salary = Number(s.e.salary || 0), day = salary / daysIn(pay.month), hour = day / WORK_HOURS, minute = hour / 60;
    const late = r2(s.lateMin * minute), absent = r2(s.absent * day), unpaid = r2(s.unpaid * day);
    const cut = Math.min(salary, r2(late + absent + unpaid));
    return { salary, day, hour, minute, late, absent, unpaid, cut, net: r2(salary - cut) };
  }
  function setMonth(ym) {
    const today = U.todayISO(tz()), end = `${ym}-${String(daysIn(ym)).padStart(2, '0')}`;
    const to = end > today ? today : end, start = settings().start_date || '';
    pay = { month: ym, from: start > `${ym}-01` && start <= to ? start : `${ym}-01`, to };
  }
  function renderPay(v) {
    const today = U.todayISO(tz());
    if (!pay) setMonth(today.slice(0, 7));
    const end = `${pay.month}-${String(daysIn(pay.month)).padStart(2, '0')}`, max = end > today ? today : end;
    v.innerHTML = A.head('Payroll', t('py_title'), esc(t('py_sub')), `<button class="btn gold sm" id="yX">${U.ICONS.download}${esc(t('py_export'))}</button>`) + tabs()
      + `<section class="card" style="margin-bottom:14px"><div class="toolbar" style="margin:0"><label class="field" style="margin:0;min-width:160px"><span>${esc(t('py_month'))}</span><input class="input num" type="month" id="yM" value="${pay.month}" max="${today.slice(0, 7)}"></label>
        <label class="field" style="margin:0;min-width:160px"><span>${esc(t('py_from'))}</span><input class="input num" type="date" id="yF" value="${pay.from}" min="${pay.month}-01" max="${max}"></label>
        <label class="field" style="margin:0;min-width:160px"><span>${esc(t('py_to'))}</span><input class="input num" type="date" id="yT" value="${pay.to}" min="${pay.month}-01" max="${max}"></label></div>
        <p class="muted small" style="margin:12px 0 0;line-height:1.8">${esc(t('py_rule', { d: daysIn(pay.month), g: settings().grace_minutes }))}</p></section>
      <div id="yBody">${A.skeleton()}</div>${resetCard()}`;
    bindTabs(v);
    $('#yM').onchange = (e) => { if (/^\d{4}-\d\d$/.test(e.target.value) && e.target.value <= today.slice(0, 7)) { setMonth(e.target.value); render(v); } };
    const range = () => { const f = $('#yF').value, to = $('#yT').value; if (!f || !to || f > to || f < `${pay.month}-01` || to > max) return render(v); pay.from = f; pay.to = to; pay.data = null; render(v); };
    $('#yF').onchange = range; $('#yT').onchange = range;
    $('#yX').onclick = () => exportPayroll();
    loadPay();
  }
  async function loadPay() {
    const p = pay;
    try { if (!p.data) p.data = await A.call('admin_report', { p_from: p.from, p_to: p.to }); }
    catch (e) { const el = $('#yBody'); if (el) el.innerHTML = `<div class="card empty">${esc(U.errorText(e))}</div>`; return; }
    if (S().view === 'reports' && tab === 'pay' && p === pay) drawPay();
  }
  function drawPay() {
    const list = S().list.employees.filter((e) => e.active || pay.data.days.some((d) => d.employee_id === e.id));
    const stats = pay.stats = compute(pay.data, list).sort((a, b) => empName(a.e).localeCompare(empName(b.e), I.lang));
    const paid = stats.filter(hasPay).map(payOf), sum = (k) => paid.reduce((x, r) => x + r[k], 0), missing = stats.length - paid.length;
    const tile = (k, v, cls) => `<div class="kpi ${cls}" style="cursor:default"><div class="k"><i></i>${esc(t(k))}</div><div class="v num" style="font-size:22px">${money(v)}</div></div>`;
    const cut = (x) => `<td class="r num" style="${x ? 'color:var(--bad);font-weight:600' : ''}">${x ? minus(x) : '—'}</td>`;
    $('#yBody').innerHTML = `${pay.to < `${pay.month}-${String(daysIn(pay.month)).padStart(2, '0')}` ? `<div class="note" style="margin-bottom:14px">${U.ICONS.info}<span>${esc(t('py_partial', { d: U.fmtDate(pay.to) }))}</span></div>` : ''}
      ${missing ? `<div class="note warn" style="margin-bottom:14px">${U.ICONS.alert}<span>${esc(t('py_missing', { n: U.n(missing) }))}</span></div>` : ''}
      <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${tile('py_salaries', sum('salary'), '')}${tile('py_late_cut', sum('late'), 'warn')}${tile('py_other_cut', sum('absent') + sum('unpaid'), 'bad')}${tile('py_net', sum('net'), 'ok')}</div>
      <section class="card" style="margin-top:14px">${stats.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>${esc(t('col_emp'))}</th>
        ${['py_salary', 'py_hour', 'py_late', 'py_late_cut', 'py_abs', 'py_abs_cut', 'py_net'].map((k) => `<th class="r">${esc(t(k))}</th>`).join('')}</tr></thead>
        <tbody>${stats.map((s) => { const r = payOf(s), ok = hasPay(s); return `<tr class="tap" data-pay="${s.e.id}"><td><div class="name">${A.avatar(s.e)}<div><b>${esc(empName(s.e))}</b><small>${esc([s.e.job_title, modeWord(s.e)].filter(Boolean).join(' · '))}</small></div></div></td>
          ${ok ? `<td class="r num">${money(r.salary)}</td><td class="r num">${money(r.hour)}</td>` : `<td class="r"><span class="link-btn small">${esc(t('py_add'))}</span></td><td class="r num">—</td>`}
          <td class="r num">${s.lateMin ? esc(hhmm(s.lateMin)) : '—'}</td>${ok ? cut(r.late) : '<td class="r num">—</td>'}<td class="r num">${s.absent + s.unpaid ? U.n(s.absent + s.unpaid) : '—'}</td>${ok ? cut(r.absent + r.unpaid) : '<td class="r num">—</td>'}
          <td class="r num"><b>${ok ? money(r.net) : '—'}</b></td></tr>`; }).join('')}</tbody></table></div>` : `<div class="empty">${esc(t('no_data'))}</div>`}</section>`;
    $$('#yBody [data-pay]').forEach((el) => { el.onclick = () => { const s = stats.find((x) => x.e.id === el.dataset.pay); if (hasPay(s)) paySheet(s); else A.employeeForm(s.e); }; });
  }
  // One employee's salary, worked out line by line.
  function paySheet(s) {
    const r = payOf(s), line = (k, how, v, cls) => `<div class="pay-line ${cls || ''}"><span><b>${esc(t(k))}</b>${how ? `<small class="num" dir="ltr">${esc(how)}</small>` : ''}</span><span class="num">${v}</span></div>`;
    U.sheet(`<div class="sheet-head">${A.avatar(s.e)}<div style="flex:1;min-width:0"><span class="eyebrow">Payroll · ${esc(pay.month)}</span><h3 style="margin-top:4px">${esc(empName(s.e))}</h3><div class="muted small">${esc(U.fmtDate(pay.from))} – ${esc(U.fmtDate(pay.to))}</div></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div><div class="pay-lines">
      ${line('py_salary', '', money(r.salary))}${line('py_day', `${money(r.salary)} ÷ ${daysIn(pay.month)}`, money(r.day))}${line('py_hour', `${money(r.day)} ÷ ${WORK_HOURS}`, money(r.hour))}${line('py_min', `${money(r.hour)} ÷ 60`, r.minute.toFixed(3))}
      ${line('py_late_cut', `${s.lateMin} min × ${r.minute.toFixed(3)}`, r.late ? minus(r.late) : money(0), r.late ? 'cut' : '')}${line('py_abs_cut', `${s.absent} × ${money(r.day)}`, r.absent ? minus(r.absent) : money(0), r.absent ? 'cut' : '')}
      ${s.unpaid ? line('py_unpaid_cut', `${s.unpaid} × ${money(r.day)}`, minus(r.unpaid), 'cut') : ''}${line('py_net', '', money(r.net), 'net')}</div>
      <div class="grid-2" style="margin-top:16px"><button class="btn ghost" id="yHist">${U.ICONS.calendar}${esc(t('hist_title'))}</button><button class="btn ghost" id="yEdit">${U.ICONS.edit}${esc(t('py_edit'))}</button></div>`, (el, close) => {
      $('#yHist', el).onclick = () => { close(); historySheet(s.e, pay.from, pay.to); };
      $('#yEdit', el).onclick = () => { close(); A.employeeForm(s.e); };
    });
  }
  function exportPayroll() {
    if (!pay || !pay.stats) return;
    const H = ['h_code', 'h_name', 'h_id', 'h_job', 'py_salary', 'py_dim', 'py_day', 'py_hour', 'c_workdays', 'c_present', 'py_late_min', 'py_late_cut', 'py_abs', 'py_abs_cut', 'py_unpaid', 'py_unpaid_cut', 'py_cut', 'py_net', 'h_leave_days', 'h_excused_days', 'h_early_h', 'h_hours_dec', 'h_over_h'];
    const m = (f, v) => ({ f, v, money: true });
    const rows = pay.stats.map((s, i) => {
      const n = i + 2, ok = hasPay(s), r = payOf(s), c = (f, v) => (ok ? m(f, v) : '');
      return [s.e.code, empName(s.e), s.e.national_id || '', s.e.job_title || '', ok ? { v: r.salary, money: true } : '', daysIn(pay.month), c(`E${n}/F${n}`, r.day), c(`G${n}/${WORK_HOURS}`, r.hour), s.workdays, s.present,
        s.lateMin, c(`ROUND(K${n}*H${n}/60,2)`, r.late), s.absent, c(`ROUND(M${n}*G${n},2)`, r.absent), s.unpaid, c(`ROUND(O${n}*G${n},2)`, r.unpaid), c(`MIN(E${n},L${n}+N${n}+P${n})`, r.cut), c(`ROUND(E${n}-Q${n},2)`, r.net),
        s.leave, s.excused, dec(s.earlyMin), dec(s.worked), dec(s.over)];
    });
    if (rows.length) {
      const last = rows.length + 1, paid = pay.stats.filter(hasPay).map(payOf), tot = (col, k) => m(`SUM(${col}2:${col}${last})`, r2(paid.reduce((x, r) => x + r[k], 0)));
      rows.push(['', t('py_total'), '', '', tot('E', 'salary'), '', '', '', '', '', '', tot('L', 'late'), '', tot('N', 'absent'), '', tot('P', 'unpaid'), tot('Q', 'cut'), tot('R', 'net'), '', '', '', '', '']);
    }
    xdl(`${t('company')} - ${t('x_payroll')} ${pay.month}.xlsx`.replace(/[\\/:*?"<>|]/g, '-'), [{ name: t('sh_payroll'), headers: H.map(t), rows }]);
  }
  function exportEmployees() {
    const list = S().list.employees;
    xdl(`${t('company')} - ${t('emp_title')}.xlsx`, [{ name: t('emp_title'), headers: TPL.filter((c) => c[0] !== 'salary').map((c) => c[1]), rows: list.map((e) => [e.name, e.name_en || '', e.national_id || '', e.phone || '', e.email || '', e.job_title || '', e.department || '', e.code, offName(e.office_id), e.shift_start, e.shift_end, e.pin || '', e.active ? 1 : 0]) }]);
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
    ['shift_start', 'بداية الدوام / Shift start', /بداي|start/i], ['shift_end', 'نهاية الدوام / Shift end', /نهاي|end/i], ['pin', 'الرمز السري / PIN', /رمز|pin/i], ['active', 'نشط / Active', /نشط|active/i],
    ['salary', 'الراتب الشهري / Monthly salary', /راتب|أجر|salary|wage/i]];
  function mapColumns(header) {
    const used = new Set(), map = {};
    const norm = header.map((h) => String(h || '').trim());
    // exact template headers first, then keyword matches (name_en before name, etc.)
    TPL.forEach(([k, label]) => { const i = norm.indexOf(label); if (i >= 0) { map[k] = i; used.add(i); } });
    ['salary', 'name_en', 'national_id', 'phone', 'email', 'code', 'office', 'shift_start', 'shift_end', 'pin', 'job_title', 'department', 'active', 'name'].forEach((k) => {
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
