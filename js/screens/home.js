/* ① الرئيسية — أرقام النهارده (من CloudDocs.today = نفس دوال البرنامج) + آخر اللى حصل */
'use strict';
const HomeScreen = {
  render: () => {
    const acc = (Api.session() || {}).account || {};
    const pc = Data.mainPC();
    let st;
    if (!Data.online) st = `📶 مفيش نت على الموبايل — بنعرض آخر بيانات (${F.ago(Data.loadedAt)})`;
    else if (!pc) st = '⚪ لسه مفيش كمبيوتر متربط';
    else if (pc.status === 'paused') st = `⏸️ «${F.esc(pc.name)}» موقوف مؤقتاً`;
    else if (Data.pcOnline(pc)) st = `🟢 البرنامج متصل — آخر تحديث ${F.ago(pc.last_seen)}`;
    else st = `🟠 البرنامج فاصل ${F.ago(pc.last_seen)}`;

    let T = null, err = '';
    try { T = CloudDocs.today(); } catch (e) { err = e.message; }
    const others = T && T.others.length ? T.others.slice(0, 2).map(m => `<div>+ ${F.esc(m.name)} ${F.money(m.bal)}</div>`).join('') + (T.others.length > 2 ? `<div>+ ${T.others.length - 2} طرق دفع تانية</div>` : '') : '';
    // 👤 V20.1: كل كارت حسب صلاحية اللى فاتح (نفس صلاحيات الكمبيوتر)
    const kpis = T ? `
      <div class="kpis">
        ${Me.can('viewSalesTotal') ? `<div class="k"><div class="l">صافى مبيعات النهارده</div><div class="v">${F.n(T.netSales != null ? T.netSales : T.sales)}</div><div class="s">${T.invoices} فاتورة${T.returnsTotal ? ` • مبيعات ${F.n(T.sales)} − مرتجع ${F.n(T.returnsTotal)}` : ''}</div></div>` : `<div class="k"><div class="l">فواتير النهارده</div><div class="v">${T.invoices}</div><div class="s gray">&nbsp;</div></div>`}
        ${Me.can('showProfits') ? `<div class="k"><div class="l">صافى الربح النهارده</div><div class="v">${F.money(T.profit)}</div><div class="s">من سلّم الربح</div></div>` : ''}
        ${Me.can('manageExpenses') ? `<div class="k"><div class="l">الخزنة (كاش)</div><div class="v">${F.money(T.cash)}</div><div class="s gray">${others || '&nbsp;'}</div></div>` : ''}
        <div class="k"><div class="l">متبقى على العملاء</div><div class="v">${F.n(T.onCustomers)}</div><div class="s ${T.late ? 'red' : 'gray'}">${T.late ? T.late + ' متأخرين' : 'مفيش متأخرين'}</div></div>
      </div>` : `<div class="card">${Data.docs.size ? '⚠️ ' + F.esc(err) : '⏳ بنزّل بيانات المعرض…'}</div>`;

    const ev = Data.events.slice(0, 5);
    const low = T ? T.lowStock : [];
    const fp = Data.fpCheck;
    const check = fp && fp.sure && !fp.ok ? `<div class="note warn">⚠️ فى رقم مختلف عن البرنامج (${fp.diff.length}) — لو فضل كده ابعت صورة لـ EGYCODE.</div>` : '';

    const left = !Me.admin() ? '' : `
      <div class="card"><h3>🔔 آخر اللى حصل</h3>
        ${ev.length ? ev.map(e => View.eventRow(e)).join('') : '<div class="empty">لسه مفيش أحداث</div>'}
        ${Data.events.length > 5 ? '<a class="btn btn-gray w100" href="#/notif" style="margin-top:6px">كل الإشعارات</a>' : ''}
      </div>`;
    const right = `
      ${low.length ? `<div class="card"><h3>⚠️ ${T.lowCount} ${T.lowCount === 1 ? 'صنف قرب يخلص' : 'أصناف قربت تخلص'}</h3>
        <div class="muted" style="font-size:13px">${low.slice(0, 6).map(i => F.esc(i.name)).join(' • ')}${T.lowCount > 6 ? '…' : ''}</div>
        <button class="btn btn-out btn-sm" style="margin-top:8px" onclick="HomeScreen.lowSheet()">شوف</button></div>` : ''}
      <div class="card"><h3>🖥️ الأجهزة</h3>
        ${Data.devices.map(d => `<div style="font-size:13px;line-height:2">${d.status === 'paused' ? '⏸️' : (d.kind === 'pc' ? (Data.pcOnline(d) ? '🟢' : '🟠') : '🟢')} ${F.esc(d.name)}${d.me ? ' (ده)' : ''}</div>`).join('') || '<div class="muted">—</div>'}
        ${Me.admin() ? '<a class="btn btn-gray btn-sm w100" href="#/devices" style="margin-top:6px">إدارة الأجهزة</a>' : ''}</div>`;

    View.shell('home', `
      ${View.top(F.esc(acc.name || 'المعرض'), st, View.isTabletSide() ? { pill: F.dateLong() } : null)}
      ${Me.admin() ? '<a class="btn btn-or w100" href="#/sale" style="margin:0 0 12px;font-size:16px;padding:13px">🧾 فاتورة جديدة</a>' : ''}
      ${Push.bannerHTML()}${kpis}${check}
      <div class="home-grid"><div>${left}</div><div>${right}</div></div>`);
    Push.refreshBanner();   // 🔔 V20.2.1
  },
  lowSheet: () => {
    const T = CloudDocs.today();
    View.sheet(`<div style="font-weight:900;font-size:16px;margin-bottom:6px">⚠️ أصناف قربت تخلص (${T.lowCount})</div>
      ${T.lowStock.map(i => `<div class="row"><div class="t">${F.esc(i.name)}</div><div class="amt ${i.qty <= 0 ? 'red' : ''}">${i.qty <= 0 ? 'خلص' : 'باقى ' + F.qty(i.qty)}</div></div>`).join('')}
      <button class="btn btn-gray w100" style="margin-top:10px" onclick="View.closeSheet()">قفل</button>`);
  }
};
window.HomeScreen = HomeScreen;
