/* sw.js — يخلّى التطبيق يفتح من غير نت + يستقبل الإشعارات والتطبيق مقفول */
'use strict';
const VERSION = 'mdr-20.6.0-ceed2e3';
importScripts('engine/cloud-catalog.js');   // نفس أسماء الأحداث وأيقوناتها اللى فى البرنامج

const FILES = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/badge.png',
  'engine/cloud-config.js', 'engine/ui-utils.js', 'engine/storage.js', 'engine/pay-methods.js', 'engine/units.js', 'engine/explain.js',
  'engine/due-tracker.js', 'engine/suppliers-ledger.js', 'engine/idx.js', 'engine/contact-ledger.js', 'engine/balances.js',
  'engine/bundles.js', 'engine/invoice-book.js', 'engine/cash-ledger.js', 'engine/deposits.js', 'engine/profit-ledger.js', 'engine/tx-book.js', 'engine/stock-adjust.js', 'engine/cloud-catalog.js', 'engine/cloud-docs.js',
  'js/fmt.js', 'js/api.js', 'js/data.js', 'js/full.js', 'js/ui.js', 'js/push.js', 'js/app.js',
  'js/screens/login.js', 'js/bio.js', 'js/screens/lock.js', 'js/screens/sale.js', 'js/screens/home.js', 'js/screens/notifications.js', 'js/screens/invoice.js', 'js/screens/lists.js', 'js/screens/txlog.js',
  'js/screens/devices.js', 'js/screens/prefs.js', 'js/screens/rules.js', 'js/screens/more.js', 'js/update.js'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));   // 🔄 من السيرفر نفسه مش من كاش المتصفح
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
/* ملفات التطبيق: من الكاش الأول (سريع ومن غير نت) • السيرفر: دايماً من النت */
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // 🔄 V20.4.1: الملف اللى مش فى الكاش (زى full/) بيتجاب جديد من السيرفر — مش نسخة قديمة من كاش المتصفح
  const net = e.request.mode === 'navigate' ? e.request : new Request(e.request, { cache: 'no-cache' });
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => hit || fetch(net).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match('index.html'))));
});

/* 🔔 إشعار جاى من السيرفر: {id, key, actor, body, ref} */
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { body: e.data ? e.data.text() : '' }; }
  const c = CloudCatalog.get(d.key || 'other');
  const title = `${c.icon} ${c.label}`;
  const body = (d.actor ? d.actor + ' ' : '') + (d.body || '');
  const url = d.ref && d.ref.c === 'invoices' ? `./#/inv/${d.ref.i}` : './#/notif';
  e.waitUntil(self.registration.showNotification(title, {
    body, icon: 'icons/icon-192.png', badge: 'icons/badge.png', lang: 'ar', dir: 'rtl',
    tag: 'ev-' + (d.id || Date.now()), data: { url }, renotify: false,
    requireInteraction: ['device-offline', 'seq-gap', 'shift-diff', 'cash-diff'].includes(d.key)
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './#/notif';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const w of list) { if ('focus' in w) { w.navigate(url).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(url);
  }));
});
