/* ============================================================
   app.js — التحكم في التنقل + الإقلاع + ربط الدخول/الخروج
   ============================================================ */
'use strict';

const App = {
  // ربط كل قسم بالصلاحية المطلوبة لإظهاره في القائمة
  navPerm: {
    dashboard: null,
    inventory: 'manageInventory',
    suppliers: 'manageSuppliers',
    sales: 'sell',
    txlog: ['sell', 'collectDebt', 'viewReports', 'manageExpenses', 'manageSuppliers', 'returns'],   // 📒 V20.3
    crm: ['addClient', 'manageCustomers'],
    expenses: 'manageExpenses',
    accounts: 'manageExpenses',   // 💰 V20.3
    employees: '__admin__',       // 👥 V20.3
    reports: 'viewReports',
    audit: '__admin__',
    settings: '__admin__',
    help: null                    // 📚 V20.5: للكل (كل واحد بيشوف مواضيع شغله)
  },

  applyNavPermissions: () => {
    document.querySelectorAll('.nav-item').forEach(el => {
      const page = el.dataset.page;
      const need = App.navPerm[page];
      let allowed = true;
      if (need === '__admin__') allowed = Auth.isAdmin();
      else if (Array.isArray(need)) allowed = need.some(k => Auth.hasPerm(k));
      else if (need) allowed = Auth.hasPerm(need);
      el.classList.toggle('hidden-perm', !allowed);
    });
    if (typeof Help !== 'undefined') Help.applyNav();   // 📚 V20.5
  },

  /* 🪟 V20.1: لما تنتقل لصفحة تانية، أى نافذة صغيرة مفتوحة تتقفل
     (ماعدا النوافذ الإجبارية: تغيير الرقم الافتراضى، الأمان، الخروج) */
  KEEP_POPUPS: ['pinChangeModal', 'authGateModal', 'exitBackupModal', 'exitUploadModal', 'wnModal', 'cloudLock', 'cloudProg', 'cloudReplace', 'pinRecModal', 'ownerPhoneModal'],
  closePopups: () => {
    document.querySelectorAll('body > [id]').forEach(el => {
      if (!/(Modal|Picker|Sheet|Panel)$/.test(el.id) || App.KEEP_POPUPS.includes(el.id)) return;
      if (el.id === 'calcPanel') return;   // الآلة الحاسبة بتفضل
      if (el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return;
      if (App._static && App._static.has(el.id)) el.classList.add('hidden'); else el.remove();
    });
  },

  renderPage: (pId) => {
    // 📍 V20.3: احفظ مكانك فى الشاشة اللى سايبها قبل ما تتخفى
    const PM = typeof PageMemory !== 'undefined' ? PageMemory : null;
    const came = PM ? PM.page() : '';
    if (PM) PM.save(came !== pId);
    try { App.closePopups(); } catch (_) {}
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    const pEl = document.getElementById('page-' + pId); if (pEl) pEl.classList.add('active');
    document.body.dataset.page = pId;   // 🔍 V19.5: البحث العام بيستخبى فى صفحة المبيعات (CSS)
    const nEl = document.querySelector(`.nav-item[data-page="${pId}"]`); if (nEl) nEl.classList.add('active');

    document.getElementById('printTimestamp').innerText = `تاريخ ووقت الطباعة: ${UI.dateTime(new Date().toISOString())}`;

    const map = {
      dashboard: DashboardModule, inventory: InventoryModule, sales: SalesModule, suppliers: SuppliersModule,
      crm: CRMModule, expenses: ExpensesModule,
      accounts: typeof AccountsModule !== 'undefined' ? AccountsModule : null, employees: typeof EmployeesModule !== 'undefined' ? EmployeesModule : null, reports: ReportsModule, whatsapp: (typeof WhatsAppUI !== 'undefined' ? WhatsAppUI : null),
      settings: SettingsModule, audit: AuditModule,
      ai: typeof AIUIModule !== 'undefined' ? AIUIModule : null,
      person: typeof PersonPage !== 'undefined' ? PersonPage : null,   // 👤 V16: صفحة العميل والمورد
      txlog: typeof TxLog !== 'undefined' ? TxLog : null,              // 📒 V20.3: سجل الحركات
      help: typeof HelpPage !== 'undefined' ? HelpPage : null          // 📚 V20.5: حاجات محتاج تعرفها
    };
    // 📲 V16: سبت صفحة العميل ← مربع واتساب يستخبى (إلا لو الدرج الجانبى مفتوح)
    if (pId !== 'person' && typeof WaWeb !== 'undefined' && !document.getElementById('waDrawer')) WaWeb.detach();
    if (PM) { Object.keys(map).forEach(k => PM.wrap(k, map[k])); PM._nav = true; }
    try { if (map[pId]) map[pId].render(); } finally { if (PM) PM._nav = false; }

    // 📍 V20.3: رجّعنى لنفس المكان اللى كنت فيه فى الشاشة دى — ولو أول مرة أفتحها ← من فوق
    if (PM) PM.restore(pId, came !== pId); else App.scrollTop();
  },

  // ⬆️ يرجّع كل الحاويات القابلة للتمرير لأولها
  /* ============================================================
     ⬆️ scrollTop — يرجّع الصفحة لأولها مرة واحدة بس
     ============================================================
     🐛 سبب "اهتزاز" الشاشة:
     كنت بنرجّع الصفحة لفوق 3 مرات (فوراً، وبعد 60ms، وبعد
     260ms) عشان نضمن إنها تتنفذ بعد ما الجداول ترسم. النتيجة
     إن المستخدم لو نزّل بإيده، الشاشة بتشدّه لفوق تاني وتالت —
     وده اللى بيبان كإهتزاز.

     ✅ الحل: مرة واحدة، وفى الإطار اللى بعد الرسم مباشرة
     (requestAnimationFrame). ولو المستخدم نزّل بنفسه فى
     اللحظة دى، بنسيبه — إحنا بنساعده مش بنتحكم فيه.
     ============================================================ */
  _scrollGuard: 0,
  scrollTop: () => {
    const targets = () => [
      document.scrollingElement || document.documentElement,
      document.body,
      ...document.querySelectorAll('.main-content, .page.active, #appShell')
    ].filter(Boolean);

    // لو الصفحة أصلاً فوق، مانعملش حاجة
    const already = targets().every(el => (el.scrollTop || 0) < 2);
    if (already) return;

    const stamp = ++App._scrollGuard;
    requestAnimationFrame(() => {
      if (stamp !== App._scrollGuard) return;   // رسمة أحدث سبقتنا
      try {
        targets().forEach(el => { el.scrollTop = 0; });
        window.scrollTo(0, 0);
      } catch (e) { /* تجاهل */ }
    });
  },

  // إعادة رسم الصفحة الحالية (بعد استيراد/استرجاع نسخة)
  // (الصفحة المفتوحة فعلاً — صفحة العميل مثلاً مالهاش زرار فى القايمة وكانت بترجع للوحة التحكم)
  refreshAll: () => {
    const page = document.querySelector('.page.active');
    App.renderPage(page ? page.id.replace(/^page-/, '') : 'dashboard');
  },

  /* 🔄 V20.3: تحديث من الخلفية (حركة جت من الموبايل أو التابلت) — لو فاتح نافذة أو بتكتب
     أو شاشة البيع الكبيرة مفتوحة ← نستنى لما تخلص، ومانقفلش عليك حاجة */
  _softT: null,
  _userBusy: () => {
    if (document.getElementById('posFull')) return true;
    if (typeof WindowGuard !== 'undefined' && WindowGuard.open(WindowGuard.ALL).length) return true;
    if (document.body.dataset.page === 'sales' && typeof SalesModule !== 'undefined' && SalesModule.cart && SalesModule.cart.length) return true;
    const a = document.activeElement;
    return !!(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('.page'));
  },
  refreshSoft: () => {
    clearTimeout(App._softT); App._softT = null;
    const shell = document.getElementById('appShell');
    if (shell && shell.classList.contains('hidden')) return;      // محدش داخل ← أول ما يدخل الشاشة بتترسم
    if (App._userBusy()) { App._softT = setTimeout(App.refreshSoft, 2000); return; }
    App.refreshAll();
  },

  init: () => {
    App._static = new Set(Array.from(document.querySelectorAll('body > [id]'), e => e.id));   // 🪟 نوافذ الصفحة الأصلية بتستخبى مش بتتمسح
    // ⏳ V9: متابعة مواعيد الآجل + قوالب الأحداث
    setTimeout(() => { try { if (typeof DueTracker !== 'undefined') DueTracker.start(); } catch (e) { console.warn(e); } }, 1200);
    // 🧭 V9: معالج أول تشغيل (برنامج فاضى + المدير)
    setTimeout(() => { try { if (typeof SetupWizard !== 'undefined') SetupWizard.maybeStart(); } catch (e) { console.warn(e); } }, 900);
    Core.load();
    // 🧊 V19.9.2: تثبيت تكلفة سطور الفواتير القديمة (مرة واحدة)
    try { if (typeof ProfitLedger !== 'undefined' && ProfitLedger.freezeLegacyCosts && (typeof Core.canWrite !== 'function' || Core.canWrite(true))) ProfitLedger.freezeLegacyCosts(); } catch (e) { console.warn('[freezeCost]', e); }
    // 👥 البيانات اتعاد تحميلها ← نربط الموظف الداخل بالنسخة الجديدة من حسابه
    if (typeof Auth !== 'undefined' && Auth.user) {
      const fresh = Auth.users().find(u => u.id === Auth.user.id);
      if (fresh) Auth.user = fresh;
      try { Core.get().currentUser = Auth.user.name; } catch (_) {}
    }
    document.getElementById('sidebarShowroomName').textContent = Core.get().settings.showroomName;
    document.getElementById('printShowroomName').textContent = Core.get().settings.showroomName;
    App.applyNavPermissions();

    // ☁️ V20: الربط بحساب المعرض على السيرفر (لو متربط) + قواعد الفصل
    try { if (typeof DataRepair !== 'undefined') DataRepair.run(); } catch (e) { console.warn('[Repair]', e); }   // 🩺 V20.2 (مرة واحدة)
    try { PayMethods.repairFeeMethods(); } catch (e) { console.warn('[FeeRepair]', e); }   // 🐛 V20.3 (مرة واحدة)
    try { if (typeof CloudSync !== 'undefined') CloudSync.init(); } catch (e) { console.warn('[Cloud]', e); }
    // 🔍⌨️ V10: شريط البحث الكبير + الاختصارات
    try { if (typeof GlobalSearch !== 'undefined') GlobalSearch.mount(); } catch (e) { console.warn('[GlobalSearch]', e); }
    try { if (typeof Shortcuts !== 'undefined' && !Shortcuts._inited) { Shortcuts.init(); Shortcuts._inited = true; } } catch (e) { console.warn('[Shortcuts]', e); }
    // 🔌 V16: مفتاح الربط التلقائى (الجسر) ← Electron يعرف يشغّله ولا لأ
    try { if (typeof WaWeb !== 'undefined') WaWeb.syncBridge(); } catch (e) { console.warn('[WaWeb]', e); }
    // 📶 V19.7: واتساب المعرض يشتغل فى الخلفية من أول ما البرنامج يفتح
    try { if (typeof WaWeb !== 'undefined') WaWeb.boot(); } catch (e) { console.warn('[WaWeb]', e); }

    // Enter ينفّذ زر الإجراء في نفس الكارت/النافذة
    if (!App._enterBound) {
      document.addEventListener('keydown', (e) => {
        // ⎋ Esc يقفل أعلى نافذة مفتوحة (V10: من غير ما يمسح النوافذ الثابتة من الصفحة —
        //    القديم كان بيشيلها خالص فمكانتش بتفتح تانى)
        if (e.key === 'Escape') {
          if (e.defaultPrevented) return;   // نافذة قفلت نفسها بالزرار ده ← مانقفلش اللى وراها كمان
          if (document.activeElement && document.activeElement.id === 'gsInput') return;
          if (typeof Shortcuts !== 'undefined' && Shortcuts.closeTop()) e.preventDefault();
          return;
        }

        if (e.key !== 'Enter') return;
        const t = e.target;
        if (!t || t.tagName !== 'INPUT') return;
        if (t.type === 'checkbox' || t.type === 'radio') return;
        if (t.hasAttribute('list')) return;            // حقول البحث/الاقتراحات
        if (t.id === 'pos_barcode' || t.id === 'loginPasswordInput') return; // لها معالج خاص
        const box = t.closest('.modal-box') || t.closest('.card');
        if (!box) return;
        const btn = box.querySelector('.btn-primary, .btn-success, .btn-danger');
        if (btn) { e.preventDefault(); btn.click(); }
      });
      App._enterBound = true;
    }

    document.querySelectorAll('.nav-item').forEach(el => el.onclick = () => {
      // 📍 دوسة على الشاشة وانت جواها ← ابدأها من الأول
      if (typeof PageMemory !== 'undefined' && PageMemory.page() === el.dataset.page) PageMemory.fresh(el.dataset.page);
      App.renderPage(el.dataset.page);
    });
    document.getElementById('logoutBtn').onclick = () => {
      if (typeof Auth !== 'undefined' && Auth.logout) { Auth.logout(); Core.save(); }
      if (typeof PageMemory !== 'undefined') { PageMemory.fresh('settings'); PageMemory.clear(); }
      App.fillLoginUsers();
      document.getElementById('appShell').classList.add('hidden');
      document.getElementById('loginOverlay').classList.remove('hidden');
      document.getElementById('loginPasswordInput').value = '';
    };

    // 🔗 ربط الأزرار الثابتة في index.html اللي مكانتش مربوطة بأي دالة (Systemic Bug fix)
    App.bindStaticButtons();
    App.applySavedTheme();   // 🌙 يرجّع آخر وضع اختاره المستخدم
    App.bindExitBackup();    // 🚪 تذكير النسخة الاحتياطية عند الإغلاق
    App.bindDataRescue();    // 🛟 إشعار لو اتنقلت بيانات من نسخة قديمة

    // 📲 محرّك الواتساب: يستقبل الردود ويفضّى الطابور لوحده
    if (typeof WhatsApp !== 'undefined') {
      WhatsApp.bindInbound();
      WhatsApp.start();
    }

    // افتح أول صفحة مسموح بيها
    const firstAllowed = Array.from(document.querySelectorAll('.nav-item')).find(n => !n.classList.contains('hidden-perm'));
    App.renderPage(firstAllowed ? firstAllowed.dataset.page : 'dashboard');
  },

  /* ============================================================
     🌙 نظام الوضع الليلى/النهارى — مستقل بالكامل
     ============================================================
     🐛 المشكلة اللى حصلت: كنا بننادى كائن Theme الخارجى وبعدين
     نضبط السمة بنفسنا — فالاتنين كانوا بيتعاركوا: Theme بيقلب،
     واحنا بنقلب، فالنتيجة إنه بيرجع مكانه ويقف بعد أول ضغطة.

     ✅ الحل: مصدر واحد للحقيقة (Single Source of Truth) —
     App._theme متغير داخلى هو المرجع الوحيد، والـ DOM بيتبعه.
     ما بنقراش الحالة من الـ DOM أبداً عشان مايحصلش تضارب.
     ============================================================ */
  _theme: null,   // 'dark' | 'light' — المرجع الوحيد للحالة

  setTheme: (mode) => {
    const next = (mode === 'dark') ? 'dark' : 'light';
    App._theme = next;
    const root = document.documentElement;
    const body = document.body;

    // نضبط كل الأنماط المستخدمة فى المشروع مع بعض
    root.setAttribute('data-theme', next);
    body.setAttribute('data-theme', next);
    root.classList.toggle('dark', next === 'dark');
    body.classList.toggle('dark', next === 'dark');
    root.classList.toggle('light', next === 'light');
    body.classList.toggle('light', next === 'light');

    // نحفظ فى كل المفاتيح المحتملة عشان أى ملف ثيم تانى يقرا نفس القيمة
    try {
      localStorage.setItem('egycode_theme', next);
      localStorage.setItem('theme', next);
    } catch (e) { /* تجاهل */ }

    // نحدّث شكل الزرار
    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.textContent = next === 'dark' ? '☀️' : '🌙';
      btn.title = next === 'dark' ? 'التبديل للوضع النهارى' : 'التبديل للوضع الليلى';
    }
    return next;
  },

  toggleTheme: () => App.setTheme(App._theme === 'dark' ? 'light' : 'dark'),

  // يطبّق الوضع المحفوظ عند بدء التشغيل
  applySavedTheme: () => {
    let saved = null;
    try { saved = localStorage.getItem('egycode_theme') || localStorage.getItem('theme'); } catch (e) { /* تجاهل */ }
    if (saved !== 'dark' && saved !== 'light') {
      // مفيش اختيار محفوظ: نقرا الحالة الحالية من الصفحة مرة واحدة بس
      saved = (document.documentElement.getAttribute('data-theme') === 'dark'
            || document.documentElement.classList.contains('dark')) ? 'dark' : 'light';
    }
    App.setTheme(saved);
  },

  /* ============================================================
     🛟 bindDataRescue — إشعار نقل بيانات نسخة قديمة
     ============================================================
     لو العميل كان شغّال نسخة قديمة باسم مختلف، البرنامج بينقل
     بياناته تلقائياً عند أول تشغيل. بنبلّغه عشان يطمن ويراجع.
     ============================================================ */
  bindDataRescue: () => {
    if (!window.egycode || typeof window.egycode.onDataRescued !== 'function') return;
    window.egycode.onDataRescued((info) => {
      const old = document.getElementById('rescueModal');
      if (old) old.remove();
      const m = document.createElement('div');
      m.id = 'rescueModal';
      m.className = 'modal-overlay';
      m.style.zIndex = '2147483646';
      m.innerHTML = `
        <div class="login-card" style="max-width:470px;text-align:right;">
          <div style="text-align:center;margin-bottom:14px;">
            <div style="font-size:44px;">🛟</div>
            <h3 style="font-size:19px;font-weight:900;margin:6px 0 4px;">تم استرجاع بياناتك</h3>
            <div style="font-size:13px;color:var(--text-secondary);line-height:1.8;">
              لقينا بيانات نسخة سابقة على الجهاز ونقلناها للنسخة الجديدة.
            </div>
          </div>
          <div style="background:var(--bg-elevated);padding:12px 14px;border-radius:9px;font-size:12px;line-height:1.9;margin-bottom:12px;">
            📁 <strong>المصدر:</strong><br>
            <code style="font-size:10.5px;direction:ltr;display:block;word-break:break-all;">${UI.esc(info.from || '')}</code>
          </div>
          <div style="background:#FFF4E5;border:1px solid #f59e0b;border-radius:9px;padding:11px 13px;font-size:12.5px;color:#92400e;line-height:1.8;margin-bottom:12px;">
            ⚠️ راجع بياناتك (العملاء والفواتير والأرصدة) وتأكد إنها كاملة،
            وبعدها خد <strong>نسخة احتياطية</strong> فوراً.
          </div>
          <button class="btn btn-primary w-full" onclick="document.getElementById('rescueModal').remove();">
            تمام — هراجع البيانات
          </button>
        </div>`;
      document.body.appendChild(m);
    });
  },

  /* ============================================================
     🚪 bindExitBackup — رسالة النسخة الاحتياطية عند إغلاق البرنامج
     ============================================================
     main.js بيعترض الإغلاق ويبعتلنا إشارة، فنعرض رسالة بزرارين:
     • "💾 نسخة احتياطية" → ينادى دالة النسخ (وبعدها يقفل)
     • "لاحقاً" → يقفل على طول
     الإغلاق بيتم عن طريق egycode.confirmClose() اللى بيرفع القفل
     فى main. لو الإعداد متقفل من الإعدادات، بنقفل فوراً.
     ============================================================ */
  bindExitBackup: () => {
    if (!window.egycode || typeof window.egycode.onCloseRequested !== 'function') return;
    window.egycode.onCloseRequested(async () => {
      if (App._closing) return;
      App._closing = true;
      try { if (window.egycode.closeAck) await window.egycode.closeAck(); } catch (_) {}   // 🚪 V20.2.1: main يستنانا
      try { Core.flush(); } catch (e) { /* نضمن حفظ آخر تعديل قبل أى حاجة */ }
      try { await App.uploadBeforeExit(); } catch (_) {}
      App._closing = false;
      const ask = Core.get()?.settings?.askBackupOnExit !== false;
      if (!ask) return App.doExit();
      App.showExitBackupModal();
    });
  },

  /* ☁️ V20.2.1: رفع فورى قبل القفل — شريط صغير «بنرفع آخر التعديلات…» (8 ثوانى بالكتير) */
  uploadBeforeExit: async () => {
    if (typeof CloudSync === 'undefined' || !CloudSync.flushBeforeExit || !CloudSync.linked()) return null;
    const m = document.createElement('div');
    m.id = 'exitUploadModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '2147483647';
    m.innerHTML = `<div class="login-card" style="max-width:380px;text-align:center;">
        <div style="font-size:40px;">☁️</div>
        <div style="font-size:16px;font-weight:900;margin:6px 0 4px;">بنرفع آخر التعديلات للموبايل…</div>
        <div style="font-size:12.5px;color:var(--text-secondary);">ثوانى وهيقفل — لو النت فاصل هتترفع أول ما تفتح البرنامج تانى</div>
      </div>`;
    document.body.appendChild(m);
    try { return await CloudSync.flushBeforeExit(8000); }
    finally { m.remove(); }
  },

  doExit: () => {
    try { Core.flush(); } catch (e) { /* تجاهل */ }
    document.getElementById('exitBackupModal')?.remove();
    if (window.egycode && window.egycode.confirmClose) window.egycode.confirmClose();
    else window.close();
  },

  showExitBackupModal: () => {
    const old = document.getElementById('exitBackupModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'exitBackupModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '2147483647';
    modal.innerHTML = `
      <div class="login-card" style="max-width:460px;text-align:right;">
        <div style="text-align:center;margin-bottom:16px;">
          <div style="font-size:44px;">💾</div>
          <h3 style="font-size:20px;font-weight:900;margin:6px 0 4px;">قبل ما تقفل البرنامج</h3>
          <div style="font-size:13px;color:var(--text-secondary);line-height:1.7;">
            تحب تاخد نسخة احتياطية من بياناتك؟<br>
            <span style="font-size:11px;">دقيقة دلوقتى بتوفر عليك يوم شغل لو حصل أى مشكلة</span>
          </div>
        </div>
        <button class="btn w-full mb-2" style="background:#16a34a;color:#fff;border:none;font-weight:900;font-size:16px;padding:14px;"
                onclick="App.exitWithBackup()">💾 نسخة احتياطية</button>
        <button class="btn btn-secondary w-full" style="font-weight:800;font-size:15px;padding:12px;"
                onclick="App.doExit()">لاحقاً</button>
      </div>`;
    document.body.appendChild(modal);
  },

  // ينادى دالة النسخ (باختيار الجهاز/اللينك) وبعد ما تخلص يقفل
  exitWithBackup: () => {
    document.getElementById('exitBackupModal')?.remove();
    if (typeof SettingsModule !== 'undefined' && SettingsModule.startBackup) {
      SettingsModule.startBackup(() => App.doExit());
    } else {
      Core.exportFile();
      setTimeout(() => App.doExit(), 900);
    }
  },

  // يربط كل زرار ثابت بدالته الصحيحة + أي زرار إلغاء/إغلاق بإخفاء نافذته
  bindStaticButtons: () => {
    const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
    const hide = (modalId) => () => document.getElementById(modalId)?.classList.add('hidden');

    // أزرار الحفظ/التأكيد
    bind('editCustSaveBtn', () => CRMModule.saveEdit());
    bind('qcSaveBtn', () => SalesModule.saveQuickCustomer());
    bind('editInvSaveBtn', () => InventoryModule.saveEdit());
    bind('editExpSaveBtn', () => (typeof ExpensesModule !== 'undefined') && ExpensesModule.saveEdit());
    bind('paySupConfirmBtn', () => SuppliersModule.doPay());
    bind('waSendBtn', () => UI.whatsappSend());

    // أزرار الإلغاء والإغلاق (تخفي نافذتها)
    bind('qcCancelBtn', hide('quickCustomerModal'));
    bind('editCustCancelBtn', hide('editCustModal'));
    bind('waCancelBtn', hide('waModal'));
    bind('collectCancelBtn', hide('collectDebtModal'));
    bind('custStmtCloseBtn', hide('custStmtModal'));
    bind('editInvCancelBtn', hide('editInvModal'));
    bind('editInvCloseBtn', hide('editInvModal'));
    bind('editExpCancelBtn', hide('editExpModal'));
    bind('paySupCancelBtn', hide('paySupModal'));
    bind('supStmtCloseBtn', hide('suppStmtModal'));
    bind('actCloseBtn', () => License.hideActivation());   // 🐛 كان بيدوّر على activationModal وهو مش موجود

    // 🌙 زرار تبديل الوضع الليلى/النهارى
    bind('themeToggleBtn', () => App.toggleTheme());
  }
};

/* 👥 V9: شاشة الدخول بتعرض أسماء الموظفين، وكل واحد برقمه السرى */
App.fillLoginUsers = () => {
  const sel = document.getElementById('loginUserSelect');
  if (!sel || typeof Auth === 'undefined' || !Auth.loginOptionsHTML) return;
  const prev = sel.value;
  sel.innerHTML = Auth.loginOptionsHTML();
  if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
  const lbl = sel.closest('.login-field')?.querySelector('.form-label');
  if (lbl) lbl.textContent = 'الموظف';
  const passLbl = document.getElementById('loginPasswordInput')?.closest('.login-field')?.querySelector('.form-label');
  if (passLbl) passLbl.textContent = 'الرقم السرى';
};

document.getElementById('loginBtn').onclick = () => {
  Core.load();
  const userId = document.getElementById('loginUserSelect').value;
  const pass = document.getElementById('loginPasswordInput').value;
  if (Auth.login(userId, pass)) {
    Core.save();
    document.getElementById('loginOverlay').classList.add('hidden');
    document.getElementById('appShell').classList.remove('hidden');
    App.init();
    // 🆘 V20.0.1: رقم موبايل صاحب المعرض (للطوارئ) — إجبارى للمدير
    setTimeout(() => { try { PinRecovery.requireOwnerPhone(); } catch (_) {} }, 900);
  } else UI.toast((Auth._lastLock ? Auth.lockMsg(Auth._lastLock) : 'الرقم السرى غلط') + ' — لو نسيته: «نسيت الرقم السرى؟» تحت الزرار', 'error');
};

// 🚀 إخفاء Splash Screen بطريقة آمنة (مع timeout fallback)
function hideSplash(reason) {
  const splash = document.getElementById('appSplash');
  if (!splash) return;
  console.log('[Splash] Hiding:', reason || 'app ready');
  splash.classList.add('hidden');
  setTimeout(() => { try { splash.remove(); } catch(e){} }, 500);
}

// ⏰ Safety net: لو الإقلاع تعلق لأي سبب، الـ Splash يختفي بعد 10 ثواني max
const splashTimeout = setTimeout(() => {
  hideSplash('timeout (10s)');
  console.warn('[Splash] Forced hide after 10s timeout — boot may be slow');
}, 10000);

/* ============================================================
   🔑 bindActivationButtons — ربط أزرار شاشة التفعيل
   ============================================================
   🐛 الباج: أزرار شاشة التفعيل كانت بتتربط جوه App.init()،
   ودى مابتشتغلش غير بعد تسجيل الدخول. لكن شاشة التفعيل بتظهر
   قبل الدخول أصلاً — فالزرار كان مش بيستجيب خالص.

   الحل: نربطهم أول ما الصفحة تجهز، مستقلين تماماً عن الدخول.
   ============================================================ */
function bindActivationButtons() {
  const activateBtn = document.getElementById('actActivateBtn');
  if (activateBtn) activateBtn.onclick = () => License.tryActivate();

  const copyBtn = document.getElementById('actCopyBtn');
  if (copyBtn) copyBtn.onclick = () => License.copyFingerprint();

  const closeBtn = document.getElementById('actCloseBtn');
  if (closeBtn) closeBtn.onclick = () => License.hideActivation();

  const tokenInput = document.getElementById('actTokenInput');
  if (tokenInput) {
    // ⌨️ Ctrl+Enter من خانة الكود = تفعيل مباشر
    tokenInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        License.tryActivate();
      }
    });
    // 🧹 تنظيف الكود الملصوق: الواتساب بيضيف مسافات وأسطر ورموز اتجاه
    tokenInput.addEventListener('paste', () => {
      setTimeout(() => {
        tokenInput.value = tokenInput.value.replace(/[\s\u200f\u200e]+/g, '').trim();
      }, 10);
    });
  }
  console.log('[Boot] Activation buttons bound ✓');
}

// نربطهم فوراً — مستقلين عن أى حاجة تانية
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bindActivationButtons);
} else {
  bindActivationButtons();
}

window.addEventListener('DOMContentLoaded', async () => {
  console.log('[Boot] DOMContentLoaded - starting');
  try {
    console.log('[Boot] Loading Core...');
    Core.load();
    console.log('[Boot] Core loaded ✓');
    App.fillLoginUsers();   // 👥 أسماء الموظفين فى شاشة الدخول

    // 🔧 إعداد Modal Controls (ESC + Backdrop + X button) - مرة واحدة
    if (typeof UI !== 'undefined' && UI.setupModalControls) {
      UI.setupModalControls();
      console.log('[Boot] Modal controls ready ✓');
    }

    // 🚀 Migration للموردين Ledger (يشتغل مرة واحدة)
    console.log('[Boot] Checking Suppliers Ledger migration...');
    if (typeof SuppliersLedger !== 'undefined') {
      const result = SuppliersLedger.migrate();
      if (result.migrated) {
        console.log('[Boot] ✓ Suppliers Ledger migrated:', result);
        Core.save();
      } else {
        console.log('[Boot] Suppliers Ledger already migrated');
      }
    }

    // 🩹 V9: إصلاح أول فاتورة آجل اللى كانت بتتحسب مرتين فى V8 (مرة واحدة)
    try {
      if (typeof ContactLedger !== 'undefined' && ContactLedger.repairFirstSaleDouble) {
        const n = ContactLedger.repairFirstSaleDouble();
        if (n) setTimeout(() => UI.toast(`🩹 اتصلّح حساب ${n} عميل كان أول فاتورة آجل ليهم متسجّلة مرتين — التفاصيل فى سجل المراجعة`, 'warning'), 2500);
      }
    } catch (e) { console.warn('[Boot] repairFirstSaleDouble', e); }

    console.log('[Boot] Booting License...');
    await License.boot();
    console.log('[Boot] License booted ✓');
    bindActivationButtons();   // 🔁 تأكيد بعد الإقلاع (لو الشاشة اترسمت من جديد)

    // 🚀 نجح الإقلاع - نخفي الـ Splash ونلغي الـ timeout
    clearTimeout(splashTimeout);
    hideSplash('boot success');
    console.log('[Boot] Application ready ✓');
  } catch (err) {
    // إخفاء الـ Splash لو فيه خطأ عشان رسالة الخطأ تظهر
    clearTimeout(splashTimeout);
    hideSplash('boot error');

    console.error('[Boot] Error:', err);

    // عشان لو حصل أي خطأ نشوفه على الشاشة بدل ما تفضل بيضا
    document.body.innerHTML = '<div style="padding:40px;font-family:Arial,sans-serif;direction:rtl;text-align:right;background:#fef2f2;color:#991b1b;min-height:100vh;">' +
      '<h2>⚠️ خطأ أثناء إقلاع النظام</h2>' +
      '<p><strong>الخطأ:</strong> ' + (err.message || err) + '</p>' +
      '<pre style="background:#fff;padding:15px;border-radius:8px;overflow:auto;font-size:12px;">' + (err.stack || '') + '</pre>' +
      '<p style="margin-top:20px;color:#666;">ابعت screenshot للخطأ ده لدعم EGYCODE</p>' +
      '</div>';
  }
});

