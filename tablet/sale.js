/* ============================================================
   🧾 tablet/sale.js — البيع من التابلت (شاشة البيع بتاعة الويندوز نفسها)
   ============================================================
   التابلت مابيسجّلش الفاتورة بنفسه. لما تدوس «إتمام البيع»:
     ① الفاتورة بتتبعت للسيرفر كطلب (cloud_request_add — نفس «طلب فاتورة» 20.2)
     ② كمبيوتر المعرض بيسحبها (كل 5 ثوانى) ويسجّلها بـ SalesModule.commitSale
        — نفس قواعد البيع بالظبط (المخزن، الخزنة، الرصيد، الوحدات، طرق الدفع)
     ③ التابلت بيتابع الطلب ← «✅ فاتورة #N اتسجّلت» + اطبع
   لو الكمبيوتر فاصل: البيع مقفول لحد ما يرجع (قرار 19 ديسمبر — عشان المخزن ورقم الفاتورة).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET || typeof SalesModule === 'undefined') return;

  const TabletSale = {
    pending: [],   // { uid, total, withPrint, at }
    _t: null,

    /* الطلب اللى بيتبعت — نفس شكل طلب الموبايل + الوحدات وأكتر من طريقة دفع */
    payload: () => {
      const custId = parseInt((document.getElementById('pos_cust') || {}).value) || 0;
      let paid = Math.max(0, parseFloat((document.getElementById('pos_paid') || {}).value) || 0);
      const payLines = SalesModule.collectPayLines(paid);
      if (SalesModule._splitMode) paid = Math.round(payLines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
      // 🎁 V20.6: الباكج بيتبعت سطر واحد (رقمه وعدده وسعره وأصنافه) — والكمبيوتر يفكّه ويوزّع سعره بنفس الدالة
      const items = Bundles.view(SalesModule.cart).map(c => c.isBundle
        ? { bundleId: c.bundleId, qty: c.qty, price: c.sellPrice, parts: c.lines.map(l => [l.id, l.unitKey || 'base', l.bundle.per]) }
        : { id: c.id, qty: c.qty, price: c.sellPrice, unitKey: c.unitKey || 'base', unit: c.unit || '' });
      const total = Bundles.total(SalesModule.cart);
      return { v: 2, from: 'tablet', custId, items, paid, methodId: payLines[0] ? payLines[0].methodId : null, payLines, dueDate: SalesModule._dueDate || '', note: '', total: Math.round(total * 100) / 100 };
    },

    checkout: async (withPrint) => {
      if (SalesModule._edit) return SalesModule.saveInvoiceEdit();   // ✏️ التعديل بيعدّى من RemoteActions (tablet/remote.js)
      if (!Tablet.allowed('sale')) { Tablet.explainLocked('sale'); return false; }
      if (!SalesModule.cart.length) return UI.toast('❌ الفاتورة فارغة!', 'error');
      if (SalesModule._editIdx >= 0) return UI.toast('✏️ احفظ تعديل الصنف الأول (✔️) أو رجّعه (↩️)', 'error');
      const pc = Data.mainPC();
      if (!Data.online) return UI.toast('📶 مفيش نت على التابلت — الفاتورة مااتبعتتش', 'error');
      if (!pc || !Data.pcOnline(pc)) return UI.toast('🟠 كمبيوتر المعرض فاصل — البيع من التابلت بيستنى الكمبيوتر يرجع (عشان المخزن ورقم الفاتورة)', 'error');
      SalesModule.calc();
      if (!(await SalesModule._creditChecks())) return false;
      const p = TabletSale.payload();
      const uid = 'tb_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      const btns = document.querySelectorAll('.pos-v5 button, #pos_checkout');
      btns.forEach(b => { b.disabled = true; });
      try {
        await Api.call('cloud_request_add', { p_kind: 'sale', p_uid: uid, p_payload: p });
      } catch (e) {
        UI.toast('⚠️ الفاتورة مااتبعتتش: ' + Api.msg(e.code), 'error');
        return false;
      } finally { btns.forEach(b => { b.disabled = false; }); }
      TabletSale.pending.push({ uid, total: p.total, withPrint: !!withPrint, at: Date.now() });
      // نفس اللى البرنامج بيعمله بعد البيع: الفاتورة تفضى
      SalesModule.cart = []; SalesModule.selCust = 0; SalesModule._splitMode = false; SalesModule._dueDate = '';
      SalesModule._payMode = 'full'; SalesModule._payOld = false; SalesModule._editIdx = -1;
      SalesModule.render();
      UI.toast(`⏳ الفاتورة (${UI.cur(p.total)}) اتبعتت لكمبيوتر المعرض — ثانية ويسجّلها`, 'success');
      TabletSale.watch();
      return true;
    },

    /* متابعة الطلبات لحد ما الكمبيوتر يسجّلها */
    watch: () => {
      if (TabletSale._t) return;
      TabletSale._t = setInterval(TabletSale.tick, 2500);
    },
    tick: async () => {
      if (!TabletSale.pending.length) { clearInterval(TabletSale._t); TabletSale._t = null; return; }
      let list;
      try { list = await Api.call('cloud_requests_mine'); } catch (_) { return; }
      for (const p of [...TabletSale.pending]) {
        const r = (list || []).find(x => x.uid === p.uid);
        if (!r || r.status === 'pending') {
          if (Date.now() - p.at > 120000 && !p.warned) { p.warned = true; UI.toast(`⏳ الكمبيوتر لسه ماسجّلش ${p.label || 'الفاتورة'} — اتأكد إنه شغال ومتصل`, 'warning'); }
          continue;
        }
        TabletSale.pending = TabletSale.pending.filter(x => x !== p);
        if (p.kind && p.kind !== 'sale' && window.TabletMoney) {   // 💰 V20.4: تحصيل ومصروف
          if (r.status === 'done') await Tablet.refresh();
          const [m, type] = TabletMoney.doneMsg(p, r); UI.toast(m, type);
          if (p.kind === 'return' && r.status === 'done' && r.result && r.result.retId) setTimeout(() => { try { SalesModule.retReceipt(r.result.retId); } catch (_) {} }, 300);
          continue;
        }
        const res = r.result || {};
        if (r.status === 'done' && res.ok !== false) {
          await Tablet.refresh();
          UI.toast(`✅ فاتورة #${res.invId} اتسجّلت على كمبيوتر المعرض${res.short && res.short.length ? ' — ⚠️ فيه صنف المخزن بتاعه بقى بالسالب' : ''}`, 'success');
          if (p.withPrint && res.invId) setTimeout(() => { try { SalesModule.showInvoicePreview(res.invId); } catch (_) {} }, 300);
        } else if (r.status === 'cancelled') {
          UI.toast('الفاتورة اتلغت قبل ما تتسجّل', 'warning');
        } else {
          UI.toast('⛔ الكمبيوتر مارضيش يسجّل الفاتورة: ' + (res.msg || 'سبب مش معروف'), 'error');
        }
      }
    }
  };
  window.TabletSale = TabletSale;
  // زرار «إتمام البيع» (بطباعة ومن غير) بيعدّى من هنا على التابلت
  SalesModule.checkout = (withPrint) => TabletSale.checkout(withPrint);
})();
