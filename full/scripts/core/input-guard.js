/* ============================================================
   input-guard.js — حارس خانات الإدخال (Space Key Guard)
   ============================================================
   🐛 المشكلة: زرار المسافة (Space) مش بيشتغل في خانات البحث.
   السبب: هاندلر keydown عام (اختصارات/مكوّن بحث) بيعمل
   preventDefault على المسافة حتى والمستخدم بيكتب جوه input.

   💡 الحل (نمط Defensive Guard):
   ليسنر واحد على مرحلة الـ Capture — أول واحد يستقبل الحدث —
   لو الضغطة "مسافة" والهدف خانة كتابة، بنوقف انتشار الحدث
   (stopPropagation) قبل ما يوصل لأي هاندلر تاني يقدر يلغيه.
   إيقاف الانتشار لا يمنع الفعل الافتراضي، فالمسافة بتتكتب طبيعي.

   ⚠️ لازم يتحمّل الملف ده كأول سكريبت في index.html
   عشان ليسنر الـ Capture بتاعه يتسجّل قبل أي حد تاني.
   ============================================================ */
'use strict';

(() => {
  const isTypingTarget = (t) => {
    if (!t) return false;
    if (t.isContentEditable) return true;
    const tag = (t.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA') return true;
    if (tag !== 'INPUT') return false;
    // أنواع الـ input اللي المسافة ليها معنى "كتابة" فيها
    const type = (t.type || 'text').toLowerCase();
    return ['text', 'search', 'tel', 'password', 'email', 'url', 'number'].includes(type);
  };

  const guard = (e) => {
    if (e.key !== ' ' && e.key !== 'Spacebar' && e.code !== 'Space') return;
    if (!isTypingTarget(e.target)) return;
    // نمنع وصول الحدث لأي هاندلر ممكن يعمل preventDefault،
    // من غير ما نلمس الفعل الافتراضي (كتابة المسافة نفسها).
    e.stopPropagation();
  };

  // keydown + keypress: الاتنين يقدروا يمنعوا كتابة الحرف
  window.addEventListener('keydown', guard, true);
  window.addEventListener('keypress', guard, true);
})();
