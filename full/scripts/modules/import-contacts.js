/* ============================================================
   import-contacts.js — استيراد العملاء والموردين من Excel (V10)
   ============================================================
   أى معرض جديد عنده كشكول أو شيت فيه أسماء وأرصدة. بدل ما
   يدخّلهم واحد واحد:
     1. ينزّل النموذج (أو يستخدم الشيت بتاعه)
     2. يختار الملف (xlsx أو csv)
     3. يشوف معاينة: الجديد ✅ • الموجود ⚠️ (بيتخطّى) • الناقص ❌
     4. "استورد" ← كل واحد بيتسجّل بالرصيد الافتتاحى فى كشفه

   قراءة xlsx: الملف zip جواه XML — بنفكّه بـ fflate (مكتبة صغيرة
   جوه البرنامج، من غير نت) ونقرا أول ورقة.
   ============================================================ */
'use strict';

const ImportContacts = {
  _st: null,

  COLS: {
    name:     /^(ال)?اسم|name|العميل|المورد/i,
    phone:    /موبايل|محمول|تليفون|تلفون|هاتف|رقم|phone|mobile|tel|واتس/i,
    address:  /عنوان|address|المنطقة|البلد/i,
    balance:  /رصيد|مديون|مديونية|دين|مبلغ|balance|amount|حساب/i,
    side:     /^(ال)?نوع|عليه|ليه|حالة|side/i,
    category: /فئة|الفئة|category|تصنيف/i
  },

  /* ---------- قراءة الملف ---------- */
  _readFile: (file) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('مقدرتش أقرا الملف'));
    r.readAsArrayBuffer(file);
  }),

  parseCSV: (text) => {
    text = String(text || '').replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.includes('\t') ? '\t' : ',');
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (ch === '"') q = false;
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(r => r.some(c => String(c).trim() !== ''));
  },

  parseXLSX: (buf) => {
    if (typeof fflate === 'undefined') throw new Error('مكتبة قراءة Excel ناقصة');
    const files = fflate.unzipSync(new Uint8Array(buf));
    const txt = (p) => files[p] ? fflate.strFromU8(files[p]) : '';
    const xml = (p) => new DOMParser().parseFromString(txt(p), 'application/xml');
    // النصوص المشتركة
    const shared = [];
    const ss = txt('xl/sharedStrings.xml');
    if (ss) [...xml('xl/sharedStrings.xml').getElementsByTagName('si')].forEach(si =>
      shared.push([...si.getElementsByTagName('t')].map(t => t.textContent).join('')));
    // أول ورقة (حسب ترتيب المصنّف)
    let sheetPath = 'xl/worksheets/sheet1.xml';
    try {
      const wb = xml('xl/workbook.xml'), rels = xml('xl/_rels/workbook.xml.rels');
      const first = wb.getElementsByTagName('sheet')[0];
      const rid = first && (first.getAttribute('r:id') || first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
      const rel = [...rels.getElementsByTagName('Relationship')].find(r => r.getAttribute('Id') === rid);
      if (rel) { const t = rel.getAttribute('Target').replace(/^\/?xl\//, ''); sheetPath = 'xl/' + t.replace(/^\//, ''); }
    } catch (_) {}
    if (!files[sheetPath]) sheetPath = Object.keys(files).find(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k));
    if (!sheetPath) throw new Error('الملف مفيهوش ورقة بيانات');
    const colIdx = (ref) => { let n = 0; for (const ch of String(ref).replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };
    const rows = [];
    [...xml(sheetPath).getElementsByTagName('row')].forEach(r => {
      const out = [];
      [...r.getElementsByTagName('c')].forEach(c => {
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0];
        let val = '';
        if (t === 's') val = shared[parseInt(v ? v.textContent : '0')] || '';
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else val = v ? v.textContent : '';
        out[colIdx(c.getAttribute('r'))] = val;
      });
      for (let i = 0; i < out.length; i++) if (out[i] === undefined) out[i] = '';
      if (out.some(x => String(x).trim() !== '')) rows.push(out);
    });
    return rows;
  },

  /* ---------- تحويل الصفوف لأشخاص ---------- */
  _num: (v) => {
    const s = String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[,\s ج]|جنيه/g, '').replace('−', '-');
    const n = parseFloat(s);
    return isNaN(n) ? 0 : n;
  },
  _phone: (v) => {
    let p = String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d+]/g, '');
    if (/^1\d{9}$/.test(p)) p = '0' + p;           // Excel بيشيل الصفر اللى على الشمال
    if (/^201\d{9}$/.test(p)) p = '0' + p.slice(2);
    return p;
  },

  mapRows: (rows) => {
    if (!rows.length) return { people: [], headers: false };
    const head = rows[0].map(h => String(h || '').trim());
    const idx = {};
    Object.keys(ImportContacts.COLS).forEach(k => {
      const i = head.findIndex((h, j) => h && ImportContacts.COLS[k].test(h) && !Object.values(idx).includes(j));
      if (i >= 0) idx[k] = i;
    });
    const hasHeader = idx.name !== undefined;
    if (!hasHeader) { idx.name = 0; idx.phone = 1; idx.balance = 2; }
    const body = hasHeader ? rows.slice(1) : rows;
    const people = body.map((r, n) => {
      const get = (k) => idx[k] === undefined ? '' : String(r[idx[k]] == null ? '' : r[idx[k]]).trim();
      let bal = ImportContacts._num(get('balance'));
      const side = get('side');
      // "عليه" فيها "ليه" — فلازم نبص على أول الكلمة
      const sd = side.replace(/\s+/g, '');
      if (/^(ليه|له|لها|دائن|credit|cr)/i.test(sd) && bal > 0) bal = -bal;
      return { row: n + (hasHeader ? 2 : 1), name: get('name'), phone: ImportContacts._phone(get('phone')),
               address: get('address'), category: get('category'), balance: Math.round(bal * 100) / 100 };
    });
    return { people, headers: hasHeader, idx };
  },

  /* ✅ جديد • ⚠️ موجود • ❌ ناقص */
  _classify: (people, kind) => {
    const S = Core.get();
    const seenNames = new Set(), seenPhones = new Set();
    return people.map(p => {
      if (!p.name) return Object.assign(p, { status: 'bad', why: 'مفيش اسم' });
      const dup = (S.customers || []).find(c => c.name.trim() === p.name || (p.phone && c.phone && UI.normalizePhone(c.phone) === UI.normalizePhone(p.phone)));
      if (dup) return Object.assign(p, { status: 'dup', why: `موجود: ${dup.name}` });
      if (seenNames.has(p.name) || (p.phone && seenPhones.has(p.phone))) return Object.assign(p, { status: 'dup', why: 'متكرر فى الملف' });
      seenNames.add(p.name); if (p.phone) seenPhones.add(p.phone);
      return Object.assign(p, { status: 'new' });
    });
  },

  /* ---------- النافذة ---------- */
  open: (kind) => {
    ImportContacts._st = { kind: kind === 'supplier' ? 'supplier' : 'customer', people: null, fileName: '' };
    ImportContacts._paint();
  },
  close: () => document.getElementById('importContactsModal')?.remove(),

  _label: () => ImportContacts._st.kind === 'supplier' ? 'الموردين' : 'العملاء',

  _paint: () => {
    const st = ImportContacts._st;
    document.getElementById('importContactsModal')?.remove();
    const m = document.createElement('div');
    m.id = 'importContactsModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '99999';
    const money = Explain.money;
    let body;
    if (!st.people) {
      body = `
        <div style="font-size:14px;line-height:2;margin-bottom:12px;">
          حضّر شيت Excel فيه عمود <b>الاسم</b> (والباقى اختيارى): <b>الموبايل</b> • <b>العنوان</b> • <b>الرصيد</b> •
          <b>النوع</b> (عليه أو ليه)${st.kind === 'customer' ? ' • <b>الفئة</b>' : ''}.<br>
          <span style="color:var(--text-secondary);font-size:12.5px;">مش لازم بنفس الترتيب — البرنامج بيعرف الأعمدة من أساميها. الرصيد بالسالب يتحسب "ليه".</span>
        </div>
        <button class="btn btn-secondary w-full mb-3" onclick="ImportContacts.template()">📥 نزّل نموذج جاهز (افتحه بـ Excel واملاه)</button>
        <label class="btn btn-primary w-full" style="display:block;text-align:center;cursor:pointer;font-weight:900;font-size:16px;padding:14px;">
          📂 اختار الملف (xlsx أو csv)
          <input type="file" id="imp_file" accept=".xlsx,.csv,.txt" style="display:none;" onchange="ImportContacts.onFile(this.files[0])">
        </label>`;
    } else {
      const P = st.people, n = (s) => P.filter(p => p.status === s).length;
      const fresh = P.filter(p => p.status === 'new');
      const owes = fresh.filter(p => p.balance > 0).reduce((a, p) => a + p.balance, 0);
      const owed = fresh.filter(p => p.balance < 0).reduce((a, p) => a - p.balance, 0);
      const word = (b) => b > 0.01 ? `<span style="color:#b91c1c;font-weight:800;">عليه ${money(b)}</span>` : b < -0.01 ? `<span style="color:#15803d;font-weight:800;">ليه ${money(-b)}</span>` : '<span style="color:#94a3b8;">خالص</span>';
      const badge = { new: '✅ جديد', dup: '⚠️ هيتخطّى', bad: '❌ ناقص' };
      body = `
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">📄 ${UI.esc(st.fileName)}</div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:10px;text-align:center;">
          <div class="p-2 tint-green rounded"><div class="text-xs">جديد</div><div class="text-xl font-black">${n('new')}</div></div>
          <div class="p-2 tint-yellow rounded"><div class="text-xs">موجود (هيتخطّى)</div><div class="text-xl font-black">${n('dup')}</div></div>
          <div class="p-2 tint-red rounded"><div class="text-xs">ناقص اسم</div><div class="text-xl font-black">${n('bad')}</div></div>
        </div>
        <div style="font-size:13px;margin-bottom:8px;">💼 الأرصدة الافتتاحية للجداد: <b style="color:#b91c1c;">عليهم ${money(owes)}</b> • <b style="color:#15803d;">ليهم ${money(owed)}</b></div>
        <div class="table-wrapper" style="max-height:44vh;overflow:auto;"><table>
          <thead><tr><th>صف</th><th>الاسم</th><th>الموبايل</th><th>الرصيد الافتتاحى</th><th>الحالة</th></tr></thead>
          <tbody>${P.map(p => `<tr style="${p.status !== 'new' ? 'opacity:.6;' : ''}">
            <td style="font-size:11px;">${p.row}</td><td style="font-weight:800;">${UI.esc(p.name || '—')}</td>
            <td style="direction:ltr;text-align:right;">${UI.esc(p.phone || '—')}</td><td>${word(p.balance)}</td>
            <td style="font-size:12px;white-space:nowrap;">${badge[p.status]}${p.why ? `<div style="font-size:10.5px;color:var(--text-secondary);">${UI.esc(p.why)}</div>` : ''}</td></tr>`).join('')}</tbody>
        </table></div>
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button class="btn btn-secondary" style="flex:1;" onclick="ImportContacts.open('${st.kind}')">↩️ ملف تانى</button>
          <button class="btn btn-primary" style="flex:2;font-weight:900;" ${n('new') ? '' : 'disabled'} onclick="ImportContacts.commit()">✅ استورد ${n('new')} ${st.kind === 'supplier' ? 'مورد' : 'عميل'}</button>
        </div>`;
    }
    m.innerHTML = `
      <div class="login-card" style="max-width:720px;width:min(720px,96vw);text-align:right;max-height:94vh;overflow:auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <h3 style="font-size:19px;font-weight:900;margin:0;">📥 استيراد ${ImportContacts._label()} من Excel</h3>
          <button class="btn btn-secondary btn-sm" onclick="ImportContacts.close()">✕</button>
        </div>
        ${body}
      </div>`;
    document.body.appendChild(m);
  },

  onFile: async (file) => {
    if (!file) return;
    try {
      const buf = await ImportContacts._readFile(file);
      let rows;
      if (/\.xlsx$/i.test(file.name)) rows = ImportContacts.parseXLSX(buf);
      else if (/\.xls$/i.test(file.name)) throw new Error('الملف بصيغة xls القديمة — من Excel اختار "حفظ باسم" ← xlsx وجرّب تانى');
      else rows = ImportContacts.parseCSV(new TextDecoder('utf-8').decode(buf));
      ImportContacts.load(rows, file.name);
    } catch (e) {
      UI.toast('❌ ' + (e.message || e), 'error');
    }
  },

  /* (منفصلة عشان الاختبارات) */
  load: (rows, fileName) => {
    const { people } = ImportContacts.mapRows(rows);
    if (!people.length) return UI.toast('الملف فاضى', 'error');
    ImportContacts._st.people = ImportContacts._classify(people, ImportContacts._st.kind);
    ImportContacts._st.fileName = fileName || '';
    ImportContacts._paint();
  },

  commit: () => {
    const st = ImportContacts._st;
    const S = Core.get();
    const fresh = (st.people || []).filter(p => p.status === 'new');
    if (!fresh.length) return;
    const now = new Date().toISOString();
    const cats = Core.custCats();
    let added = 0;
    fresh.forEach(p => {
      if (st.kind === 'supplier') {
        // المورد: "ليه" = ليه عندنا مستحقات (له مستحقات) • "عليه" = مديون لنا
        const opening = -p.balance;   // مستحقات المورد موجبة فى دفتر الموردين
        const sup = { id: S.nextIds.cust++, name: p.name, phone: p.phone, type: Core.SUPPLIER_TYPE, address: p.address,
                      transactions: [], debt: 0, supplierDebt: 0, openingBalance: opening, createdAt: now };
        S.customers.push(sup);
        if (Math.abs(opening) > 0.004 && typeof SuppliersLedger !== 'undefined') {
          SuppliersLedger.addEntry({ supplierId: sup.id, type: 'opening', description: 'الرصيد الافتتاحى (استيراد Excel)',
            debit: opening < 0 ? -opening : 0, credit: opening > 0 ? opening : 0, date: now });
        }
      } else {
        let type = '';
        if (p.category && p.category !== Core.SUPPLIER_TYPE) {
          if (!cats.includes(p.category)) { S.settings.categories.push(p.category); cats.push(p.category); }
          type = p.category;
        }
        const c = { id: S.nextIds.cust++, name: p.name, phone: p.phone, address: p.address, type, debt: p.balance,
                    supplierDebt: 0, transactions: [], createdAt: now };
        S.customers.push(c);
        if (typeof ContactLedger !== 'undefined') ContactLedger.ensureMigrated(c.id);
      }
      added++;
    });
    Core.log('استيراد من Excel', `${added} ${st.kind === 'supplier' ? 'مورد' : 'عميل'} من ${st.fileName}`);
    Core.save();
    if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
    if (typeof SmartSearch !== 'undefined' && SmartSearch.invalidate) SmartSearch.invalidate();
    ImportContacts.close();
    UI.toast(`✅ اتضاف ${added} ${st.kind === 'supplier' ? 'مورد' : 'عميل'} بأرصدتهم`, 'success');
    if (st.kind === 'supplier' && typeof SuppliersModule !== 'undefined' && document.getElementById('page-suppliers')?.classList.contains('active')) SuppliersModule.render();
    else if (typeof CRMModule !== 'undefined') CRMModule.render();
    return added;
  },

  /* 📥 نموذج CSV بيفتح فى Excel بالعربى (BOM) */
  template: () => {
    const sup = ImportContacts._st && ImportContacts._st.kind === 'supplier';
    const head = sup ? ['الاسم', 'الموبايل', 'العنوان', 'الرصيد', 'النوع'] : ['الاسم', 'الموبايل', 'العنوان', 'الرصيد', 'النوع', 'الفئة'];
    const ex = sup ? [['مصنع النيل', '01012345678', 'المحلة', '15000', 'ليه'], ['شركة الأمل', '01198765432', 'طنطا', '0', '']]
                   : [['محمد على', '01012345678', 'طنطا', '1500', 'عليه', ''], ['سارة أحمد', '01198765432', 'المحلة', '300', 'ليه', '']];
    const csv = '﻿' + [head, ...ex].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = sup ? 'نموذج-الموردين.csv' : 'نموذج-العملاء.csv';
    document.body.appendChild(a); a.click(); a.remove();
    UI.toast('📥 النموذج اتنزّل — افتحه بـ Excel واملاه واحفظه', 'success');
  }
};

if (typeof window !== 'undefined') window.ImportContacts = ImportContacts;
