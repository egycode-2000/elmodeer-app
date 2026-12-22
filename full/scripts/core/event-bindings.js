/* ============================================================
   event-bindings.js — تسجيل كل أحداث النظام + إصلاح التركيز (مُحسَّن)
   ============================================================ */
(function() {
  'use strict';

  function bind(id, event, handler) {
    const el = document.getElementById(id);
    if (el) el.addEventListener(event, handler);
  }

  // يركز على أول حقل إدخال داخل عنصر معين (نافذة منبثقة)
  function focusFirstInputIn(container) {
    if (!container) return;
    setTimeout(function() {
      const input = container.querySelector('input:not([type="hidden"]), textarea');
      if (input) {
        input.focus();
        input.select();
      }
    }, 150);
  }

  document.addEventListener('DOMContentLoaded', function() {
    // ─── تسجيل الدخول (Enter في حقل الباسورد) ───
    bind('loginPasswordInput', 'keydown', function(e) {
      if (e.key === 'Enter') {
        const btn = document.getElementById('loginBtn');
        if (btn) btn.click();
      }
    });

    // ─── الوضع الليلي / الداكن ───
    bind('themeToggleBtn', 'click', function() {
      if (typeof Theme !== 'undefined' && Theme.toggle) {
        Theme.toggle();
      } else {
        const html = document.documentElement;
        const cur = html.getAttribute('data-theme');
        const next = cur === 'dark' ? 'light' : 'dark';
        html.setAttribute('data-theme', next);
        localStorage.setItem('theme', next);
      }
    });

    // ─── أزرار التفعيل ───
    bind('actCopyBtn', 'click', function() { if (window.License) License.copyFingerprint(); });
    bind('actActivateBtn', 'click', function() { if (window.License) License.tryActivate(); });
    bind('actCloseBtn', 'click', function() { if (window.License) License.hideActivation(); });

    // ─── عميل سريع ───
    bind('qcSaveBtn', 'click', function() { if (window.SalesModule) SalesModule.saveQuickCustomer(); });
    bind('qcCancelBtn', 'click', function() {
      const m = document.getElementById('quickCustomerModal');
      if (m) m.classList.add('hidden');
    });

    // ─── تعديل عميل ───
    bind('editCustSaveBtn', 'click', function() { if (window.CRMModule) CRMModule.saveEdit(); });
    bind('editCustCancelBtn', 'click', function() {
      const m = document.getElementById('editCustomerModal');
      if (m) m.classList.add('hidden');
    });

    // ─── واتساب ───
    bind('waCancelBtn', 'click', function() {
      const m = document.getElementById('waPreviewModal');
      if (m) m.classList.add('hidden');
    });
    bind('waSendBtn', 'click', function() { if (window.UI) UI.whatsappSend(); });

    // ─── تحصيل دين ───
    bind('collectCancelBtn', 'click', function() {
      const m = document.getElementById('collectDebtModal');
      if (m) m.classList.add('hidden');
    });
    bind('collectConfirmBtn', 'click', function() { if (window.CRMModule) CRMModule.doCollect(); });

    // ─── كشف حساب عميل ───
    bind('custStmtCloseBtn', 'click', function() {
      const m = document.getElementById('custStmtModal');
      if (m) m.classList.add('hidden');
    });

    // ─── تعديل مخزن ───
    bind('editInvSaveBtn', 'click', function() { if (window.InventoryModule) InventoryModule.saveEdit(); });
    bind('editInvCancelBtn', 'click', function() {
      const m = document.getElementById('editInvModal');
      if (m) m.classList.add('hidden');
    });

    // ─── تعديل مصروفات ───
    bind('editExpSaveBtn', 'click', function() { if (window.ExpensesModule) ExpensesModule.saveEdit(); });
    bind('editExpCancelBtn', 'click', function() {
      const m = document.getElementById('editExpModal');
      if (m) m.classList.add('hidden');
    });

    // ─── سداد مورد ───
    bind('paySupConfirmBtn', 'click', function() { if (window.SuppliersModule) SuppliersModule.doPay(); });
    bind('paySupCancelBtn', 'click', function() {
      const m = document.getElementById('paySupModal');
      if (m) m.classList.add('hidden');
    });

    // ─── كشف مورد ───
    bind('supStmtCloseBtn', 'click', function() {
      const m = document.getElementById('supStmtModal');
      if (m) m.classList.add('hidden');
    });

    // ─── تعديل فاتورة ───
    bind('editInvAddLineBtn', 'click', function() { if (window.ReportsModule) ReportsModule.addLineToInvoice(); });
    bind('editInvCloseBtn', 'click', function() {
      const m = document.getElementById('editInvoiceModal');
      if (m) m.classList.add('hidden');
    });

    // ─── تنزيل PDF ───
    bind('pdfDownloadBtn', 'click', function() { if (window.ReportsModule) ReportsModule.downloadPDF(); });

    // 🆕 إصلاح تركيز المؤشر فقط عند ظهور النوافذ المنبثقة (وليس عند كل نقرة)
    const observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(mutation) {
        // رصد إضافة عناصر جديدة (مثل النوافذ المنبثقة التي تُنشأ ديناميكيًا)
        if (mutation.type === 'childList') {
          mutation.addedNodes.forEach(function(node) {
            if (node.nodeType === 1 && node.classList && node.classList.contains('modal-overlay') && !node.classList.contains('hidden')) {
              focusFirstInputIn(node);
            }
          });
        }
        // رصد تغيير الكلاسات (مثل إزالة class="hidden" من نافذة موجودة مسبقًا)
        if (mutation.type === 'attributes' && mutation.attributeName === 'class') {
          const target = mutation.target;
          if (target.classList && target.classList.contains('modal-overlay') && !target.classList.contains('hidden')) {
            focusFirstInputIn(target);
          }
        }
      });
    });
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    // ملاحظة: تمت إزالة المستمع العام للنقرات (click) لأنه كان يتسبب في نقل المؤشر بعيدًا عن الحقل الذي ينقر عليه المستخدم.
  });
})();