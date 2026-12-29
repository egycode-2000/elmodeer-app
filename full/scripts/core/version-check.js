/* ============================================================
   version-check.js — إيه اللى شغّال فعلاً؟
   ============================================================
   المشكلة اللى بيحلّها:
   البرنامج بيشتغل صح عندك، وعند العميل بيطلع بشكل مختلف. السبب
   دايماً واحد: ملف مانتسخش، أو نُسخ ومش مربوط فى index.html،
   أو النسخة المبنية اتعملت قبل التعديل.

   من غير الشاشة دى بنخمّن. معاها بنعرف فى ثانية.

   الفكرة: كل ملف بيسجّل نفسه هنا لما يتحمّل. اللى مش موجود
   فى القايمة = مش محمّل عند العميل، والميزة بتاعته مش شغالة.
   ============================================================ */
'use strict';

const VersionCheck = {

  BUILD: '5.2.0',
  DATE: '2026-09',

  /* الملفات اللى لازم تكون محمّلة، ومعاها الميزة اللى بتتعطّل
     لو واحد ناقص — عشان الرسالة تبقى مفيدة مش تقنية. */
  REQUIRED: [
    ['Core',            'storage.js',          'حفظ البيانات'],
    ['UI',              'ui-utils.js',         'الأدوات العامة'],
    ['Auth',            'auth.js',             'الدخول والصلاحيات'],
    ['License',         'license.js',          'التفعيل'],
    ['PayMethods',      'pay-methods.js',      'طرق التحصيل والحسابات'],
    ['Bundles',         'bundles.js',          'نظام الباكج'],
    ['Deposits',        'deposits.js',         'بنود الإيداع ورأس المال'],
    ['ContactLedger',   'contact-ledger.js',   'كشوف الحسابات'],
    ['CashLedger',      'cash-ledger.js',      'الكشف المركزي'],
    ['Brand',           'brand.js',            'ترويسة الرسائل'],
    ['InvoiceTemplate', 'invoice-template.js', 'شكل الفاتورة المرسلة'],
    ['ReturnTemplate',  'return-template.js',  'شكل رسالة المرتجع'],
    ['ExchangeTemplate', 'exchange-template.js', 'شكل رسالة التبديل'],
    ['WhatsApp',        'whatsapp.js',         'محرك رسائل الواتساب'],
    ['ReportKit',       'report-kit.js',       'ترويسة التقارير والتصدير'],
    ['ActionFeedback',  'action-feedback.js',  'إشعار التنفيذ'],
    ['SalesModule',     'sales.js',            'شاشة البيع'],
    ['CRMModule',       'customers.js',        'العملاء'],
    ['SuppliersModule', 'suppliers.js',        'الموردين'],
    ['ExpensesModule',  'expenses.js',         'المصروفات والخزنة'],
    ['ReportsModule',   'reports.js',          'التقارير'],
    ['SettingsModule',  'settings.js',         'الإعدادات'],
    ['DashboardModule', 'dashboard.js',        'لوحة التحكم'],
    ['WhatsAppUI',      'whatsapp-ui.js',      'شاشة الواتساب'],
    ['SecretCode',      'secret-code.js',      'الكود الخفى'],
    ['MsgVars',         'msg-vars.js',         'متغيّرات الرسايل'],
    ['MsgPreview',      'msg-preview.js',      'معاينة الرسايل'],
    ['SmartSearch',     'smart-search.js',     'البحث الذكى'],
    ['Demo',            'demo-mode.js',        'الوضع التجريبى'],
    ['Units',           'units.js',            'وحدات الأصناف'],
    ['Explain',         'explain.js',          'الرسايل المفسّرة'],
    ['WaEvents',        'wa-events.js',        'أحداث الواتساب'],
    ['DueTracker',      'due-tracker.js',      'مواعيد الآجل'],
    ['ItemForm',        'item-form.js',        'صنف جديد'],
    ['PurchaseModule',  'purchase.js',         'فاتورة الشراء'],
    ['PrintKit',        'print-kit.js',        'الطباعة والـ PDF'],
    ['Shifts',          'shifts.js',           'الوردية'],
    ['StockCount',      'stock-count.js',      'الجرد'],
    ['PurchaseReturn',  'purchase-return.js',  'مرتجع المشتريات'],
    ['ImportContacts',  'import-contacts.js',  'استيراد Excel'],
    ['Layaway',         'layaway.js',          'حجز صنف مش موجود'],
    ['Exchange',        'exchange.js',         'التبديل'],
    ['Privacy',         'privacy.js',          'حجب عملاء وموردين'],
    ['Labels',          'labels.js',           'طباعة الباركود'],
    ['OwnerAccount',    'owner-account.js',    'حساب صاحب المعرض'],
    ['FocusFix',        'focus-fix.js',        'علاج التهنيجة وسكرول النوافذ'],
    ['GlobalSearch',    'global-search.js',    'شريط البحث الكبير'],
    ['Shortcuts',       'shortcuts.js',        'اختصارات الكيبورد'],
    ['DashLayout',      'dash-layout.js',      'ترتيب لوحة التحكم'],
    ['Person',          'person.js',           'تعديل الدفعات + التعامل بدون بضاعة'],
    ['PersonPage',      'person-page.js',      'صفحة العميل والمورد الكاملة'],
    ['StatementBook',   'statement-book.js',   'كشف الحساب شكل الدفتر'],
    ['Showcase',        'showcase.js',         'نسخة العرض'],
    ['Idx',             'idx.js',              'فهرس الأصناف والأشخاص'],
    ['Balances',        'balances.js',         'مصدر واحد للأرصدة + فحص التطابق'],
    ['NumField',        'num-field.js',        'خانة الأرقام الذكية'],
    ['Calc',            'calc.js',             'الآلة الحاسبة العايمة'],
    ['PerfMeter',       'perf-meter.js',       'عدّاد السرعة'],
    ['WaWeb',           'wa-web.js',           'واتساب جوه البرنامج'],
    ['WaBox',           'wa-box.js',           'صندوق الواتساب والكروت السريعة'],
    ['Details',         'person.js',           'تفاصيل أى حركة'],
    ['StockAdjust',     'stock-adjust.js',     'الإضافة للمخزن والهالك'],
    ['Wastage',         'stock-adjust.js',     'حساب الهالك وعجز الجرد']
  ],

  scan: () => {
    return VersionCheck.REQUIRED.map(([name, file, feature]) => ({
      name, file, feature,
      loaded: typeof window[name] !== 'undefined'
    }));
  },

  /* فحوصات إضافية: الملف محمّل بس ناقصه التعديل الأخير؟ */
  featureChecks: () => {
    const out = [];
    const has = (obj, fn) => typeof window[obj] !== 'undefined'
      && typeof window[obj][fn] === 'function';

    out.push({ label: 'الترويسة بتتحط على كل رسالة', ok: has('Brand', 'wrap') });
    out.push({ label: 'إيصال المرتجع بشكل الفاتورة',  ok: has('ReturnTemplate', 'render') });
    out.push({ label: 'الأرقام بتتظبط للصيغة الدولية', ok: has('UI', 'normalizePhone') });
    out.push({ label: 'الكميات الكسرية',              ok: has('UI', 'qty') });
    out.push({ label: 'قوالب الرسائل بتتبدل صح',      ok: has('UI', 'unfilledVars') });
    out.push({ label: 'الواتساب بيبعت من جوه البرنامج', ok: has('UI', 'waBridgeReady') });
    out.push({ label: 'ترويسة وفوتر التقارير',         ok: has('ReportKit', 'decorate') });
    out.push({ label: 'كروت لوحة التحكم بتفتح تفاصيل', ok: has('DashboardModule', 'openCard') });
    out.push({ label: 'إنقاذ بيانات النسخ القديمة',    ok: !!(window.egycode && window.egycode.dataLocations) });
    out.push({ label: 'جسر الواتساب متاح',            ok: !!(window.egycode && window.egycode.wa) });
    out.push({ label: 'الكود الخفى شغال فى أى شاشة',   ok: has('SecretCode', 'open') && window.SecretCode._bound === true });
    out.push({ label: 'معاينة الرسالة قبل الإرسال',     ok: has('MsgPreview', 'open') });
    out.push({ label: 'كل المتغيّرات فى كل قالب',        ok: has('MsgVars', 'fill') });
    out.push({ label: 'رسالة البداية والختام',          ok: has('Brand', 'intro') && has('Brand', 'outro') });
    out.push({ label: 'البحث الذكى والإكمال التلقائى',   ok: has('SmartSearch', 'attach') && has('Searchable', 'reattach') });
    out.push({ label: 'الوضع التجريبى',                 ok: has('Demo', 'enter') });
    out.push({ label: 'مفتاح الدفع الخارجى',           ok: has('PayMethods', 'externalEnabled') });
    out.push({ label: 'الدفع الخارجى منفصل عن الخزنة',  ok: has('PayMethods', 'externalTotals') });
    out.push({ label: 'شاشة البيع الكبيرة (V19.5)',      ok: has('SalesModule', 'openFull') && has('SalesModule', 'setPayMode') && has('SalesModule', 'saveEdit') });
    out.push({ label: 'أرقام الفلوس من مصدر واحد (V19.9.2)', ok: has('ProfitLedger', 'forfeitedDeposits') && has('CashLedger', 'audit') && has('ProfitLedger', 'freezeLegacyCosts') });
    out.push({ label: 'ربط الواتساب من أول دوسة + سلّم الربح (V19.9.1)', ok: has('WhatsAppUI', 'restartLine') && has('WhatsAppUI', 'newLink') && has('DashboardModule', 'profitLadderHTML') });
    out.push({ label: 'حماية البيانات والأرقام الموحّدة (V19.9)', ok: has('ProfitLedger', 'summary') && has('SpaceGuard', 'settingsHTML') && has('InvoiceBook', 'remaining') });
    out.push({ label: 'التحديث لوحده + الفاتورة PDF (V19.8)', ok: has('UpdaterUI', 'install') && has('InvoiceSend', 'send') });
    out.push({ label: 'الواتساب شغال دايماً (V19.7)',    ok: has('WaWeb', 'boot') && has('WaBox', 'cardsHTML') });
    out.push({ label: 'تعديل الفواتير (V19.6)',          ok: has('InvoiceBook', 'current') && has('InvoiceEdit', 'save') && has('SalesBook', 'invoices') && has('InvEditUI', 'open') });
    return out;
  },

  /* ---------- الشاشة ---------- */
  show: async () => {
    const mods = VersionCheck.scan();
    const feats = VersionCheck.featureChecks();
    const missing = mods.filter(m => !m.loaded);
    const badFeats = feats.filter(f => !f.ok);

    // حالة الجسر لو متاح
    let bridge = null;
    if (window.egycode && window.egycode.wa) {
      try { bridge = await window.egycode.wa.diag(); } catch (e) { /* تجاهل */ }
    }

    const row = (ok, main, sub) => `
      <div style="display:flex;align-items:center;gap:10px;padding:7px 10px;border-radius:7px;
                  background:${ok ? 'transparent' : '#FEF2F2'};margin-bottom:2px;">
        <span style="flex:0 0 auto;font-size:14px;">${ok ? '✅' : '❌'}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:13px;font-weight:${ok ? '600' : '800'};color:${ok ? 'var(--text-primary)' : '#991b1b'};">${main}</div>
          ${sub ? `<div style="font-size:11px;color:var(--text-secondary);">${sub}</div>` : ''}
        </div>
      </div>`;

    const verdict = (missing.length || badFeats.length)
      ? `<div style="background:#FEF2F2;border:1.5px solid #fca5a5;border-radius:10px;padding:14px;margin-bottom:16px;">
           <div style="font-weight:900;color:#991b1b;font-size:15px;margin-bottom:6px;">⚠️ النسخة ناقصة</div>
           <div style="font-size:13px;color:#7f1d1d;line-height:1.9;">
             فيه ${missing.length} ملف مش محمّل و${badFeats.length} ميزة مش شغالة.
             خد صورة من الشاشة دي وابعتها لـ EGYCODE.
           </div>
         </div>`
      : `<div style="background:#F0FDF4;border:1.5px solid #86efac;border-radius:10px;padding:14px;margin-bottom:16px;">
           <div style="font-weight:900;color:#15803d;font-size:15px;">✅ النسخة كاملة</div>
           <div style="font-size:13px;color:#166534;">كل الملفات محمّلة وكل المميزات شغالة.</div>
         </div>`;

    const bridgeBlock = bridge ? `
      <h4 style="font-weight:800;font-size:14px;margin:18px 0 8px;">📲 جسر الواتساب</h4>
      ${row(bridge.local && bridge.local.depsInstalled, 'مكتبة الواتساب منصّبة',
            bridge.local ? bridge.local.resolvedDir : '')}
      ${row(bridge.bridge && bridge.bridge.authWritable !== false,
            'مجلد الجلسة قابل للكتابة',
            bridge.bridge ? bridge.bridge.authDir : 'الجسر مش رادّ')}
      ${row(bridge.local && bridge.local.childRunning, 'الجسر شغّال دلوقتي')}
      ${(bridge.bridge && bridge.bridge.authWritable === false) ? `
        <div style="background:#FEF2F2;border-radius:8px;padding:11px 13px;font-size:12.5px;color:#991b1b;line-height:1.8;margin-top:8px;">
          🔑 <strong>ده سبب إن الـ QR بيطلع والربط مايكملش.</strong>
          واتساب بيحاول يحفظ مفاتيح الجلسة والمكان مش بيقبل الكتابة.
          نصّب البرنامج في مكان تاني أو شغّله كمسؤول.
        </div>` : ''}` : '';

    const old = document.getElementById('verCheckModal');
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'verCheckModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '2147483646';
    m.innerHTML = `
      <div class="login-card" style="max-width:620px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;border-bottom:3px solid var(--gold);padding-bottom:12px;margin-bottom:14px;">
          <div style="font-size:19px;font-weight:900;color:var(--gold);">🩺 فحص النسخة</div>
          <div style="font-size:12px;color:var(--text-secondary);">
            إصدار ${VersionCheck.BUILD} • ${VersionCheck.DATE}
          </div>
        </div>

        ${verdict}

        <h4 style="font-weight:800;font-size:14px;margin:0 0 8px;">📦 الملفات (${mods.filter(x => x.loaded).length} من ${mods.length})</h4>
        ${mods.map(x => row(x.loaded, x.feature, x.file)).join('')}

        <h4 style="font-weight:800;font-size:14px;margin:18px 0 8px;">⚙️ المميزات</h4>
        ${feats.map(x => row(x.ok, x.label)).join('')}

        ${bridgeBlock}

        <div style="display:flex;gap:8px;margin-top:16px;">
          <button class="btn btn-primary" style="flex:1;" onclick="VersionCheck.copyReport()">📋 انسخ التقرير</button>
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('verCheckModal').remove()">إغلاق</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  },

  /* تقرير نصّى يتبعت واتساب */
  copyReport: () => {
    const mods = VersionCheck.scan();
    const feats = VersionCheck.featureChecks();
    const lines = [
      `فحص نسخة ELMODEER ${VersionCheck.BUILD}`,
      new Date().toLocaleString('ar-EG'),
      '',
      'الملفات الناقصة:',
      ...(mods.filter(m => !m.loaded).map(m => `❌ ${m.file} — ${m.feature}`)),
      '',
      'المميزات المعطّلة:',
      ...(feats.filter(f => !f.ok).map(f => `❌ ${f.label}`))
    ];
    if (!mods.some(m => !m.loaded) && !feats.some(f => !f.ok)) {
      lines.push('✅ كل حاجة سليمة');
    }
    const text = lines.join('\n');
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text)
        .then(() => UI.toast('اتنسخ — ابعته لـ EGYCODE', 'success'))
        .catch(() => UI.toast('انسخ من الشاشة يدوياً', 'warning'));
    }
  }
};

if (typeof window !== 'undefined') window.VersionCheck = VersionCheck;
