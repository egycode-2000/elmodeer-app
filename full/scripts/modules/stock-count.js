/* ============================================================
   stock-count.js — الجرد (V10)
   ============================================================
   1. تختار تجرد إيه: كل الأصناف • فئة • أصناف مورد
   2. تعد: بالباركود (كل مسحة = وحدة — باركود الكرتونة = كرتونة)
      أو تكتب بالوحدات ("3 كرتونة + 5 علبة")
   3. أعمى افتراضى: اللى بيعد مايشوفش رقم السيستم
   4. مسودة: تقف وتكمّل بعدين — كل اللى اتعد محفوظ
   5. البيع مايقفش: رصيد كل صنف بيتسجّل لحظة عدّه، فالفرق
      بيتحسب صح حتى لو اتباع منه بعد ما اتعد
   6. الفروق بالتكلفة (عجز • زيادة) ← المدير يعتمد ← المخزن يتظبط
   ============================================================ */
'use strict';

const StockCount = {
  _q: '',

  all: () => { const S = Core.get(); if (!Array.isArray(S.stockCounts)) S.stockCounts = []; return S.stockCounts; },
  draft: () => StockCount.all().find(c => c.status === 'draft') || null,

  /* الأصناف اللى فى نطاق الجرد */
  items: (sc) => {
    const S = Core.get();
    const sp = sc.scope || { type: 'all' };
    return (S.inventory || []).filter(i =>
      sp.type === 'category' ? (i.category || '') === sp.value
      : sp.type === 'supplier' ? (i.suppliers || []).includes(parseInt(sp.value))
      : true).sort((a, b) => String(a.name).localeCompare(String(b.name), 'ar'));
  },

  scopeLabel: (sc) => {
    const sp = sc.scope || { type: 'all' };
    if (sp.type === 'category') return `فئة: ${sp.value || 'بدون فئة'}`;
    if (sp.type === 'supplier') { const s = Core.get().customers.find(c => c.id === parseInt(sp.value)); return `أصناف: ${s ? s.name : 'مورد'}`; }
    return 'كل الأصناف';
  },

  /* ---------- البداية ---------- */
  open: async () => {
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageInventory') && !(await Auth.gate('الجرد'))) return;
    const d = StockCount.draft();
    if (d) return StockCount.paint(d.id);
    StockCount._startDialog();
  },

  _startDialog: () => {
    const S = Core.get();
    const cats = [...new Set((S.inventory || []).map(i => i.category || '').filter(Boolean))];
    const sups = (S.customers || []).filter(c => c.type === Core.SUPPLIER_TYPE && (S.inventory || []).some(i => (i.suppliers || []).includes(c.id)));
    StockCount._modal(`
      <div style="text-align:center;"><div style="font-size:40px;">📋</div><h3 style="font-size:19px;font-weight:900;margin:4px 0 12px;">جرد جديد</h3></div>
      <label class="form-label">هتجرد إيه؟</label>
      <select id="sc_scope" class="form-select mb-3" onchange="document.getElementById('sc_cat').style.display=this.value==='category'?'':'none';document.getElementById('sc_sup').style.display=this.value==='supplier'?'':'none';">
        <option value="all">📦 كل الأصناف (${(S.inventory || []).length})</option>
        ${cats.length ? '<option value="category">🏷️ فئة معينة</option>' : ''}
        ${sups.length ? '<option value="supplier">🚚 أصناف مورد معين</option>' : ''}
      </select>
      <select id="sc_cat" class="form-select mb-3" style="display:none;">${cats.map(c => `<option value="${UI.esc(c)}">${UI.esc(c)}</option>`).join('')}</select>
      <select id="sc_sup" class="form-select mb-3" style="display:none;">${sups.map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}</select>
      ${Auth.isAdmin() ? `<label style="display:flex;align-items:center;gap:8px;font-weight:700;"><input type="checkbox" id="sc_blind">
        🙈 جرد أعمى — اللى بيعد مايشوفش رقم السيستم (علّم عليها لو موظف هو اللى هيعد)</label>
        <div style="font-size:12px;color:var(--text-secondary);margin-top:4px;">👑 انت داخل مدير: هتشوف جنب كل صنف الموجود فى السيستم، وتكتب الموجود فعلاً، وتعرف على طول مطابق ولا لأ.</div>`
      : `<input type="checkbox" id="sc_blind" checked style="display:none;"><div style="font-size:12.5px;font-weight:700;">🙈 العد أعمى — اكتب اللى قدامك بالظبط، والمدير هيراجع الفروق.</div>`}
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="StockCount.close()">إلغاء</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="StockCount.start()">▶️ ابدأ العد</button>
      </div>`, 460);
  },

  start: (opts) => {
    opts = opts || {};
    const S = Core.get();
    const type = opts.scope || document.getElementById('sc_scope')?.value || 'all';
    const value = opts.value != null ? opts.value : type === 'category' ? document.getElementById('sc_cat')?.value : type === 'supplier' ? document.getElementById('sc_sup')?.value : '';
    // الموظف دايماً أعمى (لو شاف الرقم هيكتبه من غير ما يعد) — المدير يختار
    const blind = !Auth.isAdmin() ? true : opts.blind != null ? opts.blind : !!document.getElementById('sc_blind')?.checked;
    if (!S.nextIds.stockCount) S.nextIds.stockCount = 1;
    const sc = { id: S.nextIds.stockCount++, status: 'draft', scope: { type, value }, blind, lines: {},
                 createdAt: new Date().toISOString(), by: Auth.userName() };
    StockCount.all().push(sc);
    Core.log('بداية جرد', `${StockCount.scopeLabel(sc)}${blind ? ' — أعمى' : ''}`);
    Core.save();
    StockCount.paint(sc.id);
    return sc;
  },

  _get: (id) => StockCount.all().find(c => c.id === id),

  /* ---------- تسجيل العد ---------- */
  setCount: (scId, itemId, baseQty) => {
    const sc = StockCount._get(scId); if (!sc || sc.status !== 'draft') return;
    const item = Core.get().inventory.find(i => i.id === itemId); if (!item) return;
    if (baseQty === null || baseQty === '' || isNaN(baseQty)) { delete sc.lines[itemId]; }
    else sc.lines[itemId] = { counted: Units._r(Math.max(0, baseQty), 3), sysAtCount: Units._r(item.qty || 0, 3), countedAt: new Date().toISOString() };
    clearTimeout(StockCount._saveT);
    StockCount._saveT = setTimeout(() => Core.save(), 400);
    StockCount._progress(sc);
  },

  /* من خانات الوحدات: كرتونة + علبة */
  _fromInputs: (scId, itemId) => {
    let total = 0, any = false;
    document.querySelectorAll(`.sc-in[data-item="${itemId}"]`).forEach(i => {
      if (i.value !== '') { any = true; total += (parseFloat(i.value) || 0) * parseFloat(i.dataset.f); }
    });
    StockCount.setCount(scId, itemId, any ? total : null);
    const row = document.getElementById('sc_row_' + itemId);
    if (row) row.classList.toggle('sc-done', any);
    StockCount._rowDiff(scId, itemId);
  },

  _rowDiff: (scId, itemId) => {
    const sc = StockCount._get(scId); const el = document.getElementById('sc_diff_' + itemId);
    if (!sc || !el || sc.blind) return;
    const l = sc.lines[itemId];
    if (!l) { el.innerHTML = ''; return; }
    const d = Units._r(l.counted - l.sysAtCount, 3);
    const item = Core.get().inventory.find(i => i.id === itemId);
    el.innerHTML = Math.abs(d) < 0.001 ? '<span style="color:#15803d;font-weight:800;">✅ مطابق</span>'
      : `<span style="color:${d < 0 ? '#b91c1c' : '#0369a1'};font-weight:800;">${d < 0 ? '❌ عجز' : '➕ زيادة'} ${Units.fmtQty(Object.assign({}, item, { qty: Math.abs(d) }))}</span>
         <div style="font-size:11px;color:var(--text-secondary);">${Explain.money(Math.abs(d) * (item.buyPrice || 0))}</div>${StockCount._reasonSel(sc, itemId)}`;
  },

  /* ❓ سبب الفرق (زى الشركات: كل فرق ليه سبب قبل الاعتماد) */
  REASONS: ['هالك', 'بيع مش متسجّل', 'توريد مش متسجّل', 'غلط فى العد', 'فقد', 'تانى'],
  _reasonSel: (sc, itemId) => `<select class="form-select" style="padding:2px 6px;font-size:11.5px;margin-top:3px;width:auto;" onchange="StockCount.setReason(${sc.id},${itemId},this.value)">
      <option value="">❓ السبب…</option>${StockCount.REASONS.map(r => `<option ${((sc.reasons || {})[itemId] === r) ? 'selected' : ''}>${r}</option>`).join('')}</select>`,
  setReason: (scId, itemId, r) => { const sc = StockCount._get(scId); if (!sc) return; sc.reasons = Object.assign({}, sc.reasons || {}, { [itemId]: r }); Core.save(); },

  scan: (scId, code) => {
    const sc = StockCount._get(scId); if (!sc) return;
    code = String(code || '').trim(); if (!code) return;
    const hit = Units.byBarcode(code);
    if (!hit) return UI.toast('❌ الباركود ده مش متسجّل', 'error');
    if (!StockCount.items(sc).some(i => i.id === hit.item.id)) return UI.toast(`⚠️ ${hit.item.name} مش من الجرد ده`, 'info');
    const cur = sc.lines[hit.item.id] ? sc.lines[hit.item.id].counted : 0;
    StockCount.setCount(scId, hit.item.id, cur + (hit.unit.factor || 1));
    UI.toast(`✅ ${hit.item.name} +1 ${hit.unit.name}`, 'success');
    StockCount._paintRows(scId);
    const r = document.getElementById('sc_row_' + hit.item.id); if (r && r.scrollIntoView) r.scrollIntoView({ block: 'center' });
  },

  /* ---------- الشاشة ---------- */
  _modal: (inner, width) => {
    document.getElementById('stockCountModal')?.remove();
    const m = document.createElement('div');
    m.id = 'stockCountModal'; m.className = 'modal-overlay'; m.style.zIndex = '99990';
    m.innerHTML = `<div class="login-card" style="max-width:${width || 900}px;width:min(${width || 900}px,97vw);text-align:right;max-height:95vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
  },
  close: () => document.getElementById('stockCountModal')?.remove(),

  _progress: (sc) => {
    const el = document.getElementById('sc_progress'); if (!el) return;
    const n = StockCount.items(sc).length, done = Object.keys(sc.lines).length;
    el.innerHTML = `اتعد <b>${done}</b> من <b>${n}</b> صنف <div style="height:6px;background:#eef2f7;border-radius:6px;margin-top:4px;"><div style="height:100%;width:${n ? Math.round(done / n * 100) : 0}%;background:#16a34a;border-radius:6px;"></div></div>`;
  },

  _inputs: (sc, item) => {
    const l = sc.lines[item.id];
    const list = Units.list(item);
    if (Units.isWeighted(item) || list.length === 1) {
      return `<input type="number" min="0" step="${Units.isWeighted(item) ? 'any' : '1'}" class="form-input form-input-sm sc-in" data-item="${item.id}" data-f="1"
        value="${l ? l.counted : ''}" placeholder="0" style="width:90px;text-align:center;font-weight:800;" oninput="StockCount._fromInputs(${sc.id},${item.id})"> ${UI.esc(list[0].name)}`;
    }
    // أكبر وحدة + الأساسية
    const big = list.slice(1).sort((a, b) => b.factor - a.factor)[0];
    const bigN = l ? Math.floor(l.counted / big.factor) : '';
    const rest = l ? Units._r(l.counted - bigN * big.factor, 3) : '';
    return `<input type="number" min="0" step="1" class="form-input form-input-sm sc-in" data-item="${item.id}" data-f="${big.factor}" value="${bigN}" placeholder="0" style="width:64px;text-align:center;font-weight:800;" oninput="StockCount._fromInputs(${sc.id},${item.id})"> ${UI.esc(big.name)}
      + <input type="number" min="0" step="1" class="form-input form-input-sm sc-in" data-item="${item.id}" data-f="1" value="${rest}" placeholder="0" style="width:64px;text-align:center;font-weight:800;" oninput="StockCount._fromInputs(${sc.id},${item.id})"> ${UI.esc(list[0].name)}`;
  },

  _paintRows: (scId) => {
    const sc = StockCount._get(scId); const tb = document.getElementById('sc_rows'); if (!sc || !tb) return;
    const q = (StockCount._q || '').trim();
    let items = StockCount.items(sc);
    if (q) items = items.filter(i => (typeof SmartSearch !== 'undefined') ? SmartSearch.matches(q, [i.name, i.category, ...Units.list(i).map(u => u.barcode)]) : i.name.includes(q));
    tb.innerHTML = items.map(i => `
      <tr id="sc_row_${i.id}" class="${sc.lines[i.id] ? 'sc-done' : ''}">
        <td><b>${UI.esc(i.name)}</b>${i.category ? ` <span class="badge" style="font-size:10px;">${UI.esc(i.category)}</span>` : ''}</td>
        ${sc.blind ? '' : `<td style="font-size:12px;color:var(--text-secondary);">${UI.esc(Units.fmtQty(i))}</td>`}
        <td style="white-space:nowrap;">${StockCount._inputs(sc, i)}</td>
        ${sc.blind ? '' : `<td id="sc_diff_${i.id}" style="font-size:12px;"></td>`}
      </tr>`).join('') || '<tr><td colspan="4" class="text-center py-6 text-gray-400">مفيش أصناف</td></tr>';
    if (!sc.blind) items.forEach(i => StockCount._rowDiff(sc.id, i.id));
    StockCount._progress(sc);
  },

  paint: (scId) => {
    const sc = StockCount._get(scId); if (!sc) return;
    StockCount._q = '';
    StockCount._modal(`
      <style>#stockCountModal tr.sc-done td{background:rgba(22,163,74,.07);} #stockCountModal tr.sc-done td:first-child b::before{content:'✅ ';}</style>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <div><b style="font-size:18px;">📋 جرد — ${UI.esc(StockCount.scopeLabel(sc))}</b>
          <div style="font-size:12px;color:var(--text-secondary);">بدأ ${UI.esc(Explain.dateTime(sc.createdAt))} — ${UI.esc(sc.by || '')}${sc.blind ? ' • 🙈 أعمى' : ''}</div></div>
        <div id="sc_progress" style="min-width:180px;font-size:13px;"></div>
      </div>
      <div style="display:flex;gap:8px;margin-bottom:10px;flex-wrap:wrap;">
        <input type="text" id="sc_scan" class="form-input" style="flex:1;min-width:180px;" placeholder="🏷️ امسح الباركود هنا (كل مسحة = وحدة)" autocomplete="off"
               onkeydown="if(event.key==='Enter'){event.preventDefault();StockCount.scan(${sc.id},this.value);this.value='';}">
        <input type="text" class="form-input" style="flex:1;min-width:180px;" placeholder="🔍 دوّر على صنف" oninput="StockCount._q=this.value;StockCount._paintRows(${sc.id})">
      </div>
      <div class="table-wrapper" style="max-height:52vh;overflow:auto;"><table>
        <thead><tr><th>الصنف</th>${sc.blind ? '' : '<th>السيستم</th>'}<th>اتعد</th>${sc.blind ? '' : '<th>الفرق</th>'}</tr></thead>
        <tbody id="sc_rows"></tbody></table></div>
      <div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">
        <button class="btn btn-secondary" onclick="StockCount.cancel(${sc.id})">🗑️ إلغاء الجرد</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="Core.save();StockCount.close();UI.toast('💾 الجرد محفوظ — كمّل وقت ما تحب من نفس الزرار','success')">💾 احفظ وكمّل بعدين</button>
        <button class="btn btn-primary" style="flex:1;font-weight:900;" onclick="StockCount.review(${sc.id})">✅ خلّصت — اعرض الفروق</button>
      </div>`);
    StockCount._paintRows(sc.id);
    setTimeout(() => document.getElementById('sc_scan')?.focus(), 50);
  },

  cancel: (scId) => {
    const sc = StockCount._get(scId); if (!sc) return;
    if (!UI.confirm('إلغاء الجرد ده؟ اللى اتعد هيتمسح والمخزن مش هيتغيّر.')) return;
    sc.status = 'cancelled'; sc.cancelledAt = new Date().toISOString();
    Core.log('إلغاء جرد', StockCount.scopeLabel(sc)); Core.save(); StockCount.close();
  },

  /* ---------- الفروق ---------- */
  diffs: (sc, zeroUncounted) => {
    const out = [];
    StockCount.items(sc).forEach(i => {
      let l = sc.lines[i.id];
      if (!l) { if (!zeroUncounted) return; l = { counted: 0, sysAtCount: i.qty || 0, uncounted: true }; }
      const d = Units._r(l.counted - l.sysAtCount, 3);
      const cost = Units.costOf ? Units.costOf(i, Units.list(i)[0]) : (i.buyPrice || 0);
      out.push({ item: i, counted: l.counted, sys: l.sysAtCount, diff: d, value: Math.round(d * cost * 100) / 100, uncounted: !!l.uncounted });
    });
    return out;
  },

  review: async (scId) => {
    const sc = StockCount._get(scId); if (!sc) return;
    Core.save();
    if (!Auth.isAdmin() && !(await Auth.gate('مراجعة واعتماد الجرد'))) return;
    const zero = !!StockCount._zero;
    const D = StockCount.diffs(sc, zero);
    const M = Explain.money;
    const short = D.filter(x => x.diff < -0.001), over = D.filter(x => x.diff > 0.001);
    const sv = short.reduce((a, x) => a + x.value, 0), ov = over.reduce((a, x) => a + x.value, 0);
    const uncounted = StockCount.items(sc).length - Object.keys(sc.lines).length;
    const fq = (i, q) => Units.fmtQty(Object.assign({}, i, { qty: Math.abs(q) }));
    const rows = D.filter(x => Math.abs(x.diff) > 0.001).sort((a, b) => a.value - b.value).map(x => `
      <tr><td><b>${UI.esc(x.item.name)}</b>${x.uncounted ? ' <span class="badge" style="font-size:10px;">مااتعدّش</span>' : ''}</td>
        <td>${UI.esc(fq(x.item, x.sys))}</td><td>${UI.esc(fq(x.item, x.counted))}</td>
        <td style="font-weight:800;color:${x.diff < 0 ? '#b91c1c' : '#15803d'};">${x.diff < 0 ? 'ناقص' : 'زيادة'} ${UI.esc(fq(x.item, x.diff))}</td>
        <td style="font-weight:800;color:${x.diff < 0 ? '#b91c1c' : '#15803d'};">${M(Math.abs(x.value))}</td>
        <td>${StockCount._reasonSel(sc, x.item.id)}</td></tr>`).join('');
    StockCount._modal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="font-size:18px;">📋 فروق الجرد — ${UI.esc(StockCount.scopeLabel(sc))}</b>
        <button class="btn btn-secondary btn-sm" onclick="StockCount.paint(${sc.id})">↩️ رجوع للعد</button></div>
      <div class="grid gap-2 text-center mb-3" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));">
        <div class="p-3 tint-blue rounded"><div class="text-xs">اتعد</div><div class="text-xl font-black">${Object.keys(sc.lines).length} صنف</div></div>
        <div class="p-3 tint-red rounded"><div class="text-xs">🔴 عجز (بالتكلفة)</div><div class="text-xl font-black">${M(-sv)}</div><div style="font-size:11px;">${short.length} صنف</div></div>
        <div class="p-3 tint-green rounded"><div class="text-xs">🟢 زيادة (بالتكلفة)</div><div class="text-xl font-black">${M(ov)}</div><div style="font-size:11px;">${over.length} صنف</div></div>
        <div class="p-3 rounded" style="background:#0f2a44;color:#fff;"><div class="text-xs" style="color:#e8d9a8;">الصافى</div><div class="text-xl font-black">${sv + ov < 0 ? 'عجز ' + M(-(sv + ov)) : sv + ov > 0 ? 'زيادة ' + M(sv + ov) : 'مظبوط'}</div></div>
      </div>
      ${uncounted ? `<label style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:10px;background:#fef3c7;color:#92400e;padding:8px 10px;border-radius:8px;">
        <input type="checkbox" ${zero ? 'checked' : ''} onchange="StockCount._zero=this.checked;StockCount.review(${sc.id})">
        فيه ${uncounted} صنف مااتعدّش — اعتبرهم صفر (مش موجودين)؟ لو مش متعلّم هيفضلوا زى ما هم</label>` : ''}
      <div class="table-wrapper" style="max-height:46vh;overflow:auto;"><table>
        <thead><tr><th>الصنف</th><th>السيستم وقت العد</th><th>اتعد</th><th>الفرق</th><th>قيمته</th><th>السبب</th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="text-center py-6" style="color:#15803d;font-weight:800;">✔️ كله مظبوط — مفيش فروق</td></tr>'}</tbody></table></div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="StockCount.printReport(${sc.id})">🖨️ طباعة الفروق</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="StockCount.approve(${sc.id})">✅ اعتمد — ظبّط المخزن</button>
      </div>`);
  },

  approve: (scId, opts) => {
    const sc = StockCount._get(scId); if (!sc || sc.status !== 'draft') return null;
    const S = Core.get();
    const zero = opts && opts.zeroUncounted != null ? opts.zeroUncounted : !!StockCount._zero;
    const D = StockCount.diffs(sc, zero);
    const now = new Date().toISOString();
    let changed = 0;
    if (!Array.isArray(S.inbound)) S.inbound = [];
    D.forEach(x => {
      if (Math.abs(x.diff) < 0.001) return;
      const it = S.inventory.find(i => i.id === x.item.id); if (!it) return;
      // الفرق بيتضاف على الرصيد الحالى — كده البيع اللى حصل بعد العد محسوب
      /* 🐛 V19.9.2: لو العجز أكبر من الموجود دلوقتى (اتباع بعد العد)، الكمية كانت
         بتتقص على صفر بس الخسارة تتسجل بالعجز كله — فقيمة المخزن تختلف عن الخسارة.
         دلوقتى العجز اللى بيتسجّل = اللى اتشال فعلاً من المخزن. */
      const cur = Math.max(0, it.qty || 0);
      const diff = x.diff < 0 ? Math.max(x.diff, -cur) : x.diff;
      if (Math.abs(diff) < 0.001) return;
      it.qty = Units._r(cur + diff, 3);
      S.inbound.push({ name: it.name, itemId: it.id, qty: diff, price: it.buyPrice || 0, date: now, source: 'stockCount', ref: sc.id, by: Auth.userName() });
      // 🗑️ العجز خسارة والزيادة بترجّع — سطر "خسائر الهالك وعجز الجرد" فى الأرباح
      const reason = (sc.reasons || {})[it.id] || '';
      if (typeof Wastage !== 'undefined') Wastage.record({ kind: diff < 0 ? 'countShort' : 'countOver', itemId: it.id, name: it.name, unit: it.unit,
        qty: -diff, cost: it.buyPrice || 0, reason: diff < 0 ? (reason || 'عجز جرد') : (reason || 'زيادة جرد'), note: `جرد رقم ${sc.id}`, ref: sc.id, date: now });
      changed++;
    });
    const sv = D.filter(x => x.diff < 0).reduce((a, x) => a + x.value, 0), ov = D.filter(x => x.diff > 0).reduce((a, x) => a + x.value, 0);
    Object.assign(sc, { status: 'approved', approvedAt: now, approvedBy: Auth.userName(), zeroUncounted: zero,
      result: { changed, shortValue: Math.round(-sv * 100) / 100, overValue: Math.round(ov * 100) / 100,
                lines: D.filter(x => Math.abs(x.diff) > 0.001).map(x => ({ id: x.item.id, name: x.item.name, sys: x.sys, counted: x.counted, diff: x.diff, value: x.value })) } });
    Core.log('اعتماد جرد', `${StockCount.scopeLabel(sc)}: ${changed} صنف اتظبط • عجز ${Explain.money(-sv)} • زيادة ${Explain.money(ov)}`);
    Core.save();
    if (typeof Layaway !== 'undefined') Layaway.onStockArrived(D.filter(x => x.diff > 0).map(x => x.item.id));
    StockCount.close();
    UI.toast(`✅ الجرد اتعتمد — ${changed} صنف اتظبط`, 'success');
    if (typeof InventoryModule !== 'undefined' && document.querySelector('#page-inventory.active')) InventoryModule.render();
    return sc;
  },

  printReport: (scId) => {
    const sc = StockCount._get(scId); if (!sc) return;
    const D = sc.result ? sc.result.lines.map(l => ({ item: Core.get().inventory.find(i => i.id === l.id) || { name: l.name, unit: '' }, ...l }))
                        : StockCount.diffs(sc, !!StockCount._zero).filter(x => Math.abs(x.diff) > 0.001);
    const fq = (i, q) => Units.fmtQty(Object.assign({}, i, { qty: Math.abs(q) }));
    const M = Explain.money;
    const body = `${PrintKit.header('تقرير فروق الجرد', `<div><b>النطاق:</b> ${UI.esc(StockCount.scopeLabel(sc))}</div><div><b>التاريخ:</b> ${UI.esc(Explain.date(sc.createdAt))}</div>`)}
      <table class="pk" style="margin-top:14px;"><thead><tr><th style="text-align:right">الصنف</th><th>السيستم</th><th>اتعد</th><th>الفرق</th><th>قيمته</th></tr></thead>
      <tbody>${D.map(x => `<tr><td class="pk-desc"><b>${UI.esc(x.item.name || x.name)}</b></td><td class="pk-num">${UI.esc(fq(x.item, x.sys))}</td><td class="pk-num">${UI.esc(fq(x.item, x.counted))}</td>
        <td class="pk-num ${x.diff < 0 ? 'owe' : 'cred'}">${x.diff < 0 ? 'ناقص' : 'زيادة'} ${UI.esc(fq(x.item, x.diff))}</td><td class="pk-num ${x.diff < 0 ? 'owe' : 'cred'}">${M(Math.abs(x.value))}</td></tr>`).join('') || '<tr><td colspan="5" style="text-align:center;">مفيش فروق</td></tr>'}</tbody></table>
      <div class="pk-sign"><div>اللى عدّ</div><div>المدير</div></div>`;
    PrintKit.print(body, { title: 'فروق الجرد' });
  }
};

if (typeof window !== 'undefined') window.StockCount = StockCount;
