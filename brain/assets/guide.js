/* Uslub Brain · "Connect to Claude" guide, shared by the dashboard and the hand-over page (connect.html).
 * BrainGuide.html(url) returns the guide; BrainGuide.mount(root) wires the tabs and copy buttons. */
(function () {
  const I = window.I18N;
  const t = I.t;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  I.add({
    g_web: ['claude.ai (المتصفح)', 'claude.ai (web)'], g_desktop: ['تطبيق سطح المكتب', 'Desktop app'], g_mobile: ['الجوال', 'Mobile'], g_code: ['Claude Code', 'Claude Code'],
    g_w1h: ['افتح الإعدادات', 'Open Settings'], g_w1p: ['ادخل claude.ai بحسابك، واضغط اسمك أو الأحرف الأولى أسفل القائمة الجانبية، ثم «Settings».', 'Sign in at claude.ai, click your name or initials at the bottom of the sidebar, then “Settings”.'],
    g_w2h: ['الموصلات ← إضافة موصل مخصص', 'Connectors → Add custom connector'], g_w2p: ['افتح «Connectors» ثم اضغط «Add custom connector» أسفل القائمة.', 'Open “Connectors”, then click “Add custom connector” at the bottom of the list.'],
    g_w3h: ['الصق الرابط واضغط «Add»', 'Paste the link and click “Add”'], g_w3p: ['الاسم: Uslub Brain. الرابط: رابط الموصل السري كما هو. اترك الإعدادات المتقدمة فارغة؛ وإن سُئلت عن طريقة الدخول فاختر «No sign-in» / بدون تسجيل دخول.', 'Name: Uslub Brain. URL: the secret connector link, exactly as received. Leave Advanced settings empty; if asked how to sign in, choose “No sign-in”.'],
    g_w4h: ['فعّله في المحادثة', 'Turn it on in the chat'], g_w4p: ['في محادثة جديدة اضغط «+» (أو أيقونة الأدوات) وتأكد أن «Uslub Brain» مفعّل.', 'In a new chat, click “+” (or the tools icon) and make sure “Uslub Brain” is switched on.'],
    g_w5h: ['اسمح له دائماً', 'Always allow'], g_w5p: ['أول مرة يستخدم فيها Claude العقل سيطلب الإذن: اختر «Always allow» حتى لا يسألك كل مرة.', 'The first time Claude uses the brain it asks for permission: choose “Always allow” so it doesn’t ask every time.'],
    g_w_note: ['خطة Free تسمح بموصل مخصص واحد. في خطط Team و Enterprise يضيف مالك المؤسسة الموصل أولاً من إعدادات المسؤول، ثم يتصل به كل عضو.', 'The Free plan allows one custom connector. On Team and Enterprise plans an organisation owner adds the connector first (admin settings), then each member connects.'],
    g_d1h: ['يظهر تلقائياً', 'It appears automatically'], g_d1p: ['الموصل الذي تضيفه في claude.ai يظهر تلقائياً في تطبيق Claude لسطح المكتب (Mac / Windows) بنفس الحساب.', 'A connector added on claude.ai appears automatically in the Claude desktop app (Mac / Windows) on the same account.'],
    g_d2h: ['أو أضفه من التطبيق', 'Or add it from the app'], g_d2p: ['Settings ← Connectors ← Add custom connector، ثم نفس خطوات المتصفح. لا حاجة لأي ملفات إعداد.', 'Settings → Connectors → Add custom connector, then the same steps as on the web. No config files needed.'],
    g_m1h: ['أضفه مرة واحدة من المتصفح أو الكمبيوتر', 'Add it once on the web or desktop'], g_m1p: ['تطبيق Claude على iPhone و Android يستخدم الموصلات المضافة لحسابك، فلا حاجة لإضافته من الجوال.', 'The Claude app on iPhone and Android uses the connectors on your account, so there is nothing to add on the phone.'],
    g_m2h: ['فعّله في المحادثة', 'Turn it on in the chat'], g_m2p: ['اضغط «+» أسفل خانة الكتابة وتأكد أن «Uslub Brain» مفعّل. ستراه يستدعي brain_load في بداية المحادثة.', 'Tap “+” under the message box and make sure “Uslub Brain” is on. You will see it call brain_load at the start of the chat.'],
    g_c1h: ['أضفه بأمر واحد', 'Add it with one command'], g_c1p: ['في الطرفية:', 'In a terminal:'],
    g_c2h: ['تحقق', 'Check'], g_c2p: ['اكتب /mcp داخل Claude Code لترى «uslub-brain» متصلاً. الأوامر الجاهزة تظهر هكذا: /mcp__uslub-brain__brief', 'Type /mcp inside Claude Code to see “uslub-brain” connected. Ready-made commands appear as /mcp__uslub-brain__brief'],
    g_check_h: ['تأكد أنه يعمل', 'Check that it works'],
    g_check_p: ['افتح محادثة جديدة واكتب: «من أنا؟» أو “What do you know about me?”. يجب أن ترى Claude يستخدم Uslub Brain (brain_load) ثم يجيب باسمك ومسماك والشركة دون أن تشرح له شيئاً.', 'Open a new chat and type “What do you know about me?” (or «من أنا؟»). You should see Claude use Uslub Brain (brain_load), then answer with your name, title and company, without you explaining anything.'],
    g_cmds_h: ['الأوامر', 'Commands'],
    g_cmds_p: ['تكفي الكتابة بكلامك العادي. وفي claude.ai وتطبيق سطح المكتب تجد الأوامر الجاهزة أيضاً في قائمة «+» ← Uslub Brain (حيث تدعمها نسخة التطبيق)، وفي Claude Code تكتبها كأوامر مائلة.', 'Plain words are enough. In claude.ai and the desktop app the ready-made commands also appear in the “+” menu → Uslub Brain (where the app version supports them); in Claude Code they are slash commands.'],
    g_brief: ['ملخص البداية', 'Brief me'], g_brief_s: ['«ابدأ بملخص» — من أنت، المثبّت، المهام والمشاريع', '“Brief me” — who you are, pinned items, tasks, projects'],
    g_remember: ['احفظ', 'Remember'], g_remember_s: ['«احفظ أن رقم المقاول …» — معلومة دائمة', '“Remember that the contractor’s number is …”'],
    g_note: ['ملاحظة', 'Note'], g_note_s: ['«دوّن ملاحظة: محضر اجتماع اليوم …»', '“Note: today’s meeting minutes …”'],
    g_highlight: ['ثبّت', 'Highlight'], g_highlight_s: ['«ثبّت هذا، مهم» — يظهر أعلى كل محادثة', '“Pin this, it’s important” — top of every chat'],
    g_recall: ['استرجع', 'Recall'], g_recall_s: ['«ماذا قلت عن مشروع الروضة؟» — بحث في الذاكرة', '“What did I say about the Al-Rawdah project?”'],
    g_signature: ['التوقيع', 'Signature'], g_signature_s: ['«أعطني توقيع الإيميل بالإنجليزي» أو «حدّث توقيع واتساب»', '“Give me my English email signature” / “update my WhatsApp signature”'],
    g_wrapup: ['احفظ الجلسة', 'Wrap up'], g_wrapup_s: ['«لخّص الجلسة واحفظها» — في نهاية محادثة طويلة', '“Wrap up and save this session” — end of a long chat'],
    g_att_h: ['الحضور و Excel', 'Attendance & Excel'],
    g_att_p: ['إذا فُعّل الوصول إلى نظام الحضور من لوحة العقل:', 'When attendance access is turned on in the Brain dashboard:'],
    g_att1: ['«مين حضر اليوم؟ ومين متأخر؟»', '“Who came in today? Who is late?”'],
    g_att2: ['«تقرير حضور هذا الشهر لفرع جدة»', '“This month’s attendance report for the Jeddah office”'],
    g_att3: ['«صدّر ملف الرواتب للشهر الماضي Excel»', '“Export last month’s payroll file as Excel”'],
    g_att4: ['«أضف موظفاً جديداً: …» أو أرفق ملف Excel وقل «استورد هؤلاء الموظفين»', '“Add a new employee: …” or attach an Excel file and say “import these employees”'],
    g_att5: ['«اعرض الأعذار المعلقة واعتمد عذر …»', '“Show pending excuses and approve …’s excuse”'],
    g_att6: ['«اعمل لي جدول Excel بجهات الاتصال / المشاريع / مقارنة العروض»', '“Make me an Excel sheet of my contacts / projects / these offers”'],
    g_more: ['وأيضاً: «احذف…»، «استرجع المحذوف»، «أضف مهمة بتاريخ…»، «احفظ جهة اتصال…»، «صدّر ذاكرتي».', 'Also: “forget …”, “restore it”, “add a task due …”, “save a contact …”, “export my brain”.'],
    g_ci_h: ['اجعل Claude يستخدم العقل دائماً (اختياري)', 'Make Claude always use the brain (optional)'],
    g_ci_p: ['العقل يرسل تعليماته تلقائياً مع كل محادثة. ولمزيد من الضمان، الصق هذا النص في claude.ai ← Settings ← General/Profile ← خانة «What personal preferences should Claude consider in responses?»:', 'The brain sends its own instructions with every chat. For extra certainty, paste this into claude.ai → Settings → General/Profile → “What personal preferences should Claude consider in responses?”:'],
    g_ci_text: ['أستخدم موصل «Uslub Brain» كذاكرتي الدائمة. في بداية كل محادثة استدعِ أداة brain_load قبل الرد، واحفظ أي معلومة دائمة أذكرها بأدواته (remember و note و highlight و contact_save و profile_set)، واستخدم توقيعي المحفوظ عند كتابة الرسائل.',
      'I use the Uslub Brain connector as my permanent memory. At the start of every chat, call its brain_load tool before replying; save anything lasting I tell you with its tools (remember, note, highlight, contact_save, profile_set); and use my saved signature when drafting messages.'],
    g_alt_h: ['إذا طلب Claude تسجيل الدخول', 'If Claude asks you to sign in'],
    g_alt_p: ['بعض النسخ تطلب تسجيل دخول للموصلات. استخدم حينها هذا الرابط بدلاً من الرابط السري، وعند فتح صفحة «عقل أسلوب» أدخل كلمة مرور لوحة العقل (أو الصق الرابط السري):', 'Some versions insist on signing in. Then use this link instead of the secret one; when the “Uslub Brain” page opens, enter the Brain dashboard password (or paste the secret link):'],
    g_link: ['رابط الموصل', 'Connector link'], g_link_hidden: ['رابطك السري (من لوحة العقل أو من الرسالة التي وصلتك)', 'your secret link (from the Brain dashboard or the message you received)'],
    copy: ['نسخ', 'Copy'], copied: ['تم النسخ', 'Copied'],
  });

  const shotSettings = () => `<div class="shot" aria-hidden="true"><div class="shot-bar"><i></i><i></i><i></i><span>claude.ai/settings/connectors</span></div>
    <div class="shot-body"><div class="sb"><span>Profile</span><span>Account</span><span>Privacy</span><span>Billing</span><span class="on">Connectors</span></div>
    <div class="pane"><div class="h">Connectors</div><div class="row2"><span>Google Drive</span><span class="toggle"></span></div><div class="row2"><span>Gmail</span><span class="toggle"></span></div>
    <div><span class="fake-btn hl">+ Add custom connector</span></div></div></div></div>`;
  const shotAdd = (url) => `<div class="shot" aria-hidden="true"><div class="shot-bar"><i></i><i></i><i></i><span>Add custom connector</span></div>
    <div class="shot-body" style="flex-direction:column"><div class="h" style="font-weight:600;color:var(--ink)">Add custom connector <span class="tiny faint">BETA</span></div>
    <div><div class="lbl">Name</div><div class="fake-in hl">Uslub Brain</div></div>
    <div><div class="lbl">Remote MCP server URL</div><div class="fake-in hl">${esc(url ? url.replace(/(\/mcp\/.{6}).+/, '$1…') : 'https://uslub-brain.uslub.workers.dev/mcp/…')}</div></div>
    <div class="lbl">› Advanced settings (leave empty)</div><div style="display:flex;justify-content:flex-end;gap:8px"><span class="fake-btn" style="background:var(--bg-2);color:var(--ink)">Cancel</span><span class="fake-btn hl">Add</span></div></div></div>`;
  const shotChat = () => `<div class="shot" aria-hidden="true"><div class="shot-bar"><i></i><i></i><i></i><span>claude.ai/new</span></div>
    <div class="shot-body" style="flex-direction:column"><div class="menu"><span>Add files or photos</span><span>Research</span><span class="on">Uslub Brain <span class="toggle"></span></span><span>Web search <span class="toggle"></span></span></div>
    <div class="chatbox"><span class="plus">+</span><span>How can I help you today?</span></div></div></div>`;
  const shotPhone = () => `<div class="shot" aria-hidden="true" style="max-width:260px"><div class="shot-body"><div class="phone">
    <div class="bubble me">من أنا؟</div><div class="toolchip">⚙ Uslub Brain · brain_load</div><div class="bubble">أنت مشاري الغامدي، الرئيس التنفيذي لشركة أسلوب العمران…</div></div></div></div>`;

  const step = (n, h, p, extra) => `<li class="g-step"><span class="n">${n}</span><div><h4>${esc(t(h))}</h4><p>${esc(t(p))}</p>${extra || ''}</div></li>`;
  const copyBlock = (text, id) => `<div class="copy-block"><button type="button" class="btn soft sm" data-copy="${esc(id)}">${esc(t('copy'))}</button><pre id="${esc(id)}">${esc(text)}</pre></div>`;

  function html(url) {
    const shown = url || '';
    const oauth = (url ? url.replace(/\/mcp\/.+$/, '/mcp') : 'https://uslub-brain.uslub.workers.dev/mcp');
    const cmd = `claude mcp add --transport http uslub-brain "${shown || '<' + 'connector-link' + '>'}"`;
    const panes = {
      web: `<ol class="g-steps">${step(1, 'g_w1h', 'g_w1p')}${step(2, 'g_w2h', 'g_w2p', shotSettings())}${step(3, 'g_w3h', 'g_w3p', shotAdd(url))}${step(4, 'g_w4h', 'g_w4p', shotChat())}${step(5, 'g_w5h', 'g_w5p')}</ol>
        <div class="note" style="margin-top:16px"><span>ℹ︎</span><span>${esc(t('g_w_note'))}</span></div>`,
      desktop: `<ol class="g-steps">${step(1, 'g_d1h', 'g_d1p')}${step(2, 'g_d2h', 'g_d2p', shotAdd(url))}</ol>`,
      mobile: `<ol class="g-steps">${step(1, 'g_m1h', 'g_m1p')}${step(2, 'g_m2h', 'g_m2p', shotPhone())}</ol>`,
      code: `<ol class="g-steps">${step(1, 'g_c1h', 'g_c1p', copyBlock(cmd, 'gCmd'))}${step(2, 'g_c2h', 'g_c2p')}</ol>`,
    };
    const cmds = ['brief', 'remember', 'note', 'highlight', 'recall', 'signature', 'wrapup']
      .map((k) => `<div class="cmd"><b>${esc(t('g_' + k))} <code>/${k}</code></b><small>${esc(t('g_' + k + '_s'))}</small></div>`).join('');
    return `<div class="g-tabs chips" role="tablist">${['web', 'desktop', 'mobile', 'code'].map((k, i) => `<button type="button" class="chip ${i ? '' : 'on'}" data-gtab="${k}">${esc(t('g_' + k))}</button>`).join('')}</div>
      ${Object.entries(panes).map(([k, v], i) => `<div data-gpane="${k}" class="${i ? 'hidden' : ''}">${v}</div>`).join('')}
      <hr class="hair">
      <h3 style="font-size:16px">${esc(t('g_check_h'))}</h3><p class="muted small" style="margin-top:4px">${esc(t('g_check_p'))}</p>
      <hr class="hair">
      <h3 style="font-size:16px">${esc(t('g_cmds_h'))}</h3><p class="muted small" style="margin:4px 0 12px">${esc(t('g_cmds_p'))}</p>
      <div class="cmds">${cmds}</div><p class="small muted" style="margin-top:10px">${esc(t('g_more'))}</p>
      <hr class="hair">
      <h3 style="font-size:16px">${esc(t('g_att_h'))}</h3><p class="muted small" style="margin:4px 0 12px">${esc(t('g_att_p'))}</p>
      <div class="cmds">${[1, 2, 3, 4, 5, 6].map((i) => `<div class="cmd"><small style="margin:0;color:var(--ink-2);font-size:13.5px">${esc(t('g_att' + i))}</small></div>`).join('')}</div>
      <hr class="hair">
      <h3 style="font-size:16px">${esc(t('g_ci_h'))}</h3><p class="muted small" style="margin:4px 0 10px">${esc(t('g_ci_p'))}</p>
      ${copyBlock(t('g_ci_text'), 'gCi')}
      <hr class="hair">
      <h3 style="font-size:16px">${esc(t('g_alt_h'))}</h3><p class="muted small" style="margin:4px 0 10px">${esc(t('g_alt_p'))}</p>
      ${copyBlock(oauth, 'gOauth')}`;
  }
  function mount(root) {
    root.querySelectorAll('[data-gtab]').forEach((b) => b.addEventListener('click', () => {
      root.querySelectorAll('[data-gtab]').forEach((x) => x.classList.toggle('on', x === b));
      root.querySelectorAll('[data-gpane]').forEach((p) => p.classList.toggle('hidden', p.dataset.gpane !== b.dataset.gtab));
    }));
    root.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', async () => {
      const el = document.getElementById(b.dataset.copy);
      try { await navigator.clipboard.writeText(el.textContent); b.textContent = t('copied'); setTimeout(() => { b.textContent = t('copy'); }, 1600); } catch (e) { /* select fallback */
        const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
      }
    }));
  }
  window.BrainGuide = { html, mount };
})();
