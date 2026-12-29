/* ============================================================
   send-share.js — 📤 V20.6: مشاركة ملف الـ PDF من التابلت والموبايل
   ============================================================
   لينك الواتساب بيشيل كلام بس. فلو كمبيوتر المعرض مش متاح يبعت الملف:
     ① الورقة بتتعمل PDF جوه الجهاز نفسه (نفس شكل ورقة الكمبيوتر)
     ② «📤 شارك الملف» ← شاشة المشاركة بتاعة الجهاز ← واتساب ← العميل
   المتصفح بيطلب دوسة قبل المشاركة، عشان كده فيه زرار بعد التجهيز.
   من غير مكتبات برّه: الصفحة بتترسم صورة، والصور بتتحط فى ملف PDF.
   ============================================================ */
'use strict';

const SendShare = {
  W: 794, H: 1123, PAD: 40,     // A4 على 96 نقطة
  _f: null, _m: null,

  /* ---------- 📄 الورقة ← PDF ---------- */
  _b64: (url) => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.blob(); })
    .then(b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); })),
  /* الخطوط جوه الصورة نفسها (الصورة مابتقدرش تحمّل حاجة من برّه) */
  _fonts: async () => {
    if (SendShare._fontCss) return SendShare._fontCss;
    const base = new URL('styles/fonts.css', document.baseURI);
    let css = await fetch(base).then(r => r.text());
    const urls = [...new Set([...css.matchAll(/url\('([^']+)'\)/g)].map(m => m[1]))];
    for (const u of urls) css = css.split(`url('${u}')`).join(`url('${await SendShare._b64(new URL(u, base))}')`);
    return (SendShare._fontCss = css);
  },
  /* فين نقطع الصفحة: بين الصفوف مش فى نصها */
  _breaks: (doc, total, room) => {
    const ends = [...doc.querySelectorAll('tr, .pk-box, .pk-cards, .pk-tiles, .pk-final, .pk-due, .pk-sign, .pk-thanks, .pk-egy, .pk-top')]
      .map(e => e.getBoundingClientRect().bottom).filter(y => y > 0).sort((a, b) => a - b);
    const cuts = [0];
    while (total - cuts[cuts.length - 1] > room && cuts.length < 60) {
      const from = cuts[cuts.length - 1], fit = ends.filter(y => y > from + 40 && y <= from + room);
      cuts.push(Math.ceil(fit.length ? fit[fit.length - 1] : from + room));
    }
    return cuts.concat(total);
  },
  /* الصور ← ملف PDF (صفحة A4 لكل صورة) */
  _pdf: (pages) => {
    const enc = (s) => Uint8Array.from(s, c => c.charCodeAt(0) & 255), parts = [], off = [];
    let len = 0; const add = (x) => { const b = typeof x === 'string' ? enc(x) : x; parts.push(b); len += b.length; };
    const obj = (n, head, data) => { off[n] = len; add(`${n} 0 obj\n${head}`); if (data) { add('\nstream\n'); add(data); add('\nendstream'); } add('\nendobj\n'); };
    add('%PDF-1.4\n');
    const N = pages.length, kid = (i) => 3 + i * 3;
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((_, i) => `${kid(i)} 0 R`).join(' ')}] >>`);
    pages.forEach((p, i) => {
      const k = kid(i), draw = enc('q 595.28 0 0 841.89 0 0 cm /I Do Q');
      obj(k, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I ${k + 2} 0 R >> >> /Contents ${k + 1} 0 R >>`);
      obj(k + 1, `<< /Length ${draw.length} >>`, draw);
      obj(k + 2, `<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>`, p.jpg);
    });
    const xref = len, n = 3 + N * 3;
    add(`xref\n0 ${n}\n0000000000 65535 f \n` + Array.from({ length: n - 1 }, (_, i) => `${String(off[i + 1]).padStart(10, '0')} 00000 n \n`).join(''));
    add(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parts, { type: 'application/pdf' });
  },
  make: async (p) => {
    const S = SendShare, inner = S.W - S.PAD * 2, room = S.H - S.PAD * 2;
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = `position:fixed;left:-10000px;top:0;width:${inner}px;height:${room}px;border:0;opacity:0;pointer-events:none;`;
    document.body.appendChild(f);
    try {
      await new Promise((ok) => { f.onload = ok; f.srcdoc = PrintKit.page(p.html, { css: p.css }); });
      const doc = f.contentDocument;
      const fonts = await S._fonts();   // للصورة بس — القياس هنا بالخط اللى فى styles/fonts.css (الحماية بتمنع الخطوط المدمجة فى الصفحة)
      for (const im of doc.querySelectorAll('img')) { try { im.src = await S._b64(im.src); } catch (_) { im.remove(); } }
      if (doc.fonts && doc.fonts.ready) { try { await Promise.all([400, 600, 700, 800, 900].map(w => doc.fonts.load(`${w} 14px Cairo`, 'ع1'))); } catch (_) {} await doc.fonts.ready; }
      await new Promise(r => setTimeout(r, 60));
      const total = Math.ceil(doc.body.scrollHeight), cuts = S._breaks(doc, total, room);
      const css = fonts + '\n' + [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n');
      const body = [...doc.body.childNodes].map(n => new XMLSerializer().serializeToString(n)).join('');
      const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${total}"><foreignObject x="0" y="0" width="${inner}" height="${total}">` +
        `<html xmlns="http://www.w3.org/1999/xhtml" dir="rtl" lang="ar"><head><style>${xml(css)}</style></head><body style="width:${inner}px;margin:0">${body}</body></html></foreignObject></svg>`;
      const load = () => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('الورقة مااترسمتش')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); });
      let img = await load(); await new Promise(r => setTimeout(r, 150)); img = await load();   // سفارى بيرسم الخطوط من تانى مرة
      const K = 2, pages = [];
      for (let i = 0; i < cuts.length - 1; i++) {
        const h = cuts[i + 1] - cuts[i]; if (h < 4) continue;
        const cv = document.createElement('canvas'); cv.width = S.W * K; cv.height = S.H * K;
        const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
        x.save(); x.beginPath(); x.rect(S.PAD * K, S.PAD * K, inner * K, h * K); x.clip();
        x.drawImage(img, S.PAD * K, (S.PAD - cuts[i]) * K, inner * K, total * K); x.restore();
        const jpg = await new Promise((ok, no) => cv.toBlob(b => b ? b.arrayBuffer().then(a => ok(new Uint8Array(a))) : no(new Error('الصورة مااتعملتش')), 'image/jpeg', 0.88));
        pages.push({ w: cv.width, h: cv.height, jpg });
      }
      return new File([S._pdf(pages)], PrintKit._safeName(p.file) + '.pdf', { type: 'application/pdf' });
    } finally { f.remove(); }
  },

  /* ---------- 📤 النافذة ---------- */
  can: (file) => { try { return !!(navigator.canShare && navigator.canShare({ files: [file] })); } catch (_) { return false; } },
  /* m: { phone, body, opts: { doc, name }, why } */
  open: async (m) => {
    SendShare.close();
    const p = SendPapers.build(m.opts.doc);
    if (!p) { UI.toast('الورقة مش متاحة', 'error'); return false; }
    SendShare._m = m;
    const el = document.createElement('div');
    el.id = 'sendShareModal'; el.className = 'modal-overlay'; el.style.zIndex = '2147483600';
    el.innerHTML = `<div class="login-card sk-share"><div style="font-size:40px;">📄</div><h3 style="font-weight:900;margin:4px 0;">${UI.esc(p.title)}</h3>
      ${m.why ? `<div style="font-size:12.5px;color:var(--text-secondary);">${UI.esc(m.why)}</div>` : ''}
      <div class="st" id="ssSt">⏳ بجهّز الملف…</div><div id="ssBtns"></div>
      <button class="btn btn-secondary" data-esc onclick="SendShare.close()">إغلاق</button></div>`;
    document.body.appendChild(el);
    try { SendShare._f = await SendShare.make(p); }
    catch (e) {
      console.warn('[SendShare]', e);
      const s = document.getElementById('ssSt'); if (s) s.textContent = '❌ الملف مااتعملش على الجهاز ده. ابعتها رسالة نصية، أو ابعت الملف من كمبيوتر المعرض.';
      return false;
    }
    const s = document.getElementById('ssSt'), b = document.getElementById('ssBtns');
    if (!s || !b) return false;   // النافذة اتقفلت
    const name = UI.esc(m.opts.name || m.phone || 'العميل');
    if (SendShare.can(SendShare._f)) {
      s.innerHTML = `✅ الملف جاهز. دوس «شارك الملف» ← اختار واتساب ← اختار <b>${name}</b> ← إرسال`;
      b.innerHTML = `<button class="btn" style="background:#25D366;color:#fff;border:none;" onclick="SendShare.share()">📤 شارك الملف</button>
        <button class="btn btn-secondary" onclick="SendShare.save()">💾 احفظه على الجهاز</button>`;
    } else {
      s.innerHTML = `✅ الملف جاهز، بس المتصفح ده مابيشاركش ملفات. احفظه، وافتح شات <b>${name}</b>، وارفقه بإيدك`;
      b.innerHTML = `<button class="btn btn-primary" onclick="SendShare.save()">💾 1) احفظ الملف</button>
        <button class="btn" style="background:#25D366;color:#fff;border:none;" onclick="SendShare.chat()">📲 2) افتح الشات</button>`;
    }
    return true;
  },
  _full: () => { const m = SendShare._m; return (typeof Brand !== 'undefined' && Brand.compose) ? Brand.compose(m.body || '', { name: m.opts.name, customerId: m.opts.customerId }) : (m.body || ''); },
  share: async () => {
    try { await navigator.share({ files: [SendShare._f], text: SendShare._full() }); SendShare.close(); }
    catch (e) { if (e && e.name !== 'AbortError') { UI.toast('المشاركة مااشتغلتش، احفظ الملف وارفقه بإيدك', 'warning'); SendShare.save(); } }
  },
  save: () => {
    const a = document.createElement('a'), u = URL.createObjectURL(SendShare._f);
    a.href = u; a.download = SendShare._f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 60000);
  },
  chat: () => { const m = SendShare._m; UI.openExternal(`https://wa.me/${UI.normalizePhone(m.phone)}?text=${encodeURIComponent(SendShare._full())}`); },
  close: () => { document.getElementById('sendShareModal')?.remove(); SendShare._f = null; SendShare._m = null; }
};

if (typeof window !== 'undefined') window.SendShare = SendShare;
