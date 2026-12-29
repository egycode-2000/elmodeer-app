/* ============================================================
   📲 remote-actions.js — «نفس الزرار» من التابلت والموبايل (V20.4)
   ============================================================
   الفكرة زى ريموت التليفزيون: التابلت مابيسجّلش حاجة فى دفتر المعرض بنفسه.
   ① لما تدوس زرار حركة على التابلت، البرنامج بيجرّبها عنده بنفس كود الويندوز
      بالظبط (عشان أى غلطة تظهر فوراً زى الكمبيوتر) وبيكتب «اتكتب إيه واخترت إيه».
   ② بيرجّع بيانات التابلت زى ما كانت، ويبعت اللى اتكتب لكمبيوتر المعرض (طلب نوعه call).
   ③ الكمبيوتر بيعيد نفس الزرار بنفس الكلام (نفس الدالة) ← يا تتسجّل كاملة يا لأ،
      وبيرجّع النتيجة للتابلت.
   • الكمبيوتر بيشغّل بس الحركات اللى فى LIST — أى اسم تانى بيترجع «حركة مش معروفة».
   • حركة جديدة بعد كده = سطر فى LIST (من غير أى تعديل على السيرفر).
   • group = مفتاح الحركة فى «إعدادات الجهاز» على التابلت.
     wait = لو الكمبيوتر فاصل الطلب يستنى (فلوس وأسامى) — غير كده الحركة تتقفل
     لحد ما الكمبيوتر يرجع (عشان المخزن وأرقام الفواتير).
     state = حاجات الشاشة اللى الدالة بتقراها (زى سطور فاتورة الشراء) ← بتتبعت معاها.
     after = خطوة على التابلت بعد ما الطلب يتبعت (زى قفل شاشة التعديل).
   • الأفضل دايماً دالة بتاخد كل حاجة فى الـ args (زى InvoiceEdit.save) — من غير قراية من الشاشة.
   ============================================================ */
'use strict';
const RemoteActions = {
  V: 1,
  LIST: [
    // 📨 الواتساب: ملف PDF من كمبيوتر المعرض • اختيار العميل (tablet/wa.js)
    { key: 'waPdf', fn: 'SendKit.fromTablet', group: 'wa', label: 'ملف الـ PDF', cat: 'wa' },
    { key: 'waFmt', fn: 'SendKit.setFav', group: 'wa', label: 'شكل رسايل العميل', cat: 'wa', wait: true },
    // ✏️ الفواتير
    { key: 'invoiceEdit', fn: 'InvoiceEdit.save', group: 'editInvoice', label: 'تعديل الفاتورة', cat: 'sales', after: 'closeEdit' },
    { key: 'exchange', fn: 'Exchange.save', group: 'exchange', label: 'التبديل', cat: 'sales', state: ['Exchange._st'] },
    // 📌 الحجز
    { key: 'reserve', fn: 'SalesModule.reserveSubmit', group: 'layaway', label: 'الحجز', cat: 'sales' },
    { key: 'reserveComplete', fn: 'SalesModule.resCompleteDo', group: 'layaway', label: 'إتمام الحجز', cat: 'sales' },
    { key: 'reserveCancel', fn: 'SalesModule.resCancel', group: 'layaway', label: 'إلغاء الحجز', cat: 'sales' },
    // 📦 الشراء والموردين
    { key: 'purchase', fn: 'PurchaseModule.save', group: 'purchase', label: 'فاتورة الشراء', state: ['PurchaseModule._st'] },
    { key: 'purchaseReturn', fn: 'PurchaseReturn.save', group: 'purchase', label: 'مرتجع الشراء', state: ['PurchaseReturn._st'] },
    { key: 'supply', fn: 'SuppliersModule.submit', group: 'purchase', label: 'التوريد' },
    { key: 'depositReceive', fn: 'SuppliersModule.doReceiveDeposit', group: 'purchase', label: 'استلام بضاعة العربون' },
    { key: 'barter', fn: 'SuppliersModule.doBarter', group: 'purchase', label: 'المقايضة' },
    { key: 'supplierPay', fn: 'SuppliersModule.doPay', group: 'supplier', label: 'سداد المورد', wait: true },
    { key: 'supplierPayDash', fn: 'DashboardModule._doSupplierPay', group: 'supplier', label: 'سداد المورد', wait: true },
    { key: 'supplierDeposit', fn: 'SuppliersModule.doDeposit', group: 'supplier', label: 'عربون المورد', wait: true },
    { key: 'supplierDepositCancel', fn: 'SuppliersModule.cancelDeposit', group: 'supplier', label: 'إلغاء عربون المورد', wait: true },
    { key: 'payToSupplier', fn: 'ExpensesModule.transferToSupplier', group: 'supplier', label: 'الدفع للمورد', wait: true },
    // 💰 العملاء والفلوس
    { key: 'payCustomer', fn: 'CRMModule.doPayCustomer', group: 'collect', label: 'الدفع للعميل', wait: true },
    { key: 'loan', fn: 'Person._doLoan', group: 'collect', label: 'السلفة', wait: true },
    { key: 'expenseEdit', fn: 'ExpensesModule.saveEdit', group: 'expense', label: 'تعديل المصروف', wait: true },
    // 🏦 الخزن
    { key: 'transfer', fn: 'AccountsModule.doTransfer', group: 'transfer', label: 'التحويل', wait: true, state: ['AccountsModule._t'] },
    { key: 'settle', fn: 'AccountsModule.doSettle', group: 'transfer', label: 'الاستلام من الخزنة', wait: true, state: ['AccountsModule._t'] },
    { key: 'deposit', fn: 'AccountsModule.doDeposit', group: 'transfer', label: 'الإيداع', wait: true },
    { key: 'withdraw', fn: 'AccountsModule.doWithdraw', group: 'transfer', label: 'السحب', wait: true, state: ['AccountsModule._t'] },
    { key: 'methodTransfer', fn: 'ExpensesModule.transfer', group: 'transfer', label: 'التحويل', wait: true },
    { key: 'methodDeposit', fn: 'ExpensesModule._depositOld', group: 'transfer', label: 'الإيداع', wait: true },
    { key: 'methodWithdraw', fn: 'ExpensesModule.withdraw', group: 'transfer', label: 'السحب', wait: true },
    { key: 'cashAdjust', fn: 'CashLedger.adjust', group: 'transfer', label: 'تسوية فرق الخزنة', wait: true },
    // ⛔ الإلغاء بحركة عكسية
    { key: 'cancelEntry', fn: 'Person._doCancel', group: 'cancel', label: 'الإلغاء', wait: true },
    { key: 'cancelTransfer', fn: 'TxLog._doTrCancel', group: 'cancel', label: 'إلغاء التحويل', wait: true },
    { key: 'cancelDeposit', fn: 'TxLog._doDepCancel', group: 'cancel', label: 'إلغاء الإيداع', wait: true },   // ➕ V20.6
    { key: 'depositKind', fn: 'TxLog._doDepKind', group: 'transfer', label: 'بند الإيداع', wait: true },
    // 🏷️ الأصناف والمخزن
    { key: 'item', fn: 'ItemForm.save', group: 'item', label: 'الصنف', wait: true, state: ['ItemForm._st'] },
    { key: 'itemOld', fn: 'InventoryModule.submit', group: 'item', label: 'الصنف', wait: true },
    { key: 'itemEdit', fn: 'InventoryModule.saveEdit', group: 'item', label: 'تعديل الصنف', wait: true },
    { key: 'bundle', fn: 'BundlesUI.save', group: 'item', label: 'الباكج', wait: true, state: ['BundlesUI._st'] },   // 🎁 V20.6
    { key: 'bundleToggle', fn: 'Bundles.toggle', group: 'item', label: 'الباكج', wait: true },
    { key: 'stockAdd', fn: 'StockAdjust._doAdd', group: 'stock', label: 'تسوية المخزن' },
    { key: 'waste', fn: 'StockAdjust._doWaste', group: 'stock', label: 'الهالك' },
    // 👥 العملاء والموردين
    { key: 'customerNew', fn: 'CRMModule.addFull', group: 'people', label: 'العميل الجديد', wait: true },
    { key: 'customerEdit', fn: 'CRMModule.saveEdit', group: 'people', label: 'تعديل العميل', wait: true },
    { key: 'customerQuick', fn: 'SalesModule.saveQuickCustomer', group: 'people', label: 'العميل الجديد', wait: true },
    { key: 'supplierNew', fn: 'SuppliersModule.submitNewSupplier', group: 'people', label: 'المورد الجديد', wait: true },
    { key: 'supplierEdit', fn: 'SuppliersModule.submitEditSupplier', group: 'people', label: 'تعديل المورد', wait: true },
    { key: 'archive', fn: 'Person.archiveToggle', group: 'people', label: 'الأرشيف', wait: true },
    // 👥 الموظفين
    { key: 'hrMove', fn: 'EmployeesModule.saveMove', group: 'hr', label: 'حركة الموظف', wait: true },
    { key: 'payrollPay', fn: 'PayrollUI.doPay', group: 'hr', label: 'صرف المرتب', wait: true }
  ],
  get: (key) => RemoteActions.LIST.find(a => a.key === key) || null,
  byFn: (fn) => RemoteActions.LIST.find(a => a.fn === fn) || null,

  /* الموديولات معمولة بـ const (مش على window) ← بنوصلها بالاسم (من القايمة بس) */
  _obj: (name) => {
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) return null;
    try { return Function('return typeof ' + name + ' !== "undefined" ? ' + name + ' : null')(); } catch (_) { return null; }
  },
  _path: (p) => { const i = p.lastIndexOf('.'); return [RemoteActions._obj(p.slice(0, i)), p.slice(i + 1)]; },
  _getP: (p) => { const [o, k] = RemoteActions._path(p); return o ? o[k] : undefined; },
  _setP: (p, v) => { const [o, k] = RemoteActions._path(p); if (o) o[k] = v; },
  _clone: (v) => { try { return v === undefined ? null : JSON.parse(JSON.stringify(v)); } catch (_) { return null; } },

  /* صورة البيانات كلها (للمقارنة والرجوع) */
  _snap: () => Core.snapshot(Object.keys(Core.get() || {})),
  _changed: (a, b) => {
    const ks = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of ks) if (a[k] !== b[k]) return true;
    return false;
  },

  /* وصف عنصر فى الشاشة (اللى الدالة قرته) — بالقيم اللى مكتوبة دلوقتى وباللى جواه (لحد حد معيّن)
     مفيش HTML بيتبعت: شجرة صغيرة (نوع العنصر • القيمة • الاختيار • data-*) */
  MAX_NODES: 400,
  _desc: (el, budget) => {
    if (!el) return null;
    budget = budget || { n: RemoteActions.MAX_NODES };
    if (budget.n-- <= 0) return { t: el.tagName };
    const t = el.tagName;
    const d = { t };
    if (el.id) d.id = el.id;
    if (t === 'INPUT' || t === 'SELECT' || t === 'TEXTAREA') {
      d.v = el.value;
      if (el.type) d.ty = el.type;
      if (el.type === 'checkbox' || el.type === 'radio') d.c = !!el.checked;
      if (el.name) d.n = el.name;
      if (el.disabled) d.ds = 1;
      if (t === 'SELECT' && el.selectedIndex >= 0 && el.options[el.selectedIndex]) d.o = el.options[el.selectedIndex].text;
    } else if (!el.children || !el.children.length) {
      const x = el.textContent || '';
      if (x.length <= 300) d.x = x;
    } else if (budget.n > 0) {
      const ch = [];
      for (const c of el.children) { if (budget.n <= 0) break; if (c.tagName === 'SCRIPT' || c.tagName === 'STYLE' || c.tagName === 'SVG') continue; ch.push(RemoteActions._desc(c, budget)); }
      if (ch.length) d.ch = ch;
    }
    if (el.dataset && Object.keys(el.dataset).length) d.d = Object.assign({}, el.dataset);
    if (el.className && typeof el.className === 'string') d.k = el.className.slice(0, 120);
    return d;
  },
  /* عنصر بديل (مش فى الشاشة) بنفس القيم — على الكمبيوتر (createElement بس، من غير HTML) */
  _make: (d) => {
    if (!d || !d.t || !/^[A-Za-z][A-Za-z0-9-]*$/.test(d.t)) return null;
    const el = document.createElement(d.t);
    if (d.id) el.id = String(d.id);
    if (d.k) el.className = String(d.k);
    if (d.ty && el.tagName === 'INPUT') { try { el.type = d.ty; } catch (_) {} }
    if (d.n) el.name = String(d.n);
    if (d.ds) el.disabled = true;
    if (el.tagName === 'SELECT') {
      const o = document.createElement('option');
      o.value = d.v == null ? '' : String(d.v); o.textContent = d.o || o.value; o.selected = true;
      el.appendChild(o);
    }
    if (d.v != null && 'value' in el) el.value = String(d.v);
    if (d.c != null) el.checked = !!d.c;
    if (d.d && typeof d.d === 'object') Object.keys(d.d).forEach(k => { if (/^[a-zA-Z][\w]*$/.test(k)) el.dataset[k] = String(d.d[k]); });
    if (Array.isArray(d.ch)) d.ch.forEach(c => { const x = RemoteActions._make(c); if (x) el.appendChild(x); });
    else if (d.x != null) el.textContent = String(d.x);
    return el;
  },

  /* ---------- نوافذ وأسئلة: بتتسجّل على التابلت وبتتعاد بنفس الإجابات على الكمبيوتر ---------- */
  _hooks: (h) => {
    const saved = [];
    const set = (o, k, v) => { if (!o) return; saved.push([o, k, Object.prototype.hasOwnProperty.call(o, k), o[k]]); o[k] = v; };
    Object.keys(h).forEach(spec => { const [name, k] = spec.split('#'); set(name === 'document' ? document : name === 'window' ? window : RemoteActions._obj(name), k, h[spec]); });
    return () => { for (let i = saved.length - 1; i >= 0; i--) { const [o, k, own, v] = saved[i]; if (own) o[k] = v; else delete o[k]; } };
  },
  _bodyKids: () => (typeof document !== 'undefined' && document.body ? new Set([...document.body.children]) : new Set()),
  _dropNew: (before, keep) => {
    if (typeof document === 'undefined' || !document.body) return;
    [...document.body.children].forEach(el => {
      if (before.has(el) || el.tagName === 'SCRIPT') return;
      if (keep && el.matches && el.matches(keep)) return;
      el.remove();
    });
  },
  _settle: () => new Promise(r => setTimeout(r, 0)),

  /* الطلب لازم يبقى صغير (السيرفر بيقبل لحد 50 ألف حرف) ← نشيل تفاصيل الحاجات الكبيرة اللى الدالة مش محتاجاها */
  LIMIT: 45000,
  _fit: (rec) => {
    const size = (o) => JSON.stringify(o).length;
    let guard = 200;
    while (size(rec) > RemoteActions.LIMIT && guard-- > 0) {
      let big = null, bs = 0;
      const look = (holder, key) => { const v = holder[key]; if (!v) return; const z = size(v); if (z > bs && (v.ch || (v.list && v.list.some(x => x && x.ch)))) { big = [holder, key]; bs = z; } };
      Object.keys(rec.els).forEach(k => look(rec.els, k));
      Object.keys(rec.qs).forEach(k => look(rec.qs, k));
      if (!big) break;
      const v = big[0][big[1]];
      if (v.ch) delete v.ch; else v.list.forEach(x => { if (x) delete x.ch; });
    }
    rec.big = size(rec) > RemoteActions.LIMIT;
    return rec;
  },

  recording: false,
  /* ① على التابلت: جرّب الحركة بالكود الأصلى وسجّل اللى اتقرا من الشاشة والإجابات */
  record: async (entry, orig, self, args) => {
    const rec = { v: RemoteActions.V, action: entry.key, args: RemoteActions._clone(args) || [], els: {}, qs: {}, ans: [], state: {} };
    (entry.state || []).forEach(p => { rec.state[p] = RemoteActions._clone(RemoteActions._getP(p)); });
    const before = RemoteActions._snap();
    const kids = RemoteActions._bodyKids();
    const toasts = [];
    const realGet = document.getElementById.bind(document), realQ = document.querySelector.bind(document), realQA = document.querySelectorAll.bind(document);
    const realToast = UI.toast, realConfirm = UI.confirm;
    const note = (id, el) => { if (!(id in rec.els)) rec.els[id] = RemoteActions._desc(el); };
    const ask = (fn) => function (...a) {
      const r = fn.apply(this, a);
      if (r && typeof r.then === 'function') return r.then(v => { rec.ans.push(v === undefined ? null : v); return v; });
      rec.ans.push(r === undefined ? null : r); return r;
    };
    const h = {
      'document#getElementById': (id) => { const el = realGet(id); note(id, el); return el; },
      'document#querySelector': (s) => { const el = realQ(s); if (!(s in rec.qs)) rec.qs[s] = { one: true, list: el ? [RemoteActions._desc(el)] : [] }; return el; },
      'document#querySelectorAll': (s) => { const l = realQA(s); if (!(s in rec.qs)) { const bd = { n: RemoteActions.MAX_NODES }; rec.qs[s] = { list: [...l].slice(0, 200).map(e => RemoteActions._desc(e, bd)) }; } return l; },
      'UI#toast': (m, type = 'success') => { toasts.push({ m: String(m == null ? '' : m), type }); if (type !== 'success') realToast(m, type); },
      'UI#confirm': ask(realConfirm),
      'window#confirm': ask(window.confirm),
      'window#prompt': ask(window.prompt)
    };
    if (UI.ask) h['UI#ask'] = ask(UI.ask);
    if (typeof Auth !== 'undefined' && Auth.gate) h['Auth#gate'] = ask(Auth.gate);
    if (RemoteActions._obj('CloudGuard')) h['CloudGuard#need'] = ask(RemoteActions._obj('CloudGuard').need);
    const off = RemoteActions._hooks(h);
    RemoteActions.recording = true;
    let result, threw = null;
    try {
      result = orig.apply(self, args);
      if (result && typeof result.then === 'function') result = await result;
      await RemoteActions._settle();
    } catch (e) { threw = (e && e.message) || String(e); console.warn('[RemoteActions] record', e); }
    finally { off(); RemoteActions.recording = false; }
    const after = RemoteActions._snap();
    const changed = RemoteActions._changed(before, after);
    Core.restore(before);
    RemoteActions._dropNew(kids, '#toast,#toastContainer,.toast,#tbBar,#tbStrip,#tbNotifs,#tbPop,#tbModal');
    const errors = toasts.filter(t => t.type === 'error').map(t => t.m);
    RemoteActions._fit(rec);
    return { rec, changed, threw, errors, ok: toasts.filter(t => t.type === 'success').map(t => t.m), result };
  },

  /* ③ على الكمبيوتر: نفس الزرار بنفس الكلام — يا تتسجّل كاملة يا لأ.
     ctx: { by } اسم اللى عمل الحركة (بيتكتب فى «بواسطة» والسجل) */
  replay: async (payload, ctx) => {
    const p = payload || {};
    const entry = RemoteActions.get(p.action);
    if (!entry) return { ok: false, msg: 'حركة مش معروفة على الكمبيوتر ده — حدّث البرنامج' };
    const [obj, k] = RemoteActions._path(entry.fn);
    if (!obj || typeof obj[k] !== 'function') return { ok: false, msg: 'الحركة دى مش موجودة فى نسخة الكمبيوتر — حدّث البرنامج' };
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { ok: false, msg: 'الكمبيوتر مش قادر يحفظ دلوقتى' };
    const els = p.els || {}, qs = p.qs || {}, ans = Array.isArray(p.ans) ? p.ans.slice() : [];
    const by = (ctx && ctx.by) || 'صاحب المعرض (📲 تابلت)';
    const before = RemoteActions._snap();
    const kids = RemoteActions._bodyKids();
    // حالة الشاشة (الفاتورة المفتوحة، اختيارات النافذة…) ← مؤقتاً، وبترجع زى ما كانت بعدها
    const keepState = {};
    Object.keys(p.state || {}).forEach(sp => { if ((entry.state || []).includes(sp)) { keepState[sp] = RemoteActions._getP(sp); RemoteActions._setP(sp, RemoteActions._clone(p.state[sp])); } });
    const fakes = {};
    const realGet = document.getElementById.bind(document), realQ = document.querySelector.bind(document), realQA = document.querySelectorAll.bind(document);
    const fake = (id) => { if (!(id in fakes)) fakes[id] = RemoteActions._make(els[id]); return fakes[id]; };
    const fakeList = (s) => { const q = qs[s]; q._els = q._els || (q.list || []).map(d => { const el = RemoteActions._make(d); if (d && d.id) fakes[d.id] = fakes[d.id] || el; return el; }); return q._els; };
    const toasts = [];
    const next = (dflt) => (ans.length ? ans.shift() : dflt);
    const realUser = typeof Auth !== 'undefined' ? Auth.user : null, realRole = typeof Auth !== 'undefined' ? Auth.role : null;
    const realLog = Core.log;
    const h = {
      'document#getElementById': (id) => (Object.prototype.hasOwnProperty.call(els, id) ? fake(id) : realGet(id)),
      'document#querySelector': (s) => (Object.prototype.hasOwnProperty.call(qs, s) ? (fakeList(s)[0] || null) : realQ(s)),
      'document#querySelectorAll': (s) => (Object.prototype.hasOwnProperty.call(qs, s) ? fakeList(s) : realQA(s)),
      'UI#toast': (m, type = 'success') => { toasts.push({ m: String(m == null ? '' : m), type }); },
      'UI#confirm': () => !!next(true),
      'window#confirm': () => !!next(true),
      'window#prompt': () => next(null),
      'window#alert': () => {},
      'Core#log': function (what, details, ...rest) { return realLog.call(this, what, `📲 ${details == null ? '' : details}`, ...rest); }
    };
    if (UI.ask) h['UI#ask'] = () => Promise.resolve(next(null));
    if (typeof Auth !== 'undefined') {
      h['Auth#gate'] = () => Promise.resolve(!!next(true));   // المدير وافق بكوده على التابلت
      h['Auth#isAdmin'] = () => true;
      h['Auth#hasPerm'] = () => true;
      h['Auth#userName'] = () => by;
    }
    if (RemoteActions._obj('CloudGuard')) h['CloudGuard#need'] = () => Promise.resolve(!!next(true));
    if (RemoteActions._obj('PrintKit')) h['PrintKit#print'] = () => Promise.resolve(false);
    if (RemoteActions._obj('WaWeb')) h['WaWeb#open'] = () => {};
    const off = RemoteActions._hooks(h);
    if (typeof Auth !== 'undefined') { Auth.user = { id: 'cloud_remote', name: by, role: 'admin', active: true, perms: {} }; Auth.role = 'admin'; }
    let threw = null;
    try {
      // 🔒 قفل «العملية لسه شغالة» للى واقف على الكمبيوتر بس — حركة التابلت ليها قفلها (وإلا كانت بتترفض لو هو فى نص نفس الحركة)
      const fn = obj[k]._busy && obj[k]._orig ? obj[k]._orig : obj[k];
      let r = fn.apply(obj, RemoteActions._clone(p.args) || []);
      if (r && typeof r.then === 'function') r = await r;
      await RemoteActions._settle();
    } catch (e) { threw = (e && e.message) || String(e); console.warn('[RemoteActions] replay', e); }
    finally {
      off();
      if (typeof Auth !== 'undefined') { Auth.user = realUser; Auth.role = realRole; }
      Object.keys(keepState).forEach(sp => RemoteActions._setP(sp, keepState[sp]));
      RemoteActions._dropNew(kids, '#toast,#toastContainer,.toast');
    }
    const after = RemoteActions._snap();
    const changed = RemoteActions._changed(before, after);
    const errors = toasts.filter(t => t.type === 'error').map(t => t.m);
    // رسايل الغلط اللى بتتكتب جوه النافذة (زى «المبلغ أكبر من المستحق»)
    Object.keys(fakes).forEach(id => { const el = fakes[id]; if (el && /err|warn|msg/i.test(id) && el.textContent && el.textContent !== ((els[id] || {}).x || '')) errors.push(el.textContent); });
    const clean = (s) => String(s || '').replace(/^[⛔⚠️❌✅\s]+/u, '').trim();
    if (threw || errors.length || !changed) {
      Core.restore(before);
      try { Core.save(); } catch (_) {}
      return { ok: false, msg: clean(threw ? 'حصل خطأ — مااتسجّلش حاجة: ' + threw : errors[0] || 'ماحصلش أى تغيير — يمكن البيانات اتغيّرت على الكمبيوتر') };
    }
    // علامة «اتسجّل» جوه نفس الحفظ ← لو الطلب اتسحب تانى مايتسجّلش مرتين
    try { if (ctx && typeof ctx.mark === 'function') ctx.mark(entry); } catch (_) {}
    if (typeof Core.flush === 'function' && Core.flush() === false) {
      Core.restore(before);
      return { ok: false, msg: 'الحفظ على الكمبيوتر فشل — مااتسجّلش حاجة' };
    }
    try { if (typeof App !== 'undefined' && App.refreshSoft) App.refreshSoft(); } catch (_) {}
    const ok = toasts.filter(t => t.type === 'success').map(t => clean(t.m));
    return { ok: true, action: entry.key, label: entry.label, msg: ok[ok.length - 1] || '' };
  }
};
if (typeof window !== 'undefined') window.RemoteActions = RemoteActions;
