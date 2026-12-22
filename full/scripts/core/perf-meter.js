/* ============================================================
   perf-meter.js — 🩺 V19: عدّاد السرعة
   ============================================================
   بيسجّل فى صمت: كل شاشة أخدت قد إيه تفتح، الحفظ أخد قد إيه،
   وأى "تهنيجة" (شغل وقّف البرنامج أكتر من عُشر ثانية).
   التقرير بيتفتح من النافذة المخفية ويتنسخ أو يتحفظ ملف
   عشان يتبعت للدعم مع النسخة الاحتياطية.
   (سجل صغير: آخر 300 قياس بس — مابياخدش مساحة من بياناتك)
   ============================================================ */
const PerfMeter = {
  KEY: 'egycode_perf_v1',
  MAX: 300,
  log: [],            // [وقت، اسم، مللى ثانية]
  long: [],           // [وقت، مللى ثانية، كانت فين]
  _where: '',
  startedAt: Date.now(),

  add: (name, ms) => {
    PerfMeter.log.push([Date.now(), name, Math.round(ms)]);
    if (PerfMeter.log.length > PerfMeter.MAX) PerfMeter.log.splice(0, PerfMeter.log.length - PerfMeter.MAX);
    PerfMeter._saveSoon();
  },
  /* بنلفّ الدالة بعدّاد — من غير ما نغيّر شغلها */
  wrap: (obj, fn, label) => {
    if (!obj || typeof obj[fn] !== 'function' || obj[fn]._pm) return;
    const orig = obj[fn];
    const w = function () {
      const a = performance.now();
      const nm = typeof label === 'function' ? label.apply(null, arguments) : label;
      PerfMeter._where = nm;
      try { return orig.apply(this, arguments); }
      finally { PerfMeter.add(nm, performance.now() - a); }
    };
    w._pm = true;
    obj[fn] = w;
  },
  _saveSoon: () => {
    clearTimeout(PerfMeter._t);
    PerfMeter._t = setTimeout(() => { try { localStorage.setItem(PerfMeter.KEY, JSON.stringify({ log: PerfMeter.log, long: PerfMeter.long.slice(-60) })); } catch (_) {} }, 4000);
  },
  _load: () => { try { const d = JSON.parse(localStorage.getItem(PerfMeter.KEY) || '{}'); PerfMeter.log = Array.isArray(d.log) ? d.log.slice(-PerfMeter.MAX) : []; PerfMeter.long = Array.isArray(d.long) ? d.long.slice(-60) : []; } catch (_) {} },
  clear: () => { PerfMeter.log = []; PerfMeter.long = []; try { localStorage.removeItem(PerfMeter.KEY); } catch (_) {} },

  PAGES: { dashboard: 'لوحة التحكم', sales: 'البيع', pos: 'البيع', audit: 'سجل النشاط', crm: 'العملاء', inventory: 'المخزن', suppliers: 'الموردين', expenses: 'المصروفات والخزنة', reports: 'التقارير', settings: 'الإعدادات', logs: 'سجل النشاط', ai: 'المساعد الذكى', whatsapp: 'واتساب المعرض' },
  init: () => {
    if (PerfMeter._on) return; PerfMeter._on = true;
    PerfMeter._load();
    const W = PerfMeter.wrap;
    if (typeof App !== 'undefined') W(App, 'renderPage', (p) => 'فتح شاشة: ' + (PerfMeter.PAGES[p] || p));
    if (typeof Core !== 'undefined') { W(Core, 'flush', 'الحفظ على الهارد'); }
    if (typeof Person !== 'undefined') W(Person, 'open', 'فتح صفحة شخص');
    if (typeof PurchaseModule !== 'undefined') { W(PurchaseModule, 'open', 'فتح فاتورة شراء'); W(PurchaseModule, 'save', 'حفظ فاتورة شراء'); }
    if (typeof POSModule !== 'undefined') { W(POSModule, 'checkout', 'حفظ فاتورة بيع'); }
    if (typeof GlobalSearch !== 'undefined') W(GlobalSearch, 'run', 'البحث');
    if (typeof StatementBook !== 'undefined') W(StatementBook, 'html', 'تجهيز كشف الحساب');
    try {
      new PerformanceObserver((l) => l.getEntries().forEach(e => {
        if (e.duration < 100) return;
        PerfMeter.long.push([Date.now(), Math.round(e.duration), PerfMeter._where || '']);
        if (PerfMeter.long.length > 120) PerfMeter.long.splice(0, 60);
        PerfMeter._saveSoon();
      })).observe({ entryTypes: ['longtask'] });
    } catch (_) {}
  },

  /* ---------- 📋 التقرير ---------- */
  stats: () => {
    const by = {};
    PerfMeter.log.forEach(([, n, ms]) => { const s = by[n] || (by[n] = { n, count: 0, sum: 0, max: 0 }); s.count++; s.sum += ms; if (ms > s.max) s.max = ms; });
    return Object.values(by).map(s => Object.assign(s, { avg: Math.round(s.sum / s.count) })).sort((a, b) => b.avg - a.avg);
  },
  grade: (ms) => ms < 150 ? '🟢 سريع' : ms < 500 ? '🟡 مقبول' : ms < 1500 ? '🟠 بطىء' : '🔴 بطىء جداً',
  env: () => {
    const S = (typeof Core !== 'undefined') ? Core.get() : {};
    const kb = (k) => { try { return Math.round((localStorage.getItem(k) || '').length / 1024); } catch (_) { return 0; } };
    let total = 0; try { for (let i = 0; i < localStorage.length; i++) total += (localStorage.getItem(localStorage.key(i)) || '').length; } catch (_) {}
    const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
    return {
      customers: (S.customers || []).length, items: (S.inventory || []).length, invoices: (S.invoices || []).length, supplies: (S.supplies || []).length,
      ledger: (S.contactLedger || []).length + (S.supplierLedger || []).length, moves: (S.cashMoves || []).length,
      dataKB: kb('egycode_erp_v5_master'), storeKB: Math.round(total / 1024), storePct: Math.round(total / 5200000 * 100),
      memMB: mem, cores: navigator.hardwareConcurrency || '?', ramGB: navigator.deviceMemory || '?',
      screen: window.innerWidth + '×' + window.innerHeight, upMin: Math.round((Date.now() - PerfMeter.startedAt) / 60000),
      waView: document.documentElement.classList.contains('wa-view-on') ? 'ظاهر' : 'مش ظاهر',
      version: (typeof VersionCheck !== 'undefined' && VersionCheck.VERSION) || ''
    };
  },
  text: () => {
    const E = PerfMeter.env(), st = PerfMeter.stats();
    const L = [];
    L.push('🩺 تقرير عدّاد السرعة — ELMODEER ' + E.version);
    const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
    L.push('التاريخ: ' + d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' الساعة ' + p2(d.getHours()) + ':' + p2(d.getMinutes()));
    L.push('');
    L.push('— الجهاز —');
    L.push(`المعالج: ${E.cores} أنوية • الرام: ${E.ramGB} جيجا تقريباً • الشاشة: ${E.screen}`);
    L.push(`ذاكرة البرنامج دلوقتى: ${E.memMB === null ? 'مش متاحة' : E.memMB + ' ميجا'} • شغال من ${E.upMin} دقيقة • واتساب المعرض: ${E.waView}`);
    L.push('');
    L.push('— حجم البيانات —');
    L.push(`أشخاص ${E.customers} • أصناف ${E.items} • فواتير بيع ${E.invoices} • فواتير شراء ${E.supplies} • حركات الكشوف ${E.ledger} • حركات الخزنة ${E.moves}`);
    L.push(`حجم البيانات ${E.dataKB} كيلوبايت • المساحة المستخدمة ${E.storePct}% من الحد`);
    L.push('');
    L.push('— زمن كل عملية (متوسط • أقصى • عدد المرات) —');
    if (!st.length) L.push('لسه مفيش قياسات — استخدم البرنامج شوية وارجع');
    st.forEach(s => L.push(`${PerfMeter.grade(s.avg)}  ${s.n}: ${s.avg} مللى • ${s.max} مللى • ${s.count} مرة`));
    L.push('');
    const lg = PerfMeter.long;
    L.push(`— التهنيجات (أكتر من عُشر ثانية): ${lg.length} —`);
    lg.slice().sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(x => L.push(`${x[1]} مللى • ${new Date(x[0]).toLocaleTimeString('en-GB')} • ${x[2] || 'من غير عملية معروفة'}`));
    return L.join('\n');
  },
  panelHTML: () => {
    const E = PerfMeter.env(), st = PerfMeter.stats().slice(0, 8);
    const rows = st.map(s => `<tr><td>${UI.esc(s.n)}</td><td class="keep" style="text-align:center;">${s.avg}</td><td class="keep" style="text-align:center;">${s.max}</td><td class="keep" style="text-align:center;">${s.count}</td><td>${PerfMeter.grade(s.avg)}</td></tr>`).join('');
    return `
      <div style="font-size:12px;color:var(--text-secondary);margin:4px 0 6px;line-height:1.8;">
        البيانات <b class="keep">${E.dataKB}</b> كيلوبايت (<b class="keep">${E.storePct}%</b> من المساحة) • ذاكرة البرنامج <b class="keep">${E.memMB === null ? '—' : E.memMB}</b> ميجا • التهنيجات <b class="keep">${PerfMeter.long.length}</b></div>
      ${st.length ? `<div class="table-wrap" style="max-height:210px;overflow:auto;"><table class="table" style="font-size:12px;"><thead><tr><th>العملية</th><th>متوسط (مللى)</th><th>أقصى</th><th>مرات</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`
        : '<div style="font-size:12px;">لسه مفيش قياسات — استخدم البرنامج شوية وارجع هنا.</div>'}
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        <button class="btn btn-primary btn-sm" onclick="PerfMeter.copy()">📋 انسخ التقرير</button>
        <button class="btn btn-secondary btn-sm" onclick="PerfMeter.download()">💾 احفظه ملف</button>
        <button class="btn btn-secondary btn-sm" onclick="PerfMeter.clear();UI.toast('اتمسح سجل القياسات','info');SecretCode.close()">🧹 امسح القياسات</button>
      </div>
      ${PerfMeter.gpuHTML()}`;
  },
  copy: () => {
    const t = PerfMeter.text();
    const ok = () => UI.toast('📋 التقرير اتنسخ — الصقه فى الواتساب للدعم', 'success');
    try { navigator.clipboard.writeText(t).then(ok, () => PerfMeter.download()); } catch (_) { PerfMeter.download(); }
  },
  download: () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([PerfMeter.text()], { type: 'text/plain;charset=utf-8' }));
    a.download = 'تقرير-السرعة-' + new Date().toISOString().slice(0, 10) + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },

  /* ---------- 🎮 تسريع الرسم (كارت الشاشة) ---------- */
  _gpu: null,
  gpuHTML: () => {
    const api = window.egycode && window.egycode.sys;
    if (!api || !api.gpuGet) return '';
    const on = PerfMeter._gpu;
    if (on === null) { api.gpuGet().then(r => { PerfMeter._gpu = !(r && r.off); const el = document.getElementById('pmGpu'); if (el) el.outerHTML = PerfMeter.gpuHTML(); }).catch(() => {}); return '<div id="pmGpu"></div>'; }
    return `<div id="pmGpu" style="margin-top:10px;padding:8px 10px;border-radius:9px;background:var(--bg-secondary,#f8fafc);font-size:12px;line-height:1.8;">
      🎮 <b>تسريع الرسم بكارت الشاشة:</b> ${on ? '<span style="color:#16a34a;font-weight:900;">شغال</span> (الأسرع)' : '<span style="color:#dc2626;font-weight:900;">مقفول</span> (الوضع الآمن — أبطأ)'}
      <button class="btn btn-secondary btn-sm" style="margin-inline-start:8px;" onclick="PerfMeter.gpuSet(${on ? 'false' : 'true'})">${on ? 'اقفله (لو الشاشة بتقطّع أو بتسوّد)' : 'شغّله'}</button>
      <div style="color:var(--text-secondary);">التغيير بيتنفذ بعد ما تقفل البرنامج وتفتحه.</div></div>`;
  },
  gpuSet: (on) => {
    const api = window.egycode && window.egycode.sys;
    if (!api || !api.gpuSet) return;
    api.gpuSet(!!on).then(() => { PerfMeter._gpu = !!on; UI.toast('تم — اقفل البرنامج وافتحه عشان التغيير يتنفذ', 'success'); const el = document.getElementById('pmGpu'); if (el) el.outerHTML = PerfMeter.gpuHTML(); });
  }
};
if (typeof document !== 'undefined') {
  const go = () => setTimeout(PerfMeter.init, 0);      // بعد ما كل الملفات تتحمّل
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go);
}
