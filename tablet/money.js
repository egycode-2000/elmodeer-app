/* ============================================================
   💰 tablet/money.js — التحصيل والمصروف من التابلت (📲 V20.4)
   ============================================================
   نفس فكرة البيع: نفس نافذة التحصيل ونفس شاشة المصروفات بتاعة الويندوز،
   بس «تأكيد» مابيسجّلش على التابلت — بيبعت طلب لكمبيوتر المعرض وهو يسجّله
   بـ CRMModule.commitCollect و ExpensesModule.commitExpense (نفس الدوال اللى على الكمبيوتر).
   الكمبيوتر فاصل؟ الطلب بيستنى ويتسجّل أول ما يرجع (الفلوس مش محتاجة رقم فاتورة ولا مخزن).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET || typeof TabletSale === 'undefined') return;
  const has = (n) => { try { return Function('return typeof ' + n + ' !== "undefined"')(); } catch (_) { return false; } };

  const TabletMoney = {
    /* ابعت طلب وتابعه — kind: collect • expense */
    send: async (kind, payload, label) => {
      if (!Data.online) { UI.toast('📶 مفيش نت على التابلت — مااتبعتش', 'error'); return false; }
      const uid = 'tb_' + kind[0] + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      try {
        await Api.call('cloud_request_add', { p_kind: kind, p_uid: uid, p_payload: payload });
      } catch (e) {
        if (String(e.code || e.message || '').includes('bad-kind')) {
          UI.toast('⏳ السيرفر لسه ماتحدّثش للحركة دى — اعملها من الكمبيوتر دلوقتى', 'warning');
        } else UI.toast('⚠️ مااتبعتش: ' + Api.msg(e.code), 'error');
        return false;
      }
      TabletSale.pending.push({ uid, kind, label, at: Date.now() });
      const pc = Data.mainPC();
      UI.toast(pc && Data.pcOnline(pc) ? `⏳ ${label} اتبعت لكمبيوتر المعرض — ثانية ويسجّله`
        : `⏳ ${label} اتبعت — كمبيوتر المعرض فاصل، هيتسجّل أول ما يرجع`, 'success');
      TabletSale.watch();
      return true;
    },

    /* 💰 «تأكيد التحصيل» فى نافذة التحصيل */
    collect: async () => {
      if (!Tablet.allowed('collect')) { Tablet.explainLocked('collect'); return false; }
      const id = parseInt((document.getElementById('collectCustId') || {}).value) || 0;
      const amount = Math.round((parseFloat((document.getElementById('collectAmount') || {}).value) || 0) * 100) / 100;
      const method = (document.getElementById('collectMethod') || {}).value || 'cash';
      const note = ((document.getElementById('collectNote') || {}).value || '').trim();
      const c = (Core.get().customers || []).find(x => x.id === id);
      if (!c) return UI.toast('اختار العميل', 'error');
      if (amount <= 0) return UI.toast('أدخل مبلغاً صحيحاً', 'error');
      const bal = ContactLedger.calculateBalance(id);
      if (amount > bal + 0.01) return UI.toast('المبلغ أكبر من الدين الحالي', 'error');
      const ok = await TabletMoney.send('collect', { v: 1, from: 'tablet', custId: id, amount, method, note },
        `التحصيل (${UI.cur(amount)} من ${c.name})`);
      if (!ok) return false;
      const nEl = document.getElementById('collectNote'); if (nEl) nEl.value = '';
      document.getElementById('collectDebtModal')?.classList.add('hidden');
      return true;
    },

    /* 💸 «إضافة مصروف شغل» فى شاشة المصروفات */
    expense: async () => {
      if (!Tablet.allowed('expense')) { Tablet.explainLocked('expense'); return false; }
      let b = (document.getElementById('exp_bucket') || {}).value || '';
      if (b === '__new') {
        b = ((document.getElementById('exp_new_bucket') || {}).value || '').trim();
        if (!b) return UI.toast('اكتب اسم البند الجديد', 'error');
      }
      if (!b) return UI.toast('اختار بند الصرف — عشان التقرير آخر الشهر يتقسّم صح', 'error');
      const reason = ((document.getElementById('exp_rsn') || {}).value || '').trim();
      const amount = Math.round((parseFloat((document.getElementById('exp_amt') || {}).value) || 0) * 100) / 100;
      const method = (document.getElementById('exp_method') || {}).value || 'cash';
      const payee = ExpensesModule._isPayroll(b) ? ((document.getElementById('exp_payee') || {}).value || '').trim() : '';
      if ((!reason && !payee) || amount <= 0) return UI.toast('اكتب البيان والقيمة', 'error');
      if (!PayMethods.canDebit(method, amount)) return UI.toast(`رصيد ${PayMethods.shortName(method)} لا يكفي`, 'error');
      const ok = await TabletMoney.send('expense', { v: 1, from: 'tablet', bucket: b, reason, amount, method, payee },
        `المصروف (${UI.cur(amount)} — ${b})`);
      if (!ok) return false;
      ['exp_rsn', 'exp_amt', 'exp_payee', 'exp_new_bucket'].forEach(k => { const el = document.getElementById(k); if (el) el.value = ''; });
      return true;
    },

    /* رسالة النتيجة لما الكمبيوتر يخلّص (بتتنادى من TabletSale.tick) */
    doneMsg: (p, r) => {
      const res = r.result || {};
      if (r.status === 'done' && res.ok !== false) {
        if (p.kind === 'return') return [`✅ مرتجع #${res.retId} اتسجّل على كمبيوتر المعرض`, 'success'];
        if (p.kind === 'collect') return [`✅ ${p.label} اتسجّل على كمبيوتر المعرض — حسابه بعدها: ${res.after > 0.01 ? 'متبقى عليه ' + UI.cur(res.after) : res.after < -0.01 ? 'له عندنا ' + UI.cur(-res.after) : 'خالص'}`, 'success'];
        if (p.kind === 'call' && res.msg) return [`✅ ${p.label} اتسجّل على كمبيوتر المعرض — ${res.msg}`, 'success'];
        return [`✅ ${p.label} اتسجّل على كمبيوتر المعرض`, 'success'];
      }
      if (r.status === 'cancelled') return [`${p.label} اتلغى قبل ما يتسجّل`, 'warning'];
      return [`⛔ الكمبيوتر مارضيش يسجّل ${p.label}: ${res.msg || 'سبب مش معروف'}`, 'error'];
    }
  };
  window.TabletMoney = TabletMoney;

  // نفس الزراير بتاعة الويندوز بتعدّى من هنا على التابلت
  if (has('CRMModule')) Function('f', 'CRMModule.doCollect = f')(() => TabletMoney.collect());
  if (has('ExpensesModule')) Function('f', 'ExpensesModule.sub = f')(() => TabletMoney.expense());
})();
