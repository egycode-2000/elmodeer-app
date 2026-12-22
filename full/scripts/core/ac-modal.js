/* ============================================================
   ac-modal.js — 🪟 V20.3: نافذة موحّدة للحسابات والموظفين
   ============================================================
   النافذة عمرها ما تعدّى طول الشاشة (92%)، الجزء اللى فى النص
   بيتمرّر لوحده، وزراير التأكيد ثابتة تحت دايماً — عشان زرار
   «تأكيد» مايتقطعش زى ما حصل فى نافذة المرتجع عند العميل.
   الـ id لازم يخلص بـ Modal عشان App.closePopups يقفلها مع التنقّل.
   ============================================================ */
'use strict';

const AcModal = {
  open: (id, o) => {
    o = o || {};
    AcModal.close(id);
    const el = document.createElement('div');
    el.id = id;
    el.className = 'ac-ov';
    el.innerHTML = `<div class="ac-md ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true">
      <div class="ac-hd"><h2>${o.title || ''}</h2><button class="x" type="button" data-esc aria-label="إغلاق" onclick="AcModal.close('${id}')">✕</button></div>
      <div class="ac-bd" id="${id}_bd">${o.body || ''}</div>
      ${o.foot === false ? '' : `<div class="ac-ft">${o.foot || `<button class="btn btn-secondary main" onclick="AcModal.close('${id}')">إغلاق</button>`}</div>`}
    </div>`;
    document.body.appendChild(el);
    return el;
  },
  body: (id, html) => { const b = document.getElementById(id + '_bd'); if (b) b.innerHTML = html; },
  close: (id) => { const el = document.getElementById(id); if (el) el.remove(); },
  val: (id) => { const el = document.getElementById(id); return el ? el.value : ''; },
  num: (id) => parseFloat(AcModal.val(id)) || 0,
  pills: (name, items, cur, onclick) => `<div class="ac-pills">${items.map(([v, label]) =>
    `<button type="button" class="ac-pill ${v === cur ? 'on' : ''}" data-pill="${name}" data-v="${v}" onclick="${onclick}('${name}','${v}')">${label}</button>`).join('')}</div>`
};

if (typeof window !== 'undefined') window.AcModal = AcModal;
