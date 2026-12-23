/* Uslub Al-Umran · HR dashboard: today, employees, records, excuses, settings (reports live in reports.js). */
(function () {
  const U = window.U, I = window.I18N, t = I.t, esc = U.esc;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const TOKEN_KEY = 'usl.admin.token';
  const SITE = new URL('./', location.href).href;

  I.add({
    hr_dash: ['الموارد البشرية', 'Human Resources'],
    art_h: ['الحضور والانصراف، <em>بدقة هندسية.</em>', 'Attendance, <em>engineered precisely.</em>'],
    art_p: ['متابعة يومية للحضور داخل نطاق المكتب، تقارير شهرية جاهزة للرواتب، وأعذار موثقة في مكان واحد.', 'Daily presence verified at the office, payroll-ready monthly reports, and documented excuses in one place.'],
    a_login_h: ['لوحة الموارد البشرية', 'HR dashboard'], a_login_lead: ['سجّل الدخول لإدارة الحضور والموظفين', 'Sign in to manage attendance and staff'],
    a_user: ['اسم المستخدم', 'Username'], a_pass: ['كلمة المرور', 'Password'], a_forgot: ['نسيت كلمة المرور؟', 'Forgot password?'], a_emp_app: ['تطبيق الموظفين', 'Employee app'],
    nav_today: ['اليوم', 'Today'], nav_employees: ['الموظفون', 'Employees'], nav_records: ['السجلات', 'Records'], nav_reports: ['التقارير', 'Reports'],
    nav_excuses: ['الإجازات', 'Leave'], nav_settings: ['الإعدادات', 'Settings'],
    // today
    today_title: ['حضور اليوم', "Today's attendance"], day_title: ['الحضور', 'Attendance'],
    k_in: ['في المكتب الآن', 'In office now'], k_present: ['سجّلوا حضورهم', 'Checked in'], k_late: ['متأخرون', 'Late'], k_absent: ['لم يسجلوا', 'Not checked in'],
    k_excused: ['إجازة / عذر', 'Leave / excused'], k_rejects: ['محاولات خارج النطاق', 'Out-of-range attempts'], of_n: ['من {n}', 'of {n}'],
    f_all: ['الكل', 'All'], f_in: ['في المكتب', 'In office'], f_left: ['انصرفوا', 'Left'], f_late: ['متأخرون', 'Late'], f_absent: ['غائبون', 'Absent'],
    f_excused: ['إجازة / عذر', 'Leave / excused'], f_not_yet: ['لم يبدأ دوامهم', 'Not started'], f_rejects: ['محاولات مرفوضة', 'Refused attempts'],
    search_emp: ['ابحث بالاسم أو الهوية أو القسم', 'Search by name, ID or department'],
    col_emp: ['الموظف', 'Employee'], col_state: ['الحالة', 'Status'], col_in: ['الحضور', 'In'], col_out: ['الانصراف', 'Out'], col_worked: ['المدة', 'Worked'], col_dist: ['المسافة', 'Distance'],
    chart_title: ['آخر 14 يوماً', 'Last 14 days'], chart_on: ['في الوقت', 'On time'], chart_late: ['متأخر', 'Late'],
    office_card: ['المكتب', 'Office'], office_radius: ['نطاق التسجيل {r} م', 'Check-in area {r} m'], office_unset: ['لم يُحدد موقع المكتب بعد', 'Office location not set'], set_office: ['تحديد الموقع', 'Set location'],
    nobody: ['لا يوجد موظفون مطابقون', 'No matching employees'], no_emps: ['لم تُضف موظفين بعد', 'No employees yet'], add_first: ['أضف أول موظف', 'Add the first employee'],
    weekend_banner: ['هذا اليوم إجازة أسبوعية', 'This day is a weekend'],
    rejects_n: ['{n} محاولة مرفوضة', '{n} refused attempt(s)'],
    // setup
    setup_title: ['خطوات الإعداد', 'Finish setting up'], setup_sub: ['أكمل هذه الخطوات ليعمل النظام بالكامل', 'Complete these steps so everything works'],
    su_password: ['تغيير كلمة المرور المؤقتة', 'Change the temporary password'], su_office: ['تحديد موقع المكتب على الخريطة', 'Pin the office on the map'],
    su_recovery: ['إنشاء رمز الاسترداد الاحتياطي', 'Create a backup recovery code'], su_employees: ['إضافة الموظفين', 'Add employees'],
    // day detail
    dd_prints: ['البصمات', 'Check-ins & check-outs'], dd_none: ['لا توجد بصمات في هذا اليوم', 'No check-ins on this day'],
    dd_fix: ['تصحيح اليوم', 'Correct this day'], dd_fix_sub: ['للحالات مثل نسيان تسجيل الانصراف. يظهر التعديل في التقارير.', 'For cases like a forgotten check-out. Corrections are marked in reports.'],
    dd_in: ['وقت الحضور', 'Check-in time'], dd_out: ['وقت الانصراف', 'Check-out time'], dd_note: ['سبب التعديل', 'Reason'], dd_save: ['حفظ التصحيح', 'Save correction'],
    dd_saved: ['تم حفظ التصحيح', 'Correction saved'], dd_delete: ['حذف سجل اليوم', 'Delete this day'], dd_delete_q: ['حذف حضور هذا اليوم وصوره؟', "Delete this day's attendance and photos?"],
    dd_rejects: ['محاولات خارج النطاق', 'Out-of-range attempts'], dd_map: ['الخريطة', 'Map'], dd_from_office: ['من المكتب', 'from office'], dd_from: ['من', 'from'],
    by_hr: ['أُدخل من الموارد البشرية', 'Entered by HR'], in_word: ['حضور', 'In'], out_word: ['انصراف', 'Out'],
    r_out_of_range: ['خارج النطاق', 'Out of range'], r_location_weak: ['إشارة ضعيفة', 'Weak signal'],
    // employees
    emp_title: ['الموظفون', 'Employees'], emp_sub: ['{n} موظف نشط', '{n} active employees'],
    add_emp: ['إضافة موظف', 'Add employee'], import_x: ['استيراد Excel', 'Import Excel'], export_x: ['تصدير', 'Export'],
    col_id: ['رقم الهوية', 'ID number'], col_dept: ['القسم', 'Department'], col_hours: ['الدوام', 'Hours'], col_pin: ['الرمز السري', 'PIN'], col_status: ['الحالة', 'Status'],
    active: ['نشط', 'Active'], inactive: ['موقوف', 'Inactive'],
    f_name: ['الاسم (عربي)', 'Name (Arabic)'], f_name_en: ['الاسم (إنجليزي)', 'Name (English)'], f_nid: ['رقم الهوية / الإقامة', 'National ID / Iqama'],
    f_phone: ['الجوال', 'Mobile'], f_email: ['البريد الإلكتروني', 'Email'], f_job: ['المسمى الوظيفي', 'Job title'], f_dept: ['القسم', 'Department'], f_code: ['الرقم الوظيفي', 'Employee no.'],
    f_start: ['بداية الدوام', 'Shift start'], f_end: ['نهاية الدوام', 'Shift end'], f_pin: ['الرمز السري', 'PIN'], f_pin_hint: ['4 إلى 8 أرقام، يستخدمه الموظف للدخول', '4–8 digits; the employee signs in with it'],
    f_active: ['الحساب نشط ويستطيع تسجيل الحضور', 'Account active and can check in'], f_code_auto: ['يُنشأ تلقائياً', 'Automatic'],
    emp_new: ['موظف جديد', 'New employee'], emp_edit: ['تعديل بيانات الموظف', 'Edit employee'], emp_saved: ['تم الحفظ', 'Saved'],
    reset_pin: ['رمز جديد', 'New PIN'], reset_pin_q: ['إنشاء رمز سري جديد؟ سيُسجَّل خروج الموظف من جهازه.', 'Create a new PIN? The employee will be signed out.'],
    share_login: ['مشاركة بيانات الدخول', 'Share sign-in details'], share_text: ['مرحباً {name}\nرابط تطبيق الحضور: {url}\nرقم الهوية: {id}\nالرمز السري: {pin}', 'Hello {name}\nAttendance app: {url}\nID number: {id}\nPIN: {pin}'],
    whatsapp: ['واتساب', 'WhatsApp'], del_emp: ['حذف الموظف', 'Delete employee'], del_emp_q: ['حذف {name} وكل سجلاته وصوره نهائياً؟', 'Permanently delete {name} with all records and photos?'],
    deleted: ['تم الحذف', 'Deleted'], view_history: ['سجل الحضور', 'Attendance history'], pin_hidden: ['اضغط للإظهار', 'Tap to show'],
    login_card: ['بيانات الدخول', 'Sign-in details'],
    // records
    rec_title: ['سجل البصمات', 'Check-in log'], rec_sub: ['كل تسجيل مع الصورة والموقع', 'Every check-in with photo and location'],
    rec_from: ['من', 'From'], rec_to: ['إلى', 'To'], rec_emp: ['الموظف', 'Employee'], all_emps: ['كل الموظفين', 'All employees'], load_more: ['عرض المزيد', 'Load more'], rec_empty: ['لا توجد بصمات في هذه الفترة', 'No check-ins in this period'],
    // excuses
    ex_title: ['الأعذار', 'Excuses'], ex_sub: ['الإجازات المرضية والأعذار المرفوعة من الموظفين', 'Sick notes and excuses submitted by employees'],
    f_pending: ['قيد المراجعة', 'Pending'], f_approved: ['معتمدة', 'Approved'], f_rejected: ['مرفوضة', 'Rejected'],
    approve: ['اعتماد', 'Approve'], reject: ['رفض', 'Reject'], to_pending: ['إرجاع للمراجعة', 'Back to pending'], open_pdf: ['فتح المستند', 'Open document'],
    reject_note: ['سبب الرفض (يظهر للموظف)', 'Reason (shown to the employee)'], ex_none: ['لا توجد أعذار هنا', 'No excuses here'], ex_days: ['{n} يوم', '{n} day(s)'],
    ex_submitted: ['أُرسل {d}', 'Sent {d}'], ex_del_q: ['حذف هذا العذر ومستنده؟', 'Delete this excuse and its document?'], pages_n: ['{n} صفحة', '{n} page(s)'],
    // settings
    set_title: ['الإعدادات', 'Settings'],
    s_office: ['موقع المكتب ونطاق التسجيل', 'Office location & check-in area'],
    s_offices: ['المكاتب ونطاق التسجيل', 'Offices & check-in areas'],
    s_offices_d: ['لكل مكتب موقعه ونطاقه وجدول دوامه. يسجّل كل موظف حضوره في المكتب المعيّن له فقط (أو في أي مكتب إن لم يُعيَّن له مكتب).', 'Each office has its own pin, radius and weekly schedule. Employees check in only at their assigned office (or at any office if none is assigned).'],
    add_office: ['إضافة مكتب', 'Add office'], edit_office: ['تعديل المكتب', 'Edit office'], new_office: ['مكتب جديد', 'New office'],
    o_name: ['اسم المكتب (عربي)', 'Office name (Arabic)'], o_name_en: ['اسم المكتب (إنجليزي)', 'Office name (English)'], o_address: ['العنوان', 'Address'],
    o_emps: ['{n} موظف', '{n} employees'], o_sched: ['جدول الدوام الأسبوعي', 'Weekly schedule'], o_sched_d: ['يُحتسب التأخير من بداية الدوام لكل يوم. الأيام غير المحددة إجازة.', 'Lateness counts from each day’s start time. Unticked days are days off.'],
    o_del: ['حذف المكتب', 'Delete office'], o_del_q: ['حذف {o}؟ يصبح موظفوه بلا مكتب معيّن.', 'Delete {o}? Its employees become unassigned.'],
    o_no: ['لم تُضف أي مكاتب بعد', 'No offices yet'], o_open_google: ['فتح في خرائط Google', 'Open in Google Maps'],
    map_std: ['خريطة', 'Map'], map_sat: ['قمر صناعي', 'Satellite'], f_office: ['المكتب', 'Office'], any_office: ['أي مكتب', 'Any office'],
    f_anywhere: ['يُسمح له بتسجيل الحضور من أي مكان', 'May check in from anywhere'],
    f_anywhere_hint: ['للزيارات الميدانية أو حساب مراجعة App Store. يُسجَّل الموقع والمسافة كالمعتاد.', 'For field visits or the App Store review account. Location and distance are still recorded.'],
    f_salary: ['الراتب الشهري (ريال)', 'Monthly salary (SAR)'], f_salary_hint: ['لحساب الرواتب فقط، ولا يظهر للموظف في التطبيق.', 'For payroll only. Employees never see it in the app.'],
    f_mode: ['نظام الحضور', 'Attendance'],
    fm_normal: ['دوام محدد', 'Set hours'], fm_normal_d: ['يُحتسب التأخير من بداية الدوام.', 'Lateness counts from the start of the shift.'],
    fm_flexible: ['ساعات مرنة', 'Flexible hours'], fm_flexible_d: ['يسجّل حضوره في أي وقت، ولا يُحتسب عليه تأخير أو خروج مبكر. يوم العمل بدون أي تسجيل يُحتسب غياباً.', 'Checks in at any time and is never late or leaving early. A working day with no check-in still counts as absent.'],
    fm_none: ['بدون تسجيل حضور', 'No check-in needed'], fm_none_d: ['يبقى في السجلات فقط، ولا يُطلب منه تسجيل الحضور ولا يُحتسب متأخراً أو غائباً.', 'Stays in the records only. Not asked to check in, and never late or absent.'],
    f_custom: ['أوقات دوام خاصة لهذا الموظف', 'Custom hours for this employee'], f_custom_hint: ['بدونها يتبع الموظف جدول مكتبه.', 'Otherwise the employee follows the office schedule.'],
    all_offices: ['كل المكاتب', 'All offices'], in_now_n: ['{n} في المكتب الآن', '{n} in office now'], col_office: ['المكتب', 'Office'],
    s_defaults: ['الدوام الافتراضي', 'Default hours'], s_defaults_d: ['للموظفين غير المعيّنين لمكتب، ودقائق السماح قبل احتساب التأخير لجميع الموظفين.', 'For employees without an office, plus the grace minutes before lateness for everyone.'],
    sched_today: ['دوام اليوم: {h}', 'Today’s hours: {h}'],
    s_office_d: ['يُقبل الحضور والانصراف فقط من داخل هذه الدائرة. اسحب الدبوس أو الصق رابط الموقع من خرائط Google.', 'Check-in is accepted only inside this circle. Drag the pin or paste a Google Maps link.'],
    s_maplink: ['رابط خرائط Google', 'Google Maps link'], s_maplink_ph: ['https://maps.app.goo.gl/…', 'https://maps.app.goo.gl/…'], s_read_link: ['قراءة الرابط', 'Read link'],
    s_here: ['استخدم موقع هذا الجهاز', 'Use this device’s location'], s_radius: ['النطاق المسموح', 'Allowed radius'], s_label: ['اسم الموقع', 'Location name'],
    s_lat: ['خط العرض', 'Latitude'], s_lng: ['خط الطول', 'Longitude'], s_map_fail: ['تعذّر تحميل الخريطة. أدخل الإحداثيات يدوياً أو الصق رابط الموقع.', 'Map could not load. Enter coordinates or paste a link.'],
    s_radius_tip: ['ننصح بـ 150–250 م. تُراعى دقة GPS تلقائياً.', 'We suggest 150–250 m. GPS accuracy is taken into account automatically.'],
    s_hours: ['الدوام', 'Working hours'], s_hours_d: ['الأوقات الافتراضية للموظفين الجدد، ودقائق السماح قبل احتساب التأخير.', 'Defaults for new employees, and grace minutes before an arrival counts as late.'],
    s_grace: ['دقائق السماح', 'Grace minutes'], s_weekend: ['الإجازة الأسبوعية', 'Weekend days'], s_apply_all: ['تطبيق هذه الأوقات على جميع الموظفين الحاليين', 'Apply these hours to all current employees'],
    s_company: ['بيانات الشركة', 'Company'], s_company_ar: ['اسم الشركة (عربي)', 'Company name (Arabic)'], s_company_en: ['اسم الشركة (إنجليزي)', 'Company name (English)'], s_phone: ['هاتف الشركة', 'Company phone'],
    s_security: ['الأمان', 'Security'], s_username: ['اسم المستخدم للوحة', 'Dashboard username'], s_change_pw: ['تغيير كلمة المرور', 'Change password'],
    s_recovery: ['رمز الاسترداد الاحتياطي', 'Backup recovery code'], s_recovery_d: ['الطريقة الوحيدة لاستعادة الدخول إذا نسيت كلمة المرور. احفظه في مكان آمن.', 'The only way back in if you forget the password. Keep it somewhere safe.'],
    s_recovery_new: ['إنشاء رمز جديد', 'Create a new code'], s_recovery_has: ['يوجد رمز محفوظ', 'A code is saved'], s_recovery_none: ['لا يوجد رمز بعد', 'No code yet'],
    s_devices: ['الأجهزة المسجّل دخولها', 'Signed-in devices'], s_this_device: ['هذا الجهاز', 'This device'], s_end: ['إخراج', 'Sign out'], s_end_all: ['إخراج كل الأجهزة الأخرى', 'Sign out all other devices'],
    s_issues: ['مشكلات الموقع', 'Location issues'], s_issues_d: ['محاولات التسجيل المرفوضة لأنها خارج النطاق، ومشكلات الموقع والكاميرا على هواتف الموظفين.', 'Check-ins refused for being out of range, and location/camera problems on staff phones.'],
    s_no_issues: ['لا توجد مشكلات مسجّلة', 'No issues recorded'], s_appearance: ['المظهر واللغة', 'Appearance & language'], saved: ['تم الحفظ', 'Saved'],
    pw_current: ['كلمة المرور الحالية', 'Current password'], pw_new: ['كلمة المرور الجديدة', 'New password'], pw_new2: ['تأكيد كلمة المرور', 'Confirm password'],
    pw_mismatch: ['كلمتا المرور غير متطابقتين', 'Passwords do not match'], pw_changed: ['تم تغيير كلمة المرور', 'Password changed'],
    pw_force_t: ['اختر كلمة مرور جديدة', 'Choose a new password'], pw_force_d: ['أنت تستخدم كلمة مرور مؤقتة. اختر كلمة مرور خاصة بك (8 أحرف على الأقل).', 'You are using a temporary password. Choose your own (at least 8 characters).'],
    rc_title: ['رمز الاسترداد', 'Recovery code'], rc_save: ['انسخ هذا الرمز واحفظه في مكان آمن. لن يظهر مرة أخرى.', 'Copy this code and keep it safe. It will not be shown again.'],
    fg_title: ['استعادة الدخول', 'Recover access'],
    fg_help: ['أدخل رمز الاسترداد الذي حفظته من الإعدادات ← الأمان.', 'Enter the recovery code you saved from Settings → Security.'], fg_rc: ['رمز الاسترداد', 'Recovery code'],
    fg_done: ['تم تعيين كلمة المرور. سجّل الدخول الآن.', 'Password set. Sign in now.'], fg_set: ['تعيين كلمة المرور', 'Set password'],
    wd0: ['الأحد', 'Sun'], wd1: ['الاثنين', 'Mon'], wd2: ['الثلاثاء', 'Tue'], wd3: ['الأربعاء', 'Wed'], wd4: ['الخميس', 'Thu'], wd5: ['الجمعة', 'Fri'], wd6: ['السبت', 'Sat'],
    signout_q: ['تسجيل الخروج من لوحة الموارد البشرية؟', 'Sign out of the HR dashboard?'],
    lv_title: ['الإجازات والأعذار', 'Leave & excuses'], lv_sub: ['طلبات الإجازة، الأعذار الطبية، والإجازات الرسمية والمطوّلة', 'Leave requests, sick notes, and public holidays & long weekends'],
    lt_permits: ['الاستئذان والمهمات', 'Permission & missions'], pm_none: ['لا توجد طلبات استئذان أو مهمات', 'No permission or mission requests'], pm_from_office: ['{d} من {o}', '{d} from {o}'], pm_map: ['فتح في خرائط Google', 'Open in Google Maps'], pm_del_q: ['حذف هذا الطلب؟', 'Delete this request?'],
    pm_note: ['ملاحظة للموظف (اختياري)', 'Note to the employee (optional)'], pm_reason: ['سبب الرفض (يظهر للموظف)', 'Reason for rejecting (the employee sees it)'],
    lt_requests: ['طلبات الإجازة', 'Leave requests'], lt_notes: ['الأعذار الطبية', 'Sick notes'], lt_holidays: ['الإجازات الرسمية والمطوّلة', 'Holidays & long weekends'],
    f_upcoming: ['القادمة', 'Upcoming'], lv_add: ['إضافة إجازة لموظف', 'Add leave for an employee'], lv_add_d: ['مثلاً عندما يطلب الموظف إجازة شفهياً. تُعتمد مباشرة.', 'For example when an employee asks in person. It is approved right away.'],
    lv_emp: ['الموظف', 'Employee'], lv_kind: ['نوع الإجازة', 'Leave type'], lv_reason: ['السبب', 'Reason'], lv_none: ['لا توجد طلبات هنا', 'No requests here'],
    lv_by_hr: ['أضافتها الموارد البشرية', 'Added by HR'], lv_requested: ['طُلبت {d}', 'Requested {d}'], lv_reject_reason: ['سبب الرفض (يظهر للموظف) *', 'Reason (shown to the employee) *'],
    lv_approve_note: ['ملاحظة للموظف (اختياري)', 'Note to the employee (optional)'], lv_del_q: ['حذف هذه الإجازة؟', 'Delete this leave?'], lv_saved: ['تمت إضافة الإجازة', 'Leave added'],
    'e.reason_required': ['اكتب سبب الرفض', 'Write the reason'], 'e.leave_overlap': ['يوجد طلب إجازة آخر في نفس الأيام', 'There is already leave on those days'],
    lv_annual: ['إجازة سنوية', 'Annual leave'], lv_emergency: ['إجازة اضطرارية', 'Emergency leave'], lv_unpaid: ['إجازة بدون راتب', 'Unpaid leave'], lv_other: ['أخرى', 'Other'],
    hd_add: ['إضافة إجازة رسمية / مطوّلة', 'Add holiday / long weekend'], hd_edit: ['تعديل الإجازة', 'Edit holiday'], hd_name: ['الاسم (عربي)', 'Name (Arabic)'], hd_name_en: ['الاسم (إنجليزي)', 'Name (English)'],
    hd_office: ['تشمل', 'Applies to'], hd_all: ['جميع المكاتب', 'All offices'], hd_none: ['لا توجد إجازات رسمية مضافة', 'No holidays added'], hd_past: ['السابقة', 'Past'],
    hd_d: ['أيام إجازة لكل الموظفين أو لمكتب واحد، مثل اليوم الوطني أو إجازة مطوّلة بعد العيد. لا تُحتسب غياباً.', 'Days off for everyone or one office, like National Day or a long weekend after Eid. They never count as absence.'],
    hd_del_q: ['حذف هذه الإجازة الرسمية؟', 'Delete this holiday?'], hd_days: ['{n} يوم', '{n} day(s)'],
    o_shifts: ['الدوام المرن (يختار الموظف يومياً)', 'Flexible shifts (employee picks daily)'],
    o_shifts_d: ['أضف أكثر من خيار (مثل 10–6 أو 11–7) ليختار الموظف دوامه كل يوم من التطبيق، ويُحتسب التأخير حسب اختياره. اتركها فارغة لدوام واحد حسب الجدول.', 'Add several options (e.g. 10–6 or 11–7): employees pick each day in the app and lateness follows their pick. Leave empty for one fixed shift from the schedule.'],
    o_add_shift: ['إضافة خيار', 'Add option'], shift_word: ['الدوام', 'Shift'], shift_opts: ['خيارات: {s}', 'Options: {s}'],
  });

  const NAV = [['today', 'grid'], ['employees', 'users'], ['records', 'camera'], ['reports', 'chart'], ['excuses', 'doc'], ['settings', 'gear']];
  const state = { token: U.store.get(TOKEN_KEY), view: 'today', date: null, ov: null, list: null, filter: 'all', q: '', empQ: '', pending: 0,
    rec: null, ex: { status: 'pending', items: null, next: null }, tz: 'Asia/Riyadh', office: '' };

  ['#artMark', '#formMark', '#sideMark', '#topMark'].forEach((s) => { const el = $(s); if (el) el.outerHTML = U.MARK; });
  I.apply();
  $('[data-t="art_h"]').innerHTML = t('art_h');

  /* ───────── access ───────── */
  async function call(action, args) {
    try { return await U.rpc(action, Object.assign({ p_token: state.token }, args || {})); } catch (e) {
      if (e.code === 'unauthorized') { signOut(true); }
      throw e;
    }
  }
  const fail = (e) => { if (e && e.code !== 'unauthorized') U.toast(U.errorText(e), 'bad'); };

  function showLogin() {
    $('#aApp').classList.add('hidden'); $('#aLogin').classList.remove('hidden');
    const u = U.store.get('usl.admin.user'); if (u) $('#aUser').value = u;
    setTimeout(() => (u ? $('#aPass') : $('#aUser')).focus(), 200);
  }
  async function showApp() {
    $('#aLogin').classList.add('hidden'); $('#aApp').classList.remove('hidden');
    drawNav();
    try { await ensureList(); } catch (e) { return fail(e); }
    go(state.view, true);
    if (state.list.settings.must_change_password) forceChange();
    refreshPending();
  }
  $('#aLoginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('#aLoginBtn'); U.busy(btn, true);
    try {
      const r = await U.rpc('admin_login', { p_username: $('#aUser').value.trim(), p_password: $('#aPass').value });
      state.token = r.token; U.store.set(TOKEN_KEY, r.token); U.store.set('usl.admin.user', $('#aUser').value.trim());
      state.tmpPass = r.must_change_password ? $('#aPass').value : null;
      $('#aPass').value = '';
      await showApp();
    } catch (e) {
      const f = $('#aLoginForm'); f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
      U.toast(U.errorText(e), 'bad');
    } finally { U.busy(btn, false); }
  });
  $('#aForgot').onclick = forgotSheet;
  function signOut(expired) {
    if (state.token && !expired) U.rpc('admin_logout', { p_token: state.token }).catch(() => {});
    U.store.del(TOKEN_KEY); state.token = null; state.list = null; state.ov = null;
    showLogin();
    if (expired) U.toast(t('e.unauthorized'));
  }

  function forgotSheet() {
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Recovery</span><h3 style="margin-top:6px">${esc(t('fg_title'))}</h3><p class="muted small" style="margin-top:6px">${esc(t('fg_help'))}</p></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <label class="field"><span>${esc(t('a_user'))}</span><input class="input ltr" id="fgUser" value="${esc($('#aUser').value.trim())}"></label>
      <label class="field"><span>${esc(t('fg_rc'))}</span><input class="input ltr" id="fgCode" placeholder="XXXX-XXXX-XXXX" autocapitalize="characters" autocomplete="off"></label>
      <label class="field"><span>${esc(t('pw_new'))}</span><input class="input ltr" id="fgPw" type="password" autocomplete="new-password"></label>
      <button class="btn block" id="fgSet">${esc(t('fg_set'))}</button>`, (el, close) => {
      const b = $('#fgSet', el);
      b.onclick = async () => {
        U.busy(b, true);
        try {
          const r = await U.rpc('admin_recover', { p_username: $('#fgUser', el).value.trim(), p_code: $('#fgCode', el).value, p_new_password: $('#fgPw', el).value });
          close(); U.toast(t('fg_done'), 'ok');
          showRecoveryCode(r.recovery_code);
        } catch (e) { U.busy(b, false); fail(e); }
      };
    });
  }
  function showRecoveryCode(code) {
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Recovery code</span><h3 style="margin-top:6px">${esc(t('rc_title'))}</h3></div></div>
      <p class="muted small">${esc(t('rc_save'))}</p><div class="code-box">${esc(code)}</div>
      <div class="grid-2"><button class="btn ghost" id="rcCopy">${esc(t('copy'))}</button><button class="btn" data-close>${esc(t('close'))}</button></div>`,
    (el) => { $('#rcCopy', el).onclick = () => U.copyText(code); });
  }
  function forceChange() {
    passwordSheet(true);
  }
  function passwordSheet(forced) {
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Security</span><h3 style="margin-top:6px">${esc(t(forced ? 'pw_force_t' : 's_change_pw'))}</h3>
      ${forced ? `<p class="muted small" style="margin-top:6px">${esc(t('pw_force_d'))}</p>` : ''}</div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <label class="field ${forced && state.tmpPass ? 'hidden' : ''}"><span>${esc(t('pw_current'))}</span><input class="input ltr" id="pwCur" type="password" autocomplete="current-password" value="${esc(forced && state.tmpPass ? state.tmpPass : '')}"></label>
      <label class="field"><span>${esc(t('pw_new'))}</span><input class="input ltr" id="pwNew" type="password" autocomplete="new-password" autofocus></label>
      <label class="field"><span>${esc(t('pw_new2'))}</span><input class="input ltr" id="pwNew2" type="password" autocomplete="new-password"></label>
      <button class="btn block" id="pwSave">${esc(t('save'))}</button>`, (el, close) => {
      $('#pwSave', el).onclick = async (ev) => {
        if ($('#pwNew', el).value !== $('#pwNew2', el).value) return U.toast(t('pw_mismatch'), 'bad');
        const b = ev.currentTarget; U.busy(b, true);
        try {
          await call('admin_change_password', { p_current: $('#pwCur', el).value, p_new: $('#pwNew', el).value });
          state.tmpPass = null; close(); U.toast(t('pw_changed'), 'ok');
          await ensureList(true); if (state.view === 'today' || state.view === 'settings') render();
        } catch (e) { U.busy(b, false); fail(e); }
      };
    });
  }

  /* ───────── shell ───────── */
  function drawNav() {
    const item = ([k, ic]) => `<button data-nav="${k}" class="${state.view === k ? 'on' : ''}">${U.ICONS[ic]}<span>${esc(t('nav_' + k))}</span>${k === 'excuses' && state.pending ? `<span class="badge num">${state.pending}</span>` : ''}</button>`;
    $('#nav').innerHTML = NAV.map(item).join('');
    $('#mnav').innerHTML = NAV.map(item).join('');
    $$('[data-nav]').forEach((b) => { b.onclick = () => go(b.dataset.nav); });
    $('#sideOut').innerHTML = `${U.ICONS.logout}${esc(t('sign_out'))}`;
    $('#sideOut').onclick = async () => { if (await U.confirmSheet(t('signout_q'), '', t('sign_out'))) signOut(); };
  }
  function go(view, force) {
    if (state.view === view && !force) return;
    state.view = view;
    drawNav();
    render();
    window.scrollTo({ top: 0 });
  }
  function render() {
    const v = $('#view');
    v.classList.remove('fade-in'); void v.offsetWidth; v.classList.add('fade-in');
    const fn = { today: renderToday, employees: renderEmployees, records: renderRecords, reports: () => A.reports.render(v), excuses: renderExcuses, settings: renderSettings }[state.view];
    fn(v);
  }
  window.addEventListener('usl:lang', () => { if (state.token && state.list) { drawNav(); render(); } $('[data-t="art_h"]').innerHTML = t('art_h'); });

  async function ensureList(force) {
    if (!state.list || force) state.list = await call('admin_list');
    state.tz = state.list.settings.timezone || 'Asia/Riyadh';
    return state.list;
  }
  const sumPending = () => { state.pending = (state.pendingNotes || 0) + (state.pendingLeave || 0) + (state.pendingPermit || 0); drawNav(); };
  async function refreshPending() {
    try {
      const [x, l, p] = await Promise.all([call('admin_excuses', { p_status: 'pending', p_limit: 1 }), call('admin_leaves', { p_status: 'pending' }), call('admin_permits', { p_status: 'pending' })]);
      state.pendingNotes = x.pending; state.pendingLeave = l.pending; state.pendingPermit = p.pending; sumPending();
    } catch (e) {}
  }
  const head = (eyebrow, title, sub, actions) => `<div class="page-head"><div><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${actions || ''}</div></div>`;
  const avatar = (r, photo) => `<div class="avatar">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode(this.dataset.i))" data-i="${esc(U.initials(U.displayName(r)))}">` : esc(U.initials(U.displayName(r)))}</div>`;
  const skeleton = () => `<div class="card"><div class="skel" style="height:18px;width:40%"></div><div class="skel" style="height:14px;width:70%;margin-top:14px"></div><div class="skel" style="height:14px;width:55%;margin-top:10px"></div></div>`;
  function lightbox(src) {
    const d = document.createElement('div'); d.className = 'lightbox'; d.innerHTML = `<img src="${esc(src)}" alt="">`;
    d.onclick = () => d.remove(); document.body.appendChild(d);
  }

  /* ───────── TODAY ───────── */
  async function renderToday(v) {
    const s = state.list.settings;
    const today = U.todayISO(state.tz);
    const date = state.date || today;
    const title = date === today ? t('today_title') : U.fmtDate(date, { year: 'numeric' });
    v.innerHTML = head(new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), title, '',
      `<div class="date-nav"><button id="dPrev" aria-label="prev">${U.ICONS.chevronL}</button><input type="date" id="dPick" value="${date}" max="${today}" class="num"><button id="dNext" aria-label="next" ${date >= today ? 'disabled style="opacity:.3"' : ''}>${U.ICONS.chevron}</button></div>
       <button class="icon-btn" id="dRefresh" aria-label="${esc(t('refresh'))}">${U.ICONS.refresh}</button>`)
      + setupCard(s) + `<div id="tBody">${skeleton()}</div>`;
    const setDate = (d) => { state.date = d >= today ? null : d; state.ov = null; renderToday(v); };
    $('#dPrev').onclick = () => setDate(U.addDays(date, -1));
    $('#dNext').onclick = () => { if (date < today) setDate(U.addDays(date, 1)); };
    $('#dPick').onchange = (e) => { if (e.target.value) setDate(e.target.value); };
    $('#dRefresh').onclick = () => { state.ov = null; renderToday(v); };
    bindSetup(v);
    try {
      if (!state.ov || state.ov.date !== date) state.ov = await call('admin_overview', { p_date: date });
    } catch (e) { $('#tBody').innerHTML = `<div class="card empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.view !== 'today') return;
    drawToday();
  }
  function setupCard(s) {
    const su = s.setup || {};
    const items = [['password', su.password, 'pw'], ['office', su.office, 'settings'], ['employees', state.list.employees.length > 0, 'employees'],
      ['recovery', su.recovery, 'rc']];
    if (items.every((x) => x[1])) return '';
    return `<section class="card setup"><div class="card-head"><div class="ico">${U.ICONS.target}</div><div><h3>${esc(t('setup_title'))}</h3><div class="muted small">${esc(t('setup_sub'))}</div></div></div>
      ${items.map(([k, done, act]) => `<div class="it ${done ? 'done' : ''}"><span class="ck">${U.ICONS.check}</span><span class="tx">${esc(t('su_' + k))}</span>
        ${done ? '' : `<button class="btn soft sm" data-setup="${act}">${U.ICONS.chevron.replace('<svg', '<svg style="transform:var(--flip)"')}</button>`}</div>`).join('')}</section>`;
  }
  function bindSetup(v) {
    $$('[data-setup]', v).forEach((b) => { b.onclick = () => {
      const a = b.dataset.setup;
      if (a === 'pw') passwordSheet(!!state.tmpPass);
      else if (a === 'rc') recoverySheet();
      else go(a);
    }; });
  }

  function drawToday() {
    const o = state.ov;
    const offs = o.offices || [];
    if (state.office && !offs.some((x) => x.id === state.office) && state.office !== '_none') state.office = '';
    const rows = o.rows.filter((r) => !state.office || r.office_id === state.office || (state.office === '_none' && !r.office_id));
    const c = (f) => rows.filter(f).length;
    const k = { in: c((r) => r.state === 'in'), present: c((r) => r.check_in), late: c((r) => r.status === 'late'), absent: c((r) => r.state === 'absent'), excused: c(FILTERS.excused), rejects: rows.reduce((n, r) => n + (r.rejects || 0), 0) };
    const total = rows.filter((r) => r.state !== 'exempt').length;   // people who are expected to check in
    const pct = (n) => (total ? Math.round((n / total) * 100) : 0);
    const kpi = (key, cls, n, showOf) => `<button class="kpi ${cls} ${state.filter === key ? 'on' : ''}" data-f="${key}"><div class="k"><i></i>${esc(t('k_' + key))}</div>
      <div class="v num">${U.n(n)}${showOf ? ` <small>${esc(t('of_n', { n: U.n(total) }))}</small>` : ''}</div><div class="bar"><span data-w="${key === 'rejects' ? Math.min(100, n * 20) : pct(n)}"></span></div></button>`;
    $('#tBody').innerHTML = `
      ${o.weekend ? `<div class="note">${U.ICONS.info}<span>${esc(t('weekend_banner'))}</span></div>` : ''}
      ${offs.length > 1 ? `<div class="chips" style="margin-bottom:12px">${[['', t('all_offices')], ...offs.map((x) => [x.id, U.officeName(x)])].concat(o.rows.some((r) => !r.office_id) ? [['_none', t('any_office')]] : [])
        .map(([id, label]) => `<button class="chip ${state.office === id ? 'on' : ''}" data-office="${esc(id)}">${esc(label)}</button>`).join('')}</div>` : ''}
      <div class="kpis">${kpi('in', 'ok', k.in, true)}${kpi('present', '', k.present, true)}${kpi('late', 'warn', k.late)}${kpi('absent', 'bad', k.absent)}${kpi('excused', 'info', k.excused)}${kpi('rejects', 'gold', k.rejects)}</div>
      <div class="two">
        <section class="card">
          <div class="toolbar"><div class="search">${U.ICONS.search}<input class="input" id="tQ" placeholder="${esc(t('search_emp'))}" value="${esc(state.q)}"></div></div>
          <div class="chips" id="tChips" style="margin-bottom:8px"></div>
          <div id="tList"></div>
        </section>
        <div class="side-col">
          <section class="card"><div class="card-head"><h3 class="cap">${esc(t('chart_title'))}</h3><span class="spacer"></span>
            <span class="tiny muted row" style="gap:10px"><span class="row" style="gap:5px"><i style="width:8px;height:8px;border-radius:2px;background:var(--ink-2);display:inline-block"></i>${esc(t('chart_on'))}</span>
            <span class="row" style="gap:5px"><i style="width:8px;height:8px;border-radius:2px;background:var(--gold);display:inline-block"></i>${esc(t('chart_late'))}</span></span></div>
            <div class="chart">${o.days.map((d) => {
              const max = Math.max(1, total);
              return `<div class="col ${d.weekend ? 'we' : ''} ${d.d === o.date ? 'today' : ''}" title="${esc(d.d)} · ${d.present}/${d.late}"><div class="stack"><span class="p" data-h="${(d.present / max) * 100}"></span><span class="l" data-h="${(d.late / max) * 100}"></span></div>
                <div class="lbl num">${Number(d.d.slice(8))}</div></div>`; }).join('')}</div></section>
          <section class="card"><div class="card-head"><div class="ico">${U.ICONS.building}</div><h3>${esc(t('s_offices'))}</h3></div>
            ${offs.length ? `<div class="list">${offs.map((x) => `<div class="li"><div class="main"><div class="t">${esc(U.officeName(x))}</div>
              <div class="s">${esc(t('in_now_n', { n: U.n(o.rows.filter((r) => r.state === 'in' && r.at_office === x.id).length) }))} · ${esc(t('office_radius', { r: U.n(x.radius) }))}</div></div>
              <a class="icon-btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${x.lat},${x.lng}" aria-label="${esc(t('o_open_google'))}">${U.ICONS.pin}</a></div>`).join('')}</div>`
              : `<p class="muted small" style="margin-bottom:12px">${esc(t('office_unset'))}</p><button class="btn gold sm block" id="goOffice">${esc(t('set_office'))}</button>`}
          </section>
        </div>
      </div>`;
    requestAnimationFrame(() => {
      $$('.kpi .bar span').forEach((s2) => { s2.style.width = s2.dataset.w + '%'; });
      $$('.chart .stack span').forEach((s2) => { s2.style.height = s2.dataset.h + '%'; });
    });
    $$('.kpi').forEach((b) => { b.onclick = () => { state.filter = state.filter === b.dataset.f ? 'all' : b.dataset.f; drawToday(); }; });
    const gO = $('#goOffice'); if (gO) gO.onclick = () => go('settings');
    $$('[data-office]').forEach((b) => { b.onclick = () => { state.office = b.dataset.office; drawToday(); }; });
    $('#tQ').oninput = (e) => { state.q = e.target.value; drawTodayList(); };
    drawTodayList();
  }
  const FILTERS = {
    all: () => true, in: (r) => r.state === 'in', present: (r) => !!r.check_in, left: (r) => r.state === 'left', late: (r) => r.status === 'late',
    absent: (r) => r.state === 'absent', excused: (r) => ['excused', 'leave', 'holiday', 'mission', 'permission'].includes(r.state), not_yet: (r) => r.state === 'not_yet', rejects: (r) => r.rejects > 0,
  };
  function drawTodayList() {
    const o = state.ov, tz = o.timezone;
    const base = o.rows.filter((r) => (!state.office || r.office_id === state.office || (state.office === '_none' && !r.office_id))
      && U.match(state.q, [r.name, r.name_en, r.national_id, r.department, r.job_title, r.code]));
    const chips = ['all', 'in', 'left', 'late', 'absent', 'excused', 'not_yet', 'rejects'].map((f) => [f, base.filter(FILTERS[f]).length])
      .filter(([f, n]) => f === 'all' || n || state.filter === f);
    $('#tChips').innerHTML = chips.map(([f, n]) => `<button class="chip ${state.filter === f ? 'on' : ''}" data-c="${f}">${esc(t(f === 'present' ? 'k_present' : 'f_' + f))} <b class="num">${n}</b></button>`).join('');
    $$('#tChips .chip').forEach((b) => { b.onclick = () => { state.filter = b.dataset.c; $$('.kpi').forEach((k) => k.classList.toggle('on', k.dataset.f === state.filter)); drawTodayList(); }; });
    const ORDER = { in: 0, left: 1, not_yet: 2, absent: 3, mission: 4, permission: 4, leave: 4, excused: 5, holiday: 6, off: 7, before: 8, exempt: 9 };
    const rows = base.filter(FILTERS[state.filter] || FILTERS.all).sort((a, b) => (ORDER[a.state] - ORDER[b.state]) || String(a.check_in || '').localeCompare(String(b.check_in || '')) || U.displayName(a).localeCompare(U.displayName(b), I.lang));
    if (!o.rows.length) {
      $('#tList').innerHTML = `<div class="empty">${U.ICONS.users}<h4>${esc(t('no_emps'))}</h4><button class="btn gold sm" id="addFirst" style="margin-top:12px">${U.ICONS.plus}${esc(t('add_first'))}</button></div>`;
      $('#addFirst').onclick = () => employeeForm(null);
      return;
    }
    if (!rows.length) { $('#tList').innerHTML = `<div class="empty">${U.ICONS.search}<h4>${esc(t('nobody'))}</h4></div>`; return; }
    const subline = (r) => [r.department || r.job_title, r.attendance_mode === 'flexible' ? t('st_flexible') : '', ...(r.permits || []).map((p) => `${t('pk_' + p.kind)} ${p.time_from}–${p.time_to}`)].filter(Boolean).join(' · ');
    const stPill = (r) => {
      if (r.state === 'in' || r.state === 'left') return `${U.pill(r.state)}${r.status === 'late' ? ' ' + U.pill('late') : ''}`;
      return U.pill(r.state);
    };
    const worked = (r) => r.worked_minutes + (r.last_in && o.date === o.today ? Math.max(0, (Date.now() - Date.parse(r.last_in)) / 60000) : 0);
    $('#tList').innerHTML = `
      <div class="tbl-wrap only-desk"><table class="tbl"><thead><tr><th>${esc(t('col_emp'))}</th><th>${esc(t('col_state'))}</th><th>${esc(t('col_in'))}</th><th>${esc(t('col_out'))}</th><th>${esc(t('col_worked'))}</th><th class="r">${esc(t('col_dist'))}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="tap" data-emp="${r.id}"><td><div class="name">${avatar(r, r.in_photo_url)}<div><b>${esc(U.displayName(r))}</b><small>${esc(subline(r))}</small></div></div></td>
        <td>${stPill(r)}${r.rejects ? ` <span class="pill gold plain" title="${esc(t('rejects_n', { n: r.rejects }))}">${U.n(r.rejects)}×</span>` : ''}${r.edited ? ' <span class="pill info plain">HR</span>' : ''}</td>
        <td class="num">${U.fmtTime(r.check_in, tz)}${r.shift_start && (r.shifts || []).length > 1 ? `<small class="muted" style="display:block" dir="ltr">${esc(r.shift_start)}–${esc(r.shift_end)}</small>` : ''}</td><td class="num">${r.last_in ? '—' : U.fmtTime(r.check_out, tz)}</td>
        <td class="num">${r.check_in ? esc(U.fmtMinutes(worked(r))) : '—'}</td><td class="num r">${r.in_distance != null ? esc(U.fmtDistance(r.in_distance)) : '—'}</td></tr>`).join('')}</tbody></table></div>
      <div class="pcards only-phone">${rows.map((r) => `<div class="pcard" data-emp="${r.id}">${avatar(r, r.in_photo_url)}<div class="main2"><b>${esc(U.displayName(r))}</b>
        <small class="num">${r.check_in ? `${U.fmtTime(r.check_in, tz)} → ${r.last_in ? '…' : U.fmtTime(r.check_out, tz)} · ${esc(U.fmtMinutes(worked(r)))}` : esc(subline(r))}</small></div>
        <div class="end">${stPill(r)}${r.rejects ? `<span class="pill gold plain">${U.n(r.rejects)}×</span>` : ''}</div></div>`).join('')}</div>`;
    $$('#tList [data-emp]').forEach((el) => { el.onclick = () => dayDetail(el.dataset.emp, o.date); });
  }

  /* ───────── one employee's day ───────── */
  async function dayDetail(empId, date, onChange) {
    let d;
    try { d = await call('admin_day', { p_employee: empId, p_date: date }); } catch (e) { return fail(e); }
    const tz = state.tz, a = d.attendance;
    const hm = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz }) : '');
    U.sheet(`<div class="sheet-head">${avatar(d.employee)}<div style="flex:1;min-width:0"><span class="eyebrow">${esc(date)}</span><h3 style="margin-top:4px">${esc(U.displayName(d.employee))}</h3>
        <div class="muted small">${esc(U.fmtDate(date, { year: 'numeric' }))} · ${d.employee.attendance_mode !== 'normal' && !(a && a.shift_start) ? esc(t(d.employee.attendance_mode === 'none' ? 'st_exempt' : 'st_flexible')) : a && a.shift_start ? `${esc(t('shift_word'))} <span class="num" dir="ltr">${esc(a.shift_start)}–${esc(a.shift_end)}</span>`
          : d.shifts && d.shifts.length ? `${esc(t('col_hours'))} <span class="num" dir="ltr">${d.shifts.map((x) => esc(x.start) + '–' + esc(x.end)).join(' / ')}</span>` : esc(t('st_off'))}</div></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="stats3" style="display:grid;grid-template-columns:repeat(4,1fr);text-align:center;gap:6px;margin-bottom:6px">
        <div><div class="tiny muted">${esc(t('col_in'))}</div><b class="num">${a ? U.fmtTime(a.check_in, tz) : '—'}</b></div>
        <div><div class="tiny muted">${esc(t('col_out'))}</div><b class="num">${a && !a.last_in ? U.fmtTime(a.check_out, tz) : '—'}</b></div>
        <div><div class="tiny muted">${esc(t('col_worked'))}</div><b class="num">${a ? esc(U.fmtMinutes(a.worked_minutes)) : '—'}</b></div>
        <div><div class="tiny muted">${esc(t('col_state'))}</div>${U.pill(a ? a.status : (d.permits || []).some((p) => p.kind === 'mission') ? 'mission' : U.exemptOn(d.employee, date) ? 'exempt' : date < (state.list.settings.start_date || '') ? 'before' : d.employee.attendance_mode === 'flexible' && date === U.todayISO(tz) ? 'not_yet' : 'absent')}</div></div>
      ${a && a.edited ? `<div class="note">${U.ICONS.info}<span>${esc(t('edited_by_hr'))}${a.note ? ' · ' + esc(a.note) : ''}</span></div>` : ''}
      ${(d.permits || []).map((p) => `<div class="note">${p.kind === 'mission' ? U.ICONS.pin : U.ICONS.clock}<span>${esc(U.permitText(p))}${p.reason ? ' · ' + esc(p.reason) : ''}</span></div>`).join('')}
      <h3 class="cap" style="margin-top:16px">${esc(t('dd_prints'))}</h3>
      ${d.punches.length ? `<div class="punches">${d.punches.map((p) => `<div class="pc">${p.photo_url ? `<img src="${esc(p.photo_url)}" alt="" data-zoom="${esc(p.photo_url)}" loading="lazy">` : `<div class="noimg">${esc(t('by_hr'))}</div>`}
        <div class="bd"><b>${esc(t(p.type === 'in' ? 'in_word' : 'out_word'))} · <span class="num">${U.fmtTime(p.at, tz)}</span></b>
        <span class="muted tiny">${p.distance != null ? `${esc(U.fmtDistance(p.distance))} ${esc(t('dd_from'))} ${esc(U.officeName(d.offices.find((x) => x.id === p.office_id)) || t('office_card'))}` : ''}${p.accuracy ? ` · ±${U.n(p.accuracy)} ${esc(t('meters'))}` : ''}</span>
        ${p.lat != null ? `<div><a class="tiny" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">${esc(t('dd_map'))} ↗</a></div>` : ''}</div></div>`).join('')}</div>`
        : `<p class="muted small" style="margin:8px 0 16px">${esc(t('dd_none'))}</p>`}
      ${d.rejects.length ? `<h3 class="cap">${esc(t('dd_rejects'))}</h3><div class="list" style="margin-bottom:14px">${d.rejects.map((r) => `<div class="li"><div class="main"><div class="t num">${U.fmtTime(r.at, tz)} · ${esc(t('r_' + r.reason))}</div>
        <div class="s num">${esc(U.fmtDistance(r.distance))} ${esc(t('dd_from_office'))} · ±${U.n(r.accuracy)} ${esc(t('meters'))}</div></div>
        ${r.lat != null ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${r.lat},${r.lng}">${esc(t('dd_map'))}</a>` : ''}</div>`).join('')}</div>` : ''}
      <div class="card flat" style="background:var(--surface-2)"><h3 style="font-size:15px">${esc(t('dd_fix'))}</h3><p class="muted small" style="margin:4px 0 14px">${esc(t('dd_fix_sub'))}</p>
        <div class="grid-2" style="margin-bottom:12px"><label class="field"><span>${esc(t('dd_in'))}</span><input class="input num" type="time" id="fxIn" value="${a ? hm(a.check_in) : esc((d.sched || d.employee).start || d.employee.shift_start)}"></label>
          <label class="field"><span>${esc(t('dd_out'))}</span><input class="input num" type="time" id="fxOut" value="${a && !a.last_in ? hm(a.check_out) : (a ? '' : esc((d.sched || {}).end || d.employee.shift_end))}"></label></div>
        ${d.shifts && d.shifts.length > 1 ? `<label class="field"><span>${esc(t('shift_word'))}</span><select class="input" id="fxShift">${d.shifts.map((x, i) => `<option value="${i}" ${a && a.shift_start === x.start ? 'selected' : ''}>${esc(x.start)} – ${esc(x.end)}</option>`).join('')}</select></label>` : ''}
        <label class="field"><span>${esc(t('dd_note'))}</span><input class="input" id="fxNote" maxlength="200" value="${esc((a && a.note) || '')}"></label>
        <div class="row wrap"><button class="btn" id="fxSave">${esc(t('dd_save'))}</button>${a ? `<button class="btn danger-ghost" id="fxDel">${U.ICONS.trash}${esc(t('dd_delete'))}</button>` : ''}</div></div>`,
    (el, close) => {
      $$('[data-zoom]', el).forEach((img) => { img.onclick = () => lightbox(img.dataset.zoom); });
      const after = () => { state.ov = null; close(); if (onChange) onChange(); else if (state.view === 'today') renderToday($('#view')); };
      $('#fxSave', el).onclick = async (ev) => {
        const b = ev.currentTarget; U.busy(b, true);
        try { await call('admin_fix_day', { p_employee: empId, p_date: date, p_in: $('#fxIn', el).value, p_out: $('#fxOut', el).value || null, p_note: $('#fxNote', el).value.trim() || null, p_shift: $('#fxShift', el) ? Number($('#fxShift', el).value) : 0 }); U.toast(t('dd_saved'), 'ok'); after(); }
        catch (e) { U.busy(b, false); fail(e); }
      };
      const del = $('#fxDel', el);
      if (del) del.onclick = async () => {
        if (!(await U.confirmSheet(t('dd_delete_q'), '', t('delete')))) return;
        try { await call('admin_delete_day', { p_employee: empId, p_date: date }); U.toast(t('deleted'), 'ok'); after(); } catch (e) { fail(e); }
      };
    }, null, 'wide');
  }

  /* ───────── EMPLOYEES ───────── */
  function renderEmployees(v) {
    const emps = state.list.employees;
    const active = emps.filter((e) => e.active).length;
    v.innerHTML = head('Staff directory', t('emp_title'), esc(t('emp_sub', { n: U.n(active) })),
      `<button class="btn ghost sm" id="eImport">${U.ICONS.upload}${esc(t('import_x'))}</button><button class="btn ghost sm" id="eExport">${U.ICONS.download}${esc(t('export_x'))}</button>
       <button class="btn gold sm" id="eAdd">${U.ICONS.plus}${esc(t('add_emp'))}</button>`)
      + `<section class="card"><div class="toolbar"><div class="search">${U.ICONS.search}<input class="input" id="eQ" placeholder="${esc(t('search_emp'))}" value="${esc(state.empQ)}"></div></div><div id="eList"></div></section>`;
    $('#eAdd').onclick = () => employeeForm(null);
    $('#eImport').onclick = () => A.reports.importSheet();
    $('#eExport').onclick = () => A.reports.exportEmployees();
    $('#eQ').oninput = (e) => { state.empQ = e.target.value; drawEmployees(); };
    drawEmployees();
  }
  const modePill = (e) => (e.attendance_mode === 'flexible' ? ' ' + U.pill('flexible') : e.attendance_mode === 'none' ? ' ' + U.pill('exempt') : '');
  function drawEmployees() {
    const rows = state.list.employees.filter((e) => U.match(state.empQ, [e.name, e.name_en, e.national_id, e.phone, e.department, e.job_title, e.code]))
      .sort((a, b) => (b.active - a.active) || U.displayName(a).localeCompare(U.displayName(b), I.lang));
    const el = $('#eList');
    if (!state.list.employees.length) { el.innerHTML = `<div class="empty">${U.ICONS.users}<h4>${esc(t('no_emps'))}</h4></div>`; return; }
    if (!rows.length) { el.innerHTML = `<div class="empty">${U.ICONS.search}<h4>${esc(t('nobody'))}</h4></div>`; return; }
    el.innerHTML = `<div class="tbl-wrap only-desk"><table class="tbl"><thead><tr><th>${esc(t('col_emp'))}</th><th>${esc(t('col_id'))}</th><th>${esc(t('col_dept'))}</th><th>${esc(t('col_office'))}</th><th>${esc(t('col_pin'))}</th><th>${esc(t('col_status'))}</th></tr></thead>
      <tbody>${rows.map((e) => `<tr class="tap" data-edit="${e.id}"><td><div class="name">${avatar(e)}<div><b>${esc(U.displayName(e))}</b><small>${esc(e.job_title || '')}</small></div></div></td>
        <td class="num ltr">${esc(e.national_id || '—')}</td><td>${esc(e.department || '—')}</td><td>${esc(U.officeName(state.list.offices.find((x) => x.id === e.office_id)) || t('any_office'))}${e.attendance_mode === 'normal' && (e.custom_hours || !e.office_id) ? ` <small class="muted num" dir="ltr">${esc(e.shift_start)}–${esc(e.shift_end)}</small>` : ''}</td>
        <td><button class="link-btn pin-cell num" data-pin="${esc(e.pin || '')}" title="${esc(t('pin_hidden'))}">••••</button></td>
        <td>${e.active ? `<span class="pill ok">${esc(t('active'))}</span>` : `<span class="pill">${esc(t('inactive'))}</span>`}${modePill(e)}</td></tr>`).join('')}</tbody></table></div>
      <div class="pcards only-phone">${rows.map((e) => `<div class="pcard" data-edit="${e.id}">${avatar(e)}<div class="main2"><b>${esc(U.displayName(e))}</b><small>${esc([e.job_title, U.officeName(state.list.offices.find((x) => x.id === e.office_id))].filter(Boolean).join(' · '))}</small></div>
        <div class="end">${e.active ? '' : `<span class="pill">${esc(t('inactive'))}</span>`}${modePill(e)}<small class="num muted ltr">${esc(e.national_id || '')}</small></div></div>`).join('')}</div>`;
    $$('#eList [data-pin]').forEach((b) => { b.onclick = (ev) => { ev.stopPropagation(); b.textContent = b.textContent === '••••' ? (b.dataset.pin || '—') : '••••'; }; });
    $$('#eList [data-edit]').forEach((r) => { r.onclick = () => employeeForm(state.list.employees.find((e) => e.id === r.dataset.edit)); });
  }
  const randomPin = () => String(1000 + Math.floor(Math.random() * 9000));
  function employeeForm(emp) {
    const s = state.list.settings, isNew = !emp, e = emp || { shift_start: s.default_start, shift_end: s.default_end, active: true };
    const depts = Array.from(new Set(state.list.employees.map((x) => x.department).filter(Boolean)));
    U.sheet(`<div class="sheet-head">${isNew ? '' : avatar(e)}<div style="flex:1"><span class="eyebrow">${isNew ? 'New employee' : esc(e.code)}</span><h3 style="margin-top:4px">${esc(isNew ? t('emp_new') : U.displayName(e))}</h3></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_name'))} *</span><input class="input" id="fName" value="${esc(e.name || '')}" dir="rtl"></label>
        <label class="field"><span>${esc(t('f_name_en'))}</span><input class="input" id="fNameEn" value="${esc(e.name_en || '')}" dir="ltr"></label></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_nid'))} *</span><input class="input ltr num" id="fNid" inputmode="numeric" maxlength="10" value="${esc(e.national_id || '')}"></label>
        <label class="field"><span>${esc(t('f_phone'))}</span><input class="input ltr num" id="fPhone" inputmode="tel" value="${esc(e.phone || '')}" placeholder="05xxxxxxxx"></label></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_job'))}</span><input class="input" id="fJob" value="${esc(e.job_title || '')}"></label>
        <label class="field"><span>${esc(t('f_dept'))}</span><input class="input" id="fDept" list="deptList" value="${esc(e.department || '')}"><datalist id="deptList">${depts.map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_email'))}</span><input class="input ltr" id="fEmail" type="email" value="${esc(e.email || '')}"></label>
        <label class="field"><span>${esc(t('f_code'))}</span><input class="input ltr num" id="fCode" value="${esc(e.code || '')}" placeholder="${esc(t('f_code_auto'))}"></label></div>
      <label class="field"><span>${esc(t('f_salary'))}</span><input class="input ltr num" id="fSalary" inputmode="decimal" autocomplete="off" value="${e.salary == null ? '' : esc(e.salary)}"><small class="field-hint">${esc(t('f_salary_hint'))}</small></label>
      <div class="field" role="radiogroup" aria-label="${esc(t('f_mode'))}"><span>${esc(t('f_mode'))}</span><div class="modes">${['normal', 'flexible', 'none'].map((m) => `<label class="mode"><input type="radio" name="fMode" value="${m}" ${(e.attendance_mode || 'normal') === m ? 'checked' : ''}>
        <span><b>${esc(t('fm_' + m))}</b><small>${esc(t('fm_' + m + '_d'))}</small></span></label>`).join('')}</div></div>
      <label class="field"><span>${esc(t('f_office'))}</span><select class="input" id="fOffice"><option value="">${esc(t('any_office'))}</option>
        ${state.list.offices.map((x) => `<option value="${x.id}" ${e.office_id === x.id ? 'selected' : ''}>${esc(U.officeName(x))}</option>`).join('')}</select>
        <div class="field-hint" id="fOfficeSched"></div></label>
      <label class="check" style="margin-bottom:12px"><input type="checkbox" id="fCustom" ${e.custom_hours ? 'checked' : ''}>${esc(t('f_custom'))}</label>
      <div class="grid-2" id="fHours" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_start'))}</span><input class="input num" type="time" id="fStart" value="${esc(e.shift_start)}"></label>
        <label class="field"><span>${esc(t('f_end'))}</span><input class="input num" type="time" id="fEnd" value="${esc(e.shift_end)}"></label></div>
      <label class="field"><span>${esc(t('f_pin'))}${isNew ? ' *' : ''}</span><input class="input ltr num pin-cell" id="fPin" inputmode="numeric" maxlength="8" value="${isNew ? randomPin() : esc(e.pin || '')}">
        <small class="field-hint">${esc(t('f_pin_hint'))}</small></label>
      <label class="check" style="margin-bottom:6px"><input type="checkbox" id="fActive" ${e.active ? 'checked' : ''}>${esc(t('f_active'))}</label>
      <label class="check" style="margin-bottom:4px"><input type="checkbox" id="fAnywhere" ${e.geofence_exempt ? 'checked' : ''}>${esc(t('f_anywhere'))}</label>
      <small class="field-hint" style="margin:0 0 18px 28px">${esc(t('f_anywhere_hint'))}</small>
      <button class="btn block" id="fSave">${esc(t('save'))}</button>
      ${isNew ? '' : `<div class="row wrap" style="margin-top:12px">
        <button class="btn ghost sm" id="fShare">${U.ICONS.share}${esc(t('share_login'))}</button>
        <button class="btn ghost sm" id="fHist">${U.ICONS.calendar}${esc(t('view_history'))}</button>
        <button class="btn ghost sm" id="fLeave">${U.ICONS.calendar}${esc(t('lv_add'))}</button>
        <span class="spacer"></span><button class="btn danger-ghost sm" id="fDel">${U.ICONS.trash}${esc(t('del_emp'))}</button></div>`}`, (el, close) => {
      const syncHours = () => {
        const off = state.list.offices.find((x) => x.id === $('#fOffice', el).value);
        $('#fOfficeSched', el).innerHTML = off ? schedSummary(off.schedule) + ((off.shifts || []).length > 1 ? `<div class="small" style="color:var(--gold-ink)">${esc(t('shift_opts', { s: off.shifts.map((v) => v.join('–')).join(' / ') }))}</div>` : '') : '';
        const normal = $('[name=fMode]:checked', el).value === 'normal', custom = normal && (!off || $('#fCustom', el).checked);
        $('#fOfficeSched', el).classList.toggle('hidden', !normal);
        $('#fCustom', el).closest('label').classList.toggle('hidden', !off || !normal);
        $('#fHours', el).classList.toggle('hidden', !custom);
      };
      $('#fOffice', el).onchange = syncHours; $('#fCustom', el).onchange = syncHours; $$('[name=fMode]', el).forEach((r) => { r.onchange = syncHours; }); syncHours();
      $('#fSave', el).onclick = async (ev) => {
        const b = ev.currentTarget;
        const p = { name: $('#fName', el).value.trim(), name_en: $('#fNameEn', el).value.trim(), national_id: U.toDigits($('#fNid', el).value), phone: $('#fPhone', el).value.trim(),
          job_title: $('#fJob', el).value.trim(), department: $('#fDept', el).value.trim(), email: $('#fEmail', el).value.trim(), shift_start: $('#fStart', el).value, shift_end: $('#fEnd', el).value,
          active: $('#fActive', el).checked, geofence_exempt: $('#fAnywhere', el).checked, office_id: $('#fOffice', el).value || null, custom_hours: $('#fCustom', el).checked, attendance_mode: $('[name=fMode]:checked', el).value, salary: $('#fSalary', el).value.trim() };
        if ($('#fCode', el).value.trim()) p.code = $('#fCode', el).value.trim();
        const pin = U.toDigits($('#fPin', el).value);
        if (isNew || pin !== String(e.pin || '')) p.pin = pin;
        if (!isNew) p.id = e.id;
        U.busy(b, true);
        try {
          const saved = await call('admin_save_employee', { p });
          await ensureList(true); state.ov = null;
          close(); U.toast(t('emp_saved'), 'ok');
          if (state.view === 'employees') drawEmployees(); else render();
          if (isNew) shareLogin(saved, saved.pin);
        } catch (err) { U.busy(b, false); fail(err); }
      };
      if (isNew) return;
      $('#fShare', el).onclick = () => shareLogin(e, e.pin);
      $('#fHist', el).onclick = () => { close(); A.reports.historySheet(e); };
      $('#fLeave', el).onclick = () => { close(); leaveForm(e.id); };
      $('#fDel', el).onclick = async () => {
        if (!(await U.confirmSheet(t('del_emp_q', { name: U.displayName(e) }), '', t('delete')))) return;
        try { await call('admin_delete_employee', { p_id: e.id }); await ensureList(true); state.ov = null; close(); U.toast(t('deleted'), 'ok'); render(); } catch (err) { fail(err); }
      };
    }, null, 'wide');
  }
  function shareLogin(e, pin) {
    const text = t('share_text', { name: U.displayName(e), url: SITE, id: e.national_id || '', pin: pin || '' });
    const wa = e.phone ? String(e.phone).replace(/\D/g, '').replace(/^0(5\d{8})$/, '966$1') : '';
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Sign-in</span><h3 style="margin-top:6px">${esc(t('login_card'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="card flat" style="white-space:pre-line;font-size:14.5px;background:var(--surface-2)">${esc(text)}</div>
      <div class="grid-2" style="margin-top:14px"><button class="btn ghost" id="shCopy">${esc(t('copy'))}</button>
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${encodeURIComponent(text)}">${esc(t('whatsapp'))}</a></div>
      <button class="btn ghost block" id="shReset" style="margin-top:10px">${U.ICONS.key}${esc(t('reset_pin'))}</button>`, (el, close) => {
      $('#shCopy', el).onclick = () => U.copyText(text);
      $('#shReset', el).onclick = async () => {
        if (!(await U.confirmSheet(t('reset_pin_q'), '', t('reset_pin'), false))) return;
        try { const r = await call('admin_reset_pin', { p_id: e.id }); await ensureList(true); close(); shareLogin(e, r.pin); } catch (err) { fail(err); }
      };
    });
  }

  /* ───────── RECORDS (photos) ───────── */
  function renderRecords(v) {
    const today = U.todayISO(state.tz);
    if (!state.rec) state.rec = { from: U.addDays(today, -6), to: today, emp: '', items: null, next: null };
    const r = state.rec;
    const emps = state.list.employees.slice().sort((a, b) => U.displayName(a).localeCompare(U.displayName(b), I.lang));
    v.innerHTML = head('Check-in log', t('rec_title'), esc(t('rec_sub')), '')
      + `<section class="card" style="margin-bottom:14px"><div class="toolbar" style="margin:0">
        <label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_from'))}</span><input class="input num" type="date" id="rFrom" value="${r.from}" max="${today}"></label>
        <label class="field" style="margin:0;min-width:150px"><span>${esc(t('rec_to'))}</span><input class="input num" type="date" id="rTo" value="${r.to}" max="${today}"></label>
        <label class="field" style="margin:0;flex:1;min-width:200px"><span>${esc(t('rec_emp'))}</span><select class="input" id="rEmp"><option value="">${esc(t('all_emps'))}</option>
          ${emps.map((e) => `<option value="${e.id}" ${r.emp === e.id ? 'selected' : ''}>${esc(U.displayName(e))}</option>`).join('')}</select></label></div></section>
      <div id="rBody"></div>`;
    const reload = () => { r.from = $('#rFrom').value; r.to = $('#rTo').value; r.emp = $('#rEmp').value; r.items = null; loadRecords(); };
    ['#rFrom', '#rTo', '#rEmp'].forEach((s) => { $(s).onchange = reload; });
    loadRecords();
  }
  async function loadRecords(more) {
    const r = state.rec, body = $('#rBody');
    if (!more) { r.items = null; body.innerHTML = `<div class="rgrid">${'<div class="rcard"><div class="ph skel"></div><div class="bd"><div class="skel" style="height:14px"></div></div></div>'.repeat(4)}</div>`; }
    try {
      const res = await call('admin_punches', { p_from: r.from, p_to: r.to, p_employee: r.emp || null, p_before: more ? r.next : null, p_limit: 40 });
      r.items = (more ? r.items : []).concat(res.items); r.next = res.next_before;
    } catch (e) { body.innerHTML = `<div class="card empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.view !== 'records') return;
    if (!r.items.length) { body.innerHTML = `<div class="card empty">${U.ICONS.camera}<h4>${esc(t('rec_empty'))}</h4></div>`; return; }
    let last = '', html = '';
    r.items.forEach((p) => {
      if (p.work_date !== last) { last = p.work_date; html += `<div class="day-sep">${esc(U.fmtDate(p.work_date, { year: 'numeric' }))}</div>`; }
      html += `<div class="rcard" data-emp="${p.employee_id}" data-date="${p.work_date}"><div class="ph">${p.photo_url ? `<img src="${esc(p.photo_url)}" alt="" loading="lazy">` : '<span class="hr">HR</span>'}
        <span class="tag pill ${p.type === 'in' ? 'ok' : 'gold'}">${esc(t(p.type === 'in' ? 'in_word' : 'out_word'))}</span></div>
        <div class="bd"><b>${esc(U.displayName(p))}</b><small class="num">${U.fmtTime(p.at, state.tz)}${p.distance != null ? ' · ' + esc(U.fmtDistance(p.distance)) : ''}${p.source === 'hr' ? ' · HR' : ''}</small></div></div>`;
    });
    $('#rBody').innerHTML = `<div class="rgrid">${html}</div>${r.next ? `<div class="center" style="margin-top:16px"><button class="btn ghost" id="rMore">${esc(t('load_more'))}</button></div>` : ''}`;
    $$('#rBody .rcard').forEach((c) => { c.onclick = () => dayDetail(c.dataset.emp, c.dataset.date, () => loadRecords()); });
    const m = $('#rMore'); if (m) m.onclick = () => { U.busy(m, true); loadRecords(true); };
  }

  /* ───────── LEAVE & EXCUSES ───────── */
  const LEAVE_KINDS = ['annual', 'emergency', 'unpaid', 'other'];
  function renderExcuses(v) {
    if (!state.lvTab) state.lvTab = state.pendingPermit && !state.pendingLeave ? 'permits' : 'requests';
    const tab = state.lvTab;
    const badge = (n) => (n ? ` <b class="num" style="color:var(--warn)">${n}</b>` : '');
    v.innerHTML = head('Leave', t('lv_title'), esc(t('lv_sub')),
      tab === 'requests' ? `<button class="btn gold sm" id="lvAdd">${U.ICONS.plus}${esc(t('lv_add'))}</button>` : tab === 'holidays' ? `<button class="btn gold sm" id="hdAdd">${U.ICONS.plus}${esc(t('hd_add'))}</button>` : '')
      + `<div class="seg lv-tabs" style="margin-bottom:14px">${[['requests', t('lt_requests') + badge(state.pendingLeave)], ['permits', t('lt_permits') + badge(state.pendingPermit)], ['notes', t('lt_notes') + badge(state.pendingNotes)], ['holidays', t('lt_holidays')]]
        .map(([k, label]) => `<button class="${tab === k ? 'on' : ''}" data-lt="${k}">${label.replace(/^([^<]*)/, (m) => esc(m))}</button>`).join('')}</div><div id="lvBody"></div>`;
    $$('[data-lt]').forEach((b) => { b.onclick = () => { state.lvTab = b.dataset.lt; renderExcuses(v); }; });
    const body = $('#lvBody');
    if (tab === 'requests') { $('#lvAdd').onclick = () => leaveForm(); renderLeaveReqs(body); }
    else if (tab === 'permits') renderPermits(body);
    else if (tab === 'holidays') { $('#hdAdd').onclick = () => holidayForm(null); renderHolidays(body); }
    else renderNotes(body);
  }
  function renderNotes(body) {
    const x = state.ex;
    body.innerHTML = `<div class="chips" style="margin-bottom:14px">${['pending', 'approved', 'rejected', 'all'].map((s) => `<button class="chip ${x.status === s ? 'on' : ''}" data-s="${s}">${esc(t(s === 'all' ? 'f_all' : 'f_' + s))}${s === 'pending' && state.pendingNotes ? ` <b class="num">${state.pendingNotes}</b>` : ''}</button>`).join('')}</div>
      <section class="card" id="xList">${skeleton()}</section>`;
    $$('.chip[data-s]', body).forEach((b) => { b.onclick = () => { x.status = b.dataset.s; renderNotes(body); }; });
    loadExcuses();
  }
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3) + 1;
  const range = (a, b) => `${esc(U.fmtDate(a, { year: 'numeric' }))}${b !== a ? ' → ' + esc(U.fmtDate(b, { year: 'numeric' })) : ''}`;
  async function renderLeaveReqs(body) {
    if (!state.lvStatus) state.lvStatus = 'pending';
    const st = state.lvStatus;
    body.innerHTML = `<div class="chips" style="margin-bottom:14px">${['pending', 'upcoming', 'approved', 'rejected', 'all'].map((k) => `<button class="chip ${st === k ? 'on' : ''}" data-ls="${k}">${esc(t(k === 'all' ? 'f_all' : 'f_' + k))}${k === 'pending' && state.pendingLeave ? ` <b class="num">${state.pendingLeave}</b>` : ''}</button>`).join('')}</div>
      <section class="card" id="lvList">${skeleton()}</section>`;
    $$('[data-ls]', body).forEach((b) => { b.onclick = () => { state.lvStatus = b.dataset.ls; renderLeaveReqs(body); }; });
    let r;
    try { r = await call('admin_leaves', st === 'upcoming' ? { p_status: 'approved', p_scope: 'upcoming' } : { p_status: st === 'all' ? null : st }); }
    catch (e) { $('#lvList').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.pendingLeave !== r.pending) { state.pendingLeave = r.pending; sumPending(); }
    const el = $('#lvList'); if (!el) return;
    if (!r.items.length) { el.innerHTML = `<div class="empty">${U.ICONS.calendar}<h4>${esc(t('lv_none'))}</h4></div>`; return; }
    el.innerHTML = r.items.map((it) => `<div class="xcard"><div class="ico">${U.ICONS.calendar}</div><div class="bd">
      <div class="row wrap" style="gap:8px"><b>${esc(U.displayName(it))}</b>${U.pill(it.status)}<span class="pill plain">${esc(t('lv_' + it.kind))}</span>${it.created_by === 'hr' ? `<span class="pill info plain">${esc(t('lv_by_hr'))}</span>` : ''}</div>
      <div class="small num" style="margin-top:4px">${range(it.date_from, it.date_to)} · ${esc(t('ex_days', { n: U.n(daysBetween(it.date_from, it.date_to)) }))}</div>
      <div class="tiny muted">${esc(t('lv_requested', { d: U.fmtDate(it.created_at, { weekday: undefined, hour: 'numeric', minute: '2-digit' }, state.tz) }))}</div>
      ${it.reason ? `<div class="small" style="margin-top:6px">“${esc(it.reason)}”</div>` : ''}${it.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(it.review_note)}</div>` : ''}
      <div class="acts">${it.status !== 'approved' ? `<button class="btn sm" data-la="approved" data-id="${it.id}">${U.ICONS.check}${esc(t('approve'))}</button>` : ''}
        ${it.status !== 'rejected' ? `<button class="btn danger-ghost sm" data-la="rejected" data-id="${it.id}">${esc(t('reject'))}</button>` : ''}
        ${it.status !== 'pending' && it.created_by !== 'hr' ? `<button class="btn ghost sm" data-la="pending" data-id="${it.id}">${esc(t('to_pending'))}</button>` : ''}
        <button class="icon-btn" data-ldel="${it.id}" aria-label="${esc(t('delete'))}" style="margin-inline-start:auto">${U.ICONS.trash}</button></div></div></div>`).join('');
    $$('[data-la]', el).forEach((b) => { b.onclick = async () => {
      const status = b.dataset.la;
      let note = null;
      if (status !== 'pending') {
        note = await askText(t(status === 'rejected' ? 'reject' : 'approve'), t(status === 'rejected' ? 'lv_reject_reason' : 'lv_approve_note'), status === 'rejected');
        if (note === null) return;
      }
      U.busy(b, true);
      try { await call('admin_review_leave', { p_id: b.dataset.id, p_status: status, p_note: note }); state.ov = null; renderLeaveReqs(body); } catch (e) { U.busy(b, false); fail(e); }
    }; });
    $$('[data-ldel]', el).forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('lv_del_q'), '', t('delete')))) return;
      try { await call('admin_delete_leave', { p_id: b.dataset.ldel }); state.ov = null; renderLeaveReqs(body); } catch (e) { fail(e); }
    }; });
  }
  // Permission (استئذان) and work missions (مهمة عمل): HR approves, or rejects with a reason.
  async function renderPermits(body) {
    const st = state.pmStatus || 'pending';
    body.innerHTML = `<div class="chips" style="margin-bottom:14px">${['pending', 'approved', 'rejected', 'all'].map((k) => `<button class="chip ${st === k ? 'on' : ''}" data-ps="${k}">${esc(t(k === 'all' ? 'f_all' : 'f_' + k))}${k === 'pending' && state.pendingPermit ? ` <b class="num">${state.pendingPermit}</b>` : ''}</button>`).join('')}</div>
      <section class="card" id="pmList">${skeleton()}</section>`;
    $$('[data-ps]', body).forEach((b) => { b.onclick = () => { state.pmStatus = b.dataset.ps; renderPermits(body); }; });
    let r;
    try { r = await call('admin_permits', { p_status: st === 'all' ? null : st }); } catch (e) { const x = $('#pmList'); if (x) x.innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.pendingPermit !== r.pending) { state.pendingPermit = r.pending; sumPending(); }
    const el = $('#pmList'); if (!el) return;
    if (!r.items.length) { el.innerHTML = `<div class="empty">${U.ICONS.clock}<h4>${esc(t('pm_none'))}</h4></div>`; return; }
    el.innerHTML = r.items.map((it) => {
      const off = state.list.offices.find((o) => o.id === it.office_id), far = off && it.lat != null ? t('pm_from_office', { d: U.fmtDistance(U.distanceM(off.lat, off.lng, it.lat, it.lng)), o: U.officeName(off) }) : '';
      return `<div class="xcard"><div class="ico">${it.kind === 'mission' ? U.ICONS.pin : U.ICONS.clock}</div><div class="bd">
        <div class="row wrap" style="gap:8px"><b>${esc(U.displayName(it))}</b>${U.pill(it.status)}<span class="pill gold plain">${esc(t('pk_' + it.kind))}</span></div>
        <div class="small num" style="margin-top:4px">${range(it.date_from, it.date_to)} · <span dir="ltr">${esc(it.time_from)} – ${esc(it.time_to)}</span></div>
        <div class="tiny muted">${esc(t('lv_requested', { d: U.fmtDate(it.created_at, { weekday: undefined, hour: 'numeric', minute: '2-digit' }, state.tz) }))}</div>
        ${it.place ? `<div class="small" style="margin-top:6px"><b>${esc(it.place)}</b>${far ? ` <span class="muted">· ${esc(far)}</span>` : ''}</div>` : ''}${it.reason ? `<div class="small" style="margin-top:6px">“${esc(it.reason)}”</div>` : ''}
        ${it.lat != null ? `<div class="pm-map"><iframe title="${esc(it.place || '')}" src="https://maps.google.com/maps?q=${it.lat},${it.lng}&z=15&hl=${I.lang}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
          <a class="small bold" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${it.lat},${it.lng}">${esc(t('pm_map'))} ↗</a>` : ''}
        ${it.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(it.review_note)}</div>` : ''}
        <div class="acts">${it.status !== 'approved' ? `<button class="btn sm" data-pa="approved" data-id="${it.id}">${U.ICONS.check}${esc(t('approve'))}</button>` : ''}
          ${it.status !== 'rejected' ? `<button class="btn danger-ghost sm" data-pa="rejected" data-id="${it.id}">${esc(t('reject'))}</button>` : ''}
          <button class="icon-btn" data-pdel="${it.id}" aria-label="${esc(t('delete'))}" style="margin-inline-start:auto">${U.ICONS.trash}</button></div></div></div>`; }).join('');
    $$('[data-pa]', el).forEach((b) => { b.onclick = async () => {
      const no = b.dataset.pa === 'rejected', note = await askText(t(no ? 'reject' : 'approve'), t(no ? 'pm_reason' : 'pm_note'), no);
      if (note === null) return;
      U.busy(b, true);
      try { await call('admin_review_permit', { p_id: b.dataset.id, p_status: b.dataset.pa, p_note: note }); state.ov = null; renderPermits(body); } catch (e) { U.busy(b, false); fail(e); }
    }; });
    $$('[data-pdel]', el).forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('pm_del_q'), '', t('delete')))) return;
      try { await call('admin_delete_permit', { p_id: b.dataset.pdel }); state.ov = null; renderPermits(body); } catch (e) { fail(e); }
    }; });
  }
  // A short text prompt; resolves the text ('' allowed unless required) or null when cancelled.
  function askText(title, label, required) {
    return new Promise((res) => {
      let done = false;
      U.sheet(`<h3>${esc(title)}</h3><label class="field" style="margin-top:14px"><span>${esc(label)}</span><textarea class="input" id="atx" maxlength="300" autofocus></textarea></label>
        <div class="grid-2"><button class="btn ghost" data-close>${esc(t('cancel'))}</button><button class="btn ${required ? 'danger' : ''}" id="atxOk">${esc(t('confirm'))}</button></div>`,
      (s2, close) => { $('#atxOk', s2).onclick = () => {
        const v2 = $('#atx', s2).value.trim();
        if (required && !v2) { U.toast(t('e.reason_required'), 'bad'); return $('#atx', s2).focus(); }
        done = true; close(); res(v2);
      }; }, () => { if (!done) res(null); });
    });
  }
  function leaveForm(empId) {
    const today = U.todayISO(state.tz);
    const emps = state.list.employees.filter((e) => e.active).sort((a, b) => U.displayName(a).localeCompare(U.displayName(b), I.lang));
    U.sheet(`<div class="sheet-head"><div style="flex:1"><span class="eyebrow">Leave</span><h3 style="margin-top:4px">${esc(t('lv_add'))}</h3><p class="muted small" style="margin-top:4px">${esc(t('lv_add_d'))}</p></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <label class="field"><span>${esc(t('lv_emp'))} *</span><select class="input" id="lfEmp"><option value=""></option>${emps.map((e) => `<option value="${e.id}" ${empId === e.id ? 'selected' : ''}>${esc(U.displayName(e))}</option>`).join('')}</select></label>
      <label class="field"><span>${esc(t('lv_kind'))}</span><select class="input" id="lfKind">${LEAVE_KINDS.map((k) => `<option value="${k}">${esc(t('lv_' + k))}</option>`).join('')}</select></label>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('rec_from'))}</span><input class="input num" type="date" id="lfFrom" value="${today}"></label>
        <label class="field"><span>${esc(t('rec_to'))}</span><input class="input num" type="date" id="lfTo" value="${today}"></label></div>
      <label class="field"><span>${esc(t('lv_reason'))}</span><input class="input" id="lfReason" maxlength="300"></label>
      <button class="btn block" id="lfSave">${esc(t('save'))}</button>`, (el, close) => {
      $('#lfFrom', el).onchange = () => { if ($('#lfTo', el).value < $('#lfFrom', el).value) $('#lfTo', el).value = $('#lfFrom', el).value; };
      $('#lfSave', el).onclick = async (ev) => {
        if (!$('#lfEmp', el).value) return U.toast(t('e.missing_fields'), 'bad');
        const b = ev.currentTarget; U.busy(b, true);
        try {
          await call('admin_create_leave', { p_employee: $('#lfEmp', el).value, p_kind: $('#lfKind', el).value, p_from: $('#lfFrom', el).value, p_to: $('#lfTo', el).value, p_reason: $('#lfReason', el).value.trim() || null });
          close(); U.toast(t('lv_saved'), 'ok'); state.ov = null; state.lvStatus = 'upcoming'; if (state.view === 'excuses') render();
        } catch (e) { U.busy(b, false); fail(e); }
      };
    });
  }
  async function renderHolidays(body) {
    body.innerHTML = `<p class="muted small" style="margin:-4px 0 14px">${esc(t('hd_d'))}</p><section class="card" id="hdList">${skeleton()}</section>`;
    let r;
    try { r = await call('admin_holidays'); } catch (e) { $('#hdList').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    const el = $('#hdList'); if (!el) return;
    state.holidays = r.items;
    const today = U.todayISO(state.tz);
    const up = r.items.filter((h) => h.date_to >= today).sort((a, b) => (a.date_from < b.date_from ? -1 : 1)), past = r.items.filter((h) => h.date_to < today);
    const row = (h) => `<div class="li"><div class="main"><div class="t">${esc(I.lang === 'en' && h.name_en ? h.name_en : h.name)}</div>
      <div class="s num">${range(h.date_from, h.date_to)} · ${esc(t('hd_days', { n: U.n(daysBetween(h.date_from, h.date_to)) }))} · ${esc(h.office_id ? U.officeName(state.list.offices.find((o) => o.id === h.office_id)) : t('hd_all'))}</div></div>
      <button class="btn ghost sm" data-hedit="${h.id}">${U.ICONS.edit}${esc(t('edit'))}</button></div>`;
    el.innerHTML = r.items.length ? `<div class="list">${up.map(row).join('')}</div>${past.length ? `<h3 class="cap" style="margin:18px 0 4px">${esc(t('hd_past'))}</h3><div class="list" style="opacity:.75">${past.map(row).join('')}</div>` : ''}`
      : `<div class="empty">${U.ICONS.calendar}<h4>${esc(t('hd_none'))}</h4></div>`;
    $$('[data-hedit]', el).forEach((b) => { b.onclick = () => holidayForm(r.items.find((h) => h.id === b.dataset.hedit)); });
  }
  function holidayForm(h) {
    const today = U.todayISO(state.tz), isNew = !h;
    const x = h || { name: '', name_en: '', date_from: today, date_to: today, office_id: null };
    U.sheet(`<div class="sheet-head"><div style="flex:1"><span class="eyebrow">Holiday</span><h3 style="margin-top:4px">${esc(t(isNew ? 'hd_add' : 'hd_edit'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('hd_name'))} *</span><input class="input" id="hdN" dir="rtl" value="${esc(x.name)}" placeholder="إجازة اليوم الوطني"></label>
        <label class="field"><span>${esc(t('hd_name_en'))}</span><input class="input" id="hdNe" dir="ltr" value="${esc(x.name_en || '')}" placeholder="National Day"></label></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('rec_from'))}</span><input class="input num" type="date" id="hdF" value="${x.date_from}"></label>
        <label class="field"><span>${esc(t('rec_to'))}</span><input class="input num" type="date" id="hdT" value="${x.date_to}"></label></div>
      <label class="field"><span>${esc(t('hd_office'))}</span><select class="input" id="hdO"><option value="">${esc(t('hd_all'))}</option>${state.list.offices.map((o) => `<option value="${o.id}" ${x.office_id === o.id ? 'selected' : ''}>${esc(U.officeName(o))}</option>`).join('')}</select></label>
      <button class="btn block" id="hdSave">${esc(t('save'))}</button>
      ${isNew ? '' : `<button class="btn danger-ghost block" id="hdDel" style="margin-top:10px">${U.ICONS.trash}${esc(t('delete'))}</button>`}`, (el, close) => {
      $('#hdF', el).onchange = () => { if ($('#hdT', el).value < $('#hdF', el).value) $('#hdT', el).value = $('#hdF', el).value; };
      const after = () => { close(); state.ov = null; if (state.view === 'excuses') render(); };
      $('#hdSave', el).onclick = async (ev) => {
        const b = ev.currentTarget; U.busy(b, true);
        try { await call('admin_save_holiday', { p: { id: isNew ? undefined : x.id, name: $('#hdN', el).value.trim(), name_en: $('#hdNe', el).value.trim(), date_from: $('#hdF', el).value, date_to: $('#hdT', el).value, office_id: $('#hdO', el).value || null } }); U.toast(t('saved'), 'ok'); after(); }
        catch (e) { U.busy(b, false); fail(e); }
      };
      const d = $('#hdDel', el);
      if (d) d.onclick = async () => { if (!(await U.confirmSheet(t('hd_del_q'), '', t('delete')))) return; try { await call('admin_delete_holiday', { p_id: x.id }); after(); } catch (e) { fail(e); } };
    });
  }
  async function loadExcuses(more) {
    const x = state.ex;
    try {
      const r = await call('admin_excuses', { p_status: x.status === 'all' ? null : x.status, p_before: more ? x.next : null });
      x.items = (more ? x.items : []).concat(r.items); x.next = r.next_before;
      if (state.pendingNotes !== r.pending) { state.pendingNotes = r.pending; sumPending(); }
    } catch (e) { $('#xList').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.view !== 'excuses') return;
    const el = $('#xList');
    if (!x.items.length) { el.innerHTML = `<div class="empty">${U.ICONS.doc}<h4>${esc(t('ex_none'))}</h4></div>`; return; }
    el.innerHTML = x.items.map((it) => {
      const days = Math.round((Date.parse(it.date_to) - Date.parse(it.date_from)) / 86400e3) + 1;
      return `<div class="xcard"><div class="ico">${U.ICONS.doc}</div><div class="bd">
        <div class="row wrap" style="gap:8px"><b>${esc(U.displayName(it))}</b>${U.pill(it.status)}<span class="pill plain">${esc(t('ex_' + it.kind))}</span></div>
        <div class="small num" style="margin-top:4px">${esc(U.fmtDate(it.date_from, { year: 'numeric' }))}${it.date_to !== it.date_from ? ' → ' + esc(U.fmtDate(it.date_to, { year: 'numeric' })) : ''} · ${esc(t('ex_days', { n: U.n(days) }))}</div>
        <div class="tiny muted">${esc(t('ex_submitted', { d: U.fmtDate(it.created_at, { weekday: undefined, hour: 'numeric', minute: '2-digit' }, state.tz) }))} · ${esc(t('pages_n', { n: U.n(it.pages) }))}</div>
        ${it.note ? `<div class="small" style="margin-top:6px">“${esc(it.note)}”</div>` : ''}${it.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(it.review_note)}</div>` : ''}
        <div class="acts"><a class="btn ghost sm" href="${esc(it.url)}" target="_blank" rel="noopener">${U.ICONS.doc}${esc(t('open_pdf'))}</a>
          ${it.status !== 'approved' ? `<button class="btn sm" data-act="approved" data-id="${it.id}">${U.ICONS.check}${esc(t('approve'))}</button>` : ''}
          ${it.status !== 'rejected' ? `<button class="btn danger-ghost sm" data-act="rejected" data-id="${it.id}">${esc(t('reject'))}</button>` : ''}
          ${it.status !== 'pending' ? `<button class="btn ghost sm" data-act="pending" data-id="${it.id}">${esc(t('to_pending'))}</button>` : ''}
          <button class="icon-btn" data-del="${it.id}" aria-label="${esc(t('delete'))}" style="margin-inline-start:auto">${U.ICONS.trash}</button></div></div></div>`;
    }).join('') + (x.next ? `<div class="center" style="margin-top:12px"><button class="btn ghost" id="xMore">${esc(t('load_more'))}</button></div>` : '');
    $$('[data-act]', el).forEach((b) => { b.onclick = async () => {
      let note = null;
      if (b.dataset.act === 'rejected') {
        note = await new Promise((res) => {
          let done = false;
          U.sheet(`<h3>${esc(t('reject'))}</h3><label class="field" style="margin-top:14px"><span>${esc(t('reject_note'))}</span><input class="input" id="rjN" maxlength="200" autofocus></label>
            <div class="grid-2"><button class="btn ghost" data-close>${esc(t('cancel'))}</button><button class="btn danger" id="rjOk">${esc(t('reject'))}</button></div>`,
          (s, close) => { $('#rjOk', s).onclick = () => { done = true; const v2 = $('#rjN', s).value.trim(); close(); res(v2 || ''); }; }, () => { if (!done) res(null); });
        });
        if (note === null) return;
      }
      U.busy(b, true);
      try { await call('admin_review_excuse', { p_id: b.dataset.id, p_status: b.dataset.act, p_note: note }); loadExcuses(); } catch (e) { U.busy(b, false); fail(e); }
    }; });
    $$('[data-del]', el).forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('ex_del_q'), '', t('delete')))) return;
      try { await call('admin_delete_excuse', { p_id: b.dataset.del }); loadExcuses(); } catch (e) { fail(e); }
    }; });
    const m = $('#xMore'); if (m) m.onclick = () => { U.busy(m, true); loadExcuses(true); };
  }

  /* ───────── SETTINGS ───────── */
  async function renderSettings(v) {
    await ensureList(true).catch(fail);
    if (state.view !== 'settings') return;
    const s = state.list.settings, su = s.setup;
    const wd = [0, 1, 2, 3, 4, 5, 6];
    v.innerHTML = head('Settings', t('set_title'), '', '') + `<div class="set-grid">
      <section class="card full"><div class="card-head"><div class="ico">${U.ICONS.pin}</div><h3 style="flex:1">${esc(t('s_offices'))}</h3>
        <button class="btn gold sm" id="sAddOffice">${U.ICONS.plus}${esc(t('add_office'))}</button></div><p class="desc">${esc(t('s_offices_d'))}</p>
        <div class="offices">${state.list.offices.length ? state.list.offices.map((x) => `<div class="office">
          <div class="omap"><iframe title="${esc(U.officeName(x))}" src="https://maps.google.com/maps?q=${x.lat},${x.lng}&z=16&hl=${I.lang}&output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
          <div class="obd"><div class="row" style="justify-content:space-between;align-items:flex-start"><div><b>${esc(U.officeName(x))}</b><div class="muted small">${esc(x.address || '')}</div></div>
            <button class="btn ghost sm" data-eoffice="${x.id}">${U.ICONS.edit}${esc(t('edit'))}</button></div>
            <div class="row wrap" style="gap:6px;margin-top:10px"><span class="pill gold plain">${esc(t('office_radius', { r: U.n(x.radius) }))}</span><span class="pill plain">${esc(t('o_emps', { n: U.n(x.employees || 0) }))}</span></div>
            <div class="osched">${schedSummary(x.schedule)}${(x.shifts || []).length > 1 ? `<div class="small" style="margin-top:4px;color:var(--gold-ink)">${esc(t('shift_opts', { s: x.shifts.map((v) => v.join('–')).join(' / ') }))}</div>` : ''}</div></div></div>`).join('') : `<div class="empty">${U.ICONS.building}<h4>${esc(t('o_no'))}</h4></div>`}</div></section>

      <section class="card"><div class="card-head"><div class="ico">${U.ICONS.clock}</div><h3>${esc(t('s_defaults'))}</h3></div><p class="desc">${esc(t('s_defaults_d'))}</p>
        <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_start'))}</span><input class="input num" type="time" id="sStart" value="${esc(s.default_start)}"></label>
          <label class="field"><span>${esc(t('f_end'))}</span><input class="input num" type="time" id="sEnd" value="${esc(s.default_end)}"></label></div>
        <label class="field"><span>${esc(t('s_grace'))}</span><input class="input num" type="number" min="0" max="240" id="sGrace" value="${s.grace_minutes}"></label>
        <div class="field"><span>${esc(t('s_weekend'))}</span><div class="wdays">${wd.map((d) => `<label><input type="checkbox" value="${d}" ${s.weekend_days.includes(d) ? 'checked' : ''}>${esc(t('wd' + d))}</label>`).join('')}</div></div>
        <label class="check" style="margin-bottom:16px"><input type="checkbox" id="sApplyAll">${esc(t('s_apply_all'))}</label>
        <button class="btn" id="sHoursSave">${esc(t('save'))}</button></section>

      <section class="card"><div class="card-head"><div class="ico">${U.ICONS.shield}</div><h3>${esc(t('s_security'))}</h3></div>
        <label class="field"><span>${esc(t('s_username'))}</span><div class="row"><input class="input ltr" id="sUser" value="${esc(s.admin_username)}"><button class="btn ghost sm" id="sUserSave">${esc(t('save'))}</button></div></label>
        <button class="btn ghost block" id="sPw">${U.ICONS.key}${esc(t('s_change_pw'))}</button>
        <div class="divider"></div>
        <div class="row" style="align-items:flex-start"><div style="flex:1"><b class="small">${esc(t('s_recovery'))}</b><div class="muted tiny">${esc(t('s_recovery_d'))}</div>
          <div class="tiny" style="margin-top:4px;color:${s.has_recovery_code ? 'var(--ok)' : 'var(--warn)'}">${esc(t(s.has_recovery_code ? 's_recovery_has' : 's_recovery_none'))}</div></div>
          <button class="btn ghost sm" id="sRc">${esc(t('s_recovery_new'))}</button></div>
        <div class="divider"></div>
        <b class="small">${esc(t('s_devices'))}</b><div id="sDevices" class="list" style="margin-top:6px"><div class="skel" style="height:40px"></div></div></section>

      <section class="card"><div class="card-head"><div class="ico">${U.ICONS.building}</div><h3>${esc(t('s_company'))}</h3></div>
        <label class="field"><span>${esc(t('s_company_ar'))}</span><input class="input" id="sCoAr" value="${esc(s.company_ar)}" dir="rtl"></label>
        <label class="field"><span>${esc(t('s_company_en'))}</span><input class="input" id="sCoEn" value="${esc(s.company_en)}" dir="ltr"></label>
        <label class="field"><span>${esc(t('s_phone'))}</span><input class="input ltr num" id="sCoPhone" value="${esc(s.company_phone)}"></label>
        <button class="btn" id="sCoSave">${esc(t('save'))}</button></section>

      <section class="card"><div class="card-head"><div class="ico">${U.ICONS.sun}</div><h3>${esc(t('s_appearance'))}</h3></div>
        <div class="set-row" style="display:flex;justify-content:space-between;align-items:center;padding:8px 0"><span>${esc(t('language'))}</span>${I.switchHtml()}</div>
        <div class="set-row" style="display:flex;justify-content:space-between;align-items:center;padding:8px 0"><span>${esc(t('theme'))}</span>${U.theme.seg()}</div></section>

      <section class="card full"><div class="card-head"><div class="ico">${U.ICONS.alert}</div><h3>${esc(t('s_issues'))}</h3></div><p class="desc">${esc(t('s_issues_d'))}</p><div id="sIssues"><div class="skel" style="height:40px"></div></div></section>
    </div>`;

    $('#sAddOffice').onclick = () => officeSheet(null);
    $$('[data-eoffice]').forEach((b) => { b.onclick = () => officeSheet(state.list.offices.find((x) => x.id === b.dataset.eoffice)); });
    const save = async (b, p, after) => {
      U.busy(b, true);
      try { const r = await call('admin_save_settings', { p }); state.list.settings = r.settings; state.ov = null; U.toast(t('saved'), 'ok'); if (after) await after(); } catch (e) { fail(e); } finally { U.busy(b, false); }
    };
    $('#sHoursSave').onclick = (ev) => {
      const p = { default_start: $('#sStart').value, default_end: $('#sEnd').value, grace_minutes: $('#sGrace').value, weekend_days: $$('.wdays input:checked').map((x) => Number(x.value)) };
      save(ev.currentTarget, p, async () => {
        if (!$('#sApplyAll').checked) return;
        for (const e of state.list.employees.filter((x) => !x.office_id || x.custom_hours)) await call('admin_save_employee', { p: { id: e.id, shift_start: p.default_start, shift_end: p.default_end } });
        await ensureList(true);
      });
    };
    $('#sUserSave').onclick = (ev) => save(ev.currentTarget, { admin_username: $('#sUser').value.trim() }, () => U.store.set('usl.admin.user', $('#sUser').value.trim()));
    $('#sPw').onclick = () => passwordSheet(false);
    $('#sRc').onclick = recoverySheet;
    $('#sCoSave').onclick = (ev) => save(ev.currentTarget, { company_ar: $('#sCoAr').value.trim(), company_en: $('#sCoEn').value.trim(), company_phone: $('#sCoPhone').value.trim() });
    loadDevices(); loadIssues();
  }
  function askPassword(msg) {
    return new Promise((res) => {
      let done = false;
      U.sheet(`<h3>${esc(msg)}</h3><label class="field" style="margin-top:14px"><span>${esc(t('pw_current'))}</span><input class="input ltr" type="password" id="apw" autofocus></label>
        <div class="grid-2"><button class="btn ghost" data-close>${esc(t('cancel'))}</button><button class="btn" id="apwOk">${esc(t('confirm'))}</button></div>`,
      (s, close) => { $('#apwOk', s).onclick = () => { done = true; const v = $('#apw', s).value; close(); res(v); }; }, () => { if (!done) res(null); });
    });
  }
  async function recoverySheet() {
    const pw = await askPassword(t('s_recovery_new'));
    if (pw === null) return;
    try { const r = await call('admin_new_recovery_code', { p_password: pw }); await ensureList(true); showRecoveryCode(r.recovery_code); if (state.view !== 'reports') render(); } catch (e) { fail(e); }
  }
  async function loadDevices() {
    let r; try { r = await call('admin_sessions'); } catch (e) { return; }
    const el = $('#sDevices'); if (!el) return;
    el.innerHTML = r.items.map((d) => `<div class="li"><div class="main"><div class="t">${esc(d.device || '—')} ${d.current ? `<span class="pill ok plain">${esc(t('s_this_device'))}</span>` : ''}</div>
      <div class="s num">${esc(U.fmtDate(d.created_at, { weekday: undefined, hour: 'numeric', minute: '2-digit' }, state.tz))} · ${esc(d.ip || '')}</div></div>
      ${d.current ? '' : `<button class="btn ghost sm" data-end="${d.id}">${esc(t('s_end'))}</button>`}</div>`).join('')
      + (r.items.length > 1 ? `<button class="btn danger-ghost sm" id="sEndAll" style="margin-top:8px">${esc(t('s_end_all'))}</button>` : '');
    $$('[data-end]', el).forEach((b) => { b.onclick = async () => { await call('admin_end_session', { p_id: b.dataset.end }).catch(fail); loadDevices(); }; });
    const all = $('#sEndAll', el); if (all) all.onclick = async () => { await call('admin_end_session', { p_all: true }).catch(fail); loadDevices(); };
  }
  async function loadIssues() {
    let r; try { r = await call('admin_issues'); } catch (e) { return; }
    const el = $('#sIssues'); if (!el) return;
    const items = r.rejects.map((x) => ({ at: x.at, who: x, text: `${t('r_' + x.reason)} · ${U.fmtDistance(x.distance)} ${t('dd_from')} ${(I.lang === 'en' && x.office_name_en) || x.office_name || t('office_card')} · ±${U.n(x.accuracy)} ${t('meters')}`, dev: x.device, map: x.lat != null ? `${x.lat},${x.lng}` : null, cls: 'gold' }))
      .concat(r.logs.map((x) => ({ at: x.at, who: x, text: `${x.kind}: ${x.code === '1' ? 'permission denied' : x.code === '2' ? 'position unavailable' : x.code === '3' ? 'timeout' : x.code || ''}${x.permission ? ' · ' + x.permission : ''}`, dev: x.platform || x.device, cls: 'bad' })))
      .sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 60);
    el.innerHTML = items.length ? `<div class="list">${items.map((x) => `<div class="li"><span class="pill ${x.cls} plain" style="min-width:8px"></span><div class="main"><div class="t">${esc(U.displayName(x.who) || '—')} <span class="muted small num">· ${esc(U.fmtDate(x.at, { weekday: undefined, hour: 'numeric', minute: '2-digit' }, state.tz))}</span></div>
      <div class="s">${esc(x.text)} · ${esc(x.dev || '')}</div></div>${x.map ? `<a class="btn ghost sm" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${x.map}">${esc(t('dd_map'))}</a>` : ''}</div>`).join('')}</div>`
      : `<div class="empty" style="padding:20px">${esc(t('s_no_issues'))}</div>`;
  }

  // Leaflet map (loaded on demand from cdnjs) with a draggable pin and the allowed circle.
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    return new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js';
      s.onload = () => res(window.L); s.onerror = rej; document.head.appendChild(s);
      setTimeout(() => rej(new Error('timeout')), 12000);
    });
  }
  // Map with a draggable pin and the allowed circle. Tiles: OpenStreetMap (map) and Esri World Imagery
  // (satellite) — neither needs an API key. Returns a controller, or null when the map library can't load.
  async function initMap(box, o, onMove) {
    let L;
    try { L = await loadLeaflet(); } catch (e) { box.innerHTML = `<div class="fallback">${esc(t('s_map_fail'))}</div>`; return null; }
    if (!box.isConnected) return null;
    box.innerHTML = '';
    const has = o && o.lat != null && isFinite(o.lat);
    const map = L.map(box, { zoomControl: true, attributionControl: true }).setView(has ? [o.lat, o.lng] : [21.5433, 39.1728], has ? 17 : 11);
    const layers = {
      std: L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }),
      sat: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Imagery &copy; Esri' }),
    };
    let cur = 'std';
    layers.std.addTo(map);
    const Toggle = L.Control.extend({ onAdd() {
      const d = L.DomUtil.create('div', 'map-toggle');
      d.innerHTML = `<button type="button" data-l="std" class="on">${esc(t('map_std'))}</button><button type="button" data-l="sat">${esc(t('map_sat'))}</button>`;
      L.DomEvent.disableClickPropagation(d);
      d.querySelectorAll('button').forEach((b) => { b.onclick = () => {
        if (b.dataset.l === cur) return;
        map.removeLayer(layers[cur]); cur = b.dataset.l; layers[cur].addTo(map);
        d.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      }; });
      return d;
    } });
    new Toggle({ position: 'topright' }).addTo(map);
    const gold = getComputedStyle(document.documentElement).getPropertyValue('--gold').trim() || '#af8c54';
    const icon = L.divIcon({ className: '', iconSize: [30, 40], iconAnchor: [15, 38], html: `<svg width="30" height="40" viewBox="0 0 30 40"><path d="M15 39s13-12.5 13-23A13 13 0 0 0 2 16c0 10.5 13 23 13 23z" fill="${gold}" stroke="#fff" stroke-width="2"/><circle cx="15" cy="16" r="5" fill="#fff"/></svg>` });
    let marker = null, circle = null;
    const place = (lat, lng, r) => {
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: true, icon }).addTo(map);
        circle = L.circle([lat, lng], { radius: r, color: gold, weight: 1.5, dashArray: '4 4', fillColor: gold, fillOpacity: 0.14 }).addTo(map);
        marker.on('drag', (e) => circle.setLatLng(e.latlng));
        marker.on('dragend', (e) => { const p = e.target.getLatLng(); onMove(p.lat, p.lng); });
      } else { marker.setLatLng([lat, lng]); circle.setLatLng([lat, lng]); circle.setRadius(r); }
    };
    if (has) place(o.lat, o.lng, o.radius || 250);
    map.on('click', (e) => { onMove(e.latlng.lat, e.latlng.lng); });
    setTimeout(() => map.invalidateSize(), 300);
    return {
      set(lat, lng, r, pan) { place(lat, lng, r); if (pan) map.setView([lat, lng], Math.max(map.getZoom(), 17)); },
      radius(r) { if (circle) circle.setRadius(r); },
    };
  }

  const WD_ORDER = () => (I.lang === 'en' ? [0, 1, 2, 3, 4, 5, 6] : [6, 0, 1, 2, 3, 4, 5]);
  // "Sun–Thu 11:00–17:30 · Thu 08:00–14:00": groups days that share the same hours.
  function schedSummary(sch) {
    sch = sch || {};
    const groups = [];
    WD_ORDER().forEach((d) => {
      const h = sch[d] ? sch[d].join('–') : null;
      if (!h) return;
      const g = groups.find((x) => x.h === h);
      if (g) g.days.push(d); else groups.push({ h, days: [d] });
    });
    if (!groups.length) return `<span class="faint small">—</span>`;
    const name = (d) => t('wd' + d);
    return groups.map((g) => {
      const runs = [];
      g.days.forEach((d) => { const last = runs[runs.length - 1]; const order = WD_ORDER(); if (last && order.indexOf(d) === order.indexOf(last[last.length - 1]) + 1) last.push(d); else runs.push([d]); });
      const label = runs.map((r) => (r.length > 2 ? `${name(r[0])}–${name(r[r.length - 1])}` : r.map(name).join('، '))).join('، ');
      return `<div class="small"><span class="muted">${esc(label)}</span> <span class="num" dir="ltr">${esc(g.h)}</span></div>`;
    }).join('');
  }

  // Add / edit an office: names, address, pin (map, Google Maps link or this device), radius, weekly schedule.
  function officeSheet(o) {
    const isNew = !o;
    const x = o || { name: '', name_en: '', address: '', lat: null, lng: null, radius: 250, schedule: { 0: ['08:00', '17:00'], 1: ['08:00', '17:00'], 2: ['08:00', '17:00'], 3: ['08:00', '17:00'], 4: ['08:00', '17:00'] } };
    const sch = x.schedule || {};
    let ctl = null;
    U.sheet(`<div class="sheet-head"><div style="flex:1"><span class="eyebrow">Office</span><h3 style="margin-top:4px">${esc(isNew ? t('new_office') : t('edit_office'))}</h3></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('o_name'))} *</span><input class="input" id="oName" dir="rtl" value="${esc(x.name)}" placeholder="مكتب جدة"></label>
        <label class="field"><span>${esc(t('o_name_en'))}</span><input class="input" id="oNameEn" dir="ltr" value="${esc(x.name_en || '')}" placeholder="Jeddah office"></label></div>
      <label class="field"><span>${esc(t('o_address'))}</span><input class="input" id="oAddr" value="${esc(x.address || '')}"></label>
      <div class="toolbar"><div class="search" style="flex:1 1 220px;min-width:0">${U.ICONS.pin}<input class="input ltr" id="oLink" placeholder="${esc(t('s_maplink_ph'))}" aria-label="${esc(t('s_maplink'))}"></div>
        <button class="btn ghost sm" id="oRead">${esc(t('s_read_link'))}</button><button class="btn ghost sm" id="oHere">${U.ICONS.target}${esc(t('s_here'))}</button></div>
      <div class="map" id="oMap"><div class="fallback">${esc(t('loading'))}</div></div>
      <div class="grid-2" style="margin-top:12px"><label class="field"><span>${esc(t('s_lat'))}</span><input class="input ltr num" id="oLat" inputmode="decimal" value="${x.lat != null ? x.lat : ''}"></label>
        <label class="field"><span>${esc(t('s_lng'))}</span><input class="input ltr num" id="oLng" inputmode="decimal" value="${x.lng != null ? x.lng : ''}"></label></div>
      <label class="field" style="margin-top:14px"><span>${esc(t('s_radius'))}: <b class="num" id="oRadV">${U.n(x.radius)}</b> ${esc(t('meters'))}</span>
        <input type="range" class="range" id="oRad" min="50" max="600" step="10" value="${x.radius}"><small class="field-hint">${esc(t('s_radius_tip'))}</small></label>
      <div class="field"><span>${esc(t('o_sched'))}</span><small class="field-hint" style="margin:-4px 0 10px">${esc(t('o_sched_d'))}</small>
        <div class="sched">${WD_ORDER().map((d) => `<div class="srow ${sch[d] ? '' : 'off'}" data-d="${d}"><label class="check"><input type="checkbox" ${sch[d] ? 'checked' : ''}>${esc(t('wd' + d))}</label>
          <input class="input num" type="time" value="${esc(sch[d] ? sch[d][0] : '08:00')}"><span class="faint">–</span><input class="input num" type="time" value="${esc(sch[d] ? sch[d][1] : '17:00')}"></div>`).join('')}</div></div>
      <div class="field"><span>${esc(t('o_shifts'))}</span><small class="field-hint" style="margin:-4px 0 10px">${esc(t('o_shifts_d'))}</small>
        <div id="oShifts" class="sched"></div><button type="button" class="btn ghost sm" id="oAddShift" style="margin-top:8px">${U.ICONS.plus}${esc(t('o_add_shift'))}</button></div>
      <button class="btn block" id="oSave">${esc(t('save'))}</button>
      ${isNew ? '' : `<button class="btn danger-ghost block" id="oDel" style="margin-top:10px">${U.ICONS.trash}${esc(t('o_del'))}</button>`}`, (el, close) => {
      const latEl = $('#oLat', el), lngEl = $('#oLng', el), radEl = $('#oRad', el);
      const setPos = (lat, lng, pan) => { latEl.value = Number(lat).toFixed(6); lngEl.value = Number(lng).toFixed(6); if (ctl) ctl.set(lat, lng, Number(radEl.value), pan); };
      radEl.oninput = () => { $('#oRadV', el).textContent = U.n(radEl.value); if (ctl) ctl.radius(Number(radEl.value)); };
      [latEl, lngEl].forEach((inp) => { inp.onchange = () => { const a = parseFloat(latEl.value), b = parseFloat(lngEl.value); if (isFinite(a) && isFinite(b)) setPos(a, b, true); }; });
      initMap($('#oMap', el), x, (lat, lng) => setPos(lat, lng, false)).then((c) => { ctl = c; });
      $$('.srow', el).forEach((r) => { const cb = $('input[type=checkbox]', r); if (cb) cb.onchange = () => r.classList.toggle('off', !cb.checked); });
      const shiftList = (x.shifts || []).map((v) => v.slice());
      const drawShifts = () => {
        $('#oShifts', el).innerHTML = shiftList.map((v, i) => `<div class="frow" data-i="${i}"><input class="input num" type="time" value="${esc(v[0])}"><span class="faint">–</span><input class="input num" type="time" value="${esc(v[1])}">
          <button type="button" class="icon-btn" data-rm="${i}" aria-label="${esc(t('delete'))}">${U.ICONS.x}</button></div>`).join('');
        $$('.frow', el).forEach((r) => { const [a2, b2] = $$('input', r); const i = Number(r.dataset.i); a2.onchange = () => { shiftList[i][0] = a2.value; }; b2.onchange = () => { shiftList[i][1] = b2.value; }; });
        $$('[data-rm]', $('#oShifts', el)).forEach((b) => { b.onclick = () => { shiftList.splice(Number(b.dataset.rm), 1); drawShifts(); }; });
        $('#oAddShift', el).classList.toggle('hidden', shiftList.length >= 4);
      };
      $('#oAddShift', el).onclick = () => { const last = shiftList[shiftList.length - 1]; shiftList.push(last ? [last[0], last[1]] : ['08:00', '17:00']); drawShifts(); };
      drawShifts();
      $('#oRead', el).onclick = async (ev) => {
        const b = ev.currentTarget, url = $('#oLink', el).value.trim(); if (!url) return $('#oLink', el).focus();
        U.busy(b, true);
        try { const r = await call('admin_resolve_map', { p_url: url }); setPos(r.lat, r.lng, true); U.toast(`${r.lat}, ${r.lng}`, 'ok'); } catch (e) { fail(e); } finally { U.busy(b, false); }
      };
      $('#oHere', el).onclick = (ev) => {
        const b = ev.currentTarget; U.busy(b, true);
        navigator.geolocation.getCurrentPosition((p) => { U.busy(b, false); setPos(p.coords.latitude, p.coords.longitude, true); }, () => { U.busy(b, false); U.toast(t('e.location_required'), 'bad'); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      $('#oSave', el).onclick = async (ev) => {
        const schedule = {};
        $$('.srow', el).forEach((r) => { const [cb, a, b] = $$('input', r); if (cb.checked) schedule[r.dataset.d] = [a.value, b.value]; });
        const shifts = shiftList.filter((v) => v[0] && v[1]);
        const p = { id: isNew ? undefined : x.id, name: $('#oName', el).value.trim(), name_en: $('#oNameEn', el).value.trim(), address: $('#oAddr', el).value.trim(),
          lat: parseFloat(latEl.value), lng: parseFloat(lngEl.value), radius: Number(radEl.value), schedule, shifts };
        if (!isFinite(p.lat) || !isFinite(p.lng)) { p.lat = null; p.lng = null; }
        const b = ev.currentTarget; U.busy(b, true);
        try { await call('admin_save_office', { p }); await ensureList(true); state.ov = null; close(); U.toast(t('saved'), 'ok'); render(); }
        catch (e) { U.busy(b, false); fail(e); }
      };
      const del = $('#oDel', el);
      if (del) del.onclick = async () => {
        if (!(await U.confirmSheet(t('o_del_q', { o: U.officeName(x) }), '', t('delete')))) return;
        try { await call('admin_delete_office', { p_id: x.id }); await ensureList(true); state.ov = null; close(); U.toast(t('deleted'), 'ok'); render(); } catch (e) { fail(e); }
      };
    }, null, 'wide');
  }

  /* ───────── boot ───────── */
  const A = window.UslAdmin = { state, call, fail, go, render, ensureList, dayDetail, employeeForm, avatar, head, skeleton, lightbox, $, $$, schedSummary, leaveForm, reports: null };
  document.documentElement.style.setProperty('--flip', document.documentElement.dir === 'rtl' ? 'scaleX(-1)' : 'none');
  window.addEventListener('usl:lang', () => document.documentElement.style.setProperty('--flip', document.documentElement.dir === 'rtl' ? 'scaleX(-1)' : 'none'));
  setTimeout(() => { if (state.token) showApp(); else showLogin(); }, 0);
})();
