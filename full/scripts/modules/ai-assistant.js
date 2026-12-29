/* ============================================================
   ai-assistant.js — EGYCODE Brain (Offline Smart Assistant)
   ============================================================
   مساعد ذكي شغّال أوفلاين 100%:
     - يفهم العربي العامي والفصحى
     - يحلل البيانات الفعلية للنظام
     - يجاوب بدقة 100% (مفيش هلوسة LLM)
     - يولد تقارير ورسوم بيانية لحظية

   كيف بيشتغل:
     1. parseIntent(question)  → يفهم نوع السؤال
     2. extractEntities(question) → يستخرج التواريخ، الفئات، إلخ
     3. executeQuery(intent, entities) → ينفذ التحليل
     4. generateResponse(result) → يكتب الرد بأسلوب طبيعي
   ============================================================ */
'use strict';

const AIBrain = {
  /* 💰 V19.9 (P1-9): المدينين من الدفتر (Balances.of) — مش c.debt القديم */
  _debtors: () => (Core.get().customers || [])
    .filter(c => !(typeof Balances !== 'undefined' && Balances.isSupplier && Balances.isSupplier(c)))
    .map(c => Object.assign({}, c, { debt: Balances.of(c.id) }))
    .filter(c => c.debt > 0.004)
    .sort((a, b) => b.debt - a.debt),

  _history: [],

  /* ============================================================
     📚 قاعدة المعرفة: أنماط الأسئلة
     ============================================================ */
  _patterns: [
    // 📊 مبيعات
    { intent: 'salesTotal', keywords: ['بعنا', 'مبيعات', 'بكام', 'اجمالي البيع', 'بيعنا', 'ايرادات', 'ايراداتنا', 'دخل', 'دخلنا', 'اللي دخل', 'حصلنا', 'مبيعاتنا', 'كام بعنا', 'فلوس البيع', 'حجم البيع', 'كام عملنا'], strong: ['مبيعات', 'ايرادات', 'بعنا', 'مبيعاتنا'], example: 'بعنا بكام النهارده؟' },
    // 📑 تقرير شامل عن عميل/مورد بالاسم
    { intent: 'customerReport', keywords: ['تقرير عن', 'تقرير ل', 'تقرير شامل', 'كشف شامل', 'طلعلى تقرير', 'هاتلى تقرير', 'اعملى تقرير', 'تقرير على', 'كل حاجه عن', 'معلومات عن', 'بيانات عن', 'موقف'], strong: ['تقرير', 'كشف شامل'], example: 'طلعلى تقرير عن أحمد', needsName: true },
    { intent: 'topCustomers', keywords: ['احسن عملاء', 'افضل عملاء', 'كبار العملاء', 'اكبر عميل', 'مين العميل', 'عملاء اشتروا', 'عملائنا', 'احسن عميل', 'افضل عميل', 'اهم عميل', 'اهم عملاء', 'اكتر عميل بيشتري', 'العميل اللي بيشتري كتير', 'اهم الزباين', 'احسن زباين', 'اكبر زبون', 'اكتر واحد بيشتري', 'اكتر حد بيشتري', 'مين بيشتري كتير'], strong: ['احسن عملاء', 'اكبر عميل', 'اهم عميل', 'كبار العملاء', 'اهم الزباين', 'اكتر واحد بيشتري', 'مين بيشتري كتير'], example: 'مين أحسن عملائنا؟' },
    { intent: 'topProducts', keywords: ['اكثر مبيع', 'اعلى مبيع', 'المنتج اللي اتباع', 'منتج اتباع اكتر', 'الاكثر مبيعا', 'اكبر مبيع', 'اكتر منتج', 'افضل منتج', 'اكتر صنف', 'الصنف الاكثر', 'احسن منتج', 'اكتر حاجه بتتباع', 'المنتج الرايج', 'اكثر منتج مبيعا'], strong: ['اكثر مبيع', 'اكتر منتج', 'اكتر صنف', 'الاكثر مبيعا'], example: 'إيه المنتج الأكثر مبيعاً؟' },
    { intent: 'leastProducts', keywords: ['اقل مبيع', 'منتج بايت', 'مش بيع', 'منتجات قليله', 'اقل منتج', 'منتجات مش بتتباع', 'اقل صنف', 'المنتج الراكد', 'بضاعه راكده', 'مش بتتحرك', 'منتجات بايته'], strong: ['اقل مبيع', 'بايت', 'راكد', 'اقل منتج'], example: 'إيه المنتجات الأقل مبيعاً؟' },
    { intent: 'productsSold', keywords: ['منتجات اتباعت', 'ايه المنتجات', 'بعنا ايه', 'اللي اتباع', 'المنتجات المباعه', 'كل المنتجات اللي اتباعت', 'بعنا انهي حاجات'], strong: ['منتجات اتباعت', 'المنتجات المباعه'], example: 'إيه المنتجات اللي بعناها؟' },
    { intent: 'invoiceAverage', keywords: ['متوسط الفاتوره', 'متوسط البيع', 'في المتوسط', 'معدل الفاتوره', 'الفاتوره بتطلع بكام', 'متوسط قيمه الفاتوره'], strong: ['متوسط الفاتوره', 'معدل الفاتوره'], example: 'متوسط الفاتورة كام؟' },

    // 👥 عملاء
    { intent: 'customersCount', keywords: ['كم عميل', 'عدد العملاء', 'كام عميل', 'عندنا كام عميل', 'عدد الزباين', 'كام زبون', 'عدد المتعاملين'], strong: ['عدد العملاء', 'كام عميل', 'عدد الزباين'], example: 'كام عميل عندنا؟' },
    { intent: 'customerDebts', keywords: ['ديون', 'مديونيات', 'عليهم فلوس', 'مستحقات العملاء', 'ديون العملاء', 'العملاء المدينين', 'مين عليه فلوس', 'فلوسنا فين', 'اللي ليا عند الناس', 'مطلوب لينا', 'الذمم'], strong: ['ديون العملاء', 'مديونيات', 'الذمم'], example: 'إجمالي ديون العملاء؟' },
    { intent: 'biggestDebtor', keywords: ['اكبر مدين', 'اعلى دين', 'اكبر مديونيه', 'مين اكتر واحد عليه', 'اكتر عميل مدين', 'اكبر واحد عليه فلوس'], strong: ['اكبر مدين', 'اكبر مديونيه'], example: 'مين أكبر مدين عندنا؟' },
    { intent: 'inactiveCustomers', keywords: ['مبيشتروش', 'مش بيشتروا', 'عملاء قعدوا', 'مفقودين', 'عملاء غابوا', 'بقالهم مجوش', 'العملاء الخاملين', 'مش بيتعاملوا', 'اختفوا', 'بطلوا شراء'], strong: ['مبيشتروش', 'خاملين', 'غابوا'], example: 'العملاء اللي مبيشتروش من زمان؟' },

    // 🚚 موردين
    { intent: 'suppliersOwed', keywords: ['مستحقات الموردين', 'فلوس للموردين', 'عليا للموردين', 'دين الموردين', 'احنا عليا كام', 'مطلوب مننا', 'اللي علينا للموردين', 'فلوس الموردين', 'ديوننا للموردين'], strong: ['مستحقات الموردين', 'دين الموردين'], example: 'إجمالي مستحقات الموردين؟' },
    { intent: 'biggestSupplier', keywords: ['اكبر مورد', 'اهم مورد', 'اكتر مورد بيوردلنا', 'المورد الرئيسي'], strong: ['اكبر مورد', 'اهم مورد'], example: 'مين أكبر مورد؟' },

    // 📦 مخزون
    { intent: 'inventoryValue', keywords: ['قيمه المخزون', 'تمن المخزن', 'فلوس المخزن', 'سعر المخزن', 'البضاعه بكام', 'قيمه البضاعه', 'المخزن بكام', 'راس مال البضاعه', 'قيمه الاصناف', 'البضاعه بتمن كام', 'المخزن بكام فلوس', 'فلوس البضاعه', 'قيمه المخزن'], strong: ['قيمه المخزون', 'قيمه البضاعه', 'تمن المخزن', 'البضاعه بكام', 'المخزن بكام', 'فلوس البضاعه', 'فلوس المخزن'], example: 'قيمة المخزون كام؟' },
    { intent: 'inventoryCount', keywords: ['كام صنف', 'عدد الاصناف', 'كم منتج', 'عندنا كام منتج', 'عدد المنتجات', 'كام نوع بضاعه'], strong: ['عدد الاصناف', 'كام صنف', 'عدد المنتجات'], example: 'كم صنف عندنا؟' },
    { intent: 'lowStock', keywords: ['مخزون قليل', 'شارف على النفاد', 'شارفت على النفاد', 'هينفذ', 'لازم نشتري', 'منتهي', 'قارب على النفاد', 'يخلص', 'هيخلص', 'قرب يخلص', 'البضاعه اللي قربت تخلص', 'محتاج اطلب', 'ناقص', 'مفيش منه كتير', 'قليل في المخزن', 'هيخلصوا'], strong: ['شارف على النفاد', 'هيخلص', 'مخزون قليل', 'قرب يخلص', 'شارفت على النفاد'], example: 'إيه المنتجات اللي شارفت على النفاد؟' },

    // 💸 مصروفات
    { intent: 'expensesTotal', keywords: ['مصروفات', 'صرفنا', 'تكاليف', 'اجمالي المصروف', 'مصاريف', 'صرفنا كام', 'فلوس طلعت', 'اللي خرج', 'النفقات'], strong: ['مصروفات', 'مصاريف', 'صرفنا'], example: 'إجمالي المصروفات الشهر ده؟' },
    { intent: 'expensesByBucket', keywords: ['تقسيم المصروف', 'مصروفات حسب البند', 'فين بنصرف', 'تفاصيل المصروف', 'بنصرف على ايه', 'فلوسنا بتروح فين', 'توزيع المصاريف', 'اكبر بند مصروف', 'الفلوس بتروح فين', 'بنصرف فين', 'على ايه بنصرف'], strong: ['فين بنصرف', 'بنصرف على ايه', 'توزيع المصاريف', 'فلوسنا بتروح فين', 'الفلوس بتروح فين', 'بنصرف فين'], example: 'فين بنصرف فلوسنا؟' },

    // 💰 خزنة
    { intent: 'safeBalance', keywords: ['الخزنه', 'فلوس الكاش', 'رصيد الخزنه', 'كاش', 'كام في الدرج', 'فلوس الدرج', 'الكاش الموجود', 'فلوسنا كام', 'رصيدنا'], strong: ['الخزنه', 'رصيد الخزنه', 'الكاش'], example: 'كام في الخزنة؟' },

    // 📈 تحليلات
    { intent: 'profitAnalysis', keywords: ['ربحان', 'كسبنا', 'خسرنا', 'الارباح', 'صافي', 'مكسب', 'ربح', 'كسبانين كام', 'الربح الصافي', 'كسبنا كام', 'خسرانين', 'العائد'], strong: ['ربح', 'كسبنا', 'الارباح', 'مكسب'], example: 'كسبنا كام النهارده؟' },
    { intent: 'businessHealth', keywords: ['الشغل عامل ازاي', 'البزنس عامل', 'وضعنا', 'تقييم', 'الشغل ماشي ازاي', 'احوالنا', 'الوضع العام', 'المحل عامل ازاي', 'ملخص عام', 'نظره عامه'], strong: ['الشغل عامل ازاي', 'وضعنا', 'تقييم'], example: 'الشغل عامل إزاي النهارده؟' },
    { intent: 'comparison', keywords: ['مقارنه', 'مقابل', 'فرق', 'الشهر اللي فات', 'الاسبوع اللي فات', 'قارن', 'احسن ولا اوحش', 'زادت ولا قلت', 'الفرق بين'], strong: ['مقارنه', 'قارن', 'مقابل'], example: 'الأسبوع ده مقارنة بالأسبوع اللي فات؟' },

    // 🆘 مساعدة
    { intent: 'help', keywords: ['ساعدني', 'اللي تقدر', 'ازاي استخدم', 'help', 'مساعده', 'تعرف تعمل ايه', 'ايه امكانياتك', 'انت بتعمل ايه'], strong: ['ساعدني', 'مساعده'], example: 'ساعدني' },
    { intent: 'greeting', keywords: ['اهلا', 'مرحبا', 'هاي', 'السلام عليكم', 'صباح', 'مساء', 'ازيك', 'عامل ايه', 'هلا'], strong: ['اهلا', 'السلام عليكم', 'ازيك'], example: 'أهلاً' },

    // 🧭 تنقّل
    { intent: 'navigate', keywords: ['افتح', 'ودينى', 'روح', 'اذهب', 'افتحلى', 'وريني صفحه', 'انقل', 'خدني', 'افتح صفحه'], strong: ['افتح', 'ودينى', 'افتحلى', 'خدني'], example: 'افتح صفحة المبيعات', isNav: true },

    // 📋 بيانات حيّة
    { intent: 'listCustomers', keywords: ['اسماء العملاء', 'كل العملاء', 'قائمه العملاء', 'العملاء عندي', 'مين العملاء', 'اعرض العملاء'], strong: ['اسماء العملاء', 'قائمه العملاء', 'اعرض العملاء'], example: 'اعرض أسماء العملاء' },
    { intent: 'listSuppliers', keywords: ['اسماء الموردين', 'كل الموردين', 'قائمه الموردين', 'مين الموردين', 'اعرض الموردين'], strong: ['اسماء الموردين', 'قائمه الموردين', 'اعرض الموردين'], example: 'اعرض الموردين' },
    { intent: 'listCategories', keywords: ['الفئات', 'فئات العملاء', 'انواع العملاء', 'التصنيفات', 'اعرض الفئات'], strong: ['الفئات', 'فئات العملاء', 'التصنيفات'], example: 'إيه فئات العملاء؟' },
    { intent: 'listProducts', keywords: ['اسماء المنتجات', 'كل المنتجات', 'قائمه المنتجات', 'الاصناف عندي', 'اعرض المنتجات', 'اعرض الاصناف'], strong: ['اسماء المنتجات', 'قائمه المنتجات', 'اعرض الاصناف'], example: 'اعرض كل المنتجات' }
  ],

  /* ============================================================
     🔤 Normalization — توحيد النص العربي
     ============================================================ */
  _normalize: (text) => {
    let t = String(text || '').toLowerCase().trim();
    t = t.replace(/[\u064B-\u065F\u0670]/g, '');  // التشكيل
    t = t.replace(/\u0640/g, '');                  // التطويل
    t = t.replace(/[أإآ]/g, 'ا');                  // الألف
    t = t.replace(/ة/g, 'ه');                      // التاء المربوطة
    t = t.replace(/ى/g, 'ي');                      // الألف المقصورة
    t = t.replace(/ؤ/g, 'و');
    t = t.replace(/ئ/g, 'ي');
    // شيل التكرار (للحروف العربية فقط، مش الأرقام عشان مايبوظش المبالغ)
    t = t.replace(/([\u0600-\u06FF])\1{2,}/g, '$1');
    t = t.replace(/[؟?.،,!:;]/g, ' ');             // الترقيم
    t = t.replace(/\s+/g, ' ').trim();
    return t;
  },

  /* ============================================================
     📏 Levenshtein Distance — للـ Fuzzy Matching
     ============================================================ */
  _levenshtein: (a, b) => {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    const matrix = [];
    for (let i = 0; i <= b.length; i++) matrix[i] = [i];
    for (let j = 0; j <= a.length; j++) matrix[0][j] = j;
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(matrix[i - 1][j - 1] + 1, matrix[i][j - 1] + 1, matrix[i - 1][j] + 1);
        }
      }
    }
    return matrix[b.length][a.length];
  },

  /* ============================================================
     🔍 Fuzzy Contains — هل النص فيه الكلمة (مع تسامح أخطاء)
     ============================================================ */
  _fuzzyContains: (haystack, needle) => {
    if (haystack.includes(needle)) return true;
    if (needle.length <= 3) return false;
    const words = haystack.split(' ');
    const needleWords = needle.split(' ');
    if (needleWords.length === 1) {
      const maxDist = needle.length <= 5 ? 1 : 2;
      return words.some(w => AIBrain._levenshtein(w, needle) <= maxDist);
    }
    return needleWords.every(nw => {
      if (nw.length <= 3) return haystack.includes(nw);
      const maxDist = nw.length <= 5 ? 1 : 2;
      return words.some(w => AIBrain._levenshtein(w, nw) <= maxDist);
    });
  },

  /* ============================================================
     🧠 Intent Recognition — فهم القصد (weighted + fuzzy + 3 احتمالات)
     ============================================================ */
  parseIntent: (question) => {
    const q = AIBrain._normalize(question);

    const scores = AIBrain._patterns.map(p => {
      let score = 0;
      const matched = [];
      const strongSet = new Set((p.strong || []).map(s => AIBrain._normalize(s)));
      p.keywords.forEach(kw => {
        const nkw = AIBrain._normalize(kw);
        if (AIBrain._fuzzyContains(q, nkw)) {
          score += strongSet.has(nkw) ? 3 : 1;
          matched.push(kw);
        }
      });
      return { intent: p.intent, score, matches: matched, example: p.example, needsName: p.needsName };
    }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);

    if (scores.length === 0) {
      return { intent: 'unknown', confidence: 0, alternatives: [] };
    }

    const top = scores[0];
    const second = scores[1];
    const clearWinner = !second || (top.score - second.score) >= 2 || top.score >= 3;

    return {
      intent: top.intent,
      confidence: top.score,
      matches: top.matches,
      needsName: top.needsName,
      clearWinner,
      alternatives: scores.slice(0, 3).map(s => ({ intent: s.intent, score: s.score, example: s.example }))
    };
  },

  /* ============================================================
     🔍 Entity Extraction — تواريخ، فئات، أرقام
     ============================================================ */
  extractEntities: (question) => {
    const q = AIBrain._normalize(question);
    const entities = { timeframe: null, category: null, _rawQuestion: question };

    // الإطار الزمني (بعد normalize: النهارده، امبارح، الخ)
    if (q.includes('النهارده') || q.includes('اليوم') || q.includes('دلوقتي')) entities.timeframe = 'today';
    else if (q.includes('امس') || q.includes('امبارح')) entities.timeframe = 'yesterday';
    else if (q.includes('الاسبوع ده') || q.includes('الاسبوع الحالي') || q.includes('الاسبوع')) entities.timeframe = 'thisWeek';
    else if (q.includes('الاسبوع اللي فat') || q.includes('الاسبوع اللي فات') || q.includes('الاسبوع الماضي')) entities.timeframe = 'lastWeek';
    else if (q.includes('الشهر ده') || q.includes('الشهر الحالي') || q.includes('هذا الشهر') || q.includes('الشهر')) entities.timeframe = 'thisMonth';
    else if (q.includes('الشهر اللي فات') || q.includes('الشهر الماضي')) entities.timeframe = 'lastMonth';
    else if (q.includes('السنه دي') || q.includes('هذا العام') || q.includes('السنه')) entities.timeframe = 'thisYear';
    else if (q.includes('اخر 7') || q.includes('اخر سبعه')) entities.timeframe = 'last7';
    else if (q.includes('اخر 30') || q.includes('اخر شهر')) entities.timeframe = 'last30';

    // ترتيب أهم: "اللي فات" يغلب على "ده"
    if (q.includes('اللي فات') || q.includes('الماضي') || q.includes('اللي عدا')) {
      if (q.includes('اسبوع')) entities.timeframe = 'lastWeek';
      else if (q.includes('شهر')) entities.timeframe = 'lastMonth';
    }

    const S = Core.get();

    // الفئة
    if (S.settings && S.settings.categories) {
      S.settings.categories.forEach(cat => {
        if (q.includes(AIBrain._normalize(cat))) entities.category = cat;
      });
    }

    // 👤 اسم العميل/المورد (fuzzy matching على الأسماء)
    if (S.customers && S.customers.length) {
      const allNames = S.customers
        .map(c => c.name)
        .filter(n => n && n.length >= 2)
        .sort((a, b) => b.length - a.length);

      // أولاً: تطابق مباشر بعد normalize
      for (const name of allNames) {
        if (q.includes(AIBrain._normalize(name))) {
          entities.customerName = name;
          break;
        }
      }

      // ثانياً: لو مفيش تطابق مباشر، جرّب fuzzy على كل كلمة في السؤال
      if (!entities.customerName) {
        const qWords = q.split(' ').filter(w => w.length >= 3);
        for (const name of allNames) {
          const nName = AIBrain._normalize(name);
          const nameWords = nName.split(' ');
          // لو أي كلمة من الاسم قريبة من أي كلمة في السؤال
          const matched = nameWords.some(nw =>
            nw.length >= 3 && qWords.some(qw => AIBrain._levenshtein(qw, nw) <= 1)
          );
          if (matched) {
            entities.customerName = name;
            break;
          }
        }
      }
    }

    return entities;
  },

  /* ============================================================
     📅 Helper: حساب نطاق التاريخ
     ============================================================ */
  _getDateRange: (timeframe) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    let from, to, label;

    switch (timeframe) {
      case 'today':
        from = today;
        to = new Date(today.getTime() + 24 * 60 * 60 * 1000 - 1);
        label = 'النهارده';
        break;
      case 'yesterday':
        from = new Date(today.getTime() - 24 * 60 * 60 * 1000);
        to = today;
        label = 'أمس';
        break;
      case 'thisWeek':
        const dayOfWeek = today.getDay();
        from = new Date(today.getTime() - dayOfWeek * 24 * 60 * 60 * 1000);
        to = now;
        label = 'الأسبوع ده';
        break;
      case 'lastWeek':
        const lastWeekStart = today.getDay() + 7;
        from = new Date(today.getTime() - lastWeekStart * 24 * 60 * 60 * 1000);
        to = new Date(today.getTime() - today.getDay() * 24 * 60 * 60 * 1000);
        label = 'الأسبوع اللي فات';
        break;
      case 'thisMonth':
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = now;
        label = 'الشهر ده';
        break;
      case 'lastMonth':
        from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        label = 'الشهر اللي فات';
        break;
      case 'thisYear':
        from = new Date(now.getFullYear(), 0, 1);
        to = now;
        label = 'السنة دي';
        break;
      case 'last7':
        from = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
        to = now;
        label = 'آخر 7 أيام';
        break;
      case 'last30':
        from = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
        to = now;
        label = 'آخر 30 يوم';
        break;
      default:
        from = new Date(0);
        to = now;
        label = 'كل الفترة';
    }
    return { from, to, label };
  },

  /* ============================================================
     ⚡ Query Engine — تنفيذ التحليل
     ============================================================ */
  /* ============================================================
     🔐 خريطة الصلاحيات — كل intent محتاج أنهي صلاحية
     ============================================================
     لو الـ intent مش في الخريطة = متاح للكل (مفيش قيد)
     ============================================================ */
  _intentPermissions: {
    salesTotal: 'viewSalesTotal',
    topCustomers: 'viewReports',
    topProducts: 'viewReports',
    leastProducts: 'viewReports',
    productsSold: 'viewReports',
    invoiceAverage: 'viewReports',
    customerDebts: 'collectDebt',
    biggestDebtor: 'collectDebt',
    inactiveCustomers: 'viewReports',
    suppliersOwed: 'manageSuppliers',
    biggestSupplier: 'manageSuppliers',
    inventoryValue: 'manageInventory',
    inventoryCount: 'manageInventory',
    lowStock: 'manageInventory',
    expensesTotal: 'manageExpenses',
    expensesByBucket: 'manageExpenses',
    profitAnalysis: 'showProfits',
    businessHealth: 'showProfits',
    comparison: 'viewReports',
    customerReport: 'viewReports'
  },

  // 🔐 صلاحيات الأوامر التنفيذية
  _actionPermissions: {
    payToSupplier: 'manageSuppliers',
    collectFromCustomer: 'collectDebt',
    payToCustomer: 'collectDebt',
    setBalance: 'manageCustomers',
    addExpense: 'manageExpenses',
    addCustomer: 'addClient',
    addSupplier: 'manageSuppliers',
    payDeposit: 'manageSuppliers'
  },

  // 🗺️ خريطة التنقّل — اسم الصفحة بالعربي → page id + الصلاحية
  _pageMap: {
    'لوحة التحكم': { page: 'dashboard', perm: null, label: 'لوحة التحكم' },
    'الرئيسية': { page: 'dashboard', perm: null, label: 'لوحة التحكم' },
    'المبيعات': { page: 'sales', perm: 'sell', label: 'المبيعات' },
    'البيع': { page: 'sales', perm: 'sell', label: 'المبيعات' },
    'الكاشير': { page: 'sales', perm: 'sell', label: 'المبيعات' },
    'العملاء': { page: 'crm', perm: 'manageCustomers', label: 'العملاء' },
    'الزباين': { page: 'crm', perm: 'manageCustomers', label: 'العملاء' },
    'الموردين': { page: 'suppliers', perm: 'manageSuppliers', label: 'الموردين' },
    'المخزون': { page: 'inventory', perm: 'manageInventory', label: 'المخزون' },
    'المخزن': { page: 'inventory', perm: 'manageInventory', label: 'المخزون' },
    'الأصناف': { page: 'inventory', perm: 'manageInventory', label: 'المخزون' },
    'المصروفات': { page: 'expenses', perm: 'manageExpenses', label: 'المصروفات' },
    'المصاريف': { page: 'expenses', perm: 'manageExpenses', label: 'المصروفات' },
    'الخزنة': { page: 'expenses', perm: 'manageExpenses', label: 'الخزنة والمصروفات' },
    'التقارير': { page: 'reports', perm: 'viewReports', label: 'التقارير' },
    'الإعدادات': { page: 'settings', perm: null, label: 'الإعدادات' },
    'السجل': { page: 'audit', perm: null, label: 'سجل المراجعة' },
    'المراجعة': { page: 'audit', perm: null, label: 'سجل المراجعة' }
  },

  // 🔐 التحقق من الصلاحية (يرجع true لو مسموح)
  _checkPerm: (perm) => {
    if (!perm) return true;
    if (typeof Auth === 'undefined' || !Auth.hasPerm) return true;
    return Auth.hasPerm(perm);
  },

  // 🚫 رد "معندكش صلاحية"
  _denyResult: (whatFor) => ({
    type: 'message',
    title: '🔒 معندكش صلاحية',
    narrative: `معلش، الصلاحية المطلوبة لـ"${whatFor}" مش متاحة لحسابك الحالي. لو محتاجها، كلّم المدير عشان يفعّلها من الإعدادات → الصلاحيات.`
  }),

  executeQuery: (intent, entities) => {
    const S = Core.get();

    // 🔐 تحقق من الصلاحية قبل أي تحليل
    const reqPerm = AIBrain._intentPermissions[intent];
    if (reqPerm && !AIBrain._checkPerm(reqPerm)) {
      return AIBrain._denyResult(AIBrain._intentLabels[intent] || 'العملية دي');
    }

    const range = AIBrain._getDateRange(entities.timeframe);
    const inRange = (dateStr) => {
      const d = new Date(dateStr);
      return d >= range.from && d <= range.to;
    };

    switch (intent) {
      case 'salesTotal': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const total = invs.reduce((s, inv) => s + (inv.total || 0), 0);
        const paid = invs.reduce((s, inv) => s + (inv.paid || 0), 0);
        return {
          type: 'metric',
          title: `📊 المبيعات ${range.label}`,
          mainValue: total,
          mainLabel: 'إجمالي المبيعات',
          cards: [
            { label: 'عدد الفواتير', value: invs.length, color: 'blue' },
            { label: 'المدفوع', value: paid, color: 'green', isMoney: true },
            { label: 'المتبقي', value: total - paid, color: 'red', isMoney: true }
          ],
          narrative: invs.length === 0
            ? `لسه مفيش مبيعات ${range.label}.`
            : `بعنا ${invs.length} فاتورة بإجمالي ${UI.cur(total)}، حصّلنا منها ${UI.cur(paid)}.`
        };
      }

      case 'topCustomers': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const custMap = {};
        invs.forEach(inv => {
          if (!inv.customerId) return;
          const cust = S.customers.find(c => c.id === inv.customerId);
          const name = cust ? cust.name : (inv.customerName || 'عميل نقدي');
          if (!custMap[inv.customerId]) custMap[inv.customerId] = { name, total: 0, count: 0, phone: cust && cust.phone };
          custMap[inv.customerId].total += inv.total || 0;
          custMap[inv.customerId].count += 1;
        });
        const top = Object.values(custMap).sort((a, b) => b.total - a.total).slice(0, 10);
        return {
          type: 'table',
          title: `🏆 أحسن عملاء ${range.label}`,
          headers: ['#', 'العميل', 'عدد الفواتير', 'إجمالي الشراء'],
          rows: top.map((c, i) => [i + 1, c.name, c.count, UI.cur(c.total)]),
          narrative: top.length === 0
            ? `لسه مفيش عملاء اشتروا ${range.label}.`
            : `أحسن عميل عندنا "${top[0].name}" اشترى بـ ${UI.cur(top[0].total)} في ${top[0].count} فاتورة. عرضنا أعلى 10 عملاء.`
        };
      }

      case 'topProducts': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const prodMap = {};
        invs.forEach(inv => {
          (inv.items || []).forEach(it => {
            if (!prodMap[it.name]) prodMap[it.name] = { name: it.name, qty: 0, total: 0, invoices: 0 };
            prodMap[it.name].qty += it.qty || 0;
            prodMap[it.name].total += (it.qty || 0) * (it.sellPrice || it.price || 0);
            prodMap[it.name].invoices += 1;
          });
        });
        const top = Object.values(prodMap).sort((a, b) => b.qty - a.qty).slice(0, 10);
        return {
          type: 'table',
          title: `🏆 المنتجات الأكثر مبيعاً ${range.label}`,
          headers: ['#', 'المنتج', 'الكمية المباعة', 'الإجمالي', 'عدد الفواتير'],
          rows: top.map((p, i) => [i + 1, p.name, p.qty, UI.cur(p.total), p.invoices]),
          narrative: top.length === 0
            ? `مفيش منتجات اتباعت ${range.label}.`
            : `أكثر منتج مبيعاً "${top[0].name}" بـ ${top[0].qty} قطعة وحقق ${UI.cur(top[0].total)}.`
        };
      }

      case 'leastProducts': {
        const items = S.inventory.filter(i => (i.qty || 0) > 0);
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const soldQty = {};
        invs.forEach(inv => (inv.items || []).forEach(it => {
          soldQty[it.name] = (soldQty[it.name] || 0) + (it.qty || 0);
        }));
        const ranking = items.map(i => ({ name: i.name, sold: soldQty[i.name] || 0, stock: i.qty }))
          .sort((a, b) => a.sold - b.sold).slice(0, 10);
        return {
          type: 'table',
          title: `📉 المنتجات الأقل مبيعاً ${range.label}`,
          headers: ['#', 'المنتج', 'كمية مباعة', 'المخزون الحالي'],
          rows: ranking.map((p, i) => [i + 1, p.name, p.sold, p.stock]),
          narrative: `دي المنتجات اللي محتاجة تركيز في التسويق أو إعادة تسعير.`
        };
      }

      case 'productsSold': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const prodMap = {};
        invs.forEach(inv => (inv.items || []).forEach(it => {
          if (!prodMap[it.name]) prodMap[it.name] = { name: it.name, qty: 0, total: 0 };
          prodMap[it.name].qty += it.qty || 0;
          prodMap[it.name].total += (it.qty || 0) * (it.sellPrice || it.price || 0);
        }));
        const all = Object.values(prodMap).sort((a, b) => b.total - a.total);
        return {
          type: 'table',
          title: `📦 كل المنتجات المباعة ${range.label}`,
          headers: ['#', 'المنتج', 'الكمية', 'الإجمالي'],
          rows: all.map((p, i) => [i + 1, p.name, p.qty, UI.cur(p.total)]),
          narrative: `إجمالاً اتباع ${all.length} منتج مختلف ${range.label}.`
        };
      }

      case 'invoiceAverage': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const total = invs.reduce((s, inv) => s + (inv.total || 0), 0);
        const avg = invs.length > 0 ? total / invs.length : 0;
        return {
          type: 'metric',
          title: `💰 متوسط الفاتورة ${range.label}`,
          mainValue: avg,
          mainLabel: 'متوسط الفاتورة الواحدة',
          cards: [
            { label: 'عدد الفواتير', value: invs.length, color: 'blue' },
            { label: 'الإجمالي', value: total, color: 'green', isMoney: true }
          ],
          narrative: `متوسط الفاتورة الواحدة عندك ${UI.cur(avg)}.`
        };
      }

      case 'customersCount': {
        const total = S.customers.length;
        const withDebt = AIBrain._debtors().length;   // V19.9 (P1-9): من الدفتر
        const suppliers = S.customers.filter(c => c.type === 'الموردين').length;
        const buyers = total - suppliers;
        return {
          type: 'metric',
          title: '👥 قاعدة العملاء',
          mainValue: total,
          mainLabel: 'إجمالي العملاء والموردين',
          cards: [
            { label: 'عملاء (مش موردين)', value: buyers, color: 'blue' },
            { label: 'موردين', value: suppliers, color: 'gold' },
            { label: 'عليهم ديون', value: withDebt, color: 'red' }
          ],
          narrative: `عندك إجمالاً ${total} اتصال (${buyers} عميل + ${suppliers} مورد). منهم ${withDebt} عليه ديون.`
        };
      }

      case 'customerDebts': {
        const withDebt = AIBrain._debtors();   // V19.9 (P1-9): Balances.of بدل c.debt القديم
        const total = withDebt.reduce((s, c) => s + c.debt, 0);
        return {
          type: 'table',
          title: '💰 ديون العملاء',
          summary: { 'إجمالي الديون': UI.cur(total), 'عدد المدينين': withDebt.length },
          headers: ['#', 'العميل', 'الهاتف', 'الدين'],
          rows: withDebt.slice(0, 20).map((c, i) => [i + 1, c.name, c.phone || '-', UI.cur(c.debt)]),
          narrative: withDebt.length === 0
            ? `مفيش عملاء عليهم ديون. كله مسوّى ✅`
            : `إجمالي الديون عند العملاء ${UI.cur(total)} موزعة على ${withDebt.length} عميل. أكبر مدين "${withDebt[0].name}" بـ ${UI.cur(withDebt[0].debt)}.`
        };
      }

      case 'biggestDebtor': {
        const withDebt = AIBrain._debtors();
        if (withDebt.length === 0) {
          return { type: 'message', title: '✅ مفيش مدينين', narrative: 'مفيش عملاء عليهم ديون حالياً.' };
        }
        const top = withDebt[0];
        return {
          type: 'metric',
          title: '🔴 أكبر مدين',
          mainValue: top.debt,
          mainLabel: top.name,
          cards: [
            { label: 'الهاتف', value: top.phone || '-', color: 'blue' },
            { label: 'الفئة', value: top.type, color: 'gold' }
          ],
          narrative: `أكبر مدين عندك "${top.name}" عليه ${UI.cur(top.debt)}. ${top.phone ? 'تواصل معاه على ' + top.phone : 'مفيش رقم هاتف مسجل.'}`
        };
      }

      case 'inactiveCustomers': {
        const cutoff = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000); // 60 يوم
        const lastInvoice = {};
        S.invoices.forEach(inv => {
          if (!inv.customerId) return;
          const d = new Date(inv.date);
          if (!lastInvoice[inv.customerId] || d > lastInvoice[inv.customerId]) {
            lastInvoice[inv.customerId] = d;
          }
        });
        const inactive = S.customers
          .filter(c => c.type !== 'الموردين')
          .filter(c => !lastInvoice[c.id] || lastInvoice[c.id] < cutoff)
          .map(c => ({ ...c, lastDate: lastInvoice[c.id] }))
          .sort((a, b) => (b.lastDate || 0) - (a.lastDate || 0))
          .slice(0, 20);
        return {
          type: 'table',
          title: '😴 عملاء مش مشترين من 60 يوم',
          headers: ['#', 'العميل', 'الهاتف', 'آخر شراء'],
          rows: inactive.map((c, i) => [i + 1, c.name, c.phone || '-', c.lastDate ? UI.dateTime(c.lastDate) : 'مفيش']),
          narrative: inactive.length === 0
            ? `كل عملائك مشترين خلال آخر شهرين 🎉`
            : `${inactive.length} عميل مش مشتري من فترة. ممكن تتواصل معاهم بعرض خاص.`
        };
      }

      case 'suppliersOwed': {
        const owed = S.customers
          .map(c => ({ ...c, _bal: typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(c.id) : (c.supplierDebt || 0) }))
          .filter(c => c._bal > 0)
          .sort((a, b) => b._bal - a._bal);
        const total = owed.reduce((s, c) => s + c._bal, 0);
        return {
          type: 'table',
          title: '🚚 مستحقات الموردين',
          summary: { 'إجمالي المستحقات': UI.cur(total), 'عدد الموردين': owed.length },
          headers: ['#', 'المورد', 'الهاتف', 'له مستحقات'],
          rows: owed.slice(0, 20).map((c, i) => [i + 1, c.name, c.phone || '-', UI.cur(c._bal)]),
          narrative: owed.length === 0
            ? `مفيش مستحقات لأي مورد ✅`
            : `إجمالي مستحقات الموردين ${UI.cur(total)} لـ ${owed.length} مورد. أكبر مستحق لـ "${owed[0].name}" بـ ${UI.cur(owed[0]._bal)}.`
        };
      }

      case 'biggestSupplier': {
        const supplies = S.supplies || [];
        const supMap = {};
        supplies.forEach(p => {
          if (!supMap[p.supplierId]) supMap[p.supplierId] = { id: p.supplierId, name: p.supplierName, total: 0, count: 0 };
          supMap[p.supplierId].total += p.total || 0;
          supMap[p.supplierId].count += 1;
        });
        const top = Object.values(supMap).sort((a, b) => b.total - a.total).slice(0, 5);
        return {
          type: 'table',
          title: '🏆 أكبر الموردين',
          headers: ['#', 'المورد', 'عدد التوريدات', 'إجمالي التوريدات'],
          rows: top.map((s, i) => [i + 1, s.name, s.count, UI.cur(s.total)]),
          narrative: top.length === 0
            ? `لسه مفيش توريدات مسجلة.`
            : `أكبر مورد "${top[0].name}" وردلنا بـ ${UI.cur(top[0].total)} في ${top[0].count} توريد.`
        };
      }

      case 'inventoryValue': {
        const items = S.inventory.filter(i => (i.qty || 0) > 0);
        const totalCost = items.reduce((s, i) => s + (i.qty || 0) * (i.buyPrice || 0), 0);
        const totalSell = items.reduce((s, i) => s + (i.qty || 0) * (i.sellPrice || 0), 0);
        const profit = totalSell - totalCost;
        return {
          type: 'metric',
          title: '💎 قيمة المخزون',
          mainValue: totalCost,
          mainLabel: 'بسعر الشراء',
          cards: [
            { label: 'عدد الأصناف', value: items.length, color: 'blue' },
            { label: 'قيمة بسعر البيع', value: totalSell, color: 'green', isMoney: true },
            { label: 'الربح المتوقع', value: profit, color: 'gold', isMoney: true }
          ],
          narrative: `قيمة مخزونك ${UI.cur(totalCost)} بسعر الشراء، يمكن بيعه بـ ${UI.cur(totalSell)} = ربح متوقع ${UI.cur(profit)}.`
        };
      }

      case 'inventoryCount': {
        const total = S.inventory.length;
        const inStock = S.inventory.filter(i => (i.qty || 0) > 0).length;
        const outOfStock = total - inStock;
        return {
          type: 'metric',
          title: '📦 إحصائيات المخزن',
          mainValue: total,
          mainLabel: 'إجمالي الأصناف المسجلة',
          cards: [
            { label: 'متوفر بالمخزن', value: inStock, color: 'green' },
            { label: 'منتهي', value: outOfStock, color: 'red' }
          ],
          narrative: `عندك ${total} صنف مسجل، منهم ${inStock} موجود حالياً و ${outOfStock} منتهي.`
        };
      }

      case 'lowStock': {
        const low = Units.lowStock().filter(i => (i.qty || 0) > 0)   // ☁️ V20: قاعدة «قرب يخلص» الموحّدة (حد الصنف)
          .sort((a, b) => a.qty - b.qty);
        return {
          type: 'table',
          title: '⚠️ منتجات شارفت على النفاد',
          headers: ['#', 'المنتج', 'الكمية المتبقية', 'سعر الشراء', 'يحتاج توريد'],
          rows: low.map((i, idx) => [idx + 1, i.name, i.qty, UI.cur(i.buyPrice || 0), i.qty === 0 ? '🚨 نفد' : '⚠️ قليل']),
          narrative: low.length === 0
            ? `كل المنتجات مخزونها كويس ✅`
            : `${low.length} منتج محتاج توريد عاجل. أقلهم "${low[0].name}" متبقي ${low[0].qty} قطعة.`
        };
      }

      case 'expensesTotal': {
        const exps = S.expenses.filter(e => e.kind !== 'stock' && (!entities.timeframe || inRange(e.date)));
        const total = exps.reduce((s, e) => s + (e.amount || 0), 0);
        const buckets = {};
        exps.forEach(e => {
          buckets[e.bucket] = (buckets[e.bucket] || 0) + (e.amount || 0);
        });
        const topBucket = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0];
        return {
          type: 'metric',
          title: `💸 المصروفات ${range.label}`,
          mainValue: total,
          mainLabel: 'إجمالي المصروفات',
          cards: [
            { label: 'عدد العمليات', value: exps.length, color: 'blue' },
            { label: 'متوسط', value: exps.length > 0 ? total / exps.length : 0, color: 'gold', isMoney: true }
          ],
          narrative: total === 0
            ? `مفيش مصروفات ${range.label}.`
            : `صرفت ${UI.cur(total)} ${range.label} على ${exps.length} عملية. أكبر بند: ${topBucket ? topBucket[0] + ' بـ ' + UI.cur(topBucket[1]) : 'مفيش'}.`
        };
      }

      case 'expensesByBucket': {
        const exps = S.expenses.filter(e => e.kind !== 'stock' && (!entities.timeframe || inRange(e.date)));
        const buckets = {};
        exps.forEach(e => {
          buckets[e.bucket] = (buckets[e.bucket] || 0) + (e.amount || 0);
        });
        const sorted = Object.entries(buckets).sort((a, b) => b[1] - a[1]);
        const total = exps.reduce((s, e) => s + (e.amount || 0), 0);
        return {
          type: 'table',
          title: `💸 توزيع المصروفات ${range.label}`,
          summary: { 'الإجمالي': UI.cur(total) },
          headers: ['#', 'البند', 'القيمة', 'النسبة'],
          rows: sorted.map(([bucket, amount], i) => [
            i + 1,
            bucket,
            UI.cur(amount),
            ((amount / total) * 100).toFixed(1) + '%'
          ]),
          narrative: sorted.length === 0
            ? `مفيش مصروفات ${range.label}.`
            : `أكبر بند مصروف "${sorted[0][0]}" بـ ${UI.cur(sorted[0][1])} (${((sorted[0][1] / total) * 100).toFixed(0)}% من إجمالي المصروفات).`
        };
      }

      case 'safeBalance': {
        const safe = S.safeBalance || 0;
        return {
          type: 'metric',
          title: '💰 رصيد الخزنة',
          mainValue: safe,
          mainLabel: 'الكاش الحالي',
          cards: [],
          narrative: `حالياً في الخزنة ${UI.cur(safe)}.`
        };
      }

      case 'profitAnalysis': {
        // 🧮 V19.9 (P1-1): نفس دالة الربح بتاعة لوحة التحكم والتقارير وكارت صاحب المعرض
        const PL = ProfitLedger.summary(entities.timeframe ? inRange : null);
        const sales = PL.revenue, cogs = PL.cogs;
        const exps = PL.expenses;
        const grossProfit = PL.gross;
        const netProfit = PL.net;

        return {
          type: 'metric',
          title: `📈 تحليل الأرباح ${range.label}`,
          mainValue: netProfit,
          mainLabel: 'صافي الربح',
          cards: [
            { label: 'المبيعات', value: sales, color: 'blue', isMoney: true },
            { label: 'تكلفة البضاعة', value: cogs, color: 'red', isMoney: true },
            { label: 'الربح الإجمالي', value: grossProfit, color: 'gold', isMoney: true },
            { label: 'المصروفات', value: exps, color: 'red', isMoney: true },
            { label: 'مرتجعات وهالك', value: PL.returnsLoss + PL.wasteLoss, color: 'red', isMoney: true }
          ].concat(PL.otherIncome > 0.004 ? [{ label: 'إيراد تانى', value: PL.otherIncome, color: 'green', isMoney: true }] : []),
          narrative: netProfit > 0
            ? `الحمد لله، ربحان ${UI.cur(netProfit)} ${range.label}. هامش الربح ${sales > 0 ? ((netProfit / sales) * 100).toFixed(1) : 0}% من المبيعات.`
            : netProfit < 0
              ? `خسرت ${UI.cur(Math.abs(netProfit))} ${range.label}. لازم نراجع المصروفات أو نزود المبيعات.`
              : `معتدلين، مفيش ربح ولا خسارة ${range.label}.`
        };
      }

      case 'businessHealth': {
        const invs = S.invoices.filter(inv => !entities.timeframe || inRange(inv.date));
        const sales = invs.reduce((s, inv) => s + (inv.total || 0), 0);
        const debts = Balances.totals().custOnThem;
        const safe = S.safeBalance || 0;
        const lowStock = Units.lowStock().filter(i => (i.qty || 0) > 0).length;

        let health = 'كويس';
        let healthColor = 'green';
        let issues = [];
        if (debts > sales * 0.5) { issues.push('💰 الديون المستحقة عالية'); health = 'متوسط'; healthColor = 'gold'; }
        if (safe < 1000) { issues.push('💵 الخزنة قليلة'); health = 'محتاج انتباه'; healthColor = 'red'; }
        if (lowStock > 10) { issues.push('📦 منتجات كتيرة شارفت على النفاد'); health = 'متوسط'; healthColor = 'gold'; }
        if (invs.length === 0) { issues.push('📉 مفيش مبيعات في الفترة دي'); health = 'محتاج انتباه'; healthColor = 'red'; }

        return {
          type: 'metric',
          title: `📊 تقييم الشغل ${range.label}`,
          mainValue: health,
          mainLabel: 'الحالة العامة',
          cards: [
            { label: 'المبيعات', value: sales, color: 'blue', isMoney: true },
            { label: 'الديون', value: debts, color: 'red', isMoney: true },
            { label: 'الخزنة', value: safe, color: 'green', isMoney: true },
            { label: 'منتجات قليلة', value: lowStock, color: 'gold' }
          ],
          narrative: `الشغل عامل ${health}. ${issues.length > 0 ? 'نقاط محتاجة انتباه: ' + issues.join('، ') : 'كله تمام 🎉'}`
        };
      }

      case 'comparison': {
        // مقارنة الفترة الحالية باللي قبلها
        const current = AIBrain._getDateRange(entities.timeframe || 'thisMonth');
        let prevTimeframe = 'lastMonth';
        if (entities.timeframe === 'thisWeek') prevTimeframe = 'lastWeek';
        else if (entities.timeframe === 'today') prevTimeframe = 'yesterday';
        const prev = AIBrain._getDateRange(prevTimeframe);

        const inCurrent = (d) => { const x = new Date(d); return x >= current.from && x <= current.to; };
        const inPrev = (d) => { const x = new Date(d); return x >= prev.from && x <= prev.to; };

        const currentSales = S.invoices.filter(i => inCurrent(i.date)).reduce((s, i) => s + (i.total || 0), 0);
        const prevSales = S.invoices.filter(i => inPrev(i.date)).reduce((s, i) => s + (i.total || 0), 0);
        const change = prevSales > 0 ? ((currentSales - prevSales) / prevSales) * 100 : 0;
        const direction = change > 0 ? '📈 زيادة' : change < 0 ? '📉 انخفاض' : '➡️ ثابت';

        return {
          type: 'metric',
          title: `📊 ${current.label} مقابل ${prev.label}`,
          mainValue: Math.abs(change).toFixed(1) + '%',
          mainLabel: direction,
          cards: [
            { label: current.label, value: currentSales, color: 'blue', isMoney: true },
            { label: prev.label, value: prevSales, color: 'gold', isMoney: true },
            { label: 'الفرق', value: currentSales - prevSales, color: change > 0 ? 'green' : 'red', isMoney: true }
          ],
          narrative: change > 0
            ? `أحسنت! المبيعات زادت بـ ${change.toFixed(1)}% ${current.label} مقارنة بـ ${prev.label}.`
            : change < 0
              ? `المبيعات قلت بـ ${Math.abs(change).toFixed(1)}% ${current.label} مقارنة بـ ${prev.label}. محتاج نشوف الأسباب.`
              : `المبيعات ثابتة بين الفترتين.`
        };
      }

      case 'customerReport': {
        if (!entities.customerName) {
          return {
            type: 'unknown',
            title: '🤔 محتاج اسم العميل',
            narrative: 'محتاج اسم العميل أو المورد عشان أعملك تقرير شامل. مثال: "طلعلى تقرير عن أحمد"',
            examples: ['طلعلى تقرير عن ' + (S.customers[0] ? S.customers[0].name : 'محمد'), 'تقرير شامل عن ' + (S.customers[1] ? S.customers[1].name : 'سارة')]
          };
        }

        const c = S.customers.find(x => x.name === entities.customerName);
        if (!c) {
          return {
            type: 'message',
            title: '❌ مفيش عميل بالاسم ده',
            narrative: `معرفش حد اسمه "${entities.customerName}".`
          };
        }

        // 📊 جمع كل البيانات
        const invs = S.invoices.filter(inv => inv.customerId === c.id);
        const totalSales = invs.reduce((s, inv) => s + (inv.total || 0), 0);
        const totalPaid = invs.reduce((s, inv) => s + (inv.paid || 0), 0);
        const totalRemaining = totalSales - totalPaid;

        const supplies = (S.supplies || []).filter(p => p.supplierId === c.id);
        const totalSupplied = supplies.reduce((s, p) => s + (p.total || 0), 0);
        const totalSuppliedPaid = supplies.reduce((s, p) => s + (p.paid || 0), 0);

        const returns = (S.returns || []).filter(r => r.customerId === c.id);
        const totalReturned = returns.reduce((s, r) => s + (r.amount || 0), 0);

        const ledgerBal = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(c.id) : 0;
        const custDebt = c.debt || 0;

        // 🏆 أكثر منتج اشتراه (إن كان عميل)
        const prodFreq = {};
        invs.forEach(inv => (inv.items || []).forEach(it => {
          if (!prodFreq[it.name]) prodFreq[it.name] = { name: it.name, qty: 0, total: 0 };
          prodFreq[it.name].qty += it.qty || 0;
          prodFreq[it.name].total += (it.qty || 0) * (it.sellPrice || it.price || 0);
        }));
        const topProducts = Object.values(prodFreq).sort((a, b) => b.total - a.total).slice(0, 3);

        // 📅 آخر تعامل
        const lastInvoice = invs.length > 0 ? invs.sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;
        const lastSupply = supplies.length > 0 ? supplies.sort((a, b) => new Date(b.date) - new Date(a.date))[0] : null;

        // الحالة العامة
        const isSupplier = c.type === 'الموردين' || supplies.length > 0;
        const totalActivity = invs.length + supplies.length + returns.length;

        // الكروت
        const cards = [];
        if (invs.length > 0) {
          cards.push({ label: 'فواتير شراء منا', value: invs.length, color: 'blue' });
          cards.push({ label: 'إجمالي المبيعات', value: totalSales, color: 'blue', isMoney: true });
        }
        if (supplies.length > 0) {
          cards.push({ label: 'توريدات لنا', value: supplies.length, color: 'gold' });
          cards.push({ label: 'إجمالي التوريدات', value: totalSupplied, color: 'gold', isMoney: true });
        }
        if (returns.length > 0) {
          cards.push({ label: 'مرتجعات', value: returns.length, color: 'red' });
          cards.push({ label: 'قيمة المرتجعات', value: totalReturned, color: 'red', isMoney: true });
        }
        if (custDebt > 0) cards.push({ label: 'عليه ديون', value: custDebt, color: 'red', isMoney: true });
        if (ledgerBal !== 0) {
          cards.push({
            label: ledgerBal > 0 ? 'له مستحقات (عليّا)' : 'عليه دين توريدات',
            value: Math.abs(ledgerBal),
            color: ledgerBal > 0 ? 'red' : 'green',
            isMoney: true
          });
        }

        // السرد
        let narrative = `📋 تقرير شامل عن "${c.name}"\n\n`;
        narrative += `🏷️ الفئة: ${c.type} | 📞 الهاتف: ${c.phone || 'مفيش'}\n`;
        narrative += `🔄 إجمالي النشاط: ${totalActivity} عملية\n\n`;

        if (invs.length > 0) {
          narrative += `💰 كعميل: اشترى بـ ${UI.cur(totalSales)} في ${invs.length} فاتورة، دفع ${UI.cur(totalPaid)} والمتبقي ${UI.cur(totalRemaining)}.\n`;
          if (topProducts.length > 0) {
            narrative += `   أكثر منتج اشتراه: "${topProducts[0].name}" بـ ${topProducts[0].qty} قطعة.\n`;
          }
          if (lastInvoice) {
            const daysAgo = Math.floor((Date.now() - new Date(lastInvoice.date)) / (1000 * 60 * 60 * 24));
            narrative += `   آخر فاتورة: ${daysAgo === 0 ? 'النهارده' : daysAgo + ' يوم'} (${UI.cur(lastInvoice.total)}).\n`;
          }
        }

        if (supplies.length > 0) {
          narrative += `\n🚚 كمورد: ورّد لنا بـ ${UI.cur(totalSupplied)} في ${supplies.length} توريد، دفعنا له ${UI.cur(totalSuppliedPaid)}.\n`;
          if (lastSupply) {
            const daysAgo = Math.floor((Date.now() - new Date(lastSupply.date)) / (1000 * 60 * 60 * 24));
            narrative += `   آخر توريد: ${daysAgo === 0 ? 'النهارده' : daysAgo + ' يوم'} (${UI.cur(lastSupply.total)}).\n`;
          }
        }

        if (returns.length > 0) {
          narrative += `\n↩️ المرتجعات: ${returns.length} مرتجع بقيمة ${UI.cur(totalReturned)}.\n`;
        }

        // الخلاصة المالية
        const totalNet = ledgerBal - custDebt; // الرصيد الصافي الشامل
        narrative += `\n💼 الموقف المالي:\n`;
        if (custDebt > 0) narrative += `   • ${c.name} عليه ديون عميل: ${UI.cur(custDebt)}\n`;
        if (ledgerBal > 0) narrative += `   • أنا مدين له (من التوريدات): ${UI.cur(ledgerBal)}\n`;
        if (ledgerBal < 0) narrative += `   • ${c.name} عليه دين توريدات: ${UI.cur(Math.abs(ledgerBal))}\n`;

        if (totalNet > 0.01) narrative += `   📌 الصافي: عليّا له ${UI.cur(totalNet)}`;
        else if (totalNet < -0.01) narrative += `   📌 الصافي: ${c.name} عليه ليّا ${UI.cur(Math.abs(totalNet))}`;
        else narrative += `   📌 الصافي: متعادل ✅`;

        // جدول المنتجات الأكثر مبيعاً (لو عميل)
        const result = {
          type: 'metric',
          title: `📋 تقرير شامل: ${c.name}`,
          mainValue: totalActivity,
          mainLabel: 'إجمالي العمليات',
          cards: cards.slice(0, 8),
          narrative
        };

        return result;
      }

      case 'navigate': {
        // استخراج اسم الصفحة من السؤال
        const q = AIBrain._normalize(entities._rawQuestion || '');
        let matched = null;
        for (const [name, info] of Object.entries(AIBrain._pageMap)) {
          const nName = AIBrain._normalize(name);
          const nNameNoAl = nName.replace(/^ال/, '');
          if (q.includes(nName) || q.includes('لل' + nNameNoAl) || q.includes('ل' + nName)) { matched = info; break; }
        }
        if (!matched) {
          return {
            type: 'unknown',
            title: '🤔 أنهي صفحة؟',
            narrative: 'قولّي اسم الصفحة اللي عايز تفتحها. مثال: "افتح صفحة المبيعات"',
            examples: ['افتح المبيعات', 'ودّيني للموردين', 'افتح التقارير', 'روح للمخزون']
          };
        }
        if (matched.perm && !AIBrain._checkPerm(matched.perm)) {
          return AIBrain._denyResult('صفحة ' + matched.label);
        }
        return {
          type: 'actionRedirect',
          title: '🧭 فتح ' + matched.label,
          narrative: `تمام، هوديك لصفحة ${matched.label}.`,
          redirectPage: matched.page,
          redirectLabel: 'افتح ' + matched.label
        };
      }

      case 'listCustomers': {
        if (!AIBrain._checkPerm('manageCustomers')) return AIBrain._denyResult('قائمة العملaء');
        const custs = S.customers.filter(c => c.type !== 'الموردين');
        if (!custs.length) return { type: 'message', title: '👥 العملاء', narrative: 'مفيش عملاء مسجلين لسه.' };
        return {
          type: 'table',
          title: `👥 قائمة العملاء (${custs.length})`,
          headers: ['#', 'الاسم', 'الهاتف', 'الفئة', 'الرصيد'],
          rows: custs.slice(0, 100).map((c, i) => {
            const d = c.debt || 0;
            const bal = d > 0.01 ? '🔴 ' + UI.cur(d) : d < -0.01 ? '🟢 ' + UI.cur(Math.abs(d)) : '⚪ —';
            return [i + 1, c.name, c.phone || '-', c.type, bal];
          }),
          narrative: `عندك ${custs.length} عميل مسجل. ${custs.length > 100 ? 'عرضت أول 100.' : ''}`
        };
      }

      case 'listSuppliers': {
        if (!AIBrain._checkPerm('manageSuppliers')) return AIBrain._denyResult('قائمة الموردين');
        const sups = S.customers.filter(c => c.type === 'الموردين');
        if (!sups.length) return { type: 'message', title: '🚚 الموردين', narrative: 'مفيش موردين مسجلين لسه.' };
        return {
          type: 'table',
          title: `🚚 قائمة الموردين (${sups.length})`,
          headers: ['#', 'الاسم', 'الهاتف', 'المستحقات'],
          rows: sups.slice(0, 100).map((c, i) => {
            const led = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(c.id) : 0;
            const net = led - (c.debt || 0);
            const bal = net > 0.01 ? '🔴 له ' + UI.cur(net) : net < -0.01 ? '🟢 عليه ' + UI.cur(Math.abs(net)) : '⚪ —';
            return [i + 1, c.name, c.phone || '-', bal];
          }),
          narrative: `عندك ${sups.length} مورد مسجل.`
        };
      }

      case 'listCategories': {
        const cats = (S.settings && S.settings.categories) || [];
        if (!cats.length) return { type: 'message', title: '🏷️ الفئات', narrative: 'مفيش فئات معرّفة.' };
        const counts = {};
        S.customers.forEach(c => { counts[c.type] = (counts[c.type] || 0) + 1; });
        return {
          type: 'table',
          title: `🏷️ فئات العملاء (${cats.length})`,
          headers: ['#', 'الفئة', 'عدد العملاء'],
          rows: cats.map((cat, i) => [i + 1, cat, counts[cat] || 0]),
          narrative: `عندك ${cats.length} فئة. الفئات بتساعدك تنظّم عملائك (قطاعي، جملة، موردين...).`
        };
      }

      case 'listProducts': {
        if (!AIBrain._checkPerm('manageInventory')) return AIBrain._denyResult('قائمة المنتجات');
        const items = S.inventory || [];
        if (!items.length) return { type: 'message', title: '📦 المنتجات', narrative: 'مفيش منتجات مسجلة لسه.' };
        return {
          type: 'table',
          title: `📦 قائمة المنتجات (${items.length})`,
          headers: ['#', 'المنتج', 'المتاح', 'سعر الشراء', 'سعر البيع'],
          rows: items.slice(0, 100).map((it, i) => [i + 1, it.name, it.qty || 0, UI.cur(it.buyPrice || 0), UI.cur(it.sellPrice || 0)]),
          narrative: `عندك ${items.length} صنف مسجل. ${items.length > 100 ? 'عرضت أول 100.' : ''}`
        };
      }

      case 'help': {
        return {
          type: 'help',
          title: '🤖 إيه اللي أقدر أساعدك فيه؟',
          narrative: 'أنا مساعدك الذكي. تقدر تسألني عن أي حاجة في شغلك.',
          examples: AIBrain._patterns.filter(p => p.example).map(p => p.example).slice(0, 12)
        };
      }

      case 'greeting': {
        const now = new Date();
        const hour = now.getHours();
        let greeting;
        if (hour < 12) greeting = 'صباح الفل 🌅';
        else if (hour < 18) greeting = 'مساء الفل 🌞';
        else greeting = 'مساء الخير 🌙';
        return {
          type: 'message',
          title: greeting,
          narrative: `أنا EGYCODE Brain، مساعدك الذكي للأعمال. اسألني عن أي حاجة عن البيع، العملاء، المخزون أو الأرباح وهجاوبك في الحال 🤖`
        };
      }

      default:
        return {
          type: 'unknown',
          title: '🤔 مش فاهم السؤال ده بالظبط',
          narrative: `جرب تسألني بطريقة تانية، أو اختار من الأمثلة دي. أنا بفهم أسئلة عن: المبيعات، العملاء، المنتجات، الموردين، المخزون، المصروفات، الأرباح، وتقارير شاملة عن أي عميل بالاسم.`,
          examples: ['بعنا بكام النهارده؟', 'مين أحسن عملائنا؟', 'إيه المنتج الأكثر مبيعاً؟', 'قيمة المخزون كام؟', 'منتجات قربت تخلص؟', 'كسبنا كام الشهر ده؟']
        };
    }
  },

  /* ============================================================
     🏷️ أسماء مفهومة للـ intents (للعرض في الاحتمالات)
     ============================================================ */
  _intentLabels: {
    salesTotal: '📊 إجمالي المبيعات',
    customerReport: '📋 تقرير شامل عن عميل',
    topCustomers: '🏆 أحسن العملاء',
    topProducts: '🏆 المنتجات الأكثر مبيعاً',
    leastProducts: '📉 المنتجات الأقل مبيعاً',
    productsSold: '📦 المنتجات المباعة',
    invoiceAverage: '💰 متوسط الفاتورة',
    customersCount: '👥 عدد العملاء',
    customerDebts: '💰 ديون العملاء',
    biggestDebtor: '🔴 أكبر مدين',
    inactiveCustomers: '😴 العملاء الخاملين',
    suppliersOwed: '🚚 مستحقات الموردين',
    biggestSupplier: '🏆 أكبر مورد',
    inventoryValue: '💎 قيمة المخزون',
    inventoryCount: '📦 عدد الأصناف',
    lowStock: '⚠️ منتجات شارفت على النفاد',
    expensesTotal: '💸 إجمالي المصروفات',
    expensesByBucket: '💸 توزيع المصروفات',
    safeBalance: '💰 رصيد الخزنة',
    profitAnalysis: '📈 تحليل الأرباح',
    businessHealth: '📊 تقييم الشغل',
    comparison: '🆚 مقارنة الفترات',
    navigate: '🧭 فتح صفحة',
    listCustomers: '👥 قائمة العملاء',
    listSuppliers: '🚚 قائمة الموردين',
    listCategories: '🏷️ فئات العملاء',
    listProducts: '📦 قائمة المنتجات'
  },

  /* ============================================================
     🚀 ask() - الواجهة الرئيسية: سؤال → رد كامل
     ============================================================ */
  /* ============================================================
     ⚡ ACTION ENGINE — اكتشاف وتنفيذ الأوامر
     ============================================================
     الأوامر تمر بـ 3 مراحل آمنة:
       1. detectAction() → يكتشف نوع الأمر + يستخرج التفاصيل
       2. يعرض كارت تأكيد (المستخدم يضغط تأكيد)
       3. executeAction() → ينفذ فعلياً + يحدّث + Audit
     ============================================================ */

  _actionPatterns: [
    { action: 'payToSupplier', keywords: ['ادفع', 'ادفعله', 'اصرف', 'سدد للمورد', 'ادي المورد', 'اعطي المورد', 'هات فلوس المورد'], strong: ['ادفع', 'ادفعله', 'سدد للمورد'] },
    { action: 'collectFromCustomer', keywords: ['حصل', 'حصلت', 'استلمت', 'قبضت', 'خد من', 'حصل من', 'استلم من', 'اقبض'], strong: ['حصل', 'استلمت', 'قبضت', 'اقبض'] },
    { action: 'payToCustomer', keywords: ['ادفع للعميل', 'سدد للعميل', 'رجع للعميل', 'ادي العميل'], strong: ['سدد للعميل', 'رجع للعميل'] },
    { action: 'setBalance', keywords: ['سجل في حساب', 'حط في حساب', 'ضيف على حساب', 'سجل على', 'زود حساب', 'ضيف لحساب', 'سجل دين', 'ضيف دين', 'في حساب', 'على حساب', 'من المديونيه'], strong: ['في حساب', 'على حساب', 'سجل دين', 'من المديونيه'] },
    { action: 'addExpense', keywords: ['سجل مصروف', 'صرفت', 'اكتب مصروف', 'ضيف مصروف', 'مصروف بـ', 'صرفنا على'], strong: ['سجل مصروف', 'ضيف مصروف'] },
    { action: 'payDeposit', keywords: ['ادفع عربون', 'عربون', 'سجل عربون', 'عربون لـ', 'عربون مقابل'], strong: ['ادفع عربون', 'سجل عربون', 'عربون'] },
    { action: 'addCustomer', keywords: ['ضيف عميل', 'سجل عميل', 'اضف عميل', 'عميل جديد', 'افتح حساب لـ'], strong: ['ضيف عميل', 'سجل عميل', 'عميل جديد'] },
    { action: 'addSupplier', keywords: ['ضيف مورد', 'سجل مورد', 'اضف مورد', 'مورد جديد'], strong: ['ضيف مورد', 'سجل مورد', 'مورد جديد'] }
  ],

  // 🔢 استخراج المبلغ من النص (أرقام عربي/إنجليزي)
  _extractAmount: (text) => {
    let t = String(text || '');
    // حوّل الأرقام العربية للإنجليزية
    const ar = '٠١٢٣٤٥٦٧٨٩';
    t = t.replace(/[٠-٩]/g, d => ar.indexOf(d));
    // دوّر على أرقام (ممكن فيها فاصلة أو نقطة)
    const matches = t.match(/\d[\d,]*\.?\d*/g);
    if (!matches) return null;
    // خد أكبر رقم منطقي (الأرجح إنه المبلغ)
    const nums = matches.map(m => parseFloat(m.replace(/,/g, ''))).filter(n => !isNaN(n) && n > 0);
    if (!nums.length) return null;
    return Math.max(...nums);
  },

  /* ============================================================
     🔍 detectAction — اكتشاف الأمر
     ============================================================ */
  detectAction: (question) => {
    const q = AIBrain._normalize(question);
    const scores = AIBrain._actionPatterns.map(p => {
      let score = 0;
      const strongSet = new Set((p.strong || []).map(s => AIBrain._normalize(s)));
      p.keywords.forEach(kw => {
        const nkw = AIBrain._normalize(kw);
        if (q.includes(nkw)) score += strongSet.has(nkw) ? 3 : 1;
      });
      return { action: p.action, score };
    }).filter(s => s.score > 0).sort((a, b) => b.score - a.score);

    if (!scores.length) return null;
    return scores[0].action;
  },

  /* ============================================================
     📋 buildActionConfirm — يبني كارت التأكيد
     ============================================================ */
  buildActionConfirm: (action, question) => {
    const S = Core.get();
    const entities = AIBrain.extractEntities(question);
    const amount = AIBrain._extractAmount(question);
    const customerName = entities.customerName;

    // 🔐 تحقق من صلاحية الأمر
    const reqPerm = AIBrain._actionPermissions[action];
    if (reqPerm && !AIBrain._checkPerm(reqPerm)) {
      return AIBrain._denyResult('الأمر ده');
    }

    // الأوامر اللي محتاجة مبلغ + اسم
    const needsTarget = ['payToSupplier', 'collectFromCustomer', 'payToCustomer', 'setBalance'];

    if (needsTarget.includes(action)) {
      if (!customerName) {
        return {
          type: 'unknown',
          title: '🤔 محتاج اسم الشخص',
          narrative: `عشان أنفّذ الأمر ده، محتاج تقولّي اسم العميل أو المورد بوضوح. مثال: "ادفع 2000 لبدر"`,
          examples: ['ادفع 2000 لبدر', 'حصلت 500 من مصطفى', 'سجل 1000 في حساب أحمد']
        };
      }
      if (!amount) {
        return {
          type: 'unknown',
          title: '🤔 محتاج المبلغ',
          narrative: `قولّي المبلغ بالظبط عشان أنفّذ. مثال: "ادفع 2000 لـ ${customerName}"`,
          examples: [`ادفع 2000 لـ ${customerName}`, `حصلت 500 من ${customerName}`]
        };
      }

      const target = S.customers.find(c => c.name === customerName);
      if (!target) {
        return { type: 'message', title: '❌ مش لاقي الشخص', narrative: `معرفش حد اسمه "${customerName}".` };
      }

      // تفاصيل حسب نوع الأمر
      let actionLabel, details, currentInfo;
      const debt = target.debt || 0;
      const ledgerBal = typeof SuppliersLedger !== 'undefined' ? SuppliersLedger.calculateBalance(target.id) : 0;

      switch (action) {
        case 'payToSupplier':
          actionLabel = '💰 دفع لمورد';
          currentInfo = ledgerBal > 0 ? `المورد له عندك حالياً: ${UI.cur(ledgerBal)}` : 'مفيش مستحقات حالية';
          details = `هتدفع ${UI.cur(amount)} لـ "${target.name}"`;
          break;
        case 'collectFromCustomer':
          actionLabel = '💵 تحصيل من عميل';
          currentInfo = debt > 0 ? `العميل عليه حالياً: ${UI.cur(debt)}` : 'العميل مفيش عليه ديون';
          details = `هتحصّل ${UI.cur(amount)} من "${target.name}"`;
          break;
        case 'payToCustomer':
          actionLabel = '💸 تسديد لعميل';
          currentInfo = debt < 0 ? `العميل له عندك: ${UI.cur(Math.abs(debt))}` : 'العميل مالوش مستحقات';
          details = `هتسدد ${UI.cur(amount)} لـ "${target.name}"`;
          break;
        case 'setBalance':
          actionLabel = '📝 تسجيل دين في الحساب';
          currentInfo = `الرصيد الحالي: ${debt > 0 ? 'عليه ' + UI.cur(debt) : debt < 0 ? 'له ' + UI.cur(Math.abs(debt)) : 'صفر'}`;
          details = `هتسجّل ${UI.cur(amount)} كدين على "${target.name}"`;
          break;
      }

      return {
        type: 'actionConfirm',
        title: actionLabel,
        narrative: details,
        actionData: { action, targetId: target.id, targetName: target.name, amount },
        currentInfo,
        confirmLabel: '✅ تأكيد التنفيذ'
      };
    }

    // أوامر التسجيل (عميل/مورد جديد) — توجيه للصفحة
    if (action === 'addCustomer' || action === 'addSupplier') {
      const isSupplier = action === 'addSupplier';
      return {
        type: 'actionRedirect',
        title: isSupplier ? '➕ تسجيل مورد جديد' : '➕ تسجيل عميل جديد',
        narrative: `عشان تسجّل ${isSupplier ? 'مورد' : 'عميل'} جديد بكامل البيانات، هوديك لصفحة ${isSupplier ? 'الموردين' : 'العملاء'}.`,
        redirectPage: isSupplier ? 'suppliers' : 'crm',
        redirectLabel: `الذهاب لصفحة ${isSupplier ? 'الموردين' : 'العملاء'}`
      };
    }

    // تسجيل مصروف
    if (action === 'addExpense') {
      if (!amount) {
        return { type: 'unknown', title: '🤔 محتاج المبلغ', narrative: 'قولّي المصروف كام. مثال: "سجل مصروف 500 كهرباء"', examples: ['سجل مصروف 500 كهرباء', 'صرفت 200 على نقل'] };
      }
      return {
        type: 'actionConfirm',
        title: '💸 تسجيل مصروف',
        narrative: `هتسجّل مصروف بقيمة ${UI.cur(amount)}`,
        actionData: { action: 'addExpense', amount, note: question },
        currentInfo: `رصيد الخزنة الحالي: ${UI.cur(S.safeBalance || 0)}`,
        confirmLabel: '✅ تأكيد التسجيل'
      };
    }

    // 🪙 دفع عربون لمورد
    if (action === 'payDeposit') {
      if (!customerName) {
        return { type: 'unknown', title: '🤔 محتاج اسم المورد', narrative: 'قولّي العربون لمين. مثال: "ادفع عربون 1000 لبدر"', examples: ['ادفع عربون 1000 لبدر'] };
      }
      if (!amount) {
        return { type: 'unknown', title: '🤔 محتاج المبلغ', narrative: `العربون كام لـ ${customerName}؟`, examples: [`ادفع عربون 1000 لـ ${customerName}`] };
      }
      const target = S.customers.find(c => c.name === customerName);
      if (!target) return { type: 'message', title: '❌ مش لاقي المورد', narrative: `معرفش حد اسمه "${customerName}".` };
      return {
        type: 'actionConfirm',
        title: '🪙 دفع عربون لمورد',
        narrative: `هتدفع عربون ${UI.cur(amount)} لـ "${target.name}" مقابل بضاعة هتستلمها لاحقاً`,
        actionData: { action: 'payDeposit', targetId: target.id, targetName: target.name, amount },
        currentInfo: `رصيد الخزنة: ${UI.cur(S.safeBalance || 0)} • العربون هيتسجل كمعلّق`,
        confirmLabel: '✅ تأكيد العربون'
      };
    }

    return null;
  },
  executeAction: (actionData) => {
    const S = Core.get();
    const { action, targetId, targetName, amount } = actionData;
    const now = new Date().toISOString();

    try {
      const target = targetId ? S.customers.find(c => c.id === targetId) : null;

      /* 🛡️ V19.9.2: العمليات دى كانت بتكتب فى الرصيد القديم (c.debt) والخزنة
         مباشرةً من غير الكشف الموحّد ولا حركة خزنة — فالخزنة تبعد عن حركاتها
         وكشف العميل مايشوفهاش. لحد ما تتبنى صح، بتتعمل من شاشتها. */
      const SCREEN = { collectFromCustomer: ['تحصيل من عميل', 'صفحة العميل ← «💰 تحصيل»'], payToCustomer: ['تسديد لعميل', 'صفحة العميل ← «رد فلوس»'],
        setBalance: ['تسجيل دين', 'صفحة العميل ← «حركة يدوية»'], addExpense: ['تسجيل مصروف', 'المصروفات والخزنة ← «مصروف جديد»'],
        payDeposit: ['عربون لمورد', 'الموردين ← صفحة المورد'] }[action];
      if (SCREEN) return { type: 'message', title: '↪️ ' + SCREEN[0] + ' من شاشته', narrative: `عشان الفلوس تتسجل فى الكشف والخزنة صح، ${SCREEN[0]} بقى بيتعمل من: ${SCREEN[1]}.` };

      switch (action) {
        case 'payToSupplier': {
          if (!target) throw new Error('المورد غير موجود');
          if (typeof SuppliersLedger !== 'undefined') {
            if (!S.cashMoves) S.cashMoves = [];
            if (!S.nextIds.cash) S.nextIds.cash = 1;
            const moveId = S.nextIds.cash++;
            S.cashMoves.push({ id: moveId, kind: 'supplier-payment', supplierId: target.id, supplierName: target.name, amount, mode: 'external', date: now });
            SuppliersLedger.addEntry({ supplierId: target.id, type: 'payment', description: 'سداد دفعة (عبر المساعد الذكي)', debit: amount, refType: 'cashMove', refId: moveId, date: now });
          }
          Core.log('🤖 دفع لمورد (مساعد ذكي)', `${UI.cur(amount)} لـ ${target.name}`);
          Core.save();
          return { type: 'message', title: '✅ تم الدفع', narrative: `تم تسجيل دفعة ${UI.cur(amount)} للمورد "${target.name}" بنجاح. تقدر تشوفها في كشف حسابه.` };
        }

        case 'collectFromCustomer': {
          if (!target) throw new Error('العميل غير موجود');
          target.debt = (target.debt || 0) - amount;
          target.transactions = target.transactions || [];
          target.transactions.push({ type: 'تحصيل دفعة', total: amount, paid: amount, date: now });
          S.safeBalance = (S.safeBalance || 0) + amount;
          Core.log('🤖 تحصيل من عميل (مساعد ذكي)', `${UI.cur(amount)} من ${target.name}`);
          Core.save();
          return { type: 'message', title: '✅ تم التحصيل', narrative: `تم تحصيل ${UI.cur(amount)} من "${target.name}". رصيده الحالي: ${target.debt > 0 ? 'عليه ' + UI.cur(target.debt) : target.debt < 0 ? 'له ' + UI.cur(Math.abs(target.debt)) : 'صفر'}.` };
        }

        case 'payToCustomer': {
          if (!target) throw new Error('العميل غير موجود');
          target.debt = (target.debt || 0) + amount;
          target.transactions = target.transactions || [];
          target.transactions.push({ type: 'تسديد دفعة له', total: amount, paid: amount, date: now });
          S.safeBalance = (S.safeBalance || 0) - amount;
          Core.log('🤖 تسديد لعميل (مساعد ذكي)', `${UI.cur(amount)} لـ ${target.name}`);
          Core.save();
          return { type: 'message', title: '✅ تم التسديد', narrative: `تم تسديد ${UI.cur(amount)} للعميل "${target.name}".` };
        }

        case 'setBalance': {
          if (!target) throw new Error('العميل غير موجود');
          target.debt = (target.debt || 0) + amount;
          target.transactions = target.transactions || [];
          target.transactions.push({ type: 'دين مسجل يدوياً', total: amount, paid: 0, date: now });
          Core.log('🤖 تسجيل دين (مساعد ذكي)', `${UI.cur(amount)} على ${target.name}`);
          Core.save();
          return { type: 'message', title: '✅ تم التسجيل', narrative: `تم تسجيل دين ${UI.cur(amount)} على "${target.name}". إجمالي دينه الحالي: ${UI.cur(target.debt)}.` };
        }

        case 'addExpense': {
          if (!S.nextIds.exp) S.nextIds.exp = 1;
          S.expenses.push({ id: S.nextIds.exp++, bucket: 'متنوع', reason: 'مصروف (عبر المساعد الذكي)', amount, date: now });
          S.safeBalance = (S.safeBalance || 0) - amount;
          Core.log('🤖 تسجيل مصروف (مساعد ذكي)', UI.cur(amount));
          Core.save();
          return { type: 'message', title: '✅ تم تسجيل المصروف', narrative: `تم تسجيل مصروف ${UI.cur(amount)}. رصيد الخزنة الحالي: ${UI.cur(S.safeBalance)}.` };
        }

        case 'payDeposit': {
          if (!target) throw new Error('المورد غير موجود');
          if (!S.supplierDeposits) S.supplierDeposits = [];
          if (!S.nextIds.deposit) S.nextIds.deposit = 1;
          const depId = S.nextIds.deposit++;
          S.supplierDeposits.push({
            id: depId, supplierId: target.id, supplierName: target.name,
            amount, note: '', payMode: 'safe', status: 'pending', date: now
          });
          S.safeBalance = (S.safeBalance || 0) - amount;
          if (!S.nextIds.exp) S.nextIds.exp = 1;
          S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `عربون لـ ${target.name} (مساعد ذكي)`, amount, date: now });
          Core.log('🤖🪙 دفع عربون (مساعد ذكي)', `${UI.cur(amount)} لـ ${target.name}`);
          Core.save();
          return { type: 'message', title: '✅ تم دفع العربون', narrative: `تم تسجيل عربون ${UI.cur(amount)} للمورد "${target.name}". هتلاقيه في قسم العرابين المعلّقة، ولما تستلم البضاعة اعمل "استلام".` };
        }

        default:
          return { type: 'message', title: '❌ أمر غير معروف', narrative: 'معرفش أنفّذ الأمر ده.' };
      }
    } catch (err) {
      console.error('[ExecuteAction] Error:', err);
      return { type: 'message', title: '❌ فشل التنفيذ', narrative: `حصل خطأ: ${err.message}` };
    }
  },

  ask: (question) => {
    // 🎯 أولاً: شوف هل ده أمر تنفيذي؟
    const action = AIBrain.detectAction(question);
    if (action) {
      const confirm = AIBrain.buildActionConfirm(action, question);
      if (confirm) {
        AIBrain._logHistory(question, 'action:' + action, confirm.title);
        return confirm;
      }
    }

    // 🧭 أولوية للتنقّل: لو فيه فعل تنقّل صريح + اسم صفحة معروف
    const nq = AIBrain._normalize(question);
    const navVerbs = ['افتح', 'وديني', 'روح', 'اذهب', 'افتحلي', 'خدني', 'انقل'];
    const hasNavVerb = navVerbs.some(v => nq.includes(AIBrain._normalize(v)));
    if (hasNavVerb) {
      for (const [name, info] of Object.entries(AIBrain._pageMap)) {
        const nName = AIBrain._normalize(name);
        // مطابقة مع تجاهل بادئة "ل" (للموردين = الموردين)
        const nNameNoAl = nName.replace(/^ال/, '');
        if (nq.includes(nName) || nq.includes('لل' + nNameNoAl) || nq.includes('ل' + nName)) {
          const entities = AIBrain.extractEntities(question);
          const result = AIBrain.executeQuery('navigate', entities);
          AIBrain._logHistory(question, 'navigate', result.title);
          return result;
        }
      }
    }

    const intent = AIBrain.parseIntent(question);
    const entities = AIBrain.extractEntities(question);

    // 🤔 لو الفهم مش واضح (مفيش فايز واضح) → اعرض 3 احتمالات
    if (intent.intent !== 'unknown' && !intent.clearWinner && intent.alternatives.length > 1) {
      if (entities.customerName && intent.alternatives.some(a => a.intent === 'customerReport')) {
        const result = AIBrain.executeQuery('customerReport', entities);
        AIBrain._logHistory(question, 'customerReport', result.title);
        return result;
      }
      const options = intent.alternatives.map(alt => ({
        intent: alt.intent,
        label: AIBrain._intentLabels[alt.intent] || alt.intent,
        example: alt.example
      }));
      return {
        type: 'clarify',
        title: '🤔 ممكن تقصد واحدة من دول؟',
        narrative: 'مش متأكد إنت بتسأل عن إيه بالظبط. اختار اللي تقصده:',
        options
      };
    }

    const result = AIBrain.executeQuery(intent.intent, entities);
    AIBrain._logHistory(question, intent.intent, result.title);
    return result;
  },

  _logHistory: (question, intent, title) => {
    AIBrain._history.push({ question, intent, timestamp: Date.now(), result: title });
    if (AIBrain._history.length > 50) AIBrain._history.shift();
  },

  /* ============================================================
     🎯 askDirect — تنفيذ intent مباشرة (لما المستخدم يختار من الاحتمالات)
     ============================================================ */
  askDirect: (intentName, originalQuestion) => {
    const entities = originalQuestion ? AIBrain.extractEntities(originalQuestion) : { timeframe: null };
    const result = AIBrain.executeQuery(intentName, entities);
    AIBrain._logHistory(originalQuestion || intentName, intentName, result.title);
    return result;
  },

  /* ============================================================
     💡 اقتراحات سؤال شائعة (للـ Quick Actions)
     ============================================================ */
  getSuggestions: () => [
    { icon: '📊', text: 'بعنا بكام النهارده؟', category: 'مبيعات' },
    { icon: '👥', text: 'مين أحسن عملائنا الشهر ده؟', category: 'عملاء' },
    { icon: '🏆', text: 'إيه المنتج الأكثر مبيعاً؟', category: 'منتجات' },
    { icon: '💰', text: 'إجمالي ديون العملاء؟', category: 'مالية' },
    { icon: '🚚', text: 'إجمالي مستحقات الموردين؟', category: 'مالية' },
    { icon: '💎', text: 'قيمة المخزون كام؟', category: 'مخزون' },
    { icon: '⚠️', text: 'منتجات شارفت على النفاد؟', category: 'مخزون' },
    { icon: '💸', text: 'صرفنا كام الشهر ده؟', category: 'مصروفات' },
    { icon: '📈', text: 'كسبنا كام الشهر ده؟', category: 'تحليل' },
    { icon: '📊', text: 'الشغل عامل إزاي؟', category: 'تحليل' },
    { icon: '🆚', text: 'الشهر ده مقارنة بالشهر اللي فات؟', category: 'تحليل' },
    { icon: '😴', text: 'مين العملاء اللي مبيشتروش من زمان؟', category: 'عملاء' },
    { icon: '📋', text: 'طلعلى تقرير عن [اسم العميل]', category: 'تقارير' },
    { icon: '⚡', text: 'ادفع 2000 لـ [اسم المورد]', category: 'أوامر' },
    { icon: '⚡', text: 'حصلت 500 من [اسم العميل]', category: 'أوامر' },
    { icon: '⚡', text: 'سجل مصروف 300 كهرباء', category: 'أوامر' },
    { icon: '🧭', text: 'افتح صفحة المبيعات', category: 'تنقّل' },
    { icon: '👥', text: 'اعرض أسماء العملاء', category: 'بيانات' },
    { icon: '🏷️', text: 'إيه فئات العملاء؟', category: 'بيانات' },
    { icon: '📦', text: 'اعرض كل المنتجات', category: 'بيانات' }
  ]
};
