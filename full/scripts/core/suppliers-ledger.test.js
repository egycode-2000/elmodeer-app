/* ============================================================
   suppliers-ledger.test.js — Test Cases للنظام المحاسبي
   ============================================================
   نشغّله بالأمر في DevTools Console:
      SuppliersLedgerTests.runAll()

   التتيجة بتطبع في الـ Console بتفاصيل كاملة:
      ✅ PASS أو ❌ FAIL مع توضيح السبب
   ============================================================ */
'use strict';

const SuppliersLedgerTests = {

  /* ========= Helper: إنشاء مورد وهمي للاختبار ========= */
  _createTestSupplier: (name, openingBalance = 0) => {
    const S = Core.get();
    const sup = {
      id: S.nextIds.cust++,
      name: '[TEST] ' + name,
      phone: '',
      type: 'الموردين',
      transactions: [],
      debt: 0,
      supplierDebt: 0,
      openingBalance,
      createdAt: new Date(2000, 0, 1).toISOString()
    };
    S.customers.push(sup);
    if (openingBalance !== 0) {
      SuppliersLedger.addEntry({
        supplierId: sup.id,
        type: 'opening',
        description: 'رصيد افتتاحي - Test',
        debit: openingBalance < 0 ? Math.abs(openingBalance) : 0,
        credit: openingBalance > 0 ? openingBalance : 0,
        date: sup.createdAt
      });
    }
    return sup;
  },

  /* ========= Helper: تنظيف بيانات الاختبار ========= */
  _cleanup: () => {
    const S = Core.get();
    const testIds = S.customers.filter(c => c.name.startsWith('[TEST]')).map(c => c.id);
    S.customers = S.customers.filter(c => !c.name.startsWith('[TEST]'));
    if (S.supplierLedger) {
      S.supplierLedger = S.supplierLedger.filter(e => !testIds.includes(e.supplierId));
    }
    if (S.supplies) {
      S.supplies = S.supplies.filter(p => !testIds.includes(p.supplierId));
    }
    if (S.cashMoves) {
      S.cashMoves = S.cashMoves.filter(m => !testIds.includes(m.supplierId));
    }
  },

  /* ========= Helper: assertion ========= */
  _assert: (testName, actual, expected, tolerance = 0.01) => {
    const ok = Math.abs(actual - expected) < tolerance;
    const status = ok ? '✅ PASS' : '❌ FAIL';
    const msg = `${status} | ${testName} | متوقع: ${expected}, فعلي: ${actual}`;
    console.log(msg);
    return { ok, actual, expected, name: testName, msg };
  },

  /* ============================================================
     TEST 1: فاتورة بدون رصيد سابق
     ============================================================
     الرصيد القديم = 0
     فاتورة 1000، دفع 600
     المتوقع: الرصيد = 400 (موجب - أنا مدين له)
     ============================================================ */
  test1_invoiceWithoutPriorBalance: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test1', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة شراء اختبار',
      credit: 1000, debit: 600,
      refType: 'supply', refId: 9991
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 1: فاتورة بدون رصيد سابق', bal, 400);
  },

  /* ============================================================
     TEST 2: فاتورة مع رصيد دائن (المورد عليه ليّا)
     ============================================================
     الرصيد القديم = -500 (المورد مدين لي)
     فاتورة 2000، دفع 1000
     المتوقع: -500 + (2000 - 1000) = +500 (أنا مدين له 500)
     ============================================================ */
  test2_invoiceWithCreditBalance: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test2', -500);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة 2000',
      credit: 2000, debit: 1000,
      refType: 'supply', refId: 9992
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 2: فاتورة مع رصيد دائن (-500)', bal, 500);
  },

  /* ============================================================
     TEST 3: فاتورة مع رصيد مدين (أنا مدين له أصلاً)
     ============================================================
     الرصيد القديم = +300 (أنا مدين له)
     فاتورة 1000، دفع 200
     المتوقع: 300 + (1000 - 200) = 1100 (أنا مدين له 1100)
     ============================================================ */
  test3_invoiceWithDebitBalance: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test3', 300);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة 1000',
      credit: 1000, debit: 200,
      refType: 'supply', refId: 9993
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 3: فاتورة مع رصيد مدين (+300)', bal, 1100);
  },

  /* ============================================================
     TEST 4: دفع كامل (الفاتورة بالكامل)
     ============================================================
     فاتورة 1000، دفع 1000
     المتوقع: 0 (مفيش مستحقات)
     ============================================================ */
  test4_fullPayment: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test4', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة بدفع كامل',
      credit: 1000, debit: 1000,
      refType: 'supply', refId: 9994
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 4: دفع كامل', bal, 0);
  },

  /* ============================================================
     TEST 5: دفع جزئي
     ============================================================ */
  test5_partialPayment: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test5', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة بدفع جزئي',
      credit: 1500, debit: 500,
      refType: 'supply', refId: 9995
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 5: دفع جزئي', bal, 1000);
  },

  /* ============================================================
     TEST 6: عدم الدفع
     ============================================================ */
  test6_noPayment: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test6', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة بدون دفع',
      credit: 800, debit: 0,
      refType: 'supply', refId: 9996
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 6: عدم الدفع', bal, 800);
  },

  /* ============================================================
     TEST 7: تعديل فاتورة (نحذف الحركة القديمة ونضيف جديدة)
     ============================================================ */
  test7_editInvoice: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test7', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة قبل التعديل',
      credit: 1000, debit: 500,
      refType: 'supply', refId: 9997
    });
    // تعديل: شيل القديمة وضيف جديدة
    SuppliersLedger.removeByRef('supply', 9997);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة بعد التعديل',
      credit: 1500, debit: 500,
      refType: 'supply', refId: 9997
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 7: تعديل فاتورة', bal, 1000);
  },

  /* ============================================================
     TEST 8: حذف فاتورة
     ============================================================ */
  test8_deleteInvoice: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test8', 200);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة هتتحذف',
      credit: 1000, debit: 0,
      refType: 'supply', refId: 9998
    });
    const balBefore = SuppliersLedger.calculateBalance(sup.id);
    SuppliersLedger.removeByRef('supply', 9998);
    const balAfter = SuppliersLedger.calculateBalance(sup.id);
    const r1 = SuppliersLedgerTests._assert('TEST 8a: قبل الحذف', balBefore, 1200);
    const r2 = SuppliersLedgerTests._assert('TEST 8b: بعد الحذف', balAfter, 200);
    return { ok: r1.ok && r2.ok };
  },

  /* ============================================================
     TEST 9: مرتجع شراء (يقلل الدين)
     ============================================================ */
  test9_purchaseReturn: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test9', 0);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة 1000',
      credit: 1000, debit: 0,
      refType: 'supply', refId: 99991
    });
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'return',
      description: 'مرتجع بقيمة 300',
      debit: 300,
      refType: 'return', refId: 99992
    });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    return SuppliersLedgerTests._assert('TEST 9: مرتجع شراء', bal, 700);
  },

  /* ============================================================
     TEST 10: أكثر من فاتورة لنفس المورد
     ============================================================ */
  test10_multipleInvoices: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test10', 0);
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: 'فاتورة 1', credit: 500, debit: 200, refType: 'supply', refId: 99993 });
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: 'فاتورة 2', credit: 800, debit: 0, refType: 'supply', refId: 99994 });
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: 'فاتورة 3', credit: 300, debit: 300, refType: 'supply', refId: 99995 });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    // = 300 + 800 + 0 = 1100
    return SuppliersLedgerTests._assert('TEST 10: 3 فواتير لنفس المورد', bal, 1100);
  },

  /* ============================================================
     TEST 11: أكثر من دفعة على نفس الحساب
     ============================================================ */
  test11_multiplePayments: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test11', 0);
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: 'فاتورة كبيرة', credit: 2000, debit: 0, refType: 'supply', refId: 99996 });
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'payment', description: 'دفعة 1', debit: 500, refType: 'cashMove', refId: 99997 });
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'payment', description: 'دفعة 2', debit: 700, refType: 'cashMove', refId: 99998 });
    SuppliersLedger.addEntry({ supplierId: sup.id, type: 'payment', description: 'دفعة 3', debit: 300, refType: 'cashMove', refId: 99999 });
    const bal = SuppliersLedger.calculateBalance(sup.id);
    // = 2000 - 500 - 700 - 300 = 500
    return SuppliersLedgerTests._assert('TEST 11: 3 دفعات على نفس الحساب', bal, 500);
  },

  /* ============================================================
     TEST 12: تفسير الرصيد
     ============================================================ */
  test12_interpretBalance: () => {
    const r1 = SuppliersLedger.interpretBalance(500);
    const r2 = SuppliersLedger.interpretBalance(-500);
    const r3 = SuppliersLedger.interpretBalance(0);

    const ok1 = r1.status === 'owed' && r1.color === 'red' && r1.amount === 500 && r1.label === 'له مستحقات';
    const ok2 = r2.status === 'owing' && r2.color === 'green' && r2.amount === 500 && r2.label === 'متبقى عليه';
    const ok3 = r3.status === 'settled' && r3.color === 'gray' && r3.label === 'مفيش ديون';

    console.log(ok1 ? '✅ PASS' : '❌ FAIL', '| TEST 12a: تفسير الرصيد الموجب → 🔴 له مستحقات');
    console.log(ok2 ? '✅ PASS' : '❌ FAIL', '| TEST 12b: تفسير الرصيد السالب → 🟢 متبقى عليه');
    console.log(ok3 ? '✅ PASS' : '❌ FAIL', '| TEST 12c: تفسير الرصيد الصفري → ⚪ مفيش ديون');
    return { ok: ok1 && ok2 && ok3 };
  },

  /* ============================================================
     TEST 13: ترتيب الحركات (الرصيد الافتتاحي أولاً، ثم بالتاريخ)
     ============================================================ */
  test13_entriesOrder: () => {
    const sup = SuppliersLedgerTests._createTestSupplier('Test13', 100);
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة قديمة', credit: 200, debit: 0,
      date: new Date(2023, 5, 15).toISOString(),
      refType: 'supply', refId: 88881
    });
    SuppliersLedger.addEntry({
      supplierId: sup.id, type: 'purchase',
      description: 'فاتورة جديدة', credit: 300, debit: 0,
      date: new Date(2024, 5, 15).toISOString(),
      refType: 'supply', refId: 88882
    });
    const entries = SuppliersLedger.getEntries(sup.id);
    const ok = entries[0].type === 'opening'
            && entries[1].refId === 88881
            && entries[2].refId === 88882
            && entries[2].runningBalance === 600;
    console.log(ok ? '✅ PASS' : '❌ FAIL', '| TEST 13: ترتيب الحركات والرصيد التراكمي');
    return { ok };
  },

  /* ============================================================
     TEST 14: rebuildSupplier - إعادة بناء كاملة
     ============================================================ */
  test14_rebuild: () => {
    const S = Core.get();
    const sup = SuppliersLedgerTests._createTestSupplier('Test14', 100);

    // أضف supply مباشرة في الـ data
    if (!S.supplies) S.supplies = [];
    S.supplies.push({
      id: 88888,
      supplierId: sup.id,
      supplierName: sup.name,
      productName: 'منتج اختبار',
      qty: 5, unitCost: 200,
      total: 1000, paid: 400,
      payMode: 'external',
      date: new Date(2024, 0, 1).toISOString()
    });

    // أعد بناء الـ Ledger
    SuppliersLedger.rebuildSupplier(sup.id);
    const bal = SuppliersLedger.calculateBalance(sup.id);
    // = 100 + (1000 - 400) = 700
    return SuppliersLedgerTests._assert('TEST 14: rebuildSupplier', bal, 700);
  },

  /* ============================================================
     🚀 تشغيل كل الاختبارات
     ============================================================ */
  runAll: () => {
    console.log('%c🧪 بدء تشغيل Test Cases - Suppliers Ledger', 'font-size:16px;font-weight:bold;color:#FF6B35');
    console.log('============================================================');

    const tests = [
      'test1_invoiceWithoutPriorBalance',
      'test2_invoiceWithCreditBalance',
      'test3_invoiceWithDebitBalance',
      'test4_fullPayment',
      'test5_partialPayment',
      'test6_noPayment',
      'test7_editInvoice',
      'test8_deleteInvoice',
      'test9_purchaseReturn',
      'test10_multipleInvoices',
      'test11_multiplePayments',
      'test12_interpretBalance',
      'test13_entriesOrder',
      'test14_rebuild'
    ];

    let passed = 0;
    let failed = 0;
    const results = [];

    tests.forEach(name => {
      try {
        const r = SuppliersLedgerTests[name]();
        if (r && r.ok) passed++; else failed++;
        results.push({ name, ok: r && r.ok });
      } catch (err) {
        console.error(`❌ FAIL | ${name} | EXCEPTION:`, err);
        failed++;
        results.push({ name, ok: false, error: err.message });
      }
    });

    console.log('============================================================');
    console.log(`%cالنتيجة: ${passed} نجح | ${failed} فشل`, `font-size:14px;font-weight:bold;color:${failed === 0 ? '#16a34a' : '#dc2626'}`);

    // تنظيف
    SuppliersLedgerTests._cleanup();
    Core.save();
    console.log('🧹 تم تنظيف بيانات الاختبار');

    return { passed, failed, results };
  }
};

console.log('💡 Test Cases جاهزة. لتشغيلها افتح DevTools (F12) واكتب: SuppliersLedgerTests.runAll()');
