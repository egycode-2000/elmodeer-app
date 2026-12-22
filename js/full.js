/* 🖥️ V20.4 — «الشاشة الكاملة» (شاشات الويندوز نفسها) على التابلت
   • تلقائى: التابلت بيفتح عليها • الموبايل بيفتح البسيط
   • من «☰ المزيد» تختار: تلقائى • دايماً • لأ (لكل جهاز)
   • «📱 البسيط» من جوه الشاشة الكاملة ← يفضل بسيط لحد ما تقفل التطبيق */
'use strict';
const FullScreen = {
  KEY: 'mdr_full_pref',
  pref: () => { try { return localStorage.getItem(FullScreen.KEY) || 'auto'; } catch (_) { return 'auto'; } },
  setPref: (v) => { localStorage.setItem(FullScreen.KEY, v); if (window.MoreScreen && App.current === 'more') MoreScreen.render(); },
  want: () => {
    try { if (sessionStorage.getItem('mdr_stay_simple')) return false; } catch (_) {}
    const p = FullScreen.pref();
    if (p === 'never') return false;
    if (p === 'always') return true;
    return Api.kind() === 'tablet';
  },
  go: () => { try { sessionStorage.removeItem('mdr_stay_simple'); } catch (_) {} location.href = 'full/index.html'; },
  /* بعد ما الشخص يفتح باسمه */
  maybe: () => { if (Me.get() && FullScreen.want()) { location.href = 'full/index.html'; return true; } return false; }
};
window.FullScreen = FullScreen;
