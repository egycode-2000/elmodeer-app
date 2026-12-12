/* ⑧ قواعد الشغل والنت فاصل — أقصى مدة + مدة لكل جهاز + العمليات اللى محتاجة كودك */
'use strict';
const RulesScreen = {
  r: null,
  CHOICES: [60, 360, 1440, 4320],
  render: async () => {
    View.shell('rules', `${View.top('🛡️ لو النت فصل', '', { back: !View.isTabletSide() })}<div class="empty">⏳</div>`);
    try { if (!Data.config) Data.config = await Api.call('cloud_config'); } catch (e) { return View.toast(Api.msg(e.code), true); }
    const base = CloudCatalog.defaultRules(), cur = Data.config.rules || {};
    RulesScreen.r = Object.assign(base, cur, { needCode: Object.assign(base.needCode, cur.needCode || {}), perDevice: Object.assign({}, cur.perDevice || {}) });
    RulesScreen.paint();
  },
  paint: () => {
    const r = RulesScreen.r, nc = r.needCode;
    const chip = (m) => `<button class="chip ${+r.maxMin === m ? 'on' : ''}" onclick="RulesScreen.r.maxMin=${m};RulesScreen.paint()">${m ? CloudCatalog.durText(m) : 'من غير حد'}</button>`;
    const custom = !RulesScreen.CHOICES.concat([0]).includes(+r.maxMin);
    const pcs = Data.devices.filter(d => d.kind === 'pc');
    const tg = (label, on, flip, extra) => `<div class="row"><div class="t"><b>${label}</b>${extra || ''}</div>${View.tog(on, flip)}</div>`;
    document.getElementById('main').innerHTML = `
      ${View.top('🛡️ لو النت فصل', 'جهاز المعرض بيكمّل شغل — بقواعدك انت', { back: !View.isTabletSide() })}
      <div class="sec">⏱️ أقصى مدة يشتغل فيها وهو فاصل</div>
      <div class="chips" style="flex-wrap:wrap">${RulesScreen.CHOICES.map(chip).join('')}${chip(0)}
        <button class="chip ${custom ? 'on' : ''}" onclick="RulesScreen.custom()">✍️ ${custom ? CloudCatalog.durText(r.maxMin) : 'رقم تانى'}</button></div>
      <div class="muted" style="margin:6px 16px">بعد المدة دى: الجهاز يقف ويطلب كود المدير.</div>
      ${pcs.length > 1 || Object.keys(r.perDevice).length ? `<div class="sec">🖥️ مدة لكل جهاز</div><div class="card">${pcs.map(d => `<div class="row"><div class="t"><b>${F.esc(d.name)}</b><small>${r.perDevice[d.id] != null ? CloudCatalog.durText(r.perDevice[d.id]) : 'زى العام'}</small></div><button class="btn btn-gray btn-sm" onclick="RulesScreen.perDev('${d.id}')">تغيير</button></div>`).join('')}</div>` : ''}
      <div class="sec">🔐 محتاجة كود المدير والنت فاصل</div>
      <div class="card">
        ${tg('↩️ مرتجع أو تبديل', nc.returns, "RulesScreen.flip('returns')")}
        ${tg('🚫 إلغاء فاتورة أو حركة', nc.cancel, "RulesScreen.flip('cancel')")}
        ${tg('✏️ تعديل فاتورة', nc.invoiceEdit, "RulesScreen.flip('invoiceEdit')")}
        ${tg(`🏷️ خصم أكبر من ${nc.discount.pct}%`, nc.discount.on, "RulesScreen.flip('discount')", nc.discount.on ? `<small>النسبة: <input class="inp ltr" style="width:80px;display:inline-block;min-height:34px;padding:2px 8px" inputmode="decimal" value="${nc.discount.pct}" onchange="RulesScreen.r.needCode.discount.pct=Math.max(0,parseFloat(this.value)||0);RulesScreen.paint()"> %</small>` : '')}
        ${tg('🏷️ تعديل سعر صنف', nc.priceChange, "RulesScreen.flip('priceChange')")}
        ${tg(`💸 مصروف أكبر من ${F.n(nc.expense.amount)}`, nc.expense.on, "RulesScreen.flip('expense')", nc.expense.on ? `<small>المبلغ: <input class="inp ltr" style="width:110px;display:inline-block;min-height:34px;padding:2px 8px" inputmode="decimal" value="${nc.expense.amount}" onchange="RulesScreen.r.needCode.expense.amount=Math.max(0,parseFloat(this.value)||0);RulesScreen.paint()"></small>` : '')}
      </div>
      <div class="sec">🔔 الفصل نفسه بيوصلك إشعار</div>
      <div class="card"><div class="row"><div class="t"><b>بعد كام دقيقة؟</b><small>افتراضى 15</small></div><input class="inp ltr" style="width:90px;min-height:38px" inputmode="numeric" value="${r.notifyAfterMin}" onchange="RulesScreen.r.notifyAfterMin=Math.max(1,parseInt(this.value,10)||15)"></div></div>
      <div style="margin:12px"><button class="btn btn-or w100" onclick="RulesScreen.save(this)">💾 حفظ</button></div>
      <div class="note">الموظف وهو شغال والنت فاصل بيكتب كود المدير على الكمبيوتر. لو المدير نفسه هو اللى شغال مش محتاج كود. (كود من الموبايل عن بُعد بييجى فى المرحلة التانية)</div>`;
  },
  flip: (k) => { const n = RulesScreen.r.needCode; if (typeof n[k] === 'object') n[k].on = !n[k].on; else n[k] = !n[k]; RulesScreen.paint(); },
  _askMin: (title, cur, cb) => {
    View.sheet(`<div style="font-weight:900;font-size:16px">${title}</div>
      <div style="display:flex;gap:8px;margin-top:10px"><input id="rl_n" class="inp ltr" inputmode="numeric" value="${cur || ''}" style="flex:1"><select id="rl_u" class="inp" style="flex:1"><option value="60">ساعة</option><option value="1440">يوم</option><option value="1">دقيقة</option></select></div>
      <div class="acts"><button class="btn btn-or" onclick="RulesScreen._ok()">تمام</button><button class="btn btn-gray" onclick="View.closeSheet()">إلغاء</button></div>`);
    RulesScreen._cb = cb;
  },
  _ok: () => { const n = parseFloat(document.getElementById('rl_n').value) || 0, u = +document.getElementById('rl_u').value; View.closeSheet(); RulesScreen._cb(Math.round(n * u)); RulesScreen.paint(); },
  custom: () => RulesScreen._askMin('✍️ أقصى مدة', '', (m) => { RulesScreen.r.maxMin = m; }),
  perDev: (id) => {
    View.sheet(`<div style="font-weight:900;font-size:16px">مدة الجهاز ده</div>
      <div class="acts"><button class="btn btn-gray" onclick="delete RulesScreen.r.perDevice['${id}'];View.closeSheet();RulesScreen.paint()">زى العام</button>
      <button class="btn btn-or" onclick="View.closeSheet();RulesScreen._askMin('مدة الجهاز ده','',(m)=>{RulesScreen.r.perDevice['${id}']=m})">مدة لوحده</button></div>`);
  },
  save: async (b) => {
    b.disabled = true;
    try { Data.config = await Api.call('cloud_config_set', { p_prefs: null, p_rules: RulesScreen.r }); View.toast('✅ اتحفظ — الكمبيوتر هياخده فى أول دقيقة'); }
    catch (e) { View.toast(Api.msg(e.code), true); }
    b.disabled = false;
  }
};
window.RulesScreen = RulesScreen;
