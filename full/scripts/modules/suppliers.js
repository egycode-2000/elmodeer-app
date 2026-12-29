/* ============================================================
   suppliers.js — وحدة الموردين (مبنية على SuppliersLedger)
   ============================================================
   ⚡ Single Source of Truth: ContactLedger.calculateBalance()
   ⚡ مفيش supplierDebt يتعدل يدوياً - كل حركة تتسجل كـ Ledger Entry
   ⚡ كل عملية Atomic - في حالة خطأ، نعمل rollback
   ============================================================ */
'use strict';

const SuppliersModule = {
  _lastSup: 0,
  _lastCat: 'الموردين',
  _searchName: '',
  _searchCat: '',

  /* ============================================================
     🎨 1) Render — الصفحة الرئيسية
     ============================================================ */
  render: () => {
    if (!Auth.hasPerm('manageSuppliers')) {
      document.getElementById('page-suppliers').innerHTML =
        '<div class="card text-center text-red-500 font-bold py-6">ليس لديك صلاحية إدارة الموردين</div>';
      return;
    }
    const S = Core.get();
    let catOpts = '';
    // 🎯 خانة التوريد تعرض فئة (الموردين) فقط
    S.settings.categories
      .filter(c => c === 'الموردين')
      .forEach(c =>
        catOpts += `<option value="${UI.esc(c)}" ${c === SuppliersModule._lastCat ? 'selected' : ''}>${UI.esc(c)}</option>`
      );
    if (!catOpts) {
      S.settings.categories.forEach(c =>
        catOpts += `<option value="${UI.esc(c)}" ${c === SuppliersModule._lastCat ? 'selected' : ''}>${UI.esc(c)}</option>`
      );
    }

    // الموردين = اللي عندهم حركات Ledger أو من فئة الموردين
    // 🎯 صفحة حسابات الموردين تعرض فئة (الموردين) فقط
    let suppliers = S.customers.filter(c => c.type === 'الموردين' && !c.archived);
    if (typeof Privacy !== 'undefined') suppliers = Privacy.filter(suppliers);   // 🔒

    // 🔍 تطبيق البحث
    const fName = SuppliersModule._searchName;
    const fCat = SuppliersModule._searchCat;
    if (fCat) suppliers = suppliers.filter(c => c.type === fCat);
    if (fName) suppliers = (typeof SmartSearch !== 'undefined')
      ? suppliers.map(c => ({ c, s: SmartSearch.score(fName, [c.name, c.phone], SmartSearch.boostOf('supplier', c.id)) }))
          .filter(x => x.s >= 0).sort((a, b) => b.s - a.s).map(x => x.c)
      : suppliers.filter(c => (c.name || '').includes(fName) || (c.phone || '').includes(fName));

    // ⚡ Lazy Rendering
    const slicedSuppliers = LazyRender.slice('suppliers-list', suppliers);

    // بناء صفوف الجدول
    let supRows = SuppliersModule._buildSupplierRows(slicedSuppliers);

    // التوريدات الأخيرة
    let supplyRows = '';
    const supplies = (S.supplies || []).slice().reverse().slice(0, 30);
    supplies.forEach(p => {
      supplyRows += `<tr>
        <td>#${p.id}</td>
        <td>${UI.esc(p.productName)}</td>
        <td>${p.qty}</td>
        <td>${UI.esc(p.supplierName)}</td>
        <td>${UI.cur(p.total)}</td>
        <td>${UI.cur(p.paid)}</td>
        <td class="text-red-600 font-bold">${UI.cur(p.total - p.paid)}</td>
        <td>${UI.esc(p.payMode === 'safe' ? 'من الخزنة' : 'دفع خارجي')}</td>
        <td>${UI.dateTime(p.date)}</td>
        <td class="hide-print">
          <button class="btn btn-danger btn-sm" onclick="SuppliersModule.deleteSupply(${p.id})">🗑️ حذف</button>
        </td>
      </tr>`;
    });

    document.getElementById('page-suppliers').innerHTML = `
      <h2 class="page-title">🚚 الموردين والتوريد</h2>

      <!-- V10: الفورم القديمة (صنف واحد) اتشالت — فاتورة الشراء الجديدة بتاخد أصناف كتير -->
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:16px;">
        <button class="btn" style="flex:1;min-width:230px;padding:18px;font-size:18px;font-weight:900;background:#7c3aed;color:#fff;border:none;border-radius:14px;"
                onclick="SuppliersModule.openAddSupplier()">➕ مورد جديد<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">اسمه وتليفونه ورصيده الافتتاحى</div></button>
        <button class="btn" style="flex:1;min-width:230px;padding:18px;font-size:18px;font-weight:900;background:#0891b2;color:#fff;border:none;border-radius:14px;"
                onclick="PurchaseModule.open()">📦 فاتورة شراء<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">بضاعة من مورد — أصناف كتير ووحدات ودفع</div></button>
        <button class="btn" style="flex:1;min-width:230px;padding:18px;font-size:18px;font-weight:900;background:#475569;color:#fff;border:none;border-radius:14px;"
                onclick="PurchaseReturn.open()">🔙 مرتجع مشتريات<div style="font-size:12px;font-weight:600;opacity:.9;margin-top:2px;">رجّع بضاعة للمورد</div></button>
      </div>

      <!-- قائمة الموردين مع البحث -->
      <div class="card">
        <h3 class="card-title">🤝 حسابات الموردين</h3>

        <div class="flex gap-2 mb-4 hide-print" style="flex-wrap: wrap;">
          <div class="flex-1" style="min-width: 200px;">
            <label class="form-label">🔍 ابحث بالاسم أو الهاتف</label>
            <input type="text" id="sup_search_name" class="form-input" placeholder="اكتب للبحث..." value="${UI.esc(SuppliersModule._searchName || '')}" oninput="SuppliersModule.searchSuppliers()">
          </div>
          <div style="min-width: 180px;">
            <label class="form-label">تصفية بالفئة</label>
            <select id="sup_search_cat" class="form-select" onchange="SuppliersModule.searchSuppliers()">
              <option value="">كل الفئات</option>
              ${S.settings.categories.map(c => `<option value="${UI.esc(c)}" ${c === SuppliersModule._searchCat ? 'selected' : ''}>${UI.esc(c)}</option>`).join('')}
            </select>
          </div>
          <div style="align-self: flex-end;">
            <button class="btn btn-secondary" onclick="SuppliersModule.clearSearch()">🗑️ مسح البحث</button>
          </div>
        </div>

        <div class="table-wrapper"><table>
          <thead><tr><th>المورد</th><th>الفئة</th><th>الهاتف</th><th>الرصيد</th><th class="hide-print">إجراء</th></tr></thead>
          <tbody id="sup_list_tbody">${supRows || '<tr><td colspan="5" class="text-center text-gray-400 py-6">لا يوجد موردين مطابقين للبحث</td></tr>'}</tbody>
        </table></div>
      </div>

      <!-- 🪙 العرابين المعلّقة (بضاعة لسه مستلمتهاش) -->
      ${(() => {
        const deposits = (S.supplierDeposits || []).filter(d => d.status === 'pending');
        if (!deposits.length) return '';
        let depRows = '';
        deposits.forEach(d => {
          const sup = S.customers.find(c => c.id === d.supplierId);
          const hasPhone = sup && sup.phone;
          depRows += `<tr>
            <td>#${d.id}</td>
            <td><strong>${UI.esc(d.supplierName)}</strong></td>
            <td>${UI.esc(d.note) || '-'}</td>
            <td class="text-purple-700 font-bold">${UI.cur(d.amount)}</td>
            <td>${UI.esc(d.payMode === 'safe' ? 'من الخزنة' : 'دفع خارجي')}</td>
            <td>${UI.dateTime(d.date)}</td>
            <td class="hide-print">
              <button class="btn btn-success btn-sm" onclick="SuppliersModule.receiveDeposit(${d.id})">📦 استلام البضاعة</button>
              ${hasPhone ? `${SendKit.btns({ fn: 'SuppliersModule.sendDepositReceipt', args: d.id, doc: 'supplierDep', cid: d.supplierId, small: true })}` : ''}
              <button class="btn btn-danger btn-sm" onclick="SuppliersModule.cancelDeposit(${d.id})">🗑️ إلغاء</button>
            </td>
          </tr>`;
        });
        return `
        <div class="card" style="border:2px solid #8b5cf6;">
          <h3 class="card-title" style="color:#8b5cf6;border-bottom-color:#8b5cf6;">🪙 عرابين معلّقة (بضاعة لسه مستلمتهاش)</h3>
          <div class="table-wrapper"><table>
            <thead><tr><th>الكود</th><th>المورد</th><th>البيان</th><th>قيمة العربون</th><th>الدفع</th><th>التوقيت</th><th class="hide-print">إجراء</th></tr></thead>
            <tbody>${depRows}</tbody>
          </table></div>
        </div>`;
      })()}

      <!-- آخر التوريدات -->
      <div class="card">
        <h3 class="card-title">📋 آخر التوريدات</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>الكود</th><th>الصنف</th><th>الكمية</th><th>المورد</th><th>الإجمالي</th><th>المدفوع</th><th>الباقي</th><th>الدفع</th><th>التوقيت</th><th class="hide-print">إجراء</th></tr></thead>
          <tbody>${supplyRows || '<tr><td colspan="10" class="text-center text-gray-400 py-6">لا توريدات</td></tr>'}</tbody>
        </table></div>
      </div>
    `;
    SuppliersModule.fillSuppliers();
  },

  /* ============================================================
     🔄 2) تعبئة dropdown الموردين حسب الفئة
     ============================================================ */
  fillSuppliers: () => {
    const cat = document.getElementById('sup_cat')?.value;
    const sel = document.getElementById('sup_id');
    if (!sel || !cat) return;
    const list = Core.get().customers.filter(c => c.type === cat && !c.archived);
    let opts = list.length ? '' : '<option value="">- لا يوجد موردين بهذه الفئة -</option>';
    list.forEach(c => {
      // الرصيد الموحّد من ContactLedger (موجب = مديون لنا، سالب = له عندنا)
      const bal = ContactLedger.calculateBalance(c.id);
      let label;
      if (bal > 0.01)       label = `متبقى عليه ${UI.cur(bal)}`;
      else if (bal < -0.01) label = `له عندنا ${UI.cur(Math.abs(bal))}`;
      else                  label = 'خالص';
      opts += `<option value="${c.id}">${UI.esc(c.name)} (${label})</option>`;
    });
    sel.innerHTML = opts;
    if (SuppliersModule._lastSup && [...sel.options].some(o => o.value === String(SuppliersModule._lastSup))) {
      sel.value = String(SuppliersModule._lastSup);
    }
    // 🔍 بحث ذكي على خانة المورد
    if (typeof Searchable !== 'undefined') {
      setTimeout(() => Searchable.reattach('sup_id', { placeholder: 'اكتب اسم المورد...' }), 40);
    }
    /* 🔍 V7: اقتراحات ذكية على خانة البحث فى قايمة الموردين،
       وعلى خانة المنتج فى التوريد (بدل القايمة القديمة البسيطة) */
    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attachById('sup_search_name', {
        items: SmartSearch.cached(() => SmartSearch.sources.suppliers()),
        onPick: (it) => {
          const el = document.getElementById('sup_search_name');
          if (el) el.value = it.label;
          SuppliersModule.searchSuppliers();
        }
      });
      const sp = document.getElementById('sup_prod');
      if (sp) {
        // الخانة دى كان ليها قايمة خاصة بيها — بنوقفها عشان مايبقوش اتنين
        sp.removeAttribute('oninput'); sp.removeAttribute('onfocus'); sp.removeAttribute('onblur');
        SmartSearch.attach(sp, {
          items: SmartSearch.cached(() => SmartSearch.sources.inventory()),
          onPick: (it) => SuppliersModule.pickProd(it.label),
          emptyText: 'صنف جديد — هيتضاف للمخزون مع التوريد'
        });
      }
    }
    SuppliersModule.showCurrentBalance();
  },

  /* ============================================================
     💼 3) الحاسبة الشاملة - تظهر التفاصيل لحظياً
     ============================================================
     بتحسب وتعرض:
       • الرصيد السابق من الـ Ledger (الفواتير القديمة)
       • دين العميل القديم (لو موجود) → سيُخصم
       • الفاتورة الحالية
       • المدفوع الآن
       • الرصيد النهائي بعد الحفظ
     ============================================================ */
  // 🔍 اقتراحات حية لمنتج التوريد: كل الأصناف لما فاضية، وتفلتر مع الكتابة
  suggestProd: () => {
    const input = document.getElementById('sup_prod');
    const box = document.getElementById('sup_prod_suggest');
    if (!input || !box) return;
    const q = input.value.trim().toLowerCase();
    const S = Core.get();
    const allNames = [...new Set(S.inventory.map(i => i.name))];
    const names = (q ? allNames.filter(n => (typeof SmartSearch !== 'undefined') ? SmartSearch.matches(q, [n]) : n.toLowerCase().includes(q)) : allNames).slice(0, 50);
    if (!names.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    box.innerHTML = names.map(n =>
      `<div style="padding:8px 12px;cursor:pointer;font-size:13px;border-bottom:1px solid var(--border);"
            onmousedown="SuppliersModule.pickProd('${n.replace(/'/g, "\\'")}')"
            onmouseover="this.style.background='var(--bg-hover)'" onmouseout="this.style.background=''">${UI.esc(n)}</div>`
    ).join('');
    box.classList.remove('hidden');
  },

  pickProd: (name) => {
    const input = document.getElementById('sup_prod');
    if (input) input.value = name;
    SuppliersModule.hideSuggestProd();
    // نعبّي سعر البيع لو الصنف موجود
    const S = Core.get();
    const item = S.inventory.find(i => i.name === name);
    if (item) {
      const sell = document.getElementById('sup_sell');
      if (sell && item.sellPrice > 0) sell.value = item.sellPrice;
      const bc = document.getElementById('sup_barcode');
      if (bc && item.barcode) bc.value = item.barcode;
    }
  },

  hideSuggestProd: () => {
    const box = document.getElementById('sup_prod_suggest');
    if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
  },

  showCurrentBalance: () => {
    const id = parseInt(document.getElementById('sup_id')?.value || 0);
    const box = document.getElementById('sup_current_balance');
    if (!box) return;
    if (!id) { box.style.display = 'none'; return; }
    const sup = Core.get().customers.find(c => c.id === id);
    if (!sup) { box.style.display = 'none'; return; }

    const ledgerBal = ContactLedger.calculateBalance(id);
    const custDebt = sup.debt || 0;

    const qty = parseFloat(document.getElementById('sup_qty')?.value || 0);
    const cost = parseFloat(document.getElementById('sup_cost')?.value || 0);
    const paid = parseFloat(document.getElementById('sup_paid')?.value || 0);
    const total = qty * cost;

    // الحساب الشامل: الرصيد القبلي + الفاتورة - المدفوع - دين العميل
    const finalBal = ledgerBal + total - paid - custDebt;

    let breakdownRows = '';

    if (ledgerBal > 0.01) {
      breakdownRows += `<tr><td style="padding:5px 10px;font-size:12px;">💼 رصيد سابق من الفواتير:</td>
        <td style="padding:5px 10px;text-align:left;color:var(--red);font-weight:800;">🔴 له: ${UI.cur(ledgerBal)}</td></tr>`;
    } else if (ledgerBal < -0.01) {
      breakdownRows += `<tr><td style="padding:5px 10px;font-size:12px;">💼 رصيد سابق من الفواتير:</td>
        <td style="padding:5px 10px;text-align:left;color:var(--green);font-weight:800;">🟢 عليه: ${UI.cur(Math.abs(ledgerBal))}</td></tr>`;
    }

    if (custDebt > 0.01) {
      breakdownRows += `<tr class="tint-yellow"><td style="padding:5px 10px;font-size:12px;color:inherit;">📋 دين عميل سابق عليه (سيتم خصمه):</td>
        <td style="padding:5px 10px;text-align:left;font-weight:800;color:inherit;">🟢 ${UI.cur(custDebt)} ↓</td></tr>`;
    }

    if (total > 0) {
      breakdownRows += `<tr><td style="padding:5px 10px;font-size:12px;">📥 الفاتورة الحالية:</td>
        <td style="padding:5px 10px;text-align:left;color:var(--red);font-weight:800;">+ ${UI.cur(total)}</td></tr>`;
    }

    if (paid > 0) {
      breakdownRows += `<tr><td style="padding:5px 10px;font-size:12px;">💵 المدفوع الآن:</td>
        <td style="padding:5px 10px;text-align:left;color:var(--green);font-weight:800;">- ${UI.cur(paid)}</td></tr>`;
    }

    let finalRow;
    if (finalBal > 0.01) {
      finalRow = `<tr class="tint-red" style="border-top:2px solid var(--red);">
        <td style="padding:8px 10px;font-size:13px;font-weight:900;color:inherit;">🔴 الرصيد النهائي بعد الحفظ:</td>
        <td style="padding:8px 10px;text-align:left;font-weight:900;font-size:15px;color:inherit;">${UI.cur(finalBal)} عليّا</td></tr>`;
    } else if (finalBal < -0.01) {
      finalRow = `<tr class="tint-green" style="border-top:2px solid var(--green);">
        <td style="padding:8px 10px;font-size:13px;font-weight:900;color:inherit;">🟢 الرصيد النهائي بعد الحفظ:</td>
        <td style="padding:8px 10px;text-align:left;font-weight:900;font-size:15px;color:inherit;">${UI.cur(Math.abs(finalBal))} ليّا</td></tr>`;
    } else {
      finalRow = `<tr style="background:var(--bg-elevated);border-top:2px solid var(--text-secondary);">
        <td style="padding:8px 10px;font-size:13px;font-weight:900;color:var(--text-primary);">⚪ الرصيد النهائي:</td>
        <td style="padding:8px 10px;text-align:left;font-weight:900;font-size:15px;color:var(--text-primary);">متعادل (مفيش ديون)</td></tr>`;
    }

    box.innerHTML = `
      <div style="margin-bottom:8px;font-weight:900;font-size:13px;color:var(--gold);">
        🧮 الحساب الشامل لـ ${UI.esc(sup.name)}
      </div>
      <table style="width:100%;border-collapse:collapse;background:var(--bg-surface);border-radius:6px;overflow:hidden;">
        <tbody>${breakdownRows || '<tr><td colspan="2" style="padding:8px;font-size:12px;text-align:center;color:var(--text-secondary);">أدخل قيم الفاتورة لرؤية الحساب</td></tr>'}
        ${finalRow}</tbody>
      </table>
    `;
    box.style.display = 'block';
  },

  // إعادة حساب لحظية عند تغيير أي قيمة
  recalcBalance: () => SuppliersModule.showCurrentBalance(),

  /* ============================================================
     🔍 4) البحث في الموردين
     ============================================================ */
  // 🔧 بناء صفوف الموردين فقط (منفصل عن الصفحة)
  _buildSupplierRows: (slicedSuppliers) => {
    let supRows = '';
    slicedSuppliers.visible.forEach(c => {
      const bal = ContactLedger.calculateBalance(c.id);
      const info = ContactLedger.interpretBalance(bal);
      supRows += `<tr>
        <td><a href="#" onclick="event.preventDefault();Person.open(${c.id})" style="color:var(--gold);font-weight:800;text-decoration:underline;">${UI.esc(c.name)}</a>${c.archived ? ' <span class="badge">📦</span>' : ''}</td>
        <td><span class="badge badge-gold">${UI.esc(c.type)}</span></td>
        <td>${UI.esc(c.phone) || '-'}</td>
        <td>${ContactLedger.balanceBadge(c.id)}</td>
        <td class="hide-print">
          <button class="btn btn-sm" style="background:#0e7490;color:white;border:none;font-weight:800;" onclick="PurchaseModule.open(${c.id})">📦 شراء</button>
          <button class="btn btn-sm" style="background:#2563EB;color:white;border:none;" onclick="Person.open(${c.id})" title="كل التعاملات + الطباعة + التفاصيل">📒 الحساب</button>
          ${info.status === 'creditor' ? `<button class="btn btn-success btn-sm" onclick="SuppliersModule.openPay(${c.id})">💵 سداد</button>` : ''}
          <button class="btn btn-sm" style="background:#8b5cf6;color:white;border:none;" onclick="SuppliersModule.openDeposit(${c.id})">🪙 عربون</button>
          <button class="btn btn-sm" style="background:#0891b2;color:white;border:none;" onclick="SuppliersModule.openBarter(${c.id})">🔄 مقايضة</button>
          <button class="btn btn-sm" style="background:#25D366;color:white;border:none;" onclick="UI.waMenu(${c.id}, {isSupplier:true})">📲 واتساب</button>
          <button class="btn btn-secondary btn-sm" onclick="SuppliersModule.editSupplier(${c.id})">✏️ تعديل</button>
        </td>
      </tr>`;
    });
    supRows += LazyRender.footerRow('suppliers-list', slicedSuppliers, 'SuppliersModule.render()', 5);
    return supRows || '<tr><td colspan="5" class="text-center text-gray-400 py-6">لا يوجد موردين مطابقين للبحث</td></tr>';
  },

  // يحدّث جدول الموردين فقط (يمنع الهزة وفقدان المؤشر)
  _updateSupplierList: () => {
    const S = Core.get();
    let suppliers = S.customers.filter(c => c.type === 'الموردين' && !c.archived);
    const fName = SuppliersModule._searchName;
    if (fName) suppliers = (typeof SmartSearch !== 'undefined')
      ? suppliers.map(c => ({ c, s: SmartSearch.score(fName, [c.name, c.phone], SmartSearch.boostOf('supplier', c.id)) }))
          .filter(x => x.s >= 0).sort((a, b) => b.s - a.s).map(x => x.c)
      : suppliers.filter(c => (c.name || '').includes(fName) || (c.phone || '').includes(fName));
    const sliced = LazyRender.slice('suppliers-list', suppliers);
    const tbody = document.getElementById('sup_list_tbody');
    if (tbody) tbody.innerHTML = SuppliersModule._buildSupplierRows(sliced);
  },

  searchSuppliers: () => {
    const sn = document.getElementById('sup_search_name');
    // النص اللى اتكتب فعلاً (من غير جزء الإكمال التلقائى المتحدّد)
    SuppliersModule._searchName = (sn ? ((typeof SmartSearch !== 'undefined') ? SmartSearch.typed(sn) : sn.value) : '').trim();
    SuppliersModule._searchCat = document.getElementById('sup_search_cat')?.value || '';
    LazyRender.reset('suppliers-list');
    // نحدّث الجدول بس (الخانة تفضل ثابتة، مفيش هزة)
    SuppliersModule._updateSupplierList();
  },

  clearSearch: () => {
    SuppliersModule._searchName = '';
    SuppliersModule._searchCat = '';
    LazyRender.reset('suppliers-list');
    SuppliersModule.render();
  },

  /* ============================================================
     ➕ 5) إضافة مورد جديد (مع رصيد افتتاحي)
     ============================================================ */
  openAddSupplier: () => {
    const old = document.getElementById('addSupplierModal');
    if (old) old.remove();
    const S = Core.get();

    const modal = document.createElement('div');
    modal.id = 'addSupplierModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width: 520px; text-align: right; max-height: 92vh; overflow-y: auto;">
        <div style="text-align: center; margin-bottom: 16px;">
          <div style="font-size: 44px; margin-bottom: 6px;">🚚</div>
          <h3 style="font-size: 20px; font-weight: 900; margin: 0;">إضافة مورد جديد</h3>
        </div>

        <div class="login-field">
          <label class="form-label">اسم المورد *</label>
          <input type="text" id="add_sup_name" class="form-input" placeholder="مثال: مورد قطع غيار" autocomplete="off">
        </div>

        <div class="login-field">
          <label class="form-label">الهاتف</label>
          <input type="tel" id="add_sup_phone" class="form-input" placeholder="01xxxxxxxxx" autocomplete="off">
        </div>

        <input type="hidden" id="add_sup_cat" value="${Core.SUPPLIER_TYPE}">

        <div class="login-field">
          <label class="form-label">العنوان (اختياري)</label>
          <input type="text" id="add_sup_address" class="form-input" autocomplete="off">
        </div>

        <div style="background: var(--bg-elevated); padding: 12px; border-radius: 8px; border-right: 4px solid var(--gold); margin-bottom: 12px;">
          <label class="form-label">💼 الرصيد الافتتاحي (اختياري)</label>
          <div style="display: flex; gap: 8px;">
            <select id="add_sup_balance_type" class="form-select" style="flex: 0 0 45%;">
              <option value="0">مفيش رصيد سابق</option>
              <option value="owed">🔴 له مستحقات (دين عليّا)</option>
              <option value="owing">🟢 متبقى عليه (المورد عليه فلوس)</option>
            </select>
            <input type="number" id="add_sup_balance_amount" class="form-input" placeholder="المبلغ" min="0" value="0" style="flex: 1;">
          </div>
          <div style="font-size: 11px; color: var(--text-secondary); margin-top: 6px;">
            ده الرصيد المتبقي من تعاملات سابقة قبل ما تسجّله في النظام.
          </div>
        </div>

        <div id="addSupError" style="color: var(--red); font-weight: bold; font-size: 12px; min-height: 16px; margin-bottom: 8px; text-align: center;"></div>

        <div style="display: flex; gap: 10px;">
          <button class="btn btn-secondary" style="flex: 0 0 30%;" onclick="document.getElementById('addSupplierModal').remove()">إلغاء</button>
          <button class="btn btn-primary" style="flex: 1;" onclick="SuppliersModule.submitNewSupplier()">✅ إضافة المورد</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('add_sup_name')?.focus(), 100);
  },

  submitNewSupplier: () => {
    const S = Core.get();
    const name = document.getElementById('add_sup_name').value.trim();
    const phone = document.getElementById('add_sup_phone').value.trim();
    const type = document.getElementById('add_sup_cat').value;
    const address = document.getElementById('add_sup_address').value.trim();
    const balType = document.getElementById('add_sup_balance_type').value;
    const balAmount = parseFloat(document.getElementById('add_sup_balance_amount').value) || 0;
    const errEl = document.getElementById('addSupError');

    if (!name) { errEl.textContent = '⚠️ اسم المورد مطلوب'; return; }
    if (S.customers.find(c => c.name === name)) { errEl.textContent = '⚠️ يوجد مورد بنفس الاسم'; return; }

    // إنشاء المورد
    const opening = balType === 'owed' ? balAmount : balType === 'owing' ? -balAmount : 0;
    const newSup = {
      id: S.nextIds.cust++,
      name,
      phone,
      type,
      address,
      transactions: [],
      debt: 0,
      supplierDebt: 0,        // مش بتُستخدم - الرصيد محسوب من Ledger
      openingBalance: opening,
      createdAt: new Date().toISOString()
    };
    S.customers.push(newSup);

    // تسجيل الرصيد الافتتاحي في الـ Ledger
    if (opening !== 0) {
      SuppliersLedger.addEntry({
        supplierId: newSup.id,
        type: 'opening',
        description: 'رصيد افتتاحي عند إضافة المورد',
        debit: opening < 0 ? Math.abs(opening) : 0,
        credit: opening > 0 ? opening : 0,
        date: newSup.createdAt
      });
    }

    Core.log('إضافة مورد جديد', `${name} (رصيد افتتاحي: ${UI.cur(opening)})`);
    Core.save();
    document.getElementById('addSupplierModal').remove();
    UI.toast('✅ تم إضافة المورد', 'success');
    SuppliersModule._lastSup = newSup.id;
    SuppliersModule._lastCat = type;
    SuppliersModule.render();
  },

  /* ============================================================
     ✏️ 6) تعديل بيانات المورد
     ============================================================ */
  editSupplier: (id) => {
    const S = Core.get();
    const sup = S.customers.find(c => c.id === id);
    if (!sup) return;

    const old = document.getElementById('editSupplierModal');
    if (old) old.remove();

    const cats = S.settings.categories.map(c =>
      `<option value="${UI.esc(c)}" ${c === sup.type ? 'selected' : ''}>${UI.esc(c)}</option>`
    ).join('');

    const modal = document.createElement('div');
    modal.id = 'editSupplierModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width: 520px; text-align: right; max-height: 92vh; overflow-y: auto;">
        <div style="text-align: center; margin-bottom: 16px;">
          <div style="font-size: 44px; margin-bottom: 6px;">✏️</div>
          <h3 style="font-size: 20px; font-weight: 900; margin: 0;">تعديل بيانات المورد</h3>
        </div>

        <div class="login-field">
          <label class="form-label">اسم المورد</label>
          <input type="text" id="edit_sup_name" class="form-input" value="${UI.esc(sup.name)}" autocomplete="off">
        </div>

        <div class="login-field">
          <label class="form-label">الهاتف</label>
          <input type="tel" id="edit_sup_phone" class="form-input" value="${UI.esc(sup.phone || '')}" autocomplete="off">
        </div>

        <div class="login-field">
          <label class="form-label">الفئة</label>
          <select id="edit_sup_cat" class="form-select">${cats}</select>
        </div>

        <div class="login-field">
          <label class="form-label">العنوان</label>
          <input type="text" id="edit_sup_address" class="form-input" value="${UI.esc(sup.address || '')}" autocomplete="off">
        </div>

        <div style="background: var(--bg-elevated); padding: 12px 14px; border-radius: 8px; border-right: 4px solid var(--gold); margin-bottom: 14px;">
          <div style="font-weight: 800; font-size: 13px; margin-bottom: 8px;">💰 تعديل الرصيد يدوياً</div>
          <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 8px;">
            الرصيد الحالي الصافي: <strong>${(() => {
              const led = ContactLedger.calculateBalance(id);
              const net = led - (sup.debt || 0);
              if (net > 0.01) return '<span style="color:var(--red)">🔴 له ' + UI.cur(net) + '</span>';
              if (net < -0.01) return '<span style="color:var(--green)">🟢 عليه ' + UI.cur(Math.abs(net)) + '</span>';
              return '<span style="color:var(--text-secondary)">⚪ متعادل</span>';
            })()}</strong>
          </div>
          <div style="display: flex; gap: 8px;">
            <select id="edit_sup_adjust_type" class="form-select" style="flex: 0 0 48%;">
              <option value="none">مفيش تعديل</option>
              <option value="addOwed">🔴 زوّد ليه مستحقات (عليّا له)</option>
              <option value="addOwes">🟢 زوّد عليه دين (ليّا عنده)</option>
            </select>
            <input type="number" id="edit_sup_adjust_amount" class="form-input" placeholder="المبلغ" min="0" value="0" style="flex: 1;">
          </div>
        </div>

        <div id="editSupError" style="color: var(--red); font-weight: bold; font-size: 12px; min-height: 16px; margin-bottom: 8px; text-align: center;"></div>

        <div style="display: flex; gap: 10px;">
          <button class="btn btn-secondary" style="flex: 0 0 30%;" onclick="document.getElementById('editSupplierModal').remove()">إلغاء</button>
          <button class="btn btn-primary" style="flex: 1;" onclick="SuppliersModule.submitEditSupplier(${id})">💾 حفظ التعديلات</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  submitEditSupplier: (id) => {
    const S = Core.get();
    const sup = S.customers.find(c => c.id === id);
    if (!sup) return;
    const name = document.getElementById('edit_sup_name').value.trim();
    const phone = document.getElementById('edit_sup_phone').value.trim();
    const type = document.getElementById('edit_sup_cat').value;
    const address = document.getElementById('edit_sup_address').value.trim();
    const errEl = document.getElementById('editSupError');

    if (!name) { errEl.textContent = '⚠️ الاسم مطلوب'; return; }
    const dupe = S.customers.find(c => c.id !== id && c.name === name);
    if (dupe) { errEl.textContent = '⚠️ يوجد مورد آخر بنفس الاسم'; return; }

    sup.name = name;
    sup.phone = phone;
    sup.type = type;
    sup.address = address;

    // تعديل الرصيد يدوياً (لو طُلب) عبر Ledger entry
    const adjustType = document.getElementById('edit_sup_adjust_type')?.value || 'none';
    const adjustAmount = parseFloat(document.getElementById('edit_sup_adjust_amount')?.value) || 0;
    if (adjustType !== 'none' && adjustAmount > 0) {
      if (adjustType === 'addOwed') {
        // زوّد ليه مستحقات = credit (عليّا له)
        SuppliersLedger.addEntry({
          supplierId: id, type: 'opening',
          description: 'تعديل رصيد يدوي (زيادة مستحقات له)',
          credit: adjustAmount, refType: 'manualAdjust', date: new Date().toISOString()
        });
      } else if (adjustType === 'addOwes') {
        // زوّد عليه دين = debit (ليّا عنده)
        SuppliersLedger.addEntry({
          supplierId: id, type: 'opening',
          description: 'تعديل رصيد يدوي (زيادة دين عليه)',
          debit: adjustAmount, refType: 'manualAdjust', date: new Date().toISOString()
        });
      }
      Core.log('تعديل رصيد مورد يدوياً', `${name}: ${adjustType === 'addOwed' ? 'له' : 'عليه'} ${UI.cur(adjustAmount)}`);
    }

    Core.log('تعديل بيانات مورد', `#${id} - ${name}`);
    Core.save();
    document.getElementById('editSupplierModal').remove();
    UI.toast('✅ تم حفظ التعديلات', 'success');
    SuppliersModule.render();
  },

  /* ============================================================
     📥 7) تسجيل توريد جديد (Atomic - مع Ledger Entry)
     ============================================================
     مثال (طبقاً للـ tasking):
        الرصيد القديم = -500 (المورد عليه ليّا 500)
        فاتورة جديدة = 2000
        المدفوع = 1000

     المعادلة:
        الفاتورة الواحدة في الـ Ledger:
          credit = 2000  (الفاتورة عليّا)
          debit  = 1000  (المدفوع منها)
          صافي ربط الفاتورة = +1000

        الرصيد النهائي = -500 + 1000 = +500
        ✅ (أنا مدين له 500)
     ============================================================ */
  submit: () => {
    const S = Core.get();
    const supId = parseInt(document.getElementById('sup_id').value);
    const prod = document.getElementById('sup_prod').value.trim();
    const bc = document.getElementById('sup_barcode').value.trim();
    const qty = parseInt(document.getElementById('sup_qty').value) || 0;
    const cost = parseFloat(document.getElementById('sup_cost').value) || 0;
    const sell = parseFloat(document.getElementById('sup_sell').value) || 0;
    const paid = parseFloat(document.getElementById('sup_paid').value) || 0;
    const mode = document.getElementById('sup_mode').value;

    // Validation
    if (!supId) return UI.toast('اختر المورد', 'error');
    if (!prod || qty <= 0 || cost < 0) return UI.toast('أدخل بيانات المنتج بشكل صحيح', 'error');
    if (paid < 0) return UI.toast('المدفوع لا يمكن أن يكون سالباً', 'error');
    const sup = S.customers.find(c => c.id === supId);
    if (!sup) return UI.toast('المورد غير موجود', 'error');

    const total = cost * qty;
    const payMethod = (mode === 'safe') ? 'cash' : mode;   // توافق مع القيمة القديمة
    if (paid > total) return UI.toast('المدفوع أكبر من إجمالي الفاتورة', 'error');
    if (payMethod !== 'external' && paid > 0 && !PayMethods.canDebit(payMethod, paid)) {
      return UI.toast(`رصيد ${PayMethods.shortName(payMethod)} لا يكفي للدفع (المتاح: ${UI.cur(PayMethods.getBalance(payMethod))})`, 'error');
    }

    // ⚛️ Atomic Transaction: نخزن snapshot للـ rollback
    const snapshot = {
      inventory: JSON.parse(JSON.stringify(S.inventory)),
      inbound: JSON.parse(JSON.stringify(S.inbound)),
      supplies: JSON.parse(JSON.stringify(S.supplies)),
      cashMoves: JSON.parse(JSON.stringify(S.cashMoves)),
      expenses: JSON.parse(JSON.stringify(S.expenses)),
      safeBalance: S.safeBalance,
      methodBalances: JSON.parse(JSON.stringify(S.methodBalances || {})),
      supplierLedger: JSON.parse(JSON.stringify(S.supplierLedger || [])),
      supDebt: sup.debt || 0
    };

    try {
      const now = new Date().toISOString();

      // 1) تحديث المخزون
      let item = S.inventory.find(i => i.name === prod || (bc && i.barcode === bc));
      if (item) {
        // 📜 الدستور (14): التكلفة متوسط مرجح من الدالة المركزية — مش "آخر سعر"
        Units.receive(item, qty, cost);
        if (sell) item.sellPrice = sell;
        if (bc) item.barcode = bc;
      } else {
        S.inventory.push({
          id: S.nextIds.item++,
          name: prod,
          barcode: bc,
          qty,
          buyPrice: cost,
          sellPrice: sell,
          createdAt: now
        });
      }

      // 2) سجل الـ Inbound
      S.inbound.push({ name: prod, qty, price: cost, date: now });

      // 3) سجل التوريد
      const supplyId = S.nextIds.sup++;
      S.supplies.push({
        id: supplyId,
        supplierId: supId,
        supplierName: sup.name,
        productName: prod,
        qty,
        unitCost: cost,
        total,
        paid,
        remaining: total - paid,
        payMode: payMethod,
        date: now,
        userId: 'admin'
      });

      // 4) 💳 الدفع من الحساب المختار (كاش/فودافون/إنستا باي...) أو توثيق خارجي
      if (paid > 0) {
        if (payMethod !== 'external') {
          PayMethods.debit(payMethod, paid, {
            type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `توريد ${prod} من ${sup.name} — ${PayMethods.shortName(payMethod)}`,
            extra: { refType: 'supply', refId: supplyId, supplierId: supId }
          });
          S.expenses.push({
            id: S.nextIds.exp++,
            bucket: 'توريد بضاعة', kind: 'stock',
            reason: `توريد ${prod} من ${sup.name} (${PayMethods.shortName(payMethod)})`,
            amount: paid,
            date: now
          });
        } else {
          PayMethods.external('out', paid, {
            type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `توريد ${prod} من ${sup.name} — دفع خارجي`,
            extra: { refType: 'supply', refId: supplyId, supplierId: supId }
          });
        }
      }

      // 5) ✨ تسجيل حركة Ledger للفاتورة
      SuppliersLedger.addEntry({
        supplierId: supId,
        type: 'purchase',
        description: `فاتورة شراء: ${prod} ×${qty}`,
        credit: total,     // البضاعة عليّا للمورد
        debit: paid,       // المدفوع منها
        refType: 'supply',
        refId: supplyId,
        date: now
      });

      // 5.b ✨ خصم دين العميل القديم (لو موجود)
      const oldCustomerDebt = sup.debt || 0;
      if (oldCustomerDebt > 0.01) {
        SuppliersLedger.addEntry({
          supplierId: supId,
          type: 'opening',
          description: `تسوية: دين عميل سابق (${UI.cur(oldCustomerDebt)})`,
          debit: oldCustomerDebt,   // كأنه دفع - يقلل اللي عليّا
          refType: 'customerDebtTransfer',
          refId: supplyId,
          date: now
        });
        sup.debt = 0; // تم نقل الدين للـ Ledger
        sup._oldDebtTransferredAt = now;
      }

      // 6) Audit
      Core.log('توريد بضاعة', `${prod} ×${qty} من ${sup.name} (إجمالي: ${UI.cur(total)}, مدفوع: ${UI.cur(paid)})`);

      SuppliersModule._lastCat = sup.type;
      SuppliersModule._lastSup = supId;
      Core.save();
      UI.toast('✅ تم تسجيل التوريد', 'success');
      SuppliersModule.render();

    } catch (err) {
      // 🚨 Rollback
      console.error('[Supply] Error - rolling back:', err);
      S.inventory = snapshot.inventory;
      S.inbound = snapshot.inbound;
      S.supplies = snapshot.supplies;
      S.cashMoves = snapshot.cashMoves;
      S.expenses = snapshot.expenses;
      S.safeBalance = snapshot.safeBalance;
      S.methodBalances = snapshot.methodBalances;
      S.supplierLedger = snapshot.supplierLedger;
      const supRevert = S.customers.find(c => c.id === supId);
      if (supRevert) supRevert.debt = snapshot.supDebt;
      UI.toast('❌ فشل تسجيل التوريد - تم التراجع عن التغييرات', 'error');
    }
  },

  /* ============================================================
     🗑️ 8) حذف توريد (Atomic مع إعادة بناء Ledger للمورد)
     ============================================================ */
  deleteSupply: async (supplyId) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('حذف فاتورة شراء/توريد'))) return;   // 🔑 كود المدير
    const S = Core.get();
    const supply = S.supplies.find(p => p.id === supplyId);
    if (!supply) return UI.toast('التوريد غير موجود', 'error');

    if (!UI.confirm(`🗑️ حذف التوريد:\n${supply.productName} ×${supply.qty}\nمن ${supply.supplierName}\n\n⚠️ هيتم:\n• خصم الكمية من المخزون\n• حذف الحركة من حساب المورد\n• استرداد المبلغ المدفوع للخزنة (لو الدفع كان منها)\n\nمتأكد؟`)) return;

    const snapshot = {
      inventory: JSON.parse(JSON.stringify(S.inventory)),
      inbound: JSON.parse(JSON.stringify(S.inbound)),
      supplies: JSON.parse(JSON.stringify(S.supplies)),
      expenses: JSON.parse(JSON.stringify(S.expenses)),
      cashMoves: JSON.parse(JSON.stringify(S.cashMoves || [])),
      safeBalance: S.safeBalance,
      methodBalances: JSON.parse(JSON.stringify(S.methodBalances || {})),
      supplierLedger: JSON.parse(JSON.stringify(S.supplierLedger || []))
    };

    try {
      // 1) خصم الكمية من المخزون — V9: فاتورة الشراء ممكن يكون فيها كذا صنف وبوحدات
      if (Array.isArray(supply.items) && supply.items.length) {
        supply.items.forEach(l => {
          const it = S.inventory.find(i => i.id === l.id) || S.inventory.find(i => i.name === l.name);
          if (it) it.qty = Math.max(0, Math.round((it.qty - l.qty * (l.factor || 1)) * 1000) / 1000);
        });
      } else {
        const item = S.inventory.find(i => i.name === supply.productName);
        if (item) item.qty = Math.max(0, item.qty - supply.qty);
      }

      // 2) لو الدفع كان من حساب عندنا، رجّع الفلوس لنفس الحساب
      const paidMethod = (supply.payMode === 'safe') ? 'cash' : supply.payMode;
      if (paidMethod && paidMethod !== 'external' && supply.paid > 0) {
        PayMethods.credit(paidMethod, supply.paid, {
          type: 'استرداد (حذف توريد)', kind: 'supply-refund',
          description: `استرداد مدفوع توريد ${supply.productName} — ${PayMethods.shortName(paidMethod)}`,
          extra: { refType: 'supply', refId: supplyId }
        });
        // شيل المصروف المرتبط
        S.expenses = S.expenses.filter(e =>
          !(e.refType === 'supply' && e.refId === supplyId) &&
          !(e.bucket === 'توريد بضاعة' && e.reason && e.reason.includes(supply.productName) && e.amount === supply.paid)
        );
      }

      // 3) شيل التوريد
      S.supplies = S.supplies.filter(p => p.id !== supplyId);

      // 4) شيل حركة الـ Ledger المرتبطة
      SuppliersLedger.removeByRef('supply', supplyId);

      Core.log('حذف توريد', `#${supplyId} - ${supply.productName} من ${supply.supplierName}`);
      Core.save();
      UI.toast('✅ تم حذف التوريد', 'success');
      SuppliersModule.render();
    } catch (err) {
      console.error('[DeleteSupply] Rollback:', err);
      S.inventory = snapshot.inventory;
      S.inbound = snapshot.inbound;
      S.supplies = snapshot.supplies;
      S.expenses = snapshot.expenses;
      S.cashMoves = snapshot.cashMoves;
      S.safeBalance = snapshot.safeBalance;
      S.methodBalances = snapshot.methodBalances;
      S.supplierLedger = snapshot.supplierLedger;
      UI.toast('❌ فشل الحذف - تم التراجع', 'error');
    }
  },

  /* ============================================================
     💵 9) سداد دفعة للمورد (Atomic مع Ledger Entry)
     ============================================================ */
  openPay: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    // بعد التوحيد: الرصيد السالب معناه "له عندنا" (إحنا مدينين للمورد)
    const ledgerBal = ContactLedger.calculateBalance(id);
    const netBal = Math.max(0, -ledgerBal);   // المستحق عليّا للمورد = القيمة المطلقة للرصيد السالب
    if (netBal <= 0) return UI.toast('لا توجد مستحقات لهذا المورد (الحساب متعادل أو المورد مدين لنا)', 'error');

    // بناء صف التفاصيل
    let detailsRows = `<div style="display:flex;justify-content:space-between;padding:4px 0;font-size:13px;">
        <span>🟢 له عندنا (من التوريدات):</span><strong style="color:var(--green);">${UI.cur(netBal)}</strong></div>`;

    const old = document.getElementById('paySupplierModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'paySupplierModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width: 480px; text-align: right; max-height: 92vh; overflow-y: auto;">
        <div style="text-align: center; margin-bottom: 16px;">
          <div style="font-size: 44px; margin-bottom: 6px;">💵</div>
          <h3 style="font-size: 20px; font-weight: 900; margin: 0;">سداد دفعة للمورد</h3>
        </div>
        <input type="hidden" id="pay_sup_id" value="${id}">

        <div style="background: var(--bg-elevated); padding: 12px 14px; border-radius: 8px; margin-bottom: 12px; border-right: 4px solid var(--gold);">
          <div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">المورد</div>
          <div style="font-size: 16px; font-weight: 800;">${UI.esc(c.name)}</div>
        </div>

        <div style="background: var(--bg-elevated); padding: 12px 14px; border-radius: 8px; margin-bottom: 16px; border-right: 4px solid var(--green);">
          ${detailsRows}
          <div style="display:flex;justify-content:space-between;padding:8px 0 0;border-top:2px solid var(--green);margin-top:6px;">
            <span style="font-weight:900;">📌 الصافي المستحق عليّا:</span>
            <strong style="font-size:20px;font-weight:900;color:var(--green);">${UI.cur(netBal)}</strong>
          </div>
        </div>

        <div class="login-field">
          <label class="form-label">💰 المبلغ المدفوع (تقدر تدفع كله أو جزء)</label>
          <input type="number" id="pay_amount" class="form-input"
                 max="${netBal}" min="0" value="${netBal}" step="0.01"
                 style="text-align: center; font-size: 22px; font-weight: 900; color: var(--green); padding: 14px;"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();SuppliersModule.doPay();}">
        </div>

        <div class="login-field">
          <label class="form-label">طريقة الدفع</label>
          <select id="pay_mode" class="form-select">
            ${PayMethods.optionsHTML('cash', true)}
          </select>
        </div>

        <div class="login-field">
          <label class="form-label">📝 ملاحظة (اختيارى)</label>
          <input type="text" id="pay_note" class="form-input">
        </div>

        <div id="payError" style="color: var(--red); font-weight: bold; font-size: 12px; min-height: 16px; margin-bottom: 8px; text-align: center;"></div>

        <div style="display: flex; gap: 10px;">
          <button class="btn btn-secondary" style="flex: 0 0 30%;" onclick="document.getElementById('paySupplierModal').remove()">إلغاء</button>
          <button class="btn btn-success" style="flex: 1;" onclick="SuppliersModule.doPay()">✅ تأكيد السداد</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('pay_amount')?.focus(), 100);
  },

  doPay: () => {
    const S = Core.get();
    const id = parseInt(document.getElementById('pay_sup_id').value);
    const amount = parseFloat(document.getElementById('pay_amount').value) || 0;
    const mode = document.getElementById('pay_mode').value;
    const errEl = document.getElementById('payError');
    const note = (document.getElementById('pay_note')?.value || '').trim();

    const sup = S.customers.find(c => c.id === id);
    if (!sup) { errEl.textContent = '❌ المورد غير موجود'; return; }
    if (amount <= 0) { errEl.textContent = '⚠️ المبلغ يجب أن يكون أكبر من صفر'; return; }

    const ledgerBal = ContactLedger.calculateBalance(id);
    const netBal = Math.max(0, -ledgerBal);   // المستحق عليّا = القيمة المطلقة للرصيد السالب
    if (amount > netBal + 0.01) { errEl.textContent = `⚠️ المبلغ أكبر من الصافي المستحق (${UI.cur(netBal)})`; return; }
    const payMethod = (mode === 'safe') ? 'cash' : mode;
    if (payMethod !== 'external' && !PayMethods.canDebit(payMethod, amount)) { errEl.textContent = `⚠️ رصيد ${PayMethods.shortName(payMethod)} لا يكفي`; return; }

    const snapshot = {
      cashMoves: JSON.parse(JSON.stringify(S.cashMoves || [])),
      expenses: JSON.parse(JSON.stringify(S.expenses)),
      safeBalance: S.safeBalance,
      methodBalances: JSON.parse(JSON.stringify(S.methodBalances || {})),
      supplierLedger: JSON.parse(JSON.stringify(S.supplierLedger || [])),
      supDebt: sup.debt || 0
    };

    try {
      const now = new Date().toISOString();

      // 1) 💳 السداد من الحساب المختار + حركة في الكشف المركزي (أو توثيق خارجي)
      let move;
      if (payMethod !== 'external') {
        move = PayMethods.debit(payMethod, amount, {
          type: 'سداد للمورد', kind: 'supplier-payment', date: now,
          description: `سداد دفعة لـ ${sup.name} — ${PayMethods.shortName(payMethod)}`,
          extra: { supplierId: id, supplierName: sup.name, mode: payMethod }
        });
        S.expenses.push({
          id: S.nextIds.exp++,
          bucket: 'توريد بضاعة', kind: 'stock',
          reason: `سداد دفعة لـ ${sup.name} (${PayMethods.shortName(payMethod)})`,
          amount,
          date: now, moveId: move ? move.id : null
        });
      } else {
        move = PayMethods.external('out', amount, {
          type: 'سداد للمورد', kind: 'supplier-payment', date: now,
          description: `سداد دفعة لـ ${sup.name} — دفع خارجي`,
          extra: { supplierId: id, supplierName: sup.name, mode: 'external' }
        });
      }

      // 2) ✨ تسجيل حركة Ledger
      SuppliersLedger.addEntry({
        supplierId: id,
        type: 'payment',
        description: `سداد دفعة (${PayMethods.shortName(payMethod)})`,
        debit: amount,
        refType: 'cashMove',
        refId: move ? move.id : null,
        moveId: move ? move.id : null,
        date: now, note
      });

      Core.log('سداد دفعة للمورد', `${UI.cur(amount)} لـ ${sup.name} (${PayMethods.shortName(payMethod)})`);
      Core.save();
      if (typeof WaEvents !== 'undefined') setTimeout(() => WaEvents.fire('supplierPayment', { supplier: sup, amount, method: payMethod }), 400);
      document.getElementById('paySupplierModal').remove();
      UI.toast('✅ تم السداد', 'success');
      SuppliersModule.render();
    } catch (err) {
      console.error('[Pay] Rollback:', err);
      S.cashMoves = snapshot.cashMoves;
      S.expenses = snapshot.expenses;
      S.safeBalance = snapshot.safeBalance;
      S.methodBalances = snapshot.methodBalances;
      S.supplierLedger = snapshot.supplierLedger;
      sup.debt = snapshot.supDebt;
      UI.toast('❌ فشل السداد - تم التراجع', 'error');
    }
  },

  /* ============================================================
     🪙 نظام العربون (دفع مقابل بضاعة لسه مستلمتهاش)
     ============================================================
     - openDeposit: modal لتسجيل عربون
     - doDeposit: يسجل العربون (يخصم من الخزنة أو خارجي)
     - receiveDeposit: استلام البضاعة → يدخل سعر الشراء ويحوّل العربون لدفعة
     - cancelDeposit: إلغاء العربون (يرجّع الفلوس)
     ============================================================ */
  openDeposit: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    const old = document.getElementById('depositModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'depositModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:480px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:44px;">🪙</div>
          <h3 style="font-size:20px;font-weight:900;margin:4px 0;color:#8b5cf6;">دفع عربون مقابل بضاعة</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin:0;">بضاعة لسه مستلمتهاش — هتستلمها لاحقاً</p>
        </div>
        <input type="hidden" id="dep_sup_id" value="${id}">

        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin-bottom:12px;border-right:4px solid #8b5cf6;">
          <div style="font-size:12px;color:var(--text-secondary);">المورد</div>
          <div style="font-size:16px;font-weight:800;">${UI.esc(c.name)}</div>
        </div>

        <div class="login-field">
          <label class="form-label">📝 بيان البضاعة (اختياري)</label>
          <input type="text" id="dep_note" class="form-input" placeholder="مثال: 100 كرسي خشب">
        </div>

        <div class="login-field">
          <label class="form-label">🪙 قيمة العربون</label>
          <input type="number" id="dep_amount" class="form-input" min="0" value="0" step="0.01"
                 style="text-align:center;font-size:20px;font-weight:900;color:#8b5cf6;">
        </div>

        <div class="login-field">
          <label class="form-label">طريقة الدفع</label>
          <select id="dep_mode" class="form-select">
            ${PayMethods.optionsHTML('external', true, true)}
          </select>
        </div>

        <div id="depError" style="color:var(--red);font-size:12px;min-height:16px;text-align:center;margin-bottom:8px;"></div>

        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('depositModal').remove()">إلغاء</button>
          <button class="btn" style="flex:1;background:#8b5cf6;color:white;border:none;" onclick="SuppliersModule.doDeposit()">🪙 تسجيل العربون</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('dep_amount')?.focus(), 100);
  },

  doDeposit: () => {
    const S = Core.get();
    const id = parseInt(document.getElementById('dep_sup_id').value);
    const amount = parseFloat(document.getElementById('dep_amount').value) || 0;
    const note = document.getElementById('dep_note').value.trim();
    const mode = document.getElementById('dep_mode').value;
    const errEl = document.getElementById('depError');
    const sup = S.customers.find(c => c.id === id);
    if (!sup) { errEl.textContent = '❌ المورد غير موجود'; return; }
    if (amount <= 0) { errEl.textContent = '⚠️ أدخل قيمة العربون'; return; }
    const depMethod = (mode === 'safe') ? 'cash' : mode;
    if (depMethod !== 'external' && !PayMethods.canDebit(depMethod, amount)) { errEl.textContent = `⚠️ رصيد ${PayMethods.shortName(depMethod)} لا يكفي`; return; }

    const now = new Date().toISOString();
    if (!S.supplierDeposits) S.supplierDeposits = [];
    if (!S.nextIds.deposit) S.nextIds.deposit = 1;
    const depId = S.nextIds.deposit++;

    S.supplierDeposits.push({
      id: depId, supplierId: id, supplierName: sup.name,
      amount, note, payMode: depMethod, status: 'pending', date: now
    });

    // 💳 يتخصم فعلاً من الحساب المختار (كاش/فودافون/إنستا باي...)
    if (depMethod !== 'external') {
      PayMethods.debit(depMethod, amount, {
        type: 'عربون لمورد', kind: 'supplier-deposit', date: now,
        description: `عربون لـ ${sup.name}${note ? ' (' + note + ')' : ''} — ${PayMethods.shortName(depMethod)}`,
        extra: { refType: 'deposit', refId: depId, supplierId: id }
      });
      S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `عربون لـ ${sup.name}${note ? ' (' + note + ')' : ''} (${PayMethods.shortName(depMethod)})`, amount, date: now });
    } else {
      PayMethods.external('out', amount, {
        type: 'عربون لمورد', kind: 'supplier-deposit', date: now,
        description: `عربون لـ ${sup.name}${note ? ' (' + note + ')' : ''} — دفع خارجي`,
        extra: { refType: 'deposit', refId: depId, supplierId: id }
      });
    }

    // 📊 العربون ينزل في كشف حساب المورد: debit (دفعنا له = على المورد لينا)
    if (typeof ContactLedger !== 'undefined') {
      ContactLedger.ensureMigrated(id);
      ContactLedger.addEntry({ contactId: id, type: 'deposit', description: `عربون${note ? ' - ' + note : ''}`, debit: amount, credit: 0, refType: 'deposit', refId: depId, category: sup.type, date: now });
    }

    Core.log('🪙 دفع عربون لمورد', `${UI.cur(amount)} لـ ${sup.name}${note ? ' - ' + note : ''}`);
    Core.save();
    document.getElementById('depositModal').remove();
    UI.toast('✅ تم تسجيل العربون', 'success');

    // نعيد رسم الصفحة (الواجهة تتحدّث فوراً والعربون يظهر في القائمة المعلّقة)
    SuppliersModule.render();
  },

  // 📲 إرسال إيصال عربون واتساب (بدون تعطيل البرنامج)
  sendDepositReceipt: (depId, format) => {
    const S = Core.get();
    const d = (S.supplierDeposits || []).find(x => x.id === depId);
    if (!d) return UI.toast('العربون غير موجود', 'error');
    const sup = S.customers.find(c => c.id === d.supplierId);
    if (!sup || !sup.phone) return UI.toast('لا يوجد رقم لهذا المورد', 'error');
    const msg = `🪙 إيصال عربون\n${'─'.repeat(15)}\nالمورد: ${sup.name}\nقيمة العربون: ${UI.cur(d.amount)}\n${d.note ? 'مقابل: ' + d.note + '\n' : ''}التاريخ: ${UI.dateTime(d.date)}\n${'─'.repeat(15)}\n${S.settings.showroomName}`;
    return SendKit.send({ doc: { kind: 'supplierDep', id: sup.id, amount: d.amount, methodText: d.payMode === 'external' ? 'دفع خارجى' : PayMethods.shortName(d.payMode || 'cash'), note: d.note || '', date: d.date },
      text: msg, phone: sup.phone, name: sup.name, customerId: sup.id, format, label: `إيصال عربون — ${sup.name}`, refType: 'supplierPayment', refId: d.id });
  },

  // 📦 استلام البضاعة → يفتح نموذج توريد مع تحويل العربون لدفعة
  receiveDeposit: (depId) => {
    const S = Core.get();
    const dep = (S.supplierDeposits || []).find(d => d.id === depId);
    if (!dep) return;
    const sup = S.customers.find(c => c.id === dep.supplierId);
    if (!sup) return;

    const old = document.getElementById('receiveDepositModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'receiveDepositModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:520px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:44px;">📦</div>
          <h3 style="font-size:20px;font-weight:900;margin:4px 0;">استلام البضاعة</h3>
        </div>
        <input type="hidden" id="rcv_dep_id" value="${depId}">

        <div class="tint-purple" style="padding:10px 14px;border-radius:8px;margin-bottom:12px;border-right:4px solid #8b5cf6;">
          <div style="font-size:12px;color:inherit;opacity:0.85;">العربون المدفوع مسبقاً</div>
          <div style="font-size:20px;font-weight:900;color:inherit;">${UI.cur(dep.amount)}</div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">المورد: ${UI.esc(sup.name)}${dep.note ? ' • ' + UI.esc(dep.note) : ''}</div>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div><label class="form-label">اسم المنتج</label><input type="text" id="rcv_prod" class="form-input" value="${UI.esc(dep.note || '')}"></div>
          <div><label class="form-label">باركود (اختياري)</label><input type="text" id="rcv_barcode" class="form-input"></div>
          <div><label class="form-label">الكمية</label><input type="number" id="rcv_qty" class="form-input" min="1" value="1" oninput="UI.debounced('recvCalc', () => SuppliersModule._recvCalc())"></div>
          <div><label class="form-label">سعر الشراء للوحدة</label><input type="number" id="rcv_cost" class="form-input" min="0" value="0" oninput="UI.debounced('recvCalc', () => SuppliersModule._recvCalc())"></div>
          <div><label class="form-label">سعر البيع</label><input type="number" id="rcv_sell" class="form-input" min="0" value="0"></div>
          <div><label class="form-label">مدفوع إضافي الآن</label><input type="number" id="rcv_extra_paid" class="form-input" min="0" value="0" oninput="UI.debounced('recvCalc', () => SuppliersModule._recvCalc())"></div>
        </div>

        <div id="rcv_calc" style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin:12px 0;font-size:13px;"></div>

        <div class="login-field">
          <label class="form-label">طريقة دفع الإضافي (لو فيه)</label>
          <select id="rcv_mode" class="form-select">
            ${PayMethods.optionsHTML('external', true, true)}
          </select>
        </div>

        <div id="rcvError" style="color:var(--red);font-size:12px;min-height:16px;text-align:center;margin-bottom:8px;"></div>

        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('receiveDepositModal').remove()">إلغاء</button>
          <button class="btn btn-success" style="flex:1;" onclick="SuppliersModule.doReceiveDeposit()">📦 تأكيد الاستلام</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => { document.getElementById('rcv_cost')?.focus(); SuppliersModule._recvCalc(); }, 100);
  },

  _recvCalc: () => {
    const S = Core.get();
    const depId = parseInt(document.getElementById('rcv_dep_id')?.value || 0);
    const dep = (S.supplierDeposits || []).find(d => d.id === depId);
    if (!dep) return;
    const qty = parseFloat(document.getElementById('rcv_qty')?.value || 0);
    const cost = parseFloat(document.getElementById('rcv_cost')?.value || 0);
    const extra = parseFloat(document.getElementById('rcv_extra_paid')?.value || 0);
    const prodName = document.getElementById('rcv_prod')?.value.trim() || '';
    const total = qty * cost;
    const totalPaid = dep.amount + extra;
    const remaining = total - totalPaid;
    const box = document.getElementById('rcv_calc');
    if (!box) return;

    // 🔔 تنبيه: لو سعر الشرا مختلف عن آخر سعر شرا للصنف
    let priceWarn = '';
    if (prodName && cost > 0) {
      const existing = S.inventory.find(i => i.name === prodName);
      if (existing && existing.buyPrice > 0) {
        const diff = cost - existing.buyPrice;
        const pct = Math.abs(diff / existing.buyPrice * 100);
        if (pct >= 10) {
          const dir = diff > 0 ? 'أعلى' : 'أقل';
          const color = diff > 0 ? 'var(--red)' : 'var(--green)';
          priceWarn = `<div style="margin-top:6px;padding:6px 8px;background:${diff > 0 ? '#fef2f2' : '#f0fdf4'};border-radius:6px;font-size:12px;color:${color};font-weight:700;">
            🔔 تنبيه: سعر الشرا ده ${dir} من آخر سعر (${UI.cur(existing.buyPrice)}) بـ ${pct.toFixed(0)}%
          </div>`;
        }
      }
    }

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;padding:3px 0;"><span>إجمالي الفاتورة:</span><strong>${UI.cur(total)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:3px 0;color:#8b5cf6;"><span>العربون المدفوع مسبقاً:</span><strong>${UI.cur(dep.amount)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:3px 0;color:var(--green);"><span>مدفوع إضافي الآن:</span><strong>${UI.cur(extra)}</strong></div>
      <div style="display:flex;justify-content:space-between;padding:6px 0 0;border-top:2px solid var(--gold);margin-top:4px;font-weight:900;">
        <span>${remaining > 0 ? '🔴 المتبقي عليّا له:' : remaining < 0 ? '🟢 ليّا عنده:' : '✅ خالص:'}</span>
        <strong style="color:${remaining > 0 ? 'var(--red)' : remaining < 0 ? 'var(--green)' : 'var(--text-secondary)'};">${UI.cur(Math.abs(remaining))}</strong>
      </div>
      ${priceWarn}
    `;
  },

  doReceiveDeposit: () => {
    const S = Core.get();
    const depId = parseInt(document.getElementById('rcv_dep_id').value);
    const dep = (S.supplierDeposits || []).find(d => d.id === depId);
    if (!dep) return;
    const sup = S.customers.find(c => c.id === dep.supplierId);
    if (!sup) return;

    const prod = document.getElementById('rcv_prod').value.trim();
    const bc = document.getElementById('rcv_barcode').value.trim();
    const qty = parseInt(document.getElementById('rcv_qty').value) || 0;
    const cost = parseFloat(document.getElementById('rcv_cost').value) || 0;
    const sell = parseFloat(document.getElementById('rcv_sell').value) || 0;
    const extra = parseFloat(document.getElementById('rcv_extra_paid').value) || 0;
    const mode = document.getElementById('rcv_mode').value;
    const errEl = document.getElementById('rcvError');

    if (!prod || qty <= 0 || cost < 0) { errEl.textContent = '⚠️ أدخل بيانات المنتج بشكل صحيح'; return; }
    const extraMethod = (mode === 'safe') ? 'cash' : mode;
    if (extraMethod !== 'external' && extra > 0 && !PayMethods.canDebit(extraMethod, extra)) { errEl.textContent = `⚠️ رصيد ${PayMethods.shortName(extraMethod)} لا يكفي للدفع الإضافي`; return; }

    const total = qty * cost;
    const totalPaid = dep.amount + extra;

    const snapshot = {
      inventory: JSON.parse(JSON.stringify(S.inventory)),
      inbound: JSON.parse(JSON.stringify(S.inbound)),
      supplies: JSON.parse(JSON.stringify(S.supplies)),
      expenses: JSON.parse(JSON.stringify(S.expenses)),
      cashMoves: JSON.parse(JSON.stringify(S.cashMoves || [])),
      safeBalance: S.safeBalance,
      methodBalances: JSON.parse(JSON.stringify(S.methodBalances || {})),
      supplierLedger: JSON.parse(JSON.stringify(S.supplierLedger || [])),
      contactLedger: JSON.parse(JSON.stringify(S.contactLedger || [])),
      deposits: JSON.parse(JSON.stringify(S.supplierDeposits || []))
    };

    try {
      const now = new Date().toISOString();

      // 1) المخزون
      let item = S.inventory.find(i => i.name === prod || (bc && i.barcode === bc));
      if (item) { Units.receive(item, qty, cost); /* 📜 الدستور (14): متوسط مرجح */ if (sell) item.sellPrice = sell; if (bc) item.barcode = bc; }
      else { S.inventory.push({ id: S.nextIds.item++, name: prod, barcode: bc, qty, buyPrice: cost, sellPrice: sell, createdAt: now }); }

      S.inbound.push({ name: prod, qty, price: cost, date: now });

      // 2) التوريد
      const supplyId = S.nextIds.sup++;
      S.supplies.push({
        id: supplyId, supplierId: sup.id, supplierName: sup.name,
        productName: prod, qty, unitCost: cost, total, paid: totalPaid,
        remaining: total - totalPaid, payMode: mode, date: now, userId: 'admin',
        fromDeposit: depId
      });

      // 3) 💳 الدفع الإضافي من الحساب المختار
      if (extra > 0) {
        if (extraMethod !== 'external') {
          PayMethods.debit(extraMethod, extra, {
            type: 'دفع إضافي (استلام عربون)', kind: 'supply-payment', date: now,
            description: `دفع إضافي عند استلام ${prod} من ${sup.name} — ${PayMethods.shortName(extraMethod)}`,
            extra: { refType: 'supply', refId: supplyId, supplierId: sup.id }
          });
          S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `دفع إضافي عند استلام ${prod} من ${sup.name} (${PayMethods.shortName(extraMethod)})`, amount: extra, date: now });
        } else {
          PayMethods.external('out', extra, {
            type: 'دفع إضافي (استلام عربون)', kind: 'supply-payment', date: now,
            description: `دفع إضافي عند استلام ${prod} من ${sup.name} — دفع خارجي`,
            extra: { refType: 'supply', refId: supplyId, supplierId: sup.id }
          });
        }
      }

      // 4) Ledger القديم: الفاتورة credit=total، المدفوع debit=totalPaid (العربون + الإضافي)
      SuppliersLedger.addEntry({
        supplierId: sup.id, type: 'purchase',
        description: `فاتورة شراء (عربون مسبق): ${prod} ×${qty}`,
        credit: total, debit: totalPaid,
        refType: 'supply', refId: supplyId, date: now
      });

      // 4b) 📊 الكشف الموحّد: الفاتورة credit=total (شراء منه = له عندنا)
      //     المدفوع الإضافي debit=extra فقط (العربون اتسجّل debit وقت دفعه — مايتعدّش مرتين)
      if (typeof ContactLedger !== 'undefined') {
        ContactLedger.ensureMigrated(sup.id);
        ContactLedger.addEntry({ contactId: sup.id, type: 'purchase', description: `فاتورة شراء: ${prod} ×${qty}`, debit: 0, credit: total, refType: 'supply', refId: supplyId, category: sup.type, date: now });
        if (extra > 0) {
          ContactLedger.addEntry({ contactId: sup.id, type: 'pay', description: `دفع إضافي عند الاستلام`, debit: extra, credit: 0, refType: 'supply', refId: supplyId, category: sup.type, date: now });
        }
      }

      // 5) العربون يتحوّل لمستلم
      dep.status = 'received';
      dep.receivedAt = now;
      dep.supplyId = supplyId;

      Core.log('📦 استلام بضاعة عربون', `${prod} ×${qty} من ${sup.name} (عربون: ${UI.cur(dep.amount)}, إضافي: ${UI.cur(extra)})`);
      Core.save();
      document.getElementById('receiveDepositModal').remove();
      UI.toast('✅ تم استلام البضاعة وتحويل العربون لدفعة', 'success');
      SuppliersModule.render();
    } catch (err) {
      console.error('[ReceiveDeposit] Rollback:', err);
      S.inventory = snapshot.inventory;
      S.inbound = snapshot.inbound;
      S.supplies = snapshot.supplies;
      S.expenses = snapshot.expenses;
      S.safeBalance = snapshot.safeBalance;
      S.methodBalances = snapshot.methodBalances;
      S.cashMoves = snapshot.cashMoves;
      S.supplierLedger = snapshot.supplierLedger;
      S.contactLedger = snapshot.contactLedger;
      S.supplierDeposits = snapshot.deposits;
      UI.toast('❌ فشل الاستلام - تم التراجع', 'error');
    }
  },

  cancelDeposit: async (depId) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('إلغاء عربون مورد'))) return;   // 🔑 كود المدير
    const S = Core.get();
    const dep = (S.supplierDeposits || []).find(d => d.id === depId);
    if (!dep) return;
    const depSrc = (dep.payMode === 'safe') ? 'cash' : dep.payMode;
    if (!UI.confirm(`إلغاء العربون؟\nالمورد: ${dep.supplierName}\nالقيمة: ${UI.cur(dep.amount)}\n\n${depSrc !== 'external' ? 'هيتم استرداد المبلغ لحساب ' + PayMethods.shortName(depSrc) + '.' : 'العربون كان دفع خارجي.'}`)) return;

    // 🔁 استرداد الفلوس لنفس الحساب اللي اتدفع منه
    if (depSrc && depSrc !== 'external') {
      PayMethods.credit(depSrc, dep.amount, {
        type: 'استرداد عربون', kind: 'deposit-refund',
        description: `استرداد عربون ${dep.supplierName} — ${PayMethods.shortName(depSrc)}`,
        extra: { refType: 'deposit', refId: depId }
      });
      S.expenses = S.expenses.filter(e => !(e.reason && e.reason.includes('عربون') && e.amount === dep.amount && e.reason.includes(dep.supplierName)));
    }
    // 📊 شيل حركة العربون من الكشف الموحّد
    if (typeof ContactLedger !== 'undefined') {
      ContactLedger.removeByRef('deposit', depId);
    }
    dep.status = 'cancelled';
    Core.log('🗑️ إلغاء عربون', `${UI.cur(dep.amount)} - ${dep.supplierName}`);
    Core.save();
    UI.toast('✅ تم إلغاء العربون', 'success');
    SuppliersModule.render();
  },

  /* ============================================================
     🔄 نظام المقايضة (تدي المورد بضاعة من مخزنك مقابل بضاعة منه)
     ============================================================
     - openBarter: modal تختار منتج من مخزنك تديه للمورد
     - doBarter: يخصم من المخزن + يسجل كـ دفعة للمورد (قيمة البضاعة)
     ============================================================ */
  openBarter: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;

    let itemOpts = '<option value="">- اختر صنف من مخزنك -</option>';
    S.inventory.filter(i => (i.qty || 0) > 0).forEach(i => {
      itemOpts += `<option value="${i.id}" data-price="${i.sellPrice || 0}" data-qty="${i.qty}">${UI.esc(i.name)} [متاح: ${i.qty}]</option>`;
    });

    const old = document.getElementById('barterModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'barterModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:520px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:44px;">🔄</div>
          <h3 style="font-size:20px;font-weight:900;margin:4px 0;color:#0891b2;">مقايضة بضاعة مع المورد</h3>
          <p style="font-size:12px;color:var(--text-secondary);margin:0;">تدي المورد بضاعة من مخزنك مقابل اللي عليّا له</p>
        </div>
        <input type="hidden" id="bar_sup_id" value="${id}">

        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin-bottom:12px;border-right:4px solid #0891b2;">
          <div style="font-size:12px;color:var(--text-secondary);">المورد</div>
          <div style="font-size:16px;font-weight:800;">${UI.esc(c.name)}</div>
          <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">${(() => {
            const led = ContactLedger.calculateBalance(id);
            const net = led - (c.debt || 0);
            if (net > 0.01) return '🔴 له عندك: ' + UI.cur(net);
            if (net < -0.01) return '🟢 عليه: ' + UI.cur(Math.abs(net));
            return '⚪ متعادل';
          })()}</div>
        </div>

        <div class="login-field">
          <label class="form-label">🛍️ الصنف اللي هتديه للمورد</label>
          <select id="bar_item" class="form-select" onchange="SuppliersModule._barterCalc()">${itemOpts}</select>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div><label class="form-label">الكمية</label><input type="number" id="bar_qty" class="form-input" min="1" value="1" oninput="UI.debounced('barCalc', () => SuppliersModule._barterCalc())"></div>
          <div><label class="form-label">سعر الوحدة (للمقايضة)</label><input type="number" id="bar_price" class="form-input" min="0" value="0" oninput="UI.debounced('barCalc', () => SuppliersModule._barterCalc())"></div>
        </div>

        <div id="bar_calc" style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin:12px 0;font-size:13px;"></div>

        <div id="barError" style="color:var(--red);font-size:12px;min-height:16px;text-align:center;margin-bottom:8px;"></div>

        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('barterModal').remove()">إلغاء</button>
          <button class="btn" style="flex:1;background:#0891b2;color:white;border:none;" onclick="SuppliersModule.doBarter()">🔄 تأكيد المقايضة</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },

  _barterCalc: () => {
    const sel = document.getElementById('bar_item');
    if (!sel) return;
    const opt = sel.options[sel.selectedIndex];
    const priceInput = document.getElementById('bar_price');
    // عبّي السعر تلقائياً من سعر البيع لو لسه صفر
    if (opt && opt.dataset.price && (!priceInput.value || priceInput.value === '0')) {
      priceInput.value = opt.dataset.price;
    }
    const qty = parseFloat(document.getElementById('bar_qty')?.value || 0);
    const price = parseFloat(priceInput?.value || 0);
    const value = qty * price;
    const maxQty = opt ? parseInt(opt.dataset.qty || 0) : 0;

    const box = document.getElementById('bar_calc');
    if (!box) return;
    let warn = '';
    if (opt && opt.value && qty > maxQty) {
      warn = `<div style="color:var(--red);font-weight:700;margin-top:4px;">⚠️ الكمية أكبر من المتاح (${maxQty})</div>`;
    }
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;padding:3px 0;"><span>قيمة البضاعة المقدّمة للمورد:</span><strong style="color:#0891b2;">${UI.cur(value)}</strong></div>
      <div style="font-size:11px;color:var(--text-secondary);margin-top:4px;">دي القيمة اللي هتتخصم من اللي عليّا للمورد (كأنها دفعة)</div>
      ${warn}
    `;
  },

  doBarter: () => {
    const S = Core.get();
    const id = parseInt(document.getElementById('bar_sup_id').value);
    const itemId = parseInt(document.getElementById('bar_item').value);
    const qty = parseInt(document.getElementById('bar_qty').value) || 0;
    const price = parseFloat(document.getElementById('bar_price').value) || 0;
    const errEl = document.getElementById('barError');
    const sup = S.customers.find(c => c.id === id);
    const item = S.inventory.find(i => i.id === itemId);

    if (!sup) { errEl.textContent = '❌ المورد غير موجود'; return; }
    if (!item) { errEl.textContent = '⚠️ اختر صنف من المخزن'; return; }
    if (qty <= 0) { errEl.textContent = '⚠️ أدخل كمية صحيحة'; return; }
    if (qty > item.qty) { errEl.textContent = `⚠️ الكمية أكبر من المتاح (${item.qty})`; return; }
    if (price <= 0) { errEl.textContent = '⚠️ أدخل سعر الوحدة'; return; }

    const value = qty * price;

    const snapshot = {
      inventory: JSON.parse(JSON.stringify(S.inventory)),
      supplierLedger: JSON.parse(JSON.stringify(S.supplierLedger || [])),
      barters: JSON.parse(JSON.stringify(S.barters || []))
    };

    try {
      const now = new Date().toISOString();

      // 1) اخصم من المخزن
      item.qty -= qty;

      // 2) سجل المقايضة
      if (!S.barters) S.barters = [];
      if (!S.nextIds.barter) S.nextIds.barter = 1;
      const barterId = S.nextIds.barter++;
      S.barters.push({
        id: barterId, supplierId: id, supplierName: sup.name,
        itemId, itemName: item.name, qty, unitPrice: price, value, date: now
      });

      // 3) Ledger: قيمة البضاعة تتسجل كـ دفعة (debit) للمورد
      SuppliersLedger.addEntry({
        supplierId: id, type: 'payment',
        description: `مقايضة: ${item.name} ×${qty} (بضاعة مقدّمة)`,
        debit: value, refType: 'barter', refId: barterId, date: now
      });

      Core.log('🔄 مقايضة مع مورد', `${item.name} ×${qty} بقيمة ${UI.cur(value)} لـ ${sup.name}`);
      Core.save();
      document.getElementById('barterModal').remove();
      UI.toast('✅ تمت المقايضة وخُصمت البضاعة من المخزن', 'success');
      SuppliersModule.render();
    } catch (err) {
      console.error('[Barter] Rollback:', err);
      S.inventory = snapshot.inventory;
      S.supplierLedger = snapshot.supplierLedger;
      S.barters = snapshot.barters;
      UI.toast('❌ فشلت المقايضة - تم التراجع', 'error');
    }
  },

  /* ============================================================
     🧾 10) كشف حساب احترافي (مع T-Account format)
     ============================================================ */
  openStatement: (id) => {
    if (typeof Privacy !== 'undefined' && !Privacy.guardBalance(id)) return;
    // 🔗 V19: الكشف القديم كان بيقرا الدفتر القديم لوحده ← دلوقتى كله بيفتح صفحة الشخص الموحّدة
    if (typeof Person !== 'undefined' && Person.open) return Person.open(id);
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;

    const entries = SuppliersLedger.getEntries(id);
    const finalBalance = ContactLedger.calculateBalance(id);
    const info = SuppliersLedger.interpretBalance(-finalBalance);

    // إجماليات
    const totalDebit = entries.reduce((s, e) => s + (e.debit || 0), 0);
    const totalCredit = entries.reduce((s, e) => s + (e.credit || 0), 0);

    // بناء صفوف الجدول
    let rows = '';
    if (entries.length === 0) {
      rows = '<tr><td colspan="8" class="text-center py-6 text-gray-400">لا توجد حركات</td></tr>';
    } else {
      entries.forEach((e, i) => {
        const typeLabel = ({
          opening: '<span class="badge badge-gold">رصيد افتتاحي</span>',
          purchase: '<span class="badge" style="background:#dbeafe;color:#1e40af">📥 فاتورة شراء</span>',
          payment: '<span class="badge" style="background:#dcfce7;color:#166534">💵 سداد دفعة</span>',
          return: '<span class="badge" style="background:#fef3c7;color:#92400e">↩️ مرتجع</span>'
        })[e.type] || `<span class="badge">${UI.esc(e.type)}</span>`;

        const runColor = e.runningBalance > 0 ? 'color:var(--red)' :
                         e.runningBalance < 0 ? 'color:var(--green)' :
                         'color:var(--text-secondary)';

        rows += `<tr>
          <td>${i + 1}</td>
          <td>${UI.dateTime(e.date)}</td>
          <td>#${e.id}${e.refId ? ` (ربط #${e.refId})` : ''}</td>
          <td>${typeLabel}</td>
          <td>${UI.esc(e.description)}</td>
          <td class="text-center" style="color:var(--green);font-weight:700">${e.debit ? UI.cur(e.debit) : '-'}</td>
          <td class="text-center" style="color:var(--red);font-weight:700">${e.credit ? UI.cur(e.credit) : '-'}</td>
          <td class="text-center font-bold" style="${runColor}">${UI.cur(Math.abs(e.runningBalance))} ${e.runningBalance > 0 ? '(عليّا)' : e.runningBalance < 0 ? '(ليّا)' : ''}</td>
          <td class="text-xs text-gray-500">${UI.esc(e.userId || '-')}</td>
        </tr>`;
      });
    }

    const balColorStyle = info.color === 'red' ? 'color:var(--red)' :
                         info.color === 'green' ? 'color:var(--green)' :
                         'color:var(--text-secondary)';

    document.getElementById('supStmtBody').innerHTML = `
      <!-- Header -->
      <div class="flex justify-between items-start mb-4 flex-wrap gap-3 pb-3" style="border-bottom: 2px solid var(--border)">
        <div>
          <div class="text-2xl font-black">${UI.esc(c.name)}</div>
          <div class="text-sm text-gray-500">${UI.esc(c.phone) || '-'} • ${UI.esc(c.type)}</div>
          ${c.address ? `<div class="text-xs text-gray-500 mt-1">📍 ${UI.esc(c.address)}</div>` : ''}
        </div>
        <div class="text-left">
          <div class="text-xs text-gray-500">حالة الحساب</div>
          <div class="text-3xl font-black" style="${balColorStyle}">${info.emoji} ${info.label}</div>
          <div class="text-2xl font-black" style="${balColorStyle}">${UI.cur(info.amount)}</div>
        </div>
      </div>

      <!-- Summary Cards -->
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4 text-center">
        <div class="p-3 bg-blue-50 rounded-lg">
          <div class="text-xs text-blue-800">عدد الحركات</div>
          <div class="font-black text-blue-700 mt-1 text-xl">${entries.length}</div>
        </div>
        <div class="p-3 bg-green-50 rounded-lg">
          <div class="text-xs text-green-800">إجمالي مدين (دفعات + مرتجعات)</div>
          <div class="font-black text-green-700 mt-1">${UI.cur(totalDebit)}</div>
        </div>
        <div class="p-3 bg-red-50 rounded-lg">
          <div class="text-xs text-red-800">إجمالي دائن (مشتريات + رصيد افتتاحي)</div>
          <div class="font-black text-red-700 mt-1">${UI.cur(totalCredit)}</div>
        </div>
        <div class="p-3 rounded-lg" style="background:var(--bg-elevated)">
          <div class="text-xs">الرصيد النهائي</div>
          <div class="font-black mt-1 text-xl" style="${balColorStyle}">${UI.cur(info.amount)}</div>
        </div>
      </div>

      <!-- T-Account Statement Table -->
      <h4 class="font-bold text-sm mb-2 mt-4">📊 كشف الحساب التفصيلي</h4>
      <div class="table-wrapper mb-4"><table>
        <thead>
          <tr>
            <th>#</th>
            <th>التاريخ</th>
            <th>رقم الحركة</th>
            <th>نوع الحركة</th>
            <th>الوصف</th>
            <th class="text-center">مدين (له ليّا)</th>
            <th class="text-center">دائن (عليّا له)</th>
            <th class="text-center">الرصيد بعد الحركة</th>
            <th>المستخدم</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
        <tfoot>
          <tr style="background: var(--bg-elevated); font-weight: 900;">
            <td colspan="5">الإجمالي</td>
            <td class="text-center" style="color:var(--green)">${UI.cur(totalDebit)}</td>
            <td class="text-center" style="color:var(--red)">${UI.cur(totalCredit)}</td>
            <td class="text-center text-xl" style="${balColorStyle}">${UI.cur(info.amount)}</td>
            <td>-</td>
          </tr>
        </tfoot>
      </table></div>

      <!-- Final Summary -->
      <div style="padding: 14px; background: var(--bg-elevated); border-radius: 8px; border-right: 4px solid ${info.color === 'red' ? 'var(--red)' : info.color === 'green' ? 'var(--green)' : '#9ca3af'}; margin-top: 12px;">
        <div class="text-sm font-bold mb-1">📋 الخلاصة:</div>
        <div class="text-base">${info.statementLabel}: <strong style="${balColorStyle}">${UI.cur(info.amount)}</strong></div>
      </div>

      ${(() => {
        const pending = (S.supplierDeposits || []).filter(d => d.supplierId === id && d.status === 'pending');
        if (!pending.length) return '';
        let depRows = pending.map(d => `
          <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed var(--border);font-size:13px;">
            <span>🪙 عربون #${d.id}${d.note ? ' — ' + UI.esc(d.note) : ''}</span>
            <strong style="color:#8b5cf6;">${UI.cur(d.amount)}</strong>
          </div>`).join('');
        const totalPending = pending.reduce((s, d) => s + d.amount, 0);
        return `
        <div class="tint-purple" style="padding:14px;border-radius:8px;border-right:4px solid #8b5cf6;margin-top:12px;">
          <div class="text-sm font-bold mb-2" style="color:inherit;">🪙 عرابين معلّقة (بضاعة لسه مستلمتهاش):</div>
          ${depRows}
          <div style="display:flex;justify-content:space-between;padding-top:8px;font-weight:900;color:inherit;">
            <span>إجمالي العرابين:</span><strong style="color:inherit;">${UI.cur(totalPending)}</strong>
          </div>
        </div>`;
      })()}

      <div class="flex gap-2 mt-4 hide-print">
        ${info.status === 'owed' ? `<button class="btn btn-success flex-1" onclick="document.getElementById('supStmtModal').classList.add('hidden');SuppliersModule.openPay(${c.id})">💵 سداد دفعة</button>` : ''}
        <button class="btn" style="background:#25D366;color:white;border:none;font-weight:800;" onclick="UI.waMenu(${c.id}, {isSupplier:true})">📲 إرسال واتساب</button>
      </div>
      ${Print.statementBar(c.id)}
    `;
    document.getElementById('supStmtModal').classList.remove('hidden');
  },

  /* ============================================================
     📲 11) رسائل WhatsApp (تستخدم القوالب)
     ============================================================ */
  wa: (id) => {
    const c = Core.get().customers.find(x => x.id === id);
    if (!c) return;
    const S = Core.get();
    const bal = ContactLedger.calculateBalance(id);
    const info = ContactLedger.interpretBalance(bal);
    const tpl = S.settings.messages?.supplierBalanceNotice || '';
    const msg = UI.fillTemplate(tpl, {
      name: c.name,
      amount: UI.cur(info.amount),
      showroom: S.settings.showroomName
    });
    UI.whatsappPreview(c.phone, msg, c.name);
  },

  waStatement: (id, format) => {
    // 🔗 V19: نفس الكشف الموحّد اللى فى صفحة الشخص (مش الدفتر القديم)
    if (typeof CRMModule !== 'undefined' && CRMModule.waStatementFull) return CRMModule.waStatementFull(id, format);
    const c = Core.get().customers.find(x => x.id === id);
    if (!c) return;
    if (!c.phone) return UI.toast('لا يوجد رقم لهذا المورد', 'error');
    const S = Core.get();
    const entries = SuppliersLedger.getEntries(id);
    const bal = ContactLedger.calculateBalance(id);
    const info = SuppliersLedger.interpretBalance(-bal);

    const suppliedTotal = entries.filter(e => e.type === 'purchase').reduce((s, e) => s + (e.credit || 0), 0);
    const paidTotal = entries.filter(e => e.type === 'payment').reduce((s, e) => s + (e.debit || 0), 0);
    let balText;
    if (info.status === 'owed')      balText = `${info.label}: ${UI.cur(info.amount)}`;
    else if (info.status === 'owing') balText = `${info.label}: ${UI.cur(info.amount)}`;
    else                              balText = info.label;

    const tpl = S.settings.messages?.supplierStatement || '';
    const msg = UI.fillTemplate(tpl, {
      name: c.name,
      supplied: UI.cur(suppliedTotal),
      paid: UI.cur(paidTotal),
      balance: balText,
      showroom: S.settings.showroomName
    });
    UI.whatsappPreview(c.phone, msg, c.name);
  },

  /* ============================================================
     📊 الكشف الموحّد للمورد (ContactLedger - مدين/دائن)
     ============================================================ */
  openUnifiedStatement: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    if (typeof ContactLedger === 'undefined') {
      return UI.toast('نظام الكشف الموحّد غير متاح', 'error');
    }

    const statement = ContactLedger.getStatement(id);
    const netBalance = ContactLedger.calculateBalance(id);
    const info = ContactLedger.interpretBalance(netBalance);
    const totalDebit = statement.reduce((s, e) => s + (e._debit || 0), 0);
    const totalCredit = statement.reduce((s, e) => s + (e._credit || 0), 0);

    let rows = '';
    if (!statement.length) {
      rows = '<tr><td colspan="6" class="text-center py-6" style="color:var(--text-secondary);">لا توجد حركات</td></tr>';
    } else {
      statement.forEach((e, i) => {
        const typeLabel = ContactLedger.TYPES[e.type] || e.type;
        const debitCell = e._debit > 0.01
          ? `<span style="color:var(--red);font-weight:800;">${UI.cur(e._debit)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        const creditCell = e._credit > 0.01
          ? `<span style="color:var(--green);font-weight:800;">${UI.cur(e._credit)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        const rb = e.runningBalance;
        const rbLabel = rb > 0.01 ? `🔴 ${UI.cur(rb)}` : rb < -0.01 ? `🟢 ${UI.cur(Math.abs(rb))}` : '⚪ 0';
        const rbColor = rb > 0.01 ? 'var(--red)' : rb < -0.01 ? 'var(--green)' : 'var(--text-secondary)';
        rows += `<tr>
          <td style="text-align:center;font-size:12px;color:var(--text-secondary);">${i + 1}</td>
          <td style="font-size:13px;">${UI.esc(typeLabel)}${e.description ? `<br><span style="font-size:11px;color:var(--text-secondary);">${UI.esc(e.description)}</span>` : ''}</td>
          <td style="text-align:center;font-size:12px;color:var(--text-secondary);">${UI.dateTime(e.date)}</td>
          <td style="text-align:center;">${debitCell}</td>
          <td style="text-align:center;">${creditCell}</td>
          <td style="text-align:center;font-weight:800;color:${rbColor};">${rbLabel}</td>
        </tr>`;
      });
    }

    const old = document.getElementById('unifiedStmtModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'unifiedStmtModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:760px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;border-bottom:3px solid #2563EB;padding-bottom:12px;margin-bottom:14px;">
          <div style="font-size:13px;color:var(--text-secondary);font-weight:700;">📊 كشف حساب موحّد (قيد مزدوج)</div>
          <div style="font-size:20px;font-weight:900;color:#2563EB;">${UI.esc(c.name)}</div>
          <div style="font-size:12px;color:var(--text-secondary);">الفئة: ${UI.esc(c.type)} • ${statement.length} حركة</div>
        </div>

        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th style="text-align:center;">#</th>
                <th>نوع الحركة</th>
                <th style="text-align:center;">التوقيت</th>
                <th style="text-align:center;">مدين (عليه)</th>
                <th style="text-align:center;">دائن (له)</th>
                <th style="text-align:center;">الرصيد التراكمي</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
            <tfoot>
              <tr style="border-top:2px solid var(--border);font-weight:900;">
                <td colspan="3" style="text-align:left;font-size:13px;">الإجماليات:</td>
                <td style="text-align:center;color:var(--red);">${UI.cur(totalDebit)}</td>
                <td style="text-align:center;color:var(--green);">${UI.cur(totalCredit)}</td>
                <td style="text-align:center;color:${info.color === 'red' ? 'var(--red)' : info.color === 'green' ? 'var(--green)' : 'var(--text-secondary)'};">${info.emoji} ${UI.cur(info.amount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="${info.color === 'red' ? 'tint-red' : info.color === 'green' ? 'tint-green' : ''}" style="padding:14px;border-radius:8px;border-right:4px solid ${info.color === 'red' ? 'var(--red)' : info.color === 'green' ? 'var(--green)' : 'var(--text-secondary)'};margin-top:14px;">
          <div style="font-size:13px;font-weight:900;margin-bottom:4px;color:inherit;">📋 الخلاصة:</div>
          <div style="font-size:15px;color:inherit;">${info.statementLabel}: <strong>${UI.cur(info.amount)}</strong></div>
        </div>

        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;font-size:11px;color:var(--text-secondary);margin-top:10px;line-height:1.6;">
          💡 <strong>مدين (Debit):</strong> مبالغ على الشخص لصالحك. <strong>دائن (Credit):</strong> مبالغ للشخص بطرفك.
          الرصيد الموجب = عليه لك، السالب = له عندك.
        </div>

        <button class="btn btn-secondary w-full" style="margin-top:12px;" onclick="document.getElementById('unifiedStmtModal').remove()">إغلاق</button>
      </div>
    `;
    document.body.appendChild(modal);
  }
};
