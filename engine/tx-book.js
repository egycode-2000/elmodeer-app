/* ============================================================
   📒 tx-book.js — سجل الحركات: كل اللى حصل فى المعرض فى قايمة واحدة
   ============================================================
   مشترك بين البرنامج و«المدير موبايل» (بيتنسخ للتطبيق بـ publish-app.sh)
   — من غير أى شاشة (DOM) هنا.

   الأنواع (التبويبات):
     sale  🧾 بيع           ← S.invoices (بعد التعديل: InvoiceBook.view)
     ret   ↩️ مرتجع          ← S.returns
     pur   📦 شراء           ← S.supplies + مرتجع الشراء S.purchaseReturns
     pay   💵 تحصيل ودفع     ← الكشف الموحّد: داخل (تحصيل • عربون • استلمنا) • خارج (سداد مورد • صرف لعميل • اديناله)
     tr    🔁 تحويل          ← cashMoves (transfer-out + transfer-in + الرسوم)
     dep   ➕ إيداع          ← Deposits.all (V20.6 — «فلوس لازم ترجع» مكانها «تحصيل ودفع»)
     exp   💸 مصروف          ← S.expenses (من غير «توريد بضاعة» — ده سداد مورد بيظهر فى «تحصيل ودفع»)

   ⚖️ الأرقام: مفيش هنا حسبة جديدة لأى رقم ليه مصدر —
     المبيعات SalesBook.total • المرتجعات والمصروفات ProfitLedger.summary •
     باقى الفاتورة InvoiceBook.remaining • دخل وخرج الخزن CashLedger.summary.
     الجديد بس (ومصدره الوحيد هنا): إجمالى المشتريات فى فترة TxBook.purchases •
     الداخل والخارج من «تحصيل ودفع» TxBook.payTotals.
   🚫 التحصيل والتحويل مابيتعدّلوش — بيتلغوا بحركة عكسية (قرار أحمد 18 ديسمبر).
   ============================================================ */
'use strict';

const TxBook = {
  TYPES: {
    sale: { label: 'بيع', icon: '🧾' },
    ret:  { label: 'مرتجع', icon: '↩️' },
    pur:  { label: 'شراء', icon: '📦' },
    pay:  { label: 'تحصيل ودفع', icon: '💵' },
    tr:   { label: 'تحويل', icon: '🔁' },
    dep:  { label: 'إيداع', icon: '➕' },
    exp:  { label: 'مصروف', icon: '💸' }
  },
  ORDER: ['sale', 'ret', 'pur', 'pay', 'tr', 'dep', 'exp'],

  _r: (n) => Math.round((parseFloat(n) || 0) * 100) / 100,
  _S: () => Core.get(),
  _name: (id) => {
    if (!id) return null;
    const p = (typeof Idx !== 'undefined' && Idx.person) ? Idx.person(id) : (TxBook._S().customers || []).find(c => c.id === id);
    return p || null;
  },
  _method: (id) => (id && id !== 'external') ? PayMethods.shortName(id) : (id === 'external' ? 'دفع خارجى' : ''),

  /* ---------- 📅 الفترات ---------- */
  day: (iso) => Core.localDate(iso),
  _shift: (n) => { const d = new Date(); d.setDate(d.getDate() + n); return Core.localDate(d.toISOString()); },
  /* الأسبوع فى مصر بيبدأ السبت */
  PRESETS: {
    today:     { label: 'النهارده', range: () => { const t = Core.todayLocal(); return [t, t]; } },
    yesterday: { label: 'امبارح', range: () => { const y = TxBook._shift(-1); return [y, y]; } },
    week:      { label: 'الأسبوع ده', range: () => { const back = (new Date().getDay() + 1) % 7; return [TxBook._shift(-back), Core.todayLocal()]; } },
    month:     { label: 'الشهر ده', range: () => { const t = Core.todayLocal(); return [t.slice(0, 8) + '01', t]; } },
    lastMonth: { label: 'الشهر اللى فات', range: () => {
      const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1);
      const first = Core.localDate(d.toISOString());
      const end = new Date(); end.setDate(0);
      return [first, Core.localDate(end.toISOString())];
    } }
  },
  /* from و to = «YYYY-MM-DD» باليوم المحلى (منتصف الليل عندنا مش UTC) */
  between: (from, to) => (iso) => {
    if (!iso) return false;
    const d = Core.localDate(iso);
    if (!d) return false;
    return (!from || d >= from) && (!to || d <= to);
  },
  /* الوردية: من فتحها لحد قفلها (أو دلوقتى) */
  shiftRange: (sh) => {
    if (!sh) return () => false;
    const a = new Date(sh.openedAt).getTime(), b = sh.closedAt ? new Date(sh.closedAt).getTime() : Infinity;
    return (iso) => { const t = new Date(iso).getTime(); return t >= a && t <= b; };
  },

  /* ---------- 🔎 البحث ---------- */
  /* بيوحّد الحروف (أ إ آ ← ا • ة ← ه • ى ← ي) والأرقام الهندى ← عادى، ويشيل الفواصل من الأرقام */
  norm: (s) => String(s == null ? '' : s).toLowerCase()
    .replace(/[\u0660-\u0669]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (c) => String(c.charCodeAt(0) - 0x06F0))
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/(\d),(?=\d{3})/g, '$1').replace(/\s+/g, ' ').trim(),
  _hay: (parts) => TxBook.norm(parts.filter(x => x !== null && x !== undefined && x !== '').join(' | ')),
  match: (row, q) => {
    const nq = TxBook.norm(q).replace(/^#/, '');
    if (!nq) return true;
    // رقم لوحده: المبلغ بالظبط أو جزء من الموبايل أو رقم الحركة
    if (/^\d+(\.\d+)?$/.test(nq)) {
      const n = parseFloat(nq);
      if (Math.abs((row.amount || 0) - n) < 0.005) return true;
      if (String(row.no) === nq) return true;
      if (nq.length >= 4 && TxBook.norm(row.phone).includes(nq)) return true;
      return row.hay.includes(nq);
    }
    return nq.split(' ').every(w => row.hay.includes(w));
  },

  /* ---------- 🧱 الحركات ---------- */
  _sale: (S) => (S.invoices || []).map(raw => {
    const v = (typeof InvoiceBook !== 'undefined') ? InvoiceBook.view(raw) : raw;
    const c = TxBook._name(v.customerId);
    const left = (typeof InvoiceBook !== 'undefined') ? InvoiceBook.remaining(raw) : 0;
    const items = Bundles.view(v.items).map(l => l.name).filter(Boolean), all = (v.items || []).map(l => l.name).join(' ');   // 🎁 V20.6
    const method = (v.payments || []).filter(p => p.amount > 0).map(p => TxBook._method(p.methodId)).filter(Boolean).join(' + ') || (v.paid > 0 ? 'كاش' : 'آجل');
    const party = c ? c.name : (v.customerName || 'عميل نقدى');
    return {
      t: 'sale', key: 'sale:' + raw.id, id: raw.id, no: raw.id, date: v.date, party, partyId: v.customerId || 0, phone: c ? (c.phone || '') : '',
      desc: items.slice(0, 3).join(' + ') + (items.length > 3 ? ` (+${items.length - 3})` : ''),
      amount: TxBook._r(v.total), paid: TxBook._r(v.paid), left: TxBook._r(left), method, by: v.by || '',
      mids: (v.payments || []).filter(p => p.amount > 0).map(p => p.methodId),
      tags: [v.edited ? 'معدّلة' : '', v.exchangeId ? 'تبديل' : '', v.fromLayaway ? 'من حجز' : ''].filter(Boolean),
      shiftId: raw.shiftId,
      hay: TxBook._hay([raw.id, '#' + raw.id, party, c && c.phone, items.join(' '), all, TxBook._r(v.total), method, v.by, v.note])
    };
  }),

  _ret: (S) => (S.returns || []).map(r => {
    const c = TxBook._name(r.customerId);
    const items = Bundles.view(r.items).map(l => l.name).filter(Boolean), all = (r.items || []).map(l => l.name).join(' ');
    const method = r.mode === 'exchange' ? 'تبديل' : r.refundMethod ? 'رجعت للعميل ' + TxBook._method(r.refundMethod) : 'اتخصم من حسابه';
    const party = c ? c.name : (r.customerName || 'عميل نقدى');
    return {
      t: 'ret', key: 'ret:' + r.id, id: r.id, no: r.id, date: r.date, party, partyId: r.customerId || 0, phone: c ? (c.phone || '') : '',
      desc: items.join(' + ') + (r.invoiceId ? ` — من فاتورة #${r.invoiceId}` : '') + (r.restock === false ? ' — تالف' : ''),
      amount: TxBook._r(r.amount), method, invoiceId: r.invoiceId || null, by: r.by || '', mids: r.refundMethod ? [r.refundMethod] : [],
      tags: [r.restock === false ? 'تالف' : 'رجع المخزن'], shiftId: r.shiftId,
      hay: TxBook._hay([r.id, party, c && c.phone, items.join(" "), all, TxBook._r(r.amount), r.invoiceId ? '#' + r.invoiceId : '', r.reason, r.note, method])
    };
  }),

  _pur: (S) => {
    const sup = (S.supplies || []).map(x => {
      const c = TxBook._name(x.supplierId);
      const items = (x.items || []).map(l => l.name).filter(Boolean);
      if (!items.length && x.productName) items.push(x.productName);
      const party = x.supplierName || (c ? c.name : '');
      const paid = TxBook._r(x.paid);
      return {
        t: 'pur', sub: 'buy', key: 'pur:' + x.id, id: x.id, no: x.id, date: x.date, party, partyId: x.supplierId || 0, phone: c ? (c.phone || '') : '',
        desc: items.slice(0, 3).join(' + ') + (items.length > 3 ? ` (+${items.length - 3})` : ''),
        amount: TxBook._r(x.total), paid, method: paid > 0 ? `اتدفع وقتها ${Explain.money(paid)} ${TxBook._method(x.payMode)}`.trim() : 'على الحساب',
        by: x.userId || '', tags: [], mids: paid > 0 && x.payMode ? [x.payMode] : [],
        hay: TxBook._hay([x.id, party, c && c.phone, items.join(' '), TxBook._r(x.total), x.note])
      };
    });
    const prets = (S.purchaseReturns || []).map(r => {
      const c = TxBook._name(r.supplierId);
      const items = (r.items || []).map(l => l.name).filter(Boolean);
      const party = r.supplierName || (c ? c.name : '');
      return {
        t: 'pur', sub: 'pret', key: 'pret:' + r.id, id: r.id, no: r.id, date: r.date, party, partyId: r.supplierId || 0, phone: c ? (c.phone || '') : '',
        desc: 'مرتجع شراء: ' + items.join(' + ') + (r.supplyId ? ` — من فاتورة شراء #${r.supplyId}` : ''),
        amount: TxBook._r(r.total), method: r.settle === 'cash' ? 'استلمنا فلوس ' + TxBook._method(r.method) : 'اتخصم من حسابه', by: r.by || '', tags: ['مرتجع شراء'], mids: r.settle === 'cash' && r.method ? [r.method] : [],
        hay: TxBook._hay([r.id, party, c && c.phone, items.join(' '), TxBook._r(r.total), 'مرتجع شراء', r.note])
      };
    });
    return sup.concat(prets);
  },

  /* 💵 تحصيل ودفع — من الكشف الموحّد (عشان الإلغاء بالحركة العكسية يشتغل من نفس المكان) */
  PAY_IN: { collect: 'تحصيل', deposit: 'عربون', loanIn: 'استلمنا منه (بدون بضاعة)', payment: 'دفعة' },
  PAY_OUT: { pay: 'صرف لعميل', loanOut: 'اديناله (بدون بضاعة)' },
  _moveOf: (S, e) => {
    const M = S.cashMoves || [];
    if (e.moveId) return M.find(m => m.id === e.moveId) || null;
    if (e.refType === 'cashMove' && e.refId) return M.find(m => m.id === e.refId) || null;
    return null;
  },
  _payRow: (S, src, e, dir, kindLabel) => {
    const cid = src === 'supplier' ? e.supplierId : e.contactId;
    const c = TxBook._name(cid);
    const mv = TxBook._moveOf(S, e);
    const method = mv ? (mv.methodId ? TxBook._method(mv.methodId) : 'دفع خارجى') : '';
    const amount = TxBook._r((e.debit || 0) + (e.credit || 0));
    const party = c ? c.name : '';
    return {
      t: 'pay', sub: dir, key: `${src}:${e.id}`, src, id: e.id, no: (dir === 'in' ? 'ت-' : 'د-') + e.id, date: e.date, party, partyId: cid || 0,
      phone: c ? (c.phone || '') : '', desc: e.description && TxBook.norm(e.description).startsWith(TxBook.norm(kindLabel)) ? e.description : `${kindLabel}${e.description ? ' — ' + e.description : ''}`, kind: e.type,
      amount, method, by: e.userId || '', note: e.note || '', mids: mv ? [mv.methodId || 'external'] : [], cancelled: e.cancelled || null, invoiceId: e.refType === 'invoice' ? e.refId : null,
      tags: [dir === 'in' ? 'داخل' : 'خارج'], shiftId: mv ? mv.shiftId : undefined,
      hay: TxBook._hay([e.id, party, c && c.phone, kindLabel, e.description, amount, method, e.note, e.userId])
    };
  },
  _pay: (S) => {
    const rows = [];
    (S.contactLedger || []).forEach(e => {
      if (!e || e.refType === 'reversal' || e.type === 'reversal') return;
      if (e.type === 'payment' && ['invoice', 'invoiceEdit'].includes(e.refType)) return;   // جزء من الفاتورة أو تعديلها
      if (e.type === 'pay' && ['return', 'invoiceEdit', 'supply'].includes(e.refType)) return; // جزء من مرتجع أو تعديل أو توريد
      if (TxBook.PAY_IN[e.type]) rows.push(TxBook._payRow(S, 'contact', e, 'in', TxBook.PAY_IN[e.type]));
      else if (TxBook.PAY_OUT[e.type]) rows.push(TxBook._payRow(S, 'contact', e, 'out', TxBook.PAY_OUT[e.type]));
    });
    (S.supplierLedger || []).forEach(e => {
      if (!e || e.refType === 'reversal' || e.type !== 'payment') return;
      rows.push(TxBook._payRow(S, 'supplier', e, 'out', 'سداد لمورد'));
    });
    return rows;
  },

  /* 🔁 التحويل = حركة خارجة + حركة داخلة + الرسوم (PayMethods.transferParts) */
  _tr: (S) => (S.cashMoves || []).filter(m => m.kind === 'transfer-out').map(m => {
    const p = PayMethods.transferParts(m);
    const from = TxBook._method(m.methodId), to = p.inn ? TxBook._method(p.inn.methodId) : '؟';
    const note = String(m.description || '').split(' — ').slice(1).join(' — ');
    return {
      t: 'tr', key: 'tr:' + m.id, id: m.id, no: m.id, date: m.date, party: '', partyId: 0, phone: '',
      desc: `من ${from} ← ${to}${note ? ' — ' + note : ''}`, amount: TxBook._r(m.amount),
      method: p.fee ? `رسوم ${Explain.money(p.fee.amount)} (مصروف)` : 'من غير رسوم', fee: p.fee ? TxBook._r(p.fee.amount) : 0,
      fromId: m.methodId, toId: p.inn ? p.inn.methodId : null, mids: [m.methodId, p.inn ? p.inn.methodId : null].filter(Boolean), cancelled: m.cancelled || (m.reversedBy ? { reason: '' } : null), tags: [], shiftId: m.shiftId,
      hay: TxBook._hay([m.id, 'تحويل', from, to, note, TxBook._r(m.amount)])
    };
  }),

  /* ➕ V20.6: الإيداعات (البند من Deposits) */
  _dep: () => (typeof Deposits === 'undefined' ? [] : Deposits.all()).map(m => {
    const k = Deposits.kindOf(m), mid = m.methodId || 'cash', method = TxBook._method(mid);
    const note = m.note || (k === 'none' ? String(m.description || '') : '');
    return {
      t: 'dep', sub: k, key: 'dep:' + m.id, id: m.id, no: m.id, date: m.date, party: '', partyId: 0, phone: '',
      desc: `${Deposits.icon(k)} ${Deposits.label(k)}${note ? ' — ' + note : ''}`, amount: TxBook._r(m.amount), method, by: m.by || '', note: m.note || '', mids: [mid],
      cancelled: m.cancelled || (m.reversedBy ? { reason: '' } : null), tags: k === 'none' ? ['محتاج بند'] : [], shiftId: m.shiftId,
      hay: TxBook._hay([m.id, 'إيداع', Deposits.label(k), note, method, TxBook._r(m.amount), m.by])
    };
  }),

  _exp: (S) => (S.expenses || []).filter(x => x && x.kind !== 'stock').map(x => {
    const personal = x.kind === 'personal';
    return {
      t: 'exp', sub: personal ? 'personal' : 'business', key: 'exp:' + x.id, id: x.id, no: x.id, date: x.date, party: x.payee || '', partyId: 0, phone: '',
      desc: `${personal ? 'مسحوبات صاحب المعرض' : (x.bucket || 'مصروف')}${x.reason ? ' — ' + x.reason : ''}`,
      amount: TxBook._r(x.amount), method: TxBook._method(x.payMethod || 'cash'), by: x.by || '', mids: [x.payMethod || 'cash'],
      cancelled: x.cancelled || null, tags: personal ? ['مسحوبات'] : [], shiftId: x.shiftId,
      hay: TxBook._hay([x.id, x.bucket, x.reason, x.payee, TxBook._r(x.amount), personal ? 'مسحوبات' : 'مصروف'])
    };
  }),

  /* كل الحركات — الأحدث فوق
     opts: { types: ['sale',...] • inRange: (iso)=>bool • q: نص البحث • sub: 'in'|'out' للتحصيل • method: طريقة الدفع } */
  rows: (opts) => {
    opts = opts || {};
    const S = TxBook._S();
    const want = opts.types && opts.types.length ? opts.types : TxBook.ORDER;
    let out = [];
    want.forEach(t => { const fn = TxBook['_' + t]; if (fn) out = out.concat(fn(S)); });
    if (opts.inRange) out = out.filter(r => opts.inRange(r.date));
    if (opts.sub) out = out.filter(r => !r.sub || r.sub === opts.sub);
    if (opts.method) out = out.filter(r => (r.mids || []).some(m => (m === 'safe' ? 'cash' : m) === opts.method));
    if (opts.q) out = out.filter(r => TxBook.match(r, opts.q));
    return out.sort((a, b) => new Date(b.date) - new Date(a.date));
  },

  /* عدد كل تبويب (للأرقام الصغيرة جنب الاسم) */
  counts: (rows) => {
    const c = { all: rows.length };
    TxBook.ORDER.forEach(t => { c[t] = 0; });
    rows.forEach(r => { c[r.t] = (c[r.t] || 0) + 1; });
    return c;
  },

  /* ---------- 🔢 الأرقام (من المصادر المركزية) ---------- */
  /* 📦 المصدر الوحيد لإجمالى المشتريات فى فترة */
  purchases: (inRange) => {
    const S = TxBook._S(), inR = inRange || (() => true);
    const list = (S.supplies || []).filter(x => inR(x.date));
    const rets = (S.purchaseReturns || []).filter(x => inR(x.date));
    return {
      count: list.length, total: TxBook._r(list.reduce((a, x) => a + (parseFloat(x.total) || 0), 0)),
      paid: TxBook._r(list.reduce((a, x) => a + (parseFloat(x.paid) || 0), 0)),
      retCount: rets.length, retTotal: TxBook._r(rets.reduce((a, x) => a + (parseFloat(x.total) || 0), 0))
    };
  },
  /* 💵 المصدر الوحيد للداخل والخارج فى «تحصيل ودفع» (الملغى مابيتحسبش) */
  payTotals: (inRange) => {
    const live = TxBook.rows({ types: ['pay'], inRange }).filter(r => !r.cancelled);
    const sum = (d) => TxBook._r(live.filter(r => r.sub === d).reduce((a, r) => a + r.amount, 0));
    return { in: sum('in'), out: sum('out'), inCount: live.filter(r => r.sub === 'in').length, outCount: live.filter(r => r.sub === 'out').length };
  },
  kpis: (tab, inRange) => {
    const inR = inRange || (() => true);
    if (tab === 'sale') {
      const invs = SalesBook.invoices().filter(v => inR(v.date));
      const real = (Core.get().invoices || []).filter(v => inR(v.date));
      return [
        { k: 'count', label: 'عدد الفواتير', v: SalesBook.count(invs), plain: true },
        { k: 'total', label: 'إجمالى المبيعات', v: TxBook._r(SalesBook.total(inR)) },
        { k: 'left', label: 'متبقى منها دلوقتى', v: TxBook._r(real.reduce((a, v) => a + InvoiceBook.remaining(v), 0)), tone: 'red' }
      ];
    }
    if (tab === 'ret') {
      const P = ProfitLedger.summary(inR);
      return [
        { k: 'count', label: 'عدد المرتجعات', v: P.returnsCount, plain: true },
        { k: 'total', label: 'قيمة المرتجعات', v: P.returnsTotal, tone: 'red' },
        { k: 'net', label: 'صافى المبيعات بعد المرتجع', v: SalesBook.net(inR) }
      ];
    }
    if (tab === 'pur') {
      const p = TxBook.purchases(inR);
      return [
        { k: 'count', label: 'فواتير الشراء', v: p.count, plain: true },
        { k: 'total', label: 'إجمالى المشتريات', v: p.total },
        { k: 'paid', label: 'اتدفع وقت الشراء', v: p.paid, tone: 'green' },
        { k: 'ret', label: `مرتجع شراء (${p.retCount})`, v: p.retTotal, tone: 'red' }
      ];
    }
    if (tab === 'pay') {
      const p = TxBook.payTotals(inR);
      // ⚠️ الداخل والخارج عمرهم ما يتجمعوا فى رقم واحد
      return [
        { k: 'in', label: `داخل من العملاء (${p.inCount})`, v: p.in, tone: 'green' },
        { k: 'out', label: `خارج للموردين وغيرهم (${p.outCount})`, v: p.out, tone: 'red' }
      ];
    }
    if (tab === 'tr') {
      const r = TxBook.rows({ types: ['tr'], inRange: inR }).filter(x => !x.cancelled);
      return [
        { k: 'count', label: 'عدد التحويلات', v: r.length, plain: true },
        { k: 'total', label: 'إجمالى المحوّل', v: TxBook._r(r.reduce((a, x) => a + x.amount, 0)) },
        { k: 'fee', label: 'رسوم التحويل', v: TxBook._r(r.reduce((a, x) => a + (x.fee || 0), 0)), tone: 'red' }
      ];
    }
    if (tab === 'dep') {
      const D = Deposits.totals(inR);
      return [
        { k: 'owner', label: 'صاحب المعرض حط', v: D.owner, tone: 'green' },
        { k: 'personal', label: 'صاحب المعرض سحب', v: ProfitLedger.summary(inR).personal, tone: 'red' },
        { k: 'income', label: 'إيراد تانى', v: D.income, tone: 'green' }
      ].concat(D.open > 0.004 ? [{ k: 'open', label: 'رصيد أول المدة', v: D.open }] : [])
        .concat(D.none > 0.004 ? [{ k: 'none', label: `من غير بند (${D.noneCount})`, v: D.none }] : []);
    }
    if (tab === 'exp') {
      const P = ProfitLedger.summary(inR);
      return [
        { k: 'exp', label: 'مصروفات الشغل', v: P.expenses, tone: 'red' },
        { k: 'personal', label: 'مسحوبات صاحب المعرض', v: P.personal }
      ];
    }
    // الكل: دخل وخرج الخزن (كل الحسابات) من كشف الخزنة نفسه
    // التحويل بين حساباتنا مش دخل ولا خرج — بيتشال من الرقمين
    const C = CashLedger.summary(inR);
    const P = ProfitLedger.summary(inR);
    const k = (kind, d) => (C.byKind.find(x => x.kind === kind) || {})[d] || 0;
    return [
      { k: 'in', label: 'دخل الخزن', v: TxBook._r(C.totalIn - k('transfer-in', 'in')), tone: 'green' },
      { k: 'out', label: 'خرج من الخزن', v: TxBook._r(C.totalOut - k('transfer-out', 'out')), tone: 'red' },
      { k: 'sales', label: 'المبيعات', v: TxBook._r(SalesBook.total(inR)) },
      { k: 'exp', label: 'المصروفات', v: P.expenses }
    ];
  },

  /* ---------- 📤 Excel (CSV بيتفتح على Excel والعربى سليم) ---------- */
  csv: (rows) => {
    const esc = (v) => { const s = String(v == null ? '' : v).replace(/"/g, '""'); return /[",\n]/.test(s) ? `"${s}"` : s; };
    const head = ['النوع', 'الرقم', 'اليوم', 'الوقت', 'الاسم', 'الموبايل', 'البيان', 'المبلغ', 'الدفع', 'الحالة'];
    const lines = [head.join(',')];
    rows.forEach(r => {
      const d = new Date(r.date);
      const status = r.cancelled ? 'اتلغت' : r.t === 'sale' ? (r.left > 0.009 ? 'متبقى ' + r.left : 'خالص') : (r.sub === 'in' ? 'داخل' : r.sub === 'out' ? 'خارج' : '');
      lines.push([TxBook.TYPES[r.t].label + (r.sub === 'pret' ? ' (مرتجع شراء)' : ''), r.no, Core.localDate(r.date),
        isNaN(d) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        r.party, r.phone, r.desc, r.amount, r.method, status].map(esc).join(','));
    });
    return '\uFEFF' + lines.join('\n');
  }
};

if (typeof window !== 'undefined') window.TxBook = TxBook;
if (typeof module !== 'undefined') module.exports = TxBook;
