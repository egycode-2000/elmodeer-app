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
      'ios-install': '<b>📱 على الآيفون:</b>' + Push.iosStepsHTML(),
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
  /* ============================================================
     🔔 V20.2.1: تفعيل الإشعارات (السيرفر كان مفيهوش ولا جهاز مشترك)
     • resync: كل فتحة ← لو الإذن موجود نسجّل الاشتراك تانى (لو المتصفح غيّره أو اتمسح من السيرفر)
     • askAfterUnlock: بعد ما المدير يفتح ← سؤال «تفعّل الإشعارات؟» (مرة كل 3 أيام لو قال بعدين)
     • bannerHTML: شريط فى الرئيسية طول ما الإشعارات مش شغالة
     ============================================================ */
  iosOld: () => Push.isIOS() && Push.standalone() && !Push.supported(),
  iosStepsHTML: () => `<ol class="muted" style="line-height:2;padding-inline-start:20px;margin:6px 0 0">
      <li>افتح الرابط من <b>Safari</b> (مش Chrome) — والآيفون لازم يكون iOS 16.4 أو أحدث.</li>
      <li>دوس زرار <b>المشاركة</b> (المربع اللى طالع منه سهم) تحت فى نص الشاشة.</li>
      <li>انزل واختار <b>«إضافة إلى الشاشة الرئيسية»</b> ← «إضافة».</li>
      <li>اقفل Safari وافتح <b>«المدير موبايل»</b> من الأيقونة الجديدة.</li>
      <li>ادخل برقمك ← هيسألك «تفعّل الإشعارات؟» ← دوس <b>فعّل</b> ← <b>السماح</b>.</li>
    </ol>`,
  resync: async () => {
    try {
      if (!Push.supported() || Notification.permission !== 'granted') return false;
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Push._u8(await Push._key()) });
      await Api.call('cloud_push_sub', { p_sub: sub.toJSON() });
      return true;
    } catch (e) { console.warn('[push] resync', e); return false; }
  },
  _ASK: 'elm_push_ask_at',
  askAfterUnlock: async () => {
    await Push.resync();
    if (typeof Me === 'undefined' || !Me.admin()) return;   // الإشعارات لموبايل المدير بس
    const st = await Push.state();
    if (st === 'on' || st === 'unsupported' || st === 'denied') return;
    const last = +localStorage.getItem(Push._ASK) || 0;
    if (Date.now() - last < 3 * 864e5) return;
    localStorage.setItem(Push._ASK, String(Date.now()));
    if (st === 'ios-install') return Push.iosSheet();
    View.sheet(`<div style="text-align:center;font-size:40px">🔔</div>
      <div style="font-weight:900;font-size:17px;text-align:center;margin:4px 0 6px">تفعّل الإشعارات على الموبايل ده؟</div>
      <div class="muted" style="text-align:center;line-height:1.9;margin-bottom:12px">عشان يوصلك أى بيع أو مرتجع أو حركة فلوس وإنت برا المعرض — حتى والتطبيق مقفول.</div>
      <button class="btn btn-or w100" style="font-size:16px;padding:13px" onclick="View.closeSheet();Push.enable()">🔔 فعّل الإشعارات</button>
      <button class="btn btn-gray w100" style="margin-top:8px" onclick="View.closeSheet()">بعدين</button>`);
  },
  iosSheet: () => View.sheet(`<div style="font-weight:900;font-size:17px;margin-bottom:4px">📱 الإشعارات على الآيفون</div>
      <div class="muted">الآيفون بيبعت إشعارات للتطبيق بس لو اتضاف للشاشة الرئيسية:</div>${Push.iosStepsHTML()}
      <button class="btn btn-gray w100" style="margin-top:10px" onclick="View.closeSheet()">تمام</button>`),
  bannerHTML: () => '<div id="pushBanner"></div>',
  refreshBanner: async () => {
    const el = document.getElementById('pushBanner'); if (!el) return;
    if (typeof Me === 'undefined' || !Me.admin()) { el.innerHTML = ''; return; }
    const st = await Push.state();
    const msg = {
      off: ['🔕 الإشعارات مقفولة على الموبايل ده — مش هيوصلك أى حدث وإنت برا.', '<button class="btn btn-or btn-sm" onclick="Push.enable(this).then(Push.refreshBanner)">🔔 فعّل</button>'],
      'ios-install': ['📱 عشان الإشعارات توصل على الآيفون لازم تضيف التطبيق للشاشة الرئيسية.', '<button class="btn btn-or btn-sm" onclick="Push.iosSheet()">إزاى؟</button>'],
      denied: ['🔕 الإشعارات ممنوعة — افتح إعدادات المتصفح ← الإشعارات ← اسمح لـ «المدير موبايل».', '']
    }[st];
    if (Push.iosOld()) { el.innerHTML = '<div class="note">📱 نسخة الآيفون دى قديمة على الإشعارات — حدّث iOS لـ 16.4 أو أحدث.</div>'; return; }
    el.innerHTML = msg ? `<div class="note" style="display:flex;align-items:center;gap:8px;margin:0 0 12px"><span style="flex:1">${msg[0]}</span>${msg[1]}</div>` : '';
  },
  /* خروج ← نشيل الاشتراك */
  off: async () => {
    try { const reg = await navigator.serviceWorker.ready; const sub = await reg.pushManager.getSubscription(); if (sub) { try { await Api.call('cloud_push_unsub', { p_endpoint: sub.endpoint }); } catch (_) {} await sub.unsubscribe(); } } catch (_) {}
  }
};
window.Push = Push;
