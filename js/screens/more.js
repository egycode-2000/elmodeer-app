/* ☰ المزيد (على الموبايل فيها الإعدادات — على التابلت هى كمان فى القائمة الجانبية) */
'use strict';
const MoreScreen = {
  render: () => {
    const s = Api.session() || {}, acc = s.account || {};
    const fp = Data.fpCheck;
    const item = (href, icon, label, sub) => `<a class="row tap" href="${href}" style="text-decoration:none;color:inherit"><div class="ic" style="background:#f1f5f9">${icon}</div><div class="t"><b>${label}</b><small>${sub}</small></div><span class="muted">←</span></a>`;
    View.shell('more', `
      ${View.top('☰ المزيد', `${F.esc(acc.name || '')} • <span class="num">${F.esc(acc.username || '')}</span>`)}
      ${Me.label() ? `<div class="card"><div class="kv"><span>فاتح باسم</span><b>👤 ${F.esc(Me.label())}</b></div>
        <div class="kv" id="bioRow" style="display:none"><span>👆 الفتح بالبصمة أو الوش</span><b>${Bio.get() && Bio.get().uid === (Me.get() || {}).id ? '✅ شغال' : 'مقفول'}</b></div>
        <div class="acts"><button class="btn btn-gray" onclick="App.lock()">🔒 اقفل الموبايل أو غيّر الشخص</button>
          <span id="bioBtn"></span></div></div>` : ''}
      <div class="card"><h3>🖥️ الشاشة الكاملة (زى الويندوز)</h3>
        <div class="muted" style="line-height:1.9;margin-bottom:8px">نفس شاشات البرنامج على الكمبيوتر + الإشعارات تحت. بتفتح لوحدها على التابلت.</div>
        <div class="chips" style="padding:0">${[['auto', 'تلقائى (التابلت)'], ['always', 'دايماً'], ['never', 'لأ']].map(([k, l]) => `<button class="chip ${FullScreen.pref() === k ? 'on' : ''}" onclick="FullScreen.setPref('${k}')">${l}</button>`).join('')}</div>
        <div class="acts"><button class="btn btn-or" onclick="FullScreen.go()">🖥️ افتحها دلوقتى</button></div></div>
      ${Me.admin() ? `<div class="card">
        ${item('#/sale', '🧾', 'فاتورة جديدة', 'تتبعت لكمبيوتر المعرض ويسجّلها')}
        ${item('#/devices', '🖥️', 'أجهزة المعرض', 'إيقاف مؤقت • فصل • رجّعه')}
        ${item('#/prefs', '⚙️', 'الإشعارات اللى تجيلى', 'اختار اللى يهمك + شاشة القفل')}
        ${item('#/rules', '🛡️', 'لو النت فصل', 'أقصى مدة + العمليات اللى محتاجة كودك')}
      </div>` : ''}
      <div class="card">
        <div class="kv"><span>آخر تحديث</span><b>${F.ago(Data.loadedAt)}</b></div>
        <div class="kv"><span>مطابقة الأرقام مع البرنامج</span><b>${!fp ? '—' : fp.ok ? '✅ متطابقة' : fp.sure ? '⚠️ فى فرق' : '⏳ بتتحدّث'}</b></div>
        <div class="kv"><span>المستندات على الموبايل</span><b>${F.n(Data.docs.size)}</b></div>
        <div class="acts"><button class="btn btn-gray" onclick="App.refresh(true)">🔄 نزّل كل حاجة من جديد</button></div>
      </div>
      <div style="margin:12px"><button class="btn btn-red w100" onclick="App.logout()">🚪 خروج من الحساب على الجهاز ده</button></div>
      <div class="muted" style="text-align:center;margin-bottom:16px">المدير موبايل • EGYCODE • بننجح ببعض</div>`);
    MoreScreen._bio();
  },
  _bio: async () => {
    const me = Me.get(); if (!me || me.legacy || !(await Bio.supported())) return;
    const row = document.getElementById('bioRow'), btn = document.getElementById('bioBtn'); if (!row || !btn) return;
    row.style.display = '';
    const on = Bio.get() && Bio.get().uid === me.id;
    btn.innerHTML = on ? '<button class="btn btn-gray" onclick="MoreScreen.bioOff()">إلغاء البصمة</button>' : '<button class="btn btn-or" onclick="MoreScreen.bioOn(this)">👆 فعّل البصمة أو الوش</button>';
  },
  bioOn: async (b) => {
    if (b) { b.disabled = true; b.textContent = '⏳'; }
    let r; try { r = await Bio.enable(); } catch (e) { r = { ok: false, msg: Api.msg(e.code) }; }
    View.closeSheet();
    View.toast(r.ok ? '✅ اتفعّلت — المرة الجاية افتح بالبصمة أو الوش' : r.msg, !r.ok);
    if (App.current === 'more') MoreScreen.render();
  },
  bioOff: async () => { if (!confirm('تلغى الفتح بالبصمة على الموبايل ده؟')) return; await Bio.disable(); View.toast('اتلغت — هتفتح برقمك السرى'); MoreScreen.render(); }
};
window.MoreScreen = MoreScreen;
