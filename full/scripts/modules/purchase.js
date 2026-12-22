/* ============================================================
   purchase.js — فاتورة شراء من مورد (كذا صنف مرة واحدة)
   ============================================================
   1. تختار المورد ← تظهرلك أصنافه (المربوطة بيه + اللى اشتريتها
      منه قبل كده) وجنب كل صنف آخر سعر اشتريت بيه منه.
   2. لكل صنف: الوحدة (قطعة/كرتونة…) + الكمية + سعر الشراء.
   3. الدفع: كامل / جزء / آجل — من أى حساب.

   بيسجّل بنفس الطريقة اللى البرنامج بيسجّل بيها التوريد (S.supplies
   + SuppliersLedger + PayMethods) — بس السجل فيه items[] بكل الأصناف،
   والتقارير بتقرا الشكل ده فعلاً. التكلفة بتتحدّث بالمتوسط المرجّح.
   ============================================================ */
'use strict';

const PurchaseModule = {
  _st: null,

  open: (supplierId) => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageSuppliers')) return UI.toast('مالكش صلاحية الشراء من الموردين', 'error');
    PurchaseModule._st = { supId: supplierId || null, lines: [], paid: '', method: 'cash', note: '', paidTouched: false };
    PurchaseModule._paint();
  },

  close: () => { document.getElementById('purchaseModal')?.remove(); PurchaseModule._st = null; },

  _sup: () => {
    const st = PurchaseModule._st;
    return st && st.supId ? (Core.get().customers || []).find(c => c.id === st.supId) : null;
  },

  /* أصناف المورد: المربوطة بيه + اللى اتشرت منه قبل كده */
  supplierItems: (supId) => {
    const S = Core.get();
    const ids = new Set();
    const lastCost = {};   // id → { cost(للوحدة), unit, factor, date }
    (S.supplies || []).filter(p => p.supplierId === supId).forEach(p => {
      const lines = Array.isArray(p.items) && p.items.length ? p.items
        : [{ id: (S.inventory.find(i => i.name === p.productName) || {}).id, name: p.productName, qty: p.qty, buyPrice: p.unitCost, factor: 1, unit: '' }];
      lines.forEach(l => {
        if (!l.id) return;
        ids.add(l.id);
        if (!lastCost[l.id] || new Date(p.date) > new Date(lastCost[l.id].date)) {
          lastCost[l.id] = { cost: l.buyPrice, unit: l.unit, factor: l.factor || 1, date: p.date, qty: l.qty };
        }
      });
    });
    (S.inventory || []).forEach(i => { if ((i.suppliers || []).includes(supId)) ids.add(i.id); });
    return [...ids].map(id => S.inventory.find(i => i.id === id)).filter(Boolean)
      .map(i => ({ item: i, last: lastCost[i.id] || null }));
  },

  _r: (n) => Math.round((parseFloat(n) || 0) * 100) / 100,
  _total: () => PurchaseModule._r((PurchaseModule._st.lines || []).reduce((a, l) => a + (parseFloat(l.qty) || 0) * (parseFloat(l.cost) || 0), 0)),

  /* ============================================================
     ➕ إضافة صنف للفاتورة
     ============================================================ */
  addItem: (itemId) => {
    const st = PurchaseModule._st; if (!st) return;
    PurchaseModule._readLines();
    const S = Core.get();
    const it = S.inventory.find(i => i.id === itemId);
    if (!it) return;
    if (st.lines.some(l => l.id === itemId)) return UI.toast('الصنف ده موجود فى الفاتورة — عدّل كميته', 'info');
    // الوحدة الافتراضية: آخر وحدة اشتريت بيها من المورد، وإلا أكبر وحدة (الشراء غالباً بالكرتونة)
    const last = st.supId ? (PurchaseModule.supplierItems(st.supId).find(x => x.item.id === itemId) || {}).last : null;
    const units = Units.list(it);
    let unit = units.find(u => last && u.name === last.unit) || units.slice().sort((a, b) => b.factor - a.factor)[0];
    const cost = last && last.unit === unit.name ? last.cost : Units._r((it.lastBuyPrice || it.buyPrice || 0) * unit.factor, 2);
    // 🔢 V19: الكمية بتبدأ فاضية (الواحد الافتراضى كان بيتلزق فى الرقم) + بنحتفظ بآخر كمية وسعر للمراجعة
    const lf = last ? (parseFloat(last.factor) || 1) : 1;
    st.lines.push({ id: it.id, name: it.name, unitKey: unit.key, unit: unit.name, factor: unit.factor, qty: '', cost: cost || '',
      lastQtyBase: last && parseFloat(last.qty) > 0 ? parseFloat(last.qty) * lf : 0,
      lastCostBase: last && parseFloat(last.cost) > 0 ? parseFloat(last.cost) / lf : (parseFloat(it.lastBuyPrice || it.buyPrice) || 0) });
    PurchaseModule._paint();
    setTimeout(() => { const q = document.querySelectorAll('.pl-qty'); if (q.length) { q[q.length - 1].focus(); q[q.length - 1].select(); } }, 30);
  },

  newItem: () => {
    if (typeof ItemForm === 'undefined') return;
    const st = PurchaseModule._st;
    PurchaseModule._readLines();
    ItemForm.open(null, {
      supplierId: st.supId,
      onSaved: (item) => { if (PurchaseModule._st) { PurchaseModule._paint(); PurchaseModule.addItem(item.id); } }
    });
  },

  rmLine: (i) => { PurchaseModule._readLines(); PurchaseModule._st.lines.splice(i, 1); PurchaseModule._paint(); },

  setUnit: (i, key) => {
    PurchaseModule._readLines();
    const l = PurchaseModule._st.lines[i];
    const it = Core.get().inventory.find(x => x.id === l.id);
    if (!it) return;
    const oldFactor = l.factor || 1;
    const u = Units.find(it, key);
    // السعر بيتحوّل مع الوحدة (كرتونة 20 بـ 400 ← القطعة 20)
    // 🔢 V19: بنسأل الأول — زمان كان بيتحوّل لوحده فالسعر اللى كتبته يتغيّر من غير ما تاخد بالك
    if (parseFloat(l.cost) > 0 && Math.abs(oldFactor - u.factor) > 1e-9) {
      const conv = Units._r(parseFloat(l.cost) / oldFactor * u.factor, 2);
      const keep = parseFloat(l.cost);
      if (UI.confirm(`غيّرت الوحدة من "${l.unit}" لـ "${u.name}".\n\nموافق ← أحوّل السعر: ${NumField.fmt(conv, 2)} ج لل${u.name}\nإلغاء ← السعر يفضل زى ما كتبته: ${NumField.fmt(keep, 2)} ج لل${u.name}`)) l.cost = conv;
    }
    Object.assign(l, { unitKey: u.key, unit: u.name, factor: u.factor });
    PurchaseModule._paint();
  },

  _readLines: () => {
    const st = PurchaseModule._st; if (!st) return;
    document.querySelectorAll('.pl-row').forEach((row, i) => {
      const l = st.lines[i]; if (!l) return;
      l.qty = row.querySelector('.pl-qty').value;
      l.cost = row.querySelector('.pl-cost').value;
    });
    const paid = document.getElementById('pc_paid'); if (paid) st.paid = paid.value;
    const m = document.getElementById('pc_method'); if (m) st.method = m.value;
    const n = document.getElementById('pc_note'); if (n) st.note = n.value;
  },

  /* تحديث الإجماليات وانت بتكتب (من غير ما نعيد رسم الخانات) */
  _live: () => {
    PurchaseModule._readLines();
    const st = PurchaseModule._st;
    document.querySelectorAll('.pl-row').forEach((row, i) => {
      const l = st.lines[i]; if (!l) return;
      const t = row.querySelector('.pl-total');
      if (t) t.textContent = UI.cur(PurchaseModule._r((parseFloat(l.qty) || 0) * (parseFloat(l.cost) || 0)));
      const ck = row.nextElementSibling;
      if (ck && ck.classList.contains('pl-check')) ck.innerHTML = PurchaseModule._checkHTML(l, i);
    });
    const total = PurchaseModule._total();
    const tEl = document.getElementById('pc_total'); if (tEl) tEl.textContent = UI.cur(total);
    PurchaseModule._payHint();
  },

  /* ============================================================
     🔢 V19: سطر المراجعة + تنبيه الرقم الشاذ
     ============================================================
     تحت كل صنف بنكتب الحسبة بالكلام: "186 كيلو و 800 جرام × 140 ج = 26,152 ج"
     ولو الكمية أو السعر بعيد جداً عن آخر مرة ← السطر يحمرّ ويقترح التصحيح. */
  _odd: (l) => {
    const f = parseFloat(l.factor) || 1, out = [];
    const q = parseFloat(l.qty) || 0, c = parseFloat(l.cost) || 0;
    if (l.lastQtyBase > 0) { const lastQ = l.lastQtyBase / f, o = NumField.odd(q, lastQ); if (o) out.push({ field: 'qty', now: q, last: lastQ, o, fix: o.dir === 'up' ? NumField.guessFix(q, lastQ) : null }); }
    if (l.lastCostBase > 0) { const lastC = l.lastCostBase * f, o = NumField.odd(c, lastC); if (o) out.push({ field: 'cost', now: c, last: lastC, o, fix: o.dir === 'up' ? NumField.guessFix(c, lastC) : null }); }
    return out;
  },
  _checkHTML: (l, i) => {
    const q = parseFloat(l.qty) || 0, c = parseFloat(l.cost) || 0;
    if (!(q > 0) || !(c > 0)) return '';
    const tot = PurchaseModule._r(q * c);
    const calc = `<span class="keep">${NumField.qtyWords(q, l.unit)}</span> × <span class="keep">${NumField.fmt(c, 2)} ج لل${UI.esc(l.unit)}</span> = <b class="keep">${NumField.fmt(tot, 2)} ج</b>`;
    const odd = PurchaseModule._odd(l);
    if (!odd.length) return `<div class="pl-note ok">✔️ ${calc}</div>`;
    const msgs = odd.map(x => {
      const what = x.field === 'qty' ? 'الكمية' : 'السعر';
      const lastTxt = x.field === 'qty' ? NumField.qtyWords(x.last, l.unit) : NumField.fmt(x.last, 2) + ' ج';
      const rel = x.o.dir === 'up' ? `${NumField.fmt(x.o.times, 1)} أضعاف` : `أقل ${NumField.fmt(x.o.times, 1)} مرة`;
      const fix = x.fix ? ` <a href="#" class="pl-fix" onclick="PurchaseModule.fixNum(${i},'${x.field}',${x.fix});return false;">قصدك ${NumField.fmt(x.fix)}؟ دوس هنا</a>` : '';
      return `آخر مرة ${what} كانت <span class="keep">${lastTxt}</span> — الرقم ده ${rel}.${fix}`;
    }).join('<br>');
    return `<div class="pl-note bad">⚠️ <b>راجع ${odd.map(x => x.field === 'qty' ? 'الكمية' : 'السعر').join(' و')}:</b> ${calc}<br>${msgs}</div>`;
  },
  fixNum: (i, field, val) => {
    PurchaseModule._readLines();
    const l = PurchaseModule._st.lines[i]; if (!l) return;
    l[field] = val;
    PurchaseModule._paint();
  },

  payAll: () => { PurchaseModule._readLines(); PurchaseModule._st.paid = PurchaseModule._total(); PurchaseModule._paint(); },
  payNone: () => { PurchaseModule._readLines(); PurchaseModule._st.paid = 0; PurchaseModule._paint(); },

  _payHint: () => {
    const el = document.getElementById('pc_hint'); if (!el) return;
    const total = PurchaseModule._total();
    const paid = PurchaseModule._r(PurchaseModule._st.paid);
    const sup = PurchaseModule._sup();
    if (!total) { el.textContent = ''; return; }
    if (paid >= total - 0.001) el.innerHTML = '✔️ <strong>هتدفع الفاتورة كاملة</strong>';
    else if (paid <= 0) el.innerHTML = `⏳ <strong>الفاتورة كلها آجل</strong> — هتتضاف ${UI.cur(total)} لحساب ${UI.esc(sup ? sup.name : 'المورد')}`;
    else el.innerHTML = `💵 هتدفع ${UI.cur(paid)} • ⏳ الباقى آجل: <strong>${UI.cur(PurchaseModule._r(total - paid))}</strong>`;
  },

  /* ============================================================
     🎨 الرسم
     ============================================================ */
  _paint: () => {
    const st = PurchaseModule._st; if (!st) return;
    document.getElementById('purchaseModal')?.remove();
    const sup = PurchaseModule._sup();
    const m = document.createElement('div');
    m.id = 'purchaseModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483400;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);padding:12px;';

    let body;
    if (!sup) {
      body = `
        <div style="font-size:20px;font-weight:900;margin-bottom:4px;">بتشترى من مين؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">اكتب اسم المورد أو رقمه</div>
        <input id="pc_supsearch" class="form-input" style="font-size:17px;padding:12px;" placeholder="🔍 اسم المورد…" autocomplete="off">
        <div id="pc_suplist" style="margin-top:10px;max-height:46vh;overflow:auto;"></div>
        ${(typeof SuppliersModule !== 'undefined' && SuppliersModule.openAddSupplier) ? `<button class="btn btn-secondary w-full mt-3" onclick="PurchaseModule.close();SuppliersModule.openAddSupplier()">➕ مورد جديد</button>` : ''}`;
    } else {
      const supItems = PurchaseModule.supplierItems(sup.id);
      const inCart = new Set(st.lines.map(l => l.id));
      const chips = supItems.length ? supItems.map(({ item, last }) => `
        <button type="button" onclick="PurchaseModule.addItem(${item.id})" ${inCart.has(item.id) ? 'disabled' : ''}
          style="text-align:right;border:1.5px solid ${inCart.has(item.id) ? '#16a34a' : 'var(--border,#e5e7eb)'};background:${inCart.has(item.id) ? 'rgba(22,163,74,.08)' : 'var(--bg-elevated,#f8fafc)'};
                 border-radius:10px;padding:8px 10px;cursor:pointer;font-family:inherit;color:inherit;min-width:150px;flex:1;">
          <div style="font-weight:800;font-size:13.5px;">${inCart.has(item.id) ? '✅ ' : ''}${UI.esc(item.name)}</div>
          <div style="font-size:11px;color:var(--text-secondary);">عندك ${UI.esc(Units.fmtQty(item))}${last ? ` • آخر سعر ${UI.cur(last.cost)}${last.unit ? ' لل' + UI.esc(last.unit) : ''}` : ''}</div>
        </button>`).join('')
        : '<div style="font-size:13px;color:var(--text-secondary);padding:8px;">لسه مفيش أصناف مربوطة بالمورد ده — دوّر تحت أو ضيف صنف جديد</div>';

      const lines = st.lines.map((l, i) => {
        const it = Core.get().inventory.find(x => x.id === l.id);
        const units = it ? Units.list(it) : [];
        return `
          <div class="pl-row" style="display:grid;grid-template-columns:2fr 1fr 1fr 1.1fr 1fr auto;gap:6px;align-items:center;padding:6px 0 4px;">
            <div style="font-weight:800;font-size:13.5px;">${UI.esc(l.name)}</div>
            <select class="form-select form-input-sm" onchange="PurchaseModule.setUnit(${i},this.value)" ${units.length < 2 ? 'disabled' : ''}>
              ${units.map(u => `<option value="${u.key}" ${u.key === l.unitKey ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select>
            <input class="form-input form-input-sm pl-qty" type="number" min="0" step="any" value="${UI.esc(l.qty)}" oninput="PurchaseModule._live()" title="الكمية">
            <input class="form-input form-input-sm pl-cost" type="number" min="0" step="any" value="${UI.esc(l.cost)}" oninput="PurchaseModule._live()" placeholder="سعر ال${UI.esc(l.unit)}" title="سعر الشراء لل${UI.esc(l.unit)}">
            <div class="pl-total" style="font-weight:900;text-align:center;">${UI.cur(PurchaseModule._r((parseFloat(l.qty) || 0) * (parseFloat(l.cost) || 0)))}</div>
            <button class="btn btn-danger btn-sm" onclick="PurchaseModule.rmLine(${i})">✕</button>
          </div>
          <div class="pl-check">${PurchaseModule._checkHTML(l, i)}</div>`;
      }).join('');

      const total = PurchaseModule._total();
      let bal = 0;
      try { if (typeof SuppliersLedger !== 'undefined') bal = SuppliersLedger.calculateBalance(sup.id); } catch (_) {}
      body = `
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
          <div style="font-size:17px;font-weight:900;flex:1;">🚚 ${UI.esc(sup.name)}</div>
          <span class="badge" style="font-size:11px;">${bal > 0.01 ? 'ليه عندك ' + Explain.money(bal) : bal < -0.01 ? 'عليه ليك ' + Explain.money(-bal) : 'الحساب متعادل'}</span>
          <button class="btn btn-secondary btn-sm" onclick="PurchaseModule._st.supId=null;PurchaseModule._paint()">🔄 غيّر المورد</button>
        </div>
        <div style="font-weight:800;font-size:13px;margin-bottom:6px;">📦 أصناف المورد ده — اضغط على الصنف يتضاف</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;max-height:150px;overflow:auto;">${chips}</div>
        <div style="display:flex;gap:6px;margin-top:8px;">
          <input id="pc_itemsearch" class="form-input" placeholder="🔍 صنف تانى من المخزن…" autocomplete="off" style="flex:1;">
          <button class="btn btn-secondary" onclick="PurchaseModule.newItem()">➕ صنف جديد</button>
        </div>

        <div style="margin-top:14px;">
          ${st.lines.length ? `<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1.1fr 1fr auto;gap:6px;font-size:11.5px;font-weight:800;color:var(--text-secondary);">
            <div>الصنف</div><div>الوحدة</div><div>الكمية</div><div>سعر الوحدة</div><div style="text-align:center;">الإجمالى</div><div></div></div>${lines}`
          : '<div style="text-align:center;padding:16px;color:var(--text-secondary);border:1.5px dashed var(--border,#ddd);border-radius:10px;">الفاتورة فاضية — اختار أصناف من فوق</div>'}
        </div>

        ${st.lines.length ? `
        <div style="margin-top:14px;padding:12px;border-radius:12px;background:var(--bg-elevated);">
          <div style="display:flex;justify-content:space-between;font-size:17px;font-weight:900;"><span>🧮 إجمالى الفاتورة</span><span id="pc_total">${UI.cur(total)}</span></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
            <div><label class="form-label">💵 هتدفع كام دلوقتى؟</label>
              <input id="pc_paid" class="form-input" type="number" min="0" step="any" value="${UI.esc(st.paid)}" oninput="PurchaseModule._live()" style="font-size:16px;font-weight:800;"></div>
            <div><label class="form-label">💳 من أنهى حساب</label>
              <select id="pc_method" class="form-select">${PayMethods.optionsHTML(st.method, true)}</select></div>
          </div>
          <div style="display:flex;gap:6px;margin-top:8px;">
            <button class="btn btn-secondary btn-sm" onclick="PurchaseModule.payAll()">✔️ دفع كامل</button>
            <button class="btn btn-secondary btn-sm" onclick="PurchaseModule.payNone()">⏳ آجل كله</button>
          </div>
          <div id="pc_hint" style="margin-top:8px;font-size:13.5px;"></div>
          <input id="pc_note" class="form-input mt-2" placeholder="ملاحظة (اختيارى) — مثلاً رقم فاتورة المورد" value="${UI.esc(st.note)}">
        </div>
        <button class="btn w-full mt-3" style="background:#0891b2;color:#fff;border:none;font-weight:900;font-size:17px;padding:13px;" onclick="PurchaseModule.save()">💾 حفظ فاتورة الشراء</button>` : ''}`;
    }

    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:16px;width:min(820px,100%);max-height:95vh;display:flex;flex-direction:column;overflow:hidden;direction:rtl;box-shadow:0 24px 70px rgba(0,0,0,.35);">
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:linear-gradient(90deg,#0e7490,#0891b2);color:#fff;">
          <span style="font-size:24px;">📦</span><div style="flex:1;font-weight:900;font-size:17px;">فاتورة شراء</div>
          <button data-esc onclick="PurchaseModule.close()" style="background:transparent;border:none;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <div style="padding:16px;overflow:auto;flex:1;">${body}</div>
      </div>`;
    document.body.appendChild(m);

    if (!sup) {
      PurchaseModule._renderSupList('');
      const inp = document.getElementById('pc_supsearch');
      if (inp) {
        inp.oninput = () => PurchaseModule._renderSupList((typeof SmartSearch !== 'undefined') ? SmartSearch.typed(inp) : inp.value);
        if (typeof SmartSearch !== 'undefined') SmartSearch.attach(inp, { dropdown: false, items: SmartSearch.cached(() => SmartSearch.sources.suppliers()) });
        setTimeout(() => inp.focus(), 30);
      }
    } else {
      const is = document.getElementById('pc_itemsearch');
      if (is && typeof SmartSearch !== 'undefined') {
        SmartSearch.attach(is, {
          items: SmartSearch.cached(() => SmartSearch.sources.inventory()),
          onPick: (it) => PurchaseModule.addItem(it.id),
          emptyText: 'مش موجود — دوس "➕ صنف جديد"'
        });
      }
      PurchaseModule._payHint();
    }
  },

  _renderSupList: (q) => {
    const box = document.getElementById('pc_suplist'); if (!box) return;
    const S = Core.get();
    const list = ((typeof Privacy !== 'undefined') ? Privacy.filter(S.customers || []) : (S.customers || [])).filter(c => c.type === 'الموردين')
      .map(c => ({ c, s: (typeof SmartSearch !== 'undefined') ? SmartSearch.score(q, [c.name, c.phone], SmartSearch.boostOf('supplier', c.id)) : 1 }))
      .filter(x => x.s >= 0).sort((a, b) => b.s - a.s).slice(0, 40);
    box.innerHTML = list.length ? list.map(({ c }) => `
      <button type="button" onclick="PurchaseModule.pickSupplier(${c.id})"
        style="display:flex;width:100%;align-items:center;gap:10px;text-align:right;border:1px solid var(--border,#e5e7eb);background:var(--bg-elevated,#f8fafc);border-radius:10px;padding:10px 12px;margin-bottom:6px;cursor:pointer;font-family:inherit;color:inherit;">
        <span style="font-size:22px;">🚚</span>
        <div style="flex:1;"><div style="font-weight:800;">${UI.esc(c.name)}</div><div style="font-size:11.5px;color:var(--text-secondary);">${UI.esc(c.phone || '')}</div></div>
        <span style="font-size:12px;color:var(--text-secondary);">${PurchaseModule.supplierItems(c.id).length} صنف</span>
      </button>`).join('')
      : '<div style="text-align:center;padding:16px;color:var(--text-secondary);">مفيش موردين — ضيف مورد الأول</div>';
  },

  pickSupplier: (id) => {
    PurchaseModule._st.supId = id;
    if (typeof SmartSearch !== 'undefined') SmartSearch.bump('supplier', id);
    PurchaseModule._paint();
  },

  /* ============================================================
     💾 الحفظ
     ============================================================ */
  save: () => {
    PurchaseModule._readLines();
    const st = PurchaseModule._st;
    const S = Core.get();
    const sup = PurchaseModule._sup();
    if (!sup) return UI.toast('اختار المورد', 'error');
    const lines = st.lines.map(l => ({ ...l, qty: Units._r(l.qty, 3), cost: Units._r(l.cost, 4) }));
    if (!lines.length) return UI.toast('الفاتورة فاضية', 'error');
    const bad = lines.find(l => !(l.qty > 0));
    if (bad) return UI.toast(`اكتب كمية "${bad.name}"`, 'error');
    const noCost = lines.find(l => !(l.cost > 0));
    if (noCost && !UI.confirm(`"${noCost.name}" مالوش سعر شراء — تكمّل كأنه ببلاش؟`)) return;

    // 🔢 V19: الرقم الشاذ لازم يتأكد قبل الحفظ (مايعدّيش من غير ما حد يشوفه)
    for (const l of lines) {
      for (const x of PurchaseModule._odd(l)) {
        const what = x.field === 'qty' ? 'كمية' : 'سعر';
        const nowTxt = x.field === 'qty' ? NumField.qtyWords(x.now, l.unit) : NumField.fmt(x.now, 2) + ' ج';
        const lastTxt = x.field === 'qty' ? NumField.qtyWords(x.last, l.unit) : NumField.fmt(x.last, 2) + ' ج';
        if (!UI.confirm(`⚠️ راجع ${what} "${l.name}"\n\nاللى مكتوب: ${nowTxt}\nآخر مرة: ${lastTxt}\n\nالإجمالى: ${NumField.qtyWords(l.qty, l.unit)} × ${NumField.fmt(l.cost, 2)} ج = ${NumField.fmt(l.qty * l.cost, 2)} ج\n\nمتأكد إن الرقم صح؟`)) return;
      }
    }

    const total = PurchaseModule._r(lines.reduce((a, l) => a + l.qty * l.cost, 0));
    const paid = Math.min(total, Math.max(0, PurchaseModule._r(st.paid)));
    const method = st.method || 'cash';
    if (paid > 0 && method !== 'external' && !PayMethods.canDebit(method, paid)) {
      return UI.toast(`رصيد ${PayMethods.shortName(method)} مش كفاية (المتاح ${UI.cur(PayMethods.getBalance(method))})`, 'error');
    }

    // ⚛️ لو حصل أى خطأ نرجّع كل حاجة
    const snap = JSON.stringify({ inventory: S.inventory, inbound: S.inbound, supplies: S.supplies, cashMoves: S.cashMoves,
      expenses: S.expenses, safeBalance: S.safeBalance, methodBalances: S.methodBalances, supplierLedger: S.supplierLedger, nextIds: S.nextIds });
    try {
      const now = new Date().toISOString();
      const supplyId = S.nextIds.sup++;
      const items = [];
      lines.forEach(l => {
        const it = S.inventory.find(x => x.id === l.id);
        if (!it) return;
        const baseQty = Units._r(l.qty * l.factor, 3);
        const baseCost = l.factor ? l.cost / l.factor : l.cost;
        Units.receive(it, baseQty, baseCost);            // 💰 المتوسط المرجّح
        if (!Array.isArray(it.suppliers)) it.suppliers = [];
        if (!it.suppliers.includes(sup.id)) it.suppliers.push(sup.id);
        S.inbound.push({ name: it.name, qty: baseQty, price: Units._r(baseCost, 4), date: now, source: 'purchase', refId: supplyId, by: Auth.userName ? Auth.userName() : '' });
        items.push({ id: it.id, name: it.name, qty: l.qty, unit: l.unit, factor: l.factor, buyPrice: l.cost });
      });

      const record = {
        id: supplyId, kind: 'invoice', supplierId: sup.id, supplierName: sup.name, items,
        productName: items.map(i => i.name).join('، '),
        qty: Units._r(items.reduce((a, i) => a + i.qty, 0), 3),
        total, paid, remaining: PurchaseModule._r(total - paid), payMode: paid > 0 ? method : null,
        note: st.note || '', date: now, userId: Auth.userName ? Auth.userName() : 'admin'
      };
      S.supplies.push(record);

      if (paid > 0) {
        if (method !== 'external') {
          PayMethods.debit(method, paid, { type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `فاتورة شراء #${supplyId} من ${sup.name} — ${PayMethods.shortName(method)}`,
            extra: { refType: 'supply', refId: supplyId, supplierId: sup.id } });
          if (!S.nextIds.exp) S.nextIds.exp = 1;
          S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `فاتورة شراء #${supplyId} من ${sup.name} (${PayMethods.shortName(method)})`,
                            amount: paid, payMethod: method, date: now, refType: 'supply', refId: supplyId });
        } else {
          PayMethods.external('out', paid, { type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `فاتورة شراء #${supplyId} من ${sup.name} — دفع خارجي`, extra: { refType: 'supply', refId: supplyId, supplierId: sup.id } });
        }
      }
      SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: `فاتورة شراء #${supplyId} (${items.length} صنف)`,
                                 credit: total, debit: paid, refType: 'supply', refId: supplyId, date: now });

      Core.log('فاتورة شراء', `#${supplyId} من ${sup.name}: ${UI.cur(total)} — مدفوع ${UI.cur(paid)}`);
      Core.save();
      // 📦 V10: حجوزات كانت مستنية الأصناف دى؟
      if (typeof Layaway !== 'undefined') Layaway.onStockArrived(items.map(i => i.id));
      UI.toast(`✅ اتسجلت فاتورة الشراء #${supplyId} — المخزون زاد`, 'success');
      PurchaseModule.close();
      // 🏷️ V10: باركود للبضاعة اللى دخلت؟
      if (typeof Labels !== 'undefined' && (Labels.cfg().type || items.some(i => { const it = S.inventory.find(x => x.id === i.id); return it && !it.barcode; })))
        setTimeout(() => { if (UI.confirm('🏷️ تطبع باركود للبضاعة اللى دخلت؟')) Labels.openForSupply(supplyId); }, 350);

      // 📲 حدث واتساب (لو مفعّل للمورد) — وبلاغ العملاء المستنيين صنف (الدفعة التانية)
      if (typeof WaEvents !== 'undefined') WaEvents.fire('purchaseInvoice', { supply: record, supplier: sup });
      const active = document.querySelector('.page.active')?.id;
      if (active === 'page-inventory' && typeof InventoryModule !== 'undefined') InventoryModule.render();
      else if (active === 'page-suppliers' && typeof SuppliersModule !== 'undefined') SuppliersModule.render();
      else if (active === 'page-dashboard' && typeof DashboardModule !== 'undefined') DashboardModule.render();
      return record;
    } catch (err) {
      console.error('[Purchase] rollback', err);
      Object.assign(S, JSON.parse(snap));
      UI.toast('❌ حصل خطأ — اتلغت الفاتورة ومفيش حاجة اتغيّرت', 'error');
      return null;
    }
  }
};

if (typeof window !== 'undefined') window.PurchaseModule = PurchaseModule;
