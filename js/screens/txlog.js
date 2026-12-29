/* 📒 سجل الحركات — نفس محرّك البرنامج (engine/tx-book.js) • عرض بس (التعديل والإلغاء من الكمبيوتر) */
'use strict';
const TxScreen = {
  st: { tab: 'all', sub: '', q: '', preset: null, limit: 150 },
  PERM: { sale: ['sell', 'viewSalesTotal'], ret: ['returns', 'sell'], pur: ['manageSuppliers'], pay: ['collectDebt', 'manageSuppliers'], tr: ['manageExpenses'], dep: ['manageExpenses'], exp: ['manageExpenses'] },
  _has: (l) => Me.admin() || l.some(k => Me.can(k)),
  tabs: () => TxBook.ORDER.filter(t => TxScreen._has(TxScreen.PERM[t])),
  _key: () => 'mdr_tx_preset_' + ((Me.get() || {}).id || 'u'),
  _preset: () => {
    if (TxScreen.st.preset) return TxScreen.st.preset;
    let p = null; try { p = localStorage.getItem(TxScreen._key()); } catch (_) {}
    return (TxScreen.st.preset = TxBook.PRESETS[p] ? p : 'today');
  },
  setPreset: (p) => { TxScreen.st.preset = p; TxScreen.st.limit = 150; try { localStorage.setItem(TxScreen._key(), p); } catch (_) {} TxScreen.render(); },
  setTab: (t) => { TxScreen.st.tab = t; TxScreen.st.sub = ''; TxScreen.st.limit = 150; TxScreen.render(); },
  setSub: (s) => { TxScreen.st.sub = s; TxScreen.render(); },
  more: () => { TxScreen.st.limit += 150; TxScreen.render(); },
  search: (v) => { TxScreen.st.q = v; clearTimeout(TxScreen._t); TxScreen._t = setTimeout(() => TxScreen.render(true), 220); },

  render: (keepFocus) => {
    const st = TxScreen.st, P = TxBook.PRESETS[TxScreen._preset()];
    const [a, b] = P.range(), inR = TxBook.between(a, b);
    const tabs = TxScreen.tabs();
    if (st.tab !== 'all' && !tabs.includes(st.tab)) st.tab = 'all';
    const outOk = Me.admin() || Me.can('manageSuppliers');
    const base = TxBook.rows({ types: tabs, inRange: inR, q: st.q }).filter(r => outOk || r.t !== 'pay' || r.sub === 'in');
    const cnt = TxBook.counts(base);
    let rows = st.tab === 'all' ? base : base.filter(r => r.t === st.tab);
    if ((st.tab === 'pay' || st.tab === 'dep') && st.sub) rows = rows.filter(r => r.sub === st.sub);
    let k = [];
    try { k = TxBook.kpis(st.tab, inR); } catch (_) {}
    if (st.tab === 'all' && !Me.can('viewSalesTotal')) k = [];
    if (st.tab === 'pay' && !outOk) k = k.filter(x => x.k === 'in');
    let last = '';
    const list = rows.slice(0, st.limit).map(r => {
      const T = TxBook.TYPES[r.t], d = TxBook.day(r.date);
      const g = d !== last ? (last = d, `<div class="sec">${F.esc(Explain.date(r.date))}</div>`) : '';
      const st2 = r.cancelled ? '<span style="color:var(--rd)">❌ اتلغت</span>' : r.t === 'sale' && r.left > 0.009 ? `<span style="color:var(--rd)">باقى ${F.n(r.left)}</span>` : '';
      const open = r.t === 'sale' ? `location.hash='#/inv/${r.id}'` : `TxScreen.sheet('${r.key}')`;
      return g + `<div class="row tap" onclick="${open}" style="${r.cancelled ? 'opacity:.55' : ''}"><div class="ic">${T.icon}</div>
        <div class="t"><b>${F.esc(r.party || (r.sub === 'pret' ? 'مرتجع شراء' : T.label))}</b> <span class="muted">${F.esc(r.t === 'sale' ? '#' + r.no : r.no)}</span>
          <small>${F.esc(r.desc)}${r.method ? ' • ' + F.esc(r.method) : ''}${st2 ? ' • ' + st2 : ''} • ${F.time(r.date)}</small></div>
        <div class="amt ${r.t === 'ret' || r.t === 'exp' || r.sub === 'out' ? 'red' : ''}">${F.n(r.amount)}</div></div>`;
    }).join('');
    View.shell('tx', `
      ${View.top('📒 سجل الحركات', `${F.esc(P.label)} • ${rows.length} حركة`)}
      <div class="card" style="padding:8px 12px"><input id="tx_q" class="inp" placeholder="🔍 اسم، موبايل، صنف، مبلغ، أو رقم" value="${F.esc(st.q)}" oninput="TxScreen.search(this.value)"></div>
      <div class="chips">${Object.entries(TxBook.PRESETS).map(([k2, p]) => `<button class="chip ${TxScreen._preset() === k2 ? 'on' : ''}" onclick="TxScreen.setPreset('${k2}')">${p.label}</button>`).join('')}</div>
      <div class="chips">${[['all', '📋 الكل']].concat(tabs.map(t => [t, TxBook.TYPES[t].icon + ' ' + TxBook.TYPES[t].label])).map(([k2, l]) => `<button class="chip ${st.tab === k2 ? 'on' : ''}" onclick="TxScreen.setTab('${k2}')">${l} ${cnt[k2] || 0}</button>`).join('')}</div>
      ${st.tab === 'pay' && outOk ? `<div class="chips">${[['', 'الكل'], ['in', '⬇️ داخل'], ['out', '⬆️ خارج']].map(([k2, l]) => `<button class="chip ${st.sub === k2 ? 'on' : ''}" onclick="TxScreen.setSub('${k2}')">${l}</button>`).join('')}</div>` : ''}
      ${st.tab === 'dep' ? `<div class="chips">${[['', 'الكل']].concat(['owner', 'open', 'income', 'none'].map(x => [x, `${Deposits.icon(x)} ${Deposits.label(x)}`])).map(([k2, l]) => `<button class="chip ${st.sub === k2 ? 'on' : ''}" onclick="TxScreen.setSub('${k2}')">${l}</button>`).join('')}</div>` : ''}
      ${k.length ? `<div class="kpis">${k.map(x => `<div class="k"><div class="l">${F.esc(x.label)}</div><div class="v">${x.plain ? x.v : F.n(x.v)}</div></div>`).join('')}</div>` : ''}
      <div class="card">${list || '<div class="empty">مفيش حركات فى الفترة دى</div>'}
        ${rows.length > st.limit ? `<button class="btn btn-gray w100" onclick="TxScreen.more()">اعرض أكتر (${rows.length - st.limit})</button>` : ''}</div>
      <div class="note">✏️ التعديل والمرتجع والإلغاء بحركة عكسية من البرنامج على الكمبيوتر (بكود المدير).</div>`);
    if (keepFocus) { const el = document.getElementById('tx_q'); if (el) { el.focus(); const n = el.value.length; try { el.setSelectionRange(n, n); } catch (_) {} } }
  },

  sheet: (key) => {
    const r = TxBook.rows({ types: TxScreen.tabs() }).find(x => x.key === key); if (!r) return;
    const T = TxBook.TYPES[r.t];
    const kv = (l, v) => v ? `<div class="kv"><span>${l}</span><b>${v}</b></div>` : '';
    const bal = r.partyId && (Me.admin() || Me.can('manageCustomers') || Me.can('collectDebt') || Me.can('manageSuppliers')) ? F.bal(Balances.of(r.partyId)) : '';
    View.sheet(`<h3>${T.icon} ${F.esc(r.sub === 'pret' ? 'مرتجع شراء' : T.label)} ${F.esc(r.no)}</h3>
      <div class="muted" style="margin-bottom:8px">${F.esc(Explain.dateTime(r.date))}${r.by ? ' • ' + F.esc(r.by) : ''}</div>
      ${kv('الاسم', F.esc(r.party))}${kv('الموبايل', r.phone ? `<span class="ltr">${F.esc(r.phone)}</span>` : '')}
      ${kv('البيان', F.esc(r.desc))}${kv('المبلغ', F.n(r.amount))}${kv('الدفع', F.esc(r.method))}
      ${kv('حسابه دلوقتى', bal)}${r.t === 'dep' ? `<div class="note">${F.esc(r.sub === 'none' ? 'من غير بند، فمش محسوب فى رأس المال ولا الربح. حدّد بنده من سجل الحركات على الكمبيوتر.' : Deposits.KINDS[r.sub].hint)}</div>` : ''}
      ${r.cancelled ? `<div class="note warn">❌ اتلغت${r.cancelled.reason ? ' — ' + F.esc(r.cancelled.reason) : ''}</div>` : ''}
      <div class="acts">
        ${r.invoiceId ? `<a class="btn btn-gray" href="#/inv/${r.invoiceId}" onclick="View.closeSheet()">🧾 الفاتورة #${r.invoiceId}</a>` : ''}
        ${r.partyId && r.t !== 'pur' && !(r.t === 'pay' && r.sub === 'out') ? `<a class="btn btn-gray" href="#/cust/${r.partyId}" onclick="View.closeSheet()">👤 كشفه</a>` : ''}
        ${r.phone ? `<a class="btn btn-gr" href="https://wa.me/${F.esc(UI.normalizePhone ? UI.normalizePhone(r.phone) : r.phone)}" target="_blank" rel="noopener">💬 واتساب</a>` : ''}
        <button class="btn btn-gray" onclick="View.closeSheet()">إغلاق</button>
      </div>`);
  }
};
window.TxScreen = TxScreen;
