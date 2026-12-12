/* ============================================================
   suppliers-ledger.js — Single Source of Truth لرصيد الموردين
   ============================================================
   نظام محاسبي بـ Double-Entry Bookkeeping:

   📥 Credit (دائن):  يزيد الرصيد = أنا أصبحت مدين أكتر للمورد
                       (مثال: شراء بضاعة، رصيد افتتاحي مدين)

   📤 Debit (مدين):   يقلل الرصيد = أنا دفعت / المورد عليه ليّا
                       (مثال: دفعت كاش، مرتجع شراء، رصيد افتتاحي دائن)

   الرصيد النهائي = SUM(credit) - SUM(debit)

   📊 تفسير الرصيد:
      > 0  →  أنا مدين للمورد (له مستحقات عليّا)
      < 0  →  المورد مدين لي  (عليه مستحقات لصالحي)
      = 0  →  مفيش مستحقات

   ============================================================
   ⚠️ قواعد ذهبية لا تُكسر:
   1. الرصيد لا يُكتب يدوياً أبداً - يُحسب من الحركات فقط
   2. أي تعديل/حذف لحركة أصلية = إعادة بناء كاملة لحركات الـ Ledger
   3. كل عملية Atomic - إما تنجح كاملة أو تـ rollback
   ============================================================ */
'use strict';

const SuppliersLedger = {

  /* ============================================================
     📊 1) الدالة المركزية — calculateBalance
     ============================================================
     ⚡ Single Source of Truth — كل الشاشات تستدعيها
     ⚡ لا تقرأ من supplierDebt أبداً - تحسب من الحركات
     ============================================================ */
  /* 🔗 V19 — مصدر واحد للحقيقة:
     الرصيد بقى بيتحسب فى مكان واحد بس (Balances ← ContactLedger الموحّد).
     الدالة دى بترجّع نفس الرقم من وجهة نظر المورد:
       موجب = علينا للمورد  •  سالب = لينا عند المورد
     كانت زمان بتجمع الدفتر القديم لوحده، فمكانتش شايفة فواتير البيع
     ولا "تعامل بدون بضاعة" ولا الدفعات المسجلة من صفحة الشخص. */
  calculateBalance: (supplierId) => {
    if (typeof ContactLedger !== 'undefined') {
      const b = -ContactLedger.calculateBalance(supplierId);
      return Math.round(b * 100) / 100 || 0;
    }
    return SuppliersLedger._oldBookOnly(supplierId);
  },

  /* ⛔ الدفتر القديم لوحده — للفحص الداخلى والاختبارات بس. ممنوع أى شاشة تستخدمها */
  _oldBookOnly: (supplierId) => {
    const S = Core.get();
    if (!S.supplierLedger) return 0;
    let balance = 0;
    for (let i = 0; i < S.supplierLedger.length; i++) {
      const e = S.supplierLedger[i];
      if (e.supplierId === supplierId) balance += (e.credit || 0) - (e.debit || 0);
    }
    return Math.round(balance * 100) / 100;
  },

  /* ============================================================
     📋 2) جلب كل حركات مورد مرتبة زمنياً مع الرصيد بعد كل حركة
     ============================================================ */
  getEntries: (supplierId) => {
    const S = Core.get();
    if (!S.supplierLedger) return [];
    const entries = S.supplierLedger
      .filter(e => e.supplierId === supplierId)
      .slice()
      .sort((a, b) => {
        // الرصيد الافتتاحي دائماً أولاً
        if (a.type === 'opening' && b.type !== 'opening') return -1;
        if (b.type === 'opening' && a.type !== 'opening') return 1;
        return new Date(a.date) - new Date(b.date) || (a.id - b.id);
      });

    // حساب الرصيد التراكمي بعد كل حركة
    let running = 0;
    return entries.map(e => {
      running += (e.credit || 0) - (e.debit || 0);
      return { ...e, runningBalance: Math.round(running * 100) / 100 };
    });
  },

  /* ============================================================
     💡 3) تفسير الرصيد (للعرض)
     ============================================================ */
  interpretBalance: (balance) => {
    const abs = Math.abs(balance);
    if (balance > 0.01) {
      return {
        status: 'owed',          // المنشأة مدينة للمورد
        label: 'له مستحقات',     // المورد له فلوس عند المنشأة
        emoji: '🔴',
        color: 'red',
        amount: abs,
        statementLabel: 'إجمالى المستحق على المنشأة'
      };
    } else if (balance < -0.01) {
      return {
        status: 'owing',         // المورد مدين للمنشأة
        label: 'متبقى عليه',
        emoji: '🟢',
        color: 'green',
        amount: abs,
        statementLabel: 'إجمالى المستحق لصالح المنشأة'
      };
    } else {
      return {
        status: 'settled',
        label: 'مفيش ديون',
        emoji: '⚪',
        color: 'gray',
        amount: 0,
        statementLabel: 'لا توجد مستحقات'
      };
    }
  },

  /* ============================================================
     ⚠️ ملاحظة بخصوص المسميات:
     ============================================================
     في tasking الأصلي:
        balance > 0  →  "🔴 عليه مستحقات" (أحمر)
        balance < 0  →  "🟢 له مستحقات"  (أخضر)

     ده يعني المنطق من منظور المنشأة (المستخدم):
        - الرصيد موجب = "عليّا مستحقات لـ المورد" → أحمر (التزام عليّا)
        - الرصيد سالب = "ليّا مستحقات عند المورد" → أخضر (أصول)

     في المحاسبة التقليدية:
        Credit (دائن) = Liability = موجب = أحمر (دين عليّا)
        Debit (مدين)  = Asset    = سالب = أخضر (أصل)

     interpretBalance() بتطبق المنطق ده.
     ============================================================ */

  /* ============================================================
     ➕ 4) إضافة حركة جديدة (Atomic)
     ============================================================ */
  addEntry: ({ supplierId, type, description, debit, credit, refType, refId, date, userId, note, moveId, meta }) => {
    const S = Core.get();
    if (!S.supplierLedger) S.supplierLedger = [];
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.ledger) S.nextIds.ledger = 1;

    const entry = {
      id: S.nextIds.ledger++,
      supplierId,
      type,                                                    // opening | purchase | payment | return
      description: description || '',
      debit: Math.round((debit || 0) * 100) / 100,
      credit: Math.round((credit || 0) * 100) / 100,
      refType: refType || null,                                // supply | cashMove | return
      refId: refId || null,
      userId: userId || (S.currentUser || 'admin'),
      date: date || new Date().toISOString(),
      createdAt: new Date().toISOString()
    };
    if (note) entry.note = String(note).trim();
    if (moveId) entry.moveId = moveId;
    if (meta) entry.meta = meta;
    if (typeof Auth !== 'undefined' && Auth.userName && !userId) entry.userId = Auth.userName();
    S.supplierLedger.push(entry);
    if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
    return entry;
  },

  /* ============================================================
     🗑️ 5) حذف كل حركات مرتبطة بمرجع معين
        (تُستخدم عند تعديل/حذف فاتورة أصلية)
     ============================================================ */
  removeByRef: (refType, refId) => {
    const S = Core.get();
    if (!S.supplierLedger) return 0;
    const before = S.supplierLedger.length;
    S.supplierLedger = S.supplierLedger.filter(e => !(e.refType === refType && e.refId === refId));
    return before - S.supplierLedger.length;
  },

  /* ============================================================
     🔄 6) إعادة بناء حركات Ledger مورد كاملة من المصادر الأصلية
        تُستخدم في حالة:
        - Migration
        - استعادة من نسخة احتياطية
        - بعد تعديلات جماعية
     ============================================================ */
  rebuildSupplier: (supplierId) => {
    const S = Core.get();
    const sup = S.customers.find(c => c.id === supplierId);
    if (!sup) return false;

    // 1) شيل كل حركات هذا المورد
    if (S.supplierLedger) {
      S.supplierLedger = S.supplierLedger.filter(e => e.supplierId !== supplierId);
    } else {
      S.supplierLedger = [];
    }

    // 2) رصيد افتتاحي (لو فيه openingBalance مخزن)
    const opening = sup.openingBalance || 0;
    if (opening !== 0) {
      SuppliersLedger.addEntry({
        supplierId,
        type: 'opening',
        description: 'رصيد افتتاحي (Migration)',
        debit: opening < 0 ? Math.abs(opening) : 0,
        credit: opening > 0 ? opening : 0,
        date: sup.createdAt || new Date(2000, 0, 1).toISOString(),
        userId: 'system'
      });
    }

    // 3) لكل توريد: credit = total, debit = paid
    (S.supplies || []).filter(p => p.supplierId === supplierId).forEach(p => {
      SuppliersLedger.addEntry({
        supplierId,
        type: 'purchase',
        description: `فاتورة شراء: ${p.productName} ×${p.qty}`,
        credit: p.total || 0,    // البضاعة عليّا
        debit: p.paid || 0,      // الجزء اللي دفعته
        refType: 'supply',
        refId: p.id,
        date: p.date,
        userId: p.userId || 'admin'
      });
    });

    // 4) المدفوعات اللاحقة من cashMoves
    (S.cashMoves || []).filter(m => m.supplierId === supplierId && m.kind === 'supplier-payment').forEach(m => {
      SuppliersLedger.addEntry({
        supplierId,
        type: 'payment',
        description: `دفعة سداد للمورد`,
        debit: m.amount || 0,
        refType: 'cashMove',
        refId: m.id,
        date: m.date,
        userId: m.userId || 'admin'
      });
    });

    // 5) مرتجعات الشراء
    (S.purchaseReturns || []).filter(r => r.supplierId === supplierId).forEach(r => {
      SuppliersLedger.addEntry({
        supplierId,
        type: 'return',
        description: `مرتجع شراء: ${r.productName} ×${r.qty}`,
        debit: r.amount || 0,   // البضاعة رجعت = الدين عليّا قلّ
        refType: 'return',
        refId: r.id,
        date: r.date,
        userId: r.userId || 'admin'
      });
    });

    return true;
  },

  /* ============================================================
     🔄 7) إعادة بناء كل الموردين (Migration / Recovery)
     ============================================================ */
  rebuildAll: () => {
    const S = Core.get();
    S.supplierLedger = [];
    const suppliers = S.customers.filter(c => c.type === 'الموردين' || (c.supplierDebt || 0) !== 0);
    suppliers.forEach(c => SuppliersLedger.rebuildSupplier(c.id));
    return suppliers.length;
  },

  /* ============================================================
     🚀 8) Migration من النظام القديم (supplierDebt → ledger)
     ============================================================
     خطوات Migration:
     1. لكل مورد عنده supplierDebt != 0:
        - نخلي openingBalance = supplierDebt
        - ننشئ حركة "رصيد افتتاحي" في الـ ledger
     2. لكل supply موجود بدون حركة في الـ ledger:
        - ننشئ حركة purchase
     3. نشيل supplierDebt من كل العملاء (يصبح محسوب)
     ============================================================ */
  migrate: () => {
    const S = Core.get();
    if (S._ledgerMigrated) {
      return { migrated: false, reason: 'already-migrated' };
    }

    S.supplierLedger = S.supplierLedger || [];
    if (!S.nextIds.ledger) S.nextIds.ledger = 1;

    let suppliersCount = 0;
    let suppliesCount = 0;
    let cashMovesCount = 0;

    // 1) رصيد افتتاحي لكل مورد عنده supplierDebt
    S.customers.forEach(c => {
      const oldDebt = c.supplierDebt || 0;
      if (oldDebt !== 0 && (c.type === 'الموردين' || oldDebt !== 0)) {
        // نخزن الرصيد القديم كـ openingBalance
        c.openingBalance = oldDebt;
        suppliersCount++;
      }
    });

    // 2) إعادة بناء كاملة لكل مورد (يبني opening + supplies + cashMoves + returns)
    const suppliers = S.customers.filter(c => c.type === 'الموردين' || (c.openingBalance || 0) !== 0 || (c.supplierDebt || 0) !== 0);
    suppliers.forEach(c => {
      SuppliersLedger.rebuildSupplier(c.id);
      suppliesCount += (S.supplies || []).filter(p => p.supplierId === c.id).length;
      cashMovesCount += (S.cashMoves || []).filter(m => m.supplierId === c.id && m.kind === 'supplier-payment').length;
    });

    // 3) Mark كل supply قديم بـ migrated عشان مايتكررش
    (S.supplies || []).forEach(p => {
      if (!p.userId) p.userId = 'admin';
    });

    // 4) شيل supplierDebt - يبقى الرصيد محسوب من الـ ledger فقط
    // (لكن نسيبها للـ backward compatibility مؤقتاً)
    S.customers.forEach(c => {
      if (c.supplierDebt != null) {
        c._oldSupplierDebt = c.supplierDebt; // نخزنها في حقل خفي للأرشيف
        c.supplierDebt = 0; // مش بتُستخدم بعد كده
      }
    });

    S._ledgerMigrated = true;
    S._ledgerMigratedAt = new Date().toISOString();

    return {
      migrated: true,
      suppliersCount,
      suppliesCount,
      cashMovesCount,
      ledgerEntries: S.supplierLedger.length
    };
  },

  /* ============================================================
     🛡️ 9) فحص سلامة الـ Ledger (Self-Check)
     ============================================================
     يتأكد إن الـ ledger متطابق مع المصادر الأصلية
     ============================================================ */
  verify: (supplierId) => {
    const S = Core.get();
    const sup = S.customers.find(c => c.id === supplierId);
    if (!sup) return { ok: false, error: 'supplier-not-found' };

    const ledgerBalance = SuppliersLedger._oldBookOnly(supplierId);

    // الحساب البديل المباشر من المصادر
    const opening = sup.openingBalance || 0;
    const suppliesTotal = (S.supplies || [])
      .filter(p => p.supplierId === supplierId)
      .reduce((sum, p) => sum + (p.total || 0) - (p.paid || 0), 0);
    const paymentsTotal = (S.cashMoves || [])
      .filter(m => m.supplierId === supplierId && m.kind === 'supplier-payment')
      .reduce((sum, m) => sum + (m.amount || 0), 0);
    const returnsTotal = (S.purchaseReturns || [])
      .filter(r => r.supplierId === supplierId)
      .reduce((sum, r) => sum + (r.amount || 0), 0);

    const expectedBalance = opening + suppliesTotal - paymentsTotal - returnsTotal;
    const diff = Math.abs(ledgerBalance - expectedBalance);

    return {
      ok: diff < 0.01,
      ledgerBalance,
      expectedBalance,
      diff,
      breakdown: { opening, suppliesTotal, paymentsTotal, returnsTotal }
    };
  }
};
