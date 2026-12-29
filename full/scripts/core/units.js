/* ============================================================
   units.js — وحدات الأصناف (قطعة / كيلو / كرتونة …)
   ============================================================
   الفكرة زى ما السوق شغال:
     • كل صنف ليه "وحدة أساسية" المخزون بيتحسب بيها:
         قطعة، كيلو، متر، لتر، علبة…
     • وممكن يتباع بوحدات أكبر، كل وحدة ليها:
         اسم + فيها كام من الأساسية + سعرها + باركودها (اختيارى)
       مثال: مناديل — أساسية "علبة" بـ 15
              دستة = 12 علبة بـ 170
              كرتونة = 20 علبة بـ 280

   شكل الصنف:
     { id, name, unit:'علبة', qty (بالأساسية), buyPrice (تكلفة الأساسية),
       sellPrice (سعر الأساسية), barcode (باركود الأساسية — اختيارى),
       units:[{ name:'كرتونة', factor:20, price:280, barcode:'' }],
       openPrice:false, minPrice:0, minQty:5, category:'', suppliers:[] }

   أى صنف قديم مالوش unit ولا units ← بيتعامل كـ "قطعة" بسعره
   زى ماهو، فمفيش حاجة قديمة بتتكسر.

   💰 التكلفة بالمتوسط المرجّح (Weighted Average):
     عندك 10 بـ 18 واشتريت 30 بـ 20 ← التكلفة تبقى 19.5
     (نفس اللى Odoo و SAP بيعملوه افتراضياً، ومقبول محاسبياً)
   ============================================================ */
'use strict';

const Units = {
  /* ☁️ V20: «قرب يخلص» — قاعدة واحدة (حد الصنف minQty، والافتراضى 5) لكل الشاشات والتطبيق */
  minQty: (i) => (i && i.minQty != null) ? (parseFloat(i.minQty) || 0) : 5,
  isLow: (i) => !!i && (parseFloat(i.qty) || 0) <= Units.minQty(i),
  lowStock: () => ((typeof Core !== 'undefined' && Core.get().inventory) || []).filter(Units.isLow),

  /* الوحدات الأساسية الجاهزة — والمستخدم يقدر يكتب غيرها */
  BASE: [
    { name: 'قطعة',  icon: '🧩', weighted: false },
    { name: 'كيلو',  icon: '⚖️', weighted: true },
    { name: 'متر',   icon: '📏', weighted: true },
    { name: 'لتر',   icon: '🧴', weighted: true },
    { name: 'علبة',  icon: '📦', weighted: false },
    { name: 'كيس',   icon: '🛍️', weighted: false },
    { name: 'زجاجة', icon: '🍾', weighted: false },
    { name: 'طقم',   icon: '🎁', weighted: false }
  ],

  /* وحدات البيع الأكبر الشائعة */
  PACKS: [
    { name: 'دستة',   factor: 12 },
    { name: 'كرتونة', factor: 20 },
    { name: 'شيكارة', factor: 25 },
    { name: 'باكو',   factor: 10 },
    { name: 'علبة',   factor: 6 }
  ],

  WEIGHTED: ['كيلو', 'متر', 'لتر', 'جرام', 'سم'],

  baseName: (item) => (item && item.unit) || 'قطعة',
  isWeighted: (item) => Units.WEIGHTED.includes(Units.baseName(item)),
  iconOf: (name) => (Units.BASE.find(b => b.name === name) || {}).icon || '📦',

  _r: (n, d) => { const p = Math.pow(10, d == null ? 2 : d); return Math.round((parseFloat(n) || 0) * p) / p; },

  /* كل وحدات بيع الصنف — الأساسية الأول */
  list: (item) => {
    if (!item) return [];
    const base = { key: 'base', name: Units.baseName(item), factor: 1,
                   price: Units._r(item.sellPrice || 0), barcode: item.barcode || '' };
    const extra = (Array.isArray(item.units) ? item.units : [])
      .filter(u => u && u.name && (parseFloat(u.factor) || 0) > 0)
      .map((u, i) => ({
        key: 'u' + i, name: u.name, factor: parseFloat(u.factor),
        // لو مالهاش سعر خاص ← سعر الأساسية × عددها
        price: Units._r((parseFloat(u.price) || 0) > 0 ? u.price : (item.sellPrice || 0) * parseFloat(u.factor)),
        barcode: u.barcode || ''
      }));
    return [base, ...extra];
  },

  find: (item, key) => Units.list(item).find(u => u.key === key || u.name === key) || Units.list(item)[0],

  /* تكلفة الوحدة دى (عشان الربح يتحسب صح لكل سطر فى الفاتورة) */
  costOf: (item, unit) => Units._r((item && item.buyPrice || 0) * ((unit && unit.factor) || 1), 4),

  /* 🔎 الباركود: يدوّر فى باركود الأساسية وكل الوحدات */
  byBarcode: (code) => {
    code = String(code || '').trim();
    if (!code) return null;
    const S = Core.get();
    for (const it of S.inventory || []) {
      for (const u of Units.list(it)) {
        if (u.barcode && u.barcode === code) return { item: it, unit: u };
      }
    }
    return null;
  },

  /* 📦 عرض المخزون: "5 كرتونة + 7 علبة" بدل "107 علبة" */
  fmtQty: (item, baseQty) => {
    const q = Units._r(baseQty == null ? (item && item.qty) : baseQty, 3);
    const baseN = Units.baseName(item);
    const qtyTxt = (n) => (typeof UI !== 'undefined' && UI.qty) ? UI.qty(n) : String(n);
    const big = Units.list(item).filter(u => u.factor > 1 && Number.isInteger(u.factor)).sort((a, b) => b.factor - a.factor)[0];
    if (!big || q < big.factor || Units.isWeighted(item)) return `${qtyTxt(q)} ${baseN}`;
    const packs = Math.floor(q / big.factor);
    const rest = Units._r(q - packs * big.factor, 3);
    return rest > 0 ? `${packs} ${big.name} + ${qtyTxt(rest)} ${baseN}` : `${packs} ${big.name}`;
  },

  /* 💰 المتوسط المرجّح بعد شراء جديد
     qtyBefore/costBefore: اللى فى المخزن — addQty/addCost: الجديد (بالأساسية) */
  avgCost: (qtyBefore, costBefore, addQty, addCost) => {
    qtyBefore = Math.max(0, parseFloat(qtyBefore) || 0);
    addQty = parseFloat(addQty) || 0;
    if (addQty <= 0) return Units._r(costBefore, 4);
    if (qtyBefore <= 0 || !(costBefore > 0)) return Units._r(addCost, 4);
    return Units._r((qtyBefore * costBefore + addQty * addCost) / (qtyBefore + addQty), 4);
  },

  /* إضافة كمية للمخزن مع تحديث التكلفة بالمتوسط المرجّح */
  receive: (item, baseQty, baseCost) => {
    item.buyPrice = Units.avgCost(item.qty, item.buyPrice, baseQty, baseCost);
    item.lastBuyPrice = Units._r(baseCost, 4);
    item.qty = Units._r((parseFloat(item.qty) || 0) + baseQty, 3);
    return item;
  },

  /* ============================================================
     🏷️ باركود داخلى — EAN-13 بيبدأ بـ 2
     ============================================================
     المعيار العالمى (GS1) سايب الأكواد اللى بتبدأ بـ 20–29 للاستخدام
     جوه المحل — فعمرها ما هتتلخبط مع باركود منتج جاى من المصنع.
     آخر رقم "رقم تحقق" محسوب، فأى ماسح باركود بيقراه عادى.
     ============================================================ */
  ean13Check: (d12) => {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += parseInt(d12[i], 10) * (i % 2 ? 3 : 1);
    return String((10 - (sum % 10)) % 10);
  },

  genBarcode: () => {
    const S = Core.get();
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.barcode) S.nextIds.barcode = 1;
    let code;
    do {
      const body = '20' + String(S.nextIds.barcode++).padStart(10, '0');
      code = body + Units.ean13Check(body);
    } while (Units.byBarcode(code) || Units._onBundle(code));
    return code;
  },

  barcodeTaken: (code, exceptItemId) => {
    const hit = Units.byBarcode(code);
    return !!(hit && hit.item.id !== exceptItemId) || Units._onBundle(code);
  },
  /* 🎁 V20.6: الباركود على باكج؟ */
  _onBundle: (code) => (Core.get().bundles || []).some(b => b.barcode && b.barcode === String(code))
};

if (typeof window !== 'undefined') window.Units = Units;
