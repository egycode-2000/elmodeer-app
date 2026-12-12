/* ============================================================
   ☁️ cloud-catalog.js — قايمة الأحداث (الإشعارات) — مشتركة بين
   البرنامج والتطبيق والسيرفر
   ============================================================
   كل حدث ليه:
     key   مفتاح ثابت (بيتخزّن على السيرفر)
     cat   المجموعة (تابات الإشعارات: فلوس • الموظفين • المخزن …)
     label الاسم فى شاشة «الإشعارات اللى تجيلى»
     on    مفعّل افتراضياً؟
     min   بيقبل «لو المبلغ أكبر من»؟ • emp بيقبل «من موظف معيّن»؟
     unit  وحدة الحد (% للخصم — الحدث بيبقى مبلغه = نسبة الخصم)
   ============================================================ */
'use strict';

const CloudCatalog = {
  CATS: [
    { key: 'sales',   label: 'المبيعات',  icon: '🧾' },
    { key: 'money',   label: 'الفلوس',    icon: '💰' },
    { key: 'staff',   label: 'الموظفين',  icon: '👤' },
    { key: 'stock',   label: 'المخزن',    icon: '📦' },
    { key: 'devices', label: 'الأجهزة',   icon: '🖥️' },
    { key: 'other',   label: 'تانى',      icon: '📝' }
  ],
  EVENTS: [
    { key: 'invoice-new',   cat: 'sales',   icon: '🧾', label: 'فاتورة جديدة', on: true, min: true, emp: true },
    { key: 'invoice-edit',  cat: 'sales',   icon: '✏️', label: 'تعديل فاتورة', on: true },
    { key: 'cancel',        cat: 'sales',   icon: '🚫', label: 'إلغاء حركة أو فاتورة', on: true },
    { key: 'return',        cat: 'sales',   icon: '↩️', label: 'مرتجع أو تبديل', on: true, min: true },
    { key: 'discount',      cat: 'sales',   icon: '🏷️', label: 'خصم أكبر من', on: false, min: true, unit: '%', minDefault: 10 },
    { key: 'collect',       cat: 'money',   icon: '💵', label: 'تحصيل من عميل', on: true, min: true },
    { key: 'expense',       cat: 'money',   icon: '💸', label: 'مصروف', on: true, min: true },
    { key: 'shift-diff',    cat: 'money',   icon: '🔴', label: 'عجز أو زيادة فى تقفيل الوردية', on: true },
    { key: 'cash-diff',     cat: 'money',   icon: '🧮', label: 'فرق فى الخزنة', on: true },
    { key: 'daily-summary', cat: 'money',   icon: '📊', label: 'ملخص اليوم', on: true },
    { key: 'login',         cat: 'staff',   icon: '🚪', label: 'دخول وخروج', on: false, emp: true },
    { key: 'login-fail',    cat: 'staff',   icon: '🔑', label: 'كود دخول غلط أو قفل', on: true },
    { key: 'shift-open',    cat: 'staff',   icon: '🟢', label: 'فتح وردية', on: false, emp: true },
    { key: 'shift-close',   cat: 'staff',   icon: '🔒', label: 'تقفيل وردية', on: false, emp: true },
    { key: 'low-stock',     cat: 'stock',   icon: '⚠️', label: 'صنف قرب يخلص', on: true },
    { key: 'stock-negative',cat: 'stock',   icon: '📉', label: 'المخزن بقى بالسالب', on: true },
    { key: 'wastage',       cat: 'stock',   icon: '🗑️', label: 'هالك', on: true, min: true },
    { key: 'stock-count',   cat: 'stock',   icon: '📋', label: 'جرد', on: false },
    { key: 'price-change',  cat: 'stock',   icon: '🏷️', label: 'تعديل سعر صنف', on: true },
    { key: 'purchase',      cat: 'stock',   icon: '📦', label: 'فاتورة شراء من مورد', on: false, min: true },
    { key: 'device-offline',cat: 'devices', icon: '⚠️', label: 'جهاز فصل', on: true },
    { key: 'device-back',   cat: 'devices', icon: '✅', label: 'جهاز رجع اتصل', on: true },
    { key: 'seq-gap',       cat: 'devices', icon: '🔢', label: 'رقم ناقص', on: true },
    { key: 'device-new',    cat: 'devices', icon: '📱', label: 'جهاز جديد دخل على الحساب', on: true },
    { key: 'device-status', cat: 'devices', icon: '⏸️', label: 'إيقاف أو فصل جهاز', on: true },
    { key: 'device-main',   cat: 'devices', icon: '🖥️', label: 'تغيير الكمبيوتر الرئيسى', on: true },
    { key: 'owner-change',  cat: 'devices', icon: '⚙️', label: 'تغيير الإعدادات من الموبايل', on: false },
    { key: 'account-created', cat: 'devices', icon: '☁️', label: 'إنشاء الحساب', on: false },
    { key: 'other',         cat: 'other',   icon: '📝', label: 'باقى سجل النشاط', on: false }
  ],
  get: (key) => CloudCatalog.EVENTS.find(e => e.key === key) || CloudCatalog.EVENTS[CloudCatalog.EVENTS.length - 1],
  cat: (key) => CloudCatalog.get(key).cat,

  /* الإشعارات الافتراضية لحساب جديد */
  defaultPrefs: () => {
    const keys = {};
    CloudCatalog.EVENTS.forEach(e => {
      keys[e.key] = { on: !!e.on };
      if (e.min) keys[e.key].min = e.minDefault || 0;
      if (e.emp) keys[e.key].emp = '';
    });
    return { keys, quiet: { on: false, from: '23:00', to: '08:00' } };
  },

  /* قواعد الشغل والنت فاصل (صورة 8) — افتراضى */
  defaultRules: () => ({
    maxMin: 360,              // أقصى مدة فصل بالدقايق (0 = من غير حد)
    perDevice: {},            // {deviceId: دقايق} لو جهاز ليه مدة لوحده
    notifyAfterMin: 15,       // الفصل بيبقى حدث بعد كام دقيقة
    needCode: {               // عمليات محتاجة كود المدير والنت فاصل
      returns: true, cancel: true, invoiceEdit: true,
      discount: { on: true, pct: 10 }, priceChange: true,
      expense: { on: false, amount: 500 }
    }
  }),

  /* أقصى مدة فصل لجهاز معيّن (بالدقايق، 0 = من غير حد) */
  maxMinFor: (rules, deviceId) => {
    const r = Object.assign(CloudCatalog.defaultRules(), rules || {});
    const v = r.perDevice && deviceId && r.perDevice[deviceId] != null ? r.perDevice[deviceId] : r.maxMin;
    return Math.max(0, parseInt(v, 10) || 0);
  },

  /* «6 ساعات» • «3 أيام» • «45 دقيقة» */
  durText: (min) => {
    min = Math.round(min || 0);
    if (!min) return 'من غير حد';
    if (min % 1440 === 0) { const d = min / 1440; return d === 1 ? 'يوم' : d === 2 ? 'يومين' : d + (d <= 10 ? ' أيام' : ' يوم'); }
    if (min % 60 === 0) { const h = min / 60; return h === 1 ? 'ساعة' : h === 2 ? 'ساعتين' : h + (h <= 10 ? ' ساعات' : ' ساعة'); }
    return min === 1 ? 'دقيقة' : min === 2 ? 'دقيقتين' : min + (min <= 10 ? ' دقايق' : ' دقيقة');
  }
};
if (typeof window !== 'undefined') window.CloudCatalog = CloudCatalog;
if (typeof module !== 'undefined') module.exports = CloudCatalog;
