/* ============================================================
   invoice-book.js — V19.6: الفاتورة الحالية + تعديل الفواتير + أرقام المبيعات
   ============================================================
   الدستور: مفيش تعديل مباشر (قاعدة 9) — الفاتورة الأصلية وحركاتها
   مابتتغيرش. أى تعديل = «مستند تعديل» جديد (S.invoiceEdits) بتاريخ
   النهارده، فيه الفاتورة قبل وبعد، والفرق سطر بسطر.

   ثلاث دوال مركزية (قاعدة 6):
   • InvoiceBook.current(inv)      ← الفاتورة زى ما هى دلوقتى (الأصل + كل تعديلاتها)
   • InvoiceBook.returnable(...)   ← أقصى كمية تترجع من سطر (الحالية − اللى اترجع)
   • SalesBook.invoices()          ← الفواتير + فروق التعديل بتاريخها، للتقارير والوردية والأرباح

   فرق التعديل للتقارير بيتكتب كسطور موجبة وسالبة بنفس شكل سطور الفاتورة:
   سعر اتغيّر 5 × (100 ← 80) = سطر −5 × 100 + سطر +5 × 80
   ← الكمية الصافية صفر، والمبيعات −100، والتكلفة صفر. فكل تقرير بيجمع
     (الكمية × السعر) و(الكمية × التكلفة) بيطلع الرقم الصح من غير حسبة خاصة.
   ============================================================ */
'use strict';

const InvoiceBook = {
  /* كل المبالغ بالقرش جوه الحسبة، والتقريب مرة واحدة فى الآخر (قاعدة 1 و 2) */
  _p: (x) => Math.round((parseFloat(x) || 0) * 100),
  _m: (p) => Math.round(p) / 100,
  _q: (x) => Math.round((parseFloat(x) || 0) * 1000) / 1000,

  edits: () => { const S = Core.get(); if (!Array.isArray(S.invoiceEdits)) S.invoiceEdits = []; return S.invoiceEdits; },

  _idxKey: '', _idx: null,
  _byInv: () => {
    const all = InvoiceBook.edits();
    const key = all.length + '|' + (all.length ? all[all.length - 1].id : 0);
    if (key === InvoiceBook._idxKey && InvoiceBook._idx) return InvoiceBook._idx;
    const m = new Map();
    all.forEach(e => { if (!m.has(e.invoiceId)) m.set(e.invoiceId, []); m.get(e.invoiceId).push(e); });
    InvoiceBook._idxKey = key; InvoiceBook._idx = m;
    return m;
  },
  editsOf: (invId) => InvoiceBook._byInv().get(invId) || [],
  isEdited: (invId) => InvoiceBook.editsOf(invId).length > 0,

  _inv: (x) => (x && typeof x === 'object') ? x : (Core.get().invoices || []).find(v => v.id === x),

  /* 🧾 الفاتورة الحالية — الأصل + آخر نسخة بعد التعديل
     ترجع: { id, items, total, paid, remaining, edited, editCount, lastEdit } */
  current: (x) => {
    const inv = InvoiceBook._inv(x); if (!inv) return null;
    const eds = InvoiceBook.editsOf(inv.id);
    const last = eds[eds.length - 1];
    const items = last ? last.after.items : (inv.items || []);
    const totalP = items.reduce((a, l) => a + InvoiceBook._p(l.qty * l.sellPrice), 0);
    const paidP = InvoiceBook._p(inv.paid || 0) + eds.reduce((a, e) => a + InvoiceBook._p(e.cashIn || 0) - InvoiceBook._p(e.refund || 0), 0);
    return {
      id: inv.id, inv, items, total: last ? last.after.total : (inv.total || 0),
      itemsTotal: InvoiceBook._m(totalP),
      paid: InvoiceBook._m(paidP), remaining: InvoiceBook._m(Math.max(0, (last ? InvoiceBook._p(last.after.total) : InvoiceBook._p(inv.total || 0)) - paidP)),
      edited: eds.length > 0, editCount: eds.length, lastEdit: last || null
    };
  },

  /* ============================================================
     ⏳ V19.9 (P1-4 + P1-6 + P1-7): «الباقى من الفاتورة» من مصدر واحد
     ============================================================
     التحصيل من صفحة العميل مش مربوط بفاتورة، فالفاتورة كانت بتفضل
     تقول «الباقى 500» بعد ما العميل دفع. القاعدة (قاعدة 18 + موافقة
     صاحب المعرض): أى فلوس مش مربوطة بفاتورة بتتوزّع على **أقدم فاتورة
     الأول** (FIFO). المرتجع على الحساب المربوط بفاتورة بينزل منها هى الأول.
     التوزيع افتراضى (بيتحسب) — مفيش أى سجل بيتعدّل، والكشف زى ما هو.
     ✔️ مجموع «الباقى» لكل فواتير العميل = رصيده (لو عليه) — فحص اتساق.
     ============================================================ */
  _remCache: { key: '', map: null },
  remainingMap: (customerId) => {
    const S = Core.get();
    const sig = customerId + '|' + (S.contactLedger || []).length + '|' + (S.invoices || []).length + '|' + InvoiceBook.edits().length + '|' + (S.returns || []).length;
    const C = InvoiceBook._remCache;
    if (!C.byCust || C.key !== sig.slice(sig.indexOf('|'))) { C.byCust = {}; C.key = sig.slice(sig.indexOf('|')); }
    if (C.byCust[customerId]) return C.byCust[customerId];
    const invs = (S.invoices || []).filter(v => v.customerId === customerId)
      .slice().sort((a, b) => (new Date(a.date) - new Date(b.date)) || (a.id - b.id));
    const own = new Map();
    invs.forEach(v => { const c = InvoiceBook.current(v); own.set(v.id, InvoiceBook._p(c ? c.remaining : 0)); });
    const sumOwn = [...own.values()].reduce((a, n) => a + n, 0);
    const bal = (typeof Balances !== 'undefined') ? Balances.of(customerId) : sumOwn / 100;
    let free = sumOwn - Math.max(0, InvoiceBook._p(bal));   // فلوس مش مربوطة لسه ماتوزعتش
    // 1) المرتجع على الحساب المربوط بفاتورة ← من الفاتورة دى الأول
    (S.returns || []).filter(r => r.customerId === customerId && r.invoiceId && r.mode === 'debt').forEach(r => {
      if (free <= 0 || !own.has(r.invoiceId)) return;
      const take = Math.min(own.get(r.invoiceId), InvoiceBook._p(r.amount || 0), free);
      own.set(r.invoiceId, own.get(r.invoiceId) - take); free -= take;
    });
    // 2) الباقى ← أقدم فاتورة الأول
    for (const v of invs) {
      if (free <= 0) break;
      const take = Math.min(own.get(v.id), free);
      own.set(v.id, own.get(v.id) - take); free -= take;
    }
    const out = new Map([...own].map(([k, n]) => [k, InvoiceBook._m(Math.max(0, n))]));
    C.byCust[customerId] = out;
    return out;
  },
  /** الباقى من الفاتورة دى — الدالة الوحيدة اللى أى شاشة تعرضه منها */
  remaining: (x) => {
    const inv = InvoiceBook._inv(x); if (!inv) return 0;
    if (!inv.customerId) { const c = InvoiceBook.current(inv); return c ? c.remaining : 0; }   // نقدى
    const m = InvoiceBook.remainingMap(inv.customerId);
    return m.has(inv.id) ? m.get(inv.id) : 0;
  },

  /* 🖨️ الفاتورة بشكلها الحالى للطباعة والمعاينة والواتساب (نفس شكل الفاتورة + علامة «معدّلة») */
  view: (x) => {
    const inv = InvoiceBook._inv(x); if (!inv) return inv;
    const cur = InvoiceBook.current(inv);
    const left = InvoiceBook.remaining(inv);   // ⏳ V19.9: الباقى بعد أى تحصيل
    const custBal = (inv.customerId && typeof Balances !== 'undefined') ? Balances.of(inv.customerId) : null;
    if (!cur) return { ...inv, remainingNow: left, custBalNow: custBal };
    const items = InvoiceBook.lines(inv, cur);   // V20.6: كل سطر برقمه (ln)
    if (!cur.edited) return { ...inv, items, remainingNow: left, custBalNow: custBal };
    return { ...inv, items, total: cur.total, paid: cur.paid, remainingNow: left, custBalNow: custBal,
      remainingDebt: Math.max(0, InvoiceBook._m(InvoiceBook._p(inv.oldDebt || 0) + InvoiceBook._p(cur.total) - InvoiceBook._p(cur.paid))),
      edited: true, editedAt: cur.lastEdit.date, editCount: cur.editCount };
  },

  /* مفتاح السطر: رقمه (V20.6) — ولو مالوش رقم: الصنف + الوحدة (المعامل) */
  key: (l) => l.ln ? `#${l.ln}` : `${l.id}|${l.unitKey || ''}|${l.factor || 1}`,
  _keyRet: (l) => `${l.id}|${l.factor || 1}`,

  /* ↩️ اللى اترجع من الفاتورة (مرتجع عادى + تبديل) لكل صنف ووحدة */
  returned: (invId) => {
    const out = {};
    (Core.get().returns || []).forEach(r => {
      if (r.invoiceId !== invId) return;
      (r.items || []).forEach(it => { const k = InvoiceBook._keyRet(it); out[k] = InvoiceBook._q((out[k] || 0) + (it.qty || 0)); });
    });
    return out;
  },
  /* ============================================================
     🔢 V20.6: رقم السطر (ln) — كل سطر فى الفاتورة ليه رقم ثابت
     ============================================================
     قبل كده المرتجع كان بيعرف السطر بالصنف بس، فلو نفس الصنف فى الفاتورة
     بسعرين (لوحده بـ 40، وجوه باكج بـ 36.59) كان بياخد أول سعر للكل.
     الفواتير القديمة: رقم السطر = ترتيبه (الفاتورة الأصلية مابتتغيّرش). */
  lines: (x, cur) => {
    const c = cur || InvoiceBook.current(x); if (!c) return [];
    return (c.items || []).map((l, i) => l.ln ? l : { ...l, ln: i + 1 });
  },
  /* اللى اترجع من كل سطر (بوحدة السطر). المرتجع القديم اللى من غير رقم سطر ← السطر اللى سعره زيه الأول، وبعدين بالترتيب */
  returnedByLine: (invId, lines) => {
    const L = lines || InvoiceBook.lines(invId), q = InvoiceBook._q, out = new Map(L.map(l => [l.ln, 0])), old = [];
    (Core.get().returns || []).forEach(r => {
      if (r.invoiceId !== invId) return;
      (r.items || []).forEach(it => {
        const l = it.ln ? L.find(z => z.ln === it.ln && z.id === it.id) : null;
        if (l) out.set(l.ln, q(out.get(l.ln) + (it.qty || 0) * (it.factor || 1) / (l.factor || 1))); else old.push(it);
      });
    });
    old.forEach(it => {
      const same = L.filter(l => InvoiceBook._keyRet(l) === InvoiceBook._keyRet(it)); if (!same.length) return;
      const near = (l) => Math.abs((l.sellPrice || 0) - (it.sellPrice || 0)) < 0.011 ? 0 : 1;
      let left = it.qty || 0;
      const order = same.slice().sort((a, b) => near(a) - near(b));
      order.forEach(l => { const t = Math.min(left, Math.max(0, (l.qty || 0) - out.get(l.ln))); if (t > 0) { out.set(l.ln, q(out.get(l.ln) + t)); left = q(left - t); } });
      if (left > 0) { const z = order[order.length - 1]; out.set(z.ln, q(out.get(z.ln) + left)); }
    });
    return out;
  },
  /* أقصى كمية تترجع من صنف فى فاتورة = كميته فى الفاتورة الحالية − اللى اترجع منه
     ln (اختيارى) = السطر ده بالذات */
  returnable: (invId, itemId, factor, ln) => {
    const cur = InvoiceBook.current(invId); if (!cur) return 0;
    if (ln) {
      const L = InvoiceBook.lines(invId, cur), l = L.find(z => z.ln === ln); if (!l) return 0;
      return Math.max(0, InvoiceBook._q((l.qty || 0) - InvoiceBook.returnedByLine(cur.id, L).get(ln)));
    }
    const k = `${itemId}|${factor || 1}`;
    const sold = cur.items.filter(l => InvoiceBook._keyRet(l) === k).reduce((a, l) => a + (l.qty || 0), 0);
    return Math.max(0, InvoiceBook._q(sold - (InvoiceBook.returned(invId)[k] || 0)));
  },
  /* سعر الصنف فى الفاتورة الحالية (للمرتجع والتبديل — قاعدة 16) */
  priceOf: (invId, itemId, factor, ln) => {
    const cur = InvoiceBook.current(invId); if (!cur) return null;
    const l = ln ? InvoiceBook.lines(invId, cur).find(z => z.ln === ln) : cur.items.find(x => InvoiceBook._keyRet(x) === `${itemId}|${factor || 1}`);
    return l ? l.sellPrice : null;
  },

  /* 🎁 باكجات الفاتورة: كام باكج كامل لسه يترجع، والفلوس اللى فاضلة من تمنه
     ← [{ k, name, price, n, left (باكجات كاملة), value (تمنه كله), refunded (اللى اتردّ منه), lines }] */
  bundlesOf: (invId) => {
    const L = InvoiceBook.lines(invId), was = InvoiceBook.returnedByLine(InvoiceBook._inv(invId).id, L), id = InvoiceBook._inv(invId).id;
    const byLn = new Map();
    (Core.get().returns || []).filter(r => r.invoiceId === id).forEach(r => (r.items || []).forEach(it => { if (it.ln) byLn.set(it.ln, (byLn.get(it.ln) || 0) + (it.qty || 0) * (it.sellPrice || 0)); }));
    return Bundles.view(L).filter(r => r.isBundle).map(g => ({
      k: g.k, name: g.itemName, price: g.sellPrice, n: g.qty, lines: g.lines, partsText: g.partsText,
      left: Math.max(0, Math.min(...g.lines.map(l => Math.floor((l.qty - was.get(l.ln)) / l.bundle.per + 1e-6)))),
      value: InvoiceBook._m(g.lines.reduce((a, l) => a + InvoiceBook._p(l.qty * l.sellPrice), 0)),
      refunded: InvoiceBook._m(InvoiceBook._p(g.lines.reduce((a, l) => a + (byLn.get(l.ln) || 0), 0)))
    }));
  },

  /* ============================================================
     ↩️ V20.6: returnPlan — مراجعة أصناف راجعة من فاتورة (المرتجع والتبديل والتابلت)
     ============================================================
     rows: صنف { id, qty, returnPrice, factor, _fromInv, ln? }
           أو باكج كامل { bundleKey, qty (كام باكج), returnPrice (للباكج), _fromInv }
     ← { ok, msg, lines (سطور جاهزة للتسجيل برقم سطرها), ask (أسعار محتاجة موافقة المدير) }
     قاعدة 16: الكمية ماتزيدش عن الباقى من السطر • السعر = سعر الفاتورة، والمختلف بكود المدير.
     🎁 الراجع من باكج: نصيبه من سعر الباكج هو المقترح، واللى شغال يقدر يغيّره (مفتاح bundleFreePrice)
        طول ما اللى بيترد من الباكج كله مايعديش تمنه — فوق كده كود المدير. */
  returnPlan: (rows) => {
    const q = InvoiceBook._q, M = InvoiceBook._m, P = InvoiceBook._p, out = [], ask = [], cache = {}, bad = (msg) => ({ ok: false, msg, lines: [], ask: [] });
    const book = (fi) => {
      if (cache[fi]) return cache[fi];
      const L = InvoiceBook.lines(fi), was = InvoiceBook.returnedByLine(fi, L);
      return (cache[fi] = { L, left: new Map(L.map(l => [l.ln, q((l.qty || 0) - was.get(l.ln))])), money: new Map(InvoiceBook.bundlesOf(fi).map(g => [g.k, { g, back: P(g.refunded) }])) });
    };
    const from = (l) => Bundles.isLine(l) ? { fromBundle: l.bundle.name } : {};
    /* الفلوس الراجعة من الباكج — ← true لو السعر الحر مسموح */
    const pay = (B, l, amount, r, was) => {
      const x = B.money.get(l.bundle.k); x.back += P(amount);
      const over = x.back > P(x.g.value) + 1;
      if (over && !r._priceOk) ask.push({ r, name: x.g.name, over: true, price: M(x.back), was: x.g.value });
      else if (!over && !Bundles.freePrice() && was != null && !r._priceOk) ask.push({ r, name: r.name || x.g.name, price: r.returnPrice, was });
    };
    for (const r of (rows || [])) {
      if (!r || !(r.qty > 0)) continue;
      const fi = r._fromInv;
      if (!fi) { out.push({ ...r }); continue; }
      const B = book(fi), price = Math.max(0, parseFloat(r.returnPrice) || 0);
      if (r.bundleKey) {
        const G = Bundles.linesOf(B.L, r.bundleKey); if (!G.length) return bad('الباكج ده مش موجود فى الفاتورة');
        const n = Math.round(r.qty), t = G[0].bundle;
        if (Math.abs(n - r.qty) > 0.0001) return bad(`"${t.name}": الباكج بيترجع بعدد صحيح — لو راجع جزء منه رجّع الأصناف نفسها`);
        const max = Math.max(0, Math.min(...G.map(l => Math.floor(B.left.get(l.ln) / l.bundle.per + 1e-6))));
        if (n > max) return bad(max > 0 ? `"${t.name}": الباقى فى الفاتورة #${fi} ${max} باكج كامل بس` : `"${t.name}": مفيش باكج كامل باقى فى الفاتورة #${fi} — رجّع الأصناف اللى باقية منه`);
        const sh = Bundles.share(G.map(l => l.sellPrice * l.bundle.per), P(price));
        G.forEach((l, i) => {
          const qty = q(l.bundle.per * n);
          B.left.set(l.ln, q(B.left.get(l.ln) - qty));
          out.push({ id: l.id, name: l.name, qty, returnPrice: Bundles._u6(sh[i] / 100 / l.bundle.per), sellPrice: l.sellPrice, buyPrice: l.buyPrice || 0, unit: l.unit || '', unitKey: l.unitKey, factor: l.factor || 1,
            _fromInv: fi, ln: l.ln, bundle: { k: t.k, id: t.id, name: t.name, n, per: l.bundle.per, price: M(P(price)) } });
        });
        pay(B, G[0], price * n, r, Math.abs(price - t.price) > 0.001 ? t.price : null);
        continue;
      }
      // صنف: برقم السطر، أو (الطلبات القديمة) السطر اللى سعره زيه الأول وبعدين بالترتيب
      const f = r.factor || 1;
      let cand = r.ln ? B.L.filter(l => l.ln === r.ln && l.id === r.id) : B.L.filter(l => InvoiceBook._keyRet(l) === `${r.id}|${f}`);
      if (!cand.length) return bad(`"${r.name || 'الصنف'}" مش موجود فى الفاتورة #${fi}`);
      if (cand.length > 1) {
        const near = (l) => Math.abs(l.sellPrice - price) < 0.011 ? 0 : 1;
        cand = cand.slice().sort((a, b) => near(a) - near(b));
        const open = cand.filter(l => B.left.get(l.ln) > 0.0001); if (open.length) cand = open;
      }
      let need = r.qty; const have = q(cand.reduce((a, l) => a + Math.max(0, B.left.get(l.ln)) * (l.factor || 1) / f, 0));
      if (need > have + 0.0001) return bad(`"${r.name || cand[0].name}": الباقى فى الفاتورة #${fi} ${UI.qty(have)} بس (المُباع ناقص اللى اترجع قبل كده)`);
      for (const l of cand) {
        const lf = l.factor || 1, take = q(Math.min(need, Math.max(0, B.left.get(l.ln)) * lf / f)); if (!(take > 0)) continue;
        need = q(need - take); B.left.set(l.ln, q(B.left.get(l.ln) - take * f / lf));
        const p0 = l.sellPrice * f / lf, changed = Math.abs(price - p0) > 0.0051;
        if (Bundles.isLine(l) && !Bundles.partOn()) return bad(`🔒 "${l.name}" اتباع جوه "${l.bundle.name}" — الباكج بيترجع كله (الإعدادات ← الباكج)`);
        // نفس سعر الفاتورة (المعروض متقرّب) ← الرقم الدقيق
        const p1 = changed ? price : (Math.abs(price - p0) > 0 && Bundles.isLine(l) ? p0 : price);
        out.push({ ...r, qty: take, returnPrice: p1, buyPrice: r.buyPrice != null ? r.buyPrice : (l.buyPrice || 0) * f / lf, ln: l.ln, ...from(l) });
        if (Bundles.isLine(l)) pay(B, l, p1 * take, r, changed ? M(P(p0)) : null);
        else if (Math.abs(price - p0) > 0.001 && !r._priceOk) ask.push({ r, name: r.name || l.name, price, was: p0 });
        if (need <= 0.0001) break;
      }
    }
    return { ok: true, lines: out, ask };
  },

  /* اتبعتت للعميل قبل كده؟ (من طابور رسايل الواتساب) */
  wasSent: (invId) => (Core.get().waQueue || []).some(m => m.refType === 'invoice' && m.refId === invId && m.status !== 'failed'),

  /* 🩺 فحص الاتساق: فواتير اترجع منها أكتر من اللى اتباع */
  overReturns: () => {
    const S = Core.get(), out = [];
    const byInv = {};
    (S.returns || []).forEach(r => { if (r.invoiceId) (byInv[r.invoiceId] = byInv[r.invoiceId] || []).push(r); });
    Object.keys(byInv).forEach(k => {
      const id = parseInt(k), cur = InvoiceBook.current(id); if (!cur) return;
      const ret = InvoiceBook.returned(id);
      const sold = {};
      cur.items.forEach(l => { const kk = InvoiceBook._keyRet(l); sold[kk] = (sold[kk] || { qty: 0, price: l.sellPrice, name: l.name }); sold[kk].qty += l.qty || 0; });
      Object.keys(ret).forEach(kk => {
        const s = sold[kk] || { qty: 0, price: 0, name: '' };
        const extra = InvoiceBook._q(ret[kk] - s.qty);
        if (extra > 0.0001) {
          const anyRet = byInv[k].find(r => (r.items || []).some(it => InvoiceBook._keyRet(it) === kk));
          const it = anyRet && anyRet.items.find(x => InvoiceBook._keyRet(x) === kk);
          out.push({ invoiceId: id, customerId: cur.inv.customerId, customerName: cur.inv.customerName || '', name: s.name || (it && it.name) || '',
            sold: s.qty, returned: ret[kk], extra, value: InvoiceBook._m(InvoiceBook._p(extra * (s.price || (it && it.sellPrice) || 0))) });
        }
      });
    });
    return out;
  },

  /* 🩺 فحص: إجمالى كل فاتورة (حالية) = مجموع سطورها (قاعدة 8) */
  badTotals: () => (Core.get().invoices || []).filter(v => !v.exchangeId).map(v => InvoiceBook.current(v))
    .filter(c => c && Math.abs(c.total - c.itemsTotal) > 0.011).map(c => ({ invoiceId: c.id, total: c.total, lines: c.itemsTotal }))
};

/* ============================================================
   📊 SalesBook — مصدر واحد للتقارير والوردية والأرباح
   ============================================================
   الفواتير الأصلية بتاريخها + «فرق التعديل» كأنه فاتورة صغيرة
   بتاريخ التعديل (isEdit:true) — فتقارير الأيام اللى فاتت
   ماتتغيرش، والفرق يظهر يوم التعديل (قاعدة 21 و 22).
   العدّ (عدد الفواتير) بيستخدم SalesBook.count عشان الفروق ماتتعدّش.
   ============================================================ */
const SalesBook = {
  _key: '', _cache: null,
  invoices: () => {
    const S = Core.get(), invs = S.invoices || [], eds = InvoiceBook.edits();
    // V19.9 (P4-2): البصمة فيها آخر فاتورة كمان (مسح + إضافة بنفس العدد كان بيسيب الكاش قديم)
    const key = invs.length + '|' + (invs.length ? invs[invs.length - 1].id : 0) + '|' + eds.length + '|' + (eds.length ? eds[eds.length - 1].id : 0);
    if (key === SalesBook._key && SalesBook._cache && SalesBook._cache.base === invs) return SalesBook._cache.list;
    const list = invs.concat(eds.map(SalesBook._pseudo));
    SalesBook._key = key; SalesBook._cache = { base: invs, list };
    return list;
  },
  _pseudo: (e) => ({
    id: e.invoiceId, editId: e.id, isEdit: true, date: e.date, by: e.by,
    customerId: e.customerId || 0, customerName: e.customerName || '',
    items: e.lines || [], total: e.delta || 0,
    paid: InvoiceBook._m(InvoiceBook._p(e.cashIn || 0) - InvoiceBook._p(e.refund || 0)),
    payments: e.cashIn ? [{ methodId: e.method || 'cash', amount: e.cashIn }] : []
  }),
  /* عدد الفواتير الحقيقية (من غير فروق التعديل) */
  count: (list) => (list || []).filter(v => !v.isEdit).length,
  /* ☁️ V20: إجمالى المبيعات فى فترة (الفواتير + فروق التعديل بتاريخها) — مصدر واحد للوحة التحكم والتطبيق */
  total: (inRange) => SalesBook.invoices().filter(v => !inRange || inRange(v.date)).reduce((a, i) => a + (i.total || 0), 0),
  /* ↩️ V20.2.1: إجمالى المرتجعات فى فترة (المرتجع + المرتجع من التبديل — كله فى S.returns) */
  returnsTotal: (inRange) => (Core.get().returns || []).filter(r => r && (!inRange || inRange(r.date))).reduce((a, r) => a + (parseFloat(r.amount) || 0), 0),
  /* 🧮 V20.2.1: «صافى المبيعات» = المبيعات − المرتجعات — مصدر واحد للوحة التحكم والتطبيق */
  net: (inRange) => Math.round((SalesBook.total(inRange) - SalesBook.returnsTotal(inRange)) * 100) / 100,
  invalidate: () => { SalesBook._key = ''; SalesBook._cache = null; }
};

/* ============================================================
   ✏️ InvoiceEdit — حفظ التعديل (خطوة واحدة، كله أو مفيش — قاعدة 10 و 11)
   ============================================================
   p = { invId, items (الفاتورة بعد التعديل), reason, settle: 'account'|'refund'|'collect',
         method, requestId }
   ============================================================ */
const InvoiceEdit = {
  _done: new Set(),   // أرقام الطلبات اللى اتنفذت (ضغطتين = تعديل واحد)

  /* الفرق بين قبل وبعد — سطور موجبة وسالبة للتقارير + فرق المخزن لكل صنف */
  diff: (before, after) => {
    const S = Core.get(), K = InvoiceBook.key;
    const group = (arr) => { const m = new Map(); arr.forEach(l => { const k = K(l); if (!m.has(k)) m.set(k, []); m.get(k).push(l); }); return m; };
    const B = group(before), A = group(after);
    const keys = new Set([...B.keys(), ...A.keys()]);
    const lines = [], stock = [];
    keys.forEach(k => {
      const b = B.get(k) || [], a = A.get(k) || [];
      const sig = (arr) => arr.map(l => `${InvoiceBook._q(l.qty)}@${Math.round((l.sellPrice || 0) * 1e6)}`).sort().join(',');
      if (sig(b) === sig(a)) return;
      const qB = b.reduce((x, l) => x + (l.qty || 0), 0), qA = a.reduce((x, l) => x + (l.qty || 0), 0);
      const ref = b[0] || a[0];
      const origCost = b.length ? (b[0].buyPrice || 0) : null;
      const tag = (l) => Bundles.isLine(l) ? { bundle: l.bundle } : {};   // 🎁 V20.6
      b.forEach(l => lines.push({ ...tag(l), id: l.id, name: l.name, unit: l.unit || '', unitKey: l.unitKey, factor: l.factor || 1, qty: -InvoiceBook._q(l.qty), sellPrice: l.sellPrice, buyPrice: l.buyPrice || 0 }));
      a.forEach(l => {
        // الكمية اللى كانت موجودة بتكلفتها الأصلية، والزيادة بالتكلفة الحالية (قاعدة 13 و 16)
        let cost = l.buyPrice || 0;
        if (origCost != null) {
          const it = S.inventory.find(i => i.id === l.id);
          const now = it ? Units.costOf(it, { factor: l.factor || 1 }) : origCost;
          const keep = Math.min(qA, qB), extra = Math.max(0, qA - qB);
          cost = qA > 0 ? Units._r((keep * origCost + extra * now) / qA, 4) : origCost;
          l.buyPrice = cost;
        }
        lines.push({ ...tag(l), id: l.id, name: l.name, unit: l.unit || '', unitKey: l.unitKey, factor: l.factor || 1, qty: InvoiceBook._q(l.qty), sellPrice: l.sellPrice, buyPrice: cost });
      });
      const dq = InvoiceBook._q(qA - qB);
      if (Math.abs(dq) > 0.0001 && ref.id) stock.push({ id: ref.id, name: ref.name, unit: ref.unit || '', factor: ref.factor || 1, qty: dq });
    });
    return { lines, stock };
  },

  /* حساب مبدئى للشاشة (بنفس دوال الحفظ) */
  preview: (invId, items) => {
    const cur = InvoiceBook.current(invId); if (!cur) return null;
    const newP = items.reduce((a, l) => a + InvoiceBook._p(l.qty * l.sellPrice), 0);
    const oldP = InvoiceBook._p(cur.total);
    const paidP = InvoiceBook._p(cur.paid);
    const deltaP = newP - oldP;
    return {
      before: cur.total, after: InvoiceBook._m(newP), delta: InvoiceBook._m(deltaP), paid: cur.paid,
      overpaid: InvoiceBook._m(Math.max(0, paidP - newP)),            // دافع أكتر من الإجمالى الجديد
      remaining: InvoiceBook._m(Math.max(0, newP - paidP)),
      customerId: cur.inv.customerId || 0
    };
  },

  /* 🔢 V20.6: السطر اللى جاى من غير رقم ← رقم السطر القديم اللى زيه (لو لسه فاضى)، وإلا رقم جديد عمره ما اتكرر */
  _number: (invId, before, after) => {
    const used = new Set(after.map(l => l.ln).filter(Boolean)), plain = (l) => `${l.id}|${l.unitKey || 'base'}|${l.factor || 1}`;
    const inv = InvoiceBook._inv(invId);
    let max = Math.max(0, (inv.items || []).length, ...before.map(l => l.ln || 0), ...used);
    InvoiceBook.editsOf(invId).forEach(e => [...e.before.items, ...e.after.items].forEach(l => { max = Math.max(max, l.ln || 0); }));
    after.forEach(l => {
      if (l.ln) return;
      const b = before.find(x => !used.has(x.ln) && plain(x) === plain(l) && !Bundles.isLine(x) && !Bundles.isLine(l));
      l.ln = b ? b.ln : ++max; used.add(l.ln);
    });
  },

  save: async (p) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) throw new Error('البرنامج مش قادر يحفظ — المساحة امتلت');   // 🛡️ V19.9
    const S = Core.get();
    if (p.requestId && InvoiceEdit._done.has(p.requestId)) return null;
    const cur = InvoiceBook.current(p.invId);
    if (!cur) { UI.toast('❌ الفاتورة مش موجودة', 'error'); return null; }
    const inv = cur.inv;
    const reason = String(p.reason || '').trim();
    if (!reason) { UI.toast('📝 اكتب سبب التعديل (ولو كلمة)', 'error'); return null; }
    const after = (p.items || []).filter(l => !l._removed && InvoiceBook._q(l.qty) > 0).map(l => ({
      id: l.id, name: l.name, qty: InvoiceBook._q(l.qty), sellPrice: Bundles.isLine(l) ? l.sellPrice : InvoiceBook._m(InvoiceBook._p(l.sellPrice)), buyPrice: l.buyPrice || 0,
      unit: l.unit || '', unitKey: l.unitKey || 'base', factor: l.factor || 1, ...(l.service ? { service: l.service } : {}),
      ...(l.ln ? { ln: l.ln } : {}), ...(Bundles.isLine(l) ? { bundle: { ...l.bundle } } : {})
    }));
    if (!after.length) { UI.toast('❌ الفاتورة مينفعش تبقى فاضية — لو العميل رجّع كل حاجة اعمل مرتجع', 'error'); return null; }
    const before = InvoiceBook.lines(inv, cur).map(l => ({ ...l }));
    InvoiceEdit._number(inv.id, before, after);
    // الكمية ماتنزلش عن اللى اترجع (لكل سطر)
    const was = InvoiceBook.returnedByLine(inv.id, before);
    for (const b of before) {
      const r = was.get(b.ln); if (!(r > 0)) continue;
      const a = after.find(l => l.ln === b.ln), q = a ? a.qty * (a.factor || 1) / (b.factor || 1) : 0;
      if (q + 0.0001 < r) { UI.toast(`❌ "${b.name}": اترجع منه ${UI.qty(r)} قبل كده — الكمية ماتنزلش عن كده`, 'error'); return null; }
    }
    const d = InvoiceEdit.diff(before, after);
    if (!d.lines.length) { UI.toast('مفيش أى تغيير فى الفاتورة', 'info'); return null; }
    // المخزن كفاية للزيادة؟
    const more = {};   // نفس الصنف ممكن يبقى فى كذا سطر (لوحده وجوه باكج)
    d.stock.forEach(s => { more[s.id] = (more[s.id] || 0) + s.qty * s.factor; });
    for (const s of d.stock) if (more[s.id] > 0) {
      const it = S.inventory.find(i => i.id === s.id);
      if (it && it.qty + 0.0001 < more[s.id]) { UI.toast(`❌ "${s.name}": المخزن مش كفاية (المتاح ${Units.fmtQty(it)})`, 'error'); return null; }
    }
    const pv = InvoiceEdit.preview(inv.id, after);
    const cust = inv.customerId ? S.customers.find(c => c.id === inv.customerId) : null;
    // التسوية: النقدى لازم يتسوّى فى ساعتها
    let settle = p.settle || 'account';
    if (!cust) settle = pv.delta < 0 ? 'refund' : 'collect';
    const method = p.method || 'cash';
    const refund = settle === 'refund' ? (cust ? pv.overpaid : Math.max(0, -pv.delta)) : 0;
    const cashIn = settle === 'collect' && pv.delta > 0 ? pv.delta : 0;
    if (refund > 0.009) {
      if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate(`تعديل فاتورة #${inv.id}: رد ${UI.cur(refund)} للعميل`))) return null;
      if (method !== 'external' && !PayMethods.canDebit(method, refund)) { UI.toast(`رصيد ${PayMethods.shortName(method)} مش كفاية للرد (المتاح ${UI.cur(PayMethods.getBalance(method))})`, 'error'); return null; }
    }

    const snap = JSON.stringify({ inventory: S.inventory, invoiceEdits: S.invoiceEdits || [], cashMoves: S.cashMoves, safeBalance: S.safeBalance,
      methodBalances: S.methodBalances, contactLedger: S.contactLedger, nextIds: S.nextIds, customers: S.customers, extMoves: S.extMoves });
    try {
      const now = new Date().toISOString();
      if (!S.nextIds.iedit) S.nextIds.iedit = 1;
      const id = S.nextIds.iedit++;
      const by = (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '';
      const custName = cust ? cust.name : (inv.customerName || 'عميل نقدى');
      // 📦 المخزن: الفرق بس (النقص يرجع، الزيادة تخرج)
      d.stock.forEach(s => {
        const it = S.inventory.find(i => i.id === s.id); if (!it) return;
        it.qty = Units._r((it.qty || 0) - s.qty * s.factor, 3);
      });
      const word = pv.delta < 0 ? `تم تنزيل ${UI.cur(-pv.delta)}` : pv.delta > 0 ? `زيادة ${UI.cur(pv.delta)}` : 'من غير فرق';
      const rec = {
        id, invoiceId: inv.id, date: now, by, reason, requestId: p.requestId || null,
        customerId: inv.customerId || 0, customerName: custName,
        before: { items: before, total: cur.total }, after: { items: after, total: pv.after },
        delta: pv.delta, lines: d.lines, stock: d.stock,
        settle, method: (refund || cashIn) ? method : null, refund, cashIn
      };
      InvoiceBook.edits().push(rec);
      // 📒 الكشف: سطر واحد بصافى التعديل (قاعدة 12 و 23)
      if (cust && Math.abs(pv.delta) > 0.009) {
        ContactLedger.ensureMigrated(cust.id);
        ContactLedger.addEntry({ contactId: cust.id, type: 'saleEdit', description: `تعديل فاتورة #${inv.id}: ${word}`,
          debit: pv.delta > 0 ? pv.delta : 0, credit: pv.delta < 0 ? -pv.delta : 0, refType: 'invoiceEdit', refId: id, category: cust.type, date: now, note: reason });
      }
      // 💵 الفلوس
      if (cashIn) {
        PayMethods.credit(method, cashIn, { type: 'فرق تعديل فاتورة', kind: 'sale-payment', date: now,
          description: `فرق تعديل فاتورة #${inv.id} — ${custName} — ${PayMethods.shortName(method)}`, extra: { refType: 'invoice', refId: inv.id, customerId: inv.customerId || 0 } });
        if (cust) ContactLedger.addEntry({ contactId: cust.id, type: 'payment', description: `دفعة على فاتورة #${inv.id} (فرق تعديل)`, debit: 0, credit: cashIn, refType: 'invoiceEdit', refId: id, category: cust.type, date: now });
      }
      if (refund) {
        const o = { type: 'رد فرق تعديل فاتورة', kind: 'return-refund', date: now, description: `رد فرق تعديل فاتورة #${inv.id} — ${custName}`, extra: { refType: 'invoiceEdit', refId: id } };
        if (method === 'external') PayMethods.external('out', refund, o); else PayMethods.debit(method, refund, o);
        if (cust) ContactLedger.addEntry({ contactId: cust.id, type: 'pay', description: `رد فرق تعديل فاتورة #${inv.id} — ${PayMethods.shortName(method)}`, debit: refund, credit: 0, refType: 'invoiceEdit', refId: id, category: cust.type, date: now });
      }
      if (cust) {
        cust.transactions = cust.transactions || [];
        cust.transactions.push({ type: `تعديل فاتورة #${inv.id}`, total: pv.delta, paid: cashIn - refund, date: now });
      }
      Core.log('تعديل فاتورة', `#${inv.id} — ${custName}: ${UI.cur(cur.total)} ← ${UI.cur(pv.after)} (${word}) • السبب: ${reason}`);
      if (p.requestId) InvoiceEdit._done.add(p.requestId);
      SalesBook.invalidate();
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      Core.save();
      if (d.stock.some(s => s.qty < 0) && typeof Layaway !== 'undefined') setTimeout(() => Layaway.onStockArrived(d.stock.filter(s => s.qty < 0).map(s => s.id)), 50);
      return rec;
    } catch (e) {
      Object.assign(S, JSON.parse(snap));
      SalesBook.invalidate();
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      console.error('[InvoiceEdit]', e);
      UI.toast('❌ حصل خطأ — مااتسجّلش حاجة: ' + e.message, 'error');
      return null;
    }
  },

  /* اللى اتغيّر سطر بسطر (للكشف والرسالة والسجل) */
  changes: (rec) => {
    const K = (l) => l.isBundle ? 'B' + l.k : InvoiceBook.key(l);   // 🎁 الباكج سطر واحد بسعره على بعضه
    const map = (items) => new Map(Bundles.view(items).map(l => [K(l), l])), B = map(rec.before.items), A = map(rec.after.items);
    const rows = [];
    A.forEach((a, k) => {
      const b = B.get(k);
      if (!b) rows.push(`${a.name}: اتضاف ${UI.qty(a.qty)} ${a.unit || ''} × ${UI.cur(a.sellPrice)}`);
      else {
        if (Math.abs(b.sellPrice - a.sellPrice) > 0.001) rows.push(`${a.name}: السعر ${UI.cur(a.sellPrice)} بدل ${UI.cur(b.sellPrice)}`);
        if (Math.abs(b.qty - a.qty) > 0.0001) rows.push(`${a.name}: الكمية ${UI.qty(a.qty)} بدل ${UI.qty(b.qty)}`);
      }
    });
    B.forEach((b, k) => { if (!A.has(k)) rows.push(`${b.name} اتشال من الفاتورة`); });
    return rows;
  },
  byId: (id) => InvoiceBook.edits().find(e => e.id === id),

  /* 📲 نص رسالة التصحيح */
  text: (rec) => {
    const S = Core.get();
    const rows = InvoiceEdit.changes(rec).map(r => '• ' + r);
    const word = rec.delta < 0 ? `تم تنزيل ${UI.cur(-rec.delta)}` : `زيادة ${UI.cur(rec.delta)}`;
    const bal = rec.customerId && typeof Balances !== 'undefined' ? Balances.of(rec.customerId) : 0;
    const shop = (S.settings && (S.settings.showroomName || S.settings.shopName)) || '';
    return [`أهلاً أ/ ${rec.customerName} 🌷`, `تم تصحيح فاتورة رقم #${rec.invoiceId}:`, ...rows,
      `إجمالى الفاتورة بقى ${UI.cur(rec.after.total)} بدل ${UI.cur(rec.before.total)} (${word})`,
      rec.customerId ? (bal > 0.009 ? `الباقى عليك دلوقتى: ${UI.cur(bal)}` : bal < -0.009 ? `ليك عندنا: ${UI.cur(-bal)}` : 'حسابك خالص ✅') : '',
      shop].filter(Boolean).join('\n');
  },

  /* ============================================================
     🔐 كود تعديل الفواتير — بيتخزن مشفّر (مش نص بيتقرى)
     ============================================================ */
  _hash: (s) => {
    s = 'egy-inv-edit|' + String(s);
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  },
  hasCode: () => !!(Core.get().settings || {}).invEditCode,
  /* 🔐 V19.9 (P2-1): الكود بقى SHA-256 بملح عشوائى (زى أرقام الموظفين).
     الكود القديم (البصمة الضعيفة) لسه بيفتح مرة، وأول ما يتكتب صح بيتحوّل. */
  _salted: (code) => { const salt = Auth._salt(); return { v: 2, salt, hash: Auth.hashPin(String(code), salt) }; },
  setCode: (code) => { const S = Core.get(); S.settings.invEditCode = InvoiceEdit._salted(code); Core.log('كود تعديل الفواتير', 'اتعمل أو اتغيّر'); Core.save(); },
  _matches: (code) => {
    const st = (Core.get().settings || {}).invEditCode;
    if (!st) return false;
    if (typeof st === 'object' && st.v === 2) return Auth.hashPin(String(code), st.salt) === st.hash;
    if (InvoiceEdit._hash(code) === st) { Core.get().settings.invEditCode = InvoiceEdit._salted(code); Core.save(); return true; }
    return false;
  },
  clearCode: () => { const S = Core.get(); delete S.settings.invEditCode; Core.log('كود تعديل الفواتير', 'اتمسح من شاشة الكود السرى'); Core.save(); },
  _fails: 0, _lockUntil: 0,
  check: (code) => {
    // ⏳ نفس القفل المحفوظ بتاع أرقام المدير (مش بيتصفّر بإعادة الفتح)
    if (Auth.lockedFor('invEdit')) return 'locked';
    if (InvoiceEdit._matches(code)) { Auth._ok('invEdit'); return 'ok'; }
    Auth._fail('invEdit', 'كود تعديل الفواتير');
    return Auth.lockedFor('invEdit') ? 'locked' : 'bad';
  }
};

if (typeof window !== 'undefined') { window.InvoiceBook = InvoiceBook; window.SalesBook = SalesBook; window.InvoiceEdit = InvoiceEdit; }
