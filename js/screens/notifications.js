/* ② الإشعارات — تابات حسب المجموعة، وعلى التابلت بالعرض التفاصيل بتفتح جنبها */
'use strict';
const NotifScreen = {
  cat: '',
  sel: null,
  TABS: [['', 'الكل'], ['sales', '🧾 المبيعات'], ['money', '💰 فلوس'], ['staff', '👤 الموظفين'], ['stock', '📦 المخزن'], ['devices', '🖥️ الأجهزة']],
  render: () => {
    View.markSeen();
    const list = Data.events.filter(e => !NotifScreen.cat || e.cat === NotifScreen.cat);
    const today = list.filter(e => F.dayKey(e.at) === F.dayKey(new Date())).length;
    const wide = View.wide();
    const rows = list.map(e => View.eventRow(e, { more: true, onclick: wide && e.ref && e.ref.c === 'invoices' ? `NotifScreen.pick('${F.esc(e.ref.i)}')` : '' })).join('');
    View.shell('notif', `
      <div class="split">
        <div class="pane-list">
          ${View.top('🔔 الإشعارات', `النهارده • ${today} ${today === 1 ? 'حدث' : 'أحداث'}`)}
          <div class="chips">${NotifScreen.TABS.map(([k, l]) => `<button class="chip ${NotifScreen.cat === k ? 'on' : ''}" onclick="NotifScreen.cat='${k}';NotifScreen.render()">${l}</button>`).join('')}</div>
          <div class="card">${rows || '<div class="empty">مفيش إشعارات هنا</div>'}
            ${Data.events.length >= 100 ? '<button class="btn btn-gray w100" style="margin-top:8px" onclick="NotifScreen.more(this)">أقدم ↓</button>' : ''}</div>
          <div class="muted" style="text-align:center;margin:6px 0 12px"><a href="#/prefs">⚙️ اختار الإشعارات اللى تجيلك</a></div>
        </div>
        <div class="pane-detail" id="pane">${NotifScreen.sel ? InvoiceScreen.body(NotifScreen.sel) : '<div class="empty" style="padding-top:30vh">اختار إشعار عشان تشوف تفاصيله هنا</div>'}</div>
      </div>`);
  },
  pick: (id) => { NotifScreen.sel = id; const p = document.getElementById('pane'); if (p) p.innerHTML = InvoiceScreen.body(id); },
  more: async (b) => { b.disabled = true; try { const n = await Data.moreEvents(); if (!n) b.remove(); NotifScreen.render(); } catch (e) { View.toast(Api.msg(e.code), true); b.disabled = false; } }
};
window.NotifScreen = NotifScreen;
