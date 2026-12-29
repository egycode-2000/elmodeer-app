/* =====================================================================
   🧾 invoice-send.js — V19.8: إرسال الفاتورة (كلام أو PDF) + حفظها PDF
   📨 V20.6: الاختيارين والإرسال نفسه من SendKit (زى كل الرسايل)
   =====================================================================
   مكان واحد لكل الشاشات (البحث عن فاتورة • صفحة العميل • المعاينة •
   لوحة التحكم • بعد البيع على طول) — زى قاعدة "مصدر واحد":
     • InvoiceSend.format()   ← 'text' (الافتراضى) أو 'pdf' — الشكل الأساسى من الإعدادات
     • InvoiceSend.pdf(id)    ← يحفظ الفاتورة PDF فى Documents\ELMODEER\فواتير
     • InvoiceSend.send(id)   ← يبعتها واتساب بالشكل المختار (أو اللى تحدده)
     • InvoiceSend.auto(inv)  ← بعد البيع (حسب إعداد "فاتورة بيع")
   الفاتورة دايماً بآخر شكل ليها (InvoiceBook.view) — لو اتعدّلت تطلع معدّلة.
   ===================================================================== */
'use strict';

const InvoiceSend = {
  /* الشكل الأساسى للفاتورة (المفتاح فى كارت SendKit) */
  format: () => SendKit.def('invoice'),
  setFormat: (f) => SendKit.setDef('invoice', f === 'pdf' ? 'pdf' : 'text'),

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

  /* 📲 الإرسال — format: 'text' | 'pdf' (لو مش متحدد ← اختيار العميل، وإلا الأساسى)
     phone: رقم اتكتب دلوقتى • عميل نقدى من غير رقم ← المعاينة تفتح وخانة الرقم فاضية */
  send: async (x, format, phone) => {
    const inv = InvoiceSend._inv(x);
    if (!inv) return UI.toast('الفاتورة مش موجودة', 'error');
    const cust = InvoiceSend._cust(inv), name = cust ? cust.name : (inv.customerName || 'عميل نقدى');
    return SendKit.send({ doc: { kind: 'invoice', id: inv.id }, text: InvoiceSend.text(inv), phone: phone || (cust && cust.phone) || '', name,
      customerId: cust ? cust.id : null, format, label: `فاتورة #${inv.id} — ${name}`, refType: 'invoice', refId: inv.id });
  },

  /* 🎬 بعد البيع على طول — حسب "فاتورة بيع" فى أحداث الواتساب */
  auto: async (rawInv) => {
    const inv = InvoiceSend._inv(rawInv);
    if (!inv) return 'skipped';
    const c = InvoiceSend._cust(inv);
    if (!c) return 'skipped';
    return WaEvents.send('saleInvoice', { phone: c.phone, name: c.name, customerId: c.id, refType: 'invoice', refId: inv.id,
      text: InvoiceSend.text(inv), doc: { kind: 'invoice', id: inv.id } });
  }
};

if (typeof window !== 'undefined') window.InvoiceSend = InvoiceSend;
