/* ============================================================
   accounts.js — 💰 V20.3: شاشة «الحسابات»
   ============================================================
   الفلوس فين بالظبط: كل خزنة (شخص أو مكان) كارت لوحدها وجواها
   حساباتها. كل الأرقام من Safes و PayMethods بس (مفيش حسبة هنا).
   النوافذ: تحويل • الفلوس رجعت فين • إيداع • سحب • خزنة جديدة •
   إعدادات الخزنة (المفاتيح) • حساب • تقفيل اليوم.
   ============================================================ */
'use strict';

const AccountsModule = {
  _t: null,   // حالة نافذة التحويل

  _admin: () => typeof Auth === 'undefined' || Auth.isAdmin(),
  _save: () => { Core.save(); AccountsModule.render(); },

  render: () => {
    const page = document.getElementById('page-accounts'); if (!page) return;
    const T = Safes.totals(), admin = AccountsModule._admin();
    const safes = Safes.all();
    page.innerHTML = `<div class="ac-page">
      <h1>💰 الحسابات</h1><div class="ac-sub">الفلوس فين بالظبط — كل خزنة باسم صاحبها، وجواها الكاش والمحافظ والإنستا</div>
      <div class="ac-top">
        <div class="ac-kpi"><small>إجمالى الفلوس</small><b>${UI.cur(T.all)}</b></div>
        <div class="ac-kpi"><small>كاش</small><b>${UI.cur(T.cash)}</b></div>
        <div class="ac-kpi"><small>محافظ وإنستا</small><b>${UI.cur(T.wallets)}</b></div>
        ${Math.abs(T.external) > 0.009 ? `<div class="ac-kpi"><small>عند خزن خارجية</small><b>${UI.cur(T.external)}</b></div>` : ''}
        <div class="ac-acts"><button class="btn btn-primary" onclick="AccountsModule.openTransfer()">🔁 تحويل</button>
          ${admin ? '<button class="btn btn-secondary" onclick="AccountsModule.openNewSafe()">➕ خزنة جديدة</button>' : ''}</div>
      </div>
      <div class="ac-grid">${safes.map(AccountsModule._card).join('')}</div>
      ${admin ? AccountsModule._rulesHTML() : ''}
    </div>`;
  },

  _card: (s) => {
    const admin = AccountsModule._admin(), ext = s.kind === 'external';
    const accs = Safes.accounts(s.id);
    const role = ext ? 'خزنة خارجية' + (s.note ? ' • ' + UI.esc(s.note) : '') : UI.esc(s.note || (s.id === Safes.SHOP ? 'الدُرج + حسابات المعرض' : 'خزنة داخلية'));
    const feeTxt = s.opts.fee ? (s.feeValue > 0 ? (s.feeMode === 'fixed' ? Explain.money(s.feeValue) + ' ثابت' : s.feeValue + '%') : 'بتتسأل كل مرة') : '';
    const last = ext ? (Core.get().cashMoves || []).filter(m => m.kind === 'transfer-in' && accs.some(a => a.id === m.methodId)).slice(-1)[0] : null;
    const rows = accs.map(m => AccountsModule._accRow(m, s)).join('') || '<div class="ac-acc"><span>لسه مفيش حسابات</span></div>';
    const btns = [
      `<button class="btn btn-primary" onclick="AccountsModule.openTransfer(null,null,'${s.id}')">🔁 تحويل</button>`,
      ext ? (Safes.total(s.id) > 0.009 ? `<button class="btn btn-success" onclick="AccountsModule.openSettle('${s.id}')">📥 استلام</button>` : '')
          : `<button class="btn btn-secondary" onclick="AccountsModule.openDeposit('${s.id}')">➕ إيداع</button><button class="btn btn-secondary" onclick="AccountsModule.openWithdraw('${s.id}')">➖ سحب</button>`,
      s.opts.dailyClose ? `<button class="btn btn-secondary" onclick="AccountsModule.openClose('${s.id}')">📋 تقفيل اليوم</button>` : '',
      `<button class="btn btn-secondary" onclick="ExpensesModule.openCashStatement && AccountsModule.openStatement('${s.id}')">📊 كشف</button>`,
      admin ? `<button class="btn btn-secondary" title="إعدادات الخزنة" onclick="AccountsModule.openSafeSettings('${s.id}')">⚙️${ext ? ' إعدادات الخزنة' : ''}</button>` : ''
    ].join('');
    return `<div class="ac-card ${ext ? 'ext' : ''}" data-safe="${s.id}">
      <div class="ac-ch"><div class="ac-av" style="background:${s.color}">${UI.esc(s.icon)}</div><div><b>${UI.esc(s.name)}</b><small>${role}</small></div>
        <div class="ac-tot"><small>الإجمالى</small><b>${UI.cur(Safes.total(s.id))}</b></div></div>
      ${rows}
      ${feeTxt ? `<div class="ac-acc"><span>عمولة على أى فلوس تتحوّل لها</span><span class="ac-tag warn">${feeTxt}</span></div>` : ''}
      ${last ? `<div class="ac-acc"><span>آخر تحويل</span><span>${UI.dateOnly(last.date)} • ${Explain.money(last.amount)}</span></div>` : ''}
      <div class="ac-btns">${btns}</div></div>`;
  },

  _accRow: (m, s) => {
    const L = Safes.limitInfo(m.id);
    const fee = s.kind === 'external' ? null : Safes.rules().find(r => r.from === Safes.provider(m) && r.mode !== 'free' && Safes.isExternal(r.to));
    return `<div><div class="ac-acc ${m.active === false ? 'off' : ''}"><span>${m.icon} ${UI.esc(m.name)}${m.number ? `<span class="num">${UI.esc(m.number)}</span>` : ''}
        ${fee ? `<span class="ac-tag warn" title="لما بيتحوّل منه لـ ${UI.esc((Safes.get(fee.to) || {}).name || '')}">⚠️ بيخصم ${Safes.ruleText(fee)}</span>` : ''}
        ${m.active === false ? '<span class="ac-tag gray">موقوف</span>' : ''}</span>
      <span>${UI.cur(PayMethods.getBalance(m.id))}${AccountsModule._admin() && m.id !== 'cash' ? ` <button class="ed" title="تعديل الحساب" onclick="AccountsModule.openAccount('${s.id}','${m.id}')">✏️</button>` : ''}</span></div>
      ${L.on ? `<div class="ac-bar"><i class="${L.pct >= 90 ? 'hot' : ''}" style="width:${L.pct}%"></i></div><div class="ac-lim">الليميت اليومى ${Explain.money(L.limit)} • اتحوّل عليها النهارده ${L.pct}% (فاضل ${Explain.money(L.left)})</div>` : ''}</div>`;
  },

  _rulesHTML: () => {
    const rs = Safes.rules();
    return `<div class="ac-card ac-sec"><h3>⚙️ إعدادات العمولة المحفوظة</h3>
      <div class="ac-note" style="margin:0 0 6px;">العمولة بتتحسب بالجهة اللى الفلوس رايحة لها. بتتحفظ من نافذة التحويل («احفظ الإعداد ده»).</div>
      ${rs.length ? `<table class="ac-tbl"><tr><th>من (نوع الحساب)</th><th>إلى</th><th>العمولة</th><th></th></tr>
      ${rs.map(r => `<tr><td>${Safes.providerLabel(r.from)}</td><td>${r.to === 'internal' ? '🏪 خزنة المعرض أو أى موظف' : UI.esc((Safes.get(r.to) || { name: '—' }).name)}</td>
        <td><span class="ac-tag ${r.mode === 'free' ? 'free' : 'warn'}">${Safes.ruleText(r)}</span></td>
        <td><button class="btn btn-danger btn-sm" onclick="AccountsModule.removeRule('${r.id}')">🗑️</button></td></tr>`).join('')}</table>`
      : '<div class="ac-empty">لسه مفيش قواعد محفوظة</div>'}</div>`;
  },
  removeRule: (id) => { if (!UI.confirm('تمسح القاعدة دى؟ المرة الجاية هيسألك تانى.')) return; Safes.removeRule(id); AccountsModule._save(); },

  /* قايمة كل الحسابات مجمّعة بالخزنة (فيها الخارجية — دى شاشة الحسابات نفسها) */
  _accOpts: (sel, filter) => Safes.all().map(s => {
    const accs = Safes.accounts(s.id).filter(m => (m.active !== false || m.id === sel) && (!filter || filter(m, s)));
    if (!accs.length) return '';
    return `<optgroup label="${UI.esc(s.icon + ' ' + s.name)}">${accs.map(m =>
      `<option value="${m.id}" ${m.id === sel ? 'selected' : ''}>${m.icon} ${UI.esc(m.name)}${m.number ? ' (' + UI.esc(m.number) + ')' : ''} — ${Explain.money(PayMethods.getBalance(m.id))}</option>`).join('')}</optgroup>`;
  }).join(''),

  /* ============================================================
     🔁 التحويل
     ============================================================ */
  openTransfer: (fromId, toId, fromSafe) => {
    if (!fromId && fromSafe) { const a = Safes.accounts(fromSafe).filter(m => m.active !== false).sort((x, y) => PayMethods.getBalance(y.id) - PayMethods.getBalance(x.id))[0]; fromId = a && a.id; }
    fromId = fromId || 'cash';
    if (!toId) { const fs = Safes.safeOf(fromId); toId = fs === Safes.SHOP ? (PayMethods.all().find(m => m.id !== fromId && m.active !== false) || {}).id : 'cash'; }
    AccountsModule._t = { feeMode: null, feeTouched: false, ret: 'same' };
    AcModal.open('acTransferModal', {
      title: '🔁 تحويل',
      body: `<div class="ac-row"><div><label class="ac-lbl">من</label><select id="tr2_from" class="form-select" onchange="AccountsModule._trChanged()">${AccountsModule._accOpts(fromId)}</select></div>
        <div><label class="ac-lbl">إلى</label><select id="tr2_to" class="form-select" onchange="AccountsModule._trChanged()">${AccountsModule._accOpts(toId)}</select></div></div>
        <label class="ac-lbl">المبلغ</label><input id="tr2_amt" type="number" min="0" class="form-input ac-big" oninput="AccountsModule._trChanged(true)" placeholder="0">
        <div id="tr2_fee"></div><div id="tr2_ret"></div><div id="tr2_res"></div>
        <label class="ac-lbl">ملاحظة (اختيارى)</label><input id="tr2_note" class="form-input" placeholder="مثال: تحويلات عملاء النهارده">`,
      foot: `<button class="btn btn-primary main" onclick="AccountsModule.doTransfer()">✅ تأكيد التحويل</button><button class="btn btn-secondary" onclick="AcModal.close('acTransferModal')">إلغاء</button>`
    });
    AccountsModule._trChanged();
    setTimeout(() => { const a = document.getElementById('tr2_amt'); if (a) a.focus(); }, 30);
  },
  _trRead: () => {
    const t = AccountsModule._t;
    const from = AcModal.val('tr2_from'), to = AcModal.val('tr2_to'), amount = Safes.r2(AcModal.val('tr2_amt'));
    const sg = Safes.feeSuggest(from, to, amount);
    if (!t.feeTouched) { t.feeMode = sg.mode; t.feeValue = sg.value; }
    const fv = document.getElementById('tr2_fv'); if (fv && t.feeTouched) t.feeValue = parseFloat(fv.value) || 0;
    const fee = t.feeMode ? Safes.feeCalc(t.feeMode, t.feeValue, amount) : 0;
    return { from, to, amount, sg, fee, net: Safes.r2(amount - fee), toSafe: Safes.safeOf(to), fromSafe: Safes.safeOf(from) };
  },
  _trChanged: (amountOnly) => {
    const t = AccountsModule._t; if (!t) return;
    if (!amountOnly) { t.feeTouched = false; t.saveTouched = false; }
    const R = AccountsModule._trRead();
    if (!amountOnly) { const ts = Safes.get(R.toSafe) || {}; t.retSaved = ts.retDefault || null; t.ret = t.retSaved && (['same', 'shop', 'owner', 'pending'].includes(t.retSaved) || PayMethods.get(t.retSaved)) ? (['same', 'shop', 'owner', 'pending'].includes(t.retSaved) ? t.retSaved : 'other') : 'same'; t.rsave = !t.retSaved; }
    if (!amountOnly) { AccountsModule._trFee(R); AccountsModule._trRet(R); }
    AccountsModule._trRes();
  },
  _trFee: (R) => {
    const t = AccountsModule._t, el = document.getElementById('tr2_fee'); if (!el) return;
    if (R.fromSafe === R.toSafe) { el.innerHTML = ''; t.feeMode = 'free'; return; }
    const p = Safes.provider(PayMethods.get(R.from)), toName = (Safes.get(R.toSafe) || {}).name || '';
    const saved = R.sg.source === 'rule' ? `<span class="ac-tag ${R.sg.mode === 'free' ? 'free' : 'warn'}">محفوظة: ${Safes.providerLabel(p)} ← ${UI.esc(R.sg.rule.to === 'internal' ? 'خزن المعرض' : toName)} = ${Safes.ruleText(R.sg.rule)}</span>` : '';
    const mode = t.feeMode;
    el.innerHTML = `<div class="ac-q"><b>💸 التحويل ده بيخصم عمولة؟</b> ${saved}
      ${AcModal.pills('fee', [['free', 'لأ — ببلاش'], ['pct', 'أيوه — نسبة %'], ['fixed', 'مبلغ ثابت']], mode, 'AccountsModule._pill')}
      ${mode === 'pct' || mode === 'fixed' ? `<div style="margin-top:8px;"><input id="tr2_fv" type="number" min="0" step="0.1" class="form-input ac-mini" value="${t.feeValue || ''}" oninput="AccountsModule._t.feeTouched=true;AccountsModule._trRes()"> ${mode === 'pct' ? '%' : 'جنيه'}</div>` : ''}
      ${R.sg.must && !mode ? '<div class="ac-note" style="color:#b45309;">الخزنة دى عليها عمولة — اختار قيمتها</div>' : ''}
      ${R.sg.source !== 'rule' || t.feeTouched ? `<label class="ac-note" style="display:block;"><input type="checkbox" id="tr2_save" ${t.saveTouched ? (t.save ? 'checked' : '') : 'checked'} onchange="AccountsModule._t.saveTouched=true;AccountsModule._t.save=this.checked"> احفظ الإعداد ده: «${Safes.providerLabel(p)} ← ${UI.esc(toName)}» (تقدر تغيّره من الحسابات)</label>` : ''}
    </div>`;
  },
  _trRet: (R) => {
    const t = AccountsModule._t, el = document.getElementById('tr2_ret'); if (!el) return;
    if (!Safes.opt(R.toSafe, 'askReturn') || R.fromSafe === R.toSafe) { el.innerHTML = ''; return; }
    const who = (Safes.get(R.fromSafe) || {}).name || '';
    const savedTxt = t.retSaved ? ({ same: 'كاش نفس الشخص', shop: 'خزنة المعرض', owner: 'سحب صاحب المعرض', pending: 'لسه مارجعتش' }[t.retSaved] || (PayMethods.get(t.retSaved) ? PayMethods.label(t.retSaved) : '')) : '';
    el.innerHTML = `<div class="ac-q blue"><b>💵 الفلوس رجعت فين؟</b> ${savedTxt ? `<span class="ac-tag free">محفوظ: ${UI.esc(savedTxt)}</span>` : '<span class="ac-tag free">السؤال ده شغّال لأن الخزنة دى متعلّم عليها «اسأل الفلوس رجعت فين»</span>'}
      ${AcModal.pills('ret', [['same', R.fromSafe === Safes.SHOP ? 'خزنة المعرض (الدُرج)' : `كاش ${UI.esc(who)} (معاه)`], ...(R.fromSafe === Safes.SHOP ? [] : [['shop', 'خزنة المعرض (الدُرج)']]), ['other', 'خزنة تانية…'], ['owner', 'سحب صاحب المعرض'], ['pending', 'لسه مارجعتش']], t.ret, 'AccountsModule._pill')}
      ${t.ret === 'other' ? `<select id="tr2_rto" class="form-select" style="margin-top:8px;" onchange="AccountsModule._trRes()">${AccountsModule._accOpts(t.retSaved && PayMethods.get(t.retSaved) ? t.retSaved : null, (m, s) => s.kind !== 'external')}</select>` : ''}
      <label class="ac-note" style="display:block;"><input type="checkbox" id="tr2_rsave" ${t.rsave ? 'checked' : ''} onchange="AccountsModule._t.rsave=this.checked"> احفظ الاختيار ده كافتراضى لـ «${UI.esc((Safes.get(R.toSafe) || {}).name || '')}» (السؤال هيفضل يظهر كل مرة)</label>
      <div class="ac-note">«سحب صاحب المعرض» = بتتسجّل مسحوبات (مش مصروف ومش بتقلل الربح) • «لسه مارجعتش» = تفضل فى رصيد الخزنة دى لحد ما تستلمها</div></div>`;
  },
  _pill: (name, v) => {
    const t = AccountsModule._t; if (!t) return;
    if (name === 'fee') { t.feeMode = v; t.feeTouched = true; const R = AccountsModule._trRead(); AccountsModule._trFee(R); }
    if (name === 'ret') { t.ret = v; if (v !== t.retSaved) t.rsave = true; AccountsModule._trRet(AccountsModule._trRead()); }
    AccountsModule._trRes();
  },
  _retLabel: (R) => {
    const t = AccountsModule._t;
    if (t.ret === 'owner') return 'مسحوبات صاحب المعرض';
    if (t.ret === 'shop') return PayMethods.label('cash');
    if (t.ret === 'other') { const v = AcModal.val('tr2_rto'); return v ? PayMethods.label(v) : '—'; }
    const c = Safes.cashOf(R.fromSafe, false);
    return c ? PayMethods.label(c.id) : `💵 كاش ${(Safes.get(R.fromSafe) || {}).name || ''}`;
  },
  _trRes: () => {
    const el = document.getElementById('tr2_res'); if (!el) return;
    const R = AccountsModule._trRead(), t = AccountsModule._t, M = Explain.money;
    if (R.amount <= 0) { el.innerHTML = ''; return; }
    const ask = Safes.opt(R.toSafe, 'askReturn') && R.fromSafe !== R.toSafe;
    const L = Safes.limitInfo(R.to);
    const bal = PayMethods.getBalance(R.from);
    el.innerHTML = `${R.amount > bal + 0.001 ? `<div class="ac-alert">⚠️ رصيد ${UI.esc(PayMethods.shortName(R.from))} ${M(bal)} بس</div>` : ''}
      ${L.on && R.net > L.left + 0.001 ? `<div class="ac-alert">📊 التحويل ده هيعدّى الليميت اليومى لـ ${UI.esc(PayMethods.shortName(R.to))} (فاضل ${M(L.left)})</div>` : ''}
      <div class="ac-res">📤 هيخرج من ${UI.esc(PayMethods.label(R.from))}: <span class="m">${M(R.amount)}</span><br>
      📥 هيدخل ${UI.esc(PayMethods.label(R.to))}: <span class="p">${M(R.net)}</span><br>
      💸 عمولة${R.fee > 0 ? ' تحويل (مصروف)' : ''}: ${R.fee > 0 ? `<span class="m">${M(R.fee)}</span>` : 'ببلاش'}
      ${ask && t.ret !== 'pending' && R.net > 0 ? `<br>💵 الـ ${M(R.net)} رجعت: <span class="p">${UI.esc(AccountsModule._retLabel(R))}</span>` : ''}
      ${ask && t.ret === 'pending' ? `<br>⏳ هتفضل ${M(R.net)} رصيد فى ${UI.esc((Safes.get(R.toSafe) || {}).name || '')}` : ''}</div>`;
  },
  doTransfer: () => {
    const R = AccountsModule._trRead(), t = AccountsModule._t;
    if (!t.feeMode && R.fromSafe !== R.toSafe) return UI.toast('اختار العمولة (ببلاش ولا نسبة ولا مبلغ ثابت)', 'error');
    if (t.ret === 'other' && Safes.opt(R.toSafe, 'askReturn') && !AcModal.val('tr2_rto')) return UI.toast('اختار الفلوس رجعت فين', 'error');
    const saveBox = document.getElementById('tr2_save');
    const save = saveBox && saveBox.checked && R.fromSafe !== R.toSafe ? { mode: t.feeMode, value: t.feeValue } : null;
    const snap = Core.snapshot(['cashMoves', 'safeBalance', 'methodBalances', 'expenses', 'settings', 'nextIds', 'safes']);
    const r = Safes.transfer({ from: R.from, to: R.to, amount: R.amount, fee: R.fee, note: AcModal.val('tr2_note').trim(), saveRule: save });
    if (!r.ok) return UI.toast(r.msg, 'error');
    let back = null;
    if (Safes.opt(R.toSafe, 'askReturn') && R.fromSafe !== R.toSafe && t.ret !== 'pending') {
      back = Safes.settle({ from: R.to, amount: r.net, dest: t.ret === 'other' ? AcModal.val('tr2_rto') : t.ret, originSafe: R.fromSafe });
      if (!back.ok) { Core.restore(snap); return UI.toast(back.msg, 'error'); }
    }
    const rs = document.getElementById('tr2_rsave');
    if (rs && rs.checked && Safes.opt(R.toSafe, 'askReturn') && R.fromSafe !== R.toSafe) Safes.update(R.toSafe, { retDefault: t.ret === 'other' ? AcModal.val('tr2_rto') : t.ret });
    AcModal.close('acTransferModal');
    UI.toast(`✅ اتحوّل ${Explain.money(R.amount)}${r.fee > 0 ? ` (عمولة ${Explain.money(r.fee)})` : ''}${back && back.to ? ' ورجعت' : ''}`, 'success');
    AccountsModule._save();
  },

  /* 📥 استلام فلوس من خزنة خارجية (اللى كانت «لسه مارجعتش») */
  openSettle: (safeId) => {
    const s = Safes.get(safeId); if (!s) return;
    const acc = Safes.accounts(safeId).filter(m => PayMethods.getBalance(m.id) > 0.009);
    if (!acc.length) return UI.toast('مفيش فلوس فى الخزنة دى', 'info');
    AccountsModule._t = { ret: 'shop' };
    AcModal.open('acSettleModal', {
      title: `📥 استلام من ${UI.esc(s.name)}`,
      body: `<label class="ac-lbl">من</label><select id="st_from" class="form-select">${acc.map(m => `<option value="${m.id}">${m.icon} ${UI.esc(m.name)} — ${Explain.money(PayMethods.getBalance(m.id))}</option>`).join('')}</select>
        <label class="ac-lbl">المبلغ</label><input id="st_amt" type="number" class="form-input ac-big" value="${PayMethods.getBalance(acc[0].id)}">
        <div class="ac-q blue"><b>💵 الفلوس رجعت فين؟</b>
        ${AcModal.pills('st', [['shop', 'خزنة المعرض (الدُرج)'], ['other', 'خزنة تانية…'], ['owner', 'سحب صاحب المعرض']], 'shop', 'AccountsModule._stPill')}
        <div id="st_other" style="display:none;margin-top:8px;"><select id="st_to" class="form-select">${AccountsModule._accOpts(null, (m, x) => x.kind !== 'external')}</select></div></div>`,
      foot: `<button class="btn btn-success main" onclick="AccountsModule.doSettle()">✅ استلام</button><button class="btn btn-secondary" onclick="AcModal.close('acSettleModal')">إلغاء</button>`
    });
  },
  _stPill: (name, v) => {
    AccountsModule._t.ret = v;
    document.querySelectorAll('[data-pill="st"]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    const o = document.getElementById('st_other'); if (o) o.style.display = v === 'other' ? '' : 'none';
  },
  doSettle: () => {
    const v = AccountsModule._t.ret;
    const r = Safes.settle({ from: AcModal.val('st_from'), amount: AcModal.num('st_amt'), dest: v === 'other' ? AcModal.val('st_to') : v });
    if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('acSettleModal'); UI.toast('✅ اتسجّل الاستلام', 'success'); AccountsModule._save();
  },

  /* ➕ إيداع (V20.6: بالبنود — Deposits) • ➖ سحب
     كل اختيار مكتوب فى خانة مخفية (dp_kind • dp_src) عشان الإيداع من التابلت يوصل ببنده */
  openDeposit: (safeId, methodId, amount) => {
    const on = Deposits.enabled(), kind = on ? 'owner' : '';
    const safe = safeId ? Safes.get(safeId) : null;
    AcModal.open('acDepModal', {
      title: `➕ إيداع${safe ? ` — ${UI.esc(safe.name)}` : ''}`,
      body: `<label class="ac-lbl">فى حساب</label><select id="dp_acc" class="form-select" onchange="AccountsModule._dpPaint()">${AccountsModule._accOpts(methodId || null, (m, s) => safe ? s.id === safe.id : s.kind !== 'external')}</select>
        <label class="ac-lbl">المبلغ</label><input id="dp_amt" type="number" min="0" class="form-input ac-big" value="${amount > 0 ? amount : ''}" oninput="AccountsModule._dpPaint()">
        <input type="hidden" id="dp_kind" value="${kind}"><input type="hidden" id="dp_src" value="">
        ${on ? `<label class="ac-lbl">الإيداع ده إيه؟</label>
        ${AcModal.pills('dp', Deposits.NEW.map(k => [k, `${Deposits.icon(k)} ${Deposits.label(k)}`]), kind, 'AccountsModule._dpPill')}` : ''}
        <div class="ac-note" id="dp_hint"></div>
        <div id="dp_loan" style="display:none;"><div class="ac-row"><div><label class="ac-lbl">الفلوس دى بتاعة مين؟</label><select id="dp_who" class="form-select"><option value="">اختار الاسم</option>${(Core.get().customers || []).filter(c => !c.archived).map(c => `<option value="${c.id}">${UI.esc(c.name)}</option>`).join('')}</select></div>
          <div><label class="ac-lbl">النوع</label><select id="dp_lkind" class="form-select"><option value="loan">سلفة</option><option value="trust">أمانة</option></select></div></div>
          <div class="ac-note">الاسم مش موجود؟ ضيفه الأول من شاشة العملاء.</div></div>
        <div class="ac-q" id="dp_held" style="display:none;"></div>
        <label class="ac-lbl">البيان</label><input id="dp_note" class="form-input" placeholder="اختيارى">`,
      foot: `<button class="btn btn-success main" onclick="AccountsModule.doDeposit()">✅ إيداع</button><button class="btn btn-secondary" onclick="AcModal.close('acDepModal')">إلغاء</button>`
    });
    AccountsModule._dpPaint();
  },
  _dpPill: (name, v) => {
    const h = document.getElementById(name === 'dp' ? 'dp_kind' : 'dp_src'); if (h) h.value = v;
    document.querySelectorAll(`[data-pill="${name}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (name === 'dp' && v === 'loan' && typeof Searchable !== 'undefined') { try { Searchable.attach('dp_who', { kind: 'customer' }); } catch (_) {} }
    AccountsModule._dpPaint();
  },
  /* الشرح اللى تحت البنود + سؤال فلوس فواتير الموبايل */
  _dpHeldOn: () => {
    const k = AcModal.val('dp_kind');
    return AcModal.val('dp_acc') !== 'owner' && (k === 'owner' || !k) && Deposits.ownerHeld() > 0.009;
  },
  _dpPaint: () => {
    const k = AcModal.val('dp_kind'), a = Safes.r2(AcModal.val('dp_amt'));
    const L = document.getElementById('dp_loan'); if (L) L.style.display = k === 'loan' ? '' : 'none';
    const held = document.getElementById('dp_held'), on = AccountsModule._dpHeldOn();
    if (held) {
      held.style.display = on ? '' : 'none';
      if (on && !held.innerHTML) held.innerHTML = `<b>💼 معاك ${Explain.money(Deposits.ownerHeld())} من فواتير اتقبضت برّه. الإيداع ده منها؟</b>
        ${AcModal.pills('dpsrc', [['held', 'آه، من فلوس الفواتير'], ['pocket', 'لأ، من جيبى']], '', 'AccountsModule._dpPill')}
        <div class="ac-note">فلوس الفواتير محسوبة قبل كده. لو منها، هتتسجّل تحويل عشان ماتتعدّش مرتين.</div>`;
    }
    const h = document.getElementById('dp_hint'); if (!h) return;
    let txt = k ? Deposits.KINDS[k].hint : 'الفلوس هتدخل الحساب من غير بند.';
    if (k === 'owner' && AccountsModule._admin()) {
      const D = OwnerAccount.month();
      if (on && AcModal.val('dp_src') === 'held') txt = 'هتتسجّل تحويل من «مع صاحب المعرض»، ورأس المال زى ما هو.';
      else if (D.drawings > 0.009) txt += ` انت سحبت الشهر ده ${Explain.money(D.drawings)}${D.deposited > 0.009 ? ` وحطيت ${Explain.money(D.deposited)}` : ''}.${a > 0 ? ` بعد الإيداع ده: ${OwnerAccount.netText(D.deposited + a - D.drawings)}.` : ''}`;
    }
    h.textContent = txt;
  },
  doDeposit: () => {
    const id = AcModal.val('dp_acc'), a = Safes.r2(AcModal.val('dp_amt')), note = AcModal.val('dp_note').trim(), kind = AcModal.val('dp_kind');
    if (!id || a <= 0) return UI.toast('اختار الحساب واكتب المبلغ', 'error');
    let msg = '✅ اتسجّل الإيداع';
    if (kind === 'loan') {
      const who = parseInt(AcModal.val('dp_who')) || 0;
      if (!who) return UI.toast('اختار الفلوس دى بتاعة مين', 'error');
      const r = Person.loan(who, { dir: 'in', amount: a, method: id, note, kind: AcModal.val('dp_lkind') || 'loan' });
      if (!r.ok) return UI.toast(r.error, 'error');
      msg = '✅ اتسجّلت باسم صاحبها (له عندنا)';
    } else {
      const src = AcModal.val('dp_src');
      if (AccountsModule._dpHeldOn() && !src) return UI.toast('جاوب الأول: الإيداع من فلوس الفواتير ولا من جيبك؟', 'error');
      const r = AccountsModule._dpHeldOn() && src === 'held'
        ? Safes.transfer({ from: 'owner', to: id, amount: a, fee: 0, note: note || 'توريد فلوس الفواتير' })
        : Deposits.create({ method: id, amount: a, kind, note });
      if (!r.ok) return UI.toast(r.msg, 'error');
      if (src === 'held' && !r.move) msg = '✅ اتسجّل تحويل من «مع صاحب المعرض»';
    }
    AcModal.close('acDepModal'); UI.toast(msg, 'success'); AccountsModule._save();
    if (document.querySelector('#page-expenses.active')) ExpensesModule.render();
  },
  openWithdraw: (safeId) => {
    const S = Core.get();
    AccountsModule._t = { wd: 'owner' };
    const buckets = (S.settings.expenseBuckets || []).filter(b => b !== 'سحب شخصي' && b !== 'توريد بضاعة');
    AcModal.open('acWdModal', {
      title: `➖ سحب — ${UI.esc((Safes.get(safeId) || {}).name || '')}`,
      body: `<label class="ac-lbl">من حساب</label><select id="wd_acc" class="form-select">${AccountsModule._accOpts(null, (m, s) => s.id === safeId)}</select>
        <label class="ac-lbl">المبلغ</label><input id="wd_amt" type="number" min="0" class="form-input ac-big">
        <label class="ac-lbl">السحب ده إيه؟</label>
        ${AcModal.pills('wd', [['owner', '👤 مسحوبات صاحب المعرض'], ['expense', '🏢 مصروف شغل']], 'owner', 'AccountsModule._wdPill')}
        <div id="wd_exp" style="display:none;"><label class="ac-lbl">البند</label><select id="wd_bucket" class="form-select">${buckets.map(b => `<option>${UI.esc(b)}</option>`).join('')}</select>
          <label class="ac-lbl">البيان</label><input id="wd_rsn" class="form-input"></div>
        <div class="ac-note" id="wd_hint">المسحوبات مش مصروف ومابتقللش الربح.</div>`,
      foot: `<button class="btn btn-danger main" onclick="AccountsModule.doWithdraw()">✅ سحب</button><button class="btn btn-secondary" onclick="AcModal.close('acWdModal')">إلغاء</button>`
    });
  },
  _wdPill: (name, v) => {
    AccountsModule._t.wd = v;
    document.querySelectorAll('[data-pill="wd"]').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    const e = document.getElementById('wd_exp'); if (e) e.style.display = v === 'expense' ? '' : 'none';
    const h = document.getElementById('wd_hint'); if (h) h.textContent = v === 'expense' ? 'المصروف بيتخصم من الربح.' : 'المسحوبات مش مصروف ومابتقللش الربح.';
  },
  doWithdraw: async () => {
    const S = Core.get();
    const id = AcModal.val('wd_acc'), a = Safes.r2(AcModal.val('wd_amt'));
    if (!id || a <= 0) return UI.toast('اختار الحساب واكتب المبلغ', 'error');
    if (!PayMethods.canDebit(id, a)) return UI.toast(`رصيد ${PayMethods.shortName(id)} مش كفاية`, 'error');
    const now = new Date().toISOString();
    if (AccountsModule._t.wd === 'expense') {
      const b = AcModal.val('wd_bucket'), r = AcModal.val('wd_rsn').trim() || b;
      if (!b) return UI.toast('اختار البند', 'error');
      if (typeof CloudGuard !== 'undefined' && !(await CloudGuard.need('expense', `مصروف ${UI.cur(a)} — ${b}`, { amount: a }))) return;
      PayMethods.debit(id, a, { type: 'مصروف', kind: 'expense', date: now, description: `${b}: ${r} — ${PayMethods.shortName(id)}` });
      if (!S.nextIds.exp) S.nextIds.exp = 1;
      S.expenses.push({ id: S.nextIds.exp++, bucket: b, reason: r, amount: a, kind: 'business', payMethod: id, by: Safes._by(), date: now });
      Core.log('مصروف شغل', `${b}: ${r} - ${Explain.money(a)} (${PayMethods.shortName(id)})`);
    } else {
      const res = Safes.settle({ from: id, amount: a, dest: 'owner' });
      if (!res.ok) return UI.toast(res.msg, 'error');
    }
    AcModal.close('acWdModal'); UI.toast('✅ اتسجّل السحب', 'success'); AccountsModule._save();
  },

  /* 📊 كشف خزنة: كشف الحسابات المركزى بفلتر أول حساب فيها */
  openStatement: (safeId) => {
    const a = Safes.accounts(safeId)[0]; if (!a) return;
    ExpensesModule.openCashStatement(a.id);
  },

  /* ============================================================
     ➕ خزنة جديدة • ⚙️ إعدادات الخزنة • حساب
     ============================================================ */
  openNewSafe: () => {
    AccountsModule._t = { kind: 'internal' };
    AcModal.open('acNewSafeModal', {
      title: '➕ خزنة جديدة',
      body: `<label class="ac-lbl">اسم الخزنة (شخص أو مكان)</label><input id="ns_name" class="form-input" placeholder="مثال: حمادة • محمد • محل أبو ياسر">
        <label class="ac-lbl">نوعها</label>${AcModal.pills('nsk', [['internal', 'داخلية (المعرض أو موظف)'], ['external', 'خارجية']], 'internal', 'AccountsModule._nsPill')}
        <label class="ac-lbl">وصف (اختيارى)</label><input id="ns_note" class="form-input" placeholder="مثال: كاشير • مندوب • العنوان">
        <div class="ac-note">الخزنة الجديدة بتبدأ بحساب كاش، وكل الاختيارات مقفولة ماعدا «تظهر فى لوحة التحكم» — والخارجية العمولة و«الفلوس رجعت فين؟» فيها شغّالين. تقدر تغيّر أى حاجة من ⚙️.</div>`,
      foot: `<button class="btn btn-primary main" onclick="AccountsModule.doNewSafe()">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('acNewSafeModal')">إلغاء</button>`
    });
  },
  _nsPill: (name, v) => { AccountsModule._t.kind = v; document.querySelectorAll(`[data-pill="${name}"]`).forEach(b => b.classList.toggle('on', b.dataset.v === v)); },
  doNewSafe: () => {
    const r = Safes.create({ name: AcModal.val('ns_name'), kind: AccountsModule._t.kind, note: AcModal.val('ns_note') });
    if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('acNewSafeModal'); Core.save(); AccountsModule.render();
    AccountsModule.openSafeSettings(r.safe.id);
  },

  openSafeSettings: (id) => {
    const s = Safes.get(id); if (!s) return;
    AccountsModule._t = { kind: s.kind };
    const sw = (k) => `<label class="ac-sw"><span>${Safes.OPT_LABELS[k]}${k === 'fee' ? ' <small class="ac-note" style="display:inline;">(الافتراضى لو مفيش قاعدة محفوظة)</small>' : ''}</span><input type="checkbox" id="ss_${k}" ${s.opts[k] ? 'checked' : ''} ${k === 'fee' ? 'onchange="document.getElementById(\'ss_feebox\').style.display=this.checked?\'\':\'none\'"' : ''}></label>
      ${k === 'fee' ? `<div id="ss_feebox" style="${s.opts.fee ? '' : 'display:none;'}padding:6px 4px;"><input id="ss_fv" type="number" min="0" step="0.1" class="form-input ac-mini" value="${s.feeValue || ''}" placeholder="مثلاً 1">
        <select id="ss_fm" class="form-select ac-mini"><option value="pct" ${s.feeMode !== 'fixed' ? 'selected' : ''}>%</option><option value="fixed" ${s.feeMode === 'fixed' ? 'selected' : ''}>جنيه ثابت</option></select>
        <span class="ac-note">فاضى = يسألك كل مرة</span></div>` : ''}`;
    const accs = Safes.accounts(id).map(m => `<div class="ac-acc"><span>${m.icon} ${UI.esc(m.name)}${m.number ? `<span class="num">${UI.esc(m.number)}</span>` : ''}${m.limit ? ` <span class="ac-tag gray">ليميت ${Explain.money(m.limit)}</span>` : ''}</span>
      <span>${UI.cur(PayMethods.getBalance(m.id))} ${m.id !== 'cash' ? `<button class="ed" onclick="AccountsModule.openAccount('${id}','${m.id}')">✏️</button>` : ''}</span></div>`).join('');
    AcModal.open('acSafeModal', {
      title: `⚙️ إعدادات الخزنة — ${UI.esc(s.name)}`,
      body: `<label class="ac-lbl">اسم الخزنة (بتكتبه انت)</label><input id="ss_name" class="form-input" value="${UI.esc(s.name)}">
        ${s.system ? '' : `<label class="ac-lbl">نوعها</label>${AcModal.pills('ssk', [['internal', 'داخلية (المعرض أو موظف)'], ['external', 'خارجية']], s.kind, 'AccountsModule._nsPill')}`}
        <label class="ac-lbl">وصف وبيانات (اختيارى)</label><input id="ss_note" class="form-input" value="${UI.esc(s.note || '')}" placeholder="العنوان • التليفون • الوظيفة">
        <label class="ac-lbl">الحسابات اللى جواها</label>${accs}
        <button class="btn btn-secondary btn-sm" style="margin-top:6px;" onclick="AccountsModule.openAccount('${id}')">➕ حساب</button>
        <label class="ac-lbl" style="margin-top:14px;">الاختيارات — كل واحد بيتشغّل أو يتقفل للخزنة دى لوحدها</label>
        ${Safes.OPT_KEYS.map(sw).join('')}
        <label class="ac-lbl">💵 الافتراضى لسؤال «الفلوس رجعت فين؟»</label>
        <select id="ss_ret" class="form-select">${[['', 'كاش نفس الشخص (الافتراضى)'], ['shop', 'خزنة المعرض (الدُرج)'], ['owner', 'سحب صاحب المعرض'], ['pending', 'لسه مارجعتش'], ...(s.retDefault && PayMethods.get(s.retDefault) ? [[s.retDefault, PayMethods.label(s.retDefault)]] : [])]
          .map(([v, l]) => `<option value="${v}" ${(s.retDefault || '') === v || (v === '' && s.retDefault === 'same') ? 'selected' : ''}>${UI.esc(l)}</option>`).join('')}</select>
        ${s.system ? '' : `<button class="btn btn-danger btn-sm" style="margin-top:12px;" onclick="AccountsModule.deleteSafe('${id}')">🗑️ حذف الخزنة</button>`}`,
      foot: `<button class="btn btn-primary main" onclick="AccountsModule.saveSafeSettings('${id}')">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('acSafeModal')">إلغاء</button>`
    });
  },
  saveSafeSettings: (id) => {
    const opts = {}; Safes.OPT_KEYS.forEach(k => { const el = document.getElementById('ss_' + k); opts[k] = !!(el && el.checked); });
    Safes.update(id, { name: AcModal.val('ss_name'), note: AcModal.val('ss_note'), kind: AccountsModule._t.kind, opts, feeMode: AcModal.val('ss_fm') || 'pct', feeValue: AcModal.val('ss_fv'), retDefault: AcModal.val('ss_ret') || null });
    Core.log('إعدادات خزنة', `${(Safes.get(id) || {}).name}: ${Safes.OPT_KEYS.filter(k => opts[k]).map(k => Safes.OPT_LABELS[k].replace(/^\S+\s/, '')).join('، ') || 'كله مقفول'}`);
    AcModal.close('acSafeModal'); UI.toast('✅ اتحفظت إعدادات الخزنة', 'success'); AccountsModule._save();
  },
  deleteSafe: (id) => {
    if (!UI.confirm('تحذف الخزنة دى وحساباتها؟')) return;
    const r = Safes.remove(id); if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('acSafeModal'); UI.toast('اتحذفت الخزنة', 'success'); AccountsModule._save();
  },

  openAccount: (safeId, methodId) => {
    const m = methodId ? PayMethods.get(methodId) : null;
    const pOpts = Object.keys(Safes.PROVIDERS).map(k => `<option value="${k}" ${m && Safes.provider(m) === k ? 'selected' : ''}>${Safes.PROVIDERS[k].icon} ${Safes.PROVIDERS[k].name}</option>`).join('');
    AcModal.open('acAccModal', {
      title: m ? `✏️ ${UI.esc(m.name)}` : `➕ حساب جديد — ${UI.esc((Safes.get(safeId) || {}).name || '')}`,
      body: `${m ? '' : `<label class="ac-lbl">النوع</label><select id="aa_p" class="form-select">${pOpts}</select>`}
        <label class="ac-lbl">الاسم (اختيارى)</label><input id="aa_name" class="form-input" value="${m ? UI.esc(m.name) : ''}" placeholder="بيتكتب لوحده لو سبته فاضى">
        <label class="ac-lbl">الرقم أو العنوان (اختيارى)</label><input id="aa_num" class="form-input" dir="ltr" value="${m ? UI.esc(m.number || '') : ''}" placeholder="0100 111 2233 • name@instapay">
        <label class="ac-lbl">الليميت اليومى (اختيارى — بيشتغل لو مفتاح الليميت شغّال للخزنة)</label><input id="aa_lim" type="number" min="0" class="form-input" value="${m && m.limit ? m.limit : ''}" placeholder="مثلاً 60000">
        ${m && !m.system ? `<button class="btn btn-danger btn-sm" style="margin-top:12px;" onclick="AccountsModule.removeAccount('${m.id}')">🗑️ حذف الحساب</button>` : ''}`,
      foot: `<button class="btn btn-primary main" onclick="AccountsModule.saveAccount('${safeId}','${methodId || ''}')">💾 حفظ</button><button class="btn btn-secondary" onclick="AcModal.close('acAccModal')">إلغاء</button>`
    });
  },
  saveAccount: (safeId, methodId) => {
    const data = { name: AcModal.val('aa_name'), number: AcModal.val('aa_num'), limit: AcModal.val('aa_lim') };
    if (methodId) Safes.updateAccount(methodId, data);
    else { const r = Safes.addAccount(safeId, Object.assign(data, { provider: AcModal.val('aa_p') })); if (!r.ok) return UI.toast(r.msg, 'error'); }
    AcModal.close('acAccModal'); Core.save(); AccountsModule.render();
    if (document.getElementById('acSafeModal')) AccountsModule.openSafeSettings(safeId);
  },
  removeAccount: (id) => {
    if (!UI.confirm('تحذف الحساب ده؟')) return;
    const r = PayMethods.removeCustom(id); if (!r.ok) return UI.toast(r.msg, 'error');
    AcModal.close('acAccModal'); AcModal.close('acSafeModal'); AccountsModule._save();
  },

  /* ============================================================
     📋 تقفيل اليوم
     ============================================================ */
  _closeDay: null,
  openClose: (safeId, day) => {
    const rep = Safes.dayReport(safeId, day || Safes._day());
    AccountsModule._closeDay = rep.day;
    const s = Safes.get(safeId) || {}, M = Explain.money, admin = AccountsModule._admin();
    const det = (o) => { const k = Object.keys(o); return k.length ? `<small>(${k.map(x => `${x} ${M(o[x])}`).join(' • ')})</small>` : ''; };
    let sh = ''; try { const c = Shifts.current(); if (c && safeId === Safes.SHOP) sh = ` • الوردية المفتوحة من ${UI.dateTime(c.openedAt)}`; } catch (_) {}
    const closed = rep.closed;
    AcModal.open('acCloseModal', {
      wide: true,
      title: `📋 تقفيل يوم — ${UI.esc(s.name || '')}`,
      body: `<div class="ac-row" style="align-items:center;"><div style="flex:0 0 auto;min-width:0;"><input type="date" id="cl_day" class="form-input" value="${rep.day}" onchange="AccountsModule.openClose('${safeId}', this.value)"></div>
          <div class="ac-note" style="margin:0;">${closed ? `✅ اتقفل ${UI.dateTime(closed.at)}${closed.by ? ' • ' + UI.esc(closed.by) : ''}` : 'لسه مااتقفلش'}${sh}</div></div>
        <table class="ac-tbl" style="margin-top:10px;"><tr><th>الحساب</th><th>بدأ بـ</th><th>دخل</th><th>خرج</th><th>عمولة</th><th>آخر اليوم</th>${closed ? '' : '<th>اتعدّ فعلاً (اختيارى)</th>'}</tr>
        ${rep.rows.map(r => `<tr><td>${UI.esc(r.label)}</td><td>${M(r.start)}</td>
          <td class="ac-in">${r.in ? '+ ' + M(r.in) : '—'} ${det(r.inBy)}</td>
          <td class="ac-out">${r.out ? 'تم تنزيل ' + M(r.out) : '—'} ${det(r.outBy)}</td>
          <td class="ac-out">${r.fee ? M(r.fee) : '—'}</td><td><b>${M(r.end)}</b></td>
          ${closed ? '' : `<td><input type="number" class="form-input ac-mini" data-count="${r.methodId}" placeholder="${r.end}"></td>`}</tr>`).join('')}
        <tr class="tot"><td>الإجمالى</td><td>${M(rep.tot.start)}</td><td>+ ${M(rep.tot.in)}</td><td>تم تنزيل ${M(rep.tot.out)}</td><td>${M(rep.tot.fee)}</td><td>${M(rep.tot.end)}</td>${closed ? '' : '<td></td>'}</tr></table>
        ${closed && closed.diffs && closed.diffs.length ? `<div class="ac-note">الفروق وقت التقفيل: ${closed.diffs.map(d => `${UI.esc(PayMethods.shortName(d.methodId))} ${d.diff < 0 ? 'عجز' : 'زيادة'} ${M(Math.abs(d.diff))}${d.settled ? ' (اتسجّل)' : ''}`).join(' • ')}</div>` : ''}
        ${closed ? '' : `<div class="ac-note">لو كتبت «اتعدّ فعلاً» والرقم مختلف: ${admin ? 'هيسألك تسجّل الفرق — العجز مصروف والزيادة بتدخل الحساب من غير ما تزوّد الربح.' : 'الفرق بيتحفظ فى التقفيل والمدير يقرر.'}</div>`}`,
      foot: `${closed ? '' : `<button class="btn btn-success main" onclick="AccountsModule.doClose('${safeId}')">✅ اقفل اليوم</button>`}
        <button class="btn btn-secondary" onclick="AccountsModule.printClose('${safeId}')">🖨️ طباعة</button>
        <button class="btn btn-secondary" onclick="AccountsModule.sendClose('${safeId}')">📲 ابعته لصاحب المعرض</button>
        <button class="btn btn-secondary" onclick="AcModal.close('acCloseModal')">إغلاق</button>`
    });
  },
  doClose: (safeId) => {
    const counted = {};
    document.querySelectorAll('#acCloseModal [data-count]').forEach(i => { if (i.value !== '') counted[i.dataset.count] = parseFloat(i.value) || 0; });
    const rep = Safes.dayReport(safeId, AccountsModule._closeDay);
    const diffs = rep.rows.filter(r => counted[r.methodId] != null && Math.abs(counted[r.methodId] - r.end) >= 0.01);
    let settle = false;
    if (diffs.length && AccountsModule._admin()) {
      settle = UI.confirm(`فيه فرق فى ${diffs.length} حساب:\n${diffs.map(r => `${PayMethods.shortName(r.methodId)}: اتعدّ ${Explain.money(counted[r.methodId])} والمفروض ${Explain.money(r.end)}`).join('\n')}\n\nتسجّل الفرق دلوقتى؟ (العجز مصروف — الزيادة بتدخل الحساب)\n«إلغاء» = يتقفل اليوم والفرق يتحفظ بس`);
    }
    const r = Safes.closeDay(safeId, AccountsModule._closeDay, counted, settle);
    if (!r.ok) return UI.toast(r.msg, 'error');
    Core.save(); UI.toast('✅ اتقفل اليوم', 'success');
    AccountsModule.render(); AccountsModule.openClose(safeId, AccountsModule._closeDay);
  },
  printClose: (safeId) => {
    const rep = Safes.dayReport(safeId, AccountsModule._closeDay);
    const M = Explain.money;
    const body = (PrintKit.header ? PrintKit.header(`تقفيل يوم — ${UI.esc((Safes.get(safeId) || {}).name || '')}`, rep.day) : '') +
      `<table class="pk-table" style="width:100%;border-collapse:collapse;"><tr><th>الحساب</th><th>بدأ بـ</th><th>دخل</th><th>خرج</th><th>عمولة</th><th>آخر اليوم</th></tr>
      ${rep.rows.map(r => `<tr><td>${UI.esc(r.label)}</td><td>${M(r.start)}</td><td>${M(r.in)}</td><td>${r.out ? 'تم تنزيل ' + M(r.out) : '—'}</td><td>${M(r.fee)}</td><td>${M(r.end)}</td></tr>`).join('')}
      <tr><td><b>الإجمالى</b></td><td>${M(rep.tot.start)}</td><td>${M(rep.tot.in)}</td><td>${M(rep.tot.out)}</td><td>${M(rep.tot.fee)}</td><td><b>${M(rep.tot.end)}</b></td></tr></table>`;
    PrintKit.print(body, { title: 'تقفيل يوم' });
  },
  sendClose: (safeId) => {
    const phone = String((Core.get().settings || {}).ownerPhone || '').trim();
    const text = Safes.closeText(Safes.dayReport(safeId, AccountsModule._closeDay));
    if (!phone) return UI.toast('مفيش رقم موبايل صاحب المعرض — اكتبه من الإعدادات', 'error');
    UI.waSend(phone, text);
  }
};

if (typeof window !== 'undefined') window.AccountsModule = AccountsModule;
