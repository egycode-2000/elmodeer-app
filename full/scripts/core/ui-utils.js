/* ============================================================
   ui-utils.js — دوال واجهة المستخدم العامة
   EGYCODE ERP V5.1 — أرقام بدون فواصل
   ============================================================ */
'use strict';

const UI = {
  /**
   * تنسيق العملة - بدون فواصل وبدون أصفار زائدة
   * 45300 مش 45,300
   * 500 مش 500.00
   */
  cur: (v) => {
    const num = parseFloat(v || 0);
    if (num === Math.floor(num)) {
      return Math.floor(num).toString();
    }
    const fixed = Math.round(num * 100) / 100;
    return fixed.toString().replace(/\.?0+$/, '');
  },

  /* ============================================================
     🔢 qty — عرض الكميات (بتدعم الكسور: قطعة وربع = 1.25)
     ============================================================
     بنعرض الرقم الصحيح من غير أصفار (3 مش 3.00)، والكسر بأقل
     عدد خانات معبّر (1.25 / 0.5)، ومعاه المكافئ العربى المفهوم
     للبائع (¼ ½ ¾) لأن ده لغة السوق الفعلية.
     ============================================================ */
  qty: (v) => {
    const n = Math.round((parseFloat(v) || 0) * 1000) / 1000;
    if (n === Math.floor(n)) return String(Math.floor(n));
    return String(n);
  },

  // نص وصفى للكمية الكسرية: 1.25 → "1.25 (قطعة و¼)"
  qtyLabel: (v) => {
    const n = Math.round((parseFloat(v) || 0) * 1000) / 1000;
    if (n === Math.floor(n)) return String(Math.floor(n));
    const whole = Math.floor(n);
    const frac = Math.round((n - whole) * 100) / 100;
    const names = { 0.25: '¼', 0.5: '½', 0.75: '¾', 0.33: '⅓', 0.67: '⅔' };
    const f = names[frac];
    if (!f) return String(n);
    return whole > 0 ? `${n} (${whole} و${f})` : `${n} (${f})`;
  },

  // ✅ تقريب الكمية لـ 3 خانات عشرية (يمنع أخطاء الفاصلة العائمة فى الحسابات)
  qtyRound: (v) => Math.round((parseFloat(v) || 0) * 1000) / 1000,

  /* ============================================================
     🛡️ esc — تأمين النصوص قبل عرضها (النسخة السريعة)
     ============================================================
     🐛 المشكلة القديمة: الدالة كانت بتعمل createElement — يعنى
     بتنشئ عنصر HTML حقيقى فى الذاكرة لكل نص بيتعرض. جدول فيه
     150 عميل × 6 خانات = 900 عنصر بيتخلقوا ويترموا فى كل مرة
     الشاشة بترسم. والتقارير أسوأ.

     ✅ الحل: استبدال بالحروف الآمنة مباشرة — نفس النتيجة بالظبط
     من غير ما نلمس الـ DOM. أسرع عشرات المرات.
     ============================================================ */
  _escMap: { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' },
  esc: (str) => {
    if (str === null || str === undefined || str === '') return '';
    const s = typeof str === 'string' ? str : String(str);
    // لو مفيش حرف خطر، نرجّعه زى ما هو من غير أى شغل
    return /[&<>"']/.test(s) ? s.replace(/[&<>"']/g, ch => UI._escMap[ch]) : s;
  },

  TOAST_MS: 3000,   // 🔔 V20.1: نفس مدة الإشعارات فى البرامج المشهورة
  toast: (msg, type = 'success') => {
    const toast = document.getElementById('toast');
    if (!toast) return;
    const colors = { success: '#10B981', error: '#EF4444', warning: '#F59E0B', info: '#3B82F6' };
    toast.textContent = msg;
    toast.style.background = colors[type] || colors.success;
    toast.classList.remove('hidden');
    clearTimeout(toast._timeout);
    toast._timeout = setTimeout(() => { toast.classList.add('hidden'); }, UI.TOAST_MS);
  },

  confirm: (msg) => window.confirm(msg),

  dateTime: (iso) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }) + '، ' + d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    } catch (e) { return '—'; }
  },

  dateOnly: (iso) => {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleDateString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric' }); } catch (e) { return '—'; }
  },

  debounced: (key, fn, delay = 300) => {
    return function(...args) {
      clearTimeout(UI._debouncers?.[key]);
      if (!UI._debouncers) UI._debouncers = {};
      UI._debouncers[key] = setTimeout(() => fn.apply(this, args), delay);
    };
  },

  /* ============================================================
     🔤 fillTemplate — تبديل المتغيّرات جوه القوالب
     ============================================================
     🐛 الباج اللى كان بيفضح البرنامج قدام العملاء:
     الدالة كانت بتدوّر على {{name}} بقوسين، والقوالب المكتوبة
     فى الإعدادات بقوس واحد {name}. فالتبديل ماكانش بيحصل خالص،
     والعميل كان بيستلم الرسالة وفيها الأقواس زى ما هى:
        "السلام عليكم أ. {name}" بدل "السلام عليكم أ. محمود"

     ✅ الحل: ندعم الشكلين مع بعض — القوس الواحد (المستخدم فى كل
     قوالبنا) والقوسين (لو حد كتبه بالشكل ده). وبنستخدم split/join
     مش RegExp عشان أى رمز خاص فى اسم المتغيّر مايكسرش التعبير.
     ============================================================ */
  fillTemplate: (template, data, ctx) => {
    if (!template) return '';
    /* 🌐 لو محرّك المتغيّرات متحمّل، هو اللى بيبدّل — كده أى قالب
       يقدر يستخدم أى متغيّر (التاريخ، رقم المعرض، رصيد العميل…)
       مش بس متغيّرات القالب بتاعه. */
    if (typeof MsgVars !== 'undefined' && MsgVars.fill) return MsgVars.fill(template, data, ctx);
    let result = String(template);
    for (const [key, value] of Object.entries(data || {})) {
      const val = (value === null || value === undefined) ? '' : String(value);
      result = result.split('{{' + key + '}}').join(val);   // الشكل القديم
      result = result.split('{' + key + '}').join(val);     // الشكل المستخدم فعلياً
    }
    return result;
  },

  /* 🔍 يرجّع المتغيّرات اللى فضلت من غير تبديل — للتحقق قبل الإرسال */
  unfilledVars: (text) => {
    const found = String(text || '').match(/\{\{?[a-zA-Z_][\w]*\}?\}/g);
    return found ? [...new Set(found)] : [];
  },

  /* ============================================================
     📞 normalizePhone — تطبيع الرقم لصيغة E.164 الدولية
     ============================================================
     E.164 (اختصار لـ "Recommendation E.164") هو المعيار الدولى
     الرسمى لكتابة أرقام التليفون: كود الدولة + الرقم من غير صفر
     ولا مسافات ولا رموز. مثال: 201012345678

     🐛 ده كان سبب إن الواتساب بيفتح من غير ما يدخل شات العميل:
     wa.me لما بيستقبل رقم محلى (01012345678) مابيفهموش،
     فبيتجاهله ويفتح على الشاشة الرئيسية بدل الشات.

     الدالة دى بتاكل أى شكل يكتبه المستخدم وتطلّع الصيغة الصح:
       "0101 234 5678"  → 201012345678
       "+20-101-2345678"→ 201012345678
       "201012345678"   → 201012345678  (زى ما هو)
       "1012345678"     → 201012345678  (من غير صفر)
     ============================================================ */
  normalizePhone: (raw) => {
    if (!raw) return '';
    // 1) نشيل أى حاجة مش رقم (مسافات، شرطات، أقواس، +، حروف)
    //    ونحوّل الأرقام العربية (٠١٢) لإنجليزية لو المستخدم كتبها كده
    let d = String(raw)
      .replace(/[٠-٩]/g, ch => String(ch.charCodeAt(0) - 1632))
      .replace(/[۰-۹]/g, ch => String(ch.charCodeAt(0) - 1776))
      .replace(/\D/g, '');
    if (!d) return '';

    const cc = String((typeof Core !== 'undefined' && Core.get()?.settings?.countryCode) || '20');

    // 2) لو مكتوب بكود الدولة مكرر (2020...) نشيل التكرار
    while (d.startsWith(cc + cc)) d = d.slice(cc.length);

    // 3) لو الرقم أصلاً بكود الدولة وطوله منطقى → سيبه
    if (d.startsWith(cc) && d.length >= cc.length + 9) return d;

    // 4) نشيل الصفر المحلى الأولانى (0101... → 101...)
    if (d.startsWith('0')) d = d.replace(/^0+/, '');

    // 5) نضيف كود الدولة لو لسه مش موجود
    if (!d.startsWith(cc)) d = cc + d;

    return d;
  },

  // ✅ يتأكد إن الرقم منطقى قبل الإرسال (بيمنع فتح واتساب برقم ناقص)
  isValidPhone: (raw) => {
    const d = UI.normalizePhone(raw);
    return d.length >= 11 && d.length <= 15;
  },

  /* ============================================================
     🔗 openExternal — فتح أى رابط برّه البرنامج
     ============================================================
     ⚠️ فى Electron، window.open بيفتح نافذة داخلية فاضية والواتساب
     مابيتفتحش صح. الصح إننا نسلّم الرابط لنظام التشغيل عن طريق
     shell.openExternal (نفس اللى بتعمله Slack مع أى لينك جواها).
     بنمرّ عليه من خلال الجسر الآمن (preload → IPC).
     ============================================================ */
  openExternal: (url) => {
    try {
      if (window.egycode && typeof window.egycode.openExternal === 'function') {
        window.egycode.openExternal(url);
        return true;
      }
    } catch (e) { /* نكمل للخطة البديلة */ }
    // خطة بديلة (لو اتفتح فى متصفح عادى مش Electron)
    window.open(url, '_blank');
    return true;
  },

  /* ============================================================
     📲 waSend — نقطة الإرسال الوحيدة للواتساب فى البرنامج كله
     ============================================================
     الترتيب مقصود:
     1) لو جسر الواتساب شغّال → الرسالة بتتحط فى الطابور وتتبعت
        من جوّه البرنامج، من غير ما يتفتح متصفح ولا واتساب ويب.
     2) لو الجسر مقفول أو مش متصل → بنرجع للطريقة القديمة
        (فتح واتساب برّه) عشان الشغل مايقفش.

     الرجوع للخارج مش فشل — ده احتياطى مقصود. الفرق الوحيد إن
     المستخدم بيعرف من الإشعار إيه اللى حصل بالظبط.
     ============================================================ */
  waSend: (phone, message, opts = {}) => {
    /* 👁️ المعاينة قبل الإرسال — مكان واحد بيغطى البرنامج كله.
       skipPreview: الرسالة جاية من نافذة المعاينة نفسها.
       bulk: إرسال جماعى المستخدم وافق عليه — مانفتحش 100 نافذة. */
    if (!opts.skipPreview && !opts.bulk &&
        typeof MsgPreview !== 'undefined' && MsgPreview.enabled()) {
      MsgPreview.open({ phone: phone || '', body: message || '', name: opts.name || UI._nameFromLabel(opts.label), opts });
      return true;
    }

    // 🔕 V9: العميل طالب مايتبعتلوش رسايل — نسأل قبل الإرسال اليدوى
    if (opts.customerId && typeof WaEvents !== 'undefined' && WaEvents.optedOut(opts.customerId) && !opts._optOutOk) {
      if (!UI.confirm('🔕 العميل ده طالب مايتبعتلوش رسايل واتساب.\nتبعت الرسالة دى برضه؟')) return false;
      opts._optOutOk = true;
    }

    // 🧪 الوضع التجريبى: الأرقام ممكن تكون أرقام ناس حقيقيين — ممنوع الإرسال
    if (typeof Demo !== 'undefined' && Demo.active()) {
      UI.toast('🧪 وضع تجريبى — الواتساب متوقف (المعاينة بس)', 'warning');
      return false;
    }

    const num = UI.normalizePhone(phone);
    if (!UI.isValidPhone(num)) {
      UI.toast('رقم الواتساب غير صالح — لازم يكون رقم موبايل كامل', 'error');
      return false;
    }

    // 🛡️ متغيّر مش متبدّل معناه إن العميل هيستلم {name} حرفياً —
    // ده بيفضح البرنامج، فبنوقف الإرسال ونقول للمستخدم فين المشكلة
    // 📄 V20.6: رسالة معاها ورقة PDF ← الكلام اللى بيروح جنب الملف (SendKit)
    const asPdf = !!(opts.doc && opts.format === 'pdf' && !opts.media);
    const text = message;
    if (asPdf) message = opts.pdfBody || SendKit.caption(opts.doc) || message;

    const left = UI.unfilledVars(message);
    if (left.length && !opts.allowUnfilled) {
      UI.toast(`⚠️ القالب فيه متغيّر مش متبدّل: ${left.join(' ')} — راجع القالب في الإعدادات`, 'error');
      return false;
    }
    if (asPdf) { SendKit.dispatch({ phone: num, text, body: message, opts }); return true; }
    if (opts.doc && opts.picked) SendKit.remember(opts.customerId, 'text');

    // 1️⃣ الجسر الداخلى
    if (UI.waBridgeReady()) {
      const res = WhatsApp.enqueue({
        to: num,
        body: message || '',
        purpose: opts.purpose || 'operations',
        label: opts.label || '',
        refType: opts.refType || null,
        refId: opts.refId || null,
        expiresInHours: opts.expiresInHours || 48,
        ...(opts.media ? { media: opts.media } : {}),   // 📄 V19.8: ملف مرفق (فاتورة PDF مثلاً)
        // 👤 للرسالة البداية/الختام لو فيهم {name}
        ctx: { name: opts.name || UI._nameFromLabel(opts.label), customerId: opts.customerId }
      });
      if (res.ok) {
        UI.toast('📲 اتحطت في طابور الواتساب — هتتبعت من جوه البرنامج', 'success');
        return true;
      }
      UI.toast(res.error || 'تعذّر وضعها في الطابور — هنفتح واتساب', 'warning');
    }

    // 2️⃣ الاحتياطى: واتساب برّه البرنامج — بنفس الترويسة والتوقيع
    //    عشان الرسالة توصل بنفس الشكل مهما كان طريق الإرسال
    const full = (typeof Brand !== 'undefined' && Brand.compose)
      ? Brand.compose(message || '', { name: opts.name || UI._nameFromLabel(opts.label), customerId: opts.customerId })
      : (message || '');
    // 📎 V20.6: فيه ملف ومفيش ربط تلقائى ← الشات بيتفتح والملف بيتلزق فيه لوحده، ويفضل «إرسال»
    if (opts.media && typeof WaWeb !== 'undefined' && WaWeb.available()) {
      return WaWeb.openChatWithFile(num, full, opts.media, { customerId: opts.customerId, name: opts.name || UI._nameFromLabel(opts.label) });
    }
    // 📄 V19.8: واتساب برّه البرنامج ← بنفتح مكان الملف عشان تسحبه فى الشات
    if (opts.media) {
      if (window.egycode && window.egycode.showItem) window.egycode.showItem(opts.media);
      UI.toast('📄 الملف اتحفظ وفتحتلك مكانه — اسحبه وافلته فى الشات', 'info');
    }
    // 📲 V16: واتساب جوه البرنامج (مش المتصفح) — الشات بيتفتح والرسالة مكتوبة
    if (typeof WaWeb !== 'undefined' && WaWeb.available()) {
      return WaWeb.openChat(num, full, { customerId: opts.customerId, name: opts.name || UI._nameFromLabel(opts.label) });
    }
    UI.openExternal(`https://wa.me/${num}?text=${encodeURIComponent(full)}`);
    UI.toast('اتفتح واتساب — شغّل الجسر عشان الإرسال يبقى من جوه البرنامج', 'info');
    return true;
  },

  /* "كشف حساب — محمود ناصف" ← "محمود ناصف"
     الـ label بيتكتب كده فى أغلب الشاشات، فبنطلّع الاسم منه */
  _nameFromLabel: (label) => {
    const s = String(label || '');
    const i = s.lastIndexOf(' — ');
    return (i >= 0 ? s.slice(i + 3) : s).trim();
  },

  /** هل الجسر الداخلى جاهز للإرسال؟ (للعرض فى الواجهة) */
  waBridgeReady: () => {
    return typeof WhatsApp !== 'undefined' && WhatsApp.cfg && WhatsApp.cfg().enabled;
  },

  whatsappPreview: (phone, message, name = '', opts = {}) => {
    /* 👁️ النافذة الجديدة (بالترويسة والتوقيع وفقاعة واتساب).
       لو المعاينة متوقفة من الإعدادات والرقم سليم ← إرسال مباشر.
       لو مفيش رقم ← لازم نفتح النافذة عشان المستخدم يكتبه. */
    if (typeof MsgPreview !== 'undefined') {
      const valid = UI.isValidPhone(UI.normalizePhone(phone || ''));
      if (!MsgPreview.enabled() && valid) {
        return UI.waSend(phone, message, Object.assign({}, opts, { name, label: opts.label || name, skipPreview: true }));
      }
      return MsgPreview.open({ phone: phone || '', body: message || '', name, opts: Object.assign({ label: name }, opts) });
    }

    const wpPhone = document.getElementById('waPreviewPhone');
    const wpMsg = document.getElementById('waPreviewMessage');
    const wpName = document.getElementById('waPreviewName');
    const wpModal = document.getElementById('waPreviewModal');

    // 🔖 لافتة توضّح مسار الإرسال الحالى
    const badge = document.getElementById('waPreviewBadge');
    if (badge) {
      const ready = UI.waBridgeReady();
      badge.innerHTML = ready
        ? '<span style="background:#D9FDD3;color:#128C7E;border:1px solid #25D366;border-radius:20px;padding:3px 12px;font-size:11px;font-weight:800;">📲 هتتبعت من جوه البرنامج</span>'
        : '<span style="background:#FFF4E5;color:#92400e;border:1px solid #f59e0b;border-radius:20px;padding:3px 12px;font-size:11px;font-weight:800;">⚠️ هيتفتح واتساب برّه — شغّل الجسر</span>';
    }

    if (wpPhone) wpPhone.value = phone;
    if (wpMsg) wpMsg.value = message;
    if (wpName) wpName.textContent = name || phone;
    if (wpModal) {
      // ننقل النافذة لآخر الـ body علشان تخرج من أي Stacking Context وتظهر فوق كل حاجة
      if (wpModal.parentElement !== document.body) document.body.appendChild(wpModal);
      wpModal.style.position = 'fixed';
      wpModal.style.zIndex = '2147483647';   // أعلى قيمة ممكنة — فوق أي نافذة
      wpModal.classList.remove('hidden');
    }
  },

  whatsappSend: () => {
    const phone = document.getElementById('waPreviewPhone')?.value;
    const message = document.getElementById('waPreviewMessage')?.value;
    const name = document.getElementById('waPreviewName')?.textContent || '';
    if (!UI.waSend(phone, message, { label: name, name, skipPreview: true })) return;
    document.getElementById('waPreviewModal')?.classList.add('hidden');
  },

  whatsappDirect: (phone, message) => UI.waSend(phone, message),

  // ============================================================
  // 📲 نافذة الواتساب الاحترافية — مركز تحكّم موحّد
  // contactId: رقم العميل/المورد | ctx: سياق إضافي {invoice, isSupplier}
  // ============================================================
  waMenu: (contactId, ctx = {}) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === contactId);
    if (!c && !ctx.invoice) return UI.toast('لا يوجد بيانات لهذا الطرف', 'error');
    const pvHide = c && typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c);   // 🔒 مفيش كشف ولا تذكير
    const name = c ? c.name : (ctx.invoice?.customerName || 'عميل');
    let phone = c ? (c.phone || '') : '';

    const bal = (c && typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : 0;
    const info = (typeof ContactLedger !== 'undefined') ? ContactLedger.interpretBalance(bal) : { amount: 0, label: '' };

    // نبني أزرار الخيارات المتاحة حسب السياق
    let options = '';
    // 1) رسالة من القوالب
    options += `<button class="btn w-full mb-2" style="background:#25D366;color:white;border:none;font-weight:800;text-align:right;padding:12px 14px;"
      onclick="UI._waAction('message', ${contactId})">💬 إرسال رسالة (من القوالب)</button>`;
    // 2) كشف الحساب
    // 📨 V20.6: اللى ليه ورقة بيظهر بالاختيارين (رسالة نصية أو PDF)
    const duo = (action, doc, label, extra) => `<div class="sk-row"><div class="sk-h" style="text-align:right;margin:8px 0 6px;">${label}</div>${SendKit.btns({ fn: 'UI._waAction', args: `'${action}',${contactId},${extra || 'null'}`, doc, cid: contactId, label: '' })}</div>`;
    if (!pvHide) options += duo('statement', 'statement', '📒 كشف الحساب');
    // 3) تذكير بالمديونية (لو عليه فلوس)
    if (bal > 0.01 && !pvHide) {
      options += duo('reminder', 'reminder', `🔔 تذكير بالمديونية (${UI.cur(info.amount)})`);
    }
    // 4) الفاتورة الأخيرة (لو فيه فاتورة في السياق أو للعميل فواتير)
    const lastInv = ctx.invoice || (S.invoices || []).filter(v => v.customerId === contactId).sort((a,b)=>new Date(b.date)-new Date(a.date))[0];
    if (lastInv) {
      options += duo('invoice', 'invoice', `🧾 الفاتورة الأخيرة (#${lastInv.id})`, lastInv.id);
    }

    const old = document.getElementById('waMenuModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'waMenuModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99998';
    modal.innerHTML = `
      <div class="login-card" style="max-width:420px;text-align:right;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:40px;">📲</div>
          <h3 style="font-size:19px;font-weight:900;margin:4px 0 0;">إرسال واتساب</h3>
          <div style="font-size:13px;color:var(--text-secondary);margin-top:2px;">${UI.esc(name)}${phone ? ` • ${UI.esc(phone)}` : ' • (بدون رقم)'}</div>
        </div>
        <div style="margin-bottom:8px;">${options}</div>
        <button class="btn btn-secondary w-full" onclick="document.getElementById('waMenuModal').remove()">إغلاق</button>
      </div>`;
    document.body.appendChild(modal);
  },

  // ينفّذ الخيار المختار من نافذة الواتساب
  _waAction: (action, contactId, invoiceId, format, typed) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === contactId);
    const showroom = S.settings.showroomName || '';
    let phone = typed || (c ? (c.phone || '') : '');   // typed = الرقم اللى اتكتب دلوقتى (حتى لو مااتحفظش)
    const name = c ? c.name : 'عميل';

    // 📵 لو مفيش رقم: نفتح Modal نسأل بيه
    // (الـ prompt() مش شغّال أصلاً فى Electron — كان بيرجع null على طول)
    if (!phone) {
      return UI._waAskPhone(action, contactId, invoiceId, name, format);
    }

    const bal = (c && typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : 0;
    const info = (typeof ContactLedger !== 'undefined') ? ContactLedger.interpretBalance(bal) : { amount: 0 };
    const M = S.settings.messages || {};
    let msg = '';

    if (action === 'message') {
      msg = UI.fillTemplate(M.customerStatement || M.customerDebtReminder || 'السلام عليكم {name} 🌹\n{showroom}',
        { name, amount: UI.cur(info.amount), showroom });
    } else if (action === 'statement') {
      // نستخدم دالة بناء الكشف لو موجودة
      if (typeof CRMModule !== 'undefined' && CRMModule.buildStatementText && c) {
        msg = CRMModule.buildStatementText(c);
      } else {
        msg = UI.fillTemplate(M.customerStatement || 'كشف حساب {name}\nالرصيد: {amount}\n{showroom}',
          { name, amount: UI.cur(info.amount), showroom });
      }
    } else if (action === 'reminder') {
      msg = UI.fillTemplate(M.customerDebtReminder || 'تذكير: عليكم {amount}\n{showroom}',
        { name, amount: UI.cur(info.amount), showroom });
    } else if (action === 'invoice') {
      // 🧾 V20.6: نفس مسار الفاتورة فى كل الشاشات (رسالة أو PDF)
      document.getElementById('waMenuModal')?.remove();
      return InvoiceSend.send(invoiceId, format, typed);
    }

    document.getElementById('waMenuModal')?.remove();
    // 📨 الكشف والتذكير ليهم ورقة ← رسالة نصية أو PDF
    if (c && (action === 'statement' || action === 'reminder')) {
      return SendKit.send({ doc: { kind: action, id: contactId }, text: msg, phone: UI.normalizePhone(phone), name, customerId: contactId, format,
        label: `${action === 'statement' ? 'كشف حساب' : 'تذكير بالمديونية'} — ${name}`, refType: action, refId: contactId });
    }
    UI.whatsappPreview(UI.normalizePhone(phone), msg, name, { customerId: contactId });
  },

  /* ============================================================
     ✍️ ask — خانة كتابة فى نافذة (بديل prompt() اللى مش شغّال فى Electron)
     await UI.ask({ title, label, value, placeholder }) ← النص أو null
     ============================================================ */
  ask: ({ title, label, value, placeholder, type } = {}) => new Promise((resolve) => {
    document.getElementById('uiAskModal')?.remove();
    const m = document.createElement('div');
    m.id = 'uiAskModal'; m.className = 'modal-overlay'; m.style.zIndex = '2147483600';
    m.innerHTML = `
      <div class="login-card" style="max-width:420px;text-align:right;">
        <h3 style="font-size:17px;font-weight:900;margin:0 0 10px;">${UI.esc(title || '')}</h3>
        ${label ? `<label class="form-label">${UI.esc(label)}</label>` : ''}
        <input id="uiAskInput" type="${type || 'text'}" class="form-input" style="font-size:16px;" placeholder="${UI.esc(placeholder || '')}">
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button id="uiAskNo" class="btn btn-secondary" style="flex:1;">إلغاء</button>
          <button id="uiAskOk" class="btn btn-primary" style="flex:2;font-weight:900;">✅ تمام</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    const inp = m.querySelector('#uiAskInput'); inp.value = value == null ? '' : String(value);
    const done = (v) => { m.remove(); resolve(v); };
    m.querySelector('#uiAskOk').onclick = () => done(inp.value.trim());
    m.querySelector('#uiAskNo').onclick = () => done(null);
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value.trim()); else if (e.key === 'Escape') { e.preventDefault(); done(null); } });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  }),

  /* ============================================================
     📵 _waAskPhone — Modal لطلب رقم واتساب لو العميل مسجّل من غير رقم
     بديل الـ prompt() اللى مش بيشتغل فى Electron.
     ============================================================ */
  _waAskPhone: (action, contactId, invoiceId, name, format) => {
    const go = `UI._waAskPhoneDo('${action}', ${contactId}, ${invoiceId || 'null'}, ${format ? `'${format}'` : 'null'})`;
    const known = !!Core.get().customers.find(x => x.id === contactId);
    const old = document.getElementById('waAskPhoneModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'waAskPhoneModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '2147483647';
    modal.innerHTML = `
      <div class="login-card" style="max-width:420px;text-align:right;">
        <div style="text-align:center;margin-bottom:12px;">
          <div style="font-size:40px;">📵</div>
          <h3 style="font-size:18px;font-weight:900;margin:4px 0;">مفيش رقم مسجّل</h3>
          <div style="font-size:13px;color:var(--text-secondary);">${UI.esc(name || '')}</div>
        </div>
        <div class="login-field">
          <label class="form-label">📞 اكتب رقم الواتساب</label>
          <input type="tel" id="wa_ask_phone" class="form-input" placeholder="01012345678"
                 style="text-align:center;font-size:18px;font-weight:800;letter-spacing:1px;"
                 oninput="UI._waAskPreview()"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();${go};}">
          <div id="wa_ask_hint" style="font-size:11px;color:var(--text-secondary);margin-top:6px;text-align:center;">
            اكتب الرقم بأى شكل — البرنامج هيظبطه للصيغة الدولية تلقائياً
          </div>
        </div>
        <div class="login-field" ${known ? '' : 'style="display:none;"'}>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
            <input type="checkbox" id="wa_ask_save" checked style="width:16px;height:16px;">
            <span>احفظ الرقم فى بيانات العميل</span>
          </label>
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('waAskPhoneModal').remove()">إلغاء</button>
          <button class="btn" style="flex:1;background:#25D366;color:white;border:none;font-weight:800;"
                  onclick="${go}">📲 متابعة</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('wa_ask_phone')?.focus(), 100);
  },

  // معاينة حية للرقم بعد التطبيع — العميل يشوف الصيغة اللى هتتبعت فعلاً
  _waAskPreview: () => {
    const raw = document.getElementById('wa_ask_phone')?.value || '';
    const hint = document.getElementById('wa_ask_hint');
    if (!hint) return;
    if (!raw.trim()) {
      hint.textContent = 'اكتب الرقم بأى شكل — البرنامج هيظبطه للصيغة الدولية تلقائياً';
      hint.style.color = 'var(--text-secondary)';
      return;
    }
    const norm = UI.normalizePhone(raw);
    const ok = UI.isValidPhone(raw);
    hint.textContent = ok ? `✅ هيتبعت لـ: ${norm}` : '⚠️ الرقم لسه ناقص';
    hint.style.color = ok ? 'var(--green)' : 'var(--red)';
  },

  _waAskPhoneDo: (action, contactId, invoiceId, format) => {
    const raw = document.getElementById('wa_ask_phone')?.value || '';
    if (!UI.isValidPhone(raw)) return UI.toast('اكتب رقم موبايل صحيح', 'error');
    const norm = UI.normalizePhone(raw);

    // حفظ الرقم فى بيانات العميل لو اختار كده (مايسألش تانى مرة جاية)
    if (document.getElementById('wa_ask_save')?.checked) {
      const c = Core.get().customers.find(x => x.id === contactId);
      if (c) { c.phone = norm; Core.save(); }
    }
    document.getElementById('waAskPhoneModal')?.remove();
    UI._waAction(action, contactId, invoiceId, format, norm);
  }
};

window.UI = UI;