/* Uslub Al-Umran · Arabic / English.
 * Every visible string has a key; t('key') returns it in the chosen language, with {placeholders}.
 * Static markup uses data-t / data-t-ph / data-t-aria / data-t-title. Pages add their own strings
 * with I18N.add({ key: ['عربي', 'English'] }). Choosing a language flips the layout (RTL ↔ LTR).
 */
(function () {
  const KEY = 'usl.lang';
  let lang = 'ar';
  try { lang = localStorage.getItem(KEY) === 'en' ? 'en' : 'ar'; } catch (e) {}
  const D = {};
  const add = (o) => Object.assign(D, o);

  function t(k, v) {
    const e = D[k];
    let s = e ? e[lang === 'en' ? 1 : 0] : k;
    if (v) s = s.replace(/\{(\w+)\}/g, (_, x) => (v[x] == null ? '' : v[x]));
    return s;
  }
  function apply(root) {
    const r = root || document;
    const html = document.documentElement;
    html.lang = lang;
    html.dir = lang === 'en' ? 'ltr' : 'rtl';
    r.querySelectorAll('[data-t]').forEach((el) => { el.textContent = t(el.dataset.t); });
    r.querySelectorAll('[data-t-ph]').forEach((el) => { el.placeholder = t(el.dataset.tPh); });
    r.querySelectorAll('[data-t-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.tAria)); });
    r.querySelectorAll('[data-t-title]').forEach((el) => { el.title = t(el.dataset.tTitle); });
    r.querySelectorAll('.lang-switch button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
    const title = document.querySelector('title[data-t]');
    if (title) document.title = t(title.dataset.t);
  }
  function set(l) {
    if (l !== 'ar' && l !== 'en') return;
    lang = l;
    try { localStorage.setItem(KEY, l); } catch (e) {}
    apply();
    window.dispatchEvent(new CustomEvent('usl:lang', { detail: { lang } }));
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('.lang-switch [data-lang]');
    if (b) set(b.dataset.lang);
  });
  const switchHtml = (cls) => `<div class="lang-switch ${cls || ''}" role="group" aria-label="Language"><button type="button" data-lang="ar" lang="ar" class="${lang === 'ar' ? 'on' : ''}">ع</button><button type="button" data-lang="en" lang="en" class="${lang === 'en' ? 'on' : ''}">EN</button></div>`;

  add({
    // brand
    company: ['أسلوب العمران', 'Uslub Al-Umran'],
    company_full: ['شركة أسلوب العمران للاستشارات الهندسية', 'Uslub Al-Umran Engineering Consultancy'],
    app_title: ['أسلوب العمران · الحضور', 'Uslub Al-Umran · Attendance'],
    admin_title: ['أسلوب العمران · الموارد البشرية', 'Uslub Al-Umran · HR'],
    attendance_system: ['نظام الحضور والانصراف', 'Attendance system'],
    // common
    cancel: ['إلغاء', 'Cancel'], save: ['حفظ', 'Save'], close: ['إغلاق', 'Close'], confirm: ['تأكيد', 'Confirm'], delete: ['حذف', 'Delete'],
    edit: ['تعديل', 'Edit'], retry: ['إعادة المحاولة', 'Try again'], refresh: ['تحديث', 'Refresh'], back: ['رجوع', 'Back'], next: ['التالي', 'Next'],
    sign_in: ['تسجيل الدخول', 'Sign in'], sign_out: ['تسجيل الخروج', 'Sign out'], language: ['اللغة', 'Language'], theme: ['المظهر', 'Appearance'],
    theme_auto: ['تلقائي', 'Auto'], theme_light: ['فاتح', 'Light'], theme_dark: ['داكن', 'Dark'], loading: ['جارٍ التحميل…', 'Loading…'],
    search: ['بحث', 'Search'], all: ['الكل', 'All'], today: ['اليوم', 'Today'], yesterday: ['أمس', 'Yesterday'], copy: ['نسخ', 'Copy'], copied: ['تم النسخ', 'Copied'],
    yes: ['نعم', 'Yes'], no: ['لا', 'No'], optional: ['اختياري', 'optional'], minutes_short: ['د', 'm'], hours_short: ['س', 'h'], meters: ['م', 'm'], km: ['كم', 'km'],
    check_in: ['الحضور', 'Check-in'], check_out: ['الانصراف', 'Check-out'], worked: ['ساعات العمل', 'Hours worked'],
    st_present: ['في الوقت', 'On time'], st_late: ['متأخر', 'Late'], st_absent: ['غائب', 'Absent'], st_excused: ['بعذر', 'Excused'],
    st_off: ['إجازة أسبوعية', 'Weekend'], st_in: ['في المكتب', 'In office'], st_left: ['انصرف', 'Left'], st_not_yet: ['لم يبدأ دوامه', 'Not started'],
    st_exempt: ['بدون تسجيل', 'No check-in needed'], st_before: ['لم يبدأ الاحتساب', 'Not counted yet'], st_flexible: ['ساعات مرنة', 'Flexible hours'],
    st_mission: ['مهمة عمل', 'Work mission'], st_permission: ['مستأذن', 'On permission'], pk_permission: ['استئذان', 'Permission'], pk_mission: ['مهمة عمل', 'Work mission'],
    st_open: ['لم يسجل انصراف', 'No check-out'], st_leave: ['إجازة', 'On leave'], st_holiday: ['إجازة رسمية', 'Holiday'], edited_by_hr: ['معدّل من الموارد البشرية', 'Corrected by HR'],
    ex_pending: ['قيد المراجعة', 'Under review'], ex_approved: ['معتمد', 'Approved'], ex_rejected: ['مرفوض', 'Rejected'],
    ex_sick: ['إجازة مرضية', 'Sick leave'], ex_other: ['عذر آخر', 'Other excuse'],
    // errors
    'e.invalid_login': ['بيانات الدخول غير صحيحة', 'Incorrect sign-in details'],
    'e.too_many_attempts': ['محاولات كثيرة، حاول بعد بضع دقائق', 'Too many attempts. Try again in a few minutes'],
    'e.unauthorized': ['انتهت الجلسة، سجّل الدخول مجدداً', 'Your session ended. Please sign in again'],
    'e.location_required': ['شغّل خدمة الموقع واسمح بالوصول إليها لتسجيل الحضور', 'Turn on location and allow access to check in'],
    'e.out_of_range': ['أنت خارج نطاق المكتب ({d} من المكتب). يُسمح بالتسجيل داخل {r} م فقط', 'You are outside the office area ({d} away). Check-in is allowed within {r} m'],
    'e.location_weak': ['إشارة الموقع ضعيفة (الدقة ±{a} م). اقترب من نافذة أو انتظر قليلاً ثم أعد المحاولة', 'Location signal is weak (±{a} m). Move near a window or wait a moment, then try again'],
    'e.photo_required': ['التقط صورة سيلفي واضحة لتسجيل الحضور', 'Take a clear selfie to check in'],
    'e.upload_failed': ['تعذّر حفظ الملف، حاول مرة أخرى', 'Could not save the file. Try again'],
    'e.camera_denied': ['اسمح باستخدام الكاميرا من إعدادات المتصفح', 'Allow camera access in your browser settings'],
    'e.already_checked_in': ['تم تسجيل حضورك مسبقاً', 'You are already checked in'],
    'e.not_checked_in': ['سجّل الحضور أولاً', 'Check in first'],
    'e.missing_fields': ['أكمل الحقول المطلوبة', 'Please fill in the required fields'],
    'e.bad_national_id': ['رقم الهوية / الإقامة يتكون من 10 أرقام', 'The ID / Iqama number must be 10 digits'],
    'e.duplicate_national_id': ['رقم الهوية مسجّل لموظف آخر', 'This ID number belongs to another employee'],
    'e.bad_phone': ['رقم الجوال غير صحيح', 'Invalid mobile number'],
    'e.duplicate_phone': ['رقم الجوال مسجّل لموظف آخر', 'This mobile number belongs to another employee'],
    'e.duplicate_code': ['الرقم الوظيفي مستخدم', 'This employee number is already used'],
    'e.place_required': ['اكتب اسم مكان المهمة', 'Enter where the mission is'], 'e.location_required': ['حدّد موقع المهمة', 'Add the mission location'],
    'e.permit_overlap': ['لديك طلب آخر في نفس الوقت', 'You already have a request at that time'],
    'e.bad_salary': ['الراتب غير صحيح', 'Invalid salary'],
    'e.bad_pin': ['الرمز السري من 4 إلى 8 أرقام', 'The PIN must be 4 to 8 digits'],
    'e.bad_email': ['صيغة البريد الإلكتروني غير صحيحة', 'Invalid email address'],
    'e.weak_password': ['كلمة المرور 8 أحرف على الأقل', 'The password must be at least 8 characters'],
    'e.same_password': ['اختر كلمة مرور مختلفة عن الحالية', 'Choose a password different from the current one'],
    'e.wrong_password': ['كلمة المرور الحالية غير صحيحة', 'The current password is incorrect'],
    'e.password_required': ['أدخل كلمة المرور الحالية للمتابعة', 'Enter the current password to continue'],
    'e.invalid_recovery': ['اسم المستخدم أو الرمز غير صحيح', 'Incorrect username or code'],
    'e.bad_username': ['اسم المستخدم من 3 إلى 40 حرفاً إنجليزياً أو رقماً', 'Username must be 3–40 English letters or digits'],
    'e.bad_time': ['الوقت غير صحيح', 'Invalid time'],
    'e.bad_dates': ['التاريخ غير صحيح', 'Invalid dates'],
    'e.bad_location': ['الإحداثيات غير صحيحة', 'Invalid coordinates'],
    'e.bad_radius': ['النطاق بين 30 و 2000 متر', 'Radius must be 30–2000 m'],
    'e.bad_number': ['رقم غير صحيح', 'Invalid number'],
    'e.bad_map_link': ['تعذّر قراءة الموقع من الرابط. انسخ رابط الدبوس من خرائط Google', 'Could not read a location from that link. Copy the pin link from Google Maps'],
    'e.range_too_long': ['الفترة طويلة جداً، اختر سنة كحد أقصى', 'Range too long. Choose up to one year'],
    'e.pdf_required': ['الملف غير صالح، صوّر الصفحات مرة أخرى', 'Invalid file. Photograph the pages again'],
    'e.pdf_too_large': ['الملف كبير جداً، قلّل عدد الصفحات', 'File too large. Use fewer pages'],
    'e.not_found': ['العنصر غير موجود', 'Item not found'],
    'e.conflict': ['تعارض في البيانات، حدّث الصفحة', 'Data conflict. Refresh and try again'],
    'e.network': ['تعذّر الاتصال، تحقق من الإنترنت', 'Connection failed. Check your internet'],
    'e.server_error': ['حدث خطأ في الخادم، حاول مرة أخرى', 'Server error. Please try again'],
    'e.unknown': ['حدث خطأ غير متوقع', 'Something went wrong'],
  });

  window.I18N = {
    get lang() { return lang; },
    get locale() { return lang === 'en' ? 'en-US' : 'ar-u-nu-latn'; },
    t, add, apply, set, switchHtml,
  };
})();
