/* ============================================================
   help.js — 💡 V20.5: محرّك الشرح (كلامه فى help-tips.js و help-guides.js)
   ============================================================
   1) 💡 وقفة الماوس: تقف على أى زرار أو كارت ثانية ← وظيفته ومثال.
   2) ❓ اشرحلى (F1 • وزرار على التابلت): طبقة شفافة فوق الشاشة بتستقبل
      الدوسة بدل الزرار — فبيتشرح ومايتنفذش أى حاجة.
   3) 👆 ورّينى على الشاشة: بينوّر الزرار الحقيقى خطوة خطوة. بيفتح شاشات
      ويشاور بس — عمره ما بيدوس حفظ ولا بيسجّل.

   الاختيارات لكل شخص على الجهاز ده (localStorage: elm_help_v1) — برّه بيانات
   المعرض، عشان الكاشير مايحتاجش صلاحية والتابلت مابيكتبش فى الدفتر.
   ============================================================ */
'use strict';

const Help = {
  /* ---------- ⚙️ الاختيارات (لكل شخص لوحده) ---------- */
  KEY: 'elm_help_v1',
  DEF: { tips: true, delay: 1000, pos: false, nav: true },
  DELAYS: [[400, 'بسرعة'], [1000, 'ثانية'], [2000, 'ثانيتين']],
  _who: () => 'u' + (typeof Auth !== 'undefined' && Auth.user ? Auth.user.id : '0'),
  _all: () => { try { return JSON.parse(localStorage.getItem(Help.KEY)) || {}; } catch (_) { return {}; } },
  prefs: () => Object.assign({}, Help.DEF, Help._all()[Help._who()] || {}),
  set: (patch) => {
    const a = Help._all(), k = Help._who();
    a[k] = Object.assign({}, a[k] || {}, patch);
    try { localStorage.setItem(Help.KEY, JSON.stringify(a)); } catch (_) {}
    Help.hide(); Help.applyNav();
  },
  setDelay: (ms) => { Help.set({ delay: ms }); Help._repaint(); },
  toggle: (k, on) => { Help.set({ [k]: !!on }); if (typeof UI !== 'undefined') UI.toast(on ? '✅ اتفتح' : '✅ اتقفل', 'success'); },
  _repaint: () => { try { if (document.querySelector('#page-settings.active')) SettingsModule.render(); if (typeof HelpPage !== 'undefined') HelpPage.repaintPrefs(); } catch (_) {} },
  read: (id) => (Help.prefs().read || []).includes(id),
  markRead: (id) => { if (!Help.read(id)) Help.set({ read: (Help.prefs().read || []).concat(id) }); },
  applyNav: () => document.querySelectorAll('.nav-item[data-page="help"]').forEach(n => n.classList.toggle('hlp-off', !Help.prefs().nav)),
  isTouch: () => !!window.__TABLET || (typeof matchMedia === 'function' && matchMedia('(hover: none)').matches),

  /* ---------- 🔎 الزرار ده بيعمل إيه؟ ---------- */
  _txt: (el) => {
    // الزرار الكبير جواه سطر شرح صغير ← ناخد اسمه بس
    const own = [...el.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && /^(SPAN|B|STRONG|I)$/.test(n.tagName))).map(n => n.textContent).join(' ');
    return (own.trim() || el.textContent || '').replace(/\s+/g, ' ').trim();
  },
  /* أول سطر مكتوب على الكارت (اسم العميل من غير رقمه ورصيده) */
  _line: (el) => {
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName) || typeof el.innerText !== 'string') return '';
    const l = el.innerText.split('\n').map(s => s.trim()).filter(Boolean), i = l.findIndex(s => /[\p{L}\p{N}]/u.test(s));
    return i < 0 ? '' : (i ? l[0] + ' ' : '') + l[i];
  },
  _calls: (code) => {
    // 'Module.fn:اختيار' الأدق الأول • '#' = بتنادى بحاجة موجودة (زى تعديل صنف رقم 5 مش صنف جديد)
    const out = [], re = /\b([A-Z]\w*)\.(\w+)\(\s*(?:'([^']*)'|"([^"]*)"|(\d))?/g; let m;
    while ((m = re.exec(code || ''))) { const k = m[1] + '.' + m[2], a = m[5] != null ? '#' : m[3] != null ? m[3] : m[4]; if (a) out.push(k + ':' + a.split(':')[0]); out.push(k); }
    return out;
  },
  _byCall: (code) => {
    const c = Help._calls(code).filter(k => HelpTips.FN[k]);
    const k = c.find(x => !/^UI\.confirm|\.close$/.test(x)) || c[0];   // «يقفل النافذة ويعمل كذا» ← الشرح للى بيتعمل
    return k ? HelpTips.FN[k] : null;
  },
  _card: (t) => { const k = Object.keys(HelpTips.CARD).find(x => t.startsWith(x)); return k ? HelpTips.CARD[k] : null; },

  /* شرح عنصر واحد (من غير ما نطلع لأبوه) */
  describe: (el) => {
    if (!el || el.nodeType !== 1) return null;
    const T = HelpTips, tag = el.tagName;
    const act = el.matches('button, a, [onclick], .nav-item, input, select, textarea, summary, [role="button"]');
    let tip = null, label = '';
    if (el.matches('.nav-item[data-page]')) tip = T.NAV[el.dataset.page];
    if (!tip && el.classList.contains('set-tile')) { label = el.dataset.t || ''; tip = Help._card(label); }
    if (!tip && el.id) tip = T.ID[el.id];
    if (!tip && el.matches('.toggle-switch, .perm-row')) {
      const row = el.closest('.perm-row'), inp = el.querySelector('input');
      const nm = row && row.querySelector('.perm-name'), ds = row && row.querySelector('.perm-desc');
      const byId = inp && inp.id && T.ID[inp.id];
      tip = byId || (inp ? Help._byCall(inp.getAttribute('onchange')) : null);
      if (nm) {
        label = nm.textContent.trim();
        const d = ds ? ds.textContent.replace(/\s+/g, ' ').trim() : '';
        if (!tip && d) tip = ['', d];
        else if (tip && !tip[0]) tip = ['', tip[1], tip[2], tip[3]];
        if (tip) tip = [label, tip[1], tip[2], tip[3]];
      }
    }
    // 📨 V20.6: «رسالة» و«PDF» بينادوا نفس الدالة ← الشرح من نوع الزرار
    if (!tip && el.classList.contains('sk-b')) tip = T.CLS[['sk-text', 'sk-pdf', 'sk-one'].find(c => el.classList.contains(c))];
    if (!tip) tip = Help._byCall(el.getAttribute('onclick')) || (/^(INPUT|SELECT|TEXTAREA)$/.test(tag) ? Help._byCall(el.getAttribute('onchange')) : null);
    if (!tip) { const c = [...el.classList].reverse().find(x => T.CLS[x]); if (c) tip = T.CLS[c]; }
    const title = (el.getAttribute('title') || el.dataset.hlpT || '').trim();
    const text = /^(INPUT|SELECT|TEXTAREA)$/.test(tag) ? '' : Help._txt(el);
    if (!tip && title.length > 6 && title !== text) tip = ['', title];
    if (!tip && act && text) { const r = T.TEXT.find(x => x[0].test(text)); if (r) tip = r[1]; }
    if (!tip) return act && !/^(INPUT|SELECT|TEXTAREA)$/.test(tag) ? { el, none: true, title: text } : null;
    // العنوان: المكتوب فى الشرح، وإلا المكتوب على الزرار
    const name = [...(tip[0] || label || Help._line(el) || text || title)];
    return { el, title: name.length > 46 ? name.slice(0, 44).join('') + '…' : name.join(''), desc: tip[1], ex: tip[2] || '', guide: tip[3] || '' };
  },
  /* من النقطة اللى الماوس عليها ← أقرب حاجة ليها شرح */
  resolve: (node) => {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    if (!el || el.closest('#hlpTip, #hlpSpot, #hlpAskBar')) return null;
    for (let i = 0; el && el !== document.body && i < 9; i++, el = el.parentElement) {
      const d = Help.describe(el);
      if (d) return d;       // زرار من غير شرح بيوقف هنا — مانشرحش اللى حواليه بالغلط
      if (el.matches('.page, .modal-overlay')) return null;
    }
    return null;
  },
  /* 🧾 شاشة البيع نفسها (الكاشير) — ليها مفتاح لوحدها */
  inPos: (el) => !!(el && el.closest && el.closest('.pos-v5, #posFull')),

  /* ---------- 💬 الفقاعة ---------- */
  _html: (d, foot) => {
    const g = d.guide && HelpGuides.get(d.guide);
    return `<div class="hlp-h">${UI.esc(d.title)}</div><div class="hlp-d">${d.desc}</div>
      ${d.ex ? `<div class="hlp-ex"><b>مثال:</b> ${d.ex}</div>` : ''}
      ${g && HelpGuides.allowed(g) ? `<div class="hlp-f"><button type="button" class="hlp-more">📖 الشرح كامل</button>${foot || ''}</div>` : foot ? `<div class="hlp-f">${foot}</div>` : ''}`;
  },
  show: (d, opt) => {
    Help.hide();
    if (!d || !d.el.isConnected) return;
    const t = document.createElement('div');
    t.id = 'hlpTip'; t.setAttribute('role', 'tooltip');
    t.innerHTML = Help._html(d, opt && opt.foot) + '<i class="hlp-ar"></i>';
    document.body.appendChild(t);
    Help._place(t, d.el);
    const more = t.querySelector('.hlp-more');
    if (more) { t.classList.add('live'); more.onclick = () => { Help.hide(); Help.askOff(); HelpPage.peek(d.guide); }; }
    Help._shown = d.el;
  },
  _place: (t, el) => {
    const r = el.getBoundingClientRect(), W = innerWidth, H = innerHeight, w = t.offsetWidth, h = t.offsetHeight, ar = t.querySelector('.hlp-ar');
    const clamp = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
    // القايمة الجانبية ← الشرح جنبها مش فوق اللى تحتها
    if (el.closest('.sidebar') && r.left - w - 16 > 4) {
      const top = clamp(r.top + r.height / 2 - 40, 8, H - h - 8);
      t.style.left = (r.left - w - 14) + 'px'; t.style.top = top + 'px';
      t.dataset.side = 'side'; ar.style.top = clamp(r.top + r.height / 2 - top - 8, 12, h - 28) + 'px';
      return;
    }
    const below = r.bottom + h + 18 <= H, above = r.top - h - 14 >= 4;
    const left = clamp(r.left + r.width / 2 - w / 2, 8, W - w - 8);
    t.style.left = left + 'px';
    t.style.top = (below ? r.bottom + 12 : above ? r.top - h - 12 : clamp(H - h - 8, 8, H - h - 8)) + 'px';
    t.dataset.side = below ? 'below' : above ? 'above' : 'free';
    ar.style.left = clamp(r.left + r.width / 2 - left - 8, 16, w - 32) + 'px';
  },
  hide: () => { clearTimeout(Help._t); clearTimeout(Help._ht); document.getElementById('hlpTip')?.remove(); Help._shown = null; },

  /* ---------- 🖱️ وقفة الماوس ---------- */
  _t: null, _ht: null, _shown: null, _cur: null, _mute: null, _titled: null,
  _noTitle: (el) => {   // الشرح الأصفر الصغير بتاع ويندوز مايطلعش فوق شرحنا
    Help._backTitle();
    if (el && el.getAttribute('title')) { el.dataset.hlpT = el.getAttribute('title'); el.removeAttribute('title'); Help._titled = el; }
  },
  _backTitle: () => {
    const el = Help._titled; Help._titled = null;
    if (el && el.dataset.hlpT) { if (!el.hasAttribute('title')) el.setAttribute('title', el.dataset.hlpT); delete el.dataset.hlpT; }
  },
  _over: (e) => {
    if (e.pointerType === 'touch' || Help._ask || Help._tour) return;
    const node = e.target;
    if (node && node.closest && node.closest('#hlpTip')) { clearTimeout(Help._ht); return; }   // دخل على الشرح نفسه يدوس «الشرح كامل»
    const p = Help.prefs();
    const d = p.tips && !e.buttons && typeof Auth !== 'undefined' && Auth.user ? Help.resolve(node) : null;
    const el = d && !d.none && !d.el.matches('.calc-k, .wn-nav') && (p.pos || !Help.inPos(d.el)) ? d.el : null;
    if (el && el === Help._cur) { clearTimeout(Help._ht); return; }
    Help._cur = el; clearTimeout(Help._t); Help._backTitle();
    if (el !== Help._mute) Help._mute = null;
    if (Help._shown) { clearTimeout(Help._ht); Help._ht = setTimeout(Help.hide, 220); }
    if (!el || el === Help._mute) return;
    if (el === Help._shown) { clearTimeout(Help._ht); return; }
    Help._noTitle(el);
    Help._t = setTimeout(() => { if (Help._cur === el && el.isConnected) Help.show(d); }, p.delay);
  },
  /* داس أو كتب أو حرّك الشاشة = مشغول ← الشرح يستخبى ومايرجعش لنفس الزرار */
  _busy: (e) => {
    if (e.target && e.target.closest && e.target.closest('#hlpTip')) return;
    if (e.type === 'pointerdown') Help._mute = Help._cur;
    if (Help._shown || Help._t) Help.hide();
  },

  /* ---------- ❓ اشرحلى: دوس على أى زرار ومايتنفذش ---------- */
  _ask: false,
  toggleAsk: () => (Help._ask ? Help.askOff() : Help.askOn()),
  askOn: () => {
    if (Help._ask || (typeof Auth !== 'undefined' && !Auth.user)) return;
    Help.hide(); Help.tourEnd(); Help._ask = true;
    try { document.activeElement && document.activeElement.blur(); } catch (_) {}
    const o = document.createElement('div'); o.id = 'hlpAsk';
    const b = document.createElement('div'); b.id = 'hlpAskBar';
    b.innerHTML = '<span>❓ دوس على أى زرار أشرحهولك، ومش هيتنفذ حاجة</span><span class="hlp-bb"><button type="button" class="hlp-all">📚 كل الشرح</button><button type="button" class="hlp-done">خلصت</button></span>';
    document.body.append(o, b);
    b.querySelector('.hlp-done').onclick = Help.askOff;
    const all = b.querySelector('.hlp-all');
    if (HelpPage._otherWin()) all.remove();   // فيه نافذة شغل مفتوحة ← مانسيبهاش
    else all.onclick = () => { Help.askOff(); HelpPage.goto(''); };
    let y = 0, x = 0, moved = false, sc = null;
    o.addEventListener('pointerdown', (e) => { y = e.clientY; x = e.clientX; moved = false; sc = Help._scroller(Help._under(o, x, y)); try { o.setPointerCapture(e.pointerId); } catch (_) {} });
    o.addEventListener('pointermove', (e) => {
      if (!e.buttons) return;
      if (!moved && Math.hypot(e.clientX - x, e.clientY - y) < 9) return;
      moved = true; Help.hide(); Help._ring(null);
      if (sc) sc.scrollBy(0, y - e.clientY); y = e.clientY;
    });
    o.addEventListener('wheel', (e) => { Help.hide(); Help._ring(null); const s = Help._scroller(Help._under(o, e.clientX, e.clientY)); if (s) s.scrollBy(0, e.deltaY); }, { passive: true });
    o.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (!moved) Help.askAt(e.clientX, e.clientY); });
  },
  _under: (o, x, y) => { o.style.pointerEvents = 'none'; const el = document.elementFromPoint(x, y); o.style.pointerEvents = ''; return el; },
  _scroller: (el) => {
    for (; el && el !== document.body; el = el.parentElement) { if (el.scrollHeight > el.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el; }
    return document.scrollingElement;
  },
  askAt: (x, y) => {
    const o = document.getElementById('hlpAsk'); if (!o) return;
    Help.explain(Help._under(o, x, y));
  },
  explain: (node) => {
    let d = Help.resolve(node);
    const inp = !d && node && node.closest && node.closest('input, select, textarea');
    if (inp) {   // خانة من غير شرح خاص ← اسمها المكتوب جنبها
      const box = inp.parentElement, lb = (box && (box.querySelector('label, .form-label') || {}).textContent) || inp.placeholder || '';
      const nm = lb.replace(/\s+/g, ' ').replace(/\*/g, '').trim();
      if (nm) d = { el: inp, title: nm, desc: inp.tagName === 'SELECT' ? 'تختار من القايمة دى.' : 'خانة تكتب فيها.', ex: '', guide: '' };
    }
    if (!d) { Help.hide(); Help._ring(null); return UI.toast('👆 دوس على زرار أو كارت', 'info'); }
    if (d.none) d = Object.assign({}, d, { title: d.title || 'الزرار ده', desc: 'مالوش شرح مكتوب لسه. اسأل صاحب المعرض أو ابعت لنا صورته.' });
    Help.show(d); Help._ring(d.el);
  },
  _ring: (el) => {
    document.getElementById('hlpRing')?.remove(); if (!el) return;
    const r = el.getBoundingClientRect(), i = document.createElement('div'); i.id = 'hlpRing';
    i.style.cssText = `left:${r.left - 4}px;top:${r.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`;
    document.body.appendChild(i);
  },
  askOff: () => {
    if (!Help._ask) return;
    Help._ask = false; Help.hide(); Help._ring(null);
    document.getElementById('hlpAsk')?.remove(); document.getElementById('hlpAskBar')?.remove();
  },

  /* ---------- 👆 ورّينى على الشاشة ---------- */
  _tour: null,
  showMe: (id) => {
    const g = HelpGuides.get(id); if (!g || !g.tour) return;
    HelpPage.closePeek(); Help.askOff(); Help.hide();
    Help._tour = { g, i: -1, n: 0 };
    Help.step(1);
  },
  step: async (dir) => {
    const T = Help._tour; if (!T) return;
    T.i += dir;
    if (T.i >= T.g.tour.length) return Help.tourEnd();
    if (T.i < 0) T.i = 0;
    const n = ++T.n;
    // رجوع: الخطوة ممكن تكون محتاجة شاشة اتفتحت فى خطوة قبلها ← نعيد آخر فتح
    let k = T.i; if (dir < 0) while (k > 0 && !T.g.tour[k].go) k--;
    const s = T.g.tour[T.i], go = T.g.tour[k].go;
    if (go) { Help._closeTourWin(); try { go(); } catch (e) { console.warn('[Help] tour', e); } }
    let el = null;
    for (let t = 0; t < 20 && !el; t++) {   // الشاشة بتترسم ← نستنى الزرار يظهر (لحد ثانية ونص)
      try { el = s.find(); } catch (_) { el = null; }
      if (!el) await new Promise(r => setTimeout(r, 75));
      if (Help._tour !== T || T.n !== n) return;
    }
    if (el) { try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (_) {} }
    Help._spot(el, s);
  },
  _spot: (el, s) => {
    const T = Help._tour, last = T.i === T.g.tour.length - 1;
    document.getElementById('hlpSpot')?.remove();
    const w = document.createElement('div'); w.id = 'hlpSpot';
    w.innerHTML = `<div class="hlp-hole"></div><div class="hlp-step" id="hlpStep">
      <div class="hlp-k">${UI.esc(T.g.title)} • ${T.i + 1} من ${T.g.tour.length}</div>
      <div class="hlp-h">${UI.esc(s.t)}</div><div class="hlp-d">${s.d}${el ? '' : '<br><small>الزرار ده مش ظاهر على الشاشة دلوقتى.</small>'}</div>
      <div class="hlp-f"><button type="button" class="hlp-next">${last ? 'تمام، هجرّب' : 'التالى ←'}</button>${T.i ? '<button type="button" class="hlp-prev">السابق</button>' : ''}<button type="button" class="hlp-end">${last ? '📚 ارجع للشرح' : 'خلصت'}</button></div>
      <i class="hlp-ar"></i></div>`;
    document.body.appendChild(w);
    w.querySelector('.hlp-next').onclick = () => Help.step(1);
    const pv = w.querySelector('.hlp-prev'); if (pv) pv.onclick = () => Help.step(-1);
    w.querySelector('.hlp-end').onclick = () => { const id = T.g.id; Help.tourEnd(); if (last) HelpPage.goto(id); };
    const hole = w.querySelector('.hlp-hole'), st = w.querySelector('.hlp-step');
    const fit = () => {
      if (!w.isConnected) return;
      let e = el; if (el && !el.isConnected) { try { e = el = s.find(); } catch (_) { e = null; } }
      if (!e) { hole.className = 'hlp-hole none'; st.classList.add('mid'); return; }
      const r = e.getBoundingClientRect(), key = [r.left, r.top, r.width, r.height, innerWidth, innerHeight].join();
      if (key === w._k) return; w._k = key;
      hole.style.cssText = `left:${r.left - 7}px;top:${r.top - 7}px;width:${r.width + 14}px;height:${r.height + 14}px`;
      Help._place(st, { getBoundingClientRect: () => ({ left: r.left - 7, right: r.right + 7, top: r.top - 7, bottom: r.bottom + 7, width: r.width + 14, height: r.height + 14 }), closest: (x) => e.closest(x) });
    };
    fit(); clearInterval(Help._fitT); Help._fitT = setInterval(fit, 200);
  },
  _closeTourWin: () => { document.getElementById('feeModal')?.remove(); },
  tourEnd: () => {
    if (!Help._tour) return;
    Help._tour = null; clearInterval(Help._fitT);
    document.getElementById('hlpSpot')?.remove(); Help._closeTourWin();
  },

  /* ---------- 🚀 ---------- */
  /* من صفحة «الجديد»: يشغّل الشرح ويوريه أول واحد */
  start: () => {
    Help.set({ tips: true, nav: true });
    if (typeof App !== 'undefined') App.renderPage('dashboard');
    setTimeout(() => {
      if (Help.isTouch()) return Help.askOn();
      const el = document.querySelector('#page-dashboard [onclick*="goCollect"]') || document.querySelector('#page-dashboard [onclick*="goNewSale"]') || document.querySelector('.nav-item[data-page="help"]');
      const d = el && Help.describe(el);
      if (d && !d.none) { el.scrollIntoView({ block: 'center' }); Help._cur = el; Help.show(d); }
      UI.toast('💡 الشرح شغال. قف بالماوس ثانية على أى زرار', 'success');
    }, 350);
  },
  _onKey: (e) => {
    if (!Help._ask && !Help._tour) return;
    // الكيبورد مايوصلش للى ورا (Enter على زرار الحفظ مثلاً)
    if (e.target && e.target.closest && e.target.closest('#hlpSpot, #hlpAskBar') && e.key !== 'Escape') return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (e.key === 'Escape' || e.key === 'F1') { Help.askOff(); Help.tourEnd(); }
    else if (Help._tour && (e.key === 'Enter' || e.key === 'ArrowLeft')) Help.step(1);
    else if (Help._tour && e.key === 'ArrowRight') Help.step(-1);
  },
  init: () => {
    if (Help._on) return; Help._on = true;
    window.addEventListener('keydown', Help._onKey, true);
    document.addEventListener('pointerover', Help._over, true);
    document.addEventListener('pointerdown', Help._busy, true);
    document.addEventListener('keydown', Help._busy, true);
    document.addEventListener('wheel', Help._busy, { capture: true, passive: true });
    document.documentElement.addEventListener('mouseleave', () => { Help._cur = null; Help._backTitle(); if (!Help._ask) Help.hide(); });
    window.addEventListener('blur', () => { if (!Help._ask) Help.hide(); });
  }
};
if (typeof window !== 'undefined') window.Help = Help;
Help.init();
