/* ============================================================
   print-kit.js — الطباعة والـ PDF (V10)
   ============================================================
   المشكلة القديمة: window.print() كان بيطبع الشاشة كلها، والكشف
   بيطلع فى صفحة 3 تحت لوحة التحكم.

   دلوقتى كل ورقة بتتبنى لوحدها:
     PrintKit.print(body, opts)   ← إطار مخفى فيه الورقة بس ← الطابعة
     PrintKit.pdf(body, name)     ← Electron بيحفظها PDF فى المستندات
     PrintKit.sendPDF(...)        ← PDF وتتبعت واتساب كملف

   كل ورقة: ترويسة المعرض فوق + شريط EGYCODE الصغير تحت
   (التوقيع بيتحكم فيه من الكود الخفى بس — زى الرسايل).
   ============================================================ */
'use strict';

const PrintKit = {
  NAVY: '#0f2a44',
  GOLD: '#a07d1c',

  _base: () => { try { return location.href.replace(/[#?].*$/, '').replace(/[^/]*$/, ''); } catch (_) { return ''; } },

  showroom: () => {
    const S = Core.get();
    const b = (typeof Brand !== 'undefined') ? Brand.cfg() : {};
    return {
      name: S.settings.showroomName || '',
      phone: (b.phone || S.settings.showroomPhone || '').trim(),
      address: (b.address || '').trim()
    };
  },

  /* 🏛️ الترويسة: العنوان الأول، وتحته اسم المعرض وبياناته */
  header: (title, metaHTML) => {
    const s = PrintKit.showroom();
    const info = [s.phone ? `📞 <span dir="ltr">${UI.esc(s.phone)}</span>` : '', s.address ? `📍 ${UI.esc(s.address)}` : ''].filter(Boolean).join(' • ');
    /* V17: العنوان فى النص (كل الورق: الكشف، الفاتورة، المرتجع، التقارير…)
       وتحته اسم المعرض وتليفونه — والتاريخ والفترة سطر لوحدهم تحت */
    return `
      <div class="pk-top">
        <div class="pk-t1">${UI.esc(title)}</div>
        <div class="pk-t2">${UI.esc(s.name)}</div>
        ${info ? `<div class="pk-t3">${info}</div>` : ''}
        ${metaHTML ? `<div class="pk-meta">${metaHTML}</div>` : ''}
      </div>`;
  },

  /* ✍️ شريط EGYCODE الصغير (بيتقفل من الكود الخفى بس) */
  footer: () => {
    const L = (typeof Brand !== 'undefined' && Brand.lock) ? Brand.lock() : { footerEnabled: true, companyPhone: '01149401072', footerShowPhone: true };
    if (!L.footerEnabled) return '';
    const phone = String(L.companyPhone || '').trim();
    return `<div class="pk-egy"><img src="assets/logo.png" alt=""> <b>EGYCODE</b> — بننجح ببعض${L.footerShowPhone && phone ? ` • لو عاوز سيستم زى ده كلّمنا <span dir="ltr">${UI.esc(phone)}</span>` : ''}</div>`;
  },

  CSS: `
    @page { size: A4; margin: 12mm 12mm 14mm; }
    * { box-sizing: border-box; }
    html, body { background: #fff; }
    body { font-family: 'Cairo', sans-serif; color: #1f2937; margin: 0; font-size: 12.5px; direction: rtl;
           -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .pk-top { text-align: center; border-bottom: 3px solid #0f2a44; padding-bottom: 10px; }
    .pk-t1 { font-size: 32px; font-weight: 900; color: #0f2a44; line-height: 1.25; display: flex; align-items: center; justify-content: center; gap: 14px; }
    .pk-t1::before, .pk-t1::after { content: ''; width: 70px; border-top: 3px solid #a07d1c; }
    .pk-t2 { font-size: 19px; font-weight: 700; color: #a07d1c; margin-top: 2px; }
    .pk-t3 { font-size: 11.5px; color: #64748b; margin-top: 2px; }
    .pk-meta { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 18px; text-align: right; font-size: 12px; color: #475569; line-height: 1.9;
               margin-top: 10px; padding-top: 8px; border-top: 1px dashed #cbd5e1; }
    .pk-meta b { color: #0f2a44; }
    .pk-box { display: flex; gap: 24px; flex-wrap: wrap; background: #f6f3ea; border: 1px solid #e7dfc6; border-radius: 10px; padding: 10px 14px; margin: 14px 0; font-size: 13px; }
    .pk-box .nm { font-size: 17px; font-weight: 900; color: #0f2a44; }
    .pk-box .k { color: #64748b; }
    .pk-tiles { display: grid; grid-template-columns: 1fr 1fr 1fr 1.25fr; gap: 10px; margin-bottom: 14px; }
    .pk-tile { border: 1px solid #e2e8f0; border-radius: 10px; padding: 9px 10px; text-align: center; }
    .pk-tile .l { font-size: 11.5px; color: #64748b; font-weight: 700; }
    .pk-tile .v { font-size: 17px; font-weight: 900; margin-top: 2px; color: #0f2a44; }
    .pk-tile.fin { background: #0f2a44; border-color: #0f2a44; }
    .pk-tile.fin .l { color: #e8d9a8; } .pk-tile.fin .v { color: #fff; font-size: 19px; }
    table.pk { width: 100%; border-collapse: collapse; }
    table.pk thead th { background: #0f2a44; color: #fff; font-weight: 700; font-size: 12px; padding: 8px 6px; }
    table.pk thead th:first-child { border-radius: 0 8px 0 0; } table.pk thead th:last-child { border-radius: 8px 0 0 0; }
    table.pk td { border-bottom: 1px solid #e5e7eb; padding: 7px 6px; vertical-align: top; }
    table.pk tbody tr:nth-child(even) td { background: #fafaf7; }
    table.pk tr { page-break-inside: avoid; }
    .pk-dt { width: 88px; font-size: 11.5px; color: #475569; text-align: center; white-space: nowrap; }
    .pk-desc .sub { font-size: 11px; color: #6b7280; margin-top: 2px; line-height: 1.7; }
    .pk-desc .note { font-size: 11.5px; color: #0f2a44; font-weight: 700; margin-top: 3px; background: #eef2f7; border-radius: 6px; padding: 2px 8px; display: inline-block; }
    .pk-num { width: 96px; text-align: center; font-weight: 700; white-space: nowrap; }
    .pk-bal { width: 122px; }
    .owe { color: #b91c1c; } .cred { color: #15803d; } .zero { color: #64748b; } .dash { color: #cbd5e1; }
    tr.pk-open td { background: #f6f3ea !important; font-weight: 700; }
    .pk-final { margin-top: 14px; border: 2.5px solid #0f2a44; border-radius: 12px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; page-break-inside: avoid; }
    .pk-final .l { font-size: 15px; font-weight: 700; color: #0f2a44; }
    .pk-final .v { font-size: 24px; font-weight: 900; white-space: nowrap; margin-inline-start: 12px; }
    .pk-final .w { font-size: 12px; color: #475569; margin-top: 2px; }
    .pk-due { margin-top: 8px; font-size: 12.5px; color: #92400e; background: #fef3c7; border-radius: 8px; padding: 6px 12px; display: inline-block; font-weight: 700; }
    .pk-sign { display: flex; justify-content: space-between; margin-top: 26px; font-size: 12px; color: #475569; page-break-inside: avoid; }
    .pk-sign div { width: 40%; border-top: 1px dashed #94a3b8; padding-top: 6px; text-align: center; }
    .pk-thanks { text-align: center; margin-top: 18px; font-size: 13px; color: #0f2a44; font-weight: 700; }
    .pk-egy { margin-top: 14px; border-top: 1px solid #e5e7eb; padding-top: 6px; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 10px; color: #94a3b8; }
    .pk-egy img { width: 20px; height: 20px; border-radius: 5px; }
    .pk-egy b { color: #f97316; }
    .pk-h3 { font-size: 15px; font-weight: 900; color: #0f2a44; margin: 16px 0 8px; }
    .pk-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin: 12px 0; }
  `,

  /* الصفحة الكاملة (بتتحمّل جوه إطار أو تتحفظ PDF) */
  page: (body, opts) => {
    opts = opts || {};
    const base = opts.base || PrintKit._base();
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8">
      ${base ? `<base href="${base}">` : ''}
      <title>${UI.esc(opts.title || 'ELMODEER')}</title>
      <link rel="stylesheet" href="styles/fonts.css">
      ${opts.appCss ? '<link rel="stylesheet" href="styles/base.css"><link rel="stylesheet" href="styles/components.css"><style>.hide-print,button,.btn,select,input{display:none!important}.card{box-shadow:none!important;border:1px solid #e5e7eb!important;break-inside:avoid;margin-bottom:12px!important}body{background:#fff!important;color:#1f2937!important}</style>' : ''}
      <style>${PrintKit.CSS}${opts.css || ''}</style></head>
      <body>${body}${opts.noFooter ? '' : PrintKit.footer()}${(typeof Showcase !== 'undefined') ? Showcase.watermarkHTML() : ''}</body></html>`;
  },

  /* 🖨️ طباعة الورقة بس — إطار مخفى */
  print: (body, opts) => new Promise((resolve) => {
    opts = opts || {};
    const old = document.getElementById('pkFrame'); if (old) old.remove();
    const f = document.createElement('iframe');
    f.id = 'pkFrame';
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none;';
    document.body.appendChild(f);
    const doc = f.contentDocument || (f.contentWindow && f.contentWindow.document);
    if (!doc) { resolve(false); return; }
    doc.open(); doc.write(PrintKit.page(body, opts)); doc.close();
    const go = () => {
      try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) { console.warn('[PrintKit]', e); }
      setTimeout(() => { f.remove(); resolve(true); }, 1500);
    };
    const ready = () => {
      const fonts = doc.fonts && doc.fonts.ready;
      if (fonts && fonts.then) fonts.then(() => setTimeout(go, 120), () => go()); else setTimeout(go, 400);
    };
    if (doc.readyState === 'complete') ready(); else f.onload = ready;
  }),

  canPDF: () => !!(window.egycode && window.egycode.savePDF),

  _safeName: (n) => String(n || 'ELMODEER').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90),

  /* 📄 حفظ PDF (Electron) — لو مش متاح بنفتح الطباعة (اختار "Save as PDF") */
  pdf: async (body, fileName, opts) => {
    opts = opts || {};
    if (!PrintKit.canPDF()) {
      UI.toast('📄 من نافذة الطباعة اختار "Microsoft Print to PDF" أو "Save as PDF"', 'info');
      await PrintKit.print(body, opts);
      return { ok: false, printed: true };
    }
    try {
      const r = await window.egycode.savePDF({ html: PrintKit.page(body, opts), fileName: PrintKit._safeName(fileName), folder: opts.folder || 'كشوف', overwrite: !!opts.overwrite });
      if (r && r.ok) {
        if (!opts.silent) {
          UI.toast(`✅ اتحفظ PDF: ${r.path}`, 'success');
          if (window.egycode.showItem) window.egycode.showItem(r.path);
        }
        return r;
      }
      UI.toast('❌ مقدرتش أحفظ الـ PDF: ' + ((r && r.error) || ''), 'error');
      return r || { ok: false };
    } catch (e) {
      UI.toast('❌ مقدرتش أحفظ الـ PDF: ' + (e.message || e), 'error');
      return { ok: false, error: e.message };
    }
  },

  /* 📲 PDF وتتبعت واتساب كملف — لو الواتساب مش مربوط الملف بيتحفظ وبيفتحلك مكانه */
  sendPDF: async ({ body, fileName, phone, caption, customerId, name, label, opts }) => {
    if (typeof WaEvents !== 'undefined' && customerId && WaEvents.optedOut(customerId)) {
      return UI.toast(`🔕 ${name || 'العميل'} طالب مايتبعتلوش رسايل`, 'info');
    }
    if (!phone) return UI.toast('📵 مفيش رقم موبايل مسجّل', 'error');
    if (typeof Demo !== 'undefined' && Demo.active()) return UI.toast('🧪 وضع تجريبى — الواتساب متوقف', 'info');
    const r = await PrintKit.pdf(body, fileName, Object.assign({}, opts || {}, { silent: true }));
    if (!r || !r.ok) return;
    const bridge = UI.waBridgeReady ? UI.waBridgeReady() : false;
    if (bridge && typeof WhatsApp !== 'undefined') {
      const q = WhatsApp.enqueue({ to: phone, body: caption || '📄', media: r.path, label: label || 'PDF', refType: 'pdf', ctx: { name, customerId } });
      if (q && q.ok) return UI.toast(`📲 الـ PDF فى الطريق لـ ${name || phone}`, 'success');
      UI.toast('❌ ' + ((q && q.error) || 'مقدرتش أبعته'), 'error');
    } else {
      UI.toast('📄 الواتساب مش مربوط — الـ PDF اتحفظ، ابعته من الواتساب كملف', 'info');
    }
    if (window.egycode && window.egycode.showItem) window.egycode.showItem(r.path);
  }
};

if (typeof window !== 'undefined') window.PrintKit = PrintKit;
