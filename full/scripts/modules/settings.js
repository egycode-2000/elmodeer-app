/* ============================================================
   settings.js — الإعدادات: الصلاحيات + الفئات + النسخ الاحتياطي
   ============================================================ */
'use strict';

const SettingsModule = {
  render: () => {
    const S = Core.get();
    const isAdmin = Auth.isAdmin();

    if (!isAdmin) {
      document.getElementById('page-settings').innerHTML = '<div class="card text-center text-red-500 font-bold py-6">الإعدادات متاحة للمدير العام فقط</div>';
      return;
    }

    /* صلاحيات المساعد */
    let permRows = '';
    Auth.catalog.forEach(p => {
      const on = !!S.settings.permissions[p.key];
      permRows += `
        <div class="perm-row">
          <div class="perm-info"><span class="perm-name">${p.name}</span><span class="perm-desc">${p.desc}</span></div>
          <label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="SettingsModule.togglePerm('${p.key}', this.checked)"><span class="slider"></span></label>
        </div>`;
    });

    /* الفئات مع زر تعديل لكل فئة */
    let cats = '';
    S.settings.categories.forEach((c, i) => {
      if (c === Core.SUPPLIER_TYPE) return;   // 🚚 الموردين نوع ثابت مش فئة
      cats += `<div class="flex items-center gap-2 bg-gold-dim rounded-lg px-3 py-2" style="background:var(--gold-dim)">
        <span class="font-bold" style="color:var(--gold)">${UI.esc(c)}</span>
        <button class="text-blue-600 text-sm font-bold" onclick="SettingsModule.editC(${i})">✏️</button>
        <button class="text-red-600 text-sm font-bold" onclick="SettingsModule.rmC(${i})">✖</button>
      </div>`;
    });

    /* النسخ التلقائية */
    const snaps = Core.getSnapshots();
    let snapRows = '';
    snaps.forEach((s, i) => {
      snapRows += `<tr><td>${UI.dateTime(s.date)}</td><td class="hide-print"><button class="btn btn-secondary btn-sm" onclick="SettingsModule.restore(${i})">↩️ استرجاع لهذه النسخة</button></td></tr>`;
    });

    document.getElementById('page-settings').innerHTML = `
      ${typeof SpaceGuard !== 'undefined' ? SpaceGuard.settingsHTML() : ''}
      ${typeof PinRecovery !== 'undefined' && Auth.isAdmin && Auth.isAdmin() ? PinRecovery.settingsHTML() : ''}
      ${typeof CloudUI !== 'undefined' ? CloudUI.settingsCard() : ''}
      <div class="card" style="border:2px solid var(--gold);">
        <h3 class="card-title" style="color:var(--gold);border-bottom-color:var(--gold);">🩺 فحص النسخة</h3>
        <p class="text-sm text-gray-500 mb-3">لو البرنامج بيشتغل بشكل مختلف عن المتوقع، الفحص ده بيقولك أي ملف ناقص أو ميزة مش شغالة — وتبعت التقرير لـ EGYCODE.</p>
        <button class="btn btn-primary" onclick="VersionCheck.show()">افحص النسخة دلوقتي</button>
      </div>

      <div class="card">
        <h3 class="card-title">🖥️ حجم العرض (كثافة الواجهة)</h3>
        <p class="text-sm text-gray-500 mb-4">اختر الحجم اللي يناسب شاشتك. التغيير فوري ويُحفظ تلقائياً.</p>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
          <button class="btn ${Density.get() === 'compact' ? 'btn-primary' : 'btn-secondary'}" onclick="Density.set('compact');SettingsModule.render()">📱 صغير (Compact)</button>
          <button class="btn ${Density.get() === 'normal' ? 'btn-primary' : 'btn-secondary'}" onclick="Density.set('normal');SettingsModule.render()">💻 متوسط (Normal)</button>
          <button class="btn ${Density.get() === 'comfortable' ? 'btn-primary' : 'btn-secondary'}" onclick="Density.set('comfortable');SettingsModule.render()">🖥️ كبير (Comfortable)</button>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">🪟 النوافذ والتنقّل</h3>
        <p class="text-sm text-gray-500 mb-3">طريقة قفل النوافذ والرجوع بين الشاشات.</p>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">👆 القفل بالضغط برّه النافذة</span><span class="perm-desc">دوسة برّه النافذة بتقفلها. لو كتبت فيها حاجة لسه مااتحفظتش بيسألك الأول. نوافذ الدخول وكود المدير مابتتقفلش كده.</span></div>
          <label class="toggle-switch"><input type="checkbox" id="set_outsideClose" ${WindowGuard.enabled() ? 'checked' : ''} onchange="WindowGuard.setEnabled(this.checked);UI.toast('✅ اتحفظ','success')"><span class="slider"></span></label></div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">📍 ارجع لنفس المكان</span><span class="perm-desc">لما تسيب شاشة وترجعلها تلاقى نفسك فى نفس المكان والتبويب. دوسة تانية على اسم الشاشة فى القايمة بتبدأها من الأول.</span></div>
          <label class="toggle-switch"><input type="checkbox" id="set_keepPlace" ${PageMemory.enabled() ? 'checked' : ''} onchange="PageMemory.setEnabled(this.checked);UI.toast('✅ اتحفظ','success')"><span class="slider"></span></label></div>
      </div>

      ${typeof HelpPage !== 'undefined' ? HelpPage.settingsCard() : ''}

      <div class="card">
        <h3 class="card-title">🔢 لغة كتابة الأرقام</h3>
        <p class="text-sm text-gray-500 mb-3">كل مكان ليه اختياره لوحده.</p>
        ${(() => { const seg = (on, a, b, fa, fb) => `<div class="pp-segs"><button class="pp-seg ${on === 'ar' ? 'on' : ''}" onclick="${fa}">${a}</button><button class="pp-seg ${on === 'en' ? 'on' : ''}" onclick="${fb}">${b}</button></div>`;
          const sd = typeof StatementBook !== 'undefined' ? StatementBook.prefs().digits : 'ar';
          return `
        <div class="perm-row"><div class="perm-info"><span class="perm-name">🖥️ أرقام البرنامج</span><span class="perm-desc">الشاشات والتقارير — الافتراضى إنجليزى 123. الخانات اللى بتكتب فيها والباركود والموبايل بيفضلوا إنجليزى.</span></div>
          ${seg(Locale.get(), '١٢٣ عربى', '123 إنجليزى', "Locale.set('ar')", "Locale.set('en')")}</div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">📒 أرقام كشف الحساب</span><span class="perm-desc">اللى بيتطبع ويتحفظ PDF ويتبعت واتساب — الافتراضى عربى ١٢٣ (رقم الموبايل بيفضل إنجليزى)</span></div>
          ${seg(sd, '١٢٣ عربى', '123 إنجليزى', "StatementBook.setPrefs({digits:'ar'});SettingsModule.render()", "StatementBook.setPrefs({digits:'en'});SettingsModule.render()")}</div>`; })()}
      </div>

      ${typeof UpdaterUI !== 'undefined' ? UpdaterUI.settingsHTML() : ''}
      ${typeof WhatsNew !== 'undefined' ? `<div class="card" style="display:flex;align-items:center;gap:12px;">
        <div style="flex:1"><h3 class="card-title" style="margin:0">📣 الجديد فى التحديثات</h3><p class="text-sm text-gray-500" style="margin:4px 0 0">كل اللى اتغيّر فى البرنامج صفحة صفحة (آخر تحديث: ${WhatsNew.latest()})</p></div>
        <button class="btn btn-primary" onclick="WhatsNew.history()">📣 اعرض</button></div>` : ''}

      ${(typeof InvoiceEdit !== 'undefined' && Auth.isAdmin()) ? `<div class="card">
        <h3 class="card-title">🔐 كود تعديل الفواتير</h3>
        <p class="text-sm text-gray-500 mb-3">زرار "✏️ تعديل فاتورة" بيطلب الكود ده. التعديل بيتسجّل (مين • إمتى • كان إيه وبقى إيه • السبب).</p>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">الكود</span><span class="perm-desc">${InvoiceEdit.hasCode() ? '✅ متعمل — تغييره بيطلب الكود القديم' : '⚠️ لسه ماتعملش — هيتطلب أول مرة تدوس تعديل'}</span></div>
          <button class="btn btn-secondary btn-sm" onclick="InvEditUI.changeCode()">${InvoiceEdit.hasCode() ? '🔁 غيّر الكود' : '➕ اعمل الكود'}</button></div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">📲 بعد التعديل</span><span class="perm-desc">لو الفاتورة كانت اتبعتت للعميل، يسألك تبعتله التصحيح</span></div>
          <label class="toggle-switch"><input type="checkbox" ${Core.get().settings.invEditAskSend !== false ? 'checked' : ''} onchange="Core.get().settings.invEditAskSend=this.checked;Core.save();"><span class="slider"></span></label></div>
      </div>` : ''}

      <div class="card">
        <h3 class="card-title">🛡️ دقة الأرقام وشاشة البيع</h3>
        <p class="text-sm text-gray-500 mb-3">حماية من غلطة الكتابة: رقم زيادة أو علامة عشرية وقعت.</p>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">⚠️ تنبيه الرقم الشاذ</span><span class="perm-desc">فى فاتورة الشراء: لو الكمية أو السعر بعيد عن آخر مرة بالقدر ده، البرنامج يحمّر السطر ويسألك قبل الحفظ</span></div>
          <select class="form-select" style="width:auto;" onchange="NumField.setFactor(this.value);UI.toast('✅ اتحفظ','success')">
            ${[3, 5, 10, 20].map(f => `<option value="${f}" ${NumField.factor() === f ? 'selected' : ''}>${f} أضعاف${f === 5 ? ' (الافتراضى)' : ''}</option>`).join('')}</select></div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">🧾 شكل شاشة البيع</span><span class="perm-desc">الجديد: العميل فوق ← حسابات الفاتورة ← الأصناف بعرض الشاشة • القديم: الأصناف يمين والتحصيل شمال</span></div>
          <select class="form-select" style="width:auto;" onchange="Core.get().settings.posLayout=this.value;Core.save();UI.toast('✅ اتحفظ — افتح شاشة البيع','success')">
            <option value="stack" ${(Core.get().settings.posLayout || 'stack') === 'stack' ? 'selected' : ''}>الجديد (العميل ← الأصناف ← الدفع)</option>
            <option value="classic" ${Core.get().settings.posLayout === 'classic' ? 'selected' : ''}>القديم (عمودين)</option></select></div>
        <div class="perm-row"><div class="perm-info"><span class="perm-name">🧮 زرار الآلة الحاسبة</span><span class="perm-desc">زرار دائرى ثابت تحت على الشمال فى كل الشاشات — وبيفتح كمان بزرار F9</span></div>
          <label class="toggle-switch"><input type="checkbox" ${Calc.enabled() ? 'checked' : ''} onchange="Calc.setEnabled(this.checked)"><span class="slider"></span></label></div>
      </div>

      ${SettingsModule._usersCard()}

      <div class="card">
        <h3 class="card-title">🏷️ فئات العملاء</h3>
        <div class="flex flex-wrap gap-2 mb-4">${cats || '<span class="text-gray-400">لا توجد فئات</span>'}</div>
        <div class="flex gap-2">
          <input type="text" id="set_cat" class="form-input" placeholder="اكتب اسم فئة جديدة">
          <button class="btn btn-primary" onclick="SettingsModule.addC()">إضافة فئة</button>
        </div>
      </div>

      <div class="card" style="border:2px solid var(--gold);">
        <h3 class="card-title" style="color:var(--gold);border-bottom-color:var(--gold);">🎨 ترويسة الرسائل (هوية المعرض)</h3>
        <p class="text-sm text-gray-500 mb-4">الترويسة دي بتتحط <strong>تلقائياً على كل رسالة</strong> بتخرج من البرنامج — فواتير، كشوف، تذكيرات، إيصالات. العميل يعرف مين اللي بيكلمه من أول سطر.</p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div class="perm-row">
              <div class="perm-info"><span class="perm-name">تفعيل الترويسة</span></div>
              <label class="toggle-switch"><input type="checkbox" ${Brand.cfg().enabled ? 'checked' : ''} onchange="SettingsModule.setBrand({enabled:this.checked})"><span class="slider"></span></label>
            </div>

            <div class="grid grid-cols-2 gap-2 mt-3">
              <div>
                <label class="form-label">الرمز</label>
                <input type="text" class="form-input" maxlength="4" style="text-align:center;font-size:20px;"
                       value="${UI.esc(Brand.cfg().icon)}" onchange="SettingsModule.setBrand({icon:this.value})">
              </div>
              <div>
                <label class="form-label">الشكل</label>
                <select class="form-select" onchange="SettingsModule.setBrand({style:this.value})">
                  <option value="lines" ${Brand.cfg().style === 'lines' ? 'selected' : ''}>خطوط</option>
                  <option value="frame" ${Brand.cfg().style === 'frame' ? 'selected' : ''}>إطار</option>
                  <option value="minimal" ${Brand.cfg().style === 'minimal' ? 'selected' : ''}>بسيط</option>
                </select>
              </div>
            </div>

            <div class="mt-3">
              <label class="form-label">سطر تعريفي (اختياري)</label>
              <input type="text" class="form-input" placeholder="مثال: أجود الأحذية بأفضل الأسعار"
                     value="${UI.esc(Brand.cfg().tagline)}" onchange="SettingsModule.setBrand({tagline:this.value})">
            </div>

            <div class="mt-3">
              <label class="form-label">رقم المعرض</label>
              <input type="text" class="form-input" placeholder="01000000000" style="direction:ltr;text-align:left;"
                     value="${UI.esc(Brand.cfg().phone)}" onchange="SettingsModule.setBrand({phone:this.value})">
            </div>

            <div class="mt-3">
              <label class="form-label">العنوان</label>
              <input type="text" class="form-input" placeholder="طنطا — شارع الجيش"
                     value="${UI.esc(Brand.cfg().address)}" onchange="SettingsModule.setBrand({address:this.value})">
            </div>

            <div class="perm-row mt-3">
              <div class="perm-info"><span class="perm-name">إظهار رقم المعرض</span></div>
              <label class="toggle-switch"><input type="checkbox" ${Brand.cfg().showPhone ? 'checked' : ''} onchange="SettingsModule.setBrand({showPhone:this.checked})"><span class="slider"></span></label>
            </div>
            <div class="perm-row">
              <div class="perm-info"><span class="perm-name">إظهار العنوان</span></div>
              <label class="toggle-switch"><input type="checkbox" ${Brand.cfg().showAddress ? 'checked' : ''} onchange="SettingsModule.setBrand({showAddress:this.checked})"><span class="slider"></span></label>
            </div>

          </div>

          <div>
            <label class="form-label">المعاينة (زي ما العميل هيشوفها)</label>
            <div style="background:#EFEAE2;border-radius:10px;padding:14px;min-height:330px;">
              <div style="background:#D9FDD3;border-radius:8px 8px 2px 8px;padding:11px 13px;box-shadow:0 1px 1px rgba(0,0,0,.1);">
                <pre id="set_brand_preview" style="margin:0;font-family:inherit;font-size:12.5px;line-height:1.75;white-space:pre-wrap;color:#111B21;">${UI.esc(Brand.preview())}</pre>
              </div>
            </div>
            <div style="font-size:11px;color:var(--text-secondary);margin-top:8px;line-height:1.8;">
              💡 النص بين نجمتين *كده* بيطلع غامق، وبين شرطتين _كده_ بيطلع مائل.
            </div>
          </div>
        </div>
      </div>

      ${SettingsModule._returnCard()}

      ${typeof SendKit !== 'undefined' ? SendKit.settingsHTML() : ''}
      <div class="card" style="border:2px solid #25D366;">
        <h3 class="card-title" style="color:#128C7E;border-bottom-color:#25D366;">🧾 شكل الفاتورة اللي توصل للعميل (الكلام)</h3>
        <p class="text-sm text-gray-500 mb-3">ده نص الرسالة اللي بتتبعت واتساب. عدّل فيه زي ما تحب — المتغيّرات اللي بين الأقواس بتتبدل تلقائياً ببيانات الفاتورة.</p>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="form-label">القالب</label>
            ${(typeof MsgVars !== 'undefined') ? MsgVars.chipsHTML('set_inv_tpl', InvoiceTemplate.VARS.filter(([v]) => v !== '{footer}')) : ''}
            <textarea id="set_inv_tpl" class="form-input" rows="18" spellcheck="false"
              style="font-family:monospace;font-size:12px;line-height:1.8;"
              oninput="SettingsModule.previewInvoice()">${UI.esc(InvoiceTemplate.get())}</textarea>
            <div class="flex gap-2 mt-2">
              <button class="btn btn-primary btn-sm" onclick="SettingsModule.saveInvoiceTpl()">💾 حفظ القالب</button>
              <button class="btn btn-secondary btn-sm" onclick="SettingsModule.resetInvoiceTpl()">↩️ رجّع الافتراضي</button>
            </div>
          </div>

          <div>
            <label class="form-label">المعاينة (زي ما العميل هيشوفها)</label>
            <div style="background:#EFEAE2;border-radius:10px;padding:14px;min-height:340px;">
              <div style="background:#D9FDD3;border-radius:8px 8px 2px 8px;padding:11px 13px;box-shadow:0 1px 1px rgba(0,0,0,.1);">
                <pre id="set_inv_preview" style="margin:0;font-family:inherit;font-size:12.5px;line-height:1.75;white-space:pre-wrap;color:#111B21;">${UI.esc(InvoiceTemplate.preview())}</pre>
              </div>
            </div>
          </div>
        </div>

      </div>

      <div class="card" style="border:2px solid #0ea5e9;">
        <h3 class="card-title" style="color:#0ea5e9;border-bottom-color:#0ea5e9;">💳 طرق التحصيل والخزن</h3>
        <p class="text-sm text-gray-500 mb-4">كل طريقة تحصيل ليها حساب مستقل برصيد خاص. فعّل اللي بتستخدمه، وعطّل الباقي — هيظهر تلقائياً في البيع والتحصيل والسداد والمرتجعات والتقارير. الكاش حساب أساسي لا يمكن تعطيله.</p>
        ${PayMethods.all().map(m => `
          <div class="perm-row">
            <div class="perm-info">
              <span class="perm-name">${m.icon} ${UI.esc(m.name)} ${m.system ? '<span class="badge badge-gold" style="font-size:9px;">أساسي</span>' : ''}</span>
              <span class="perm-desc">الرصيد الحالي: <strong>${UI.cur(PayMethods.getBalance(m.id))}</strong>${m.id !== 'cash' ? ` • <a href="#" onclick="event.preventDefault();SettingsModule.feeDialog('${m.id}')" style="color:#0ea5e9;font-weight:800;">💸 الرسوم: ${PayMethods.feeCfg(m.id) ? `${PayMethods.feeCfg(m.id).pct}% ${PayMethods.feeCfg(m.id).payer === 'customer' ? '(على العميل)' : '(على المعرض)'}` : 'مفيش'}</a>` : ''}</span>
            </div>
            <div class="flex items-center gap-2">
              <button class="text-blue-600 text-sm font-bold" onclick="SettingsModule.renamePayMethod('${m.id}')">✏️</button>
              ${(!m.system && !m.active && Math.abs(PayMethods.getBalance(m.id)) < 0.01) ? `<button class="text-red-600 text-sm font-bold" onclick="SettingsModule.removePayMethod('${m.id}')">🗑️</button>` : ''}
              <label class="toggle-switch"><input type="checkbox" ${m.active ? 'checked' : ''} ${m.system ? 'disabled' : ''} onchange="SettingsModule.togglePayMethod('${m.id}', this.checked)"><span class="slider"></span></label>
            </div>
          </div>`).join('')}
        <div class="flex gap-2 mt-4">
          <input type="text" id="set_paymethod_icon" class="form-input" placeholder="💳" style="width:70px;text-align:center;" maxlength="4">
          <input type="text" id="set_paymethod_name" class="form-input" placeholder="اسم طريقة جديدة (مثلاً: حساب بنكي CIB)">
          <button class="btn btn-primary" onclick="SettingsModule.addPayMethod()">إضافة طريقة</button>
        </div>

        <h4 class="font-bold mt-6 mb-2" style="font-size:14px;">📋 نطاق إقفال اليومية</h4>
        <p class="text-sm text-gray-500 mb-3">اختار الإقفال اليومي/الشهري في التقارير يشمل إيه: كل الحسابات (كاش + محافظ + إنستا باي) ولا الكاش بس هو اللي بيتعدّ.</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button class="btn ${(S.settings.closingScope || 'all') === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="SettingsModule.setClosingScope('all')">💳 كل الحسابات</button>
          <button class="btn ${S.settings.closingScope === 'cashOnly' ? 'btn-primary' : 'btn-secondary'}" onclick="SettingsModule.setClosingScope('cashOnly')">💵 الكاش فقط</button>
        </div>

        <h4 class="font-bold mt-6 mb-2" style="font-size:14px;">➕ بنود الإيداع</h4>
        <div class="perm-row" id="set_depositRow">
          <div class="perm-info">
            <span class="perm-name">يسألك «الإيداع ده إيه؟» مع كل إيداع</span>
            <span class="perm-desc">من صاحب المعرض (بيزوّد رأس المال) • رصيد أول المدة • إيراد تانى (بيزوّد الربح) • فلوس لازم ترجع. لو مقفول، الإيداع بيزوّد الخزنة بس ومش بيظهر فى حساب صاحب المعرض.</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" id="set_depositKinds" ${Deposits.enabled() ? 'checked' : ''} onchange="Deposits.setEnabled(this.checked);UI.toast('✅ اتحفظ','success')"><span class="slider"></span></label>
        </div>

        <h4 class="font-bold mt-6 mb-2" style="font-size:14px;">🤝 الدفع الخارجى</h4>
        <div class="tint-blue" style="padding:12px 14px;border-radius:8px;margin-bottom:12px;font-size:13px;line-height:1.8;color:inherit;">
          <strong>الدفع الخارجى</strong> = فلوس اتحصّلت أو اتدفعت بره حساباتك خالص — زى عميل دفع لحد فى البيت، أو حوّل لمورد مباشرة من غير ما تعدّى عليك.<br>
          <strong style="color:#b45309;">⚠️ مهم تعرفه:</strong> المبلغ الخارجى <u>عمره ما بيدخل الخزنة ولا أى محفظة</u> — البرنامج <strong>بيحسبه فقط</strong> عشان دين العميل يتظبط، وبيظهر فى التقارير فى سطر مستقل اسمه "محصّل خارجى (برّه الخزنة)".<br>
          لو <strong>عطّلته</strong>، الخيار هيختفى من كل الشاشات (بيع، تحصيل، سداد مورد، عربون، مرتجع) والبرنامج هيتعامل مع الخزنة والحسابات بس.
        </div>
        <div class="perm-row">
          <div class="perm-info">
            <span class="perm-name">${S.settings.allowExternalPayment !== false ? '✅ مفعّل' : '🚫 معطّل'} — خيار "دفع خارجى"</span>
            <span class="perm-desc">${S.settings.allowExternalPayment !== false
              ? 'بيظهر فى القوائم المنسدلة، وبيتسجّل بره الخزنة'
              : 'مختفى من كل الشاشات — الخزنة والحسابات بس'}</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" ${S.settings.allowExternalPayment !== false ? 'checked' : ''} onchange="SettingsModule.toggleExternalPay(this.checked)"><span class="slider"></span></label>
        </div>
        ${(() => {
          const t = PayMethods.externalTotals();
          if (!t.count) return '';
          return `<div class="mt-3" style="padding:10px 12px;border-radius:8px;border:1px dashed #94a3b8;font-size:13px;line-height:1.8;">
            📒 المسجّل خارجياً لحد الآن (${t.count} حركة): وارد <strong style="color:var(--green);">${UI.cur(t.in)}</strong> · صادر <strong style="color:var(--red);">${UI.cur(t.out)}</strong>
            <br><span class="text-sm text-gray-500">المبالغ دى محسوبة فى الديون بس، ومش داخلة فى أرصدة الحسابات فوق.</span>
          </div>`;
        })()}
      </div>


      <div class="card" style="border:2px solid #2563EB;">
        <h3 class="card-title" style="color:#2563EB;border-bottom-color:#2563EB;">📊 المحاسبة الموحّدة (Contact Ledger)</h3>
        <div class="tint-blue" style="padding:12px 14px;border-radius:8px;margin-bottom:12px;font-size:13px;line-height:1.7;color:inherit;">
          النظام الجديد بيوحّد كشوف حسابات العملاء والموردين بنظام القيد المزدوج (مدين/دائن) مع رصيد تراكمي.
          أرصدة العملاء الحالية بتتحوّل تلقائياً لرصيد افتتاحي أول ما تتعامل معاهم — من غير ما تضيع أي بيانات.
          <br><br>
          تقدر تعمل <strong>ترحيل جماعي</strong> لكل العملاء دفعة واحدة دلوقتي (اختياري — النظام بيهاجر تلقائياً عند أول حركة برضه).
        </div>
        <div id="migration_status" style="font-size:13px;margin-bottom:10px;"></div>
        <button class="btn py-3" style="background:#2563EB;color:white;border:none;" onclick="SettingsModule.migrateAllContacts()">🔄 ترحيل كل العملاء للنظام الموحّد</button>
      </div>

      <div class="card">
        <h3 class="card-title">💾 النسخ الاحتياطي</h3>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
          <button class="btn btn-success py-3" onclick="SettingsModule.startBackup()">⬇️ عمل نسخة احتياطية</button>
          <div>
            <input type="file" id="set_import" accept=".json" class="hidden" onchange="SettingsModule.doImport(this)">
            <button class="btn btn-secondary w-full py-3" onclick="document.getElementById('set_import').click()">⬆️ استيراد نسخة من ملف</button>
          </div>
        </div>

        <!-- ☁️ لينكات النسخ الاحتياطى السحابى -->
        <div style="background:var(--bg-elevated);border-radius:10px;padding:14px;margin-bottom:16px;">
          <h4 class="font-bold text-sm mb-1">☁️ لينكات النسخ الاحتياطى</h4>
          <p class="text-xs text-gray-500 mb-3">ضيف لينك فولدر على جوجل درايف أو ون درايف — ولما تعمل نسخة احتياطية هيسألك: تحفظها على الجهاز ولا تفتح اللينك وترفعها هناك.</p>
          ${(S.settings.backupLinks || []).map((l, i) => `
            <div class="flex items-center gap-2 mb-2" style="background:var(--bg-surface);padding:8px 10px;border-radius:8px;">
              <span style="font-size:18px;">☁️</span>
              <div style="flex:1;min-width:0;">
                <div style="font-weight:800;font-size:13px;">${UI.esc(l.name)}</div>
                <div style="font-size:10px;color:var(--text-secondary);direction:ltr;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.esc(l.url)}</div>
              </div>
              <button class="btn btn-sm btn-secondary" onclick="UI.openExternal('${UI.esc(l.url)}')" title="فتح">🔗</button>
              <button class="text-red-600 font-bold" onclick="SettingsModule.rmBackupLink(${i})" title="حذف">✖</button>
            </div>`).join('') || '<div class="text-xs text-gray-400 mb-2">لا توجد لينكات مضافة</div>'}
          <div class="grid grid-cols-1 md:grid-cols-3 gap-2 mt-3">
            <input type="text" id="set_bkname" class="form-input" placeholder="اسم اللينك (مثال: درايف المعرض)">
            <input type="text" id="set_bkurl" class="form-input" placeholder="https://drive.google.com/..." style="direction:ltr;text-align:left;">
            <button class="btn btn-primary" onclick="SettingsModule.addBackupLink()">➕ إضافة لينك</button>
          </div>
        </div>

        <div class="perm-row" style="margin-bottom:14px;">
          <div class="perm-info">
            <span class="perm-name">🚪 التذكير بالنسخ الاحتياطى عند إغلاق البرنامج</span>
            <span class="perm-desc">تظهر رسالة فيها زرارين: "نسخة احتياطية" و"لاحقاً"</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" ${S.settings.askBackupOnExit !== false ? 'checked' : ''} onchange="SettingsModule.toggleExitBackup(this.checked)"><span class="slider"></span></label>
        </div>
        <h4 class="font-bold text-sm mb-2 text-gray-600">النسخ التلقائية المحفوظة (آخر 8 — للرجوع السريع):</h4>
        <div class="table-wrapper"><table><thead><tr><th>توقيت النسخة</th><th class="hide-print">إجراء</th></tr></thead><tbody>${snapRows || '<tr><td colspan="2" class="text-center py-3 text-gray-400">لا توجد نسخ تلقائية بعد</td></tr>'}</tbody></table></div>
      </div>


      <div class="card">
        <h3 class="card-title">🏠 لوحة التحكم</h3>
        <p class="text-sm text-gray-500 mb-3">اختار الزراير والإشعارات والكروت اللى تظهر فى الشاشة الرئيسية، ورتّبهم (مين فوق ومين تحت)، وكبّر أو صغّر — ولكل دور ترتيبه.</p>
        <div id="dashLayoutBox">${typeof DashLayout !== 'undefined' ? DashLayout.settingsHTML() : ''}</div>
      </div>

      <div class="card" style="border:2px solid #25D366;">
        <h3 class="card-title" style="color:#128C7E;border-bottom-color:#25D366;">📲 واتساب المعرض</h3>
        ${typeof WaWeb !== 'undefined' ? WaWeb.settingsHTML() : ''}
      </div>

      <div class="card" style="border:2px solid #0f2a44;">
        <h3 class="card-title" style="color:#0f2a44;border-bottom-color:#0f2a44;">📒 كشف الحساب</h3>
        ${typeof StatementBook !== 'undefined' ? StatementBook.settingsHTML() : ''}
      </div>

      <div class="card">
        <h3 class="card-title">🗑️ أسباب الهالك</h3>
        ${typeof StockAdjust !== 'undefined' ? StockAdjust.settingsHTML() : ''}
      </div>

      <div class="card">
        <h3 class="card-title">⌨️ اختصارات الكيبورد</h3>
        ${typeof Shortcuts !== 'undefined' ? Shortcuts.settingsHTML() : ''}
      </div>

      <div class="card" style="border:2px solid #f59e0b;">
        <h3 class="card-title" style="color:#f59e0b;border-bottom-color:#f59e0b;">🔢 الكميات الكسرية</h3>
        <p class="text-sm text-gray-500 mb-4">السماح ببيع أجزاء من القطعة (قطعة وربع = 1.25، نص متر = 0.5). لو قفلتها، الكميات هتبقى أرقام صحيحة بس.</p>
        <div class="perm-row">
          <div class="perm-info">
            <span class="perm-name">السماح بالكميات الكسرية في البيع والحجز والمرتجع</span>
            <span class="perm-desc">الحسابات بتتقرّب لـ 3 خانات عشرية تلقائياً لمنع أخطاء الكسور</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" ${S.settings.allowFractionalQty !== false ? 'checked' : ''} onchange="SettingsModule.toggleFractional(this.checked)"><span class="slider"></span></label>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">🎁 الباكج</h3>
        ${BundlesUI.settingsHTML()}
      </div>

      <div class="card">
        <h3 class="card-title">🏷️ بنود المصروفات</h3>
        <div class="flex flex-wrap gap-2 mb-4">${S.settings.expenseBuckets.map((b, i) => `<div class="flex items-center gap-2 rounded-lg px-3 py-2" style="background:var(--gold-dim)"><span class="font-bold" style="color:var(--gold)">${UI.esc(b)}</span><button class="text-red-600 text-sm font-bold" onclick="SettingsModule.rmBucket(${i})">✖</button></div>`).join('') || '<span class="text-gray-400">لا بنود</span>'}</div>
        <div class="flex gap-2">
          <input type="text" id="set_bucket" class="form-input" placeholder="بند مصروف جديد">
          <button class="btn btn-primary" onclick="SettingsModule.addBucket()">إضافة بند</button>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">⚙️ إعدادات المعرض</h3>
        <div class="perm-row" style="margin-bottom:10px;">
          <div class="perm-info"><span class="perm-name">🧭 طريقة العرض</span>
            <span class="perm-desc">${S.settings.uiMode === 'pro' ? '⚡ شاشة واحدة — كل الخانات مع بعض' : '🧭 خطوات بسيطة — سؤال فى كل شاشة'}</span></div>
          <div class="flex gap-2">
            <button class="btn btn-sm ${S.settings.uiMode !== 'pro' ? 'btn-primary' : 'btn-secondary'}" onclick="Core.get().settings.uiMode='simple';Core.save();SettingsModule.render()">🧭 خطوات</button>
            <button class="btn btn-sm ${S.settings.uiMode === 'pro' ? 'btn-primary' : 'btn-secondary'}" onclick="Core.get().settings.uiMode='pro';Core.save();SettingsModule.render()">⚡ شاشة واحدة</button>
            <button class="btn btn-sm btn-secondary" onclick="SetupWizard.open(1)">🧭 معالج البداية</button>
          </div>
        </div>
        <div class="flex gap-2 mb-4">
          <input type="text" id="set_name" class="form-input" value="${UI.esc(S.settings.showroomName)}">
          <button class="btn btn-secondary" onclick="SettingsModule.saveN()">تحديث الاسم</button>
        </div>
        <label class="form-label">كود الدولة لواتساب (مصر = 20)</label>
        <div class="flex gap-2">
          <input type="text" id="set_cc" class="form-input" value="${UI.esc(S.settings.countryCode || '20')}" placeholder="20">
          <button class="btn btn-secondary" onclick="SettingsModule.saveCC()">حفظ الكود</button>
        </div>
      </div>

      ${SettingsModule._waEventsCard()}

      <!-- 📲 قوالب رسائل WhatsApp -->
      <div class="card" style="border: 2px solid #25D366;">
        <h3 class="card-title" style="color: #25D366; border-bottom-color: #25D366;">📲 قوالب رسائل WhatsApp</h3>
        <p class="text-sm" style="color: var(--text-secondary); margin-bottom: 16px; line-height: 1.7;">
          عدّل قوالب الرسائل اللي بتتبعت للعملاء والموردين. <strong>كل المتغيّرات متاحة فى كل قالب</strong> —
          اضغط على أى متغيّر يتحط مكان المؤشر، وهيتبدل تلقائياً وقت الإرسال. المتغيّر اللى مالوش قيمة فى رسالة معيّنة بيتشال لوحده، فالعميل مش هيشوف أقواس أبداً.
        </p>

        <!-- 👁️ المعاينة قبل الإرسال -->
        <div class="perm-row" style="background:var(--bg-elevated);border-radius:8px;padding:10px 12px;margin-bottom:14px;">
          <div class="perm-info">
            <span class="perm-name">👁️ معاينة الرسالة قبل الإرسال</span>
            <span class="perm-desc">${S.settings.waPreview !== false
              ? 'مفعّلة — أى رسالة فى البرنامج بتظهر الأول بشكلها النهائى، وتقدر تعدّلها قبل ما تتبعت'
              : 'متوقفة — الرسايل بتتبعت على طول من غير معاينة'}</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" ${S.settings.waPreview !== false ? 'checked' : ''} onchange="SettingsModule.togglePreview(this.checked)"><span class="slider"></span></label>
        </div>

        ${(typeof WaEvents !== 'undefined') ? (WaEvents.ensureTemplates(), '') : ''}
        <!-- 🗂️ V10: القوالب كروت حسب النوع -->
        ${SettingsModule._tplGroup('💬 البداية والختام', 'بيتحطوا فى أول وآخر كل رسالة', SettingsModule._renderWrapPart('intro', '👋 رسالة البداية — بتتحط فى أول كل رسالة (تحت الترويسة)') + SettingsModule._renderWrapPart('outro', '🤝 رسالة الختام — بتتحط فى آخر كل رسالة (قبل التوقيع)'))}
        ${SettingsModule._tplGroup('🧾 الفواتير والترحيب', 'اللى بيوصل للعميل وقت البيع وأول ما يتسجّل', SettingsModule._renderTemplate('salesInvoiceReceipt', '🧾 فاتورة بيع للعميل') + SettingsModule._renderTemplate('welcome', '👋 ترحيب بعميل جديد')
          + `<div class="perm-row"><div class="perm-info"><span class="perm-name">↩️ رسالة المرتجع والتبديل</span><span class="perm-desc">ليها كارت لوحدها بمعاينة لكل حالة</span></div><button class="btn btn-secondary btn-sm" onclick="SettingsModule.openReturnMsg()">✏️ افتحها</button></div>`)}
        ${SettingsModule._tplGroup('💰 الديون والكشوف', 'تذكير العميل بحسابه وكشف الحساب', SettingsModule._renderTemplate('customerDebtReminder', '💰 تذكير دين عميل') + SettingsModule._renderTemplate('customerStatement', '📋 كشف حساب عميل'))}
        ${SettingsModule._tplGroup('⏳ مواعيد الآجل', 'قبل الميعاد بيوم • يوم الميعاد • بعد التأخير', SettingsModule._renderTemplate('dueSoon', '⏰ تذكير قبل ميعاد الآجل بيوم') + SettingsModule._renderTemplate('dueToday', '🔔 تذكير يوم ميعاد الآجل') + SettingsModule._renderTemplate('dueLate', '⏳ تذكير بعد التأخير'))}
        ${SettingsModule._tplGroup('📌 الحجز', 'تأكيد الحجز • مستنى البضاعة • البضاعة وصلت', SettingsModule._renderTemplate('layawayCreated', '📌 تأكيد حجز بعربون') + SettingsModule._renderTemplate('layawayWaiting', '⏳ حجز صنف مش موجود') + SettingsModule._renderTemplate('layawayArrived', '📦 الصنف المحجوز وصل'))}
        ${SettingsModule._tplGroup('🚚 الموردين', 'تذكير المستحقات • كشف المورد • إيصال السداد', SettingsModule._renderTemplate('supplierBalanceNotice', '🤝 تذكير مستحقات مورد') + SettingsModule._renderTemplate('supplierStatement', '📦 كشف حساب مورد') + SettingsModule._renderTemplate('supplierPayment', '💸 إيصال سداد للمورد'))}
      </div>

      <!-- 🚨 المنطقة الخطرة (Danger Zone) -->
      <div class="card" style="border: 2px solid var(--red); background: var(--red-dim);">
        <h3 class="card-title" style="color: var(--red); border-bottom-color: var(--red);">⚠️ المنطقة الخطرة — Danger Zone</h3>
        <div style="background: var(--bg-surface); border-right: 4px solid var(--red); padding: 12px; border-radius: 6px; margin-bottom: 12px;">
          <p style="color: var(--red); font-weight: bold; margin: 0 0 6px;">⚠️ تنبيه مهم جداً</p>
          <p class="text-sm" style="color: var(--text-primary); margin: 0; line-height: 1.7;">
            • عمليات التصفير <strong>لا يمكن التراجع عنها</strong><br>
            • كل تصفير بيتطلب <strong>كلمة مرور المدير + تأكيد مزدوج</strong><br>
            • <strong>نسخة احتياطية تلقائية</strong> بتتعمل قبل أي تصفير<br>
            • يفضل تصدير نسخة احتياطية يدوياً قبل التصفير
          </p>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('sales')">
            🛒 تصفير المبيعات<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${S.invoices.length} فاتورة + ${S.returns.length} مرتجع)</span>
          </button>
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('expenses')">
            💸 تصفير المصروفات والخزنة<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${S.expenses.length} حركة، الخزنة: ${UI.cur(S.safeBalance)})</span>
          </button>
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('suppliers')">
            🚚 تصفير الموردين<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${S.supplies.length} توريد + ${(S.supplierWithdrawals || []).length} سحب)</span>
          </button>
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('customers')">
            👥 تصفير ديون العملاء<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${Balances.totals().lists.custOnThem.length} عميل عليه دين)</span>
          </button>
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('inventory')">
            📦 تصفير المخزون<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${S.inventory.length} صنف)</span>
          </button>
          <button class="btn btn-danger" onclick="SettingsModule.resetSection('auditLog')">
            📝 تصفير سجل المراجعة<br><span style="font-weight:normal;font-size:11px;opacity:0.8">(${S.auditLog.length} سجل)</span>
          </button>
        </div>

        <button class="btn btn-danger w-full mt-3" style="background: var(--red); color: white; border: 2px solid var(--red); font-weight: 900;" onclick="SettingsModule.resetSection('all')">
          🔥 تصفير شامل — يرجع البرنامج زي ما كان جديد (الإعدادات تتحفظ)
        </button>
      </div>
    `;
    try { SettingsModule._cardify(); } catch (e) { console.warn('[Settings cards]', e); }
    try { if (typeof CloudUI !== 'undefined' && document.getElementById('cloudCard') && document.getElementById('cloudCard').style.display !== 'none') CloudUI.afterRender(); } catch (_) {}
  },

  /* 🗂️ كارت قوالب من نوع واحد — بيتفتح ويتقفل */
  _tplGroup: (title, desc, inner) => `
    <details class="tpl-group" style="border:1.5px solid var(--border);border-radius:12px;margin-bottom:10px;background:var(--bg-surface);">
      <summary style="cursor:pointer;padding:12px 14px;list-style:none;display:flex;align-items:center;gap:10px;">
        <span style="font-weight:900;font-size:15px;">${title}</span><span style="flex:1;font-size:12px;color:var(--text-secondary);">${desc}</span><span style="color:var(--text-secondary);">▾</span></summary>
      <div style="padding:0 14px 12px;">${inner}</div></details>`,

  /* ============================================================
     🗂️ V10: الإعدادات كروت — كل قسم كارت صغير بسطر بيشرحه، تدوس عليه يفتح
     ============================================================ */
  _open: null,
  CARD_INFO: [
    [/إعدادات المعرض/, 'اسم المعرض والبيانات الأساسية', 'عام'],
    [/رسايل العميل/, 'كل رسالة تروح كلام ولا ملف PDF، وافتكار اختيار كل عميل', 'الرسايل'],
    [/لوحة التحكم/, 'الزراير والإشعارات والكروت — وترتيبها وحجمها', 'عام'],
    [/اختصارات/, 'Ctrl+D للوحة التحكم و F2 للبيع… غيّرهم براحتك', 'عام'],
    [/حجم العرض/, 'كبّر أو صغّر الخطوط والزراير', 'عام'],
    [/النوافذ والتنقّل/, 'القفل بالضغط برّه • الرجوع لنفس المكان', 'عام'],
    [/الشرح والمساعدة/, 'شرح الزراير بمثال • صفحة «حاجات محتاج تعرفها»', 'عام'],
    [/لغة كتابة الأرقام/, 'أرقام عربى ١٢٣ ولا إنجليزى 123', 'عام'],
    [/الكميات الكسرية/, 'تبيع نص وربع؟', 'المخزن'],
    [/الموظفين والصلاحيات/, 'مين يدخل البرنامج ويقدر يعمل إيه', 'الناس'],
    [/فئات العملاء/, 'قسّم عملاءك (كبار، تجار…) — اختيارى', 'الناس'],
    [/طرق التحصيل/, 'الكاش والمحافظ والبنوك — ورسوم كل واحدة', 'الفلوس'],
    [/بنود المصروفات/, 'أنواع المصروفات اللى بتظهر فى التقارير', 'الفلوس'],
    [/المحاسبة الموحّدة/, 'فحص الحسابات وإصلاحها', 'الفلوس'],
    [/أسباب الهالك/, 'تالف • كسر • منتهى الصلاحية… زوّد أسباب نشاطك', 'المخزن'],
    [/ترويسة الرسائل/, 'اسم المعرض وشعاره فوق الرسايل', 'الرسايل'],
    [/كشف الحساب/, 'تفسير الإجمالى • سطر التوقيع • الفترة الافتراضية', 'الطباعة'],
    [/واتساب المعرض/, 'واتساب جوه البرنامج • الربط التلقائى (الجسر) • أرقام التحويل واللوكيشن', 'الرسايل'],
    [/الرسايل مع كل تعامل/, 'إمتى البرنامج يبعت واتساب لوحده (تلقائى ولا يسألك)', 'الرسايل'],
    [/قوالب رسائل/, 'نص كل رسالة واتساب — مقسّمة حسب النوع', 'الرسايل'],
    [/شكل الفاتورة/, 'شكل الفاتورة اللى بتوصل للعميل', 'الطباعة'],
    [/رسالة المرتجع/, 'الكلام اللى بيوصل للعميل لما يرجّع أو يبدّل حاجة', 'الرسايل'],
    [/النسخ الاحتياطي/, 'احفظ نسخة من بياناتك ورجّعها', 'الأمان'],
    [/الموبايل والتطبيق/, 'تابع المعرض من موبايلك — الربط بالسيرفر والأجهزة', 'عام'],
    [/فحص النسخة/, 'نسختك وحالة البرنامج', 'الأمان'],
    [/المنطقة الخطرة/, 'تصفير البيانات — بحذر', 'الأمان']
  ],
  _cardify: () => {
    const page = document.getElementById('page-settings'); if (!page) return;
    const cards = [...page.children].filter(el => el.classList.contains('card') && el.querySelector('.card-title'));
    if (cards.length < 3) return;
    const info = cards.map((c, i) => {
      const t = c.querySelector('.card-title').textContent.trim();
      const hit = SettingsModule.CARD_INFO.find(x => x[0].test(t));
      const m = t.match(/^(\S+)\s+(.*)$/) || [null, '⚙️', t];
      c.dataset.sk = 'k' + i;
      return { key: 'k' + i, icon: m[1], title: m[2].replace(/\s*—.*$/, '').replace(/\(.*\)/, '').trim(), desc: hit ? hit[1] : '', group: hit ? hit[2] : 'تانى', el: c };
    });
    const open = info.find(x => x.title === SettingsModule._open);
    cards.forEach(c => { c.style.display = open && c.dataset.sk === open.key ? '' : 'none'; });
    const groups = ['عام', 'الناس', 'الفلوس', 'المخزن', 'الرسايل', 'الطباعة', 'الأمان', 'تانى'];
    const nav = document.createElement('div');
    nav.id = 'setCards';
    if (open) {
      nav.innerHTML = `<button class="btn btn-secondary" style="margin-bottom:12px;font-weight:800;" onclick="SettingsModule.closeCard()">→ رجوع لكل الإعدادات</button>`;
    } else {
      nav.innerHTML = `<div class="card" style="padding:14px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:6px;"><h2 style="font-size:20px;font-weight:900;flex:1;">⚙️ الإعدادات</h2>
          <input id="setFind" class="form-input" style="max-width:260px;" placeholder="🔍 دوّر فى الإعدادات…" value="${UI.esc(SettingsModule._q)}" oninput="SettingsModule._find(this.value)"></div>
        ${groups.map(g => { const xs = info.filter(x => x.group === g); return xs.length ? `<div class="set-grp" style="margin-top:12px;"><div style="font-size:12.5px;font-weight:900;color:var(--text-secondary);margin-bottom:6px;">${g}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;">${xs.map(x => `
            <button class="set-tile" data-find="${UI.esc(x.title + ' ' + x.desc)}" data-t="${UI.esc(x.title)}" onclick="SettingsModule.openCard(this.dataset.t)"
              style="text-align:right;display:flex;gap:10px;align-items:flex-start;padding:12px;border-radius:14px;border:1.5px solid var(--border);background:var(--bg-surface);cursor:pointer;font-family:inherit;color:inherit;">
              <span style="font-size:24px;line-height:1;">${x.icon}</span>
              <span><b style="font-size:14.5px;">${UI.esc(x.title)}</b><div style="font-size:12px;color:var(--text-secondary);margin-top:3px;line-height:1.6;">${UI.esc(x.desc)}</div></span></button>`).join('')}</div></div>` : ''; }).join('')}
      </div>`;
    }
    page.insertBefore(nav, page.firstChild);
    if (!open && SettingsModule._q) SettingsModule._find(SettingsModule._q);
  },
  // 📍 V20.3: الكارت بيفتح من أوله، والرجوع لكل الإعدادات بيرجّعك لنفس المكان فى القايمة
  openCard: (t) => {
    if (typeof PageMemory !== 'undefined') PageMemory.forget('settings:' + t);
    SettingsModule._open = t; SettingsModule.render();
  },
  closeCard: () => { SettingsModule._open = null; SettingsModule.render(); },
  _q: '',
  _find: (q) => {
    q = SettingsModule._q = String(q || '').trim();
    document.querySelectorAll('#setCards .set-tile').forEach(b => { b.style.display = !q || (typeof SmartSearch !== 'undefined' ? SmartSearch.score(q, [b.dataset.find]) >= 0 : b.dataset.find.includes(q)) ? '' : 'none'; });
    document.querySelectorAll('#setCards .set-grp').forEach(g => { g.style.display = [...g.querySelectorAll('.set-tile')].some(b => b.style.display !== 'none') ? '' : 'none'; });
  },

  // 👤 التبويب الحالي في إعدادات الكروت (مدير / مساعد)
  roleTab: 'admin',
  setRoleTab: (r) => { SettingsModule.roleTab = r; SettingsModule.render(); },

  toggleQuickAction: (key, val) => {
    const S = Core.get();
    const target = SettingsModule.roleTab === 'assistant' ? 'quickActionsAssistant' : 'quickActions';
    if (!S.settings[target]) S.settings[target] = {};
    S.settings[target][key] = val;
    Core.log('أزرار الوصول السريع', `${key} ${val ? 'إظهار' : 'إخفاء'} (${SettingsModule.roleTab})`);
    Core.save();
    UI.toast(val ? 'تم إظهار الزرار' : 'تم إخفاء الزرار', 'success');
  },

  /* ============================================================
     ☁️ لينكات النسخ الاحتياطى
     ============================================================ */
  addBackupLink: () => {
    const name = (document.getElementById('set_bkname')?.value || '').trim();
    let url = (document.getElementById('set_bkurl')?.value || '').trim();
    if (!name) return UI.toast('اكتب اسم اللينك', 'error');
    if (!url) return UI.toast('اكتب اللينك', 'error');
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;   // نضيف https لو ناسيها
    const S = Core.get();
    if (!Array.isArray(S.settings.backupLinks)) S.settings.backupLinks = [];
    if (S.settings.backupLinks.some(l => l.url === url)) return UI.toast('اللينك موجود بالفعل', 'error');
    S.settings.backupLinks.push({ name, url });
    Core.log('لينك نسخ احتياطى', `إضافة: ${name}`);
    Core.save();
    UI.toast('✅ تم إضافة اللينك', 'success');
    SettingsModule.render();
  },

  rmBackupLink: (i) => {
    const S = Core.get();
    const l = (S.settings.backupLinks || [])[i];
    if (!l) return;
    if (!UI.confirm(`حذف لينك "${l.name}"؟`)) return;
    S.settings.backupLinks.splice(i, 1);
    Core.log('لينك نسخ احتياطى', `حذف: ${l.name}`);
    Core.save();
    UI.toast('تم الحذف', 'success');
    SettingsModule.render();
  },

  toggleExitBackup: (val) => {
    Core.get().settings.askBackupOnExit = val;
    Core.save();
    UI.toast(val ? 'هيتم التذكير عند الإغلاق' : 'تم إيقاف التذكير', 'success');
  },

  /* ============================================================
     💾 startBackup — يخيّر بين الحفظ على الجهاز أو الرفع للسحابة
     ============================================================
     لو مفيش لينكات مضافة بيحفظ على الجهاز على طول من غير أسئلة.
     ولو فيه، بيسأل: على الجهاز ولا نفتح اللينك؟ — وفى الحالتين
     بينزّل الملف الأول عشان يكون جاهز للرفع.
     ============================================================ */
  startBackup: (onDone) => {
    const S = Core.get();
    const links = S.settings.backupLinks || [];
    if (!links.length) {
      Core.exportFile();
      UI.toast('✅ تم حفظ النسخة على الجهاز', 'success');
      if (typeof onDone === 'function') onDone();
      return;
    }

    const old = document.getElementById('backupChoiceModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'backupChoiceModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '2147483646';
    modal.innerHTML = `
      <div class="login-card" style="max-width:470px;text-align:right;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:40px;">💾</div>
          <h3 style="font-size:19px;font-weight:900;margin:4px 0 0;">النسخة الاحتياطية</h3>
          <div style="font-size:12px;color:var(--text-secondary);">اختار تحفظ النسخة فين</div>
        </div>
        <button class="btn w-full mb-3" style="background:#16a34a;color:#fff;border:none;font-weight:900;font-size:15px;padding:14px;"
                onclick="SettingsModule._backupLocal()">💻 حفظ على الجهاز</button>
        <div style="font-size:12px;font-weight:800;color:var(--text-secondary);margin-bottom:8px;">☁️ أو نزّلها وارفعها على:</div>
        ${links.map((l, i) => `
          <button class="btn w-full mb-2" style="background:#2563EB;color:#fff;border:none;font-weight:800;text-align:right;padding:12px 14px;"
                  onclick="SettingsModule._backupToLink(${i})">☁️ ${UI.esc(l.name)}</button>`).join('')}
        <button class="btn btn-secondary w-full" style="margin-top:6px;"
                onclick="SettingsModule._backupClose()">إلغاء</button>
      </div>`;
    document.body.appendChild(modal);
    SettingsModule._backupDone = onDone || null;
  },

  _backupDone: null,
  _backupClose: () => {
    document.getElementById('backupChoiceModal')?.remove();
    const cb = SettingsModule._backupDone;
    SettingsModule._backupDone = null;
    if (typeof cb === 'function') cb();
  },
  _backupLocal: () => {
    Core.exportFile();
    UI.toast('✅ تم حفظ النسخة على الجهاز', 'success');
    SettingsModule._backupClose();
  },
  _backupToLink: (i) => {
    const l = (Core.get().settings.backupLinks || [])[i];
    if (!l) return;
    Core.exportFile();                 // ننزّل الملف الأول
    setTimeout(() => UI.openExternal(l.url), 600);   // ثم نفتح اللينك للرفع
    UI.toast(`تم تنزيل النسخة — ارفعها في "${l.name}"`, 'success');
    SettingsModule._backupClose();
  },

  /* ============================================================
     🧾 قالب الفاتورة المرسلة
     ============================================================ */
  /* 🎨 هوية الرسائل */
  setBrand: (patch) => {
    Brand.setCfg(patch);
    SettingsModule._refreshAllPreviews();
    UI.toast('اتحفظ', 'success');
  },

  /* ============================================================
     ↩️ V20.5: رسالة المرتجع والتبديل — كارت واحد، والمعاينة على كل حالة
     «تبديل» ليها قالبها لوحدها. اللى اتكتب ومااتحفظش بيفضل وانت بتقلّب.
     ============================================================ */
  _retKind: 'debt',
  _retDraft: {},
  _retTpl: () => SettingsModule._retKind === 'exchange' ? ExchangeTemplate : ReturnTemplate,
  _retKey: () => SettingsModule._retKind === 'exchange' ? 'exchange' : 'return',
  _returnCard: () => {
    const T = SettingsModule._retTpl(), key = SettingsModule._retKey(), kind = SettingsModule._retKind;
    const text = SettingsModule._retDraft[key] != null ? SettingsModule._retDraft[key] : T.get();
    const kinds = Object.entries(ReturnTemplate.SAMPLES).map(([k, x]) => [k, x.label]).concat([['exchange', 'تبديل']]);
    return `<div class="card" id="returnMsgCard" style="border:2px solid #f59e0b;">
        <h3 class="card-title" style="color:#b45309;border-bottom-color:#f59e0b;">↩️ شكل رسالة المرتجع والتبديل</h3>
        <p class="text-sm text-gray-500 mb-3">ده الكلام اللى بيوصل للعميل من أى زرار واتساب للمرتجع فى البرنامج. رسالة التبديل ليها كلامها: دوس «تبديل» فوق المعاينة.</p>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="form-label">${key === 'exchange' ? '🔄 كلام رسالة التبديل' : '↩️ كلام رسالة المرتجع'}</label>
            ${MsgVars.groupsHTML('set_ret_tpl', T.GROUPS)}
            <textarea id="set_ret_tpl" class="form-input" rows="16" spellcheck="false"
              style="font-family:monospace;font-size:12px;line-height:1.8;" oninput="SettingsModule.previewReturn()">${UI.esc(text)}</textarea>
            <div id="set_ret_warn">${SettingsModule._retWarn(text)}</div>
            <div class="flex gap-2 mt-2">
              <button class="btn btn-primary btn-sm" onclick="SettingsModule.saveReturnTpl()">💾 حفظ</button>
              <button class="btn btn-secondary btn-sm" onclick="SettingsModule.resetReturnTpl()">↩️ الافتراضي</button>
            </div>
          </div>
          <div>
            <label class="form-label">المعاينة</label>
            <div class="flex gap-2" style="flex-wrap:wrap;margin-bottom:8px;">${kinds.map(([k, l]) => `<button type="button" onclick="SettingsModule.setReturnKind('${k}')"
              style="border:1.5px solid ${k === kind ? '#128C7E' : 'var(--border)'};background:${k === kind ? '#128C7E' : 'var(--bg-surface)'};color:${k === kind ? '#fff' : 'inherit'};border-radius:18px;padding:6px 14px;font-weight:800;font-size:12.5px;font-family:inherit;cursor:pointer;">${l}</button>`).join('')}</div>
            <div style="background:#EFEAE2;border-radius:10px;padding:14px;min-height:300px;">
              <div style="background:#D9FDD3;border-radius:8px 8px 2px 8px;padding:11px 13px;box-shadow:0 1px 1px rgba(0,0,0,.1);">
                <div id="set_ret_preview" style="font-size:12.5px;line-height:1.75;white-space:pre-wrap;word-break:break-word;color:#111B21;">${MsgVars.toHTML(T.preview(text, kind))}</div>
              </div>
            </div>
          </div>
        </div>
      </div>`;
  },
  _retWarn: (text) => MsgVars.check(text, SettingsModule._retTpl().VARS).map(x => {
    const L = (k) => `<span style="direction:ltr;display:inline-block;">{${k}}</span>`;
    return `<div style="background:${x.bad ? '#fef2f2' : '#fffbeb'};border:1.5px solid ${x.bad ? '#fca5a5' : '#fcd34d'};color:${x.bad ? '#b91c1c' : '#92400e'};border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:800;margin-top:6px;">⚠️ الخانة ${L(x.key)} ${x.bad ? 'مكتوبة غلط.' : 'بتاعة رسالة تانية، وهتطلع فاضية هنا.'}
      ${x.hint ? `قصدك ${L(x.hint)}؟ <button type="button" onclick="SettingsModule.fixReturnVar('${x.key}','${x.hint}')" style="background:none;border:none;color:inherit;font:inherit;text-decoration:underline;cursor:pointer;padding:0 4px;">صلّحها</button>` : ''}</div>`;
  }).join(''),
  _redrawReturn: () => { const c = document.getElementById('returnMsgCard'); if (!c) return; const sk = c.dataset.sk, d = c.style.display; c.outerHTML = SettingsModule._returnCard(); const n = document.getElementById('returnMsgCard'); if (sk) n.dataset.sk = sk; n.style.display = d; },
  setReturnKind: (k) => { SettingsModule._retKind = k; SettingsModule._redrawReturn(); },
  previewReturn: () => {
    const el = document.getElementById('set_ret_tpl'), box = document.getElementById('set_ret_preview'); if (!el || !box) return;
    const T = SettingsModule._retTpl(), key = SettingsModule._retKey();
    if (el.value === T.get()) delete SettingsModule._retDraft[key]; else SettingsModule._retDraft[key] = el.value;
    box.innerHTML = MsgVars.toHTML(T.preview(el.value, SettingsModule._retKind));
    const w = document.getElementById('set_ret_warn'); if (w) w.innerHTML = SettingsModule._retWarn(el.value);
  },
  fixReturnVar: (bad, good) => {
    const el = document.getElementById('set_ret_tpl'); if (!el) return;
    el.value = el.value.replace(new RegExp('\\{\\{?\\s*' + bad + '\\s*\\}?\\}', 'g'), '{' + good + '}');
    SettingsModule.previewReturn();
  },
  saveReturnTpl: () => {
    const tpl = document.getElementById('set_ret_tpl')?.value || '';
    if (!tpl.trim()) return UI.toast('القالب فاضي', 'error');
    const T = SettingsModule._retTpl();
    const bad = MsgVars.check(tpl, T.VARS).filter(x => x.bad);
    if (bad.length) return UI.toast(`⚠️ مااتحفظش: الخانة {${bad[0].key}} مكتوبة غلط، صلّحها الأول`, 'error');
    T.set(tpl);
    delete SettingsModule._retDraft[SettingsModule._retKey()];
    Core.log('قوالب الرسائل', SettingsModule._retKey() === 'exchange' ? 'رسالة التبديل' : 'رسالة المرتجع');
    UI.toast('✅ اتحفظ', 'success');
  },
  resetReturnTpl: () => {
    if (!UI.confirm('ترجّع القالب الافتراضي؟ تعديلاتك هتضيع.')) return;
    SettingsModule._retTpl().reset();
    delete SettingsModule._retDraft[SettingsModule._retKey()];
    UI.toast('رجع الافتراضي', 'success');
    SettingsModule._redrawReturn();
  },
  openReturnMsg: (kind) => { if (kind) SettingsModule._retKind = kind; App.renderPage('settings'); SettingsModule.openCard('شكل رسالة المرتجع والتبديل'); },

  previewInvoice: () => {
    const tpl = document.getElementById('set_inv_tpl')?.value || '';
    const box = document.getElementById('set_inv_preview');
    if (box) box.textContent = InvoiceTemplate.preview(tpl);
  },
  saveInvoiceTpl: () => {
    const tpl = document.getElementById('set_inv_tpl')?.value || '';
    if (!tpl.trim()) return UI.toast('القالب فاضي', 'error');
    InvoiceTemplate.set(tpl);
    Core.log('قالب الفاتورة', 'تم التعديل');
    UI.toast('✅ اتحفظ القالب', 'success');
  },
  resetInvoiceTpl: () => {
    if (!UI.confirm('ترجّع القالب الافتراضي؟ تعديلاتك هتضيع.')) return;
    InvoiceTemplate.reset();
    UI.toast('رجع الافتراضي', 'success');
    SettingsModule.render();
  },

  toggleFractional: (val) => {
    Core.get().settings.allowFractionalQty = val;
    Core.log('الكميات الكسرية', val ? 'مسموح' : 'ممنوع');
    Core.save();
    UI.toast(val ? 'تم السماح بالكميات الكسرية' : 'الكميات أرقام صحيحة فقط', 'success');
  },

  /* ============================================================
     👥 الموظفين — حساب لكل موظف برقمه السرى وصلاحياته
     ============================================================ */
  _usersCard: () => {
    const users = Auth.users();
    const rows = users.map(u => {
      const r = Auth.ROLES[u.role] || Auth.ROLES.custom;
      const off = u.active === false;
      return `
        <div class="perm-row" style="${off ? 'opacity:.5;' : ''}">
          <div class="perm-info">
            <span class="perm-name">${r.icon} ${UI.esc(u.name)}
              <span class="badge" style="font-size:10px;background:var(--bg-elevated);">${r.label}</span>
              ${off ? '<span class="badge badge-gray" style="font-size:10px;">موقوف</span>' : ''}
              ${Auth.user && Auth.user.id === u.id ? '<span class="badge" style="font-size:10px;background:#dcfce7;color:#166534;">انت</span>' : ''}
            </span>
            <span class="perm-desc">${u.role === 'admin' ? 'كل الصلاحيات' : `${Object.values(u.perms || {}).filter(Boolean).length} صلاحية`}</span>
          </div>
          <div class="flex items-center gap-2">
            <button class="btn btn-secondary btn-sm" onclick="SettingsModule.openUser('${u.id}')">✏️ تعديل</button>
            <button class="btn btn-secondary btn-sm" onclick="SettingsModule.toggleUserActive('${u.id}')">${off ? '▶️ تشغيل' : '⏸️ إيقاف'}</button>
          </div>
        </div>`;
    }).join('');
    const roleOpts = Object.entries(Auth.ROLES).map(([k, r]) =>
      `<option value="${k}" ${k === 'cashier' ? 'selected' : ''}>${r.icon} ${r.label}</option>`).join('');
    return `
      <div class="card" style="border:2px solid #2563EB;">
        <h3 class="card-title" style="color:#2563EB;border-bottom-color:#2563EB;">👥 الموظفين والصلاحيات</h3>
        <p class="text-sm text-gray-500 mb-4" style="line-height:1.8;">
          كل موظف ليه اسم ورقم سرى خاص بيه، وكل حركة بتتسجّل باسمه (الفاتورة، التحصيل، المرتجع…).
          العمليات الحساسة (مرتجع، خصم كبير، آجل فوق الحد، حذف عميل…) بتطلب <strong>رقم المدير</strong> على نفس الشاشة.
        </p>
        ${rows}
        <h4 class="font-bold mt-5 mb-2" style="font-size:14px;">➕ موظف جديد</h4>
        <div class="grid grid-cols-1 md:grid-cols-4 gap-2 items-end">
          <div><label class="form-label">الاسم</label><input id="nu_name" class="form-input" placeholder="مثلاً: أحمد الكاشير"></div>
          <div><label class="form-label">الرقم السرى (3–8 أرقام)</label><input id="nu_pin" class="form-input" inputmode="numeric" maxlength="8" style="direction:ltr;text-align:center;letter-spacing:4px;"></div>
          <div><label class="form-label">الدور</label><select id="nu_role" class="form-select">${roleOpts}</select></div>
          <button class="btn btn-primary" onclick="SettingsModule.addUser()">➕ إضافة</button>
        </div>
        <div style="font-size:11.5px;color:var(--text-secondary);margin-top:8px;line-height:1.8;">
          🛒 كاشير: بيع وتحصيل بس • 🧑‍💼 مساعد: الشغل اليومى من غير أرباح وتقارير • 📊 محاسب: تقارير وخزنة وموردين • ⚙️ مخصّص: انت تختار
        </div>
      </div>`;
  },

  addUser: () => {
    const r = Auth.addUser({
      name: document.getElementById('nu_name')?.value,
      pin: document.getElementById('nu_pin')?.value,
      role: document.getElementById('nu_role')?.value
    });
    if (!r.ok) return UI.toast(r.msg, 'error');
    UI.toast(`✅ اتضاف ${r.user.name} — يدخل باسمه ورقمه السرى`, 'success');
    SettingsModule.render();
  },

  toggleUserActive: (id) => {
    const u = Auth.users().find(x => x.id === id);
    if (!u) return;
    if (Auth.user && Auth.user.id === id && u.active !== false) return UI.toast('مينفعش توقف حسابك وانت داخل بيه', 'error');
    const r = Auth.updateUser(id, { active: u.active === false });
    if (!r.ok) return UI.toast(r.msg, 'error');
    UI.toast(u.active === false ? `⏸️ ${u.name} اتوقف — مش هيقدر يدخل` : `▶️ ${u.name} رجع يشتغل`, 'success');
    SettingsModule.render();
  },

  openUser: (id) => {
    const u = Auth.users().find(x => x.id === id);
    if (!u) return;
    document.getElementById('userEditModal')?.remove();
    const roleOpts = Object.entries(Auth.ROLES).map(([k, r]) =>
      `<option value="${k}" ${k === u.role ? 'selected' : ''}>${r.icon} ${r.label}</option>`).join('');
    const perms = u.role === 'admin'
      ? '<div class="text-sm" style="padding:10px;background:var(--bg-elevated);border-radius:8px;">👑 المدير عنده كل الصلاحيات دايماً.</div>'
      : Auth.catalog.map(p => `
        <div class="perm-row">
          <div class="perm-info"><span class="perm-name">${p.name}</span><span class="perm-desc">${p.desc}</span></div>
          <label class="toggle-switch"><input type="checkbox" ${(u.perms || {})[p.key] ? 'checked' : ''} onchange="SettingsModule.setUserPerm('${u.id}','${p.key}',this.checked)"><span class="slider"></span></label>
        </div>`).join('');
    const m = document.createElement('div');
    m.id = 'userEditModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '99999';
    m.innerHTML = `
      <div class="login-card" style="max-width:560px;text-align:right;max-height:90vh;overflow-y:auto;">
        <h3 style="font-size:18px;font-weight:900;margin:0 0 12px;">✏️ ${UI.esc(u.name)}</h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
          <div><label class="form-label">الاسم</label><input id="ue_name" class="form-input" value="${UI.esc(u.name)}"></div>
          <div><label class="form-label">الرقم السرى</label><input id="ue_pin" class="form-input" inputmode="numeric" maxlength="8" value="" placeholder="سيبه فاضى لو مش هتغيّره" style="direction:ltr;text-align:center;letter-spacing:4px;"></div>
          <div><label class="form-label">الدور</label><select id="ue_role" class="form-select">${roleOpts}</select></div>
        </div>
        <button class="btn btn-primary w-full mb-4" onclick="SettingsModule.saveUserBasic('${u.id}')">💾 حفظ الاسم والرقم والدور</button>
        <h4 class="font-bold mb-2" style="font-size:14px;">🔐 الصلاحيات</h4>
        <div id="ue_perms">${perms}</div>
        <button class="btn btn-secondary w-full mt-4" onclick="document.getElementById('userEditModal').remove();SettingsModule.render();">إغلاق</button>
      </div>`;
    document.body.appendChild(m);
  },

  saveUserBasic: (id) => {
    const r = Auth.updateUser(id, {
      name: document.getElementById('ue_name')?.value,
      pin: document.getElementById('ue_pin')?.value,
      role: document.getElementById('ue_role')?.value
    });
    if (!r.ok) return UI.toast(r.msg, 'error');
    UI.toast('✅ اتحفظ', 'success');
    SettingsModule.openUser(id);   // نرسم الصلاحيات تانى لو الدور اتغيّر
  },

  setUserPerm: (id, key, val) => {
    Auth.setPerm(id, key, val);
    const u = Auth.users().find(x => x.id === id);
    if (u && u.role === 'custom') {
      const sel = document.getElementById('ue_role');
      if (sel) sel.value = 'custom';
    }
  },

  /* ============================================================
     📲 V9: الرسايل التلقائية — لكل تعامل: تلقائى / من عندى / متوقف
     ============================================================ */
  _waEventsCard: () => {
    if (typeof WaEvents === 'undefined') return '';
    const bridge = UI.waBridgeReady ? UI.waBridgeReady() : false;
    const rows = WaEvents.EVENTS.map(ev => {
      const cur = WaEvents.mode(ev.key);
      const btn = (m) => `<button class="btn btn-sm ${cur === m ? 'btn-primary' : 'btn-secondary'}" style="min-width:92px;"
          onclick="SettingsModule.setWaEvent('${ev.key}','${m}')">${WaEvents.MODES[m]}</button>`;
      return `
        <div class="perm-row" style="flex-wrap:wrap;gap:8px;">
          <div class="perm-info" style="min-width:200px;">
            <span class="perm-name">${ev.icon} ${ev.label}</span>
            <span class="perm-desc">${ev.to === 'supplier' ? 'للمورد' : 'للعميل'}${ev.askFirst ? ' — البرنامج بيسألك قبل ما يبعت' : ''}</span>
          </div>
          <div class="flex gap-1 flex-wrap">${btn('auto')}${btn('manual')}${btn('off')}</div>
        </div>`;
    }).join('');
    return `
      <div class="card" style="border:2px solid #25D366;">
        <h3 class="card-title" style="color:#128C7E;border-bottom-color:#25D366;">📲 الرسايل مع كل تعامل</h3>
        <div class="tint-blue" style="padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:12.5px;line-height:1.9;color:inherit;">
          <strong>🤖 تلقائى</strong>: الرسالة بتتبعت لوحدها من غير ما تفتح حاجة •
          <strong>✋ من عندى</strong>: بتظهرلك المعاينة وانت تدوس إرسال •
          <strong>⛔ متوقف</strong>: مفيش رسالة<br>
          ${bridge ? '✅ جسر الواتساب شغال — "تلقائى" هيبعت من جوه البرنامج.'
                   : '⚠️ جسر الواتساب مش شغال — "تلقائى" هيتحوّل لـ "من عندى" لحد ما تربط الرقم، والتذكيرات هتستناك فى "مهام النهارده".'}
          <br>🔕 العميل اللى متعلّم "مايتبعتلوش رسايل" (من تعديل العميل) مش بيوصله ولا رسالة.
        </div>
        ${rows}
      </div>`;
  },

  setWaEvent: (key, mode) => {
    WaEvents.setMode(key, mode);
    UI.toast(`${(WaEvents.ev(key) || {}).label}: ${WaEvents.MODES[mode]}`, 'success');
    SettingsModule.render();
  },

  togglePerm: (key, val) => {
    const S = Core.get();
    S.settings.permissions[key] = val;
    Core.log('تعديل صلاحية', key + (val?' (سماح)':' (منع)'));
    Core.save();
    UI.toast(val ? 'تم منح الصلاحية' : 'تم سحب الصلاحية', 'success');
  },

  /* ============================================================
     💳 إدارة طرق التحصيل
     ============================================================ */
  /* 💸 رسوم المحفظة أو البنك */
  feeDialog: (id) => {
    const m = PayMethods.get(id); if (!m) return;
    const f = PayMethods.feeCfg(id) || PayMethods.FEE_HINTS[id] || { pct: '', min: '', max: '', payer: 'shop' };
    document.getElementById('feeModal')?.remove();
    const d = document.createElement('div');
    d.id = 'feeModal'; d.className = 'modal-overlay'; d.style.zIndex = '9990';
    d.innerHTML = `<div class="login-card" style="max-width:480px;text-align:right;">
      <h3 style="font-weight:900;font-size:18px;margin-bottom:6px;">💸 رسوم ${UI.esc(m.icon || '')} ${UI.esc(m.name)}</h3>
      <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.8;margin-bottom:10px;">مثال: العميل حوّل 1000 على فودافون كاش ورسوم السحب 1% ← وانت بتسحب بيوصلك 990.<br>اكتب الرسوم هنا والبرنامج يقولك هى كام وقت البيع.</div>
      <div class="grid grid-cols-3 gap-2">
        <div><label class="form-label">النسبة %</label><input id="fee_pct" type="number" min="0" step="any" class="form-input" value="${UI.esc(f.pct)}"></div>
        <div><label class="form-label">أقل رسوم</label><input id="fee_min" type="number" min="0" step="any" class="form-input" value="${UI.esc(f.min)}"></div>
        <div><label class="form-label">أقصى رسوم</label><input id="fee_max" type="number" min="0" step="any" class="form-input" value="${UI.esc(f.max)}" placeholder="مفيش"></div>
      </div>
      <label class="form-label mt-3">مين بيدفعها؟</label>
      <label style="display:block;padding:8px;border:1.5px solid var(--border);border-radius:10px;margin-bottom:6px;cursor:pointer;"><input type="radio" name="fee_payer" value="shop" ${f.payer !== 'customer' ? 'checked' : ''}> <b>🏪 المعرض</b> — وقت البيع يفكّرك هيتخصم منك كام. ولما تسحب فعلاً اكتب اللى اتخصم فى خانة «العمولة» فى «المصروفات والخزنة»، وساعتها يتسجّل مصروف</label>
      <label style="display:block;padding:8px;border:1.5px solid var(--border);border-radius:10px;cursor:pointer;"><input type="radio" name="fee_payer" value="customer" ${f.payer === 'customer' ? 'checked' : ''}> <b>👤 العميل</b> — وقت البيع البرنامج يقولك "خليه يحوّل كذا" ويضيف الرسوم على الفاتورة</label>
      ${PayMethods.FEE_HINTS[id] ? `<div style="font-size:11.5px;color:#92400e;margin-top:8px;">💡 الأرقام دى تقريبية من المعروف فى السوق — راجعها مع الشركة لأنها بتتغيّر.</div>` : ''}
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" data-esc onclick="document.getElementById('feeModal').remove()">إلغاء</button>
        <button class="btn btn-secondary" style="flex:1;" onclick="PayMethods.setFee('${id}',null);document.getElementById('feeModal').remove();SettingsModule.render()">مفيش رسوم</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="SettingsModule.saveFee('${id}')">💾 حفظ</button>
      </div></div>`;
    document.body.appendChild(d);
  },
  saveFee: (id) => {
    const v = (x) => document.getElementById(x)?.value;
    PayMethods.setFee(id, { pct: v('fee_pct'), min: v('fee_min'), max: v('fee_max'), payer: document.querySelector('input[name="fee_payer"]:checked')?.value });
    Core.log('رسوم طريقة دفع', `${PayMethods.shortName(id)}: ${v('fee_pct') || 0}%`);
    document.getElementById('feeModal')?.remove();
    UI.toast('✅ اتحفظت الرسوم', 'success');
    SettingsModule.render();
  },

  togglePayMethod: (id, val) => {
    if (!PayMethods.toggleActive(id, val)) return UI.toast('الكاش حساب أساسي لا يمكن تعطيله', 'error');
    Core.log('طرق التحصيل', `${PayMethods.shortName(id)} ${val ? 'تفعيل' : 'تعطيل'}`);
    Core.save();
    UI.toast(val ? 'تم تفعيل الطريقة' : 'تم تعطيل الطريقة', 'success');
    SettingsModule.render();
  },
  addPayMethod: () => {
    const name = document.getElementById('set_paymethod_name')?.value || '';
    const icon = document.getElementById('set_paymethod_icon')?.value || '💳';
    const res = PayMethods.addCustom(name, icon);
    if (!res.ok) return UI.toast(res.msg, 'error');
    Core.log('طرق التحصيل', `إضافة طريقة: ${name}`);
    Core.save();
    UI.toast('✅ تم إضافة الطريقة', 'success');
    SettingsModule.render();
  },
  // ✏️ تعديل الاسم — Modal مخصص (الـ prompt مش شغّال في Electron)
  renamePayMethod: (id) => {
    const m = PayMethods.get(id);
    if (!m) return;
    const old = document.getElementById('renamePmModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'renamePmModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:400px;text-align:right;">
        <h3 style="font-size:17px;font-weight:900;margin-bottom:12px;">✏️ تعديل اسم الطريقة</h3>
        <div class="login-field">
          <input type="text" id="rename_pm_val" class="form-input" value="${UI.esc(m.name)}"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();SettingsModule.doRenamePayMethod('${id}');}">
        </div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('renamePmModal').remove()">إلغاء</button>
          <button class="btn btn-primary" style="flex:1;" onclick="SettingsModule.doRenamePayMethod('${id}')">💾 حفظ</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('rename_pm_val')?.focus(), 100);
  },
  doRenamePayMethod: (id) => {
    const v = document.getElementById('rename_pm_val')?.value || '';
    if (!PayMethods.rename(id, v)) return UI.toast('اكتب اسماً صحيحاً', 'error');
    Core.save();
    document.getElementById('renamePmModal')?.remove();
    UI.toast('تم تعديل الاسم', 'success');
    SettingsModule.render();
  },
  removePayMethod: (id) => {
    const m = PayMethods.get(id);
    if (!m) return;
    if (!UI.confirm(`حذف طريقة "${m.name}"؟ (متاح فقط للطرق المعطّلة برصيد صفر)`)) return;
    const res = PayMethods.removeCustom(id);
    if (!res.ok) return UI.toast(res.msg, 'error');
    Core.log('طرق التحصيل', `حذف طريقة: ${m.name}`);
    Core.save();
    UI.toast('تم حذف الطريقة', 'success');
    SettingsModule.render();
  },
  setClosingScope: (scope) => {
    Core.get().settings.closingScope = scope;
    Core.log('نطاق الإقفال', scope === 'all' ? 'كل الحسابات' : 'الكاش فقط');
    Core.save();
    UI.toast(scope === 'all' ? 'الإقفال هيشمل كل الحسابات' : 'الإقفال هيشمل الكاش فقط', 'success');
    SettingsModule.render();
  },

  /* ============================================================
     🤝 تشغيل/إيقاف الدفع الخارجى
     ============================================================
     المفتاح ده واحد بس، وكل الشاشات بتقرا منه عن طريق
     PayMethods.externalEnabled() و optionsHTML(). فمفيش شاشة
     ممكن تنسى تطبّقه.

     ⚠️ الحركات الخارجية القديمة بتفضل مسجّلة زى ماهى — إحنا
     بنمنع الجديد بس، مابنعدّلش تاريخ. وبرضه هى مش فى الخزنة
     أصلاً، فالأرصدة مش بتتغيّر بالتعطيل.
     ============================================================ */
  toggleExternalPay: (val) => {
    const S = Core.get();
    S.settings.allowExternalPayment = !!val;
    Core.log('الدفع الخارجى', val ? 'مفعّل' : 'معطّل — الخزنة والحسابات فقط');
    Core.save();
    UI.toast(val
      ? 'الدفع الخارجى اتفعّل — هيظهر فى القوائم ومش بيدخل الخزنة'
      : 'الدفع الخارجى اتعطّل — البرنامج هيتعامل مع الخزنة والحسابات بس', 'success');
    SettingsModule.render();
  },


  // 📲 قوالب الرسائل
  /* بيانات تجريبية للمعاينة — نفس المتغيّرات اللى بتيجى من الشاشات */
  _SAMPLE: {
    name: 'محمود ناصف', amount: '7,800 ج', total: '12,500 ج', paid: '4,700 ج', debt: '7,800 ج',
    invoiceId: '54', items: '• جزم رجالي ×2 = 800 ج\n• شنطة جلد ×1 = 400 ج', remaining: '7,800 ج',
    supplied: '35,000 ج', balance: '6,000 ج', phone: '01012345678', balanceStatus: 'عليك 7,800 ج',
    dueDate: 'الأحد 15-11-2026', daysLate: '3', item: 'زيت عباد 1 لتر', qty: '2', price: '180 ج',
    deposit: '50 ج', remaining: '130 ج', method: 'كاش'
  },

  _renderTemplate: (key, title) => {
    const S = Core.get();
    const tpl = (S.settings.messages && S.settings.messages[key]) || '';
    const ctxVars = (typeof MsgVars !== 'undefined' && MsgVars.CONTEXT[key]) || [];
    const chips = (typeof MsgVars !== 'undefined') ? MsgVars.chipsHTML('msg_' + key, ctxVars) : '';
    return `
      <div style="margin-bottom: 18px; padding: 14px; background: var(--bg-elevated); border-radius: 8px; border-right: 4px solid #25D366;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
          <label style="font-weight: 800; font-size: 14px; color: var(--text-primary);">${title}</label>
          <button class="btn btn-secondary btn-sm" onclick="SettingsModule.resetMessage('${key}')">🔄 إعادة تعيين للافتراضي</button>
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            ${chips}
            <textarea id="msg_${key}" class="form-input" rows="9"
                      style="font-family: 'Cairo', Tahoma, sans-serif; font-size: 13px; line-height: 1.7; resize: vertical; padding: 12px;"
                      oninput="SettingsModule.saveMessage('${key}')">${UI.esc(tpl)}</textarea>
          </div>
          <div>
            <div style="font-size:12px;font-weight:800;margin-bottom:4px;">📱 المعاينة (ببيانات تجريبية — بالترويسة والتوقيع)</div>
            <div id="msgpv_${key}">${SettingsModule._msgPreviewHTML(tpl)}</div>
          </div>
        </div>
      </div>
    `;
  },

  _msgPreviewHTML: (tpl) => {
    if (typeof MsgVars === 'undefined') return '';
    const body = UI.fillTemplate(tpl, SettingsModule._SAMPLE);
    const full = (typeof Brand !== 'undefined' && Brand.compose) ? Brand.compose(body, { name: SettingsModule._SAMPLE.name }) : body;
    return MsgVars.bubbleHTML(full);
  },

  /* ============================================================
     💬 رسالة البداية والختام
     ============================================================ */
  _renderWrapPart: (part, title) => {
    const c = Brand.cfg();
    const on = part === 'intro' ? c.introEnabled : c.outroEnabled;
    const text = part === 'intro' ? c.introText : c.outroText;
    const chips = (typeof MsgVars !== 'undefined')
      ? MsgVars.chipsHTML('wrap_' + part, [['{name}', 'اسم العميل']], { noContact: true }) : '';
    return `
      <div style="margin-bottom: 14px; padding: 14px; background: var(--bg-elevated); border-radius: 8px; border-right: 4px solid #2563EB;">
        <div class="perm-row" style="padding:0 0 8px;border:none;">
          <div class="perm-info">
            <span class="perm-name">${title}</span>
            <span class="perm-desc">${on ? '✅ مفعّلة — بتتطبّق على كل الرسايل اللى بتخرج من البرنامج' : '⏸️ متوقفة'}</span>
          </div>
          <label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="SettingsModule.toggleWrapPart('${part}', this.checked)"><span class="slider"></span></label>
        </div>
        ${chips}
        <textarea id="wrap_${part}" class="form-input" rows="3"
                  style="font-family:'Cairo',Tahoma,sans-serif;font-size:13px;line-height:1.7;resize:vertical;padding:10px;"
                  oninput="SettingsModule.saveWrapPart('${part}')">${UI.esc(text || '')}</textarea>
      </div>`;
  },

  saveWrapPart: (part) => {
    const v = document.getElementById('wrap_' + part)?.value || '';
    Brand.setCfg(part === 'intro' ? { introText: v } : { outroText: v });
    SettingsModule._refreshAllPreviews();
  },

  toggleWrapPart: (part, val) => {
    Brand.setCfg(part === 'intro' ? { introEnabled: !!val } : { outroEnabled: !!val });
    Core.log('قوالب الرسائل', `${part === 'intro' ? 'رسالة البداية' : 'رسالة الختام'}: ${val ? 'مفعّلة' : 'متوقفة'}`);
    UI.toast(val ? 'اتفعّلت — هتظهر فى كل الرسايل' : 'اتوقفت', 'success');
    SettingsModule.render();
  },

  togglePreview: (val) => {
    if (typeof MsgPreview !== 'undefined') MsgPreview.setEnabled(val);
    else { Core.get().settings.waPreview = !!val; Core.save(); }
    UI.toast(val ? '👁️ أى رسالة هتظهر للمعاينة قبل ما تتبعت' : 'الرسايل هتتبعت على طول من غير معاينة', 'success');
    SettingsModule.render();
  },

  /* كل المعاينات بتتحدّث مع أى تغيير فى البداية/الختام/الترويسة */
  _refreshAllPreviews: () => {
    const S = Core.get();
    Object.keys(S.settings.messages || {}).forEach(k => {
      const box = document.getElementById('msgpv_' + k);
      if (box) box.innerHTML = SettingsModule._msgPreviewHTML(S.settings.messages[k]);
    });
    const b = document.getElementById('set_brand_preview');
    if (b) b.textContent = Brand.preview();
    if (SettingsModule.previewInvoice && document.getElementById('set_inv_preview')) SettingsModule.previewInvoice();
    if (SettingsModule.previewReturn && document.getElementById('set_ret_preview')) SettingsModule.previewReturn();
  },

  saveMessage: (key) => {
    const S = Core.get();
    const val = document.getElementById('msg_' + key)?.value || '';
    if (!S.settings.messages) S.settings.messages = {};
    S.settings.messages[key] = val;
    Core.save();
    const box = document.getElementById('msgpv_' + key);
    if (box) box.innerHTML = SettingsModule._msgPreviewHTML(val);
  },

  resetMessage: (key) => {
    if (!UI.confirm('إعادة تعيين هذا القالب للافتراضي؟ سيتم فقد التعديلات الحالية.')) return;
    const defaults = {
      customerDebtReminder: `السلام عليكم أ. {name} 🌹\n\nتذكير بسيط بخصوص حضرتك:\nالمتبقي عليكم لدينا: *{amount}*\n\nنتشرف بتعاملكم 💛\n{showroom}`,
      customerStatement: `السلام عليكم أ. {name} 🌹\n\nكشف حساب حضرتك:\n\n📊 إجمالي التعاملات: {total}\n✅ المدفوع: {paid}\n💰 المتبقي: *{debt}*\n\nنتشرف بتعاملكم 💛\n{showroom}`,
      salesInvoiceReceipt: `شكراً لتعاملكم معنا أ. {name} 🌹\n\n🧾 فاتورة رقم: #{invoiceId}\n\n📊 الإجمالي: {total}\n✅ المدفوع: {paid}\n💰 المتبقي: {remaining}\n\nنتشرف بزيارتكم مجدداً 💛\n{showroom}`,
      supplierBalanceNotice: `السلام عليكم أ. {name} 🌹\n\nبخصوص حساب التوريدات:\nالمستحق لحضرتك لدينا: *{amount}*\n\nوشكراً لتعاونكم 💼\n{showroom}`,
      supplierStatement: `السلام عليكم أ. {name} 🌹\n\nكشف حساب التوريدات:\n\n📦 إجمالي التوريدات: {supplied}\n✅ المدفوع: {paid}\n💰 الرصيد: *{balance}*\n\nوشكراً لتعاونكم 💼\n{showroom}`
    };
    const S = Core.get();
    if (!S.settings.messages) S.settings.messages = {};
    S.settings.messages[key] = defaults[key] || '';
    Core.save();
    UI.toast('تم إعادة التعيين', 'success');
    SettingsModule.render();
  },

  savePasswords: () => {
    const a = document.getElementById('set_pass_admin').value.trim();
    const s = document.getElementById('set_pass_assistant').value.trim();
    if (!a || !s) return UI.toast('لا يمكن ترك كلمة المرور فارغة', 'error');
    if (a === s) return UI.toast('كلمتا المرور يجب أن تكونا مختلفتين', 'error');
    // V19.9: مفيش أرقام صريحة — بتتحفظ بصمة على حسابى أول مدير وأول مساعد
    const adm = Auth.admins()[0], ast = Auth.activeUsers().find(u => u.role !== 'admin');
    const r1 = adm ? Auth.updateUser(adm.id, { pin: a }) : { ok: true };
    if (!r1.ok) return UI.toast(r1.msg, 'error');
    if (ast) { const r2 = Auth.updateUser(ast.id, { pin: s }); if (!r2.ok) return UI.toast(r2.msg, 'error'); }
    Core.log('تغيير كلمات المرور','');
    Core.save();
    UI.toast('تم تحديث كلمات المرور', 'success');
  },

  addC: () => {
    const v = document.getElementById('set_cat').value.trim();
    if (!v) return;
    const S = Core.get();
    if (S.settings.categories.includes(v) || v === Core.SUPPLIER_TYPE) return UI.toast('الفئة موجودة بالفعل', 'error');
    S.settings.categories.push(v); Core.save(); SettingsModule.render();
  },
  editC: async (i) => {
    const S = Core.get();
    const cur = S.settings.categories[i];
    if (cur === Core.SUPPLIER_TYPE) return;
    const v = await UI.ask({ title: '✏️ تعديل اسم الفئة', value: cur });
    if (v === null) return;
    const nv = v.trim(); if (!nv) return;
    // تحديث الفئة في كل العملاء اللى عليها نفس الاسم
    S.customers.forEach(c => { if (c.type === cur) c.type = nv; });
    S.settings.categories[i] = nv; Core.save(); UI.toast('تم تعديل الفئة', 'success'); SettingsModule.render();
  },
  rmC: (i) => {
    const S = Core.get();
    const cur = S.settings.categories[i];
    if (cur === Core.SUPPLIER_TYPE) return UI.toast('🚚 الموردين نوع ثابت فى البرنامج — مايتمسحش', 'info');
    const n = S.customers.filter(c => c.type === cur).length;
    if (!UI.confirm(`حذف فئة "${cur}"؟${n ? `\n\n${n} عميل عليها هيبقوا "بدون فئة" — وحساباتهم زى ما هى.` : ''}`)) return;
    S.customers.forEach(c => { if (c.type === cur) c.type = ''; });
    S.settings.categories.splice(i, 1); Core.log('حذف فئة', cur); Core.save(); SettingsModule.render();
  },

  saveN: () => {
    const v = document.getElementById('set_name').value.trim();
    if (!v) return;
    Core.get().settings.showroomName = v; Core.save();
    document.getElementById('sidebarShowroomName').innerText = v;
    document.getElementById('printShowroomName').innerText = v;
    UI.toast('تم الحفظ', 'success');
  },

  saveCC: () => {
    const v = document.getElementById('set_cc').value.replace(/[^\d]/g, '');
    if (!v) return UI.toast('أدخل كود دولة صحيح', 'error');
    Core.get().settings.countryCode = v; Core.save();
    UI.toast('تم حفظ كود الدولة', 'success');
  },

  toggleCard: (k, val) => {
    const S = Core.get();
    const target = SettingsModule.roleTab === 'assistant' ? 'dashboardCardsAssistant' : 'dashboardCards';
    if (!S.settings[target]) S.settings[target] = {};
    S.settings[target][k] = val;
    Core.save();
    UI.toast('تم تحديث لوحة التحكم', 'success');
  },
  addBucket: () => {
    const v = document.getElementById('set_bucket').value.trim();
    if (!v) return;
    const S = Core.get();
    if (S.settings.expenseBuckets.includes(v)) return UI.toast('البند موجود', 'error');
    S.settings.expenseBuckets.push(v); Core.save(); SettingsModule.render();
  },
  rmBucket: (i) => {
    const S = Core.get();
    if (!UI.confirm('حذف هذا البند؟')) return;
    S.settings.expenseBuckets.splice(i, 1); Core.save(); SettingsModule.render();
  },

  doImport: (input) => {
    const file = input.files[0]; if (!file) return;
    if (!UI.confirm('سيستبدل الاستيراد كل البيانات الحالية. متأكد؟')) { input.value = ''; return; }
    Core.importFile(file, (ok) => {
      input.value = '';
      if (ok) { UI.toast('تم استيراد النسخة بنجاح', 'success'); App.refreshAll(); SettingsModule.render(); }
      else UI.toast('الملف غير صالح', 'error');
    });
  },

  restore: (i) => {
    if (!UI.confirm('الرجوع لهذه النسخة سيستبدل بياناتك الحالية. متأكد؟')) return;
    if (Core.restoreSnapshot(i)) { UI.toast('تم الرجوع للنسخة المختارة', 'success'); App.refreshAll(); SettingsModule.render(); }
    else UI.toast('تعذّر الاسترجاع', 'error');
  },

  /* ============================================================
     🔄 ترحيل كل العملاء للنظام المحاسبي الموحّد
     ============================================================ */
  migrateAllContacts: () => {
    if (typeof ContactLedger === 'undefined') return UI.toast('النظام الموحّد غير متاح', 'error');
    if (!UI.confirm('هيتم ترحيل أرصدة كل العملاء والموردين للنظام الموحّد كرصيد افتتاحي.\n\nمفيش أي بيانات هتضيع، والنظام القديم هيفضل شغّال.\n\nمتأكد؟')) return;

    const S = Core.get();
    let migrated = 0, skipped = 0;
    (S.customers || []).forEach(c => {
      if (c._ledgerMigrated) { skipped++; return; }
      ContactLedger.ensureMigrated(c.id);
      migrated++;
    });
    Core.log('ترحيل جماعي للنظام الموحّد', `${migrated} جهة تعامل`);
    Core.save();

    const statusEl = document.getElementById('migration_status');
    if (statusEl) {
      statusEl.innerHTML = `<div class="tint-green" style="padding:10px 12px;border-radius:6px;color:inherit;font-weight:700;">✅ تم ترحيل ${migrated} جهة تعامل${skipped > 0 ? ` (${skipped} كانت مُرحّلة بالفعل)` : ''}</div>`;
    }
    UI.toast(`✅ تم ترحيل ${migrated} جهة تعامل`, 'success');
  },

  /* ============================================================
     🚨 Reset System — تصفير الأقسام (Danger Zone)
     خطوتين: (1) confirm أولي (2) Modal للباسورد والتأكيد
     ============================================================ */
  resetSection: (section) => {
    const S = Core.get();
    const labels = {
      sales:     { name: 'المبيعات والمرتجعات', items: 'فاتورة', count: S.invoices.length, emoji: '🛒' },
      expenses:  { name: 'المصروفات والخزنة', items: 'حركة', count: S.expenses.length, emoji: '💸' },
      suppliers: { name: 'الموردين والتوريدات', items: 'توريد', count: S.supplies.length, emoji: '🚚' },
      customers: { name: 'ديون العملاء', items: 'عميل', count: Balances.totals().lists.custOnThem.length, emoji: '👥' },
      inventory: { name: 'المخزون والأصناف', items: 'صنف', count: S.inventory.length, emoji: '📦' },
      auditLog:  { name: 'سجل المراجعة', items: 'سجل', count: S.auditLog.length, emoji: '📝' },
      all:       { name: 'كل البيانات (تصفير شامل)', items: 'سجل', count: 'الكل', emoji: '🔥' }
    };

    const info = labels[section];
    if (!info) return;

    // 1️⃣ تأكيد أولي بزرار
    const msg1 = `${info.emoji} تصفير ${info.name}\n\n` +
                 `العدد الحالي: ${info.count} ${info.items}\n\n` +
                 `⚠️ هذه العملية لا يمكن التراجع عنها!\n` +
                 `سيتم عمل نسخة احتياطية تلقائية قبل التنفيذ.\n\n` +
                 `هل تريد المتابعة؟`;
    if (!confirm(msg1)) return;

    // 2️⃣ Modal مخصص للباسورد + التأكيد النهائي
    SettingsModule._openResetModal(section, info);
  },

  // ✨ Modal مخصص للباسورد + التأكيد (بديل لـ prompt اللي مش شغّال في Electron)
  _openResetModal: (section, info) => {
    // نشيل أي modal قديم لو موجود
    const old = document.getElementById('resetModal');
    if (old) old.remove();

    // ننشئ modal جديد
    const modal = document.createElement('div');
    modal.id = 'resetModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width: 480px; text-align: right;">
        <div style="text-align: center; margin-bottom: 16px;">
          <div style="font-size: 48px; margin-bottom: 8px;">${info.emoji}</div>
          <h2 style="font-size: 20px; font-weight: 900; color: var(--red); margin: 0 0 4px;">تصفير ${info.name}</h2>
          <p style="font-size: 12px; color: var(--text-secondary); margin: 0;">العدد الحالي: ${info.count} ${info.items}</p>
        </div>

        <div style="background: var(--red-dim); border-right: 4px solid var(--red); padding: 10px 12px; border-radius: 6px; margin-bottom: 16px; font-size: 12px; line-height: 1.7;">
          ⚠️ <strong>تنبيه:</strong> هذه العملية <strong>لا يمكن التراجع عنها</strong>.<br>
          سيتم عمل نسخة احتياطية تلقائية أولاً.
        </div>

        <div class="login-field">
          <label class="form-label">🔐 كلمة مرور المدير</label>
          <input type="password" id="resetPasswordInput" class="form-input"
                 placeholder="••••••••"
                 autocomplete="off"
                 style="text-align: center; letter-spacing: 4px;"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();SettingsModule._confirmReset('${section}');}else if(event.key==='Escape'){event.preventDefault();SettingsModule._closeResetModal();}">
        </div>

        <div id="resetModalError" style="color: var(--red); font-weight: bold; font-size: 12px; min-height: 16px; margin-bottom: 10px; text-align: center;"></div>

        <div style="display: flex; gap: 8px;">
          <button class="btn btn-secondary" style="flex: 0 0 30%;" onclick="SettingsModule._closeResetModal()">إلغاء</button>
          <button class="btn btn-danger" style="flex: 1;" onclick="SettingsModule._confirmReset('${section}')">🔥 تنفيذ التصفير</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    // التركيز على حقل الباسورد تلقائياً
    setTimeout(() => {
      const pwInput = document.getElementById('resetPasswordInput');
      if (pwInput) pwInput.focus();
    }, 150);
  },

  _closeResetModal: () => {
    const modal = document.getElementById('resetModal');
    if (modal) modal.remove();
  },

  _confirmReset: (section) => {
    const S = Core.get();
    const labels = {
      sales: 'المبيعات والمرتجعات', expenses: 'المصروفات والخزنة',
      suppliers: 'الموردين والتوريدات', customers: 'ديون العملاء',
      inventory: 'المخزون والأصناف', auditLog: 'سجل المراجعة',
      all: 'كل البيانات (تصفير شامل)'
    };

    const pw = document.getElementById('resetPasswordInput').value;
    const errEl = document.getElementById('resetModalError');

    // 🔐 V19.9: رقم مدير (بصمة + قفل بعد 5 محاولات) — مش مقارنة passAdmin
    const chk = Auth.checkAdmin(pw, 'تصفير ' + labels[section]);
    if (chk.locked) { errEl.textContent = Auth.lockMsg(chk.locked); return; }
    if (!chk.admin) {
      errEl.textContent = '❌ الرقم السرى غلط';
      Core.log('محاولة تصفير فاشلة', labels[section] + ' (رقم غلط)');
      Core.save();
      return;
    }

    // ✅ كله تمام - نقفل الـ modal ونبدأ التنفيذ
    SettingsModule._closeResetModal();

    // نعرض مؤشر "جاري التنفيذ" فوراً قبل العملية التقيلة
    UI.toast('⏳ جاري عمل نسخة احتياطية وتصفير البيانات...', 'info');

    // نأجّل العملية التقيلة لإطار العرض التالي عشان الـ UI ما يهنّجش
    // (الـ toast يظهر الأول، ثم تشتغل العملية)
    setTimeout(() => {
      // 💾 V19.9 (P0-3): نسخة كاملة على الجهاز قبل التصفير (مش جوه localStorage)
      const bk = Core.backupNow('تصفير ' + labels[section]);
      if (!bk || (!bk.ok && !bk.skipped)) {
        UI.toast('❌ مقدرتش أعمل نسخة احتياطية على الجهاز — التصفير اتلغى عشان بياناتك', 'error');
        return;
      }
      // التنفيذ الفعلي
      SettingsModule._doReset(section);
      Core.log('تصفير ' + labels[section], 'تم بنجاح');
      Core.save();
      // ✅ فحص بعد التصفير: ديون العملاء لازم تبقى صفر فى "ديون العملاء" و"الكل"
      let warn = '';
      if (section === 'customers' || section === 'all') {
        const left = (Core.get().customers || []).filter(c => Math.abs(Balances.of(c.id)) > 0.004);
        if (left.length) warn = ` — ⚠️ ${left.length} حساب لسه فيه رصيد`;
      }
      try { Balances.audit && Balances.audit(true); } catch (_) {}
      UI.toast(`✅ تم تصفير ${labels[section]}${bk.path ? ' (اتحفظت نسخة على الجهاز)' : ''}${warn}`, warn ? 'warning' : 'success');
      if (typeof App !== 'undefined' && App.refreshAll) App.refreshAll();
      SettingsModule.render();
    }, 50);
  },

  /* ============================================================
     🧹 V19.9 (P0-3): التصفير بقى بينضّف كل اللى مرتبط بالقسم
     ============================================================
     قبل كده الدفتر (contactLedger و supplierLedger) ومستندات تعديل
     الفواتير كانوا بيفضلوا، فالعميل يفضل عليه فلوس فواتير ممسوحة،
     والتصفير الشامل يخلى عميل رقم 1 الجديد يورث حركات القديم.
     الحركات المالية اللى بتتشال بيتعكس أثرها على أرصدة طرق الدفع
     (الرصيد = مجموع الحركات — قاعدة 5)، إلا "الكل" بيصفّر كل حاجة.
     ============================================================ */
  _doReset: (section) => {
    const S = Core.get();
    const SUP = Core.SUPPLIER_TYPE;
    const isSup = (cid) => { const c = (S.customers || []).find(x => x.id === cid); return !!(c && c.type === SUP); };
    S.nextIds = S.nextIds || {};
    S.methodBalances = S.methodBalances || {};
    // يشيل الحركات ويعكس أثرها على أرصدة طرق الدفع
    const dropMoves = (pred) => {
      const keep = [];
      (S.cashMoves || []).forEach(m => {
        if (!pred(m)) return keep.push(m);
        if (m.methodId) {
          const amt = parseFloat(m.amount) || 0;
          const cur = S.methodBalances[m.methodId] || 0;
          S.methodBalances[m.methodId] = Math.round((cur + (m.dir === 'in' ? -amt : amt)) * 100) / 100;
        }
      });
      S.cashMoves = keep;
    };
    /* 💸 V20.6: قسم المصروفات — الفلوس بترجع لنفس الحساب، والكاش (الدُرج) معاهم.
       الكاش رصيده فى safeBalance مش فى methodBalances، عشان كده dropMoves اللى فوق مابيرجّعوش
       (المبيعات والموردين لسه عليها — مستنية قرار أحمد لأنها بتنقّص الدُرج). */
    const dropExpMoves = (pred) => {
      const all = S.cashMoves || [], gone = new Set(all.filter(pred));   // الحركة نفسها مش رقمها (فيه داتا قديمة أرقامها متكررة)
      const back = new Set([...gone].map(m => m.reversedBy).filter(Boolean));
      all.forEach(m => { if (m.kind === 'reversal' && back.has(m.id)) gone.add(m); });   // رسوم رجعت مع إلغاء التحويل
      gone.forEach(m => {
        const mid = CashLedger._methodOf(m), amt = parseFloat(m.amount) || 0; if (!mid) return;
        PayMethods._setBalance(mid, PayMethods.getBalance(mid) + (m.dir === 'in' ? -amt : amt));
      });
      S.cashMoves = all.filter(m => !gone.has(m));
    };
    const SALE_REFS = ['invoice', 'return', 'invoiceEdit', 'exchange', 'layaway', 'barter'];
    const SALE_KINDS = ['sale-payment', 'return-refund', 'refund', 'deposit', 'deposit-refund'];
    const SALE_TYPES = ['تحصيل فاتورة', 'استرداد مرتجع', 'مبيعات', 'مرتجع', 'مبيعات نقدية'];
    const EXP_KINDS = ['expense', 'business', 'personal', 'personal-withdraw', 'stock', 'transfer-fee', 'expense-adjust', 'expense-refund'];
    const SUP_KINDS = ['supply-payment', 'supplier-payment', 'supply-refund', 'supplier-refund', 'supplier-deposit'];
    const SUP_REFS = ['supply', 'purchaseReturn', 'supplierPayment'];

    switch (section) {
      case 'sales':
        S.invoices = []; S.returns = []; S.layaways = []; S.invoiceEdits = [];
        S.exchanges = [];
        S.contactLedger = (S.contactLedger || []).filter(e => !SALE_REFS.includes(e.refType));
        dropMoves(m => SALE_KINDS.includes(m.kind) || SALE_REFS.includes(m.refType) || SALE_TYPES.includes(m.type));
        ['inv', 'ret', 'lay', 'iedit', 'exch', 'barter'].forEach(k => { if (S.nextIds[k] !== undefined) S.nextIds[k] = 1; });
        break;

      case 'expenses':
        S.expenses = [];
        dropExpMoves(m => EXP_KINDS.includes(m.kind) || (m.kind === 'close-diff' && m.dir === 'out') || m.type === 'مصروف' || m.type === 'رسوم تحويل');
        S.nextIds.exp = 1;
        break;

      case 'suppliers':
        S.supplies = []; S.purchaseReturns = []; S.supplierWithdrawals = [];
        S.supplierLedger = [];
        S.contactLedger = (S.contactLedger || []).filter(e => !(isSup(e.contactId) || SUP_REFS.includes(e.refType)));
        S.customers.forEach(c => { c.supplierDebt = 0; if (c.type === SUP) c.debt = 0; });
        dropMoves(m => SUP_KINDS.includes(m.kind) || SUP_REFS.includes(m.refType) || m.type === 'سداد للمورد' || m.type === 'سداد توريد' || m.type === 'سحب بضاعة (مورد)');
        ['sup', 'supwd', 'pret', 'ledger'].forEach(k => { if (S.nextIds[k] !== undefined) S.nextIds[k] = 1; });
        break;

      case 'customers':
        // سطور العملاء بس (الموردين ليهم قسمهم)
        S.contactLedger = (S.contactLedger || []).filter(e => isSup(e.contactId));
        S.customers.forEach(c => { if (c.type !== SUP) c.debt = 0; });
        if (!S.contactLedger.length) S.nextIds.cledger = 1;
        break;

      case 'inventory':
        S.inventory = []; S.inbound = []; S.bundles = [];   // 🎁 V20.6: الباكج من غير أصنافه مالوش معنى
        S.nextIds.item = 1; S.nextIds.bundle = 1;
        break;

      case 'auditLog':
        S.auditLog = [];
        break;

      case 'all': {
        // نحافظ على الإعدادات بالكامل (أسماء، موظفين، صلاحيات، فئات)
        const keepSettings = JSON.parse(JSON.stringify(S.settings));
        ['inventory', 'invoices', 'customers', 'returns', 'layaways', 'expenses', 'inbound', 'supplies', 'purchaseReturns',
         'supplierWithdrawals', 'cashMoves', 'auditLog', 'contactLedger', 'supplierLedger', 'invoiceEdits', 'exchanges', 'bundles',
         'waQueue', 'shifts', 'wastage'].forEach(k => { if (Array.isArray(S[k])) S[k] = []; });
        S.safeBalance = 0;
        S.methodBalances = {};
        // كل العدّادات من الأول — بما فيها اللى اتضافت فى نسخ بعد كده
        Object.keys(S.nextIds).forEach(k => { S.nextIds[k] = 1; });
        Object.assign(S.nextIds, { cust: 1, item: 1, inv: 1, ret: 1, lay: 1, exp: 1, sup: 1, cash: 1, supwd: 1, cledger: 1, iedit: 1, cashMove: 1 });
        S.settings = keepSettings;
        break;
      }
    }
    if (typeof SalesBook !== 'undefined' && SalesBook.invalidate) SalesBook.invalidate();
    if (typeof ContactLedger !== 'undefined' && ContactLedger.invalidate) ContactLedger.invalidate();
    if (typeof Balances !== 'undefined' && Balances.syncLegacy) { try { Balances.syncLegacy(); } catch (_) {} }
  }
};

