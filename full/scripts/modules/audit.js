/* ============================================================
   audit.js — سجل النشاط (كامل + فرز وتقسيم)
   للمدير فقط
   ============================================================ */
'use strict';

const AuditModule = {
  _sort: 'newest',   // newest | oldest | invoiceHigh | invoiceLow | category

  render: () => {
    if (!Auth.isAdmin()) {
      document.getElementById('page-audit').innerHTML = '<div class="card text-center text-red-500 font-bold py-6">سجل النشاط متاح للمدير العام فقط</div>';
      return;
    }
    const S = Core.get();
    let log = (S.auditLog || []).slice();

    // استخراج قيمة الفاتورة من التفاصيل (لو موجودة) للفرز
    const invoiceVal = (e) => {
      const m = (e.details || '').match(/[\d,]+(?:\.\d+)?/);
      return m ? parseFloat(m[0].replace(/,/g, '')) : 0;
    };

    // الفرز حسب الاختيار
    if (AuditModule._sort === 'newest') {
      log.sort((a,b) => new Date(b.date) - new Date(a.date));
    } else if (AuditModule._sort === 'oldest') {
      log.sort((a,b) => new Date(a.date) - new Date(b.date));
    } else if (AuditModule._sort === 'invoiceHigh') {
      log.sort((a,b) => invoiceVal(b) - invoiceVal(a));
    } else if (AuditModule._sort === 'invoiceLow') {
      log.sort((a,b) => invoiceVal(a) - invoiceVal(b));
    }

    // التقسيم حسب فئة العميل
    let bodyHtml = '';
    if (AuditModule._sort === 'category') {
      // نجمع السجلات حسب فئة العميل المذكور في التفاصيل
      const groups = {};
      log.forEach(e => {
        let cat = 'غير مصنّف';
        // نحاول نطابق اسم عميل من التفاصيل
        (S.customers || []).forEach(c => {
          if (c.name && (e.details || '').includes(c.name)) cat = c.type || 'غير مصنّف';
        });
        if (!groups[cat]) groups[cat] = [];
        groups[cat].push(e);
      });
      Object.keys(groups).forEach(cat => {
        const rows = groups[cat].map(e => AuditModule._row(e)).join('');
        bodyHtml += `
          <div class="card mb-3">
            <h4 style="font-size:15px;font-weight:900;color:var(--gold);margin-bottom:8px;">🏷️ ${UI.esc(cat)} (${groups[cat].length})</h4>
            <div class="table-wrapper"><table>
              <thead><tr><th>المستخدم</th><th>العملية</th><th>التفاصيل</th><th>التوقيت</th></tr></thead>
              <tbody>${rows}</tbody>
            </table></div>
          </div>`;
      });
      if (!bodyHtml) bodyHtml = '<div class="card text-center text-gray-400 py-6">لا يوجد نشاط</div>';
    } else {
      // عرض كامل (كل السجل بدون Lazy — المستخدم طلب الكامل)
      const rows = log.map(e => AuditModule._row(e)).join('');
      bodyHtml = `
        <div class="card">
          <p class="text-sm text-gray-500 mb-3 hide-print">يحتفظ النظام بآخر 500 حركة. إجمالي المعروض: ${log.length}</p>
          <div class="table-wrapper"><table>
            <thead><tr><th>المستخدم</th><th>العملية</th><th>التفاصيل</th><th>التوقيت</th></tr></thead>
            <tbody>${rows || '<tr><td colspan="4" class="text-center text-gray-400 py-6">لا يوجد نشاط مسجل بعد</td></tr>'}</tbody>
          </table></div>
        </div>`;
    }

    const sortBtn = (val, label) =>
      `<button class="btn btn-sm ${AuditModule._sort === val ? 'btn-primary' : 'btn-secondary'}" onclick="AuditModule.setSort('${val}')">${label}</button>`;

    document.getElementById('page-audit').innerHTML = `
      <div class="flex justify-between items-center mb-4 hide-print" style="flex-wrap:wrap;gap:8px;">
        <h2 class="text-2xl font-black">📜 سجل النشاط الكامل</h2>
        <button class="btn btn-danger btn-sm" onclick="AuditModule.clear()">🗑️ تفريغ السجل</button>
      </div>
      <div class="card hide-print mb-3" style="padding:12px;">
        <div style="font-size:12px;font-weight:800;margin-bottom:8px;">🔀 ترتيب / تقسيم السجل:</div>
        <div class="flex gap-2" style="flex-wrap:wrap;">
          ${sortBtn('newest', '🕐 الأحدث أولاً')}
          ${sortBtn('oldest', '🕐 الأقدم أولاً')}
          ${sortBtn('invoiceHigh', '⬆️ الأكبر قيمة')}
          ${sortBtn('invoiceLow', '⬇️ الأقل قيمة')}
          ${sortBtn('category', '🏷️ حسب فئة العميل')}
        </div>
      </div>
      ${bodyHtml}`;
  },

  _row: (e) => {
    const who = e.user === 'المساعد'
      ? '<span class="badge badge-blue">المساعد</span>'
      : '<span class="badge badge-gold">المدير</span>';
    return `<tr>
      <td>${who}</td>
      <td><strong>${UI.esc(e.action)}</strong></td>
      <td style="font-size:12px;line-height:1.6;">${UI.esc(e.details)}</td>
      <td style="font-size:11px;white-space:nowrap;">${UI.dateTime(e.date)}</td>
    </tr>`;
  },

  setSort: (val) => {
    AuditModule._sort = val;
    AuditModule.render();
  },

  clear: () => {
    if (!UI.confirm('تفريغ سجل النشاط بالكامل؟')) return;
    Core.get().auditLog = [];
    if (typeof LazyRender !== 'undefined') LazyRender.reset('audit');
    Core.save();
    UI.toast('تم تفريغ السجل', 'success');
    AuditModule.render();
  }
};
