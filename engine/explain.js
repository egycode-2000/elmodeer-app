/* ============================================================
   explain.js — كتابة الرسايل "منسّقة ومفسّرة"
   ============================================================
   كل رسالة بتروح للعميل (فاتورة، مرتجع، إيصال، كشف، تذكير)
   بتتكتب بنفس الأسلوب: كل رقم جنبه كلمة بتقول هو إيه، وكل صنف
   فى سطوره لوحده — عشان أى حد يفهمها من غير ما يسأل.

   ليه سطرين للصنف ومش جدول؟ الواتساب على الموبايل مابيدّيش كل
   حرف نفس العرض، فالأعمدة مابتتصفّش. السطور تحت بعض هى اللى
   بتفضل منظمة على أى موبايل.
   ============================================================ */
'use strict';

const Explain = {
  SEP: '━━━━━━━━━━━━━━━',
  NUMS: ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'],
  DAYS: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],

  /* 1290 ← "1,290 ج" */
  money: (n) => {
    const v = Math.round((parseFloat(n) || 0) * 100) / 100;
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج';
  },

  qty: (n) => {
    const v = Math.round((parseFloat(n) || 0) * 1000) / 1000;
    return (typeof UI !== 'undefined' && UI.qty) ? UI.qty(v) : String(v);
  },

  pad: (n) => String(n).padStart(2, '0'),

  /* "الأحد 15-11-2026" */
  date: (iso) => {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d)) return '';
    // ‎ (LRM) حوالين الرقم: من غيرها التاريخ جوه جملة عربى بيتقلب ويظهر 2026-11-05
    return `${Explain.DAYS[d.getDay()]} \u200E${Explain.pad(d.getDate())}-${Explain.pad(d.getMonth() + 1)}-${d.getFullYear()}\u200E`;
  },

  /* "الأربعاء 04-11-2026 — الساعة 11:35 م" */
  dateTime: (iso) => {
    const d = iso ? new Date(iso) : new Date();
    if (isNaN(d)) return '';
    const h = d.getHours();
    return `${Explain.date(iso)} — الساعة ${h % 12 || 12}:${Explain.pad(d.getMinutes())} ${h < 12 ? 'ص' : 'م'}`;
  },

  /* اسم الوحدة لسطر فاتورة قديم أو جديد */
  unitOf: (line) => {
    if (line && line.unit) return line.unit;
    if (typeof Units !== 'undefined' && line) {
      const it = (Core.get().inventory || []).find(i => i.id === line.id);
      if (it) return Units.baseName(it);
    }
    return 'قطعة';
  },

  /* ============================================================
     🛒 الأصناف مفسّرة
     1️⃣ *جبنة رومى*
          الكمية: 2.5 كيلو
          سعر الكيلو: 180 ج
          ثمنها: *450 ج*
     ============================================================ */
  items: (lines, priceKey) => {
    priceKey = priceKey || 'sellPrice';
    return Bundles.view(lines).map((l, i) => {   // 🎁 V20.6: الباكج سطر بسعره على بعضه وتحته أصنافه
      const unit = Explain.unitOf(l);
      const price = parseFloat(l[priceKey]) || 0;
      const total = (parseFloat(l.qty) || 0) * price;
      return `${Explain.NUMS[i] || (i + 1) + '.'} *${l.name}*\n` + (l.note ? `     ${l.note}\n` : '') +
             `     الكمية: ${Explain.qty(l.qty)} ${unit}\n` +
             `     سعر ال${unit}: ${Explain.money(price)}\n` +
             `     ثمنها: *${Explain.money(total)}*`;
    }).join('\n\n');
  },

  /* "600 ج كاش + 400 ج فودافون كاش" */
  payments: (payments, paid) => {
    const name = (m) => (typeof PayMethods !== 'undefined') ? PayMethods.shortName(m) : (m || 'كاش');
    if (Array.isArray(payments) && payments.length) {
      return payments.filter(p => p.amount > 0).map(p => `${Explain.money(p.amount)} ${name(p.methodId)}`).join(' + ');
    }
    return paid > 0 ? Explain.money(paid) : '';
  },

  /* 📒 حال الحساب: before = الرصيد قبل، after = الرصيد بعد (موجب = عليه) */
  balanceWord: (bal, prefix) => {
    if (bal > 0.01) return `${prefix || ''}عليك ${Explain.money(bal)}`;
    if (bal < -0.01) return `${prefix || ''}لك عندنا ${Explain.money(-bal)}`;
    return 'متعادل';
  },

  accountSection: (before, after, deltaLabel) => {
    const lines = ['📒 *حسابك معانا:*'];
    if (before > 0.01) lines.push(`     كان عليك قبل كده: ${Explain.money(before)}`);
    else if (before < -0.01) lines.push(`     🟢 كان لك عندنا قبل كده: ${Explain.money(-before)}`);
    else lines.push('     كان حسابك متعادل');
    const delta = Math.round((after - before) * 100) / 100;
    if (deltaLabel !== false) {
      if (delta > 0.01) lines.push(`     ${deltaLabel || 'اتضاف عليك من العملية دى'}: ${Explain.money(delta)}`);
      else if (delta < -0.01) lines.push(`     اتخصم من حسابك: ${Explain.money(-delta)}`);
    }
    if (after > 0.01) lines.push(`     📌 *إجمالى المستحق عليك دلوقتى: ${Explain.money(after)}*`);
    else if (after < -0.01) lines.push(`     🟢 *لك عندنا دلوقتى: ${Explain.money(-after)}*`);
    else lines.push('     ✔️ *حسابك متسدّد بالكامل*');
    return lines.join('\n');
  },

  /* 📒 V20.5: حساب العميل وقت العملية (مرتجع • تبديل). b = {before, after, today}
     when = «المرتجع» أو «التبديل». لو حسابه اتغيّر بعدها بيزيد سطر «حسابك النهارده». */
  balanceNow: (bal) => bal > 0.01 ? `متبقى عليك ${Explain.money(bal)}` : bal < -0.01 ? `لك عندنا ${Explain.money(-bal)}` : 'خالص',
  todayLine: (b) => Math.abs((b.today || 0) - (b.after || 0)) > 0.01 ? `     📅 حسابك النهارده: *${Explain.balanceNow(b.today)}*` : '',
  eventAccount: (b, when) => {
    const M = Explain.money, L = ['📒 *حسابك معانا:*'];
    const delta = Math.round((b.after - b.before) * 100) / 100;
    if (Math.abs(delta) > 0.01) {
      L.push(b.before > 0.01 ? `     كان عليك قبل ${when}: ${M(b.before)}` : b.before < -0.01 ? `     كان لك عندنا قبل ${when}: ${M(-b.before)}` : `     كان حسابك خالص قبل ${when}`);
      L.push(delta < 0 ? `     اتخصم من حسابك: ${M(-delta)}` : `     اتضاف على حسابك: ${M(delta)}`);
    }
    L.push(b.after > 0.01 ? `     📌 *المتبقى عليك بعد ${when}: ${M(b.after)}*` : b.after < -0.01 ? `     🟢 *لك عندنا بعد ${when}: ${M(-b.after)}*` : `     ✔️ *حسابك خالص بعد ${when}*`);
    const t = Explain.todayLine(b); if (t) L.push(t);
    return L.join('\n');
  },

  /* ============================================================
     ✍️ words — المبلغ بالحروف (تفقيط)
     991 ← "فقط تسعمائة وواحد وتسعون جنيهاً لا غير"
     ============================================================ */
  _ONES: ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'],
  _TEENS: ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'],
  _TENS: ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'],
  _HUNDREDS: ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'],

  _below1000: (n) => {
    const h = Math.floor(n / 100), r = n % 100, parts = [];
    if (h) parts.push(Explain._HUNDREDS[h]);
    if (r) {
      if (r < 10) parts.push(Explain._ONES[r]);
      else if (r < 20) parts.push(Explain._TEENS[r - 10]);
      else { const o = r % 10, t = Math.floor(r / 10); parts.push(o ? `${Explain._ONES[o]} و${Explain._TENS[t]}` : Explain._TENS[t]); }
    }
    return parts.join(' و');
  },

  _scale: (n, one, two, few, many) => {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return `${Explain._below1000(n)} ${few}`;
    return `${Explain._below1000(n)} ${many}`;
  },

  numWords: (n) => {
    n = Math.floor(Math.abs(n));
    if (n === 0) return 'صفر';
    const parts = [];
    const bil = Math.floor(n / 1e9), mil = Math.floor(n % 1e9 / 1e6), th = Math.floor(n % 1e6 / 1e3), rest = n % 1000;
    if (bil) parts.push(Explain._scale(bil, 'مليار', 'ملياران', 'مليارات', 'مليار'));
    if (mil) parts.push(Explain._scale(mil, 'مليون', 'مليونان', 'ملايين', 'مليون'));
    if (th) parts.push(Explain._scale(th, 'ألف', 'ألفان', 'آلاف', 'ألف'));
    if (rest) parts.push(Explain._below1000(rest));
    return parts.join(' و');
  },

  /* التمييز: جنيه — جنيهان — 3 جنيهات — 11 جنيهاً — 100 جنيه */
  _counted: (n, w) => {
    const r = n % 100;
    if (n === 1) return `${w.one} واحد`;
    if (n === 2) return w.two;
    const num = Explain.numWords(n);
    if (r >= 3 && r <= 10) return `${num} ${w.few}`;
    if (r >= 11 && r <= 99) return `${num} ${w.acc}`;
    // مائتان جنيه ← مائتا جنيه • ألفان جنيه ← ألفا جنيه (الإضافة)
    return `${num.replace(/(مائت|ألف|مليون|مليار)ان$/, '$1ا')} ${w.one}`;
  },

  words: (amount) => {
    const v = Math.round(Math.abs(amount || 0) * 100);
    const pounds = Math.floor(v / 100), pt = v % 100;
    const P = { one: 'جنيه', two: 'جنيهان', few: 'جنيهات', acc: 'جنيهاً' };
    const Q = { one: 'قرش', two: 'قرشان', few: 'قروش', acc: 'قرشاً' };
    if (!pounds && !pt) return 'صفر جنيه';
    const parts = [];
    if (pounds) parts.push(Explain._counted(pounds, P));
    if (pt) parts.push(Explain._counted(pt, Q));
    return `فقط ${parts.join(' و')} لا غير`;
  }
};

if (typeof window !== 'undefined') window.Explain = Explain;
