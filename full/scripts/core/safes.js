/* ============================================================
   safes.js — 💰 V20.3: الخزن (شخص أو مكان) والحسابات اللى جواها
   ============================================================
   الخزنة = مجموعة حسابات. الحساب هو نفسه «طريقة الدفع» القديمة
   (PayMethods) + خانة safeId — فكل الأرصدة والحركات لسه من نفس
   المصدر (PayMethods.getBalance + S.cashMoves) ومفيش رقم جديد
   متخزّن. الحسابات القديمة كلها بتتحط فى «خزنة المعرض» (shop).

   مفاتيح كل خزنة (opts) — الافتراضى للجديدة: كله مقفول ماعدا dashboard:
     fee        💸 عمولة افتراضية على الفلوس اللى بتتحوّل لها
     askReturn  ❓ بعد التحويل لها اسأل «الفلوس رجعت فين؟»
     dailyLimit 📊 ليميت يومى لكل محفظة
     dailyClose 📋 التقفيل اليومى
     dashboard  👁️ تظهر فى لوحة التحكم
   العمولة بالجهة اللى رايحة لها: قاعدة «نوع الحساب × الخزنة»
   (S.settings.feeRules) — والعمولة بتطلع من المبلغ نفسه.
   الوثيقة: docs/ACCOUNTS-DOC-V20.3.md
   ============================================================ */
'use strict';

const Safes = {
  SHOP: 'shop',
  OPT_KEYS: ['fee', 'askReturn', 'dailyLimit', 'dailyClose', 'dashboard'],
  OPT_LABELS: {
    fee: '💸 عمولة على الفلوس اللى بتتحوّل لها',
    askReturn: '❓ بعد أى تحويل لها اسأل «الفلوس رجعت فين؟»',
    dailyLimit: '📊 ليميت يومى لكل محفظة',
    dailyClose: '📋 تقفيل يومى للخزنة دى',
    dashboard: '👁️ تظهر فى لوحة التحكم'
  },
  defaultOpts: () => ({ fee: false, askReturn: false, dailyLimit: false, dailyClose: false, dashboard: true }),

  PROVIDERS: {
    cash:     { name: 'كاش',         icon: '💵', color: '#16a34a', type: 'cash' },
    vodafone: { name: 'فودافون كاش', icon: '🔴', color: '#e60000', type: 'wallet' },
    etisalat: { name: 'اتصالات كاش', icon: '🟢', color: '#5ab031', type: 'wallet' },
    orange:   { name: 'أورانج كاش',  icon: '🟠', color: '#ff7900', type: 'wallet' },
    we:       { name: 'وى باى',      icon: '🟣', color: '#5b21b6', type: 'wallet' },
    instapay: { name: 'إنستا باى',   icon: '🏦', color: '#6d28d9', type: 'bank' },
    bank:     { name: 'حساب بنك',    icon: '🏛️', color: '#0f766e', type: 'bank' },
    custom:   { name: 'حساب تانى',   icon: '💳', color: '#2563eb', type: 'custom' }
  },
  FEE_BUCKET: 'رسوم تحويل وسحب',
  DIFF_BUCKET: 'عجز وزيادة الخزنة',

  r2: (v) => Math.round((parseFloat(v) || 0) * 100) / 100,
  _by: () => (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '',
  _day: (iso) => (Core.localDate ? Core.localDate(iso) : String(iso || '').slice(0, 10)),

  /* ---------- الخزن ---------- */
  all: () => {
    const S = Core.get();
    if (!Array.isArray(S.safes)) S.safes = [];
    if (!S.safes.some(s => s.id === Safes.SHOP)) {
      S.safes.unshift({ id: Safes.SHOP, name: 'خزنة المعرض', kind: 'internal', icon: '🏪', color: '#FF6B35',
        note: 'الدُرج + حسابات المعرض', system: true, opts: Safes.defaultOpts(), createdAt: new Date().toISOString() });
    }
    S.safes.forEach(s => { s.opts = Object.assign(Safes.defaultOpts(), s.opts || {}); });
    return S.safes;
  },
  get: (id) => Safes.all().find(s => s.id === id) || null,
  isExternal: (id) => { const s = Safes.get(id); return !!(s && s.kind === 'external'); },
  opt: (id, key) => { const s = Safes.get(id); return !!(s && s.opts && s.opts[key]); },

  safeOf: (methodId) => {
    if (methodId === 'safe') methodId = 'cash';
    const m = (typeof PayMethods !== 'undefined') ? PayMethods.get(methodId) : null;
    return (m && m.safeId) || Safes.SHOP;
  },
  provider: (m) => {
    if (!m) return 'custom';
    if (m.provider) return m.provider;
    if (Safes.PROVIDERS[m.id]) return m.id;
    if (m.type === 'cash') return 'cash';
    return 'custom';
  },
  providerLabel: (p) => { const x = Safes.PROVIDERS[p] || Safes.PROVIDERS.custom; return `${x.icon} أى ${x.name}`; },

  accounts: (safeId) => PayMethods.all().filter(m => (m.safeId || Safes.SHOP) === safeId),
  total: (safeId) => Safes.r2(Safes.accounts(safeId).reduce((a, m) => a + PayMethods.getBalance(m.id), 0)),

  /* الإجماليات اللى فوق الشاشة — من PayMethods.getBalance بس */
  totals: () => {
    let cash = 0, wallets = 0, external = 0;
    Safes.all().forEach(s => Safes.accounts(s.id).forEach(m => {
      const b = PayMethods.getBalance(m.id);
      if (s.kind === 'external') external += b;
      else if (Safes.provider(m) === 'cash' || m.type === 'cash') cash += b;
      else wallets += b;
    }));
    return { cash: Safes.r2(cash), wallets: Safes.r2(wallets), external: Safes.r2(external), all: Safes.r2(cash + wallets + external) };
  },

  create: (data) => {
    data = data || {};
    const name = String(data.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الخزنة' };
    if (Safes.all().some(s => s.name === name)) return { ok: false, msg: 'فيه خزنة بالاسم ده' };
    const kind = data.kind === 'external' ? 'external' : 'internal';
    const safe = {
      id: 'sf_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
      name, kind, icon: data.icon || (kind === 'external' ? '🏬' : name.trim().charAt(0)),
      color: data.color || (kind === 'external' ? '#f59e0b' : '#2563eb'),
      note: String(data.note || '').trim(), opts: Safes.defaultOpts(), createdAt: new Date().toISOString()
    };
    // الخارجية: العمولة و«الفلوس رجعت فين؟» شغّالين من الأول (فلوس رايحة جهة برا) — قرار أحمد 19 ديسمبر
    if (kind === 'external') { safe.opts.fee = true; safe.opts.askReturn = true; }
    Safes.all().push(safe);
    // كل خزنة بتبدأ بحساب كاش (تقدر تزوّد محافظ بعدها)
    Safes.addAccount(safe.id, { provider: 'cash', name: kind === 'external' ? 'رصيد عندهم' : 'كاش معاه' });
    Core.log('خزنة جديدة', `${name} (${kind === 'external' ? 'خارجية' : 'داخلية'})`);
    return { ok: true, safe };
  },
  update: (id, patch) => {
    const s = Safes.get(id); if (!s) return false;
    if (patch.name != null) { const n = String(patch.name).trim(); if (n) s.name = n; }
    if (patch.note != null) s.note = String(patch.note).trim();
    if (patch.kind && !s.system) s.kind = patch.kind === 'external' ? 'external' : 'internal';
    if (patch.feeMode != null) s.feeMode = patch.feeMode === 'fixed' ? 'fixed' : 'pct';
    if (patch.feeValue != null) s.feeValue = Math.max(0, parseFloat(patch.feeValue) || 0);
    if (patch.retDefault !== undefined) { if (patch.retDefault) s.retDefault = String(patch.retDefault); else delete s.retDefault; }
    if (patch.opts) Safes.OPT_KEYS.forEach(k => { if (k in patch.opts) s.opts[k] = !!patch.opts[k]; });
    return true;
  },
  remove: (id) => {
    const s = Safes.get(id);
    if (!s || s.system) return { ok: false, msg: 'خزنة المعرض مابتتمسحش' };
    if (Math.abs(Safes.total(id)) > 0.009) return { ok: false, msg: 'رصيد الخزنة مش صفر — حوّل الفلوس اللى فيها الأول' };
    const ids = Safes.accounts(id).map(m => m.id);
    const S = Core.get();
    S.settings.paymentMethods = PayMethods.all().filter(m => !ids.includes(m.id));
    ids.forEach(x => { if (S.methodBalances) delete S.methodBalances[x]; });
    S.safes = Safes.all().filter(x => x.id !== id);
    S.settings.feeRules = Safes.rules().filter(r => r.to !== id);
    Core.log('حذف خزنة', s.name);
    return { ok: true };
  },

  /* ---------- الحسابات ---------- */
  addAccount: (safeId, data) => {
    const safe = Safes.get(safeId); if (!safe) return { ok: false, msg: 'الخزنة مش موجودة' };
    data = data || {};
    const p = Safes.PROVIDERS[data.provider] ? data.provider : 'custom';
    const P = Safes.PROVIDERS[p];
    const m = {
      id: 'pm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: String(data.name || '').trim() || P.name, icon: P.icon, color: P.color, type: P.type,
      active: true, safeId, provider: p,
      number: String(data.number || '').trim(), limit: Math.max(0, parseFloat(data.limit) || 0)
    };
    PayMethods.all().push(m);
    return { ok: true, method: m };
  },
  updateAccount: (id, patch) => {
    const m = PayMethods.get(id); if (!m) return false;
    if (patch.name != null && String(patch.name).trim()) m.name = String(patch.name).trim();
    if (patch.number != null) m.number = String(patch.number).trim();
    if (patch.limit != null) m.limit = Math.max(0, parseFloat(patch.limit) || 0);
    return true;
  },
  cashOf: (safeId, create) => {
    let m = Safes.accounts(safeId).find(x => Safes.provider(x) === 'cash' && x.active !== false);
    if (!m && safeId === Safes.SHOP) m = PayMethods.get('cash');
    if (!m && create) m = Safes.addAccount(safeId, { provider: 'cash', name: 'كاش معاه' }).method;
    return m || null;
  },

  /* ---------- 💸 العمولة: نوع الحساب اللى خارج منه × الخزنة اللى رايح لها ---------- */
  rules: () => { const S = Core.get(); if (!Array.isArray(S.settings.feeRules)) S.settings.feeRules = []; return S.settings.feeRules; },
  findRule: (fromId, toSafeId) => {
    const p = Safes.provider(PayMethods.get(fromId));
    const rs = Safes.rules();
    return rs.find(r => r.from === p && r.to === toSafeId)
      || (!Safes.isExternal(toSafeId) ? rs.find(r => r.from === p && r.to === 'internal') : null)
      || null;
  },
  saveRule: (provider, to, mode, value) => {
    mode = ['free', 'pct', 'fixed'].includes(mode) ? mode : 'free';
    const rs = Safes.rules();
    let r = rs.find(x => x.from === provider && x.to === to);
    if (!r) { r = { id: 'fr_' + Date.now().toString(36) + rs.length, from: provider, to }; rs.push(r); }
    r.mode = mode; r.value = mode === 'free' ? 0 : Math.max(0, parseFloat(value) || 0);
    return r;
  },
  removeRule: (id) => { const S = Core.get(); S.settings.feeRules = Safes.rules().filter(r => r.id !== id); },
  ruleText: (r) => r.mode === 'free' ? 'ببلاش' : r.mode === 'pct' ? `${r.value}%` : `${Explain.money(r.value)} ثابت`,
  feeCalc: (mode, value, amount) => {
    amount = parseFloat(amount) || 0; value = parseFloat(value) || 0;
    if (mode === 'pct') return Safes.r2(amount * value / 100);
    if (mode === 'fixed') return Safes.r2(Math.min(value, amount));
    return 0;
  },
  /* الاقتراح: قاعدة محفوظة ← عمولة الخزنة (لو مفتاحها شغّال) ← ببلاش.
     must = لازم يختار (الخزنة عمولتها شغّالة ومفيش رقم) */
  feeSuggest: (fromId, toId, amount) => {
    const toSafe = Safes.safeOf(toId);
    if (Safes.safeOf(fromId) === toSafe) return { mode: 'free', value: 0, fee: 0, source: 'same' };
    const r = Safes.findRule(fromId, toSafe);
    if (r) return { mode: r.mode, value: r.value, fee: Safes.feeCalc(r.mode, r.value, amount), source: 'rule', rule: r };
    const s = Safes.get(toSafe);
    if (s && s.opts.fee) {
      if (s.feeValue > 0) { const mode = s.feeMode === 'fixed' ? 'fixed' : 'pct'; return { mode, value: s.feeValue, fee: Safes.feeCalc(mode, s.feeValue, amount), source: 'safe' }; }
      return { mode: null, value: 0, fee: 0, source: 'ask', must: true };
    }
    return { mode: 'free', value: 0, fee: 0, source: 'free' };
  },

  /* ---------- 📊 الليميت اليومى (اللى اتحوّل على المحفظة النهارده) ---------- */
  usedToday: (methodId) => {
    const today = Safes._day();
    return Safes.r2((Core.get().cashMoves || []).filter(m => m.methodId === methodId && (m.dir || 'in') === 'in' && Safes._day(m.date) === today)
      .reduce((a, m) => a + (parseFloat(m.amount) || 0), 0));
  },
  limitInfo: (methodId) => {
    const m = PayMethods.get(methodId);
    const on = !!(m && m.limit > 0 && Safes.opt(Safes.safeOf(methodId), 'dailyLimit'));
    if (!on) return { on: false };
    const used = Safes.usedToday(methodId);
    return { on: true, limit: m.limit, used, left: Safes.r2(Math.max(0, m.limit - used)), pct: Math.min(100, Math.round(used * 100 / m.limit)) };
  },

  /* ---------- 🔁 التحويل ----------
     المبلغ كله بيخرج من المصدر • الوجهة بيدخلها المبلغ ناقص العمولة •
     العمولة مصروف شغل (بند رسوم تحويل وسحب). */
  transfer: (o) => {
    const S = Core.get();
    o = o || {};
    const from = o.from === 'safe' ? 'cash' : o.from, to = o.to === 'safe' ? 'cash' : o.to;
    const amount = Safes.r2(o.amount), fee = Math.max(0, Safes.r2(o.fee));
    if (!from || !to || !PayMethods.get(from) || !PayMethods.get(to)) return { ok: false, msg: 'اختار الحسابين' };
    if (from === to) return { ok: false, msg: 'مينفعش تحوّل لنفس الحساب' };
    if (amount <= 0) return { ok: false, msg: 'اكتب المبلغ' };
    if (fee >= amount) return { ok: false, msg: 'العمولة أكبر من المبلغ' };
    if (!PayMethods.canDebit(from, amount)) return { ok: false, msg: `رصيد ${PayMethods.shortName(from)} مش كفاية (فيه ${Explain.money(PayMethods.getBalance(from))})` };
    const now = new Date().toISOString(), note = o.note ? ` — ${o.note}` : '', net = Safes.r2(amount - fee);
    const tag = { xfer: 'x' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) };
    PayMethods.debit(from, net, { type: 'تحويل بين الحسابات', kind: 'transfer-out', date: now, description: `تحويل إلى ${PayMethods.shortName(to)}${note}`, extra: tag });
    if (fee > 0) {
      PayMethods.debit(from, fee, { type: 'عمولة تحويل', kind: 'transfer-fee', date: now, description: `عمولة تحويل ${PayMethods.shortName(from)} ← ${PayMethods.shortName(to)}`, extra: tag });
      if (!S.nextIds.exp) S.nextIds.exp = 1;
      if (!S.settings.expenseBuckets.includes(Safes.FEE_BUCKET)) S.settings.expenseBuckets.push(Safes.FEE_BUCKET);
      S.expenses.push({ id: S.nextIds.exp++, bucket: Safes.FEE_BUCKET, reason: `عمولة تحويل ${Explain.money(amount)} من ${PayMethods.shortName(from)} إلى ${PayMethods.shortName(to)}${note}`,
        amount: fee, kind: 'business', payMethod: from, by: Safes._by(), date: now });
    }
    PayMethods.credit(to, net, { type: 'تحويل بين الحسابات', kind: 'transfer-in', date: now, description: `تحويل من ${PayMethods.shortName(from)}${note}`, extra: tag });
    if (o.saveRule && o.saveRule.mode) Safes.saveRule(Safes.provider(PayMethods.get(from)), Safes.safeOf(to), o.saveRule.mode, o.saveRule.value);
    Core.log('تحويل بين الحسابات', `${Explain.money(amount)} من ${PayMethods.shortName(from)} إلى ${PayMethods.shortName(to)}${fee > 0 ? ` (عمولة ${Explain.money(fee)} — وصل ${Explain.money(net)})` : ''}`);
    return { ok: true, net, fee };
  },

  /* ---------- 💵 «الفلوس رجعت فين؟» ----------
     dest: 'same' كاش نفس الشخص • 'shop' الدُرج • 'owner' سحب صاحب المعرض •
           'pending' لسه مارجعتش • أو id حساب بعينه */
  settle: (o) => {
    const S = Core.get();
    o = o || {};
    const from = o.from, amount = Safes.r2(o.amount);
    if (!from || !PayMethods.get(from)) return { ok: false, msg: 'الحساب مش موجود' };
    if (o.dest === 'pending' || amount <= 0) return { ok: true, pending: true };
    if (!PayMethods.canDebit(from, amount)) return { ok: false, msg: `رصيد ${PayMethods.shortName(from)} مش كفاية` };
    const now = new Date().toISOString();
    if (o.dest === 'owner') {
      if (!S.nextIds.exp) S.nextIds.exp = 1;
      S.expenses.push({ id: S.nextIds.exp++, bucket: 'سحب شخصي', reason: `سحب صاحب المعرض من ${PayMethods.shortName(from)}`, amount, kind: 'personal', payMethod: from, date: now });
      PayMethods.debit(from, amount, { type: 'سحب شخصي', kind: 'personal-withdraw', date: now, description: `مسحوبات صاحب المعرض — ${PayMethods.shortName(from)}` });
      Core.log('مسحوبات صاحب المعرض', `${Explain.money(amount)} (${PayMethods.shortName(from)})`);
      return { ok: true, to: 'owner' };
    }
    let to = o.dest;
    if (o.dest === 'same') to = (Safes.cashOf(o.originSafe || Safes.SHOP, true) || {}).id;
    if (o.dest === 'shop') to = 'cash';
    if (!to || !PayMethods.get(to) || to === from) return { ok: false, msg: 'اختار الفلوس رجعت فين' };
    const r = Safes.transfer({ from, to, amount, fee: 0, note: o.note || 'الفلوس رجعت' });
    return r.ok ? { ok: true, to } : r;
  },

  /* ---------- 📋 التقفيل اليومى — كله محسوب من S.cashMoves ---------- */
  dayReport: (safeId, day) => {
    day = day || Safes._day();
    const S = Core.get();
    const rows = Safes.accounts(safeId).map(acc => {
      let after = 0, inn = 0, out = 0, fee = 0;
      const inBy = {}, outBy = {};
      (S.cashMoves || []).forEach(m => {
        let mid = (typeof CashLedger !== 'undefined') ? CashLedger._methodOf(m) : m.methodId;
        if (mid === 'safe') mid = 'cash';
        if (mid !== acc.id) return;
        const d = Safes._day(m.date), a = parseFloat(m.amount) || 0, dir = m.dir || 'in';
        if (d > day) { after += dir === 'in' ? a : -a; return; }
        if (d !== day) return;
        const g = (typeof Shifts !== 'undefined' && Shifts._group) ? Shifts._group(m) : (m.type || '');
        if (dir === 'in') { inn += a; inBy[g] = (inBy[g] || 0) + a; }
        else if (m.kind === 'transfer-fee') fee += a;
        else { out += a; outBy[g] = (outBy[g] || 0) + a; }
      });
      const end = Safes.r2(PayMethods.getBalance(acc.id) - after);
      const start = Safes.r2(end - inn + out + fee);
      return { methodId: acc.id, label: PayMethods.label(acc.id), start, in: Safes.r2(inn), out: Safes.r2(out), fee: Safes.r2(fee), end, inBy, outBy };
    });
    const sum = (k) => Safes.r2(rows.reduce((a, r) => a + r[k], 0));
    return { safeId, day, rows, tot: { start: sum('start'), in: sum('in'), out: sum('out'), fee: sum('fee'), end: sum('end') },
      closed: (S.safeCloses || []).find(c => c.safeId === safeId && c.day === day) || null };
  },
  closes: (safeId) => (Core.get().safeCloses || []).filter(c => !safeId || c.safeId === safeId),
  /* counted: { methodId: المبلغ اللى اتعدّ } — settle=true: الفرق يتسجّل (بقرار المدير) */
  closeDay: (safeId, day, counted, settle) => {
    const S = Core.get();
    const rep = Safes.dayReport(safeId, day);
    if (rep.closed) return { ok: false, msg: 'اليوم ده اتقفل قبل كده' };
    if (!Array.isArray(S.safeCloses)) S.safeCloses = [];
    counted = counted || {};
    const diffs = [];
    rep.rows.forEach(r => {
      if (counted[r.methodId] == null || counted[r.methodId] === '') return;
      const c = Safes.r2(counted[r.methodId]), d = Safes.r2(c - r.end);
      if (Math.abs(d) >= 0.01) diffs.push({ methodId: r.methodId, counted: c, expected: r.end, diff: d });
    });
    if (settle && diffs.length) {
      const now = new Date().toISOString();
      diffs.forEach(x => {
        const lbl = PayMethods.shortName(x.methodId);
        if (x.diff < 0) {
          PayMethods.debit(x.methodId, -x.diff, { type: 'عجز تقفيل', kind: 'close-diff', date: now, description: `عجز فى تقفيل ${lbl} — اتعدّ ${Explain.money(x.counted)} والمفروض ${Explain.money(x.expected)}` });
          if (!S.nextIds.exp) S.nextIds.exp = 1;
          if (!S.settings.expenseBuckets.includes(Safes.DIFF_BUCKET)) S.settings.expenseBuckets.push(Safes.DIFF_BUCKET);
          S.expenses.push({ id: S.nextIds.exp++, bucket: Safes.DIFF_BUCKET, reason: `عجز تقفيل ${lbl} يوم ${rep.day}`, amount: -x.diff, kind: 'business', payMethod: x.methodId, closeDiff: true, by: Safes._by(), date: now });
        } else {
          PayMethods.credit(x.methodId, x.diff, { type: 'زيادة تقفيل', kind: 'close-diff', date: now, description: `زيادة فى تقفيل ${lbl} — اتعدّ ${Explain.money(x.counted)} والمفروض ${Explain.money(x.expected)}` });
        }
        x.settled = true;
      });
    }
    let shiftId = null;
    try { const sh = (typeof Shifts !== 'undefined') ? Shifts.current() : null; if (sh) shiftId = sh.id; } catch (_) {}
    const rec = { id: S.safeCloses.length ? Math.max(...S.safeCloses.map(c => c.id || 0)) + 1 : 1, safeId, day: rep.day,
      rows: rep.rows.map(r => ({ methodId: r.methodId, label: r.label, start: r.start, in: r.in, out: r.out, fee: r.fee, end: r.end })),
      tot: rep.tot, diffs, shiftId, by: Safes._by(), at: new Date().toISOString() };
    S.safeCloses.push(rec);
    Core.log('تقفيل يوم خزنة', `${(Safes.get(safeId) || {}).name || safeId} — ${rep.day} • آخر اليوم ${Explain.money(rep.tot.end)}${diffs.length ? ` • ${diffs.length} فرق` : ''}`);
    return { ok: true, close: rec };
  },
  closeText: (rep) => {
    const s = Safes.get(rep.safeId) || {};
    const M = Explain.money;
    return [`📋 تقفيل يوم — ${s.name || ''}`, `📅 ${rep.day}`, '']
      .concat(rep.rows.map(r => `${r.label}\nبدأ بـ ${M(r.start)} • دخل ${M(r.in)} • خرج ${M(r.out)}${r.fee ? ` • عمولة ${M(r.fee)}` : ''} • آخر اليوم ${M(r.end)}`))
      .concat(['', `الإجمالى آخر اليوم: ${M(rep.tot.end)}`]).join('\n');
  },

  /* ---------- 👁️ لوحة التحكم ---------- */
  dashboardHTML: () => {
    try {
      if (typeof Auth !== 'undefined' && !Auth.hasPerm('manageExpenses')) return '';
      const list = Safes.all().filter(s => s.opts.dashboard && (s.id !== Safes.SHOP || Safes.all().length > 1));
      if (!list.length) return '';
      return `<div class="ac-dash card">${list.map(s => `<button class="ac-dash-it ${s.kind === 'external' ? 'ext' : ''}" onclick="DashboardModule.nav('accounts')">
        <span class="ac-av sm" style="background:${s.color}">${UI.esc(s.icon)}</span><span><small>${UI.esc(s.name)}</small><b>${UI.cur(Safes.total(s.id))}</b></span></button>`).join('')}</div>`;
    } catch (_) { return ''; }
  }
};

if (typeof window !== 'undefined') window.Safes = Safes;
