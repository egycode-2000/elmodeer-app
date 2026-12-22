/* ============================================================
   stock-adjust.js — إضافة للمخزن + الهالك (V10)
   ============================================================
   ➕ إضافة: 🏠 خارجية (كمية + تكلفة اختيارى + السبب) أو 🚚 من مورد
      (الموردين اللى بنجيب منهم الصنف ← فاتورة شراء والصنف جواها).
   🗑️ هالك: كمية بكل وحدة + السبب + ملاحظة — أو ↩️ رجّعه للمورد.
   الاتنين بيقولوا "الموجود دلوقتى كذا ← هيبقى كذا".

   📒 محاسبة الهالك (زى الشركات الكبيرة ومعايير المخزون):
   • بيتخصم من المخزن بمتوسط التكلفة (مش بسعر البيع)
   • مافيش فلوس بتخرج من الخزنة — البضاعة اتدفع تمنها قبل كده
   • سطر لوحده فى الأرباح: "خسائر الهالك وعجز الجرد" بيتطرح من الربح
     (عجز الجرد بيتطرح، وزيادة الجرد بترجّع)
   ============================================================ */
'use strict';

const Wastage = {
  DEFAULT_REASONS: ['تالف', 'كسر', 'منتهى الصلاحية', 'تانى'],
  reasons: () => { const S = Core.get(); const r = S.settings.wastageReasons; return Array.isArray(r) && r.length ? r : Wastage.DEFAULT_REASONS.slice(); },
  setReasons: (list) => { Core.get().settings.wastageReasons = list.filter(Boolean); Core.save(); },
  all: () => { const S = Core.get(); if (!Array.isArray(S.wastage)) S.wastage = []; return S.wastage; },
  /* قيمة الخسارة فى فترة (inRange(date) ← true أو false) — الموجب خسارة والسالب مكسب (زيادة جرد) */
  total: (inRange) => Math.round(Wastage.all().filter(w => !w.cancelled && (!inRange || inRange(w.date))).reduce((a, w) => a + (w.value || 0), 0) * 100) / 100,
  record: (o) => {
    const S = Core.get();
    if (!S.nextIds.waste) S.nextIds.waste = 1;
    const w = Object.assign({ id: S.nextIds.waste++, date: new Date().toISOString(), by: Auth.userName() }, o);
    w.value = Math.round((w.qty || 0) * (w.cost || 0) * 100) / 100;
    Wastage.all().push(w);
    return w;
  }
};

const StockAdjust = {
  _item: (id) => (Core.get().inventory || []).find(i => i.id === id),
  ADD_REASONS: ['تصحيح كمية', 'هدية من مورد', 'مرتجع قديم', 'رصيد أول المدة', 'تانى'],

  _modal: (inner, w) => {
    document.getElementById('stockAdjModal')?.remove();
    const m = document.createElement('div');
    m.id = 'stockAdjModal'; m.className = 'modal-overlay'; m.style.zIndex = '9990';
    m.innerHTML = `<div class="login-card" style="max-width:${w || 520}px;width:min(${w || 520}px,96vw);text-align:right;max-height:94vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
  },
  close: () => document.getElementById('stockAdjModal')?.remove(),

  /* خانة لكل وحدة (الأكبر الأول) */
  _boxes: (it) => {
    const list = Units.list(it).slice().sort((a, b) => b.factor - a.factor);
    return `<div style="display:flex;gap:8px;flex-wrap:wrap;">${list.map(u => `<div style="flex:1;min-width:100px;">
      <label class="form-label" style="font-size:12px;">كام ${UI.esc(u.name)}${u.factor !== 1 ? ` <span style="color:var(--text-secondary);font-weight:600;">(فيها ${u.factor})</span>` : ''}</label>
      <input type="number" min="0" step="any" class="form-input sa-q" data-f="${u.factor}" value="0" style="font-size:17px;text-align:center;font-weight:900;" oninput="StockAdjust._hint(${it.id})"></div>`).join('')}</div>`;
  },
  _qty: () => Units._r([...document.querySelectorAll('#stockAdjModal .sa-q')].reduce((a, el) => a + (parseFloat(el.value) || 0) * (parseFloat(el.dataset.f) || 1), 0), 3),
  _hint: (id) => {
    const it = StockAdjust._item(id), el = document.getElementById('sa_hint'); if (!it || !el) return;
    const q = StockAdjust._qty(), sign = el.dataset.sign === '-' ? -1 : 1;
    const after = Units._r((it.qty || 0) + sign * q, 3);
    const f = (n) => Units.fmtQty(Object.assign({}, it, { qty: n }));
    el.innerHTML = `📦 الموجود دلوقتى <b>${UI.esc(f(it.qty || 0))}</b> ← هيبقى <b style="color:${after < 0 ? '#b91c1c' : '#15803d'};">${UI.esc(after < 0 ? 'أقل من الموجود!' : f(after))}</b>`
      + (sign < 0 && q > 0 ? `<div style="font-size:12px;color:#b91c1c;margin-top:4px;">خسارة بالتكلفة: ${UI.esc(Explain.money(Units._r(q * (it.buyPrice || 0), 2)))}</div>` : '');
  },
  _head: (it, title) => `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <b style="font-size:18px;">${title} — ${UI.esc(it.name)}</b><button class="btn btn-secondary btn-sm" data-esc onclick="StockAdjust.close()">✕</button></div>`,

  /* ---------- ➕ إضافة ---------- */
  addDialog: (id) => {
    const it = StockAdjust._item(id); if (!it) return;
    const big = (icon, t, d, fn, bg) => `<button class="btn" style="flex:1;min-width:190px;padding:16px;font-size:17px;font-weight:900;background:${bg};color:#fff;border:none;border-radius:14px;text-align:center;" onclick="${fn}">${icon} ${t}<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:3px;">${d}</div></button>`;
    StockAdjust._modal(StockAdjust._head(it, '➕ إضافة للمخزن') +
      `<div style="margin-bottom:12px;font-size:13.5px;">📦 الموجود دلوقتى: <b>${UI.esc(Units.fmtQty(it))}</b></div>
       <div style="display:flex;gap:10px;flex-wrap:wrap;">
        ${Auth.hasPerm('manageSuppliers') ? big('🚚', 'من مورد', 'فاتورة شراء — بتتسجّل على حسابه', `StockAdjust.fromSupplier(${id})`, '#0891b2') : ''}
        ${big('🏠', 'إضافة خارجية', 'من غير مورد (تصحيح • هدية • مرتجع قديم)', `StockAdjust.externalDialog(${id})`, '#16a34a')}
       </div>`);
  },
  suppliersOf: (it) => {
    const S = Core.get();
    return (S.customers || []).filter(c => c.type === Core.SUPPLIER_TYPE && !c.archived && ((it.suppliers || []).includes(c.id)
      || (typeof PurchaseModule !== 'undefined' && PurchaseModule.supplierItems && PurchaseModule.supplierItems(c.id).some(x => x.item && x.item.id === it.id))
      || (S.supplies || []).some(s => s.supplierId === c.id && (s.productName === it.name || (s.items || []).some(l => l.id === it.id)))));
  },
  fromSupplier: (id) => {
    const it = StockAdjust._item(id); if (!it) return;
    const sups = StockAdjust.suppliersOf(it);
    StockAdjust._modal(StockAdjust._head(it, '🚚 من مورد') +
      `<div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">${sups.length ? 'الموردين اللى بنجيب منهم الصنف ده:' : 'لسه مفيش مورد اتسجّل للصنف ده.'}</div>
       <div style="display:flex;flex-direction:column;gap:6px;">${sups.map(c => `<button class="btn btn-secondary" style="text-align:right;font-weight:800;padding:12px;" onclick="StockAdjust._buy(${c.id},${id})">🚚 ${UI.esc(c.name)} <span style="font-weight:600;font-size:12px;color:var(--text-secondary);">${UI.esc(c.phone || '')}</span></button>`).join('')}</div>
       <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;">
        <button class="btn btn-primary" style="flex:1;font-weight:900;" onclick="StockAdjust._buy(null,${id})">📦 فاتورة شراء (اختار المورد جواها)</button>
        <button class="btn" style="flex:1;font-weight:900;background:#7c3aed;color:#fff;border:none;" onclick="StockAdjust.close();SuppliersModule.openAddSupplier()">➕ مورد جديد</button>
       </div>`);
  },
  _buy: (supId, itemId) => {
    StockAdjust.close();
    PurchaseModule.open(supId || undefined);
    setTimeout(() => { try { PurchaseModule.addItem(itemId); } catch (e) { console.warn(e); } }, 30);
  },
  externalDialog: (id) => {
    const it = StockAdjust._item(id); if (!it) return;
    StockAdjust._modal(StockAdjust._head(it, '🏠 إضافة خارجية') + StockAdjust._boxes(it) +
      `<div id="sa_hint" data-sign="+" style="margin:10px 0;padding:10px;border-radius:10px;background:var(--bg-elevated);font-size:13.5px;"></div>
       <label class="form-label">💰 تكلفة ال${UI.esc(it.unit || 'قطعة')} (اختيارى)</label>
       <input id="sa_cost" type="number" min="0" step="any" class="form-input" placeholder="فاضى = متوسط التكلفة الحالى ${UI.esc(Explain.money(it.buyPrice || 0))}">
       <label class="form-label mt-2">السبب</label>
       <select id="sa_reason" class="form-select">${StockAdjust.ADD_REASONS.map(r => `<option>${r}</option>`).join('')}</select>
       <label class="form-label mt-2">📝 ملاحظة (اختيارى)</label><input id="sa_note" class="form-input">
       <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="StockAdjust.close()">إلغاء</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="StockAdjust._doAdd(${id})">✅ ضيف للمخزن</button></div>`);
    StockAdjust._hint(id);
  },
  _doAdd: async (id) => {
    const qty = StockAdjust._qty();
    if (!(qty > 0)) return UI.toast('اكتب الكمية', 'error');
    if (!Auth.isAdmin() && !(await Auth.gate('إضافة للمخزن من غير فاتورة'))) return;
    const r = StockAdjust.add(id, { qty, cost: document.getElementById('sa_cost')?.value, reason: document.getElementById('sa_reason')?.value, note: (document.getElementById('sa_note')?.value || '').trim() });
    if (r.ok) { StockAdjust.close(); UI.toast(`✅ اتضاف — بقى ${Units.fmtQty(StockAdjust._item(id))}`, 'success'); StockAdjust._refresh(); }
    else UI.toast('❌ ' + r.error, 'error');
  },
  add: (id, { qty, cost, reason, note }) => {
    const S = Core.get(), it = StockAdjust._item(id);
    if (!it) return { ok: false, error: 'الصنف مش موجود' };
    qty = Units._r(parseFloat(qty) || 0, 3); if (!(qty > 0)) return { ok: false, error: 'اكتب الكمية' };
    const c = parseFloat(cost), old = Math.max(0, it.qty || 0);
    // 💰 تكلفة مكتوبة ← المتوسط يتحسب من جديد • فاضى ← نفس المتوسط
    if (c > 0) it.buyPrice = Units._r((old * (it.buyPrice || 0) + qty * c) / (old + qty), 4);
    it.qty = Units._r((it.qty || 0) + qty, 3);
    if (!Array.isArray(S.inbound)) S.inbound = [];
    S.inbound.push({ name: it.name, itemId: it.id, qty, price: c > 0 ? c : (it.buyPrice || 0), date: new Date().toISOString(), source: 'adjust-add', reason, note, by: Auth.userName() });
    Core.log('إضافة للمخزن', `${it.name}: ${UI.qty(qty)} ${it.unit || ''} — ${reason || ''}${note ? ' — ' + note : ''}`);
    Core.save();
    if (typeof Layaway !== 'undefined') Layaway.onStockArrived([it.id]);
    return { ok: true };
  },

  /* ---------- 🗑️ هالك ---------- */
  wasteDialog: (id) => {
    const it = StockAdjust._item(id); if (!it) return;
    const sups = Auth.hasPerm('manageSuppliers') ? StockAdjust.suppliersOf(it) : [];
    StockAdjust._modal(StockAdjust._head(it, '🗑️ هالك') + StockAdjust._boxes(it) +
      `<div id="sa_hint" data-sign="-" style="margin:10px 0;padding:10px;border-radius:10px;background:var(--bg-elevated);font-size:13.5px;"></div>
       <label class="form-label">السبب</label>
       <select id="sa_reason" class="form-select">${Wastage.reasons().map(r => `<option>${UI.esc(r)}</option>`).join('')}</select>
       <label class="form-label mt-2">📝 ملاحظة (اختيارى)</label><input id="sa_note" class="form-input" placeholder="مثلاً: وقعت من على الرف">
       <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin-top:8px;">بيتخصم من المخزن بالتكلفة، ومافيش فلوس بتخرج — وبيظهر فى الأرباح سطر "خسائر الهالك وعجز الجرد".</div>
       ${sups.length ? `<div style="margin-top:10px;padding:10px;border-radius:10px;border:1.5px dashed #0891b2;">
          <b>↩️ التالف من المورد؟</b> <span style="font-size:12px;color:var(--text-secondary);">رجّعه له بدل ما يبقى خسارة:</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;">${sups.map(c => `<button class="btn btn-secondary btn-sm" onclick="StockAdjust._toSupplier(${c.id},${id})">🔙 ${UI.esc(c.name)}</button>`).join('')}</div></div>` : ''}
       <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="StockAdjust.close()">إلغاء</button>
        <button class="btn btn-danger" style="flex:2;font-weight:900;" onclick="StockAdjust._doWaste(${id})">🗑️ سجّل الهالك</button></div>`);
    StockAdjust._hint(id);
  },
  _toSupplier: async (supId, itemId) => {
    StockAdjust.close();
    await PurchaseReturn.open(supId);
    setTimeout(() => { try { PurchaseReturn.addItem(itemId); } catch (e) { console.warn(e); } }, 30);
  },
  _doWaste: async (id) => {
    const qty = StockAdjust._qty(), it = StockAdjust._item(id);
    if (!(qty > 0)) return UI.toast('اكتب الكمية', 'error');
    if (qty > (it.qty || 0) + 0.0001) return UI.toast(`❌ الموجود ${Units.fmtQty(it)} بس`, 'error');
    if (!Auth.isAdmin() && !(await Auth.gate(`هالك ${it.name}`))) return;
    const r = StockAdjust.waste(id, { qty, reason: document.getElementById('sa_reason')?.value, note: (document.getElementById('sa_note')?.value || '').trim() });
    if (r.ok) { StockAdjust.close(); UI.toast(`🗑️ اتسجّل هالك — خسارة ${Explain.money(r.w.value)}`, 'success'); StockAdjust._refresh(); }
    else UI.toast('❌ ' + r.error, 'error');
  },
  waste: (id, { qty, reason, note }) => {
    const S = Core.get(), it = StockAdjust._item(id);
    if (!it) return { ok: false, error: 'الصنف مش موجود' };
    qty = Units._r(parseFloat(qty) || 0, 3);
    if (!(qty > 0)) return { ok: false, error: 'اكتب الكمية' };
    if (qty > (it.qty || 0) + 0.0001) return { ok: false, error: `الموجود ${Units.fmtQty(it)} بس` };
    it.qty = Units._r(Math.max(0, (it.qty || 0) - qty), 3);
    const w = Wastage.record({ kind: 'waste', itemId: it.id, name: it.name, unit: it.unit, qty, cost: it.buyPrice || 0, reason: reason || 'تانى', note });
    if (!Array.isArray(S.inbound)) S.inbound = [];
    S.inbound.push({ name: it.name, itemId: it.id, qty: -qty, price: it.buyPrice || 0, date: w.date, source: 'waste', ref: w.id, reason, note, by: w.by });
    Core.log('هالك', `${it.name}: ${UI.qty(qty)} ${it.unit || ''} — ${reason || ''} — خسارة ${Explain.money(w.value)}${note ? ' — ' + note : ''}`);
    Core.save();
    return { ok: true, w };
  },

  _refresh: () => { if (typeof InventoryModule !== 'undefined' && document.querySelector('#page-inventory.active')) InventoryModule.render(); },

  /* ⚙️ كارت الإعدادات: أسباب الهالك */
  settingsHTML: () => `<p class="text-sm text-gray-500 mb-3">الأسباب اللى بتظهر وانت بتسجّل هالك — زوّد أسباب نشاطك.</p>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px;">${Wastage.reasons().map((r, i) => `<span class="badge" style="font-size:13px;padding:6px 10px;">${UI.esc(r)} <a href="#" style="color:#b91c1c;margin-inline-start:4px;" onclick="event.preventDefault();const l=Wastage.reasons();l.splice(${i},1);Wastage.setReasons(l);SettingsModule.render()">✕</a></span>`).join('')}</div>
    <div style="display:flex;gap:6px;"><input id="wr_new" class="form-input" placeholder="سبب جديد — مثلاً: رطوبة"><button class="btn btn-primary" onclick="const v=document.getElementById('wr_new').value.trim();if(v){Wastage.setReasons(Wastage.reasons().concat(v));SettingsModule.render();}">➕ ضيف</button></div>`
};

if (typeof window !== 'undefined') { window.Wastage = Wastage; window.StockAdjust = StockAdjust; }
