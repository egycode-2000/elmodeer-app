/* ============================================================
   msg-vars.js — محرّك متغيّرات الرسايل (Message Variables)
   ============================================================
   المتغيّر = كلمة بين قوسين {name} بتتبدل وقت الإرسال بقيمة
   حقيقية. قبل كده كل قالب كان ليه متغيّراته بس — لو حطيت
   {date} فى تذكير الدين كانت بتوصل للعميل حرفياً كده {date}.

   دلوقتى فى 3 مجموعات:
     🌐 عامة     — شغالة فى أى رسالة فى البرنامج (اسم المعرض، التاريخ…)
     👤 العميل   — بيانات العميل ورصيده من الكشف الموحّد
     📄 الرسالة  — خاصة بنوع الرسالة (رقم الفاتورة، الأصناف…)

   القاعدة الذهبية:
     • متغيّر معروف ومالوش قيمة فى الرسالة دى ← بيتشال بهدوء،
       والسطر بتاعه لو فضى بيتشال كمان. العميل مايشوفش {x} أبداً.
     • متغيّر مكتوب غلط (مش معروف خالص) ← بيفضل، والإرسال بيقف
       ويقولك فين الغلط. عشان غلطة إملائية ماتعدّيش.
   ============================================================ */
'use strict';

const MsgVars = {

  /* ---------- 🌐 المتغيّرات العامة ---------- */
  GLOBAL: [
    ['{showroom}',      'اسم المعرض'],
    ['{showroomPhone}', 'رقم المعرض'],
    ['{address}',       'عنوان المعرض'],
    ['{date}',          'تاريخ النهارده'],
    ['{time}',          'الساعة دلوقتى'],
    ['{day}',           'اسم اليوم (السبت…)']
  ],

  /* ---------- 👤 متغيّرات العميل ---------- */
  CONTACT: [
    ['{name}',          'اسم العميل'],
    ['{phone}',         'رقم العميل'],
    ['{balance}',       'رصيده الحالى (رقم)'],
    ['{balanceStatus}', 'حالة الحساب (عليه/له/متعادل)']
  ],

  /* ---------- 📄 متغيّرات كل نوع رسالة ---------- */
  CONTEXT: {
    customerDebtReminder:  [['{amount}', 'المبلغ المتبقى']],
    customerStatement:     [['{total}', 'إجمالى التعاملات'], ['{paid}', 'المدفوع'], ['{debt}', 'المتبقى']],
    salesInvoiceReceipt:   [['{invoiceId}', 'رقم الفاتورة'], ['{items}', 'الأصناف'], ['{total}', 'الإجمالى'],
                            ['{paid}', 'المدفوع'], ['{remaining}', 'المتبقى']],
    supplierBalanceNotice: [['{amount}', 'المستحق للمورد']],
    supplierStatement:     [['{supplied}', 'إجمالى التوريدات'], ['{paid}', 'المدفوع'], ['{balance}', 'الرصيد']],
    // ⏳ V9: تذكيرات الآجل والأحداث الجديدة
    dueSoon:        [['{invoiceId}', 'رقم الفاتورة'], ['{dueDate}', 'ميعاد السداد'], ['{amount}', 'المبلغ المطلوب']],
    dueToday:       [['{invoiceId}', 'رقم الفاتورة'], ['{dueDate}', 'ميعاد السداد'], ['{amount}', 'المبلغ المطلوب'], ['{balance}', 'إجمالى حسابه']],
    dueLate:        [['{invoiceId}', 'رقم الفاتورة'], ['{dueDate}', 'ميعاد السداد'], ['{daysLate}', 'متأخر كام يوم'], ['{amount}', 'المبلغ المطلوب'], ['{balance}', 'إجمالى حسابه']],
    welcome:        [],
    layawayCreated: [['{item}', 'الصنف المحجوز'], ['{qty}', 'الكمية'], ['{price}', 'الثمن'], ['{deposit}', 'العربون'], ['{remaining}', 'الباقى عند الاستلام']],
    layawayWaiting: [['{item}', 'الصنف المطلوب'], ['{qty}', 'الكمية'], ['{price}', 'الثمن'], ['{deposit}', 'العربون']],
    layawayArrived: [['{item}', 'الصنف اللى وصل'], ['{qty}', 'الكمية'], ['{remaining}', 'الباقى عند الاستلام']],
    supplierPayment:[['{amount}', 'المبلغ'], ['{method}', 'طريقة الدفع']]
  },

  DAYS: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],

  /* كل المتغيّرات اللى البرنامج يعرفها — من كل المجموعات ومن قوالب
     الفاتورة والمرتجع. أى متغيّر برّه القائمة دى = غلطة كتابة. */
  known: () => {
    const set = new Set();
    const add = (list) => (list || []).forEach(([v]) => set.add(v.replace(/[{}]/g, '')));
    add(MsgVars.GLOBAL); add(MsgVars.CONTACT);
    Object.values(MsgVars.CONTEXT).forEach(add);
    if (typeof InvoiceTemplate !== 'undefined') add(InvoiceTemplate.VARS);
    if (typeof ReturnTemplate !== 'undefined') add(ReturnTemplate.VARS);
    if (typeof ExchangeTemplate !== 'undefined') add(ExchangeTemplate.VARS);
    ['customer', 'category', 'footer'].forEach(k => set.add(k));
    return set;
  },

  /* ---------- القيم العامة ---------- */
  globals: () => {
    const S = Core.get();
    const b = (S.settings && S.settings.brand) || {};
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return {
      showroom:      S.settings.showroomName || '',
      showroomPhone: b.phone || S.settings.showroomPhone || '',
      address:       b.address || '',
      date:          `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`,
      time:          `${pad(now.getHours() % 12 || 12)}:${pad(now.getMinutes())} ${now.getHours() < 12 ? 'ص' : 'م'}`,
      day:           MsgVars.DAYS[now.getDay()]
    };
  },

  /* ---------- قيم العميل — من الكشف الموحّد ---------- */
  contactVals: (ctx) => {
    const S = Core.get();
    ctx = ctx || {};
    let c = null;
    if (ctx.customerId != null) c = (S.customers || []).find(x => x.id === ctx.customerId) || null;
    // مفيش id؟ نحاول بالاسم — بس لو الاسم مطابق لعميل واحد بالظبط
    if (!c && ctx.name) {
      const hits = (S.customers || []).filter(x => x.name === ctx.name);
      if (hits.length === 1) c = hits[0];
    }
    if (!c) return ctx.name ? { name: ctx.name } : {};

    let bal = 0;
    if (typeof ContactLedger !== 'undefined') bal = ContactLedger.calculateBalance(c.id);
    const cur = (n) => (typeof UI !== 'undefined' && UI.cur) ? UI.cur(n) : String(n);
    return {
      name: c.name || '',
      phone: c.phone || '',
      balance: cur(Math.abs(bal)),
      balanceStatus: bal > 0.01 ? `عليك ${cur(bal)}`
                   : bal < -0.01 ? `ليك عندنا ${cur(Math.abs(bal))}`
                   : 'الحساب متعادل'
    };
  },

  /* ============================================================
     🔤 fill — التبديل الموحّد لكل رسايل البرنامج
     data: قيم الرسالة نفسها (ليها الأولوية)
     ctx:  { customerId, name } — عشان نجيب بيانات العميل
     ============================================================ */
  fill: (template, data, ctx) => {
    if (!template) return '';
    data = data || {};
    ctx = Object.assign({ name: data.name || data.customer }, ctx || {});

    // الأولوية: قيم الرسالة ← بيانات العميل ← العامة
    const vals = Object.assign({}, MsgVars.globals(), MsgVars.contactVals(ctx));
    Object.entries(data).forEach(([k, v]) => {
      if (v !== null && v !== undefined) vals[k] = v;
    });

    const known = MsgVars.known();
    Object.keys(vals).forEach(k => known.add(k));

    let out = String(template).replace(/\{\{?\s*([a-zA-Z_]\w*)\s*\}?\}/g, (whole, key) => {
      if (Object.prototype.hasOwnProperty.call(vals, key)) {
        const v = vals[key];
        return (v === null || v === undefined) ? '' : String(v);
      }
      if (known.has(key)) return '\u0000';   // معروف ومالوش قيمة هنا ← علامة للتنظيف
      return whole;                          // غلطة كتابة ← تفضل عشان الإرسال يقف
    });

    /* 🧹 تنظيف السطور اللى فيها متغيّر فاضى:
       • "📊 الإجمالى: {total}" ← سطر تسمية قيمته فاضية ← يتشال كله
       • "أهلاً {name} 🌹"       ← جملة عادية ← يفضل من غير المتغيّر
       • سطر بقى رموز بس       ← يتشال */
    out = out.split('\n').filter(line => {
      if (!line.includes('\u0000')) return true;
      if (/[:：]\s*[*_~]*\s*\u0000/.test(line)) return false;
      const rest = line.replace(/\u0000/g, '').replace(/[\s\p{P}\p{S}‍️]/gu, '');
      return rest.length > 0;
    }).map(line => line.replace(/\u0000/g, '').replace(/ {2,}/g, ' ').replace(/\s+$/, ''))
      .join('\n');

    return out.replace(/\n{3,}/g, '\n\n').trim();
  },

  /* ============================================================
     🧩 chipsHTML — أزرار المتغيّرات (بتتضاف مكان المؤشر بالضغط)
     ============================================================ */
  chipsHTML: (textareaId, contextVars, opts) => {
    opts = opts || {};
    const chip = (v, d, color) => `<button type="button" title="${d}"
        onclick="MsgVars.insert('${textareaId}','${v}')"
        style="border:1px solid ${color}55;background:${color}14;color:${color};border-radius:16px;
               padding:3px 10px;font-size:11.5px;font-weight:800;cursor:pointer;margin:2px;font-family:inherit;">
        <span style="direction:ltr;display:inline-block;">${v}</span>
        <span style="font-weight:600;opacity:.8;">${d}</span></button>`;
    const group = (title, list, color) => (list && list.length) ? `
      <div style="margin-bottom:6px;">
        <div style="font-size:11px;font-weight:800;color:var(--text-secondary);margin-bottom:2px;">${title}</div>
        <div style="display:flex;flex-wrap:wrap;">${list.map(([v, d]) => chip(v, d, color)).join('')}</div>
      </div>` : '';

    return `<div style="background:var(--bg-surface);border:1px dashed var(--border, #cbd5e1);border-radius:8px;padding:8px 10px;margin-bottom:8px;">
      <div style="font-size:11px;color:var(--text-secondary);margin-bottom:6px;">👆 اضغط على أى متغيّر يتحط مكان المؤشر فى القالب</div>
      ${group('📄 خاصة بالرسالة دى', contextVars, '#128C7E')}
      ${opts.noContact ? '' : group('👤 بيانات العميل', MsgVars.CONTACT, '#2563EB')}
      ${group('🌐 عامة — شغالة فى أى رسالة', MsgVars.GLOBAL, '#7c3aed')}
    </div>`;
  },

  /* 🧩 V20.5: الخانات مقسّمة مجموعات، والاسم العربى الأول.
     groups: [{ title, color, vars: [[token, اسم], …] }] */
  groupsHTML: (textareaId, groups) => `<div style="background:var(--bg-surface);border:1px dashed var(--border, #cbd5e1);border-radius:8px;padding:8px 10px;margin-bottom:8px;">
      <div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:6px;">👆 دوس على أى خانة تتحط مكان المؤشر</div>
      ${groups.map(g => `<div style="margin-bottom:6px;"><div style="font-size:11.5px;font-weight:800;color:var(--text-secondary);margin-bottom:2px;">${g.title}</div>
        <div style="display:flex;flex-wrap:wrap;">${g.vars.map(([v, d]) => `<button type="button" onclick="MsgVars.insert('${textareaId}','${v}')"
          style="border:1px solid ${g.color}55;background:${g.color}14;color:${g.color};border-radius:16px;padding:4px 11px;font-size:12px;font-weight:800;cursor:pointer;margin:2px;font-family:inherit;">${d} <span style="direction:ltr;display:inline-block;font-weight:600;opacity:.7;font-size:10.5px;">${v}</span></button>`).join('')}</div></div>`).join('')}
    </div>`,

  /* ⚠️ V20.5: الخانات المكتوبة غلط فى قالب — vars = خانات القالب نفسه.
     bad = مش معروفة خالص (الإرسال بيقف بسببها) • foreign = بتاعة رسالة تانية (هتطلع فاضية) */
  check: (text, vars) => {
    const names = (list) => (list || []).map(([v]) => v.replace(/[{}]/g, ''));
    const mine = new Set([...names(vars), ...names(MsgVars.GLOBAL), ...names(MsgVars.CONTACT)]);
    const known = MsgVars.known(), out = [], seen = new Set();
    const RE = /\{\{?\s*([a-zA-Z_]\w*)\s*\}?\}/g;
    let m;
    while ((m = RE.exec(String(text || '')))) {
      const k = m[1]; if (mine.has(k) || seen.has(k)) continue;
      seen.add(k);
      let best = '', d = 99;
      mine.forEach(x => { const n = MsgVars._dist(k.toLowerCase(), x.toLowerCase()); if (n < d) { d = n; best = x; } });
      out.push({ key: k, bad: !known.has(k), hint: d <= Math.max(2, Math.floor(k.length / 3)) ? best : '' });
    }
    return out;
  },
  _dist: (a, b) => {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  },

  /* إدخال المتغيّر مكان المؤشر بالظبط، مش فى آخر النص */
  insert: (textareaId, token) => {
    const el = document.getElementById(textareaId);
    if (!el) return;
    const start = el.selectionStart != null ? el.selectionStart : el.value.length;
    const end = el.selectionEnd != null ? el.selectionEnd : el.value.length;
    el.value = el.value.slice(0, start) + token + el.value.slice(end);
    el.focus();
    const pos = start + token.length;
    try { el.setSelectionRange(pos, pos); } catch (_) {}
    // نبلّغ الهاندلرز (حفظ/معاينة) إن النص اتغيّر
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },

  /* ============================================================
     🎨 toHTML — تحويل تنسيق واتساب لشكل مرئى فى المعاينة
     *غامق*  _مائل_  ~مشطوب~  ```ثابت```
     ============================================================ */
  toHTML: (text) => {
    const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return esc(text)
      .replace(/```([\s\S]+?)```/g, '<code style="font-family:monospace;">$1</code>')
      .replace(/(^|[\s>(])\*([^*\n]+)\*(?=[\s<.,!?:)]|$)/gm, '$1<strong>$2</strong>')
      .replace(/(^|[\s>(])_([^_\n]+)_(?=[\s<.,!?:)]|$)/gm, '$1<em>$2</em>')
      .replace(/(^|[\s>(])~([^~\n]+)~(?=[\s<.,!?:)]|$)/gm, '$1<del>$2</del>');
  },

  /* فقاعة واتساب جاهزة للمعاينة */
  bubbleHTML: (text, id) => `
    <div style="background:#EFEAE2;border-radius:10px;padding:14px;">
      <div style="background:#D9FDD3;border-radius:8px 8px 2px 8px;padding:11px 13px;box-shadow:0 1px 1px rgba(0,0,0,.1);max-width:100%;">
        <div ${id ? `id="${id}"` : ''} style="font-size:13px;line-height:1.8;white-space:pre-wrap;word-break:break-word;color:#111B21;text-align:right;">${MsgVars.toHTML(text)}</div>
        <div style="text-align:left;font-size:10px;color:#667781;margin-top:4px;">${MsgVars.globals().time} ✓✓</div>
      </div>
    </div>`
};

if (typeof window !== 'undefined') window.MsgVars = MsgVars;
