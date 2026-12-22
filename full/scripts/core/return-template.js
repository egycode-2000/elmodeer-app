/* ============================================================
   return-template.js — إيصال المرتجع
   ============================================================
   العميل بيستقبل فاتورة البيع بشكل معيّن، فلما يجيله المرتجع
   بشكل تانى بيحس إن ده مستند مختلف من مكان مختلف. الاتساق مش
   شكليات — هو اللى بيخلّى المستند يبان رسمى.

   فالإيصال ده بيتبع نفس ترتيب فاتورة البيع بالحرف:
   الأصناف بأسعارها ← الإجمالى ← الطريقة ← رصيد الحساب.
   والفرق الوحيد إن الأرقام بترجع للعميل مش منه.

   ⚠️ الترويسة والتوقيع مش هنا — Brand بيحطهم على كل رسالة.
   ============================================================ */
'use strict';

const ReturnTemplate = {

  VARS: [
    ['{returnId}',    'رقم المرتجع'],
    ['{invoiceId}',   'رقم الفاتورة الأصلية'],
    ['{customer}',    'اسم العميل'],
    ['{items}',       'الأصناف المرتجعة بأسعارها'],
    ['{total}',       'إجمالي المرتجع'],
    ['{method}',      'طريقة رد القيمة'],
    ['{reason}',      'سبب الإرجاع'],
    ['{balanceLine}', 'سطر رصيد الحساب بعد المرتجع'],
    ['{date}',        'تاريخ المرتجع'],
    ['{itemsExplained}', 'الأصناف المرتجعة مفسّرة'],
    ['{methodLine}',     'اتخصم من حسابك / رجعتلك فلوسك'],
    ['{accountSection}', 'حسابك معانا بعد المرتجع'],
    ['{dateLong}',       'اليوم والتاريخ والساعة'],
    ['{totalMoney}',     'إجمالى المرتجع بالجنيه']
  ],

  /* V9: نفس أسلوب الفاتورة المفسّرة */
  DEFAULT: `↩️ *إيصال مرتجع رقم {returnId}*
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

  OLD_DEFAULT: `↩️ *إيصال مرتجع رقم {returnId}*
📅 {date}

👤 العميل: *{customer}*
━━━━━━━━━━━━━━━
{items}
━━━━━━━━━━━━━━━
📊 إجمالي المرتجع: *{total}*
🔄 طريقة الرد: *{method}*
{reasonLine}{balanceLine}

تم استلام المرتجع وتسوية الحساب ✔️`,


  get: () => {
    const S = Core.get();
    const t = (S.settings.returnTemplate || '').trim();
    if (!t || t === ReturnTemplate.OLD_DEFAULT.trim()) return ReturnTemplate.DEFAULT;
    return S.settings.returnTemplate;
  },
  set: (text) => { Core.get().settings.returnTemplate = String(text || ''); Core.save(); },
  reset: () => { Core.get().settings.returnTemplate = ReturnTemplate.DEFAULT; Core.save(); },

  /* ============================================================
     🧮 buildVars — نفس منطق فاتورة البيع بالظبط
     ============================================================ */
  buildVars: (r) => {
    const S = Core.get();
    const cust = (S.customers || []).find(c => c.id === r.customerId);

    /* 📋 الأصناف بنفس تنسيق الفاتورة: سطر للاسم وسطر للحساب.
       بندعم شكل الأصناف القديم والجديد لأن المرتجعات القديمة
       كانت بتتخزن بمفاتيح مختلفة. */
    const list = (r.items && r.items.length)
      ? r.items
      : (r.productName ? [{ name: r.productName, qty: r.qty || 1, sellPrice: r.amount || 0 }] : []);

    const items = list.map(it => {
      const q = parseFloat(it.qty) || 0;
      const price = parseFloat(it.returnPrice != null ? it.returnPrice : it.sellPrice) || 0;
      const line = Math.round(q * price * 100) / 100;
      const qtyTxt = (typeof UI.qty === 'function') ? UI.qty(q) : String(q);
      return `▪️ ${it.name}\n   ${qtyTxt} × ${UI.cur(price)} = *${UI.cur(line)}*`;
    }).join('\n');

    // 🔄 طريقة الرد بنفس تسمية الشاشة
    let method;
    if (r.mode === 'debt') {
      method = 'خصم من حساب حضرتك';
    } else if (r.refundMethod === 'external') {
      method = 'استرداد — دفع خارجي';
    } else if (typeof PayMethods !== 'undefined') {
      method = 'استرداد — ' + PayMethods.shortName(r.refundMethod || 'cash');
    } else {
      method = 'استرداد نقدي';
    }

    /* 🔗 رصيد الحساب من الكشف الموحّد — نفس مصدر الفاتورة، عشان
       الرقمين اللى بيوصلوا العميل مايتعارضوش مع بعض. */
    let balanceLine = '';
    if (cust && typeof ContactLedger !== 'undefined') {
      const bal = ContactLedger.calculateBalance(cust.id);
      if (bal > 0.01) balanceLine = `\n📌 *المتبقي على حضرتك: ${UI.cur(bal)}*`;
      else if (bal < -0.01) balanceLine = `\n🟢 *لحضرتك عندنا: ${UI.cur(Math.abs(bal))}*`;
      else balanceLine = '\n✔️ *الحساب متعادل*';
    }

    /* ---------- V9: الأجزاء المفسّرة ---------- */
    const E = (typeof Explain !== 'undefined') ? Explain : null;
    let itemsExplained = '', accountSection = '', methodLine = '', totalMoney = UI.cur(r.amount || 0);
    if (E) {
      itemsExplained = E.items(list.map(it => Object.assign({}, it, { sellPrice: it.returnPrice != null ? it.returnPrice : it.sellPrice })));
      totalMoney = E.money(r.amount || 0);
      methodLine = r.mode === 'debt' ? `اتخصم من حسابك: *${E.money(r.amount || 0)}*`
        : (r.refundMethod === 'external' ? `رجعتلك فلوسك: *${E.money(r.amount || 0)}* (برّه الخزنة)`
          : `رجعتلك فلوسك: *${E.money(r.amount || 0)}* ${(typeof PayMethods !== 'undefined') ? PayMethods.shortName(r.refundMethod || 'cash') : 'كاش'}`);
      if (cust && typeof ContactLedger !== 'undefined') {
        const after = ContactLedger.calculateBalance(cust.id);
        const before = r.mode === 'debt' ? after + (r.amount || 0) : after;
        accountSection = '\n' + E.SEP + '\n' + E.accountSection(before, after, false);
      }
    }

    return {
      itemsExplained, accountSection, methodLine, totalMoney,
      dateLong:   E ? E.dateTime(r.date) : UI.dateTime(r.date),
      showroom:   S.settings.showroomName || '',
      returnId:   String(r.id),
      invoiceId:  r.invoiceId ? String(r.invoiceId) : '—',
      customer:   r.customerName || (cust ? cust.name : 'عميل نقدي'),
      items:      items || '—',
      total:      UI.cur(r.amount || 0),
      method:     method,
      reason:     r.reason || '',
      reasonLine: r.reason ? `     📝 السبب: ${r.reason}` : '',
      balanceLine: balanceLine,
      date:       UI.dateTime(r.date)
    };
  },

  /* 🔤 التبديل — من خلال محرّك المتغيّرات الموحّد لو موجود، فأى
     متغيّر عام ({showroomPhone}، {day}…) يشتغل فى القالب ده كمان */
  _fill: (text, vars, ctx) => {
    if (typeof MsgVars !== 'undefined' && MsgVars.fill) return MsgVars.fill(text, vars, ctx);
    Object.keys(vars).forEach(k => { text = text.split('{' + k + '}').join(vars[k]); });
    return text;
  },

  render: (r, templateOverride) => {
    const vars = ReturnTemplate.buildVars(r);
    let text = templateOverride || ReturnTemplate.get();
    text = ReturnTemplate._fill(text, vars, { customerId: r.customerId, name: vars.customer });
    return text.replace(/\n{3,}/g, '\n\n').trim();
  },

  /* ---------- معاينة للإعدادات ---------- */
  preview: (templateOverride) => {
    const sample = {
      id: 29,
      invoiceId: 54,
      customerId: -999,
      customerName: 'محمود ناصف',
      items: [{ name: 'شمعدان', qty: 1, sellPrice: 450, returnPrice: 450 }],
      amount: 450,
      mode: 'cash',
      refundMethod: 'cash',
      reason: 'المقاس مش مظبوط',
      date: new Date().toISOString()
    };
    const vars = ReturnTemplate.buildVars(sample);
    vars.balanceLine = '\n✔️ *الحساب متعادل*';
    let text = templateOverride || ReturnTemplate.get();
    text = ReturnTemplate._fill(text, vars, { name: vars.customer });
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    if (typeof Brand !== 'undefined' && Brand.wrap) {
      text = Brand.compose ? Brand.compose(text, { name: vars.customer }) : Brand.wrap(text).split(Brand.MARK).join('');
    }
    return text;
  }
};

if (typeof window !== 'undefined') window.ReturnTemplate = ReturnTemplate;
