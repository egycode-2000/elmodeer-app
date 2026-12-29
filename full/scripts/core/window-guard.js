/* ============================================================
   window-guard.js — 🪟 V20.3: قفل النوافذ بالضغط برّه + السكرول تحت الماوس
   ============================================================
   مكان واحد لكل نوافذ البرنامج:
   • ضغطة برّه النافذة (بدايتها ونهايتها برّه) ← تتقفل. وEsc بنفس القاعدة.
   • لو كتبت أو غيّرت حاجة جواها ← نسأل الأول، فدوسة بالغلط ماتضيّعش شغل.
   • النوافذ الإجبارية (الدخول، الرقم السرى، التفعيل، القفل…) مابتتقفلش كده.
   • عجلة الماوس بتحرّك الجزء اللى الماوس واقف عليه بس (القايمة الجانبية أو النافذة)،
     والصفحة اللى ورا مابتتحركش.
   ============================================================ */
'use strict';

const WindowGuard = {
  /* النوافذ اللى ينفع تتقفل بالضغط برّه أو بـ Esc */
  CLOSABLE: '.modal-overlay, .ac-ov, .em-ov, .wn-ov, .hlp-ov, #itemFormModal, #purchaseModal, #scModal, #secretPanel',
  /* أى نافذة فوق الصفحة (للسكرول): اللى فوق + الإجبارية */
  ALL: '.modal-overlay, .ac-ov, .em-ov, .wn-ov, .hlp-ov, #itemFormModal, #purchaseModal, #scModal, #secretPanel, .txl-dim, ' +
    '#setupWizard, #authGateModal, #pinChangeModal, #pinRecModal, #ownerPhoneModal, #cloudReplace, #cloudProg, #cloudLock',
  /* أجزاء ثابتة بتتحرك لوحدها */
  REGIONS: '.sidebar, #posFull, .txl-drawer, #calcPanel, #dueAskPanel, #waDrawer, .ss-dd',

  /* 🔒 إجبارية: لازم رد من الزراير اللى جواها */
  NEVER: ['loginOverlay', 'exitBackupModal', 'exitUploadModal', 'rescueModal', 'updModal'],
  /* الدوس على الزراير جواها بيغيّر شغل لسه مااتحفظش (أصناف فى سلة مثلاً) ← بيتحسب زى الكتابة */
  WORK: ['itemFormModal', 'purchaseModal', 'purchaseReturnModal', 'exchangeModal', 'retPickerModal', 'bundleFormModal'],
  /* اللى بيتكتب فيها بحث أو فلتر أو بيتحفظ أول بأول ← مفيش حاجة تضيع */
  SAVED: ['privacyModal', 'secretPanel', 'personModal', 'detailsModal', 'iePick', 'dashCollectPicker', 'dashSupPicker', 'stockCountModal'],

  _dirty: new Set(),
  _isOpen: (el) => (typeof FocusFix !== 'undefined' ? FocusFix._isOpen(el) : !!el && !el.classList.contains('hidden')),
  open: (sel) => [...document.querySelectorAll(sel || WindowGuard.CLOSABLE)].filter(WindowGuard._isOpen),

  /* ⚙️ المفتاح (الإعدادات): مقفول = النوافذ تتقفل من زرارها أو Esc بس */
  enabled: () => { try { return Core.get().settings.outsideClose !== false; } catch (_) { return true; } },
  setEnabled: (v) => { Core.get().settings.outsideClose = !!v; Core.save(); },

  /* ---------- ✍️ فيه شغل لسه مااتحفظش؟ ---------- */
  _isSearch: (el) => el.type === 'search' || /🔍/.test(el.placeholder || '') || el.hasAttribute('data-nodirty'),
  _mark: (e) => {
    const el = e.target; if (!el || !el.closest) return;
    const w = el.closest(WindowGuard.CLOSABLE);
    if (!w || !w.id || WindowGuard.SAVED.includes(w.id)) return;
    if (e.type === 'click') {
      if (!WindowGuard.WORK.includes(w.id)) return;
      if (!el.closest('button, [onclick]') || el.closest('[data-esc]')) return;
    } else if (WindowGuard._isSearch(el)) return;
    WindowGuard._dirty.add(w.id);
  },
  isDirty: (w) => !!(w && w.id && WindowGuard._dirty.has(w.id)),
  /* النافذة اتقفلت (بأى طريقة) ← تفتح المرة الجاية نضيفة */
  sweep: () => WindowGuard._dirty.forEach(id => { if (!WindowGuard._isOpen(document.getElementById(id))) WindowGuard._dirty.delete(id); }),

  /* ---------- ✕ القفل ---------- */
  mustStay: (w) => {
    if (WindowGuard.NEVER.includes(w.id)) return true;
    if (w.id === 'activationOverlay') { const b = document.getElementById('actCloseBtn'); return !b || b.style.display === 'none'; }
    return !!w.querySelector('.act-busy');   // عملية فلوس شغالة دلوقتى ← استنى لما تخلص
  },
  /* بندوس على زرار القفل بتاع النافذة نفسها (عشان أى عملية مستنية رد تعرف)،
     ولو مفيش: الثابتة بتستخبى والباقى بيتشال */
  _shut: (w) => {
    WindowGuard._dirty.delete(w.id);
    const no = w.id === 'activationOverlay' ? w.querySelector('#actCloseBtn') : w.querySelector('[data-esc], #uiAskNo');
    if (no) return no.click();
    const fixed = (typeof Shortcuts !== 'undefined' && Shortcuts._static.has(w.id)) || (typeof App !== 'undefined' && App._static && App._static.has(w.id));
    if (fixed) w.classList.add('hidden'); else w.remove();
  },
  /* بترجّع true لو اتعاملنا مع الطلب (قفلنا، أو سألنا، أو النافذة لازم تفضل) */
  tryClose: (w) => {
    if (!w) return false;
    if (w.classList.contains('txl-dim')) { TxLog.closeDrawer(); return true; }
    if (w.id === 'authGateModal') { w.querySelector('#authGateNo').click(); return true; }   // Esc فى كود المدير = إلغاء
    if (!w.matches(WindowGuard.CLOSABLE) || WindowGuard.mustStay(w)) return true;
    WindowGuard.sweep();
    if (!WindowGuard.isDirty(w)) { WindowGuard._shut(w); return true; }
    WindowGuard._ask(w);
    return true;
  },
  _ask: (w) => {
    document.getElementById('wgAskModal')?.remove();
    const back = document.activeElement;
    const m = document.createElement('div');
    m.id = 'wgAskModal'; m.className = 'modal-overlay'; m.style.zIndex = '2147483647';
    m.innerHTML = `
      <div class="login-card" style="max-width:400px;text-align:center;">
        <div style="font-size:38px;line-height:1.2;">✍️</div>
        <h3 style="font-size:18px;font-weight:900;margin:6px 0 4px;">فيه حاجة لسه مااتحفظتش</h3>
        <div style="font-size:13.5px;color:var(--text-secondary);line-height:1.8;margin-bottom:14px;">لو قفلت النافذة دلوقتى، اللى كتبته فيها هيضيع.</div>
        <div style="display:flex;gap:8px;box-shadow:none;">
          <button id="wgAskLeave" class="btn btn-secondary" style="flex:1;color:#dc2626;font-weight:800;">اقفل من غير حفظ</button>
          <button id="wgAskStay" class="btn btn-primary" data-esc style="flex:1.4;font-weight:900;">↩️ ارجع أكمّل</button>
        </div>
      </div>`;
    document.body.appendChild(m);
    m.querySelector('#wgAskStay').onclick = () => { m.remove(); if (back && back.isConnected) { try { back.focus({ preventScroll: true }); } catch (_) {} } };
    m.querySelector('#wgAskLeave').onclick = () => { m.remove(); if (w.isConnected) WindowGuard._shut(w); };
    m.querySelector('#wgAskStay').focus();
  },

  /* أعلى نافذة مفتوحة (الأعلى طبقة، ولو متساويين اللى فتحت بعدها) */
  top: () => {
    const z = (el) => parseInt(getComputedStyle(el).zIndex) || 0;
    return WindowGuard.open(WindowGuard.ALL).reduce((best, el) => (!best || z(el) >= z(best) ? el : best), null);
  },

  /* ---------- 🖱️ الضغط برّه ---------- */
  _down: null,
  _onDown: (e) => {
    const el = e.target;
    WindowGuard._down = null;
    if (e.button !== 0 || !el || !el.matches || !el.matches(WindowGuard.CLOSABLE)) return;
    // قايمة اختيار مفتوحة ← الدوسة دى بتقفلها هى بس
    if ([...document.querySelectorAll('.ss-dd')].some(d => getComputedStyle(d).display !== 'none')) return;
    WindowGuard._down = el;
  },
  _onUp: (e) => {
    const w = WindowGuard._down; WindowGuard._down = null;
    if (!w || e.target !== w || !w.isConnected || !WindowGuard.enabled()) return;
    // الـ click اللى جاى بعد الرفعة مايوصلش لحاجة تانية ورا النافذة
    setTimeout(() => { if (w.isConnected) WindowGuard.tryClose(w); }, 0);
  },

  /* ---------- 📜 السكرول ---------- */
  /* الجزء اللى الماوس واقف عليه: نافذة أو قايمة ثابتة — وإلا null (الصفحة نفسها) */
  region: (el) => (el && el.closest ? el.closest(WindowGuard.ALL + ', ' + WindowGuard.REGIONS) : null),
  _canScroll: (el, dy) => {
    if (el.scrollHeight <= el.clientHeight + 1) return false;
    const oy = getComputedStyle(el).overflowY;
    if (oy !== 'auto' && oy !== 'scroll') return false;
    return dy < 0 ? el.scrollTop > 0 : el.scrollTop + el.clientHeight < el.scrollHeight - 1;
  },
  /* أكبر جزء بيتحرك جوه المنطقة (القايمة نفسها لما تقف على اللوجو، وجسم النافذة لما تقف على عنوانها) */
  _main: (root, dy) => {
    let best = null, area = 0;
    [root, ...root.querySelectorAll('nav, div, ul, section, textarea')].forEach(el => {
      const a = el.clientWidth * el.clientHeight;
      if (a > area && WindowGuard._canScroll(el, dy)) { best = el; area = a; }
    });
    return best;
  },
  onWheel: (e) => {
    if (e.defaultPrevented || e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const root = WindowGuard.region(e.target);
    if (!root) return;                                             // الصفحة العادية ← المتصفح يتصرف
    for (let p = e.target; p; p = p.parentElement) {
      if (WindowGuard._canScroll(p, e.deltaY)) return;             // اللى تحت الماوس بيتحرك ← سيبه
      if (p === root) break;
    }
    e.preventDefault();                                            // مايعدّيش للصفحة اللى ورا
    // واقف على جزء مالوش سكرول أصلاً (عنوان أو زراير) ← نحرّك الجزء الأساسى معاه.
    // واقف على الضلمة اللى حوالين النافذة، أو وصلت لآخر القايمة ← مفيش حاجة تتحرك
    if (e.target === root && root.matches(WindowGuard.ALL)) return;
    for (let p = e.target; p; p = p.parentElement) {
      if (WindowGuard._canScroll(p, -e.deltaY)) return;
      if (p === root) break;
    }
    const sc = WindowGuard._main(root, e.deltaY);
    if (sc) sc.scrollTop += e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * sc.clientHeight : e.deltaY;
  },

  init: () => {
    if (WindowGuard._on) return;
    WindowGuard._on = true;
    document.addEventListener('mousedown', WindowGuard._onDown, true);
    document.addEventListener('mouseup', WindowGuard._onUp, true);
    ['input', 'change', 'click'].forEach(k => document.addEventListener(k, WindowGuard._mark, true));
    document.addEventListener('wheel', WindowGuard.onWheel, { passive: false });
  }
};

WindowGuard.init();
if (typeof window !== 'undefined') window.WindowGuard = WindowGuard;
