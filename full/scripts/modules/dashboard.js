/* ============================================================
   dashboard.js — لوحة التحكم (فترة يومية/شهرية/كلية + كروت قابلة للتخصيص)
   ============================================================ */
'use strict';

const DashboardModule = {
  render: () => {
    // 👤 كل دور له ترتيبه الخاص — المدير هو اللى يحدد اللى يشوفه الموظف
    const isAssistant = (typeof Auth !== 'undefined' && !Auth.isAdmin());
    document.getElementById('page-dashboard').innerHTML = (typeof SpaceGuard !== 'undefined' ? SpaceGuard.dashboardHTML() : '') + (typeof CashLedger !== 'undefined' && CashLedger.dashboardHTML ? CashLedger.dashboardHTML() : '') + (typeof Safes !== 'undefined' ? Safes.dashboardHTML() : '') + DashboardModule.html(isAssistant);
  },

  /** المدفوع للموردين فى الفترة — النوعين (سداد توريد + سداد للمورد)، والخارجى محسوب، والرد بيتخصم */
  /* ============================================================
     🪜 V19.9.1: سلّم الربح — الكارت بيقول رقم، والشاشة دى بتقول جه منين
     ============================================================
     كل الأرقام من ProfitLedger.summary (المصدر الوحيد للربح) — مفيش
     أى حسبة هنا. الهدف: صاحب المعرض يشوف إن ربح الفواتير لوحده مش هو
     الصافى، وإن المرتجعات والهالك والمصروفات بتتخصم منه. */
  profitLadderHTML: (inP) => {
    const P = ProfitLedger.summary(inP);
    const S = Core.get();
    const row = (sign, label, val, opts) => {
      const o = opts || {};
      if (!o.always && Math.abs(val || 0) < 0.005) return '';
      // سالب فى "ناقص" = بيزوّد (مثلاً مرتجع اترجع بسعر أقل من تكلفته)
      let word = sign, v = val || 0;
      if (v < 0 && sign === 'ناقص') { word = 'زائد'; v = -v; }
      if (v < 0 && sign === 'زائد') { word = 'ناقص'; v = -v; }
      return `<div style="display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px dashed var(--border);${o.bold ? 'font-weight:900;background:var(--bg-elevated);' : ''}">
        <span style="flex:0 0 52px;font-size:12px;font-weight:900;color:${word === 'ناقص' ? 'var(--red)' : word === 'زائد' ? 'var(--green)' : 'var(--text-secondary)'};">${word}</span>
        <span style="flex:1;font-size:13.5px;">${label}${o.note ? `<div style="font-size:11px;color:var(--text-secondary);font-weight:600;">${o.note}</div>` : ''}</span>
        <span style="font-weight:900;font-size:14px;">${o.text || UI.cur(v)}</span></div>`;
    };
    const rets = (S.returns || []).filter(r => inP(r.date));
    const okN = rets.filter(r => r.restock !== false).length, badN = rets.length - okN;
    const retRows = rets.slice().reverse().slice(0, 30).map(r => {
      const L = ProfitLedger.returnsLoss([r]);
      return [`#${r.id}`, UI.esc(r.customerName || 'عميل نقدي'), UI.esc(r.productName || ''), r.restock === false ? '❌ تالف' : '✅ سليم',
        UI.cur(r.amount || 0), (L.total >= 0 ? `<strong style="color:var(--red);">${UI.cur(L.total)}</strong>` : `<strong style="color:var(--green);">زائد ${UI.cur(-L.total)}</strong>`)];
    });
    return `
      <div style="border:2px solid #16a34a55;border-radius:12px;overflow:hidden;">
        <div style="background:#16a34a;color:#fff;padding:9px 12px;font-weight:900;font-size:14.5px;">🪜 سلّم الربح — الصافى جه منين</div>
        ${row('', 'المبيعات', P.revenue, { always: true, note: `${P.invoiceCount} فاتورة (بفروق التعديل)` })}
        ${row('ناقص', 'تكلفة البضاعة اللى اتباعت', P.cogs, { always: true })}
        ${row('=', 'مكسب البضاعة', P.gross, { always: true, bold: true, text: ProfitLedger.netText(P.gross) })}
        ${row('ناقص', `مكسب البيعات اللى رجعت${rets.length ? ` (${rets.length} مرتجع: ${okN} سليم${badN ? ` و${badN} تالف` : ''})` : ''}`, P.returnsMargin, { note: 'الفلوس رجعت للعميل — فمكسب البيعة دى بيتلغى' })}
        ${row('ناقص', `تكلفة المرتجعات التالفة${badN ? ` (${badN} مرتجع)` : ''}`, P.returnsDamage, { note: 'البضاعة ماراجعتش الرف — تكلفتها خسارة' })}
        ${row('ناقص', 'الهالك وعجز الجرد', P.wasteLoss)}
        ${row('ناقص', 'مصروفات الشغل', P.expenses)}
        ${row('زائد', 'عرابين محتجزة (حجز اتلغى والعربون فضل عندنا)', P.deposits)}
        ${row('زائد', 'إيراد تانى (من غير فاتورة)', P.otherIncome)}
        ${row('=', 'صافى الربح', P.net, { always: true, bold: true, text: ProfitLedger.netText(P.net) })}
        ${P.personal > 0.005 ? `<div style="padding:7px 12px;font-size:11.5px;color:var(--text-secondary);">ℹ️ السحب الشخصى (${UI.cur(P.personal)}) مش بيتخصم من الربح — ده فلوس صاحب المعرض خدها من ربحه.</div>` : ''}
      </div>
      ${rets.length ? `<div style="font-weight:900;font-size:14px;margin:16px 0 6px;">↩️ المرتجعات اللى اتخصمت (${rets.length})</div>` +
        ReportKit.table([{label:'المرتجع'},{label:'العميل'},{label:'الأصناف'},{label:'الحالة',center:true},{label:'اترد للعميل',center:true},{label:'اتخصم من الربح',center:true}], retRows, '') : ''}`;
  },

  paidSuppliers: (inP) => {
    const S = Core.get();
    const inR = typeof inP === 'function' ? inP : () => true;
    const PAY = ['supply-payment', 'supplier-payment'], BACK = ['supply-refund', 'supplier-refund'];
    const v = (S.cashMoves || []).filter(m => inR(m.date)).reduce((a, m) =>
      a + (PAY.includes(m.kind) ? (parseFloat(m.amount) || 0) : BACK.includes(m.kind) ? -(parseFloat(m.amount) || 0) : 0), 0);
    return Math.round(v * 100) / 100;
  },

  /* 🏠 الشاشة كلها كـ HTML (بتستخدمها المعاينة الحية فى الإعدادات كمان) */
  html: (isAssistant, preview) => {
    const S = Core.get();
    const L = (typeof DashLayout !== 'undefined') ? DashLayout.get(isAssistant) : null;
    const can = (perm) => preview || typeof Auth === 'undefined' || Auth.hasPerm(perm);
    const period = S.settings.dashboardPeriod || 'all';
    const today = Core.todayLocal();   // 🕛 V19.9 (P3-1): يوم الجهاز (12 بالليل) مش UTC
    const month = Core.localMonth();
    const inP = (iso) => {
      if (!iso) return false;
      if (period === 'day') return Core.localDate(iso) === today;
      if (period === 'month') return Core.localMonth(iso) === month;
      return true;
    };
    const periodLabel = period === 'day' ? 'اليوم' : period === 'month' ? 'هذا الشهر' : 'الإجمالي';

    const salesTotal = SalesBook.total(inP);   // ✏️ V19.6: + فروق التعديل بتاريخها • ☁️ V20: من SalesBook.total (نفس رقم التطبيق)
    const suppliesTotal = TxBook.purchases(inP).total;   // 📒 V20.3: مصدر واحد لإجمالى المشتريات (نفس سجل الحركات)
    // 🔗 V19: كل أرقام الأرصدة من مصدر واحد (Balances) — نفس رقم الكشف والقوايم والتقارير
    const BT = Balances.totals();
    const customerDebts = BT.custOnThem;      // متبقى على العملاء (لينا)
    const owedSuppliers = BT.supOnUs;         // علينا للموردين
    const supOnThem = BT.supOnThem;           // لينا عند الموردين
    // 🧮 V19.9 (P1-2): مصدر واحد = حركات الفلوس (كل سداد بيتسجل حركة، من شاشة الشراء أو المصروفات)
    // قبل كده كان بيجمع supplies[].paid + الحركات ← نفس الدفعة مرتين. وبقى بيتبع فترة الكارت.
    const paidSuppliers = DashboardModule.paidSuppliers(inP);
    const lowStockCount = Units.lowStock().length;   // ☁️ V20: نفس قاعدة «قرب يخلص» فى كل مكان (كانت qty < 5 وبتتجاهل حد الصنف)
    const returnsTotal = SalesBook.returnsTotal(inP);   // ↩️ V20.2.1: بيتبع فترة الكروت (كان إجمالى كل الوقت)
    const netSales = SalesBook.net(inP);               // 🧮 V20.2.1: صافى المبيعات = المبيعات − المرتجعات

    // 📋 قيمة المخزون الحالية (qty * buyPrice لكل صنف)
    const inventoryValue = S.inventory.reduce((sum, i) => sum + ((i.qty || 0) * (i.buyPrice || 0)), 0);
    const inventoryItemsCount = S.inventory.filter(i => (i.qty || 0) > 0).length;

    // ===== 🧮 V19.9 (P1-1): الربح من الدالة المركزية الوحيدة (ProfitLedger) =====
    // نفس رقم التقارير وكارت صاحب المعرض بالظبط — بيخصم المرتجعات (السليم والتالف) والهالك
    const PL = ProfitLedger.summary(inP);
    const cogs = PL.cogs;
    const businessExpenses = PL.expenses;
    const personalWithdrawals = PL.personal;
    const wasteLoss = PL.wasteLoss;
    const netProfit = PL.net;

    const showSales = can('viewSalesTotal');
    const showProfits = can('showProfits');

    // كل كارت بمفتاحه — والترتيب والحجم من DashLayout
    const byKey = {};
    const cards = { push: (c) => { (byKey[c[5]] = byKey[c[5]] || []).push(c); } };
    const K = (k, c) => { c[5] = k; return c; };
    {
      if (typeof PayMethods !== 'undefined') {
        // 💳 كارت لكل حساب نشط (الكاش دايماً + المحافظ اللي ليها رصيد أو نشطة)
        PayMethods.active().forEach(m => {
          const bal = PayMethods.getBalance(m.id);
          if (m.id === 'cash' || Math.abs(bal) > 0.001) {
            cards.push(K('safe', [`${m.icon} رصيد ${m.name}`, UI.cur(bal), m.id === 'cash' ? 'yellow-500' : 'blue-500', m.id === 'cash' ? 'yellow-600' : 'blue-600', 'method:' + m.id]));
          }
        });
        // إجمالي كل الفلوس لو فيه أكتر من حساب فيه رصيد
        const withBal = PayMethods.active().filter(m => Math.abs(PayMethods.getBalance(m.id)) > 0.001);
        if (withBal.length > 1) cards.push(K('safe', ['💰 إجمالي الفلوس (كل الحسابات)', UI.cur(PayMethods.totalBalance()), 'green-600', 'green-700', 'allMethods']));
      } else {
        cards.push(K('safe', ['رصيد الخزنة الفعلي', UI.cur(S.safeBalance), 'yellow-500', 'yellow-600', 'method:cash']));
      }
    }
    if (showSales) cards.push(K('salesTotal', [`إجمالي المبيعات (${periodLabel})`, UI.cur(salesTotal), 'green-600', 'green-600', 'sales']));
    if (showSales) cards.push(K('netSales', [`صافى المبيعات بعد المرتجع (${periodLabel})`, UI.cur(netSales), 'green-600', 'green-700', 'netSales']));
    if (showProfits) cards.push(K('profit', [`صافي الأرباح (${periodLabel})`, ProfitLedger.netText(netProfit), netProfit >= 0 ? 'green-600' : 'red-600', netProfit >= 0 ? 'green-700' : 'red-600', 'profit']));
    cards.push(K('suppliesTotal', [`إجمالي التوريدات (${periodLabel})`, UI.cur(suppliesTotal), 'blue-600', 'blue-600', 'supplies']));
    cards.push(K('paidSuppliers', ['مدفوع للموردين', UI.cur(paidSuppliers), 'green-600', 'green-700', 'paidSuppliers']));
    cards.push(K('owedSuppliers', ['🔴 علينا للموردين', UI.cur(owedSuppliers), 'red-600', 'red-600', 'owedSuppliers']));
    cards.push(K('owedSuppliers', ['🟢 لينا عند الموردين', UI.cur(supOnThem), 'green-600', 'green-700', 'supOnThem']));
    cards.push(K('customerDebts', ['🟢 متبقى على العملاء (لينا)', UI.cur(customerDebts), 'green-600', 'green-700', 'customerDebts']));
    cards.push(K('customerDebts', ['🔴 للعملاء عندنا (علينا)', UI.cur(BT.custForThem), 'red-600', 'red-600', 'custForThem']));
    if (personalWithdrawals > 0) cards.push(K('personalWithdrawals', [`مسحوبات صاحب المعرض (${periodLabel})`, UI.cur(personalWithdrawals), 'blue-600', 'blue-600', 'personal']));
    cards.push(K('lowStock', ['أصناف شارفت على النفاد', lowStockCount + ' أصناف', 'slate-500', 'slate-700', 'lowStock']));
    cards.push(K('inventoryValue', [`💎 قيمة المخزون (${inventoryItemsCount} صنف)`, UI.cur(inventoryValue), 'indigo-600', 'indigo-700', 'inventory']));
    cards.push(K('returns', [`إجمالي المرتجعات (${periodLabel})`, UI.cur(returnsTotal), 'red-400', 'red-500', 'returns']));
    const order = L ? L.cards.filter(c => c.on) : DashLayout.CARDS.map(c => ({ key: c.key, size: 'normal' }));
    const list = [];
    order.forEach(o => (byKey[o.key] || []).forEach(c => { c[6] = o.size; list.push(c); }));

    /* 🪟 كل كارت بيفتح نافذة بتفاصيله — الرقم لوحده بيخلّيك تسأل
       "ده جاي منين؟"، والتفاصيل بتجاوب من غير ما تسيب الشاشة. */
    const cardsHTML = list.map(c => {
      const key = c[4] || '';
      const clickable = key ? `onclick="DashboardModule.openCard('${key}')" title="اضغط للتفاصيل" style="cursor:pointer;${c[6] === 'wide' ? 'grid-column:span 2;' : ''}"` : '';
      return `<div class="card border-t-4 border-${c[2]} dash-card${c[6] === 'wide' ? ' dash-wide' : ''}" ${clickable}>
        <div class="text-gray-500 font-bold">${c[0]}</div>
        <div class="text-2xl font-black text-${c[3]} mt-2">${c[1]}</div>
        ${key ? '<div style="font-size:10px;color:var(--text-secondary);margin-top:6px;">اضغط للتفاصيل ↩</div>' : ''}
      </div>`;
    }).join('');

    const cardsBlock = `
      <div class="flex justify-between items-center mb-6 flex-wrap gap-3">
        <h2 class="text-2xl font-black">نظرة عامة على النظام</h2>
        <div class="flex gap-2 items-center hide-print">
          <span class="text-sm text-gray-500 font-bold">الفترة:</span>
          <select id="dash_period" class="form-select" style="max-width:160px" onchange="DashboardModule.setPeriod(this.value)">
            <option value="day" ${period === 'day' ? 'selected' : ''}>اليوم</option>
            <option value="month" ${period === 'month' ? 'selected' : ''}>هذا الشهر</option>
            <option value="all" ${period === 'all' ? 'selected' : ''}>الإجمالي</option>
          </select>
        </div>
      </div>
      ${Balances.stripHTML()}
      <div class="grid grid-cols-1 md:grid-cols-4 gap-6">${cardsHTML}</div>`;
    const blocks = {
      actions: () => DashboardModule._quickActionsHTML(isAssistant, L, can),
      tasks: () => DashboardModule._todayHTML(),
      owner: () => (typeof OwnerAccount !== 'undefined' && !isAssistant) ? OwnerAccount.cardHTML() : '',
      cards: () => cardsBlock
    };
    const bl = L ? L.blocks.filter(b => b.on) : DashLayout.BLOCKS;
    return `${(!preview && typeof Demo !== 'undefined') ? Demo.dashboardCard() : ''}${bl.map(b => { try { return blocks[b.key] ? blocks[b.key]() : ''; } catch (e) { console.warn('[Dash]', b.key, e); return ''; } }).join('')}`;
  },

  /* ============================================================
     ⚡ أزرار الوصول السريع — كل زرار مربوط بدالته الحقيقية
     ============================================================
     كل زرار بيتحقق من صلاحيته الأول، وبينقل المستخدم للشاشة
     الصح ثم ينفّذ الإجراء. نفس فكرة الـ Quick Actions فى Shopify
     Admin: أهم 5-8 عمليات فى متناول اليد من الشاشة الأولى بدل
     التنقل بين القوائم.
     ============================================================ */
  /* V9: الـ 8 الأساسيين فوق بالترتيب، والباقى تحت "⋯ المزيد" */
  _actionDefs: () => ([
    { key: 'newSale',       icon: '🛒', label: 'بيع',            color: '#16a34a', perm: 'sell',            fn: 'DashboardModule.goNewSale()',     main: true },
    { key: 'collect',       icon: '💰', label: 'تحصيل',          color: '#2563EB', perm: 'collectDebt',     fn: 'DashboardModule.goCollect()',     main: true },
    { key: 'purchase',      icon: '📦', label: 'شراء بضاعة',     color: '#0e7490', perm: 'manageSuppliers', fn: 'PurchaseModule.open()',           main: true },
    { key: 'newItem',       icon: '➕', label: 'صنف جديد',       color: '#65a30d', perm: 'manageInventory', fn: 'ItemForm.open()',                 main: true },
    { key: 'returnItem',    icon: '↩️', label: 'مرتجع',          color: '#f59e0b', perm: 'sell',            fn: 'DashboardModule.goReturn()',      main: true },
    { key: 'editInvoice',   icon: '✏️', label: 'تعديل فاتورة',   color: '#334155', perm: 'editInvoices',    fn: 'InvEditUI.open()',                main: true },
    { key: 'layaway',       icon: '📌', label: 'حجز',            color: '#8b5cf6', perm: 'sell',            fn: 'DashboardModule.goLayaway()',     main: true },
    { key: 'expense',       icon: '💸', label: 'مصروف',          color: '#dc2626', perm: 'manageExpenses',  fn: 'DashboardModule.goExpense()',     main: true },
    { key: 'transfer',      icon: '🚚', label: 'سداد لمورد',     color: '#0891b2', perm: 'manageSuppliers', fn: 'DashboardModule.goSupplierPay()', main: true },
    { key: 'customers',     icon: '👥', label: 'العملاء',        color: '#6d28d9', perm: 'manageCustomers', fn: "DashboardModule.nav('crm')" },
    { key: 'inventory',     icon: '🏬', label: 'المخزن',         color: '#0f766e', perm: 'manageInventory', fn: "DashboardModule.nav('inventory')" },
    { key: 'addCustomer',   icon: '👤', label: 'عميل جديد',      color: '#7c3aed', perm: 'addClient',       fn: 'DashboardModule.goAddCustomer()' },
    { key: 'cashStatement', icon: '📊', label: 'كشف الحسابات',   color: '#475569', perm: 'manageExpenses',  fn: 'DashboardModule.goCashStatement()' },
    { key: 'reports',       icon: '📈', label: 'التقارير',       color: '#334155', perm: 'viewReports',     fn: 'DashboardModule.goReports()' },
    { key: 'exchange',      icon: '🔄', label: 'تبديل',          color: '#b45309', perm: 'sell',            fn: 'Exchange.open()' },
    { key: 'shifts',        icon: '🧾', label: 'الورديات',       color: '#166534', perm: 'viewReports',     fn: 'Shifts.list()' },
    { key: 'stockCount',    icon: '📋', label: 'الجرد',          color: '#9a3412', perm: 'manageInventory', fn: 'StockCount.open()' },
    { key: 'purchaseReturn',icon: '🔙', label: 'مرتجع مشتريات',  color: '#0369a1', perm: 'manageSuppliers', fn: 'PurchaseReturn.open()' }
  ]),

  goLayaway: () => DashboardModule.nav('sales', () => {
    if (typeof SalesModule !== 'undefined' && SalesModule.switchTab) SalesModule.switchTab('reserve');
  }),

  toggleMore: () => {
    const el = document.getElementById('dashMoreActions');
    if (el) el.style.display = el.style.display === 'none' ? 'flex' : 'none';
  },

  /* 🎨 زرار كبير وواضح: شعار العملية فوق + اسمها بخط كبير تحته
     ولون مميز لكل عملية — العين بتتعرف على اللون قبل ما تقرا الكلام،
     نفس مبدأ Google Material فى الـ Action Colors. */
  /* صفوف متوازنة: 7 ← 4 و 3 • 9 صغيرين ← 5 و 4 — من غير مكان فاضى ومن غير زرار لوحده */
  _rows: (list, max) => {
    if (!list.length) return [];
    const rows = Math.ceil(list.length / max), per = Math.ceil(list.length / rows), out = [];
    for (let i = 0; i < list.length; i += per) out.push(list.slice(i, i + per));
    return out;
  },

  _quickActionsHTML: (isAssistant, L, can) => {
    can = can || ((perm) => typeof Auth === 'undefined' || Auth.hasPerm(perm));
    L = L || DashLayout.get(isAssistant);
    const defs = DashboardModule._actionDefs();
    const allowed = L.actions.filter(x => x.on).map(x => Object.assign({}, defs.find(d => d.key === x.key), { size: x.size }))
      .filter(a => a.key && can(a.perm));
    const btn = (a, big) => `
        <button onclick="${a.fn}" title="${a.label}"
          style="flex:1 1 ${big ? 150 : 120}px;min-width:${big ? 130 : 110}px;background:${a.color};color:#fff;border:none;border-radius:16px;
                 padding:${big ? '18px 10px' : '10px 8px'};cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:${big ? 8 : 4}px;
                 box-shadow:0 4px 14px ${a.color}55;transition:transform .12s ease, box-shadow .12s ease;font-family:inherit;"
          onmouseover="this.style.transform='translateY(-3px)';this.style.boxShadow='0 8px 20px ${a.color}77';"
          onmouseout="this.style.transform='';this.style.boxShadow='0 4px 14px ${a.color}55';">
          <span style="font-size:${big ? 38 : 24}px;line-height:1;">${a.icon}</span>
          <span style="font-size:${big ? 18 : 14}px;font-weight:900;letter-spacing:.2px;">${a.label}</span>
        </button>`;
    // ⋯ زرار "المزيد" اختيارى — لو مقفول، اللى جواه بيظهر صغير على طول
    const useMore = !!L.moreBtn;
    const main = allowed.filter(a => a.size === 'big');
    const small = allowed.filter(a => a.size === 'small' || (!useMore && a.size !== 'big'));
    const more = useMore ? allowed.filter(a => a.size !== 'big' && a.size !== 'small') : [];
    if (!main.length && !more.length && !small.length) return '';
    return `
      <div class="card hide-print" style="margin-bottom:14px;border-top:4px solid var(--gold);">
        <style>.dash-qa-row{display:grid;gap:12px;margin-bottom:12px;}.dash-qa-row>*{min-width:0;}@media (max-width:760px){.dash-qa-row{grid-template-columns:repeat(2,minmax(0,1fr))!important;}}</style>
        ${DashboardModule._rows(main, 4).map(r => `<div class="dash-qa dash-qa-row" style="grid-template-columns:repeat(${r.length},minmax(0,1fr));">${r.map(a => btn(a, true)).join('')}</div>`).join('')}
        ${DashboardModule._rows(small, 8).map(r => `<div class="dash-qa-row" style="gap:10px;margin-bottom:10px;grid-template-columns:repeat(${r.length},minmax(0,1fr));">${r.map(a => btn(a, false)).join('')}</div>`).join('')}
        ${more.length ? `
          <button class="btn btn-secondary w-full" style="margin-top:10px;font-weight:800;" onclick="DashboardModule.toggleMore()">⋯ المزيد</button>
          <div id="dashMoreActions" style="display:none;gap:10px;flex-wrap:wrap;margin-top:10px;">${more.map(a => btn(a, false)).join('')}</div>` : ''}
      </div>`;
  },

  /* ============================================================
     📋 مهام النهارده — البرنامج بيقولك تعمل إيه
     ============================================================ */
  _todayTasks: () => {
    const S = Core.get();
    const tasks = [];
    const can = (p) => typeof Auth === 'undefined' || Auth.hasPerm(p);
    // ⏳ مواعيد الآجل
    if (typeof DueTracker !== 'undefined' && can('collectDebt')) {
      DueTracker.tasks().filter(t => typeof Privacy === 'undefined' || Privacy.canSeeBalance(t.c)).forEach(t => tasks.push({
        icon: t.kind === 'late' ? '⏳' : t.kind === 'today' ? '🔔' : '⏰', color: t.kind === 'late' ? '#dc2626' : '#f59e0b', text: t.text,
        actions: [
          { label: t.kind === 'late' ? '📲 ابعت تانى' : '📲 ذكّره', fn: `DueTracker.remind(${t.inv.id})`, primary: true },
          { label: '⏰ بعدين', fn: `DueTracker.snooze(${t.inv.id},2)` },
          { label: '✔️ اتحلّت', fn: `DueTracker.dismiss(${t.inv.id})` }
        ]
      }));
    }
    // 📦 أصناف قربت تخلص
    const low = Units.lowStock();
    if (low.length && can('manageInventory')) {
      tasks.push({ icon: '📦', color: '#b45309',
        text: `${low.length} صنف قرّب يخلص: ${low.slice(0, 3).map(i => i.name).join('، ')}${low.length > 3 ? '…' : ''}`,
        actions: [
          ...(can('manageSuppliers') ? [{ label: '📦 اشترى بضاعة', fn: 'PurchaseModule.open()', primary: true }] : []),
          { label: '👀 شوفهم', fn: "DashboardModule.nav('inventory')" }
        ] });
    }
    // 📦 حجز وصل ومااتبلّغش
    if (typeof Layaway !== 'undefined' && can('sell')) Layaway.tasks().forEach(t => tasks.push(t));
    // 🔴 عجز فى وردية
    if (typeof Shifts !== 'undefined' && typeof Auth !== 'undefined' && Auth.isAdmin()) Shifts.tasks().forEach(t => tasks.push(t));
    // ❌ رسايل واتساب مااتبعتتش
    if (typeof WhatsApp !== 'undefined' && WhatsApp.queue) {
      const failed = WhatsApp.queue().filter(m => m.status === 'failed').length;
      if (failed) tasks.push({ icon: '❌', color: '#dc2626', text: `${failed} رسالة واتساب مااتبعتتش`,
        actions: [{ label: '📲 افتح الواتساب', fn: "DashboardModule.nav('whatsapp')", primary: true }] });
    }
    return tasks;
  },

  TODAY_MAX: 6,
  _todayHTML: () => {
    const tasks = DashboardModule._todayTasks();
    return `
      <div class="card hide-print" style="margin-bottom:18px;border-top:4px solid ${tasks.length ? '#f59e0b' : '#16a34a'};">
        <h3 class="card-title" style="font-size:16px;margin-bottom:8px;">📋 مهام النهارده ${tasks.length ? `<span class="badge" style="background:#fef3c7;color:#92400e;">${tasks.length}</span>` : ''}</h3>
        ${tasks.length ? tasks.map((t, i) => `
          <div class="${i >= DashboardModule.TODAY_MAX ? 'dash-task-more' : ''}" style="display:${i >= DashboardModule.TODAY_MAX ? 'none' : 'flex'};align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--border,#eee);flex-wrap:wrap;">
            <span style="font-size:22px;">${t.icon}</span>
            <div style="flex:1;min-width:200px;font-weight:800;font-size:14px;color:${t.color};">${UI.esc(t.text)}</div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">${t.actions.map(a => `<button class="btn btn-sm ${a.primary ? '' : 'btn-secondary'}" ${a.primary ? 'style="background:#25D366;color:#fff;border:none;font-weight:800;"' : ''} onclick="${a.fn}">${a.label}</button>`).join('')}</div>
          </div>`).join('') + (tasks.length > DashboardModule.TODAY_MAX ? `
          <button class="btn btn-secondary w-full" style="margin-top:8px;font-weight:800;"
                  onclick="document.querySelectorAll('.dash-task-more').forEach(e=>e.style.display='flex');this.remove()">⬇️ اعرض الباقى (${tasks.length - DashboardModule.TODAY_MAX})</button>` : '')
        : '<div style="padding:8px 0;color:var(--text-secondary);font-weight:700;">✅ مفيش حاجة مستنياك النهارده</div>'}
      </div>`;
  },

  // 🧭 التنقل بين الشاشات — بيستخدم نفس زرار القائمة الجانبية
  // عشان يشغّل نفس منطق التنقل الموجود مش نسخة تانية منه
  nav: (page, after) => {
    if (typeof GlobalSearch !== 'undefined') GlobalSearch.hide();
    if (typeof App !== 'undefined' && App.renderPage) App.renderPage(page);
    else document.querySelector(`.nav-item[data-page="${page}"]`)?.click();
    if (typeof after === 'function' && typeof App !== 'undefined' && App.scrollTop) { if (typeof PageMemory !== 'undefined') PageMemory._tries++; App.scrollTop(); }   // رايح لحاجة معينة ← من فوق
    if (typeof after === 'function') setTimeout(after, 240);
  },

  /* 🖥️ V19.5: زرار "بيع" ← شاشة البيع الكبيرة (للبيع بس). المبيعات بالتابات من القايمة الجانبية. */
  goNewSale: () => {
    if (typeof GlobalSearch !== 'undefined') GlobalSearch.hide();
    if (typeof SalesModule !== 'undefined' && SalesModule.openFull) return SalesModule.openFull();
    DashboardModule.nav('sales');
  },

  goAddCustomer: () => DashboardModule.nav('crm', () => {
    setTimeout(() => document.getElementById('crm_name')?.focus(), 120);
  }),

  goAddSupply: () => DashboardModule.nav('suppliers', () => {
    setTimeout(() => document.getElementById('sup_id')?.focus(), 120);
  }),

  /* ============================================================
     💰 التحصيل السريع — رحلة كاملة من الداشبورد
     ============================================================
     المشهد الأول: نافذة بحث بتفلتر العملاء لحظياً بالاسم أو الرقم،
     وبتوريك رصيد كل عميل قدام اسمه (المدينين الأول).
     المشهد التانى: تدوس على العميل → يفتحلك كشف حسابه الكامل.
     المشهد التالت: من جوه الكشف تدوس "تحصيل" → تدخل المبلغ وطريقة
     التحصيل → القيد بيتسجّل فى ContactLedger + الحساب بيتزوّد فى
     PayMethods + الحركة بتدخل الكشف المركزى والتقارير تلقائياً.
     ============================================================ */
  goCollect: () => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('collectDebt')) {
      return UI.toast('لا تملك صلاحية التحصيل', 'error');
    }
    DashboardModule._openCollectPicker();
  },

  _openCollectPicker: () => {
    const old = document.getElementById('dashCollectPicker');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'dashCollectPicker';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99990';
    modal.innerHTML = `
      <div class="login-card" style="max-width:560px;text-align:right;max-height:90vh;display:flex;flex-direction:column;">
        <div style="text-align:center;margin-bottom:12px;">
          <div style="font-size:38px;">💰</div>
          <h3 style="font-size:19px;font-weight:900;margin:4px 0 0;">تحصيل من عميل</h3>
          <div style="font-size:12px;color:var(--text-secondary);">ابحث بالاسم أو رقم الموبايل</div>
        </div>
        <input type="text" id="dashCollectSearch" class="form-input" placeholder="🔍 اكتب اسم العميل أو رقمه..."
               autocomplete="off" style="font-size:15px;font-weight:700;margin-bottom:10px;color:var(--text-primary);"
               oninput="DashboardModule._renderCollectList()">
        <div id="dashCollectList" style="flex:1;overflow-y:auto;min-height:220px;max-height:46vh;"></div>
        <button class="btn btn-secondary w-full" style="margin-top:12px;"
                onclick="document.getElementById('dashCollectPicker').remove()">إغلاق</button>
      </div>`;
    document.body.appendChild(modal);
    DashboardModule._renderCollectList();
    // ✍️ إكمال تلقائى جوه الخانة (القايمة تحتها هى الاقتراحات)
    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attachById('dashCollectSearch', {
        dropdown: false, items: SmartSearch.cached(() => SmartSearch.sources.customers())
      });
    }
    setTimeout(() => document.getElementById('dashCollectSearch')?.focus(), 100);
  },

  /* النص اللى المستخدم كتبه فعلاً (من غير جزء الإكمال التلقائى) */
  _typed: (id) => {
    const el = document.getElementById(id);
    if (!el) return '';
    return (typeof SmartSearch !== 'undefined') ? SmartSearch.typed(el) : el.value;
  },

  _renderCollectList: () => {
    const box = document.getElementById('dashCollectList');
    if (!box) return;
    const S = Core.get();
    const q = DashboardModule._typed('dashCollectSearch').trim();

    // نحسب الأرصدة من ContactLedger (المصدر الموحّد) — والمدينين الأول
    const list = ((typeof Privacy !== 'undefined') ? Privacy.filterBalances(S.customers || []) : (S.customers || []))
      .map(c => ({
        c,
        bal: (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0)
      }))
      // 🔍 بحث ذكى: الإملاء العربى + أى ترتيب للكلمات + التليفون
      .map(x => Object.assign(x, { s: (typeof SmartSearch !== 'undefined')
        ? SmartSearch.score(q, [x.c.name, x.c.phone, x.c.address], SmartSearch.boostOf('customer', x.c.id))
        : ((!q || (x.c.name || '').toLowerCase().includes(q.toLowerCase()) || String(x.c.phone || '').includes(q)) ? 1 : -1) }))
      .filter(x => x.s >= 0)
      // من غير بحث: المديونين الأول — مع البحث: الأقرب للكلام الأول
      .sort((a, b) => q ? (b.s - a.s) : (b.bal - a.bal))
      .slice(0, 60);

    if (!list.length) {
      box.innerHTML = '<div style="text-align:center;padding:28px;color:var(--text-secondary);">لا يوجد عملاء مطابقين</div>';
      return;
    }

    box.innerHTML = list.map(({ c, bal }) => {
      const info = (typeof ContactLedger !== 'undefined')
        ? ContactLedger.interpretBalance(bal)
        : { label: 'خالص', cssColor: '#475569', bgColor: '#f1f5f9', borderColor: '#cbd5e1', amount: Math.abs(bal), status: 'settled' };
      const canCollect = bal > 0.01;
      // 🌙 مهم: خلفية الصف فاتحة دايماً، فلازم نحدد لون النص صراحةً
      // وإلا فى الوضع الليلى بيرث اللون الأبيض ويختفى الاسم تماماً.
      return `
        <div onclick="DashboardModule._pickCollectCustomer(${c.id})"
             style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;margin-bottom:7px;
                    border:1.5px solid ${info.borderColor};background:${info.bgColor};border-radius:10px;cursor:pointer;"
             onmouseover="this.style.filter='brightness(0.94)'" onmouseout="this.style.filter=''">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:15px;color:#0f172a;">${UI.esc(c.name)}</div>
            <div style="font-size:11px;color:#475569;">${UI.esc(c.phone || 'بدون رقم')} • ${UI.esc(c.type || 'غير مصنّف')}</div>
          </div>
          <div style="text-align:left;white-space:nowrap;">
            <div style="font-weight:900;font-size:15px;color:${info.cssColor};">${info.status === 'settled' ? 'خالص' : UI.cur(info.amount)}</div>
            <div style="font-size:10px;font-weight:700;color:${info.cssColor};">${canCollect ? '💰 اضغط للتحصيل' : info.label}</div>
          </div>
        </div>`;
    }).join('');
  },

  // يفتح كشف الحساب الكامل للعميل ومنه يقدر يحصّل
  _pickCollectCustomer: (id) => {
    document.getElementById('dashCollectPicker')?.remove();
    const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : 0;
    if (typeof CRMModule !== 'undefined' && CRMModule.openUnifiedStatement) {
      CRMModule.openUnifiedStatement(id);   // كشف الحساب الموحّد (فيه زرار التحصيل جواه)
      if (bal <= 0.01) UI.toast('هذا العميل غير مدين لنا — الكشف للاطلاع', 'info');
    } else if (typeof CRMModule !== 'undefined' && CRMModule.openCollect) {
      CRMModule.openCollect(id);
    }
  },

  goExpense: () => DashboardModule.nav('expenses', () => {
    document.getElementById('exp_rsn')?.focus();
  }),

  /* ============================================================
     🚚 goSupplierPay — سداد لمورد من الداشبورد
     ============================================================
     بيفتح نافذة بحث عن المورد (زى التحصيل بالظبط)، وبعد الاختيار
     بيوديك على شاشة السداد جاهزة.
     ============================================================ */
  goSupplierPay: () => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageSuppliers')) {
      return UI.toast('لا تملك صلاحية إدارة الموردين', 'error');
    }
    DashboardModule._openSupplierPicker();
  },

  /* ============================================================
     🚚 نافذة سداد المورد — بحث ذكى وتفاصيل كاملة
     ============================================================
     الفكرة: مانخليش المستخدم يتنقّل بين شاشتين عشان يسدّد.
     يدوّر، يختار، يشوف حسابه بالتفصيل، ويسدّد — كله فى مكان واحد.
     والباقى بعد السداد بيتحسب وهو بيكتب، عشان يعرف نتيجة قراره
     قبل ما ياخده مش بعده.
     ============================================================ */
  _supPick: null,

  _openSupplierPicker: () => {
    const old = document.getElementById('dashSupPicker');
    if (old) old.remove();
    DashboardModule._supPick = null;

    const modal = document.createElement('div');
    modal.id = 'dashSupPicker';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99990';
    modal.innerHTML = `
      <div class="login-card" style="max-width:680px;text-align:right;max-height:92vh;display:flex;flex-direction:column;">
        <div style="text-align:center;border-bottom:3px solid #0891b2;padding-bottom:11px;margin-bottom:12px;">
          <div style="font-size:34px;line-height:1;">🚚</div>
          <div style="font-size:19px;font-weight:900;color:#0891b2;margin-top:4px;">سداد لمورد</div>
          <div style="font-size:12px;color:var(--text-secondary);">دوّر بالاسم أو الرقم أو أول حروف الاسم</div>
        </div>

        <input type="text" id="dashSupSearch" class="form-input" placeholder="🔍 اكتب اسم المورد أو رقمه..."
               autocomplete="off" style="font-size:15px;font-weight:700;color:var(--text-primary);"
               oninput="DashboardModule._renderSupList()"
               onkeydown="if(event.key==='Enter'){event.preventDefault();DashboardModule._pickFirstSupplier();}">

        <div id="dashSupList" style="flex:1;overflow-y:auto;min-height:170px;max-height:38vh;margin-top:10px;"></div>
        <div id="dashSupDetail"></div>

        <button class="btn btn-secondary w-full" style="margin-top:10px;"
                onclick="document.getElementById('dashSupPicker').remove()">إغلاق</button>
      </div>`;
    document.body.appendChild(modal);
    DashboardModule._renderSupList();
    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attachById('dashSupSearch', {
        dropdown: false, items: SmartSearch.cached(() => SmartSearch.sources.suppliers())
      });
    }
    setTimeout(() => document.getElementById('dashSupSearch')?.focus(), 100);
  },

  /* 🔎 بحث ذكى: بيدوّر فى الاسم والرقم، وبيتجاهل المسافات
     والألف بأشكالها — عشان "احمد" تلاقى "أحمد". */
  _norm: (t) => String(t || '').toLowerCase()
    .replace(/[أإآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ''),

  _supplierList: (q) => {
    const S = Core.get();
    const nq = DashboardModule._norm(q);
    return ((typeof Privacy !== 'undefined') ? Privacy.filterBalances(S.customers || []) : (S.customers || []))
      .map(c => ({
        c,
        bal: (typeof SuppliersLedger !== 'undefined')
          ? SuppliersLedger.calculateBalance(c.id) : (c.supplierDebt || 0)
      }))
      .filter(x => x.bal > 0.01 || x.c.type === 'الموردين')
      .map(x => Object.assign(x, { s: (typeof SmartSearch !== 'undefined')
        ? SmartSearch.score(q, [x.c.name, x.c.phone], SmartSearch.boostOf('supplier', x.c.id))
        : ((!nq || DashboardModule._norm(x.c.name).includes(nq) || String(x.c.phone || '').includes(q.trim())) ? 1 : -1) }))
      .filter(x => x.s >= 0)
      .sort((a, b) => (q && q.trim()) ? (b.s - a.s) : (b.bal - a.bal));
  },

  _renderSupList: () => {
    const box = document.getElementById('dashSupList');
    if (!box) return;
    const q = DashboardModule._typed('dashSupSearch');
    const list = DashboardModule._supplierList(q).slice(0, 60);
    const sel = DashboardModule._supPick;

    if (!list.length) {
      box.innerHTML = `<div style="text-align:center;padding:26px;color:var(--text-secondary);font-size:13px;">
        مفيش موردين مطابقين${q ? ' لـ "' + UI.esc(q) + '"' : ''}</div>`;
      return;
    }

    box.innerHTML = list.map(({ c, bal }) => {
      const owed = bal > 0.01;
      const on = sel === c.id;
      return `
        <div onclick="DashboardModule._pickSupplier(${c.id})"
             style="display:flex;align-items:center;justify-content:space-between;gap:10px;
                    padding:10px 12px;margin-bottom:6px;border-radius:10px;cursor:pointer;
                    border:1.5px solid ${on ? '#0891b2' : (owed ? '#fecaca' : '#cbd5e1')};
                    background:${on ? '#ECFEFF' : (owed ? '#fef2f2' : '#f8fafc')};"
             onmouseover="this.style.filter='brightness(0.96)'" onmouseout="this.style.filter=''">
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:14.5px;color:#0f172a;">${UI.esc(c.name)}</div>
            <div style="font-size:11px;color:#475569;">${UI.esc(c.phone || 'بدون رقم')}</div>
          </div>
          <div style="text-align:left;white-space:nowrap;">
            <div style="font-weight:900;font-size:14.5px;color:${owed ? '#dc2626' : '#475569'};">
              ${owed ? UI.cur(bal) : 'خالص'}
            </div>
            <div style="font-size:10px;font-weight:700;color:${owed ? '#dc2626' : '#475569'};">
              ${on ? '✓ مختار' : (owed ? 'اضغط للتفاصيل' : 'مفيش مستحقات')}
            </div>
          </div>
        </div>`;
    }).join('');
  },

  _pickFirstSupplier: () => {
    const q = DashboardModule._typed('dashSupSearch');
    const first = DashboardModule._supplierList(q)[0];
    if (first) DashboardModule._pickSupplier(first.c.id);
  },

  /* ============================================================
     📋 تفاصيل المورد + السداد فى نفس النافذة
     ============================================================ */
  _pickSupplier: (id) => {
    DashboardModule._supPick = id;
    DashboardModule._renderSupList();

    const S = Core.get();
    const sup = (S.customers || []).find(c => c.id === id);
    const box = document.getElementById('dashSupDetail');
    if (!sup || !box) return;

    const bal = (typeof SuppliersLedger !== 'undefined')
      ? SuppliersLedger.calculateBalance(id) : (sup.supplierDebt || 0);

    // 📜 حركات المورد بتواريخها — من دفتره الموحّد
    let rows = [];
    if (typeof SuppliersLedger !== 'undefined' && SuppliersLedger.getStatement) {
      try { rows = SuppliersLedger.getStatement(id) || []; } catch (e) { rows = []; }
    }
    const recent = rows.slice().reverse().slice(0, 40);

    const lines = recent.map(e => {
      const isCredit = (e.credit || 0) > 0.001;     // بضاعة عليك
      const amt = isCredit ? e.credit : e.debit;
      return `
        <tr>
          <td style="font-size:11.5px;color:var(--text-secondary);white-space:nowrap;">${UI.dateOnly(e.date)}</td>
          <td style="font-size:12px;">${UI.esc(e.description || e.type || '—')}</td>
          <td style="text-align:center;font-weight:800;color:${isCredit ? '#dc2626' : '#16a34a'};white-space:nowrap;">
            ${isCredit ? '+' : '−'}${UI.cur(amt)}
          </td>
        </tr>`;
    }).join('');

    const methodOpts = (typeof PayMethods !== 'undefined')
      ? PayMethods.optionsHTML('cash', true) : '<option value="cash">كاش</option>';

    box.innerHTML = `
      <div style="border-top:2px dashed var(--border);margin-top:12px;padding-top:12px;">

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:11px;">
          <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:9px;padding:10px;text-align:center;">
            <div style="font-size:11px;color:#991b1b;">المستحق حالياً</div>
            <div style="font-size:20px;font-weight:900;color:#dc2626;" id="supBalNow">${UI.cur(Math.max(0, bal))}</div>
          </div>
          <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:9px;padding:10px;text-align:center;">
            <div style="font-size:11px;color:#166534;">الباقي بعد السداد</div>
            <div style="font-size:20px;font-weight:900;color:#16a34a;" id="supBalAfter">${UI.cur(Math.max(0, bal))}</div>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:9px;margin-bottom:9px;">
          <div>
            <label class="form-label" style="font-size:11px;">💰 المبلغ المدفوع</label>
            <input type="number" id="supPayAmount" class="form-input" min="0" step="0.01"
                   placeholder="0" style="text-align:center;font-size:18px;font-weight:900;color:var(--green);"
                   oninput="DashboardModule._supRecalc(${id})"
                   onkeydown="if(event.key==='Enter'){event.preventDefault();DashboardModule._doSupplierPay(${id});}">
          </div>
          <div>
            <label class="form-label" style="font-size:11px;">💳 يُدفع من</label>
            <select id="supPayMethod" class="form-select">${methodOpts}</select>
          </div>
        </div>

        <div class="flex gap-2" style="margin-bottom:10px;flex-wrap:wrap;">
          <button class="btn btn-sm btn-secondary" onclick="DashboardModule._supFill(${id}, 1)">سداد كامل</button>
          <button class="btn btn-sm btn-secondary" onclick="DashboardModule._supFill(${id}, 0.5)">نص المبلغ</button>
          <input type="text" id="supPayNote" class="form-input form-input-sm" placeholder="ملاحظة (اختياري)" style="flex:1;min-width:130px;">
        </div>

        <button class="btn w-full" style="background:#0891b2;color:#fff;border:none;font-weight:900;font-size:15px;padding:12px;"
                onclick="DashboardModule._doSupplierPay(${id})">💸 تأكيد السداد</button>

        <details style="margin-top:12px;" ${recent.length ? '' : 'hidden'}>
          <summary style="cursor:pointer;font-weight:800;font-size:13px;color:#0891b2;padding:6px 0;">
            📜 تفاصيل الحساب بالتواريخ (${rows.length} حركة)
          </summary>
          <div class="table-wrapper" style="max-height:220px;overflow-y:auto;margin-top:8px;">
            <table style="font-size:12px;width:100%;table-layout:fixed;">
              <colgroup><col style="width:88px;"><col style="width:auto;"><col style="width:96px;"></colgroup>
              <thead style="position:sticky;top:0;background:var(--bg-surface);z-index:2;">
                <tr>
                  <th style="text-align:right;">التاريخ</th>
                  <th style="text-align:right;">البيان</th>
                  <th style="text-align:center;">المبلغ</th>
                </tr>
              </thead>
              <tbody>${lines || '<tr><td colspan="3" style="text-align:center;padding:14px;color:var(--text-secondary);">لا حركات</td></tr>'}</tbody>
            </table>
          </div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:6px;line-height:1.7;">
            <span style="color:#dc2626;font-weight:800;">+</span> بضاعة عليك للمورد &nbsp;·&nbsp;
            <span style="color:#16a34a;font-weight:800;">−</span> سداد منك له
          </div>
        </details>
      </div>`;

    setTimeout(() => document.getElementById('supPayAmount')?.focus(), 80);
  },

  _supFill: (id, ratio) => {
    const bal = (typeof SuppliersLedger !== 'undefined') ? SuppliersLedger.calculateBalance(id) : 0;
    const el = document.getElementById('supPayAmount');
    if (el) { el.value = Math.round(Math.max(0, bal) * ratio * 100) / 100; DashboardModule._supRecalc(id); }
  },

  /* 🧮 الباقى بيتحسب وأنت بتكتب — تشوف نتيجة قرارك قبل ما تاخده */
  _supRecalc: (id) => {
    const bal = (typeof SuppliersLedger !== 'undefined') ? SuppliersLedger.calculateBalance(id) : 0;
    const amt = parseFloat(document.getElementById('supPayAmount')?.value) || 0;
    const after = Math.round((bal - amt) * 100) / 100;
    const el = document.getElementById('supBalAfter');
    if (!el) return;
    if (after > 0.01) { el.textContent = UI.cur(after); el.style.color = '#16a34a'; }
    else if (after < -0.01) { el.textContent = 'له عندك ' + UI.cur(Math.abs(after)); el.style.color = '#b45309'; }
    else { el.textContent = 'متعادل ✔'; el.style.color = '#16a34a'; }
  },

  _doSupplierPay: (id) => {
    const S = Core.get();
    const sup = (S.customers || []).find(c => c.id === id);
    if (!sup) return UI.toast('المورد غير موجود', 'error');

    const amount = Math.round((parseFloat(document.getElementById('supPayAmount')?.value) || 0) * 100) / 100;
    const method = document.getElementById('supPayMethod')?.value || 'cash';
    const note = document.getElementById('supPayNote')?.value.trim() || '';
    if (amount <= 0) return UI.toast('أدخل مبلغاً صحيحاً', 'error');

    if (method !== 'external' && !PayMethods.canDebit(method, amount)) {
      return UI.toast(`رصيد ${PayMethods.shortName(method)} لا يكفي`, 'error');
    }

    const now = new Date().toISOString();
    const noteTxt = note ? ` — ${note}` : '';
    let move = null;

    if (method !== 'external') {
      move = PayMethods.debit(method, amount, {
        type: 'سداد للمورد', kind: 'supplier-payment', date: now,
        description: `سداد لـ ${sup.name}${noteTxt} — ${PayMethods.shortName(method)}`,
        extra: { supplierId: id, supplierName: sup.name, mode: method }
      });
      if (!S.nextIds.exp) S.nextIds.exp = 1;
      S.expenses.push({
        id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock',
        reason: `سداد لـ ${sup.name}${noteTxt} (${PayMethods.shortName(method)})`,
        amount, payMethod: method, date: now
      });
    } else {
      move = PayMethods.external('out', amount, {
        type: 'سداد للمورد', kind: 'supplier-payment', date: now,
        description: `سداد لـ ${sup.name}${noteTxt} — دفع خارجي`,
        extra: { supplierId: id, supplierName: sup.name, mode: 'external' }
      });
    }

    // القيد فى دفتر المورد — بيقلّل مستحقاته
    if (typeof SuppliersLedger !== 'undefined' && SuppliersLedger.addEntry) {
      SuppliersLedger.addEntry({
        supplierId: id, type: 'payment',
        description: `سداد من ${PayMethods.shortName(method)}${noteTxt}`,
        debit: amount, refType: 'cashMove', refId: move ? move.id : null, date: now
      });
    }

    Core.log('سداد للمورد', `${UI.cur(amount)} لـ ${sup.name} (${PayMethods.shortName(method)})`);
    Core.save();
    UI.toast(`✅ تم سداد ${UI.cur(amount)} لـ ${sup.name}`, 'success');
    if (typeof WaEvents !== 'undefined') setTimeout(() => WaEvents.fire('supplierPayment', { supplier: sup, amount, method }), 400);

    // نفضل فى النافذة ونحدّث الأرقام — ممكن يسدّد لمورد تانى
    DashboardModule._renderSupList();
    DashboardModule._pickSupplier(id);
    if (typeof DashboardModule.render === 'function' &&
        document.querySelector('.page.active')?.id === 'page-dashboard') {
      DashboardModule.render();
      DashboardModule._pickSupplier(id);
    }
  },

  goTransfer: () => DashboardModule.nav('expenses', () => {
    document.getElementById('tr_amount')?.focus();
    document.getElementById('tr_from')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }),

  goReturn: () => DashboardModule.nav('sales', () => {
    if (typeof SalesModule !== 'undefined' && SalesModule.switchTab) SalesModule.switchTab('returns');
  }),

  goCashStatement: () => DashboardModule.nav('expenses', () => {
    if (typeof ExpensesModule !== 'undefined' && ExpensesModule.openCashStatement) ExpensesModule.openCashStatement('all');
  }),

  goReports: () => DashboardModule.nav('reports'),

  /* ============================================================
     🪟 openCard — نافذة تفاصيل الكارت
     ============================================================ */
  _inPeriod: () => {
    const S = Core.get();
    const period = S.settings.dashboardPeriod || 'all';
    const today = Core.todayLocal();   // 🕛 V19.9 (P3-1): يوم الجهاز (12 بالليل) مش UTC
    const month = Core.localMonth();
    return (iso) => {
      if (!iso) return false;
      if (period === 'day') return Core.localDate(iso) === today;
      if (period === 'month') return Core.localMonth(iso) === month;
      return true;
    };
  },
  _periodLabel: () => {
    const p = Core.get().settings.dashboardPeriod || 'all';
    return p === 'day' ? 'اليوم' : p === 'month' ? 'هذا الشهر' : 'كل الفترات';
  },

  openCard: (key) => {
    const S = Core.get();
    const inP = DashboardModule._inPeriod();
    const label = DashboardModule._periodLabel();

    /* ---------- رصيد حساب معيّن ---------- */
    if (key.startsWith('method:')) {
      const mid = key.split(':')[1];
      const m = PayMethods.get(mid);
      const moves = CashLedger.getStatement(null, null, mid).slice().reverse().slice(0, 60);
      const rows = moves.map(mv => [
        UI.esc(mv.label),
        mv.dir === 'in' ? `<span style="color:var(--green);font-weight:800;">+${UI.cur(mv.amount)}</span>` : '—',
        mv.dir === 'out' ? `<span style="color:var(--red);font-weight:800;">−${UI.cur(mv.amount)}</span>` : '—',
        `<span style="font-weight:800;">${UI.cur(mv.runningBalance)}</span>`,
        `<span style="font-size:11px;">${UI.dateTime(mv.date)}</span>`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: `${m ? m.icon + ' ' + m.name : mid} — كشف الحساب`,
        subtitle: `الرصيد الحالي: ${UI.cur(PayMethods.getBalance(mid))} • ${moves.length} حركة معروضة`,
        color: m ? m.color : '#2563EB',
        body: ReportKit.table(
          [{label:'البيان'},{label:'وارد',center:true},{label:'صادر',center:true},{label:'الرصيد',center:true},{label:'التوقيت',center:true}],
          rows, 'لا توجد حركات على الحساب ده')
      });
    }

    /* ---------- كل الحسابات ---------- */
    if (key === 'allMethods') {
      const rows = PayMethods.active().map(m => {
        const b = PayMethods.getBalance(m.id);
        return [
          `${m.icon} <strong>${UI.esc(m.name)}</strong>`,
          `<span style="font-weight:900;color:${m.color};">${UI.cur(b)}</span>`,
          `<button class="btn btn-sm btn-secondary" onclick="document.getElementById('dashCardModal').remove();DashboardModule.openCard('method:${m.id}')">كشف الحساب</button>`
        ];
      });
      return ReportKit.modal({
        id: 'dashCardModal',
        title: '💰 كل الحسابات',
        subtitle: `الإجمالي: ${UI.cur(PayMethods.totalBalance())}`,
        color: '#16a34a',
        body: ReportKit.table([{label:'الحساب'},{label:'الرصيد',center:true},{label:'',center:true}], rows)
      });
    }

    /* ---------- المبيعات ---------- */
    if (key === 'sales') {
      const invs = SalesBook.invoices().filter(v => inP(v.date)).slice().reverse().slice(0, 80);
      const rows = invs.map(v => [
        `<strong>${v.isEdit ? '✏️ تعديل ' : ''}#${v.id}</strong>`,
        UI.esc(v.customerName || 'عميل نقدي'),
        `<span style="color:var(--green);font-weight:800;">${UI.cur(v.total)}</span>`,
        UI.cur(v.paid),
        `<span style="color:var(--red);">${UI.cur(v.remainingDebt || 0)}</span>`,
        `<span style="font-size:11px;">${UI.dateTime(v.date)}</span>`,
        SendKit.btns({ fn: 'SalesModule.waInvoice', args: v.id, doc: 'invoice', cid: v.customerId, small: true })
      ]);
      const tot = invs.reduce((a, v) => a + (v.total || 0), 0);
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: `📈 المبيعات — ${label}`,
        subtitle: `${SalesBook.count(invs)} فاتورة • إجمالي المعروض: ${UI.cur(tot)}`,
        color: '#16a34a',
        body: ReportKit.table(
          [{label:'الفاتورة'},{label:'العميل'},{label:'الإجمالي',center:true},{label:'المدفوع',center:true},{label:'المتبقي',center:true},{label:'التوقيت',center:true},{label:'',center:true}],
          rows, 'لا توجد فواتير في الفترة دي')
      });
    }

    /* ---------- الأرباح ---------- */
    /* (سلّم الربح فى DashboardModule.profitLadderHTML — بيقرا من ProfitLedger.summary بس) */
    if (key === 'profit') {
      const invs = SalesBook.invoices().filter(v => inP(v.date));
      const rows = invs.slice().reverse().slice(0, 60).map(v => {
        const P = (typeof ReportsModule !== 'undefined' && ReportsModule._invoiceProfit)
          ? ReportsModule._invoiceProfit(v) : { revenue: v.total, cost: 0, net: 0, margin: 0 };
        return [
          `<strong>#${v.id}</strong>`,
          UI.esc(v.customerName || 'عميل نقدي'),
          UI.cur(P.revenue),
          `<span style="color:var(--text-secondary);">${UI.cur(P.cost)}</span>`,
          `<span style="font-weight:900;color:${P.net >= 0 ? 'var(--green)' : 'var(--red)'};">${UI.cur(P.net)}</span>`,
          `<span style="font-size:11px;">${P.margin}%</span>`
        ];
      });
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: `💎 الأرباح — ${label}`,
        subtitle: 'التكلفة محسوبة بسعر الشراء وقت البيع',
        color: '#16a34a',
        body: DashboardModule.profitLadderHTML(inP) +
          `<div style="font-weight:900;font-size:14px;margin:16px 0 6px;">🧾 ربح كل فاتورة <span style="font-weight:700;font-size:12px;color:var(--text-secondary);">(قبل المرتجعات والهالك والمصروفات)</span></div>` +
          ReportKit.table(
          [{label:'الفاتورة'},{label:'العميل'},{label:'البيع',center:true},{label:'التكلفة',center:true},{label:'ربح الفاتورة',center:true},{label:'الهامش',center:true}],
          rows, 'لا توجد فواتير في الفترة دي')
      });
    }

    /* ---------- التوريدات ---------- */
    if (key === 'supplies') {
      const sup = (S.supplies || []).filter(x => inP(x.date)).slice().reverse().slice(0, 60);
      const rows = sup.map(x => [
        UI.esc(x.supplierName || '—'),
        UI.esc(x.productName || '—'),
        UI.qty(x.qty || 0),
        UI.cur(x.total || 0),
        UI.cur(x.paid || 0),
        `<span style="color:var(--red);">${UI.cur(x.remaining || 0)}</span>`,
        `<span style="font-size:11px;">${UI.dateOnly(x.date)}</span>`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: `🚚 التوريدات — ${label}`,
        subtitle: `${sup.length} عملية توريد`,
        color: '#0891b2',
        body: ReportKit.table(
          [{label:'المورد'},{label:'الصنف'},{label:'الكمية',center:true},{label:'الإجمالي',center:true},{label:'المدفوع',center:true},{label:'المتبقي',center:true},{label:'التاريخ',center:true}],
          rows, 'لا توجد توريدات في الفترة دي')
      });
    }

    /* ---------- مستحقات الموردين ---------- */
    if (key === 'owedSuppliers' || key === 'paidSuppliers' || key === 'supOnThem') {
      const onThem = key === 'supOnThem';
      const list = Balances.totals().lists[onThem ? 'supOnThem' : 'supOnUs'];
      const rows = list.map(x => [
        `<strong>${UI.esc(x.c.name)}</strong>${x.c.archived ? ' <span class="badge">📦 مؤرشف</span>' : ''}`,
        UI.esc(x.c.phone || '—'),
        `<span style="color:${onThem ? 'var(--green)' : 'var(--red)'};font-weight:900;">${UI.cur(x.bal)}</span>`,
        `<button class="btn btn-sm btn-secondary" onclick="document.getElementById('dashCardModal').remove();Person.open(${x.c.id})">📒 الحساب</button>
         ${onThem ? '' : `<button class="btn btn-sm btn-secondary" onclick="document.getElementById('dashCardModal').remove();SuppliersModule.openPay(${x.c.id})">سداد</button>`}`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal',
        title: onThem ? '🟢 لينا عند الموردين' : '🔴 علينا للموردين',
        subtitle: `${list.length} مورد • الإجمالي: ${UI.cur(list.reduce((a, x) => a + x.bal, 0))}`,
        color: onThem ? '#16a34a' : '#dc2626',
        body: ReportKit.table([{label:'المورد'},{label:'الموبايل'},{label: onThem ? 'لينا عنده' : 'له عندنا',center:true},{label:'',center:true}], rows, onThem ? 'مفيش مورد لينا عنده حاجة' : 'مفيش حاجة علينا للموردين')
      });
    }

    /* ---------- للعملاء عندنا (V19.2) ---------- */
    if (key === 'custForThem') {
      const list = Balances.totals().lists.custForThem;
      const rows = list.map(x => [
        `<strong>${UI.esc(x.c.name)}</strong>${x.c.archived ? ' <span class="badge">📦 مؤرشف</span>' : ''}`,
        UI.esc(x.c.phone || '—'),
        `<span style="color:var(--red);font-weight:900;">${UI.cur(x.bal)}</span>`,
        `<button class="btn btn-sm btn-secondary" onclick="document.getElementById('dashCardModal').remove();Person.open(${x.c.id})">📒 الحساب</button>`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal', title: '🔴 للعملاء عندنا (علينا)',
        subtitle: `${list.length} عميل • الإجمالي: ${UI.cur(list.reduce((a, x) => a + x.bal, 0))}`, color: '#dc2626',
        body: ReportKit.table([{label:'العميل'},{label:'الموبايل'},{label:'له عندنا',center:true},{label:'',center:true}], rows, 'مفيش عميل له عندنا حاجة')
      });
    }

    /* ---------- ديون العملاء ---------- */
    if (key === 'customerDebts') {
      const list = Balances.totals().lists.custOnThem;
      const rows = list.map(x => [
        `<strong>${UI.esc(x.c.name)}</strong>${x.c.archived ? ' <span class="badge">📦 مؤرشف</span>' : ''}`,
        UI.esc(x.c.phone || '—'),
        `<span style="color:var(--red);font-weight:900;">${UI.cur(x.bal)}</span>`,
        `<button class="btn btn-sm btn-success" onclick="document.getElementById('dashCardModal').remove();CRMModule.openCollect(${x.c.id})">💵 تحصيل</button>
         ${SendKit.btns({ fn: 'CRMModule.waStatementFull', args: x.c.id, doc: 'statement', cid: x.c.id, small: true })}`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal',
        title: '🟢 متبقى على العملاء (لينا)',
        subtitle: `${list.length} عميل • الإجمالي: ${UI.cur(list.reduce((a, x) => a + x.bal, 0))}`,
        color: '#dc2626',
        body: ReportKit.table([{label:'العميل'},{label:'الموبايل'},{label:'المديونية',center:true},{label:'',center:true}], rows, 'مفيش ديون على العملاء 🎉')
      });
    }

    /* ---------- السحب الشخصي ---------- */
    if (key === 'personal') {
      const list = (S.expenses || []).filter(e => e.kind === 'personal' && inP(e.date)).slice().reverse();
      const rows = list.map(e => [UI.esc(e.reason), UI.cur(e.amount), `<span style="font-size:11px;">${UI.dateTime(e.date)}</span>`]);
      return ReportKit.modal({
        id: 'dashCardModal',
        title: `👤 مسحوبات صاحب المعرض — ${label}`,
        subtitle: `الإجمالي: ${UI.cur(list.reduce((a, e) => a + e.amount, 0))}`,
        color: '#2563EB',
        body: ReportKit.table([{label:'البيان'},{label:'المبلغ',center:true},{label:'التوقيت',center:true}], rows, 'مفيش مسحوبات')
      });
    }

    /* ---------- الأصناف الناقصة ---------- */
    if (key === 'lowStock') {
      const list = (S.inventory || []).filter(i => (i.qty || 0) < 5).sort((a, b) => (a.qty || 0) - (b.qty || 0));
      const rows = list.map(i => [
        `<strong>${UI.esc(i.name)}</strong>`,
        `<span style="color:${(i.qty || 0) <= 0 ? 'var(--red)' : '#f59e0b'};font-weight:900;">${UI.qty(i.qty || 0)}</span>`,
        UI.cur(i.sellPrice || 0),
        UI.esc(i.barcode || '—')
      ]);
      return ReportKit.modal({
        id: 'dashCardModal',
        title: '⚠️ أصناف شارفت على النفاد',
        subtitle: `${list.length} صنف تحت 5 قطع`,
        color: '#f59e0b',
        body: ReportKit.table([{label:'الصنف'},{label:'المتاح',center:true},{label:'سعر البيع',center:true},{label:'الباركود',center:true}], rows, 'كل الأصناف متوفرة 🎉')
      });
    }

    /* ---------- قيمة المخزون ---------- */
    if (key === 'inventory') {
      const list = (S.inventory || []).filter(i => (i.qty || 0) > 0)
        .map(i => ({ i, val: (i.qty || 0) * (i.buyPrice || 0) }))
        .sort((a, b) => b.val - a.val).slice(0, 80);
      const rows = list.map(x => [
        `<strong>${UI.esc(x.i.name)}</strong>`,
        UI.qty(x.i.qty || 0),
        UI.cur(x.i.buyPrice || 0),
        `<span style="font-weight:800;">${UI.cur(x.val)}</span>`,
        `<span style="color:var(--green);">${UI.cur(((x.i.sellPrice || 0) - (x.i.buyPrice || 0)) * (x.i.qty || 0))}</span>`
      ]);
      const total = (S.inventory || []).reduce((a, i) => a + ((i.qty || 0) * (i.buyPrice || 0)), 0);
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: '💎 قيمة المخزون',
        subtitle: `الإجمالي بسعر الشراء: ${UI.cur(total)}`,
        color: '#4f46e5',
        body: ReportKit.table(
          [{label:'الصنف'},{label:'الكمية',center:true},{label:'سعر الشراء',center:true},{label:'قيمة المخزون',center:true},{label:'الربح المتوقع',center:true}],
          rows, 'المخزن فاضي')
      });
    }

    /* ---------- 🧮 صافى المبيعات (V20.2.1) ---------- */
    if (key === 'netSales') {
      const sales = SalesBook.total(inP), rets = SalesBook.returnsTotal(inP), net = SalesBook.net(inP);
      const line = (l, v, c, b) => `<div style="display:flex;justify-content:space-between;padding:10px 4px;border-bottom:1px solid var(--border);${b ? 'font-size:17px;font-weight:900;' : 'font-size:14px;font-weight:700;'}"><span>${l}</span><span style="color:${c};">${v}</span></div>`;
      return ReportKit.modal({
        id: 'dashCardModal',
        title: `🧮 صافى المبيعات — ${label}`,
        subtitle: 'المبيعات ناقص المرتجعات فى نفس الفترة',
        color: '#059669',
        body: line('💰 إجمالى المبيعات', UI.cur(sales), 'var(--green)') +
              line('↩️ المرتجعات', 'تم تنزيل ' + UI.cur(rets), 'var(--red)') +
              line('🧮 صافى المبيعات', UI.cur(net), 'var(--text-primary)', true) +
              `<div style="display:flex;gap:8px;margin-top:12px;"><button class="btn btn-secondary btn-sm" onclick="DashboardModule.openCard('sales')">📈 الفواتير</button><button class="btn btn-secondary btn-sm" onclick="DashboardModule.openCard('returns')">↩️ المرتجعات</button></div>`
      });
    }

    /* ---------- المرتجعات ---------- */
    if (key === 'returns') {
      const list = (S.returns || []).filter(r => inP(r.date)).slice().reverse().slice(0, 60);
      const rows = list.map(r => [
        `<strong>#${r.id}</strong>`,
        UI.esc(r.customerName || 'نقدي'),
        UI.esc(r.productName || '—'),
        `<span style="color:var(--red);font-weight:800;">${UI.cur(r.amount)}</span>`,
        `<span style="font-size:11px;">${UI.dateTime(r.date)}</span>`
      ]);
      return ReportKit.modal({
        id: 'dashCardModal', wide: true,
        title: `↩️ المرتجعات — ${label}`,
        subtitle: `${list.length} مرتجع • الإجمالي: ${UI.cur(list.reduce((a, r) => a + (r.amount || 0), 0))}`,
        color: '#dc2626',
        body: ReportKit.table(
          [{label:'المرتجع'},{label:'العميل'},{label:'الأصناف'},{label:'القيمة',center:true},{label:'التوقيت',center:true}],
          rows, 'مفيش مرتجعات في الفترة دي')
      });
    }
  },

  setPeriod: (p) => {
    Core.get().settings.dashboardPeriod = p;
    Core.save();
    DashboardModule.render();
  }
};


if (typeof window !== 'undefined') window.DashboardModule = DashboardModule;
