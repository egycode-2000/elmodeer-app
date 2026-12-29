/* =====================================================================
   profit-ledger.js — 🧮 V19.9 (P1-1 + P1-3 + P1-5): الربح من مكان واحد
   =====================================================================
   قبل كده الربح كان بيتحسب بـ 4 طرق (لوحة التحكم • التقارير • كارت
   صاحب المعرض • ProfitLedger القديم) فكل شاشة بتطلع رقم. دلوقتى كل
   الشاشات بتنادى ProfitLedger.summary — ومفيش شاشة تحسب ربح لنفسها.

   📐 المبدأ: مبدأ المقابلة — ربح البيعة = ثمنها − تكلفة البضاعة اللى
   خرجت فيها. المرتجع بيلغى الطرفين:
     • رجع المخزن سليم ← البضاعة رجعت أصل ← بنلغى الربح بس
                         (سعر − تكلفة) × كمية   — من غير Math.max(0)
     • تالف ← بنلغى الربح + خسرنا تكلفة القطعة اللى ضاعت
                         = سعر × كمية (هامش + تكلفة) — والتكلفة دى بتتعرض
                         سطر لوحده «هالك من مرتجعات تالفة»
   مثال: تكلفة 700 بيع 1000 → ربح 300. رجعت تالفة → −300 هامش −700 هالك
         → الصافى خسارة 700 = تمن القطعة اللى ضاعت (الواقع بالظبط).

   revenue  = Σ إجمالى فواتير SalesBook.invoices() فى الفترة (بفروق التعديل بتاريخها)
   cogs     = Σ qty × تكلفة السطر   (تكلفة السطر وقت البيع، وإلا تكلفة الصنف × المعامل)
   returnsMargin = Σ (سعر − تكلفة) × كمية لكل سطر مرتجع
   returnsDamage = Σ تكلفة × كمية لسطور المرتجع التالف
   wasteLoss = Wastage.total(الفترة)      (الهالك وعجز الجرد)
   expenses  = مصروفات الشغل بس (kind = business)
   supWdProfit = مكسب البضاعة اللى الموردين سحبوها
   net = revenue − cogs − returnsMargin − returnsDamage − wasteLoss − expenses + supWdProfit
   ===================================================================== */
'use strict';

const ProfitLedger = {
  r2: (n) => Math.round((n || 0) * 100) / 100,

  /** تكلفة سطر — قاعدة واحدة لكل البرنامج (P1-5) */
  lineCost: (it) => {
    if (it && typeof it.buyPrice === 'number' && it.buyPrice > 0) return it.buyPrice;
    const S = Core.get();
    const id = it && (it.id != null ? it.id : it.productId);
    const db = (typeof Idx !== 'undefined' && Idx.item(id)) || (S.inventory || []).find(x => x.id === id || (it && x.name === it.name));
    return db ? (db.buyPrice || 0) * ((it && it.factor) || 1) : 0;
  },

  /** سطور المرتجع (القديم اللى مفيهوش items بيتبنى من الحقول القديمة) */
  _retLines: (r) => (r.items && r.items.length) ? r.items
    : (r.productId ? [{ id: r.productId, name: r.productName, qty: r.qty, sellPrice: (r.amount || 0) / (r.qty || 1) }] : []),

  /** خسارة مرتجعات — بتفرّق السليم من التالف (restock غايب = رجع المخزن) */
  returnsLoss: (rets) => {
    let margin = 0, damage = 0;
    (rets || []).forEach(r => {
      const damaged = r.restock === false;
      ProfitLedger._retLines(r).forEach(it => {
        const q = parseFloat(it.qty) || 0;
        const price = parseFloat(it.sellPrice != null ? it.sellPrice : it.returnPrice) || 0;
        const cost = ProfitLedger.lineCost(it);
        margin += (price - cost) * q;
        if (damaged) damage += cost * q;
      });
    });
    return { margin: ProfitLedger.r2(margin), damage: ProfitLedger.r2(damage), total: ProfitLedger.r2(margin + damage) };
  },

  /**
   * الدالة المركزية الوحيدة للربح.
   * inRange(isoDate) → true/false  (لو مش متبعتة = كل الفترات)
   */
  summary: (inRange) => {
    const S = Core.get();
    const inR = typeof inRange === 'function' ? inRange : () => true;
    const invs = SalesBook.invoices().filter(v => inR(v.date));
    let revenue = 0, cogs = 0;
    invs.forEach(inv => {
      revenue += inv.total || 0;
      (inv.items || []).forEach(it => { cogs += (parseFloat(it.qty) || 0) * ProfitLedger.lineCost(it); });
    });
    const rets = (S.returns || []).filter(r => inR(r.date));
    const RL = ProfitLedger.returnsLoss(rets);
    const wasteLoss = (typeof Wastage !== 'undefined') ? Wastage.total(inR) : 0;
    const allExp = (S.expenses || []).filter(e => inR(e.date));
    const expenses = allExp.filter(e => (e.kind || 'business') === 'business').reduce((a, e) => a + (e.amount || 0), 0);
    const personal = allExp.filter(e => e.kind === 'personal').reduce((a, e) => a + (e.amount || 0), 0);
    /* V19.9.2: سطر «مكسب بضاعة سحبها الموردين» اتشال — مفيش حاجة فى البرنامج
       بتسجّل فيه (مرتجع المورد بيظبط التكلفة بالمتوسط المرجّح لوحده).
       ➕ العرابين المحتجزة: حجز اتلغى والعربون مارجعش ← دخل (تعويض) يوم الإلغاء. */
    const deposits = ProfitLedger.forfeitedDeposits(inR);
    // 💡 V20.6: إيراد تانى من غير فاتورة (بند فى الإيداع — بيع كراتين، خردة…)
    const otherIncome = ProfitLedger.otherIncome(inR);
    const r = ProfitLedger.r2;
    const net = r(revenue - cogs - RL.margin - RL.damage - wasteLoss - expenses + deposits + otherIncome);
    return {
      revenue: r(revenue), cogs: r(cogs), gross: r(revenue - cogs),
      returnsMargin: RL.margin, returnsDamage: RL.damage, returnsLoss: RL.total,
      returnsTotal: r(SalesBook.returnsTotal ? SalesBook.returnsTotal(inR) : rets.reduce((a, x) => a + (x.amount || 0), 0)), returnsCount: rets.length,
      wasteLoss: r(wasteLoss), expenses: r(expenses), personal: r(personal), deposits: r(deposits), otherIncome: r(otherIncome),
      net, invoiceCount: SalesBook.count ? SalesBook.count(invs) : invs.length
    };
  },

  /* 🧊 V19.9.2: تثبيت تكلفة الفواتير القديمة (مرة واحدة)
     سطور قديمة مش شايلة تكلفتها كانت بترجع لتكلفة الصنف النهارده، فربح
     شهور فاتت بيتغيّر كل ما سعر الشراء يتغيّر. بنثبّتها مرة واحدة بالتكلفة
     الحالية (بمعامل الوحدة) ونعلّمها costFrozen — وبعد كده مابتتحركش. */
  freezeLegacyCosts: () => {
    const S = Core.get();
    if (!S.migrations) S.migrations = {};
    if (S.migrations.freezeCost1992) return 0;
    let n = 0;
    (S.invoices || []).forEach(inv => (inv.items || []).forEach(it => {
      if (it && it.service !== 'fee' && !(typeof it.buyPrice === 'number' && it.buyPrice > 0)) {
        const c = ProfitLedger.lineCost(it);
        if (c > 0) { it.buyPrice = ProfitLedger.r2(c); it.costFrozen = true; n++; }
      }
    }));
    S.migrations.freezeCost1992 = new Date().toISOString();
    if (n) { try { Core.log('تثبيت تكلفة فواتير قديمة', `${n} سطر اتثبتت تكلفتهم (V19.9.2)`); } catch (_) {} }
    try { Core.save(); } catch (_) {}
    return n;
  },

  /** 💰 V19.9.2: العرابين المحتجزة (حجوزات اتلغت والعربون فضل عندنا) — المصدر الوحيد */
  /* 💎 ربح الفاتورة (V20: اتنقلت هنا من التقارير — مصدر واحد للتقارير والتطبيق) */
  invoiceProfit: (inv) => {
    const S = Core.get();
    let revenue = 0, cost = 0;
    (inv.items || []).forEach(it => {
      const q = parseFloat(it.qty) || 0;
      const sell = parseFloat(it.sellPrice) || 0;
      revenue += q * sell;
      cost += q * ProfitLedger.lineCost(it);   // 🐛 V19.9.2: نفس تكلفة كارت الربح (بمعامل الوحدة)
    });
    // 🔻 المرتجعات المرتبطة بالفاتورة بتقلّل ربحها
    let returnedProfit = 0;
    (S.returns || []).forEach(r => {
      if (inv.isEdit || r.invoiceId !== inv.id) return;   // ✏️ فرق التعديل مالوش مرتجعات (مرتجعات الفاتورة محسوبة عليها هى)
      returnedProfit += ProfitLedger.returnsLoss([r]).total;   // 🐛 V19.9.2: نفس قاعدة سلّم الربح (سليم • تالف)
    });
    revenue = Math.round(revenue * 100) / 100;
    cost = Math.round(cost * 100) / 100;
    const gross = Math.round((revenue - cost) * 100) / 100;
    return {
      revenue, cost, gross,
      returnedProfit: Math.round(returnedProfit * 100) / 100,
      net: Math.round((gross - returnedProfit) * 100) / 100,
      margin: revenue > 0 ? Math.round(((gross - returnedProfit) / revenue) * 1000) / 10 : 0
    };
  },

  forfeitedDeposits: (inR) => {
    const L = (Core.get().layaways || []).filter(l => l.status === 'cancelled' && (l.forfeited || 0) > 0 && (!inR || inR(l.cancelledAt || l.date)));
    return ProfitLedger.r2(L.reduce((a, l) => a + (l.forfeited || 0), 0));
  },

  /* 💡 V20.6: من Deposits بس */
  otherIncome: (inR) => (typeof Deposits !== 'undefined' ? Deposits.total('income', inR) : 0),

  /** الربح بالكلام — مفيش علامة سالب (قاعدة العرض) */
  netText: (n) => {
    const v = ProfitLedger.r2(n);
    if (Math.abs(v) < 0.005) return 'صفر';
    return v < 0 ? `خسارة ${UI.cur(-v)}` : UI.cur(v);
  },

  /** أكتر الأصناف ربحاً فى الفترة (للتقارير والمساعد) */
  topProfitableProducts: (inRange, limit) => {
    const inR = typeof inRange === 'function' ? inRange : () => true;
    const m = new Map();
    SalesBook.invoices().filter(v => inR(v.date)).forEach(inv => (inv.items || []).forEach(it => {
      const k = it.id; if (k == null) return;
      const q = parseFloat(it.qty) || 0;
      const p = m.get(k) || { id: k, name: it.name, qty: 0, profit: 0 };
      p.qty += q * (it.factor || 1);
      p.profit += q * ((parseFloat(it.sellPrice) || 0) - ProfitLedger.lineCost(it));
      m.set(k, p);
    }));
    return [...m.values()].map(p => Object.assign(p, { profit: ProfitLedger.r2(p.profit) }))
      .sort((a, b) => b.profit - a.profit).slice(0, limit || 10);
  }
};

if (typeof window !== 'undefined') window.ProfitLedger = ProfitLedger;
