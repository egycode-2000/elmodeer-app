/* ============================================================
   hr.js — 👥 V20.3: الموظفين والحضور والورديات
   ============================================================
   منظومة اختيارية بمفتاح 3 مستويات (S.settings.hr.mode):
     off       مقفولة — صاحب المعرض بيدير لوحده (الافتراضى)
     salaries  مرتبات بس (من غير حضور)
     full      كاملة: حضور + ورديات + تأخير + إضافى + إجازات
   «موظف» ≠ «حساب دخول»: الموظف ممكن يبقى مربوط بمستخدم (userId)
   أو لأ (الشيّال والمخزنجى). الحضور:
     • اللى ليه دخول ← مع فتح الوردية (والانصراف مع تقفيلها)
     • اللى ملوش ← كشف الحضور اليومى (الافتراضى) أو كود 4 أرقام
   كل الخصم «مقترح» — المسير (payroll.js) فيه موافقة المدير.
   سعر اليوم = المرتب على 30. الوثيقة: docs/ACCOUNTS-DOC-V20.3.md
   ============================================================ */
'use strict';

const HR = {
  MODES: { off: 'مقفولة', salaries: 'مرتبات بس', full: 'كاملة' },
  STATUSES: {
    present:    { label: 'حاضر',             icon: '✅' },
    absent:     { label: 'غياب بدون عذر',     icon: '❌' },
    excused:    { label: 'غياب بعذر',         icon: '📝' },
    sick:       { label: 'مرضى',              icon: '🤒' },
    annual:     { label: 'إجازة سنوية',       icon: '🌴' },
    permission: { label: 'إذن ساعات',         icon: '⏱️' },
    off:        { label: 'يوم أجازته',        icon: '🛌' }
  },
  DAYS: ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'],

  defaults: () => ({
    mode: 'off', graceMin: 15,
    lateTiers: [{ after: 15, days: 0.25 }, { after: 60, days: 0.5 }, { after: 120, days: 1 }],
    absentDays: 1, excusedDays: 1, sickPaid: true, overtimeRate: 1,
    annualLeave: false, annualDays: 21, codeAttend: false,
    shifts: [{ id: 'sh1', name: 'صباحى', start: '09:00', end: '18:00' }]
  }),
  cfg: () => {
    const S = Core.get();
    const d = HR.defaults();
    S.settings.hr = Object.assign(d, S.settings.hr || {});
    if (!Array.isArray(S.settings.hr.shifts) || !S.settings.hr.shifts.length) S.settings.hr.shifts = d.shifts;
    if (!Array.isArray(S.settings.hr.lateTiers)) S.settings.hr.lateTiers = d.lateTiers;
    return S.settings.hr;
  },
  mode: () => HR.cfg().mode,
  on: () => HR.mode() !== 'off',
  full: () => HR.mode() === 'full',
  setCfg: (patch) => { Object.assign(HR.cfg(), patch || {}); },

  r2: (v) => Math.round((parseFloat(v) || 0) * 100) / 100,
  _day: (iso) => (Core.localDate ? Core.localDate(iso) : String(iso || '').slice(0, 10)),
  _hm: (d) => { d = d ? new Date(d) : new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); },
  _min: (hm) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(hm || '')); return m ? (+m[1]) * 60 + (+m[2]) : null; },

  /* ---------- الموظفين ---------- */
  all: () => { const S = Core.get(); if (!Array.isArray(S.employees)) S.employees = []; return S.employees; },
  active: () => HR.all().filter(e => e.active !== false),
  get: (id) => HR.all().find(e => e.id === id) || null,
  add: (data) => {
    const S = Core.get();
    const name = String((data || {}).name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الموظف' };
    const code = String(data.code || '').trim();
    if (code && !/^\d{4}$/.test(code)) return { ok: false, msg: 'كود الحضور 4 أرقام' };
    if (code && HR.all().some(e => e.code === code)) return { ok: false, msg: 'الكود ده مع موظف تانى' };
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.emp) S.nextIds.emp = (HR.all().reduce((a, e) => Math.max(a, e.id || 0), 0)) + 1;
    const e = HR._clean({ id: S.nextIds.emp++, active: true, createdAt: new Date().toISOString() }, data);
    HR.all().push(e);
    const ob = HR.r2(data.opening);
    if (ob && typeof Payroll !== 'undefined') Payroll.addMove({ empId: e.id, type: 'opening', amount: ob, reason: 'رصيد افتتاحى' });
    Core.log('موظف جديد', `${e.name}${e.job ? ' — ' + e.job : ''}`);
    return { ok: true, emp: e };
  },
  update: (id, data) => {
    const e = HR.get(id); if (!e) return { ok: false, msg: 'الموظف مش موجود' };
    const code = String((data || {}).code != null ? data.code : e.code || '').trim();
    if (code && !/^\d{4}$/.test(code)) return { ok: false, msg: 'كود الحضور 4 أرقام' };
    if (code && HR.all().some(x => x.id !== id && x.code === code)) return { ok: false, msg: 'الكود ده مع موظف تانى' };
    HR._clean(e, data);
    Core.log('تعديل موظف', e.name);
    return { ok: true, emp: e };
  },
  _clean: (e, d) => {
    d = d || {};
    if (d.name != null && String(d.name).trim()) e.name = String(d.name).trim();
    ['phone', 'job', 'code', 'userId', 'shiftId'].forEach(k => { if (d[k] != null) e[k] = String(d[k]).trim(); });
    if (d.salaryType != null) e.salaryType = d.salaryType === 'daily' ? 'daily' : 'monthly';
    if (d.salary != null) e.salary = Math.max(0, parseFloat(d.salary) || 0);
    if (d.dayOff != null) e.dayOff = d.dayOff === '' ? null : parseInt(d.dayOff, 10);
    if (d.leaveDays != null) e.leaveDays = d.leaveDays === '' ? null : Math.max(0, parseFloat(d.leaveDays) || 0);
    if (d.active != null) e.active = !!d.active;
    if (!e.salaryType) e.salaryType = 'monthly';
    return e;
  },
  byUser: (userId) => userId ? HR.active().find(e => e.userId && e.userId === userId) : null,

  /* ---------- الأسعار ---------- */
  shiftOf: (e) => { const c = HR.cfg(); return c.shifts.find(s => s.id === (e && e.shiftId)) || c.shifts[0]; },
  shiftHours: (e) => {
    const s = HR.shiftOf(e); const a = HR._min(s.start), b = HR._min(s.end);
    if (a == null || b == null) return 8;
    const h = ((b - a + 1440) % 1440) / 60; return h > 0 ? h : 8;
  },
  /* سعر اليوم = المرتب على 30 (الشهرى) — أو اليومية نفسها */
  dayRate: (e) => !e ? 0 : HR.r2(e.salaryType === 'daily' ? (e.salary || 0) : (e.salary || 0) / 30),
  hourRate: (e) => HR.r2(HR.dayRate(e) / HR.shiftHours(e)),

  /* ---------- الحضور ---------- */
  att: () => { const S = Core.get(); if (!Array.isArray(S.attendance)) S.attendance = []; return S.attendance; },
  getAtt: (empId, day) => HR.att().find(a => a.empId === empId && a.day === day) || null,
  isDayOff: (e, day) => e && e.dayOff != null && new Date(day + 'T12:00:00').getDay() === e.dayOff,
  lateMin: (e, inHM) => {
    const s = HR._min(HR.shiftOf(e).start), t = HR._min(inHM);
    return (s == null || t == null) ? 0 : Math.max(0, t - s);
  },
  overtimeMin: (e, outHM) => {
    const sh = HR.shiftOf(e), s = HR._min(sh.start), en = HR._min(sh.end), t = HR._min(outHM);
    if (s == null || en == null || t == null) return 0;
    const end = en < s ? en + 1440 : en, out = t < s ? t + 1440 : t;
    return Math.max(0, out - end);
  },
  /* شرايح التأخير بعد السماح ← كام يوم خصم (مقترح) */
  lateDays: (min) => {
    const c = HR.cfg();
    if (!min || min <= (parseFloat(c.graceMin) || 0)) return 0;
    let d = 0;
    c.lateTiers.slice().sort((a, b) => a.after - b.after).forEach(t => { if (min > (parseFloat(t.after) || 0)) d = parseFloat(t.days) || 0; });
    return d;
  },
  mark: (empId, day, patch) => {
    const e = HR.get(empId); if (!e) return { ok: false, msg: 'الموظف مش موجود' };
    day = day || HR._day();
    patch = patch || {};
    let a = HR.getAtt(empId, day);
    if (!a) { a = { empId, day }; HR.att().push(a); }
    if (patch.status && HR.STATUSES[patch.status]) a.status = patch.status;
    ['in', 'out', 'note', 'via'].forEach(k => { if (patch[k] != null) a[k] = String(patch[k]).trim(); });
    if (patch.permMin != null) a.permMin = Math.max(0, parseFloat(patch.permMin) || 0);
    if (!a.status) a.status = 'present';
    const working = a.status === 'present' || a.status === 'permission';
    a.lateMin = working && a.in ? HR.lateMin(e, a.in) : 0;
    a.otMin = working && a.out ? HR.overtimeMin(e, a.out) : 0;
    a.by = (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '';
    a.at = new Date().toISOString();
    return { ok: true, att: a };
  },
  unmark: (empId, day) => { const S = Core.get(); S.attendance = HR.att().filter(a => !(a.empId === empId && a.day === day)); },

  /* الحضور مع فتح الوردية — للموظف المربوط بالمستخدم اللى فتحها */
  onShiftOpen: (sh) => {
    if (!HR.full() || !sh) return;
    const e = HR.byUser(sh.userId); if (!e) return;
    const day = HR._day(sh.openedAt), a = HR.getAtt(e.id, day);
    if (a && a.in) return;
    HR.mark(e.id, day, { status: 'present', in: HR._hm(sh.openedAt), via: 'shift' });
  },
  onShiftClose: (sh) => {
    if (!HR.full() || !sh) return;
    const e = HR.byUser(sh.userId); if (!e) return;
    const day = HR._day(sh.openedAt);
    if (!HR.getAtt(e.id, day)) return;
    HR.mark(e.id, day, { out: HR._hm(sh.closedAt), via: 'shift' });
  },
  /* 🕘 كود الحضور (4 أرقام): أول مرة فى اليوم حضور — التانية انصراف. مابيفتحش البرنامج */
  codeAttend: (code) => {
    if (!HR.full() || !HR.cfg().codeAttend) return { ok: false, msg: 'الحضور بالكود مقفول' };
    code = String(code || '').trim();
    const e = HR.active().find(x => x.code && x.code === code);
    if (!e) return { ok: false, msg: 'الكود غلط' };
    const day = HR._day(), a = HR.getAtt(e.id, day), now = HR._hm();
    if (!a || !a.in) { HR.mark(e.id, day, { status: 'present', in: now, via: 'code' }); Core.log('حضور بالكود', `${e.name} ${now}`); return { ok: true, emp: e, kind: 'in', time: now }; }
    HR.mark(e.id, day, { out: now, via: 'code' }); Core.log('انصراف بالكود', `${e.name} ${now}`);
    return { ok: true, emp: e, kind: 'out', time: now };
  },

  /* ملخّص الشهر لموظف — المسير بيقرا منه */
  monthSummary: (empId, month) => {
    const e = HR.get(empId); const c = HR.cfg();
    const out = { present: 0, absent: 0, excused: 0, sick: 0, annual: 0, permission: 0, off: 0, lateMin: 0, lateDays: 0, otMin: 0, unmarked: 0, permMin: 0 };
    if (!e) return out;
    const [y, m] = month.split('-').map(Number);
    const days = new Date(y, m, 0).getDate(), today = HR._day();
    for (let d = 1; d <= days; d++) {
      const day = `${month}-${String(d).padStart(2, '0')}`;
      if (day > today) break;
      if (e.createdAt && day < HR._day(e.createdAt)) continue;
      const a = HR.getAtt(empId, day);
      if (!a) { if (HR.isDayOff(e, day)) out.off++; else out.unmarked++; continue; }
      out[a.status] = (out[a.status] || 0) + 1;
      if (a.status === 'present' || a.status === 'permission') {
        out.lateMin += a.lateMin || 0; out.lateDays += HR.lateDays(a.lateMin || 0); out.otMin += a.otMin || 0; out.permMin += a.permMin || 0;
      }
    }
    out.lateDays = HR.r2(out.lateDays);
    out.paidDays = out.present + out.permission + out.annual + (c.sickPaid ? out.sick : 0);
    return out;
  },
  leaveUsed: (empId, year) => HR.att().filter(a => a.empId === empId && a.status === 'annual' && String(a.day).startsWith(String(year))).length,
  leaveLeft: (empId, year) => {
    const e = HR.get(empId), c = HR.cfg();
    if (!c.annualLeave || !e) return null;
    const total = e.leaveDays != null ? e.leaveDays : (parseFloat(c.annualDays) || 0);
    return HR.r2(total - HR.leaveUsed(empId, year || new Date().getFullYear()));
  }
};

if (typeof window !== 'undefined') window.HR = HR;
