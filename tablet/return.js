/* ============================================================
   ↩️ tablet/return.js — المرتجع من التابلت (📲 V20.4)
   ============================================================
   نفس شاشة المرتجع بتاعة الويندوز (بفاتورة أو حر + شاشة الإرجاع الكاملة).
   «تأكيد المرتجع» مابيسجّلش على التابلت — بيبعت طلب لكمبيوتر المعرض وهو
   يسجّله بـ SalesModule.commitReturn (نفس الدالة اللى على الكمبيوتر).
   الكمبيوتر فاصل؟ المرتجع بيتقفل زى البيع (المخزن ورقم المرتجع على الكمبيوتر).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET || typeof TabletMoney === 'undefined' || typeof SalesModule === 'undefined') return;

  const TabletReturn = {
    /* الطلب: الأصناف من سلة المرتجع زى ما هى (الاسم والتكلفة بيتجابوا على الكمبيوتر) */
    payload: (v) => ({
      v: 1, from: 'tablet',
      custId: SalesModule._retCustId || 0, invoiceId: SalesModule._retInvoiceId || null,
      items: SalesModule._retCart.map(it => ({ ...(it.bundleKey ? { bundleKey: it.bundleKey } : it.ln ? { ln: it.ln } : {}), id: it.id, qty: it.qty, returnPrice: it.returnPrice, factor: it.factor || 1, unit: it.unit || '', fromInv: it._fromInv || null })),
      mode: v.mode, refundMethod: v.method, restock: v.restock, reason: v.reason,
      total: Math.round(SalesModule._retCart.reduce((a, it) => a + it.qty * it.returnPrice, 0) * 100) / 100
    }),

    submit: async () => {
      if (!Tablet.allowed('return')) { Tablet.explainLocked('return'); return false; }
      if (!SalesModule._retCart.length) { UI.toast('السلة فارغة', 'error'); return false; }
      const pv = SalesModule._pickerValues; SalesModule._pickerValues = null;
      const v = pv ? { mode: pv.mode, method: pv.method, restock: pv.restock, reason: pv.reason }
        : { mode: document.getElementById('ret_mode')?.value || 'cash', method: document.getElementById('ret_method')?.value || 'cash',
            restock: document.getElementById('ret_restock')?.value === '1', reason: (document.getElementById('ret_reason')?.value || '').trim() };
      // نفس فحوص الشاشة (والكمبيوتر بيعيدها وقت التسجيل)
      const plan = InvoiceBook.returnPlan(SalesModule._retCart);
      if (!plan.ok) { UI.toast('❌ ' + plan.msg, 'error'); return false; }
      for (const a of plan.ask) {
        if (!(await Auth.gate(a.over ? `رد ${UI.cur(a.price)} من "${a.name}" وتمنه ${UI.cur(a.was)} بس` : `سعر ترجيع "${a.name}" ${UI.cur(a.price)} بدل ${UI.cur(a.was)} (سعر الفاتورة)`))) return false;
        a.r._priceOk = true;
      }
      const p = TabletReturn.payload(v);
      if (v.mode === 'debt' && !(p.custId > 0)) { UI.toast('اختر عميلاً لخصم المرتجع من حسابه', 'error'); return false; }
      if (v.mode !== 'debt' && v.method !== 'external' && !PayMethods.canDebit(v.method, p.total)) {
        UI.toast(`رصيد ${PayMethods.shortName(v.method)} لا يكفي للاسترداد (المتاح: ${UI.cur(PayMethods.getBalance(v.method))})`, 'error'); return false;
      }
      const pc = Data.mainPC();
      if (!pc || !Data.pcOnline(pc)) { UI.toast('🟠 كمبيوتر المعرض فاصل — المرتجع من التابلت بيستنى الكمبيوتر يرجع (عشان المخزن ورقم المرتجع)', 'error'); return false; }
      const ok = await TabletMoney.send('return', p, `المرتجع (${UI.cur(p.total)})`);
      if (!ok) return false;
      SalesModule._retCart = []; SalesModule._retInvoice = null; SalesModule._retInvoiceId = null; SalesModule._retCustId = 0;
      try { SalesModule.renderReturns(); } catch (_) {}
      return true;   // شاشة الإرجاع الكاملة بتتقفل
    }
  };
  window.TabletReturn = TabletReturn;
  Function('f', 'SalesModule.returnSubmit = f')(() => TabletReturn.submit());
})();
