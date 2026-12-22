/* ============================================================
   🆘 pin-recovery.js — «نسيت الرقم السرى؟» (V20.0.1)
   ============================================================
   زى الشركات الكبيرة: الرقم السرى بتاع الموظف مابيرجعش — المدير
   بيعمله رقم جديد. اللى بيرجع هو رقم **المدير**، بكود مؤقت بيوصل
   لحاجة بتاعته هو بس:

     1) 📲 كود على الواتساب — 6 أرقام بتتبعت من خط واتساب المعرض
        لرقم موبايل صاحب المعرض المتسجّل فى البرنامج (ببلاش).
     2) 🆘 كود طوارئ من EGYCODE — لو مفيش نت ولا واتساب: البرنامج
        بيطلّع «رقم طلب»، وEGYCODE بس بتطلّع منه الكود من نافذة
        الكود الخفى.
     (3) من تطبيق الموبايل — مع المرحلة 2 (الأوامر من الموبايل).

   الحماية: الكود بيخلص بعد 10 دقايق (الطوارئ 24 ساعة) • 3 محاولات
   • بيتحفظ بصمة مش الكود نفسه • كل حاجة بتتسجّل فى سجل النشاط
   (وسجل النشاط بيوصل إشعار للموبايل لو السيرفر متربط).

   رقم موبايل صاحب المعرض: إجبارى بعد أول دخول للمدير، وتغييره
   بكود المدير بس.
   ============================================================ */
const PinRecovery = {
  WA_TTL: 10 * 60 * 1000,
  EGY_TTL: 24 * 60 * 60 * 1000,
  MAX_TRIES: 3,

  /** شكل النوافذ (نفس نافذة «غيّر الرقم السرى» فى Auth) */
  _shell: (id, icon, title, body, closable) => `
    <div id="${id}" style="position:fixed;inset:0;z-index:2147483400;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px;">
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:14px;width:min(420px,100%);padding:22px;direction:rtl;position:relative;">
        ${closable ? `<button onclick="document.getElementById('${id}').remove()" style="position:absolute;top:10px;left:12px;background:none;border:none;font-size:18px;cursor:pointer;color:var(--text-secondary);">✕</button>` : ''}
        <div style="text-align:center;font-size:38px;">${icon}</div>
        <div style="text-align:center;font-weight:900;font-size:18px;margin:4px 0 12px;">${title}</div>
        ${body}
      </div>
    </div>`,

  /* ---------- رقم موبايل صاحب المعرض ---------- */
  ownerPhone: () => String((Core.get().settings || {}).ownerPhone || '').trim(),
  _digits: (p) => String(p || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, ''),
  validPhone: (p) => /^01[0125]\d{8}$/.test(PinRecovery._digits(p)),
  mask: (p) => { const d = PinRecovery._digits(p); return d.length >= 6 ? d.slice(0, 3) + '•'.repeat(d.length - 5) + d.slice(-2) : '—'; },
  _savePhone: (p) => {
    const S = Core.get(); if (!S.settings) S.settings = {};
    const old = S.settings.ownerPhone || '';
    S.settings.ownerPhone = PinRecovery._digits(p);
    Core.log(old ? 'تغيير رقم صاحب المعرض' : 'تسجيل رقم صاحب المعرض', `${old ? PinRecovery.mask(old) + ' ← ' : ''}${PinRecovery.mask(S.settings.ownerPhone)} (للطوارئ)`);
    Core.save();
  },

  /** بعد دخول المدير: لو مفيش رقم ← نافذة إجبارية */
  requireOwnerPhone: () => {
    if (typeof Auth === 'undefined' || !Auth.isAdmin || !Auth.isAdmin()) return;
    if (PinRecovery.validPhone(PinRecovery.ownerPhone()) || document.getElementById('ownerPhoneModal')) return;
    if (document.getElementById('setupWizard') || (typeof SetupWizard !== 'undefined' && SetupWizard.shouldRun())) return;   // 🪟 خطوة فى المعالج
    // لو نافذة «غيّر الرقم الافتراضى» مفتوحة نستنى لحد ما تخلص
    if (document.getElementById('pinChangeModal')) { setTimeout(PinRecovery.requireOwnerPhone, 1500); return; }
    document.body.insertAdjacentHTML('beforeend', PinRecovery._shell('ownerPhoneModal', '📱', 'رقم موبايل صاحب المعرض', `
            <p style="font-size:13.5px;line-height:1.9;margin-bottom:10px;">لو نسيت الرقم السرى فى أى يوم، البرنامج هيبعتلك <b>كود على الواتساب</b> على الرقم ده عشان ترجع تدخل.<br>
            <span style="color:var(--text-secondary);font-size:12.5px;">اكتب رقمك انت (صاحب المعرض) — مش رقم موظف. وتقدر تغيّره بعدين من الإعدادات بكود المدير.</span></p>
            <input id="ownerPhoneInput" class="form-input" inputmode="tel" placeholder="01xxxxxxxxx" style="direction:ltr;text-align:center;font-size:18px;font-weight:800;">
            <div id="ownerPhoneErr" style="color:var(--red,#dc2626);font-size:12.5px;min-height:18px;margin-top:6px;"></div>
            <button class="btn btn-primary" style="width:100%;padding:11px;" onclick="PinRecovery._submitOwnerPhone()">💾 حفظ الرقم</button>
            <button class="btn btn-secondary" style="width:100%;padding:9px;margin-top:8px;" onclick="PinRecovery.later()">⏭️ بعدين (هتسألك تانى المرة الجاية)</button>`, false));
    setTimeout(() => document.getElementById('ownerPhoneInput')?.focus(), 50);
  },
  /* 🪟 V20.1: «بعدين» — تتقفل وترجع تسأل فى الدخول الجاى */
  later: () => { document.getElementById('ownerPhoneModal')?.remove(); Core.log('رقم صاحب المعرض', 'اتأجّل (بعدين)'); },
  _submitOwnerPhone: () => {
    const v = document.getElementById('ownerPhoneInput')?.value || '';
    if (!PinRecovery.validPhone(v)) { document.getElementById('ownerPhoneErr').textContent = 'اكتب رقم موبايل مصرى صح (11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015)'; return; }
    PinRecovery._savePhone(v);
    document.getElementById('ownerPhoneModal')?.remove();
    UI.toast('✅ اتسجّل رقم صاحب المعرض — ده اللى هيوصله كود الطوارئ', 'success');
  },

  /** كارت الإعدادات: تغيير الرقم بكود المدير */
  settingsHTML: () => {
    const p = PinRecovery.ownerPhone();
    return `<div class="card" style="border-right:4px solid #FF6B35;">
      <h3 class="card-title">🆘 لو نسيت الرقم السرى</h3>
      <div style="font-size:13px;line-height:1.9;">رقم موبايل صاحب المعرض: <b style="direction:ltr;display:inline-block;">${p ? PinRecovery.mask(p) : '— مش متسجّل —'}</b><br>
      <span style="color:var(--text-secondary);font-size:12px;">من شاشة الدخول ← «نسيت الرقم السرى؟» ← يوصلك كود على الواتساب على الرقم ده. ولو مفيش نت: كود طوارئ من EGYCODE.</span></div>
      <button class="btn btn-secondary btn-sm" style="margin-top:8px;" onclick="PinRecovery.changeOwnerPhone()">✏️ ${p ? 'غيّر الرقم' : 'سجّل الرقم'}</button>
    </div>`;
  },
  changeOwnerPhone: async () => {
    if (!(await Auth.gate('تغيير رقم موبايل صاحب المعرض (رقم الطوارئ)'))) return;
    const v = UI.prompt ? UI.prompt('رقم موبايل صاحب المعرض الجديد (01xxxxxxxxx):', PinRecovery.ownerPhone()) : window.prompt('رقم موبايل صاحب المعرض الجديد:', PinRecovery.ownerPhone());
    if (v == null) return;
    if (!PinRecovery.validPhone(v)) return UI.toast('الرقم مش صح — 11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015', 'error');
    PinRecovery._savePhone(v);
    UI.toast('✅ اتغيّر رقم صاحب المعرض', 'success');
    if (typeof App !== 'undefined' && App.renderPage) App.renderPage('settings');
  },

  /* ---------- الحالة (بصمة الكود مش الكود) ---------- */
  _st: () => { const S = Core.get(); if (!S.security) S.security = {}; return S.security; },
  _rand: (n, alphabet) => {
    const a = new Uint8Array(n);
    try { (window.crypto || crypto).getRandomValues(a); } catch (_) { for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256); }
    return Array.from(a, b => alphabet[b % alphabet.length]).join('');
  },
  _hash: (code, salt) => Auth._sha256('pinrec:' + salt + ':' + String(code).trim()),
  _admin: (uid) => (Auth.admins() || []).find(a => a.id === uid) || (Auth.admins() || [])[0] || null,

  /* ---------- 📲 كود الواتساب ---------- */
  sendWhatsApp: async (uid) => {
    const u = PinRecovery._admin(uid); if (!u) return { ok: false, error: 'مفيش حساب مدير' };
    const phone = PinRecovery.ownerPhone();
    if (!PinRecovery.validPhone(phone)) return { ok: false, error: 'مفيش رقم موبايل لصاحب المعرض متسجّل — استخدم كود الطوارئ من EGYCODE' };
    if (!window.egycode || !window.egycode.wa || !window.egycode.wa.send) return { ok: false, error: 'الواتساب متاح فى نسخة الكمبيوتر بس' };
    const code = PinRecovery._rand(6, '0123456789');
    const salt = PinRecovery._rand(8, '0123456789abcdef');
    const st = PinRecovery._st();
    st.pinRecovery = { kind: 'wa', uid: u.id, salt, h: PinRecovery._hash(code, salt), exp: Date.now() + PinRecovery.WA_TTL, tries: 0, at: new Date().toISOString() };
    Core.log('🆘 طلب استرجاع الرقم السرى', `${u.name} — كود اتبعت واتساب لـ ${PinRecovery.mask(phone)}`);
    Core.save();
    const body = `🔐 كود استرجاع الرقم السرى لبرنامج المدير: *${code}*\n\nالكود بيخلص بعد 10 دقايق.\n⚠️ لو مش انت اللى طلبته، حد بيحاول يدخل البرنامج — ماتديش الكود لحد.`;
    let r;
    try { r = await window.egycode.wa.send({ purpose: 'operations', to: UI.normalizePhone(phone), body }); }
    catch (e) { r = { ok: false, error: e && e.message }; }
    if (!r || !r.ok) {
      delete st.pinRecovery; Core.save();
      return { ok: false, error: 'الواتساب مابعتش (' + ((r && r.error) || 'مش متصل') + ') — استخدم كود الطوارئ من EGYCODE' };
    }
    return { ok: true, masked: PinRecovery.mask(phone) };
  },

  /* ---------- 🆘 كود الطوارئ من EGYCODE ---------- */
  emergencyRequest: (uid) => {
    const u = PinRecovery._admin(uid); if (!u) return null;
    const req = PinRecovery._rand(8, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
    const st = PinRecovery._st();
    st.pinRecovery = { kind: 'egy', uid: u.id, req, exp: Date.now() + PinRecovery.EGY_TTL, tries: 0, at: new Date().toISOString() };
    Core.log('🆘 طلب كود طوارئ', `${u.name} — رقم الطلب ${req}`);
    Core.save();
    return req;
  },
  /** EGYCODE بس (من نافذة الكود الخفى): رقم الطلب ← كود الطوارئ (8 أرقام) */
  emergencyCodeFor: async (req) => {
    req = String(req || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (req.length !== 8) return '';
    const hex = await License.hmac('ELMODEER-PINRESET|' + req);
    const n = parseInt(hex.slice(0, 13), 16);   // 52 بت — جوه حدود الأرقام الآمنة
    return String(n % 100000000).padStart(8, '0');
  },

  /* ---------- التحقق ---------- */
  verify: async (code) => {
    const st = PinRecovery._st(); const r = st.pinRecovery;
    if (!r) return { ok: false, error: 'مفيش طلب استرجاع — ابدأ من الأول' };
    if (Date.now() > r.exp) { delete st.pinRecovery; Core.save(); return { ok: false, error: 'الكود خلص — اطلب كود جديد' }; }
    if (r.tries >= PinRecovery.MAX_TRIES) { delete st.pinRecovery; Core.save(); return { ok: false, error: 'خلصت المحاولات — اطلب كود جديد' }; }
    const c = PinRecovery._digits(code);
    const good = r.kind === 'wa' ? PinRecovery._hash(c, r.salt) === r.h : (c.length === 8 && c === await PinRecovery.emergencyCodeFor(r.req));
    if (!good) {
      r.tries++; Core.save();
      const left = PinRecovery.MAX_TRIES - r.tries;
      Core.log('🆘 كود استرجاع غلط', `${left > 0 ? 'باقى ' + left + ' محاولة' : 'خلصت المحاولات'}`);
      if (left <= 0) { delete st.pinRecovery; Core.save(); return { ok: false, error: 'الكود غلط وخلصت المحاولات — اطلب كود جديد' }; }
      return { ok: false, error: `الكود غلط — باقى ${left} محاولة` };
    }
    r.verified = true; r.verifiedAt = Date.now(); Core.save();
    return { ok: true };
  },

  /** بعد التحقق: رقم سرى جديد للمدير */
  finish: (pin, pin2) => {
    const st = PinRecovery._st(); const r = st.pinRecovery;
    if (!r || !r.verified || Date.now() - r.verifiedAt > PinRecovery.WA_TTL) return { ok: false, error: 'لازم تكتب الكود الأول' };
    const u = PinRecovery._admin(r.uid); if (!u) return { ok: false, error: 'مفيش حساب مدير' };
    pin = Auth._normPin(pin); pin2 = Auth._normPin(pin2);
    if (!/^\d{3,8}$/.test(pin)) return { ok: false, error: 'الرقم السرى من 3 لـ 8 أرقام' };
    if (pin !== pin2) return { ok: false, error: 'الرقمين مش زى بعض' };
    if (pin === '123' || pin === '456') return { ok: false, error: 'اختار رقم غير الافتراضى' };
    if (Auth.pinTaken(pin, u.id)) return { ok: false, error: 'الرقم ده بتاع موظف تانى — اختار غيره' };
    Auth._setPin(u, pin);
    Auth._ok('login_' + u.id); Auth._ok('gate');
    delete st.pinRecovery;
    Core.log('🆘 الرقم السرى اتغيّر بالاسترجاع', `${u.name} — ${r.kind === 'wa' ? 'بكود الواتساب' : 'بكود طوارئ EGYCODE'}`);
    Core.save();
    return { ok: true, uid: u.id };
  },

  /* ============================================================
     🖥️ النافذة من شاشة الدخول
     ============================================================ */
  open: () => {
    document.getElementById('pinRecModal')?.remove();
    const admins = Auth.admins() || [];
    const phone = PinRecovery.ownerPhone();
    document.body.insertAdjacentHTML('beforeend', PinRecovery._shell('pinRecModal', '🆘', 'نسيت الرقم السرى', `
          <div id="pinRecBody">
            ${admins.length > 1 ? `<label class="form-label">حساب المدير</label><select id="pinRecUser" class="form-select" style="margin-bottom:10px;">${admins.map(a => `<option value="${a.id}">${UI.esc(a.name)}</option>`).join('')}</select>` : `<input type="hidden" id="pinRecUser" value="${admins[0] ? admins[0].id : ''}">`}
            <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">ده للمدير بس. الموظف اللى نسى رقمه: المدير يعمله رقم جديد من الإعدادات ← المستخدمين.</div>
            <button class="btn btn-primary" style="width:100%;padding:12px;margin-bottom:8px;" onclick="PinRecovery._uiWa()" ${PinRecovery.validPhone(phone) ? '' : 'disabled'}>📲 ابعتلى كود على الواتساب ${PinRecovery.validPhone(phone) ? `<span style="direction:ltr;display:inline-block;">(${PinRecovery.mask(phone)})</span>` : ''}</button>
            ${PinRecovery.validPhone(phone) ? '' : `<div style="font-size:12px;color:#b45309;margin:-4px 0 8px;">مفيش رقم موبايل لصاحب المعرض متسجّل — استخدم كود الطوارئ.</div>`}
            <button class="btn btn-secondary" style="width:100%;padding:12px;" onclick="PinRecovery._uiEgy()">🆘 كود طوارئ من EGYCODE (من غير نت)</button>
          </div>`, true));
  },
  close: () => document.getElementById('pinRecModal')?.remove(),
  _uid: () => document.getElementById('pinRecUser')?.value || '',
  _codeStep: (title, note) => {
    document.getElementById('pinRecBody').innerHTML = `
      <div style="font-size:13.5px;line-height:1.9;margin-bottom:8px;">${title}</div>
      ${note || ''}
      <input id="pinRecCode" class="form-input" inputmode="numeric" placeholder="الكود" style="direction:ltr;text-align:center;font-size:22px;font-weight:900;letter-spacing:4px;">
      <div id="pinRecErr" style="color:var(--red,#dc2626);font-size:12.5px;min-height:18px;margin-top:6px;"></div>
      <button class="btn btn-primary" style="width:100%;padding:11px;" onclick="PinRecovery._uiVerify()">تأكيد الكود</button>`;
    setTimeout(() => document.getElementById('pinRecCode')?.focus(), 50);
  },
  _uiWa: async () => {
    const b = document.getElementById('pinRecBody'); if (b) b.innerHTML = '<div style="text-align:center;padding:20px;">⏳ بيبعت الكود…</div>';
    const r = await PinRecovery.sendWhatsApp(PinRecovery._uid());
    if (!r.ok) { PinRecovery.open(); UI.toast(r.error, 'error'); return; }
    PinRecovery._codeStep(`📲 اتبعت كود من 6 أرقام على الواتساب للرقم <b style="direction:ltr;display:inline-block;">${r.masked}</b>.<br>اكتبه هنا — بيخلص بعد 10 دقايق.`);
  },
  _uiEgy: () => {
    const req = PinRecovery.emergencyRequest(PinRecovery._uid());
    if (!req) return UI.toast('مفيش حساب مدير', 'error');
    PinRecovery._codeStep(`🆘 كلّم EGYCODE وقولهم <b>رقم الطلب</b> ده، وهيدّوك كود طوارئ من 8 أرقام:`,
      `<div style="text-align:center;font-size:26px;font-weight:900;letter-spacing:5px;direction:ltr;background:var(--bg-elevated);border-radius:12px;padding:10px;margin-bottom:10px;">${req}</div>`);
  },
  _uiVerify: async () => {
    const r = await PinRecovery.verify(document.getElementById('pinRecCode')?.value || '');
    if (!r.ok) {
      const e = document.getElementById('pinRecErr'); if (e) e.textContent = r.error;
      if (/خلص|ابدأ/.test(r.error)) setTimeout(() => { PinRecovery.open(); UI.toast(r.error, 'error'); }, 900);
      return;
    }
    document.getElementById('pinRecBody').innerHTML = `
      <div style="font-size:13.5px;margin-bottom:8px;">✅ الكود صح. اختار رقم سرى جديد (3 لـ 8 أرقام):</div>
      <input id="pinRecNew1" type="password" class="form-input" inputmode="numeric" placeholder="الرقم الجديد" style="margin-bottom:8px;text-align:center;">
      <input id="pinRecNew2" type="password" class="form-input" inputmode="numeric" placeholder="اكتبه تانى" style="text-align:center;">
      <div id="pinRecErr" style="color:var(--red,#dc2626);font-size:12.5px;min-height:18px;margin-top:6px;"></div>
      <button class="btn btn-primary" style="width:100%;padding:11px;" onclick="PinRecovery._uiFinish()">💾 احفظ الرقم الجديد</button>
      <div style="font-size:11.5px;color:var(--text-secondary);margin-top:8px;">اكتبه فى ورقة وحطها فى مكان أمين.</div>`;
    setTimeout(() => document.getElementById('pinRecNew1')?.focus(), 50);
  },
  _uiFinish: () => {
    const r = PinRecovery.finish(document.getElementById('pinRecNew1')?.value, document.getElementById('pinRecNew2')?.value);
    if (!r.ok) { const e = document.getElementById('pinRecErr'); if (e) e.textContent = r.error; return; }
    PinRecovery.close();
    const sel = document.getElementById('loginUserSelect'); if (sel && [...sel.options].some(o => o.value === r.uid)) sel.value = r.uid;
    const pi = document.getElementById('loginPasswordInput'); if (pi) { pi.value = ''; pi.focus(); }
    UI.toast('✅ الرقم السرى اتغيّر — ادخل بالرقم الجديد', 'success');
  },

  /** لينك «نسيت الرقم السرى؟» تحت زرار الدخول */
  mountLink: () => {
    const btn = document.getElementById('loginBtn');
    if (!btn || document.getElementById('pinRecLink')) return;
    btn.insertAdjacentHTML('afterend', `<button type="button" id="pinRecLink" onclick="PinRecovery.open()" style="display:block;margin:10px auto 0;background:none;border:none;color:var(--primary,#FF6B35);font-weight:800;font-size:13px;cursor:pointer;text-decoration:underline;">نسيت الرقم السرى؟</button>`);
  }
};
if (typeof window !== 'undefined') {
  window.PinRecovery = PinRecovery;
  document.addEventListener('DOMContentLoaded', () => { try { PinRecovery.mountLink(); } catch (_) {} });
}
