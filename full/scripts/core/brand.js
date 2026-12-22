/* ============================================================
   brand.js — الهوية الموحّدة لكل رسالة بتخرج من البرنامج
   ============================================================
   العميل بيستقبل رسايل كتير من ناس كتير. اللى بيفرّق إن رسايلك
   يبقى ليها شكل ثابت يتعرّف عليه من أول سطر من غير ما يقرا —
   ده اسمه الاتساق البصرى، ونفس اللى بتعمله البنوك فى رسايلها.

   ترتيب أى رسالة بتخرج من البرنامج (من فوق لتحت):

      ┌─ 1. الترويسة        اسم المعرض + الرقم + العنوان
      ├─ 2. رسالة البداية   (اختيارية — نفسها على كل الرسايل)
      ├─ 3. نص الرسالة      الفاتورة / الكشف / التذكير…
      ├─ 4. رسالة الختام    (اختيارية — نفسها على كل الرسايل)
      └─ 5. التوقيع         تم التطوير بواسطة شركة ايجى كود

   مين يتحكم فى إيه:
     • صاحب المحل (من الإعدادات): شكل الترويسة، ورسالة البداية
       والختام.
     • المطوّر بس (من نافذة الكود الخفى): تشغيل/إيقاف الترويسة،
       التوقيع، وأرقام التليفون فيهم. إعدادات التوقيع محفوظة فى
       S.settings.brandLock، ومفيش أى شاشة عادية بتكتب فيها.

   📱 تنسيق الواتساب المدعوم:
      *غامق*   _مائل_   ~مشطوب~   ```ثابت العرض```
   ============================================================ */
'use strict';

const Brand = {

  /* علامة خفية بنحطها فى آخر الرسالة عشان نعرف إنها اتلبست
     الهوية قبل كده، فمانكررش الترويسة لو الرسالة عدّت مرتين.
     رمز المسافة الصفرية — مش بيبان للعميل خالص. */
  MARK: '​',

  COMPANY: 'شركة ايجى كود',
  COMPANY_PHONE: '01149401072',

  /* ---------- إعدادات صاحب المحل (الافتراضى) ---------- */
  DEFAULTS: {
    enabled: true,
    icon: '🏛️',           // رمز يظهر جنب اسم المعرض
    style: 'lines',        // lines | frame | minimal
    tagline: '',           // سطر تحت الاسم (اختيارى)
    showPhone: true,       // رقم المعرض فى الترويسة
    showAddress: false,    // عنوان المعرض
    phone: '',             // رقم المعرض (لو فاضى بنستخدم بتاع الإعدادات)
    address: '',
    // 💬 رسالة البداية والختام — بتتطبّق على كل الرسايل
    introEnabled: false,
    introText: 'السلام عليكم ورحمة الله 🌹',
    outroEnabled: false,
    outroText: 'لأى استفسار احنا تحت أمرك فى أى وقت 💛'
  },

  /* ---------- إعدادات المطوّر المقفولة (الكود الخفى بس) ---------- */
  LOCK_DEFAULTS: {
    footerEnabled: true,       // التوقيع ظاهر
    footerShowPhone: true,     // رقم الشركة فى التوقيع
    company: 'شركة ايجى كود',
    companyPhone: '01149401072'
  },

  /* مفاتيح مقفولة — لو حد بعتها لـ setCfg بتتشال */
  _LOCK_KEYS: ['showDeveloper', 'footerEnabled', 'footerShowPhone', 'company', 'companyPhone'],

  cfg: () => {
    const S = Core.get();
    const saved = Object.assign({}, S.settings.brand || {});
    Brand._LOCK_KEYS.forEach(k => delete saved[k]);
    return Object.assign({}, Brand.DEFAULTS, saved);
  },

  setCfg: (patch) => {
    const S = Core.get();
    const clean = Object.assign({}, patch);
    Brand._LOCK_KEYS.forEach(k => delete clean[k]);   // مايتغيّروش من الإعدادات العادية
    S.settings.brand = Object.assign({}, Brand.cfg(), clean);
    Brand._LOCK_KEYS.forEach(k => delete S.settings.brand[k]);
    Core.save();
    return S.settings.brand;
  },

  lock: () => {
    const S = Core.get();
    return Object.assign({}, Brand.LOCK_DEFAULTS, S.settings.brandLock || {});
  },

  /* ⚠️ بتتنادى من نافذة الكود الخفى بس (secret-code.js) */
  setLock: (patch) => {
    const S = Core.get();
    S.settings.brandLock = Object.assign({}, Brand.lock(), patch || {});
    Core.save();
    return S.settings.brandLock;
  },

  /* ============================================================
     🎨 header — ترويسة الرسالة
     ============================================================ */
  header: () => {
    const S = Core.get();
    const c = Brand.cfg();
    if (!c.enabled) return '';

    const name = (S.settings.showroomName || '').trim();
    if (!name) return '';

    const icon = c.icon ? c.icon + ' ' : '';
    const phone = (c.phone || S.settings.showroomPhone || '').trim();
    const lines = [];

    if (c.style === 'frame') {
      const inner = `${icon}${name}`;
      const width = Math.min(Math.max(inner.length + 4, 18), 30);
      lines.push('┏' + '━'.repeat(width) + '┓');
      lines.push(`  ${icon}*${name}*`);
      lines.push('┗' + '━'.repeat(width) + '┛');
    } else if (c.style === 'minimal') {
      lines.push(`${icon}*${name}*`);
    } else {
      lines.push(`${icon}*${name}*`);
      lines.push('━━━━━━━━━━━━━━━');
    }

    if (c.tagline) lines.push(`_${c.tagline}_`);
    if (c.showPhone && phone) lines.push(`📞 ${phone}`);
    if (c.showAddress && c.address) lines.push(`📍 ${c.address}`);

    if (c.style !== 'lines' && (c.tagline || (c.showPhone && phone) || (c.showAddress && c.address))) {
      lines.push('━━━━━━━━━━━━━━━');
    }

    return lines.join('\n');
  },

  /* ============================================================
     ✍️ footer — توقيع المطوّر
     ============================================================
     بيتحكم فيه من نافذة الكود الخفى بس. مفيش مفتاح ليه فى
     الإعدادات العادية — صاحب المحل مايقدرش يشيله.
     ============================================================ */
  footer: () => {
    const L = Brand.lock();
    if (!L.footerEnabled) return '';
    const company = String(L.company || Brand.COMPANY).trim();
    const phone = String(L.companyPhone || '').trim();
    const lines = ['━━━━━━━━━━━━━━━', `_تم التطوير بواسطة ${company}_`];
    if (L.footerShowPhone && phone) lines.push(`📱 ${phone}`);
    return lines.join('\n');
  },

  /* ---------- 💬 رسالة البداية والختام ---------- */
  _part: (on, text, ctx) => {
    if (!on || !String(text || '').trim()) return '';
    if (typeof MsgVars !== 'undefined') return MsgVars.fill(text, {}, ctx || {});
    return String(text).trim();
  },
  intro: (ctx) => { const c = Brand.cfg(); return Brand._part(c.introEnabled, c.introText, ctx); },
  outro: (ctx) => { const c = Brand.cfg(); return Brand._part(c.outroEnabled, c.outroText, ctx); },

  /* ============================================================
     🎁 wrap — يلبّس أى رسالة الهوية
     ============================================================
     ctx اختيارى: { name, customerId } — عشان لو رسالة البداية
     فيها {name} تتبدل باسم العميل.

     بيشيل أى ترويسة أو توقيع قديم الأول عشان مايتكررش، وبعدين
     يحط الأجزاء الخمسة بالترتيب.
     ============================================================ */
  wrap: (body, ctx) => {
    let text = String(body || '').trim();
    if (!text) return text;

    // اتلبست قبل كده؟ مانعملش حاجة
    if (text.includes(Brand.MARK)) return text;

    const S = Core.get();
    const name = (S.settings.showroomName || '').trim();
    const rxName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    /* 🧾 V9: المستندات (فاتورة، مرتجع، إيصال، كشف) بتبدأ بعنوانها
       ("فاتورة بيع رقم 54") وتحتها اسم المعرض. لو اسم المعرض فى أول
       3 سطور من غير ما يكون أول سطر ← ده مستند ليه ترويسته، فمانحطش
       الترويسة العامة فوقه (عشان العنوان يفضل أول حاجة). */
    const firstLines = text.split('\n').slice(0, 3);
    const docHasOwnHeader = Boolean(name) && firstLines.slice(1).some(l => l.includes(name)) && !firstLines[0].includes(name);

    // 🧹 نشيل الترويسة القديمة لو القالب فيه واحدة يدوية
    if (name && !docHasOwnHeader) {
      const rx = new RegExp('^\\s*(معرض\\s+)?[^\\n]*' + rxName + '[^\\n]*\\n(━+\\n)?', '');
      text = text.replace(rx, '').trim();
    }

    // 🧹 ونشيل توقيع EGYCODE القديم لو موجود
    text = text
      .replace(/━+\s*\n?\s*_?تم التطوير بواسطة[\s\S]*$/m, '')
      .replace(/تم التطوير بواسطة[\s\S]*$/m, '')
      .replace(/للتواصل:\s*\d+\s*$/m, '')
      .trim();

    // ونشيل اسم المعرض لو كان فى الآخر لوحده
    if (name) text = text.replace(new RegExp('\\n\\s*' + rxName + '\\s*$'), '').trim();

    const parts = [
      docHasOwnHeader ? '' : Brand.header(),
      Brand.intro(ctx),
      text,
      Brand.outro(ctx),
      Brand.footer()
    ];
    return parts.filter(Boolean).join('\n\n') + Brand.MARK;
  },

  /* نسخة للعرض: نفس wrap بس من غير العلامة الخفية */
  compose: (body, ctx) => Brand.wrap(body, ctx).split(Brand.MARK).join(''),

  /* ---------- معاينة (للإعدادات) ---------- */
  preview: () => {
    const sample = `👤 العميل: *محمود ناصف*\n\n📊 إجمالي الفاتورة: *8000*\n✅ المدفوع: *200*\n💰 الباقي: *7800*`;
    return Brand.compose(sample, { name: 'محمود ناصف' });
  }
};

if (typeof window !== 'undefined') window.Brand = Brand;
