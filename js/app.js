/* app.js — التشغيل والتنقّل بين الشاشات */
'use strict';
const App = {
  route: () => {
    const h = location.hash || '';
    const pair = h.match(/#pair=([A-Za-z0-9]+)/);
    if (pair) return LoginScreen.pair(pair[1]);
    if (!Api.token()) return LoginScreen.render();
    if (!App._started) return App.start();
    if (!Me.get()) return LockScreen.open();
    let [, r, id] = h.match(/^#\/([a-z]+)(?:\/(.+))?/) || [null, 'home', null];
    if (App.ADMIN.includes(r) && !Me.admin()) r = 'home';   // الإدارة للمدير بس
    App.current = r;
    try {
      switch (r) {
        case 'notif': return NotifScreen.render();
        case 'inv': return InvoiceScreen.render(decodeURIComponent(id || ''));
        case 'invoices': return Lists.invoices();
        case 'tx': return TxScreen.render();   // 📒 V20.3
        case 'customers': return Lists.customers();
        case 'cust': return Lists.customer(decodeURIComponent(id || ''));
        case 'devices': return DevicesScreen.render();
        case 'prefs': return PrefsScreen.render();
        case 'rules': return RulesScreen.render();
        case 'more': return MoreScreen.render();
        case 'sale': return SaleScreen.render();
        default: App.current = 'home'; return HomeScreen.render();
      }
    } catch (e) {
      console.error(e);
      View.shell(r, `${View.top('⚠️ حصلت مشكلة', '')}<div class="card">${F.esc(e.message)}</div>`);
    }
  },
  ADMIN: ['notif', 'devices', 'prefs', 'rules', 'sale'],
  /* الشاشات اللى بتتغيّر لما بيانات جديدة تنزل (من غير ما نبوّظ اللى بتكتبه) */
  LIVE: ['home', 'notif', 'devices', 'more'],
  start: async () => {
    if (!Api.token()) return App.route();
    App._started = true;
    await Data.loadCache();
    App._seen = Date.now();
    if (!Me.get()) return LockScreen.open();
    if (FullScreen.maybe()) return;   // 🖥️ V20.4: التابلت ← الشاشة الكاملة
    App.route();
    App.refresh();
    App._timers();
    setTimeout(() => Push.askAfterUnlock(), 800);   // 🔔 V20.2.1
  },
  /* 👤 V20.1: بعد ما الشخص يفتح */
  unlocked: () => {
    App._seen = Date.now();
    if (FullScreen.maybe()) return;   // 🖥️ V20.4
    if (!/^#\//.test(location.hash)) location.hash = '#/home';
    App.route();
    App.refresh();
    App._timers();
    setTimeout(() => Push.askAfterUnlock(), 800);   // 🔔 V20.2.1: تسجيل الاشتراك كل فتحة + سؤال المدير
  },
  /* 🔒 قفل: بعد 5 دقايق من غير استخدام، أو السيرفر طلب الاسم تانى، أو بإيدك */
  lock: async (fromServer) => {
    if (!Me.get() && document.getElementById('lk_dots')) return;
    const p = Me.get();
    Me.set(null);
    Place.y = {}; Place.trail = [];
    View.closeSheet();
    if (!fromServer && p && !p.legacy) { try { await Api.rpc('cloud_lock', { p_token: Api.token() }); } catch (_) {} }
    LockScreen.open(fromServer ? 'اكتب رقمك السرى تانى' : '');
  },
  _timers: () => {
    if (App._idleOn) return;
    App._idleOn = true;
    ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, () => { App._seen = Date.now(); }, { passive: true, capture: true }));
    const idle = () => { const p = Me.get(); if (p && !p.legacy && Date.now() - (App._seen || 0) > LockScreen.IDLE_MIN * 60000) App.lock(); };
    setInterval(idle, 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') idle(); });
    App._boot();
  },
  _boot: () => {
    if (!App._timer) {
      App._timer = setInterval(() => { if (document.visibilityState === 'visible' && Me.get()) App.refresh(false, true); }, 20000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Me.get()) App.refresh(false, true); });
    }
  },
  refresh: async (full, light) => {
    try {
      await Data.refresh({ full: !!full, light: !!light });
      if (full) View.toast('✅ اتنزّل كل حاجة من جديد');
    } catch (e) { if (!['bad-token', 'device-revoked', 'device-paused', 'need-person'].includes(e.code)) View.toast(Api.msg(e.code), true); }
  },
  loggedOut: (code) => {
    App._started = false;
    Data.wipe();
    LoginScreen.render(code === 'device-paused' ? 'الجهاز ده اتوقف مؤقتاً من صاحب المعرض' : code === 'device-revoked' ? 'الجهاز ده اتفصل من حساب المعرض — ادخل تانى' : 'ادخل حساب المعرض');
  },
  logout: async () => {
    if (!confirm('تخرج من حساب المعرض على الجهاز ده؟')) return;
    Place.y = {}; Place.trail = [];
    await Push.off();
    try { await Bio.disable(); } catch (_) {}
    try { await Api.call('cloud_logout'); } catch (_) {}
    Api.setSession(null);
    App._started = false;
    await Data.wipe();
    location.hash = '';
    LoginScreen.render();
  }
};
window.App = App;

Data.onChange((what) => {
  if (!Api.token() || !Me.get()) return;
  if (what === 'data' || what === 'offline') { if (App.LIVE.includes(App.current)) App.route(); }
});
/* 📍 V20.3: ارجع لنفس المكان — كل شاشة بتفتكر انت كنت واقف فين فيها.
   فاتورة أو عميل بيتفتحوا من أولهم، والرجوع بيرجّعك لنفس السطر فى القايمة. */
const Place = {
  y: {}, trail: [],
  DETAIL: /^#\/(inv|cust|sale)\b/,
  hash: (u) => { const i = String(u || '').indexOf('#'); return i < 0 ? '#/home' : String(u).slice(i); },
  move: (e) => {
    const from = Place.hash(e.oldURL), to = Place.hash(e.newURL);
    Place.y[from] = window.scrollY || 0;
    const back = Place.trail[Place.trail.length - 1] === to;
    if (back) Place.trail.pop(); else { Place.trail.push(from); if (Place.trail.length > 50) Place.trail.shift(); }
    App.route();
    window.scrollTo(0, back || !Place.DETAIL.test(to) ? (Place.y[to] || 0) : 0);
  }
};
window.Place = Place;
try { history.scrollRestoration = 'manual'; } catch (_) {}
window.addEventListener('hashchange', Place.move);
let _w = window.innerWidth;
window.addEventListener('resize', () => { if ((_w < 760) !== (window.innerWidth < 760) || (_w < 1000) !== (window.innerWidth < 1000)) { _w = window.innerWidth; App.route(); } else _w = window.innerWidth; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
App.start();
