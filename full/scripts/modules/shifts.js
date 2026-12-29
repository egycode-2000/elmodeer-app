/* ============================================================
   shifts.js — الوردية والعد الأعمى (V10)
   ============================================================
   🟢 فتح الوردية: الكاشير بيعد الدرج وهو بيستلمه.
   💵 طول الوردية: كل حركة كاش بتتحسب عليها (بيع، تحصيل، مرتجع،
      مصروف، سداد مورد…). المفروض فى الدرج = العد الأول + الحركات.
      الفلوس اللى فى الخزنة الكبيرة مالهاش دعوة بالحساب ده.
   🔒 التقفيل بالعد الأعمى: الكاشير مايعرفش المفروض كام — يكتب
      عدد كل فئة أو المبلغ النهائى، والبرنامج يطلّع العجز أو الزيادة.
      العجز والزيادة بيشوفهم المدير بس — الكاشير بيشوف "اتسلّمت ✔️".
   📄 تقرير X: قراءة الوردية وهى مفتوحة (من غير ما تتقفل).
   📄 تقرير Z: التقفيل النهائى — رقم مسلسل ومايتعدّلش.
   ============================================================ */
'use strict';

const Shifts = {
  DENOMS: [200, 100, 50, 20, 10, 5, 1, 0.5],

  all: () => { const S = Core.get(); if (!Array.isArray(S.shifts)) S.shifts = []; return S.shifts; },
  current: () => Shifts.all().find(s => s.status === 'open') || null,
  required: () => Core.get().settings.shiftRequired !== false,

  /* الكاشير لازم يفتح وردية قبل البيع (المدير اختيارى) */
  mustOpen: () => Shifts.required() && typeof Auth !== 'undefined' && !Auth.isAdmin() && !Shifts.current(),

  ensureOpen: () => {
    if (!Shifts.mustOpen()) return Promise.resolve(true);
    return new Promise((resolve) => Shifts.openDialog(resolve));
  },

  /* ---------- الحساب ---------- */
  /* 🐛 V19.9.2: الحركة بتتحسب على الوردية اللى اتعملت فيها (shiftId متسجّل عليها
     لحظة التسجيل) — مش على حسب التاريخ المكتوب. قبل كده مصروف بتاريخ قديم كان
     بيتحسب على وردية غلط والعد يطلّع فرق مش حقيقى. الحركات القديمة (من غير shiftId)
     لسه بالوقت زى ما كانت. */
  _inShift: (m, sh, a, b) => (m.shiftId != null) ? m.shiftId === sh.id
    : (new Date(m.date).getTime() >= a && new Date(m.date).getTime() <= b),
  _cashMoves: (sh, until) => {
    const S = Core.get();
    const a = new Date(sh.openedAt).getTime(), b = until ? new Date(until).getTime() : Date.now();
    return (S.cashMoves || []).filter(m => (m.methodId === 'cash' || m.methodId === 'safe') && !m.shiftOpen && Shifts._inShift(m, sh, a, b));
  },
  _allMoves: (sh, until) => {
    const S = Core.get();
    const a = new Date(sh.openedAt).getTime(), b = until ? new Date(until).getTime() : Date.now();
    return (S.cashMoves || []).filter(m => Shifts._inShift(m, sh, a, b));
  },
  _group: (m) => {
    const k = m.kind || '';
    if (k === 'sale-payment') return 'مبيعات';
    if (k === 'loan-in' || k === 'loan-out') return 'تعامل بدون بضاعة';
    if (k === 'reversal') return 'تعديلات وإلغاء';
    if (k === 'debt-collect' || k === 'customer-payment') return 'تحصيلات';
    if (k === 'return-refund' || k === 'refund') return 'مرتجعات';
    if (k === 'expense' || k === 'transfer-fee' || k === 'expense-adjust' || k === 'expense-refund') return 'مصروفات';
    if (/supply|supplier/.test(k)) return 'سداد موردين';
    if (/personal/.test(k)) return 'مسحوبات صاحب المعرض';
    if (/transfer/.test(k)) return 'تحويلات';
    if (k === 'external-deposit' && m.dep) return `إيداع ${Deposits.label(m.dep)}`;   // ➕ V20.6
    if (/deposit/.test(k)) return 'إيداعات';
    return m.type || 'حركات تانية';
  },

  summary: (sh, until) => {
    const S = Core.get();
    const end = until || sh.closedAt || new Date().toISOString();
    const moves = Shifts._cashMoves(sh, end);
    const net = moves.reduce((a, m) => a + (m.dir === 'in' ? m.amount : -m.amount), 0);
    const groups = {};
    moves.forEach(m => { const g = Shifts._group(m); groups[g] = groups[g] || { in: 0, out: 0, n: 0 }; groups[g][m.dir === 'in' ? 'in' : 'out'] += m.amount; groups[g].n++; });
    const a = new Date(sh.openedAt).getTime(), b = new Date(end).getTime();
    const inShift = (iso) => { const t = new Date(iso).getTime(); return t >= a && t <= b; };
    const invs = SalesBook.invoices().filter(v => { const t = new Date(v.date).getTime(); return t >= a && t <= b; });   // ✏️ V19.6
    const byMethod = {};
    invs.forEach(v => (v.payments || []).forEach(p => { byMethod[p.methodId] = (byMethod[p.methodId] || 0) + p.amount; }));
    const salesTotal = invs.reduce((x, v) => x + (v.total || 0), 0);
    const credit = invs.reduce((x, v) => x + Math.max(0, (v.total || 0) - (v.paid || 0)), 0);
    const rets = (S.returns || []).filter(r => { const t = new Date(r.date).getTime(); return t >= a && t <= b; });
    return {
      openCount: sh.openCount || 0, net: Math.round(net * 100) / 100,
      expected: Math.round(((sh.openCount || 0) + net) * 100) / 100,
      groups, invoices: SalesBook.count(invs), salesTotal: Math.round(salesTotal * 100) / 100, credit: Math.round(credit * 100) / 100,
      byMethod, returns: rets.length, returnsTotal: rets.reduce((x, r) => x + (r.amount || 0), 0),
      netSales: SalesBook.net ? SalesBook.net(inShift) : Math.round((salesTotal - rets.reduce((x, r) => x + (r.amount || 0), 0)) * 100) / 100   // 🧮 V20.2.1
    };
  },

  /* ---------- العد ---------- */
  _countForm: (prefix, title) => `
    <div style="display:flex;gap:6px;margin-bottom:10px;">
      <button type="button" class="btn btn-sm ${Shifts._mode === 'denoms' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;" onclick="Shifts._setMode('denoms')">💵 بالفئات</button>
      <button type="button" class="btn btn-sm ${Shifts._mode === 'total' ? 'btn-primary' : 'btn-secondary'}" style="flex:1;" onclick="Shifts._setMode('total')">✍️ المبلغ النهائى</button>
    </div>
    ${Shifts._mode === 'denoms' ? `
      <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;">
        ${Shifts.DENOMS.map(d => `
          <label style="display:flex;align-items:center;gap:6px;border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:6px 8px;">
            <span style="min-width:58px;font-weight:900;">${d === 0.5 ? 'نص جنيه' : d + ' ج'}</span> ×
            <input type="number" min="0" step="1" class="form-input form-input-sm sh-den" data-d="${d}" style="text-align:center;font-weight:800;" oninput="Shifts._live('${prefix}')" placeholder="0">
          </label>`).join('')}
        <label style="display:flex;align-items:center;gap:6px;border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:6px 8px;grid-column:span 2;">
          <span style="min-width:58px;font-weight:900;">فكة</span>
          <input type="number" min="0" step="any" class="form-input form-input-sm" id="${prefix}_coins" style="text-align:center;font-weight:800;" oninput="Shifts._live('${prefix}')" placeholder="أى فكة تانية بالجنيه">
        </label>
      </div>` : `
      <input type="number" min="0" step="any" id="${prefix}_total" class="form-input" style="font-size:22px;text-align:center;font-weight:900;" placeholder="المبلغ اللى فى الدرج" oninput="Shifts._live('${prefix}')">`}
    <div style="text-align:center;margin-top:10px;font-size:15px;">${title}: <b id="${prefix}_sum" style="font-size:20px;">0 ج</b></div>`,

  _mode: 'denoms',
  _setMode: (m) => { Shifts._mode = m; if (Shifts._repaint) Shifts._repaint(); },
  _read: (prefix) => {
    if (Shifts._mode === 'total') return { total: Math.max(0, parseFloat(document.getElementById(prefix + '_total')?.value) || 0), denoms: null };
    const denoms = {};
    let total = 0;
    document.querySelectorAll('.sh-den').forEach(i => { const n = Math.max(0, parseInt(i.value) || 0); if (n) { denoms[i.dataset.d] = n; total += n * parseFloat(i.dataset.d); } });
    const coins = Math.max(0, parseFloat(document.getElementById(prefix + '_coins')?.value) || 0);
    if (coins) { denoms.coins = coins; total += coins; }
    return { total: Math.round(total * 100) / 100, denoms };
  },
  _live: (prefix) => { const el = document.getElementById(prefix + '_sum'); if (el) el.textContent = Explain.money(Shifts._read(prefix).total); },

  _modal: (id, inner, width) => {
    document.getElementById(id)?.remove();
    const m = document.createElement('div');
    m.id = id; m.className = 'modal-overlay'; m.style.zIndex = '2147483400';
    m.innerHTML = `<div class="login-card" style="max-width:${width || 460}px;width:min(${width || 460}px,96vw);text-align:right;max-height:94vh;overflow:auto;">${inner}</div>`;
    document.body.appendChild(m);
    return m;
  },

  /* ---------- 🟢 فتح ---------- */
  openDialog: (onDone) => {
    if (Shifts.current()) { if (onDone) onDone(true); return; }
    Shifts._repaint = () => Shifts.openDialog(onDone);
    Shifts._modal('shiftModal', `
      <div style="text-align:center;"><div style="font-size:40px;">🟢</div>
        <h3 style="font-size:19px;font-weight:900;margin:4px 0;">فتح الوردية</h3>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">${UI.esc(Auth.userName())} — عِد الفلوس اللى فى الدرج وانت بتستلمه</div></div>
      ${Shifts._countForm('sho', 'اللى فى الدرج')}
      <div style="display:flex;gap:8px;margin-top:14px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="document.getElementById('shiftModal').remove();Shifts._cb&&Shifts._cb(false)">بعدين</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="Shifts.open()">🟢 افتح الوردية</button>
      </div>`);
    Shifts._cb = onDone || null;
  },

  open: (countOverride) => {
    if (Shifts.current()) return Shifts.current();
    const S = Core.get();
    const c = countOverride != null ? { total: countOverride, denoms: null } : Shifts._read('sho');
    const last = Shifts.all().filter(s => s.status === 'closed').slice(-1)[0];
    if (!S.nextIds.shift) S.nextIds.shift = 1;
    const sh = { id: S.nextIds.shift++, status: 'open', userId: Auth.userId ? Auth.userId() : null, userName: Auth.userName(),
                 openedAt: new Date().toISOString(), openCount: c.total, openDenoms: c.denoms,
                 prevLeft: last ? (last.leftInDrawer != null ? last.leftInDrawer : last.counted) : null };
    Shifts.all().push(sh);
    Core.log('فتح وردية', `${sh.userName} — العد ${Explain.money(c.total)}`);
    try { if (typeof HR !== 'undefined') HR.onShiftOpen(sh); } catch (_) {}   // 👥 V20.3: الحضور مع فتح الوردية
    Core.save();
    document.getElementById('shiftModal')?.remove();
    UI.toast(`🟢 الوردية اتفتحت — بالتوفيق يا ${sh.userName}`, 'success');
    const cb = Shifts._cb; Shifts._cb = null; if (cb) cb(true);
    Shifts._refresh();
    return sh;
  },

  /* ---------- 🔒 تقفيل (Z) ---------- */
  closeDialog: () => {
    const sh = Shifts.current(); if (!sh) return UI.toast('مفيش وردية مفتوحة', 'info');
    Shifts._repaint = () => Shifts.closeDialog();
    Shifts._modal('shiftModal', `
      <div style="text-align:center;"><div style="font-size:40px;">🔒</div>
        <h3 style="font-size:19px;font-weight:900;margin:4px 0;">تقفيل الوردية</h3>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">عِد الدرج كله — من غير ما تبص على المفروض</div></div>
      ${Shifts._countForm('shc', 'اللى عدّيته')}
      <label class="form-label" style="margin-top:10px;">💵 هتسيب فى الدرج للوردية الجاية كام؟ (فكة)</label>
      <input type="number" id="shc_left" min="0" step="any" class="form-input" placeholder="مثلاً 500">
      <div style="display:flex;gap:8px;margin-top:14px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="document.getElementById('shiftModal').remove()">إلغاء</button>
        <button class="btn btn-danger" style="flex:2;font-weight:900;" onclick="Shifts.close()">🔒 قفّل وسلّم</button>
      </div>`);
  },

  close: (countOverride, leftOverride) => {
    const sh = Shifts.current(); if (!sh) return null;
    const S = Core.get();
    const c = countOverride != null ? { total: countOverride, denoms: null } : Shifts._read('shc');
    const left = leftOverride != null ? leftOverride : Math.max(0, parseFloat(document.getElementById('shc_left')?.value) || 0);
    const now = new Date().toISOString();
    const sum = Shifts.summary(sh, now);
    if (!S.nextIds.zno) S.nextIds.zno = 1;
    Object.assign(sh, { status: 'closed', closedAt: now, closedBy: Auth.userName(), counted: c.total, closeDenoms: c.denoms,
      expected: sum.expected, diff: Math.round((c.total - sum.expected) * 100) / 100, zNo: S.nextIds.zno++,
      leftInDrawer: Math.min(left, c.total), summary: sum });
    try { if (typeof HR !== 'undefined') HR.onShiftClose(sh); } catch (_) {}   // 👥 V20.3: الانصراف مع تقفيل الوردية
    const d = sh.diff;
    Core.log('تقفيل وردية', `Z رقم ${sh.zNo} — ${sh.userName}: عدّ ${Explain.money(c.total)} • المفروض ${Explain.money(sum.expected)} • ${d < -0.01 ? 'عجز ' + Explain.money(-d) : d > 0.01 ? 'زيادة ' + Explain.money(d) : 'مظبوط'}`);
    Core.save();
    document.getElementById('shiftModal')?.remove();
    if (Auth.isAdmin()) Shifts.showZ(sh.id);
    else Shifts._modal('shiftModal', `
      <div style="text-align:center;padding:10px;"><div style="font-size:54px;">✔️</div>
        <h3 style="font-size:20px;font-weight:900;margin:6px 0;">اتسلّمت</h3>
        <div style="font-size:14px;color:var(--text-secondary);line-height:1.8;">الوردية اتقفلت (Z رقم ${sh.zNo}).<br>سلّم الدرج للمدير — شكراً يا ${UI.esc(sh.userName)} 🌹</div>
        <button class="btn btn-primary w-full mt-4" onclick="document.getElementById('shiftModal').remove()">تمام</button></div>`, 380);
    Shifts._refresh();
    return sh;
  },

  /* ---------- 📄 التقارير ---------- */
  _reportHTML: (sh, kind) => {
    const M = Explain.money;
    const end = kind === 'Z' ? sh.closedAt : new Date().toISOString();
    const sum = kind === 'Z' && sh.summary ? sh.summary : Shifts.summary(sh, end);
    const rows = Object.keys(sum.groups).map(g => `<tr><td><b>${UI.esc(g)}</b> <span style="color:#94a3b8;font-size:11px;">(${sum.groups[g].n})</span></td>
      <td class="pk-num" style="color:#15803d;">${sum.groups[g].in ? M(sum.groups[g].in) : '—'}</td><td class="pk-num" style="color:#b91c1c;">${sum.groups[g].out ? M(sum.groups[g].out) : '—'}</td></tr>`).join('');
    const methods = Object.keys(sum.byMethod).map(id => `<div class="pk-tile"><div class="l">${UI.esc(id === 'external' ? 'دفع خارجى' : PayMethods.shortName(id))}</div><div class="v">${M(sum.byMethod[id])}</div></div>`).join('');
    const d = sh.diff || 0;
    const meta = `<div><b>الكاشير:</b> ${UI.esc(sh.userName || '')}</div><div><b>من:</b> ${UI.esc(Explain.dateTime(sh.openedAt))}</div><div><b>لحد:</b> ${UI.esc(Explain.dateTime(end))}</div>`;
    return `
      ${PrintKit.header(kind === 'Z' ? `تقرير Z — تقفيل وردية رقم ${sh.zNo}` : 'تقرير X — قراءة الوردية', meta)}
      <div class="pk-cards">
        <div class="pk-tile"><div class="l">فواتير البيع</div><div class="v">${sum.invoices}</div></div>
        <div class="pk-tile"><div class="l">إجمالى المبيعات</div><div class="v">${M(sum.salesTotal)}</div></div>
        <div class="pk-tile"><div class="l">منها آجل</div><div class="v">${M(sum.credit)}</div></div>
        <div class="pk-tile"><div class="l">مرتجعات</div><div class="v">${sum.returns} (${M(sum.returnsTotal)})</div></div>
        <div class="pk-tile"><div class="l">صافى المبيعات بعد المرتجع</div><div class="v">${M(sum.netSales)}</div></div>
      </div>
      ${methods ? `<div class="pk-h3">💳 التحصيل حسب طريقة الدفع</div><div class="pk-cards">${methods}</div>` : ''}
      <div class="pk-h3">💵 حركة الكاش فى الدرج</div>
      <table class="pk"><thead><tr><th style="text-align:right">البند</th><th>دخل</th><th>خرج</th></tr></thead>
        <tbody><tr class="pk-open"><td><b>العد وقت الفتح</b></td><td class="pk-num">${M(sum.openCount)}</td><td class="pk-num">—</td></tr>${rows || '<tr><td colspan="3" style="text-align:center;color:#94a3b8;">مفيش حركة كاش</td></tr>'}</tbody></table>
      <div class="pk-final"><div><div class="l">💵 المفروض فى الدرج</div>${kind === 'Z' ? `<div class="w">اتعدّ: ${M(sh.counted)}${sh.leftInDrawer ? ` • اتساب للوردية الجاية: ${M(sh.leftInDrawer)}` : ''}</div>` : ''}</div>
        <div class="v">${M(sum.expected)}</div></div>
      ${kind === 'Z' ? `<div class="pk-final" style="border-color:${d < -0.01 ? '#b91c1c' : d > 0.01 ? '#15803d' : '#0f2a44'};">
        <div class="l">${d < -0.01 ? '🔴 عجز' : d > 0.01 ? '🟢 زيادة' : '✔️ الدرج مظبوط'}</div>
        <div class="v ${d < -0.01 ? 'owe' : d > 0.01 ? 'cred' : 'zero'}">${Math.abs(d) > 0.01 ? M(Math.abs(d)) : 'مظبوط'}</div></div>
        ${sh.prevLeft != null && Math.abs((sh.prevLeft || 0) - (sh.openCount || 0)) > 0.01 ? `<div class="pk-due">⚠️ الوردية اللى قبلها سابت ${M(sh.prevLeft)} — والكاشير عدّ وقت الفتح ${M(sh.openCount)}</div>` : ''}` : ''}
      <div class="pk-sign"><div>توقيع الكاشير</div><div>توقيع المدير</div></div>`;
  },

  showX: async () => {
    const sh = Shifts.current(); if (!sh) return UI.toast('مفيش وردية مفتوحة', 'info');
    if (!(await Auth.gate('تقرير X (قراءة الوردية)'))) return;
    Shifts._showReport(sh, 'X');
  },
  showZ: async (id) => {
    const sh = Shifts.all().find(s => s.id === id); if (!sh || sh.status !== 'closed') return;
    if (!Auth.isAdmin() && !(await Auth.gate(`تقرير Z رقم ${sh.zNo}`))) return;
    Shifts._showReport(sh, 'Z');
  },
  _showReport: (sh, kind) => {
    const html = Shifts._reportHTML(sh, kind);
    Shifts._lastReport = { html, name: kind === 'Z' ? `تقرير Z رقم ${sh.zNo}` : `تقرير X ${new Date().toISOString().slice(0, 10)}` };
    Shifts._modal('shiftModal', `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <b style="font-size:17px;">${kind === 'Z' ? '📄 تقرير Z' : '📄 تقرير X'}</b>
        <button class="btn btn-secondary btn-sm" onclick="document.getElementById('shiftModal').remove()">✕</button></div>
      <iframe id="shRepFrame" title="التقرير" style="width:100%;height:62vh;border:1px solid #e5e7eb;border-radius:10px;background:#fff;"></iframe>
      <div style="display:flex;gap:8px;margin-top:10px;">
        <button class="btn btn-secondary" style="flex:1;" onclick="PrintKit.print(Shifts._lastReport.html)">🖨️ طباعة</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="PrintKit.pdf(Shifts._lastReport.html, Shifts._lastReport.name, {folder:'الورديات'})">📄 PDF</button>
      </div>`, 760);
    const fr = document.getElementById('shRepFrame');
    if (fr) fr.srcdoc = PrintKit.page(html);
  },

  /* ---------- 📋 سجل الورديات (المدير) ---------- */
  list: async () => {
    if (!Auth.isAdmin() && !(await Auth.gate('سجل الورديات'))) return;
    const M = Explain.money;
    const cur = Shifts.current();
    const rows = Shifts.all().filter(s => s.status === 'closed').slice(-40).reverse().map(s => {
      const d = s.diff || 0;
      return `<tr><td>Z ${s.zNo}</td><td>${UI.esc(s.userName || '')}</td><td style="font-size:12px;">${UI.esc(Explain.dateTime(s.openedAt))}</td>
        <td>${M(s.expected)}</td><td>${M(s.counted)}</td>
        <td style="font-weight:900;color:${d < -0.01 ? '#b91c1c' : d > 0.01 ? '#15803d' : '#64748b'};">${d < -0.01 ? 'عجز ' + M(-d) : d > 0.01 ? 'زيادة ' + M(d) : 'مظبوط'}</td>
        <td><button class="btn btn-secondary btn-sm" onclick="Shifts.showZ(${s.id})">📄</button></td></tr>`;
    }).join('');
    Shifts._modal('shiftModal', `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <b style="font-size:18px;">🧾 الورديات</b><button class="btn btn-secondary btn-sm" onclick="document.getElementById('shiftModal').remove()">✕</button></div>
      ${cur ? `<div class="tint-green" style="padding:10px;border-radius:10px;margin-bottom:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        🟢 مفتوحة دلوقتى: <b>${UI.esc(cur.userName)}</b> من ${UI.esc(Explain.dateTime(cur.openedAt))}
        <button class="btn btn-secondary btn-sm" onclick="Shifts.showX()">📄 X</button>
        <button class="btn btn-danger btn-sm" onclick="Shifts.closeDialog()">🔒 قفّلها</button></div>` : ''}
      <label style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:10px;">
        <input type="checkbox" ${Shifts.required() ? 'checked' : ''} onchange="Core.get().settings.shiftRequired=this.checked;Core.save();UI.toast('اتحفظ','success')">
        الوردية إجبارية على الكاشير (مايبيعش من غير ما يفتحها)</label>
      <div class="table-wrapper" style="max-height:55vh;overflow:auto;"><table>
        <thead><tr><th>رقم</th><th>الكاشير</th><th>الفتح</th><th>المفروض</th><th>اتعدّ</th><th>النتيجة</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="7" class="text-center py-6 text-gray-400">لسه مفيش ورديات اتقفلت</td></tr>'}</tbody></table></div>`, 820);
  },

  /* شريط الوردية فوق شاشة البيع */
  barHTML: () => {
    const sh = Shifts.current();
    /* V19.5: زرار "افتح الوردية" اتشال من شاشة البيع — أول فاتورة بتفتح الوردية لوحدها
       (checkout ← Shifts.ensureOpen)، فمفيش داعى لزرار ياخد مكان */
    if (!sh) return '';
    const t = new Date(sh.openedAt);
    return `<span class="badge" style="background:#dcfce7;color:#166534;font-size:12px;">🟢 وردية ${UI.esc(sh.userName)} من ${t.getHours() % 12 || 12}:${String(t.getMinutes()).padStart(2, '0')}</span>
      ${Auth.isAdmin() ? '<button class="btn btn-secondary btn-sm" onclick="Shifts.showX()">📄 X</button>' : ''}
      <button class="btn btn-secondary btn-sm" onclick="Shifts.closeDialog()">🔒 قفّل الوردية</button>`;
  },

  _refresh: () => {
    const el = document.getElementById('shiftBar');
    if (el) el.innerHTML = Shifts.barHTML();
    if (typeof DashboardModule !== 'undefined' && document.querySelector('#page-dashboard.active')) DashboardModule.render();
  },

  /* مهمة للمدير لو آخر وردية فيها عجز */
  tasks: () => {
    const out = [];
    Shifts.all().filter(s => s.status === 'closed' && (s.diff || 0) < -0.01 && !s.seenByAdmin).slice(-3).forEach(s =>
      out.push({ icon: '🔴', color: '#dc2626', text: `عجز ${Explain.money(-s.diff)} فى وردية ${s.userName} (Z ${s.zNo})`,
        actions: [{ label: '📄 التقرير', fn: `Shifts.showZ(${s.id})`, primary: true }, { label: '✔️ شفته', fn: `Shifts.seen(${s.id})` }] }));
    return out;
  },
  seen: (id) => { const s = Shifts.all().find(x => x.id === id); if (s) { s.seenByAdmin = true; Core.save(); Shifts._refresh(); } }
};

if (typeof window !== 'undefined') window.Shifts = Shifts;
