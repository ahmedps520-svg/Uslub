/* Uslub Al-Umran · employee app: sign in, check in/out (selfie + office geofence), log, excuses, account. */
(function () {
  const U = window.U, I = window.I18N, t = I.t, esc = U.esc;
  const $ = (s, el) => (el || document).querySelector(s);
  const TOKEN_KEY = 'usl.emp.token';

  I.add({
    login_h1a: ['شركة أسلوب العمران', 'Uslub Al-Umran'],
    login_h1b: ['للاستشارات الهندسية', 'Engineering Consultancy'],
    login_sub: ['Uslub Al-Umran Engineering Consultancy', 'شركة أسلوب العمران للاستشارات الهندسية'],
    login_id: ['رقم الهوية / الإقامة', 'National ID / Iqama number'],
    login_pin: ['الرمز السري', 'PIN'],
    login_help: ['نسيت الرمز؟ تواصل مع الموارد البشرية', 'Forgot your PIN? Contact HR'],
    login_bad: ['رقم الهوية أو الرمز السري غير صحيح', 'Incorrect ID number or PIN'],
    show_pin: ['إظهار الرمز', 'Show PIN'],
    hr_link: ['الموارد البشرية', 'HR dashboard'],
    tab_home: ['الرئيسية', 'Home'], tab_log: ['سجلي', 'My log'], tab_excuses: ['الطلبات', 'Requests'], tab_me: ['حسابي', 'Account'],
    shift_pick: ['اختر دوام اليوم', "Pick today's shift"], shift_late_after: ['يُحتسب التأخير بعد {t}', 'Late after {t}'],
    shift_late_by: ['متأخر {m} عن دوام {t}', 'Late by {m} for the {t} shift'], shift_on_time: ['في الوقت لدوام {t}', 'On time for the {t} shift'],
    shift_changed: ['تم تغيير دوام اليوم', "Today's shift changed"], shift_leave_at: ['الانصراف {t}', 'Leave at {t}'],
    holiday_today: ['اليوم إجازة: {n}', 'Today is a holiday: {n}'], leave_today: ['أنت في إجازة اليوم', 'You are on leave today'],
    rq_leave: ['طلبات الإجازة', 'Leave requests'], rq_new_leave: ['طلب إجازة', 'Request leave'], rq_sick: ['الأعذار الطبية', 'Sick notes'],
    rq_leave_intro: ['اطلب إجازة لأيام محددة، وسيصلك رد الموارد البشرية هنا.', 'Ask for days off; HR’s answer appears here.'],
    pm_title: ['الاستئذان ومهمات العمل', 'Permission & work missions'], pm_intro: ['اطلب استئذاناً لساعات محددة، أو أرسل مهمة عمل خارج المكتب مع موقعها. يصلك رد الموارد البشرية هنا.', 'Ask to be away for a few hours, or send a work mission outside the office with its location. HR’s answer appears here.'],
    pm_date: ['التاريخ', 'Date'], pm_t1: ['من الساعة', 'From'], pm_t2: ['إلى الساعة', 'To'], pm_place: ['مكان المهمة', 'Where is it?'], pm_place_ph: ['مثال: موقع مشروع أبحر', 'e.g. Obhur project site'],
    pm_loc: ['موقع المهمة على الخريطة', 'Mission location'], pm_here: ['استخدم موقعي الحالي', 'Use my current location'], pm_loc_ok: ['تم تحديد الموقع · الدقة ±{a} م', 'Location added · ±{a} m'], pm_view: ['عرض على الخريطة', 'View on map'],
    pm_link: ['أو الصق رابط الموقع من خرائط Google', 'Or paste a Google Maps link'], pm_details: ['تفاصيل المهمة', 'Details'], pm_send_p: ['إرسال الاستئذان', 'Send permission request'], pm_send_m: ['إرسال المهمة', 'Send mission'],
    pm_sent: ['أُرسل الطلب إلى الموارد البشرية', 'Sent to HR'], pm_none: ['لا توجد طلبات', 'No requests yet'], pm_cancel_q: ['إلغاء هذا الطلب؟', 'Cancel this request?'], pm_no_loc: ['تعذّر تحديد موقعك. فعّل الموقع أو الصق الرابط.', 'Could not get your location. Turn it on or paste a link.'],
    pm_today_ok: ['معتمد اليوم', 'Approved today'], pm_mission_hint: ['يمكنك تسجيل الحضور من موقع المهمة.', 'You can check in at the mission location.'], geo_mission: ['داخل موقع المهمة', 'Inside the mission location'], pm_wait: ['بانتظار الموافقة', 'Waiting for approval'],
    rq_kind: ['نوع الإجازة', 'Leave type'], rq_reason: ['السبب', 'Reason'], rq_send: ['إرسال الطلب', 'Send request'], rq_sent: ['تم إرسال طلب الإجازة', 'Leave request sent'],
    rq_cancel: ['إلغاء الطلب', 'Cancel request'], rq_cancel_q: ['إلغاء طلب الإجازة؟', 'Cancel this leave request?'], rq_none: ['لا توجد طلبات إجازة', 'No leave requests'],
    rq_by_hr: ['أُضيفت من الموارد البشرية', 'Added by HR'], rq_holidays: ['الإجازات الرسمية القادمة', 'Upcoming holidays'],
    lv_annual: ['إجازة سنوية', 'Annual leave'], lv_emergency: ['إجازة اضطرارية', 'Emergency leave'], lv_unpaid: ['إجازة بدون راتب', 'Unpaid leave'], lv_other: ['أخرى', 'Other'],
    'e.leave_overlap': ['لديك طلب إجازة آخر في نفس الأيام', 'You already have leave on those days'],
    bio_login: ['الدخول بـ {b}', 'Sign in with {b}'], bio_changed: ['تغيّر رمزك السري. سجّل الدخول بالرمز الجديد لتفعيل {b} مجدداً.', 'Your PIN changed. Sign in with the new PIN to turn {b} on again.'],
    bio_row: ['تسجيل الدخول بـ {b}', 'Sign in with {b}'], bio_on: ['مفعّل', 'On'], bio_turn_on: ['تفعيل', 'Turn on'], bio_turn_off: ['إيقاف', 'Turn off'],
    bio_pin_t: ['أدخل رمزك السري', 'Enter your PIN'], bio_pin_d: ['لتفعيل الدخول بـ {b} على هذا الهاتف.', 'To turn on {b} sign-in on this phone.'], bio_enabled: ['تم تفعيل {b}', '{b} is on'],
    rem_title: ['هل نسيت تسجيل الانصراف؟', 'Forgot to check out?'], rem_body: ['انتهى دوامك الساعة {t}. افتح التطبيق لتسجيل الانصراف.', 'Your shift ended at {t}. Open the app to check out.'],
    'ls.app_settings': ['افتح الإعدادات ← التطبيقات ← «أسلوب العمران» ← الموقع ← «أثناء استخدام التطبيق»، وفعّل «الموقع الدقيق».', 'Open Settings → Apps → “Uslub” → Location → “While Using the App”, and turn on “Precise Location”.'],
    greet: ['{g}، {name}', '{g}, {name}'], acc_line: ['دقة الموقع ±{a} م', 'Location accuracy ±{a} m'], take_photo: ['التقاط الصورة', 'Take photo'],
    morning: ['صباح الخير', 'Good morning'], evening: ['مساء الخير', 'Good evening'],
    do_in: ['تسجيل الحضور', 'Check in'], do_out: ['تسجيل الانصراف', 'Check out'], do_in_again: ['عودة للمكتب', 'Back in office'],
    punch_hint: ['سيلفي + الموقع', 'Selfie + location'], punch_locked: ['خارج نطاق المكتب', 'Outside office area'],
    punch_wait: ['جارٍ التسجيل…', 'Saving…'], locating: ['نحدد موقعك…', 'Locating you…'],
    done_in: ['تم تسجيل الحضور', 'Checked in'], done_out: ['تم تسجيل الانصراف', 'Checked out'],
    toast_in: ['تم تسجيل حضورك، يوماً موفقاً', 'You are checked in. Have a great day'],
    toast_in_late: ['تم تسجيل حضورك (متأخر)', 'You are checked in (late)'],
    toast_out: ['تم تسجيل انصرافك، شكراً لجهودك', 'You are checked out. Thank you'],
    geo_in: ['داخل نطاق {o}', 'Inside the {o} area'],
    geo_out: ['خارج نطاق {o}', 'Outside the {o} area'],
    geo_pending: ['جارٍ تحديد موقعك…', 'Finding your location…'],
    geo_denied: ['الموقع غير مسموح', 'Location access is off'],
    geo_error: ['تعذّر تحديد موقعك', 'Could not find your location'],
    geo_weak: ['إشارة الموقع ضعيفة', 'Weak location signal'],
    geo_unset: ['موقع المكتب لم يُحدد بعد', 'Office location not set yet'],
    geo_anywhere: ['مسموح لك بالتسجيل من أي مكان', 'You may check in from anywhere'],
    geo_tap: ['اضغط للحل', 'Tap to fix'],
    geo_dist: ['{d} من {o} · الدقة ±{a} م', '{d} from {o} · ±{a} m'],
    geo_unset_s: ['سيُسجَّل موقعك مع البصمة', 'Your position is recorded with the check-in'],
    any_time: ['أي وقت', 'Any time'], flex_hint: ['ساعاتك مرنة: سجّل حضورك في أي وقت، ولا يُحتسب عليك تأخير.', 'Your hours are flexible: check in at any time, and you are never marked late.'],
    no_punch_t: ['لا تحتاج إلى تسجيل الحضور', 'You don’t need to check in'], no_punch_d: ['حسابك في السجلات فقط. يمكنك طلب الإجازات ومتابعة سجلّك كالمعتاد.', 'Your account is for the records only. You can still request leave and see your log.'],
    today_shift: ['دوام اليوم', "Today's hours"],
    not_yet: ['لم يُسجَّل بعد', 'Not yet'],
    today_prints: ['سجل اليوم', "Today's activity"],
    last7: ['آخر 7 أيام', 'Last 7 days'],
    in_word: ['حضور', 'In'], out_word: ['انصراف', 'Out'], by_hr: ['بواسطة الموارد البشرية', 'by HR'],
    weekend_today: ['اليوم إجازة أسبوعية', 'Today is a weekend day'],
    // out of range sheet
    oor_title: ['أنت خارج نطاق المكتب', 'You are outside the office area'],
    oor_text: ['يمكن تسجيل الحضور والانصراف من داخل مكتبك فقط. موقعك الحالي يبعد {d} عن {o}، والنطاق المسموح {r} م.', 'Check-in and check-out work only inside your office. You are {d} from the {o}; the allowed area is {r} m.'],
    oor_logged: ['سُجّلت هذه المحاولة لدى الموارد البشرية.', 'This attempt was logged for HR.'],
    oor_tip: ['إذا كنت داخل المكتب فعلاً: فعّل «الموقع الدقيق»، واقترب من نافذة، ثم أعد المحاولة.', 'If you are in the office: turn on Precise Location, move near a window, and try again.'],
    weak_title: ['إشارة الموقع ضعيفة', 'Weak location signal'],
    // location help
    loc_title_denied: ['اسمح بالوصول إلى الموقع', 'Allow location access'],
    loc_title_off: ['تعذّر تحديد موقعك', 'Could not find your location'],
    loc_intro_denied: ['تسجيل الحضور يحتاج موقعك للتأكد أنك في المكتب، والهاتف يمنع الوصول إليه الآن. اتبع الخطوات:', 'Check-in needs your location to confirm you are at the office, and your phone is blocking it. Follow these steps:'],
    loc_intro_off: ['الإذن مفعّل، لكن الهاتف لا يستطيع تحديد موقعك الآن:', 'Permission is on, but the phone cannot find your position right now:'],
    reload_page: ['إعادة تحميل الصفحة', 'Reload page'],
    loc_ok: ['تم تفعيل الموقع', 'Location is on'],
    loc_still_denied: ['ما زال الموقع غير مسموح، اتبع الخطوات ثم أعد تحميل الصفحة', 'Location is still blocked. Follow the steps, then reload'],
    loc_still_off: ['تعذّر تحديد موقعك، تأكد أن خدمة الموقع مفعّلة', 'Still no position. Make sure Location Services are on'],
    // selfie
    selfie_title_in: ['صورة الحضور', 'Check-in selfie'], selfie_title_out: ['صورة الانصراف', 'Check-out selfie'],
    selfie_hint: ['ضع وجهك داخل الإطار ثم التقط الصورة', 'Place your face inside the frame, then take the photo'],
    selfie_starting: ['جارٍ تشغيل الكاميرا…', 'Starting camera…'],
    selfie_denied: ['الكاميرا غير مسموحة. اسمح بها من إعدادات المتصفح ثم أعد المحاولة.', 'Camera access is blocked. Allow it in your browser settings and try again.'],
    retake: ['إعادة', 'Retake'], use_photo: ['تأكيد التسجيل', 'Confirm'],
    // log
    log_days: ['أيام الحضور', 'Days present'], log_late: ['مرات التأخير', 'Late arrivals'], log_hours: ['إجمالي الساعات', 'Total hours'], log_excused: ['أيام بعذر', 'Excused days'],
    log_empty: ['لا يوجد سجل لهذا الشهر', 'No records for this month'],
    day_detail: ['تفاصيل اليوم', 'Day details'],
    // excuses
    ex_new: ['رفع عذر جديد', 'Submit an excuse'],
    ex_intro: ['صوّر التقرير الطبي أو أي مستند، وسيُرسل كملف PDF واحد إلى الموارد البشرية للمراجعة.', 'Photograph the medical report or document. It is sent as one PDF to HR for review.'],
    ex_kind: ['نوع العذر', 'Type'], ex_from: ['من تاريخ', 'From'], ex_to: ['إلى تاريخ', 'To'], ex_note: ['ملاحظة', 'Note'],
    ex_pages: ['صفحات المستند', 'Document pages'], ex_add_page: ['إضافة صفحة', 'Add page'], ex_or_pdf: ['أو اختر ملف PDF', 'or choose a PDF file'],
    ex_send: ['إرسال للموارد البشرية', 'Send to HR'], ex_sent: ['تم إرسال العذر للمراجعة', 'Excuse sent for review'],
    ex_need_pages: ['أضف صورة صفحة واحدة على الأقل', 'Add at least one page photo'],
    ex_empty: ['لم ترفع أي عذر بعد', 'No excuses submitted yet'], ex_empty_s: ['عند الغياب لعذر طبي أو غيره، ارفع المستند هنا', 'If you are absent for a medical or other reason, upload the document here'],
    ex_mine: ['أعذاري', 'My excuses'], ex_open: ['فتح الملف', 'Open file'], ex_days: ['{n} يوم', '{n} day(s)'], ex_hr_note: ['ملاحظة الموارد البشرية', 'HR note'],
    building_pdf: ['جارٍ تجهيز الملف…', 'Preparing file…'],
    // account
    me_info: ['بياناتي', 'My details'], me_code: ['الرقم الوظيفي', 'Employee no.'], me_dept: ['القسم', 'Department'], me_job: ['المسمى الوظيفي', 'Job title'],
    me_hours: ['ساعات الدوام', 'Working hours'], me_id: ['رقم الهوية', 'ID number'], me_prefs: ['التفضيلات', 'Preferences'],
    me_office: ['المكتب', 'Office'], me_office_v: ['{o} · نطاق {r} م', '{o} · {r} m area'], me_any_office: ['أي مكتب من مكاتب الشركة', 'Any company office'],
    me_week: ['جدول الأسبوع', 'Weekly schedule'], day_off: ['إجازة', 'Day off'],
    install_t: ['أضف التطبيق إلى الشاشة الرئيسية', 'Add the app to your home screen'],
    install_ios: ['في Safari اضغط زر المشاركة ⬆︎ ثم «إضافة إلى الشاشة الرئيسية».', 'In Safari tap Share ⬆︎, then “Add to Home Screen”.'],
    install_android: ['في Chrome اضغط القائمة ⋮ ثم «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».', 'In Chrome tap the ⋮ menu, then “Add to Home screen” or “Install app”.'],
    install_btn: ['تثبيت التطبيق', 'Install app'],
    signout_q: ['تسجيل الخروج من هذا الجهاز؟', 'Sign out on this device?'],
  });

  // Steps for turning location on, per phone/browser.
  I.add({
    'ls.ios_svc': ['افتح الإعدادات ← الخصوصية والأمان ← خدمات الموقع، وتأكد أنها مفعّلة.', 'Open Settings → Privacy & Security → Location Services and make sure it is on.'],
    'ls.ios_safari': ['في نفس الصفحة اختر «مواقع Safari» ← «أثناء استخدام التطبيق»، وفعّل «الموقع الدقيق».', 'On the same screen choose “Safari Websites” → “While Using the App”, and turn on “Precise Location”.'],
    'ls.ios_safari2': ['ارجع إلى Safari واضغط «aA» بجانب العنوان ← إعدادات موقع الويب ← الموقع ← «السماح».', 'Back in Safari tap “aA” next to the address → Website Settings → Location → “Allow”.'],
    'ls.ios_chrome': ['في الإعدادات انزل إلى «Chrome» ← الموقع ← «أثناء استخدام التطبيق»، وفعّل «الموقع الدقيق».', 'In Settings scroll to “Chrome” → Location → “While Using the App”, and turn on “Precise Location”.'],
    'ls.ios_other': ['في الإعدادات اختر المتصفح الذي تستخدمه ← الموقع ← «أثناء استخدام التطبيق».', 'In Settings choose the browser you use → Location → “While Using the App”.'],
    'ls.ios_inapp': ['أنت تفتح الصفحة داخل تطبيق آخر لا يسمح بالموقع. افتحها في Safari من زر «⋯» ← «فتح في Safari».', 'You opened the page inside another app that blocks location. Open it in Safari via “⋯” → “Open in Safari”.'],
    'ls.android_bar': ['اسحب شريط الإشعارات من الأعلى وفعّل «الموقع».', 'Swipe down from the top and turn on “Location”.'],
    'ls.android_chrome': ['في Chrome اضغط الأيقونة بجانب العنوان ← الأذونات ← الموقع ← السماح.', 'In Chrome tap the icon next to the address → Permissions → Location → Allow.'],
    'ls.android_chrome2': ['إذا لم تنجح: الإعدادات ← التطبيقات ← Chrome ← الأذونات ← الموقع ← «السماح أثناء الاستخدام» مع «الموقع الدقيق».', 'If that fails: Settings → Apps → Chrome → Permissions → Location → “Allow while using” with “Precise location”.'],
    'ls.samsung': ['الإعدادات ← التطبيقات ← Samsung Internet ← الأذونات ← الموقع ← «السماح أثناء الاستخدام».', 'Settings → Apps → Samsung Internet → Permissions → Location → “Allow while using”.'],
    'ls.reload': ['اضغط «إعادة تحميل الصفحة» بالأسفل، ثم «السماح» عند السؤال.', 'Tap “Reload page” below, then “Allow” when asked.'],
    'ls.other': ['فعّل خدمة الموقع في جهازك واسمح للمتصفح باستخدامها.', 'Turn on location on your device and allow the browser to use it.'],
    'ls.off_toggle': ['أطفئ خدمة الموقع وشغّلها مرة أخرى، أو أعد تشغيل الهاتف.', 'Turn Location off and on again, or restart the phone.'],
    'ls.off_window': ['اقترب من نافذة إذا كنت داخل المبنى، وتأكد من اتصال الإنترنت.', 'Move near a window if you are indoors, and check your internet connection.'],
    'ls.off_accuracy': ['أندرويد: الإعدادات ← الموقع ← خدمات الموقع ← «دقة الموقع من Google»: فعّلها.', 'Android: Settings → Location → Location services → “Google Location Accuracy”: turn it on.'],
    'ls.retry': ['اضغط «إعادة المحاولة».', 'Tap “Try again”.'],
  });
  const LOC_STEPS = {
    'ios-safari': ['ls.ios_svc', 'ls.ios_safari', 'ls.ios_safari2', 'ls.reload'],
    'ios-chrome': ['ls.ios_svc', 'ls.ios_chrome', 'ls.reload'],
    'ios-other': ['ls.ios_svc', 'ls.ios_other', 'ls.reload'],
    'ios-inapp': ['ls.ios_inapp', 'ls.reload'],
    'android-chrome': ['ls.android_bar', 'ls.android_chrome', 'ls.android_chrome2', 'ls.reload'],
    'android-samsung': ['ls.android_bar', 'ls.samsung', 'ls.reload'],
    other: ['ls.other', 'ls.reload'],
    'ios-app': ['ls.ios_svc', 'ls.app_settings', 'ls.retry'],
  };
  const LOC_OFF = { ios: ['ls.ios_svc', 'ls.off_toggle', 'ls.off_window', 'ls.retry'], android: ['ls.android_bar', 'ls.off_accuracy', 'ls.off_window', 'ls.retry'], other: ['ls.other', 'ls.off_window', 'ls.retry'] };

  const state = { token: U.store.get(TOKEN_KEY), me: null, tab: 'home', offset: 0, pos: null, geo: 'pending', timers: [], month: null, monthData: null, excuses: null, leaves: null };

  document.querySelectorAll('[data-icon]').forEach((el) => { el.outerHTML = U.ICONS[el.dataset.icon]; });
  $('#loginMark').outerHTML = U.MARK;
  $('#topMark').outerHTML = U.MARK;
  $('#pinEye').innerHTML = U.ICONS.eye;
  I.apply();

  /* ───────── boot & sign-in ───────── */
  async function boot() {
    if (!state.token) return showLogin(true);
    try { await loadMe(); showApp(); } catch (e) {
      if (e.code === 'unauthorized') return signOut(true);
      showLogin(); U.toast(U.errorText(e), 'bad');
    }
  }
  // iPhone app: a local "forgot to check out?" reminder 30 minutes after today's shift ends.
  function localEpoch(date, hm, tz) {
    const guess = Date.parse(`${date}T${hm}:00Z`);
    const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(guess));
    const g = (k) => (p.find((x) => x.type === k) || {}).value;
    const shown = Date.parse(`${g('year')}-${g('month')}-${g('day')}T${g('hour') === '24' ? '00' : g('hour')}:${g('minute')}:00Z`);
    return guess - (shown - guess);
  }
  function scheduleReminder() {
    const me = state.me, td = me.today;
    if (!U.native || !td || !td.last_in) return;
    const opts = me.shifts || [];
    const end = td.shift_end || (opts[chosenShift()] || {}).end;
    if (!end) return;
    U.native.call('remind.checkout', { at: localEpoch(me.today_date, end, me.timezone) + 30 * 60000,
      title: t('rem_title'), body: t('rem_body', { t: U.fmtTime(new Date(localEpoch(me.today_date, end, me.timezone)).toISOString(), me.timezone) }) });
  }
  async function loadMe() {
    const me = await U.rpc('emp_me', { p_token: state.token });
    state.me = me;
    state.offset = new Date(me.server_now).getTime() - Date.now();
    if (U.native) { if (me.today && me.today.last_in) scheduleReminder(); else U.native.call('remind.cancel'); }
    return me;
  }
  function showLogin(auto) {
    $('#app').classList.add('hidden'); $('#tabbar').classList.add('hidden');
    $('#login').classList.remove('hidden');
    const saved = U.store.get('usl.emp.id');
    if (saved) $('#loginId').value = saved;
    bioButton(auto);
    if (!U.native) setTimeout(() => (saved ? $('#pin') : $('#loginId')).focus(), 300);
  }
  // Face ID / Touch ID (iPhone app only): a button on the sign-in screen, offered after a normal sign-in.
  let bio = null;
  const bioName = () => (bio && bio.type === 'touchID' ? 'Touch ID' : 'Face ID');
  async function bioButton(auto) {
    const old = $('#bioBtn'); if (old) old.remove();
    if (!U.native) return;
    bio = await U.native.call('bio.status');
    if (!bio || !bio.available || !bio.saved) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'bioBtn'; b.className = 'btn ghost block'; b.style.marginTop = '10px';
    b.innerHTML = `${U.ICONS.shield}${esc(t('bio_login', { b: bioName() }))}`;
    b.onclick = bioLogin;
    $('#loginBtn').after(b);
    if (auto) setTimeout(bioLogin, 350);
  }
  async function bioLogin() {
    const r = await U.native.call('bio.login');
    if (!r || !r.ok) return;
    $('#loginId').value = r.id; $('#pin').value = r.pin;
    doLogin(r.id, r.pin, true);
  }
  function showApp() {
    $('#login').classList.add('hidden');
    $('#app').classList.remove('hidden'); $('#tabbar').classList.remove('hidden');
    if (!noPunch()) startGeo();   // no location prompt for someone who never checks in
    render();
  }
  $('#pinEye').onclick = () => {
    const p = $('#pin'); const show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    $('#pinEye').innerHTML = show ? U.ICONS.eyeOff : U.ICONS.eye;
  };
  $('#loginForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    doLogin(U.toDigits($('#loginId').value), U.toDigits($('#pin').value), false);
  });
  async function doLogin(id, pin, viaBio) {
    const form = $('#loginForm');
    const shake = () => { form.classList.remove('shake'); void form.offsetWidth; form.classList.add('shake'); U.vibrate([30, 40, 30]); };
    if (id.length < 9) { shake(); U.toast(t('e.bad_national_id'), 'bad'); return $('#loginId').focus(); }
    if (pin.length < 4) { shake(); return $('#pin').focus(); }
    const btn = $('#loginBtn');
    U.busy(btn, true);
    try {
      const r = await U.rpc('emp_login', { p_id: id, p_pin: pin });
      state.token = r.token;
      U.store.set(TOKEN_KEY, r.token);
      U.store.set('usl.emp.id', id);
      await loadMe();
      $('#pin').value = '';
      state.tab = 'home';
      showApp();
      if (U.native && !viaBio) U.native.call('bio.offer', { id, pin });
    } catch (e) {
      shake();
      if (viaBio && e.code === 'invalid_login') { U.native.call('bio.clear'); $('#pin').value = ''; bioButton(); return U.toast(t('bio_changed', { b: bioName() }), 'bad'); }
      U.toast(e.code === 'invalid_login' ? t('login_bad') : U.errorText(e), 'bad');
    } finally { U.busy(btn, false); }
  }
  function signOut(expired) {
    if (state.token && !expired) U.rpc('emp_logout', { p_token: state.token }).catch(() => {});
    U.store.del(TOKEN_KEY);
    state.token = null; state.me = null; state.monthData = null; state.excuses = null; state.leaves = null;
    clearTimers();
    showLogin();
    if (expired) U.toast(t('e.unauthorized'));
  }

  /* ───────── location ───────── */
  let watchId = null;
  const setPos = (p) => { state.pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() }; state.geo = 'ok'; };
  function startGeo() {
    if (!('geolocation' in navigator)) { state.geo = 'unsupported'; return; }
    if (watchId != null) return;
    watchId = navigator.geolocation.watchPosition(
      (p) => { setPos(p); updateGeo(); },
      (err) => { state.geo = err.code === 1 ? 'denied' : (state.pos ? 'ok' : 'error'); if (err.code === 1) state.pos = null; reportGeo(err); updateGeo(); },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 30000 });
  }
  function freshPosition() {
    return new Promise((resolve) => {
      if (state.pos && state.geo === 'ok' && Date.now() - state.pos.at < 20e3) return resolve(state.pos);
      if (!('geolocation' in navigator)) return resolve(null);
      const got = (p) => { setPos(p); resolve(state.pos); };
      const failed = (err) => { state.geo = err.code === 1 ? 'denied' : 'error'; if (err.code === 1) state.pos = null; reportGeo(err); resolve(state.pos); };
      navigator.geolocation.getCurrentPosition(got, (err) => {
        if (err.code === 1) return failed(err);
        navigator.geolocation.getCurrentPosition(got, failed, { enableHighAccuracy: false, maximumAge: 60000, timeout: 12000 });
      }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 });
    });
  }
  function restartGeo() {
    if (watchId != null && 'geolocation' in navigator) navigator.geolocation.clearWatch(watchId);
    watchId = null;
    if (state.geo !== 'ok') state.geo = 'pending';
    startGeo(); updateGeo();
    return freshPosition().then((p) => { updateGeo(); return p; });
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.me && !noPunch() && state.geo !== 'ok') restartGeo(); });

  function device() {
    const ua = navigator.userAgent || '';
    if (U.native) return 'ios-app';
    const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    if (ios) {
      if (/FBAN|FBAV|Instagram|Snapchat|Line\/|TikTok|WhatsApp/i.test(ua)) return 'ios-inapp';
      if (/CriOS/i.test(ua)) return 'ios-chrome';
      if (/FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua)) return 'ios-other';
      return 'ios-safari';
    }
    if (/Android/i.test(ua)) return /SamsungBrowser/i.test(ua) ? 'android-samsung' : 'android-chrome';
    return 'other';
  }
  const geoReported = new Set();
  function reportGeo(err) {
    const code = String(err && err.code != null ? err.code : 'unsupported');
    if (!state.token || geoReported.has(code)) return;
    geoReported.add(code);
    const send = (perm) => U.rpc('emp_client_log', { p_token: state.token, p_kind: 'location', p_code: code, p_message: String((err && err.message) || '').slice(0, 200), p_platform: device(), p_permission: perm || null }).catch(() => {});
    try {
      if (navigator.permissions && navigator.permissions.query) { navigator.permissions.query({ name: 'geolocation' }).then((r) => send(r.state), () => send(null)); return; }
    } catch (e) {}
    send(null);
  }

  // Which office am I at? The employee's own office, or the nearest when none is assigned.
  // Mirrors the server's rule (worker.js → fence).
  function nearestOffice() {
    const me = state.me;
    const cand = me.office ? [me.office] : (me.offices || []);
    if (!cand.length || !state.pos) return cand.length ? { o: cand[0], d: null } : null;
    const acc = state.pos.acc || 0;
    let best = null;
    for (const o of cand) {
      const d = U.distanceM(o.lat, o.lng, state.pos.lat, state.pos.lng);
      const inside = d <= o.radius + Math.min(acc, 75);
      if (!best || (inside && !best.inside) || (inside === best.inside && d - o.radius < best.d - best.o.radius)) best = { o, d, inside };
    }
    return best;
  }
  function geoInfo() {
    if (state.geo === 'unsupported') return { cls: 'bad', key: 'geo_error', ok: false, help: true };
    if (state.geo === 'denied') return { cls: 'bad', key: 'geo_denied', ok: false, help: true };
    if (!state.pos) return state.geo === 'error' ? { cls: 'bad', key: 'geo_error', ok: false, help: true } : { cls: 'warn', key: 'geo_pending', ok: false };
    const acc = Math.round(state.pos.acc || 0);
    const n = nearestOffice();
    if (!n) return { cls: 'warn', key: 'geo_unset', ok: true, sub: t('geo_unset_s') };
    const o = n.o, d = n.d, name = U.officeName(o);
    const sub = t('geo_dist', { d: U.fmtDistance(d), a: U.n(acc), o: name });
    const vars = { o: name };
    if (state.me.employee.geofence_exempt && !n.inside) return { cls: 'ok', key: 'geo_anywhere', ok: true, sub, d, acc, o, vars };
    if (n.inside) return { cls: 'ok', key: 'geo_in', ok: true, sub, d, acc, o, vars };
    const ms = todayPermits('approved').find((p) => p.kind === 'mission' && p.lat != null && U.distanceM(p.lat, p.lng, state.pos.lat, state.pos.lng) <= (state.me.mission_radius || 500) + Math.min(acc, 75));
    if (ms) return { cls: 'ok', key: 'geo_mission', ok: true, sub: ms.place || '', d, acc, o, vars };
    if (acc > 150 && d - acc <= o.radius) return { cls: 'warn', key: 'geo_weak', ok: false, sub, d, acc, weak: true, o, vars };
    return { cls: 'bad', key: 'geo_out', ok: false, sub, d, acc, out: true, o, vars };
  }
  function radarSvg(g) {
    // office zone in the centre; my dot placed by bearing, scaled so the zone fills half the radar
    let x = 23, y = 23;
    const o = g && g.o;
    if (state.pos && o) {
      const d = U.distanceM(o.lat, o.lng, state.pos.lat, state.pos.lng);
      const dy = (state.pos.lat - o.lat) * 111320, dx = (state.pos.lng - o.lng) * 111320 * Math.cos(o.lat * Math.PI / 180);
      const scale = 10 / (o.radius || 250);
      const rr = Math.min(19, d * scale);
      const ang = Math.atan2(dy, dx);
      x = 23 + Math.cos(ang) * rr; y = 23 - Math.sin(ang) * rr;
    }
    return `<svg class="radar" viewBox="0 0 46 46"><circle class="ring" cx="23" cy="23" r="21.5"/><circle class="zone" cx="23" cy="23" r="10"/>
      ${state.pos ? `<circle class="pulse" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/><circle class="me" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5"/>` : ''}</svg>`;
  }
  function updateGeo() {
    const el = $('#geo');
    if (!el) return;
    const g = geoInfo();
    const tappable = !g.ok && g.key !== 'geo_pending';
    el.className = `geo ${g.cls}${tappable ? ' tap' : ''}`;
    el.innerHTML = `${radarSvg(g)}<div><div class="gt">${esc(t(g.key, g.vars))}</div><div class="gs">${esc(g.sub || (g.help ? t('geo_tap') : ''))}</div></div>${tappable ? U.ICONS.chevron.replace('<svg', '<svg class="chev"') : ''}`;
    el.onclick = tappable ? () => (g.help ? locationHelp() : g.out ? outOfRangeSheet({ distance: g.d, radius: g.o.radius, office_name: g.o.name, office_name_en: g.o.name_en }) : restartGeo()) : null;
    const btn = $('#punchBtn');
    if (btn && !btn.classList.contains('loading') && !btn.classList.contains('success')) {
      btn.classList.toggle('locked', !g.ok);
      $('.hint', btn).textContent = g.ok ? t('punch_hint') : g.out ? t('punch_locked') : t(g.key, g.vars);
    }
  }

  let helpOpen = false;
  function locationHelp() {
    if (helpOpen) return;
    helpOpen = true;
    const d = device();
    const off = state.geo === 'error';
    const list = off ? (LOC_OFF[d.split('-')[0]] || LOC_OFF.other) : (LOC_STEPS[d] || LOC_STEPS.other);
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Location</span><h3 style="margin-top:6px">${esc(t(off ? 'loc_title_off' : 'loc_title_denied'))}</h3>
      <p class="muted small" style="margin-top:6px">${esc(t(off ? 'loc_intro_off' : 'loc_intro_denied'))}</p></div></div>
      <ol class="steps">${list.map((k, i) => `<li><span class="n num">${i + 1}</span><span>${esc(t(k))}</span></li>`).join('')}</ol>
      <button class="btn block" id="lhRetry">${esc(t('retry'))}</button>
      <button class="btn ghost block" id="lhReload" style="margin-top:10px">${esc(t('reload_page'))}</button>`, (el, close) => {
      $('#lhReload', el).onclick = () => location.reload();
      $('#lhRetry', el).onclick = async (ev) => {
        const b = ev.currentTarget; U.busy(b, true);
        const p = await restartGeo(); U.busy(b, false);
        if (p && state.geo === 'ok') { close(); U.toast(t('loc_ok'), 'ok'); }
        else U.toast(t(state.geo === 'denied' ? 'loc_still_denied' : 'loc_still_off'), 'bad');
      };
    }, () => { helpOpen = false; });
  }
  function outOfRangeSheet(d, logged, weak) {
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Geofence</span><h3 style="margin-top:6px">${esc(t(weak ? 'weak_title' : 'oor_title'))}</h3></div></div>
      <div class="card flat" style="display:flex;gap:14px;align-items:center;margin-bottom:14px">
        <div style="width:54px;height:54px;border-radius:14px;background:var(--bad-soft);color:var(--bad);display:grid;place-items:center;flex:none">${U.ICONS.building.replace('<svg', '<svg style="width:26px;height:26px"')}</div>
        <div><div style="font-size:22px;font-weight:600" class="num">${esc(U.fmtDistance(d.distance))}</div><div class="muted small">${esc(t('acc_line', { a: U.n(d.accuracy != null ? d.accuracy : state.pos ? Math.round(state.pos.acc) : 0) }))}</div></div>
      </div>
      <p style="margin-bottom:10px">${esc(weak ? U.errorText({ code: 'location_weak', data: d }) : t('oor_text', { d: U.fmtDistance(d.distance), r: U.n(d.radius), o: (I.lang === 'en' && d.office_name_en) || d.office_name || '' }))}</p>
      ${logged ? `<p class="muted small" style="margin-bottom:10px">${esc(t('oor_logged'))}</p>` : ''}
      <p class="muted small" style="margin-bottom:18px">${esc(t('oor_tip'))}</p>
      <button class="btn block" id="oorRetry">${esc(t('retry'))}</button>`, (el, close) => {
      $('#oorRetry', el).onclick = async (ev) => { U.busy(ev.currentTarget, true); await restartGeo(); close(); };
    });
  }

  /* ───────── render ───────── */
  function clearTimers() { state.timers.forEach(clearInterval); state.timers = []; }
  const now = () => new Date(Date.now() + state.offset);

  function render() {
    clearTimers();
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === state.tab));
    const e = state.me.employee;
    $('#topAvatar').textContent = U.initials(U.displayName(e));
    $('#topAvatar').onclick = () => go('me');
    const v = $('#view');
    v.innerHTML = state.tab === 'home' ? homeView() : state.tab === 'log' ? logView() : state.tab === 'excuses' ? excusesView() : meView();
    v.classList.remove('fade-in'); void v.offsetWidth; v.classList.add('fade-in');
    if (state.tab === 'home') mountHome();
    if (state.tab === 'log') mountLog();
    if (state.tab === 'excuses') mountExcuses();
    if (state.tab === 'me') mountMe();
  }
  function go(tab) { if (state.tab === tab) return; state.tab = tab; U.vibrate(6); render(); window.scrollTo({ top: 0 }); }
  document.querySelectorAll('.tab').forEach((x) => x.addEventListener('click', () => go(x.dataset.tab)));
  window.addEventListener('usl:lang', () => { if (state.me) render(); });

  async function refresh() {
    try { await loadMe(); render(); } catch (e) { if (e.code === 'unauthorized') return signOut(true); U.toast(U.errorText(e), 'bad'); }
  }

  // A day off by this employee's weekly schedule (office schedule, or company weekend).
  const isOff = (date) => { const w = state.me.week; return w ? !w[U.weekdayOf(date)] : (state.me.weekend_days || []).includes(U.weekdayOf(date)); };
  // HR marked this employee as 'no check-in needed' (a check-in already open can still be closed).
  const noPunch = () => state.me.employee.attendance_mode === 'none' && !(state.me.today && state.me.today.check_in);
  const countFrom = () => state.me.count_from || (state.me.employee.created_at || '').slice(0, 10); // earlier days are never absent
  const todayPermits = (status) => (state.me.permits || []).filter((p) => p.date_from <= state.me.today_date && p.date_to >= state.me.today_date && (!status || p.status === status));
  const missionOn = (date) => U.permitsOn(state.me.permits, null, date).some((p) => p.kind === 'mission');
  const punchState = () => (state.me.today && state.me.today.last_in ? 'out' : 'in');
  const workedMs = (td, n) => (td ? Number(td.worked_minutes || 0) * 60000 + (td.last_in ? Math.max(0, n - new Date(td.last_in)) : 0) : 0);
  const holidayOn = (date, list) => (list || state.me.holidays || []).find((h) => h.date_from <= date && h.date_to >= date) || null;
  const leaveOn = (date, list) => (list || state.me.leaves || []).find((l) => l.status === 'approved' && l.date_from <= date && l.date_to >= date) || null;
  function dayClass(date, rec) {
    const me = state.me;
    if (rec && rec.check_in) return rec.status === 'late' ? 'late' : 'present';
    if (holidayOn(date)) return 'holiday';
    if (leaveOn(date)) return 'leave';
    if ((me.excuses || []).some((x) => x.status === 'approved' && x.date_from <= date && x.date_to >= date)) return 'excused';
    if (isOff(date)) return 'off';
    if (missionOn(date)) return 'excused';
    if (date >= me.today_date || U.exemptOn(me.employee, date)) return '';
    return date >= countFrom() ? 'absent' : '';
  }

  function homeView() {
    const me = state.me, e = me.employee, td = me.today || {};
    const ps = punchState();
    const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: me.timezone }).format(now()));
    const firstName = U.displayName(e).split(' ')[0];
    const lbl = ps === 'out' ? t('do_out') : td.check_in ? t('do_in_again') : t('do_in');
    const prints = me.today_punches || [];
    const isWeekend = isOff(me.today_date);
    const hol = holidayOn(me.today_date), lv = leaveOn(me.today_date);
    const status = td.check_in ? U.pill(td.status) : hol ? U.pill('holiday') : lv ? U.pill('leave') : isWeekend ? U.pill('off') : `<span class="pill">${esc(t('not_yet'))}</span>`;
    const map = Object.fromEntries((me.history || []).map((h) => [h.work_date, h]));
    let week = '';
    for (let i = 6; i >= 0; i--) {
      const d = U.addDays(me.today_date, -i);
      const cls = dayClass(d, map[d]);
      week += `<div><div class="d">${esc(U.fmtDate(d, { weekday: I.lang === 'en' ? 'short' : 'narrow', day: undefined, month: undefined }))}</div><div class="b ${cls} ${i === 0 ? 'today' : ''} num">${Number(d.slice(8))}</div></div>`;
    }
    return `
      <div class="greet"><span class="eyebrow">${esc(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: me.timezone }))}</span>
        <h1>${esc(t('greet', { g: t(hour < 12 ? 'morning' : 'evening'), name: firstName }))}</h1></div>
      <section class="card presence">
        <div class="clock"><div class="time num" id="clockTime">--:--</div><div class="date" id="clockDate"></div><div class="hijri">${esc(U.fmtHijri(me.timezone))}</div></div>
        ${noPunch() ? `<div class="no-punch"><div class="ico">${U.ICONS.check}</div><b>${esc(t('no_punch_t'))}</b><p class="muted small">${esc(t('no_punch_d'))}</p></div>` : `<div class="punch-wrap">
          <svg class="punch-ring" viewBox="0 0 196 196"><circle class="track" cx="98" cy="98" r="97"/><circle class="tick" cx="98" cy="98" r="91"/><circle class="arc" cx="98" cy="98" r="97"/></svg>
          <button class="punch ${ps}" id="punchBtn" type="button">
            <span class="fp-wrap">${U.ICONS.fingerprint.replace('<svg', '<svg class="fp"')}</span>
            <span class="lbl">${esc(lbl)}</span><span class="hint">${esc(t('punch_hint'))}</span>
          </button>
        </div>
        <div class="geo" id="geo"></div>`}
      </section>
      ${noPunch() ? '' : `<section class="card">
        <div class="stats3">
          <div><div class="k">${esc(t('check_in'))}</div><div class="v num">${U.fmtTime(td.check_in, me.timezone)}</div></div>
          <div><div class="k">${esc(t('check_out'))}</div><div class="v num">${td.last_in ? '—' : U.fmtTime(td.check_out, me.timezone)}</div></div>
          <div><div class="k">${esc(t('worked'))}</div><div class="v num" id="worked">${td.check_in ? '' : '00:00:00'}</div></div>
        </div>
      </section>`}
      ${hol || lv ? `<div class="note" style="margin:14px 0">${U.ICONS.calendar}<span>${esc(hol ? t('holiday_today', { n: I.lang === 'en' && hol.name_en ? hol.name_en : hol.name }) : t('leave_today'))}</span></div>` : ''}
      ${todayPermits().map((p) => `<div class="note" style="margin:14px 0">${p.kind === 'mission' ? U.ICONS.pin : U.ICONS.clock}<span><b>${esc(U.permitText(p))}</b><br>${esc(t(p.status === 'approved' ? 'pm_today_ok' : 'pm_wait'))}${p.kind === 'mission' && p.status === 'approved' ? ' · ' + esc(t('pm_mission_hint')) : ''}</span></div>`).join('')}
      ${noPunch() ? '' : `<section class="card">${shiftCard(status)}</section>`}
      ${prints.length ? `<div class="section-title"><h2>${esc(t('today_prints'))}</h2></div>
      <section class="card"><div class="timeline">${prints.map((p, i) => `<div class="tl ${p.type}" style="animation-delay:${i * 50}ms"><b>${esc(t(p.type === 'in' ? 'in_word' : 'out_word'))}</b>
        <span class="num">${U.fmtTime(p.at, me.timezone)}</span><span class="meta">${p.source === 'hr' ? esc(t('by_hr')) : p.distance != null ? esc(U.fmtDistance(p.distance)) : ''}</span></div>`).join('')}</div></section>` : ''}
      <div class="section-title"><h2>${esc(t('last7'))}</h2></div>
      <section class="card"><div class="week">${week}</div>
        <div class="legend">${U.pill('present')}${U.pill('late')}${U.pill('leave')}${U.pill('absent')}</div></section>`;
  }

  // Today's shift: one fixed shift, or a choice (e.g. 10–6 / 11–7) the employee makes each day.
  const shiftKey = () => 'usl.shift.' + state.me.employee.id;
  function chosenShift() {
    const me = state.me, opts = me.shifts || [], td = me.today;
    if (td && td.shift_start) { const i = opts.findIndex((o) => o.start === td.shift_start && o.end === td.shift_end); if (i >= 0) return i; }
    const saved = Number(U.store.get(shiftKey()));
    return saved >= 0 && saved < opts.length ? saved : 0;
  }
  function shiftCard(status) {
    const me = state.me, opts = me.shifts || [], td = me.today || {};
    const i = chosenShift(), cur = opts[i], flex = me.employee.attendance_mode === 'flexible' && !td.shift_start && !isOff(me.today_date);
    const head = `<div class="shift-row"><div class="ico">${U.ICONS.clock}</div><div style="flex:1"><div class="bold">${esc(t('today_shift'))}</div>
      <div class="muted small num">${cur ? `<span dir="ltr">${esc(cur.start)} – ${esc(cur.end)}</span>` : esc(t(flex ? 'any_time' : 'day_off'))}${me.office ? ' · ' + esc(U.officeName(me.office)) : ''}</div></div>${status}</div>`;
    if (flex) return `${head}<div class="tiny muted" style="margin-top:10px">${esc(t('flex_hint'))}</div>`;
    if (opts.length < 2) return head;
    let hint;
    if (td.check_in) {
      const late = U.localMinutes(td.check_in, me.timezone) - U.hmToMin(cur.start);
      hint = td.status === 'late' ? t('shift_late_by', { m: U.fmtMinutes(late), t: cur.start }) : t('shift_on_time', { t: cur.start });
    } else hint = `${t('shift_late_after', { t: addMin(cur.start, me.grace_minutes) })} · ${t('shift_leave_at', { t: cur.end })}`;
    return `${head}<div class="divider" style="margin:14px 0 12px"></div>
      <div class="small bold" style="margin-bottom:8px">${esc(t('shift_pick'))}</div>
      <div class="seg shift-seg" role="group">${opts.map((o, k) => `<button type="button" class="${k === i ? 'on' : ''} num" data-shift="${k}" dir="ltr">${esc(o.start)} – ${esc(o.end)}</button>`).join('')}</div>
      <div class="tiny ${td.check_in && td.status === 'late' ? '' : 'muted'}" style="margin-top:8px;${td.check_in && td.status === 'late' ? 'color:var(--warn)' : ''}">${esc(hint)}</div>`;
  }
  const addMin = (hm, m) => { const x = U.hmToMin(hm) + Number(m || 0); return `${String(Math.floor(x / 60) % 24).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
  function bindShift() {
    document.querySelectorAll('[data-shift]').forEach((b) => { b.onclick = async () => {
      const k = Number(b.dataset.shift);
      U.store.set(shiftKey(), String(k));
      U.vibrate(8);
      if (state.me.today && state.me.today.check_in) {
        try { await U.rpc('emp_set_shift', { p_token: state.token, p_shift: k }); await loadMe(); U.toast(t('shift_changed'), 'ok'); }
        catch (e) { if (e.code === 'unauthorized') return signOut(true); return U.toast(U.errorText(e), 'bad'); }
      }
      render();
    }; });
  }
  function mountHome() {
    bindShift();
    const tz = state.me.timezone;
    const tick = () => {
      const n = now();
      const parts = new Intl.DateTimeFormat(I.locale, { hour: 'numeric', minute: '2-digit', timeZone: tz }).formatToParts(n);
      const g = (k) => (parts.find((p) => p.type === k) || {}).value || '';
      const ct = $('#clockTime');
      if (ct) ct.innerHTML = `${g('hour')}:${g('minute')}${g('dayPeriod') ? `<small>${esc(g('dayPeriod'))}</small>` : ''}`;
      const cd = $('#clockDate');
      if (cd && !cd.textContent) cd.textContent = n.toLocaleDateString(I.locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
      const td = state.me.today, w = $('#worked');
      if (w && td && td.check_in) w.textContent = U.fmtClock(workedMs(td, n));
    };
    tick();
    state.timers.push(setInterval(tick, 1000));
    if (noPunch()) return;
    updateGeo();
    $('#punchBtn').addEventListener('click', onPunch);
  }

  async function onPunch() {
    const btn = $('#punchBtn');
    if (btn.classList.contains('loading') || btn.classList.contains('success')) return;
    const ps = punchState();
    U.vibrate(10);
    // 1) a position is required
    let pos = state.pos;
    if (!pos || state.geo !== 'ok') {
      $('.hint', btn).textContent = t('locating');
      pos = await freshPosition();
      updateGeo();
      if (!pos || state.geo !== 'ok') return state.geo === 'pending' ? U.toast(t('geo_pending')) : locationHelp();
    }
    // 2) clearly outside → ask the server anyway (it logs the attempt for HR), skip the selfie
    let g = geoInfo();
    if (g.out || g.weak) {
      pos = await freshPosition(); updateGeo(); g = geoInfo();
    }
    if (g.out || g.weak) {
      try {
        await U.rpc('emp_punch', { p_token: state.token, p_type: ps, p_lat: pos.lat, p_lng: pos.lng, p_accuracy: pos.acc, p_photo: null });
      } catch (e) {
        if (e.code === 'out_of_range' || e.code === 'location_weak') return outOfRangeSheet(e.data, true, e.code === 'location_weak');
        if (e.code === 'unauthorized') return signOut(true);
        if (e.code !== 'photo_required') return U.toast(U.errorText(e), 'bad');
        // the server accepted the position after all: continue with the selfie
      }
    }
    // 3) live selfie
    const photo = await selfieSheet(ps);
    if (!photo) return;
    // 4) submit with a fresh position
    btn.classList.add('loading');
    $('.lbl', btn).textContent = t('punch_wait');
    try {
      pos = (await freshPosition()) || pos;
      const r = await U.rpc('emp_punch', { p_token: state.token, p_type: ps, p_lat: pos.lat, p_lng: pos.lng, p_accuracy: pos.acc, p_photo: photo, p_shift: chosenShift() });
      btn.classList.remove('loading', 'locked');
      btn.classList.add('success');
      $('.fp-wrap', btn).innerHTML = U.ICONS.check.replace('<svg', '<svg class="ok-check"');
      $('.lbl', btn).textContent = t(ps === 'in' ? 'done_in' : 'done_out');
      $('.hint', btn).textContent = U.fmtTime(r.at, state.me.timezone);
      const rp = document.createElement('span'); rp.className = 'ripple'; btn.parentElement.appendChild(rp); setTimeout(() => rp.remove(), 1100);
      U.vibrate([20, 60, 40]);
      U.toast(ps === 'in' ? t(r.status === 'late' && !state.me.today ? 'toast_in_late' : 'toast_in') : t('toast_out'), 'ok');
      if (U.native && ps === 'out') U.native.call('remind.cancel');
      setTimeout(async () => { try { await loadMe(); } catch (e) {} if (state.tab === 'home') render(); }, 1700);
    } catch (e) {
      btn.classList.remove('loading');
      $('.lbl', btn).textContent = t(ps === 'out' ? 'do_out' : 'do_in');
      btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake');
      U.vibrate([40, 50, 40]);
      if (e.code === 'unauthorized') return signOut(true);
      if (e.code === 'out_of_range' || e.code === 'location_weak') return outOfRangeSheet(e.data, true, e.code === 'location_weak');
      U.toast(U.errorText(e), 'bad');
      updateGeo();
      if (/^already_|^not_checked/.test(e.code || '')) refresh();
    }
  }

  /* ───────── selfie camera (front camera, no gallery) ───────── */
  function selfieSheet(ps) {
    return new Promise((resolve) => {
      let stream = null, photo = null, done = false;
      const stop = () => { if (stream) stream.getTracks().forEach((x) => x.stop()); stream = null; };
      U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Selfie</span><h3 style="margin-top:6px">${esc(t(ps === 'in' ? 'selfie_title_in' : 'selfie_title_out'))}</h3>
        <p class="muted small" style="margin-top:4px">${esc(t('selfie_hint'))}</p></div><button class="icon-btn x" data-close aria-label="${esc(t('close'))}">${U.ICONS.x}</button></div>
        <div class="cam" id="cam"><video id="camVideo" playsinline autoplay muted></video><div class="frame"></div><div class="corners"><i></i><i></i><i></i><i></i></div><div class="msg" id="camMsg">${esc(t('selfie_starting'))}</div></div>
        <div id="camCtl"><button class="shutter" id="shutter" aria-label="${esc(t('take_photo'))}"><span></span></button></div>`, (el, close) => {
        const video = $('#camVideo', el), msg = $('#camMsg', el), ctl = $('#camCtl', el);
        const start = async () => {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 1280 } }, audio: false });
            video.srcObject = stream;
            await video.play().catch(() => {});
            msg.textContent = '';
          } catch (e) {
            msg.textContent = t('selfie_denied');
            U.rpc('emp_client_log', { p_token: state.token, p_kind: 'camera', p_code: String(e && e.name || 'error').slice(0, 20), p_message: String(e && e.message || '').slice(0, 200), p_platform: device() }).catch(() => {});
          }
        };
        const bindShutter = () => {
          $('#shutter', el).onclick = () => {
            if (!video.videoWidth) return;
            const max = 720, sc = Math.min(1, max / Math.max(video.videoWidth, video.videoHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(video.videoWidth * sc); c.height = Math.round(video.videoHeight * sc);
            const x = c.getContext('2d');
            x.translate(c.width, 0); x.scale(-1, 1);
            x.drawImage(video, 0, 0, c.width, c.height);
            let q = 0.78; photo = c.toDataURL('image/jpeg', q);
            while (photo.length > 760000 && q > 0.4) { q -= 0.12; photo = c.toDataURL('image/jpeg', q); }
            const f = document.createElement('div'); f.className = 'flash'; $('#cam', el).appendChild(f); setTimeout(() => f.remove(), 450);
            U.vibrate(15);
            stop();
            video.classList.add('hidden');
            const img = document.createElement('img'); img.src = photo; img.id = 'camShot'; $('#cam', el).prepend(img);
            ctl.innerHTML = `<div class="grid-2"><button class="btn ghost" id="retake">${esc(t('retake'))}</button><button class="btn gold" id="usePhoto">${U.ICONS.check}${esc(t('use_photo'))}</button></div>`;
            $('#retake', el).onclick = () => {
              photo = null; $('#camShot', el).remove(); video.classList.remove('hidden');
              ctl.innerHTML = `<button class="shutter" id="shutter"><span></span></button>`; bindShutter(); start();
            };
            $('#usePhoto', el).onclick = () => { done = true; close(); resolve(photo); };
          };
        };
        bindShutter();
        start();
      }, () => { stop(); if (!done) resolve(null); });
    });
  }

  /* ───────── my log (month calendar) ───────── */
  function monthRange(ym) {
    const [y, m] = ym.split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}`, days: last, first: new Date(Date.UTC(y, m - 1, 1)).getUTCDay() };
  }
  function logView() {
    if (!state.month) state.month = state.me.today_date.slice(0, 7);
    const ym = state.month, r = monthRange(ym);
    const title = new Date(ym + '-15T12:00:00Z').toLocaleDateString(I.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
    const atMax = ym >= state.me.today_date.slice(0, 7);
    return `<div class="month-nav"><button class="icon-btn" id="mPrev" aria-label="prev">${U.ICONS.chevronL}</button><h2>${esc(title)}</h2>
      <button class="icon-btn" id="mNext" ${atMax ? 'disabled style="opacity:.35"' : ''} aria-label="next">${U.ICONS.chevron}</button></div>
      <div id="logBody"><div class="tiles">${[1, 2, 3, 4].map(() => '<div class="tile"><div class="skel" style="height:44px"></div></div>').join('')}</div></div>`;
  }
  async function mountLog() {
    const shift = (k) => {
      const [y, m] = state.month.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 + k, 1));
      state.month = d.toISOString().slice(0, 7); state.monthData = null; render();
    };
    $('#mPrev').onclick = () => shift(-1);
    $('#mNext').onclick = () => { if (state.month < state.me.today_date.slice(0, 7)) shift(1); };
    const r = monthRange(state.month);
    try {
      if (!state.monthData || state.monthData.ym !== state.month) {
        const d = await U.rpc('emp_history', { p_token: state.token, p_from: r.from, p_to: r.to });
        state.monthData = { ym: state.month, ...d };
      }
    } catch (e) { if (e.code === 'unauthorized') return signOut(true); $('#logBody').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.tab !== 'log') return;
    const md = state.monthData, me = state.me;
    const by = Object.fromEntries(md.days.map((d) => [d.work_date, d]));
    const excusedOn = (d) => md.excuses.some((x) => x.status === 'approved' && x.date_from <= d && x.date_to >= d) || !!leaveOn(d, md.leaves || []);
    const present = md.days.filter((d) => d.check_in).length;
    const late = md.days.filter((d) => d.status === 'late').length;
    const mins = md.days.reduce((s, d) => s + Number(d.worked_minutes || 0), 0);
    let excused = 0;
    const firstDay = I.lang === 'en' ? 0 : 6; // Arabic calendars start on Saturday
    const wds = []; for (let i = 0; i < 7; i++) wds.push(new Date(Date.UTC(2026, 0, 4 + ((firstDay + i) % 7), 12)).toLocaleDateString(I.locale, { weekday: 'narrow', timeZone: 'UTC' }));
    let cells = wds.map((w) => `<div class="wd">${esc(w)}</div>`).join('');
    const lead = (r.first - firstDay + 7) % 7;
    for (let i = 0; i < lead; i++) cells += '<div></div>';
    for (let k = 1; k <= r.days; k++) {
      const date = `${state.month}-${String(k).padStart(2, '0')}`;
      const rec = by[date];
      let cls = date > me.today_date ? 'future' : rec && rec.check_in ? (rec.status === 'late' ? 'late' : 'present') : holidayOn(date, md.holidays || []) ? 'holiday' : leaveOn(date, md.leaves || []) ? 'leave' : excusedOn(date) ? 'excused' : isOff(date) ? 'off' : missionOn(date) ? 'excused' : U.exemptOn(me.employee, date) ? '' : date < me.today_date && date >= countFrom() ? 'absent' : '';
      if (cls === 'excused' || cls === 'leave') excused++;
      cells += `<button class="c ${cls} ${rec ? 'has' : ''} ${date === me.today_date ? 'today' : ''} num" data-date="${date}">${k}${rec && rec.edited ? '<i></i>' : ''}</button>`;
    }
    $('#logBody').innerHTML = `
      <div class="tiles">
        <div class="tile"><div class="k">${esc(t('log_days'))}</div><div class="v num">${U.n(present)}</div></div>
        <div class="tile"><div class="k">${esc(t('log_late'))}</div><div class="v num" style="color:${late ? 'var(--warn)' : 'inherit'}">${U.n(late)}</div></div>
        <div class="tile"><div class="k">${esc(t('log_hours'))}</div><div class="v num">${esc(U.fmtMinutes(mins))}</div></div>
        <div class="tile"><div class="k">${esc(t('log_excused'))}</div><div class="v num">${U.n(excused)}</div></div>
      </div>
      <section class="card" style="margin-top:14px"><div class="cal">${cells}</div>
        <div class="legend">${U.pill('present')}${U.pill('late')}${U.pill('leave')}${U.pill('holiday')}${U.pill('absent')}</div></section>
      ${md.days.length ? `<section class="card"><div class="list">${md.days.slice().reverse().map((d) => `<div class="li tap" data-date="${d.work_date}">
        <div class="main"><div class="t">${esc(U.fmtDate(d.work_date))}</div><div class="s num">${U.fmtTime(d.check_in, me.timezone)} → ${d.last_in ? '…' : U.fmtTime(d.check_out, me.timezone)} · ${esc(U.fmtMinutes(d.worked_minutes))}${d.shift_start ? ` · <span dir="ltr">${esc(d.shift_start)}–${esc(d.shift_end)}</span>` : ''}</div></div>
        ${d.edited ? `<span class="pill info plain">HR</span>` : ''}${U.pill(d.status)}</div>`).join('')}</div></section>`
        : `<div class="empty">${U.ICONS.calendar}<h4>${esc(t('log_empty'))}</h4></div>`}`;
    document.querySelectorAll('#logBody [data-date]').forEach((b) => b.addEventListener('click', () => { const d = by[b.dataset.date]; if (d) dayDetail(d); }));
  }
  function dayDetail(d) {
    const tz = state.me.timezone;
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">${esc(d.work_date)}</span><h3 style="margin-top:6px">${esc(U.fmtDate(d.work_date, { year: 'numeric' }))}</h3></div>
      <button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="kv"><span class="k">${esc(t('check_in'))}</span><span class="v num">${U.fmtTime(d.check_in, tz)}</span></div>
      <div class="kv"><span class="k">${esc(t('check_out'))}</span><span class="v num">${d.last_in ? '—' : U.fmtTime(d.check_out, tz)}</span></div>
      <div class="kv"><span class="k">${esc(t('worked'))}</span><span class="v num">${esc(U.fmtMinutes(d.worked_minutes))}</span></div>
      <div class="kv"><span class="k">${esc(t('today_shift'))}</span><span class="v">${d.shift_start ? `<span class="num" dir="ltr">${esc(d.shift_start)} – ${esc(d.shift_end)}</span> ` : ''}${U.pill(d.status)}</span></div>
      ${d.edited ? `<p class="muted small" style="margin-top:12px">${esc(t('edited_by_hr'))}</p>` : ''}`);
  }

  /* ───────── excuses ───────── */
  function excusesView() {
    const today = state.me.today_date;
    const hols = (state.me.holidays || []).filter((h) => h.date_to >= today);
    return `<div class="greet"><span class="eyebrow">Requests</span><h1>${esc(t('tab_excuses'))}</h1></div>
      <section class="card"><div class="card-head"><h3>${esc(t('pm_title'))}</h3></div><p class="muted small" style="margin:-6px 0 14px">${esc(t('pm_intro'))}</p>
        <div class="grid-2"><button class="btn" id="pmP">${U.ICONS.clock}${esc(t('pk_permission'))}</button><button class="btn gold" id="pmM">${U.ICONS.pin}${esc(t('pk_mission'))}</button></div>
        <div id="pmList" style="margin-top:12px"><div class="skel" style="height:48px"></div></div></section>
      <section class="card"><div class="card-head"><h3>${esc(t('rq_leave'))}</h3></div><p class="muted small" style="margin:-6px 0 14px">${esc(t('rq_leave_intro'))}</p>
        <button class="btn block" id="lvNew">${U.ICONS.calendar}${esc(t('rq_new_leave'))}</button>
        <div id="lvList" style="margin-top:12px"><div class="skel" style="height:48px"></div></div></section>
      ${hols.length ? `<section class="card"><div class="card-head"><h3>${esc(t('rq_holidays'))}</h3></div><div class="list">${hols.map((h) => `<div class="li"><div class="main"><div class="t">${esc(I.lang === 'en' && h.name_en ? h.name_en : h.name)}</div>
        <div class="s num">${esc(U.fmtDate(h.date_from, { weekday: 'short' }))}${h.date_to !== h.date_from ? ' – ' + esc(U.fmtDate(h.date_to, { weekday: 'short' })) : ''}</div></div>${U.pill('holiday')}</div>`).join('')}</div></section>` : ''}
      <section class="card"><div class="card-head"><h3>${esc(t('rq_sick'))}</h3></div><p class="muted small" style="margin:-6px 0 14px">${esc(t('ex_intro'))}</p>
        <button class="btn gold block" id="exNew">${U.ICONS.plus}${esc(t('ex_new'))}</button>
        <div id="exList" style="margin-top:12px"><div class="skel" style="height:56px"></div></div></section>`;
  }
  async function loadPermits() {
    try { if (!state.permits) state.permits = await U.rpc('emp_permits', { p_token: state.token }); }
    catch (e) { if (e.code === 'unauthorized') return signOut(true); const x = $('#pmList'); if (x) x.innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    const el = $('#pmList'); if (state.tab !== 'excuses' || !el) return;
    el.innerHTML = state.permits.length ? state.permits.map((p) => `<div class="ex-card"><div class="ico">${p.kind === 'mission' ? U.ICONS.pin : U.ICONS.clock}</div><div style="flex:1;min-width:0">
        <div class="row" style="justify-content:space-between"><b>${esc(t('pk_' + p.kind))}</b>${U.pill(p.status)}</div>
        <div class="muted small num">${esc(U.fmtDate(p.date_from, { weekday: 'short' }))}${p.date_to !== p.date_from ? ' – ' + esc(U.fmtDate(p.date_to, { weekday: 'short' })) : ''} · <span dir="ltr">${esc(p.time_from)}–${esc(p.time_to)}</span></div>
        ${p.place ? `<div class="small" style="margin-top:4px">${esc(p.place)} · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">${esc(t('pm_view'))}</a></div>` : ''}${p.reason ? `<div class="small" style="margin-top:4px">${esc(p.reason)}</div>` : ''}
        ${p.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(t('ex_hr_note'))}: ${esc(p.review_note)}</div>` : ''}
        ${p.status === 'pending' ? `<button class="link-btn small" data-pcancel="${p.id}" style="margin-top:6px;color:var(--bad)">${esc(t('rq_cancel'))}</button>` : ''}</div></div>`).join('') : `<p class="muted small center" style="padding:8px 0">${esc(t('pm_none'))}</p>`;
    el.querySelectorAll('[data-pcancel]').forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('pm_cancel_q'), '', t('rq_cancel')))) return;
      try { await U.rpc('emp_cancel_permit', { p_token: state.token, p_id: b.dataset.pcancel }); state.permits = null; await refresh(); } catch (e) { U.toast(U.errorText(e), 'bad'); }
    }; });
  }
  function permitSheet(kind) {
    const m = kind === 'mission', today = state.me.today_date, sh = (state.me.shifts || [])[chosenShift()] || { start: '10:00', end: '18:00' };
    let loc = null;
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">${m ? 'Mission' : 'Permission'}</span><h3 style="margin-top:6px">${esc(t('pk_' + kind))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      ${m ? `<div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('ex_from'))}</span><input class="input num" type="date" id="pmF" value="${today}" min="${U.addDays(today, -7)}" max="${U.addDays(today, 90)}"></label>
        <label class="field"><span>${esc(t('ex_to'))}</span><input class="input num" type="date" id="pmT" value="${today}" min="${U.addDays(today, -7)}" max="${U.addDays(today, 90)}"></label></div>`
        : `<label class="field"><span>${esc(t('pm_date'))}</span><input class="input num" type="date" id="pmF" value="${today}" min="${U.addDays(today, -7)}" max="${U.addDays(today, 90)}"></label>`}
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('pm_t1'))}</span><input class="input num" type="time" id="pmA" value="${esc(sh.start)}"></label>
        <label class="field"><span>${esc(t('pm_t2'))}</span><input class="input num" type="time" id="pmB" value="${esc(m ? sh.end : addMin(sh.start, 120))}"></label></div>
      ${m ? `<label class="field"><span>${esc(t('pm_place'))} *</span><input class="input" id="pmPlace" maxlength="120" placeholder="${esc(t('pm_place_ph'))}"></label>
        <div class="field"><span>${esc(t('pm_loc'))} *</span><button type="button" class="btn ghost block" id="pmHere">${U.ICONS.pin}${esc(t('pm_here'))}</button><div id="pmLoc" class="small" style="margin-top:8px"></div>
        <input class="input ltr" id="pmLink" inputmode="url" placeholder="${esc(t('pm_link'))}" style="margin-top:8px"></div>` : ''}
      <label class="field"><span>${esc(t(m ? 'pm_details' : 'rq_reason'))} ${m ? `<span class="faint">(${esc(t('optional'))})</span>` : '*'}</span><textarea class="input" id="pmR" maxlength="300"></textarea></label>
      <button class="btn block" id="pmSend">${esc(t(m ? 'pm_send_m' : 'pm_send_p'))}</button>`, (el, close) => {
      if (m) {
        $('#pmF', el).onchange = () => { if ($('#pmT', el).value < $('#pmF', el).value) $('#pmT', el).value = $('#pmF', el).value; };
        $('#pmHere', el).onclick = async (ev) => {
          const b = ev.currentTarget; U.busy(b, true);
          const p = await freshPosition(); U.busy(b, false);
          if (!p || state.geo !== 'ok') return U.toast(t('pm_no_loc'), 'bad');
          loc = { lat: p.lat, lng: p.lng, acc: Math.round(p.acc || 0) }; $('#pmLink', el).value = '';
          $('#pmLoc', el).innerHTML = `<span style="color:var(--ok)">✓ ${esc(t('pm_loc_ok', { a: U.n(loc.acc) }))}</span> · <a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${loc.lat},${loc.lng}">${esc(t('pm_view'))}</a>`;
        };
        $('#pmLink', el).oninput = () => { if ($('#pmLink', el).value.trim()) { loc = null; $('#pmLoc', el).innerHTML = ''; } };
      }
      $('#pmSend', el).onclick = async (ev) => {
        const b = ev.currentTarget, link = m ? $('#pmLink', el).value.trim() : '';
        const a = { p_token: state.token, p_kind: kind, p_from: $('#pmF', el).value, p_to: m ? $('#pmT', el).value : undefined, p_time_from: $('#pmA', el).value, p_time_to: $('#pmB', el).value, p_reason: $('#pmR', el).value.trim() || null };
        if (!a.p_time_from || !a.p_time_to || a.p_time_to <= a.p_time_from) return U.toast(t('e.bad_time'), 'bad');
        if (!m && !a.p_reason) { U.toast(t('e.missing_fields'), 'bad'); return $('#pmR', el).focus(); }
        if (m) {
          a.p_place = $('#pmPlace', el).value.trim();
          if (!a.p_place) { U.toast(t('e.place_required'), 'bad'); return $('#pmPlace', el).focus(); }
          if (link) a.p_map_link = link; else if (loc) Object.assign(a, { p_lat: loc.lat, p_lng: loc.lng, p_accuracy: loc.acc }); else return U.toast(t('e.location_required'), 'bad');
        }
        U.busy(b, true);
        try { await U.rpc('emp_request_permit', a); close(); U.toast(t('pm_sent'), 'ok'); state.permits = null; await refresh(); }
        catch (e) { U.busy(b, false); if (e.code === 'unauthorized') return signOut(true); U.toast(U.errorText(e), 'bad'); }
      };
    });
  }
  async function loadLeaves() {
    try { if (!state.leaves) state.leaves = await U.rpc('emp_leaves', { p_token: state.token }); }
    catch (e) { if (e.code === 'unauthorized') return signOut(true); $('#lvList').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.tab !== 'excuses') return;
    const el = $('#lvList');
    el.innerHTML = state.leaves.length ? state.leaves.map((l) => {
      const days = Math.round((Date.parse(l.date_to) - Date.parse(l.date_from)) / 86400e3) + 1;
      return `<div class="ex-card"><div class="ico">${U.ICONS.calendar}</div><div style="flex:1;min-width:0">
        <div class="row" style="justify-content:space-between"><b>${esc(t('lv_' + l.kind))}</b>${U.pill(l.status)}</div>
        <div class="muted small num">${esc(U.fmtDate(l.date_from, { weekday: 'short' }))}${l.date_to !== l.date_from ? ' – ' + esc(U.fmtDate(l.date_to, { weekday: 'short' })) : ''} · ${esc(t('ex_days', { n: U.n(days) }))}</div>
        ${l.reason ? `<div class="small" style="margin-top:4px">${esc(l.reason)}</div>` : ''}
        ${l.created_by === 'hr' ? `<div class="tiny muted" style="margin-top:4px">${esc(t('rq_by_hr'))}</div>` : ''}
        ${l.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(t('ex_hr_note'))}: ${esc(l.review_note)}</div>` : ''}
        ${l.status === 'pending' ? `<button class="link-btn small" data-cancel="${l.id}" style="margin-top:6px;color:var(--bad)">${esc(t('rq_cancel'))}</button>` : ''}
      </div></div>`;
    }).join('') : `<p class="muted small center" style="padding:8px 0">${esc(t('rq_none'))}</p>`;
    el.querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('rq_cancel_q'), '', t('rq_cancel')))) return;
      try { await U.rpc('emp_cancel_leave', { p_token: state.token, p_id: b.dataset.cancel }); state.leaves = null; render(); } catch (e) { U.toast(U.errorText(e), 'bad'); }
    }; });
  }
  function leaveSheet() {
    const today = state.me.today_date;
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">Leave</span><h3 style="margin-top:6px">${esc(t('rq_new_leave'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="field"><span>${esc(t('rq_kind'))}</span><div class="kind-pick">${['annual', 'emergency', 'unpaid', 'other'].map((k, i) => `<label><input type="radio" name="lvKind" value="${k}" ${i ? '' : 'checked'}>${esc(t('lv_' + k))}</label>`).join('')}</div></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('ex_from'))}</span><input class="input num" type="date" id="lvFrom" value="${U.addDays(today, 1)}" min="${U.addDays(today, -30)}"></label>
        <label class="field"><span>${esc(t('ex_to'))}</span><input class="input num" type="date" id="lvTo" value="${U.addDays(today, 1)}" min="${U.addDays(today, -30)}"></label></div>
      <label class="field"><span>${esc(t('rq_reason'))} <span class="faint">(${esc(t('optional'))})</span></span><textarea class="input" id="lvReason" maxlength="300"></textarea></label>
      <button class="btn block" id="lvSend">${esc(t('rq_send'))}</button>`, (el, close) => {
      $('#lvFrom', el).onchange = () => { if ($('#lvTo', el).value < $('#lvFrom', el).value) $('#lvTo', el).value = $('#lvFrom', el).value; };
      $('#lvSend', el).onclick = async (ev) => {
        const from = $('#lvFrom', el).value, to = $('#lvTo', el).value;
        if (!from || !to || to < from) return U.toast(t('e.bad_dates'), 'bad');
        const b = ev.currentTarget; U.busy(b, true);
        try {
          await U.rpc('emp_request_leave', { p_token: state.token, p_kind: el.querySelector('[name=lvKind]:checked').value, p_from: from, p_to: to, p_reason: $('#lvReason', el).value.trim() || null });
          close(); U.toast(t('rq_sent'), 'ok'); state.leaves = null; render();
        } catch (e) { U.busy(b, false); if (e.code === 'unauthorized') return signOut(true); U.toast(U.errorText(e), 'bad'); }
      };
    });
  }
  async function mountExcuses() {
    $('#pmP').onclick = () => permitSheet('permission'); $('#pmM').onclick = () => permitSheet('mission');
    state.permits = null; loadPermits();   // always fresh: HR may have answered
    $('#lvNew').onclick = leaveSheet;
    loadLeaves();
    $('#exNew').onclick = excuseSheet;
    try {
      if (!state.excuses) state.excuses = await U.rpc('emp_excuses', { p_token: state.token });
    } catch (e) { if (e.code === 'unauthorized') return signOut(true); $('#exList').innerHTML = `<div class="empty">${esc(U.errorText(e))}</div>`; return; }
    if (state.tab !== 'excuses') return;
    const list = state.excuses;
    $('#exList').innerHTML = list.length ? list.map((x) => {
      const days = Math.round((Date.parse(x.date_to) - Date.parse(x.date_from)) / 86400e3) + 1;
      return `<div class="ex-card"><div class="ico">${U.ICONS.doc}</div><div style="flex:1;min-width:0">
        <div class="row" style="justify-content:space-between"><b>${esc(t('ex_' + x.kind))}</b>${U.pill(x.status)}</div>
        <div class="muted small num">${esc(U.fmtDate(x.date_from, { weekday: undefined }))}${x.date_to !== x.date_from ? ' – ' + esc(U.fmtDate(x.date_to, { weekday: undefined })) : ''} · ${esc(t('ex_days', { n: U.n(days) }))}</div>
        ${x.note ? `<div class="small" style="margin-top:4px">${esc(x.note)}</div>` : ''}
        ${x.review_note ? `<div class="small" style="margin-top:6px;color:var(--gold-ink)">${esc(t('ex_hr_note'))}: ${esc(x.review_note)}</div>` : ''}
        ${x.url ? `<a class="small bold" href="${esc(x.url)}" target="_blank" rel="noopener" style="display:inline-block;margin-top:6px">${esc(t('ex_open'))}</a>` : ''}
      </div></div>`;
    }).join('') : `<div class="empty">${U.ICONS.doc}<h4>${esc(t('ex_empty'))}</h4><p class="small">${esc(t('ex_empty_s'))}</p></div>`;
  }
  function excuseSheet() {
    const today = state.me.today_date;
    const pages = []; let pdfFile = null;
    U.sheet(`<div class="sheet-head"><div><span class="eyebrow">New excuse</span><h3 style="margin-top:6px">${esc(t('ex_new'))}</h3></div><button class="icon-btn x" data-close>${U.ICONS.x}</button></div>
      <div class="field"><span>${esc(t('ex_kind'))}</span><div class="kind-pick">
        <label><input type="radio" name="exKind" value="sick" checked>${esc(t('ex_sick'))}</label><label><input type="radio" name="exKind" value="other">${esc(t('ex_other'))}</label></div></div>
      <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('ex_from'))}</span><input class="input num" type="date" id="exFrom" value="${today}" max="${U.addDays(today, 60)}"></label>
        <label class="field"><span>${esc(t('ex_to'))}</span><input class="input num" type="date" id="exTo" value="${today}" max="${U.addDays(today, 60)}"></label></div>
      <div class="field"><span>${esc(t('ex_pages'))}</span><div class="pages" id="exPages"></div>
        <input type="file" id="exCam" accept="image/*" capture="environment" class="hidden"><input type="file" id="exPdf" accept="application/pdf" class="hidden">
        <button class="link-btn small" id="exPickPdf">${esc(t('ex_or_pdf'))}</button></div>
      <label class="field"><span>${esc(t('ex_note'))} <span class="faint">(${esc(t('optional'))})</span></span><textarea class="input" id="exNote" maxlength="300"></textarea></label>
      <button class="btn block" id="exSend">${esc(t('ex_send'))}</button>`, (el, close) => {
      const drawPages = () => {
        $('#exPages', el).innerHTML = (pdfFile ? `<div class="pg" style="display:grid;place-items:center;color:var(--gold-ink)">${U.ICONS.doc}<button data-rm="pdf">${U.ICONS.x}</button></div>`
          : pages.map((p, i) => `<div class="pg"><img src="${p.dataUrl}" alt=""><button data-rm="${i}">${U.ICONS.x}</button></div>`).join(''))
          + (pdfFile ? '' : `<button class="add" id="exAdd">${U.ICONS.camera}${esc(t('ex_add_page'))}</button>`);
        el.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { if (b.dataset.rm === 'pdf') pdfFile = null; else pages.splice(Number(b.dataset.rm), 1); drawPages(); }; });
        const add = $('#exAdd', el); if (add) add.onclick = () => $('#exCam', el).click();
      };
      drawPages();
      $('#exCam', el).onchange = async (ev) => {
        const f = ev.target.files && ev.target.files[0]; ev.target.value = '';
        if (!f) return;
        const img = new Image();
        img.onload = () => { pages.push(window.UslPdf.pageFromSource(img, img.naturalWidth, img.naturalHeight, 1600)); URL.revokeObjectURL(img.src); drawPages(); };
        img.src = URL.createObjectURL(f);
      };
      $('#exPickPdf', el).onclick = () => $('#exPdf', el).click();
      $('#exPdf', el).onchange = (ev) => { const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (f) { pdfFile = f; pages.length = 0; drawPages(); } };
      $('#exSend', el).onclick = async (ev) => {
        const from = $('#exFrom', el).value, to = $('#exTo', el).value;
        if (!from || !to || to < from) return U.toast(t('e.bad_dates'), 'bad');
        if (!pages.length && !pdfFile) return U.toast(t('ex_need_pages'), 'bad');
        const b = ev.currentTarget; U.busy(b, true);
        try {
          const blob = pdfFile || window.UslPdf.build(pages);
          if (blob.size > 12 * 1024 * 1024) throw { code: 'pdf_too_large' };
          const dataUrl = await window.UslPdf.toDataUrl(blob);
          await U.rpc('emp_upload_excuse', { p_token: state.token, p_kind: el.querySelector('[name=exKind]:checked').value, p_from: from, p_to: to,
            p_note: $('#exNote', el).value.trim() || null, p_pages: pdfFile ? 1 : pages.length, p_pdf: dataUrl.replace(/^data:[^;]+;/, 'data:application/pdf;') });
          close(); U.toast(t('ex_sent'), 'ok');
          state.excuses = null; render();
        } catch (e) { U.busy(b, false); if (e.code === 'unauthorized') return signOut(true); U.toast(U.errorText(e), 'bad'); }
      };
    });
  }

  /* ───────── account ───────── */
  let installEvt = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; });
  function meView() {
    const e = state.me.employee, o = state.me.office;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    return `<div class="profile-head"><div class="avatar lg">${esc(U.initials(U.displayName(e)))}</div>
        <div><h1 style="font-size:20px">${esc(U.displayName(e))}</h1><div class="muted small">${esc([e.job_title, e.department].filter(Boolean).join(' · '))}</div></div></div>
      <section class="card"><div class="card-head"><h3 class="cap">${esc(t('me_info'))}</h3></div>
        <div class="kv"><span class="k">${esc(t('me_code'))}</span><span class="v num">${esc(e.code)}</span></div>
        <div class="kv"><span class="k">${esc(t('me_id'))}</span><span class="v num ltr">${esc(e.national_id || '—')}</span></div>
        ${e.department ? `<div class="kv"><span class="k">${esc(t('me_dept'))}</span><span class="v">${esc(e.department)}</span></div>` : ''}
        <div class="kv"><span class="k">${esc(t('me_office'))}</span><span class="v">${o ? esc(t('me_office_v', { o: U.officeName(o), r: U.n(o.radius) })) : esc(t('me_any_office'))}</span></div>
      </section>
      ${e.attendance_mode === 'none' ? '' : `<section class="card"><div class="card-head"><h3 class="cap">${esc(t('me_week'))}</h3></div>
        ${weekRows()}
      </section>`}
      <section class="card"><div class="card-head"><h3 class="cap">${esc(t('me_prefs'))}</h3></div>
        <div class="set-row"><span>${esc(t('language'))}</span>${I.switchHtml()}</div>
        <div class="set-row"><span>${esc(t('theme'))}</span>${U.theme.seg()}</div></section>
      <section class="card hidden" id="bioCard"></section>
      ${standalone || U.native ? '' : `<section class="card"><div class="install-tip"><div class="ico">${U.ICONS.share}</div><div style="flex:1"><div class="bold small">${esc(t('install_t'))}</div>
        <div class="muted tiny">${esc(t(ios ? 'install_ios' : 'install_android'))}</div></div>${installEvt ? `<button class="btn sm" id="installBtn">${esc(t('install_btn'))}</button>` : ''}</div></section>`}
      <button class="btn danger-ghost block" id="signOut" style="margin-top:18px">${U.ICONS.logout}${esc(t('sign_out'))}</button>
      <p class="center tiny faint" style="margin-top:18px">${esc(t('company_full'))}</p>`;
  }
  function weekRows() {
    const w = state.me.week || {}, flex = state.me.employee.attendance_mode === 'flexible';
    const order = I.lang === 'en' ? [0, 1, 2, 3, 4, 5, 6] : [6, 0, 1, 2, 3, 4, 5];
    return order.map((d) => `<div class="kv"><span class="k">${esc(new Date(Date.UTC(2026, 0, 4 + d, 12)).toLocaleDateString(I.locale, { weekday: 'long', timeZone: 'UTC' }))}</span>
      <span class="v num">${w[d] ? (flex ? esc(t('any_time')) : `<span dir="ltr">${esc(w[d][0])} – ${esc(w[d][1])}</span>`) : `<span class="faint">${esc(t('day_off'))}</span>`}</span></div>`).join('');
  }
  async function drawBioCard() {
    const el = $('#bioCard');
    if (!el || !U.native) return;
    bio = await U.native.call('bio.status');
    if (!bio || !bio.available) return;
    el.classList.remove('hidden');
    el.innerHTML = `<div class="set-row" style="border:0;padding:0"><div class="row" style="gap:10px"><span style="width:20px;height:20px;color:var(--gold-ink)">${U.ICONS.shield}</span>
      <span>${esc(t('bio_row', { b: bioName() }))}</span></div>${bio.saved ? `<div class="row" style="gap:8px"><span class="pill ok">${esc(t('bio_on'))}</span><button class="link-btn small" id="bioOff">${esc(t('bio_turn_off'))}</button></div>`
      : `<button class="btn sm" id="bioOn">${esc(t('bio_turn_on'))}</button>`}</div>`;
    const off = $('#bioOff', el);
    if (off) off.onclick = async () => { await U.native.call('bio.clear'); drawBioCard(); };
    const on = $('#bioOn', el);
    if (on) on.onclick = () => U.sheet(`<h3>${esc(t('bio_pin_t'))}</h3><p class="muted small" style="margin:6px 0 14px">${esc(t('bio_pin_d', { b: bioName() }))}</p>
      <input class="input pin-input num" id="bioPin" type="password" inputmode="numeric" maxlength="8" autofocus>
      <button class="btn block" id="bioSave" style="margin-top:14px">${esc(t('bio_turn_on'))}</button>`, (sh, close) => {
      $('#bioSave', sh).onclick = async (ev) => {
        const pin = U.toDigits($('#bioPin', sh).value), id = state.me.employee.national_id || U.store.get('usl.emp.id');
        const b = ev.currentTarget; U.busy(b, true);
        try {
          const r = await U.rpc('emp_login', { p_id: id, p_pin: pin });   // checks the PIN
          U.rpc('emp_logout', { p_token: r.token }).catch(() => {});
          await U.native.call('bio.save', { id, pin });
          close(); U.toast(t('bio_enabled', { b: bioName() }), 'ok'); drawBioCard();
        } catch (e) { U.busy(b, false); U.toast(e.code === 'invalid_login' ? t('login_bad') : U.errorText(e), 'bad'); }
      };
    });
  }
  function mountMe() {
    drawBioCard();
    $('#signOut').onclick = async () => { if (await U.confirmSheet(t('signout_q'), '', t('sign_out'))) signOut(); };
    const ib = $('#installBtn');
    if (ib) ib.onclick = async () => { installEvt.prompt(); await installEvt.userChoice.catch(() => {}); installEvt = null; render(); };
  }

  if ('serviceWorker' in navigator && !/^(localhost|127\.)/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
  boot();
})();
