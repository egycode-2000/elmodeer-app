/* ⑦ أجهزة المعرض — إيقاف مؤقت • فصل • رجّعه (والموبايل اللى معاك: خروج بس) */
'use strict';
const DevicesScreen = {
  render: () => {
    const rules = (Data.config && Data.config.rules) || CloudCatalog.defaultRules();
    const icon = (k) => k === 'pc' ? '🖥️' : k === 'tablet' ? '📲' : '📱';
    const gaps = Data.events.filter(e => e.key === 'seq-gap');
    const card = (d) => {
      const pcOn = d.kind !== 'pc' || Data.pcOnline(d);
      const color = d.status === 'paused' ? '#f59e0b' : d.me ? '#3b82f6' : pcOn ? '#22c55e' : '#f97316';
      const tag = d.status === 'paused' ? '<span class="tag pause">⏸️ موقوف</span>' : pcOn ? '<span class="tag ok">🟢 شغال</span>' : '<span class="tag pause">🟠 فاصل</span>';
      const max = CloudCatalog.maxMinFor(rules, d.id);
      let sub;
      if (d.status === 'paused') sub = `وقّفه ${F.esc(d.status_by || 'صاحب المعرض')} ${F.ago(d.status_at)} • ${d.kind === 'pc' ? `بيكمّل أوفلاين بقواعد الفصل (${CloudCatalog.durText(max)}) وبعدها يقف` : 'مش هيقدر يقرا لحد ما ترجّعه'}`;
      else if (d.me) sub = 'مينفعش تفصله من نفسه — استخدم «خروج»';
      else if (d.kind === 'pc' && !pcOn) sub = `فاصل ${F.ago(d.last_seen)}${d.meta && d.meta.lastOp ? ' • آخر عملية: ' + F.esc(d.meta.lastOp) : ''}<br>الحد الأقصى: ${CloudCatalog.durText(max)} — بعدها الجهاز يقف ويطلب كودك`;
      else sub = `متصل • آخر ظهور ${F.ago(d.last_seen)}${d.meta && d.meta.version ? ' • نسخة ' + F.esc(d.meta.version) : ''}`;
      const btns = d.me ? `<button class="btn btn-gray" onclick="App.logout()">🚪 خروج</button>`
        : d.status === 'paused' ? `<button class="btn btn-gr" onclick="DevicesScreen.set('${d.id}','active')">▶️ رجّعه</button><button class="btn btn-red" onclick="DevicesScreen.ask('${d.id}')">⛔ فصل</button>`
        : `<button class="btn btn-yl" onclick="DevicesScreen.set('${d.id}','paused')">⏸️ إيقاف مؤقت</button><button class="btn btn-red" onclick="DevicesScreen.ask('${d.id}')">⛔ فصل</button>`;
      return `<div class="card" style="border-right:5px solid ${color}">
        <div class="row" style="border:none;padding:0"><div class="ic" style="background:#f1f5f9">${icon(d.kind)}</div>
          <div class="t"><b>${F.esc(d.name)}</b>${d.me ? ' (ده اللى معاك)' : ''}${d.main ? ' <span class="muted">(الرئيسى)</span>' : ''} ${tag}<small>${sub}</small></div></div>
        <div class="acts">${btns}</div></div>`;
    };
    View.shell('devices', `
      ${View.top('🖥️ أجهزة المعرض', 'كل الأجهزة بتكلّم السيرفر — مش بتكلّم بعض', { back: !View.isTabletSide() })}
      ${Data.devices.map(card).join('') || '<div class="empty">⏳</div>'}
      <div class="note ${gaps.length ? 'warn' : 'okbox'}">🔢 كل جهاز بيرقّم عملياته ورا بعض — لو رقم ناقص بيبان هنا فوراً.<br>
        ${gaps.length ? `⚠️ ${gaps.length} رقم ناقص: ${gaps.slice(0, 3).map(g => F.esc(g.body)).join(' • ')}` : '✅ لحد دلوقتى: مفيش أرقام ناقصة'}</div>`);
  },
  set: async (id, st) => {
    try {
      await Api.call('cloud_device_set', { p_device: id, p_status: st });
      View.closeSheet();
      View.toast(st === 'active' ? '▶️ رجع شغال' : st === 'paused' ? '⏸️ اتوقف مؤقتاً' : '⛔ اتفصل');
      Data.devices = await Api.call('cloud_devices_list');
      DevicesScreen.render();
    } catch (e) { View.toast(Api.msg(e.code), true); }
  },
  ask: (id) => {
    const d = Data.devices.find(x => x.id === id); if (!d) return;
    View.sheet(`<div style="font-weight:900;font-size:16px;color:#b91c1c">⛔ تفصل «${F.esc(d.name)}»؟</div>
      <div style="line-height:1.9;margin-top:6px;font-size:13.5px">هيقف على طول ومش هيرفع ولا ينزّل. علشان يرجع لازم حد يدخل حساب المعرض عليه من الأول.<br>لو عايز توقفه شوية بس استخدم «⏸️ إيقاف مؤقت».</div>
      <div class="acts"><button class="btn" style="background:#b91c1c;color:#fff" onclick="DevicesScreen.set('${d.id}','revoked')">أيوة افصله</button><button class="btn btn-gray" onclick="View.closeSheet()">لأ</button></div>`);
  }
};
window.DevicesScreen = DevicesScreen;
