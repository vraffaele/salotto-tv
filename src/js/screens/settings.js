/* Salotto — impostazioni. */
'use strict';

/* ================= IMPOSTAZIONI ================= */
Screens.register('settings', {
  show: function () { this.render(); Nav.first(); },
  resume: function () { if (!Account.user()) this.render(); },
  hide: function () { this.stopLink(); this.stopRefract(); },
  leave: function () { this.stopLink(); this.stopRefract(); },

  /* ---- Refract: accesso col codice (device flow) ---- */
  startRefract: function () {
    var self = this, token = {};
    this.stopRefract();
    this.rfToken = token;
    this.rfStatus('Chiedo un codice a Refract…');
    Refract.deviceStart().then(function (d) {
      if (self.rfToken !== token) return;
      self.rf = d;
      if (self.rfEls) self.rfEls.code.textContent = d.user_code;
      self.rfStatus('<span class="dots"><i></i><i></i><i></i></span> In attesa di conferma dal telefono', true);
      var wait = Math.max(5, d.interval || 5) * 1000, until = Date.now() + (d.expires_in || 600) * 1000;
      function tick() {
        if (self.rfToken !== token) return;
        if (Date.now() > until) { self.rfStatus('Codice scaduto. Premi "Nuovo codice".'); return; }
        Refract.devicePoll(d.device_code).then(function (st) {
          if (self.rfToken !== token) return;
          if (st === 'ok') {
            self.stopRefract();
            toast('Refract collegato');
            Screens.map.home.version = -1;   // ricarica la Home con Up Next e Watchlist
            if (Screens.top() === self) self.render('rf-sync');
            return;
          }
          if (st === 'slow_down') wait += 5000;
          self.rfTimer = setTimeout(tick, wait);
        }, function (e) {
          if (self.rfToken !== token) return;
          Log.error('refract login', e.message);
          self.rfStatus('Accesso non riuscito (' + e.message + '). Premi "Nuovo codice".');
        });
      }
      self.rfTimer = setTimeout(tick, wait);
    }, function (e) {
      if (self.rfToken !== token) return;
      Log.error('refract codice', e.message);
      self.rfStatus('Non riesco a ottenere il codice (' + e.message + ').');
    });
  },
  rfStatus: function (msg, html) {
    if (!this.rfEls) return;
    if (html) this.rfEls.status.innerHTML = msg; else this.rfEls.status.textContent = msg;
  },
  stopRefract: function () { clearTimeout(this.rfTimer); this.rfTimer = null; this.rfToken = null; },
  startLink: function () {
    var self = this, token = {};
    this.stopLink();
    this.linkToken = token;
    this.link = null;
    if (this.qrEls) { this.qrEls.status.textContent = 'Creo il codice…'; this.qrEls.img.style.visibility = 'hidden'; }
    Account.linkCreate().then(function (r) {
      if (self.linkToken !== token) return;
      self.link = r; self.linkAt = Date.now();
      self.paintLink();
      self.poll = setInterval(function () {
        if (self.linkToken !== token) return;
        if (Date.now() - self.linkAt > 5 * 60 * 1000) { self.startLink(); return; }   // codice scaduto: ne creo uno nuovo
        Account.linkRead(r.code).then(function (authKey) {
          if (!authKey || self.linkToken !== token) return;
          self.stopLink();
          if (self.qrEls) self.qrEls.status.textContent = 'Collegato! Importo gli addon…';
          Account.useAuthKey(authKey).then(function () { return Account.syncAddons(); }).then(function (n) {
            toast('Accesso riuscito · ' + n + ' addon importati');
            if (Screens.top() === self) self.render('sync');
          }, function (e) {
            toast('Collegato, ma la sincronizzazione non è riuscita: ' + e.message, 5000);
            if (Screens.top() === self) self.render('sync');
          });
        }, function () {});
      }, 3000);
    }, function (e) {
      if (self.linkToken !== token) return;
      Log.error('link stremio', e.message);
      if (self.qrEls) self.qrEls.status.textContent = 'Non riesco a creare il codice (' + e.message + '). Riprova con "Nuovo codice".';
    });
  },
  paintLink: function () {
    if (!this.qrEls || !this.link) return;
    var r = this.link;
    this.qrEls.img.src = /^https?:/.test(r.qrcode || '') || /^data:/.test(r.qrcode || '') ? r.qrcode :
      'https://link.stremio.com/qr?data=' + encodeURIComponent(r.link);
    this.qrEls.code.textContent = r.code;
    this.qrEls.status.innerHTML = '<span class="dots"><i></i><i></i><i></i></span> In attesa di conferma dal telefono';
  },
  stopLink: function () { clearInterval(this.poll); this.poll = null; this.linkToken = null; },
  section: function (title, sub) {
    var s = h('div', 'set-section');
    s.appendChild(h('div', 'set-h', title));
    if (sub) s.appendChild(h('div', 'set-note', sub));
    $('set-body').appendChild(s);
    return s;
  },
  render: function (focusKey) {
    var self = this, body = $('set-body');
    body.innerHTML = '';
    function key(el, k) { el.setAttribute('data-k', k); return el; }

    /* Account Stremio */
    var user = Account.user();
    var acc = this.section('Account Stremio', user
      ? 'Collegato come ' + user.email + '. Gestisci gli addon da web.stremio.com (telefono o PC), poi qui premi Sincronizza.'
      : null);
    if (!user) {
      var qr = h('div', 'qr-box');
      var qrImg = h('div', 'qr-img');
      var img = h('img'); img.style.visibility = 'hidden';
      img.onload = function () { img.style.visibility = 'visible'; };
      qrImg.appendChild(img);
      qrImg.appendChild(h('div', 'qr-loading', '…'));
      qr.appendChild(qrImg);
      var txt = h('div', 'qr-text');
      txt.appendChild(h('div', 'qr-title', 'Accedi col telefono'));
      ['Inquadra il codice QR con la fotocamera del telefono',
        'Accedi al tuo account Stremio e conferma',
        'Fatto: Salotto importa da solo i tuoi addon'].forEach(function (t, i) {
        var st = h('div', 'qr-step');
        st.appendChild(h('span', 'qr-num', String(i + 1)));
        st.appendChild(document.createTextNode(t));
        txt.appendChild(st);
      });
      txt.appendChild(h('div', 'qr-alt', 'oppure apri link.stremio.com e scrivi il codice'));
      var code = h('div', 'qr-code', '····');
      txt.appendChild(code);
      var status = h('div', 'qr-status');
      txt.appendChild(status);
      qr.appendChild(txt);
      acc.appendChild(qr);
      this.qrEls = { img: img, code: code, status: status };
      var btns = h('div', 'btn-row');
      btns.appendChild(key(makeButton('Nuovo codice', function () { self.startLink(); }), 'newcode'));
      btns.appendChild(key(makeButton(this.showEmail ? 'Nascondi email e password' : 'Usa email e password', function () {
        self.showEmail = !self.showEmail; self.render('emailtoggle');
      }), 'emailtoggle'));
      acc.appendChild(btns);
      if (this.showEmail) {
        var email = key(h('input', 'input focusable'), 'email'); email.type = 'email'; email.placeholder = 'Email Stremio';
        var pass = key(h('input', 'input focusable'), 'pass'); pass.type = 'password'; pass.placeholder = 'Password';
        acc.appendChild(email); acc.appendChild(pass);
        var login = key(makeButton('Accedi e importa gli addon', function () {
          toast('Accesso in corso…');
          Account.login(email.value.trim(), pass.value).then(function () { return Account.syncAddons(); })
            .then(function (n) { toast(n + ' addon importati'); self.stopLink(); self.render('sync'); },
              function (e) { Log.error('login', e.message); toast('Errore: ' + e.message, 5000); });
        }, 'primary'), 'login');
        pass._onSubmit = login._onEnter;
        acc.appendChild(login);
      }
      if (this.link && this.poll && Date.now() - this.linkAt < 5 * 60 * 1000) this.paintLink();
      else this.startLink();
    } else {
      this.stopLink();
      acc.appendChild(key(makeButton('Sincronizza addon', function () {
        toast('Sincronizzo…');
        Account.syncAddons().then(function (n) { toast(n + ' addon sincronizzati'); self.render('sync'); },
          function (e) { toast('Errore: ' + e.message, 5000); });
      }, 'primary'), 'sync'));
      acc.appendChild(key(makeButton('Esci dall\'account', function () { Account.logout(); self.link = null; self.render('newcode'); }), 'logout'));
    }

    /* Refract */
    this.renderRefract(key);

    /* Addon */
    var ad = this.section('Addon installati', Addons.list.length + ' addon. Cinemeta è sempre attivo: fornisce schede, stagioni ed episodi.');
    Addons.list.forEach(function (a, i) {
      var row = h('div', 'addon-row');
      var logo = h('div', 'addon-logo');
      if (a.manifest.logo) logo.appendChild(Lazy.img(a.manifest.logo));
      else logo.textContent = (a.manifest.name || '?').charAt(0).toUpperCase();
      row.appendChild(logo);
      var info = h('div', 'addon-info');
      info.appendChild(h('div', 'addon-name', a.manifest.name + '  ·  v' + (a.manifest.version || '?')));
      var res = (a.manifest.resources || []).map(function (r) {
        var n = typeof r === 'string' ? r : r.name;
        return { catalog: 'cataloghi', meta: 'schede', stream: 'sorgenti', subtitles: 'sottotitoli', addon_catalog: 'addon' }[n] || n;
      });
      info.appendChild(h('div', 'addon-meta', res.join(' · ') + '   —   ' + (a.manifest.types || []).map(typeLabel).join(', ')));
      row.appendChild(info);
      if (a.fixed) row.appendChild(pill('Sempre attivo', 'accent'));
      else row.appendChild(key(makeButton('Rimuovi', function () {
        Addons.remove(i); toast('Rimosso ' + a.manifest.name); self.render('rm' + Math.max(0, i - 1));
      }, 'small'), 'rm' + i));
      ad.appendChild(row);
    });
    var url = key(h('input', 'input focusable'), 'url'); url.type = 'url';
    url.placeholder = 'URL addon (…/manifest.json) — OK per scrivere';
    var addBtn = key(makeButton('Aggiungi addon', function () {
      if (!url.value.trim()) { Nav.focus(url); return; }
      toast('Scarico il manifest…');
      Addons.add(url.value).then(function (m) { toast('Aggiunto ' + m.name); self.render('url'); },
        function (e) { toast('Errore: ' + e.message, 5000); });
    }), 'add');
    url._onSubmit = addBtn._onEnter;
    ad.appendChild(url);
    var bar = h('div', 'btn-row');
    bar.appendChild(addBtn);
    bar.appendChild(key(makeButton('Ripristina predefiniti', function () {
      Addons.resetDefaults().then(function () { toast('Addon predefiniti ripristinati'); self.render('reset'); });
    }), 'reset'));
    ad.appendChild(bar);

    /* TV in diretta */
    var tv = this.section('TV in diretta', 'Una playlist M3U di canali e, se vuoi, la guida dei programmi in formato XMLTV (anche .gz). ' +
      'Usa solo liste di canali gratuiti e trasmessi legalmente.');
    var pl = key(h('input', 'input focusable'), 'tvpl'); pl.type = 'url';
    pl.placeholder = 'URL playlist M3U — OK per scrivere';
    pl.value = LiveTV.playlistUrl();
    var eg = key(h('input', 'input focusable'), 'tvepg'); eg.type = 'url';
    eg.placeholder = 'URL guida XMLTV (vuoto = senza guida)';
    eg.value = LiveTV.epgUrl();
    tv.appendChild(h('div', 'set-label', 'Playlist dei canali'));
    tv.appendChild(pl);
    tv.appendChild(h('div', 'set-label', 'Guida dei programmi'));
    tv.appendChild(eg);
    var tvSave = key(makeButton('Salva e ricarica i canali', function () {
      if (!/^https?:\/\//i.test(pl.value.trim())) { toast('L\'indirizzo della playlist deve iniziare con http:// o https://'); Nav.focus(pl); return; }
      LiveTV.setSources(pl.value.trim(), eg.value.trim());
      toast('Scarico i canali…');
      LiveTV.load(true).then(function (list) {
        toast(list.length + ' canali caricati');
        LiveTV.loadEpg(true);
        if (Screens.top() === self) self.render('tvsave');
      }, function (e) { toast('Errore playlist: ' + e.message, 5000); });
    }, 'primary'), 'tvsave');
    pl._onSubmit = function () { Nav.focus(eg); };
    eg._onSubmit = tvSave._onEnter;
    var tvBar = h('div', 'btn-row');
    tvBar.appendChild(tvSave);
    tvBar.appendChild(key(makeButton('Aggiorna la guida ora', function () {
      if (!LiveTV.epgUrl()) { toast('Nessuna guida configurata'); return; }
      LiveTV.load().then(function () { LiveTV.loadEpg(true); toast('Aggiorno la guida in sottofondo…'); },
        function (e) { toast('Errore playlist: ' + e.message, 5000); });
    }), 'tvepgnow'));
    tvBar.appendChild(key(makeButton('Fonti predefinite', function () {
      LiveTV.setSources(TV_DEFAULTS.playlist, undefined);
      toast('Fonti predefinite ripristinate');
      self.render('tvreset');
    }), 'tvreset'));
    tv.appendChild(tvBar);
    var epgInfo = 'Guida: ';
    if (!LiveTV.epgUrl()) epgInfo += 'non configurata.';
    else if (LiveTV.epgState === 'loading') epgInfo += 'in aggiornamento…';
    else if (LiveTV.epgState === 'error') epgInfo += 'errore (' + LiveTV.epgError + ').';
    else if (LiveTV.epgAt) {
      var nch = 0;
      for (var gk in LiveTV.epg) if (LiveTV.epg[gk].length) nch++;
      epgInfo += 'programmi per ' + nch + ' canali, aggiornata alle ' + clockText(new Date(LiveTV.epgAt)) + '.';
    } else epgInfo += 'si scarica quando apri la sezione TV.';
    tv.appendChild(h('div', 'set-note', (LiveTV.loaded ? LiveTV.channels.length + ' canali. ' : '') + epgInfo +
      ' Nella sezione TV: numeri per cambiare canale, tasto rosso per i preferiti.'));
    /* Server di streaming (torrent) */
    var srvBase = StreamServer.base();
    var sv = this.section('Server di streaming',
      'Per le sorgenti torrent serve il server di streaming di Stremio acceso su un PC della stessa rete ' +
      '(basta aprire Stremio sul PC). Il PC scarica il torrent e il TV lo riproduce come un video normale.');
    var srvStatus = h('div', 'set-note srv-status', srvBase ? 'Verifico ' + srvBase + '…' : 'Nessun server impostato: le sorgenti torrent restano in grigio.');
    sv.appendChild(srvStatus);
    var srvIn = key(h('input', 'input focusable'), 'srvurl'); srvIn.type = 'url';
    srvIn.placeholder = 'Indirizzo IP del PC, es. 192.168.1.11 — OK per scrivere';
    srvIn.value = srvBase ? srvBase.replace(/^http:\/\//, '').replace(':' + StreamServer.PORT, '') : '';
    var srvSave = key(makeButton('Salva e verifica', function () {
      var b = StreamServer.normalize(srvIn.value);
      if (!b) { Nav.focus(srvIn); return; }
      srvStatus.textContent = 'Verifico ' + b + '…';
      StreamServer.check(b).then(function () {
        StreamServer.setBase(b); toast('Server di streaming collegato'); self.render('srvsave');
      }, function (e) {
        srvStatus.textContent = '✗  ' + b + ' non risponde (' + e.message + '). Stremio è aperto sul PC? Indirizzo giusto?';
      });
    }, 'primary'), 'srvsave');
    srvIn._onSubmit = srvSave._onEnter;
    sv.appendChild(srvIn);
    var srvBar = h('div', 'btn-row');
    srvBar.appendChild(srvSave);
    srvBar.appendChild(key(makeButton('Cerca nella rete', function () {
      if (self.scanning) return;
      self.scanning = true;
      srvStatus.textContent = 'Cerco un server di streaming nella rete di casa…';
      StreamServer.detect(function (n, tot) {
        srvStatus.textContent = 'Cerco un server di streaming nella rete di casa…  ' + n + ' / ' + tot;
      }).then(function (b) {
        self.scanning = false;
        if (!b) { srvStatus.textContent = '✗  Nessun server trovato. Apri Stremio sul PC e riprova, oppure scrivi il suo indirizzo IP.'; return; }
        StreamServer.setBase(b); toast('Trovato: ' + b);
        if (Screens.top() === self) self.render('srvscan');
      }, function (e) {
        self.scanning = false;
        srvStatus.textContent = '✗  Ricerca non riuscita (' + e.message + '). Scrivi l\'indirizzo IP del PC.';
      });
    }), 'srvscan'));
    if (srvBase) srvBar.appendChild(key(makeButton('Rimuovi', function () {
      StreamServer.setBase(''); toast('Server di streaming rimosso'); self.render('srvscan');
    }), 'srvdel'));
    sv.appendChild(srvBar);
    var hls = StreamServer.mode() === 'hls';
    sv.appendChild(key(makeButton('Riproduzione torrent:  ' + (hls ? 'Compatibile (converte sul PC, sperimentale)' : 'Diretta'), function () {
      StreamServer.setMode(hls ? 'direct' : 'hls'); self.render('srvmode');
    }), 'srvmode'));
    sv.appendChild(h('div', 'set-note', '"Diretta" manda al TV il file originale (consigliata). "Compatibile" lo fa convertire dal PC: ' +
      'usala se un video non parte o resta muto (per esempio audio DTS). Richiede un PC più potente.'));
    if (srvBase) StreamServer.check(srvBase).then(function (n) {
      StreamServer.report(true, srvBase);
      srvStatus.textContent = '✓  Collegato a ' + srvBase + (n ? '  ·  ' + n + (n === 1 ? ' torrent attivo' : ' torrent attivi') : '');
    }, function () {
      StreamServer.report(false, srvBase);
      srvStatus.textContent = '✗  ' + srvBase + ' non risponde. Apri Stremio sul PC (o controlla che sia acceso).';
    });

    /* App di streaming in abbonamento */
    var sw = this.section('Servizi in abbonamento',
      'Scegli i servizi che paghi: se un film o una serie è lì, nella scheda compare per primo "Guarda su …" ' +
      'e Salotto apre l\'app del TV al posto delle sorgenti degli addon.');
    var tkey = Services.key();
    var swStatus = h('div', 'set-note srv-status', tkey || Services.saKey() ? 'Verifico la chiave…' :
      'Serve una chiave API di TMDB (gratuita): crea un account su themoviedb.org, poi Impostazioni → API.');
    sw.appendChild(swStatus);
    var keyIn = key(h('input', 'input focusable'), 'tmdbkey'); keyIn.type = 'text';
    keyIn.placeholder = 'Chiave API TMDB (v3) o token di lettura — OK per scrivere';
    keyIn.value = tkey;
    var keySave = key(makeButton('Salva chiave', function () {
      var old = Services.key();
      Services.setKey(keyIn.value);
      if (!Services.key()) { toast('Chiave TMDB rimossa'); self.render('tmdbkey'); return; }
      swStatus.textContent = 'Verifico la chiave TMDB…';
      Services.check().then(function () { toast('Chiave TMDB salvata'); self.render('tmdbsave'); }, function (e) {
        Services.setKey(old);
        swStatus.textContent = '✗  Chiave non valida (' + e.message + ').';
      });
    }, 'primary'), 'tmdbsave');
    keyIn._onSubmit = keySave._onEnter;
    sw.appendChild(keyIn);
    sw.appendChild(keySave);
    sw.appendChild(h('div', 'set-note', 'Per aprire direttamente il film nell\'app serve anche una chiave di Streaming Availability ' +
      '(piano gratuito su rapidapi.com o movieofthenight.com). Con questa chiave TMDB non serve.'));
    var saIn = key(h('input', 'input focusable'), 'sakey'); saIn.type = 'text';
    saIn.placeholder = 'Chiave Streaming Availability (RapidAPI o motn-key-…) — OK per scrivere';
    saIn.value = Services.saKey();
    var saSave = key(makeButton('Salva chiave', function () {
      var k = saIn.value.trim();
      if (!k) { Services.setSaKey(''); toast('Chiave Streaming Availability rimossa'); self.render('sakey'); return; }
      swStatus.textContent = 'Verifico la chiave Streaming Availability…';
      Services.checkSa(k).then(function () { Services.setSaKey(k); toast('Chiave Streaming Availability salvata'); self.render('sasave'); },
        function (e) { swStatus.textContent = '✗  Chiave Streaming Availability non valida (' + e.message + ').'; });
    }, 'primary'), 'sasave');
    saIn._onSubmit = saSave._onEnter;
    sw.appendChild(saIn);
    sw.appendChild(saSave);
    var deep = Services.deepLink();
    sw.appendChild(key(makeButton('Apri direttamente il titolo:  ' + (deep ? 'Sì (sperimentale)' : 'No, solo l\'app'), function () {
      Store.set('deepLink', !deep); self.render('deeplink');
    }), 'deeplink'));
    var grid = h('div', 'btn-row svc-row');
    Services.LIST.forEach(function (sv) {
      var on = Services.isMine(sv.key);
      var b = key(makeButton((on ? '✓  ' : '') + sv.label, function () {
        Services.toggle(sv.key); self.render('svc:' + sv.key);
      }, 'small' + (on ? ' selected' : '')), 'svc:' + sv.key);
      grid.appendChild(b);
      Services.appFor(sv).then(function (id) { if (!id) b.classList.add('missing'); });
    });
    sw.appendChild(grid);
    sw.appendChild(h('div', 'set-note', 'In grigio i servizi di cui non trovo l\'app sul TV. ' +
      'Dati sulla disponibilità in Italia: Streaming Availability, oppure JustWatch tramite TMDB. Questo prodotto usa l\'API di TMDB ma non è approvato né certificato da TMDB.'));
    var nSel = Services.mine().length + ' servizi scelti';
    if (Services.saKey()) swStatus.textContent = '✓  Uso Streaming Availability (con apertura del titolo)  ·  ' + nSel;
    else if (tkey) Services.check().then(function () {
      swStatus.textContent = '✓  Chiave TMDB valida (apre solo l\'app)  ·  ' + nSel;
    }, function (e) { swStatus.textContent = '✗  La chiave TMDB non funziona (' + e.message + ').'; });

    /* Preferenze */
    var pr = this.section('Preferenze');
    var order = ['ita', 'eng', 'spa', 'fre', 'off'];
    var names = { ita: 'Italiano', eng: 'Inglese', spa: 'Spagnolo', fre: 'Francese', off: 'Nessuna' };
    var lang = Store.get('lang', 'ita');
    pr.appendChild(key(makeButton('Lingua preferita:  ' + names[lang], function () {
      Store.set('lang', order[(order.indexOf(lang) + 1) % order.length]); self.render('lang');
    }), 'lang'));
    pr.appendChild(h('div', 'set-note', 'Se il video ha l\'audio in questa lingua la sceglie da solo, altrimenti attiva i sottotitoli in questa lingua.'));
    var lite = Store.get('lite', false);
    pr.appendChild(key(makeButton('Effetti grafici:  ' + (lite ? 'Leggeri' : 'Completi'), function () {
      Store.set('lite', !lite); applyLite(); self.render('lite');
    }), 'lite'));
    pr.appendChild(h('div', 'set-note', 'Scegli "Leggeri" se le animazioni ti sembrano lente.'));
    var autoNext = Store.get('autoNext', true);
    pr.appendChild(key(makeButton('Episodio successivo automatico:  ' + (autoNext ? 'Sì' : 'No'), function () {
      Store.set('autoNext', !autoNext); self.render('autonext');
    }), 'autonext'));
    pr.appendChild(key(makeButton('Mostra / nascondi log tecnico', function () { toggleLog(); }), 'log'));
    pr.appendChild(h('div', 'set-note version', 'Salotto ' + APP_VERSION + '  ·  nessuna pubblicità, nessun tracciamento'));

    if (focusKey) {
      var f = body.querySelector('[data-k="' + focusKey + '"]');
      if (f) { Nav.focus(f); return; }
      Nav.first();
    }
  }
});

Screens.map.settings.renderRefract = function (key) {
  var self = this;
  this.rfEls = null;
  if (Refract.connected()) {
    this.stopRefract();
    var on = this.section('Refract', 'Collegato. A fine visione gli episodi delle serie vengono segnati come visti (i film no: restano su Letterboxd). In Home trovi Up Next e Watchlist.');
    var b = h('div', 'btn-row');
    b.appendChild(key(makeButton('Aggiorna Up Next e Watchlist', function () {
      Refract.cache = {}; Screens.map.home.version = -1; toast('Aggiorno da Refract…');
    }, 'primary'), 'rf-sync'));
    b.appendChild(key(makeButton('Scollega Refract', function () {
      Refract.logout(); Screens.map.home.version = -1; self.render('rf-new');
    }), 'rf-logout'));
    on.appendChild(b);
    return;
  }
  var sec = this.section('Refract', 'Collega il tuo profilo Refract: gli episodi delle serie che guardi qui vengono segnati come visti (i film no) e in Home compaiono Up Next e Watchlist.');
  if (!Refract.clientId()) {
    sec.appendChild(h('div', 'set-note', 'Scrivi il client_id dell\'app registrata in Refract (Impostazioni → Chiavi personali → Sviluppatore).'));
    var cid = key(h('input', 'input focusable'), 'rf-cid'); cid.type = 'text'; cid.placeholder = 'client_id Refract — OK per scrivere';
    var save = key(makeButton('Salva', function () {
      if (!cid.value.trim()) { Nav.focus(cid); return; }
      Refract.setClientId(cid.value); self.render('rf-new');
    }), 'rf-save');
    cid._onSubmit = save._onEnter;
    sec.appendChild(cid); sec.appendChild(save);
    return;
  }
  var box = h('div', 'qr-box rf-box');
  var txt = h('div', 'qr-text');
  txt.appendChild(h('div', 'qr-title', 'Collega Refract col telefono'));
  ['Apri getrefract.app/device sul telefono',
    'Scrivi il codice qui sotto e conferma',
    'Fatto: Salotto segna da solo gli episodi che guardi'].forEach(function (t, i) {
    var st = h('div', 'qr-step');
    st.appendChild(h('span', 'qr-num', String(i + 1)));
    st.appendChild(document.createTextNode(t));
    txt.appendChild(st);
  });
  var code = h('div', 'qr-code', '····');
  txt.appendChild(code);
  var status = h('div', 'qr-status');
  txt.appendChild(status);
  box.appendChild(txt);
  sec.appendChild(box);
  this.rfEls = { code: code, status: status };
  var row = h('div', 'btn-row');
  row.appendChild(key(makeButton('Nuovo codice', function () { self.startRefract(); }), 'rf-new'));
  sec.appendChild(row);
  if (this.rf && this.rfToken) { code.textContent = this.rf.user_code; this.rfStatus('<span class="dots"><i></i><i></i><i></i></span> In attesa di conferma dal telefono', true); }
  else this.startRefract();
};

function applyLite() { document.body.classList.toggle('lite', !!Store.get('lite', false)); }
