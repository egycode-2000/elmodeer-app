/* ============================================================
   showcase.js — 🎬 V19.3: نسخة العرض (الديمو اللى بيتبعت للعميل)
   ============================================================
   نسخة العرض = البرنامج نفسه، بس:
     • بيفتح على معرض وهمى مليان بيانات جاهزة (من Demo._generate)
     • جولة إرشادية 6 خطوات أول مرة (وتتعاد من الشريط)
     • 7 أيام (نفس الفترة التجريبية بتاعة الترخيص)
     • حد 30 فاتورة بيع جديدة
     • أى ورقة بتتطبع أو تتحفظ PDF عليها علامة "نسخة عرض"
     • زرار ثابت "اطلب النسخة الكاملة" بيفتح واتساب EGYCODE
     • الواتساب للعملاء متوقف (نفس الوضع التجريبى) — الأرقام وهمية

   التشغيل:
     • نسخة عرض للتوزيع: ملف scripts\config\showcase-flag.js
       فيه EGY_SHOWCASE = true (بيتعمل لوحده بـ build-demo.bat)
     • للتجربة على جهازك: النافذة المخفية ← "🎬 نسخة العرض"
   ============================================================ */
const Showcase = {
  KEY: 'egycode_showcase_v1',
  WA: '201149401072',
  PHONE: '01149401072',
  MAX_INVOICES: 30,

  _st: null,
  state: () => {
    if (Showcase._st) return Showcase._st;
    try { Showcase._st = JSON.parse(localStorage.getItem(Showcase.KEY) || '{}'); } catch (_) { Showcase._st = {}; }
    return Showcase._st;
  },
  _save: () => { try { localStorage.setItem(Showcase.KEY, JSON.stringify(Showcase._st || {})); } catch (_) {} },

  active: () => !!(window.EGY_SHOWCASE || Showcase.state().on),

  /* ---------- 🌱 البيانات الوهمية ---------- */
  seeded: () => { try { const S = Core.get(); return !!(S.__demo && S.__demo.showcase); } catch (_) { return false; } },
  seed: () => {
    Demo._reset();
    const stats = Demo._generate();
    const S = Core.get();
    S.settings.showroomName = S.settings.showroomName && S.settings.showroomName !== 'ELMODEER' ? S.settings.showroomName : 'معرض النور';
    S.settings.setupDone = true;
    S.__demo = { active: true, showcase: true, since: new Date().toISOString(), stats, baseInvoices: (S.invoices || []).length };
    if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
    Core.flush();
  },
  used: () => { try { const S = Core.get(); return Math.max(0, (S.invoices || []).length - ((S.__demo && S.__demo.baseInvoices) || 0)); } catch (_) { return 0; } },
  left: () => Math.max(0, Showcase.MAX_INVOICES - Showcase.used()),

  /* ---------- 📲 اطلب النسخة الكاملة ---------- */
  buy: () => {
    const msg = 'السلام عليكم، جرّبت نسخة العرض من ELMODEER وعايز أعرف تفاصيل النسخة الكاملة';
    const url = `https://wa.me/${Showcase.WA}?text=${encodeURIComponent(msg)}`;
    try { if (window.egycode && window.egycode.openExternal) return window.egycode.openExternal(url); } catch (_) {}
    try { window.open(url, '_blank'); } catch (_) {}
  },

  /* ---------- 🟧 الشريط ---------- */
  daysLeft: null,
  banner: () => {
    if (!Showcase.active()) return;
    document.getElementById('trialBanner')?.remove(); document.documentElement.style.removeProperty('--top-offset');
    document.getElementById('demoBanner')?.remove();
    let b = document.getElementById('scBanner');
    if (!b) { b = document.createElement('div'); b.id = 'scBanner'; document.body.appendChild(b); }
    document.body.style.paddingTop = '44px';
    const d = Showcase.daysLeft;
    const dTxt = d == null ? '' : `متبقى <b>${d === 1 ? 'يوم واحد' : d === 2 ? 'يومين' : d + ' أيام'}</b> • `;
    b.innerHTML = `<span class="sc-tag">🎬 نسخة عرض</span>
      <span>${dTxt}استخدمت <b>${Showcase.used()} من ${Showcase.MAX_INVOICES}</b> فاتورة</span>
      <span class="sc-sp"></span>
      <span class="sc-note">البيانات اللى قدامك معرض وهمى للتجربة</span>
      <button type="button" class="sc-tour" onclick="Showcase.tour(0)">▶ الجولة</button>
      <button type="button" id="scBuy" class="sc-buy" onclick="Showcase.buy()">📲 اطلب النسخة الكاملة</button>`;
  },

  /* ---------- 🛑 حد الفواتير ---------- */
  limitHit: () => {
    if (!Showcase.active() || Showcase.left() > 0) return false;
    Showcase._modal('🎬 خلصت فواتير نسخة العرض',
      `جرّبت ${Showcase.MAX_INVOICES} فاتورة — ده حد نسخة العرض.<br>النسخة الكاملة من غير حد، وبياناتك الحقيقية بتفضل معاك.`,
      [['📲 اطلب النسخة الكاملة', 'Showcase.buy()', true]]);
    return true;
  },

  /* ---------- 🖨️ علامة الطباعة ---------- */
  watermarkHTML: () => !Showcase.active() ? '' :
    `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:9;">
       <div style="transform:rotate(-30deg);font:900 110px Cairo,sans-serif;color:rgba(251,108,0,.16);border:10px solid rgba(251,108,0,.16);padding:6px 46px;border-radius:30px;white-space:nowrap;">نسخة عرض</div></div>
     <div style="position:fixed;bottom:0;left:0;right:0;background:#2B1406;color:#FDB37A;text-align:center;font:800 13px Cairo,sans-serif;padding:7px;z-index:10;-webkit-print-color-adjust:exact;print-color-adjust:exact;">مطبوع من نسخة العرض — ELMODEER by EGYCODE • ${Showcase.PHONE}</div>`,

  /* ---------- 🧭 الجولة ---------- */
  STEPS: [
    { find: () => Showcase._tile('بيع'), t: 'ابدأ من هنا 👆', d: 'دوس "بيع" واعمل فاتورة لعميل من العملاء التجريبيين — بالباركود أو باسم الصنف.' },
    { find: () => Showcase._tile('تحصيل'), t: 'تحصيل فلوس', d: 'لما عميل يدفع جزء من اللى عليه، سجّله من هنا — والرصيد يتظبط فى كل مكان لوحده.' },
    { find: () => document.querySelector('.nav-item[data-page="crm"]'), t: 'العملاء وكشوف الحساب', d: 'هنا كل عميل وكل مورد. دوس على أى اسم تفتح صفحته وكشف حسابه شكل الدفتر، وتطبعه أو تبعته PDF.' },
    { find: () => Showcase._card('متبقى على العملاء'), t: 'لينا كام وعلينا كام؟', d: 'الكروت دى بتقولك فلوسك فين فى ثانية — ودوسة على أى كارت تفتح أصحاب الرقم.' },
    { find: () => document.getElementById('calcFab'), t: 'آلة حاسبة', d: 'فى أى شاشة: دوس هنا أو اضغط F9 — والناتج تنسخه وتلزقه فى أى خانة.' },
    { find: () => document.getElementById('scBuy'), t: 'عجبك؟', d: 'دوس هنا يفتحلك الواتساب علينا على طول، ونجهّزلك النسخة الكاملة.' }
  ],
  _tile: (txt) => {
    const el = [...document.querySelectorAll('#page-dashboard *')].find(e => e.children.length <= 3 && e.textContent.trim().replace(/^[^؀-ۿ]+/, '') === txt);
    return el ? (el.closest('button,[onclick]') || el) : null;
  },
  _card: (txt) => [...document.querySelectorAll('#page-dashboard *')].filter(e => e.children.length >= 2 && e.children.length <= 4 && e.textContent.includes(txt) && e.textContent.length < 90).pop() || null,
  _clear: () => {
    document.getElementById('scTour')?.remove();
    document.querySelectorAll('.sc-spot').forEach(e => e.classList.remove('sc-spot'));
  },
  tour: (i) => {
    Showcase._clear();
    if (i >= Showcase.STEPS.length) { Showcase.state().toured = true; Showcase._save(); return; }
    if (i < 4 && typeof App !== 'undefined' && !document.querySelector('#page-dashboard:not(.hidden)')) { try { App.renderPage('dashboard'); } catch (_) {} }
    const s = Showcase.STEPS[i];
    const el = s.find();
    if (!el) return Showcase.tour(i + 1);
    try { el.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch (_) {}
    el.classList.add('sc-spot');
    const r = el.getBoundingClientRect();
    const box = document.createElement('div');
    box.id = 'scTour';
    const W = 340, below = r.bottom + 240 < innerHeight;
    const left = Math.min(Math.max(10, r.left + r.width / 2 - W / 2), innerWidth - W - 10);
    box.style.cssText = `left:${left}px;${below ? `top:${r.bottom + 16}px` : `top:${Math.max(56, r.top - 16 - 210)}px`};width:${W}px;`;
    const dots = Showcase.STEPS.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('');
    box.innerHTML = `<div class="sc-arrow ${below ? 'up' : 'dn'}" style="left:${Math.min(Math.max(20, r.left + r.width / 2 - left - 9), W - 38)}px"></div>
      <div class="sc-k">جولة سريعة • ${i + 1} من ${Showcase.STEPS.length}</div>
      <div class="sc-t">${s.t}</div><div class="sc-d">${s.d}</div>
      <div class="sc-row"><button type="button" class="sc-next" onclick="Showcase.tour(${i + 1})">${i + 1 === Showcase.STEPS.length ? 'خلاص — جرّب بنفسك' : 'التالى ←'}</button>
        <button type="button" class="sc-skip" onclick="Showcase.tour(99)">تخطّى الجولة</button><span class="sc-sp"></span><span class="sc-dots">${dots}</span></div>`;
    document.body.appendChild(box);
  },

  _modal: (title, html, btns) => {
    document.getElementById('scModal')?.remove();
    const m = document.createElement('div');
    m.id = 'scModal';
    m.innerHTML = `<div class="sc-mbox"><div class="sc-t">${title}</div><div class="sc-d" style="margin:8px 0 14px;">${html}</div>
      <div class="sc-row">${(btns || []).map(b => `<button type="button" class="${b[2] ? 'sc-next' : 'sc-skip'}" onclick="${b[1]}">${b[0]}</button>`).join('')}
      <button type="button" class="sc-skip" onclick="document.getElementById('scModal').remove()">قفل</button></div></div>`;
    document.body.appendChild(m);
  },

  /* ---------- ⚙️ النافذة المخفية ---------- */
  panelHTML: () => {
    const on = Showcase.active(), locked = !!window.EGY_SHOWCASE;
    return `<div style="font-size:12px;line-height:1.9;">
      ${on ? `<b style="color:#FB6C00;">شغالة</b> — فواتير مستخدمة ${Showcase.used()} من ${Showcase.MAX_INVOICES}${locked ? ' • (نسخة توزيع: الملف showcase-flag.js)' : ''}` : 'مقفولة'}<br>
      نسخة العرض بتمسح البيانات الحالية وتملا معرض وهمى. للتوزيع على العملاء استخدم build-demo.bat.</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        ${!on ? `<button class="btn btn-primary btn-sm" onclick="Showcase.toggle(true)">🎬 جرّب نسخة العرض على الجهاز ده</button>` : ''}
        ${on && !locked ? `<button class="btn btn-secondary btn-sm" onclick="Showcase.toggle(false)">⏹️ اقفل نسخة العرض</button>` : ''}
        ${on ? `<button class="btn btn-secondary btn-sm" onclick="Showcase.reseed()">🔄 رجّع البيانات الوهمية من الأول</button>` : ''}
      </div>`;
  },
  toggle: (on) => {
    if (on) {
      if (!UI.confirm('🎬 تشغيل نسخة العرض على الجهاز ده؟\n\n• هتتاخد نسخة من بياناتك الحقيقية الأول (زى الوضع التجريبى)\n• البرنامج هيفتح على معرض وهمى بحد 30 فاتورة\n• اقفلها من نفس المكان ترجع بياناتك')) return;
      try { Core.flush(); const raw = localStorage.getItem(Demo.MAIN_KEY) || ''; if (raw) localStorage.setItem(Demo.BACKUP_KEY, raw); } catch (_) {}
      Showcase.state().on = true; Showcase.state().toured = false; Showcase._save();
      Showcase.seed();
    } else {
      Showcase.state().on = false; Showcase._save();
      if (Demo.hasBackup()) { Demo._restoreRaw(); }
    }
    setTimeout(() => location.reload(), 300);
  },
  reseed: () => {
    if (!UI.confirm('🔄 ترجّع المعرض الوهمى من الأول؟ أى حاجة اتعملت فى نسخة العرض هتتمسح.')) return;
    Showcase.state().toured = false; Showcase._save();
    Showcase.seed(); setTimeout(() => location.reload(), 300);
  },

  /* ---------- 🚀 التشغيل ---------- */
  _hooks: () => {
    if (Showcase._hooked) return; Showcase._hooked = true;
    if (typeof SalesModule !== 'undefined' && SalesModule.checkout) {
      const orig = SalesModule.checkout;
      SalesModule.checkout = function () { if (Showcase.limitHit()) return; const r = orig.apply(this, arguments); setTimeout(Showcase.banner, 400); return r; };
    }
    if (typeof Demo !== 'undefined' && Demo.banner) {
      const ob = Demo.banner;
      Demo.banner = function () { if (Showcase.active()) return Showcase.banner(); return ob.apply(this, arguments); };
    }
    if (typeof Demo !== 'undefined') {
      const oc = Demo.dashboardCard, oe = Demo.exit;
      if (oc) Demo.dashboardCard = function () { return Showcase.active() ? '' : oc.apply(this, arguments); };
      if (oe) Demo.exit = function () { if (Showcase.active()) return UI.toast('🎬 دى نسخة عرض — البيانات الوهمية هى كل اللى فيها', 'info'); return oe.apply(this, arguments); };
    }
    if (typeof Trial !== 'undefined' && Trial.showBanner) {
      const ot = Trial.showBanner;
      Trial.showBanner = function (d) { if (Showcase.active()) { Showcase.daysLeft = d; return Showcase.banner(); } return ot.apply(this, arguments); };
    }
  },
  boot: () => {
    Showcase._hooks();
    if (!Showcase.active()) return;
    document.documentElement.classList.add('showcase-on');
    if (!Showcase.seeded()) { Showcase.seed(); setTimeout(() => location.reload(), 200); return; }
    Showcase.banner();
    const shell = document.getElementById('appShell');
    const go = () => {
      if (!shell || shell.classList.contains('hidden')) return;
      Showcase.banner();
      if (!Showcase.state().toured) setTimeout(() => Showcase.tour(0), 900);
      obs && obs.disconnect();
    };
    const obs = (shell && typeof MutationObserver !== 'undefined') ? new MutationObserver(go) : null;
    if (obs) obs.observe(shell, { attributes: true, attributeFilter: ['class'] });
    go();
  }
};
if (typeof window !== 'undefined') {
  const go = () => setTimeout(() => { try { Showcase.boot(); } catch (e) { console.warn('[Showcase]', e); } }, 0);
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
}
