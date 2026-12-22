/* ============================================================
   attendance.js — 🕘 V20.3: كشف الحضور اليومى + الحضور بالكود
   ============================================================
   الكشف اليومى هو الافتراضى: المدير يعلّم كل موظف (حاضر • غياب
   بعذر • بدون عذر • مرضى • إجازة سنوية • إذن ساعات) + الحضور
   والانصراف. التأخير والإضافى بيتحسبوا لوحدهم من الوردية (HR).
   اللى ليه دخول بيتسجّل حضوره مع فتح الوردية.
   ============================================================ */
'use strict';

const AttendanceModule = {
  _day: null,

  html: () => {
    const day = AttendanceModule._day || HR._day();
    const list = HR.active(), c = HR.cfg();
    const rows = list.map(e => {
      const a = HR.getAtt(e.id, day), off = HR.isDayOff(e, day);
      const st = a ? a.status : (off ? 'off' : '');
      const sh = HR.shiftOf(e);
      const late = a && a.lateMin > c.graceMin ? `<span class="ac-tag warn">متأخر ${a.lateMin} د${HR.lateDays(a.lateMin) ? ' ← خصم مقترح ' + HR.lateDays(a.lateMin) + ' يوم' : ''}</span>` : '';
      const ot = a && a.otMin ? `<span class="ac-tag free">إضافى ${a.otMin} د</span>` : '';
      return `<tr data-emp="${e.id}"><td><b>${UI.esc(e.name)}</b><small>${UI.esc(sh.name)} ${sh.start} لـ ${sh.end}${a && a.via === 'shift' ? ' • من الوردية' : a && a.via === 'code' ? ' • بالكود' : ''}</small></td>
        <td><select class="form-select hr-st" data-k="status"><option value="">⏳ لسه</option>${Object.keys(HR.STATUSES).map(k => `<option value="${k}" ${st === k ? 'selected' : ''}>${HR.STATUSES[k].icon} ${HR.STATUSES[k].label}</option>`).join('')}</select></td>
        <td><input type="time" class="form-input" data-k="in" value="${a && a.in ? a.in : ''}"></td>
        <td><input type="time" class="form-input" data-k="out" value="${a && a.out ? a.out : ''}"></td>
        <td><input type="number" min="0" class="form-input ac-mini" data-k="permMin" value="${a && a.permMin ? a.permMin : ''}" placeholder="دقايق"></td>
        <td>${late} ${ot}</td></tr>`;
    }).join('');
    return `<div class="ac-card">
      <div class="ac-row" style="align-items:center;"><div style="flex:0 0 auto;"><input type="date" class="form-input" value="${day}" onchange="AttendanceModule.setDay(this.value)"></div>
        <div class="ac-btns" style="margin:0;"><button class="btn btn-secondary" onclick="AttendanceModule.allPresent()">✅ اللى لسه = حاضر فى ميعاده</button>
          ${c.codeAttend ? '<button class="btn btn-secondary" onclick="AttendanceModule.openKiosk()">🔢 تسجيل بالكود</button>' : ''}</div></div>
      ${list.length ? `<table class="ac-tbl" style="margin-top:10px;"><tr><th>الموظف</th><th>الحالة</th><th>حضور</th><th>انصراف</th><th>إذن</th><th></th></tr>${rows}</table>
        <div class="ac-btns"><button class="btn btn-primary" onclick="AttendanceModule.save()">💾 حفظ الكشف</button></div>`
        : '<div class="ac-empty">ضيف موظفين الأول</div>'}
      <div class="ac-note">التأخير بعد السماح (${c.graceMin} دقيقة) والإضافى بيتحسبوا من الوردية لوحدهم — والخصم «مقترح» بيتراجع فى المسير.</div></div>`;
  },
  setDay: (d) => { AttendanceModule._day = d; EmployeesModule.render(); },
  save: () => {
    const day = AttendanceModule._day || HR._day();
    let n = 0;
    document.querySelectorAll('#page-employees tr[data-emp]').forEach(tr => {
      const id = parseInt(tr.dataset.emp, 10), g = (k) => tr.querySelector(`[data-k="${k}"]`).value;
      const st = g('status');
      if (!st) { if (HR.getAtt(id, day)) HR.unmark(id, day); return; }
      HR.mark(id, day, { status: st, in: g('in'), out: g('out'), permMin: g('permMin') }); n++;
    });
    Core.log('كشف الحضور', `${day}: ${n} موظف`);
    Core.save(); UI.toast('✅ اتحفظ الكشف', 'success'); EmployeesModule.render();
  },
  allPresent: () => {
    document.querySelectorAll('#page-employees tr[data-emp]').forEach(tr => {
      const s = tr.querySelector('[data-k="status"]'); if (s.value) return;
      s.value = 'present';
      const e = HR.get(parseInt(tr.dataset.emp, 10)), sh = HR.shiftOf(e);
      const i = tr.querySelector('[data-k="in"]'); if (!i.value) i.value = sh.start;
    });
  },

  /* 🔢 الحضور بالكود: لوحة أرقام — أول مرة حضور، التانية انصراف */
  _code: '',
  openKiosk: () => {
    AttendanceModule._code = '';
    AcModal.open('hrKioskModal', {
      title: '🔢 تسجيل الحضور بالكود',
      body: `<div class="ac-note" style="text-align:center;">اكتب كودك (4 أرقام) — أول مرة فى اليوم حضور، والتانية انصراف</div>
        <div class="hr-dots" id="hk_dots"></div><div id="hk_msg" class="ac-note" style="text-align:center;min-height:22px;"></div>
        <div class="hr-kiosk">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, '✓'].map(k => `<button type="button" onclick="AttendanceModule.key('${k}')">${k}</button>`).join('')}</div>`
    });
  },
  key: (k) => {
    if (k === '⌫') AttendanceModule._code = AttendanceModule._code.slice(0, -1);
    else if (k === '✓') return AttendanceModule.submit();
    else if (AttendanceModule._code.length < 4) AttendanceModule._code += k;
    const d = document.getElementById('hk_dots'); if (d) d.textContent = '●'.repeat(AttendanceModule._code.length);
    if (AttendanceModule._code.length === 4) AttendanceModule.submit();
  },
  submit: () => {
    const r = HR.codeAttend(AttendanceModule._code);
    AttendanceModule._code = '';
    const d = document.getElementById('hk_dots'); if (d) d.textContent = '';
    const m = document.getElementById('hk_msg');
    if (!r.ok) { if (m) m.innerHTML = `<span style="color:#dc2626;">❌ ${r.msg}</span>`; return; }
    Core.save();
    try { if (document.body.dataset.page === 'employees') EmployeesModule.render(); } catch (_) {}
    if (m) m.innerHTML = `<span style="color:#16a34a;font-size:16px;">${r.kind === 'in' ? '✅ أهلاً' : '👋 مع السلامة'} يا ${UI.esc(r.emp.name)} — ${r.kind === 'in' ? 'حضور' : 'انصراف'} ${r.time}</span>`;
  }
};

if (typeof window !== 'undefined') window.AttendanceModule = AttendanceModule;
