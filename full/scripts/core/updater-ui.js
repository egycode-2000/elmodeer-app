/* =====================================================================
   🔄 updater-ui.js — V19.8: التحديث التلقائى (الواجهة)
   =====================================================================
   • زرار التحديث فى القايمة الجانبية بيقول الحالة: بيدوّر • بينزل 45% •
     🎁 ثبّت التحديث • ✅ عندك آخر نسخة.
   • أول ما التحديث يخلص تنزيل ← نافذة بتسأل صاحب المعرض (المدير بس):
       ✅ ثبّته دلوقتى  ← نسخة احتياطية ← البرنامج يقفل ويتثبّت ويرجع يفتح
       🕓 لما أقفل البرنامج ← يتثبّت وهو بيقفل آخر اليوم
       بعدين ← نسأل تانى المرة الجاية
   • كارت فى الإعدادات: النسخة الحالية + "دوّر على تحديث دلوقتى".
   ===================================================================== */
'use strict';

const UpdaterUI = {
  RELEASES_URL: 'https://github.com/egycode-2000/elmodeer-updates/releases/latest',
  st: null,
  _asked: {},

  api: () => (window.egycode && window.egycode.updater) || null,
  canInstall: () => typeof Auth !== 'undefined' && Auth.isAdmin && Auth.isAdmin(),

  boot: async () => {
    const api = UpdaterUI.api();
    if (!api || UpdaterUI._booted) return;
    UpdaterUI._booted = true;
    api.onState((s) => UpdaterUI._set(s));
    try { UpdaterUI._set(await api.state()); } catch (_) {}
  },

  _set: (s) => {
    UpdaterUI.st = s || null;
    UpdaterUI.paintBtn();
    const box = document.getElementById('updCard');
    if (box) box.outerHTML = UpdaterUI.settingsHTML();
    if (s && s.status === 'ready' && !s.installOnQuit && !UpdaterUI._asked[s.version] && UpdaterUI.canInstall()) {
      UpdaterUI._asked[s.version] = true;
      setTimeout(UpdaterUI.prompt, 1500);
    }
  },

  label: () => {
    const s = UpdaterUI.st;
    if (!s || s.status === 'dev') return null;
    if (s.status === 'checking') return ['🔄', 'بيدوّر على تحديث…', false];
    if (s.status === 'downloading') return ['⬇️', `بينزل تحديث ${s.version || ''} — ${s.percent || 0}%`, false];
    if (s.status === 'ready') return ['🎁', s.installOnQuit ? `التحديث ${s.version} هيتثبّت لما تقفل` : `ثبّت التحديث ${s.version}`, true];
    if (s.status === 'none') return ['✅', `عندك آخر نسخة (${s.current})`, false];
    // مفيش نت أو مكان التحديثات مش متاح ← مانقلقش العميل؛ الدوسة بتدوّر تانى وتقول السبب
    if (s.status === 'error') return ['🔄', `النسخة ${s.current} — دوس عشان تدوّر على تحديث`, false];
    return ['🔄', `النسخة ${s.current}`, false];
  },

  paintBtn: () => {
    const b = document.getElementById('updateBtn');
    const l = UpdaterUI.label();
    if (!b || !l) return;
    b.onclick = UpdaterUI.click;
    b.removeAttribute('onclick');
    b.innerHTML = `<span>${l[0]}</span><span class="sidebar-text"> ${UI.esc(l[1])}</span>`;
    b.title = l[1];
    b.classList.toggle('upd-hot', !!l[2]);
    b.style.background = l[2] ? 'linear-gradient(135deg,#16a34a,#22c55e)' : (UpdaterUI.st.status === 'none' ? 'linear-gradient(135deg,#64748b,#94a3b8)' : 'linear-gradient(135deg,#FF6B35,#F59E0B)');
  },

  click: () => {
    const s = UpdaterUI.st || {};
    if (s.status === 'ready') return UpdaterUI.prompt();
    if (s.status === 'downloading') return UI.toast(`⬇️ التحديث بينزل فى الخلفية (${s.percent || 0}%) — كمّل شغلك عادى`, 'info');
    UpdaterUI.check();
  },

  check: async () => {
    const api = UpdaterUI.api(); if (!api) return;
    UI.toast('🔄 بدوّر على تحديث…', 'info');
    const s = await api.check();
    if (s && s.status === 'none') UI.toast(`✅ عندك آخر نسخة (${s.current})`, 'success');
    else if (s && s.status === 'error') UI.toast('⚠️ مقدرتش أوصل للتحديثات — اتأكد من النت', 'warning');
  },

  _backup: () => {
    try { if (typeof Core !== 'undefined' && Core.flush) Core.flush(); } catch (_) {}
    try { return localStorage.getItem('egycode_erp_v5_master') || ''; } catch (_) { return ''; }
  },

  install: async () => {
    if (!UpdaterUI.canInstall()) return UI.toast('🔒 التحديث بيتثبّت من المدير بس', 'warning');
    const api = UpdaterUI.api(); if (!api) return;
    document.getElementById('updModal')?.remove();
    UI.toast('💾 بعمل نسخة احتياطية وبعدين البرنامج هيقفل ويتثبّت ويرجع يفتح لوحده…', 'info');
    if (typeof Core !== 'undefined' && Core.log) Core.log('التحديث', `تثبيت ${UpdaterUI.st && UpdaterUI.st.version}`);
    const r = await api.install({ backup: UpdaterUI._backup() });
    if (!r || !r.ok) UI.toast('❌ ' + ((r && r.error) || 'مقدرتش أثبّت التحديث'), 'error');
  },

  onQuit: async () => {
    const api = UpdaterUI.api(); if (!api) return;
    document.getElementById('updModal')?.remove();
    const r = await api.onQuit({ backup: UpdaterUI._backup() });
    if (r && r.ok) UI.toast('🕓 تمام — التحديث هيتثبّت لما تقفل البرنامج', 'success');
  },

  prompt: () => {
    const s = UpdaterUI.st;
    if (!s || s.status !== 'ready' || document.getElementById('updModal')) return;
    const m = document.createElement('div');
    m.id = 'updModal'; m.className = 'modal-overlay'; m.style.zIndex = '99985';
    m.innerHTML = `
      <div class="login-card upd-card" style="max-width:520px;text-align:right;">
        <div style="font-size:42px;text-align:center;">🎁</div>
        <h2 style="text-align:center;margin:6px 0 2px;font-size:21px;font-weight:900;">فيه تحديث جديد نزل وجاهز</h2>
        <div style="text-align:center;color:var(--text-secondary);font-weight:800;margin-bottom:12px;">من النسخة ${UI.esc(s.current)} ← ${UI.esc(s.version)}</div>
        ${s.notes ? `<div class="upd-notes">${UI.esc(s.notes)}</div>` : ''}
        <ul class="upd-steps">
          <li>💾 هنعمل نسخة احتياطية من بياناتك الأول (Documents ← ELMODEER ← نسخ احتياطية)</li>
          <li>🔄 البرنامج هيقفل ويتثبّت التحديث ويرجع يفتح لوحده — حوالى دقيقة</li>
          <li>📣 بعد ما يفتح هتظهرلك نافذة فيها كل اللى اتغيّر</li>
          <li>✅ فواتيرك وعملاءك والمخزن والواتساب زى ما هم</li>
        </ul>
        <button class="btn btn-primary w-full mb-2" style="padding:12px;font-size:16px;font-weight:900;" onclick="UpdaterUI.install()">✅ ثبّته دلوقتى</button>
        <div class="flex gap-2">
          <button class="btn btn-secondary" style="flex:1;" onclick="UpdaterUI.onQuit()">🕓 لما أقفل البرنامج</button>
          <button class="btn btn-secondary" style="flex:1;" onclick="document.getElementById('updModal').remove()">بعدين</button>
        </div>
      </div>`;
    document.body.appendChild(m);
  },

  settingsHTML: () => {
    const s = UpdaterUI.st;
    if (!UpdaterUI.api() || !s) return '';
    const l = UpdaterUI.label() || ['🔄', 'وقت التطوير — التحديث التلقائى شغال فى النسخة المتسطّبة بس', false];
    return `
      <div class="card" id="updCard" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
        <div style="flex:1;min-width:240px;">
          <h3 class="card-title" style="margin:0">🔄 تحديثات البرنامج</h3>
          <p class="text-sm text-gray-500" style="margin:4px 0 0">النسخة الحالية: <b>${UI.esc(s.current || '')}</b> • ${UI.esc(l[0] + ' ' + l[1])}
            <br>التحديث بينزل لوحده فى الخلفية، ومابيتثبّتش غير لما توافق.</p>
        </div>
        ${s.status === 'ready' ? `<button class="btn btn-primary" onclick="UpdaterUI.prompt()">🎁 ثبّت التحديث</button>`
          : s.status === 'dev' ? '' : `<button class="btn btn-secondary" onclick="UpdaterUI.check()">🔄 دوّر على تحديث دلوقتى</button>`}
      </div>`;
  }
};

if (typeof window !== 'undefined') {
  window.UpdaterUI = UpdaterUI;
  window.addEventListener('load', () => setTimeout(() => { try { UpdaterUI.boot(); } catch (_) {} }, 1200));
}
