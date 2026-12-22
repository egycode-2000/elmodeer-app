/* ============================================================
   person-page.js — 👤 صفحة العميل والمورد الكاملة (V16)
   ============================================================
   بدل النافذة الصغيرة: صفحة كاملة زى باقى صفحات البرنامج
   (وزرار "→ رجوع" أو Esc يرجّعك مكان ما كنت).

     فوق: الاسم • الحساب دلوقتى بخط كبير • ميعاد السداد
          تحصيل • بيع • تعامل بدون بضاعة • تعديل • أرشفة
     يمين: 📒 الكشف (شكل الدفتر — نفس اللى بيتطبع بالظبط)
           🧾 كل الحركات (التفاصيل و ✏️ ❌ بكود المدير)
           🖨️ طباعة • 💾 حفظ PDF • 📂 الفولدر • 📄 اسحبنى للواتساب
     شمال: 📲 صندوق الواتساب (واتساب ويب جوه البرنامج + الكروت)

   المنطق نفسه (الإلغاء، التعديل، التعامل بدون بضاعة، الأرشفة)
   لسه فى person.js — الملف ده الشاشة بس.
   ============================================================ */
'use strict';

const PersonPage = {
  _id: null,
  _tab: 'book',            // book | moves
  _filter: 'all',
  _prev: 'crm',
  _opts: null,             // { period, from, to, mode, style }
  _wide: false,
  _sig: '',

  /* ---------- 🚪 فتح ورجوع ---------- */
  open: (id, filter) => {
    const c = Person.get(id); if (!c) return;
    if (typeof Privacy !== 'undefined' && !Privacy.guardBalance(id)) return;
    const active = document.querySelector('.page.active');
    const cur = active ? active.id.replace(/^page-/, '') : '';
    if (cur && cur !== 'person') PersonPage._prev = cur;
    if (PersonPage._id !== id) { PersonPage._opts = null; PersonPage._tab = 'book'; }
    PersonPage._id = id;
    if (filter) { PersonPage._filter = filter; PersonPage._tab = 'moves'; }
    // نقفل أى نافذة قديمة لصفحة الشخص
    ['personModal', 'detailsModal'].forEach(x => document.getElementById(x)?.remove());
    if (typeof PageMemory !== 'undefined') PageMemory.forget('person');   // عميل بيتفتح من جديد ← من أول صفحته
    if (typeof App !== 'undefined' && App.renderPage) App.renderPage('person');
    else PersonPage.render();
  },
  back: () => {
    const prev = PersonPage._prev || 'crm';
    PersonPage._id = null;
    if (typeof WaWeb !== 'undefined') WaWeb.detach();
    if (typeof App !== 'undefined' && App.renderPage) App.renderPage(prev);
  },
  active: () => !!document.querySelector('#page-person.active') && PersonPage._id != null,
  /* Esc من غير نافذة مفتوحة ← رجوع */
  escBack: () => { if (!PersonPage.active()) return false; PersonPage.back(); return true; },
  refresh: () => { if (PersonPage.active()) PersonPage.render(true); },

  opts: () => {
    if (!PersonPage._opts) { const p = StatementBook.prefs(); PersonPage._opts = { period: p.period, mode: p.mode, style: p.style, from: '', to: '' }; }
    return PersonPage._opts;
  },
  setOpt: (k, v) => {
    const o = PersonPage.opts(); o[k] = v;
    if (k !== 'from' && k !== 'to') StatementBook.setPrefs({ [k]: v });
    PersonPage._paintBook();
  },

  /* ---------- 🖼️ الصفحة ---------- */
  render: (keepScroll) => {
    const page = document.getElementById('page-person'); if (!page) return;
    const c = Person.get(PersonPage._id);
    if (!c) { page.innerHTML = '<div class="card">مفيش حد مفتوح</div>'; return; }
    PersonPage._wrapSave();
    const y = keepScroll ? (window.scrollY || 0) : 0;
    const sup = Person.isSup(c), M = Person.money;
    const bal = ContactLedger.calculateBalance(c.id);
    const loans = Person.loansTotal(c.id);
    const due = (!sup && typeof DueTracker !== 'undefined') ? DueTracker.nextDueFor(c.id) : null;
    const dueDays = due && typeof DueTracker !== 'undefined' && DueTracker.daysUntil ? DueTracker.daysUntil(due.dueDate) : null;
    const dueTxt = due && bal > 0.01 ? `⏳ ميعاد السداد: ${StatementBook.dayLabel(due.dueDate)}${dueDays < 0 ? ` — متأخر ${Math.abs(dueDays)} يوم` : dueDays === 0 ? ' — النهارده' : ''}` : '';
    const balCls = bal > 0.01 ? 'owe' : bal < -0.01 ? 'cred' : 'zero';
    const E = UI.esc;
    page.innerHTML = `
      <div class="pp">
        <div class="pp-head card">
          <button class="btn btn-secondary pp-back" onclick="PersonPage.back()" title="رجوع (Esc)">→ رجوع</button>
          <div class="pp-who">
            <div class="pp-name">${sup ? '🚚' : '👤'} ${E(c.name)} ${c.archived ? '<span class="badge">📦 مؤرشف</span>' : ''}${c.waOptOut ? ' <span class="badge" title="طالب مايتبعتلوش رسايل">🔕</span>' : ''}</div>
            <div class="pp-info">${[c.phone ? `📞 <span dir="ltr">${E(c.phone)}</span>` : '', c.address ? `📍 ${E(c.address)}` : '', c.type && !sup ? `🏷️ ${E(c.type)}` : '', sup ? '🚚 مورد' : ''].filter(Boolean).join(' • ') || '—'}</div>
          </div>
          <div class="pp-bal">
            <div class="l">الحساب دلوقتى</div>
            <div class="v ${balCls}">${E(Person.balText(bal))}</div>
            ${Math.abs(loans) > 0.01 ? `<div class="x" style="color:#7c3aed;">🤝 منها تعاملات بدون بضاعة: ${E(Person.balText(loans))}</div>` : ''}
            ${dueTxt ? `<div class="x" style="color:${dueDays < 0 ? '#b91c1c' : '#92400e'};">${E(dueTxt)}</div>` : ''}
          </div>
        <div class="pp-actions">
          ${!sup && Auth.hasPerm('collectDebt') ? `<button class="btn btn-primary" onclick="CRMModule.openCollect(${c.id})">💵 تحصيل</button>` : ''}
          ${!sup && Auth.hasPerm('sell') ? `<button class="btn btn-secondary" onclick="PersonPage.sell(${c.id})">🛒 بيع</button>` : ''}
          ${sup && Auth.hasPerm('manageSuppliers') ? `<button class="btn btn-primary" onclick="SuppliersModule.openPay(${c.id})">💸 سداد</button>
            <button class="btn btn-secondary" onclick="PurchaseModule.open(${c.id})">📦 فاتورة شراء</button>` : ''}
          <button class="btn btn-secondary" onclick="Person.loanDialog(${c.id})">🤝 تعامل بدون بضاعة</button>
          ${!sup && Auth.hasPerm('manageCustomers') ? `<button class="btn btn-secondary" onclick="CRMModule.openEdit(${c.id})">✏️ تعديل البيانات</button>` : ''}
          ${Auth.isAdmin() ? `<button class="btn btn-secondary" onclick="Person.archiveToggle(${c.id})">${c.archived ? '♻️ رجّعه من الأرشيف' : '📦 أرشفة'}</button>` : ''}
        </div>
        </div>
        <div class="pp-grid ${PersonPage._wide ? 'wide' : ''}">
          <section class="pp-main card">
            <div class="pp-tabs">
              <button class="pp-tab ${PersonPage._tab === 'book' ? 'on' : ''}" onclick="PersonPage.tab('book')">📒 الكشف</button>
              <button class="pp-tab ${PersonPage._tab === 'moves' ? 'on' : ''}" onclick="PersonPage.tab('moves')">🧾 كل الحركات</button>
            </div>
            <div id="ppBody">${PersonPage._tab === 'book' ? PersonPage._bookShell(c) : PersonPage._movesHTML(c)}</div>
          </section>
          <aside class="pp-wa ${typeof WaBox !== 'undefined' && WaBox.isOpen() ? 'wa-open' : ''}">${typeof WaBox !== 'undefined' ? WaBox.cardsHTML(c) + WaBox.html(c) : ''}</aside>
        </div>
      </div>`;
    // النافذة الجانبية بتحتاج القايمة "العملاء" أو "الموردين" منوّرة
    document.querySelector(`.nav-item[data-page="${sup ? 'suppliers' : 'crm'}"]`)?.classList.add('active');
    if (PersonPage._tab === 'book') PersonPage._paintBook();
    if (typeof WaBox !== 'undefined') WaBox.mount(c);
    PersonPage._sig = PersonPage._sigOf(c.id);
    if (keepScroll && y) { try { window.scrollTo(0, y); } catch (_) {} }
  },

  tab: (t) => {
    PersonPage._tab = t;
    const c = Person.get(PersonPage._id); if (!c) return;
    document.querySelectorAll('.pp-tab').forEach(b => b.classList.toggle('on', b.textContent.includes(t === 'book' ? 'الكشف' : 'كل الحركات')));
    const body = document.getElementById('ppBody'); if (!body) return;
    body.innerHTML = t === 'book' ? PersonPage._bookShell(c) : PersonPage._movesHTML(c);
    if (t === 'book') PersonPage._paintBook();
  },
  filter: (f) => { PersonPage._filter = f; PersonPage.tab('moves'); },
  wide: () => { PersonPage._wide = !PersonPage._wide; document.querySelector('.pp-grid')?.classList.toggle('wide', PersonPage._wide); if (typeof WaWeb !== 'undefined') WaWeb.sync(true); },

  sell: (id) => {
    DashboardModule.goNewSale();
    setTimeout(() => { try { SalesModule._pickCustomer(id); } catch (_) {} }, 450);
  },

  /* ---------- 📒 الكشف ---------- */
  _bookShell: (c) => {
    const o = PersonPage.opts();
    const per = StatementBook.PERIODS.map(([k, l]) => `<option value="${k}" ${o.period === k ? 'selected' : ''}>${l}</option>`).join('');
    const seg = (k, v, label) => `<button class="pp-seg ${o[k] === v ? 'on' : ''}" onclick="PersonPage.setOpt('${k}','${v}')">${label}</button>`;
    const desk = PrintKit.canPDF();
    return `
      <div class="pp-tools">
        <label class="pp-lbl">📅 الفترة</label>
        <select id="pp_period" class="form-select form-input-sm" style="width:auto;" onchange="PersonPage.setOpt('period', this.value)">${per}</select>
        <span id="pp_custom" style="display:${o.period === 'custom' ? 'inline-flex' : 'none'};gap:4px;align-items:center;">
          من <input type="date" id="pp_from" class="form-input form-input-sm" style="width:auto;" value="${o.from || ''}" onchange="PersonPage.setOpt('from', this.value)">
          لحد <input type="date" id="pp_to" class="form-input form-input-sm" style="width:auto;" value="${o.to || ''}" onchange="PersonPage.setOpt('to', this.value)">
        </span>
        <span class="pp-segs">${seg('mode', 'items', 'بالأصناف')}${seg('mode', 'totals', 'إجمالى الفاتورة بس')}</span>
        <span class="pp-segs">${seg('style', 'book', '📒 دفتر')}${seg('style', 'table', '📊 جدول')}</span>
      </div>
      <div class="pp-tools pp-out">
        <button class="btn btn-secondary btn-sm" onclick="PersonPage.print()">🖨️ طباعة</button>
        <button class="btn btn-secondary btn-sm" onclick="PersonPage.savePDF()">💾 حفظ PDF</button>
        ${desk ? `<button class="btn btn-secondary btn-sm" onclick="PersonPage.folder()">📂 الفولدر</button>` : ''}
        <div id="ppDrag" class="pp-drag ${desk ? '' : 'off'}" draggable="true" ondragstart="PersonPage.drag(event)" title="دوس واسحب وافلته فى شات الواتساب">
          <span class="ic">📄</span><span><b>اسحبنى للواتساب</b><small id="ppDragSt">${desk ? '⏳ بيتجهّز…' : 'نسخة الكمبيوتر بس'}</small></span>
        </div>
      </div>
      <div class="pp-paper" id="ppPaper"></div>
      <div class="pp-hint">دوس على أى سطر تشوف تفاصيله • اللى قدامك هو نفس اللى بيتطبع ويتحفظ PDF</div>`;
  },

  _paintBook: () => {
    const id = PersonPage._id; if (id == null) return;
    const o = PersonPage.opts();
    const cu = document.getElementById('pp_custom'); if (cu) cu.style.display = o.period === 'custom' ? 'inline-flex' : 'none';
    document.querySelectorAll('.pp-seg').forEach(b => {
      const m = (b.getAttribute('onclick') || '').match(/setOpt\('(\w+)','(\w+)'\)/);
      if (m) b.classList.toggle('on', o[m[1]] === m[2]);
    });
    StatementBook.mount(document.getElementById('ppPaper'), id, o, (key) => Details.entry(key));
    PersonPage._prepare();
  },
  _prepT: null,
  _prepare: () => {
    clearTimeout(PersonPage._prepT);
    const st = document.getElementById('ppDragSt');
    if (!PrintKit.canPDF()) return;
    if (st) { st.textContent = '⏳ بيتجهّز…'; document.getElementById('ppDrag')?.classList.remove('ready'); }
    PersonPage._prepT = setTimeout(async () => {
      const id = PersonPage._id, o = Object.assign({}, PersonPage.opts());
      const r = await StatementBook.prepare(id, o);
      if (id !== PersonPage._id) return;
      const s2 = document.getElementById('ppDragSt');
      if (s2) s2.textContent = r ? '✓ جاهز — اسحبه وافلته فى الشات' : '❌ مقدرتش أجهّزه — جرّب "حفظ PDF"';
      if (r) document.getElementById('ppDrag')?.classList.add('ready');
      if (typeof WaBox !== 'undefined') WaBox.statementReady(r ? r.path : null);
    }, 650);
  },
  print: () => StatementBook.print(PersonPage._id, PersonPage.opts()),
  savePDF: () => StatementBook.pdf(PersonPage._id, PersonPage.opts()),
  folder: async () => {
    const r = await StatementBook.prepare(PersonPage._id, Object.assign({}, PersonPage.opts()));
    if (r && window.egycode && window.egycode.showItem) window.egycode.showItem(r.path);
  },
  drag: (ev) => StatementBook.dragStart(ev, PersonPage._id, PersonPage.opts()),

  /* ---------- 🧾 كل الحركات (التفاصيل والتعديل والإلغاء) ---------- */
  _movesHTML: (c) => {
    const sup = Person.isSup(c), M = Person.money, F = PersonPage._filter;
    const st = ContactLedger.getStatement(c.id);
    const chips = [['all', 'الكل'], ['invoices', sup ? '📦 فواتير الشراء' : '🧾 الفواتير'], ['payments', '💵 الدفعات'], ['returns', '↩️ المرتجعات'], ['loans', '🤝 بدون بضاعة'], ['cancelled', '❌ الملغى']];
    const rows = st.slice().reverse().filter(e => F === 'all' ? true : Person._kindOf(e) === F).slice(0, 400).map(e => {
      const t = Person._rowTitle(e);
      const cancelled = !!e.cancelled;
      const up = e._debit || 0, down = e._credit || 0;
      const cols = sup ? [down, up] : [up, down];
      const key = `${e.source || 'contact'}:${e.id}`;
      return `<tr style="${cancelled ? 'opacity:.55;text-decoration:line-through;' : Person._kindOf(e) === 'cancelled' ? 'background:rgba(220,38,38,.05);' : ''}">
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
    return `
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 10px;">
        ${chips.map(([k, l]) => `<button class="btn btn-sm ${F === k ? 'btn-primary' : 'btn-secondary'}" onclick="PersonPage.filter('${k}')">${l}</button>`).join('')}
      </div>
      <div class="table-wrapper" style="max-height:70vh;overflow:auto;"><table>
        <thead><tr><th>التاريخ</th><th>الحركة</th><th>${colNames[0]}</th><th>${colNames[1]}</th><th>الرصيد بعدها</th><th></th></tr></thead>
        <tbody>${rows || '<tr><td colspan="6" class="text-center py-6 text-gray-400">مفيش حركات</td></tr>'}</tbody></table></div>
      <div style="font-size:11.5px;color:var(--text-secondary);margin-top:6px;">الأحدث فوق • الدفعة مابتتعدّلش — «⛔ إلغاء» بيعمل حركة عكسية ظاهرة (بكود المدير)، ولو المبلغ غلط سجّل الصح بعدها</div>`;
  },

  /* ---------- 🔁 تحديث لوحده بعد أى تعامل (تحصيل، بيع، إلغاء…) ---------- */
  _sigOf: (id) => {
    const S = Core.get(), c = Person.get(id);
    return JSON.stringify([(S.contactLedger || []).length, (S.supplierLedger || []).length,
      (S.contactLedger || []).filter(e => e.cancelled).length + (S.supplierLedger || []).filter(e => e.cancelled).length, c || null]);
  },
  _saveT: null,
  _wrapSave: () => {
    if (!Core || !Core.save || Core.__ppWrapped) return;
    Core.__ppWrapped = true;
    const orig = Core.save;
    Core.save = function () {
      const r = orig.apply(this, arguments);
      clearTimeout(PersonPage._saveT);
      PersonPage._saveT = setTimeout(() => {
        if (!PersonPage.active()) return;
        if (PersonPage._sigOf(PersonPage._id) !== PersonPage._sig) PersonPage.render(true);
      }, 250);
      return r;
    };
  }
};

if (typeof window !== 'undefined') window.PersonPage = PersonPage;
