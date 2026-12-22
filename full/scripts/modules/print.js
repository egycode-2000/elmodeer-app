/* ============================================================
   print.js — فاتورة البيع + كشف الحساب (V10)
   ============================================================
   كل ورقة بتتبنى لوحدها وتتطبع أو تتحفظ PDF أو تتبعت واتساب
   (PrintKit) — مابقتش تطبع الشاشة كلها.

   🧾 كشف الحساب (الشكل المعتمد):
     • العنوان "كشف حساب" الأول، وتحته اسم المعرض وبياناته
     • الرصيد بتلات كلمات بس: متبقى عليه • له عندنا • خالص
     • كل دفعة جنبها: "نزل من حسابه X، يبقى الباقى عليه Y"
     • النهائى بالأرقام والحروف + التوقيعات + شريط EGYCODE
   ============================================================ */
'use strict';

const Print = {

  _money: (n) => Explain.money(n),
  _bal: (b) => b > 0.01 ? `<span class="owe">متبقى عليه ${Explain.money(b)}</span>`
             : b < -0.01 ? `<span class="cred">له عندنا ${Explain.money(-b)}</span>`
             : '<span class="zero">خالص</span>',
  _balText: (b) => b > 0.01 ? `متبقى عليه ${Explain.money(b)}` : b < -0.01 ? `له عندنا ${Explain.money(-b)}` : 'خالص',
  _d: (iso) => `<span dir="ltr">${UI.esc(Explain.date(iso).replace(/^\S+\s/, '').replace(/‎/g, ''))}</span>`,
  _day: (iso) => UI.esc(Explain.date(iso).split(' ')[0]),

  /* ============================================================
     🧾 فاتورة بيع (A4)
     ============================================================ */
  invoiceHTML: (inv) => {
    const S = Core.get();
    if (typeof InvoiceBook !== 'undefined') inv = InvoiceBook.view(inv) || inv;   // ✏️ V19.6: الفاتورة بعد التعديل
    const cust = inv.customerId > 0 ? S.customers.find(c => c.id === inv.customerId) : null;
    const custName = cust ? cust.name : (inv.customerName || 'عميل نقدى');
    const M = Print._money;
    const lines = (inv.items || []).map((it, i) => `
      <tr><td class="pk-dt">${i + 1}</td>
        <td class="pk-desc"><b>${UI.esc(it.name)}</b></td>
        <td class="pk-num">${UI.esc(Explain.qty(it.qty))} ${UI.esc(Explain.unitOf(it))}</td>
        <td class="pk-num">${M(it.sellPrice)}</td>
        <td class="pk-num">${M(it.qty * it.sellPrice)}</td></tr>`).join('');
    // ⏳ V19.9 (P1-4): الباقى من الدالة الواحدة (بعد أى تحصيل لاحق) — مش total − paid
    const remainInv = (inv.remainingNow != null) ? inv.remainingNow : InvoiceBook.remaining(inv.id);
    const finalBal = Math.round(((inv.total || 0) + (inv.oldDebt || 0) - (inv.paid || 0)) * 100) / 100;
    const pay = (inv.payments || []).map(p => `${M(p.amount)} ${UI.esc(p.methodId === 'external' ? 'دفع خارجى' : PayMethods.shortName(p.methodId))}`).join(' + ');
    const meta = `<div><b>التاريخ:</b> ${Print._day(inv.date)} ${Print._d(inv.date)}</div>${inv.by ? `<div><b>البائع:</b> ${UI.esc(inv.by)}</div>` : ''}${inv.edited ? `<div><b>✏️ معدّلة:</b> ${Print._d(inv.editedAt)}</div>` : ''}`;
    return `
      ${Print._hdr(`فاتورة بيع رقم ${inv.id}`, meta)}
      <div class="pk-box">
        <div><span class="k">السيد:</span> <span class="nm">${UI.esc(custName)}</span></div>
        ${cust && cust.phone ? `<div><span class="k">الموبايل:</span> <b dir="ltr">${UI.esc(cust.phone)}</b></div>` : ''}
        ${cust && cust.address ? `<div><span class="k">العنوان:</span> <b>${UI.esc(cust.address)}</b></div>` : ''}
      </div>
      <table class="pk">
        <thead><tr><th>#</th><th style="text-align:right">الصنف</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالى</th></tr></thead>
        <tbody>${lines || '<tr><td colspan="5" style="text-align:center;padding:12px;">مفيش أصناف</td></tr>'}</tbody>
      </table>
      <div class="pk-cards">
        <div class="pk-tile"><div class="l">إجمالى الفاتورة</div><div class="v">${M(inv.total)}</div></div>
        <div class="pk-tile"><div class="l">دفع</div><div class="v">${M(inv.paid || 0)}</div>${pay ? `<div style="font-size:10.5px;color:#64748b;">${pay}</div>` : ''}</div>
        <div class="pk-tile"><div class="l">الباقى من الفاتورة دى</div><div class="v">${M(remainInv)}</div></div>
        ${inv.custBalNow != null && inv.custBalNow < -0.01 ? `<div class="pk-tile"><div class="l">له عندنا دلوقتى</div><div class="v">${M(-inv.custBalNow)}</div></div>` : ''}
      </div>
      ${cust ? `
        <div class="pk-final">
          <div><div class="l">📒 حسابه معانا بعد الفاتورة دى</div>
            <div class="w">كان ${UI.esc(Print._balText(inv.oldDebt || 0))} قبل الفاتورة${Math.abs(finalBal) > 0.01 ? ' • ' + UI.esc(Explain.words(finalBal)) : ''}</div></div>
          <div class="v ${finalBal > 0.01 ? 'owe' : finalBal < -0.01 ? 'cred' : 'zero'}">${UI.esc(Print._balText(finalBal))}</div>
        </div>
        ${inv.dueDate ? `<div class="pk-due">⏳ ميعاد السداد: ${Print._day(inv.dueDate)} ${Print._d(inv.dueDate)}</div>` : ''}` : ''}
      <div class="pk-thanks">شكراً لثقتكم فى ${UI.esc(S.settings.showroomName || '')}</div>`;
  },

  _hdr: (title, meta) => PrintKit.header(title, meta),

  invoice: (inv) => { if (inv) PrintKit.print(Print.invoiceHTML(inv), { title: `فاتورة ${inv.id}` }); },
  invoicePDF: (inv) => inv && PrintKit.pdf(Print.invoiceHTML(inv), `فاتورة ${inv.id} — ${inv.customerName || ''}`, { folder: 'فواتير' }),

  /* ============================================================
     📒 كشف الحساب
     opts: { from: 'YYYY-MM-DD' } — من غيره: من أول التعامل
     ============================================================ */
  _isSupplier: (c) => c && c.type === Core.SUPPLIER_TYPE,

  /* طريقة الدفع من حركة الكاش اللى اتعملت مع الفاتورة */
  _invMethod: (inv) => {
    const p = inv && inv.payments && inv.payments[0];
    if (!p) return 'كاش';
    return p.methodId === 'external' ? 'دفع خارجى' : PayMethods.shortName(p.methodId);
  },

  /* البيان: عنوان السطر + سطر صغير تحته */
  _rowTitle: (e, S) => {
    const inv = (id) => (S.invoices || []).find(v => v.id === id);
    const items = (lines) => (lines || []).map(l => `${Explain.qty(l.qty)} ${Explain.unitOf(l)} ${l.name} × ${Explain.money(l.sellPrice != null ? l.sellPrice : l.buyPrice)}`).join('  •  ');
    const t = e.type, d = String(e.description || '');
    if (t === 'opening') return { title: 'الرصيد الافتتاحى', sub: /\(([^)]+)\)/.test(d) ? d.match(/\(([^)]+)\)/)[1] : '' };
    if (t === 'sale' && e.refType === 'invoice') { const v = inv(e.refId); return { title: `فاتورة بيع رقم ${e.refId}`, sub: v ? items(v.items) : '' }; }
    /* ✏️ V19.6: تعديل فاتورة — السطر وتحته اللى اتغيّر */
    if (t === 'saleEdit') { const r = (typeof InvoiceEdit !== 'undefined') ? InvoiceEdit.byId(e.refId) : null; return { title: `✏️ تعديل فاتورة رقم ${r ? r.invoiceId : ''}`.trim(), sub: r ? InvoiceEdit.changes(r).join('  •  ') : '' }; }
    if (e.refType === 'invoiceEdit' && (t === 'payment' || t === 'pay')) { const r = (typeof InvoiceEdit !== 'undefined') ? InvoiceEdit.byId(e.refId) : null; return { title: t === 'payment' ? 'دفع فرق تعديل' : 'رجّعناله فرق تعديل', sub: r ? `على الفاتورة رقم ${r.invoiceId}` : '' }; }
    if (t === 'payment' && e.refType === 'invoice') { const v = inv(e.refId); return { title: `دفع ${Print._invMethod(v)}`, sub: `مع الفاتورة رقم ${e.refId}` }; }
    if (t === 'collect') { const m = d.split('—')[1]; return { title: 'دفعة على الحساب' + (m ? ` — ${m.trim()}` : ''), sub: '' }; }
    if (t === 'saleReturn') { const m = d.match(/فاتورة #?(\d+)/); return { title: `مرتجع رقم ${e.refId || ''}`.trim(), sub: m ? `من الفاتورة رقم ${m[1]}` : '' }; }
    if (t === 'pay') return { title: 'صرفناله دفعة', sub: '' };
    if (t === 'purchase') {
      const sup = (S.supplies || []).find(x => x.id === e.refId);
      const lines = sup && sup.items ? sup.items : (sup ? [{ name: sup.productName, qty: sup.qty, buyPrice: sup.buyPrice, unit: sup.unit }] : []);
      return { title: `فاتورة شراء رقم ${e.refId || ''}`.trim(), sub: lines.length ? items(lines) : d.replace(/^فاتورة شراء:?\s*/, '') };
    }
    if (t === 'buyReturn') return { title: `مرتجع مشتريات رقم ${e.refId || ''}`.trim(), sub: d.replace(/^مرتجع مشتريات رقم \d+\s*/, '').replace(/^:\s*/, '') };
    if (t === 'refund') return { title: 'استلمنا فلوس المرتجع', sub: d.replace(/^استلمنا فلوس مرتجع رقم \d+\s*—?\s*/, '') };
    if (t === 'deposit') return { title: 'عربون', sub: d.replace(/^عربون\s*-?\s*/, '') };
    if (t === 'adjust') return { title: 'تسوية', sub: d };
    if (t === 'loanIn') return { title: 'تعامل بدون بضاعة — استلمنا منه' + (e.meta && e.meta.kindLabel ? ` (${e.meta.kindLabel})` : ''), sub: (d.match(/\(([^)]+)\)/) || [])[1] || '' };
    if (t === 'loanOut') return { title: 'تعامل بدون بضاعة — اديناله' + (e.meta && e.meta.kindLabel ? ` (${e.meta.kindLabel})` : ''), sub: (d.match(/\(([^)]+)\)/) || [])[1] || '' };
    if (t === 'reversal') return { title: '❌ إلغاء حركة', sub: d.replace(/^إلغاء:\s*/, '') };
    if (t === 'payment' || (e.source === 'supplier' && e.debit > 0 && !e.credit)) return { title: 'دفعناله', sub: d.replace(/^سداد\s*/, '') };
    return { title: (ContactLedger.TYPES && ContactLedger.TYPES[t]) || d || t, sub: d && ContactLedger.TYPES && ContactLedger.TYPES[t] ? d : '' };
  },

  /* الجملة المفسّرة جنب كل حركة */
  _note: (sup, pb, rb, up, down) => {
    const M = Explain.money;
    // الحركة فيها الاتنين (فاتورة شراء ودفعنا جزء منها فى نفس السطر)
    if (up > 0.01 && down > 0.01) {
      const tail = rb > 0.01 ? `يبقى عليه ${M(rb)}` : rb < -0.01 ? `يبقى له عندنا ${M(-rb)}` : 'حسابه بقى خالص';
      return sup ? `اتضاف لحسابه ${M(down)} واتدفع له ${M(up)}، ${tail}` : `اتضاف عليه ${M(up)} ونزل من حسابه ${M(down)}، ${tail}`;
    }
    if (!sup) {
      if (up > 0.01 && pb < -0.01) {
        const taken = Math.min(up, -pb);
        return rb < -0.01 ? `اتخصمت من اللى له عندنا، يفضل له عندنا ${M(-rb)}`
             : Math.abs(rb) < 0.01 ? 'اتخصمت من اللى له عندنا، حسابه بقى خالص'
             : `اتخصم الـ ${M(taken)} اللى له عندنا، يبقى عليه ${M(rb)}`;
      }
      if (down > 0.01) {
        if (pb > 0.01) return rb > 0.01 ? `نزل من حسابه ${M(down)}، يبقى الباقى عليه ${M(rb)}`
                          : Math.abs(rb) < 0.01 ? `نزل من حسابه ${M(down)}، حسابه بقى خالص`
                          : `نزل من حسابه ${M(pb)} وخلص اللى عليه، والزيادة ${M(-rb)} بقت له عندنا`;
        return `اتضافت للى له عندنا، يبقى له عندنا ${M(-rb)}`;
      }
      return '';
    }
    // 🚚 المورد: "اتضاف لحسابه" = مشترياتنا منه • "اتدفع له" = اللى دفعناه
    if (down > 0.01) {   // credit — بضاعة ليه
      return rb < -0.01 ? `اتضاف لحسابه ${M(down)}، يبقى له عندنا ${M(-rb)}`
           : Math.abs(rb) < 0.01 ? `اتضاف لحسابه ${M(down)}، حسابه بقى خالص`
           : `اتخصمت من اللى عليه، يفضل عليه ${M(rb)}`;
    }
    if (up > 0.01) {     // debit — دفعناله
      if (pb < -0.01) return rb < -0.01 ? `اتدفع له ${M(up)}، يبقى الباقى له ${M(-rb)}`
                         : Math.abs(rb) < 0.01 ? `اتدفع له ${M(up)}، حسابه بقى خالص`
                         : `اتدفع له ${M(-pb)} وخلص اللى له، والزيادة ${M(rb)} بقت عليه`;
      return `يبقى عليه ${M(rb)}`;
    }
    return '';
  },

  statementData: (id, opts) => {
    opts = opts || {};
    const S = Core.get();
    const c = (S.customers || []).find(x => x.id === id);
    if (!c) return null;
    /* ❌ الحركة الملغية وعكسها بيلغوا بعض — مابيطلعوش فى الكشف المطبوع (هما فى سجل البرنامج) */
    let all = ContactLedger.getStatement(id);
    if (!opts.showCancelled && all.some(e => e.cancelled || e.refType === 'reversal')) {
      let run = 0;
      all = all.filter(e => !e.cancelled && e.refType !== 'reversal')
        .map(e => { run = Math.round((run + (e._debit || 0) - (e._credit || 0)) * 100) / 100; return Object.assign({}, e, { runningBalance: run }); });
    }
    const from = opts.from ? new Date(opts.from + 'T00:00:00') : null;
    const before = from ? all.filter(e => new Date(e.date) < from) : [];
    const inRange = from ? all.filter(e => new Date(e.date) >= from) : all;
    const opening = before.length ? before[before.length - 1].runningBalance : 0;
    const sup = Print._isSupplier(c);
    let pb = opening;
    const rows = inRange.map(e => {
      const up = e._debit || 0, down = e._credit || 0, rb = e.runningBalance;
      const t = Print._rowTitle(e, S);
      const r = { date: e.date, title: t.title, sub: t.sub, up, down, rb, note: Print._note(sup, pb, rb, up, down) };
      pb = rb;
      return r;
    });
    const bal = all.length ? all[all.length - 1].runningBalance : 0;
    const due = (!sup && typeof DueTracker !== 'undefined') ? DueTracker.nextDueFor(id) : null;
    return { c, sup, from, opening, rows, bal,
             up: rows.reduce((a, r) => a + r.up, 0), down: rows.reduce((a, r) => a + r.down, 0), due };
  },

  statementHTML: (id, opts) => {
    const D = Print.statementData(id, opts);
    if (!D) return '';
    const S = Core.get();
    const { c, sup } = D, M = Print._money;
    const now = new Date().toISOString();
    const cols = sup ? ['اتضاف لحسابه', 'اتدفع له'] : ['اتضاف عليه', 'نزل من حسابه'];
    const cell = (v) => v > 0.01 ? M(v) : '<span class="dash">—</span>';
    const meta = `<div><b>تاريخ الكشف:</b> ${Print._day(now)} ${Print._d(now)}</div>
      <div><b>الفترة:</b> ${D.from ? `من ${Print._day(D.from.toISOString())} ${Print._d(D.from.toISOString())} لحد النهارده` : 'من أول التعامل'}</div>`;
    const rows = D.rows.map(r => `
      <tr><td class="pk-dt">${Print._day(r.date)}<br>${Print._d(r.date)}</td>
        <td class="pk-desc"><b>${UI.esc(r.title)}</b>${r.sub ? `<div class="sub">${UI.esc(r.sub)}</div>` : ''}${r.note ? `<div class="note">${UI.esc(r.note)}</div>` : ''}</td>
        <td class="pk-num">${cell(sup ? r.down : r.up)}</td>
        <td class="pk-num">${cell(sup ? r.up : r.down)}</td>
        <td class="pk-num pk-bal">${Print._bal(r.rb)}</td></tr>`).join('');
    const openRow = D.from ? `<tr class="pk-open"><td class="pk-dt">قبل<br>${Print._d(D.from.toISOString())}</td><td class="pk-desc"><b>الرصيد السابق</b></td>
      <td class="pk-num"><span class="dash">—</span></td><td class="pk-num"><span class="dash">—</span></td><td class="pk-num pk-bal">${Print._bal(D.opening)}</td></tr>` : '';
    const finCls = D.bal > 0.01 ? 'owe' : D.bal < -0.01 ? 'cred' : 'zero';
    return `
      ${Print._hdr('كشف حساب', meta)}
      <div class="pk-box">
        <div><span class="k">${sup ? 'المورد:' : 'السيد:'}</span> <span class="nm">${UI.esc(c.name)}</span></div>
        ${c.phone ? `<div><span class="k">الموبايل:</span> <b dir="ltr">${UI.esc(c.phone)}</b></div>` : ''}
        ${c.address ? `<div><span class="k">العنوان:</span> <b>${UI.esc(c.address)}</b></div>` : ''}
      </div>
      <div class="pk-tiles">
        <div class="pk-tile"><div class="l">${D.from ? 'الرصيد قبل الفترة' : 'بداية التعامل'}</div><div class="v">${D.from ? UI.esc(Print._balText(D.opening)) : 'خالص'}</div></div>
        <div class="pk-tile"><div class="l">${cols[0]}${sup ? ' (مشترياتنا منه)' : ' (مشترياته)'}</div><div class="v">${M(sup ? D.down : D.up)}</div></div>
        <div class="pk-tile"><div class="l">${cols[1]}${sup ? '' : ' (دفع ومرتجعات)'}</div><div class="v">${M(sup ? D.up : D.down)}</div></div>
        <div class="pk-tile fin"><div class="l">النهائى</div><div class="v">${UI.esc(Print._balText(D.bal))}</div></div>
      </div>
      <table class="pk">
        <thead><tr><th>التاريخ</th><th style="text-align:right">البيان</th><th>${cols[0]}</th><th>${cols[1]}</th><th>الرصيد</th></tr></thead>
        <tbody>${openRow}${rows || '<tr><td colspan="5" style="text-align:center;padding:16px;color:#94a3b8;">مفيش حركات فى الفترة دى</td></tr>'}</tbody>
      </table>
      <div class="pk-final">
        <div><div class="l">📌 النهائى لحد ${Print._day(now)} ${Print._d(now)}</div>
          ${Math.abs(D.bal) > 0.01 ? `<div class="w">${UI.esc(Explain.words(D.bal))}</div>` : '<div class="w">لا عليه ولا ليه</div>'}</div>
        <div class="v ${finCls}">${UI.esc(Print._balText(D.bal))}</div>
      </div>
      ${D.due && D.bal > 0.01 ? `<div class="pk-due">⏳ ميعاد السداد المتفق عليه: ${Print._day(D.due.dueDate)} ${Print._d(D.due.dueDate)}</div>` : ''}
      <div class="pk-sign"><div>${sup ? 'توقيع المورد' : 'توقيع العميل'}</div><div>توقيع وختم المعرض</div></div>
      <div class="pk-thanks">شكراً لثقتكم فى ${UI.esc(S.settings.showroomName || '')}</div>`;
  },

  _fileName: (id) => {
    const c = Core.get().customers.find(x => x.id === id);
    return `كشف حساب ${c ? c.name : id} ${new Date().toISOString().slice(0, 10)}`;
  },

  /* الفترة من نافذة الكشف (لو موجودة) */
  _fromOpt: () => {
    const sel = document.getElementById('stmt_period')?.value || 'all';
    if (sel === 'all') return {};
    if (sel === 'custom') { const v = document.getElementById('stmt_from')?.value; return v ? { from: v } : {}; }
    const d = new Date(); d.setMonth(d.getMonth() - parseInt(sel)); d.setDate(1);
    return { from: d.toISOString().slice(0, 10) };
  },

  /* 📒 V16: الكشف الافتراضى = شكل الدفتر (StatementBook) — والجدول القديم اختيار من صفحة العميل */
  _book: (opts) => typeof StatementBook !== 'undefined' && !(opts && opts.from) && !document.getElementById('stmt_period'),
  statement: (id, opts) => Print._book(opts) ? StatementBook.print(id) : PrintKit.print(Print.statementHTML(id, opts || Print._fromOpt()), { title: Print._fileName(id) }),
  statementPDF: (id, opts) => Print._book(opts) ? StatementBook.pdf(id) : PrintKit.pdf(Print.statementHTML(id, opts || Print._fromOpt()), Print._fileName(id), { folder: 'كشوف' }),
  statementWA: (id, opts) => {
    const c = Core.get().customers.find(x => x.id === id); if (!c) return;
    if (Print._book(opts)) {
      return PrintKit.sendPDF({ body: StatementBook.body(id), fileName: StatementBook.fileName(id), phone: c.phone, caption: StatementBook.caption(id),
        customerId: c.id, name: c.name, label: `كشف حساب PDF — ${c.name}`, opts: { folder: StatementBook.FOLDER, css: StatementBook.CSS, overwrite: true } });
    }
    const D = Print.statementData(id, opts || Print._fromOpt());
    const caption = `📒 كشف حسابك — ${Core.get().settings.showroomName || ''}\nالنهائى: ${Print._balText(D.bal)}`;
    return PrintKit.sendPDF({ body: Print.statementHTML(id, opts || Print._fromOpt()), fileName: Print._fileName(id), phone: c.phone,
      caption, customerId: c.id, name: c.name, label: `كشف حساب PDF — ${c.name}`, opts: { folder: 'كشوف' } });
  },

  /* أزرار الكشف (بتتحط فى نافذة كشف العميل والمورد) */
  statementBar: (id) => `
    <div class="hide-print" style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;background:var(--bg-elevated);border-radius:10px;padding:8px 10px;margin-top:10px;">
      <span style="font-weight:800;font-size:13px;">🧾 الكشف المطبوع:</span>
      <select id="stmt_period" class="form-select form-input-sm" style="width:auto;" onchange="document.getElementById('stmt_from').style.display=this.value==='custom'?'':'none'">
        <option value="all">من أول التعامل</option><option value="1">الشهر ده واللى قبله</option><option value="3">آخر 3 شهور</option><option value="custom">من تاريخ…</option>
      </select>
      <input type="date" id="stmt_from" class="form-input form-input-sm" style="width:auto;display:none;">
      <button class="btn btn-secondary btn-sm" onclick="Print.statement(${id})">🖨️ طباعة</button>
      <button class="btn btn-secondary btn-sm" onclick="Print.statementPDF(${id})">📄 حفظ PDF</button>
      <button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;font-weight:800;" onclick="Print.statementWA(${id})">📲 ابعته PDF واتساب</button>
    </div>`,

  // التوافق مع الأزرار القديمة
  _unifiedStatement: (id) => Print.statement(id),
  customerStatement: (id) => Print.statement(id),
  supplierStatement: (id) => Print.statement(id)
};

if (typeof window !== 'undefined') window.Print = Print;
