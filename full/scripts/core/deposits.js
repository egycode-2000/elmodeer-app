/* ============================================================
   deposits.js — ➕ V20.6: بنود الإيداع (الفلوس اللى بتدخل الخزنة من برّه البيع)
   ============================================================
   كان: أى إيداع بيزوّد الخزنة وخلاص، والبرنامج مايعرفش الفلوس جاية منين —
        فصاحب المعرض يسحب 100 ويرجّعهم، وحسابه يفضل ناقص 100.
   بقى: كل إيداع ليه بند (m.dep على نفس حركة الخزنة — مفيش رصيد جديد متخزّن):
     owner  👤 من صاحب المعرض   ← رأس مال (مش مبيعات ولا ربح)
     open   🏁 رصيد أول المدة   ← رأس مال من قبل البرنامج (مابيدخلش فى «انت حطيت»)
     income 💡 إيراد تانى       ← ربح (ProfitLedger.summary().otherIncome)
     loan   🤝 فلوس لازم ترجع   ← مابتتسجّلش هنا: Person.loan (دين باسم صاحبها)
     other  📦 حاجة تانية       ← للإيداعات القديمة بس (مابتتحسبش فى أى رقم)
     (فاضى) إيداع قديم أو المفتاح مقفول ← «من غير بند» لحد ما المدير يحدده
   • المصدر الوحيد لأرقام الإيداع: Deposits.total / totals — والسحب: ProfitLedger.summary().personal
   • الإيداع مابيتعدّلش ومابيتمسحش: Deposits.reverse بحركة عكسية (زى التحصيل والتحويل).
   • مشترك مع «المدير موبايل» (بيتنسخ لـ engine) — من غير أى شاشة هنا.
   الوثيقة: docs/accounts/deposits.md
   ============================================================ */
'use strict';

const Deposits = {
  KINDS: {
    owner:  { icon: '👤', label: 'من صاحب المعرض', hint: 'بيتضاف لرأس المال، ومش بيتحسب مبيعات ولا ربح.' },
    open:   { icon: '🏁', label: 'رصيد أول المدة', hint: 'فلوس كانت موجودة قبل ما تبدأ على البرنامج. رأس مال، بس مش بتتكتب إنك حطيتها الشهر ده.' },
    income: { icon: '💡', label: 'إيراد تانى', hint: 'فلوس كسبها المعرض من غير فاتورة، زى بيع كراتين فاضية. بتزوّد الربح.' },
    loan:   { icon: '🤝', label: 'فلوس لازم ترجع', hint: 'سلفة أو أمانة. بتتسجّل «له عندنا» باسم صاحبها، ومش بتتحسب رأس مال ولا ربح.' },
    other:  { icon: '📦', label: 'حاجة تانية', hint: 'مابتتحسبش فى رأس المال ولا الربح.' }
  },
  NEW: ['owner', 'open', 'income', 'loan'],        // اختيارات الإيداع الجديد
  OLD: ['owner', 'open', 'income', 'other'],       // اختيارات تحديد بند لإيداع قديم
  _r: (n) => Math.round((parseFloat(n) || 0) * 100) / 100,
  _by: () => (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '',

  /* مفتاح «بنود الإيداع» (الإعدادات) — شغال افتراضياً */
  enabled: () => { try { return Core.get().settings.depositKinds !== false; } catch (_) { return true; } },
  setEnabled: (v) => { Core.get().settings.depositKinds = !!v; Core.save(); },

  is: (m) => !!m && (m.kind === 'external-deposit' || m.type === 'إيداع خارجي') && (m.dir || 'in') === 'in',
  kindOf: (m) => (m && Deposits.KINDS[m.dep] ? m.dep : 'none'),
  label: (k) => (Deposits.KINDS[k] || { label: 'من غير بند' }).label,
  icon: (k) => (Deposits.KINDS[k] || { icon: '❔' }).icon,

  all: () => (Core.get().cashMoves || []).filter(Deposits.is),
  /* المحسوب بس (الملغى بحركة عكسية مابيدخلش فى أى رقم) */
  live: (inRange) => Deposits.all().filter(m => !m.cancelled && !m.reversedBy && (!inRange || inRange(m.date))),

  /* 🧮 المصدر الوحيد لأرقام الإيداع */
  totals: (inRange) => {
    const t = { owner: 0, open: 0, income: 0, other: 0, none: 0, count: 0, noneCount: 0 };
    Deposits.live(inRange).forEach(m => { const k = Deposits.kindOf(m); t[k] += parseFloat(m.amount) || 0; t.count++; if (k === 'none') t.noneCount++; });
    ['owner', 'open', 'income', 'other', 'none'].forEach(k => { t[k] = Deposits._r(t[k]); });
    return t;
  },
  total: (kind, inRange) => Deposits.totals(inRange)[kind] || 0,

  /* ➕ تسجيل إيداع — المكان الوحيد (الحسابات • المصروفات • التابلت)
     o: { method, amount, kind, note } — «loan» بيعدّى من Person.loan مش من هنا */
  create: (o) => {
    o = o || {};
    const amount = Deposits._r(o.amount), note = String(o.note || '').trim();
    if (!o.method || !PayMethods.get(o.method === 'safe' ? 'cash' : o.method) || amount <= 0) return { ok: false, msg: 'اختار الحساب واكتب المبلغ' };
    if (o.kind === 'loan') return { ok: false, msg: 'الفلوس اللى لازم ترجع بتتسجّل باسم صاحبها' };
    const k = o.kind && Deposits.KINDS[o.kind] ? o.kind : null;
    const name = PayMethods.shortName(o.method);
    const m = PayMethods.credit(o.method, amount, {
      type: 'إيداع خارجي', kind: 'external-deposit',
      description: `إيداع${k ? ' ' + Deposits.label(k) : ''}${note ? ' — ' + note : k ? '' : ' من الخارج'} — ${name}`,
      extra: Object.assign({ by: Deposits._by() }, k ? { dep: k } : {}, note ? { note } : {})
    });
    if (!m) return { ok: false, msg: 'مقدرتش أسجّل الإيداع' };
    Core.log('إيداع', `${Explain.money(amount)} (${name})${k ? ' — ' + Deposits.label(k) : ''}${note ? ' — ' + note : ''}`);
    return { ok: true, move: m };
  },

  /* 🏷️ تحديد بند لإيداع قديم — البند بس (المبلغ والتاريخ ورصيد الخزنة زى ما هم)
     بند متحدد خلاص مابيتغيّرش: بيتلغى بحركة عكسية ويتسجّل تانى */
  classify: (id, kind) => {
    const m = Deposits.all().find(x => x.id === id);
    if (!m) return { ok: false, msg: 'الإيداع مش موجود' };
    if (m.cancelled || m.reversedBy) return { ok: false, msg: 'الإيداع ده ملغى' };
    if (Deposits.kindOf(m) !== 'none') return { ok: false, msg: 'الإيداع ده ليه بند خلاص — لو غلط، الغيه وسجّله تانى' };
    if (!Deposits.OLD.includes(kind)) return { ok: false, msg: 'اختار البند' };
    m.dep = kind; m.depSet = { at: new Date().toISOString(), by: Deposits._by() };
    Core.log('تحديد بند إيداع', `${Explain.money(m.amount)} يوم ${Core.localDate(m.date)} ← ${Deposits.label(kind)}`);
    Core.save();
    return { ok: true };
  },

  /* ⛔ إلغاء بحركة عكسية (نفس قاعدة التحويل) — يا يتعمل كامل يا مايتعملش */
  reverse: (id, reason) => {
    const S = Core.get();
    reason = String(reason || '').trim();
    if (!reason) return { ok: false, msg: 'اكتب السبب' };
    const m = Deposits.all().find(x => x.id === id);
    if (!m) return { ok: false, msg: 'الإيداع مش موجود' };
    if (m.cancelled || m.reversedBy) return { ok: false, msg: 'الإيداع ده اتلغى قبل كده' };
    const mid = CashLedger._methodOf(m), name = PayMethods.shortName(mid);
    if (!PayMethods.canDebit(mid, m.amount)) return { ok: false, msg: `رصيد ${name} مش كفاية عشان الإيداع يتلغى (المطلوب ${Explain.money(m.amount)})` };
    let shiftNote = '';
    if (typeof Shifts !== 'undefined' && Shifts.all) {
      const sh = Shifts.all().find(s => s.status === 'closed' && new Date(m.date) >= new Date(s.openedAt) && new Date(m.date) <= new Date(s.closedAt));
      if (sh) shiftNote = ` (تعديل على وردية Z رقم ${sh.zNo})`;
    }
    const now = new Date().toISOString();
    const r = PayMethods.debit(mid, m.amount, { type: 'إلغاء إيداع', kind: 'reversal', date: now,
      description: `إلغاء إيداع ${Deposits.label(Deposits.kindOf(m))} — ${name} — ${reason}${shiftNote}`, extra: { reversalOf: m.id, by: Deposits._by() } });
    if (!r) return { ok: false, msg: 'مقدرتش أسجّل الحركة العكسية' };
    m.reversedBy = r.id;
    m.cancelled = { at: now, by: Deposits._by(), reason };
    Core.log('إلغاء إيداع', `${Explain.money(m.amount)} (${name}) — السبب: ${reason}${shiftNote}`);
    Core.save();
    return { ok: true };
  },

  /* 💼 فلوس فواتير الموبايل اللى لسه «مع صاحب المعرض» — إيداعها تحويل مش رأس مال (وإلا بتتعد مرتين) */
  ownerHeld: () => (PayMethods.get('owner') ? Deposits._r(PayMethods.getBalance('owner')) : 0)
};

if (typeof window !== 'undefined') window.Deposits = Deposits;
