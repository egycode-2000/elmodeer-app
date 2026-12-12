/* 👆 V20.1 — الفتح بالبصمة أو الوش على نفس الموبايل
   WebAuthn (أداة الموبايل نفسه — نفس اللى بتفتح بيها تطبيقات البنوك):
   • البصمة أو الوش مابيخرجوش من الموبايل خالص — الموبايل بيقول «أيوه ده صاحبه» بس.
   • لما تنجح بنبعت للسيرفر «مفتاح بصمة» خاص بالموبايل ده والشخص ده.
   • المفتاح بيبطل لوحده لو رقمك السرى أو دورك اتغيّر، أو الجهاز اتوقف أو اتفصل.
   • شخص واحد بس على كل موبايل (صاحب الموبايل). */
'use strict';
const Bio = {
  KEY: 'mdr_bio_v1',
  get: () => { try { return JSON.parse(localStorage.getItem(Bio.KEY)) || null; } catch (_) { return null; } },
  _set: (v) => { if (v) localStorage.setItem(Bio.KEY, JSON.stringify(v)); else localStorage.removeItem(Bio.KEY); },
  _rnd: (n) => { const a = new Uint8Array(n); crypto.getRandomValues(a); return a; },
  _b64: (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))),
  _unb64: (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0)),

  /* الموبايل فيه بصمة أو وش؟ */
  supported: async () => {
    try { return !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); }
    catch (_) { return false; }
  },

  /* تفعيل (بعد ما الشخص فتح برقمه) */
  enable: async () => {
    const me = Me.get();
    if (!me || me.legacy) return { ok: false, msg: 'افتح باسمك الأول' };
    if (!(await Bio.supported())) return { ok: false, msg: 'الموبايل ده مافيهوش بصمة أو وش متفعّل — فعّله من إعدادات الموبايل الأول' };
    let cred;
    try {
      cred = await navigator.credentials.create({ publicKey: {
        rp: { name: 'المدير موبايل' },
        user: { id: Bio._rnd(16), name: me.name || 'user', displayName: me.name || 'user' },
        challenge: Bio._rnd(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        timeout: 60000, attestation: 'none'
      } });
    } catch (e) { return { ok: false, msg: 'البصمة اتلغت أو ماتأكدتش — جرّب تانى' }; }
    if (!cred) return { ok: false, msg: 'ماتفعّلتش' };
    const r = await Api.call('cloud_bio_enable');
    Bio._set({ uid: r.person.id, name: r.person.name, bio: r.bio, cred: Bio._b64(cred.rawId), at: new Date().toISOString() });
    return { ok: true };
  },

  /* الفتح: الموبايل يتأكد من البصمة أو الوش ← السيرفر يفتح باسم الشخص */
  unlock: async () => {
    const b = Bio.get(); if (!b) return { ok: false, code: 'bio-off' };
    try {
      const a = await navigator.credentials.get({ publicKey: {
        challenge: Bio._rnd(32), allowCredentials: [{ type: 'public-key', id: Bio._unb64(b.cred) }],
        userVerification: 'required', timeout: 60000 } });
      if (!a) return { ok: false, code: 'bio-cancel' };
    } catch (e) { return { ok: false, code: 'bio-cancel' }; }
    try {
      const r = await Api.call('cloud_bio_unlock', { p_bio: b.bio });
      return { ok: true, person: r.person };
    } catch (e) {
      if (e.code === 'bio-off') Bio._set(null);
      return { ok: false, code: e.code };
    }
  },

  disable: async () => { Bio._set(null); try { await Api.call('cloud_bio_disable'); } catch (_) {} }
};
window.Bio = Bio;
