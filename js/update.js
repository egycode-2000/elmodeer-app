/* ============================================================
   🔄 update.js — «فيه تحديث» جوه التطبيق (V20.4.1)
   ============================================================
   شغّال فى الشكل البسيط وفى الشاشة الكاملة (full/):
     1) التطبيق بيسأل عن نسخة جديدة: أول ما يفتح • لما يرجع قدامك • وكل 30 دقيقة وهو مفتوح
     2) لو فيه ← شريط «⬇️ فيه تحديث بينزل…»
     3) لما يخلص ← «✅ التحديث جاهز — اقفل التطبيق وافتحه» + زرار «🔄 افتح الجديد»
   عمره ما بيقفل أو يعيد التحميل لوحده (ممكن تكون بتكتب فاتورة) — بضغطة منك بس.
   ============================================================ */
'use strict';
(function () {
  if (!('serviceWorker' in navigator)) return;
  const EVERY = 30 * 60 * 1000;
  let shown = '';

  const bar = (state) => {
    if (shown === state) return;
    shown = state;
    let el = document.getElementById('mdrUpd');
    if (!el) {
      el = document.createElement('div');
      el.id = 'mdrUpd';
      el.setAttribute('role', 'status');
      el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + ' +
        (document.getElementById('tbBar') ? '50px' : '10px') + ');z-index:100002;width:max-content;max-width:calc(100vw - 20px);box-sizing:border-box;' +
        'display:flex;align-items:center;gap:10px;padding:8px 12px;border-radius:14px;font:800 13px Cairo,sans-serif;direction:rtl;' +
        'box-shadow:0 8px 24px #0f172a40;color:#fff;';
      document.body.appendChild(el);
    }
    if (state === 'down') {
      el.style.background = '#1e40af';
      el.innerHTML = '<span>⬇️ فيه تحديث جديد بينزل… كمّل شغلك عادى</span>';
    } else {
      el.style.background = '#15803d';
      el.innerHTML = '<span style="flex:1;min-width:0">✅ التحديث جاهز — اقفل التطبيق وافتحه تانى</span>' +
        '<button type="button" style="font:inherit;border:none;border-radius:10px;padding:5px 12px;background:#fff;color:#15803d;cursor:pointer;white-space:nowrap">🔄 افتح الجديد</button>' +
        '<button type="button" aria-label="بعدين" style="font:inherit;border:none;background:none;color:#fff;cursor:pointer;padding:0 4px">✕</button>';
      const [go, later] = el.querySelectorAll('button');
      go.onclick = () => {
        // شاشة البيع فيها أصناف (الشاشة الكاملة) أو فاتورة الموبايل لسه مااتبعتتش
        const draft = (typeof SalesModule !== 'undefined' && Array.isArray(SalesModule.cart) && SalesModule.cart.length) ||
          (typeof SaleScreen !== 'undefined' && SaleScreen.d && Array.isArray(SaleScreen.d.lines) && SaleScreen.d.lines.length);
        if (draft && !window.confirm('فيه فاتورة لسه بتكتبها — لو فتحت الجديد دلوقتى هتضيع. تفتح الجديد؟')) return;
        location.reload();
      };
      later.onclick = () => { el.remove(); };
    }
  };

  window.MdrUpdate = { show: bar };      // للاختبار والصور

  const watch = (sw) => {
    if (!sw) return;
    if (navigator.serviceWorker.controller) bar('down');     // أول تسطيب للتطبيق مش «تحديث»
    sw.addEventListener('statechange', () => {
      if (sw.state === 'activated' && navigator.serviceWorker.controller) bar('ready');
    });
  };

  navigator.serviceWorker.getRegistration().then((reg) => {
    if (!reg) return;
    if (reg.installing) watch(reg.installing);
    else if (reg.waiting) bar('ready');
    reg.addEventListener('updatefound', () => watch(reg.installing));
    const check = () => { reg.update().catch(() => {}); };
    setInterval(check, EVERY);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  }).catch(() => {});

  // النسخة الجديدة استلمت ← الصفحة المفتوحة لسه قديمة
  let had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) bar('ready'); had = true; });
})();
