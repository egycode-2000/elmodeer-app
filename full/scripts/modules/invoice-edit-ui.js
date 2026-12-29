/* ============================================================
   invoice-edit-ui.js — V19.6: زرار "✏️ تعديل فاتورة"
   ============================================================
   الزرار ← (صلاحية + كود التعديل) ← نافذة اختيار الفاتورة
   ← شاشة التعديل (نفس شاشة البيع الكبيرة) ← نبعت التصحيح للعميل؟
   الحساب كله فى InvoiceEdit (core/invoice-book.js) — هنا شكل بس.
   ============================================================ */
'use strict';

const InvEditUI = {
  _ok: 0,          // آخر وقت الكود اتكتب صح (يفضل مفتوح 10 دقايق فى نفس الجلسة)
  _st: { q: '', period: 'today', sort: 'desc', open: null },

  can: () => typeof Auth === 'undefined' || Auth.isAdmin() || Auth.hasPerm('editInvoices'),

  /* 🚪 الدخول: صلاحية ← كود ← نافذة الاختيار (أو فاتورة معيّنة على طول) */
  open: async (invId) => {
    if (!InvEditUI.can()) return UI.toast('🔒 تعديل الفواتير محتاج صلاحية "تعديل الفواتير بعد الحفظ" — من الإعدادات ← المستخدمين', 'error');
    if (!(await InvEditUI.unlock())) return;
    if (invId) return InvEditUI.start(invId);
    InvEditUI.pick();
  },

  unlock: () => new Promise((resolve) => {
    if (Date.now() - InvEditUI._ok < 10 * 60000) return resolve(true);
    InvEditUI._codeModal(InvoiceEdit.hasCode() ? 'enter' : 'setup', resolve);
  }),

  /* 🔐 نافذة الكود: setup (أول مرة) • enter • change (من الإعدادات) */
  _codeModal: (mode, done) => {
    document.getElementById('ieCode')?.remove();
    const ov = document.createElement('div'); ov.className = 'em-ov'; ov.id = 'ieCode';
    const title = mode === 'setup' ? 'كود تعديل الفواتير' : mode === 'change' ? 'تغيير كود تعديل الفواتير' : 'اكتب كود تعديل الفواتير';
    const sub = mode === 'setup' ? 'أول مرة — اعمل الكود اللى هيفتح التعديل' : mode === 'change' ? 'اكتب الكود القديم، وبعدين الجديد مرتين' : 'التعديل مقفول بكود — اكتبه عشان تكمّل';
    const inp = (id, ph) => `<input id="${id}" class="em-in em-code" type="password" inputmode="numeric" autocomplete="off" placeholder="${ph}">`;
    ov.innerHTML = `<div class="em-card" style="width:440px;">
      <div class="em-head"><span style="font-size:22px">🔐</span><div><h2>${title}</h2><div class="em-sub">${sub}</div></div></div>
      <div class="em-body">
        ${mode === 'setup' ? `<div class="em-note">الكود ده لصاحب المعرض أو اللى يثق فيه. أى تعديل فاتورة بعد كده هيطلبه، وبيتسجّل مين عدّل وإمتى.</div>` : ''}
        ${mode !== 'setup' ? `<label>${mode === 'change' ? 'الكود القديم' : 'الكود'}</label>${inp('ie_c0', '••••')}` : ''}
        ${mode !== 'enter' ? `<label>الكود الجديد (4 أرقام أو أكتر)</label>${inp('ie_c1', '••••')}<label>اكتبه تانى للتأكيد</label>${inp('ie_c2', '••••')}` : ''}
        <div id="ie_msg" class="em-msg"></div>
        ${mode === 'setup' ? `<div class="em-tip">⚙️ تغييره بعدين: الإعدادات ← "🔐 كود تعديل الفواتير" (بيطلب الكود القديم الأول)</div>` : ''}
        <div style="display:flex;gap:8px;">
          <button class="em-btn em-go" id="ie_ok">${mode === 'setup' ? '✅ احفظ الكود وكمّل' : mode === 'change' ? '✅ غيّر الكود' : '🔓 افتح'}</button>
          <button class="em-btn em-ghost" id="ie_cancel" data-esc>إلغاء</button>
        </div>
      </div></div>`;
    document.body.appendChild(ov);
    const $ = (id) => document.getElementById(id);
    const msg = (t, ok) => { const m = $('ie_msg'); m.textContent = t; m.style.color = ok ? '#15803d' : '#b91c1c'; };
    const close = (v) => { ov.remove(); done && done(v); };
    const live = () => { const a = $('ie_c1'), b = $('ie_c2'); if (a && b && b.value) msg(a.value === b.value ? '✔️ الكودين زى بعض' : '✖ الكودين مش زى بعض', a.value === b.value); };
    ['ie_c1', 'ie_c2'].forEach(id => { const e = $(id); if (e) e.oninput = live; });
    const go = () => {
      if (mode !== 'setup') {
        const r = InvoiceEdit.check(($('ie_c0') || {}).value || '');
        if (r === 'locked') return msg('🔒 محاولات غلط كتير — جرّب تانى بعد 5 دقايق');
        if (r !== 'ok') return msg('✖ الكود غلط');
        if (mode === 'enter') { InvEditUI._ok = Date.now(); return close(true); }
      }
      const a = $('ie_c1').value.trim(), b = $('ie_c2').value.trim();
      if (!/^\d{4,}$/.test(a)) return msg('الكود لازم يبقى 4 أرقام أو أكتر');
      if (a !== b) return msg('✖ الكودين مش زى بعض');
      InvoiceEdit.setCode(a);
      InvEditUI._ok = Date.now();
      UI.toast(mode === 'change' ? '✅ الكود اتغيّر' : '✅ الكود اتعمل', 'success');
      close(true);
    };
    $('ie_ok').onclick = go;
    $('ie_cancel').onclick = () => close(false);
    ov.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } if (e.key === 'Escape') { e.stopPropagation(); close(false); } });
    setTimeout(() => (ov.querySelector('input') || {}).focus && ov.querySelector('input').focus(), 30);
  },
  changeCode: () => InvEditUI._codeModal(InvoiceEdit.hasCode() ? 'change' : 'setup', () => { if (typeof SettingsModule !== 'undefined' && document.querySelector('#page-settings.active')) SettingsModule.render(); }),

  /* ============================================================
     🧾 نافذة اختيار الفاتورة — بحث برقم أو اسم أو موبايل • فترة • ترتيب
     ============================================================ */
  pick: () => {
    document.getElementById('iePick')?.remove();
    const st = InvEditUI._st;
    const ov = document.createElement('div'); ov.className = 'em-ov'; ov.id = 'iePick';
    const seg = (group, items, cur) => `<div class="em-seg">${items.map(([k, t]) => `<button type="button" class="${k === cur ? 'on' : ''}" data-${group}="${k}">${t}</button>`).join('')}</div>`;
    ov.innerHTML = `<div class="em-card em-pick">
      <div class="em-head"><span style="font-size:22px">✏️</span><div><h2>تعديل فاتورة</h2><div class="em-sub">اختار الفاتورة — دوسة على الفاتورة تفتح تفاصيلها • "✏️ تعديل" تفتحها للتعديل</div></div><button class="em-x" id="ie_close">✕ قفل (Esc)</button></div>
      <div class="em-tools">
        <input id="ie_q" class="em-in" placeholder="🔍 رقم الفاتورة أو اسم العميل أو موبايله" value="${UI.esc(st.q)}" autocomplete="off">
        ${seg('p', [['today', 'النهارده'], ['week', 'آخر 7 أيام'], ['month', 'الشهر ده'], ['all', 'الكل']], st.period)}
        ${seg('s', [['desc', '⬇️ الأحدث أولاً'], ['asc', '⬆️ الأقدم أولاً']], st.sort)}
      </div>
      <div class="em-list" id="ie_list"></div>
      <div class="em-foot"><span id="ie_count"></span><span>⌨️ اكتب رقم الفاتورة واضغط Enter يفتحها على طول</span></div>
    </div>`;
    document.body.appendChild(ov);
    const q = document.getElementById('ie_q');
    q.oninput = () => { st.q = q.value; InvEditUI._paintList(); };
    q.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const n = parseInt(q.value); if (n && (Core.get().invoices || []).some(v => v.id === n)) InvEditUI.start(n); else { const f = InvEditUI._list()[0]; if (f) InvEditUI.start(f.id); } }
    };
    ov.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => { st.period = b.dataset.p; ov.querySelectorAll('[data-p]').forEach(x => x.classList.toggle('on', x === b)); InvEditUI._paintList(); }; });
    ov.querySelectorAll('[data-s]').forEach(b => { b.onclick = () => { st.sort = b.dataset.s; ov.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); InvEditUI._paintList(); }; });
    document.getElementById('ie_close').onclick = () => ov.remove();
    ov.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); ov.remove(); } });
    InvEditUI._paintList();
    setTimeout(() => q.focus(), 30);
  },

  _list: () => {
    const S = Core.get(), st = InvEditUI._st;
    const now = new Date(), day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const from = st.period === 'today' ? day0 : st.period === 'week' ? day0 - 6 * 864e5 : st.period === 'month' ? new Date(now.getFullYear(), now.getMonth(), 1).getTime() : 0;
    const raw = String(st.q || '').trim();
    const qn = (typeof SmartSearch !== 'undefined' && SmartSearch.norm) ? SmartSearch.norm(raw) : raw.toLowerCase();
    const custs = new Map((S.customers || []).map(c => [c.id, c]));
    let list = (S.invoices || []).filter(v => !v.exchangeId);
    if (raw) {
      list = list.filter(v => {
        if (String(v.id) === raw || String(v.id).startsWith(raw)) return true;
        const c = custs.get(v.customerId);
        const hay = `${v.customerName || ''} ${c ? c.name + ' ' + (c.phone || '') : ''}`;
        const h = (typeof SmartSearch !== 'undefined' && SmartSearch.norm) ? SmartSearch.norm(hay) : hay.toLowerCase();
        return h.includes(qn);
      });
    } else if (from) list = list.filter(v => new Date(v.date).getTime() >= from);
    list.sort((a, b) => (new Date(a.date) - new Date(b.date)) * (st.sort === 'asc' ? 1 : -1) || (a.id - b.id) * (st.sort === 'asc' ? 1 : -1));
    return list;
  },

  _paintList: () => {
    const box = document.getElementById('ie_list'); if (!box) return;
    const S = Core.get(), st = InvEditUI._st, all = InvEditUI._list(), list = all.slice(0, 60);
    const ret = new Set((S.returns || []).map(r => r.invoiceId));
    const p2 = (x) => String(x).padStart(2, '0');
    const dt = (d) => { d = new Date(d); return `${p2(d.getDate())}-${p2(d.getMonth() + 1)} • ${p2(d.getHours() % 12 || 12)}:${p2(d.getMinutes())} ${d.getHours() < 12 ? 'ص' : 'م'}`; };
    box.innerHTML = list.map(v0 => {
      const cur = InvoiceBook.current(v0), items = Bundles.view(cur.items), open = st.open === v0.id;
      const tags = [
        InvoiceBook.wasSent(v0.id) ? '<span class="em-tag">📲 اتبعتت للعميل</span>' : '',
        ret.has(v0.id) ? '<span class="em-tag">↩️ فيها مرتجع</span>' : '',
        cur.edited ? `<span class="em-tag">✏️ اتعدّلت ${cur.editCount > 1 ? cur.editCount + ' مرات' : 'قبل كده'}</span>` : '',
        cur.remaining > 0.009 ? '<span class="em-tag">⏳ آجل</span>' : '<span class="em-tag">✅ مدفوعة</span>'
      ].join('');
      return `<div class="em-inv ${open ? 'open' : ''}" data-open="${v0.id}">
        <div class="em-no"><b>#${v0.id}</b><small>${dt(v0.date)}</small></div>
        <div class="em-mid"><div class="em-c">${UI.esc(v0.customerName || '💵 عميل نقدى')}</div>
          <div class="em-items">${items.slice(0, 3).map(i => `${UI.esc(i.name)} × ${UI.qty(i.qty)}`).join(' • ')}${items.length > 3 ? ` • +${items.length - 3} كمان` : ''}</div>
          <div class="em-tags">${tags}</div></div>
        <div class="em-nums"><div class="em-n"><small>الإجمالى</small><b>${UI.cur(cur.total)}</b></div><div class="em-n"><small>المدفوع</small><b>${UI.cur(cur.paid)}</b></div><div class="em-n"><small>الباقى</small><b>${UI.cur(cur.remaining)}</b></div></div>
        <button class="em-btn" data-edit="${v0.id}">✏️ تعديل</button></div>
        ${open ? `<div class="em-det"><table><thead><tr><th>#</th><th class="r">الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالى</th></tr></thead><tbody>
          ${items.map((i, n) => `<tr><td>${n + 1}</td><td class="r">${UI.esc(i.name)}${Bundles.subHTML(i)}</td><td>${UI.qty(i.qty)} ${UI.esc(i.unit || '')}</td><td>${UI.cur(i.sellPrice)}</td><td><b>${UI.cur(i.qty * i.sellPrice)}</b></td></tr>`).join('')}
          </tbody></table><div class="em-sub" style="margin-top:5px">البائع: ${UI.esc(v0.by || '—')} • الدفع: ${UI.esc((v0.payments && v0.payments.length) ? PayMethods.describePayments(v0.payments) : 'آجل')}</div></div>` : ''}`;
    }).join('') || `<div class="em-empty">${st.q ? 'مفيش فاتورة بالبحث ده' : 'مفيش فواتير فى الفترة دى — جرّب "الكل"'}</div>`;
    const c = document.getElementById('ie_count');
    if (c) c.textContent = `ظاهر ${list.length} من ${all.length} فاتورة`;
    box.querySelectorAll('[data-edit]').forEach(b => { b.onclick = (e) => { e.stopPropagation(); InvEditUI.start(parseInt(b.dataset.edit)); }; });
    box.querySelectorAll('[data-open]').forEach(d => { d.onclick = () => { const id = parseInt(d.dataset.open); st.open = st.open === id ? null : id; InvEditUI._paintList(); }; });
  },

  /* ▶️ فتح فاتورة للتعديل */
  start: (invId) => {
    const inv = (Core.get().invoices || []).find(v => v.id === invId);
    if (!inv) return UI.toast('الفاتورة مش موجودة', 'error');
    if (inv.exchangeId) return UI.toast('دى فاتورة تبديل — اتعامل معاها من التبديل أو المرتجع', 'error');
    const age = (Date.now() - new Date(inv.date).getTime()) / 864e5;
    if (age > 30 && !confirm(`الفاتورة #${inv.id} عدّى عليها ${Math.floor(age)} يوم. متأكد إنك عايز تعدّلها؟\n(الفرق هيتسجّل بتاريخ النهارده)`)) return;
    document.getElementById('iePick')?.remove();
    SalesModule.openEdit(invId);
  },

  /* 📲 بعد الحفظ: نبعت التصحيح؟ (لو الفاتورة اتبعتت قبل كده) */
  afterSave: (rec) => {
    const S = Core.get();
    const cust = rec.customerId ? (S.customers || []).find(c => c.id === rec.customerId) : null;
    const word = rec.delta < 0 ? `تم تنزيل ${UI.cur(-rec.delta)}` : rec.delta > 0 ? `زيادة ${UI.cur(rec.delta)}` : 'من غير فرق';
    UI.toast(`✅ الفاتورة #${rec.invoiceId} اتعدّلت (${word})`, 'success');
    if (!cust || !cust.phone || !InvoiceBook.wasSent(rec.invoiceId)) return;
    const ask = S.settings.invEditAskSend !== false;
    if (!ask) return;
    document.getElementById('ieSend')?.remove();
    const ov = document.createElement('div'); ov.className = 'em-ov'; ov.id = 'ieSend';
    const text = InvoiceEdit.text(rec);
    ov.innerHTML = `<div class="em-card" style="width:560px;">
      <div class="em-head"><span style="font-size:22px">📲</span><div><h2>نبعت التصحيح للعميل؟</h2><div class="em-sub">الفاتورة #${rec.invoiceId} اتبعتت لـ ${UI.esc(cust.name)} قبل كده على الواتساب</div></div></div>
      <div class="em-body">
        <div class="em-sub">الرسالة اللى هتتبعت:</div>
        <div class="em-wa">${UI.esc(text)}</div>
        <div style="display:flex;gap:8px"><div id="ie_send" style="flex:1;">${SendKit.btns({ fn: 'InvEditUI.sendFix', args: rec.id, doc: 'invoice', cid: cust.id, label: '' })}</div><button class="em-btn em-ghost" id="ie_nosend" data-esc>لأ، مش دلوقتى</button></div>
        <div class="em-sub">✔️ الكشف اتظبط لوحده • التعديل متسجّل فى سجل النشاط (مين • إمتى • كان إيه وبقى إيه • السبب)</div>
      </div></div>`;
    document.body.appendChild(ov);
    document.getElementById('ie_nosend').onclick = () => ov.remove();
  },
  /* 📨 V20.6: رسالة التصحيح، أو الفاتورة نفسها بعد التعديل PDF */
  sendFix: (recId, format) => {
    document.getElementById('ieSend')?.remove();
    const rec = InvoiceEdit.byId(recId), cust = rec && (Core.get().customers || []).find(c => c.id === rec.customerId);
    if (!cust) return;
    return SendKit.send({ doc: { kind: 'invoice', id: rec.invoiceId }, text: InvoiceEdit.text(rec), phone: cust.phone, name: cust.name, customerId: cust.id, format,
      label: `تصحيح فاتورة #${rec.invoiceId} — ${cust.name}`, refType: 'invoiceEdit', refId: rec.id });
  },

  /* 🩺 فواتير اترجع منها أكتر من اللى اتباع (من قبل التحديث) */
  overReturnsHTML: () => {
    let n = 0;
    try { n = InvEditUI._overCount(); } catch (_) {}
    if (!n) return '';
    return `<div class="bal-strip bad" onclick="InvEditUI.showOverReturns()" style="cursor:pointer;">⚠️ <b>فحص الاتساق:</b> ${n === 1 ? 'فاتورة' : n + ' فواتير'} اترجع منها أكتر من اللى اتباع — الأرصدة ممكن تكون غلط • <u>دوس للتفاصيل</u></div>`;
  },
  _overKey: '', _overN: 0,
  _overCount: () => {
    const S = Core.get(), k = (S.returns || []).length + '|' + InvoiceBook.edits().length;
    if (k !== InvEditUI._overKey) { InvEditUI._overKey = k; InvEditUI._overN = new Set(InvoiceBook.overReturns().map(x => x.invoiceId)).size; }
    return InvEditUI._overN;
  },
  showOverReturns: () => {
    const rows = InvoiceBook.overReturns();
    if (!rows.length) return UI.toast('✅ مفيش فواتير اترجع منها زيادة', 'success');
    ReportKit.modal({ id: 'overRetModal', title: '⚠️ فواتير اترجع منها أكتر من اللى اتباع', color: '#b91c1c', wide: true, body: `
      <div class="em-sub" style="margin-bottom:8px;">دى حصلت قبل التحديث. التحديث بيمنعها من دلوقتى، بس اللى حصل محتاج تصحيح بإيدك.</div>
      <table class="table" style="width:100%;font-size:13px;"><thead><tr><th>الفاتورة</th><th>العميل</th><th>الصنف</th><th>اتباع</th><th>اترجع</th><th>الزيادة</th><th>قيمتها</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr><td style="text-align:center;font-weight:800;">#${r.invoiceId}</td><td>${UI.esc(r.customerName || 'عميل نقدى')}</td><td>${UI.esc(r.name)}</td>
        <td style="text-align:center;">${UI.qty(r.sold)}</td><td style="text-align:center;">${UI.qty(r.returned)}</td>
        <td style="text-align:center;font-weight:900;color:#b91c1c;">${UI.qty(r.extra)}</td><td style="text-align:center;font-weight:900;">${UI.cur(r.value)}</td>
        <td style="white-space:nowrap;"><button class="btn btn-secondary btn-sm" onclick="SalesModule.showInvoicePreview(${r.invoiceId})">👁️ الفاتورة</button>
        ${r.customerId ? `<button class="btn btn-secondary btn-sm" onclick="document.getElementById('overRetModal')?.remove();PersonPage.open(${r.customerId})">📒 الكشف</button>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div class="em-tip" style="margin-top:10px;">💡 التصحيح: من صفحة العميل ← "حركة بدون بضاعة" بقيمة الزيادة، واكتب فى الملاحظة رقم الفاتورة.</div>` });
  }
};

if (typeof window !== 'undefined') window.InvEditUI = InvEditUI;
