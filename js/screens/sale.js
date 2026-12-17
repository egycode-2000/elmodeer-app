/* 🧾 V20.2 — «طلب فاتورة» من موبايل المدير
   الموبايل مابيسجّلش ولا بيحسب: بيبعت طلب ← كمبيوتر المعرض الرئيسى يسجّله
   بنفس كود البيع ويرجّع رقم الفاتورة. لو الكمبيوتر مقفول الطلب بيستنى. */
'use strict';
const SaleScreen = {
  d: null,        // المسودة: { custId, lines:[{id,qty,price}], paid, methodId, note }
  q: '',
  reqs: [],
  _t: null,
  _new: () => ({ custId: 0, lines: [], paid: '', methodId: 'owner', note: '' }),
  S: () => Core.get(),
  item: (id) => (SaleScreen.S().inventory || []).find(i => i.id === id),
  total: () => Math.round(SaleScreen.d.lines.reduce((a, l) => a + (parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0), 0) * 100) / 100,
  methods: () => {
    const list = ((SaleScreen.S().settings || {}).paymentMethods || []).filter(m => m.active !== false && m.id !== 'cash' && m.id !== 'owner');
    return [{ id: 'owner', name: 'مع صاحب المعرض (فى إيدك)', icon: '💼' }].concat(list);
  },
  pcState: () => {
    const pc = (Data.devices || []).find(x => x.kind === 'pc' && x.main);
    return pc && Data.pcOnline(pc) ? 'on' : 'off';
  },

  render: () => {
    if (!SaleScreen.d) SaleScreen.d = SaleScreen._new();
    const d = SaleScreen.d, S = SaleScreen.S();
    const custs = (S.customers || []).filter(c => c.type !== Core.SUPPLIER_TYPE && !c.archived).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
    const bal = d.custId ? Balances.of(d.custId) : 0;
    const balTxt = !d.custId ? 'بيع كاش من غير حساب' : bal > 0.01 ? `متبقى عليه ${F.money(bal)}` : bal < -0.01 ? `له عندنا ${F.money(-bal)}` : 'خالص';
    const q = SaleScreen.q.trim();
    const found = q ? (S.inventory || []).filter(i => String(i.name).includes(q) || String(i.barcode || '') === q).slice(0, 8) : [];
    const lines = d.lines.map((l, k) => {
      const it = SaleScreen.item(l.id) || { name: '؟', qty: 0 };
      const short = (parseFloat(l.qty) || 0) > (it.qty || 0) + 1e-9;
      return `<div class="sl">
        <div class="sl-h"><b>${F.esc(it.name)}</b><button class="x" onclick="SaleScreen.del(${k})">✕</button></div>
        <div class="sl-r">
          <label>الكمية<input class="inp ltr" inputmode="decimal" value="${F.esc(l.qty)}" oninput="SaleScreen.set(${k},'qty',this.value)"></label>
          <label>السعر<input class="inp ltr" inputmode="decimal" value="${F.esc(l.price)}" oninput="SaleScreen.set(${k},'price',this.value)"></label>
          <div class="sl-t" id="lt_${k}">${F.money((parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0))}</div>
        </div>
        <small class="${short ? 'red' : 'muted'}">المتاح فى المعرض: ${F.n(it.qty || 0)} ${F.esc(it.unit || '')}${short ? ' — ⚠️ أقل من المطلوب (هتتسجّل والمخزن يبقى بالسالب)' : ''}</small>
      </div>`;
    }).join('');
    const pcOff = SaleScreen.pcState() === 'off';
    View.shell('sale', `
      ${View.top('🧾 فاتورة جديدة', 'بتتبعت لكمبيوتر المعرض ويسجّلها بنفس حسابات البرنامج', { back: true })}
      ${pcOff ? '<div class="note warn">🖥️ كمبيوتر المعرض مقفول دلوقتى — الفاتورة هتستنى وتتسجّل أول ما يفتح، ورقمها يوصلك هنا.</div>' : ''}
      <div class="card">
        <label class="lbl">العميل</label>
        <select class="inp" onchange="SaleScreen.d.custId = parseInt(this.value) || 0; SaleScreen.render()">
          <option value="0">💵 عميل نقدى</option>
          ${custs.map(c => `<option value="${c.id}" ${c.id === d.custId ? 'selected' : ''}>${F.esc(c.name)}</option>`).join('')}
        </select>
        <div class="muted" style="margin-top:6px">${balTxt}</div>
      </div>
      <div class="card">
        <label class="lbl">ضيف صنف</label>
        <input id="sl_q" class="inp" placeholder="🔍 اكتب اسم الصنف" value="${F.esc(SaleScreen.q)}" oninput="SaleScreen.q = this.value; SaleScreen.render(); setTimeout(() => { const i = document.getElementById('sl_q'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 0)">
        ${found.length ? `<div class="sl-found">${found.map(i => `<button onclick="SaleScreen.add(${i.id})"><b>${F.esc(i.name)}</b><small>${F.money(i.sellPrice || 0)} • متاح ${F.n(i.qty || 0)}</small></button>`).join('')}</div>` : q ? '<div class="muted" style="margin-top:6px">مفيش صنف بالاسم ده</div>' : ''}
        ${lines || '<div class="empty" style="padding:14px 0">لسه مفيش أصناف</div>'}
      </div>
      <div class="card">
        <div class="kv big"><span>إجمالى الفاتورة</span><b id="sl_tot">${F.money(SaleScreen.total())}</b></div>
        <label class="lbl">المدفوع دلوقتى</label>
        <input class="inp ltr" inputmode="decimal" placeholder="0" value="${F.esc(d.paid)}" oninput="SaleScreen.d.paid = this.value">
        <label class="lbl">اتدفع إزاى</label>
        <select class="inp" onchange="SaleScreen.d.methodId = this.value">
          ${SaleScreen.methods().map(m => `<option value="${m.id}" ${m.id === d.methodId ? 'selected' : ''}>${m.icon || ''} ${F.esc(m.name)}</option>`).join('')}
        </select>
        <div class="muted" style="margin-top:6px">💼 الكاش اللى فى إيدك بيتسجّل «مع صاحب المعرض» — مش فى الخزنة — ولما تسلّمه حوّله للخزنة من البرنامج.</div>
        <label class="lbl">ملاحظة (اختيارى)</label>
        <input class="inp" value="${F.esc(d.note)}" oninput="SaleScreen.d.note = this.value" placeholder="مثلاً: اتسلّمت فى المخزن">
        <button class="btn btn-or w100" style="margin-top:12px;font-size:16px" onclick="SaleScreen.send(this)" ${d.lines.length ? '' : 'disabled'}>📤 ابعت الفاتورة للمعرض</button>
      </div>
      <div class="card"><h3>📋 آخر الطلبات</h3><div id="sl_reqs">${SaleScreen._reqsHtml()}</div></div>`);
    SaleScreen._watch();
  },

  _reqsHtml: () => {
    if (!SaleScreen.reqs.length) return '<div class="empty" style="padding:10px 0">مفيش طلبات لسه</div>';
    const S = SaleScreen.S();
    return SaleScreen.reqs.slice(0, 15).map(r => {
      const p = r.payload || {};
      const c = p.custId ? (S.customers || []).find(x => x.id === p.custId) : null;
      const tot = (p.items || []).reduce((a, l) => a + (l.qty || 0) * (l.price || 0), 0);
      const st = r.status === 'done' ? `<span class="tag ok">✅ فاتورة #${r.result && r.result.invId}</span>`
        : r.status === 'failed' ? `<span class="tag red">❌ ماتسجّلتش</span>`
        : r.status === 'cancelled' ? '<span class="tag">🚫 اتلغى</span>' : '<span class="tag pause">⏳ مستنى الكمبيوتر</span>';
      const more = r.status === 'failed' ? `<small class="red">${F.esc((r.result && r.result.msg) || '')}</small>`
        : r.status === 'done' && r.result && r.result.short && r.result.short.length ? `<small class="red">⚠️ المخزن بقى بالسالب: ${F.esc(r.result.short.join(' • '))}</small>` : '';
      return `<div class="row"><div class="t"><b>${F.esc(c ? c.name : 'عميل نقدى')} • ${F.money(tot)}</b> ${st}
        <small>${F.esc(r.person || '')} • ${F.ago(r.created_at)}</small>${more}</div>
        ${r.status === 'pending' ? `<button class="btn btn-gray btn-sm" onclick="SaleScreen.cancel(${r.id})">إلغاء</button>` : r.status === 'done' && r.result ? `<a class="btn btn-gray btn-sm" href="#/inv/${encodeURIComponent(r.result.invId)}">فتح</a>` : ''}</div>`;
    }).join('');
  },
  _watch: () => {
    SaleScreen.load();
    if (SaleScreen._t) return;
    SaleScreen._t = setInterval(() => { if (App.current !== 'sale') { clearInterval(SaleScreen._t); SaleScreen._t = null; return; } SaleScreen.load(); }, 8000);
  },
  load: async () => {
    try {
      const before = JSON.stringify(SaleScreen.reqs.map(r => r.status));
      SaleScreen.reqs = await Api.call('cloud_requests_mine');
      const el = document.getElementById('sl_reqs');
      if (el) el.innerHTML = SaleScreen._reqsHtml();
      if (before !== JSON.stringify(SaleScreen.reqs.map(r => r.status)) && SaleScreen.reqs.some(r => r.status === 'done')) App.refresh(false, true);
    } catch (_) {}
  },
  add: (id) => {
    const it = SaleScreen.item(id); if (!it) return;
    const ex = SaleScreen.d.lines.find(l => l.id === id);
    if (ex) ex.qty = String((parseFloat(ex.qty) || 0) + 1);
    else SaleScreen.d.lines.push({ id, qty: '1', price: String(it.sellPrice || 0) });
    SaleScreen.q = '';
    SaleScreen.render();
  },
  del: (k) => { SaleScreen.d.lines.splice(k, 1); SaleScreen.render(); },
  set: (k, f, v) => {
    SaleScreen.d.lines[k][f] = v;
    const l = SaleScreen.d.lines[k];
    const lt = document.getElementById('lt_' + k); if (lt) lt.textContent = F.money((parseFloat(l.qty) || 0) * (parseFloat(l.price) || 0));
    const t = document.getElementById('sl_tot'); if (t) t.textContent = F.money(SaleScreen.total());
  },
  send: async (btn) => {
    const d = SaleScreen.d;
    const items = d.lines.map(l => ({ id: l.id, qty: Math.round((parseFloat(String(l.qty).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))) || 0) * 1000) / 1000, price: Math.round((parseFloat(String(l.price).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))) || 0) * 100) / 100 }));
    if (items.some(i => i.qty <= 0)) return View.toast('فى صنف كميته صفر', true);
    if (items.some(i => i.price < 0)) return View.toast('فى سعر غلط', true);
    const paid = Math.max(0, parseFloat(String(d.paid || '0').replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))) || 0);
    const tot = SaleScreen.total();
    if (!d.custId && paid + 0.009 < tot) return View.toast('العميل النقدى لازم يدفع الفاتورة كلها — أو اختار العميل', true);
    if (!d.custId && paid > tot + 0.009) return View.toast('العميل النقدى دافع أكتر من الفاتورة — اكتب قيمة الفاتورة بس', true);
    if (btn) { btn.disabled = true; btn.textContent = '⏳ بيتبعت…'; }
    const uid = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    try {
      await Api.call('cloud_request_add', { p_kind: 'sale', p_uid: uid, p_payload: { custId: d.custId, items, paid, methodId: paid > 0 ? d.methodId : null, note: d.note || '' } });
      SaleScreen.d = SaleScreen._new();
      View.toast('📤 اتبعتت — هيوصلك رقم الفاتورة أول ما الكمبيوتر يسجّلها');
      SaleScreen.render();
    } catch (e) {
      View.toast(Api.msg(e.code), true);
      if (btn) { btn.disabled = false; btn.textContent = '📤 ابعت الفاتورة للمعرض'; }
    }
  },
  cancel: async (id) => {
    if (!confirm('تلغى الطلب ده قبل ما يتسجّل؟')) return;
    try { await Api.call('cloud_request_cancel', { p_id: id }); View.toast('اتلغى'); SaleScreen.load(); } catch (e) { View.toast(Api.msg(e.code), true); }
  }
};
window.SaleScreen = SaleScreen;
