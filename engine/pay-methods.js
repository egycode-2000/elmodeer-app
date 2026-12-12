/* ============================================================
   pay-methods.js — طرق التحصيل والحسابات المتعددة
   ============================================================
   كل طريقة دفع = "حساب/خزنة" مستقلة برصيد خاص:
   💵 كاش (الخزنة) — الرصيد التاريخي S.safeBalance (توافق كامل
      مع كل الكود القديم اللي بيقرأ safeBalance مباشرة).
   📱 محافظ (فودافون/اتصالات/أورانج) وإنستا باي — أرصدتها في
      S.methodBalances[methodId].

   كل حركة نقدية بتتسجّل في S.cashMoves (المصدر الوحيد للحقيقة)
   ومعاها methodId يحدد أي حساب اتأثر:
     methodId = 'cash' / 'vodafone' / ... → حساب حقيقي
     methodId = null → حركة "دفع خارجي" (توثيق فقط، مش من فلوسنا)

   👑 مبدأ التصميم الثابت: صاحب المحل هو اللي يفعّل/يعطّل/يضيف
   طرق من الإعدادات — مفيش سلوك مفروض.
   ============================================================ */
'use strict';

const PayMethods = {

  /* ---------- الطرق الافتراضية (تتزرع أول مرة فقط) ---------- */
  _defaults: () => ([
    { id: 'cash',     name: 'كاش (الخزنة)', icon: '💵', color: '#16a34a', type: 'cash',   active: true, system: true },
    { id: 'vodafone', name: 'فودافون كاش',  icon: '🔴', color: '#e60000', type: 'wallet', active: true },
    { id: 'etisalat', name: 'اتصالات كاش',  icon: '🟢', color: '#5ab031', type: 'wallet', active: true },
    { id: 'orange',   name: 'أورانج كاش',   icon: '🟠', color: '#ff7900', type: 'wallet', active: true },
    { id: 'instapay', name: 'إنستا باي',    icon: '🏦', color: '#6d28d9', type: 'bank',   active: true }
  ]),

  /* ---------- قراءة القوائم ---------- */
  all: () => {
    const S = Core.get();
    if (!S.settings.paymentMethods || !S.settings.paymentMethods.length) {
      S.settings.paymentMethods = PayMethods._defaults();
    }
    // ضمان وجود "كاش" دايماً (حساب النظام)
    if (!S.settings.paymentMethods.some(m => m.id === 'cash')) {
      S.settings.paymentMethods.unshift(PayMethods._defaults()[0]);
    }
    return S.settings.paymentMethods;
  },
  active: () => PayMethods.all().filter(m => m.active),
  get: (id) => PayMethods.all().find(m => m.id === id) || null,

  /* ============================================================
     🤝 الدفع الخارجى — مفتاح تشغيل/إيقاف من الإعدادات
     ============================================================
     "دفع خارجى" معناه: فلوس اتحصّلت أو اتدفعت بره حساباتنا
     خالص — مثلاً العميل دفع لحد فى البيت، أو حوّل لمورد
     مباشرة من غير ما تعدّى علينا.

     ⚠️ القاعدة الحاكمة: الحركة الخارجية بتتسجّل عشان دين
     العميل/المورد يتظبط، لكن **عمرها ما تضيف مليم لأى رصيد** —
     لا الخزنة ولا المحافظ ولا إنستا باي. الحركة دى methodId =
     null، وكل شاشات الخزنة والتقارير بتتجاهل الحركات اللى
     methodId بتاعها null (شوف CashLedger._collect).
     يعنى البرنامج **بيحسبها بس**.

     لو صاحب المحل عطّل الخيار من الإعدادات:
       • الخيار يختفى من كل القوائم المنسدلة فى البرنامج
         (بيع، تحصيل، سداد مورد، عربون، مرتجع).
       • أى محاولة تسجّل حركة خارجية بتترفض — فالبرنامج
         بيتعامل مع الخزنة والحسابات بس، زى ماهو مطلوب.
     ============================================================ */
  externalEnabled: () => {
    const S = Core.get();
    return S.settings.allowExternalPayment !== false;   // الافتراضى: مفعّل
  },

  /* إجمالى اللى اتحصّل/اتدفع خارجياً فى فترة — بنعرضه فى التقارير
     كسطر مستقل، واضح إنه برّه الخزنة. inRange دالة اختيارية. */
  externalTotals: (inRange) => {
    const S = Core.get();
    let inAmt = 0, outAmt = 0, count = 0;
    (S.cashMoves || []).forEach(m => {
      const mid = (m.methodId === undefined) ? 'cash' : m.methodId;
      if (mid !== null) return;                       // حركة حساب حقيقى
      if (typeof inRange === 'function' && !inRange(m.date)) return;
      const amt = parseFloat(m.amount) || 0;
      if (!amt) return;
      if ((m.dir || 'in') === 'in') inAmt += amt; else outAmt += amt;
      count++;
    });
    return {
      in: Math.round(inAmt * 100) / 100,
      out: Math.round(outAmt * 100) / 100,
      net: Math.round((inAmt - outAmt) * 100) / 100,
      count
    };
  },

  /* ---------- التسميات ---------- */
  label: (id) => {
    if (!id || id === 'external') return '🤝 دفع خارجي';
    if (id === 'safe') id = 'cash'; // توافق مع القيمة القديمة
    const m = PayMethods.get(id);
    return m ? `${m.icon} ${m.name}` : id;
  },
  shortName: (id) => {
    if (!id || id === 'external') return 'خارجي';
    if (id === 'safe') id = 'cash';
    const m = PayMethods.get(id);
    return m ? m.name : id;
  },

  /* ---------- الأرصدة ---------- */
  getBalance: (id) => {
    const S = Core.get();
    if (id === 'safe') id = 'cash';
    if (id === 'cash') return Math.round((S.safeBalance || 0) * 100) / 100;
    if (!S.methodBalances) S.methodBalances = {};
    return Math.round((S.methodBalances[id] || 0) * 100) / 100;
  },
  _setBalance: (id, v) => {
    const S = Core.get();
    v = Math.round(v * 100) / 100;
    if (id === 'cash') { S.safeBalance = v; return; }
    if (!S.methodBalances) S.methodBalances = {};
    S.methodBalances[id] = v;
  },
  totalBalance: () => PayMethods.all()
    .reduce((sum, m) => sum + PayMethods.getBalance(m.id), 0),
  canDebit: (id, amount) => PayMethods.getBalance(id) >= (amount - 0.001),

  /* ============================================================
     💸 V10: رسوم المحافظ والبنوك — لكل طريقة: نسبة + أقل وأقصى + مين يدفع
     payer: 'shop'     = المعرض بيدفعها ← مصروف "رسوم تحويل وسحب" وقت السحب
            'customer' = العميل بيدفعها ← بيحوّل أكتر (والرسوم بتتضاف على الفاتورة)
     مثال فودافون كاش 1%: العميل حوّل 1000 ← وانت بتسحب بيوصلك 990
     ============================================================ */
  FEE_HINTS: {
    vodafone: { pct: 1, min: 3, max: 0, payer: 'shop' },
    etisalat: { pct: 1, min: 3, max: 0, payer: 'shop' },
    orange:   { pct: 1, min: 3, max: 0, payer: 'shop' },
    instapay: { pct: 0.1, min: 0.5, max: 20, payer: 'customer' }
  },
  feeCfg: (id) => { const m = PayMethods.get(id); return (m && m.fee && (parseFloat(m.fee.pct) > 0 || parseFloat(m.fee.min) > 0)) ? m.fee : null; },
  feeFor: (id, amount) => {
    const f = PayMethods.feeCfg(id); amount = parseFloat(amount) || 0;
    if (!f || amount <= 0) return 0;
    let v = amount * (parseFloat(f.pct) || 0) / 100;
    if (parseFloat(f.min) > 0) v = Math.max(v, parseFloat(f.min));
    if (parseFloat(f.max) > 0) v = Math.min(v, parseFloat(f.max));
    return Math.round(v * 100) / 100;
  },
  /* العميل يحوّل كام عشان يوصلك المبلغ كامل (بعد الرسوم) */
  grossFor: (id, net) => {
    net = parseFloat(net) || 0; if (net <= 0) return 0;
    let g = net; for (let i = 0; i < 6; i++) g = net + PayMethods.feeFor(id, g);
    return Math.round(g * 100) / 100;
  },
  setFee: (id, cfg) => {
    const m = PayMethods.get(id);
    if (!m) return false;
    m.fee = cfg ? { pct: parseFloat(cfg.pct) || 0, min: parseFloat(cfg.min) || 0, max: parseFloat(cfg.max) || 0, payer: cfg.payer === 'customer' ? 'customer' : 'shop' } : null;
    Core.save(); return true;
  },

  /* ============================================================
     💸 تسجيل الحركات — كل حركة بتضيف cashMove + تعدّل الرصيد
     opts: { type, kind, description, date, refType, refId, extra }
     ============================================================ */
  _nextMoveId: () => {
    const S = Core.get();
    if (!S.cashMoves) S.cashMoves = [];
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.cashMove) {
      S.nextIds.cashMove = (S.cashMoves.length
        ? Math.max(...S.cashMoves.map(m => m.id || 0)) : 0) + 1;
    }
    return S.nextIds.cashMove++;
  },

  _move: (methodId, dir, amount, opts) => {
    const S = Core.get();
    opts = opts || {};
    amount = Math.round((parseFloat(amount) || 0) * 100) / 100;
    if (amount <= 0) return null;
    if (methodId === 'safe') methodId = 'cash';

    const move = Object.assign({
      id: PayMethods._nextMoveId(),
      date: opts.date || new Date().toISOString(),
      dir,
      amount,
      methodId: methodId || null,
      type: opts.type || (dir === 'in' ? 'إيداع' : 'سحب'),
      kind: opts.kind || 'cash-move',
      description: opts.description || ''
    }, opts.extra || {});
    // 🟢 V19.9.2: الحركة بتتعلّم بالوردية المفتوحة (الوردية بتحسب بيها مش بالتاريخ)
    try { if (move.shiftId == null && typeof Shifts !== 'undefined' && Shifts.current) { const sh = Shifts.current(); if (sh) move.shiftId = sh.id; } } catch (_) {}
    S.cashMoves.push(move);

    // تعديل الرصيد (الحركات الخارجية methodId=null لا تمس أي رصيد)
    if (methodId) {
      const bal = PayMethods.getBalance(methodId);
      PayMethods._setBalance(methodId, dir === 'in' ? bal + amount : bal - amount);
    }
    return move;
  },

  credit: (methodId, amount, opts) => PayMethods._move(methodId, 'in', amount, opts),
  debit:  (methodId, amount, opts) => PayMethods._move(methodId, 'out', amount, opts),

  /* حركة توثيقية لدفع خارجي — لا تمس أى رصيد، بتظهر فى السجلات فقط.
     🚫 لو الدفع الخارجى معطّل من الإعدادات بترجع null، والشاشة
     اللى نادتها مش هتسجّل حاجة. ده المنع من المصدر: مفيش طريق
     تانى لتسجيل حركة خارجية فى البرنامج غير الدالة دى. */
  external: (dir, amount, opts) => {
    if (!PayMethods.externalEnabled()) {
      if (typeof UI !== 'undefined' && UI.toast) {
        UI.toast('الدفع الخارجى معطّل من الإعدادات — اختار حساب حقيقى', 'error');
      }
      return null;
    }
    return PayMethods._move(null, dir, amount, opts);
  },

  /* ============================================================
     🔁 التحويل بين الحسابات (Settlement) + رسوم اختيارية
     مثال: سحبت 5000 من فودافون كاش وحطيتهم في الدرج، برسوم 25ج.
     الرسوم بتتخصم من الحساب المصدر وبتتسجّل مصروف شغل تلقائياً.
     ============================================================ */
  transfer: (fromId, toId, amount, fee, note) => {
    const S = Core.get();
    amount = Math.round((parseFloat(amount) || 0) * 100) / 100;
    fee = Math.max(0, Math.round((parseFloat(fee) || 0) * 100) / 100);
    if (fromId === 'safe') fromId = 'cash';
    if (toId === 'safe') toId = 'cash';

    if (!fromId || !toId) return { ok: false, msg: 'اختر الحسابين' };
    if (fromId === toId) return { ok: false, msg: 'لا يمكن التحويل لنفس الحساب' };
    if (amount <= 0) return { ok: false, msg: 'أدخل مبلغاً صحيحاً' };
    if (!PayMethods.canDebit(fromId, amount + fee)) {
      return { ok: false, msg: `رصيد ${PayMethods.shortName(fromId)} لا يكفي (المطلوب ${UI.cur(amount + fee)})` };
    }

    const now = new Date().toISOString();
    const noteTxt = note ? ` — ${note}` : '';

    PayMethods.debit(fromId, amount, {
      type: 'تحويل بين الحسابات', kind: 'transfer-out', date: now,
      description: `تحويل إلى ${PayMethods.shortName(toId)}${noteTxt}`
    });
    PayMethods.credit(toId, amount, {
      type: 'تحويل بين الحسابات', kind: 'transfer-in', date: now,
      description: `تحويل من ${PayMethods.shortName(fromId)}${noteTxt}`
    });

    // 💰 الرسوم: تتخصم من المصدر + تتسجّل مصروف شغل (بند "رسوم تحويل")
    if (fee > 0) {
      PayMethods.debit(fromId, fee, {
        type: 'رسوم تحويل', kind: 'transfer-fee', date: now,
        description: `رسوم تحويل ${PayMethods.shortName(fromId)} → ${PayMethods.shortName(toId)}`
      });
      if (!S.nextIds.exp) S.nextIds.exp = 1;
      if (!S.settings.expenseBuckets.includes('رسوم تحويل وسحب')) S.settings.expenseBuckets.push('رسوم تحويل وسحب');
      S.expenses.push({
        id: S.nextIds.exp++, bucket: 'رسوم تحويل وسحب',
        reason: `رسوم تحويل ${PayMethods.shortName(fromId)} → ${PayMethods.shortName(toId)}${noteTxt}`,
        amount: fee, kind: 'business', date: now
      });
    }

    Core.log('تحويل بين الحسابات',
      `${UI.cur(amount)} من ${PayMethods.shortName(fromId)} إلى ${PayMethods.shortName(toId)}${fee > 0 ? ` (رسوم ${UI.cur(fee)})` : ''}`);
    return { ok: true };
  },

  /* ============================================================
     🎨 عناصر واجهة جاهزة
     ============================================================ */
  /* خيارات <select> — includeExternal: يضيف "دفع خارجي"
     🔌 نقطة التحكّم الوحيدة: كل شاشة فى البرنامج بتبنى قائمتها
     من هنا، فلما نقفل الدفع الخارجى هنا بيختفى من كل مكان مرة
     واحدة — مش محتاجين نعدّل ١٥ شاشة. ولو شاشة كانت بتفتح
     و"خارجى" هو الافتراضى فيها، بنرجّعها للكاش عشان مايبقاش
     فيها اختيار فاضى. */
  optionsHTML: (selectedId, includeExternal, externalFirst) => {
    if (selectedId === 'safe') selectedId = 'cash';
    const allowExt = PayMethods.externalEnabled();
    if (!allowExt && selectedId === 'external') selectedId = 'cash';
    const ext = (includeExternal && allowExt)
      ? `<option value="external" ${selectedId === 'external' ? 'selected' : ''}>🤝 دفع خارجي (مش من حساباتنا)</option>` : '';
    const methods = PayMethods.active().map(m =>
      `<option value="${m.id}" ${m.id === selectedId ? 'selected' : ''}>${m.icon} ${UI.esc(m.name)}</option>`
    ).join('');
    return externalFirst ? (ext + methods) : (methods + ext);
  },

  // شارة ملوّنة لعرض الطريقة في الجداول والإيصالات
  badge: (methodId) => {
    if (!methodId || methodId === 'external') {
      return '<span class="badge" style="background:#e2e8f0;color:#334155;font-size:10px;">🤝 خارجي</span>';
    }
    if (methodId === 'safe') methodId = 'cash';
    const m = PayMethods.get(methodId);
    if (!m) return `<span class="badge badge-gray" style="font-size:10px;">${UI.esc(methodId)}</span>`;
    return `<span class="badge" style="background:${m.color}18;color:${m.color};border:1px solid ${m.color}55;font-size:10px;font-weight:800;">${m.icon} ${UI.esc(m.name)}</span>`;
  },

  // نص وصفي لدفعات الفاتورة المقسّمة: "300 كاش + 200 فودافون كاش"
  describePayments: (payments) => {
    if (!payments || !payments.length) return '';
    return payments.map(p => `${UI.cur(p.amount)} ${PayMethods.shortName(p.methodId)}`).join(' + ');
  },

  /* ---------- إدارة الطرق (شاشة الإعدادات) ---------- */
  addCustom: (name, icon) => {
    name = (name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الطريقة' };
    const list = PayMethods.all();
    if (list.some(m => m.name === name)) return { ok: false, msg: 'الطريقة موجودة بالفعل' };
    list.push({
      id: 'pm_' + Date.now().toString(36),
      name, icon: (icon || '💳').trim() || '💳',
      color: '#2563EB', type: 'custom', active: true
    });
    return { ok: true };
  },
  rename: (id, newName) => {
    const m = PayMethods.get(id);
    if (!m) return false;
    newName = (newName || '').trim();
    if (!newName) return false;
    m.name = newName;
    return true;
  },
  toggleActive: (id, val) => {
    const m = PayMethods.get(id);
    if (!m) return false;
    if (m.system && !val) return false; // الكاش لا يمكن تعطيله
    m.active = !!val;
    return true;
  },
  removeCustom: (id) => {
    const S = Core.get();
    const m = PayMethods.get(id);
    if (!m || m.system) return { ok: false, msg: 'لا يمكن حذف حساب النظام' };
    if (Math.abs(PayMethods.getBalance(id)) > 0.01) {
      return { ok: false, msg: `رصيد ${m.name} مش صفر — حوّل الرصيد الأول ثم احذف` };
    }
    S.settings.paymentMethods = PayMethods.all().filter(x => x.id !== id);
    if (S.methodBalances) delete S.methodBalances[id];
    return { ok: true };
  }
};

if (typeof window !== 'undefined') window.PayMethods = PayMethods;
