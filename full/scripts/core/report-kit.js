/* ============================================================
   report-kit.js — الطقم الموحّد للتقارير
   ============================================================
   بدل ما كل تقرير يعمل ترويسته وفوتره وبحثه لوحده (وبعدين
   يختلفوا عن بعض)، التقرير بيركّز على بياناته بس، والطقم ده
   بيلبّسه الشكل الرسمى بعد ما يخلّص:

     • ترويسة: اسم المعرض + عنوان التقرير + الفترة + وقت الإصدار
     • شريط أدوات: بحث فورى، تصدير Excel، إرسال واتساب، طباعة
     • فوتر: توقيع EGYCODE ورقم التواصل

   الفايدة: أى تقرير جديد بعدين بياخد نفس الشكل تلقائياً من غير
   ولا سطر زيادة. ده نفس مبدأ الـ Layout Template فى أنظمة
   النشر — المحتوى منفصل عن القالب.

   ⚠️ قاعدة ثابتة: أى حاجة بتروح للعميل (فاتورة، كشف حساب،
   إيصال) مابتكتبش فئته أبداً. الفئة تصنيف داخلى يخصّك أنت.
   ============================================================ */
'use strict';

const ReportKit = {

  COMPANY: 'شركة ايجى كود',
  PHONE: '01149401072',

  /* ============================================================
     🏷️ decorate — يلبّس أى تقرير الشكل الرسمى
     ============================================================
     containerId: العنصر اللى التقرير اترسم جوّه
     opts: { title, subtitle, period, waText }
     ============================================================ */
  decorate: (containerId, opts = {}) => {
    const box = document.getElementById(containerId);
    if (!box) return;
    // مانلبّسش مرتين
    if (box.querySelector('.rk-header')) {
      box.querySelector('.rk-header').remove();
      box.querySelectorAll('.rk-toolbar, .rk-footer').forEach(el => el.remove());
    }

    const S = Core.get();
    const showroom = S.settings.showroomName || '';
    const now = new Date();

    /* ---------- الترويسة ---------- */
    const header = document.createElement('div');
    header.className = 'rk-header card';
    header.style.cssText = 'border-top:4px solid var(--gold);margin-bottom:14px;text-align:center;';
    header.innerHTML = `
      <div style="font-size:22px;font-weight:900;color:var(--gold);letter-spacing:-.3px;">${UI.esc(showroom)}</div>
      ${opts.title ? `<div style="font-size:16px;font-weight:800;margin-top:5px;">${UI.esc(opts.title)}</div>` : ''}
      ${opts.subtitle ? `<div style="font-size:13px;color:var(--text-secondary);margin-top:3px;">${UI.esc(opts.subtitle)}</div>` : ''}
      <div style="font-size:11px;color:var(--text-secondary);margin-top:6px;">
        صدر في ${UI.dateTime(now.toISOString())}
      </div>`;

    /* ---------- شريط الأدوات ---------- */
    const toolbar = document.createElement('div');
    toolbar.className = 'rk-toolbar card hide-print';
    toolbar.style.cssText = 'margin-bottom:14px;display:flex;gap:9px;align-items:center;flex-wrap:wrap;';
    toolbar.innerHTML = `
      <input type="text" id="rk_search" class="form-input" placeholder="🔍 دوّر في التقرير…"
             autocomplete="off" style="flex:1;min-width:190px;max-width:320px;"
             oninput="ReportKit.filter('${containerId}', this.value)">
      <span id="rk_count" style="font-size:12px;color:var(--text-secondary);"></span>
      <span style="flex:1;"></span>
      <button class="btn btn-sm btn-secondary" onclick="ReportKit.exportCSV('${containerId}', '${UI.esc(opts.title || 'تقرير')}')">📊 Excel</button>
      <button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;font-weight:800;"
              onclick="ReportKit.sendWhatsApp('${containerId}', '${UI.esc(opts.title || 'تقرير')}')">📲 واتساب</button>
      <button class="btn btn-sm btn-secondary" onclick="window.print()">🖨️ طباعة</button>`;

    /* ---------- الفوتر ---------- */
    const footer = document.createElement('div');
    footer.className = 'rk-footer';
    footer.style.cssText = 'margin-top:18px;padding:14px;border-top:2px dashed var(--border);text-align:center;font-size:12px;color:var(--text-secondary);line-height:1.9;';
    footer.innerHTML = `
      <div style="font-weight:800;color:var(--gold);">تم التطوير بواسطة ${ReportKit.COMPANY}</div>
      <div style="direction:ltr;font-family:monospace;font-size:13px;">للتواصل: ${ReportKit.PHONE}</div>`;

    box.insertBefore(toolbar, box.firstChild);
    box.insertBefore(header, box.firstChild);
    box.appendChild(footer);
  },

  /* ============================================================
     🔍 filter — بحث فورى فى كل جداول التقرير
     ============================================================ */
  filter: (containerId, query) => {
    const box = document.getElementById(containerId);
    if (!box) return;
    const q = (query || '').trim().toLowerCase();
    let shown = 0, total = 0;

    box.querySelectorAll('table tbody tr').forEach(tr => {
      total++;
      // صفوف "لا توجد بيانات" مالهاش لازمة فى البحث
      if (tr.querySelector('td[colspan]') && !q) { tr.style.display = ''; return; }
      // 🔍 نفس محرّك البحث الذكى (الإملاء العربى + أى ترتيب للكلمات)
      const match = !q || ((typeof SmartSearch !== 'undefined')
        ? SmartSearch.matches(q, [tr.textContent]) : tr.textContent.toLowerCase().includes(q));
      tr.style.display = match ? '' : 'none';
      if (match) shown++;
    });

    const counter = document.getElementById('rk_count');
    if (counter) counter.textContent = q ? `${shown} من ${total}` : '';
  },

  /* ============================================================
     📊 exportCSV — تصدير كل جداول التقرير لملف Excel
     ============================================================
     بنحط علامة BOM فى أول الملف عشان Excel يقرا العربى صح —
     من غيرها بيطلع رموز مبهمة، وده أشهر إحباط مع ملفات CSV.
     ============================================================ */
  exportCSV: (containerId, title) => {
    const box = document.getElementById(containerId);
    if (!box) return UI.toast('مفيش تقرير معروض', 'error');

    const tables = box.querySelectorAll('table');
    if (!tables.length) return UI.toast('التقرير ده مفيهوش جداول للتصدير', 'warning');

    const S = Core.get();
    const esc = (v) => {
      const t = String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
      return /[",\n;]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };

    const lines = [];
    lines.push(esc(S.settings.showroomName || ''));
    lines.push(esc(title));
    lines.push(esc('صدر في ' + UI.dateTime(new Date().toISOString())));
    lines.push('');

    tables.forEach((tbl, i) => {
      // عنوان الجدول لو فيه واحد فوقه
      const card = tbl.closest('.card');
      const h = card && card.querySelector('.card-title');
      if (h) lines.push(esc(h.textContent));

      tbl.querySelectorAll('tr').forEach(tr => {
        if (tr.style.display === 'none') return;   // نحترم البحث الحالى
        const cells = [...tr.querySelectorAll('th, td')].map(td => esc(td.textContent));
        if (cells.length) lines.push(cells.join(','));
      });
      if (i < tables.length - 1) lines.push('');
    });

    lines.push('');
    lines.push(esc('تم التطوير بواسطة ' + ReportKit.COMPANY + ' - ' + ReportKit.PHONE));

    // \uFEFF = BOM يخلّى Excel يفهم إن الملف UTF-8 وبيعرض العربى صح
    const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `${title || 'تقرير'}_${stamp}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    UI.toast('✅ اتصدّر ملف Excel', 'success');
  },

  /* ============================================================
     📲 sendWhatsApp — ملخّص التقرير كرسالة
     ============================================================
     الجداول الطويلة مابتتقراش على الموبايل، فبنبعت الملخّص:
     كروت الأرقام + أول صفوف من كل جدول.
     ============================================================ */
  buildSummary: (containerId, title) => {
    const box = document.getElementById(containerId);
    if (!box) return '';
    const S = Core.get();
    const parts = [];

    parts.push(`معرض ${S.settings.showroomName || ''}`);
    parts.push('━━━━━━━━━━━━━━━');
    parts.push(`📊 *${title}*`);
    parts.push(`📅 ${UI.dateTime(new Date().toISOString())}`);
    parts.push('━━━━━━━━━━━━━━━');

    // كروت الأرقام (اللى فيها عنوان صغير ورقم كبير)
    const stats = [];
    box.querySelectorAll('.grid > div, .tint-green, .tint-red, .tint-blue, .tint-yellow').forEach(el => {
      const label = el.querySelector('.text-xs');
      const value = el.querySelector('.text-xl, .text-2xl');
      if (label && value) {
        const l = label.textContent.trim();
        const v = value.textContent.trim();
        if (l && v && !stats.some(x => x.startsWith('▪️ ' + l))) stats.push(`▪️ ${l}: *${v}*`);
      }
    });
    if (stats.length) { parts.push(...stats); parts.push('━━━━━━━━━━━━━━━'); }

    // أول 12 صف من أول جدول
    const tbl = box.querySelector('table');
    if (tbl) {
      const rows = [...tbl.querySelectorAll('tbody tr')]
        .filter(tr => tr.style.display !== 'none' && !tr.querySelector('td[colspan]'))
        .slice(0, 12);
      if (rows.length) {
        rows.forEach(tr => {
          const cells = [...tr.querySelectorAll('td')].map(td => td.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
          if (cells.length) parts.push('▪️ ' + cells.slice(0, 4).join(' | '));
        });
        const all = tbl.querySelectorAll('tbody tr').length;
        if (all > 12) parts.push(`… و${all - 12} سطر إضافي (شوفه في البرنامج)`);
        parts.push('━━━━━━━━━━━━━━━');
      }
    }

    parts.push(`تم التطوير بواسطة ${ReportKit.COMPANY}`);
    parts.push(`للتواصل: ${ReportKit.PHONE}`);
    return parts.join('\n');
  },

  sendWhatsApp: (containerId, title) => {
    const text = ReportKit.buildSummary(containerId, title);
    if (!text) return UI.toast('مفيش تقرير معروض', 'error');
    // بنفتح المعاينة عشان يختار الرقم — التقرير مش بيروح لعميل بعينه
    UI.whatsappPreview('', text, title);
  },

  /* ============================================================
     🪟 modal — نافذة تفاصيل موحّدة (للكروت)
     ============================================================ */
  modal: ({ id, title, subtitle, color, body, wide }) => {
    const old = document.getElementById(id);
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = id;
    m.className = 'modal-overlay';
    m.style.zIndex = '99995';
    m.innerHTML = `
      <div class="login-card" style="max-width:${wide ? '860px' : '640px'};text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;border-bottom:3px solid ${color || 'var(--gold)'};padding-bottom:12px;margin-bottom:14px;">
          <div style="font-size:19px;font-weight:900;color:${color || 'var(--gold)'};">${title}</div>
          ${subtitle ? `<div style="font-size:12px;color:var(--text-secondary);margin-top:3px;">${subtitle}</div>` : ''}
        </div>
        <div id="${id}_body">${body}</div>
        <div style="margin-top:14px;padding-top:12px;border-top:1px dashed var(--border);text-align:center;font-size:11px;color:var(--text-secondary);">
          ${ReportKit.COMPANY} — ${ReportKit.PHONE}
        </div>
        <button class="btn btn-secondary w-full" style="margin-top:10px;" onclick="document.getElementById('${id}').remove()">إغلاق</button>
      </div>`;
    document.body.appendChild(m);
  },

  /* جدول بسيط جاهز للنوافذ */
  table: (headers, rows, emptyMsg) => {
    if (!rows || !rows.length) {
      return `<div style="text-align:center;padding:34px;color:var(--text-secondary);font-size:13px;">${emptyMsg || 'لا توجد بيانات'}</div>`;
    }
    return `<div class="table-wrapper"><table>
      <thead><tr>${headers.map(h => `<th${h.center ? ' style="text-align:center;"' : ''}>${h.label || h}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${headers[i] && headers[i].center ? ' style="text-align:center;"' : ''}>${c}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }
};

if (typeof window !== 'undefined') window.ReportKit = ReportKit;
