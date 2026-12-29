/* ============================================================
   person.js — صفحة العميل والمورد (V10)
   ============================================================
   📒 Person.open(id): كل التعاملات فى مكان واحد (فواتير، دفعات،
      مرتجعات، تبديل، سلف…) وجنب كل حركة "🔍 تفاصيل".
   ⛔ V20.3: الدفعة مابتتعدّلش (قرار أحمد 19 ديسمبر — زى البنوك) — بتتلغى بس: كود المدير دايماً (حتى لو المدير شغال)
      (editDialog فاضلة فى الكود ومحدش بيناديها من الشاشات)
      + السبب إجبارى. الإلغاء مابيمسحش — بيعمل حركة عكسية ظاهرة،
      ووراها البرنامج بيظبط: الكشف • الخزنة أو طريقة الدفع • باقى
      الفاتورة • متابعة الآجل • والوردية المفتوحة (لو الدفعة من
      وردية اتقفلت بيتكتب جنبها).
   🤝 تعامل بدون بضاعة (كان اسمه "سلفة"): استلمت منه فلوس أو اديته
      فلوس — ونوعه اختيارى (سلفة • أمانة • تحويل لحسابه • تسوية).
   👤 V16: الشاشة بقت صفحة كاملة ← person-page.js (الملف ده المنطق).
   📦 الأرشفة: اللى ليه تعاملات مابيتمسحش — بيتأرشف.
   ============================================================ */
'use strict';

const Person = {
  _id: null, _filter: 'all',

  get: (id) => (Core.get().customers || []).find(c => c.id === id),
  isSup: (c) => c && c.type === Core.SUPPLIER_TYPE,
  money: (n) => Explain.money(n),
  balText: (b) => b > 0.01 ? `متبقى عليه ${Explain.money(b)}` : b < -0.01 ? `له عندنا ${Explain.money(-b)}` : 'خالص',

  /* أنواع الحركات اللى بتتعدّل وتتلغى (فلوس) */
  EDITABLE: ['collect', 'payment', 'pay', 'loanIn', 'loanOut'],
  canEdit: (e) => Person.EDITABLE.includes(e.type) && !e.cancelled && e.refType !== 'reversal' && !Person._locked(e),
  /* دفعات مربوطة بعملية تانية (تبديل • إتمام حجز فيه عربون) — بتتعدّل من عمليتها مش من هنا */
  _locked: (e) => {
    if (e.refType === 'invoiceEdit') return 'دى جزء من تعديل فاتورة — لو فيها غلط اعمل تعديل تانى للفاتورة';
    if (e.type === 'pay' && e.refType === 'return') return 'دى رد فرق تبديل — اتعامل معاها من التبديل';
    if (e.type === 'payment' && e.refType === 'invoice') {
      const v = (Core.get().invoices || []).find(x => x.id === e.refId);
      if (v && v.exchangeId) return 'الدفعة دى جزء من تبديل';
      if (v && v.fromLayaway) return 'الدفعة دى جزء من إتمام حجز (فيها العربون)';
      if (e.source !== 'supplier') {
        const sum = Person.movesFor(e).reduce((a, m) => a + m.amount, 0);
        if (Math.abs(sum - ((e.debit || 0) + (e.credit || 0))) > 0.01) return 'مش لاقى الحركة المالية بتاعة الدفعة دى بالظبط';
      }
    }
    return '';
  },
  /* c.debt القديم يفضل ماشى مع الكشف */
  _syncDebt: (id) => { const c = Person.get(id); if (c && !Person.isSup(c) && c._ledgerMigrated && typeof ContactLedger !== 'undefined') c.debt = Math.round(ContactLedger.calculateBalance(id) * 100) / 100; },

  /* ---------- 💳 الحركة المالية المرتبطة بالسطر ---------- */
  movesFor: (e) => {
    const S = Core.get(), M = S.cashMoves || [];
    if (e.moveId) { const m = M.find(x => x.id === e.moveId); return m ? [m] : []; }
    if (e.refType === 'cashMove' && e.refId) { const m = M.find(x => x.id === e.refId); return m ? [m] : []; }
    const t = new Date(e.date).getTime();
    const near = (m) => Math.abs(new Date(m.date).getTime() - t) < 15000;
    const amt = (e.debit || 0) + (e.credit || 0);
    if (e.type === 'payment' && e.refType === 'invoice') return M.filter(m => !m.reversedBy && !m.reversalOf && m.refType === 'invoice' && m.refId === e.refId && m.dir === 'in');
    if (e.type === 'collect') { const m = M.find(x => !x.reversedBy && x.kind === 'debt-collect' && x.customerId === e.contactId && Math.abs(x.amount - amt) < 0.01 && near(x)); return m ? [m] : []; }
    if (e.type === 'pay') { const m = M.find(x => !x.reversedBy && x.kind === 'customer-payment' && x.customerId === e.contactId && Math.abs(x.amount - amt) < 0.01 && near(x)); return m ? [m] : []; }
    if (e.type === 'payment') { const m = M.find(x => !x.reversedBy && x.kind === 'supplier-payment' && x.supplierId === e.contactId && Math.abs(x.amount - amt) < 0.01 && near(x)); return m ? [m] : []; }
    return [];
  },
  methodName: (m) => !m ? '—' : (m.methodId ? PayMethods.shortName(m.methodId) : 'دفع خارجى'),

  /* ---------- 📒 الصفحة ---------- */
  /* 👤 V16: الصفحة الكاملة (person-page.js) — النافذة القديمة (_paint) فاضلة احتياطى بس */
  open: (id, filter) => {
    if (typeof PersonPage !== 'undefined') { Person._id = id; return PersonPage.open(id, filter); }
    const c = Person.get(id); if (!c) return;
    if (typeof Privacy !== 'undefined' && !Privacy.guardBalance(id)) return;
    Person._id = id; Person._filter = filter || Person._filter || 'all';
    Person._paint();
  },
  close: () => {
    document.getElementById('personModal')?.remove(); Person._id = null;
    if (typeof PersonPage !== 'undefined' && PersonPage.active()) PersonPage.back();
  },
  refresh: () => {
    if (typeof TxLog !== 'undefined' && TxLog.active()) TxLog.refresh();   // 📒 V20.3: الإلغاء من سجل الحركات
    if (typeof PersonPage !== 'undefined' && PersonPage.active()) return PersonPage.refresh();
    if (Person._id && document.getElementById('personModal')) Person._paint();
  },

  _rowTitle: (e) => {
    const S = Core.get();
    const t = (typeof Print !== 'undefined' && Print._rowTitle) ? Print._rowTitle(e, S) : { title: e.description, sub: '' };
    return t;
  },

  _kindOf: (e) => {
    if (e.refType === 'reversal' || e.cancelled) return 'cancelled';
    if (['sale', 'purchase', 'saleEdit'].includes(e.type)) return 'invoices';
    if (['collect', 'payment', 'pay', 'deposit'].includes(e.type)) return 'payments';
    if (['saleReturn', 'buyReturn', 'refund'].includes(e.type)) return 'returns';
    if (['loanIn', 'loanOut'].includes(e.type)) return 'loans';
    return 'other';
  },

  loansTotal: (id) => {
    // + = هو مدين لنا (تعامل بدون بضاعة) • − = إحنا مدينين له
    return ContactLedger.getStatement(id).filter(e => (e.type === 'loanIn' || e.type === 'loanOut') && !e.cancelled)
      .reduce((a, e) => a + (e._debit || 0) - (e._credit || 0), 0);
  },

  _paint: () => {
    const c = Person.get(Person._id); if (!c) return Person.close();
    const sup = Person.isSup(c), M = Person.money;
    const st = ContactLedger.getStatement(c.id);
    const bal = ContactLedger.calculateBalance(c.id);
    const loans = Person.loansTotal(c.id);
    const due = (!sup && typeof DueTracker !== 'undefined') ? DueTracker.nextDueFor(c.id) : null;
    const F = Person._filter;
    const chips = [['all', 'الكل'], ['invoices', sup ? '📦 فواتير الشراء' : '🧾 الفواتير'], ['payments', '💵 الدفعات'], ['returns', '↩️ المرتجعات'], ['loans', '🤝 بدون بضاعة'], ['cancelled', '❌ الملغى']];
    const rows = st.slice().reverse().filter(e => F === 'all' ? true : Person._kindOf(e) === F).slice(0, 400).map(e => {
      const t = Person._rowTitle(e);
      const kind = Person._kindOf(e);
      const cancelled = !!e.cancelled;
      const up = e._debit || 0, down = e._credit || 0;
      const cols = sup ? [down, up] : [up, down];
      const key = `${e.source || 'contact'}:${e.id}`;
      return `<tr style="${cancelled ? 'opacity:.55;text-decoration:line-through;' : kind === 'cancelled' ? 'background:rgba(220,38,38,.05);' : ''}">
        <td style="white-space:nowrap;font-size:12px;">${UI.esc(Explain.date(e.date))}</td>
        <td><b>${UI.esc(t.title)}</b>${t.sub ? `<div style="font-size:11.5px;color:var(--text-secondary);">${UI.esc(t.sub)}</div>` : ''}${e.note ? `<div style="font-size:11.5px;color:#a07d1c;">📝 ${UI.esc(e.note)}</div>` : ''}${cancelled ? `<div style="font-size:11px;color:#b91c1c;text-decoration:none;">❌ اتلغت: ${UI.esc(e.cancelled.reason || '')}</div>` : ''}</td>
        <td style="text-align:center;font-weight:800;color:#b91c1c;">${cols[0] > 0.01 ? M(cols[0]) : '—'}</td>
        <td style="text-align:center;font-weight:800;color:#15803d;">${cols[1] > 0.01 ? M(cols[1]) : '—'}</td>
        <td style="text-align:center;font-size:12.5px;font-weight:800;white-space:nowrap;">${UI.esc(Person.balText(e.runningBalance))}</td>
        <td style="white-space:nowrap;">
          <button class="btn btn-secondary btn-sm" onclick="Details.entry('${key}')">🔍 تفاصيل</button>
          ${Person.canEdit(e) ? `<button class="btn btn-secondary btn-sm" onclick="Person.cancelDialog('${key}')" title="إلغاء بحركة عكسية — بكود المدير (الدفعة مابتتعدّلش)">⛔ إلغاء</button>` : ''}
        </td></tr>`;
    }).join('');
    const colNames = sup ? ['اتضاف لحسابه', 'اتدفع له'] : ['اتضاف عليه', 'نزل من حسابه'];
    document.getElementById('personModal')?.remove();
    const m = document.createElement('div');
    m.id = 'personModal'; m.className = 'modal-overlay'; m.style.zIndex = '9990';
    m.innerHTML = `
      <div class="login-card" style="max-width:1100px;width:min(1100px,97vw);text-align:right;max-height:95vh;overflow:auto;padding:18px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
          <div>
            <div style="font-size:22px;font-weight:900;">${sup ? '🚚' : '👤'} ${UI.esc(c.name)} ${c.archived ? '<span class="badge">📦 مؤرشف</span>' : ''}</div>
            <div style="font-size:13px;color:var(--text-secondary);">${[c.phone, c.address, c.type && !sup ? c.type : ''].filter(Boolean).map(UI.esc).join(' • ') || '—'}</div>
          </div>
          <div style="text-align:left;">
            <div style="font-size:12px;color:var(--text-secondary);">الحساب دلوقتى</div>
            <div style="font-size:24px;font-weight:900;color:${bal > 0.01 ? '#b91c1c' : bal < -0.01 ? '#15803d' : 'var(--text-secondary)'};">${UI.esc(Person.balText(bal))}</div>
            ${Math.abs(loans) > 0.01 ? `<div style="font-size:12px;font-weight:800;color:#7c3aed;">🤝 منها تعاملات بدون بضاعة: ${UI.esc(loans > 0 ? 'عليه ' + M(loans) : 'ليه ' + M(-loans))}</div>` : ''}
            ${due && bal > 0.01 ? `<div style="font-size:12px;color:#92400e;font-weight:800;">⏳ ميعاد السداد: ${UI.esc(Explain.date(due.dueDate))}</div>` : ''}
          </div>
          <button class="btn btn-secondary btn-sm" onclick="Person.close()">✕</button>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:12px 0;">
          ${!sup && Auth.hasPerm('collectDebt') ? `<button class="btn btn-primary btn-sm" onclick="Person.close();CRMModule.openCollect(${c.id})">💵 تحصيل</button>` : ''}
          ${sup && Auth.hasPerm('manageSuppliers') ? `<button class="btn btn-primary btn-sm" onclick="Person.close();SuppliersModule.openPay(${c.id})">💸 سداد</button>
            <button class="btn btn-secondary btn-sm" onclick="Person.close();PurchaseModule.open(${c.id})">📦 شراء</button>` : ''}
          <button class="btn btn-secondary btn-sm" onclick="Person.loanDialog(${c.id})">🤝 تعامل بدون بضاعة</button>
          <button class="btn btn-sm" style="background:#25D366;color:#fff;border:none;" onclick="UI.waMenu(${c.id})">📲 واتساب</button>
          ${!sup && Auth.hasPerm('manageCustomers') ? `<button class="btn btn-secondary btn-sm" onclick="Person.close();CRMModule.openEdit(${c.id})">✏️ تعديل البيانات</button>` : ''}
          ${Auth.isAdmin() ? `<button class="btn btn-secondary btn-sm" onclick="Person.archiveToggle(${c.id})">${c.archived ? '♻️ رجّعه من الأرشيف' : '📦 أرشفة'}</button>` : ''}
        </div>
        ${typeof Print !== 'undefined' ? Print.statementBar(c.id) : ''}
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin:12px 0 8px;">
          ${chips.map(([k, l]) => `<button class="btn btn-sm ${F === k ? 'btn-primary' : 'btn-secondary'}" onclick="Person.open(${c.id},'${k}')">${l}</button>`).join('')}
        </div>
        <div class="table-wrapper" style="max-height:52vh;overflow:auto;"><table>
          <thead><tr><th>التاريخ</th><th>الحركة</th><th>${colNames[0]}</th><th>${colNames[1]}</th><th>الرصيد بعدها</th><th></th></tr></thead>
          <tbody>${rows || '<tr><td colspan="6" class="text-center py-6 text-gray-400">مفيش حركات</td></tr>'}</tbody></table></div>
        <div style="font-size:11.5px;color:var(--text-secondary);margin-top:6px;">الأحدث فوق • الدفعة مابتتعدّلش — «⛔ إلغاء» بيعمل حركة عكسية ظاهرة (بكود المدير)، ولو المبلغ غلط سجّل الصح بعدها</div>
      </div>`;
    document.body.appendChild(m);
  },

  /* ---------- 🔎 مفتاح السطر ---------- */
  _entry: (key) => {
    const [src, sid] = String(key).split(':'); const id = parseInt(sid), S = Core.get();
    const raw = src === 'supplier' ? (S.supplierLedger || []).find(e => e.id === id) : (S.contactLedger || []).find(e => e.id === id);
    if (!raw) return null;
    const contactId = src === 'supplier' ? raw.supplierId : raw.contactId;
    return Object.assign({}, raw, { source: src, contactId, _raw: raw });
  },

  /* ---------- ❌ إلغاء ---------- */
  cancelDialog: (key) => {
    const e = Person._entry(key); if (!e) return;
    const amt = (e.debit || 0) + (e.credit || 0);
    Person._small(`
      <div style="text-align:center;font-size:36px;">❌</div>
      <h3 style="text-align:center;font-weight:900;font-size:18px;margin:4px 0 8px;">إلغاء الحركة دى؟</h3>
      <div style="background:var(--bg-elevated);border-radius:10px;padding:10px;font-size:13.5px;line-height:1.9;margin-bottom:10px;">
        <b>${UI.esc(Person._rowTitle(e).title)}</b> — ${UI.esc(Explain.date(e.date))}<br>المبلغ: <b>${UI.esc(Explain.money(amt))}</b></div>
      <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.8;margin-bottom:8px;">الحركة مش هتتمسح — هتتعمل حركة عكسية باسمك والسبب، والفلوس هترجع للحساب اللى جت منه، والكشف كله هيتظبط.</div>
      <label class="form-label">السبب (إجبارى)</label>
      <input id="pc_reason" class="form-input" placeholder="مثلاً: اتسجّلت بالغلط مرتين">
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" data-esc onclick="Person._closeSmall()">رجوع</button>
        <button class="btn btn-danger" style="flex:2;font-weight:900;" onclick="Person._doCancel('${key}')">🔑 إلغاء بكود المدير</button>
      </div>`);
  },
  _doCancel: async (key) => {
    const reason = (document.getElementById('pc_reason')?.value || '').trim();
    if (!reason) return UI.toast('اكتب السبب', 'error');
    const e = Person._entry(key); if (!e) return;
    if (!(await Auth.gate(`إلغاء حركة ${Explain.money((e.debit || 0) + (e.credit || 0))} — ${reason}`, { always: true }))) return;
    const r = Person.cancel(key, reason);
    if (r && r.ok) { Person._closeSmall(); UI.toast('✅ اتلغت — والحسابات اتظبطت', 'success'); Person.refresh(); }
    else UI.toast('❌ ' + ((r && r.error) || 'مقدرتش ألغيها'), 'error');
  },

  /* القلب: إلغاء بحركة عكسية + كل اللى وراها (بيتنادى من الإلغاء والتعديل) */
  cancel: (key, reason, opts) => {
    opts = opts || {};
    const S = Core.get();
    const e = Person._entry(key);
    if (!e) return { ok: false, error: 'الحركة مش موجودة' };
    if (e.cancelled) return { ok: false, error: 'الحركة دى اتلغت قبل كده' };
    if (!Person.EDITABLE.includes(e.type)) return { ok: false, error: 'الحركة دى مش دفعة' };
    const lock = Person._locked(e); if (lock) return { ok: false, error: lock };
    const moves = Person.movesFor(e);
    // الفلوس هترجع منين؟ لازم الحساب يكفى
    for (const m of moves) {
      if (m.methodId && m.dir === 'in' && !PayMethods.canDebit(m.methodId, m.amount)) return { ok: false, error: `رصيد ${PayMethods.shortName(m.methodId)} مش كفاية عشان الفلوس ترجع منه` };
    }
    const snap = JSON.stringify({ contactLedger: S.contactLedger, supplierLedger: S.supplierLedger, cashMoves: S.cashMoves, safeBalance: S.safeBalance,
      methodBalances: S.methodBalances, invoices: S.invoices, expenses: S.expenses, nextIds: S.nextIds });
    try {
      const now = new Date().toISOString(), by = Auth.userName();
      const title = Person._rowTitle(e).title;
      // 🕒 الدفعة من وردية اتقفلت؟
      let shiftNote = '';
      if (typeof Shifts !== 'undefined') {
        const sh = Shifts.all().find(s => s.status === 'closed' && new Date(e.date) >= new Date(s.openedAt) && new Date(e.date) <= new Date(s.closedAt));
        if (sh) shiftNote = ` (تعديل على وردية Z رقم ${sh.zNo})`;
      }
      // 1) 💳 الفلوس ترجع
      const revMoves = [];
      moves.forEach(m => {
        const o = { type: 'إلغاء حركة', kind: 'reversal', date: now, description: `إلغاء: ${m.description || title} — ${reason}${shiftNote}`,
                    extra: { reversalOf: m.id, customerId: m.customerId, supplierId: m.supplierId } };
        const rm = m.methodId ? (m.dir === 'in' ? PayMethods.debit(m.methodId, m.amount, o) : PayMethods.credit(m.methodId, m.amount, o))
                              : PayMethods.external(m.dir === 'in' ? 'out' : 'in', m.amount, o);
        if (rm) { m.reversedBy = rm.id; revMoves.push(rm); }
      });
      // مصروف "تمن بضاعة" المرتبط بسداد المورد
      (S.expenses || []).forEach(x => { if (x.kind === 'stock' && !x.cancelled && moves.some(m => x.moveId ? x.moveId === m.id : (Math.abs(new Date(m.date) - new Date(x.date)) < 3000 && Math.abs(m.amount - x.amount) < 0.01 && /سداد/.test(x.reason || '')))) x.cancelled = { at: now, by, reason }; });
      // 2) 📒 حركة عكسية فى نفس الدفتر
      const when = Explain.date(e.date);
      const rev = { type: 'reversal', description: `إلغاء: ${title} بتاريخ ${when} — السبب: ${reason}${shiftNote}`,
                    debit: e.credit || 0, credit: e.debit || 0, refType: 'reversal', refId: e.id, date: now,
                    moveId: revMoves[0] ? revMoves[0].id : null, meta: { reversalOf: `${e.source}:${e.id}` } };
      const revEntry = e.source === 'supplier' ? SuppliersLedger.addEntry(Object.assign({ supplierId: e.contactId }, rev))
                                               : ContactLedger.addEntry(Object.assign({ contactId: e.contactId }, rev));
      e._raw.cancelled = { at: now, by, reason, revKey: `${e.source}:${revEntry.id}`, editKey: opts.editKey || null };
      // 3) 🧾 باقى الفاتورة
      if (e.type === 'payment' && e.refType === 'invoice') {
        const inv = (S.invoices || []).find(v => v.id === e.refId);
        if (inv) {
          const amt = (e.debit || 0) + (e.credit || 0);
          inv.paid = Math.max(0, Math.round(((inv.paid || 0) - amt) * 100) / 100);
          inv.paymentsCancelled = (inv.paymentsCancelled || []).concat((inv.payments || []).map(p => Object.assign({}, p, { cancelledAt: now, reason })));
          inv.payments = [];
          inv.remainingDebt = Math.round(((inv.remainingDebt || 0) + amt) * 100) / 100;
        }
      }
      // 4) ⏳ الآجل: لو العميل رجع مديون، المواعيد اللى اتقفلت بالسداد ترجع تتابَع
      if (e.source !== 'supplier' && ContactLedger.calculateBalance(e.contactId) > 0.01) {
        (S.invoices || []).forEach(v => { if (v.customerId === e.contactId && v.dueDate && v.due && v.due.status === 'closed' && v.due.closedBy === 'paid') { v.due.status = 'open'; v.due.reopenedAt = now; } });
      }
      Person._syncDebt(e.contactId);
      Core.log('إلغاء حركة', `${(Person.get(e.contactId) || {}).name || ''}: ${title} ${Explain.money((e.debit || 0) + (e.credit || 0))} — السبب: ${reason}${shiftNote}`);
      Core.save();
      ContactLedger.invalidate();
      if (typeof GlobalSearch !== 'undefined') GlobalSearch.invalidate();
      return { ok: true, revEntry };
    } catch (err) {
      Object.assign(S, JSON.parse(snap));
      ContactLedger.invalidate();
      console.error('[Person.cancel]', err);
      return { ok: false, error: err.message };
    }
  },

  /* ---------- ✏️ تعديل = إلغاء القديمة + تسجيل الجديدة (والاتنين ظاهرين) ---------- */
  editDialog: (key) => {
    const e = Person._entry(key); if (!e) return;
    const amt = (e.debit || 0) + (e.credit || 0);
    const mv = Person.movesFor(e)[0];
    const curM = mv ? (mv.methodId || 'external') : 'cash';
    Person._small(`
      <div style="text-align:center;font-size:36px;">✏️</div>
      <h3 style="text-align:center;font-weight:900;font-size:18px;margin:4px 0 8px;">تعديل الدفعة</h3>
      <div style="background:var(--bg-elevated);border-radius:10px;padding:10px;font-size:13px;margin-bottom:10px;">
        <b>${UI.esc(Person._rowTitle(e).title)}</b> — ${UI.esc(Explain.date(e.date))} — كانت <b>${UI.esc(Explain.money(amt))}</b> (${UI.esc(Person.methodName(mv))})</div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="form-label">المبلغ الصح</label><input id="pe_amt" type="number" min="0" step="any" class="form-input" value="${amt}" style="font-weight:900;"></div>
        <div><label class="form-label">طريقة الدفع</label><select id="pe_method" class="form-select">${PayMethods.optionsHTML(curM === 'external' ? 'cash' : curM, true)}</select></div>
      </div>
      <label class="form-label mt-2">📝 ملاحظة (اختيارى)</label><input id="pe_note" class="form-input" value="${UI.esc(e.note || '')}">
      <label class="form-label mt-2">السبب (إجبارى)</label><input id="pe_reason" class="form-input" placeholder="مثلاً: المبلغ اتكتب غلط">
      <div style="font-size:12px;color:var(--text-secondary);line-height:1.8;margin-top:8px;">القديمة هتتلغى بحركة عكسية، والجديدة هتتسجّل — والاتنين هيبانوا فى السجل.</div>
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" data-esc onclick="Person._closeSmall()">رجوع</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="Person._doEdit('${key}')">🔑 احفظ بكود المدير</button>
      </div>`);
    const sel = document.getElementById('pe_method'); if (sel) sel.value = curM;
  },
  _doEdit: async (key) => {
    const amount = parseFloat(document.getElementById('pe_amt')?.value) || 0;
    const method = document.getElementById('pe_method')?.value || 'cash';
    const note = (document.getElementById('pe_note')?.value || '').trim();
    const reason = (document.getElementById('pe_reason')?.value || '').trim();
    if (!reason) return UI.toast('اكتب السبب', 'error');
    if (!(amount > 0)) return UI.toast('المبلغ لازم يبقى أكبر من صفر — لو عاوز تشيلها خالص استخدم ❌ إلغاء', 'error');
    if (!(await Auth.gate(`تعديل دفعة ← ${Explain.money(amount)} — ${reason}`, { always: true }))) return;
    const r = Person.edit(key, { amount, method, note, reason });
    if (r && r.ok) { Person._closeSmall(); UI.toast('✅ اتعدّلت — والحسابات اتظبطت', 'success'); Person.refresh(); }
    else UI.toast('❌ ' + ((r && r.error) || 'مقدرتش أعدّلها'), 'error');
  },

  edit: (key, { amount, method, note, reason }) => {
    const S = Core.get();
    const e = Person._entry(key); if (!e) return { ok: false, error: 'الحركة مش موجودة' };
    const outgoing = ['pay', 'loanOut'].includes(e.type) || (e.source === 'supplier' && (e.type === 'payment' || e.type === 'deposit'));
    if (outgoing && method !== 'external') {
      const back = Person.movesFor(e).filter(m => m.methodId === method).reduce((a, m) => a + m.amount, 0);
      if (!PayMethods.canDebit(method, amount - back)) return { ok: false, error: `رصيد ${PayMethods.shortName(method)} مش كفاية` };
    }
    const snap = JSON.stringify({ contactLedger: S.contactLedger, supplierLedger: S.supplierLedger, cashMoves: S.cashMoves, safeBalance: S.safeBalance,
      methodBalances: S.methodBalances, invoices: S.invoices, expenses: S.expenses, nextIds: S.nextIds });
    const c = Person.get(e.contactId);
    const r1 = Person.cancel(key, `تعديل: ${reason}`);
    if (!r1.ok) return r1;
    try {
      const now = new Date().toISOString();
      const mName = method === 'external' ? 'دفع خارجى' : PayMethods.shortName(method);
      const tag = ` (تعديل للحركة رقم ${e.id} — ${reason})`;
      const mv = (dir, kind, type, desc, extra) => method === 'external'
        ? PayMethods.external(dir, amount, { type, kind, date: now, description: desc, extra })
        : (dir === 'in' ? PayMethods.credit(method, amount, { type, kind, date: now, description: desc, extra }) : PayMethods.debit(method, amount, { type, kind, date: now, description: desc, extra }));
      let ne = null;
      if (e.source === 'supplier') {
        const isIn = e.type === 'loanIn';
        const m = mv(isIn ? 'in' : 'out', isIn ? 'loan-in' : 'supplier-payment', isIn ? 'فلوس داخلة بدون بضاعة' : 'سداد للمورد', `${isIn ? 'تعامل بدون بضاعة — استلمنا من' : 'سداد لـ'} ${c.name} — ${mName}${tag}`, { supplierId: c.id, supplierName: c.name });
        ne = SuppliersLedger.addEntry({ supplierId: c.id, type: e.type, description: `${e.description || ''}`.replace(/\(.*\)/, `(${mName})`) + tag,
          debit: isIn ? 0 : amount, credit: isIn ? amount : 0, refType: 'cashMove', refId: m ? m.id : null, moveId: m ? m.id : null, date: now, note });
      } else {
        const inflow = ['collect', 'payment', 'loanIn', 'deposit'].includes(e.type);
        const kind = e.type === 'collect' ? 'debt-collect' : e.type === 'payment' ? 'sale-payment' : e.type === 'loanIn' ? 'loan-in' : e.type === 'loanOut' ? 'loan-out' : e.type === 'pay' ? 'customer-payment' : 'debt-collect';
        const extra = { customerId: c.id, ...(e.type === 'payment' && e.refType === 'invoice' ? { refType: 'invoice', refId: e.refId } : {}) };
        const m = mv(inflow ? 'in' : 'out', kind, e.type === 'payment' ? 'تحصيل فاتورة' : e.type === 'pay' ? 'تسديد دفعة لعميل' : e.type === 'loanIn' ? 'فلوس داخلة بدون بضاعة' : e.type === 'loanOut' ? 'فلوس خارجة بدون بضاعة' : 'تحصيل دين', `${Person._rowTitle(e).title} — ${c.name} — ${mName}${tag}`, extra);
        ne = ContactLedger.addEntry({ contactId: c.id, type: e.type,
          description: e.type === 'collect' ? `تحصيل دفعة — ${mName}` : (e.description || '') + tag,
          debit: inflow ? 0 : amount, credit: inflow ? amount : 0, refType: e.refType === 'reversal' ? null : e.refType, refId: e.refId,
          category: c.type, moveId: m ? m.id : null, date: now, note });
        if (e.type === 'payment' && e.refType === 'invoice') {
          const inv = (S.invoices || []).find(v => v.id === e.refId);
          if (inv) {
            inv.paid = Math.round(((inv.paid || 0) + amount) * 100) / 100;
            inv.payments = [{ methodId: method, amount, editedAt: now }];
            inv.remainingDebt = Math.max(0, Math.round(((inv.remainingDebt || 0) - amount) * 100) / 100);
          }
        }
      }
      if (!ne) throw new Error('مقدرتش أسجّل الدفعة الجديدة');
      const raw = e._raw; raw.cancelled.editKey = `${e.source}:${ne.id}`;
      ne.meta = Object.assign({}, ne.meta || {}, { editOf: `${e.source}:${e.id}` });
      // مصروف "تمن بضاعة" للسداد الجديد
      if (e.source === 'supplier' && e.type === 'payment' && method !== 'external') {
        S.expenses.push({ id: S.nextIds.exp++, bucket: 'توريد بضاعة', kind: 'stock', reason: `سداد دفعة لـ ${c.name} (${mName}) — تعديل`, amount, date: now, moveId: ne.moveId });
      }
      Person._syncDebt(c.id);
      Core.log('تعديل دفعة', `${c.name}: ${Explain.money((e.debit || 0) + (e.credit || 0))} ← ${Explain.money(amount)} (${mName}) — السبب: ${reason}`);
      Core.save();
      ContactLedger.invalidate();
      if (typeof GlobalSearch !== 'undefined') GlobalSearch.invalidate();
      return { ok: true, entry: ne };
    } catch (err) {
      Object.assign(S, JSON.parse(snap));
      ContactLedger.invalidate();
      console.error('[Person.edit]', err);
      return { ok: false, error: err.message };
    }
  },

  /* ---------- 🤝 تعامل بدون بضاعة (كان "سلفة") ----------
     الأنواع الداخلية loanIn و loanOut زى ما هى — والقديم بيظهر بالاسم الجديد */
  LOAN_KINDS: [['', 'من غير نوع'], ['loan', 'سلفة'], ['trust', 'أمانة'], ['transfer', 'تحويل لحسابه'], ['settle', 'تسوية'], ['other', 'تانى']],
  loanDialog: (id) => {
    const c = Person.get(id); if (!c) return;
    Person._small(`
      <div style="text-align:center;font-size:36px;">🤝</div>
      <h3 style="text-align:center;font-weight:900;font-size:18px;margin:4px 0 2px;">تعامل بدون بضاعة</h3>
      <div style="text-align:center;font-size:13px;color:var(--text-secondary);margin-bottom:10px;">${UI.esc(c.name)} — فلوس من غير فاتورة (بتدخل فى نفس حسابه)</div>
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <label style="flex:1;border:2px solid var(--border);border-radius:12px;padding:10px;cursor:pointer;text-align:center;font-weight:800;">
          <input type="radio" name="ln_dir" value="in" ${Person.isSup(c) ? 'checked' : ''}> 📥 استلمت منه فلوس<div style="font-size:11px;font-weight:600;color:var(--text-secondary);">الفلوس داخلة — وهو له عندنا</div></label>
        <label style="flex:1;border:2px solid var(--border);border-radius:12px;padding:10px;cursor:pointer;text-align:center;font-weight:800;">
          <input type="radio" name="ln_dir" value="out" ${Person.isSup(c) ? '' : 'checked'}> 📤 اديته فلوس<div style="font-size:11px;font-weight:600;color:var(--text-secondary);">الفلوس خارجة — وهو عليه</div></label>
      </div>
      <div class="grid grid-cols-2 gap-2">
        <div><label class="form-label">المبلغ</label><input id="ln_amt" type="number" min="0" step="any" class="form-input" style="font-weight:900;font-size:18px;"></div>
        <div><label class="form-label">منين أو لفين</label><select id="ln_method" class="form-select">${PayMethods.optionsHTML('cash', false)}</select></div>
      </div>
      <label class="form-label mt-2">النوع (اختيارى)</label>
      <select id="ln_kind" class="form-select">${Person.LOAN_KINDS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>
      <label class="form-label mt-2">📝 ملاحظة (اختيارى)</label><input id="ln_note" class="form-input" placeholder="مثلاً: لحد آخر الشهر">
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" data-esc onclick="Person._closeSmall()">إلغاء</button>
        <button class="btn btn-primary" style="flex:2;font-weight:900;" onclick="Person._doLoan(${c.id})">✅ سجّل</button>
      </div>`);
  },
  _doLoan: async (id) => {
    const dir = document.querySelector('input[name="ln_dir"]:checked')?.value || 'out';
    const amount = parseFloat(document.getElementById('ln_amt')?.value) || 0;
    const method = document.getElementById('ln_method')?.value || 'cash';
    const note = (document.getElementById('ln_note')?.value || '').trim();
    const kind = document.getElementById('ln_kind')?.value || '';
    if (dir === 'out' && !Auth.isAdmin() && !(await Auth.gate(`فلوس خارجة بدون بضاعة ${Explain.money(amount)} من ${PayMethods.shortName(method)}`))) return;
    const r = Person.loan(id, { dir, amount, method, note, kind });
    if (r.ok) { Person._closeSmall(); UI.toast('✅ اتسجّل التعامل', 'success'); Person.refresh(); }
    else UI.toast('❌ ' + r.error, 'error');
  },
  loan: (id, { dir, amount, method, note, kind }) => {
    const c = Person.get(id); if (!c) return { ok: false, error: 'مش موجود' };
    if (!(amount > 0)) return { ok: false, error: 'اكتب المبلغ' };
    if (dir === 'out' && !PayMethods.canDebit(method, amount)) return { ok: false, error: `رصيد ${PayMethods.shortName(method)} مش كفاية` };
    if (!Person.isSup(c)) ContactLedger.ensureMigrated(c.id);
    const now = new Date().toISOString(), mName = PayMethods.shortName(method);
    const isIn = dir === 'in', type = isIn ? 'loanIn' : 'loanOut';
    const kindLabel = kind ? ((Person.LOAN_KINDS.find(k => k[0] === kind) || [])[1] || '') : '';
    const meta = kind ? { kind, kindLabel } : undefined;
    const desc = (isIn ? `تعامل بدون بضاعة — استلمنا من ${c.name}` : `تعامل بدون بضاعة — اديناله ${c.name}`) + (kindLabel ? ` [${kindLabel}]` : '');
    const o = { type: isIn ? 'فلوس داخلة بدون بضاعة' : 'فلوس خارجة بدون بضاعة', kind: isIn ? 'loan-in' : 'loan-out', date: now, description: `${desc} — ${mName}${note ? ' — ' + note : ''}`,
                extra: Person.isSup(c) ? { supplierId: c.id, supplierName: c.name } : { customerId: c.id } };
    const m = isIn ? PayMethods.credit(method, amount, o) : PayMethods.debit(method, amount, o);
    if (!m) return { ok: false, error: 'مقدرتش أسجّل الحركة' };
    if (Person.isSup(c)) SuppliersLedger.addEntry({ supplierId: c.id, type, description: `${desc} (${mName})`, debit: isIn ? 0 : amount, credit: isIn ? amount : 0, refType: 'cashMove', refId: m.id, moveId: m.id, date: now, note, meta });
    else ContactLedger.addEntry({ contactId: c.id, type, description: `${desc} (${mName})`, debit: isIn ? 0 : amount, credit: isIn ? amount : 0, refType: 'loan', moveId: m.id, category: c.type, date: now, note, meta });
    Person._syncDebt(c.id);
    Core.log('تعامل بدون بضاعة', `${desc}: ${Explain.money(amount)} (${mName})${note ? ' — ' + note : ''}`);
    Core.save();
    ContactLedger.invalidate();
    return { ok: true };
  },

  /* ---------- 📦 الأرشفة ---------- */
  hasActivity: (id) => {
    const S = Core.get();
    return ContactLedger.getStatement(id).length > 0 || (S.invoices || []).some(v => v.customerId === id) || (S.supplies || []).some(s => s.supplierId === id);
  },
  archiveToggle: async (id) => {
    const c = Person.get(id); if (!c) return;
    if (!c.archived) {
      const b = ContactLedger.calculateBalance(id);
      if (!UI.confirm(`أرشفة "${c.name}"؟\n\nمش هيظهر فى القوايم والبيع — بس كل تعاملاته محفوظة وتقدر ترجّعه فى أى وقت.${Math.abs(b) > 0.01 ? `\n\n⚠️ حسابه لسه مش خالص: ${Person.balText(b)}` : ''}`)) return;
      if (!(await Auth.gate(`أرشفة ${c.name}`))) return;
      c.archived = { at: new Date().toISOString(), by: Auth.userName() };
      Core.log('أرشفة', c.name);
    } else { delete c.archived; Core.log('رجوع من الأرشيف', c.name); }
    Core.save();
    if (typeof GlobalSearch !== 'undefined') GlobalSearch.invalidate();
    UI.toast(c.archived ? '📦 اتأرشف' : '♻️ رجع من الأرشيف', 'success');
    Person.refresh();
    if (typeof CRMModule !== 'undefined' && document.querySelector('#page-crm.active')) CRMModule.render();
  },

  /* ---------- نافذة صغيرة فوق الصفحة ---------- */
  _small: (inner) => {
    document.getElementById('personSmall')?.remove();
    const m = document.createElement('div');
    m.id = 'personSmall'; m.className = 'modal-overlay'; m.style.zIndex = '9995';
    m.innerHTML = `<div class="login-card" style="max-width:470px;width:min(470px,96vw);text-align:right;">${inner}</div>`;
    document.body.appendChild(m);
  },
  _closeSmall: () => document.getElementById('personSmall')?.remove()
};

/* ============================================================
   🔍 Details — التفاصيل الكاملة لأى حركة
   ============================================================ */
const Details = {
  _box: (title, body) => {
    document.getElementById('detailsModal')?.remove();
    const m = document.createElement('div');
    m.id = 'detailsModal'; m.className = 'modal-overlay'; m.style.zIndex = '9996';
    m.innerHTML = `<div class="login-card" style="max-width:720px;width:min(720px,96vw);text-align:right;max-height:94vh;overflow:auto;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;"><b style="font-size:18px;">🔍 ${title}</b>
        <button class="btn btn-secondary btn-sm" onclick="document.getElementById('detailsModal').remove()">✕</button></div>${body}</div>`;
    document.body.appendChild(m);
  },
  _kv: (pairs) => `<div style="display:grid;grid-template-columns:auto 1fr;gap:6px 14px;font-size:13.5px;margin-bottom:10px;">${pairs.filter(p => p[1] !== '' && p[1] != null).map(([k, v]) => `<span style="color:var(--text-secondary);">${k}</span><b>${v}</b>`).join('')}</div>`,
  _items: (lines, priceKey) => `<div class="table-wrapper"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>السعر</th><th>الإجمالى</th></tr></thead><tbody>
    ${Bundles.view(lines).map(l => `<tr><td><b>${UI.esc(l.name)}</b>${Bundles.subHTML(l)}</td><td>${UI.esc(Explain.qty(l.qty))} ${UI.esc(Explain.unitOf(l))}</td><td>${UI.esc(Explain.money(l[priceKey || 'sellPrice']))}</td><td>${UI.esc(Explain.money(l.qty * (l[priceKey || 'sellPrice'] || 0)))}</td></tr>`).join('')}</tbody></table></div>`,
  _audit: (needle) => {
    const S = Core.get();
    const hits = (S.auditLog || []).filter(a => needle.some(n => String(a.details || '').includes(n))).slice(0, 8);
    return hits.length ? `<div style="margin-top:10px;font-size:12.5px;"><b>📜 السجل:</b>${hits.map(a => `<div style="color:var(--text-secondary);">• ${UI.esc(Explain.dateTime(a.date || a.time || a.at || ''))} — ${UI.esc(a.user || '')}: ${UI.esc(a.action)} — ${UI.esc(a.details || '')}</div>`).join('')}</div>` : '';
  },

  open: (kind, id) => {
    const S = Core.get();
    if (kind === 'invoice') {
      const v0 = (S.invoices || []).find(x => x.id === id); if (!v0) return;
      const v = (typeof InvoiceBook !== 'undefined') ? InvoiceBook.view(v0) : v0;   // ✏️ V19.6: الفاتورة بعد التعديل
      const c = S.customers.find(x => x.id === v.customerId);
      const pays = (v.payments || []).map(p => `${Explain.money(p.amount)} ${p.methodId === 'external' ? 'دفع خارجى' : PayMethods.shortName(p.methodId)}`).join(' + ') || '—';
      const rets = (S.returns || []).filter(r => r.invoiceId === v.id);
      return Details._box(`فاتورة بيع رقم ${v.id}`, Details._kv([
        ['العميل', UI.esc(c ? c.name : (v.customerName || 'عميل نقدى'))], ['التاريخ', UI.esc(Explain.dateTime(v.date))], ['البائع', UI.esc(v.by || '')],
        ['إجمالى الفاتورة', UI.esc(Explain.money(v.total))], ['اتدفع', `${UI.esc(Explain.money(v.paid || 0))} (${UI.esc(pays)})`],
        ['الباقى منها', UI.esc(Explain.money(InvoiceBook.remaining(v.id)))],   // ⏳ V19.9 (P1-4)
        ['ميعاد السداد', v.dueDate ? UI.esc(Explain.date(v.dueDate)) : ''], ['📝 ملاحظة', v.note ? UI.esc(v.note) : ''],
        ['تبديل', v.exchangeId ? `رقم ${v.exchangeId}` : ''], ['حجز', v.fromLayaway ? `رقم ${v.fromLayaway}` : '']]) + Details._items(v.items) +
        ((v.paymentsCancelled || []).length ? `<div style="margin-top:8px;font-size:12.5px;color:#b91c1c;">❌ دفعات اتلغت: ${v.paymentsCancelled.map(p => `${UI.esc(Explain.money(p.amount))} — ${UI.esc(p.reason || '')}`).join('، ')}</div>` : '') +
        (rets.length ? `<div style="margin-top:8px;font-size:12.5px;">↩️ مرتجعات عليها: ${rets.map(r => `رقم ${r.id} (${UI.esc(Explain.money(r.amount))})`).join('، ')}</div>` : '') +
        `<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;"><button class="btn btn-secondary btn-sm" onclick="Print.invoice(Core.get().invoices.find(x=>x.id===${v.id}))">🖨️ طباعة</button>
          <button class="btn btn-secondary btn-sm" title="احفظها على الجهاز (PDF)" onclick="InvoiceSend.pdf(${v.id})">💾 PDF</button>
          ${SendKit.btns({ fn: 'SalesModule.waInvoice', args: v.id, doc: 'invoice', cid: v.customerId, small: true })}
          ${typeof Exchange !== 'undefined' ? `<button class="btn btn-secondary btn-sm" onclick="document.getElementById('detailsModal').remove();Exchange.open(${v.customerId || 0},${v.id})">🔄 تبديل</button>` : ''}
          ${typeof InvEditUI !== 'undefined' && InvEditUI.can() && !v.exchangeId ? `<button class="btn btn-secondary btn-sm" onclick="document.getElementById('detailsModal').remove();InvEditUI.open(${v.id})">✏️ تعديل</button>` : ''}</div>` +
        (v.edited ? `<div style="margin-top:8px;font-size:12.5px;">✏️ اتعدّلت ${v.editCount} مرة — آخرها ${UI.esc(Explain.date(v.editedAt))}</div>` : '') +
        Details._audit([`#${v.id}`, `فاتورة ${v.id}`]));
    }
    if (kind === 'return') {
      const r = (S.returns || []).find(x => x.id === id); if (!r) return;
      return Details._box(`مرتجع رقم ${r.id}`, Details._kv([
        ['العميل', UI.esc(r.customerName || 'نقدى')], ['التاريخ', UI.esc(Explain.dateTime(r.date))], ['من فاتورة', r.invoiceId ? `رقم ${r.invoiceId}` : ''],
        ['القيمة', UI.esc(Explain.money(r.amount))], ['الطريقة', UI.esc(r.mode === 'exchange' ? 'تبديل' : r.refundMethod ? PayMethods.shortName(r.refundMethod) : 'على الحساب')],
        ['رجع المخزن', r.restock === false ? 'لأ (تالف)' : 'آه'], ['السبب', UI.esc(r.reason || '')], ['📝 ملاحظة', r.note ? UI.esc(r.note) : '']]) + Details._items(r.items || []));
    }
    if (kind === 'supply') {
      const x = (S.supplies || []).find(s => s.id === id); if (!x) return;
      return Details._box(`فاتورة شراء رقم ${x.id}`, Details._kv([
        ['المورد', UI.esc(x.supplierName || ((S.customers.find(c => c.id === x.supplierId) || {}).name) || '')], ['التاريخ', UI.esc(Explain.dateTime(x.date))],
        ['الإجمالى', UI.esc(Explain.money(x.total || 0))], ['اتدفع', UI.esc(Explain.money(x.paid || 0))], ['الباقى', UI.esc(Explain.money(x.remaining || 0))],
        ['📝 ملاحظة', x.note ? UI.esc(x.note) : '']]) + (x.items ? Details._items(x.items, 'buyPrice') : ''));
    }
  },

  entry: (key) => {
    const e = Person._entry(key); if (!e) return;
    const S = Core.get();
    // الحركة دى فاتورة؟ ← تفاصيل الفاتورة
    if (e.type === 'sale' && e.refType === 'invoice') return Details.open('invoice', e.refId);
    if (e.type === 'purchase') return Details.open('supply', e.refId);
    if (e.type === 'saleReturn' && e.refId) return Details.open('return', e.refId);
    const mv = Person.movesFor(e);
    const t = Person._rowTitle(e);
    const amt = (e.debit || 0) + (e.credit || 0);
    const editOf = e.meta && e.meta.editOf ? Person._entry(e.meta.editOf) : null;
    const revOf = e.meta && e.meta.reversalOf ? Person._entry(e.meta.reversalOf) : null;
    Details._box(t.title, Details._kv([
      ['التاريخ', UI.esc(Explain.dateTime(e.date))], ['المبلغ', UI.esc(Explain.money(amt))],
      ['الطريقة', UI.esc(mv.length ? mv.map(Person.methodName).join(' + ') : '—')], ['سجّلها', UI.esc(e.userId || '')],
      ['البيان', UI.esc(e.description || '')], ['📝 ملاحظة', e.note ? UI.esc(e.note) : ''],
      ['الفاتورة', e.refType === 'invoice' && e.refId ? `<a href="#" onclick="event.preventDefault();Details.open('invoice',${e.refId})">رقم ${e.refId}</a>` : ''],
      ['❌ اتلغت', e.cancelled ? `${UI.esc(Explain.dateTime(e.cancelled.at))} — ${UI.esc(e.cancelled.by || '')} — ${UI.esc(e.cancelled.reason || '')}` : ''],
      ['✏️ اتعدّلت لـ', e.cancelled && e.cancelled.editKey ? (() => { const n = Person._entry(e.cancelled.editKey); return n ? UI.esc(Explain.money((n.debit || 0) + (n.credit || 0))) : ''; })() : ''],
      ['تعديل لحركة', editOf ? UI.esc(`${Person._rowTitle(editOf).title} — كانت ${Explain.money((editOf.debit || 0) + (editOf.credit || 0))}`) : ''],
      ['إلغاء لحركة', revOf ? UI.esc(`${Person._rowTitle(revOf).title} — ${Explain.money((revOf.debit || 0) + (revOf.credit || 0))}`) : '']
    ]));
  }
};

if (typeof window !== 'undefined') { window.Person = Person; window.Details = Details; }
