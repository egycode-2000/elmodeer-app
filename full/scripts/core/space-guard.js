/* =====================================================================
   📏 space-guard.js — V19.9 (P0-5): تحذير قرب امتلاء مساحة البيانات
   =====================================================================
   • الإعدادات: كارت دايماً — الحجم، عدد الفواتير، حجم النسخ، النسبة،
     والتاريخ المتوقع للامتلاء + «نسخة على الجهاز» و«فتح مجلد النسخ».
   • لوحة التحكم (المدير): شريط أصفر من 70% وأحمر من 85% بس.
   الأرقام كلها من Core.stats() — مصدر واحد.
   ===================================================================== */
'use strict';
const SpaceGuard = {
  _mb: (b) => (Math.round(b / 104857.6) / 10).toLocaleString('ar-EG') + ' ميجا',
  _colors: { ok: ['#ecfdf5', '#065f46', '#10b981'], yellow: ['#fffbeb', '#92400e', '#f59e0b'], red: ['#fef2f2', '#991b1b', '#ef4444'] },

  backupNow: () => {
    const r = Core.backupNow('نسخة يدوية');
    if (r && r.ok && r.path) { if (window.egycode && window.egycode.showItem) window.egycode.showItem(r.path); UI.toast('✅ اتحفظت نسخة على الجهاز', 'success'); }
    else if (r && r.skipped) UI.toast('النسخ على الجهاز شغال فى البرنامج المتسطّب بس', 'info');
    else UI.toast('❌ مقدرتش أحفظ النسخة', 'error');
  },
  openFolder: async () => {
    const api = window.egycode && window.egycode.backup;
    if (!api) return UI.toast('النسخ على الجهاز شغال فى البرنامج المتسطّب بس', 'info');
    const d = await api.dir();
    if (window.egycode.openPath) window.egycode.openPath(d); else if (window.egycode.showItem) window.egycode.showItem(d);
  },

  _bar: (st) => {
    const [bg, fg, bd] = SpaceGuard._colors[st.level];
    return `<div style="height:10px;border-radius:999px;background:#e5e7eb;overflow:hidden;margin:8px 0;"><div style="height:100%;width:${Math.max(2, st.usedPct)}%;background:${bd};"></div></div>`;
  },

  settingsHTML: () => {
    const st = Core.stats();
    const [bg, fg, bd] = SpaceGuard._colors[st.level];
    return `
      <div class="card" id="spaceCard" style="border:2px solid ${bd};background:${bg};">
        <h3 class="card-title" style="color:${fg};border-bottom-color:${bd};">💾 مساحة البيانات والنسخ الاحتياطية</h3>
        <div style="font-weight:800;color:${fg};">مستخدم ${SpaceGuard._mb(st.usedBytes)} من ${SpaceGuard._mb(st.quotaBytes)} — ${st.usedPct.toLocaleString('ar-EG')}٪</div>
        ${SpaceGuard._bar(st)}
        <div class="text-sm" style="line-height:1.9;">
          🧾 ${st.invoices.toLocaleString('ar-EG')} فاتورة • 👥 ${st.customers.toLocaleString('ar-EG')} عميل • 📒 ${st.ledgerEntries.toLocaleString('ar-EG')} حركة حساب<br>
          📦 البيانات ${st.mainKB.toLocaleString('ar-EG')} كيلو • النسخ اللى جوه البرنامج ${st.backupsKB.toLocaleString('ar-EG')} كيلو${st.snapshotsDisabled ? ' (اتوقفت عشان المساحة)' : ''}<br>
          ${st.fullDate ? `📅 بالمعدل ده المساحة هتمتلى حوالى <b>${UI.date ? UI.date(st.fullDate) : st.fullDate}</b>` : '📅 لسه بدرى على امتلاء المساحة'}<br>
          💾 نسخة يومية تلقائية على الجهاز: Documents ← ELMODEER ← نسخ احتياطية (آخر 14 يوم)
        </div>
        ${st.level !== 'ok' ? `<div style="margin-top:8px;font-weight:900;color:${fg};">${st.level === 'red' ? '🟥 المساحة قربت تخلص — احفظ نسخة على الجهاز وكلّم EGYCODE' : '🟨 المساحة عدّت 70٪ — خلى بالك'}</div>` : ''}
        <div class="flex gap-2 mt-3" style="flex-wrap:wrap;">
          <button class="btn btn-primary" onclick="SpaceGuard.backupNow()">💾 نسخة على الجهاز دلوقتى</button>
          <button class="btn btn-secondary" onclick="SpaceGuard.openFolder()">📂 فتح مجلد النسخ</button>
        </div>
      </div>`;
  },

  dashboardHTML: () => {
    if (typeof Auth !== 'undefined' && Auth.isAdmin && !Auth.isAdmin()) return '';
    const st = Core.stats();
    if (st.level === 'ok') return '';
    const [bg, fg, bd] = SpaceGuard._colors[st.level];
    return `<div id="spaceWarn" style="border:2px solid ${bd};background:${bg};color:${fg};border-radius:12px;padding:10px 14px;margin-bottom:12px;font-weight:900;display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
      <span>${st.level === 'red' ? '🟥' : '🟨'} مساحة البيانات ${st.usedPct.toLocaleString('ar-EG')}٪${st.fullDate ? ` — متوقع تمتلى حوالى ${UI.date ? UI.date(st.fullDate) : st.fullDate}` : ''}</span>
      <span style="flex:1"></span>
      <button class="btn btn-sm btn-primary" onclick="SpaceGuard.backupNow()">💾 نسخة على الجهاز</button>
      <button class="btn btn-sm btn-secondary" onclick="SpaceGuard.openFolder()">📂 مجلد النسخ</button>
    </div>`;
  }
};
if (typeof window !== 'undefined') window.SpaceGuard = SpaceGuard;
