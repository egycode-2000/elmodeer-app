/* ============================================================
   labels.js — طباعة الباركود (V10)
   ============================================================
   أول مرة البرنامج بيسأل: الطابعة إيه؟
     🧾 حرارى رول (استيكر لوحده — 40×30 أو 50×25 …)
     📄 استيكر A4 (صفحة ورق لزق مقسومة — 65 أو 40 أو 24 أو 21 فى الصفحة)
     ✂️ A4 عادى (بيتقص بالمقص — خطوط قص)
   وبيظبط نفسه على أساسها. كل استيكر: اسم الصنف + السعر + الباركود
   (+ اسم المعرض لو عاوز). الصنف اللى مالوش باركود بياخد باركود داخلى.

   الباركود بيترسم جوه البرنامج (من غير مكتبات ولا نت):
     EAN-13 للأكواد الداخلية (20…) وأى باركود 13 رقم سليم
     Code 128 لأى كود تانى
   ============================================================ */
'use strict';

const Labels = {
  /* ---------- رسم الباركود ---------- */
  _EAN_L: ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'],
  _EAN_G: ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'],
  _EAN_R: ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'],
  _EAN_P: ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'],
  _C128: ['212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313', '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111', '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412', '211214', '211232', '2331112'],

  isEAN13: (code) => /^\d{13}$/.test(code) && Units.ean13Check(code.slice(0, 12)) === parseInt(code[12]),

  /* "101001…" — 1 = خط أسود */
  encodeEAN13: (code) => {
    const d = code.split('').map(Number), par = Labels._EAN_P[d[0]];
    let s = '101';
    for (let i = 1; i <= 6; i++) s += (par[i - 1] === 'L' ? Labels._EAN_L : Labels._EAN_G)[d[i]];
    s += '01010';
    for (let i = 7; i <= 12; i++) s += Labels._EAN_R[d[i]];
    return s + '101';
  },

  encodeC128: (text) => {
    const vals = [104];   // Start B
    for (const ch of String(text)) {
      const c = ch.charCodeAt(0);
      vals.push(c >= 32 && c <= 127 ? c - 32 : 31);   // غير المدعوم ← "?"
    }
    let sum = vals[0];
    for (let i = 1; i < vals.length; i++) sum += vals[i] * i;
    vals.push(sum % 103, 106);
    let bits = '';
    vals.forEach(v => {
      const w = Labels._C128[v];
      for (let i = 0; i < w.length; i++) bits += (i % 2 === 0 ? '1' : '0').repeat(parseInt(w[i]));
    });
    return bits;
  },

  /* SVG بعرض وارتفاع بالمليمتر */
  svg: (code, wMM, hMM) => {
    code = String(code || '').trim();
    const ean = Labels.isEAN13(code);
    const bits = ean ? Labels.encodeEAN13(code) : Labels.encodeC128(code);
    const quiet = ean ? 9 : 10;
    const total = bits.length + quiet * 2;
    let rects = '', i = 0;
    while (i < bits.length) {
      if (bits[i] === '1') { let j = i; while (j < bits.length && bits[j] === '1') j++; rects += `<rect x="${i + quiet}" y="0" width="${j - i}" height="100"/>`; i = j; }
      else i++;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} 100" preserveAspectRatio="none" style="width:${wMM}mm;height:${hMM}mm;display:block;" shape-rendering="crispEdges">${rects}</svg>`;
  },

  /* ---------- الإعداد ---------- */
  THERMAL: [{ k: '40x30', w: 40, h: 30 }, { k: '50x25', w: 50, h: 25 }, { k: '38x25', w: 38, h: 25 }, { k: '50x30', w: 50, h: 30 }, { k: '58x40', w: 58, h: 40 }],
  SHEETS: [
    { k: '65', label: '65 فى الصفحة (38×21 مم)', cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.7, gx: 2.5, gy: 0 },
    { k: '40', label: '40 فى الصفحة (48×25 مم)', cols: 4, rows: 10, w: 48.5, h: 25.4, top: 21.5, left: 8, gx: 0, gy: 0 },
    { k: '24', label: '24 فى الصفحة (70×37 مم)', cols: 3, rows: 8, w: 70, h: 37, top: 0.5, left: 0, gx: 0, gy: 0 },
    { k: '21', label: '21 فى الصفحة (70×42 مم)', cols: 3, rows: 7, w: 70, h: 42.3, top: 0.5, left: 0, gx: 0, gy: 0 }
  ],

  cfg: () => {
    const S = Core.get();
    return Object.assign({ type: null, size: '40x30', sheet: '65', w: 40, h: 30, showName: true, showPrice: true, showShop: false, offTop: 0, offLeft: 0 }, S.settings.labels || {});
  },
  saveCfg: (patch) => { const S = Core.get(); S.settings.labels = Object.assign(Labels.cfg(), patch || {}); Core.save(); },

  _modal: (inner, w) => {
    document.getElementById('labelsModal')?.remove();
    const m = document.createElement('div');
    m.id = 'labelsModal'; m.className = 'modal-overlay'; m.style.zIndex = '99995';
    m.innerHTML = `<div class="login-card" style="max-width:${w || 620}px;width:min(${w || 620}px,96vw);text-align:right;max-height:95vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
  },
  close: () => document.getElementById('labelsModal')?.remove(),

  _big: (on, icon, title, sub, fn) => `<button type="button" onclick="${fn}" style="flex:1;min-width:160px;padding:14px 10px;border-radius:14px;cursor:pointer;font-family:inherit;color:inherit;
      border:2.5px solid ${on ? '#16a34a' : 'var(--border,#e5e7eb)'};background:${on ? 'rgba(22,163,74,.08)' : 'var(--bg-elevated,#f8fafc)'};">
      <div style="font-size:30px;">${icon}</div><div style="font-weight:900;font-size:15px;">${title}</div><div style="font-size:11.5px;color:var(--text-secondary);margin-top:3px;line-height:1.6;">${sub}</div></button>`,

  /* 🧭 أول مرة: الطابعة إيه؟ */
  setup: (after) => {
    Labels._after = after || Labels._after || null;
    const c = Labels.cfg();
    const sizeUI = c.type === 'thermal' ? `
        <label class="form-label">مقاس الاستيكر (عرض × طول بالمليمتر)</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          ${Labels.THERMAL.map(t => `<button class="btn btn-sm ${c.size === t.k ? 'btn-primary' : 'btn-secondary'}" onclick="Labels.saveCfg({size:'${t.k}',w:${t.w},h:${t.h}});Labels.setup()">${t.w}×${t.h}</button>`).join('')}
          <button class="btn btn-sm ${c.size === 'custom' ? 'btn-primary' : 'btn-secondary'}" onclick="Labels.saveCfg({size:'custom'});Labels.setup()">مقاس تانى</button>
        </div>
        ${c.size === 'custom' ? `<div style="display:flex;gap:6px;align-items:center;margin-bottom:8px;">عرض <input type="number" class="form-input form-input-sm" style="width:70px" value="${c.w}" onchange="Labels.saveCfg({w:parseFloat(this.value)||40})"> × طول <input type="number" class="form-input form-input-sm" style="width:70px" value="${c.h}" onchange="Labels.saveCfg({h:parseFloat(this.value)||30})"> مم</div>` : ''}`
      : c.type === 'sheet' ? `
        <label class="form-label">ورق الاستيكر فيه كام فى الصفحة؟ (مكتوب على علبة الورق)</label>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          ${Labels.SHEETS.map(t => `<button class="btn btn-sm ${c.sheet === t.k ? 'btn-primary' : 'btn-secondary'}" onclick="Labels.saveCfg({sheet:'${t.k}'});Labels.setup()">${t.label}</button>`).join('')}
        </div>
        <div style="display:flex;gap:6px;align-items:center;font-size:12.5px;margin-bottom:8px;">ظبط لو الطباعة جت مزحزحة: فوق <input type="number" step="0.5" class="form-input form-input-sm" style="width:64px" value="${c.offTop}" onchange="Labels.saveCfg({offTop:parseFloat(this.value)||0})"> مم • يمين <input type="number" step="0.5" class="form-input form-input-sm" style="width:64px" value="${c.offLeft}" onchange="Labels.saveCfg({offLeft:parseFloat(this.value)||0})"> مم</div>`
      : c.type === 'plain' ? `<div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:8px;">هيطبع 40 استيكر فى الصفحة (52×30 مم) بخطوط قص منقطة — قصّهم والزقهم بشريط لزق.</div>` : '';
    Labels._modal(`
      <div style="text-align:center;"><div style="font-size:38px;">🏷️</div><h3 style="font-size:19px;font-weight:900;margin:4px 0 12px;">طباعة الباركود — الطابعة اللى عندك إيه؟</h3></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        ${Labels._big(c.type === 'thermal', '🧾', 'طابعة حرارى رول', 'طابعة استيكرات (Xprinter وغيرها) — كل استيكر لوحده', "Labels.saveCfg({type:'thermal'});Labels.setup()")}
        ${Labels._big(c.type === 'sheet', '📄', 'ورق استيكر A4', 'طابعة عادية + ورق لزق مقسوم', "Labels.saveCfg({type:'sheet'});Labels.setup()")}
        ${Labels._big(c.type === 'plain', '✂️', 'A4 عادى', 'مفيش ورق لزق؟ بيطبع على ورق عادى وتقصّه', "Labels.saveCfg({type:'plain'});Labels.setup()")}
      </div>
      ${sizeUI}
      ${c.type ? `
      <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:13.5px;font-weight:700;margin-bottom:10px;">
        <label><input type="checkbox" ${c.showName ? 'checked' : ''} onchange="Labels.saveCfg({showName:this.checked})"> اسم الصنف</label>
        <label><input type="checkbox" ${c.showPrice ? 'checked' : ''} onchange="Labels.saveCfg({showPrice:this.checked})"> السعر</label>
        <label><input type="checkbox" ${c.showShop ? 'checked' : ''} onchange="Labels.saveCfg({showShop:this.checked})"> اسم المعرض</label>
      </div>
      <div style="display:flex;gap:8px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="Labels.testPage()">🖨️ صفحة تجربة</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="Labels.close();const a=Labels._after;Labels._after=null;if(a)a();">✅ تمام — كمّل</button>
      </div>` : ''}`);
  },

  /* ---------- الاستيكر ---------- */
  _size: () => {
    const c = Labels.cfg();
    if (c.type === 'thermal') return { w: c.w || 40, h: c.h || 30 };
    if (c.type === 'sheet') { const s = Labels.SHEETS.find(x => x.k === c.sheet) || Labels.SHEETS[0]; return { w: s.w, h: s.h }; }
    return { w: 52.5, h: 29.7 };
  },

  labelHTML: (lab) => {
    const c = Labels.cfg(), sz = Labels._size();
    const pad = Math.min(1.6, sz.h * 0.06);
    const shopH = c.showShop ? Math.max(2.2, sz.h * 0.1) : 0;
    const nameH = c.showName ? Math.max(2.6, sz.h * 0.16) : 0;
    const priceH = c.showPrice ? Math.max(3, sz.h * 0.17) : 0;
    const digitsH = Math.max(2, sz.h * 0.1);
    const barH = Math.max(5, sz.h - pad * 2 - shopH - nameH - priceH - digitsH - 0.8);
    const barW = Math.min(sz.w - pad * 2, Labels.isEAN13(lab.code) ? sz.w * 0.92 : sz.w - pad * 2);
    const fs = (mm) => `${(mm * 0.78).toFixed(2)}mm`;
    return `<div class="lb" style="width:${sz.w}mm;height:${sz.h}mm;padding:${pad}mm;">
      ${c.showShop ? `<div class="lb-shop" style="height:${shopH}mm;font-size:${fs(shopH)};">${UI.esc(Core.get().settings.showroomName || '')}</div>` : ''}
      ${c.showName ? `<div class="lb-name" style="height:${nameH}mm;font-size:${fs(nameH)};">${UI.esc(lab.name)}</div>` : ''}
      <div class="lb-bar">${Labels.svg(lab.code, barW, barH)}</div>
      <div class="lb-dig" style="height:${digitsH}mm;font-size:${fs(digitsH)};">${UI.esc(lab.code)}</div>
      ${c.showPrice && lab.price > 0 ? `<div class="lb-price" style="height:${priceH}mm;font-size:${fs(priceH)};">${UI.esc(Explain.money(lab.price))}</div>` : ''}
    </div>`;
  },

  pageHTML: (labs) => {
    const c = Labels.cfg(), sz = Labels._size();
    const base = `.lb{box-sizing:border-box;overflow:hidden;text-align:center;display:flex;flex-direction:column;justify-content:center;align-items:center;color:#000;font-family:'Cairo',sans-serif;}
      .lb-name{font-weight:800;line-height:1.05;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;max-width:100%;}
      .lb-shop{font-weight:700;line-height:1;opacity:.85;white-space:nowrap;overflow:hidden;max-width:100%;}
      .lb-price{font-weight:900;line-height:1;} .lb-dig{font-family:monospace;letter-spacing:.3mm;line-height:1.1;direction:ltr;}
      .lb-bar svg{fill:#000;} body{margin:0;background:#fff;}`;
    if (c.type === 'thermal') {
      return { css: `@page{size:${sz.w}mm ${sz.h}mm;margin:0;} ${base} .lb{page-break-after:always;break-after:page;}`,
               body: labs.map(Labels.labelHTML).join('') };
    }
    const sh = c.type === 'sheet' ? (Labels.SHEETS.find(x => x.k === c.sheet) || Labels.SHEETS[0])
                                  : { cols: 4, rows: 10, w: 52.5, h: 29.7, top: 0, left: 0, gx: 0, gy: 0 };
    const per = sh.cols * sh.rows, pages = [];
    for (let p = 0; p * per < labs.length; p++) {
      const chunk = labs.slice(p * per, (p + 1) * per);
      pages.push(`<div class="sheet">${chunk.map((l, i) => {
        const col = i % sh.cols, row = Math.floor(i / sh.cols);
        const top = sh.top + (c.offTop || 0) + row * (sh.h + sh.gy), right = sh.left + (c.offLeft || 0) + col * (sh.w + sh.gx);
        return `<div class="cell" style="top:${top}mm;right:${right}mm;width:${sh.w}mm;height:${sh.h}mm;">${Labels.labelHTML(l)}</div>`;
      }).join('')}</div>`);
    }
    return { css: `@page{size:A4;margin:0;} ${base} .sheet{position:relative;width:210mm;height:297mm;page-break-after:always;break-after:page;overflow:hidden;}
      .cell{position:absolute;box-sizing:border-box;${c.type === 'plain' ? 'outline:0.2mm dashed #999;' : ''}}`, body: pages.join('') };
  },

  _print: (labs) => {
    if (!labs.length) return UI.toast('مفيش استيكرات', 'error');
    const pg = Labels.pageHTML(labs);
    PrintKit.print(pg.body, { noFooter: true, css: pg.css, title: 'باركود' });
    Core.log('طباعة باركود', `${labs.length} استيكر`);
    return labs.length;
  },

  testPage: () => {
    const c = Labels.cfg();
    const per = c.type === 'thermal' ? 1 : c.type === 'sheet' ? (() => { const s = Labels.SHEETS.find(x => x.k === c.sheet) || Labels.SHEETS[0]; return s.cols * s.rows; })() : 40;
    Labels._print(Array.from({ length: per }, () => ({ name: 'صنف تجربة', code: '2000000000015', price: 99 })));
  },

  /* الباركود بتاع الصنف (أو الوحدة) — ولو مالوش بنعمله باركود داخلى */
  codeFor: (item, unitKey) => {
    const u = Units.find(item, unitKey || 'base');
    if (u.key === 'base') {
      if (!item.barcode) { item.barcode = Units.genBarcode(); Core.log('باركود داخلى', `${item.name}: ${item.barcode}`); Labels._generated = (Labels._generated || 0) + 1; }
      return { code: item.barcode, price: u.price, unit: u.name };
    }
    const pack = (item.units || []).find(p => p.name === u.name);
    if (pack && !pack.barcode) { pack.barcode = Units.genBarcode(); Core.log('باركود داخلى', `${item.name} (${pack.name}): ${pack.barcode}`); Labels._generated = (Labels._generated || 0) + 1; }
    return { code: pack ? pack.barcode : (item.barcode || Units.genBarcode()), price: u.price, unit: u.name };
  },

  /* jobs: [{ id, unitKey, count }] */
  printJobs: (jobs) => {
    const S = Core.get();
    Labels._generated = 0;
    const labs = [];
    (jobs || []).forEach(j => {
      const it = S.inventory.find(i => i.id === j.id); const n = Math.max(0, Math.floor(j.count || 0));
      if (!it || !n) return;
      const k = Labels.codeFor(it, j.unitKey);
      for (let i = 0; i < n; i++) labs.push({ name: it.name + (k.unit && k.unit !== Units.baseName(it) ? ` (${k.unit})` : ''), code: k.code, price: k.price });
    });
    if (Labels._generated) { Core.save(); UI.toast(`🏷️ اتعمل باركود داخلى لـ ${Labels._generated} صنف مكانش ليهم باركود`, 'info'); }
    return Labels._print(labs);
  },

  /* ---------- الشاشة: تختار الأصناف والعدد ---------- */
  open: (lines) => {
    const go = () => Labels._jobsDialog(lines || []);
    if (!Labels.cfg().type) return Labels.setup(go);
    go();
  },
  openFor: (itemId) => {
    const it = Core.get().inventory.find(i => i.id === itemId); if (!it) return;
    Labels.open([{ id: it.id, unitKey: 'base', count: Math.max(1, Math.floor(it.qty || 1)) }]);
  },
  /* بعد فاتورة الشراء: عدد الاستيكرات = اللى اتشرى بالوحدة الأساسية */
  openForSupply: (supplyId) => {
    const sup = (Core.get().supplies || []).find(s => s.id === supplyId); if (!sup) return;
    Labels.open((sup.items || []).filter(l => l.id).map(l => ({ id: l.id, unitKey: 'base', count: Math.round(l.qty * (l.factor || 1)) })));
  },

  _jobsDialog: (lines) => {
    Labels._lines = lines.map(l => Object.assign({}, l));
    Labels._paintJobs();
  },
  _readJobs: () => document.querySelectorAll('.lb-job').forEach(r => {
    const l = Labels._lines[parseInt(r.dataset.i)]; if (!l) return;
    l.count = parseInt(r.querySelector('.lb-cnt')?.value) || 0;
    const u = r.querySelector('.lb-unit'); if (u) l.unitKey = u.value;
  }),
  _addJob: (id) => { Labels._readJobs(); if (!Labels._lines.some(l => l.id === parseInt(id))) Labels._lines.push({ id: parseInt(id), unitKey: 'base', count: 1 }); Labels._paintJobs(); },
  _rmJob: (i) => { Labels._readJobs(); Labels._lines.splice(i, 1); Labels._paintJobs(); },

  _paintJobs: () => {
    const S = Core.get(), c = Labels.cfg();
    const kind = c.type === 'thermal' ? `🧾 حرارى ${Labels._size().w}×${Labels._size().h}` : c.type === 'sheet' ? `📄 استيكر A4 (${c.sheet} فى الصفحة)` : '✂️ A4 عادى';
    const rows = Labels._lines.map((l, i) => {
      const it = S.inventory.find(x => x.id === l.id); if (!it) return '';
      const us = Units.list(it);
      const u = us.find(x => x.key === l.unitKey) || us[0];
      const code = u.key === 'base' ? it.barcode : ((it.units || []).find(p => p.name === u.name) || {}).barcode;
      return `<tr class="lb-job" data-i="${i}"><td><b>${UI.esc(it.name)}</b><div style="font-size:10.5px;color:var(--text-secondary);direction:ltr;text-align:right;">${code ? UI.esc(code) : '— هيتعمله باركود داخلى'}</div></td>
        <td>${us.length > 1 ? `<select class="form-select form-input-sm lb-unit" onchange="Labels._readJobs();Labels._paintJobs()">${us.map(x => `<option value="${x.key}" ${x.key === u.key ? 'selected' : ''}>${UI.esc(x.name)}</option>`).join('')}</select>` : UI.esc(u.name)}</td>
        <td>${UI.esc(Explain.money(u.price))}</td>
        <td><input type="number" min="0" step="1" class="form-input form-input-sm lb-cnt" value="${l.count}" style="width:76px;text-align:center;font-weight:800;"></td>
        <td><button class="btn btn-secondary btn-sm" onclick="Labels._rmJob(${i})">🗑️</button></td></tr>`;
    }).join('');
    Labels._modal(`
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="font-size:18px;">🏷️ طباعة باركود</b>
        <span><span class="badge">${kind}</span> <button class="btn btn-secondary btn-sm" onclick="Labels.setup(()=>Labels._paintJobs())">⚙️ غيّر الطابعة</button> <button class="btn btn-secondary btn-sm" onclick="Labels.close()">✕</button></span></div>
      <select class="form-select mb-2" onchange="if(this.value)Labels._addJob(this.value)"><option value="">➕ ضيف صنف…</option>${(S.inventory || []).map(i => `<option value="${i.id}">${UI.esc(i.name)}</option>`).join('')}</select>
      <div class="table-wrapper" style="max-height:48vh;overflow:auto;"><table>
        <thead><tr><th>الصنف</th><th>الوحدة</th><th>السعر</th><th>عدد الاستيكرات</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="5" class="text-center py-4 text-gray-400">ضيف الأصناف اللى عاوز تطبعلها</td></tr>'}</tbody></table></div>
      <button class="btn btn-primary w-full mt-3" style="font-weight:900;font-size:16px;" onclick="Labels._readJobs();Labels.printJobs(Labels._lines)">🖨️ اطبع</button>`, 720);
  }
};

if (typeof window !== 'undefined') window.Labels = Labels;
