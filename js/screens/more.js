/* ☰ المزيد (على الموبايل فيها الإعدادات — على التابلت هى كمان فى القائمة الجانبية) */
'use strict';
const MoreScreen = {
  render: () => {
    const s = Api.session() || {}, acc = s.account || {};
    const fp = Data.fpCheck;
    const item = (href, icon, label, sub) => `<a class="row tap" href="${href}" style="text-decoration:none;color:inherit"><div class="ic" style="background:#f1f5f9">${icon}</div><div class="t"><b>${label}</b><small>${sub}</small></div><span class="muted">←</span></a>`;
    View.shell('more', `
      ${View.top('☰ المزيد', `${F.esc(acc.name || '')} • <span class="num">${F.esc(acc.username || '')}</span>`)}
      <div class="card">
        ${item('#/devices', '🖥️', 'أجهزة المعرض', 'إيقاف مؤقت • فصل • رجّعه')}
        ${item('#/prefs', '⚙️', 'الإشعارات اللى تجيلى', 'اختار اللى يهمك + شاشة القفل')}
        ${item('#/rules', '🛡️', 'لو النت فصل', 'أقصى مدة + العمليات اللى محتاجة كودك')}
      </div>
      <div class="card">
        <div class="kv"><span>آخر تحديث</span><b>${F.ago(Data.loadedAt)}</b></div>
        <div class="kv"><span>مطابقة الأرقام مع البرنامج</span><b>${!fp ? '—' : fp.ok ? '✅ متطابقة' : fp.sure ? '⚠️ فى فرق' : '⏳ بتتحدّث'}</b></div>
        <div class="kv"><span>المستندات على الموبايل</span><b>${F.n(Data.docs.size)}</b></div>
        <div class="acts"><button class="btn btn-gray" onclick="App.refresh(true)">🔄 نزّل كل حاجة من جديد</button></div>
      </div>
      <div style="margin:12px"><button class="btn btn-red w100" onclick="App.logout()">🚪 خروج من الحساب على الجهاز ده</button></div>
      <div class="muted" style="text-align:center;margin-bottom:16px">المدير موبايل • EGYCODE • بننجح ببعض</div>`);
  }
};
window.MoreScreen = MoreScreen;
