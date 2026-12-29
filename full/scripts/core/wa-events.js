/* ============================================================
   wa-events.js — أحداث الواتساب (كل تعامل ليه رسالة جاهزة)
   ============================================================
   كل حدث فى البرنامج (فاتورة، مرتجع، تحصيل، ميعاد آجل…) ليه:
     • قالب جاهز يتعدّل من الإعدادات
     • طريقة إرسال يختارها صاحب المحل:
         🤖 تلقائى   — تتبعت لوحدها من غير ما تفتح أى نافذة
         ✋ من عندى  — تظهر المعاينة وانت تدوس إرسال
         ⛔ متوقف    — مفيش رسالة

   ⚠️ "تلقائى" محتاج جسر الواتساب شغّال. لو الجسر مقفول:
     • لو انت اللى عامل العملية دلوقتى ← بتظهرلك المعاينة بدلها
     • لو تذكير فى الخلفية ← بيتحط فى "مهام النهارده" تبعته بإيدك
   ولو العميل متعلّم "🔕 مايتبعتلوش رسايل" ← مفيش ولا رسالة.
   ============================================================ */
'use strict';

const WaEvents = {

  EVENTS: [
    { key: 'saleInvoice',     icon: '🧾', label: 'فاتورة بيع',                 def: 'manual', to: 'customer' },
    { key: 'returnReceipt',   icon: '↩️', label: 'إيصال مرتجع',                def: 'manual', to: 'customer' },
    { key: 'collectReceipt',  icon: '💰', label: 'إيصال تحصيل',                def: 'manual', to: 'customer' },
    { key: 'dueSoon',         icon: '⏰', label: 'تذكير قبل ميعاد الآجل بيوم',   def: 'auto',   to: 'customer' },
    { key: 'dueToday',        icon: '🔔', label: 'تذكير يوم ميعاد الآجل',       def: 'auto',   to: 'customer' },
    { key: 'dueLate',         icon: '⏳', label: 'تذكير بعد التأخير (يسألك الأول)', def: 'manual', to: 'customer', askFirst: true },
    { key: 'welcome',         icon: '👋', label: 'ترحيب بعميل جديد',           def: 'off',    to: 'customer' },
    { key: 'layawayCreated',  icon: '📌', label: 'تأكيد حجز بعربون',           def: 'manual', to: 'customer' },
    { key: 'layawayWaiting',  icon: '⏳', label: 'حجز صنف مش موجود (هنكلّمك أول ما يوصل)', def: 'manual', to: 'customer' },
    { key: 'layawayArrived',  icon: '📦', label: 'الصنف المحجوز وصل',          def: 'auto',   to: 'customer' },
    { key: 'exchangeReceipt', icon: '🔄', label: 'إيصال تبديل',                def: 'manual', to: 'customer' },
    { key: 'purchaseInvoice', icon: '📦', label: 'فاتورة شراء (للمورد)',        def: 'off',    to: 'supplier' },
    { key: 'supplierPayment', icon: '💸', label: 'إيصال سداد (للمورد)',        def: 'manual', to: 'supplier' }
  ],

  MODES: { auto: '🤖 تلقائى', manual: '✋ من عندى', off: '⛔ متوقف' },

  ev: (key) => WaEvents.EVENTS.find(e => e.key === key),

  mode: (key) => {
    const ev = WaEvents.ev(key);
    if (!ev) return 'manual';
    const saved = ((Core.get().settings || {}).waEvents || {})[key];
    if (WaEvents.MODES[saved]) return saved;
    // 🔁 توافق: اللى كان مفعّل "إرسال الفاتورة تلقائى" فى V8 يفضل تلقائى
    if (key === 'saleInvoice') {
      try { if (typeof WhatsApp !== 'undefined' && WhatsApp.cfg && WhatsApp.cfg().autoInvoice) return 'auto'; } catch (_) {}
    }
    return ev.def;
  },

  setMode: (key, mode) => {
    const S = Core.get();
    if (!S.settings.waEvents) S.settings.waEvents = {};
    S.settings.waEvents[key] = WaEvents.MODES[mode] ? mode : 'manual';
    Core.log('أحداث الواتساب', `${(WaEvents.ev(key) || {}).label || key}: ${WaEvents.MODES[mode]}`);
    Core.save();
  },

  optedOut: (customerId) => {
    if (!customerId) return false;
    const c = (Core.get().customers || []).find(x => x.id === customerId);
    return !!(c && c.waOptOut);
  },

  /* ============================================================
     📤 send — إرسال حسب الإعداد
     o: { phone, text, name, customerId, refType, refId, background }
     يرجّع: 'sent' | 'preview' | 'task' | 'skipped'
     ============================================================ */
  send: (key, o) => {
    o = o || {};
    const mode = WaEvents.mode(key);
    if (mode === 'off') return 'skipped';
    if (WaEvents.optedOut(o.customerId)) {
      if (!o.background) UI.toast(`🔕 ${o.name || 'العميل'} طالب مايتبعتلوش رسايل — مااتبعتش`, 'info');
      return 'skipped';
    }
    // 🧪 فى التجربة مفيش إرسال فى الخلفية — بس التذكير يفضل مهمة ظاهرة عشان تجرّبها
    if (typeof Demo !== 'undefined' && Demo.active() && o.background) return 'task';
    const opts = { label: `${(WaEvents.ev(key) || {}).label || ''} — ${o.name || ''}`, name: o.name, customerId: o.customerId,
                   refType: o.refType || key, refId: o.refId || null, ...(o.media ? { media: o.media } : {}) };
    // 📨 V20.6: ليها ورقة ← رسالة ولا PDF حسب اختيار العميل، وإلا الأساسى من الإعدادات
    if (o.doc) { opts.doc = SendKit.seal(o.doc, o.customerId || o.personId); opts.format = SendKit.format(o.doc, o.customerId || o.personId); }

    const bridge = (typeof UI !== 'undefined' && UI.waBridgeReady) ? UI.waBridgeReady() : false;
    // 🔒 حساب محجوب عن الموظف: الرسالة فيها الرصيد ← مانفتحلوش المعاينة
    const pvc = o.customerId && typeof Privacy !== 'undefined' ? Privacy.byId(o.customerId) : null;
    if (pvc && !Privacy.canSeeBalance(pvc)) {
      if (mode === 'auto' && bridge && o.phone && UI.isValidPhone(UI.normalizePhone(o.phone))) return UI.waSend(o.phone, o.text, Object.assign({}, opts, { skipPreview: true })) ? 'sent' : 'skipped';
      if (!o.background) UI.toast('🔒 الرسالة دى فيها حساب محجوب — هتتبعت لما الواتساب يتربط أو من المدير', 'info');
      return o.background ? 'task' : 'skipped';
    }
    if (mode === 'auto' && bridge && o.phone && UI.isValidPhone(UI.normalizePhone(o.phone))) {
      const ok = UI.waSend(o.phone, o.text, Object.assign({}, opts, { skipPreview: true }));
      return ok ? 'sent' : 'skipped';
    }
    // تذكير فى الخلفية ومفيش جسر (أو "من عندى") ← مهمة فى لوحة التحكم
    if (o.background) return 'task';
    if (!o.phone && (WaEvents.ev(key) || {}).to === 'customer' && !o.allowNoPhone) return 'skipped';
    if (typeof MsgPreview !== 'undefined') {
      MsgPreview.open({ phone: o.phone || '', body: o.text, name: o.name || '', opts });
      return 'preview';
    }
    UI.waSend(o.phone, o.text, opts);
    return 'preview';
  },

  /* ============================================================
     🎬 fire — الشاشات بتنادى دى بعد العملية، وهى تبنى الرسالة
     ============================================================ */
  fire: (key, ctx) => {
    ctx = ctx || {};
    try {
      const S = Core.get();
      if (key === 'saleInvoice' && ctx.invoice) {
        const inv = ctx.invoice;
        const c = (S.customers || []).find(x => x.id === inv.customerId);
        if (!c) return 'skipped';            // العميل النقدى مالوش رقم
        // 🧾 V19.8: كلام أو PDF حسب الإعداد — مكان واحد (InvoiceSend)
        if (typeof InvoiceSend !== 'undefined') { InvoiceSend.auto(inv); return 'pending'; }
        const text = (typeof InvoiceTemplate !== 'undefined') ? InvoiceTemplate.render(inv) : '';
        return WaEvents.send(key, { phone: c.phone, text, name: c.name, customerId: c.id, refType: 'invoice', refId: inv.id });
      }
      if (key === 'returnReceipt' && ctx.ret) {
        const r = ctx.ret;
        const c = (S.customers || []).find(x => x.id === r.customerId);
        if (!c) return 'skipped';
        return WaEvents.send(key, { phone: c.phone, text: ReturnTemplate.render(r), name: c.name, customerId: c.id, refType: 'return', refId: r.id, doc: { kind: 'return', id: r.id } });
      }
      if (key === 'welcome' && ctx.customer) {
        const c = ctx.customer;
        return WaEvents.send(key, { phone: c.phone, text: WaEvents.tpl('welcome', { name: c.name }, c), name: c.name, customerId: c.id });
      }
      if (key === 'layawayCreated' && ctx.layaway) {
        const l = ctx.layaway;
        const c = (S.customers || []).find(x => x.id === l.customerId);
        if (!c) return 'skipped';
        return WaEvents.send(key, { phone: c.phone, name: c.name, customerId: c.id, refType: 'layaway', refId: l.id, doc: { kind: 'layaway', id: l.id },
          text: WaEvents.tpl('layawayCreated', Object.assign({ name: c.name }, WaEvents.layawayVars(l)), c) });
      }
      if ((key === 'layawayWaiting' || key === 'layawayArrived') && ctx.layaway) {
        const l = ctx.layaway;
        const c = (S.customers || []).find(x => x.id === l.customerId);
        if (!c) return 'skipped';
        return WaEvents.send(key, { phone: c.phone, name: c.name, customerId: c.id, refType: 'layaway', refId: l.id, background: !!ctx.background,
          ...(key === 'layawayWaiting' ? { doc: { kind: 'layaway', id: l.id } } : {}),   // «الصنف وصل» كلام بس
          text: WaEvents.tpl(key, Object.assign({ name: c.name }, WaEvents.layawayVars(l)), c) });
      }
      if (key === 'exchangeReceipt' && ctx.exchange) {
        const x = ctx.exchange;
        const c = (S.customers || []).find(y => y.id === x.customerId);
        if (!c) return 'skipped';
        return WaEvents.send(key, { phone: c.phone, name: c.name, customerId: c.id, refType: 'exchange', refId: x.id, text: Exchange.text(x), doc: { kind: 'exchange', id: x.id } });
      }
      if (key === 'purchaseInvoice' && ctx.supply && ctx.supplier) {
        return WaEvents.send(key, { phone: ctx.supplier.phone, name: ctx.supplier.name, refType: 'supply', refId: ctx.supply.id, personId: ctx.supplier.id, doc: { kind: 'purchase', id: ctx.supply.id },
          text: WaEvents.purchaseText(ctx.supply, ctx.supplier) });
      }
      if (key === 'supplierPayment' && ctx.supplier) {
        const method = ctx.method === 'external' ? 'دفع خارجى' : PayMethods.shortName(ctx.method || 'cash');
        return WaEvents.send(key, { phone: ctx.supplier.phone, name: ctx.supplier.name, refType: 'supplierPayment', personId: ctx.supplier.id,
          doc: { kind: 'supplierPay', id: ctx.supplier.id, amount: ctx.amount || 0, methodText: method, date: new Date().toISOString(), after: Balances.of(ctx.supplier.id) },
          text: WaEvents.tpl('supplierPayment', { name: ctx.supplier.name, amount: Explain.money(ctx.amount || 0), method }) });
      }
    } catch (e) { console.warn('[WaEvents]', key, e); }
    return 'skipped';
  },

  /* 📌 أرقام الحجز (الرسالة والورقة PDF) */
  layawayVars: (l) => ({ item: l.productName, qty: Explain.qty(l.qty), price: Explain.money(l.unitPrice * l.qty), deposit: Explain.money(l.deposit || 0),
    remaining: Explain.money(Math.max(0, l.unitPrice * l.qty - (l.deposit || 0))) }),

  /* القالب من الإعدادات + المتغيّرات */
  tpl: (key, vars, customer) => {
    const S = Core.get();
    const t = ((S.settings.messages || {})[key]) || WaEvents.DEFAULTS[key] || '';
    return UI.fillTemplate(t, vars || {}, customer ? { customerId: customer.id, name: customer.name } : {});
  },

  /* فاتورة الشراء للمورد — مفسّرة */
  purchaseText: (sup, supplier) => {
    const S = Core.get();
    const E = Explain;
    let bal = 0;
    try { bal = SuppliersLedger.calculateBalance(supplier.id); } catch (_) {}
    return [
      `📦 *فاتورة شراء رقم ${sup.id}*`,
      `🏛️ *${S.settings.showroomName || ''}*`,
      `🚚 المورد: *${supplier.name}*`,
      `📅 ${E.dateTime(sup.date)}`,
      E.SEP,
      '📋 *استلمنا منك:*', '',
      E.items(sup.items || [], 'buyPrice'),
      E.SEP,
      '🧮 *حساب الفاتورة:*',
      `     إجمالى الفاتورة: *${E.money(sup.total)}*`,
      sup.paid > 0 ? `     دفعنالك: *${E.money(sup.paid)}*` : '     دفعنالك: *ولا حاجة — الفاتورة كلها آجل*',
      sup.remaining > 0.01 ? `     الباقى آجل: *${E.money(sup.remaining)}*` : '     ✔️ *الفاتورة متسدّدة بالكامل*',
      E.SEP,
      bal > 0.01 ? `📌 *إجمالى المستحق لك عندنا: ${E.money(bal)}*` : bal < -0.01 ? `📌 *عليك لينا: ${E.money(-bal)}*` : '✔️ *الحساب بينا متعادل*'
    ].join('\n');
  },

  /* القوالب الجاهزة للأحداث الجديدة (بتتنسخ للإعدادات أول مرة) */
  DEFAULTS: {
    dueSoon:
`أهلاً أ. {name} 🌹
تذكير لطيف بس 💛

بكرة *{dueDate}* ميعاد سداد الآجل بتاع فاتورة رقم {invoiceId}
💰 المبلغ: *{amount}*

لو سدّدت خلاص تجاهل الرسالة دى 🙏`,
    dueToday:
`أهلاً أ. {name} 🌹

النهارده *{dueDate}* ميعاد سداد الآجل بتاع فاتورة رقم {invoiceId}
💰 المبلغ المطلوب: *{amount}*
📌 إجمالى حسابك معانا: *{balance}*

نورتنا 💛`,
    dueLate:
`أهلاً أ. {name} 🌹

بنفكّر حضرتك إن ميعاد سداد فاتورة رقم {invoiceId} كان *{dueDate}* (من {daysLate} يوم)
💰 المبلغ المطلوب: *{amount}*
📌 إجمالى حسابك معانا: *{balance}*

لو فى أى ظرف كلّمنا ونتفق 🙏`,
    welcome:
`أهلاً وسهلاً أ. {name} 🌹
نورتنا فى *{showroom}* 💛
أى حاجة تحتاجها كلّمنا على الرقم ده فى أى وقت.`,
    layawayCreated:
`أهلاً أ. {name} 🌹
✅ اتحجزلك: *{item}* (الكمية {qty})

🔖 الثمن: *{price}*
💰 العربون اللى دفعته: *{deposit}*
💵 الباقى عند الاستلام: *{remaining}*

نورتنا 💛`,
    layawayWaiting:
`أهلاً أ. {name} 🌹
✅ سجّلنا طلبك: *{item}* (الكمية {qty})

الصنف مش موجود دلوقتى — *أول ما يوصل هنبعتلك على طول* 📦
🔖 الثمن: *{price}*
💰 العربون: *{deposit}*

نورتنا 💛`,
    layawayArrived:
`أهلاً أ. {name} 🌹
📦 *{item}* اللى حجزته وصل! (الكمية {qty})

محجوزلك عندنا — تقدر تيجى تستلمه فى أى وقت
💵 الباقى عند الاستلام: *{remaining}*

مستنيينك 💛`,
    supplierPayment:
`أهلاً أ. {name} 🌹
✅ حوّلنالك/دفعنالك: *{amount}* ({method})

شكراً لتعاونك 💼`
  },

  /* الإعدادات بتشوف القوالب دى زى أى قالب تانى */
  ensureTemplates: () => {
    const S = Core.get();
    if (!S.settings.messages) S.settings.messages = {};
    let changed = false;
    Object.entries(WaEvents.DEFAULTS).forEach(([k, v]) => { if (!S.settings.messages[k]) { S.settings.messages[k] = v; changed = true; } });
    if (changed) Core.save();
  }
};

if (typeof window !== 'undefined') window.WaEvents = WaEvents;
