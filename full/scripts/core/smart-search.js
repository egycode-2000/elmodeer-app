/* ============================================================
   smart-search.js — البحث الذكى + الإكمال التلقائى (Autocomplete)
   ============================================================
   قبل كده كل شاشة كان ليها طريقة بحث خاصة بيها: واحدة بتفهم
   "احمد = أحمد" وواحدة لأ، واحدة بتدوّر فى الموبايل وواحدة لأ،
   واتنين كانوا بيستخدموا datalist المتصفح اللى بتختفى لما الشاشة
   تتعاد رسمها — وده اللى كان بيخلّى الاقتراحات "تظهر لحظة وتختفى".

   دلوقتى فى محرّك واحد بيستخدمه البرنامج كله:

   🔤 فهم الإملاء العربى
        أحمد = احمد = إحمد = آحمد      مدرسة = مدرسه
        على = علي       مؤمن = مومن     ٠١٠ = 010
        التشكيل والتطويل (ـــ) بيتشالوا
   🧩 أى كلمة بأى ترتيب     "ناصف محمود" تلاقى "محمود ناصف"
   📞 الأرقام               آخر أرقام التليفون كفاية
   🏆 ترتيب ذكى             اللى بيبدأ بكلامك ← بداية كلمة ← جوه
                             الكلمة — واللى بتختاره كتير بيطلع فوق
   ✍️ إكمال تلقائى          باقى الاسم بيظهر متحدّد جوه الخانة،
                             Tab أو Enter أو End يقبله، وكمّل كتابة
                             عادى لو مش هو
   ⌨️ الأسهم                 ↑↓ تتنقل فى الاقتراحات، Enter تختار،
                             Esc تقفل
   📌 القايمة ثابتة          مش بتختفى طول ما انت فى الخانة، ومحطوطة
                             فوق الشاشة كلها فمش بتتأثر بإعادة الرسم
   ============================================================ */
'use strict';

const SmartSearch = {

  /* ============================================================
     🔤 التطبيع (Normalization)
     ============================================================ */
  // استبدال حرف بحرف (نفس الطول) — بنستخدمه للإكمال التلقائى
  _MAP: {
    'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي',
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
  },
  _DROP: /[ً-ْٰـ]/,   // تشكيل + تطويل

  light: (s) => {
    let o = '';
    for (const ch of String(s || '').toLowerCase()) o += SmartSearch._MAP[ch] || ch;
    return o;
  },

  /* تطبيع كامل + خريطة بترجّع كل حرف لمكانه فى النص الأصلى
     (عشان نلوّن الجزء المطابق فى الاسم الأصلى بدقة) */
  _normMap: (s) => {
    const src = String(s || '');
    let n = '';
    const map = [];
    let lastSpace = true;
    for (let i = 0; i < src.length; i++) {
      let ch = src[i].toLowerCase();
      if (SmartSearch._DROP.test(ch)) continue;
      ch = SmartSearch._MAP[ch] || ch;
      if (/[\s\-_.,/\\()|:;'"،]/.test(ch)) {
        if (lastSpace) continue;
        ch = ' '; lastSpace = true;
      } else lastSpace = false;
      n += ch; map.push(i);
    }
    if (n.endsWith(' ')) { n = n.slice(0, -1); map.pop(); }
    return { n, map };
  },

  norm: (s) => SmartSearch._normMap(s).n,

  digits: (s) => String(s || '').replace(/[٠-٩۰-۹]/g, d => SmartSearch._MAP[d]).replace(/\D/g, ''),

  /* ============================================================
     🏆 score — درجة تطابق الاستعلام مع عنصر
     fields: [الاسم الأساسى, حقول تانية…]  — بيرجع -1 لو مش مطابق
     ============================================================ */
  score: (query, fields, boost) => {
    const q = SmartSearch.norm(query);
    if (!q) return 1 + (boost || 0);

    const nf = (fields || []).map(f => SmartSearch.norm(f));
    const label = nf[0] || '';
    const all = nf.join(' ');
    const compact = all.replace(/ /g, '');
    const digitsAll = (fields || []).map(SmartSearch.digits).join(' ');

    const toks = q.split(' ').filter(Boolean);
    for (const t of toks) {
      if (all.includes(t) || compact.includes(t)) continue;
      // رقم: نقارن بالأرقام بس (01012345678 = 201012345678 = 1012345678)
      if (/^\d+$/.test(t) && t.length >= 3) {
        const tt = t.replace(/^(20|0)/, '');
        if (digitsAll.includes(t) || (tt.length >= 3 && digitsAll.includes(tt))) continue;
      }
      return -1;
    }

    let s;
    const lc = label.replace(/ /g, '');
    if (label === q || lc === q.replace(/ /g, '')) s = 1000;
    else if (label.startsWith(q) || lc.startsWith(q.replace(/ /g, ''))) s = 800;
    else if (label.split(' ').some(w => w.startsWith(toks[0]))) s = 600;
    else if (label.includes(q)) s = 400;
    else if (toks.every(t => label.includes(t))) s = 300;
    else s = 150;                         // اتلقى فى حقل تانى (تليفون، باركود…)

    return s - Math.min(label.length, 60) * 0.5 + (boost || 0);
  },

  matches: (query, fields) => SmartSearch.score(query, fields) >= 0,

  /* 🖍️ تلوين الأجزاء المطابقة جوه النص الأصلى */
  highlight: (text, query) => {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const src = String(text || '');
    const q = SmartSearch.norm(query);
    if (!q) return esc(src);
    const { n, map } = SmartSearch._normMap(src);
    const marks = new Array(src.length).fill(false);
    q.split(' ').filter(t => t.length).forEach(t => {
      let from = 0, idx;
      while ((idx = n.indexOf(t, from)) >= 0) {
        for (let k = idx; k < idx + t.length; k++) if (map[k] != null) marks[map[k]] = true;
        from = idx + t.length;
      }
    });
    let out = '', open = false;
    for (let i = 0; i < src.length; i++) {
      if (marks[i] && !open) { out += '<mark class="ss-hl">'; open = true; }
      if (!marks[i] && open) { out += '</mark>'; open = false; }
      out += esc(src[i]);
    }
    if (open) out += '</mark>';
    return out;
  },

  /* ============================================================
     📈 الأكتر استخداماً — اللى بتختاره كتير بيطلع فوق
     ============================================================ */
  _hits: (kind) => {
    try {
      const S = Core.get();
      if (!S.searchHits) S.searchHits = {};
      if (!S.searchHits[kind]) S.searchHits[kind] = {};
      return S.searchHits[kind];
    } catch (_) { return {}; }
  },
  /* 🕒 آخر اختيارات (لكل نوع) — بتظهر لما تدوس على الخانة وهى فاضية */
  recentOf: (kind) => { try { const S = Core.get(); return ((S.searchRecent || {})[kind]) || []; } catch (_) { return []; } },
  bump: (kind, id) => {
    if (!kind || id == null || id === '') return;
    try {
      const S = Core.get(); if (!S.searchRecent) S.searchRecent = {};
      S.searchRecent[kind] = [String(id)].concat((S.searchRecent[kind] || []).filter(x => x !== String(id))).slice(0, 8);
    } catch (_) {}
    const h = SmartSearch._hits(kind);
    h[id] = Math.min((h[id] || 0) + 1, 9999);
    // نشيل الأقل استخداماً لو الجدول كبر (حد 500 لكل نوع)
    const keys = Object.keys(h);
    if (keys.length > 500) keys.sort((a, b) => h[a] - h[b]).slice(0, keys.length - 500).forEach(k => delete h[k]);
  },
  boostOf: (kind, id) => {
    const n = (SmartSearch._hits(kind)[id]) || 0;
    return n ? Math.min(Math.log2(n + 1) * 40, 200) : 0;
  },

  /* ============================================================
     📚 مصادر جاهزة — العملاء / الموردين / الأصناف
     كل عنصر: { id, label, sub, keys[], badge:{text,color}, kind }
     ============================================================ */
  sources: {
    customers: (opts) => {
      opts = opts || {};
      const S = Core.get();
      const cur = (n) => (typeof UI !== 'undefined' && UI.cur) ? UI.cur(n) : String(n);
      let list = (S.customers || []).filter(c => !c.archived);   // 📦
      if (typeof Privacy !== 'undefined') list = Privacy.filter(list);   // 🔒
      if (opts.excludeSuppliers) list = list.filter(c => c.type !== 'الموردين');
      if (opts.type) list = list.filter(c => c.type === opts.type);
      return list.map(c => {
        let bal = 0;
        try { if (typeof ContactLedger !== 'undefined') bal = ContactLedger.calculateBalance(c.id); } catch (_) {}
        const badge = (typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c)) ? { text: '🔒', color: '#64748b' }
                    : bal > 0.01 ? { text: 'عليه ' + cur(bal), color: '#dc2626' }
                    : bal < -0.01 ? { text: 'له ' + cur(-bal), color: '#16a34a' } : null;
        return {
          kind: 'customer', id: c.id, label: c.name || '',
          sub: [c.phone, c.address].filter(Boolean).join(' • '),
          keys: [c.phone || '', c.address || ''], badge
        };
      });
    },

    suppliers: () => {
      const S = Core.get();
      const cur = (n) => (typeof UI !== 'undefined' && UI.cur) ? UI.cur(n) : String(n);
      return ((typeof Privacy !== 'undefined') ? Privacy.filter(S.customers || []) : (S.customers || [])).filter(c => c.type === 'الموردين' && !c.archived).map(c => {
        let bal = 0;
        try { if (typeof SuppliersLedger !== 'undefined') bal = SuppliersLedger.calculateBalance(c.id); } catch (_) {}
        return {
          kind: 'supplier', id: c.id, label: c.name || '',
          sub: c.phone || '', keys: [c.phone || ''],
          badge: bal > 0.01 ? { text: 'مستحق ' + cur(bal), color: '#b45309' } : null
        };
      });
    },

    inventory: () => {
      const S = Core.get();
      const cur = (n) => (typeof UI !== 'undefined' && UI.cur) ? UI.cur(n) : String(n);
      const qty = (n) => (typeof UI !== 'undefined' && UI.qty) ? UI.qty(n) : String(n);
      return (S.inventory || []).map(i => {
        const hasU = typeof Units !== 'undefined';
        const stockTxt = hasU ? Units.fmtQty(i) : qty(i.qty);
        const minQ = hasU ? Units.minQty(i) : (i.minQty != null ? i.minQty : 5);
        const codes = hasU ? Units.list(i).map(u => u.barcode).filter(Boolean) : [i.barcode || ''];
        return {
          kind: 'item', id: i.id, label: i.name || '',
          sub: [i.barcode ? '🏷️ ' + i.barcode : '', i.openPrice ? '🔓 سعر مفتوح' : 'السعر ' + cur(i.sellPrice || 0) + (hasU ? ' / ' + Units.baseName(i) : '')].filter(Boolean).join(' • '),
          keys: [...codes, i.category || i.cat || ''],
          badge: (i.qty || 0) <= 0 ? { text: 'نفد', color: '#dc2626' }
               : (i.qty <= minQ) ? { text: 'باقى ' + stockTxt, color: '#b45309' }
               : { text: stockTxt, color: '#16a34a' }
        };
      });
    }
  },

  /* ⚡ مصدر بكاش: العناصر بتتبنى مرة واحدة لما تدخل الخانة، مش مع
     كل حرف — حساب رصيد 1000 عميل مع كل ضغطة كان هيبطّأ البرنامج.
     الكاش بيتجدّد تلقائياً كل ما تدخل الخانة من جديد. */
  cached: (build) => {
    let cache = null;
    const fn = () => cache || (cache = build() || []);
    fn.reset = () => { cache = null; };
    return fn;
  },

  /* ترتيب قائمة عناصر حسب الاستعلام */
  rank: (items, query, max) => {
    const out = [];
    for (const it of items || []) {
      const s = SmartSearch.score(query, [it.label, ...(it.keys || [])], SmartSearch.boostOf(it.kind, it.id));
      if (s >= 0) out.push({ it, s });
    }
    out.sort((a, b) => b.s - a.s || String(a.it.label).localeCompare(String(b.it.label), 'ar'));
    return out.slice(0, max || 30).map(x => x.it);
  },

  /* ============================================================
     🪟 attach — يحوّل أى خانة نص لبحث ذكى
     cfg:
       items:     () => [...]           مصدر العناصر
       onPick:    (item, input) => {}   لما يختار
       dropdown:  true                  قايمة اقتراحات (false = إكمال بس)
       autocomplete: true               الإكمال جوه الخانة
       max: 30, showOnFocus: true, emptyText
     ============================================================ */
  attach: (input, cfg) => {
    if (typeof input === 'string') input = document.getElementById(input);
    if (!input) return null;
    cfg = Object.assign({ dropdown: true, autocomplete: true, max: 30, showOnFocus: true, emptyText: 'مفيش نتايج' }, cfg || {});

    // نفس الخانة اتربطت قبل كده؟ نحدّث الإعدادات بس
    if (input._ss) { input._ss.cfg = cfg; return input._ss; }

    // نشيل datalist المتصفح لو موجودة — هى سبب الاختفاء
    if (input.getAttribute('list')) input.removeAttribute('list');
    input.setAttribute('autocomplete', 'off');

    const st = { input, cfg, dd: null, results: [], active: -1, typed: input.value, raf: 0 };
    input._ss = st;

    input.addEventListener('input', (e) => SmartSearch._onInput(st, e));
    input.addEventListener('keydown', (e) => SmartSearch._onKey(st, e));
    input.addEventListener('focus', () => {
      if (st.cfg.items && st.cfg.items.reset) st.cfg.items.reset();
      st.typed = SmartSearch.typed(input);
      if (cfg.dropdown && cfg.showOnFocus) SmartSearch._refresh(st, true);
    });
    input.addEventListener('blur', () => setTimeout(() => {
      if (document.activeElement !== input) SmartSearch._close(st);
    }, 120));
    return st;
  },

  attachById: (id, cfg) => SmartSearch.attach(document.getElementById(id), cfg),

  /* النص اللى المستخدم كتبه فعلاً (من غير جزء الإكمال المتحدّد) */
  typed: (input) => {
    if (!input) return '';
    if (input._ss && input.selectionStart != null && input.selectionEnd === input.value.length
        && input.selectionStart < input.selectionEnd && input._ss.completing) {
      return input.value.slice(0, input.selectionStart);
    }
    return input.value;
  },

  _onInput: (st, e) => {
    const input = st.input;
    st.completing = false;
    st.typed = input.value;
    if (st.silent) return;   // الحدث ده احنا اللى باعتينه بعد اختيار — مانفتحش القايمة تانى

    const results = SmartSearch.rank(st.cfg.items ? st.cfg.items() : [], st.typed, st.cfg.max);
    st.results = results;
    st.active = results.length ? 0 : -1;

    // ✍️ الإكمال التلقائى: بس وانت بتكتب فى الآخر — مش وانت بتمسح
    const inserting = !e || !e.inputType || e.inputType.startsWith('insert');
    const atEnd = input.selectionStart === input.value.length;
    if (st.cfg.autocomplete && inserting && atEnd && !(e && e.isComposing) && st.typed.trim() && results[0]) {
      const label = String(results[0].label || '');
      if (label.length > st.typed.length &&
          SmartSearch.light(label).startsWith(SmartSearch.light(st.typed))) {
        input.value = st.typed + label.slice(st.typed.length);
        try { input.setSelectionRange(st.typed.length, input.value.length); } catch (_) {}
        st.completing = true;
      }
    }

    if (st.cfg.dropdown) SmartSearch._render(st);
    if (st.cfg.onType) st.cfg.onType(st.typed, input);
  },

  /* قبول الإكمال: الخانة بقت فيها الاسم كامل */
  _accept: (st) => {
    if (!st.completing) return false;
    st.completing = false;
    const input = st.input;
    try { input.setSelectionRange(input.value.length, input.value.length); } catch (_) {}
    st.typed = input.value;
    // نبلّغ الشاشة إن النص اتغيّر (عشان الفلتر يتحدّث)
    input.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  },

  _onKey: (st, e) => {
    const k = e.key;
    const open = st.dd && st.dd.style.display !== 'none';

    if (k === 'ArrowDown' || k === 'ArrowUp') {
      if (!st.cfg.dropdown) return;
      e.preventDefault();
      if (!open) { SmartSearch._refresh(st, true); return; }
      const n = st.results.length;
      if (!n) return;
      st.active = (st.active + (k === 'ArrowDown' ? 1 : -1) + n) % n;
      SmartSearch._paintActive(st);
      return;
    }
    if (k === 'Enter') {
      if (open && st.active >= 0 && st.results[st.active]) {
        e.preventDefault();
        SmartSearch._pick(st, st.results[st.active]);
        return;
      }
      if (st.completing) { e.preventDefault(); SmartSearch._accept(st); }
      return;
    }
    if (k === 'Tab' || k === 'End') {
      if (st.completing) { e.preventDefault(); SmartSearch._accept(st); }
      return;
    }
    if (k === 'Escape') {
      if (st.completing) {
        e.preventDefault();
        st.input.value = st.typed; st.completing = false;
        return;
      }
      if (open) { e.preventDefault(); SmartSearch._close(st); }
      return;
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      // تحريك المؤشر بيقبل الإكمال (زى المتصفحات)
      if (st.completing) setTimeout(() => SmartSearch._accept(st), 0);
    }
  },

  _pick: (st, item) => {
    const input = st.input;
    st.completing = false;
    input.value = item.label;
    st.typed = item.label;
    SmartSearch.bump(item.kind, item.id);
    SmartSearch._close(st);
    if (st.cfg.onPick) st.cfg.onPick(item, input);
    else {
      st.silent = true;
      try { input.dispatchEvent(new Event('input', { bubbles: true })); } finally { st.silent = false; }
    }
  },

  _refresh: (st, show) => {
    const items = st.cfg.items ? st.cfg.items() : [];
    const typed = SmartSearch.typed(st.input);
    if (!String(typed || '').trim() && st.cfg.recentOnEmpty !== false) {
      // 🕒 الخانة فاضية ← آخر اختياراتك بس — الاقتراحات كلها لما تبدأ تكتب
      const kinds = [...new Set(items.map(it => it.kind).filter(Boolean))];
      const rec = [];
      kinds.forEach(k => SmartSearch.recentOf(k).forEach(id => { const it = items.find(x => x.kind === k && String(x.id) === id); if (it && !rec.includes(it)) rec.push(it); }));
      st.results = rec.slice(0, 6); st._recent = true;
      st.active = st.results.length ? 0 : -1;
      if (show) SmartSearch._render(st);
      return;
    }
    st._recent = false;
    st.results = SmartSearch.rank(items, typed, st.cfg.max);
    st.active = st.results.length ? 0 : -1;
    if (show) SmartSearch._render(st);
  },

  /* ---------- رسم القايمة ---------- */
  _ensureDD: (st) => {
    if (st.dd && st.dd.isConnected) return st.dd;
    const dd = document.createElement('div');
    dd.className = 'ss-dd';
    dd.setAttribute('role', 'listbox');
    // mousedown بيمنع الخانة تفقد التركيز قبل ما الاختيار يتسجّل
    dd.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const row = e.target.closest('.ss-opt');
      if (!row) return;
      const it = st.results[+row.dataset.i];
      if (it) SmartSearch._pick(st, it);
    });
    document.body.appendChild(dd);
    st.dd = dd;
    SmartSearch._injectCSS();
    return dd;
  },

  _render: (st) => {
    if (document.activeElement !== st.input) return;
    const dd = SmartSearch._ensureDD(st);
    const q = SmartSearch.typed(st.input);
    if (!st.results.length) {
      dd.innerHTML = q.trim() ? `<div class="ss-empty">${st.cfg.emptyText}</div>` : '';
      if (!q.trim()) { dd.style.display = 'none'; return; }
    } else {
      dd.innerHTML = (st._recent ? '<div class="ss-hint" style="border-top:none;border-bottom:1px solid var(--border,#e5e7eb);">🕒 آخر اختياراتك — اكتب عشان تدوّر فى الكل</div>' : '') + st.results.map((it, i) => `
        <div class="ss-opt${i === st.active ? ' ss-act' : ''}" data-i="${i}" role="option">
          <div class="ss-main">
            <div class="ss-lbl">${SmartSearch.highlight(it.label, q)}</div>
            ${it.sub ? `<div class="ss-sub">${SmartSearch.highlight(it.sub, q)}</div>` : ''}
          </div>
          ${it.badge ? `<span class="ss-badge" style="color:${it.badge.color};border-color:${it.badge.color}55;background:${it.badge.color}12;">${String(it.badge.text).replace(/</g, '&lt;')}</span>` : ''}
        </div>`).join('') +
        `<div class="ss-hint">↑↓ للتنقل • Enter للاختيار • Tab يكمّل الاسم • Esc يقفل</div>`;
    }
    dd.style.display = 'block';
    SmartSearch._place(st);
    SmartSearch._watch(st);
  },

  _paintActive: (st) => {
    if (!st.dd) return;
    st.dd.querySelectorAll('.ss-opt').forEach((el, i) => {
      el.classList.toggle('ss-act', i === st.active);
      if (i === st.active && el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    });
  },

  /* القايمة محطوطة على الـ body (position: fixed) — فإعادة رسم
     الشاشة مابتمسحهاش. بنحسب مكانها تحت الخانة (أو فوقها لو
     مفيش مكان تحت). */
  _place: (st) => {
    const r = st.input.getBoundingClientRect();
    const dd = st.dd;
    const vh = window.innerHeight || 800;
    const below = vh - r.bottom - 8, above = r.top - 8;
    const maxH = Math.max(160, Math.min(380, Math.max(below, above)));
    dd.style.maxHeight = maxH + 'px';
    dd.style.width = Math.max(r.width, 280) + 'px';
    dd.style.right = Math.max(4, (window.innerWidth || 1200) - r.right) + 'px';
    dd.style.left = 'auto';
    if (below >= Math.min(maxH, 200) || below >= above) {
      dd.style.top = (r.bottom + 4) + 'px'; dd.style.bottom = 'auto';
    } else {
      dd.style.top = 'auto'; dd.style.bottom = (vh - r.top + 4) + 'px';
    }
  },

  /* طول ما القايمة مفتوحة: نتابع مكان الخانة، ولو الخانة اتشالت
     من الشاشة (إعادة رسم) نقفل القايمة بدل ما تفضل معلّقة */
  _watch: (st) => {
    if (st.raf) return;
    const tick = () => {
      st.raf = 0;
      if (!st.dd || st.dd.style.display === 'none') return;
      if (!st.input.isConnected || document.activeElement !== st.input) { SmartSearch._close(st); return; }
      SmartSearch._place(st);
      st.raf = requestAnimationFrame(tick);
    };
    st.raf = requestAnimationFrame(tick);
  },

  _close: (st) => {
    if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
    if (st.dd) st.dd.style.display = 'none';
  },

  _injectCSS: () => {
    if (document.getElementById('ss-css')) return;
    const css = document.createElement('style');
    css.id = 'ss-css';
    css.textContent = `
      .ss-dd{position:fixed;z-index:2147483600;background:var(--bg-surface,#fff);color:var(--text-primary,#111);
        border:1px solid var(--border,#d1d5db);border-radius:10px;box-shadow:0 12px 32px rgba(0,0,0,.18);
        overflow-y:auto;direction:rtl;text-align:right;font-family:inherit;padding:4px 0;}
      .ss-opt{display:flex;align-items:center;gap:8px;padding:8px 12px;cursor:pointer;border-bottom:1px solid var(--border,#f1f5f9);}
      .ss-opt:last-of-type{border-bottom:none;}
      .ss-opt:hover,.ss-act{background:var(--bg-hover,#eef6ff);}
      .ss-act{box-shadow:inset 3px 0 0 #2563EB;}
      .ss-main{flex:1;min-width:0;}
      .ss-lbl{font-weight:800;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
      .ss-sub{font-size:11.5px;color:var(--text-secondary,#64748b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px;}
      .ss-badge{flex:0 0 auto;font-size:11px;font-weight:800;border:1px solid;border-radius:14px;padding:1px 8px;}
      .ss-hl{background:#fde68a;color:inherit;border-radius:3px;padding:0 1px;}
      [data-theme="dark"] .ss-hl{background:#a16207;color:#fff;}
      .ss-empty{padding:12px;text-align:center;color:var(--text-secondary,#64748b);font-size:13px;}
      .ss-hint{padding:5px 12px;font-size:10.5px;color:var(--text-secondary,#94a3b8);border-top:1px solid var(--border,#f1f5f9);}
    `;
    document.head.appendChild(css);
  }
};

if (typeof window !== 'undefined') window.SmartSearch = SmartSearch;
