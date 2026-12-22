/* ============================================================
   dash-layout.js — ترتيب لوحة التحكم (V10)
   ============================================================
   صاحب المعرض بيختار من الإعدادات (كارت 🏠 لوحة التحكم):
   • الأقسام وترتيبها: الزراير السريعة • مهام النهارده (الإشعارات)
     • كارت صاحب المعرض • كروت الأرقام
   • كل زرار: يظهر ولا لأ • مكانه (فوق ولا تحت) • حجمه (كبير •
     صغير • جوه "⋯ المزيد")
   • كل كارت رقم: يظهر ولا لأ • مكانه • حجمه (عادى • عريض)
   ولكل دور (المدير • الموظف) ترتيبه المستقل — ومعاينة حية جنبه.
   ============================================================ */
'use strict';

const DashLayout = {
  BLOCKS: [
    { key: 'actions', label: '⚡ الزراير السريعة' },
    { key: 'tasks',   label: '📋 مهام النهارده (الإشعارات)' },
    { key: 'owner',   label: '👑 حساب صاحب المعرض' },
    { key: 'cards',   label: '📊 كروت الأرقام' }
  ],
  CARDS: [
    { key: 'safe',                label: '💵 أرصدة الخزنة والحسابات' },
    { key: 'salesTotal',          label: '💰 إجمالى المبيعات' },
    { key: 'netSales',            label: '🧮 صافى المبيعات (بعد المرتجع)' },
    { key: 'profit',              label: '📈 صافى الأرباح' },
    { key: 'suppliesTotal',       label: '📦 إجمالى التوريدات' },
    { key: 'paidSuppliers',       label: '✅ المدفوع للموردين' },
    { key: 'owedSuppliers',       label: '🚚 الموردين: علينا ولينا' },
    { key: 'customerDebts',       label: '🟢 متبقى على العملاء (لينا)' },
    { key: 'personalWithdrawals', label: '👑 مسحوبات صاحب المعرض' },
    { key: 'lowStock',            label: '⚠️ أصناف قربت تخلص' },
    { key: 'inventoryValue',      label: '💎 قيمة المخزون' },
    { key: 'returns',             label: '↩️ إجمالى المرتجعات', defOff: true }
  ],
  SIZES: { big: 'كبير', small: 'صغير', more: 'جوه ⋯ المزيد' },

  _role: (isAssistant) => isAssistant ? 'assistant' : 'admin',

  /* الترتيب المحفوظ — ولو مفيش، بنبنيه من الإعدادات القديمة (toggles) */
  get: (isAssistant) => {
    const S = Core.get(), role = DashLayout._role(isAssistant);
    const all = S.settings.dashLayout || {};
    const saved = all[role] || {};
    const qa = (isAssistant ? S.settings.quickActionsAssistant : S.settings.quickActions) || {};
    const dc = (isAssistant ? S.settings.dashboardCardsAssistant : S.settings.dashboardCards) || {};
    const defs = DashboardModule._actionDefs();
    const merge = (savedList, base, mk) => {
      const out = [], seen = new Set();
      (savedList || []).forEach(x => { if (base.some(b => b.key === x.key) && !seen.has(x.key)) { out.push(Object.assign(mk(base.find(b => b.key === x.key)), x)); seen.add(x.key); } });
      // زرار أو كارت جديد اتضاف فى نسخة جديدة ← بيتحط بعد اللى قبله فى الترتيب الأصلى (مش آخر القايمة)
      base.forEach((b, bi) => {
        if (seen.has(b.key)) return;
        const prev = bi > 0 ? out.findIndex(x => x.key === base[bi - 1].key) : -1;
        if (prev >= 0) out.splice(prev + 1, 0, mk(b)); else out.push(mk(b));
        seen.add(b.key);
      });
      return out;
    };
    return {
      moreBtn: saved.moreBtn === true,   // ⋯ زرار المزيد — اختيارى (الافتراضى مقفول)
      blocks: merge(saved.blocks, DashLayout.BLOCKS, (b) => ({ key: b.key, on: true })),
      actions: merge(saved.actions, defs, (a) => ({ key: a.key, on: qa[a.key] !== false, size: a.main ? 'big' : 'more' })),
      cards: merge(saved.cards, DashLayout.CARDS, (c) => ({ key: c.key, on: c.defOff ? dc[c.key] === true : dc[c.key] !== false, size: 'normal' }))
    };
  },
  save: (isAssistant, layout) => {
    const S = Core.get();
    S.settings.dashLayout = Object.assign({}, S.settings.dashLayout || {}, { [DashLayout._role(isAssistant)]: layout });
    Core.save();
  },
  reset: (isAssistant) => {
    const S = Core.get();
    if (S.settings.dashLayout) delete S.settings.dashLayout[DashLayout._role(isAssistant)];
    Core.save();
  },

  /* ---------- ⚙️ كارت الإعدادات ---------- */
  _tab: 'admin',
  _sec: 'actions',
  settingsHTML: () => {
    const isAsst = DashLayout._tab === 'assistant';
    const L = DashLayout.get(isAsst);
    const defs = DashboardModule._actionDefs();
    const arrows = (list, i) => `<button class="btn btn-secondary btn-sm" ${i === 0 ? 'disabled' : ''} title="فوق" onclick="DashLayout.move('${list}',${i},-1)">▲</button>
      <button class="btn btn-secondary btn-sm" ${i === L[list].length - 1 ? 'disabled' : ''} title="تحت" onclick="DashLayout.move('${list}',${i},1)">▼</button>`;
    const tog = (list, i, on) => `<label class="toggle-switch"><input type="checkbox" ${on ? 'checked' : ''} onchange="DashLayout.set('${list}',${i},'on',this.checked)"><span class="slider"></span></label>`;
    const row = (inner, on) => `<div style="display:flex;align-items:center;gap:8px;padding:7px 8px;border-bottom:1px solid var(--border);${on ? '' : 'opacity:.5;'}">${inner}</div>`;
    const blocks = L.blocks.map((b, i) => row(`<span style="flex:1;font-weight:800;">${(DashLayout.BLOCKS.find(x => x.key === b.key) || {}).label}</span>${arrows('blocks', i)}${tog('blocks', i, b.on)}`, b.on)).join('');
    const actions = L.actions.map((a, i) => { const d = defs.find(x => x.key === a.key) || {};
      return row(`<span style="width:28px;height:28px;border-radius:8px;background:${d.color};display:inline-flex;align-items:center;justify-content:center;">${d.icon}</span>
        <span style="flex:1;font-weight:800;">${UI.esc(d.label || a.key)}</span>
        <select class="form-select" style="width:auto;padding:4px 8px;font-size:12.5px;" onchange="DashLayout.set('actions',${i},'size',this.value)">${Object.entries(DashLayout.SIZES).filter(([k]) => L.moreBtn || k !== 'more').map(([k, l]) => `<option value="${k}" ${(a.size === k || (!L.moreBtn && k === 'small' && a.size === 'more')) ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${arrows('actions', i)}${tog('actions', i, a.on)}`, a.on); }).join('');
    const cards = L.cards.map((c, i) => row(`<span style="flex:1;font-weight:800;">${(DashLayout.CARDS.find(x => x.key === c.key) || {}).label}</span>
        <select class="form-select" style="width:auto;padding:4px 8px;font-size:12.5px;" onchange="DashLayout.set('cards',${i},'size',this.value)"><option value="normal" ${c.size !== 'wide' ? 'selected' : ''}>عادى</option><option value="wide" ${c.size === 'wide' ? 'selected' : ''}>عريض</option></select>
        ${arrows('cards', i)}${tog('cards', i, c.on)}`, c.on)).join('');
    const secBtn = (k, l) => `<button class="btn btn-sm ${DashLayout._sec === k ? 'btn-primary' : 'btn-secondary'}" onclick="DashLayout._sec='${k}';DashLayout.repaint()">${l}</button>`;
    return `
      <div style="display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap;">
        <button class="btn btn-sm ${!isAsst ? 'btn-primary' : 'btn-secondary'}" onclick="DashLayout._tab='admin';DashLayout.repaint()">👑 شاشة المدير</button>
        <button class="btn btn-sm ${isAsst ? 'btn-primary' : 'btn-secondary'}" onclick="DashLayout._tab='assistant';DashLayout.repaint()">🧑‍💼 شاشة الموظف</button>
        <span style="flex:1"></span>
        <button class="btn btn-sm btn-secondary" onclick="DashLayout.reset(${isAsst});DashLayout.repaint()">↩️ رجّع الترتيب الأصلى</button>
      </div>
      <div class="dl-wrap" style="display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:14px;">
        <div>
          <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap;">${secBtn('blocks', '🧱 الأقسام')}${secBtn('actions', '⚡ الزراير')}${secBtn('cards', '📊 الكروت')}</div>
          ${DashLayout._sec === 'actions' ? `<label style="display:flex;align-items:center;gap:8px;padding:8px 10px;margin-bottom:8px;border:1.5px solid var(--border);border-radius:10px;cursor:pointer;font-weight:800;">
            <label class="toggle-switch"><input type="checkbox" ${L.moreBtn ? 'checked' : ''} onchange="DashLayout.setMore(this.checked)"><span class="slider"></span></label>
            ⋯ زرار "المزيد" <span style="font-weight:600;font-size:12px;color:var(--text-secondary);">${L.moreBtn ? '(مفتوح — فيه زراير مستخبية جواه)' : '(مقفول — كل الزراير ظاهرة على طول)'}</span></label>` : ''}
          <div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px;">${DashLayout._sec === 'blocks' ? 'رتّب أقسام الشاشة: مين فوق ومين تحت — واقفل اللى مش محتاجه.' : DashLayout._sec === 'actions' ? 'كل زرار: يظهر ولا لأ • مكانه بالأسهم • حجمه. الزرار بيظهر بس للى عنده صلاحيته.' : 'كروت الأرقام: اختار اللى يظهر ورتّبه، والمهم خليه عريض.'}</div>
          <div style="border:1px solid var(--border);border-radius:12px;max-height:440px;overflow:auto;">${DashLayout._sec === 'blocks' ? blocks : DashLayout._sec === 'actions' ? actions : cards}</div>
        </div>
        <div>
          <div style="font-weight:900;margin-bottom:6px;">👁️ معاينة حية</div>
          <div style="border:2px dashed var(--gold,#c9a227);border-radius:12px;height:470px;overflow:hidden;position:relative;background:var(--bg-body,#f8fafc);">
            <div id="dlPreview" style="position:absolute;top:0;right:0;width:200%;transform:scale(.5);transform-origin:top right;pointer-events:none;padding:10px;">${DashboardModule.html(isAsst, true)}</div>
          </div>
        </div>
      </div>
      <style>@media (max-width:900px){.dl-wrap{grid-template-columns:1fr!important;}}</style>`;
  },
  repaint: () => { const el = document.getElementById('dashLayoutBox'); if (el) el.innerHTML = DashLayout.settingsHTML(); },
  move: (list, i, d) => {
    const isAsst = DashLayout._tab === 'assistant', L = DashLayout.get(isAsst), arr = L[list], j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    DashLayout.save(isAsst, L); DashLayout.repaint();
  },
  /* 🔁 الزرار اللى يتحط مكان الزرار الكبير اللى اتقفل (فى نفس مكانه وبنفس الحجم) */
  replaceDialog: (i) => {
    const isAsst = DashLayout._tab === 'assistant', L = DashLayout.get(isAsst), defs = DashboardModule._actionDefs();
    const off = L.actions[i], offDef = defs.find(d => d.key === off.key) || {};
    const cands = L.actions.map((a, j) => ({ a, j, d: defs.find(d => d.key === a.key) || {} })).filter(x => x.j !== i && !(x.a.on && x.a.size === 'big'));
    document.getElementById('dlReplace')?.remove();
    const m = document.createElement('div');
    m.id = 'dlReplace'; m.className = 'modal-overlay'; m.style.zIndex = '9995';
    m.innerHTML = `<div class="login-card" style="max-width:520px;width:min(520px,96vw);text-align:right;max-height:90vh;overflow:auto;">
      <h3 style="font-weight:900;font-size:18px;margin-bottom:4px;">🔁 تحط إيه مكان "${UI.esc(offDef.label || '')}"؟</h3>
      <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:10px;">الزرار اللى تختاره هيبقى كبير وفى نفس المكان.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;">${cands.map(x => `
        <button class="btn" style="background:${x.d.color};color:#fff;border:none;border-radius:12px;padding:12px 6px;font-weight:900;" onclick="DashLayout.replaceWith(${i},${x.j})">
          <div style="font-size:22px;">${x.d.icon}</div>${UI.esc(x.d.label || x.a.key)}</button>`).join('')}</div>
      <button class="btn btn-secondary w-full mt-3" data-esc onclick="document.getElementById('dlReplace').remove()">سيبه فاضى — الباقى يتوزّع على المساحة</button></div>`;
    document.body.appendChild(m);
  },
  replaceWith: (i, j) => {
    const isAsst = DashLayout._tab === 'assistant', L = DashLayout.get(isAsst), arr = L.actions;
    const pick = Object.assign(arr[j], { on: true, size: 'big' });
    arr.splice(j, 1);
    arr.splice(j < i ? i - 1 : i, 0, pick);   // ييجى مكان القديم بالظبط (قبله)
    // القديم يفضل وراه مقفول
    DashLayout.save(isAsst, L);
    document.getElementById('dlReplace')?.remove();
    DashLayout.repaint();
    UI.toast('✅ اتحط مكانه', 'success');
  },

  setMore: (on) => { const isAsst = DashLayout._tab === 'assistant', L = DashLayout.get(isAsst); L.moreBtn = !!on; DashLayout.save(isAsst, L); DashLayout.repaint(); },
  set: (list, i, field, val) => {
    const isAsst = DashLayout._tab === 'assistant', L = DashLayout.get(isAsst);
    if (!L[list][i]) return;
    // 🔁 قفلت زرار كبير ← تحط مكانه إيه؟
    if (list === 'actions' && field === 'on' && !val && L.actions[i].on && L.actions[i].size === 'big') {
      L.actions[i].on = false; DashLayout.save(isAsst, L); DashLayout.repaint();
      return DashLayout.replaceDialog(i);
    }
    L[list][i][field] = val;
    DashLayout.save(isAsst, L); DashLayout.repaint();
  }
};

if (typeof window !== 'undefined') window.DashLayout = DashLayout;
