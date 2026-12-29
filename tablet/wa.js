/* ============================================================
   📄 tablet/wa.js — ملف PDF على الواتساب من التابلت (V20.6)
   ============================================================
   لينك الواتساب على التابلت بيشيل كلام بس. فالـ PDF:
     ① كمبيوتر المعرض متصل والربط التلقائى شغال ← طلب «call» (waPdf) والكمبيوتر يعمل الورقة ويبعتها
     ② غير كده (فاصل • الربط مقفول • متابعة بس • مش المدير) ← SendShare: الملف يتعمل هنا و«📤 شارك»
   الرسالة النصية زى ما هى: الشات بيتفتح والكلام مكتوب.
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET || typeof SendKit === 'undefined' || typeof TabletMoney === 'undefined') return;

  const TabletWa = {
    /* ليه الكمبيوتر مش هيبعت؟ ('' = هيبعت) */
    why: () => {
      if (!Data.online) return 'مفيش نت على التابلت';
      const pc = Data.mainPC();
      if (!pc || !Data.pcOnline(pc)) return 'كمبيوتر المعرض فاصل، فابعت الملف من هنا';
      if (Core.get().settings.waBridge !== true) return 'الربط التلقائى للواتساب مقفول على كمبيوتر المعرض، فابعت الملف من هنا';
      if (!Tablet.allowed('wa')) return 'الجهاز ده مش مسموحله يبعت من كمبيوتر المعرض، فابعت الملف من هنا';
      return '';
    },
    route: (f) => f !== 'pdf' ? ['📲 الشات هيتفتح والكلام مكتوب', true] : TabletWa.why() ? ['📤 هتشارك الملف من الجهاز ده', true] : ['🖥️ كمبيوتر المعرض هيبعته لوحده', true],

    /* true = الكمبيوتر استلم الطلب • false ← مشاركة */
    send: async (m) => {
      const why = TabletWa.why(), o = m.opts;
      if (why) { m.why = why; return false; }
      const req = { doc: o.doc, phone: m.phone, body: m.body, text: m.text, label: o.label || '', name: o.name || '', customerId: o.customerId || null,
        refType: o.refType || null, refId: o.refId || null, remember: !!o.picked };
      const ok = await TabletMoney.send('call', { v: RemoteActions.V, action: 'waPdf', args: [req], from: 'tablet', label: 'ملف الـ PDF', cat: 'wa' }, `ملف الـ PDF لـ ${o.name || m.phone}`);
      if (!ok) { m.why = 'الطلب ماوصلش لكمبيوتر المعرض، فابعت الملف من هنا'; return false; }
      return true;
    },
    /* ⭐ اختيار العميل بيتسجّل على الكمبيوتر (التابلت مابيكتبش فى الدفتر) */
    remember: (id, f) => {
      const c = SendKit._person(id);
      if (!c || f === 'pdf' || !SendKit.remembers() || (c.waFormat || null) === f || !Data.online || !Tablet.allowed('wa')) return false;   // الـ PDF بيتسجّل مع طلبه
      Api.call('cloud_request_add', { p_kind: 'call', p_uid: 'tb_f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        p_payload: { v: RemoteActions.V, action: 'waFmt', args: [id, f], from: 'tablet', label: 'شكل رسايل العميل', cat: 'wa' } }).catch(() => {});
      return true;
    }
  };
  window.TabletWa = TabletWa;
  SendKit.remember = TabletWa.remember;
  UI.waBridgeReady = () => false;      // الطابور على الكمبيوتر بس ← الرسالة النصية بتفتح الشات من هنا
})();
