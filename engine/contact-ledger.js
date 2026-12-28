/* ============================================================
   contact-ledger.js — كشف الحساب الموحّد (Contact Ledger)
   ============================================================
   طبقة محاسبة موحّدة تتعامل مع أي "جهة تعامل" (Contact):
   عميل أو مورد — بنفس منطق القيد المزدوج (مدين/دائن).

   📐 الاصطلاح المحاسبي الموحّد:
   ───────────────────────────────────────────────
   كل حركة لها: debit (مدين) أو credit (دائن).

   • مدين (Debit):  مديونية "على الشخص لصالحنا"
                    (رصيد افتتاحي عليه، فاتورة بيع له، صرف نقدية له)
                    → تزيد رصيده المدين (الشخص يبقى مدين لينا)

   • دائن (Credit): مبالغ "للشخص بطرفنا"
                    (رصيد افتتاحي له، فاتورة شراء منه، تحصيل منه)
                    → تخصم من رصيده المدين

   📊 صافي الرصيد (netBalance) = SUM(debit) − SUM(credit)
   • netBalance > 0  →  الشخص عليه فلوس لينا (مدين/علينا له)
   • netBalance < 0  →  الشخص له فلوس عندنا (دائن/لينا عنده)
   • netBalance = 0  →  متعادل

   🔗 التوافق مع SuppliersLedger:
   ───────────────────────────────────────────────
   النظام القديم (SuppliersLedger) بيستخدم العكس للموردين:
       balance = SUM(credit) − SUM(debit)  →  موجب = له مستحقات
   فعشان نوحّد، ContactLedger بيقرأ من نفس الـ array
   (S.supplierLedger) بس بيعكس الإشارة عند القراءة للموردين
   اللي اتسجّلوا بالنظام القديم.

   الحركات الجديدة (العملاء) تتسجّل بـ source:'contact'
   بالاصطلاح الموحّد الصحيح مباشرة.
   ============================================================ */
'use strict';

const ContactLedger = {

  /* ============================================================
     🏷️ أنواع الحركات
     ============================================================ */
  TYPES: {
    opening:    'رصيد افتتاحي',
    sale:       'فاتورة بيع',
    purchase:   'فاتورة شراء',
    collect:    'تحصيل دفعة',
    pay:        'صرف دفعة',
    saleReturn: 'مرتجع بيع',
    buyReturn:  'مرتجع شراء',
    adjust:     'تسوية يدوية',
    barter:     'مقايضة',
    deposit:    'عربون',
    loanIn:     'تعامل بدون بضاعة — استلمنا منه',
    loanOut:    'تعامل بدون بضاعة — اديناله',
    reversal:   'إلغاء حركة',
    saleEdit:   'تعديل فاتورة',  // ✏️ V19.6: فرق تعديل فاتورة بيع (مستند تعديل)
    payment:    'دفعة على فاتورة',   // 🏷️ V19.9 (P1-8): كانت بتظهر payment بالإنجليزى
    refund:     'رد فلوس'
  },

  /* ============================================================
     🔄 ensureMigrated — يهاجر رصيد الشخص القديم مرة واحدة
     ============================================================
     يحوّل c.debt القديم لحركة افتتاحية في الكشف الموحّد،
     ويعلّم الشخص _ledgerMigrated عشان مايتعدّش مرتين.
     يُستدعى تلقائياً قبل تسجيل أول حركة جديدة للشخص.
     ============================================================ */
  ensureMigrated: (contactId) => {
    const S = Core.get();
    const c = Idx.person(contactId);
    if (!c || c._ledgerMigrated) return;

    // لو عنده رصيد قديم في c.debt، حوّله لحركة افتتاحية
    if (typeof c.debt === 'number' && Math.abs(c.debt) > 0.001) {
      if (!S.contactLedger) S.contactLedger = [];
      if (!S.nextIds) S.nextIds = {};
      if (!S.nextIds.cledger) S.nextIds.cledger = 1;
      S.contactLedger.push({
        id: S.nextIds.cledger++,
        contactId,
        type: 'opening',
        description: 'رصيد افتتاحي (مُرحّل تلقائياً)',
        debit: c.debt > 0 ? c.debt : 0,     // عليه لينا
        credit: c.debt < 0 ? Math.abs(c.debt) : 0,  // له عندنا
        refType: 'migration',
        refId: null,
        category: c.type || null,
        userId: 'system',
        source: 'contact',
        date: c.createdAt || new Date(0).toISOString(),
        createdAt: new Date().toISOString()
      });
    }
    c._ledgerMigrated = true;
  },

  /* ============================================================
     💼 الرصيد الافتتاحى (V10)
     getOpening: موجب = عليه لينا • سالب = له عندنا
     setOpening: بيعدّل سطر "الرصيد الافتتاحى" (أو يعمله) — الكشف كله بيتظبط لوحده
     ============================================================ */
  getOpening: (contactId) => {
    const S = Core.get();
    const c = Idx.person(contactId);
    if (c && !c._ledgerMigrated) return Math.round((c.debt || 0) * 100) / 100;
    const op = (S.contactLedger || []).find(e => e.contactId === contactId && e.type === 'opening');
    return op ? Math.round(((op.debit || 0) - (op.credit || 0)) * 100) / 100 : 0;
  },

  setOpening: (contactId, amount, note) => {
    const S = Core.get();
    const c = Idx.person(contactId);
    if (!c) return null;
    ContactLedger.ensureMigrated(contactId);
    if (!S.contactLedger) S.contactLedger = [];
    amount = Math.round((parseFloat(amount) || 0) * 100) / 100;
    const before = ContactLedger.getOpening(contactId);
    let op = S.contactLedger.find(e => e.contactId === contactId && e.type === 'opening');
    if (Math.abs(amount) < 0.005) {
      if (op) S.contactLedger = S.contactLedger.filter(e => e !== op);
    } else {
      if (!op) {
        if (!S.nextIds.cledger) S.nextIds.cledger = 1;
        op = { id: S.nextIds.cledger++, contactId, type: 'opening', refType: 'migration', refId: null, category: c.type || null,
               userId: (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : 'system', source: 'contact',
               date: c.createdAt || new Date().toISOString(), createdAt: new Date().toISOString() };
        S.contactLedger.push(op);
      }
      op.debit = amount > 0 ? amount : 0;
      op.credit = amount < 0 ? -amount : 0;
      op.description = 'الرصيد الافتتاحى' + (note ? ` (${note})` : '');
    }
    c._ledgerMigrated = true;
    ContactLedger.invalidate();
    return { before, after: amount };
  },

  /* ============================================================
     🩹 repairFirstSaleDouble — إصلاح بيانات V8 (مرة واحدة)
     ============================================================
     فى V8 أول فاتورة آجل لعميل كان رصيده صفر بتتسجّل مرتين:
     "رصيد افتتاحى (مُرحّل تلقائياً)" بقيمة باقى الفاتورة + الفاتورة نفسها.
     العلامة: حركة افتتاحية اتعملت فى نفس لحظة الفاتورة، وقيمتها = باقى
     الفاتورة (remainingDebt) بدل الدين القديم (oldDebt).
     الإصلاح: الافتتاحى يرجع للدين القديم الحقيقى (أو يتشال لو كان صفر).
     ============================================================ */
  repairFirstSaleDouble: () => {
    const S = Core.get();
    if (!S.settings || S.settings._fixFirstSaleV9) return 0;
    const L = S.contactLedger || [];
    const fixed = [];
    L.filter(e => e.type === 'opening' && e.refType === 'migration').forEach(op => {
      const t = new Date(op.createdAt).getTime();
      const sale = L.find(e => e.contactId === op.contactId && e.type === 'sale' && e.refType === 'invoice' &&
                              Math.abs(new Date(e.createdAt).getTime() - t) < 3000);
      if (!sale) return;
      const inv = (S.invoices || []).find(v => v.id === sale.refId && v.customerId === op.contactId);
      if (!inv) return;
      const bad = Math.round((inv.remainingDebt || 0) * 100) / 100;
      const good = Math.round((inv.oldDebt || 0) * 100) / 100;
      if (Math.abs(bad - good) < 0.01) return;                    // نفس القيمة ← مفيش ضرر
      if (Math.abs((op.debit - op.credit) - bad) > 0.01) return;  // مش نفس العلامة ← مانلمسهاش
      fixed.push({ op, good, name: ((S.customers || []).find(c => c.id === op.contactId) || {}).name || op.contactId, bad });
    });
    fixed.forEach(({ op, good }) => {
      if (good > 0.001) { op.debit = good; op.credit = 0; op.description = 'رصيد افتتاحي (مُرحّل تلقائياً — مُصحّح)'; }
      else S.contactLedger = S.contactLedger.filter(e => e !== op);
    });
    S.settings._fixFirstSaleV9 = new Date().toISOString();
    if (fixed.length) {
      Core.log('إصلاح حسابات', `اتصلّح الحساب المتكرر لأول فاتورة آجل عند ${fixed.length} عميل: ` +
        fixed.map(f => `${f.name} (${f.bad} ← ${f.good})`).join('، '));
    }
    Core.save();
    return fixed.length;
  },

  /* ============================================================
     ➕ addEntry — تسجيل حركة موحّدة
     ============================================================
     debit  = على الشخص لينا
     credit = للشخص عندنا
     ============================================================ */
  addEntry: ({ contactId, type, description, debit, credit, refType, refId, date, userId, category, note, moveId, meta }) => {
    const S = Core.get();
    if (!S.contactLedger) S.contactLedger = [];
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.cledger) S.nextIds.cledger = 1;

    // 🔄 اهجر الرصيد القديم أول مرة (إلا لو الحركة نفسها افتتاحية/هجرة)
    if (type !== 'opening' && refType !== 'migration') {
      ContactLedger.ensureMigrated(contactId);
    }

    const entry = {
      id: S.nextIds.cledger++,
      contactId,
      type,
      description: description || '',
      debit: Math.round((debit || 0) * 100) / 100,
      credit: Math.round((credit || 0) * 100) / 100,
      refType: refType || null,
      refId: refId || null,
      category: category || null,
      userId: userId || (S.currentUser || 'admin'),
      source: 'contact',
      date: date || new Date().toISOString(),
      createdAt: new Date().toISOString()
    };
    // 📝 V10: ملاحظة + ربط بحركة الفلوس (عشان التعديل والإلغاء يلاقوها)
    if (note) entry.note = String(note).trim();
    if (moveId) entry.moveId = moveId;
    if (meta) entry.meta = meta;
    if (typeof Auth !== 'undefined' && Auth.userName && !userId) entry.userId = Auth.userName();
    S.contactLedger.push(entry);
    ContactLedger.invalidate();   // ⚡ تحديث كاش الأرصدة
    return entry;
  },

  /* ============================================================
     📥 _gatherEntries — يجمع كل حركات الشخص من المصدرين
     (الجديد contactLedger + القديم supplierLedger)
     ويوحّدهم على اصطلاح: debit=علينا له لينا، credit=له عندنا
     ============================================================ */
  _gatherEntries: (contactId) => {
    const S = Core.get();
    const out = [];

    // 1) الحركات الجديدة الموحّدة (contactLedger) — بالاصطلاح الصحيح مباشرة
    (S.contactLedger || []).forEach(e => {
      if (e.contactId === contactId) {
        out.push({
          ...e,
          _debit: e.debit || 0,
          _credit: e.credit || 0
        });
      }
    });

    // 2) الحركات القديمة (supplierLedger) — نعكسها للاصطلاح الموحّد
    //    القديم: credit=بضاعة عليّا له (دائن)، debit=دفعت له
    //    الموحّد: نفس المعنى — credit يفضل credit، debit يفضل debit
    //    لكن إشارة الرصيد في القديم معكوسة، فنترجم:
    //      قديم credit (له مستحقات) → موحّد credit (له عندنا) ✓
    //      قديم debit  (دفعت/رجع)   → موحّد debit  (على الشخص) ✓
    //    المعنى متطابق، فمفيش عكس مطلوب على مستوى الحركة.
    (S.supplierLedger || []).forEach(e => {
      if (e.supplierId === contactId) {
        out.push({
          ...e,
          contactId: e.supplierId,
          source: 'supplier',
          _debit: e.debit || 0,
          _credit: e.credit || 0
        });
      }
    });

    // ترتيب زمني
    out.sort((a, b) => new Date(a.date) - new Date(b.date) || (a.id - b.id));
    return out;
  },

  /* ============================================================
     ⚡ Balance Cache — حساب أرصدة كل جهات التعامل في مرور واحد
     ============================================================
     المشكلة القديمة: كل صف عميل في أي شاشة كان بيلف على دفتر
     الحسابات كله (O(عملاء × حركات)) — ده كان سبب البطء الأساسي.
     الحل: خريطة أرصدة تتحسب مرة واحدة وتتحدث تلقائياً لما عدد
     الحركات يتغير (نفس فكرة الـ Query Cache عند Google/MySQL).
     ============================================================ */
  _balCache: { map: null, cl: -1, sl: -1 },
  invalidate: () => { ContactLedger._balCache.map = null; },
  _balancesMap: () => {
    const S = Core.get();
    const cl = (S.contactLedger || []).length;
    const sl = (S.supplierLedger || []).length;
    const c = ContactLedger._balCache;
    if (c.map && c.cl === cl && c.sl === sl) return c.map;
    const map = new Map();
    (S.contactLedger || []).forEach(e => {
      map.set(e.contactId, (map.get(e.contactId) || 0) + (e.debit || 0) - (e.credit || 0));
    });
    (S.supplierLedger || []).forEach(e => {
      map.set(e.supplierId, (map.get(e.supplierId) || 0) + (e.debit || 0) - (e.credit || 0));
    });
    c.map = map; c.cl = cl; c.sl = sl;
    return map;
  },

  /* ============================================================
     📊 calculateBalance — صافي الرصيد الموحّد
     netBalance = SUM(debit) − SUM(credit)
     موجب = الشخص عليه لينا | سالب = له عندنا
     ============================================================ */
  calculateBalance: (contactId) => {
    let bal = ContactLedger._balancesMap().get(contactId) || 0;

    // ندمج الـ c.debt القديم (للعملاء اللي لسه متهاجروش)
    const S = Core.get();
    const c = Idx.person(contactId);
    if (c && !c._ledgerMigrated && typeof c.debt === 'number' && Math.abs(c.debt) > 0.001) {
      // c.debt موجب = عليه لينا = debit
      bal += c.debt;
    }

    return Math.round(bal * 100) / 100;
  },

  /* ============================================================
     📋 getStatement — كشف حساب كامل مع رصيد تراكمي
     ============================================================ */
  getStatement: (contactId) => {
    const S = Core.get();
    const entries = ContactLedger._gatherEntries(contactId);
    const c = Idx.person(contactId);

    const rows = [];

    // الرصيد القديم (c.debt) كأول حركة افتتاحية لو مش متهاجر
    if (c && !c._ledgerMigrated && typeof c.debt === 'number' && Math.abs(c.debt) > 0.001) {
      rows.push({
        id: 'opening-legacy',
        type: 'opening',
        description: 'رصيد افتتاحي (مُرحّل)',
        _debit: c.debt > 0 ? c.debt : 0,
        _credit: c.debt < 0 ? Math.abs(c.debt) : 0,
        date: c.createdAt || new Date(0).toISOString(),
        source: 'legacy'
      });
    }

    entries.forEach(e => rows.push(e));

    // الرصيد التراكمي
    let running = 0;
    return rows.map(e => {
      running += (e._debit || 0) - (e._credit || 0);
      return { ...e, runningBalance: Math.round(running * 100) / 100 };
    });
  },

  /* ============================================================
     📌 V20.5: around — رصيد الشخص قبل حركة معيّنة وبعدها (من الكشف نفسه)
     الإيصال ورقة بتوصف لحظة: لو اتبعت تانى بعد شهر لازم يقول نفس الرقم.
     match(e): الحركات بتاعة العملية • date: لو العملية مالهاش سطر فى الكشف
     (زى مرتجع برد فلوس) ← رصيده لحد ساعتها، وقبل = بعد.
     ============================================================ */
  around: (contactId, match, date) => {
    const rows = ContactLedger.getStatement(contactId);
    const at = (i) => i < 0 ? 0 : rows[i].runningBalance;
    let first = -1, last = -1;
    rows.forEach((e, i) => { if (match(e)) { if (first < 0) first = i; last = i; } });
    if (first >= 0) return { before: at(first - 1), after: at(last), found: true };
    const T = new Date(date).getTime();
    let k = -1;
    rows.forEach((e, i) => { if (!(new Date(e.date).getTime() > T)) k = i; });
    return { before: at(k), after: at(k), found: false };
  },

  /* ============================================================
     🎭 interpretBalance — تفسير الرصيد بمسميات واضحة
     ============================================================ */
  interpretBalance: (balance) => {
    if (balance > 0.01) {
      return {
        status: 'debtor',           // مدين — عليه لينا
        amount: balance,
        emoji: '🔴',
        label: 'متبقى عليه',
        statementLabel: 'متبقى عليه',
        color: 'red',
        cssColor: '#dc2626',
        bgColor: '#fef2f2',
        borderColor: '#fecaca'
      };
    }
    if (balance < -0.01) {
      return {
        status: 'creditor',         // دائن — له عندنا
        amount: Math.abs(balance),
        emoji: '🟢',
        label: 'له عندنا',
        statementLabel: 'له عندنا',
        color: 'green',
        cssColor: '#16a34a',
        bgColor: '#f0fdf4',
        borderColor: '#bbf7d0'
      };
    }
    return {
      status: 'settled',
      amount: 0,
      emoji: '⚪',
      label: 'خالص',
      statementLabel: 'خالص',
      color: 'gray',
      cssColor: '#64748b',
      bgColor: '#f8fafc',
      borderColor: '#e2e8f0'
    };
  },

  /* ============================================================
     🎨 balanceBadge — عنصر HTML جاهز ملوّن (مديون لنا / له عندنا)
     يستخدم في كل الشاشات لتوحيد الشكل والعنوان
     ============================================================ */
  balanceBadge: (contactId) => {
    const bal = ContactLedger.calculateBalance(contactId);
    const info = ContactLedger.interpretBalance(bal);
    if (info.status === 'settled') {
      return `<span style="display:inline-block;padding:4px 12px;border-radius:20px;font-weight:800;font-size:12px;background:${info.bgColor};color:${info.cssColor};border:1px solid ${info.borderColor};">${info.label}</span>`;
    }
    return `<span style="display:inline-block;padding:4px 12px;border-radius:20px;font-weight:800;font-size:12px;background:${info.bgColor};color:${info.cssColor};border:1px solid ${info.borderColor};white-space:nowrap;">${info.label}: ${UI.cur(info.amount)}</span>`;
  },

  /* ============================================================
     🗑️ removeByRef — حذف حركات مرتبطة بمرجع (عند تعديل فاتورة)
     ============================================================ */
  removeByRef: (refType, refId) => {
    const S = Core.get();
    let removed = 0;
    if (S.contactLedger) {
      const before = S.contactLedger.length;
      S.contactLedger = S.contactLedger.filter(e => !(e.refType === refType && e.refId === refId));
      removed += before - S.contactLedger.length;
    }
    if (removed) ContactLedger.invalidate();   // ⚡ تحديث كاش الأرصدة
    return removed;
  },

  /* ============================================================
     🏷️ getCategory — فئة الشخص (للتقارير)
     ============================================================ */
  getCategory: (contactId) => {
    const S = Core.get();
    const c = Idx.person(contactId);
    return c ? (c.type || 'غير مصنّف') : 'غير مصنّف';
  },

  /* ============================================================
     📊 allByCategory — تجميع الأرصدة حسب الفئة (للتقارير)
     ============================================================ */
  allByCategory: () => {
    const S = Core.get();
    const result = {};
    const balMap = ContactLedger._balancesMap();
    (S.customers || []).forEach(c => {
      const cat = c.type || 'غير مصنّف';
      if (!result[cat]) result[cat] = { category: cat, count: 0, totalDebtor: 0, totalCreditor: 0, net: 0 };
      let bal = balMap.get(c.id) || 0;
      if (!c._ledgerMigrated && typeof c.debt === 'number' && Math.abs(c.debt) > 0.001) bal += c.debt;
      bal = Math.round(bal * 100) / 100;
      result[cat].count++;
      if (bal > 0.01) result[cat].totalDebtor += bal;
      else if (bal < -0.01) result[cat].totalCreditor += Math.abs(bal);
      result[cat].net += bal;
    });
    return Object.values(result);
  },

  /* ============================================================
     ✅ verify — فحص سلامة الكشف
     ============================================================ */
  verify: (contactId) => {
    const statement = ContactLedger.getStatement(contactId);
    const calcBal = ContactLedger.calculateBalance(contactId);
    const lastRunning = statement.length ? statement[statement.length - 1].runningBalance : 0;
    return {
      ok: Math.abs(calcBal - lastRunning) < 0.01,
      calcBal,
      lastRunning,
      entryCount: statement.length
    };
  }
};

if (typeof window !== 'undefined') window.ContactLedger = ContactLedger;
