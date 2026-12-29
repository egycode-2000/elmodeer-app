/* ============================================================
   global-search.js — شريط البحث الكبير الثابت (V10)
   ============================================================
   فوق فى كل الشاشات. جواه كروت صغيرة:
     الكل • 👤 عملاء • 🚚 موردين • 📦 أصناف • 🧾 فواتير •
     ↩️ مرتجعات • 📌 حجوزات • 💸 مصروفات
   • من غير ما تختار كارت ← بيدوّر فى كل حاجة
   • "🧾 فواتير" + اسم العميل ← فواتيره (أو رقم الفاتورة)
   • بحث ذكى: الإملاء العربى (ة ه • أ إ ا • ى ي) + أى ترتيب للكلمات
     + الموبايل + الباركود
   • ⬆️⬇️ تتحرك • Enter تفتح • Esc تقفل • F3 من أى مكان
   سريع: الفهرس بيتبنى مرة واحدة ويتجدد بس لما الداتا تتغيّر،
   والبحث بيستنى 70 مللى ثانية بعد آخر حرف.
   ============================================================ */
'use strict';

const GlobalSearch = {
  CHIPS: [
    { k: 'all',       label: 'الكل' },
    { k: 'customer',  label: '👤 عملاء' },
    { k: 'supplier',  label: '🚚 موردين' },
    { k: 'item',      label: '📦 أصناف' },
    { k: 'invoice',   label: '🧾 فواتير' },
    { k: 'return',    label: '↩️ مرتجعات' },
    { k: 'layaway',   label: '📌 حجوزات' },
    { k: 'expense',   label: '💸 مصروفات' }
  ],
  chip: 'all',
  _idx: null, _dirty: true, _sel: 0, _res: [], _t: null,

  /* ---------- الفهرس ---------- */
  _build: () => {
    const S = Core.get();
    const M = (n) => Explain.money(n || 0);
    const priv = (c) => typeof Privacy === 'undefined' || Privacy.visible(c);
    const custById = {};
    (S.customers || []).forEach(c => { custById[c.id] = c; });
    const bal = (c) => {
      if (typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c)) return '🔒';
      const b = ContactLedger.calculateBalance(c.id);
      return b > 0.01 ? `متبقى عليه ${M(b)}` : b < -0.01 ? `له عندنا ${M(-b)}` : 'خالص';
    };
    const idx = [];
    (S.customers || []).filter(c => !c.archived && priv(c)).forEach(c => {
      const sup = c.type === Core.SUPPLIER_TYPE;
      idx.push({ t: sup ? 'supplier' : 'customer', id: c.id, title: c.name, sub: [c.phone, c.address].filter(Boolean).join(' • '),
                 badge: bal(c), f: [c.name, c.phone, c.address, c.type] });
    });
    (S.inventory || []).forEach(i => {
      const codes = Units.list(i).map(u => u.barcode).filter(Boolean);
      idx.push({ t: 'item', id: i.id, title: i.name, sub: `فى المخزن: ${Units.fmtQty(i)}`, badge: M(i.sellPrice), f: [i.name, i.category, ...codes] });
    });
    (S.invoices || []).slice(-3000).forEach(v => {
      const c = custById[v.customerId];
      if (c && !priv(c)) return;
      const name = c ? c.name : (v.customerName || 'عميل نقدى');
      const cv = (typeof InvoiceBook !== 'undefined' && InvoiceBook.isEdited(v.id)) ? InvoiceBook.current(v) : null;   // ✏️ V19.6
      const its = cv ? cv.items : (v.items || []);
      idx.push({ t: 'invoice', id: v.id, title: `فاتورة رقم ${v.id} — ${name}${cv ? ' ✏️' : ''}`, sub: `${Explain.date(v.date)} • ${Bundles.view(its).length} صنف`, badge: M(cv ? cv.total : v.total),
                 f: [String(v.id), name, c ? c.phone : '', ...its.map(l => l.name), ...new Set(its.filter(l => l.bundle).map(l => l.bundle.name))], date: v.date });
    });
    (S.returns || []).slice(-1500).forEach(r => {
      const c = custById[r.customerId]; if (c && !priv(c)) return;
      idx.push({ t: 'return', id: r.id, title: `مرتجع رقم ${r.id} — ${r.customerName || (c ? c.name : 'نقدى')}`, sub: `${Explain.date(r.date)} • ${r.productName || ''}`, badge: M(r.amount),
                 f: [String(r.id), r.customerName || '', c ? c.phone : '', r.productName || ''], date: r.date });
    });
    (S.layaways || []).filter(l => l.status === 'active' || l.status === 'waiting').forEach(l => {
      idx.push({ t: 'layaway', id: l.id, title: `حجز: ${l.productName} — ${l.customerName || 'صاحب العمل'}`, sub: l.status === 'waiting' ? '⏳ مستنى البضاعة' : '📌 محجوز', badge: M(l.unitPrice * l.qty),
                 f: [l.productName, l.customerName || '', String(l.id)] });
    });
    if (typeof Auth === 'undefined' || Auth.hasPerm('manageExpenses')) {
      (S.expenses || []).filter(e => e.kind !== 'stock').slice(-2000).forEach(e => {
        idx.push({ t: 'expense', id: e.id, title: `${e.bucket || 'مصروف'}: ${e.reason || ''}`, sub: `${Explain.date(e.date)}${e.payee ? ' • ' + e.payee : ''}`, badge: M(e.amount),
                   f: [e.bucket, e.reason, e.payee || '', e.note || ''], date: e.date });
      });
    }
    GlobalSearch._idx = idx;
    GlobalSearch._dirty = false;
    return idx;
  },
  invalidate: () => { GlobalSearch._dirty = true; },

  /* ---------- البحث ---------- */
  search: (q, chip) => {
    if (GlobalSearch._dirty || !GlobalSearch._idx) GlobalSearch._build();
    chip = chip || GlobalSearch.chip;
    q = String(q || '').trim();
    const idx = GlobalSearch._idx;
    const pool = chip === 'all' ? idx : idx.filter(x => x.t === chip);
    if (!q) {
      // 🕒 من غير كتابة ← آخر حاجات فتحتها بس (مش كل الاقتراحات)
      return GlobalSearch.recent().map(r => idx.find(x => x.t === r.t && String(x.id) === String(r.id))).filter(x => x && (chip === 'all' || x.t === chip)).slice(0, 8);
    }
    const scored = [];
    // 🔢 رقم فاتورة قديمة (برّه آخر 3000 اللى فى الفهرس) ← نجيبها مباشرة
    if (/^\d+$/.test(q) && (chip === 'all' || chip === 'invoice') && !pool.some(x => x.t === 'invoice' && String(x.id) === q)) {
      const S = Core.get(), v = (S.invoices || []).find(x => String(x.id) === q);
      const c = v ? (S.customers || []).find(x => x.id === v.customerId) : null;
      if (v && !(c && typeof Privacy !== 'undefined' && !Privacy.visible(c))) {
        const name = c ? c.name : (v.customerName || 'عميل نقدى');
        scored.push([1000, { t: 'invoice', id: v.id, title: `فاتورة رقم ${v.id} — ${name}`, sub: `${Explain.date(v.date)} • ${Bundles.view(v.items).length} صنف`, badge: Explain.money(v.total), date: v.date }]);
      }
    }
    for (const x of pool) {
      const s = SmartSearch.score(q, x.f);
      if (s >= 0) scored.push([s + (x.t === 'customer' || x.t === 'supplier' ? 3 : x.t === 'item' ? 2 : 0) + (String(x.id) === q ? 50 : 0), x]);
    }
    scored.sort((a, b) => b[0] - a[0] || ((b[1].date ? new Date(b[1].date) : 0) - (a[1].date ? new Date(a[1].date) : 0)));
    if (chip !== 'all') return scored.slice(0, 40).map(x => x[1]);
    // الكل: أحسن 5 من كل نوع
    const per = {}, out = [];
    for (const [, x] of scored) { per[x.t] = (per[x.t] || 0) + 1; if (per[x.t] <= 5) out.push(x); if (out.length >= 30) break; }
    return out;
  },

  /* ---------- الشريط ---------- */
  mount: () => {
    if (document.getElementById('gsBar')) return;
    const main = document.querySelector('.main-content'); if (!main) return;
    const bar = document.createElement('div');
    bar.id = 'gsBar';
    bar.className = 'hide-print';
    bar.innerHTML = `
      <style>
        #gsBar{position:sticky;top:var(--top-offset,0px);z-index:900;margin-right:var(--d-sidebar);padding:10px var(--d-padding,18px) 8px;background:var(--bg-base,var(--bg-surface,#fff));border-bottom:1px solid var(--border,#e5e7eb);}
        #gsBox{display:flex;align-items:center;gap:6px;flex-wrap:wrap;background:var(--bg-surface,#fff);border:2px solid var(--border,#e5e7eb);border-radius:14px;padding:6px 10px;transition:border-color .15s;}
        #gsBox:focus-within{border-color:var(--gold,#d4a017);box-shadow:0 0 0 3px rgba(212,160,23,.15);}
        #gsInput{flex:1;min-width:200px;border:none;outline:none;background:transparent;font-size:17px;font-family:inherit;color:inherit;padding:6px 4px;}
        .gs-chip{border:1.5px solid var(--border,#e5e7eb);background:var(--bg-elevated,#f8fafc);color:inherit;border-radius:999px;padding:3px 11px;font-size:12.5px;font-weight:800;cursor:pointer;font-family:inherit;white-space:nowrap;}
        .gs-chip.on{background:var(--gold,#d4a017);border-color:var(--gold,#d4a017);color:#fff;}
        #gsDrop{position:absolute;right:var(--d-padding,18px);left:var(--d-padding,18px);margin-top:6px;background:var(--bg-surface,#fff);border:1.5px solid var(--border,#e5e7eb);border-radius:14px;box-shadow:0 18px 50px rgba(0,0,0,.18);max-height:64vh;overflow:auto;display:none;overscroll-behavior:contain;}
        .gs-row{display:flex;align-items:center;gap:10px;padding:9px 14px;cursor:pointer;border-bottom:1px solid var(--border,#f1f5f9);}
        .gs-row.sel,.gs-row:hover{background:rgba(212,160,23,.12);}
        .gs-ic{font-size:19px;width:26px;text-align:center;}
        .gs-t{font-weight:800;font-size:14.5px;} .gs-s{font-size:12px;color:var(--text-secondary);}
        .gs-b{margin-inline-start:auto;font-size:12.5px;font-weight:800;white-space:nowrap;}
        .gs-h{padding:6px 14px;font-size:11.5px;font-weight:900;color:var(--text-secondary);background:var(--bg-elevated,#f8fafc);}
        @media print{#gsBar{display:none!important;}}
      </style>
      <div id="gsBox">
        <span style="font-size:20px;">🔍</span>
        <input id="gsInput" type="text" autocomplete="off" placeholder="دوّر على أى حاجة: اسم، موبايل، صنف، باركود، رقم فاتورة… (F3)">
        <div id="gsChips" style="display:flex;gap:5px;flex-wrap:wrap;">${GlobalSearch.CHIPS.map(c => `<button type="button" class="gs-chip ${c.k === GlobalSearch.chip ? 'on' : ''}" data-k="${c.k}">${c.label}</button>`).join('')}</div>
      </div>
      <div id="gsDrop"></div>`;
    main.insertBefore(bar, main.firstChild);
    /* 🩹 بعض الصفحات (البيع، العملاء، المخزن…) مكتوبة فى index.html برّه <main> —
       فالشريط كان بيظهر تحتها. نجمّع كل الصفحات جوه <main> تحت الشريط. */
    document.querySelectorAll('.page').forEach(pg => { if (!main.contains(pg)) main.appendChild(pg); });
    const inp = bar.querySelector('#gsInput');
    inp.addEventListener('input', () => { clearTimeout(GlobalSearch._t); GlobalSearch._t = setTimeout(GlobalSearch.run, 70); });
    inp.addEventListener('focus', () => GlobalSearch.run());   // فاضية ← آخر حاجات فتحتها بس
    inp.addEventListener('keydown', GlobalSearch._keys);
    bar.querySelectorAll('.gs-chip').forEach(b => b.addEventListener('mousedown', (e) => { e.preventDefault(); GlobalSearch.setChip(b.dataset.k); }));
    document.addEventListener('mousedown', (e) => { if (!bar.contains(e.target)) GlobalSearch.hide(); });
    // الداتا اتغيّرت ← الفهرس يتجدد فى البحث الجاى
    if (Core && Core.save && !Core.__gsWrapped) {
      const orig = Core.save;
      Core.save = function () { GlobalSearch._dirty = true; return orig.apply(this, arguments); };
      Core.__gsWrapped = true;
    }
  },

  setChip: (k) => {
    GlobalSearch.chip = k;
    document.querySelectorAll('#gsChips .gs-chip').forEach(b => b.classList.toggle('on', b.dataset.k === k));
    const inp = document.getElementById('gsInput');
    if (inp) { inp.focus(); GlobalSearch.run(); }
  },

  hide: () => { const d = document.getElementById('gsDrop'); if (d) d.style.display = 'none'; },

  ICON: { customer: '👤', supplier: '🚚', item: '📦', invoice: '🧾', return: '↩️', layaway: '📌', expense: '💸' },
  HEAD: { customer: 'العملاء', supplier: 'الموردين', item: 'الأصناف', invoice: 'الفواتير', return: 'المرتجعات', layaway: 'الحجوزات', expense: 'المصروفات' },

  run: () => {
    const inp = document.getElementById('gsInput'), drop = document.getElementById('gsDrop');
    if (!inp || !drop) return;
    const q = inp.value;
    let res = GlobalSearch.search(q, GlobalSearch.chip);
    // "🧾 فواتير" + اسم عميل ← فواتيره
    GlobalSearch._res = res;
    GlobalSearch._sel = 0;
    if (!q.trim() && !res.length) { drop.style.display = 'none'; return; }
    if (!res.length) {
      drop.innerHTML = `<div style="padding:16px;text-align:center;color:var(--text-secondary);">مفيش نتايج لـ "${UI.esc(q)}"</div>`;
      drop.style.display = 'block'; return;
    }
    let last = null, html = q.trim() ? '' : '<div class="gs-h">🕒 آخر حاجات فتحتها</div>';
    res.forEach((x, i) => {
      if (q.trim() && GlobalSearch.chip === 'all' && x.t !== last) { html += `<div class="gs-h">${GlobalSearch.HEAD[x.t]}</div>`; last = x.t; }
      html += `<div class="gs-row ${i === 0 ? 'sel' : ''}" data-i="${i}"><span class="gs-ic">${GlobalSearch.ICON[x.t]}</span>
        <div style="min-width:0;"><div class="gs-t">${UI.esc(x.title)}</div>${x.sub ? `<div class="gs-s">${UI.esc(x.sub)}</div>` : ''}</div>
        <span class="gs-b">${UI.esc(x.badge || '')}</span></div>`;
    });
    drop.innerHTML = html;
    drop.style.display = 'block';
    drop.querySelectorAll('.gs-row').forEach(r => r.addEventListener('mousedown', (e) => { e.preventDefault(); GlobalSearch.open(parseInt(r.dataset.i)); }));
  },

  _keys: (e) => {
    const rows = document.querySelectorAll('#gsDrop .gs-row');
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!rows.length) return;
      GlobalSearch._sel = (GlobalSearch._sel + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length;
      rows.forEach((r, i) => r.classList.toggle('sel', i === GlobalSearch._sel));
      rows[GlobalSearch._sel].scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') { e.preventDefault(); if (GlobalSearch._res.length) GlobalSearch.open(GlobalSearch._sel); }
    else if (e.key === 'Escape') { GlobalSearch.hide(); e.target.blur(); }
  },

  /* ---------- فتح النتيجة ---------- */
  /* 🕒 آخر 12 حاجة اتفتحت من البحث */
  recent: () => { const S = Core.get(); return Array.isArray(S.gsRecent) ? S.gsRecent : []; },
  _remember: (x) => {
    const S = Core.get();
    const l = GlobalSearch.recent().filter(r => !(r.t === x.t && String(r.id) === String(x.id)));
    l.unshift({ t: x.t, id: x.id });
    S.gsRecent = l.slice(0, 12);
    try { Core.save(); } catch (_) {}
  },

  open: (i) => {
    const x = GlobalSearch._res[i]; if (!x) return;
    GlobalSearch._remember(x);
    GlobalSearch.hide();
    const inp = document.getElementById('gsInput'); if (inp) inp.blur();
    if (typeof SmartSearch !== 'undefined' && SmartSearch.bump) SmartSearch.bump(x.t === 'item' ? 'item' : x.t, x.id);
    if (x.t === 'customer' || x.t === 'supplier') return (typeof Person !== 'undefined') ? Person.open(x.id) : CRMModule.openStatement(x.id);
    if (x.t === 'invoice' || x.t === 'return') return (typeof Details !== 'undefined') ? Details.open(x.t, x.id) : null;
    if (x.t === 'item') return GlobalSearch.itemCard(x.id);
    if (x.t === 'layaway') return DashboardModule.nav('sales', () => SalesModule.switchTab('reserve'));
    if (x.t === 'expense') return DashboardModule.nav('expenses');
  },

  itemCard: (id) => {
    const it = Core.get().inventory.find(i => i.id === id); if (!it) return;
    const M = Explain.money;
    document.getElementById('gsItemModal')?.remove();
    const m = document.createElement('div');
    m.id = 'gsItemModal'; m.className = 'modal-overlay'; m.style.zIndex = '99980';
    m.innerHTML = `<div class="login-card" style="max-width:440px;text-align:right;">
      <div style="display:flex;justify-content:space-between;align-items:center;"><b style="font-size:19px;">📦 ${UI.esc(it.name)}</b>
        <button class="btn btn-secondary btn-sm" onclick="document.getElementById('gsItemModal').remove()">✕</button></div>
      <div style="margin:10px 0;font-size:14px;line-height:2;">
        <div>فى المخزن: <b>${UI.esc(Units.fmtQty(it))}</b></div>
        ${Units.list(it).map(u => `<div>سعر ${UI.esc(u.name)}: <b>${M(u.price)}</b>${u.barcode ? ` <span style="font-size:11px;color:var(--text-secondary);direction:ltr;">${UI.esc(u.barcode)}</span>` : ''}</div>`).join('')}
        ${it.category ? `<div>الفئة: <b>${UI.esc(it.category)}</b></div>` : ''}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-primary" style="flex:1;" onclick="document.getElementById('gsItemModal').remove();GlobalSearch.sellItem(${it.id})">🛒 بيعه</button>
        ${Auth.hasPerm('manageInventory') ? `<button class="btn btn-secondary" onclick="document.getElementById('gsItemModal').remove();ItemForm.open(${it.id})">✏️ تعديل</button>` : ''}
        <button class="btn btn-secondary" onclick="document.getElementById('gsItemModal').remove();Labels.openFor(${it.id})">🏷️ باركود</button>
      </div></div>`;
    document.body.appendChild(m);
  },

  sellItem: (id) => DashboardModule.nav('sales', () => {
    SalesModule.switchTab('pos');
    setTimeout(() => { const s = document.getElementById('pos_item'); if (s) { s.value = String(id); SalesModule.fillPrice(); document.getElementById('pos_qty')?.focus(); } }, 200);
  }),

  focus: () => { const i = document.getElementById('gsInput'); if (i) { i.focus(); i.select(); } }
};

if (typeof window !== 'undefined') window.GlobalSearch = GlobalSearch;
