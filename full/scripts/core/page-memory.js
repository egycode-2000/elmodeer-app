/* ============================================================
   page-memory.js — 📍 V20.3: ارجع لنفس المكان
   ============================================================
   زى علامة الكتاب: كل شاشة (وكل تبويب أو كارت جواها) بنفتكر انت كنت واقف فين فيها.
   تروح شاشة تانية وترجع، أو تفتح عميل وتدوس رجوع، أو تحفظ حاجة والشاشة تترسم
   من جديد ← تلاقى نفسك فى نفس المكان، مش من الأول.
   • بنفتكر: مكان السكرول • المجموعات المفتوحة • اختيارات التقارير والتقرير اللى كان ظاهر.
   • البحث والفلاتر والتبويبات كل شاشة شايلاهم عندها أصلاً (fName، _tab، _open…).
   • دوسة تانية على نفس الشاشة فى القايمة الجانبية = ابدأها من الأول.
   • بيتنسى مع تسجيل الخروج (اللى بعدك مايبدأش من مكانك).
   مكان واحد: App.renderPage + لفّة على render بتاع كل شاشة.
   ============================================================ */
'use strict';

const PageMemory = {
  _mem: {},          // { مفتاح الشاشة: { y, open: [..] } }
  _last: {},         // { الشاشة: آخر مفتاح اترسم }
  _nav: false,       // App.renderPage شغالة دلوقتى ← هى اللى بتحفظ وترجّع

  /* الشاشة جواها أجزاء؟ (كارت إعدادات، تبويب، عميل) ← كل جزء ليه مكان لوحده */
  SUB: {
    settings: () => SettingsModule._open || '',
    sales: () => SalesModule.tab || '',
    employees: () => EmployeesModule._tab || '',
    whatsapp: () => WhatsAppUI.tab || '',
    txlog: () => TxLog.st.tab || '',
    crm: () => CRMModule.fKind || '',
    person: () => `${PersonPage._id || ''}|${PersonPage._tab || ''}`
  },
  /* حاجات زيادة لشاشة معينة: take بتاخدها قبل ما تسيبها، put بترجّعها بعد الرسم */
  EXTRA: {
    reports: {
      take: () => {
        const t = document.getElementById('rep_type'); if (!t) return null;
        const f = {};
        document.querySelectorAll('#rep_filters input[id], #rep_filters select[id]').forEach(el => { f[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
        const c = document.getElementById('rep_content');
        return { t: t.value, f, shown: !!(c && c.childElementCount) };
      },
      put: (x) => {
        const t = document.getElementById('rep_type'); if (!t || !x) return;
        t.value = x.t; ReportsModule.onTypeChange();
        Object.keys(x.f).forEach(id => { const el = document.getElementById(id); if (!el) return; if (el.type === 'checkbox') el.checked = x.f[id]; else el.value = x.f[id]; });
        if (document.getElementById('rep_invby') && ReportsModule.invByChange) ReportsModule.invByChange();
        if (x.shown) ReportsModule.generate();   // بأرقام دلوقتى
      }
    }
  },

  /* ⚙️ المفتاح (الإعدادات ← النوافذ والتنقّل): مقفول = كل شاشة تفتح من الأول */
  enabled: () => { try { return Core.get().settings.keepPlace !== false; } catch (_) { return true; } },
  setEnabled: (v) => { Core.get().settings.keepPlace = !!v; Core.save(); },

  page: () => { const p = document.querySelector('.page.active'); return p ? p.id.replace(/^page-/, '') : ''; },
  key: (pid) => { let s = ''; try { s = PageMemory.SUB[pid] ? PageMemory.SUB[pid]() : ''; } catch (_) {} return s ? pid + ':' + s : pid; },
  _y: () => window.scrollY || (document.scrollingElement || document.documentElement).scrollTop || 0,
  _details: (pid) => [...document.querySelectorAll(`#page-${pid} details`)],

  /* 📌 احفظ مكانك فى الشاشة المفتوحة (تحت المفتاح اللى اترسمت بيه) */
  save: (leaving) => {
    const pid = PageMemory.page(); if (!pid) return;
    const k = PageMemory._last[pid]; if (!k) return;
    const m = { y: PageMemory._y(), open: PageMemory._details(pid).map(d => d.open) };
    if (leaving && PageMemory.EXTRA[pid]) { try { m.extra = PageMemory.EXTRA[pid].take(); } catch (_) {} }
    PageMemory._mem[k] = m;
  },
  /* ↩️ رجّعه — ولو أول مرة تفتح الجزء ده ← من فوق */
  restore: (pid, entering) => {
    const k = PageMemory.key(pid), m = PageMemory._mem[k];
    PageMemory._last[pid] = k; PageMemory._tries++;     // محاولات الشاشة اللى قبلها ماتشدّش الشاشة دى
    if (!m || (entering && !PageMemory.enabled())) { if (typeof App !== 'undefined') App.scrollTop(); return; }
    if (entering && m.extra && PageMemory.EXTRA[pid]) { try { PageMemory.EXTRA[pid].put(m.extra); } catch (e) { console.warn('[PageMemory]', e); } }
    const ds = PageMemory._details(pid);
    if (ds.length === (m.open || []).length) ds.forEach((d, i) => { if (m.open[i] && !d.open) d.open = true; });
    PageMemory._goto(m.y);
  },
  _tries: 0,
  _goto: (y) => {
    if (typeof App !== 'undefined') App._scrollGuard++;          // أى «اطلع فوق» كان مستنى ← يتلغى
    const stamp = ++PageMemory._tries;
    const at = () => Math.abs(PageMemory._y() - y) < 2;
    const put = () => { const el = document.scrollingElement || document.documentElement; el.scrollTop = y; };
    if (at()) return;
    put();
    // جزء من الشاشة لسه بيترسم (الصفحة أقصر من المكان) ← نكمّل بعد لحظة، إلا لو انت اتحركت
    [60, 200, 450].forEach(ms => setTimeout(() => { if (stamp === PageMemory._tries && !at()) put(); }, ms));
  },

  forget: (prefix) => {
    Object.keys(PageMemory._mem).forEach(k => { if (k === prefix || k.startsWith(prefix + ':')) delete PageMemory._mem[k]; });
  },
  clear: () => { PageMemory._mem = {}; PageMemory._last = {}; PageMemory._tries++; },

  /* 🧭 دوسة على نفس الشاشة وانت جواها ← من الأول */
  fresh: (pid) => {
    PageMemory.forget(pid);
    if (pid === 'settings') { SettingsModule._open = null; SettingsModule._q = ''; }
    delete PageMemory._last[pid];
    PageMemory._tries++;
  },

  /* لفّة على render بتاع الشاشة: رسم من جديد (بعد حفظ أو حذف) مايحرّكش مكانك،
     وتغيير التبويب أو الكارت يروح لمكان التبويب ده */
  wrap: (pid, mod) => {
    if (!mod || typeof mod.render !== 'function' || mod.render._pm_mem) return;
    const orig = mod.render;
    const w = function () {
      const live = !PageMemory._nav && PageMemory.page() === pid && PageMemory._last[pid] && !document.getElementById('posFull');
      if (!live) return orig.apply(this, arguments);
      PageMemory.save();
      const r = orig.apply(this, arguments);
      PageMemory.restore(pid);
      return r;
    };
    w._pm_mem = true; w._orig = orig;
    Object.keys(orig).forEach(k => { if (!(k in w)) w[k] = orig[k]; });
    mod.render = w;
  },

  init: () => {
    if (PageMemory._on) return;
    PageMemory._on = true;
    // حركت بنفسك ← مانشدّكش لمكان قديم
    ['wheel', 'keydown', 'mousedown', 'touchstart'].forEach(ev => document.addEventListener(ev, () => { PageMemory._tries++; }, { capture: true, passive: true }));
  }
};

PageMemory.init();
if (typeof window !== 'undefined') window.PageMemory = PageMemory;
