/* Uslub Al-Umran · shared helpers: API client, formatting, theme, UI primitives. */
(function () {
  const I = window.I18N;
  const t = I.t;
  // The Worker address. On this computer (localhost) the dev server answers on the same origin.
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const API_URL = LOCAL ? location.origin : (window.USL_API || 'https://uslub-api.workers.dev');

  class ApiError extends Error {
    constructor(code, data) { super(code); this.code = code; this.data = data || {}; }
  }
  async function rpc(action, args) {
    let res;
    try {
      res = await fetch(`${API_URL}/api`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action }, args || {})) });
    } catch (e) { throw new ApiError('network'); }
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) throw new ApiError((data && data.message) || 'network', data);
    return data;
  }
  function errorText(err) {
    const code = (err && (err.code || err.message)) || 'network';
    const d = (err && err.data) || {};
    if (code === 'out_of_range') return t('e.out_of_range', { d: fmtDistance(d.distance), r: d.radius || '' });
    if (code === 'location_weak') return t('e.location_weak', { a: d.accuracy || '' });
    const k = 'e.' + code;
    const s = t(k);
    return s === k ? t('e.unknown') : s;
  }

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  /* ── theme: auto / light / dark ── */
  const theme = {
    get() { return store.get('usl.theme') || 'auto'; },
    set(v) {
      if (v === 'auto') { store.del('usl.theme'); document.documentElement.removeAttribute('data-theme'); }
      else { store.set('usl.theme', v); document.documentElement.setAttribute('data-theme', v); }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f6f5f1';
      window.dispatchEvent(new CustomEvent('usl:theme'));
    },
    seg() {
      const v = theme.get();
      return `<div class="seg" role="group" aria-label="${esc(t('theme'))}">${['auto', 'light', 'dark'].map((x) =>
        `<button type="button" data-theme-set="${x}" class="${v === x ? 'on' : ''}">${esc(t('theme_' + x))}</button>`).join('')}</div>`;
    },
  };
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-theme-set]');
    if (!b) return;
    theme.set(b.dataset.themeSet);
    b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });

  /* ── formatting ── */
  const L = () => I.locale;
  function fmtTime(iso, tz) {
    if (!iso) return '—';
    return new Date(iso).toLocaleTimeString(L(), { hour: 'numeric', minute: '2-digit', timeZone: tz });
  }
  function fmtDate(d, opts, tz) {
    const isDay = typeof d === 'string' && d.length === 10;
    const date = isDay ? new Date(d + 'T12:00:00Z') : new Date(d);
    const o = Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, opts || {});
    o.timeZone = isDay ? 'UTC' : tz;
    return date.toLocaleDateString(L(), o);
  }
  function fmtHijri(tz) {
    try {
      return new Date().toLocaleDateString(I.lang === 'en' ? 'en-u-ca-islamic-umalqura' : 'ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
    } catch (e) { return ''; }
  }
  function fmtMinutes(m) {
    m = Math.max(0, Math.round(m || 0));
    const h = Math.floor(m / 60), mm = m % 60;
    if (I.lang === 'en') return h ? `${h}h${mm ? ' ' + mm + 'm' : ''}` : `${mm}m`;
    return h ? `${h} س${mm ? ' ' + mm + ' د' : ''}` : `${mm} د`;
  }
  function fmtClock(ms) {
    const s = Math.max(0, Math.floor(ms / 1000)), p = (n) => String(n).padStart(2, '0');
    return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
  }
  function fmtDistance(m) {
    if (m == null || !isFinite(m)) return '—';
    if (m >= 1000) return `${(m / 1000).toLocaleString(L(), { maximumFractionDigits: 1 })} ${t('km')}`;
    return `${Math.round(m).toLocaleString(L())} ${t('meters')}`;
  }
  const n = (x) => Number(x || 0).toLocaleString(L());
  function todayISO(tz) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  }
  function addDays(iso, k) {
    const d = new Date(iso + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + k);
    return d.toISOString().slice(0, 10);
  }
  const weekdayOf = (iso) => new Date(iso + 'T12:00:00Z').getUTCDay();
  function localMinutes(iso, tz) {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date(iso));
    const g = (k) => Number((p.find((x) => x.type === k) || {}).value || 0);
    return (g('hour') % 24) * 60 + g('minute');
  }
  const hmToMin = (hm) => { const [h, m] = String(hm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '·';
    const first = (w) => (w.length > 2 && w.startsWith('ال') ? w[2] : w[0]);
    return (first(parts[0]) + (parts[1] ? '‌' + first(parts[parts.length - 1]) : '')).toUpperCase();
  }
  const displayName = (e) => (e ? (I.lang === 'en' && e.name_en ? e.name_en : e.name) : '—');
  const officeName = (o) => (o ? (I.lang === 'en' && o.name_en ? o.name_en : o.name) : '');
  // An employee's hours on a date ({ start, end } or null = day off). Same rule as the server (worker.js → schedFor).
  function schedFor(e, office, settings, date) {
    const wd = weekdayOf(date);
    const sch = office && office.schedule;
    if (sch && Object.keys(sch).length) {
      const day = sch[wd];
      if (!day) return null;
      return e.custom_hours ? { start: e.shift_start, end: e.shift_end } : { start: day[0], end: day[1] };
    }
    if ((settings.weekend_days || []).includes(wd)) return null;
    return { start: e.shift_start, end: e.shift_end };
  }
  // Approved permissions / work missions on a date, and how many minutes of [a, b) they cover (same rule as worker.js).
  const permitsOn = (list, empId, date) => (list || []).filter((p) => (!empId || p.employee_id === empId) && p.status === 'approved' && p.date_from <= date && p.date_to >= date);
  function coveredMin(a, b, list) {
    const iv = list.map((p) => [Math.max(a, hmToMin(p.time_from)), Math.min(b, hmToMin(p.time_to))]).filter((x) => x[1] > x[0]).sort((x, y) => x[0] - y[0]);
    let n = 0, end = a;
    for (const [f, t] of iv) { const s = Math.max(f, end); if (t > s) { n += t - s; end = t; } }
    return n;
  }
  const permitText = (p) => `${t('pk_' + p.kind)} ${p.time_from}–${p.time_to}${p.place ? ' · ' + p.place : ''}`;
  // A day on which this employee did not need to check in (see worker.js → attendance_mode).
  const exemptOn = (e, date) => e.attendance_mode === 'none' || (e.exempt_periods || []).some((x) => x[0] <= date && (!x[1] || x[1] >= date));
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  const PILL = { present: 'ok', late: 'warn', absent: 'bad', excused: 'info', leave: 'info', holiday: 'gold', off: '', in: 'ok', left: '', not_yet: '', exempt: '', before: '', flexible: 'gold', mission: 'info', permission: 'info', open: 'warn', pending: 'warn', approved: 'ok', rejected: 'bad' };
  const pill = (key, cls) => `<span class="pill ${cls != null ? cls : PILL[key] || ''}">${esc(t(/^(pending|approved|rejected)$/.test(key) ? 'ex_' + key : 'st_' + key))}</span>`;

  function distanceM(lat1, lng1, lat2, lng2) {
    const R = 6371000, r = (x) => (x * Math.PI) / 180;
    const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  /* ── search (Arabic-aware: أإآ=ا, ة=ه, ى=ي, Arabic digits, words in any order, "عبد الله" = "عبدالله") ── */
  function norm(v) {
    return String(v == null ? '' : v).toLowerCase()
      .replace(/[ً-ْٰـ]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
      .replace(/\s+/g, ' ').trim();
  }
  function match(query, fields) {
    const q = norm(query);
    if (!q) return true;
    const hay = norm((fields || []).join(' '));
    const ok = q.split(' ').every((w) => hay.includes(w));
    return ok || hay.replace(/ /g, '').includes(q.replace(/ /g, ''));
  }
  const toDigits = (v) => String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/\D/g, '');

  /* ── UI primitives ── */
  function toast(msg, type) {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toast-wrap'; document.body.appendChild(wrap); }
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.setAttribute('role', 'status');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, type === 'bad' ? 4600 : 3200);
  }
  // Bottom sheet on phones, centred dialog on larger screens. Returns close().
  function sheet(html, onMount, onClose, cls) {
    const bd = document.createElement('div');
    bd.className = 'sheet-backdrop';
    const sh = document.createElement('div');
    sh.className = 'sheet ' + (cls || '');
    sh.setAttribute('role', 'dialog');
    sh.setAttribute('aria-modal', 'true');
    sh.innerHTML = '<div class="grip"></div>' + html;
    document.body.append(bd, sh);
    document.body.style.overflow = 'hidden';
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      if (onClose) onClose();
      sh.classList.add('closing'); bd.classList.add('closing');
      if (!document.querySelectorAll('.sheet:not(.closing)').length) document.body.style.overflow = '';
      setTimeout(() => { sh.remove(); bd.remove(); }, 260);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bd.addEventListener('click', close);
    sh.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    if (onMount) onMount(sh, close);
    const f = sh.querySelector('[autofocus]');
    if (f) setTimeout(() => f.focus(), 350);
    return close;
  }
  function confirmSheet(title, text, okLabel, danger) {
    return new Promise((resolve) => {
      let done = false;
      sheet(`<div class="sheet-head"><div><h3>${esc(title)}</h3>${text ? `<p class="muted small" style="margin-top:6px">${esc(text)}</p>` : ''}</div></div>
        <div class="grid-2"><button class="btn ghost" data-close>${esc(t('cancel'))}</button>
        <button class="btn ${danger === false ? '' : 'danger'}" id="cfOk">${esc(okLabel || t('confirm'))}</button></div>`,
      (el, close) => { el.querySelector('#cfOk').onclick = () => { done = true; close(); resolve(true); }; }, () => { if (!done) resolve(false); });
    });
  }
  function busy(btn, on) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spinner"></span>'; btn.disabled = true; }
    else { if (btn.dataset.label) btn.innerHTML = btn.dataset.label; btn.disabled = false; }
  }
  function countUp(el, to, dur) {
    const from = Number(el.dataset.v || 0);
    el.dataset.v = to;
    const start = performance.now(), d = dur || 600;
    const step = (now) => {
      const p = Math.min(1, (now - start) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(from + (to - from) * e).toLocaleString(L());
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // Inside the iPhone app (ios/), window.UslNative gives native haptics, Face ID, reminders and location.
  const N = window.UslNative || null;
  const vibrate = (p) => {
    if (N) { N.haptic(Array.isArray(p) ? (p[0] >= 30 ? 'error' : 'success') : p <= 10 ? 'select' : 'light'); return; }
    try { navigator.vibrate && navigator.vibrate(p); } catch (e) {}
  };
  // Keep the app's status bar and background in step with the page's theme and language.
  function syncNative() {
    if (!N) return;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f6f5f1';
    const v = parseInt(bg.replace('#', ''), 16);
    const dark = isFinite(v) && (((v >> 16) & 255) * 0.299 + ((v >> 8) & 255) * 0.587 + (v & 255) * 0.114) < 128;
    N.call('theme', { bg, dark });
    N.call('lang', { lang: I.lang });
  }
  if (N) {
    window.addEventListener('usl:lang', syncNative);
    window.addEventListener('usl:theme', syncNative);
    try { matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncNative); } catch (e) {}
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', syncNative); else syncNative();
  }
  async function copyText(s) {
    try { await navigator.clipboard.writeText(s); toast(t('copied'), 'ok'); } catch (e) { toast(s); }
  }

  // The logo mark, drawn inline so its colours follow light / dark mode.
  const MARK = `<svg class="mark" viewBox="460 482 682 372" aria-hidden="true"><defs><linearGradient id="mkg" x1="468" y1="0" x2="890" y2="0" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#b9b8b4" stop-opacity=".1"/><stop offset="1" class="mgs"/></linearGradient></defs>
<polygon class="m1" points="836,517 921,491 921,623 836,634"/><polygon class="m2" points="921,491 946,508 946,626 921,612"/><polygon class="m3" points="468,740 775,592 806,610 806,640 776,628"/>
<polygon class="m4" points="468,770 780,684 780,706"/><polygon class="mg" points="793,683 890,653 964,671 964,741 890,735 890,679 793,699"/><polygon class="m5" points="979,678 1133,716 1133,766 979,746"/>
<polygon fill="url(#mkg)" points="468,815 890,767 890,791"/><polygon class="mg" points="890,767 1133,792 1133,845 890,845"/></svg>`;

  const S = (d, w) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w || 1.7}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const ICONS = {
    home: S('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
    calendar: S('<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>'),
    user: S('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
    users: S('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.6 3.5 5.2"/>'),
    grid: S('<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'),
    list: S('<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>', 2),
    chart: S('<path d="M4 20V11M10 20V4M16 20v-7M22 20H2"/>'),
    doc: S('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>'),
    gear: S('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
    logout: S('<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l-5-5 5-5M5 12h12"/>'),
    plus: S('<path d="M12 5v14M5 12h14"/>', 2),
    refresh: S('<path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/>'),
    check: S('<path d="M5 12.5 10 17.5 19.5 7"/>', 2.4),
    x: S('<path d="M6 6l12 12M18 6 6 18"/>', 2),
    clock: S('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    pin: S('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
    building: S('<path d="M4 21V5l8-2v18M12 9l8 2v10M2 21h20M7 8h2M7 12h2M7 16h2M15 14h2M15 17h2"/>'),
    camera: S('<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13.5" r="3.5"/>'),
    download: S('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
    upload: S('<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'),
    trash: S('<path d="M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13"/>'),
    search: S('<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'),
    key: S('<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.7-8.7M16 7l3 3M14 9l2 2"/>'),
    shield: S('<path d="M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6z"/><path d="m9 12 2 2 4-4"/>'),
    mail: S('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>'),
    printer: S('<path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="7" rx="1"/>'),
    alert: S('<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>', 1.9),
    info: S('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>', 1.9),
    eye: S('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
    eyeOff: S('<path d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.3 7.3A17 17 0 0 0 2 12s3.6 6 10 6c1.3 0 2.5-.2 3.6-.7M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
    chevron: S('<path d="m9 6 6 6-6 6"/>', 2),
    chevronL: S('<path d="m15 6-6 6 6 6"/>', 2),
    fingerprint: S('<path d="M12 11v3a8 8 0 0 1-1.5 4.7"/><path d="M8.5 7.5A5 5 0 0 1 17 11v2.5a12 12 0 0 1-.7 4"/><path d="M5.6 9.4A8 8 0 0 1 12 3a8 8 0 0 1 8 8v1"/><path d="M8.5 11a3.5 3.5 0 0 1 7 0v2a10 10 0 0 1-2 6"/><path d="M5 13.5a12 12 0 0 0 1 4.5"/><path d="M8.6 14.5a10 10 0 0 1-.2 5.5"/>', 1.5),
    arrowIn: S('<path d="M10 17l5-5-5-5M15 12H3M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>'),
    arrowOut: S('<path d="M14 7l5 5-5 5M19 12H8M8 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/>'),
    phone: S('<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2"/>'),
    edit: S('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    filter: S('<path d="M3 5h18l-7 8v6l-4 2v-8z"/>'),
    share: S('<path d="M12 3v13M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
    sun: S('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    excel: S('<rect x="3" y="3" width="18" height="18" rx="2.5"/><path d="M3 9h18M3 15h18M9 3v18"/>'),
    target: S('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
    signal: S('<path d="M2 20h.01M7 20v-4M12 20v-8M17 20V8M22 4v16"/>', 2),
  };

  window.U = {
    API_URL, rpc, errorText, ApiError, store, theme, t, I18N: I,
    get lang() { return I.lang; }, get locale() { return I.locale; },
    fmtTime, fmtDate, fmtHijri, fmtMinutes, fmtClock, fmtDistance, n, todayISO, addDays, weekdayOf, localMinutes, hmToMin,
    initials, displayName, officeName, schedFor, exemptOn, permitsOn, coveredMin, permitText, esc, pill, distanceM, norm, match, toDigits,
    toast, sheet, confirmSheet, busy, countUp, vibrate, copyText, MARK, ICONS, native: N,
  };
})();
