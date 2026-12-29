/* ============================================================
   bundles.js — 🎁 V20.6: نظام الباكج (كذا صنف باسم واحد وسعر واحد)
   ============================================================
   الباكج = وصفة مش بضاعة: مالوش مخزون خاص بيه. لما يتباع، كل صنف جواه
   بيتخصم من مخزونه هو (كميته فى الباكج × عدد الباكجات) من نفس دالة البيع
   الوحيدة (SalesModule.commitSale). فنفس الصنف ينفع يبقى فى كذا باكج،
   والمخزون والجرد يفضلوا رقم واحد.

   فى الفاتورة كل صنف بيتسجّل سطر عادى، وعليه علامة:
     line.bundle = { k (المجموعة فى الفاتورة), id, name, n (كام باكج),
                     per (كميته فى الباكج), price (سعر الباكج), w (سعره لوحده), base (السعر المتسجّل) }
   سعر الباكج بيتوزّع على أصنافه بنسبة أسعارها لوحدها (بالقرش، والكسر على الآخر)
   ← ربح كل صنف والمرتجع يفضلوا مظبوطين. التوزيع حسابات داخلية بس:
   الشاشات والفاتورة بتعرض سعر الباكج على بعضه من Bundles.view.
   الوثيقة: docs/accounts/bundles.md • الاختبار: tests/t41.js
   ============================================================ */
'use strict';

const Bundles = {
  UNIT: 'باكج', ICON: '🎁',
  _p: (x) => Math.round((parseFloat(x) || 0) * 100),
  _m: (p) => Math.round(p) / 100,
  _q: (x) => Math.round((parseFloat(x) || 0) * 1000) / 1000,
  _u6: (x) => Math.round((parseFloat(x) || 0) * 1e6) / 1e6,

  /* ---------- المفاتيح (الإعدادات) ---------- */
  on: () => (Core.get().settings || {}).bundlesOn !== false,
  show: () => ((Core.get().settings || {}).bundleShow === 'name' ? 'name' : 'full'),   // الفاتورة والواتساب: الاسم بأصنافه • الاسم بس
  partOn: () => (Core.get().settings || {}).bundlePart !== false,                      // صنف من الباكج يترجع لوحده
  freePrice: () => (Core.get().settings || {}).bundleFreePrice !== false,              // سعر الراجع من الباكج مفتوح للى شغال

  /* ---------- البيانات ---------- */
  all: () => { const S = Core.get(); if (!Array.isArray(S.bundles)) S.bundles = []; return S.bundles; },
  active: () => Bundles.on() ? Bundles.all().filter(b => b.active !== false) : [],
  get: (id) => Bundles.all().find(b => String(b.id) === String(id)) || null,
  byBarcode: (code) => { const c = String(code || '').trim(); return c ? Bundles.active().find(b => b.barcode && b.barcode === c) || null : null; },
  /* الباكجات اللى فيها الصنف ده */
  withItem: (itemId) => Bundles.active().filter(b => (b.items || []).some(x => x.id === itemId)),

  /* أصناف الباكج بأرقامها الحية من المخزن (الاسم والوحدة والسعر والتكلفة) */
  parts: (b) => (b && b.items || []).map(x => {
    const S = Core.get(), it = (S.inventory || []).find(i => i.id === x.id) || null;
    const u = it ? Units.find(it, x.unitKey || 'base') : { key: x.unitKey || 'base', name: x.unit || '', factor: 1, price: 0 };
    return { id: x.id, it, name: it ? it.name : (x.name || 'صنف اتمسح'), unitKey: u.key, unit: u.name || '', factor: u.factor || 1,
      per: Bundles._q(x.qty), price: it ? (parseFloat(u.price) || 0) : 0, cost: it ? (Units.costOf(it, u) || 0) : 0 };
  }),
  /* مجموع الأصناف لو اتباعت لوحدها • تكلفة الباكج */
  listPrice: (b) => Bundles._m(Bundles.parts(b).reduce((a, p) => a + Bundles._p(p.price * p.per), 0)),
  cost: (b) => Bundles._m(Bundles.parts(b).reduce((a, p) => a + Bundles._p(p.cost * p.per), 0)),
  /* سعر الباكج: fixed = سعر ثابت • sum = مجموع أصنافه • open = يتكتب وقت البيع */
  priceOf: (b) => !b ? 0 : b.mode === 'sum' ? Bundles.listPrice(b) : b.mode === 'open' ? 0 : Bundles._m(Bundles._p(b.price)),
  /* أقل سعر مسموح (أقل سعر لكل صنف، وإلا تكلفته) — تحته محتاج كود المدير */
  floor: (b) => Bundles._m(Bundles.parts(b).reduce((a, p) => a + Bundles._p((p.it && p.it.minPrice > 0 ? p.it.minPrice * p.factor : p.cost) * p.per), 0)),

  /* الكمية اللى كل باكج محتاجها من كل صنف (بالوحدة الأساسية) — الصنف المتكرر بيتجمع */
  need: (b) => {
    const m = new Map();
    Bundles.parts(b).forEach(p => m.set(p.id, Bundles._q((m.get(p.id) || 0) + p.per * p.factor)));
    return m;
  },
  /* 📦 تقدر تبيع كام باكج دلوقتى — الدالة الوحيدة. من المخزون المشترك (ناقص اللى فى الفاتورة المفتوحة).
     ← { n, short: [أسامى الأصناف اللى واقفة عليها] } */
  stock: (b, cart, extra) => {   // extra: كميات راجعة للمتاح (الفاتورة اللى بتتعدّل) { itemId: كمية }
    const S = Core.get(), used = {};
    Object.keys(extra || {}).forEach(id => { used[id] = -extra[id]; });
    (cart || []).forEach(c => { if (!c._removed) used[c.id] = (used[c.id] || 0) + (c.qty || 0) * (c.factor || 1); });
    let n = Infinity, short = [];
    Bundles.need(b).forEach((q, id) => {
      const it = (S.inventory || []).find(i => i.id === id);
      const free = it ? Math.max(0, (parseFloat(it.qty) || 0) - (used[id] || 0)) : 0;
      const k = q > 0 ? Math.floor(free / q + 1e-6) : Infinity;
      const nm = it ? it.name : 'صنف اتمسح';
      if (k < n) { n = k; short = [nm]; } else if (k === n) short.push(nm);
    });
    return { n: n === Infinity ? 0 : n, short };
  },
  available: (b, cart) => Bundles.stock(b, cart).n,

  /* ---------- توزيع السعر ---------- */
  /* مبلغ بالقرش على أوزان ← قروش صحيحة مجموعها = المبلغ بالظبط (الكسر على آخر صنف) */
  share: (weights, cents) => {
    const w = weights.map(x => Math.max(0, parseFloat(x) || 0));
    let sum = w.reduce((a, x) => a + x, 0);
    const ws = sum > 0 ? w : w.map(() => 1);
    if (!(sum > 0)) sum = ws.length || 1;
    const out = ws.map(x => Math.round(cents * x / sum));
    out[out.length - 1] += cents - out.reduce((a, x) => a + x, 0);
    if (out[out.length - 1] >= 0) return out;
    let cum = 0, prev = 0;   // مبالغ صغيرة جداً على أصناف كتير ← تقريب متراكم (مفيش سطر بالسالب)
    return ws.map(x => { cum += x; const c = Math.round(cents * cum / sum), v = c - prev; prev = c; return v; });
  },
  /* وزن كل صنف = سعره لوحده • سعر مفتوح أو صفر ← تكلفته */
  _w: (p) => p.price > 0 ? p.price : p.cost,

  _seq: 0,
  newKey: () => 'b' + Date.now().toString(36) + (Bundles._seq++).toString(36),

  /* 🛒 سطور الباكج للفاتورة: صنف = سطر */
  build: (b, n, price, k) => {
    const parts = Bundles.parts(b), cents = Bundles._p(price);
    const sh = Bundles.share(parts.map(p => Bundles._w(p) * p.per), cents);
    const key = k || Bundles.newKey(), base = b.mode === 'open' ? 0 : Bundles.priceOf(b);
    return parts.map((p, i) => ({
      id: p.id, name: p.name, qty: Bundles._q(p.per * n), sellPrice: Bundles._u6(sh[i] / 100 / p.per), buyPrice: p.cost,
      unit: p.unit, unitKey: p.unitKey, factor: p.factor,
      bundle: { k: key, id: b.id, name: b.name, n, per: p.per, price: Bundles._m(cents), w: Bundles._u6(Bundles._w(p)), base }
    }));
  },
  /* تغيير عدد الباكجات أو سعر الباكج فى سطور موجودة (نفس السطور — مفيش سطر بيتضاف أو يتشال) */
  reprice: (lines, n, price) => {
    const same = Math.abs(price - lines[0].bundle.price) < 0.001;
    const sh = same ? null : Bundles.share(lines.map(l => (l.bundle.w || 0) * l.bundle.per), Bundles._p(price));
    lines.forEach((l, i) => {
      l.qty = Bundles._q(l.bundle.per * n);
      if (sh) l.sellPrice = Bundles._u6(sh[i] / 100 / l.bundle.per);
      l.bundle = { ...l.bundle, n, price: Bundles._m(Bundles._p(price)) };
    });
    return lines;
  },

  /* ---------- القراية ---------- */
  isLine: (l) => !!(l && l.bundle && l.bundle.k),
  has: (items) => (items || []).some(Bundles.isLine),
  linesOf: (items, k) => (items || []).filter(l => Bundles.isLine(l) && l.bundle.k === k),
  /* إجمالى سطور (فيها باكج أو لأ) — مجموع سطور الباكج = سعره بالقرش */
  total: (items) => {
    const t = (items || []).reduce((a, c) => a + (Bundles.isLine(c) ? Bundles._m(Bundles._p(c.qty * c.sellPrice)) : c.qty * c.sellPrice), 0);
    return Bundles.has(items) ? Math.round(t * 100) / 100 : t;
  },
  /* أصناف الباكج كلام: «1 علبة شاى • 2 باكو بسكوت» (من غير أسعار أبداً) */
  partsText: (lines, sep) => (lines || []).map(l => {
    const q = l.bundle ? l.bundle.per : (l.per != null ? l.per : l.qty);
    return `${UI.qty(q)} ${l.unit ? l.unit + ' ' : ''}${l.name}`;
  }).join(sep || ' • '),

  /* 👁️ العرض: كل باكج سطر واحد بسعره على بعضه وتحته أصنافه — والباقى زى ما هو.
     كل شاشة أو رسالة أو فاتورة بتعرض أصناف لازم تقرا من هنا. */
  view: (items) => {
    const out = [], at = new Map();
    (items || []).forEach(l => {
      if (!Bundles.isLine(l)) { out.push(l && l.fromBundle ? { ...l, name: `${l.name} (من ${l.fromBundle})`, itemName: l.name } : l); return; }
      const t = l.bundle, sign = (parseFloat(l.qty) || 0) < 0 ? 'm' : 'p', gk = t.k + sign;
      if (at.has(gk)) { at.get(gk).lines.push(l); return; }
      const row = { isBundle: true, k: t.k, bundleId: t.id, id: 0, name: `${Bundles.ICON} ${t.name}`, itemName: t.name, unit: Bundles.UNIT, unitKey: 'base', factor: 1,
        qty: (sign === 'm' ? -1 : 1) * t.n, sellPrice: t.price, buyPrice: 0, lines: [l] };
      at.set(gk, row); out.push(row);
    });
    out.forEach(r => {
      if (!r.isBundle) return;
      r.buyPrice = Bundles._u6(r.lines.reduce((a, l) => a + (l.buyPrice || 0) * l.bundle.per, 0));
      r.partsText = Bundles.partsText(r.lines);
      r.note = Bundles.show() === 'full' ? `فيه: ${r.partsText}` : '';
    });
    return out;
  },
  /* اسم السطر فى سطر واحد (رسايل ونصوص): «باكج الأسرة (1 علبة شاى • ...)» */
  label: (row) => row && row.isBundle && row.note ? `${row.name} (${row.partsText})` : (row ? row.name : ''),
  /* سطر صغير تحت الاسم فى الجداول (HTML) */
  subHTML: (row) => row && row.isBundle && row.note ? `<div class="bn-sub">${UI.esc(row.note)}</div>` : '',

  /* 🎁 اتباع منه كام فى فترة (من الفواتير وتعديلاتها، ناقص اللى رجع باكج كامل) */
  sales: (inRange) => {
    const inR = typeof inRange === 'function' ? inRange : () => true, m = new Map();
    const add = (items, dir) => Bundles.view(items).forEach(r => {
      if (!r.isBundle) return;
      const x = m.get(r.bundleId) || { id: r.bundleId, name: r.itemName, n: 0, total: 0, cost: 0 };
      x.n += dir * r.qty; x.total += dir * r.qty * r.sellPrice; x.cost += dir * r.qty * r.buyPrice; x.name = r.itemName;
      m.set(r.bundleId, x);
    });
    SalesBook.invoices().filter(v => inR(v.date)).forEach(v => add(v.items, 1));
    (Core.get().returns || []).filter(r => inR(r.date)).forEach(r => add(r.items, -1));
    return [...m.values()].map(x => ({ ...x, total: Bundles._m(Bundles._p(x.total)), cost: Bundles._m(Bundles._p(x.cost)) }))
      .sort((a, b) => b.total - a.total);
  },

  /* ---------- الحفظ (الدالة الوحيدة اللى بتعمل أو تعدّل باكج — الشاشة والتابلت) ---------- */
  clean: (d) => {
    const m = new Map();
    (d.items || []).forEach(x => {
      const id = parseInt(x.id), q = Bundles._q(x.qty); if (!id || !(q > 0)) return;
      const key = id + '|' + (x.unitKey || 'base');
      if (m.has(key)) m.get(key).qty = Bundles._q(m.get(key).qty + q);
      else m.set(key, { id, unitKey: x.unitKey || 'base', qty: q });
    });
    return [...m.values()];
  },
  commit: (d) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { ok: false, msg: 'الحفظ واقف' };
    const S = Core.get(), name = String(d.name || '').replace(/[<>]/g, '').trim(), items = Bundles.clean(d);
    const old = d.id ? Bundles.get(d.id) : null;
    if (d.id && !old) return { ok: false, msg: 'الباكج مش موجود' };
    if (!name) return { ok: false, msg: 'اكتب اسم الباكج' };
    if (!items.length) return { ok: false, msg: 'ضيف أصناف الباكج الأول' };
    if (items.reduce((a, x) => a + x.qty, 0) <= 1 && items.length < 2) return { ok: false, msg: 'الباكج لازم يبقى فيه أكتر من قطعة' };
    if (items.some(x => !(S.inventory || []).some(i => i.id === x.id))) return { ok: false, msg: 'فيه صنف فى الباكج مش موجود فى المخزن' };
    if (Bundles.all().some(b => b !== old && b.active !== false && b.name === name)) return { ok: false, msg: `فيه باكج تانى اسمه "${name}"` };
    const mode = ['fixed', 'sum', 'open'].includes(d.mode) ? d.mode : 'fixed', price = Bundles._m(Bundles._p(d.price));
    if (mode === 'fixed' && !(price > 0)) return { ok: false, msg: 'اكتب سعر الباكج' };
    const barcode = String(d.barcode || '').replace(/[^\w\-]/g, '').trim();
    if (barcode) {
      const t = Units.byBarcode(barcode);
      if (t) return { ok: false, msg: `الباركود ده على صنف "${t.item.name}"` };
      const o = Bundles.all().find(b => b !== old && b.barcode === barcode);
      if (o) return { ok: false, msg: `الباركود ده على "${o.name}"` };
    }
    const rec = { name, barcode, items: items.map(x => { const it = S.inventory.find(i => i.id === x.id), u = Units.find(it, x.unitKey); return { ...x, unitKey: u.key, name: it.name, unit: u.name || '' }; }), mode, price: mode === 'fixed' ? price : 0 };
    let b = old;
    if (old) Object.assign(old, rec, { active: true, updatedAt: new Date().toISOString() });
    else {
      if (!S.nextIds.bundle) S.nextIds.bundle = 1;
      b = { id: S.nextIds.bundle++, ...rec, active: true, createdAt: new Date().toISOString() };
      Bundles.all().push(b);
    }
    Core.log(old ? 'تعديل باكج' : 'باكج جديد', `${name}: ${rec.items.map(x => `${UI.qty(x.qty)} ${x.unit} ${x.name}`).join(' • ')}${mode === 'fixed' ? ' بـ ' + UI.cur(price) : ''}`);
    Core.save();
    return { ok: true, id: b.id, bundle: b };
  },
  /* إيقاف أو تشغيل (مفيش مسح — الفواتير القديمة مربوطة بيه) */
  toggle: (id, on) => {
    const b = Bundles.get(id); if (!b) return { ok: false, msg: 'الباكج مش موجود' };
    b.active = !!on; b.updatedAt = new Date().toISOString();
    Core.log(on ? 'تشغيل باكج' : 'إيقاف باكج', b.name); Core.save();
    return { ok: true, bundle: b };
  }
};

if (typeof window !== 'undefined') window.Bundles = Bundles;
