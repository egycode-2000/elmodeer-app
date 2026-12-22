/* ============================================================
   setup-wizard.js — معالج أول تشغيل
   ============================================================
   أول مرة المدير يدخل على برنامج فاضى، بيمشى معاه خطوة خطوة:
     1. اسم المعرض ورقمه
     2. 🔐 رقم سرى جديد بدل 123 (إجبارى)
     3. 🆘 رقم موبايل صاحب المعرض للطوارئ (إجبارى)
     4. طرق الدفع
     5. طريقة العرض (خطوات بسيطة ولا شاشة واحدة)
     6. ربط الواتساب
     7. 📱 المدير موبايل (حساب المعرض)
     8. أول أصناف
   🪟 V20.1: بدل ما كل حاجة تطلع فى نافذة لوحدها فوق بعض — كله هنا.
   لو خرجت عشان تربط حاجة، المعالج بيرجع من نفس الخطوة.
   ============================================================ */
'use strict';

const SetupWizard = {
  step: 1,
  TOTAL: 8,
  TITLES: ['اسم المعرض', 'رقمك السرى', 'رقم الطوارئ', 'طرق الدفع', 'طريقة العرض', 'الواتساب', 'المدير موبايل', 'أول أصناف'],

  shouldRun: () => {
    const S = Core.get();
    if (S.settings.setupDone) return false;
    if (typeof Demo !== 'undefined' && Demo.active()) return false;
    if (typeof Auth !== 'undefined' && !Auth.isAdmin()) return false;
    return !(S.inventory || []).length && !(S.invoices || []).length;
  },

  maybeStart: () => { if (SetupWizard.shouldRun()) setTimeout(() => SetupWizard.open(Core.get().settings.setupStep || 1), 700); },
  /* خروج مؤقت عشان يربط حاجة (واتساب، الموبايل) ← يرجع للخطوة اللى بعدها */
  leave: (fn) => {
    SetupWizard._save(); Core.get().settings.setupStep = Math.min(SetupWizard.TOTAL, SetupWizard.step + 1); Core.save(); SetupWizard.close();
    try { fn(); } catch (e) { console.warn(e); }
    SetupWizard._pill();
  },
  /* زرار صغير تحت يرجّعك للمعالج من نفس المكان */
  _pill: () => {
    document.getElementById('swResume')?.remove();
    const st = Core.get().settings.setupStep; if (!st || Core.get().settings.setupDone) return;
    const b = document.createElement('button');
    b.id = 'swResume'; b.type = 'button';
    b.style.cssText = 'position:fixed;bottom:24px;right:50%;transform:translateX(50%);z-index:2147483000;background:#16a34a;color:#fff;border:none;border-radius:999px;padding:11px 20px;font-weight:900;font-family:inherit;font-size:14px;box-shadow:0 10px 30px rgba(0,0,0,.25);cursor:pointer;';
    b.textContent = `🧭 كمّل معالج البداية (خطوة ${st} من ${SetupWizard.TOTAL})`;
    b.onclick = () => { b.remove(); SetupWizard.open(st); };
    document.body.appendChild(b);
  },

  open: (step) => { document.getElementById('swResume')?.remove(); SetupWizard.step = step || 1; SetupWizard._paint(); },
  close: () => document.getElementById('setupWizard')?.remove(),

  finish: () => {
    const S = Core.get();
    if (SetupWizard._pinNeeded() || !SetupWizard._phoneOk()) { SetupWizard.step = SetupWizard._pinNeeded() ? 2 : 3; SetupWizard._paint(); return UI.toast('⚠️ الخطوة دى لازم تتعمل عشان أمان المعرض', 'warning'); }
    S.settings.setupDone = true;
    delete S.settings.setupStep;
    Core.log('معالج البداية', 'خلص');
    Core.save();
    SetupWizard.close();
    UI.toast('🎉 البرنامج جاهز — بالتوفيق', 'success');
    if (typeof DashboardModule !== 'undefined') DashboardModule.render();
  },

  _pinNeeded: () => !!(typeof Auth !== 'undefined' && Auth.user && Auth.user.mustChange),
  _phoneOk: () => typeof PinRecovery === 'undefined' || PinRecovery.validPhone(PinRecovery.ownerPhone()),
  _err: (t) => { const e = document.getElementById('sw_err'); if (e) e.textContent = t; return false; },
  /* الخطوات الإجبارية: لازم تتعمل قبل «التالى» */
  _check: () => {
    const v = (id) => document.getElementById(id)?.value || '';
    if (SetupWizard.step === 2 && SetupWizard._pinNeeded()) {
      const a = Auth._normPin(v('sw_p1')), b = Auth._normPin(v('sw_p2'));
      if (!/^\d{3,8}$/.test(a)) return SetupWizard._err('اكتب رقم من 3 لـ 8 أرقام');
      if (a !== b) return SetupWizard._err('الرقمين مش زى بعض');
      if (a === '123' || a === '456') return SetupWizard._err('اختار رقم غير الافتراضى (123)');
      const r = Auth.updateUser(Auth.user.id, { pin: a });
      if (!r.ok) return SetupWizard._err(r.msg);
      UI.toast('✅ الرقم السرى اتغيّر', 'success');
    }
    if (SetupWizard.step === 3 && !SetupWizard._phoneOk()) {
      if (!PinRecovery.validPhone(v('sw_owner'))) return SetupWizard._err('اكتب رقم موبايل مصرى صح (11 رقم يبدأ بـ 010 أو 011 أو 012 أو 015)');
      PinRecovery._savePhone(v('sw_owner'));
    }
    return true;
  },

  next: () => {
    if (!SetupWizard._check()) return;
    SetupWizard._save();
    if (SetupWizard.step >= SetupWizard.TOTAL) return SetupWizard.finish();
    SetupWizard.step++;
    SetupWizard._paint();
  },
  back: () => { SetupWizard._save(); SetupWizard.step = Math.max(1, SetupWizard.step - 1); SetupWizard._paint(); },

  _save: () => {
    const S = Core.get();
    const v = (id) => document.getElementById(id)?.value;
    if (SetupWizard.step === 1) {
      const n = (v('sw_name') || '').trim();
      if (n) S.settings.showroomName = n;
      const ph = (v('sw_phone') || '').trim();
      const ad = (v('sw_addr') || '').trim();
      if (typeof Brand !== 'undefined') Brand.setCfg({ phone: ph, address: ad, showAddress: !!ad });
      const sn = document.getElementById('sidebarShowroomName'); if (sn && n) sn.innerText = n;
    }
    Core.save();
  },

  togglePM: (id, on) => { if (typeof PayMethods !== 'undefined') { PayMethods.toggleActive(id, on); Core.save(); } },
  setMode: (m) => { Core.get().settings.uiMode = m; Core.save(); SetupWizard._paint(); },

  _big: (label, sub, onclick, active) => `
    <button type="button" onclick="${onclick}" style="flex:1;min-width:150px;padding:16px 10px;border-radius:14px;cursor:pointer;font-family:inherit;
      border:2.5px solid ${active ? '#16a34a' : 'var(--border,#e5e7eb)'};background:${active ? 'rgba(22,163,74,.1)' : 'var(--bg-elevated,#f8fafc)'};color:inherit;">
      <div style="font-weight:900;font-size:16px;">${label}</div><div style="font-size:12px;color:var(--text-secondary);margin-top:4px;line-height:1.6;">${sub}</div></button>`,

  _body: () => {
    const S = Core.get();
    const st = SetupWizard.step;
    if (st === 1) {
      const b = (typeof Brand !== 'undefined') ? Brand.cfg() : {};
      return `
        <div style="font-size:22px;font-weight:900;">👋 أهلاً بيك! اسم المعرض إيه؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;">ده اللى هيظهر فى الفواتير ورسايل الواتساب</div>
        <input id="sw_name" class="form-input" style="font-size:18px;padding:13px;" value="${UI.esc(S.settings.showroomName || '')}" placeholder="مثلاً: معرض النور">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3">
          <input id="sw_phone" class="form-input" placeholder="📞 رقم المعرض" value="${UI.esc(b.phone || '')}" style="direction:ltr;text-align:left;">
          <input id="sw_addr" class="form-input" placeholder="📍 العنوان (اختيارى)" value="${UI.esc(b.address || '')}">
        </div>`;
    }
    if (st === 2) {
      if (!SetupWizard._pinNeeded()) return SetupWizard._done('🔐 رقمك السرى', 'رقمك السرى اتغيّر قبل كده — تمام.');
      return `
        <div style="font-size:22px;font-weight:900;">🔐 اختار رقمك السرى</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;line-height:1.8;">انت داخل بالرقم الافتراضى <b>123</b> وأى حد يعرفه. اختار رقم جديد من 3 لـ 8 أرقام.<br>
          <b>نفس الرقم ده</b> هتفتح بيه «المدير موبايل» من موبايلك بعدين.</div>
        <input id="sw_p1" type="password" inputmode="numeric" maxlength="8" class="form-input" placeholder="الرقم الجديد" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;margin-bottom:8px;">
        <input id="sw_p2" type="password" inputmode="numeric" maxlength="8" class="form-input" placeholder="اكتبه تانى" style="text-align:center;font-size:20px;letter-spacing:6px;direction:ltr;">`;
    }
    if (st === 3) {
      if (SetupWizard._phoneOk()) return SetupWizard._done('🆘 رقم الطوارئ', `رقم موبايل صاحب المعرض متسجّل: <b style="direction:ltr;display:inline-block;">${PinRecovery.mask(PinRecovery.ownerPhone())}</b>`);
      return `
        <div style="font-size:22px;font-weight:900;">🆘 رقم موبايلك (للطوارئ)</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;line-height:1.8;">لو نسيت الرقم السرى فى أى يوم، البرنامج هيبعتلك <b>كود على الواتساب</b> على الرقم ده.<br>اكتب رقمك انت (صاحب المعرض) — مش رقم موظف.</div>
        <input id="sw_owner" class="form-input" inputmode="tel" placeholder="01xxxxxxxxx" style="direction:ltr;text-align:center;font-size:18px;font-weight:800;">`;
    }
    if (st === 4) {
      return `
        <div style="font-size:22px;font-weight:900;">💳 بتستلم فلوس إزاى؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;">علّم اللى بتستخدمه — الكاش دايماً شغال</div>
        ${(typeof PayMethods !== 'undefined' ? PayMethods.all() : []).map(m => `
          <label style="display:flex;align-items:center;gap:10px;padding:11px 12px;border:1.5px solid var(--border,#e5e7eb);border-radius:12px;margin-bottom:7px;cursor:pointer;font-weight:800;font-size:15px;">
            <input type="checkbox" ${m.active ? 'checked' : ''} ${m.system ? 'disabled' : ''} onchange="SetupWizard.togglePM('${m.id}', this.checked)" style="width:20px;height:20px;">
            <span style="font-size:20px;">${m.icon}</span> ${UI.esc(m.name)}</label>`).join('')}`;
    }
    if (st === 5) {
      const mode = S.settings.uiMode === 'pro' ? 'pro' : 'simple';
      return `
        <div style="font-size:22px;font-weight:900;">🧭 تحب البرنامج يشتغل إزاى؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;">تقدر تغيّرها بعدين فى أى وقت</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          ${SetupWizard._big('🧭 خطوات بسيطة', 'سؤال واحد فى كل شاشة بزراير كبيرة — مناسب لو أول مرة', "SetupWizard.setMode('simple')", mode === 'simple')}
          ${SetupWizard._big('⚡ شاشة واحدة', 'كل الخانات مع بعض — أسرع لو متعوّد على البرامج', "SetupWizard.setMode('pro')", mode === 'pro')}
        </div>`;
    }
    if (st === 6) {
      return `
        <div style="font-size:22px;font-weight:900;">📲 تربط رقم الواتساب؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;line-height:1.8;">
          عشان الفواتير والتذكيرات تتبعت للعميل من جوه البرنامج. هتصوّر كود QR من موبايلك مرة واحدة بس.</div>
        <button class="btn w-full" style="background:#25D366;color:#fff;border:none;font-weight:900;font-size:16px;padding:13px;"
                onclick="SetupWizard.leave(() => DashboardModule.nav('whatsapp'))">📲 اربط دلوقتى</button>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:8px;">أو دوس "التالى" وتربطه بعدين من شاشة الواتساب — ولما تخلص الربط، المعالج هيكمّل معاك.</div>`;
    }
    if (st === 7) {
      const linked = typeof CloudSync !== 'undefined' && CloudSync.linked();
      if (linked) return SetupWizard._done('📱 المدير موبايل', `المعرض متربط بحساب «${UI.esc((CloudSync.state().account || {}).name || '')}» — افتح التطبيق على موبايلك.`);
      return `
        <div style="font-size:22px;font-weight:900;">📱 معرضك فى جيبك؟</div>
        <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 12px;line-height:1.9;">
          «المدير موبايل» بيوريك المبيعات والخزنة والعملاء من أى مكان، ويبعتلك إشعار بأى حاجة مهمة.<br>
          ① هتعمل <b>حساب المعرض</b> مرة واحدة من هنا (اسم مستخدم وكلمة سر).<br>
          ② على الموبايل: صوّر الكود أو ادخل بالحساب.<br>
          ③ بعد كده كل واحد بيفتح باسمه و<b>نفس رقمه السرى</b> اللى على الكمبيوتر.</div>
        <button class="btn w-full" style="background:#FF6B35;color:#fff;border:none;font-weight:900;font-size:16px;padding:13px;"
                onclick="SetupWizard.leave(() => { App.renderPage('settings'); SettingsModule.openCard('الموبايل والتطبيق'); })">📱 اعمل حساب المعرض دلوقتى</button>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:8px;">أو دوس "التالى" وتعمله بعدين من الإعدادات ← 📱 الموبايل والتطبيق</div>`;
    }
    return `
      <div style="font-size:22px;font-weight:900;">📦 ضيف أول أصناف</div>
      <div style="font-size:13px;color:var(--text-secondary);margin:4px 0 14px;line-height:1.8;">
        ضيف الأصناف اللى بتشتغل فيها — حتى لو مش عندك منها دلوقتى. لكل صنف: اسمه، بيتباع إزاى (قطعة/كيلو/كرتونة)، وسعره.</div>
      <div style="font-size:14px;font-weight:800;margin-bottom:10px;">عندك دلوقتى: ${(S.inventory || []).length} صنف</div>
      <button class="btn w-full" style="background:#16a34a;color:#fff;border:none;font-weight:900;font-size:16px;padding:13px;"
              onclick="ItemForm.open(null,{onSaved:()=>SetupWizard._paint()})">➕ ضيف صنف</button>`;
  },

  _done: (title, msg) => `
      <div style="font-size:22px;font-weight:900;">${title}</div>
      <div style="margin-top:14px;padding:14px;border-radius:12px;background:rgba(22,163,74,.1);border:1.5px solid #16a34a;font-weight:800;line-height:1.9;">✅ ${msg}</div>`,

  _paint: () => {
    document.getElementById('setupWizard')?.remove();
    const st = SetupWizard.step;
    const m = document.createElement('div');
    m.id = 'setupWizard';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483300;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:14px;';
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:18px;width:min(560px,100%);max-height:94vh;overflow:auto;padding:20px;direction:rtl;box-shadow:0 24px 70px rgba(0,0,0,.35);">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:14px;">
          <div style="flex:1;display:flex;gap:6px;">${Array.from({ length: SetupWizard.TOTAL }, (_, i) =>
            `<span style="flex:1;height:6px;border-radius:6px;background:${i < st ? '#16a34a' : 'var(--border,#e5e7eb)'};"></span>`).join('')}</div>
          <span style="font-size:12px;color:var(--text-secondary);font-weight:800;">${st} من ${SetupWizard.TOTAL}</span>
        </div>
        <div style="font-size:12px;color:var(--text-secondary);font-weight:800;margin:-6px 0 10px;">${SetupWizard.TITLES.map((t, i) => i + 1 === st ? `<b style="color:#16a34a;">${t}</b>` : t).join(' • ')}</div>
        ${SetupWizard._body()}
        <div id="sw_err" style="color:#dc2626;font-weight:800;font-size:13px;min-height:18px;margin-top:8px;"></div>
        <div style="display:flex;gap:8px;margin-top:20px;">
          ${st > 1 ? '<button class="btn btn-secondary" style="flex:1;" onclick="SetupWizard.back()">→ رجوع</button>' : '<button class="btn btn-secondary" style="flex:1;" onclick="SetupWizard.next()">بعدين</button>'}
          <button class="btn btn-primary" style="flex:2;font-weight:900;font-size:16px;" onclick="SetupWizard.next()">${st === SetupWizard.TOTAL ? '🎉 خلصت' : 'التالى ←'}</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    setTimeout(() => m.querySelector('#sw_p1, #sw_owner, #sw_name')?.focus(), 60);
  }
};

if (typeof window !== 'undefined') window.SetupWizard = SetupWizard;
