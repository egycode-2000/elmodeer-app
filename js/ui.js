/* ui.js — الهيكل (قائمة تحت للموبايل • قائمة جنب للتابلت) + توست + نافذة من تحت */
'use strict';
const View = {
  TABS: [
    { r: 'home', icon: '🏠', label: 'الرئيسية' },
    { r: 'notif', icon: '🔔', label: 'الإشعارات', badge: true },
    { r: 'tx', icon: '📒', label: 'الحركات' },   // 📒 V20.3: سجل الحركات (كان «الفواتير» — البيع تبويب جواه)
    { r: 'customers', icon: '👥', label: 'العملاء' },
    { r: 'more', icon: '☰', label: 'المزيد' }
  ],
  /* على التابلت: الإعدادات فى القائمة الجانبية على طول */
  SIDE_EXTRA: [
    { r: 'devices', icon: '🖥️', label: 'الأجهزة' },
    { r: 'prefs', icon: '⚙️', label: 'الإشعارات اللى تجيلى' },
    { r: 'rules', icon: '🛡️', label: 'لو النت فصل' }
  ],
  wide: () => window.matchMedia('(min-width: 1000px)').matches,
  unread: () => {
    const seen = parseInt(localStorage.getItem('mdr_seen_ev') || '0', 10);
    return Data.events.filter(e => e.id > seen).length;
  },
  markSeen: () => { if (Data.events[0]) localStorage.setItem('mdr_seen_ev', String(Data.events[0].id)); },

  /* بيرسم الصفحة كلها: القائمة + المحتوى */
  shell: (route, html) => {
    const n = View.unread();
    const tabRoot = (r) => (r === 'inv' || r === 'invoices' ? 'tx' : r === 'cust' ? 'customers' : ['devices', 'prefs', 'rules'].includes(r) && !View.isTabletSide() ? 'more' : r);
    const on = tabRoot(route);
    const adm = Me.admin();
    const tabs = View.TABS.filter(t => adm || t.r !== 'notif'), extra = adm ? View.SIDE_EXTRA : [];
    const link = (t, side) => `<a href="#/${t.r}" class="${on === t.r || (side && route === t.r) ? 'on' : ''}"><b>${t.icon}</b>${side ? ' ' : ''}${t.label}${t.badge && n ? `<span class="badge">${n > 99 ? '99+' : n}</span>` : ''}</a>`;
    const acc = (Api.session() || {}).account || {};
    document.getElementById('root').innerHTML = `
      <div class="shell">
        <nav class="side"><div class="brand">📊 المدير موبايل<div class="muted" style="font-weight:700">${F.esc(acc.name || '')}</div></div>
          ${Me.label() ? `<div class="me-pill" onclick="App.lock()">👤 ${F.esc(Me.label())} • 🔒</div>` : ''}
          ${tabs.filter(t => t.r !== 'more').concat(extra).map(t => link(t, true)).join('')}
          <a href="#/more" class="${route === 'more' ? 'on' : ''}"><b>☰</b> المزيد</a>
        </nav>
        <main class="main" id="main">${html}</main>
      </div>
      <nav class="nav">${tabs.map(t => link(t, false)).join('')}</nav>`;
  },
  isTabletSide: () => window.matchMedia('(min-width: 760px)').matches,

  top: (title, sub, opts) => `<div class="top">${opts && opts.back ? `<button class="back" onclick="history.back()">→ رجوع</button>` : ''}${opts && opts.pill ? `<span class="pill">${opts.pill}</span>` : ''}<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`,

  toast: (msg, err) => {
    document.querySelector('.toast')?.remove();
    const t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 3200);
  },
  sheet: (html) => {
    View.closeSheet();
    const bg = document.createElement('div');
    bg.className = 'sheet-bg'; bg.id = 'sheet';
    bg.innerHTML = `<div class="sheet">${html}</div>`;
    bg.addEventListener('click', (e) => { if (e.target === bg) View.closeSheet(); });
    document.body.appendChild(bg);
  },
  closeSheet: () => document.getElementById('sheet')?.remove(),
  tog: (on, onclick) => `<button class="tog ${on ? 'on' : ''}" role="switch" aria-checked="${on ? 'true' : 'false'}" onclick="${onclick}"></button>`,

  /* سطر حدث (الرئيسية والإشعارات) */
  eventRow: (e, opts) => {
    const c = CloudCatalog.get(e.key);
    const bg = { sales: '#ecfdf5', money: '#eff6ff', staff: '#fffbeb', stock: '#fff7ed', devices: '#f1f5f9', other: '#f8fafc' }[c.cat] || '#f8fafc';
    const ref = e.ref && e.ref.c === 'invoices' ? `#/inv/${e.ref.i}` : '';
    const amt = e.amount != null && c.unit !== '%' && ['invoice-new', 'return', 'expense', 'collect', 'wastage', 'purchase'].includes(e.key)
      ? `<div class="amt ${e.key === 'return' || e.key === 'expense' ? 'red' : ''}">${F.n(e.amount)}</div>` : '';
    const open = opts && opts.onclick ? opts.onclick : (ref ? `location.hash='${ref}'` : '');
    // الاسم بيظهر مرة واحدة بس (من غير «أحمد أحمد فتح» أو «… باسم أحمد»)
    let body = String(e.body || '');
    if (e.actor) { const a = String(e.actor); if (body.startsWith(a + ' ')) body = body.slice(a.length + 1); if (body.endsWith(' باسم ' + a)) body = body.slice(0, -(' باسم ' + a).length); }
    return `<div class="row ${open ? 'tap' : ''}" ${open ? `onclick="${open}"` : ''}>
      <div class="ic" style="background:${bg}">${c.icon}</div>
      <div class="t">${e.actor ? `<b>${F.esc(e.actor)}</b> ` : ''}${F.esc(body)}<small>${F.when(e.at)}${ref && opts && opts.more ? ' • تفاصيل ←' : ''}</small></div>${amt}</div>`;
  }
};
window.View = View;
