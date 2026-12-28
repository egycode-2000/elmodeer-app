/* ============================================================
   help-page.js — 📚 V20.5: شاشة «حاجات محتاج تعرفها» + كارت مفاتيح الشرح
   ============================================================
   الكلام كله فى core/help-guides.js — هنا العرض والبحث بس.
   ============================================================ */
'use strict';

const HelpPage = {
  _cat: 'top', _q: '', _id: null,

  render: () => {
    const p = document.getElementById('page-help'); if (!p) return;
    const g = HelpPage._id && HelpGuides.get(HelpPage._id);
    if (g && HelpGuides.allowed(g)) { p.innerHTML = `<div class="card hlp-page">${HelpPage._guide(g, false)}</div>`; return; }
    HelpPage._id = null;
    const cats = HelpGuides.CATS.filter(c => HelpPage._of(c.id).length);
    if (!cats.some(c => c.id === HelpPage._cat)) HelpPage._cat = (cats[0] || {}).id;
    p.innerHTML = `<div class="card hlp-page">
        <div class="hlp-top"><div class="hlp-ttl"><h2>📚 حاجات محتاج تعرفها</h2><p>كل حاجة فى البرنامج مشروحة بالراحة وبمثال. دوس على أى واحدة.</p></div>
          <input id="hlp_q" class="form-input" placeholder="🔍 اكتب سؤالك: عايز أرجّع بضاعة للمورد" value="${UI.esc(HelpPage._q)}" oninput="HelpPage.find(this.value)">
          <button class="btn btn-primary" onclick="Help.toggleAsk()">❓ اشرحلى أى زرار</button></div>
        <div class="hlp-cats" data-repeat>${cats.map(c => `<button data-c="${c.id}" onclick="HelpPage.cat('${c.id}')">${c.label}</button>`).join('')}</div>
        <div id="hlpList"></div></div>
      <div class="card hlp-page" id="hlpPrefs">${HelpPage.prefsHTML()}</div>`;
    HelpPage._paint();
  },
  _of: (cat) => HelpGuides.LIST.filter(g => HelpGuides.allowed(g) && (cat === 'top' ? g.top : g.cat === cat)),
  _tile: (g) => `<button class="hlp-c" onclick="HelpPage.open('${g.id}')"><i>${g.icon}</i><span><b>${UI.esc(g.title)}</b><p>${UI.esc(g.short)}</p>${Help.read(g.id) ? '<em>✔️ قريتها</em>' : ''}</span></button>`,
  _paint: () => {
    const box = document.getElementById('hlpList'); if (!box) return;
    const list = HelpPage._q ? HelpPage.search(HelpPage._q) : HelpPage._of(HelpPage._cat);
    document.querySelectorAll('.hlp-cats button').forEach(b => b.classList.toggle('on', !HelpPage._q && b.dataset.c === HelpPage._cat));
    box.innerHTML = list.length ? `<div class="hlp-grid">${list.map(HelpPage._tile).join('')}</div>`
      : '<div class="hlp-empty">مالقيناش حاجة بالكلام ده. جرّب كلمة واحدة، زى: مرتجع، أو فودافون، أو مورد.</div>';
  },
  find: (q) => { HelpPage._q = String(q || '').trim(); HelpPage._paint(); },
  cat: (c) => { HelpPage._cat = c; HelpPage._q = ''; const i = document.getElementById('hlp_q'); if (i) i.value = ''; HelpPage._paint(); },
  open: (id) => { HelpPage._id = id; HelpPage.render(); if (typeof App !== 'undefined' && App.scrollTop) App.scrollTop(); },
  back: () => { HelpPage._id = null; HelpPage.render(); if (typeof App !== 'undefined' && App.scrollTop) App.scrollTop(); },
  goto: (id) => { HelpPage._id = id || null; App.renderPage('help'); },
  done: (id) => { Help.markRead(id); if (document.getElementById('hlpWin')) return HelpPage.closePeek(); HelpPage.back(); },
  go: (id) => { const g = HelpGuides.get(id); HelpPage.closePeek(); if (g && g.go) g.go(); },

  /* ---------- 🔍 البحث بالكلام العادى («عايز أرجّع بضاعة للمورد») ---------- */
  STOP: new Set('عايز عايزه عاوز عاوزه انا ازاى ازاي اعمل اعملها يعنى ايه اى فى من على عن الى مع هو هى ده دى كده لو ممكن محتاج اعرف لما بتاع بتاعت بتاعتى عند عندى كل حاجه يا هل و او'.split(' ')),
  _stem: (w) => {
    let s = w.replace(/^(وال|بال|كال|فال|لل|ال)(?=..)/, '');
    if (s.length > 3) s = s.replace(/^[انتيهب](?=...)/, '');
    return s.replace(/(ات|ين|ون|ها|هم|ه|ك)$/, (m) => (s.length - m.length >= 3 ? '' : m));
  },
  _words: (t) => SmartSearch.norm(String(t || '').replace(/<[^>]*>/g, ' ')).split(' ').filter(Boolean),
  _idx: null,
  _index: () => HelpPage._idx || (HelpPage._idx = new Map(HelpGuides.LIST.map(g => {
    const st = (t) => HelpPage._words(t).map(HelpPage._stem);
    const body = g.body.map(b => [b.p, b.h, b.ex, b.warn, (b.ol || []).join(' '), (b.two || []).map(x => [x.h, x.ex, (x.ol || []).join(' ')].join(' ')).join(' ')].join(' ')).join(' ');
    return [g.id, [[st(g.title), 6], [st(g.kw), 4], [st(g.short), 3], [st(body), 1]]];
  }))),
  search: (q) => {
    const words = HelpPage._words(q).filter(w => !HelpPage.STOP.has(w)).map(HelpPage._stem).filter(w => w.length > 1);
    if (!words.length) return HelpPage._of(HelpPage._cat);
    const hit = (list, w) => list.some(x => x === w) ? 1 : w.length > 2 && list.some(x => x.startsWith(w) || (x.length > 3 && w.startsWith(x))) ? 0.7 : 0;
    const idx = HelpPage._index();
    const res = HelpGuides.LIST.filter(HelpGuides.allowed).map(g => ({ g, s: words.reduce((a, w) => a + idx.get(g.id).reduce((m, [l, k]) => m + hit(l, w) * k, 0), 0) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s);
    return res.filter(x => x.s >= res[0].s * 0.35).slice(0, 8).map(x => x.g);
  },

  /* ---------- 📖 الموضوع نفسه ---------- */
  _ol: (a) => `<ol>${a.map(x => `<li><span>${x}</span></li>`).join('')}</ol>`,
  _block: (b) => b.p ? `<p class="hlp-p">${b.p}</p>` : b.h ? `<h3>${b.h}</h3>` : b.ol ? `<div class="hlp-box">${HelpPage._ol(b.ol)}</div>`
    : b.ex ? `<div class="hlp-ex"><b>مثال:</b> ${b.ex}</div>` : b.warn ? `<div class="hlp-warn">⚠️ ${b.warn}</div>`
    : b.two ? `<div class="hlp-two">${b.two.map(x => `<div class="hlp-box ${x.tone || ''}"><h4>${x.h}</h4>${x.ol ? HelpPage._ol(x.ol) : ''}${x.ex ? `<div class="hlp-ex">${x.ex}</div>` : ''}</div>`).join('')}</div>` : '',
  _guide: (g, win) => {
    // فيه شغل مفتوح ورا الشرح ← مانوديهوش شاشة تانية ونضيّعه
    const free = !win || !HelpPage._otherWin();
    return `${win ? '<button class="hlp-x" data-esc onclick="HelpPage.closePeek()" title="قفل">✕</button>' : '<button class="btn btn-secondary hlp-back" onclick="HelpPage.back()">→ رجوع لكل الشرح</button>'}
      <h2>${g.icon} ${UI.esc(g.title)}</h2>${g.body.map(HelpPage._block).join('')}
      <div class="hlp-act">${free && g.tour ? `<button class="btn btn-primary hlp-big" onclick="Help.showMe('${g.id}')">👆 ورّينى على الشاشة</button>` : ''}
        ${free && g.go ? `<button class="btn btn-secondary" onclick="HelpPage.go('${g.id}')">↗️ افتح المكان على طول</button>` : ''}
        <span></span><button class="btn btn-secondary" onclick="HelpPage.done('${g.id}')">✔️ فهمت</button></div>`;
  },
  _otherWin: () => (typeof WindowGuard !== 'undefined' ? WindowGuard.open(WindowGuard.ALL).some(w => w.id !== 'hlpWin') : false),

  /* 🪟 الشرح فى نافذة فوق اللى انت فيه (من فقاعة الزرار) — فاتورتك المفتوحة ماتضيعش */
  peek: (id) => {
    const g = HelpGuides.get(id); if (!g) return;
    HelpPage.closePeek();
    const w = document.createElement('div'); w.id = 'hlpWin'; w.className = 'hlp-ov';
    w.innerHTML = `<div class="hlp-win hlp-page">${HelpPage._guide(g, true)}</div>`;
    document.body.appendChild(w);
  },
  /* 💡 أول مرة على التابلت: يعمل إيه عشان يستخدم الشرح (صفحات «الجديد» مقفولة هناك) */
  intro: () => {
    HelpPage.closePeek(); Help.set({ intro: true });
    const w = document.createElement('div'); w.id = 'hlpWin'; w.className = 'hlp-ov';
    w.innerHTML = `<div class="hlp-win hlp-page" style="width:520px"><h2>💡 البرنامج بقى بيشرح نفسه</h2>
      <p class="hlp-p">مش فاكر زرار بيعمل إيه؟ اسأله هو:</p>
      <div class="hlp-box">${HelpPage._ol(['دوس «❓ اشرحلى» فى الشريط اللى فوق.', 'دوس على أى زرار أو كارت: يطلعلك بيعمل إيه ومثال، ومايتنفذش حاجة.', 'خلصت؟ دوس «خلصت». والشرح الطويل فى القايمة: «📚 حاجات محتاج تعرفها».'])}</div>
      <div class="hlp-act"><button class="btn btn-primary hlp-big" onclick="HelpPage.closePeek();Help.askOn()">❓ جرّب دلوقتى</button><span></span><button class="btn btn-secondary" data-esc onclick="HelpPage.closePeek()">بعدين</button></div></div>`;
    document.body.appendChild(w);
  },
  closePeek: () => { document.getElementById('hlpWin')?.remove(); },

  /* ---------- ⚙️ المفاتيح (فى الإعدادات وتحت صفحة الشرح — لكل شخص لوحده) ---------- */
  prefsHTML: () => {
    const p = Help.prefs(), touch = !!window.__TABLET;
    const sw = (k) => `<label class="toggle-switch"><input type="checkbox" id="hlp_${k}" ${p[k] ? 'checked' : ''} onchange="Help.toggle('${k}', this.checked)"><span class="slider"></span></label>`;
    const row = (n, d, c) => `<div class="perm-row"><div class="perm-info"><span class="perm-name">${n}</span><span class="perm-desc">${d}</span></div>${c}</div>`;
    return `<h3 class="card-title">💡 الشرح والمساعدة</h3>
      ${touch ? row('❓ اشرحلى', 'دوس الزرار اللى فوق، وبعدين دوس على أى حاجة: تتشرح ومايتنفذش حاجة', '<button class="btn btn-primary btn-sm" onclick="Help.toggleAsk()">جرّب</button>') : row('💡 شرح الزراير', 'تقف بالماوس على أى زرار أو كارت، يطلعلك بيعمل إيه ومثال', sw('tips'))}
      ${touch ? '' : row('⏱️ يظهر بعد قد إيه', 'عشان مايضايقكش وانت شغال بسرعة', `<div class="hlp-seg" data-repeat>${Help.DELAYS.map(([ms, t]) => `<button class="btn btn-sm ${p.delay === ms ? 'btn-primary' : 'btn-secondary'}" onclick="Help.setDelay(${ms})">${t}</button>`).join('')}</div>`)}
      ${touch ? '' : row('🧾 الشرح فى شاشة البيع', 'مقفول عشان مايزحمش الكاشير وقت البيع، وتقدر تفتحه', sw('pos'))}
      ${row('📚 «حاجات محتاج تعرفها» فى القايمة', 'صفحة الشرح الكامل. لو خفيتها هتلاقيها فى «اشرحلى» وبعده «📚 كل الشرح»', sw('nav'))}
      <div class="hlp-ex">كل واحد يشغّله أو يقفله لنفسه. الموظف الجديد يسيبه شغال، والقديم يقفله.${touch ? '' : ' وفى أى وقت: زرار <b>F1</b> من الكيبورد، وبعده دوس على أى حاجة تتشرح ومايتنفذش.'}</div>`;
  },
  settingsCard: () => `<div class="card hlp-page">${HelpPage.prefsHTML()}</div>`,
  repaintPrefs: () => { const b = document.getElementById('hlpPrefs'); if (b) b.innerHTML = HelpPage.prefsHTML(); }
};
if (typeof window !== 'undefined') window.HelpPage = HelpPage;
