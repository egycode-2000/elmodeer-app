/* ============================================================
   idx.js — ⚡ V19.1: فهرس مركزى للأصناف والأشخاص
   ============================================================
   بدل S.inventory.find(...) و S.customers.find(...) جوه اللفّات
   (كل نداء بيلف على المصفوفة كلها ← مع آلاف الفواتير بتبقى ملايين المقارنات)
   بنبنى Map مرة واحدة ونسأله:  Idx.item(id)  •  Idx.person(id)
   الفهرس بيتعاد بناؤه لوحده لما المصفوفة تتغيّر، وبيتصفّر مع كل حفظ.
   ============================================================ */
const Idx = {
  _c: {},
  _get: (key) => {
    const arr = Core.get()[key] || [];
    const c = Idx._c[key];
    if (c && c.arr === arr && c.len === arr.length) return c;
    const map = new Map();
    for (let i = 0; i < arr.length; i++) map.set(arr[i].id, arr[i]);
    return (Idx._c[key] = { arr, len: arr.length, map });
  },
  _find: (key, id) => {
    let c = Idx._get(key), o = c.map.get(id);
    if (o && o.id === id) return o;
    // مش لاقيه أو اتغيّر ← نعيد البناء مرة ونسأل تانى (أمان ضد أى تعديل مباشر)
    Idx._c[key] = null; c = Idx._get(key); o = c.map.get(id);
    return (o && o.id === id) ? o : undefined;
  },
  item: (id) => Idx._find('inventory', id),
  person: (id) => Idx._find('customers', id),
  reset: () => { Idx._c = {}; }
};
try {
  ['save', 'flush'].forEach(fn => { const orig = Core[fn]; if (typeof orig === 'function') Core[fn] = function () { Idx.reset(); return orig.apply(this, arguments); }; });
} catch (_) {}
