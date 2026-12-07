/* ==========================================================
   المهندسة شذى — the floating AI assistant
   Drag the instrument anywhere: it settles on the nearer side and remembers
   the spot (arrow keys move it too). Tap it to open the chat. Answers stream
   from the "shatha" function on ForgeBase (backend/shatha), which keeps the
   per-visitor and daily caps.
   ========================================================== */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement, box = doc.getElementById('shatha');
  if (!box || !window.fetch || !window.TextDecoder || !window.ReadableStream) return;
  var $ = function (id) { return doc.getElementById(id); };
  var fl = $('shFloat'), orb = $('shOrb'), tag = $('shTag'), panel = $('shPanel'), head = $('shHead'), nameEl = $('shName');
  var log = $('shLog'), chips = $('shChips'), form = $('shForm'), input = $('shInput'), sendBtn = $('shSend'), closeBtn = $('shClose');
  var END = box.getAttribute('data-endpoint');
  var motion = root.classList.contains('motion');
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var phoneMq = matchMedia('(max-width: 600px)');
  var POS = 'uslub-shatha-pos', CHAT = 'uslub-shatha-chat', SEEN = 'uslub-shatha-tag';
  var M = 16, GAP = 12, SEND_TURNS = 10, KEEP_TURNS = 20, MAX_CHARS = 500;
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var ar = function () { return root.lang !== 'en'; };
  var store = function (s, k, v) { try { s.setItem(k, v); } catch (e) {} };
  var read = function (s, k) { try { return s.getItem(k); } catch (e) { return null; } };

  var T = {
    hello: ['أهلًا بك، معك المهندسة شذى، المساعدة الهندسية الذكية في أسلوب العمران. يسعدني الإجابة عن أسئلتك حول خدماتنا الهندسية، ورخص البناء، والرفع المساحي، ومنهجية العمل، ومواقعنا وأوقات الدوام.',
      'Hello, I’m Engineer Shatha, the AI engineering assistant at Uslub Al-Umran. Ask me about our engineering services, building permits, land surveying, how we work, our offices and hours.'],
    typing: ['المهندسة شذى تكتب', 'Engineer Shatha is typing'],
    limit: ['وصلت إلى الحد اليومي للرسائل. يسعد فريقنا تواصلك على 059 999 7373 أو info@uslub-sa.com.',
      'You’ve reached today’s message limit. Our team is happy to help on 059 999 7373 or info@uslub-sa.com.'],
    down: ['المهندسة شذى غير متاحة حاليًا. يسعد فريقنا تواصلك على 059 999 7373 أو info@uslub-sa.com.',
      'Engineer Shatha is unavailable right now. Our team is happy to help on 059 999 7373 or info@uslub-sa.com.'],
    form: ['افتح نموذج المشروع', 'Open the project form']
  };
  var t = function (k) { return T[k][ar() ? 0 : 1]; };

  /* ---------- 1. where the instrument floats ---------- */
  var pos = { side: ar() ? 'left' : 'right', t: 1 };     // side of the screen, and 0 (top) … 1 (bottom)
  try {
    var saved = JSON.parse(read(localStorage, POS) || 'null');
    if (saved && (saved.side === 'left' || saved.side === 'right') && saved.t >= 0 && saved.t <= 1) pos = saved;
  } catch (e) {}
  var cur = { x: 0, y: 0 }, open = false;

  var size = function () { return fl.offsetWidth || 64; };
  var vw = function () { return root.clientWidth; };
  var vh = function () { return innerHeight; };
  var phone = function () { return phoneMq.matches; };
  function navH() { return parseFloat(getComputedStyle(root).getPropertyValue('--nav-h')) || 70; }
  function dockRoom() {                                   // stay clear of the phone dock (call / email / start)
    var d = $('dock');
    if (!d || getComputedStyle(d).display === 'none') return 0;
    var room = vh() - d.offsetTop + 10;
    return room > 0 && room < 220 ? room : 90;
  }
  function limits() {
    var s = size(), minY = navH() + 10, maxY = vh() - s - Math.max(M, dockRoom());
    return { minX: M, maxX: vw() - s - M, minY: minY, maxY: Math.max(minY, maxY) };
  }
  function put(x, y) {
    cur.x = x; cur.y = y;
    fl.style.setProperty('--x', Math.round(x) + 'px');
    fl.style.setProperty('--y', Math.round(y) + 'px');
  }
  function settle() {
    var L = limits();
    put(pos.side === 'left' ? L.minX : L.maxX, L.minY + pos.t * (L.maxY - L.minY));
    box.classList.toggle('sh--left', pos.side === 'left');
    box.classList.toggle('sh--right', pos.side === 'right');
    if (open) place();
  }
  function remember() {
    var L = limits(), s = size();
    pos = { side: cur.x + s / 2 < vw() / 2 ? 'left' : 'right', t: L.maxY > L.minY ? clamp((cur.y - L.minY) / (L.maxY - L.minY), 0, 1) : 1 };
    store(localStorage, POS, JSON.stringify(pos));
  }

  /* ---------- 2. drag (the instrument, or the sheet's header with a mouse) ---------- */
  var drag = null, dragEnd = 0;
  function grab(e) {
    if (drag || e.button > 0) return;
    if (e.currentTarget === head && (!fine || phone() || e.target.closest('button'))) return;
    drag = { id: e.pointerId, el: e.currentTarget, sx: e.clientX, sy: e.clientY, x: cur.x, y: cur.y, moved: false };
    if (e.currentTarget.setPointerCapture) e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (!drag.moved) {
      if (dx * dx + dy * dy < 36) return;                 // a tap, not a drag (yet)
      drag.moved = true;
      fl.classList.add('is-drag'); head.classList.add('is-grab'); hideTag();
    }
    var L = limits();
    put(clamp(drag.x + dx, L.minX, L.maxX), clamp(drag.y + dy, L.minY, L.maxY));
    if (open) place();
  }
  function drop(e) {
    if (!drag || e.pointerId !== drag.id) return;
    var moved = drag.moved;
    drag = null;
    fl.classList.remove('is-drag'); head.classList.remove('is-grab');
    if (!moved) return;
    dragEnd = Date.now();
    remember(); settle();                                 // glide to the nearer side
  }
  [orb, head].forEach(function (el) {
    el.addEventListener('pointerdown', grab);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', drop);
    el.addEventListener('pointercancel', drop);
  });
  orb.addEventListener('contextmenu', function (e) { if (!fine) e.preventDefault(); });
  orb.addEventListener('keydown', function (e) {           // the keyboard way to move it
    var k = e.key;
    if (k === 'ArrowUp' || k === 'ArrowDown') pos.t = clamp(pos.t + (k === 'ArrowUp' ? -.12 : .12), 0, 1);
    else if (k === 'ArrowLeft' || k === 'ArrowRight') pos.side = k === 'ArrowLeft' ? 'left' : 'right';
    else return;
    e.preventDefault();
    store(localStorage, POS, JSON.stringify(pos));
    settle();
  });

  /* ---------- 3. the sheet: beside the instrument on a desktop, from the bottom on a phone ---------- */
  function place() {
    var ps = panel.style;
    if (phone()) { ps.left = ps.top = ps.right = ps.bottom = ps.width = ps.height = ''; return; }
    var s = size(), W = Math.min(392, vw() - 2 * M), right = cur.x + s / 2 >= vw() / 2, minTop = navH() + 8;   // never over the nav
    var above = cur.y - GAP - minTop, below = vh() - cur.y - s - GAP - M, H, top, left, oy;
    if (Math.max(above, below) >= 420) {                   // room above or below it
      H = Math.min(560, Math.max(above, below));
      top = above >= below ? cur.y - GAP - H : cur.y + s + GAP;
      left = right ? cur.x + s - W : cur.x;
      oy = above >= below ? '100%' : '0%';
    } else {                                               // not enough room: beside it
      H = Math.min(560, vh() - minTop - M);
      top = clamp(cur.y + s / 2 - H / 2, minTop, vh() - M - H);
      left = right ? cur.x - GAP - W : cur.x + s + GAP;
      oy = '50%';
    }
    ps.left = clamp(left, M, vw() - M - W) + 'px'; ps.top = top + 'px'; ps.width = W + 'px'; ps.height = H + 'px';
    ps.right = ps.bottom = 'auto';
    ps.setProperty('--ox', right ? '100%' : '0%'); ps.setProperty('--oy', oy);
  }
  var vv = window.visualViewport;
  function fitKeyboard() {                                 // keep the phone sheet above the on-screen keyboard
    if (!vv) return;
    panel.style.setProperty('--kb', Math.max(0, innerHeight - vv.height - vv.offsetTop) + 'px');
    panel.style.setProperty('--vvh', vv.height + 'px');
  }
  if (vv) { vv.addEventListener('resize', fitKeyboard); vv.addEventListener('scroll', fitKeyboard); }

  var lockedByMe = false;
  function setOpen(v, returnFocus) {
    if (v === open) return;
    open = v;
    orb.setAttribute('aria-expanded', String(v));
    if (v) {
      hideTag();
      if (!busy) render();
      place(); fitKeyboard();
      panel.classList.add('is-open');
      if (phone()) {
        fl.classList.add('is-hidden');
        if (!root.classList.contains('lock')) { root.classList.add('lock'); lockedByMe = true; }
      }
      (fine ? input : nameEl).focus({ preventScroll: true });
      log.scrollTop = log.scrollHeight;
    } else {
      panel.classList.remove('is-open');
      fl.classList.remove('is-hidden');
      if (lockedByMe) { root.classList.remove('lock'); lockedByMe = false; }
      if (returnFocus) orb.focus({ preventScroll: true });
    }
  }
  orb.addEventListener('click', function () { if (Date.now() - dragEnd > 350) setOpen(!open, true); });
  closeBtn.addEventListener('click', function () { setOpen(false, true); });
  panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false, true); } });

  /* ---------- 4. messages ---------- */
  var hist = [];
  try {
    hist = JSON.parse(read(sessionStorage, CHAT) || '[]').filter(function (m) {
      return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content;
    }).slice(-KEEP_TURNS);
  } catch (e) { hist = []; }
  var saveHist = function () { store(sessionStorage, CHAT, JSON.stringify(hist.slice(-KEEP_TURNS))); };

  // links in answers: web addresses, emails and Saudi phone numbers (built as nodes, never as HTML)
  var LINK = /https?:\/\/[^\s<>"'()]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|\b0[15]\d\s?\d{3}\s?\d{4}\b/g;
  function fill(el, text) {
    el.textContent = '';
    var i = 0, m;
    LINK.lastIndex = 0;
    while ((m = LINK.exec(text))) {
      var s = m[0].replace(/[.,،؛:!?]+$/, '');
      if (m.index > i) el.appendChild(doc.createTextNode(text.slice(i, m.index)));
      var a = doc.createElement('a');
      if (/^https?:/.test(s)) { a.href = s; a.target = '_blank'; a.rel = 'noopener'; }
      else if (s.indexOf('@') > 0) a.href = 'mailto:' + s;
      else { a.href = 'tel:+966' + s.replace(/\s/g, '').slice(1); a.dir = 'ltr'; }
      a.textContent = s;
      el.appendChild(a);
      i = LINK.lastIndex = m.index + s.length;
    }
    if (i < text.length) el.appendChild(doc.createTextNode(text.slice(i)));
  }
  function bubble(kind, text) {
    var el = doc.createElement('div');
    el.className = 'sh__m sh__m--' + kind;
    el.dir = 'auto';
    fill(el, text);
    log.appendChild(el);
    return el;
  }
  function typing(el) {
    var s = doc.createElement('span');
    s.className = 'sh__typing';
    s.innerHTML = '<i aria-hidden="true"></i><span></span>';
    s.lastChild.textContent = t('typing');
    el.appendChild(s);
  }
  function goButton(el) {                                  // "[[contact]]" in an answer → a way to the project form
    var a = doc.createElement('a');
    a.className = 'sh__go'; a.href = '#contact';
    a.innerHTML = '<span></span><svg class="arr" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13.5 6.5 19 12l-5.5 5.5"/></svg>';
    a.firstChild.textContent = t('form');
    a.addEventListener('click', function (e) {
      e.preventDefault();
      setOpen(false);
      var c = $('contact'), f = $('f-name');
      if (!c) return;
      c.scrollIntoView({ behavior: motion ? 'smooth' : 'auto', block: 'start' });
      if (f) setTimeout(function () { f.focus({ preventScroll: true }); }, motion ? 700 : 0);
    });
    var row = doc.createElement('div');
    row.appendChild(a);
    el.appendChild(row);
  }
  function render() {
    log.textContent = '';
    bubble('ai', t('hello'));
    hist.forEach(function (m) {
      var el = bubble(m.role === 'user' ? 'me' : 'ai', m.content);
      if (m.go) goButton(el);
    });
    chips.hidden = hist.length > 0;
  }
  function stick() { if (log.scrollHeight - log.scrollTop - log.clientHeight < 140) log.scrollTop = log.scrollHeight; }

  /* ---------- 5. asking ---------- */
  var TOKEN = '[[contact]]';
  var shown = function (raw) { return raw.split(TOKEN).join('').replace(/\[\[?[a-z]*\]?$/i, '').replace(/\s+$/, ''); };
  var busy = false;
  function send(text) {
    text = String(text || '').trim().slice(0, MAX_CHARS);
    if (!text || busy) return;
    busy = true; sendBtn.disabled = true; chips.hidden = true;
    hist.push({ role: 'user', content: text }); saveHist();
    bubble('me', text);
    var ai = bubble('ai', ''), raw = '';
    typing(ai);
    log.scrollTop = log.scrollHeight;
    var turns = hist.slice(-SEND_TURNS).map(function (m) { return { role: m.role, content: m.content }; });
    fetch(END, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: turns, lang: ar() ? 'ar' : 'en' })
    }).then(function (r) {
      if (!r.ok || !r.body) throw r.status || 0;
      var rd = r.body.getReader(), dec = new TextDecoder();
      return (function pump() {
        return rd.read().then(function (c) {
          if (c.done) { raw += dec.decode(); return; }
          raw += dec.decode(c.value, { stream: true });
          if (shown(raw)) { fill(ai, shown(raw)); stick(); }
          return pump();
        });
      })();
    }).then(function () {
      var answer = shown(raw), go = raw.indexOf(TOKEN) > -1;
      if (!answer) throw 0;
      fill(ai, answer);
      if (go) goButton(ai);
      hist.push(go ? { role: 'assistant', content: answer, go: true } : { role: 'assistant', content: answer });
      saveHist();
    }).catch(function (code) {
      if (ai.parentNode) ai.parentNode.removeChild(ai);
      if (hist.length && hist[hist.length - 1].role === 'user') { hist.pop(); saveHist(); }   // unanswered: not part of the conversation
      bubble('note', t(code === 429 ? 'limit' : 'down'));
    }).then(function () {
      busy = false; sendBtn.disabled = false; stick();
    });
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = input.value;
    if (!v.trim() || busy) return;
    input.value = ''; grow();
    send(v);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit ? form.requestSubmit() : sendBtn.click(); }
  });
  function grow() { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 2, 128) + 'px'; }
  input.addEventListener('input', grow);
  Array.prototype.forEach.call(chips.querySelectorAll('button'), function (b) {
    b.addEventListener('click', function () { send(b.textContent); });
  });

  /* ---------- 6. the name tag, once a visit ---------- */
  function hideTag() { tag.classList.remove('is-on'); }
  if (!read(sessionStorage, SEEN)) {
    var veil = $('veil'), wait = motion && veil && doc.body.contains(veil) ? 3400 : 1600;
    setTimeout(function () {
      if (open || drag) return;
      tag.classList.add('is-on');
      store(sessionStorage, SEEN, '1');
      setTimeout(hideTag, 6500);
    }, wait);
  }

  // the language switch (main.js) changes <html lang>: re-greet in the new language
  new MutationObserver(function () { if (open && !busy) render(); }).observe(root, { attributes: true, attributeFilter: ['lang'] });

  /* ---------- go ---------- */
  box.hidden = false;
  fl.classList.add('is-drag');                             // first placement without a glide
  settle();
  void fl.offsetWidth;
  fl.classList.remove('is-drag');
  addEventListener('resize', settle);
})();
