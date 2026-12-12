/* ============================================================
   balances.js — 🔗 V19: مصدر واحد للحقيقة
   ============================================================
   القاعدة: أى رقم رصيد فى البرنامج (كشف • قوايم • لوحة التحكم •
   تقارير • رسايل) لازم ييجى من هنا. ممنوع أى شاشة تحسب الرصيد
   بطريقتها، وممنوع القراءة من الدفتر القديم للموردين لوحده.

     Balances.of(id)      ← رصيد الشخص (موجب = متبقى عليه • سالب = له عندنا)
     Balances.totals()    ← إجماليات الكروت (عملاء • موردين) بعد الحجب
     Balances.audit()     ← فحص التطابق: نفس الرقم طالع من كل الطرق؟
   ============================================================ */
const Balances = {
  _r: (n) => Math.round((parseFloat(n) || 0) * 100) / 100 || 0,

  /* الرقم الوحيد المعتمد */
  of: (id) => Balances._r(ContactLedger.calculateBalance(id)),

  isSupplier: (c) => !!c && c.type === Core.SUPPLIER_TYPE,

  /* الناس اللى المستخدم الحالى مسموحله يشوف أرصدتهم
     (المحجوب مايتحسبش إلا لو صاحب المعرض هو اللى فاتح) */
  people: () => {
    const list = Core.get().customers || [];
    return (typeof Privacy !== 'undefined' && Privacy.filterBalances) ? Privacy.filterBalances(list) : list;
  },

  /* إجماليات الكروت — المؤرشف بيتحسب لو عليه رصيد (الفلوس لسه موجودة) */
  totals: () => {
    const T = { custOnThem: 0, custForThem: 0, supOnUs: 0, supOnThem: 0,
                lists: { custOnThem: [], custForThem: [], supOnUs: [], supOnThem: [] } };
    Balances.people().forEach(c => {
      const b = Balances.of(c.id);
      if (Math.abs(b) < 0.01) return;
      const k = Balances.isSupplier(c) ? (b < 0 ? 'supOnUs' : 'supOnThem') : (b > 0 ? 'custOnThem' : 'custForThem');
      T[k] += Math.abs(b);
      T.lists[k].push({ c, bal: Math.abs(b) });
    });
    ['custOnThem', 'custForThem', 'supOnUs', 'supOnThem'].forEach(k => {
      T[k] = Balances._r(T[k]);
      T.lists[k].sort((a, b) => b.bal - a.bal);
    });
    return T;
  },

  /* ---------- 🧮 V19.2: ملخص "لينا وعلينا" فوق قايمة الأشخاص ----------
     نفس أرقام كروت لوحة التحكم بالظبط — الاتنين من Balances.totals().
     kind: all • customers • suppliers (حسب التبويب المفتوح) */
  summaryHTML: (kind) => {
    const T = Balances.totals();
    const box = (cls, label, val, n, key) => `<div class="bal-sum ${cls}" onclick="DashboardModule.openCard('${key}')" title="دوس للتفاصيل">
        <div class="bal-sum-l">${label}</div><div class="bal-sum-v keep">${UI.cur(val)}</div><div class="bal-sum-n">العدد: ${n}</div></div>`;
    const parts = [];
    if (kind !== 'suppliers') {
      parts.push(box('g', '🟢 متبقى على العملاء (لينا)', T.custOnThem, T.lists.custOnThem.length, 'customerDebts'));
      parts.push(box('r', '🔴 للعملاء عندنا (علينا)', T.custForThem, T.lists.custForThem.length, 'custForThem'));
    }
    if (kind !== 'customers') {
      parts.push(box('g', '🟢 لينا عند الموردين', T.supOnThem, T.lists.supOnThem.length, 'supOnThem'));
      parts.push(box('r', '🔴 علينا للموردين', T.supOnUs, T.lists.supOnUs.length, 'owedSuppliers'));
    }
    const forUs = Balances._r((kind !== 'suppliers' ? T.custOnThem : 0) + (kind !== 'customers' ? T.supOnThem : 0));
    const onUs = Balances._r((kind !== 'suppliers' ? T.custForThem : 0) + (kind !== 'customers' ? T.supOnUs : 0));
    const net = Balances._r(forUs - onUs);
    const who = kind === 'customers' ? 'العملاء' : kind === 'suppliers' ? 'الموردين' : 'الكل';
    const netTxt = Math.abs(net) < 0.01 ? 'خالص' : (net > 0 ? `الصافى لينا <b class="keep">${UI.cur(net)}</b>` : `الصافى علينا <b class="keep">${UI.cur(-net)}</b>`);
    return `<div class="bal-sum-wrap">${parts.join('')}</div>
      <div class="bal-sum-net">📌 إجمالى ${who}: لينا <b class="keep" style="color:#16a34a;">${UI.cur(forUs)}</b> • علينا <b class="keep" style="color:#dc2626;">${UI.cur(onUs)}</b> • ${netTxt}
        <span class="bal-sum-src">نفس أرقام لوحة التحكم والكشوف</span></div>`;
  },

  /* ---------- 🧹 الخانة القديمة c.debt ----------
     شاشات قديمة (المساعد الذكى • تقارير) لسه بتقرا c.debt المتخزّن.
     بدل ما يفضل مصدر تانى للحقيقة، بنخلّيه دايماً نسخة من الرقم المعتمد
     قبل كل حفظ. (اللى لسه ماتهاجرش للكشف الموحّد بنسيبه زى ما هو.) */
  syncLegacy: () => {
    const S = Core.get();
    if (!S || !S.customers || typeof ContactLedger === 'undefined') return 0;
    let fixed = 0;
    S.customers.forEach(c => {
      if (!c._ledgerMigrated) return;
      const want = Balances.isSupplier(c) ? 0 : Balances.of(c.id);
      if (Math.abs((c.debt || 0) - want) > 0.005) { c.debt = want; fixed++; }
    });
    return fixed;
  },
  _hook: () => {
    if (Balances._hooked || typeof Core === 'undefined') return;
    Balances._hooked = true;
    ['save', 'flush'].forEach(fn => {
      const orig = Core[fn];
      if (typeof orig !== 'function') return;
      Core[fn] = function () { try { Balances.syncLegacy(); } catch (_) {} return orig.apply(this, arguments); };
    });
  },

  /* ---------- 🔍 فحص التطابق ----------
     بيحسب رصيد كل شخص بـ 3 طرق مستقلة ويقارن:
       1) الرقم المعتمد (اللى الكروت والقوايم بتعرضه)
       2) آخر سطر فى كشف الحساب التفصيلى
       3) آخر رقم فى الكشف المطبوع (StatementBook)
     لو اختلفوا ← يبقى فيه شاشة هتعرض رقم غلط، ولازم نعرف فوراً. */
  _auditCache: null,
  _sig: () => {
    const S = Core.get();
    return [(S.contactLedger || []).length, (S.supplierLedger || []).length, (S.customers || []).length, S._lastSaved || ''].join('|');
  },
  audit: (force) => {
    const sig = Balances._sig();
    if (!force && Balances._auditCache && Balances._auditCache.sig === sig) return Balances._auditCache;
    const S = Core.get();
    const bad = [];
    let n = 0;
    (S.customers || []).forEach(c => {
      n++;
      const a = Balances.of(c.id);
      let b = a, d = a;
      try { const st = ContactLedger.getStatement(c.id); b = st.length ? Balances._r(st[st.length - 1].runningBalance) : 0; } catch (_) {}
      try { if (typeof StatementBook !== 'undefined') { const D = StatementBook.data(c.id, { period: 'all' }); if (D) d = Balances._r(D.final); } } catch (_) {}
      if (Math.abs(a - b) > 0.011 || Math.abs(a - d) > 0.011) bad.push({ id: c.id, name: c.name, card: a, statement: b, paper: d });
    });
    Balances._auditCache = { sig, ok: bad.length === 0, count: n, bad, at: new Date().toISOString() };
    if (bad.length) { try { console.warn('[Balances] أرصدة مش متطابقة:', bad); } catch (_) {} }
    return Balances._auditCache;
  },

  /* ---------- ⚡ V19.1: الفحص فى الخلفية ----------
     الفحص الكامل تقيل (بيبنى كشف كل شخص)، فماينفعش يشتغل وقت رسم لوحة التحكم.
     دلوقتى:  • اللوحة بتترسم فوراً من غير ما تستنى الفحص
              • الفحص بيشتغل فى وقت فراغ البرنامج، على دفعات صغيرة
              • وبيفحص بس الأشخاص اللى رصيدهم أو عدد حركاتهم اتغيّر من آخر فحص
              • الشريط بيظهر بس لو فيه اختلاف (الأحمر) */
  _seen: new Map(),      // id ← "عدد الحركات|الرصيد" وقت آخر فحص ناجح
  _bad: new Map(),       // id ← تفاصيل الاختلاف
  _bgRunning: false,
  _counts: () => {
    const S = Core.get(), m = new Map();
    (S.contactLedger || []).forEach(e => m.set(e.contactId, (m.get(e.contactId) || 0) + 1));
    (S.supplierLedger || []).forEach(e => m.set(e.supplierId, (m.get(e.supplierId) || 0) + 1));
    return m;
  },
  _checkOne: (c) => {
    const a = Balances.of(c.id);
    let b = a, d = a;
    try { const st = ContactLedger.getStatement(c.id); b = st.length ? Balances._r(st[st.length - 1].runningBalance) : 0; } catch (_) {}
    try { if (typeof StatementBook !== 'undefined') { const D = StatementBook.data(c.id, { period: 'all' }); if (D) d = Balances._r(D.final); } } catch (_) {}
    return (Math.abs(a - b) > 0.011 || Math.abs(a - d) > 0.011) ? { id: c.id, name: c.name, card: a, statement: b, paper: d } : null;
  },
  auditSoon: () => {
    if (Balances._bgRunning) return;
    const S = Core.get(), counts = Balances._counts();
    const todo = (S.customers || []).filter(c => Balances._seen.get(c.id) !== ((counts.get(c.id) || 0) + '|' + Balances.of(c.id)));
    if (!todo.length) return;
    Balances._bgRunning = true;
    const idle = (fn) => (typeof requestIdleCallback === 'function') ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(() => fn(null), 60);
    let i = 0;
    const step = (dl) => {
      const t0 = Date.now();
      // دفعة صغيرة: لحد ما وقت الفراغ يخلص، أو 12 مللى ثانية بالكتير
      while (i < todo.length && (dl && dl.timeRemaining ? dl.timeRemaining() > 2 : Date.now() - t0 < 12)) {
        const c = todo[i++];
        const bad = Balances._checkOne(c);
        if (bad) Balances._bad.set(c.id, bad); else Balances._bad.delete(c.id);
        Balances._seen.set(c.id, (counts.get(c.id) || 0) + '|' + Balances.of(c.id));
      }
      if (i < todo.length) return idle(step);
      Balances._bgRunning = false;
      Balances._paintStrip();
    };
    idle(step);
  },
  _stripInner: () => {
    const bad = [...Balances._bad.values()];
    // 🩺 V19.6: فواتير اترجع منها أكتر من اللى اتباع (من قبل التحديث)
    const over = (typeof InvEditUI !== 'undefined') ? InvEditUI.overReturnsHTML() : '';
    if (!bad.length) return over;
    const names = bad.slice(0, 3).map(x => UI.esc(x.name)).join(' • ');
    return `<div class="bal-strip bad" onclick="Balances.showBad()" style="cursor:pointer;">⚠️ <b>فحص التطابق:</b> ${bad.length} رصيد مش متطابق (${names}${bad.length > 3 ? ' …' : ''}) — دوس للتفاصيل وابعتها للدعم</div>` + over;
  },
  _paintStrip: () => { const el = document.getElementById('balStrip'); if (el) el.innerHTML = Balances._stripInner(); },
  /* مكان الشريط فوق كروت لوحة التحكم — مابيحسبش حاجة، بيطلب الفحص فى الخلفية وبس */
  stripHTML: () => {
    try { Balances.auditSoon(); } catch (_) {}
    return `<div id="balStrip">${Balances._stripInner()}</div>`;
  },
  showBad: () => {
    const A = Balances.audit(true);
    if (A.ok) return UI.toast('✅ كل الأرصدة متطابقة', 'success');
    const rows = A.bad.map(x => `<tr><td><strong>${UI.esc(x.name)}</strong></td><td class="keep">${UI.cur(x.card)}</td><td class="keep">${UI.cur(x.statement)}</td><td class="keep">${UI.cur(x.paper)}</td></tr>`).join('');
    ReportKit.modal({ id: 'balBadModal', title: '⚠️ أرصدة مش متطابقة', subtitle: 'صوّر الجدول ده وابعته للدعم', color: '#dc2626',
      body: `<div class="table-wrap"><table class="table"><thead><tr><th>الاسم</th><th>الكروت والقوايم</th><th>الكشف التفصيلى</th><th>الكشف المطبوع</th></tr></thead><tbody>${rows}</tbody></table></div>` });
  }
};
try { Balances._hook(); } catch (_) {}
