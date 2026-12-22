/* ============================================================
   purchase-return.js — مرتجع المشتريات (V10)
   ============================================================
   بضاعة راجعة للمورد (عيب، زيادة، غلط فى الطلب):
     • من فاتورة شراء (بيقترح الأصناف وسعرها والكمية اللى تترجع)
       أو أصناف من غير فاتورة
     • المخزون بينقص، والتكلفة بتتظبط بالمتوسط المرجّح
       (لو رجّعت بسعر غير متوسطك، الباقى تكلفته بتتعدّل صح)
     • التسوية: يتخصم من حساب المورد (الافتراضى) — أو "استلمت فلوس"
       فتدخل الحساب اللى تختاره
   ============================================================ */
'use strict';

const PurchaseReturn = {
  _st: null,

  all: () => { const S = Core.get(); if (!Array.isArray(S.purchaseReturns)) S.purchaseReturns = []; return S.purchaseReturns; },
  suppliers: () => (Core.get().customers || []).filter(c => c.type === Core.SUPPLIER_TYPE),

  open: async (supId, supplyId) => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageSuppliers') && !(await Auth.gate('مرتجع مشتريات'))) return;
    PurchaseReturn._st = { supId: supId || null, supplyId: supplyId || null, lines: [], settle: 'account', method: 'cash', note: '' };
    if (supplyId) PurchaseReturn.pickSupply(supplyId, true);
    PurchaseReturn._paint();
  },
  close: () => { document.getElementById('purchaseReturnModal')?.remove(); PurchaseReturn._st = null; },

  _r: (n, d) => Units._r(n, d == null ? 2 : d),

  /* اللى اترجع قبل كده من نفس سطر الفاتورة (بالوحدة الأساسية) */
  _returnedBase: (supplyId, itemId) => PurchaseReturn.all().filter(r => r.supplyId === supplyId)
    .reduce((a, r) => a + (r.items || []).filter(l => l.id === itemId).reduce((x, l) => x + l.qty * (l.factor || 1), 0), 0),

  pickSupplier: (id) => { PurchaseReturn._st.supId = id; PurchaseReturn._st.supplyId = null; PurchaseReturn._st.lines = []; PurchaseReturn._paint(); },

  pickSupply: (supplyId, silent) => {
    const st = PurchaseReturn._st, S = Core.get();
    const sup = (S.supplies || []).find(x => x.id === supplyId); if (!sup) return;
    st.supplyId = supplyId; st.supId = sup.supplierId;
    const lines = Array.isArray(sup.items) && sup.items.length ? sup.items
      : [{ id: (S.inventory.find(i => i.name === sup.productName) || {}).id, name: sup.productName, qty: sup.qty, factor: 1, unit: '', buyPrice: sup.unitCost || (sup.total / (sup.qty || 1)) }];
    st.lines = lines.filter(l => l.id).map(l => {
      const it = S.inventory.find(i => i.id === l.id);
      const left = Math.max(0, (l.qty * (l.factor || 1)) - PurchaseReturn._returnedBase(supplyId, l.id));
      const u = it ? (Units.list(it).find(x => x.factor === (l.factor || 1)) || Units.list(it)[0]) : { key: 'base', name: l.unit, factor: 1 };
      return { id: l.id, name: l.name, unitKey: u.key, unit: u.name, factor: u.factor || 1, qty: '', price: l.buyPrice || 0,
               maxBase: Units._r(left, 3) };
    });
    if (!silent) PurchaseReturn._paint();
  },

  addItem: (itemId) => {
    const st = PurchaseReturn._st, S = Core.get();
    PurchaseReturn._readLines();
    const it = S.inventory.find(i => i.id === itemId); if (!it) return;
    if (st.lines.some(l => l.id === itemId)) return UI.toast('الصنف موجود فى المرتجع', 'info');
    const u = Units.list(it)[0];
    st.lines.push({ id: it.id, name: it.name, unitKey: u.key, unit: u.name, factor: 1, qty: '', price: Units._r(it.lastBuyPrice || it.buyPrice || 0, 2), maxBase: null });
    PurchaseReturn._paint();
  },
  rmLine: (i) => { PurchaseReturn._readLines(); PurchaseReturn._st.lines.splice(i, 1); PurchaseReturn._paint(); },
  setUnit: (i, key) => {
    PurchaseReturn._readLines();
    const l = PurchaseReturn._st.lines[i]; const it = Core.get().inventory.find(x => x.id === l.id); if (!it) return;
    const u = Units.find(it, key);
    const basePrice = l.price / (l.factor || 1);
    Object.assign(l, { unitKey: u.key, unit: u.name, factor: u.factor || 1, price: Units._r(basePrice * (u.factor || 1), 2) });
    PurchaseReturn._paint();
  },

  _readLines: () => {
    const st = PurchaseReturn._st; if (!st) return;
    document.querySelectorAll('.pr-line').forEach((row) => {
      const i = parseInt(row.dataset.i); const l = st.lines[i]; if (!l) return;
      l.qty = row.querySelector('.pr-qty')?.value ?? l.qty;
      l.price = row.querySelector('.pr-price')?.value ?? l.price;
    });
    const n = document.getElementById('pr_note'); if (n) st.note = n.value;
    const m = document.getElementById('pr_method'); if (m) st.method = m.value;
  },
  setSettle: (v) => { PurchaseReturn._readLines(); PurchaseReturn._st.settle = v; PurchaseReturn._paint(); },

  _total: () => PurchaseReturn._r((PurchaseReturn._st.lines || []).reduce((a, l) => a + (parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0), 0)),
  _live: () => { PurchaseReturn._readLines(); const el = document.getElementById('pr_total'); if (el) el.textContent = Explain.money(PurchaseReturn._total()); },

  _modal: (inner) => {
    document.getElementById('purchaseReturnModal')?.remove();
    const m = document.createElement('div');
    m.id = 'purchaseReturnModal'; m.className = 'modal-overlay'; m.style.zIndex = '99990';
    m.innerHTML = `<div class="login-card" style="max-width:860px;width:min(860px,97vw);text-align:right;max-height:95vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
  },

  _paint: () => {
    const st = PurchaseReturn._st; if (!st) return;
    const S = Core.get(), M = Explain.money;
    const head = `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
      <b style="font-size:19px;">🔙 مرتجع مشتريات</b><button class="btn btn-secondary btn-sm" data-esc onclick="PurchaseReturn.close()">✕</button></div>`;
    if (!st.supId) {
      const sups = PurchaseReturn.suppliers();
      return PurchaseReturn._modal(`${head}
        <div style="font-weight:800;margin-bottom:8px;">البضاعة راجعة لمين؟</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:8px;">
          ${sups.map(c => `<button class="btn btn-secondary" style="text-align:right;padding:12px;" onclick="PurchaseReturn.pickSupplier(${c.id})">🚚 <b>${UI.esc(c.name)}</b></button>`).join('') || '<div style="color:var(--text-secondary);">مفيش موردين متسجّلين</div>'}
        </div>`);
    }
    const sup = S.customers.find(c => c.id === st.supId);
    const supplies = (S.supplies || []).filter(x => x.supplierId === st.supId).slice().sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 12);
    const lines = st.lines.map((l, i) => {
      const it = S.inventory.find(x => x.id === l.id);
      const units = it ? Units.list(it) : [];
      const max = l.maxBase != null ? `<div style="font-size:10.5px;color:var(--text-secondary);">يترجع لحد ${UI.esc(Units.fmtQty(Object.assign({}, it, { qty: l.maxBase })))}</div>` : '';
      return `<tr class="pr-line" data-i="${i}">
        <td><b>${UI.esc(l.name)}</b><div style="font-size:10.5px;color:var(--text-secondary);">فى المخزن: ${it ? UI.esc(Units.fmtQty(it)) : '—'}</div></td>
        <td>${units.length > 1 ? `<select class="form-select form-input-sm" onchange="PurchaseReturn.setUnit(${i}, this.value)">${units.map(u => `<option value="${u.key}" ${u.key === l.unitKey ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select>` : UI.esc(l.unit || '')}</td>
        <td><input type="number" min="0" step="any" class="form-input form-input-sm pr-qty" value="${UI.esc(l.qty)}" style="width:80px;text-align:center;font-weight:800;" oninput="PurchaseReturn._live()">${max}</td>
        <td><input type="number" min="0" step="any" class="form-input form-input-sm pr-price" value="${UI.esc(l.price)}" style="width:90px;text-align:center;" oninput="PurchaseReturn._live()"></td>
        <td><button class="btn btn-secondary btn-sm" onclick="PurchaseReturn.rmLine(${i})">🗑️</button></td></tr>`;
    }).join('');
    const supItems = (typeof PurchaseModule !== 'undefined' ? PurchaseModule.supplierItems(st.supId) : []).filter(x => !st.lines.some(l => l.id === x.item.id));
    PurchaseReturn._modal(`${head}
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
        <span style="font-size:16px;">🚚 <b>${UI.esc(sup ? sup.name : '')}</b></span>
        <button class="btn btn-secondary btn-sm" onclick="PurchaseReturn.pickSupplier(null)">🔄 غيّر المورد</button>
      </div>
      <div style="font-weight:800;margin-bottom:6px;">📄 من فاتورة شراء (اختيارى):</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
        ${supplies.map(x => `<button class="btn btn-sm ${st.supplyId === x.id ? 'btn-primary' : 'btn-secondary'}" onclick="PurchaseReturn.pickSupply(${x.id})">رقم ${x.id} • ${UI.esc(Explain.date(x.date))} • ${M(x.total || 0)}</button>`).join('') || '<span style="color:var(--text-secondary);font-size:13px;">مفيش فواتير شراء من المورد ده</span>'}
        ${st.supplyId ? `<button class="btn btn-sm btn-secondary" onclick="PurchaseReturn._st.supplyId=null;PurchaseReturn._st.lines=[];PurchaseReturn._paint()">✖ من غير فاتورة</button>` : ''}
      </div>
      ${!st.supplyId && supItems.length ? `<div style="font-weight:800;margin-bottom:6px;">📦 أصناف المورد — اضغط على الصنف:</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${supItems.slice(0, 30).map(x => `<button class="btn btn-secondary btn-sm" onclick="PurchaseReturn.addItem(${x.item.id})">${UI.esc(x.item.name)}</button>`).join('')}</div>` : ''}
      <div class="table-wrapper"><table>
        <thead><tr><th>الصنف</th><th>الوحدة</th><th>الكمية الراجعة</th><th>سعر الوحدة</th><th></th></tr></thead>
        <tbody>${lines || '<tr><td colspan="5" class="text-center py-4 text-gray-400">اختار فاتورة أو أصناف</td></tr>'}</tbody></table></div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin:10px 0;font-size:16px;">
        <span>إجمالى المرتجع:</span><b id="pr_total" style="font-size:22px;">${M(PurchaseReturn._total())}</b></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
        <button class="btn ${st.settle === 'account' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;" onclick="PurchaseReturn.setSettle('account')">📒 يتخصم من حسابه</button>
        <button class="btn ${st.settle === 'cash' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;" onclick="PurchaseReturn.setSettle('cash')">💵 استلمت فلوس</button>
      </div>
      ${st.settle === 'cash' ? `<select id="pr_method" class="form-select mb-2">${PayMethods.active().map(m => `<option value="${m.id}" ${m.id === st.method ? 'selected' : ''}>${UI.esc(m.icon || '')} ${UI.esc(m.name)}</option>`).join('')}</select>` : ''}
      <input type="text" id="pr_note" class="form-input mb-2" placeholder="السبب (اختيارى): عيب صناعة، زيادة عن الطلب…" value="${UI.esc(st.note || '')}">
      <button class="btn btn-primary w-full" style="font-weight:900;font-size:16px;padding:12px;" onclick="PurchaseReturn.save()">✅ سجّل المرتجع</button>`);
  },

  save: () => {
    PurchaseReturn._readLines();
    const st = PurchaseReturn._st, S = Core.get();
    const sup = S.customers.find(c => c.id === st.supId);
    if (!sup) return UI.toast('اختار المورد', 'error');
    const lines = st.lines.map(l => ({ ...l, qty: Units._r(l.qty, 3), price: Units._r(l.price, 4) })).filter(l => l.qty > 0);
    if (!lines.length) return UI.toast('اكتب الكمية الراجعة', 'error');
    for (const l of lines) {
      const it = S.inventory.find(i => i.id === l.id);
      const base = Units._r(l.qty * (l.factor || 1), 3);
      if (!it) return UI.toast(`الصنف "${l.name}" مش موجود`, 'error');
      if (base > (it.qty || 0) + 0.0001) return UI.toast(`"${l.name}": المخزن فيه ${Units.fmtQty(it)} بس`, 'error');
      if (l.maxBase != null && base > l.maxBase + 0.0001) return UI.toast(`"${l.name}": من الفاتورة دى يترجع لحد ${Units.fmtQty(Object.assign({}, it, { qty: l.maxBase }))}`, 'error');
    }
    const total = PurchaseReturn._r(lines.reduce((a, l) => a + l.qty * l.price, 0));
    const snap = JSON.stringify({ inventory: S.inventory, inbound: S.inbound, supplierLedger: S.supplierLedger, cashMoves: S.cashMoves,
      safeBalance: S.safeBalance, methodBalances: S.methodBalances, purchaseReturns: S.purchaseReturns, nextIds: S.nextIds });
    try {
      const now = new Date().toISOString();
      if (!S.nextIds.pret) S.nextIds.pret = 1;
      const id = S.nextIds.pret++;
      const items = [];
      lines.forEach(l => {
        const it = S.inventory.find(i => i.id === l.id);
        const base = Units._r(l.qty * (l.factor || 1), 3);
        const baseCost = l.price / (l.factor || 1);
        // 💰 المتوسط المرجّح بعد ما البضاعة تطلع بسعرها
        const left = Units._r((it.qty || 0) - base, 3);
        if (left > 0.0001) {
          const nc = ((it.qty || 0) * (it.buyPrice || 0) - base * baseCost) / left;
          if (nc > 0) it.buyPrice = Units._r(nc, 4);
        }
        it.qty = Math.max(0, left);
        S.inbound.push({ name: it.name, itemId: it.id, qty: -base, price: Units._r(baseCost, 4), date: now, source: 'purchaseReturn', refId: id, by: Auth.userName() });
        items.push({ id: it.id, name: it.name, qty: l.qty, unit: l.unit, factor: l.factor || 1, price: l.price });
      });
      const rec = { id, supplierId: sup.id, supplierName: sup.name, supplyId: st.supplyId || null, items, total,
                    settle: st.settle, method: st.settle === 'cash' ? st.method : null, note: st.note || '', date: now, by: Auth.userName() };
      PurchaseReturn.all().push(rec);
      const itemsTxt = items.map(i => `${Explain.qty(i.qty)} ${i.unit} ${i.name}`).join('، ');
      // 📒 المرتجع: اللى علينا للمورد بيقل
      SuppliersLedger.addEntry({ supplierId: sup.id, type: 'buyReturn', description: `مرتجع مشتريات رقم ${id}${st.supplyId ? ` (فاتورة رقم ${st.supplyId})` : ''}: ${itemsTxt}`,
                                 debit: total, credit: 0, refType: 'purchaseReturn', refId: id, date: now });
      if (st.settle === 'cash') {
        // 💵 المورد رجّع الفلوس: دخلت الحساب، وحسابه رجع زى ما كان
        PayMethods.credit(st.method, total, { type: 'استرداد من مورد', kind: 'supplier-refund', date: now,
          description: `مرتجع مشتريات رقم ${id} — ${sup.name}`, extra: { refType: 'purchaseReturn', refId: id, supplierId: sup.id } });
        SuppliersLedger.addEntry({ supplierId: sup.id, type: 'refund', description: `استلمنا فلوس مرتجع رقم ${id} — ${PayMethods.shortName(st.method)}`,
                                   debit: 0, credit: total, refType: 'purchaseReturn', refId: id, date: now });
      }
      Core.log('مرتجع مشتريات', `رقم ${id} لـ ${sup.name}: ${itemsTxt} — ${Explain.money(total)} (${st.settle === 'cash' ? 'استلمنا فلوس ' + PayMethods.shortName(st.method) : 'اتخصم من حسابه'})`);
      Core.save();
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      PurchaseReturn.close();
      UI.toast(`✅ اتسجّل مرتجع المشتريات رقم ${id} — ${Explain.money(total)}`, 'success');
      if (typeof InventoryModule !== 'undefined' && document.querySelector('#page-inventory.active')) InventoryModule.render();
      return rec;
    } catch (e) {
      Object.assign(S, JSON.parse(snap));
      console.error('[PurchaseReturn]', e);
      UI.toast('❌ حصل خطأ — مااتسجّلش حاجة: ' + e.message, 'error');
      return null;
    }
  }
};

if (typeof window !== 'undefined') window.PurchaseReturn = PurchaseReturn;
