/* ============================================================
   exchange-template.js — 🔄 رسالة التبديل (V20.5)
   ============================================================
   العميل رجّع حاجة وخد حاجة تانية: إيصال واحد فيه اللى رجع واللى
   خده والفرق راح فين. كان كلام ثابت — بقى يتعدّل من الإعدادات
   (الرسايل ← شكل رسالة المرتجع والتبديل ← «تبديل»).
   الحساب بتاع ساعة التبديل، زى رسالة المرتجع بالظبط.
   ============================================================ */
'use strict';

const ExchangeTemplate = {

  GROUPS: [
    { title: '🔄 التبديل', color: '#128C7E', vars: [
      ['{exchangeId}', 'رقم التبديل'], ['{dateLong}', 'يوم وساعة التبديل'], ['{backItems}', 'اللى رجّعه'], ['{backTotal}', 'قيمة اللى رجّعه'],
      ['{outItems}', 'اللى خده'], ['{outTotal}', 'قيمة اللى خده'], ['{diffLine}', 'سطر الفرق']] },
    { title: '🧾 الفاتورة الأصلية', color: '#b45309', vars: [['{invoiceLine}', 'سطر رقم الفاتورة']] },
    { title: '📒 حساب العميل', color: '#2563EB', vars: [
      ['{customer}', 'اسم العميل'], ['{accountLine}', 'سطر الحساب بعد التبديل'], ['{accountSection}', 'حسابك قبل وبعد التبديل'],
      ['{balanceBefore}', 'الحساب قبل التبديل'], ['{balanceAfter}', 'الحساب بعد التبديل']] },
    { title: '🏛️ المعرض', color: '#7c3aed', vars: [
      ['{showroom}', 'اسم المعرض'], ['{showroomPhone}', 'رقم المعرض'], ['{address}', 'عنوان المعرض']] }
  ],
  get VARS() { return ExchangeTemplate.GROUPS.flatMap(g => g.vars); },

  DEFAULT: `🔄 *إيصال تبديل رقم {exchangeId}*
🏛️ *{showroom}*
👤 العميل: *{customer}*
📅 {dateLong}
━━━━━━━━━━━━━━━
↩️ *اللى رجّعته:*
{backItems}
   قيمته: *{backTotal}*

🛍️ *اللى خدته بداله:*
{outItems}
   قيمته: *{outTotal}*
━━━━━━━━━━━━━━━
{diffLine}
{accountLine}

نورتنا 💛`,

  get: () => { const t = Core.get().settings.exchangeTemplate || ''; return t.trim() ? t : ExchangeTemplate.DEFAULT; },
  set: (text) => { const t = String(text || ''); Core.get().settings.exchangeTemplate = t.trim() === ExchangeTemplate.DEFAULT.trim() ? '' : t; Core.save(); },
  reset: () => ExchangeTemplate.set(''),

  /* 📌 كل سطور التبديل فى الكشف (الراجع • الجديد • الفرق) اتسجّلت بنفس الوقت بالظبط */
  balances: (x) => {
    const c = x.customerId ? (Core.get().customers || []).find(y => y.id === x.customerId) : null;
    if (!c) return null;
    const b = ContactLedger.around(c.id, e => e.date === x.date
      && ((e.refType === 'return' && e.refId === x.returnId) || (e.refType === 'invoice' && e.refId === x.invoiceId)), x.date);
    return { before: b.before, after: b.after, today: ContactLedger.calculateBalance(c.id) };
  },

  buildVars: (x, o) => {
    o = o || {};
    const S = Core.get(), E = Explain;
    const b = o.hideBalance ? null : o.balances !== undefined ? o.balances : ExchangeTemplate.balances(x);
    const lines = (arr) => Bundles.view(arr).map((i, n) => `${E.NUMS[n] || '•'} ${Bundles.label(i)} — ${E.qty(i.qty)} ${E.unitOf(i)} × ${E.money(i.sellPrice)} = *${E.money(i.qty * i.sellPrice)}*`).join('\n');
    const diffLine = x.diff > 0.01
      ? (x.cashIn ? `💵 دفعت الفرق: *${E.money(x.cashIn)}*${x.method ? ` ${PayMethods.shortName(x.method)}` : ''}` : `📒 الفرق اتضاف على حسابك: *${E.money(x.diff)}*`)
      : x.diff < -0.01
        ? (x.refund ? `💵 رجّعنالك الفرق: *${E.money(x.refund)}*` : `📒 الفرق اتحط لك فى حسابك: *${E.money(-x.diff)}*`)
        : '✔️ تبديل رأس برأس، مفيش فرق';
    let accountLine = null;
    if (b) {
      accountLine = '\n' + (b.after > 0.01 ? `📌 المتبقى عليك بعد التبديل: *${E.money(b.after)}*` : b.after < -0.01 ? `🟢 لك عندنا بعد التبديل: *${E.money(-b.after)}*` : '✔️ حسابك خالص');
      const t = E.todayLine(b); if (t) accountLine += '\n' + t.trim();
    }
    return {
      exchangeId: String(x.id), dateLong: E.dateTime(x.date), showroom: S.settings.showroomName || '', customer: x.customerName || 'عميل نقدى',
      backItems: lines(x.back), backTotal: E.money(x.returned), outItems: lines(x.out), outTotal: E.money(x.taken), diffLine,
      invoiceLine: x.fromInvoice ? `🧾 من فاتورة رقم: ${x.fromInvoice}` : null,
      balanceBefore: b ? E.balanceNow(b.before) : null, balanceAfter: b ? E.balanceNow(b.after) : null,
      accountLine, accountSection: b ? E.eventAccount(b, 'التبديل') : null,
      ...(o.hideBalance ? { balance: '', balanceStatus: '' } : {})
    };
  },

  render: (x, templateOverride, o) => {
    const vars = ExchangeTemplate.buildVars(x, o);
    return MsgVars.fill(templateOverride || ExchangeTemplate.get(), vars, { customerId: x.customerId, name: vars.customer });
  },

  preview: (templateOverride) => {
    const x = { id: 7, customerId: -999, customerName: 'محمود ناصف', fromInvoice: 54, returned: 450, taken: 600, diff: 150, cashIn: 150, refund: 0, method: 'cash', date: new Date().toISOString(),
      back: [{ name: 'شمعدان', qty: 1, unit: 'قطعة', sellPrice: 450 }], out: [{ name: 'أباجورة', qty: 1, unit: 'قطعة', sellPrice: 600 }] };
    const text = ExchangeTemplate.render(x, templateOverride, { balances: { before: 1500, after: 1500, today: 1500 } });
    return (typeof Brand !== 'undefined' && Brand.compose) ? Brand.compose(text, { name: x.customerName }) : text;
  }
};

if (typeof window !== 'undefined') window.ExchangeTemplate = ExchangeTemplate;
