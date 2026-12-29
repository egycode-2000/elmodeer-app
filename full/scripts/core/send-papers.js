/* ============================================================
   send-papers.js — 📄 V20.6: الورق اللى بيتبعت للعميل والمورد
   ============================================================
   كل رسالة ليها ورقة PDF بنفس شكل الفاتورة، ونفس أرقام الرسالة:
   المرتجع من ReturnTemplate.buildVars • التبديل من ExchangeTemplate.buildVars
   • الفاتورة من InvoiceSend • الكشف من StatementBook. مفيش حساب هنا.

   doc = { kind, id, … } — وصف صغير للورقة (بيتبعت من التابلت للكمبيوتر كمان)
     invoice {id} • return {id} • exchange {id} • statement {id, o, from}
     reminder {id} • layaway {id, waiting} • purchase {id}
     receipt • supplierPay • supplierDep {id, amount, methodText, date, before, after}
   doc.hide = true ← الموظف مايشوفش الحساب، فالورقة من غير رصيد.
   ============================================================ */
'use strict';

const SendPapers = {
  /* ---------- قطع مشتركة ---------- */
  _S: () => Core.get(),
  _person: (id) => (SendPapers._S().customers || []).find(c => c.id === id) || null,
  _when: (iso) => `${Print._day(iso)} ${Print._d(iso)}`,
  _head: (title, date, extra) => PrintKit.header(title, `<div><b>التاريخ:</b> ${SendPapers._when(date)}</div>${extra || ''}`),
  _box: (label, name, phone) => `
    <div class="pk-box"><div><span class="k">${label}</span> <span class="nm">${UI.esc(name)}</span></div>
      ${phone ? `<div><span class="k">الموبايل:</span> <b dir="ltr">${UI.esc(phone)}</b></div>` : ''}</div>`,
  _table: (head, items) => `
    <table class="pk"><thead><tr><th>#</th><th style="text-align:right">${head}</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالى</th></tr></thead>
      <tbody>${Print.itemRows(items) || '<tr><td colspan="5" style="text-align:center;padding:12px;">مفيش أصناف</td></tr>'}</tbody></table>`,
  _tile: (label, value, small) => `<div class="pk-tile"><div class="l">${label}</div><div class="v"${small ? ' style="font-size:13px;"' : ''}>${UI.esc(value)}</div></div>`,
  _tiles: (arr) => `<div class="pk-cards">${arr.filter(Boolean).join('')}</div>`,
  /* 📌 الحساب فى آخر الورقة — before لو معروف */
  _final: (label, after, before, when) => after == null ? '' : `
    <div class="pk-final"><div><div class="l">📒 ${label}</div>
      ${before != null ? `<div class="w">كان ${UI.esc(Print._balText(before))} قبل ${when}</div>` : ''}</div>
      <div class="v ${after > 0.01 ? 'owe' : after < -0.01 ? 'cred' : 'zero'}">${UI.esc(Print._balText(after))}</div></div>`,
  _today: (b) => b && Math.abs((b.today || 0) - (b.after || 0)) > 0.01 ? `<div class="pk-due">📅 حسابه النهارده: ${UI.esc(Print._balText(b.today))}</div>` : '',
  _thanks: () => `<div class="pk-thanks">شكراً لثقتكم فى ${UI.esc(SendPapers._S().settings.showroomName || '')}</div>`,
  _plain: (s) => String(s == null ? '' : s).replace(/\*/g, '').trim(),
  FULL: '📄 الإيصال كامل فى الملف المرفق',

  /* ---------- 🧾 الفاتورة ---------- */
  invoice: (doc) => {
    const inv = InvoiceSend._inv(doc.id); if (!inv) return null;
    return { title: `فاتورة رقم ${inv.id}`, file: InvoiceSend.fileName(inv), folder: 'فواتير', html: Print.invoiceHTML(inv, { hideBalance: doc.hide }), caption: InvoiceSend.caption(inv) };
  },

  /* ---------- ↩️ المرتجع ---------- */
  'return': (doc) => {
    const r = (SendPapers._S().returns || []).find(x => x.id === doc.id); if (!r) return null;
    const o = { hideBalance: !!doc.hide }, v = ReturnTemplate.buildVars(r, o), b = doc.hide ? null : ReturnTemplate.balances(r), P = SendPapers;
    const c = P._person(r.customerId), way = P._plain(v.methodLine);
    return {
      title: `إيصال مرتجع رقم ${r.id}`, file: `مرتجع ${r.id} — ${v.customer}`, folder: 'إيصالات',
      html: P._head(`إيصال مرتجع رقم ${r.id}`, r.date, r.invoiceId ? `<div><b>من فاتورة رقم:</b> ${r.invoiceId}</div>` : '') +
        P._box('السيد:', v.customer, c && c.phone) + P._table('الصنف اللى رجع', ReturnTemplate.lines(r)) +
        P._tiles([P._tile('قيمة المرتجع', v.totalMoney), P._tile('رجعت إزاى', way, true),
          v.invoiceRemaining ? P._tile('الباقى من الفاتورة', v.invoiceRemaining) : '', r.reason ? P._tile('السبب', r.reason, true) : '']) +
        (b ? P._final('حسابه معانا بعد المرتجع', b.after, b.before, 'المرتجع') + P._today(b) : '') + P._thanks(),
      caption: `↩️ *إيصال مرتجع رقم ${r.id}*\n📅 ${v.dateLong}\n💰 قيمة المرتجع: *${v.totalMoney}*\n${String(v.methodLine).trim()}\n\n${P.FULL}`
    };
  },

  /* ---------- 🔄 التبديل ---------- */
  exchange: (doc) => {
    const x = Exchange.all().find(e => e.id === doc.id); if (!x) return null;
    const v = ExchangeTemplate.buildVars(x, { hideBalance: !!doc.hide }), b = doc.hide ? null : ExchangeTemplate.balances(x), P = SendPapers;
    const c = P._person(x.customerId), diff = P._plain(v.diffLine);
    return {
      title: `إيصال تبديل رقم ${x.id}`, file: `تبديل ${x.id} — ${v.customer}`, folder: 'إيصالات',
      html: P._head(`إيصال تبديل رقم ${x.id}`, x.date, x.fromInvoice ? `<div><b>من فاتورة رقم:</b> ${x.fromInvoice}</div>` : '') +
        P._box('السيد:', v.customer, c && c.phone) + P._table('↩️ اللى رجّعه', x.back) + '<div style="height:12px"></div>' + P._table('🛍️ اللى خده بداله', x.out) +
        P._tiles([P._tile('قيمة اللى رجع', v.backTotal), P._tile('قيمة اللى خده', v.outTotal), P._tile('الفرق', diff, true)]) +
        (b ? P._final('حسابه معانا بعد التبديل', b.after, b.before, 'التبديل') + P._today(b) : '') + P._thanks(),
      caption: `🔄 *إيصال تبديل رقم ${x.id}*\n📅 ${v.dateLong}\n${String(v.diffLine).trim()}\n\n${P.FULL}`
    };
  },

  /* ---------- 📒 الكشف • ⏰ التذكير (معاه الكشف) ---------- */
  statement: (doc) => {
    const c = SendPapers._person(doc.id); if (!c || doc.hide) return null;   // 🔒 حساب محجوب ← مفيش كشف
    if (doc.from !== undefined) {   // الجدول القديم بفترة (من شريط «الكشف المطبوع»)
      const o = doc.from ? { from: doc.from } : {}, D = Print.statementData(c.id, o);
      return { title: 'كشف حساب', file: Print._fileName(c.id), folder: 'كشوف', html: Print.statementHTML(c.id, o),
        caption: `📒 كشف حسابك — ${SendPapers._S().settings.showroomName || ''}\nالنهائى: ${Print._balText(D.bal)}\nالكشف مرفق PDF 👇` };
    }
    return { title: 'كشف حساب', file: StatementBook.fileName(c.id), folder: StatementBook.FOLDER, css: StatementBook.CSS,
      html: StatementBook.body(c.id, doc.o || undefined), caption: StatementBook.caption(c.id, doc.o || undefined) };
  },
  reminder: (doc) => {
    const p = SendPapers.statement({ id: doc.id, hide: doc.hide });
    return p && Object.assign(p, { title: 'كشف حساب مع التذكير', caption: null });   // الكلام = رسالة التذكير نفسها
  },

  /* ---------- 💰 إيصال استلام دفعة • 💸 إيصال سداد مورد • 🪙 عربون مورد ---------- */
  _money: (doc, t) => {
    const c = SendPapers._person(doc.id); if (!c) return null;
    const P = SendPapers, M = Explain.money(doc.amount || 0), date = doc.date || new Date().toISOString(), after = doc.hide ? null : doc.after;
    const stamp = `${Core.localDate ? Core.localDate(date) : date.slice(0, 10)} ${new Date(date).toTimeString().slice(0, 8).replace(/:/g, '-')}`;
    return {
      title: t.title, file: `${t.title} — ${c.name} ${stamp}`, folder: 'إيصالات',
      html: P._head(t.title, date) + P._box(t.who, c.name, c.phone) +
        P._tiles([P._tile(t.amount, M), doc.what ? P._tile('البيان', doc.what, true) : P._tile('الطريقة', doc.methodText || 'كاش', true), doc.note ? P._tile('ملاحظة', doc.note, true) : '']) +
        `<div class="pk-due" style="background:#f6f3ea;color:#0f2a44;">${UI.esc(Explain.words(doc.amount || 0))}</div>` +
        P._final(t.bal, after, doc.before, t.when) + (after != null && doc.today != null ? P._today({ after, today: doc.today }) : '') +
        `<div class="pk-sign"><div>${t.sign}</div><div>توقيع وختم المعرض</div></div>` + P._thanks(),
      caption: `${t.icon} *${t.title}*\n📅 ${Explain.dateTime(date)}\n${t.line}: *${M}*${doc.methodText ? ` (${doc.methodText})` : ''}\n\n${P.FULL}`
    };
  },
  receipt: (doc) => SendPapers._money(doc, { icon: '💰', title: 'إيصال استلام دفعة', who: 'السيد:', amount: 'استلمنا منه', line: '✅ استلمنا منك', bal: doc.before != null ? 'حسابه معانا بعد الدفعة' : 'حسابه معانا دلوقتى', when: 'الدفعة', sign: 'توقيع العميل' }),
  supplierPay: (doc) => SendPapers._money(doc, { icon: '💸', title: 'إيصال سداد', who: 'المورد:', amount: 'دفعنا له', line: '✅ دفعنالك', bal: 'حسابه معانا دلوقتى', when: 'السداد', sign: 'توقيع المورد' }),
  supplierDep: (doc) => SendPapers._money(doc, { icon: '🪙', title: 'إيصال عربون', who: 'المورد:', amount: 'قيمة العربون', line: '🪙 العربون', bal: 'حسابه معانا دلوقتى', when: 'العربون', sign: 'توقيع المورد' }),

  /* ---------- 📌 الحجز ---------- */
  layaway: (doc) => {
    const l = (SendPapers._S().layaways || []).find(x => x.id === doc.id); if (!l) return null;
    const P = SendPapers, c = P._person(l.customerId), v = WaEvents.layawayVars(l), name = c ? c.name : (l.customerName || 'عميل نقدى');
    const it = (SendPapers._S().inventory || []).find(i => i.id === l.productId);
    return {
      title: `إيصال حجز رقم ${l.id}`, file: `حجز ${l.id} — ${name}`, folder: 'إيصالات',
      html: P._head(`إيصال حجز رقم ${l.id}`, l.date) + P._box('السيد:', name, c && c.phone) +
        P._table('الصنف المحجوز', [{ name: l.productName, qty: l.qty, unit: it && it.unit, sellPrice: l.unitPrice }]) +
        P._tiles([P._tile('الثمن', v.price), P._tile('العربون اللى دفعه', v.deposit), P._tile('الباقى عند الاستلام', v.remaining)]) +
        (l.status === 'waiting' ? '<div class="pk-due">⏳ الصنف مش موجود دلوقتى، وأول ما يوصل هنبلّغ حضرتك</div>' : '') + P._thanks(),
      caption: `📌 *إيصال حجز رقم ${l.id}*\n📅 ${Explain.dateTime(l.date)}\n${l.productName} (الكمية ${v.qty})\n💰 العربون: *${v.deposit}*\n💵 الباقى عند الاستلام: *${v.remaining}*\n\n${P.FULL}`
    };
  },

  /* ---------- 📦 فاتورة الشراء (للمورد) ---------- */
  purchase: (doc) => {
    const s = (SendPapers._S().supplies || []).find(x => x.id === doc.id); if (!s) return null;
    const P = SendPapers, c = P._person(s.supplierId), M = Explain.money, name = c ? c.name : (s.supplierName || 'مورد');
    const items = (s.items && s.items.length ? s.items : [{ name: s.productName, qty: s.qty, unit: s.unit, buyPrice: s.buyPrice }])
      .map(i => ({ name: i.name, qty: parseFloat(i.qty) || 0, unit: i.unit, sellPrice: parseFloat(i.buyPrice != null ? i.buyPrice : i.price) || 0 }));
    return {
      title: `فاتورة شراء رقم ${s.id}`, file: `فاتورة شراء ${s.id} — ${name}`, folder: 'فواتير الشراء',
      html: P._head(`فاتورة شراء رقم ${s.id}`, s.date) + P._box('المورد:', name, c && c.phone) + P._table('الصنف اللى استلمناه', items) +
        P._tiles([P._tile('إجمالى الفاتورة', M(s.total || 0)), P._tile('دفعنا له', M(s.paid || 0)), P._tile('الباقى آجل', M(s.remaining || 0))]) +
        (doc.hide || !c ? '' : P._final('حسابه معانا دلوقتى', Balances.of(c.id))) + P._thanks(),
      caption: `📦 *فاتورة شراء رقم ${s.id}*\n📅 ${Explain.dateTime(s.date)}\n💰 الإجمالى: *${M(s.total || 0)}*\n✅ دفعنالك: ${M(s.paid || 0)}\n⏳ الباقى آجل: *${M(s.remaining || 0)}*\n\n📄 الفاتورة كاملة فى الملف المرفق`
    };
  },

  /* 📄 الورقة — null لو الحاجة مش موجودة أو محجوبة */
  KINDS: ['invoice', 'return', 'exchange', 'statement', 'reminder', 'receipt', 'supplierPay', 'supplierDep', 'layaway', 'purchase'],
  build: (doc) => {
    if (!doc || !SendPapers.KINDS.includes(doc.kind)) return null;
    try { return SendPapers[doc.kind](doc); } catch (e) { console.warn('[SendPapers]', doc.kind, e); return null; }
  }
};

if (typeof window !== 'undefined') window.SendPapers = SendPapers;
