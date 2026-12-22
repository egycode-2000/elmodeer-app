/* ============================================================
   focus-fix.js — علاج "التهنيجة" + سكرول النوافذ (V10)
   ============================================================
   🧊 التهنيجة: فى Electron على ويندوز، بعد أى رسالة confirm أو
      alert من بتوع النظام، البرنامج بيفضل مفتوح بس الكيبورد مابيكتبش
      فى الخانات لحد ما تعمل minimize وترجّعه (مشكلة معروفة فى Electron).
      العلاج: بعد ما الرسالة تتقفل، بنقول للبرنامج يرجّع التركيز لنفسه
      (blur ثم focus) ونرجّع المؤشر للخانة اللى كنت فيها.

   📜 السكرول: وانت فاتح نافذة، عجلة الماوس كانت بتحرّك الصفحة اللى
      ورا. دلوقتى الصفحة بتتقفل طول ما فيه نافذة مفتوحة، والسكرول
      بيفضل جوه النافذة.
   ============================================================ */
'use strict';

const FocusFix = {
  kick: (el) => {
    try { if (window.egycode && window.egycode.refocus) window.egycode.refocus(); } catch (_) {}
    const target = el && document.contains(el) ? el : null;
    setTimeout(() => {
      try { window.focus(); } catch (_) {}
      if (target && typeof target.focus === 'function') { try { target.focus({ preventScroll: true }); } catch (_) {} }
    }, 60);
  },

  _wrap: () => {
    if (window.__focusFixWrapped) return;
    window.__focusFixWrapped = true;
    const nc = window.confirm, na = window.alert, np = window.prompt;
    if (typeof nc === 'function') window.confirm = function (m) { const a = document.activeElement; const r = nc.call(window, m); FocusFix.kick(a); return r; };
    if (typeof na === 'function') window.alert = function (m) { const a = document.activeElement; na.call(window, m); FocusFix.kick(a); };
    if (typeof np === 'function') window.prompt = function (m, d) { const a = document.activeElement; let r = null; try { r = np.call(window, m, d); } catch (_) {} FocusFix.kick(a); return r; };
  },

  /* 📜 فيه نافذة مفتوحة؟ ← نقفل سكرول الصفحة */
  _isOpen: (el) => {
    if (!el || el.classList.contains('hidden')) return false;
    const st = el.style && el.style.display;
    if (st === 'none') return false;
    try { return getComputedStyle(el).display !== 'none'; } catch (_) { return true; }
  },
  _sync: () => {
    const open = [...document.querySelectorAll(typeof WindowGuard !== 'undefined' ? WindowGuard.ALL : '.modal-overlay, #setupWizard')].some(FocusFix._isOpen);
    try { if (typeof WindowGuard !== 'undefined') WindowGuard.sweep(); } catch (_) {}
    document.documentElement.classList.toggle('modal-open', open);
  },
  _watch: () => {
    const css = document.createElement('style');
    css.textContent = `
      html.modal-open, html.modal-open body { overflow: hidden !important; }
      .modal-overlay, #setupWizard, .sidebar, .sidebar nav { overscroll-behavior: contain; }
      .modal-overlay > div, #setupWizard > div { overscroll-behavior: contain; }`;
    document.head.appendChild(css);
    let t = null;
    const schedule = () => { if (t) return; t = setTimeout(() => { t = null; FocusFix._sync(); }, 30); };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    FocusFix._sync();
  },

  /* 0️⃣ خانة رقم مكتوب فيها 0 ← أول ما تدوس عليها الرقم بيتحدد، فأول رقم تكتبه بيحل محله */
  _zeroSelect: () => {
    document.addEventListener('focusin', (e) => {
      const el = e.target;
      if (!el || el.tagName !== 'INPUT' || el.type !== 'number') return;
      if (el.readOnly || el.disabled) return;
      if (String(el.value).trim() === '0' || String(el.value).trim() === '') setTimeout(() => { try { el.select(); } catch (_) {} }, 0);
    }, true);
    // ماوس: الضغطة نفسها بتشيل التحديد ← نمنعها مرة واحدة
    document.addEventListener('mouseup', (e) => { const el = e.target; if (el && el.tagName === 'INPUT' && el.type === 'number' && String(el.value).trim() === '0' && document.activeElement === el) e.preventDefault(); }, true);
  },

  /* 🧊 V20.3: حارس التركيز — لو دوست جوه البرنامج والكيبورد مش معاه
     (حاجة تانية خدته: واتساب المخفى، رسالة من بتوع النظام، الويندوز نفسه)
     ← بنرجّعه للبرنامج فى نفس الدوسة، والخانة اللى دوست عليها تاخد المؤشر.
     ده اللى كان بيخلّى خانة «اسم الصنف» تحتاج كذا دوسة، وساعات الشاشة
     "تهنّج" لحد ما تصغّر البرنامج من شريط المهام وترجّعه. */
  lost: 0,
  _hardAt: 0,
  _guard: () => {
    document.addEventListener('pointerdown', (e) => {
      if (!window.egycode || document.hasFocus()) return;          // برّه البرنامج (متصفح عادى) أو كله تمام
      FocusFix.lost++;
      const t = e.target;
      const field = t && t.closest ? t.closest('input, textarea, select, [contenteditable="true"]') : null;
      // واتساب ظاهر فى صفحة العميل وانت راجع للبرنامج ← ده طبيعى، مش مشكلة تتسجّل
      const waOpen = document.documentElement.classList.contains('wa-view-on');
      if (!waOpen) { try { if (typeof ClickDoctor !== 'undefined') ClickDoctor.note('focus', field ? (field.id || field.placeholder || 'خانة') : ClickDoctor.labelOf(t)); } catch (_) {} }
      const putCaret = () => { if (field && field.isConnected && document.activeElement !== field) { try { field.focus({ preventScroll: true }); } catch (_) {} } };
      // بعد ما الرجوع الخفيف يخلص (مش قبله) نشوف: لسه ضايع؟ ← الطريقة القوية
      // (مرة كل 5 ثوانى بالكتير — على الويندوز بتبعت الشباك ورا لحظة)
      const check = () => setTimeout(() => {
        if (!document.hasFocus() && Date.now() - FocusFix._hardAt > 5000 && window.egycode.refocus) {
          FocusFix._hardAt = Date.now();
          try { window.egycode.refocus(); } catch (_) {}
          setTimeout(putCaret, 80);
        }
        putCaret();
      }, 40);
      let p = null;
      try { p = window.egycode.focusPage ? window.egycode.focusPage() : (window.focus(), null); } catch (_) {}
      if (p && typeof p.then === 'function') p.then(check, check); else check();
    }, true);
  },

  init: () => {
    FocusFix._guard();
    FocusFix._zeroSelect();
    FocusFix._wrap();
    if (document.body) FocusFix._watch();
    else document.addEventListener('DOMContentLoaded', FocusFix._watch);
  }
};

FocusFix.init();
if (typeof window !== 'undefined') window.FocusFix = FocusFix;
