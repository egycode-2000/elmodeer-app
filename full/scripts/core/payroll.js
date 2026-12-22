/* ============================================================
   payroll.js — 👥 V20.3: المسير + دفتر الموظف
   ============================================================
   دفتر الموظف (S.hrMoves) هو المصدر الوحيد لرصيده (Payroll.balance):
     له عندنا ↑ : اعتماد المسير (payroll) • افتتاحى موجب
     متبقى عليه ↑ : سلفة (advance) • دفعة تحت الحساب (onaccount) • صرف (pay) • افتتاحى سالب
   مكافأة وجزاء (bonus • penalty) مالهمش أثر لحد ما يدخلوا المسير.
   الفلوس: السلفة والدفعة والصرف بتخرج من حساب — ومش مصروف.
   المصروف: «مرتبات» مرة واحدة وقت اعتماد المسير (accrual — من غير حساب).
   ============================================================ */
'use strict';

const Payroll = {
  BUCKET: 'مرتبات',
  TYPES: {
    advance:   { label: 'سلفة',               sign: -1, cash: true,  kind: 'emp-advance' },
    onaccount: { label: 'دفعة تحت الحساب',     sign: -1, cash: true,  kind: 'emp-onaccount' },
    pay:       { label: 'صرف مرتب',            sign: -1, cash: true,  kind: 'salary-pay' },
    payroll:   { label: 'مرتب الشهر (المسير)', sign: 1,  cash: false },
    opening:   { label: 'رصيد افتتاحى',        sign: 1,  cash: false },
    bonus:     { label: 'مكافأة',              sign: 0,  cash: false },
    penalty:   { label: 'جزاء',                sign: 0,  cash: false }
  },
  r2: (v) => Math.round((parseFloat(v) || 0) * 100) / 100,
  _by: () => (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '',

  moves: (empId) => { const S = Core.get(); if (!Array.isArray(S.hrMoves)) S.hrMoves = []; return empId == null ? S.hrMoves : S.hrMoves.filter(m => m.empId === empId); },
  runs: () => { const S = Core.get(); if (!Array.isArray(S.payrolls)) S.payrolls = []; return S.payrolls; },

  addMove: (o) => {
    const S = Core.get();
    const T = Payroll.TYPES[o.type]; if (!T) return { ok: false, msg: 'نوع حركة غلط' };
    const e = HR.get(o.empId); if (!e) return { ok: false, msg: 'الموظف مش موجود' };
    const amount = Payroll.r2(o.amount);
    if (o.type === 'opening' ? !amount : amount <= 0) return { ok: false, msg: 'اكتب المبلغ' };
    let moveId = null;
    if (T.cash) {
      const mid = o.methodId || 'cash';
      if (!PayMethods.get(mid)) return { ok: false, msg: 'اختار الحساب' };
      if (!PayMethods.canDebit(mid, amount)) return { ok: false, msg: `رصيد ${PayMethods.shortName(mid)} مش كفاية` };
      const mv = PayMethods.debit(mid, amount, { type: `${T.label} — ${e.name}`, kind: T.kind, date: o.date,
        description: `${T.label} لـ ${e.name}${o.reason ? ' — ' + o.reason : ''} — ${PayMethods.shortName(mid)}`, extra: { empId: e.id } });
      moveId = mv && mv.id;
    }
    if (!S.nextIds.hrMove) S.nextIds.hrMove = Payroll.moves().reduce((a, m) => Math.max(a, m.id || 0), 0) + 1;
    const m = { id: S.nextIds.hrMove++, empId: e.id, type: o.type, amount, reason: String(o.reason || '').trim(),
      month: o.month || (Core.localMonth ? Core.localMonth() : new Date().toISOString().slice(0, 7)),
      methodId: T.cash ? (o.methodId || 'cash') : null, cashMoveId: moveId, payrollId: o.payrollId || null,
      by: Payroll._by(), date: o.date || new Date().toISOString() };
    Payroll.moves().push(m);
    if (o.type !== 'payroll') Core.log(T.label, `${e.name}: ${Explain.money(Math.abs(amount))}${m.reason ? ' — ' + m.reason : ''}${T.cash ? ' (' + PayMethods.shortName(m.methodId) + ')' : ''}`);
    return { ok: true, move: m };
  },
  removeMove: (id) => {
    const S = Core.get();
    const m = Payroll.moves().find(x => x.id === id); if (!m) return { ok: false, msg: 'الحركة مش موجودة' };
    if (m.type === 'payroll') return { ok: false, msg: 'دى من المسير — الغيها من شاشة المسير' };
    if ((m.type === 'bonus' || m.type === 'penalty') && Payroll.posted(m.empId, m.month)) return { ok: false, msg: 'المسير بتاع الشهر ده اتعتمد — الغيه الأول' };
    const T = Payroll.TYPES[m.type];
    if (T.cash && m.methodId) PayMethods.credit(m.methodId, m.amount, { type: 'إلغاء ' + T.label, kind: 'reversal', description: `إلغاء ${T.label} — ${(HR.get(m.empId) || {}).name || ''}`, extra: { empId: m.empId } });
    S.hrMoves = Payroll.moves().filter(x => x.id !== id);
    Core.log('إلغاء حركة موظف', `${T.label} ${Explain.money(Math.abs(m.amount))} — ${(HR.get(m.empId) || {}).name || ''}`);
    return { ok: true };
  },

  /* ---------- الرصيد (المصدر الوحيد) ---------- */
  balance: (empId) => Payroll.r2(Payroll.moves(empId).reduce((a, m) => a + (Payroll.TYPES[m.type] ? Payroll.TYPES[m.type].sign * m.amount : 0), 0)),
  balanceText: (v) => Math.abs(v) < 0.01 ? 'خالص' : v > 0 ? `له عندنا ${Explain.money(v)}` : `متبقى عليه ${Explain.money(-v)}`,
  statement: (empId) => {
    let run = 0;
    return Payroll.moves(empId).slice().sort((a, b) => new Date(a.date) - new Date(b.date)).map(m => {
      const s = (Payroll.TYPES[m.type] || {}).sign || 0, v = s * m.amount;
      run = Payroll.r2(run + v);
      return Object.assign({}, m, { label: Payroll.TYPES[m.type].label, credit: v > 0 ? v : 0, debit: v < 0 ? -v : 0, run, note: s === 0 ? 'بيدخل فى المسير' : '' });
    });
  },
  /* السلفة اللى لسه مااتخصمتش فى مسير */
  advanceOpen: (empId) => {
    const adv = Payroll.moves(empId).filter(m => m.type === 'advance').reduce((a, m) => a + m.amount, 0);
    const ded = Payroll.runs().filter(r => r.empId === empId).reduce((a, r) => a + (r.advDeduct || 0), 0);
    return Payroll.r2(Math.max(0, adv - ded));
  },
  posted: (empId, month) => Payroll.runs().find(r => r.empId === empId && r.month === month) || null,

  /* ---------- حسبة الشهر (كلها مقترحة) ---------- */
  compute: (empId, month) => {
    const e = HR.get(empId), c = HR.cfg();
    if (!e) return null;
    const full = HR.full(), rate = HR.dayRate(e), hour = HR.hourRate(e);
    const sm = full ? HR.monthSummary(empId, month) : null;
    const mv = Payroll.moves(empId).filter(m => m.month === month);
    const sum = (t) => Payroll.r2(mv.filter(m => m.type === t).reduce((a, m) => a + m.amount, 0));
    const L = { empId, month, name: e.name, salaryType: e.salaryType, salary: e.salary || 0, dayRate: rate, sm };
    if (e.salaryType === 'daily') {
      L.days = full ? sm.paidDays : null;   // من غير حضور: المدير يكتب عدد الأيام
      L.base = L.days != null ? Payroll.r2(L.days * rate) : 0;
      L.absentAmt = 0;
    } else {
      L.base = Payroll.r2(e.salary || 0);
      L.absentAmt = full ? Payroll.r2(rate * ((sm.absent || 0) * (parseFloat(c.absentDays) || 0) + (sm.excused || 0) * (parseFloat(c.excusedDays) || 0) + (c.sickPaid ? 0 : (sm.sick || 0)))) : 0;
    }
    L.lateAmt = full ? Payroll.r2(sm.lateDays * rate) : 0;
    L.otAmt = full ? Payroll.r2(sm.otMin / 60 * hour * (parseFloat(c.overtimeRate) || 1)) : 0;
    L.bonus = sum('bonus'); L.penalty = sum('penalty');
    L.onAccount = sum('onaccount');
    L.advOpen = Payroll.advanceOpen(empId);
    Payroll._totals(L);
    L.advDeduct = Payroll.r2(Math.max(0, Math.min(L.advOpen, L.gross - L.onAccount)));
    Payroll._totals(L);
    // ⚠️ مصروف مرتب اتسجّل يدوى لنفس الموظف فى نفس الشهر ← احتمال يتحسب مرتين
    L.manualExp = Payroll.r2((Core.get().expenses || []).filter(x => !x.accrual && x.kind === 'business' && x.payee && x.payee === e.name
      && /مرتب|رواتب|راتب|أجور|اجور|يومي/.test(x.bucket || '') && (Core.localMonth ? Core.localMonth(x.date) : String(x.date).slice(0, 7)) === month)
      .reduce((a, x) => a + (x.amount || 0), 0));
    L.posted = Payroll.posted(empId, month);
    return L;
  },
  _totals: (L) => {
    L.gross = Payroll.r2(Math.max(0, L.base - L.absentAmt - L.lateAmt + L.otAmt + L.bonus - L.penalty));
    L.net = Payroll.r2(L.gross - L.onAccount - (L.advDeduct || 0));
    return L;
  },
  /* edits: { days, absentAmt, lateAmt, otAmt, advDeduct } — اللى المدير وافق عليه */
  apply: (L, edits) => {
    edits = edits || {};
    if (edits.days != null && L.salaryType === 'daily') { L.days = Math.max(0, parseFloat(edits.days) || 0); L.base = Payroll.r2(L.days * L.dayRate); }
    ['absentAmt', 'lateAmt', 'otAmt'].forEach(k => { if (edits[k] != null && edits[k] !== '') L[k] = Math.max(0, Payroll.r2(edits[k])); });
    Payroll._totals(L);
    if (edits.advDeduct != null && edits.advDeduct !== '') L.advDeduct = Math.max(0, Math.min(L.advOpen, Payroll.r2(edits.advDeduct)));
    return Payroll._totals(L);
  },
  run: (month) => HR.active().map(e => Payroll.compute(e.id, month)),

  /* ---------- ✅ اعتماد المسير: مصروف مرتبات مرة واحدة + «له عندنا» ---------- */
  post: (empId, month, edits) => {
    const S = Core.get();
    if (Payroll.posted(empId, month)) return { ok: false, msg: 'المسير بتاع الشهر ده اتعتمد قبل كده' };
    const L = Payroll.apply(Payroll.compute(empId, month), edits);
    if (!L) return { ok: false, msg: 'الموظف مش موجود' };
    if (L.gross <= 0) return { ok: false, msg: `مرتب ${L.name} الشهر ده صفر` };
    const [y, m] = month.split('-').map(Number);
    const end = new Date(y, m, 0, 23, 0, 0);
    const date = (Date.now() > end.getTime() ? end : new Date()).toISOString();
    const id = Payroll.runs().reduce((a, r) => Math.max(a, r.id || 0), 0) + 1;
    if (!S.nextIds.exp) S.nextIds.exp = 1;
    if (!S.settings.expenseBuckets.includes(Payroll.BUCKET)) S.settings.expenseBuckets.push(Payroll.BUCKET);
    const exp = { id: S.nextIds.exp++, bucket: Payroll.BUCKET, reason: `مرتب ${L.name} — شهر ${month}`, amount: L.gross, kind: 'business',
      accrual: true, payee: L.name, payrollId: id, by: Payroll._by(), date };
    S.expenses.push(exp);
    const rec = { id, empId, month, base: L.base, days: L.days, absentAmt: L.absentAmt, lateAmt: L.lateAmt, otAmt: L.otAmt, bonus: L.bonus, penalty: L.penalty,
      gross: L.gross, onAccount: L.onAccount, advDeduct: L.advDeduct || 0, net: L.net, expenseId: exp.id, by: Payroll._by(), at: new Date().toISOString() };
    Payroll.runs().push(rec);
    Payroll.addMove({ empId, type: 'payroll', amount: L.gross, month, payrollId: id, reason: `مسير شهر ${month}`, date });
    Core.log('اعتماد مسير', `${L.name} — ${month}: الإجمالى ${Explain.money(L.gross)} • الصافى للصرف ${Explain.money(L.net)}`);
    return { ok: true, run: rec };
  },
  unpost: (runId) => {
    const S = Core.get();
    const r = Payroll.runs().find(x => x.id === runId); if (!r) return { ok: false, msg: 'مش موجود' };
    S.expenses = (S.expenses || []).filter(x => !(x.accrual && x.payrollId === runId));
    S.hrMoves = Payroll.moves().filter(m => !(m.type === 'payroll' && m.payrollId === runId));
    S.payrolls = Payroll.runs().filter(x => x.id !== runId);
    Core.log('إلغاء اعتماد مسير', `${(HR.get(r.empId) || {}).name || ''} — ${r.month} (${Explain.money(r.gross)})`);
    return { ok: true };
  },
  /* الباقى للصرف من مسير الشهر = الصافى ناقص اللى اتصرف عليه */
  paidFor: (runId) => Payroll.r2(Payroll.moves().filter(m => m.type === 'pay' && m.payrollId === runId).reduce((a, m) => a + m.amount, 0)),
  leftToPay: (runId) => { const r = Payroll.runs().find(x => x.id === runId); return r ? Payroll.r2(Math.max(0, r.net - Payroll.paidFor(runId))) : 0; },
  pay: (runId, amount, methodId) => {
    const r = Payroll.runs().find(x => x.id === runId); if (!r) return { ok: false, msg: 'المسير مش موجود' };
    return Payroll.addMove({ empId: r.empId, type: 'pay', amount, methodId, month: r.month, payrollId: runId, reason: `مرتب شهر ${r.month}` });
  },

  statementText: (empId) => {
    const e = HR.get(empId) || {}, M = Explain.money;
    const rows = Payroll.statement(empId).slice(-15);
    return [`👤 كشف حساب — ${e.name || ''}`, '']
      .concat(rows.map(r => `${UI.dateOnly(r.date)} • ${r.label}${r.reason ? ' (' + r.reason + ')' : ''}: ${r.credit ? 'له ' + M(r.credit) : r.debit ? 'عليه ' + M(r.debit) : M(r.amount) + ' ' + r.note}`))
      .concat(['', `الرصيد: ${Payroll.balanceText(Payroll.balance(empId))}`]).join('\n');
  }
};

if (typeof window !== 'undefined') window.Payroll = Payroll;
