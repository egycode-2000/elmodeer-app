/* ============================================================
   📒 tx-log.js — شاشة «سجل الحركات» (V20.3)
   ============================================================
   كل اللى حصل فى المعرض فى مكان واحد: بيع • مرتجع • شراء •
   تحصيل ودفع • تحويل • مصروف — بحث واحد بالاسم أو الموبايل أو
   الصنف أو المبلغ أو الرقم، وفلتر بالفترة وطريقة الدفع.
   • البيانات والأرقام من TxBook (core/tx-book.js) — مفيش حسبة هنا.
   • الكاشير بيشوف ورديته بس (ولو الورديات مقفولة: النهارده بس).
   • الفترة بتفتح على «الوردية الحالية» لو الورديات شغّالة، وإلا «النهارده»،
     وبعد كده بتفتكر آخر اختيار لكل مستخدم.
   • التحصيل والتحويل مابيتعدّلوش — «⛔ إلغاء بحركة عكسية» بكود المدير.
   • 📤 Excel للمدير بس.
   ============================================================ */
'use strict';

const TxLog = {
  st: { tab: 'all', sub: '', q: '', preset: null, from: '', to: '', method: '', limit: 300 },
  _timer: null, _qT: null, _hooked: false,

  /* مين يشوف أنهى تبويب */
  TAB_PERM: { sale: ['sell', 'viewSalesTotal'], ret: ['returns', 'sell'], pur: ['manageSuppliers'], pay: ['collectDebt', 'manageSuppliers'], tr: ['manageExpenses'], dep: ['manageExpenses'], exp: ['manageExpenses'] },
  _has: (list) => Auth.isAdmin() || list.some(k => Auth.hasPerm(k)),
  tabs: () => TxBook.ORDER.filter(t => TxLog._has(TxLog.TAB_PERM[t])),
  /* «خارج» فى تحصيل ودفع = سداد موردين ← محتاج صلاحية الموردين */
  _subAllowed: () => (Auth.isAdmin() || Auth.hasPerm('manageSuppliers')) ? null : 'in',

  /* 🔒 الخصوصية: الشخص المخفى تماماً مابيظهرش لغير المدير، واللى حسابه مخفى رصيده مابيظهرش */
  _priv: () => typeof Privacy !== 'undefined' && !Auth.isAdmin() && Privacy.active(),
  _visible: (r) => !r.partyId || !TxLog._priv() || Privacy.visible(Privacy.byId(r.partyId) || {}),
  _canBal: (id) => !TxLog._priv() || Privacy.canSeeBalance(Privacy.byId(id) || {}),

  /* ---------- 📅 الفترة ---------- */
  _uid: () => (Auth.user && Auth.user.id) || Auth.role || 'u',
  _prefKey: () => 'txlog_pref_' + TxLog._uid(),
  _shiftsOn: () => typeof Shifts !== 'undefined' && Shifts.required(),
  _curShift: () => (typeof Shifts !== 'undefined' && Shifts.current) ? Shifts.current() : null,
  _defaultPreset: () => {
    let saved = null; try { saved = localStorage.getItem(TxLog._prefKey()); } catch (_) {}
    if (saved === 'shift' && !TxLog._shiftsOn()) saved = null;
    if (saved && (saved === 'shift' || saved === 'custom' || TxBook.PRESETS[saved])) return saved;
    return TxLog._shiftsOn() && TxLog._curShift() ? 'shift' : 'today';
  },
  _savePreset: (p) => { try { localStorage.setItem(TxLog._prefKey(), p); } catch (_) {} },

  /* الكاشير: ورديته بس (أو النهارده لو الورديات مقفولة) */
  _locked: () => Auth.isCashier && Auth.isCashier(),

  range: () => {
    const st = TxLog.st;
    if (TxLog._locked()) {
      if (TxLog._shiftsOn()) return { fn: TxBook.shiftRange(TxLog._curShift()), label: 'ورديتك', many: false, empty: !TxLog._curShift() };
      const t = Core.todayLocal(); return { fn: TxBook.between(t, t), label: 'النهارده', many: false };
    }
    if (st.preset === 'shift') {
      const sh = TxLog._curShift();
      return { fn: TxBook.shiftRange(sh), label: sh ? `الوردية الحالية (${sh.userName || ''})` : 'الوردية الحالية', many: false, empty: !sh };
    }
    if (st.preset === 'custom') return { fn: TxBook.between(st.from, st.to), label: `من ${st.from || '…'} لـ ${st.to || '…'}`, many: st.from !== st.to };
    const P = TxBook.PRESETS[st.preset] || TxBook.PRESETS.today;
    const [a, b] = P.range(); st.from = a; st.to = b;
    return { fn: TxBook.between(a, b), label: P.label, many: a !== b };
  },

  /* ---------- 🖥️ الصفحة ---------- */
  active: () => !!document.querySelector('#page-txlog.active'),
  render: () => {
    const el = document.getElementById('page-txlog'); if (!el) return;
    const st = TxLog.st;
    if (!st.preset) st.preset = TxLog._defaultPreset();
    TxLog.range();   // بيظبط from و to قبل ما خانات التاريخ تترسم
    const tabs = TxLog.tabs();
    if (st.tab !== 'all' && !tabs.includes(st.tab)) st.tab = 'all';
    const locked = TxLog._locked();
    const chips = Object.entries(TxBook.PRESETS).map(([k, p]) => [k, p.label]);
    if (TxLog._shiftsOn()) chips.splice(0, 0, ['shift', 'الوردية الحالية']);
    chips.push(['custom', 'فترة مخصوصة']);
    el.innerHTML = `
      <div class="txl-head">
        <div><h1>📒 سجل الحركات</h1><div class="txl-sub">كل اللى حصل فى المعرض فى مكان واحد — دوّر بأى حاجة وافتح أى حركة</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-secondary" onclick="TxLog.printList()">🖨️ طباعة الكشف</button>
          ${Auth.isAdmin() ? `<button class="btn btn-secondary" onclick="TxLog.excel()" title="الجدول اللى قدامك بالفلتر والبحث ← ملف بيتفتح على Excel">📤 Excel</button>` : ''}
        </div>
      </div>
      <div class="txl-tabs" id="txl_tabs"></div>
      <div class="card" style="padding:12px 14px;">
        <div class="txl-bar">
          <div><label class="form-label">🔎 بحث — اسم، موبايل، صنف، مبلغ، أو رقم الفاتورة</label>
            <input id="txl_q" class="form-input" placeholder="اكتب أى حاجة…" value="${UI.esc(st.q)}" oninput="TxLog.search(this.value)" autocomplete="off"></div>
          ${locked ? `<div style="grid-column:span 2;align-self:center;" class="txl-muted">🔒 ${TxLog._shiftsOn() ? 'بتشوف حركات ورديتك بس' : 'بتشوف حركات النهارده بس'}</div>` : `
          <div><label class="form-label">من يوم</label><input id="txl_from" type="date" class="form-input" value="${UI.esc(st.from)}" onchange="TxLog.setDates()"></div>
          <div><label class="form-label">ليوم</label><input id="txl_to" type="date" class="form-input" value="${UI.esc(st.to)}" onchange="TxLog.setDates()"></div>`}
          <div><label class="form-label">طريقة الدفع</label><select id="txl_m" class="form-select" onchange="TxLog.setMethod(this.value)">
            <option value="">الكل</option>${PayMethods.all().filter(m => m.active || st.method === m.id).map(m => `<option value="${UI.esc(m.id)}" ${st.method === m.id ? 'selected' : ''}>${UI.esc(PayMethods.shortName(m.id))}</option>`).join('')}
            ${PayMethods.externalEnabled() ? `<option value="external" ${st.method === 'external' ? 'selected' : ''}>دفع خارجى</option>` : ''}</select></div>
        </div>
        ${locked ? '' : `<div class="txl-chips">${chips.map(([k, l]) => `<button class="txl-chip ${st.preset === k ? 'on' : ''}" onclick="TxLog.setPreset('${k}')">${l}</button>`).join('')}</div>`}
      </div>
      <div id="txl_sub"></div>
      <div class="txl-kpis" id="txl_kpis"></div>
      <div id="txl_body"></div>`;
    TxLog.update();
    TxLog._watch();
  },

  /* بيرسم التبويبات والأرقام والجدول بس (البحث مابيفقدش مكانه) */
  update: () => {
    if (!document.getElementById('txl_body')) return;
    const st = TxLog.st, R = TxLog.range(), tabs = TxLog.tabs();
    const subLock = TxLog._subAllowed();
    const base = TxBook.rows({ types: tabs, inRange: R.fn, q: st.q, method: st.method }).filter(r => !(r.t === 'pay' && subLock && r.sub !== subLock)).filter(TxLog._visible);
    const cnt = TxBook.counts(base);
    document.getElementById('txl_tabs').innerHTML = [['all', '📋 الكل']].concat(tabs.map(t => [t, `${TxBook.TYPES[t].icon} ${TxBook.TYPES[t].label}`]))
      .map(([k, l]) => `<button class="txl-tab ${st.tab === k ? 'on' : ''}" onclick="TxLog.setTab('${k}')">${l} <small>${cnt[k] || 0}</small></button>`).join('');
    const sub = st.tab === 'pay' && !subLock
      ? `<div class="txl-chips" style="margin:10px 0 0;">${[['', 'الكل'], ['in', '⬇️ داخل من العملاء'], ['out', '⬆️ خارج للموردين وغيرهم']].map(([k, l]) => `<button class="txl-chip ${st.sub === k ? 'on' : ''}" onclick="TxLog.setSub('${k}')">${l}</button>`).join('')}</div>`
      : st.tab === 'dep' ? `<div class="txl-chips" style="margin:10px 0 0;">${[['', 'الكل']].concat(['owner', 'open', 'income', 'other', 'none'].filter(k => k !== 'other' || base.some(r => r.t === 'dep' && r.sub === 'other')).map(k => [k, `${Deposits.icon(k)} ${Deposits.label(k)}`])).map(([k, l]) => `<button class="txl-chip ${st.sub === k ? 'on' : ''}" onclick="TxLog.setSub('${k}')">${l}</button>`).join('')}</div>` : '';
    document.getElementById('txl_sub').innerHTML = sub;
    let rows = st.tab === 'all' ? base : base.filter(r => r.t === st.tab);
    if ((st.tab === 'pay' || st.tab === 'dep') && st.sub) rows = rows.filter(r => r.sub === st.sub);
    TxLog._rows = rows;

    // 🔢 الأرقام من المصادر المركزية (للفترة كلها — مش للبحث)
    const showMoney = Auth.isAdmin() || Auth.hasPerm('viewSalesTotal') || Auth.hasPerm('viewReports') || st.tab !== 'all';
    let k = [];
    if (!R.empty && showMoney && !(TxLog._locked() && st.tab === 'all')) k = TxBook.kpis(st.tab, R.fn);
    if (st.tab === 'pay' && subLock) k = k.filter(x => x.k === 'in');
    document.getElementById('txl_kpis').innerHTML = k.map(x => `<div class="txl-kpi"><small>${UI.esc(x.label)}</small><b class="${x.tone || ''}">${x.plain ? x.v : UI.esc(Explain.money(x.v))}</b></div>`).join('');

    const body = document.getElementById('txl_body');
    if (R.empty) { body.innerHTML = `<div class="card text-center" style="padding:30px;">🕒 مفيش وردية مفتوحة دلوقتى — افتح الوردية الأول عشان تشوف حركاتها</div>`; return; }
    if (!rows.length) { body.innerHTML = `<div class="card text-center" style="padding:30px;color:var(--text-secondary);">مفيش حركات ${st.q ? 'بالبحث ده ' : ''}فى «${UI.esc(R.label)}»</div>`; return; }
    body.innerHTML = TxLog._personLine(rows) + TxLog.tableHTML(rows.slice(0, st.limit), R.many || !!st.q) +
      (rows.length > st.limit ? `<div class="txl-more"><button class="btn btn-secondary" onclick="TxLog.more()">اعرض أكتر (${rows.length - st.limit} كمان)</button></div>` : '') +
      (st.tab === 'tr' || st.tab === 'pay' || st.tab === 'dep' ? `<div class="txl-note">💡 «⛔ إلغاء بحركة عكسية» بدل التعديل: الحركة القديمة بتفضل ظاهرة ومشطوبة وبتتعمل حركة عكسها — زى البنوك بالظبط.</div>` : '');
  },

  /* لو البحث برقم موبايل أو اسم لشخص واحد ← رصيده وزرار صفحته */
  _personLine: (rows) => {
    if (!TxLog.st.q) return '';
    const ids = [...new Set(rows.map(r => r.partyId).filter(Boolean))];
    if (ids.length !== 1) return '';
    const p = TxBook._name(ids[0]); if (!p) return '';
    const bal = TxLog._canBal(p.id) ? Person.balText(Balances.of(p.id)) : '';
    return `<div class="txl-muted" style="margin:0 0 8px;font-size:13px;">لقينا <b>${rows.length} حركة</b> لـ <b>${UI.esc(p.name)}</b>${bal ? ` • حسابه دلوقتى: <b>${UI.esc(bal)}</b>` : ''}
      <button class="txl-ib" style="margin-inline-start:6px;" onclick="Person.open(${p.id})">👤 صفحته</button></div>`;
  },

  _time: (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const h = d.getHours(); return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`; },
  _hl: (txt) => {
    const s = UI.esc(txt || ''), q = TxLog.st.q.trim();
    if (!q || q.length < 2) return s;
    const w = UI.esc(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try { return s.replace(new RegExp(w, 'g'), m => `<span class="txl-hl">${m}</span>`); } catch (_) { return s; }
  },
  _status: (r) => {
    if (r.cancelled) return `<span class="txl-due">❌ اتلغت</span>`;
    if (r.t === 'sale') return r.left > 0.009 ? `<span class="txl-due">متبقى عليه ${UI.esc(Explain.money(r.left))}</span>` : `<span class="txl-ok">خالص</span>`;
    if (r.t === 'pay') return r.sub === 'in' ? `<span class="txl-ok">⬇️ داخل</span>` : `<span class="txl-due">⬆️ خارج</span>`;
    return '';
  },

  /* ---------- الزراير جنب كل حركة ---------- */
  /* 📨 V20.6: ليها ورقة ← رسالة نصية أو PDF (أو زرار واحد لو الاختيارين مقفولين) */
  _waActs: (a, r, label) => SendKit.both()
    ? a.push(['💬', `رسالة واتساب — ${label}`, `TxLog.wa('${r.key}','text')`], ['📄', `PDF واتساب — ${label}`, `TxLog.wa('${r.key}','pdf')`])
    : a.push(['📲', label, `TxLog.wa('${r.key}')`]),
  actions: (r) => {
    const a = [['👁', 'فتح', `TxLog.open('${r.key}')`]];
    const S = Core.get();
    if (r.cancelled) return a;
    if (r.t === 'sale') {
      const v = (S.invoices || []).find(x => x.id === r.id);
      if (typeof InvEditUI !== 'undefined' && InvEditUI.can() && v && !v.exchangeId) a.push(['✏️', 'تعديل الفاتورة', `TxLog.edit('${r.key}')`]);
      if (Auth.hasPerm('returns') || Auth.isAdmin()) a.push(['↩️', 'مرتجع منها', `TxLog.ret('${r.key}')`]);
      TxLog._waActs(a, r, 'ابعتها واتساب');
    } else if (r.t === 'ret') {
      TxLog._waActs(a, r, 'إيصال المرتجع واتساب');
    } else if (r.t === 'pur') {
      if (r.sub === 'buy' && typeof PurchaseReturn !== 'undefined' && TxLog._has(['manageSuppliers'])) a.push(['↩️', 'مرتجع شراء منها', `TxLog.ret('${r.key}')`]);
      if (r.partyId) a.push(['📲', 'واتساب للمورد', `TxLog.wa('${r.key}')`]);
    } else if (r.t === 'pay') {
      if (r.partyId && r.sub === 'in' && r.src === 'contact') TxLog._waActs(a, r, 'إيصال واتساب');
      else if (r.partyId) a.push(['📲', 'واتساب', `TxLog.wa('${r.key}')`]);
      if (TxLog.canCancel(r)) a.push(['⛔', 'إلغاء بحركة عكسية — بكود المدير', `TxLog.cancel('${r.key}')`]);
    } else if (r.t === 'tr') {
      if (TxLog.canCancel(r)) a.push(['⛔', 'إلغاء بحركة عكسية — بكود المدير', `TxLog.cancel('${r.key}')`]);
    } else if (r.t === 'dep') {
      if (r.sub === 'none' && Auth.isAdmin()) a.push(['🏷️', 'حدّد البند', `TxLog.depKind(${r.id})`]);
      if (TxLog.canCancel(r)) a.push(['⛔', 'إلغاء بحركة عكسية — بكود المدير', `TxLog.cancel('${r.key}')`]);
    } else if (r.t === 'exp') {
      if (TxLog._has(['manageExpenses']) && typeof ExpensesModule !== 'undefined') {
        a.push(['✏️', 'تعديل المصروف', `TxLog.edit('${r.key}')`]);
        a.push(['🗑️', 'حذف المصروف (المبلغ بيرجع للحساب) — بكود المدير', `TxLog.del('${r.key}')`]);
      }
    }
    a.push(['🖨️', 'طباعة', `TxLog.print('${r.key}')`]);
    return a;
  },
  canCancel: (r) => {
    if (r.cancelled) return false;
    if (r.t === 'pay') {
      if (typeof Person === 'undefined') return false;
      const e = Person._entry(r.key);
      return !!e && Person.canEdit(e) && TxLog._has(r.sub === 'in' ? ['collectDebt'] : ['manageSuppliers']);
    }
    if (r.t === 'tr' || r.t === 'dep') return TxLog._has(['manageExpenses']);
    return false;
  },

  tableHTML: (rows, grouped) => {
    let lastDay = '';
    const out = rows.map(r => {
      const T = TxBook.TYPES[r.t];
      const day = TxBook.day(r.date);
      let g = '';
      if (grouped && day !== lastDay) { lastDay = day; g = `<tr class="txl-grp"><td colspan="8">${day === Core.todayLocal() ? 'النهارده — ' : ''}${UI.esc(Explain.date(r.date))}</td></tr>`; }
      const tags = (r.tags || []).filter(t => !['داخل', 'خارج'].includes(t)).map(t => `<span class="txl-mini">${UI.esc(t)}</span>`).join('');
      const acts = TxLog.actions(r).map(([i, t, fn]) => `<button class="txl-ib" title="${UI.esc(t)}" onclick="event.stopPropagation();${fn}">${i}</button>`).join('');
      return g + `<tr class="txl-row ${r.cancelled ? 'txl-x' : ''}" onclick="TxLog.open('${r.key}')">
        <td><span class="txl-tag txl-t-${r.t}">${T.icon} ${UI.esc(r.sub === 'pret' ? 'مرتجع شراء' : T.label)}</span></td>
        <td><b>${UI.esc(r.t === 'sale' ? '#' + r.no : r.no)}</b></td>
        <td class="txl-muted" style="white-space:nowrap;">${TxLog._time(r.date)}</td>
        <td>${r.party ? `<b>${TxLog._hl(r.party)}</b>` : ''}${r.phone ? `<div class="txl-muted">${TxLog._hl(r.phone)}</div>` : ''}</td>
        <td class="txl-desc">${TxLog._hl(r.desc)}${tags}</td>
        <td style="white-space:nowrap;"><b>${UI.esc(Explain.money(r.amount))}</b></td>
        <td><div class="txl-muted">${UI.esc(r.method || '')}</div>${TxLog._status(r)}</td>
        <td><div class="txl-acts">${acts}</div></td></tr>`;
    }).join('');
    return `<div class="card" style="padding:0;overflow:auto;max-height:66vh;"><table class="txl"><thead><tr>
      <th>النوع</th><th>الرقم</th><th>الوقت</th><th>الاسم</th><th>البيان</th><th>المبلغ</th><th>الدفع والحالة</th><th></th></tr></thead><tbody>${out}</tbody></table></div>`;
  },

  /* ---------- 🎛️ الفلاتر ---------- */
  setTab: (t) => { TxLog.st.tab = t; TxLog.st.sub = ''; TxLog.st.limit = 300; TxLog.update(); },
  setSub: (s) => { TxLog.st.sub = s; TxLog.update(); },
  setMethod: (m) => { TxLog.st.method = m; TxLog.update(); },
  search: (v) => { TxLog.st.q = v; TxLog.st.limit = 300; clearTimeout(TxLog._qT); TxLog._qT = setTimeout(TxLog.update, 180); },
  more: () => { TxLog.st.limit += 300; TxLog.update(); },
  setPreset: (p) => {
    TxLog.st.preset = p; TxLog.st.limit = 300; TxLog._savePreset(p);
    if (p === 'custom' && !TxLog.st.from) { const t = Core.todayLocal(); TxLog.st.from = t; TxLog.st.to = t; }
    TxLog.render();
  },
  setDates: () => {
    const a = document.getElementById('txl_from')?.value || '', b = document.getElementById('txl_to')?.value || '';
    TxLog.st.from = a; TxLog.st.to = b && a && b < a ? a : b; TxLog.st.preset = 'custom'; TxLog._savePreset('custom');
    TxLog.render();
  },

  /* 🔄 لو حصلت حركة جديدة (من هنا أو من شاشة تانية أو طلب من الموبايل) الجدول بيتحدّث لوحده — مع كل حفظ */
  _watch: () => {
    if (TxLog._hooked || !Core.onSave) return;
    TxLog._hooked = true;
    Core.onSave(() => { if (!TxLog.active()) return; clearTimeout(TxLog._timer); TxLog._timer = setTimeout(TxLog.refresh, 250); });
  },
  refresh: () => { if (TxLog.active()) { TxLog.update(); TxLog._repaintDrawer(); } },

  /* ---------- 🔍 فتح حركة ---------- */
  _row: (key) => (TxLog._rows || []).find(r => r.key === key) || TxBook.rows({ types: [String(key).split(':')[0] === 'contact' || String(key).split(':')[0] === 'supplier' ? 'pay' : String(key).split(':')[0] === 'pret' ? 'pur' : String(key).split(':')[0]] }).find(r => r.key === key),
  _openKey: null,
  closeDrawer: () => { document.getElementById('txlDrawerPanel')?.remove(); TxLog._openKey = null; },
  _repaintDrawer: () => { if (TxLog._openKey && document.getElementById('txlDrawerPanel')) TxLog.open(TxLog._openKey); },
  _dl: (k, v, cls) => v === '' || v == null ? '' : `<div class="txl-dl"><span>${k}</span><b class="${cls || ''}">${v}</b></div>`,
  open: (key) => {
    const r = TxLog._row(key); if (!r) return UI.toast('الحركة مش موجودة', 'error');
    const S = Core.get(), M = (n) => UI.esc(Explain.money(n)), T = TxBook.TYPES[r.t];
    let body = '';
    if (r.t === 'sale') {
      const raw = (S.invoices || []).find(x => x.id === r.id), v = InvoiceBook.view(raw);
      const rets = (S.returns || []).filter(x => x.invoiceId === r.id);
      body = TxLog._dl('العميل', UI.esc(r.party + (r.phone ? ' — ' + r.phone : ''))) +
        `<div class="card" style="padding:8px 10px;margin:10px 0;">${Bundles.view(v.items).map(l => TxLog._dl(`${UI.esc(l.name)}${Bundles.subHTML(l)} × ${UI.esc(Explain.qty(l.qty))} ${UI.esc(Explain.unitOf(l))}`, M((parseFloat(l.qty) || 0) * (parseFloat(l.sellPrice) || 0)))).join('')}</div>` +
        TxLog._dl('الإجمالى', M(v.total)) +
        TxLog._dl(`المدفوع${r.method ? ' — ' + UI.esc(r.method) : ''}`, M(v.paid || 0), 'txl-ok') +
        TxLog._dl('باقى الفاتورة', r.left > 0.009 ? `متبقى عليه ${M(r.left)}` : 'خالص', r.left > 0.009 ? 'txl-due' : 'txl-ok') +
        (r.partyId && TxLog._canBal(r.partyId) ? TxLog._dl('رصيد حسابه كله', UI.esc(Person.balText(Balances.of(r.partyId)))) : '') +
        `<div class="txl-note">🔗 ${rets.length ? 'مرتجعات عليها: ' + rets.map(x => `<a href="#" onclick="event.preventDefault();TxLog.open('ret:${x.id}')">رقم ${x.id} (${M(x.amount)})</a>`).join('، ') : 'مفيش مرتجع على الفاتورة دى'}${v.edited ? ` • ✏️ اتعدّلت ${v.editCount || ''} مرة` : ''}</div>`;
    } else if (r.t === 'ret') {
      const x = (S.returns || []).find(z => z.id === r.id);
      body = TxLog._dl('العميل', UI.esc(r.party + (r.phone ? ' — ' + r.phone : ''))) +
        TxLog._dl('من فاتورة', x.invoiceId ? `<a href="#" onclick="event.preventDefault();TxLog.open('sale:${x.invoiceId}')">#${x.invoiceId}</a>` : '') +
        `<div class="card" style="padding:8px 10px;margin:10px 0;">${Bundles.view(x.items).map(l => TxLog._dl(`${UI.esc(l.name)}${Bundles.subHTML(l)} × ${UI.esc(Explain.qty(l.qty))}`, M((parseFloat(l.qty) || 0) * (parseFloat(l.sellPrice || l.price) || 0)))).join('')}</div>` +
        TxLog._dl('القيمة', M(r.amount)) + TxLog._dl('الفلوس', UI.esc(r.method)) + TxLog._dl('رجع المخزن', x.restock === false ? 'لأ (تالف)' : 'آه') +
        TxLog._dl('السبب', UI.esc(x.reason || '')) + TxLog._dl('📝 ملاحظة', UI.esc(x.note || ''));
    } else if (r.t === 'pur') {
      const x = r.sub === 'pret' ? (S.purchaseReturns || []).find(z => z.id === r.id) : (S.supplies || []).find(z => z.id === r.id);
      const bal = r.partyId && TxLog._canBal(r.partyId) ? Balances.of(r.partyId) : null;
      body = TxLog._dl('المورد', UI.esc(r.party + (r.phone ? ' — ' + r.phone : ''))) +
        `<div class="card" style="padding:8px 10px;margin:10px 0;">${(x.items || []).map(l => TxLog._dl(`${UI.esc(l.name)} × ${UI.esc(Explain.qty(l.qty))} ${UI.esc(l.unit || '')}`, M((parseFloat(l.qty) || 0) * (parseFloat(l.buyPrice || l.price) || 0)))).join('')}</div>` +
        TxLog._dl('الإجمالى', M(r.amount)) + TxLog._dl('الدفع', UI.esc(r.method)) +
        (r.sub === 'pret' && x.supplyId ? TxLog._dl('من فاتورة شراء', `<a href="#" onclick="event.preventDefault();TxLog.open('pur:${x.supplyId}')">#${x.supplyId}</a>`) : '') +
        (bal != null ? TxLog._dl('حسابه دلوقتى', UI.esc(Person.balText(bal))) : '') +
        TxLog._dl('📝 ملاحظة', UI.esc(x.note || ''));
    } else if (r.t === 'pay') {
      const e = Person._entry(r.key);
      body = TxLog._dl(r.sub === 'in' ? 'من' : 'لـ', UI.esc(r.party + (r.phone ? ' — ' + r.phone : ''))) + TxLog._dl('الحركة', UI.esc(r.desc)) +
        TxLog._dl('المبلغ', M(r.amount), r.sub === 'in' ? 'txl-ok' : 'txl-due') + TxLog._dl('الطريقة', UI.esc(r.method || '—')) +
        TxLog._dl('سجّلها', UI.esc(r.by || '')) + TxLog._dl('📝 ملاحظة', UI.esc(r.note || '')) +
        (r.partyId && TxLog._canBal(r.partyId) ? TxLog._dl('حسابه دلوقتى', UI.esc(Person.balText(Balances.of(r.partyId)))) : '') +
        (r.cancelled ? `<div class="txl-note" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">❌ اتلغت ${UI.esc(Explain.dateTime(r.cancelled.at))} — ${UI.esc(r.cancelled.by || '')} — السبب: ${UI.esc(r.cancelled.reason || '')}</div>` : '') +
        (e && Person._locked(e) ? `<div class="txl-note">🔗 ${UI.esc(Person._locked(e))}</div>` : '');
    } else if (r.t === 'tr') {
      const P = PayMethods.transferParts(r.id);
      body = TxLog._dl('من', UI.esc(PayMethods.shortName(r.fromId))) + TxLog._dl('لـ', UI.esc(r.toId ? PayMethods.shortName(r.toId) : '؟')) +
        TxLog._dl('المبلغ', M(r.amount)) + TxLog._dl('الرسوم', r.fee ? M(r.fee) + ' (اتسجّلت مصروف)' : 'مفيش') + TxLog._dl('البيان', UI.esc(r.desc)) +
        (P && P.out.cancelled ? `<div class="txl-note" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">❌ اتلغى ${UI.esc(Explain.dateTime(P.out.cancelled.at))} — ${UI.esc(P.out.cancelled.by || '')} — السبب: ${UI.esc(P.out.cancelled.reason || '')}${P.out.cancelled.feeRefunded ? ` • الرسوم ${M(P.out.cancelled.feeRefunded)} رجعت` : ''}</div>` : '');
    } else if (r.t === 'dep') {
      body = TxLog._dl('البند', UI.esc(`${Deposits.icon(r.sub)} ${Deposits.label(r.sub)}`)) + TxLog._dl('المبلغ', M(r.amount), 'txl-ok') +
        TxLog._dl('دخل فى', UI.esc(r.method)) + TxLog._dl('📝 البيان', UI.esc(r.note || '')) +
        (r.sub === 'none' ? `<div class="txl-note">الإيداع ده مالوش بند، فمش محسوب فى رأس المال ولا الربح.${Auth.isAdmin() ? ' دوس «🏷️ حدّد البند».' : ''}</div>` : `<div class="txl-note">${UI.esc(Deposits.KINDS[r.sub].hint)}</div>`) +
        (r.cancelled ? `<div class="txl-note" style="background:#fef2f2;border-color:#fecaca;color:#991b1b;">❌ اتلغى ${r.cancelled.at ? UI.esc(Explain.dateTime(r.cancelled.at)) + ' — ' : ''}${UI.esc(r.cancelled.by || '')} — السبب: ${UI.esc(r.cancelled.reason || '')}</div>` : '');
    } else if (r.t === 'exp') {
      const x = (S.expenses || []).find(z => z.id === r.id) || {};
      body = TxLog._dl('البند', UI.esc(x.kind === 'personal' ? 'مسحوبات صاحب المعرض' : (x.bucket || ''))) + TxLog._dl('السبب', UI.esc(x.reason || '')) +
        TxLog._dl('لمين', UI.esc(x.payee || '')) + TxLog._dl('المبلغ', M(r.amount), 'txl-due') + TxLog._dl('اتدفع من', UI.esc(r.method));
    }
    const acts = TxLog.actions(r).filter(a => a[0] !== '👁');
    const btn = (a, i) => `<button class="btn ${a[0] === '⛔' || a[0] === '🗑️' || a[0] === '↩️' ? 'btn-danger' : a[0] === '📲' || a[0] === '💬' ? 'btn-success' : a[0] === '✏️' ? 'btn-primary' : 'btn-secondary'} ${acts.length % 2 && i === acts.length - 1 ? 'wide' : ''}" onclick="${a[2]}">${a[0]} ${UI.esc(a[1].split(' — ')[0])}</button>`;
    const extra = (r.t === 'sale' && !r.cancelled && r.left > 0.009 && r.partyId && Auth.hasPerm('collectDebt') && typeof CRMModule !== 'undefined')
      ? `<button class="btn btn-secondary wide" onclick="TxLog.closeDrawer();CRMModule.openCollect(${r.partyId})">💵 تحصيل باقى الفاتورة</button>` : '';
    TxLog.closeDrawer();
    const wrap = document.createElement('div');
    wrap.id = 'txlDrawerPanel';
    wrap.innerHTML = `<div class="txl-dim" onclick="TxLog.closeDrawer()"></div>
      <div class="txl-drawer" role="dialog" aria-label="تفاصيل الحركة">
        <div class="txl-dbody">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;"><h2>${T.icon} ${UI.esc(r.sub === 'pret' ? 'مرتجع شراء' : r.t === 'sale' ? 'فاتورة بيع' : r.t === 'pur' ? 'فاتورة شراء' : T.label)} ${UI.esc(r.t === 'sale' ? '#' + r.no : r.no)}</h2>
            <button class="txl-ib" data-esc onclick="TxLog.closeDrawer()">✕</button></div>
          <div class="txl-muted" style="margin:4px 0 10px;">${UI.esc(Explain.dateTime(r.date))}${r.by ? ' • ' + UI.esc(r.by) : ''}${(r.tags || []).length ? ' • ' + r.tags.map(UI.esc).join(' • ') : ''}</div>
          ${body}
        </div>
        ${acts.length || extra ? `<div class="txl-dfoot">${acts.map(btn).join('')}${extra}</div>` : ''}
      </div>`;
    document.body.appendChild(wrap);
    // شريط الفترة التجريبية فوق؟ النافذة تبدأ تحته
    const bar = document.getElementById('scBanner');
    if (bar && bar.offsetHeight) wrap.querySelector('.txl-drawer').style.top = bar.offsetHeight + 'px';
    TxLog._openKey = key;
  },

  /* ---------- ✋ الأفعال (كلها بتنادى الدوال الأصلية — مفيش منطق فلوس هنا) ---------- */
  _split: (key) => { const [t, id] = String(key).split(':'); return { t, id: parseInt(id) }; },
  edit: (key) => {
    const { t, id } = TxLog._split(key); TxLog.closeDrawer();
    if (t === 'sale') return InvEditUI.open(id);
    if (t === 'exp') return ExpensesModule.openEdit(id);
  },
  del: async (key) => {
    const { t, id } = TxLog._split(key); if (t !== 'exp') return;
    TxLog.closeDrawer();
    await ExpensesModule.del(id);
    TxLog.refresh();
  },
  ret: (key) => {
    const { t, id } = TxLog._split(key); TxLog.closeDrawer();
    if (t === 'sale') { App.renderPage('sales'); return SalesModule.findReturn(id); }
    if (t === 'pur') { const x = (Core.get().supplies || []).find(s => s.id === id); if (x) return PurchaseReturn.open(x.supplierId, x.id); }
  },
  wa: (key, format) => {
    const r = TxLog._row(key); if (!r) return;
    if (r.t === 'sale') return SalesModule.waInvoice(r.id, format);
    if (r.t === 'ret') return SalesModule.waReturn(r.id, format);
    if (r.t === 'pay' && r.sub === 'in' && r.src === 'contact' && typeof CRMModule !== 'undefined') return CRMModule.waReceipt(r.partyId, r.amount, r.method, format, r.key);
    if (r.partyId) return UI.waMenu(r.partyId);
  },
  cancel: (key) => {
    const r = TxLog._row(key); if (!r) return;
    if (r.t === 'pay') { TxLog.closeDrawer(); return Person.cancelDialog(key); }   // نفس الإلغاء بتاع صفحة العميل (بيظبط الكشف والخزنة وباقى الفاتورة)
    if (r.t === 'tr') return TxLog._trCancelDialog(r);
    if (r.t === 'dep') return TxLog._depCancelDialog(r);
  },

  /* ---------- ➕ V20.6: الإيداع (الإلغاء وتحديد البند) — الحساب كله فى Deposits ---------- */
  _depCancelDialog: (r) => {
    TxLog.closeDrawer();
    AcModal.open('txlDepModal', {
      title: '⛔ إلغاء الإيداع ده؟',
      body: `<div class="ac-q blue"><b>${UI.esc(r.desc)}</b><div class="ac-note">${UI.esc(Explain.dateTime(r.date))} • ${UI.esc(Explain.money(r.amount))} • ${UI.esc(r.method)}</div></div>
        <div class="ac-note">الإيداع مش هيتمسح: هيفضل ظاهر ومشطوب، والفلوس تخرج من ${UI.esc(r.method)} بحركة عكسه، وكل رقم اتأثر بيه يرجع زى ما كان.</div>
        <label class="ac-lbl">السبب (إجبارى)</label><input id="txl_dreason" class="form-input" placeholder="مثلاً: اتسجّل مرتين">`,
      foot: `<button class="btn btn-danger main" onclick="TxLog._doDepCancel(${r.id})">🔑 إلغاء بكود المدير</button><button class="btn btn-secondary" onclick="AcModal.close('txlDepModal')">رجوع</button>`
    });
    setTimeout(() => document.getElementById('txl_dreason')?.focus(), 50);
  },
  _doDepCancel: async (id) => {
    const reason = AcModal.val('txl_dreason').trim();
    if (!reason) return UI.toast('اكتب السبب', 'error');
    if (!(await Auth.gate(`إلغاء إيداع — ${reason}`, { always: true }))) return;
    const res = Deposits.reverse(id, reason);
    if (!res.ok) return UI.toast(res.msg, 'error');
    AcModal.close('txlDepModal');
    UI.toast('✅ الإيداع اتلغى بحركة عكسية', 'success');
    TxLog.refresh();
  },
  depKind: (id) => {
    const r = TxLog._row('dep:' + id); if (!r) return;
    TxLog.closeDrawer();
    AcModal.open('txlDepKindModal', {
      title: '🏷️ الإيداع ده كان إيه؟',
      body: `<div class="ac-q blue"><b>${UI.esc(Explain.money(r.amount))} • ${UI.esc(r.method)}</b><div class="ac-note">${UI.esc(Explain.dateTime(r.date))}${r.desc ? ' • ' + UI.esc(r.desc) : ''}</div></div>
        <input type="hidden" id="txl_dkind" value="">
        ${AcModal.pills('txdk', Deposits.OLD.map(k => [k, `${Deposits.icon(k)} ${Deposits.label(k)}`]), '', 'TxLog._depPill')}
        <div class="ac-note" id="txl_dhint">اختار البند. المبلغ والتاريخ ورصيد الخزنة مش هيتغيّروا.</div>
        <div class="ac-note">كانت سلفة أو أمانة من حد؟ الغى الإيداع ده وسجّله تانى «🤝 فلوس لازم ترجع» باسم صاحبها.</div>`,
      foot: `<button class="btn btn-success main" onclick="TxLog._doDepKind(${id})">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('txlDepKindModal')">رجوع</button>`
    });
  },
  _depPill: (name, v) => {
    const h = document.getElementById('txl_dkind'); if (h) h.value = v;
    document.querySelectorAll(`[data-pill="${name}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === v));
    const n = document.getElementById('txl_dhint'); if (n) n.textContent = Deposits.KINDS[v].hint + (v === 'income' ? ' ربح الشهر اللى الإيداع اتسجّل فيه هيزيد.' : '');
  },
  _doDepKind: (id) => {
    if (!Auth.isAdmin()) return UI.toast('تحديد البند للمدير بس', 'error');
    const k = AcModal.val('txl_dkind');
    if (!k) return UI.toast('اختار البند', 'error');
    const res = Deposits.classify(id, k);
    if (!res.ok) return UI.toast(res.msg, 'error');
    AcModal.close('txlDepKindModal');
    UI.toast('✅ البند اتحفظ', 'success');
    TxLog.refresh();
  },
  /* من كارت صاحب المعرض: كل الإيداعات (kind = 'none' ← اللى محتاجة بند من أول يوم) */
  openDeposits: (kind) => {
    const st = TxLog.st;
    if (!st.preset) st.preset = TxLog._defaultPreset();
    st.tab = 'dep'; st.sub = kind || ''; st.q = ''; st.method = ''; st.limit = 300;
    if (kind === 'none') { const d = Deposits.live().filter(m => Deposits.kindOf(m) === 'none').map(m => Core.localDate(m.date)).sort()[0]; st.preset = 'custom'; st.from = d || Core.todayLocal(); st.to = Core.todayLocal(); }
    else st.preset = 'month';
    App.renderPage('txlog'); TxLog.render();
  },
  _trCancelDialog: (r) => {
    TxLog.closeDrawer();
    document.getElementById('txlTrModal')?.remove();
    const m = document.createElement('div');
    m.id = 'txlTrModal'; m.className = 'modal-overlay'; m.style.zIndex = '9990';
    m.innerHTML = `<div class="login-card" style="max-width:460px;width:min(460px,94vw);text-align:right;">
      <div style="text-align:center;font-size:36px;">⛔</div>
      <h3 style="text-align:center;font-weight:900;font-size:18px;margin:4px 0 8px;">إلغاء التحويل ده؟</h3>
      <div style="background:var(--bg-elevated);border-radius:10px;padding:10px;font-size:13.5px;line-height:1.9;margin-bottom:10px;">
        <b>${UI.esc(r.desc)}</b><br>${UI.esc(Explain.dateTime(r.date))} — المبلغ: <b>${UI.esc(Explain.money(r.amount))}</b></div>
      <div style="font-size:12.5px;color:var(--text-secondary);line-height:1.8;margin-bottom:8px;">التحويل مش هيتمسح — هيتعمل تحويل عكسه باسمك والسبب: الفلوس هتطلع من ${UI.esc(r.toId ? PayMethods.shortName(r.toId) : '')} وترجع لـ ${UI.esc(PayMethods.shortName(r.fromId))}.</div>
      ${r.fee ? `<label style="display:flex;gap:8px;align-items:center;font-size:13px;font-weight:800;margin-bottom:8px;"><input type="checkbox" id="txl_fee" checked>
        الرسوم (${UI.esc(Explain.money(r.fee))}) كمان ترجع — لو التحويل ماحصلش أصلاً واتسجّل بالغلط</label>` : ''}
      <label class="form-label">السبب (إجبارى)</label><input id="txl_reason" class="form-input" placeholder="مثلاً: اتسجّل بالغلط">
      <div style="display:flex;gap:8px;margin-top:12px;">
        <button class="btn btn-secondary" style="flex:1;" data-esc onclick="document.getElementById('txlTrModal').remove()">رجوع</button>
        <button class="btn btn-danger" style="flex:2;font-weight:900;" onclick="TxLog._doTrCancel(${r.id})">🔑 إلغاء بكود المدير</button>
      </div></div>`;
    document.body.appendChild(m);
    setTimeout(() => document.getElementById('txl_reason')?.focus(), 50);
  },
  _doTrCancel: async (id) => {
    const reason = (document.getElementById('txl_reason')?.value || '').trim();
    if (!reason) return UI.toast('اكتب السبب', 'error');
    const refundFee = !!document.getElementById('txl_fee')?.checked;
    if (!(await Auth.gate(`إلغاء تحويل — ${reason}`, { always: true }))) return;
    const res = PayMethods.reverseTransfer(id, reason, { refundFee });
    if (!res.ok) return UI.toast('❌ ' + res.error, 'error');
    document.getElementById('txlTrModal')?.remove();
    UI.toast('✅ التحويل اتلغى — والفلوس رجعت مكانها', 'success');
    TxLog.refresh();
  },

  /* ---------- 🖨️ الطباعة ---------- */
  print: (key) => {
    const r = TxLog._row(key); if (!r) return;
    const S = Core.get();
    if (r.t === 'sale') return Print.invoice(InvoiceBook.view((S.invoices || []).find(v => v.id === r.id)));
    const title = r.t === 'pay' ? (r.sub === 'in' ? 'إيصال استلام نقدية' : 'إيصال صرف نقدية') : r.t === 'ret' ? `إيصال مرتجع رقم ${r.no}` :
      r.sub === 'pret' ? `مرتجع شراء رقم ${r.no}` : r.t === 'pur' ? `فاتورة شراء رقم ${r.no}` : r.t === 'tr' ? `تحويل بين الحسابات رقم ${r.no}` : r.t === 'dep' ? `إيصال إيداع رقم ${r.no}` : `إذن صرف مصروف رقم ${r.no}`;
    const kv = (k, v) => v ? `<tr><td style="width:32%;color:#475569;">${k}</td><td><b>${v}</b></td></tr>` : '';
    const body = PrintKit.header(title, `<div>${UI.esc(Explain.dateTime(r.date))}</div>`) +
      `<table class="pk" style="margin-top:12px;"><tbody>
        ${kv('الاسم', UI.esc(r.party))}${kv('الموبايل', r.phone ? `<span dir="ltr">${UI.esc(r.phone)}</span>` : '')}
        ${kv('البيان', UI.esc(r.desc))}${kv('المبلغ', UI.esc(Explain.money(r.amount)) + ' — ' + UI.esc(Explain.words ? Explain.words(r.amount) : ''))}
        ${kv('الطريقة', UI.esc(r.method))}${kv('سجّلها', UI.esc(r.by || ''))}
        ${r.cancelled ? kv('الحالة', '❌ اتلغت — ' + UI.esc(r.cancelled.reason || '')) : ''}
      </tbody></table>
      <div style="display:flex;justify-content:space-between;margin-top:40px;font-size:13px;"><span>توقيع المستلم: ..................</span><span>توقيع المسئول: ..................</span></div>`;
    PrintKit.print(body, { title });
  },
  printList: () => {
    const rows = TxLog._rows || [], R = TxLog.range();
    const k = document.getElementById('txl_kpis')?.innerText.replace(/\n+/g, ' • ') || '';
    const body = PrintKit.header('سجل الحركات', `<div>${UI.esc(R.label)}${TxLog.st.q ? ' • بحث: ' + UI.esc(TxLog.st.q) : ''}</div>${k ? `<div>${UI.esc(k)}</div>` : ''}`) +
      `<table class="pk" style="margin-top:10px;"><thead><tr><th>النوع</th><th>الرقم</th><th>اليوم</th><th>الاسم</th><th>البيان</th><th>المبلغ</th><th>الدفع</th></tr></thead><tbody>
      ${rows.map(r => `<tr style="${r.cancelled ? 'text-decoration:line-through;opacity:.6;' : ''}"><td>${UI.esc(r.sub === 'pret' ? 'مرتجع شراء' : TxBook.TYPES[r.t].label)}</td><td>${UI.esc(r.no)}</td>
        <td class="pk-dt">${UI.esc(Explain.date(r.date))}<br>${TxLog._time(r.date)}</td><td>${UI.esc(r.party)}</td><td class="pk-desc">${UI.esc(r.desc)}</td>
        <td class="pk-num">${UI.esc(Explain.money(r.amount))}</td><td style="font-size:11.5px;">${UI.esc(r.method || '')}</td></tr>`).join('')}</tbody></table>`;
    PrintKit.print(body, { title: 'سجل الحركات' });
  },

  /* ---------- 📤 Excel (المدير بس) ---------- */
  excel: () => {
    if (!Auth.isAdmin()) return UI.toast('الزرار ده للمدير بس', 'error');
    const rows = TxLog._rows || [];
    if (!rows.length) return UI.toast('مفيش حركات تتصدّر', 'error');
    const blob = new Blob([TxBook.csv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = `سجل الحركات_${Core.todayLocal()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    Core.log('تصدير Excel', `سجل الحركات — ${rows.length} حركة (${TxLog.range().label})`);
    UI.toast(`✅ اتصدّر ملف Excel فيه ${rows.length} حركة`, 'success');
  }
};

if (typeof window !== 'undefined') window.TxLog = TxLog;
