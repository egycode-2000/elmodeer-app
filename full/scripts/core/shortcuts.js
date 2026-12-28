/* ============================================================
   shortcuts.js — اختصارات الكيبورد (V10)
   ============================================================
   Ctrl+D ← لوحة التحكم من أى مكان • F2 ← بيع جديد • F3 ← البحث
   Esc ← يقفل النافذة اللى فوق
   كلهم بيتغيّروا من الإعدادات (كارت ⌨️ الاختصارات).
   ============================================================ */
'use strict';

const Shortcuts = {
  ACTIONS: [
    { k: 'dashboard', label: '🏠 لوحة التحكم',  def: 'Ctrl+D', fn: () => DashboardModule.nav('dashboard') },
    { k: 'newSale',   label: '🛒 بيع جديد',      def: 'F2',     fn: () => DashboardModule.goNewSale() },
    { k: 'search',    label: '🔍 شريط البحث',    def: 'F3',     fn: () => GlobalSearch.focus() },
    { k: 'customers', label: '👥 العملاء',       def: 'Ctrl+K', fn: () => DashboardModule.nav('crm') },
    { k: 'purchase',  label: '📦 شراء بضاعة',    def: 'F4',     fn: () => PurchaseModule.open() },
    { k: 'explain',   label: '❓ اشرحلى أى زرار', def: 'F1',     fn: () => Help.toggleAsk() }   // 💡 V20.5
  ],

  map: () => {
    const S = Core.get();
    const saved = (S.settings && S.settings.shortcuts) || {};
    const out = {};
    Shortcuts.ACTIONS.forEach(a => { out[a.k] = saved[a.k] != null ? saved[a.k] : a.def; });
    return out;
  },
  set: (k, combo) => { const S = Core.get(); S.settings.shortcuts = Object.assign({}, S.settings.shortcuts || {}, { [k]: combo }); Core.save(); },

  /* KeyboardEvent ← "Ctrl+D" */
  combo: (e) => {
    const k = e.key;
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(k)) return '';
    let key = k.length === 1 ? k.toUpperCase() : k;
    // الكيبورد عربى: نستخدم الحرف الإنجليزى اللى على نفس الزرار
    if (e.code && /^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
    if (e.code && /^Digit\d$/.test(e.code)) key = e.code.slice(5);
    return [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', key].filter(Boolean).join('+');
  },

  _loggedIn: () => typeof Auth !== 'undefined' && !!Auth.user && !document.querySelector('#loginScreen:not(.hidden), #loginOverlay:not(.hidden)'),

  /* أعلى نافذة مفتوحة ← تتقفل (ولو فيها زرار "إلغاء" بندوس عليه عشان أى عملية مستنية تعرف) */
  closeTop: () => {
    // 🪟 V20.3: نفس قاعدة الضغط برّه (WindowGuard): الإجبارية بتفضل، واللى فيها كتابة بتسأل الأول
    const top = WindowGuard.top();
    if (top && top.id === 'setupWizard') return false;
    if (!top) return (typeof PersonPage !== 'undefined' && PersonPage.escBack) ? PersonPage.escBack() : false;   // 👤 V16: Esc فى صفحة العميل = رجوع
    return WindowGuard.tryClose(top);
  },

  _static: new Set(),

  /* النوافذ الثابتة = اللى مكتوبة فى index.html نفسه (بتستخبى مش بتتمسح) */
  _collectStatic: () => { if (Shortcuts._staticDone) return; Shortcuts._staticDone = true; document.querySelectorAll('.modal-overlay[id]').forEach(m => Shortcuts._static.add(m.id)); },

  init: () => {
    Shortcuts._collectStatic();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return;   // Esc بيتعامل معاه app.js
      if (!Shortcuts._loggedIn()) return;
      const c = Shortcuts.combo(e); if (!c) return;
      // جوه خانة كتابة: الحروف العادية للكتابة — الاختصار لازم يبقى فيه Ctrl أو Alt أو زرار F
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') || (e.target && e.target.isContentEditable);
      if (typing && !/^(Ctrl|Alt)\+|^F\d+/.test(c)) return;
      const m = Shortcuts.map();
      const a = Shortcuts.ACTIONS.find(x => m[x.k] && m[x.k] === c);
      if (!a) return;
      e.preventDefault();
      try { a.fn(); } catch (err) { console.warn('[Shortcuts]', err); }
    }, true);
  },

  /* ⚙️ كارت الإعدادات */
  settingsHTML: () => {
    const m = Shortcuts.map();
    return `<div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px;">دوس على الخانة واضغط الاختصار اللى عاوزه (مثلاً Ctrl+D أو F2). امسحها عشان تلغيه.</div>
      ${Shortcuts.ACTIONS.map(a => `<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;">
        <span style="flex:1;font-weight:800;">${a.label}</span>
        <input type="text" class="form-input" style="width:160px;text-align:center;direction:ltr;font-weight:800;" value="${UI.esc(m[a.k] || '')}" readonly
          onkeydown="event.preventDefault();event.stopPropagation();const c=(event.key==='Backspace'||event.key==='Delete')?'':Shortcuts.combo(event);if(c===''&&!(event.key==='Backspace'||event.key==='Delete'))return;this.value=c;Shortcuts.set('${a.k}',c);UI.toast('✅ اتحفظ','success')">
        <button class="btn btn-secondary btn-sm" onclick="Shortcuts.set('${a.k}','${a.def}');SettingsModule.render()">↩️ الافتراضى (${a.def})</button></div>`).join('')}
      <div style="font-size:12px;color:var(--text-secondary);">⎋ Esc بيقفل أى نافذة مفتوحة.</div>`;
  }
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Shortcuts._collectStatic());
  else Shortcuts._collectStatic();
}
if (typeof window !== 'undefined') window.Shortcuts = Shortcuts;
