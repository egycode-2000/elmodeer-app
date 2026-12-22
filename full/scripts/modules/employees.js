/* ============================================================
   employees.js — 👥 V20.3: شاشة «الموظفين»
   ============================================================
   تبويبات: الموظفين • الحضور (لو المنظومة كاملة) • المسير.
   ⚙️ إعدادات الموظفين: المفتاح (مقفولة • مرتبات بس • كاملة)
   والسماح والشرايح والورديات والإجازات وكود الحضور.
   الحسبة كلها فى HR و Payroll — الشاشة دى بتعرض وبتسجّل بس.
   ============================================================ */
'use strict';

const EmployeesModule = {
  _tab: 'list',
  _x: {},

  render: () => {
    const page = document.getElementById('page-employees'); if (!page) return;
    if (!HR.on()) { page.innerHTML = EmployeesModule._offHTML(); return; }
    if (EmployeesModule._tab === 'att' && !HR.full()) EmployeesModule._tab = 'list';
    const tabs = [['list', '👥 الموظفين'], ...(HR.full() ? [['att', '🕘 الحضور']] : []), ['pay', '🧾 المسير']];
    let body = '';
    if (EmployeesModule._tab === 'att') body = AttendanceModule.html();
    else if (EmployeesModule._tab === 'pay') body = PayrollUI.html();
    else body = EmployeesModule._listHTML();
    page.innerHTML = `<div class="ac-page">
      <div class="ac-top" style="align-items:center;"><div><h1>👥 الموظفين</h1><div class="ac-sub" style="margin:0;">المنظومة: ${HR.MODES[HR.mode()]} • سعر اليوم = المرتب على 30</div></div>
        <div class="ac-acts">${EmployeesModule._tab === 'list' ? '<button class="btn btn-primary" onclick="EmployeesModule.openEdit()">➕ موظف جديد</button>' : ''}
          <button class="btn btn-secondary" onclick="EmployeesModule.openSettings()">⚙️ إعدادات الموظفين</button></div></div>
      <div class="hr-tabs">${tabs.map(([k, l]) => `<button class="ac-pill ${EmployeesModule._tab === k ? 'on' : ''}" onclick="EmployeesModule.tab('${k}')">${l}</button>`).join('')}</div>
      ${body}</div>`;
  },
  tab: (k) => { EmployeesModule._tab = k; EmployeesModule.render(); },

  _offHTML: () => `<div class="ac-page"><h1>👥 الموظفين</h1>
    <div class="ac-card hr-off"><div class="big">🧑‍💼</div>
      <h3 style="font-size:19px;font-weight:900;margin:8px 0;">المنظومة مقفولة — صاحب المعرض بيدير لوحده</h3>
      <div class="ac-note" style="font-size:14px;line-height:1.9;">لو عندك موظفين تقدر تشغّل:<br>
        <b>مرتبات بس</b>: كارت لكل موظف + سلف + دفعات تحت الحساب + مكافأة وجزاء + المسير آخر الشهر.<br>
        <b>كاملة</b>: كل ده + الحضور والورديات والتأخير والإضافى والإجازات.</div>
      <div class="ac-pills" style="justify-content:center;margin-top:16px;">
        <button class="btn btn-primary" onclick="EmployeesModule.setMode('salaries')">💵 شغّل «مرتبات بس»</button>
        <button class="btn btn-success" onclick="EmployeesModule.setMode('full')">🕘 شغّل «كاملة»</button></div></div></div>`,
  setMode: (m) => { HR.setCfg({ mode: m }); Core.log('منظومة الموظفين', HR.MODES[m]); Core.save(); EmployeesModule.render(); },

  _listHTML: () => {
    const list = HR.all();
    if (!list.length) return '<div class="ac-card ac-empty">لسه مفيش موظفين — «➕ موظف جديد»</div>';
    const today = HR._day(), M = Explain.money;
    return `<div class="ac-grid">${list.map(e => {
      const bal = Payroll.balance(e.id), a = HR.full() ? HR.getAtt(e.id, today) : null;
      const st = a ? `${HR.STATUSES[a.status].icon} ${HR.STATUSES[a.status].label}${a.in ? ' ' + a.in : ''}${a.lateMin > HR.cfg().graceMin ? ` <span class="ac-tag warn">متأخر ${a.lateMin} د</span>` : ''}` : (HR.full() ? (HR.isDayOff(e, today) ? '🛌 يوم أجازته' : '⏳ لسه مااتعلّمش') : '');
      const user = e.userId && typeof Auth !== 'undefined' ? (Auth.users().find(u => u.id === e.userId) || {}).name : '';
      return `<div class="ac-card hr-card" style="${e.active === false ? 'opacity:.55;' : ''}" onclick="EmployeesModule.openEmp(${e.id})">
        <div class="ac-ch"><div class="ac-av" style="background:#7c3aed">${UI.esc(e.name.charAt(0))}</div><div><b>${UI.esc(e.name)}</b><small>${UI.esc(e.job || 'موظف')}${e.active === false ? ' • موقوف' : ''}</small></div>
          <div class="ac-tot"><small>${e.salaryType === 'daily' ? 'اليومية' : 'المرتب'}</small><b>${M(e.salary || 0)}</b></div></div>
        <div class="hr-meta"><span class="ac-tag ${bal > 0.009 ? 'warn' : bal < -0.009 ? 'gray' : 'free'}">${Payroll.balanceText(bal)}</span>
          ${user ? `<span class="ac-tag gray">🔑 دخول: ${UI.esc(user)}</span>` : '<span class="ac-tag gray">من غير دخول</span>'}
          ${st ? `<span class="ac-tag gray">${st}</span>` : ''}</div></div>`;
    }).join('')}</div>`;
  },

  /* ---------- ➕ ✏️ كارت الموظف ---------- */
  openEdit: (id) => {
    const e = id ? HR.get(id) : null, c = HR.cfg();
    const users = (typeof Auth !== 'undefined' ? Auth.users() : []).filter(u => u.active !== false);
    EmployeesModule._x = { salaryType: e ? e.salaryType : 'monthly' };
    AcModal.open('hrEmpModal', {
      title: e ? `✏️ ${UI.esc(e.name)}` : '➕ موظف جديد',
      body: `<div class="ac-row"><div><label class="ac-lbl">الاسم</label><input id="he_name" class="form-input" value="${e ? UI.esc(e.name) : ''}"></div>
          <div><label class="ac-lbl">الوظيفة</label><input id="he_job" class="form-input" value="${e ? UI.esc(e.job || '') : ''}" placeholder="كاشير • مخزنجى • شيّال"></div></div>
        <div class="ac-row"><div><label class="ac-lbl">الموبايل</label><input id="he_phone" class="form-input" dir="ltr" value="${e ? UI.esc(e.phone || '') : ''}"></div>
          <div><label class="ac-lbl">المرتب</label>${AcModal.pills('hest', [['monthly', 'شهرى'], ['daily', 'يومية']], EmployeesModule._x.salaryType, 'EmployeesModule._pill')}
          <input id="he_sal" type="number" min="0" class="form-input" style="margin-top:6px;" value="${e ? e.salary || '' : ''}" placeholder="المبلغ"></div></div>
        ${HR.full() ? `<div class="ac-row"><div><label class="ac-lbl">الوردية</label><select id="he_shift" class="form-select">${c.shifts.map(s => `<option value="${s.id}" ${e && e.shiftId === s.id ? 'selected' : ''}>${UI.esc(s.name)} (${s.start} لـ ${s.end})</option>`).join('')}</select></div>
          <div><label class="ac-lbl">يوم الأجازة</label><select id="he_off" class="form-select"><option value="">مفيش</option>${HR.DAYS.map((d, i) => `<option value="${i}" ${e && e.dayOff === i ? 'selected' : ''}>${d}</option>`).join('')}</select></div></div>` : ''}
        <label class="ac-lbl">له دخول على البرنامج؟</label>
        <select id="he_user" class="form-select"><option value="">لأ — من غير دخول (الحضور من الكشف اليومى${c.codeAttend ? ' أو الكود' : ''})</option>${users.map(u => `<option value="${u.id}" ${e && e.userId === u.id ? 'selected' : ''}>أيوه — ${UI.esc(u.name)}</option>`).join('')}</select>
        ${HR.full() && c.codeAttend ? `<label class="ac-lbl">كود الحضور (4 أرقام — بيسجّل حضور وانصراف بس)</label><input id="he_code" class="form-input ac-mini" inputmode="numeric" maxlength="4" value="${e ? UI.esc(e.code || '') : ''}">` : ''}
        ${c.annualLeave ? `<label class="ac-lbl">رصيد الإجازات السنوية (فاضى = ${c.annualDays} يوم)</label><input id="he_leave" type="number" min="0" class="form-input ac-mini" value="${e && e.leaveDays != null ? e.leaveDays : ''}">` : ''}
        ${e ? `<label class="ac-sw"><span>الموظف شغّال</span><input type="checkbox" id="he_active" ${e.active !== false ? 'checked' : ''}></label>`
          : `<label class="ac-lbl">رصيد افتتاحى (اختيارى)</label><div class="ac-row"><input id="he_ob" type="number" min="0" class="form-input" placeholder="المبلغ">
            <select id="he_obs" class="form-select"><option value="debt">متبقى عليه (سلفة قديمة)</option><option value="credit">له عندنا</option></select></div>`}`,
      foot: `<button class="btn btn-primary main" onclick="EmployeesModule.saveEdit(${id || 0})">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('hrEmpModal')">إلغاء</button>`
    });
  },
  _pill: (name, v) => { EmployeesModule._x[name === 'hest' ? 'salaryType' : name] = v; document.querySelectorAll(`[data-pill="${name}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === v)); },
  saveEdit: (id) => {
    const g = (k) => { const el = document.getElementById(k); return el ? el.value : null; };
    const data = { name: g('he_name'), job: g('he_job'), phone: g('he_phone'), salary: g('he_sal'), salaryType: EmployeesModule._x.salaryType,
      shiftId: g('he_shift'), dayOff: g('he_off'), userId: g('he_user'), code: g('he_code'), leaveDays: g('he_leave') };
    Object.keys(data).forEach(k => { if (data[k] == null) delete data[k]; });
    if (!data.salary || parseFloat(data.salary) <= 0) return UI.toast('اكتب المرتب', 'error');
    let r;
    if (id) { const a = document.getElementById('he_active'); data.active = a ? a.checked : true; r = HR.update(id, data); }
    else { const ob = parseFloat(g('he_ob')) || 0; data.opening = g('he_obs') === 'credit' ? ob : -ob; r = HR.add(data); }
    if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('hrEmpModal'); Core.save(); UI.toast('✅ اتحفظ', 'success'); EmployeesModule.render();
    if (id && document.getElementById('hrPageModal')) EmployeesModule.openEmp(id);
  },

  /* ---------- 👤 صفحة الموظف: الحضور + كشف الحساب + الحركات ---------- */
  openEmp: (id) => {
    const e = HR.get(id); if (!e) return;
    const M = Explain.money, month = Core.localMonth ? Core.localMonth() : new Date().toISOString().slice(0, 7);
    const bal = Payroll.balance(id), st = Payroll.statement(id).slice().reverse();
    const sm = HR.full() ? HR.monthSummary(id, month) : null, left = HR.leaveLeft(id);
    const adv = Payroll.advanceOpen(id);
    AcModal.open('hrPageModal', {
      wide: true,
      title: `👤 ${UI.esc(e.name)}${e.job ? ' — ' + UI.esc(e.job) : ''}`,
      body: `<div class="ac-top">
          <div class="ac-kpi"><small>الرصيد</small><b style="color:${bal < -0.009 ? '#dc2626' : bal > 0.009 ? '#16a34a' : 'inherit'}">${Payroll.balanceText(bal)}</b></div>
          <div class="ac-kpi"><small>${e.salaryType === 'daily' ? 'اليومية' : 'المرتب الشهرى'}</small><b>${M(e.salary || 0)}</b><small>سعر اليوم ${M(HR.dayRate(e))}</small></div>
          ${adv > 0.009 ? `<div class="ac-kpi"><small>سلفة لسه مااتخصمتش</small><b>${M(adv)}</b></div>` : ''}
          ${left != null ? `<div class="ac-kpi"><small>رصيد الإجازات السنوية</small><b>${left} يوم</b></div>` : ''}</div>
        ${sm ? `<div class="ac-card" style="margin-bottom:12px;"><b>🕘 حضور الشهر ده</b><div class="hr-meta">
          ${['present', 'absent', 'excused', 'sick', 'annual', 'permission', 'off'].filter(k => sm[k]).map(k => `<span class="ac-tag gray">${HR.STATUSES[k].icon} ${HR.STATUSES[k].label}: ${sm[k]}</span>`).join('')}
          ${sm.lateMin ? `<span class="ac-tag warn">تأخير ${sm.lateMin} د (خصم مقترح ${sm.lateDays} يوم)</span>` : ''}
          ${sm.otMin ? `<span class="ac-tag free">إضافى ${HR.r2(sm.otMin / 60)} ساعة</span>` : ''}
          ${sm.unmarked ? `<span class="ac-tag warn">${sm.unmarked} يوم مش متعلّم</span>` : ''}</div></div>` : ''}
        <div class="ac-btns" style="margin:0 0 12px;">
          <button class="btn btn-danger" onclick="EmployeesModule.openMove(${id},'advance')">💵 سلفة</button>
          <button class="btn btn-secondary" onclick="EmployeesModule.openMove(${id},'onaccount')">📆 دفعة تحت الحساب</button>
          <button class="btn btn-success" onclick="EmployeesModule.openMove(${id},'bonus')">🎁 مكافأة</button>
          <button class="btn btn-secondary" onclick="EmployeesModule.openMove(${id},'penalty')">⚠️ جزاء</button>
          <button class="btn btn-secondary" onclick="EmployeesModule.openEdit(${id})">✏️ تعديل</button>
          ${e.phone ? `<button class="btn btn-secondary" onclick="UI.waSend('${UI.esc(e.phone)}', Payroll.statementText(${id}))">📲 ابعتله كشفه</button>` : ''}</div>
        <b>📒 كشف الحساب</b>
        <table class="ac-tbl"><tr><th>التاريخ</th><th>الحركة</th><th>له عندنا</th><th>متبقى عليه</th><th>الرصيد</th><th></th></tr>
        ${st.length ? st.map(r => `<tr><td>${UI.dateOnly(r.date)}</td><td>${r.type === 'bonus' ? '🎁 ' : r.type === 'penalty' ? '⚠️ ' : ''}${UI.esc(r.label)}${r.note ? ` ${M(r.amount)}` : ''}${r.reason ? `<small>${UI.esc(r.reason)}</small>` : ''}${r.note ? `<small>${r.note} شهر ${UI.esc(r.month || '')}</small>` : ''}</td>
          <td class="ac-in">${r.credit ? M(r.credit) : '—'}</td><td class="ac-out">${r.debit ? M(r.debit) : '—'}</td>
          <td>${Payroll.balanceText(r.run)}</td>
          <td>${r.type !== 'payroll' ? `<button class="btn btn-secondary btn-sm" title="إلغاء" onclick="EmployeesModule.delMove(${r.id},${id})">↩️</button>` : ''}</td></tr>`).join('')
          : '<tr><td colspan="6" class="ac-empty">لسه مفيش حركات</td></tr>'}</table>
        <div class="ac-note">السلفة والدفعة تحت الحساب مش مصروف — فلوس على الموظف بتتخصم من مرتبه. المصروف بيتسجّل مرة واحدة لما تعتمد المسير.</div>`
    });
  },
  openMove: (id, type) => {
    const e = HR.get(id), T = Payroll.TYPES[type]; if (!e || !T) return;
    const month = Core.localMonth ? Core.localMonth() : '';
    AcModal.open('hrMoveModal', {
      title: `${T.label} — ${UI.esc(e.name)}`,
      body: `<label class="ac-lbl">المبلغ</label><input id="hm_amt" type="number" min="0" class="form-input ac-big">
        ${T.cash ? `<label class="ac-lbl">💳 هتطلع من</label><select id="hm_acc" class="form-select">${PayMethods.optionsHTML('cash')}</select>` : `<label class="ac-lbl">فى مسير شهر</label><input id="hm_month" type="month" class="form-input" value="${month}">`}
        <label class="ac-lbl">السبب</label><input id="hm_rsn" class="form-input" placeholder="${type === 'bonus' ? 'مثال: هابى باص — بيعة كبيرة' : type === 'penalty' ? 'مثال: ساد باص — زعّل عميل' : 'اختيارى'}">
        <div class="ac-note">${type === 'advance' ? 'السلفة مش مصروف — بتبقى «متبقى عليه» وبتتخصم من المسير (كلها أو قسط).' : type === 'onaccount' ? 'الدفعة تحت الحساب مش مصروف — بتتخصم من مرتب الشهر فى المسير.' : 'بتدخل فى مسير الشهر — الإجمالى بيتغيّر لما تعتمده.'}</div>`,
      foot: `<button class="btn btn-primary main" onclick="EmployeesModule.saveMove(${id},'${type}')">✅ تسجيل</button><button class="btn btn-secondary" onclick="AcModal.close('hrMoveModal')">إلغاء</button>`
    });
  },
  saveMove: (id, type) => {
    const r = Payroll.addMove({ empId: id, type, amount: AcModal.num('hm_amt'), methodId: AcModal.val('hm_acc') || null, month: AcModal.val('hm_month') || undefined, reason: AcModal.val('hm_rsn') });
    if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('hrMoveModal'); Core.save(); UI.toast('✅ اتسجّلت', 'success'); EmployeesModule.render(); EmployeesModule.openEmp(id);
  },
  delMove: async (mid, id) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('إلغاء حركة موظف'))) return;
    if (!UI.confirm('تلغى الحركة دى؟ لو فيها فلوس هترجع للحساب.')) return;
    const r = Payroll.removeMove(mid); if (!r.ok) return UI.toast(r.msg, 'error');
    Core.save(); EmployeesModule.render(); EmployeesModule.openEmp(id);
  },

  /* ---------- ⚙️ إعدادات الموظفين ---------- */
  openSettings: () => {
    const c = HR.cfg();
    EmployeesModule._x.mode = c.mode;
    const tier = (t, i) => `<div class="ac-row" style="align-items:center;margin-top:4px;"><span style="flex:0 0 auto;min-width:0;">بعد</span><input type="number" min="0" class="form-input ac-mini" id="hs_ta${i}" value="${t ? t.after : ''}"><span style="flex:0 0 auto;min-width:0;">دقيقة ← خصم</span>
      <select id="hs_td${i}" class="form-select ac-mini">${[['', '—'], ['0.25', 'ربع يوم'], ['0.5', 'نص يوم'], ['1', 'يوم']].map(([v, l]) => `<option value="${v}" ${t && String(t.days) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
    AcModal.open('hrSetModal', {
      title: '⚙️ إعدادات الموظفين',
      body: `<label class="ac-lbl">المنظومة</label>${AcModal.pills('hsm', [['off', 'مقفولة (صاحب المعرض بيدير لوحده)'], ['salaries', 'مرتبات بس'], ['full', 'كاملة']], c.mode, 'EmployeesModule._modePill')}
        <label class="ac-lbl">⏰ سماح التأخير (دقايق)</label><input id="hs_grace" type="number" min="0" class="form-input ac-mini" value="${c.graceMin}">
        <label class="ac-lbl">شرايح التأخير بعد السماح (مقترح — بتتراجع فى المسير)</label>${[0, 1, 2].map(i => tier(c.lateTiers[i], i)).join('')}
        <div class="ac-row"><div><label class="ac-lbl">غياب بدون عذر = خصم كام يوم</label><input id="hs_abs" type="number" min="0" step="0.5" class="form-input" value="${c.absentDays}"></div>
          <div><label class="ac-lbl">غياب بعذر = خصم كام يوم</label><input id="hs_exc" type="number" min="0" step="0.5" class="form-input" value="${c.excusedDays}"></div>
          <div><label class="ac-lbl">الإضافى: الساعة × كام</label><input id="hs_ot" type="number" min="0" step="0.25" class="form-input" value="${c.overtimeRate}"></div></div>
        <label class="ac-sw"><span>🤒 الإجازة المرضى مدفوعة (مابتتخصمش)</span><input type="checkbox" id="hs_sick" ${c.sickPaid ? 'checked' : ''}></label>
        <label class="ac-sw"><span>🌴 رصيد إجازات سنوية <input id="hs_ad" type="number" min="0" class="form-input ac-mini" value="${c.annualDays}"> يوم</span><input type="checkbox" id="hs_annual" ${c.annualLeave ? 'checked' : ''}></label>
        <label class="ac-sw"><span>🔢 الحضور بكود 4 أرقام (للى ملوش دخول — بيسجّل حضور بس)</span><input type="checkbox" id="hs_code" ${c.codeAttend ? 'checked' : ''}></label>
        <label class="ac-lbl">🕘 الورديات</label><div id="hs_shifts">${c.shifts.map((s, i) => EmployeesModule._shiftRow(s, i)).join('')}</div>
        <button class="btn btn-secondary btn-sm" onclick="EmployeesModule.addShiftRow()">➕ وردية</button>`,
      foot: `<button class="btn btn-primary main" onclick="EmployeesModule.saveSettings()">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('hrSetModal')">إلغاء</button>`
    });
  },
  _shiftRow: (s, i) => `<div class="ac-row" style="align-items:center;margin-top:4px;" data-shift="${UI.esc(s.id || '')}"><input class="form-input" data-k="name" value="${UI.esc(s.name || '')}" placeholder="اسم الوردية">
    <input type="time" class="form-input" data-k="start" value="${s.start || '09:00'}"><input type="time" class="form-input" data-k="end" value="${s.end || '18:00'}"></div>`,
  addShiftRow: () => { const w = document.getElementById('hs_shifts'); if (w) w.insertAdjacentHTML('beforeend', EmployeesModule._shiftRow({ id: 'sh' + Date.now().toString(36), name: '' }, 0)); },
  _modePill: (name, v) => { EmployeesModule._x.mode = v; document.querySelectorAll(`[data-pill="${name}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === v)); },
  saveSettings: () => {
    const n = (id, d) => { const v = parseFloat(AcModal.val(id)); return isNaN(v) ? d : Math.max(0, v); };
    const ck = (id) => !!(document.getElementById(id) || {}).checked;
    const tiers = [0, 1, 2].map(i => ({ after: n('hs_ta' + i, null), days: n('hs_td' + i, null) })).filter(t => t.after != null && t.days);
    const shifts = [...document.querySelectorAll('#hs_shifts [data-shift]')].map(r => ({ id: r.dataset.shift, name: r.querySelector('[data-k=name]').value.trim(), start: r.querySelector('[data-k=start]').value, end: r.querySelector('[data-k=end]').value }))
      .filter(s => s.name && s.start && s.end);
    HR.setCfg({ mode: EmployeesModule._x.mode, graceMin: n('hs_grace', 15), lateTiers: tiers, absentDays: n('hs_abs', 1), excusedDays: n('hs_exc', 1), overtimeRate: n('hs_ot', 1),
      sickPaid: ck('hs_sick'), annualLeave: ck('hs_annual'), annualDays: n('hs_ad', 21), codeAttend: ck('hs_code'), ...(shifts.length ? { shifts } : {}) });
    Core.log('إعدادات الموظفين', `المنظومة: ${HR.MODES[HR.mode()]}`);
    AcModal.close('hrSetModal'); Core.save(); UI.toast('✅ اتحفظت الإعدادات', 'success'); EmployeesModule.render();
  }
};

if (typeof window !== 'undefined') window.EmployeesModule = EmployeesModule;
