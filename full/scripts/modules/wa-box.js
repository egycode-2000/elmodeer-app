/* ============================================================
   wa-box.js — 📲 صندوق الواتساب فى صفحة العميل والمورد (V16)
   ============================================================
   فوق: شريط الحالة (🟢 متصل جوه البرنامج)
   فى النص: واتساب ويب الحقيقى (شات العميل بالاتجاهين)
   تحت: الكروت السريعة — والمناسب للحالة منوّر:
     📒 كشف الحساب • 🧾 آخر فاتورة • 💰 تذكير • ✅ إيصال آخر دفعة
     ↩️ مرتجع وتبديل • 📌 البضاعة وصلت • 💳 أرقام التحويل
     📍 العنوان واللوكيشن • 🙏 شكر
   الكارت بيفتح شات العميل والرسالة مكتوبة، ولو فيه ملف (الكشف أو
   الفاتورة PDF) بيتجهّز ويظهر "📄 اسحبنى" و"📎 حطّه فى الشات".
   ============================================================ */
'use strict';

const WaBox = {
  _c: null,
  _file: null,         // { path, label, card }
  _stmtPath: null,

  /* ---------- البيانات اللى الكروت بتحتاجها ---------- */
  _ctx: (c) => {
    const S = Core.get(), sup = c.type === Core.SUPPLIER_TYPE;
    const st = StatementBook._entries(c.id);
    const bal = ContactLedger.calculateBalance(c.id);
    const lastOf = (pred) => { for (let i = st.length - 1; i >= 0; i--) if (pred(st[i])) return st[i]; return null; };
    const daysAgo = (iso) => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86400000) : 999;
    const lastInv = (S.invoices || []).filter(v => v.customerId === c.id).sort((a, b) => new Date(b.date) - new Date(a.date))[0] || null;
    const lastPay = sup ? lastOf(e => (e._debit || 0) > 0.01 && ['payment', 'pay', 'purchase', 'loanOut'].includes(e.type))
                        : lastOf(e => (e._credit || 0) > 0.01 && ['payment', 'collect', 'deposit', 'loanIn'].includes(e.type));
    const lastRet = lastOf(e => e.type === 'saleReturn' || e.type === 'buyReturn');
    const due = (!sup && typeof DueTracker !== 'undefined') ? DueTracker.nextDueFor(c.id) : null;
    const dueDays = due && DueTracker.daysUntil ? DueTracker.daysUntil(due.dueDate) : null;
    const arrived = (S.layaways || []).filter(l => l.customerId === c.id && l.status === 'active' && l.arrivedAt);
    return { S, sup, bal, lastInv, lastPay, lastRet, due, dueDays, arrived, daysAgo };
  },

  cards: (c) => {
    const x = WaBox._ctx(c), W = WaWeb.cfg(), M = Explain.money, B0 = StatementBook.balText;
    const L = [];
    L.push({ key: 'statement', icon: '📒', label: 'كشف الحساب', hint: 'PDF + الرسالة', file: true });
    if (!x.sup) L.push({ key: 'invoice', icon: '🧾', label: 'آخر فاتورة', hint: x.lastInv ? `رقم ${x.lastInv.id}` : 'مفيش فواتير', off: !x.lastInv, hot: x.lastInv && x.daysAgo(x.lastInv.date) === 0 ? 'النهارده' : '', file: true });
    if (!x.sup) L.push({ key: 'reminder', icon: '💰', label: 'تذكير بالمديونية', hint: x.bal > 0.01 ? `متبقى عليه ${M(x.bal)}` : B0(x.bal), off: !(x.bal > 0.01),
      hot: x.bal > 0.01 && x.dueDays != null && x.dueDays < 0 ? `متأخر ${Math.abs(x.dueDays)} يوم` : x.bal > 0.01 && x.dueDays === 0 ? 'ميعاده النهارده' : '', danger: x.bal > 0.01 && x.dueDays != null && x.dueDays <= 0 });
    L.push({ key: 'receipt', icon: '✅', label: x.sup ? 'إيصال آخر سداد' : 'إيصال آخر دفعة', hint: x.lastPay ? M(x.sup ? x.lastPay._debit : x.lastPay._credit) : 'مفيش دفعات', off: !x.lastPay, hot: x.lastPay && x.daysAgo(x.lastPay.date) <= 1 ? 'لسه دافع' : '' });
    if (!x.sup) L.push({ key: 'returnx', icon: '↩️', label: 'مرتجع وتبديل', hint: x.lastRet ? `رقم ${x.lastRet.refId || ''}` : 'مفيش مرتجعات', off: !x.lastRet, hot: x.lastRet && x.daysAgo(x.lastRet.date) <= 1 ? 'النهارده' : '' });
    if (!x.sup) L.push({ key: 'arrived', icon: '📌', label: 'البضاعة وصلت', hint: x.arrived.length ? `${x.arrived.length} حجز` : 'مفيش حجز واصل', off: !x.arrived.length, hot: x.arrived.some(l => !l.arrivedNotified) ? 'وصل' : '' });
    if (!x.sup) L.push({ key: 'transfer', icon: '💳', label: 'أرقام التحويل', hint: W.transferInfo ? 'محافظ المعرض' : 'اكتبها من الإعدادات', off: !W.transferInfo, setup: !W.transferInfo });
    L.push({ key: 'location', icon: '📍', label: 'العنوان واللوكيشن', hint: W.mapLink ? 'مع اللينك' : 'العنوان بس' });
    L.push({ key: 'thanks', icon: '🙏', label: 'شكر', hint: 'رسالة لطيفة' });
    return L;
  },

  /* ---------- الرسايل ---------- */
  _text: (key, c) => {
    const x = WaBox._ctx(c), S = x.S, M = Explain.money, D = StatementBook.dayLabel, B = StatementBook.balText;
    const shop = S.settings.showroomName || '';
    const W = WaWeb.cfg();
    const pay = (e) => { const t = Print._rowTitle(e, S); return `${t.title}${t.sub ? ' — ' + t.sub : ''}`; };
    switch (key) {
      case 'statement': return StatementBook.caption(c.id, typeof PersonPage !== 'undefined' ? PersonPage.opts() : undefined);
      case 'invoice': { const v0 = x.lastInv; if (!v0) return ''; const v = (typeof InvoiceBook !== 'undefined' && InvoiceBook.current(v0)) || v0; return `🧾 فاتورة رقم ${v0.id} — ${D(v0.date)}${v.edited ? ' (معدّلة)' : ''}\nإجمالى الفاتورة: *${M(v.total)}*\nاتدفع: ${M(v.paid || 0)}\nحسابك دلوقتى: *${B(x.bal)}*\nالفاتورة مرفقة PDF 👇`; }
      case 'reminder': {
        // من غير "متأخر كذا يوم" فى الرسالة اللى بتروح للعميل — الكلام مايجرحش
        const late = x.dueDays != null && x.dueDays < 0 ? `\nميعاد السداد كان ${D(x.due.dueDate)}` : x.due ? `\nميعاد السداد: ${D(x.due.dueDate)}` : '';
        return `💰 تذكير بالحساب\nحسابك معانا لحد النهارده: *${B(x.bal)}*${late}\nياريت تبعت الدفعة فى أقرب وقت 🙏${W.transferInfo ? `\n\n💳 للتحويل:\n${W.transferInfo}` : ''}`;
      }
      case 'receipt': { const e = x.lastPay; if (!e) return ''; const amt = x.sup ? e._debit : e._credit;
        return x.sup ? `✅ إيصال سداد\nدفعنالك *${M(amt)}* — ${D(e.date)}\n${pay(e)}\nالحساب دلوقتى: *${B(x.bal)}*`
                     : `✅ إيصال استلام\nاستلمنا منك *${M(amt)}* — ${D(e.date)}\n${pay(e)}\nحسابك دلوقتى: *${B(x.bal)}*\nشكراً ليك 🌷`; }
      case 'returnx': { const e = x.lastRet; if (!e) return ''; const r = (S.returns || []).find(z => z.id === e.refId);
        // V20.5: نفس القالب اللى فى الإعدادات (مرتجع أو تبديل)
        const ex = r && r.exchangeId && typeof Exchange !== 'undefined' ? Exchange.all().find(z => z.id === r.exchangeId) : null;
        if (r && e.type === 'saleReturn') return ex ? ExchangeTemplate.render(ex) : ReturnTemplate.render(r);
        const items = r && r.items ? '\n' + Bundles.view(r.items).map(l => `• ${Explain.qty(l.qty)} ${Explain.unitOf(l)} ${Bundles.label(l)}`).join('\n') : '';
        return `↩️ ${r && r.mode === 'exchange' ? 'تبديل' : 'مرتجع'} رقم ${e.refId || ''} — ${D(e.date)}${items}\nقيمته: *${M(e._credit || e._debit || 0)}*\nحسابك دلوقتى: *${B(x.bal)}*`; }
      case 'arrived': { const ls = x.arrived; if (!ls.length) return '';
        const items = ls.map(l => (l.items || []).map(i => `• ${i.name}`).join('\n') || `• حجز رقم ${l.id}`).join('\n');
        return `📌 البضاعة اللى حجزتها وصلت 🎉\n${items}\nمستنيينك فى ${shop} 🌷`; }
      case 'transfer': return W.transferInfo ? `💳 أرقام التحويل بتاعة ${shop}:\n${W.transferInfo}\n\nبعد التحويل ابعت لنا صورة الإيصال هنا 🙏` : '';
      case 'location': { const b = (typeof Brand !== 'undefined' && Brand.cfg) ? Brand.cfg() : {};
        return `📍 عنوان ${shop}:\n${b.address || S.settings.showroomAddress || '—'}${W.mapLink ? `\n\n🗺️ اللوكيشن:\n${W.mapLink}` : ''}${b.phone ? `\n📞 ${b.phone}` : ''}`; }
      case 'thanks': return `🙏 شكراً لثقتك فى ${shop}\nنورتنا، ومستنيينك دايماً 🌷`;
    }
    return '';
  },
  /* 📨 V20.6: الورقة بتاعة الكارت (null = كلام بس) */
  _doc: (key, c) => {
    const x = WaBox._ctx(c);
    if (key === 'statement') return { kind: 'statement', id: c.id, o: typeof PersonPage !== 'undefined' ? PersonPage.opts() : undefined };
    if (key === 'reminder') return { kind: 'reminder', id: c.id };
    if (key === 'invoice') return x.lastInv ? { kind: 'invoice', id: x.lastInv.id } : null;
    if (key === 'receipt' && x.lastPay) return { kind: x.sup ? 'supplierPay' : 'receipt', id: c.id, amount: x.sup ? x.lastPay._debit : x.lastPay._credit, what: Print._rowTitle(x.lastPay, x.S).title, date: x.lastPay.date, after: Balances.of(c.id) };
    if (key === 'returnx' && x.lastRet && x.lastRet.type === 'saleReturn') {
      const r = (x.S.returns || []).find(z => z.id === x.lastRet.refId); if (!r) return null;
      return r.exchangeId && Exchange.all().some(z => z.id === r.exchangeId) ? { kind: 'exchange', id: r.exchangeId } : { kind: 'return', id: r.id };
    }
    return null;
  },
  /* الكلام: مع الملف رسالة قصيرة • من غيره الرسالة الكاملة */
  _body: (key, c, doc, fmt) => {
    if (doc && fmt === 'pdf') return (['statement', 'invoice', 'reminder'].includes(key) ? '' : SendKit.caption(doc)) || WaBox._text(key, c);
    if (key === 'statement') return CRMModule.statementText(c);
    if (key === 'invoice' && doc) return InvoiceSend.text(InvoiceSend._inv(doc.id));
    return WaBox._text(key, c);
  },
  /* 🔢 الرسايل اللى بتروح للعميل بتمشى مع "أرقام كشف الحساب" */
  _digits: (t) => StatementBook.prefs().digits === 'ar' ? StatementBook.digitsText(t) : t,
  _compose: (text, c) => (typeof Brand !== 'undefined' && Brand.compose) ? Brand.compose(text, { name: c.name, customerId: c.id }) : text,

  /* الملف اللى مع الكارت */
  _makeFile: async (key, c, doc) => {
    if (!PrintKit.canPDF()) return null;
    if (key === 'statement') {
      const r = await StatementBook.prepare(c.id, Object.assign({}, typeof PersonPage !== 'undefined' ? PersonPage.opts() : {}));
      return r ? { path: r.path, label: 'كشف الحساب PDF' } : null;
    }
    const r = await SendKit.file(doc), L = (WaBox.cards(c).find(k => k.key === key) || {}).label || '';
    return r.ok ? { path: r.path, label: `${L} PDF` } : null;
  },

  /* ---------- 🖼️ الصندوق ---------- */
  html: (c) => {
    const desk = WaWeb.available();
    const phone = c.phone && UI.isValidPhone(UI.normalizePhone(c.phone));
    const st = WaWeb.STATES[WaWeb._state] || WaWeb.STATES.off;
    /* 📲 V19.7: واتساب التليفون متصغّر افتراضياً — دوسة تفتحه ياخد الجنب كله.
       مش لازم تفتحه: الرسايل الجاهزة بتتبعت من الربط التلقائى لوحدها. */
    if (desk && !WaBox.isOpen()) return `
      <div class="wab card wab-min">
        <button class="wab-open" onclick="WaBox.toggle(true)">
          <span class="ic">📲</span>
          <span class="tx"><b>افتح واتساب تليفونك هنا</b><small>مش لازم تفتحه — الرسايل الجاهزة بتتبعت من الجهاز لوحدها</small></span>
          <span class="go">⤢</span>
        </button>
      </div>`;
    return `
      <div class="wab card">
        <div class="wab-bar">
          <b id="waState" data-state="${desk ? WaWeb._state : 'off'}">${desk ? `<span>${st[0]}</span> ${UI.esc(st[1])}` : '📲 واتساب المعرض'}</b>
          <span style="flex:1"></span>
          ${desk ? `<button class="btn btn-secondary btn-sm" title="افتح شات العميل" onclick="WaBox.chat()">💬</button>
            <button class="btn btn-secondary btn-sm" title="كبّر العرض" onclick="PersonPage.wide()">⛶</button>
            <button class="btn btn-secondary btn-sm" title="صغّر واتساب" onclick="WaBox.toggle(false)">▾ صغّره</button>` : ''}
        </div>
        <div id="waHost" class="wab-host">${desk
          ? `<div class="wab-ph"><div style="font-size:34px;">📲</div><b>واتساب المعرض بيحمّل هنا…</b><div>أول مرة بس: هيظهر QR ← افتح واتساب على موبايل المعرض ← ⋮ ← الأجهزة المرتبطة ← ربط جهاز ← امسح الكود</div></div>`
          : `<div class="wab-ph"><div style="font-size:34px;">💻</div><b>واتساب جوه البرنامج بيشتغل فى نسخة الكمبيوتر</b><div>الكروت تحت هتفتحلك واتساب برّه بالرسالة جاهزة</div></div>`}</div>
        <div id="wabFile" class="wab-file" style="display:none;"></div>
      </div>`;
  },

  /* 📲 V19.7: الكروت اتنقلت فوق جنب اسم العميل — فالجنب كله بقى واتساب
     من غير سكرول. والتنبيه بتاع رقم العميل بقى هنا (ده رقم العميل مش واتساب المعرض). */
  cardsHTML: (c) => {
    const phone = c.phone && UI.isValidPhone(UI.normalizePhone(c.phone));
    const cards = WaBox.cards(c).map(k => { const doc = k.off ? null : WaBox._doc(k.key, c), duo = doc && SendKit.both(); return `
      ${duo ? '<div class="wab-duo">' : ''}<button class="wab-card ${k.danger ? 'danger' : k.hot ? 'hot' : ''} ${k.off && !k.setup ? 'off' : ''}" data-k="${k.key}"
        onclick="WaBox.run('${k.key}')" ${k.off && !k.setup ? 'disabled' : ''} title="${UI.esc(k.label + (k.hot || k.hint ? ' — ' + (k.hot || k.hint) : ''))}">
        <span class="i">${k.icon}</span><span class="t">${UI.esc(k.label)}</span>${k.hot || k.setup ? `<span class="h">${UI.esc(k.hot || k.hint)}</span>` : ''}</button>${duo ? SendKit.btns({ fn: 'WaBox.run', args: `'${k.key}'`, doc, cid: c.id, small: true }) + '</div>' : ''}`; }).join('');
    return `
      <div class="pp-wacards card">
        <div class="lbl">💬 رسائل واتساب جاهزة للعميل</div>
        ${phone ? '' : `<div class="wab-warn">📵 العميل ده مالوش رقم موبايل صحيح — ضيفه من ✏️ تعديل البيانات</div>`}
        ${c.waOptOut ? `<div class="wab-warn">🔕 طالب مايتبعتلوش رسايل</div>` : ''}
        <div class="row">${cards}</div>
      </div>`;
  },
  isOpen: () => typeof WaWeb !== 'undefined' && !!WaWeb.cfg().boxOpen,
  toggle: (on) => {
    const c = WaBox._c; if (!c) return;
    WaWeb.setCfg({ boxOpen: !!on });
    const a = document.querySelector('.pp-wa');
    if (a) { a.classList.toggle('wa-open', !!on); a.innerHTML = WaBox.cardsHTML(c) + WaBox.html(c); }
    WaBox._autoFor = null;
    WaBox.mount(c);
  },

  mount: (c) => {
    WaBox._c = c; WaBox._file = null;
    if (WaWeb.available() && WaBox.isOpen()) {
      WaWeb.attach(document.getElementById('waHost'));
      // أول ما الصفحة تفتح: لو واتساب مربوط ← نفتح شات العميل على طول
      const num = c.phone && UI.normalizePhone(c.phone);
      if (num && UI.isValidPhone(num) && WaBox._autoFor !== c.id && WaWeb.cfg().linked) {
        WaBox._autoFor = c.id;
        WaWeb.api().open(num, '');
      }
    } else WaWeb.detach();
  },

  statementReady: (path) => { WaBox._stmtPath = path; },


  chat: () => { const c = WaBox._c; if (c) WaWeb.openChat(c.phone, '', { customerId: c.id, name: c.name }); },

  run: async (key, format) => {
    const c = WaBox._c; if (!c) return;
    if (key === 'transfer' && !WaWeb.cfg().transferInfo) {
      if (Auth.isAdmin()) { SettingsModule._open = 'واتساب المعرض'; DashboardModule.nav('settings'); }
      return UI.toast('💳 اكتب أرقام التحويل مرة واحدة من الإعدادات ← واتساب المعرض', 'info');
    }
    if (!c.phone || !UI.isValidPhone(UI.normalizePhone(c.phone))) return UI.toast('📵 مفيش رقم موبايل صحيح', 'error');
    if (c.waOptOut && !UI.confirm('🔕 العميل ده طالب مايتبعتلوش رسايل واتساب.\nتكمّل برضه؟')) return;
    if (['statement', 'reminder', 'receipt', 'invoice', 'returnx'].includes(key) && typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c)) return UI.toast('🔒 الحساب ده محجوب', 'error');
    const kind = WaBox.cards(c).find(k => k.key === key) || {}, doc = SendKit.seal(WaBox._doc(key, c), c.id);
    // الكشف والفاتورة هنا كانوا دايماً بالملف ← ده الأساسى للكارت لو العميل مالوش اختيار
    const fmt = !doc ? 'text' : (SendKit.FMT[format] ? format : SendKit.fav(c.id) || (kind.file ? 'pdf' : SendKit.def(SendKit.kindOf(doc).key)));
    if (doc && format) SendKit.remember(c.id, fmt);
    const text = WaBox._digits(WaBox._body(key, c, doc, fmt));
    if (!text) return UI.toast('مفيش حاجة تتبعت فى الكارت ده', 'info');
    const full = WaBox._compose(text, c);
    /* 🤖 V19.7: مربع الشات لسه مش مربوط بس الربط التلقائى شغال ← الكارت يتبعت
       من الربط التلقائى على طول (مش لازم تربط مرتين عشان تبعت). */
    if (WaWeb.available() && (WaWeb._state !== 'ready' || !WaBox.isOpen()) && UI.waBridgeReady && UI.waBridgeReady() && typeof WhatsApp !== 'undefined') {
      const lbl = (WaBox.cards(c).find(k => k.key === key) || {}).label || key;
      const f = fmt === 'pdf' ? await WaBox._makeFile(key, c, doc) : null;
      const q = WhatsApp.enqueue({ to: c.phone, body: full, media: f && f.path, label: `${lbl} — ${c.name}`, refType: f ? 'pdf' : 'card', ctx: { name: c.name, customerId: c.id } });
      Core.log('واتساب (الربط التلقائى)', `${c.name}: ${lbl}`);
      UI.toast(q && q.ok ? `🤖 ${lbl} فى الطريق لـ ${c.name} (من الربط التلقائى)` : '❌ ' + ((q && q.error) || 'مقدرتش أبعته'), q && q.ok ? 'success' : 'error');
      if (key === 'arrived') (Core.get().layaways || []).forEach(l => { if (l.customerId === c.id && l.status === 'active' && l.arrivedAt) l.arrivedNotified = true; });
      return;
    }
    if (WaWeb.available() && !WaBox.isOpen()) WaBox.toggle(true);   // مفيش ربط تلقائى ← نفتح واتساب التليفون
    if (fmt === 'pdf' && !PrintKit.canPDF()) return SendKit.dispatch({ phone: UI.normalizePhone(c.phone), text: WaBox._digits(WaBox._body(key, c, doc, 'text')), body: text, opts: { doc, name: c.name, customerId: c.id, label: `${kind.label} — ${c.name}` } });
    if (fmt !== 'pdf') WaWeb.openChat(c.phone, full, { customerId: c.id, name: c.name });
    Core.log('واتساب جوه البرنامج', `${c.name}: ${(WaBox.cards(c).find(k => k.key === key) || {}).label || key}`);
    // 📄 الملف
    if (fmt === 'pdf') {
      WaBox._paintFile({ label: '⏳ بيتجهّز…' });
      const f = await WaBox._makeFile(key, c, doc);
      if (f) WaWeb.openChatWithFile(c.phone, full, f.path, { customerId: c.id, name: c.name }); else WaWeb.openChat(c.phone, full, { customerId: c.id, name: c.name });
      if (f) { WaBox._file = Object.assign(f, { key, raw: text }); WaBox._paintFile(WaBox._file); }
      else WaBox._paintFile(PrintKit.canPDF() ? { label: '❌ مقدرتش أجهّز الملف' } : null);
    } else WaBox._paintFile(null);
    if (key === 'arrived') (Core.get().layaways || []).forEach(l => { if (l.customerId === c.id && l.status === 'active' && l.arrivedAt) l.arrivedNotified = true; });
  },

  _paintFile: (f) => {
    const box = document.getElementById('wabFile'); if (!box) return;
    if (!f) { box.style.display = 'none'; box.innerHTML = ''; return; }
    box.style.display = '';
    const bridge = UI.waBridgeReady && UI.waBridgeReady();
    box.innerHTML = !f.path ? `<span>${UI.esc(f.label)}</span>` : `
      <div class="pp-drag ready" draggable="true" ondragstart="WaBox.drag(event)" title="اسحبه وافلته فى الشات"><span class="ic">📄</span><span><b>${UI.esc(f.label)}</b><small>اسحبنى وافلتنى فى الشات</small></span></div>
      <button class="btn btn-secondary btn-sm" onclick="WaBox.attach()" title="بيتنسخ ويتلصق فى الشات المفتوح">📎 حطّه فى الشات</button>
      ${bridge ? `<button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;" onclick="WaBox.viaBridge()" title="يتبعت لوحده من الربط التلقائى">🤖 ابعته من الربط التلقائى</button>` : ''}
      <button class="btn btn-secondary btn-sm" onclick="WaBox._paintFile(null)">✕</button>`;
  },
  drag: (ev) => {
    const f = WaBox._file;
    if (!f || !f.path || !(window.egycode && window.egycode.startDrag)) { ev.preventDefault(); return; }
    ev.preventDefault();
    window.egycode.startDrag(f.path);
  },
  attach: () => { if (WaBox._file && WaBox._file.path) WaWeb.attachFile(WaBox._file.path); },
  viaBridge: () => {
    const c = WaBox._c, f = WaBox._file; if (!c || !f) return;
    const q = WhatsApp.enqueue({ to: c.phone, body: f.raw || '📄', media: f.path, label: `${f.label} — ${c.name}`, refType: 'pdf', ctx: { name: c.name, customerId: c.id } });
    UI.toast(q && q.ok ? `🤖 ${f.label} فى الطريق لـ ${c.name}` : '❌ ' + ((q && q.error) || 'مقدرتش أبعته'), q && q.ok ? 'success' : 'error');
  }
};

if (typeof window !== 'undefined') window.WaBox = WaBox;
