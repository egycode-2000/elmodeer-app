/* ④ الإشعارات اللى تجيلى — كل حدث فى CloudCatalog ليه مفتاح + حد مبلغ + موظف معيّن */
'use strict';
const PrefsScreen = {
  p: null,
  load: async () => {
    if (!Data.config) Data.config = await Api.call('cloud_config');
    const base = CloudCatalog.defaultPrefs();
    const cur = Data.config.prefs || {};
    PrefsScreen.p = { keys: Object.assign({}, base.keys, cur.keys || {}), quiet: Object.assign({}, base.quiet, cur.quiet || {}) };
    Object.keys(base.keys).forEach(k => { PrefsScreen.p.keys[k] = Object.assign({}, base.keys[k], (cur.keys || {})[k] || {}); });
  },
  render: async () => {
    View.shell('prefs', `${View.top('⚙️ الإشعارات اللى تجيلى', 'كل حاجة بتحصل فى البرنامج — اختار اللى يهمك', { back: !View.isTabletSide() })}<div class="empty">⏳</div>`);
    try { await PrefsScreen.load(); } catch (e) { return View.toast(Api.msg(e.code), true); }
    PrefsScreen.paint();
  },
  paint: () => {
    const p = PrefsScreen.p;
    const users = ((Core.get().settings || {}).users || []).filter(u => u && u.active !== false).map(u => u.name);
    const row = (e) => {
      const k = p.keys[e.key] || {};
      const extra = [];
      if (k.on && e.min) extra.push(`<label class="muted">${e.unit === '%' ? 'لو الخصم أكبر من' : 'لو المبلغ أكبر من'} <input class="inp ltr" style="width:110px;display:inline-block;min-height:36px;padding:4px 8px" inputmode="decimal" value="${k.min || 0}" onchange="PrefsScreen.setv('${e.key}','min',this.value)"> ${e.unit === '%' ? '%' : ''}</label>`);
      if (k.on && e.emp) extra.push(`<label class="muted">من: <select class="inp" style="width:auto;display:inline-block;min-height:36px;padding:4px 8px" onchange="PrefsScreen.setv('${e.key}','emp',this.value)"><option value="">كل الموظفين</option>${users.map(n => `<option ${k.emp === n ? 'selected' : ''}>${F.esc(n)}</option>`).join('')}</select></label>`);
      return `<div class="row"><div class="t"><b>${e.icon} ${F.esc(e.label)}</b>${extra.length ? `<small style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">${extra.join('')}</small>` : ''}</div>${View.tog(k.on, `PrefsScreen.flip('${e.key}')`)}</div>`;
    };
    const groups = CloudCatalog.CATS.filter(c => c.key !== 'other').map(c => `
      <div class="sec">${c.icon} ${c.label}</div>
      <div class="card">${CloudCatalog.EVENTS.filter(e => e.cat === c.key && e.key !== 'account-created').map(row).join('')}</div>`).join('');
    const q = p.quiet;
    document.getElementById('main').innerHTML = `
      ${View.top('⚙️ الإشعارات اللى تجيلى', 'كل حاجة بتحصل فى البرنامج — اختار اللى يهمك', { back: !View.isTabletSide() })}
      ${Push.cardHTML()}
      ${groups}
      <div class="sec">🕘 أوقات الهدوء</div>
      <div class="card"><div class="row"><div class="t"><b>ماتبعتليش إشعارات</b><small>إلا «جهاز فصل» و«رقم ناقص»</small></div>${View.tog(q.on, 'PrefsScreen.quiet()')}</div>
        ${q.on ? `<div style="display:flex;gap:10px"><label class="muted" style="flex:1">من <input type="time" class="inp" value="${F.esc(q.from)}" onchange="PrefsScreen.p.quiet.from=this.value"></label><label class="muted" style="flex:1">لحد <input type="time" class="inp" value="${F.esc(q.to)}" onchange="PrefsScreen.p.quiet.to=this.value"></label></div>` : ''}</div>
      <div style="margin:12px"><button class="btn btn-or w100" onclick="PrefsScreen.save(this)">💾 حفظ</button></div>
      <div class="muted" style="text-align:center;margin-bottom:12px">كل الأحداث بتفضل ظاهرة فى «الإشعارات» — الاختيار ده للى يوصلك على شاشة القفل بس.</div>`;
    Push.refreshCard();
  },
  flip: (k) => { PrefsScreen.p.keys[k].on = !PrefsScreen.p.keys[k].on; PrefsScreen.paint(); },
  quiet: () => { PrefsScreen.p.quiet.on = !PrefsScreen.p.quiet.on; PrefsScreen.paint(); },
  setv: (k, f, v) => { PrefsScreen.p.keys[k][f] = f === 'min' ? Math.max(0, parseFloat(v) || 0) : v; },
  save: async (b) => {
    b.disabled = true;
    try { Data.config = await Api.call('cloud_config_set', { p_prefs: PrefsScreen.p, p_rules: null }); View.toast('✅ اتحفظ'); }
    catch (e) { View.toast(Api.msg(e.code), true); }
    b.disabled = false;
  }
};
window.PrefsScreen = PrefsScreen;
