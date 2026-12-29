/* ============================================================
   reports.js — مركز التقارير الشامل (الإصدار النهائي المُصحّح)
   ============================================================ */
'use strict';

const ReportsModule = {
  current: 'monthly',
  _editInvId: null,

  render: () => {
    if (!Auth.hasPerm('viewReports')) {
      document.getElementById('page-reports').innerHTML = '<div class="card text-center text-red-500 font-bold py-6">ليس لديك صلاحية عرض التقارير</div>';
      return;
    }
    document.getElementById('page-reports').innerHTML = `
      <div class="card hide-print bg-slate-50 border-2 border-slate-200">
        <h3 class="card-title">📈 مركز التقارير</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label class="form-label">نوع التقرير المطلوب</label>
            <select id="rep_type" class="form-select font-bold" onchange="ReportsModule.onTypeChange()">
              <option value="customerStatement">🧾 كشف حساب عميل معين</option>
              <option value="allCustomers">👥 كشف كل العملاء وأرصدتهم</option>
              <option value="roster">🗂️ كشوفات العملاء حسب الفئة</option>
              <option value="invoices">📑 تقرير الفواتير (يوم أو عميل أو بحث)</option>
              <option value="dailyAll">🗓️ تقرير يومي شامل (كل الحركات)</option>
              <option value="productSales">📊 إجمالي مبيع صنف معين</option>
              <option value="categorySales">🏷️ إجمالي مبيع كل فئة</option>
              <option value="monthly" selected>📅 تقرير شهري شامل</option>
              <option value="sales">💰 تقرير المبيعات فقط</option>
              <option value="expenses">💸 تقرير المصروفات (كل بند فلوسه كام)</option>
              <option value="purchaseDetails">🚚 فواتير المشتريات (التوريدات)</option>
              <option value="supplierStatement">🚚 كشف حساب مورد</option>
              <option value="productMovement">📦 حركة صنف</option>
              <option value="profitLoss">📊 الأرباح والخسائر التفصيلي</option>
              <option value="topCustomers">🏆 أكثر العملاء تعاملاً معنا</option>
              <option value="products">📦 المنتجات: الأكثر والأقل مبيعاً</option>
              <option value="inventoryAudit">📋 جرد المخزن (قيمة المخزون الحالية)</option>
              <option value="inactive">😴 العملاء غير النشطين</option>
              <option value="debtors">💰 ديون العملاء (المديونيين)</option>
              <option value="loans">🤝 التعاملات بدون بضاعة (اللى علينا واللى لينا)</option>
              <option value="wastage">🗑️ الهالك وعجز الجرد</option>
              <option value="aging">📆 أعمار الديون (Aging)</option>
              <option value="myDebts">🚚 ديوني للموردين (اللي عليّ)</option>
              <option value="payMethods">💳 طرق التحصيل والخزن (كل الحسابات)</option>
              <option value="todayProfit">💎 أرباح اليوم (فاتورة فاتورة)</option>
              <option value="customerProfit">🔍 الربح من عميل معيّن</option>
              <option value="returns">↩️ تقرير المرتجعات</option>
            </select>
          </div>
          <div id="rep_filters" class="flex gap-3 items-end flex-wrap"></div>
        </div>
        <div class="flex gap-3">
          <button class="btn btn-primary" onclick="ReportsModule.generate()">🔄 استخراج التقرير</button>
          <button class="btn btn-secondary" onclick="ReportsModule.printReport()">🖨️ طباعة / PDF</button>
          <button class="btn" style="background:#25D366;color:white;border:none;" onclick="ReportsModule.shareReport()">📲 إرسال واتساب</button>
          <button class="btn" style="background:#2563EB;color:white;border:none;" onclick="ReportsModule.downloadPDF()">📥 تنزيل PDF</button>
        </div>
      </div>
      <div id="rep_content"></div>
    `;
    ReportsModule.onTypeChange();
  },

  onTypeChange: () => {
    if (typeof Privacy !== 'undefined' && !Privacy._inType) {
      Privacy._inType = true;
      try { return Privacy.withAllowed(() => ReportsModule.onTypeChange()); } finally { Privacy._inType = false; }
    }
    const t = document.getElementById('rep_type').value;
    ReportsModule.current = t;
    const S = Core.get();
    const today = Core.todayLocal();
    const month = Core.localMonth();
    const fEl = document.getElementById('rep_filters');
    const dateRange = `
      <div><label class="form-label">من تاريخ</label><input type="date" id="rep_from" class="form-input" value=""></div>
      <div><label class="form-label">إلى تاريخ</label><input type="date" id="rep_to" class="form-input" value="${today}"></div>`;

    if (t === 'customerStatement') {
      let opts = '<option value="">- اختر العميل -</option>';
      S.customers.forEach(c => opts += `<option value="${c.id}">${UI.esc(c.name)}${c.phone ? ' • ' + UI.esc(c.phone) : ''}</option>`);
      fEl.innerHTML = `<div style="min-width:220px"><label class="form-label">🔍 العميل</label><select id="rep_cust" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>${dateRange}`;
      setTimeout(() => { if (typeof Searchable !== 'undefined') Searchable.reattach('rep_cust', { placeholder: 'ابحث عن العميل...' }); }, 50);
    } else if (t === 'supplierStatement') {
      let opts = '<option value="">- اختر المورد -</option>';
      S.customers.forEach(c => opts += `<option value="${c.id}">${UI.esc(c.name)}${c.phone ? ' • ' + UI.esc(c.phone) : ''}</option>`);
      fEl.innerHTML = `<div style="min-width:220px"><label class="form-label">🔍 المورد</label><select id="rep_supplier" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>${dateRange}`;
      setTimeout(() => { if (typeof Searchable !== 'undefined') Searchable.reattach('rep_supplier', { placeholder: 'ابحث عن المورد...' }); }, 50);
    } else if (t === 'productMovement') {
      let opts = '<option value="">- اختر الصنف -</option>';
      S.inventory.forEach(i => opts += `<option value="${i.id}">${UI.esc(i.name)}</option>`);
      fEl.innerHTML = `<div style="min-width:240px"><label class="form-label">🔍 الصنف</label><select id="rep_movprod" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>${dateRange}`;
      setTimeout(() => { if (typeof Searchable !== 'undefined') Searchable.reattach('rep_movprod', { placeholder: 'ابحث عن الصنف...' }); }, 50);
    } else if (t === 'categorySales') {
      const catOpts = Core.catOptions('', { all: true, withSuppliers: true });
      fEl.innerHTML = `<div><label class="form-label">🏷️ اختر الفئة</label><select id="rep_cat_filter" class="form-select" onchange="ReportsModule.generate()">${catOpts}</select></div>${dateRange}`;
    } else if (t === 'roster') {
      const opts = Core.catOptions('', { all: true, withSuppliers: true });
      fEl.innerHTML = `<div><label class="form-label">الفئة</label><select id="rep_cat" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>`;
    } else if (t === 'invoices') {
      let opts = '<option value="">- اختر العميل -</option>';
      S.customers.forEach(c => opts += `<option value="${c.id}">${UI.esc(c.name)}${c.phone ? ' • ' + UI.esc(c.phone) : ''}</option>`);
      fEl.innerHTML = `
        <div><label class="form-label">حسب</label><select id="rep_invby" class="form-select" onchange="ReportsModule.invByChange()">
          <option value="day">يوم معين</option><option value="cust">عميل معين</option><option value="search">🔍 بحث برقم أو تاريخ</option>
        </select></div>
        <div id="rep_invday_wrap"><label class="form-label">اليوم</label><input type="date" id="rep_invday" class="form-input" value="${today}" onchange="ReportsModule.generate()"></div>
        <div id="rep_invcust_wrap" class="hidden" style="min-width:240px"><label class="form-label">🔍 العميل</label><select id="rep_invcust" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>
        <div id="rep_invsearch_wrap" class="hidden" style="min-width:200px"><label class="form-label">🔍 بحث (رقم الفاتورة أو تاريخ YYYY-MM-DD)</label><input type="text" id="rep_invsearch" class="form-input" placeholder="رقم الفاتورة أو تاريخ" oninput="ReportsModule.generate()"></div>`;
      setTimeout(() => { ReportsModule.invByChange(); if (typeof Searchable !== 'undefined') Searchable.reattach('rep_invcust', { placeholder: 'ابحث عن العميل...' }); }, 50);
    } else if (t === 'monthly') {
      fEl.innerHTML = `<div><label class="form-label">اختر الشهر</label><input type="month" id="rep_month" class="form-input" value="${month}"></div>`;
    } else if (t === 'dailyAll') {
      fEl.innerHTML = `<div><label class="form-label">اليوم</label><input type="date" id="rep_day" class="form-input" value="${today}" onchange="ReportsModule.generate()"></div>`;
    } else if (t === 'productSales') {
      let opts = '<option value="">- اختر الصنف -</option>';
      S.inventory.forEach(i => opts += `<option value="${i.id}">${UI.esc(i.name)}</option>`);
      fEl.innerHTML = `<div style="min-width:240px"><label class="form-label">🔍 الصنف</label><select id="rep_prod" class="form-select" onchange="ReportsModule.generate()">${opts}</select></div>${dateRange}`;
      setTimeout(() => { if (typeof Searchable !== 'undefined') Searchable.reattach('rep_prod', { placeholder: 'ابحث عن الصنف...' }); }, 50);
    } else if (t === 'todayProfit') {
      fEl.innerHTML = `<div><label class="form-label">اليوم</label><input type="date" id="rep_day" class="form-input" value="${new Date().toISOString().slice(0,10)}"></div>`;
    } else if (t === 'customerProfit') {
      fEl.innerHTML = '';
    } else if (t === 'expenses') {
      fEl.innerHTML = `<div><label class="form-label">📅 الشهر</label><input type="month" id="rep_month" class="form-input" value="${month}" onchange="document.getElementById('rep_from').value='';ReportsModule.generate()"></div>
        <div style="align-self:center;font-weight:800;color:var(--text-secondary);">أو فترة:</div>
        <div><label class="form-label">من تاريخ</label><input type="date" id="rep_from" class="form-input" value="" onchange="ReportsModule.generate()"></div>
        <div><label class="form-label">لحد تاريخ</label><input type="date" id="rep_to" class="form-input" value="${today}" onchange="ReportsModule.generate()"></div>`;
    } else if (t === 'sales' || t === 'topCustomers' || t === 'profitLoss' || t === 'payMethods') {
      fEl.innerHTML = dateRange;
    } else if (t === 'inactive') {
      fEl.innerHTML = `<div><label class="form-label">غير نشط منذ (أيام)</label><input type="number" id="rep_days" class="form-input" value="30" min="1"></div>`;
    } else {
      fEl.innerHTML = '<div class="text-sm text-gray-500 self-center">لا يحتاج فلاتر — اضغط استخراج</div>';
    }
    ReportsModule.generate();
  },

  _range: () => {
    const f = document.getElementById('rep_from'), t = document.getElementById('rep_to');
    const fDate = f && f.value ? new Date(f.value) : new Date('1970-01-01');
    const tDate = t && t.value ? new Date(t.value) : new Date('2999-12-31');
    fDate.setHours(0,0,0,0); tDate.setHours(23,59,59,999);
    return { fDate, tDate, inRange: (iso) => { const d = new Date(iso); return d >= fDate && d <= tDate; } };
  },
  _custName: (id) => id > 0 ? (Idx.person(id)?.name || 'محذوف') : 'عميل نقدي فورى',

  /* 🖨️ V10: التقرير بس اللى بيتطبع (مش الشاشة كلها) */
  _reportTitle: () => {
    const sel = document.getElementById('rep_type');
    return sel ? sel.options[sel.selectedIndex].text.replace(/^[^\u0600-\u06FF]+/, '').trim() : 'تقرير';
  },
  _reportBody: () => {
    const content = document.getElementById('rep_content');
    if (!content || !content.innerHTML.trim()) { UI.toast('استخرج التقرير الأول', 'error'); return null; }
    const now = new Date().toISOString();
    return PrintKit.header(ReportsModule._reportTitle(), `<div><b>اتطبع:</b> ${UI.esc(Explain.date(now))}</div>`) + `<div style="margin-top:12px;">${content.innerHTML}</div>`;
  },
  printReport: () => {
    const b = ReportsModule._reportBody(); if (!b) return;
    PrintKit.print(b, { appCss: true, title: ReportsModule._reportTitle() });
  },
  shareReport: () => {
    const content = document.getElementById('rep_content');
    if (!content || !content.innerHTML.trim()) return UI.toast('استخرج التقرير الأول', 'error');
    const S = Core.get();
    const repType = document.getElementById('rep_type')?.value || '';
    const summary = ReportsModule._buildTextSummary(repType);
    const old = document.getElementById('reportShareModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'reportShareModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    let custOpts = '<option value="">— اكتب رقم يدوي —</option>';
    S.customers.filter(c => c.phone).forEach(c => custOpts += `<option value="${UI.esc(c.phone)}">${UI.esc(c.name)} (${UI.esc(c.phone)})</option>`);
    modal.innerHTML = `
      <div class="login-card" style="max-width:480px;text-align:right;">
        <div style="text-align:center;margin-bottom:14px;"><div style="font-size:40px;">📲</div><h3>إرسال التقرير واتساب</h3></div>
        <div class="login-field"><label>اختر عميل</label><select id="report_share_cust" class="form-select" onchange="document.getElementById('report_share_phone').value=this.value">${custOpts}</select></div>
        <div class="login-field"><label>📱 رقم الموبايل</label><input type="tel" id="report_share_phone" class="form-input" placeholder="01xxxxxxxxx"></div>
        <div class="login-field"><label>💬 نص التقرير</label><textarea id="report_share_text" class="form-input" rows="8">${UI.esc(summary)}</textarea></div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:1" onclick="document.getElementById('reportShareModal').remove()">إلغاء</button>
          <button class="btn" style="flex:1;background:#25D366;color:white" onclick="ReportsModule._doShareReport()">📤 إرسال</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
  },
  _doShareReport: () => {
    const phone = document.getElementById('report_share_phone').value.trim();
    const text = document.getElementById('report_share_text').value;
    if (!phone) return UI.toast('أدخل رقم الموبايل', 'error');
    document.getElementById('reportShareModal').remove();
    UI.whatsappDirect(phone, text);
  },
  _buildTextSummary: (repType) => {
    const S = Core.get();
    const header = `📊 تقرير ${S.settings.showroomName}\n📅 ${new Date().toLocaleDateString('ar-EG')}\n${'─'.repeat(20)}\n`;
    const content = document.getElementById('rep_content');
    if (!content) return header;
    const text = content.innerText || content.textContent || '';
    const lines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0 && l.length < 60).slice(0, 15);
    return header + lines.join('\n') + '\n' + '─'.repeat(20) + '\nELMODEER by EGYCODE';
  },
  downloadPDF: () => {
    const b = ReportsModule._reportBody(); if (!b) return;
    if (PrintKit.canPDF()) return PrintKit.pdf(b, `${ReportsModule._reportTitle()} ${new Date().toISOString().slice(0, 10)}`, { appCss: true, folder: 'تقارير' });
    const content = document.getElementById('rep_content');
    const S = Core.get();
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(`<!DOCTYPE html><html dir="rtl"><head><meta charset="UTF-8"><title>تقرير ${UI.esc(S.settings.showroomName)}</title>
    <style>body{font-family:'Cairo',sans-serif;padding:20px;color:#000} table{width:100%;border-collapse:collapse} th,td{border:1px solid #ddd;padding:8px} th{background:#f5f5f5}</style></head>
    <body>${content.innerHTML}${(typeof Showcase !== 'undefined') ? Showcase.watermarkHTML() : ''}<script>setTimeout(()=>window.print(),600)</script></body></html>`);
    w.document.close();
  },

  generate: () => {
    const map = {
      customerStatement: ReportsModule.repCustomerStatement,
      allCustomers: ReportsModule.repAllCustomers,
      roster: ReportsModule.repRoster,
      invoices: ReportsModule.repInvoices,
      dailyAll: ReportsModule.repDailyAll,
      productSales: ReportsModule.repProductSales,
      categorySales: ReportsModule.repCategorySales,
      monthly: ReportsModule.repMonthly,
      sales: ReportsModule.repSales,
      expenses: ReportsModule.repExpenses,
      purchaseDetails: ReportsModule.repPurchaseDetails,
      supplierStatement: ReportsModule.repSupplierStatement,
      productMovement: ReportsModule.repProductMovement,
      profitLoss: ReportsModule.repProfitLoss,
      topCustomers: ReportsModule.repTopCustomers,
      products: ReportsModule.repProducts,
      inventoryAudit: ReportsModule.repInventoryAudit,
      inactive: ReportsModule.repInactive,
      debtors: ReportsModule.repDebtors,
      loans: ReportsModule.repLoans,
      wastage: ReportsModule.repWastage,
      aging: ReportsModule.repAging,
      myDebts: ReportsModule.repMyDebts,
      payMethods: ReportsModule.repPayMethods,
      todayProfit: ReportsModule.repTodayProfit,
      customerProfit: ReportsModule.repCustomerProfit,
      returns: ReportsModule.repReturns
    };
    // 🔒 الموظف مايشوفش فى التقارير الناس المحجوبين عنه
    const run = map[ReportsModule.current] || ReportsModule.repMonthly;
    if (typeof Privacy !== 'undefined') Privacy.withAllowed(run); else run();

    // 🏷️ الشكل الرسمى الموحّد: ترويسة + أدوات + فوتر لكل التقارير
    // (نقطة واحدة — أى تقرير جديد بعدين بياخدها تلقائياً)
    if (typeof ReportKit !== 'undefined') {
      const sel = document.getElementById('rep_type');
      const title = sel && sel.selectedIndex >= 0
        ? sel.options[sel.selectedIndex].textContent.trim() : 'تقرير';
      ReportKit.decorate('rep_content', {
        title,
        subtitle: ReportsModule._periodLabel()
      });
    }
  },

  /* وصف الفترة المختارة — بيظهر تحت عنوان التقرير */
  _periodLabel: () => {
    const day = document.getElementById('rep_day')?.value;
    if (day) return 'يوم ' + day;
    const ym = document.getElementById('rep_month')?.value;
    if (ym) return 'شهر ' + ym;
    const from = document.getElementById('rep_from')?.value;
    const to = document.getElementById('rep_to')?.value;
    if (from || to) return `من ${from || 'البداية'} إلى ${to || 'اليوم'}`;
    return '';
  },

  /* ================== 1. كشف حساب العميل ================== */
  repCustomerStatement: () => {
    /* 🔗 V19.9.2: كشف حساب العميل جوه التقارير بقى هو نفسه الكشف الموحّد
       (StatementBook ← ContactLedger) — قبل كده كان بيلم الحركات بنفسه ويبدأ
       الرصيد من صفر، فممكن يطلع رقم غير صفحة العميل. */
    const id = parseInt(document.getElementById('rep_cust')?.value);
    if (!id) { document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6 text-gray-400">اختر عميلاً</div>'; return; }
    if (!Idx.person(id)) return;
    const o = ReportsModule._stmtRange();
    document.getElementById('rep_content').innerHTML = `<div class="card">
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-bottom:8px;" class="hide-print">
        <button class="btn btn-secondary btn-sm" onclick="StatementBook.print(${id}, ReportsModule._stmtRange())">🖨️ طباعة</button>
        <button class="btn btn-secondary btn-sm" onclick="StatementBook.pdf(${id}, ReportsModule._stmtRange())">📄 PDF</button>
      </div>${StatementBook.html(id, o)}</div>`;
  },
  /** فترة التقرير ← فترة الكشف الموحّد */
  _stmtRange: () => {
    const v = (x) => document.getElementById(x)?.value || '';
    const day = v('rep_day'), ym = v('rep_month'), f = v('rep_from'), t = v('rep_to');
    if (day) return { period: 'custom', from: day, to: day };
    if (ym) { const [y, m] = ym.split('-').map(Number); const last = new Date(y, m, 0).getDate(); return { period: 'custom', from: ym + '-01', to: ym + '-' + String(last).padStart(2, '0') }; }
    if (f || t) return { period: 'custom', from: f || null, to: t || null };
    return { period: 'all' };
  },


  /* ================== 2. كشف كل العملاء ================== */
  repAllCustomers: () => {
    const S = Core.get();
    let rows = ''; let totDebt = 0;
    S.customers.forEach(c => {
      totDebt += Balances.of(c.id);
      rows += `<tr><td><strong>${UI.esc(c.name)}</strong></td><td>${UI.esc(c.phone||'-')}</td><td><span class="badge badge-gold">${UI.esc(c.type)}</span></td><td>${(c.transactions||[]).length}</td><td class="${ReportsModule._balCls(c.id)}">${ReportsModule._balTxt(c.id)}</td><td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="CRMModule.openStatement(${c.id})">🧾</button> ${c.phone?`<button class="btn btn-secondary btn-sm" onclick="CRMModule.waStatement(${c.id})">📲</button>`:''}</td></tr>`;
    });
    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-yellow-500"><h3 class="card-title">👥 كل العملاء (${S.customers.length})</h3><div class="p-4 bg-red-50 rounded mb-4 text-center"><strong>${UI.cur(totDebt)}</strong></div><div class="table-wrapper"><table><thead><tr><th>الاسم</th><th>هاتف</th><th>فئة</th><th>حركات</th><th>مديونية</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا عملاء</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 3. كشوفات حسب الفئة ================== */
  repRoster: () => {
    const S = Core.get();
    const cat = document.getElementById('rep_cat')?.value || '';
    const list = cat ? S.customers.filter(c => c.type === cat) : S.customers;
    let totDebt = 0, rows = '';
    list.forEach(c => { const b = Balances.of(c.id); if (b > 0) totDebt += b; rows += `<tr><td><strong>${UI.esc(c.name)}</strong></td><td>${UI.esc(c.phone||'-')}</td><td>${UI.esc(c.address||'-')}</td><td><span class="badge badge-gold">${UI.esc(c.type)}</span></td><td class="${ReportsModule._balCls(c.id)}">${ReportsModule._balTxt(c.id)}</td></tr>`; });
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🗂️ ${cat||'كل الفئات'} (${list.length})</h3><div class="p-4 bg-red-50 rounded mb-4">إجمالى المتبقى عليهم: <strong>${UI.cur(totDebt)}</strong></div><div class="table-wrapper"><table><thead><tr><th>الاسم</th><th>هاتف</th><th>عنوان</th><th>فئة</th><th>الرصيد</th></tr></thead><tbody>${rows||'<tr><td colspan="5">لا عملاء</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 4. تقرير الفواتير ================== */
  repInvoices: () => {
    const S = Core.get();
    const by = document.getElementById('rep_invby')?.value || 'day';
    let invs = [], title = '';
    if (by === 'search') {
      const q = document.getElementById('rep_invsearch')?.value.trim() || '';
      if (/^\d+$/.test(q)) { invs = S.invoices.filter(v => v.id == parseInt(q)); title = 'بحث عن #' + q; }
      else { invs = S.invoices.filter(v => v.date?.startsWith(q)); title = 'تاريخ ' + q; }
    } else if (by === 'cust') {
      const cid = parseInt(document.getElementById('rep_invcust')?.value||0);
      invs = S.invoices.filter(v => v.customerId === cid);
      const c = S.customers.find(x=>x.id===cid); title = 'العميل: '+(c?.name||'—');
    } else {
      const day = document.getElementById('rep_invday')?.value || '';
      invs = S.invoices.filter(v => v.date && Core.localDate(v.date) === day);   // 🕛 V19.9 (P3-1)
      title = 'يوم '+day;
    }
    let tot=0, paidT=0, rows='';
    invs.forEach(inv0 => {
      // ✏️ V19.6: الفاتورة زى ما هى دلوقتى (الأصل + تعديلاتها)
      const cur = InvoiceBook.current(inv0);
      const inv = cur && cur.edited ? { ...inv0, items: cur.items, total: cur.total, paid: cur.paid } : inv0;
      tot+=inv.total; paidT+=inv.paid;
      const items = Bundles.view(inv.items).map(it=>`<tr><td>${UI.esc(it.name)}${Bundles.subHTML(it)}</td><td>${it.qty}</td><td>${UI.cur(it.sellPrice)}</td><td>${UI.cur(it.qty*it.sellPrice)}</td></tr>`).join('');
      rows += `<tr class="invoice-row" onclick="ReportsModule.toggleContents(${inv.id})">
        <td><span class="inv-chevron" id="chev-${inv.id}">▼</span> #${inv.id}${cur && cur.edited ? ' <span class="badge" style="font-size:10px;">✏️ معدّلة</span>' : ''}</td><td>${UI.esc(inv.customerName||ReportsModule._custName(inv.customerId))}</td>
        <td>${UI.cur(inv.total)}</td><td>${UI.cur(inv.paid)}</td><td class="${(inv.remainingDebt||0)>0?'text-red-600':'text-green-600'}">${UI.cur(inv.remainingDebt||0)}</td><td>${UI.dateTime(inv.date)}</td>
      </tr><tr id="inv-contents-${inv.id}" class="inv-contents-row hidden"><td colspan="6"><table>${items}</table><div class="grid grid-cols-3 gap-2 mt-2"><div>المدفوع: ${UI.cur(inv.paid)}</div><div>المتبقي: ${UI.cur(inv.remainingDebt||0)}</div></div></td></tr>`;
    });
    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-blue-600"><h3 class="card-title">📑 ${title}</h3>
        <div class="grid grid-cols-3 gap-3 mb-4 text-center"><div class="p-3 bg-slate-50 rounded"><div>${invs.length}</div></div><div class="p-3 bg-green-50 rounded"><div>${UI.cur(tot)}</div></div><div class="p-3 bg-green-50 rounded"><div>${UI.cur(paidT)}</div></div></div>
        <div class="table-wrapper"><table><thead><tr><th>فاتورة</th><th>عميل</th><th>إجمالي</th><th>مدفوع</th><th>متبقي</th><th>وقت</th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا فواتير</td></tr>'}</tbody></table></div>
      </div>`;
  },
  toggleContents: (id) => { const el=document.getElementById('inv-contents-'+id); const chev=document.getElementById('chev-'+id); if(el) el.classList.toggle('hidden'); if(chev) chev.textContent = el&&!el.classList.contains('hidden')?'▲':'▼'; },
  invByChange: () => { const by=document.getElementById('rep_invby').value; document.getElementById('rep_invday_wrap').classList.toggle('hidden',by!=='day'); document.getElementById('rep_invcust_wrap').classList.toggle('hidden',by!=='cust'); document.getElementById('rep_invsearch_wrap').classList.toggle('hidden',by!=='search'); ReportsModule.generate(); },

  /* ================== 5. تقرير يومي مطور ================== */
  repDailyAll: () => {
    const S = Core.get();
    const day = document.getElementById('rep_day')?.value || Core.todayLocal();
    const onDay = (iso) => !!iso && Core.localDate(iso) === day;   // 🕛 V19.9 (P3-1)
    const invs = SalesBook.invoices().filter(v=>onDay(v.date));
    const exps = S.expenses.filter(e=>onDay(e.date));
    const inbound = (S.inbound||[]).filter(b=>onDay(b.date));
    // نفس البلوك المفصّل بتاع الشهري: فواتير + توريدات + إدخالات المدير + مرتجعات + مصروفات
    ReportsModule._financialBlock('تقرير يوم ' + day, invs, exps, inbound, onDay);
  },

  /* ================== 6. إجمالي مبيع صنف ================== */
  repProductSales: () => {
    const S = Core.get();
    const pid = parseInt(document.getElementById('rep_prod')?.value);
    if (!pid) { document.getElementById('rep_content').innerHTML='<div class="card text-center py-6">اختر صنفاً</div>'; return; }
    const { inRange } = ReportsModule._range();
    const item = S.inventory.find(i=>i.id===pid);
    let qty=0,rev=0,rows='';
    SalesBook.invoices().filter(v=>inRange(v.date)).forEach(v=>{(v.items||[]).filter(it=>it.id===pid).forEach(it=>{qty+=it.qty;rev+=it.qty*it.sellPrice;rows+=`<tr><td>#${v.id}</td><td>${UI.esc(v.customerName||'')}</td><td>${it.qty}</td><td>${UI.cur(it.sellPrice)}</td><td>${UI.cur(it.qty*it.sellPrice)}</td><td>${UI.dateTime(v.date)}</td></tr>`})});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">📊 ${UI.esc(item?.name||'')}</h3><div class="grid grid-cols-3 gap-3 mb-4"><div class="p-3 bg-blue-50"><div>الكمية</div><div>${qty}</div></div><div class="p-3 bg-green-50"><div>القيمة</div><div>${UI.cur(rev)}</div></div><div class="p-3 bg-slate-50"><div>المتاح</div><div>${item?item.qty:0}</div></div></div><div class="table-wrapper"><table><thead><tr><th>فاتورة</th><th>عميل</th><th>كمية</th><th>سعر</th><th>إجمالي</th><th>وقت</th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا مبيعات</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 7. مبيعات حسب الفئة (مع فلتر) ================== */
  repCategorySales: () => {
    const S = Core.get(); const { inRange } = ReportsModule._range();
    const catFilter = document.getElementById('rep_cat_filter')?.value || '';
    const invs = SalesBook.invoices().filter(i=>inRange(i.date));
    const stats = {};
    if (catFilter) {
      stats[catFilter] = { total:0, count:0, customers: new Set() };
      invs.forEach(inv => {
        const c = inv.customerId>0 ? S.customers.find(x=>x.id===inv.customerId) : null;
        if (c && c.type === catFilter) { stats[catFilter].total += inv.total; if(!inv.isEdit) stats[catFilter].count++; stats[catFilter].customers.add(c.id); }
        else if (!c && catFilter==='نقدي') { stats[catFilter].total += inv.total; if(!inv.isEdit) stats[catFilter].count++; }
      });
    } else {
      Core.custCats().forEach(c=>stats[c]={total:0,count:0,customers:new Set()});
      stats['نقدي']={total:0,count:0,customers:new Set()};
      invs.forEach(inv=>{
        const c = inv.customerId>0?S.customers.find(x=>x.id===inv.customerId):null;
        const cat = c ? (c.type ? Core.catLabel(c.type) : 'بدون فئة') : 'نقدي'; if(!stats[cat]) stats[cat]={total:0,count:0,customers:new Set()};
        stats[cat].total+=inv.total; stats[cat].count+=inv.isEdit?0:1; if(c) stats[cat].customers.add(c.id);
      });
    }
    const arr = Object.entries(stats).map(([k,v])=>({name:k,...v,custCount:v.customers.size})).filter(x=>x.count>0).sort((a,b)=>b.total-a.total);
    if(!arr.length){document.getElementById('rep_content').innerHTML='<div class="card text-center py-6">لا فواتير</div>';return;}
    const max = arr[0].total;
    let bars=''; arr.forEach((c,i)=>{const pct=Math.max((c.total/max)*100,2);bars+=`<div class="chart-row"><div class="chart-label">${UI.esc(c.name)}</div><div class="chart-track"><div class="chart-fill ${i===0?'top':'mid'}" style="width:${pct}%">${UI.cur(c.total)}</div></div></div>`});
    let table=''; arr.forEach((c,i)=>table+=`<tr><td>${i+1}</td><td>${UI.esc(c.name)}</td><td>${c.custCount}</td><td>${c.count}</td><td>${UI.cur(c.total)}</td></tr>`);
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🏷️ مبيعات الفئة: ${catFilter||'الكل'}</h3><div class="chart-wrap">${bars}</div></div><div class="card"><div class="table-wrapper"><table><thead><tr><th>#</th><th>فئة</th><th>عملاء</th><th>فواتير</th><th>إجمالي</th></tr></thead><tbody>${table}</tbody></table></div></div>`;
  },

  /* ================== 8. شهري ================== */
  repMonthly: () => {
    const S = Core.get();
    const mEl = document.getElementById('rep_month');
    const ym = mEl?.value || new Date().toISOString().slice(0,7);
    const inMonth = (iso) => iso?.slice(0,7) === ym;
    const invs = SalesBook.invoices().filter(i=>inMonth(i.date));
    const exps = S.expenses.filter(e=>inMonth(e.date));
    const inbound = S.inbound.filter(b=>inMonth(b.date));
    ReportsModule._financialBlock('شهر '+ym, invs, exps, inbound, inMonth);
    // 👤 V10: حساب صاحب المعرض (كسب كام — سحب كام — فضل كام) مع المثال التوضيحى
    if (typeof OwnerAccount !== 'undefined') document.getElementById('rep_content')?.insertAdjacentHTML('afterbegin', OwnerAccount.cardHTML(ym).replace('hide-print', ''));
  },
  /* 💸 V10: المصروفات اللى بتتطرح من الربح = مصروفات الشغل بس.
     السحب الشخصى (مسحوبات صاحب المعرض) والدفع للمورد (تمن بضاعة) مش تكلفة. */
  _bizExps: (list) => (list || []).filter(e => (e.kind || 'business') === 'business'),
  _personalExps: (list) => (list || []).filter(e => e.kind === 'personal'),

  /* 🧮 ربح المرتجعات المفقود = (سعر البيع − التكلفة) × الكمية — بالوحدة اللى اترجعت */
  /* V19.9 (P1-3): بقت بتنادى الدالة المركزية — السليم = الهامش، والتالف = الهامش + التكلفة */
  _returnProfitLost: (rets) => ProfitLedger.returnsLoss(rets).total,
  /** V19.9.2: الرصيد بالكلام من المصدر الموحّد (مش c.debt القديم) */
  _balTxt: (id) => { const b = Balances.of(id); return b > 0.01 ? `متبقى عليه ${UI.cur(b)}` : b < -0.01 ? `له عندنا ${UI.cur(-b)}` : 'خالص'; },
  _balCls: (id) => { const b = Balances.of(id); return b > 0.01 ? 'text-red-600' : 'text-green-600'; },
  _returnProfitLostOld: (rets) => {
    const S = Core.get();
    let lost = 0;
    (rets || []).forEach(r => {
      const items = (r.items && r.items.length) ? r.items
                  : (r.productId ? [{ productId: r.productId, name: r.productName, qty: r.qty, sellPrice: (r.amount/(r.qty||1)) }] : []);
      items.forEach(it => {
        const dbItem = (Idx.item(it.productId || it.id) || S.inventory.find(x => x.name === it.name));
        const buyP = (typeof it.buyPrice === 'number' && it.buyPrice > 0) ? it.buyPrice
                   : (dbItem ? (dbItem.buyPrice || 0) * (it.factor || 1) : 0);
        lost += Math.max(0, ((it.sellPrice || 0) - buyP)) * (it.qty || 0);
      });
    });
    return Math.round(lost * 100) / 100;
  },

  _financialBlock: (label, invs, exps, inbound, periodFn) => {
    const S = Core.get();
    const personalExps = ReportsModule._personalExps(exps);
    const personalTotal = personalExps.reduce((a, e) => a + (e.amount || 0), 0);
    exps = ReportsModule._bizExps(exps);
    // ⚠️ لو التقرير جاي بفلتر فترة (يوم/شهر) نستخدمه لكل الحركات —
    // قبل كده التوريدات والمرتجعات كانت بتتجاب "كل الوقت" في الشهري
    const inRange = periodFn || ReportsModule._range().inRange;

    // نحدّد الفترة من الفواتير (لو موجودة) لجلب باقي الحركات في نفس الفترة
    const total = invs.reduce((a,i)=>a+i.total,0);
    const expTotal = exps.reduce((a,e)=>a+e.amount,0);
    // 🧮 V19.9 (P1-5): تكلفة السطر من القاعدة الواحدة (بتضرب فى معامل الوحدة)
    let cogs=0; invs.forEach(inv=>(inv.items||[]).forEach(it=>{cogs+=(it.qty||0)*ProfitLedger.lineCost(it);}));

    // التوريدات في الفترة
    const supplies = (S.supplies||[]).filter(sup=>inRange(sup.date));
    const supTotal = TxBook.purchases(inRange).total;   // 📒 V20.3: مصدر واحد لإجمالى المشتريات
    // إدخالات المدير في الفترة
    const mgrInbound = (S.inbound||[]).filter(b=>inRange(b.date)&&b.source==='manager');
    // المرتجعات في الفترة
    const rets = (S.returns||[]).filter(r=>inRange(r.date));
    const retTotal = rets.reduce((a,r)=>a+(r.amount||0),0);

    // 🧮 ربح المرتجعات المفقود = لكل مرتجع: (سعر البيع − سعر الشراء) × الكمية
    // المرتجع بيرجّع البضاعة للمخزن، فأنا خسرت الربح بس مش القيمة كاملة
    const RL = ProfitLedger.returnsLoss(rets);
    const returnProfitLost = RL.margin;        // الربح اللى اتلغى
    const returnDamage = RL.damage;            // 🗑️ هالك من مرتجعات تالفة (تكلفة اللى ضاع)

    // صافي الربح = المبيعات − تكلفة البضاعة − المصروفات − ربح المرتجعات المفقود
    // 🗑️ خسائر الهالك وعجز الجرد (بالتكلفة — سطر لوحده)
    const wasteLoss = (typeof Wastage !== 'undefined') ? Wastage.total(inRange) : 0;
    const deposits = ProfitLedger.forfeitedDeposits(inRange);   // 💰 V19.9.2: عرابين محتجزة (نفس سلّم الربح)
    const otherIncome = ProfitLedger.otherIncome(inRange);      // 💡 V20.6: إيراد تانى (بند فى الإيداع)
    const profit = total - cogs - expTotal - returnProfitLost - returnDamage - wasteLoss + deposits + otherIncome;
    // ✅ لما التقرير يكون لفترة كاملة (كل الفواتير فى الفترة) لازم يطابق ProfitLedger.summary

    // فئة العميل — helper
    const custCat = (cid) => { const c = S.customers.find(x=>x.id===cid); return c ? (c.type||'—') : 'نقدي'; };

    // === فواتير البيع بالتفصيل الكامل ===
    let salesRows='';
    invs.forEach(inv=>{
      const items=Bundles.view(inv.items).map(i=>`${UI.esc(i.name)} <span style="color:var(--text-secondary);">×${i.qty}</span> بسعر ${UI.cur(i.sellPrice)}`).join('<br>');
      salesRows+=`<tr>
        <td>${inv.isEdit ? '✏️ تعديل ' : ''}#${inv.id}</td>
        <td><strong>${UI.esc(ReportsModule._custName(inv.customerId))}</strong><br><span class="badge badge-gold" style="font-size:10px;">${UI.esc(custCat(inv.customerId))}</span></td>
        <td style="font-size:12px;">${items||'—'}</td>
        <td class="text-green-700 font-bold">${UI.cur(inv.total)}</td>
        <td>${UI.cur(inv.paid)}${(inv.payments && inv.payments.length) ? `<br><span style="font-size:10px;color:var(--text-secondary);">${UI.esc(PayMethods.describePayments(inv.payments))}</span>` : ''}</td>
        <td style="font-size:11px;">${UI.dateTime(inv.date)}</td>
      </tr>`;
    });

    // === التوريدات بالتفصيل (المورد + الأصناف) ===
    let supRows='';
    supplies.forEach(sup=>{
      const items=(sup.items&&sup.items.length?sup.items:[{name:sup.productName,qty:sup.qty,buyPrice:sup.buyPrice||sup.unitCost||0}])
        .map(it=>`${UI.esc(it.name)} <span style="color:var(--text-secondary);">×${it.qty}</span> بسعر شراء ${UI.cur(it.buyPrice||it.unitCost||0)}`).join('<br>');
      const cat = custCat(sup.supplierId);
      supRows+=`<tr>
        <td>#${sup.id}</td>
        <td><strong>${UI.esc(sup.supplierName||'—')}</strong><br><span class="badge badge-blue" style="font-size:10px;">مورد</span></td>
        <td style="font-size:12px;">${items}</td>
        <td class="font-bold">${UI.cur(sup.total||0)}</td>
        <td>${UI.cur(sup.paid||0)}</td>
        <td style="font-size:11px;">${UI.dateTime(sup.date)}</td>
      </tr>`;
    });
    // إدخالات المدير
    mgrInbound.forEach(b=>{
      supRows+=`<tr>
        <td>—</td>
        <td><strong>المدير</strong><br><span class="badge" style="background:#8b5cf6;color:white;font-size:10px;">إدخال مباشر</span></td>
        <td style="font-size:12px;">${UI.esc(b.name)} <span style="color:var(--text-secondary);">×${b.qty}</span> بسعر شراء ${UI.cur(b.price||0)}</td>
        <td class="font-bold">${UI.cur((b.price||0)*(b.qty||0))}</td>
        <td>—</td>
        <td style="font-size:11px;">${UI.dateTime(b.date)}</td>
      </tr>`;
    });

    // === المرتجعات بالتفصيل (مين رجّع + الأصناف) ===
    let retRows='';
    rets.forEach(r=>{
      const items=(r.items&&r.items.length?r.items:[{name:r.productName,qty:r.qty}])
        .map(it=>`${UI.esc(it.name)} <span style="color:var(--text-secondary);">×${it.qty}</span>`).join('، ');
      const modeTag = r.mode==='debt'?'<span class="badge badge-blue" style="font-size:10px;">خصم من الدين</span>':'<span class="badge badge-red" style="font-size:10px;">ردّ نقدي</span>';
      retRows+=`<tr>
        <td>#${r.id}</td>
        <td><strong>${UI.esc(r.customerName||'مرتجع نقدي')}</strong>${r.customerId?`<br><span class="badge badge-gold" style="font-size:10px;">${UI.esc(custCat(r.customerId))}</span>`:''}</td>
        <td style="font-size:12px;">${items}</td>
        <td class="text-red-600 font-bold">${UI.cur(r.amount||0)}</td>
        <td>${modeTag}</td>
        <td style="font-size:11px;">${UI.dateTime(r.date)}</td>
      </tr>`;
    });

    // === المصروفات ===
    let expRows=''; exps.forEach(e=>expRows+=`<tr><td>${UI.esc(e.reason)}</td><td>${UI.esc(e.bucket||'—')}</td><td class="text-red-600 font-bold">${UI.cur(e.amount)}</td><td style="font-size:11px;">${UI.dateTime(e.date)}</td></tr>`);

    // 💳 === التحصيل حسب طريقة الدفع (إقفال الفترة) ===
    // نطاق الإقفال إعداد يخص صاحب المعرض: كل الحسابات أو الكاش فقط
    const closingScope = S.settings.closingScope || 'all';
    let methodRows = '';
    if (typeof CashLedger !== 'undefined' && typeof PayMethods !== 'undefined') {
      // نجمع حركات الفترة على مستوى الطريقة
      const perMethod = {};
      (S.cashMoves || []).forEach(m => {
        const mid = CashLedger._methodOf(m);
        if (mid === null) return;
        if (!inRange(m.date)) return;
        if (closingScope === 'cashOnly' && mid !== 'cash') return;
        if (!perMethod[mid]) perMethod[mid] = { in: 0, out: 0 };
        const dir = m.dir || (m.kind === 'supplier-payment' ? 'out' : 'in');
        perMethod[mid][dir] += parseFloat(m.amount) || 0;
      });
      const list = (closingScope === 'cashOnly' ? PayMethods.all().filter(x => x.id === 'cash') : PayMethods.active());
      methodRows = list.map(pm => {
        const t = perMethod[pm.id] || { in: 0, out: 0 };
        const net = Math.round((t.in - t.out) * 100) / 100;
        return `<tr>
          <td>${pm.icon} <strong>${UI.esc(pm.name)}</strong></td>
          <td style="text-align:center;color:var(--green);font-weight:800;">${UI.cur(t.in)}</td>
          <td style="text-align:center;color:var(--red);font-weight:800;">${UI.cur(t.out)}</td>
          <td style="text-align:center;font-weight:900;">${UI.cur(net)}</td>
          <td style="text-align:center;font-weight:800;color:${pm.color};">${UI.cur(PayMethods.getBalance(pm.id))}</td>
        </tr>`;
      }).join('');
    }
    /* 🤝 الدفع الخارجى — سطر مستقل خارج جدول الحسابات
       ------------------------------------------------------------
       المبالغ دى اتحصّلت أو اتدفعت بره حساباتنا، فهى **مش** فى
       الخزنة ولا فى أى محفظة. بنعرضها منفصلة تماماً عشان صاحب
       المحل يعرف إنها اتحسبت فى الديون، ومايحسبهاش فلوس عنده.
       لو مفيش حركات خارجية فى الفترة، السطر مابيظهرش خالص. */
    let externalBlock = '';
    if (typeof PayMethods !== 'undefined' && PayMethods.externalTotals) {
      const ex = PayMethods.externalTotals(inRange);
      if (ex.count) {
        externalBlock = `
      <div class="card mb-4" style="border-top:4px solid #94a3b8;border-style:dashed;border-width:0 0 0 0;border-top-style:solid;">
        <h3 class="card-title" style="color:#64748b;">🤝 محصّل خارجى — برّه الخزنة (${label})</h3>
        <div class="grid gap-3 text-center" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="p-3 rounded" style="border:1px dashed #94a3b8;"><div class="text-xs">محصّل خارجى (وارد)</div><div class="text-xl font-black" style="color:var(--green);">${UI.cur(ex.in)}</div></div>
          <div class="p-3 rounded" style="border:1px dashed #94a3b8;"><div class="text-xs">مدفوع خارجى (صادر)</div><div class="text-xl font-black" style="color:var(--red);">${UI.cur(ex.out)}</div></div>
          <div class="p-3 rounded" style="border:1px dashed #94a3b8;"><div class="text-xs">عدد الحركات</div><div class="text-xl font-black">${ex.count}</div></div>
        </div>
        <p class="text-sm text-gray-500 mt-3" style="line-height:1.8;">
          ⚠️ المبالغ دى <strong>محسوبة فى ديون العملاء والموردين بس</strong> — مش مضافة لأى رصيد فوق، ومش داخلة فى إقفال اليومية.
          ${PayMethods.externalEnabled() ? '' : '<br>🚫 الدفع الخارجى معطّل حالياً من الإعدادات — الأرقام دى حركات قديمة.'}
        </p>
      </div>`;
      }
    }

    const methodBlock = methodRows ? `
      <div class="card mb-4" style="border-top:4px solid #2563EB;">
        <h3 class="card-title" style="color:#2563EB;">💳 إقفال طرق التحصيل — ${label}${closingScope === 'cashOnly' ? ' <span style="font-size:11px;color:var(--text-secondary);font-weight:600;">(الإقفال على الكاش فقط — من الإعدادات)</span>' : ''}</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>الحساب</th><th style="text-align:center;">وارد الفترة</th><th style="text-align:center;">صادر الفترة</th><th style="text-align:center;">صافي الفترة</th><th style="text-align:center;">الرصيد الحالي</th></tr></thead>
          <tbody>${methodRows}</tbody>
        </table></div>
      </div>${externalBlock}` : externalBlock;

    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-slate-700 mb-4">
        <h3 class="card-title">📊 ${label}</h3>
        <div class="grid gap-3 text-center" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr));">
          <div class="p-3 tint-green rounded"><div class="text-xs">مبيعات</div><div class="text-xl font-black">${UI.cur(total)}</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">توريدات</div><div class="text-xl font-black">${UI.cur(supTotal)}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">مصروفات</div><div class="text-xl font-black">${UI.cur(expTotal)}</div></div>
          <div class="p-3 tint-yellow rounded"><div class="text-xs">مرتجعات</div><div class="text-xl font-black">${UI.cur(retTotal)}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">صافي الربح</div><div class="text-xl font-black">${ProfitLedger.netText(profit)}</div>${returnDamage > 0.004 ? `<div style="font-size:11px;opacity:.8;">منه 🗑️ هالك من مرتجعات تالفة ${UI.cur(returnDamage)}</div>` : ''}${deposits > 0.004 ? `<div style="font-size:11px;opacity:.8;">شامل 💰 عرابين محتجزة ${UI.cur(deposits)}</div>` : ''}${otherIncome > 0.004 ? `<div style="font-size:11px;opacity:.8;">شامل 💡 إيراد تانى ${UI.cur(otherIncome)}</div>` : ''}</div>
          ${personalTotal > 0 ? `<div class="p-3 tint-blue rounded"><div class="text-xs">مسحوبات صاحب المعرض</div><div class="text-xl font-black">${UI.cur(personalTotal)}</div><div style="font-size:10.5px;opacity:.75;">مش بتتطرح من الربح</div></div>` : ''}
        </div>
      </div>
      ${methodBlock}

      <div class="card mb-4"><h3 class="card-title text-green-700">💰 فواتير البيع (${SalesBook.count(invs)})</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>فاتورة</th><th>العميل / الفئة</th><th>الأصناف بالتفصيل</th><th>الإجمالي</th><th>المدفوع</th><th>الوقت</th></tr></thead>
          <tbody>${salesRows||'<tr><td colspan="6" class="text-center py-4 text-gray-400">لا مبيعات</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="card mb-4"><h3 class="card-title text-blue-700">🚚 التوريدات وإدخالات المخزن (${supplies.length + mgrInbound.length})</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>مرجع</th><th>الجهة (مورد / المدير)</th><th>الأصناف بالتفصيل</th><th>الإجمالي</th><th>المدفوع</th><th>الوقت</th></tr></thead>
          <tbody>${supRows||'<tr><td colspan="6" class="text-center py-4 text-gray-400">لا توريدات أو إدخالات</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="card mb-4"><h3 class="card-title" style="color:#f59e0b;">↩️ المرتجعات (${rets.length})</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>مرتجع</th><th>مين رجّع / الفئة</th><th>الأصناف</th><th>القيمة</th><th>الطريقة</th><th>الوقت</th></tr></thead>
          <tbody>${retRows||'<tr><td colspan="6" class="text-center py-4 text-gray-400">لا مرتجعات</td></tr>'}</tbody>
        </table></div>
      </div>

      <div class="card"><h3 class="card-title text-red-600">💸 المصروفات (${exps.length})</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>البيان</th><th>البند</th><th>القيمة</th><th>الوقت</th></tr></thead>
          <tbody>${expRows||'<tr><td colspan="4" class="text-center py-4 text-gray-400">لا مصروفات</td></tr>'}</tbody>
        </table></div>
      </div>`;
  },

  /* ================== 9. مبيعات فقط ================== */
  repSales: () => {
    const S = Core.get(); const { inRange } = ReportsModule._range();
    const invs = SalesBook.invoices().filter(i=>inRange(i.date));
    const showProfits = Auth.hasPerm('showProfits');
    let tot=0, cogs=0, rows='';
    invs.forEach(inv=>{
      tot+=inv.total; let c=0; inv.items.forEach(it=>{const db=S.inventory.find(x=>x.id===it.id);const lc=(typeof it.buyPrice==='number'&&it.buyPrice>0)?it.buyPrice:(db?(db.buyPrice||0)*(it.factor||1):0);c+=it.qty*lc;}); cogs+=c;
      rows+=`<tr><td>${inv.isEdit?'✏️ تعديل ':''}#${inv.id}</td><td>${UI.esc(ReportsModule._custName(inv.customerId))}</td><td>${UI.cur(inv.total)}</td><td>${UI.cur(inv.paid)}</td>${showProfits?`<td>${UI.cur(inv.total-c)}</td>`:''}<td>${UI.dateTime(inv.date)}</td></tr>`;
    });
    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-green-600"><h3 class="card-title">💰 المبيعات (${SalesBook.count(invs)})</h3>
        <div class="grid grid-cols-3 gap-3 mb-4"><div class="p-3 bg-green-50"><div>الإجمالي</div><div class="text-xl">${UI.cur(tot)}</div></div><div class="p-3 bg-green-50"><div>المدفوع</div><div class="text-xl">${UI.cur(invs.reduce((a,i)=>a+i.paid,0))}</div></div>${showProfits?`<div class="p-3 bg-yellow-50"><div>الربح</div><div class="text-xl">${UI.cur(tot-cogs)}</div></div>`:''}</div>
        <div class="table-wrapper"><table><thead><tr><th>فاتورة</th><th>عميل</th><th>إجمالي</th><th>مدفوع</th>${showProfits?'<th>ربح</th>':''}<th>وقت</th></tr></thead><tbody>${rows||'<tr><td colspan="6">لا مبيعات</td></tr>'}</tbody></table></div>
      </div>`;
  },

  /* ================== 10. مصروفات فقط ================== */
  /* ============================================================
     💸 تقرير المصروفات (V10) — كل بند فلوسه كام وفى إيه وإمتى
     ============================================================ */
  MONTHS: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],

  _expPeriod: () => {
    const f = document.getElementById('rep_from')?.value, t = document.getElementById('rep_to')?.value;
    const day = (s, end) => { const d = new Date(s + 'T00:00:00'); if (end) d.setHours(23, 59, 59, 999); return d; };
    if (f) {
      const from = day(f), to = day(t || Core.todayLocal(), true);
      const len = to - from;
      const pTo = new Date(from.getTime() - 1), pFrom = new Date(pTo.getTime() - len);
      return { from, to, pFrom, pTo, label: `من ${Explain.date(from.toISOString())} لحد ${Explain.date(to.toISOString())}`, prevLabel: 'الفترة اللى قبلها' };
    }
    const ym = document.getElementById('rep_month')?.value || Core.localMonth();
    const [y, m] = ym.split('-').map(Number);
    const from = new Date(y, m - 1, 1), to = new Date(y, m, 0, 23, 59, 59, 999);
    const pFrom = new Date(y, m - 2, 1), pTo = new Date(y, m - 1, 0, 23, 59, 59, 999);
    const M = ReportsModule.MONTHS;
    return { from, to, pFrom, pTo, label: `شهر ${M[m - 1]} ${y}`, prevLabel: `${M[(m + 10) % 12]}` };
  },

  _expData: (from, to) => {
    const S = Core.get();
    const inR = (iso) => { const d = new Date(iso); return d >= from && d <= to; };
    const all = (S.expenses || []).filter(e => inR(e.date));
    return { biz: ReportsModule._bizExps(all), personal: ReportsModule._personalExps(all) };
  },

  repExpenses: () => {
    const P = ReportsModule._expPeriod();
    const cur = ReportsModule._expData(P.from, P.to);
    const prev = ReportsModule._expData(P.pFrom, P.pTo);
    const sum = (l) => Math.round(l.reduce((a, e) => a + (e.amount || 0), 0) * 100) / 100;
    const total = sum(cur.biz), prevTotal = sum(prev.biz), personalTotal = sum(cur.personal);
    const money = Explain.money;
    const diffTxt = (now, before) => {
      if (!before && !now) return '<span style="color:#94a3b8;">—</span>';
      if (!before) return '<span style="color:#b91c1c;">جديد</span>';
      const d = Math.round((now - before) * 100) / 100;
      if (Math.abs(d) < 0.01) return '<span style="color:#64748b;">نفس المبلغ</span>';
      const pct = Math.round(Math.abs(d) / before * 100);
      return d > 0 ? `<span style="color:#b91c1c;font-weight:800;">▲ زاد ${money(d)} (${pct}%)</span>`
                   : `<span style="color:#15803d;font-weight:800;">▼ قل ${money(-d)} (${pct}%)</span>`;
    };

    // 📂 التجميع حسب البند
    const groups = {};
    cur.biz.forEach(e => { const k = e.bucket || 'متنوع'; (groups[k] = groups[k] || []).push(e); });
    const prevBy = {};
    prev.biz.forEach(e => { const k = e.bucket || 'متنوع'; prevBy[k] = (prevBy[k] || 0) + (e.amount || 0); });
    const keys = Object.keys(groups).sort((a, b) => sum(groups[b]) - sum(groups[a]));
    const COLORS = ['#0f2a44', '#b45309', '#7c3aed', '#0e7490', '#be123c', '#15803d', '#475569', '#a16207', '#1d4ed8'];

    const summaryRows = keys.map((k, i) => {
      const t = sum(groups[k]), pct = total ? Math.round(t / total * 1000) / 10 : 0;
      return `<tr>
        <td style="font-weight:800;"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${COLORS[i % COLORS.length]};margin-inline-end:6px;"></span>${UI.esc(k)}</td>
        <td style="text-align:center;font-weight:900;">${money(t)}</td>
        <td style="text-align:center;">${groups[k].length} مرة</td>
        <td style="min-width:150px;"><div style="display:flex;align-items:center;gap:6px;"><div style="flex:1;height:9px;background:#eef2f7;border-radius:6px;overflow:hidden;">
          <div class="chart-fill" style="width:${pct}%;height:100%;background:${COLORS[i % COLORS.length]};"></div></div><span style="font-size:12px;font-weight:800;min-width:40px;">${pct}%</span></div></td>
        <td style="text-align:center;font-size:12.5px;">${diffTxt(t, prevBy[k] || 0)}</td>
      </tr>`;
    }).join('');
    // البنود اللى كانت الشهر اللى فات واختفت
    const gone = Object.keys(prevBy).filter(k => !groups[k]).map(k => `<tr style="opacity:.7;"><td>${UI.esc(k)}</td><td style="text-align:center;">0 ج</td><td style="text-align:center;">—</td><td></td><td style="text-align:center;font-size:12.5px;">${diffTxt(0, prevBy[k])}</td></tr>`).join('');

    const detail = keys.map((k, i) => {
      const list = groups[k].slice().sort((a, b) => new Date(a.date) - new Date(b.date));
      // 👥 المرتبات: مجموع كل اسم
      const byPayee = {};
      list.forEach(e => { if (e.payee) byPayee[e.payee] = (byPayee[e.payee] || 0) + e.amount; });
      const payeeBox = Object.keys(byPayee).length ? `
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">${Object.keys(byPayee).sort((a, b) => byPayee[b] - byPayee[a])
          .map(p => `<span class="badge" style="background:#eef2f7;color:#0f2a44;font-size:12px;">👤 ${UI.esc(p)}: <b>${money(byPayee[p])}</b></span>`).join('')}</div>` : '';
      return `
        <div class="card mb-3" style="border-right:5px solid ${COLORS[i % COLORS.length]};">
          <h3 class="card-title" style="display:flex;justify-content:space-between;align-items:center;">
            <span>📂 ${UI.esc(k)} <span style="font-size:12px;color:var(--text-secondary);">(${list.length} مرة)</span></span>
            <span style="font-weight:900;">${money(sum(list))}</span></h3>
          ${payeeBox}
          <div class="table-wrapper"><table>
            <thead><tr><th>التاريخ</th><th>البيان</th>${Object.keys(byPayee).length ? '<th>لمين</th>' : ''}<th>المبلغ</th><th>اتدفع منين</th><th>سجّله</th></tr></thead>
            <tbody>${list.map(e => `<tr>
              <td style="white-space:nowrap;font-size:12px;">${UI.esc(Explain.date(e.date))}</td>
              <td>${UI.esc(e.reason || '')}</td>
              ${Object.keys(byPayee).length ? `<td>${UI.esc(e.payee || '—')}</td>` : ''}
              <td style="font-weight:800;white-space:nowrap;">${money(e.amount)}</td>
              <td style="font-size:12px;">${UI.esc(e.payMethod ? PayMethods.shortName(e.payMethod) : 'كاش')}</td>
              <td style="font-size:12px;color:var(--text-secondary);">${UI.esc(e.by || '—')}</td></tr>`).join('')}</tbody>
          </table></div>
        </div>`;
    }).join('');

    const days = Math.max(1, Math.round((Math.min(P.to, new Date()) - P.from) / 86400000) + 1);
    document.getElementById('rep_content').innerHTML = `
      <div class="card mb-4" style="border-top:4px solid #0f2a44;">
        <h3 class="card-title">💸 تقرير المصروفات — ${UI.esc(P.label)}</h3>
        <div class="grid gap-3 text-center" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));">
          <div class="p-3 rounded" style="background:#0f2a44;color:#fff;"><div class="text-xs" style="color:#e8d9a8;">إجمالى المصروفات</div><div class="text-2xl font-black">${money(total)}</div>
            <div style="font-size:11px;opacity:.85;">${UI.esc(Explain.words(total))}</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">عدد المصروفات</div><div class="text-xl font-black">${cur.biz.length}</div></div>
          <div class="p-3 tint-yellow rounded"><div class="text-xs">متوسط اليوم</div><div class="text-xl font-black">${money(Math.round(total / days))}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">مقارنة بـ ${UI.esc(P.prevLabel)} (${money(prevTotal)})</div><div class="text-base">${diffTxt(total, prevTotal)}</div></div>
        </div>
      </div>
      <div class="card mb-4">
        <h3 class="card-title">📊 كل بند فلوسه كام</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>البند</th><th>المبلغ</th><th>اتصرف</th><th>نسبته</th><th>مقارنة بـ ${UI.esc(P.prevLabel)}</th></tr></thead>
          <tbody>${summaryRows || '<tr><td colspan="5" class="text-center py-6 text-gray-400">مفيش مصروفات فى الفترة دى</td></tr>'}${gone}</tbody>
          ${keys.length ? `<tfoot><tr style="font-weight:900;"><td>الإجمالى</td><td style="text-align:center;">${money(total)}</td><td style="text-align:center;">${cur.biz.length} مرة</td><td>100%</td><td style="text-align:center;">${diffTxt(total, prevTotal)}</td></tr></tfoot>` : ''}
        </table></div>
      </div>
      ${detail}
      <div class="card" style="background:var(--bg-elevated);font-size:13px;line-height:1.9;">
        ${personalTotal > 0 ? `👤 <b>مسحوبات صاحب المعرض</b> فى نفس الفترة: <b>${money(personalTotal)}</b> (${cur.personal.length} مرة) — مش محسوبة مصروفات ومابتتطرحش من الربح.<br>` : ''}
        📦 الدفع للموردين مش مصروف — تمن البضاعة بيتحسب فى الربح وقت ما تتباع، والدفعات بتظهر فى حساب كل مورد.
      </div>`;
  },


  /* ================== 11. فواتير المشتريات ================== */
  repPurchaseDetails: () => {
    const S = Core.get();
    const supplies = (S.supplies||[]).slice().reverse();
    if (!supplies.length) { document.getElementById('rep_content').innerHTML = '<div class="card text-center py-8">لا توجد توريدات</div>'; return; }
    let rows = '';
    supplies.forEach(sup => {
      const itemsRows = (sup.items||[]).map(it => `<tr><td>${UI.esc(it.name)}</td><td>${it.qty}</td><td>${UI.cur(it.buyPrice)}</td><td>${UI.cur(it.qty*it.buyPrice)}</td></tr>`).join('');
      rows += `<tr><td colspan="5" style="padding:0; border:none;">
        <div style="margin: 8px 0; border:1px solid var(--border); border-radius:8px; overflow:hidden;">
          <div style="background:var(--bg-elevated); padding:10px; display:flex; justify-content:space-between;">
            <strong>#${sup.id} - ${UI.esc(sup.supplierName||'—')}</strong>
            <span>${UI.dateTime(sup.date)}</span>
          </div>
          <div class="table-wrapper" style="border:none; margin:0;">
            <table>
              <thead><tr><th>الصنف</th><th>كمية</th><th>سعر الشراء</th><th>إجمالي</th></tr></thead>
              <tbody>${itemsRows}</tbody>
            </table>
          </div>
          <div style="display:flex; justify-content:space-around; padding:10px; background:var(--bg-surface);">
            <span>الإجمالي: <strong>${UI.cur(sup.total||0)}</strong></span>
            <span>المدفوع: <strong class="text-green-700">${UI.cur(sup.paid||0)}</strong></span>
            <span>المتبقي: <strong class="${(sup.total||0)-(sup.paid||0)>0?'text-red-600':'text-green-600'}">${UI.cur((sup.total||0)-(sup.paid||0))}</strong></span>
          </div>
        </div>
      </td></tr>`;
    });
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🚚 فواتير المشتريات</h3><div class="table-wrapper"><table><tbody>${rows}</tbody></table></div></div>`;
  },

  /* ================== 12. كشف حساب مورد (تراكمي) ================== */
  repSupplierStatement: () => {
    const S = Core.get();
    const id = parseInt(document.getElementById('rep_supplier')?.value);
    if (!id) { document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6 text-gray-400">اختر مورداً</div>'; return; }
    const c = Idx.person(id);
    if (!c) return;
    const { inRange } = ReportsModule._range();

    // نجمع كل الحركات: توريدات + سداد للمورد (من transactions)
    const movements = [];
    S.supplies.filter(sup => sup.supplierId === id && inRange(sup.date)).forEach(sup => {
      let items = (sup.items && sup.items.length > 0)
        ? sup.items.map(it => ({ name: it.name, qty: it.qty, buyPrice: it.buyPrice || it.unitCost || 0 }))
        : (sup.productName ? [{ name: sup.productName, qty: sup.qty, buyPrice: sup.buyPrice || sup.unitCost || sup.price || 0 }] : []);
      movements.push({ type:'supply', date:sup.date, id:sup.id, total:sup.total||0, paid:sup.paid||0, items });
    });
    // السداد للمورد (لو متسجّل في transactions)
    (c.transactions||[]).filter(tr => inRange(tr.date) && (tr.type||'').includes('سداد')).forEach(tr => {
      movements.push({ type:'payment', date:tr.date, total:0, paid:tr.paid||tr.total||0, title:tr.type });
    });

    if (!movements.length) { document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6">لا توجد حركات لهذا المورد في الفترة</div>'; return; }

    // ترتيب تصاعدي + رصيد جاري
    // الرصيد موجب = إحنا مدينين للمورد (عليك له)، السداد يقلله
    movements.sort((a,b)=>new Date(a.date)-new Date(b.date));
    let running = 0, totalSupplied = 0, totalPaid = 0;
    let rows = '';
    movements.forEach(mov => {
      let effect = '', detailHtml = '';
      if (mov.type === 'supply') {
        running += (mov.total || 0);        // التوريد يزيد اللي عليك للمورد
        running -= (mov.paid || 0);          // المدفوع وقت التوريد يقلله
        totalSupplied += mov.total || 0;
        totalPaid += mov.paid || 0;
        effect = `+${UI.cur(mov.total)} توريد${mov.paid>0?` − ${UI.cur(mov.paid)} دفعة`:''}`;
        detailHtml = mov.items.map(it => `• ${UI.esc(it.name)} ×${it.qty} (${UI.cur(it.buyPrice)} للوحدة)`).join('<br>') || '—';
      } else {
        running -= (mov.paid || 0);          // السداد يقلل اللي عليك
        totalPaid += mov.paid || 0;
        effect = `− ${UI.cur(mov.paid)} سداد`;
        detailHtml = `💵 ${UI.esc(mov.title||'سداد للمورد')}`;
      }
      running = Math.round(running * 100) / 100;
      const rbColor = running > 0.01 ? 'text-red-600' : running < -0.01 ? 'text-green-600' : '';
      const rbLabel = running > 0.01 ? `${UI.cur(running)} (عليك له)` : running < -0.01 ? `${UI.cur(Math.abs(running))} (له عندك)` : '0';
      const badge = mov.type === 'supply' ? '<span class="badge badge-blue">توريد</span>' : '<span class="badge badge-gold">سداد</span>';
      const title = mov.type === 'supply' ? `فاتورة توريد #${mov.id}` : (mov.title||'سداد');
      rows += `<tr>
        <td>${badge} ${title}<br><span style="font-size:11px;color:var(--text-secondary);">${UI.dateTime(mov.date)}</span></td>
        <td style="font-size:12px;line-height:1.6;">${detailHtml}</td>
        <td class="text-center">${UI.cur(mov.total||0)}</td>
        <td class="text-center text-green-700">${UI.cur(mov.paid||0)}</td>
        <td class="text-center" style="font-size:11px;color:var(--text-secondary);">${effect}</td>
        <td class="text-center font-black ${rbColor}" style="white-space:nowrap;">${rbLabel}</td>
      </tr>`;
    });

    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-blue-600">
        <div class="text-center mb-4">
          <div style="font-size:24px;font-weight:900;color:#FF6B35;">${UI.esc(S.settings.showroomName)}</div>
          <h3 class="card-title" style="border:none;margin-top:5px;">🚚 كشف حساب مورد: ${UI.esc(c.name)}</h3>
        </div>
        <div class="grid gap-3 mb-4 text-center" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="p-3 bg-blue-50 rounded"><div class="text-xs">عدد الحركات</div><div class="text-xl font-black">${movements.length}</div></div>
          <div class="p-3 bg-slate-50 rounded"><div class="text-xs">إجمالي التوريدات</div><div class="text-xl font-black">${UI.cur(totalSupplied)}</div></div>
          <div class="p-3 bg-green-50 rounded"><div class="text-xs">إجمالي المدفوع</div><div class="text-xl font-black text-green-700">${UI.cur(totalPaid)}</div></div>
          <div class="p-3 bg-red-50 rounded"><div class="text-xs">الرصيد النهائي</div><div class="text-xl font-black ${running>0?'text-red-700':'text-green-700'}">${UI.cur(Math.abs(running))}</div></div>
        </div>
        <div class="table-wrapper"><table>
          <thead><tr><th>الحركة + التاريخ</th><th width="28%">التفاصيل</th><th>الإجمالي</th><th>المدفوع</th><th>الأثر</th><th>الرصيد الجاري</th></tr></thead>
          <tbody>${rows}</tbody>
        </table></div>
        <div class="mt-3 p-3 rounded-lg" style="background:var(--bg-elevated);font-size:12px;color:var(--text-secondary);">
          💡 <strong>الرصيد الجاري:</strong> بيتحدّث بعد كل حركة. موجب (عليك له) = إنت مدين للمورد، سالب (له عندك) = دفعت له زيادة.
        </div>
      </div>`;
  },

  /* ================== 13. حركة صنف ================== */
  repProductMovement: () => {
    const S = Core.get();
    const pid = parseInt(document.getElementById('rep_movprod')?.value);
    if (!pid) { document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6 text-gray-400">اختر صنفاً</div>'; return; }
    const { inRange } = ReportsModule._range();
    const item = S.inventory.find(i=>i.id===pid);
    if (!item) return;
    const movements = [];

    // 1) الدخول: من التوريد (مورد) — نقرأ من supplies (فيها اسم المورد وسعر الشراء)
    S.supplies.filter(sup => inRange(sup.date)).forEach(sup => {
      const items = sup.items && sup.items.length ? sup.items : [{ name: sup.productName, qty: sup.qty, buyPrice: sup.buyPrice||sup.unitCost||sup.price||0 }];
      items.forEach(it => {
        if (it.name === item.name || it.id === pid) {
          movements.push({
            date: sup.date, type: 'دخول', via: 'مورد',
            source: UI.esc(sup.supplierName || 'مورد'),
            qty: it.qty, price: it.buyPrice || it.unitCost || 0,
            ref: `توريد #${sup.id}`
          });
        }
      });
    });

    // 2) الدخول: من المدير مباشرة — نقرأ من inbound اللي source=manager
    (S.inbound||[]).filter(b => inRange(b.date) && b.source === 'manager').forEach(b => {
      if (b.name === item.name) {
        movements.push({
          date: b.date, type: 'دخول', via: 'المدير',
          source: 'المدير (إدخال مباشر)',
          qty: b.qty, price: b.price || 0,
          ref: 'إدخال مخزن'
        });
      }
    });

    // 3) الخروج: البيع — بالعميل وسعر البيع
    SalesBook.invoices().filter(inv => inRange(inv.date)).forEach(inv => {
      (inv.items||[]).forEach(it => {
        if (it.id === pid) {
          movements.push({
            date: inv.date, type: 'بيع', via: 'عميل',
            source: UI.esc(ReportsModule._custName(inv.customerId)),
            qty: -it.qty, price: it.sellPrice,
            ref: inv.isEdit ? `تعديل فاتورة #${inv.id}` : `فاتورة #${inv.id}`
          });
        }
      });
    });

    // 4) الخروج: المرتجعات (لو رجع للمخزن) — تزيد الرصيد
    (S.returns||[]).filter(r => inRange(r.date)).forEach(r => {
      const retItems = (r.items && r.items.length) ? r.items : (r.productId ? [{ productId: r.productId, name: r.productName, qty: r.qty, sellPrice: r.amount/(r.qty||1) }] : []);
      retItems.forEach(it => {
        if (it.productId === pid || it.name === item.name) {
          movements.push({
            date: r.date, type: 'مرتجع', via: 'عميل',
            source: UI.esc(r.customerName || 'مرتجع نقدي'),
            qty: it.qty, price: it.sellPrice || 0,
            ref: `مرتجع #${r.id}`
          });
        }
      });
    });

    movements.sort((a,b)=>new Date(a.date)-new Date(b.date));

    let rows = '', balance = 0, depletedDate = null;
    movements.forEach(mov => {
      balance += mov.qty;
      // لو الرصيد وصل صفر بعد حركة خروج، نسجّل تاريخ النفاد
      if (balance <= 0 && mov.qty < 0 && !depletedDate) depletedDate = mov.date;
      if (balance > 0) depletedDate = null; // اتعبّى تاني

      const typeBadge = mov.type === 'دخول' ? 'badge-blue' : mov.type === 'مرتجع' ? 'badge-gold' : 'badge-green';
      const viaBadge = mov.via === 'المدير' ? '<span class="badge" style="background:#8b5cf6;color:white;font-size:10px;">المدير</span>'
                     : mov.via === 'مورد' ? '<span class="badge badge-blue" style="font-size:10px;">مورد</span>'
                     : '<span class="badge badge-green" style="font-size:10px;">عميل</span>';
      const qtyColor = mov.qty > 0 ? 'color:#16a34a;' : 'color:#dc2626;';
      const qtySign = mov.qty > 0 ? '+' : '';
      rows += `<tr>
        <td style="white-space:nowrap;font-size:12px;">${UI.dateTime(mov.date)}</td>
        <td><span class="badge ${typeBadge}">${mov.type}</span></td>
        <td>${viaBadge} ${mov.source}</td>
        <td style="font-weight:800;${qtyColor}">${qtySign}${Math.abs(mov.qty)}</td>
        <td>${UI.cur(mov.price)}</td>
        <td style="font-size:11px;color:var(--text-secondary);">${mov.ref}</td>
        <td style="font-weight:800;">${balance}</td>
      </tr>`;
    });

    // ملخص الدخول والخروج
    const totalIn = movements.filter(m=>m.qty>0).reduce((a,m)=>a+m.qty,0);
    const totalOut = movements.filter(m=>m.qty<0).reduce((a,m)=>a+Math.abs(m.qty),0);
    const firstEntry = movements.find(m=>m.type==='دخول');

    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-green-600">
        <h3 class="card-title">📦 حركة صنف: ${UI.esc(item.name)}</h3>

        <div class="grid gap-3 mb-4 text-center" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="p-3 tint-blue rounded"><div class="text-xs">إجمالي الداخل</div><div class="text-xl font-black">${totalIn}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">إجمالي الخارج</div><div class="text-xl font-black">${totalOut}</div></div>
          <div class="p-3 tint-green rounded"><div class="text-xs">الرصيد الحالي</div><div class="text-xl font-black">${item.qty}</div></div>
          ${firstEntry ? `<div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">أول دخول</div><div class="text-sm font-black mt-1">${UI.dateTime(firstEntry.date)}</div></div>` : ''}
        </div>

        ${depletedDate ? `<div class="tint-red p-3 rounded-lg mb-4" style="border-right:4px solid #dc2626;"><strong>⚠️ نفد الصنف من المخزن بتاريخ:</strong> ${UI.dateTime(depletedDate)}</div>` : ''}

        <div class="table-wrapper" style="max-width:100%;overflow-x:auto;">
          <table style="min-width:640px;">
            <thead><tr>
              <th>التاريخ</th><th>النوع</th><th>الجهة (مين)</th><th>الكمية</th><th>سعر الوحدة</th><th>المرجع</th><th>الرصيد</th>
            </tr></thead>
            <tbody>${rows||'<tr><td colspan="7" class="text-center py-6 text-gray-400">لا حركات في الفترة</td></tr>'}</tbody>
          </table>
        </div>
      </div>`;
  },

  /* ================== 14. أرباح وخسائر (مُصحَّح) ================== */
  repProfitLoss: () => {
    /* 🐛 V19.9.2: التقرير ده كان بيحسب التكلفة بنفسه وبينسى معامل الوحدة (الكرتونة
       فيها كام قطعة) — دلوقتى بياخد كل أرقامه من ProfitLedger.summary (نفس كارت الربح وسلّم الربح) */
    const { inRange } = ReportsModule._range();
    const P = ProfitLedger.summary(inRange);
    const totalSales = P.revenue, cogs = P.cogs, totalExps = P.expenses, totalRets = P.returnsLoss, wasteLoss = P.wasteLoss, net = P.net;
    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-green-600 mb-4">
        <h3 class="card-title">📊 الأرباح والخسائر</h3>
        <div class="grid grid-cols-6 gap-3 mb-4 text-center">
          <div class="p-3 tint-green rounded"><div class="text-xs">مبيعات</div><div class="text-xl">${UI.cur(totalSales)}</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">تكلفة</div><div class="text-xl">${UI.cur(cogs)}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">مصروفات</div><div class="text-xl">${UI.cur(totalExps)}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">ربح المرتجعات</div><div class="text-xl">${UI.cur(totalRets)}</div></div>
          <div class="p-3 tint-red rounded" style="cursor:pointer;" onclick="document.getElementById('rep_type').value='wastage';ReportsModule.onTypeChange();ReportsModule.generate()"><div class="text-xs">🗑️ خسائر الهالك وعجز الجرد</div><div class="text-xl">${UI.cur(wasteLoss)}</div></div>
          <div class="p-3 tint-yellow rounded"><div class="text-xs">صافي</div><div class="text-xl">${ProfitLedger.netText(net)}</div>${P.deposits > 0.004 ? `<div style="font-size:11px;">شامل 💰 عرابين محتجزة ${UI.cur(P.deposits)}</div>` : ''}${P.otherIncome > 0.004 ? `<div style="font-size:11px;">شامل 💡 إيراد تانى ${UI.cur(P.otherIncome)}</div>` : ''}</div>
        </div>
      </div>`;
  },

  /* ================== 15. أكثر العملاء ================== */
  repTopCustomers: () => {
    const S = Core.get(); const { inRange } = ReportsModule._range();
    const map={}; SalesBook.invoices().filter(i=>inRange(i.date)).forEach(inv=>{const n=ReportsModule._custName(inv.customerId); if(!map[n])map[n]={sales:0,count:0};map[n].sales+=inv.total;map[n].count+=inv.isEdit?0:1});
    const arr = Object.entries(map).map(([k,v])=>({name:k,...v})).sort((a,b)=>b.sales-a.sales);
    let rows=''; arr.forEach((c,i)=>{const medal=i===0?'🥇':i===1?'🥈':i===2?'🥉':(i+1);rows+=`<tr><td>${medal} ${UI.esc(c.name)}</td><td>${c.count}</td><td>${UI.cur(c.sales)}</td></tr>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🏆 أكثر العملاء</h3><div class="table-wrapper"><table><thead><tr><th>العميل</th><th>فواتير</th><th>تعامل</th></tr></thead><tbody>${rows||'<tr><td colspan="3">لا بيانات</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 16. المنتجات ================== */
  repProducts: () => {
    const S = Core.get(); const { inRange } = ReportsModule._range();
    const map={}; SalesBook.invoices().filter(i=>inRange(i.date)).forEach(inv=>inv.items.forEach(it=>{if(!map[it.id])map[it.id]={name:it.name,qty:0,rev:0};map[it.id].qty+=it.qty;map[it.id].rev+=it.qty*it.sellPrice}));
    S.inventory.forEach(it=>{if(!map[it.id])map[it.id]={name:it.name,qty:0,rev:0}});
    const arr = Object.values(map).sort((a,b)=>b.qty-a.qty);
    if(!arr.length){document.getElementById('rep_content').innerHTML='<div class="card text-center py-6">لا منتجات</div>';return;}
    const maxQ=Math.max(...arr.map(a=>a.qty),1);
    let bars=''; arr.forEach((p,i)=>{const pct=Math.max((p.qty/maxQ)*100,2);bars+=`<div class="chart-row"><div class="chart-label">${UI.esc(p.name)}</div><div class="chart-track"><div class="chart-fill ${i===0?'top':'mid'}" style="width:${pct}%">${p.qty}</div></div></div>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">📦 المنتجات</h3><div class="chart-wrap">${bars}</div></div>`;
  },

  /* ================== 17. جرد المخزن ================== */
  repInventoryAudit: () => {
    const S = Core.get();
    const items = S.inventory.filter(i=>i.qty>0).sort((a,b)=>b.qty*b.buyPrice-a.qty*a.buyPrice);
    if(!items.length){document.getElementById('rep_content').innerHTML='<div class="card text-center py-6">لا أصناف</div>';return;}
    let rows=''; let totalVal=0, totalQty=0;
    items.forEach((i,idx)=>{const val=i.qty*i.buyPrice;totalVal+=val;totalQty+=i.qty;rows+=`<tr><td>${idx+1}</td><td>${UI.esc(i.name)}</td><td>${i.qty}</td><td>${UI.cur(i.buyPrice)}</td><td>${UI.cur(val)}</td></tr>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">📋 جرد المخزن</h3><div class="grid grid-cols-3 gap-3 mb-4"><div class="p-3 bg-blue-50"><div>أصناف</div><div>${items.length}</div></div><div class="p-3 bg-gold-dim"><div>قطع</div><div>${totalQty}</div></div><div class="p-3 tint-blue"><div>القيمة</div><div>${UI.cur(totalVal)}</div></div></div><div class="table-wrapper"><table><thead><tr><th>#</th><th>صنف</th><th>كمية</th><th>تكلفة</th><th>قيمة</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  },

  /* ================== 18. غير نشطين ================== */
  repInactive: () => {
    const S = Core.get();
    const days = parseInt(document.getElementById('rep_days')?.value)||30;
    const cutoff = Date.now()-days*86400000;
    const arr = S.customers.map(c=>({c,last:Math.max(...(c.transactions||[]).map(t=>new Date(t.date).getTime()),new Date(c.createdAt).getTime())})).filter(x=>x.last<cutoff).sort((a,b)=>a.last-b.last);
    let rows=''; arr.forEach(x=>{const idle=Math.floor((Date.now()-x.last)/86400000);rows+=`<tr><td>${UI.esc(x.c.name)}</td><td>${UI.esc(x.c.phone||'-')}</td><td>${idle} يوم</td><td>${UI.dateTime(new Date(x.last).toISOString())}</td><td class="${ReportsModule._balCls(x.c.id)}">${ReportsModule._balTxt(x.c.id)}</td></tr>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">😴 غير نشطين (${arr.length})</h3><div class="table-wrapper"><table><thead><tr><th>اسم</th><th>هاتف</th><th>خمول</th><th>آخر نشاط</th><th>الرصيد</th></tr></thead><tbody>${rows||'<tr><td colspan="5">الكل نشطون</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 19. المديونيين ================== */
  repDebtors: () => {
    const S = Core.get();
    // V10: الرصيد من الكشف الموحّد (مش c.debt القديم)
    const bal = (c) => (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0);
    const list = S.customers.filter(c => c.type !== Core.SUPPLIER_TYPE).map(c => ({ c, b: bal(c) })).filter(x => x.b > 0.01).sort((a, b) => b.b - a.b);
    let rows=''; list.forEach(({ c, b })=>{rows+=`<tr><td><strong>${UI.esc(c.name)}</strong>${c.archived ? ' <span class="badge">📦</span>' : ''}</td><td>${c.type ? `<span class="badge badge-gold">${UI.esc(c.type)}</span>` : '—'}</td><td>${UI.esc(c.phone||'-')}</td><td>${UI.cur(b)}</td><td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="Person.open(${c.id})">📒</button> ${c.phone?`<button class="btn btn-secondary btn-sm" onclick="CRMModule.waStatement(${c.id})">📲</button>`:''}</td></tr>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">💰 المديونيين (${list.length})</h3><div class="p-4 bg-red-50 rounded mb-4"><strong>${UI.cur(list.reduce((a,x)=>a+x.b,0))}</strong></div><div class="table-wrapper"><table><thead><tr><th>اسم</th><th>فئة</th><th>هاتف</th><th>دين</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="5">لا مديونين</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 🗑️ الهالك وعجز الجرد ================== */
  repWastage: () => {
    const { inRange } = ReportsModule._range(), M = Explain.money;
    const list = (typeof Wastage !== 'undefined' ? Wastage.all() : []).filter(w => !w.cancelled && inRange(w.date)).sort((a, b) => new Date(b.date) - new Date(a.date));
    const loss = list.filter(w => w.value > 0).reduce((a, w) => a + w.value, 0), gain = -list.filter(w => w.value < 0).reduce((a, w) => a + w.value, 0);
    const group = (key) => { const g = {}; list.forEach(w => { const k = key(w); g[k] = (g[k] || 0) + w.value; }); return Object.entries(g).sort((a, b) => b[1] - a[1]); };
    const byItem = group(w => w.name), byReason = group(w => w.kind === 'countOver' ? 'زيادة جرد' : (w.reason || 'تانى'));
    const kindL = { waste: '🗑️ هالك', countShort: '📋 عجز جرد', countOver: '📋 زيادة جرد' };
    const tbl = (rows, h) => `<div class="table-wrapper"><table><thead><tr><th>${h}</th><th>القيمة</th></tr></thead><tbody>${rows.map(([k, v]) => `<tr><td><b>${UI.esc(k)}</b></td><td style="font-weight:800;color:${v > 0 ? '#b91c1c' : '#15803d'};">${M(Math.abs(v))}${v < 0 ? ' (زيادة)' : ''}</td></tr>`).join('') || '<tr><td colspan="2">مفيش</td></tr>'}</tbody></table></div>`;
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🗑️ الهالك وعجز الجرد</h3>
      <div class="grid grid-cols-3 gap-3 mb-3 text-center">
        <div class="p-3 tint-red rounded"><div class="text-xs">خسارة (بالتكلفة)</div><div class="text-xl font-black">${M(loss)}</div></div>
        <div class="p-3 tint-green rounded"><div class="text-xs">زيادة جرد</div><div class="text-xl font-black">${M(gain)}</div></div>
        <div class="p-3 tint-yellow rounded"><div class="text-xs">الصافى اللى اتطرح من الربح</div><div class="text-xl font-black">${M(loss - gain)}</div></div></div>
      <div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px;">بيتحسب بمتوسط التكلفة (مش بسعر البيع) ومافيهوش فلوس خرجت من الخزنة — البضاعة كان اتدفع تمنها قبل كده.</div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">${tbl(byItem, '📦 حسب الصنف')}${tbl(byReason, '❓ حسب السبب')}</div>
      <div class="table-wrapper"><table><thead><tr><th>التاريخ</th><th>النوع</th><th>الصنف</th><th>الكمية</th><th>السبب</th><th>القيمة</th><th>مين</th></tr></thead><tbody>
        ${list.map(w => `<tr><td>${UI.esc(Explain.date(w.date))}</td><td>${kindL[w.kind] || w.kind}</td><td>${UI.esc(w.name)}</td><td>${UI.qty(Math.abs(w.qty))} ${UI.esc(w.unit || '')}</td><td>${UI.esc(w.reason || '')}${w.note ? `<div style="font-size:11px;color:var(--text-secondary);">📝 ${UI.esc(w.note)}</div>` : ''}</td><td style="font-weight:800;">${M(Math.abs(w.value))}</td><td>${UI.esc(w.by || '')}</td></tr>`).join('') || '<tr><td colspan="7">مفيش هالك فى الفترة دى</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 🤝 التعاملات بدون بضاعة (كان اسمها السلف) ================== */
  repLoans: () => {
    const S = Core.get(), M = Explain.money;
    const rows = [], per = {};
    (S.customers || []).forEach(c => {
      ContactLedger.getStatement(c.id).filter(e => (e.type === 'loanIn' || e.type === 'loanOut') && !e.cancelled).forEach(e => {
        const v = (e._debit || 0) - (e._credit || 0);   // + عليه لينا • − ليه عندنا
        per[c.id] = (per[c.id] || 0) + v;
        rows.push({ c, e, v });
      });
    });
    const owedToUs = Object.values(per).filter(v => v > 0.01).reduce((a, v) => a + v, 0);
    const weOwe = -Object.values(per).filter(v => v < -0.01).reduce((a, v) => a + v, 0);
    const people = Object.keys(per).map(id => ({ c: Idx.person(+id), v: per[id] })).filter(x => Math.abs(x.v) > 0.01).sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
    rows.sort((a, b) => new Date(b.e.date) - new Date(a.e.date));
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">🤝 التعاملات بدون بضاعة</h3>
      <div class="grid grid-cols-2 gap-3 mb-4">
        <div class="p-3 tint-red rounded"><div class="text-xs">فلوس اديناها (لينا عند الناس)</div><div class="text-xl font-black">${M(owedToUs)}</div></div>
        <div class="p-3 tint-green rounded"><div class="text-xs">فلوس استلمناها (علينا للناس)</div><div class="text-xl font-black">${M(weOwe)}</div></div></div>
      <div style="font-size:12px;color:var(--text-secondary);margin-bottom:8px;">التعامل بدون بضاعة جزء من حساب الشخص (رصيد واحد) — هنا بتشوفه لوحده.</div>
      <div class="table-wrapper mb-4"><table><thead><tr><th>الاسم</th><th>الصافى</th><th class="hide-print"></th></tr></thead><tbody>
        ${people.map(x => `<tr><td><b>${UI.esc(x.c ? x.c.name : '')}</b></td><td style="font-weight:800;color:${x.v > 0 ? '#b91c1c' : '#15803d'};">${x.v > 0 ? 'متبقى عليه ' + M(x.v) : 'له عندنا ' + M(-x.v)}</td><td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="Person.open(${x.c ? x.c.id : 0},'loans')">📒</button></td></tr>`).join('') || '<tr><td colspan="3">مفيش تعاملات بدون بضاعة مفتوحة</td></tr>'}</tbody></table></div>
      <div class="table-wrapper"><table><thead><tr><th>التاريخ</th><th>الاسم</th><th>الحركة</th><th>المبلغ</th><th>📝</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${UI.esc(Explain.date(r.e.date))}</td><td>${UI.esc(r.c.name)}</td><td>${r.e.type === 'loanIn' ? '📥 استلمنا منه' : '📤 اديناله'}${r.e.meta && r.e.meta.kindLabel ? ' (' + UI.esc(r.e.meta.kindLabel) + ')' : ''}</td><td>${M(Math.abs(r.v))}</td><td>${UI.esc(r.e.note || '')}</td></tr>`).join('') || '<tr><td colspan="5">مفيش</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 20. أعمار الديون (مُصحَّح) ================== */
  repAging: () => {
    const S = Core.get(); const now = new Date();
    const aging={30:0,60:0,90:0,over:0};
    const details={};
    S.invoices.forEach(inv0=>{
      const cur = InvoiceBook.current(inv0); const inv = cur ? { ...inv0, total: cur.total, paid: cur.paid } : inv0;   // ✏️ V19.6
      const remaining = Math.max(0, (inv.total + (inv.oldDebt||0)) - (inv.paid||0));
      if (remaining <= 0) return;
      const age=Math.floor((now-new Date(inv.date))/(1000*60*60*24));
      let cat='over'; if(age<=30)cat='30'; else if(age<=60)cat='60'; else if(age<=90)cat='90';
      aging[cat]+=remaining;
      const cust=ReportsModule._custName(inv.customerId);
      if(!details[cust])details[cust]={30:0,60:0,90:0,over:0};
      details[cust][cat]+=remaining;
    });
    let rows=''; Object.keys(details).forEach(name=>{const d=details[name];rows+=`<tr><td>${UI.esc(name)}</td><td>${UI.cur(d[30])}</td><td>${UI.cur(d[60])}</td><td>${UI.cur(d[90])}</td><td>${UI.cur(d.over)}</td></tr>`});
    document.getElementById('rep_content').innerHTML = `<div class="card"><h3 class="card-title">📆 أعمار الديون</h3><div class="grid grid-cols-4 gap-3 mb-4"><div class="p-3 bg-red-50"><div>≤30</div><div>${UI.cur(aging[30])}</div></div><div class="p-3 bg-red-50"><div>31-60</div><div>${UI.cur(aging[60])}</div></div><div class="p-3 bg-red-50"><div>61-90</div><div>${UI.cur(aging[90])}</div></div><div class="p-3 bg-red-50"><div>>90</div><div>${UI.cur(aging.over)}</div></div></div><div class="table-wrapper"><table><thead><tr><th>العميل</th><th>≤30</th><th>31-60</th><th>61-90</th><th>>90</th></tr></thead><tbody>${rows||'<tr><td colspan="5">لا ديون</td></tr>'}</tbody></table></div></div>`;
  },

  /* ================== 21. ديوني للموردين (مُصحَّح) ================== */
  repMyDebts: () => {
    const S = Core.get();
    const owed = S.customers
      .filter(c => {
        if (typeof SuppliersLedger !== 'undefined') {
          return SuppliersLedger.calculateBalance(c.id) > 0;
        }
        return (c.supplierDebt || 0) > 0;
      })
      .sort((a,b) => {
        const balA = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(a.id) : (a.supplierDebt||0);
        const balB = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(b.id) : (b.supplierDebt||0);
        return balB - balA;
      });
    const total = owed.reduce((a,c) => {
      const bal = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(c.id) : (c.supplierDebt||0);
      return a + bal;
    }, 0);
    let rows = '';
    owed.forEach(c => {
      const bal = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(c.id) : (c.supplierDebt||0);
      const lastSup = S.supplies.filter(p => p.supplierId === c.id).sort((a,b) => new Date(b.date)-new Date(a.date))[0];
      rows += `<tr>
        <td><strong>${UI.esc(c.name)}</strong></td>
        <td><span class="badge badge-gold">${UI.esc(c.type)}</span></td>
        <td>${UI.esc(c.phone) || '-'}</td>
        <td>${UI.esc(c.address) || '-'}</td>
        <td class="text-red-600 font-bold">${UI.cur(bal)}</td>
        <td>${lastSup ? UI.dateOnly(lastSup.date) : '-'}</td>
        <td class="hide-print">
          <button class="btn btn-secondary btn-sm" onclick="SuppliersModule.openStatement(${c.id})">🧾</button>
          ${c.phone ? SendKit.btns({ fn: 'SuppliersModule.waStatement', args: c.id, doc: 'statement', cid: c.id, small: true }) : ''}
        </td>
      </tr>`;
    });
    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-blue-600">
        <h3 class="card-title text-blue-700">🚚 تقرير الديون اللي عليّ — للموردين</h3>
        <div class="grid grid-cols-3 gap-3 mb-4 text-center">
          <div class="p-3 bg-blue-50 rounded"><div class="text-xs">عدد الموردين</div><div class="text-xl font-black">${owed.length}</div></div>
          <div class="p-3 bg-red-50 rounded"><div class="text-xs">إجمالي اللي عليّ</div><div class="text-xl font-black">${UI.cur(total)}</div></div>
          <div class="p-3 bg-yellow-50 rounded"><div class="text-xs">متوسط الدين</div><div class="text-xl font-black">${UI.cur(owed.length ? total/owed.length : 0)}</div></div>
        </div>
        <div class="table-wrapper"><table>
          <thead><tr><th>المورد</th><th>الفئة</th><th>الهاتف</th><th>العنوان</th><th>عليّ له</th><th>آخر توريد</th><th class="hide-print">إجراء</th></tr></thead>
          <tbody>${rows || '<tr><td colspan="7">لا يوجد ديون للموردين</td></tr>'}</tbody>
        </table></div>
      </div>`;
  },

  /* ================== 22. تقرير المرتجعات ================== */
  /* ================== 💳 تقرير طرق التحصيل والخزن ================== */
  repPayMethods: () => {
    const S = Core.get();
    const { inRange } = ReportsModule._range();
    if (typeof PayMethods === 'undefined' || typeof CashLedger === 'undefined') {
      document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6">نظام طرق التحصيل غير متاح</div>';
      return;
    }

    // إجماليات الفترة لكل طريقة
    const perMethod = {};
    const moves = [];
    (S.cashMoves || []).forEach(m => {
      const mid = CashLedger._methodOf(m);
      if (mid === null) return;
      if (!inRange(m.date)) return;
      const dir = m.dir || (m.kind === 'supplier-payment' ? 'out' : 'in');
      const amt = parseFloat(m.amount) || 0;
      if (!perMethod[mid]) perMethod[mid] = { in: 0, out: 0, count: 0 };
      perMethod[mid][dir] += amt;
      perMethod[mid].count++;
      moves.push({ ...m, _dir: dir, _mid: mid });
    });
    moves.sort((a, b) => new Date(b.date) - new Date(a.date));

    let sumRows = '';
    let totIn = 0, totOut = 0, totBal = 0;
    PayMethods.active().forEach(pm => {
      const t = perMethod[pm.id] || { in: 0, out: 0, count: 0 };
      const bal = PayMethods.getBalance(pm.id);
      totIn += t.in; totOut += t.out; totBal += bal;
      sumRows += `<tr>
        <td>${pm.icon} <strong>${UI.esc(pm.name)}</strong></td>
        <td style="text-align:center;">${t.count}</td>
        <td style="text-align:center;color:var(--green);font-weight:800;">${UI.cur(t.in)}</td>
        <td style="text-align:center;color:var(--red);font-weight:800;">${UI.cur(t.out)}</td>
        <td style="text-align:center;font-weight:900;">${UI.cur(t.in - t.out)}</td>
        <td style="text-align:center;font-weight:900;color:${pm.color};">${UI.cur(bal)}</td>
      </tr>`;
    });

    let moveRows = '';
    moves.slice(0, 200).forEach(m => {
      moveRows += `<tr>
        <td style="font-size:12px;">${UI.esc(m.description || m.type || '—')}</td>
        <td style="text-align:center;">${PayMethods.badge(m._mid)}</td>
        <td style="text-align:center;">${m._dir === 'in' ? `<span style="color:var(--green);font-weight:800;">+${UI.cur(m.amount)}</span>` : `<span style="color:var(--red);font-weight:800;">−${UI.cur(m.amount)}</span>`}</td>
        <td style="text-align:center;font-size:11px;">${UI.dateTime(m.date)}</td>
      </tr>`;
    });

    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 mb-4" style="border-top-color:#2563EB;">
        <h3 class="card-title" style="color:#2563EB;">💳 طرق التحصيل والخزن</h3>
        <div class="grid grid-cols-3 gap-3 mb-4 text-center">
          <div class="p-3 tint-green rounded"><div class="text-xs">وارد الفترة</div><div class="text-xl font-black">${UI.cur(totIn)}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">صادر الفترة</div><div class="text-xl font-black">${UI.cur(totOut)}</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">إجمالي الفلوس حالياً</div><div class="text-xl font-black">${UI.cur(totBal)}</div></div>
        </div>
        <div class="table-wrapper"><table>
          <thead><tr><th>الحساب</th><th style="text-align:center;">حركات</th><th style="text-align:center;">وارد</th><th style="text-align:center;">صادر</th><th style="text-align:center;">صافي الفترة</th><th style="text-align:center;">الرصيد الحالي (للمطابقة)</th></tr></thead>
          <tbody>${sumRows}</tbody>
        </table></div>
        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;font-size:11px;color:var(--text-secondary);margin-top:10px;line-height:1.7;">
          💡 <strong>المطابقة (Reconciliation):</strong> قارن "الرصيد الحالي" لكل محفظة بالرصيد الفعلي على الموبايل/التطبيق — لو فيه فرق يبقى فيه حركة ناقصة أو زيادة.
        </div>
      </div>
      <div class="card">
        <h3 class="card-title">📋 حركات الفترة بالتفصيل (${moves.length}${moves.length > 200 ? ' — معروض أحدث 200' : ''})</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>البيان</th><th style="text-align:center;">الحساب</th><th style="text-align:center;">المبلغ</th><th style="text-align:center;">التوقيت</th></tr></thead>
          <tbody>${moveRows || '<tr><td colspan="4" class="text-center py-4 text-gray-400">لا حركات في الفترة</td></tr>'}</tbody>
        </table></div>
      </div>`;
  },

  /* ============================================================
     💎 حساب ربح الفاتورة — مصدر واحد لكل تقارير الأرباح
     ============================================================
     الربح = (سعر البيع − سعر الشراء) × الكمية لكل صنف.
     بنعتمد على سعر الشراء المحفوظ فى الفاتورة نفسها (وقت البيع)،
     ولو مش موجود نرجع لسعر الشراء الحالى من المخزن.
     ده مبدأ محاسبى مهم: التكلفة تتجمّد وقت البيع — لأن لو المورد
     غيّر سعره بكرة، أرباح فواتير امبارح ماتتغيرش بأثر رجعى.
     ============================================================ */
  _invoiceProfit: (inv) => ProfitLedger.invoiceProfit(inv),   // ☁️ V20: اتنقلت لـ ProfitLedger (نفس الحسبة فى التطبيق)

  // 🎨 جدول فواتير بأرباحها (مشترك بين التقريرين)
  _profitTable: (invs, showCustomer) => {
    const S = Core.get();
    let rows = '';
    let tRev = 0, tCost = 0, tNet = 0, tRet = 0;
    invs.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(inv => {
      const P = ReportsModule._invoiceProfit(inv);
      tRev += P.revenue; tCost += P.cost; tNet += P.net; tRet += P.returnedProfit;
      const items = Bundles.view(inv.items).map(it => `${UI.esc(it.name)} ×${UI.qty(it.qty)}`).join('، ');
      const color = P.net >= 0 ? 'var(--green)' : 'var(--red)';
      rows += `<tr>
        <td style="font-weight:800;">${inv.isEdit ? '✏️ تعديل ' : ''}#${inv.id}</td>
        ${showCustomer ? `<td style="font-size:12px;">${UI.esc(inv.customerName || ReportsModule._custName(inv.customerId))}</td>` : ''}
        <td style="font-size:11px;color:var(--text-secondary);max-width:230px;">${items}</td>
        <td style="text-align:center;font-weight:700;">${UI.cur(P.revenue)}</td>
        <td style="text-align:center;color:var(--text-secondary);">${UI.cur(P.cost)}</td>
        ${tRet || P.returnedProfit ? `<td style="text-align:center;color:var(--red);">${P.returnedProfit ? '−' + UI.cur(P.returnedProfit) : '—'}</td>` : ''}
        <td style="text-align:center;font-weight:900;color:${color};">${UI.cur(P.net)}</td>
        <td style="text-align:center;font-size:11px;color:var(--text-secondary);">${P.margin}%</td>
        <td style="text-align:center;font-size:11px;">${(inv.payments && inv.payments.length) ? UI.esc(PayMethods.describePayments(inv.payments)) : UI.cur(inv.paid || 0)}</td>
        <td style="text-align:center;font-size:11px;color:var(--text-secondary);">${UI.dateTime(inv.date)}</td>
      </tr>`;
    });
    const anyRet = tRet > 0.001;
    return {
      rows, totalRevenue: Math.round(tRev * 100) / 100, totalCost: Math.round(tCost * 100) / 100,
      totalNet: Math.round(tNet * 100) / 100, totalReturned: Math.round(tRet * 100) / 100,
      header: `<tr>
        <th>الفاتورة</th>
        ${showCustomer ? '<th>العميل</th>' : ''}
        <th>الأصناف</th>
        <th style="text-align:center;">البيع</th>
        <th style="text-align:center;">التكلفة</th>
        ${anyRet ? '<th style="text-align:center;">مرتجع</th>' : ''}
        <th style="text-align:center;">صافى الربح</th>
        <th style="text-align:center;">الهامش</th>
        <th style="text-align:center;">التحصيل</th>
        <th style="text-align:center;">التوقيت</th>
      </tr>`
    };
  },

  /* ================== 💎 أرباح اليوم ================== */
  repTodayProfit: () => {
    const S = Core.get();
    const day = document.getElementById('rep_day')?.value || Core.todayLocal();
    const invs = SalesBook.invoices().filter(v => v.date && Core.localDate(v.date) === day);   // 🕛 V19.9 (P3-1)
    const T = ReportsModule._profitTable(invs, true);

    // مصروفات اليوم (شغل فقط — السحب الشخصى مش تكلفة)
    const dayExp = (S.expenses || [])
      .filter(e => e.date && Core.localDate(e.date) === day && (e.kind || 'business') === 'business')
      .reduce((a, e) => a + (parseFloat(e.amount) || 0), 0);
    const netAfterExp = Math.round((T.totalNet - dayExp) * 100) / 100;

    document.getElementById('rep_content').innerHTML = `
      <div class="card mb-4" style="border-top:4px solid #16a34a;">
        <h3 class="card-title" style="color:#16a34a;">💎 أرباح يوم ${day}</h3>
        <div class="grid gap-3 text-center mb-4" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="p-3 tint-blue rounded"><div class="text-xs">عدد الفواتير</div><div class="text-xl font-black">${SalesBook.count(invs)}</div></div>
          <div class="p-3 tint-green rounded"><div class="text-xs">إجمالي المبيعات</div><div class="text-xl font-black">${UI.cur(T.totalRevenue)}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">تكلفة البضاعة</div><div class="text-xl font-black">${UI.cur(T.totalCost)}</div></div>
          ${T.totalReturned > 0.001 ? `<div class="p-3 tint-red rounded"><div class="text-xs">ربح ضاع بالمرتجع</div><div class="text-xl font-black">−${UI.cur(T.totalReturned)}</div></div>` : ''}
          <div class="p-3 tint-green rounded" style="border:2px solid #16a34a;"><div class="text-xs">💎 مجمل الربح</div><div class="text-2xl font-black">${UI.cur(T.totalNet)}</div></div>
          <div class="p-3 tint-red rounded"><div class="text-xs">مصروفات اليوم</div><div class="text-xl font-black">${UI.cur(dayExp)}</div></div>
          <div class="p-3 rounded" style="background:${netAfterExp >= 0 ? 'var(--green)' : 'var(--red)'};color:#fff;"><div class="text-xs" style="color:#fff;opacity:.9;">الصافى بعد المصروفات</div><div class="text-2xl font-black" style="color:#fff;">${UI.cur(netAfterExp)}</div></div>
        </div>
        <div class="table-wrapper"><table>
          <thead>${T.header}</thead>
          <tbody>${T.rows || '<tr><td colspan="10" class="text-center py-6 text-gray-400">لا فواتير في هذا اليوم</td></tr>'}</tbody>
        </table></div>
      </div>`;
  },

  /* ================== 🔍 الربح من عميل معيّن ================== */
  _cpSelected: null,
  repCustomerProfit: () => {
    document.getElementById('rep_content').innerHTML = `
      <div class="card mb-4" style="border-top:4px solid #7c3aed;">
        <h3 class="card-title" style="color:#7c3aed;">🔍 الربح من عميل معيّن</h3>
        <input type="text" id="cp_search" class="form-input" placeholder="🔍 اكتب اسم العميل أو رقمه..."
               autocomplete="off" style="font-size:15px;font-weight:700;color:var(--text-primary);"
               oninput="ReportsModule._cpRenderList()">
        <div id="cp_list" style="margin-top:10px;max-height:300px;overflow-y:auto;"></div>
      </div>
      <div id="cp_result"></div>`;
    ReportsModule._cpRenderList();
    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attachById('cp_search', { dropdown: false, items: SmartSearch.cached(() => SmartSearch.sources.customers()) });
    }
    setTimeout(() => document.getElementById('cp_search')?.focus(), 100);
  },

  _cpRenderList: () => {
    const box = document.getElementById('cp_list');
    if (!box) return;
    const S = Core.get();
    const cpEl = document.getElementById('cp_search');
    const q = (cpEl ? ((typeof SmartSearch !== 'undefined') ? SmartSearch.typed(cpEl) : cpEl.value) : '').trim().toLowerCase();

    // ترتيب حسب عدد الفواتير (الأكتر تعاملاً الأول)
    const counts = {};
    (S.invoices || []).forEach(v => { counts[v.customerId] = (counts[v.customerId] || 0) + 1; });

    const list = (S.customers || [])
      .filter(c => !q || ((typeof SmartSearch !== 'undefined')
        ? SmartSearch.matches(q, [c.name, c.phone])
        : ((c.name || '').toLowerCase().includes(q) || String(c.phone || '').includes(q))))
      .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0))
      .slice(0, 50);

    // العميل النقدى كمان له أرباح
    const cashCount = counts[0] || 0;
    let head = '';
    if ((!q || 'نقدي فوري نقدى'.includes(q)) && cashCount) {
      head = `<div onclick="ReportsModule._cpPick(0)" style="padding:11px 13px;margin-bottom:7px;border:1.5px solid #cbd5e1;background:#f1f5f9;border-radius:10px;cursor:pointer;display:flex;justify-content:space-between;">
        <span style="font-weight:900;color:#0f172a;">💵 عميل نقدي فورى</span>
        <span style="font-size:12px;color:#475569;font-weight:700;">${cashCount} فاتورة</span>
      </div>`;
    }

    box.innerHTML = head + (list.map(c => {
      const n = counts[c.id] || 0;
      return `<div onclick="ReportsModule._cpPick(${c.id})"
        style="padding:11px 13px;margin-bottom:7px;border:1.5px solid #cbd5e1;background:#f8fafc;border-radius:10px;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:10px;"
        onmouseover="this.style.filter='brightness(0.95)'" onmouseout="this.style.filter=''">
        <div style="min-width:0;">
          <div style="font-weight:900;font-size:14px;color:#0f172a;">${UI.esc(c.name)}</div>
          <div style="font-size:11px;color:#475569;">${UI.esc(c.phone || 'بدون رقم')} • ${UI.esc(c.type || 'غير مصنّف')}</div>
        </div>
        <span style="font-size:12px;color:#475569;font-weight:800;white-space:nowrap;">${n} فاتورة</span>
      </div>`;
    }).join('') || (head ? '' : '<div style="text-align:center;padding:22px;color:var(--text-secondary);">لا يوجد عملاء مطابقين</div>'));
  },

  _cpPick: (custId) => {
    const S = Core.get();
    ReportsModule._cpSelected = custId;
    const name = custId > 0 ? (S.customers.find(c => c.id === custId)?.name || 'محذوف') : 'عميل نقدي فورى';
    const invs = SalesBook.invoices().filter(v => v.customerId === custId);
    const T = ReportsModule._profitTable(invs, false);

    const first = invs.length ? invs.slice().sort((a, b) => new Date(a.date) - new Date(b.date))[0].date : null;
    const _n = SalesBook.count(invs);
    const avg = _n ? Math.round((T.totalNet / _n) * 100) / 100 : 0;
    const bal = (custId > 0 && typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(custId) : 0;
    const info = (typeof ContactLedger !== 'undefined') ? ContactLedger.interpretBalance(bal) : null;

    document.getElementById('cp_result').innerHTML = `
      <div class="card" style="border-top:4px solid #7c3aed;">
        <h3 class="card-title" style="color:#7c3aed;">💎 أرباحنا من: ${UI.esc(name)}</h3>
        <div class="grid gap-3 text-center mb-4" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
          <div class="p-3 tint-blue rounded"><div class="text-xs">عدد الفواتير</div><div class="text-xl font-black">${SalesBook.count(invs)}</div></div>
          <div class="p-3 tint-green rounded"><div class="text-xs">إجمالي مشترياته</div><div class="text-xl font-black">${UI.cur(T.totalRevenue)}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">تكلفة البضاعة</div><div class="text-xl font-black">${UI.cur(T.totalCost)}</div></div>
          ${T.totalReturned > 0.001 ? `<div class="p-3 tint-red rounded"><div class="text-xs">ربح ضاع بالمرتجع</div><div class="text-xl font-black">−${UI.cur(T.totalReturned)}</div></div>` : ''}
          <div class="p-3 tint-green rounded" style="border:2px solid #7c3aed;"><div class="text-xs">💎 إجمالي الربح</div><div class="text-2xl font-black">${UI.cur(T.totalNet)}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">متوسط ربح الفاتورة</div><div class="text-xl font-black">${UI.cur(avg)}</div></div>
          ${info && info.status !== 'settled' ? `<div class="p-3 rounded" style="background:${info.bgColor};"><div class="text-xs" style="color:${info.cssColor};">${info.label}</div><div class="text-xl font-black" style="color:${info.cssColor};">${UI.cur(info.amount)}</div></div>` : ''}
        </div>
        ${first ? `<div style="font-size:12px;color:var(--text-secondary);margin-bottom:10px;">📅 أول تعامل: ${UI.dateOnly(first)} • هامش الربح الكلى: <strong>${T.totalRevenue > 0 ? Math.round((T.totalNet / T.totalRevenue) * 1000) / 10 : 0}%</strong></div>` : ''}
        <div class="table-wrapper"><table>
          <thead>${T.header}</thead>
          <tbody>${T.rows || '<tr><td colspan="9" class="text-center py-6 text-gray-400">لا فواتير لهذا العميل</td></tr>'}</tbody>
        </table></div>
      </div>`;
    document.getElementById('cp_result')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  repReturns: () => {
    const S = Core.get();
    const { inRange } = ReportsModule._range();
    const rets = (S.returns || []).filter(r => inRange(r.date));

    if (!rets.length) {
      document.getElementById('rep_content').innerHTML = '<div class="card text-center py-6 text-gray-400">لا توجد مرتجعات في الفترة المحددة</div>';
      return;
    }

    // إجماليات
    const totalValue = rets.reduce((a, r) => a + (r.amount || 0), 0);
    const totalQty = rets.reduce((a, r) => a + (r.qty || 0), 0);
    const cashCount = rets.filter(r => r.mode === 'cash').length;
    const debtCount = rets.filter(r => r.mode === 'debt').length;

    // أكتر صنف رجع (بالكمية والقيمة)
    const byProduct = {};
    rets.forEach(r => (r.items || []).forEach(it => {
      if (!byProduct[it.name]) byProduct[it.name] = { name: it.name, qty: 0, value: 0, count: 0 };
      byProduct[it.name].qty += it.qty;
      byProduct[it.name].value += it.qty * it.sellPrice;
      byProduct[it.name].count++;
    }));
    const topProducts = Object.values(byProduct).sort((a, b) => b.qty - a.qty).slice(0, 10);

    // أكتر عميل رجّع
    const byCustomer = {};
    rets.forEach(r => {
      const key = r.customerName || 'مرتجع نقدي';
      if (!byCustomer[key]) byCustomer[key] = { name: key, qty: 0, value: 0, count: 0 };
      byCustomer[key].qty += r.qty || 0;
      byCustomer[key].value += r.amount || 0;
      byCustomer[key].count++;
    });
    const topCustomers = Object.values(byCustomer).sort((a, b) => b.value - a.value).slice(0, 10);

    const prodRows = topProducts.map((p, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td><strong>${UI.esc(p.name)}</strong></td>
        <td class="text-center font-bold" style="color:#dc2626;">${p.qty}</td>
        <td class="text-center">${p.count}</td>
        <td class="text-center">${UI.cur(p.value)}</td>
      </tr>`).join('');

    const custRows = topCustomers.map((c, i) => `
      <tr>
        <td class="text-center">${i + 1}</td>
        <td><strong>${UI.esc(c.name)}</strong></td>
        <td class="text-center">${c.count}</td>
        <td class="text-center font-bold">${c.qty}</td>
        <td class="text-center" style="color:#dc2626;">${UI.cur(c.value)}</td>
      </tr>`).join('');

    document.getElementById('rep_content').innerHTML = `
      <div class="card border-t-4 border-red-600 mb-4">
        <h3 class="card-title" style="color:#dc2626;">↩️ تقرير المرتجعات</h3>
        <div class="grid gap-3 text-center" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr));">
          <div class="p-3 tint-red rounded"><div class="text-xs">عدد المرتجعات</div><div class="text-xl font-black">${rets.length}</div></div>
          <div class="p-3 tint-yellow rounded"><div class="text-xs">إجمالي القيمة</div><div class="text-xl font-black">${UI.cur(totalValue)}</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">إجمالي الكمية</div><div class="text-xl font-black">${totalQty}</div></div>
          <div class="p-3 rounded" style="background:var(--bg-elevated);"><div class="text-xs">نقدي / خصم</div><div class="text-xl font-black">${cashCount} / ${debtCount}</div></div>
        </div>
      </div>

      <div class="card mb-4">
        <h3 class="card-title" style="font-size:15px;">🏆 أكتر الأصناف رجوعاً</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>#</th><th>الصنف</th><th>الكمية المرتجعة</th><th>عدد المرات</th><th>القيمة</th></tr></thead>
          <tbody>${prodRows}</tbody>
        </table></div>
      </div>

      <div class="card">
        <h3 class="card-title" style="font-size:15px;">👥 أكتر العملاء إرجاعاً</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>#</th><th>العميل</th><th>عدد المرتجعات</th><th>الكمية</th><th>القيمة</th></tr></thead>
          <tbody>${custRows}</tbody>
        </table></div>
      </div>`;
  }
};