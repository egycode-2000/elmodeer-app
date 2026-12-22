/* ============================================================
   payroll-ui.js — 🧾 V20.3: شاشة المسير
   ============================================================
   كل موظف سطر: الأساسى • خصم الغياب • خصم التأخير • الإضافى •
   المكافآت والجزاءات • الإجمالى • دفعات تحت الحساب • يتخصم من
   السلفة • الصافى للصرف. الخصم والإضافى «مقترحين» — المدير
   بيعدّلهم ويوافق (✅ اعتماد) ← مصروف «مرتبات» مرة واحدة.
   بعد الاعتماد: «💵 صرف» (مش مصروف — المصروف اتحسب خلاص).
   ============================================================ */
'use strict';

const PayrollUI = {
  _month: null,

  html: () => {
    const month = PayrollUI._month || (Core.localMonth ? Core.localMonth() : new Date().toISOString().slice(0, 7));
    const lines = Payroll.run(month), M = Explain.money, full = HR.full();
    const inp = (L, k, v) => L.posted ? M(v) : `<input type="number" min="0" class="form-input ac-mini" data-k="${k}" value="${v}" oninput="PayrollUI.recalc(${L.empId})">`;
    const rows = lines.map(L => {
      const P = L.posted, left = P ? Payroll.leftToPay(P.id) : 0;
      const src = P || L;
      return `<tr data-emp="${L.empId}"><td><b>${UI.esc(L.name)}</b><small>${L.salaryType === 'daily' ? 'يومية ' + M(L.salary) : 'شهرى • سعر اليوم ' + M(L.dayRate)}</small>
          ${L.sm && L.sm.unmarked ? `<small style="color:#b45309;">⚠️ ${L.sm.unmarked} يوم مش متعلّم فى الحضور</small>` : ''}
          ${L.manualExp > 0 ? `<small style="color:#b45309;">⚠️ فيه مصروف مرتب ${M(L.manualExp)} متسجّل يدوى الشهر ده — راجع عشان مايتحسبش مرتين</small>` : ''}</td>
        <td>${L.salaryType === 'daily' && !P ? `<input type="number" min="0" class="form-input ac-mini" data-k="days" value="${L.days != null ? L.days : ''}" placeholder="أيام" oninput="PayrollUI.recalc(${L.empId})"><small data-o="base">${M(L.base)}</small>` : M(src.base)}</td>
        ${full ? `<td>${inp(L, 'absentAmt', src.absentAmt)}${L.sm && !P ? `<small>${['absent', 'excused', 'sick'].filter(k => L.sm[k]).map(k => HR.STATUSES[k].label + ' ' + L.sm[k]).join(' • ')}</small>` : ''}</td>
          <td>${inp(L, 'lateAmt', src.lateAmt)}${L.sm && L.sm.lateMin && !P ? `<small>${L.sm.lateMin} د ← ${L.sm.lateDays} يوم</small>` : ''}</td>
          <td>${inp(L, 'otAmt', src.otAmt)}${L.sm && L.sm.otMin && !P ? `<small>${HR.r2(L.sm.otMin / 60)} ساعة</small>` : ''}</td>` : ''}
        <td>${src.bonus ? `<span class="ac-in">+ ${M(src.bonus)}</span>` : ''}${src.penalty ? `<br><span class="ac-out">تم تنزيل ${M(src.penalty)}</span>` : ''}${!src.bonus && !src.penalty ? '—' : ''}</td>
        <td><b data-o="gross">${M(src.gross)}</b></td>
        <td>${src.onAccount ? 'تم تنزيل ' + M(src.onAccount) : '—'}</td>
        <td>${P ? (P.advDeduct ? 'تم تنزيل ' + M(P.advDeduct) : '—') : (L.advOpen > 0 ? `${inp(L, 'advDeduct', L.advDeduct)}<small>عليه ${M(L.advOpen)}</small>` : '—')}</td>
        <td><b data-o="net">${M(src.net)}</b></td>
        <td>${P ? `<span class="ac-tag free">✅ اتعتمد</span>${left > 0.009 ? `<div class="ac-btns"><button class="btn btn-success btn-sm" onclick="PayrollUI.openPay(${P.id})">💵 صرف ${M(left)}</button></div>` : '<small>اتصرف كله</small>'}
            <button class="btn btn-secondary btn-sm" style="margin-top:4px;" onclick="PayrollUI.unpost(${P.id})">↩️ إلغاء الاعتماد</button>`
          : `<label class="ac-note" style="margin:0;"><input type="checkbox" data-k="ok" ${L.gross > 0 ? 'checked' : ''}> موافق</label>`}</td></tr>`;
    }).join('');
    const pend = lines.filter(L => !L.posted).length;
    return `<div class="ac-card">
      <div class="ac-row" style="align-items:center;"><div style="flex:0 0 auto;"><input type="month" class="form-input" value="${month}" onchange="PayrollUI.setMonth(this.value)"></div>
        <div class="ac-note" style="margin:0;">الخصم والإضافى مقترحين من الحضور — عدّلهم قبل الاعتماد. المصروف بيتسجّل مرة واحدة لما تعتمد.</div></div>
      ${lines.length ? `<div style="overflow:auto;"><table class="ac-tbl" style="margin-top:10px;min-width:${full ? 1050 : 800}px;"><tr><th>الموظف</th><th>الأساسى</th>${full ? '<th>خصم الغياب</th><th>خصم التأخير</th><th>الإضافى</th>' : ''}
        <th>مكافأة وجزاء</th><th>الإجمالى</th><th>تحت الحساب</th><th>من السلفة</th><th>الصافى للصرف</th><th></th></tr>${rows}</table></div>
        ${pend ? `<div class="ac-btns"><button class="btn btn-success" onclick="PayrollUI.post()">✅ اعتماد المسير (${pend})</button></div>` : ''}`
        : '<div class="ac-empty">ضيف موظفين الأول</div>'}</div>`;
  },
  setMonth: (m) => { PayrollUI._month = m; EmployeesModule.render(); },
  _edits: (tr) => {
    const o = {};
    tr.querySelectorAll('input[data-k]').forEach(i => { if (i.dataset.k !== 'ok') o[i.dataset.k] = i.value; });
    return o;
  },
  recalc: (empId) => {
    const tr = document.querySelector(`#page-employees tr[data-emp="${empId}"]`); if (!tr) return;
    const month = PayrollUI._month || Core.localMonth();
    const L = Payroll.apply(Payroll.compute(empId, month), PayrollUI._edits(tr));
    const set = (k, v) => { const el = tr.querySelector(`[data-o="${k}"]`); if (el) el.textContent = Explain.money(v); };
    set('base', L.base); set('gross', L.gross); set('net', L.net);
  },
  post: () => {
    const month = PayrollUI._month || Core.localMonth();
    const trs = [...document.querySelectorAll('#page-employees tr[data-emp]')].filter(tr => { const c = tr.querySelector('input[data-k="ok"]'); return c && c.checked; });
    if (!trs.length) return UI.toast('علّم «موافق» على الموظفين اللى هتعتمدهم', 'error');
    const items = trs.map(tr => ({ id: parseInt(tr.dataset.emp, 10), edits: PayrollUI._edits(tr) }));
    const total = items.reduce((a, x) => a + Payroll.apply(Payroll.compute(x.id, month), x.edits).gross, 0);
    if (!UI.confirm(`اعتماد مسير ${month} لـ ${items.length} موظف؟\nالإجمالى ${Explain.money(total)} هيتسجّل مصروف «مرتبات» مرة واحدة.`)) return;
    const errs = [];
    items.forEach(x => { const r = Payroll.post(x.id, month, x.edits); if (!r.ok) errs.push(r.msg); });
    Core.save();
    if (errs.length) UI.toast(errs.join(' • '), 'error'); else UI.toast('✅ اتعتمد المسير', 'success');
    EmployeesModule.render();
  },
  unpost: async (runId) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('إلغاء اعتماد المسير'))) return;
    const paid = Payroll.paidFor(runId);
    if (!UI.confirm(`تلغى اعتماد المسير ده؟ مصروف المرتب هيتشال.${paid > 0 ? `\n⚠️ اتصرف عليه ${Explain.money(paid)} — الصرف هيفضل فى كشف الموظف (متبقى عليه) لحد ما تعتمد تانى.` : ''}`)) return;
    Payroll.unpost(runId); Core.save(); UI.toast('اتلغى الاعتماد', 'success'); EmployeesModule.render();
  },
  openPay: (runId) => {
    const r = Payroll.runs().find(x => x.id === runId); if (!r) return;
    const e = HR.get(r.empId) || {};
    AcModal.open('hrPayModal', {
      title: `💵 صرف مرتب ${UI.esc(e.name || '')} — ${r.month}`,
      body: `<label class="ac-lbl">المبلغ</label><input id="hp_amt" type="number" min="0" class="form-input ac-big" value="${Payroll.leftToPay(runId)}">
        <label class="ac-lbl">💳 هيطلع من</label><select id="hp_acc" class="form-select">${PayMethods.optionsHTML('cash')}</select>
        <div class="ac-note">الصرف مش مصروف جديد — المصروف اتسجّل لما اعتمدت المسير.</div>`,
      foot: `<button class="btn btn-success main" onclick="PayrollUI.doPay(${runId})">✅ صرف</button><button class="btn btn-secondary" onclick="AcModal.close('hrPayModal')">إلغاء</button>`
    });
  },
  doPay: (runId) => {
    const r = Payroll.pay(runId, AcModal.num('hp_amt'), AcModal.val('hp_acc'));
    if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('hrPayModal'); Core.save(); UI.toast('✅ اتصرف', 'success'); EmployeesModule.render();
  }
};

if (typeof window !== 'undefined') window.PayrollUI = PayrollUI;
