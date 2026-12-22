/* =====================================================================
   🧾 invoice-send.js — V19.8: إرسال الفاتورة (كلام أو PDF) + حفظها PDF
   =====================================================================
   مكان واحد لكل الشاشات (البحث عن فاتورة • صفحة العميل • المعاينة •
   لوحة التحكم • بعد البيع على طول) — زى قاعدة "مصدر واحد":
     • InvoiceSend.format()   ← 'text' (الافتراضى) أو 'pdf' — من الإعدادات
     • InvoiceSend.pdf(id)    ← يحفظ الفاتورة PDF فى Documents\ELMODEER\فواتير
     • InvoiceSend.send(id)   ← يبعتها واتساب بالشكل المختار (أو اللى تحدده)
     • InvoiceSend.auto(inv)  ← بعد البيع (حسب إعداد "فاتورة بيع")
   الفاتورة دايماً بآخر شكل ليها (InvoiceBook.view) — لو اتعدّلت تطلع معدّلة.
   ===================================================================== */
'use strict';

const InvoiceSend = {
  FORMATS: { text: '💬 كلام (رسالة)', pdf: '📄 ملف PDF' },

  format: () => {
    const f = (Core.get().settings || {}).invoiceSendFormat;
    return f === 'pdf' ? 'pdf' : 'text';
  },
  setFormat: (f) => {
    const S = Core.get();
    S.settings.invoiceSendFormat = f === 'pdf' ? 'pdf' : 'text';
    Core.log('إرسال الفاتورة', InvoiceSend.FORMATS[S.settings.invoiceSendFormat]);
    Core.save();
    UI.toast(`✅ الفاتورة هتتبعت: ${InvoiceSend.FORMATS[S.settings.invoiceSendFormat]}`, 'success');
  },

  _inv: (x) => {
    const raw = typeof x === 'object' ? x : (Core.get().invoices || []).find(v => v.id === x);
    return raw ? InvoiceBook.view(raw) : null;
  },
  _cust: (inv) => (Core.get().customers || []).find(c => c.id === inv.customerId) || null,
  fileName: (inv) => `فاتورة ${inv.id} — ${inv.customerName || 'عميل نقدى'}`,

  /* 📄 حفظ PDF — silent: من غير رسالة ولا فتح الفولدر (للإرسال) */
  pdf: async (x, opts) => {
    opts = opts || {};
    const inv = InvoiceSend._inv(x);
    if (!inv) { UI.toast('الفاتورة مش موجودة', 'error'); return { ok: false }; }
    const r = await PrintKit.pdf(Print.invoiceHTML(inv), InvoiceSend.fileName(inv), { folder: 'فواتير', overwrite: true, silent: !!opts.silent });
    if (r && r.ok) Core.log('فاتورة PDF', `#${inv.id} — ${inv.customerName || ''}`);
    return r || { ok: false };
  },

  /* رسالة قصيرة مع الـ PDF (الملف فيه التفاصيل) */
  caption: (inv) => {
    const E = Explain;
    const rem = (inv.remainingNow != null) ? inv.remainingNow : InvoiceBook.remaining(inv.id);   // ⏳ V19.9 (P1-4)
    return [
      `🧾 *فاتورة رقم ${inv.id}*${inv.edited ? ' (✏️ معدّلة)' : ''}`,
      `📅 ${E.date(inv.date)}`,
      `💰 الإجمالى: ${E.money(inv.total || 0)}`,
      `✅ المدفوع: ${E.money(inv.paid || 0)}`,
      rem > 0.004 ? `⏳ المتبقى منها: ${E.money(rem)}` : '✔️ خالصة',
      '',
      '📄 الفاتورة كاملة فى الملف المرفق'
    ].join('\n');
  },

  text: (inv) => (typeof InvoiceTemplate !== 'undefined') ? InvoiceTemplate.render(inv) : WhatsApp.buildInvoiceText(inv),

  /* 📲 الإرسال — format: 'text' | 'pdf' (لو مش متحدد ← إعداد البرنامج) */
  send: async (x, format) => {
    const inv = InvoiceSend._inv(x);
    if (!inv) return UI.toast('الفاتورة مش موجودة', 'error');
    const cust = InvoiceSend._cust(inv);
    const fmt = format || InvoiceSend.format();
    const label = `فاتورة #${inv.id} — ${cust ? cust.name : (inv.customerName || '')}`;
    if (!cust || !cust.phone) {
      // عميل نقدى أو من غير رقم ← نافذة الاختيارات القديمة (تكتب الرقم بإيدك)
      if (fmt === 'pdf') await InvoiceSend.pdf(inv);
      return UI.waMenu(inv.customerId || 0, { invoice: inv });
    }
    if (fmt !== 'pdf') {
      return UI.waSend(cust.phone, InvoiceSend.text(inv), { label, refType: 'invoice', refId: inv.id, customerId: cust.id, name: cust.name });
    }
    if (typeof Demo !== 'undefined' && Demo.active()) return UI.toast('🧪 وضع تجريبى — الواتساب متوقف', 'info');
    const r = await InvoiceSend.pdf(inv, { silent: true });
    if (!r || !r.ok) return;
    return UI.waSend(cust.phone, InvoiceSend.caption(inv), { label, refType: 'invoice', refId: inv.id, customerId: cust.id, name: cust.name, media: r.path });
  },

  /* 🎬 بعد البيع على طول — حسب "فاتورة بيع" فى أحداث الواتساب */
  auto: async (rawInv) => {
    const inv = InvoiceSend._inv(rawInv);
    if (!inv) return 'skipped';
    const c = InvoiceSend._cust(inv);
    if (!c) return 'skipped';
    const base = { phone: c.phone, name: c.name, customerId: c.id, refType: 'invoice', refId: inv.id };
    if (InvoiceSend.format() !== 'pdf' || WaEvents.mode('saleInvoice') === 'off' || WaEvents.optedOut(c.id) || !c.phone
        || (typeof Demo !== 'undefined' && Demo.active())) {
      return WaEvents.send('saleInvoice', Object.assign(base, { text: InvoiceSend.text(inv) }));
    }
    const r = await InvoiceSend.pdf(inv, { silent: true });
    if (!r || !r.ok) return WaEvents.send('saleInvoice', Object.assign(base, { text: InvoiceSend.text(inv) }));   // الـ PDF فشل ← الكلام
    return WaEvents.send('saleInvoice', Object.assign(base, { text: InvoiceSend.caption(inv), media: r.path }));
  },

  /* ⚙️ كارت الإعدادات */
  settingsHTML: () => {
    const f = InvoiceSend.format();
    const b = (k) => `<button class="btn ${f === k ? 'btn-primary' : 'btn-secondary'}" onclick="InvoiceSend.setFormat('${k}');SettingsModule.render()">${InvoiceSend.FORMATS[k]}</button>`;
    return `
      <div class="card" style="border:2px solid #25D366;">
        <h3 class="card-title" style="color:#128C7E;border-bottom-color:#25D366;">📨 الفاتورة بتتبعت للعميل إزاى؟</h3>
        <p class="text-sm text-gray-500 mb-3">ده الشكل اللى بيتبعت بيه زرار «📲 واتساب» فى أى مكان، والفاتورة اللى بتتبعت بعد البيع.
          <b>الكلام</b> = الرسالة اللى تحت (القالب). <b>PDF</b> = ملف الفاتورة بنفس شكل الطباعة + رسالة قصيرة فيها الإجمالى والمتبقى.</p>
        <div class="flex gap-2" style="flex-wrap:wrap;">${b('text')}${b('pdf')}</div>
        <p class="text-xs text-gray-500 mt-2">💡 فى البحث عن الفواتير وصفحة العميل فيه زرار «📄 PDF» يحفظ أى فاتورة ملف — مهما كان الاختيار هنا.</p>
      </div>`;
  }
};

if (typeof window !== 'undefined') window.InvoiceSend = InvoiceSend;
