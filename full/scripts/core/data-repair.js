/* ============================================================
   🩺 data-repair.js — V20.2: تصليح أثر «التصفير» فى النسخ القديمة
   ============================================================
   قبل 19.9 «تصفير المبيعات / الموردين / الكل» كان بيمسح الفواتير
   وفواتير الشراء ويرجّع الترقيم لـ 1، لكن بيسيب سطورهم فى الكشوف.
   النتيجة (اتلقت فى نسخة عميل حقيقى 14 ديسمبر):
     1) أول شخص يتضاف بعد التصفير بياخد رقم قديم فيورث حركات اللى قبله
        ← حركات متسجّلة «قبل ما الشخص نفسه يتضاف» = أكيد مش بتاعته.
     2) سطر «فاتورة بيع #6» القديمة بيشاور على فاتورة #6 الجديدة (عميل ومبلغ تانيين).
   التصليح (مرة واحدة، ومابيمسحش حاجة نهائى):
     • (1) السطور دى بتتنقل لـ S.ledgerArchive (بالسبب) ← الرصيد يتصلّح.
     • (2) السطر يفضل زى ما هو فى الرصيد، بس يتعلّم «فاتورة قديمة #6 (9 نوفمبر)»
           ومايفتحش الفاتورة الجديدة (refType = invoiceLegacy / supplyLegacy).
   DataRepair.check() ← فحص ثابت بعد كده: أى سطر بيشاور على مستند مش بتاعه.
   ============================================================ */
const DataRepair = {
  FLAG: '_repairV202',
  _t: (d) => new Date(d || 0).getTime() || 0,
  _day: (d) => { try { return new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' }); } catch (_) { return String(d || '').slice(0, 10); } },

  /* 🔍 يدوّر من غير ما يغيّر حاجة */
  scan: () => {
    const S = Core.get();
    const people = new Map((S.customers || []).map(c => [c.id, c]));
    const invs = new Map((S.invoices || []).map(i => [i.id, i]));
    const sups = new Map((S.supplies || []).map(i => [i.id, i]));
    const out = { early: [], legacyInv: [], legacySup: [], legacyCash: [] };
    const GRACE = 5 * 60 * 1000;   // 5 دقايق سماح (الرصيد الافتتاحى بيتسجّل مع الإضافة)
    /* بصمة التصفير القديم: العدّاد رجع لـ 1 ← نفس رقم السطر متكرر فى نفس الدفتر.
       السطر بيتشال بس لو (رقمه متكرر) و(متسجّل قبل ما الشخص يتضاف) — عشان
       مانلمسش أى حركة حقيقية متسجّلة بتاريخ قديم بإيد المستخدم. */
    const dups = (list) => { const n = new Map(); list.forEach(e => n.set(e.id, (n.get(e.id) || 0) + 1)); return new Set([...n].filter(([, k]) => k > 1).map(([id]) => id)); };
    const dC = dups(S.contactLedger || []), dS = dups(S.supplierLedger || []);
    const early = (pid, e, d) => {
      const c = people.get(pid);
      return d.has(e.id) && c && c.createdAt && DataRepair._t(e.date) + GRACE < DataRepair._t(c.createdAt);
    };
    (S.contactLedger || []).forEach((e, i) => { if (early(e.contactId, e, dC)) out.early.push({ book: 'contactLedger', i, e }); });
    (S.supplierLedger || []).forEach((e, i) => { if (early(e.supplierId, e, dS)) out.early.push({ book: 'supplierLedger', i, e }); });
    const earlySet = new Set(out.early.map(x => x.e));
    // سطر فاتورة مالهاش علاقة بالفاتورة اللى بنفس الرقم دلوقتى
    (S.contactLedger || []).forEach(e => {
      if (earlySet.has(e) || e.refType !== 'invoice' || e.refId == null) return;
      const inv = invs.get(e.refId);
      // سطر أقدم من الفاتورة اللى بنفس الرقم = أكيد من فاتورة اتمسحت والرقم اتعاد
      const bad = !inv || DataRepair._t(e.date) + 60000 < DataRepair._t(inv.date);
      if (bad) out.legacyInv.push(e);
    });
    (S.supplierLedger || []).forEach(e => {
      if (earlySet.has(e) || e.refType !== 'supply' || e.refId == null) return;
      const sp = sups.get(e.refId);
      const bad = !sp || DataRepair._t(e.date) + 60000 < DataRepair._t(sp.date);
      if (bad) out.legacySup.push(e);
    });
    (S.cashMoves || []).forEach(m => {
      if (m.refType !== 'invoice' || m.refId == null) return;
      const inv = invs.get(m.refId);
      if (!inv || DataRepair._t(m.date) + 60000 < DataRepair._t(inv.date)) out.legacyCash.push(m);
    });
    return out;
  },

  /* 🩹 التصليح — مرة واحدة على كل نسخة */
  run: (force) => {
    const S = Core.get();
    if (!S || !S.settings) return null;
    if (S.settings[DataRepair.FLAG] && !force) return null;
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return null;
    const r = DataRepair.scan();
    const n = r.early.length + r.legacyInv.length + r.legacySup.length + r.legacyCash.length;
    const report = { at: new Date().toISOString(), archived: [], relabeled: 0, changes: [] };
    if (n) {
      const before = new Map();
      const touched = new Set(r.early.map(x => x.e.contactId || x.e.supplierId));
      touched.forEach(id => before.set(id, Balances.of(id)));
      // (1) الحركات اللى قبل الشخص ← الأرشيف
      S.ledgerArchive = S.ledgerArchive || [];
      const drop = { contactLedger: new Set(), supplierLedger: new Set() };
      r.early.forEach(x => {
        drop[x.book].add(x.e);
        S.ledgerArchive.push({ ...x.e, _book: x.book, _archivedAt: report.at,
          _reason: 'حركة متسجّلة قبل ما الشخص يتضاف (من بيانات اتصفّرت قبل كده)' });
        report.archived.push({ book: x.book, id: x.e.id, who: x.e.contactId || x.e.supplierId, desc: x.e.description, debit: x.e.debit, credit: x.e.credit, date: x.e.date });
      });
      S.contactLedger = (S.contactLedger || []).filter(e => !drop.contactLedger.has(e));
      S.supplierLedger = (S.supplierLedger || []).filter(e => !drop.supplierLedger.has(e));
      // (2) سطور الفواتير القديمة ← «فاتورة قديمة #N (اليوم)» ومن غير لينك
      const lbl = (e, word) => `${word} قديمة #${e.refId} (${DataRepair._day(e.date)}) — اتمسحت بالتصفير`;
      r.legacyInv.forEach(e => {
        e._oldRef = { refType: e.refType, refId: e.refId };
        e.refType = 'invoiceLegacy';
        if (e.type === 'sale') e.description = lbl(e, 'فاتورة بيع');
        else e.description = `${e.description} — ${lbl(e, 'فاتورة')}`;
        report.relabeled++;
      });
      r.legacySup.forEach(e => {
        e._oldRef = { refType: e.refType, refId: e.refId };
        e.refType = 'supplyLegacy';
        e.description = lbl(e, 'فاتورة شراء');
        report.relabeled++;
      });
      r.legacyCash.forEach(m => { m._oldRef = { refType: m.refType, refId: m.refId }; m.refType = 'invoiceLegacy'; report.relabeled++; });
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      touched.forEach(id => {
        const a = before.get(id), b = Balances.of(id);
        if (Math.abs(a - b) > 0.009) {
          const c = (S.customers || []).find(x => x.id === id);
          report.changes.push({ id, name: c ? c.name : '#' + id, before: a, after: b });
        }
      });
      try { Balances.syncLegacy && Balances.syncLegacy(); } catch (_) {}
      const words = (v) => v > 0.009 ? 'متبقى عليه ' + UI.cur(v) : v < -0.009 ? 'له عندنا ' + UI.cur(-v) : 'خالص';
      report.changes.forEach(ch => Core.log('🩺 تصليح بيانات قديمة', `${ch.name}: كان «${words(ch.before)}» وبقى «${words(ch.after)}» — حركات متسجّلة قبل ما يتضاف (من تصفير قديم) اتنقلت للأرشيف`));
      if (report.relabeled) Core.log('🩺 تصليح بيانات قديمة', `${report.relabeled} سطر بيشاور على فاتورة اتمسحت بالتصفير اتعلّم «قديمة» — الأرصدة ماتغيرتش`);
    }
    S.settings[DataRepair.FLAG] = report.at;
    S.settings.lastRepair = { ...report, archived: report.archived.length };
    Core.save();
    return report;
  },

  /* 🔎 فحص ثابت: فيه سطور بتشاور على مستند مش بتاعها؟ (بعد التصليح المفروض صفر) */
  check: () => {
    const r = DataRepair.scan();
    return { ok: !(r.early.length + r.legacyInv.length + r.legacySup.length + r.legacyCash.length),
             early: r.early.length, invoices: r.legacyInv.length, supplies: r.legacySup.length, cash: r.legacyCash.length };
  }
};
window.DataRepair = DataRepair;
