/* 🧾 الفواتير • 👥 العملاء • صفحة عميل — الأرقام من InvoiceBook و Balances */
'use strict';
const Lists = {
  q: { inv: '', cust: '' },
  sel: null,
  search: (kind, v) => { Lists.q[kind] = v; clearTimeout(Lists._t); Lists._t = setTimeout(() => { kind === 'inv' ? Lists.invoices(true) : Lists.customers(true); }, 200); },
  _keep: (id) => { const el = document.getElementById(id); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (_) {} } },

  invoices: (keepFocus) => {
    const q = Lists.q.inv.trim();
    const all = (Core.get().invoices || []).slice().reverse();
    const hit = q ? all.filter(v => String(v.id) === q.replace('#', '') || (v.customerName || '').includes(q)) : all;
    const wide = View.wide();
    const rows = hit.slice(0, 150).map(v => {
      const left = InvoiceBook.remaining(v);
      const open = wide ? `Lists.pick('${v.id}')` : `location.hash='#/inv/${v.id}'`;
      return `<div class="row tap" onclick="${open}"><div class="ic" style="background:#ecfdf5">🧾</div>
        <div class="t"><b>#${v.id}</b> ${F.esc(v.customerName || 'عميل نقدى')}<small>${F.when(v.date)}${v.by ? ' • ' + F.esc(v.by) : ''}${left > 0.009 ? ` • <span style="color:var(--rd)">باقى ${F.n(left)}</span>` : ''}</small></div>
        <div class="amt">${F.n(InvoiceBook.view(v).total)}</div></div>`;
    }).join('');
    View.shell('invoices', `<div class="split"><div class="pane-list">
      ${View.top('🧾 الفواتير', `${all.length} فاتورة`)}
      <div class="card" style="padding:8px 12px"><input id="ls_inv" class="inp" placeholder="🔍 رقم الفاتورة أو اسم العميل" value="${F.esc(q)}" oninput="Lists.search('inv', this.value)"></div>
      <div class="card">${rows || '<div class="empty">مفيش فواتير</div>'}${hit.length > 150 ? `<div class="muted" style="text-align:center">بيظهر أحدث 150 — دوّر بالرقم أو الاسم</div>` : ''}</div>
      </div><div class="pane-detail" id="pane">${Lists.sel ? InvoiceScreen.body(Lists.sel) : '<div class="empty" style="padding-top:30vh">اختار فاتورة</div>'}</div></div>`);
    if (keepFocus) Lists._keep('ls_inv');
  },
  pick: (id) => { Lists.sel = id; const p = document.getElementById('pane'); if (p) p.innerHTML = InvoiceScreen.body(id); },

  customers: (keepFocus) => {
    const q = Lists.q.cust.trim();
    const list = (Core.get().customers || []).filter(c => c && !c.archived && !Balances.isSupplier(c))
      .map(c => ({ c, b: Balances.of(c.id) }))
      .filter(x => !q || (x.c.name || '').includes(q) || (x.c.phone || '').includes(q))
      .sort((a, b) => b.b - a.b);
    const T = Balances.totals();
    View.shell('customers', `
      ${View.top('👥 العملاء', `متبقى على العملاء ${F.n(T.custOnThem)}`)}
      <div class="card" style="padding:8px 12px"><input id="ls_cust" class="inp" placeholder="🔍 اسم أو رقم تليفون" value="${F.esc(q)}" oninput="Lists.search('cust', this.value)"></div>
      <div class="card">${list.slice(0, 200).map(x => `<div class="row tap" onclick="location.hash='#/cust/${x.c.id}'"><div class="ic" style="background:#eff6ff">👤</div>
        <div class="t"><b>${F.esc(x.c.name)}</b><small>${F.esc(x.c.phone || '')}</small></div><div class="amt ${F.balClass(x.b)}">${F.bal(x.b)}</div></div>`).join('') || '<div class="empty">مفيش عملاء</div>'}</div>`);
    if (keepFocus) Lists._keep('ls_cust');
  },

  customer: (id) => {
    const S = Core.get();
    const c = (S.customers || []).find(x => String(x.id) === String(id));
    if (!c) return View.shell('cust', `${View.top('👤 عميل', '', { back: true })}<div class="empty">العميل ده مش موجود</div>`);
    const b = Balances.of(c.id);
    const invs = (S.invoices || []).filter(v => v.customerId === c.id).slice().reverse();
    const late = typeof DueTracker !== 'undefined' ? DueTracker.overdueFor(c.id) : { amount: 0 };
    View.shell('cust', `
      ${View.top('👤 ' + F.esc(c.name), F.esc(c.phone || ''), { back: true })}
      <div class="card"><div class="kv"><span>الحساب</span><b class="amt ${F.balClass(b)}">${F.bal(b)}</b></div>
        ${late.amount > 0.009 ? `<div class="kv"><span>متأخر</span><b class="amt red">${F.n(late.amount)} (من ${late.days} يوم)</b></div>` : ''}
        ${c.phone ? `<div class="acts"><a class="btn btn-gray" href="tel:${F.esc(c.phone)}">📞 اتصال</a><a class="btn btn-gr" href="https://wa.me/${F.esc(UI.normalizePhone ? UI.normalizePhone(c.phone) : c.phone)}" target="_blank" rel="noopener">💬 واتساب</a></div>` : ''}</div>
      <div class="sec">🧾 فواتيره (${invs.length})</div>
      <div class="card">${invs.slice(0, 100).map(v => { const left = InvoiceBook.remaining(v); return `<div class="row tap" onclick="location.hash='#/inv/${v.id}'"><div class="t"><b>#${v.id}</b><small>${F.when(v.date)}</small></div><div style="text-align:left"><div class="amt">${F.n(InvoiceBook.view(v).total)}</div>${left > 0.009 ? `<div class="muted" style="color:var(--rd)">باقى ${F.n(left)}</div>` : ''}</div></div>`; }).join('') || '<div class="empty">مفيش فواتير</div>'}</div>`);
  }
};
window.Lists = Lists;
