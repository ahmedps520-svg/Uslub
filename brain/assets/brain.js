/* Uslub Brain · dashboard: view, search, edit, pin and delete memories; profile, signatures, contacts;
 * recent activity; connector link and "Connect to Claude" guide. */
(function () {
  const U = window.U, I = U.I18N, t = U.t, esc = U.esc, IC = U.ICONS;
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API = LOCAL ? location.origin : (window.USL_BRAIN_API || 'https://uslub-brain.uslub.workers.dev');
  const TK = 'usl.brain.token';
  const $ = (s, r) => (r || document).querySelector(s);
  const S = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICO = {
    brain: S('<path d="M9 4a3 3 0 0 0-3 3v.2A3 3 0 0 0 4 10a3 3 0 0 0 1 2.2A3 3 0 0 0 6 17a3 3 0 0 0 3 3 3 3 0 0 0 3-3V7a3 3 0 0 0-3-3z"/><path d="M15 4a3 3 0 0 1 3 3v.2A3 3 0 0 1 20 10a3 3 0 0 1-1 2.2A3 3 0 0 1 18 17a3 3 0 0 1-3 3 3 3 0 0 1-3-3"/>'),
    pin: S('<path d="M15 3l6 6-4 1-4 4 1 5-2 2-4-4-5 5M8 13l-2-2 2-2 5-1 2-5"/>'),
    sig: S('<path d="M3 17c3-1 4-9 7-9s-1 9 2 9 3-4 5-4 2 3 4 3"/><path d="M3 21h18"/>'),
    link: S('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>'),
    activity: S('<path d="M3 12h4l3-8 4 16 3-8h4"/>'),
    note: S('<path d="M5 3h10l4 4v14H5z"/><path d="M14 3v5h5M8 12h8M8 16h6"/>'),
    restore: S('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
    history: S('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>'),
  };

  I.add({
    b_title: ['أسلوب العمران · العقل', 'Uslub Al-Umran · Brain'],
    b_brain: ['العقل · ذاكرة Claude', 'Brain · Claude’s memory'], b_brain_short: ['العقل', 'Brain'], b_hub: ['منظومة أسلوب', 'Uslub ecosystem'],
    b_art_h: ['ذاكرة دائمة، تبدأ بها كل محادثة.', 'A permanent memory, at the start of every chat.'],
    b_art_p: ['كل ما يعرفه Claude عنك وعن الشركة في مكان واحد: الملف الشخصي، التواقيع، جهات الاتصال، الملاحظات والمهام.', 'Everything Claude knows about you and the company in one place: profile, signatures, contacts, notes and tasks.'],
    b_login_h: ['لوحة العقل', 'Brain dashboard'], b_login_lead: ['سجّل الدخول لعرض ذاكرتك وتعديلها', 'Sign in to view and edit your memory'],
    b_setup_h: ['تفعيل لوحة العقل', 'Set up the Brain dashboard'], b_setup_lead: ['اختر كلمة مرور للوحة', 'Choose a password for the dashboard'],
    b_setup_note: ['أول دخول (أو نسيت كلمة المرور): الصق رابط الموصل السري الذي استلمته، ثم اختر كلمة مرور جديدة.', 'First visit (or forgot the password): paste the secret connector link you received, then choose a new password.'],
    b_key: ['رابط الموصل السري', 'Secret connector link'], b_pass: ['كلمة المرور', 'Password'], b_new_pass: ['كلمة مرور جديدة (8 أحرف على الأقل)', 'New password (at least 8 characters)'],
    b_first_time: ['أول دخول أو نسيت كلمة المرور؟', 'First visit or forgot the password?'], b_have_pass: ['لدي كلمة مرور', 'I have a password'], b_activate: ['تفعيل والدخول', 'Set up and sign in'],
    nav_home: ['الرئيسية', 'Overview'], nav_mem: ['الذاكرة', 'Memory'], nav_contacts: ['جهات الاتصال', 'Contacts'], nav_sigs: ['التواقيع', 'Signatures'],
    nav_profile: ['الملف الشخصي', 'Profile'], nav_connect: ['الربط بـ Claude', 'Connect Claude'], nav_settings: ['الإعدادات', 'Settings'],
    hello: ['أهلاً {n}', 'Hello {n}'], home_lead: ['هذا ما يعرفه Claude عنك. كل محادثة جديدة تبدأ به تلقائياً، ويحدّثه Claude أثناء الحديث.', 'This is what Claude knows about you. Every new chat starts with it automatically, and Claude keeps it up to date as you talk.'],
    connected: ['متصل — آخر استخدام {d}', 'Connected — last used {d}'], not_connected: ['لم يُربط بـ Claude بعد', 'Not connected to Claude yet'],
    connect_now: ['اربطه الآن', 'Connect now'], see_ctx: ['ماذا يرى Claude؟', 'What Claude sees'], add_memory: ['إضافة', 'Add'],
    k_highlight: ['مثبّت', 'Highlight'], k_memory: ['معلومة', 'Memory'], k_note: ['ملاحظة', 'Note'], k_preference: ['تفضيل', 'Preference'], k_task: ['مهمة', 'Task'],
    k_project: ['مشروع', 'Project'], k_summary: ['ملخص جلسة', 'Session summary'],
    t_pinned: ['المثبّتة', 'Pinned'], t_memories: ['المعلومات', 'Memories'], t_notes: ['الملاحظات', 'Notes'], t_tasks: ['المهام', 'Tasks'], t_contacts: ['جهات الاتصال', 'Contacts'],
    t_trash: ['المحذوفات', 'Trash'], t_prefs: ['التفضيلات', 'Preferences'], t_projects: ['المشاريع', 'Projects'], t_summaries: ['ملخصات الجلسات', 'Summaries'],
    recent: ['آخر النشاط', 'Recent activity'], via_chat: ['Claude', 'Claude'], via_dashboard: ['اللوحة', 'Dashboard'], via_seed: ['الإعداد', 'Setup'], via_oauth: ['ربط', 'Connection'],
    a_create: ['أُضيف', 'Added'], a_update: ['عُدّل', 'Edited'], a_delete: ['حُذف', 'Deleted'], a_restore: ['استُرجع', 'Restored'], a_pin: ['ثُبّت', 'Pinned'], a_unpin: ['أُلغي التثبيت', 'Unpinned'],
    a_purge: ['حُذف نهائياً', 'Deleted for good'], a_password: ['كلمة المرور', 'Password'], a_rotate_key: ['رابط جديد', 'New link'], a_connect: ['ربط', 'Connected'],
    search_mem: ['ابحث في الذاكرة… (يفهم الإملاء العربي وأرقام الجوال)', 'Search memory… (Arabic-aware, phone numbers)'], no_results: ['لا توجد نتائج', 'No results'],
    empty_mem: ['لا شيء هنا بعد', 'Nothing here yet'], empty_mem_p: ['قل لـ Claude «احفظ…» أو أضف من هنا.', 'Tell Claude “remember …”, or add it here.'],
    pin: ['تثبيت', 'Pin'], unpin: ['إلغاء التثبيت', 'Unpin'], restore: ['استرجاع', 'Restore'], purge: ['حذف نهائي', 'Delete for good'], history: ['السجل', 'History'],
    f_kind: ['النوع', 'Type'], f_title: ['العنوان', 'Title'], f_body: ['النص', 'Text'], f_tags: ['وسوم (مفصولة بفواصل)', 'Tags (comma-separated)'], f_pinned: ['مثبّت (يظهر أعلى كل محادثة)', 'Pinned (top of every chat)'],
    f_status: ['الحالة', 'Status'], f_due: ['تاريخ الاستحقاق', 'Due date'], f_client: ['العميل', 'Client'], f_location: ['الموقع', 'Location'], f_service: ['الخدمة', 'Service'],
    s_open: ['مفتوحة', 'Open'], s_done: ['منجزة', 'Done'], s_active: ['نشط', 'Active'], s_on_hold: ['متوقف', 'On hold'], s_cancelled: ['ملغى', 'Cancelled'],
    new_item: ['إضافة إلى الذاكرة', 'Add to memory'], edit_item: ['تعديل', 'Edit'], saved: ['تم الحفظ', 'Saved'], deleted: ['حُذف — يمكن استرجاعه من المحذوفات', 'Deleted — restore it from Trash'],
    restored: ['تم الاسترجاع', 'Restored'], del_confirm: ['حذف هذا العنصر؟', 'Delete this item?'], del_confirm_p: ['ينتقل إلى المحذوفات ويمكن استرجاعه.', 'It moves to Trash and can be restored.'],
    purge_confirm: ['حذف نهائي؟', 'Delete for good?'], purge_confirm_p: ['لا يمكن التراجع عن هذا.', 'This cannot be undone.'],
    prev_versions: ['النسخ السابقة', 'Previous versions'], no_history: ['لا يوجد سجل', 'No history'],
    c_name: ['الاسم', 'Name'], c_name_alt: ['الاسم باللغة الأخرى', 'Name in the other language'], c_company: ['الجهة / الشركة', 'Company'], c_role: ['المسمى', 'Role'],
    c_relation: ['العلاقة', 'Relation'], c_relation_ph: ['عميل، مقاول، موظف، شريك، جهة حكومية…', 'client, contractor, employee, partner, authority…'], c_phones: ['الجوالات', 'Phones'], c_emails: ['البريد', 'Emails'], c_notes: ['ملاحظات', 'Notes'],
    new_contact: ['جهة اتصال جديدة', 'New contact'], search_contacts: ['ابحث بالاسم أو الجهة أو الرقم…', 'Search by name, company or number…'], empty_contacts: ['لا توجد جهات اتصال بعد', 'No contacts yet'],
    sig_new: ['توقيع جديد', 'New signature'], sig_label: ['الاسم', 'Label'], sig_lang: ['اللغة', 'Language'], sig_channel: ['القناة', 'Channel'], sig_body: ['نص التوقيع', 'Signature text'],
    l_ar: ['عربي', 'Arabic'], l_en: ['إنجليزي', 'English'], l_both: ['ثنائي اللغة', 'Bilingual'], ch_email: ['بريد', 'Email'], ch_whatsapp: ['واتساب', 'WhatsApp'], ch_letter: ['خطاب', 'Letter'], ch_sms: ['رسالة نصية', 'SMS'], ch_other: ['أخرى', 'Other'],
    sigs_lead: ['يستخدمها Claude في نهاية كل رسالة يكتبها لك، حسب اللغة والقناة.', 'Claude ends every message it drafts for you with these, by language and channel.'],
    pf_personal: ['بياناتك', 'About you'], pf_personal_d: ['يقرؤها Claude في بداية كل محادثة.', 'Claude reads these at the start of every chat.'],
    pf_company: ['بيانات الشركة', 'Company facts'], pf_company_d: ['السجلات والفروع والخدمات — من الملف التعريفي للشركة.', 'Registrations, offices and services — from the company profile.'],
    pf_add: ['إضافة معلومة', 'Add a fact'], pf_key: ['المفتاح (بالإنجليزية)', 'Key (English)'], pf_value: ['القيمة', 'Value'], save_changes: ['حفظ التغييرات', 'Save changes'], no_changes: ['لا توجد تغييرات', 'No changes'],
    p_name_ar: ['الاسم (عربي)', 'Name (Arabic)'], p_name_en: ['الاسم (إنجليزي)', 'Name (English)'], p_title_ar: ['المسمى (عربي)', 'Title (Arabic)'], p_title_en: ['المسمى (إنجليزي)', 'Title (English)'],
    p_nickname: ['صيغة المخاطبة المفضلة', 'Preferred form of address'], p_phones: ['الجوالات', 'Phones'], p_emails: ['البريد الإلكتروني', 'Emails'], p_websites: ['المواقع', 'Websites'],
    p_social: ['حسابات التواصل', 'Social links'], p_addresses: ['العناوين', 'Addresses'], p_bio: ['نبذة', 'Bio'], p_languages: ['اللغات', 'Languages'], p_assistant_style: ['كيف تحب أن يعمل Claude معك', 'How Claude should work with you'],
    cn_h: ['الربط بـ Claude', 'Connect to Claude'], cn_lead: ['الصق رابط الموصل مرة واحدة في Claude، وكل محادثة جديدة ستبدأ بذاكرتك.', 'Paste the connector link into Claude once, and every new chat starts with your memory.'],
    cn_link_h: ['رابط الموصل السري', 'Secret connector link'], cn_link_d: ['هذا الرابط هو مفتاح ذاكرتك: لا تنشره. يمكنك إنشاء رابط جديد من الإعدادات إن تسرّب.', 'This link is the key to your memory: keep it private. You can create a new one in Settings if it leaks.'],
    show: ['إظهار', 'Show'], hide: ['إخفاء', 'Hide'], cn_guide: ['الخطوات', 'Steps'], cn_public: ['صفحة الإرشادات للطباعة والمشاركة', 'Printable guide to share'],
    cn_msg_h: ['رسالة جاهزة للإرسال', 'Ready-to-send message'], cn_msg_d: ['انسخها وأرسلها عبر واتساب (تحتوي الرابط السري).', 'Copy and send it on WhatsApp (contains the secret link).'],
    cn_msg: ['السلام عليكم،\nهذا رابط «عقل أسلوب» الخاص بك لـ Claude. أضِفه مرة واحدة، وكل محادثة جديدة ستبدأ وهو يعرف من أنت وبيانات الشركة وتواقيعك:\n\n1) افتح claude.ai ← الإعدادات Settings ← Connectors ← Add custom connector\n2) الاسم: Uslub Brain — والرابط:\n{url}\n3) اضغط Add، ثم في أي محادثة اضغط «+» وتأكد أن Uslub Brain مفعّل، واختر Always allow عند السؤال.\n4) للتجربة اكتب: «من أنا؟»\n\nالأوامر: احفظ… · دوّن ملاحظة… · ثبّت… · ماذا قلت عن…؟ · أعطني توقيعي · لخّص الجلسة واحفظها\nلوحة العقل: {dash}\nالشرح الكامل: {guide}',
      'Hello,\nThis is your personal “Uslub Brain” link for Claude. Add it once, and every new chat will already know who you are, the company and your signatures:\n\n1) Open claude.ai → Settings → Connectors → Add custom connector\n2) Name: Uslub Brain — URL:\n{url}\n3) Click Add, then in any chat click “+” and make sure Uslub Brain is on; choose “Always allow” when asked.\n4) To test, type: “What do you know about me?”\n\nCommands: remember… · note… · pin this… · what did I say about…? · give me my signature · wrap up and save\nBrain dashboard: {dash}\nFull guide: {guide}'],
    st_h: ['الإعدادات', 'Settings'], st_look: ['المظهر واللغة', 'Appearance & language'], st_pw: ['تغيير كلمة المرور', 'Change password'], st_cur: ['كلمة المرور الحالية', 'Current password'],
    st_export: ['تصدير الذاكرة', 'Export the memory'], st_export_d: ['نسخة احتياطية كاملة، أو نص مقروء.', 'A complete backup, or readable text.'], st_json: ['JSON (نسخة كاملة)', 'JSON (full backup)'], st_md: ['Markdown (مقروء)', 'Markdown (readable)'],
    st_rotate: ['إنشاء رابط موصل جديد', 'Create a new connector link'], st_rotate_d: ['يتوقف الرابط القديم فوراً، وعليك لصق الرابط الجديد في Claude.', 'The old link stops working at once; paste the new link into Claude.'],
    st_rotate_btn: ['إنشاء رابط جديد', 'Create new link'], st_rotate_done: ['تم إنشاء رابط جديد — حدّثه في Claude', 'New link created — update it in Claude'],
    st_att: ['الوصول إلى نظام الحضور', 'Attendance system access'],
    st_att_d: ['يسمح لـ Claude بقراءة الحضور والموظفين والتقارير وإصدار ملفات Excel منها، ومع «كامل» بإضافة الموظفين واستيرادهم واعتماد الأعذار وتصحيح يوم. رموز PIN للموظفين لا تظهر أبداً.',
      'Lets Claude read attendance, employees and reports and turn them into Excel files; with “Full” it can also add and import employees, approve excuses and correct a day. Employee PINs are never shown.'],
    att_off: ['متوقف', 'Off'], att_read: ['قراءة فقط', 'Read only'], att_full: ['كامل', 'Full'], att_saved: ['تم تحديث الوصول', 'Access updated'],
    att_not_ready: ['الربط مع نظام الحضور غير مُعدّ على الخادم بعد.', 'The link to the attendance system is not set up on the server yet.'],
    st_trash: ['المحذوفات', 'Trash'], st_trash_d: ['العناصر المحذوفة يمكن استرجاعها.', 'Deleted items can be restored.'], open: ['فتح', 'Open'], pw_changed: ['تم تغيير كلمة المرور', 'Password changed'],
    ctx_h: ['ما يراه Claude في بداية كل محادثة', 'What Claude sees at the start of every chat'], chars: ['حرف', 'characters'],
    'e.invalid_key': ['الرابط السري غير صحيح', 'That secret link is not valid'], 'e.text_required': ['اكتب النص', 'Enter the text'], 'e.name_required': ['الاسم مطلوب', 'Name is required'],
    'e.bad_date': ['التاريخ غير صحيح', 'Invalid date'], 'e.bad_key': ['المفتاح بالإنجليزية فقط (a-z، 0-9، _ .)', 'Key must be English (a-z, 0-9, _ .)'],
  });

  /* ── API ── */
  let token = U.store.get(TK);
  async function rpc(action, args) {
    let res;
    try {
      res = await fetch(`${API}/api`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify({ action, ...(args || {}) }) });
    } catch (e) { throw new U.ApiError('network'); }
    let data = null;
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (res.status === 401 && action !== 'login' && action !== 'setup') { signOut(true); }
    if (!res.ok) throw new U.ApiError((data && data.message) || 'server_error', data);
    return data;
  }
  const fail = (e) => U.toast(U.errorText(e), 'bad');

  /* ── sign in ── */
  let setupMode = false;
  function showLogin() {
    $('#bApp').classList.add('hidden');
    $('#bLogin').classList.remove('hidden');
    $('#artMark').innerHTML = U.MARK;
    $('#formMark').innerHTML = U.MARK;
    $('#setupIco').innerHTML = IC.key;
    setMode(new URLSearchParams(location.hash.slice(1)).has('setup'));
    I.apply();
  }
  function setMode(on) {
    setupMode = on;
    $('#setupFields').classList.toggle('hidden', !on);
    $('#passLabel').textContent = t(on ? 'b_new_pass' : 'b_pass');
    $('#bPass').autocomplete = on ? 'new-password' : 'current-password';
    $('#bLoginBtn').textContent = t(on ? 'b_activate' : 'sign_in');
    $('#bMode').textContent = t(on ? 'b_have_pass' : 'b_first_time');
    $('#bLoginForm h1').textContent = t(on ? 'b_setup_h' : 'b_login_h');
    $('#bLoginForm .lead').textContent = t(on ? 'b_setup_lead' : 'b_login_lead');
  }
  $('#bMode').addEventListener('click', () => setMode(!setupMode));
  $('#bLoginForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const btn = $('#bLoginBtn');
    U.busy(btn, true);
    try {
      const r = setupMode ? await rpc('setup', { key: $('#bKey').value.trim(), password: $('#bPass').value }) : await rpc('login', { password: $('#bPass').value });
      token = r.token;
      U.store.set(TK, token);
      $('#bPass').value = ''; $('#bKey').value = '';
      history.replaceState(null, '', location.pathname);
      await boot();
    } catch (e) { fail(e); $('#bLoginForm').classList.add('shake'); setTimeout(() => $('#bLoginForm').classList.remove('shake'), 400); }
    finally { U.busy(btn, false); setMode(setupMode); }
  });
  function signOut(silent) {
    if (token && !silent) rpc('logout').catch(() => {});
    token = null;
    U.store.del(TK);
    if (silent) U.toast(t('e.unauthorized'), 'bad');
    showLogin();
  }

  /* ── shell ── */
  const NAV = [['home', 'home', 'nav_home'], ['mem', ICO.brain, 'nav_mem'], ['contacts', 'users', 'nav_contacts'], ['sigs', ICO.sig, 'nav_sigs'], ['profile', 'user', 'nav_profile'], ['connect', ICO.link, 'nav_connect'], ['settings', 'gear', 'nav_settings']];
  const icon = (x) => (x.startsWith('<') ? x : IC[x]);
  let view = 'home', state = null, memFilter = { kind: '', q: '' };
  function shell() {
    $('#nav').innerHTML = NAV.map(([k, ic, l]) => `<button type="button" data-view="${k}" class="${view === k ? 'on' : ''}">${icon(ic)}<span>${esc(t(l))}</span></button>`).join('') +
      `<button type="button" id="navOut">${IC.logout}<span>${esc(t('sign_out'))}</span></button>`;
    $('#mnav').innerHTML = NAV.filter(([k]) => k !== 'settings').map(([k, ic, l]) => `<button type="button" data-view="${k}" class="${view === k ? 'on' : ''}">${icon(ic)}<span>${esc(t(l))}</span></button>`).join('');
    $('#sideMark').innerHTML = U.MARK;
    $('#topMark').innerHTML = U.MARK;
    if (!$('#topGear')) $('.mtop').insertAdjacentHTML('beforeend', `<button class="icon-btn" id="topGear" type="button" data-view="settings" aria-label="settings">${IC.gear}</button>`);
    $('#navOut').onclick = () => signOut(false);
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-view]');
    if (!b || !$('#bApp') || $('#bApp').classList.contains('hidden')) return;
    go(b.dataset.view, b.dataset.kind !== undefined ? { kind: b.dataset.kind } : null);
  });
  function go(v, opts) {
    view = v;
    if (v === 'mem' && opts) memFilter = { kind: opts.kind || '', q: '' };
    location.hash = v === 'home' ? '' : v;
    shell();
    render();
    window.scrollTo({ top: 0 });
  }
  window.addEventListener('usl:lang', () => { if (state) { shell(); render(); } else setMode(setupMode); });

  async function refresh() { state = await rpc('state'); return state; }
  async function boot() {
    try { await refresh(); } catch (e) { if (e.code !== 'unauthorized') fail(e); return; }
    $('#bLogin').classList.add('hidden');
    $('#bApp').classList.remove('hidden');
    const h = location.hash.slice(1);
    view = NAV.some(([k]) => k === h) ? h : 'home';
    shell();
    render();
    I.apply();
  }

  /* ── helpers ── */
  const prof = () => Object.fromEntries((state.profile || []).map((p) => [p.key, p.value]));
  const ownerName = () => { const p = prof(); return (I.lang === 'en' ? p.name_en || p.name_ar : p.name_ar || p.name_en) || ''; };
  function rel(iso) {
    if (!iso) return '';
    const s = (Date.now() - new Date(iso).getTime()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(I.lang === 'en' ? 'en' : 'ar', { numeric: 'auto' });
    if (s < 60) return rtf.format(0, 'second');
    if (s < 3600) return rtf.format(-Math.round(s / 60), 'minute');
    if (s < 86400) return rtf.format(-Math.round(s / 3600), 'hour');
    if (s < 86400 * 30) return rtf.format(-Math.round(s / 86400), 'day');
    return U.fmtDate(iso, { weekday: undefined, year: 'numeric', month: 'short' });
  }
  const dueText = (d) => (d ? (d.length === 10 ? U.fmtDate(d, { weekday: 'short', month: 'short', year: 'numeric' }) : new Date(d).toLocaleString(I.locale, { dateStyle: 'medium', timeStyle: 'short' })) : '');
  const isOver = (it) => it.kind === 'task' && it.status !== 'done' && it.due_at && it.due_at.slice(0, 10) < new Date().toISOString().slice(0, 10);
  const head = (eyebrow, title, sub, actions) => `<div class="page-head"><div><span class="eyebrow">${esc(eyebrow)}</span><h1>${esc(title)}</h1>${sub ? `<p class="sub">${esc(sub)}</p>` : ''}</div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
  const page = () => $('#page');
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const dirOf = (s) => (/[؀-ۿ]/.test(String(s || '').slice(0, 60)) ? 'rtl' : 'ltr');

  function render() {
    ({ home, mem: memView, contacts, sigs, profile, connect, settings }[view] || home)();
    I.apply(page());
  }

  /* ── overview ── */
  function home() {
    const c = state.counts || {};
    const tiles = [['t_pinned', state.pinned || 0, 'pinned', 'gold'], ['t_memories', (c.memory || 0) + (c.highlight || 0), 'memory', 'info'], ['t_notes', c.note || 0, 'note', ''],
      ['t_tasks', c.task || 0, 'task', 'warn'], ['t_projects', c.project || 0, 'project', 'ok'], ['t_contacts', state.contacts || 0, '@contacts', '']];
    page().innerHTML = `
      <section class="hero-b fade-in"><div class="lines" aria-hidden="true"><svg viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor"><circle cx="640" cy="130" r="110"/><circle cx="640" cy="130" r="70" stroke-dasharray="4 5"/><path d="M500 130H780M640 0V260" stroke-dasharray="3 6"/></svg></div>
        <span class="eyebrow">Uslub Brain</span><h1>${esc(t('hello', { n: ownerName() }))}</h1><p>${esc(t('home_lead'))}</p>
        <div class="status ${state.brain.last_seen_at ? '' : 'off'}"><i></i>${esc(state.brain.last_seen_at ? t('connected', { d: rel(state.brain.last_seen_at) }) : t('not_connected'))}</div>
        <div class="acts">${state.brain.last_seen_at ? '' : `<button class="btn gold sm" data-view="connect">${IC.share}${esc(t('connect_now'))}</button>`}
          <button class="btn ghost sm" id="seeCtx">${IC.eye}${esc(t('see_ctx'))}</button><button class="btn ghost sm" id="addMem">${IC.plus}${esc(t('add_memory'))}</button></div></section>
      <div class="kpis">${tiles.map(([l, v, k, cls]) => `<button class="kpi ${cls}" ${k === '@contacts' ? 'data-view="contacts"' : `data-view="mem" data-kind="${k}"`}><span class="k"><i></i>${esc(t(l))}</span><span class="v num">${U.n(v)}</span></button>`).join('')}</div>
      <div class="two">
        <div class="card"><div class="card-head"><span class="ico">${ICO.activity}</span><h3>${esc(t('recent'))}</h3></div><div id="acts">${activityHtml(state.activity.slice(0, 14))}</div></div>
        <div class="side-col">
          <div class="card"><div class="card-head"><span class="ico">${ICO.sig}</span><h3>${esc(t('nav_sigs'))}</h3><span class="spacer"></span><button class="link-btn small" data-view="sigs">${esc(t('open'))}</button></div>
            <div class="list">${state.signatures.map((s) => `<div class="li"><div class="main"><div class="t">${esc(s.label)}</div><div class="s">${esc(t('ch_' + s.channel))} · ${esc(t('l_' + s.lang))}</div></div><button class="mini" data-copysig="${esc(s.id)}">${IC.doc}${esc(t('copy'))}</button></div>`).join('')}</div></div>
          <div class="card"><div class="card-head"><span class="ico">${ICO.link}</span><h3>${esc(t('nav_connect'))}</h3></div><p class="small muted">${esc(t('cn_lead'))}</p>
            <button class="btn soft sm block" style="margin-top:12px" data-view="connect">${esc(t('cn_guide'))}</button></div>
        </div>
      </div>`;
    $('#seeCtx').onclick = showContext;
    $('#addMem').onclick = () => editItem(null);
    page().querySelectorAll('[data-copysig]').forEach((b) => { b.onclick = () => U.copyText((state.signatures.find((s) => s.id === b.dataset.copysig) || {}).body || ''); });
  }
  function activityHtml(list) {
    if (!list.length) return `<div class="empty">${esc(t('no_history'))}</div>`;
    return list.map((h) => `<div class="act"><span class="dot ${h.via === 'chat' ? 'chat' : ''}">${h.action === 'delete' || h.action === 'purge' ? IC.trash : h.action === 'pin' ? ICO.pin : h.via === 'chat' ? ICO.brain : IC.edit}</span>
      <div class="tx"><b>${esc(t('a_' + h.action) === 'a_' + h.action ? h.action : t('a_' + h.action))}</b> · <span dir="auto">${esc(h.summary || '')}</span><small>${esc(t('via_' + (h.via || 'chat')))} · ${esc(rel(h.at))}</small></div></div>`).join('');
  }
  async function showContext() {
    try {
      const r = await rpc('context');
      U.sheet(`<div class="sheet-head"><div><span class="eyebrow">MCP · initialize → instructions</span><h3>${esc(t('ctx_h'))}</h3><p class="small muted">${U.n(r.chars)} ${esc(t('chars'))}</p></div><button class="icon-btn x" data-close>${IC.x}</button></div><pre class="ctx-pre">${esc(r.instructions)}</pre>`, null, null, 'wide');
    } catch (e) { fail(e); }
  }

  /* ── memory ── */
  const KIND_CHIPS = [['', 'all'], ['pinned', 't_pinned'], ['memory', 't_memories'], ['note', 't_notes'], ['preference', 't_prefs'], ['task', 't_tasks'], ['project', 't_projects'], ['summary', 't_summaries'], ['trash', 't_trash']];
  let memSeq = 0;
  function memView() {
    page().innerHTML = head('Memory', t('nav_mem'), null, `<button class="btn sm" id="memAdd">${IC.plus}${esc(t('add_memory'))}</button>`) + `
      <div class="toolbar"><label class="search">${IC.search}<input class="input" id="memQ" type="search" placeholder="${esc(t('search_mem'))}" value="${esc(memFilter.q)}"></label></div>
      <div class="chips" style="margin-bottom:14px">${KIND_CHIPS.map(([k, l]) => `<button class="chip ${memFilter.kind === k ? 'on' : ''}" data-chip="${k}">${esc(t(l))}</button>`).join('')}</div>
      <div id="memList"><div class="skel" style="height:120px"></div></div>`;
    $('#memAdd').onclick = () => editItem(null, memFilter.kind && !['pinned', 'trash'].includes(memFilter.kind) ? memFilter.kind : 'memory');
    page().querySelectorAll('[data-chip]').forEach((b) => { b.onclick = () => { memFilter.kind = b.dataset.chip; memView(); }; });
    let tm;
    $('#memQ').addEventListener('input', (e) => { clearTimeout(tm); tm = setTimeout(() => { memFilter.q = e.target.value; loadMem(); }, 220); });
    loadMem();
  }
  async function loadMem() {
    const seq = ++memSeq;
    const k = memFilter.kind;
    try {
      let items;
      if (k === 'trash') {
        const r = await rpc('trash');
        items = [...r.items, ...r.contacts.map((c) => ({ ...c, kind: 'contact', title: c.name, body: [c.role, c.company, c.phones].filter(Boolean).join(' · ') })),
          ...r.signatures.map((s) => ({ ...s, kind: 'signature', title: s.label }))];
        if (memFilter.q) items = items.filter((x) => U.match(memFilter.q, [x.title, x.body]));
      } else {
        items = (await rpc('items', { kind: k === 'pinned' ? '' : k, pinned: k === 'pinned', q: memFilter.q })).items;
      }
      if (seq !== memSeq || !$('#memList')) return;
      $('#memList').innerHTML = items.length ? `<div class="mems">${items.map(memCard).join('')}</div>`
        : `<div class="card flat empty">${ICO.brain}<h4>${esc(t(memFilter.q ? 'no_results' : 'empty_mem'))}</h4><p class="small">${esc(memFilter.q ? '' : t('empty_mem_p'))}</p></div>`;
      wireCards($('#memList'), items);
    } catch (e) { fail(e); }
  }
  function memCard(it) {
    const del = !!it.deleted_at;
    const kindPill = `<span class="pill plain k-${esc(it.kind)}">${esc(t('k_' + it.kind) === 'k_' + it.kind ? (it.kind === 'contact' ? t('nav_contacts') : t('nav_sigs')) : t('k_' + it.kind))}</span>`;
    const status = it.status && ['task', 'project'].includes(it.kind) ? `<span class="pill ${it.status === 'done' ? 'ok' : it.status === 'on_hold' ? 'warn' : ''}">${esc(t('s_' + it.status))}</span>` : '';
    const due = it.due_at ? `<span class="tiny due ${isOver(it) ? 'over' : 'muted'}">${IC.clock.replace('<svg', '<svg style="width:13px;height:13px;display:inline;vertical-align:-2px"')} ${esc(dueText(it.due_at))}</span>` : '';
    const meta = it.meta ? Object.entries(it.meta).map(([k, v]) => `${k}: ${v}`).join(' · ') : '';
    return `<article class="mem ${it.pinned ? 'pinned' : ''} ${del ? 'deleted' : ''}" data-id="${esc(it.id)}">
      <div class="mem-top">${kindPill}${status}${due}<span class="spacer"></span><span class="tiny faint">${esc(rel(it.updated_at))}</span></div>
      ${it.title ? `<h4 dir="auto">${esc(it.title)}</h4>` : ''}${it.body ? `<p class="mem-body" dir="auto">${esc(it.body)}</p>` : ''}${meta ? `<p class="tiny muted" dir="auto">${esc(meta)}</p>` : ''}
      ${it.tags && it.tags.length ? `<div class="mem-tags">${it.tags.map((x) => `<span class="tag">#${esc(x)}</span>`).join('')}</div>` : ''}
      <div class="mem-acts">${del
        ? `<button class="mini" data-act="restore">${ICO.restore}${esc(t('restore'))}</button><button class="mini" data-act="purge" style="color:var(--bad)">${IC.trash}${esc(t('purge'))}</button>`
        : `<button class="mini ${it.pinned ? 'on' : ''}" data-act="pin">${ICO.pin}${esc(t(it.pinned ? 'unpin' : 'pin'))}</button>${it.kind === 'task' ? `<button class="mini ${it.status === 'done' ? 'on' : ''}" data-act="done">${IC.check}${esc(t('s_done'))}</button>` : ''}<button class="mini" data-act="edit">${IC.edit}${esc(t('edit'))}</button><button class="mini" data-act="delete">${IC.trash}${esc(t('delete'))}</button>`}</div></article>`;
  }
  function wireCards(root, items) {
    root.querySelectorAll('.mem').forEach((el) => {
      const it = items.find((x) => x.id === el.dataset.id);
      el.addEventListener('click', async (ev) => {
        const b = ev.target.closest('[data-act]');
        const act = b ? b.dataset.act : (it.deleted_at ? null : 'edit');
        if (!act) return;
        ev.stopPropagation();
        try {
          if (act === 'edit') return editItem(it);
          if (act === 'pin') { await rpc('pin', { id: it.id, pinned: !it.pinned }); U.toast(t('saved'), 'ok'); }
          if (act === 'done') { await rpc('item_save', { id: it.id, status: it.status === 'done' ? 'open' : 'done' }); U.toast(t('saved'), 'ok'); }
          if (act === 'delete') { if (!(await U.confirmSheet(t('del_confirm'), t('del_confirm_p'), t('delete')))) return; await rpc('delete', { id: it.id }); U.toast(t('deleted'), 'ok'); }
          if (act === 'restore') { await rpc('restore', { id: it.id }); U.toast(t('restored'), 'ok'); }
          if (act === 'purge') { if (!(await U.confirmSheet(t('purge_confirm'), t('purge_confirm_p'), t('purge')))) return; await rpc('purge', { id: it.id }); }
          refresh().catch(() => {});
          loadMem();
        } catch (e) { fail(e); }
      });
    });
  }
  const KINDS = ['memory', 'note', 'highlight', 'preference', 'task', 'project', 'summary'];
  function editItem(it, kind) {
    const k = it ? it.kind : (kind || 'memory');
    const m = (it && it.meta) || {};
    U.sheet(`<div class="sheet-head"><div><h3>${esc(t(it ? 'edit_item' : 'new_item'))}</h3>${it ? `<p class="tiny faint mono">${esc(it.id)}</p>` : ''}</div><button class="icon-btn x" data-close>${IC.x}</button></div>
      <form id="itForm" novalidate>
        <label class="field"><span>${esc(t('f_kind'))}</span><select class="input" id="fKind">${KINDS.map((x) => `<option value="${x}" ${x === k ? 'selected' : ''}>${esc(t('k_' + x))}</option>`).join('')}</select></label>
        <label class="field"><span>${esc(t('f_title'))} <span class="faint">(${esc(t('optional'))})</span></span><input class="input" id="fTitle" dir="auto" value="${esc(it ? it.title || '' : '')}"></label>
        <label class="field"><span>${esc(t('f_body'))}</span><textarea class="input" id="fBody" dir="auto" rows="6">${esc(it ? it.body || '' : '')}</textarea></label>
        <div id="fTask" class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_status'))}</span><select class="input" id="fStatus"></select></label>
          <label class="field" id="fDueWrap"><span>${esc(t('f_due'))}</span><input class="input ltr" type="date" id="fDue" value="${esc(it && it.due_at ? it.due_at.slice(0, 10) : '')}"></label></div>
        <div id="fProj" class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('f_client'))}</span><input class="input" id="fClient" dir="auto" value="${esc(m.client || '')}"></label>
          <label class="field"><span>${esc(t('f_location'))}</span><input class="input" id="fLoc" dir="auto" value="${esc(m.location || '')}"></label>
          <label class="field" style="grid-column:1/-1"><span>${esc(t('f_service'))}</span><input class="input" id="fSvc" dir="auto" value="${esc(m.service || '')}"></label></div>
        <label class="field"><span>${esc(t('f_tags'))}</span><input class="input" id="fTags" dir="auto" value="${esc(it ? (it.tags || []).join(', ') : '')}"></label>
        <label class="check" style="margin-bottom:18px"><input type="checkbox" id="fPin" ${it && it.pinned ? 'checked' : ''}><span>${esc(t('f_pinned'))}</span></label>
        <div class="grid-2"><button type="button" class="btn ghost" ${it ? 'id="fHist"' : 'data-close'}>${it ? ICO.history + esc(t('history')) : esc(t('cancel'))}</button><button class="btn" id="fSave" type="submit">${esc(t('save'))}</button></div>
        <div id="fHistList" style="margin-top:14px"></div>
      </form>`, (el, close) => {
      const syncKind = () => {
        const kv = $('#fKind', el).value;
        $('#fTask', el).classList.toggle('hidden', kv !== 'task' && kv !== 'project');
        $('#fDueWrap', el).classList.toggle('hidden', kv !== 'task');
        $('#fProj', el).classList.toggle('hidden', kv !== 'project');
        const opts = kv === 'task' ? ['open', 'done'] : ['active', 'on_hold', 'done', 'cancelled'];
        const cur = it && it.status && opts.includes(it.status) ? it.status : opts[0];
        $('#fStatus', el).innerHTML = opts.map((o) => `<option value="${o}" ${o === cur ? 'selected' : ''}>${esc(t('s_' + o))}</option>`).join('');
      };
      $('#fKind', el).onchange = syncKind;
      syncKind();
      if (it) $('#fHist', el).onclick = () => showHistory(it.id, $('#fHistList', el));
      $('#itForm', el).onsubmit = async (ev) => {
        ev.preventDefault();
        const kv = $('#fKind', el).value;
        const body = { kind: kv, title: $('#fTitle', el).value, body: $('#fBody', el).value, tags: $('#fTags', el).value, pinned: $('#fPin', el).checked };
        if (kv === 'task' || kv === 'project') body.status = $('#fStatus', el).value;
        if (kv === 'task') body.due_at = $('#fDue', el).value || null;
        if (kv === 'project') body.meta = { client: $('#fClient', el).value, location: $('#fLoc', el).value, service: $('#fSvc', el).value };
        if (it) body.id = it.id;
        const btn = $('#fSave', el);
        U.busy(btn, true);
        try { await rpc('item_save', body); U.toast(t('saved'), 'ok'); close(); refresh().catch(() => {}); if (view === 'mem') loadMem(); else render(); }
        catch (e) { fail(e); } finally { U.busy(btn, false); }
      };
    });
  }
  async function showHistory(id, box) {
    try {
      const { history } = await rpc('history', { id });
      box.innerHTML = `<h4 style="font-size:14px;margin-bottom:6px">${esc(t('prev_versions'))}</h4>` + (history.length ? history.map((h) => {
        let prev = '';
        try { const b = h.before ? JSON.parse(h.before) : null; if (b) prev = [b.title, b.body || b.notes || b.value].filter(Boolean).join(' — '); } catch (e) { prev = ''; }
        return `<div class="act"><span class="dot">${ICO.history}</span><div class="tx"><b>${esc(t('a_' + h.action))}</b> · ${esc(t('via_' + (h.via || 'chat')))}<small>${esc(rel(h.at))}</small>${prev ? `<p class="small muted" dir="auto" style="white-space:pre-wrap;margin-top:4px">${esc(prev)}</p>` : ''}</div></div>`;
      }).join('') : `<p class="small muted">${esc(t('no_history'))}</p>`);
    } catch (e) { fail(e); }
  }

  /* ── contacts ── */
  let contactQ = '';
  function contacts() {
    page().innerHTML = head('Contacts', t('nav_contacts'), null, `<button class="btn sm" id="cAdd">${IC.plus}${esc(t('new_contact'))}</button>`) +
      `<div class="toolbar"><label class="search">${IC.search}<input class="input" id="cQ" type="search" placeholder="${esc(t('search_contacts'))}" value="${esc(contactQ)}"></label></div><div id="cList"><div class="skel" style="height:100px"></div></div>`;
    $('#cAdd').onclick = () => editContact(null);
    let tm;
    $('#cQ').addEventListener('input', (e) => { clearTimeout(tm); tm = setTimeout(() => { contactQ = e.target.value; loadContacts(); }, 220); });
    loadContacts();
  }
  async function loadContacts() {
    try {
      const { contacts: list } = await rpc('contacts', { q: contactQ });
      if (!$('#cList')) return;
      $('#cList').innerHTML = list.length ? `<div class="cgrid">${list.map((c) => `<div class="ccard" data-id="${esc(c.id)}"><span class="avatar">${esc(U.initials(c.name))}</span><div class="main2">
        <b dir="auto">${esc(c.name)}${c.pinned ? ` <span style="color:var(--gold)">●</span>` : ''}</b>${c.name_alt ? `<small dir="auto">${esc(c.name_alt)}</small>` : ''}
        <small dir="auto">${esc([c.role, c.company, c.relation].filter(Boolean).join(' · '))}</small>
        <div class="lines2">${String(c.phones || '').split(/[,،]/).filter((x) => x.trim()).map((p) => `<a href="tel:${esc(U.toDigits(p))}">${esc(p.trim())}</a>`).join('')}
        ${String(c.emails || '').split(/[,،\s]+/).filter((x) => x.includes('@')).map((m) => `<a href="mailto:${esc(m)}">${esc(m)}</a>`).join('')}</div>
        ${c.notes ? `<p class="tiny muted" dir="auto" style="margin-top:6px;white-space:pre-wrap">${esc(c.notes)}</p>` : ''}</div></div>`).join('')}</div>`
        : `<div class="card flat empty">${IC.users}<h4>${esc(t(contactQ ? 'no_results' : 'empty_contacts'))}</h4></div>`;
      $('#cList').querySelectorAll('.ccard').forEach((el) => el.addEventListener('click', (ev) => { if (ev.target.closest('a')) return; editContact(list.find((c) => c.id === el.dataset.id)); }));
    } catch (e) { fail(e); }
  }
  function editContact(c) {
    const f = (k, l, opts) => `<label class="field ${opts && opts.wide ? 'wide' : ''}"><span>${esc(t(l))}</span>${opts && opts.area ? `<textarea class="input" id="c_${k}" dir="auto" rows="3">${esc(c ? c[k] || '' : '')}</textarea>` : `<input class="input ${opts && opts.ltr ? 'ltr' : ''}" id="c_${k}" dir="auto" value="${esc(c ? (k === 'tags' ? (c.tags || []).join(', ') : c[k] || '') : '')}" ${opts && opts.ph ? `placeholder="${esc(t(opts.ph))}"` : ''}>`}</label>`;
    U.sheet(`<div class="sheet-head"><div><h3>${esc(c ? c.name : t('new_contact'))}</h3></div><button class="icon-btn x" data-close>${IC.x}</button></div>
      <form id="cForm" novalidate><div class="pf-grid">${f('name', 'c_name')}${f('name_alt', 'c_name_alt')}${f('company', 'c_company')}${f('role', 'c_role')}
        ${f('relation', 'c_relation', { ph: 'c_relation_ph' })}${f('phones', 'c_phones', { ltr: true })}${f('emails', 'c_emails', { wide: true, ltr: true })}${f('notes', 'c_notes', { area: true, wide: true })}${f('tags', 'f_tags', { wide: true })}</div>
        <label class="check" style="margin-bottom:18px"><input type="checkbox" id="c_pinned" ${c && c.pinned ? 'checked' : ''}><span>${esc(t('f_pinned'))}</span></label>
        <div class="grid-2">${c ? `<button type="button" class="btn danger-ghost" id="cDel">${esc(t('delete'))}</button>` : `<button type="button" class="btn ghost" data-close>${esc(t('cancel'))}</button>`}<button class="btn" id="cSave" type="submit">${esc(t('save'))}</button></div></form>`, (el, close) => {
      $('#cForm', el).onsubmit = async (ev) => {
        ev.preventDefault();
        const body = { id: c ? c.id : undefined, pinned: $('#c_pinned', el).checked };
        for (const k of ['name', 'name_alt', 'company', 'role', 'relation', 'phones', 'emails', 'notes', 'tags']) body[k] = $('#c_' + k, el).value;
        U.busy($('#cSave', el), true);
        try { await rpc('contact_save', body); U.toast(t('saved'), 'ok'); close(); refresh().catch(() => {}); loadContacts(); } catch (e) { fail(e); } finally { U.busy($('#cSave', el), false); }
      };
      if (c) $('#cDel', el).onclick = async () => {
        if (!(await U.confirmSheet(t('del_confirm'), t('del_confirm_p'), t('delete')))) return;
        try { await rpc('delete', { id: c.id }); U.toast(t('deleted'), 'ok'); close(); loadContacts(); } catch (e) { fail(e); }
      };
    });
  }

  /* ── signatures ── */
  function sigs() {
    page().innerHTML = head('Signatures', t('nav_sigs'), t('sigs_lead'), `<button class="btn sm" id="sAdd">${IC.plus}${esc(t('sig_new'))}</button>`) +
      `<div class="cgrid" style="grid-template-columns:repeat(auto-fill,minmax(300px,1fr))">${state.signatures.map((s) => `<div class="sig"><div class="row"><b>${esc(s.label)}</b><span class="spacer"></span>
        <span class="pill plain">${esc(t('ch_' + s.channel))}</span><span class="pill plain">${esc(t('l_' + s.lang))}</span></div><pre dir="${dirOf(s.body)}">${esc(s.body)}</pre>
        <div class="row"><button class="btn soft sm" data-copy="${esc(s.id)}">${IC.doc}${esc(t('copy'))}</button><button class="btn ghost sm" data-edit="${esc(s.id)}">${IC.edit}${esc(t('edit'))}</button>
        <span class="spacer"></span><button class="icon-btn" data-del="${esc(s.id)}" aria-label="${esc(t('delete'))}">${IC.trash}</button></div></div>`).join('')}</div>`;
    const find = (id) => state.signatures.find((s) => s.id === id);
    $('#sAdd').onclick = () => editSig(null);
    page().querySelectorAll('[data-copy]').forEach((b) => { b.onclick = () => U.copyText(find(b.dataset.copy).body); });
    page().querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => editSig(find(b.dataset.edit)); });
    page().querySelectorAll('[data-del]').forEach((b) => { b.onclick = async () => {
      if (!(await U.confirmSheet(t('del_confirm'), t('del_confirm_p'), t('delete')))) return;
      try { await rpc('delete', { id: b.dataset.del }); await refresh(); sigs(); I.apply(page()); } catch (e) { fail(e); }
    }; });
  }
  function editSig(s) {
    const opt = (list, cur, p) => list.map((x) => `<option value="${x}" ${x === cur ? 'selected' : ''}>${esc(t(p + x))}</option>`).join('');
    U.sheet(`<div class="sheet-head"><div><h3>${esc(s ? s.label : t('sig_new'))}</h3></div><button class="icon-btn x" data-close>${IC.x}</button></div>
      <form id="sForm" novalidate><label class="field"><span>${esc(t('sig_label'))}</span><input class="input" id="sLabel" dir="auto" value="${esc(s ? s.label : '')}"></label>
        <div class="grid-2" style="margin-bottom:16px"><label class="field"><span>${esc(t('sig_lang'))}</span><select class="input" id="sLang">${opt(['ar', 'en', 'both'], s ? s.lang : 'ar', 'l_')}</select></label>
          <label class="field"><span>${esc(t('sig_channel'))}</span><select class="input" id="sCh">${opt(['email', 'whatsapp', 'letter', 'sms', 'other'], s ? s.channel : 'email', 'ch_')}</select></label></div>
        <label class="field"><span>${esc(t('sig_body'))}</span><textarea class="input" id="sBody" dir="auto" rows="8">${esc(s ? s.body : '')}</textarea></label>
        <div class="grid-2"><button type="button" class="btn ghost" data-close>${esc(t('cancel'))}</button><button class="btn" id="sSave" type="submit">${esc(t('save'))}</button></div></form>`, (el, close) => {
      $('#sForm', el).onsubmit = async (ev) => {
        ev.preventDefault();
        U.busy($('#sSave', el), true);
        try {
          await rpc('signature_save', { id: s ? s.id : undefined, label: $('#sLabel', el).value, lang: $('#sLang', el).value, channel: $('#sCh', el).value, body: $('#sBody', el).value });
          U.toast(t('saved'), 'ok'); close(); await refresh(); sigs(); I.apply(page());
        } catch (e) { fail(e); } finally { U.busy($('#sSave', el), false); }
      };
    });
  }

  /* ── profile ── */
  const PERSONAL = [['name_ar'], ['name_en'], ['title_ar'], ['title_en'], ['nickname'], ['phones', 'ltr'], ['emails', 'ltr'], ['websites', 'ltr'], ['social', 'ltr'], ['languages'], ['addresses', 'area'], ['bio', 'area'], ['assistant_style', 'area']];
  function profile() {
    const p = prof();
    const companyKeys = Object.keys(p).filter((k) => k.startsWith('company.'));
    const extraKeys = Object.keys(p).filter((k) => !k.startsWith('company.') && !PERSONAL.some(([x]) => x === k));
    const field = (k, label, mode) => `<label class="field ${mode === 'area' ? 'wide' : ''}"><span>${esc(label)}</span>${mode === 'area' || String(p[k] || '').length > 80
      ? `<textarea class="input" data-pk="${esc(k)}" dir="auto" rows="3">${esc(p[k] || '')}</textarea>` : `<input class="input" data-pk="${esc(k)}" dir="auto" value="${esc(p[k] || '')}">`}</label>`;
    page().innerHTML = head('Profile', t('nav_profile')) + `
      <div class="card"><div class="card-head"><span class="ico">${IC.user}</span><h3>${esc(t('pf_personal'))}</h3></div><p class="desc">${esc(t('pf_personal_d'))}</p>
        <div class="pf-grid">${PERSONAL.map(([k, m]) => field(k, t('p_' + k), m)).join('')}${extraKeys.map((k) => field(k, k)).join('')}</div></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.building}</span><h3>${esc(t('pf_company'))}</h3></div><p class="desc">${esc(t('pf_company_d'))}</p>
        <div class="pf-grid">${companyKeys.map((k) => field(k, k.slice(8).replace(/_/g, ' '), 'area')).join('')}</div>
        <details style="margin-top:6px"><summary class="link-btn small" style="cursor:pointer">${esc(t('pf_add'))}</summary>
          <div class="grid-2" style="margin-top:12px"><label class="field"><span>${esc(t('pf_key'))}</span><input class="input ltr" id="newK" placeholder="company.cr_expiry"></label>
          <label class="field"><span>${esc(t('pf_value'))}</span><input class="input" id="newV" dir="auto"></label></div></details></div>
      <div style="position:sticky;bottom:calc(84px + env(safe-area-inset-bottom));margin-top:14px;display:flex;justify-content:flex-end"><button class="btn gold" id="pfSave">${IC.check}${esc(t('save_changes'))}</button></div>`;
    $('#pfSave').onclick = async () => {
      const fields = {};
      page().querySelectorAll('[data-pk]').forEach((el) => { const k = el.dataset.pk; if ((p[k] || '') !== el.value.trim()) fields[k] = el.value.trim(); });
      const nk = $('#newK').value.trim(), nv = $('#newV').value.trim();
      if (nk && nv) fields[/^[a-z]/.test(nk) && !nk.includes('.') ? 'company.' + nk : nk] = nv;
      if (!Object.keys(fields).length) return U.toast(t('no_changes'));
      U.busy($('#pfSave'), true);
      try { await rpc('profile_save', { fields }); U.toast(t('saved'), 'ok'); await refresh(); profile(); I.apply(page()); } catch (e) { fail(e); } finally { U.busy($('#pfSave'), false); }
    };
  }

  /* ── connect ── */
  let reveal = false;
  function connect() {
    const url = state.connector_url;
    const dash = location.origin + location.pathname;
    const guide = new URL('connect.html', location.href).href;
    const masked = url ? url.replace(/(\/mcp\/).+$/, '$1' + '•'.repeat(18)) : '—';
    page().innerHTML = head('Connect', t('cn_h'), t('cn_lead')) + `
      <div class="card"><div class="card-head"><span class="ico">${IC.key}</span><h3>${esc(t('cn_link_h'))}</h3></div><p class="desc">${esc(t('cn_link_d'))}</p>
        <div class="linkbox"><div class="val ${reveal ? '' : 'masked'}" id="lkVal">${esc(reveal ? url : masked)}</div></div>
        <div class="row wrap" style="margin-top:10px"><button class="btn gold sm" id="lkCopy">${IC.doc}${esc(t('copy'))}</button><button class="btn ghost sm" id="lkShow">${reveal ? IC.eyeOff : IC.eye}${esc(t(reveal ? 'hide' : 'show'))}</button>
          <a class="btn ghost sm" href="connect.html" target="_blank" rel="noopener">${IC.printer}${esc(t('cn_public'))}</a></div></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.share}</span><h3>${esc(t('cn_msg_h'))}</h3></div><p class="desc">${esc(t('cn_msg_d'))}</p>
        <div class="copy-block"><button type="button" class="btn soft sm" id="msgCopy">${esc(t('copy'))}</button><pre dir="auto">${esc(t('cn_msg', { url: reveal ? url : masked, dash, guide }))}</pre></div></div>
      <div class="card"><div class="card-head"><span class="ico">${ICO.link}</span><h3>${esc(t('cn_guide'))}</h3></div><div id="guide">${window.BrainGuide.html(reveal ? url : '')}</div></div>`;
    window.BrainGuide.mount($('#guide'));
    $('#lkCopy').onclick = () => U.copyText(url || '');
    $('#lkShow').onclick = () => { reveal = !reveal; connect(); I.apply(page()); };
    $('#msgCopy').onclick = () => U.copyText(t('cn_msg', { url, dash, guide }));
  }

  /* ── settings ── */
  function settings() {
    page().innerHTML = head('Settings', t('st_h')) + `<div class="set-grid">
      <div class="card full"><div class="card-head"><span class="ico">${IC.users}</span><h3>${esc(t('st_att'))}</h3><span class="spacer"></span>
          <span class="pill ${state.attendance.access === 'full' ? 'ok' : state.attendance.access === 'read' ? 'info' : ''}">${esc(t('att_' + state.attendance.access))}</span></div>
        <p class="desc">${esc(t('st_att_d'))}</p>${state.attendance.ready ? '' : `<div class="note warn"><span>${IC.alert}</span><span>${esc(t('att_not_ready'))}</span></div>`}
        <div class="row wrap"><div class="seg" id="attSeg">${['off', 'read', 'full'].map((x) => `<button type="button" data-lv="${x}" class="${state.attendance.access === x ? 'on' : ''}">${esc(t('att_' + x))}</button>`).join('')}</div>
          <input class="input ltr" type="password" id="attCur" placeholder="${esc(t('st_cur'))}" style="max-width:220px;min-height:40px" autocomplete="current-password">
          <button class="btn sm" id="attBtn">${esc(t('save'))}</button></div></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.sun}</span><h3>${esc(t('st_look'))}</h3></div>
        <div class="row wrap" style="justify-content:space-between">${U.theme.seg()}${I.switchHtml()}</div></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.download}</span><h3>${esc(t('st_export'))}</h3></div><p class="desc">${esc(t('st_export_d'))}</p>
        <div class="row wrap"><button class="btn ghost sm" id="exJson">${esc(t('st_json'))}</button><button class="btn ghost sm" id="exMd">${esc(t('st_md'))}</button></div></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.key}</span><h3>${esc(t('st_pw'))}</h3></div>
        <form id="pwForm" novalidate><label class="field"><span>${esc(t('st_cur'))}</span><input class="input ltr" type="password" id="pwCur" autocomplete="current-password"></label>
        <label class="field"><span>${esc(t('b_new_pass'))}</span><input class="input ltr" type="password" id="pwNew" autocomplete="new-password"></label>
        <button class="btn sm" id="pwBtn" type="submit">${esc(t('save'))}</button></form></div>
      <div class="card"><div class="card-head"><span class="ico">${IC.trash}</span><h3>${esc(t('st_trash'))}</h3></div><p class="desc">${esc(t('st_trash_d'))} (${U.n(state.trash)})</p>
        <button class="btn ghost sm" data-view="mem" data-kind="trash">${esc(t('open'))}</button></div>
      <div class="card full" style="border-color:color-mix(in srgb,var(--bad) 30%,var(--line))"><div class="card-head"><span class="ico" style="background:var(--bad-soft);color:var(--bad)">${IC.alert}</span><h3>${esc(t('st_rotate'))}</h3></div>
        <p class="desc">${esc(t('st_rotate_d'))}</p><div class="row wrap"><input class="input ltr" type="password" id="rotCur" placeholder="${esc(t('st_cur'))}" style="max-width:260px" autocomplete="current-password">
        <button class="btn danger-ghost sm" id="rotBtn">${esc(t('st_rotate_btn'))}</button></div></div>
      <div class="card full"><button class="btn ghost sm" id="outBtn">${IC.logout}${esc(t('sign_out'))}</button></div></div>`;
    let lv = state.attendance.access;
    page().querySelectorAll('#attSeg [data-lv]').forEach((b) => { b.onclick = () => { lv = b.dataset.lv; page().querySelectorAll('#attSeg [data-lv]').forEach((x) => x.classList.toggle('on', x === b)); }; });
    $('#attBtn').onclick = async () => {
      U.busy($('#attBtn'), true);
      try { await rpc('attendance_access', { level: lv, current: $('#attCur').value }); U.toast(t('att_saved'), 'ok'); await refresh(); settings(); I.apply(page()); }
      catch (e) { fail(e); } finally { const b = $('#attBtn'); if (b) U.busy(b, false); }
    };
    $('#exJson').onclick = async () => { try { const d = await rpc('export', { format: 'json' }); download(`uslub-brain-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(d, null, 2), 'application/json'); } catch (e) { fail(e); } };
    $('#exMd').onclick = async () => { try { const d = await rpc('export', { format: 'markdown' }); download(`uslub-brain-${new Date().toISOString().slice(0, 10)}.md`, d.markdown, 'text/markdown'); } catch (e) { fail(e); } };
    $('#pwForm').onsubmit = async (ev) => {
      ev.preventDefault();
      U.busy($('#pwBtn'), true);
      try { await rpc('change_password', { current: $('#pwCur').value, password: $('#pwNew').value }); U.toast(t('pw_changed'), 'ok'); $('#pwCur').value = ''; $('#pwNew').value = ''; } catch (e) { fail(e); } finally { U.busy($('#pwBtn'), false); }
    };
    $('#rotBtn').onclick = async () => {
      if (!(await U.confirmSheet(t('st_rotate'), t('st_rotate_d'), t('st_rotate_btn')))) return;
      try { await rpc('rotate_key', { current: $('#rotCur').value }); U.toast(t('st_rotate_done'), 'ok'); await refresh(); reveal = true; go('connect'); } catch (e) { fail(e); }
    };
    $('#outBtn').onclick = () => signOut(false);
  }

  /* ── start ── */
  if (token) boot().then(() => { if (!state) showLogin(); }); else showLogin();
})();
