/* fmt.js — كتابة الأرقام والأوقات والأرصدة (عرض بس — مفيش ولا حسبة هنا) */
'use strict';
const F = {
  esc: (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  /* المبلغ: «3,200» من غير علامة سالب (السالب بيتكتب «تم تنزيل») */
  n: (v) => {
    const x = Math.round((parseFloat(v) || 0) * 100) / 100;
    return `<span class="num">${Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 2 })}</span>`;
  },
  money: (v) => {
    const x = Math.round((parseFloat(v) || 0) * 100) / 100;
    return x < 0 ? 'تم تنزيل ' + F.n(-x) : F.n(x);
  },
  /* رصيد عميل أو مورد: متبقى عليه • له عندنا • خالص */
  bal: (v) => {
    const x = Math.round((parseFloat(v) || 0) * 100) / 100;
    if (x > 0.009) return `متبقى عليه ${F.n(x)}`;
    if (x < -0.009) return `له عندنا ${F.n(-x)}`;
    return 'خالص';
  },
  balClass: (v) => (v > 0.009 ? 'red' : v < -0.009 ? 'green' : ''),
  time: (iso) => { try { return new Date(iso).toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' }); } catch (_) { return ''; } },
  dayKey: (d) => { const x = new Date(d); return x.getFullYear() + '-' + x.getMonth() + '-' + x.getDate(); },
  /* «منذ 3 دقايق» • «10:42 ص» • «امبارح 11:05 م» • «8 ديسمبر» */
  when: (iso) => {
    if (!iso) return '';
    const d = new Date(iso), now = new Date();
    const min = Math.round((now - d) / 60000);
    if (min < 1) return 'دلوقتى';
    if (min < 60) return 'منذ ' + CloudCatalog.durText(min);
    if (F.dayKey(d) === F.dayKey(now)) return F.time(iso);
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (F.dayKey(d) === F.dayKey(y)) return 'امبارح ' + F.time(iso);
    try { return d.toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' }) + ' ' + F.time(iso); } catch (_) { return iso.slice(0, 10); }
  },
  ago: (iso) => {
    if (!iso) return '—';
    const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return 'من ثوانى';
    if (min < 60) return 'من ' + CloudCatalog.durText(min);
    if (min < 1440) return 'من ' + CloudCatalog.durText(Math.round(min / 60) * 60);
    return 'من ' + CloudCatalog.durText(Math.round(min / 1440) * 1440);
  },
  dateLong: (d) => { try { return (d || new Date()).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' }); } catch (_) { return ''; } },
  qty: (v) => (typeof UI !== 'undefined' && UI.qty) ? UI.qty(v) : String(v)
};
window.F = F;
