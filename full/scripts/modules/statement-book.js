/* ============================================================
   statement-book.js — 📒 كشف الحساب "شكل الدفتر" (V16)
   ============================================================
   الشكل المعتمد (العينة الرابعة):
     كل يوم بلوك لوحده:
       ─── الخميس ٥ نوفمبر ٢٠٢٦ ───        ← سطر التاريخ فى النص
       الأصناف سطر سطر (البيان • الكمية • سعر القطعة • المبلغ)
       🧾 مجموع فواتير اليوم               ← أصفر (لو فيه فواتير)
       الإجمالى                            ← أزرق
       تم تنزيل 70,000 ج (دفع)              ← أخضر
       تم تنزيل 1,300 ج (مرتجع)             ← برتقانى
       الإجمالى                            ← أزرق (لو فيه تنزيل)
     وفوق وفى الآخر: متبقى عليه • له عندنا • خالص — بالأرقام والحروف.

   🖥️ = 🖨️ : نفس الـ HTML بيتعرض جوه البرنامج وبيتطبع وبيتحفظ PDF
   (اللى تشوفه هو اللى يطلع).

   الفترات: من آخر مرة كان خالص (الافتراضى) • من أول التعامل •
   الشهر ده • الشهر اللى فات • من تاريخ لتاريخ.
   ============================================================ */
'use strict';

const StatementBook = {
  FOLDER: 'كشوف الحساب',
  MONTHS: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  PERIODS: [
    ['zero', 'من آخر مرة كان خالص'],
    ['all', 'من أول التعامل'],
    ['month', 'الشهر ده'],
    ['prev', 'الشهر اللى فات'],
    ['custom', 'من تاريخ لتاريخ']
  ],

  /* ---------- أدوات ---------- */
  M: (n) => Explain.money(n),
  ar: (n) => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]),
  dayKey: (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; },
  /* "الخميس ٥ نوفمبر ٢٠٢٦" */
  /* الأرقام بتمشى مع اختيار "أرقام كشف الحساب" (عربى افتراضى) */
  dayLabel: (iso, withYear) => {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const B = StatementBook, f = B.prefs().digits === 'en' ? String : B.ar;
    return `${Explain.DAYS[d.getDay()]} ${f(d.getDate())} ${B.MONTHS[d.getMonth()]}${withYear === false ? '' : ' ' + f(d.getFullYear())}`;
  },
  balText: (b) => b > 0.01 ? `متبقى عليه ${Explain.money(b)}` : b < -0.01 ? `له عندنا ${Explain.money(-b)}` : 'خالص',
  _localDate: (s, end) => { const d = new Date(s + 'T00:00:00'); if (end) d.setHours(23, 59, 59, 999); return d; },

  /* الإعدادات اللى بتتحفظ (آخر اختيار) */
  prefs: () => {
    const S = Core.get();
    // V17: explain (سطر تفسير الإجمالى والباقى) • digits: 'ar' ١٢٣ (الافتراضى) أو 'en' 123
    return Object.assign({ period: 'zero', mode: 'items', style: 'book', sign: true, explain: true, digits: 'ar' }, S.settings.statementBook || {});
  },
  setPrefs: (patch) => {
    const S = Core.get();
    S.settings.statementBook = Object.assign({}, StatementBook.prefs(), patch);
    Core.save();
  },

  /* ---------- الحركات (الملغى وعكسه بيلغوا بعض) ---------- */
  _entries: (id, showCancelled) => {
    let all = ContactLedger.getStatement(id);
    if (!showCancelled && all.some(e => e.cancelled || e.refType === 'reversal')) {
      let run = 0;
      all = all.filter(e => !e.cancelled && e.refType !== 'reversal')
        .map(e => { run = Math.round((run + (e._debit || 0) - (e._credit || 0)) * 100) / 100; return Object.assign({}, e, { runningBalance: run }); });
    }
    return all;
  },

  /* ---------- 📅 الفترة ---------- */
  range: (entries, o) => {
    o = o || {};
    const p = o.period || 'zero';
    const now = new Date();
    if (p === 'all') return { start: 0, end: entries.length, from: null, to: null, label: 'من أول التعامل' };
    if (p === 'zero') {
      const zeros = [];
      entries.forEach((e, i) => { if (Math.abs(e.runningBalance) < 0.01) zeros.push(i); });
      const last = entries.length - 1;
      let z = zeros.length ? zeros[zeros.length - 1] : -1;
      // حسابه خالص دلوقتى ← نعرض آخر دورة (اللى خلصت بالخالص)
      if (z === last && last >= 0) z = zeros.length > 1 ? zeros[zeros.length - 2] : -1;
      const start = z + 1;
      const from = entries[start] ? new Date(entries[start].date) : null;
      return { start, end: entries.length, from: start > 0 ? from : null, to: null,
               label: start > 0 && from ? `من آخر مرة كان حسابه خالص (${StatementBook.dayLabel(from.toISOString())})` : 'من أول التعامل' };
    }
    let from = null, to = null;
    if (p === 'month') from = new Date(now.getFullYear(), now.getMonth(), 1);
    if (p === 'prev') { from = new Date(now.getFullYear(), now.getMonth() - 1, 1); to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999); }
    if (p === 'custom') { from = o.from ? StatementBook._localDate(o.from) : null; to = o.to ? StatementBook._localDate(o.to, true) : null; }
    let start = 0, end = entries.length;
    if (from) { start = entries.findIndex(e => new Date(e.date) >= from); if (start < 0) start = entries.length; }
    if (to) { const k = entries.findIndex(e => new Date(e.date) > to); end = k < 0 ? entries.length : k; }
    if (end < start) end = start;
    const L = StatementBook.dayLabel;
    const label = from && to ? `من ${L(from.toISOString())} لحد ${L(to.toISOString())}` : from ? `من ${L(from.toISOString())} لحد النهارده` : to ? `لحد ${L(to.toISOString())}` : 'من أول التعامل';
    return { start, end, from, to, label };
  },

  /* ---------- 🧱 البيانات ---------- */
  data: (id, o) => {
    o = Object.assign({}, StatementBook.prefs(), o || {});
    const S = Core.get();
    const c = Idx.person(id);
    if (!c) return null;
    const B = StatementBook, M = B.M;
    const sup = c.type === Core.SUPPLIER_TYPE;
    const sign = sup ? -1 : 1;                      // الإجمالى فى اتجاه الحساب الطبيعى
    const entries = B._entries(id, o.showCancelled);
    const R = B.range(entries, o);
    const list = entries.slice(R.start, R.end);
    const carried = R.start > 0 ? entries[R.start - 1].runningBalance : 0;
    const finalBal = list.length ? list[list.length - 1].runningBalance : carried;
    const totText = (rb) => {
      const v = Math.round(rb * sign * 100) / 100;
      if (Math.abs(v) < 0.01) return 'خالص';
      if (v > 0) return M(v);
      return (sup ? 'متبقى عليه ' : 'له عندنا ') + M(-v);   // الكلمات التلاتة بس
    };
    const downWord = sup ? 'اتدفع له' : 'تم تنزيل';
    const inv = (rid) => (S.invoices || []).find(v => v.id === rid);
    const supply = (rid) => (S.supplies || []).find(v => v.id === rid);
    const ret = (rid) => (S.returns || []).find(v => v.id === rid);
    const unitPrice = (l, key) => {
      const p = parseFloat(l[key]) || 0, u = Explain.unitOf(l);
      return u === 'قطعة' ? M(p) : `${M(p)} لل${u}`;
    };
    const itemRows = (lines, key) => Bundles.view(lines).map(l => {
      const amt = Math.round((parseFloat(l.qty) || 0) * (parseFloat(l[key]) || 0) * 100) / 100;
      if (l.service === 'fee') return { cls: 'item', desc: l.name || 'رسوم تحويل', qty: '', price: '', amount: M(amt), n: amt };
      return { cls: 'item', desc: Bundles.label(l), qty: `${Explain.qty(l.qty)} ${Explain.unitOf(l)}`, price: unitPrice(l, key), amount: M(amt), n: amt };
    });
    const loanKind = (e) => (e.meta && e.meta.kindLabel) ? ` (${e.meta.kindLabel})` : '';
    const days = [];
    let cur = null;
    let rb = carried;
    /* 📌 V17: الرصيد الافتتاحى فى سطر لوحده فوق (لو هو أول حاجة فى الفترة) */
    const openings = [];
    while (list.length && list[0].type === 'opening') {
      const e = list.shift();
      rb = Math.round((rb + (e._debit || 0) - (e._credit || 0)) * 100) / 100;
      openings.push({ key: `${e.source || 'contact'}:${e.id}`, rb, note: e.note || '' });
    }
    const startRb = rb;
    list.forEach(e => {
      const k = B.dayKey(e.date);
      if (!cur || cur.key !== k) { cur = { key: k, date: e.date, adds: [], downs: [], invCount: 0, addSum: 0, downSum: 0 }; days.push(cur); }
      const add = sup ? (e._credit || 0) : (e._debit || 0);
      const down = sup ? (e._debit || 0) : (e._credit || 0);
      const key = `${e.source || 'contact'}:${e.id}`;
      const t = e.type;
      if (add > 0.01) {
        let block = null;
        if (t === 'sale' && e.refType === 'invoice') {
          const v = inv(e.refId);
          block = { kind: 'inv', key, title: `🧾 فاتورة رقم ${e.refId}`, amount: add, lines: v ? itemRows(v.items, 'sellPrice') : [], count: v ? Bundles.view(v.items).length : 0, note: e.note || (v && v.note) || '' };
        } else if (t === 'purchase') {
          const x = supply(e.refId);
          const lines = x && x.items ? x.items : (x ? [{ name: x.productName, qty: x.qty, buyPrice: x.unitCost || x.buyPrice, unit: x.unit }] : []);
          block = { kind: 'inv', key, title: `📦 فاتورة شراء رقم ${e.refId || ''}`.trim(), amount: add, lines: itemRows(lines, 'buyPrice'), count: lines.length, note: e.note || '' };
        } else {
          const tt = Print._rowTitle(e, S);
          let title = tt.title, sub = tt.sub;
          if (t === 'loanOut' || t === 'loanIn') { title = `🤝 تعامل بدون بضاعة — ${t === 'loanOut' ? 'اديناله فلوس' : 'استلمنا منه فلوس'}${loanKind(e)}`; sub = (String(e.description || '').match(/\(([^)]+)\)/) || [])[1] || ''; }
          if (t === 'opening') title = '📌 الرصيد الافتتاحى';
          const short = t === 'opening' ? 'الرصيد الافتتاحى' : (t === 'loanOut' || t === 'loanIn') ? 'تعامل بدون بضاعة' : t === 'pay' ? 'صرفناله' : String(title).replace(/^[^\u0600-\u06FFA-Za-z0-9]+\s*/, '');
          block = { kind: 'add', key, title, sub, amount: add, note: e.note || '', short };
        }
        if (block.kind === 'inv') {
          // فرق بين الأصناف وإجمالى الفاتورة (خصم أو تقريب) ← سطر يوضّحه
          const linesSum = (block.lines || []).reduce((a, r) => a + (r.n || 0), 0);
          const diff = Math.round((add - linesSum) * 100) / 100;
          if (block.lines.length && Math.abs(diff) > 0.01) block.lines.push({ cls: 'item', desc: diff < 0 ? 'خصم على الفاتورة' : 'إضافة على الفاتورة', qty: '', price: '', amount: diff < 0 ? `− ${M(-diff)}` : M(diff) });
          cur.invCount++;
        }
        cur.adds.push(block);
        cur.addSum += add;
      }
      if (down > 0.01) {
        const tt = Print._rowTitle(e, S);
        let title = tt.title, sub = tt.sub, cls = 'pay';
        if (t === 'saleEdit') {
          cls = 'ret';   // ✏️ V19.6: تعديل فاتورة نزّل المبلغ — نفس شكل المرتجع
        } else if (t === 'saleReturn' || t === 'buyReturn') {
          cls = 'ret';
          const r = t === 'saleReturn' ? ret(e.refId) : null;
          title = t === 'saleReturn' ? `↩️ مرتجع رقم ${e.refId || ''}`.trim() : `↩️ مرتجع مشتريات رقم ${e.refId || ''}`.trim();
          if (r && r.items) sub = Bundles.view(r.items).map(l => `${Explain.qty(l.qty)} ${Explain.unitOf(l)} ${Bundles.label(l)}`).join(' • ');
        } else if (t === 'purchase') {
          title = `💵 دفعناله مع فاتورة الشراء رقم ${e.refId || ''}`.trim(); sub = '';
        } else if (t === 'loanIn' || t === 'loanOut') {
          title = `🤝 تعامل بدون بضاعة — ${t === 'loanIn' ? 'استلمنا منه فلوس' : 'اديناله فلوس'}${loanKind(e)}`;
          sub = (String(e.description || '').match(/\(([^)]+)\)/) || [])[1] || '';
        } else {
          title = '💵 ' + title;
        }
        cur.downs.push({ kind: cls, key, title, sub, amount: down, amountText: `${downWord} ${M(down)}`, note: e.note || '' });
        cur.downSum += down;
      }
    });
    /* الإجمالى والباقى لكل يوم + 🧮 V17 سطر التفسير:
       "فواتير اليوم 900 ج + رصيد قديم 100 ج" ← الإجمالى 1,000
       "الإجمالى 1,000 ج ، تم تنزيل 300 ج"      ← الباقى 700 */
    const mag = (raw) => Math.round(raw * sign * 100) / 100;
    let prevOpen = openings.length > 0;
    days.forEach(d => {
      d.label = B.dayLabel(d.date);
      d.before = rb;
      d.totalAfterAdds = Math.round((rb + sign * d.addSum) * 100) / 100;
      d.totalAfterDowns = Math.round((d.totalAfterAdds - sign * d.downSum) * 100) / 100;
      d.allInv = d.adds.length > 0 && d.adds.every(a => a.kind === 'inv');
      const b = mag(rb);
      if (d.adds.length) {
        const invSum = d.adds.filter(a => a.kind === 'inv').reduce((x, a) => x + a.amount, 0);
        const parts = [];
        if (invSum > 0.01) parts.push(`${sup ? 'فواتير الشراء اليوم' : 'فواتير اليوم'} ${M(invSum)}`);
        d.adds.filter(a => a.kind !== 'inv').forEach(a => parts.push(`${a.short} ${M(a.amount)}`));
        if (b > 0.01) d.exAdd = `${parts.join(' + ')} + ${prevOpen ? 'رصيد قديم (الافتتاحى)' : 'الباقى من قبل'} ${M(b)}`;
        else if (b < -0.01) d.exAdd = `${parts.join(' + ')} ، اتخصم منها ${M(-b)} كانت ${sup ? 'متبقية عليه' : 'له عندنا'}`;
        else d.exAdd = parts.length > 1 ? `${parts.join(' + ')} (مكانش ${sup ? 'ليه' : 'عليه'} حاجة قبلها)` : `${parts[0]} (مكانش ${sup ? 'ليه' : 'عليه'} حاجة قبلها)`;
      }
      if (d.downs.length) {
        const dd = `${downWord} ${M(d.downSum)}`;
        if (d.adds.length) d.exDown = `الإجمالى ${totText(d.totalAfterAdds)} ، ${dd}`;
        else if (b > 0.01) d.exDown = `الباقى من قبل ${M(b)} ، ${dd}`;
        else if (b < -0.01) d.exDown = `كان ${sup ? 'متبقى عليه' : 'له عندنا'} ${M(-b)} ، ${dd}`;
        else d.exDown = `كان خالص ، ${dd}`;
      }
      prevOpen = false;
      rb = d.totalAfterDowns;
    });
    const due = (!sup && typeof DueTracker !== 'undefined' && DueTracker.nextDueFor) ? DueTracker.nextDueFor(id) : null;
    const openAdd = Math.max(0, mag(startRb) - mag(carried)), openDown = Math.max(0, mag(carried) - mag(startRb));
    return { c, sup, range: R, carried, openings, days, final: finalBal, totText, downWord, due, opts: o,
             adds: days.reduce((a, d) => a + d.addSum, 0) + openAdd, downs: days.reduce((a, d) => a + d.downSum, 0) + openDown };
  },

  /* ---------- 🖼️ الورقة ---------- */
  CSS: `
    .sb-wrap { margin-top: 4px; }
    table.sb { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    table.sb thead th { background: #0f2a44; color: #fff; font-weight: 800; font-size: 12px; padding: 8px 8px; white-space: nowrap; }
    table.sb thead th:first-child { border-radius: 0 8px 0 0; text-align: right; } table.sb thead th:last-child { border-radius: 8px 0 0 0; }
    table.sb td { padding: 6px 8px; border-bottom: 1px solid #eef0f3; vertical-align: top; }
    table.sb td.q, table.sb td.p, table.sb td.a { text-align: center; white-space: nowrap; width: 1%; }
    table.sb td.a { font-weight: 800; min-width: 110px; }
    table.sb td.q { min-width: 80px; } table.sb td.p { min-width: 84px; color: #475569; }
    table.sb .sub { font-size: 11px; color: #6b7280; margin-top: 2px; line-height: 1.6; }
    table.sb .nt { font-size: 11px; color: #a07d1c; margin-top: 2px; }
    table.sb tr { page-break-inside: avoid; }
    tr.sb-date td { border: none; padding: 16px 0 6px; }
    tr.sb-date .cap { display: flex; align-items: center; gap: 12px; }
    tr.sb-date .cap::before, tr.sb-date .cap::after { content: ''; flex: 1; border-top: 2px dotted #cbd5e1; }
    tr.sb-date .cap span { background: #f1f5f9; border: 1.5px solid #cbd5e1; border-radius: 999px; padding: 3px 18px; font-weight: 900; color: #0f2a44; font-size: 13px; white-space: nowrap; }
    tr.sb-inv td { font-size: 11.5px; color: #64748b; font-weight: 800; padding: 7px 8px 2px; border-bottom: none; }
    tr.sb-sum td { background: #fef9c3; font-weight: 900; color: #713f12; }
    tr.sb-sum td:first-child { box-shadow: inset -5px 0 0 #92400e; }
    tr.sb-total td, tr.sb-carry td { background: #e0ecff; font-weight: 900; color: #0f2a44; font-size: 13px; }
    tr.sb-total td:first-child, tr.sb-carry td:first-child { box-shadow: inset -5px 0 0 #0f2a44; }
    tr.sb-pay td { background: #e8f7ee; color: #166534; font-weight: 800; }
    tr.sb-pay td:first-child { box-shadow: inset -5px 0 0 #15803d; }
    tr.sb-ret td { background: #fff1e6; color: #9a3412; font-weight: 800; }
    tr.sb-ret td:first-child { box-shadow: inset -5px 0 0 #ea580c; }
    tr.sb-rest td { background: #dbeafe; font-weight: 900; color: #0f2a44; font-size: 13.5px; }
    tr.sb-rest td:first-child { box-shadow: inset -5px 0 0 #1d4ed8; }
    table.sb .sub.ex { color: #1e3a8a; font-weight: 700; font-size: 11.5px; }
    table.sb td.a { font-size: 13px; }
    .sb-top { display: flex; justify-content: space-between; align-items: center; gap: 14px; border-radius: 14px; padding: 14px 18px; margin: 0 0 14px; border: 2.5px solid; page-break-inside: avoid; }
    .sb-top.owe { background: #eef2f8; border-color: #0f2a44; } .sb-top.cred { background: #f0fdf4; border-color: #15803d; } .sb-top.zero { background: #f8fafc; border-color: #94a3b8; }
    .sb-top .l { font-size: 16px; font-weight: 900; color: #0f2a44; } .sb-top .w { font-size: 12px; color: #475569; margin-top: 3px; }
    .sb-top .m { font-size: 11.5px; color: #64748b; margin-top: 4px; font-weight: 700; }
    .sb-top .v { font-size: 30px; font-weight: 900; white-space: nowrap; } .sb-top.owe .v { color: #0f2a44; } .sb-top.cred .v { color: #15803d; } .sb-top.zero .v { color: #64748b; }
    tr.sb-carry td.a .ow { color: #0f2a44; } tr.sb-carry td.a .cr { color: #15803d; } tr.sb-carry td.a .zr { color: #64748b; }
    tr.sb-carry td.a { white-space: nowrap; }
    tr.sb-empty td { text-align: center; color: #94a3b8; padding: 22px; }
    .sb-final { margin-top: 16px; border: 2.5px solid #0f2a44; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; gap: 12px; page-break-inside: avoid; }
    .sb-final .l { font-size: 15px; font-weight: 800; color: #0f2a44; }
    .sb-final .w { font-size: 12px; color: #475569; margin-top: 3px; }
    .sb-final .v { font-size: 25px; font-weight: 900; white-space: nowrap; }
    .sb-final .v.owe { color: #0f2a44; } .sb-final .v.cred { color: #15803d; } .sb-final .v.zero { color: #64748b; }
    .sb-sign { display: flex; justify-content: space-between; margin-top: 30px; font-size: 12px; color: #475569; page-break-inside: avoid; }
    .sb-sign div { width: 40%; border-top: 1px dashed #94a3b8; padding-top: 6px; text-align: center; }
    @media screen {
      html { background: #fff; }
      body { padding: 10mm 11mm 8mm; max-width: 210mm; margin: 0 auto; }
      tr[data-key] { cursor: pointer; }
      tr[data-key]:hover td { filter: brightness(.96); }
    }
  `,

  _period: (D) => D.range.label,

  html: (id, o) => {
    const D = StatementBook.data(id, o);
    if (!D) return '';
    const S = Core.get(), B = StatementBook, M = B.M, E = (s) => UI.esc(s == null ? '' : String(s));
    const { c, sup } = D;
    const totalsOnly = D.opts.mode === 'totals';
    const prefs0 = B.prefs();
    const now = new Date().toISOString();
    const meta = `<div><b>تاريخ الكشف:</b> ${E(B.dayLabel(now))}</div><div><b>الفترة:</b> ${E(B._period(D))}</div>`;
    const ex = prefs0.explain !== false;
    const row = (cls, desc, q, p, a, key, sub, note, exl) => `<tr class="${cls}"${key ? ` data-key="${E(key)}"` : ''}>
        <td>${desc}${sub ? `<div class="sub">${E(sub)}</div>` : ''}${note ? `<div class="nt">📝 ${E(note)}</div>` : ''}${ex && exl ? `<div class="sub ex">${E(exl)}</div>` : ''}</td>
        <td class="q">${E(q)}</td><td class="p">${E(p)}</td><td class="a">${E(a)}</td></tr>`;
    let body = '';
    /* V17: الرصيد الافتتاحى والباقى من قبل الفترة بيقولوا عليه ولا له (متبقى عليه • له عندنا • خالص) */
    const balCell = (rb) => `<span class="${rb > 0.01 ? 'ow' : rb < -0.01 ? 'cr' : 'zr'}">${E(B.balText(rb))}</span>`;
    const carryRow = (title, rb, sub, key, note) => `<tr class="sb-carry"${key ? ` data-key="${E(key)}"` : ''}><td><b>${title}</b>${sub ? `<div class="sub">${E(sub)}</div>` : ''}${note ? `<div class="nt">📝 ${E(note)}</div>` : ''}</td><td class="q"></td><td class="p"></td><td class="a">${balCell(rb)}</td></tr>`;
    if (Math.abs(D.carried) > 0.01) body += carryRow('الباقى من قبل الفترة', D.carried, D.carried > 0 ? 'كان عليه قبل بداية الفترة' : 'كان له عندنا قبل بداية الفترة');
    D.openings.forEach(op => { body += carryRow('📌 الرصيد الافتتاحى', op.rb, op.rb > 0.01 ? 'كان عليه قبل أول تعامل' : op.rb < -0.01 ? 'كان له عندنا قبل أول تعامل' : '', op.key, op.note); });
    D.days.forEach(d => {
      body += `<tr class="sb-date"><td colspan="4"><div class="cap"><span>${E(d.label)}</span></div></td></tr>`;
      d.adds.forEach(a => {
        if (a.kind === 'inv' && !totalsOnly && a.lines.length) {
          body += `<tr class="sb-inv" data-key="${E(a.key)}"><td colspan="4">${E(a.title)}${a.note ? ` — 📝 ${E(a.note)}` : ''}</td></tr>`;
          a.lines.forEach(l => { body += row('sb-item', E(l.desc), l.qty, l.price, l.amount, a.key); });
        } else if (a.kind === 'inv') {
          body += row('sb-item', `<b>${E(a.title)}</b>`, a.count ? `${a.count} ${a.count === 1 ? 'صنف' : a.count === 2 ? 'صنفين' : 'أصناف'}` : '', '', M(a.amount), a.key, '', a.note);
        } else {
          body += row('sb-item', `<b>${E(a.title)}</b>`, '', '', M(a.amount), a.key, a.sub, a.note);
        }
      });
      if (d.invCount > 0) body += row('sb-sum', d.allInv ? '🧾 مجموع فواتير اليوم' : '🧾 مجموع اللى اتضاف اليوم', '', '', M(d.addSum));
      if (d.adds.length) body += row('sb-total', '<b>الإجمالى</b>', '', '', D.totText(d.totalAfterAdds), '', '', '', d.exAdd);
      d.downs.forEach(x => { body += row(x.kind === 'ret' ? 'sb-ret' : 'sb-pay', `<b>${E(x.title)}</b>`, '', '', x.amountText, x.key, x.sub, x.note); });
      if (d.downs.length) body += row('sb-rest', '<b>الباقى</b>', '', '', D.totText(d.totalAfterDowns), '', '', '', d.exDown);
    });
    if (!D.days.length && !D.openings.length) body += `<tr class="sb-empty"><td colspan="4">مفيش حركات فى الفترة دى</td></tr>`;
    const fin = D.final;
    const finCls = fin > 0.01 ? 'owe' : fin < -0.01 ? 'cred' : 'zero';
    const until = D.range.to ? B.dayLabel(D.range.to.toISOString()) : 'النهارده';
    const words = Math.abs(fin) > 0.01 ? Explain.words(Math.abs(fin)) : 'لا عليه ولا ليه';
    const prefs = prefs0;
    /* 📌 V17: الحالة النهائية فوق فى مربع لوحدها — من غير ما تقلّب الكشف للآخر */
    const fromTxt = D.range.start > 0 ? 'من أول الفترة' : 'من أول التعامل';
    const top = `
      <div class="sb-top ${finCls}">
        <div><div class="l">📌 الحالة النهائية لحد ${E(until)}</div><div class="w">${E(words)}</div>
          <div class="m">${Math.abs(D.carried) > 0.01 ? `الباقى من قبل الفترة ${E(D.totText(D.carried))} • ` : ''}${fromTxt}: اتضاف ${E(M(D.adds))} • ${E(D.downWord)} ${E(M(D.downs))}</div>
          ${D.due && fin > 0.01 && !D.range.to ? `<div class="m">⏳ ميعاد السداد: ${E(B.dayLabel(D.due.dueDate))}</div>` : ''}</div>
        <div class="v">${E(B.balText(fin))}</div>
      </div>`;
    return B.digitsHTML(`
      ${PrintKit.header('كشف حساب', meta)}
      <div class="pk-box">
        <div><span class="k">${sup ? 'المورد:' : 'السيد:'}</span> <span class="nm">${E(c.name)}</span></div>
        ${c.phone ? `<div><span class="k">الموبايل:</span> <b dir="ltr">${E(c.phone)}</b></div>` : ''}
        ${c.address ? `<div><span class="k">العنوان:</span> <b>${E(c.address)}</b></div>` : ''}
      </div>
      ${top}
      <div class="sb-wrap"><table class="sb">
        <thead><tr><th>البيان</th><th>الكمية</th><th>سعر القطعة</th><th>المبلغ</th></tr></thead>
        <tbody>${body}</tbody></table></div>
      <div class="sb-final">
        <div><div class="l">📌 النهائى لحد ${E(until)}</div><div class="w">${E(words)}</div></div>
        <div class="v ${finCls}">${E(B.balText(fin))}</div>
      </div>
      ${D.due && fin > 0.01 && !D.range.to ? `<div class="pk-due">⏳ ميعاد السداد المتفق عليه: ${E(B.dayLabel(D.due.dueDate))}</div>` : ''}
      ${prefs.sign !== false ? `<div class="sb-sign"><div>${sup ? 'توقيع المورد' : 'توقيع العميل'}</div><div>توقيع وختم المعرض</div></div>` : ''}
      <div class="pk-thanks">شكراً لثقتكم فى ${E(S.settings.showroomName || '')}</div>`, prefs.digits);
  },

  /* 🔢 V17: أرقام الكشف عربى ١٢٣ (الافتراضى) أو إنجليزى 123.
     رقم الموبايل والتليفون (dir="ltr") بيفضل إنجليزى — عشان يتنسخ ويتكلّم. */
  AR: '٠١٢٣٤٥٦٧٨٩',
  /* أى رقم 7 خانات أو أكتر (موبايل، محفظة، حساب) بيفضل إنجليزى عشان يتنسخ صح */
  digitsText: (t) => String(t).replace(/\d[\d,.]*/g, (n) => /\d{7,}/.test(n.replace(/[,.]/g, '')) && !/[,.]/.test(n) ? n
    : n.replace(/(\d),(?=\d)/g, '$1٬').replace(/(\d)\.(?=\d)/g, '$1٫').replace(/\d/g, d => StatementBook.AR[d])),
  digitsHTML: (html, mode) => {
    if ((mode || StatementBook.prefs().digits) !== 'ar') return html;
    const keep = [];
    // العلامة من حروف مش أرقام عشان التحويل مايلمسهاش
    html = html.replace(/(<[^>]*dir="ltr"[^>]*>)([^<]*)/g, (m, a, b) => { keep.push(b); return a + '\u0001' + String.fromCharCode(0xE000 + keep.length - 1) + '\u0002'; });
    html = html.replace(/>([^<]+)</g, (m, t) => '>' + StatementBook.digitsText(t) + '<');
    return html.replace(/\u0001([\uE000-\uF8FF])\u0002/g, (m, ch) => keep[ch.charCodeAt(0) - 0xE000]);
  },

  /* ⚙️ كارت "📒 كشف الحساب" فى الإعدادات */
  settingsHTML: () => {
    const p = StatementBook.prefs();
    const sw = (on, fn) => `<label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="${fn}"><span class="slider"></span></label>`;
    return `
      <p class="text-sm text-gray-500 mb-3">شكل الكشف اللى بيتعرض ويتطبع ويتحفظ PDF ويتبعت واتساب — لكل العملاء والموردين. (أرقامه عربى ولا إنجليزى: من كارت "🔢 لغة كتابة الأرقام")</p>
      <div class="perm-row"><div class="perm-info"><span class="perm-name">🧮 تفسير الإجمالى</span><span class="perm-desc">تحت كل "الإجمالى" و"الباقى" سطر صغير: فواتير اليوم 900 ج + رصيد قديم 100 ج</span></div>
        ${sw(p.explain !== false, 'StatementBook.setPrefs({explain:this.checked})')}</div>
      <div class="perm-row"><div class="perm-info"><span class="perm-name">✍️ سطر توقيع العميل</span><span class="perm-desc">تحت الكشف: توقيع العميل • توقيع وختم المعرض</span></div>
        ${sw(p.sign !== false, 'StatementBook.setPrefs({sign:this.checked})')}</div>
      <div class="grid grid-cols-2 gap-3 mt-3">
        <div><label class="form-label">📅 الفترة الافتراضية</label>
          <select class="form-select" onchange="StatementBook.setPrefs({period:this.value})">${StatementBook.PERIODS.filter(x => x[0] !== 'custom').map(([k, l]) => `<option value="${k}" ${p.period === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div><label class="form-label">📊 الشكل الافتراضى</label>
          <select class="form-select" onchange="StatementBook.setPrefs({style:this.value})"><option value="book" ${p.style !== 'table' ? 'selected' : ''}>📒 دفتر</option><option value="table" ${p.style === 'table' ? 'selected' : ''}>📊 جدول</option></select></div>
      </div>`;
  },

  /* الجدول القديم (للى عاوزه) أو الدفتر */
  body: (id, o) => {
    o = Object.assign({}, StatementBook.prefs(), o || {});
    if (o.style === 'table') {
      const D = StatementBook.data(id, o);
      const from = D && D.range.from ? StatementBook.dayKey(D.range.from.toISOString()) : null;
      return Print.statementHTML(id, from ? { from } : {});
    }
    return StatementBook.html(id, o);
  },
  page: (id, o) => PrintKit.page(StatementBook.body(id, o), { title: StatementBook.fileName(id), css: StatementBook.CSS }),

  fileName: (id) => {
    const c = Idx.person(id);
    return `${c ? c.name : id} - ${StatementBook.dayKey(new Date().toISOString())}`;
  },

  /* ---------- 🖨️ 💾 📂 ---------- */
  print: (id, o) => PrintKit.print(StatementBook.body(id, o), { title: StatementBook.fileName(id), css: StatementBook.CSS }),
  pdf: (id, o, x) => PrintKit.pdf(StatementBook.body(id, o), StatementBook.fileName(id), Object.assign({ folder: StatementBook.FOLDER, css: StatementBook.CSS, overwrite: true }, x || {})),

  /* ⚡ بيتجهّز فى الخلفية أول ما الكشف يتفتح — عشان السحب يبقى جاهز على طول */
  _ready: null,      // { id, sig, path }
  _busy: null,
  sig: (id, o) => JSON.stringify([id, o && o.period, o && o.from, o && o.to, o && o.mode, o && o.style, Core.get().contactLedger && Core.get().contactLedger.length, (Core.get().supplierLedger || []).length]),
  prepare: async (id, o) => {
    if (!PrintKit.canPDF()) return null;
    const sig = StatementBook.sig(id, o);
    if (StatementBook._ready && StatementBook._ready.sig === sig) return StatementBook._ready;
    if (StatementBook._busy && StatementBook._busy.sig === sig) return StatementBook._busy.p;
    const p = StatementBook.pdf(id, o, { silent: true }).then(r => {
      StatementBook._busy = null;
      if (r && r.ok) { StatementBook._ready = { id, sig, path: r.path }; return StatementBook._ready; }
      return null;
    }).catch(() => { StatementBook._busy = null; return null; });
    StatementBook._busy = { sig, p };
    return p;
  },
  readyPath: (id, o) => (StatementBook._ready && StatementBook._ready.sig === StatementBook.sig(id, o)) ? StatementBook._ready.path : null,

  /* 📄 السحب: لازم يتنادى من dragstart نفسه (Electron startDrag) */
  dragStart: (ev, id, o) => {
    const p = StatementBook.readyPath(id, o);
    if (!p || !(window.egycode && window.egycode.startDrag)) {
      if (ev) ev.preventDefault();
      UI.toast(PrintKit.canPDF() ? '⏳ الكشف لسه بيتجهّز — ثانية واحدة' : '📄 السحب بيشتغل فى نسخة الكمبيوتر بس — استخدم "حفظ PDF"', 'info');
      return false;
    }
    ev.preventDefault();
    window.egycode.startDrag(p);
    return true;
  },

  /* نص الرسالة اللى بتروح مع الكشف */
  caption: (id, o) => {
    const D = StatementBook.data(id, o); if (!D) return '';
    const t = `📒 كشف حسابك لحد النهارده\n${D.range.label}\nالنهائى: *${StatementBook.balText(D.final)}*\nالكشف مرفق PDF 👇`;
    return StatementBook.prefs().digits === 'ar' ? StatementBook.digitsText(t) : t;
  },

  /* 🖥️ العرض جوه البرنامج: إطار بنفس صفحة الطباعة بالظبط */
  mount: (host, id, o, onRow) => {
    if (!host) return;
    let f = host.querySelector('iframe.sb-frame');
    if (!f) {
      host.innerHTML = '';
      f = document.createElement('iframe');
      f.className = 'sb-frame';
      f.setAttribute('title', 'كشف الحساب');
      f.style.cssText = 'width:100%;border:0;background:#fff;display:block;min-height:420px;';
      host.appendChild(f);
    }
    const doc = f.contentDocument || (f.contentWindow && f.contentWindow.document);
    if (!doc) return;
    doc.open(); doc.write(StatementBook.page(id, o)); doc.close();
    const fit = () => { try { f.style.height = Math.max(420, (doc.documentElement.scrollHeight || doc.body.scrollHeight || 0) + 8) + 'px'; } catch (_) {} };
    fit(); setTimeout(fit, 150); setTimeout(fit, 600);
    if (doc.fonts && doc.fonts.ready && doc.fonts.ready.then) doc.fonts.ready.then(fit, () => {});
    doc.addEventListener('click', (e) => {
      const tr = e.target && e.target.closest ? e.target.closest('tr[data-key]') : null;
      if (tr && typeof onRow === 'function') onRow(tr.getAttribute('data-key'));
    });
  }
};

if (typeof window !== 'undefined') window.StatementBook = StatementBook;
