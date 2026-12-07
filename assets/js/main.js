/* ==========================================================
   Uslub Al-Umran — interactions (no dependencies)
   Signature: architectural line drawings that draft themselves.
   ========================================================== */
(function () {
  'use strict';

  var doc = document, root = doc.documentElement;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var motion = root.classList.contains('motion');
  var finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var vh = innerHeight;
  var clamp = function (v, a, b) { a = a == null ? 0 : a; b = b == null ? 1 : b; return v < a ? a : v > b ? b : v; };
  var ease = function (t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  var isAr = function () { return root.lang === 'ar'; };

  /* ---------- 1. LANGUAGE ---------- */
  var TITLES = {
    ar: doc.title,
    en: 'Uslub Al-Umran Engineering Consultancy | Architecture, building permits, surveying & supervision — Makkah & Jeddah'
  };
  var DESC = {
    ar: $('meta[name="description"]').getAttribute('content'),
    en: 'Uslub Al-Umran Engineering Consultancy in Makkah and Jeddah:architectural and facade design, interior design, urban planning, building permits and the Balady platform, land surveying and survey decisions, engineering supervision and engineering arbitration. Licensed by the Saudi Council of Engineers.'
  };
  var textNodes = $$('[data-en]');
  textNodes.forEach(function (el) { if (!el.hasAttribute('data-ar')) el.setAttribute('data-ar', el.innerHTML); });
  var attrNodes = [];
  $$('*').forEach(function (el) {
    for (var i = 0; i < el.attributes.length; i++) {
      var n = el.attributes[i].name;
      if (n.indexOf('data-en-') === 0 && n !== 'data-en-msg') {
        var attr = n.slice(8);
        attrNodes.push([el, attr]);
        if (!el.hasAttribute('data-ar-' + attr)) el.setAttribute('data-ar-' + attr, el.getAttribute(attr) || '');
      }
    }
  });
  var langHooks = [];
  function applyLang(lang, persist) {
    var ar = lang === 'ar';
    root.lang = ar ? 'ar' : 'en';
    root.dir = ar ? 'rtl' : 'ltr';
    textNodes.forEach(function (el) { el.innerHTML = el.getAttribute(ar ? 'data-ar' : 'data-en'); });
    attrNodes.forEach(function (p) { p[0].setAttribute(p[1], p[0].getAttribute((ar ? 'data-ar-' : 'data-en-') + p[1])); });
    doc.title = TITLES[lang];
    $('meta[name="description"]').setAttribute('content', DESC[lang]);
    if (persist) { try { localStorage.setItem('uslub-lang', lang); } catch (e) {} }
    langHooks.forEach(function (f) { f(); });
  }
  $('#langBtn').addEventListener('click', function () { applyLang(isAr() ? 'en' : 'ar', true); });

  /* ---------- 2. WORD SPLIT (by word only — Arabic letters stay joined) ---------- */
  function wrapWords(el) {
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/), frag = doc.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(doc.createTextNode(p)); return; }
            var w = doc.createElement('span'), s = doc.createElement('span');
            w.className = 'w'; s.textContent = p; s.style.setProperty('--i', i++);
            w.appendChild(s); frag.appendChild(w);
          });
          n.parentNode.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== 'BR') { walk(n); }
      });
    })(el);
  }
  var splits = $$('.split');
  function splitAll() { splits.forEach(wrapWords); }
  splitAll();
  langHooks.push(splitAll);

  /* ---------- 3. LINE-DRAWING ENGINE ---------- */
  var GEOM = 'path,line,rect,circle,polyline,polygon,ellipse';
  function prep(svg) {
    if (svg._lines) return svg;
    var list = [];
    $$(GEOM, svg).forEach(function (el) {
      if (el.closest('.gd,.fl,.tx,defs,clipPath')) return;
      var L = 0;
      try { L = el.getTotalLength(); } catch (e) { L = 0; }
      if (!L || !isFinite(L)) return;
      L = Math.ceil(L) + 2;
      el.classList.add('ln'); el.style.setProperty('--len', L);
      list.push({ el: el, len: L });
    });
    $$('.tx-draw', svg).forEach(function (el) {
      el.classList.add('ln'); el.style.setProperty('--len', 2400);
      list.push({ el: el, len: 2400 });
    });
    svg._lines = list; svg._gd = $$('.gd', svg); svg._fl = $$('.fl', svg); svg._tx = $$('.tx', svg);
    return svg;
  }
  function timeDraw(svg, delay) {
    prep(svg);
    var list = svg._lines, n = list.length || 1, total = parseFloat(svg.getAttribute('data-total')) || 1.6;
    list.forEach(function (o, i) {
      var dur = clamp(Math.sqrt(o.len) / 16, .45, 1.5);
      o.el.style.setProperty('--dl', (delay + (i / n) * total).toFixed(3) + 's');
      o.el.style.setProperty('--dur', dur.toFixed(2) + 's');
    });
    svg._gd.forEach(function (g) { g.style.setProperty('--dl', delay + 's'); });
    svg._fl.forEach(function (g) { g.style.setProperty('--dl', (delay + total * .8).toFixed(2) + 's'); });
    svg._tx.forEach(function (g) { g.style.setProperty('--dl', (delay + total * .7).toFixed(2) + 's'); });
  }
  function play(svg, delay) {
    if (!motion) return;
    timeDraw(svg, delay || 0);
    svg.classList.remove('is-drawn');
    void svg.getBoundingClientRect();
    svg.classList.add('is-drawn');
  }
  // scroll-scrubbed drawings
  var scrubbers = [];
  function scrub(svg) {
    var r = svg.getBoundingClientRect();
    var p = clamp((vh * .95 - r.top) / (r.height * .8 + vh * .3));
    if (svg._p != null && Math.abs(svg._p - p) < .002) return;
    svg._p = p;
    var list = svg._lines, n = list.length || 1, w = .3;
    for (var i = 0; i < list.length; i++) {
      var s = (i / n) * (1 - w), t = clamp((p - s) / w);
      list[i].el.style.strokeDashoffset = (list[i].len * (1 - ease(t))).toFixed(1);
    }
    svg._gd.forEach(function (g) { g.style.opacity = clamp(p * 4).toFixed(3); });
    svg._fl.forEach(function (g) { g.style.opacity = clamp((p - .72) / .22).toFixed(3); });
    svg._tx.forEach(function (g) { g.style.opacity = clamp((p - .62) / .25).toFixed(3); });
  }
  if (motion) {
    $$('svg[data-draw]').forEach(function (svg) {
      prep(svg);   // measure now, so every line starts undrawn
      if (svg.getAttribute('data-draw') === 'scroll') scrubbers.push(svg);
    });
  }

  /* ---------- 4. REVEAL ON SCROLL ---------- */
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var t = e.target;
      t.classList.add('in');
      io.unobserve(t);
      if (t.classList.contains('tblock')) scrambleAll();
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: .01 });
  var hero = $('.hero');
  function observeAll() {
    $$('.rv, .split, .dimline').forEach(function (el) { if (!hero.contains(el)) io.observe(el); });
  }

  /* ---------- 5. VEIL + HERO ENTRANCE ---------- */
  var veil = $('#veil'), heroSvg = $('#heroSvg');
  var started = false;
  function startHero() {
    if (started) return; started = true;
    $$('.rv, .split', hero).forEach(function (el) { el.classList.add('in'); });
    play(heroSvg, .15);
    observeAll();
  }
  var seen = false;
  try { seen = sessionStorage.getItem('uslub-veil') === '1'; } catch (e) {}
  if (!veil || !motion || seen) {
    if (veil) veil.remove();
    startHero();
  } else {
    requestAnimationFrame(function () { veil.classList.add('on'); });
    var lifted = false;
    var lift = function () {
      if (lifted) return; lifted = true;
      try { sessionStorage.setItem('uslub-veil', '1'); } catch (e) {}
      veil.classList.add('gone');
      setTimeout(startHero, 320);
      setTimeout(function () { veil.remove(); }, 1250);
    };
    var minShow = new Promise(function (r) { setTimeout(r, 2050); });
    var loaded = new Promise(function (r) { if (doc.readyState === 'complete') r(); else addEventListener('load', r); });
    Promise.all([minShow, loaded]).then(lift);
    setTimeout(lift, 4200); // failsafe on slow networks
  }

  /* ---------- 6. NAV, MENU, RAIL ---------- */
  var nav = $('#nav'), burger = $('#burger'), menu = $('#menu'), main = $('#main');
  var lastY = scrollY, menuOpen = false;
  function setMenu(open) {
    menuOpen = open;
    menu.classList.toggle('is-open', open);
    menu.setAttribute('aria-hidden', open ? 'false' : 'true');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    root.classList.toggle('lock', open);
    $$('a', menu).forEach(function (a) { a.tabIndex = open ? 0 : -1; });
    if (main) { if (open) main.setAttribute('inert', ''); else main.removeAttribute('inert'); }
    if (open) { nav.classList.remove('is-hidden'); setTimeout(function () { var f = $('a', menu); if (f) f.focus(); }, 350); }
  }
  burger.addEventListener('click', function () { setMenu(!menuOpen); });
  $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && menuOpen) { setMenu(false); burger.focus(); } });
  addEventListener('resize', function () { if (menuOpen && innerWidth > 1180) setMenu(false); });

  var sections = $$('main section[id]');
  var navAnchors = $$('.nav__links a');
  var railFill = $('#railFill'), dock = $('#dock');
  function navOnScroll(y) {
    nav.classList.toggle('is-solid', y > 30);
    if (!menuOpen) nav.classList.toggle('is-hidden', y > lastY + 2 && y > vh * .9);
    if (y < lastY - 2) nav.classList.remove('is-hidden');
    lastY = y;
    var cur = '';
    sections.forEach(function (s) { if (s.getBoundingClientRect().top < vh * .42) cur = s.id; });
    navAnchors.forEach(function (a) { a.classList.toggle('is-cur', a.getAttribute('href') === '#' + cur); });
    var max = doc.documentElement.scrollHeight - vh;
    railFill.style.setProperty('--p', max > 0 ? clamp(y / max).toFixed(4) : 0);
    if (dock) dock.classList.toggle('is-on', y > vh * .55);
  }

  /* ---------- 7. HERO: drafting crosshair + depth ---------- */
  var cross = $('.hero__cross'), hx = $('.hx'), hy = $('.hy'), hc = $('.hc');
  var heroDraw = $('.hero__draw'), heroGrid = $('.hero__grid');
  if (finePointer && cross) {
    var cx = 0, cy = 0, cPending = false;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect(); cx = e.clientX - r.left; cy = e.clientY - r.top;
      hero.classList.add('is-cross');
      if (cPending) return; cPending = true;
      requestAnimationFrame(function () {
        cPending = false;
        hx.style.transform = 'translateY(' + cy + 'px)';
        hy.style.transform = 'translateX(' + cx + 'px)';
        var lx = cx + 14, ly = cy + 14;
        if (lx > hero.clientWidth - 150) lx = cx - 150;
        hc.style.transform = 'translate(' + lx + 'px,' + ly + 'px)';
        hc.textContent = 'X ' + ('000' + Math.round(cx)).slice(-4) + '  ·  Y ' + ('000' + Math.round(cy)).slice(-4);
      });
    });
    hero.addEventListener('pointerleave', function () { hero.classList.remove('is-cross'); });
  }
  function heroDepth(y) {
    if (!motion || y > vh * 1.2) return;
    heroDraw.style.transform = 'translate3d(0,' + (y * -.06).toFixed(1) + 'px,0)';
    heroGrid.style.transform = 'translate3d(0,' + (y * .18).toFixed(1) + 'px,0)';
  }

  /* ---------- 8. CREDENTIAL NUMBERS: settle digit by digit, click to copy ---------- */
  var scrambled = false;
  function scrambleAll() {
    if (scrambled || !motion) return; scrambled = true;
    $$('.num__v').forEach(function (el, k) {
      var real = el.textContent, t0 = performance.now() + k * 140, n = real.length;
      (function step(now) {
        var t = now - t0, out = '', done = true;
        for (var i = 0; i < n; i++) {
          var lock = 180 + i * 55;
          if (t >= lock) out += real[i];
          else { done = false; out += t < 0 ? '0' : String(Math.floor(Math.random() * 10)); }
        }
        el.textContent = out;
        if (!done) requestAnimationFrame(step); else el.textContent = real;
      })(performance.now());
    });
  }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (res, rej) {
      var ta = doc.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      doc.body.appendChild(ta); ta.select();
      try { doc.execCommand('copy') ? res() : rej(); } catch (e) { rej(e); }
      ta.remove();
    });
  }
  $$('.num').forEach(function (b) {
    var tip = $('.num__tip', b), timer;
    b.addEventListener('click', function () {
      copyText(b.getAttribute('data-copy')).then(function () {
        tip.textContent = isAr() ? 'تم النسخ ✓' : 'Copied ✓';
        b.classList.add('is-copied');
        clearTimeout(timer);
        timer = setTimeout(function () { b.classList.remove('is-copied'); tip.textContent = isAr() ? 'نسخ' : 'Copy'; }, 1800);
      }, function () {});
    });
  });

  /* ---------- 9. SERVICES: drawing index + sheet dialog ---------- */
  var rows = $$('.svc__row'), arts = $$('[data-svc-art]'), order = rows.map(function (r) { return r.getAttribute('data-svc'); });
  var capCode = $('#svcCapCode'), capName = $('#svcCapName'), capNo = $('#svcCapNo');
  var activeSvc = null;
  function showArt(key) {
    if (key === activeSvc) return;
    activeSvc = key;
    var idx = order.indexOf(key), row = rows[idx];
    rows.forEach(function (r) { r.classList.toggle('is-on', r === row); });
    arts.forEach(function (a) {
      var on = a.getAttribute('data-svc-art') === key;
      a.classList.toggle('is-on', on);
      if (on) play(a, .05);
    });
    capCode.textContent = $('.svc__code', row).textContent;
    capName.textContent = $('.svc__name', row).textContent;
    capNo.textContent = ('0' + (idx + 1)).slice(-2);
  }
  rows.forEach(function (r) {
    var k = r.getAttribute('data-svc');
    r.addEventListener('mouseenter', function () { showArt(k); });
    r.addEventListener('focus', function () { showArt(k); });
    r.addEventListener('click', function () { openSheet(k, r); });
  });
  langHooks.push(function () { var k = activeSvc; activeSvc = null; if (k) { showArt(k); } });
  // draw the first sheet when the index comes into view
  var stage = $('.svc__stage');
  if (stage) {
    new IntersectionObserver(function (en, obs) {
      if (en[0].isIntersecting) { showArt(activeSvc || order[0]); obs.disconnect(); }
    }, { threshold: .3 }).observe(stage);
  }

  var sheet = $('#sheet'), sheetArt = $('#sheetArt'), sheetContent = $('#sheetContent');
  var svPos = $('#svPos'), sheetCode = $('#sheetCode');
  var current = null, opener = null;
  var supportsDialog = typeof sheet.showModal === 'function';
  function renderSheet(key) {
    current = key;
    var idx = order.indexOf(key);
    $$('.sv', sheet).forEach(function (a) {
      var on = a.getAttribute('data-sv') === key;
      a.hidden = !on;
      a.classList.toggle('is-in', on);
      if (on) sheet.setAttribute('aria-labelledby', $('.sv__title', a).id);
    });
    var src = $('[data-svc-art="' + key + '"]');
    sheetArt.innerHTML = '';
    if (src) {
      var clone = src.cloneNode(true);
      clone.removeAttribute('data-svc-art');
      clone.classList.remove('is-on', 'is-drawn');
      // keep clip-path ids unique inside the clone
      $$('clipPath', clone).forEach(function (cp) {
        var old = cp.id, neu = old + '-s';
        cp.id = neu;
        $$('[clip-path="url(#' + old + ')"]', clone).forEach(function (g) { g.setAttribute('clip-path', 'url(#' + neu + ')'); });
      });
      $$('.ln', clone).forEach(function (el) { el.classList.remove('ln'); el.removeAttribute('style'); });
      $$('.gd,.fl,.tx', clone).forEach(function (el) { el.removeAttribute('style'); });
      sheetArt.appendChild(clone);
      if (motion) { prep(clone); play(clone, .15); }
    }
    svPos.textContent = ('0' + (idx + 1)).slice(-2) + ' / ' + ('0' + order.length).slice(-2);
    sheetCode.textContent = $('.sv__code', $('.sv[data-sv="' + key + '"]')).textContent;
    sheetContent.scrollTop = 0;
    try { history.replaceState(null, '', '#svc-' + key); } catch (e) {}
  }
  function openSheet(key, from) {
    opener = from || null;
    renderSheet(key);
    if (supportsDialog) { if (!sheet.open) sheet.showModal(); } else { sheet.setAttribute('open', ''); }
    root.classList.add('lock');
    setTimeout(function () { sheetContent.focus({ preventScroll: true }); }, 60);
  }
  function closeSheet() {
    if (supportsDialog) { if (sheet.open) sheet.close(); } else { sheet.removeAttribute('open'); onClosed(); }
  }
  function onClosed() {
    root.classList.remove('lock');
    try { history.replaceState(null, '', '#services'); } catch (e) {}
    if (opener) opener.focus({ preventScroll: true });
  }
  sheet.addEventListener('close', onClosed);
  $('#sheetClose').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) { if (e.target === sheet) closeSheet(); });
  function step(d) { var i = order.indexOf(current); renderSheet(order[(i + d + order.length) % order.length]); }
  $('#svPrev').addEventListener('click', function () { step(-1); });
  $('#svNext').addEventListener('click', function () { step(1); });
  sheet.addEventListener('keydown', function (e) {
    if (e.target.closest('input,textarea,select')) return;
    if (e.key === 'ArrowLeft') step(isAr() ? 1 : -1);
    if (e.key === 'ArrowRight') step(isAr() ? -1 : 1);
  });
  langHooks.push(function () { if (current && (sheet.open || sheet.hasAttribute('open'))) { var k = current; renderSheet(k); } });

  // "Request this service" → preselect it in the form
  var svcSelect = $('#f-svc');
  $$('[data-pick]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      svcSelect.value = a.getAttribute('data-pick');
      opener = null;
      closeSheet();
      var target = $('#contact');
      setTimeout(function () {
        target.scrollIntoView({ behavior: motion ? 'smooth' : 'auto', block: 'start' });
        setTimeout(function () { $('#f-name').focus({ preventScroll: true }); }, motion ? 700 : 0);
      }, 80);
    });
  });
  // deep links: #svc-arch …
  function svcFromHash() {
    var m = location.hash.match(/^#svc-([a-z]+)$/);
    return m && order.indexOf(m[1]) > -1 ? m[1] : null;
  }
  function openFromHash(delay) {
    var key = svcFromHash();
    if (!key) return;
    setTimeout(function () { $('#services').scrollIntoView(); openSheet(key, rows[order.indexOf(key)]); }, delay);
  }
  openFromHash(motion && veil && doc.body.contains(veil) ? 2300 : 120);
  window.addEventListener('hashchange', function () { openFromHash(0); });   // replaceState never fires this, so no loop

  /* ---------- 10. APPROACH line ---------- */
  var steps = $('#steps'), stepsFill = $('#stepsFill'), stepEls = $$('.step');
  function stepsOnScroll() {
    if (!steps) return;
    var r = steps.getBoundingClientRect();
    var p = clamp((vh * .78 - r.top) / (r.height * .9));
    if (!motion) p = 1;
    stepsFill.style.setProperty('--p', p.toFixed(4));
    var vertical = innerWidth <= 760;
    stepEls.forEach(function (s, i) {
      var at = vertical ? (s.offsetTop + 10) / steps.offsetHeight : i / stepEls.length;
      s.classList.toggle('on', p >= at - .001 + (vertical ? 0 : .02));
    });
  }

  /* ---------- 11. IN THEIR WORDS: the logo's lines sweep in ---------- */
  var words = $('#words'), wcs = $$('#wordsLines .wc');
  if (motion) wcs.forEach(function (rect) { rect.setAttribute('width', '0'); });
  function wordsOnScroll() {
    if (!words || !wcs.length) return;
    var r = words.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var p = motion ? clamp((vh - r.top) / (r.height + vh * .2)) : 1;
    wcs.forEach(function (rect, i) {
      var t = clamp((p - i * .08) / .62);
      rect.setAttribute('width', (1400 * ease(t)).toFixed(1));
    });
  }

  /* ---------- 12. OFFICES: open/closed in Saudi time, maps ---------- */
  var DAYS = {
    ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
  };
  function fmtTime(min) {
    var h = Math.floor(min / 60), mm = ('0' + (min % 60)).slice(-2), ar = isAr();
    var h12 = ((h + 11) % 12) + 1, pm = h >= 12;
    return h12 + ':' + mm + ' ' + (ar ? (pm ? 'م' : 'ص') : (pm ? 'PM' : 'AM'));
  }
  function riyadhNow() {
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Riyadh', weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date());
      var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
      var d = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday);
      return { day: d, min: (parseInt(o.hour, 10) % 24) * 60 + parseInt(o.minute, 10) };
    } catch (e) { return null; }
  }
  function updateStatus() {
    var now = riyadhNow(); if (!now) return;
    $$('[data-hours]').forEach(function (card) {
      var hours = JSON.parse(card.getAttribute('data-hours')), el = $('.status', card), ar = isAr();
      var today = hours[now.day];
      var txt, open = false;
      if (today && now.min >= today[0] && now.min < today[1]) {
        open = true;
        txt = ar ? 'مفتوح الآن · يغلق ' + fmtTime(today[1]) : 'Open now · closes ' + fmtTime(today[1]);
      } else {
        for (var k = 0; k < 8; k++) {
          var d = (now.day + k) % 7, h = hours[d];
          if (!h) continue;
          if (k === 0 && now.min >= h[0]) continue;
          var when = k === 0 ? (ar ? 'اليوم' : 'today') : k === 1 ? (ar ? 'غدًا' : 'tomorrow') : DAYS[ar ? 'ar' : 'en'][d];
          txt = ar ? 'مغلق الآن · يفتح ' + when + ' ' + fmtTime(h[0]) : 'Closed · opens ' + when + ' ' + fmtTime(h[0]);
          break;
        }
      }
      el.textContent = txt || '';
      el.classList.toggle('is-open', open);
    });
  }
  updateStatus();
  setInterval(updateStatus, 60000);
  langHooks.push(updateStatus);

  $$('.br__map').forEach(function (box) {
    var btn = $('.br__unlock', box), frame = $('iframe', box);
    btn.addEventListener('click', function () { box.classList.add('is-live'); frame.tabIndex = 0; frame.focus(); });
  });
  langHooks.push(function () {
    $$('.br__map iframe').forEach(function (f) {
      var q = f.getAttribute('data-q');
      f.src = 'https://maps.google.com/maps?q=' + q + '&z=16&hl=' + (isAr() ? 'ar' : 'en') + '&output=embed';
    });
  });

  /* ---------- 13. CONTACT FORM → mailto ---------- */
  var form = $('#form'), note = $('#formNote');
  var SVC_NAMES = {};
  function fieldErr(input, msgOn) {
    var field = input.closest('.field'), err = $('.field__err', field);
    field.classList.toggle('is-err', !!msgOn);
    input.setAttribute('aria-invalid', msgOn ? 'true' : 'false');
    err.textContent = msgOn ? err.getAttribute(isAr() ? 'data-ar-msg' : 'data-en-msg') : '';
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('#f-name'), phone = $('#f-phone'), email = $('#f-email');
    var okName = name.value.trim().length >= 2;
    var okPhone = /^[+\d][\d\s-]{7,}$/.test(phone.value.trim());
    var okEmail = !email.value.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim());
    fieldErr(name, !okName); fieldErr(phone, !okPhone); fieldErr(email, !okEmail);
    if (!okName) { name.focus(); return; }
    if (!okPhone) { phone.focus(); return; }
    if (!okEmail) { email.focus(); return; }
    var ar = isAr(), sel = svcSelect.options[svcSelect.selectedIndex];
    var svc = svcSelect.value ? sel.textContent.trim() : (ar ? 'غير محددة' : 'Not specified');
    var office = $('input[name="office"]:checked', form);
    var place = office ? $('span', office.parentNode).textContent.trim() : (ar ? 'غير محدد' : 'Not specified');
    var msg = $('#f-msg').value.trim();
    var subject = ar ? 'طلب استشارة — ' + svc : 'Consultation request — ' + svc;
    var body = ar
      ? 'الاسم: ' + name.value.trim() + '\nالجوال: ' + phone.value.trim() + (email.value.trim() ? '\nالبريد: ' + email.value.trim() : '') + '\nالخدمة: ' + svc + '\nموقع المشروع: ' + place + (msg ? '\n\nتفاصيل المشروع:\n' + msg : '')
      : 'Name: ' + name.value.trim() + '\nMobile: ' + phone.value.trim() + (email.value.trim() ? '\nEmail: ' + email.value.trim() : '') + '\nService: ' + svc + '\nProject location: ' + place + (msg ? '\n\nProject details:\n' + msg : '');
    location.href = 'mailto:info@uslub-sa.com?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    note.classList.add('is-ok');
    note.textContent = ar
      ? 'تم تجهيز رسالتكم في تطبيق البريد. إن لم يُفتح، يسعدنا تواصلكم عبر info@uslub-sa.com أو على الرقم 059 999 7373.'
      : 'Your message is ready in your email app. If it didn’t open, please write to info@uslub-sa.com or call us on 059 999 7373.';
  });
  $$('#f-name, #f-phone, #f-email').forEach(function (inp) {
    inp.addEventListener('input', function () { if (inp.closest('.field').classList.contains('is-err')) fieldErr(inp, false); });
  });
  langHooks.push(function () {
    note.classList.remove('is-ok');
    $$('.field.is-err input').forEach(function (inp) { fieldErr(inp, true); });
  });

  /* ---------- 14. YEAR ---------- */
  function setYear() { $$('.yr').forEach(function (y) { y.textContent = new Date().getFullYear(); }); }
  setYear(); langHooks.push(setYear);

  /* ---------- 15. SCROLL LOOP ---------- */
  var ticking = false;
  function frame() {
    ticking = false;
    var y = scrollY;
    navOnScroll(y);
    heroDepth(y);
    stepsOnScroll();
    wordsOnScroll();
    for (var i = 0; i < scrubbers.length; i++) {
      var r = scrubbers[i].getBoundingClientRect();
      if (r.bottom > -50 && r.top < vh + 50) scrub(scrubbers[i]);
    }
  }
  function req() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
  addEventListener('scroll', req, { passive: true });
  addEventListener('resize', function () { vh = innerHeight; scrubbers.forEach(function (s) { s._p = null; }); req(); });
  langHooks.push(function () { scrubbers.forEach(function (s) { s._p = null; }); req(); });
  frame();

  /* ---------- apply stored language last, so every hook is registered ---------- */
  if (root.lang === 'en') applyLang('en', false);
})();
