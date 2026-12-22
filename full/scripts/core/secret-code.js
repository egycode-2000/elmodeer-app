/* ============================================================
   secret-code.js — الكود الخفى + نافذة "أركان الرسالة"
   ============================================================
   فى أى شاشة فى البرنامج، لو كتبت الكود بالأرقام بالترتيب،
   بتفتح نافذة مخفية (مش موجودة فى أى قايمة) بتتحكم منها فى
   أركان أى رسالة واتساب بتخرج من البرنامج:

     🏛️ الترويسة       — تظهر/تختفى، ورقم المعرض فيها
     💬 البداية/الختام — تشغيل/إيقاف سريع
     ✍️ التوقيع        — يظهر/يختفى، اسم الشركة، ورقمها
     🔐 تغيير الكود نفسه

   ⚠️ التوقيع مالوش أى مفتاح فى الإعدادات العادية — النافذة دى
   هى الطريق الوحيد ليه. فالكود ده يخصّك انت كمطوّر، مش العميل.

   ============================================================
   🔧 إزاى تغيّر الكود — طريقتين
   ============================================================
   الطريقة 1 (الأسهل): اكتب الكود الحالى فى أى شاشة ← النافذة
     هتفتح ← آخر قسم "🔐 الكود" ← اكتب الجديد ← حفظ.

   الطريقة 2 (من ملفات البرنامج):
     افتح الملف ده:   app\scripts\core\secret-code.js
     ودوّر على السطر:

        DEFAULT_CODE: '-',

     وغيّر الرقم اللى بين العلامتين. مثال:

        DEFAULT_CODE: '775512',

     ⚠️ العلامتين ' ' لازم يفضلوا، وأرقام إنجليزى من 4 لـ 10.
     ⚠️ لو كنت حفظت كود من النافذة (الطريقة 1)، المحفوظ هو اللى
        بيشتغل. ترجع للى فى الملف بزرار "رجّع الكود اللى فى الملف".
   ============================================================ */
'use strict';

const SecretCode = {

  /* 👇👇 الكود الافتراضى — غيّر الرقم اللى بين العلامتين 👇👇 */
  DEFAULT_CODE: '—',
  /* 👆👆 ------------------------------------------------ 👆👆 */

  /* بعد ثانيتين سكوت البافر بيتفضّى، فالأرقام اللى بتكتبها فى
     خانة سعر أو تليفون مابتتجمّعش مع بعض بالغلط. */
  IDLE_RESET_MS: 2000,

  _buf: '',
  _lastKeyAt: 0,
  _timer: null,
  _bound: false,

  /* ---------- الكود الفعّال: المحفوظ، وإلا الافتراضى ---------- */
  code: () => {
    try {
      const S = (typeof Core !== 'undefined') ? Core.get() : null;
      const saved = S && S.settings && S.settings.secretCode;
      if (typeof saved === 'string' && /^\d{4,10}$/.test(saved)) return saved;
    } catch (_) { /* البرنامج لسه بيحمّل */ }
    return SecretCode.DEFAULT_CODE;
  },

  isDefault: () => SecretCode.code() === SecretCode.DEFAULT_CODE,

  setCode: (val) => {
    val = String(val || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, '');
    if (!/^\d{4,10}$/.test(val)) return { ok: false, msg: 'الكود لازم يكون من 4 لـ 10 أرقام' };
    const S = Core.get();
    S.settings.secretCode = val;
    Core.log('الكود الخفى', 'تم تغيير الكود');   // ⚠️ مابنكتبش الكود نفسه فى السجل
    Core.save();
    return { ok: true };
  },

  resetCode: () => {
    const S = Core.get();
    delete S.settings.secretCode;
    Core.log('الكود الخفى', 'رجع للكود المكتوب فى الملف');
    Core.save();
    return { ok: true };
  },

  /* ============================================================
     🎬 fire — الكود اتكتب ← افتح النافذة
     ============================================================ */
  fire: () => {
    if (typeof Brand === 'undefined' || typeof Core === 'undefined') return;
    // 🧹 الأرقام اللى اتكتبت فى خانة كتابة ماتفضلش فيها
    SecretCode._eraseTyped();
    Core.log('الكود الخفى', 'فتح نافذة أركان الرسالة');
    SecretCode.open();
  },

  /* لو الكود اتكتب جوه خانة (بحث مثلاً)، نمسح الأرقام دى منها
     عشان مايفضلش الرقم مكتوب قدام العميل ولا يعمل بحث غلط */
  _eraseTyped: () => {
    const el = SecretCode._lastTarget;
    const n = SecretCode.code().length;
    if (!el || !('value' in el) || typeof el.value !== 'string') return;
    try {
      const pos = el.selectionStart;
      if (pos == null || pos < n) return;
      const before = el.value.slice(0, pos);
      const tail = before.slice(-n).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
      if (tail !== SecretCode.code()) return;
      el.value = el.value.slice(0, pos - n) + el.value.slice(pos);
      el.setSelectionRange(pos - n, pos - n);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    } catch (_) { /* خانة مابتدعمش المؤشر — نسيبها */ }
  },

  /* ============================================================
     🪟 النافذة
     ============================================================ */
  /* 🖥️ V19.9.1: قياس سرعة الجهاز — فى الكود الخفى بس */
  _lastBench: null,
  _benchHTML: (b) => {
    if (!b) return 'لسه ماتقاسش';
    const col = b.score >= 70 ? '#16a34a' : b.score >= 45 ? '#d97706' : '#dc2626';
    const word = b.score >= 70 ? 'سريع' : b.score >= 45 ? 'متوسط' : 'بطىء';
    return `<div style="font-size:26px;font-weight:900;color:${col};">${b.score} <span style="font-size:13px;">من 100 — ${word}</span></div>
      🧠 رام فاضية ${b.freeMB} ميجا من ${b.totalMB}<br>
      ⚙️ حمل المعالج ${b.cpuLoad}% (${b.cores} أنوية)<br>
      💽 القرص ${b.diskMBs} ميجا فى الثانية<br>
      ⚡ الاستجابة ${b.respMs} مللى ثانية
      ${b.score < 45 ? '<div style="color:#b45309;font-weight:800;margin-top:4px;">⚠️ الجهاز بطىء — ربط الواتساب ممكن ياخد وقت أطول (لحد دقيقة ونص)</div>' : ''}`;
  },
  bench: async () => {
    const box = document.getElementById('spBench');
    if (!window.egycode || !window.egycode.sys || !window.egycode.sys.bench) { if (box) box.textContent = 'متاح فى نسخة سطح المكتب بس'; return; }
    if (box) box.textContent = '⏳ بيقيس…';
    try { SecretCode._lastBench = await window.egycode.sys.bench(); } catch (_) { SecretCode._lastBench = null; }
    if (box) box.innerHTML = SecretCode._benchHTML(SecretCode._lastBench);
  },

  open: () => {
    document.getElementById('secretPanel')?.remove();
    const c = Brand.cfg();
    const L = Brand.lock();
    const esc = (s) => (typeof UI !== 'undefined' && UI.esc) ? UI.esc(s) : String(s == null ? '' : s);

    const tgl = (checked, onchange) => `
      <label class="toggle-switch" style="flex:0 0 auto;"><input type="checkbox" ${checked ? 'checked' : ''} onchange="${onchange}"><span class="slider"></span></label>`;
    const row = (title, sub, toggle) => `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border,#eee);">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:800;font-size:13.5px;">${title}</div>
          ${sub ? `<div style="font-size:11.5px;color:var(--text-secondary);">${sub}</div>` : ''}
        </div>${toggle}
      </div>`;
    const section = (icon, title, color, inner) => `
      <div style="border:1.5px solid ${color}55;border-radius:10px;padding:10px 12px;margin-bottom:12px;">
        <div style="font-weight:900;font-size:14.5px;color:${color};margin-bottom:4px;">${icon} ${title}</div>${inner}
      </div>`;
    const input = (val, onchange, ph, ltr) => `
      <input class="form-input" value="${esc(val)}" placeholder="${esc(ph || '')}" onchange="${onchange}"
             style="margin-top:6px;${ltr ? 'direction:ltr;text-align:left;' : ''}">`;

    const m = document.createElement('div');
    m.id = 'secretPanel';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;background:rgba(15,10,40,.62);padding:16px;';
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:14px;width:min(1000px,100%);
                  max-height:94vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 70px rgba(0,0,0,.45);direction:rtl;">
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:linear-gradient(90deg,#4c1d95,#7c3aed);color:#fff;">
          <span style="font-size:22px;">🔐</span>
          <div style="flex:1;">
            <div style="font-weight:900;font-size:16px;">أركان الرسالة</div>
            <div style="font-size:12px;opacity:.85;">نافذة المطوّر — بتتحكم فى شكل أى رسالة واتساب بتخرج من البرنامج</div>
          </div>
          <button data-esc onclick="SecretCode.close()" title="إغلاق (Esc)" style="background:transparent;border:none;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:14px;padding:14px 16px;overflow:auto;">
          <div>
            ${section('🏛️', 'الترويسة', '#b45309', `
              ${row('إظهار الترويسة', 'اسم المعرض فوق كل رسالة', tgl(c.enabled, 'SecretCode.setBrand({enabled:this.checked})'))}
              ${row('رقم المعرض فى الترويسة', '', tgl(c.showPhone, 'SecretCode.setBrand({showPhone:this.checked})'))}
              <div style="padding-top:6px;font-size:12px;font-weight:700;">📞 رقم المعرض</div>
              ${input(c.phone || Core.get().settings.showroomPhone || '', "SecretCode.setBrand({phone:this.value.trim()})", '01000000000', true)}
              ${row('العنوان فى الترويسة', esc(c.address || 'مفيش عنوان مكتوب فى الإعدادات'), tgl(c.showAddress, 'SecretCode.setBrand({showAddress:this.checked})'))}
            `)}

            ${section('💬', 'رسالة البداية والختام', '#2563EB', `
              ${row('رسالة البداية', esc((c.introText || '').split('\n')[0].slice(0, 50)) || '—', tgl(c.introEnabled, 'SecretCode.setBrand({introEnabled:this.checked})'))}
              ${row('رسالة الختام', esc((c.outroText || '').split('\n')[0].slice(0, 50)) || '—', tgl(c.outroEnabled, 'SecretCode.setBrand({outroEnabled:this.checked})'))}
              <div style="font-size:11px;color:var(--text-secondary);padding-top:6px;">✏️ نص الرسالتين بيتعدّل من الإعدادات ← قوالب الرسائل</div>
            `)}

            ${section('✍️', 'التوقيع', '#7c3aed', `
              ${row('إظهار التوقيع', 'تم التطوير بواسطة… فى آخر كل رسالة', tgl(L.footerEnabled, 'SecretCode.setLock({footerEnabled:this.checked})'))}
              ${row('رقم الشركة فى التوقيع', '', tgl(L.footerShowPhone, 'SecretCode.setLock({footerShowPhone:this.checked})'))}
              <div style="padding-top:6px;font-size:12px;font-weight:700;">🏢 اسم الشركة</div>
              ${input(L.company, "SecretCode.setLock({company:this.value.trim()})", 'شركة ايجى كود')}
              <div style="padding-top:8px;font-size:12px;font-weight:700;">📱 رقم الشركة</div>
              ${input(L.companyPhone, "SecretCode.setLock({companyPhone:this.value.trim()})", '01149401072', true)}
            `)}

            ${section('🧪', 'البيانات التجريبية', '#d97706', (typeof Demo === 'undefined') ? '<div style="font-size:12px;">ملف demo-mode.js مش محمّل</div>' : (Demo.active() ? `
              <div style="font-size:12.5px;line-height:1.8;margin:4px 0 8px;">الوضع التجريبى <strong>شغال</strong> دلوقتى — بياناتك الحقيقية محفوظة على جنب.</div>
              <button class="btn" style="background:#1f2937;color:#fbbf24;border:none;font-weight:900;" onclick="SecretCode.close();Demo.exit()">⏹️ خروج ورجوع البيانات الحقيقية</button>
            ` : `
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin:4px 0 8px;">
                بيملا البرنامج بـ 40 عميل و6 موردين و33 صنف وفواتير على آخر شهرين — بكل طرق الدفع، تحصيلات ومرتجعات وعرابين ومصروفات.
                بتتاخد نسخة من بياناتك الأول، والخروج بيرجّعها زى ما كانت. الواتساب بيتوقف طول التجربة.
              </div>
              <button class="btn" style="background:#d97706;color:#fff;border:none;font-weight:900;" onclick="SecretCode.close();Demo.enter()">🧪 تشغيل الوضع التجريبى</button>
            `))}

            ${section('🎬', 'نسخة العرض', '#FB6C00', (typeof Showcase === 'undefined') ? '' : Showcase.panelHTML())}

            ${section('🔐', 'كود تعديل الفواتير', '#334155', (typeof InvoiceEdit === 'undefined') ? '' : `<div style="font-size:12.5px;margin-bottom:6px;">${InvoiceEdit.hasCode() ? '✅ الكود متعمل. لو صاحب المعرض نسيه، امسحه من هنا ويعمل واحد جديد أول ما يدوس تعديل.' : 'لسه ماتعملش كود.'}</div>${InvoiceEdit.hasCode() ? `<button class="btn btn-secondary btn-sm" onclick="if(confirm('تمسح كود تعديل الفواتير؟')){InvoiceEdit.clearCode();this.closest('div').innerHTML='✅ الكود اتمسح';}">🗑️ امسح الكود</button>` : ''}`)}
            ${section('🆘', 'كود طوارئ لعميل نسى الرقم السرى', '#dc2626', `
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin:4px 0 8px;">العميل يدوس «نسيت الرقم السرى؟» ← «كود طوارئ من EGYCODE» ← يقولك <b>رقم الطلب</b> (8 حروف وأرقام). اكتبه هنا وادّيله الكود.</div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <input id="spRecReq" class="form-input" placeholder="رقم الطلب" style="direction:ltr;max-width:180px;text-transform:uppercase;letter-spacing:2px;font-weight:800;">
                <button class="btn btn-secondary btn-sm" onclick="(async () => { const c = await PinRecovery.emergencyCodeFor(document.getElementById('spRecReq').value); document.getElementById('spRecOut').textContent = c || 'رقم الطلب لازم 8 حروف وأرقام'; })()">🔑 طلّع الكود</button>
                <b id="spRecOut" style="font-size:20px;letter-spacing:3px;direction:ltr;"></b>
              </div>
            `)}
            ${section('🖥️', 'قياس سرعة الجهاز', '#0f766e', `
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin:4px 0 8px;">رام فاضية • حمل المعالج • سرعة القرص • سرعة الاستجابة ← رقم من 100. بيتقاس لما تدوس بس (مالوش تأثير على سرعة البرنامج).</div>
              <div id="spBench" style="font-size:12.5px;line-height:1.9;margin-bottom:8px;">${SecretCode._benchHTML(SecretCode._lastBench)}</div>
              <button class="btn btn-secondary btn-sm" onclick="SecretCode.bench()">📏 قيس دلوقتى</button>
            `)}
            ${section('🩺', 'عدّاد السرعة', '#0891b2', (typeof PerfMeter === 'undefined') ? '<div style="font-size:12px;">ملف perf-meter.js مش متحمّل</div>' : PerfMeter.panelHTML())}
            ${section('🖱️', 'الدوسات الضايعة', '#7c3aed', (typeof ClickDoctor === 'undefined') ? '<div style="font-size:12px;">ملف click-doctor.js مش متحمّل</div>' : ClickDoctor.panelHTML())}

            ${section('🔑', 'الكود', '#475569', `
              <div style="font-size:12px;color:var(--text-secondary);margin:4px 0 6px;">${SecretCode.isDefault() ? 'الكود الحالى هو المكتوب فى ملف البرنامج' : 'الكود الحالى مخصّص — محفوظ من النافذة دى'}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <input id="spCode" type="password" inputmode="numeric" maxlength="10" class="form-input"
                       placeholder="كود جديد (4–10 أرقام)" style="flex:1;min-width:150px;letter-spacing:4px;direction:ltr;text-align:center;">
                <button class="btn btn-primary" onclick="SecretCode.saveCode()">💾 حفظ</button>
              </div>
              ${SecretCode.isDefault() ? '' : '<button class="btn btn-secondary btn-sm" style="margin-top:6px;" onclick="SecretCode.resetFromPanel()">↩️ رجّع الكود اللى فى الملف</button>'}
            `)}
          </div>

          <div style="display:flex;flex-direction:column;min-width:0;">
            <div style="font-weight:900;font-size:14px;margin-bottom:6px;">📱 معاينة — زى ما العميل هيشوفها</div>
            <div id="spPreview" style="position:sticky;top:0;"></div>
          </div>
        </div>
      </div>`;
    document.body.appendChild(m);
    SecretCode._preview();
  },

  _preview: () => {
    const box = document.getElementById('spPreview');
    if (!box) return;
    const text = Brand.preview();
    box.innerHTML = (typeof MsgVars !== 'undefined')
      ? MsgVars.bubbleHTML(text)
      : `<pre style="white-space:pre-wrap;">${text}</pre>`;
  },

  setBrand: (patch) => {
    Brand.setCfg(patch);
    Core.log('أركان الرسالة', Object.keys(patch).join('، '));
    SecretCode._preview();
    SecretCode._refreshSettings();
  },

  setLock: (patch) => {
    Brand.setLock(patch);
    Core.log('أركان الرسالة', 'التوقيع: ' + Object.keys(patch).join('، '));
    SecretCode._preview();
    SecretCode._refreshSettings();
  },

  saveCode: () => {
    const el = document.getElementById('spCode');
    const r = SecretCode.setCode(el && el.value);
    if (!r.ok) return UI.toast(r.msg, 'error');
    UI.toast('✅ اتحفظ الكود الجديد — الكود القديم بطّل يشتغل', 'success');
    SecretCode.open();
  },

  resetFromPanel: () => {
    SecretCode.resetCode();
    UI.toast('رجع الكود اللى فى ملف البرنامج', 'success');
    SecretCode.open();
  },

  close: () => document.getElementById('secretPanel')?.remove(),

  /* لو شاشة الإعدادات مفتوحة وراها، نحدّث معايناتها */
  _refreshSettings: () => {
    try {
      const b = document.getElementById('set_brand_preview');
      if (b) b.textContent = Brand.preview();
    } catch (_) {}
  },

  /* ============================================================
     ⌨️ الليسنر — بيشتغل فى أى حتة فى البرنامج
     ============================================================
     على مرحلة الـ Capture، ومابياخدش preventDefault ولا
     stopPropagation — فالرقم بيتكتب عادى فى الخانة، والكود
     بيتعدّ فى الخلفية. بياخد أرقام إنجليزى (0-9) وعربى (٠-٩).
     ============================================================ */
  _digit: (e) => {
    const k = e.key;
    if (!k || k.length !== 1) return null;
    if (k >= '0' && k <= '9') return k;
    const ar = '٠١٢٣٤٥٦٧٨٩'.indexOf(k);
    if (ar >= 0) return String(ar);
    return null;
  },

  _onKey: (e) => {
    if (e.key === 'Escape' && document.getElementById('secretPanel')) { e.preventDefault(); SecretCode.close(); return; }
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    // جوه النافذة نفسها مانعدّش (عشان كتابة كود جديد ماتفتحهاش تانى)
    if (e.target && e.target.closest && e.target.closest('#secretPanel')) return;

    const d = SecretCode._digit(e);
    if (d === null) {
      if (e.key && e.key.length === 1) SecretCode._buf = '';
      return;
    }

    const now = Date.now();
    if (now - SecretCode._lastKeyAt > SecretCode.IDLE_RESET_MS) SecretCode._buf = '';
    SecretCode._lastKeyAt = now;
    SecretCode._lastTarget = e.target;

    const target = SecretCode.code();
    SecretCode._buf = (SecretCode._buf + d).slice(-target.length);

    if (SecretCode._buf === target) {
      SecretCode._buf = '';
      // نستنى الرقم الأخير يتكتب فى الخانة الأول، وبعدين نمسحه ونفتح
      setTimeout(SecretCode.fire, 0);
    }

    clearTimeout(SecretCode._timer);
    SecretCode._timer = setTimeout(() => { SecretCode._buf = ''; }, SecretCode.IDLE_RESET_MS);
  },

  init: () => {
    if (SecretCode._bound) return;
    SecretCode._bound = true;
    window.addEventListener('keydown', SecretCode._onKey, true);
  }
};

if (typeof window !== 'undefined') {
  window.SecretCode = SecretCode;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', SecretCode.init);
  } else {
    SecretCode.init();
  }
}
