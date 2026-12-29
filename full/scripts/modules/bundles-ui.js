/* ============================================================
   bundles-ui.js — 🎁 V20.6: شاشة الباكجات (المخزن ← «🎁 الباكجات»)
   ============================================================
   الشاشة بس — كل الحسابات والحفظ فى core/bundles.js:
   المتاح (Bundles.stock) • السعر والتكلفة • التسجيل (Bundles.commit)
   ============================================================ */
'use strict';

const BundlesUI = {
  _st: null,            // الباكج المفتوح للتعديل { id, name, barcode, mode, price, items:[{ id, unitKey, qty }] }
  _period: 'month',
  _q: '',
  can: () => Auth.hasPerm('manageInventory'),
  MODES: { fixed: ['سعر ثابت', 'تكتبه مرة واحدة'], sum: ['مجموع أصنافه', 'يتغيّر لو سعر صنف اتغيّر'], open: ['يتكتب وقت البيع', 'كل مرة بسعر'] },

  /* ---------- 📋 القايمة ---------- */
  open: () => {
    if (!Bundles.on()) return UI.toast('🎁 الباكج مقفول — شغّله من الإعدادات ← الباكج', 'info');
    BundlesUI._q = '';
    AcModal.open('bundlesModal', { wide: true, title: '🎁 الباكجات', body: '',
      foot: `${BundlesUI.can() ? `<button type="button" class="btn btn-primary" onclick="BundlesUI.edit()">➕ باكج جديد</button>` : ''}<button type="button" class="btn btn-secondary" onclick="AcModal.close('bundlesModal')">إغلاق</button>` });
    BundlesUI.paint();
  },
  _inRange: (p) => {
    const t = Core.todayLocal(), m = Core.localMonth();
    return p === 'today' ? (d) => Core.localDate(d) === t : p === 'month' ? (d) => Core.localDate(d).slice(0, 7) === m : () => true;
  },
  setPeriod: (p) => { BundlesUI._period = p; BundlesUI.paint(); },
  paint: () => {
    const box = document.getElementById('bundlesModal_bd'); if (!box) return;
    const all = Bundles.all().slice().sort((a, b) => (a.active === false) - (b.active === false) || String(a.name).localeCompare(String(b.name), 'ar'));
    const sold = new Map(Bundles.sales(BundlesUI._inRange(BundlesUI._period)).map(x => [x.id, x]));
    const profit = Auth.hasPerm('showProfits'), can = BundlesUI.can();
    const seg = [['today', 'النهارده'], ['month', 'الشهر ده'], ['all', 'من الأول']].map(([k, l]) => `<button type="button" class="btn btn-sm ${BundlesUI._period === k ? 'btn-primary' : 'btn-secondary'}" onclick="BundlesUI.setPeriod('${k}')">${l}</button>`).join('');
    if (!all.length) {
      box.innerHTML = `<div class="bn-empty"><div style="font-size:40px;">🎁</div><b>لسه مفيش باكجات</b><p>اجمع كذا صنف باسم واحد وسعر واحد، زى «باكج الأسرة»: شاى وسكر وبسكوت. لما يتباع، كل صنف يتخصم من مخزنه لوحده.</p>${can ? `<button type="button" class="btn btn-primary" onclick="BundlesUI.edit()">➕ اعمل أول باكج</button>` : ''}</div>`;
      return;
    }
    box.innerHTML = `<div class="bn-bar"><span>اتباع منه:</span>${seg}</div>
      <div class="bn-grid">${all.map(b => {
        const st = Bundles.stock(b), off = b.active === false, s = sold.get(b.id), list = Bundles.listPrice(b), p = Bundles.priceOf(b);
        return `<div class="bn-card ${off ? 'off' : ''}">
          <div class="bn-ct"><b>🎁 ${UI.esc(b.name)}</b>${off ? '<span class="badge badge-gray">متوقف</span>' : st.n > 0 ? `<span class="badge badge-green">تقدر تبيع <b class="keep">${st.n}</b></span>` : `<span class="badge badge-red">ناقص: ${UI.esc(st.short.join('، '))}</span>`}</div>
          <div class="bn-chips">${Bundles.parts(b).map(x => `<span><b class="keep">${UI.qty(x.per)}</b> ${UI.esc(x.unit)} ${UI.esc(x.name)}</span>`).join('')}</div>
          <div class="bn-price"><b class="keep">${b.mode === 'open' ? 'السعر وقت البيع' : UI.cur(p)}</b>${b.mode === 'fixed' && list > p + 0.009 ? `<small>لوحدهم ${UI.cur(list)} • وفّر ${UI.cur(list - p)}</small>` : b.mode === 'sum' ? '<small>مجموع أصنافه</small>' : ''}</div>
          <div class="bn-sold">اتباع <b class="keep">${s ? UI.qty(s.n) : 0}</b>${s ? ` بـ <b class="keep">${UI.cur(s.total)}</b>${profit ? ` • مكسبهم <b class="keep">${UI.cur(s.total - s.cost)}</b>` : ''}` : ''}</div>
          <div class="bn-acts">${off ? '' : `<button type="button" class="btn btn-primary btn-sm" onclick="BundlesUI.sell(${b.id})">🛒 بيعه</button>`}
            ${can ? `<button type="button" class="btn btn-secondary btn-sm" onclick="BundlesUI.edit(${b.id})">✏️ تعديل</button>
            ${off ? '' : `<button type="button" class="btn btn-secondary btn-sm" onclick="BundlesUI.labels(${b.id})">🏷️ باركود</button>`}
            <button type="button" class="btn btn-secondary btn-sm" onclick="BundlesUI.toggle(${b.id}, ${off})">${off ? '▶️ شغّله' : '⏸️ وقّفه'}</button>` : ''}</div>
        </div>`;
      }).join('')}</div>`;
  },
  sell: (id) => {
    AcModal.close('bundlesModal');
    DashboardModule.nav('sales', () => {
      SalesModule.switchTab('pos');
      setTimeout(() => { const s = document.getElementById('pos_item'); if (s) { s.value = 'b:' + id; SalesModule.fillPrice(); document.getElementById('pos_qty')?.focus(); } }, 200);
    });
  },
  toggle: (id, on) => {
    if (!BundlesUI.can()) return UI.toast('مالكش صلاحية المخزن', 'error');
    const r = Bundles.toggle(id, on); if (!r.ok) return UI.toast('❌ ' + r.msg, 'error');
    UI.toast(on ? `▶️ ${r.bundle.name} رجع يتباع` : `⏸️ ${r.bundle.name} اتوقف — الفواتير القديمة زى ما هى`, 'success');
    BundlesUI.paint();
  },

  /* ---------- 🏷️ ملصقات باركود للباكج ---------- */
  labels: (id) => {
    const b = Bundles.get(id); if (!b) return;
    const go = () => AcModal.open('bundleLabelsModal', { title: `🏷️ باركود «${UI.esc(b.name)}»`,
      body: `<label class="form-label">كام ملصق؟</label><input type="number" id="bn_lbl_n" class="form-input" min="1" step="1" value="${Math.max(1, Math.min(200, Bundles.available(b)))}">`,
      foot: `<button type="button" class="btn btn-primary" onclick="BundlesUI.printLabels(${b.id})">🖨️ اطبع</button><button type="button" class="btn btn-secondary" onclick="AcModal.close('bundleLabelsModal')">إلغاء</button>` });
    if (!Labels.cfg().type) return Labels.setup(go);
    go();
  },
  printLabels: (id) => {
    const b = Bundles.get(id), n = Math.floor(parseFloat(document.getElementById('bn_lbl_n')?.value) || 0); if (!b) return;
    if (!(n > 0)) return UI.toast('❌ اكتب عدد الملصقات', 'error');
    if (!b.barcode) { b.barcode = Units.genBarcode(); Core.log('باركود داخلى', `${b.name}: ${b.barcode}`); Core.save(); }
    AcModal.close('bundleLabelsModal');
    Labels._print(Array.from({ length: n }, () => ({ name: b.name, code: b.barcode, price: Bundles.priceOf(b) })));
    BundlesUI.paint();
  },

  /* ---------- ✏️ عمل وتعديل ---------- */
  edit: (id) => {
    if (!BundlesUI.can()) return UI.toast('مالكش صلاحية المخزن', 'error');
    const b = id ? Bundles.get(id) : null;
    BundlesUI._st = b ? { id: b.id, name: b.name, barcode: b.barcode || '', mode: b.mode || 'fixed', price: b.price || '', items: (b.items || []).map(x => ({ id: x.id, unitKey: x.unitKey || 'base', qty: x.qty })) }
      : { id: null, name: '', barcode: '', mode: 'fixed', price: '', items: [] };
    const st = BundlesUI._st, S = Core.get();
    const opts = (S.inventory || []).slice().sort((a, x) => String(a.name).localeCompare(String(x.name), 'ar')).map(i => `<option value="${i.id}">${UI.esc(i.name)}</option>`).join('');
    AcModal.open('bundleFormModal', { wide: true, title: b ? `✏️ تعديل «${UI.esc(b.name)}»` : '🎁 باكج جديد',
      body: `<div class="bn-form">
        <div class="bn-f2"><div><label class="form-label">اسم الباكج</label><input type="text" id="bn_name" class="form-input" value="${UI.esc(st.name)}" placeholder="مثلاً: باكج الأسرة" autocomplete="off" oninput="BundlesUI._st.name=this.value"></div>
          <div><label class="form-label">الباركود (اختيارى)</label><div style="display:flex;gap:6px;"><input type="text" id="bn_code" class="form-input" value="${UI.esc(st.barcode)}" placeholder="امسحه أو سيبه فاضى" autocomplete="off" oninput="BundlesUI._st.barcode=this.value" style="direction:ltr;text-align:right;">
            <button type="button" class="btn btn-secondary btn-sm" onclick="BundlesUI.genCode()">🏷️ اعمل واحد</button></div></div></div>
        <label class="form-label">الأصناف اللى جواه</label>
        <select id="bn_add" class="form-select" onchange="if(this.value){BundlesUI.addItem(this.value);}"><option value="">➕ ضيف صنف…</option>${opts}</select>
        <div id="bn_items"></div>
        <label class="form-label">سعر الباكج</label>
        <div class="bn-modes">${Object.keys(BundlesUI.MODES).map(k => `<button type="button" class="bn-mode" data-mode="${k}" onclick="BundlesUI.setMode('${k}')"><b>${BundlesUI.MODES[k][0]}</b><small>${BundlesUI.MODES[k][1]}</small></button>`).join('')}</div>
        <div id="bn_price_wrap"><input type="number" id="bn_price" class="form-input" min="0" step="0.01" value="${st.price}" placeholder="بكام؟" oninput="BundlesUI._st.price=this.value;BundlesUI.paintSum()" style="font-size:20px;font-weight:900;text-align:center;"></div>
        <div id="bn_sum"></div>
      </div>`,
      foot: `<button type="button" class="btn btn-primary" id="bn_save" onclick="BundlesUI.save()">💾 حفظ الباكج</button><button type="button" class="btn btn-secondary" onclick="AcModal.close('bundleFormModal')">إلغاء</button>` });
    BundlesUI.paintForm();
    if (typeof Searchable !== 'undefined') Searchable.reattach('bn_add', { placeholder: '➕ اكتب اسم الصنف وضيفه…' });
    if (!b) setTimeout(() => document.getElementById('bn_name')?.focus(), 60);
  },
  genCode: () => { const c = Units.genBarcode(); BundlesUI._st.barcode = c; const el = document.getElementById('bn_code'); if (el) el.value = c; },
  addItem: (id) => {
    const st = BundlesUI._st, n = parseInt(id); if (!st || !n) return;
    const ex = st.items.find(x => x.id === n && x.unitKey === 'base');
    if (ex) ex.qty = Bundles._q((parseFloat(ex.qty) || 0) + 1); else st.items.push({ id: n, unitKey: 'base', qty: 1 });
    const sel = document.getElementById('bn_add'); if (sel) { sel.value = ''; if (typeof Searchable !== 'undefined') Searchable.reattach('bn_add', { placeholder: '➕ اكتب اسم الصنف وضيفه…' }); }
    BundlesUI.paintForm();
  },
  rmItem: (i) => { BundlesUI._st.items.splice(i, 1); BundlesUI.paintForm(); },
  setQty: (i, v) => { const x = BundlesUI._st.items[i]; if (x) { x.qty = v; BundlesUI.paintSum(); } },
  setUnit: (i, k) => { const x = BundlesUI._st.items[i]; if (x) { x.unitKey = k; BundlesUI.paintSum(); } },
  setMode: (m) => { BundlesUI._st.mode = m; BundlesUI.paintSum(); if (m === 'fixed') document.getElementById('bn_price')?.focus(); },
  paintForm: () => {
    const box = document.getElementById('bn_items'), S = Core.get(); if (!box) return;
    box.innerHTML = BundlesUI._st.items.map((x, i) => {
      const it = S.inventory.find(z => z.id === x.id), us = it ? Units.list(it) : [];
      return `<div class="bn-item"><b>${UI.esc(it ? it.name : 'صنف اتمسح')}</b>
        <input type="number" class="form-input form-input-sm" min="0" step="${it && Units.isWeighted(it) ? '0.001' : '1'}" value="${x.qty}" title="الكمية فى الباكج الواحد" onfocus="this.select()" oninput="BundlesUI.setQty(${i}, this.value)">
        ${us.length > 1 ? `<select class="form-select form-input-sm" title="الوحدة" onchange="BundlesUI.setUnit(${i}, this.value)">${us.map(u => `<option value="${u.key}" ${u.key === x.unitKey ? 'selected' : ''}>${UI.esc(u.name)}</option>`).join('')}</select>` : `<span class="bn-un">${UI.esc(us[0] ? us[0].name : '')}</span>`}
        <small>${it ? 'فى المخزن: ' + UI.esc(Units.fmtQty(it)) : ''}</small>
        <button type="button" class="pv-ib" title="شيل الصنف" onclick="BundlesUI.rmItem(${i})">❌</button></div>`;
    }).join('') || '<div class="bn-none">اختار الأصناف من فوق. الصنف الواحد ينفع يدخل فى كذا باكج.</div>';
    BundlesUI.paintSum();
  },
  paintSum: () => {
    const st = BundlesUI._st, box = document.getElementById('bn_sum'); if (!st || !box) return;
    document.querySelectorAll('#bundleFormModal .bn-mode').forEach(b => b.classList.toggle('on', b.dataset.mode === st.mode));
    const pw = document.getElementById('bn_price_wrap'); if (pw) pw.style.display = st.mode === 'fixed' ? '' : 'none';
    const d = { ...st, items: Bundles.clean(st), price: parseFloat(st.price) || 0 };
    if (!d.items.length) { box.innerHTML = ''; return; }
    const list = Bundles.listPrice(d), cost = Bundles.cost(d), p = Bundles.priceOf(d), s = Bundles.stock(d), profit = Auth.hasPerm('showProfits');
    const row = (a, b, c) => `<div class="${c || ''}"><span>${a}</span><b class="keep">${b}</b></div>`;
    box.innerHTML = `<div class="bn-sum">${row('الأصناف لوحدها', UI.cur(list))}${st.mode === 'open' ? '' : row('سعر الباكج', UI.cur(p))}
      ${st.mode === 'fixed' && p > 0 && list - p > 0.009 ? row('العميل بيوفّر', UI.cur(list - p), 'ok') : ''}
      ${profit ? row('تكلفته عليك', UI.cur(cost)) + (st.mode !== 'open' && p > 0 ? row('مكسبك فى الباكج', UI.cur(p - cost), p < cost ? 'no' : 'ok') : '') : ''}
      ${row('تقدر تبيع دلوقتى', s.n > 0 ? `${s.n} باكج` : `ناقص: ${UI.esc(s.short.join('، '))}`, s.n > 0 ? '' : 'no')}</div>
      ${profit && st.mode === 'fixed' && p > 0 && p < cost - 0.009 ? '<div class="bn-warn">⚠️ السعر ده أقل من التكلفة، يعنى هتخسر فى كل باكج. وقت البيع هيطلب كود المدير.</div>' : ''}`;
  },
  save: () => {
    if (!BundlesUI.can()) return UI.toast('مالكش صلاحية المخزن', 'error');
    const r = Bundles.commit(BundlesUI._st || {});
    if (!r.ok) return UI.toast('❌ ' + r.msg, 'error');
    AcModal.close('bundleFormModal');
    UI.toast(`✅ «${r.bundle.name}» اتحفظ`, 'success');
    if (document.getElementById('bundlesModal_bd')) BundlesUI.paint(); else BundlesUI.open();
    return r;
  },

  /* ---------- ⚙️ كارت الإعدادات ---------- */
  settingsHTML: () => {
    const s = Core.get().settings || {};
    const row = (k, id, on, name, desc) => `<div class="perm-row"><div class="perm-info"><span class="perm-name">${name}</span><span class="perm-desc">${desc}</span></div>
      <label class="toggle-switch"><input type="checkbox" ${id} ${on ? 'checked' : ''} onchange="BundlesUI.setOpt('${k}', this.checked)"><span class="slider"></span></label></div>`;
    return `<p class="text-sm text-gray-500 mb-4">كذا صنف باسم واحد وسعر واحد. الباكج مالوش مخزون لوحده: كل صنف جواه بيتخصم من مخزنه.</p>
      ${row('bundlesOn', 'id="set_bundlesOn"', s.bundlesOn !== false, 'تشغيل الباكج', 'مقفول: مايظهرش فى البيع ولا المخزن، والفواتير القديمة تفضل زى ما هى')}
      ${row('bundleFull', 'id="set_bundleFull"', s.bundleShow !== 'name', 'أصناف الباكج تظهر فى فاتورة العميل', 'تحت اسم الباكج ومن غير أسعارها. مقفول: اسم الباكج بس')}
      ${row('bundlePart', 'id="set_bundlePart"', s.bundlePart !== false, 'صنف من الباكج يترجع لوحده', 'مقفول: الباكج بيترجع كله مع بعضه')}
      ${row('bundleFreePrice', 'id="set_bundleFreePrice"', s.bundleFreePrice !== false, 'سعر الراجع من الباكج مفتوح للى شغال', 'البرنامج يقترح نصيب الصنف وهو يقدر يغيّره، لحد تمن الباكج. مقفول: أى تغيير بكود المدير')}
      <button type="button" class="btn btn-secondary mt-3" onclick="BundlesUI.open()">🎁 افتح الباكجات</button>`;
  },
  setOpt: (k, v) => {
    const s = Core.get().settings;
    if (k === 'bundleFull') s.bundleShow = v ? 'full' : 'name'; else s[k] = !!v;
    Core.save(); UI.toast('✅ اتحفظ', 'success');
  }
};

if (typeof window !== 'undefined') window.BundlesUI = BundlesUI;
