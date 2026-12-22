/* ============================================================
   cash-ledger.js — كشف الحسابات المركزي (متعدد الخزن)
   ============================================================
   يقرأ فقط من S.cashMoves (المصدر الوحيد للحقيقة).
   كل حركة معاها methodId يحدد الحساب:
     'cash' الخزنة | 'vodafone'... المحافظ | null دفع خارجي (توثيق)
   الحركات الخارجية (methodId=null) لا تدخل في الأرصدة ولا الكشوف
   لأنها مش فلوس من حساباتنا — بتظهر فقط في سجلات المرجعية.
   ============================================================ */
'use strict';

const CashLedger = {
  _safeAmount: (v) => Math.max(0, parseFloat(v) || 0),
  _validDate: (d) => { if (!d) return false; const t = new Date(d).getTime(); return !isNaN(t); },

  // توحيد methodId للحركات القديمة (قبل نظام الطرق)
  _methodOf: (m) => {
    if (m.methodId !== undefined) return m.methodId;
    // حركة قديمة: سداد مورد "خارجي" ماكانش بيلمس الخزنة
    if (m.kind === 'supplier-payment' && m.mode && m.mode !== 'safe') return null;
    return 'cash';
  },

  /* ---------- تجميع الحركات ----------
     methodId: undefined/'all' = كل الحسابات | 'cash'/'vodafone'... = حساب واحد */
  _collect: (fromDate, toDate, methodId) => {
    const S = Core.get();
    const moves = [];
    const wantAll = !methodId || methodId === 'all';

    // 📒 V20.3: fromDate ممكن تبقى دالة inRange(iso) — عشان اليوم المحلى (سجل الحركات) يبقى نفس الفترة بالظبط
    const fnRange = typeof fromDate === 'function' ? fromDate : null;
    const inRange = (d) => {
      if (fnRange) return CashLedger._validDate(d) && fnRange(d);
      if (!fromDate && !toDate) return true;
      if (!CashLedger._validDate(d)) return false;
      const t = new Date(d).getTime();
      if (fromDate && t < new Date(fromDate).getTime()) return false;
      if (toDate && t > new Date(toDate).getTime() + 86399999) return false;
      return true;
    };

    (S.cashMoves || []).forEach(m => {
      const mid = CashLedger._methodOf(m);
      if (mid === null) return;                    // دفع خارجي — مش من فلوسنا
      if (!wantAll && mid !== methodId) return;
      if (!inRange(m.date)) return;
      const amt = CashLedger._safeAmount(m.amount);
      if (amt === 0) return;
      const dir = m.dir || (m.kind === 'supplier-payment' ? 'out' : 'in');
      let label = m.description || m.type || (dir === 'in' ? 'إيداع' : 'سحب');
      // V16: "سلفة" اتغيّر اسمها ← الحركات القديمة بتظهر بالاسم الجديد
      if (m.kind === 'loan-in' || m.kind === 'loan-out') label = String(label).replace(/^سلفة — أخدنا من/, 'تعامل بدون بضاعة — استلمنا من').replace(/^سلفة — اديناها لـ/, 'تعامل بدون بضاعة — اديناله').replace(/^سلفة (من|داخلة|خارجة)/, 'تعامل بدون بضاعة');
      moves.push({
        date: m.date,
        dir,
        amount: amt,
        kind: m.kind || m.type || 'cash-move',
        methodId: mid,
        methodLabel: (typeof PayMethods !== 'undefined') ? PayMethods.label(mid) : mid,
        label,
        ref: { type: 'cashMove', id: m.id }
      });
    });

    moves.sort((a, b) => {
      const da = CashLedger._validDate(a.date) ? new Date(a.date).getTime() : 0;
      const db = CashLedger._validDate(b.date) ? new Date(b.date).getTime() : 0;
      return da - db;
    });
    return moves;
  },

  getStatement: (fromDate, toDate, methodId) => {
    const moves = CashLedger._collect(fromDate, toDate, methodId);
    let running = 0;
    return moves.map(m => {
      running = Math.round((running + (m.dir === 'in' ? m.amount : -m.amount)) * 100) / 100;
      return { ...m, runningBalance: running };
    });
  },

  summary: (fromDate, toDate, methodId) => {
    const moves = CashLedger._collect(fromDate, toDate, methodId);
    let totalIn = 0, totalOut = 0;
    const byKind = {};
    moves.forEach(m => {
      if (m.dir === 'in') totalIn += m.amount;
      else totalOut += m.amount;
      if (!byKind[m.kind]) byKind[m.kind] = { kind: m.kind, in: 0, out: 0, count: 0 };
      byKind[m.kind][m.dir] += m.amount;
      byKind[m.kind].count++;
    });
    const currentBalance = (typeof PayMethods !== 'undefined')
      ? ((!methodId || methodId === 'all') ? PayMethods.totalBalance() : PayMethods.getBalance(methodId))
      : (Core.get().safeBalance || 0);
    return {
      totalIn: Math.round(totalIn * 100) / 100,
      totalOut: Math.round(totalOut * 100) / 100,
      net: Math.round((totalIn - totalOut) * 100) / 100,
      count: moves.length,
      byKind: Object.values(byKind),
      currentBalance
    };
  },

  /* ---------- 💳 إجماليات كل طريقة في فترة (للتقارير والإقفال) ---------- */
  byMethod: (fromDate, toDate) => {
    const moves = CashLedger._collect(fromDate, toDate, 'all');
    const map = {};
    moves.forEach(m => {
      if (!map[m.methodId]) map[m.methodId] = { methodId: m.methodId, in: 0, out: 0, count: 0 };
      map[m.methodId][m.dir] += m.amount;
      map[m.methodId].count++;
    });
    // نضمّن كل الطرق النشطة حتى لو مفيش حركات (عشان الإقفال يبان كامل)
    if (typeof PayMethods !== 'undefined') {
      PayMethods.active().forEach(pm => {
        if (!map[pm.id]) map[pm.id] = { methodId: pm.id, in: 0, out: 0, count: 0 };
      });
    }
    return Object.values(map).map(r => ({
      ...r,
      in: Math.round(r.in * 100) / 100,
      out: Math.round(r.out * 100) / 100,
      net: Math.round((r.in - r.out) * 100) / 100,
      balance: (typeof PayMethods !== 'undefined') ? PayMethods.getBalance(r.methodId) : 0,
      label: (typeof PayMethods !== 'undefined') ? PayMethods.label(r.methodId) : r.methodId
    }));
  },

  /* ============================================================
     🧮 V19.9.2: فحص الخزنة — رصيد كل حساب لازم = مجموع حركاته من أول يوم
     ============================================================
     الرصيد متخزّن كرقم وبيتعدّل مع كل حركة؛ لو حصل خلل مرة (نسخة قديمة،
     كتابة مباشرة)، الفرق بيفضل للأبد. الفحص ده بيطلّعه — ومابيصلّحش لوحده:
     التسوية بقرار صاحب المعرض (adjust) بتسجّل حركة «تسوية فرق قديم» بالفرق
     عشان الحركات تساوى الرصيد، من غير ما الرصيد نفسه يتغيّر. */
  audit: () => {
    if (typeof PayMethods === 'undefined') return [];
    return PayMethods.all().map(m => {
      const net = CashLedger.summary(null, null, m.id).net;
      const bal = PayMethods.getBalance(m.id);
      const diff = Math.round((bal - net) * 100) / 100;
      return { methodId: m.id, label: PayMethods.label(m.id), balance: bal, moves: net, diff };
    }).filter(x => Math.abs(x.diff) >= 0.01);
  },
  adjust: (methodId) => {
    const x = CashLedger.audit().find(r => r.methodId === methodId); if (!x) return false;
    const S = Core.get(); if (!Array.isArray(S.cashMoves)) S.cashMoves = [];
    S.cashMoves.push({ id: PayMethods._nextMoveId(), date: new Date().toISOString(), dir: x.diff > 0 ? 'in' : 'out', amount: Math.abs(x.diff),
      methodId, type: 'تسوية فرق قديم', kind: 'adjustment', description: `تسوية فرق قديم بين رصيد ${x.label} وحركاته (${Explain.money(Math.abs(x.diff))})`, by: (typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '' });
    Core.log('تسوية خزنة', `${x.label}: الرصيد ${Explain.money(x.balance)} • الحركات ${Explain.money(x.moves)} • اتسجّلت تسوية بالفرق`);
    Core.save();
    return true;
  },
  dashboardHTML: () => {
    try {
      if (typeof Auth !== 'undefined' && Auth.isAdmin && !Auth.isAdmin()) return '';
      const bad = CashLedger.audit(); if (!bad.length) return '';
      const M = Explain.money;
      return `<div class="card" style="border:2px solid #f59e0b;background:#fffbeb;margin-bottom:12px;">
        <div style="font-weight:900;font-size:15px;margin-bottom:6px;">⚠️ رصيد الخزنة مش مطابق لحركاتها</div>
        ${bad.map(x => `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:6px 0;border-top:1px dashed #fcd34d;font-size:13.5px;">
          <span style="flex:1;min-width:220px;"><b>${UI.esc(x.label)}</b>: الرصيد فى البرنامج ${M(x.balance)} • مجموع حركاته ${M(x.moves)} • الفرق <b>${M(Math.abs(x.diff))}</b></span>
          <button class="btn btn-secondary btn-sm" onclick="if (UI.confirm('تسجّل حركة «تسوية فرق قديم» بـ ${M(Math.abs(x.diff))} على ${UI.esc(x.label)}؟\\n\\nالرصيد نفسه مش هيتغيّر — الحركات بس هتبقى مساوية له.')) { CashLedger.adjust('${x.methodId}'); App.renderPage('dashboard'); }">🧾 سجّل الفرق كتسوية</button></div>`).join('')}
        <div style="font-size:11.5px;color:#92400e;margin-top:6px;">الفرق ده غالباً من نسخة قديمة. لو مش متأكد، اعدّ الدرج الأول — والتسوية بقرارك.</div></div>`;
    } catch (_) { return ''; }
  },

  verify: (methodId) => {
    const summary = CashLedger.summary(null, null, methodId || 'all');
    const actual = summary.currentBalance;
    const opening = Math.round((actual - summary.net) * 100) / 100;
    return { computedNet: summary.net, actualBalance: actual, openingBalance: opening, matches: Math.abs(opening) < 0.01 };
  }
};

if (typeof window !== 'undefined') window.CashLedger = CashLedger;
