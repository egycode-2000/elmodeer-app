/* ============================================================
   expenses.js — المصروفات والخزن والحسابات (متعدد طرق التحصيل)
   ============================================================
   💳 كل طريقة تحصيل = حساب مستقل برصيد:
   كاش (الخزنة) + فودافون/اتصالات/أورانج كاش + إنستا باي + أي
   طريقة يضيفها صاحب المعرض من الإعدادات.
   الشاشة بتوفر: أرصدة لحظية، إيداع/سحب من أي حساب، تحويل بين
   الحسابات برسوم اختيارية، مصروفات تُدفع من أي حساب، وكشف
   مركزي بفلتر لكل حساب.
   ============================================================ */
'use strict';

const ExpensesModule = {
  _stmtMethod: 'all',   // فلتر كشف الحسابات الحالي

  render: () => {
    const S = Core.get();
    const canManage = Auth.hasPerm('manageExpenses');
    let rows = '';
    // 📦 الدفع للمورد مش مصروف — بيظهر فى حساب المورد وكشف الحسابات
    S.expenses.slice().reverse().filter(e => e.kind !== 'stock').forEach(e => {
      const kind = e.kind || 'business';
      const kindBadge = kind === 'personal'
        ? '<span class="badge badge-blue">👤 مسحوبات صاحب المعرض</span>'
        : '<span class="badge badge-red">🏢 مصروف شغل</span>';
      rows += `<tr>
        <td>${kindBadge}</td>
        <td><span class="badge badge-gold">${UI.esc(e.bucket || 'متنوع')}</span></td>
        <td>${UI.esc(e.reason)}${e.payee ? ` <span class="badge badge-blue">👤 ${UI.esc(e.payee)}</span>` : ''}</td>
        <td class="text-red-600 font-bold">${UI.cur(e.amount)}</td>
        <td>${UI.dateTime(e.date)}</td>
        ${canManage ? (e.accrual ? `<td class="hide-print"><span class="badge badge-gray" title="بيتعدّل أو يتلغى من شاشة المسير">👥 من المسير</span></td>` : `<td class="hide-print">
          <button class="btn btn-secondary btn-sm" onclick="ExpensesModule.openEdit(${e.id})">✏️ تعديل</button>
          <button class="btn btn-danger btn-sm" onclick="ExpensesModule.del(${e.id})">🗑️</button>
        </td>`) : ''}
      </tr>`;
    });

    // 📂 البند إجبارى + "بند جديد" من نفس الشاشة
    let bucketOpts = '<option value="">— اختار البند —</option>';
    S.settings.expenseBuckets.filter(b => b !== 'سحب شخصي' && b !== 'توريد بضاعة')
      .forEach(b => bucketOpts += `<option value="${UI.esc(b)}">${UI.esc(b)}</option>`);
    bucketOpts += '<option value="__new">➕ بند جديد…</option>';
    const payees = ExpensesModule._payees();

    // 💳 كروت أرصدة الحسابات
    const methods = PayMethods.active();
    const balanceCards = methods.map(m => `
      <div style="flex:1;min-width:140px;background:${m.color}12;border:1.5px solid ${m.color}44;border-radius:10px;padding:10px 12px;text-align:center;">
        <div style="font-size:12px;font-weight:800;color:${m.color};">${m.icon} ${UI.esc(m.name)}</div>
        <div style="font-size:19px;font-weight:900;margin-top:4px;">${UI.cur(PayMethods.getBalance(m.id))}</div>
      </div>`).join('');

    const methodOpts = PayMethods.optionsHTML('cash');

    // 🚚 الموردين (اللى ليهم مستحقات الأول) — للتحويل كسداد
    const supplierOpts = (S.customers || [])
      .map(c => ({ c, bal: (typeof SuppliersLedger !== 'undefined') ? SuppliersLedger.calculateBalance(c.id) : (c.supplierDebt || 0) }))
      .filter(x => x.bal > 0.01 || (x.c.type === 'الموردين'))
      .sort((a, b) => b.bal - a.bal)
      .map(x => `<option value="${x.c.id}">${UI.esc(x.c.name)}${x.bal > 0.01 ? ` — مستحق ${UI.cur(x.bal)}` : ''}</option>`)
      .join('') || '<option value="">لا يوجد موردين</option>';

    const fUI = canManage ? `
      <div class="card hide-print">
        <h3 class="card-title">💳 الخزن والحسابات — إجمالي الفلوس: <span class="text-yellow-600">${UI.cur(PayMethods.totalBalance())}</span></h3>
        <div class="flex gap-2" style="flex-wrap:wrap;margin-bottom:14px;">${balanceCards}</div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div class="border rounded-lg p-4">
            <label class="form-label text-green-700">📥 إيداع (من صاحب المعرض أو أى مصدر تانى)</label>
            <select id="cash_dep_method" class="form-select form-input-sm mb-2">${methodOpts}</select>
            <div class="flex gap-2"><input type="number" id="cash_dep" class="form-input" placeholder="القيمة" min="0"><button class="btn btn-success" onclick="ExpensesModule.deposit()">إيداع</button></div>
          </div>
          <div class="border rounded-lg p-4">
            <label class="form-label text-red-600">👤 مسحوبات صاحب المعرض (مش بتتخصم من الأرباح)</label>
            <select id="cash_wd_method" class="form-select form-input-sm mb-2">${methodOpts}</select>
            <div class="flex gap-2"><input type="number" id="cash_wd" class="form-input" placeholder="القيمة" min="0"><button class="btn btn-danger" onclick="ExpensesModule.withdraw()">سحب</button></div>
          </div>
          <div class="border rounded-lg p-4" style="border-color:#2563EB;">
            <label class="form-label" style="color:#2563EB;">🔁 تحويل من حساب</label>
            <div class="grid grid-cols-2 gap-2 mb-2">
              <div>
                <span style="font-size:10px;color:var(--text-secondary);">من حساب</span>
                <select id="tr_from" class="form-select form-input-sm" onchange="ExpensesModule.trFeeSuggest()">${methodOpts}</select>
              </div>
              <div>
                <span style="font-size:10px;color:var(--text-secondary);">الوجهة</span>
                <select id="tr_dest_type" class="form-select form-input-sm" onchange="ExpensesModule.trDestChanged()">
                  <option value="account">💳 حساب تاني</option>
                  <option value="supplier">🚚 سداد لمورد</option>
                </select>
              </div>
            </div>
            <div id="tr_to_wrap" class="mb-2">
              <span style="font-size:10px;color:var(--text-secondary);">إلى حساب</span>
              <select id="tr_to" class="form-select form-input-sm" onchange="ExpensesModule.trFeeSuggest()">${methodOpts}</select>
            </div>
            <div id="tr_sup_wrap" class="mb-2 hidden">
              <span style="font-size:10px;color:var(--text-secondary);">المورد</span>
              <select id="tr_supplier" class="form-select form-input-sm">${supplierOpts}</select>
            </div>
            <div class="grid grid-cols-2 gap-2 mb-2">
              <input type="number" id="tr_amount" class="form-input form-input-sm" placeholder="المبلغ" min="0" oninput="ExpensesModule.trFeeSuggest()">
              <input type="number" id="tr_fee" class="form-input form-input-sm" placeholder="العمولة (اختياري)" min="0" oninput="this.dataset.touched='1'">
            </div>
            <div id="tr_fee_hint" style="font-size:11.5px;color:#92400e;font-weight:700;min-height:0;margin-bottom:4px;"></div>
            <div class="flex gap-2">
              <input type="text" id="tr_note" class="form-input form-input-sm" placeholder="ملاحظة (اختياري)" style="flex:1;">
              <button id="tr_btn" class="btn btn-sm" style="background:#2563EB;color:white;border:none;" onclick="ExpensesModule.transfer()">🔁 تحويل</button>
            </div>
            <div class="text-xs text-gray-500 mt-2">العمولة بتطلع من المبلغ (يوصل المبلغ ناقص العمولة) وتتسجّل مصروف شغل. للخزن والقواعد المحفوظة: <a href="#" onclick="DashboardModule.nav('accounts');return false;">💰 الحسابات</a></div>
          </div>
        </div>
      </div>

      <div class="card hide-print"><h3 class="card-title text-red-600">💸 صرف نقدية (مصروف شغل)</h3>
      <div class="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
        <div><label class="form-label">بند الصرف *</label><select id="exp_bucket" class="form-select" onchange="ExpensesModule.onBucket()">${bucketOpts}</select>
          <input type="text" id="exp_new_bucket" class="form-input mt-1" placeholder="✍️ اسم البند الجديد" style="display:none;"></div>
        <div id="exp_payee_wrap" style="display:none;"><label class="form-label">👤 لمين؟</label><input type="text" id="exp_payee" class="form-input" list="exp_payee_list" placeholder="اسم الموظف">
          <datalist id="exp_payee_list">${payees.map(p => `<option value="${UI.esc(p)}">`).join('')}</datalist></div>
        <div><label class="form-label">البيان</label><input type="text" id="exp_rsn" class="form-input" placeholder="مثال: إيجار شهر يونيو"></div>
        <div><label class="form-label">القيمة</label><input type="number" id="exp_amt" class="form-input" placeholder="القيمة" min="0"></div>
        <div><label class="form-label">💳 يُدفع من</label><select id="exp_method" class="form-select">${methodOpts}</select></div>
        <button class="btn btn-danger" onclick="ExpensesModule.sub()">🏢 إضافة مصروف شغل</button>
      </div>
      <div class="text-xs text-gray-500 mt-2">يخصم من الحساب المختار + من الأرباح (تكلفة حقيقية للشغل)</div>
      <div class="mt-3"><button class="btn" style="background:#2563EB;color:white;border:none;" onclick="ExpensesModule.openCashStatement()">📊 كشف الحسابات المركزي (كل الحركات)</button></div>
      </div>` : '';

    document.getElementById('page-expenses').innerHTML = `${fUI}
      <div class="card"><h3 class="card-title">سجل المصروفات والسحب</h3>
        <div class="table-wrapper"><table>
          <thead><tr><th>النوع</th><th>البند</th><th>السبب</th><th>القيمة</th><th>التوقيت</th>${canManage ? '<th class="hide-print">إجراء</th>' : ''}</tr></thead>
          <tbody>${rows || `<tr><td colspan="${canManage ? 6 : 5}" class="text-center py-6">لا حركات مسجلة</td></tr>`}</tbody>
        </table></div>
      </div>`;
  },

  /* ============================================================
     📊 كشف الحسابات المركزي (كل الحركات — بفلتر لكل حساب)
     ============================================================ */
  openCashStatement: (methodId) => {
    const S = Core.get();
    if (typeof CashLedger === 'undefined') return UI.toast('نظام كشف الخزنة غير متاح', 'error');

    ExpensesModule._stmtMethod = methodId || ExpensesModule._stmtMethod || 'all';
    const cur = ExpensesModule._stmtMethod;
    const statement = CashLedger.getStatement(null, null, cur);
    const summary = CashLedger.summary(null, null, cur);

    // أزرار الفلتر (كل الحسابات + كل طريقة نشطة)
    const filterBtns = [`<button class="btn btn-sm ${cur === 'all' ? 'btn-primary' : 'btn-secondary'}" onclick="ExpensesModule.openCashStatement('all')">📊 كل الحسابات</button>`]
      .concat(PayMethods.active().map(m =>
        `<button class="btn btn-sm ${cur === m.id ? 'btn-primary' : 'btn-secondary'}" onclick="ExpensesModule.openCashStatement('${m.id}')">${m.icon} ${UI.esc(m.name)}</button>`
      )).join(' ');

    let rows = '';
    if (!statement.length) {
      rows = '<tr><td colspan="6" class="text-center py-6" style="color:var(--text-secondary);">لا توجد حركات</td></tr>';
    } else {
      statement.slice().reverse().forEach(m => {
        const inCell = m.dir === 'in' ? `<span style="color:var(--green);font-weight:800;">+${UI.cur(m.amount)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        const outCell = m.dir === 'out' ? `<span style="color:var(--red);font-weight:800;">−${UI.cur(m.amount)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        rows += `<tr>
          <td style="font-size:13px;">${UI.esc(m.label)}</td>
          <td style="text-align:center;">${PayMethods.badge(m.methodId)}</td>
          <td style="text-align:center;font-size:12px;color:var(--text-secondary);">${UI.dateTime(m.date)}</td>
          <td style="text-align:center;">${inCell}</td>
          <td style="text-align:center;">${outCell}</td>
          <td style="text-align:center;font-weight:800;">${UI.cur(m.runningBalance)}</td>
        </tr>`;
      });
    }

    const title = cur === 'all' ? '💳 كشف الحسابات المركزي (كل الطرق)' : `${PayMethods.label(cur)} — كشف الحساب`;
    const old = document.getElementById('cashStmtModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'cashStmtModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:860px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;border-bottom:3px solid #2563EB;padding-bottom:12px;margin-bottom:14px;">
          <div style="font-size:20px;font-weight:900;color:#2563EB;">${title}</div>
          <div style="font-size:12px;color:var(--text-secondary);">${summary.count} حركة • الرصيد الحالي: ${UI.cur(summary.currentBalance)}</div>
        </div>

        <div class="flex gap-1 hide-print" style="flex-wrap:wrap;margin-bottom:12px;justify-content:center;">${filterBtns}</div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:14px;">
          <div class="tint-green" style="padding:10px;border-radius:8px;text-align:center;">
            <div style="font-size:11px;color:inherit;opacity:0.85;">إجمالي الوارد</div>
            <div style="font-size:18px;font-weight:900;color:inherit;">${UI.cur(summary.totalIn)}</div>
          </div>
          <div class="tint-red" style="padding:10px;border-radius:8px;text-align:center;">
            <div style="font-size:11px;color:inherit;opacity:0.85;">إجمالي الصادر</div>
            <div style="font-size:18px;font-weight:900;color:inherit;">${UI.cur(summary.totalOut)}</div>
          </div>
          <div class="tint-blue" style="padding:10px;border-radius:8px;text-align:center;">
            <div style="font-size:11px;color:inherit;opacity:0.85;">الصافي</div>
            <div style="font-size:18px;font-weight:900;color:inherit;">${UI.cur(summary.net)}</div>
          </div>
        </div>

        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>البيان</th>
                <th style="text-align:center;">الحساب</th>
                <th style="text-align:center;">التوقيت</th>
                <th style="text-align:center;">وارد</th>
                <th style="text-align:center;">صادر</th>
                <th style="text-align:center;">الرصيد</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </div>

        <button class="btn btn-secondary w-full" style="margin-top:12px;" onclick="document.getElementById('cashStmtModal').remove()">إغلاق</button>
      </div>
    `;
    document.body.appendChild(modal);
  },

  /* ============================================================
     🔁 تحويل بين الحسابات (مع رسوم اختيارية)
     ============================================================ */
  /* 🔀 تبديل الوجهة: حساب تانى ولا سداد لمورد */
  trDestChanged: () => {
    const isSupplier = document.getElementById('tr_dest_type')?.value === 'supplier';
    document.getElementById('tr_to_wrap')?.classList.toggle('hidden', isSupplier);
    document.getElementById('tr_sup_wrap')?.classList.toggle('hidden', !isSupplier);
    const btn = document.getElementById('tr_btn');
    if (btn) {
      btn.textContent = isSupplier ? '🚚 سداد' : '🔁 تحويل';
      btn.style.background = isSupplier ? '#0891b2' : '#2563EB';
    }
  },

  /* 💸 V20.3: العمولة بالجهة اللى رايحة لها (قاعدة «نوع الحساب × الخزنة» من Safes)
     — قبل كده كانت بتتقترح على حسب المحفظة اللى خارج منها، وده كان غلط. */
  trFeeSuggest: () => {
    const from = document.getElementById('tr_from')?.value, amt = parseFloat(document.getElementById('tr_amount')?.value) || 0;
    const isSupplier = document.getElementById('tr_dest_type')?.value === 'supplier';
    const to = document.getElementById('tr_to')?.value;
    const feeEl = document.getElementById('tr_fee'), hint = document.getElementById('tr_fee_hint');
    if (!feeEl || typeof Safes === 'undefined') return;
    const sg = isSupplier ? { fee: 0 } : Safes.feeSuggest(from, to, amt);
    if (!feeEl.dataset.touched) feeEl.value = sg.fee > 0 ? sg.fee : '';
    if (hint) hint.textContent = sg.fee > 0 ? `💡 عمولة محفوظة (${PayMethods.shortName(from)} ← ${PayMethods.shortName(to)}) ${Explain.money(sg.fee)} — هتطلع من المبلغ وتتسجّل مصروف` : '';
  },

  transfer: () => {
    const isSupplier = document.getElementById('tr_dest_type')?.value === 'supplier';
    if (isSupplier) return ExpensesModule.transferToSupplier();

    const from = document.getElementById('tr_from')?.value;
    const to = document.getElementById('tr_to')?.value;
    const amount = parseFloat(document.getElementById('tr_amount')?.value) || 0;
    const fee = parseFloat(document.getElementById('tr_fee')?.value) || 0;
    const note = document.getElementById('tr_note')?.value.trim() || '';
    const res = Safes.transfer({ from, to, amount, fee, note });   // 💰 V20.3: مكان واحد للتحويل
    if (!res.ok) return UI.toast(res.msg, 'error');
    Core.save();
    UI.toast(`✅ اتحوّل ${UI.cur(amount)} من ${PayMethods.shortName(from)} إلى ${PayMethods.shortName(to)}${fee > 0 ? ` (عمولة ${UI.cur(fee)} — وصل ${UI.cur(res.net)})` : ''}`, 'success');
    ExpensesModule.render();
  },

  /* ============================================================
     🚚 transferToSupplier — التحويل يتحوّل لسداد مورد
     ============================================================
     نفس الحركة النقدية بالظبط (فلوس بتطلع من حساب)، بس بتتقيّد
     كمان فى دفتر المورد فبتقلّل مستحقاته. كده الرصيد النقدى ودفتر
     المورد بيفضلوا متطابقين من غير خطوة تانية منفصلة.
     ============================================================ */
  transferToSupplier: () => {
    const S = Core.get();
    const from = document.getElementById('tr_from')?.value;
    const supId = parseInt(document.getElementById('tr_supplier')?.value) || 0;
    const amount = Math.round((parseFloat(document.getElementById('tr_amount')?.value) || 0) * 100) / 100;
    const fee = Math.max(0, Math.round((parseFloat(document.getElementById('tr_fee')?.value) || 0) * 100) / 100);
    const note = document.getElementById('tr_note')?.value.trim() || '';

    if (!supId) return UI.toast('اختر المورد', 'error');
    if (amount <= 0) return UI.toast('أدخل مبلغاً صحيحاً', 'error');
    const sup = (S.customers || []).find(c => c.id === supId);
    if (!sup) return UI.toast('المورد غير موجود', 'error');
    if (!PayMethods.canDebit(from, amount + fee)) {
      return UI.toast(`رصيد ${PayMethods.shortName(from)} لا يكفي (المطلوب ${UI.cur(amount + fee)})`, 'error');
    }

    const now = new Date().toISOString();
    const noteTxt = note ? ` — ${note}` : '';

    // 1) الفلوس بتطلع من الحساب + حركة فى الكشف المركزى
    const move = PayMethods.debit(from, amount, {
      type: 'سداد للمورد', kind: 'supplier-payment', date: now,
      description: `سداد لـ ${sup.name}${noteTxt} — ${PayMethods.shortName(from)}`,
      extra: { supplierId: supId, supplierName: sup.name, mode: from }
    });

    // 2) القيد فى دفتر المورد (بيقلّل مستحقاته)
    if (typeof SuppliersLedger !== 'undefined' && SuppliersLedger.addEntry) {
      SuppliersLedger.addEntry({
        supplierId: supId,
        type: 'payment',
        description: `سداد من ${PayMethods.shortName(from)}${noteTxt}`,
        debit: amount,
        refType: 'cashMove',
        refId: move ? move.id : null,
        date: now
      });
    }

    // 3) مصروف شغل (توريد بضاعة)
    if (!S.nextIds.exp) S.nextIds.exp = 1;
    S.expenses.push({
      id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock',
      reason: `سداد لـ ${sup.name}${noteTxt} (${PayMethods.shortName(from)})`,
      amount, payMethod: from, date: now
    });

    // 4) الرسوم لو فيه
    if (fee > 0) {
      PayMethods.debit(from, fee, {
        type: 'رسوم تحويل', kind: 'transfer-fee', date: now,
        description: `رسوم سداد لـ ${sup.name}`
      });
      if (!S.settings.expenseBuckets.includes('رسوم تحويل')) S.settings.expenseBuckets.push('رسوم تحويل');
      S.expenses.push({
        id: S.nextIds.exp++, bucket: 'رسوم تحويل',
        reason: `رسوم سداد لـ ${sup.name}`, amount: fee, kind: 'business', payMethod: from, date: now
      });
    }

    Core.log('سداد للمورد', `${UI.cur(amount)} لـ ${sup.name} من ${PayMethods.shortName(from)}${fee > 0 ? ` (رسوم ${UI.cur(fee)})` : ''}`);
    Core.save();
    UI.toast(`✅ تم سداد ${UI.cur(amount)} لـ ${sup.name}`, 'success');
    ExpensesModule.render();
  },

  /* البنود اللى ليها "لمين" (المرتبات والعمالة) */
  _isPayroll: (b) => /مرتب|رواتب|راتب|عمال|أجور|اجور|يومي/.test(String(b || '')),

  /* أسماء اتصرف لها قبل كده + الموظفين — للاقتراح */
  _payees: () => {
    const S = Core.get();
    const set = new Set();
    (S.expenses || []).forEach(e => { if (e.payee) set.add(e.payee); });
    if (typeof Auth !== 'undefined' && Auth.users) Auth.users().forEach(u => { if (u.role !== 'admin' && u.name) set.add(u.name); });
    return [...set];
  },

  onBucket: () => {
    const v = document.getElementById('exp_bucket')?.value;
    const nb = document.getElementById('exp_new_bucket');
    if (nb) { nb.style.display = v === '__new' ? '' : 'none'; if (v === '__new') nb.focus(); }
    const typed = v === '__new' ? (nb?.value || '') : v;
    const pw = document.getElementById('exp_payee_wrap');
    if (pw) pw.style.display = ExpensesModule._isPayroll(typed) || v === '__new' ? '' : 'none';
  },

  /* 💸 commitExpense — المكان الوحيد اللى بيسجّل مصروف شغل (📲 V20.4)
     الشاشة هنا (sub) والتابلت (CloudRequests) الاتنين بينادوها.
     opts: { bucket, reason, amount, method, payee, by, source }  ← { ok, msg, id } */
  commitExpense: (opts) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { ok: false, msg: 'الحفظ واقف' };
    const o = opts || {};
    const S = Core.get();
    const b = String(o.bucket || '').trim();
    if (!b) return { ok: false, msg: 'اختار بند الصرف — عشان التقرير آخر الشهر يتقسّم صح' };
    const r = String(o.reason || '').trim();
    const a = Math.round((parseFloat(o.amount) || 0) * 100) / 100;
    const method = o.method || 'cash';
    const payee = ExpensesModule._isPayroll(b) ? String(o.payee || '').trim() : '';
    if ((!r && !payee) || !a || a <= 0) return { ok: false, msg: 'اكتب البيان والقيمة' };
    if (!((PayMethods.get(method) || {}).active)) return { ok: false, msg: 'طريقة الدفع مش موجودة' };
    if (!PayMethods.canDebit(method, a)) return { ok: false, msg: `رصيد ${PayMethods.shortName(method)} لا يكفي` };
    S.settings.expenseBuckets = S.settings.expenseBuckets || [];
    if (!S.settings.expenseBuckets.includes(b)) { S.settings.expenseBuckets.push(b); Core.log('بند مصروفات جديد', b); }
    const reason = r || (payee ? `${b} — ${payee}` : b);
    const via = o.source === 'tablet' ? ' (📲 تابلت)' : '';
    PayMethods.debit(method, a, {
      type: 'مصروف', kind: 'expense',
      description: `${b}: ${reason}${payee ? ' (' + payee + ')' : ''} — ${PayMethods.shortName(method)}${via}`
    });
    const id = S.nextIds.exp++;
    const by = o.by || ((typeof Auth !== 'undefined' && Auth.userName) ? Auth.userName() : '');
    S.expenses.push({ id, bucket: b, reason, amount: a, kind: 'business', payMethod: method,
                      ...(payee ? { payee } : {}), by, ...(o.source ? { source: o.source } : {}),
                      date: new Date().toISOString() });
    Core.log(`${o.source === 'tablet' ? '📲 ' : ''}مصروف شغل`, `${b}: ${reason}${payee ? ' — ' + payee : ''} - ${UI.cur(a)} (${PayMethods.shortName(method)})`);
    Core.save();
    return { ok: true, id, amount: a, bucket: b };
  },

  sub: async () => {
    const S = Core.get();
    let b = document.getElementById('exp_bucket').value;
    if (b === '__new') {
      b = (document.getElementById('exp_new_bucket')?.value || '').trim();
      if (!b) return UI.toast('اكتب اسم البند الجديد', 'error');
    }
    if (!b) return UI.toast('اختار بند الصرف — عشان التقرير آخر الشهر يتقسّم صح', 'error');
    const r = document.getElementById('exp_rsn').value.trim();
    const a = parseFloat(document.getElementById('exp_amt').value);
    const method = document.getElementById('exp_method')?.value || 'cash';
    const payee = ExpensesModule._isPayroll(b) ? (document.getElementById('exp_payee')?.value || '').trim() : '';
    if ((!r && !payee) || !a || a <= 0) return UI.toast('اكتب البيان والقيمة', 'error');
    if (!PayMethods.canDebit(method, a)) return UI.toast(`رصيد ${PayMethods.shortName(method)} لا يكفي`, 'error');
    if (typeof CloudGuard !== 'undefined' && !(await CloudGuard.need('expense', `مصروف ${UI.cur(a)} — ${b}`, { amount: a }))) return;   // ☁️ V20
    const res = ExpensesModule.commitExpense({ bucket: b, reason: r, amount: a, method, payee });
    if (!res.ok) { if (res.msg !== 'الحفظ واقف') UI.toast(res.msg, 'error'); return; }
    UI.toast('✅ اتسجّل المصروف', 'success'); ExpensesModule.render();
  },

  /* ➕ V20.6: نفس نافذة الإيداع بتاعة «الحسابات» (بالبنود) — مكان واحد بيسجّل */
  deposit: () => {
    const a = parseFloat(document.getElementById('cash_dep').value) || 0;
    AccountsModule.openDeposit(null, document.getElementById('cash_dep_method')?.value || 'cash', a);
  },
  /* طلب إيداع قديم كان مستنى من تابلت قبل 20.6 ← بيتسجّل «من غير بند» */
  _depositOld: () => {
    const r = Deposits.create({ method: document.getElementById('cash_dep_method')?.value || 'cash', amount: document.getElementById('cash_dep')?.value });
    if (!r.ok) return UI.toast(r.msg, 'error');
    Core.save(); UI.toast('✅ اتسجّل الإيداع', 'success');
  },

  withdraw: () => {
    const S = Core.get();
    const a = parseFloat(document.getElementById('cash_wd').value) || 0;
    const method = document.getElementById('cash_wd_method')?.value || 'cash';
    if (a <= 0) return UI.toast('أدخل قيمة صحيحة', 'error');
    if (!PayMethods.canDebit(method, a)) return UI.toast(`رصيد ${PayMethods.shortName(method)} لا يكفي`, 'error');
    const now = new Date().toISOString();
    // السحب الشخصي بيتسجل في expenses بنوع personal — مايخصمش من الأرباح
    S.expenses.push({ id: S.nextIds.exp++, bucket: 'سحب شخصي', reason: `سحب من صاحب المعرض (${PayMethods.shortName(method)})`, amount: a, kind: 'personal', payMethod: method, date: now });
    PayMethods.debit(method, a, {
      type: 'سحب شخصي', kind: 'personal-withdraw', date: now,
      description: `مسحوبات صاحب المعرض — ${PayMethods.shortName(method)}`
    });
    Core.log('مسحوبات صاحب المعرض', `${UI.cur(a)} (${PayMethods.shortName(method)})`);
    Core.save(); UI.toast('✅ اتسجّلت مسحوبات صاحب المعرض', 'success'); ExpensesModule.render();
  },

  openEdit: (id) => {
    const e = Core.get().expenses.find(x => x.id === id); if (!e) return;
    if (e.accrual) return UI.toast('ده مصروف مرتبات من المسير — بيتعدّل أو يتلغى من 👥 الموظفين ← المسير', 'error');
    const S = Core.get();
    let bucketOpts = '';
    S.settings.expenseBuckets.forEach(b => bucketOpts += `<option value="${UI.esc(b)}" ${b === e.bucket ? 'selected' : ''}>${UI.esc(b)}</option>`);
    document.getElementById('editExpBucket').innerHTML = bucketOpts;
    document.getElementById('editExpId').value = e.id;
    document.getElementById('editExpReason').value = e.reason;
    document.getElementById('editExpAmount').value = e.amount;
    const pe = document.getElementById('editExpPayee'); if (pe) pe.value = e.payee || '';
    document.getElementById('editExpModal').classList.remove('hidden');
  },
  saveEdit: () => {
    const id = parseInt(document.getElementById('editExpId').value);
    const S = Core.get(); const e = S.expenses.find(x => x.id === id); if (!e) return;
    const r = document.getElementById('editExpReason').value.trim();
    const newAmt = parseFloat(document.getElementById('editExpAmount').value) || 0;
    if (!r || newAmt <= 0) return UI.toast('البيانات غير صحيحة', 'error');
    // ⚖️ ضبط رصيد الحساب اللي اتدفع منه المصروف بفرق التعديل
    const method = e.payMethod || 'cash';
    const diff = Math.round((e.amount - newAmt) * 100) / 100;   // موجب = نرجّع فلوس للحساب
    if (diff > 0) {
      PayMethods.credit(method, diff, { type: 'تسوية تعديل مصروف', kind: 'expense-adjust', description: `تعديل مصروف: ${r}` });
    } else if (diff < 0) {
      if (!PayMethods.canDebit(method, -diff)) return UI.toast(`رصيد ${PayMethods.shortName(method)} لا يكفي للفرق`, 'error');
      PayMethods.debit(method, -diff, { type: 'تسوية تعديل مصروف', kind: 'expense-adjust', description: `تعديل مصروف: ${r}` });
    }
    e.bucket = document.getElementById('editExpBucket').value;
    e.reason = r; e.amount = newAmt;
    const pe = (document.getElementById('editExpPayee')?.value || '').trim();
    if (pe) e.payee = pe; else delete e.payee;
    Core.log('تعديل مصروف', `${e.bucket}: ${r}`);
    Core.save(); UI.toast('تم تعديل المصروف وضبط الحساب', 'success');
    document.getElementById('editExpModal').classList.add('hidden');
    ExpensesModule.render();
  },
  del: async (id) => {
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('حذف مصروف (المبلغ هيرجع للحساب)'))) return;   // 🔑 كود المدير
    const S = Core.get(); const e = S.expenses.find(x => x.id === id); if (!e) return;
    if (e.accrual) return UI.toast('ده مصروف مرتبات من المسير — بيتلغى من 👥 الموظفين ← المسير', 'error');
    const method = e.payMethod || 'cash';
    if (!UI.confirm(`متأكد من حذف هذا المصروف؟ سيعود مبلغه لحساب ${PayMethods.shortName(method)}.`)) return;
    PayMethods.credit(method, e.amount, { type: 'استرداد (حذف مصروف)', kind: 'expense-refund', description: `حذف مصروف: ${e.reason}` });
    S.expenses = S.expenses.filter(x => x.id !== id);
    Core.log('حذف مصروف', e.reason);
    Core.save(); UI.toast('تم حذف المصروف', 'success'); ExpensesModule.render();
  }
};
