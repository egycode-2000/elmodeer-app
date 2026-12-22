/* ============================================================
   🔔 tablet/notif.js — الإشعارات تحت (طلب أحمد 19 ديسمبر)
   ============================================================
   • شريط رفيع تحت، نص شفاف: آخر إشعار + عدد الجديد ← دوسة بتفتحه
   • اللوحة: من تحت لفوق، حوالى تلت الشاشة، نص شفافة (الشاشة باينة وراها)
     + فلتر (الكل • مبيعات • فلوس • الموظفين • المخزن)
   • الإشعار الجديد بيطلع فوق الشريط 3 ثوانى ويختفى لوحده
   نفس الإشعارات اللى بتوصل الموبايل (Data.events من السيرفر).
   ============================================================ */
'use strict';
(function () {
  if (!window.__TABLET) return;
  const SEEN_KEY = 'mdr_tb_seen_ev';
  const CATS = [['all', 'الكل'], ['sales', '🧾 مبيعات'], ['money', '💰 فلوس'], ['staff', '👤 الموظفين'], ['stock', '📦 المخزن']];

  const TabletNotif = {
    open: false, cat: 'all', lastTop: 0,
    seen: () => parseInt(localStorage.getItem(SEEN_KEY) || '0', 10) || 0,
    unseen: () => { const s = TabletNotif.seen(); return (Data.events || []).filter(e => e.id > s).length; },

    row: (e) => {
      const c = CloudCatalog.get(e.key);
      const bg = { sales: '#ecfdf5', money: '#eff6ff', staff: '#fffbeb', stock: '#fff7ed', devices: '#f1f5f9', other: '#f8fafc' }[c.cat] || '#f8fafc';
      const amt = e.amount != null && c.unit !== '%' && ['invoice-new', 'return', 'expense', 'collect', 'wastage', 'purchase'].includes(e.key)
        ? `<div class="tbn-amt ${e.key === 'return' || e.key === 'expense' ? 'red' : ''}">${F.n(e.amount)}</div>` : '';
      const body = TabletNotif.bodyOf(e);
      const inv = e.ref && e.ref.c === 'invoices' ? parseInt(e.ref.i, 10) : 0;
      return `<div class="tbn-row ${inv ? 'tap' : ''}" ${inv ? `onclick="TabletNotif.openInv(${inv})"` : ''}>
        <div class="tbn-ic" style="background:${bg}">${c.icon}</div>
        <div class="tbn-t">${e.actor ? `<b>${F.esc(e.actor)}</b> ` : ''}${F.esc(body)}<small>${F.when(e.at)}${inv ? ' • افتح الفاتورة ←' : ''}</small></div>${amt}</div>`;
    },
    /* الاسم بيظهر مرة واحدة بس (زى الموبايل) */
    bodyOf: (e) => {
      let body = String(e.body || '');
      if (e.actor) { const a = String(e.actor); if (body.startsWith(a + ' ')) body = body.slice(a.length + 1); if (body.endsWith(' باسم ' + a)) body = body.slice(0, -(' باسم ' + a).length); }
      return body;
    },
    openInv: (id) => { try { SalesModule.showInvoicePreview(id); } catch (_) {} },

    mount: () => {
      if (document.getElementById('tbStrip')) return;
      const s = document.createElement('div'); s.id = 'tbStrip'; s.onclick = () => TabletNotif.toggle(true);
      const sh = document.createElement('div'); sh.id = 'tbNotifs';
      document.body.appendChild(s); document.body.appendChild(sh);
      TabletNotif.lastTop = (Data.events[0] || {}).id || 0;
      TabletNotif.fit();
      window.addEventListener('resize', TabletNotif.fit);
      TabletNotif.update();
    },
    /* الشريط مايغطيش القائمة اللى على الجنب */
    fit: () => {
      const sb = document.querySelector('aside.sidebar');
      const r = sb ? sb.getBoundingClientRect() : null;
      const w = r && r.width && r.width < window.innerWidth * 0.5 && Math.abs(r.right - window.innerWidth) < 4 ? r.width : 0;
      document.body.style.setProperty('--tb-side', w + 'px');
    },
    update: () => {
      const s = document.getElementById('tbStrip'); if (!s) return;
      const ev = Data.events || [];
      const top = ev[0];
      const n = TabletNotif.unseen();
      // 🆕 إشعار جديد من آخر مرة ← يطلع 3 ثوانى
      if (top && top.id > TabletNotif.lastTop) {
        if (TabletNotif.lastTop && !TabletNotif.open) TabletNotif.pop(top);
        TabletNotif.lastTop = top.id;
      }
      const last = top ? `${CloudCatalog.get(top.key).icon} ${top.actor ? '<b>' + F.esc(top.actor) + '</b> ' : ''}${F.esc(TabletNotif.bodyOf(top))} • ${F.when(top.at)}` : 'لسه مفيش إشعارات';
      s.innerHTML = `<span class="tbs-bell">🔔${n ? `<i>${n > 99 ? '99+' : n}</i>` : ''}</span><span class="tbs-last">${last}</span><span class="tbs-up">▲ كل الإشعارات</span>`;
      s.style.display = Me.admin() ? '' : 'none';   // الإشعارات للمدير بس (زى الموبايل)
      if (TabletNotif.open) TabletNotif.paintSheet();
    },
    pop: (e) => {
      const old = document.getElementById('tbPop'); if (old) old.remove();
      const d = document.createElement('div'); d.id = 'tbPop';
      d.innerHTML = `<div class="tbp-h">🔔 إشعار جديد</div>${TabletNotif.row(e)}`;
      d.onclick = () => { d.remove(); TabletNotif.toggle(true); };
      document.body.appendChild(d);
      setTimeout(() => { d.classList.add('out'); setTimeout(() => d.remove(), 350); }, 3000);
    },
    toggle: (on) => {
      TabletNotif.open = on == null ? !TabletNotif.open : !!on;
      const sh = document.getElementById('tbNotifs'), s = document.getElementById('tbStrip');
      if (!sh) return;
      sh.classList.toggle('on', TabletNotif.open);
      document.body.classList.toggle('tb-notif-open', TabletNotif.open);
      if (s) s.classList.toggle('hide', TabletNotif.open);
      if (TabletNotif.open) {
        TabletNotif.paintSheet();
        const top = (Data.events[0] || {}).id || 0;
        if (top) localStorage.setItem(SEEN_KEY, String(top));
      }
      TabletNotif.update();
    },
    setCat: (c) => { TabletNotif.cat = c; TabletNotif.paintSheet(); },
    paintSheet: () => {
      const sh = document.getElementById('tbNotifs'); if (!sh) return;
      const all = Data.events || [];
      const list = TabletNotif.cat === 'all' ? all : all.filter(e => CloudCatalog.get(e.key).cat === TabletNotif.cat);
      const half = Math.ceil(Math.min(list.length, 40) / 2);
      const cols = list.length ? `<div class="tbn-col">${list.slice(0, half).map(TabletNotif.row).join('')}</div><div class="tbn-col">${list.slice(half, 40).map(TabletNotif.row).join('')}</div>` : '<div class="tbn-empty">مفيش إشعارات هنا</div>';
      sh.innerHTML = `<div class="tbn-grab" onclick="TabletNotif.toggle(false)"></div>
        <div class="tbn-hd"><b>🔔 الإشعارات</b>
          <span class="tbn-chips">${CATS.map(([k, l]) => `<button class="${TabletNotif.cat === k ? 'on' : ''}" onclick="TabletNotif.setCat('${k}')">${l}</button>`).join('')}</span>
          <button class="tbn-close" onclick="TabletNotif.toggle(false)">▼ صغّر</button></div>
        <div class="tbn-cols">${cols}</div>`;
      // سحبة لتحت بتصغّرها
      let y0 = null;
      sh.ontouchstart = (e) => { y0 = e.touches[0].clientY; };
      sh.ontouchend = (e) => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60 && sh.querySelector('.tbn-cols').scrollTop <= 0) TabletNotif.toggle(false); y0 = null; };
    }
  };
  window.TabletNotif = TabletNotif;
})();
