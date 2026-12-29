/* ============================================================
   ☁️ cloud-sync.js — ربط البرنامج بحساب المعرض على السيرفر (V20)
   ============================================================
   زى دفتر بيتنسخ فى خزنة بنك: كل ورقة بتتعمل فى البرنامج بتترفع
   نسخة منها للسيرفر، والموبايل بيقرا من هناك حتى لو الكمبيوتر مقفول.

   الأجزاء:
     CloudAPI    النداء على دوال السيرفر (cloud_*)
     CloudStore  ذاكرة المزامنة (البصمات اللى اترفعت) فى IndexedDB
     CloudEvents الأحداث (الإشعارات) من المستندات الجديدة + سجل النشاط
     CloudSync   الربط والرفع كل شوية والنبضة
     CloudGuard  قواعد الشغل والنت فاصل (الحد الأقصى + كود المدير)

   ⚠️ البرنامج هو مصدر البيانات فى المرحلة 1: الرفع بس، مفيش تنزيل.
   ⚠️ مفيش ولا رقم بيتحسب هنا — الأرقام من المكتبات المركزية بس.
   ============================================================ */
'use strict';

/* ---------- 1) النداء على السيرفر ---------- */
const CloudAPI = {
  cfg: () => (typeof window !== 'undefined' && window.CLOUD_CONFIG) || {},
  ready: () => !!(CloudAPI.cfg().url && CloudAPI.cfg().key),
  /* بيرجع النتيجة، أو بيرمى Error فيه .code (bad-token، device-paused، net …) */
  rpc: async (fn, args, opts) => {
    const c = CloudAPI.cfg();
    if (!CloudAPI.ready()) { const e = new Error('no-config'); e.code = 'no-config'; throw e; }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => ctl.abort(), (opts && opts.timeout) || 30000) : null;
    let res;
    try {
      res = await fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: Object.assign({ 'Content-Type': 'application/json', apikey: c.key }, /^sb_/.test(c.key) ? {} : { Authorization: 'Bearer ' + c.key }),
        body: JSON.stringify(args || {}),
        signal: ctl ? ctl.signal : undefined
      });
    } catch (e) {
      const err = new Error('net'); err.code = 'net'; throw err;
    } finally { if (timer) clearTimeout(timer); }
    let body = null;
    try { body = await res.json(); } catch (_) { body = null; }
    if (!res.ok) {
      const msg = (body && (body.message || body.error)) || ('http-' + res.status);
      const err = new Error(msg); err.code = msg; err.status = res.status; throw err;
    }
    if (body && body.error && typeof body.error === 'string') { const err = new Error(body.error); err.code = body.error; throw err; }
    return body;
  },
  /* رسالة مفهومة لكل خطأ */
  msg: (code) => ({
    'net': 'مفيش اتصال بالسيرفر — اتأكد من النت',
    'no-config': 'إعداد السيرفر ناقص فى النسخة دى — كلّم EGYCODE',
    'bad-login': 'اسم المستخدم أو كلمة السر غلط',
    'locked': 'محاولات غلط كتير — استنى ربع ساعة وجرّب تانى',
    'username-taken': 'اسم المستخدم ده محجوز — اختار اسم تانى',
    'bad-username': 'اسم المستخدم: حروف إنجليزى صغيرة وأرقام (من 3 لـ 30)، من غير مسافات',
    'weak-password': 'كلمة السر لازم 6 حروف أو أرقام على الأقل',
    'bad-name': 'اكتب اسم المعرض',
    'bad-token': 'الجهاز ده مش متربط بالحساب',
    'device-paused': 'صاحب المعرض موقف الجهاز ده مؤقتاً',
    'device-revoked': 'الجهاز ده اتفصل من حساب المعرض',
    'not-main': 'الجهاز ده مش الكمبيوتر الرئيسى للمعرض'
  }[code] || ('حصلت مشكلة: ' + code))
};

/* ---------- 2) ذاكرة المزامنة ---------- */
const CloudStore = {
  META_KEY: 'elmodeer_cloud_v1',
  meta: () => { try { return JSON.parse(localStorage.getItem(CloudStore.META_KEY)) || {}; } catch (_) { return {}; } },
  setMeta: (patch) => {
    const m = Object.assign(CloudStore.meta(), patch || {});
    try { localStorage.setItem(CloudStore.META_KEY, JSON.stringify(m)); } catch (_) {}
    return m;
  },
  clearMeta: () => { try { localStorage.removeItem(CloudStore.META_KEY); } catch (_) {} },

  /* البصمات (ممكن تبقى كبيرة) ← IndexedDB، ولو مش موجود ← ذاكرة */
  _mem: {},
  _db: null,
  _open: () => new Promise((resolve) => {
    if (CloudStore._db) return resolve(CloudStore._db);
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const rq = indexedDB.open('elmodeer-cloud', 1);
      rq.onupgradeneeded = () => { rq.result.createObjectStore('kv'); };
      rq.onsuccess = () => { CloudStore._db = rq.result; resolve(rq.result); };
      rq.onerror = () => resolve(null);
    } catch (_) { resolve(null); }
  }),
  get: async (k) => {
    const db = await CloudStore._open();
    if (!db) return CloudStore._mem[k];
    return new Promise((resolve) => {
      try { const rq = db.transaction('kv').objectStore('kv').get(k); rq.onsuccess = () => resolve(rq.result); rq.onerror = () => resolve(undefined); }
      catch (_) { resolve(undefined); }
    });
  },
  set: async (k, v) => {
    const db = await CloudStore._open();
    if (!db) { CloudStore._mem[k] = v; return true; }
    return new Promise((resolve) => {
      try { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => resolve(true); tx.onerror = () => resolve(false); }
      catch (_) { resolve(false); }
    });
  },
  wipe: async () => { CloudStore._mem = {}; await CloudStore.set('hashes', {}); await CloudStore.set('marks', {}); }
};

/* ---------- 3) الأحداث (الإشعارات) ---------- */
const CloudEvents = {
  /* «3,200» — من غير «ج» وبفواصل (زى الصور) */
  cur: (v) => (Math.round((parseFloat(v) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }),
  _data: (row) => { try { return JSON.parse(row.json); } catch (_) { return null; } },

  /* السعر الأصلى لسطر فى الفاتورة (للخصم) */
  _listPrice: (S, l) => {
    const it = (S.inventory || []).find(i => i.id === l.id);
    if (!it) return 0;
    const u = (typeof Units !== 'undefined' && Units.list) ? Units.list(it).find(x => x.key === (l.unitKey || 'base')) : null;
    return (u && u.price) || it.sellPrice || 0;
  },
  _discountPct: (S, inv) => {
    let max = 0;
    // 🎁 V20.6: الباكج خصمه بيتقاس على سعر الباكج المتسجّل — مش على كل صنف جواه
    Bundles.view(inv.items).forEach(r => { if (r.isBundle && r.lines[0].bundle.base > r.sellPrice) max = Math.max(max, Math.round((r.lines[0].bundle.base - r.sellPrice) / r.lines[0].bundle.base * 100)); });
    (inv.items || []).forEach(l => {
      if (Bundles.isLine(l)) return;
      const lp = CloudEvents._listPrice(S, l), p = parseFloat(l.sellPrice) || 0;
      if (lp > 0 && p < lp) max = Math.max(max, Math.round((lp - p) / lp * 100));
    });
    return max;
  },

  /* أحداث من المستندات الجديدة أو اللى اتغيّرت (initial = أول رفع ← من غير أحداث) */
  fromDocs: (S, rows, prevHashes, marks) => {
    const out = [], cur = CloudEvents.cur;
    const isNew = (r) => prevHashes[r.c + '\u0001' + r.i] === undefined;
    const ev = (u, k, body, extra) => out.push(Object.assign({ u, k, g: (typeof CloudCatalog !== 'undefined' ? CloudCatalog.cat(k) : 'other'), b: body, t: new Date().toISOString() }, extra || {}));
    marks.items = marks.items || {};
    marks.closed = marks.closed || [];
    let shiftClosedNow = false;

    rows.forEach(r => {
      const changed = prevHashes[r.c + '\u0001' + r.i] !== r.h;
      if (!changed) return;
      const d = CloudEvents._data(r);
      if (!d || typeof d !== 'object') return;
      const ref = { c: r.c, i: r.i };
      switch (r.c) {
        case 'invoices': if (isNew(r)) {
          const total = d.total || 0, paid = d.paid || 0;
          ev('inv:' + d.id, 'invoice-new', `عمل فاتورة #${d.id} لـ ${d.customerName || 'عميل نقدى'} بـ ${cur(total)}` +
            (paid < total - 0.01 ? ` — دفع ${cur(paid)} والباقى آجل` : ''), { a: d.by || '', m: total, r: ref, t: d.date });
          const pct = CloudEvents._discountPct(S, d);
          if (pct > 0) ev('disc:' + d.id, 'discount', `خصم ${pct}% فى فاتورة #${d.id} لـ ${d.customerName || 'عميل نقدى'}`, { a: d.by || '', m: pct, r: ref, t: d.date });
        } break;
        case 'invoiceEdits': if (isNew(r)) {
          ev('ied:' + d.id, 'invoice-edit', `عدّل فاتورة #${d.invoiceId} — الفرق ${cur(d.delta || 0)}${d.reason ? ' — السبب: ' + d.reason : ''}`, { a: d.by || '', m: d.delta || 0, r: { c: 'invoices', i: String(d.invoiceId) }, t: d.date });
        } break;
        case 'returns': if (isNew(r)) {
          ev('ret:' + d.id, 'return', `عمل مرتجع ${d.restock === false ? 'تالف' : 'سليم'}${d.invoiceId ? ' من فاتورة #' + d.invoiceId : ''}${d.customerName ? ' لـ ' + d.customerName : ''} — ${d.mode === 'debt' ? 'اتخصم من حسابه' : 'اترد له'} ${cur(d.amount || 0)}`, { a: d.by || '', m: d.amount || 0, r: ref, t: d.date });
        } break;
        case 'exchanges': if (isNew(r)) {
          ev('exc:' + d.id, 'return', `عمل تبديل رقم ${d.id}${d.customerName ? ' لـ ' + d.customerName : ''}`, { a: d.by || '', r: ref, t: d.date });
        } break;
        case 'expenses': if (isNew(r) && d.kind !== 'stock') {
          ev('exp:' + d.id, 'expense', d.kind === 'personal' ? `سحب صاحب المعرض: ${d.reason || ''}` : `سجّل مصروف «${d.bucket || ''}»: ${d.reason || ''}`, { a: d.by || '', m: d.amount || 0, r: ref, t: d.date });
        } break;
        case 'cashMoves': if (isNew(r) && d.kind === 'debt-collect') {
          ev('col:' + d.id, 'collect', d.description || 'تحصيل من عميل', { a: d.by || '', m: d.amount || 0, r: ref, t: d.date });
        } break;
        case 'supplies': if (isNew(r)) {
          ev('sup:' + d.id, 'purchase', `فاتورة شراء #${d.id}${d.supplierName ? ' من ' + d.supplierName : ''} بـ ${cur(d.total || 0)}`, { a: d.by || '', m: d.total || 0, r: ref, t: d.date });
        } break;
        case 'wastage': if (isNew(r)) {
          ev('wst:' + d.id, 'wastage', `سجّل هالك: ${d.name || d.itemName || 'صنف'} (${d.reason || ''}) بقيمة ${cur(d.value || 0)}`, { a: d.by || '', m: d.value || 0, r: ref, t: d.date });
        } break;
        case 'stockCounts': if (d.status === 'closed' || d.status === 'approved') {
          if (!marks.closed.includes('cnt:' + d.id)) { marks.closed.push('cnt:' + d.id); ev('cnt:' + d.id, 'stock-count', `اتعمد جرد رقم ${d.id}`, { a: d.by || d.closedBy || '', r: ref }); }
        } break;
        case 'shifts':
          if (isNew(r)) ev('sho:' + d.id, 'shift-open', `${d.userName || ''} فتح الوردية — عدّ الدرج ${cur(d.openCount || 0)}`, { a: d.userName || '', r: ref, t: d.openedAt });
          if (d.status === 'closed' && !marks.closed.includes('shc:' + d.id)) {
            marks.closed.push('shc:' + d.id);
            ev('shc:' + d.id, 'shift-close', `${d.closedBy || d.userName || ''} قفّل الوردية — العدّ ${cur(d.counted || 0)}`, { a: d.closedBy || d.userName || '', r: ref, t: d.closedAt });
            if (Math.abs(d.diff || 0) >= 0.01) ev('shd:' + d.id, 'shift-diff', `${d.diff < 0 ? 'عجز' : 'زيادة'} ${cur(Math.abs(d.diff))} فى تقفيل وردية ${d.userName || ''}`, { a: d.closedBy || d.userName || '', m: d.diff, r: ref, t: d.closedAt });
            shiftClosedNow = true;
          }
          break;
        case 'inventory': {
          const prev = marks.items[d.id];
          const price = parseFloat(d.sellPrice) || 0, qty = parseFloat(d.qty) || 0;
          const low = typeof Units !== 'undefined' && Units.isLow ? Units.isLow(d) : qty <= 5;
          if (prev) {
            if (Math.abs(prev[0] - price) >= 0.01) ev('prc:' + d.id + ':' + r.h, 'price-change', `غيّر سعر «${d.name}» من ${cur(prev[0])} لـ ${cur(price)}`, { r: ref });
            if (qty < 0 && prev[1] >= 0) ev('neg:' + d.id + ':' + r.h, 'stock-negative', `«${d.name}» بقى بالسالب فى المخزن (${qty})`, { r: ref });
            else if (low && !prev[2] && qty >= 0) ev('low:' + d.id + ':' + r.h, 'low-stock', `«${d.name}» قرب يخلص — باقى ${qty}`, { r: ref });
          }
          marks.items[d.id] = [price, qty, low ? 1 : 0];
          break;
        }
      }
    });
    if (shiftClosedNow && typeof Shifts !== 'undefined' && !(S.shifts || []).some(s => s.status === 'open')) {
      try {
        const T = CloudDocs.today();
        ev('day:' + T.day, 'daily-summary', 'ملخص اليوم: ' + T.text, { m: T.sales });
      } catch (_) {}
    }
    if (marks.closed.length > 400) marks.closed = marks.closed.slice(-300);
    return out;
  },

  /* أحداث من سجل النشاط (اللى مالهاش مستند: دخول، كود غلط، إلغاء حركة …) */
  AUDIT_MAP: { 'رقم سرى غلط': 'login-fail', 'قفل الرقم السرى': 'login-fail', 'دخول': 'login', 'خروج': 'login', 'تسجيل دخول': 'login', 'تسجيل خروج': 'login', 'إلغاء حركة': 'cancel', 'تسوية خزنة': 'cash-diff' },
  /* دول ليهم حدث من المستند نفسه (بتفاصيل أكتر) */
  AUDIT_SKIP: ['بيع', 'مرتجع', 'تبديل', 'تعديل فاتورة', 'مصروف شغل', 'مسحوبات صاحب المعرض', 'تحصيل دين', 'فتح وردية', 'تقفيل وردية', 'هالك', 'اعتماد جرد', 'فاتورة شراء', 'توريد بضاعة'],
  fromAudit: (S, marks) => {
    const log = S.auditLog || [];
    const mk = marks.audit || { date: '', seen: [] };
    const out = [];
    const fresh = log.filter(e => e && e.date && (e.date > mk.date || (e.date === mk.date && !mk.seen.includes(e.action + '|' + e.details))));
    fresh.slice().reverse().forEach(e => {
      if (CloudEvents.AUDIT_SKIP.includes(e.action)) return;
      const k = CloudEvents.AUDIT_MAP[e.action] || 'other';
      out.push({ u: 'aud:' + e.date + ':' + CloudDocs.hash(e.action + '|' + e.details), k, g: CloudCatalog.cat(k), a: e.user || '', b: `${e.action}${e.details ? ': ' + e.details : ''}`, t: e.date });
    });
    if (log.length) {
      const top = log[0].date;
      marks.audit = { date: top, seen: log.filter(e => e.date === top).map(e => e.action + '|' + e.details) };
    }
    return out;
  },
  /* كام عملية اتعملت من وقت معيّن (للحدث «رجع اتصل») */
  countSince: (S, iso) => (S.auditLog || []).filter(e => e && e.date && (!iso || e.date > iso)).length
};

/* ---------- 4) المزامنة ---------- */
const CloudSync = {
  BATCH: 400,
  SYNC_EVERY_MS: 20000,
  PING_EVERY_MS: 60000,
  _dirty: true, _busy: false, _timer: null, _pingTimer: null, _soon: null, _lastFp: 0,
  listeners: [],
  onChange: (fn) => CloudSync.listeners.push(fn),
  _emit: () => CloudSync.listeners.forEach(fn => { try { fn(CloudStore.meta()); } catch (_) {} }),

  linked: () => { const m = CloudStore.meta(); return !!(m.token && m.verified); },
  state: () => CloudStore.meta(),
  deviceName: () => {
    const m = CloudStore.meta();
    if (m.deviceName) return m.deviceName;
    const S = Core.get();
    return 'كاشير ' + ((S.settings && (S.settings.showroomName || S.settings.shopName)) || 'المعرض');
  },

  /* ---- ربط: حساب جديد ---- */
  signup: async ({ name, username, password, deviceName }, onStep) => {
    CloudSync._backupBefore();
    const r = await CloudAPI.rpc('cloud_signup', {
      p_name: name, p_username: username, p_password: password, p_device_name: deviceName || CloudSync.deviceName(),
      p_kind: 'pc', p_prefs: CloudCatalog.defaultPrefs(), p_rules: CloudCatalog.defaultRules()
    });
    CloudStore.setMeta({ token: r.token, deviceId: r.device_id, account: r.account, status: r.status, main: true,
      seq: 0, verified: false, deviceName: deviceName || CloudSync.deviceName(), linkedAt: new Date().toISOString(), rules: CloudCatalog.defaultRules() });
    return CloudSync._firstUpload(onStep);
  },

  /* ---- ربط: حساب موجود ---- */
  login: async ({ username, password, deviceName, replace }, onStep) => {
    const r = await CloudAPI.rpc('cloud_login', { p_username: username, p_password: password,
      p_device_name: deviceName || CloudSync.deviceName(), p_kind: 'pc', p_replace_main: !!replace });
    if (r.need_replace) return { needReplace: true, mainName: r.main_name, mainSeen: r.main_seen, account: r.account };
    CloudSync._backupBefore();
    CloudStore.setMeta({ token: r.token, deviceId: r.device_id, account: r.account, status: r.status, main: !!r.main,
      seq: 0, verified: false, deviceName: deviceName || CloudSync.deviceName(), linkedAt: new Date().toISOString() });
    if (r.status === 'verifying') return CloudSync._verifyExisting(onStep);
    return CloudSync._firstUpload(onStep);
  },

  _backupBefore: () => { try { if (Core.backupNow) Core.backupNow('قبل الربط بالسيرفر'); } catch (_) {} },

  /* أول رفع: كل البيانات ← مطابقة البصمة ← الربط يتفعّل */
  _firstUpload: async (onStep) => {
    const step = (k, extra) => { try { onStep && onStep(k, extra); } catch (_) {} };
    step('backup');
    const S = Core.get();
    const rows = CloudDocs.rows(S);
    const list = [...rows.values()];
    step('upload', { done: 0, total: list.length });
    const marks = {};
    CloudEvents.fromDocs(S, list, {}, marks);   // نعلّم الحالة الحالية (من غير أحداث)
    CloudEvents.fromAudit(S, marks);
    let m = CloudStore.meta();
    for (let i = 0; i < list.length || i === 0; i += CloudSync.BATCH) {
      const part = list.slice(i, i + CloudSync.BATCH);
      const seq = (m.seq || 0) + 1;
      const last = i + CloudSync.BATCH >= list.length;
      const res = await CloudAPI.rpc('cloud_push', { p_token: m.token, p_seq: seq, p_docs: part.map(CloudSync._doc), p_events: [],
        p_summary: last ? CloudSync._summary(true) : null, p_meta: CloudSync._meta() }, { timeout: 120000 });
      if (!res.ok) { const e = new Error('device-' + res.status); e.code = 'device-' + res.status; throw e; }
      m = CloudStore.setMeta({ seq });
      step('upload', { done: Math.min(i + CloudSync.BATCH, list.length), total: list.length });
      if (!list.length) break;
    }
    step('verify');
    const server = await CloudAPI.rpc('cloud_manifest', { p_token: m.token });
    const local = CloudDocs.manifest(rows);
    if (!CloudDocs.sameManifest(local, server)) {
      const diff = CloudDocs.manifestDiff(local, server);
      try { await CloudAPI.rpc('cloud_logout', { p_token: m.token }); } catch (_) {}
      CloudStore.clearMeta();
      return { ok: false, diff };
    }
    const hashes = {}; rows.forEach((r, k) => { hashes[k] = r.h; });
    await CloudStore.set('hashes', hashes);
    await CloudStore.set('marks', marks);
    CloudStore.setMeta({ verified: true, lastOkAt: new Date().toISOString(), firstSyncAt: new Date().toISOString(), docs: list.length });
    await CloudSync.pushPeople(true);
    Core.log('ربط بالسيرفر', `حساب «${(CloudStore.meta().account || {}).name || ''}» — اترفع ${list.length} مستند والأرقام اتطابقت`);
    Core.save();
    CloudSync.start();
    step('done', { docs: list.length });
    CloudSync._emit();
    return { ok: true, docs: list.length };
  },

  /* كمبيوتر بدل القديم: بياناته لازم تطابق السيرفر */
  _verifyExisting: async (onStep) => {
    const step = (k, extra) => { try { onStep && onStep(k, extra); } catch (_) {} };
    step('verify');
    const m = CloudStore.meta();
    const S = Core.get();
    const rows = CloudDocs.rows(S);
    const local = CloudDocs.manifest(rows);
    const r = await CloudAPI.rpc('cloud_pc_verify', { p_token: m.token, p_manifest: local });
    if (!r.ok) {
      CloudStore.clearMeta();
      return { ok: false, diff: CloudDocs.manifestDiff(local, r.server || {}), replaced: true };
    }
    const hashes = {}; rows.forEach((x, k) => { hashes[k] = x.h; });
    const marks = {};
    CloudEvents.fromDocs(S, [...rows.values()], {}, marks);
    CloudEvents.fromAudit(S, marks);
    await CloudStore.set('hashes', hashes);
    await CloudStore.set('marks', marks);
    CloudStore.setMeta({ verified: true, status: 'active', main: true, seq: 0, lastOkAt: new Date().toISOString(), firstSyncAt: new Date().toISOString() });
    await CloudSync.pushPeople(true);
    Core.log('ربط بالسيرفر', 'الجهاز ده بقى الكمبيوتر الرئيسى للمعرض (بياناته طابقت السيرفر)');
    Core.save();
    CloudSync.start();
    step('done', {});
    CloudSync._emit();
    return { ok: true };
  },

  _doc: (r) => ({ c: r.c, i: r.i, o: r.o, h: r.h, d: r.x ? null : JSON.parse(r.json), x: !!r.x }),
  _meta: () => {
    const S = Core.get(), m = CloudStore.meta();
    const top = (S.auditLog || [])[0];
    let version = '';
    try { version = (typeof WhatsNew !== 'undefined' && WhatsNew.latest) ? WhatsNew.latest() : ''; } catch (_) {}
    return { version, lastOp: top ? (top.action + (top.details ? ': ' + String(top.details).slice(0, 80) : '')) : '',
      opsOffline: m.lastOkAt ? CloudEvents.countSince(S, m.lastOkAt) : 0 };
  },
  _summary: (withFp) => {
    const out = { at: new Date().toISOString() };
    try { out.today = CloudDocs.today(); } catch (e) { out.todayError = String(e && e.message || e); }
    if (withFp) { try { out.fp = CloudDocs.fingerprint(); } catch (e) { out.fpError = String(e && e.message || e); } CloudSync._lastFp = Date.now(); }
    return out;
  },

  /* ---- الرفع كل شوية ---- */
  syncNow: async () => {
    const m0 = CloudStore.meta();
    if (!m0.token || !m0.verified || CloudSync._busy) return { skipped: true };
    if (m0.status === 'revoked') return { skipped: true };
    CloudSync._busy = true;
    try {
      if (m0.status === 'paused') return await CloudSync.ping();
      await CloudSync.pushPeople();
      const S = Core.get();
      const prev = (await CloudStore.get('hashes')) || {};
      const marks = (await CloudStore.get('marks')) || {};
      const rows = CloudDocs.rows(S);
      const changed = [];
      rows.forEach((r, k) => { if (prev[k] !== r.h) changed.push(r); });
      Object.keys(prev).forEach(k => { if (!rows.has(k)) { const [c, i] = k.split('\u0001'); changed.push({ c, i, o: 0, h: 'x', x: true, json: 'null' }); } });
      const events = CloudEvents.fromDocs(S, changed.filter(r => !r.x), prev, marks).concat(CloudEvents.fromAudit(S, marks));
      // فحص الخزنة (CashLedger.audit) ← حدث لما يظهر فرق جديد
      try {
        if (typeof CashLedger !== 'undefined' && CashLedger.audit) {
          const a = CashLedger.audit(); const sig = a.map(x => x.methodId + ':' + x.diff).join(',');
          if (a.length && sig !== marks.cashSig) events.push({ u: 'cash:' + CloudDocs.hash(sig), k: 'cash-diff', g: 'money', b: 'فرق فى الخزنة: ' + a.map(x => `${x.label} ${CloudEvents.cur(x.diff)}`).join(' • ') });
          marks.cashSig = sig;
        }
      } catch (_) {}
      const fpDue = Date.now() - CloudSync._lastFp > 5 * 60000;
      if (!changed.length && !events.length && !fpDue && !CloudSync._dirty) return await CloudSync.ping();

      let m = m0, res = null;
      const total = Math.max(1, Math.ceil(changed.length / CloudSync.BATCH));
      for (let b = 0; b < total; b++) {
        const part = changed.slice(b * CloudSync.BATCH, (b + 1) * CloudSync.BATCH);
        const seq = (m.seq || 0) + 1;
        res = await CloudAPI.rpc('cloud_push', { p_token: m.token, p_seq: seq, p_docs: part.map(CloudSync._doc),
          p_events: b === 0 ? events : [], p_summary: b === total - 1 ? CloudSync._summary(fpDue) : null, p_meta: CloudSync._meta() }, { timeout: 120000 });
        if (!res.ok) { CloudSync._setStatus(res.status); return res; }
        part.forEach(r => { const k = r.c + '\u0001' + r.i; if (r.x) delete prev[k]; else prev[k] = r.h; });
        await CloudStore.set('hashes', prev);
        m = CloudStore.setMeta({ seq, lastOkAt: new Date().toISOString(), status: 'active', lastPushAt: new Date().toISOString(), pending: Math.max(0, changed.length - (b + 1) * CloudSync.BATCH) });
      }
      await CloudStore.set('marks', marks);
      if (res && res.rules) CloudStore.setMeta({ rules: res.rules });
      CloudSync._dirty = false;
      CloudSync._emit();
      return res;
    } catch (e) {
      CloudSync._onError(e);
      return { ok: false, error: e.code || e.message };
    } finally { CloudSync._busy = false; }
  },

  /* 🚪 V20.2.1: رفع فورى قبل قفل البرنامج — آخر التعديلات توصل الموبايل حالاً
     بدل ما تستنى لحد الفتحة الجاية. أقصى وقت maxMs (لو النت فاصل مانعلّقش القفل). */
  flushBeforeExit: async (maxMs) => {
    if (!CloudSync.linked()) return { skipped: true };
    const until = Date.now() + (maxMs || 8000);
    if (CloudSync._soon) { clearTimeout(CloudSync._soon); CloudSync._soon = null; }
    CloudSync._dirty = true;
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const run = async () => {
      while (CloudSync._busy && Date.now() < until) await sleep(150);   // رفع شغال ← نستناه ونرفع بعده
      return CloudSync.syncNow();
    };
    const timeout = new Promise(r => setTimeout(() => r({ ok: false, error: 'timeout' }), Math.max(500, until - Date.now())));
    try { return await Promise.race([run(), timeout]); } catch (e) { return { ok: false, error: e.message }; }
  },

  /* 👥 V20.1: أسامى الموظفين وبصمات أرقامهم ← السيرفر (عشان الموبايل يفتح باسم كل شخص)
     الكمبيوتر الرئيسى بس، وبيتبعت لما حاجة تتغيّر (اسم، دور، رقم سرى، إيقاف) */
  peopleList: () => {
    if (typeof Auth === 'undefined' || !Auth.users) return [];
    return Auth.users().filter(u => u && u.id && u.pinHash && u.salt).map(u => ({
      id: u.id, name: u.name || '', role: u.role || 'custom', active: u.active !== false,
      perms: u.role === 'admin' ? {} : (u.perms || {}), salt: u.salt, pinHash: u.pinHash }));
  },
  pushPeople: async (force) => {
    const m = CloudStore.meta();
    if (!m.token || !m.verified || !m.main) return { skipped: true };
    try {
      const list = CloudSync.peopleList();
      const sig = CloudDocs.hash(JSON.stringify(list));
      if (!force && sig === m.peopleSig) return { skipped: true };
      const r = await CloudAPI.rpc('cloud_people_set', { p_token: m.token, p_people: list });
      if (r && r.ok) CloudStore.setMeta({ peopleSig: sig, peopleAt: new Date().toISOString() });
      return r;
    } catch (e) { return { ok: false, error: e.code || e.message }; }
  },

  ping: async () => {
    const m = CloudStore.meta();
    if (!m.token || !m.verified) return null;
    try {
      const r = await CloudAPI.rpc('cloud_ping', { p_token: m.token, p_meta: CloudSync._meta() });
      const patch = { status: r.status, main: !!r.main, rules: r.rules || m.rules, account: r.account || m.account };
      if (r.status === 'active') patch.lastOkAt = new Date().toISOString();
      CloudStore.setMeta(patch);
      CloudSync._setStatus(r.status, true);
      CloudSync._emit();
      return r;
    } catch (e) { CloudSync._onError(e); return null; }
  },

  _onError: (e) => {
    const code = e && (e.code || e.message);
    if (code === 'bad-token' || code === 'device-revoked') CloudSync._setStatus('revoked');
    else if (code === 'device-paused') CloudSync._setStatus('paused');
    CloudStore.setMeta({ lastError: code, lastErrorAt: new Date().toISOString() });
    CloudSync._emit();
  },

  _setStatus: (st, quiet) => {
    const m = CloudStore.meta();
    if (!st || m.status === st) { if (!quiet) CloudSync._emit(); return; }
    CloudStore.setMeta({ status: st, statusAt: new Date().toISOString() });
    try { Core.log('حالة الجهاز على السيرفر', st === 'paused' ? 'صاحب المعرض وقّف الجهاز ده مؤقتاً' : st === 'revoked' ? 'الجهاز ده اتفصل من حساب المعرض' : 'الجهاز رجع شغال'); Core.save(); } catch (_) {}
    CloudSync._emit();
    if (typeof CloudGuard !== 'undefined') CloudGuard.check();
  },

  /* فك الربط من الجهاز ده (بكود المدير) */
  unlink: async (silent) => {
    const m = CloudStore.meta();
    if (m.token) { try { await CloudAPI.rpc('cloud_logout', { p_token: m.token }, { timeout: 8000 }); } catch (_) {} }
    CloudStore.clearMeta();
    await CloudStore.wipe();
    CloudSync.stop();
    if (!silent) { Core.log('ربط بالسيرفر', 'اتفك ربط الجهاز ده بحساب المعرض'); Core.save(); }
    CloudSync._emit();
    if (typeof CloudGuard !== 'undefined') CloudGuard.check();
  },

  pairCode: async () => CloudAPI.rpc('cloud_pair_create', { p_token: CloudStore.meta().token }),
  devices: async () => CloudAPI.rpc('cloud_devices_list', { p_token: CloudStore.meta().token }),

  start: () => {
    if (CloudSync._timer || typeof setInterval === 'undefined') return;
    if (!CloudSync._hooked && Core.onSave) {
      CloudSync._hooked = true;
      Core.onSave(() => {
        CloudSync._dirty = true;
        if (CloudSync._soon) clearTimeout(CloudSync._soon);
        CloudSync._soon = setTimeout(() => { CloudSync._soon = null; CloudSync.syncNow(); }, 4000);
      });
    }
    CloudSync._timer = setInterval(() => { if (CloudSync._dirty || Date.now() - CloudSync._lastFp > 5 * 60000) CloudSync.syncNow(); }, CloudSync.SYNC_EVERY_MS);
    CloudSync._pingTimer = setInterval(() => { if (!CloudSync._busy) { if (CloudSync._dirty) CloudSync.syncNow(); else CloudSync.ping(); } }, CloudSync.PING_EVERY_MS);
    setTimeout(() => CloudSync.syncNow(), 3000);
    if (typeof CloudRequests !== 'undefined') CloudRequests.start();
  },
  stop: () => {
    if (CloudSync._timer) clearInterval(CloudSync._timer);
    if (CloudSync._pingTimer) clearInterval(CloudSync._pingTimer);
    CloudSync._timer = CloudSync._pingTimer = null;
    if (typeof CloudRequests !== 'undefined') CloudRequests.stop();
  },
  init: () => {
    if (typeof window !== 'undefined' && window.__CLOUD_NO_AUTOSTART) return;
    if (CloudSync.linked()) CloudSync.start();
    if (typeof CloudGuard !== 'undefined') CloudGuard.start();
  }
};

/* ---------- 5) قواعد الشغل والنت فاصل (صورة 8) ---------- */
/* ============================================================
   🧾 V20.2 — CloudRequests: «طلب فاتورة» من موبايل المدير
   ============================================================
   الكمبيوتر الرئيسى بس بيسحب الطلبات المستنية كل 15 ثانية ويسجّلها
   بنفس كود البيع (SalesModule.commitSale) — مفيش حسبة تانية.
   • الكاش اللى المدير بيقبضه برا ← طريقة دفع «💼 مع صاحب المعرض»
     (مش الخزنة؛ يتحوّل للخزنة لما يسلّمه).
   • المخزن لو مش كفاية: الفاتورة بتتسجّل والمخزن يبقى سالب + تنبيه
     (قرار المزامنة: «البيعتين يتقبلوا، المخزن سالب + إشعار»).
   • كل طلب بيتسجّل مرة واحدة حتى لو اتسحب مرتين (S.settings._cloudReqApplied).
   ============================================================ */
const CloudRequests = {
  EVERY_MS: 5000,   // 📲 V20.4: كان 15 ثانية — البيع من التابلت لازم يتسجّل بسرعة
  OWNER: { id: 'owner', name: 'مع صاحب المعرض', icon: '💼', color: '#9a3412', type: 'custom', active: true, system: true },
  _t: null, _busy: false,
  ensureOwnerMethod: () => {
    const S = Core.get();
    S.settings.paymentMethods = S.settings.paymentMethods || (typeof PayMethods !== 'undefined' && PayMethods._defaults ? PayMethods._defaults() : []);
    if (!S.settings.paymentMethods.some(m => m.id === 'owner')) { S.settings.paymentMethods.push({ ...CloudRequests.OWNER }); return true; }
    return false;
  },
  start: () => {
    if (CloudRequests._t || typeof setInterval === 'undefined') return;
    CloudRequests._t = setInterval(() => CloudRequests.tick(), CloudRequests.EVERY_MS);
    setTimeout(() => CloudRequests.tick(), 5000);
  },
  stop: () => { if (CloudRequests._t) clearInterval(CloudRequests._t); CloudRequests._t = null; },
  tick: async () => {
    const m = CloudStore.meta();
    if (CloudRequests._busy || !m.token || !m.verified || !m.main || m.status === 'paused') return { skipped: true };
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { skipped: true };
    CloudRequests._busy = true;
    const done = [];
    try {
      const list = await CloudAPI.rpc('cloud_requests_pending', { p_token: m.token });
      for (const r of (list || [])) {
        const res = await CloudRequests.apply(r);   // 📲 V20.4: «call» بيرجّع Promise
        try { await CloudAPI.rpc('cloud_request_done', { p_token: m.token, p_id: r.id, p_status: res.ok ? 'done' : 'failed', p_result: res }); } catch (_) {}
        done.push(res);
      }
    } catch (e) { return { ok: false, error: e.code || e.message }; }
    finally { CloudRequests._busy = false; }
    return { ok: true, done };
  },
  /* تسجيل طلب واحد — بيرجّع { ok, invId, total, short[] } أو { ok:false, msg } */
  apply: (r) => {
    const S = Core.get();
    S.settings._cloudReqApplied = S.settings._cloudReqApplied || {};
    const prev = S.settings._cloudReqApplied[r.id];
    if (prev) return typeof prev === 'string' ? { ok: true, ref: prev, again: true } : { ok: true, invId: prev, again: true };
    if (r.kind === 'collect' || r.kind === 'expense') return CloudRequests.applyMoney(r);
    if (r.kind === 'return') return CloudRequests.applyReturn(r);
    if (r.kind === 'call') return CloudRequests.applyCall(r);   // 📲 V20.4: باقى حركات التابلت (RemoteActions)
    if (r.kind !== 'sale') return { ok: false, msg: 'نوع طلب مش معروف' };
    const p = r.payload || {};
    const custId = parseInt(p.custId) || 0;
    if (custId > 0) {
      const c = S.customers.find(x => x.id === custId);
      if (!c) return { ok: false, msg: 'العميل مش موجود فى البرنامج' };
      if (c.type === Core.SUPPLIER_TYPE) return { ok: false, msg: 'ده مورد مش عميل' };
    }
    const cart = [];
    for (const it of (p.items || [])) {
      if (it.bundleId) {   // 🎁 V20.6: باكج من التابلت ← نفس دالة شاشة البيع (الأصناف والتكلفة من هنا)
        const b = Bundles.get(it.bundleId), n = parseInt(it.qty) || 0, bp = Math.round((parseFloat(it.price) || 0) * 100) / 100;
        if (!b) return { ok: false, msg: 'الباكج مش موجود على الكمبيوتر' };
        if (n <= 0 || n !== parseFloat(it.qty) || bp < 0) return { ok: false, msg: `عدد أو سعر غلط فى «${b.name}»` };
        const sig = (a) => a.map(x => x.join('|')).sort().join(',');
        if (Array.isArray(it.parts) && sig(it.parts) !== sig(Bundles.parts(b).map(x => [x.id, x.unitKey, x.per]))) return { ok: false, msg: `أصناف «${b.name}» اتغيّرت على الكمبيوتر — ضيفه للفاتورة تانى` };
        if (Bundles.parts(b).some(x => !x.it)) return { ok: false, msg: `فيه صنف اتمسح من «${b.name}»` };
        cart.push(...Bundles.build(b, n, bp));
        continue;
      }
      const db = S.inventory.find(i => i.id === it.id);
      const qty = Math.round((parseFloat(it.qty) || 0) * 1000) / 1000;
      const price = Math.round((parseFloat(it.price) || 0) * 100) / 100;
      if (!db) return { ok: false, msg: `صنف مش موجود (#${it.id})` };
      if (qty <= 0 || price < 0) return { ok: false, msg: `كمية أو سعر غلط فى «${db.name}»` };
      // 📲 V20.4: التابلت بيبعت الوحدة (كرتونة، علبة…) — التكلفة والمعامل من الصنف هنا مش من الطلب
      let u = null;
      if (it.unitKey && it.unitKey !== 'base' && typeof Units !== 'undefined') {
        u = Units.list(db).find(x => x.key === it.unitKey);
        if (!u) return { ok: false, msg: `الوحدة «${it.unit || it.unitKey}» مش موجودة فى «${db.name}»` };
      }
      cart.push(u ? { id: db.id, name: db.name, qty, sellPrice: price, buyPrice: Units.costOf(db, u), unit: u.name, unitKey: u.key, factor: u.factor || 1 }
        : { id: db.id, name: db.name, qty, sellPrice: price, buyPrice: db.buyPrice || 0, unit: db.unit || '', unitKey: 'base', factor: 1 });
    }
    if (!cart.length) return { ok: false, msg: 'الفاتورة فاضية' };
    if (CloudRequests.ensureOwnerMethod()) Core.save();
    const active = (id) => (S.settings.paymentMethods || []).some(x => x.id === id && x.active !== false);
    let paid = Math.max(0, Math.round((parseFloat(p.paid) || 0) * 100) / 100);
    let payLines;
    if (Array.isArray(p.payLines) && p.payLines.length) {
      // 📲 V20.4: التابلت بيبعت طرق الدفع زى شاشة البيع بالظبط (طريقة أو تقسيم)
      payLines = [];
      for (const l of p.payLines) {
        const amount = Math.round((parseFloat(l && l.amount) || 0) * 100) / 100;
        if (amount <= 0) continue;
        if (!active(l.methodId)) return { ok: false, msg: 'طريقة الدفع مش موجودة' };
        payLines.push({ methodId: l.methodId, amount });
      }
      paid = Math.round(payLines.reduce((a, l) => a + l.amount, 0) * 100) / 100;
    } else {
      const methodId = p.methodId || 'owner';
      if (paid > 0 && !active(methodId)) return { ok: false, msg: 'طريقة الدفع مش موجودة' };
      payLines = paid > 0 ? [{ methodId, amount: paid }] : [];
    }
    const tablet = p.from === 'tablet';
    const res = SalesModule.commitSale({ custId, cart, paid, payLines,
      dueDate: p.dueDate || '', by: `${r.person || 'صاحب المعرض'} (${tablet ? '📲 تابلت' : '📱 موبايل'})`, source: tablet ? 'tablet' : 'mobile', note: p.note || '', allowShort: true });
    if (!res.ok) return { ok: false, msg: String(res.msg || '').replace(/^[⛔⚠️❌]\s*/, '') };
    S.settings._cloudReqApplied[r.id] = res.invId;
    const keys = Object.keys(S.settings._cloudReqApplied);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete S.settings._cloudReqApplied[k]);
    const inv = S.invoices.find(v => v.id === res.invId);
    if (res.short && res.short.length) Core.log('📦 مخزن بالسالب', `فاتورة #${res.invId} من ${tablet ? 'التابلت' : 'الموبايل'}: ${res.short.join(' • ')}`);
    Core.save();
    try { if (typeof UI !== 'undefined' && UI.toast) UI.toast(`${tablet ? '📲' : '📱'} فاتورة #${res.invId} اتسجّلت من ${tablet ? 'تابلت' : 'موبايل'} ${r.person || 'صاحب المعرض'}${res.short && res.short.length ? ' — ⚠️ المخزن بقى بالسالب' : ''}`, res.short && res.short.length ? 'warning' : 'success'); } catch (_) {}
    try { if (typeof WaEvents !== 'undefined' && inv) setTimeout(() => WaEvents.fire('saleInvoice', { invoice: inv }), 400); } catch (_) {}
    try { if (typeof App !== 'undefined' && App.refreshSoft) App.refreshSoft(); } catch (_) {}
    return { ok: true, invId: res.invId, total: inv ? inv.total : null, short: res.short || [] };
  },
  /* ↩️ V20.4 — مرتجع من التابلت ← SalesModule.commitReturn (نفس دالة شاشة المرتجع)
     الاسم والتكلفة من الفاتورة أو الصنف هنا — مش من الطلب */
  /* 📲 V20.4: «نفس الزرار» — الكمبيوتر بيعيد الحركة بنفس الدالة ونفس اللى اتكتب على التابلت
     (RemoteActions.replay بيشغّل بس الحركات اللى فى قايمته، ويا تتسجّل كاملة يا لأ) */
  applyCall: async (r) => {
    if (typeof RemoteActions === 'undefined') return { ok: false, msg: 'نسخة الكمبيوتر قديمة — حدّث البرنامج' };
    const p = r.payload || {};
    const tablet = p.from !== 'mobile';
    return RemoteActions.replay(p, {
      by: `${r.person || 'صاحب المعرض'} (${tablet ? '📲 تابلت' : '📱 موبايل'})`,
      mark: (entry) => {
        const S = Core.get();
        S.settings._cloudReqApplied = S.settings._cloudReqApplied || {};
        S.settings._cloudReqApplied[r.id] = 'call:' + entry.key;
        const keys = Object.keys(S.settings._cloudReqApplied);
        if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete S.settings._cloudReqApplied[k]);
      }
    });
  },
  applyReturn: (r) => {
    const S = Core.get();
    const p = r.payload || {};
    if (typeof SalesModule === 'undefined' || !SalesModule.commitReturn) return { ok: false, msg: 'المرتجع مش متاح على الكمبيوتر ده' };
    const invId = parseInt(p.invoiceId) || null;
    const inv = invId ? S.invoices.find(v => v.id === invId) : null;
    if (invId && !inv) return { ok: false, msg: `الفاتورة #${invId} مش موجودة` };
    const items = [];
    for (const it of (p.items || [])) {
      const id = parseInt(it.id);
      const qty = Math.round((parseFloat(it.qty) || 0) * 1000) / 1000;
      const price = Math.round((parseFloat(it.returnPrice) || 0) * 100) / 100;
      const factor = parseFloat(it.factor) || 1;
      const db = S.inventory.find(i => i.id === id);
      const fromInv = parseInt(it.fromInv) || null;
      if (qty <= 0 || price < 0) return { ok: false, msg: 'كمية أو سعر غلط فى المرتجع' };
      if (fromInv) {
        const src = S.invoices.find(v => v.id === fromInv), L = src ? InvoiceBook.lines(src) : [];   // V20.6: الفاتورة الحالية، وكل سطر برقمه
        if (it.bundleKey && src) { items.push({ bundleKey: String(it.bundleKey), qty, returnPrice: price, _fromInv: fromInv }); continue; }
        const ln = parseInt(it.ln) || 0;
        const line = ln ? L.find(x => x.ln === ln && x.id === id) : L.find(x => x.id === id && (x.factor || 1) === factor);
        if (!line) return { ok: false, msg: `الصنف (#${id}) مش موجود فى الفاتورة #${fromInv}` };
        items.push({ id, name: line.name, qty, returnPrice: price, sellPrice: line.sellPrice, buyPrice: line.buyPrice || 0, unit: line.unit || '', factor, _fromInv: fromInv, ...(ln ? { ln } : {}) });
      } else {
        if (!db) return { ok: false, msg: `صنف مش موجود (#${id})` };
        items.push({ id, name: db.name, qty, returnPrice: price, sellPrice: db.sellPrice || price, buyPrice: db.buyPrice || 0, unit: '', factor: 1 });
      }
    }
    if (!items.length) return { ok: false, msg: 'المرتجع فاضى' };
    const tablet = p.from === 'tablet';
    const res = SalesModule.commitReturn({ custId: parseInt(p.custId) || (inv ? inv.customerId : 0) || 0, invoiceId: invId, items,
      mode: p.mode, refundMethod: p.refundMethod || 'cash', restock: p.restock !== false, reason: p.reason || '',
      priceApproved: true,   // الطلبات من المدير بس (السيرفر بيتأكد) — زى كود المدير على الشاشة
      by: `${r.person || 'صاحب المعرض'} (${tablet ? '📲 تابلت' : '📱 موبايل'})`, source: tablet ? 'tablet' : 'mobile' });
    if (!res.ok) return { ok: false, msg: String(res.msg || '').replace(/^[⛔⚠️❌]\s*/, '') };
    S.settings._cloudReqApplied = S.settings._cloudReqApplied || {};
    S.settings._cloudReqApplied[r.id] = 'return:' + res.retId;
    Core.save();
    try { if (typeof UI !== 'undefined' && UI.toast) UI.toast(`📲 مرتجع #${res.retId} (${UI.cur(res.total)}) اتسجّل من تابلت ${r.person || 'صاحب المعرض'}`, 'success'); } catch (_) {}
    try { if (typeof App !== 'undefined' && App.refreshSoft) App.refreshSoft(); } catch (_) {}
    return { ok: true, ref: 'return:' + res.retId, retId: res.retId, total: res.total };
  },
  /* 📲 V20.4 — تحصيل من عميل أو مصروف من التابلت ← نفس دوال الشاشة (commitCollect • commitExpense) */
  applyMoney: (r) => {
    const S = Core.get();
    const p = r.payload || {};
    const who = `${r.person || 'صاحب المعرض'} (${p.from === 'tablet' ? '📲 تابلت' : '📱 موبايل'})`;
    const src = p.from === 'tablet' ? 'tablet' : 'mobile';
    const clean = (m) => String(m || '').replace(/^[⛔⚠️❌]\s*/, '');
    let res, ref, toast;
    if (r.kind === 'collect') {
      if (typeof CRMModule === 'undefined' || !CRMModule.commitCollect) return { ok: false, msg: 'التحصيل مش متاح على الكمبيوتر ده' };
      res = CRMModule.commitCollect({ custId: p.custId, amount: p.amount, method: p.method || 'cash', note: p.note || '', by: who, source: src });
      if (!res.ok) return { ok: false, msg: clean(res.msg) };
      ref = 'collect:' + (res.moveId || Date.now());
      toast = `📲 تحصيل ${UI.cur(res.amount)} من ${res.name} — من ${r.person || 'صاحب المعرض'}`;
      try { const c = S.customers.find(x => x.id === parseInt(p.custId)); if (c && c.phone) setTimeout(() => CRMModule.waReceipt(c.id, res.amount, res.method), 400); } catch (_) {}
    } else {
      if (typeof ExpensesModule === 'undefined' || !ExpensesModule.commitExpense) return { ok: false, msg: 'المصروفات مش متاحة على الكمبيوتر ده' };
      res = ExpensesModule.commitExpense({ bucket: p.bucket, reason: p.reason || '', amount: p.amount, method: p.method || 'cash', payee: p.payee || '', by: who, source: src });
      if (!res.ok) return { ok: false, msg: clean(res.msg) };
      ref = 'expense:' + res.id;
      toast = `📲 مصروف ${UI.cur(res.amount)} (${res.bucket}) — من ${r.person || 'صاحب المعرض'}`;
    }
    S.settings._cloudReqApplied = S.settings._cloudReqApplied || {};
    S.settings._cloudReqApplied[r.id] = ref;
    const keys = Object.keys(S.settings._cloudReqApplied);
    if (keys.length > 300) keys.slice(0, keys.length - 300).forEach(k => delete S.settings._cloudReqApplied[k]);
    Core.save();
    try { if (typeof UI !== 'undefined' && UI.toast) UI.toast(toast, 'success'); } catch (_) {}
    try { if (typeof App !== 'undefined' && App.refreshSoft) App.refreshSoft(); } catch (_) {}
    return r.kind === 'collect' ? { ok: true, ref, amount: res.amount, after: res.after, name: res.name } : { ok: true, ref, amount: res.amount, expId: res.id };
  }
};
if (typeof window !== "undefined") window.CloudRequests = CloudRequests;

const CloudGuard = {
  ONLINE_GRACE_MIN: 3,     // لو آخر رفع ناجح من أقل من 3 دقايق ← متصل
  rules: () => Object.assign(CloudCatalog.defaultRules(), CloudStore.meta().rules || {}),
  /* كام دقيقة الجهاز فاصل (0 = متصل أو مش متربط) */
  offlineMin: () => {
    const m = CloudStore.meta();
    if (!m.token || !m.verified) return 0;
    if (m.status === 'paused') return m.lastOkAt ? Math.max(CloudGuard.ONLINE_GRACE_MIN, (Date.now() - new Date(m.lastOkAt).getTime()) / 60000) : 9999;
    if (!m.lastOkAt) return 0;
    const min = (Date.now() - new Date(m.lastOkAt).getTime()) / 60000;
    return min > CloudGuard.ONLINE_GRACE_MIN ? min : 0;
  },
  isOffline: () => CloudGuard.offlineMin() > 0,
  maxMin: () => CloudCatalog.maxMinFor(CloudStore.meta().rules, CloudStore.meta().deviceId),

  /* الحالة: ok • offline (فاصل وجوه المدة) • locked (عدّى الحد) • paused • revoked */
  state: () => {
    const m = CloudStore.meta();
    if (!m.token || !m.verified) return 'none';
    if (m.status === 'revoked') return 'revoked';
    const off = CloudGuard.offlineMin(), max = CloudGuard.maxMin();
    if (off > 0 && max > 0 && off > max && Date.now() > (m.unlockUntil || 0)) return 'locked';
    if (m.status === 'paused') return 'paused';
    return off > 0 ? 'offline' : 'ok';
  },

  /* عملية حساسة والنت فاصل ← كود المدير (لو القاعدة مفعّلة)
     op: returns • cancel • invoiceEdit • discount • priceChange • expense */
  need: async (op, reason, info) => {
    if (!CloudGuard.isOffline()) return true;
    const nc = CloudGuard.rules().needCode || {};
    let req = false;
    if (op === 'discount') req = !!(nc.discount && nc.discount.on) && (info && info.pct || 0) > (nc.discount.pct || 0);
    else if (op === 'expense') req = !!(nc.expense && nc.expense.on) && (info && info.amount || 0) > (nc.expense.amount || 0);
    else req = !!nc[op];
    if (!req) return true;
    if (typeof Auth === 'undefined' || !Auth.gate) return true;
    return Auth.gate(`${reason} — والنت فاصل (من ${CloudCatalog.durText(CloudGuard.offlineMin())})`);
  },

  /* فك القفل بكود المدير ← مدة كمان بنفس الحد */
  unlock: (pin) => {
    const r = Auth.checkAdmin(pin, 'فتح البرنامج بعد فصل طويل عن السيرفر');
    if (r.locked) return { locked: r.locked };
    if (!r.admin) return { ok: false };
    const max = CloudGuard.maxMin();
    CloudStore.setMeta({ unlockUntil: Date.now() + Math.max(60, max) * 60000 });
    Core.log('فتح بعد فصل', `${r.admin.name} فتح البرنامج بكوده — الجهاز فاصل من ${CloudCatalog.durText(CloudGuard.offlineMin())}`);
    Core.save();
    CloudGuard.check();
    return { ok: true };
  },

  check: () => {
    if (typeof CloudUI === 'undefined' || typeof document === 'undefined') return;
    try { CloudUI.applyGuard(CloudGuard.state()); } catch (_) {}
  },
  start: () => {
    CloudGuard.check();
    if (typeof setInterval !== 'undefined' && !CloudGuard._t) CloudGuard._t = setInterval(CloudGuard.check, 30000);
  }
};

if (typeof window !== 'undefined') Object.assign(window, { CloudAPI, CloudStore, CloudEvents, CloudSync, CloudGuard });
