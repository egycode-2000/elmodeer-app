/* ============================================================
   whatsapp-ui.js — شاشة الواتساب (بأسلوب واتساب ويب)
   ============================================================
   ألوان واتساب الرسمية:
     أخضر التيل   #008069   |  الأخضر الفاتح  #25D366
     خلفية الشات  #EFEAE2   |  فقاعة الصادر   #D9FDD3
     الكحلى الداكن #111B21   |  الرمادى        #667781
   ============================================================ */
'use strict';

const WhatsAppUI = {

  tab: 'connect',        // connect | queue | inbox | settings
  _statusTimer: null,
  _lastStatus: null,
  _pairing: false,

  WA: {
    teal: '#008069', green: '#25D366', chatBg: '#EFEAE2',
    bubble: '#D9FDD3', ink: '#111B21', grey: '#667781', line: '#E9EDEF'
  },

  /* ============================================================
     الإطار العام
     ============================================================ */
  render: () => {
    const page = document.getElementById('page-whatsapp');
    if (!page) return;
    const W = WhatsAppUI.WA;
    const tabs = [
      ['connect',  '🔗 الاتصال'],
      ['queue',    '📤 الرسائل'],
      ['inbox',    '💬 الوارد'],
      ['settings', '⚙️ الإعدادات']
    ];

    page.innerHTML = `
      <div style="background:${W.teal};border-radius:14px 14px 0 0;padding:16px 20px;display:flex;align-items:center;gap:14px;flex-wrap:wrap;">
        <div style="width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.15);display:flex;align-items:center;justify-content:center;font-size:24px;">📲</div>
        <div style="flex:1;min-width:180px;">
          <div style="color:#fff;font-size:18px;font-weight:800;">واتساب المعرض</div>
          <div id="wa_header_status" style="color:rgba(255,255,255,.8);font-size:12px;">بيتحقق من الاتصال…</div>
        </div>
        <div id="wa_header_badge"></div>
      </div>

      <div style="background:var(--bg-surface);border:1px solid var(--border);border-top:none;border-radius:0 0 14px 14px;padding:0 0 18px;">
        <div style="display:flex;gap:0;border-bottom:1px solid var(--border);overflow-x:auto;">
          ${tabs.map(([k, label]) => `
            <button onclick="WhatsAppUI.setTab('${k}')"
              style="flex:1;min-width:110px;background:none;border:none;cursor:pointer;padding:13px 10px;font-family:inherit;
                     font-size:14px;font-weight:${WhatsAppUI.tab === k ? '800' : '600'};
                     color:${WhatsAppUI.tab === k ? W.teal : 'var(--text-secondary)'};
                     border-bottom:3px solid ${WhatsAppUI.tab === k ? W.teal : 'transparent'};">${label}</button>`).join('')}
        </div>
        <div id="wa_body" style="padding:20px;"></div>
      </div>`;

    if (window.egycode && window.egycode.sys && window.egycode.sys.sleepGuard) WhatsAppUI.loadSleepGuard();
    WhatsAppUI.renderBody();
    WhatsAppUI.pollStatus();
    WhatsAppUI._schedulePoll();
  },

  /* ⏱️ وتيرة الفحص بتتغيّر حسب الحاجة:
     مستنى تصوير كود → كل 3 ثوانى (لازم نلقط لحظة الاتصال)
     متصل ومستقر    → كل 15 ثانية (مفيش داعى نتعب الجهاز)
     مش على الشاشة  → نوقف خالص */
  _schedulePoll: () => {
    if (WhatsAppUI._statusTimer) { clearInterval(WhatsAppUI._statusTimer); WhatsAppUI._statusTimer = null; }
    const tick = () => {
      if (!document.getElementById('wa_body')) {
        clearInterval(WhatsAppUI._statusTimer);
        WhatsAppUI._statusTimer = null;
        return;
      }
      WhatsAppUI.pollStatus();
      const want = WhatsAppUI._pollInterval();
      if (want !== WhatsAppUI._curInterval) WhatsAppUI._schedulePoll();
    };
    WhatsAppUI._curInterval = WhatsAppUI._pollInterval();
    WhatsAppUI._statusTimer = setInterval(tick, WhatsAppUI._curInterval);
  },

  _curInterval: 0,
  _pollInterval: () => {
    if (WhatsAppUI.tab !== 'connect') return 20000;
    const st = WhatsAppUI._lastStatus;
    const lines = (st && st.remote && st.remote.lines) || {};
    const waiting = ['operations', 'marketing'].some(k =>
      lines[k] && ['qr', 'connecting', 'recovering'].includes(lines[k].status));
    return waiting ? 3000 : 15000;
  },

  setTab: (t) => { WhatsAppUI.tab = t; WhatsAppUI._lastFp = null; WhatsAppUI.render(); },
  refreshIfOpen: () => { if (document.getElementById('wa_body')) WhatsAppUI.renderBody(); },

  renderBody: () => {
    const box = document.getElementById('wa_body');
    if (!box) return;
    if (WhatsAppUI.tab === 'connect')  box.innerHTML = WhatsAppUI.viewConnect();
    if (WhatsAppUI.tab === 'queue')    box.innerHTML = WhatsAppUI.viewQueue();
    if (WhatsAppUI.tab === 'inbox')    box.innerHTML = WhatsAppUI.viewInbox();
    if (WhatsAppUI.tab === 'settings') box.innerHTML = WhatsAppUI.viewSettings();
  },

  /* ============================================================
     🔗 تبويب الاتصال — شاشة الـ QR
     ============================================================ */
  viewConnect: () => {
    const W = WhatsAppUI.WA;
    const st = WhatsAppUI._lastStatus;

    if (!st) {
      return `<div style="text-align:center;padding:40px;color:var(--text-secondary);">⏳ بيتحقق من حالة الجسر…</div>`;
    }

    /* ⚠️ حالة خاصة: الجسر رادّ بس مكتبة الواتساب ناقصة.
       ده كان بيدّى رسالتين متناقضتين — "شغال" فوق و"مش شغال"
       تحت — لأن المكتبة بتتحمّل عند أول ربط مش عند التشغيل. */
    if (st.ok && st.remote && st.remote.libraryReady === false) {
      return `
        <div style="max-width:580px;margin:0 auto;text-align:center;">
          <div style="font-size:52px;margin-bottom:8px;">🧩</div>
          <h3 style="font-size:18px;font-weight:800;margin:0 0 8px;">مكتبة الواتساب ناقصة</h3>
          <p style="color:var(--text-secondary);font-size:14px;line-height:1.9;margin:0 0 16px;">
            الجسر نفسه شغّال، بس ملفات مكتبة الواتساب مش موجودة —
            عشان كده الربط بيفشل.
          </p>
          <div style="background:var(--bg-elevated);border-radius:10px;padding:16px;text-align:right;font-size:13px;line-height:2.1;">
            <strong>الحل (على جهاز التطوير):</strong><br>
            1. اقفل البرنامج.<br>
            2. شغّل <code>install-bridge.bat</code> من فولدر المشروع.<br>
            3. استنى لحد ما يقول <strong>LIBRARIES READY</strong>.<br>
            4. افتح البرنامج تانى.<br><br>
            <strong>لو دي نسخة عند عميل:</strong> النسخة اتبنت من غير
            المكتبة — تواصل مع <strong>EGYCODE</strong> لنسخة كاملة.
          </div>
          <div style="display:flex;gap:8px;justify-content:center;margin-top:16px;flex-wrap:wrap;">
            <button class="btn" style="background:${W.teal};color:#fff;border:none;font-weight:800;padding:11px 22px;"
                    onclick="WhatsAppUI.pollStatus()">🔄 افحص تاني</button>
            <button class="btn btn-secondary" onclick="WhatsAppUI.showDiag()">🩺 تشخيص</button>
          </div>
        </div>`;
    }

    // الجسر مش شغّال أو المكتبات ناقصة
    if (!st.ok) {
      const broken = st.reason === 'deps' || st.reason === 'missing';
      return `
        <div style="max-width:560px;margin:0 auto;text-align:center;">
          <div style="font-size:52px;margin-bottom:8px;">${broken ? '🧩' : '🔌'}</div>
          <h3 style="font-size:18px;font-weight:800;margin:0 0 8px;">${broken ? 'ملفات الواتساب ناقصة' : 'الجسر لسه مابدأش'}</h3>
          <p style="color:var(--text-secondary);font-size:14px;line-height:1.9;margin:0 0 18px;">${UI.esc(st.message || '')}</p>
          ${broken ? `
            <div style="background:var(--bg-elevated);border-radius:10px;padding:16px;text-align:right;font-size:13px;line-height:2;">
              النسخة دى ناقصها ملفات الواتساب. أعد تنصيب البرنامج من النسخة الكاملة،
              ولو المشكلة فضلت تواصل مع <strong>EGYCODE</strong> وابعت صورة من شاشة التشخيص.
            </div>` : `
            <div style="background:var(--bg-elevated);border-radius:10px;padding:16px;text-align:right;font-size:13px;line-height:2;">
              الجسر بيشتغل لوحده أول ما تفتح الشاشة دى. لو فضل مش راضى يشتغل،
              اقفل البرنامج وافتحه تانى.
            </div>`}
          <button class="btn" style="background:${W.teal};color:#fff;border:none;font-weight:800;padding:12px 22px;margin-top:16px;"
                  onclick="WhatsAppUI.ensureBridge()">🔄 شغّل الجسر</button>
          <button class="btn btn-secondary" style="margin-top:16px;" onclick="WhatsAppUI.showDiag()">🩺 تشخيص</button>
        </div>`;
    }

    const lines = (st.remote && st.remote.lines) || {};
    return `
      <p style="color:var(--text-secondary);font-size:13px;margin:0 0 18px;line-height:1.8;">
        خطّين مستقلين: <strong>العمليات</strong> للفواتير والتحصيل (الأهم)، و<strong>التسويق</strong> للعروض.
        فصلهم معناه إن لو رقم التسويق اتحظر، شغلك الأساسى مابيقفش.
      </p>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px;">
        ${WhatsAppUI.lineCard('operations', 'خط العمليات', 'الفواتير • التحصيل • كشوف الحساب', lines.operations)}
        ${WhatsAppUI.lineCard('marketing', 'خط التسويق', 'العروض والحملات فقط', lines.marketing)}
      </div>`;
  },

  lineCard: (purpose, title, subtitle, line) => {
    const W = WhatsAppUI.WA;
    line = line || { status: 'disconnected' };
    const connected = line.status === 'connected';
    const showingQr = line.status === 'qr' && (line.qrImage || line.qrArt);
    const drawingQr = line.status === 'qr' && !showingQr;   // V19.9.1: الكود اتجدد والصورة لسه بتترسم

    const dot = connected ? W.green : (line.status === 'qr' ? '#f59e0b' : '#94a3b8');
    const label = connected ? 'متصل' :
                  line.status === 'qr' ? 'في انتظار المسح' :
                  line.status === 'connecting' ? 'بيتصل…' :
                  line.status === 'logged-out' ? 'اتفصل — محتاج ربط' :
                  line.status === 'conflict' ? 'مفتوح فى مكان تانى' :
                  line.status === 'error' ? 'فيه مشكلة' :
                  line.status === 'recovering' ? 'بيتعافى…' :
                  line.status === 'dead' ? 'الاتصال مات' : 'غير متصل';

    let body;
    if (connected) {
      body = `
        <div style="text-align:center;padding:26px 10px;">
          <div style="width:76px;height:76px;border-radius:50%;background:${W.bubble};display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:36px;">✅</div>
          <div style="font-size:15px;font-weight:800;margin-bottom:2px;">الرقم متصل</div>
          <div style="font-family:monospace;direction:ltr;font-size:16px;color:${W.teal};font-weight:800;letter-spacing:.5px;">${UI.esc(line.phone || '—')}</div>
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px;">
            <button class="btn btn-sm" style="background:#128C7E;color:#fff;border:none;font-weight:800;" onclick="WhatsAppUI.repairLine('${purpose}')"
                    title="لو العملاء بيستلموا 'في انتظار هذه الرسالة'">🧹 إصلاح التشفير</button>
            <button class="btn btn-secondary btn-sm" onclick="WhatsAppUI.restartLine('${purpose}')"
                    title="بيقفل الاتصال ويفتحه تانى بنفس الربط — مش محتاج QR">🔁 إعادة تشغيل الاتصال</button>
            <button class="btn btn-secondary btn-sm" onclick="WhatsAppUI.resetLine('${purpose}')">🔓 فصل الرقم</button>
          </div>
          <div style="font-size:11px;color:#667781;margin-top:8px;line-height:1.7;">
            لو العملاء بيستلموا <strong>"في انتظار هذه الرسالة"</strong> دوس 🧹 — الرقم بيفضل مربوط ومش محتاج QR
          </div>
        </div>`;
    } else if (showingQr) {
      /* 🔍 الصورة الحقيقية أسهل بكتير فى المسح من الرسم النصى.
         لو المكتبة ناقصة بنكبّر الرسم النصى لأقصى حد ونحذّر —
         لأن الرسم الصغير الكاميرا مابتعرفش تقراه أصلاً. */
      const qrBox = line.qrImage
        ? `<img src="${line.qrImage}" alt="QR" style="width:270px;height:270px;display:block;image-rendering:pixelated;">`
        : `<pre style="margin:0;font-family:'Courier New',monospace;font-size:11px;line-height:9px;
                       letter-spacing:0;background:#fff;color:#000;font-weight:700;
                       transform:scaleY(1.18);transform-origin:center;padding:4px;">${UI.esc(line.qrArt || '')}</pre>`;

      const noImgWarn = (!line.qrImage && line.qrArt) ? `
        <div style="background:#FFF4E5;border:1px solid #f59e0b;border-radius:8px;
                    padding:9px 11px;font-size:11.5px;color:#92400e;line-height:1.7;margin-top:9px;text-align:right;">
          ⚠️ الكود ده مرسوم بحروف لأن مكتبة الصور ناقصة، والكاميرا ساعات مابتقراهوش.
          لو المسح فشل، بلّغ EGYCODE — النسخة محتاجة ملف ناقص.
        </div>` : '';

      // ⏱️ الكود بينتهى بعد ~20 ثانية ويتجدد لوحده
      const age = typeof line.qrAgeMs === 'number' ? Math.round(line.qrAgeMs / 1000) : null;
      body = `
        <div style="text-align:center;">
          <div style="display:inline-block;background:#fff;padding:12px;border-radius:12px;box-shadow:0 2px 10px rgba(0,0,0,.12);">
            ${qrBox}
          </div>
          ${noImgWarn}
          <ol style="text-align:right;font-size:12.5px;color:var(--text-secondary);line-height:2;margin:14px 0 0;padding-inline-start:18px;">
            <li>افتح واتساب على الموبايل</li>
            <li>الإعدادات ← <strong>الأجهزة المرتبطة</strong></li>
            <li>اضغط "ربط جهاز" وصوّر الكود ده</li>
          </ol>
          ${(line.qrCount || 0) > 1 ? `<div style="display:inline-block;margin-top:10px;background:#E7F8EE;color:#065f46;border-radius:20px;padding:4px 12px;font-size:12px;font-weight:800;">🔄 الكود اتجدد — ده رقم ${line.qrCount}، امسح اللى قدامك دلوقتى</div>` : ''}
          <div style="font-size:11.5px;color:var(--text-secondary);margin-top:8px;line-height:1.8;">
            ⏱️ الكود بيتجدد كل شوية لوحده${age !== null ? ` — عمره ${age} ثانية` : ''}.
            لو مسحت وماقبلش، استنى يتجدد وامسح الجديد.
          </div>
          <button class="btn btn-secondary btn-sm" style="margin-top:10px;" onclick="WhatsAppUI.pair('${purpose}', true)">🔄 كود جديد</button>
        </div>`;
    } else if (drawingQr) {
      body = `<div style="text-align:center;padding:40px 10px;color:var(--text-secondary);font-size:13.5px;">⏳ الكود اتجدد وبيترسم…</div>`;
    } else {
      /* 🔑 الخط المفصول أو اللى سجّل خروج لازم يقدر يطلب كود جديد.
         قبل كده كان بيعرض نفس الزرار العادى، والجسر بيحاول يستخدم
         الجلسة القديمة الميتة فمابيطلعش كود — فالمستخدم يفضل عالق.
         دلوقتى بنجبره على جلسة نضيفة (fresh) فى الحالات دى. */
      /* 🔁 V19.9.1: زرارين منفصلين وواضحين:
           • «إعادة تشغيل الاتصال» ← نفس الربط المحفوظ، من غير QR (لو فى ربط)
           • «ربط جديد» ← بيفك الجهاز ويمسح الجلسة ويطلّع كود (بتأكيد لو فى ربط) */
      const dead = ['logged-out', 'error', 'conflict', 'dead'].includes(line.status);
      const busy = ['connecting', 'recovering'].includes(line.status);
      const canRestart = line.linked && line.status !== 'logged-out';
      const detail = line.detail ? String(line.detail) : '';
      const dis = WhatsAppUI._pairing ? 'disabled' : '';
      const restartLbl = line.status === 'conflict' ? '🔁 حاول تاني' : '🔁 إعادة تشغيل الاتصال';
      const primary = canRestart
        ? `<button class="btn" style="background:${W.teal};color:#fff;border:none;font-weight:800;padding:11px 22px;" onclick="WhatsAppUI.restartLine('${purpose}')" ${dis}>${restartLbl}</button>`
        : `<button class="btn" style="background:${W.teal};color:#fff;border:none;font-weight:800;padding:11px 24px;" onclick="WhatsAppUI.newLink('${purpose}')" ${dis}>${WhatsAppUI._pairing ? '⏳ بيجهّز الكود…' : (dead ? '🆕 ربط جديد' : '🔗 اربط رقم')}</button>`;
      const secondary = canRestart
        ? `<div style="margin-top:10px;"><button class="btn btn-secondary btn-sm" onclick="WhatsAppUI.newLink('${purpose}')" ${dis}>${WhatsAppUI._pairing ? '⏳ بيجهّز الكود…' : '🆕 ربط جديد (كود QR)'}</button></div>
           <div style="font-size:11px;color:var(--text-secondary);margin-top:6px;line-height:1.7;">«إعادة تشغيل» بتحافظ على الربط • «ربط جديد» بتمسحه وتطلّع كود</div>`
        : '';

      body = `
        <div style="text-align:center;padding:26px 10px;">
          <div style="width:76px;height:76px;border-radius:50%;background:${dead ? '#FEF2F2' : 'var(--bg-elevated)'};display:flex;align-items:center;justify-content:center;margin:0 auto 12px;font-size:34px;">
            ${busy ? '⏳' : dead ? '🔌' : '📱'}
          </div>
          <p style="color:var(--text-secondary);font-size:13px;margin:0 0 6px;">
            ${busy ? 'بيتصل بواتساب…' : line.status === 'conflict' ? 'الربط ده اتفتح فى مكان تانى' : line.status === 'dead' ? 'الاتصال بواتساب مات' : dead ? 'الرقم اتفصل من الواتساب — محتاج ربط من جديد' : (canRestart ? 'الرقم مربوط بس الاتصال واقف' : 'اربط رقم واتساب بالخط ده')}
          </p>
          ${detail ? `<p style="font-size:11.5px;color:var(--text-secondary);margin:0 0 12px;line-height:1.8;">${UI.esc(detail)}</p>` : '<div style="height:8px;"></div>'}
          ${primary}
          ${secondary}
        </div>`;
    }

    return `
      <div style="border:1px solid var(--border);border-radius:12px;overflow:hidden;">
        <div style="background:var(--bg-elevated);padding:12px 16px;border-bottom:1px solid var(--border);">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="width:9px;height:9px;border-radius:50%;background:${dot};flex:0 0 auto;"></span>
            <strong style="font-size:15px;">${title}</strong>
            <span style="margin-inline-start:auto;font-size:11px;color:var(--text-secondary);">${label}</span>
          </div>
          <div style="font-size:11px;color:var(--text-secondary);margin-top:2px;">${subtitle}</div>
        </div>
        <div style="padding:16px;">${body}</div>
      </div>`;
  },

  /* ============================================================
     📤 تبويب الرسائل — الطابور بشكل شات
     ============================================================ */
  viewQueue: () => {
    const W = WhatsAppUI.WA;
    const st = WhatsApp.stats();
    const q = WhatsApp.queue().slice().reverse().slice(0, 60);

    const chip = (label, val, color) =>
      `<div style="background:var(--bg-elevated);border-radius:9px;padding:9px 12px;text-align:center;flex:1;min-width:88px;">
         <div style="font-size:11px;color:var(--text-secondary);">${label}</div>
         <div style="font-size:19px;font-weight:900;color:${color};">${val}</div>
       </div>`;

    const bubbles = q.map(m => {
      const statusIcon = m.status === 'sent' ? '<span style="color:#53BDEB;">✓✓</span>'
        : m.status === 'queued' ? '<span style="color:' + W.grey + ';">🕐</span>'
        : m.status === 'failed' ? '<span style="color:#dc2626;">⚠️</span>'
        : '<span style="color:' + W.grey + ';">⊘</span>';
      const when = m.sentAt || m.queuedAt;
      const isMarketing = m.purpose === 'marketing';
      return `
        <div style="display:flex;justify-content:flex-start;margin-bottom:9px;">
          <div style="max-width:78%;background:${m.status === 'failed' ? '#FFE9E7' : W.bubble};border-radius:8px 8px 8px 2px;padding:8px 11px;box-shadow:0 1px 1px rgba(0,0,0,.1);">
            <div style="font-size:11px;font-weight:800;color:${isMarketing ? '#b45309' : W.teal};margin-bottom:3px;">
              ${isMarketing ? '📣 تسويق' : '🧾 عمليات'} • ${UI.esc(m.label || m.to)}
            </div>
            <div style="font-size:12.5px;color:${W.ink};white-space:pre-wrap;line-height:1.65;max-height:78px;overflow:hidden;">${UI.esc(m.body.slice(0, 190))}${m.body.length > 190 ? '…' : ''}</div>
            ${m.error ? `<div style="font-size:11px;color:#dc2626;margin-top:4px;">${UI.esc(m.error)}</div>` : ''}
            <div style="display:flex;align-items:center;gap:7px;justify-content:flex-end;margin-top:4px;">
              ${m.status === 'failed' ? `<button onclick="WhatsAppUI.retry(${m.id})" style="background:none;border:none;color:${W.teal};font-size:11px;font-weight:800;cursor:pointer;font-family:inherit;">إعادة إرسال</button>` : ''}
              ${m.status === 'queued' ? `<button onclick="WhatsAppUI.cancel(${m.id})" style="background:none;border:none;color:#dc2626;font-size:11px;cursor:pointer;font-family:inherit;">إلغاء</button>` : ''}
              <span style="font-size:10px;color:${W.grey};">${UI.dateTime(when)}</span>
              ${statusIcon}
            </div>
          </div>
        </div>`;
    }).join('');

    return `
      <div style="display:flex;gap:9px;margin-bottom:16px;flex-wrap:wrap;">
        ${chip('في الانتظار', st.queued, '#f59e0b')}
        ${chip('اتبعت', st.sent, W.green)}
        ${chip('فشلت', st.failed, '#dc2626')}
        ${chip('عمليات النهاردة', st.todayOperations, W.teal)}
        ${chip('تسويق النهاردة', st.todayMarketing, '#b45309')}
      </div>

      ${st.stopped ? `<div style="background:#FFF4E5;border:1px solid #f59e0b;border-radius:9px;padding:11px 14px;font-size:13px;margin-bottom:14px;color:#92400e;">⚠️ ${UI.esc(st.stopped)}</div>` : ''}
      ${st.queued > WhatsApp.cfg().backlogWarn ? `<div style="background:#FEF2F2;border:1px solid #fca5a5;border-radius:9px;padding:11px 14px;font-size:13px;margin-bottom:14px;color:#991b1b;">
        📦 الطابور متكدّس (${st.queued} رسالة). لو دى رسايل قديمة، امسحها بدل ما تتبعت متأخرة.
        <button class="btn btn-sm btn-secondary" style="margin-inline-start:8px;" onclick="WhatsAppUI.dropOld()">امسح اللى أقدم من 24 ساعة</button>
      </div>` : ''}

      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <button class="btn btn-sm" style="background:${W.teal};color:#fff;border:none;font-weight:800;" onclick="WhatsAppUI.drainNow()">📤 ابعت اللى في الانتظار</button>
        <button class="btn btn-sm btn-secondary" onclick="WhatsAppUI.clearHistory()">🧹 نضّف السجل</button>
      </div>

      <div style="background:${W.chatBg};border-radius:12px;padding:14px;min-height:230px;max-height:440px;overflow-y:auto;">
        ${bubbles || `<div style="text-align:center;color:${W.grey};padding:56px 10px;font-size:13px;">مفيش رسايل لسه<br><span style="font-size:11.5px;">الفواتير والتذكيرات هتظهر هنا</span></div>`}
      </div>`;
  },

  /* ============================================================
     💬 تبويب الوارد
     ============================================================ */
  viewInbox: () => {
    const W = WhatsAppUI.WA;
    const list = WhatsApp.inbox();
    if (!list.length) {
      return `<div style="text-align:center;color:var(--text-secondary);padding:56px 14px;">
        <div style="font-size:44px;margin-bottom:10px;">💬</div>
        <div style="font-size:14px;font-weight:700;">مفيش ردود لسه</div>
        <div style="font-size:12px;margin-top:5px;line-height:1.8;">لما عميل يرد على رسالة من البرنامج،<br>رده هيظهر هنا على طول.</div>
      </div>`;
    }
    return `
      <div style="background:${W.chatBg};border-radius:12px;padding:14px;max-height:480px;overflow-y:auto;">
        ${list.map(m => `
          <div style="display:flex;justify-content:flex-end;margin-bottom:9px;">
            <div style="max-width:78%;background:#fff;border-radius:8px 8px 2px 8px;padding:9px 12px;box-shadow:0 1px 1px rgba(0,0,0,.1);">
              <div style="font-size:11.5px;font-weight:800;color:${W.teal};margin-bottom:3px;">
                ${m.name ? UI.esc(m.name) : '<span style="direction:ltr;display:inline-block;">' + UI.esc(m.from) + '</span>'}
              </div>
              <div style="font-size:13px;color:${W.ink};white-space:pre-wrap;line-height:1.65;">${UI.esc(m.body)}</div>
              <div style="text-align:left;font-size:10px;color:${W.grey};margin-top:4px;">${UI.dateTime(m.at)}</div>
              ${m.customerId ? `<button class="btn btn-sm btn-secondary" style="margin-top:7px;font-size:11px;padding:4px 10px;" onclick="CRMModule.openUnifiedStatement(${m.customerId})">📊 كشف حسابه</button>` : ''}
            </div>
          </div>`).join('')}
      </div>`;
  },

  /* ============================================================
     ⚙️ تبويب الإعدادات
     ============================================================ */
  viewSettings: () => {
    const cfg = WhatsApp.cfg();
    const row = (name, desc, checked, fn) => `
      <div class="perm-row">
        <div class="perm-info"><span class="perm-name">${name}</span><span class="perm-desc">${desc}</span></div>
        <label class="toggle-switch"><input type="checkbox" ${checked ? 'checked' : ''} onchange="${fn}"><span class="slider"></span></label>
      </div>`;

    return `
      ${row('تشغيل الواتساب', 'لو مقفول، الرسايل بتستنى فى الطابور ومابتتبعتش', cfg.enabled, 'WhatsAppUI.setCfg({enabled:this.checked})')}
      ${row('إرسال الفاتورة تلقائى', 'أول ما تأكّد الفاتورة، تتبعت للعميل من غير ما تدوس حاجة', cfg.autoInvoice, 'WhatsAppUI.setCfg({autoInvoice:this.checked})')}
      ${row('😴 امنع الجهاز ينام والواتساب متصل', 'لو الجهاز نام الاتصال بيقطع والرسايل بتستنى. الشاشة بتطفى عادى — بس البرنامج يفضل صاحى', WhatsAppUI._sleepOn !== false, 'WhatsAppUI.setSleepGuard(this.checked)')}

      <h4 style="font-weight:800;font-size:14px;margin:22px 0 6px;">🛡️ حماية الرقم من الحظر</h4>
      <p style="font-size:12.5px;color:var(--text-secondary);line-height:1.9;margin:0 0 14px;">
        الإرسال بفاصل ثابت هو أوضح علامة على الأتمتة، وأسرع طريق للحظر. البرنامج بيبعت
        بفاصل عشوائى بين الحدين دول، وبيبدأ بالراحة على الأرقام الجديدة.
      </p>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div><label class="form-label">السقف اليومى لكل خط</label>
          <input type="number" class="form-input" min="10" value="${cfg.dailyCap}" onchange="WhatsAppUI.setCfg({dailyCap:parseInt(this.value)||150})"></div>
        <div><label class="form-label">أقل فاصل (ثانية)</label>
          <input type="number" class="form-input" min="3" value="${Math.round(cfg.minDelayMs/1000)}" onchange="WhatsAppUI.setCfg({minDelayMs:(parseInt(this.value)||8)*1000})"></div>
        <div><label class="form-label">أكبر فاصل (ثانية)</label>
          <input type="number" class="form-input" min="5" value="${Math.round(cfg.maxDelayMs/1000)}" onchange="WhatsAppUI.setCfg({maxDelayMs:(parseInt(this.value)||25)*1000})"></div>
      </div>

      <div style="background:var(--bg-elevated);border-radius:10px;padding:14px;margin-top:20px;font-size:12.5px;line-height:1.9;color:var(--text-secondary);">
        💡 <strong>نصيحة:</strong> استخدم رقم مخصص للبرنامج مش رقمك الشخصى، وابدأ بعدد قليل أول أسبوع.
        الأرقام الجديدة اللى بتبعت مئات الرسايل من أول يوم بتتحظر بسرعة.
      </div>

      <div style="margin-top:18px;display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-secondary btn-sm" onclick="WhatsAppUI.showDiag()">🩺 تشخيص الجسر</button>
      </div>`;
  },

  /* ============================================================
     الأفعال
     ============================================================ */
  /* 😴 V19.9.1: مانع النوم (شغال افتراضى) */
  _sleepOn: true,
  loadSleepGuard: async () => {
    try { const r = await window.egycode.sys.sleepGuard(); WhatsAppUI._sleepOn = r.on !== false; } catch (_) {}
  },
  setSleepGuard: async (on) => {
    try { const r = await window.egycode.sys.sleepGuard(!!on); WhatsAppUI._sleepOn = r.on !== false; } catch (_) {}
    UI.toast(on ? '😴 الجهاز مش هينام طول ما الواتساب متصل' : 'اتقفل — الجهاز ممكن ينام عادى', 'success');
  },

  setCfg: (patch) => { WhatsApp.setCfg(patch); UI.toast('اتحفظ', 'success'); WhatsAppUI.renderBody(); },

  /* ============================================================
     ⚡ pollStatus — فحص الحالة من غير ما يبطّئ البرنامج
     ============================================================
     🐛 سبب البطء: الشاشة كانت بتعيد رسم نفسها بالكامل كل 4 ثوانى
     حتى لو مفيش أى تغيير — يعنى بناء الـ HTML كله وحرق الـ QR
     ورسمه من جديد 15 مرة فى الدقيقة. ده بياكل من الجهاز من غير
     أى فايدة.

     ✅ الحل: نقارن الحالة الجديدة بالقديمة (بصمة نصية) ومانرسمش
     إلا لو فيه اختلاف حقيقى. ده نفس مبدأ الـ Virtual DOM: قارن
     الأول، ارسم بعدين.
     ============================================================ */
  _fingerprint: (st) => {
    if (!st) return 'none';
    if (!st.ok) return 'down:' + (st.reason || '') + (st.message || '');
    const lines = (st.remote && st.remote.lines) || {};
    return ['operations', 'marketing'].map(k => {
      const l = lines[k] || {};
      // طول الـ QR كفاية للمقارنة — مانقارنش النص كله (تقيل)
      // الكود نفسه جزء من البصمة — عشان أول ما يتجدد الشاشة ترسم الجديد
      return `${k}:${l.status || ''}:${l.phone || ''}:${(l.qr || '').slice(0, 24)}:${(l.qrImage || l.qrArt || '').length}:${l.qrCount || 0}:${l.linked ? 1 : 0}:${l.detail || ''}`;
    }).join('|') + '|lib:' + (st.remote && st.remote.libraryReady);
  },

  _lastFp: null,

  pollStatus: async () => {
    if (!window.egycode || !window.egycode.wa) {
      WhatsAppUI._lastStatus = { ok: false, message: 'الواتساب متاح فى نسخة سطح المكتب بس' };
      return WhatsAppUI.paintHeader();
    }
    try {
      WhatsAppUI._lastStatus = await window.egycode.wa.status();
    } catch (err) {
      WhatsAppUI._lastStatus = { ok: false, message: 'تعذّر الوصول للجسر' };
    }

    const fp = WhatsAppUI._fingerprint(WhatsAppUI._lastStatus);
    const changed = fp !== WhatsAppUI._lastFp;
    WhatsAppUI._lastFp = fp;

    WhatsAppUI.paintHeader();
    // ⚡ الرسم بس لو اتغيّر حاجة فعلاً
    if (changed && WhatsAppUI.tab === 'connect') WhatsAppUI.renderBody();
  },

  paintHeader: () => {
    const el = document.getElementById('wa_header_status');
    const badge = document.getElementById('wa_header_badge');
    if (!el) return;
    const st = WhatsAppUI._lastStatus || {};
    const lines = (st.remote && st.remote.lines) || {};
    const ops = lines.operations || {};
    const cfg = WhatsApp.cfg();

    if (!st.ok) {
      el.textContent = st.message || 'الجسر مش شغال';
    } else if (st.remote && st.remote.libraryReady === false) {
      el.textContent = 'الجسر شغال — بس مكتبة الواتساب ناقصة';
    } else if (ops.status === 'connected') {
      el.textContent = 'خط العمليات متصل • ' + (ops.phone || '');
    } else {
      el.textContent = 'الجسر شغال — لسه مفيش رقم مربوط';
    }

    if (badge) {
      const qn = WhatsApp.stats().queued;
      const libMissing = st.ok && st.remote && st.remote.libraryReady === false;
      // 🚫 مانقولش "شغال" والمكتبة ناقصة — ده كان بيلخبط المستخدم
      const label = libMissing ? 'ناقص ملفات' : (cfg.enabled ? 'شغال' : 'مقفول');
      const color = libMissing ? '#dc2626'
        : (cfg.enabled ? WhatsAppUI.WA.green : 'rgba(255,255,255,.2)');
      badge.innerHTML = `
        <div style="display:flex;gap:7px;align-items:center;">
          ${qn ? `<span style="background:rgba(255,255,255,.2);color:#fff;border-radius:20px;padding:3px 11px;font-size:11px;font-weight:800;">${qn} في الانتظار</span>` : ''}
          <span style="background:${color};color:#fff;border-radius:20px;padding:3px 11px;font-size:11px;font-weight:800;">${label}</span>
        </div>`;
    }
  },

  ensureBridge: async () => {
    UI.toast('بيشغّل الجسر…', 'info');
    const res = await window.egycode.wa.ensure();
    if (!res.ok) UI.toast(res.message || 'فشل تشغيل الجسر', 'error');
    else UI.toast('الجسر اشتغل ✅', 'success');
    WhatsAppUI.pollStatus();
  },

  pair: async (purpose, fresh) => {
    const st = WhatsAppUI._lastStatus;
    if (st && st.ok && st.remote && st.remote.libraryReady === false) {
      return UI.toast('مكتبة الواتساب ناقصة — شغّل install-bridge.bat الأول', 'error');
    }
    WhatsAppUI._pairing = true;
    WhatsAppUI.renderBody();
    try {
      UI.toast('⏳ بيجهّز كود الربط — ممكن ياخد لحد دقيقة…', 'info');
      const res = await window.egycode.wa.pair(purpose, fresh);
      if (res && res.timeout) {
        UI.toast(res.error, 'warning');   // مهلة مش عطل — الكود ممكن يوصل بعد شوية
      } else if (res && res.ok === false) {
        UI.toast(res.error || 'فشل تجهيز الكود', 'error');
      } else if (res && !res.qr && !res.qrImage && !res.qrArt && res.status !== 'connected') {
        // رد من غير كود = الجلسة القديمة عالقة، نجرب بجلسة نضيفة
        UI.toast('الكود اتأخر — بنجرب مرة كمان بجلسة نضيفة…', 'warning');
        await window.egycode.wa.pair(purpose, true);
      }
    } catch (err) {
      UI.toast('فشل تجهيز الكود', 'error');
    } finally {
      WhatsAppUI._pairing = false;
      WhatsAppUI._lastFp = null;      // نجبر إعادة الرسم عشان الكود يبان فوراً
      WhatsAppUI.pollStatus();
      WhatsAppUI._schedulePoll();     // نرجع للوتيرة السريعة وإحنا مستنيين
    }
  },

  /* 🧹 إصلاح التشفير — بيمسح جلسات التشفير البايظة بس.
     الرقم بيفضل مربوط (creds.json مابيتمسحش) فمفيش QR. */
  repairLine: async (purpose) => {
    if (!window.egycode || !window.egycode.wa || !window.egycode.wa.repair) {
      return UI.toast('الإصلاح محتاج النسخة الجديدة من البرنامج (main.js + preload.js)', 'error');
    }
    if (!UI.confirm('إصلاح التشفير؟\n\nالرقم هيفضل مربوط ومش هتحتاج QR.\nالاتصال هيقف ثوانى ويرجع لوحده.\n\nبعد الإصلاح، ابعت رسالة تجربة لعميل كان بيستلم "في انتظار هذه الرسالة".')) return;
    const r = await window.egycode.wa.repair(purpose);
    if (r && r.ok) {
      UI.toast(`🧹 ${r.message || 'تم الإصلاح'} (${r.removed || 0} ملف)`, 'success');
      if (typeof Core !== 'undefined') Core.log('الواتساب', `إصلاح التشفير — ${purpose}`);
    } else {
      UI.toast((r && r.error) || 'تعذّر الإصلاح — جرّب تانى', 'error');
    }
    WhatsAppUI._lastFp = null;
    setTimeout(() => WhatsAppUI.pollStatus(), 2500);
  },

  /* 🔁 V19.9.1: إعادة تشغيل الاتصال بنفس الجلسة — من غير QR */
  restartLine: async (purpose) => {
    if (!window.egycode || !window.egycode.wa || !window.egycode.wa.restart) return UI.toast('محتاج النسخة الجديدة من البرنامج', 'error');
    WhatsAppUI._pairing = true; WhatsAppUI.renderBody();
    UI.toast('⏳ بيعيد تشغيل الاتصال بنفس الربط…', 'info');
    try {
      const r = await window.egycode.wa.restart(purpose);
      if (r && r.ok && r.status === 'connected') UI.toast('✅ الاتصال رجع', 'success');
      else if (r && r.ok) UI.toast('لسه بيتصل — استنى شوية', 'warning');
      else UI.toast((r && r.error) || 'تعذّر — جرّب «ربط جديد»', 'error');
    } catch (_) { UI.toast('تعذّر إعادة التشغيل', 'error'); }
    finally { WhatsAppUI._pairing = false; WhatsAppUI._lastFp = null; WhatsAppUI.pollStatus(); WhatsAppUI._schedulePoll(); }
  },

  /* 🆕 V19.9.1: ربط جديد — بيمسح الجلسة ويطلّع كود (بتأكيد لو فى ربط محفوظ) */
  newLink: async (purpose) => {
    const lines = (WhatsAppUI._lastStatus && WhatsAppUI._lastStatus.remote && WhatsAppUI._lastStatus.remote.lines) || {};
    const l = lines[purpose] || {};
    if (l.linked && !UI.confirm('ربط جديد؟\n\nالربط الحالى هيتمسح وهتحتاج تصوّر كود QR من الموبايل.\nلو عايز ترجّع الاتصال بس من غير كود، دوس «إعادة تشغيل الاتصال» بدل كده.')) return;
    return WhatsAppUI.pair(purpose, true);
  },

  resetLine: async (purpose) => {
    if (!UI.confirm('تفصل الرقم عن الخط ده؟ هتحتاج تصوّر كود QR من جديد.')) return;
    await window.egycode.wa.reset(purpose);
    UI.toast('اتفصل — صوّر كود جديد', 'success');
    WhatsAppUI._lastFp = null;
    WhatsAppUI.pollStatus();
  },

  drainNow: async () => {
    if (!WhatsApp.cfg().enabled) return UI.toast('شغّل الواتساب من الإعدادات الأول', 'error');
    UI.toast('بيبعت…', 'info');
    const res = await WhatsApp.drain({ max: 25 });
    if (res.stopped) UI.toast(res.stopped, 'error');
    else UI.toast(`اتبعت ${res.sent || 0} • فشل ${res.failed || 0}`, (res.failed ? 'warning' : 'success'));
    WhatsAppUI.renderBody();
  },

  retry: (id) => { WhatsApp.retry(id); UI.toast('هتتبعت تانى', 'success'); WhatsAppUI.renderBody(); },
  cancel: (id) => { WhatsApp.cancel(id); WhatsAppUI.renderBody(); },
  dropOld: () => { const n = WhatsApp.dropOld(24); UI.toast(`اتشال ${n} رسالة قديمة`, 'success'); WhatsAppUI.renderBody(); },
  clearHistory: () => {
    if (!UI.confirm('تمسح سجل الرسايل المبعوتة؟ اللى في الانتظار هيفضل.')) return;
    WhatsApp.clearHistory(); WhatsAppUI.renderBody();
  },

  showDiag: async () => {
    const d = await window.egycode.wa.diag();
    const old = document.getElementById('waDiagModal');
    if (old) old.remove();
    const m = document.createElement('div');
    m.id = 'waDiagModal';
    m.className = 'modal-overlay';
    m.style.zIndex = '99999';
    m.innerHTML = `
      <div class="login-card" style="max-width:620px;text-align:right;max-height:88vh;overflow-y:auto;">
        <h3 style="font-size:17px;font-weight:900;margin:0 0 12px;">🩺 تشخيص الجسر</h3>
        <pre style="background:var(--bg-elevated);padding:13px;border-radius:9px;font-size:11px;direction:ltr;text-align:left;overflow-x:auto;white-space:pre-wrap;">${UI.esc(JSON.stringify(d, null, 2))}</pre>
        <button class="btn btn-secondary w-full" style="margin-top:12px;" onclick="document.getElementById('waDiagModal').remove()">إغلاق</button>
      </div>`;
    document.body.appendChild(m);
  }
};

if (typeof window !== 'undefined') window.WhatsAppUI = WhatsAppUI;
