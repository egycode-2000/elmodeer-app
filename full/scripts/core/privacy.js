/* ============================================================
   privacy.js — حجب عملاء وموردين عن الموظفين (V10)
   ============================================================
   المدير بيختار شخص أو أكتر (أو فئة كاملة) ويدوس "🔒 حجب":
     🔒 حسابه مخفى   ← الموظف يبيع له عادى، بس مايشوفش رصيده ولا كشفه
     ⛔ مخفى تماماً  ← الموظف مايشوفهوش خالص (قوايم، بحث، تقارير، مهام)
   ويختار الحجب على مين: كل الموظفين أو موظفين معينين.
   المدير نفسه بيشوف كل حاجة دايماً.
   ============================================================ */
'use strict';

const Privacy = {
  LEVELS: { balance: '🔒 حسابه مخفى', full: '⛔ مخفى تماماً' },

  _cfg: () => {
    const S = Core.get();
    if (!S.settings.privacy) S.settings.privacy = { contacts: {}, cats: {} };
    if (!S.settings.privacy.contacts) S.settings.privacy.contacts = {};
    if (!S.settings.privacy.cats) S.settings.privacy.cats = {};
    return S.settings.privacy;
  },

  _applies: (rule) => {
    if (!rule || !rule.level) return false;
    if (rule.users === 'all' || !rule.users) return true;
    const uid = (typeof Auth !== 'undefined' && Auth.userId) ? Auth.userId() : null;
    return Array.isArray(rule.users) && rule.users.includes(uid);
  },

  /* 'none' | 'balance' | 'full' للموظف اللى داخل دلوقتى */
  level: (c) => {
    if (!c || typeof Auth === 'undefined' || Auth.isAdmin()) return 'none';
    const P = Privacy._cfg();
    const rules = [P.contacts[c.id], c.type ? P.cats[c.type] : null].filter(r => Privacy._applies(r));
    if (rules.some(r => r.level === 'full')) return 'full';
    if (rules.some(r => r.level === 'balance')) return 'balance';
    return 'none';
  },
  visible: (c) => Privacy.level(c) !== 'full',
  canSeeBalance: (c) => Privacy.level(c) === 'none',
  byId: (id) => (Core.get().customers || []).find(x => x.id === id),
  active: () => { const P = Privacy._cfg(); return Object.keys(P.contacts).length + Object.keys(P.cats).length > 0; },

  /* قايمة ناس للموظف (بيشيل المخفيين تماماً) */
  filter: (list) => (typeof Auth === 'undefined' || Auth.isAdmin() || !Privacy.active()) ? list : (list || []).filter(Privacy.visible),
  /* للشاشات اللى بتعرض الأرصدة: بيشيل المخفيين بالمستويين */
  filterBalances: (list) => (typeof Auth === 'undefined' || Auth.isAdmin() || !Privacy.active()) ? list : (list || []).filter(Privacy.canSeeBalance),

  /* تقرير بيقرا S.customers ← بنديله النسخة المسموحة بس (وبنرجّعها بعدها) */
  withAllowed: (fn) => {
    if (typeof Auth === 'undefined' || Auth.isAdmin() || !Privacy.active()) return fn();
    const S = Core.get();
    const orig = S.customers;
    S.customers = orig.filter(Privacy.canSeeBalance);
    try { return fn(); } finally { S.customers = orig; }
  },

  guardBalance: (id) => {
    const c = Privacy.byId(id);
    if (c && !Privacy.canSeeBalance(c)) { UI.toast('🔒 حساب الشخص ده محجوب — كلّم المدير', 'info'); return false; }
    return true;
  },

  /* ---------- الإعداد (المدير) ---------- */
  set: (ids, level, users) => {
    const P = Privacy._cfg();
    (ids || []).forEach(id => {
      if (!level) delete P.contacts[id];
      else P.contacts[id] = { level, users: users && users.length ? users : 'all', at: new Date().toISOString() };
    });
    Core.log('حجب', `${level ? Privacy.LEVELS[level] : 'شيل الحجب'}: ${(ids || []).map(id => (Privacy.byId(id) || {}).name || id).join('، ')}`);
    Core.save();
  },
  setCat: (cat, level, users) => {
    const P = Privacy._cfg();
    if (!level) delete P.cats[cat];
    else P.cats[cat] = { level, users: users && users.length ? users : 'all', at: new Date().toISOString() };
    Core.log('حجب', `${level ? Privacy.LEVELS[level] : 'شيل الحجب'}: فئة ${cat === Core.SUPPLIER_TYPE ? 'كل الموردين' : cat}`);
    Core.save();
  },

  _q: '',
  _sel: null,

  openDialog: (preIds) => {
    if (typeof Auth === 'undefined' || !Auth.isAdmin()) return UI.toast('الحجب من المدير بس', 'error');
    Privacy._sel = new Set(preIds || []);
    Privacy._q = '';
    Privacy._paint();
  },
  close: () => document.getElementById('privacyModal')?.remove(),

  _paint: () => {
    const S = Core.get(), P = Privacy._cfg();
    const staff = Auth.users().filter(u => u.role !== 'admin' && u.active !== false);
    const q = Privacy._q.trim();
    let people = (S.customers || []);
    if (q) people = people.filter(c => (typeof SmartSearch !== 'undefined') ? SmartSearch.matches(q, [c.name, c.phone]) : c.name.includes(q));
    people = people.slice(0, 200);
    const tag = (r) => r ? `<span class="badge" style="font-size:10.5px;background:${r.level === 'full' ? '#fee2e2' : '#fef3c7'};color:${r.level === 'full' ? '#991b1b' : '#92400e'};">${Privacy.LEVELS[r.level]}${r.users !== 'all' ? ' (موظفين معينين)' : ''}</span>` : '';
    const cats = [...Core.custCats(), Core.SUPPLIER_TYPE];
    document.getElementById('privacyModal')?.remove();
    const m = document.createElement('div');
    m.id = 'privacyModal'; m.className = 'modal-overlay'; m.style.zIndex = '99990';
    m.innerHTML = `
      <div class="login-card" style="max-width:760px;width:min(760px,97vw);text-align:right;max-height:95vh;overflow:auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
          <b style="font-size:19px;">🔒 حجب عملاء وموردين عن الموظفين</b><button class="btn btn-secondary btn-sm" onclick="Privacy.close()">✕</button></div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px;line-height:1.8;">
          <b>🔒 حسابه مخفى</b>: الموظف يبيع له عادى بس مايشوفش رصيده ولا كشفه • <b>⛔ مخفى تماماً</b>: مايظهرش للموظف خالص. المدير بيشوف كل حاجة.</div>
        <div style="font-weight:800;margin-bottom:6px;">1️⃣ اختار نوع الحجب وعلى مين:</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;background:var(--bg-elevated);padding:10px;border-radius:10px;">
          <div><label class="form-label">نوع الحجب</label>
            <select id="pv_level" class="form-select"><option value="balance">🔒 حسابه مخفى</option><option value="full">⛔ مخفى تماماً</option><option value="">🔓 شيل الحجب</option></select></div>
          <div><label class="form-label">على مين؟</label>
            <select id="pv_users" class="form-select" onchange="document.getElementById('pv_userlist').style.display=this.value==='some'?'':'none'">
              <option value="all">كل الموظفين</option>${staff.length ? '<option value="some">موظفين معينين…</option>' : ''}</select>
            <div id="pv_userlist" style="display:none;margin-top:6px;">${staff.map(u => `<label style="display:block;font-size:13px;"><input type="checkbox" class="pv-user" value="${UI.esc(u.id)}"> ${UI.esc(u.name)}</label>`).join('')}</div></div>
        </div>
        <div style="font-weight:800;margin-bottom:6px;">2️⃣ طبّقه على مجموعة كاملة:</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          ${cats.map(c => `<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid var(--border,#e5e7eb);border-radius:10px;padding:4px 8px;">
            <b>${UI.esc(c === Core.SUPPLIER_TYPE ? '🚚 كل الموردين' : c)}</b> ${tag(P.cats[c])}
            <button class="btn btn-secondary btn-sm" onclick="Privacy._catDo('${UI.esc(c)}')">${P.cats[c] ? 'غيّر' : '🔒 حجب'}</button></span>`).join('')}
        </div>
        <div style="font-weight:800;margin-bottom:6px;">أو على أشخاص بعينهم — علّم عليهم:</div>
        <input type="text" class="form-input mb-2" placeholder="🔍 دوّر بالاسم أو الموبايل" value="${UI.esc(Privacy._q)}" oninput="Privacy._q=this.value;Privacy._paint();this&&setTimeout(()=>{const i=document.querySelector('#privacyModal input[type=text]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},0)">
        <div style="max-height:34vh;overflow:auto;border:1px solid var(--border,#e5e7eb);border-radius:10px;">
          ${people.map(c => `<label style="display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:1px solid var(--border,#f1f5f9);cursor:pointer;">
            <input type="checkbox" class="pv-pick" value="${c.id}" ${Privacy._sel.has(c.id) ? 'checked' : ''} onchange="this.checked?Privacy._sel.add(${c.id}):Privacy._sel.delete(${c.id})">
            <span style="flex:1;"><b>${UI.esc(c.name)}</b> <span style="font-size:11.5px;color:var(--text-secondary);">${c.type === Core.SUPPLIER_TYPE ? '🚚 مورد' : (c.type || '')}</span></span>
            ${tag(P.contacts[c.id])}</label>`).join('') || '<div class="text-center py-4 text-gray-400">مفيش نتايج</div>'}
        </div>
        <button class="btn btn-primary w-full mt-3" style="font-weight:900;" onclick="Privacy._applyDialog()">✅ طبّق على المعلّمين</button>
      </div>`;
    document.body.appendChild(m);
  },

  _readDialog: () => {
    const level = document.getElementById('pv_level')?.value || '';
    const users = document.getElementById('pv_users')?.value === 'some'
      ? [...document.querySelectorAll('.pv-user:checked')].map(i => i.value) : 'all';
    return { level, users };
  },
  _applyDialog: () => {
    const ids = [...Privacy._sel];
    if (!ids.length) return UI.toast('علّم على شخص على الأقل', 'error');
    const { level, users } = Privacy._readDialog();
    Privacy.set(ids, level, users === 'all' ? null : users);
    UI.toast(level ? `✅ ${Privacy.LEVELS[level]} — ${ids.length} شخص` : `🔓 اتشال الحجب عن ${ids.length} شخص`, 'success');
    Privacy._sel = new Set();
    Privacy._paint();
  },
  _catDo: (cat) => {
    const { level, users } = Privacy._readDialog();
    Privacy.setCat(cat, level, users === 'all' ? null : users);
    UI.toast(level ? `✅ ${Privacy.LEVELS[level]} — ${cat === Core.SUPPLIER_TYPE ? 'كل الموردين' : 'فئة ' + cat}` : '🔓 اتشال الحجب', 'success');
    Privacy._paint();
  }
};

if (typeof window !== 'undefined') window.Privacy = Privacy;
