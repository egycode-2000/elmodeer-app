/* ============================================================
   msg-preview.js — معاينة الرسالة قبل الإرسال
   ============================================================
   أى زرار إرسال فى البرنامج (فاتورة، مرتجع، كشف حساب، إيصال
   تحصيل، تذكير، تقرير، مورد…) بيعدّى من UI.waSend. فالمعاينة
   اتحطت هناك مرة واحدة، وبقت شغالة فى كل الأماكن تلقائياً.

   النافذة فيها جزئين:
     ✏️ يمين: نص الرسالة — تقدر تعدّله قبل ما يتبعت.
     📱 شمال: الرسالة زى ما العميل هيشوفها بالظبط على موبايله —
        بالترويسة ورسالة البداية والختام والتوقيع، وبتتحدّث
        وانت بتكتب.

   المعاينة اختيارية: مفتاح "معاينة قبل الإرسال" فى الإعدادات،
   ونفس المفتاح موجود جوه النافذة نفسها.

   📦 لو أكتر من رسالة اتطلبت ورا بعض (كشوف لكذا عميل مثلاً)
   بتدخل طابور معاينة: "رسالة 2 من 5"، وتقدر تبعت أو تتخطى.
   ============================================================ */
'use strict';

const MsgPreview = {

  _queue: [],      // رسايل مستنية دورها فى المعاينة
  _cur: null,      // الرسالة المعروضة حالياً
  _shown: 0,       // عدّاد للعرض "2 من 5"

  /* ---------- هل المعاينة مفعّلة؟ (الافتراضى: أيوه) ---------- */
  enabled: () => {
    try { return Core.get().settings.waPreview !== false; }
    catch (_) { return true; }
  },

  setEnabled: (val) => {
    const S = Core.get();
    S.settings.waPreview = !!val;
    Core.log('معاينة الرسايل', val ? 'مفعّلة' : 'متوقفة — الإرسال مباشر');
    Core.save();
  },

  /* ============================================================
     📂 open — فتح المعاينة لرسالة
     item: { phone, body, name, opts }
     ============================================================ */
  open: (item) => {
    item = Object.assign({ phone: '', body: '', name: '', opts: {} }, item || {});
    // 📨 V20.6: رسالة ليها ورقة ← الكلام والشكل لكل اختيار لوحده
    const o = item.opts || {};
    if (o.doc && typeof SendKit !== 'undefined') {
      const doc = SendKit.seal(o.doc, o.customerId), p = SendPapers.build(doc);
      item.fmt = p && o.format === 'pdf' ? 'pdf' : 'text';
      item.paper = p; item.opts = Object.assign({}, o, { doc });
      item.bodies = { text: item.body, pdf: (p && p.caption) || item.body };
      item.body = item.bodies[item.fmt];
    }
    if (MsgPreview._cur) {
      MsgPreview._queue.push(item);
      MsgPreview._updateCounter();
      return;
    }
    MsgPreview._shown = 1;
    MsgPreview._show(item);
  },

  _total: () => MsgPreview._shown + MsgPreview._queue.length,

  _ctx: () => {
    const it = MsgPreview._cur || {};
    return { name: it.name, customerId: it.opts && it.opts.customerId };
  },

  /* ---------- رسم النافذة ---------- */
  _show: (item) => {
    MsgPreview._cur = item;
    document.getElementById('msgPreviewModal')?.remove();

    const esc = (s) => (typeof UI !== 'undefined' && UI.esc) ? UI.esc(s) : String(s);
    const m = document.createElement('div');
    m.id = 'msgPreviewModal';
    m.className = 'modal-overlay';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);padding:16px;';
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:14px;width:min(980px,100%);
                  max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(0,0,0,.35);overflow:hidden;direction:rtl;">

        <!-- الرأس -->
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:#075E54;color:#fff;flex:0 0 auto;">
          <span style="font-size:22px;">👁️</span>
          <div style="flex:1;min-width:0;">
            <div style="font-weight:900;font-size:16px;">معاينة الرسالة قبل الإرسال</div>
            <div style="font-size:12px;opacity:.85;" id="mpvTitle">${esc(item.name || item.opts.label || '')}</div>
            ${item.opts && item.opts.media ? `<div style="font-size:12px;font-weight:800;margin-top:3px;">📄 مرفق: ${esc(String(item.opts.media).split(/[\\\/]/).pop())}</div>` : ''}
          </div>
          <span id="mpvCounter" style="font-size:12px;font-weight:800;background:rgba(255,255,255,.18);border-radius:20px;padding:3px 10px;"></span>
          <button data-esc onclick="MsgPreview.cancel()" title="إغلاق (Esc)"
            style="background:transparent;border:none;color:#fff;font-size:22px;cursor:pointer;line-height:1;">✕</button>
        </div>

        <div id="mpvTabs"></div>
        <!-- الجسم -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px;padding:14px 16px;overflow:auto;flex:1 1 auto;">
          <div style="display:flex;flex-direction:column;min-width:0;">
            <label class="form-label" style="font-weight:800;">📞 رقم الواتساب</label>
            <input id="mpvPhone" class="form-input" style="direction:ltr;text-align:left;font-weight:800;margin-bottom:10px;"
                   placeholder="01xxxxxxxxx" value="${esc(item.phone || '')}">
            <label class="form-label" style="font-weight:800;"><span id="mpvBodyLbl">✏️ نص الرسالة</span> <span style="font-weight:600;font-size:11px;color:var(--text-secondary);">— تقدر تعدّل فيه</span></label>
            <textarea id="mpvBody" class="form-input" spellcheck="false"
              style="flex:1;min-height:300px;font-family:inherit;font-size:13px;line-height:1.8;resize:vertical;padding:10px;"
              oninput="MsgPreview._refresh()">${esc(item.body || '')}</textarea>
            <div style="font-size:11px;color:var(--text-secondary);margin-top:6px;line-height:1.7;">
              💡 الترويسة ورسالة البداية والختام والتوقيع بيتضافوا تلقائياً — مش محتاج تكتبهم هنا.
            </div>
          </div>

          <div style="display:flex;flex-direction:column;min-width:0;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;gap:8px;flex-wrap:wrap;">
              <label class="form-label" style="font-weight:800;margin:0;">📱 زى ما العميل هيشوفها</label>
              <span id="mpvRoute"></span>
            </div>
            <div id="mpvBubbleWrap" style="flex:1;overflow:auto;border-radius:10px;"></div>
            <div id="mpvWarn" style="display:none;margin-top:8px;padding:8px 10px;border-radius:8px;background:#FEF2F2;color:#991b1b;font-size:12px;font-weight:700;"></div>
          </div>
        </div>

        <!-- الأزرار -->
        <div style="display:flex;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--border,#e5e7eb);flex-wrap:wrap;flex:0 0 auto;">
          <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;margin-left:auto;">
            <input type="checkbox" id="mpvAlways" ${MsgPreview.enabled() ? 'checked' : ''}
                   onchange="MsgPreview.setEnabled(this.checked)">
            عاين قبل كل إرسال
          </label>
          ${item.paper && SendKit._person(item.opts.customerId) && SendKit.both() && SendKit.remembers() ? `<label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:700;cursor:pointer;">
            <input type="checkbox" id="mpvFav" ${item.opts.picked ? 'checked' : ''}> ⭐ افتكر اختيار ${esc(SendKit._person(item.opts.customerId).type === Core.SUPPLIER_TYPE ? 'المورد' : 'العميل')} ده</label>` : ''}
          <button class="btn btn-secondary" onclick="MsgPreview.cancel()">إلغاء</button>
          <button id="mpvSkip" class="btn btn-secondary" style="display:none;" onclick="MsgPreview.skip()">⏭️ تخطّى</button>
          <button id="mpvSendAll" class="btn" style="display:none;background:#128C7E;color:#fff;border:none;font-weight:800;" onclick="MsgPreview.sendAll()">📲 ابعت الكل</button>
          ${(typeof Demo !== 'undefined' && Demo.active())
            ? '<span style="background:#fef3c7;color:#92400e;border:1px solid #f59e0b;border-radius:8px;padding:6px 12px;font-weight:900;font-size:12px;">🧪 وضع تجريبى — الإرسال متوقف</span>'
            : '<button class="btn" style="background:#25D366;color:#fff;border:none;font-weight:900;padding-inline:22px;" id="mpvSend" onclick="MsgPreview.send()">📲 إرسال</button>'}
        </div>
      </div>`;
    document.body.appendChild(m);

    MsgPreview._tabs();
    MsgPreview._refresh();
    MsgPreview._updateCounter();
    setTimeout(() => document.getElementById(item.phone ? 'mpvBody' : 'mpvPhone')?.focus(), 30);
  },

  /* ---------- 💬📄 V20.6: رسالة نصية ولا PDF ---------- */
  _tabs: () => {
    const it = MsgPreview._cur, box = document.getElementById('mpvTabs'); if (!it || !box) return;
    const pdf = it.fmt === 'pdf';
    const r = document.getElementById('mpvRoute'), [txt, ok] = SendKit.route(it.fmt || (it.opts && it.opts.media ? 'pdf' : 'text'));
    if (r) { r.textContent = txt; r.style.cssText = `background:${ok ? '#D9FDD3' : '#FFF4E5'};color:${ok ? '#128C7E' : '#92400e'};border:1px solid ${ok ? '#25D366' : '#f59e0b'};border-radius:20px;padding:3px 12px;font-size:11px;font-weight:800;`; }
    box.className = it.paper && SendKit.both() ? 'sk-tabs' : '';
    box.innerHTML = it.paper && SendKit.both() ? `<button type="button" class="${pdf ? '' : 'on t'}" onclick="MsgPreview.setFormat('text')">${SendKit.FMT.text}</button><button type="button" class="${pdf ? 'on' : ''}" onclick="MsgPreview.setFormat('pdf')">${SendKit.FMT.pdf}</button>` : '';
    const l = document.getElementById('mpvBodyLbl'); if (l) l.textContent = pdf ? '✏️ الكلام اللى بيروح مع الملف' : '✏️ نص الرسالة';
    const s = document.getElementById('mpvSend'); if (s) s.textContent = pdf ? '📲 ابعت الـ PDF' : '📲 إرسال';
  },
  setFormat: (f) => {
    const it = MsgPreview._cur, ta = document.getElementById('mpvBody');
    if (!it || !it.paper || it.fmt === f || !ta) return;
    it.bodies[it.fmt] = ta.value;            // اللى اتعدّل بيفضل لو رجع للتبويب ده
    it.fmt = f; ta.value = it.bodies[f];
    const fav = document.getElementById('mpvFav'); if (fav) fav.checked = true;   // بدّل بإيده = اختيار
    MsgPreview._tabs(); MsgPreview._refresh();
  },
  /* الورقة زى ما العميل هيستلمها (نفس صفحة الـ PDF بالظبط) */
  _paper: (wrap, full) => {
    const p = MsgPreview._cur.paper;
    let cap = wrap.querySelector('.cap');
    if (!cap) {
      wrap.innerHTML = `<div class="sk-paper"><div class="bub"><div class="pg"><iframe title="معاينة الورقة" tabindex="-1"></iframe></div>
        <div class="nm"><b>PDF</b><span>${UI.esc(PrintKit._safeName(p.file))}.pdf</span></div><div class="cap"></div></div></div>`;
      cap = wrap.querySelector('.cap');
      const pg = wrap.querySelector('.pg'), f = wrap.querySelector('iframe');
      const fit = () => { try {
        const k = Math.max(0.3, (pg.clientWidth || 400) / 794), h = Math.max(1123, f.contentDocument ? f.contentDocument.documentElement.scrollHeight : 0);
        f.style.height = h + 'px'; f.style.transform = `scale(${k})`; f.style.marginBottom = `${Math.round(h * k - h)}px`;
      } catch (_) {} };
      f.onload = fit; fit();
      f.srcdoc = PrintKit.page(p.html, { css: (p.css || '') + 'body{padding:36px}' });
    }
    cap.innerHTML = MsgVars.toHTML(full);
  },

  /* ---------- تحديث الفقاعة وانت بتكتب ---------- */
  _refresh: () => {
    const body = document.getElementById('mpvBody')?.value || '';
    const wrap = document.getElementById('mpvBubbleWrap');
    if (!wrap) return;
    const full = (typeof Brand !== 'undefined' && Brand.compose)
      ? Brand.compose(body, MsgPreview._ctx()) : body;
    if (MsgPreview._cur && MsgPreview._cur.fmt === 'pdf') MsgPreview._paper(wrap, full);
    else wrap.innerHTML = (typeof MsgVars !== 'undefined')
      ? MsgVars.bubbleHTML(full)
      : `<pre style="white-space:pre-wrap;">${full}</pre>`;

    // تحذير لو فى متغيّر مكتوب غلط
    const warn = document.getElementById('mpvWarn');
    const left = (typeof UI !== 'undefined' && UI.unfilledVars) ? UI.unfilledVars(body) : [];
    if (warn) {
      warn.style.display = left.length ? 'block' : 'none';
      warn.textContent = left.length ? `⚠️ فى متغيّر مش معروف: ${left.join(' ')} — صحّحه أو امسحه قبل الإرسال` : '';
    }
  },

  _updateCounter: () => {
    const total = MsgPreview._total();
    const c = document.getElementById('mpvCounter');
    if (c) c.textContent = total > 1 ? `رسالة ${MsgPreview._shown} من ${total}` : '';
    const multi = MsgPreview._queue.length > 0;
    const sk = document.getElementById('mpvSkip');
    const sa = document.getElementById('mpvSendAll');
    if (sk) sk.style.display = multi ? '' : 'none';
    const demo = (typeof Demo !== 'undefined' && Demo.active());
    if (sa) sa.style.display = (multi && !demo) ? '' : 'none';
  },

  /* ---------- الانتقال للى بعدها ---------- */
  _next: () => {
    document.getElementById('msgPreviewModal')?.remove();
    MsgPreview._cur = null;
    const nxt = MsgPreview._queue.shift();
    if (nxt) { MsgPreview._shown++; MsgPreview._show(nxt); }
    else MsgPreview._shown = 0;
  },

  _dispatch: (item, phone, body) => {
    const opts = Object.assign({}, item.opts || {}, {
      skipPreview: true,
      name: item.name || (item.opts && item.opts.name) || '',
      label: (item.opts && item.opts.label) || item.name || ''
    });
    if (item.paper) {   // 📨 V20.6: الشكل اللى على التبويب ده + «افتكر اختيار العميل»
      const fav = item === MsgPreview._cur ? document.getElementById('mpvFav') : null;
      opts.format = item.fmt; opts.picked = !!(fav && fav.checked);
      if (item.fmt === 'pdf') { opts.pdfBody = body; body = item.bodies.text; }
    } else delete opts.doc;
    return UI.waSend(phone, body, opts);
  },

  /* ---------- الأزرار ---------- */
  send: () => {
    const item = MsgPreview._cur;
    if (!item) return;
    if (typeof Demo !== 'undefined' && Demo.active()) return UI.toast('🧪 وضع تجريبى — الإرسال متوقف', 'warning');
    const phone = document.getElementById('mpvPhone')?.value || '';
    const body = document.getElementById('mpvBody')?.value || '';
    if (!body.trim()) return UI.toast('الرسالة فاضية', 'error');
    if (!MsgPreview._dispatch(item, phone, body)) return;   // waSend قال السبب فى إشعار
    MsgPreview._next();
  },

  skip: () => MsgPreview._next(),

  /* إرسال الحالية + كل اللى فى الطابور من غير معاينة */
  sendAll: () => {
    const item = MsgPreview._cur;
    if (!item) return;
    if (typeof Demo !== 'undefined' && Demo.active()) return UI.toast('🧪 وضع تجريبى — الإرسال متوقف', 'warning');
    const phone = document.getElementById('mpvPhone')?.value || '';
    const body = document.getElementById('mpvBody')?.value || '';
    const rest = MsgPreview._queue.splice(0);
    let n = 0;
    if (MsgPreview._dispatch(item, phone, body)) n++;
    rest.forEach(it => { if (MsgPreview._dispatch(it, it.phone, it.body)) n++; });
    MsgPreview._queue = [];
    MsgPreview._next();
    UI.toast(`📲 اتبعت ${n} رسالة`, 'success');
  },

  cancel: () => {
    const left = MsgPreview._queue.length;
    MsgPreview._queue = [];
    document.getElementById('msgPreviewModal')?.remove();
    MsgPreview._cur = null;
    MsgPreview._shown = 0;
    if (left) UI.toast(`اتلغت المعاينة و${left} رسالة كانت مستنية`, 'info');
  }
};

/* ⌨️ Ctrl+Enter يبعت (Esc من WindowGuard: بيسأل لو عدّلت فى الرسالة) */
if (typeof window !== 'undefined') {
  window.MsgPreview = MsgPreview;
  window.addEventListener('keydown', (e) => {
    if (!MsgPreview._cur) return;
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); MsgPreview.send(); }
  });
}
