/* api.js — النداء على السيرفر + جلسة الجهاز (توكن الجهاز بيتحفظ هنا بس) */
'use strict';
const Api = {
  SESSION_KEY: 'mdr_session_v1',
  cfg: () => window.CLOUD_CONFIG || {},
  session: () => { try { return JSON.parse(localStorage.getItem(Api.SESSION_KEY)) || null; } catch (_) { return null; } },
  setSession: (s) => { if (s) localStorage.setItem(Api.SESSION_KEY, JSON.stringify(s)); else localStorage.removeItem(Api.SESSION_KEY); },
  token: () => (Api.session() || {}).token,

  rpc: async (fn, args, timeout) => {
    const c = Api.cfg();
    const ctl = new AbortController();
    const tm = setTimeout(() => ctl.abort(), timeout || 30000);
    let res;
    try {
      res = await fetch(c.url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
        method: 'POST', signal: ctl.signal,
        headers: Object.assign({ 'Content-Type': 'application/json', apikey: c.key }, /^sb_/.test(c.key) ? {} : { Authorization: 'Bearer ' + c.key }),
        body: JSON.stringify(args || {})
      });
    } catch (e) { const err = new Error('net'); err.code = 'net'; throw err; }
    finally { clearTimeout(tm); }
    let body = null; try { body = await res.json(); } catch (_) {}
    if (!res.ok) { const m = (body && body.message) || 'http-' + res.status; const err = new Error(m); err.code = m; throw err; }
    if (body && typeof body.error === 'string') { const err = new Error(body.error); err.code = body.error; throw err; }
    return body;
  },
  /* نداء بتوكن الجهاز — لو الجهاز اتفصل نرجّعه لشاشة الدخول */
  call: async (fn, args, timeout) => {
    try { return await Api.rpc(fn, Object.assign({ p_token: Api.token() }, args || {}), timeout); }
    catch (e) {
      if (['bad-token', 'device-revoked', 'device-paused'].includes(e.code)) { Api.setSession(null); if (window.App) App.loggedOut(e.code); }
      else if (e.code === 'need-person' && window.App) App.lock(true);
      throw e;
    }
  },
  msg: (code) => ({
    'net': 'مفيش نت — بنعرض آخر بيانات اتنزلت',
    'bad-login': 'اسم المستخدم أو كلمة السر غلط',
    'locked': 'محاولات غلط كتير — استنى ربع ساعة وجرّب تانى',
    'bad-code': 'الكود ده خلص أو اتستخدم — اطلب كود جديد من البرنامج',
    'self': 'ده الجهاز اللى معاك — استخدم «خروج»',
    'not-main': 'فى كمبيوتر رئيسى تانى شغال — مينفعش يرجع الاتنين',
    'owner-only': 'التحكم من موبايل أو تابلت صاحب المعرض بس',
    'need-person': 'اختار اسمك واكتب رقمك السرى',
    'bad-pin': 'الرقم السرى غلط',
    'bad-person': 'الاسم ده مابقاش يفتح من الموبايل — كلّم صاحب المعرض',
    'paused': 'الجهاز اتوقف بعد 10 محاولات غلط — صاحب المعرض يرجّعه من «الأجهزة»',
    'admin-only': 'دى للمدير بس',
    'bio-off': 'البصمة اتلغت (رقمك السرى اتغيّر أو الجهاز اتوقف) — افتح برقمك وفعّلها تانى',
    'bad-token': 'الجهاز ده خرج من الحساب', 'device-revoked': 'الجهاز ده اتفصل من الحساب', 'device-paused': 'الجهاز ده موقوف مؤقتاً'
  }[code] || ('حصلت مشكلة: ' + code)),
  kind: () => (Math.min(screen.width, screen.height) >= 600 ? 'tablet' : 'phone'),
  deviceName: () => {
    const ua = navigator.userAgent || '';
    const k = Api.kind() === 'tablet' ? 'تابلت' : 'موبايل';
    const m = ua.match(/Android[^;]*;\s*([^;)]+)\)/) || ua.match(/(iPhone|iPad)/);
    return k + (m ? ' ' + String(m[1]).replace(/Build.*$/, '').trim().slice(0, 30) : '');
  }
};
window.Api = Api;

/* 👤 V20.1: مين فاتح الموبايل دلوقتى وصلاحيته
   (الصلاحيات نفسها اللى على الكمبيوتر — Auth.catalog) */
const Me = {
  ROLES: { admin: '👑 المدير', assistant: '🧑‍💼 مساعد', accountant: '📊 محاسب' },
  get: () => (Api.session() || {}).person || null,
  set: (p) => { const s = Api.session(); if (!s) return; s.person = p; Api.setSession(s); },
  admin: () => { const p = Me.get(); return !!p && p.role === 'admin'; },
  can: (k) => { const p = Me.get(); return !!p && (p.role === 'admin' || !!(p.perms || {})[k]); },
  label: () => { const p = Me.get(); return p ? (p.legacy ? '' : `${p.name} • ${Me.ROLES[p.role] || p.role}`) : ''; }
};
window.Me = Me;
