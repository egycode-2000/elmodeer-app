/* ============================================================
   due-tracker.js — متابعة مواعيد الآجل
   ============================================================
   الفاتورة الآجل ليها ميعاد سداد (اختيارى). البرنامج بيتابعه لوحده:

     ⏰ قبل الميعاد بيوم  ← تذكير لطيف       (حسب إعداد الحدث)
     🔔 يوم الميعاد       ← تذكير             (حسب إعداد الحدث)
     ⏳ بعد التأخير       ← البرنامج يسألك:
                              [📲 ابعت تانى]  [⏰ استنى يومين]
                              [⏰ استنى أسبوع] [✔️ اتحلّت]

   "اتدفع ولا لأ؟" بيتعرف من الكشف الموحّد: لو حساب العميل بقى
   صفر أو له فلوس ← الآجل اتقفل لوحده ومفيش تذكير تانى.

   الحالة بتتحفظ على الفاتورة نفسها:
     inv.dueDate = '2026-11-15'
     inv.due = { status:'open'|'closed', soonAt, todayAt, lastAt, snoozeUntil, count }
   ============================================================ */
'use strict';

const DueTracker = {
  _timer: null,
  _askedThisSession: false,

  LATE_GAP_DAYS: 3,     // بعد التذكير بكام يوم نسأل "نبعت تانى؟"

  _today: () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; },
  _day: (iso) => { const d = new Date(String(iso).length <= 10 ? iso + 'T00:00:00' : iso); d.setHours(0, 0, 0, 0); return d; },
  daysUntil: (iso) => Math.round((DueTracker._day(iso) - DueTracker._today()) / 86400000),

  /* "2026-11-15" بعد كام يوم من النهارده */
  isoAfter: (days) => {
    const d = DueTracker._today(); d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  balance: (customerId) => (typeof Balances !== 'undefined') ? Balances.of(customerId) : ((typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(customerId) : 0),   // 🔗 V19.4: مصدر واحد

  /* ⏳ V19.4: الآجل المتأخر للعميل (ميعاده عدّى) — بنفس حسبة التذكير: باقى الفواتير بحد أقصى حسابه كله */
  overdueFor: (customerId) => {
    const invs = DueTracker.open().filter(v => v.customerId === customerId && DueTracker.daysUntil(v.dueDate) < 0);
    if (!invs.length) return { amount: 0, days: 0 };
    const days = Math.max(...invs.map(v => -DueTracker.daysUntil(v.dueDate)));
    return { amount: DueTracker._groupAmount(customerId, invs), days };
  },

  /* ☁️ V20: العملاء اللى عليهم آجل متأخر (للتطبيق) — من overdueFor نفسها */
  overdueCustomers: () => {
    const ids = [...new Set(DueTracker.open().filter(v => DueTracker.daysUntil(v.dueDate) < 0).map(v => v.customerId))];
    return ids.map(id => Object.assign({ customerId: id }, DueTracker.overdueFor(id))).filter(x => x.amount > 0.01);
  },

  /* المبلغ المطلوب من الفاتورة دى = الأقل من (باقيها) و(حساب العميل كله) */
  amountDue: (inv) => {
    // ⏳ V19.9 (P1-7): باقى الفاتورة دى بس (بعد التحصيل) — من غير ما نرجع لرصيد العميل كله
    const own = (typeof InvoiceBook !== 'undefined') ? InvoiceBook.remaining(inv) : Math.max(0, (inv.total || 0) - (inv.paid || 0));
    const bal = DueTracker.balance(inv.customerId);
    return Math.max(0, Math.round(Math.min(own, bal) * 100) / 100);
  },

  /* الفواتير اللى ليها ميعاد ولسه مفتوحة */
  open: () => {
    const S = Core.get();
    return (S.invoices || []).filter(v => v.dueDate && v.customerId && (!v.due || v.due.status !== 'closed'));
  },

  nextDueFor: (customerId) => DueTracker.open().filter(v => v.customerId === customerId)
    .sort((a, b) => DueTracker._day(a.dueDate) - DueTracker._day(b.dueDate))[0] || null,

  /* فواتير العميل المفتوحة اللى ميعادها جه أو قرّب (بكرة أو قبل كده) */
  _group: (customerId) => DueTracker.open()
    .filter(v => v.customerId === customerId && DueTracker.daysUntil(v.dueDate) <= 1)
    .sort((a, b) => DueTracker._day(a.dueDate) - DueTracker._day(b.dueDate)),

  /* المطلوب من العميل = مجموع باقى فواتيره المستحقة — بحد أقصى حسابه كله */
  _groupAmount: (customerId, invs) => {
    const own = invs.reduce((a, v) => a + (typeof InvoiceBook !== 'undefined' ? InvoiceBook.remaining(v) : Math.max(0, (v.total || 0) - (v.paid || 0))), 0);
    const bal = DueTracker.balance(customerId);
    return Math.max(0, Math.round(Math.min(own, bal) * 100) / 100);
  },

  _vars: (inv, amount) => {
    const E = Explain;
    const c = (Core.get().customers || []).find(x => x.id === inv.customerId) || {};
    return { c, vars: {
      name: c.name || '', invoiceId: String(inv.id), dueDate: E.date(inv.dueDate),
      amount: E.money(amount != null ? amount : DueTracker.amountDue(inv)), balance: E.money(DueTracker.balance(inv.customerId)),
      daysLate: String(Math.max(0, -DueTracker.daysUntil(inv.dueDate)))
    } };
  },

  _sendFor: (inv, key, background, amount) => {
    // ⏳ V19.9 (P1-7): مبلغ صفر أو فاتورة مقفولة ← مفيش رسالة للعميل
    const amt = amount != null ? amount : DueTracker.amountDue(inv);
    if (!(amt > 0.01) || (inv.due && inv.due.status === 'closed')) return 'skipped';
    const { c, vars } = DueTracker._vars(inv, amount);
    const text = WaEvents.tpl(key, vars, c);
    return WaEvents.send(key, { phone: c.phone, text, name: c.name, customerId: c.id, refType: 'due', refId: inv.id, background });
  },

  /* ============================================================
     🔁 run — بيشتغل عند الدخول وكل نص ساعة
     • قبل الميعاد بيوم ← "تذكير لطيف" (حسب الإعداد)
     • يوم الميعاد نفسه ← "النهارده الميعاد" (حسب الإعداد)
     • لو الميعاد فات والبرنامج كان مقفول ← مابنبعتش "النهارده" غلط،
       بنسألك "نبعت تانى ولا نستنى؟"
     • كل عميل رسالة واحدة حتى لو عنده كذا فاتورة ميعادها واحد
     ============================================================ */
  run: () => {
    if (typeof WaEvents === 'undefined' || typeof Explain === 'undefined') return [];
    const now = new Date().toISOString();
    let changed = false;
    DueTracker.open().forEach(inv => {
      if (!inv.due) inv.due = { status: 'open', count: 0 };
      // ⏳ V19.9 (P1-7): الفاتورة دى نفسها اتسددت (حتى لو العميل عليه فواتير تانية) ← تتقفل ومفيش تذكير
      const ownLeft = (typeof InvoiceBook !== 'undefined') ? InvoiceBook.remaining(inv) : 1;
      if (DueTracker.balance(inv.customerId) <= 0.01 || ownLeft <= 0.01) { inv.due.status = 'closed'; inv.due.closedAt = now; inv.due.closedBy = 'paid'; changed = true; }
    });
    const done = new Set();
    DueTracker.open().forEach(inv => {
      const key = inv.customerId + '|' + inv.dueDate;
      if (done.has(key)) return;
      const days = DueTracker.daysUntil(inv.dueDate);
      const same = DueTracker.open().filter(v => v.customerId === inv.customerId && v.dueDate === inv.dueDate);
      const mark = (field, r) => same.forEach(v => { if (!v.due) v.due = { status: 'open', count: 0 }; v.due[field] = now;
        if (field === 'todayAt') { v.due.lastAt = now; v.due.count = (v.due.count || 0) + (r === 'sent' ? 1 : 0); } });
      if (days === 1 && !inv.due.soonAt) {
        done.add(key);
        const r = DueTracker._sendFor(inv, 'dueSoon', true, DueTracker._groupAmount(inv.customerId, same));
        if (r === 'sent' || r === 'skipped') { mark('soonAt', r); changed = true; }
      } else if (days === 0 && !inv.due.todayAt) {
        done.add(key);
        const r = DueTracker._sendFor(inv, 'dueToday', true, DueTracker._groupAmount(inv.customerId, same));
        if (r === 'sent' || r === 'skipped') { mark('todayAt', r); changed = true; }
      }
    });
    if (changed) Core.save();
    return DueTracker.tasks();
  },

  /* ============================================================
     📋 tasks — اللى محتاج منك قرار (لوحة التحكم + الإشعار)
     مهمة واحدة لكل عميل (أقدم ميعاد عنده + مجموع المستحق)
     ============================================================ */
  tasks: () => {
    const out = [];
    const nowMs = Date.now();
    const seen = new Set();
    DueTracker.open()
      .sort((a, b) => DueTracker._day(a.dueDate) - DueTracker._day(b.dueDate))
      .forEach(inv => {
        if (seen.has(inv.customerId)) return;
        const due = inv.due || {};
        if (DueTracker.balance(inv.customerId) <= 0.01) return;
        if (due.snoozeUntil && nowMs < new Date(due.snoozeUntil).getTime()) return;
        const days = DueTracker.daysUntil(inv.dueDate);
        if (days > 1) return;
        const group = DueTracker._group(inv.customerId);
        const { c } = DueTracker._vars(inv);
        const amount = DueTracker._groupAmount(inv.customerId, group);
        const n = group.length === 2 ? ' — فاتورتين' : group.length > 2 ? ` — ${group.length} فواتير` : '';
        let t = null;
        if (days === 1 && !due.soonAt) t = { kind: 'soon', text: `${c.name} — ميعاد السداد بكرة (${Explain.money(amount)})${n}` };
        else if (days === 0 && !due.todayAt) t = { kind: 'today', text: `${c.name} — ميعاد السداد النهارده (${Explain.money(amount)})${n}` };
        else if (days < 0) {
          const last = due.lastAt ? new Date(due.lastAt).getTime() : 0;
          if (!last || nowMs - last >= DueTracker.LATE_GAP_DAYS * 86400000) {
            t = { kind: 'late', text: `${c.name} — متأخر ${-days} يوم (${Explain.money(amount)})${n} — نبعت تانى ولا نستنى؟` };
          }
        }
        seen.add(inv.customerId);
        if (t) out.push(Object.assign({ inv, c, amount, days, group }, t));
      });
    // المتأخر الأول، وبعده النهارده، وبعده بكرة
    const rank = { late: 0, today: 1, soon: 2 };
    return out.sort((a, b) => rank[a.kind] - rank[b.kind] || a.days - b.days);
  },

  /* ---------- القرارات (بتتطبّق على كل فواتير العميل المستحقة) ---------- */
  _inv: (id) => (Core.get().invoices || []).find(v => v.id === id),
  _groupOf: (invId) => {
    const inv = DueTracker._inv(invId); if (!inv) return [];
    const g = DueTracker._group(inv.customerId);
    return g.includes(inv) ? g : [inv, ...g];
  },

  remind: (invId) => {
    const inv = DueTracker._inv(invId); if (!inv) return;
    const group = DueTracker._groupOf(invId);
    const days = DueTracker.daysUntil(inv.dueDate);
    const key = days === 1 ? 'dueSoon' : days === 0 ? 'dueToday' : 'dueLate';
    const now = new Date().toISOString();
    // من هنا المستخدم بنفسه طالب الإرسال ← المعاينة أو إرسال مباشر حسب الإعداد
    const { c, vars } = DueTracker._vars(inv, DueTracker._groupAmount(inv.customerId, group));
    const text = WaEvents.tpl(key, vars, c);
    const mode = WaEvents.mode(key) === 'off' ? 'manual' : WaEvents.mode(key);
    if (WaEvents.optedOut(c.id)) { UI.toast(`🔕 ${c.name} طالب مايتبعتلوش رسايل`, 'info'); }
    else if (mode === 'auto' && UI.waBridgeReady() && c.phone) UI.waSend(c.phone, text, { name: c.name, customerId: c.id, label: `تذكير آجل — ${c.name}`, skipPreview: true, doc: SendKit.seal({ kind: 'reminder', id: c.id }, c.id), format: SendKit.format('reminder', c.id) });
    else MsgPreview.open({ phone: c.phone || '', body: text, name: c.name, opts: { customerId: c.id, label: `تذكير آجل — ${c.name}`, refType: 'due', refId: inv.id, doc: { kind: 'reminder', id: c.id }, format: SendKit.format('reminder', c.id) } });
    group.forEach(v => {
      if (!v.due) v.due = { status: 'open', count: 0 };
      const d = DueTracker.daysUntil(v.dueDate);
      if (d === 1) v.due.soonAt = now;
      if (d <= 0 && !v.due.todayAt) v.due.todayAt = now;
      v.due.lastAt = now; v.due.count = (v.due.count || 0) + 1; v.due.snoozeUntil = null;
    });
    Core.log('تذكير آجل', `${c.name} — فاتورة #${group.map(v => v.id).join('، #')}`);
    Core.save();
    DueTracker._refreshUI();
  },

  snooze: (invId, days) => {
    const group = DueTracker._groupOf(invId); if (!group.length) return;
    const until = new Date(Date.now() + days * 86400000).toISOString();
    group.forEach(v => { if (!v.due) v.due = { status: 'open', count: 0 }; v.due.snoozeUntil = until; });
    Core.save();
    UI.toast(`⏰ هنفكّرك تانى بعد ${days === 1 ? 'يوم' : days === 2 ? 'يومين' : days + ' أيام'}`, 'success');
    DueTracker._refreshUI();
  },

  dismiss: (invId) => {
    const group = DueTracker._groupOf(invId); if (!group.length) return;
    const now = new Date().toISOString();
    const by = (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : 'manual';
    group.forEach(v => { if (!v.due) v.due = {}; v.due.status = 'closed'; v.due.closedAt = now; v.due.closedBy = by; });
    Core.log('آجل', `قفل متابعة فاتورة #${group.map(v => v.id).join('، #')}`);
    Core.save();
    DueTracker._refreshUI();
  },

  _refreshUI: () => {
    DueTracker.showAsk(true);
    if (document.querySelector('#page-dashboard.active') && typeof DashboardModule !== 'undefined') DashboardModule.render();
  },

  /* ============================================================
     🔔 الإشعار — "نبعت تانى ولا نستنى؟"
     ============================================================ */
  showAsk: (refreshOnly) => {
    // الإشعار للسؤال بس: "متأخر — نبعت تانى ولا نستنى؟" — الباقى فى مهام النهارده
    const all = DueTracker.tasks();
    const late = all.filter(t => t.kind === 'late');
    const old = document.getElementById('dueAskPanel');
    if (!late.length) { if (old) old.remove(); return; }
    if (refreshOnly && !old) return;
    if (old) old.remove();
    const MAX = 3;
    const p = document.createElement('div');
    p.id = 'dueAskPanel';
    p.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:2147483000;width:min(400px,calc(100% - 28px));max-height:55vh;overflow:auto;' +
      'background:var(--bg-surface,#fff);color:var(--text-primary,#111);border:2px solid #f59e0b;border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.25);direction:rtl;';
    p.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;padding:9px 12px;background:#fef3c7;color:#92400e;font-weight:900;">
        <span style="font-size:19px;">⏳</span><span style="flex:1;">آجل متأخر — نبعت تانى ولا نستنى؟ (${late.length})</span>
        <button onclick="document.getElementById('dueAskPanel').remove()" title="اقفل — هتلاقيهم فى مهام النهارده" style="background:none;border:none;font-size:18px;cursor:pointer;color:inherit;">✕</button>
      </div>
      ${late.slice(0, MAX).map(t => `
        <div style="padding:9px 12px;border-top:1px solid var(--border,#eee);">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">${UI.esc(t.c.name)} — متأخر ${-t.days} يوم <span style="color:#dc2626;">(${UI.esc(Explain.money(t.amount))})</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;font-weight:800;" onclick="DueTracker.remind(${t.inv.id})">📲 ابعت تانى</button>
            <button class="btn btn-secondary btn-sm" onclick="DueTracker.snooze(${t.inv.id},2)">⏰ استنى يومين</button>
            <button class="btn btn-secondary btn-sm" onclick="DueTracker.snooze(${t.inv.id},7)">⏰ أسبوع</button>
            <button class="btn btn-secondary btn-sm" onclick="DueTracker.dismiss(${t.inv.id})" title="مش عاوز تذكير تانى">✔️ اتحلّت</button>
          </div>
        </div>`).join('')}
      ${late.length > MAX ? `<button class="btn btn-secondary w-full" style="border-radius:0 0 12px 12px;font-weight:800;" onclick="document.getElementById('dueAskPanel').remove();DashboardModule.nav('dashboard')">📋 شوف الـ ${late.length} كلهم فى مهام النهارده</button>` : ''}`;
    document.body.appendChild(p);
  },

  /* بيشتغل بعد الدخول */
  start: () => {
    try {
      if (typeof WaEvents !== 'undefined') WaEvents.ensureTemplates();
      DueTracker.run();
      if (!DueTracker._askedThisSession) { DueTracker._askedThisSession = true; setTimeout(() => DueTracker.showAsk(), 1500); }
    } catch (e) { console.warn('[DueTracker]', e); }
    clearInterval(DueTracker._timer);
    DueTracker._timer = setInterval(() => { try { DueTracker.run(); DueTracker.showAsk(true); } catch (_) {} }, 30 * 60000);
  }
};

if (typeof window !== 'undefined') window.DueTracker = DueTracker;
