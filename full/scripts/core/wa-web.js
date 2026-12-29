/* ============================================================
   wa-web.js — 📲 واتساب ويب جوه البرنامج (الواجهة) — V16
   ============================================================
   واتساب ويب نفسه بيترسم من Electron (electron/wa-web.js) فوق
   مربع فاضى فى الصفحة (#waHost). الملف ده:
     • بيقول لـ Electron مكان المربع ومقاسه (ومع السكرول وتغيير الحجم)
     • بيخبّيه لما تتفتح أى نافذة أو قايمة البحث — عشان مايغطيش عليها
     • بيفتح شات العميل والرسالة مكتوبة جاهزة
     • لو مفيش صفحة عميل مفتوحة ← بيفتح درج جانبى فيه واتساب
   مفيش ولا رسالة بتتبعت لوحدها من هنا — انت اللى بتدوس إرسال
   جوه واتساب. (الإرسال الآلى = الربط التلقائى "الجسر" لوحده)
   ============================================================ */
'use strict';

const WaWeb = {
  DEFAULTS: { enabled: true, zoom: 0.8, transferInfo: '', mapLink: '', linked: false, keepAlive: true, boxOpen: false },

  cfg: () => Object.assign({}, WaWeb.DEFAULTS, (Core.get().settings || {}).waWeb || {}),
  setCfg: (patch) => {
    const S = Core.get();
    S.settings.waWeb = Object.assign({}, WaWeb.cfg(), patch);
    Core.save();
    if (patch && patch.zoom != null && WaWeb.api()) WaWeb.api().zoom(S.settings.waWeb.zoom);
    if (patch && patch.enabled === false) WaWeb.detach();
    if (patch && patch.keepAlive != null && WaWeb.api() && WaWeb.api().keep) { WaWeb.api().keep(patch.keepAlive !== false); if (patch.keepAlive !== false) WaWeb.boot(); }
    return S.settings.waWeb;
  },

  api: () => (window.egycode && window.egycode.waWeb) || null,
  /* شغال فى نسخة الكمبيوتر (Electron) ومش مقفول من الإعدادات */
  available: () => !!WaWeb.api() && WaWeb.cfg().enabled !== false,

  _host: null,
  _shown: false,
  _lastB: '',
  _loop: null,
  _stLoop: null,
  _state: 'off',
  _pending: null,

  /* ---------- 📐 المربع ---------- */
  attach: (host) => {
    if (!host) return;
    WaWeb._host = host;
    if (!WaWeb.available()) return;
    if (!WaWeb._bound) {
      WaWeb._bound = true;
      const kick = () => { if (WaWeb._raf) return; WaWeb._raf = requestAnimationFrame(() => { WaWeb._raf = null; WaWeb.sync(); }); };
      window.addEventListener('scroll', kick, { passive: true, capture: true });
      window.addEventListener('resize', kick);
      document.addEventListener('visibilitychange', kick);
    }
    clearInterval(WaWeb._loop);
    WaWeb._loop = setInterval(WaWeb.sync, 250);
    clearInterval(WaWeb._stLoop);
    WaWeb._stLoop = setInterval(WaWeb.pollStatus, 2500);
    WaWeb.api().zoom(WaWeb.cfg().zoom);
    WaWeb.sync(true);
    WaWeb.pollStatus();
  },
  detach: () => {
    clearInterval(WaWeb._loop); clearInterval(WaWeb._stLoop);
    WaWeb._loop = WaWeb._stLoop = null;
    WaWeb._host = null;
    WaWeb._hide();
  },
  _hide: () => {
    if (WaWeb._shown && WaWeb.api()) WaWeb.api().hide();
    WaWeb._shown = false; WaWeb._lastB = '';
    document.documentElement.classList.remove('wa-view-on');
  },

  /* حاجة مفتوحة فوق الصفحة؟ (نافذة • قايمة البحث • البرنامج متصغّر) */
  _blocked: () => {
    if (document.hidden) return true;
    if (typeof Calc !== 'undefined' && Calc.isOpen && Calc.isOpen()) return true;   // 🧮 الآلة الحاسبة لازم تبان فوق
    const gd = document.getElementById('gsDrop');
    if (gd && gd.style.display === 'block') return true;
    if (document.documentElement.classList.contains('modal-open')) return true;
    // فورى (من غير ما نستنى مراقب FocusFix)
    const isOpen = (typeof FocusFix !== 'undefined' && FocusFix._isOpen) ? FocusFix._isOpen : (m) => !m.classList.contains('hidden');
    return [...document.querySelectorAll('.modal-overlay, #setupWizard')].some(isOpen);
  },
  _rect: () => {
    const h = WaWeb._host;
    if (!h || !h.isConnected || !h.offsetParent) return null;
    const r = h.getBoundingClientRect();
    const bar = document.getElementById('gsBar');
    let top = Math.max(r.top, bar && bar.offsetParent ? bar.getBoundingClientRect().bottom : 0, 0);
    let bottom = Math.min(r.bottom, window.innerHeight);
    let left = Math.max(r.left, 0), right = Math.min(r.right, window.innerWidth);
    /* 📜 V19.7: واتساب مرسوم فوق الصفحة (مش جواها) — فلو المربع جوه حاجة
       بتعمل سكرول، لازم نقصّه على قد الجزء الظاهر منها بس، وإلا بيترسم
       فوق الكروت والعناوين وهو برّه مكانه. */
    for (let p = h.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflowY === 'visible' && cs.overflowX === 'visible') continue;
      const pr = p.getBoundingClientRect();
      top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom);
      left = Math.max(left, pr.left); right = Math.min(right, pr.right);
    }
    const w = right - left, hh = bottom - top;
    if (w < 220 || hh < 120) return null;
    // fw و fh = مقاس المربع كامل (مش الجزء الظاهر بس) ← الزووم بيتحسب منه فمايتغيّرش مع السكرول
    return { x: left, y: top, w, h: hh, fw: Math.round(r.width), fh: Math.round(r.height) };
  },
  sync: (force) => {
    if (!WaWeb.available() || !WaWeb._host) return WaWeb._shown && WaWeb._hide();
    const b = WaWeb._blocked() ? null : WaWeb._rect();
    if (!b) return WaWeb._shown && WaWeb._hide();
    const sig = [b.x, b.y, b.w, b.h].map(Math.round).join(',');
    if (!WaWeb._shown) { WaWeb.api().show(b); WaWeb._shown = true; WaWeb._lastB = sig; document.documentElement.classList.add('wa-view-on'); }
    else if (force || sig !== WaWeb._lastB) { WaWeb.api().bounds(b); WaWeb._lastB = sig; }
  },

  /* ---------- 🟢 الحالة ---------- */
  STATES: {
    off: ['⚪', 'واتساب المعرض مش مفتوح'],
    loading: ['🟡', 'واتساب المعرض بيحمّل…'],
    qr: ['🟠', 'اربط واتساب المعرض: واتساب على الموبايل ← ⋮ ← الأجهزة المرتبطة ← ربط جهاز ← امسح الكود'],
    ready: ['🟢', 'واتساب المعرض — متصل جوه البرنامج']
  },
  pollStatus: async () => {
    if (!WaWeb.available()) return;
    try {
      const r = await WaWeb.api().status();
      const st = (r && r.state) || 'off';
      if (st !== WaWeb._state) {
        WaWeb._state = st;
        if (st === 'ready' && !WaWeb.cfg().linked) WaWeb.setCfg({ linked: true });
        if (st === 'qr') WaWeb._unlinked();
        document.dispatchEvent(new CustomEvent('waweb:state', { detail: st }));
      }
      WaWeb._paintState();
    } catch (_) {}
  },
  _paintState: () => {
    const el = document.getElementById('waState'); if (!el) return;
    let [ic, txt] = WaWeb.STATES[WaWeb._state] || WaWeb.STATES.off;
    // V19.7: ده مربع الشات بس — الربط التلقائى جهاز تانى. لو شغال، نقول كده عشان محدش يتلخبط
    if (WaWeb._state === 'qr' && UI.waBridgeReady && UI.waBridgeReady()) txt = 'مربع الشات مش مربوط (جهاز تانى) — الكروت بتتبعت من الربط التلقائى';
    el.innerHTML = `<span>${ic}</span> ${UI.esc(txt)}`;
    el.dataset.state = WaWeb._state;
  },

  /* ---------- 📶 V19.7: شغال دايماً ---------- */
  /* أول ما البرنامج يفتح: واتساب بيتحمّل مخفى فى الخلفية ويفضل متصل —
     فلما تفتح صفحة عميل تلاقيه جاهز، ولو اتفك من الموبايل تعرف على طول. */
  boot: () => {
    if (!WaWeb.available() || !WaWeb.api().warm) return;
    const c = WaWeb.cfg();
    try { WaWeb.api().keep(c.keepAlive !== false); } catch (_) {}
    if (c.keepAlive === false) return;
    if (typeof Demo !== 'undefined' && Demo.active && Demo.active()) return;
    clearTimeout(WaWeb._bootT);
    // بعد ما البرنامج يخلص فتح (مانزاحمش أول شاشة)
    WaWeb._bootT = setTimeout(() => { try { WaWeb.api().warm(); } catch (_) {} }, 8000);
    if (!WaWeb._watch) WaWeb._watch = setInterval(WaWeb._bgCheck, 60000);
  },
  _bgCheck: async () => {
    if (!WaWeb.available() || WaWeb._stLoop || WaWeb.cfg().keepAlive === false) return;   // المربع مفتوح ← الفحص العادى شغال
    try {
      const r = await WaWeb.api().status();
      const st = (r && r.state) || 'off';
      if (st === 'off') { WaWeb.api().warm(); return; }   // اتقفل لأى سبب ← يرجع
      if (st !== WaWeb._state) { WaWeb._state = st; document.dispatchEvent(new CustomEvent('waweb:state', { detail: st })); }
      if (st === 'ready' && !WaWeb.cfg().linked) WaWeb.setCfg({ linked: true });
      if (st === 'qr') WaWeb._unlinked();
    } catch (_) {}
  },
  /* كان مربوط وبقى بيطلب QR ← اتفك من الموبايل: نقول مرة واحدة */
  _unlinked: () => {
    if (!WaWeb.cfg().linked) return;
    WaWeb.setCfg({ linked: false });
    if (typeof Core !== 'undefined' && Core.log) Core.log('واتساب المعرض', 'اتفك الربط — محتاج QR');
    if (typeof UI !== 'undefined') UI.toast('📵 واتساب المعرض اتفك من الموبايل — افتح صفحة أى عميل وامسح الكود من جديد', 'warning');
  },

  /* ---------- 💬 افتح شات ---------- */
  openChat: (phone, text, ctx) => {
    ctx = ctx || {};
    if (typeof Demo !== 'undefined' && Demo.active()) { UI.toast('🧪 وضع تجريبى — الواتساب متوقف', 'warning'); return false; }
    const num = UI.normalizePhone(phone);
    if (!UI.isValidPhone(num)) { UI.toast('📵 رقم الموبايل مش مظبوط', 'error'); return false; }
    if (!WaWeb.available()) {
      UI.openExternal(`https://wa.me/${num}?text=${encodeURIComponent(text || '')}`);
      UI.toast('اتفتح واتساب برّه — واتساب جوه البرنامج بيشتغل فى نسخة الكمبيوتر', 'info');
      return true;
    }
    // صفحة العميل ده مفتوحة؟ ← جوه المربع بتاعها. غير كده ← الدرج الجانبى
    const onPage = typeof PersonPage !== 'undefined' && PersonPage.active() && ctx.customerId && PersonPage._id === ctx.customerId && document.getElementById('waHost');
    if (!onPage) WaWeb.drawer(ctx.name);
    WaWeb.api().open(num, text || '');
    WaWeb._state = 'loading'; WaWeb._paintState();
    UI.toast('💬 الشات بيتفتح والرسالة مكتوبة — راجعها ودوس إرسال جوه واتساب', 'success');
    return true;
  },

  /* 📎 V20.6: افتح الشات واستنى لحد ما خانة الكتابة تظهر ← الملف يتلزق لوحده، ويفضل «إرسال».
     لو الشات مافتحش (مش مربوط أو النت بطىء) ← بنفتح مكان الملف عشان يتسحب بالإيد */
  _fileJob: 0,
  FILE_WAIT_MS: 45000,
  openChatWithFile: (phone, text, path, ctx) => {
    if (!WaWeb.openChat(phone, text, ctx)) return false;
    const job = ++WaWeb._fileJob, end = Date.now() + WaWeb.FILE_WAIT_MS, api = WaWeb.api();
    const byHand = () => {
      if (window.egycode && window.egycode.showItem) window.egycode.showItem(path);
      UI.toast('📄 الملف جاهز وفتحتلك مكانه — اسحبه وافلته فى الشات', 'info');
    };
    const tick = async () => {
      if (job !== WaWeb._fileJob) return;                      // اتبعتت رسالة تانية بعدها
      let r = null; try { r = api.chatReady ? await api.chatReady() : null; } catch (_) {}
      if (job !== WaWeb._fileJob) return;
      if (r && r.ready) return (await WaWeb.attachFile(path)) || byHand();
      if (!r || r.state === 'qr' || Date.now() > end) return byHand();
      setTimeout(tick, 700);
    };
    setTimeout(tick, 1500);   // الصفحة القديمة تلحق تتقفل
    return true;
  },

  /* 📎 حط ملف فى الشات المفتوح (لصق) */
  attachFile: async (path) => {
    if (!WaWeb.available() || !path) return false;
    const r = await WaWeb.api().attach(path);
    if (r && r.pasted) { UI.toast('📎 الملف اتحط فى الشات — دوس إرسال جوه واتساب', 'success'); return true; }
    if (r && r.copied) { UI.toast('📋 الملف اتنسخ — دوس Ctrl+V جوه الشات', 'info'); return true; }
    UI.toast('📄 اسحب الملف بإيدك وافلته فى الشات', 'info');
    return false;
  },

  /* ---------- 🗂️ درج جانبى (لما مفيش صفحة عميل) ---------- */
  drawer: (title) => {
    let d = document.getElementById('waDrawer');
    if (!d) {
      d = document.createElement('div');
      d.id = 'waDrawer';
      d.className = 'hide-print';
      d.innerHTML = `<div class="wad-bar"><b id="waState" data-state="${WaWeb._state}">📲 واتساب المعرض</b><span id="wadTitle"></span>
          <button class="btn btn-secondary btn-sm" onclick="WaWeb.closeDrawer()">✕ قفل</button></div>
        <div id="waDrawerHost" class="wab-host"><div class="wab-ph">⏳ واتساب بيحمّل…</div></div>`;
      document.body.appendChild(d);
    }
    const t = document.getElementById('wadTitle'); if (t) t.textContent = title ? ` — ${title}` : '';
    WaWeb._prevHost = WaWeb._host && WaWeb._host.id !== 'waDrawerHost' ? WaWeb._host : null;
    WaWeb.attach(document.getElementById('waDrawerHost'));
    WaWeb._paintState();
  },
  closeDrawer: () => {
    document.getElementById('waDrawer')?.remove();
    const prev = WaWeb._prevHost; WaWeb._prevHost = null;
    if (prev && prev.isConnected) WaWeb.attach(prev); else WaWeb.detach();
  },

  /* ---------- ⚙️ الإعدادات ---------- */
  settingsHTML: () => {
    const c = WaWeb.cfg();
    const bridge = typeof WhatsApp !== 'undefined' ? WhatsApp.cfg().enabled : false;
    const desk = !!WaWeb.api();
    const sw = (on, fn) => `<label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="${fn}"><span class="slider"></span></label>`;
    return `
      <p class="text-sm text-gray-500 mb-3">واتساب المعرض بيتفتح جوه صفحة العميل نفسها — من غير متصفح. وتقدر تسيب الربط التلقائى (الجسر) شغال للرسايل اللى بتتبعت لوحدها، أو تقفله.</p>
      ${desk ? '' : '<div class="p-3 rounded mb-3" style="background:#fff7ed;color:#9a3412;font-weight:700;font-size:13px;">⚠️ الحاجات دى بتشتغل فى نسخة الكمبيوتر بس</div>'}
      <div class="perm-row">
        <div class="perm-info"><span class="perm-name">💬 واتساب جوه البرنامج</span><span class="perm-desc">مربع واتساب ويب فى صفحة كل عميل ومورد + الكروت السريعة. بيتربط بالـ QR مرة واحدة.</span></div>
        ${sw(c.enabled !== false, 'WaWeb.setCfg({enabled:this.checked});SettingsModule.render()')}
      </div>
      <div class="perm-row">
        <div class="perm-info"><span class="perm-name">📶 واتساب شغال دايماً</span><span class="perm-desc">واتساب المعرض بيفتح مخفى فى الخلفية من أول ما البرنامج يفتح ويفضل متصل، ولو وقع بيرجع لوحده، ولو اتفك من الموبايل بيقولك على طول. لو الجهاز ضعيف جداً اقفله.</span></div>
        ${sw(c.keepAlive !== false, 'WaWeb.setCfg({keepAlive:this.checked})')}
      </div>
      <div class="perm-row">
        <div class="perm-info"><span class="perm-name">🤖 الربط التلقائى (الجسر)</span><span class="perm-desc">بيبعت الرسايل التلقائية لوحده (مواعيد الآجل، الفواتير…). لو قفلته: مفيش ولا رسالة بتخرج لوحدها، والتلقائى بيبقى مهمة فى لوحة التحكم تبعتها بدوسة.</span></div>
        ${sw(bridge, 'WaWeb.setBridge(this.checked)')}
      </div>
      <div class="grid grid-cols-2 gap-3 mt-3">
        <div><label class="form-label">🔍 حجم واتساب جوه المربع</label>
          <select class="form-select" onchange="WaWeb.setCfg({zoom:parseFloat(this.value)})">
            ${[[0.65, 'صغير جداً'], [0.75, 'صغير'], [0.8, 'عادى'], [0.9, 'كبير'], [1, 'كبير جداً']].map(([v, l]) => `<option value="${v}" ${Math.abs(c.zoom - v) < 0.01 ? 'selected' : ''}>${l}</option>`).join('')}
          </select></div>
        <div><label class="form-label">📍 لينك لوكيشن المعرض (جوجل ماب)</label>
          <input class="form-input" dir="ltr" value="${UI.esc(c.mapLink || '')}" placeholder="https://maps.app.goo.gl/…" onchange="WaWeb.setCfg({mapLink:this.value.trim()})"></div>
      </div>
      <label class="form-label mt-3">💳 أرقام التحويل بتاعة المعرض (بتتبعت من كارت "أرقام التحويل")</label>
      <textarea class="form-input" rows="3" placeholder="فودافون كاش: 010…&#10;إنستا باى: name@instapay" onchange="WaWeb.setCfg({transferInfo:this.value.trim()})">${UI.esc(c.transferInfo || '')}</textarea>
      ${desk ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;">
        <button class="btn btn-secondary btn-sm" onclick="WaWeb.api().reload();UI.toast('↻ واتساب بيحمّل من جديد','info')">↻ حمّل واتساب من جديد</button>
        <button class="btn btn-danger btn-sm" onclick="WaWeb.logout()">🚪 فك ربط واتساب جوه البرنامج</button></div>` : ''}`;
  },
  setBridge: async (on) => {
    if (typeof WhatsApp !== 'undefined') WhatsApp.setCfg({ enabled: !!on });
    const a = window.egycode && window.egycode.wa && window.egycode.wa.setAuto;
    if (a) { try { await a(!!on); } catch (_) {} }
    Core.log('الربط التلقائى للواتساب', on ? 'اتشغّل' : 'اتقفل');
    UI.toast(on ? '🤖 الربط التلقائى اشتغل' : '⏸️ الربط التلقائى اتقفل — الرسايل التلقائية هتبقى مهام بدوسة', on ? 'success' : 'info');
  },
  /* أول ما البرنامج يفتح: نقول لـ Electron حالة المفتاح (عشان الجسر مايشتغلش لو مقفول) */
  syncBridge: () => {
    try {
      const a = window.egycode && window.egycode.wa && window.egycode.wa.setAuto;
      if (a && typeof WhatsApp !== 'undefined') a(!!WhatsApp.cfg().enabled);
    } catch (_) {}
  },
  logout: async () => {
    if (!UI.confirm('فك ربط واتساب المعرض من جوه البرنامج؟\nهتحتاج تمسح الـ QR تانى عشان تستخدمه.')) return;
    if (WaWeb.api()) await WaWeb.api().logout();
    WaWeb.setCfg({ linked: false });
    UI.toast('🚪 اتفك الربط', 'success');
  }
};

if (typeof window !== 'undefined') window.WaWeb = WaWeb;
