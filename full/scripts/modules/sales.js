/* ============================================================
   sales.js — محرك المبيعات ونقطة البيع (POS)
   نسخة مُحسَّنة لكثافة المحتوى (Density Optimized)
   ============================================================ */
'use strict';

/* ============================================================
   🛡️ Compatibility Shim — ضمان وجود دوال الكميات
   ============================================================
   لو ملف ui-utils.js عند العميل نسخة قديمة (من غير UI.qty)،
   شاشة البيع كانت بتفضل فاضية تماماً لأن الاستدعاء بيرمى
   TypeError وسط بناء الـ HTML فيتوقف السطر كله.
   بنعرّف البدائل هنا لو ناقصة — البرنامج يفضل شغّال مهما كان
   ترتيب تحديث الملفات عند العميل (Defensive Programming).
   ============================================================ */
if (typeof UI !== 'undefined') {
  if (typeof UI.qty !== 'function') {
    UI.qty = (v) => {
      const n = Math.round((parseFloat(v) || 0) * 1000) / 1000;
      return n === Math.floor(n) ? String(Math.floor(n)) : String(n);
    };
  }
  if (typeof UI.qtyRound !== 'function') {
    UI.qtyRound = (v) => Math.round((parseFloat(v) || 0) * 1000) / 1000;
  }
  if (typeof UI.qtyLabel !== 'function') UI.qtyLabel = (v) => UI.qty(v);
}

const _Sanitizer = {
  esc: (str) => { if (!str || typeof str !== 'string') return ''; const div = document.createElement('div'); div.textContent = str; return div.innerHTML; },
  num: (input) => { const n = parseFloat(input); return isNaN(n) ? 0 : n; },
  name: (input) => { if (!input || typeof input !== 'string') return ''; return input.replace(/[<>"';&]/g, '').trim(); },
  phone: (input) => { if (!input || typeof input !== 'string') return ''; return input.replace(/[^\d+\-()\s]/g, '').trim(); },
  barcode: (input) => { if (!input || typeof input !== 'string') return ''; return input.replace(/[^\w\-]/g, '').trim(); },
  text: (input) => { if (!input || typeof input !== 'string') return ''; const div = document.createElement('div'); div.textContent = input; return div.innerHTML; }
};

const SalesModule = {
  cart: [],
  tab: 'pos',
  selCust: 0,
  _searchInitialized: false,
  _payMethod: 'cash',      // 💳 طريقة التحصيل المختارة (وضع الدفعة الواحدة)
  _splitMode: false,       // ➗ وضع تقسيم الدفع على أكثر من طريقة

  render: () => {
    /* 🖥️ V19.5: شاشة البيع الكبيرة مفتوحة ← نرسم جواها بس (مفيش تابات ولا نسخة تانية من الخانات) */
    if (SalesModule._full && document.getElementById('posFull')) { SalesModule._paintFullHead(); return SalesModule.renderPOS(); }
    if (!Auth.hasPerm('sell')) {
      document.getElementById('page-sales').innerHTML = `<div class="card text-center text-red-500 font-bold py-6">ليس لديك صلاحية البيع الفوري</div>`;
      return;
    }
    const t = SalesModule.tab;
    document.getElementById('page-sales').innerHTML = `
      <div class="card hide-print" style="padding:10px 12px">
        <div class="flex gap-2">
          <button class="btn ${t === 'pos' ? 'btn-primary' : 'btn-secondary'}" id="tab-pos">🛒 بيع فوري</button>
          <button class="btn ${t === 'reserve' ? 'btn-primary' : 'btn-secondary'}" id="tab-reserve">🔒 حجز منتج</button>
          ${(Auth.hasPerm('returns') || Auth.hasPerm('sell')) ? `<button class="btn ${t === 'returns' ? 'btn-primary' : 'btn-secondary'}" id="tab-returns">↩️ مرتجعات</button>` : ''}
          <button class="btn ${t === 'find' ? 'btn-primary' : 'btn-secondary'}" id="tab-find">🔍 بحث الفواتير</button>
          ${typeof Exchange !== 'undefined' ? `<button class="btn btn-secondary" onclick="Exchange.open()" title="العميل بيرجّع حاجة وياخد حاجة تانية">🔄 تبديل</button>` : ''}
          ${typeof InvEditUI !== 'undefined' && InvEditUI.can() ? `<button class="btn btn-secondary" onclick="InvEditUI.open()" title="تعديل فاتورة اتحفظت (بالكود)">✏️ تعديل فاتورة</button>` : ''}
          ${typeof Shifts !== 'undefined' ? `<div id="shiftBar" style="margin-inline-start:auto;display:flex;gap:6px;align-items:center;flex-wrap:wrap;">${Shifts.barHTML()}</div>` : ''}
        </div>
      </div>
      <div id="sales-body"></div>`;
    setTimeout(() => {
      document.getElementById('tab-pos')?.addEventListener('click', () => SalesModule.switchTab('pos'));
      document.getElementById('tab-reserve')?.addEventListener('click', () => SalesModule.switchTab('reserve'));
      document.getElementById('tab-returns')?.addEventListener('click', () => SalesModule.switchTab('returns'));
      document.getElementById('tab-find')?.addEventListener('click', () => SalesModule.switchTab('find'));
    }, 10);
    if (t === 'reserve') SalesModule.renderReservations();
    else if (t === 'returns') SalesModule.renderReturns();
    else if (t === 'find') SalesModule.renderFind();
    else SalesModule.renderPOS();
  },

  switchTab: (t) => { SalesModule.tab = t; SalesModule._searchInitialized = false; SalesModule.render(); },

  renderPOS: () => {
    try {
      SalesModule._renderPOSInner();
    } catch (err) {
      // 🩺 بدل الشاشة البيضا: نعرض الخطأ الحقيقى عشان يتصلّح فوراً
      console.error('[POS] render error:', err);
      const box = document.getElementById('sales-body');
      if (box) box.innerHTML = `
        <div class="card" style="border-top:4px solid var(--red);">
          <h3 class="card-title" style="color:var(--red);">⚠️ تعذّر عرض شاشة البيع</h3>
          <div style="font-size:13px;line-height:1.9;">
            حصل خطأ أثناء بناء الشاشة. غالباً ملف من ملفات البرنامج نسخته قديمة.<br>
            <strong>رسالة الخطأ:</strong>
            <code style="display:block;background:var(--bg-elevated);padding:10px;border-radius:8px;margin-top:8px;direction:ltr;text-align:left;font-size:12px;">${UI.esc(err && err.message || err)}</code>
          </div>
          <button class="btn btn-primary mt-3" onclick="SalesModule.renderPOS()">🔄 إعادة المحاولة</button>
        </div>`;
    }
  },

  _renderPOSInner: () => {
    const S = Core.get();
    const esc = (typeof _Sanitizer !== 'undefined' && _Sanitizer.esc) ? _Sanitizer.esc : UI.esc;

    const stackLayout = ((S.settings && S.settings.posLayout) || 'stack') !== 'classic';
    let custOpts = '<option value="0" data-debt="0">عميل نقدي فورى (بدون حساب)</option>';
    ((typeof Privacy !== 'undefined') ? Privacy.filter(S.customers) : S.customers).forEach(c => {
      const bal = Balances.of(c.id);   // 🔗 V19.4: نفس رقم الكشف ولوحة التحكم (مصدر واحد)
      const hide = typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c);
      const label = hide ? '🔒' : bal > 0.01 ? `متبقى عليه ${UI.cur(bal)}` : bal < -0.01 ? `له عندنا ${UI.cur(Math.abs(bal))}` : 'خالص';
      // 🧱 V19.4: فى الشكل الجديد الرصيد ظاهر فى النبذة جنب الاسم، فالقايمة فيها الاسم بس
      custOpts += `<option value="${c.id}"${hide ? ' data-hide="1"' : ''}>${esc(c.name)}${stackLayout ? '' : ` (${label})`}</option>`;
    });

    let itemOpts = '<option value="">- اختر الصنف -</option>';
    // 🎁 V20.6: الباكجات فوق الأصناف (المتاح = من مخزون أصنافها)
    Bundles.active().forEach(b => { const st = Bundles.stock(b); itemOpts += `<option value="b:${b.id}" data-price="${Bundles.priceOf(b)}">${Bundles.ICON} ${esc(b.name)} [${st.n > 0 ? `المخزن يكفى: ${st.n}` : `ناقص: ${esc(st.short.join('، '))}`}]</option>`; });
    S.inventory.filter(i => i.qty > 0).forEach(i => {
      const avail = (typeof Units !== 'undefined') ? Units.fmtQty(i) : UI.qty(i.qty);
      itemOpts += `<option value="${i.id}" data-price="${i.sellPrice || 0}">${esc(i.name)} [متاح: ${esc(avail)}]</option>`;
    });

    const cartLines = SalesModule._cartRowsHTML();
    const invTotal = Bundles.total(SalesModule.cart);
    const layout = (S.settings && S.settings.posLayout) || 'stack';
    const host = document.getElementById('sales-body');
    if (!host) return;

    /* 🧱 V19.4: الكروت بقت قطع منفصلة — نفس الـ ids فى الشكلين، فكل الأزرار والحسابات شغالة زى ما هى */
    const prodCard = `
          <div class="card" style="display:flex; flex-direction:column; height:100%;">
            <h3 class="card-title" style="font-size:clamp(16px,2.5vh,22px);">🛒 اختيار المنتجات للفاتورة</h3>
            
            <!-- دمج الباركود مع المنتج في صف واحد -->
            <div class="hide-print" style="display:flex; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
              <div style="flex:2; min-width:200px;">
                <label class="form-label" style="font-size:clamp(11px,1.8vh,14px);">🛍️ المنتج / باركود</label>
                <div style="display:flex; gap:6px;">
                  <input type="text" id="pos_barcode" class="form-input" placeholder="⌗ باركود" autocomplete="off" style="flex:0 0 125px; min-width:0; font-size:clamp(12px,2vh,15px);">
                  <div style="flex:1; min-width:0;"><select id="pos_item" class="form-select" style="width:100%; font-size:clamp(12px,2vh,15px);">${itemOpts}</select></div>
                </div>
              </div>
              <div style="flex:1; min-width:80px;">
                <label class="form-label" style="font-size:clamp(11px,1.8vh,14px);">الكمية</label>
                <input type="number" id="pos_qty" class="form-input" value="1" min="0.001" step="${SalesModule._qtyStep()}" style="font-size:clamp(12px,2vh,15px);">
              </div>
              <!-- 📏 V9: وحدة البيع (بتظهر لو الصنف ليه أكتر من وحدة) -->
              <div id="pos_unit_wrap" style="flex:1; min-width:90px; display:none;">
                <label class="form-label" style="font-size:clamp(11px,1.8vh,14px);">الوحدة</label>
                <select id="pos_unit" class="form-select" style="font-size:clamp(12px,2vh,15px);"></select>
              </div>
              <div style="flex:1.5; min-width:100px;">
                <label class="form-label" style="font-size:clamp(11px,1.8vh,14px);">سعر البيع</label>
                <input type="number" id="pos_price" class="form-input" min="0" step="0.01" style="font-size:clamp(12px,2vh,15px);">
              </div>
              <div style="align-self:flex-end;">
                <button id="pos_add_btn" class="btn btn-primary" style="white-space:nowrap; padding:clamp(8px,1.5vh,12px) clamp(14px,2.5vw,24px); font-size:clamp(13px,2vh,16px);">➕ إضافة</button>
              </div>
            </div>

            <!-- ⚖️ V9: للأصناف بالوزن — زراير سريعة + البيع بالمبلغ -->
            <!-- 📦 V10: الصنف ليه أكتر من وحدة ← "هتبيع كام كرتونة وكام علبة؟" -->
            <div id="pos_multi" class="hide-print" style="display:none;margin-bottom:8px;"></div>
            <div id="pos_weight_bar" class="hide-print" style="display:none;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;">
              ${[['¼', 0.25], ['½', 0.5], ['¾', 0.75], ['1', 1], ['1½', 1.5], ['2', 2]].map(([l, v]) =>
                `<button type="button" class="btn btn-secondary btn-sm pos-wq" data-q="${v}" style="min-width:44px;font-weight:900;">${l}</button>`).join('')}
              <span style="font-size:12px;color:var(--text-secondary);margin-inline-start:6px;">أو بالمبلغ:</span>
              <input type="number" id="pos_by_amount" class="form-input form-input-sm" min="0" step="any" placeholder="💵 بكام؟" style="width:110px;">
            </div>

            <!-- جدول السلة مع scroll -->
            <div class="table-wrapper" style="flex:1; min-height:0; overflow-y:auto; margin-bottom:8px;">
              <table class="pv-t">${SalesModule._cartHeadHTML()}
                <tbody id="pos_cart_body">${cartLines}</tbody>
              </table>
            </div>
            ${SalesModule.cart.length > 0 ? `<button id="pos_clear_btn" class="btn btn-danger btn-sm" style="width:100%;">🗑️ تفريغ السلة</button>` : ''}
          </div>`;
    const payCard = `
          <div class="card" style="height:100%; overflow-y:auto;">
            <div class="flex justify-between items-center mb-2 hide-print">
              <label class="form-label mb-0" style="font-size:clamp(11px,1.8vh,14px);">اختر العميل</label>
              ${Auth.hasPerm('addClient') ? `<button id="pos_quick_add_btn" class="text-blue-600 text-xs font-bold">➕ عميل جديد</button>` : ''}
            </div>
            <div class="grid ${Core.custCats().length ? 'grid-cols-2' : 'grid-cols-1'} gap-2 mb-2 hide-print">
              ${Core.custCats().length ? `<select id="pos_cat" class="form-select" onchange="SalesModule.filterCust()">${Core.catOptions('', { all: true })}</select>` : ''}
              <input type="text" id="pos_cust_search" class="form-input" placeholder="🔍 الاسم أو الموبايل..." autocomplete="off">
            </div>
            <select id="pos_cust" class="form-select mb-3 font-bold" style="font-size:clamp(12px,2vh,15px);">${custOpts}</select>

            <div class="border-t border-b border-gray-300 py-3 my-3">
              <div class="flex justify-between text-sm mb-1"><span style="font-size:clamp(12px,2vh,14px);">إجمالي الفاتورة:</span><span id="pos_inv_tot" class="font-bold" style="font-size:clamp(13px,2.2vh,16px);">${UI.cur(invTotal)}</span></div>
              <div class="flex justify-between text-sm mb-1 text-red-600"><span style="font-size:clamp(12px,2vh,14px);">ديون سابقة:</span><span id="pos_old_debt" class="font-bold" style="font-size:clamp(13px,2.2vh,16px);">${UI.cur(0)}</span></div>
              <div class="flex justify-between text-xl font-black mt-2"><span style="font-size:clamp(15px,2.8vh,20px);">المطلوب:</span><span id="pos_grand_tot" class="text-gold" style="font-size:clamp(15px,2.8vh,20px);">${UI.cur(invTotal)}</span></div>
            </div>

            <label class="form-label hide-print" style="font-size:clamp(11px,1.8vh,14px);">💰 المدفوع</label>
            <input type="number" id="pos_paid" class="form-input mb-2 hide-print text-xl font-bold text-green-700 text-center" value="0" min="0" placeholder="0" style="font-size:clamp(16px,3vh,24px);">
            <!-- ⏳ V9: دفع كامل / آجل بضغطة -->
            <div class="hide-print" style="display:flex;gap:6px;margin-bottom:8px;">
              <button type="button" id="pos_pay_full" class="btn btn-secondary btn-sm" style="flex:1;font-weight:800;">✔️ دفع كامل</button>
              <button type="button" id="pos_pay_credit" class="btn btn-sm" style="flex:1;font-weight:800;background:#f59e0b;color:#fff;border:none;">⏳ آجل</button>
            </div>
            <div id="pos_due_row" class="hide-print" style="display:none;background:#fffbeb;border:1px solid #fcd34d;border-radius:8px;padding:8px;margin-bottom:8px;">
              <div style="font-size:12px;font-weight:800;color:#92400e;margin-bottom:5px;">⏳ ميعاد سداد الباقى (اختيارى)</div>
              <div style="display:flex;gap:4px;flex-wrap:wrap;margin-bottom:5px;">
                ${[['أسبوع', 7], ['أسبوعين', 14], ['شهر', 30]].map(([l, d]) => `<button type="button" class="btn btn-secondary btn-sm pos-due-chip" data-days="${d}">${l}</button>`).join('')}
                <button type="button" class="btn btn-secondary btn-sm pos-due-chip" data-days="0">بدون ميعاد</button>
              </div>
              <input type="date" id="pos_due_date" class="form-input form-input-sm" value="${SalesModule._dueDate || ''}">
              <div style="font-size:11px;color:#92400e;margin-top:4px;">يوم الميعاد البرنامج يبعت للعميل تذكير (حسب إعدادات الرسايل)</div>
            </div>

            <!-- 💳 طريقة التحصيل + تقسيم الدفع -->
            <div class="hide-print" style="margin-bottom:10px;">
              <div class="flex justify-between items-center" style="margin-bottom:4px;">
                <label class="form-label mb-0" style="font-size:clamp(11px,1.8vh,13px);">💳 طريقة التحصيل</label>
                <button id="pos_split_btn" class="text-blue-600 text-xs font-bold" style="background:none;border:none;cursor:pointer;">${SalesModule._splitMode ? '✖ إلغاء التقسيم' : '➗ تقسيم الدفع'}</button>
              </div>
              <select id="pos_pay_method" class="form-select font-bold ${SalesModule._splitMode ? 'hidden' : ''}" style="font-size:clamp(12px,2vh,14px);">${(typeof PayMethods !== 'undefined') ? PayMethods.optionsHTML(SalesModule._payMethod) : '<option value="cash">💵 كاش (الخزنة)</option>'}</select>
              <div id="pos_fee_hint" style="display:none;font-size:12px;font-weight:700;margin-top:4px;padding:6px 8px;border-radius:8px;background:rgba(245,158,11,.1);color:#92400e;"></div>
              <div id="pos_split_wrap" class="${SalesModule._splitMode ? '' : 'hidden'}" style="background:var(--bg-elevated);border-radius:8px;padding:8px;">
                <div style="font-size:11px;color:var(--text-secondary);margin-bottom:6px;">✍️ اكتب المبلغ قدام كل طريقة — المجموع بيتحسب تلقائياً في "المدفوع"</div>
                ${(typeof PayMethods !== 'undefined') ? PayMethods.active().map(m => `
                  <div class="flex items-center gap-2" style="margin-bottom:5px;">
                    <span style="flex:1;font-size:12px;font-weight:700;">${m.icon} ${UI.esc(m.name)}</span>
                    <input type="number" min="0" step="0.01" class="form-input form-input-sm pos-split-input" data-method="${m.id}" id="pos_split_${m.id}" placeholder="0" style="width:110px;font-size:13px;text-align:center;">
                  </div>`).join('') : ''}
              </div>
            </div>

            <div class="flex justify-between text-base font-bold text-red-600 mb-4"><span style="font-size:clamp(12px,2vh,15px);">الباقي:</span><span id="pos_rem" style="font-size:clamp(14px,2.5vh,18px);">0.00</span></div>

            <div class="hide-print" style="display:flex; flex-direction:column; gap:6px;">
              <button id="pos_save_btn" class="btn btn-secondary" style="width:100%; padding:clamp(10px,2vh,14px); font-size:clamp(13px,2vh,16px);">✅ إتمام البيع</button>
              <button id="pos_print_btn" class="btn btn-primary" style="width:100%; padding:clamp(10px,2vh,14px); font-size:clamp(13px,2vh,16px);">🖨️ بيع وطباعة</button>
            </div>`;

    // 📐 شكل الشاشة — V19.5: "stack" = العميل ← الأصناف ← شريط الدفع (الافتراضى) • "classic" الشكل القديم
    host.innerHTML = layout === 'classic' ? `
      <div class="pos-container">
        <div class="pos-products">${prodCard}
        </div>
        <div class="pos-payment">${payCard}
        </div>
      </div>
    ` : SalesModule._v5HTML(itemOpts, custOpts);

    if (SalesModule.selCust) {
      const sel = document.getElementById('pos_cust');
      if (sel && [...sel.options].some(o => o.value === String(SalesModule.selCust))) {
        sel.value = String(SalesModule.selCust);
      }
    }

    setTimeout(() => {
      SalesModule._bindPOS();
      SalesModule.calc();
      SalesModule.fillPrice();
      // 🔍 بحث ذكي على خانة الصنف (العميل ليه فئة + بحث بالاسم منفصلين)
      if (typeof Searchable !== 'undefined') {
        Searchable.reattach('pos_item', { placeholder: 'اكتب اسم الصنف للبحث...' });
      }
      /* 🔍 V7: بحث العميل الذكى — بدل datalist المتصفح اللى كانت
         بتختفى مع كل حرف لأن الاقتراحات كانت بتتعاد كتابتها */
      if (typeof SmartSearch !== 'undefined') {
        SmartSearch.attachById('pos_cust_search', {
          items: SmartSearch.cached(() => SmartSearch.sources.customers({
            type: document.getElementById('pos_cat')?.value || undefined
          })),
          onPick: (it) => SalesModule._pickCustomer(it.id)
        });
      }
      const b = document.getElementById('pos_barcode');
      if (b) b.focus();
    }, 50);
  },

  /* ============================================================
     🧱 V19.5: شاشة البيع — العميل ← الأصناف ← شريط الدفع
     ============================================================
     نفس الدالة بترسم الشاشة الكبيرة (من زرار "بيع" فى لوحة التحكم)
     وصفحة المبيعات من القايمة الجانبية — كود واحد وحسابات واحدة.
     • جدول الأصناف واخد أكبر مساحة (10 سطور على شاشة لابتوب)
     • كل الخانات مقاسها ثابت ← مفيش زرار بيحرّك الشاشة
     • الحاجات اللى بتظهر وتختفى (ميعاد السداد، التقسيم، الرسوم،
       وحدات الصنف) بتطلع فوق الشاشة كنافذة صغيرة مش جواها */
  _v5HTML: (itemOpts, custOpts) => {
    const S = Core.get();
    const cid = SalesModule.selCust || 0;
    const c = cid ? (typeof Idx !== 'undefined' ? Idx.person(cid) : S.customers.find(x => x.id === cid)) : null;
    const split = SalesModule._splitMode;
    return `
    <div class="pos-container pos-v5">
      <div class="card pv-cust hide-print">
        <span class="pv-lab">👤 العميل</span>
        <div class="pv-cbox">
          <div class="pv-cfield">
            <input type="text" id="pos_cust_search" class="form-input" placeholder="💵 عميل نقدى — اكتب الاسم أو الموبايل" autocomplete="off" value="${c ? UI.esc(c.name) : ''}" ${SalesModule._edit ? `readonly title="العميل مايتغيّرش فى تعديل الفاتورة"` : ''}>
            ${SalesModule._edit ? '' : `<button type="button" id="pos_cust_clear" class="pv-x" title="رجوع لعميل نقدى">✕</button>`}
          </div>
          ${SalesModule._edit ? '<span class="pv-link" style="text-decoration:none;cursor:default;">🔒 العميل ثابت فى التعديل</span>' : Auth.hasPerm('addClient') ? `<button type="button" id="pos_quick_add_btn" class="pv-link">➕ عميل جديد</button>` : '<span class="pv-link">&nbsp;</span>'}
        </div>
        <select id="pos_cust" class="hidden" tabindex="-1">${custOpts}</select>
        <span class="ps-div"></span>
        <div id="pos_cust_sum" class="ps-sum"></div>
      </div>

      <div class="card pv-items">
        <div class="pv-entry-wrap hide-print">
          <div class="pv-entry">
            <input type="text" id="pos_barcode" class="form-input pv-bc" placeholder="# باركود" autocomplete="off">
            <div class="pv-name"><select id="pos_item" class="form-select">${itemOpts}</select></div>
            <div id="pos_unit_wrap" class="pv-unit" style="display:none;"><select id="pos_unit" class="form-select" title="الوحدة"></select></div>
            <input type="number" id="pos_qty" class="form-input pv-big" placeholder="الكمية" min="0.001" step="${SalesModule._qtyStep()}">
            <input type="number" id="pos_price" class="form-input pv-big" placeholder="السعر" min="0" step="0.01">
            <button type="button" id="pos_add_btn" class="btn btn-primary pv-add">➕ إضافة</button>
            <button type="button" id="pos_clear_btn" class="pv-link pv-clr">🗑️ تفريغ</button>
          </div>
          <div id="pos_multi" class="pv-float" style="display:none;"></div>
          <div id="pos_weight_bar" class="pv-float" style="display:none;">
            ${[['¼', 0.25], ['½', 0.5], ['¾', 0.75], ['1', 1], ['1½', 1.5], ['2', 2]].map(([l, v]) =>
              `<button type="button" class="btn btn-secondary btn-sm pos-wq" data-q="${v}">${l}</button>`).join('')}
            <span class="ps-hint">أو بالمبلغ:</span>
            <input type="number" id="pos_by_amount" class="form-input form-input-sm" min="0" step="any" placeholder="💵 بكام؟">
          </div>
        </div>
        <div class="table-wrapper pv-tbl">
          <table class="pv-t">${SalesModule._cartHeadHTML()}
            <tbody id="pos_cart_body">${SalesModule._cartRowsHTML()}</tbody>
          </table>
        </div>
      </div>

      ${SalesModule._edit ? SalesModule._editBarHTML() : `<div class="card pv-bar hide-print">
        <div class="pv-box"><div class="pv-l"><i>1</i>الفاتورة</div><div class="pv-v keep" id="pos_inv_tot">0</div></div>
        <div class="pv-box"><div class="pv-l"><i>+</i>رصيد قديم</div><div class="pv-v keep" id="pos_old_debt">0</div></div>
        <div class="pv-box"><div class="pv-l"><i>=</i>المطلوب</div><div class="pv-v keep" id="pos_grand_tot">0</div></div>
        <div class="pv-pay">
          <div class="pv-plab"><span>②</span><span>💰 الدفع</span></div>
          <div class="pv-pin">
            <div class="pv-seg">
              <button type="button" id="pos_pay_full" data-mode="full">💯 المبلغ كله</button>
              <button type="button" id="pos_pay_part" data-mode="part">✂️ جزء</button>
              <button type="button" id="pos_pay_credit" data-mode="later">⏳ آجل</button>
            </div>
            <div class="pv-row2">
              <input type="number" id="pos_paid" class="form-input pv-amt keep" value="0" min="0" placeholder="المبلغ">
              <div id="pos_meth_slot" class="pv-meth"></div>
              <input type="hidden" id="pos_pay_method" value="${UI.esc(SalesModule._payMethod || 'cash')}">
            </div>
          </div>
        </div>
        <div class="pv-box pv-rembox"><div class="pv-l"><i>3</i>الباقى عليه بعدها</div><div class="pv-v keep" id="pos_rem">0</div><div id="pos_rem_slot" class="pv-slot"></div></div>
        <div class="pv-btns">
          <button id="pos_save_btn" class="btn pv-go" type="button">✅ إتمام البيع</button>
          <button id="pos_print_btn" class="btn btn-secondary" type="button">🖨️ بيع وطباعة</button>
        </div>

        <!-- 🪟 نوافذ صغيرة فوق الشريط — بتظهر فوق الجدول من غير ما تزق أى حاجة -->
        <div id="pos_fee_hint" class="pv-pop pv-fee" style="display:none;"></div>
        <div id="pos_more_menu" class="pv-pop pv-more" style="display:none;"></div>
        <div id="pos_due_row" class="pv-pop pv-due" style="display:none;">
          <b>⏳ ميعاد سداد الباقى</b>
          <div class="pv-due-chips">
            ${[['أسبوع', 7], ['أسبوعين', 14], ['شهر', 30]].map(([l, d]) => `<button type="button" class="btn btn-secondary btn-sm pos-due-chip" data-days="${d}">${l}</button>`).join('')}
            <button type="button" class="btn btn-secondary btn-sm pos-due-chip" data-days="0">بدون ميعاد</button>
          </div>
          <input type="date" id="pos_due_date" class="form-input form-input-sm" value="${SalesModule._dueDate || ''}">
          <span class="ps-hint">يوم الميعاد البرنامج يبعت للعميل تذكير (حسب إعدادات الرسايل)</span>
        </div>
        <div id="pos_split_wrap" class="pv-pop pv-split ${split ? '' : 'hidden'}" style="display:none;">
          <b>➗ تقسيم المدفوع على أكتر من وسيلة</b>
          <span class="ps-hint">اكتب المبلغ قدام كل وسيلة — المجموع بيتحسب فى "المدفوع"</span>
          ${(typeof PayMethods !== 'undefined') ? PayMethods.active().map(m => `
            <label class="ps-split"><span>${m.icon} ${UI.esc(m.name)}</span>
              <input type="number" min="0" step="0.01" class="form-input form-input-sm pos-split-input" data-method="${m.id}" id="pos_split_${m.id}" placeholder="0"></label>`).join('') : ''}
          <div class="pv-split-btns">
            <button type="button" class="btn btn-primary btn-sm" id="pos_split_ok">✔️ تم</button>
            <button type="button" class="btn btn-secondary btn-sm" id="pos_split_btn">✖ إلغاء التقسيم</button>
          </div>
        </div>
      </div>`}
    </div>`;
  },

  /* ============================================================
     💰 V19.5: الدفع — 3 اختيارات واضحة
     ============================================================
     💯 المبلغ كله ← المدفوع = الفاتورة (والرصيد القديم يفضل زى ما هو،
        ولو عايز يسدده: "+ سدّد القديم كمان")
     ✂️ جزء      ← يكتب المبلغ، وبعدها تظهر وسائل الدفع جنبه
     ⏳ آجل      ← مفيش فلوس داخلة، وميعاد السداد بيظهر تحت "الباقى"
     العميل النقدى: "المبلغ كله" بس (مالوش حساب يتسجّل عليه باقى). */
  _payMode: 'full',
  _payOld: false,
  _v5: () => !!document.querySelector('.pos-v5'),

  setPayMode: (mode) => {
    const custId = parseInt(document.getElementById('pos_cust')?.value) || 0;
    if (mode !== 'full' && !custId) return UI.toast(mode === 'later' ? '⏳ الآجل للعميل المسجّل بس — اختار العميل الأول' : '💵 العميل النقدى بيدفع الفاتورة كلها — للجزء اختار عميل مسجّل', 'error');
    if (SalesModule._splitMode && mode !== 'part') SalesModule._splitOff();
    SalesModule._payMode = mode;
    SalesModule._payOld = false;
    const paid = document.getElementById('pos_paid');
    if (mode === 'part' && paid) paid.value = '';
    if (mode !== 'full' && !SalesModule._dueDate) SalesModule._dueDate = DueTracker.isoAfter(7);
    SalesModule._closePops();
    SalesModule.calc();
    if (mode === 'part' && paid) { paid.focus(); paid.select(); }
  },

  /* وسائل الدفع: أكتر 3 اتستخدموا فى آخر 300 فاتورة يظهروا جنب المبلغ، والباقى فى "المزيد" */
  _topKey: '',
  _topCache: null,
  _topMethods: () => {
    if (typeof PayMethods === 'undefined') return [{ id: 'cash', icon: '💵', name: 'كاش' }];
    const S = Core.get(), act = PayMethods.active();
    const key = (S.invoices || []).length + '|' + act.map(m => m.id).join(',');
    if (key === SalesModule._topKey && SalesModule._topCache) return SalesModule._topCache;
    const n = {};
    (S.invoices || []).slice(-300).forEach(inv => (inv.payments || []).forEach(p => { n[p.methodId] = (n[p.methodId] || 0) + 1; }));
    const order = act.map((m, i) => ({ m, i })).sort((a, b) => ((n[b.m.id] || 0) - (n[a.m.id] || 0)) || (a.i - b.i)).map(x => x.m);
    SalesModule._topKey = key; SalesModule._topCache = order;
    return order;
  },
  _methShort: (m) => {
    const nm = String(m.name || '').replace(/\s*\(.*?\)\s*/g, '').replace(/\s*كاش$/, m.id === 'cash' ? ' كاش' : '').trim();
    return nm.length > 9 ? nm.split(' ')[0] : nm;
  },
  _paintMeth: (st) => {
    const slot = document.getElementById('pos_meth_slot'); if (!slot) return;
    let h;
    if (SalesModule._splitMode) {
      const lines = SalesModule.collectPayLines(0);
      h = `<button type="button" class="pv-hint pv-hint-btn" data-act="split">➗ ${lines.length ? UI.esc(PayMethods.describePayments(lines)) : 'مقسوم — اكتب المبالغ'} ✏️</button>`;
    } else if (st.mode === 'later') {
      h = `<div class="pv-hint">⏳ آجل • مفيش فلوس داخلة دلوقتى</div>`;
    } else if (st.mode === 'part' && !(st.paid > 0)) {
      h = `<div class="pv-hint">← اكتب المبلغ وبعدين اختار الوسيلة</div>`;
    } else {
      const all = SalesModule._topMethods(), cur = SalesModule._payMethod || 'cash';
      let top = all.slice(0, 3);
      if (!top.some(m => m.id === cur)) { const sel = all.find(m => m.id === cur); if (sel) top = [top[0], top[1], sel].filter(Boolean); }
      h = top.map(m => `<button type="button" class="pv-chip ${m.id === cur ? 'on' : ''}" data-m="${m.id}" title="${UI.esc(m.name)}">${m.icon} ${UI.esc(SalesModule._methShort(m))}</button>`).join('')
        + `<button type="button" class="pv-chip pv-more-btn" data-act="more">المزيد ▾</button>`;
    }
    if (slot.innerHTML !== h) slot.innerHTML = h;
  },
  _pickMethod: (id) => {
    SalesModule._payMethod = id;
    const hm = document.getElementById('pos_pay_method'); if (hm) hm.value = id;
    SalesModule._closePops();
    SalesModule.calc();
    SalesModule._toBarcode();
  },
  _openMore: () => {
    const box = document.getElementById('pos_more_menu'); if (!box) return;
    if (box.style.display !== 'none') return SalesModule._closePops();
    SalesModule._closePops();
    const all = (typeof PayMethods !== 'undefined') ? PayMethods.active() : [];
    box.innerHTML = `<b>💳 وسيلة الدفع</b>${all.map(m => `<button type="button" class="pv-mi ${m.id === SalesModule._payMethod ? 'on' : ''}" data-m="${m.id}">${m.icon} ${UI.esc(m.name)}</button>`).join('')}
      <button type="button" class="pv-mi" data-act="split">➗ تقسيم على أكتر من وسيلة</button>`;
    box.style.display = '';
  },
  _openSplit: () => {
    SalesModule._closePops();
    if (!SalesModule._splitMode) {
      SalesModule._splitMode = true;
      if (SalesModule._payMode !== 'part') SalesModule._payMode = 'part';
      document.querySelectorAll('.pos-split-input').forEach(i => { i.value = ''; });
    }
    const w = document.getElementById('pos_split_wrap'); if (w) { w.classList.remove('hidden'); w.style.display = ''; }
    const p = document.getElementById('pos_paid'); if (p) p.readOnly = true;
    SalesModule.syncSplit();
    w?.querySelector('.pos-split-input')?.focus();
  },
  _splitOff: () => {
    SalesModule._splitMode = false;
    document.querySelectorAll('.pos-split-input').forEach(i => { i.value = ''; });
    const w = document.getElementById('pos_split_wrap'); if (w) { w.classList.add('hidden'); w.style.display = 'none'; }
    const p = document.getElementById('pos_paid'); if (p) { p.readOnly = false; p.value = ''; }
  },
  _openDue: () => {
    const box = document.getElementById('pos_due_row'); if (!box) return;
    if (box.style.display !== 'none') return SalesModule._closePops();
    SalesModule._closePops();
    const dd = document.getElementById('pos_due_date'); if (dd) dd.value = SalesModule._dueDate || '';
    box.style.display = '';
  },
  _anyPop: () => [...document.querySelectorAll('.pos-v5 .pv-pop:not(.pv-fee)')].some(el => el.style.display !== 'none'),
  _closePops: () => {
    document.querySelectorAll('.pos-v5 .pv-pop:not(.pv-fee)').forEach(el => { el.style.display = 'none'; });
    const w = document.getElementById('pos_split_wrap'); if (w && !SalesModule._splitMode) w.classList.add('hidden');
  },
  _dueText: () => {
    const d = SalesModule._dueDate;
    if (!d) return '⏳ حدد ميعاد السداد';
    const days = Math.round((new Date(d + 'T00:00:00') - new Date(new Date().toDateString())) / 864e5);
    return `⏳ السداد: ${days > 0 ? `بعد ${days} ${days > 10 ? 'يوم' : days > 2 ? 'أيام' : 'يوم'}` : days === 0 ? 'النهارده' : (typeof Explain !== 'undefined' ? Explain.date(d) : d)} ✏️`;
  },

  /* بيترسم بعد كل حساب — نفس الأرقام اللى calc حسبها (مفيش حساب تانى هنا) */
  _paintPay: (st) => {
    const seg = document.querySelectorAll('.pv-seg button');
    seg.forEach(b => {
      b.classList.toggle('on', b.dataset.mode === st.mode);
      b.classList.toggle('dis', !st.custId && b.dataset.mode !== 'full');
    });
    const paid = document.getElementById('pos_paid');
    if (paid) {
      const ro = st.mode !== 'part' || SalesModule._splitMode;
      if (paid.readOnly !== ro) paid.readOnly = ro;
      paid.classList.toggle('pv-ro', ro);
    }
    SalesModule._paintMeth(st);
    const slot = document.getElementById('pos_rem_slot');
    if (slot) {
      let h = '';
      if (st.custId && st.invRem > 0.01 && st.inv > 0) h = `<button type="button" class="pv-slink" data-act="due">${SalesModule._dueText()}</button>`;
      else if (st.custId && st.mode === 'full' && st.oldDebt > 0.01 && !st.hid) h = SalesModule._payOld
        ? `<button type="button" class="pv-slink" data-act="old">↩️ الفاتورة بس</button>`
        : `<button type="button" class="pv-slink" data-act="old">➕ سدّد القديم</button>`;
      if (slot.innerHTML !== h) slot.innerHTML = h;
    }
  },

  /* 🧩 ربط شريط الدفع (مرة مع كل رسم) — كل الضغطات بتنادى نفس الدوال */
  _bindV5: () => {
    document.querySelectorAll('.pv-seg button').forEach(b => { b.onclick = () => SalesModule.setPayMode(b.dataset.mode); });
    const bar = document.querySelector('.pos-v5 .pv-bar');
    if (bar) bar.onclick = (e) => {
      const t = e.target.closest('[data-m],[data-act]'); if (!t) return;
      if (t.dataset.m) return SalesModule._pickMethod(t.dataset.m);
      const a = t.dataset.act;
      if (a === 'more') SalesModule._openMore();
      else if (a === 'split') SalesModule._openSplit();
      else if (a === 'due') SalesModule._openDue();
      else if (a === 'old') { SalesModule._payOld = !SalesModule._payOld; SalesModule.calc(); }
    };
    const ok = document.getElementById('pos_split_ok');
    if (ok) ok.onclick = () => { const w = document.getElementById('pos_split_wrap'); if (w) w.style.display = 'none'; SalesModule.calc(); };
    const off = document.getElementById('pos_split_btn');
    if (off) off.onclick = () => { SalesModule._splitOff(); SalesModule.calc(); document.getElementById('pos_paid')?.focus(); };
    const cs = document.getElementById('pos_cust_search');
    if (cs) cs.addEventListener('blur', () => setTimeout(() => {
      if (document.activeElement === cs) return;
      const id = parseInt(document.getElementById('pos_cust')?.value) || 0;
      const c = id ? (typeof Idx !== 'undefined' ? Idx.person(id) : Core.get().customers.find(x => x.id === id)) : null;
      cs.value = c ? c.name : '';
    }, 220));
    const clr = document.getElementById('pos_cust_clear');
    if (clr) clr.onclick = () => {
      const sel = document.getElementById('pos_cust'); if (sel) sel.value = '0';
      if (cs) cs.value = '';
      SalesModule.selCust = 0; SalesModule._payMode = 'full'; SalesModule._payOld = false;
      if (SalesModule._splitMode) SalesModule._splitOff();
      SalesModule.calc(); cs?.focus();
    };
    // ✏️ تعديل الصنف جوه الفاتورة + Esc
    SalesModule._bindCart();
    if (!SalesModule._keysOn) {
      SalesModule._keysOn = true;
      document.addEventListener('keydown', SalesModule._onKey, true);
      document.addEventListener('mousedown', (e) => {
        if (!SalesModule._v5() || !SalesModule._anyPop()) return;
        if (e.target.closest('.pv-pop,[data-act],[data-m]')) return;
        SalesModule._closePops();
      });
    }
  },

  _onKey: (e) => {
    if (e.key !== 'Escape' || !SalesModule._v5()) return;
    // نافذة تانية فوق الشاشة (تأكيد، كود المدير، عميل جديد، الآلة الحاسبة) ← هى اللى تاخد الـ Esc
    const vis = (el) => el.getClientRects().length > 0;
    if ([...document.querySelectorAll('.modal-overlay, #authGateModal, #calcPanel, .ss-dd')].some(vis)) return;   // هى تقفل الأول
    if (SalesModule._anyPop()) { e.preventDefault(); e.stopPropagation(); return SalesModule._closePops(); }
    if (SalesModule._editIdx >= 0) { e.preventDefault(); e.stopPropagation(); return SalesModule.cancelEdit(); }
    if (SalesModule._full && document.getElementById('posFull')) { e.preventDefault(); e.stopPropagation(); SalesModule.closeFull(); }
  },

  /* ============================================================
     🖥️ V19.5: شاشة البيع الكبيرة (من زرار "بيع" فى لوحة التحكم)
     ============================================================
     شاشة كاملة للبيع بس — من غير القايمة الجانبية ولا التابات.
     بترسم بنفس renderPOS (مفيش نسخة تانية من الكود). وعشان الخانات
     ماتتكررش، صفحة المبيعات بتتفضى وهى مفتوحة وبترجع لما تتقفل. */
  _full: false,
  openFull: () => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('sell')) return UI.toast('ليس لديك صلاحية البيع الفوري', 'error');
    SalesModule._full = true;
    SalesModule.tab = 'pos';
    const pg = document.getElementById('page-sales'); if (pg) pg.innerHTML = '';
    let ov = document.getElementById('posFull');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'posFull';
      ov.innerHTML = `
        <div class="card pv-head">
          <h2 id="pos_full_title">🛒 فاتورة بيع جديدة</h2>
          <span class="pv-meta" id="pos_full_meta"></span>
          <div id="shiftBar" class="pv-shift"></div>
          <button type="button" class="pv-close" id="pos_full_close">✕ قفل (Esc)</button>
        </div>
        <div id="sales-body"></div>`;
      document.body.appendChild(ov);
      document.getElementById('pos_full_close').onclick = () => SalesModule.closeFull();
    }
    document.documentElement.classList.add('pos-full-on');
    SalesModule._paintFullHead();
    SalesModule.renderPOS();
  },
  closeFull: () => {
    if (SalesModule._edit) {
      if (SalesModule._editDirty() && !confirm('فيه تعديلات لسه ماتحفظتش — تقفل من غير حفظ؟')) return;
      SalesModule._endEdit();
    }
    SalesModule._editIdx = -1;
    document.getElementById('posFull')?.remove();
    document.documentElement.classList.remove('pos-full-on');
    SalesModule._full = false;
    // نرجع للصفحة اللى كانت مفتوحة بأرقامها الجديدة (لو اتباع حاجة الداشبورد يتحدث)
    const act = document.querySelector('.page.active');
    const pid = act ? act.id.replace('page-', '') : 'dashboard';
    if (typeof App !== 'undefined' && App.renderPage) App.renderPage(pid);
  },
  _paintFullHead: () => {
    const m = document.getElementById('pos_full_meta'); if (!m) return;
    const S = Core.get(), d = new Date(), p2 = (x) => String(x).padStart(2, '0');
    const tt = document.getElementById('pos_full_title');
    const E = SalesModule._edit;
    if (E) {
      /* ✏️ V19.6: عنوان شاشة التعديل */
      const inv = (S.invoices || []).find(v => v.id === E.invId) || {}, od = new Date(inv.date || Date.now());
      if (tt) tt.innerHTML = `✏️ تعديل فاتورة <b class="keep">#${E.invId}</b>`;
      m.innerHTML = `أصلها ${p2(od.getDate())}-${p2(od.getMonth() + 1)}-${od.getFullYear()}${InvoiceBook.wasSent(E.invId) ? ' • اتبعتت للعميل 📲' : ''}${InvoiceBook.isEdited(E.invId) ? ` • اتعدّلت ${InvoiceBook.editsOf(E.invId).length} مرة قبل كده` : ''} • بيعدّل: ${UI.esc((typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '')}`;
      const sb = document.getElementById('shiftBar'); if (sb) sb.innerHTML = '<span class="pv-tag pv-tag-lock">🔐 مفتوحة بالكود</span>';
      return;
    }
    if (tt) tt.textContent = '🛒 فاتورة بيع جديدة';
    m.innerHTML = `رقم <b class="keep">#${S.nextIds.inv}</b> • ${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()} • الكاشير: ${UI.esc((typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '')}`;
    const sb = document.getElementById('shiftBar'); if (sb && typeof Shifts !== 'undefined') sb.innerHTML = Shifts.barHTML();
  },

  /* ============================================================
     ✏️ V19.6: تعديل فاتورة محفوظة — نفس الشاشة الكبيرة
     ============================================================
     الحساب كله من InvoiceEdit.preview و InvoiceEdit.save (مصدر واحد).
     فاتورة البيع اللى كانت مفتوحة بتترجع زى ما هى بعد ما التعديل يخلص. */
  _edit: null,
  openEdit: (invId) => {
    const cur = InvoiceBook.current(invId); if (!cur) return UI.toast('الفاتورة مش موجودة', 'error');
    const lines = InvoiceBook.lines(invId, cur);
    if (!SalesModule._edit) SalesModule._saleBackup = { cart: SalesModule.cart, selCust: SalesModule.selCust, payMode: SalesModule._payMode, payOld: SalesModule._payOld, dueDate: SalesModule._dueDate };
    SalesModule._edit = {
      invId, custId: cur.inv.customerId || 0, origTotal: cur.total, paid: cur.paid,
      orig: new Map(lines.map(l => [InvoiceBook.key(l), { ...l }])),   // V20.6: كل سطر برقمه
      reason: '', settle: null, method: (cur.inv.payments && cur.inv.payments[0] && cur.inv.payments[0].methodId) || 'cash',
      reqId: 'ie-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
    };
    SalesModule.cart = lines.map(l => ({ ...l, _o: true }));
    SalesModule.selCust = cur.inv.customerId || 0;
    SalesModule._editIdx = -1; SalesModule._splitMode = false;
    SalesModule.openFull();
  },
  _endEdit: () => {
    const b = SalesModule._saleBackup || {};
    SalesModule._edit = null;
    SalesModule.cart = b.cart || []; SalesModule.selCust = b.selCust || 0;
    SalesModule._payMode = b.payMode || 'full'; SalesModule._payOld = !!b.payOld; SalesModule._dueDate = b.dueDate || '';
    SalesModule._saleBackup = null; SalesModule._editIdx = -1;
  },
  _editItems: () => SalesModule.cart.filter(c => !c._removed),
  _editDirty: () => {
    const E = SalesModule._edit; if (!E) return false;
    const now = SalesModule._editItems();
    if (now.length !== E.orig.size) return true;
    return now.some(c => { const o = E.orig.get(InvoiceBook.key(c)); return !o || Math.abs(o.qty - c.qty) > 0.0001 || Math.abs(o.sellPrice - c.sellPrice) > 0.001 || (c.bundle && o.bundle && c.bundle.price !== o.bundle.price); });
  },
  _editBarHTML: () => {
    const E = SalesModule._edit;
    return `<div class="card pv-bar pv-ebar hide-print">
        <div class="pv-box"><div class="pv-l"><i>1</i>كانت</div><div class="pv-v keep" id="pos_e_was"><s style="opacity:.6">${UI.cur(E.origTotal)}</s></div></div>
        <div class="pv-box"><div class="pv-l"><i>2</i>بقت</div><div class="pv-v keep" id="pos_inv_tot">0</div></div>
        <div class="pv-box"><div class="pv-l"><i>=</i>الفرق</div><div class="pv-v keep" id="pos_e_diff">—</div></div>
        <div class="pv-pay">
          <div class="pv-plab"><span>③</span><span>📝 السبب</span></div>
          <div class="pv-pin">
            <input type="text" id="pos_e_reason" class="form-input pv-reason" placeholder="ليه بتعدّل؟ (لازم ولو كلمة) — مثلاً: السعر اتكتب غلط" value="${UI.esc(E.reason || '')}" autocomplete="off">
            <div id="pos_e_settle" class="pv-esettle"></div>
          </div>
        </div>
        <div class="pv-box pv-rembox"><div class="pv-l"><i>4</i>الباقى عليه بعدها</div><div class="pv-v keep" id="pos_rem">0</div><div id="pos_e_was_rem" class="pv-slot pv-slot-t"></div></div>
        <div class="pv-btns">
          <button id="pos_save_btn" class="btn pv-go" type="button">💾 حفظ التعديل</button>
          <button id="pos_e_cancel" class="btn btn-secondary" type="button">✖ إلغاء</button>
        </div>
      </div>`;
  },
  _bindEditBar: () => {
    const rs = document.getElementById('pos_e_reason');
    if (rs) rs.oninput = () => { SalesModule._edit.reason = rs.value; };
    const cx = document.getElementById('pos_e_cancel'); if (cx) cx.onclick = () => SalesModule.closeFull();
    const st = document.getElementById('pos_e_settle');
    if (st) {
      st.onclick = (e) => {
        const b = e.target.closest('[data-eset]'); if (!b) return;
        SalesModule._edit.settle = b.dataset.eset; SalesModule._calcEdit();
      };
      st.onchange = (e) => { if (e.target.id === 'pos_e_method') SalesModule._edit.method = e.target.value; };
    }
  },
  /* الحساب من InvoiceEdit.preview (نفس دالة الحفظ) والرصيد من Balances */
  _calcEdit: () => {
    const E = SalesModule._edit; if (!E) return;
    const pv = InvoiceEdit.preview(E.invId, SalesModule._editItems()); if (!pv) return;
    const set = (id, h) => { const el = document.getElementById(id); if (el && el.innerHTML !== h) el.innerHTML = h; };
    set('pos_inv_tot', UI.cur(pv.after));
    set('pos_e_diff', pv.delta < -0.009 ? `<small>تم تنزيل</small> ${UI.cur(-pv.delta)}` : pv.delta > 0.009 ? `<small>زيادة</small> ${UI.cur(pv.delta)}` : '<small>مفيش فرق</small>');
    const reg = !!E.custId;
    const bal = reg && typeof Balances !== 'undefined' ? Balances.of(E.custId) : 0;
    // اختيار التسوية الافتراضى
    let need = null;
    if (reg && pv.overpaid > 0.009) need = ['account', 'refund'];
    else if (reg && pv.delta > 0.009) need = ['account', 'collect'];
    if (need && !need.includes(E.settle)) E.settle = 'account';
    if (!need) E.settle = reg ? 'account' : (pv.delta < 0 ? 'refund' : pv.delta > 0 ? 'collect' : null);
    const cash = E.settle === 'refund' ? (reg ? pv.overpaid : -pv.delta) : E.settle === 'collect' ? pv.delta : 0;
    const after = reg ? Math.round((bal + pv.delta + (E.settle === 'refund' ? cash : 0) - (E.settle === 'collect' ? cash : 0)) * 100) / 100 : 0;
    set('pos_rem', reg ? (after > 0.009 ? UI.cur(after) : after < -0.009 ? 'له ' + UI.cur(-after) : 'خالص') : '—');
    set('pos_e_was_rem', reg ? `كان ${bal > 0.009 ? UI.cur(bal) : bal < -0.009 ? 'له ' + UI.cur(-bal) : 'خالص'}` : 'عميل نقدى');
    const meth = () => `<select id="pos_e_method" class="form-select pv-emeth">${(typeof PayMethods !== 'undefined' ? PayMethods.active() : [{ id: 'cash', icon: '💵', name: 'كاش' }]).map(m => `<option value="${m.id}" ${m.id === E.method ? 'selected' : ''}>${m.icon} ${UI.esc(m.name)}</option>`).join('')}</select>`;
    const chip = (k, t) => `<button type="button" class="pv-chip ${E.settle === k ? 'on' : ''}" data-eset="${k}">${t}</button>`;
    let h;
    if (Math.abs(pv.delta) < 0.009) h = `<div class="pv-hint">الإجمالى زى ما هو — مفيش فلوس تتحرك</div>`;
    else if (reg && pv.overpaid > 0.009) h = chip('account', `📒 يتحط له فى حسابه`) + chip('refund', `💵 نرجّعهوله ${UI.cur(pv.overpaid)}`) + (E.settle === 'refund' ? meth() : '');
    else if (reg && pv.delta > 0.009) h = chip('account', '📒 على حسابه') + chip('collect', `💵 يدفع ${UI.cur(pv.delta)} دلوقتى`) + (E.settle === 'collect' ? meth() : '');
    else if (reg) h = `<div class="pv-hint">المدفوع قبل كده ${UI.cur(pv.paid)} — الفرق بينزل من اللى عليه</div>`;
    else h = `<div class="pv-hint" style="flex:0 0 auto;padding:0 10px;">${pv.delta < 0 ? `💵 هيترجعله ${UI.cur(-pv.delta)} من` : `💵 هيدفع ${UI.cur(pv.delta)} على`}</div>` + meth();
    const box = document.getElementById('pos_e_settle');
    if (box && box.innerHTML !== h) box.innerHTML = h;
    SalesModule._paintCustSum();
    const nn = document.getElementById('pos_items_n'); if (nn) nn.textContent = SalesModule._rowsN();
  },
  saveInvoiceEdit: async () => {
    const E = SalesModule._edit; if (!E) return;
    if (SalesModule._editIdx >= 0) return UI.toast('✏️ احفظ تعديل الصنف الأول (✔️) أو رجّعه (↩️)', 'error');
    const rs = document.getElementById('pos_e_reason'); if (rs) E.reason = rs.value;
    if (!String(E.reason || '').trim()) { rs?.focus(); return UI.toast('📝 اكتب سبب التعديل (ولو كلمة)', 'error'); }
    if (!SalesModule._editDirty()) return UI.toast('مفيش أى تغيير فى الفاتورة', 'info');
    if (typeof CloudGuard !== 'undefined' && !(await CloudGuard.need('invoiceEdit', `تعديل فاتورة #${E.invId}`))) return;   // ☁️ V20
    const btn = document.getElementById('pos_save_btn'); if (btn) btn.disabled = true;
    const rec = await InvoiceEdit.save({ invId: E.invId, items: SalesModule._editItems(), reason: E.reason, settle: E.settle || 'account', method: E.method, requestId: E.reqId });
    if (btn) btn.disabled = false;
    if (!rec) return;
    SalesModule._endEdit();
    SalesModule.closeFull();
    if (typeof InvEditUI !== 'undefined') InvEditUI.afterSave(rec);
  },

  /* 👤 نبذة حسابات العميل — كل الأرقام من Balances و DueTracker (مصدر واحد) */
  _sumKey: '',
  _custSumHTML: (id) => {
    const S = Core.get();
    const c = id > 0 ? (typeof Idx !== 'undefined' ? Idx.person(id) : S.customers.find(x => x.id === id)) : null;
    if (!c) return '<span class="ps-pill ps-muted">💵 عميل نقدى — مالوش حساب</span>';
    if (typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c)) return '<span class="ps-pill ps-muted">🔒 حساب محجوب</span>';
    const sup = c.type === Core.SUPPLIER_TYPE;
    const bal = Balances.of(c.id);
    const word = Math.abs(bal) < 0.01 ? 'خالص' : sup ? (bal < 0 ? 'علينا له' : 'لينا عنده') : (bal > 0 ? 'متبقى عليه' : 'له عندنا');
    const tone = Math.abs(bal) < 0.01 ? '' : ((bal > 0) ? 'ps-red' : 'ps-green');
    const pills = [`<button type="button" class="ps-pill ps-click" title="افتح كشف الحساب" onclick="Person.open(${c.id})">📒 ${word}${Math.abs(bal) < 0.01 ? '' : ` <b class="keep ${tone}">${UI.cur(Math.abs(bal))}</b>`}</button>`];
    const od = (typeof DueTracker !== 'undefined' && DueTracker.overdueFor) ? DueTracker.overdueFor(c.id) : null;
    if (od && od.amount > 0.01) pills.push(`<span class="ps-pill">منهم آجل متأخر <b class="keep ps-red">${UI.cur(od.amount)}</b>${od.days ? ` <small>من ${od.days} يوم</small>` : ''}</span>`);
    let last = null;
    try { const E = StatementBook._entries(c.id); last = E.length ? E[E.length - 1].date : null; } catch (_) {}
    if (last) { const d = new Date(last), p2 = (x) => String(x).padStart(2, '0'); pills.push(`<span class="ps-pill">آخر تعامل <b class="keep">${p2(d.getDate())}-${p2(d.getMonth() + 1)}-${d.getFullYear()}</b></span>`); }
    return pills.join('');
  },
  _paintCustSum: (force) => {
    const box = document.getElementById('pos_cust_sum'); if (!box) return;
    const id = parseInt(document.getElementById('pos_cust')?.value) || 0;
    const S = Core.get();
    const key = id + '|' + (S.contactLedger || []).length + '|' + (S.invoices || []).length;
    if (!force && key === SalesModule._sumKey && box.innerHTML) return;
    SalesModule._sumKey = key;
    box.innerHTML = SalesModule._custSumHTML(id);
    const n = document.getElementById('pos_items_n'); if (n) n.textContent = SalesModule._rowsN();
  },

  /* ⚡ V19.1 + V19.5: سطور السلة من مكان واحد (الشكلين والتحديث السريع بيستخدموا نفس الدالة)
     V19.5: كل صنف ليه رقم (1، 2، 3...) • الأعمدة عرضها ثابت والأرقام تحت عناوينها بالظبط
     • ✏️ تعديل الكمية والسعر فى نفس السطر قبل ما الفاتورة تتحفظ */
  _editIdx: -1,
  _rowsN: () => Bundles.view(SalesModule.cart.filter(c => !c._removed)).length,   // 🎁 الباكج سطر واحد
  _cartHeadHTML: () => `<colgroup><col class="pv-c-n"><col><col class="pv-c-q"><col class="pv-c-p"><col class="pv-c-t"><col class="pv-c-a"></colgroup>
                <thead><tr><th>#</th><th class="r">الصنف • <span id="pos_items_n" class="keep">${SalesModule._rowsN()}</span> صنف</th><th>الكمية</th><th>السعر</th><th>الإجمالى</th><th class="hide-print"></th></tr></thead>`,
  _cartRowsHTML: () => {
    const esc = (typeof _Sanitizer !== 'undefined' && _Sanitizer.esc) ? _Sanitizer.esc : UI.esc;
    const canPrice = (typeof Auth === 'undefined') || Auth.hasPerm('changePrice');
    let h = '', no = 0;
    const seen = new Set();
    SalesModule.cart.forEach((c, idx) => {
      if (Bundles.isLine(c)) {   // 🎁 V20.6: الباكج سطر واحد وتحته أصنافه (من غير أسعارها)
        if (!seen.has(c.bundle.k)) { seen.add(c.bundle.k); h += SalesModule._bundleRowHTML(c, idx, ++no, canPrice); }
        return;
      }
      no++;
      const u = c.unit ? ` <span class="pv-u">${esc(c.unit)}</span>` : '';
      if (idx === SalesModule._editIdx) {
        const step = (typeof Units !== 'undefined' && Units.isWeighted(Core.get().inventory.find(i => i.id === c.id) || {})) ? '0.001' : SalesModule._qtyStep();
        h += `<tr class="pv-edit">
        <td class="pv-n">${no}</td>
        <td class="r">${esc(c.name)}</td>
        <td><input type="number" id="pos_ed_qty" class="pv-ein keep" value="${c.qty}" min="0.001" step="${step}">${u}</td>
        <td><input type="number" id="pos_ed_price" class="pv-ein keep" value="${c.sellPrice}" min="0" step="0.01" ${canPrice ? '' : 'readonly title="تغيير السعر محتاج صلاحية تعديل السعر وقت البيع"'}></td>
        <td><b class="keep" id="pos_ed_tot">${UI.cur(c.qty * c.sellPrice)}</b></td>
        <td class="hide-print"><button type="button" class="pv-ib cart-ok-btn" title="حفظ (Enter)">✔️</button><button type="button" class="pv-ib cart-no-btn" title="رجوع (Esc)">↩️</button></td>
      </tr>`;
        return;
      }
      /* ✏️ V19.6: فى تعديل الفاتورة ← القديم متشطّب جنب الجديد، واللى اتشال متشطّب وجنبه "رجّع" */
      const E = SalesModule._edit;
      if (E && c._removed) {
        h += `<tr class="pv-rm">
        <td class="pv-n">${no}</td>
        <td class="r"><s>${esc(c.name)}</s> <span class="pv-tag pv-tag-rm">اتشال</span></td>
        <td><span class="keep">${UI.qty(c.qty)}</span>${u}</td>
        <td class="keep">${UI.cur(c.sellPrice)}</td>
        <td><s class="keep">${UI.cur(c.qty * c.sellPrice)}</s></td>
        <td class="hide-print"><button type="button" class="pv-ib cart-rm-btn" data-idx="${idx}" title="رجّعه للفاتورة">↩️ رجّع</button></td>
      </tr>`;
        return;
      }
      const o = E && c._o ? E.orig.get(InvoiceBook.key(c)) : null;
      const pCh = o && Math.abs(o.sellPrice - c.sellPrice) > 0.001, qCh = o && Math.abs(o.qty - c.qty) > 0.0001;
      const tag = E ? (!c._o ? '<span class="pv-tag pv-tag-new">جديد</span>' : pCh && qCh ? '<span class="pv-tag">اتعدّل</span>' : pCh ? '<span class="pv-tag">السعر اتعدّل</span>' : qCh ? '<span class="pv-tag">الكمية اتعدّلت</span>' : '') : '';
      h += `<tr${E && (pCh || qCh || !c._o) ? ' class="pv-chg"' : ''}>
        <td class="pv-n">${no}</td>
        <td class="r">${esc(c.name)} ${tag}</td>
        <td>${qCh ? `<s class="pv-old">${UI.qty(o.qty)}</s> ` : ''}<span class="keep">${UI.qty(c.qty)}</span>${u}</td>
        <td>${pCh ? `<s class="pv-old">${UI.cur(o.sellPrice)}</s> ` : ''}<span class="keep">${UI.cur(c.sellPrice)}</span></td>
        <td><b class="keep">${UI.cur(c.qty * c.sellPrice)}</b></td>
        <td class="hide-print">${c.service === 'fee' ? '' : `<button type="button" class="pv-ib cart-ed-btn" data-idx="${idx}" title="تعديل الكمية أو السعر">✏️</button>`}<button type="button" class="pv-ib cart-rm-btn" data-idx="${idx}" title="شيل الصنف">❌</button></td>
      </tr>`;
    });
    return h || '<tr class="pv-empty"><td colspan="6">الفاتورة فاضية — امسح الباركود أو اكتب اسم الصنف</td></tr>';
  },

  /* ============================================================
     🎁 V20.6: الباكج فى الفاتورة — سطر واحد بسعره على بعضه وتحته أصنافه
     ============================================================ */
  _bundleRowHTML: (c, idx, no, canPrice) => {
    const esc = UI.esc, t = c.bundle, E = SalesModule._edit, G = Bundles.linesOf(SalesModule.cart, t.k);
    const parts = `<div class="bn-parts">${G.map(l => `<span>${esc(l.name)} <b class="keep">${UI.qty(l.qty)}</b> ${esc(l.unit || '')}</span>`).join('')}</div>`;
    const name = `${Bundles.ICON} <b>${esc(t.name)}</b>`, u = ` <span class="pv-u">${Bundles.UNIT}</span>`, tot = t.n * t.price;
    if (idx === SalesModule._editIdx) return `<tr class="pv-edit bn-row">
        <td class="pv-n">${no}</td><td class="r">${name}${parts}</td>
        <td><input type="number" id="pos_ed_qty" class="pv-ein keep" value="${t.n}" min="1" step="1">${u}</td>
        <td><input type="number" id="pos_ed_price" class="pv-ein keep" value="${t.price}" min="0" step="0.01" ${canPrice || !(t.base > 0) ? '' : 'readonly title="تغيير السعر محتاج صلاحية تعديل السعر وقت البيع"'}></td>
        <td><b class="keep" id="pos_ed_tot">${UI.cur(tot)}</b></td>
        <td class="hide-print"><button type="button" class="pv-ib cart-ok-btn" title="حفظ (Enter)">✔️</button><button type="button" class="pv-ib cart-no-btn" title="رجوع (Esc)">↩️</button></td></tr>`;
    if (E && c._removed) return `<tr class="pv-rm bn-row"><td class="pv-n">${no}</td><td class="r"><s>${Bundles.ICON} ${esc(t.name)}</s> <span class="pv-tag pv-tag-rm">اتشال</span></td>
        <td><span class="keep">${t.n}</span>${u}</td><td class="keep">${UI.cur(t.price)}</td><td><s class="keep">${UI.cur(tot)}</s></td>
        <td class="hide-print"><button type="button" class="pv-ib cart-rm-btn" data-idx="${idx}" title="رجّعه للفاتورة">↩️ رجّع</button></td></tr>`;
    const o = E && c._o ? (E.orig.get(InvoiceBook.key(c)) || {}).bundle : null;
    const pCh = o && Math.abs(o.price - t.price) > 0.001, qCh = o && o.n !== t.n;
    const tag = E ? (!c._o ? '<span class="pv-tag pv-tag-new">جديد</span>' : pCh && qCh ? '<span class="pv-tag">اتعدّل</span>' : pCh ? '<span class="pv-tag">السعر اتعدّل</span>' : qCh ? '<span class="pv-tag">الكمية اتعدّلت</span>' : '') : '';
    return `<tr class="bn-row${E && (pCh || qCh || !c._o) ? ' pv-chg' : ''}"><td class="pv-n">${no}</td><td class="r">${name} ${tag}${parts}</td>
        <td>${qCh ? `<s class="pv-old">${o.n}</s> ` : ''}<span class="keep">${t.n}</span>${u}</td>
        <td>${pCh ? `<s class="pv-old">${UI.cur(o.price)}</s> ` : ''}<span class="keep">${UI.cur(t.price)}</span></td>
        <td><b class="keep">${UI.cur(tot)}</b></td>
        <td class="hide-print"><button type="button" class="pv-ib cart-ed-btn" data-idx="${idx}" title="تعديل الكمية أو السعر">✏️</button><button type="button" class="pv-ib cart-rm-btn" data-idx="${idx}" title="شيل الباكج">❌</button></td></tr>`;
  },
  /* فى تعديل فاتورة محفوظة: كميتها الأصلية طالعة من المخزن أصلاً ← بترجع للمتاح */
  _origBase: () => {
    const o = {}, E = SalesModule._edit;
    if (E) E.orig.forEach(l => { o[l.id] = (o[l.id] || 0) + (l.qty || 0) * (l.factor || 1); });
    return o;
  },
  /* اللى الفاتورة المفتوحة واخداه من الصنف (لوحده وجوه الباكجات) */
  _usedBase: (id) => SalesModule.cart.reduce((a, c) => a + (c.id === id && !c._removed ? c.qty * (c.factor || 1) : 0), 0) - (SalesModule._origBase()[id] || 0),
  _selBundle: () => { const v = document.getElementById('pos_item')?.value || ''; return v.startsWith('b:') ? Bundles.get(v.slice(2)) : null; },
  /* سعر الباكج: تغييره بصلاحية تعديل السعر، وتحت أقل سعر ← كود المدير (نفس قواعد الصنف) */
  _bundlePriceOk: async (b, name, price, base, was) => {
    if (!(price > 0)) { UI.toast('❌ اكتب سعر الباكج', 'error'); return false; }
    const from = was != null ? was : base;
    if (from > 0 && Math.abs(price - from) > 0.001 && base > 0 && typeof Auth !== 'undefined' && !Auth.hasPerm('changePrice')) { UI.toast('🔒 تغيير السعر محتاج صلاحية "تعديل السعر وقت البيع"', 'error'); return false; }
    const floor = b ? Bundles.floor(b) : 0;
    if (floor > 0 && price < floor - 0.001 && !(was != null && Math.abs(price - was) < 0.001) && typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate(`بيع "${name}" بـ ${UI.cur(price)} — أقل من ${UI.cur(floor)}`))) return false;
    return true;
  },
  addBundle: async (id, n, price) => {
    const b = Bundles.get(id); if (!b || b.active === false || !Bundles.on()) return UI.toast('❌ الباكج مش متاح', 'error');
    n = Math.floor(parseFloat(n) || 0); if (!(n > 0)) return UI.toast('❌ اكتب عدد الباكجات (عدد صحيح)', 'error');
    price = Math.round((parseFloat(price) || 0) * 100) / 100;
    const st = Bundles.stock(b, SalesModule.cart, SalesModule._origBase());
    if (st.n < n) return UI.toast(`❌ الكمية مش كفاية! تقدر تبيع ${st.n} باكج بس — الناقص: ${st.short.join('، ')}`, 'error');
    if (!(await SalesModule._bundlePriceOk(b, b.name, price, Bundles.priceOf(b)))) return;
    const ex = SalesModule.cart.find(c => Bundles.isLine(c) && c.bundle.id === b.id && !c._removed && !c._o && Math.abs(c.bundle.price - price) < 0.001);
    if (ex) Bundles.reprice(Bundles.linesOf(SalesModule.cart, ex.bundle.k), ex.bundle.n + n, price);
    else SalesModule.cart.push(...Bundles.build(b, n, price));
    UI.toast(`✅ ${b.name} ×${n}`, 'success');
    return true;
  },
  _bindCart: () => {
    const tb = document.getElementById('pos_cart_body'); if (!tb) return;
    tb.querySelectorAll('.cart-rm-btn').forEach(b => { b.onclick = function () { SalesModule.rm(parseInt(this.dataset.idx)); }; });
    tb.querySelectorAll('.cart-ed-btn').forEach(b => { b.onclick = function () { SalesModule.editLine(parseInt(this.dataset.idx)); }; });
    const ok = tb.querySelector('.cart-ok-btn'); if (ok) ok.onclick = () => SalesModule.saveEdit();
    const no = tb.querySelector('.cart-no-btn'); if (no) no.onclick = () => SalesModule.cancelEdit();
    ['pos_ed_qty', 'pos_ed_price'].forEach(id => {
      const el = document.getElementById(id); if (!el) return;
      el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); SalesModule.saveEdit(); } };
      el.oninput = () => {
        const q = parseFloat(document.getElementById('pos_ed_qty')?.value) || 0, p = parseFloat(document.getElementById('pos_ed_price')?.value) || 0;
        const t = document.getElementById('pos_ed_tot'); if (t) t.textContent = UI.cur(q * p);
      };
    });
  },
  /* ⚡ V19.1: تحديث السلة بس — من غير إعادة رسم الشاشة كلها (قوايم العملاء والأصناف).
     ده اللى بيخلّى قارئ الباركود السريع مايضيّعش أصناف: خانة الباركود بتفضل ماسكة التركيز. */
  _cartRefresh: (keepScroll) => {
    const tb = document.getElementById('pos_cart_body');
    if (!tb) return SalesModule.renderPOS();
    tb.innerHTML = SalesModule._cartRowsHTML();
    SalesModule._bindCart();
    SalesModule.calc();
    const wrap = tb.closest('.table-wrapper'); if (wrap && !keepScroll) wrap.scrollTop = wrap.scrollHeight;
  },

  /* ✏️ V19.5: تعديل صنف جوه الفاتورة (قبل الحفظ — مفيش حسابات اتحركت لسه، فمش محتاج موافقة)
     • الكمية: لازم تكون متاحة فى المخزن (مع باقى سطور نفس الصنف)
     • السعر: نفس قواعد الإضافة بالظبط — صلاحية تعديل السعر، وتحت أقل سعر ← كود المدير */
  editLine: (idx) => {
    if (idx < 0 || idx >= SalesModule.cart.length || SalesModule.cart[idx].service === 'fee') return;
    SalesModule._editIdx = idx;
    SalesModule._cartRefresh(true);
    const q = document.getElementById('pos_ed_qty'); if (q) { q.focus(); q.select(); }
  },
  cancelEdit: () => {
    SalesModule._editIdx = -1;
    SalesModule._cartRefresh(true);
    SalesModule._toBarcode();
  },
  saveEdit: async () => {
    const idx = SalesModule._editIdx;
    const line = SalesModule.cart[idx]; if (!line) return SalesModule.cancelEdit();
    if (Bundles.isLine(line)) return SalesModule._saveBundleEdit(line);   // 🎁 V20.6
    const qEl = document.getElementById('pos_ed_qty'), pEl = document.getElementById('pos_ed_price');
    if (qEl && String(qEl.value).trim() === '') qEl.value = line.qty;
    const q = SalesModule._readQtyFor(line.id, 'pos_ed_qty');
    if (!(q > 0)) return UI.toast('❌ الكمية لازم تكون أكبر من صفر — لو عايز تشيل الصنف دوس ❌', 'error');
    let p = pEl ? parseFloat(pEl.value) : line.sellPrice;
    if (isNaN(p) || p < 0) return UI.toast('❌ اكتب السعر صح', 'error');
    p = Math.round(p * 100) / 100;
    const S = Core.get();
    const item = S.inventory.find(i => i.id === line.id);
    if (item) {
      const others = SalesModule.cart.reduce((a, c, i) => a + (i !== idx && c.id === line.id && !c._removed ? c.qty * (c.factor || 1) : 0), 0);
      if (item.qty + (SalesModule._origBase()[item.id] || 0) < others + q * (line.factor || 1) - 0.0001)
        return UI.toast(`❌ الكمية مش كفاية! المتاح: ${(typeof Units !== 'undefined') ? Units.fmtQty(item) : UI.qty(item.qty)}`, 'error');
      if (Math.abs(p - line.sellPrice) > 0.001) {
        if (typeof Auth !== 'undefined' && !Auth.hasPerm('changePrice') && !item.openPrice) return UI.toast('🔒 تغيير السعر محتاج صلاحية "تعديل السعر وقت البيع"', 'error');
        if (typeof Units !== 'undefined') {
          const unit = Units.find(item, line.unitKey || 'base');
          const floor = SalesModule._priceNeedsManager(item, unit, p);
          if (floor !== null && typeof Auth !== 'undefined' && Auth.gate &&
              !(await Auth.gate(`بيع "${item.name}" بـ ${UI.cur(p)} لل${unit.name} — أقل من ${UI.cur(floor)}`))) return;
        }
      }
    }
    const was = line.qty;
    line.qty = q; line.sellPrice = p;
    SalesModule._editIdx = -1;
    SalesModule._cartRefresh(true);
    UI.toast(`✏️ ${line.name}: ${was !== q ? `${UI.qty(was)} ← ${UI.qty(q)}` : 'اتعدّل'}`, 'success');
    SalesModule._toBarcode();
  },

  _saveBundleEdit: async (line) => {
    const t = line.bundle, G = Bundles.linesOf(SalesModule.cart, t.k), S = Core.get();
    const n = Math.floor(parseFloat(document.getElementById('pos_ed_qty')?.value) || 0), price = Math.round((parseFloat(document.getElementById('pos_ed_price')?.value) || 0) * 100) / 100;
    if (!(n > 0)) return UI.toast('❌ عدد الباكجات لازم يكون 1 أو أكتر — لو عايز تشيله دوس ❌', 'error');
    const others = {}, mine = {}, orig = SalesModule._origBase();
    SalesModule.cart.forEach(c => { if (!c._removed && !G.includes(c)) others[c.id] = (others[c.id] || 0) + c.qty * (c.factor || 1); });
    G.forEach(l => { mine[l.id] = (mine[l.id] || 0) + l.bundle.per * n * (l.factor || 1); });
    for (const l of G) { const it = S.inventory.find(i => i.id === l.id); if (it && it.qty + (orig[l.id] || 0) < (others[l.id] || 0) + mine[l.id] - 0.0001) return UI.toast(`❌ "${it.name}" مش كفاية! المتاح: ${Units.fmtQty(it)}`, 'error'); }
    if (!(await SalesModule._bundlePriceOk(Bundles.get(t.id), t.name, price, t.base || 0, t.price))) return;
    Bundles.reprice(G, n, price);
    SalesModule._editIdx = -1;
    SalesModule._cartRefresh(true);
    UI.toast(`✏️ ${t.name}: اتعدّل`, 'success');
    SalesModule._toBarcode();
  },

  _bindPOS: () => {
    const barcode = document.getElementById('pos_barcode');
    if (barcode) barcode.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); SalesModule.scanAdd(); } };
    const item = document.getElementById('pos_item');
    if (item) item.onchange = () => SalesModule.fillPrice();
    const unitSel = document.getElementById('pos_unit');
    if (unitSel) unitSel.onchange = () => SalesModule._onUnitChange();
    document.querySelectorAll('.pos-wq').forEach(b => { b.onclick = () => { const q = document.getElementById('pos_qty'); if (q) q.value = b.dataset.q; }; });
    const byAmt = document.getElementById('pos_by_amount');
    if (byAmt) byAmt.oninput = () => SalesModule._qtyFromAmount();
    const add = document.getElementById('pos_add_btn');
    if (add) add.onclick = () => SalesModule.add();
    const clear = document.getElementById('pos_clear_btn');
    if (clear) clear.onclick = () => { if (!SalesModule.cart.length) return; if (confirm('تفريغ الفاتورة؟')) { SalesModule.cart = []; SalesModule._editIdx = -1; SalesModule.renderPOS(); } };
    SalesModule._bindCart();
    // ⏎ Enter فى الكمية أو السعر = إضافة
    ['pos_qty', 'pos_price'].forEach(id => { const el = document.getElementById(id); if (el) el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); SalesModule.add(); } }; });
    const qadd = document.getElementById('pos_quick_add_btn');
    if (qadd) qadd.onclick = () => SalesModule.openQuickAdd();
    const cust = document.getElementById('pos_cust');
    if (cust) cust.onchange = () => SalesModule.onCustChange();
    const paid = document.getElementById('pos_paid');
    if (paid) paid.oninput = () => SalesModule.calc();
    if (SalesModule._v5()) {
      SalesModule._bindV5();
      const pm5 = document.getElementById('pos_pay_method'); if (pm5) pm5.value = SalesModule._payMethod || 'cash';
      document.querySelectorAll('.pos-split-input').forEach(inp => { inp.oninput = () => SalesModule.syncSplit(); });
      const dd5 = document.getElementById('pos_due_date');
      if (dd5) dd5.onchange = () => { SalesModule._dueDate = dd5.value; SalesModule.calc(); };
      document.querySelectorAll('.pos-due-chip').forEach(b => { b.onclick = () => {
        const d = parseInt(b.dataset.days);
        SalesModule._dueDate = d > 0 ? DueTracker.isoAfter(d) : '';
        if (dd5) dd5.value = SalesModule._dueDate;
        SalesModule._closePops(); SalesModule.calc();
      }; });
      if (SalesModule._splitMode && paid) paid.readOnly = true;
      const save5 = document.getElementById('pos_save_btn'); if (save5) save5.onclick = () => SalesModule._edit ? SalesModule.saveInvoiceEdit() : SalesModule.checkout(false);
      if (SalesModule._edit) SalesModule._bindEditBar();
      const print5 = document.getElementById('pos_print_btn'); if (print5) print5.onclick = () => SalesModule.checkout(true);
      if (paid) paid.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); SalesModule._toBarcode(); } };
      return;
    }
    const full = document.getElementById('pos_pay_full');
    if (full) full.onclick = () => {
      if (SalesModule._splitMode) return UI.toast('اقفل تقسيم الدفع الأول', 'info');
      const grand = SalesModule._grand();
      if (paid) paid.value = Math.max(0, Math.round(grand * 100) / 100);
      SalesModule.calc();
    };
    const credit = document.getElementById('pos_pay_credit');
    if (credit) credit.onclick = () => {
      if (!(parseInt(document.getElementById('pos_cust')?.value) || 0)) return UI.toast('⏳ الآجل للعميل المسجّل بس — اختار العميل الأول', 'error');
      if (SalesModule._splitMode) { SalesModule._splitMode = false; SalesModule.renderPOS(); }
      const p2 = document.getElementById('pos_paid'); if (p2) p2.value = 0;
      if (!SalesModule._dueDate) SalesModule._dueDate = DueTracker.isoAfter(7);
      SalesModule.calc();
      const dd = document.getElementById('pos_due_date'); if (dd) dd.value = SalesModule._dueDate;
    };
    document.querySelectorAll('.pos-due-chip').forEach(b => { b.onclick = () => {
      const d = parseInt(b.dataset.days);
      SalesModule._dueDate = d > 0 ? DueTracker.isoAfter(d) : '';
      const dd = document.getElementById('pos_due_date'); if (dd) dd.value = SalesModule._dueDate;
    }; });
    const dd = document.getElementById('pos_due_date');
    if (dd) dd.onchange = () => { SalesModule._dueDate = dd.value; };
    // 💳 طريقة التحصيل + وضع التقسيم
    const pm = document.getElementById('pos_pay_method');
    if (pm) pm.onchange = () => { SalesModule._payMethod = pm.value; SalesModule._feeHint(); };
    const splitBtn = document.getElementById('pos_split_btn');
    if (splitBtn) splitBtn.onclick = () => {
      SalesModule._splitMode = !SalesModule._splitMode;
      const paidEl = document.getElementById('pos_paid');
      if (paidEl) paidEl.readOnly = SalesModule._splitMode;
      SalesModule.renderPOS();
    };
    document.querySelectorAll('.pos-split-input').forEach(inp => {
      inp.oninput = () => SalesModule.syncSplit();
    });
    if (SalesModule._splitMode && paid) paid.readOnly = true;
    const save = document.getElementById('pos_save_btn');
    if (save) save.onclick = () => SalesModule.checkout(false);
    const print = document.getElementById('pos_print_btn');
    if (print) print.onclick = () => SalesModule.checkout(true);
  },

  onCustChange: () => {
    const sel = document.getElementById('pos_cust'); if (sel) SalesModule.selCust = parseInt(sel.value) || 0;
    SalesModule._payOld = false;
    if (!SalesModule.selCust && SalesModule._payMode !== 'full') { SalesModule._payMode = 'full'; if (SalesModule._splitMode && SalesModule._v5()) SalesModule._splitOff(); }
    SalesModule.calc(); SalesModule._toBarcode();
  },
  /* 🎯 V19.4: بعد اختيار العميل المؤشر يروح للباركود على طول */
  _toBarcode: () => setTimeout(() => document.getElementById('pos_barcode')?.focus(), 30),

  // تصفية العملاء حسب الفئة
  filterCust: () => {
    const cat = document.getElementById('pos_cat')?.value || '';
    const S = Core.get();
    let list = (cat ? S.customers.filter(c => c.type === cat) : S.customers).filter(c => !c.archived);   // 📦 المؤرشف مايظهرش فى البيع
    if (typeof Privacy !== 'undefined') list = Privacy.filter(list);
    let opts = '<option value="0" data-debt="0">عميل نقدي فورى (بدون حساب)</option>';
    list.forEach(c => {
      const bal = Balances.of(c.id);
      const hide = typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c);
      const label = hide ? '🔒' : bal > 0.01 ? `متبقى عليه ${UI.cur(bal)}` : bal < -0.01 ? `له عندنا ${UI.cur(Math.abs(bal))}` : 'خالص';
      opts += `<option value="${c.id}"${hide ? ' data-hide="1"' : ''}>${UI.esc(c.name)} (${label})</option>`;
    });
    const sel = document.getElementById('pos_cust');
    if (sel) sel.innerHTML = opts;
    SalesModule.selCust = 0;
    SalesModule.calc();
  },

  // البحث بالاسم (بحث مرن — يطابق أي جزء من الاسم)
  /* V7: الاختيار بقى من البحث الذكى (_pickCustomer). الدالة دى
     متسابة للتوافق: لو الاسم المكتوب مطابق تماماً لعميل، تختاره. */
  pickByName: () => {
    const input = document.getElementById('pos_cust_search');
    if (!input) return;
    const query = input.value.trim();
    if (!query) return;
    const c = Core.get().customers.find(x => x.name === query);
    if (c) SalesModule._pickCustomer(c.id);
  },

  _pickCustomer: (id) => {
    if (SalesModule._edit && id !== SalesModule._edit.custId) return UI.toast('🔒 العميل مايتغيّرش فى تعديل الفاتورة', 'error');
    const c = Core.get().customers.find(x => String(x.id) === String(id));
    if (!c) return;
    const sel = document.getElementById('pos_cust');
    if (!sel) return;
    if (![...sel.options].some(o => o.value === String(c.id))) {
      sel.insertAdjacentHTML('beforeend', `<option value="${c.id}">${UI.esc(c.name)}</option>`);
    }
    sel.value = String(c.id);
    SalesModule.selCust = c.id;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    const cs = document.getElementById('pos_cust_search'); if (cs && SalesModule._v5()) cs.value = c.name;
    SalesModule.calc();
    SalesModule._toBarcode();
  },

  /* ============================================================
     📏 V9: اختيار الصنف ← وحداته + سعرها + هل السعر مفتوح
     ============================================================ */
  fillPrice: () => {
    const sel = document.getElementById('pos_item'); if (!sel) return;
    const item = Core.get().inventory.find(i => i.id === parseInt(sel.value));
    const wrap = document.getElementById('pos_unit_wrap');
    const us = document.getElementById('pos_unit');
    const pi = document.getElementById('pos_price');
    const wbar = document.getElementById('pos_weight_bar');
    const bn = SalesModule._selBundle();
    if (bn) {   // 🎁 V20.6: اختار باكج ← سعره على بعضه، وتحته أصنافه بس
      if (wrap) wrap.style.display = 'none';
      if (wbar) wbar.style.display = 'none';
      const open = bn.mode === 'open', can = open || Auth.hasPerm('changePrice');
      if (pi) { pi.value = open ? '' : Bundles.priceOf(bn); pi.placeholder = open ? '✍️ اكتب السعر' : ''; pi.readOnly = !can; pi.title = can ? '' : 'تغيير السعر محتاج صلاحية "تعديل السعر وقت البيع"'; }
      const qe = document.getElementById('pos_qty'); if (qe) qe.step = '1';
      const box = document.getElementById('pos_multi'), st = Bundles.stock(bn, SalesModule.cart, SalesModule._origBase());
      if (box) {
        box.style.display = '';
        box.innerHTML = `<div class="bn-pick"><div class="bn-pick-t">${Bundles.ICON} <b>${UI.esc(bn.name)}</b> <span class="${st.n > 0 ? 'bn-ok' : 'bn-no'}">${st.n > 0 ? `تقدر تبيع منه <b class="keep">${st.n}</b>` : `ناقص: ${UI.esc(st.short.join('، '))}`}</span></div>
          <div class="bn-chips">${Bundles.parts(bn).map(p => `<span><b class="keep">${UI.qty(p.per)}</b> ${UI.esc(p.unit)} ${UI.esc(p.name)}</span>`).join('')}</div></div>`;
      }
      return;
    }
    if (!item || typeof Units === 'undefined') {
      const opt = sel.options[sel.selectedIndex];
      const price = opt ? parseFloat(opt.getAttribute('data-price') || 0) : 0;
      if (pi && price > 0) pi.value = price;
      if (wrap) wrap.style.display = 'none';
      if (wbar) wbar.style.display = 'none';
      SalesModule._multiPaint(null);
      return;
    }
    const list = Units.list(item);
    if (us) us.innerHTML = list.map(u => `<option value="${u.key}">${UI.esc(u.name)}${u.factor !== 1 ? ` (${UI.qty(u.factor)} ${UI.esc(list[0].name)})` : ''}</option>`).join('');
    if (wrap) wrap.style.display = list.length > 1 ? '' : 'none';
    if (wbar) wbar.style.display = Units.isWeighted(item) ? 'flex' : 'none';
    SalesModule._multiPaint(item, list);
    const qEl = document.getElementById('pos_qty');
    if (qEl) qEl.step = Units.isWeighted(item) ? '0.001' : SalesModule._qtyStep();
    SalesModule._onUnitChange();
  },

  /* 📦 خانة لكل وحدة (الأكبر الأول) — الافتراضى 0 */
  _multiPaint: (item, list) => {
    const box = document.getElementById('pos_multi'); if (!box) return;
    if (!item || !list || list.length < 2 || item.openPrice) { box.style.display = 'none'; box.innerHTML = ''; return; }
    const sorted = list.slice().sort((a, b) => b.factor - a.factor);
    box.style.display = '';
    box.innerHTML = `<div style="border:1.5px dashed var(--gold,#c9a227);border-radius:12px;padding:8px 10px;">
      <div style="font-weight:900;font-size:13px;margin-bottom:6px;">📦 هتبيع ${sorted.map(u => `كام ${UI.esc(u.name)}`).join(' و')}؟ <span style="font-weight:600;color:var(--text-secondary);font-size:11.5px;">(اكتب اللى عاوزه ودوس ➕ إضافة)</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">${sorted.map(u => `<div style="flex:1;min-width:90px;">
        <label class="form-label" style="font-size:11.5px;">${UI.esc(u.name)} <span style="color:var(--text-secondary);">${UI.esc(Explain.money(u.price))}</span></label>
        <input type="number" class="form-input pos-mu" data-key="${u.key}" min="0" step="${Units.isWeighted(item) && u.factor === 1 ? '0.001' : '1'}" value="0" onfocus="this.select()"
          style="text-align:center;font-weight:900;" onkeydown="if(event.key==='Enter'){event.preventDefault();SalesModule.add();}"></div>`).join('')}</div></div>`;
  },
  _multiRead: () => [...document.querySelectorAll('#pos_multi .pos-mu')].map(el => ({ key: el.dataset.key, q: Math.round((parseFloat(el.value) || 0) * 1000) / 1000 })).filter(x => x.q > 0),

  _onUnitChange: () => {
    const item = Core.get().inventory.find(i => i.id === parseInt(document.getElementById('pos_item')?.value));
    const pi = document.getElementById('pos_price');
    if (!item || !pi) return;
    const u = Units.find(item, document.getElementById('pos_unit')?.value || 'base');
    // 🔓 سعر مفتوح: الخانة فاضية والكاشير يكتب — غير كده: سعر الوحدة
    pi.value = item.openPrice ? '' : u.price;
    pi.placeholder = item.openPrice ? '✍️ اكتب السعر' : '';
    const canChange = item.openPrice || (typeof Auth === 'undefined') || Auth.hasPerm('changePrice');
    pi.readOnly = !canChange;
    pi.title = canChange ? '' : 'تغيير السعر محتاج صلاحية "تعديل السعر وقت البيع"';
    const ba = document.getElementById('pos_by_amount'); if (ba) ba.value = '';
  },

  /* ⚖️ البيع بالمبلغ: "بـ 50 جنيه" ← الوزن يتحسب لوحده */
  _qtyFromAmount: () => {
    const amt = parseFloat(document.getElementById('pos_by_amount')?.value) || 0;
    const price = parseFloat(document.getElementById('pos_price')?.value) || 0;
    const q = document.getElementById('pos_qty');
    if (q && amt > 0 && price > 0) q.value = Math.round(amt / price * 1000) / 1000;
  },

  /* 🔒 السعر أقل من الحد؟ (أقل سعر للصنف — ولو مش متحدد: سعر التكلفة) */
  _priceNeedsManager: (item, unit, price) => {
    if (!item || item.openPrice && !(item.minPrice > 0)) return null;
    const factor = (unit && unit.factor) || 1;
    const floor = item.minPrice > 0 ? item.minPrice * factor : Units.costOf(item, unit);
    if (floor > 0 && price < floor - 0.001) return Math.round(floor * 100) / 100;
    return null;
  },

  scanAdd: () => {
    const inp = document.getElementById('pos_barcode'); if (!inp) return;
    const code = _Sanitizer.barcode(inp.value.trim()); if (!code) return;
    inp.value = '';
    // 🏷️ V9: باركود القطعة أو الكرتونة — كل وحدة ليها باركودها
    const hit = (typeof Units !== 'undefined') ? Units.byBarcode(code) : null;
    const S = Core.get();
    const it = hit ? hit.item : S.inventory.find(i => i.barcode && i.barcode === code);
    const bn = it ? null : Bundles.byBarcode(code);   // 🎁 V20.6: باركود الباكج
    if (bn) {
      if (bn.mode === 'open') {
        const sel = document.getElementById('pos_item'); if (sel) { sel.value = 'b:' + bn.id; SalesModule.fillPrice(); }
        document.getElementById('pos_price')?.focus();
        return UI.toast(`🔓 ${bn.name} — اكتب السعر ودوس إضافة`, 'info');
      }
      return SalesModule.addBundle(bn.id, 1, Bundles.priceOf(bn)).then(ok => { if (ok === true) SalesModule._cartRefresh(); document.getElementById('pos_barcode')?.focus(); });
    }
    if (!it) return UI.toast('❌ لا يوجد منتج بهذا الباركود', 'error');
    const unit = hit ? hit.unit : { key: 'base', name: 'قطعة', factor: 1, price: it.sellPrice || 0 };
    if (it.openPrice) {
      // سعر مفتوح: نختاره فى الخانات والكاشير يكتب السعر
      const sel = document.getElementById('pos_item');
      if (sel) { sel.value = String(it.id); SalesModule.fillPrice(); const us = document.getElementById('pos_unit'); if (us) { us.value = unit.key; SalesModule._onUnitChange(); } }
      document.getElementById('pos_price')?.focus();
      return UI.toast(`🔓 ${it.name} — اكتب السعر ودوس إضافة`, 'info');
    }
    const needBase = unit.factor;
    const inCartBase = SalesModule._usedBase(it.id);
    if (it.qty < inCartBase + needBase - 0.0001) return UI.toast('❌ الكمية لا تكفي', 'error');
    const exist = SalesModule.cart.find(c => !c.bundle && !c._removed && c.id === it.id && (c.unitKey || 'base') === unit.key && c.sellPrice === unit.price);
    if (exist) exist.qty += 1;
    else SalesModule.cart.push({ id: it.id, name: it.name, qty: 1, sellPrice: unit.price, buyPrice: Units.costOf(it, unit),
                                 unit: unit.name, unitKey: unit.key, factor: unit.factor });
    UI.toast(`✅ ${it.name}${unit.factor !== 1 ? ' — ' + unit.name : ''}`, 'success');
    SalesModule._cartRefresh();          // ⚡ السلة بس — التركيز يفضل على الباركود
    document.getElementById('pos_barcode')?.focus();
  },

  add: async () => {
    const bn = SalesModule._selBundle();
    if (bn) {   // 🎁 V20.6
      const q0 = document.getElementById('pos_qty')?.value;
      if ((await SalesModule.addBundle(bn.id, String(q0 || '').trim() === '' ? 1 : q0, document.getElementById('pos_price')?.value)) !== true) return;
      SalesModule.renderPOS(); SalesModule.calc();
      return;
    }
    const id = parseInt(document.getElementById('pos_item')?.value);
    // 📦 كذا وحدة مرة واحدة (كرتونتين + 3 علب)
    const multi = SalesModule._multiRead();
    if (id && multi.length) {
      const S0 = Core.get(), it = S0.inventory.find(i => i.id === id);
      if (!it) return UI.toast('❌ الصنف غير موجود', 'error');
      const lines = multi.map(x => ({ u: Units.find(it, x.key), q: x.q }));
      const need = lines.reduce((a, l) => a + l.q * (l.u.factor || 1), 0);
      const inCart = SalesModule._usedBase(id);
      if (it.qty < inCart + need - 0.0001) return UI.toast(`❌ الكمية مش كفاية! المتاح: ${Units.fmtQty(it)}`, 'error');
      lines.forEach(({ u, q }) => {
        const ex = SalesModule.cart.find(c => !c.bundle && !c._removed && c.id === id && (c.unitKey || 'base') === u.key && c.sellPrice === u.price);
        if (ex) ex.qty = Math.round((ex.qty + q) * 1000) / 1000;
        else SalesModule.cart.push({ id, name: it.name, qty: q, sellPrice: u.price, buyPrice: Units.costOf(it, u), unit: u.name, unitKey: u.key, factor: u.factor || 1 });
      });
      document.querySelectorAll('#pos_multi .pos-mu').forEach(el => { el.value = 0; });
      UI.toast(`✅ ${it.name}: ${lines.map(l => `${UI.qty(l.q)} ${l.u.name}`).join(' + ')}`, 'success');
      SalesModule.renderPOS();
      SalesModule.calc();
      return;
    }
    // 🔢 V19.5: خانة الكمية فاضية = 1 (قطعة قطعة من غير ما يكتب)
    const qIn = document.getElementById('pos_qty'); if (qIn && String(qIn.value).trim() === '') qIn.value = '1';
    const q = SalesModule._readQtyFor(id, 'pos_qty');
    const p = parseFloat(document.getElementById('pos_price')?.value);
    if (!id || q <= 0) return UI.toast('❌ اختر الصنف والكمية', 'error');
    const S = Core.get();
    const item = S.inventory.find(i => i.id === id);
    if (!item) return UI.toast('❌ الصنف غير موجود', 'error');
    if (isNaN(p) || p < 0 || (item.openPrice && !(p > 0))) return UI.toast('❌ اكتب سعر البيع', 'error');
    const unit = (typeof Units !== 'undefined') ? Units.find(item, document.getElementById('pos_unit')?.value || 'base')
                                                 : { key: 'base', name: '', factor: 1 };
    const needBase = q * (unit.factor || 1);
    const inCartBase = SalesModule._usedBase(id);
    if (item.qty < inCartBase + needBase - 0.0001) {
      return UI.toast(`❌ الكمية مش كفاية! المتاح: ${(typeof Units !== 'undefined') ? Units.fmtQty(item) : UI.qty(item.qty)}`, 'error');
    }
    // 🔒 سعر أقل من الحد ← كود المدير
    if (typeof Units !== 'undefined') {
      const floor = SalesModule._priceNeedsManager(item, unit, p);
      if (floor !== null && typeof Auth !== 'undefined' && Auth.gate &&
          !(await Auth.gate(`بيع "${item.name}" بـ ${UI.cur(p)} لل${unit.name} — أقل من ${UI.cur(floor)}`))) return;
    }
    SalesModule.cart.push({ id, name: item.name, qty: q, sellPrice: p,
      buyPrice: (typeof Units !== 'undefined') ? Units.costOf(item, unit) : (item.buyPrice || 0),
      unit: unit.name || '', unitKey: unit.key, factor: unit.factor || 1 });
    UI.toast(`✅ ${item.name} ×${UI.qty(q)} ${unit.name || ''}`, 'success');
    SalesModule.renderPOS();
    SalesModule.calc();   // تحديث الإجمالي فوراً (مضمون، مش مستني الـ setTimeout)
  },

  /* الكمية: الأصناف بالوزن بتقبل كسور دايماً (ربع كيلو)، والباقى حسب الإعداد */
  _readQtyFor: (itemId, elId) => {
    const item = Core.get().inventory.find(i => i.id === itemId);
    if (item && typeof Units !== 'undefined' && Units.isWeighted(item)) {
      const raw = parseFloat(document.getElementById(elId)?.value) || 0;
      return raw > 0 ? Math.round(raw * 1000) / 1000 : 0;
    }
    return SalesModule._readQty(elId);
  },

  rm: (i) => {
    if (!(i >= 0 && i < SalesModule.cart.length)) return;
    const c = SalesModule.cart[i];
    if (Bundles.isLine(c)) {   // 🎁 V20.6: الباكج بيتشال ويرجع كله مع بعضه
      const G = Bundles.linesOf(SalesModule.cart, c.bundle.k), on = !c._removed;
      if (SalesModule._edit && c._o) G.forEach(l => { l._removed = on; });
      else SalesModule.cart = SalesModule.cart.filter(l => !G.includes(l));
    }
    else if (SalesModule._edit && c._o) c._removed = !c._removed;   // ✏️ V19.6: سطر من الفاتورة الأصلية ← يتشطّب (وينفع يرجع)
    else SalesModule.cart.splice(i, 1);
    SalesModule._editIdx = -1; SalesModule._cartRefresh(true);
  },

  /* ============================================================
     🔢 دعم الكميات الكسرية (قطعة وربع، نص متر... إلخ)
     ============================================================
     الإعداد allowFractionalQty بيحدد: يسمح بكسور ولا أعداد صحيحة بس.
     _readQty بتقرأ الكمية وتقرّبها لـ 3 خانات — التقريب مهم جداً
     محاسبياً لأن الفاصلة العائمة (Floating Point) بتعمل أخطاء زى
     0.1 + 0.2 = 0.30000000000000004، ولو دخلت الحسابات بتفسد الأرصدة.
     ============================================================ */
  _fractionalAllowed: () => Core.get().settings.allowFractionalQty !== false,
  _qtyStep: () => SalesModule._fractionalAllowed() ? '0.25' : '1',
  _readQty: (elId) => {
    const raw = parseFloat(document.getElementById(elId)?.value) || 0;
    if (raw <= 0) return 0;
    if (!SalesModule._fractionalAllowed()) return Math.floor(raw);
    return Math.round(raw * 1000) / 1000;
  },

  // ➗ مزامنة مجموع التقسيم مع خانة المدفوع
  syncSplit: () => {
    let sum = 0;
    document.querySelectorAll('.pos-split-input').forEach(inp => { sum += parseFloat(inp.value) || 0; });
    const paid = document.getElementById('pos_paid');
    if (paid) paid.value = Math.round(sum * 100) / 100;
    SalesModule.calc();
  },

  // 💳 تجميع دفعات الفاتورة [{methodId, amount}] حسب الوضع الحالي
  collectPayLines: (paid) => {
    const lines = [];
    if (SalesModule._splitMode) {
      document.querySelectorAll('.pos-split-input').forEach(inp => {
        const v = Math.round((parseFloat(inp.value) || 0) * 100) / 100;
        if (v > 0) lines.push({ methodId: inp.dataset.method, amount: v });
      });
    } else if (paid > 0) {
      const m = document.getElementById('pos_pay_method')?.value || SalesModule._payMethod || 'cash';
      lines.push({ methodId: m, amount: paid });
    }
    return lines;
  },

  /* 🔒 V19.9 (P2-3): رصيد العميل المختار من Balances.of لحظتها — مفيش رصيد
     مكتوب فى الصفحة (data-debt) يتقرى بأدوات المطوّر، ومفيش رقم قديم لو
     حد حصّل من شاشة تانية. */
  _custBal: () => {
    const id = parseInt(document.getElementById('pos_cust')?.value) || 0;
    return id > 0 && typeof Balances !== 'undefined' ? Balances.of(id) : 0;
  },

  calc: () => {
    if (SalesModule._edit) return SalesModule._calcEdit();   // ✏️ V19.6: شاشة تعديل فاتورة
    const invTot = Bundles.total(SalesModule.cart);
    const sel = document.getElementById('pos_cust');
    const oldDebt = SalesModule._custBal();   // 🔒 V19.9 (P2-3): من المصدر لحظتها — مش من الصفحة
    const grand = invTot + oldDebt;
    /* 💰 V19.5: المدفوع حسب الاختيار — "المبلغ كله" بيتابع الفاتورة لوحده، و"آجل" = صفر */
    const v5 = SalesModule._v5();
    const custId0 = parseInt(sel?.value) || 0;
    if (v5) {
      if (!custId0 && SalesModule._payMode !== 'full') SalesModule._payMode = 'full';
      const pe = document.getElementById('pos_paid');
      if (pe && !SalesModule._splitMode) {
        const r2 = (x) => Math.round(Math.max(0, x) * 100) / 100;
        if (SalesModule._payMode === 'full') pe.value = r2(SalesModule._payOld && oldDebt > 0 ? grand : invTot);
        else if (SalesModule._payMode === 'later') pe.value = 0;
      }
    }
    const paid = parseFloat(document.getElementById('pos_paid')?.value || 0);
    const rem = Math.max(0, grand - paid);
    const e = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = UI.cur(v); };
    // 🔒 حساب محجوب: الكاشير بيشوف الفاتورة بس
    const hid = sel?.options[sel.selectedIndex]?.getAttribute('data-hide') === '1';
    e('pos_inv_tot', invTot);
    if (hid) {
      const h = (id, t) => { const el = document.getElementById(id); if (el) el.innerText = t; };
      h('pos_old_debt', '🔒'); h('pos_grand_tot', UI.cur(invTot) + ' + 🔒'); e('pos_rem', Math.max(0, invTot - paid));
    } else { e('pos_old_debt', oldDebt); e('pos_grand_tot', grand); e('pos_rem', rem); }
    // ⏳ ميعاد السداد بيظهر بس لو فى باقى وعميل مسجّل
    const row = document.getElementById('pos_due_row');
    const custId = parseInt(sel?.value) || 0;
    if (v5) SalesModule._paintPay({ mode: SalesModule._payMode, custId, inv: invTot, oldDebt, paid, hid, invRem: Math.max(0, invTot - paid) });
    else if (row) row.style.display = (rem > 0.01 && custId > 0 && invTot > 0) ? '' : 'none';
    SalesModule._feeHint();
    SalesModule._paintCustSum();
    const nn = document.getElementById('pos_items_n'); if (nn) nn.textContent = SalesModule._rowsN();
  },

  /* 💸 V10: رسوم المحفظة — العميل يحوّل كام؟ أو هيتخصم منك كام وانت بتسحب؟ */
  _feeHint: () => {
    const box = document.getElementById('pos_fee_hint'); if (!box || typeof PayMethods === 'undefined') return;
    const m = SalesModule._splitMode ? null : (document.getElementById('pos_pay_method')?.value || SalesModule._payMethod);
    const paid = parseFloat(document.getElementById('pos_paid')?.value) || 0;
    const f = m ? PayMethods.feeCfg(m) : null;
    if (!f || paid <= 0 || SalesModule.cart.some(c => c.service === 'fee')) { box.style.display = 'none'; return; }
    const name = PayMethods.shortName(m);
    if (f.payer === 'customer') {
      const gross = PayMethods.grossFor(m, paid), fee = Math.round((gross - paid) * 100) / 100;
      if (fee <= 0) { box.style.display = 'none'; return; }
      box.innerHTML = `📲 الرسوم على العميل: خليه يحوّل <b>${Explain.money(gross)}</b> على ${UI.esc(name)} (فيها رسوم ${Explain.money(fee)})
        <button type="button" class="btn btn-sm" style="background:#f59e0b;color:#fff;border:none;margin-inline-start:6px;padding:2px 8px;" onclick="SalesModule.addFeeLine('${m}',${fee})">➕ ضيف الرسوم على الفاتورة</button>`;
    } else {
      const fee = PayMethods.feeFor(m, paid);
      box.innerHTML = `💸 لما تسحب الـ ${Explain.money(paid)} من ${UI.esc(name)} هيتخصم حوالى <b>${Explain.money(fee)}</b> رسوم (على المعرض)`;
    }
    box.style.display = '';
  },
  addFeeLine: (m, fee) => {
    if (SalesModule.cart.some(c => c.service === 'fee')) return;
    const paidEl = document.getElementById('pos_paid');
    SalesModule.cart.push({ id: 0, service: 'fee', name: `رسوم تحويل ${PayMethods.shortName(m)}`, qty: 1, sellPrice: fee, buyPrice: 0, unit: '', unitKey: 'base', factor: 1 });
    const keepPaid = paidEl ? (parseFloat(paidEl.value) || 0) + fee : 0;
    SalesModule.renderPOS();
    const p2 = document.getElementById('pos_paid'); if (p2) p2.value = Math.round(keepPaid * 100) / 100;
    SalesModule.calc();
    UI.toast(`✅ اتضافت رسوم ${Explain.money(fee)} على الفاتورة`, 'success');
  },

  openQuickAdd: () => {
    document.getElementById('qc_type').innerHTML = Core.catOptions('');
    const tw = document.getElementById('qc_type_wrap'); if (tw) tw.style.display = Core.custCats().length ? '' : 'none';
    document.getElementById('qc_name').value = ''; document.getElementById('qc_phone').value = ''; document.getElementById('qc_debt').value = '0';
    const dt = document.getElementById('qc_debt_type'); if (dt) dt.value = 'owes';
    document.getElementById('quickCustomerModal').classList.remove('hidden');
  },

  saveQuickCustomer: () => {
    const n = _Sanitizer.name(document.getElementById('qc_name')?.value || '');
    const p = _Sanitizer.phone(document.getElementById('qc_phone')?.value || '');
    const t = document.getElementById('qc_type')?.value || '';
    const d0 = Math.abs(parseFloat(document.getElementById('qc_debt')?.value) || 0);
    const d = (document.getElementById('qc_debt_type')?.value === 'owed') ? -d0 : d0;
    if (!n) return UI.toast('❌ الاسم مطلوب', 'error');
    const S = Core.get();
    const nc = { id: S.nextIds.cust++, name: n, phone: p, address: '', type: t, debt: d, supplierDebt: 0, transactions: [], createdAt: new Date().toISOString() };
    S.customers.push(nc);
    if (typeof ContactLedger !== 'undefined') ContactLedger.ensureMigrated(nc.id);   // 💼 الرصيد الافتتاحى فى الكشف
    Core.save();
    document.getElementById('quickCustomerModal').classList.add('hidden');
    SalesModule.render();
    setTimeout(() => { const sel = document.getElementById('pos_cust'); if (sel) { sel.value = String(nc.id); SalesModule.selCust = nc.id; SalesModule.calc(); } }, 100);
    UI.toast(`✅ تم إضافة ${n}`, 'success');
    if (typeof WaEvents !== 'undefined' && nc.phone) setTimeout(() => WaEvents.fire('welcome', { customer: nc }), 700);
  },

  _dueDate: '',

  _grand: () => {
    const invTot = Bundles.total(SalesModule.cart);
    const sel = document.getElementById('pos_cust');
    const oldDebt = SalesModule._custBal();   // 🔒 V19.9 (P2-3): من المصدر لحظتها — مش من الصفحة
    return invTot + oldDebt;
  },

  /* ============================================================
     ⏳ فحص الآجل قبل الحفظ
     • العميل النقدى لازم يدفع الفاتورة كاملة (مالوش حساب يتضاف عليه)
     • الآجل محتاج صلاحية "البيع الآجل" — وإلا كود المدير
     • فوق "أقصى آجل" للعميل ← كود المدير
     ============================================================ */
  _creditChecks: async () => {
    const S = Core.get();
    const custId = parseInt(document.getElementById('pos_cust')?.value) || 0;
    const invTot = Bundles.total(SalesModule.cart);
    let paid = Math.max(0, parseFloat(document.getElementById('pos_paid')?.value) || 0);
    if (SalesModule._splitMode) paid = SalesModule.collectPayLines(0).reduce((a, l) => a + l.amount, 0);
    const grand = SalesModule._grand();
    const remaining = grand - paid;
    if (remaining <= 0.01) return true;
    if (!custId) {
      if (paid + 0.01 < invTot) { UI.toast('💵 العميل النقدى لازم يدفع الفاتورة كاملة — للآجل اختار عميل مسجّل', 'error'); return false; }
      return true;
    }
    const c = S.customers.find(x => x.id === custId);
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('sellCredit') &&
        !(await Auth.gate(`بيع آجل لـ ${c ? c.name : 'عميل'} (${UI.cur(remaining)})`))) return false;
    if (c && c.creditLimit > 0 && remaining > c.creditLimit + 0.01 &&
        !(await Auth.gate(`آجل ${UI.cur(remaining)} لـ ${c.name} — فوق الحد المسموح (${UI.cur(c.creditLimit)})`))) return false;
    return true;
  },

  checkout: async (withPrint) => {
    if (SalesModule._edit) return SalesModule.saveInvoiceEdit();   // ✏️ V19.6: فى شاشة التعديل الحفظ = حفظ التعديل
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return false;   // 🛡️ V19.9 (P0-1): الحفظ واقف
    try {
      if (SalesModule._editIdx >= 0) return UI.toast('✏️ احفظ تعديل الصنف الأول (✔️) أو رجّعه (↩️)', 'error');
      SalesModule.calc();
      // 🟢 V10: الكاشير مايبيعش من غير وردية مفتوحة
      if (SalesModule.cart.length && typeof Shifts !== 'undefined' && !(await Shifts.ensureOpen())) return false;
      if (SalesModule.cart.length && !(await SalesModule._creditChecks())) return false;
      // ☁️ V20: خصم كبير والنت فاصل ← كود المدير (لو صاحب المعرض محدّد كده)
      if (SalesModule.cart.length && typeof CloudGuard !== 'undefined' && typeof CloudEvents !== 'undefined') {
        const pct = CloudEvents._discountPct(Core.get(), { items: SalesModule.cart });
        if (pct > 0 && !(await CloudGuard.need('discount', `خصم ${pct}% فى الفاتورة`, { pct }))) return false;
      }
      return SalesModule._checkoutInner(withPrint);
    } catch (err) {
      // 🩺 الزرار الميت أسوأ من رسالة خطأ — الكاشير لازم يعرف إن فيه مشكلة
      console.error('[Checkout] error:', err);
      UI.toast('⚠️ تعذّر إتمام البيع: ' + (err && err.message ? err.message : err), 'error');
      return false;
    }
  },

  /* 🧾 V20.2: تسجيل البيع — مكان واحد بس (شاشة البيع + طلبات الموبايل)
     opts: { custId, cart, paid, payLines, dueDate, by, source, note, allowShort }
     بيرجّع { ok, invId, change, short } أو { ok:false, msg } — ومابيلمسش الشاشة */
  commitSale: (opts) => {
    const S = Core.get();
    const custId = parseInt(opts.custId) || 0;
    const cart = opts.cart || [];
    if (!cart.length) return { ok: false, msg: '❌ الفاتورة فارغة!' };
    let paid = Math.max(0, parseFloat(opts.paid) || 0);
    const payLines = (opts.payLines || []).map(l => ({ ...l }));
    const invTot = Bundles.total(cart);   // 🎁 V20.6: مجموع سطور الباكج = سعره بالقرش
    const oldDebt = custId > 0 && typeof Balances !== 'undefined' ? Balances.of(custId) : 0;   // 🔒 V19.9 (P2-3): من المصدر لحظتها
    const grand = invTot + oldDebt;

    /* 🪙 V19.9.2: العميل النقدى دفع أكتر من الفاتورة ← الزيادة فكة ترجعله.
       قبل كده الزيادة كانت بتدخل الخزنة ومحدش شايلها (مالوش حساب تتحوّل له).
       دلوقتى بندخّل قيمة الفاتورة بس، والفكة بتتخصم من سطر الكاش. لو الدفع كله
       محافظ (مفيش كاش يطلع منه فكة) بنرفض ونطلب يظبط المبالغ. */
    let change = 0;
    if (custId <= 0 && paid > invTot + 0.009) {
      change = Math.round((paid - invTot) * 100) / 100;
      const cashLines = payLines.filter(l => l.methodId === 'cash');
      const cashSum = cashLines.reduce((a, l) => a + l.amount, 0);
      if (cashSum + 0.009 < change) {
        return { ok: false, msg: `⛔ العميل النقدى دافع ${Explain.money(paid)} والفاتورة ${Explain.money(invTot)} — الزيادة ${Explain.money(change)} مالهاش كاش ترجع منه فكة. ظبط المبالغ.` };
      }
      let left = change;
      cashLines.forEach(l => { const d = Math.min(l.amount, left); l.amount = Math.round((l.amount - d) * 100) / 100; left = Math.round((left - d) * 100) / 100; });
      for (let k = payLines.length - 1; k >= 0; k--) if (payLines[k].amount <= 0.001) payLines.splice(k, 1);
      paid = Math.round(invTot * 100) / 100;
    }

    const remaining = Math.max(0, grand - paid);
    const tNow = new Date().toISOString();

    /* 📦 V19.9 (P1-11): إعادة فحص المخزون لحظة الحفظ — لو حاجة اتباعت من
       شاشة تانية فى النص، البيع بيترفض بدل ما المخزون يتقص على صفر بصمت. */
    const need = {};
    cart.forEach(c => { need[c.id] = (need[c.id] || 0) + c.qty * (c.factor || 1); });
    const short = Object.keys(need).map(id => {
      const db = S.inventory.find(i => i.id === parseInt(id) || i.id === id);
      return db && (db.qty + 1e-9) < need[id] ? `${db.name}: المتاح ${Math.max(0, db.qty)}` : null;
    }).filter(Boolean);
    if (short.length && !opts.allowShort) return { ok: false, msg: '⛔ الكمية مش متاحة — ' + short.join(' • '), short };

    /* 🧱 V19.9 (P0-4): البيع كله يا يتسجّل كامل يا مايتسجلش خالص.
       صورة من كل اللى هيتلمس، ولو أى خطوة فشلت (أو الحفظ فشل) بنرجّع كل حاجة. */
    const snap = Core.snapshot(['inventory', 'invoices', 'returns', 'cashMoves', 'safeBalance', 'methodBalances', 'contactLedger', 'nextIds', 'customers', 'layaways']);
    try {
    const invId = S.nextIds.inv++;

    // 📏 V9: الخصم بالوحدة الأساسية (كرتونة = 20 علبة)
    cart.forEach(c => { const db = S.inventory.find(i => i.id === c.id); if (db) { db.qty = Math.round((db.qty - c.qty * (c.factor || 1)) * 1000) / 1000; } });

    // 👤 نجيب بيانات العميل الأول — لازم تتعرّف قبل أى استخدام ليها
    const custObj = custId > 0 ? S.customers.find(x => x.id === custId) : null;
    const invCustName = custObj ? custObj.name : 'عميل نقدي';

    // كل سطر دفع بيدخل حسابه (كاش/فودافون/إنستا باي...) + حركة في الكشف المركزي
    payLines.forEach(l => {
      PayMethods.credit(l.methodId, l.amount, {
        type: 'تحصيل فاتورة', kind: 'sale-payment', date: tNow,
        description: `فاتورة بيع #${invId} — ${invCustName} — ${PayMethods.shortName(l.methodId)}`,
        extra: { refType: 'invoice', refId: invId, customerId: custId, customerName: invCustName }
      });
    });
    // ⏳ ميعاد السداد (لو فى باقى على عميل مسجّل)
    const dueDate = (remaining > 0.01 && custId > 0 && (Math.max(0, invTot - paid) > 0.01) && opts.dueDate) ? opts.dueDate : null;
    S.invoices.push({ id: invId, customerId: custId, customerName: custObj ? custObj.name : 'عميل نقدي', items: [...cart], total: invTot, oldDebt, paid, payments: payLines, remainingDebt: remaining, date: tNow,
                      by: opts.by || ((typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : ''),
                      ...(opts.source ? { source: opts.source } : {}), ...(opts.note ? { note: opts.note } : {}),
                      ...(dueDate ? { dueDate, due: { status: 'open', count: 0 } } : {}),
                      ...(change > 0 ? { change } : {}) });   // 🪙 V19.9.2: الفكة اللى رجعت للعميل النقدى

    if (custId > 0 && custObj) {
      /* 🩹 V9: لازم نهاجر الرصيد القديم *قبل* ما نغيّر c.debt — وإلا أول فاتورة
         آجل لعميل جديد كانت بتتحسب مرتين (مرة "رصيد افتتاحى" ومرة الفاتورة) */
      if (typeof ContactLedger !== 'undefined') ContactLedger.ensureMigrated(custId);
      custObj.debt = remaining;
      custObj.transactions.push({ type: 'فاتورة بيع', id: invId, total: invTot, paid, remainingDebt: remaining, date: tNow });

      // 🔗 تسجيل البيع في الدفتر الموحّد (عشان الكشف الموحّد يعرض الفواتير)
      if (typeof ContactLedger !== 'undefined') {
        ContactLedger.ensureMigrated(custId);
        // الفاتورة: على العميل لينا (debit)
        ContactLedger.addEntry({ contactId: custId, type: 'sale', description: `فاتورة بيع #${invId}`, debit: invTot, credit: 0, refType: 'invoice', refId: invId, category: custObj.type, date: tNow });
        // المدفوع: للعميل عندنا (credit)
        if (paid > 0) {
          ContactLedger.addEntry({ contactId: custId, type: 'payment', description: `دفعة على فاتورة #${invId}`, debit: 0, credit: paid, refType: 'invoice', refId: invId, category: custObj.type, date: tNow });
        }
      }
    }

    Core.log('بيع', `${opts.source === 'tablet' ? '📲 ' : opts.source ? '📱 ' : ''}فاتورة #${invId} — ${invCustName} بقيمة ${UI.cur(invTot)} - مدفوع: ${UI.cur(paid)}${payLines.length ? ' (' + PayMethods.describePayments(payLines) + ')' : ''}`);
    if (typeof SalesModule._testFailAfter === 'function') SalesModule._testFailAfter();   // 🧪 للاختبار بس
    if (Core.flush() === false) throw new Error('البرنامج مش قادر يحفظ — المساحة امتلت');
    SalesModule._lastInvId = invId;
    SalesModule._lastChange = change;
    return { ok: true, invId, change, short };
    } catch (err) {
      Core.restore(snap);
      console.error('[Checkout] rolled back:', err);
      return { ok: false, msg: '⚠️ الفاتورة ماتسجّلتش ورجّعنا كل حاجة زى ما كانت: ' + (err && err.message ? err.message : err) };
    }
  },

  _checkoutInner: (withPrint) => {
    if (SalesModule.cart.length === 0) return UI.toast('❌ الفاتورة فارغة!', 'error');
    const S = Core.get();
    const custId = parseInt(document.getElementById('pos_cust')?.value) || 0;
    let paid = Math.max(0, parseFloat(document.getElementById('pos_paid')?.value) || 0);
    // 💳 دفعات الفاتورة (طريقة واحدة أو Split على أكثر من طريقة)
    const payLines = SalesModule.collectPayLines(paid);
    if (SalesModule._splitMode) paid = Math.round(payLines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
    const r = SalesModule.commitSale({ custId, cart: SalesModule.cart, paid, payLines, dueDate: SalesModule._dueDate });
    if (!r.ok) { UI.toast(r.msg, 'error'); return false; }
    const invId = SalesModule._lastInvId;

    const invCopy = S.invoices[S.invoices.length - 1];
    const dueDate = invCopy && invCopy.dueDate;

    SalesModule.cart = []; SalesModule.selCust = 0;
    SalesModule._splitMode = false;
    SalesModule._dueDate = '';
    SalesModule._payMode = 'full'; SalesModule._payOld = false; SalesModule._editIdx = -1;
    SalesModule.render();
    UI.toast(`✅ تمت الفاتورة #${invId}${dueDate ? ' — ⏳ آجل لحد ' + Explain.date(dueDate) : ''}${SalesModule._lastChange > 0 ? ' — 🪙 رجّع للعميل فكة ' + Explain.money(SalesModule._lastChange) : ''}`, 'success');

    if (withPrint) setTimeout(() => SalesModule.showInvoicePreview(invId), 200);
    /* 📲 V9: الفاتورة للعميل حسب إعداد "فاتورة بيع":
       تلقائى ← تتبعت لوحدها • من عندى ← المعاينة • متوقف ← لأ */
    setTimeout(() => {
      if (typeof WaEvents !== 'undefined') WaEvents.fire('saleInvoice', { invoice: invCopy });
      else if (!withPrint) UI.waMenu(custId || 0, { invoice: invCopy });
    }, withPrint ? 900 : 400);
  },

  showInvoicePreview: (invId) => {
    const S = Core.get();
    const inv = InvoiceBook.view(S.invoices.find(v => v.id === invId));   // ✏️ V19.6: بعد التعديل
    if (!inv) return;
    const esc = _Sanitizer.esc;
    let rows = '';
    Bundles.view(inv.items).forEach((it, i) => {
      rows += `<tr><td style="padding:6px;border:1px solid #ddd;text-align:center;">${i+1}</td><td style="padding:6px;border:1px solid #ddd;">${esc(it.name)}${Bundles.subHTML(it)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;">${UI.qty(it.qty)}${it.unit ? ' ' + UI.esc(it.unit) : ''}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;">${UI.cur(it.sellPrice)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;font-weight:700;">${UI.cur(it.qty*it.sellPrice)}</td></tr>`;
    });
    const old = document.getElementById('invoicePreviewModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'invoicePreviewModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `<div class="login-card" style="max-width:640px;text-align:right;max-height:92vh;overflow-y:auto;"><div style="text-align:center;border-bottom:3px solid #FF6B35;padding-bottom:12px;margin-bottom:14px;"><div style="font-size:24px;font-weight:900;color:#FF6B35;">${esc(S.settings.showroomName)}</div><div style="font-size:18px;font-weight:900;margin-top:8px;padding:6px;border-radius:6px;background:#FFF3E0;">🧾 فاتورة #${inv.id}</div></div><div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:12px;"><div><strong>العميل:</strong> ${esc(inv.customerName)}</div><div><strong>التاريخ:</strong> ${UI.dateTime(inv.date)}</div></div><table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;"><thead><tr style="background:#FF6B35;color:white;"><th style="padding:8px;">#</th><th style="padding:8px;">الصنف</th><th style="padding:8px;">الكمية</th><th style="padding:8px;">السعر</th><th style="padding:8px;">الإجمالي</th></tr></thead><tbody>${rows}</tbody></table><div style="background:#f9fafb;padding:12px;border-radius:8px;margin-bottom:16px;"><div style="display:flex;justify-content:space-between;padding:3px 0;"><span>الإجمالي:</span><strong>${UI.cur(inv.total)}</strong></div>${(inv.oldDebt||0)>0?`<div style="display:flex;justify-content:space-between;padding:3px 0;color:#dc2626;"><span>دين سابق:</span><strong>${UI.cur(inv.oldDebt)}</strong></div>`:''}<div style="display:flex;justify-content:space-between;padding:3px 0;color:#16a34a;"><span>المدفوع:</span><strong>${UI.cur(inv.paid)}</strong></div>${(inv.payments && inv.payments.length) ? `<div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px;color:#475569;"><span>💳 طريقة الدفع:</span><strong>${PayMethods.describePayments(inv.payments)}</strong></div>` : ''}<div style="display:flex;justify-content:space-between;padding:8px 0;border-top:2px solid #FF6B35;margin-top:6px;font-size:16px;font-weight:900;color:#dc2626;"><span>باقى الفاتورة دى:</span><strong>${UI.cur(InvoiceBook.remaining(inv.id))}</strong></div>${inv.customerId > 0 ? `<div style="display:flex;justify-content:space-between;padding:3px 0;font-size:13px;color:#475569;"><span>رصيد الحساب كله:</span><strong>${(() => { const b = Balances.of(inv.customerId); return b > 0.01 ? 'متبقى عليه ' + UI.cur(b) : b < -0.01 ? 'له عندنا ' + UI.cur(-b) : 'خالص'; })()}</strong></div>` : ''}</div><button id="preview_print_btn" class="btn btn-primary w-full mb-2">🖨️ طباعة</button><button id="preview_pdf_btn" class="btn btn-secondary w-full mb-2" onclick="InvoiceSend.pdf(${inv.id})">💾 احفظها على الجهاز (PDF)</button><div><div id="preview_wa_btn">${SendKit.btns({ fn: 'SalesModule.waInvoice', args: inv.id, doc: 'invoice', cid: inv.customerId, label: '📲 ابعت الفاتورة للعميل على الواتساب:' })}</div><button id="preview_close_btn" class="btn btn-secondary w-full">إغلاق</button></div></div>`;
    document.body.appendChild(modal);
    document.getElementById('preview_print_btn').onclick = () => Print.invoice(Core.get().invoices.find(v=>v.id===invId));
    document.getElementById('preview_close_btn').onclick = () => modal.remove();
  },

  /* ============================================================
     📲 waInvoice — إرسال الفاتورة للعميل (نقطة واحدة لكل الشاشات)
     ============================================================ */
  waInvoice: (invId, format) => {
    return InvoiceSend.send(invId, format);   // 📨 V20.6: رسالة نصية أو PDF — كل الشاشات بتعدّى من هنا
  },

  /* ============================================================
     📲 waReturn — إيصال المرتجع (نقطة واحدة لكل الزراير)
     القالب من الإعدادات • مرتجع التبديل ← رسالة التبديل
     ============================================================ */
  waReturn: (retId, format) => {
    const S = Core.get();
    const r = (S.returns || []).find(x => x.id === retId);
    if (!r) return UI.toast('المرتجع مش موجود', 'error');
    const cust = r.customerId ? S.customers.find(c => c.id === r.customerId) : null;
    // 🔒 موظف مايشوفش حساب العميل ده ← الإيصال بيطلع من غير الرصيد
    const hideBalance = !!(cust && typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(cust));
    const x = r.exchangeId && typeof Exchange !== 'undefined' ? Exchange.all().find(e => e.id === r.exchangeId) : null;
    const text = x ? ExchangeTemplate.render(x, null, { hideBalance }) : ReturnTemplate.render(r, null, { hideBalance });
    const name = r.customerName || (cust ? cust.name : 'عميل');
    return SendKit.send({ doc: { kind: x ? 'exchange' : 'return', id: x ? x.id : r.id }, text, phone: (cust && cust.phone) || '', name, customerId: r.customerId || null, format,
      label: `${x ? `تبديل #${x.id}` : `مرتجع #${r.id}`} — ${name}`, refType: x ? 'exchange' : 'return', refId: x ? x.id : r.id });
  },

  _offerWhatsApp: (invObj, cust) => {
    if (!cust || !cust.phone) return;
    const itemsTxt = Bundles.view(invObj.items).map(c=>`• ${Bundles.label(c)} ×${UI.qty(c.qty)} = ${UI.cur(c.qty*c.sellPrice)}`).join('\n');
    const S = Core.get();
    const tpl = S.settings.messages?.salesInvoiceReceipt || `عزيزي {{name}}،\nفاتورة #{{invoiceId}}\n{{items}}\nالإجمالي: {{total}}\nالمدفوع: {{paid}}\nالمتبقي: {{remaining}}`;
    const msg = UI.fillTemplate(tpl, { name:cust.name, invoiceId:invObj.id, items:itemsTxt, total:UI.cur(invObj.total), paid:UI.cur(invObj.paid), remaining:UI.cur(InvoiceBook.remaining(invObj.id)), showroom:S.settings.showroomName });
    UI.whatsappPreview(cust.phone, msg, cust.name);
  },

  /* ============ حجز المنتجات (Layaway) ============ */
  /* ============================================================
     🔍 بحث الفواتير
     ============================================================
     بتدوّر برقم الفاتورة أو باسم العميل. لو اسم، بيطلعلك كل
     فواتيره من الأحدث للأقدم — ومن أى فاتورة تدوس "مرتجع"
     فيوديك على شاشة الإرجاع وهى محمّلة عليها.
     ============================================================ */
  _findQ: '',
  _findTimer: null,

  renderFind: () => {
    document.getElementById('sales-body').innerHTML = `
      <div class="card">
        <h3 class="card-title">🔍 بحث الفواتير</h3>
        <p style="font-size:12.5px;color:var(--text-secondary);margin:0 0 10px;">
          اكتب <strong>رقم الفاتورة</strong> أو <strong>اسم العميل</strong> أو <strong>رقم موبايله</strong>.
        </p>
        <input type="text" id="find_q" class="form-input" autocomplete="off"
               placeholder="مثال: 54  أو  محمود ناصف  أو  01012345678"
               value="${UI.esc(SalesModule._findQ)}"
               style="font-size:15px;font-weight:700;color:var(--text-primary);"
               oninput="SalesModule.findSearch(this.value)">
        <div id="find_summary" style="font-size:12px;color:var(--text-secondary);margin-top:8px;"></div>
      </div>
      <div id="find_results"></div>`;
    setTimeout(() => {
      // ✍️ إكمال اسم العميل جوه الخانة (النتايج تحتها هى الاقتراحات)
      if (typeof SmartSearch !== 'undefined') {
        SmartSearch.attachById('find_q', { dropdown: false, items: SmartSearch.cached(() => SmartSearch.sources.customers()) });
      }
      document.getElementById('find_q')?.focus();
      SalesModule.findRender();
    }, 30);
  },

  findSearch: (v) => {
    SalesModule._findQ = v;
    clearTimeout(SalesModule._findTimer);
    SalesModule._findTimer = setTimeout(() => SalesModule.findRender(), 160);
  },

  /* توحيد النص عشان «احمد» تلاقى «أحمد» */
  _fnorm: (t) => String(t || '').toLowerCase()
    .replace(/[أإآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ''),

  findRender: () => {
    const S = Core.get();
    const box = document.getElementById('find_results');
    const sum = document.getElementById('find_summary');
    if (!box) return;

    const raw = (SalesModule._findQ || '').trim();
    if (!raw) {
      // من غير بحث: آخر 25 فاتورة
      SalesModule._findPaint((S.invoices || []).slice().sort((a, b) => b.id - a.id).slice(0, 25),
        'آخر 25 فاتورة — اكتب للبحث');
      return;
    }

    const nq = SalesModule._fnorm(raw);
    const asNum = parseInt(raw, 10);

    let list = (S.invoices || []).filter(v => {
      if (!isNaN(asNum) && String(v.id) === String(asNum)) return true;
      const name = v.customerName || (S.customers.find(c => c.id === v.customerId)?.name) || '';
      // 🔍 بحث ذكى: الإملاء العربى + أى ترتيب للكلمات ("ناصف محمود")
      if (typeof SmartSearch !== 'undefined' ? SmartSearch.matches(raw, [name]) : (nq && SalesModule._fnorm(name).includes(nq))) return true;
      const cust = S.customers.find(c => c.id === v.customerId);
      if (cust && cust.phone && String(cust.phone).includes(raw)) return true;
      return false;
    }).sort((a, b) => b.id - a.id);   // ⬇️ تنازلى: الأحدث أولاً

    const total = list.reduce((a, v) => a + (v.total || 0), 0);
    const label = list.length
      ? `${list.length} فاتورة — إجمالي ${UI.cur(total)}`
      : 'مفيش نتائج';
    SalesModule._findPaint(list.slice(0, 80), label);
  },

  _findPaint: (list, label) => {
    const S = Core.get();
    const box = document.getElementById('find_results');
    const sum = document.getElementById('find_summary');
    if (sum) sum.textContent = label || '';
    if (!box) return;

    if (!list.length) {
      box.innerHTML = `<div class="card text-center" style="padding:30px;color:var(--text-secondary);">
        مفيش فواتير مطابقة</div>`;
      return;
    }

    box.innerHTML = `<div class="card"><div class="table-wrapper">
      <table style="width:100%;table-layout:fixed;font-size:12.5px;">
        <colgroup>
          <col style="width:62px;"><col style="width:auto;"><col style="width:92px;">
          <col style="width:88px;"><col style="width:88px;"><col style="width:104px;">
          <col style="width:300px;">
        </colgroup>
        <thead><tr>
          <th style="text-align:center;">الفاتورة</th>
          <th style="text-align:right;">العميل</th>
          <th style="text-align:center;">الإجمالي</th>
          <th style="text-align:center;">المدفوع</th>
          <th style="text-align:center;">المتبقي</th>
          <th style="text-align:center;">التاريخ</th>
          <th style="text-align:center;">إجراء</th>
        </tr></thead>
        <tbody>${list.map(v0 => {
          const v = InvoiceBook.view(v0);   // ✏️ V19.6: الفاتورة بعد التعديل
          // مرتجعات سابقة على نفس الفاتورة
          const rets = (S.returns || []).filter(r => r.invoiceId === v.id);
          const retTotal = rets.reduce((a, r) => a + (r.amount || 0), 0);
          const rem = v.remainingDebt || 0;
          return `
          <tr>
            <td style="text-align:center;font-weight:800;">#${v.id}</td>
            <td style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${UI.esc(v.customerName || 'عميل نقدي')}">
              ${UI.esc(v.customerName || 'عميل نقدي')}
              ${rets.length ? `<br><span style="font-size:10.5px;color:var(--red);">↩️ مرتجع ${rets.length} بـ ${UI.cur(retTotal)}</span>` : ''}
            </td>
            <td style="text-align:center;font-weight:800;color:var(--green);">${UI.cur(v.total)}</td>
            <td style="text-align:center;">${UI.cur(v.paid)}</td>
            <td style="text-align:center;color:${rem > 0.01 ? 'var(--red)' : 'var(--text-secondary)'};">${UI.cur(rem)}</td>
            <td style="text-align:center;font-size:11px;color:var(--text-secondary);">${UI.dateOnly(v.date)}</td>
            <td><div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:center;">
              <button class="btn btn-secondary btn-sm" style="padding:4px 8px;" title="معاينة"
                      onclick="SalesModule.findPreview(${v.id})">👁️</button>
              <button class="btn btn-secondary btn-sm" style="padding:4px 8px;" title="احفظها على الجهاز (PDF)"
                      onclick="InvoiceSend.pdf(${v.id})">💾</button>
              ${SendKit.btns({ fn: 'SalesModule.waInvoice', args: v.id, doc: 'invoice', cid: v.customerId, small: true })}
              ${Auth.hasPerm('returns') ? `
                <button class="btn btn-sm" style="padding:4px 9px;background:#E03131;color:#fff;border:none;font-weight:800;"
                        onclick="SalesModule.findReturn(${v.id})">↩️ مرتجع</button>` : ''}
              ${typeof Exchange !== 'undefined' ? `<button class="btn btn-secondary btn-sm" onclick="Exchange.open(${v.customerId || 0}, ${v.id})">🔄 تبديل</button>` : ''}
              ${typeof InvEditUI !== 'undefined' && InvEditUI.can() && !v.exchangeId ? `<button class="btn btn-secondary btn-sm" title="تعديل الفاتورة (بالكود)" onclick="InvEditUI.open(${v.id})">✏️ تعديل</button>` : ''}
            </div></td>
          </tr>`;
        }).join('')}</tbody>
      </table></div></div>`;
  },

  findPreview: (invId) => {
    if (!Core.get().invoices.some(v => v.id === invId)) return UI.toast('الفاتورة مش موجودة', 'error');
    SalesModule.showInvoicePreview(invId);   // نفس معاينة الفاتورة بعد البيع
  },

  /* ↩️ ينقلك لشاشة الإرجاع والفاتورة محمّلة وجاهزة للتعليم */
  findReturn: (invId) => {
    const inv = Core.get().invoices.find(v => v.id === invId);
    if (!inv) return UI.toast('الفاتورة مش موجودة', 'error');

    SalesModule._retMode = 'invoice';
    SalesModule._retInvoice = InvoiceBook.view(inv);   // ✏️ V19.6: الفاتورة بعد التعديل
    SalesModule._retCart = [];
    SalesModule._retCustId = inv.customerId || 0;
    SalesModule._retInvoiceId = inv.id;

    SalesModule.switchTab('returns');
    // نفتح شاشة الإرجاع الكاملة على طول
    setTimeout(() => SalesModule.retOpenPicker(), 220);
  },

  renderReservations: () => {
    const S = Core.get();
    // 📦 V10: كل الأصناف — حتى اللى مش موجودة (بتتحجز لما توصل)
    let prodOpts = '<option value="">- اختر المنتج -</option>';
    S.inventory.forEach(i => prodOpts += `<option value="${i.id}" data-price="${i.sellPrice || 0}">${UI.esc(i.name)} [${i.qty > 0 ? UI.esc(Units.fmtQty(i)) : '⏳ مش موجود — هيتحجز لما يوصل'}]</option>`);
    let custOpts = '<option value="0">صاحب العمل</option>';
    S.customers.forEach(c => custOpts += `<option value="${c.id}">${UI.esc(c.name)}</option>`);
    const active = S.layaways.filter(l => l.status === 'active' || l.status === 'waiting');
    
    let rows = '';
    active.forEach(l => {
      rows += `<tr>
        <td>#${l.id}</td><td><strong>${UI.esc(l.productName)}</strong>${l.status === 'waiting' ? ' <span class="badge" style="background:#fef3c7;color:#92400e;">⏳ مستنى البضاعة</span>' : l.arrivedAt ? ' <span class="badge" style="background:#dcfce7;color:#166534;">📦 وصل</span>' : ''}</td>
        <td><span class="badge badge-blue">${l.qty}</span></td>
        <td>${l.customerId > 0 ? UI.esc(l.customerName) : '<span class="badge badge-gray">صاحب العمل</span>'}</td>
        <td>${UI.cur(l.unitPrice * l.qty)}</td>
        <td>${l.customerId > 0 ? UI.cur(l.deposit) : '-'}</td>
        <td>${UI.dateTime(l.date)}</td>
        <td class="hide-print">
          ${l.customerId > 0 && l.status === 'active' ? `<button class="btn btn-success btn-sm res-comp-btn" data-id="${l.id}">✅</button>` : ''}
          <button class="btn btn-danger btn-sm res-cancel-btn" data-id="${l.id}">❌</button>
        </td>
      </tr>`;
    });

    document.getElementById('sales-body').innerHTML = `
      <div class="card hide-print" style="padding:10px; margin-bottom:8px;">
        <h3 class="card-title" style="font-size:15px; margin-bottom:6px;">🔒 إنشاء حجز جديد</h3>
        <div class="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
          <div><label class="form-label" style="font-size:10px;">المنتج</label><select id="res_prod" class="form-select form-input-sm" style="font-size:12px;">${prodOpts}</select></div>
          <div><label class="form-label" style="font-size:10px;">الكمية</label><input type="number" id="res_qty" class="form-input form-input-sm" min="0.001" step="${SalesModule._qtyStep()}" value="1" style="font-size:12px;"></div>
          <div><label class="form-label" style="font-size:10px;">السعر</label><input type="number" id="res_price" class="form-input form-input-sm" min="0" value="0" style="font-size:12px;"></div>
          <div><label class="form-label" style="font-size:10px;">العميل</label><select id="res_cust" class="form-select form-input-sm" style="font-size:12px;">${custOpts}</select></div>
        </div>
        <div id="res_deposit_wrap" class="hidden mt-2 flex gap-2 items-end" style="flex-wrap:wrap;">
          <div>
            <label class="form-label" style="font-size:10px;">💰 العربون</label>
            <input type="number" id="res_deposit" class="form-input form-input-sm" min="0" value="0" style="font-size:12px; width:150px;">
          </div>
          <div>
            <label class="form-label" style="font-size:10px;">💳 طريقة الدفع</label>
            <select id="res_pay_method" class="form-select form-input-sm" style="font-size:12px;">${(typeof PayMethods !== 'undefined') ? PayMethods.optionsHTML('cash') : ''}</select>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
          <button id="res_submit_btn" class="btn btn-primary btn-sm">🔒 تأكيد الحجز</button>
          ${Auth.hasPerm('manageInventory') ? `<button class="btn btn-secondary btn-sm" onclick="ItemForm.open(null,{onSaved:()=>SalesModule.renderReservations()})" title="العميل عاوز حاجة مش عندك خالص؟ سجّلها برصيد صفر واحجزها">➕ صنف مش متسجّل</button>` : ''}
          <span style="font-size:11.5px;color:var(--text-secondary);align-self:center;">⏳ الصنف اللى مش موجود بيتحجز لما يوصل — والعميل بيجيله "📦 وصل" لوحده</span>
        </div>
      </div>

      <div class="card" style="padding:10px;">
        <h3 class="card-title" style="font-size:15px; margin-bottom:6px;">📋 الحجوزات النشطة (${active.length})</h3>
        <div class="table-wrapper" style="max-height: 250px; overflow-y: auto;">
          <table style="font-size:11px;">
            <thead><tr><th>كود</th><th>المنتج</th><th>كم</th><th>لـ</th><th>القيمة</th><th>عربون</th><th>الوقت</th><th></th></tr></thead>
            <tbody>${rows || '<tr><td colspan="8" class="text-center py-4 text-gray-400">لا توجد حجوزات نشطة</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;

    setTimeout(() => {
      document.getElementById('res_prod')?.addEventListener('change', () => SalesModule.resFillPrice());
      document.getElementById('res_cust')?.addEventListener('change', () => SalesModule.resOnCustomerChange());
      document.getElementById('res_submit_btn')?.addEventListener('click', () => SalesModule.reserveSubmit());
      document.querySelectorAll('.res-comp-btn').forEach(b => b.addEventListener('click', function() { SalesModule.resComplete(parseInt(this.dataset.id)); }));
      document.querySelectorAll('.res-cancel-btn').forEach(b => b.addEventListener('click', function() { SalesModule.resCancel(parseInt(this.dataset.id)); }));
      // 🔍 بحث ذكي على المنتج والعميل
      if (typeof Searchable !== 'undefined') {
        Searchable.reattach('res_prod', { placeholder: 'اكتب اسم المنتج...' });
        Searchable.reattach('res_cust', { placeholder: 'اكتب اسم العميل...' });
      }
    }, 10);
  },
  resFillPrice: () => {
    const sel = document.getElementById('res_prod'); if (!sel) return;
    const price = parseFloat(sel.options[sel.selectedIndex]?.getAttribute('data-price') || 0);
    if (document.getElementById('res_price')) document.getElementById('res_price').value = price;
  },
  
  resOnCustomerChange: () => {
    document.getElementById('res_deposit_wrap')?.classList.toggle('hidden', parseInt(document.getElementById('res_cust')?.value) <= 0);
  },

  reserveSubmit: () => {
    const pid = parseInt(document.getElementById('res_prod')?.value);
    const qty = SalesModule._readQty('res_qty');
    const price = parseFloat(document.getElementById('res_price')?.value) || 0;
    const cid = parseInt(document.getElementById('res_cust')?.value);
    if (!pid || qty <= 0) return UI.toast('اختر المنتج والكمية', 'error');
    const S = Core.get();
    const item = S.inventory.find(i => i.id === pid);
    if (!item) return UI.toast('اختر المنتج', 'error');
    // ⏳ V10: مش موجود أو مش كفاية ← "مستنى البضاعة" (لعميل مسجّل بس — عشان نبلّغه)
    const waiting = item.qty + 0.0001 < qty;
    if (waiting && !(cid > 0)) return UI.toast('الصنف مش موجود — اختار العميل عشان نبلّغه أول ما يوصل', 'error');
    const deposit = cid > 0 ? (parseFloat(document.getElementById('res_deposit')?.value) || 0) : 0;
    const depMethod = document.getElementById('res_pay_method')?.value || 'cash';
    const cust = cid > 0 ? S.customers.find(c => c.id === cid) : null;
    const now = new Date().toISOString();
    if (!waiting) item.qty = Units._r(item.qty - qty, 3);
    S.layaways.push({ id: S.nextIds.lay++, productId: pid, productName: item.name, qty, unitPrice: price, customerId: cid, customerName: cust?.name || '', deposit, depositMethod: depMethod, status: waiting ? 'waiting' : 'active', date: now });
    if (deposit > 0) {
      PayMethods.credit(depMethod, deposit, { type: 'عربون حجز', kind: 'deposit', date: now, description: `عربون ${item.name}${cust ? ' — ' + cust.name : ''} — ${PayMethods.shortName(depMethod)}`, extra: { customerId: cid } });
    }
    Core.log('حجز', `${item.name} ×${qty}`);
    Core.save();
    UI.toast(waiting ? '⏳ اتسجّل الطلب — أول ما الصنف يوصل هيتحجز وهنبلّغ العميل' : 'تم الحجز', 'success');
    SalesModule.renderReservations();
    // 📲 تأكيد الحجز للعميل
    if (typeof WaEvents !== 'undefined') setTimeout(() => WaEvents.fire(waiting ? 'layawayWaiting' : 'layawayCreated', { layaway: S.layaways[S.layaways.length - 1] }), 300);
  },

  // ✅ إتمام الحجز — مودال (بديل الـ prompt اللي مش شغّال في Electron) + طريقة دفع
  resComplete: (id) => {
    const S = Core.get();
    const lay = S.layaways.find(l => l.id === id && l.status === 'active');
    if (!lay) return;
    const total = lay.unitPrice * lay.qty;
    const remaining = Math.max(0, total - lay.deposit);
    const old = document.getElementById('resCompleteModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'resCompleteModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:440px;text-align:right;">
        <div style="text-align:center;margin-bottom:12px;">
          <div style="font-size:40px;">✅</div>
          <h3 style="font-size:18px;font-weight:900;margin:4px 0;">إتمام الحجز → بيع</h3>
        </div>
        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin-bottom:12px;font-size:13px;line-height:1.8;">
          📦 <strong>${UI.esc(lay.productName)}</strong> ×${lay.qty}<br>
          الإجمالي: <strong>${UI.cur(total)}</strong> • العربون المدفوع: <strong>${UI.cur(lay.deposit)}</strong><br>
          المتبقي: <strong style="color:var(--red);">${UI.cur(remaining)}</strong>
        </div>
        <div class="login-field">
          <label class="form-label">💰 المبلغ المدفوع الآن</label>
          <input type="number" id="resc_amount" class="form-input" min="0" step="0.01" value="${remaining}"
                 style="text-align:center;font-size:20px;font-weight:900;color:var(--green);"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();SalesModule.resCompleteDo(${id});}">
        </div>
        <div class="login-field">
          <label class="form-label">💳 طريقة التحصيل</label>
          <select id="resc_method" class="form-select">${PayMethods.optionsHTML('cash')}</select>
        </div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('resCompleteModal').remove()">إلغاء</button>
          <button class="btn btn-success" style="flex:1;" onclick="SalesModule.resCompleteDo(${id})">✅ تأكيد البيع</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('resc_amount')?.focus(), 100);
  },

  resCompleteDo: (id) => {
    /* 🧱 V19.9.2: إتمام الحجز زى البيع بالظبط — يا يتسجّل كامل يا مايتسجلش.
       قبل كده لو الحفظ وقع فى النص الحجز ممكن يتعلّم «خلص» والفاتورة مش موجودة. */
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return false;
    const snap = Core.snapshot(['invoices', 'layaways', 'cashMoves', 'safeBalance', 'methodBalances', 'contactLedger', 'nextIds', 'customers', 'inventory']);
    try {
      if (SalesModule._resCompleteCore(id) === false) { Core.restore(snap); return false; }
      if (typeof Core.flush === 'function' && Core.flush() === false) throw new Error('الحفظ على الجهاز فشل');
    } catch (err) {
      Core.restore(snap);
      try { Core.save(); } catch (_) {}
      console.error('[resComplete]', err);
      UI.toast('⚠️ إتمام الحجز ماتسجّلش ورجّعنا كل حاجة زى ما كانت: ' + (err && err.message ? err.message : err), 'error');
      return false;
    }
    document.getElementById('resCompleteModal')?.remove();
    UI.toast('تم تحويل الحجز إلى بيع', 'success');
    SalesModule.renderReservations();
    return true;
  },
  _resCompleteCore: (id) => {
    const S = Core.get();
    const lay = S.layaways.find(l => l.id === id && l.status === 'active');
    if (!lay) return false;
    const total = lay.unitPrice * lay.qty;
    const payNow = Math.max(0, parseFloat(document.getElementById('resc_amount')?.value) || 0);
    const method = document.getElementById('resc_method')?.value || 'cash';
    const now = new Date().toISOString();
    const invId = S.nextIds.inv++;
    const payments = [];
    if (lay.deposit > 0) payments.push({ methodId: lay.depositMethod || 'cash', amount: lay.deposit });
    if (payNow > 0) payments.push({ methodId: method, amount: payNow });
    const itm = S.inventory.find(i => i.id === lay.productId);
    const cRec = S.customers.find(x => x.id === lay.customerId);
    const oldDebt = cRec ? Balances.of(cRec.id) : 0;
    S.invoices.push({ id: invId, customerId: lay.customerId, customerName: lay.customerName || '',
      items: [{ id: lay.productId, name: lay.productName, qty: lay.qty, sellPrice: lay.unitPrice, buyPrice: itm ? (itm.buyPrice || 0) : 0, unit: itm ? Units.baseName(itm) : '', factor: 1 }],
      total, oldDebt, paid: lay.deposit + payNow, payments, remainingDebt: Math.max(0, oldDebt + total - lay.deposit - payNow), date: now, by: Auth.userName ? Auth.userName() : '', fromLayaway: lay.id });
    /* 🩹 V10: إتمام الحجز ماكانش بيتسجّل فى كشف العميل — فلو فضل باقى مكانش بيظهر عليه */
    if (cRec && typeof ContactLedger !== 'undefined') {
      ContactLedger.ensureMigrated(cRec.id);
      ContactLedger.addEntry({ contactId: cRec.id, type: 'sale', description: `فاتورة بيع #${invId} (إتمام حجز)`, debit: total, credit: 0, refType: 'invoice', refId: invId, category: cRec.type, date: now });
      if (lay.deposit + payNow > 0) ContactLedger.addEntry({ contactId: cRec.id, type: 'payment', description: `دفعة على فاتورة #${invId} (عربون${payNow > 0 ? ' + استكمال' : ''})`, debit: 0, credit: lay.deposit + payNow, refType: 'invoice', refId: invId, category: cRec.type, date: now });
    }
    if (payNow > 0) {
      PayMethods.credit(method, payNow, { type: 'استكمال حجز', kind: 'sale-payment', date: now, description: `استكمال حجز ${lay.productName}${lay.customerName ? ' — ' + lay.customerName : ''} — ${PayMethods.shortName(method)}`, extra: { refType: 'invoice', refId: invId, customerId: lay.customerId } });
    }
    const c = S.customers.find(x => x.id === lay.customerId);
    if (c) c.transactions.push({ type: 'إتمام حجز (بيع)', id: invId, total, paid: lay.deposit + payNow, date: now });
    lay.status = 'completed';
    Core.log('إتمام حجز', `${lay.productName} ×${lay.qty} (${PayMethods.shortName(method)})`);
    Core.save();
    return true;
  },

  resCancel: (id) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return false;   // 🛡️ V19.9.2
    const S = Core.get();
    const lay = S.layaways.find(l => l.id === id && (l.status === 'active' || l.status === 'waiting'));
    if (!lay) return;
    const wasWaiting = lay.status === 'waiting';
    if (!UI.confirm(wasWaiting ? 'إلغاء الطلب ده؟' : 'إلغاء هذا الحجز وإرجاع الكمية للمخزن؟')) return;
    const item = S.inventory.find(i => i.id === lay.productId);
    if (item && !wasWaiting) item.qty += lay.qty;
    /* 💰 V19.9.2: العربون المحتجز بقى دخل (بيظهر فى سلّم الربح «عرابين محتجزة»).
       وكمان العميل النقدى اللى دفع عربون بقى بيتسأل عليه (قبل كده كان بيتحجز بصمت). */
    if (lay.deposit > 0) {
      const refund = UI.confirm(`رد العربون (${Explain.money(lay.deposit)}) للعميل؟\n\nموافق = يرجع له • إلغاء = يفضل عندنا ويتحسب دخل`);
      const c = S.customers.find(x => x.id === lay.customerId);
      if (refund) {
        // 🔁 الرد افتراضياً من نفس طريقة الدفع الأصلية
        const rMethod = lay.depositMethod || 'cash';
        if (!PayMethods.canDebit(rMethod, lay.deposit)) {
          const item2 = S.inventory.find(i => i.id === lay.productId);
          if (item2 && !wasWaiting) item2.qty -= lay.qty;   // نرجّع خصم المخزن لأننا هنلغي العملية
          return UI.toast(`رصيد ${PayMethods.shortName(rMethod)} لا يكفي لرد العربون`, 'error');
        }
        PayMethods.debit(rMethod, lay.deposit, { type: 'رد عربون', kind: 'refund', description: `رد عربون ${lay.productName} — ${PayMethods.shortName(rMethod)}` });
        if (c) c.transactions.push({ type: 'رد عربون (إلغاء حجز)', total: 0, paid: -lay.deposit, date: new Date().toISOString() });
      } else {
        lay.forfeited = lay.deposit;   // ← ProfitLedger.forfeitedDeposits
        if (c) c.transactions.push({ type: 'عربون محتجز (إلغاء حجز)', total: 0, paid: 0, date: new Date().toISOString() });
      }
    }
    lay.status = 'cancelled';
    lay.cancelledAt = new Date().toISOString();
    Core.log('إلغاء حجز', `${lay.productName} ×${lay.qty}`);
    Core.save();
    UI.toast('تم إلغاء الحجز', 'success');
    SalesModule.renderReservations();
  },

  /* ============ المرتجعات (Returns) مُصحّحة ============ */

  /* ============================================================
     ↩️ نظام المرتجعات المتطور (حر + بفاتورة) — مربوط بالحسابات
     ============================================================ */
  _retCart: [],          // سلة أصناف المرتجع الحالية
  _retMode: 'free',      // 'free' حر | 'invoice' بفاتورة
  _retInvoice: null,     // الفاتورة المختارة (في وضع بفاتورة)

  /* 🎁 V20.6: صفوف سلة المرتجع — صنف (برقم سطره فى الفاتورة)، أو باكج كامل { bundleKey, qty: كام باكج } */
  _retLocked: (it) => !!(it._fromInv && !it._priceOk && !it._free),
  _retFind: (invId, ln) => SalesModule._retCart.find(x => x._fromInv === invId && x.ln === ln && !x.bundleKey),
  _retSum: () => Math.round(SalesModule._retCart.reduce((a, x) => a + x.qty * x.returnPrice, 0) * 100) / 100,
  /* الفاضل من تمن الباكج بعد اللى اتردّ منه واللى فى السلة (غير الصف ده) */
  _retBundleLeft: (invId, k, except) => {
    const g = InvoiceBook.bundlesOf(invId).find(x => x.k === k); if (!g) return 0;
    const mine = SalesModule._retCart.reduce((a, x) => a + (x !== except && x._fromInv === invId && (x.bundleKey === k || x._k === k) ? x.qty * x.returnPrice : 0), 0);
    return Math.max(0, Math.round((g.value - g.refunded - mine) * 100) / 100);
  },
  /* صف مرتجع لسطر من الفاتورة: السعر المقترح = سعره فيها (أو نصيبه من الباكج، وماينفعش يعدّى الفاضل من تمنه) */
  _retRowOf: (inv, it, left) => {
    const row = { id: it.id, name: it.name, qty: left, returnPrice: it.sellPrice, sellPrice: it.sellPrice, buyPrice: it.buyPrice || 0,
      _fromInv: inv.id, _maxQty: left, unit: it.unit || '', factor: it.factor || 1, ln: it.ln };
    if (Bundles.isLine(it)) {
      const room = SalesModule._retBundleLeft(inv.id, it.bundle.k, null);
      if (left * it.sellPrice > room + 0.005) row.returnPrice = Math.floor(room / left * 100) / 100;
      Object.assign(row, { _k: it.bundle.k, fromBundle: it.bundle.name, _free: Bundles.freePrice(), _sug: row.returnPrice });
    }
    return row;
  },
  /* السطر الصغير تحت صف راجع من باكج: عشان اللى شغال يبقى عارف */
  _retHint: (it) => {
    const k = it.bundleKey || it._k; if (!k) return '';
    const left = SalesModule._retBundleLeft(it._fromInv, k, it);
    return `<div class="bn-sub">${it.bundleKey ? UI.esc(it._parts || '') : `🎁 من ${UI.esc(it.fromBundle)} • نصيبه منه ${UI.cur(it._sug)}`} • يترد لحد <b>${UI.cur(left)}</b></div>`;
  },

  renderReturns: () => {
    const S = Core.get();
    const isFree = SalesModule._retMode === 'free';

    // تبويب النوعين
    const tabs = `
      <div class="flex gap-2 mb-3 hide-print">
        <button class="btn btn-sm ${isFree ? 'btn-primary' : 'btn-secondary'}" onclick="SalesModule.retSetMode('free')">🆓 إرجاع حر (صنف)</button>
        <button class="btn btn-sm ${!isFree ? 'btn-primary' : 'btn-secondary'}" onclick="SalesModule.retSetMode('invoice')">🧾 إرجاع بفاتورة</button>
      </div>`;

    // واجهة الإدخال حسب النوع
    const inputUI = isFree ? SalesModule._retFreeUI(S) : SalesModule._retInvoiceUI(S);

    // سلة المرتجع الحالية
    /* 🐛 الباج اللى كان بيخلّى المؤشر ينط:
       الخانة كانت بتنادى renderReturns() مع كل حرف، ودى بتعيد
       رسم الشاشة كلها — فالخانة نفسها بتتمسح وتتبنى من جديد،
       والمؤشر بيضيع، وأى خانة تانية مفتوحة بتتصفّر.

       ✅ الحل: الكتابة بتحدّث الرقم والإجمالى بس (من غير رسم).
       إعادة الرسم بتحصل لما تسيب الخانة (onchange) — وساعتها
       الكتابة تكون خلصت أصلاً. */
    const cartRows = SalesModule._retCart.map((it, i) => `
      <tr>
        <td style="text-align:right;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${UI.esc(it.name)}">${UI.esc(it.name)}${SalesModule._retHint(it)}</td>
        <td style="text-align:center;">${UI.qty(it.qty)}${it.unit ? ' ' + UI.esc(it.unit) : ''}</td>
        <td style="text-align:center;">
          <input type="number" class="form-input form-input-sm"
                 id="retcart_price_${i}" style="width:92px;font-size:12px;text-align:center;padding:5px 6px;${SalesModule._retLocked(it) ? 'background:var(--bg-elevated);' : ''}"
                 value="${Math.round(it.returnPrice * 100) / 100}" min="0" step="0.01" ${SalesModule._retLocked(it) ? 'readonly title="سعر الترجيع = سعره فى الفاتورة — تغييره محتاج كود المدير"' : ''}
                 oninput="SalesModule.retCartPrice(${i}, this.value)"
                 onfocus="this.select()">${SalesModule._retLocked(it) ? `<button type="button" class="btn btn-secondary btn-sm" style="padding:3px 6px;" onclick="SalesModule.retUnlockPrice(${i})">🔒</button>` : ''}
        </td>
        <td style="text-align:center;font-weight:800;color:#dc2626;" id="retcart_line_${i}">${UI.cur(it.qty * it.returnPrice)}</td>
        <td style="text-align:center;">
          <button class="btn btn-danger btn-sm" style="padding:4px 9px;" onclick="SalesModule.retCartRemove(${i})">🗑️</button>
        </td>
      </tr>`).join('');
    const cartTotal = SalesModule._retCart.reduce((a, it) => a + it.qty * it.returnPrice, 0);

    // سجل المرتجعات
    let logRows = '';
    S.returns.slice().reverse().slice(0, 30).forEach(r => {
      const modeBadge = r.mode === 'debt'
        ? '<span class="badge" style="background:#dbeafe;color:#1e40af;font-size:10px;">💵 خصم من الدين</span>'
        : r.mode === 'exchange' ? '<span class="badge" style="background:#ede9fe;color:#5b21b6;font-size:10px;">🔄 تبديل</span>'
        : `<span class="badge" style="background:#fef3c7;color:#92400e;font-size:10px;">💰 رد ${UI.esc(r.refundMethod === 'external' ? 'خارجى' : PayMethods.shortName(r.refundMethod || 'cash'))}</span>`;
      const itemsTxt = Bundles.view(r.items).map(it => `${UI.esc(it.name)} ×${UI.qty(it.qty)}`).join('، ');
      logRows += `<tr>
        <td><strong>#${r.id}</strong></td>
        <td style="font-size:11px;">${itemsTxt}</td>
        <td>${UI.esc(r.customerName) || '<span class="badge badge-gray">نقدي</span>'}</td>
        <td class="text-red-600 font-bold">${UI.cur(r.amount)}</td>
        <td>${modeBadge}</td>
        <td>${r.invoiceId ? `<span class="badge badge-blue" style="font-size:10px;">فاتورة #${r.invoiceId}</span>` : '<span class="badge badge-gray" style="font-size:10px;">حر</span>'}</td>
        <td style="font-size:10px;">${UI.dateTime(r.date)}</td>
        <td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="SalesModule.retReceipt(${r.id})">🧾 إيصال</button></td>
      </tr>`;
    });

    document.getElementById('sales-body').innerHTML = `
      <div class="card hide-print" style="padding:12px;margin-bottom:8px;">
        <h3 class="card-title" style="font-size:16px;margin-bottom:8px;">↩️ تسجيل مرتجع</h3>
        ${tabs}
        ${inputUI}

        <div class="mt-3">
          <h4 style="font-size:13px;font-weight:800;margin-bottom:6px;">🛒 أصناف المرتجع:</h4>
          <div class="table-wrapper" style="overflow-x:auto;">
            <table style="font-size:12px;width:100%;table-layout:fixed;">
              <!-- عرض ثابت لكل عمود: من غيره المتصفح بيوزّع العرض حسب
                   المحتوى، فالخانات بتزيح كل ما رقم يطول أو يقصر -->
              <colgroup>
                <col style="width:auto;">
                <col style="width:78px;">
                <col style="width:108px;">
                <col style="width:96px;">
                <col style="width:62px;">
              </colgroup>
              <thead style="position:sticky;top:0;background:var(--bg-surface);z-index:2;">
                <tr>
                  <th style="text-align:right;">الصنف</th>
                  <th style="text-align:center;">الكمية</th>
                  <th style="text-align:center;">سعر الترجيع</th>
                  <th style="text-align:center;">الإجمالي</th>
                  <th style="text-align:center;">حذف</th>
                </tr>
              </thead>
              <tbody>${cartRows || '<tr><td colspan="5" class="text-center py-3 text-gray-400">لم تضف أصناف بعد</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div class="flex justify-between items-center mt-3 p-2 rounded" style="background:var(--bg-elevated);">
          <span style="font-size:14px;font-weight:800;">💰 إجمالي فاتورة المرتجع:</span>
          <span style="font-size:20px;font-weight:900;color:#dc2626;">${UI.cur(cartTotal)}</span>
        </div>

        <div class="grid grid-cols-2 gap-2 mt-3">
          <div>
            <label class="form-label" style="font-size:11px;">مصير قيمة المرتجع</label>
            <select id="ret_mode" class="form-select form-input-sm" style="font-size:12px;" onchange="SalesModule.retModeChanged()">
              <option value="debt">💵 خصم من حساب العميل</option>
              <option value="cash">💰 استرداد للعميل (من حساباتنا)</option>
            </select>
          </div>
          <div id="ret_method_wrap" class="hidden">
            <label class="form-label" style="font-size:11px;">💳 يُرد من</label>
            <select id="ret_method" class="form-select form-input-sm" style="font-size:12px;">${(typeof PayMethods !== 'undefined') ? PayMethods.optionsHTML(SalesModule._suggestRefundMethod(), true) : ''}</select>
          </div>
          <div>
            <label class="form-label" style="font-size:11px;">البضاعة ترجع للمخزن؟</label>
            <select id="ret_restock" class="form-select form-input-sm" style="font-size:12px;">
              <option value="1">✅ نعم (سليمة)</option>
              <option value="0">❌ لا (تالفة/مستعملة)</option>
            </select>
          </div>
        </div>
        <input type="text" id="ret_reason" class="form-input form-input-sm mt-2" placeholder="سبب المرتجع (اختياري)..." style="font-size:12px;">

        <button id="ret_submit_btn" class="btn btn-danger w-full mt-3" ${SalesModule._retCart.length ? '' : 'disabled'}>↩️ تأكيد فاتورة المرتجع (${UI.cur(cartTotal)})</button>
      </div>

      <div class="card" style="padding:12px;">
        <div class="flex justify-between items-center mb-2">
          <h3 class="card-title" style="font-size:15px;margin-bottom:0;border:none;">📋 سجل المرتجعات (${S.returns.length})</h3>
          <input type="text" id="ret_search" class="form-input form-input-sm" placeholder="🔍 ابحث برقم المرتجع أو العميل..." style="width:240px;font-size:12px;" oninput="SalesModule.retSearchLog()">
        </div>
        <div class="table-wrapper" style="max-height:280px;overflow-y:auto;">
          <table style="font-size:11px;"><thead><tr><th>رقم</th><th>الأصناف</th><th>العميل</th><th>القيمة</th><th>الطريقة</th><th>المصدر</th><th>الوقت</th><th class="hide-print">إيصال</th></tr></thead>
          <tbody id="ret_log_tbody">${logRows || '<tr><td colspan="8" class="text-center py-4 text-gray-400">لا توجد مرتجعات</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;

    setTimeout(() => {
      document.getElementById('ret_submit_btn')?.addEventListener('click', () => SalesModule.returnSubmit());
      SalesModule.retModeChanged();
      if (isFree) {
        document.getElementById('retf_prod')?.addEventListener('change', () => SalesModule.retFreeFillPrice());
        if (typeof Searchable !== 'undefined') Searchable.reattach('retf_prod', { placeholder: 'ابحث عن المنتج...' });
      } else {
        if (typeof Searchable !== 'undefined' && document.getElementById('reti_cust')) {
          Searchable.reattach('reti_cust', { placeholder: 'ابحث عن العميل...' });
        }
      }
    }, 50);
  },

  // 💳 اقتراح طريقة الرد: نفس طريقة دفع الفاتورة الأصلية (أكبر سطر دفع) — وقابلة للتغيير
  _suggestRefundMethod: () => {
    const invId = SalesModule._retInvoiceId;
    if (invId) {
      const inv = Core.get().invoices.find(v => v.id === invId);
      if (inv && inv.payments && inv.payments.length) {
        const top = inv.payments.slice().sort((a, b) => b.amount - a.amount)[0];
        if (top && PayMethods.get(top.methodId)) return top.methodId;
      }
    }
    return 'cash';
  },

  retModeChanged: () => {
    const mode = document.getElementById('ret_mode')?.value;
    document.getElementById('ret_method_wrap')?.classList.toggle('hidden', mode !== 'cash');
  },

  retSetMode: (mode) => {
    SalesModule._retMode = mode;
    SalesModule._retInvoice = null;
    SalesModule.renderReturns();
  },

  // ============ واجهة الإرجاع الحر ============
  _retFreeUI: (S) => {
    let prodOpts = '<option value="">- اختر المنتج -</option>';
    S.inventory.forEach(i => prodOpts += `<option value="${i.id}" data-price="${i.sellPrice || 0}">${UI.esc(i.name)}</option>`);
    let custOpts = '<option value="0">مرتجع نقدي (بدون عميل)</option>';
    S.customers.forEach(c => custOpts += `<option value="${c.id}">${UI.esc(c.name)}</option>`);
    return `
      <div class="grid grid-cols-2 md:grid-cols-4 gap-2 items-end">
        <div><label class="form-label" style="font-size:10px;">المنتج</label><select id="retf_prod" class="form-select form-input-sm" style="font-size:12px;">${prodOpts}</select></div>
        <div><label class="form-label" style="font-size:10px;">الكمية</label><input type="number" id="retf_qty" class="form-input form-input-sm" min="0.001" step="${SalesModule._qtyStep()}" value="1" style="font-size:12px;"></div>
        <div><label class="form-label" style="font-size:10px;">سعر الترجيع</label><input type="number" id="retf_price" class="form-input form-input-sm" min="0" value="0" style="font-size:12px;"></div>
        <div><button class="btn btn-primary btn-sm w-full" onclick="SalesModule.retFreeAdd()">➕ أضف للسلة</button></div>
      </div>
      <div class="mt-2"><label class="form-label" style="font-size:10px;">العميل (اختياري)</label><select id="retf_cust" class="form-select form-input-sm" style="font-size:12px;">${custOpts}</select></div>`;
  },

  retFreeFillPrice: () => {
    const sel = document.getElementById('retf_prod'); if (!sel) return;
    const price = parseFloat(sel.options[sel.selectedIndex]?.getAttribute('data-price') || 0);
    const pe = document.getElementById('retf_price'); if (pe) pe.value = price;
  },

  retFreeAdd: () => {
    const S = Core.get();
    const pid = parseInt(document.getElementById('retf_prod').value);
    const qty = SalesModule._readQty('retf_qty');
    const price = parseFloat(document.getElementById('retf_price').value) || 0;
    if (!pid || qty <= 0) return UI.toast('اختر المنتج والكمية', 'error');
    const item = S.inventory.find(i => i.id === pid);
    if (!item) return UI.toast('المنتج غير موجود', 'error');
    // حفظ العميل المختار
    SalesModule._retCustId = parseInt(document.getElementById('retf_cust')?.value || 0);
    SalesModule._retCart.push({ id: pid, name: item.name, qty, returnPrice: price, sellPrice: item.sellPrice || price, buyPrice: item.buyPrice || 0 });
    SalesModule.renderReturns();
  },

  // ============ واجهة الإرجاع بفاتورة ============
  _retInvoiceUI: (S) => {
    // لو مفيش فاتورة مختارة: نعرض البحث
    if (!SalesModule._retInvoice) {
      const catOpts = Core.catOptions('', { all: true, withSuppliers: true });
      let custOpts = '<option value="">- اختر العميل -</option>';
      S.customers.forEach(c => custOpts += `<option value="${c.id}">${UI.esc(c.name)}</option>`);
      return `
        <div class="p-2 rounded mb-2" style="background:var(--bg-elevated);">
          <label class="form-label" style="font-size:11px;font-weight:800;">🔍 ابحث برقم الفاتورة (الأسرع)</label>
          <div class="flex gap-2">
            <input type="number" id="reti_invnum" class="form-input form-input-sm" placeholder="اكتب رقم الفاتورة..." style="font-size:13px;">
            <button class="btn btn-primary btn-sm" onclick="SalesModule.retFindByInvNum()">دخول على الفاتورة</button>
          </div>
        </div>
        <div class="text-center text-gray-400" style="font-size:11px;margin:6px 0;">— أو لو مش فاكر الرقم، دوّر بالعميل —</div>
        <div class="grid grid-cols-2 gap-2 items-end">
          ${Core.custCats().length ? `<div><label class="form-label" style="font-size:10px;">الفئة (تسهيل)</label><select id="reti_cat" class="form-select form-input-sm" style="font-size:12px;" onchange="SalesModule.retFilterCustByCat()">${Core.catOptions('', { all: true })}</select></div>` : ''}
          <div><label class="form-label" style="font-size:10px;">العميل</label><select id="reti_cust" class="form-select form-input-sm" style="font-size:12px;" onchange="SalesModule.retShowCustInvoices()">${custOpts}</select></div>
        </div>
        <div id="reti_invoices" class="mt-2"></div>`;
    }
    /* 🖥️ فاتورة مختارة: بدل ما نحشر جدول 16 صنف جوه الصفحة
       (وساعتها باقى الشاشة بيتاكل ومفيش طريقة تكمّل)، بنفتح
       نافذة كاملة فيها كل العملية من الاختيار للتأكيد. */
    const inv = SalesModule._retInvoice;
    const inCart = SalesModule._retCart.filter(x => x._fromInv === inv.id).length;
    return `
      <div class="p-2 rounded mb-2" style="background:#eff6ff;border-right:4px solid #2563EB;">
        <div style="font-size:13px;font-weight:800;">🧾 فاتورة #${inv.id} — ${UI.esc(inv.customerName || 'عميل نقدي')} (${Bundles.view(inv.items).length} صنف)</div>
        <div style="font-size:11px;color:var(--text-secondary);">التاريخ: ${UI.dateTime(inv.date)} | الإجمالي: ${UI.cur(inv.total)}</div>
        ${inCart ? `<div style="font-size:11px;color:var(--green);font-weight:800;margin-top:3px;">✅ ${inCart} صنف مضاف للمرتجع</div>` : ''}
      </div>
      <button class="btn btn-primary w-full" style="padding:12px;font-size:15px;font-weight:900;"
              onclick="SalesModule.retOpenPicker()">🖥️ افتح شاشة الإرجاع</button>
      <div class="flex gap-2 mt-2">
        <button class="btn btn-secondary btn-sm" style="flex:1;" onclick="SalesModule.retClearInvoice()">🔙 فاتورة تانية</button>
        ${SendKit.btns({ fn: 'SalesModule.waInvoice', args: inv.id, doc: 'invoice', cid: inv.customerId, small: true })}
      </div>`;
  },

  /* ============================================================
     🖥️ retOpenPicker — شاشة الإرجاع الكاملة
     ============================================================
     نافذة واحدة فيها كل العملية: أصناف الفاتورة على اليمين،
     سلة المرتجع على الشمال، وتحتها خطوات التنفيذ وزرار التأكيد.
     كل جزء بيعمل سكرول لوحده — فمهما كانت الفاتورة كبيرة،
     زرار التأكيد بيفضل ظاهر قدامك.
     ============================================================ */
  retOpenPicker: () => {
    const inv = SalesModule._retInvoice;
    if (!inv) return UI.toast('اختار فاتورة الأول', 'error');
    /* 🐞 V20.2.1: لما الفاتورة تتختار بالرقم أو من قايمة العميل، العميل ورقم الفاتورة
       ماكانوش بيتربطوا بالمرتجع ← «خصم من حساب العميل» (الافتراضى) كان بيقف على
       «اختر عميلاً» والنافذة مقفولة — المرتجع مايتسجّلش (حالة العميل). */
    SalesModule._retCustId = inv.customerId || 0;
    SalesModule._retInvoiceId = inv.id;

    const old = document.getElementById('retPickerModal');
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'retPickerModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '99991';
    m.innerHTML = `
      <div class="login-card" style="max-width:1100px;width:96vw;height:92vh;text-align:right;
                  display:flex;flex-direction:column;padding:0;overflow:hidden;">

        <div style="background:var(--petrol,#0F2A3D);color:#fff;padding:12px 18px;flex:0 0 auto;">
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span style="font-size:22px;">↩️</span>
            <div style="flex:1;min-width:150px;">
              <div style="font-size:17px;font-weight:900;">إرجاع من فاتورة #${inv.id}</div>
              <div style="font-size:11.5px;opacity:.8;">
                ${UI.esc(inv.customerName || 'عميل نقدي')} • ${UI.dateOnly(inv.date)} • إجمالي ${UI.cur(inv.total)}
              </div>
            </div>
            <button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;font-weight:800;"
                    onclick="SalesModule.retWaPreview()">📲 معاينة وإرسال</button>
            <button class="btn btn-sm btn-secondary" data-esc onclick="document.getElementById('retPickerModal').remove();SalesModule.renderReturns();">✖ إغلاق</button>
          </div>
        </div>

        <div style="flex:1;display:flex;gap:0;min-height:0;">

          <!-- أصناف الفاتورة -->
          <div style="flex:1.15;min-width:0;display:flex;flex-direction:column;border-inline-end:1px solid var(--border);">
            <div style="padding:9px 14px;background:var(--bg-elevated);flex:0 0 auto;
                        display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong style="font-size:13px;">📦 أصناف الفاتورة — اضغط على الصنف لإضافته</strong>
              <button class="btn btn-sm btn-secondary" onclick="SalesModule.retAddAll()">➕ أضف الكل</button>
            </div>
            <div id="retPickItems" style="flex:1;overflow-y:auto;padding:10px 12px;"></div>
          </div>

          <!-- سلة المرتجع + التنفيذ -->
          <div style="flex:1;min-width:0;display:flex;flex-direction:column;background:var(--bg-elevated);">
            <div style="padding:9px 14px;flex:0 0 auto;border-bottom:1px solid var(--border);">
              <strong style="font-size:13px;">🛒 هيترجع</strong>
            </div>
            <div id="retPickCart" style="flex:1;overflow-y:auto;padding:10px 12px;min-height:0;"></div>
            <div id="retPickFooter" style="flex:0 0 auto;padding:12px 14px;border-top:2px solid var(--border);background:var(--bg-surface);"></div>
          </div>

        </div>
      </div>`;
    document.body.appendChild(m);
    SalesModule.retRenderPicker();
  },

  /* ---------- أصناف الفاتورة (اليمين) ---------- */
  retRenderPicker: () => {
    const inv = SalesModule._retInvoice;
    const box = document.getElementById('retPickItems');
    if (!inv || !box) return;

    const was = InvoiceBook.returnedByLine(inv.id), packs = new Map(InvoiceBook.bundlesOf(inv.id).map(g => [g.k, g])), seen = new Set();
    const chip = (t, strong) => `<span style="border:${strong ? '1.5px solid var(--text-primary)' : '1px solid var(--border)'};border-radius:7px;padding:1px 7px;${strong ? 'color:var(--text-primary);' : ''}">${t}</span>`;
    /* كارت صنف أو باكج — نفس الشكل */
    const card = (o) => `
        <div ${o.done ? '' : `onclick="${o.act}"`} class="${o.cls || ''}"
             style="border:1.5px solid ${o.inCart ? 'var(--green)' : 'var(--border)'};
                    background:${o.done ? 'var(--bg-elevated)' : o.inCart ? '#F0FDF7' : 'var(--bg-surface)'};opacity:${o.done ? .55 : 1};
                    border-radius:9px;padding:10px 12px;margin-bottom:7px;cursor:${o.done ? 'not-allowed' : 'pointer'};
                    display:flex;align-items:center;gap:10px;"
             ${o.done ? '' : `onmouseover="this.style.filter='brightness(0.97)'" onmouseout="this.style.filter=''"`}>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:800;font-size:14px;">${o.name}</div>
            <div style="font-size:12px;color:var(--text-secondary);display:flex;gap:6px;flex-wrap:wrap;margin-top:3px;">
              ${o.chips.filter(Boolean).join('')}
              ${o.inCart ? `<span style="color:var(--green);font-weight:800;">• مرتجع ${UI.qty(o.inCart.qty)}</span>` : ''}
            </div>
          </div>
          <span style="flex:0 0 auto;font-size:${o.done ? 13 : 20}px;font-weight:800;color:var(--text-secondary);">${o.done ? o.doneText || '🔒 اترجع كله' : o.inCart ? '✅' : '➕'}</span>
        </div>`;
    const item = (it, i, sub) => {
      const w = was.get(it.ln) || 0, left = InvoiceBook._q(Math.max(0, it.qty - w)), lock = sub && !Bundles.partOn();
      return card({ done: !(left > 0) || lock, doneText: lock && left > 0 ? '🔒 مع الباكج بس' : '', act: `SalesModule.retQuickAdd(${i})`, cls: sub ? 'bn-ret-part' : '', inCart: SalesModule._retFind(inv.id, it.ln), name: UI.esc(it.name),
        chips: [chip(`المُباع <b>${UI.qty(it.qty)}</b>${it.unit ? ' ' + UI.esc(it.unit) : ''}${sub ? '' : ` × ${UI.cur(it.sellPrice)}`}`), w ? chip(`اترجع قبل كده <b>${UI.qty(w)}</b>`) : '', chip(`الباقى <b>${UI.qty(left)}</b>`, true)] });
    };
    box.innerHTML = (inv.items || []).map((it, i) => {
      if (!Bundles.isLine(it)) return item(it, i);
      const k = it.bundle.k; if (seen.has(k)) return ''; seen.add(k);   // 🎁 V20.6: الباكج كله، وتحته كل صنف لوحده
      const g = packs.get(k); if (!g) return '';
      return `<div class="bn-ret">${card({ done: !(g.left > 0), doneText: '🔒 مفيش باكج كامل باقى', act: `SalesModule.retAddBundle('${k}')`, inCart: SalesModule._retCart.find(x => x.bundleKey === k && x._fromInv === inv.id),
          name: `${Bundles.ICON} ${UI.esc(g.name)} <span class="bn-sub-in">الباكج كله</span>`,
          chips: [chip(`المُباع <b>${UI.qty(g.n)}</b> باكج × ${UI.cur(g.price)}`), chip(`باقى كامل <b>${UI.qty(g.left)}</b>`, true)] })}
        <div class="bn-ret-t">أو رجّع صنف منه بس:</div>${inv.items.map((l, j) => Bundles.isLine(l) && l.bundle.k === k ? item(l, j, true) : '').join('')}</div>`;
    }).join('') || '<div style="text-align:center;padding:30px;color:var(--text-secondary);">الفاتورة مفيهاش أصناف</div>';
  },

  /* ضغطة على صنف = يضيفه بالكمية الكاملة (وتعدّل بعدين) */
  retQuickAdd: (i) => {
    const inv = SalesModule._retInvoice;
    const it = inv && inv.items[i];
    if (!it) return;
    const exist = SalesModule._retFind(inv.id, it.ln);
    if (exist) {
      // ضغطة تانية = شيله
      SalesModule._retCart = SalesModule._retCart.filter(x => x !== exist);
    } else {
      // 🔒 V19.6: أقصى كمية = الباقى من الفاتورة (المُباع − اللى اترجع قبل كده)
      let left = InvoiceBook.returnable(inv.id, it.id, it.factor, it.ln);
      if (!(left > 0)) return UI.toast(`🔒 "${it.name}" اترجع كله قبل كده`, 'error');
      if (Bundles.isLine(it)) {
        if (!Bundles.partOn()) return UI.toast(`🔒 "${it.name}" جوه "${it.bundle.name}" — الباكج بيترجع كله`, 'error');
        const pk = SalesModule._retCart.find(x => x.bundleKey === it.bundle.k && x._fromInv === inv.id);
        if (pk) left = InvoiceBook._q(left - pk.qty * it.bundle.per);
        if (!(left > 0)) return UI.toast(`"${it.bundle.name}" كله فى المرتجع — شيله الأول لو راجع صنف منه بس`, 'info');
      }
      SalesModule._retCart.push(SalesModule._retRowOf(inv, it, left));
    }
    SalesModule.retRenderPicker();
    SalesModule.retRenderCart();
  },

  /* 🎁 V20.6: يرجّع الباكج كله (بعدد الباكجات) — دوسة تانية تشيله */
  retAddBundle: (k) => {
    const inv = SalesModule._retInvoice; if (!inv) return;
    const mine = (x) => x._fromInv === inv.id && (x.bundleKey === k || x._k === k);
    if (SalesModule._retCart.some(x => mine(x) && x.bundleKey)) SalesModule._retCart = SalesModule._retCart.filter(x => !(mine(x) && x.bundleKey));
    else {
      const g = InvoiceBook.bundlesOf(inv.id).find(x => x.k === k); if (!g) return;
      if (!(g.left > 0)) return UI.toast(`🔒 مفيش "${g.name}" كامل باقى — رجّع الأصناف اللى باقية منه`, 'error');
      SalesModule._retCart = SalesModule._retCart.filter(x => !mine(x));   // أصنافه اللى كانت متضافة لوحدها بقت جوه الباكج
      const room = SalesModule._retBundleLeft(inv.id, k, null), price = g.left * g.price > room + 0.005 ? Math.floor(room / g.left * 100) / 100 : g.price;
      SalesModule._retCart.push({ bundleKey: k, id: 0, name: `${Bundles.ICON} ${g.name}`, qty: g.left, returnPrice: price, sellPrice: g.price, buyPrice: 0, _sug: price,
        _fromInv: inv.id, _maxQty: g.left, unit: Bundles.UNIT, factor: 1, _parts: g.partsText, _free: Bundles.freePrice() });
    }
    SalesModule.retRenderPicker();
    SalesModule.retRenderCart();
  },

  retAddAll: () => {
    const inv = SalesModule._retInvoice;
    if (!inv) return;
    InvoiceBook.bundlesOf(inv.id).forEach(g => {
      const touched = SalesModule._retCart.some(x => x._fromInv === inv.id && (x.bundleKey === g.k || x._k === g.k));
      if (!touched && g.left > 0) SalesModule.retAddBundle(g.k);
    });
    (inv.items || []).forEach(it => {
      if (SalesModule._retFind(inv.id, it.ln)) return;
      if (Bundles.isLine(it) && !Bundles.partOn()) return;
      const pk = Bundles.isLine(it) ? SalesModule._retCart.find(x => x.bundleKey === it.bundle.k && x._fromInv === inv.id) : null;
      const left = InvoiceBook._q(InvoiceBook.returnable(inv.id, it.id, it.factor, it.ln) - (pk ? pk.qty * it.bundle.per : 0));   // 🔒 V19.6
      if (!(left > 0)) return;
      SalesModule._retCart.push(SalesModule._retRowOf(inv, it, left));
    });
    SalesModule.retRenderPicker();
    SalesModule.retRenderCart();
  },

  /* ---------- السلة (الشمال) ---------- */
  retRenderCart: () => {
    const box = document.getElementById('retPickCart');
    if (!box) return;
    const cart = SalesModule._retCart;

    if (!cart.length) {
      box.innerHTML = `<div style="text-align:center;padding:34px 12px;color:var(--text-secondary);font-size:13px;">
        اضغط على أي صنف من اليمين<br><span style="font-size:11.5px;">تقدر تعدّل الكمية والسعر بعد الإضافة</span></div>`;
      SalesModule.retRenderFooter();
      return;
    }

    box.innerHTML = cart.map((it, i) => `
      <div style="border:1px solid var(--border);border-radius:9px;padding:10px 11px;margin-bottom:7px;background:var(--bg-surface);">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:7px;">
          <strong style="flex:1;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.esc(it.name)}</strong>
          <button class="btn btn-danger btn-sm" style="padding:3px 8px;" onclick="SalesModule.retPickRemove(${i})">🗑️</button>
        </div>${SalesModule._retHint(it)}
        <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:7px;align-items:end;">
          <div>
            <label style="font-size:10px;color:var(--text-secondary);display:block;">الكمية</label>
            <input type="number" class="form-input form-input-sm" style="text-align:center;font-size:13px;"
                   value="${UI.qty(it.qty)}" min="0" step="${it.bundleKey ? 1 : SalesModule._qtyStep()}"
                   ${it._maxQty ? `max="${it._maxQty}"` : ''}
                   onfocus="this.select()" oninput="SalesModule.retPickQty(${i}, this.value)">
          </div>
          <div>
            <label style="font-size:10px;color:var(--text-secondary);display:block;">سعر الترجيع</label>
            <div style="display:flex;gap:3px;align-items:center;">
            <input type="number" class="form-input form-input-sm" style="text-align:center;font-size:13px;${SalesModule._retLocked(it) ? 'background:var(--bg-elevated);' : ''}"
                   value="${Math.round(it.returnPrice * 100) / 100}" min="0" step="0.01" ${SalesModule._retLocked(it) ? 'readonly title="سعر الترجيع = سعره فى الفاتورة — تغييره محتاج كود المدير"' : ''}
                   onfocus="this.select()" oninput="SalesModule.retPickPrice(${i}, this.value)">
            ${SalesModule._retLocked(it) ? `<button type="button" class="btn btn-secondary btn-sm" style="padding:3px 6px;" title="تغيير سعر الترجيع (كود المدير)" onclick="SalesModule.retUnlockPrice(${i})">🔒</button>` : ''}
            </div>
          </div>
          <div style="text-align:center;padding-bottom:6px;">
            <div style="font-size:10px;color:var(--text-secondary);">الإجمالي</div>
            <div id="retPickLine_${i}" style="font-weight:900;color:var(--red);font-size:14px;">${UI.cur(it.qty * it.returnPrice)}</div>
          </div>
        </div>
      </div>`).join('');

    SalesModule.retRenderFooter();
  },

  retPickQty: (i, val) => {
    const it = SalesModule._retCart[i];
    if (!it) return;
    let q = SalesModule._fractionalAllowed() && !it.bundleKey ? (parseFloat(val) || 0) : Math.floor(parseFloat(val) || 0);
    q = Math.round(q * 1000) / 1000;
    if (it._maxQty && q > it._maxQty) { q = it._maxQty; UI.toast(`أقصى كمية للإرجاع ${UI.qty(it._maxQty)}`, 'warning'); }
    it.qty = q;
    const line = document.getElementById(`retPickLine_${i}`);
    if (line) line.textContent = UI.cur(it.qty * it.returnPrice);
    SalesModule.retRenderFooter();
  },

  /* 🔒 V19.6: سعر الراجع من فاتورة مقفول على سعرها (قاعدة 16) — تغييره بكود المدير */
  retUnlockPrice: async (i) => {
    const it = SalesModule._retCart[i]; if (!it) return;
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate(`تغيير سعر ترجيع "${it.name}" عن سعر الفاتورة`))) return;
    it._priceOk = true;
    if (document.getElementById('retPickCart')) SalesModule.retRenderCart(); else SalesModule.renderReturns();
  },
  retPickPrice: (i, val) => {
    const it = SalesModule._retCart[i];
    if (!it || SalesModule._retLocked(it)) return;
    it.returnPrice = parseFloat(val) || 0;
    const line = document.getElementById(`retPickLine_${i}`);
    if (line) line.textContent = UI.cur(it.qty * it.returnPrice);
    SalesModule.retRenderFooter();
  },

  retPickRemove: (i) => {
    SalesModule._retCart.splice(i, 1);
    SalesModule.retRenderPicker();
    SalesModule.retRenderCart();
  },

  /* ---------- خطوات التنفيذ (تحت السلة) ---------- */
  retRenderFooter: () => {
    const box = document.getElementById('retPickFooter');
    if (!box) return;
    const cart = SalesModule._retCart;
    const total = Math.round(cart.reduce((a, x) => a + x.qty * x.returnPrice, 0) * 100) / 100;
    const methodOpts = (typeof PayMethods !== 'undefined')
      ? PayMethods.optionsHTML(SalesModule._suggestRefundMethod(), true) : '';

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:9px;">
        <span style="font-size:14px;font-weight:800;">💰 إجمالي المرتجع</span>
        <span style="font-size:22px;font-weight:900;color:var(--red);">${UI.cur(total)}</span>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:7px;">
        <div>
          <label style="font-size:10px;color:var(--text-secondary);display:block;">مصير القيمة</label>
          <select id="retp_mode" class="form-select form-input-sm" onchange="SalesModule.retPickModeChanged()">
            <option value="debt">💵 خصم من حساب العميل</option>
            <option value="cash">💰 استرداد للعميل</option>
          </select>
        </div>
        <div id="retp_method_wrap" class="hidden">
          <label style="font-size:10px;color:var(--text-secondary);display:block;">يُرد من</label>
          <select id="retp_method" class="form-select form-input-sm">${methodOpts}</select>
        </div>
      </div>

      <div style="display:flex;gap:9px;align-items:center;margin-bottom:8px;flex-wrap:wrap;">
        <label style="font-size:12.5px;font-weight:700;cursor:pointer;">
          <input type="checkbox" id="retp_restock" checked style="width:15px;height:15px;vertical-align:middle;"> إرجاع للمخزن
        </label>
        <input type="text" id="retp_reason" class="form-input form-input-sm" placeholder="سبب الإرجاع (اختياري)" style="flex:1;min-width:120px;">
      </div>

      <button class="btn w-full" ${cart.length ? '' : 'disabled'}
              style="background:var(--red,#E03131);color:#fff;border:none;font-weight:900;font-size:15px;padding:12px;"
              onclick="SalesModule.retPickSubmit()">↩️ تأكيد المرتجع (${UI.cur(total)})</button>`;

    SalesModule.retPickModeChanged();
  },

  retPickModeChanged: () => {
    const mode = document.getElementById('retp_mode')?.value;
    document.getElementById('retp_method_wrap')?.classList.toggle('hidden', mode !== 'cash');
  },

  /* ---------- التأكيد من جوه النافذة ---------- */
  retPickSubmit: async () => {
    // ننقل قيم النافذة للخانات اللى الدالة الأصلية بتقرا منها
    SalesModule._pickerValues = {
      mode: document.getElementById('retp_mode')?.value || 'debt',
      method: document.getElementById('retp_method')?.value || 'cash',
      restock: document.getElementById('retp_restock')?.checked !== false,
      reason: document.getElementById('retp_reason')?.value.trim() || ''
    };
    /* 🐞 V20.2.1: النافذة كانت بتتقفل قبل التسجيل — فلو حصل أى مانع (رصيد مش كفاية،
       سعر محتاج موافقة، الحفظ واقف) المرتجع مايتسجّلش والنافذة تختفى (حصلت عند العميل).
       دلوقتى النافذة بتفضل مفتوحة لحد ما المرتجع يتسجّل فعلاً. */
    const btn = document.querySelector('#retPickFooter button.w-full');
    if (btn) btn.disabled = true;
    let ok = false;
    try { ok = await SalesModule.returnSubmit(); }
    finally {
      SalesModule._pickerValues = null;
      if (ok === true) document.getElementById('retPickerModal')?.remove();
      else if (btn) btn.disabled = false;
    }
  },

  /* ---------- 📲 معاينة الفاتورة الأصلية + المرتجعات ---------- */
  retWaPreview: () => {
    const S = Core.get();
    const inv = SalesModule._retInvoice;
    if (!inv) return UI.toast('مفيش فاتورة مختارة', 'error');

    const cart = SalesModule._retCart;
    const total = Math.round(cart.reduce((a, x) => a + x.qty * x.returnPrice, 0) * 100) / 100;

    // أصناف الفاتورة الأصلية
    const origItems = Bundles.view(inv.items).map(it =>
      `▪️ ${Bundles.label(it)}\n   ${UI.qty(it.qty)} × ${UI.cur(it.sellPrice)} = *${UI.cur(it.qty * it.sellPrice)}*`).join('\n');

    // المرتجعات المسجّلة قبل كده على نفس الفاتورة
    const past = (S.returns || []).filter(r => r.invoiceId === inv.id);
    const pastTxt = past.length
      ? '\n\n↩️ *مرتجعات سابقة:*\n' + past.map(r =>
          `▪️ #${r.id} — ${UI.dateOnly(r.date)} — ${UI.cur(r.amount)}`).join('\n')
      : '';

    // المرتجع الحالى (لسه مأكدش)
    const nowTxt = cart.length
      ? '\n\n🛒 *المرتجع الحالي:*\n' + cart.map(x =>
          `▪️ ${x.name}\n   ${UI.qty(x.qty)} × ${UI.cur(x.returnPrice)} = *${UI.cur(x.qty * x.returnPrice)}*`).join('\n')
        + `\n\n💰 إجمالي المرتجع: *${UI.cur(total)}*`
      : '';

    const text = `🧾 *فاتورة بيع رقم #${inv.id}*
📅 ${UI.dateTime(inv.date)}

👤 العميل: *${inv.customerName || 'عميل نقدي'}*
━━━━━━━━━━━━━━━
${origItems}
━━━━━━━━━━━━━━━
📊 إجمالي الفاتورة: *${UI.cur(inv.total)}*
✅ المدفوع: *${UI.cur(inv.paid)}*${pastTxt}${nowTxt}`;

    const cust = S.customers.find(c => c.id === inv.customerId);
    // نفتح المعاينة عشان يقدر يعدّل النص قبل الإرسال
    UI.whatsappPreview(cust && cust.phone ? UI.normalizePhone(cust.phone) : '',
      text, inv.customerName || 'عميل');
  },

  retToggleAll: (checked) => {
    document.querySelectorAll('.reti-chk').forEach(chk => { chk.checked = checked; });
  },

  retFilterCustByCat: () => {
    const cat = document.getElementById('reti_cat')?.value || '';
    const S = Core.get();
    const list = (cat ? S.customers.filter(c => c.type === cat) : S.customers).filter(c => !c.archived);
    const sel = document.getElementById('reti_cust');
    if (sel) {
      sel.innerHTML = '<option value="">- اختر العميل -</option>' + list.map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('');
      if (typeof Searchable !== 'undefined') Searchable.reattach('reti_cust', { placeholder: 'ابحث عن العميل...' });
    }
  },

  retFindByInvNum: () => {
    const num = parseInt(document.getElementById('reti_invnum')?.value);
    if (!num) return UI.toast('اكتب رقم الفاتورة', 'error');
    const S = Core.get();
    const inv = S.invoices.find(v => v.id === num);
    if (!inv) return UI.toast(`فاتورة #${num} غير موجودة`, 'error');
    SalesModule._retInvoice = InvoiceBook.view(inv);   // ✏️ V19.6: الفاتورة بعد التعديل
    SalesModule.renderReturns();
  },

  retShowCustInvoices: () => {
    const cid = parseInt(document.getElementById('reti_cust')?.value);
    const box = document.getElementById('reti_invoices');
    if (!cid || !box) { if (box) box.innerHTML = ''; return; }
    const S = Core.get();
    const invs = S.invoices.filter(v => v.customerId === cid).sort((a, b) => new Date(b.date) - new Date(a.date));
    if (!invs.length) { box.innerHTML = '<div class="text-center text-gray-400 py-2" style="font-size:12px;">لا توجد فواتير لهذا العميل</div>'; return; }
    box.innerHTML = '<div style="font-size:11px;font-weight:800;margin-bottom:4px;">اختر الفاتورة:</div>' + invs.map(v =>
      `<button class="btn btn-secondary btn-sm mb-1 w-full" style="text-align:right;" onclick="SalesModule.retPickInvoice(${v.id})">🧾 فاتورة #${v.id} — ${UI.cur(v.total)} — ${UI.dateOnly(v.date)}</button>`
    ).join('');
  },

  retPickInvoice: (invId) => {
    const inv = Core.get().invoices.find(v => v.id === invId);
    if (!inv) return;
    SalesModule._retInvoice = InvoiceBook.view(inv);   // ✏️ V19.6: الفاتورة بعد التعديل
    SalesModule.renderReturns();
  },

  retClearInvoice: () => { SalesModule._retInvoice = null; SalesModule.renderReturns(); },

  retInvoiceAddChecked: () => {
    const inv = SalesModule._retInvoice;
    if (!inv) return;
    let added = 0, blocked = 0;
    (inv.items || []).forEach((it, i) => {
      const chk = document.getElementById(`reti_chk_${i}`);
      if (chk && chk.checked) {
        const qty = SalesModule._readQty(`reti_qty_${i}`);
        const price = parseFloat(document.getElementById(`reti_price_${i}`)?.value) || 0;
        if (qty <= 0) return;
        if (qty > InvoiceBook.returnable(inv.id, it.id, it.factor, it.ln) + 0.0001) { blocked++; return; }   // 🔒 V19.6: الباقى مش المُباع
        // منع تكرار نفس الصنف لو مضاف قبل كده من نفس الفاتورة
        const exist = SalesModule._retFind(inv.id, it.ln);
        if (exist) { exist.qty = qty; exist.returnPrice = price; }
        else SalesModule._retCart.push({ ...SalesModule._retRowOf(inv, it, qty), returnPrice: price });
        added++;
      }
    });
    if (blocked) UI.toast(`${blocked} صنف كميته أكبر من الباقى فى الفاتورة (المُباع ناقص اللى اترجع قبل كده) — اتجاهل`, 'error');
    if (!added) return UI.toast('أشّر على صنف واحد على الأقل', 'error');
    // نربط المرتجع بالفاتورة والعميل، ونروح للسلة (نشيل عرض الفاتورة)
    SalesModule._retCustId = inv.customerId || 0;
    SalesModule._retInvoiceId = inv.id;
    SalesModule._retInvoice = null;
    UI.toast(`✅ اتضاف ${added} صنف للسلة`, 'success');
    SalesModule.renderReturns();
  },

  // ============ إدارة سلة المرتجع ============
  retCartPrice: (i, val) => {
    const it = SalesModule._retCart[i];
    if (!it || SalesModule._retLocked(it)) return;
    it.returnPrice = parseFloat(val) || 0;

    // نحدّث الأرقام فى مكانها — من غير ما نلمس الخانة اللى بتكتب فيها
    const line = document.getElementById(`retcart_line_${i}`);
    if (line) line.textContent = UI.cur(it.qty * it.returnPrice);

    const total = SalesModule._retCart.reduce((a, x) => a + x.qty * x.returnPrice, 0);
    const btn = document.getElementById('ret_submit_btn');
    if (btn) {
      btn.textContent = `↩️ تأكيد فاتورة المرتجع (${UI.cur(total)})`;
      btn.disabled = !SalesModule._retCart.length;
    }
    const tot = document.getElementById('ret_cart_total');
    if (tot) tot.textContent = UI.cur(total);
  },
  retCartRemove: (i) => { SalesModule._retCart.splice(i, 1); SalesModule.renderReturns(); },

  // ============ تأكيد المرتجع (مربوط بكل الحسابات) ============
  returnSubmit: async () => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return false;   // 🛡️ V19.9 (P0-1): الحفظ واقف
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('تأكيد مرتجع'))) return;   // 🔑 كود المدير (بيغطّى كمان قاعدة «المرتجع والنت فاصل» فى V20)
    if (!SalesModule._retCart.length) return UI.toast('السلة فارغة', 'error');
    /* 🖥️ لو التأكيد جاى من شاشة الإرجاع الكاملة، بناخد قيمها —
       لأن خانات الصفحة نفسها مش موجودة وقتها. */
    const pv = SalesModule._pickerValues;
    SalesModule._pickerValues = null;

    const mode    = pv ? pv.mode    : (document.getElementById('ret_mode')?.value || 'cash');
    const restock = pv ? pv.restock : (document.getElementById('ret_restock')?.value === '1');
    const reason  = pv ? pv.reason  : (document.getElementById('ret_reason')?.value.trim() || '');
    // 💳 طريقة الرد (افتراضي: نفس طريقة الفاتورة الأصلية — والكاشير يقدر يغيّرها)
    const refundMethod = pv ? pv.method : (document.getElementById('ret_method')?.value || 'cash');

    /* 🔒 V19.6 (قاعدة 16): المرتجع من فاتورة ← الكمية ماتزيدش عن الباقى منها، والسعر = سعرها
       (المراجعة كلها فى InvoiceBook.returnPlan — السعر المختلف محتاج كود المدير هنا، وبعدها commitReturn بيتأكد تانى) */
    {
      const plan = InvoiceBook.returnPlan(SalesModule._retCart);
      if (!plan.ok) return UI.toast('❌ ' + plan.msg, 'error');
      for (const a of plan.ask) {
        if (a.r._priceOk) continue;
        if (typeof Auth === 'undefined' || !Auth.gate || !(await Auth.gate(a.over ? `رد ${UI.cur(a.price)} من "${a.name}" وتمنه ${UI.cur(a.was)} بس` : `سعر ترجيع "${a.name}" ${UI.cur(a.price)} بدل ${UI.cur(a.was)} (سعر الفاتورة)`))) return;
        a.r._priceOk = true;
      }
    }
    const res = SalesModule.commitReturn({
      custId: SalesModule._retCustId || 0, invoiceId: SalesModule._retInvoiceId || null,
      items: SalesModule._retCart, mode, restock, reason, refundMethod, priceApproved: true
    });
    if (!res.ok) {
      if (res.rolledBack) UI.toast('⚠️ المرتجع ماتسجّلش ورجّعنا كل حاجة زى ما كانت: ' + res.msg, 'error');
      else if (res.msg !== 'الحفظ واقف') UI.toast(res.msg, 'error');
      return false;
    }
    const retId = res.retId;
    UI.toast(`✅ تم تسجيل المرتجع #${retId}`, 'success');

    // تفريغ السلة والحالة
    SalesModule._retCart = [];
    SalesModule._retInvoice = null;
    SalesModule._retInvoiceId = null;
    SalesModule._retCustId = 0;
    SalesModule.renderReturns();

    // عرض الإيصال
    setTimeout(() => SalesModule.retReceipt(retId), 200);
    return true;
  },

  /* ============================================================
     ↩️ commitReturn — المكان الوحيد اللى بيسجّل مرتجع بيع (📲 V20.4)
     الشاشة (returnSubmit) والتابلت (CloudRequests) الاتنين بينادوها.
     opts: { custId, invoiceId, items[{ id, name, qty, returnPrice, buyPrice, unit, factor, _fromInv, ln }
                                      أو باكج كامل { bundleKey, qty, returnPrice, _fromInv }],
             mode ('debt' • 'cash'), refundMethod, restock, reason, priceApproved, by, source }
     ← { ok, retId, total } أو { ok:false, msg, rolledBack? }
     ============================================================ */
  commitReturn: (opts) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { ok: false, msg: 'الحفظ واقف' };
    const o = opts || {};
    const S = Core.get();
    let cart = (o.items || []).filter(it => it && it.qty > 0);
    if (!cart.length) return { ok: false, msg: 'السلة فارغة' };
    const mode = o.mode === 'debt' ? 'debt' : 'cash';
    const restock = !!o.restock;
    const reason = String(o.reason || '').trim();
    const now = new Date().toISOString();

    // 🔒 V19.6 (قاعدة 16): الكمية ماتزيدش عن الباقى من الفاتورة • السعر المختلف لازم يكون متوافق عليه
    // 🎁 V20.6: الباكج الكامل بيتفك لأصنافه هنا — كل صنف يرجع مخزنه ويلغى نصيبه من الربح
    {
      const plan = InvoiceBook.returnPlan(cart);
      if (!plan.ok) return { ok: false, msg: plan.msg };
      const a = plan.ask.find(x => !x.r._priceOk);
      if (a && !o.priceApproved) return { ok: false, msg: a.over ? `الراجع من "${a.name}" أكتر من تمنه — محتاج موافقة المدير` : `سعر ترجيع "${a.name}" مختلف عن سعر الفاتورة — محتاج موافقة المدير` };
      cart = plan.lines;
    }
    const cid = parseInt(o.custId) || 0;
    const cust = cid > 0 ? S.customers.find(c => c.id === cid) : null;
    if (cid > 0 && !cust) return { ok: false, msg: 'العميل مش موجود فى البرنامج' };
    const custName = cust ? cust.name : 'عميل نقدي';   // 👤 لتوضيح صاحب الحركة فى السجلات
    const total = Math.round(cart.reduce((a, it) => a + it.qty * it.returnPrice, 0) * 100) / 100;
    const refundMethod = o.refundMethod || 'cash';
    // حماية: الاسترداد لازم رصيد الحساب المختار يكفي (الدفع الخارجى مستثنى)
    if (mode === 'cash' && refundMethod !== 'external') {
      if (!((PayMethods.get(refundMethod) || {}).active)) return { ok: false, msg: 'طريقة الرد مش موجودة' };
      if (!PayMethods.canDebit(refundMethod, total)) return { ok: false, msg: `رصيد ${PayMethods.shortName(refundMethod)} لا يكفي للاسترداد (المتاح: ${UI.cur(PayMethods.getBalance(refundMethod))})` };
    }
    // خصم من الدين لازم عميل
    if (mode === 'debt' && !cust) return { ok: false, msg: 'اختر عميلاً لخصم المرتجع من حسابه' };

    // 🧱 V19.9 (P0-4): المرتجع كله يا يتسجّل كامل يا مايتسجلش (رجوع كامل لو حصل خطأ)
    const rsnap = Core.snapshot(['inventory', 'returns', 'cashMoves', 'safeBalance', 'methodBalances', 'contactLedger', 'nextIds', 'customers', 'invoices']);
    let retId;
    try {
    // حساب الربح المفقود
    let profitLost = 0;
    cart.forEach(it => {
      // لو رجع للمخزن: الخسارة = الفرق بين سعر الترجيع والتكلفة
      // لو تالف (مش راجع): الخسارة = سعر الترجيع كامل (البضاعة ضاعت)
      profitLost += restock ? Math.max(0, (it.returnPrice - it.buyPrice)) * it.qty : it.returnPrice * it.qty;
      // إرجاع البضاعة للمخزن لو سليمة
      if (restock) {
        const invItem = S.inventory.find(x => x.id === it.id);
        if (invItem) invItem.qty = Math.round((invItem.qty + it.qty * (it.factor || 1)) * 1000) / 1000;   // 📏 بالوحدة الأساسية
      }
    });

    retId = S.nextIds.ret++;
    const items = cart.map(it => ({ id: it.id, name: it.name, qty: it.qty, sellPrice: it.returnPrice, buyPrice: it.buyPrice, unit: it.unit || '', factor: it.factor || 1,
      ...(it.ln ? { ln: it.ln } : {}), ...(it.bundle ? { bundle: it.bundle } : {}), ...(it.fromBundle ? { fromBundle: it.fromBundle } : {}) }));
    const names = Bundles.view(items);
    const via = o.source === 'tablet' ? ' (📲 تابلت)' : '';
    const record = {
      id: retId, date: now, customerId: cid, customerName: cust ? cust.name : '',
      invoiceId: o.invoiceId || null, items, qty: Math.round(items.reduce((a, it) => a + it.qty, 0) * 1000) / 1000,
      amount: total, mode, refundMethod: mode === 'cash' ? refundMethod : null, restock, reason, profitLost,
      productName: names.map(it => it.name).join('، '),
      ...(o.by ? { by: o.by } : {}), ...(o.source ? { source: o.source } : {})
    };
    S.returns.push(record);

    // الربط بالحسابات
    if (mode === 'debt' && cust) {
      // خصم من حساب العميل (credit يقلل مديونيته)
      if (typeof ContactLedger !== 'undefined') {
        ContactLedger.ensureMigrated(cid);
        ContactLedger.addEntry({ contactId: cid, type: 'saleReturn', description: `مرتجع #${retId}${record.invoiceId ? ` (فاتورة #${record.invoiceId})` : ''}${via}`, debit: 0, credit: total, refType: 'return', refId: retId, category: cust.type, date: now });
      }
      // V19.9 (P1-10): c.debt بقى نسخة من الدفتر (Balances.syncLegacy قبل كل حفظ) — مفيش تعديل يدوى
      cust.transactions = cust.transactions || [];
      cust.transactions.push({ type: `مرتجع #${retId} (خصم من الحساب)`, total: 0, paid: total, date: now });
    } else {
      // استرداد: يطلع من الحساب المختار — أو توثيق فقط لو دفع خارجى
      const refDesc = `مرتجع #${retId}${custName ? ' — ' + custName : ''}`;
      if (refundMethod === 'external') {
        PayMethods.external('out', total, {
          type: 'استرداد مرتجع', kind: 'return-refund', date: now,
          description: `${refDesc} — رد خارجى${via}`,
          extra: { refType: 'return', refId: retId }
        });
      } else {
        PayMethods.debit(refundMethod, total, {
          type: 'استرداد مرتجع', kind: 'return-refund', date: now,
          description: `${refDesc} — رد ${PayMethods.shortName(refundMethod)}${via}`,
          extra: { refType: 'return', refId: retId }
        });
      }
      if (cust) {
        cust.transactions = cust.transactions || [];
        cust.transactions.push({ type: `مرتجع #${retId} (استرداد نقدي)`, total: 0, paid: -total, date: now });
      }
    }

    // 🧾 V20.5: باقى الفاتورة الأصلية ساعتها (للإيصال بس — الرقم الحى فى InvoiceBook.remaining)
    if (cust && record.invoiceId) record.invoiceLeft = InvoiceBook.remaining(record.invoiceId);

    Core.log(`${o.source === 'tablet' ? '📲 ' : ''}مرتجع`, `#${retId} — ${custName}: ${record.productName} بقيمة ${UI.cur(total)} (${mode === 'debt' ? 'خصم من الحساب' : 'رد ' + (refundMethod === 'external' ? 'خارجى' : PayMethods.shortName(refundMethod))})${o.by ? ' — ' + o.by : ''}`);
    if (typeof SalesModule._testFailAfter === 'function') SalesModule._testFailAfter();   // 🧪 للاختبار بس
    if (Core.flush() === false) throw new Error('البرنامج مش قادر يحفظ — المساحة امتلت');
    SalesModule._lastRetId = retId;
    } catch (err) {
      Core.restore(rsnap);
      console.error('[Return] rolled back:', err);
      return { ok: false, rolledBack: true, msg: (err && err.message ? err.message : String(err)) };
    }
    const ids = cart.map(it => it.id);
    SalesModule._retCartIds = ids;
    if (restock && typeof Layaway !== 'undefined') setTimeout(() => Layaway.onStockArrived(ids), 50);
    // 📲 V9: إيصال المرتجع للعميل حسب الإعداد (تلقائى / من عندى / متوقف)
    setTimeout(() => { if (typeof WaEvents !== 'undefined' && WaEvents.mode('returnReceipt') === 'auto') WaEvents.fire('returnReceipt', { ret: S.returns.find(x => x.id === retId) }); }, 600);
    return { ok: true, retId, total };
  },

  // ============ إيصال المرتجع (طباعة/واتساب) ============
  retReceipt: (retId) => {
    const S = Core.get();
    const r = S.returns.find(x => x.id === retId);
    if (!r) return;
    const rows = Bundles.view(r.items).map((it, i) =>
      `<tr><td style="padding:6px;border:1px solid #ddd;text-align:center;">${i+1}</td><td style="padding:6px;border:1px solid #ddd;">${UI.esc(it.name)}${Bundles.subHTML(it)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;">${UI.qty(it.qty)}${it.unit ? ' ' + UI.esc(it.unit) : ''}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;">${UI.cur(it.sellPrice)}</td><td style="padding:6px;border:1px solid #ddd;text-align:center;font-weight:700;">${UI.cur(it.qty*it.sellPrice)}</td></tr>`
    ).join('');
    const old = document.getElementById('retReceiptModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'retReceiptModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `<div class="login-card" style="max-width:600px;text-align:right;max-height:92vh;overflow-y:auto;">
      <div style="text-align:center;border-bottom:3px solid #dc2626;padding-bottom:12px;margin-bottom:14px;">
        <div style="font-size:24px;font-weight:900;color:#FF6B35;">${UI.esc(S.settings.showroomName)}</div>
        <div style="font-size:18px;font-weight:900;margin-top:8px;padding:6px;border-radius:6px;background:#fee2e2;color:#dc2626;">↩️ إيصال مرتجع #${r.id}</div>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:12px;">
        <div><strong>العميل:</strong> ${UI.esc(r.customerName || 'نقدي')}</div>
        <div><strong>التاريخ:</strong> ${UI.dateTime(r.date)}</div>
      </div>
      ${r.invoiceId ? `<div style="font-size:12px;margin-bottom:8px;">مرتبط بفاتورة: <strong>#${r.invoiceId}</strong></div>` : ''}
      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;">
        <thead><tr style="background:#dc2626;color:white;"><th style="padding:8px;">#</th><th style="padding:8px;">الصنف</th><th style="padding:8px;">الكمية</th><th style="padding:8px;">سعر الترجيع</th><th style="padding:8px;">الإجمالي</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <div style="background:#f9fafb;padding:12px;border-radius:8px;margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;padding:8px 0;font-size:16px;font-weight:900;color:#dc2626;"><span>إجمالي المرتجع:</span><strong>${UI.cur(r.amount)}</strong></div>
        <div style="display:flex;justify-content:space-between;padding:3px 0;font-size:12px;"><span>الطريقة:</span><strong>${r.mode === 'debt' ? 'خصم من حساب العميل' : r.mode === 'exchange' ? 'تبديل ببضاعة تانية' : 'استرداد — ' + (r.refundMethod === 'external' ? '🤝 دفع خارجى' : PayMethods.label(r.refundMethod || 'cash'))}</strong></div>
      </div>
      <button id="ret_rcpt_print" class="btn btn-primary w-full mb-2">🖨️ طباعة</button>
      <div><div id="ret_rcpt_wa">${SendKit.btns({ pre: "document.getElementById('retReceiptModal').remove();", fn: 'SalesModule.waReturn', args: r.id, doc: 'return', cid: r.customerId, label: '📲 ابعته للعميل على الواتساب:' })}</div>
      <button class="btn btn-secondary w-full" onclick="document.getElementById('retReceiptModal').remove()">إغلاق</button></div>
    </div>`;
    document.body.appendChild(modal);
    document.getElementById('ret_rcpt_print').onclick = () => window.print();
  },

  retSearchLog: () => {
    const q = (document.getElementById('ret_search')?.value || '').trim().toLowerCase();
    const S = Core.get();
    let list = S.returns.slice().reverse();
    if (q) list = list.filter(r => String(r.id).includes(q) || ((typeof SmartSearch !== 'undefined')
      ? SmartSearch.matches(q, [r.customerName, r.productName, ...(r.items || []).map(it => it.name)])
      : ((r.customerName || '').toLowerCase().includes(q) || (r.productName || '').toLowerCase().includes(q))));
    const tbody = document.getElementById('ret_log_tbody');
    if (!tbody) return;
    tbody.innerHTML = list.slice(0, 50).map(r => {
      const modeBadge = r.mode === 'debt' ? '<span class="badge" style="background:#dbeafe;color:#1e40af;font-size:10px;">💵 خصم</span>' : r.mode === 'exchange' ? '<span class="badge" style="background:#ede9fe;color:#5b21b6;font-size:10px;">🔄 تبديل</span>' : '<span class="badge" style="background:#fef3c7;color:#92400e;font-size:10px;">💰 نقدي</span>';
      const itemsTxt = Bundles.view(r.items).map(it => `${UI.esc(it.name)} ×${UI.qty(it.qty)}`).join('، ');
      return `<tr><td><strong>#${r.id}</strong></td><td style="font-size:11px;">${itemsTxt}</td><td>${UI.esc(r.customerName) || 'نقدي'}</td><td class="text-red-600 font-bold">${UI.cur(r.amount)}</td><td>${modeBadge}</td><td>${r.invoiceId ? `فاتورة #${r.invoiceId}` : 'حر'}</td><td style="font-size:10px;">${UI.dateTime(r.date)}</td><td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="SalesModule.retReceipt(${r.id})" title="إيصال">🧾</button>
        ${SendKit.btns({ fn: 'SalesModule.waReturn', args: r.id, doc: 'return', cid: r.customerId, small: true })}</td></tr>`;
    }).join('') || '<tr><td colspan="8" class="text-center py-4 text-gray-400">لا نتائج</td></tr>';
  },
};