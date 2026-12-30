/* Salotto — account Stremio: login, accesso col telefono, sync addon. */
'use strict';

/* ---------- Account Stremio: importa gli addon configurati da telefono/PC ---------- */
var Account = {
  API: 'https://api.strem.io/api/',
  user: function () { return Store.get('user', null); },
  login: function (email, password) {
    return postJSON(this.API + 'login', { type: 'Login', email: email, password: password, facebook: false })
      .then(function (r) {
        if (r.error || !r.result) throw new Error((r.error && r.error.message) || 'login fallito');
        Library.clear();
        Store.set('authKey', r.result.authKey);
        Store.set('user', { email: (r.result.user && r.result.user.email) || email });
        return r.result;
      });
  },
  logout: function () { Store.del('authKey'); Store.del('user'); Library.clear(); },
  /* Accesso col telefono: link.stremio.com crea un codice + QR, poi si interroga finché l'utente conferma */
  LINK: 'https://link.stremio.com/api/v2/',
  linkCreate: function () {
    return fetchJSON(this.LINK + 'create?type=Create').then(function (r) {
      if (!r || !r.result || !r.result.code) throw new Error((r && r.error && r.error.message) || 'codice non disponibile');
      return r.result;   // { code, link, qrcode }
    });
  },
  linkRead: function (code) {
    return fetchJSON(this.LINK + 'read?type=Read&code=' + encodeURIComponent(code)).then(function (r) {
      return (r && r.result && r.result.authKey) ? r.result.authKey : null;
    });
  },
  useAuthKey: function (key) {
    Library.clear();
    Store.set('authKey', key);
    return postJSON(this.API + 'getUser', { type: 'GetUser', authKey: key }).then(function (r) {
      var email = (r && r.result && r.result.email) || 'account Stremio';
      Store.set('user', { email: email });
    }, function () { Store.set('user', { email: 'account Stremio' }); });
  },
  syncAddons: function () {
    var key = Store.get('authKey', null);
    if (!key) return Promise.reject(new Error('non hai fatto l\'accesso'));
    return postJSON(this.API + 'addonCollectionGet', { type: 'AddonCollectionGet', authKey: key, update: true })
      .then(function (r) {
        if (r.error || !r.result) throw new Error((r.error && r.error.message) || 'sync fallita');
        var list = (r.result.addons || []).filter(function (a) {
          return a.transportUrl && a.manifest && !/^https?:\/\/(127\.0\.0\.1|localhost)/.test(a.transportUrl);
        }).map(function (a) { return { transportUrl: a.transportUrl, manifest: a.manifest }; });
        if (!list.length) throw new Error('nessun addon trovato nell\'account');
        Addons.setAll(list);
        return list.length;
      });
  }
};
