/* ============================================================
   action-feedback.js — إشعار التنفيذ عند الضغط على أى زرار
   ============================================================
   المشكلة اللى بيحلّها:
   لما زرار يتضغط ومايحصلش حاجة، المستخدم مش بيعرف: الضغطة
   وصلت ولا لأ؟ فيه خطأ ولا الشغل خلص عادى؟ فبيدوس تانى وتالت،
   وساعات بيعمل نفس العملية مرتين من غير ما يقصد.

   الطبقة دى بتضيف 3 حاجات لكل زرار فى البرنامج من غير ما نلمس
   الأزرار نفسها:

   1. تأكيد بصرى فورى — الزرار بينزل ويفتح شوية أول ما تدوس،
      فأنت عارف إن الضغطة وصلت حتى لو العملية بتاخد وقت.

   2. منع الضغط المزدوج — نفس الزرار مايشتغلش مرتين فى نص ثانية.
      ده بيمنع فواتير مكررة وتحصيل مزدوج.

   3. 🛡️ شبكة أمان للأخطاء — أى خطأ برمجى بيحصل جوه أى زرار
      بيتحوّل لإشعار أحمر فيه سبب المشكلة، بدل ما الزرار يفضل
      "ميت" ومحدش يعرف ليه. ده أهم جزء: الزرار الصامت هو أسوأ
      حاجة ممكن تحصل فى برنامج بيمسك فلوس.
   ============================================================ */
'use strict';

const ActionFeedback = {

  _lastClick: { el: null, at: 0 },
  DOUBLE_CLICK_MS: 450,

  /* الأزرار اللى مالهاش لازمة تأكيد (تنقّل / إغلاق / تبويبات) */
  _isPassive: (el) => {
    const txt = (el.textContent || '').trim();
    if (/^(إغلاق|إلغاء|رجوع|✖|✕|×|X)$/i.test(txt)) return true;
    if (el.classList.contains('nav-item')) return true;
    if (el.closest && el.closest('.nav-item')) return true;
    return false;
  },

  init: () => {
    if (ActionFeedback._ready) return;
    ActionFeedback._ready = true;

    ActionFeedback._injectStyle();

    /* ---------- 1 + 2: تأكيد بصرى ومنع التكرار ---------- */
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('button, .btn, [onclick]');
      if (!btn) return;
      if (btn.disabled) return;

      /* 🖱️ V20.3: الدوسة دى مش تكرار لو:
         • راحت لخانة (checkbox أو اختيار ملف) — زى زرار «📂 اختار الملف»: الـ label
           بيبعت دوسة تانية للخانة اللى جواه، والحارس كان فاكرها مكررة فالملف مابيفتحش
         • الزرار معمول عشان يتداس ورا بعض (أرقام الآلة الحاسبة — 5 و 5 = 55) */
      const t = e.target;
      if (t !== btn && t.matches && t.matches('input:not([type=button]):not([type=submit]), select, textarea')) return;
      const repeat = !!btn.closest('[data-repeat]');

      // منع الضغط المزدوج على نفس الزرار
      const now = Date.now();
      if (!repeat && ActionFeedback._lastClick.el === btn &&
          (now - ActionFeedback._lastClick.at) < ActionFeedback.DOUBLE_CLICK_MS) {
        e.preventDefault();
        e.stopImmediatePropagation();
        try { if (typeof ClickDoctor !== 'undefined') ClickDoctor.note('double', ClickDoctor.labelOf(btn)); } catch (_) {}
        return;
      }
      ActionFeedback._lastClick = { el: btn, at: now };
      ActionFeedback._pressed = { el: btn, at: now };

      // تأكيد بصرى فورى
      btn.classList.add('act-pressed');
      setTimeout(() => btn.classList.remove('act-pressed'), 220);
    }, true);

    /* ---------- 3: شبكة أمان للأخطاء ---------- */
    // أى خطأ مش متمسّك فى الكود بيوصل هنا — بنعرضه بدل ما يضيع
    window.addEventListener('error', (e) => {
      // أخطاء تحميل الصور والملفات مش بتخص المستخدم
      if (e && e.target && e.target !== window) return;
      ActionFeedback.reportError(e && e.error ? e.error : (e && e.message));
    });

    window.addEventListener('unhandledrejection', (e) => {
      ActionFeedback.reportError(e && e.reason);
    });
  },

  /* ---------- عرض الخطأ للمستخدم بلغته ---------- */
  _lastError: { msg: '', at: 0 },
  reportError: (err) => {
    if (!err) return;
    let msg = (err && err.message) ? err.message : String(err);
    if (!msg || msg === 'undefined') return;

    // مانكررش نفس الرسالة كل ثانية
    const now = Date.now();
    if (ActionFeedback._lastError.msg === msg && (now - ActionFeedback._lastError.at) < 4000) return;
    ActionFeedback._lastError = { msg, at: now };

    console.error('[ActionFeedback]', err);

    // نترجم أشهر الأخطاء لجُمل مفهومة
    let friendly = 'حصل خطأ أثناء التنفيذ';
    if (/is not defined|is not a function/i.test(msg)) {
      friendly = 'الأمر ده مش شغّال — يبدو إن فيه ملف ناقص من التحديث';
    } else if (/Cannot read|of undefined|of null/i.test(msg)) {
      friendly = 'بيانات ناقصة منعت تنفيذ العملية';
    } else if (/quota|storage/i.test(msg)) {
      friendly = 'مساحة التخزين امتلت — صدّر نسخة احتياطية وامسح النسخ القديمة';
    } else if (/before initialization/i.test(msg)) {
      friendly = 'خطأ فى ترتيب التنفيذ — بلّغ EGYCODE';
    }

    if (typeof UI !== 'undefined' && UI.toast) {
      UI.toast('⚠️ ' + friendly, 'error');
    }
  },

  /* ============================================================
     ⏳ withFeedback — تغليف عملية طويلة بإشعار بداية ونهاية
     ============================================================
     للعمليات اللى بتاخد وقت (إرسال، بناء تقرير، نسخ احتياطى).
     ============================================================ */
  run: async (label, fn, doneMsg) => {
    if (typeof UI !== 'undefined' && UI.toast) UI.toast('⏳ ' + label + '…', 'info');
    try {
      const result = await fn();
      if (typeof UI !== 'undefined' && UI.toast) UI.toast('✅ ' + (doneMsg || label), 'success');
      return result;
    } catch (err) {
      ActionFeedback.reportError(err);
      throw err;
    }
  },

  /* ============================================================
     🔒 V20.3: زرار الفلوس بيتقفل طول ما عمليته شغالة
     ============================================================
     منع التكرار بالوقت (نص ثانية) مش كفاية للعمليات اللى بتستنى حاجة
     (كود المدير، سؤال «متأكد؟»، الوردية، السيرفر): ممكن تدوس تانى بعد
     ثانية وتتسجّل مرتين. هنا العملية نفسها بتتقفل لحد ما تخلص —
     وأى دوسة وهى شغالة بتطلع رسالة «لسه شغالة» بدل ما تتسجّل تانى.
     (زى Odoo و Square: الزرار بيتقفل لحد ما الرد يرجع)
     ============================================================ */
  /* [الشاشة، العملية] — الشاشة بتتقرا وقت اللف (const مش بتبقى على window) */
  MONEY_ACTIONS: [
    ['SalesModule', 'checkout'], ['SalesModule', 'saveInvoiceEdit'], ['SalesModule', 'returnSubmit'], ['SalesModule', 'retPickSubmit'],
    ['Exchange', 'save'], ['ExpensesModule', 'sub'], ['AccountsModule', 'doWithdraw'],
    ['StockAdjust', '_doAdd'], ['StockAdjust', '_doWaste'], ['TxLog', 'del'], ['TxLog', '_doTrCancel']
  ],
  _mod: (name) => {
    switch (name) {
      case 'SalesModule': return typeof SalesModule !== 'undefined' ? SalesModule : null;
      case 'Exchange': return typeof Exchange !== 'undefined' ? Exchange : null;
      case 'ExpensesModule': return typeof ExpensesModule !== 'undefined' ? ExpensesModule : null;
      case 'AccountsModule': return typeof AccountsModule !== 'undefined' ? AccountsModule : null;
      case 'StockAdjust': return typeof StockAdjust !== 'undefined' ? StockAdjust : null;
      case 'TxLog': return typeof TxLog !== 'undefined' ? TxLog : null;
      default: return null;
    }
  },
  locked: {},
  BUSY_STALE_MS: 15000,      // شغالة من غير ما يكون فيه نافذة مستنياك ← غالباً اتقفلت من غير ما ترد
  BUSY_MAX_MS: 120000,
  _openDialogs: () => [...document.querySelectorAll('.modal-overlay, [id$="Modal"], #authGateModal, #uiAskModal')]
    .filter(m => m.id !== 'loginOverlay' && !m.classList.contains('hidden') && m.style.display !== 'none'),
  busy: (obj, name) => {
    if (!obj || typeof obj[name] !== 'function' || obj[name]._busy) return false;
    const orig = obj[name];
    const st = { on: false, at: 0, btn: null, was: false, dialogs: [] };
    const release = () => {
      st.on = false;
      const b = st.btn; st.btn = null;
      if (b && b.classList.contains('act-busy')) { b.classList.remove('act-busy'); b.disabled = st.was; }
    };
    const w = function () {
      const now = Date.now();
      if (st.on) {
        // فيه نافذة جديدة اتفتحت من العملية دى (كود • تأكيد) ولسه مفتوحة؟ ← العملية لسه مستنياك
        const waiting = ActionFeedback._openDialogs().some(d => !st.dialogs.includes(d));
        const stale = (now - st.at > ActionFeedback.BUSY_MAX_MS) || (!waiting && now - st.at > ActionFeedback.BUSY_STALE_MS);
        if (!stale) {
          if (typeof UI !== 'undefined' && UI.toast) UI.toast('⏳ العملية لسه شغالة — ثانية واحدة', 'info');
          try { if (typeof ClickDoctor !== 'undefined') ClickDoctor.note('busy', name); } catch (_) {}
          return undefined;
        }
        release();
      }
      st.on = true; st.at = now; st.dialogs = ActionFeedback._openDialogs();
      const p = ActionFeedback._pressed;
      if (p && p.el && p.el.isConnected && now - p.at < 1000 && p.el.tagName === 'BUTTON' && !p.el.classList.contains('act-busy')) {   // عملية جوه عملية ← الزرار مقفول بالفعل
        st.btn = p.el; st.was = !!p.el.disabled; p.el.disabled = true; p.el.classList.add('act-busy');
      }
      let r;
      try { r = orig.apply(this, arguments); } catch (err) { release(); throw err; }
      if (r && typeof r.then === 'function') return r.then((v) => { release(); return v; }, (err) => { release(); throw err; });
      release();
      return r;
    };
    w._busy = true;
    w._orig = orig;
    obj[name] = w;
    ActionFeedback.locked[name] = true;     // للتقرير والاختبار (حتى لو حاجة تانية لفّت فوقه بعدين)
    return true;
  },
  wrapMoney: () => {
    ActionFeedback.MONEY_ACTIONS.forEach(([o, f]) => {
      try { const obj = ActionFeedback._mod(o); if (obj) ActionFeedback.busy(obj, f); } catch (_) {}
    });
  },

  _injectStyle: () => {
    if (document.getElementById('act-feedback-style')) return;
    const st = document.createElement('style');
    st.id = 'act-feedback-style';
    st.textContent = `
      .act-pressed {
        transform: scale(0.96) !important;
        filter: brightness(0.92);
        transition: transform .09s ease, filter .09s ease;
      }
      @media (prefers-reduced-motion: reduce) {
        .act-pressed { transform: none !important; }
      }
      .act-busy { opacity: .65; cursor: progress !important; }
      /* الإشعارات فوق بعض بدل ما تمسح بعض */
      #toastStack {
        position: fixed; bottom: 24px; left: 24px; z-index: 2147483647;
        display: flex; flex-direction: column-reverse; gap: 8px; pointer-events: none;
        max-width: min(380px, 86vw);
      }
      .toast-item {
        color: #fff; padding: 11px 16px; border-radius: 10px;
        font-size: 13.5px; font-weight: 700; font-family: inherit;
        box-shadow: 0 6px 20px rgba(0,0,0,.22); line-height: 1.6;
        animation: toastIn .18s ease-out; pointer-events: auto; word-break: break-word;
      }
      @keyframes toastIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
      @media (prefers-reduced-motion: reduce) { .toast-item { animation: none; } }
    `;
    document.head.appendChild(st);
  }
};

/* ============================================================
   🔔 ترقية الإشعارات — تظهر فوق بعض بدل ما تمسح بعض
   ============================================================
   الإشعار القديم كان عنصر واحد، فلو حصلت عمليتين ورا بعض
   الرسالة التانية بتمسح الأولى قبل ما تتقرا. دلوقتى بيتكدّسوا.
   ============================================================ */
(() => {
  if (typeof UI === 'undefined') return;
  const legacy = UI.toast;

  UI.toast = (msg, type = 'success') => {
    try {
      let stack = document.getElementById('toastStack');
      if (!stack) {
        stack = document.createElement('div');
        stack.id = 'toastStack';
        document.body.appendChild(stack);
      }
      const colors = { success: '#10B981', error: '#EF4444', warning: '#F59E0B', info: '#3B82F6' };
      const item = document.createElement('div');
      item.className = 'toast-item';
      item.style.background = colors[type] || colors.success;
      item.textContent = String(msg);
      stack.appendChild(item);

      // نحتفظ بآخر 4 إشعارات بس
      while (stack.children.length > 4) stack.removeChild(stack.firstChild);

      const life = type === 'error' ? 5000 : (UI.TOAST_MS || 3000);   // 🔔 V20.1: 3 ثوانى (الغلط 5 عشان يتقرا)
      setTimeout(() => {
        item.style.transition = 'opacity .25s ease';
        item.style.opacity = '0';
        setTimeout(() => item.remove(), 260);
      }, life);
    } catch (e) {
      // لو حصل أى مشكلة، نرجع للإشعار القديم
      try { legacy(msg, type); } catch (_) {}
    }
  };
})();

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => ActionFeedback.init());
  } else {
    ActionFeedback.init();
  }
}

if (typeof window !== 'undefined') window.ActionFeedback = ActionFeedback;
/* 🔒 الشاشات بتتحمّل بعد الملف ده ← بنلفّ عمليات الفلوس بعد ما كله يخلص تحميل */
if (typeof document !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => ActionFeedback.wrapMoney());
  window.addEventListener('load', () => ActionFeedback.wrapMoney());
}
