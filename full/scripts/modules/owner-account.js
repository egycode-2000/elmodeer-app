/* ============================================================
   owner-account.js — حساب صاحب المعرض (V10)
   ============================================================
   المحاسبة الصح: المسحوبات الشخصية مش مصروف ومابتتخصمش من
   الربح — بتتخصم من حق صاحب المعرض فى الشغل (رأس ماله).

   الكارت بيقول لصاحب المعرض 4 أرقام بلغة بسيطة:
     كسبت كام • سحبت كام • حطيت كام • زاد فى رأس المال كام
   ➕ V20.6: زاد فى رأس المال = المكسب − السحب + إيداعات «👤 من صاحب المعرض»
     (السحب ProfitLedger.summary().personal • الإيداع Deposits.total('owner'))
   ولو سحب أكتر من المكسب ← تحذير إنه بياكل من رأس المال.
   ومعاه مثال توضيحى يفهمه أى حد.

   اختيارى: "مرتب صاحب المعرض" بند مصروفات — مرتب ثابت بيتطرح
   من الربح زى أى مرتب، واللى يتسحب زيادة عليه يبقى مسحوبات.
   ============================================================ */
'use strict';

const OwnerAccount = {
  SALARY_BUCKET: 'مرتب صاحب المعرض',

  _range: (ym) => {
    ym = ym || Core.localMonth(new Date().toISOString());   // V20.6: الشهر بتوقيت المعرض مش UTC
    const [y, m] = ym.split('-').map(Number);
    return { from: new Date(y, m - 1, 1), to: new Date(y, m, 0, 23, 59, 59, 999), ym, y, m };
  },

  month: (ym) => {
    const S = Core.get();
    const R = OwnerAccount._range(ym);
    const inR = (iso) => { const d = new Date(iso); return d >= R.from && d <= R.to; };
    const invs = SalesBook.invoices().filter(v => inR(v.date));   // ✏️ V19.6: + فروق التعديل بتاريخها
    // 🧮 V19.9 (P1-1): نفس دالة الربح بتاعة لوحة التحكم والتقارير
    const PL = ProfitLedger.summary(inR);
    const sales = PL.revenue;
    const cogs = PL.cogs;
    const all = (S.expenses || []).filter(e => inR(e.date));
    const biz = all.filter(e => (e.kind || 'business') === 'business');
    const exps = biz.reduce((a, e) => a + (e.amount || 0), 0);
    const salary = biz.filter(e => e.bucket === OwnerAccount.SALARY_BUCKET).reduce((a, e) => a + (e.amount || 0), 0);
    const drawings = PL.personal;
    const deposited = Deposits.total('owner', inR);
    const retLost = PL.returnsLoss;
    const r = (n) => Math.round(n * 100) / 100;
    const profit = PL.net;   // فيه الهالك وأرباح سحب الموردين كمان
    return { ym: R.ym, y: R.y, m: R.m, sales: r(sales), cogs: r(cogs), exps: r(PL.expenses), retLost: r(retLost), waste: PL.wasteLoss, salary: r(salary),
             profit, drawings: r(drawings), deposited, left: r(profit - drawings + deposited) };
  },

  /* الصافى بينك وبين المعرض (حطيت − سحبت) بالكلام */
  netText: (n) => Math.abs(n) < 0.01 ? 'خالص' : n > 0 ? `حطيت أكتر من اللى سحبته بـ ${Explain.money(n)}` : `سحبت أكتر من اللى حطيته بـ ${Explain.money(-n)}`,

  /* 📒 سحب وإيداع صاحب المعرض فى الشهر (الأحدث فوق) — نفس صفوف «سجل الحركات» */
  moves: (ym) => {
    const R = OwnerAccount._range(ym), inR = (iso) => { const d = new Date(iso); return d >= R.from && d <= R.to; };
    return TxBook.rows({ types: ['dep', 'exp'], inRange: inR }).filter(r => !r.cancelled && ((r.t === 'dep' && r.sub === 'owner') || (r.t === 'exp' && r.sub === 'personal')));
  },
  _movesHTML: (D) => {
    const L = OwnerAccount.moves(D.ym); if (!L.length) return '';
    const n = 5, note = (r) => r.t === 'dep' ? r.note : r.desc.split(' — ').slice(1).filter(x => !x.startsWith('سحب صاحب المعرض')).join(' — ');
    return `<div style="margin-top:12px;border-top:1px dashed var(--border);padding-top:10px;">
      <div style="font-weight:800;font-size:13.5px;margin-bottom:6px;">📒 حركات صاحب المعرض الشهر ده</div>
      ${L.slice(0, n).map(r => `<div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:4px 0;"><span>${r.t === 'dep' ? '➕ إيداع' : '➖ سحب'}${note(r) ? ' — ' + UI.esc(note(r)) : ''} — ${UI.esc(r.method)} <small style="opacity:.65;">${UI.esc(Explain.date(r.date))}</small></span><b style="white-space:nowrap;color:${r.t === 'dep' ? '#10b981' : '#ef4444'};">${UI.esc(Explain.money(r.amount))}</b></div>`).join('')}
      ${L.length > n ? `<div style="font-size:12px;opacity:.7;padding:2px 0;">و${L.length - n} حركة كمان فى «سجل الحركات»</div>` : ''}
      <div style="display:flex;justify-content:space-between;gap:10px;font-size:13px;border-top:1px solid var(--border);padding-top:6px;margin-top:4px;"><span>الصافى بينك وبين المعرض الشهر ده</span><b>${UI.esc(OwnerAccount.netText(D.deposited - D.drawings))}</b></div>
    </div>`;
  },
  _oldHTML: () => {
    if (!Deposits.enabled()) return '';
    const T = Deposits.totals(); if (!T.noneCount) return '';
    return `<div style="margin-top:10px;background:#fef9c3;color:#854d0e;border-radius:10px;padding:9px 12px;font-size:13px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
      <span>❔ فيه <b>${T.noneCount}</b> إيداع قديم من غير بند بإجمالى <b>${Explain.money(T.none)}</b>. مش محسوبين فى رأس المال لحد ما تحدد كل واحد كان إيه.</span>
      <button class="btn btn-secondary btn-sm" onclick="TxLog.openDeposits('none')">🏷️ حدّدهم</button></div>`;
  },

  /* 💡 الشرح بالأرقام الحقيقية — ولو الشهر فاضى بمثال */
  _explain: (D) => {
    const M = Explain.money;
    const real = D.sales > 0;
    const p = real ? D : { sales: 100000, cogs: 70000, exps: 10000, profit: 20000, drawings: 15000, deposited: 0, left: 5000 };
    const head = real ? 'بأرقامك الشهر ده:' : 'مثال (لسه مفيش أرقام كفاية الشهر ده):';
    const lines = [
      `🛒 بعت بـ <b>${M(p.sales)}</b>`,
      `📦 تمن البضاعة اللى اتباعت <b>${M(p.cogs)}</b> • 💸 المصاريف <b>${M(p.exps)}</b>`,
      p.profit >= 0 ? `💰 يبقى المعرض <b>كسب ${M(p.profit)}</b> — ده مكسب الشغل نفسه` : `📉 يبقى المعرض <b>خسر ${M(-p.profit)}</b> الشهر ده`,
      `➖ انت سحبت لبيتك <b>${M(p.drawings)}</b>`
    ];
    if (p.deposited > 0) lines.push(`➕ وحطيت من جيبك <b>${M(p.deposited)}</b>`);
    let end;
    if (p.left >= 0) end = `✅ يبقى رأس مال المعرض <b>زاد ${M(p.left)}</b> — تقدر تشترى بيهم بضاعة أكتر.`;
    else if (p.drawings - p.deposited <= 0.01) end = `📉 يبقى رأس مال المعرض <b>نقص ${M(-p.left)}</b> بسبب خسارة الشهر، مش بسبب السحب.`;
    else if (p.profit < 0) end = `⚠️ يبقى رأس مال المعرض <b>نقص ${M(-p.left)}</b>: خسارة الشهر ومعاها اللى سحبته زيادة عن اللى حطيته.`;
    else end = `⚠️ سحبت <b>أكتر من المكسب بـ ${M(-p.left)}</b> — يعنى الفلوس دى اتاخدت من رأس مال المعرض نفسه (من تمن البضاعة اللى المفروض تتشرى تانى). لو ده اتكرر، البضاعة هتقل والشغل هيصغر من غير ما تحس.`;
    const why = `<div style="margin-top:8px;font-size:12.5px;color:var(--text-secondary);line-height:1.9;">
      📚 <b>ليه المسحوبات مابتتطرحش من الربح؟</b> لأن الربح بيقيس <b>الشغل كسبان ولا لأ</b>، والمسحوبات بتقيس <b>انت بتاخد من الشغل قد إيه</b>.
      لو خلطناهم، شهر تسحب فيه كتير هيبان كأن الشغل خسران وهو كسبان. الشركات الكبيرة بتعمل كده بالظبط: الربح يتحسب الأول، وبعدين أصحابها ياخدوا منه.
      <br>➕ <b>والإيداع؟</b> نفس الفكرة: لما ترجّع فلوس أو تحط من جيبك، رأس المال يزيد والربح زى ما هو.</div>`;
    return `<div style="font-weight:800;margin-bottom:4px;">${head}</div>
      <div style="line-height:2;font-size:13.5px;">${lines.join('<br>')}<br>${end}</div>${why}`;
  },

  cardHTML: (ym) => {
    if (typeof Auth !== 'undefined' && !Auth.isAdmin()) return '';
    const D = OwnerAccount.month(ym);
    const M = Explain.money;
    const months = (typeof ReportsModule !== 'undefined' && ReportsModule.MONTHS) || [];
    const over = D.left < -0.01 && D.drawings - D.deposited > 0.01, less = !over && D.left < -0.01;
    const hasSalaryBucket = (Core.get().settings.expenseBuckets || []).includes(OwnerAccount.SALARY_BUCKET);
    return `
      <div class="card hide-print" style="margin-bottom:18px;border-top:4px solid ${over ? '#dc2626' : '#a07d1c'};">
        <h3 class="card-title" style="font-size:16px;margin-bottom:10px;">👤 حساب صاحب المعرض — ${UI.esc(months[D.m - 1] || D.ym)} ${D.y}</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;text-align:center;">
          <div class="p-3 tint-green rounded"><div class="text-xs">${D.profit >= 0 ? '💰 المعرض كسب' : '📉 المعرض خسر'}</div><div class="text-xl font-black">${M(Math.abs(D.profit))}</div><div style="font-size:10.5px;opacity:.75;">بعد تمن البضاعة والمصاريف</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">➖ انت سحبت</div><div class="text-xl font-black">${M(D.drawings)}</div><div style="font-size:10.5px;opacity:.75;">مسحوبات صاحب المعرض</div></div>
          ${Deposits.enabled() || D.deposited > 0 ? `<div class="p-3 tint-green rounded"><div class="text-xs">➕ انت حطيت</div><div class="text-xl font-black">${M(D.deposited)}</div><div style="font-size:10.5px;opacity:.75;">إيداعات صاحب المعرض</div></div>` : ''}
          <div class="p-3 rounded" style="background:${over || less ? '#fee2e2' : '#0f2a44'};color:${over || less ? '#991b1b' : '#fff'};">
            <div class="text-xs" style="${over || less ? '' : 'color:#e8d9a8;'}">${over ? '⚠️ اتاخد من رأس المال' : less ? '📉 نقص من رأس المال' : '🏦 زاد فى رأس المال'}</div>
            <div class="text-xl font-black">${M(Math.abs(D.left))}</div><div style="font-size:10.5px;opacity:.75;">${D.profit >= 0 ? 'المكسب' : 'الخسارة'} والسحب والإيداع مع بعض</div></div>
        </div>
        ${over ? `<div style="margin-top:10px;background:#fee2e2;color:#991b1b;border-radius:10px;padding:9px 12px;font-weight:800;font-size:13.5px;">
          ⚠️ ${D.profit < 0 ? `الشهر ده خسران وانت سحبت كمان، ورأس المال نقص ${M(-D.left)}.` : `الشهر ده سحبت أكتر من المكسب بـ ${M(-D.left)} — يعنى بتاكل من رأس المال.`} خفّف السحب لحد ما الشغل يعوّض.</div>` : ''}
        ${OwnerAccount._movesHTML(D)}
        ${OwnerAccount._oldHTML()}
        <details style="margin-top:10px;" ${over ? 'open' : ''}>
          <summary style="cursor:pointer;font-weight:800;color:#a07d1c;">💡 يعنى إيه الأرقام دى؟ (مثال توضيحى)</summary>
          <div style="background:var(--bg-elevated);border-radius:10px;padding:10px 12px;margin-top:8px;">${OwnerAccount._explain(D)}</div>
          <div style="margin-top:8px;font-size:12.5px;line-height:1.9;">💼 <b>عاوز تحدد لنفسك مرتب ثابت كل شهر؟</b> سجّله مصروف فى بند "${OwnerAccount.SALARY_BUCKET}" — بيتطرح من الربح زى مرتب أى موظف، واللى تسحبه زيادة عليه سجّله مسحوبات.
            ${D.salary > 0 ? `<br>📌 مرتبك الشهر ده: <b>${M(D.salary)}</b> (محسوب جوه المصاريف)` : ''}
            ${hasSalaryBucket ? '' : `<button class="btn btn-secondary btn-sm" style="margin-inline-start:6px;" onclick="OwnerAccount.addSalaryBucket()">➕ ضيف البند</button>`}</div>
        </details>
      </div>`;
  },

  addSalaryBucket: () => {
    const S = Core.get();
    if (!S.settings.expenseBuckets.includes(OwnerAccount.SALARY_BUCKET)) S.settings.expenseBuckets.push(OwnerAccount.SALARY_BUCKET);
    Core.log('بند مصروفات جديد', OwnerAccount.SALARY_BUCKET);
    Core.save();
    UI.toast(`✅ اتضاف بند "${OwnerAccount.SALARY_BUCKET}" — هتلاقيه فى المصروفات`, 'success');
    if (typeof DashboardModule !== 'undefined' && document.querySelector('#page-dashboard.active')) DashboardModule.render();
  }
};

if (typeof window !== 'undefined') window.OwnerAccount = OwnerAccount;
