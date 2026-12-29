/* ============================================================
   📲 tablet/boot.js — «الشاشة الكاملة» على التابلت (زى الويندوز بالظبط)
   ============================================================
   الفكرة: نفس ملفات برنامج الويندوز (full/) + البيانات من السيرفر.
   • البيانات بتتحمّل بنفس طريقة التطبيق (Data ← CloudDocs.rebuild) وبتتقرا
     بس (readOnly) — التابلت عمره ما بيكتب فى دفتر المعرض بنفسه.
   • كمبيوتر المعرض هو الدفتر الرئيسى: أى حركة من التابلت بتتبعتله
     وهو اللى يسجّلها بنفس قواعده (زى «طلب فاتورة» من الموبايل).
   • وضعين لكل جهاز (بكود المدير): 👁️ متابعة بس • ✍️ متابعة وتعديلات
     + «🔓 فتح مؤقت» من وضع المتابعة بكود المدير.
   • أى تعديل بيحصل بالغلط فى الذاكرة (زرار مانقفلش) بيرجع زى ما كان
     فوراً ومابيوصلش لأى حتة (Tablet.guard).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET) return;

  const CFG_KEY = 'mdr_tablet_v1';
  const IDLE_MIN = 5;   // نفس قفل التطبيق
  const UNLOCK_MIN = 15; // 🔓 الفتح المؤقت

  /* الحركات اللى ليها مفتاح (كل واحدة لوحدها) — ready = شغّالة فى النسخة دى */
  const ACTIONS = [
    { key: 'sale', label: '🧾 بيع وفاتورة جديدة', ready: true },
    { key: 'collect', label: '💰 تحصيل من عميل أو دفع له', ready: true },
    { key: 'expense', label: '💸 مصروف', ready: true },
    { key: 'return', label: '↩️ مرتجع', ready: true },
    { key: 'exchange', label: '🔄 تبديل', ready: true },
    { key: 'layaway', label: '📌 حجز (جديد • إتمام • إلغاء)', ready: true },
    { key: 'editInvoice', label: '✏️ تعديل فاتورة', ready: true },
    { key: 'purchase', label: '📦 شراء ومرتجع شراء وتوريد', ready: true },
    { key: 'supplier', label: '🚚 سداد ودفعات الموردين', ready: true },
    { key: 'transfer', label: '🏦 الخزن (تحويل • إيداع • سحب • استلام)', ready: true },
    { key: 'item', label: '🏷️ صنف جديد أو تعديل صنف وسعر', ready: true },
    { key: 'stock', label: '📉 هالك وتسوية مخزن', ready: true },
    { key: 'people', label: '👥 عميل أو مورد جديد أو تعديله', ready: true },
    { key: 'cancel', label: '⛔ إلغاء حركة (بحركة عكسية)', ready: true },
    { key: 'hr', label: '👥 حركات الموظفين وصرف المرتبات', ready: true },
    { key: 'wa', label: '📄 إرسال ملف PDF واتساب من كمبيوتر المعرض', ready: true }
  ];
  /* حاجات بتتعمل من كمبيوتر المعرض بس (مع السبب) */
  const PC_ONLY = {
    stockCount: '📋 الجرد بيتعمل على كمبيوتر المعرض (عدّ البضاعة على الرف قدام الكمبيوتر)'
  };
  /* زراير لوحة التحكم ← الحركة بتاعتها */
  const TILE_ACTION = {
    'DashboardModule.goNewSale()': 'sale', 'DashboardModule.goCollect()': 'collect', 'PurchaseModule.open()': 'purchase',
    'ItemForm.open()': 'item', 'DashboardModule.goReturn()': 'return', 'InvEditUI.open()': 'editInvoice',
    'DashboardModule.goLayaway()': 'layaway', 'DashboardModule.goExpense()': 'expense', 'DashboardModule.goSupplierPay()': 'supplier',
    'DashboardModule.goAddCustomer()': 'people', 'Exchange.open()': 'exchange', 'StockCount.open()': 'stockCount', 'PurchaseReturn.open()': 'purchase'
  };

  const Tablet = {
    ACTIONS, PC_ONLY, UNLOCK_MIN,
    base: null,          // بصمات البيانات زى ما نزلت من السيرفر (عشان نعرف لو حاجة اتغيّرت بالغلط)
    _seen: Date.now(), _tap: 0,

    /* ---------------- إعدادات الجهاز ده ---------------- */
    cfg: () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || null; } catch (_) { return null; } },
    setCfg: (c) => localStorage.setItem(CFG_KEY, JSON.stringify(c)),
    mode: () => {
      const c = Tablet.cfg() || {};
      if (c.mode === 'full') return 'full';
      if (c.unlockUntil && Date.now() < c.unlockUntil) return 'temp';
      return 'view';
    },
    /* الحركة دى مسموحة دلوقتى؟ (وضع الجهاز ∩ مفتاح الحركة ∩ صلاحية الشخص) */
    allowed: (key) => {
      const m = Tablet.mode();
      if (m === 'view') return false;
      if (PC_ONLY[key]) return false;
      const a = ACTIONS.find(x => x.key === key);
      if (!a || !a.ready) return false;
      const c = Tablet.cfg() || {};
      if (c.allow && c.allow[key] === false) return false;
      return Me.admin();   // الحركات بتتبعت باسم المدير (السيرفر بيقبلها من جهاز صاحب المعرض بس)
    },

    /* ---------------- بصمة البيانات + الحماية ---------------- */
    snapshot: () => {
      const m = new Map();
      CloudDocs.rows(Core.get()).forEach((r, k) => m.set(k, r.h));
      return m;
    },
    /* الشاشات بتكمّل حاجات ناقصة فى الذاكرة وهى بترسم (زى «خزنة المعرض» الافتراضية) ← تتعمل قبل الصورة
       عشان ماتتحسبش «تعديل» وتطلع رسالة غلط */
    normalize: () => { try { if (typeof Safes !== 'undefined' && Safes.all) Safes.all(); } catch (_) {} },
    baseline: () => { Tablet.normalize(); try { Tablet.base = Tablet.snapshot(); } catch (e) { console.warn('[Tablet] baseline', e); Tablet.base = null; } },
    /* إيه اللى اتغيّر عن السيرفر؟ ← أسامى القوايم */
    changed: () => {
      if (!Tablet.base) return [];
      const now = Tablet.snapshot(), out = new Set();
      now.forEach((h, k) => { if (Tablet.base.get(k) !== h) out.add(k.split('\u0001')[0]); });
      Tablet.base.forEach((h, k) => { if (!now.has(k)) out.add(k.split('\u0001')[0]); });
      return [...out];
    },
    /* بيترجع زى ما كان (من مستندات السيرفر نفسها) */
    revert: (why) => {
      try { Data.rebuild(); } catch (e) { console.warn(e); }
      Tablet.baseline();
      try { if (typeof Tablet.relogin === 'function') Tablet.relogin(); } catch (_) {}
      try { App.refreshAll(); } catch (_) {}
      if (why) UI.toast(why, 'warning');
    },
    _gT: null,
    _quietUntil: 0,
    guard: () => {
      // 📲 الحركة بتتجرّب دلوقتى (RemoteActions.record) أو لسه خالصة ← بترجع لوحدها من غير رسالة
      if ((typeof RemoteActions !== 'undefined' && RemoteActions.recording) || Date.now() < Tablet._quietUntil) {
        clearTimeout(Tablet._qT);
        Tablet._qT = setTimeout(() => { if (!RemoteActions.recording && Tablet.changed().length) Tablet.revert(''); }, 1600);
        return;
      }
      clearTimeout(Tablet._gT);
      Tablet._gT = setTimeout(() => {
        const ch = Tablet.changed();
        if (!ch.length) return;
        const onlySettings = ch.every(c => c === '_root');
        // شاشات بتكمّل الإعدادات الناقصة لوحدها وهى بترسم (من غير ما حد يدوس) ← تتقبل فى الذاكرة بس ومن غير رسالة.
        // (كانت بترجع ← الشاشة ترسم تانى ← تكمّل تانى ← ترجع… لفّة مابتخلصش وصفحة الإعدادات مفتوحة) — التابلت عمره ما بيرفع حاجة
        if (onlySettings && Date.now() - Tablet._tap > 1500) return Tablet.baseline();
        if (onlySettings) Tablet._tap = 0;      // رسالة واحدة بس للدوسة
        Tablet.revert(onlySettings
          ? '⚙️ الإعدادات بتتغيّر من كمبيوتر المعرض بس — ماحصلش أى تغيير'
          : Tablet.mode() === 'view'
            ? '👁️ الجهاز ده «متابعة بس» — ماحصلش أى تغيير. دوس «🔓 فتح مؤقت» فوق لو عايز تعمل حركة'
            : '🖥️ الحركة دى بتتعمل من كمبيوتر المعرض بس (الإعدادات • الجرد • الحذف • ترحيل المسير) — ماحصلش أى تغيير');
      }, 60);
    },

    /* ---------------- الدخول باسم اللى فاتح التطبيق ---------------- */
    relogin: () => {
      const p = Me.get() || {};
      const role = p.role || 'admin';
      Auth.user = { id: 'cloud_' + (p.id || 'owner'), name: p.legacy ? 'صاحب المعرض' : (p.name || 'صاحب المعرض'), role, active: true, perms: p.perms || {} };
      Auth.role = role === 'admin' ? 'admin' : 'assistant';
      try { Core.get().currentUser = Auth.user.name; } catch (_) {}
    },

    /* ---------------- الإقلاع ---------------- */
    start: async () => {
      if (!Api.token()) return Tablet.leave('');
      if (!Me.get()) return Tablet.leave('#/lock');
      const hasCache = await Data.loadCache();
      if (!hasCache || !Data.docs.size) {
        Tablet.splash('⏳ بننزّل بيانات المعرض…');
        try { await Data.refresh({ full: true }); } catch (e) { return Tablet.splash('⚠️ ' + Api.msg(e.code), true); }
      }
      if (!Data.docs.size) return Tablet.splash('⚠️ لسه مفيش بيانات من كمبيوتر المعرض — اربط البرنامج بالسيرفر الأول', true);
      Tablet.baseline();
      Tablet.relogin();
      document.getElementById('loginOverlay').classList.add('hidden');
      document.getElementById('appShell').classList.remove('hidden');
      App.init();
      Tablet.afterInit();
      Tablet.mount();
      if (!Tablet.cfg()) setTimeout(() => Tablet.modeSheet(true), 600);   // أول مرة: الجهاز هيشتغل إزاى؟
      Tablet.timers();
      Tablet.refresh();
      Tablet.helpIntro();
    },
    /* 💡 V20.5: أول مرة بعد التحديث ← كارت «البرنامج بيشرح نفسه» (بعد ما يخلص اختيار وضع الجهاز) */
    helpIntro: () => {
      if (Help.prefs().intro) return;
      const t = setInterval(() => { if (document.getElementById('tbModal')) return; clearInterval(t); HelpPage.intro(); }, 900);
    },
    splash: (msg, retry) => {
      const el = document.getElementById('appSplash');
      const box = document.createElement('div');
      box.id = 'tbSplash';
      box.innerHTML = `<div class="tbs-card"><div style="font-size:42px">📲</div><b>${UI.esc(msg)}</b>${retry ? '<div style="display:flex;gap:8px;justify-content:center;margin-top:12px"><button class="btn btn-primary" onclick="location.reload()">🔄 جرّب تانى</button><button class="btn btn-secondary" onclick="Tablet.simple()">📱 الشكل البسيط</button></div>' : ''}</div>`;
      const old = document.getElementById('tbSplash'); if (old) old.remove();
      document.body.appendChild(box);
      if (el) el.style.display = 'none';
      if (!retry) setTimeout(() => { const b = document.getElementById('tbSplash'); if (b && Data.docs.size) b.remove(); }, 400);
    },
    leave: (hash) => { location.replace('../index.html' + (hash || '')); },
    /* 📱 الشكل البسيط (الجلسة دى) */
    simple: () => { try { sessionStorage.setItem('mdr_stay_simple', '1'); } catch (_) {} location.href = '../index.html#/home'; },
    lockNow: async () => {
      const p = Me.get();
      Me.set(null);
      if (p && !p.legacy) { try { await Api.rpc('cloud_lock', { p_token: Api.token() }); } catch (_) {} }
      Tablet.leave('#/lock');
    },

    /* حاجات بتاعة الكمبيوتر بس — ماتشتغلش على التابلت */
    neutralize: () => {
      // ⚠️ الموديولات معمولة بـ const (مش على window) ← بنوصلها بالاسم
      const G = (name) => { try { return Function('return typeof ' + name + ' !== "undefined" ? ' + name + ' : null')(); } catch (_) { return null; } };
      const off = (name, ...fns) => { const o = G(name); if (!o) return; fns.forEach(f => { if (typeof o[f] === 'function') o[f] = () => {}; }); };
      off('CloudSync', 'init', 'start', 'tick', 'flushBeforeExit');
      off('CloudRequests', 'start', 'tick');
      off('WaWeb', 'syncBridge', 'boot', 'detach');
      off('WhatsApp', 'bindInbound', 'start');
      off('DataRepair', 'run');
      off('PayMethods', 'repairFeeMethods');
      off('ProfitLedger', 'freezeLegacyCosts');
      off('SetupWizard', 'maybeStart');
      off('DueTracker', 'start');
      off('WaEvents', 'fire');            // رسايل الواتساب بتطلع من كمبيوتر المعرض بعد ما يسجّل
      off('WhatsApp', 'enqueue', 'drain');
      off('WhatsNew', 'boot', 'check');
      off('UpdaterUI', 'boot');
      off('App', 'bindExitBackup', 'bindDataRescue');
      // الصلاحيات = صلاحيات الشخص على السيرفر (نفس صلاحيات الكمبيوتر)
      Auth.hasPerm = (k) => Me.can(k);
      Auth.isAdmin = () => Me.admin();
      // التخزين: البيانات من السيرفر بس
      Core.load = () => { const s = Core.get(); if (!s || !s.settings) Core.setState(null, { readOnly: true }); };
      const _save = Core.save, _flush = Core.flush;
      Core.save = function () { Tablet.guard(); return true; };
      Core.flush = function () { Tablet.guard(); return true; };
      Tablet._origSave = _save; Tablet._origFlush = _flush;
      // الترخيص: الجهاز متربط بحساب المعرض على السيرفر ← مفيش شاشة تفعيل
      License.boot = async () => { await Tablet.start(); };
    },
    afterInit: () => {
      const lo = document.getElementById('logoutBtn');
      if (lo) { lo.onclick = () => Tablet.lockNow(); lo.innerHTML = '<span>🔒</span><span class="sidebar-text"> اقفل التابلت</span>'; }
      document.querySelectorAll('.nav-item[data-page="whatsapp"]').forEach(n => n.classList.add('hidden-perm'));   // جسر الواتساب على الكمبيوتر بس
      Tablet.decorate();
      // body كله (شاشة البيع بتتفتح برا appShell) — ونتجاهل تغييرات الحاجات بتاعتنا عشان مانلفّش فى دايرة
      const mine = (n) => { const el = n.nodeType === 1 ? n : n.parentElement; return !!(el && el.closest && el.closest('#hlpTip,#hlpAsk,#hlpAskBar,#hlpRing,#hlpSpot,#tbBar,#tbStrip,#tbNotifs,#tbPop,#tbModal,#tbNavDim,#mdrUpd,.tb-tag,.toast,#toastContainer')); };
      new MutationObserver((list) => {
        if (list.every(m => mine(m.target))) return;
        clearTimeout(Tablet._dT); Tablet._dT = setTimeout(Tablet.decorate, 120);
      }).observe(document.body, { childList: true, subtree: true });
    },

    /* 🔒 زراير الحركات: مقفولة فى «متابعة بس» • «قريباً» للى لسه مش جاهزة */
    decorate: () => {
      document.body.classList.toggle('tb-view', Tablet.mode() === 'view');
      // شاشة البيع مفتوحة؟ ← شريط الإشعارات بيستخبى (زراير الدفع تحت) والجرس بيطلع فوق
      const pos = [...document.querySelectorAll('.pos-v5')].some(el => el.getClientRects().length > 0);   // (offsetParent بيبقى null لو position:fixed)
      document.body.classList.toggle('tb-pos', pos);
      document.querySelectorAll('button[onclick]').forEach(b => {
        const key = TILE_ACTION[b.getAttribute('onclick')];
        if (!key) return;
        const ok = Tablet.allowed(key);
        const tag = Tablet.mode() === 'view' ? '🔒 متابعة بس' : PC_ONLY[key] ? '🖥️ من الكمبيوتر' : !(ACTIONS.find(a => a.key === key) || {}).ready ? '⏳ قريباً' : !Me.admin() ? '👑 المدير بس' : '⛔ مقفولة';
        b.classList.toggle('tb-locked', !ok);
        let t = b.querySelector('.tb-tag');
        if (!ok && !t) { t = document.createElement('span'); t.className = 'tb-tag'; b.appendChild(t); }
        // الزرار الصغير (تبويب) ← العلامة بس من غير كلام عشان ماتغطّيش اسمه
        const short = !ok && b.offsetHeight > 0 && b.offsetHeight < 60 ? tag.split(' ')[0] : tag;
        if (t) { if (ok) t.remove(); else if (t.textContent !== short) { t.textContent = short; t.classList.toggle('sm', short !== tag); } }
        if (!ok && !b._tbWrapped) {
          b._tbWrapped = true;
          b.addEventListener('click', (e) => {
            if (!b.classList.contains('tb-locked')) return;
            e.stopImmediatePropagation(); e.preventDefault();
            Tablet.explainLocked(key);
          }, true);
        }
      });
      Tablet.paintBar();
    },
    explainLocked: (key) => {
      const a = ACTIONS.find(x => x.key === key) || {};
      if (Tablet.mode() === 'view') return Tablet.modeSheet();
      if (PC_ONLY[key]) return UI.toast(PC_ONLY[key], 'info');
      if (!a.ready) return UI.toast(`⏳ «${a.label || 'الحركة دى'}» من التابلت جاية فى التحديث الجاى — دلوقتى اعملها من الكمبيوتر`, 'warning');
      if (!Me.admin()) return UI.toast('👑 الحركات من التابلت للمدير بس', 'warning');
      UI.toast('⛔ الحركة دى مقفولة على الجهاز ده (من «⚙️ الجهاز ده» فوق)', 'warning');
    },

    /* ---------------- الشريط اللى فوق ---------------- */
    mount: () => {
      const bar = document.createElement('div');
      bar.id = 'tbBar';
      document.body.appendChild(bar);
      document.body.classList.add('tb-on');
      // 📐 V20.4.1: على الموبايل بالطول القايمة درج ورا ☰ — بتستخبى لما تختار صفحة أو تدوس برّه
      const dim = document.createElement('div'); dim.id = 'tbNavDim'; dim.onclick = () => Tablet.nav(false);
      document.body.appendChild(dim);
      document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('aside.sidebar .nav-item')) Tablet.nav(false); }, true);
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape') Tablet.nav(false); });
      Tablet.paintBar();
      if (window.TabletNotif) TabletNotif.mount();
    },
    nav: (open) => { document.body.classList.toggle('tb-nav-open', open == null ? !document.body.classList.contains('tb-nav-open') : !!open); },
    pcState: () => {
      const pc = Data.mainPC();
      if (!Data.online) return { cls: 'off', text: `📶 مفيش نت — آخر بيانات ${F.ago(Data.loadedAt)}` };
      if (!pc) return { cls: 'off', text: '⚪ مفيش كمبيوتر متربط' };
      if (pc.status === 'paused') return { cls: 'warn', text: `⏸️ «${pc.name}» موقوف مؤقتاً` };
      if (Data.pcOnline(pc)) return { cls: 'ok', text: `🟢 كمبيوتر المعرض متصل — آخر تحديث ${F.ago(Data.loadedAt)}` };
      return { cls: 'warn', text: `🟠 كمبيوتر المعرض فاصل ${F.ago(pc.last_seen)} — الأرقام لحد ${F.time ? F.time(pc.last_seen) : F.ago(pc.last_seen)}` };
    },
    paintBar: () => {
      const bar = document.getElementById('tbBar'); if (!bar) return;
      const m = Tablet.mode(), st = Tablet.pcState(), c = Tablet.cfg() || {};
      const left = m === 'temp' ? Math.max(1, Math.ceil((c.unlockUntil - Date.now()) / 60000)) : 0;
      const chip = m === 'full' ? '<span class="tb-chip full">✍️ متابعة وتعديلات</span>'
        : m === 'temp' ? `<span class="tb-chip temp">🔓 مفتوح مؤقتاً — ${left} د</span>`
          : '<span class="tb-chip view">👁️ متابعة بس</span>';
      const p = Me.get() || {};
      const html = `<button id="tbMenu" class="tb-btn" onclick="Tablet.nav()" title="القايمة">☰</button><span class="tb-who">📲 ${UI.esc((Api.session() || {}).deviceName || 'تابلت')} • 👤 ${UI.esc(p.legacy ? 'صاحب المعرض' : (p.name || ''))}</span>
        <span class="tb-st ${st.cls}">${UI.esc(st.text)}</span>
        ${m === 'view' ? '<button class="tb-btn or" onclick="Tablet.unlockSheet()">🔓<span class="tb-lbl"> فتح مؤقت</span></button>' : m === 'temp' ? '<button class="tb-btn" onclick="Tablet.endTemp()">🔒<span class="tb-lbl"> اقفل الفتح</span></button>' : ''}
        <button class="tb-chipbtn" onclick="Tablet.modeSheet()" title="الجهاز ده هيشتغل إزاى؟">${chip}</button>
        <button class="tb-btn" onclick="Tablet.simple()" title="الشكل البسيط بتاع الموبايل">📱<span class="tb-lbl"> البسيط</span></button>
        <button class="tb-btn" id="tbHelp" onclick="Help.toggleAsk()" title="دوس هنا وبعدين دوس على أى زرار، يتشرح ومايتنفذش">❓<span class="tb-lbl"> اشرحلى</span></button>
        ${Me.admin() && window.TabletNotif ? `<button class="tb-btn tb-bell" onclick="TabletNotif.toggle(true)">🔔${TabletNotif.unseen() ? `<i>${TabletNotif.unseen()}</i>` : ''}</button>` : ''}`;
      if (bar._h !== html) { bar.innerHTML = html; bar._h = html; }
    },

    /* ---------------- الوضع: متابعة بس • متابعة وتعديلات ---------------- */
    modeSheet: (first) => {
      const c = Tablet.cfg() || { mode: 'view' };
      const isFull = c.mode === 'full';
      const allow = c.allow || {};
      const rows = ACTIONS.map(a => `<label class="tb-tg ${a.ready ? '' : 'soon'}"><span>${a.label}${a.ready ? '' : ' <small>⏳ التحديث الجاى</small>'}</span>
        <input type="checkbox" data-k="${a.key}" ${a.ready && allow[a.key] !== false ? 'checked' : ''} ${a.ready ? '' : 'disabled'}></label>`).join('');
      Tablet.modal(`
        <div class="tb-mh"><b>📲 الجهاز ده هيشتغل إزاى؟</b><small>${first ? 'أول مرة تفتح الشاشة الكاملة على الجهاز ده — ' : ''}الاختيار للجهاز ده بس، وتغييره بكود المدير</small></div>
        <div class="tb-mb">
          <div class="tb-opts">
            <div class="tb-opt ${!isFull ? 'sel' : ''}" data-m="view"><h4>👁️ متابعة بس</h4>نفس شاشات الكمبيوتر + الإشعارات. <b>مفيش ولا حركة تتعمل من هنا</b> — الزراير بتبان مقفولة 🔒. ولو احتجت حركة: «🔓 فتح مؤقت» بكود المدير ${UNLOCK_MIN} دقيقة.</div>
            <div class="tb-opt ${isFull ? 'sel' : ''}" data-m="full"><h4>✍️ متابعة وتعديلات</h4>كل اللى فى «متابعة بس» + الحركات المسموحة تحت. كل حركة بتتبعت لكمبيوتر المعرض وهو اللى يسجّلها بنفس القواعد، وبتتكتب باسمك.</div>
          </div>
          <div class="tb-sec">الحركات المسموحة من الجهاز ده (كل واحدة ليها مفتاح)</div>
          <div class="tb-grid">${rows}</div>
          <div class="tb-sec">🔑 كود المدير ${isFull ? '(لأى تغيير)' : '(لو اخترت «متابعة وتعديلات» أو غيّرت المفاتيح)'}</div>
          <input id="tb_pin" class="input" type="password" inputmode="numeric" autocomplete="off" placeholder="الرقم السرى بتاع المدير" style="max-width:260px;letter-spacing:6px;text-align:center">
          <div class="tb-note" id="tb_msg"></div>
        </div>
        <div class="tb-mf"><button class="btn btn-primary" id="tb_save">💾 احفظ</button><button class="btn btn-secondary" onclick="Tablet.closeModal()">${first ? 'بعدين (متابعة بس)' : 'إلغاء'}</button></div>`);
      let pick = isFull ? 'full' : 'view';
      document.querySelectorAll('.tb-opt').forEach(o => o.onclick = () => { pick = o.dataset.m; document.querySelectorAll('.tb-opt').forEach(x => x.classList.toggle('sel', x === o)); });
      document.getElementById('tb_save').onclick = async () => {
        const nAllow = {}; document.querySelectorAll('.tb-tg input[data-k]').forEach(i => { if (!i.disabled) nAllow[i.dataset.k] = i.checked; });
        const needCode = pick === 'full' || isFull || JSON.stringify(nAllow) !== JSON.stringify(Object.assign({}, allow, nAllow));
        if (needCode && !(await Tablet.checkPin(document.getElementById('tb_pin').value))) return;
        Tablet.setCfg({ mode: pick, allow: nAllow, at: new Date().toISOString(), by: (Me.get() || {}).name || '' });
        Tablet.closeModal();
        Tablet.decorate();
        UI.toast(pick === 'full' ? '✍️ الجهاز ده بقى «متابعة وتعديلات»' : '👁️ الجهاز ده بقى «متابعة بس»', 'success');
      };
      if (first && !Tablet.cfg()) Tablet.setCfg({ mode: 'view', allow: {}, at: new Date().toISOString() });
    },
    /* 🔓 فتح مؤقت من وضع المتابعة (طلب أحمد 19 ديسمبر) */
    unlockSheet: () => {
      Tablet.modal(`
        <div class="tb-mh"><b>🔓 فتح مؤقت</b><small>الجهاز «متابعة بس» — بكود المدير يتفتح ${UNLOCK_MIN} دقيقة للحركات المسموحة، وبعدها يرجع متابعة بس لوحده</small></div>
        <div class="tb-mb"><input id="tb_pin" class="input" type="password" inputmode="numeric" autocomplete="off" placeholder="الرقم السرى بتاع المدير" style="max-width:260px;letter-spacing:6px;text-align:center"><div class="tb-note" id="tb_msg"></div></div>
        <div class="tb-mf"><button class="btn btn-primary" id="tb_go">🔓 افتح ${UNLOCK_MIN} دقيقة</button><button class="btn btn-secondary" onclick="Tablet.closeModal()">إلغاء</button></div>`);
      const go = async () => {
        if (!(await Tablet.checkPin(document.getElementById('tb_pin').value))) return;
        const c = Tablet.cfg() || { mode: 'view', allow: {} };
        c.unlockUntil = Date.now() + UNLOCK_MIN * 60000;
        Tablet.setCfg(c);
        Tablet.closeModal(); Tablet.decorate();
        UI.toast(`🔓 اتفتح ${UNLOCK_MIN} دقيقة — بعدها يرجع «متابعة بس» لوحده`, 'success');
      };
      document.getElementById('tb_go').onclick = go;
      const i = document.getElementById('tb_pin'); i.focus(); i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    },
    endTemp: () => { const c = Tablet.cfg() || {}; delete c.unlockUntil; Tablet.setCfg(c); Tablet.decorate(); UI.toast('🔒 رجع «متابعة بس»', 'success'); },
    /* كود المدير: بيتأكد منه السيرفر (نفس رقم المدير اللى على الكمبيوتر) */
    checkPin: async (pin) => {
      const msg = document.getElementById('tb_msg');
      const say = (t) => { if (msg) msg.textContent = t; };
      const p = Me.get() || {};
      if (!p.legacy && p.role !== 'admin') { say('👑 لازم صاحب المعرض (المدير) يكون فاتح التطبيق باسمه'); return false; }
      if (p.legacy) return true;   // برنامج قديم من غير أسامى: الجهاز أصلاً جهاز صاحب المعرض
      if (!pin) { say('اكتب الرقم السرى'); return false; }
      try { const r = await Api.call('cloud_unlock', { p_uid: p.id, p_pin: String(pin) }); if (r && r.person) Me.set(r.person); return true; }
      catch (e) { say(e.code === 'bad-pin' ? '❌ الرقم السرى غلط' : Api.msg(e.code)); return false; }
    },
    /* 🔑 كود المدير لحركة معيّنة (بدل نوافذ الكود اللى على الكمبيوتر — السيرفر بيتأكد منه) */
    askPin: (title, sub) => new Promise((resolve) => {
      Tablet.modal(`
        <div class="tb-mh"><b>🔑 ${UI.esc(title || 'محتاجة كود المدير')}</b>${sub ? `<small>${UI.esc(sub)}</small>` : ''}</div>
        <div class="tb-mb"><input id="tb_pin" class="input" type="password" inputmode="numeric" autocomplete="off" placeholder="الرقم السرى بتاع المدير" style="max-width:260px;letter-spacing:6px;text-align:center"><div class="tb-note" id="tb_msg"></div></div>
        <div class="tb-mf"><button class="btn btn-primary" id="tb_go">✅ موافق</button><button class="btn btn-secondary" id="tb_no">إلغاء</button></div>`);
      let done = false;
      const end = (v) => { if (done) return; done = true; Tablet.closeModal(); resolve(v); };
      const go = async () => { if (await Tablet.checkPin(document.getElementById('tb_pin').value)) end(true); };
      document.getElementById('tb_go').onclick = go;
      document.getElementById('tb_no').onclick = () => end(false);
      const bg = document.getElementById('tbModal'); if (bg) bg.onclick = (e) => { if (e.target === bg) end(false); };
      const i = document.getElementById('tb_pin'); i.focus(); i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    }),
    modal: (html) => {
      Tablet.closeModal();
      const bg = document.createElement('div'); bg.id = 'tbModal'; bg.className = 'tb-modal-bg';
      bg.innerHTML = `<div class="tb-modal">${html}</div>`;
      bg.onclick = (e) => { if (e.target === bg) Tablet.closeModal(); };
      document.body.appendChild(bg);
    },
    closeModal: () => { const m = document.getElementById('tbModal'); if (m) m.remove(); },

    /* ---------------- التحديث من السيرفر ---------------- */
    _busy: false,
    refresh: async () => {
      if (Tablet._busy) return;
      Tablet._busy = true;
      const before = Data.maxSeq;
      try { await Data.refresh({ light: true }); }
      catch (e) { /* bad-token وغيره بيرجّعه لشاشة الدخول من Api.call */ }
      finally { Tablet._busy = false; }
      if (Data.maxSeq !== before) { Tablet.baseline(); Tablet.relogin(); Tablet.repaint(); }
      Tablet.paintBar();
      if (window.TabletNotif) TabletNotif.update();
    },
    /* نرسم من جديد من غير ما نقفل حاجة المستخدم فاتحها أو بيكتب فيها */
    _dirty: false,
    repaint: () => {
      const busy = document.querySelector('#hlpAsk, #hlpSpot, #hlpWin, #tbModal, .modal-overlay:not(.hidden), .modal:not(.hidden)')
        || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))
        || (document.body.dataset.page === 'sales' && SalesModule.cart && SalesModule.cart.length);
      if (busy) { Tablet._dirty = true; return; }
      Tablet._dirty = false;
      try { App.refreshAll(); } catch (e) { console.warn(e); }
    },
    timers: () => {
      ['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(ev => window.addEventListener(ev, () => { Tablet._seen = Date.now(); if (ev !== 'scroll') Tablet._tap = Date.now(); }, { passive: true, capture: true }));
      setInterval(() => { if (document.visibilityState === 'visible') Tablet.refresh(); }, 10000);
      setInterval(() => {
        const p = Me.get();
        if (p && !p.legacy && Date.now() - Tablet._seen > IDLE_MIN * 60000) return Tablet.lockNow();
        const c = Tablet.cfg() || {};
        if (c.unlockUntil && Date.now() >= c.unlockUntil) { delete c.unlockUntil; Tablet.setCfg(c); Tablet.decorate(); UI.toast('🔒 الفتح المؤقت خلص — رجع «متابعة بس»', 'warning'); }
        if (Tablet._dirty) Tablet.repaint();
        Tablet.paintBar();
      }, 15000);
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') Tablet.refresh(); });
    }
  };
  window.Tablet = Tablet;
  Tablet.neutralize();
})();
