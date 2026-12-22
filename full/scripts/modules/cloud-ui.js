/* ============================================================
   📱 cloud-ui.js — «الإعدادات ← 📱 الموبايل والتطبيق» (صورة 5)
   + شريط الجهاز الموقوف + قفل الفصل الطويل + شاشة «اتفصل» (صورة 11)
   ============================================================ */
'use strict';

const CloudUI = {
  _mode: null,          // null • 'create' • 'login'
  _qrTimer: null,
  _nameTimer: null,

  esc: (s) => (typeof UI !== 'undefined' && UI.esc) ? UI.esc(s) : String(s == null ? '' : s).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c])),
  ago: (iso) => {
    if (!iso) return '—';
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 1) return 'من ثوانى';
    if (m < 60) return 'من ' + CloudCatalog.durText(m);
    if (m < 1440) return 'من ' + CloudCatalog.durText(Math.round(m / 60) * 60);
    return 'من ' + CloudCatalog.durText(Math.round(m / 1440) * 1440);
  },
  time: (iso) => { try { return new Date(iso).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; } },

  /* ---------- الكارت فى الإعدادات ---------- */
  settingsCard: () => `
    <div class="card" id="cloudCard" style="border:2px solid #FF6B35;">
      <h3 class="card-title" style="color:#c2410c;border-bottom-color:#FF6B35;">📱 الموبايل والتطبيق</h3>
      <div id="cloudCardBody">${CloudUI.bodyHTML()}</div>
    </div>`,

  refresh: () => {
    const b = document.getElementById('cloudCardBody');
    if (b) { b.innerHTML = CloudUI.bodyHTML(); CloudUI.afterRender(); }
  },
  _qrCache: null, _devCache: '', _devAt: 0,
  _qrFresh: () => !!(CloudUI._qrCache && Date.now() - CloudUI._qrCache.t < 100000),
  afterRender: () => {
    if (CloudSync.linked()) {
      if (!CloudUI._qrTimer || !CloudUI._qrFresh()) CloudUI.loadQR();
      if (Date.now() - CloudUI._devAt > 30000) CloudUI.loadDevices();
    }
    else if (CloudUI._qrTimer) { clearInterval(CloudUI._qrTimer); CloudUI._qrTimer = null; }
  },

  bodyHTML: () => {
    if (!CloudAPI.ready()) return '<div class="text-sm" style="color:#b91c1c;font-weight:800;">إعداد السيرفر ناقص فى النسخة دى — كلّم EGYCODE.</div>';
    return CloudSync.linked() ? CloudUI.linkedHTML() : CloudUI.notLinkedHTML();
  },

  /* (أ) مش متربط */
  notLinkedHTML: () => {
    const S = Core.get();
    const mode = CloudUI._mode;
    const shopName = (S.settings && (S.settings.showroomName || S.settings.shopName)) || '';
    const inp = 'class="form-input" style="margin-top:4px;"';
    const ltr = 'class="form-input" style="margin-top:4px;direction:ltr;text-align:right;"';
    return `
      <div style="font-weight:900;font-size:17px;">☁️ اربط المعرض بالسيرفر</div>
      <p class="text-sm" style="color:var(--text-secondary);line-height:1.9;margin:4px 0 0;">المعرض بيبقى ليه <b>حساب واحد</b> على السيرفر، وكل جهاز (الكمبيوتر، التابلت، موبايلك) بيدخل عليه. الموبايل بيشتغل حتى لو الكمبيوتر مقفول.</p>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button class="btn ${mode === 'create' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;min-width:200px;font-weight:900;" onclick="CloudUI._mode='create';CloudUI.refresh()">✨ أنشئ حساب للمعرض</button>
        <button class="btn ${mode === 'login' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;min-width:200px;font-weight:900;" onclick="CloudUI._mode='login';CloudUI.refresh()">🔑 ادخل بحساب موجود</button>
      </div>
      ${mode === 'create' ? `
      <div style="border:1.5px solid #fed7aa;background:#fffbf5;border-radius:14px;padding:12px 14px;margin-top:12px;color:#0f172a;">
        <div style="font-weight:900;color:#c2410c;">✨ حساب جديد</div>
        <label class="form-label" style="margin-top:8px;">اسم المعرض</label><input id="cl_name" ${inp} value="${CloudUI.esc(shopName)}">
        <label class="form-label" style="margin-top:8px;">اسم المستخدم <span style="font-weight:600;color:#64748b;">(حروف إنجليزى صغيرة وأرقام — مش متكرر على السيرفر)</span></label>
        <input id="cl_user" ${ltr} autocomplete="off" oninput="CloudUI.checkName(this.value)"><div id="cl_user_st" style="font-size:12px;font-weight:800;min-height:18px;margin-top:3px;"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <div style="flex:1;min-width:160px;"><label class="form-label">كلمة السر</label><input id="cl_pass" type="password" ${ltr}></div>
          <div style="flex:1;min-width:160px;"><label class="form-label">تأكيد كلمة السر</label><input id="cl_pass2" type="password" ${ltr}></div>
        </div>
        <label class="form-label" style="margin-top:8px;">اسم الجهاز ده</label><input id="cl_dev" ${inp} value="${CloudUI.esc(CloudSync.deviceName())}">
        <button class="btn btn-primary w-full" style="margin-top:12px;font-weight:900;" onclick="CloudUI.doCreate()">✨ أنشئ وارفع البيانات</button>
      </div>` : ''}
      ${mode === 'login' ? `
      <div style="border:1.5px solid #cbd5e1;background:var(--bg-elevated);border-radius:14px;padding:12px 14px;margin-top:12px;">
        <div style="font-weight:900;">🔑 حساب موجود</div>
        <label class="form-label" style="margin-top:8px;">اسم المستخدم</label><input id="cl_user" ${ltr} autocomplete="off">
        <label class="form-label" style="margin-top:8px;">كلمة السر</label><input id="cl_pass" type="password" ${ltr}>
        <label class="form-label" style="margin-top:8px;">اسم الجهاز ده</label><input id="cl_dev" ${inp} value="${CloudUI.esc(CloudSync.deviceName())}">
        <button class="btn btn-primary w-full" style="margin-top:12px;font-weight:900;" onclick="CloudUI.doLogin(false)">🔑 دخول</button>
      </div>` : ''}
      <div style="font-size:12.5px;background:var(--bg-elevated);border-radius:12px;padding:10px 14px;margin-top:12px;line-height:2;">
        <b>اللى بيحصل بعد الإنشاء أو الدخول:</b><br>
        ① نسخة احتياطية على الجهاز ← ② رفع كل البيانات مرة واحدة ← ③ مطابقة الأرقام<br>
        ❌ لو أى رقم اختلف ← الربط مايتفعّلش ونقولك فين الفرق<br>
        🔒 أكواد الدخول والكود الخفى وكود تعديل الفواتير <b>مابيترفعوش</b>
      </div>`;
  },

  /* (ب) متربط */
  linkedHTML: () => {
    const m = CloudSync.state();
    const acc = m.account || {};
    const st = CloudGuard.state();
    const stLine = {
      ok: `🟢 متصل — آخر رفع ${m.lastPushAt ? CloudUI.time(m.lastPushAt) : CloudUI.time(m.lastOkAt)} • ${m.pending ? m.pending + ' حاجة مستنية' : 'مفيش حاجة مستنية'} • الأرقام متطابقة ✅`,
      offline: `🟠 النت فاصل ${CloudUI.ago(m.lastOkAt)} — البرنامج شغال عادى وهيرفع أول ما يرجع`,
      paused: '⏸️ صاحب المعرض وقّف الجهاز ده مؤقتاً — هيرفع أول ما يرجّعه',
      locked: '🔒 فاصل أكتر من الحد المسموح', revoked: '⛔ الجهاز ده اتفصل من الحساب'
    }[st] || '';
    return `
      <div style="display:flex;align-items:center;gap:10px;background:${st === 'ok' ? '#ecfdf5' : '#fffbeb'};color:#0f172a;border-radius:12px;padding:10px 14px;">
        <div style="font-size:26px;">☁️</div>
        <div style="flex:1;font-size:13px;line-height:1.8;"><b style="font-size:14.5px;">حساب المعرض: ${CloudUI.esc(acc.name || '')}</b> <span style="direction:ltr;color:#475569;">(${CloudUI.esc(acc.username || '')})</span><br>${stLine}</div>
        <button class="btn btn-secondary btn-sm" onclick="CloudUI.syncNow(this)">🔄 ارفع دلوقتى</button>
      </div>
      <div style="display:flex;gap:16px;align-items:center;margin-top:14px;flex-wrap:wrap;">
        <div id="cl_qr" style="width:170px;height:170px;flex:0 0 170px;border:6px solid #0f172a;border-radius:14px;overflow:hidden;background:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;color:#64748b;">${CloudUI._qrFresh() ? CloudUI._qrCache.svg : '⏳'}</div>
        <div style="font-size:13px;line-height:1.9;flex:1;min-width:220px;">
          <div style="font-weight:900;font-size:15px;">📷 اختصار لدخول موبايلك</div>
          افتح «المدير موبايل» ← «صوّر الكود من البرنامج» ← صوّر ده.<br>
          <span style="color:var(--text-secondary);font-size:12px;">اختيارى بدل كتابة الاسم وكلمة السر • بيتغيّر كل دقيقتين • ليك انت بس (المدير)</span><br>
          <span style="font-size:12px;">لينك التطبيق: <b style="direction:ltr;display:inline-block;">${CloudUI.esc(CloudAPI.cfg().appUrl || '')}</b></span>
        </div>
      </div>
      <div style="margin-top:14px;background:var(--bg-elevated);border-radius:12px;padding:10px 14px;font-size:13px;line-height:2.1;">
        <b>الأجهزة على الحساب</b> <span style="color:var(--text-secondary);font-size:12px;">(الإيقاف والفصل من موبايلك)</span>
        <div id="cl_devs">${CloudUI._devCache || '⏳'}</div>
      </div>
      <div style="margin-top:10px;text-align:left;"><button class="btn btn-secondary btn-sm" onclick="CloudUI.unlinkAsk()">🔌 فك ربط الجهاز ده</button></div>`;
  },

  checkName: (v) => {
    const el = document.getElementById('cl_user_st'); if (!el) return;
    v = String(v || '').trim().toLowerCase();
    if (CloudUI._nameTimer) clearTimeout(CloudUI._nameTimer);
    if (!/^[a-z0-9][a-z0-9_.]{2,29}$/.test(v)) { el.style.color = '#b45309'; el.textContent = v ? 'حروف إنجليزى صغيرة وأرقام بس (من 3 لـ 30)' : ''; return; }
    el.style.color = '#64748b'; el.textContent = '⏳ بنشوف…';
    CloudUI._nameTimer = setTimeout(async () => {
      try { const free = await CloudAPI.rpc('cloud_username_free', { p_username: v }); el.style.color = free ? '#16a34a' : '#b91c1c'; el.textContent = free ? '✓ متاح' : '✗ محجوز — اختار اسم تانى'; }
      catch (e) { el.style.color = '#b91c1c'; el.textContent = CloudAPI.msg(e.code); }
    }, 450);
  },

  _val: (id) => (document.getElementById(id) || {}).value || '',

  doCreate: async () => {
    const name = CloudUI._val('cl_name').trim(), user = CloudUI._val('cl_user').trim().toLowerCase();
    const p1 = CloudUI._val('cl_pass'), p2 = CloudUI._val('cl_pass2'), dev = CloudUI._val('cl_dev').trim();
    if (name.length < 2) return UI.toast('اكتب اسم المعرض', 'error');
    if (!/^[a-z0-9][a-z0-9_.]{2,29}$/.test(user)) return UI.toast(CloudAPI.msg('bad-username'), 'error');
    if (p1.length < 6) return UI.toast(CloudAPI.msg('weak-password'), 'error');
    if (p1 !== p2) return UI.toast('كلمتين السر مش زى بعض', 'error');
    CloudUI.progress(true);
    try {
      const r = await CloudSync.signup({ name, username: user, password: p1, deviceName: dev }, CloudUI.step);
      CloudUI.finish(r);
    } catch (e) { CloudUI.fail(e); }
  },

  doLogin: async (replace) => {
    const user = CloudUI._val('cl_user').trim().toLowerCase() || CloudUI._last.user;
    const pass = CloudUI._val('cl_pass') || CloudUI._last.pass;
    const dev = CloudUI._val('cl_dev').trim() || CloudUI._last.dev;
    if (!user || !pass) return UI.toast('اكتب اسم المستخدم وكلمة السر', 'error');
    CloudUI._last = { user, pass, dev };
    CloudUI.progress(true);
    try {
      const r = await CloudSync.login({ username: user, password: pass, deviceName: dev, replace }, CloudUI.step);
      if (r && r.needReplace) { CloudUI.progress(false); return CloudUI.askReplace(r); }
      CloudUI._last = {};
      CloudUI.finish(r);
    } catch (e) { CloudUI.fail(e); }
  },
  _last: {},

  askReplace: (r) => {
    const m = document.createElement('div');
    m.id = 'cloudReplace';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;';
    m.innerHTML = `<div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:16px;width:min(460px,100%);padding:20px;direction:rtl;line-height:1.9;">
      <div style="font-size:36px;text-align:center;">🖥️</div>
      <div style="font-weight:900;font-size:17px;text-align:center;">الحساب ده عليه كمبيوتر رئيسى تانى</div>
      <div style="font-size:13.5px;margin-top:8px;">الكمبيوتر الرئيسى دلوقتى: <b>${CloudUI.esc(r.mainName)}</b> (آخر ظهور ${CloudUI.ago(r.mainSeen)}).<br>
      الجهاز ده <b>بدل القديم</b>؟ لو قلت أيوة: القديم يتوقف، والجهاز ده مايتربطش إلا لو بياناته <b>مطابقة</b> للى على السيرفر.</div>
      <div style="display:flex;gap:8px;margin-top:14px;">
        <button class="btn btn-primary" style="flex:1;font-weight:900;" onclick="document.getElementById('cloudReplace').remove();CloudUI.doLogin(true)">أيوة، ده بدل القديم</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="document.getElementById('cloudReplace').remove();CloudUI._last={}">لأ</button>
      </div></div>`;
    document.body.appendChild(m);
  },

  /* نافذة التقدّم: نسخة ← رفع ← مطابقة */
  progress: (open) => {
    document.getElementById('cloudProg')?.remove();
    if (!open) return;
    const m = document.createElement('div');
    m.id = 'cloudProg';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;';
    m.innerHTML = `<div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:16px;width:min(440px,100%);padding:22px;direction:rtl;">
      <div style="font-weight:900;font-size:17px;margin-bottom:10px;">☁️ ربط المعرض بالسيرفر</div>
      <div id="cp_steps" style="font-size:14px;line-height:2.3;">
        <div id="cp_backup">⏳ ① نسخة احتياطية</div><div id="cp_upload" style="color:#94a3b8;">② رفع البيانات</div><div id="cp_verify" style="color:#94a3b8;">③ مطابقة الأرقام</div>
      </div>
      <div id="cp_msg" style="font-size:12.5px;color:var(--text-secondary);margin-top:8px;">ماتقفلش البرنامج لحد ما يخلص…</div>
      <div id="cp_actions"></div></div>`;
    document.body.appendChild(m);
  },
  step: (k, x) => {
    const set = (id, txt, color) => { const el = document.getElementById(id); if (el) { el.textContent = txt; el.style.color = color || ''; } };
    if (k === 'backup') set('cp_backup', '✅ ① نسخة احتياطية', '#16a34a');
    if (k === 'upload') { set('cp_backup', '✅ ① نسخة احتياطية', '#16a34a'); set('cp_upload', `⏳ ② رفع البيانات — ${x.done} من ${x.total}`); }
    if (k === 'verify') { set('cp_upload', '✅ ② رفع البيانات', '#16a34a'); set('cp_verify', '⏳ ③ مطابقة الأرقام'); }
    if (k === 'done') set('cp_verify', '✅ ③ الأرقام اتطابقت', '#16a34a');
  },
  finish: (r) => {
    const msg = document.getElementById('cp_msg'), act = document.getElementById('cp_actions');
    if (r && r.ok) {
      CloudUI._mode = null;
      if (msg) msg.innerHTML = `<b style="color:#16a34a;font-size:14px;">🎉 الربط اشتغل${r.docs != null ? ` — اترفع ${r.docs} مستند` : ''}.</b><br>دلوقتى افتح التطبيق على موبايلك وادخل بنفس الاسم وكلمة السر، أو صوّر الكود.`;
      if (act) act.innerHTML = '<button class="btn btn-primary w-full" style="margin-top:12px;font-weight:900;" onclick="CloudUI.progress(false)">تمام</button>';
      CloudUI.refresh();
      return;
    }
    const diff = (r && r.diff) || [];
    if (msg) msg.innerHTML = `<b style="color:#b91c1c;font-size:14px;">❌ الأرقام مااتطابقتش — الربط مااتفعّلش.</b><br>${diff.length ? 'الفرق فى: ' + diff.map(d => `${CloudUI.esc(d.coll)} (هنا ${d.local} • السيرفر ${d.server})`).join(' • ') : ''}<br>بياناتك على الجهاز زى ما هى. ابعت الصورة دى لـ EGYCODE.`;
    if (act) act.innerHTML = '<button class="btn btn-secondary w-full" style="margin-top:12px;" onclick="CloudUI.progress(false)">قفل</button>';
    CloudUI.refresh();
  },
  fail: (e) => {
    const msg = document.getElementById('cp_msg'), act = document.getElementById('cp_actions');
    if (!msg) { UI.toast(CloudAPI.msg(e.code || e.message), 'error'); return; }
    msg.innerHTML = `<b style="color:#b91c1c;font-size:14px;">❌ ${CloudUI.esc(CloudAPI.msg(e.code || e.message))}</b>`;
    if (act) act.innerHTML = '<button class="btn btn-secondary w-full" style="margin-top:12px;" onclick="CloudUI.progress(false)">قفل</button>';
  },

  /* الـ QR: كود جديد كل 110 ثانية طول ما الكارت ظاهر */
  loadQR: async () => {
    const draw = async () => {
      const box = document.getElementById('cl_qr');
      if (!box) { clearInterval(CloudUI._qrTimer); CloudUI._qrTimer = null; return; }
      if (CloudGuard.state() !== 'ok') { box.textContent = 'الكود بيظهر لما الجهاز يبقى متصل'; return; }
      try {
        const r = await CloudSync.pairCode();
        const url = (CloudAPI.cfg().appUrl || '') + '#pair=' + r.code;
        if (typeof qrcode === 'function') {
          const q = qrcode(0, 'M'); q.addData(url); q.make();
          const svg = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }).replace('<svg ', '<svg style="width:100%;height:100%" ');
          CloudUI._qrCache = { svg, t: Date.now() };
          box.innerHTML = svg;
        } else box.textContent = r.code;
      } catch (e) { box.textContent = CloudAPI.msg(e.code); }
    };
    if (CloudUI._qrTimer) clearInterval(CloudUI._qrTimer);
    CloudUI._qrTimer = setInterval(draw, 110000);
    draw();
  },

  loadDevices: async () => {
    const box = document.getElementById('cl_devs'); if (!box) return;
    try {
      const list = await CloudSync.devices();
      const me = CloudSync.state().deviceId;
      const icon = (k) => k === 'pc' ? '🖥️' : k === 'tablet' ? '📲' : '📱';
      const st = (d) => d.status === 'paused' ? '<span class="badge" style="background:#fef3c7;color:#92400e;">⏸️ موقوف مؤقتاً</span>'
        : '<span class="badge" style="background:#dcfce7;color:#166534;">🟢 شغال</span>';
      CloudUI._devAt = Date.now();
      box.innerHTML = CloudUI._devCache = list.map(d => `<div>${icon(d.kind)} <b>${d.id === me ? 'الكمبيوتر ده' : ''}</b> ${d.id === me ? '— ' : ''}${CloudUI.esc(d.name)}${d.main ? ' <span style="color:var(--text-secondary);font-size:12px;">(الرئيسى)</span>' : ''} — آخر ظهور ${CloudUI.ago(d.last_seen)} ${st(d)}</div>`).join('') || '—';
    } catch (e) { box.textContent = CloudAPI.msg(e.code); }
  },

  syncNow: async (btn) => {
    if (btn) btn.disabled = true;
    const r = await CloudSync.syncNow();
    if (btn) btn.disabled = false;
    UI.toast(r && r.ok !== false && !r.error ? '✅ اترفع' : ('❌ ' + CloudAPI.msg((r && (r.error || ('device-' + r.status))) || 'net')), r && r.ok !== false && !r.error ? 'success' : 'error');
    CloudUI.refresh();
  },

  unlinkAsk: async () => {
    if (!(await Auth.gate('فك ربط الجهاز ده بحساب المعرض على السيرفر', { always: true }))) return;
    await CloudSync.unlink();
    UI.toast('اتفك الربط — بياناتك على الجهاز زى ما هى', 'success');
    CloudUI.refresh();
  },

  /* ---------- الشريط والقفل (صورة 11) ---------- */
  applyGuard: (st) => {
    if (typeof document === 'undefined' || !document.body) return;
    const bar = document.getElementById('cloudBar');
    const m = CloudSync.state();
    const showBar = (html, bg) => {
      let b = document.getElementById('cloudBar');
      if (!b) { b = document.createElement('div'); b.id = 'cloudBar'; document.body.prepend(b); }
      b.style.cssText = `position:sticky;top:0;z-index:9000;background:${bg};color:#fff;padding:7px 14px;font-weight:900;font-size:13px;text-align:center;direction:rtl;`;
      b.innerHTML = html;
    };
    if (st === 'paused') showBar('⏸️ صاحب المعرض وقّف الجهاز ده مؤقتاً — البرنامج شغال عادى وهيرفع أول ما يرجّعه', '#f59e0b');
    else if (st === 'offline' && CloudGuard.offlineMin() > 10) {
      const max = CloudGuard.maxMin();
      showBar(`📶 النت فاصل ${CloudUI.ago(m.lastOkAt)} — البرنامج شغال عادى${max ? ` (الحد الأقصى ${CloudCatalog.durText(max)})` : ''}`, '#64748b');
    } else if (bar) bar.remove();

    const ov = document.getElementById('cloudLock');
    if (st === 'locked' || st === 'revoked') { if (!ov || ov.dataset.st !== st) CloudUI.showLock(st); }
    else if (ov) ov.remove();
  },

  showLock: (st) => {
    document.getElementById('cloudLock')?.remove();
    const m = CloudSync.state();
    const o = document.createElement('div');
    o.id = 'cloudLock'; o.dataset.st = st;
    o.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#0f172a;color:#fff;display:flex;align-items:center;justify-content:center;padding:20px;direction:rtl;';
    const pin = `<input id="cl_lockPin" type="password" inputmode="numeric" maxlength="8" class="form-input" placeholder="الرقم السرى للمدير" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;margin-top:12px;max-width:260px;">
      <div id="cl_lockErr" style="color:#fca5a5;font-size:12.5px;font-weight:800;min-height:20px;margin-top:6px;"></div>`;
    o.innerHTML = st === 'locked' ? `
      <div style="text-align:center;max-width:460px;">
        <div style="font-size:48px;">🔒</div>
        <div style="font-weight:900;font-size:19px;margin-top:6px;">البرنامج فاصل عن السيرفر من ${CloudCatalog.durText(Math.round(CloudGuard.offlineMin()))}</div>
        <div style="font-size:13px;opacity:.85;line-height:1.9;margin-top:6px;">صاحب المعرض محدّد إن الجهاز مايشتغلش فاصل أكتر من ${CloudCatalog.durText(CloudGuard.maxMin())}.<br>شغّل النت، أو المدير يكتب كوده عشان نكمّل مدة كمان.</div>
        ${pin}
        <div style="display:flex;gap:8px;justify-content:center;"><button class="btn btn-primary" style="font-weight:900;min-width:150px;" onclick="CloudUI.unlock()">🔑 افتح بكود المدير</button>
        <button class="btn btn-secondary" onclick="CloudSync.syncNow().then(()=>CloudGuard.check())">🔄 جرّب الاتصال</button></div>
      </div>` : `
      <div style="text-align:center;max-width:480px;">
        <div style="font-size:48px;">⛔</div>
        <div style="font-weight:900;font-size:19px;margin-top:6px;">الجهاز ده اتفصل من حساب المعرض</div>
        <div style="font-size:13px;opacity:.85;line-height:1.9;margin-top:6px;">صاحب المعرض فصله من موبايله. بياناتك على الجهاز محفوظة زى ما هى.<br>علشان يرجع: ادخل حساب المعرض من جديد.</div>
        <div style="background:#fff;color:#0f172a;border-radius:14px;padding:12px 14px;margin-top:12px;text-align:right;">
          <label class="form-label">اسم المستخدم</label><input id="cl_user" class="form-input" style="direction:ltr;text-align:right;" value="${CloudUI.esc((m.account || {}).username || '')}">
          <label class="form-label" style="margin-top:6px;">كلمة السر</label><input id="cl_pass" type="password" class="form-input" style="direction:ltr;text-align:right;">
          <input id="cl_dev" type="hidden" value="${CloudUI.esc(m.deviceName || CloudSync.deviceName())}">
          <button class="btn btn-primary w-full" style="margin-top:10px;font-weight:900;" onclick="CloudUI.relogin()">🔑 ادخل حساب المعرض</button>
        </div>
        <details style="margin-top:12px;font-size:12.5px;opacity:.9;"><summary style="cursor:pointer;">مفيش نت؟ اشتغل من غير السيرفر (كود المدير)</summary>
          ${pin}<button class="btn btn-secondary" onclick="CloudUI.workOffline()">فك الربط والشغل من غير سيرفر</button></details>
      </div>`;
    document.body.appendChild(o);
  },
  unlock: () => {
    const r = CloudGuard.unlock(CloudUI._val('cl_lockPin'));
    const err = document.getElementById('cl_lockErr');
    if (r.ok) return;
    if (err) err.textContent = r.locked ? Auth.lockMsg(r.locked) : '❌ الرقم غلط';
  },
  relogin: async () => {
    CloudUI._last = { user: CloudUI._val('cl_user').trim().toLowerCase(), pass: CloudUI._val('cl_pass'), dev: CloudUI._val('cl_dev').trim() };
    if (!CloudUI._last.user || !CloudUI._last.pass) return UI.toast('اكتب اسم المستخدم وكلمة السر', 'error');
    await CloudSync.unlink(true);
    document.getElementById('cloudLock')?.remove();
    await CloudUI.doLogin(false);
  },
  workOffline: async () => {
    const r = Auth.checkAdmin(CloudUI._val('cl_lockPin'), 'الشغل من غير سيرفر بعد فصل الجهاز');
    const err = document.getElementById('cl_lockErr');
    if (!r.admin) { if (err) err.textContent = r.locked ? Auth.lockMsg(r.locked) : '❌ الرقم غلط'; return; }
    await CloudSync.unlink();
    Core.log('ربط بالسيرفر', `${r.admin.name} فك الربط بعد ما الجهاز اتفصل (شغل من غير سيرفر)`);
    Core.save();
    document.getElementById('cloudLock')?.remove();
  }
};
if (typeof window !== 'undefined') window.CloudUI = CloudUI;
if (typeof CloudSync !== 'undefined') CloudSync.onChange(() => { try { CloudUI.refresh(); CloudGuard.check(); } catch (_) {} });
