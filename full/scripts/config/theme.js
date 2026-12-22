/* ============================================================
   theme.js — إدارة الوضع الليلي (Dark Mode)
   ============================================================ */
'use strict';
const Theme = {
  KEY: 'egycode_erp_theme',
  get: () => localStorage.getItem(Theme.KEY) || 'light',
  apply: (mode) => {
    if (mode === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    Theme.updateToggleIcon();
  },
  set: (mode) => { localStorage.setItem(Theme.KEY, mode); Theme.apply(mode); },
  toggle: () => {
    const next = Theme.get() === 'dark' ? 'light' : 'dark';
    Theme.set(next);
    if (typeof UI !== 'undefined' && UI.toast) {
      UI.toast(next === 'dark' ? '🌙 تم التبديل إلى الوضع الليلي' : '☀️ تم التبديل إلى الوضع النهاري', 'success');
    }
  },
  updateToggleIcon: () => {
    const btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = Theme.get() === 'dark' ? '☀️' : '🌙';
  },
  init: () => Theme.apply(Theme.get())
};
Theme.init();
window.addEventListener('DOMContentLoaded', () => Theme.updateToggleIcon());

/* Density: 3 وضعيات لحجم العرض */
const Density = {
  KEY: 'egycode_erp_density',
  get: () => localStorage.getItem(Density.KEY) || 'compact',
  apply: (mode) => {
    document.body.classList.remove('density-compact', 'density-normal', 'density-comfortable');
    document.body.classList.add('density-' + mode);
  },
  set: (mode) => { localStorage.setItem(Density.KEY, mode); Density.apply(mode); },
  init: () => Density.apply(Density.get())
};
Density.init();
window.addEventListener('DOMContentLoaded', () => Density.apply(Density.get()));

/* ============================================================
   🔢 Locale: شكل الأرقام فى شاشات البرنامج (V17)
   ============================================================
   🐛 قبل V17 الاختيار كان بيتحفظ وبس — ومفيش شاشة بتقراه.
   ✅ دلوقتى: الافتراضى إنجليزى 123. لو اخترت عربى ١٢٣ الأرقام
   بتتحوّل فى العرض بس (النصوص الظاهرة). الخانات اللى بتكتب فيها،
   والباركود، ورقم الموبايل (dir="ltr")، والقوايم المنسدلة بتفضل
   إنجليزى — عشان الحسابات والبحث والنسخ مايبوظوش.
   📒 كشف الحساب ليه اختياره لوحده (StatementBook.prefs().digits).
   ============================================================ */
const Locale = {
  KEY: 'egycode_erp_locale',
  get: () => localStorage.getItem(Locale.KEY) || 'en',
  set: (v) => { localStorage.setItem(Locale.KEY, v); window.location.reload(); },
  AR: '٠١٢٣٤٥٦٧٨٩',
  conv: (t) => String(t).replace(/(\d),(?=\d)/g, '$1٬').replace(/(\d)\.(?=\d)/g, '$1٫').replace(/\d/g, d => Locale.AR[d]),
  SKIP: 'script,style,textarea,input,select,option,[dir="ltr"],.keep,.lb-dig,[contenteditable],#gsBar,code,pre',
  _node: (n) => {
    if (!n || n.nodeType !== 3 || !/\d/.test(n.nodeValue)) return;
    const p = n.parentElement;
    if (!p || p.closest(Locale.SKIP)) return;
    const v = Locale.conv(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  },
  _walk: (root) => {
    if (!root) return;
    if (root.nodeType === 3) return Locale._node(root);
    if (root.nodeType !== 1 || root.closest(Locale.SKIP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const list = []; let n; while ((n = w.nextNode())) list.push(n);
    list.forEach(Locale._node);
  },
  init: () => {
    if (Locale.get() !== 'ar' || Locale._on) return;
    Locale._on = true;
    Locale._walk(document.body);
    new MutationObserver((muts) => {
      muts.forEach(m => {
        if (m.type === 'characterData') Locale._node(m.target);
        else m.addedNodes.forEach(Locale._walk);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  }
};
window.addEventListener('DOMContentLoaded', () => { try { Locale.init(); } catch (e) { console.warn('[Locale]', e); } });

