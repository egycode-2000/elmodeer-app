/* ============================================================
   crm.js — قاعدة العملاء (إضافة كاملة + تعديل + حذف)
   ============================================================ */
'use strict';

const CRMModule = {
  /* opts.tableOnly: يرسم جدول العملاء بس ويسيب خانة البحث زى ماهى.
     🐛 قبل كده كل حرف بيتكتب كان بيعيد رسم الصفحة كلها — فخانة
     البحث نفسها كانت بتتمسح وتتبنى من جديد، والاقتراحات تختفى. */
  render: (opts) => {
    opts = opts || {};
    const S = Core.get();
    const canAdd = Auth.hasPerm('addClient');
    const canEdit = Auth.hasPerm('manageCustomers');

    // نموذج إضافة عميل كامل البيانات
    const hasCats = Core.custCats().length > 0;
    const catOpts = Core.catOptions('');
    const addUI = canAdd ? `
      <div class="card hide-print">
        <h3 class="card-title">➕ تسجيل عميل جديد بكامل البيانات</h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div><label class="form-label">اسم العميل *</label><input type="text" id="cust_name" class="form-input" placeholder="الاسم بالكامل"></div>
          <div><label class="form-label">رقم الموبايل</label><input type="text" id="cust_phone" class="form-input" placeholder="01xxxxxxxxx"></div>
          ${hasCats ? `<div><label class="form-label">الفئة (اختيارى)</label><select id="cust_type" class="form-select">${catOpts}</select></div>` : ''}
          <div class="md:col-span-1"><label class="form-label">العنوان</label><input type="text" id="cust_address" class="form-input" placeholder="اختياري"></div>
          <div>
            <label class="form-label">💼 الرصيد الافتتاحى</label>
            <select id="cust_debt_type" class="form-select">
              <option value="none">مفيش رصيد سابق</option>
              <option value="owes">🔴 عليه ديون ليّا</option>
              <option value="owed">🟢 ليه فلوس عندي</option>
            </select>
          </div>
          <div><label class="form-label">المبلغ</label><input type="number" id="cust_debt" class="form-input" value="0" min="0" step="0.01"></div>
        </div>
        <div class="mt-4 flex gap-2" style="flex-wrap:wrap;"><button class="btn btn-primary" onclick="CRMModule.addFull()">💾 حفظ العميل وإضافة رصيده لحسابه</button>
          <button class="btn btn-secondary" onclick="ImportContacts.open('customer')" title="عندك عملاء كتير فى شيت؟ دخّلهم مرة واحدة">📥 استيراد عملاء من Excel</button></div>
      </div>` : '';

    let rows = '';
    const canCollect = Auth.hasPerm('collectDebt');
    const fCat = CRMModule.fCat || '';
    // 👥 الكل • 👤 العملاء • 🚚 الموردين (الافتراضى العملاء — الموردين ليهم صفحة لوحدهم)
    const fKind = CRMModule.fKind || 'customers';
    const fName = (CRMModule.fName || '').trim();
    let list = (typeof Privacy !== 'undefined') ? Privacy.filter(S.customers) : S.customers;   // 🔒 المخفى تماماً مايظهرش للموظف
    // 📦 المؤرشفين مستخبيين إلا لو اخترت "المؤرشفين"
    if (fCat === '__archived') list = list.filter(c => c.archived);
    else list = list.filter(c => !c.archived);
    if (fKind === 'customers') list = list.filter(c => c.type !== Core.SUPPLIER_TYPE);
    else if (fKind === 'suppliers') list = list.filter(c => c.type === Core.SUPPLIER_TYPE);
    if (fCat === '__none') list = list.filter(c => !c.type);
    else if (fCat && fCat !== '__archived') list = list.filter(c => c.type === fCat);
    if (fName) {
      // 🔍 بحث ذكى: الإملاء العربى، أى كلمة بأى ترتيب، التليفون والعنوان
      if (typeof SmartSearch !== 'undefined') {
        list = list
          .map(c => ({ c, s: SmartSearch.score(fName, [c.name, c.phone, c.address], SmartSearch.boostOf('customer', c.id)) }))
          .filter(x => x.s >= 0).sort((a, b) => b.s - a.s).map(x => x.c);
      } else {
        list = list.filter(c => (c.name || '').includes(fName) || (c.phone || '').includes(fName));
      }
    }

    // ⚡ Lazy Rendering: اعرض أول 50 عميل بس
    const sliced = LazyRender.slice('customers', list);

    sliced.visible.forEach(c => {
      // 🔗 الرصيد الموحّد من ContactLedger (نفس مصدر التقارير والموردين)
      const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0);
      const hideBal = typeof Privacy !== 'undefined' && !Privacy.canSeeBalance(c);
      const debtBadge = hideBal ? '<td><span class="badge" style="background:#f1f5f9;color:#475569;">🔒 محجوب</span></td>'
        : `<td>${(typeof ContactLedger !== 'undefined') ? ContactLedger.balanceBadge(c.id) : UI.cur(bal)}</td>`;
      const hasDebt = bal > 0.01;      // مديون لنا
      const weOwe = bal < -0.01;       // له عندنا
      rows += `<tr>
        <td><a href="#" onclick="event.preventDefault();Person.open(${c.id})" style="color:var(--gold);font-weight:800;text-decoration:underline;cursor:pointer">${UI.esc(c.name)}</a></td>
        <td>${UI.esc(c.phone) || '-'}</td>
        <td>${UI.esc(c.address) || '-'}</td>
        <td>${c.type ? `<span class="badge badge-gold">${UI.esc(Core.catLabel(c.type))}</span>` : '<span style="color:var(--text-secondary);">—</span>'}</td>
        ${debtBadge}
        <td>${UI.dateTime(c.createdAt)}</td>
        <td class="hide-print">
          ${canCollect && hasDebt ? `<button class="btn btn-success btn-sm" onclick="CRMModule.openCollect(${c.id})">💵 تحصيل</button>` : ''}
          ${canCollect && weOwe ? `<button class="btn btn-sm" style="background:#0ea5e9;color:white;border:none;" onclick="CRMModule.openPayCustomer(${c.id})">💸 تسديد له</button>` : ''}
          <button class="btn btn-sm" style="background:#25D366;color:white;border:none;" onclick="UI.waMenu(${c.id})">📲 واتساب</button>
          <button class="btn btn-sm" style="background:#2563EB;color:white;border:none;" onclick="Person.open(${c.id})" title="كل التعاملات + الطباعة + التفاصيل">📒 الحساب</button>
          ${canEdit ? `<button class="btn btn-secondary btn-sm" onclick="CRMModule.openEdit(${c.id})">✏️ تعديل</button>
          ${c.archived ? `<button class="btn btn-secondary btn-sm" onclick="Person.archiveToggle(${c.id})" title="رجّعه من الأرشيف">♻️</button>` : `<button class="btn btn-danger btn-sm" onclick="CRMModule.del(${c.id})" title="${Person.hasActivity(c.id) ? 'ليه تعاملات ← هيتأرشف' : 'حذف'}">${Person.hasActivity(c.id) ? '📦' : '🗑️'}</button>`}` : ''}
        </td>
      </tr>`;
    });

    // إضافة زرار "اعرض المزيد"
    rows += LazyRender.footerRow('customers', sliced, 'CRMModule.render()', 7);

    let filterCatOpts = '<option value="">كل الناس</option>';
    Core.custCats().forEach(c => filterCatOpts += `<option value="${UI.esc(c)}" ${c === fCat ? 'selected' : ''}>${UI.esc(c)}</option>`);
    if (Core.custCats().length) filterCatOpts += `<option value="__none" ${fCat === '__none' ? 'selected' : ''}>بدون فئة</option>`;
    filterCatOpts += `<option value="${Core.SUPPLIER_TYPE}" ${fCat === Core.SUPPLIER_TYPE ? 'selected' : ''}>🚚 الموردين</option>`;
    filterCatOpts += `<option value="__archived" ${fCat === '__archived' ? 'selected' : ''}>📦 المؤرشفين</option>`;
    const searchUI = `
      <div class="card hide-print">
        <h3 class="card-title">🔍 البحث عن عميل وكشوفات العملاء</h3>
        <div class="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
          ${Auth.isAdmin() ? `<div style="grid-column:1/-1;display:flex;justify-content:flex-start;"><button class="btn btn-secondary btn-sm" onclick="Privacy.openDialog()" title="الموظف مايشوفش رصيد أو مايشوفش الشخص خالص">🔒 حجب عملاء أو موردين عن الموظفين</button></div>` : ''}
          <div><label class="form-label">عرض</label><select id="crm_fcat" class="form-select" onchange="CRMModule.search()">${filterCatOpts}</select></div>
          <div><label class="form-label">الاسم أو الموبايل (مع اقتراحات)</label><input type="text" id="crm_fname" class="form-input" value="${UI.esc(fName)}" placeholder="الاسم أو الموبايل أو العنوان..." autocomplete="off" oninput="CRMModule.search()"></div>
          <div class="flex gap-2">
            <button class="btn btn-secondary" onclick="CRMModule.clearFilter()">↺ مسح</button>
            <button class="btn btn-success" onclick="CRMModule.waAllStatements()">📲 إرسال كشوف الكل</button>
          </div>
        </div>
      </div>`;

    const tableCard = `
      <div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;">
        ${[['all', '👥 الكل'], ['customers', '👤 العملاء'], ['suppliers', '🚚 الموردين']].map(([k, l]) => `<button class="btn ${fKind === k ? 'btn-primary' : 'btn-secondary'}" style="flex:1;min-width:120px;font-weight:900;font-size:15px;" onclick="CRMModule.fKind='${k}';LazyRender.reset('customers');CRMModule.render()">${l} <span style="font-weight:700;opacity:.8;">(${S.customers.filter(c => !c.archived && (k === 'all' || (k === 'suppliers') === (c.type === Core.SUPPLIER_TYPE))).length})</span></button>`).join('')}
      </div>
      <div class="card" id="crm_table_card"><h3 class="card-title">قاعدة بيانات العملاء (${list.length}${fCat || fName ? ' من ' + S.customers.length : ''})</h3>
        ${(typeof Balances !== 'undefined') ? Balances.summaryHTML(fKind) : ''}
        <div class="table-wrapper"><table>
          <thead><tr><th>الاسم</th><th>الهاتف</th><th>العنوان</th><th>الفئة</th><th>الرصيد</th><th>تاريخ التسجيل</th><th class="hide-print">إجراء</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="7" class="text-center py-6">لا يوجد عملاء مطابقين</td></tr>`}</tbody>
        </table></div>
      </div>`;

    // ⚡ وقت البحث: الجدول بس — الخانة والاقتراحات مش بيتلمسوا
    const live = document.getElementById('crm_table_card');
    if (opts.tableOnly && live) {
      live.outerHTML = tableCard;
      return;
    }

    document.getElementById('page-crm').innerHTML = `${addUI}${searchUI}${tableCard}`;
    if (fName) { const el = document.getElementById('crm_fname'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }

    // 🔍 اقتراحات ذكية + إكمال تلقائى على خانة البحث
    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attachById('crm_fname', {
        items: SmartSearch.cached(() => SmartSearch.sources.customers({ type: CRMModule.fCat || undefined })),
        onPick: (it) => {
          CRMModule.fName = it.label;
          LazyRender.reset('customers');
          CRMModule.render({ tableOnly: true });
        }
      });
    }
  },

  _searchTimer: null,
  search: () => {
    CRMModule.fCat = document.getElementById('crm_fcat').value;
    LazyRender.reset('customers'); // البحث الجديد يبدأ من أول 50
    // ⚡ Debounce 180ms + الجدول بس — الخانة مابتتعادش فالاقتراحات تفضل ظاهرة
    clearTimeout(CRMModule._searchTimer);
    CRMModule._searchTimer = setTimeout(() => {
      const el = document.getElementById('crm_fname');
      // النص اللى اتكتب فعلاً (من غير جزء الإكمال التلقائى المتحدّد)
      CRMModule.fName = el ? ((typeof SmartSearch !== 'undefined') ? SmartSearch.typed(el) : el.value) : '';
      CRMModule.render({ tableOnly: true });
    }, 180);
  },
  clearFilter: () => { CRMModule.fCat = ''; CRMModule.fName = ''; LazyRender.reset('customers'); CRMModule.render(); },

  addFull: () => {
    const n = document.getElementById('cust_name').value.trim();
    if (!n) return UI.toast('اسم العميل مطلوب', 'error');
    const S = Core.get();
    const amount = parseFloat(document.getElementById('cust_debt').value) || 0;
    const debtType = document.getElementById('cust_debt_type')?.value || 'none';

    // له/عليه: عليه = debt موجب | له = debt سالب
    let debt = 0;
    let txLabel = '';
    if (debtType === 'owes' && amount > 0) {
      debt = amount;  // عليه ديون ليّا
      txLabel = 'دين سابق عليه (رصيد افتتاحي)';
    } else if (debtType === 'owed' && amount > 0) {
      debt = -amount; // ليه فلوس عندي
      txLabel = 'رصيد سابق له (رصيد افتتاحي)';
    }

    const newC = {
      id: S.nextIds.cust++,
      name: n,
      phone: document.getElementById('cust_phone').value.trim(),
      address: document.getElementById('cust_address').value.trim(),
      type: document.getElementById('cust_type')?.value || '',
      debt: debt,
      supplierDebt: 0,
      transactions: debt !== 0 ? [{ type: txLabel, total: Math.abs(debt), paid: 0, date: new Date().toISOString() }] : [],
      createdAt: new Date().toISOString()
    };
    S.customers.push(newC);
    // 💼 الرصيد الافتتاحى يتسجّل فى الكشف من أول لحظة
    if (typeof ContactLedger !== 'undefined') ContactLedger.ensureMigrated(newC.id);
    Core.log('تسجيل عميل', `${n}${debt > 0 ? ' (عليه ' + UI.cur(debt) + ')' : debt < 0 ? ' (له ' + UI.cur(Math.abs(debt)) + ')' : ''}`);
    Core.save();
    UI.toast('✅ تم تسجيل العميل', 'success');
    CRMModule.render();
    if (typeof WaEvents !== 'undefined' && newC.phone) setTimeout(() => WaEvents.fire('welcome', { customer: newC }), 500);
  },

  // 💸 تسديد دفعة لعميل ليه فلوس عندنا (debt سالب)
  openPayCustomer: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    const owedToCustomer = Math.abs(Math.min(0, (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : (c.debt || 0)));
    if (owedToCustomer <= 0) return UI.toast('هذا العميل ليس له مستحقات', 'error');

    const old = document.getElementById('payCustomerModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'payCustomerModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:440px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;margin-bottom:14px;">
          <div style="font-size:40px;">💸</div>
          <h3 style="font-size:18px;font-weight:900;margin:4px 0;">تسديد دفعة للعميل</h3>
        </div>
        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;margin-bottom:10px;border-right:4px solid #0ea5e9;">
          <div style="font-size:12px;color:var(--text-secondary);">العميل</div>
          <div style="font-size:16px;font-weight:800;">${UI.esc(c.name)}</div>
        </div>
        <div class="tint-green" style="padding:10px 14px;border-radius:8px;margin-bottom:14px;border-right:4px solid var(--green);">
          <div style="font-size:12px;color:inherit;">له مستحقات عندك</div>
          <div style="font-size:22px;font-weight:900;color:inherit;">${UI.cur(owedToCustomer)}</div>
        </div>
        <div class="login-field">
          <label class="form-label">💰 المبلغ اللي هتسدده</label>
          <input type="number" id="pay_cust_amount" class="form-input" max="${owedToCustomer}" min="0" value="${owedToCustomer}" step="0.01"
                 style="text-align:center;font-size:20px;font-weight:900;color:var(--green);"
                 onkeydown="if(event.key==='Enter'){event.preventDefault();CRMModule.doPayCustomer(${id});}">
        </div>
        <div class="login-field">
          <label class="form-label">طريقة الدفع</label>
          <select id="pay_cust_mode" class="form-select">
            ${PayMethods.optionsHTML('cash', true)}
          </select>
        </div>
        <div class="login-field">
          <label class="form-label">📝 ملاحظة (اختيارى)</label>
          <input type="text" id="pay_cust_note" class="form-input">
        </div>
        <div id="payCustError" style="color:var(--red);font-size:12px;min-height:16px;text-align:center;margin-bottom:8px;"></div>
        <div style="display:flex;gap:8px;">
          <button class="btn btn-secondary" style="flex:0 0 30%;" onclick="document.getElementById('payCustomerModal').remove()">إلغاء</button>
          <button class="btn btn-success" style="flex:1;" onclick="CRMModule.doPayCustomer(${id})">✅ تأكيد التسديد</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    setTimeout(() => document.getElementById('pay_cust_amount')?.focus(), 100);
  },

  doPayCustomer: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    const amount = parseFloat(document.getElementById('pay_cust_amount').value) || 0;
    const mode = document.getElementById('pay_cust_mode').value;
    const errEl = document.getElementById('payCustError');
    const owedToCustomer = Math.abs(Math.min(0, (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : (c.debt || 0)));

    if (amount <= 0) { errEl.textContent = '⚠️ المبلغ يجب أن يكون أكبر من صفر'; return; }
    if (amount > owedToCustomer + 0.01) { errEl.textContent = `⚠️ المبلغ أكبر من المستحق (${UI.cur(owedToCustomer)})`; return; }
    if (mode !== 'external' && !PayMethods.canDebit(mode, amount)) { errEl.textContent = `⚠️ رصيد ${PayMethods.shortName(mode)} لا يكفي`; return; }

    const now = new Date().toISOString();
    const note = (document.getElementById('pay_cust_note')?.value || '').trim();
    // 💳 السداد يطلع من الحساب المختار (كاش/فودافون/إنستا باي...) أو دفع خارجى (لا يمس أي حساب)
    const mvOpts = { type: 'تسديد دفعة لعميل', kind: 'customer-payment', date: now,
      description: `تسديد دفعة لـ ${c.name} — ${mode === 'external' ? 'دفع خارجي' : PayMethods.shortName(mode)}${note ? ' — ' + note : ''}`, extra: { customerId: id } };
    const mv = mode !== 'external' ? PayMethods.debit(mode, amount, mvOpts) : PayMethods.external('out', amount, mvOpts);
    if (mode === 'external' && !mv) return;
    // 📊 صرف للعميل = debit (يقلل اللي له)
    if (typeof ContactLedger !== 'undefined') {
      ContactLedger.ensureMigrated(id);
      ContactLedger.addEntry({ contactId: id, type: 'pay', description: 'تسديد دفعة له', debit: amount, credit: 0, refType: 'pay', category: c.type, date: now, note, moveId: mv ? mv.id : null });
    }
    c.debt = (c.debt || 0) + amount; // debt سالب → نقربه للصفر
    c.transactions = c.transactions || [];
    c.transactions.push({ type: 'تسديد دفعة له', total: amount, paid: amount, date: now });

    Core.log('تسديد دفعة لعميل', `${UI.cur(amount)} لـ ${c.name} (${PayMethods.shortName(mode)})`);
    Core.save();
    document.getElementById('payCustomerModal').remove();
    UI.toast('✅ تم التسديد', 'success');
    CRMModule.render();
  },

  openEdit: (id) => {
    if (!Auth.hasPerm('manageCustomers')) return UI.toast('لا تملك صلاحية التعديل', 'error');
    const c = Core.get().customers.find(x => x.id === id); if (!c) return;
    document.getElementById('editCustId').value = c.id;
    document.getElementById('editCustName').value = c.name;
    document.getElementById('editCustPhone').value = c.phone || '';
    document.getElementById('editCustAddress').value = c.address || '';
    // 💼 الرصيد الافتتاحى (مش الرصيد الحالى) — والحالى للعرض بس
    const op = (typeof ContactLedger !== 'undefined') ? ContactLedger.getOpening(c.id) : (c.debt || 0);
    const ot = document.getElementById('editCustOpenType'); if (ot) ot.value = op < 0 ? 'owed' : 'owes';
    const oa = document.getElementById('editCustOpenAmt'); if (oa) oa.value = Math.abs(op) || '';
    const bn = document.getElementById('editCustBalNow');
    if (bn && typeof ContactLedger !== 'undefined') {
      const b = ContactLedger.calculateBalance(c.id);
      bn.innerHTML = `الرصيد دلوقتى: <b>${b > 0.01 ? 'متبقى عليه ' + UI.cur(b) : b < -0.01 ? 'له عندنا ' + UI.cur(-b) : 'خالص'}</b> — بيتحسب لوحده من الفواتير والدفعات`;
    }
    const cl = document.getElementById('editCustCreditLimit'); if (cl) cl.value = c.creditLimit > 0 ? c.creditLimit : '';
    const oo = document.getElementById('editCustWaOptOut'); if (oo) oo.checked = !!c.waOptOut;
    const wf = document.getElementById('editCustWaFmt'); if (wf) wf.value = SendKit.FMT[c.waFormat] ? c.waFormat : '';
    const wfw = document.getElementById('editCustWaFmtWrap'); if (wfw) wfw.style.display = SendKit.remembers() ? '' : 'none';
    document.getElementById('editCustTypeSelect').innerHTML = Core.catOptions(c.type || '');
    const tw = document.getElementById('editCustTypeWrap');
    if (tw) tw.style.display = (Core.custCats().length || c.type) ? '' : 'none';
    document.getElementById('editCustomerModal').classList.remove('hidden');
  },
  saveEdit: async () => {
    const id = parseInt(document.getElementById('editCustId').value);
    const S = Core.get(); const c = S.customers.find(x => x.id === id); if (!c) return;
    const n = document.getElementById('editCustName').value.trim();
    if (!n) return UI.toast('الاسم مطلوب', 'error');
    // 🔑 تعديل الرصيد الافتتاحى = تعديل فلوس ← كود المدير
    const amt = Math.abs(parseFloat(document.getElementById('editCustOpenAmt')?.value) || 0);
    const newOpen = (document.getElementById('editCustOpenType')?.value === 'owed') ? -amt : amt;
    const oldOpen = (typeof ContactLedger !== 'undefined') ? ContactLedger.getOpening(c.id) : (c.debt || 0);
    const openChanged = Math.abs(newOpen - oldOpen) > 0.004;
    if (openChanged && typeof Auth !== 'undefined' && Auth.gate &&
        !(await Auth.gate(`تعديل الرصيد الافتتاحى لـ ${c.name}: ${UI.cur(Math.abs(oldOpen))} ← ${UI.cur(amt)}`))) return;
    const cl = parseFloat(document.getElementById('editCustCreditLimit')?.value);
    c.creditLimit = cl > 0 ? cl : 0;
    const oo = document.getElementById('editCustWaOptOut');
    if (oo) c.waOptOut = oo.checked;
    const wf = document.getElementById('editCustWaFmt');
    if (wf && SendKit.remembers()) c.waFormat = wf.value || null;
    c.name = n;
    c.phone = document.getElementById('editCustPhone').value.trim();
    c.address = document.getElementById('editCustAddress').value.trim();
    c.type = document.getElementById('editCustTypeSelect').value || '';
    if (openChanged && typeof ContactLedger !== 'undefined') {
      ContactLedger.setOpening(c.id, newOpen);
      Core.log('تعديل الرصيد الافتتاحى', `${c.name}: ${oldOpen} ← ${newOpen}`);
    }
    Core.save(); UI.toast('تم تعديل بيانات العميل', 'success');
    document.getElementById('editCustomerModal').classList.add('hidden');
    CRMModule.render();
  },

  /* 🗑️ الحذف: اللى ليه تعاملات مابيتمسحش (الفواتير والكشف هيبقوا يتامى) ← بيتأرشف */
  del: async (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id); if (!c) return;
    if (typeof Person !== 'undefined' && Person.hasActivity(id)) return Person.archiveToggle(id);
    if (typeof Auth !== 'undefined' && Auth.gate && !(await Auth.gate('حذف عميل نهائياً'))) return;   // 🔑 كود المدير
    if (!UI.confirm(`حذف "${c.name}" نهائياً؟\n(مالوش أى تعاملات)`)) return;
    S.customers = S.customers.filter(x => x.id !== id);
    Core.log('حذف عميل', c.name);
    Core.save(); UI.toast('تم حذف العميل', 'success'); CRMModule.render();
  },

  /* ---------- تحصيل دفعة من عميل ---------- */
  openCollect: (id) => {
    if (!Auth.hasPerm('collectDebt')) return UI.toast('لا تملك صلاحية التحصيل', 'error');
    const c = Core.get().customers.find(x => x.id === id); if (!c) return;
    // الرصيد الموحّد من ContactLedger (موجب = مديون لنا)
    const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : (c.debt || 0);
    if (bal <= 0.01) return UI.toast('هذا العميل غير مدين لنا', 'error');
    document.getElementById('collectCustId').value = c.id;
    document.getElementById('collectCustName').innerText = c.name;
    document.getElementById('collectCurrentDebt').innerText = UI.cur(bal);
    document.getElementById('collectAmount').value = bal;
    // 💳 طرق التحصيل النشطة (كاش/فودافون/إنستا باي...)
    const mSel = document.getElementById('collectMethod');
    if (mSel && typeof PayMethods !== 'undefined') mSel.innerHTML = PayMethods.optionsHTML('cash', true);   // true = يضيف "دفع خارجى"
    document.getElementById('collectDebtModal').classList.remove('hidden');
    // 🔗 ربط زرار التأكيد بالدالة (الزرار في index.html مكانش مربوط بأي onclick)
    const confirmBtn = document.getElementById('collectConfirmBtn');
    if (confirmBtn) confirmBtn.onclick = () => CRMModule.doCollect();
    setTimeout(() => document.getElementById('collectAmount')?.focus(), 100);
  },
  /* 💰 commitCollect — المكان الوحيد اللى بيسجّل تحصيل من عميل (📲 V20.4)
     الشاشة هنا (doCollect) والتابلت (CloudRequests) الاتنين بينادوها.
     opts: { custId, amount, method, note, by, source }  ← { ok, msg, moveId, after } */
  commitCollect: (opts) => {
    if (typeof Core.canWrite === 'function' && !Core.canWrite()) return { ok: false, msg: 'الحفظ واقف' };   // 🛡️ V19.9 (P0-1)
    const o = opts || {};
    const id = parseInt(o.custId) || 0;
    const S = Core.get(); const c = S.customers.find(x => x.id === id);
    if (!c) return { ok: false, msg: 'العميل مش موجود فى البرنامج' };
    if (c.type === Core.SUPPLIER_TYPE) return { ok: false, msg: 'ده مورد مش عميل' };
    const amt = Math.round((parseFloat(o.amount) || 0) * 100) / 100;
    if (amt <= 0) return { ok: false, msg: 'أدخل مبلغاً صحيحاً' };
    // نتحقق من الرصيد الموحّد
    const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : (c.debt || 0);
    if (amt > bal + 0.01) return { ok: false, msg: 'المبلغ أكبر من الدين الحالي' };
    const method = o.method || 'cash';
    if (method !== 'external' && !((PayMethods.get(method) || {}).active)) return { ok: false, msg: 'طريقة الدفع مش موجودة' };
    const note = String(o.note || '').trim();
    const mName = method === 'external' ? 'دفع خارجى' : PayMethods.shortName(method);
    const now = new Date().toISOString();
    const via = o.source === 'tablet' ? ' (📲 تابلت)' : '';
    // 💳 التحصيل يدخل الحساب المختار — 🤝 الدفع الخارجى: دين العميل بيقل، بس الفلوس مادخلتش أى حساب عندنا
    const mvOpts = { type: 'تحصيل دين', kind: 'debt-collect', date: now, description: `تحصيل من ${c.name} — ${mName}${note ? ' — ' + note : ''}${via}`, extra: { customerId: id } };
    const mv = method === 'external' ? PayMethods.external('in', amt, mvOpts) : PayMethods.credit(method, amt, mvOpts);
    if (method === 'external' && !mv) return { ok: false, msg: 'الدفع الخارجى مقفول' };
    // 📊 سجّل التحصيل credit — ومربوط بالحركة المالية عشان التعديل والإلغاء
    if (typeof ContactLedger !== 'undefined') {
      ContactLedger.ensureMigrated(id);
      ContactLedger.addEntry({ contactId: id, type: 'collect', description: `تحصيل دفعة — ${mName}${via}`, debit: 0, credit: amt, refType: 'collect', category: c.type, date: now, note, moveId: mv ? mv.id : null });
    }
    // V19.9 (P1-10): c.debt بقى نسخة من الدفتر (Balances.syncLegacy قبل كل حفظ) — مفيش تعديل يدوى
    c.transactions = c.transactions || [];
    c.transactions.push({ type: 'تحصيل دفعة', total: 0, paid: amt, date: now });
    Core.log(`${o.source === 'tablet' ? '📲 ' : ''}تحصيل دين`, `${c.name}: ${UI.cur(amt)} (${mName})${o.by ? ' — ' + o.by : ''}`);
    Core.save();
    const after = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : 0;
    return { ok: true, moveId: mv ? mv.id : null, amount: amt, method, name: c.name, after };
  },
  doCollect: () => {
    const id = parseInt(document.getElementById('collectCustId').value);
    const amt = parseFloat(document.getElementById('collectAmount').value) || 0;
    if (amt <= 0) return UI.toast('أدخل مبلغاً صحيحاً', 'error');
    const method = document.getElementById('collectMethod')?.value || 'cash';
    const note = (document.getElementById('collectNote')?.value || '').trim();
    const res = CRMModule.commitCollect({ custId: id, amount: amt, method, note });
    if (!res.ok) { if (res.msg !== 'الحفظ واقف') UI.toast(res.msg, 'error'); return false; }
    const nEl = document.getElementById('collectNote'); if (nEl) nEl.value = '';
    UI.toast(method === 'external' ? 'تم تسجيل التحصيل (دفع خارجى)' : `تم تحصيل الدفعة وإضافتها لـ ${PayMethods.shortName(method)}`, 'success');
    // 📲 إيصال التحصيل للعميل (لو معاه رقم)
    const c = Core.get().customers.find(x => x.id === id);
    if (c && c.phone) setTimeout(() => CRMModule.waReceipt(id, amt, method), 300);
    document.getElementById('collectDebtModal').classList.add('hidden');
    // 🔄 نحدّث الشاشة اللى المستخدم واقف عليها فعلاً (ممكن يكون جاى من الداشبورد)
    const activePage = document.querySelector('.page.active')?.id;
    if (activePage === 'page-dashboard' && typeof DashboardModule !== 'undefined') DashboardModule.render();
    else CRMModule.render();
  },

  /* ---------- تذكير واتساب بالدين ---------- */
  waReminder: (id, format) => {
    const c = Core.get().customers.find(x => x.id === id); if (!c) return;
    const S = Core.get();
    const tpl = S.settings.messages?.customerDebtReminder || '';
    // 🔗 الرقم من الكشف الموحّد — نفس اللى شايفه فى كل الشاشات
    const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(id) : (c.debt || 0);
    const msg = UI.fillTemplate(tpl, {
      name: c.name,
      amount: UI.cur(Math.max(0, bal)),
      showroom: S.settings.showroomName
    });
    return SendKit.send({ doc: { kind: 'reminder', id }, text: msg, phone: c.phone, name: c.name, customerId: id, format, label: `تذكير بالمديونية — ${c.name}`, refType: 'reminder', refId: id });
  },

  /* ============================================================
     📊 statementText — كشف الحساب (المصدر الوحيد: الكشف الموحّد)
     ============================================================
     V9: كان فى زرارين واتساب وكل واحد بيبنى الكشف بطريقة مختلفة
     (واحد من الكشف الموحّد وواحد من بيانات قديمة جوه العميل) فممكن
     يطلعوا رقمين مختلفين. دلوقتى مكان واحد بس — ومكتوب مفسّر:
     كل حركة بتاريخها وإيه اللى حصل وحسابه بقى كام بعدها.
     ============================================================ */
  statementText: (c, maxRows) => {
    const S = Core.get();
    const E = (typeof Explain !== 'undefined') ? Explain : null;
    const money = E ? E.money : UI.cur;
    const all = (typeof ContactLedger !== 'undefined') ? ContactLedger.getStatement(c.id) : [];
    const rows = all.slice(-(maxRows || 12));
    const bal = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0);
    const bought = all.filter(e => e.type === 'sale').reduce((a, e) => a + (e._debit || 0), 0);
    const paidTotal = all.filter(e => ['payment', 'collect'].includes(e.type)).reduce((a, e) => a + (e._credit || 0), 0);

    const what = (e) => {
      const d = e._debit || 0, cr = e._credit || 0;
      const desc = String(e.description || ContactLedger.TYPES[e.type] || 'حركة').replace(/#(\d+)/g, 'رقم $1');
      if (e.type === 'payment' || e.type === 'collect') return `${desc}: دفعت ${money(cr)}`;
      if (e.type === 'saleReturn') return `${desc}: اتخصم من حسابك ${money(cr)}`;
      if (d > 0) return `${desc}: اتضاف عليك ${money(d)}`;
      return `${desc}: اتخصم من حسابك ${money(cr)}`;
    };
    const lines = rows.map(e =>
      `▪️ ${E ? E.date(e.date) : UI.dateOnly(e.date)}\n     ${what(e)}\n     حسابك بعدها: ${E ? E.balanceWord(e.runningBalance) : UI.cur(e.runningBalance)}`
    ).join('\n\n');

    // ⏳ أقرب ميعاد سداد مفتوح
    let dueLine = '';
    if (typeof DueTracker !== 'undefined' && bal > 0.01) {
      const d = DueTracker.nextDueFor(c.id);
      if (d) dueLine = `\n     ⏳ أقرب ميعاد سداد: *${E ? E.date(d.dueDate) : d.dueDate}*`;
    }

    const head = `📊 *كشف حساب*\n🏛️ *${S.settings.showroomName || ''}*\n👤 العميل: *${c.name}*\n📅 ${E ? E.dateTime() : UI.dateTime(new Date().toISOString())}`;
    const sep = E ? E.SEP : '━━━━━━━━━━━━━━━';
    const summary = [
      '📒 *الخلاصة:*',
      `     إجمالى اللى اشتريته: ${money(bought)}`,
      `     إجمالى اللى دفعته: ${money(paidTotal)}`,
      bal > 0.01 ? `     📌 *المستحق عليك دلوقتى: ${money(bal)}*`
        : bal < -0.01 ? `     🟢 *لك عندنا دلوقتى: ${money(-bal)}*` : '     ✔️ *حسابك متسدّد بالكامل*'
    ].join('\n') + dueLine;

    return [head, sep,
      rows.length ? `📋 *آخر ${rows.length} حركة${all.length > rows.length ? ` (من ${all.length})` : ''}:*\n\n${lines}` : '📋 مفيش حركات لسه',
      sep, summary].join('\n');
  },

  /* للتوافق مع أى مكان قديم */
  buildStatementText: (c) => CRMModule.statementText(c),

  /* ============================================================
     📲 waStatementFull — بيبعت نفس الكشف الموحّد
     ============================================================ */
  waStatementFull: (id, format) => {
    const c = Core.get().customers.find(x => x.id === id);
    if (!c) return;
    document.getElementById('unifiedStmtModal')?.remove();
    const text = CRMModule.statementText(c);
    return SendKit.send({ doc: { kind: 'statement', id }, text, phone: c.phone, name: c.name, customerId: c.id, format, label: `كشف حساب — ${c.name}`, refType: 'statement', refId: id });
  },

  /* 📲 إيصال تحصيل بعد الدفعة — مفسّر */
  /* at = دفعة قديمة من السجل {date, before, after, today} ← الحساب بتاع ساعتها (زى إيصال المرتجع) */
  receiptText: (c, amount, method, at) => {
    const S = Core.get();
    const E = (typeof Explain !== 'undefined') ? Explain : null;
    const money = E ? E.money : UI.cur;
    const after = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0);
    const mName = method === 'external' ? 'دفع خارجى' : PayMethods.shortName(method);
    return [
      `💰 *إيصال استلام دفعة*`,
      `🏛️ *${S.settings.showroomName || ''}*`,
      `👤 العميل: *${c.name}*`,
      `📅 ${E ? E.dateTime(at ? at.date : undefined) : UI.dateTime(new Date().toISOString())}`,
      E ? E.SEP : '━━━━━━━━━━━━━━━',
      `✅ استلمنا منك: *${money(amount)}* (${mName})`,
      E ? E.SEP : '━━━━━━━━━━━━━━━',
      at ? E.eventAccount(at, 'الدفعة') : E ? E.accountSection(after + amount, after, false) : ''
    ].join('\n');
  },

  /* key = سطر الدفعة فى سجل الحركات (لو بتتبعت تانى بعدها) */
  waReceipt: (id, amount, method, format, key) => {
    const c = Core.get().customers.find(x => x.id === id);
    if (!c) return;
    const e = key ? Person._entry(key) : null;
    const at = e ? Object.assign({ date: e.date, today: Balances.of(id) }, ContactLedger.around(id, x => x.source === 'contact' && x.id === e.id, e.date)) : null;
    const text = CRMModule.receiptText(c, amount, method, at);
    // 📲 V9: حسب إعداد "إيصال التحصيل" — تلقائى / من عندى / متوقف
    const after = Balances.of(id);   // نفس رقم الرسالة (receiptText)
    const doc = { kind: 'receipt', id, amount, methodText: method === 'external' ? 'دفع خارجى' : PayMethods.shortName(method), 
      ...(at || { date: new Date().toISOString(), before: Balances._r(after + amount), after }) };
    const o = { phone: c.phone, text, name: c.name, customerId: c.id, refType: 'receipt', refId: id, doc };
    // 📨 V20.6: الموظف داس على شكل معيّن (سجل الحركات) ← إرسال على طول بالشكل ده
    if (format) return SendKit.send(Object.assign(o, { format, label: `إيصال تحصيل — ${c.name}` }));
    return WaEvents.send('collectReceipt', o);
  },

  waStatement: (id) => {
    const c = Core.get().customers.find(x => x.id === id); if (!c) return;
    if (!c.phone) return UI.toast('لا يوجد رقم لهذا العميل', 'error');
    UI.whatsappPreview(c.phone, CRMModule.buildStatementText(c), c.name);
  },
  waAllStatements: () => {
    const S = Core.get();
    const fCat = CRMModule.fCat || '';
    let list = (fCat ? S.customers.filter(c => c.type === fCat) : S.customers).filter(c => !c.archived);
    list = list.filter(c => c.phone);
    if (!list.length) return UI.toast('لا يوجد عملاء بأرقام لإرسال الكشوف', 'error');
    if (!UI.confirm(`سيتم فتح واتساب لإرسال كشف حساب لكل عميل (${list.length} عميل).\nسيظهر الـ Preview لكل واحد. متابعة؟`)) return;
    // 📦 إرسال جماعى: كله بيدخل الطابور مرة واحدة والمحرّك بيبعت بتمهّل
    if (UI.waBridgeReady()) {
      let n = 0;
      list.forEach(c => {
        const r = UI.waSend(c.phone, CRMModule.buildStatementText(c), { label: `كشف — ${c.name}`, name: c.name, customerId: c.id, bulk: true });
        if (r) n++;
      });
      return UI.toast(`📲 اتحط ${n} كشف في الطابور — هيتبعتوا بتمهّل`, 'success');
    }
    list.forEach((c, i) => setTimeout(() => UI.whatsappPreview(c.phone, CRMModule.buildStatementText(c), c.name), i * 1500));
    UI.toast(`جاري فتح ${list.length} رسالة...`, 'success');
  },

  /* ---------- نافذة كشف الحساب (عند الضغط على الاسم) ---------- */
  openStatement: (id) => {
    if (typeof Privacy !== 'undefined' && !Privacy.guardBalance(id)) return;
    const S = Core.get();
    const c = S.customers.find(x => x.id === id); if (!c) return;

    // 📊 إحصائيات
    const totalSales = (c.transactions || [])
      .filter(t => !t.type.includes('مرتجع') && !t.type.includes('تحصيل'))
      .reduce((s, t) => s + (t.total || 0), 0);
    const totalPaid = (c.transactions || [])
      .reduce((s, t) => s + (t.paid || 0), 0);
    const customerReturns = (S.returns || []).filter(r => r.customerId === c.id);
    const totalReturned = customerReturns.reduce((s, r) => s + (r.amount || 0), 0);

    let rows = '';
    (c.transactions || []).slice().reverse().forEach(tr => {
      // 🔗 ربط الفاتورة: بالـ id (مع توحيد النوع) أو بالتاريخ كـ fallback
      let inv = null;
      if (tr.id != null) {
        inv = S.invoices.find(v => v.id == tr.id && v.customerId === c.id);
      }
      // fallback: لو مفيش id، دوّر بالتاريخ + العميل
      if (!inv && (tr.type || '').includes('فاتورة')) {
        inv = S.invoices.find(v =>
          v.customerId === c.id &&
          Math.abs(new Date(v.date) - new Date(tr.date)) < 5000
        );
      }
      let detailsHtml = '';

      // 🛒 لو فاتورة: عرض الأصناف بتفاصيلها
      if (inv && inv.items && inv.items.length) {
        let itemsRows = '';
        Bundles.view(inv.items).forEach(it => {
          const itemTotal = (it.qty || 0) * (it.sellPrice || it.price || 0);
          itemsRows += `<tr style="background:rgba(0,0,0,0.02);">
            <td style="padding:6px 10px;font-size:12px;">📦 ${UI.esc(it.name)}${Bundles.subHTML(it)}</td>
            <td style="padding:6px 10px;font-size:12px;text-align:center;">×${it.qty}</td>
            <td style="padding:6px 10px;font-size:12px;text-align:center;">${UI.cur(it.sellPrice || it.price || 0)}</td>
            <td style="padding:6px 10px;font-size:12px;text-align:center;font-weight:700;">${UI.cur(itemTotal)}</td>
          </tr>`;
        });
        detailsHtml = `
          <div style="margin-top:8px;padding:8px;background:var(--bg-elevated);border-radius:6px;border-right:3px solid var(--gold);">
            <div style="font-size:11px;font-weight:700;color:var(--text-secondary);margin-bottom:6px;">📋 تفاصيل الأصناف:</div>
            <table style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="background:var(--bg-surface);">
                  <th style="padding:4px 8px;font-size:11px;text-align:right;">الصنف</th>
                  <th style="padding:4px 8px;font-size:11px;text-align:center;">الكمية</th>
                  <th style="padding:4px 8px;font-size:11px;text-align:center;">السعر</th>
                  <th style="padding:4px 8px;font-size:11px;text-align:center;">الإجمالي</th>
                </tr>
              </thead>
              <tbody>${itemsRows}</tbody>
            </table>
          </div>`;
      }

      // ↩️ لو مرتجع: عرض تفاصيل المرتجع
      if (tr.type.includes('مرتجع')) {
        // نشوف مرتجع بنفس التاريخ
        const matchedReturn = customerReturns.find(r =>
          Math.abs(new Date(r.date) - new Date(tr.date)) < 60000 // فرق دقيقة
        );
        if (matchedReturn) {
          detailsHtml = `
            <div class="tint-yellow" style="margin-top:8px;padding:8px;border-radius:6px;border-right:3px solid #f59e0b;">
              <div style="font-size:12px;font-weight:800;color:inherit;margin-bottom:4px;">↩️ تفاصيل المرتجع:</div>
              <div style="font-size:12px;line-height:1.7;color:inherit;">
                📦 <strong>الصنف:</strong> ${UI.esc(matchedReturn.productName)} ×${matchedReturn.qty}<br>
                💰 <strong>قيمة الإرجاع:</strong> ${UI.cur(matchedReturn.amount)}<br>
                ${matchedReturn.reason ? `📝 <strong>السبب:</strong> ${UI.esc(matchedReturn.reason)}<br>` : ''}
                💸 <strong>الطريقة:</strong> ${matchedReturn.mode === 'debt' ? 'خصم من الدين' : 'ردّ نقدي'}
              </div>
            </div>`;
        }
      }

      // 💵 لو تحصيل دفعة: عرض المبلغ بوضوح
      if (tr.type.includes('تحصيل')) {
        detailsHtml = `
          <div class="tint-green" style="margin-top:8px;padding:8px;border-radius:6px;border-right:3px solid #16a34a;">
            <div style="font-size:12px;font-weight:800;color:inherit;">💵 تم تحصيل: ${UI.cur(tr.paid || 0)}</div>
          </div>`;
      }

      const typeColor = tr.type.includes('مرتجع') ? '#f59e0b' :
                        tr.type.includes('تحصيل') ? '#16a34a' :
                        'var(--gold)';

      rows += `<tr>
        <td style="vertical-align:top;padding:10px;">
          <div style="font-weight:800;font-size:14px;color:${typeColor};">
            ${UI.esc(tr.type)}${tr.id ? ' #' + tr.id : ''}
          </div>
          ${detailsHtml}
        </td>
        <td style="vertical-align:top;padding:10px;text-align:center;font-weight:700;font-size:14px;">${UI.cur(tr.total || 0)}</td>
        <td style="vertical-align:top;padding:10px;text-align:center;color:var(--green);font-weight:700;font-size:14px;">${UI.cur(tr.paid || 0)}</td>
        <td style="vertical-align:top;padding:10px;text-align:center;font-size:12px;color:var(--text-secondary);">${UI.dateTime(tr.date)}</td>
      </tr>`;
    });

    // حالة الرصيد — من ContactLedger الموحّد (نفس مصدر باقي الشاشات)
    const debt = (typeof ContactLedger !== 'undefined') ? ContactLedger.calculateBalance(c.id) : (c.debt || 0);
    let balLabel, balColor;
    if (debt > 0.01)       { balLabel = 'متبقى عليه'; balColor = '#dc2626'; }
    else if (debt < -0.01) { balLabel = 'له عندنا'; balColor = '#16a34a'; }
    else                   { balLabel = 'خالص'; balColor = 'var(--text-secondary)'; }

    document.getElementById('custStmtBody').innerHTML = `
      <div style="text-align:center; margin-bottom:18px; padding-bottom:14px; border-bottom:2px solid var(--border);">
        <div style="font-size:15px; font-weight:800; color:var(--gold);">🧾 كشف حساب العميل</div>
        <div style="font-size:22px; font-weight:900; color:#FF6B35; margin-top:4px;">${UI.esc(S.settings.showroomName)}</div>
      </div>

      <div class="flex justify-between items-start mb-4 flex-wrap gap-3 pb-3" style="border-bottom: 2px solid var(--border); padding-inline: 4px;">
        <div style="min-width:0;flex:1;">
          <div class="text-2xl font-black" style="word-break:break-word;">${UI.esc(c.name)}</div>
          <div class="text-sm text-gray-500">${UI.esc(c.phone) || '-'}${c.type ? ' • ' + UI.esc(Core.catLabel(c.type)) : ''}</div>
          ${c.address ? `<div class="text-xs text-gray-500 mt-1">📍 ${UI.esc(c.address)}</div>` : ''}
        </div>
        <div class="text-left" style="flex-shrink:0; padding-inline-end:6px;">
          <div class="text-xs text-gray-500">حالة الحساب</div>
          <div class="text-lg font-black" style="color:${balColor};white-space:nowrap;">${balLabel}</div>
          <div class="text-2xl font-black" style="color:${balColor};">${UI.cur(Math.abs(debt))}</div>
        </div>
      </div>

      <div class="grid gap-3 mb-4 text-center" style="grid-template-columns:repeat(auto-fit,minmax(130px,1fr));">
        <div class="p-3 bg-blue-50 rounded-lg">
          <div class="text-xs text-blue-800">إجمالي المبيعات</div>
          <div class="font-black text-blue-700 mt-1">${UI.cur(totalSales)}</div>
        </div>
        <div class="p-3 bg-green-50 rounded-lg">
          <div class="text-xs text-green-800">إجمالي المدفوع</div>
          <div class="font-black text-green-700 mt-1">${UI.cur(totalPaid)}</div>
        </div>
        <div class="p-3 rounded-lg tint-yellow">
          <div class="text-xs" style="color:inherit;">المرتجعات (${customerReturns.length})</div>
          <div class="font-black mt-1" style="color:inherit;">${UI.cur(totalReturned)}</div>
        </div>
        <div class="p-3 rounded-lg" style="background:var(--bg-elevated);">
          <div class="text-xs">الرصيد النهائي</div>
          <div class="font-black mt-1" style="color:${balColor};">${UI.cur(Math.abs(debt))}</div>
        </div>
      </div>

      <h4 style="font-size:15px;font-weight:900;margin-bottom:10px;">📊 كشف الحركات التفصيلي</h4>
      <div class="table-wrapper" style="margin-bottom:16px;max-width:100%;overflow-x:auto;">
        <table style="min-width:480px;">
          <thead>
            <tr>
              <th>الحركة + التفاصيل</th>
              <th class="text-center">الإجمالي</th>
              <th class="text-center">المدفوع</th>
              <th class="text-center">التوقيت</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="4" class="text-center py-6 text-gray-400">لا توجد حركات</td></tr>'}</tbody>
        </table>
      </div>

      <div class="flex gap-2 mt-4 hide-print" style="flex-wrap:wrap;">
        <button class="btn flex-1" style="background:#25D366;color:white;border:none;font-weight:800;" onclick="UI.waMenu(${c.id})">📲 إرسال واتساب</button>
        <button class="btn btn-secondary" onclick="document.getElementById('custStmtModal').classList.add('hidden')">إغلاق</button>
      </div>
      ${Print.statementBar(c.id)}`;
    document.getElementById('custStmtModal').classList.remove('hidden');
  },

  /* ============================================================
     📊 كشف الحساب الموحّد (ContactLedger - مدين/دائن)
     ============================================================
     كشف احترافي بنظام القيد المزدوج: كل حركة لها مدين أو دائن،
     مع رصيد تراكمي مستمر، وتفسير واضح للصافي.
     ============================================================ */
  openUnifiedStatement: (id) => {
    const S = Core.get();
    const c = S.customers.find(x => x.id === id);
    if (!c) return;
    if (typeof ContactLedger === 'undefined') {
      return UI.toast('نظام الكشف الموحّد غير متاح', 'error');
    }

    const statement = ContactLedger.getStatement(id);
    const netBalance = ContactLedger.calculateBalance(id);
    const info = ContactLedger.interpretBalance(netBalance);
    const totalDebit = statement.reduce((s, e) => s + (e._debit || 0), 0);
    const totalCredit = statement.reduce((s, e) => s + (e._credit || 0), 0);

    let rows = '';
    if (!statement.length) {
      rows = '<tr><td colspan="6" class="text-center py-6" style="color:var(--text-secondary);">لا توجد حركات</td></tr>';
    } else {
      statement.forEach((e, i) => {
        const typeLabel = ContactLedger.TYPES[e.type] || e.type;
        const debitCell = e._debit > 0.01
          ? `<span style="color:var(--red);font-weight:800;">${UI.cur(e._debit)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        const creditCell = e._credit > 0.01
          ? `<span style="color:var(--green);font-weight:800;">${UI.cur(e._credit)}</span>` : '<span style="color:var(--text-secondary);">—</span>';
        const rb = e.runningBalance;
        const rbLabel = rb > 0.01 ? `🔴 ${UI.cur(rb)}` : rb < -0.01 ? `🟢 ${UI.cur(Math.abs(rb))}` : '⚪ 0';
        const rbColor = rb > 0.01 ? 'var(--red)' : rb < -0.01 ? 'var(--green)' : 'var(--text-secondary)';
        rows += `<tr>
          <td style="text-align:center;font-size:12px;color:var(--text-secondary);">${i + 1}</td>
          <td style="font-size:13px;">${UI.esc(typeLabel)}${e.description ? `<br><span style="font-size:11px;color:var(--text-secondary);">${UI.esc(e.description)}</span>` : ''}</td>
          <td style="text-align:center;font-size:12px;color:var(--text-secondary);">${UI.dateTime(e.date)}</td>
          <td style="text-align:center;">${debitCell}</td>
          <td style="text-align:center;">${creditCell}</td>
          <td style="text-align:center;font-weight:800;color:${rbColor};">${rbLabel}</td>
        </tr>`;
      });
    }

    const old = document.getElementById('unifiedStmtModal');
    if (old) old.remove();
    const modal = document.createElement('div');
    modal.id = 'unifiedStmtModal';
    modal.className = 'modal-overlay';
    modal.style.zIndex = '99999';
    modal.innerHTML = `
      <div class="login-card" style="max-width:760px;text-align:right;max-height:92vh;overflow-y:auto;">
        <div style="text-align:center;border-bottom:3px solid #2563EB;padding-bottom:12px;margin-bottom:14px;">
          <div style="font-size:18px;font-weight:900;color:var(--gold);">${UI.esc(Core.get().settings.showroomName || '')}</div>
          <div style="font-size:13px;color:var(--text-secondary);font-weight:700;margin-top:4px;">📊 كشف حساب موحّد (قيد مزدوج)</div>
          <div style="font-size:22px;font-weight:900;color:#2563EB;margin-top:4px;">${UI.esc(c.name)}</div>
          <div style="font-size:12px;color:var(--text-secondary);">
            ${c.phone ? `<span style="direction:ltr;display:inline-block;">${UI.esc(c.phone)}</span> • ` : ''}${c.type ? 'الفئة: ' + UI.esc(Core.catLabel(c.type)) + ' • ' : ''}${statement.length} حركة
          </div>
        </div>

        <div class="table-wrapper">
          <table>
            <thead>
              <tr>
                <th style="text-align:center;">#</th>
                <th>نوع الحركة</th>
                <th style="text-align:center;">التوقيت</th>
                <th style="text-align:center;">مدين (عليه)</th>
                <th style="text-align:center;">دائن (له)</th>
                <th style="text-align:center;">الرصيد التراكمي</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
            <tfoot>
              <tr style="border-top:2px solid var(--border);font-weight:900;">
                <td colspan="3" style="text-align:left;font-size:13px;">الإجماليات:</td>
                <td style="text-align:center;color:var(--red);">${UI.cur(totalDebit)}</td>
                <td style="text-align:center;color:var(--green);">${UI.cur(totalCredit)}</td>
                <td style="text-align:center;color:${info.color === 'red' ? 'var(--red)' : info.color === 'green' ? 'var(--green)' : 'var(--text-secondary)'};">${info.emoji} ${UI.cur(info.amount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="${info.color === 'red' ? 'tint-red' : info.color === 'green' ? 'tint-green' : ''}" style="padding:14px;border-radius:8px;border-right:4px solid ${info.color === 'red' ? 'var(--red)' : info.color === 'green' ? 'var(--green)' : 'var(--text-secondary)'};margin-top:14px;">
          <div style="font-size:13px;font-weight:900;margin-bottom:4px;color:inherit;">📋 الخلاصة:</div>
          <div style="font-size:15px;color:inherit;">${info.statementLabel}: <strong>${UI.cur(info.amount)}</strong></div>
        </div>

        <div style="background:var(--bg-elevated);padding:10px 14px;border-radius:8px;font-size:11px;color:var(--text-secondary);margin-top:10px;line-height:1.6;">
          💡 <strong>مدين (Debit):</strong> مبالغ على الشخص لصالحك (بيع له، صرف له).
          <strong>دائن (Credit):</strong> مبالغ للشخص بطرفك (شراء منه، تحصيل منه).
          الرصيد الموجب = عليه لك، السالب = له عندك.
        </div>

        <div style="margin-top:14px;padding-top:12px;border-top:2px dashed var(--border);text-align:center;font-size:11px;color:var(--text-secondary);line-height:1.8;">
          <div style="font-weight:800;color:var(--gold);">تم التطوير بواسطة شركة ايجى كود</div>
          <div style="direction:ltr;font-family:monospace;">للتواصل: 01149401072</div>
        </div>

        <div style="display:flex;gap:8px;margin-top:12px;">
          ${netBalance > 0.01 && Auth.hasPerm('collectDebt') ? `
            <button class="btn" style="flex:1;background:#16a34a;color:#fff;border:none;font-weight:900;font-size:15px;padding:12px;"
                    onclick="document.getElementById('unifiedStmtModal').remove(); CRMModule.openCollect(${id});">💰 تحصيل دفعة</button>` : ''}
          ${netBalance < -0.01 && Auth.hasPerm('collectDebt') ? `
            <button class="btn" style="flex:1;background:#2563EB;color:#fff;border:none;font-weight:900;font-size:15px;padding:12px;"
                    onclick="document.getElementById('unifiedStmtModal').remove(); CRMModule.openPayCustomer(${id});">💸 تسديد له</button>` : ''}
          <div style="flex:1 1 280px;">${SendKit.btns({ fn: 'CRMModule.waStatementFull', args: id, doc: 'statement', cid: id, label: '' })}</div>
          <button class="btn btn-secondary" style="flex:0 0 22%;" onclick="document.getElementById('unifiedStmtModal').remove()">إغلاق</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  },
};

