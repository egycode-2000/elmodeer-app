/* ============================================================
   layaway.js — حجز صنف مش موجود + رسالة "وصل" (V10)
   ============================================================
   العميل عاوز صنف مش موجود (أو الكمية مش كفاية):
     • بيتسجّل "⏳ مستنى البضاعة" (والعربون لو دفع)
     • أول ما البضاعة تدخل (فاتورة شراء، تعديل كمية، جرد، مرتجع)
       البرنامج بيحجزله الكمية لوحده (أول اللى حجز أول اللى ياخد)
       ← رسالة "📦 وصل" (حسب إعداد الحدث) ← ولو مااتبعتتش بتظهر
       فى مهام النهارده
   الكمية المحجوزة بتتشال من المخزن وقت ما تتحجز — فمحدش يبيعها
   لحد تانى بالغلط.
   ============================================================ */
'use strict';

const Layaway = {
  all: () => { const S = Core.get(); if (!Array.isArray(S.layaways)) S.layaways = []; return S.layaways; },
  waiting: (itemId) => Layaway.all().filter(l => l.status === 'waiting' && (itemId == null || l.productId === itemId))
    .sort((a, b) => new Date(a.date) - new Date(b.date)),

  /* 📦 البضاعة دخلت ← نحجز للى مستنيين بالترتيب */
  onStockArrived: (itemIds) => {
    const S = Core.get();
    const ids = [...new Set((itemIds || []).filter(Boolean))];
    const arrived = [];
    ids.forEach(id => {
      const item = (S.inventory || []).find(i => i.id === id); if (!item) return;
      Layaway.waiting(id).forEach(l => {
        if ((item.qty || 0) + 0.0001 < l.qty) return;          // لسه مش كفاية للحجز ده
        item.qty = Units._r((item.qty || 0) - l.qty, 3);
        l.status = 'active'; l.arrivedAt = new Date().toISOString(); l.arrivedNotified = false;
        arrived.push(l);
        Core.log('حجز وصل', `${l.productName} ×${l.qty} — ${l.customerName || 'صاحب العمل'}`);
      });
    });
    if (!arrived.length) return [];
    Core.save();
    arrived.forEach(l => {
      let r = 'skipped';
      if (typeof WaEvents !== 'undefined' && l.customerId > 0) r = WaEvents.fire('layawayArrived', { layaway: l, background: true });
      if (r === 'sent') l.arrivedNotified = true;
    });
    Core.save();
    UI.toast(`📦 وصل ${arrived.length === 1 ? `"${arrived[0].productName}" المحجوز لـ ${arrived[0].customerName || 'صاحب العمل'}` : arrived.length + ' حجوزات كانت مستنية'} — اتحجزت الكمية`, 'success');
    return arrived;
  },

  /* 📲 "ابعتله إنه وصل" من مهام النهارده */
  notify: (id) => {
    const l = Layaway.all().find(x => x.id === id); if (!l) return;
    const r = WaEvents.mode('layawayArrived') === 'off' ? (WaEvents.setMode('layawayArrived', 'manual'), WaEvents.fire('layawayArrived', { layaway: l }))
                                                         : WaEvents.fire('layawayArrived', { layaway: l });
    l.arrivedNotified = true;
    Core.save();
    if (typeof DashboardModule !== 'undefined' && document.querySelector('#page-dashboard.active')) DashboardModule.render();
    return r;
  },
  dismiss: (id) => { const l = Layaway.all().find(x => x.id === id); if (l) { l.arrivedNotified = true; Core.save(); if (typeof DashboardModule !== 'undefined') DashboardModule.render(); } },

  tasks: () => Layaway.all().filter(l => l.status === 'active' && l.arrivedAt && !l.arrivedNotified && l.customerId > 0).map(l => ({
    icon: '📦', color: '#0e7490', text: `وصل "${l.productName}" المحجوز لـ ${l.customerName} — ابعتله؟`,
    actions: [{ label: '📲 ابعتله', fn: `Layaway.notify(${l.id})`, primary: true }, { label: '✔️ عرف', fn: `Layaway.dismiss(${l.id})` }]
  }))
};

if (typeof window !== 'undefined') window.Layaway = Layaway;
