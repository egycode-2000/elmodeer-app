/* ============================================================
   whatsapp.js — محرّك رسائل الواتساب (طابور + إرسال متدرّج)
   ============================================================
   البرنامج مابيبعتش للواتساب مباشرة أبداً. بيحط الرسالة فى طابور،
   والمحرّك ده بياخدها واحدة واحدة ويسلّمها للجسر.

   ليه طابور مش إرسال مباشر؟
   • لو النت قطع أو الجسر واقف، الرسالة مابتضيعش — بتستنى.
   • الإرسال بيبقى بمهلة عشوائية بين كل رسالة والتانية. الإرسال
     بفاصل ثابت هو أوضح بصمة أوتوماتيك ممكن واتساب يشوفها، ودى
     أسرع طريق للحظر. المهلة العشوائية بتخلّى الشكل طبيعى.
   • الأرقام الجديدة بتبدأ بالراحة (Warm-up) — أول 20 رسالة
     بفواصل أطول، زى ما بتعمل أى منظومة إرسال محترمة.

   الخطّان:
   • operations — الفواتير والتحصيل وكشوف الحساب. مقدّسة.
   • marketing  — العروض والحملات بس. لو الرقم ده اتحظر، شغلك
                  الأساسى مابيقفش.
   ============================================================ */
'use strict';

const WhatsApp = {

  /* ---------- الإعدادات الافتراضية ---------- */
  DEFAULTS: {
    enabled: false,          // الجسر مقفول لحد ما العميل يفعّله
    autoInvoice: false,      // إرسال الفاتورة تلقائى بعد التأكيد
    dailyCap: 150,           // سقف الرسائل اليومى لكل خط
    minDelayMs: 8000,        // أقل مهلة بين رسالتين
    maxDelayMs: 25000,       // أكبر مهلة
    backlogWarn: 50          // نحذّر لو الطابور اتكدّس
  },

  _timer: null,
  _draining: false,
  _consecutiveFailures: 0,
  _stoppedReason: null,

  /* ---------- الوصول للإعدادات والطابور ---------- */
  cfg: () => {
    const S = Core.get();
    if (!S.settings.whatsapp) S.settings.whatsapp = {};
    return Object.assign({}, WhatsApp.DEFAULTS, S.settings.whatsapp);
  },
  setCfg: (patch) => {
    const S = Core.get();
    S.settings.whatsapp = Object.assign({}, WhatsApp.cfg(), patch);
    Core.save();
    return S.settings.whatsapp;
  },

  queue: () => {
    const S = Core.get();
    if (!Array.isArray(S.waQueue)) S.waQueue = [];
    return S.waQueue;
  },

  counters: () => {
    const S = Core.get();
    const today = (Core.todayLocal ? Core.todayLocal() : new Date().toISOString().slice(0, 10));   // 🕛 V19.9
    if (!S.waCounters || S.waCounters.day !== today) {
      S.waCounters = { day: today, operations: 0, marketing: 0 };
    }
    return S.waCounters;
  },

  /* ============================================================
     ➕ enqueue — إضافة رسالة للطابور
     ============================================================
     purpose: 'operations' (افتراضى) أو 'marketing'
     ============================================================ */
  enqueue: ({ to, body, purpose, label, refType, refId, expiresInHours, ctx, media, doc, alt }) => {
    const S = Core.get();
    // 🧪 الوضع التجريبى: مفيش ولا رسالة تدخل الطابور
    if (typeof Demo !== 'undefined' && Demo.active()) return { ok: false, error: 'وضع تجريبى — الواتساب متوقف' };
    const phone = UI.normalizePhone(to);
    if (!UI.isValidPhone(phone)) return { ok: false, error: 'رقم غير صالح' };
    if (!body || !String(body).trim()) return { ok: false, error: 'الرسالة فاضية' };

    if (!Array.isArray(S.waQueue)) S.waQueue = [];
    if (!S.nextIds) S.nextIds = {};
    if (!S.nextIds.waMsg) S.nextIds.waMsg = 1;

    /* 🎁 نقطة واحدة: كل رسالة بتخرج من البرنامج بتلبس الهوية هنا.
       مافيش شاشة بتحطها بنفسها — فمستحيل رسالة تخرج من غيرها. */
    const finalBody = (typeof Brand !== 'undefined' && Brand.wrap)
      ? Brand.wrap(body, ctx || {}) : String(body);

    const msg = {
      id: S.nextIds.waMsg++,
      to: phone,
      body: finalBody,
      purpose: purpose === 'marketing' ? 'marketing' : 'operations',
      label: label || '',
      refType: refType || null,
      refId: refId || null,
      ...(media ? { media: String(media) } : {}),   // 📄 V10: مسار ملف (PDF) يتبعت كمرفق
      // 📲 V20.6: طلب من التابلت ← الورقة بتتعمل لحظة الإرسال (alt = الكلام لو الملف مااتعملش)
      ...(doc ? { doc, alt: (typeof Brand !== 'undefined' && Brand.wrap) ? Brand.wrap(alt || '', ctx || {}) : String(alt || '') } : {}),
      status: 'queued',
      attempts: 0,
      error: null,
      queuedAt: new Date().toISOString(),
      // الرسالة اللى فات وقتها ماتتبعتش — إشعار متأخر بيعمل ضرر
      expiresAt: expiresInHours
        ? new Date(Date.now() + expiresInHours * 3600000).toISOString()
        : null,
      sentAt: null
    };
    S.waQueue.push(msg);
    WhatsApp._invalidateCount();

    // نحتفظ بآخر 500 رسالة فى السجل
    if (S.waQueue.length > 500) {
      const keep = S.waQueue.filter(m => m.status === 'queued');
      const done = S.waQueue.filter(m => m.status !== 'queued').slice(-400);
      S.waQueue = done.concat(keep);
    }

    Core.save();
    WhatsApp.nudge();     // رسالة واحدة تخرج فوراً من غير انتظار الدورة
    return { ok: true, id: msg.id };
  },

  /* ---------- حالة الطابور ---------- */
  stats: () => {
    const q = WhatsApp.queue();
    const c = WhatsApp.counters();
    return {
      queued: q.filter(m => m.status === 'queued').length,
      sent: q.filter(m => m.status === 'sent').length,
      failed: q.filter(m => m.status === 'failed').length,
      expired: q.filter(m => m.status === 'expired').length,
      todayOperations: c.operations,
      todayMarketing: c.marketing,
      stopped: WhatsApp._stoppedReason,
      draining: WhatsApp._draining
    };
  },

  /* ---------- تنظيف الطابور ---------- */
  expireStale: () => {
    const now = Date.now();
    let n = 0;
    WhatsApp.queue().forEach(m => {
      if (m.status === 'queued' && m.expiresAt && new Date(m.expiresAt).getTime() < now) {
        m.status = 'expired';
        m.error = 'انتهت صلاحية الرسالة';
        n++;
      }
    });
    return n;
  },

  dropOld: (hours = 24) => {
    const cutoff = Date.now() - hours * 3600000;
    let n = 0;
    WhatsApp.queue().forEach(m => {
      if (m.status === 'queued' && new Date(m.queuedAt).getTime() < cutoff) {
        m.status = 'expired';
        m.error = 'اتشالت يدوى — رسالة قديمة';
        n++;
      }
    });
    Core.save();
    return n;
  },

  retry: (id) => {
    const m = WhatsApp.queue().find(x => x.id === id);
    if (!m) return false;
    m.status = 'queued';
    m.attempts = 0;
    m.error = null;
    WhatsApp._invalidateCount();
    Core.save();
    WhatsApp.nudge();
    return true;
  },

  cancel: (id) => {
    const m = WhatsApp.queue().find(x => x.id === id);
    if (!m || m.status !== 'queued') return false;
    m.status = 'expired';
    m.error = 'اتلغت يدوى';
    WhatsApp._invalidateCount();
    Core.save();
    return true;
  },

  clearHistory: () => {
    const S = Core.get();
    S.waQueue = WhatsApp.queue().filter(m => m.status === 'queued');
    Core.save();
  },

  /* ============================================================
     ⏱️ nextDelay — المهلة قبل الرسالة اللى بعدها
     ============================================================ */
  nextDelay: (sentToday) => {
    const cfg = WhatsApp.cfg();
    const base = cfg.minDelayMs + Math.random() * (cfg.maxDelayMs - cfg.minDelayMs);
    const warmup = sentToday < 20 ? 1.6 : 1;   // الأرقام الجديدة تبدأ بالراحة
    return Math.round(base * warmup);
  },

  /* ============================================================
     📤 drain — تفريغ الطابور رسالة رسالة
     ============================================================ */
  drain: async ({ max = 10 } = {}) => {
    if (WhatsApp._draining) return { skipped: true };
    if (!window.egycode || !window.egycode.wa) return { skipped: true };

    const cfg = WhatsApp.cfg();
    if (!cfg.enabled) return { skipped: true, reason: 'الجسر مقفول من الإعدادات' };

    WhatsApp._draining = true;
    WhatsApp._stoppedReason = null;

    try {
      WhatsApp.expireStale();
      WhatsApp._invalidateCount();

      let sent = 0, failed = 0;

      for (let i = 0; i < max; i++) {
        const q = WhatsApp.queue();
        const msg = q.find(m => m.status === 'queued');
        if (!msg) break;

        const counters = WhatsApp.counters();
        if ((counters[msg.purpose] || 0) >= cfg.dailyCap) {
          WhatsApp._stoppedReason = `وصلت السقف اليومى (${cfg.dailyCap}) لخط ${msg.purpose === 'marketing' ? 'التسويق' : 'العمليات'}`;
          break;
        }

        // 📲 V20.6: رسالة من التابلت معاها ورقة ← نعمل الملف دلوقتى
        if (msg.doc && !msg.media) {
          const f = await SendKit.file(msg.doc);
          if (f.ok) msg.media = f.path; else if (msg.alt) msg.body = msg.alt;
          delete msg.doc; delete msg.alt;
        }

        let result;
        try {
          result = await window.egycode.wa.send({
            purpose: msg.purpose, to: msg.to, body: msg.body, ...(msg.media ? { media: msg.media } : {})
          });
        } catch (err) {
          result = { ok: false, error: err.message };
        }

        if (result && result.ok) {
          msg.status = 'sent';
          msg.sentAt = new Date().toISOString();
          counters[msg.purpose] = (counters[msg.purpose] || 0) + 1;
          sent++;
          WhatsApp._consecutiveFailures = 0;
        } else {
          msg.attempts++;
          msg.error = String((result && result.error) || 'فشل الإرسال').slice(0, 200);
          if (msg.attempts >= 3) msg.status = 'failed';
          failed++;
          WhatsApp._consecutiveFailures++;

          // 5 فشل ورا بعض = فيه حاجة غلط فى الرقم نفسه، نوقف ونبلّغ
          if (WhatsApp._consecutiveFailures >= 5) {
            WhatsApp._stoppedReason = 'اتوقف تلقائى بعد 5 محاولات فاشلة — راجع حالة الجسر';
            Core.log('واتساب', 'إيقاف تلقائى بعد 5 محاولات فاشلة');
            break;
          }
        }

        WhatsApp._invalidateCount();
        Core.save();

        // المهلة بتحمى الدفعات الكبيرة — الرسالة الواحدة بتخرج على طول
        const more = WhatsApp.queue().some(m => m.status === 'queued');
        if (!more) break;
        await new Promise(r => setTimeout(r, WhatsApp.nextDelay(counters[msg.purpose] || 0)));
      }

      Core.save();
      if (typeof WhatsAppUI !== 'undefined' && WhatsAppUI.refreshIfOpen) WhatsAppUI.refreshIfOpen();
      return { sent, failed, stopped: WhatsApp._stoppedReason };
    } finally {
      WhatsApp._draining = false;
    }
  },

  /* ============================================================
     🔌 keepAlive — يتأكد إن الجسر والأرقام فاضلين متصلين
     ============================================================
     الجسر ممكن يقع، والواتساب ممكن يفصل الجلسة من ناحيته. بنفحص
     كل دقيقة: لو الجسر واقف نرجّعه، ولو الخط اتفصل نبلّغ المستخدم
     مرة واحدة بس (مش كل دقيقة عشان مانزنّش عليه).
     ============================================================ */
  _aliveTimer: null,
  _lastLineState: {},

  keepAlive: () => {
    if (WhatsApp._aliveTimer) return;
    if (!window.egycode || !window.egycode.wa) return;

    const check = async () => {
      if (!WhatsApp.cfg().enabled) return;
      try {
        const st = await window.egycode.wa.status();

        // الجسر نفسه واقف → نرجّعه
        if (!st.ok) {
          await window.egycode.wa.ensure();
          return;
        }

        // الخطوط: نراقب اللى كان متصل وفصل
        const lines = (st.remote && st.remote.lines) || {};
        ['operations', 'marketing'].forEach(purpose => {
          const cur = (lines[purpose] && lines[purpose].status) || 'disconnected';
          const prev = WhatsApp._lastLineState[purpose];
          WhatsApp._lastLineState[purpose] = cur;

          // كان متصل وبقى مفصول → تنبيه مرة واحدة
          if (prev === 'connected' && cur !== 'connected' && cur !== 'connecting' && cur !== 'recovering') {
            const name = purpose === 'marketing' ? 'التسويق' : 'العمليات';
            UI.toast(`⚠️ خط ${name} اتفصل من الواتساب — افتح شاشة الواتساب وأعد الربط`, 'error');
          }
        });
      } catch (e) { /* نجرب فى الدورة الجاية */ }
    };

    check();
    WhatsApp._aliveTimer = setInterval(check, 60000);
  },

  stopKeepAlive: () => {
    if (WhatsApp._aliveTimer) { clearInterval(WhatsApp._aliveTimer); WhatsApp._aliveTimer = null; }
  },

  /* ---------- الدورة التلقائية ---------- */
  /* ⚡ عدّاد فى الذاكرة للرسايل المنتظرة — بدل ما نلف على الطابور
     كله كل 9 ثوانى وهو غالباً فاضى. مع 500 رسالة فى السجل، الـ
     some() دى كانت بتتنفذ 400 مرة فى الساعة من غير أى داعى. */
  _pendingCount: null,
  _countPending: () => {
    if (WhatsApp._pendingCount === null) {
      WhatsApp._pendingCount = WhatsApp.queue().filter(m => m.status === 'queued').length;
    }
    return WhatsApp._pendingCount;
  },
  _invalidateCount: () => { WhatsApp._pendingCount = null; },

  start: (intervalMs = 9000) => {
    if (WhatsApp._timer) return;
    WhatsApp.keepAlive();   // 🔌 مراقبة الاتصال
    WhatsApp._timer = setInterval(() => {
      if (WhatsApp._draining) return;
      if (!WhatsApp.cfg().enabled) return;
      if (!WhatsApp._countPending()) return;
      WhatsApp.drain({ max: 8 }).catch(() => {});
    }, intervalMs);
  },

  stop: () => {
    if (WhatsApp._timer) { clearInterval(WhatsApp._timer); WhatsApp._timer = null; }
    WhatsApp.stopKeepAlive();
  },

  /** بعد ما نحط رسالة على طول — عشان الواحدة تخرج فوراً */
  nudge: () => {
    if (WhatsApp._draining) return;
    if (!WhatsApp.cfg().enabled) return;
    setTimeout(() => { WhatsApp.drain({ max: 3 }).catch(() => {}); }, 400);
  },

  /* ============================================================
     🧾 sendInvoice — إرسال فاتورة (يدوى أو تلقائى بعد التأكيد)
     ============================================================ */
  /* نص الفاتورة بيتبنى من القالب اللى فى الإعدادات — قابل للتعديل بالكامل */
  buildInvoiceText: (inv) => {
    if (typeof InvoiceTemplate !== 'undefined') return InvoiceTemplate.render(inv);
    // بديل بسيط لو ملف القالب مش محمّل
    const S = Core.get();
    return `معرض ${S.settings.showroomName || ''}\n🧾 فاتورة #${inv.id}\n` +
           `الإجمالي: ${UI.cur(inv.total)} | المدفوع: ${UI.cur(inv.paid)}`;
  },

  /* ============================================================
     📨 sendAny — إرسال أى محتوى للعميل (كشف حساب، تذكير، إيصال…)
     ============================================================ */
  sendTo: ({ customerId, phone, body, label, purpose, refType, refId }) => {
    const S = Core.get();
    let to = phone;
    if (!to && customerId) {
      const c = (S.customers || []).find(x => x.id === customerId);
      to = c && c.phone;
    }
    if (!to) return { ok: false, error: 'مفيش رقم مسجّل للعميل' };
    return WhatsApp.enqueue({
      to, body, label: label || '', purpose: purpose || 'operations',
      refType: refType || null, refId: refId || null, expiresInHours: 48
    });
  },

  sendInvoice: (inv, opts = {}) => {
    const S = Core.get();
    const cust = (S.customers || []).find(c => c.id === inv.customerId);
    const phone = cust && cust.phone;
    if (!phone) return { ok: false, error: 'العميل مالوش رقم مسجّل' };

    return WhatsApp.enqueue({
      to: phone,
      body: WhatsApp.buildInvoiceText(inv),
      purpose: 'operations',
      label: `فاتورة #${inv.id} — ${inv.customerName || ''}`,
      refType: 'invoice',
      refId: inv.id,
      expiresInHours: opts.expiresInHours || 48,
      ctx: { name: cust.name, customerId: cust.id }
    });
  },

  /* 🤖 الإرسال التلقائى بعد تأكيد الفاتورة (لو مفعّل) */
  autoSendInvoice: (inv) => {
    const cfg = WhatsApp.cfg();
    if (!cfg.enabled || !cfg.autoInvoice) return;

    /* 👁️ لو المعاينة مفعّلة، الفاتورة بتظهر فى نافذة المعاينة
       الأول بدل ما تتبعت لوحدها — والكاشير يدوس "إرسال". */
    if (typeof MsgPreview !== 'undefined' && MsgPreview.enabled()) {
      const S = Core.get();
      const cust = (S.customers || []).find(c => c.id === inv.customerId);
      if (!cust || !cust.phone) return;
      MsgPreview.open({
        phone: cust.phone, body: WhatsApp.buildInvoiceText(inv), name: cust.name,
        opts: { label: `فاتورة #${inv.id} — ${cust.name}`, refType: 'invoice', refId: inv.id, customerId: cust.id }
      });
      return;
    }

    const res = WhatsApp.sendInvoice(inv);
    if (res.ok) {
      UI.toast('📲 الفاتورة اتحطت في طابور الواتساب', 'info');
    }
    // لو العميل مالوش رقم، بنعدّى بهدوء — مش وقت إزعاج الكاشير
  },

  /* ---------- استقبال ردود العملاء ---------- */
  _inbox: [],
  bindInbound: () => {
    if (!window.egycode || !window.egycode.wa || !window.egycode.wa.onInbound) return;
    window.egycode.wa.onInbound((data) => {
      if (!data || !data.from) return;
      const S = Core.get();
      const cust = (S.customers || []).find(c =>
        c.phone && UI.normalizePhone(c.phone) === UI.normalizePhone(data.from));
      WhatsApp._inbox.unshift({
        from: data.from,
        name: cust ? cust.name : null,
        customerId: cust ? cust.id : null,
        body: data.body || '',
        purpose: data.purpose || 'operations',
        at: new Date().toISOString()
      });
      while (WhatsApp._inbox.length > 100) WhatsApp._inbox.pop();
      if (typeof WhatsAppUI !== 'undefined' && WhatsAppUI.refreshIfOpen) WhatsAppUI.refreshIfOpen();
    });
  },

  inbox: () => WhatsApp._inbox
};

if (typeof window !== 'undefined') window.WhatsApp = WhatsApp;
