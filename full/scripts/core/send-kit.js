/* ============================================================
   send-kit.js — 📨 V20.6: رسالة نصية ولا ملف PDF؟
   ============================================================
   مكان واحد لكل رسالة بتروح لعميل أو مورد:
     • SendKit.btns()   ← الزرارين «💬 رسالة نصية» و«📄 ملف PDF» جنب أى إرسال
     • SendKit.send()   ← الإرسال بالشكل اللى الموظف اختاره
     • SendKit.format() ← الشكل: اختيار العميل ده الأول، وبعده الأساسى من الإعدادات
     • SendKit.file()   ← الورقة PDF (شكلها وأرقامها فى send-papers.js)
   رسالة جديدة بعد كده = سطر فى KINDS + ورقتها فى send-papers.js.

   📎 الملف بيوصل إزاى:
     الربط التلقائى شغال ← لوحده • من غيره ← الشات بيتفتح والملف بيتلزق فيه
     التابلت ← كمبيوتر المعرض يبعت (tablet/wa.js) • وإلا «مشاركة» (send-share.js)
   ============================================================ */
'use strict';

const SendKit = {
  FMT: { text: '💬 رسالة نصية', pdf: '📄 ملف PDF' },

  /* key = المفتاح فى الإعدادات • docs = أنواع الورق اللى تبعه */
  KINDS: [
    { key: 'invoice',   icon: '🧾', label: 'فاتورة البيع',              hint: 'الورقة = الفاتورة المطبوعة',                 def: 'text', docs: ['invoice'] },
    { key: 'return',    icon: '↩️', label: 'المرتجع والتبديل',          hint: 'الورقة = إيصال المرتجع أو التبديل',          def: 'text', docs: ['return', 'exchange'] },
    { key: 'receipt',   icon: '💰', label: 'إيصال التحصيل',             hint: 'الورقة = إيصال استلام الدفعة',               def: 'text', docs: ['receipt'] },
    { key: 'statement', icon: '📒', label: 'كشف الحساب',                hint: 'الورقة = كشف الحساب الكامل',                 def: 'pdf',  docs: ['statement'] },
    { key: 'layaway',   icon: '📌', label: 'الحجز والعربون',            hint: 'الورقة = إيصال الحجز',                       def: 'text', docs: ['layaway'] },
    { key: 'reminder',  icon: '⏰', label: 'تذكير الآجل والمديونية',    hint: 'مع الـ PDF بيروح كشف الحساب',                def: 'text', docs: ['reminder'] },
    { key: 'supplier',  icon: '🚚', label: 'الموردين (سداد وفاتورة شراء)', hint: 'الورقة = إيصال السداد أو فاتورة الشراء',   def: 'text', docs: ['supplierPay', 'supplierDep', 'purchase'] }
  ],
  kindOf: (doc) => SendKit.KINDS.find(k => k.docs.includes(typeof doc === 'string' ? doc : (doc || {}).kind)) || null,

  /* ---------- ⚙️ الإعدادات ---------- */
  cfg: () => Object.assign({ both: true, remember: true, def: {} }, (Core.get().settings || {}).sendKit || {}),
  setCfg: (patch) => {
    const S = Core.get(), was = SendKit.cfg();
    S.settings.sendKit = Object.assign({}, was, patch, { def: Object.assign({}, was.def, (patch || {}).def || {}) });
    Core.log('شكل رسايل العميل', Object.keys(patch || {}).map(k => k === 'def' ? Object.entries(patch.def).map(([a, b]) => `${(SendKit.KINDS.find(x => x.key === a) || {}).label}: ${SendKit.FMT[b]}`).join('، ')
      : `${{ both: 'الاختيارين جنب كل زرار', remember: 'افتكر اختيار العميل' }[k]}: ${patch[k] ? 'مفتوح' : 'مقفول'}`).join(' • '));
    Core.save();
  },
  both: () => SendKit.cfg().both !== false,
  remembers: () => SendKit.cfg().remember !== false,
  /* الأساسى — الفاتورة بتقرا الاختيار القديم (settings.invoiceSendFormat) زى ما كان متظبط */
  def: (key) => {
    const S = Core.get().settings || {}, k = SendKit.KINDS.find(x => x.key === key);
    const v = key === 'invoice' ? S.invoiceSendFormat : SendKit.cfg().def[key];
    return SendKit.FMT[v] ? v : (k ? k.def : 'text');
  },
  setDef: (key, f) => {
    if (!SendKit.FMT[f]) return;
    if (key === 'invoice') Core.get().settings.invoiceSendFormat = f;
    SendKit.setCfg({ def: { [key]: f } });
    UI.toast(`✅ ${(SendKit.KINDS.find(x => x.key === key) || {}).label}: ${SendKit.FMT[f]}`, 'success');
  },

  /* ---------- ⭐ اختيار العميل ---------- */
  _person: (id) => id ? (Core.get().customers || []).find(c => c.id === id) || null : null,
  fav: (custId) => { const c = SendKit.remembers() ? SendKit._person(custId) : null; return c && SendKit.FMT[c.waFormat] ? c.waFormat : null; },
  remember: (custId, f) => {
    const c = SendKit._person(custId);
    if (!c || !SendKit.remembers() || !SendKit.FMT[f] || c.waFormat === f) return false;
    c.waFormat = f;
    Core.log('شكل رسايل العميل', `${c.name}: ${SendKit.FMT[f]}`);
    Core.save();
    return true;
  },
  /* الشكل اللى الرسالة هتتبعت بيه */
  format: (doc, custId, asked) => SendKit.FMT[asked] ? asked : (SendKit.fav(custId) || SendKit.def((SendKit.kindOf(doc) || {}).key)),

  /* ---------- 🔘 الزراير ----------
     o: { fn: 'SalesModule.waReturn', args: '29', doc: 'return', cid, pre: 'كود قبلها', small, label }
     الدالة بتستقبل الشكل آخر حاجة: waReturn(29,'pdf') */
  btns: (o) => {
    const now = SendKit.format(o.doc, o.cid), fav = SendKit.fav(o.cid), one = !SendKit.both();
    // زرار واحد ← من غير شكل (البرنامج بيختار الأساسى) فمابيتحسبش «اختيار للعميل»
    const call = (f) => UI.esc(`${o.pre || ''}${o.fn}(${[o.args, one ? '' : `'${f}'`].filter(x => x !== '' && x != null).join(',')})`);
    const b = (f, txt, cls) => `<button type="button" class="sk-b sk-${one ? 'one' : f} ${cls || ''} ${!one && fav === f ? 'sk-fav' : ''}" title="${!one && fav === f ? '⭐ ده اللى بيتبعت للشخص ده كل مرة' : ''}" onclick="${call(f)}">${txt}</button>`;
    if (one) return o.small ? `<span class="sk sk-s">${b(now, '📲 واتساب')}</span>` : `<div class="sk">${b(now, o.label || '📲 إرسال واتساب')}</div>`;
    if (o.small) return `<span class="sk sk-s"><i>📲</i>${b('text', '💬 رسالة')}${b('pdf', '📄 PDF')}</span>`;
    return `${o.label === '' ? '' : `<div class="sk-h">${UI.esc(o.label || '📲 ابعته على الواتساب:')}</div>`}<div class="sk">${b('text', SendKit.FMT.text)}${b('pdf', SendKit.FMT.pdf)}</div>`;
  },

  /* ---------- 📄 الورقة ---------- */
  /* 🔒 الموظف مايشوفش حساب الشخص ده ← الورقة من غير رصيد (بتتثبّت ساعة الدوسة) */
  seal: (doc, custId) => {
    if (!doc || doc.hide != null) return doc;
    const c = SendKit._person(custId);
    return Object.assign({}, doc, { hide: !!(c && typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c)) });
  },
  file: async (doc) => {
    const p = SendPapers.build(doc);
    if (!p) return { ok: false, error: 'الورقة مش متاحة' };
    if (!PrintKit.canPDF()) return { ok: false, error: 'حفظ PDF بيشتغل من كمبيوتر المعرض' };
    const r = await PrintKit.pdf(p.html, p.file, { folder: p.folder, css: p.css, overwrite: true, silent: true });
    return r && r.ok ? r : { ok: false, error: (r && r.error) || '' };
  },
  caption: (doc) => { const p = SendPapers.build(doc); return p ? p.caption : null; },

  /* ---------- 📲 الإرسال ----------
     o: { doc, text, phone, name, customerId, label, refType, refId, format } — format = اللى الموظف داس عليه */
  send: (o) => {
    const doc = SendKit.seal(o.doc, o.customerId);
    let f = SendKit.format(doc, o.customerId, o.format);
    if (f === 'pdf' && !SendPapers.build(doc)) f = 'text';
    const opts = { label: o.label, name: o.name, customerId: o.customerId || null, refType: o.refType || null, refId: o.refId || null, doc, format: f, picked: !!o.format };
    // من غير رقم (عميل نقدى) ← المعاينة دايماً عشان الرقم يتكتب
    if (!UI.isValidPhone(UI.normalizePhone(o.phone || ''))) { MsgPreview.open({ phone: o.phone || '', body: o.text, name: o.name || '', opts }); return true; }
    return UI.waSend(o.phone, o.text, opts);
  },

  /* الـ PDF بعد ما الرسالة اتوافق عليها (من waSend) — m: { phone, text, body, opts } */
  dispatch: async (m) => {
    const { opts } = m;
    if (opts.picked) SendKit.remember(opts.customerId, 'pdf');
    if (PrintKit.canPDF()) {
      const r = await SendKit.file(opts.doc);
      const next = Object.assign({}, opts, { skipPreview: true, format: null, doc: null, picked: false });
      if (r.ok) return UI.waSend(m.phone, m.body, Object.assign(next, { media: r.path }));
      UI.toast('⚠️ الـ PDF مااتعملش، فالرسالة هتروح نص', 'warning');
      return UI.waSend(m.phone, m.text, next);
    }
    // 📲 تابلت أو متصفح: كمبيوتر المعرض يبعت، ولو مش متاح ← «مشاركة»
    if (typeof window !== 'undefined' && window.TabletWa && await window.TabletWa.send(m)) return true;
    return SendShare.open(m);
  },

  /* 🧭 الرسالة هتخرج منين (اللافتة اللى فى المعاينة) ← [الكلام، تمام؟] */
  route: (f) => {
    if (typeof window !== 'undefined' && window.TabletWa) return window.TabletWa.route(f);
    if (UI.waBridgeReady()) return ['📲 هتتبعت من جوه البرنامج', true];
    if (f === 'pdf' && !PrintKit.canPDF()) return ['📤 هتشارك الملف من الجهاز ده', true];
    if (f === 'pdf' && typeof WaWeb !== 'undefined' && WaWeb.available()) return ['📎 الشات هيتفتح والملف يتلزق فيه، وانت تدوس إرسال', false];
    return ['⚠️ هيتفتح واتساب برّه — شغّل الجسر', false];
  },
  /* ⭐ من التابلت (RemoteActions ← 'waFmt') */
  setFav: (custId, f) => SendKit.remember(custId, f),

  /* 🖥️ طلب من التابلت (RemoteActions ← 'waPdf'): الرسالة بتدخل الطابور ومعاها وصف الورقة،
     والملف بيتعمل لحظة الإرسال (WhatsApp.drain) — مش هنا، عشان مايعطّلش أى عملية شغالة */
  fromTablet: (q) => {
    q = q || {};
    const doc = q.doc || {}, name = q.name || '';
    if (!SendKit.kindOf(doc) || !SendPapers.build(doc)) return UI.toast('الورقة مش موجودة على الكمبيوتر', 'error');
    if (!UI.waBridgeReady()) return UI.toast('الربط التلقائى للواتساب مقفول على الكمبيوتر، فالملف مايتبعتش من هناك', 'error');
    if (q.remember) SendKit.remember(q.customerId, 'pdf');
    const r = WhatsApp.enqueue({ to: q.phone, body: q.body, label: q.label || 'PDF', refType: q.refType || 'pdf', refId: q.refId || null, expiresInHours: 48,
      ctx: { name, customerId: q.customerId }, doc, alt: q.text || '' });
    if (!r.ok) return UI.toast(r.error || 'مادخلش طابور الواتساب', 'error');
    UI.toast(`الـ PDF فى طابور الواتساب لـ ${name || q.phone}`, 'success');
  },

  /* ---------- ⚙️ كارت الإعدادات ---------- */
  settingsHTML: () => {
    const sw = (k, on) => `<label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="SendKit.setCfg({${k}:this.checked});SettingsModule.render()"><span class="slider"></span></label>`;
    const row = (k) => `<div class="perm-row"><div class="perm-info"><span class="perm-name">${k.icon} ${k.label}</span><span class="perm-desc">${k.hint}</span></div>
      <select class="form-select" id="sk_def_${k.key}" style="width:190px;font-weight:800;" onchange="SendKit.setDef('${k.key}',this.value)">
        ${Object.entries(SendKit.FMT).map(([f, l]) => `<option value="${f}" ${SendKit.def(k.key) === f ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
    return `
      <div class="card" id="sendKitCard" style="border:2px solid #25D366;">
        <h3 class="card-title" style="color:#128C7E;border-bottom-color:#25D366;">📨 رسايل العميل: رسالة نصية ولا ملف PDF؟</h3>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">🔀 اظهر الاختيارين جنب كل زرار واتساب</span><span class="perm-desc">مقفول = زرار واحد بيبعت بالشكل الأساسى اللى تحت</span></div>${sw('both', SendKit.both())}</div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">⭐ افتكر اختيار كل عميل</span><span class="perm-desc">اللى بعتّله PDF مرة، المرة الجاية الاختيار بيبقى متعلّم عليه. وبيتغيّر من صفحة تعديل العميل أو بدوسة على الزرار التانى</span></div>${sw('remember', SendKit.remembers())}</div>
        <div style="font-weight:900;margin:14px 0 6px;">الشكل الأساسى (للعميل اللى لسه مااخترناش له، وللرسايل اللى بتتبعت لوحدها)</div>
        ${SendKit.KINDS.map(row).join('')}
        <p class="text-xs text-gray-500 mt-2">💡 الترحيب و«الصنف وصل» كلام بس، مالهمش ورقة. وإرسال الكشوف للكل مرة واحدة بيفضل كلام، عشان الملفات الكتير ورا بعض ممكن توقف رقم الواتساب.</p>
      </div>`;
  }
};

if (typeof window !== 'undefined') window.SendKit = SendKit;
