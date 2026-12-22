/* ============================================================
   item-form.js — إضافة/تعديل صنف (خطوات للمبتدئ + شاشة واحدة للمحترف)
   ============================================================
   🧭 وضع المبتدئ: سؤال واحد فى كل شاشة بزراير كبيرة:
       1. اسم الصنف إيه؟
       2. بتبيعه إزاى؟        🧩 قطعة  ⚖️ كيلو  📦 كرتونة …
       3. بكام؟                شراء + بيع + "هتكسب كذا"
       4. عندك منه دلوقتى؟     أيوه (كام؟) / لأ
       5. ✅ ملخص وحفظ        (والخيارات الزيادة مقفولة تحت)
   ⚡ وضع المحترف: كل الخانات فى شاشة واحدة.

   الوضع بيتحدد من الإعدادات (uiMode) وفى زرار تحويل جوه النافذة.
   ============================================================ */
'use strict';

const ItemForm = {
  _st: null,

  mode: () => (Core.get().settings.uiMode === 'pro' ? 'pro' : 'simple'),

  /* ============================================================
     ▶️ open(itemId?, opts) — جديد لو مفيش id
     opts.name: اسم مبدئى (من البحث مثلاً) — opts.onSaved(item)
     ============================================================ */
  open: (itemId, opts) => {
    opts = opts || {};
    if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageInventory')) {
      return UI.toast('مالكش صلاحية إضافة أو تعديل الأصناف', 'error');
    }
    const S = Core.get();
    const it = itemId ? S.inventory.find(i => i.id === itemId) : null;
    ItemForm._st = {
      id: it ? it.id : null,
      step: 1,
      mode: ItemForm.mode(),
      onSaved: opts.onSaved || null,
      d: it ? {
        name: it.name, category: it.category || '', unit: Units.baseName(it),
        packs: (it.units || []).map(u => ({ name: u.name, factor: u.factor, price: u.price || '', barcode: u.barcode || '' })),
        buyPrice: it.buyPrice || '', buyPer: 'base', sellPrice: it.sellPrice || '',
        openPrice: !!it.openPrice, minPrice: it.minPrice || '', minQty: it.minQty != null ? it.minQty : 5,
        barcode: it.barcode || '', hasStock: (it.qty || 0) > 0, qty: it.qty || 0, qtyPer: 'base', qtyBy: { base: it.qty || 0 }, _oldQty: it.qty || 0, addCost: '',
        suppliers: (it.suppliers || []).slice()
      } : {
        name: opts.name || '', category: '', unit: 'قطعة', packs: [],
        buyPrice: '', buyPer: 'base', sellPrice: '', openPrice: false, minPrice: '', minQty: 5,
        barcode: opts.barcode || '', hasStock: false, qty: '', qtyPer: 'base', qtyBy: {}, addCost: '', suppliers: opts.supplierId ? [opts.supplierId] : []
      }
    };
    ItemForm._paint();
  },

  close: () => { document.getElementById('itemFormModal')?.remove(); ItemForm._st = null; },

  /* ---------- قراءة الخانات المرسومة فى الحالة ---------- */
  _read: () => {
    const st = ItemForm._st; if (!st) return;
    const d = st.d;
    const v = (id) => { const el = document.getElementById(id); return el ? el.value : undefined; };
    const c = (id) => { const el = document.getElementById(id); return el ? el.checked : undefined; };
    [['if_name', 'name'], ['if_cat', 'category'], ['if_buy', 'buyPrice'], ['if_sell', 'sellPrice'],
     ['if_minprice', 'minPrice'], ['if_minqty', 'minQty'], ['if_barcode', 'barcode'], ['if_qty', 'qty'],
     ['if_buyper', 'buyPer'], ['if_qtyper', 'qtyPer'], ['if_unit_custom', '_unitCustom']].forEach(([id, k]) => {
      const x = v(id); if (x !== undefined) d[k] = x;
    });
    const op = c('if_open'); if (op !== undefined) d.openPrice = op;
    // 🗃️ الكمية بكل وحدة (كام كرتونة + كام علبة…)
    const boxes = document.querySelectorAll('.if-stk');
    if (boxes.length) { d.qtyBy = {}; boxes.forEach(b => { d.qtyBy[b.dataset.k] = b.value; }); d.qty = ItemForm._stockBase(); d.qtyPer = 'base'; if (d.qty > 0) d.hasStock = true; }
    const ac = v('if_addcost'); if (ac !== undefined) d.addCost = ac;
    document.querySelectorAll('.if-pack').forEach((row, i) => {
      if (!d.packs[i]) return;
      d.packs[i].name = row.querySelector('.if-pk-name').value;
      d.packs[i].factor = row.querySelector('.if-pk-factor').value;
      d.packs[i].price = row.querySelector('.if-pk-price').value;
      d.packs[i].barcode = row.querySelector('.if-pk-bc').value;
    });
    const sup = document.getElementById('if_sup');
    if (sup) d.suppliers = [...sup.selectedOptions].map(o => parseInt(o.value)).filter(Boolean);
  },

  /* تحويل سعر/كمية من وحدة مختارة للأساسية */
  _toBase: (val, per) => {
    const d = ItemForm._st.d;
    const n = parseFloat(val) || 0;
    if (per === 'base' || !per) return n;
    const p = d.packs[parseInt(per)];
    return p ? n * (parseFloat(p.factor) || 1) : n;
  },
  _baseCost: () => { const d = ItemForm._st.d; const per = d.buyPer; const n = parseFloat(d.buyPrice) || 0;
    if (per === 'base' || !per) return n; const p = d.packs[parseInt(per)]; return p ? n / (parseFloat(p.factor) || 1) : n; },

  /* 🗃️ مجموع الكمية بالوحدة الأساسية من خانات كل وحدة */
  _stockBase: () => {
    const d = ItemForm._st.d, q = d.qtyBy || {};
    let t = parseFloat(q.base) || 0;
    d.packs.forEach((p, i) => { t += (parseFloat(q[i]) || 0) * (parseFloat(p.factor) || 0); });
    return Units._r(t, 3);
  },
  _stockBoxesHTML: (label) => {
    const st = ItemForm._st, d = st.d, q = d.qtyBy || {};
    const packs = d.packs.map((p, i) => ({ p, i })).filter(x => x.p.name && parseFloat(x.p.factor) > 0)
      .sort((a, b) => (parseFloat(b.p.factor) || 0) - (parseFloat(a.p.factor) || 0));
    const box = (k, name, hint) => `<div style="flex:1;min-width:110px;"><label class="form-label" style="font-size:12px;">كام ${UI.esc(name)}${hint ? ` <span style="color:var(--text-secondary);font-weight:600;">(${hint})</span>` : ''}</label>
      <input class="form-input if-stk" data-k="${k}" type="number" min="0" step="any" style="font-size:17px;text-align:center;font-weight:800;" value="${UI.esc(q[k] != null && q[k] !== '' ? q[k] : 0)}" onfocus="this.select()" oninput="ItemForm._read();ItemForm._stockHint()"></div>`;
    const costBox = st.id ? `<div style="margin-top:8px;"><label class="form-label" style="font-size:12px;">💰 تكلفة ال${UI.esc(d.unit)} للكمية الزيادة (اختيارى)</label>
      <input id="if_addcost" class="form-input" type="number" min="0" step="any" value="${UI.esc(d.addCost || '')}" placeholder="فاضى = متوسط التكلفة الحالى ${UI.esc(Explain.money(Core.get().inventory.find(i => i.id === st.id)?.buyPrice || 0))}"></div>` : '';
    return `${label ? `<label class="form-label">${label}</label>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap;">${packs.map(x => box(x.i, x.p.name, `فيها ${x.p.factor} ${d.unit}`)).join('')}${box('base', d.unit || 'قطعة', packs.length ? 'فرط' : '')}</div>
      <div id="if_stk_total" style="margin-top:6px;font-weight:800;font-size:13.5px;color:#15803d;">${ItemForm._stockText()}</div>${costBox}`;
  },
  _stockText: () => {
    const st = ItemForm._st, d = st.d, t = ItemForm._stockBase();
    const diff = st.id ? Units._r(t - (d._oldQty || 0), 3) : 0;
    return `= ${UI.qty(t)} ${UI.esc(d.unit || 'قطعة')}` + (st.id && Math.abs(diff) > 0.0005 ? ` (${diff > 0 ? 'زيادة' : 'نقص'} ${UI.qty(Math.abs(diff))})` : '');
  },
  _stockHint: () => { const el = document.getElementById('if_stk_total'); if (el) el.innerHTML = ItemForm._stockText(); },

  /* ☑️ وحدات البيع الأكبر — بتعلّم عليها */
  _packChecks: () => {
    const d = ItemForm._st.d;
    const have = (n) => d.packs.findIndex(p => p.name === n);
    return `<div style="display:flex;flex-wrap:wrap;gap:8px;">${Units.PACKS.filter(p => p.name !== d.unit).map(p => {
      const on = have(p.name) >= 0;
      return `<label style="display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:10px;cursor:pointer;font-weight:800;border:2px solid ${on ? '#16a34a' : 'var(--border,#e5e7eb)'};background:${on ? 'rgba(22,163,74,.08)' : 'transparent'};">
        <input type="checkbox" ${on ? 'checked' : ''} onchange="ItemForm.togglePack('${p.name}',${p.factor},this.checked)"> ${p.name}</label>`;
    }).join('')}</div>`;
  },
  togglePack: (name, factor, on) => {
    ItemForm._read();
    const d = ItemForm._st.d, i = d.packs.findIndex(p => p.name === name);
    if (on && i < 0) d.packs.push({ name, factor, price: '', barcode: '' });
    if (!on && i >= 0) { d.packs.splice(i, 1); d.qtyBy = {}; }
    ItemForm._paint();
  },

  /* ---------- الرسم ---------- */
  _paint: () => {
    const st = ItemForm._st; if (!st) return;
    document.getElementById('itemFormModal')?.remove();
    const m = document.createElement('div');
    m.id = 'itemFormModal';
    m.style.cssText = 'position:fixed;inset:0;z-index:2147483500;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.5);padding:14px;';
    const body = st.mode === 'pro' ? ItemForm._proHTML() : ItemForm._stepHTML();
    m.innerHTML = `
      <div style="background:var(--bg-surface,#fff);color:var(--text-primary,#111);border-radius:16px;width:min(640px,100%);max-height:94vh;display:flex;flex-direction:column;overflow:hidden;direction:rtl;box-shadow:0 24px 70px rgba(0,0,0,.35);">
        <div style="display:flex;align-items:center;gap:10px;padding:12px 16px;background:linear-gradient(90deg,#16a34a,#22c55e);color:#fff;">
          <span style="font-size:24px;">${st.id ? '✏️' : '➕'}</span>
          <div style="flex:1;font-weight:900;font-size:17px;">${st.id ? 'تعديل صنف' : 'صنف جديد'}</div>
          <button onclick="ItemForm.switchMode()" title="تبديل طريقة العرض"
            style="background:rgba(255,255,255,.2);border:none;color:#fff;border-radius:8px;padding:4px 10px;font-weight:800;cursor:pointer;font-family:inherit;font-size:12px;">
            ${st.mode === 'pro' ? '🧭 خطوات' : '⚡ شاشة واحدة'}</button>
          <button data-esc onclick="ItemForm.close()" style="background:transparent;border:none;color:#fff;font-size:22px;cursor:pointer;">✕</button>
        </div>
        <div style="padding:16px;overflow:auto;flex:1;">${body}</div>
      </div>`;
    document.body.appendChild(m);
    setTimeout(() => {
      const f = m.querySelector('input:not([type=checkbox]):not([readonly])');
      if (f) f.focus();
    }, 40);
  },

  switchMode: () => {
    ItemForm._read();
    const st = ItemForm._st;
    st.mode = st.mode === 'pro' ? 'simple' : 'pro';
    Core.get().settings.uiMode = st.mode;
    Core.save();
    ItemForm._paint();
  },

  /* ---------- مكوّنات صغيرة ---------- */
  _big: (label, onclick, active, sub) => `
    <button type="button" onclick="${onclick}"
      style="flex:1;min-width:120px;padding:16px 10px;border-radius:14px;cursor:pointer;font-family:inherit;
             border:2.5px solid ${active ? '#16a34a' : 'var(--border,#e5e7eb)'};background:${active ? 'rgba(22,163,74,.1)' : 'var(--bg-elevated,#f8fafc)'};
             color:inherit;font-weight:900;font-size:16px;">${label}${sub ? `<div style="font-size:11.5px;font-weight:600;color:var(--text-secondary);margin-top:3px;">${sub}</div>` : ''}</button>`,

  _q: (t, sub) => `<div style="font-size:20px;font-weight:900;margin-bottom:4px;">${t}</div>${sub ? `<div style="font-size:13px;color:var(--text-secondary);margin-bottom:14px;line-height:1.7;">${sub}</div>` : '<div style="height:10px"></div>'}`,

  _nav: (back, nextLabel, nextFn) => `
    <div style="display:flex;gap:8px;margin-top:18px;">
      ${back ? '<button class="btn btn-secondary" style="flex:1;" onclick="ItemForm.back()">→ رجوع</button>' : ''}
      <button class="btn btn-primary" style="flex:2;font-weight:900;font-size:16px;padding:12px;" onclick="${nextFn || 'ItemForm.next()'}">${nextLabel || 'التالى ←'}</button>
    </div>`,

  _dots: () => {
    const st = ItemForm._st;
    return `<div style="display:flex;gap:6px;justify-content:center;margin-bottom:14px;">${[1, 2, 3, 4, 5].map(i =>
      `<span style="width:${i === st.step ? 26 : 8}px;height:8px;border-radius:8px;background:${i <= st.step ? '#16a34a' : 'var(--border,#e5e7eb)'};transition:width .2s;"></span>`).join('')}</div>`;
  },

  _unitButtons: () => {
    const d = ItemForm._st.d;
    const isCustom = !Units.BASE.some(b => b.name === d.unit);
    return `<div style="display:flex;flex-wrap:wrap;gap:8px;">
      ${Units.BASE.slice(0, 5).map(b => ItemForm._big(`${b.icon} ${b.name}`, `ItemForm.setUnit('${b.name}')`, d.unit === b.name,
        b.weighted ? 'ينفع ربع ونص' : '')).join('')}
      ${ItemForm._big('✍️ غير كده', "ItemForm.setUnit('__custom')", isCustom)}
    </div>
    ${isCustom ? `<input id="if_unit_custom" class="form-input mt-2" placeholder="اسم الوحدة (مثلاً: شيكارة، رول…)" value="${UI.esc(d._unitCustom || (isCustom ? d.unit : ''))}" oninput="ItemForm._st.d.unit=this.value">` : ''}`;
  },

  _packsHTML: () => {
    const d = ItemForm._st.d;
    const base = UI.esc(d.unit || 'قطعة');
    return `
      ${d.packs.map((p, i) => `
        <div class="if-pack" style="display:grid;grid-template-columns:1.2fr .8fr 1fr 1.2fr auto;gap:6px;align-items:end;margin-bottom:6px;">
          <div><label class="form-label" style="font-size:11px;">الوحدة</label><input class="form-input if-pk-name" value="${UI.esc(p.name)}" placeholder="كرتونة"></div>
          <div><label class="form-label" style="font-size:11px;">فيها كام ${base}</label><input class="form-input if-pk-factor" type="number" min="0.001" step="any" value="${UI.esc(p.factor)}"></div>
          <div><label class="form-label" style="font-size:11px;">سعر بيعها</label><input class="form-input if-pk-price" type="number" min="0" step="any" value="${UI.esc(p.price)}" placeholder="تلقائى"></div>
          <div><label class="form-label" style="font-size:11px;">باركودها (اختيارى)</label><input class="form-input if-pk-bc" value="${UI.esc(p.barcode)}"></div>
          <button class="btn btn-danger btn-sm" title="شيل" onclick="ItemForm.rmPack(${i})">✕</button>
        </div>`).join('')}
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px;">
        <button type="button" class="btn btn-secondary btn-sm" onclick="ItemForm.addPack('',1)">➕ وحدة تانية مش فى القايمة</button>
      </div>
      <div style="font-size:11.5px;color:var(--text-secondary);margin-top:6px;">💡 سعر الكرتونة لو سبته فاضى = سعر ال${base} × العدد. عادةً بيبقى أرخص شوية.</div>`;
  },

  _perSelect: (id, val) => {
    const d = ItemForm._st.d;
    if (!d.packs.length) return `<input type="hidden" id="${id}" value="base">`;
    return `<select id="${id}" class="form-select" style="max-width:150px;" onchange="ItemForm._read();ItemForm._profitHint()">
      <option value="base" ${val === 'base' ? 'selected' : ''}>لل${UI.esc(d.unit)}</option>
      ${d.packs.map((p, i) => p.name ? `<option value="${i}" ${String(val) === String(i) ? 'selected' : ''}>لل${UI.esc(p.name)}</option>` : '').join('')}
    </select>`;
  },

  /* 💰 V10: جدول سعر لكل وحدة (شراء • بيع • مكسب) */
  _priceTableHTML: () => {
    const d = ItemForm._st.d, bc = ItemForm._baseCost();
    const rows = [{ k: 'base', name: d.unit || 'قطعة', f: 1, sell: d.sellPrice }]
      .concat(d.packs.map((p, i) => ({ k: i, name: p.name, f: parseFloat(p.factor) || 0, sell: p.price })).filter(r => r.name && r.f > 0));
    const inp = 'type="number" min="0" step="any" style="text-align:center;font-weight:800;" onfocus="this.select()"';
    return `<input type="hidden" id="if_buyper" value="base">
      <div class="table-wrapper"><table><thead><tr><th>الوحدة</th><th>💰 بتشتريها بكام</th><th>🏷️ بتبيعها بكام</th><th>💚 هتكسب</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td><b>${UI.esc(r.name)}</b>${r.k !== 'base' ? `<div style="font-size:11px;color:var(--text-secondary);">فيها ${r.f} ${UI.esc(d.unit)}</div>` : ''}</td>
        <td>${r.k === 'base' ? `<input id="if_buy" class="form-input" ${inp} value="${UI.esc(bc ? Units._r(bc, 4) : 0)}" oninput="ItemForm._buyRow('base',this.value)">`
                             : `<input class="form-input if-ub" ${inp} data-i="${r.k}" value="${UI.esc(bc ? Units._r(bc * r.f, 2) : 0)}" oninput="ItemForm._buyRow(${r.k},this.value)">`}</td>
        <td>${r.k === 'base' ? `<input id="if_sell" class="form-input" ${inp} value="${UI.esc(d.sellPrice || 0)}" oninput="ItemForm._read();ItemForm._rowProfit()">`
                             : `<input class="form-input if-us" ${inp} data-i="${r.k}" value="${UI.esc(r.sell || 0)}" oninput="ItemForm._sellRow(${r.k},this.value)">`}</td>
        <td id="if_pr_${r.k}" style="text-align:center;font-weight:800;">${ItemForm._rowProfitText(r.k)}</td></tr>`).join('')}
      </tbody></table></div>
      <div style="font-size:11.5px;color:var(--text-secondary);margin-top:6px;">💡 سعر بيع الكرتونة لو سبته 0 = سعر ال${UI.esc(d.unit)} × العدد. عادةً بيبقى أرخص شوية.</div>`;
  },
  _buyRow: (k, val) => {
    const d = ItemForm._st.d, n = parseFloat(val) || 0;
    const f = k === 'base' ? 1 : (parseFloat((d.packs[k] || {}).factor) || 1);
    d.buyPrice = Units._r(n / f, 4); d.buyPer = 'base';
    const b = document.getElementById('if_buy'); if (b && k !== 'base') b.value = d.buyPrice;
    document.querySelectorAll('.if-ub').forEach(el => { const i = +el.dataset.i; if (i !== k) el.value = Units._r(d.buyPrice * (parseFloat(d.packs[i].factor) || 1), 2); });
    ItemForm._rowProfit();
  },
  _sellRow: (i, val) => { const p = ItemForm._st.d.packs[i]; if (p) p.price = (parseFloat(val) || 0) > 0 ? val : ''; ItemForm._rowProfit(); },
  _rowProfitText: (k) => {
    const d = ItemForm._st.d, bc = ItemForm._baseCost();
    const f = k === 'base' ? 1 : (parseFloat((d.packs[k] || {}).factor) || 1);
    const sell = k === 'base' ? (parseFloat(d.sellPrice) || 0) : ((parseFloat((d.packs[k] || {}).price) || 0) || (parseFloat(d.sellPrice) || 0) * f);
    if (!bc || !sell) return '—';
    const diff = Units._r(sell - bc * f, 2);
    return diff >= 0 ? `<span style="color:#15803d;">${UI.cur(diff)}</span>` : `<span style="color:#b91c1c;">⚠️ خسارة ${UI.cur(-diff)}</span>`;
  },
  _rowProfit: () => { ['base'].concat(ItemForm._st.d.packs.map((_, i) => i)).forEach(k => { const el = document.getElementById('if_pr_' + k); if (el) el.innerHTML = ItemForm._rowProfitText(k); }); },

  _profitHTML: () => `<div id="if_profit" style="margin-top:10px;padding:10px 12px;border-radius:10px;background:var(--bg-elevated);font-weight:800;font-size:14px;">${ItemForm._profitText()}</div>`,

  _profitText: () => {
    const d = ItemForm._st.d;
    if (d.openPrice) return '🔓 السعر مفتوح — بيتكتب وقت البيع';
    const cost = ItemForm._baseCost(), sell = parseFloat(d.sellPrice) || 0;
    if (!cost || !sell) return '✍️ اكتب سعر الشراء والبيع وهقولك هتكسب كام';
    const diff = sell - cost;
    const qtyU = UI.esc(d.unit || 'قطعة');
    return diff >= 0
      ? `💚 هتكسب <strong>${UI.cur(Units._r(diff))}</strong> فى ال${qtyU}`
      : `⚠️ سعر البيع أقل من الشراء — هتخسر ${UI.cur(Units._r(-diff))} فى ال${qtyU}`;
  },
  _profitHint: () => { const el = document.getElementById('if_profit'); if (el) el.innerHTML = ItemForm._profitText(); },

  _extrasHTML: () => {
    const d = ItemForm._st.d;
    const S = Core.get();
    const sups = (S.customers || []).filter(c => c.type === 'الموردين');
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label class="form-label">🏷️ الباركود (اختيارى)</label>
          <div style="display:flex;gap:6px;">
            <input id="if_barcode" class="form-input" value="${UI.esc(d.barcode)}" placeholder="امسح أو اكتب — أو سيبه فاضى" style="direction:ltr;">
            <button type="button" class="btn btn-secondary" title="يعمل باركود داخلى للصنف" onclick="ItemForm.genBarcode()">🏷️ كوّد</button>
          </div>
        </div>
        <div><label class="form-label">📂 الفئة (اختيارى)</label><input id="if_cat" class="form-input" value="${UI.esc(d.category)}" placeholder="مثلاً: منظفات" list="if_cats">
          <datalist id="if_cats">${[...new Set((S.inventory || []).map(i => i.category).filter(Boolean))].map(c => `<option value="${UI.esc(c)}">`).join('')}</datalist></div>
        <div><label class="form-label">⚠️ نبّهنى لما المخزون يقل عن</label><input id="if_minqty" class="form-input" type="number" min="0" step="any" value="${UI.esc(d.minQty)}"></div>
        <div><label class="form-label">🔒 أقل سعر بيع مسموح (اختيارى)</label><input id="if_minprice" class="form-input" type="number" min="0" step="any" value="${UI.esc(d.minPrice)}" placeholder="الأقل منه محتاج كود المدير"></div>
        ${sups.length ? `<div class="md:col-span-2"><label class="form-label">🚚 الموردين اللى بيجيبوه (اختيارى — اضغط Ctrl لأكتر من واحد)</label>
          <select id="if_sup" class="form-select" multiple size="${Math.min(4, sups.length)}">${sups.map(s => `<option value="${s.id}" ${d.suppliers.includes(s.id) ? 'selected' : ''}>${UI.esc(s.name)}</option>`).join('')}</select></div>` : ''}
      </div>`;
  },

  /* ============================================================
     🧭 الخطوات
     ============================================================ */
  _stepHTML: () => {
    const st = ItemForm._st, d = st.d;
    const dots = ItemForm._dots();
    if (st.step === 1) return dots + ItemForm._q('اسم الصنف إيه؟', 'اكتبه زى ما بتقوله للزبون — مثلاً: زيت عباد 1 لتر') +
      `<input id="if_name" class="form-input" style="font-size:18px;padding:14px;" value="${UI.esc(d.name)}" onkeydown="if(event.key==='Enter')ItemForm.next()">` +
      ItemForm._nav(false);

    if (st.step === 2) return dots + ItemForm._q(`بتبيع "${UI.esc(d.name)}" إزاى؟`, 'اختار الوحدة اللى بتعدّ بيها المخزن') +
      ItemForm._unitButtons() +
      `<div style="margin-top:16px;font-weight:900;">📦 وبتبيعه كمان بـ: <span style="font-weight:600;font-size:12px;color:var(--text-secondary);">(علّم على اللى بتبيع بيه — وعدّل العدد تحت)</span></div>
       <div style="margin-top:8px;">${ItemForm._packChecks()}</div>
       ${d.packs.length ? `<div style="margin-top:10px;">${ItemForm._packsHTML()}</div>` : `<div style="margin-top:8px;"><button type="button" class="btn btn-secondary btn-sm" onclick="ItemForm.addPack('',1)">➕ وحدة تانية مش موجودة</button></div>`}` +
      ItemForm._nav(true);

    if (st.step === 3 && d.packs.some(p => p.name && parseFloat(p.factor) > 0) && !d.openPrice) return dots + ItemForm._q('بتشتريه بكام وبتبيعه بكام؟', 'كل وحدة ليها سعرها — اكتب شراء وحدة واحدة والباقى بيتحسب لوحده') +
      ItemForm._priceTableHTML() +
      `<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-weight:700;cursor:pointer;">
        <input type="checkbox" id="if_open" ${d.openPrice ? 'checked' : ''} onchange="ItemForm._read();ItemForm._paint()"> 🔓 مالوش سعر ثابت — السعر يتكتب وقت البيع</label>` + ItemForm._nav(true);

    if (st.step === 3) return dots + ItemForm._q('بتشتريه بكام وبتبيعه بكام؟') +
      `<div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div><label class="form-label">💰 بتشتريه بكام</label>
          <div style="display:flex;gap:6px;"><input id="if_buy" class="form-input" type="number" min="0" step="any" style="font-size:17px;" value="${UI.esc(d.buyPrice)}" oninput="ItemForm._read();ItemForm._profitHint()">${ItemForm._perSelect('if_buyper', d.buyPer)}</div></div>
        <div><label class="form-label">🏷️ بتبيع ال${UI.esc(d.unit)} بكام</label>
          <input id="if_sell" class="form-input" type="number" min="0" step="any" style="font-size:17px;" value="${UI.esc(d.sellPrice)}" ${d.openPrice ? 'disabled' : ''} oninput="ItemForm._read();ItemForm._profitHint()"></div>
      </div>
      <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-weight:700;cursor:pointer;">
        <input type="checkbox" id="if_open" ${d.openPrice ? 'checked' : ''} onchange="ItemForm._read();ItemForm._paint()"> 🔓 مالوش سعر ثابت — السعر يتكتب وقت البيع</label>` +
      ItemForm._profitHTML() + ItemForm._nav(true);

    if (st.step === 4) return dots + ItemForm._q(`عندك منه دلوقتى؟`, 'لو لسه هتشتريه سيبها "لأ" — هتدخل الكمية مع فاتورة الشراء') +
      `<div style="display:flex;gap:8px;">${ItemForm._big('✅ أيوه عندى', 'ItemForm.setStock(true)', d.hasStock)}${ItemForm._big('❌ لأ لسه', 'ItemForm.setStock(false)', !d.hasStock)}</div>
       ${d.hasStock ? `<div style="margin-top:12px;">${ItemForm._stockBoxesHTML('🗃️ الكمية اللى عندك (رصيد أول المخزن)')}</div>` : ''}` +
      ItemForm._nav(true);

    // 5 — ملخص
    return dots + ItemForm._q('✅ تمام كده؟') + `
      <div style="background:var(--bg-elevated);border-radius:12px;padding:14px;line-height:2;font-size:14.5px;">
        ${ItemForm._summary()}
      </div>
      <details style="margin-top:12px;"><summary style="cursor:pointer;font-weight:800;">⚙️ خيارات زيادة (باركود، فئة، تنبيه نقص، مورد…)</summary>
        <div style="margin-top:10px;">${ItemForm._extrasHTML()}</div></details>` +
      ItemForm._nav(true, st.id ? '💾 حفظ التعديل' : '💾 حفظ الصنف', 'ItemForm.save()');
  },

  _summary: () => {
    const d = ItemForm._st.d;
    const packs = d.packs.filter(p => p.name && parseFloat(p.factor) > 0);
    const qtyTxt = d.hasStock && ItemForm._stockBase() > 0
      ? `${UI.qty(ItemForm._stockBase())} ${UI.esc(d.unit)}` : 'مفيش (هيتضاف مع الشراء)';
    return `
      📦 <strong>${UI.esc(d.name)}</strong><br>
      📏 بيتباع بال${UI.esc(d.unit)}${packs.length ? ' وكمان: ' + packs.map(p => `${UI.esc(p.name)} (${p.factor} ${UI.esc(d.unit)})`).join('، ') : ''}<br>
      💰 الشراء: ${ItemForm._baseCost() ? UI.cur(Units._r(ItemForm._baseCost())) + ' لل' + UI.esc(d.unit) : '—'}
      &nbsp;•&nbsp; 🏷️ البيع: ${d.openPrice ? 'مفتوح' : (d.sellPrice ? UI.cur(d.sellPrice) + ' لل' + UI.esc(d.unit) : '—')}<br>
      🗃️ عندك: ${qtyTxt}`;
  },

  /* ============================================================
     ⚡ شاشة المحترف — كله مرة واحدة
     ============================================================ */
  _proHTML: () => {
    const st = ItemForm._st, d = st.d;
    return `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div class="md:col-span-2"><label class="form-label">📦 اسم الصنف *</label><input id="if_name" class="form-input" value="${UI.esc(d.name)}"></div>
      </div>
      <div style="margin-top:12px;"><label class="form-label">📏 الوحدة الأساسية (المخزون بيتعدّ بيها)</label>${ItemForm._unitButtons()}</div>
      <div style="margin-top:12px;"><label class="form-label">📦 وحدات بيع أكبر (اختيارى — علّم عليها)</label>${ItemForm._packChecks()}<div style="margin-top:8px;">${ItemForm._packsHTML()}</div></div>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-3" style="margin-top:12px;">
        <div><label class="form-label">💰 سعر الشراء</label>
          <div style="display:flex;gap:6px;"><input id="if_buy" class="form-input" type="number" min="0" step="any" value="${UI.esc(d.buyPrice)}" oninput="ItemForm._read();ItemForm._profitHint()">${ItemForm._perSelect('if_buyper', d.buyPer)}</div></div>
        <div><label class="form-label">🏷️ سعر بيع ال${UI.esc(d.unit)}</label>
          <input id="if_sell" class="form-input" type="number" min="0" step="any" value="${UI.esc(d.sellPrice)}" ${d.openPrice ? 'disabled' : ''} oninput="ItemForm._read();ItemForm._profitHint()"></div>
        <div class="md:col-span-2"><label style="display:flex;align-items:center;gap:8px;font-weight:700;cursor:pointer;">
          <input type="checkbox" id="if_open" ${d.openPrice ? 'checked' : ''} onchange="ItemForm._read();ItemForm._paint()"> 🔓 مالوش سعر ثابت — يتكتب وقت البيع</label></div>
      </div>
      <div style="margin-top:12px;">${ItemForm._stockBoxesHTML(st.id ? '🗃️ الكمية الحالية' : '🗃️ الكمية اللى عندك دلوقتى (رصيد أول المخزن)')}</div>
      ${ItemForm._profitHTML()}
      <div style="margin-top:14px;">${ItemForm._extrasHTML()}</div>
      <div style="display:flex;gap:8px;margin-top:16px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="ItemForm.close()">إلغاء</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;font-size:16px;" onclick="ItemForm.save()">${st.id ? '💾 حفظ التعديل' : '💾 حفظ الصنف'}</button>
      </div>`;
  },

  /* ============================================================
     🔘 الأحداث
     ============================================================ */
  next: () => {
    ItemForm._read();
    const st = ItemForm._st, d = st.d;
    if (st.step === 1) {
      if (!String(d.name || '').trim()) return UI.toast('اكتب اسم الصنف', 'error');
      const dup = Core.get().inventory.find(i => i.name.trim() === d.name.trim() && i.id !== st.id);
      if (dup) return UI.toast(`"${d.name}" موجود فعلاً — عدّله من قايمة الأصناف`, 'error');
    }
    if (st.step === 2 && !String(d.unit || '').trim()) return UI.toast('اختار الوحدة', 'error');
    if (st.step === 3 && !d.openPrice && !(parseFloat(d.sellPrice) > 0)) return UI.toast('اكتب سعر البيع — أو علّم "مالوش سعر ثابت"', 'error');
    st.step = Math.min(5, st.step + 1);
    ItemForm._paint();
  },
  back: () => { ItemForm._read(); ItemForm._st.step = Math.max(1, ItemForm._st.step - 1); ItemForm._paint(); },

  setUnit: (name) => {
    ItemForm._read();
    const d = ItemForm._st.d;
    if (name === '__custom') { d.unit = d._unitCustom || ''; d._forceCustom = true; }
    else d.unit = name;
    ItemForm._paint();
  },
  addPack: (name, factor) => { ItemForm._read(); ItemForm._st.d.packs.push({ name, factor, price: '', barcode: '' }); ItemForm._paint(); },
  rmPack: (i) => { ItemForm._read(); const d = ItemForm._st.d; const t = ItemForm._stockBase(); d.packs.splice(i, 1); d.qtyBy = { base: t }; ItemForm._paint(); },
  setStock: (v) => { ItemForm._read(); ItemForm._st.d.hasStock = v; ItemForm._paint(); },

  genBarcode: () => {
    const el = document.getElementById('if_barcode');
    if (!el) return;
    if (el.value.trim() && !UI.confirm('فى باركود مكتوب — تستبدله بباركود داخلى جديد؟')) return;
    el.value = Units.genBarcode();
    UI.toast('🏷️ اتعمل باركود داخلى للصنف', 'success');
  },

  /* ============================================================
     💾 الحفظ
     ============================================================ */
  save: async () => {
    ItemForm._read();
    const st = ItemForm._st, d = st.d;
    const S = Core.get();
    const name = String(d.name || '').trim();
    const unit = String(d.unit || '').trim() || 'قطعة';
    if (!name) return UI.toast('اسم الصنف مطلوب', 'error');
    if (S.inventory.find(i => i.name.trim() === name && i.id !== st.id)) return UI.toast('فى صنف بنفس الاسم', 'error');
    if (!d.openPrice && !(parseFloat(d.sellPrice) > 0)) return UI.toast('اكتب سعر البيع — أو علّم "مالوش سعر ثابت"', 'error');

    const packs = d.packs
      .map(p => ({ name: String(p.name || '').trim(), factor: parseFloat(p.factor) || 0, price: parseFloat(p.price) || 0, barcode: String(p.barcode || '').trim() }))
      .filter(p => p.name && p.factor > 0 && p.name !== unit);

    // الباركود: كل باركود لازم يبقى لصنف واحد بس
    const codes = [String(d.barcode || '').trim(), ...packs.map(p => p.barcode)].filter(Boolean);
    if (new Set(codes).size !== codes.length) return UI.toast('فى باركود متكرر جوه نفس الصنف', 'error');
    for (const c of codes) if (Units.barcodeTaken(c, st.id)) return UI.toast(`الباركود ${c} مستخدم لصنف تانى`, 'error');

    const baseCost = Units._r(ItemForm._baseCost(), 4);
    const baseQty = Units._r(d.hasStock || st.id ? ItemForm._stockBase() : 0, 3);
    const now = new Date().toISOString();
    const fields = {
      name, unit, units: packs, category: String(d.category || '').trim(),
      sellPrice: d.openPrice ? 0 : Units._r(d.sellPrice), openPrice: !!d.openPrice,
      minPrice: parseFloat(d.minPrice) || 0, minQty: d.minQty === '' ? 5 : (parseFloat(d.minQty) || 0),
      barcode: String(d.barcode || '').trim(), suppliers: d.suppliers || []
    };

    let item;
    if (st.id) {
      item = S.inventory.find(i => i.id === st.id);
      if (!item) return UI.toast('الصنف مش موجود', 'error');
      // ☁️ V20: تعديل السعر والنت فاصل ← كود المدير (لو صاحب المعرض محدّد كده)
      if (Math.abs((item.sellPrice || 0) - (fields.sellPrice || 0)) >= 0.01 &&
          typeof CloudGuard !== 'undefined' && !(await CloudGuard.need('priceChange', `تعديل سعر «${item.name}» من ${UI.cur(item.sellPrice || 0)} لـ ${UI.cur(fields.sellPrice || 0)}`))) return;
      const oldQty = item.qty || 0;
      Object.assign(item, fields);
      if (baseCost > 0) item.buyPrice = baseCost;
      if (Math.abs(baseQty - oldQty) > 0.0005) {
        const add = Units._r(baseQty - oldQty, 3), ac = parseFloat(d.addCost);
        // 💰 زيادة بتكلفة مكتوبة ← متوسط التكلفة يتحسب من جديد • فاضى ← نفس المتوسط
        if (add > 0 && ac > 0 && baseQty > 0) item.buyPrice = Units._r(((Math.max(0, oldQty) * (item.buyPrice || 0)) + add * ac) / baseQty, 4);
        S.inbound.push({ name, qty: add, price: add > 0 && ac > 0 ? ac : (item.buyPrice || 0), date: now, source: 'adjust', by: Auth.userName ? Auth.userName() : '' });
        item.qty = baseQty;
        Core.log('تعديل كمية', `${name}: ${UI.qty(oldQty)} ← ${UI.qty(baseQty)} ${unit}`);
      }
      Core.log('تعديل صنف', name);
    } else {
      if (!S.nextIds.item) S.nextIds.item = 1;
      item = Object.assign({ id: S.nextIds.item++, qty: 0, buyPrice: baseCost, createdAt: now }, fields);
      if (baseQty > 0) {
        item.qty = baseQty;
        S.inbound.push({ name, qty: baseQty, price: baseCost, date: now, source: 'opening', by: Auth.userName ? Auth.userName() : '' });
      }
      S.inventory.push(item);
      Core.log('صنف جديد', `${name} (${unit})`);
    }
    Core.save();
    if (typeof Layaway !== 'undefined' && item && item.qty > 0) setTimeout(() => Layaway.onStockArrived([item.id]), 50);
    UI.toast(st.id ? '✅ اتحفظ التعديل' : `✅ اتضاف "${name}"`, 'success');
    const cb = st.onSaved;
    ItemForm.close();
    if (cb) cb(item);
    if (typeof InventoryModule !== 'undefined' && document.getElementById('page-inventory')?.classList.contains('active')) InventoryModule.render();
    return item;
  }
};

if (typeof window !== 'undefined') window.ItemForm = ItemForm;
