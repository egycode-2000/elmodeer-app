/* ============================================================
   License v1 — نظام التفعيل مع بصمة الجهاز + توقيع HMAC
   ============================================================ */
const License = {
  KEY: 'egycode_erp_license_v1',
  SECRET: '',
  TYPES: {
    monthly:    { days: 30,  label: 'شهري' },
    quarterly:  { days: 90,  label: 'ربع سنوي' },
    semiannual: { days: 180, label: 'نصف سنوي' },
    lifetime:   { days: 0,   label: 'مدى الحياة' }
  },
  _fingerprint: null,
  _payload: null,

  // HMAC-SHA256 توقيع رقمي
  async hmac(message) {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey('raw', enc.encode(License.SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
    return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
  },

  _allFps: null,

  /* 🔑 كل بصمات الجهاز ده: الثابتة الجديدة + القديمة (بكل كروت الشبكة).
     الترخيص أو التجربة اللى اتعملوا بأى واحدة منهم بيفضلوا شغالين. */
  async getAllFingerprints() {
    if (License._allFps) return License._allFps;
    const primary = await License.getFingerprint();
    let legacy = [];
    try {
      if (window.egycode && window.egycode.getFingerprints) {
        const r = await window.egycode.getFingerprints();
        if (r && Array.isArray(r.legacy)) legacy = r.legacy;
      }
    } catch (_) { /* نسخة قديمة من preload */ }
    License._allFps = [...new Set([primary, ...legacy].filter(Boolean))];
    return License._allFps;
  },

  isThisDevice: async (fp) => (await License.getAllFingerprints()).includes(fp),

  // الحصول على بصمة الجهاز من Electron
  async getFingerprint() {
    if (License._fingerprint) return License._fingerprint;
    if (window.egycode && window.egycode.getFingerprint) {
      License._fingerprint = await window.egycode.getFingerprint();
    } else {
      // وضع المتصفح (للتطوير فقط)
      License._fingerprint = 'DEV-' + btoa(navigator.userAgent + screen.width + screen.height).substring(0, 24).toUpperCase();
    }
    return License._fingerprint;
  },

  // التحقق من صلاحية الترخيص
  async verify(token) {
    try {
      const parts = (token || '').trim().split('.');
      if (parts.length !== 3) return { valid: false, error: 'تنسيق الترخيص غير صحيح' };
      const [headerB64, payloadB64, signature] = parts;
      const expectedSig = await License.hmac(`${headerB64}.${payloadB64}`);
      if (expectedSig !== signature) return { valid: false, error: 'الترخيص غير صالح (توقيع غير صحيح)' };
      const payload = JSON.parse(atob(payloadB64));
      // ✅ أى بصمة من بصمات الجهاز ده (الجديدة أو القديمة)
      if (!(await License.isThisDevice(payload.fp))) return { valid: false, error: 'الترخيص مرتبط بجهاز آخر' };
      if (payload.exp > 0 && Date.now() > payload.exp) return { valid: false, error: 'انتهت صلاحية الترخيص — يرجى التجديد' };
      return { valid: true, payload };
    } catch (e) { return { valid: false, error: 'الترخيص غير صالح' }; }
  },

  async check() {
    const token = localStorage.getItem(License.KEY);
    if (!token) return { valid: false, error: 'لم يتم تفعيل النظام بعد' };
    return await License.verify(token);
  },

  async activate(token) {
    const result = await License.verify(token);
    if (result.valid) {
      localStorage.setItem(License.KEY, token);
      License._payload = result.payload;
    }
    return result;
  },

  expiryInfo: (payload) => {
    if (!payload || !payload.exp) return 'مدى الحياة ♾️';
    const left = payload.exp - Date.now();
    if (left <= 0) return 'منتهي';
    const days = Math.floor(left / 86400000);
    if (days > 365) return `${Math.floor(days/365)} سنة و ${days%365} يوم`;
    return `${days} يوم متبقي`;
  },

  // الإقلاع: يستدعى أول حاجة لما الـ DOM يجهز
  async boot() {
    const fp = await License.getFingerprint();
    const result = await License.check();
    const act = document.getElementById('activationOverlay');
    const login = document.getElementById('loginOverlay');

    // عنده ترخيص شغّال؟
    if (result.valid) {
      License._payload = result.payload;
      if (act) act.classList.add('hidden');
      return true;
    }

    // مفيش ترخيص — جرّب التجربة المجانية
    const trial = await Trial.check();
    if (trial.valid) {
      if (act) act.classList.add('hidden');
      Trial.showBanner(trial.daysLeft);
      return true;
    }

    // التجربة انتهت أو فيه عبث — اعرض شاشة التفعيل
    if (act) act.classList.remove('hidden');
    if (login) login.classList.add('hidden');
    License.bindButtons();
    const fpEl = document.getElementById('actFingerprint');
    if (fpEl) fpEl.textContent = fp;
    const errEl = document.getElementById('actError');
    if (errEl) {
      errEl.textContent = trial.error || result.error || 'يرجى تفعيل النظام';
      errEl.style.color = 'var(--red)';
    }
    return false;
  },

  /* ============================================================
     🔗 bindButtons — License بيربط أزراره بنفسه
     ============================================================
     الأزرار دى بتظهر قبل تسجيل الدخول، فمينفعش تعتمد على كود
     بيشتغل بعد الدخول. الربط هنا مضمون لأن الملف ده بيتحمّل مع
     شاشة التفعيل نفسها.
     ============================================================ */
  bindButtons() {
    const map = [
      ['actActivateBtn', () => License.tryActivate()],
      ['actCopyBtn',     () => License.copyFingerprint()],
      ['actCloseBtn',    () => License.hideActivation()]
    ];
    map.forEach(([id, fn]) => {
      const el = document.getElementById(id);
      if (el && !el._licBound) { el.onclick = fn; el._licBound = true; }
    });
  },

  async tryActivate() {
    const input = document.getElementById('actTokenInput');
    const errEl = document.getElementById('actError');
    // 🧹 تنظيف الكود: الواتساب بيضيف مسافات وأسطر ورموز اتجاه خفية
    if (input) input.value = input.value.replace(/[\s\u200f\u200e]+/g, '').trim();
    const token = input.value.trim();
    if (!token) { errEl.style.color = 'var(--red)'; errEl.textContent = 'برجاء لصق كود التفعيل'; return; }
    errEl.style.color = 'var(--text-secondary)';
    errEl.textContent = '⏳ جاري التحقق...';
    const result = await License.activate(token);
    if (result.valid) {
      errEl.style.color = 'var(--green)';
      errEl.textContent = '✅ تم التفعيل بنجاح! جاري فتح النظام...';
      setTimeout(() => window.location.reload(), 1500);
    } else {
      errEl.style.color = 'var(--red)';
      errEl.textContent = '❌ ' + result.error;
    }
  },

  copyFingerprint() {
    navigator.clipboard.writeText(License._fingerprint || '').then(() => {
      const btn = document.getElementById('actCopyBtn');
      const orig = btn.textContent;
      btn.textContent = '✅ تم النسخ!';
      setTimeout(() => { btn.textContent = orig; }, 2000);
    });
  },

  // فتح شاشة التفعيل يدوياً (من زرار "فعّل الآن")
  async showActivation() {
    const fp = await License.getFingerprint();
    const act = document.getElementById('activationOverlay');
    if (!act) return;
    const fpEl = document.getElementById('actFingerprint');
    if (fpEl) fpEl.textContent = fp;
    const errEl = document.getElementById('actError');
    if (errEl) errEl.textContent = '';
    // اعرض زرار إغلاق (هيختفي تلقائياً لو التجربة منتهية)
    const closeBtn = document.getElementById('actCloseBtn');
    if (closeBtn) closeBtn.style.display = 'inline-block';
    License.bindButtons();
    act.classList.remove('hidden');
  },

  hideActivation() {
    const act = document.getElementById('activationOverlay');
    if (act) act.classList.add('hidden');
  }
};

// نربط الأزرار أول ما الصفحة تجهز — قبل أى حاجة تانية
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => License.bindButtons());
  } else {
    License.bindButtons();
  }
}

/* ============================================================
   Trial — تجربة مجانية 7 أيام (أوفلاين، مع كشف العبث بالتاريخ)
   ============================================================ */
const Trial = {
  KEY: 'egycode_erp_trial_v1',
  DURATION_MS: 7 * 24 * 60 * 60 * 1000, // 7 أيام

  async load() {
    const raw = localStorage.getItem(Trial.KEY);
    if (!raw) return null;
    try {
      const [dataB64, sig] = raw.split('.');
      if (!dataB64 || !sig) return null;
      const expected = await License.hmac(dataB64);
      if (expected !== sig) return null; // التوقيع مزوّر = اعتبره مفيش
      return JSON.parse(atob(dataB64));
    } catch (e) { return null; }
  },

  async save(data) {
    const dataB64 = btoa(JSON.stringify(data));
    const sig = await License.hmac(dataB64);
    localStorage.setItem(Trial.KEY, `${dataB64}.${sig}`);
  },

  async check() {
    const fp = await License.getFingerprint();
    const now = Date.now();
    let data = await Trial.load();

    // أول استخدام — ابدأ التجربة
    if (!data) {
      data = { fp, start: now, highest: now, v: 2 };
      await Trial.save(data);
      return { valid: true, daysLeft: 7, fresh: true };
    }

    /* 🐛 قبل كده: لو سجل التجربة جاى من جهاز تانى (نسخة بورتابل
       اتنقلت بفولدر بياناتها) أو البصمة اتغيّرت مع الشبكة، البرنامج
       كان بيقول "انتهت التجربة" من أول ثانية.
       ✅ دلوقتى: لو السجل بتاع جهاز تانى ← الجهاز ده ياخد تجربته
       الكاملة من الأول. ولو كان بالبصمة القديمة لنفس الجهاز ←
       بنكمّل نفس التجربة ونحدّث البصمة. */
    if (data.fp !== fp) {
      if (await License.isThisDevice(data.fp)) {
        data.fp = fp;                                  // نفس الجهاز — بصمة قديمة
        await Trial.save(data);
      } else {
        data = { fp, start: now, highest: now, v: 2 }; // جهاز جديد — تجربة جديدة
        await Trial.save(data);
        return { valid: true, daysLeft: 7, fresh: true };
      }
    }

    /* كشف الرجوع بالتاريخ: هامش 6 ساعات — ساعة الكمبيوتر بتتظبط
       لوحدها مع النت أو تغيير التوقيت الصيفى، ودى مش عبث */
    if (now < data.highest - 6 * 3600000) {
      return { valid: false, error: 'تاريخ الجهاز رجع لورا — ظبّط التاريخ والساعة وافتح البرنامج تانى' };
    }

    // حدّث أعلى تاريخ شفناه
    if (now > data.highest) {
      data.highest = now;
      await Trial.save(data);
    }

    // فحص الانتهاء
    const elapsed = now - data.start;
    if (elapsed >= Trial.DURATION_MS) {
      return { valid: false, error: 'انتهت الفترة التجريبية (7 أيام)' };
    }

    const daysLeft = Math.ceil((Trial.DURATION_MS - elapsed) / 86400000);
    return { valid: true, daysLeft, fresh: false };
  },

  showBanner(daysLeft) {
    let banner = document.getElementById('trialBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'trialBanner';
      banner.style.cssText = 'position:fixed;top:0;left:0;right:0;background:linear-gradient(90deg, #FFC107, #FF9800);color:#000;text-align:center;padding:6px 12px;font-weight:bold;font-size:12px;z-index:950;box-shadow:0 2px 8px rgba(0,0,0,0.15);font-family:Cairo,sans-serif;display:flex;align-items:center;justify-content:center;gap:14px;';
      document.body.appendChild(banner);
      document.body.style.paddingTop = '34px';
    }
    /* 📐 V20.3: الشريط ده كان بيغطّى شريط البحث وأول القايمة اللى على اليمين —
       فالجزء اللى تحته مابيستقبلش الدوس. دلوقتى الاتنين بيبدأوا تحته بالظبط،
       والنوافذ (z-index 1000 وفوق) بتغطّيه هو. */
    const fit = () => {
      if (!banner.isConnected) return document.documentElement.style.removeProperty('--top-offset');
      const h = Math.round(banner.getBoundingClientRect().height) || 34;
      document.documentElement.style.setProperty('--top-offset', h + 'px');
      document.body.style.paddingTop = h + 'px';
    };
    const txt = daysLeft === 1 ? 'يوم واحد' : daysLeft === 2 ? 'يومين' : `${daysLeft} أيام`;
    banner.innerHTML = `
      <span>⏰ <strong>الفترة التجريبية: متبقي ${txt}</strong></span>
      <button onclick="License.showActivation()" style="background:#212529;color:#FFC107;border:none;padding:4px 14px;border-radius:4px;font-weight:bold;cursor:pointer;font-family:inherit;font-size:11px;">🔑 فعّل الآن</button>
    `;
    fit();
    try { requestAnimationFrame(fit); } catch (_) {}
  }
};
