/* ============================================================
   lazy-render.js — تحسين الأداء للجداول الكبيرة
   Lazy Rendering = عرض أول 50 صف وزرار "اعرض المزيد"
   مفيد للجداول اللي فيها 100+ صف (Audit Log, Customers, Sales)
   ============================================================ */
'use strict';

const LazyRender = {
  // كل جدول له state مستقل (شرايح للعرض)
  _state: {},
  PAGE_SIZE: 50,

  /**
   * يعيد أول N صف من المصفوفة + معلومات حالة الـ pagination
   * @param {string} key - مفتاح فريد للجدول (مثلاً: 'audit', 'sales')
   * @param {Array} allRows - كل الـ rows
   * @returns {Object} { visible, total, hasMore, remaining }
   */
  slice: (key, allRows) => {
    const total = allRows.length;
    const shown = LazyRender._state[key] || LazyRender.PAGE_SIZE;
    const visible = allRows.slice(0, shown);
    const hasMore = total > shown;
    const remaining = total - shown;
    return { visible, total, shown, hasMore, remaining };
  },

  /**
   * إضافة صفحة جديدة (50 صف إضافي) للجدول
   * @param {string} key - مفتاح الجدول
   * @param {Function} reRender - دالة إعادة الرسم
   */
  loadMore: (key, reRender) => {
    LazyRender._state[key] = (LazyRender._state[key] || LazyRender.PAGE_SIZE) + LazyRender.PAGE_SIZE;
    if (typeof reRender === 'function') reRender();
  },

  /**
   * إعادة تعيين عداد الصفحات للجدول (يستخدم عند الدخول للصفحة من جديد)
   * @param {string} key - مفتاح الجدول
   */
  reset: (key) => {
    LazyRender._state[key] = LazyRender.PAGE_SIZE;
  },

  /**
   * يرسم زرار "اعرض المزيد" أو رسالة "تم عرض الكل"
   * @param {string} key - مفتاح الجدول
   * @param {Object} sliced - النتيجة من slice()
   * @param {string} reRenderCall - اسم دالة إعادة الرسم (مثلاً: 'AuditModule.render()')
   * @param {number} colspan - عدد الأعمدة في الجدول (لـ td colspan)
   * @returns {string} HTML للسطر السفلي
   */
  footerRow: (key, sliced, reRenderCall, colspan = 5) => {
    if (sliced.total === 0) return '';
    if (!sliced.hasMore) {
      return `<tr><td colspan="${colspan}" style="text-align:center;padding:8px;background:var(--bg-elevated);color:var(--text-secondary);font-size:11px;">
        ✅ تم عرض كل السجلات (${sliced.total})
      </td></tr>`;
    }
    return `<tr><td colspan="${colspan}" style="text-align:center;padding:8px;background:var(--bg-elevated);">
      <button class="btn btn-secondary btn-sm" onclick="LazyRender.loadMore('${key}', () => ${reRenderCall})">
        ⬇️ اعرض ${Math.min(LazyRender.PAGE_SIZE, sliced.remaining)} سجل إضافي
        <span style="opacity:0.6;font-size:10px;">(${sliced.shown} من ${sliced.total} معروض)</span>
      </button>
    </td></tr>`;
  }
};
