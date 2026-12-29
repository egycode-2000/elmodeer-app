/* ============================================================
   ☁️ cloud-docs.js — تحويل بيانات البرنامج لمستندات السيرفر والعكس
   ============================================================
   مشترك بين البرنامج (اللى بيرفع) والتطبيق (اللى بينزّل ويحسب)
   والاختبارات — عشان الاتنين يشوفوا نفس البيانات بالظبط.

   • كل عنصر فى قايمة ليها id (فاتورة، عميل، صنف، حركة…) = مستند لوحده
     (c = اسم القايمة • i = الـ id • o = مكانه فى القايمة • h = بصمته)
   • القايمة اللى عناصرها مالهاش id مميز = مستند واحد (i = '*')
   • القيم المفردة (رصيد الخزنة القديم، العدّادات…) = مستندات فى '_root'
   • الإعدادات بتترفع **من غير** الأكواد وكلمات السر.

   ⚠️ السيرفر مابيحسبش أى رقم. الأرقام كلها بتتحسب فى التطبيق من
   المستندات دى بنفس مكتبات البرنامج (ProfitLedger, Balances, …).
   ============================================================ */
'use strict';

const CloudDocs = {
  /* حاجات مابتترفعش خالص (مؤقتة أو خاصة بالجهاز ده) */
  SKIP: ['auditLog', 'waQueue', 'security', 'searchRecent', 'searchHits', 'gsRecent', 'waCounters', 'currentUser', '__demo'],
  /* أكواد وكلمات سر وروابط خاصة — مابتترفعش */
  SECRET_SETTINGS: ['passAdmin', 'passAssistant', 'secretCode', 'invEditCode', 'backupLinks', 'whatsapp', 'waWeb', 'brandLock'],

  /* بصمة نص (cyrb53) — 14 حرف hex */
  hash: (str) => {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    const n = 4294967296 * (2097151 & h2) + (h1 >>> 0);
    return n.toString(16).padStart(14, '0');
  },

  /* JSON نضيف (السيرفر مابيقبلش الحرف \u0000) */
  _json: (v) => JSON.stringify(v === undefined ? null : v).replace(/\\u0000/g, ''),

  /* الإعدادات من غير الأسرار */
  safeSettings: (s) => {
    const o = JSON.parse(CloudDocs._json(s || {}));
    CloudDocs.SECRET_SETTINGS.forEach(k => { delete o[k]; });
    o.waBridge = !!(s && s.whatsapp && s.whatsapp.enabled);   // 📨 V20.6: التابلت يعرف هل الكمبيوتر يقدر يبعت ملف PDF (نعم أو لا بس)
    if (Array.isArray(o.users)) o.users = o.users.map(u => u ? { id: u.id, name: u.name, role: u.role, active: u.active } : u);
    return o;
  },

  /* هل كل عناصر القايمة ليها id مميز؟ */
  _keyed: (arr) => {
    const seen = new Set();
    for (const x of arr) {
      if (!x || typeof x !== 'object' || x.id === undefined || x.id === null || x.id === '') return false;
      const k = String(x.id);
      if (seen.has(k)) return false;
      seen.add(k);
    }
    return true;
  },

  /* البيانات كلها ← Map: "c\u0001i" → {c,i,o,h,json} */
  rows: (S) => {
    const out = new Map();
    const put = (c, i, o, value) => {
      const json = CloudDocs._json(value);
      out.set(c + '\u0001' + i, { c, i: String(i), o, h: CloudDocs.hash(o + '|' + json), json });
    };
    Object.keys(S || {}).forEach(k => {
      if (CloudDocs.SKIP.includes(k)) return;
      const v = S[k];
      if (k === 'settings') { put('_root', 'settings', 0, CloudDocs.safeSettings(v)); return; }
      if (Array.isArray(v)) {
        if (CloudDocs._keyed(v)) v.forEach((x, idx) => put(k, x.id, idx, x));
        else put(k, '*', 0, v);
        return;
      }
      put('_root', k, 0, v);
    });
    return out;
  },

  /* المستندات ← البيانات (عكس rows) — التطبيق والاختبارات */
  rebuild: (docs) => {
    const S = {}, lists = {};
    (docs || []).forEach(d => {
      if (d.x || d.deleted) return;
      const data = d.d !== undefined ? d.d : d.data;
      if (d.c === '_root') { S[d.i] = data; return; }
      if (d.i === '*') { S[d.c] = Array.isArray(data) ? data : []; return; }
      (lists[d.c] = lists[d.c] || []).push({ o: d.o || 0, v: data });
    });
    Object.keys(lists).forEach(c => { S[c] = lists[c].sort((a, b) => a.o - b.o).map(x => x.v); });
    return S;
  },

  /* بصمة كل قايمة: العدد + مجموعين من البصمات mod 2^32 (نفس حسبة السيرفر) */
  manifest: (rowsMap) => {
    const m = {};
    rowsMap.forEach(r => {
      const x = m[r.c] || (m[r.c] = { n: 0, a: 0, b: 0 });
      x.n++;
      x.a = (x.a + parseInt(r.h.slice(0, 8), 16)) % 4294967296;
      x.b = (x.b + parseInt(r.h.slice(6, 14), 16)) % 4294967296;
    });
    return m;
  },
  sameManifest: (a, b) => {
    const ka = Object.keys(a || {}).sort(), kb = Object.keys(b || {}).sort();
    if (ka.join() !== kb.join()) return false;
    return ka.every(k => +a[k].n === +b[k].n && +a[k].a === +b[k].a && +a[k].b === +b[k].b);
  },
  manifestDiff: (local, server) => {
    const keys = [...new Set([...Object.keys(local || {}), ...Object.keys(server || {})])];
    return keys.filter(k => !(local[k] && server[k] && +local[k].n === +server[k].n && +local[k].a === +server[k].a && +local[k].b === +server[k].b))
      .map(k => ({ coll: k, local: local[k] ? local[k].n : 0, server: server[k] ? server[k].n : 0 }));
  },

  /* ============================================================
     🧮 أرقام المطابقة (البند 9 فى الوثيقة) — من المكتبات المركزية بس
     ============================================================ */
  r2: (v) => Math.round((parseFloat(v) || 0) * 100) / 100,
  fingerprint: () => {
    const S = Core.get(), r2 = CloudDocs.r2;
    const months = new Set();
    ['invoices', 'returns', 'expenses', 'wastage', 'invoiceEdits', 'layaways'].forEach(k => (S[k] || []).forEach(x => {
      ['date', 'cancelledAt'].forEach(f => { if (x && x[f]) months.add(Core.localMonth(x[f])); });
    }));
    if (typeof Deposits !== 'undefined') Deposits.live().forEach(m => { if (m.dep === 'income') months.add(Core.localMonth(m.date)); });   // 💡 V20.6
    const profit = {};
    [...months].filter(Boolean).sort().forEach(m => { profit[m] = r2(ProfitLedger.summary(iso => !!iso && Core.localMonth(iso) === m).net); });
    const methods = {};
    if (typeof PayMethods !== 'undefined') PayMethods.all().forEach(m => { methods[m.id] = r2(PayMethods.getBalance(m.id)); });
    const people = {};
    (S.customers || []).forEach(c => { if (c && c.id != null) people[c.id] = r2(Balances.of(c.id)); });
    const items = {};
    (S.inventory || []).forEach(i => { if (i && i.id != null) items[i.id] = [r2(i.qty), r2((i.qty || 0) * (i.buyPrice || 0))]; });
    return { profit, methods, people, items };
  },
  /* الفرق بين بصمتين ← [{what, key, a, b}] */
  fingerprintDiff: (a, b) => {
    const out = [];
    const cmp = (what, x, y) => {
      const keys = new Set([...Object.keys(x || {}), ...Object.keys(y || {})]);
      keys.forEach(k => { const va = JSON.stringify((x || {})[k] === undefined ? null : x[k]), vb = JSON.stringify((y || {})[k] === undefined ? null : y[k]); if (va !== vb) out.push({ what, key: k, a: (x || {})[k], b: (y || {})[k] }); });
    };
    ['profit', 'methods', 'people', 'items'].forEach(w => cmp(w, (a || {})[w], (b || {})[w]));
    return out;
  },

  /* ============================================================
     🏠 أرقام النهارده (الرئيسية فى التطبيق + ملخص اليوم) — من المكتبات بس
     ============================================================ */
  today: (day) => {
    const S = Core.get(), r2 = CloudDocs.r2;
    const d = day || Core.todayLocal();
    const inDay = (iso) => !!iso && Core.localDate(iso) === d;
    const invs = SalesBook.invoices().filter(v => inDay(v.date));
    const P = ProfitLedger.summary(inDay);
    const rets = (S.returns || []).filter(r => inDay(r.date));
    const cash = typeof PayMethods !== 'undefined' ? PayMethods.getBalance('cash') : (S.safeBalance || 0);
    const others = typeof PayMethods !== 'undefined'
      ? PayMethods.active().filter(m => m.id !== 'cash').map(m => ({ id: m.id, name: m.name, icon: m.icon, bal: r2(PayMethods.getBalance(m.id)) })).filter(m => Math.abs(m.bal) > 0.001)
      : [];
    const BT = Balances.totals();
    const late = typeof DueTracker !== 'undefined' && DueTracker.overdueCustomers ? DueTracker.overdueCustomers().length : 0;
    const low = typeof Units !== 'undefined' && Units.lowStock ? Units.lowStock() : [];
    const sales = r2(SalesBook.total(inDay));
    const returnsTotal = r2(SalesBook.returnsTotal ? SalesBook.returnsTotal(inDay) : 0);
    const netSales = SalesBook.net ? r2(SalesBook.net(inDay)) : r2(sales - returnsTotal);   // 🧮 V20.2.1
    return {
      day: d, sales, returnsTotal, netSales, invoices: SalesBook.count(invs), profit: r2(P.net), returns: rets.length,
      cash: r2(cash), others, onCustomers: r2(BT.custOnThem), late,
      lowStock: low.slice(0, 30).map(i => ({ id: i.id, name: i.name, qty: i.qty })), lowCount: low.length,
      text: `مبيعات ${UI.cur(sales)} • صافى المبيعات ${UI.cur(netSales)} • صافى ربح ${ProfitLedger.netText ? ProfitLedger.netText(P.net) : UI.cur(P.net)} • ${SalesBook.count(invs)} فاتورة • ${rets.length} مرتجع`
    };
  }
};
if (typeof window !== 'undefined') window.CloudDocs = CloudDocs;
if (typeof module !== 'undefined') module.exports = CloudDocs;
