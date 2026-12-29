/* ③ تفاصيل الفاتورة — من InvoiceBook / Balances / ProfitLedger (نفس دوال البرنامج) */
'use strict';
const InvoiceScreen = {
  body: (id) => {
    const S = Core.get();
    const raw = (S.invoices || []).find(v => String(v.id) === String(id));
    if (!raw) return `${View.top('🧾 فاتورة #' + F.esc(id), '')}<div class="empty">الفاتورة دى لسه مانزلتش — اسحب لتحت أو استنى ثوانى</div>`;
    const inv = InvoiceBook.view(raw);
    const left = InvoiceBook.remaining(raw);
    const bal = inv.customerId ? Balances.of(inv.customerId) : null;
    const P = ProfitLedger.invoiceProfit(raw);
    const pays = (inv.payments || []).filter(p => p.amount > 0);
    const lines = Bundles.view(inv.items).map(l => `
      <div class="row"><div class="t"><b>${F.esc(l.name)}</b>${l.note ? `<small>${F.esc(l.note)}</small>` : ''}<small>${F.qty(l.qty)} ${F.esc(l.unit || 'قطعة')} × ${F.n(l.sellPrice)}</small></div>
      <div class="amt">${F.n((parseFloat(l.qty) || 0) * (parseFloat(l.sellPrice) || 0))}</div></div>`).join('');
    return `
      ${View.top(`🧾 فاتورة #${F.esc(inv.id)}${inv.edited ? ' <span style="font-size:12px;background:#ffffff33;border-radius:8px;padding:1px 8px">✏️ معدّلة</span>' : ''}`,
        `${F.esc(inv.customerName || 'عميل نقدى')} • ${F.when(inv.date)}${inv.by ? ' • الكاشير: ' + F.esc(inv.by) : ''}`, { back: !View.wide() })}
      <div class="card">${lines || '<div class="empty">مفيش أصناف</div>'}</div>
      <div class="card">
        <div class="kv"><span>إجمالى الفاتورة</span><b>${F.n(inv.total)}</b></div>
        ${pays.length ? pays.map(p => `<div class="kv"><span>دفع — ${F.esc(PayMethods.shortName(p.methodId))}</span><b style="color:var(--gr)">${F.n(p.amount)}</b></div>`).join('')
          : `<div class="kv"><span>دفع</span><b style="color:var(--gr)">${F.n(inv.paid)}</b></div>`}
        <div class="kv"><span>باقى الفاتورة دى</span><b class="${left > 0.009 ? 'amt red' : ''}">${left > 0.009 ? F.n(left) : 'خالص'}</b></div>
        ${bal != null ? `<div class="kv"><span>رصيد الحساب كله</span><b>${F.bal(bal)}</b></div>` : ''}
        ${Me.can('showProfits') ? `<div class="kv" style="border-top:1px dashed var(--ln);margin-top:4px;padding-top:8px"><span>ربح الفاتورة</span><b>${F.money(P.net)}</b></div>` : ''}
      </div>
      <div class="acts" style="margin:0 12px">
        ${inv.customerId ? `<a class="btn btn-gray" href="#/cust/${inv.customerId}">👤 كشف العميل</a>` : ''}
        <button class="btn btn-gray" onclick="View.toast('✏️ التعديل من الموبايل بييجى فى المرحلة التانية')">✏️ تعديل</button>
      </div>
      <div class="note">✏️ «تعديل» من الموبايل بييجى فى المرحلة التانية: هيروح للبرنامج على الكمبيوتر وهو اللى ينفّذه بنفس قواعده.</div>`;
  },
  render: (id) => View.shell('inv', InvoiceScreen.body(id))
};
window.InvoiceScreen = InvoiceScreen;
