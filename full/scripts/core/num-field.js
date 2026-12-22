/* ============================================================
   num-field.js — 🔢 V19: خانة الأرقام الذكية (لكل البرنامج)
   ============================================================
   المشكلة: خانة الأرقام العادية كانت بتغيّر الرقم من غير ما حد ياخد باله:
     1) الكيبورد عربى ← زرار النقطة بيكتب "ز" ← الخانة بتبلعه
        ← 186.8 بتبقى 1868
     2) عجلة الماوس فوق الخانة ← الرقم يزيد أو ينقص واحد
     3) السهم لفوق وتحت ← نفس الكلام
     4) دوسة بالماوس جوه الخانة ← الرقم القديم يفضل ويتلزق فى الجديد

   الحل هنا فى مكان واحد، وبيشتغل على كل خانة رقم فى البرنامج
   (الموجودة واللى هتتضاف) من غير ما نعدّل كل شاشة لوحدها.
   ============================================================ */
const NumField = {
  AR: '٠١٢٣٤٥٦٧٨٩', FA: '۰۱۲۳۴۵۶۷۸۹',
  DOT_KEYS: ['ز', '٫', ',', '،', 'و'],      // كلهم بيتكتبوا مكان العلامة العشرية على الكيبورد العربى

  /* حرف واحد ← رقم إنجليزى أو نقطة أو null (مرفوض) */
  mapChar: (ch) => {
    if (ch >= '0' && ch <= '9') return ch;
    let i = NumField.AR.indexOf(ch); if (i >= 0) return String(i);
    i = NumField.FA.indexOf(ch); if (i >= 0) return String(i);
    if (ch === '.' || NumField.DOT_KEYS.includes(ch)) return '.';
    if (ch === '-' || ch === '−') return '-';
    return null;
  },

  /* نص كامل (لصق مثلاً) ← رقم نضيف.  بترجّع { text, ok }
     "1,234,567.5" ← 1234567.5   •   "186,8" ← 186.8   •   "١٨٦٫٨" ← 186.8 */
  norm: (raw) => {
    let s = String(raw == null ? '' : raw).trim().replace(/[\s ‎‏]/g, '').replace(/٬/g, '');
    s = s.replace(/(ج\.?م?|جنيه|EGP|LE)$/i, '');
    if (/^-?\d{1,3}([,،]\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/[,،]/g, '');      // فواصل آلاف
    let out = '', ok = true;
    for (const ch of s) { const m = NumField.mapChar(ch); if (m === null) { ok = false; continue; } out += m; }
    const neg = out.startsWith('-');
    out = out.replace(/-/g, '');
    const p = out.indexOf('.');
    if (p >= 0) { const rest = out.slice(p + 1); if (rest.includes('.')) ok = false; out = out.slice(0, p + 1) + rest.replace(/\./g, ''); }
    if (out.startsWith('.')) out = '0' + out;
    if (neg) out = '-' + out;
    if (!/\d/.test(out)) return { text: '', ok: false };
    return { text: out, ok };
  },

  /* "186.8" + "كيلو" ← "186 كيلو و 800 جرام" (عشان العين تراجع الرقم بالكلام) */
  SUB: [
    [/^(كيلو|كجم|كغم|kg|ك)$/i, 'كيلو', 'جرام', 1000],
    [/^(طن)$/i, 'طن', 'كيلو', 1000],
    [/^(متر|م)$/i, 'متر', 'سم', 100],
    [/^(لتر|ل)$/i, 'لتر', 'مللى', 1000]
  ],
  fmt: (n, d) => (Math.round((parseFloat(n) || 0) * Math.pow(10, d == null ? 3 : d)) / Math.pow(10, d == null ? 3 : d)).toLocaleString('en-US', { maximumFractionDigits: d == null ? 3 : d }),
  qtyWords: (qty, unit) => {
    const q = parseFloat(qty) || 0, u = String(unit || '').trim();
    const rule = NumField.SUB.find(r => r[0].test(u));
    if (!rule || q <= 0) return `${NumField.fmt(q)} ${u || 'قطعة'}`;
    const whole = Math.floor(q + 1e-9), part = Math.round((q - whole) * rule[3]);
    if (part >= rule[3]) return `${NumField.fmt(whole + 1, 0)} ${rule[1]}`;
    if (!part) return `${NumField.fmt(whole, 0)} ${rule[1]}`;
    if (!whole) return `${NumField.fmt(part, 0)} ${rule[2]}`;
    return `${NumField.fmt(whole, 0)} ${rule[1]} و ${NumField.fmt(part, 0)} ${rule[2]}`;
  },

  /* ---------- ⚠️ الرقم الشاذ ---------- */
  factor: () => { try { const f = parseFloat(Core.get().settings.numGuardFactor); return f >= 2 ? f : 5; } catch (_) { return 5; } },
  setFactor: (v) => { const f = parseFloat(v); Core.get().settings.numGuardFactor = f >= 2 ? f : 5; Core.save(); },
  /* بترجّع وصف المشكلة لو الرقم بعيد جداً عن آخر مرة، وإلا null */
  odd: (now, last) => {
    const a = parseFloat(now) || 0, b = parseFloat(last) || 0, F = NumField.factor();
    if (!(a > 0) || !(b > 0)) return null;
    if (a >= b * F) return { dir: 'up', times: Math.round(a / b * 10) / 10 };
    if (a * F <= b) return { dir: 'down', times: Math.round(b / a * 10) / 10 };
    return null;
  },
  /* لو الرقم الشاذ شكله علامة عشرية وقعت (1868 بدل 186.8) ← نقترح التصحيح */
  guessFix: (now, last) => {
    const a = parseFloat(now) || 0, b = parseFloat(last) || 0;
    if (!(a > 0) || !(b > 0)) return null;
    for (const d of [10, 100, 1000]) { const g = a / d; if (g >= b / 2 && g <= b * 2) return Math.round(g * 1000) / 1000; }
    return null;
  },

  /* ---------- ⌨️ الحراسة على الخانات ---------- */
  is: (el) => !!el && el.tagName === 'INPUT' && el.type === 'number' && !el.readOnly && !el.disabled,
  _lastFlash: 0,
  flash: (el, msg) => {
    el.classList.add('num-bad');
    clearTimeout(el._nfT); el._nfT = setTimeout(() => el.classList.remove('num-bad'), 900);
    const now = Date.now();
    if (now - NumField._lastFlash > 2500 && typeof UI !== 'undefined' && UI.toast) { NumField._lastFlash = now; UI.toast(msg || '⌨️ الخانة دى أرقام بس — الحرف ده ماتكتبش', 'info'); }
  },
  _insert: (el, text) => {
    el.focus();
    let ok = false;
    try { ok = document.execCommand('insertText', false, text); } catch (_) {}
    if (!ok) { el.value = String(el.value || '') + text; el.dispatchEvent(new Event('input', { bubbles: true })); }
  },
  _scroller: (el) => {
    for (let p = el.parentElement; p; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll') && p.scrollHeight > p.clientHeight + 1) return p;
      if (typeof WindowGuard !== 'undefined' && p.matches(WindowGuard.ALL + ', ' + WindowGuard.REGIONS)) return null;   // 🪟 نافذة ← الصفحة اللى ورا ماتتحركش
    }
    return document.scrollingElement || document.documentElement;
  },

  onKeyDown: (e) => {
    const el = e.target;
    if (!NumField.is(el)) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { if (!el.hasAttribute('data-spin')) e.preventDefault(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey || !e.key || e.key.length !== 1) return;
    const k = e.key;
    if (k >= '0' && k <= '9') return;
    const hasDot = String(el.value || '').includes('.');
    if (k === '.') { if (hasDot && el.selectionStart == null) { /* المتصفح بيرفضها لوحده */ } return; }
    if (k === '-') { const mn = el.getAttribute('min'); if (mn !== null && parseFloat(mn) >= 0) { e.preventDefault(); NumField.flash(el, 'الخانة دى مابتقبلش سالب'); } return; }
    const m = NumField.mapChar(k);
    e.preventDefault();
    if (m === null || m === '-') return NumField.flash(el);
    if (m === '.' && hasDot) return;
    NumField._insert(el, m);
  },
  onPaste: (e) => {
    const el = e.target;
    if (!NumField.is(el)) return;
    const raw = (e.clipboardData || window.clipboardData).getData('text');
    const n = NumField.norm(raw);
    e.preventDefault();
    if (!n.text || !n.ok) return NumField.flash(el, '📋 اللى اتنسخ مش رقم واضح — اكتبه بإيدك');
    try { el.select(); } catch (_) {}
    NumField._insert(el, n.text);
  },
  onWheel: (e) => {
    const el = e.target;
    if (!NumField.is(el) || document.activeElement !== el) return;
    e.preventDefault();                                   // الرقم مايتغيّرش
    const sc = NumField._scroller(el);                    // والصفحة تنزل عادى
    if (sc) sc.scrollTop += e.deltaY;
  },
  /* أول دوسة على الخانة ← الرقم كله يتظلل، فاللى تكتبه يمسح القديم */
  onFocusIn: (e) => {
    const el = e.target;
    if (!NumField.is(el) || el.hasAttribute('data-noselect')) return;
    el._nfFresh = true;
    try { el.select(); } catch (_) {}        // فورى (من غير مؤقت — عشان الكتابة السريعة ماتسبقوش)
  },
  onMouseUp: (e) => {
    const el = e.target;
    if (NumField.is(el) && el._nfFresh) { el._nfFresh = false; e.preventDefault(); try { el.select(); } catch (_) {} }
  },

  init: () => {
    if (NumField._on) return;
    NumField._on = true;
    document.addEventListener('keydown', NumField.onKeyDown, true);
    document.addEventListener('paste', NumField.onPaste, true);
    document.addEventListener('wheel', NumField.onWheel, { capture: true, passive: false });
    document.addEventListener('focusin', NumField.onFocusIn, true);
    document.addEventListener('mouseup', NumField.onMouseUp, true);
  }
};
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', NumField.init);
  else NumField.init();
}
