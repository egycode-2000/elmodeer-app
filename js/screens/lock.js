/* 👤 V20.1 — مين بيستخدم الموبايل؟ (زى Shopify و Square)
   الجهاز اتفتح مرة واحدة بحساب المعرض أو الـ QR. كل مرة بعد كده:
   تختار اسمك ← تكتب نفس رقمك السرى اللى على الكمبيوتر.
   بيتقفل لوحده بعد 5 دقايق من غير استخدام. */
'use strict';
const LockScreen = {
  IDLE_MIN: 5,
  people: [],
  pick: null,
  pin: '',

  /* بيجيب الأسامى — لو المعرض لسه ماعندوش أسامى (برنامج أقدم) الموبايل يشتغل زى الأول */
  open: async (msg) => {
    LockScreen.pick = null; LockScreen.pin = '';
    document.getElementById('root').innerHTML = '<div class="empty" style="padding-top:35vh">⏳</div>';
    let r;
    try { r = await Api.call('cloud_people_list'); }
    catch (e) {
      if (['bad-token', 'device-revoked', 'device-paused'].includes(e.code)) return;
      return LockScreen._paint(e.code === 'net' ? '📶 محتاج نت عشان تفتح باسمك' : Api.msg(e.code), true);
    }
    LockScreen.people = r.people || [];
    if (!LockScreen.people.length) { Me.set({ id: '', name: '', role: 'admin', legacy: true }); return App.unlocked(); }
    if (r.current && !msg) { Me.set(r.current); return App.unlocked(); }
    if (LockScreen.people.length === 1) LockScreen.pick = LockScreen.people[0];
    LockScreen._paint(msg);
  },

  _paint: (msg, retry) => {
    const acc = (Api.session() || {}).account || {};
    const p = LockScreen.pick;
    const bio = !retry && !p && Bio.get() && LockScreen.people.find(x => x.id === Bio.get().uid);
    const bioBtn = bio ? `<button class="btn btn-or w100" style="font-size:17px;padding:14px;margin-bottom:12px" onclick="LockScreen.bio()">👆 افتح بالبصمة أو الوش — ${F.esc(bio.name)}</button>
           <div class="or-line">أو اختار اسمك واكتب الرقم</div>` : '';
    const body = retry
      ? `<button class="btn btn-or w100" onclick="LockScreen.open()">🔄 جرّب تانى</button>`
      : !p
        ? `${bioBtn}<div style="font-weight:900;font-size:17px;margin-bottom:10px">مين بيستخدم الموبايل؟</div>
           <div class="who">${LockScreen.people.map((x, i) => `<button class="who-b" onclick="LockScreen.choose(${i})"><span class="av">${F.esc((x.name || '؟').trim().charAt(0))}</span><b>${F.esc(x.name)}</b><small>${Me.ROLES[x.role] || ''}</small></button>`).join('')}</div>`
        : `<div class="who-sel"><span class="av">${F.esc((p.name || '؟').trim().charAt(0))}</span><div><b>${F.esc(p.name)}</b><small>${Me.ROLES[p.role] || ''}</small></div>
             ${LockScreen.people.length > 1 ? '<button class="btn btn-gray btn-sm" onclick="LockScreen.choose(-1)">غيّر</button>' : ''}</div>
           <div class="muted" style="text-align:center;margin:10px 0 4px">اكتب رقمك السرى — نفس اللى بتدخل بيه على الكمبيوتر</div>
           <div class="dots" id="lk_dots">${LockScreen._dots()}</div>
           <div class="pad">${['1','2','3','4','5','6','7','8','9','⌫','0','✓'].map(k => `<button class="pk ${k === '✓' ? 'ok' : ''}" onclick="LockScreen.key('${k}')">${k}</button>`).join('')}</div>`;
    document.getElementById('root').innerHTML = `
      <div class="login-top"><div class="logo">🔒</div><h1>${F.esc(acc.name || 'المدير موبايل')}</h1><div style="font-size:13px;opacity:.92">${F.esc((Api.session() || {}).deviceName || Api.deviceName())}</div></div>
      <div class="login-box"><div class="card" style="padding:16px">
        ${msg ? `<div class="note warn" style="margin:0 0 10px">${F.esc(msg)}</div>` : ''}
        ${body}
      </div>
      <div class="muted" style="text-align:center;margin:10px 22px;line-height:1.9">🔐 الموبايل بيتقفل لوحده بعد ${LockScreen.IDLE_MIN} دقايق من غير استخدام<br>الأسامى والأرقام بيعملها صاحب المعرض من البرنامج (الإعدادات ← الموظفين)</div></div>`;
  },
  _dots: () => { const n = Math.max(4, LockScreen.pin.length); let h = ''; for (let i = 0; i < n; i++) h += `<i class="${i < LockScreen.pin.length ? 'on' : ''}"></i>`; return h; },
  choose: (i) => { LockScreen.pick = i < 0 ? null : LockScreen.people[i]; LockScreen.pin = ''; LockScreen._paint(); },
  key: (k) => {
    if (LockScreen._busy) return;
    if (k === '⌫') LockScreen.pin = LockScreen.pin.slice(0, -1);
    else if (k === '✓') return LockScreen.go();
    else if (LockScreen.pin.length < 8) LockScreen.pin += k;
    const d = document.getElementById('lk_dots'); if (d) d.innerHTML = LockScreen._dots();
  },
  bio: async () => {
    if (LockScreen._busy) return;
    LockScreen._busy = true;
    try {
      const r = await Bio.unlock();
      if (r.ok) { Me.set(r.person); return App.unlocked(); }
      if (r.code !== 'bio-cancel') LockScreen._paint(Api.msg(r.code));
    } finally { LockScreen._busy = false; }
  },
  go: async () => {
    const p = LockScreen.pick;
    if (!p || !LockScreen.pin) return View.toast('اكتب رقمك السرى', true);
    LockScreen._busy = true;
    try {
      const r = await Api.call('cloud_unlock', { p_uid: p.id, p_pin: LockScreen.pin });
      Me.set(r.person);
      LockScreen.pin = '';
      App.unlocked();
      LockScreen.offerBio();
    } catch (e) {
      LockScreen.pin = '';
      LockScreen._paint(e.code === 'bad-pin' ? 'الرقم السرى غلط — جرّب تانى' : Api.msg(e.code));
    } finally { LockScreen._busy = false; }
  }
};
/* بعد أول فتح بالرقم: «تفتح بالبصمة المرة الجاية؟» (مرة واحدة لكل شخص على الموبايل) */
LockScreen.offerBio = async () => {
  const me = Me.get(); if (!me || me.legacy || (Bio.get() && Bio.get().uid === me.id)) return;
  const k = 'mdr_bio_asked_' + me.id;
  if (localStorage.getItem(k) || !(await Bio.supported())) return;
  localStorage.setItem(k, '1');
  View.sheet(`<div style="font-size:40px;text-align:center">👆</div>
    <div style="font-weight:900;font-size:17px;text-align:center;margin:4px 0 8px">تفتح بالبصمة أو الوش المرة الجاية؟</div>
    <div class="muted" style="line-height:1.9;text-align:center">على الموبايل ده بس — من غير ما تكتب رقمك كل مرة. البصمة مابتخرجش من موبايلك.</div>
    <button class="btn btn-or w100" style="margin-top:12px" onclick="MoreScreen.bioOn(this)">👆 أيوه، فعّلها</button>
    <button class="btn btn-gray w100" style="margin-top:8px" onclick="View.closeSheet()">بعدين (من «المزيد»)</button>`);
};
window.LockScreen = LockScreen;

/* ⌨️ الكيبورد كمان (على التابلت) */
document.addEventListener('keydown', (e) => {
  if (!document.getElementById('lk_dots')) return;
  if (/^[0-9٠-٩]$/.test(e.key)) LockScreen.key(String('٠١٢٣٤٥٦٧٨٩'.indexOf(e.key) >= 0 ? '٠١٢٣٤٥٦٧٨٩'.indexOf(e.key) : e.key));
  else if (e.key === 'Backspace') LockScreen.key('⌫');
  else if (e.key === 'Enter') LockScreen.key('✓');
});
