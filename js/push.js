/* push.js — الإشعارات على شاشة القفل (Web Push = إشعار بيوصل والتطبيق مقفول) */
'use strict';
const Push = {
  supported: () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window,
  isIOS: () => /iPhone|iPad|iPod/.test(navigator.userAgent),
  standalone: () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  state: async () => {
    if (!Push.supported()) return Push.isIOS() && !Push.standalone() ? 'ios-install' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      return sub ? 'on' : 'off';
    } catch (_) { return 'off'; }
  },
  cardHTML: () => '<div class="card" id="pushCard"><div class="muted">⏳</div></div>',
  refreshCard: async () => {
    const el = document.getElementById('pushCard'); if (!el) return;
    const st = await Push.state();
    el.className = 'card' + (st === 'on' ? ' okbox' : '');
    el.innerHTML = {
      on: '<b>🔔 الإشعارات شغالة على الجهاز ده</b><div class="muted">بتوصلك حتى والتطبيق مقفول.</div><button class="btn btn-gray btn-sm" style="margin-top:8px" onclick="Push.test(this)">جرّب إشعار</button>',
      off: '<b>🔔 الإشعارات على شاشة القفل مقفولة</b><div class="muted">فعّلها عشان الأحداث توصلك والتطبيق مقفول.</div><button class="btn btn-or w100" style="margin-top:8px" onclick="Push.enable(this)">🔔 فعّل الإشعارات على الجهاز ده</button>',
      denied: '<b>🔕 الإشعارات ممنوعة للتطبيق ده</b><div class="muted">افتح إعدادات المتصفح ← الإشعارات ← اسمح لـ «المدير موبايل».</div>',
      'ios-install': '<b>📱 على الآيفون:</b><div class="muted" style="line-height:1.9">دوس زرار المشاركة (المربع والسهم) ← «إضافة إلى الشاشة الرئيسية» ← افتح التطبيق من الأيقونة ← وارجع هنا فعّل الإشعارات.</div>',
      unsupported: '<b>🔕 المتصفح ده مابيدعمش إشعارات شاشة القفل</b><div class="muted">جرّب Chrome على أندرويد.</div>'
    }[st];
  },
  _key: async () => {
    let k = null;
    try { k = await Api.rpc('cloud_vapid_public', {}); } catch (_) {}
    if (!k) {
      const r = await fetch(Api.cfg().url.replace(/\/$/, '') + '/functions/v1/push', { method: 'GET' });
      k = (await r.json()).publicKey;
    }
    return k;
  },
  _u8: (b64) => { const p = '='.repeat((4 - b64.length % 4) % 4); const s = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...s].map(c => c.charCodeAt(0))); },
  enable: async (b) => {
    if (b) b.disabled = true;
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { View.toast('ماوافقتش على الإشعارات', true); return Push.refreshCard(); }
      const reg = await navigator.serviceWorker.ready;
      const key = await Push._key();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Push._u8(key) });
      await Api.call('cloud_push_sub', { p_sub: sub.toJSON() });
      View.toast('✅ الإشعارات اشتغلت');
    } catch (e) { View.toast('مقدرناش نفعّل الإشعارات: ' + (e.code ? Api.msg(e.code) : e.message), true); }
    if (b) b.disabled = false;
    Push.refreshCard();
  },
  test: async (b) => {
    b.disabled = true;
    try { const reg = await navigator.serviceWorker.ready; await reg.showNotification('المدير موبايل', { body: '✅ الإشعارات شغالة — كده هيوصلك أى حدث تختاره', icon: 'icons/icon-192.png', badge: 'icons/badge.png', lang: 'ar', dir: 'rtl' }); }
    catch (e) { View.toast(e.message, true); }
    b.disabled = false;
  },
  /* خروج ← نشيل الاشتراك */
  off: async () => {
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { try { await Api.call('cloud_push_unsub', { p_endpoint: sub.endpoint }); } catch (_) {} await sub.unsubscribe(); } } catch (_) {}
  }
};
window.Push = Push;
