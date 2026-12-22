/* ============================================================
   core.js — قلب النظام: الحالة (State) + التخزين + النسخ الاحتياطي
   ============================================================ */
'use strict';

const Core = (() => {
  const KEY = 'egycode_erp_v5_master';
  const BACKUP_KEY = 'egycode_erp_v5_autobackup';
  const MAX_SNAPSHOTS = 5;            // نحتفظ بآخر 5 نسخ تلقائية (كانت 8 — بتاكل مساحة ووقت)
  const SNAPSHOT_GAP_MS = 5 * 60000;  // نسخة تلقائية جديدة كل 5 دقائق على الأكثر
  const SAVE_DEBOUNCE_MS = 300;       // 🚀 Debouncing: تأجيل الحفظ 300ms لمنع تجميد الواجهة
  let State = {};
  let saveTimer = null;               // 🚀 تايمر الـ Debounce
  let lastSnapshotAt = 0;             // ⚡ آخر مرة أخدنا فيها نسخة (فى الذاكرة)
  let snapshotsDisabled = false;      // 🛑 يتقفل لو المساحة امتلت

  // ✨ قوالب رسائل WhatsApp الافتراضية (قابلة للتعديل من الإعدادات)
  const DEFAULT_MESSAGES = {
    customerDebtReminder:
`السلام عليكم أ. {name} 🌹

تذكير بسيط بخصوص حضرتك:
المتبقي عليكم لدينا: *{amount}*

نتشرف بتعاملكم 💛
{showroom}`,

    customerStatement:
`السلام عليكم أ. {name} 🌹

كشف حساب حضرتك:

📊 إجمالي التعاملات: {total}
✅ المدفوع: {paid}
💰 المتبقي: *{debt}*

نتشرف بتعاملكم 💛
{showroom}`,

    salesInvoiceReceipt:
`شكراً لتعاملكم معنا أ. {name} 🌹

🧾 فاتورة رقم: #{invoiceId}

📊 الإجمالي: {total}
✅ المدفوع: {paid}
💰 المتبقي: {remaining}

نتشرف بزيارتكم مجدداً 💛
{showroom}`,

    supplierBalanceNotice:
`السلام عليكم أ. {name} 🌹

بخصوص حساب التوريدات:
المستحق لحضرتك لدينا: *{amount}*

وشكراً لتعاونكم 💼
{showroom}`,

    supplierStatement:
`السلام عليكم أ. {name} 🌹

كشف حساب التوريدات:

📦 إجمالي التوريدات: {supplied}
✅ المدفوع: {paid}
💰 الرصيد: *{balance}*

وشكراً لتعاونكم 💼
{showroom}`
  };

  // الحالة الافتراضية لنظام جديد
  const def = () => ({
    inventory: [], invoices: [], customers: [], returns: [], layaways: [], expenses: [], inbound: [], supplies: [], cashMoves: [], auditLog: [],
    safeBalance: 0,
    methodBalances: {},   // 💳 أرصدة طرق التحصيل غير الكاش (فودافون/إنستا باي...)
    nextIds: { cust: 1, item: 1, inv: 1, ret: 1, lay: 1, exp: 1, sup: 1, cash: 1 },
    settings: {
      showroomName: 'معرض EGYCODE', passAdmin: '123', passAssistant: '456',
      countryCode: '20',
      closingScope: 'all',        // 📋 نطاق إقفال اليومية: 'all' كل الحسابات | 'cashOnly' الكاش فقط
      paymentMethods: null,       // 💳 طرق التحصيل — بتتزرع الافتراضية من PayMethods أول استخدام
      categories: ['الموردين'],   // V10: فئات العملاء اختيارية — "الموردين" نوع ثابت
      expenseBuckets: ['إيجار', 'كهرباء ومياه', 'رواتب وعمالة', 'صيانة', 'نقل وشحن', 'متنوع'],
      dashboardPeriod: 'all',
      dashboardCards: { safe: true, salesTotal: true, netSales: true, suppliesTotal: true, paidSuppliers: true, owedSuppliers: true, customerDebts: true, lowStock: true, inventoryValue: true, returns: false },
      // 👤 كروت المساعد — مستقلة تماماً عن كروت المدير (المدير هو اللى يحددها)
      dashboardCardsAssistant: { safe: false, salesTotal: false, netSales: false, suppliesTotal: false, paidSuppliers: false, owedSuppliers: false, customerDebts: true, lowStock: true, inventoryValue: false, returns: false },
      // ⚡ أزرار الوصول السريع فى لوحة التحكم (لكل دور)
      quickActions: { newSale: true, collect: true, purchase: true, newItem: true, layaway: true, addCustomer: true, addSupply: true, expense: true, transfer: true, returnItem: true, cashStatement: true, reports: true },
      quickActionsAssistant: { newSale: true, collect: true, purchase: true, newItem: true, layaway: true, addCustomer: true, addSupply: false, expense: false, transfer: false, returnItem: true, cashStatement: false, reports: false },
      allowFractionalQty: true,   // 🔢 السماح ببيع أجزاء من القطعة (1.25 مثلاً)
      waPreview: true,            // 👁️ معاينة أى رسالة واتساب قبل ما تتبعت
      allowExternalPayment: true, // 🤝 السماح بـ"دفع خارجى" (فلوس بره حساباتنا — بتتحسب ومابتدخلش الخزنة)
      secretCode: undefined,      // 🔐 الكود الخفى — لو undefined بيستخدم الافتراضى من secret-code.js
      backupLinks: [],            // ☁️ لينكات النسخ الاحتياطى (درايف/ون درايف...) [{name, url}]
      askBackupOnExit: true,      // 🚪 تذكير بالنسخ الاحتياطى عند إغلاق البرنامج
      messages: { ...DEFAULT_MESSAGES },
      permissions: {
        sell: true, addClient: true, manageCustomers: true, manageInventory: true, manageSuppliers: true,
        editData: true, manageExpenses: true, viewReports: true, returns: true, collectDebt: true,
        viewSalesTotal: true, showProfits: false, manageBackup: false
      }
    }
  });

  // ضمان وجود كل الحقول حتى لو الملف قديم (هجرة آمنة)
  function migrate(s) {
    const d = def();
    s.inbound = s.inbound || []; s.expenses = s.expenses || [];
    s.returns = s.returns || []; s.layaways = s.layaways || []; s.auditLog = s.auditLog || [];
    s.supplies = s.supplies || []; s.cashMoves = s.cashMoves || [];
    s.supplierLedger = s.supplierLedger || []; s.contactLedger = s.contactLedger || [];
    // 💳 Migration نظام طرق التحصيل (الحسابات المتعددة)
    s.methodBalances = s.methodBalances || {};
    if (s.settings && s.settings.closingScope === undefined) { /* هيتظبط تحت بعد ضمان settings */ }
    // كل حركة نقدية قديمة (قبل النظام) كانت بتخص الخزنة الكاش —
    // ماعدا سداد المورد "الخارجي" اللي ماكانش بيلمس الخزنة أصلاً.
    (s.cashMoves || []).forEach(m => {
      if (m.methodId === undefined) {
        m.methodId = (m.kind === 'supplier-payment' && m.mode && m.mode !== 'safe') ? null : 'cash';
      }
    });
    s.nextIds = Object.assign({ cust: 1, item: 1, inv: 1, ret: 1, lay: 1, exp: 1, sup: 1, cash: 1, cashMove: 1, ledger: 1, cledger: 1 }, s.nextIds || {});
    s.settings = s.settings || d.settings;
    s.settings.permissions = Object.assign({}, d.settings.permissions, s.settings.permissions || {});
    s.settings.categories = s.settings.categories || d.settings.categories;
    if (!s.settings.categories.includes('الموردين')) s.settings.categories.push('الموردين');   // 🚚 نوع ثابت
    s.settings.expenseBuckets = s.settings.expenseBuckets || d.settings.expenseBuckets;
    /* 🩹 V10: الدفع للمورد مش مصروف — تمنه بيتحسب فى "تكلفة البضاعة" وقت البيع.
       القديم اللى اتسجّل "توريد بضاعة" تلقائى يتعلّم stock ومايدخلش المصروفات ولا الربح. */
    (s.expenses || []).forEach(e => {
      if (e.kind === 'stock' || e.kind === 'personal') return;
      if (e.bucket === 'توريد بضاعة' && (e.refType === 'supply' ||
          /^(سداد لـ|سداد دفعة لـ|توريد |فاتورة شراء|عربون لـ|دفع إضافي عند استلام)/.test(String(e.reason || '')))) e.kind = 'stock';
    });
    // ✨ Migration: قوالب الرسائل لو مش موجودة، حط الافتراضية
    s.settings.messages = Object.assign({}, DEFAULT_MESSAGES, s.settings.messages || {});
    s.settings.dashboardCards = Object.assign({}, d.settings.dashboardCards, s.settings.dashboardCards || {});
    s.settings.dashboardCardsAssistant = Object.assign({}, d.settings.dashboardCardsAssistant, s.settings.dashboardCardsAssistant || {});
    s.settings.quickActions = Object.assign({}, d.settings.quickActions, s.settings.quickActions || {});
    s.settings.quickActionsAssistant = Object.assign({}, d.settings.quickActionsAssistant, s.settings.quickActionsAssistant || {});
    if (s.settings.allowFractionalQty === undefined) s.settings.allowFractionalQty = true;
    // 🤝 الدفع الخارجى — النسخ القديمة ماكانش فيها المفتاح، فبيفضل مفعّل زى ماكان
    if (s.settings.allowExternalPayment === undefined) s.settings.allowExternalPayment = true;
    if (s.settings.waPreview === undefined) s.settings.waPreview = true;   // 👁️ المعاينة مفعّلة افتراضياً
    if (!Array.isArray(s.settings.backupLinks)) s.settings.backupLinks = [];
    if (s.settings.askBackupOnExit === undefined) s.settings.askBackupOnExit = true;
    if (s.settings.dashboardPeriod === undefined) s.settings.dashboardPeriod = 'all';
    if (s.settings.countryCode === undefined) s.settings.countryCode = '20';
    if (s.settings.closingScope === undefined) s.settings.closingScope = 'all';
    (s.customers || []).forEach(c => { if (c.address === undefined) c.address = ''; if (c.supplierDebt === undefined) c.supplierDebt = 0; });
    (s.inventory || []).forEach(i => {
      if (i.sellPrice === undefined) i.sellPrice = i.buyPrice || 0;
      if (i.barcode === undefined) i.barcode = '';
    });
    (s.invoices || []).forEach(v => { if (v.oldDebt === undefined) v.oldDebt = 0; if (v.customerName === undefined) v.customerName = ''; });
    (s.expenses || []).forEach(e => { if (e.bucket === undefined) e.bucket = 'متنوع'; });
    return s;
  }

  function load() {
    try { State = JSON.parse(localStorage.getItem(KEY)) || def(); } catch (e) { State = def(); }
    State = migrate(State);
    // ⚡ نقرا وقت آخر نسخة مرة واحدة عند الإقلاع بدل كل حفظة
    try {
      const snaps = getSnapshots();
      lastSnapshotAt = (snaps[0] && snaps[0].t) || 0;
    } catch (e) { lastSnapshotAt = 0; }
    // ✂️ تنظيف Audit Log عند التحميل - نحتفظ بآخر 500 سجل بس
    if (State.auditLog && State.auditLog.length > 500) {
      State.auditLog = State.auditLog.slice(0, 500);
    }
  }

  /* ============================================================
     🛡️ V19.9 (P0-1): الحفظ مابقاش يفشل بصمت
     ============================================================
     قبل كده لو المساحة امتلت، setItem بيرمى خطأ جوه مؤقّت الحفظ —
     البرنامج يكمل عادى ومايحفظش ومايقولش. دلوقتى:
       1) فشل ← نمسح النسخ التلقائية اللى جوه نفس المساحة ونحاول تانى
       2) فشل تانى ← نسخة طارئة على الديسك فوراً + شريط أحمر ثابت +
          منع العمليات الجديدة (Core.canWrite) لحد ما الحفظ يرجع
     ============================================================ */
  let lastSaveOk = true;
  function saveImmediate() {
    // 🧪 بنرجّع البيانات الحقيقية من الوضع التجريبى — ممنوع أى حفظ
    // يكتب البيانات التجريبية فوقها قبل إعادة التحميل
    if (typeof window !== 'undefined' && window.__demoRestoring) return true;
    if (readOnly) return true;   // ☁️ V20: نسخة التطبيق (بيانات من السيرفر) — مابتتحفظش
    const str = JSON.stringify(State);
    try {
      localStorage.setItem(KEY, str);
    } catch (e1) {
      try {
        localStorage.removeItem(BACKUP_KEY);   // النسخ الخمسة بتاكل من نفس المساحة
        snapshotsDisabled = true;
        localStorage.setItem(KEY, str);
      } catch (e2) {
        saveFailed(str);
        return false;
      }
    }
    if (!lastSaveOk) saveRecovered();
    autoSnapshot();
    diskBackup(false, str);
    return true;
  }

  function saveFailed(str) {
    const first = lastSaveOk;
    lastSaveOk = false;
    if (first) {
      const r = writeDisk('emergency', str, true);
      SaveGuard.show(r && r.path);
      console.error('[Core] الحفظ فشل — المساحة امتلت. نسخة طارئة:', r && r.path);
    }
  }
  function saveRecovered() {
    lastSaveOk = true;
    SaveGuard.hide();
    try { log('الحفظ', 'رجع يشتغل بعد ما المساحة اتفضّت'); } catch (_) {}
  }

  /* ============================================================
     💾 V19.9 (P0-2): نسخة احتياطية يومية على الجهاز
     ============================================================
     Documents\ELMODEER\نسخ احتياطية\ELMODEER-YYYY-MM-DD.json —
     مرة كل 30 دقيقة بالكتير (بتتبدّل فى نفس اليوم)، وآخر 14 يوم.
     النسخ الخمسة اللى جوه البرنامج فضلت للرجوع السريع، بس مابقتش
     الحماية الوحيدة. */
  const DISK_GAP_MS = 30 * 60 * 1000;
  let lastDiskAt = 0;
  function bridgeApi() { return (typeof window !== 'undefined' && window.egycode && window.egycode.backup) || null; }
  function writeDisk(kind, str, sync, tag) {
    const api = bridgeApi();
    if (!api) return null;
    const payload = { kind, json: str || JSON.stringify(State), tag: tag || '' };
    try { return sync ? api.writeSync(payload) : api.write(payload); } catch (e) { return null; }
  }
  function diskBackup(force, str) {
    if (!bridgeApi()) return;
    if (State && State.__demo && State.__demo.active) return;
    const now = Date.now();
    if (!force && lastDiskAt && (now - lastDiskAt) < DISK_GAP_MS) return;
    lastDiskAt = now;
    writeDisk('daily', str, !!force);
  }
  /* نسخة بسبب معيّن (قبل تصفير مثلاً) — متزامنة: لازم تخلص قبل ما نكمل */
  function backupNow(tag) {
    if (!bridgeApi()) return { ok: true, path: null, skipped: true };
    const r = writeDisk('tagged', null, true, tag);
    return r || { ok: false };
  }

  /* 🟥 الشريط الأحمر الثابت (مش توست بيختفى) */
  const SaveGuard = {
    show: (path) => {
      if (typeof document === 'undefined' || !document.body) return;
      let b = document.getElementById('saveGuardBar');
      if (!b) {
        b = document.createElement('div');
        b.id = 'saveGuardBar';
        b.setAttribute('role', 'alert');
        b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:2147483000;background:#b91c1c;color:#fff;font-weight:900;font-size:15px;padding:10px 16px;text-align:center;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.35);';
        b.onclick = () => {
          const r = writeDisk('emergency', null, true);
          if (r && r.ok && window.egycode && window.egycode.showItem) window.egycode.showItem(r.path);
          if (typeof UI !== 'undefined') UI.toast(r && r.ok ? '✅ اتحفظت نسخة على الجهاز وفتحتلك مكانها' : '❌ مقدرتش أحفظ على الجهاز — صوّر الشاشة وكلّم الدعم', r && r.ok ? 'success' : 'error');
        };
        document.body.appendChild(b);
      }
      b.textContent = '⚠️ البرنامج مش قادر يحفظ — المساحة امتلت. متقفلش البرنامج، واضغط هنا لحفظ نسخة على الجهاز' + (path ? ' (اتحفظت نسخة طارئة تلقائى)' : '');
    },
    hide: () => { const b = typeof document !== 'undefined' && document.getElementById('saveGuardBar'); if (b) b.remove(); }
  };

  /* 🚫 مفيش عمليات جديدة (فواتير، مرتجعات، تحصيل) والحفظ واقف */
  function canWrite(silent) {
    if (lastSaveOk) return true;
    if (!silent && typeof UI !== 'undefined') UI.toast('⛔ البرنامج مش قادر يحفظ (المساحة امتلت) — مش هينفع تعمل عمليات جديدة لحد ما المساحة تتفضّى. اضغط الشريط الأحمر لحفظ نسخة.', 'error');
    return false;
  }

  // 🚀 Debounced Save - يؤجل الحفظ 300ms ويلغي أي حفظ سابق معلق
  // الفائدة: لو كتبت 10 أرقام بسرعة في خانة، الحفظ بيحصل مرة واحدة بدل 10
  /* ☁️ V20: مين عايز يعرف إن فى حفظ حصل (المزامنة مع السيرفر) */
  let readOnly = false;
  const saveListeners = [];
  function onSave(fn) { if (typeof fn === 'function') saveListeners.push(fn); }
  function notifySave() { saveListeners.forEach(fn => { try { fn(); } catch (_) {} }); }

  /* ☁️ V20: تحميل بيانات جاهزة (التطبيق بيبنيها من مستندات السيرفر) */
  function setState(obj, opts) {
    readOnly = !!(opts && opts.readOnly);
    State = migrate(obj && typeof obj === 'object' ? obj : def());
    try { if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate(); } catch (_) {}
    try { if (typeof SalesBook !== 'undefined' && SalesBook.invalidate) SalesBook.invalidate(); } catch (_) {}
    try { if (typeof Idx !== 'undefined' && Idx.reset) Idx.reset(); } catch (_) {}
    return State;
  }

  function save() {
    notifySave();
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveImmediate();
      saveTimer = null;
    }, SAVE_DEBOUNCE_MS);
  }

  // 💾 Flush - فرض الحفظ الفوري (للتصدير، الخروج، تغيير الحساب)
  function flush() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    return saveImmediate();
  }

  // 🛡️ حفظ احتياطي عند إغلاق الصفحة (لو في حفظ معلق) + نسخة اليوم على الجهاز
  window.addEventListener('beforeunload', () => {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    try { saveImmediate(); } catch (_) {}
    try { diskBackup(true); } catch (_) {}
  });

  /* ---------- النسخ التلقائي (Auto Backup / rollback) ---------- */
  function getSnapshots() {
    try { return JSON.parse(localStorage.getItem(BACKUP_KEY)) || []; } catch (e) { return []; }
  }
  /* ============================================================
     ⚡ autoSnapshot — النسخ التلقائى (النسخة السريعة)
     ============================================================
     🐛 الباج اللى كان بيبطّئ البرنامج كله:
     الدالة كانت بتنادى getSnapshots() فى أول سطر — يعنى بتفك
     تشفير (JSON.parse) لكل النسخ الاحتياطية المخزّنة، وكل نسخة
     دى صورة كاملة من بيانات البرنامج. مع 150 عميل وفواتيرهم
     ده معناه تحليل ميجابايتات من النص فى كل عملية حفظ — حتى
     لو الدالة هترجع فوراً من غير ما تعمل حاجة!

     ✅ الحل: نفتكر وقت آخر نسخة فى متغيّر بالذاكرة، ونخرج من
     الدالة قبل ما نلمس التخزين خالص. القراءة بتحصل مرة كل 5
     دقايق بدل آلاف المرات.
     ============================================================ */
  function autoSnapshot() {
    if (snapshotsDisabled) return;
    // 🧪 فى الوضع التجريبى: مفيش نسخ تلقائية — عشان نسخ البيانات
    // التجريبية ماتطردش النسخ الحقيقية القديمة (الحد 5 نسخ بس)
    if (State && State.__demo && State.__demo.active) return;
    const now = Date.now();

    // ⚡ الخروج السريع: من غير أى قراءة أو تحليل للتخزين
    if (lastSnapshotAt && (now - lastSnapshotAt) < SNAPSHOT_GAP_MS) return;

    const snaps = getSnapshots();
    const last = snaps[0];
    if (last && (now - last.t) < SNAPSHOT_GAP_MS) {
      lastSnapshotAt = last.t;   // نظبّط الساعة ونخرج
      return;
    }

    snaps.unshift({ t: now, date: new Date().toISOString(), data: JSON.stringify(State) });
    while (snaps.length > MAX_SNAPSHOTS) snaps.pop();

    try {
      localStorage.setItem(BACKUP_KEY, JSON.stringify(snaps));
      lastSnapshotAt = now;
    } catch (e) {
      // 🛑 المساحة امتلت: نقلّل عدد النسخ تدريجياً بدل ما نفشل صامتين
      while (snaps.length > 1) {
        snaps.pop();
        try { localStorage.setItem(BACKUP_KEY, JSON.stringify(snaps)); lastSnapshotAt = now; return; }
        catch (e2) { /* نكمل تقليل */ }
      }
      snapshotsDisabled = true;   // نوقف النسخ التلقائى ونسيب البيانات الأساسية تشتغل
      console.warn('[Core] النسخ التلقائى اتوقف — المساحة ممتلئة. صدّر نسخة احتياطية.');
    }
  }
  function restoreSnapshot(index) {
    const snaps = getSnapshots();
    if (!snaps[index]) return false;
    try {
      State = migrate(JSON.parse(snaps[index].data));
      localStorage.setItem(KEY, JSON.stringify(State));
      return true;
    } catch (e) { return false; }
  }

  /* ---------- النسخ اليدوي (Export / Import) ---------- */
  function exportFile() {
    // 💾 لو في حفظ معلق، نفذه قبل التصدير
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveImmediate();
      saveTimer = null;
    }
    const blob = new Blob([JSON.stringify(State, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    a.href = url; a.download = `EGYCODE_Backup_${stamp}.json`;
    a.click(); URL.revokeObjectURL(url);
  }
  function importFile(file, onDone) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const obj = JSON.parse(e.target.result);
        if (!obj || !obj.settings || !Array.isArray(obj.customers)) throw new Error('bad');
        State = migrate(obj);
        save();
        onDone(true);
      } catch (err) { onDone(false); }
    };
    reader.readAsText(file);
  }

  /* ---------- سجل النشاط (Audit Log) ---------- */
  const MAX_LOG = 500;   // ⚡ تم تقليله من 600 لتحسين الأداء
  function log(action, details) {
    // 👥 V9: اسم الموظف الفعلى بدل "المدير/المساعد"
    const who = (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName()
              : ((typeof Auth !== 'undefined' && Auth.role === 'assistant') ? 'المساعد' : 'المدير');
    State.auditLog.unshift({ user: who, action, details: details || '', date: new Date().toISOString() });
    while (State.auditLog.length > MAX_LOG) State.auditLog.pop();
  }

  /* 📏 قياس حجم البيانات — يفيد فى معرفة قرب امتلاء المساحة
     V19.9 (P0-5): المساحة المتاحة لـ localStorage فى البرنامج حوالى 10 ميجا
     (كل حرف بـ 2 بايت). بنحسب النسبة ونسجّل الحجم مرة فى اليوم عشان
     نتوقع إمتى هتمتلى. */
  const QUOTA_BYTES = 10 * 1024 * 1024;
  const SIZE_LOG_KEY = 'egycode_size_log';
  function usedBytes() {
    let n = 0;
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); n += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) {}
    return n;
  }
  function logSize(bytes) {
    try {
      const d = localDate();
      const arr = JSON.parse(localStorage.getItem(SIZE_LOG_KEY) || '[]');
      if (arr.length && arr[arr.length - 1].d === d) arr[arr.length - 1].b = bytes; else arr.push({ d, b: bytes });
      while (arr.length > 40) arr.shift();
      localStorage.setItem(SIZE_LOG_KEY, JSON.stringify(arr));
      return arr;
    } catch (e) { return []; }
  }
  function stats() {
    let main = 0, backups = 0;
    try { main = (localStorage.getItem(KEY) || '').length; } catch (e) {}
    try { backups = (localStorage.getItem(BACKUP_KEY) || '').length; } catch (e) {}
    const S = State;
    const used = usedBytes();
    const pct = Math.min(100, Math.round(used * 1000 / QUOTA_BYTES) / 10);
    // متوسط النمو فى اليوم من آخر 30 يوم ← تاريخ الامتلاء المتوقع
    let fullDate = null;
    const lg = logSize(used).filter(x => x && x.b);
    if (lg.length >= 2) {
      const a = lg[Math.max(0, lg.length - 31)], z = lg[lg.length - 1];
      const days = Math.max(1, Math.round((new Date(z.d) - new Date(a.d)) / 86400000));
      const perDay = (z.b - a.b) / days;
      if (perDay > 0) { const left = Math.ceil((QUOTA_BYTES * 0.95 - used) / perDay); const fd = new Date(); fd.setDate(fd.getDate() + Math.max(0, left)); fullDate = localDate(fd.toISOString()); }
    }
    return {
      usedBytes: used, quotaBytes: QUOTA_BYTES, usedPct: pct,
      level: pct >= 85 ? 'red' : pct >= 70 ? 'yellow' : 'ok',
      fullDate, saveOk: lastSaveOk,
      customers: (S.customers || []).length,
      invoices: (S.invoices || []).length,
      cashMoves: (S.cashMoves || []).length,
      ledgerEntries: (S.contactLedger || []).length + (S.supplierLedger || []).length,
      mainKB: Math.round(main / 1024),
      backupsKB: Math.round(backups / 1024),
      totalKB: Math.round((main + backups) / 1024),
      snapshotsDisabled
    };
  }

  /* 🏷️ V10: فئات العملاء (اختيارية). "الموردين" نوع ثابت فى البرنامج مش فئة
     — مايظهرش وسط فئات العملاء ومايتمسحش. */
  const SUPPLIER_TYPE = 'الموردين';
  const custCats = () => ((State && State.settings && State.settings.categories) || []).filter(c => c && c !== SUPPLIER_TYPE);
  const catLabel = (t) => t === SUPPLIER_TYPE ? '🚚 مورد' : (t ? t : 'بدون فئة');
  /* <option>s لاختيار فئة عميل: "بدون فئة" + الفئات (ولو العميل مورد بنسيبها) */
  const catOptions = (selected, opts) => {
    opts = opts || {};
    const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    let h = opts.all ? `<option value="">${opts.allLabel || 'كل الفئات'}</option>` : `<option value="" ${!selected ? 'selected' : ''}>بدون فئة</option>`;
    custCats().forEach(c => h += `<option value="${esc(c)}" ${c === selected ? 'selected' : ''}>${esc(c)}</option>`);
    if (opts.withSuppliers || selected === SUPPLIER_TYPE) h += `<option value="${SUPPLIER_TYPE}" ${selected === SUPPLIER_TYPE ? 'selected' : ''}>🚚 الموردين</option>`;
    return h;
  };

  /* 🕛 V19.9 (P3-1): تاريخ اليوم بتوقيت الجهاز (مش UTC) — حد اليوم 12 بالليل.
     التاريخ المتخزّن فضل ISO UTC زى ما هو؛ التغيير فى المقارنة بس. */
  function localDate(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d)) return '';
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const todayLocal = () => localDate();
  const localMonth = (iso) => localDate(iso).slice(0, 7);

  /* 🧱 V19.9 (P0-4): صورة من أجزاء البيانات قبل عملية متعددة الخطوات،
     ولو فشلت بنرجّعها زى ما كانت (قاعدة 10: معاملة واحدة). */
  function snapshot(keys) {
    const o = {};
    keys.forEach(k => { o[k] = State[k] === undefined ? undefined : JSON.stringify(State[k]); });
    return o;
  }
  function restore(snap) {
    Object.keys(snap || {}).forEach(k => { if (snap[k] === undefined) delete State[k]; else State[k] = JSON.parse(snap[k]); });
    try { if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate(); } catch (_) {}
    try { if (typeof SalesBook !== 'undefined' && SalesBook.invalidate) SalesBook.invalidate(); } catch (_) {}
    try { if (typeof Idx !== 'undefined' && Idx.reset) Idx.reset(); } catch (_) {}
  }

  return { load, save, flush, get: () => State, setState, onSave, isReadOnly: () => readOnly, getSnapshots, restoreSnapshot, exportFile, importFile, log, stats,
    canWrite, backupNow, snapshot, restore, diskBackup, localDate, todayLocal, localMonth, saveOk: () => lastSaveOk,
           SUPPLIER_TYPE, custCats, catLabel, catOptions };
})();

