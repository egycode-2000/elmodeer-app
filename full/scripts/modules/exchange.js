/* ============================================================
   exchange.js — التبديل (V10)
   ============================================================
   العميل بيرجّع حاجة وياخد حاجة تانية فى عملية واحدة:
     • اللى راجع ← بيرجع المخزن (أو يتسجّل تالف)
     • اللى خده ← بيتخصم من المخزن
     • الفرق:  العميل يدفع  ← كاش/فودافون… (أو على حسابه لو مسجّل)
               نرجّعله      ← يتحط فى حسابه، أو يترد كاش (🔑 كود المدير)
   بيتسجّل "مرتجع" + "فاتورة" مربوطين ببعض عشان التقارير والأرباح
   والوردية والكشف يفضلوا مظبوطين — ومعاهم إيصال تبديل واحد مفسّر.
   ============================================================ */
'use strict';

const Exchange = {
  _st: null,

  all: () => { const S = Core.get(); if (!Array.isArray(S.exchanges)) S.exchanges = []; return S.exchanges; },

  open: async (customerId, invoiceId) => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('sell')) return UI.toast('مالكش صلاحية البيع', 'error');
    Exchange._st = { custId: customerId || 0, invId: invoiceId || null, back: [], out: [], method: 'cash', settle: 'cash', restock: true };
    if (invoiceId) Exchange.pickInvoice(invoiceId, true);
    Exchange._paint();
  },
  close: () => { document.getElementById('exchangeModal')?.remove(); Exchange._st = null; },

  _r: (n) => Math.round((parseFloat(n) || 0) * 100) / 100,
  _unitOf: (item, key) => Units.find(item, key || 'base'),

  pickCustomer: (id) => { Exchange._read(); Exchange._st.custId = parseInt(id) || 0; Exchange._st.invId = null; Exchange._paint(); },
  pickInvoice: (invId, silent) => {
    const st = Exchange._st, S = Core.get();
    const inv0 = (S.invoices || []).find(v => v.id === invId); if (!inv0) return;
    const inv = InvoiceBook.view(inv0);   // ✏️ V19.6: الفاتورة بعد التعديل
    const ret = InvoiceBook.returnedByLine(invId), packs = new Map(InvoiceBook.bundlesOf(invId).map(g => [g.k, g])), seen = new Set();
    st.invId = invId; st.custId = inv.customerId || 0;
    // 🔒 V19.6: أقصى كمية = الباقى (المُباع − اللى اترجع قبل كده) • السعر = سعر الفاتورة (قاعدة 16)
    // 🎁 V20.6: الباكج يتبدّل كله، أو صنف منه بس — وسعره المقترح يتغيّر (مفتاح bundleFreePrice)
    st.back = [];
    (inv.items || []).filter(l => l.id).forEach(l => {
      const t = Bundles.isLine(l) ? l.bundle : null, was = ret.get(l.ln) || 0, left = InvoiceBook._q(Math.max(0, l.qty - was));
      if (t && !seen.has(t.k)) {
        seen.add(t.k); const g = packs.get(t.k);
        st.back.push({ bundleKey: t.k, fromInv: invId, id: 0, name: `${Bundles.ICON} ${t.name}`, note: Bundles.partOn() ? '' : g.partsText, unitKey: 'base', unit: Bundles.UNIT, factor: 1,
          qty: '', price: g.price, max: g.left, sold: g.n, was: 0, invPrice: g.price, locked: !Bundles.freePrice() });
      }
      if (t && !Bundles.partOn()) return;
      st.back.push({ id: l.id, ln: l.ln, fromInv: invId, sub: !!t, name: l.name, note: '', unitKey: (l.unitKey || 'base'), unit: l.unit || '', factor: l.factor || 1, lineFactor: l.factor || 1,
        qty: '', price: InvoiceBook._m(InvoiceBook._p(l.sellPrice)), max: left, sold: l.qty, was, invPrice: l.sellPrice, locked: t ? !Bundles.freePrice() : true });
    });
    if (!silent) Exchange._paint();
  },

  addLine: (side, itemId) => {
    Exchange._read();
    const st = Exchange._st, S = Core.get();
    const it = S.inventory.find(i => i.id === parseInt(itemId)); if (!it) return;
    const u = Units.list(it)[0];
    const line = { id: it.id, name: it.name, unitKey: u.key, unit: u.name, factor: 1, qty: 1, price: it.openPrice ? '' : u.price };
    st[side].push(line);
    Exchange._paint();
  },
  /* 🔒 V19.6: فك قفل سعر الراجع بكود المدير */
  unlockPrice: async (i) => {
    Exchange._read();
    const l = Exchange._st && Exchange._st.back[i]; if (!l) return;
    if (!(await Auth.gate(`تبديل: تغيير سعر "${l.name}" الراجع عن سعر الفاتورة`))) return;
    l.locked = false; l.ok = true; l.invPrice = null;
    Exchange._paint();
  },
  rmLine: (side, i) => { Exchange._read(); Exchange._st[side].splice(i, 1); Exchange._paint(); },
  setUnit: (side, i, key) => {
    Exchange._read();
    const l = Exchange._st[side][i]; const it = Core.get().inventory.find(x => x.id === l.id); if (!it) return;
    const u = Units.find(it, key);
    Object.assign(l, { unitKey: u.key, unit: u.name, factor: u.factor || 1,
      price: l.fromInv && l.invPrice != null ? Exchange._r(l.invPrice * (u.factor || 1) / (l.lineFactor || 1)) : it.openPrice ? l.price : u.price });   // V20.6: الراجع من فاتورة بسعرها مهما كانت الوحدة
    Exchange._paint();
  },

  _read: () => {
    const st = Exchange._st; if (!st) return;
    ['back', 'out'].forEach(side => document.querySelectorAll(`.ex-${side}`).forEach(row => {
      const l = st[side][parseInt(row.dataset.i)]; if (!l) return;
      const q = row.querySelector('.ex-qty'), p = row.querySelector('.ex-price');
      if (q) l.qty = q.value; if (p) l.price = p.value;
    }));
    const m = document.getElementById('ex_method'); if (m) st.method = m.value;
    const rs = document.getElementById('ex_restock'); if (rs) st.restock = rs.checked;
    const nt = document.getElementById('ex_note'); if (nt) st.note = nt.value;
  },
  setSettle: (v) => { Exchange._read(); Exchange._st.settle = v; Exchange._st._touched = true; Exchange._paint(); },

  totals: () => {
    const st = Exchange._st;
    const sum = (arr) => Exchange._r(arr.reduce((a, l) => a + (parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0), 0));
    const R = sum(st.back), N = sum(st.out);
    return { R, N, diff: Exchange._r(N - R) };
  },
  _live: () => {
    Exchange._read();
    const t = Exchange.totals(), M = Explain.money;
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('ex_R', M(t.R)); set('ex_N', M(t.N));
    set('ex_diff', t.diff > 0.01 ? `العميل يدفع ${M(t.diff)}` : t.diff < -0.01 ? `نرجّع للعميل ${M(-t.diff)}` : 'مفيش فرق — تبديل رأس برأس');
    const box = document.getElementById('ex_settle_box');
    if (box && (box.dataset.sign !== String(Math.sign(Math.round(t.diff * 100))))) Exchange._paint();
  },

  _modal: (inner) => {
    document.getElementById('exchangeModal')?.remove();
    const m = document.createElement('div');
    m.id = 'exchangeModal'; m.className = 'modal-overlay'; m.style.zIndex = '99990';
    m.innerHTML = `<div class="login-card" style="max-width:940px;width:min(940px,97vw);text-align:right;max-height:95vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
  },

  _lines: (side) => {
    const st = Exchange._st, S = Core.get();
    return st[side].map((l, i) => {
      const it = S.inventory.find(x => x.id === l.id);
      const units = it ? Units.list(it) : [];
      return `<tr class="ex-${side}" data-i="${i}">
        <td${l.sub ? ' class="bn-ex-sub"' : ''}><b>${UI.esc(l.name)}</b>${l.note ? `<div class="bn-sub">${UI.esc(l.note)}</div>` : ''}${side === 'out' && it ? `<div style="font-size:10.5px;color:var(--text-secondary);">فى المخزن: ${UI.esc(Units.fmtQty(it))}</div>` : ''}${l.sold != null ? `<div style="font-size:10.5px;color:var(--text-secondary);">اشترى ${UI.esc(Explain.qty(l.sold))}${l.was ? ` • اترجع ${UI.esc(Explain.qty(l.was))}` : ''} • <b style="color:var(--text-primary);">الباقى ${UI.esc(Explain.qty(l.max))}</b></div>` : ''}</td>
        <td>${units.length > 1 ? `<select class="form-select form-input-sm" onchange="Exchange.setUnit('${side}',${i},this.value)">${units.map(u => `<option value="${u.key}" ${u.key === l.unitKey ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select>` : UI.esc(l.unit || '')}</td>
        <td><input type="number" min="0" step="any" class="form-input form-input-sm ex-qty" value="${UI.esc(l.qty)}" style="width:70px;text-align:center;font-weight:800;" oninput="Exchange._live()"></td>
        <td>${side === 'back' && l.locked ? `<div style="display:flex;gap:3px;align-items:center;justify-content:center;"><input type="number" class="form-input form-input-sm ex-price" value="${UI.esc(l.price)}" readonly title="سعر الراجع = سعره فى الفاتورة — تغييره محتاج كود المدير" style="width:76px;text-align:center;background:var(--bg-elevated);"><button type="button" class="btn btn-secondary btn-sm" style="padding:2px 6px;" title="تغيير السعر (كود المدير)" onclick="Exchange.unlockPrice(${i})">🔒</button></div>` : `<input type="number" min="0" step="any" class="form-input form-input-sm ex-price" value="${UI.esc(l.price)}" style="width:86px;text-align:center;" oninput="Exchange._live()">`}</td>
        <td><button class="btn btn-secondary btn-sm" onclick="Exchange.rmLine('${side}',${i})">🗑️</button></td></tr>`;
    }).join('');
  },

  _paint: () => {
    const st = Exchange._st; if (!st) return;
    const S = Core.get(), M = Explain.money;
    const cust = st.custId ? S.customers.find(c => c.id === st.custId) : null;
    const custs = (S.customers || []).filter(c => c.type !== Core.SUPPLIER_TYPE && (typeof Privacy === 'undefined' || Privacy.level(c) !== 'full'));
    const invs = st.custId ? (S.invoices || []).filter(v => v.customerId === st.custId).slice(-8).reverse() : [];
    const allItems = (S.inventory || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const t = Exchange.totals();
    const sign = Math.sign(Math.round(t.diff * 100));
    // الافتراضى: العميل بيدفع الفرق كاش • الفرق اللى ليه يتحط فى حسابه (من غير كود مدير)
    if (!st._touched) st.settle = (sign < 0 && cust) ? 'account' : 'cash';
    if (!cust) st.settle = 'cash';
    const table = (side, title, hint) => `
      <div class="card" style="padding:10px;margin:0;">
        <b style="font-size:15px;">${title}</b> <span style="font-size:12px;color:var(--text-secondary);">${hint}</span>
        <select class="form-select form-input-sm" style="margin:6px 0;" onchange="if(this.value)Exchange.addLine('${side}',this.value)">
          <option value="">➕ ضيف صنف…</option>${allItems.filter(i => side === 'back' || i.qty > 0).map(i => `<option value="${i.id}">${UI.esc(i.name)}</option>`).join('')}</select>
        <div class="table-wrapper"><table style="font-size:12.5px;"><thead><tr><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th></th></tr></thead>
          <tbody>${Exchange._lines(side) || '<tr><td colspan="5" class="text-center py-3 text-gray-400">—</td></tr>'}</tbody></table></div>
      </div>`;
    let settle = '';
    if (sign > 0) settle = `
      <div style="font-weight:800;margin-bottom:6px;">العميل هيدفع الفرق:</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn ${st.settle === 'cash' ? 'btn-primary' : 'btn-secondary'}" onclick="Exchange.setSettle('cash')">💵 دفع دلوقتى</button>
        ${cust ? `<button class="btn ${st.settle === 'account' ? 'btn-primary' : 'btn-secondary'}" onclick="Exchange.setSettle('account')">📒 على حسابه</button>` : ''}
        ${st.settle === 'cash' ? `<select id="ex_method" class="form-select" style="width:auto;">${PayMethods.active().map(m => `<option value="${m.id}" ${m.id === st.method ? 'selected' : ''}>${UI.esc(m.icon || '')} ${UI.esc(m.name)}</option>`).join('')}</select>` : ''}
      </div>`;
    else if (sign < 0) settle = `
      <div style="font-weight:800;margin-bottom:6px;">الفرق اللى للعميل:</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        ${cust ? `<button class="btn ${st.settle === 'account' ? 'btn-primary' : 'btn-secondary'}" onclick="Exchange.setSettle('account')">📒 يتحط له فى حسابه</button>` : ''}
        <button class="btn ${st.settle === 'cash' ? 'btn-primary' : 'btn-secondary'}" onclick="Exchange.setSettle('cash')">💵 نرجّعهوله فلوس 🔑</button>
        ${st.settle === 'cash' ? `<select id="ex_method" class="form-select" style="width:auto;">${PayMethods.active().map(m => `<option value="${m.id}" ${m.id === st.method ? 'selected' : ''}>${UI.esc(m.icon || '')} ${UI.esc(m.name)}</option>`).join('')}</select>` : ''}
      </div>`;
    Exchange._modal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="font-size:19px;">🔄 تبديل</b><button class="btn btn-secondary btn-sm" data-esc onclick="Exchange.close()">✕</button></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
        <label class="form-label" style="margin:0;">العميل:</label>
        <select class="form-select" style="width:auto;min-width:220px;" onchange="Exchange.pickCustomer(this.value)">
          <option value="0">عميل نقدى</option>${custs.map(c => `<option value="${c.id}" ${c.id === st.custId ? 'selected' : ''}>${UI.esc(c.name)}</option>`).join('')}</select>
        ${invs.length ? `<span style="font-size:12.5px;font-weight:800;">من فاتورة:</span>${invs.map(v => `<button class="btn btn-sm ${st.invId === v.id ? 'btn-primary' : 'btn-secondary'}" onclick="Exchange.pickInvoice(${v.id})">رقم ${v.id} • ${UI.esc(Explain.date(v.date))}</button>`).join('')}` : ''}
      </div>
      <div class="grid gap-3" style="grid-template-columns:repeat(auto-fit,minmax(380px,1fr));">
        ${table('back', '↩️ راجع من العميل', 'الكمية اللى بيرجّعها')}
        ${table('out', '🛍️ هياخد بداله', 'من المخزن')}
      </div>
      <label style="display:flex;align-items:center;gap:8px;font-size:13px;margin:8px 0;"><input type="checkbox" id="ex_restock" ${st.restock ? 'checked' : ''}> اللى راجع سليم — يرجع المخزن <span style="font-size:11.5px;color:var(--text-secondary);font-weight:700;">• تعديل سعر بس (البضاعة مارجعتش فعلاً)؟ سيبها متعلّمة • لو تالف شيل العلامة</span></label>
      ${st.invId ? `<div style="font-size:11.5px;color:var(--text-secondary);font-weight:700;margin:-4px 0 6px;">🔒 سعر اللى راجع = سعره فى الفاتورة. تغييره محتاج كود المدير.${st.back.some(l => l.bundleKey) && Bundles.freePrice() ? ' 🎁 الراجع من باكج: السعر المكتوب مقترح (نصيبه من الباكج) وتقدر تغيّره.' : ''}</div>` : ''}
      <div class="grid gap-2 text-center" style="grid-template-columns:repeat(3,1fr);margin:8px 0;">
        <div class="p-2 tint-yellow rounded"><div class="text-xs">قيمة اللى راجع</div><div class="text-lg font-black" id="ex_R">${M(t.R)}</div></div>
        <div class="p-2 tint-blue rounded"><div class="text-xs">قيمة اللى خده</div><div class="text-lg font-black" id="ex_N">${M(t.N)}</div></div>
        <div class="p-2 rounded" style="background:#0f2a44;color:#fff;"><div class="text-xs" style="color:#e8d9a8;">الفرق</div><div class="text-lg font-black" id="ex_diff">${t.diff > 0.01 ? `العميل يدفع ${M(t.diff)}` : t.diff < -0.01 ? `نرجّع للعميل ${M(-t.diff)}` : 'مفيش فرق — تبديل رأس برأس'}</div></div>
      </div>
      <div id="ex_settle_box" data-sign="${sign}">${settle}</div>
      <input id="ex_note" class="form-input mt-2" placeholder="📝 ملاحظة (اختيارى) — مثلاً: المقاس مش مظبوط" value="${UI.esc(st.note || '')}">
      <button class="btn btn-primary w-full mt-3" style="font-weight:900;font-size:16px;padding:12px;" onclick="Exchange.save()">✅ سجّل التبديل</button>`);
  },

  save: async () => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return false;   // 🛡️ V19.9 (P0-1): الحفظ واقف
    if (typeof CloudGuard !== 'undefined' && !(await CloudGuard.need('returns', 'تبديل صنف'))) return false;   // ☁️ V20: والنت فاصل
    Exchange._read();
    const st = Exchange._st, S = Core.get();
    const cust = st.custId ? S.customers.find(c => c.id === st.custId) : null;
    const norm = (arr) => arr.map(l => ({ ...l, qty: Units._r(l.qty, 3), price: Exchange._r(l.price) })).filter(l => l.qty > 0);
    let back = norm(st.back); const out = norm(st.out);
    if (!back.length) return UI.toast('اختار اللى راجع من العميل', 'error');
    if (!out.length) return UI.toast('اختار اللى هياخده بداله — ولو مش هياخد حاجة اعمل مرتجع عادى', 'error');
    const bad = out.find(l => !(l.price > 0)); if (bad) return UI.toast(`اكتب سعر "${bad.name}"`, 'error');
    // 🔒 الكمية ماتزيدش عن الباقى • سعر الراجع من فاتورة = سعرها، وتغييره بكود المدير — كله فى InvoiceBook.returnPlan
    const plan = InvoiceBook.returnPlan(back.map(l => ({ ...l, returnPrice: l.price, _fromInv: l.fromInv, _priceOk: l.ok })));
    if (!plan.ok) return UI.toast(plan.msg, 'error');
    if (plan.ask.length) {
      const a = plan.ask[0];
      if (!(await Auth.gate(a.over ? `تبديل: اللى راجع من "${a.name}" بـ ${Explain.money(a.price)} وتمنه ${Explain.money(a.was)} بس` : `تبديل: سعر "${a.name}" الراجع ${Explain.money(a.price)} بدل ${Explain.money(a.was)} (سعر الفاتورة)`))) return;
    }
    back = plan.lines.map(l => ({ ...l, price: l.returnPrice }));
    for (const l of out) {
      const it = S.inventory.find(i => i.id === l.id);
      const backSame = st.restock ? back.filter(b => b.id === l.id).reduce((a, b) => a + b.qty * (b.factor || 1), 0) : 0;
      if (!it || it.qty + backSame + 0.0001 < l.qty * (l.factor || 1)) return UI.toast(`"${l.name}": المخزن مش كفاية`, 'error');
    }
    const R = Exchange._r(back.reduce((a, l) => a + l.qty * l.price, 0)), N = Exchange._r(out.reduce((a, l) => a + l.qty * l.price, 0));
    const diff = Exchange._r(N - R);
    let settle = st.settle;
    if (!cust) settle = 'cash';
    // 🔑 رد فلوس للعميل = كود المدير • فرق على الحساب = صلاحية الآجل
    if (diff < -0.01 && settle === 'cash' && !(await Auth.gate(`تبديل: رد ${Explain.money(-diff)} فلوس للعميل`))) return;
    if (diff > 0.01 && settle === 'account' && !Auth.hasPerm('sellCredit') && !(await Auth.gate(`تبديل: ${Explain.money(diff)} على حساب ${cust.name}`))) return;
    const method = st.method || 'cash';
    if (diff < -0.01 && settle === 'cash' && method !== 'external' && !PayMethods.canDebit(method, -diff)) return UI.toast(`رصيد ${PayMethods.shortName(method)} مش كفاية`, 'error');

    const snap = JSON.stringify({ inventory: S.inventory, invoices: S.invoices, returns: S.returns, exchanges: S.exchanges, cashMoves: S.cashMoves,
      safeBalance: S.safeBalance, methodBalances: S.methodBalances, contactLedger: S.contactLedger, nextIds: S.nextIds });
    try {
      const now = new Date().toISOString();
      if (!S.nextIds.exch) S.nextIds.exch = 1;
      const xId = S.nextIds.exch++;
      const by = Auth.userName();
      const custName = cust ? cust.name : 'عميل نقدى';
      // ↩️ اللى راجع
      let profitLost = 0;
      const backItems = back.map(l => {
        const it = S.inventory.find(i => i.id === l.id);
        const cost = it ? Units.costOf(it, { factor: l.factor || 1 }) : 0;
        profitLost += st.restock ? Math.max(0, l.price - cost) * l.qty : l.price * l.qty;
        if (it && st.restock) it.qty = Units._r((it.qty || 0) + l.qty * (l.factor || 1), 3);
        return { id: l.id, name: l.name, qty: l.qty, sellPrice: l.price, buyPrice: cost, unit: l.unit, factor: l.factor || 1,
          ...(l.ln ? { ln: l.ln } : {}), ...(l.bundle ? { bundle: l.bundle } : {}), ...(l.fromBundle ? { fromBundle: l.fromBundle } : {}) };
      });
      const retId = S.nextIds.ret++;
      S.returns.push({ id: retId, date: now, customerId: st.custId || 0, customerName: cust ? cust.name : '', invoiceId: st.invId || null, items: backItems,
        qty: backItems.reduce((a, i) => a + i.qty, 0), amount: R, mode: 'exchange', refundMethod: null, restock: st.restock, reason: 'تبديل',
        profitLost: Exchange._r(profitLost), productName: Bundles.view(backItems).map(i => i.name).join('، '), exchangeId: xId, by });
      // 🛍️ اللى خده
      const outItems = out.map(l => {
        const it = S.inventory.find(i => i.id === l.id);
        it.qty = Units._r(it.qty - l.qty * (l.factor || 1), 3);   // V19.9 (P1-11): اتفحص فوق — مفيش قص صامت على صفر
        return { id: l.id, name: l.name, qty: l.qty, sellPrice: l.price, buyPrice: Units.costOf(it, { factor: l.factor || 1 }), unit: l.unit, unitKey: l.unitKey, factor: l.factor || 1 };
      });
      const cashIn = diff > 0.01 && settle === 'cash' ? diff : 0;
      const refund = diff < -0.01 && settle === 'cash' ? -diff : 0;
      const oldDebt = cust ? ContactLedger.calculateBalance(cust.id) : 0;
      const invId = S.nextIds.inv++;
      const exchCredit = Math.min(R, N);
      S.invoices.push({ id: invId, customerId: st.custId || 0, customerName: custName, items: outItems, total: N, oldDebt,
        paid: Exchange._r(exchCredit + cashIn), payments: cashIn ? [{ methodId: method, amount: cashIn }] : [], exchangeCredit: exchCredit,
        remainingDebt: Exchange._r(Math.max(0, oldDebt + N - R - cashIn + refund)), date: now, by, exchangeId: xId, returnId: retId });
      if (cashIn) PayMethods.credit(method, cashIn, { type: 'فرق تبديل', kind: 'sale-payment', date: now,
        description: `فرق تبديل رقم ${xId} — ${custName} — ${PayMethods.shortName(method)}`, extra: { refType: 'invoice', refId: invId, customerId: st.custId || 0 } });
      if (refund) {
        if (method === 'external') PayMethods.external('out', refund, { type: 'رد فرق تبديل', kind: 'return-refund', date: now, description: `رد فرق تبديل رقم ${xId} — ${custName}` });
        else PayMethods.debit(method, refund, { type: 'رد فرق تبديل', kind: 'return-refund', date: now,
          description: `رد فرق تبديل رقم ${xId} — ${custName} — ${PayMethods.shortName(method)}`, extra: { refType: 'return', refId: retId } });
      }
      // 📒 الكشف
      if (cust) {
        ContactLedger.ensureMigrated(cust.id);
        const itTxt = (arr) => Bundles.view(arr).map(i => `${Explain.qty(i.qty)} ${i.unit} ${i.name}`).join('، ');
        ContactLedger.addEntry({ contactId: cust.id, type: 'saleReturn', description: `مرتجع #${retId} (تبديل رقم ${xId}): ${itTxt(backItems)}`, debit: 0, credit: R, refType: 'return', refId: retId, category: cust.type, date: now });
        ContactLedger.addEntry({ contactId: cust.id, type: 'sale', description: `فاتورة بيع #${invId} (تبديل رقم ${xId})`, debit: N, credit: 0, refType: 'invoice', refId: invId, category: cust.type, date: now });
        if (cashIn) ContactLedger.addEntry({ contactId: cust.id, type: 'payment', description: `دفعة على فاتورة #${invId} (فرق تبديل)`, debit: 0, credit: cashIn, refType: 'invoice', refId: invId, category: cust.type, date: now });
        if (refund) ContactLedger.addEntry({ contactId: cust.id, type: 'pay', description: `رد فرق تبديل رقم ${xId} — ${PayMethods.shortName(method)}`, debit: refund, credit: 0, refType: 'return', refId: retId, category: cust.type, date: now });
        cust.transactions = cust.transactions || [];
        cust.transactions.push({ type: `تبديل رقم ${xId}`, total: N, paid: R + cashIn - refund, date: now });
      }
      const rec = { id: xId, customerId: st.custId || 0, customerName: custName, returnId: retId, invoiceId: invId, fromInvoice: st.invId || null,
        back: backItems, out: outItems, returned: R, taken: N, diff, cashIn, refund, toAccount: Exchange._r(Math.abs(diff) - cashIn - refund),
        method: cashIn || refund ? method : null, restock: st.restock, date: now, by, note: (st.note || '').trim() };
      Exchange.all().push(rec);
      Core.log('تبديل', `رقم ${xId} — ${custName}: راجع ${Explain.money(R)} • خد ${Explain.money(N)} • ${diff > 0.01 ? 'دفع ' + Explain.money(diff) : diff < -0.01 ? 'ليه ' + Explain.money(-diff) : 'رأس برأس'}`);
      Core.save();
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      Exchange.close();
      UI.toast(`✅ اتسجّل التبديل رقم ${xId}`, 'success');
      if (st.restock && typeof Layaway !== 'undefined') Layaway.onStockArrived(backItems.map(i => i.id));
      if (cust && typeof WaEvents !== 'undefined') setTimeout(() => WaEvents.fire('exchangeReceipt', { exchange: rec }), 300);
      if (typeof SalesModule !== 'undefined' && document.querySelector('#page-sales.active')) SalesModule.render();
      return rec;
    } catch (e) {
      Object.assign(S, JSON.parse(snap));
      console.error('[Exchange]', e);
      UI.toast('❌ حصل خطأ — مااتسجّلش حاجة: ' + e.message, 'error');
      return null;
    }
  },

  /* 📲 إيصال التبديل المفسّر — الكلام من الإعدادات (exchange-template.js) */
  text: (x) => ExchangeTemplate.render(x)
};

if (typeof window !== 'undefined') window.Exchange = Exchange;
