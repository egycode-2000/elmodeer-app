/* ⑩ الدخول — اسم المستخدم وكلمة السر، أو صوّر الكود من البرنامج */
'use strict';
const LoginScreen = {
  render: (msg) => {
    document.getElementById('root').innerHTML = `
      <div class="login-top"><div class="logo">📊</div><h1>المدير موبايل</h1><div style="font-size:13px;opacity:.92">معرضك فى جيبك — من أى مكان</div></div>
      <div class="login-box">
        <div class="card" style="padding:16px">
          <div style="font-weight:900;font-size:17px">ادخل حساب المعرض</div>
          ${msg ? `<div class="note warn" style="margin:10px 0 0">${F.esc(msg)}</div>` : ''}
          <label class="lbl">اسم المستخدم</label><input id="lg_user" class="inp ltr" autocomplete="username" autocapitalize="none" spellcheck="false">
          <label class="lbl">كلمة السر</label><input id="lg_pass" type="password" class="inp ltr" autocomplete="current-password" onkeydown="if(event.key==='Enter')LoginScreen.go()">
          <button id="lg_btn" class="btn btn-or w100" style="margin-top:16px" onclick="LoginScreen.go()">دخول</button>
          <div class="or-line">أو</div>
          <button class="btn btn-out w100" onclick="LoginScreen.scan()">📷 صوّر الكود من البرنامج</button>
          <div class="muted" style="text-align:center;margin-top:6px">اختصار بدل الكتابة — من «الإعدادات ← 📱 الموبايل والتطبيق»</div>
        </div>
        <div class="muted" style="text-align:center;margin:10px 22px;line-height:1.9">🟢 مش محتاج كمبيوتر المعرض يكون شغال<br>اسم المستخدم وكلمة السر بيعملهم صاحب المعرض من البرنامج</div>
      </div>`;
  },
  _done: async (r) => {
    Api.setSession({ token: r.token, deviceId: r.device_id, account: r.account, kind: Api.kind(), deviceName: Api.deviceName(), at: new Date().toISOString() });
    await Data.wipe();
    location.hash = '#/home';
    App.start();
  },
  go: async () => {
    const u = document.getElementById('lg_user').value.trim().toLowerCase(), p = document.getElementById('lg_pass').value;
    if (!u || !p) return View.toast('اكتب اسم المستخدم وكلمة السر', true);
    const b = document.getElementById('lg_btn'); b.disabled = true; b.textContent = '⏳';
    try {
      const r = await Api.rpc('cloud_login', { p_username: u, p_password: p, p_device_name: Api.deviceName(), p_kind: Api.kind(), p_replace_main: false });
      await LoginScreen._done(r);
    } catch (e) { View.toast(Api.msg(e.code), true); b.disabled = false; b.textContent = 'دخول'; }
  },
  /* الكود من الـ QR (لينك فيه #pair=…) */
  pair: async (code) => {
    document.getElementById('root').innerHTML = '<div class="empty" style="padding-top:35vh">⏳ بندخل بالكود…</div>';
    try {
      const r = await Api.rpc('cloud_pair_login', { p_code: code, p_device_name: Api.deviceName(), p_kind: Api.kind() });
      history.replaceState(null, '', location.pathname + '#/home');
      await LoginScreen._done(r);
    } catch (e) { history.replaceState(null, '', location.pathname); LoginScreen.render(Api.msg(e.code)); }
  },
  /* تصوير الكود: بالكاميرا جوه التطبيق لو الموبايل بيدعم، وإلا كاميرا الموبايل نفسها */
  scan: async () => {
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) {
      return View.sheet(`<div style="font-weight:900;font-size:16px">📷 صوّر الكود</div>
        <div style="line-height:2;margin-top:8px">افتح <b>كاميرا الموبايل</b> العادية ووجّهها على الكود اللى فى البرنامج ← هيظهرلك لينك ← دوس عليه ← هتدخل على طول.</div>
        <button class="btn btn-gray w100" style="margin-top:12px" onclick="View.closeSheet()">تمام</button>`);
    }
    View.sheet(`<div style="font-weight:900;font-size:16px;margin-bottom:8px">📷 وجّه الكاميرا على الكود</div>
      <video id="sc_v" playsinline muted style="width:100%;border-radius:14px;background:#000;max-height:60vh"></video>
      <button class="btn btn-gray w100" style="margin-top:10px" onclick="LoginScreen._stop()">إلغاء</button>`);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      LoginScreen._stream = stream;
      const v = document.getElementById('sc_v'); v.srcObject = stream; await v.play();
      const det = new BarcodeDetector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!LoginScreen._stream) return;
        try {
          const codes = await det.detect(v);
          const hit = codes.map(c => c.rawValue).find(x => /#pair=/.test(x));
          if (hit) { LoginScreen._stop(); return LoginScreen.pair(hit.split('#pair=')[1]); }
        } catch (_) {}
        setTimeout(loop, 250);
      };
      loop();
    } catch (e) { LoginScreen._stop(); View.toast('مقدرناش نفتح الكاميرا — استخدم كاميرا الموبايل العادية', true); }
  },
  _stop: () => { if (LoginScreen._stream) LoginScreen._stream.getTracks().forEach(t => t.stop()); LoginScreen._stream = null; View.closeSheet(); }
};
window.LoginScreen = LoginScreen;
