/* ============================================================
   invoice-template.js — شكل الفاتورة اللى بتوصل للعميل
   ============================================================
   الفاتورة اللى بتتبعت واتساب مش نسخة من فاتورة الطباعة. دى
   رسالة نصية بيقراها العميل على موبايله، فمحتاجة ترتيب مختلف:
   الأهم فوق، والأرقام واضحة، والمديونية السابقة تبان صريحة عشان
   مايبقاش فيه لبس بعدين.

   القالب كله قابل للتعديل من الإعدادات بمتغيّرات {between braces}
   عشان صاحب المعرض يظبطه على مزاجه من غير ما يلمس كود.
   ============================================================ */
'use strict';

const InvoiceTemplate = {

  /* ---------- المتغيّرات المتاحة (بتظهر للمستخدم فى الإعدادات) ---------- */
  VARS: [
    ['{showroom}',    'اسم المعرض'],
    ['{invoiceId}',   'رقم الفاتورة'],
    ['{customer}',    'اسم العميل'],
    ['{items}',       'الأصناف بأسعارها (سطر لكل صنف)'],
    ['{total}',       'إجمالي الفاتورة'],
    ['{paid}',        'المدفوع'],
    ['{payMethods}',  'طرق الدفع المستخدمة'],
    ['{remaining}',   'باقي الفاتورة دي'],
    ['{accountBalance}', 'رصيد الحساب كله (متبقى عليه • له عندنا • خالص)'],
    ['{oldDebt}',     'المديونية السابقة'],
    ['{grandTotal}',  'الإجمالي شامل المديونية السابقة'],
    ['{balanceLine}', 'سطر الرصيد الكلي (بيظهر لو عليه مديونية)'],
    ['{date}',        'تاريخ الفاتورة'],
    ['{footer}',      'توقيع الشركة وبيانات التواصل'],
    ['{itemsExplained}', 'الأصناف مفسّرة (الكمية والسعر والثمن لكل صنف)'],
    ['{invoiceMath}',    'حساب الفاتورة (الإجمالى، دفعت، الباقى، ميعاد السداد)'],
    ['{accountSection}', 'حسابك معانا (كان عليك، اتضاف، المستحق دلوقتى)'],
    ['{dateLong}',       'اليوم والتاريخ والساعة'],
    ['{dueDate}',        'ميعاد سداد الآجل']
  ],

  /* ---------- توقيع EGYCODE الثابت ---------- */
  FOOTER: 'تم التطوير بواسطة شركة ايجى كود\nللتواصل: 01149401072',

  /* ---------- القالب الافتراضى ---------- */
  /* ⚠️ القالب ده مافيهوش ترويسة ولا توقيع — دول بيتحطوا تلقائياً
     من Brand على كل رسالة بتخرج، عشان يفضلوا موحّدين مهما اتعدّل
     القالب. ركّز هنا على محتوى الفاتورة بس. */
  /* V9: القالب "المنسّق المفسّر" — كل رقم جنبه بيقول هو إيه.
     "فاتورة بيع" أول سطر، وتحتها اسم المعرض (الترويسة العامة
     بتتشال تلقائياً لما القالب فيه اسم المعرض فوق). */
  DEFAULT: `🧾 *فاتورة بيع رقم {invoiceId}*
🏛️ *{showroom}*
👤 العميل: *{customer}*
📅 {dateLong}
━━━━━━━━━━━━━━━
🛒 *اللى اشتريته:*

{itemsExplained}
━━━━━━━━━━━━━━━
🧮 *حساب الفاتورة:*
{invoiceMath}
{accountSection}`,

  /* القالب القديم (V8) — لو صاحب المحل ماعدّلوش، بنحوّله للجديد لوحده */
  OLD_DEFAULT: `🧾 *فاتورة بيع رقم {invoiceId}*
📅 {date}

👤 العميل: *{customer}*
━━━━━━━━━━━━━━━
{items}
━━━━━━━━━━━━━━━
📊 إجمالي الفاتورة: *{total}*
✅ المدفوع: *{paid}*
💰 الباقي: *{remaining}*
{balanceLine}

شكراً لتعاملكم معنا 💛`,


  /* ---------- قراءة القالب الحالى ---------- */
  get: () => {
    const S = Core.get();
    const t = (S.settings.invoiceTemplate || '').trim();
    if (!t || t === InvoiceTemplate.OLD_DEFAULT.trim()) return InvoiceTemplate.DEFAULT;
    return S.settings.invoiceTemplate;
  },

  set: (text) => {
    const S = Core.get();
    S.settings.invoiceTemplate = String(text || '');
    Core.save();
  },

  reset: () => {
    const S = Core.get();
    S.settings.invoiceTemplate = InvoiceTemplate.DEFAULT;
    Core.save();
  },

  /* ============================================================
     🧮 buildVars — يحضّر كل القيم من الفاتورة والكشف
     ============================================================ */
  buildVars: (inv) => {
    const S = Core.get();
    const cust = (S.customers || []).find(c => c.id === inv.customerId);

    // 📋 الأصناف: كل صنف بكميته وسعره وإجماليه
    const items = Bundles.view(inv.items).map(it => {
      const q = parseFloat(it.qty) || 0;
      const price = parseFloat(it.sellPrice) || 0;
      const line = Math.round(q * price * 100) / 100;
      const qtyTxt = (typeof UI.qty === 'function') ? UI.qty(q) : String(q);
      return `▪️ ${Bundles.label(it)}\n   ${qtyTxt} × ${UI.cur(price)} = *${UI.cur(line)}*`;
    }).join('\n');

    const total = parseFloat(inv.total) || 0;
    const paid = parseFloat(inv.paid) || 0;
    const oldDebt = parseFloat(inv.oldDebt) || 0;
    /* 🐛 V19.9.2: «باقي الفاتورة دي» كان بيتحسب (الفاتورة + الدين القديم − المدفوع)
       يعني رصيد الحساب كله. دلوقتى باقى الفاتورة دى بس من المصدر الواحد
       (InvoiceBook.remaining)، ورصيد الحساب كله فى {accountBalance}. */
    const remaining = (inv.remainingNow != null) ? inv.remainingNow
      : (typeof InvoiceBook !== 'undefined' && InvoiceBook.remaining) ? InvoiceBook.remaining(inv.id)
      : Math.max(0, Math.round((total - paid) * 100) / 100);

    /* 🔗 المديونية السابقة: بنسألها من كشف الحساب الموحّد —
       نفس المصدر اللى بتقرا منه كل الشاشات، فالرقم اللى بيوصل
       العميل هو نفسه اللى قدامك بالظبط. */
    let ledgerBalance = 0;
    if (cust && typeof ContactLedger !== 'undefined') {
      ledgerBalance = ContactLedger.calculateBalance(cust.id);
    }

    // سطر الرصيد الكلى — بيظهر بس لو فيه مديونية أو رصيد له
    let balanceLine = '';
    if (ledgerBalance > 0.01) {
      balanceLine = `\n📌 *إجمالي المستحق على حضرتك: ${UI.cur(ledgerBalance)}*`;
      if (oldDebt > 0.01) {
        balanceLine = `\n📎 الباقى من قبل: ${UI.cur(oldDebt)}` + balanceLine;
      }
    } else if (ledgerBalance < -0.01) {
      balanceLine = `\n🟢 *لحضرتك عندنا: ${UI.cur(Math.abs(ledgerBalance))}*`;
    } else if (remaining <= 0.01) {
      balanceLine = '\n✔️ *الحساب متسدّد بالكامل*';
    }

    const payMethods = (inv.payments && inv.payments.length && typeof PayMethods !== 'undefined')
      ? PayMethods.describePayments(inv.payments) : '';

    /* ---------- V9: الأجزاء المفسّرة ---------- */
    const E = (typeof Explain !== 'undefined') ? Explain : null;
    let itemsExplained = '', invoiceMath = '', accountSection = '', dateLong = '';
    if (E) {
      itemsExplained = E.items(inv.items || []);
      dateLong = E.dateTime(inv.date);
      const m = [`     إجمالى الفاتورة: *${E.money(total)}*`];
      const payTxt = E.payments(inv.payments, paid);
      if (paid <= 0.001) m.push('     دفعت: *ولا حاجة — الفاتورة كلها آجل*');
      else m.push(`     دفعت: *${payTxt}*`);
      const thisRemaining = Math.max(0, Math.round((total - paid) * 100) / 100);
      if (thisRemaining > 0.01) {
        m.push(`     الباقى من الفاتورة دى: *${E.money(thisRemaining)}*`);
        if (inv.dueDate) m.push(`     ⏳ آجل — ميعاد السداد: *${E.date(inv.dueDate)}*`);
      } else if (paid > total + 0.01) {
        m.push('     ✔️ *الفاتورة متسدّدة بالكامل*');
        m.push(`     ودفعت كمان من الحساب القديم: ${E.money(paid - total)}`);
      } else {
        m.push('     ✔️ *الفاتورة متسدّدة بالكامل*');
      }
      invoiceMath = m.join('\n');
      // حسابه (للعميل المسجّل بس): الرصيد قبل الفاتورة = oldDebt المتسجّل وقتها
      if (cust && inv.customerId) {
        const before = Math.round(oldDebt * 100) / 100;
        const after = Math.round((oldDebt + total - paid) * 100) / 100;
        // الفاصل جوه الجزء نفسه — عشان العميل النقدى (مالوش حساب) مايطلعلوش خط فاضى
        accountSection = E.SEP + '\n' + E.accountSection(before, after, 'اتضاف عليك من الفاتورة دى');
      }
    }

    return {
      itemsExplained, invoiceMath, accountSection, dateLong,
      dueDate:    (E && inv.dueDate) ? E.date(inv.dueDate) : '',
      showroom:   S.settings.showroomName || '',
      invoiceId:  String(inv.id),
      customer:   inv.customerName || (cust ? cust.name : 'عميل نقدي'),
      // ⚠️ الفئة تصنيف داخلى — مابتظهرش للعميل. المتغيّر موجود
      // للتوافق مع أى قالب قديم بس بيرجع فاضى.
      category:   '',
      items:      items || '—',
      total:      UI.cur(total),
      paid:       UI.cur(paid),
      payMethods: payMethods,
      remaining:  UI.cur(remaining),
      accountBalance: (cust && inv.customerId) ? (ledgerBalance > 0.01 ? `متبقى عليه ${UI.cur(ledgerBalance)}` : ledgerBalance < -0.01 ? `له عندنا ${UI.cur(-ledgerBalance)}` : 'خالص') : '',
      oldDebt:    UI.cur(oldDebt),
      grandTotal: UI.cur(Math.round((total + oldDebt) * 100) / 100),
      balanceLine: balanceLine,
      date:       UI.dateTime(inv.date),
      footer:     InvoiceTemplate.FOOTER
    };
  },

  /* ---------- تركيب النص النهائى ---------- */
  /* 🔤 التبديل — من خلال محرّك المتغيّرات الموحّد لو موجود، فأى
     متغيّر عام ({showroomPhone}، {day}…) يشتغل فى القالب ده كمان */
  _fill: (text, vars, ctx) => {
    if (typeof MsgVars !== 'undefined' && MsgVars.fill) return MsgVars.fill(text, vars, ctx);
    Object.keys(vars).forEach(k => { text = text.split('{' + k + '}').join(vars[k]); });
    return text;
  },

  render: (inv, templateOverride) => {
    const vars = InvoiceTemplate.buildVars(inv);
    let text = templateOverride || InvoiceTemplate.get();
    text = InvoiceTemplate._fill(text, vars, { customerId: inv.customerId, name: vars.customer });
    // تنظيف الأسطر الفاضية الزيادة اللى بتتسبب فيها متغيّرات فاضية
    return text.replace(/\n{3,}/g, '\n\n').trim();
  },

  /* ---------- معاينة بفاتورة وهمية (للإعدادات) ---------- */
  preview: (templateOverride) => {
    const S = Core.get();
    const sample = {
      id: 54,
      customerId: -999,
      customerName: 'محمود ناصف',
      items: [
        { id: 1, name: 'جزم رجالي', qty: 80, sellPrice: 100 },
        { id: 2, name: 'شنطة جلد', qty: 1.5, sellPrice: 400 }
      ],
      total: 8600,
      paid: 200,
      oldDebt: 1500,
      remainingDebt: 9900,
      payments: [{ methodId: 'cash', amount: 200 }],
      date: new Date().toISOString()
    };
    // نبنى المعاينة من غير ما نلمس بيانات حقيقية
    const vars = InvoiceTemplate.buildVars(sample);
    vars.balanceLine = '\n📎 الباقى من قبل: 1500\n📌 *إجمالي المستحق على حضرتك: 9900*';
    let text = templateOverride || InvoiceTemplate.get();
    text = InvoiceTemplate._fill(text, vars, { name: vars.customer });
    text = text.replace(/\n{3,}/g, '\n\n').trim();
    // نلبّسها الهوية عشان المعاينة تبان زى ما العميل هيشوفها بالظبط
    if (typeof Brand !== 'undefined' && Brand.wrap) {
      text = Brand.compose ? Brand.compose(text, { name: vars.customer }) : Brand.wrap(text).split(Brand.MARK).join('');
    }
    return text;
  }
};

if (typeof window !== 'undefined') window.InvoiceTemplate = InvoiceTemplate;
