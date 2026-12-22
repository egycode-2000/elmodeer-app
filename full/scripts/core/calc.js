/* ============================================================
   calc.js — 🧮 V19: آلة حاسبة عايمة
   ============================================================
   زرار دائرى ثابت تحت على الشمال + نافذة صغيرة فوق المحتوى
   (مابتحرّكش حاجة فى الشاشة) • بتتسحب • F9 • آخر 10 عمليات • انسخ الناتج
   ============================================================ */
const Calc = {
  KEY: 'egycode_calc_v1',
  expr: '',          // اللى مكتوب دلوقتى  مثال: "186.8×140"
  result: null,      // آخر ناتج (بعد =)
  hist: [],
  pos: null,

  /* ---------- 🧠 الحساب (من غير eval) ---------- */
  OPS: { '+': 1, '−': 1, '×': 2, '÷': 2 },
  tokens: (s) => {
    const out = []; let num = '';
    for (const ch of String(s)) {
      if ((ch >= '0' && ch <= '9') || ch === '.') { num += ch; continue; }
      if (ch === '%') { if (num === '') return null; out.push(parseFloat(num) / 100); num = ''; out._pct = true; continue; }
      if (Calc.OPS[ch]) {
        if (num === '') {
          if (ch === '−' && (!out.length || typeof out[out.length - 1] === 'string')) { num = '-'; continue; }   // سالب فى الأول
          if (typeof out[out.length - 1] === 'number') { out.push(ch); continue; }
          return null;
        }
        out.push(parseFloat(num)); num = ''; out.push(ch); continue;
      }
      return null;
    }
    if (num !== '' && num !== '-') out.push(parseFloat(num));
    return out;
  },
  compute: (s) => {
    const t = Calc.tokens(s);
    if (!t || !t.length || t.some(x => typeof x === 'number' && isNaN(x))) return null;
    if (typeof t[t.length - 1] === 'string') t.pop();
    if (!t.length) return null;
    const pass = (arr, ops) => {
      const out = [arr[0]];
      for (let i = 1; i < arr.length; i += 2) {
        const op = arr[i], b = arr[i + 1];
        if (typeof b !== 'number') return null;
        if (ops.includes(op)) {
          const a = out.pop();
          if (op === '÷' && b === 0) return 'div0';
          out.push(op === '×' ? a * b : op === '÷' ? a / b : op === '+' ? a + b : a - b);
        } else { out.push(op, b); }
      }
      return out;
    };
    let r = pass(t, ['×', '÷']); if (!r || r === 'div0') return r;
    r = pass(r, ['+', '−']); if (!r || r === 'div0') return r;
    if (r.length !== 1 || typeof r[0] !== 'number' || !isFinite(r[0])) return null;
    return Math.round(r[0] * 1e8) / 1e8 || 0;
  },
  fmt: (n) => (typeof n !== 'number') ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 8 }),
  pretty: (s) => String(s).replace(/([+−×÷])/g, ' $1 ').replace(/\d+(\.\d+)?/g, m => { const p = m.split('.'); return parseInt(p[0], 10).toLocaleString('en-US') + (p[1] !== undefined ? '.' + p[1] : ''); }).trim(),

  /* ---------- ⌨️ الدوسات ---------- */
  press: (k) => {
    if (k === 'C') { Calc.expr = ''; Calc.result = null; return Calc.paint(); }
    if (k === '⌫') { if (Calc.result !== null) { Calc.result = null; } else Calc.expr = Calc.expr.slice(0, -1); return Calc.paint(); }
    if (k === '=') return Calc.equals();
    const isOp = !!Calc.OPS[k];
    if (Calc.result !== null) {                       // بعد الناتج: عملية ← نكمّل عليه • رقم ← نبدأ جديد
      Calc.expr = isOp || k === '%' ? String(Calc.result).replace('-', '−') : '';
      Calc.result = null;
    }
    const last = Calc.expr.slice(-1);
    if (isOp) {
      if (!Calc.expr && k !== '−') return;
      if (Calc.OPS[last]) Calc.expr = Calc.expr.slice(0, -1);
      Calc.expr += k;
    } else if (k === '.') {
      const cur = Calc.expr.split(/[+−×÷]/).pop();
      if (cur.includes('.') || cur.includes('%')) return;
      Calc.expr += (cur === '' ? '0.' : '.');
    } else if (k === '%') {
      if (!/\d$/.test(Calc.expr)) return;
      Calc.expr += '%';
    } else if (k >= '0' && k <= '9') {
      if (last === '%') return;
      if (Calc.expr.length > 40) return;
      Calc.expr += k;
    }
    Calc.paint();
  },
  equals: () => {
    if (!Calc.expr) return;
    const r = Calc.compute(Calc.expr);
    if (r === 'div0') { Calc._msg = 'ماينفعش نقسم على صفر'; return Calc.paint(); }
    if (r === null) return;
    const line = `${Calc.pretty(Calc.expr)} = ${Calc.fmt(r)}`;
    if (/[+−×÷%]/.test(Calc.expr)) { Calc.hist.push(line); Calc.hist = Calc.hist.slice(-10); }
    Calc.result = r;
    Calc._store();
    Calc.paint();
  },
  copy: () => {
    const v = Calc.result !== null ? Calc.result : Calc.compute(Calc.expr);
    if (typeof v !== 'number') return;
    const txt = String(v);
    const done = () => { if (typeof UI !== 'undefined' && UI.toast) UI.toast(`📋 اتنسخ: ${Calc.fmt(v)} — الصقه فى أى خانة`, 'success'); };
    try { navigator.clipboard.writeText(txt).then(done, () => Calc._copyOld(txt, done)); } catch (_) { Calc._copyOld(txt, done); }
  },
  _copyOld: (txt, done) => { const t = document.createElement('textarea'); t.value = txt; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch (_) {} t.remove(); },

  /* ---------- 🪟 الشكل ---------- */
  KEYS: ['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '−', '1', '2', '3', '+', '0', '.', '='],
  isOpen: () => { const p = document.getElementById('calcPanel'); return !!p && !p.classList.contains('hidden'); },
  enabled: () => { try { return Core.get().settings.calcFab !== false; } catch (_) { return true; } },
  setEnabled: (on) => { Core.get().settings.calcFab = !!on; Core.save(); Calc.syncFab(); if (!on) Calc.close(); },
  build: () => {
    if (document.getElementById('calcFab')) return;
    const fab = document.createElement('button');
    fab.id = 'calcFab'; fab.type = 'button'; fab.title = 'آلة حاسبة (F9)'; fab.textContent = '🧮';
    fab.onclick = () => Calc.toggle();
    const p = document.createElement('div');
    p.id = 'calcPanel'; p.className = 'hidden'; p.tabIndex = -1;
    p.innerHTML = `
      <div class="calc-head" id="calcHead"><span>🧮</span><span class="calc-title">آلة حاسبة</span><span class="calc-grip">⠿ اسحبنى</span>
        <button type="button" class="calc-x" onclick="Calc.close()" title="قفل (Esc)">✕</button></div>
      <div class="calc-hist keep" id="calcHist"></div>
      <div class="calc-screen keep"><div class="calc-expr" id="calcExpr"></div><div class="calc-val" id="calcVal">0</div></div>
      <div class="calc-keys keep" data-repeat>${Calc.KEYS.map(k => `<button type="button" class="calc-k${Calc.OPS[k] ? ' op' : ''}${k === 'C' ? ' clr' : ''}${k === '=' ? ' eq' : ''}${k === '0' ? ' wide' : ''}" data-k="${k}">${k}</button>`).join('')}</div>
      <div class="calc-foot"><button type="button" class="calc-copy" onclick="Calc.copy()">📋 انسخ الناتج</button><span class="calc-f9 keep">F9</span></div>`;
    document.body.appendChild(fab); document.body.appendChild(p);
    p.querySelector('.calc-keys').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) { Calc.press(b.getAttribute('data-k')); p.focus(); } });
    p.addEventListener('keydown', Calc.onKey);
    Calc._drag(p, p.querySelector('#calcHead'));
  },
  paint: () => {
    const p = document.getElementById('calcPanel'); if (!p) return;
    const live = Calc.result === null ? Calc.compute(Calc.expr) : Calc.result;
    document.getElementById('calcExpr').textContent = Calc._msg || (Calc.result !== null ? Calc.pretty(Calc.expr) + ' =' : (/[+−×÷%]/.test(Calc.expr) ? Calc.pretty(Calc.expr) : ''));
    document.getElementById('calcVal').textContent = Calc.result !== null ? Calc.fmt(Calc.result)
      : (/[+−×÷%]/.test(Calc.expr) ? (typeof live === 'number' ? Calc.fmt(live) : '…') : (Calc.expr ? Calc.pretty(Calc.expr) : '0'));
    document.getElementById('calcHist').innerHTML = Calc.hist.slice(-3).map(h => `<div>${h}</div>`).join('');
    document.getElementById('calcHist').title = Calc.hist.join('\n');
    Calc._msg = '';
  },
  open: () => {
    Calc.build();
    const p = document.getElementById('calcPanel');
    p.classList.remove('hidden');
    if (Calc.pos) { p.style.left = Calc.pos.x + 'px'; p.style.top = Calc.pos.y + 'px'; p.style.bottom = 'auto'; Calc._clamp(p); }
    Calc.paint();
    p.focus();
    try { if (typeof WaWeb !== 'undefined' && WaWeb.sync) WaWeb.sync(); } catch (_) {}
  },
  close: () => {
    const p = document.getElementById('calcPanel'); if (p) p.classList.add('hidden');
    try { if (typeof WaWeb !== 'undefined' && WaWeb.sync) WaWeb.sync(); } catch (_) {}
  },
  toggle: () => Calc.isOpen() ? Calc.close() : Calc.open(),
  onKey: (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') { e.preventDefault(); Calc.copy(); } return; }
    let k = e.key;
    const map = { '*': '×', 'x': '×', 'X': '×', '/': '÷', '-': '−', 'Enter': '=', 'Backspace': '⌫', 'Delete': 'C', ',': '.' };
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); return Calc.close(); }
    if (map[k]) k = map[k];
    else if (typeof NumField !== 'undefined' && k.length === 1) { const m = NumField.mapChar(k); if (m !== null && m !== '-') k = m; }
    if (Calc.KEYS.includes(k)) { e.preventDefault(); e.stopPropagation(); Calc.press(k); }
  },
  _clamp: (p) => {
    const r = p.getBoundingClientRect();
    const x = Math.min(Math.max(4, r.left), window.innerWidth - r.width - 4), y = Math.min(Math.max(4, r.top), window.innerHeight - r.height - 4);
    p.style.left = x + 'px'; p.style.top = y + 'px'; p.style.bottom = 'auto';
    return { x, y };
  },
  _drag: (p, h) => {
    let sx = 0, sy = 0, ox = 0, oy = 0, on = false;
    h.addEventListener('mousedown', (e) => { if (e.target.closest('.calc-x')) return; on = true; const r = p.getBoundingClientRect(); sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; e.preventDefault(); });
    document.addEventListener('mousemove', (e) => { if (!on) return; p.style.left = (ox + e.clientX - sx) + 'px'; p.style.top = (oy + e.clientY - sy) + 'px'; p.style.bottom = 'auto'; });
    document.addEventListener('mouseup', () => { if (!on) return; on = false; Calc.pos = Calc._clamp(p); Calc._store(); p.focus(); });
  },
  _store: () => { try { localStorage.setItem(Calc.KEY, JSON.stringify({ hist: Calc.hist, pos: Calc.pos })); } catch (_) {} },
  _load: () => { try { const d = JSON.parse(localStorage.getItem(Calc.KEY) || '{}'); Calc.hist = Array.isArray(d.hist) ? d.hist.slice(-10) : []; Calc.pos = d.pos || null; } catch (_) {} },

  /* الزرار يظهر بس لما البرنامج نفسه يكون ظاهر (مش شاشة الدخول) */
  syncFab: () => {
    const fab = document.getElementById('calcFab'); if (!fab) return;
    const shell = document.getElementById('appShell');
    const show = Calc.enabled() && shell && !shell.classList.contains('hidden');
    fab.style.display = show ? '' : 'none';
    if (!show) Calc.close();
  },
  init: () => {
    if (Calc._on) return; Calc._on = true;
    Calc._load(); Calc.build(); Calc.syncFab();
    const shell = document.getElementById('appShell');
    if (shell && typeof MutationObserver !== 'undefined') new MutationObserver(Calc.syncFab).observe(shell, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('keydown', (e) => { if (e.key === 'F9') { e.preventDefault(); if (Calc.enabled() && shell && !shell.classList.contains('hidden')) Calc.toggle(); } }, true);
  }
};
if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', Calc.init);
  else Calc.init();
}
