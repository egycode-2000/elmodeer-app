/* ============================================================
   click-doctor.js — 🩺 V20.3: مسجّل الدوسات الضايعة
   ============================================================
   زى «عدّاد السرعة» بالظبط: بيشتغل فى صمت ومابياخدش مساحة.
   بيكتب كل مرة:
     🖱️ دوسة ضاعت   — دوست على زرار ومفيش أمر اتنفذ (الزرار اتشال
                      أو اتحرك أو حاجة كانت فوقه) + اسم الزرار
     ⏱️ اتمنعت كتكرار — دوسة تانية على نفس الزرار فى أقل من نص ثانية
     ⏳ العملية شغالة — دوست على زرار فلوس وعمليته لسه ماخلصتش
     🧊 الكيبورد ضايع — دوست جوه البرنامج والتركيز كان مع حاجة تانية
                      (البرنامج رجّعه لوحده)
   التقرير بيتفتح من النافذة المخفية ← يتنسخ ويتبعت للدعم،
   فنعرف بالظبط أنهى زرار عند أنهى عميل بيعمل مشكلة.
   (آخر 80 حدث بس)
   ============================================================ */
'use strict';

const ClickDoctor = {
  KEY: 'egycode_clicks_v1',
  MAX: 80,
  KINDS: {
    lost: '🖱️ دوسة ضاعت',
    double: '⏱️ اتمنعت كتكرار',
    busy: '⏳ العملية لسه شغالة',
    focus: '🧊 الكيبورد كان ضايع — رجع'
  },
  log: [],            // [وقت، نوع، الزرار، الشاشة، السبب]
  _pend: null,

  labelOf: (el) => {
    if (!el) return '';
    const t = (el.getAttribute && (el.getAttribute('title') || el.getAttribute('aria-label'))) || el.textContent || el.id || el.tagName || '';
    return String(t).trim().replace(/\s+/g, ' ').slice(0, 40);
  },
  _page: () => {
    try { return (document.body && document.body.dataset.page) || ''; } catch (_) { return ''; }
  },

  note: (kind, label, why) => {
    ClickDoctor.log.push([Date.now(), kind, String(label || ''), ClickDoctor._page(), String(why || '')]);
    if (ClickDoctor.log.length > ClickDoctor.MAX) ClickDoctor.log.splice(0, ClickDoctor.log.length - ClickDoctor.MAX);
    ClickDoctor._saveSoon();
  },
  _saveSoon: () => {
    clearTimeout(ClickDoctor._t);
    ClickDoctor._t = setTimeout(() => { try { localStorage.setItem(ClickDoctor.KEY, JSON.stringify(ClickDoctor.log)); } catch (_) {} }, 3000);
  },
  _load: () => {
    try { const a = JSON.parse(localStorage.getItem(ClickDoctor.KEY) || '[]'); if (Array.isArray(a)) ClickDoctor.log = a.slice(-ClickDoctor.MAX); } catch (_) {}
  },
  clear: () => { ClickDoctor.log = []; try { localStorage.removeItem(ClickDoctor.KEY); } catch (_) {} },

  /* ---------- 👀 المراقبة ---------- */
  _btnOf: (t) => (t && t.closest) ? t.closest('button, .btn, [onclick]') : null,
  onDown: (e) => {
    if (e.button !== undefined && e.button !== 0) return;          // الزرار الشمال بس
    const b = ClickDoctor._btnOf(e.target);
    ClickDoctor._pend = (b && !b.disabled) ? { el: b, label: ClickDoctor.labelOf(b), x: e.clientX, y: e.clientY, clicked: false } : null;
  },
  onClick: (e) => {
    const p = ClickDoctor._pend;
    if (p && (p.el === e.target || p.el.contains(e.target) || e.target.contains(p.el))) p.clicked = true;
  },
  onUp: (e) => {
    const p = ClickDoctor._pend;
    if (!p) return;
    // سحبت الماوس بعيد بقصدك (إلغاء) ← مش مشكلة
    if (Math.abs((e.clientX || 0) - (p.x || 0)) > 12 || Math.abs((e.clientY || 0) - (p.y || 0)) > 12) { ClickDoctor._pend = null; return; }
    const x = e.clientX, y = e.clientY;
    setTimeout(() => {
      if (ClickDoctor._pend !== p || p.clicked) return;
      ClickDoctor._pend = null;
      let why = 'مش معروف';
      if (!p.el.isConnected) why = 'الزرار اترسم من جديد وانت دايس';
      else {
        let hit = null;
        try { hit = document.elementFromPoint(x, y); } catch (_) {}
        if (hit && hit !== p.el && !p.el.contains(hit)) why = 'حاجة كانت فوق الزرار: ' + (hit.id || String(hit.className || hit.tagName).slice(0, 30));
        else why = 'الزرار اتحرك وانت دايس';
      }
      ClickDoctor.note('lost', p.label, why);
    }, 350);
  },

  init: () => {
    if (ClickDoctor._on || typeof document === 'undefined') return;
    ClickDoctor._on = true;
    ClickDoctor._load();
    document.addEventListener('mousedown', ClickDoctor.onDown, true);
    // زراير بتشتغل من أول ما تدوس (زى فلاتر البحث) ← دى مش دوسة ضايعة
    document.addEventListener('mousedown', (e) => { if (e.defaultPrevented) ClickDoctor._pend = null; });
    // على window عشان نشوف الدوسة حتى لو منع التكرار وقفها (ده بيتسجّل لوحده «اتمنعت كتكرار»)
    window.addEventListener('click', ClickDoctor.onClick, true);
    document.addEventListener('mouseup', ClickDoctor.onUp, true);
  },

  /* ---------- 📋 التقرير ---------- */
  counts: () => {
    const c = { lost: 0, double: 0, busy: 0, focus: 0 };
    ClickDoctor.log.forEach(r => { if (c[r[1]] !== undefined) c[r[1]]++; });
    return c;
  },
  _when: (ms) => { const d = new Date(ms); const p = (n) => String(n).padStart(2, '0'); return `${p(d.getDate())}-${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; },
  text: () => {
    const c = ClickDoctor.counts();
    const head = `🩺 الدوسات — ${Object.keys(c).map(k => `${ClickDoctor.KINDS[k]}: ${c[k]}`).join(' • ')}`;
    const rows = ClickDoctor.log.slice().reverse().map(r => `${ClickDoctor._when(r[0])} | ${ClickDoctor.KINDS[r[1]] || r[1]} | ${r[2]} | ${r[3]}${r[4] ? ' | ' + r[4] : ''}`);
    return [head, ...rows].join('\n');
  },
  panelHTML: () => {
    const c = ClickDoctor.counts();
    const esc = (typeof UI !== 'undefined' && UI.esc) ? UI.esc : (x) => String(x);
    const rows = ClickDoctor.log.slice(-12).reverse().map(r => `<tr><td class="keep">${ClickDoctor._when(r[0])}</td><td>${ClickDoctor.KINDS[r[1]] || esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[4] || r[3])}</td></tr>`).join('');
    return `
      <div style="font-size:12px;color:var(--text-secondary);margin:4px 0 6px;line-height:1.8;">
        ${Object.keys(c).map(k => `${ClickDoctor.KINDS[k]} <b class="keep">${c[k]}</b>`).join(' • ')}</div>
      ${ClickDoctor.log.length ? `<div class="table-wrap" style="max-height:200px;overflow:auto;"><table class="table" style="font-size:12px;"><thead><tr><th>إمتى</th><th>إيه</th><th>الزرار أو الخانة</th><th>السبب</th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div style="font-size:12px;">مفيش ولا دوسة ضاعت — تمام.</div>'}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-primary btn-sm" onclick="ClickDoctor.copy()">📋 انسخ التقرير</button>
        <button class="btn btn-secondary btn-sm" onclick="ClickDoctor.clear();UI.toast('اتمسح سجل الدوسات','info');SecretCode.close()">🧹 امسح</button>
      </div>`;
  },
  copy: () => {
    const t = ClickDoctor.text();
    const ok = () => { if (typeof UI !== 'undefined') UI.toast('📋 التقرير اتنسخ — الصقه فى الواتساب للدعم', 'success'); };
    try { navigator.clipboard.writeText(t).then(ok, () => {}); } catch (_) {}
  }
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ClickDoctor.init);
  else ClickDoctor.init();
}
if (typeof window !== 'undefined') window.ClickDoctor = ClickDoctor;
