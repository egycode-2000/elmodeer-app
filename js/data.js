/* ============================================================
   data.js — بيانات المعرض على الموبايل
   ============================================================
   • بينزّل المستندات من السيرفر (الجديد بس كل مرة) ويحفظها على الموبايل
     (IndexedDB) ← التطبيق بيفتح على آخر بيانات حتى من غير نت.
   • بيبنى منها نفس بيانات البرنامج ويحمّلها فى محرّك الحسابات
     (Core.setState) ← كل الأرقام من نفس دوال البرنامج.
   ============================================================ */
'use strict';
const Data = {
  docs: new Map(),     // "c|i" ← المستند
  maxSeq: 0,
  events: [], lastEventId: 0,
  home: null, devices: [], config: null,
  online: true, loadedAt: null, fpCheck: null,
  listeners: [],
  onChange: (fn) => Data.listeners.push(fn),
  emit: (what) => Data.listeners.forEach(fn => { try { fn(what); } catch (e) { console.warn(e); } }),

  /* ---------- الحفظ على الموبايل ---------- */
  _db: null,
  db: () => new Promise((resolve) => {
    if (Data._db) return resolve(Data._db);
    try {
      const rq = indexedDB.open('mdr-cache', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => { Data._db = rq.result; resolve(rq.result); };
      rq.onerror = () => resolve(null);
    } catch (_) { resolve(null); }
  }),
  get: async (k) => { const db = await Data.db(); if (!db) return null; return new Promise(r => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => r(q.result); q.onerror = () => r(null); }); },
  set: async (k, v) => { const db = await Data.db(); if (!db) return; return new Promise(r => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => r(true); tx.onerror = () => r(false); }); },
  wipe: async () => { Data.docs = new Map(); Data.maxSeq = 0; Data.events = []; await Data.set('cache', null); },

  loadCache: async () => {
    const c = await Data.get('cache');
    const s = Api.session();
    if (!c || !s || c.account !== (s.account || {}).id) return false;
    Data.docs = new Map(c.docs.map(d => [d.c + '|' + d.i, d]));
    Data.maxSeq = c.maxSeq || 0;
    Data.events = c.events || [];
    Data.home = c.home || null;
    Data.loadedAt = c.at;
    Data.rebuild();
    return true;
  },
  saveCache: async () => {
    const s = Api.session(); if (!s) return;
    await Data.set('cache', { account: (s.account || {}).id, docs: [...Data.docs.values()], maxSeq: Data.maxSeq,
      events: Data.events.slice(0, 200), home: Data.home, at: new Date().toISOString() });
  },

  /* ---------- البيانات ← محرّك الحسابات ---------- */
  rebuild: () => {
    // 📲 V20.4: نسخة جديدة من المستندات كل مرة — عشان أى تعديل فى الذاكرة (تجربة حركة على التابلت)
    // مايلمسش المستندات اللى نازلة من السيرفر (كان التعديل بيفضل فيها ويرجع مع أى إعادة بناء)
    Core.setState(CloudDocs.rebuild(JSON.parse(JSON.stringify([...Data.docs.values()]))), { readOnly: true });
  },

  /* ---------- التنزيل ---------- */
  _busy: false,
  refresh: async (opts) => {
    if (Data._busy || !Api.token()) return;
    Data._busy = true;
    try {
      const home = await Api.call('cloud_home');
      Data.online = true;
      Data.home = home;
      let changed = false;
      if (home.maxSeq > Data.maxSeq || (opts && opts.full)) {
        let more = true, since = (opts && opts.full) ? 0 : Data.maxSeq;
        if (opts && opts.full) Data.docs = new Map();
        while (more) {
          const r = await Api.call('cloud_pull', { p_since: since, p_limit: 3000 }, 60000);
          r.docs.forEach(d => Data.docs.set(d.c + '|' + d.i, d));
          since = r.max; more = r.more;
          Data.emit('progress');
        }
        Data.maxSeq = since;
        Data.rebuild();
        changed = true;
      }
      if (!Data.events.length || home.lastEvent > (Data.events[0] || {}).id) {
        Data.events = await Api.call('cloud_events_list', { p_before: null, p_limit: 100, p_cat: null });
        changed = true;
      }
      if (!opts || !opts.light || !Data.devices.length) Data.devices = await Api.call('cloud_devices_list');
      Data.checkNumbers();
      Data.loadedAt = new Date().toISOString();
      if (changed) Data.saveCache();
      Data.emit('data');
    } catch (e) {
      if (e.code === 'net') { Data.online = false; Data.emit('offline'); }
      else throw e;
    } finally { Data._busy = false; }
  },

  moreEvents: async (cat) => {
    const last = Data.events[Data.events.length - 1];
    const more = await Api.call('cloud_events_list', { p_before: last ? last.id : null, p_limit: 100, p_cat: cat || null });
    Data.events = Data.events.concat(more);
    return more.length;
  },

  /* ---------- المطابقة: أرقامنا = أرقام البرنامج؟ (البند 9) ---------- */
  checkNumbers: () => {
    const fp = Data.home && Data.home.summary && Data.home.summary.fp;
    if (!fp) return;
    try {
      const diff = CloudDocs.fingerprintDiff(fp, CloudDocs.fingerprint());
      const prev = Data.fpCheck;
      const at = Data.home.summary.at;
      // فرق فى نفس الملخص مرتين ورا بعض = فرق حقيقى (مش لسه بيترفع)
      Data.fpCheck = { at, ok: !diff.length, diff, sure: !diff.length || (prev && prev.at === at && !prev.ok) };
    } catch (e) { Data.fpCheck = { ok: false, diff: [{ what: 'error', key: String(e.message) }], sure: false }; }
  },

  /* أجهزة: الكمبيوتر الرئيسى ومتصل ولا لأ */
  mainPC: () => Data.devices.find(d => d.main) || null,
  pcOnline: (d) => !!(d && d.status === 'active' && d.last_seen && (Date.now() - new Date(d.last_seen).getTime()) < 3 * 60000)
};
window.Data = Data;
