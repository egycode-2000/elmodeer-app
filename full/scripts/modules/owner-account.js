/* ============================================================
   owner-account.js — حساب صاحب المعرض (V10)
   ============================================================
   المحاسبة الصح: المسحوبات الشخصية مش مصروف ومابتتخصمش من
   الربح — بتتخصم من حق صاحب المعرض فى الشغل (رأس ماله).

   الكارت بيقول لصاحب المعرض 3 أرقام بلغة بسيطة:
     كسبت كام • سحبت كام • فضل فى الشغل كام
   ولو سحب أكتر من المكسب ← تحذير إنه بياكل من رأس المال.
   ومعاه مثال توضيحى يفهمه أى حد.

   اختيارى: "مرتب صاحب المعرض" بند مصروفات — مرتب ثابت بيتطرح
   من الربح زى أى مرتب، واللى يتسحب زيادة عليه يبقى مسحوبات.
   ============================================================ */
'use strict';

const OwnerAccount = {
  SALARY_BUCKET: 'مرتب صاحب المعرض',

  _range: (ym) => {
    ym = ym || new Date().toISOString().slice(0, 7);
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
    const drawings = all.filter(e => e.kind === 'personal').reduce((a, e) => a + (e.amount || 0), 0);
    const retLost = PL.returnsLoss;
    const r = (n) => Math.round(n * 100) / 100;
    const profit = PL.net;   // فيه الهالك وأرباح سحب الموردين كمان
    return { ym: R.ym, y: R.y, m: R.m, sales: r(sales), cogs: r(cogs), exps: r(PL.expenses), retLost: r(retLost), waste: PL.wasteLoss, salary: r(salary),
             profit, drawings: r(drawings), left: r(profit - drawings) };
  },

  /* 💡 الشرح بالأرقام الحقيقية — ولو الشهر فاضى بمثال */
  _explain: (D) => {
    const M = Explain.money;
    const real = D.sales > 0;
    const p = real ? D : { sales: 100000, cogs: 70000, exps: 10000, profit: 20000, drawings: 15000, left: 5000 };
    const head = real ? 'بأرقامك الشهر ده:' : 'مثال (لسه مفيش أرقام كفاية الشهر ده):';
    const lines = [
      `🛒 بعت بـ <b>${M(p.sales)}</b>`,
      `📦 تمن البضاعة اللى اتباعت <b>${M(p.cogs)}</b> • 💸 المصاريف <b>${M(p.exps)}</b>`,
      p.profit >= 0 ? `💰 يبقى المعرض <b>كسب ${M(p.profit)}</b> — ده مكسب الشغل نفسه` : `📉 يبقى المعرض <b>خسر ${M(-p.profit)}</b> الشهر ده`,
      `👤 انت سحبت لبيتك <b>${M(p.drawings)}</b>`
    ];
    let end;
    if (p.left >= 0) end = `✅ يبقى <b>${M(p.left)} فضلوا فى الشغل</b> — بيكبّروا رأس مال المعرض وتشترى بيهم بضاعة أكتر.`;
    else end = `⚠️ سحبت <b>أكتر من المكسب بـ ${M(-p.left)}</b> — يعنى الفلوس دى اتاخدت من رأس مال المعرض نفسه (من تمن البضاعة اللى المفروض تتشرى تانى). لو ده اتكرر، البضاعة هتقل والشغل هيصغر من غير ما تحس.`;
    const why = `<div style="margin-top:8px;font-size:12.5px;color:var(--text-secondary);line-height:1.9;">
      📚 <b>ليه المسحوبات مابتتطرحش من الربح؟</b> لأن الربح بيقيس <b>الشغل كسبان ولا لأ</b>، والمسحوبات بتقيس <b>انت بتاخد من الشغل قد إيه</b>.
      لو خلطناهم، شهر تسحب فيه كتير هيبان كأن الشغل خسران وهو كسبان. الشركات الكبيرة بتعمل كده بالظبط: الربح يتحسب الأول، وبعدين أصحابها ياخدوا منه.</div>`;
    return `<div style="font-weight:800;margin-bottom:4px;">${head}</div>
      <div style="line-height:2;font-size:13.5px;">${lines.join('<br>')}<br>${end}</div>${why}`;
  },

  cardHTML: (ym) => {
    if (typeof Auth !== 'undefined' && !Auth.isAdmin()) return '';
    const D = OwnerAccount.month(ym);
    const M = Explain.money;
    const months = (typeof ReportsModule !== 'undefined' && ReportsModule.MONTHS) || [];
    const over = D.left < -0.01 && D.drawings > 0;
    const hasSalaryBucket = (Core.get().settings.expenseBuckets || []).includes(OwnerAccount.SALARY_BUCKET);
    return `
      <div class="card hide-print" style="margin-bottom:18px;border-top:4px solid ${over ? '#dc2626' : '#a07d1c'};">
        <h3 class="card-title" style="font-size:16px;margin-bottom:10px;">👤 حساب صاحب المعرض — ${UI.esc(months[D.m - 1] || D.ym)} ${D.y}</h3>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;text-align:center;">
          <div class="p-3 tint-green rounded"><div class="text-xs">${D.profit >= 0 ? '💰 المعرض كسب' : '📉 المعرض خسر'}</div><div class="text-xl font-black">${M(Math.abs(D.profit))}</div><div style="font-size:10.5px;opacity:.75;">بعد تمن البضاعة والمصاريف</div></div>
          <div class="p-3 tint-blue rounded"><div class="text-xs">👤 انت سحبت</div><div class="text-xl font-black">${M(D.drawings)}</div><div style="font-size:10.5px;opacity:.75;">مسحوبات صاحب المعرض</div></div>
          <div class="p-3 rounded" style="background:${over ? '#fee2e2' : '#0f2a44'};color:${over ? '#991b1b' : '#fff'};">
            <div class="text-xs" style="${over ? '' : 'color:#e8d9a8;'}">${over ? '⚠️ اتاخد من رأس المال' : '🏦 فضل فى الشغل'}</div>
            <div class="text-xl font-black">${M(Math.abs(D.left))}</div></div>
        </div>
        ${over ? `<div style="margin-top:10px;background:#fee2e2;color:#991b1b;border-radius:10px;padding:9px 12px;font-weight:800;font-size:13.5px;">
          ⚠️ الشهر ده سحبت أكتر من المكسب بـ ${M(-D.left)} — يعنى بتاكل من رأس المال. خفّف السحب لحد ما الشغل يعوّض.</div>` : ''}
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
