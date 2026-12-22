/* ============================================================
   demo-mode.js — الوضع التجريبى (Demo Mode)
   ============================================================
   زرار واحد بيملا البرنامج ببيانات واقعية عشان تجرّب كل شاشة
   وكل تقرير: عملاء وموردين وأصناف وتوريدات وفواتير على شهرين،
   تحصيلات ومرتجعات وعرابين ومصروفات وتحويلات — بكل طرق الدفع.

   🛡️ الأمان — بياناتك الحقيقية مابتتلمسش:
     1. قبل أى حاجة بناخد نسخة كاملة من البيانات الحقيقية.
        لو المساحة مش كفاية للنسخة ← مابنكمّلش خالص.
     2. البيانات التجريبية بتتبنى فى مكانها.
     3. "خروج من الوضع التجريبى" ← النسخة الحقيقية بترجع بالظبط،
        وكل اللى اتعمل وقت التجربة بيتمسح.
     4. وقت التجربة: النسخ التلقائى (Auto Snapshots) متوقف عشان
        ماياكلش النسخ الحقيقية القديمة، والواتساب متوقف عشان
        مايتبعتش لأرقام ممكن تكون أرقام ناس حقيقيين.

   ⚙️ التوليد بيستخدم دوال البرنامج الحقيقية نفسها
   (PayMethods و ContactLedger و SuppliersLedger) وبنفس شكل
   السجلات اللى بتحفظها كل شاشة — فكل كشف وكل تقرير بيطلع
   متوازن زى الشغل الحقيقى بالظبط.

   🔐 التشغيل: من نافذة الكود الخفى بس.
      الخروج: من الشريط اللى فوق أو من لوحة التحكم — عادى.
   ============================================================ */
'use strict';

const Demo = {

  MAIN_KEY: 'egycode_erp_v5_master',          // نفس مفتاح storage.js
  BACKUP_KEY: 'egycode_erp_v5_demo_backup',    // النسخة الحقيقية وقت التجربة
  DAYS: 60,                                   // البيانات بتغطى آخر شهرين

  active: () => {
    try { const S = Core.get(); return !!(S && S.__demo && S.__demo.active); }
    catch (_) { return false; }
  },

  hasBackup: () => { try { return !!localStorage.getItem(Demo.BACKUP_KEY); } catch (_) { return false; } },

  /* ============================================================
     ▶️ الدخول
     ============================================================ */
  enter: () => {
    if (Demo.active()) return UI.toast('الوضع التجريبى شغال بالفعل', 'info');
    if (!UI.confirm('🧪 تشغيل الوضع التجريبى؟\n\n' +
      '• هتتاخد نسخة كاملة من بياناتك الحقيقية الأول\n' +
      '• البرنامج هيتملى ببيانات تجريبية (عملاء، أصناف، فواتير، تقارير…)\n' +
      '• الواتساب هيتوقف طول التجربة\n' +
      '• "خروج من الوضع التجريبى" يرجّع كل حاجة زى ما كانت بالظبط\n\n' +
      '⚠️ أى حاجة تعملها وقت التجربة هتتمسح لما تخرج.')) return;

    // 1) النسخة الحقيقية — لو فشلت مانكمّلش
    try {
      Core.flush();
      const raw = localStorage.getItem(Demo.MAIN_KEY) || '';
      if (!raw) throw new Error('مفيش بيانات محفوظة');
      localStorage.setItem(Demo.BACKUP_KEY, raw);
      if (localStorage.getItem(Demo.BACKUP_KEY) !== raw) throw new Error('النسخة اتحفظت ناقصة');
    } catch (e) {
      try { localStorage.removeItem(Demo.BACKUP_KEY); } catch (_) {}
      UI.toast('❌ مقدرتش آخد نسخة من بياناتك (' + e.message + ') — صدّر نسخة احتياطية وفضّى مساحة الأول', 'error');
      return;
    }

    // 2) نبنى البيانات التجريبية فى نفس الحالة الحالية
    try {
      Demo._reset();
      const stats = Demo._generate();
      const S = Core.get();
      S.__demo = { active: true, since: new Date().toISOString(), stats };
      if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
      Core.flush();
    } catch (e) {
      // حصل خطأ وسط التوليد ← نرجّع الحقيقى فوراً
      console.error('[Demo] generate failed', e);
      Demo._restoreRaw();
      UI.toast('❌ حصل خطأ وقت تجهيز البيانات التجريبية — بياناتك رجعت زى ما كانت', 'error');
      setTimeout(() => location.reload(), 900);
      return;
    }

    UI.toast('🧪 الوضع التجريبى اشتغل — جرّب براحتك', 'success');
    setTimeout(() => location.reload(), 700);
  },

  /* ============================================================
     ⏹️ الخروج
     ============================================================ */
  exit: () => {
    if (!Demo.active() && !Demo.hasBackup()) return UI.toast('مفيش وضع تجريبى شغال', 'info');
    if (!UI.confirm('⏹️ الخروج من الوضع التجريبى؟\n\n' +
      'بياناتك الحقيقية هترجع زى ما كانت بالظبط،\n' +
      'وكل البيانات التجريبية واللى اتعمل وقت التجربة هيتمسح.')) return;
    if (!Demo._restoreRaw()) {
      UI.toast('❌ النسخة الحقيقية مش موجودة — كلّم الدعم قبل أى خطوة', 'error');
      return;
    }
    UI.toast('✅ رجعت بياناتك الحقيقية', 'success');
    setTimeout(() => location.reload(), 600);
  },

  /* يرجّع النسخة الحقيقية للتخزين. ⚠️ لازم نمنع أى حفظ بعدها
     (الحفظ المؤجّل ممكن يكتب البيانات التجريبية فوق الحقيقية) */
  _restoreRaw: () => {
    try {
      const raw = localStorage.getItem(Demo.BACKUP_KEY);
      if (!raw) return false;
      window.__demoRestoring = true;          // storage.js بيوقف أى حفظ
      localStorage.setItem(Demo.MAIN_KEY, raw);
      localStorage.removeItem(Demo.BACKUP_KEY);
      return true;
    } catch (_) { return false; }
  },

  /* تفضية البيانات مع الإبقاء على الإعدادات */
  _reset: () => {
    const S = Core.get();
    const keep = { settings: S.settings, currentUser: S.currentUser };
    Object.keys(S).forEach(k => { delete S[k]; });
    Object.assign(S, {
      inventory: [], invoices: [], customers: [], returns: [], layaways: [], expenses: [], inbound: [],
      supplies: [], cashMoves: [], auditLog: [], supplierLedger: [], contactLedger: [], supplierDeposits: [],
      waQueue: [], searchHits: {}, safeBalance: 0, methodBalances: {},
      nextIds: { cust: 1, item: 1, inv: 1, ret: 1, lay: 1, exp: 1, sup: 1, cash: 1, cashMove: 1, ledger: 1, cledger: 1, waMsg: 1 }
    }, keep);
  },

  /* ============================================================
     🎲 التوليد
     ============================================================ */
  _rng: null,
  _rand: () => Demo._rng(),
  _int: (a, b) => a + Math.floor(Demo._rand() * (b - a + 1)),
  _pick: (arr) => arr[Math.floor(Demo._rand() * arr.length)],
  _chance: (p) => Demo._rand() < p,
  _r2: (n) => Math.round(n * 100) / 100,

  // مولّد عشوائى بذرة ثابتة — نفس البيانات كل مرة (أسهل فى الشرح والتجربة)
  _seed: (seed) => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  },

  _date: (dayIdx, hour) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (Demo.DAYS - dayIdx));
    d.setHours(hour != null ? hour : Demo._int(10, 21), Demo._int(0, 59), Demo._int(0, 59));
    // النهارده: مانطلعش وقت فى المستقبل
    const now = Date.now();
    if (d.getTime() > now) d.setTime(now - Demo._int(5, 240) * 60000);
    return d.toISOString();
  },

  _phone: () => Demo._pick(['010', '011', '012', '015']) + String(Demo._int(10000000, 99999999)),

  CATALOG: [
    // [الاسم, سعر الشراء, سعر البيع, كسرى؟]
    ['حذاء رجالى جلد طبيعى', 450, 650], ['حذاء رياضى شبابى', 380, 560], ['صندل حريمى', 220, 340],
    ['كوتشى أطفال', 180, 280], ['بوت حريمى شتوى', 520, 780], ['شبشب منزلى', 60, 110],
    ['شنطة يد جلد', 600, 900], ['شنطة ظهر مدرسية', 250, 390], ['محفظة رجالى', 120, 200],
    ['حزام جلد', 90, 160], ['شنطة سفر كبيرة', 950, 1400],
    ['قميص رجالى قطن', 210, 330], ['بنطلون جينز', 280, 430], ['تيشيرت بولو', 140, 230],
    ['عباية حريمى', 420, 650], ['بيجامة أطفال', 130, 210], ['جاكيت شتوى', 650, 980], ['طرحة شيفون', 45, 85],
    ['قماش ستان (بالمتر)', 55, 90, true], ['قماش قطن (بالمتر)', 40, 70, true], ['موكيت (بالمتر)', 160, 240, true],
    ['طقم ملاية سرير', 380, 560], ['بطانية مزدوجة', 520, 760], ['مخدة فايبر', 90, 150], ['فوطة حمام كبيرة', 70, 120],
    ['طقم حلل جرانيت', 1500, 2150], ['طقم كاسات زجاج', 160, 260], ['خلاط كهربائى', 850, 1250], ['ترمس شاى', 140, 220],
    ['ساعة يد رجالى', 380, 600], ['نضارة شمس', 150, 260], ['طقم إكسسوار حريمى', 120, 210], ['برفان 100 مل', 260, 420],
    // 📏 V9: أصناف بوحدات — [الاسم, شراء الأساسية, بيع الأساسية, كسرى؟, {unit, packs}]
    ['مناديل فاين', 11, 15, false, { unit: 'علبة', packs: [{ name: 'دستة', factor: 12, price: 170 }, { name: 'كرتونة', factor: 20, price: 280 }] }],
    ['زيت عباد 1 لتر', 62, 75, false, { unit: 'زجاجة', packs: [{ name: 'كرتونة', factor: 12, price: 870 }] }],
    ['شاى 250 جرام', 38, 48, false, { unit: 'علبة', packs: [{ name: 'كرتونة', factor: 24, price: 1100 }] }],
    ['جبنة رومى', 300, 360, true, { unit: 'كيلو', packs: [] }],
    ['بن محوّج', 380, 460, true, { unit: 'كيلو', packs: [] }]
  ],

  FIRST: ['محمد', 'أحمد', 'محمود', 'مصطفى', 'إبراهيم', 'خالد', 'عمرو', 'ياسر', 'حسن', 'على', 'كريم', 'طارق',
          'منى', 'سارة', 'هبة', 'نورا', 'ريهام', 'دينا', 'إيمان', 'ولاء', 'أسماء', 'رانيا', 'شيماء', 'مروة'],
  LAST: ['عبد الحميد', 'السيد', 'الشريف', 'منصور', 'عبد الله', 'فتحى', 'النجار', 'سليمان', 'رمضان', 'عطية', 'الجندى', 'شاهين', 'حسنين', 'عزت'],
  AREAS: ['طنطا — شارع البحر', 'طنطا — سعيد', 'المحلة — الشون', 'كفر الزيات', 'السنطة', 'زفتى', 'قطور', 'بسيون'],
  SUPPLIERS: ['مصنع النيل للأحذية', 'شركة الأمل للجلود', 'مؤسسة الفرسان للملابس', 'مصانع الدلتا للمفروشات', 'الشركة المصرية للأدوات المنزلية', 'مكتب الصفوة للإكسسوار'],

  /* طرق الدفع المتاحة فعلاً عند صاحب المحل */
  _methods: () => {
    const act = (typeof PayMethods !== 'undefined') ? PayMethods.active().map(m => m.id) : ['cash'];
    return act.length ? act : ['cash'];
  },
  _pickMethod: () => {
    const act = Demo._methods();
    const r = Demo._rand();
    if (r < 0.62 || act.length === 1) return 'cash';
    const others = act.filter(m => m !== 'cash');
    return Demo._pick(others);
  },
  _extOK: () => (typeof PayMethods !== 'undefined' && PayMethods.externalEnabled) ? PayMethods.externalEnabled() : true,

  _generate: () => {
    Demo._rng = Demo._seed(29106);
    const S = Core.get();
    const stats = { customers: 0, suppliers: 0, items: 0, supplies: 0, invoices: 0, collects: 0, returns: 0, expenses: 0, layaways: 0, supplierPays: 0 };

    // الفئات اللى هنستخدمها لازم تكون موجودة
    if (!Array.isArray(S.settings.categories)) S.settings.categories = [];
    if (!S.settings.categories.includes('الموردين')) S.settings.categories.push('الموردين');
    const custCats = S.settings.categories.filter(c => c !== 'الموردين');
    if (!custCats.length) { S.settings.categories.unshift('قطاعي'); custCats.push('قطاعي'); }
    if (!Array.isArray(S.settings.expenseBuckets)) S.settings.expenseBuckets = [];
    ['إيجار', 'كهرباء ومياه', 'رواتب وعمالة', 'نقل وشحن', 'متنوع'].forEach(b => {
      if (!S.settings.expenseBuckets.includes(b)) S.settings.expenseBuckets.push(b);
    });

    const methods = Demo._methods();

    /* ---------- 1) رأس المال الافتتاحى ---------- */
    PayMethods.credit('cash', 120000, { type: 'إيداع', kind: 'cash-move', date: Demo._date(0, 9), description: 'رأس مال افتتاحى (بيانات تجريبية)' });
    methods.filter(m => m !== 'cash').forEach(m => {
      PayMethods.credit(m, Demo._int(3, 9) * 1000, { type: 'إيداع', kind: 'cash-move', date: Demo._date(0, 9), description: `رصيد افتتاحى — ${PayMethods.shortName(m)} (تجريبى)` });
    });

    /* ---------- 2) الموردين ---------- */
    const suppliers = Demo.SUPPLIERS.map((name, i) => {
      const c = {
        id: S.nextIds.cust++, name, phone: Demo._phone(), address: Demo._pick(Demo.AREAS),
        type: 'الموردين', debt: 0, supplierDebt: 0, transactions: [], createdAt: Demo._date(0, 9)
      };
      S.customers.push(c);
      stats.suppliers++;
      return c;
    });

    /* ---------- 3) التوريدات (بتعمل الأصناف) — نفس منطق شاشة الموردين ---------- */
    const supply = (dayIdx, cat, qty) => {
      const [prod, cost, sell, frac] = cat;
      const sup = suppliers[Demo.CATALOG.indexOf(cat) % suppliers.length];
      const now = Demo._date(dayIdx, Demo._int(9, 12));
      const total = Demo._r2(qty * cost);

      // الدفع: كامل / جزء / آجل — ومن غير ما الحساب يبقى بالسالب
      let payMethod = Demo._chance(0.7) ? 'cash' : Demo._pickMethod();
      let paid = Demo._chance(0.35) ? total : Demo._chance(0.6) ? Demo._r2(total * Demo._pick([0.3, 0.5, 0.7])) : 0;
      if (Demo._chance(0.08) && Demo._extOK() && paid > 0) payMethod = 'external';
      if (payMethod !== 'external') paid = Math.min(paid, Math.max(0, PayMethods.getBalance(payMethod) - 2000));
      paid = Demo._r2(Math.max(0, paid));

      const spec = cat[4] || null;
      let item = S.inventory.find(i => i.name === prod);
      if (item) {
        if (typeof Units !== 'undefined') Units.receive(item, qty, cost); else { item.qty += qty; item.buyPrice = cost; }
        item.sellPrice = sell;
      } else {
        item = { id: S.nextIds.item++, name: prod, barcode: String(6220000000000 + Demo.CATALOG.indexOf(cat) * 137 + 11),
                 qty, buyPrice: cost, lastBuyPrice: cost, sellPrice: sell, createdAt: now, minQty: frac ? 10 : 5, suppliers: [sup.id] };
        if (spec) { item.unit = spec.unit; item.units = spec.packs.map(p => Object.assign({ barcode: '' }, p)); }
        else if (frac) item.unit = 'متر';
        S.inventory.push(item);
        stats.items++;
      }
      S.inbound.push({ name: prod, qty, price: cost, date: now });

      const supplyId = S.nextIds.sup++;
      // V9: نفس شكل فاتورة الشراء الجديدة (items[]) — بالكرتونة لو الصنف ليه كرتونة
      const bigPack = item.units && item.units.length ? item.units.slice().sort((a, b) => b.factor - a.factor)[0] : null;
      const line = bigPack && qty % bigPack.factor === 0
        ? { id: item.id, name: prod, qty: qty / bigPack.factor, unit: bigPack.name, factor: bigPack.factor, buyPrice: Demo._r2(cost * bigPack.factor) }
        : { id: item.id, name: prod, qty, unit: item.unit || 'قطعة', factor: 1, buyPrice: cost };
      S.supplies.push({ id: supplyId, kind: 'invoice', supplierId: sup.id, supplierName: sup.name, productName: prod, qty: line.qty, unitCost: cost,
                        items: [line], total, paid, remaining: Demo._r2(total - paid), payMode: payMethod, date: now, userId: 'admin' });

      if (paid > 0) {
        if (payMethod !== 'external') {
          PayMethods.debit(payMethod, paid, { type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `توريد ${prod} من ${sup.name} — ${PayMethods.shortName(payMethod)}`,
            extra: { refType: 'supply', refId: supplyId, supplierId: sup.id } });
          S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `توريد ${prod} من ${sup.name} (${PayMethods.shortName(payMethod)})`, amount: paid, date: now });
        } else {
          PayMethods.external('out', paid, { type: 'سداد توريد', kind: 'supply-payment', date: now,
            description: `توريد ${prod} من ${sup.name} — دفع خارجي`,
            extra: { refType: 'supply', refId: supplyId, supplierId: sup.id } });
        }
      }
      if (typeof SuppliersLedger !== 'undefined' && SuppliersLedger.addEntry) {
        SuppliersLedger.addEntry({ supplierId: sup.id, type: 'purchase', description: `فاتورة شراء: ${prod} ×${qty}`,
          credit: total, debit: paid, refType: 'supply', refId: supplyId, date: now });
      }
      stats.supplies++;
    };

    const firstQty = (cat) => {
      const spec = cat[4];
      if (spec && spec.packs.length) { const f = Math.max(...spec.packs.map(p => p.factor)); return f * Demo._int(3, 6); }
      return cat[3] ? Demo._int(60, 120) : Demo._int(15, 45);
    };
    Demo.CATALOG.forEach((cat, i) => supply(Math.floor(i / 7), cat, firstQty(cat)));

    /* ---------- 4) العملاء ---------- */
    const usedNames = new Set();
    const customers = [];
    for (let i = 0; i < 40; i++) {
      let name;
      do { name = `${Demo._pick(Demo.FIRST)} ${Demo._pick(Demo.LAST)}`; } while (usedNames.has(name));
      usedNames.add(name);
      // رصيد سابق لـ 20% منهم (زى شاشة "تسجيل عميل جديد")
      let debt = 0, txLabel = '';
      if (Demo._chance(0.2)) {
        if (Demo._chance(0.8)) { debt = Demo._int(3, 25) * 100; txLabel = 'دين سابق عليه (رصيد افتتاحي)'; }
        else { debt = -Demo._int(2, 8) * 100; txLabel = 'رصيد سابق له (رصيد افتتاحي)'; }
      }
      // V19.3: العميل متسجّل من أول يوم (8 الصبح) قبل أى بيع أو دفعة ← الرصيد الافتتاحى أول سطر فى كشفه
      const created = Demo._date(0, 8);
      const c = {
        id: S.nextIds.cust++, name, phone: Demo._chance(0.92) ? Demo._phone() : '',
        address: Demo._pick(Demo.AREAS), type: Demo._pick(custCats), debt, supplierDebt: 0,
        transactions: debt !== 0 ? [{ type: txLabel, total: Math.abs(debt), paid: 0, date: created }] : [],
        createdAt: created
      };
      S.customers.push(c);
      customers.push(c);
      stats.customers++;
    }

    const bal = (id) => (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : 0;

    /* ---------- 5) أيام الشغل ---------- */
    const sale = (dayIdx) => {
      const cust = Demo._chance(0.15) ? null : Demo._pick(customers);
      const now = Demo._date(dayIdx);
      const stock = S.inventory.filter(i => i.qty > 0.5);
      if (!stock.length) return;

      const cart = [];
      const n = Demo._int(1, 4);
      for (let k = 0; k < n; k++) {
        const it = Demo._pick(stock);
        if (cart.some(x => x.id === it.id)) continue;
        const weighted = (typeof Units !== 'undefined') ? Units.isWeighted(it) : it.unit === 'متر';
        // 📦 أحياناً بالكرتونة/الدستة لو الصنف ليه
        const ulist = (typeof Units !== 'undefined') ? Units.list(it) : [{ key: 'base', name: it.unit || 'قطعة', factor: 1, price: it.sellPrice }];
        const u = (ulist.length > 1 && Demo._chance(0.35)) ? Demo._pick(ulist.slice(1)) : ulist[0];
        const qty = weighted ? Demo._pick([0.25, 0.5, 0.75, 1, 1.5, 2.25]) : Demo._int(1, Math.max(1, Math.min(3, Math.floor(it.qty / u.factor))));
        if (qty * u.factor > it.qty) continue;
        cart.push({ id: it.id, name: it.name, qty, sellPrice: u.price, buyPrice: (typeof Units !== 'undefined') ? Units.costOf(it, u) : it.buyPrice,
                    unit: u.name, unitKey: u.key, factor: u.factor });
      }
      if (!cart.length) return;

      const custId = cust ? cust.id : 0;
      const invTot = Demo._r2(cart.reduce((a, c) => a + c.qty * c.sellPrice, 0));
      const oldDebt = cust ? Demo._r2(bal(cust.id)) : 0;
      const grand = invTot + oldDebt;

      // الدفع: النقدى بيدفع كامل — العميل المسجّل: كامل / جزء / آجل
      let paid;
      if (!cust) paid = invTot;
      else {
        const r = Demo._rand();
        paid = r < 0.5 ? Math.max(0, grand) : r < 0.82 ? Demo._r2(invTot * Demo._pick([0.25, 0.5, 0.6, 0.75])) : 0;
        paid = Math.round(paid / 5) * 5;
      }
      paid = Demo._r2(Math.max(0, paid));

      let payLines = [];
      if (paid > 0) {
        const methodsNow = Demo._methods();
        if (methodsNow.length > 1 && paid > 400 && Demo._chance(0.1)) {
          // 💳 Split: جزء كاش وجزء محفظة
          const other = Demo._pick(methodsNow.filter(m => m !== 'cash'));
          const a = Demo._r2(Math.round(paid * 0.6 / 5) * 5);
          payLines = [{ methodId: 'cash', amount: a }, { methodId: other, amount: Demo._r2(paid - a) }].filter(l => l.amount > 0);
        } else {
          payLines = [{ methodId: Demo._pickMethod(), amount: paid }];
        }
      }

      const invId = S.nextIds.inv++;
      cart.forEach(c => { const db = S.inventory.find(i => i.id === c.id); if (db) { db.qty = Math.round((db.qty - c.qty * (c.factor || 1)) * 1000) / 1000; if (db.qty < 0) db.qty = 0; } });
      const custName = cust ? cust.name : 'عميل نقدي';
      payLines.forEach(l => {
        PayMethods.credit(l.methodId, l.amount, { type: 'تحصيل فاتورة', kind: 'sale-payment', date: now,
          description: `فاتورة بيع #${invId} — ${custName} — ${PayMethods.shortName(l.methodId)}`,
          extra: { refType: 'invoice', refId: invId, customerId: custId, customerName: custName } });
      });
      const remaining = Math.max(0, Demo._r2(grand - paid));
      // ⏳ V9: معظم الآجل ليه ميعاد سداد (فى منه متأخر، ومنه النهارده وبكرة)
      let dueExtra = {};
      if (cust && invTot - paid > 0.01 && Demo._chance(0.75)) {
        const dueIdx = dayIdx + Demo._pick([7, 10, 14, 21]);
        const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + (dueIdx - Demo.DAYS));   // ممكن يبقى فى المستقبل
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        dueExtra = { dueDate: iso, due: { status: 'open', count: 0 } };
      }
      S.invoices.push(Object.assign({ id: invId, customerId: custId, customerName: custName, items: cart, total: invTot, oldDebt,
                        paid, payments: payLines, remainingDebt: remaining, date: now, by: 'المدير العام' }, dueExtra));

      if (cust) {
        ContactLedger.ensureMigrated(cust.id);   // قبل تغيير debt — وإلا أول فاتورة تتحسب مرتين
        cust.debt = remaining;
        (cust.transactions = cust.transactions || []).push({ type: 'فاتورة بيع', id: invId, total: invTot, paid, remainingDebt: remaining, date: now });
        ContactLedger.addEntry({ contactId: cust.id, type: 'sale', description: `فاتورة بيع #${invId}`, debit: invTot, credit: 0, refType: 'invoice', refId: invId, category: cust.type, date: now });
        if (paid > 0) ContactLedger.addEntry({ contactId: cust.id, type: 'payment', description: `دفعة على فاتورة #${invId}`, debit: 0, credit: paid, refType: 'invoice', refId: invId, category: cust.type, date: now });
      }
      stats.invoices++;
    };

    const collect = (dayIdx) => {
      const debtors = customers.filter(c => bal(c.id) > 100);
      if (!debtors.length) return;
      const c = Demo._pick(debtors);
      const b = bal(c.id);
      const amt = Demo._r2(Math.min(b, Math.max(50, Math.round(b * Demo._pick([0.3, 0.5, 1]) / 10) * 10)));
      if (amt <= 0) return;
      const now = Demo._date(dayIdx);
      ContactLedger.ensureMigrated(c.id);
      ContactLedger.addEntry({ contactId: c.id, type: 'collect', description: 'تحصيل دفعة', debit: 0, credit: amt, refType: 'collect', category: c.type, date: now });
      // V19.9 (P1-10): c.debt من الدفتر (syncLegacy)
      const method = (Demo._chance(0.07) && Demo._extOK()) ? 'external' : Demo._pickMethod();
      if (method === 'external') {
        PayMethods.external('in', amt, { type: 'تحصيل دين', kind: 'debt-collect', date: now, description: `تحصيل من ${c.name} — دفع خارجى`, extra: { customerId: c.id } });
      } else {
        PayMethods.credit(method, amt, { type: 'تحصيل دين', kind: 'debt-collect', date: now, description: `تحصيل من ${c.name} — ${PayMethods.shortName(method)}`, extra: { customerId: c.id } });
      }
      (c.transactions = c.transactions || []).push({ type: 'تحصيل دفعة', total: 0, paid: amt, date: now });
      stats.collects++;
    };

    const expense = (dayIdx, bucket, reason, amount, kind) => {
      const method = Demo._chance(0.85) ? 'cash' : Demo._pickMethod();
      if (PayMethods.getBalance(method) < amount) return;
      const now = Demo._date(dayIdx, Demo._int(10, 20));
      PayMethods.debit(method, amount, { type: kind === 'personal' ? 'سحب شخصي' : 'مصروف', kind: kind === 'personal' ? 'personal' : 'expense', date: now,
        description: `${bucket}: ${reason} — ${PayMethods.shortName(method)}` });
      S.expenses.push({ id: S.nextIds.exp++, bucket, reason, amount, kind: kind || 'business', payMethod: method, date: now });
      stats.expenses++;
    };

    const paySupplier = (dayIdx) => {
      const owed = suppliers.map(s => ({ s, b: (typeof SuppliersLedger !== 'undefined') ? SuppliersLedger.calculateBalance(s.id) : 0 }))
        .filter(x => x.b > 500);
      if (!owed.length) return;
      const { s, b } = Demo._pick(owed);
      const from = Demo._chance(0.75) ? 'cash' : Demo._pickMethod();
      const amount = Demo._r2(Math.min(b, Math.round(b * Demo._pick([0.3, 0.5]) / 50) * 50));
      if (amount <= 0 || PayMethods.getBalance(from) < amount + 3000) return;
      const now = Demo._date(dayIdx, Demo._int(11, 17));
      const move = PayMethods.debit(from, amount, { type: 'سداد للمورد', kind: 'supplier-payment', date: now,
        description: `سداد لـ ${s.name} — ${PayMethods.shortName(from)}`, extra: { supplierId: s.id, supplierName: s.name, mode: from } });
      if (typeof SuppliersLedger !== 'undefined' && SuppliersLedger.addEntry) {
        SuppliersLedger.addEntry({ supplierId: s.id, type: 'payment', description: `سداد من ${PayMethods.shortName(from)}`, debit: amount, refType: 'cashMove', refId: move ? move.id : null, date: now });
      }
      S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', reason: `سداد لـ ${s.name} (${PayMethods.shortName(from)})`, amount, kind: 'stock', payMethod: from, date: now });
      stats.supplierPays++;
    };

    const ret = (dayIdx) => {
      const recent = S.invoices.filter(v => v.items.length).slice(-25);
      if (!recent.length) return;
      const inv = Demo._pick(recent);
      const it = Demo._pick(inv.items);
      const qty = it.qty >= 2 ? 1 : it.qty;
      const now = Demo._date(dayIdx);
      const cust = inv.customerId ? S.customers.find(c => c.id === inv.customerId) : null;
      const custName = cust ? cust.name : 'عميل نقدي';
      const total = Demo._r2(qty * it.sellPrice);
      const restock = Demo._chance(0.85);
      const mode = (cust && bal(cust.id) >= total) ? 'debt' : 'cash';
      const refundMethod = 'cash';
      if (mode === 'cash' && PayMethods.getBalance('cash') < total) return;

      if (restock) { const inv2 = S.inventory.find(x => x.id === it.id); if (inv2) inv2.qty = Demo._r2(inv2.qty + qty); }
      const retId = S.nextIds.ret++;
      const items = [{ id: it.id, name: it.name, qty, sellPrice: it.sellPrice, buyPrice: it.buyPrice }];
      const profitLost = restock ? Math.max(0, it.sellPrice - it.buyPrice) * qty : it.sellPrice * qty;
      S.returns.push({ id: retId, date: now, customerId: inv.customerId || 0, customerName: cust ? cust.name : '', invoiceId: inv.id, items, qty,
        amount: total, mode, refundMethod: mode === 'cash' ? refundMethod : null, restock,
        reason: Demo._pick(['المقاس مش مظبوط', 'اللون مختلف', 'عيب صناعة', 'العميل غيّر رأيه']), profitLost, productName: it.name });
      if (mode === 'debt') {
        ContactLedger.ensureMigrated(cust.id);
        ContactLedger.addEntry({ contactId: cust.id, type: 'saleReturn', description: `مرتجع #${retId} (فاتورة #${inv.id})`, debit: 0, credit: total, refType: 'return', refId: retId, category: cust.type, date: now });
        cust.debt = Math.max(0, (cust.debt || 0) - total);
        (cust.transactions = cust.transactions || []).push({ type: `مرتجع #${retId} (خصم من الحساب)`, total: 0, paid: total, date: now });
      } else {
        PayMethods.debit(refundMethod, total, { type: 'استرداد مرتجع', kind: 'return-refund', date: now,
          description: `مرتجع #${retId} — ${custName} — رد ${PayMethods.shortName(refundMethod)}`, extra: { refType: 'return', refId: retId } });
        if (cust) (cust.transactions = cust.transactions || []).push({ type: `مرتجع #${retId} (استرداد نقدي)`, total: 0, paid: -total, date: now });
      }
      stats.returns++;
    };

    const layaway = (dayIdx) => {
      const stock = S.inventory.filter(i => i.qty >= 2 && i.sellPrice >= 300);
      if (!stock.length) return;
      const item = Demo._pick(stock);
      const cust = Demo._pick(customers);
      const now = Demo._date(dayIdx);
      const deposit = Math.round(item.sellPrice * 0.3 / 10) * 10;
      item.qty -= 1;
      S.layaways.push({ id: S.nextIds.lay++, productId: item.id, productName: item.name, qty: 1, unitPrice: item.sellPrice,
        customerId: cust.id, customerName: cust.name, deposit, depositMethod: 'cash', status: 'active', date: now });
      PayMethods.credit('cash', deposit, { type: 'عربون حجز', kind: 'deposit', date: now, description: `عربون ${item.name} — ${cust.name} — ${PayMethods.shortName('cash')}`, extra: { customerId: cust.id } });
      stats.layaways++;
    };

    for (let d = 5; d <= Demo.DAYS; d++) {
      const dow = new Date(Demo._date(d, 12)).getDay();
      const busy = (dow === 4 || dow === 5) ? 2 : 0;            // الخميس والجمعة زحمة
      const nSales = Demo._int(1, 3) + busy;
      for (let k = 0; k < nSales; k++) sale(d);
      if (d % 3 === 0) collect(d);
      if (d % 4 === 0 && Demo._chance(0.6)) collect(d);
      if (d % 9 === 0) paySupplier(d);
      if (d % 8 === 0) ret(d);
      if (d === 12 || d === 35 || d === 50) layaway(d);
      if (d % 7 === 0) expense(d, 'متنوع', Demo._pick(['أكياس وتغليف', 'أدوات نظافة', 'بوفيه وضيافة']), Demo._int(3, 9) * 50);
      if (d % 10 === 0) expense(d, 'نقل وشحن', 'نقل بضاعة', Demo._int(2, 6) * 100);
      if (d === 30) {
        // إعادة توريد للأصناف اللى قربت تخلص
        Demo.CATALOG.forEach(cat => {
          const it = S.inventory.find(i => i.name === cat[0]);
          if (it && it.qty < 6) supply(d, cat, cat[3] ? 80 : Demo._int(15, 30));
        });
      }
    }
    // مصروفات الشهر الثابتة
    [8, 38].forEach(d => {
      expense(d, 'إيجار', 'إيجار المحل', 6000);
      expense(d + 1, 'كهرباء ومياه', 'فاتورة الكهرباء', Demo._int(9, 15) * 100);
      expense(d + 2, 'رواتب وعمالة', 'مرتب البائع', 4500);
    });
    expense(25, 'سحب شخصي', 'سحب من صاحب المعرض', 3000, 'personal');

    /* ---------- 6) تحويل بين الحسابات (النهارده) ---------- */
    const wallets = Demo._methods().filter(m => m !== 'cash');
    if (wallets.length && PayMethods.transfer) {
      const w = wallets[0];
      const amt = Math.min(2000, Math.floor(PayMethods.getBalance(w) / 2 / 100) * 100);
      if (amt >= 500) PayMethods.transfer(w, 'cash', amt, 10, 'سحب من المحفظة للدرج (تجريبى)');
    }

    // ترتيب الحركات زمنياً (التوليد مش بالترتيب بالظبط)
    const byDate = (a, b) => new Date(a.date) - new Date(b.date);
    S.cashMoves.sort(byDate);
    S.expenses.sort(byDate);

    return stats;
  },

  /* ============================================================
     🏷️ الشريط اللى فوق — بيظهر فى كل الشاشات وقت التجربة
     ============================================================ */
  banner: () => {
    const old = document.getElementById('demoBanner');
    if (!Demo.active()) { if (old) { old.remove(); document.documentElement.style.removeProperty('--top-offset'); } return; }
    if (old) return;
    const b = document.createElement('div');
    b.id = 'demoBanner';
    b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:950;display:flex;align-items:center;justify-content:center;gap:12px;' +
      'padding:5px 12px;background:repeating-linear-gradient(135deg,#f59e0b,#f59e0b 14px,#fbbf24 14px,#fbbf24 28px);' +
      'color:#1f2937;font-weight:900;font-size:13px;direction:rtl;box-shadow:0 2px 8px rgba(0,0,0,.2);';
    b.innerHTML = `<span>🧪 وضع تجريبى — البيانات دى مش حقيقية والواتساب متوقف</span>
      <button onclick="Demo.exit()" style="background:#1f2937;color:#fbbf24;border:none;border-radius:6px;padding:4px 12px;font-weight:900;cursor:pointer;font-family:inherit;font-size:12px;">⏹️ خروج من الوضع التجريبى</button>`;
    document.body.appendChild(b);
    document.body.style.paddingTop = '34px';
    // 📐 V20.3: شريط البحث والقايمة يبدأوا تحته (زى شريط الفترة التجريبية)
    const h = Math.round(b.getBoundingClientRect().height) || 34;
    document.documentElement.style.setProperty('--top-offset', h + 'px');
    document.body.style.paddingTop = h + 'px';
  },

  /* كارت لوحة التحكم */
  dashboardCard: () => {
    if (!Demo.active()) return '';
    const st = (Core.get().__demo || {}).stats || {};
    return `
      <div class="card" style="border:2px dashed #f59e0b;background:rgba(245,158,11,.08);margin-bottom:14px;">
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div style="font-size:34px;">🧪</div>
          <div style="flex:1;min-width:220px;">
            <div style="font-weight:900;font-size:16px;">الوضع التجريبى شغال</div>
            <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.8;">
              ${st.customers || 0} عميل • ${st.suppliers || 0} مورد • ${st.items || 0} صنف • ${st.invoices || 0} فاتورة •
              ${st.collects || 0} تحصيل • ${st.returns || 0} مرتجع • ${st.expenses || 0} مصروف — بياناتك الحقيقية محفوظة على جنب
            </div>
          </div>
          <button class="btn" style="background:#1f2937;color:#fbbf24;border:none;font-weight:900;" onclick="Demo.exit()">⏹️ خروج ورجوع بياناتى</button>
        </div>
      </div>`;
  }
};

if (typeof window !== 'undefined') {
  window.Demo = Demo;
  const showBanner = () => { try { Demo.banner(); } catch (_) {} };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(showBanner, 300));
  else setTimeout(showBanner, 300);
}
