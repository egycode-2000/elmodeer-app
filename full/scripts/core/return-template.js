/* ============================================================
   return-template.js — رسالة المرتجع
   ============================================================
   العميل بيستقبل فاتورة البيع بشكل معيّن، فلما يجيله المرتجع
   بشكل تانى بيحس إن ده مستند مختلف من مكان مختلف.
   فالإيصال بيتبع نفس ترتيب فاتورة البيع:
   الأصناف بأسعارها ← الإجمالى ← الطريقة ← حساب العميل.

   📌 V20.5: كل زراير المرتجع بتقرا من هنا (SalesModule.waReturn)،
   والحساب بتاع ساعة المرتجع مش بتاع النهارده (ContactLedger.around)
   ← docs/accounts/return-message.md

   ⚠️ الترويسة والتوقيع مش هنا — Brand بيحطهم على كل رسالة.
   خانة مالهاش قيمة = null ← MsgVars بيشيل السطر كله.
   ============================================================ */
'use strict';

const ReturnTemplate = {

  /* الخانات اللى بتظهر زراير فى الإعدادات */
  GROUPS: [
    { title: '↩️ المرتجع', color: '#128C7E', vars: [
      ['{returnId}', 'رقم المرتجع'], ['{dateLong}', 'يوم وساعة المرتجع'], ['{itemsExplained}', 'الأصناف مفسّرة'], ['{items}', 'الأصناف مختصرة'],
      ['{totalMoney}', 'قيمة المرتجع'], ['{methodLine}', 'اتخصم من حسابك أو رجعتلك فلوسك'], ['{reasonLine}', 'سطر السبب']] },
    { title: '🧾 الفاتورة الأصلية', color: '#b45309', vars: [
      ['{invoiceLine}', 'سطر رقم الفاتورة'], ['{invoiceDate}', 'تاريخ الفاتورة'], ['{invoiceRemaining}', 'الباقى من الفاتورة بعد المرتجع']] },
    { title: '📒 حساب العميل', color: '#2563EB', vars: [
      ['{customer}', 'اسم العميل'], ['{accountSection}', 'حسابك قبل وبعد المرتجع'], ['{balanceBefore}', 'الحساب قبل المرتجع'], ['{balanceAfter}', 'الحساب بعد المرتجع']] },
    { title: '🏛️ المعرض', color: '#7c3aed', vars: [
      ['{showroom}', 'اسم المعرض'], ['{showroomPhone}', 'رقم المعرض'], ['{address}', 'عنوان المعرض']] }
  ],
  /* خانات أقدم — لسه شغالة فى أى قالب مكتوب بيها */
  OLD_VARS: [
    ['{invoiceId}', 'رقم الفاتورة الأصلية'], ['{total}', 'إجمالي المرتجع'], ['{method}', 'طريقة رد القيمة'],
    ['{reason}', 'سبب الإرجاع'], ['{balanceLine}', 'سطر الحساب بعد المرتجع'], ['{date}', 'تاريخ المرتجع']
  ],
  get VARS() { return ReturnTemplate.GROUPS.flatMap(g => g.vars).concat(ReturnTemplate.OLD_VARS); },

  DEFAULT: `↩️ *إيصال مرتجع رقم {returnId}*
🏛️ *{showroom}*
👤 العميل: *{customer}*
📅 {dateLong}
{invoiceLine}
━━━━━━━━━━━━━━━
📦 *اللى رجّعته:*

{itemsExplained}
━━━━━━━━━━━━━━━
🧮 *حساب المرتجع:*
     إجمالى المرتجع: *{totalMoney}*
     {methodLine}
{reasonLine}{accountSection}`,

  /* أشكال افتراضية قديمة — اللى ماعدّلش فيها بياخد الجديد لوحده، واللى عدّل كلامه بيفضل */
  OLD_DEFAULTS: [
    `↩️ *إيصال مرتجع رقم {returnId}*
🏛️ *{showroom}*
👤 العميل: *{customer}*
📅 {dateLong}
🧾 من فاتورة رقم: {invoiceId}
━━━━━━━━━━━━━━━
📦 *اللى رجّعته:*

{itemsExplained}
━━━━━━━━━━━━━━━
🧮 *حساب المرتجع:*
     إجمالى المرتجع: *{totalMoney}*
     {methodLine}
{reasonLine}{accountSection}`,
    `↩️ *إيصال مرتجع رقم {returnId}*
📅 {date}

👤 العميل: *{customer}*
━━━━━━━━━━━━━━━
{items}
━━━━━━━━━━━━━━━
📊 إجمالي المرتجع: *{total}*
🔄 طريقة الرد: *{method}*
{reasonLine}{balanceLine}

تم استلام المرتجع وتسوية الحساب ✔️`
  ],

  get: () => {
    const t = (Core.get().settings.returnTemplate || '').trim();
    if (!t || ReturnTemplate.OLD_DEFAULTS.some(o => o.trim() === t)) return ReturnTemplate.DEFAULT;
    return Core.get().settings.returnTemplate;
  },
  set: (text) => { const t = String(text || ''); Core.get().settings.returnTemplate = t.trim() === ReturnTemplate.DEFAULT.trim() ? '' : t; Core.save(); },
  reset: () => ReturnTemplate.set(''),

  /* 📌 حساب العميل ساعة المرتجع {before, after, today} — null لو عميل نقدى */
  balances: (r) => {
    const c = r.customerId ? (Core.get().customers || []).find(x => x.id === r.customerId) : null;
    if (!c) return null;
    const b = ContactLedger.around(c.id, e => e.type === 'saleReturn' && e.refType === 'return' && e.refId === r.id, r.date);
    return { before: b.before, after: b.after, today: ContactLedger.calculateBalance(c.id) };
  },

  /* 📦 سطور المرتجع بسعر الترجيع (الرسالة والورقة) — المرتجعات القديمة كانت بتتخزن بمفاتيح مختلفة */
  lines: (r) => ((r.items && r.items.length) ? r.items
    : (r.productName ? [{ name: r.productName, qty: r.qty || 1, sellPrice: r.amount || 0 }] : []))
    .map(it => Object.assign({}, it, { sellPrice: parseFloat(it.returnPrice != null ? it.returnPrice : it.sellPrice) || 0 })),

  /* الباقى من الفاتورة بعد المرتجع: المتسجّل ساعتها، ولو مرتجع قديم ومفيش حركة بعده فهو الرقم الحالى */
  _invoiceLeft: (r, b) => {
    if (!r.invoiceId) return null;
    if (r.invoiceLeft != null) return r.invoiceLeft;
    return b && Math.abs(b.today - b.after) < 0.01 ? InvoiceBook.remaining(r.invoiceId) : null;
  },

  /* ============================================================
     🧮 buildVars — o: { balances, invoice, hideBalance }
     (balances و invoice للمعاينة بس، ببيانات تجريبية)
     ============================================================ */
  buildVars: (r, o) => {
    o = o || {};
    const S = Core.get(), E = Explain;
    const cust = (S.customers || []).find(c => c.id === r.customerId);
    const b = o.hideBalance ? null : o.balances !== undefined ? o.balances : ReturnTemplate.balances(r);
    const inv = o.invoice || (r.invoiceId ? (S.invoices || []).find(v => v.id === r.invoiceId) : null);
    const left = o.invoice ? o.invoice.left : ReturnTemplate._invoiceLeft(r, b);
    const amount = r.amount || 0;

    const list = ReturnTemplate.lines(r);
    const items = Bundles.view(list).map(it => {
      const q = parseFloat(it.qty) || 0;
      return `▪️ ${Bundles.label(it)}\n   ${UI.qty(q)} × ${UI.cur(it.sellPrice)} = *${UI.cur(Math.round(q * it.sellPrice * 100) / 100)}*`;
    }).join('\n');

    const way = r.mode === 'debt' ? 'debt' : r.mode === 'exchange' ? 'exchange' : r.refundMethod === 'external' ? 'external' : 'cash';
    const by = PayMethods.shortName(r.refundMethod || 'cash');
    const method = { debt: 'خصم من حساب حضرتك', exchange: 'تبديل ببضاعة تانية', external: 'استرداد — دفع خارجي', cash: 'استرداد — ' + by }[way];
    const methodLine = { debt: `اتخصم من حسابك: *${E.money(amount)}*`, exchange: 'اتبدّلت ببضاعة تانية',
      external: `رجعتلك فلوسك: *${E.money(amount)}* (برّه الخزنة)`, cash: `رجعتلك فلوسك: *${E.money(amount)}* ${by}` }[way];

    let balanceLine = null;
    if (b) {
      balanceLine = b.after > 0.01 ? `\n📌 *المتبقي على حضرتك: ${UI.cur(b.after)}*`
        : b.after < -0.01 ? `\n🟢 *لحضرتك عندنا: ${UI.cur(Math.abs(b.after))}*` : '\n✔️ *الحساب خالص*';
      const t = E.todayLine(b); if (t) balanceLine += '\n' + t.trim();
    }

    return {
      returnId: String(r.id),
      dateLong: E.dateTime(r.date),
      date: UI.dateTime(r.date),
      itemsExplained: E.items(list),
      items: items || '—',
      totalMoney: E.money(amount),
      total: UI.cur(amount),
      method, methodLine,
      reason: r.reason || null,
      reasonLine: r.reason ? `     📝 السبب: ${r.reason}` : null,
      invoiceId: r.invoiceId ? String(r.invoiceId) : null,
      invoiceLine: r.invoiceId ? `🧾 من فاتورة رقم: ${r.invoiceId}` : null,
      invoiceDate: inv ? E.date(inv.date) : null,
      invoiceRemaining: left == null || o.hideBalance ? null : E.money(left),
      showroom: S.settings.showroomName || '',
      customer: r.customerName || (cust ? cust.name : 'عميل نقدي'),
      balanceBefore: b ? E.balanceNow(b.before) : null,
      balanceAfter: b ? E.balanceNow(b.after) : null,
      balanceLine,
      accountSection: b ? '\n' + E.SEP + '\n' + E.eventAccount(b, 'المرتجع') : null,
      // 🔒 الموظف اللى مايشوفش الحساب: خانات الرصيد العامة كمان بتفضى
      ...(o.hideBalance ? { balance: '', balanceStatus: '' } : {})
    };
  },

  /* 🔤 التبديل من محرّك الخانات الموحّد — أى خانة عامة بتشتغل هنا كمان */
  render: (r, templateOverride, o) => {
    const vars = ReturnTemplate.buildVars(r, o);
    return MsgVars.fill(templateOverride || ReturnTemplate.get(), vars, { customerId: r.customerId, name: vars.customer });
  },

  /* ---------- معاينة للإعدادات ---------- */
  SAMPLES: {
    debt:   { label: 'خصم من الحساب', r: { customerName: 'محمود ناصف', mode: 'debt', reason: 'المقاس مش مظبوط', invoiceId: 54 }, b: { before: 1500, after: 1050, today: 1050 } },
    cash:   { label: 'رد فلوس',       r: { customerName: 'محمود ناصف', mode: 'cash', refundMethod: 'cash', reason: 'المقاس مش مظبوط', invoiceId: 54 }, b: { before: 0, after: 0, today: 0 } },
    walkin: { label: 'عميل نقدى',     r: { customerName: '', mode: 'cash', refundMethod: 'cash', reason: '', invoiceId: null }, b: null }
  },
  preview: (templateOverride, kind) => {
    const s = ReturnTemplate.SAMPLES[kind] || ReturnTemplate.SAMPLES.debt;
    const r = Object.assign({ id: 29, customerId: -999, items: [{ name: 'شمعدان', qty: 1, sellPrice: 450, unit: 'قطعة' }], amount: 450, date: new Date().toISOString() }, s.r);
    const text = ReturnTemplate.render(r, templateOverride, { balances: s.b, invoice: s.r.invoiceId ? { date: new Date(Date.now() - 3 * 864e5).toISOString(), left: kind === 'cash' ? 0 : 1050 } : null });
    return (typeof Brand !== 'undefined' && Brand.compose) ? Brand.compose(text, { name: r.customerName }) : text;
  }
};

if (typeof window !== 'undefined') window.ReturnTemplate = ReturnTemplate;
