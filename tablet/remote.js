/* ============================================================
   📲 tablet/remote.js — باقى حركات الويندوز من التابلت (V20.4)
   ============================================================
   كل زرار فى RemoteActions.LIST (app/scripts/core/remote-actions.js) بيعدّى من هنا:
     ① الجهاز مسموحله؟ (الوضع ∩ مفتاح الحركة ∩ المدير) — وكمبيوتر المعرض متصل؟
     ② الحركة بتتجرّب على التابلت بنفس كود الويندوز (أى غلطة بتظهر زى الكمبيوتر بالظبط)
        وبيتكتب اللى اتكتب فى النافذة والإجابات ← البيانات بترجع زى ما كانت
     ③ بيتبعت طلب «call» للكمبيوتر وهو يعيد نفس الزرار ويرجّع النتيجة (TabletSale.tick)
   البيع والتحصيل والمصروف والمرتجع ليهم طريقهم الخاص (sale.js • money.js • return.js).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET || typeof RemoteActions === 'undefined' || typeof TabletMoney === 'undefined') return;

  const TabletRemote = {
    _busy: false,
    run: async (entry, orig, self, args) => {
      // حركة جوه حركة (أو بتتجرّب دلوقتى) ← الكود الأصلى على طول
      if (RemoteActions.recording) return orig.apply(self, args);
      if (!Tablet.allowed(entry.group)) { Tablet.explainLocked(entry.group); return false; }
      if (TabletRemote._busy) return UI.toast('⏳ استنى ثانية — فيه حركة بتتبعت', 'info');
      if (!Data.online) return UI.toast('📶 مفيش نت على التابلت — مااتبعتش', 'error');
      const pc = Data.mainPC();
      const pcOn = !!(pc && Data.pcOnline(pc));
      if (!pcOn && !entry.wait) return UI.toast(`🟠 كمبيوتر المعرض فاصل — ${entry.label} من التابلت بيستنى الكمبيوتر يرجع (عشان المخزن وأرقام الفواتير)`, 'error');
      TabletRemote._busy = true;
      let out = null;
      try {
        out = await RemoteActions.record(entry, orig, self, args);
      } finally {
        TabletRemote._busy = false;
        Tablet._quietUntil = Date.now() + 1500;   // أى حفظ متأخر من الحركة ← يرجع من غير رسالة
        // بيانات التابلت = السيرفر (الكمبيوتر هو اللى بيسجّل)
        if (!out || out.changed || out.threw) Tablet.revert('');
      }
      if (out.threw) { UI.toast('⚠️ حصل خطأ ومااتبعتش حاجة: ' + out.threw, 'error'); return false; }
      if (out.errors.length || !out.changed) return false;   // الغلطة ظهرت قدامه زى الكمبيوتر — أو ماحصلش حاجة
      if (out.rec.big) { UI.toast(`⚠️ ${entry.label} كبير أوى يتبعت من التابلت — اعمله من الكمبيوتر أو قسّمه`, 'error'); return false; }
      const payload = Object.assign(out.rec, { from: 'tablet', label: entry.label, cat: entry.cat || 'money' });
      delete payload.big;
      const ok = await TabletMoney.send('call', payload, entry.label);
      if (ok && entry.after && TabletRemote.AFTER[entry.after]) { try { TabletRemote.AFTER[entry.after](); } catch (e) { console.warn(e); } }
      return ok ? null : false;
    },
    /* بعد ما الطلب يتبعت (الشاشة اللى كانت مستنية نتيجة الدالة) */
    AFTER: {
      closeEdit: () => { if (SalesModule._edit) { SalesModule._endEdit(); SalesModule.closeFull(); } }
    },
    /* كل الزراير اللى فى القايمة */
    wire: () => {
      let n = 0;
      RemoteActions.LIST.forEach(entry => {
        const [obj, k] = RemoteActions._path(entry.fn);
        if (!obj || typeof obj[k] !== 'function' || obj[k]._tbRemote) return;
        const orig = obj[k];
        const w = function (...args) { return TabletRemote.run(entry, orig, this, args); };
        w._tbRemote = true; w._orig = orig;
        obj[k] = w; n++;
      });
      return n;
    }
  };
  window.TabletRemote = TabletRemote;
  TabletRemote.wire();

  /* 🔑 نوافذ الكود اللى على الكمبيوتر ← كود المدير من السيرفر (أكواد الكمبيوتر مابتنزلش على التابلت) */
  if (typeof Auth !== 'undefined') {
    Auth.gate = (reason, opts) => {
      if (Auth.isAdmin() && !(opts && opts.always)) return Promise.resolve(true);
      return Tablet.askPin('محتاجة موافقة المدير', reason);
    };
  }
  if (typeof InvEditUI !== 'undefined') {
    InvEditUI.unlock = async () => {
      if (Date.now() - InvEditUI._ok < 10 * 60000) return true;
      if (!Tablet.allowed('editInvoice')) { Tablet.explainLocked('editInvoice'); return false; }
      const ok = await Tablet.askPin('تعديل الفواتير', 'نفس فكرة «كود تعديل الفواتير» على الكمبيوتر — بكود المدير');
      if (ok) InvEditUI._ok = Date.now();
      return ok;
    };
  }
})();
