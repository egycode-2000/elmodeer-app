/* ============================================================
   inventory.js — المخزن والجرد (بحث ذكي + تعديل/حذف)
   ============================================================ */
'use strict';

const InventoryModule = {
  _searchQuery: '',

  render: () => {
    const S = Core.get();
    const canEdit = Auth.hasPerm('manageInventory');
    const showProfits = Auth.hasPerm('showProfits');

    const q = InventoryModule._searchQuery.trim().toLowerCase();
    const rows = InventoryModule._buildRows();

    // إعداد قائمة الاقتراحات (datalist) من أسماء المنتجات
    const productNames = [...new Set(S.inventory.map(i => i.name))];
    const datalistOptions = productNames.map(name => `<option value="${UI.esc(name)}">`).join('');

    /* V9: بدل فورم الواردات القديم — زرارين كبار:
       صنف جديد (خطوات بسيطة) وشراء بضاعة (فاتورة شراء من مورد) */
    const addUI = canEdit ? `
      <div class="card hide-print">
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          <button class="btn" style="flex:1;min-width:220px;padding:18px;font-size:18px;font-weight:900;background:#16a34a;color:#fff;border:none;border-radius:14px;"
                  onclick="ItemForm.open()">➕ صنف جديد<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">اسمه + بيتباع إزاى + سعره</div></button>
          ${Auth.hasPerm('manageSuppliers') ? `<button class="btn" style="flex:1;min-width:220px;padding:18px;font-size:18px;font-weight:900;background:#0891b2;color:#fff;border:none;border-radius:14px;"
                  onclick="PurchaseModule.open()">📦 شراء بضاعة<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">فاتورة شراء من مورد — تزوّد المخزون</div></button>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button class="btn btn-secondary" style="flex:1;min-width:160px;font-weight:800;" onclick="Labels.open()">🏷️ طباعة باركود</button>
          ${Bundles.on() ? `<button class="btn btn-secondary" style="flex:1;min-width:160px;font-weight:800;" onclick="BundlesUI.open()">🎁 الباكجات</button>` : ''}
          <button class="btn" style="flex:1;min-width:280px;padding:14px;font-size:17px;font-weight:900;background:#b45309;color:#fff;border:none;border-radius:14px;" onclick="StockCount.open()">📋 ${typeof StockCount !== 'undefined' && StockCount.draft() ? 'كمّل الجرد المفتوح' : 'جرد المخزن'}<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">الموجود فعلاً قصاد اللى فى السيستم</div></button>
          ${Auth.hasPerm('manageSuppliers') ? `<button class="btn btn-secondary" style="flex:1;min-width:160px;font-weight:800;" onclick="PurchaseReturn.open()">🔙 مرتجع مشتريات</button>` : ''}
        </div>
      </div>` : '';

    document.getElementById('page-inventory').innerHTML = `${addUI}
      <div class="card">
        <div class="flex justify-between items-center mb-4">
          <h3 class="card-title" style="margin-bottom:0;border-bottom:none;">المخزن الفعلي والجرد</h3>
          <div style="width: 300px;">
            <input type="text" id="inv_search" class="form-input" placeholder="🔍 ابحث عن منتج في المخزن..." value="${UI.esc(q)}" oninput="InventoryModule.search()">
          </div>
        </div>
        <div class="table-wrapper"><table>
          <thead><tr><th>#</th><th>الصنف</th><th>المتاح</th>${showProfits ? '<th>التكلفة</th>' : ''}<th>سعر البيع</th>${showProfits ? '<th>هامش الربح</th>' : ''}<th>وقت الدخول</th>${canEdit ? '<th class="hide-print">إجراء</th>' : ''}</tr></thead>
          <tbody id="inv_tbody">${rows || `<tr><td colspan="9" class="text-center text-gray-400 py-6">لا توجد منتجات مطابقة</td></tr>`}</tbody>
        </table></div>
      </div>`;
  },

  // 🔧 بناء صفوف الجدول فقط (منفصل عن الصفحة كلها)
  _buildRows: () => {
    const S = Core.get();
    const canEdit = Auth.hasPerm('manageInventory');
    const showProfits = Auth.hasPerm('showProfits');
    let filteredInventory = S.inventory;
    const q = InventoryModule._searchQuery.trim().toLowerCase();
    if (q) {
      // 🔍 بحث ذكى: الاسم، الفئة، وباركود أى وحدة
      filteredInventory = S.inventory.filter(i => (typeof SmartSearch !== 'undefined')
        ? SmartSearch.matches(q, [i.name, i.category, ...Units.list(i).map(u => u.barcode)])
        : ((i.name || '').toLowerCase().includes(q) || (i.barcode || '').toLowerCase().includes(q)));
    }
    let rows = '';
    const sliced = LazyRender.slice('inventory', filteredInventory);
    sliced.visible.forEach(i => {
      const margin = i.buyPrice > 0 && i.sellPrice > 0 ? Math.round(((i.sellPrice - i.buyPrice) / i.buyPrice) * 100) : 0;
      const low = Units.isLow(i);
      const units = Units.list(i);
      const unitChips = units.slice(1).map(u => `<span class="badge" style="font-size:10px;background:var(--bg-elevated);">📦 ${UI.esc(u.name)} = ${UI.qty(u.factor)} ${UI.esc(units[0].name)}</span>`).join(' ');
      const prices = i.openPrice ? '<span class="badge badge-gold" style="font-size:10px;">🔓 سعر مفتوح</span>'
        : units.map(u => `<div style="white-space:nowrap;">${UI.cur(u.price)} <span style="font-size:10.5px;color:var(--text-secondary);">/ ${UI.esc(u.name)}</span></div>`).join('');
      rows += `<tr>
        <td>${i.id}</td>
        <td><strong>${UI.esc(i.name)}</strong>${i.category ? ` <span class="badge" style="font-size:10px;">${UI.esc(i.category)}</span>` : ''}
          ${i.barcode ? `<br><span class="text-xs text-gray-400">⌗ ${UI.esc(i.barcode)}</span>` : ''}
          ${unitChips ? `<div style="margin-top:3px;">${unitChips}</div>` : ''}</td>
        <td><span class="badge ${low ? 'badge-red' : 'badge-green'}">${UI.esc(Units.fmtQty(i))}</span></td>
        ${showProfits ? `<td>${UI.cur(i.buyPrice)} <span style="font-size:10.5px;color:var(--text-secondary);">/ ${UI.esc(units[0].name)}</span></td>` : ''}
        <td class="font-bold text-green-700">${prices}</td>
        ${showProfits ? `<td><span class="badge ${margin >= 0 ? 'badge-green' : 'badge-red'}">${margin}%</span></td>` : ''}
        <td>${UI.dateTime(i.createdAt)}</td>
        ${canEdit ? `<td class="hide-print">
          <button class="btn btn-sm" style="background:#16a34a;color:#fff;border:none;" onclick="StockAdjust.addDialog(${i.id})" title="إضافة للمخزن (من مورد أو خارجية)">➕ إضافة</button>
          <button class="btn btn-sm" style="background:#dc2626;color:#fff;border:none;" onclick="StockAdjust.wasteDialog(${i.id})" title="هالك — حاجة باظت">🗑️ هالك</button>
          <button class="btn btn-secondary btn-sm" onclick="ItemForm.open(${i.id})">✏️ تعديل</button>
          <button class="btn btn-secondary btn-sm" onclick="Labels.openFor(${i.id})" title="طباعة باركود">🏷️</button>
          <button class="btn btn-danger btn-sm" onclick="InventoryModule.del(${i.id})">🗑️</button>
        </td>` : ''}
      </tr>`;
    });
    const colCount = 5 + (showProfits ? 2 : 0) + (canEdit ? 1 : 0);
    rows += LazyRender.footerRow('inventory', sliced, 'InventoryModule.searchUpdate()', colCount);
    return rows || `<tr><td colspan="9" class="text-center text-gray-400 py-6">لا توجد منتجات مطابقة</td></tr>`;
  },

  // دالة البحث — تحدّث صفوف الجدول فقط (خانة البحث تفضل ثابتة، المؤشر مايضيعش)
  search: () => {
    InventoryModule._searchQuery = document.getElementById('inv_search')?.value || '';
    LazyRender.reset('inventory');
    InventoryModule.searchUpdate();
  },

  // يحدّث محتوى tbody فقط بدون إعادة رسم الصفحة أو خانة البحث
  searchUpdate: () => {
    const tbody = document.getElementById('inv_tbody');
    if (tbody) tbody.innerHTML = InventoryModule._buildRows();
  },

  // دالة التعبئة التلقائية عند اختيار منتج موجود
  autoFillPrices: () => {
    const nameInput = document.getElementById('inv_name');
    const priceInput = document.getElementById('inv_price');
    const sellInput = document.getElementById('inv_sell');
    if (!nameInput || !priceInput || !sellInput) return;

    const name = nameInput.value.trim();
    if (!name) return;

    const S = Core.get();
    const existing = S.inventory.find(i => i.name === name);
    if (existing) {
      if (existing.buyPrice > 0) priceInput.value = existing.buyPrice;
      if (existing.sellPrice > 0) sellInput.value = existing.sellPrice;
      const barcodeInput = document.getElementById('inv_barcode');
      if (existing.barcode && barcodeInput) barcodeInput.value = existing.barcode;
    }
  },

  // 🔍 اقتراحات حية: كل الأصناف لما فاضية، وتفلتر مع الكتابة
  suggestNames: () => {
    const input = document.getElementById('inv_name');
    const box = document.getElementById('inv_name_suggest');
    if (!input || !box) return;
    const q = input.value.trim().toLowerCase();
    const S = Core.get();
    const allNames = [...new Set(S.inventory.map(i => i.name))];
    // لو فاضية: اعرض كل الأصناف. لو فيها نص: فلتر بيه
    const names = (q ? allNames.filter(n => n.toLowerCase().includes(q)) : allNames).slice(0, 50);
    if (!names.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.innerHTML = names.map(n =>
      `<div style="padding:8px 12px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--border);"
            onmousedown="InventoryModule.pickName('${n.replace(/'/g, "\\'")}')"
            onmouseover="this.style.background='var(--bg-hover)'" onmouseout="this.style.background=''">${UI.esc(n)}</div>`
    ).join('');
    box.classList.remove('hidden');
    if (q) InventoryModule.autoFillPrices();
  },

  pickName: (name) => {
    const input = document.getElementById('inv_name');
    if (input) input.value = name;
    InventoryModule.hideSuggest();
    InventoryModule.autoFillPrices();
  },

  hideSuggest: () => {
    const box = document.getElementById('inv_name_suggest');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
  },

  submit: () => {
    const n = document.getElementById('inv_name').value.trim();
    const bc = document.getElementById('inv_barcode').value.trim();
    const q = parseInt(document.getElementById('inv_qty').value) || 0;
    const p = parseFloat(document.getElementById('inv_price').value) || 0;
    const sp = parseFloat(document.getElementById('inv_sell').value) || 0;
    if (!n || q <= 0) return UI.toast('البيانات غير مكتملة', 'error');
    const S = Core.get();
    let ex = S.inventory.find(i => i.name === n || (bc && i.barcode === bc));
    if (ex) { 
      ex.qty += q; 
      ex.buyPrice = p; 
      ex.sellPrice = sp || ex.sellPrice; 
      if (bc) ex.barcode = bc; 
    } else { 
      S.inventory.push({ id: S.nextIds.item++, name: n, barcode: bc, qty: q, buyPrice: p, sellPrice: sp, createdAt: new Date().toISOString() }); 
    }
    S.inbound.push({ name: n, qty: q, price: p, date: new Date().toISOString(), source: 'manager', by: 'المدير' });
    Core.log('إدخال مخزن', `${n} × ${q}`);
    Core.save(); UI.toast('تم الحفظ وتسجيل التوقيت', 'success'); InventoryModule.render();
    const arr = S.inventory.find(i => i.name === n); if (arr && typeof Layaway !== 'undefined') Layaway.onStockArrived([arr.id]);
  },

  openEdit: (id) => {
    if (typeof ItemForm !== 'undefined') return ItemForm.open(id);   // V9: نافذة الصنف الجديدة
    const it = Core.get().inventory.find(i => i.id === id); if (!it) return;
    document.getElementById('editInvId').value = it.id;
    document.getElementById('editInvName').value = it.name;
    document.getElementById('editInvBarcode').value = it.barcode || '';
    document.getElementById('editInvQty').value = it.qty;
    document.getElementById('editInvPrice').value = it.buyPrice;
    document.getElementById('editInvSell').value = it.sellPrice;
    document.getElementById('editInvModal').classList.remove('hidden');
  },

  saveEdit: () => {
    const id = parseInt(document.getElementById('editInvId').value);
    const S = Core.get(); const it = S.inventory.find(i => i.id === id); if (!it) return;
    const n = document.getElementById('editInvName').value.trim();
    if (!n) return UI.toast('اسم الصنف مطلوب', 'error');
    it.name = n;
    it.barcode = document.getElementById('editInvBarcode').value.trim();
    it.qty = parseInt(document.getElementById('editInvQty').value) || 0;
    it.buyPrice = parseFloat(document.getElementById('editInvPrice').value) || 0;
    it.sellPrice = parseFloat(document.getElementById('editInvSell').value) || 0;
    Core.log('تعديل صنف', n);
    Core.save(); UI.toast('تم تعديل الصنف', 'success');
    document.getElementById('editInvModal').classList.add('hidden');
    InventoryModule.render();
  },

  del: async (id) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('حذف صنف من المخزن'))) return;   // 🔑 كود المدير
    const inB = Bundles.withItem(id);   // 🎁 V20.6: جوه باكج شغال؟
    if (inB.length) return UI.toast(`❌ الصنف ده جوه ${inB.map(b => `"${b.name}"`).join('، ')} — شيله من الباكج أو وقّف الباكج الأول`, 'error');
    if (!UI.confirm('متأكد من حذف هذا الصنف نهائياً من المخزن؟')) return;
    const S = Core.get();
    const it = S.inventory.find(i => i.id === id);
    S.inventory = S.inventory.filter(i => i.id !== id);
    Core.log('حذف صنف', it ? it.name : ('#' + id));
    Core.save(); UI.toast('تم حذف الصنف', 'success'); InventoryModule.render();
  }
};