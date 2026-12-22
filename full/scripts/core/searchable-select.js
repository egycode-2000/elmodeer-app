/* ============================================================
   searchable-select.js — قايمة اختيار بالبحث (Searchable Dropdown)
   ============================================================
   استخدام بسيط:
      <select id="myselect">...</select>
      Searchable.attach('myselect');

   النتيجة:
      - خانة بحث ظاهرة مكان الـ select
      - الـ select الأصلى مستخبى وبيفضل شغّال عادى:
        getElementById('myselect').value بترجع القيمة،
        و change event بيشتغل زى ماهو — فمفيش شاشة اتأثرت.

   V7: الفلترة والقايمة بقت من محرّك البحث الذكى (smart-search.js):
      • فهم الإملاء العربى (احمد = أحمد، مدرسه = مدرسة)
      • أى كلمة بأى ترتيب، والبحث بالتليفون أو الباركود
      • إكمال تلقائى جوه الخانة (Tab يقبله)
      • تحت كل اقتراح: التليفون والرصيد للعميل، والسعر والمخزون للصنف
      • القايمة مابقتش بتختفى لو الشاشة اتعاد رسمها
   ============================================================ */
'use strict';

const Searchable = {
  _attached: new Set(),
  _observers: {},

  /* نوع البيانات من اسم الخانة: rep_cust → عملاء، sup_id → موردين،
     pos_item → أصناف. لو مش واضح، القايمة بتشتغل بالأسماء بس. */
  _kindOf: (selectId, opts) => {
    if (opts && opts.kind) return opts.kind;
    const id = String(selectId).toLowerCase();
    if (/sup/.test(id)) return 'supplier';
    if (/cust/.test(id)) return 'customer';
    if (/prod|item/.test(id)) return 'item';
    return null;
  },

  /* العناصر = اختيارات الـ select الأصلى، ومعاها بيانات إضافية
     (تليفون/رصيد/مخزون) لو لقينا السجل بتاعها */
  _buildItems: (selectId, opts) => {
    const select = document.getElementById(selectId);
    if (!select) return [];
    const kind = Searchable._kindOf(selectId, opts);
    let byId = null;
    if (kind && typeof SmartSearch !== 'undefined') {
      const src = kind === 'customer' ? SmartSearch.sources.customers()
                : kind === 'supplier' ? SmartSearch.sources.suppliers()
                : SmartSearch.sources.inventory();
      byId = new Map(src.map(x => [String(x.id), x]));
    }
    return [...select.options]
      .filter(o => o.value !== '' || o.textContent.trim())
      .filter(o => !o.disabled)
      .map(o => {
        const label = o.textContent.trim();
        const rich = byId && byId.get(String(o.value));
        return {
          kind: kind || selectId, id: o.value, value: o.value, label,
          sub: rich ? rich.sub : '', keys: rich ? rich.keys : [], badge: rich ? rich.badge : null
        };
      });
  },

  _container: (selectId) => document.querySelector(`.searchable-select[data-target-id="${selectId}"]`),
  _input: (selectId) => { const c = Searchable._container(selectId); return c && c.querySelector('.searchable-input'); },

  /* ============================================================
     attach — يحوّل <select> لـ searchable
     ============================================================ */
  attach: (selectId, opts = {}) => {
    const select = document.getElementById(selectId);
    if (!select || Searchable._attached.has(selectId)) return;
    Searchable._attached.add(selectId);

    const container = document.createElement('div');
    container.className = 'searchable-select';
    container.dataset.targetId = selectId;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'form-input searchable-input';
    input.placeholder = opts.placeholder || 'ابحث أو اختر...';
    input.autocomplete = 'off';
    container.appendChild(input);

    select.parentNode.insertBefore(container, select);
    select.style.display = 'none';

    const currentOption = select.options[select.selectedIndex];
    if (select.value && currentOption) input.value = currentOption.textContent.trim();

    if (typeof SmartSearch !== 'undefined') {
      SmartSearch.attach(input, {
        items: SmartSearch.cached(() => Searchable._buildItems(selectId, opts)),
        max: opts.max || 50,
        onPick: (item) => Searchable._select(selectId, item.value, item.label)
      });
    }

    input.addEventListener('blur', () => setTimeout(() => Searchable._onBlur(selectId), 160));

    /* 🧹 المراقب بيتخزّن عشان نفصله عند إعادة الربط — من غير كده
       كل إعادة رسم بتسيب مراقب شغال ويبطّأ البرنامج مع الوقت. */
    if (Searchable._observers[selectId]) {
      try { Searchable._observers[selectId].disconnect(); } catch (e) { /* راح */ }
    }
    const observer = new MutationObserver(() => {
      const st = input._ss;
      if (st && st.cfg.items && st.cfg.items.reset) st.cfg.items.reset();
      Searchable._refreshFromSelect(selectId);
    });
    observer.observe(select, { childList: true });
    Searchable._observers[selectId] = observer;
  },

  /* يفصل المراقب ويشيل الخانة — للتنظيف الكامل */
  detach: (selectId) => {
    if (Searchable._observers[selectId]) {
      try { Searchable._observers[selectId].disconnect(); } catch (e) { /* راح */ }
      delete Searchable._observers[selectId];
    }
    Searchable._attached.delete(selectId);
    const c = Searchable._container(selectId);
    if (c) c.remove();
  },

  /* ============================================================
     🔁 reattach — إعادة الربط من غير ما نضيّع كتابة المستخدم
     ============================================================
     الشاشة لما بتتعاد رسمها، بنحتفظ باللى مكتوب وبمكان المؤشر،
     ونرجّعهم بعد إعادة البناء لو الخانة كانت مركّز عليها.
     ============================================================ */
  reattach: (selectId, opts = {}) => {
    const old = Searchable._container(selectId);
    let keep = null;
    if (old) {
      const inp = old.querySelector('.searchable-input');
      if (inp) {
        keep = {
          value: (typeof SmartSearch !== 'undefined') ? SmartSearch.typed(inp) : inp.value,
          focused: document.activeElement === inp,
          start: inp.selectionStart, end: inp.selectionEnd
        };
      }
      old.remove();
    }
    if (Searchable._observers[selectId]) {
      try { Searchable._observers[selectId].disconnect(); } catch (e) { /* راح */ }
      delete Searchable._observers[selectId];
    }
    Searchable._attached.delete(selectId);
    Searchable.attach(selectId, opts);

    if (keep && keep.value) {
      const inp = Searchable._input(selectId);
      if (inp) {
        inp.value = keep.value;
        if (keep.focused) {
          inp.focus();
          try { inp.setSelectionRange(keep.value.length, keep.value.length); } catch (e) { /* تجاهل */ }
          // نفتح القايمة تانى بنفس الكلام
          inp.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }
    }
  },

  /* ============================================================
     _onBlur — سيبت الخانة، نعمل إيه باللى كتبته؟
     ============================================================
     1. لقينا نتيجة واحدة بس؟ نختارها — ده اللى المستخدم قاصده.
     2. فيه أكتر من نتيجة؟ نسيب اللى كتبه عشان يكمّل.
     3. مفيش كتابة؟ نرجّع الاختيار الحالى.
     ============================================================ */
  _onBlur: (selectId) => {
    const select = document.getElementById(selectId);
    const input = Searchable._input(selectId);
    if (!select || !input) return;
    if (document.activeElement === input) return;

    const typed = input.value.trim();
    const currentOption = select.options[select.selectedIndex];

    // الاسم مطابق للاختيار الحالى بالظبط؟ خلاص
    if (currentOption && currentOption.value && typed === currentOption.textContent.trim()) return;

    if (typed) {
      const matches = [...select.options].filter(o => o.value &&
        ((typeof SmartSearch !== 'undefined')
          ? SmartSearch.matches(typed, [o.textContent])
          : Searchable._norm(o.textContent).includes(Searchable._norm(typed))));
      // تطابق تام مع اسم واحد يتقدّم على أى حاجة
      const exact = matches.filter(o => Searchable._norm(o.textContent) === Searchable._norm(typed));
      const pick = exact.length === 1 ? exact[0] : (matches.length === 1 ? matches[0] : null);
      if (pick) {
        if (select.value !== pick.value) {
          select.value = pick.value;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        }
        input.value = pick.textContent.trim();
        return;
      }
      if (matches.length > 1) return;
    }

    if (currentOption && currentOption.value) {
      input.value = currentOption.textContent.trim();
    } else if (!typed) {
      input.value = '';
    }
  },

  /* 🔎 توحيد النص — متساب للتوافق مع أى كود قديم بيناديه */
  _norm: (t) => (typeof SmartSearch !== 'undefined')
    ? SmartSearch.norm(t).replace(/ /g, '')
    : String(t || '').toLowerCase().replace(/[أإآا]/g, 'ا').replace(/[ىي]/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ''),

  /* ============================================================
     _select — اختيار (يحدّث الـ select الأصلى + يطلق change)
     ============================================================ */
  _select: (selectId, value, label) => {
    const select = document.getElementById(selectId);
    const input = Searchable._input(selectId);
    if (!select || !input) return;
    select.value = value;
    input.value = label;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  },

  /* ============================================================
     _refreshFromSelect — لما الـ select الأصلى يتحدّث
     ============================================================ */
  _refreshFromSelect: (selectId) => {
    const select = document.getElementById(selectId);
    const input = Searchable._input(selectId);
    if (!select || !input) return;
    // ⛔ لو المستخدم بيكتب دلوقتى، مانلمسش الخانة
    if (document.activeElement === input) return;
    const currentOption = select.options[select.selectedIndex];
    if (currentOption && currentOption.value) input.value = currentOption.textContent.trim();
  }
};

if (typeof window !== 'undefined') window.Searchable = Searchable;
