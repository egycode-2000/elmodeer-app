/* ============================================================
   auth.js — حسابات الموظفين + الصلاحيات + كود المدير
   ============================================================
   V9: بدل "مدير ومساعد" بباسورد مشترك، بقى لكل موظف حساب:
       { id, name, pin, role, perms, active }

   الأدوار (قوالب جاهزة — والمدير يعدّل أى صلاحية بعد كده):
       admin       👑 المدير      — كل حاجة
       cashier     🛒 كاشير       — بيع وتحصيل بس
       assistant   🧑‍💼 مساعد      — شغل يومى من غير أرقام حساسة
       accountant  📊 محاسب       — تقارير وخزنة وموردين
       custom      ⚙️ مخصّص      — اللى المدير يختاره

   🔑 كود المدير (Auth.gate): عمليات حساسة بتطلب PIN مدير على
   نفس الشاشة لو اللى شغال موظف. المدير نفسه مابيتسألش.
   كل موافقة بتتسجّل فى سجل المراجعة باسم المدير اللى وافق.

   🔁 التوافق: Auth.role لسه 'admin' أو 'assistant' عشان أى كود
   قديم بيسأل عنه يفضل شغال. passAdmin و passAssistant القديمين
   بيتحوّلوا لحسابين أول مرة تلقائياً.
   ============================================================ */
'use strict';

const Auth = {
  role: 'admin',          // للتوافق: 'admin' | 'assistant'
  user: null,             // الموظف اللى داخل دلوقتى

  catalog: [
    { key: 'sell',            name: 'البيع ونقطة البيع (POS)',     desc: 'إنشاء فواتير وتحصيل من العملاء' },
    { key: 'sellCredit',      name: 'البيع الآجل',                  desc: 'فاتورة من غير دفع كامل (فى حدود حد العميل)' },
    { key: 'changePrice',     name: 'تعديل السعر وقت البيع',         desc: 'تغيير سعر الصنف فى الفاتورة' },
    { key: 'addClient',       name: 'إضافة عميل جديد',             desc: 'تسجيل عملاء جدد بالنظام' },
    { key: 'manageCustomers', name: 'تعديل/حذف العملاء',           desc: 'التحكم في بيانات العملاء الموجودين' },
    { key: 'manageInventory', name: 'إدارة المخزن والأصناف',        desc: 'إدخال أصناف وتعديل الكميات والأسعار' },
    { key: 'manageSuppliers', name: 'إدارة الموردين والشراء',       desc: 'فواتير شراء وسداد للموردين' },
    { key: 'collectDebt',     name: 'تحصيل الديون',                desc: 'تحصيل دفعات من العملاء' },
    { key: 'returns',         name: 'المرتجعات',                   desc: 'إرجاع أصناف وردّ قيمتها' },
    { key: 'editInvoices',    name: 'تعديل الفواتير بعد الحفظ',     desc: 'تعديل أسعار وأصناف فاتورة اتحفظت (بكود التعديل)' },
    { key: 'editData',        name: 'تعديل بيانات النظام',          desc: 'تعديل الفئات وبيانات المعرض' },
    { key: 'manageExpenses',  name: 'المصروفات والخزنة',           desc: 'صرف نقدية وتسجيل المصروفات' },
    { key: 'viewReports',     name: 'عرض التقارير',                desc: 'الدخول لمركز التقارير والطباعة' },
    { key: 'viewSalesTotal',  name: 'رؤية إجمالي المبيعات',        desc: 'إظهار كارت ومجاميع المبيعات' },
    { key: 'showProfits',     name: 'رؤية الأرباح والتكلفة',        desc: 'إظهار صافي الربح وأسعار الشراء' },
    { key: 'manageBackup',    name: 'النسخ الاحتياطي',             desc: 'تصدير واستيراد واسترجاع النسخ' }
  ],

  ROLES: {
    admin:      { label: 'المدير',  icon: '👑', perms: null },
    cashier:    { label: 'كاشير',  icon: '🛒', perms: ['sell', 'sellCredit', 'collectDebt', 'addClient'] },
    assistant:  { label: 'مساعد',  icon: '🧑‍💼', perms: ['sell', 'sellCredit', 'addClient', 'manageCustomers', 'manageInventory', 'manageSuppliers', 'collectDebt', 'returns', 'editData', 'manageExpenses'] },
    accountant: { label: 'محاسب',  icon: '📊', perms: ['collectDebt', 'manageExpenses', 'manageSuppliers', 'viewReports', 'viewSalesTotal', 'showProfits'] },
    custom:     { label: 'مخصّص',  icon: '⚙️', perms: [] }
  },

  permsFor: (role) => {
    const r = Auth.ROLES[role] || Auth.ROLES.custom;
    const out = {};
    Auth.catalog.forEach(p => { out[p.key] = !r.perms || r.perms.includes(p.key); });
    return out;
  },

  /* ============================================================
     👥 الحسابات
     ============================================================ */
  users: () => {
    const S = Core.get();
    if (!Array.isArray(S.settings.users) || !S.settings.users.length) Auth._migrate();
    if (S.settings.users.some(u => u && u.pin != null) || S.settings.passAdmin != null || S.settings.passAssistant != null) Auth._secure();
    return S.settings.users;
  },

  /* ============================================================
     🔐 V19.9 (P2-1): الرقم السرى مابقاش متخزّن نص صريح
     ============================================================
     بيتخزّن بصمة SHA-256(salt:pin) بملح عشوائى لكل موظف. أى نسخة
     JSON أو أدوات المطوّر مابقتش تكشف رقم المدير.
     الأرقام الافتراضية 123 و456 ← لازم تتغيّر أول ما يدخل. */
  _sha256: (ascii) => {
    // SHA-256 متزامن (من غير crypto.subtle عشان الدخول يفضل فورى)
    const rr = (v, a) => (v >>> a) | (v << (32 - a));
    const maxWord = Math.pow(2, 32); let result = '';
    const words = []; const bitLen = ascii.length * 8;
    const K = Auth._K || (Auth._K = (() => { const k = [], isP = {}; let c = 2; const h = [];
      while (k.length < 64) { if (!isP[c]) { for (let i = 0; i < 313; i += c) isP[i] = c; h.push((Math.pow(c, .5) * maxWord) | 0); k.push((Math.pow(c, 1 / 3) * maxWord) | 0); } c++; }
      Auth._H0 = h.slice(0, 8); return k; })());
    let hash = Auth._H0.slice(0);
    const bytes = unescape(encodeURIComponent(ascii));
    const L = bytes.length * 8;
    let s = bytes + '\x80';
    while (s.length % 64 - 56) s += '\x00';
    for (let i = 0; i < s.length; i++) { const j = s.charCodeAt(i); words[i >> 2] |= j << ((3 - i) % 4) * 8; }
    words[words.length] = ((L / maxWord) | 0); words[words.length] = L;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, j += 16); const oldHash = hash; hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2]; const a = hash[0], e = hash[4];
        const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + K[i]
          + (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash); hash[4] = (hash[4] + t1) | 0; hash.length = 8;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; result += ((b < 16) ? 0 : '') + b.toString(16); }
    return result;
  },
  _salt: () => {
    const a = new Uint8Array(12);
    try { (window.crypto || crypto).getRandomValues(a); } catch (_) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
    return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
  },
  _normPin: (pin) => String(pin == null ? '' : pin).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim(),
  hashPin: (pin, salt) => Auth._sha256(salt + ':' + Auth._normPin(pin)),
  _setPin: (u, pin) => {
    pin = Auth._normPin(pin);
    u.salt = Auth._salt();
    u.pinHash = Auth.hashPin(pin, u.salt);
    delete u.pin;
    if (pin === '123' || pin === '456') u.mustChange = true; else delete u.mustChange;
  },
  /** الدالة الوحيدة اللى بتقارن رقم سرى */
  verifyPin: (u, pin) => {
    if (!u) return false;
    pin = Auth._normPin(pin);
    if (!pin) return false;
    if (u.pinHash && u.salt) return Auth.hashPin(pin, u.salt) === u.pinHash;
    return u.pin != null && String(u.pin) === pin;   // قبل الهجرة بس
  },
  pinTaken: (pin, exceptId) => Auth.activeUsers().some(x => x.id !== exceptId && Auth.verifyPin(x, pin)),
  /* هجرة: أى pin صريح ← بصمة، والباسوردات القديمة فى الإعدادات بتتمسح */
  _secure: () => {
    const S = Core.get();
    (S.settings.users || []).forEach(u => { if (u && u.pin != null) Auth._setPin(u, u.pin); });
    delete S.settings.passAdmin;
    delete S.settings.passAssistant;
    try { Core.save(); } catch (_) {}
  },

  /* ============================================================
     ⏳ V19.9 (P2-2): حد لمحاولات الرقم الغلط
     5 محاولات غلط ← قفل 5 دقايق (محفوظ، مش بيتصفّر بقفل النافذة)
     ============================================================ */
  LOCK_TRIES: 5, LOCK_MS: 5 * 60 * 1000,
  _sec: (key) => {
    const S = Core.get();
    if (!S.security) S.security = {};
    if (!S.security[key]) S.security[key] = { fails: 0, until: 0 };
    return S.security[key];
  },
  lockedFor: (key) => {
    const s = Auth._sec(key);
    if (s.until && Date.now() < s.until) return Math.ceil((s.until - Date.now()) / 1000);
    if (s.until && Date.now() >= s.until) { s.until = 0; s.fails = 0; }
    return 0;
  },
  _fail: (key, what) => {
    const s = Auth._sec(key);
    s.fails = (s.fails || 0) + 1;
    if (s.fails >= Auth.LOCK_TRIES) {
      s.until = Date.now() + Auth.LOCK_MS; s.fails = 0;
      Core.log('🔒 قفل الرقم السرى', `${what}: ${Auth.LOCK_TRIES} محاولات غلط — مقفول 5 دقايق`);
    } else Core.log('رقم سرى غلط', `${what} (محاولة ${s.fails})`);
    Core.save();
  },
  _ok: (key) => { const s = Auth._sec(key); s.fails = 0; s.until = 0; },
  lockMsg: (sec) => `🔒 مقفول — استنى ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} دقيقة`,
  /* 🔁 أول دخول برقم افتراضى (123 أو 456) ← لازم يتغيّر قبل أى شاشة */
  forceChangePin: (u) => {
    if (!u || !u.mustChange || document.getElementById('pinChangeModal')) return;
    // 🪟 V20.1: معالج البداية بيغيّره كخطوة جواه بدل نافذة لوحدها
    if (document.getElementById('setupWizard') || (typeof SetupWizard !== 'undefined' && SetupWizard.shouldRun())) return;
    const m = document.createElement('div');
    m.id = 'pinChangeModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px;';
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:14px;width:min(400px,100%);padding:22px;text-align:center;direction:rtl;">
        <div style="font-size:40px;">🔐</div>
        <div style="font-weight:900;font-size:18px;margin:6px 0;">غيّر الرقم السرى الأول</div>
        <div style="font-size:13px;color:var(--text-secondary);line-height:1.8;margin-bottom:12px;">الرقم اللى داخل بيه هو الرقم الافتراضى للبرنامج وأى حد يعرفه.<br>اختار رقم جديد من 3 لـ 8 أرقام.</div>
        <input id="pc1" type="password" inputmode="numeric" maxlength="8" class="form-input" placeholder="الرقم الجديد" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;margin-bottom:8px;">
        <input id="pc2" type="password" inputmode="numeric" maxlength="8" class="form-input" placeholder="اكتبه تانى" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;">
        <div id="pcErr" style="color:#dc2626;font-weight:700;font-size:13px;min-height:20px;margin-top:6px;"></div>
        <button id="pcOk" class="btn btn-primary w-full" style="font-weight:900;margin-top:6px;">💾 حفظ الرقم الجديد</button>
      </div>`;
    document.body.appendChild(m);
    const err = (t) => { m.querySelector('#pcErr').textContent = t; };
    m.querySelector('#pcOk').onclick = () => {
      const a = Auth._normPin(m.querySelector('#pc1').value), b = Auth._normPin(m.querySelector('#pc2').value);
      if (a !== b) return err('الرقمين مش زى بعض');
      if (a === '123' || a === '456') return err('اختار رقم غير الافتراضى');
      const r = Auth.updateUser(u.id, { pin: a });
      if (!r.ok) return err(r.msg);
      m.remove();
      UI.toast('✅ الرقم السرى اتغيّر', 'success');
    };
    setTimeout(() => m.querySelector('#pc1').focus(), 50);
  },

  /** مدير بالرقم ده؟ (بيحترم القفل) ← {admin} أو {locked} أو {} */
  checkAdmin: (pin, what) => {
    const lk = Auth.lockedFor('gate');
    if (lk) return { locked: lk };
    const admin = Auth.admins().find(a => Auth.verifyPin(a, pin));
    if (admin) { Auth._ok('gate'); return { admin }; }
    Auth._fail('gate', what || 'موافقة المدير');
    const lk2 = Auth.lockedFor('gate');
    return lk2 ? { locked: lk2 } : {};
  },
  activeUsers: () => Auth.users().filter(u => u.active !== false),
  admins: () => Auth.activeUsers().filter(u => u.role === 'admin'),

  /* أول مرة: الباسوردين القدام بيتحوّلوا لحسابين */
  _migrate: () => {
    const S = Core.get();
    const oldPerms = Object.assign({}, S.settings.permissions || {});
    S.settings.users = [
      { id: 'u_admin', name: 'المدير العام', pin: String(S.settings.passAdmin || '123'), role: 'admin',   // بيتحوّل لبصمة فى _secure
        perms: Auth.permsFor('admin'), active: true, createdAt: new Date().toISOString() },
      { id: 'u_assistant', name: 'المساعد', pin: String(S.settings.passAssistant || '456'), role: 'assistant',
        perms: Object.assign(Auth.permsFor('assistant'), oldPerms), active: true, createdAt: new Date().toISOString() }
    ];
  },

  addUser: ({ name, pin, role }) => {
    name = String(name || '').trim();
    pin = String(pin || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الموظف' };
    if (!/^\d{3,8}$/.test(pin)) return { ok: false, msg: 'الرقم السرى لازم يكون من 3 لـ 8 أرقام' };
    if (Auth.activeUsers().some(u => u.name === name)) return { ok: false, msg: 'فى موظف بنفس الاسم' };
    if (Auth.pinTaken(pin)) return { ok: false, msg: 'الرقم السرى ده مستخدم لموظف تانى — اختار رقم مختلف' };
    role = Auth.ROLES[role] ? role : 'cashier';
    const u = { id: 'u_' + Date.now().toString(36) + Math.floor(Math.random() * 1000), name, role,
                perms: Auth.permsFor(role), active: true, createdAt: new Date().toISOString() };
    Auth._setPin(u, pin);
    Auth.users().push(u);
    Core.log('الموظفين', `إضافة ${u.name} (${Auth.ROLES[role].label})`);
    Core.save();
    return { ok: true, user: u };
  },

  updateUser: (id, patch) => {
    const u = Auth.users().find(x => x.id === id);
    if (!u) return { ok: false, msg: 'الموظف مش موجود' };
    patch = Object.assign({}, patch);
    let newPin = null;
    if (patch.pin !== undefined) {
      newPin = Auth._normPin(patch.pin);
      delete patch.pin;
      if (newPin === '') newPin = null;   // فاضى = مفيش تغيير
      else {
        if (!/^\d{3,8}$/.test(newPin)) return { ok: false, msg: 'الرقم السرى لازم يكون من 3 لـ 8 أرقام' };
        if (Auth.pinTaken(newPin, id)) return { ok: false, msg: 'الرقم السرى ده مستخدم لموظف تانى' };
      }
    }
    if (patch.name !== undefined) {
      patch.name = String(patch.name).trim();
      if (!patch.name) return { ok: false, msg: 'الاسم فاضى' };
    }
    // مينفعش نشيل آخر مدير
    const demoting = (patch.role && patch.role !== 'admin') || patch.active === false;
    if (u.role === 'admin' && demoting && Auth.admins().length <= 1) {
      return { ok: false, msg: 'لازم يفضل مدير واحد على الأقل' };
    }
    if (patch.role && patch.role !== u.role) patch.perms = Auth.permsFor(patch.role);
    Object.assign(u, patch);
    if (newPin) Auth._setPin(u, newPin);
    Auth._syncLegacy();
    Core.log('الموظفين', `تعديل ${u.name}`);
    Core.save();
    return { ok: true, user: u };
  },

  setPerm: (id, key, val) => {
    const u = Auth.users().find(x => x.id === id);
    if (!u || u.role === 'admin') return false;
    if (!u.perms) u.perms = {};
    u.perms[key] = !!val;
    if (u.role !== 'custom') {
      // لو الصلاحيات بقت مختلفة عن القالب، يبقى مخصّص
      const tpl = Auth.permsFor(u.role);
      if (Object.keys(tpl).some(k => !!tpl[k] !== !!u.perms[k])) u.role = 'custom';
    }
    Core.save();
    return true;
  },

  /* passAdmin القديم بيفضل = PIN أول مدير (أى كود قديم بيقرا منه مايتكسرش) */
  _syncLegacy: () => {
    // V19.9: مابقاش فيه رقم صريح نحطه فى passAdmin — بيتمسح
    const S = Core.get();
    delete S.settings.passAdmin; delete S.settings.passAssistant;
  },

  /* ============================================================
     🚪 الدخول
     ============================================================
     login(userId, pin) — والشكل القديم login('admin', pass) لسه شغال */
  login: (userId, pin) => {
    pin = Auth._normPin(pin);
    const list = Auth.activeUsers();
    let u = list.find(x => x.id === userId);
    if (!u && (userId === 'admin' || userId === 'assistant')) {
      u = list.find(x => x.role === userId) || null;   // شكل قديم
    }
    if (!u) return false;
    const key = 'login_' + u.id;
    const lk = Auth.lockedFor(key);
    if (lk) { Auth._lastLock = lk; return false; }
    if (!Auth.verifyPin(u, pin)) { Auth._fail(key, 'دخول ' + u.name); Auth._lastLock = Auth.lockedFor(key); return false; }
    Auth._ok(key); Auth._lastLock = 0;
    if (u.mustChange) setTimeout(() => Auth.forceChangePin(u), 300);
    Auth.user = u;
    Auth.role = u.role === 'admin' ? 'admin' : 'assistant';
    try { Core.get().currentUser = u.name; } catch (_) {}
    Core.log('دخول', `${u.name} (${(Auth.ROLES[u.role] || {}).label || u.role})`);
    return true;
  },

  logout: () => {
    if (Auth.user) Core.log('خروج', Auth.user.name);
    Auth.user = null;
  },

  userName: () => (Auth.user ? Auth.user.name : (Auth.role === 'admin' ? 'المدير' : 'المساعد')),
  userId: () => (Auth.user ? Auth.user.id : null),

  hasPerm: (act) => {
    if (Auth.user) {
      if (Auth.user.role === 'admin') return true;
      return !!(Auth.user.perms && Auth.user.perms[act]);
    }
    return Auth.role === 'admin' || !!(Core.get().settings.permissions || {})[act];
  },

  isAdmin: () => Auth.user ? Auth.user.role === 'admin' : Auth.role === 'admin',
  isCashier: () => !!(Auth.user && Auth.user.role === 'cashier'),

  /* شاشة الدخول: قايمة الموظفين */
  loginOptionsHTML: () => Auth.activeUsers().map(u =>
    `<option value="${u.id}">${(Auth.ROLES[u.role] || {}).icon || '👤'} ${String(u.name).replace(/</g, '&lt;')}</option>`).join(''),

  /* ============================================================
     🔑 gate — كود المدير للعمليات الحساسة
     ============================================================
     الاستخدام:
         if (!(await Auth.gate('مرتجع فاتورة #54'))) return;

     • المدير شغال بنفسه ← موافقة على طول (مفيش سؤال)
     • موظف ← نافذة PIN مدير. صح ← تكمل، غلط/إلغاء ← توقف
     • كل موافقة بتتسجّل باسم المدير اللى وافق + العملية + الموظف
     ============================================================ */
  gate: (reason, opts) => new Promise((resolve) => {
    // opts.always: يتطلب الكود حتى لو المدير نفسه اللى شغال (تعديل وإلغاء الفلوس)
    if (Auth.isAdmin() && !(opts && opts.always)) return resolve(true);

    document.getElementById('authGateModal')?.remove();
    const m = document.createElement('div');
    m.id = 'authGateModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;';
    const esc = (s) => String(s || '').replace(/</g, '&lt;');
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:14px;width:min(380px,100%);padding:20px;text-align:center;direction:rtl;box-shadow:0 20px 60px rgba(0,0,0,.35);">
        <div style="font-size:40px;line-height:1;">🔑</div>
        <div style="font-weight:900;font-size:17px;margin:8px 0 4px;">محتاجة موافقة المدير</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;line-height:1.7;">${esc(reason)}</div>
        <input id="authGatePin" type="password" inputmode="numeric" maxlength="8" class="form-input"
               placeholder="الرقم السرى للمدير" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;">
        <div id="authGateErr" style="color:var(--red,#dc2626);font-size:12.5px;font-weight:700;min-height:20px;margin-top:6px;"></div>
        <div style="display:flex;gap:8px;margin-top:8px;">
          <button id="authGateNo" class="btn btn-secondary" style="flex:1;">إلغاء</button>
          <button id="authGateOk" class="btn btn-primary" style="flex:1;font-weight:900;">✅ موافقة</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    const pinEl = m.querySelector('#authGatePin');
    let tries = 0;
    const done = (v) => { m.remove(); resolve(v); };
    const lk0 = Auth.lockedFor('gate');
    if (lk0) { m.querySelector('#authGateErr').textContent = Auth.lockMsg(lk0); pinEl.disabled = true; }
    const tryOk = () => {
      const r = Auth.checkAdmin(pinEl.value, reason);
      if (r.locked) {
        pinEl.value = ''; pinEl.disabled = true;
        m.querySelector('#authGateErr').textContent = Auth.lockMsg(r.locked);
        return;
      }
      const admin = r.admin;
      if (admin) {
        Core.log('موافقة المدير', `${admin.name} وافق على: ${reason} — للموظف ${Auth.userName()}`);
        Core.save();
        return done(true);
      }
      tries++;
      pinEl.value = '';
      m.querySelector('#authGateErr').textContent = tries >= 3 ? '❌ غلط 3 مرات — اتلغت العملية' : '❌ الرقم غلط — جرّب تانى';
      if (tries >= 3) {
        Core.log('موافقة المدير', `رفض (رقم غلط 3 مرات): ${reason} — ${Auth.userName()}`);
        Core.save();
        setTimeout(() => done(false), 900);
      }
    };
    m.querySelector('#authGateOk').onclick = tryOk;
    m.querySelector('#authGateNo').onclick = () => done(false);
    pinEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') tryOk();
      else if (e.key === 'Escape') { e.preventDefault(); done(false); }
    });
    setTimeout(() => pinEl.focus(), 30);
  })
};

if (typeof window !== 'undefined') window.Auth = Auth;
