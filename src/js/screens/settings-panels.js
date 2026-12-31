/* Salotto — le categorie delle impostazioni.
 *
 * Ogni voce: { id, group, title, desc, icon, color, summary() → [stato, testo], render(body), stop() }.
 * stato: ok | off | wait | none (colore del pallino nella colonna). render riempie il pannello;
 * stop ferma timer e richieste quando il pannello si chiude o si ridisegna.
 * Per una categoria nuova basta aggiungere una voce qui. */
'use strict';

var WAIT_PHONE = DOTS + 'In attesa di conferma dal telefono';
var LINK_TTL = 5 * 60 * 1000;

function setRefresh(id, key) { Screens.map.settings.refresh(id, key); }
function homeStale() { Screens.map.home.version = -1; }   // la Home si ricarica alla prossima apertura

/* di chi è un account: serve solo se sul TV c'è più di una persona */
function ownerRow(body, o) {
  var l = People.list();
  if (l.length < 2) return;
  body.appendChild(SetKit.select({
    key: 'owner', title: o.title, sub: o.sub, value: People.get(o.value) ? o.value : '',
    options: (People.get(o.value) ? [] : [{ v: '', label: 'Scegli' }]).concat(l.map(function (p) { return { v: p.id, label: People.nameOf(p) }; })),
    onPick: function (id) { o.onPick(id); homeStale(); }
  }));
}

var SetPanels = [
  /* ================= Account Stremio ================= */
  {
    id: 'stremio', group: 'Account', title: 'Account Stremio', icon: 'user', color: '#7b5cff',
    desc: 'Porta su Salotto gli addon e la libreria del tuo account.',
    summary: function () { var u = Account.user(); return u ? ['ok', u.email] : ['none', 'Non collegato']; },
    render: function (body) {
      var self = this, user = Account.user();
      if (user) {
        body.appendChild(SetKit.status('ok', user.email, 'Gestisci gli addon da web.stremio.com, poi qui premi Sincronizza.'));
        ownerRow(body, {
          title: 'Di chi è questo account', sub: 'Quello che guarda su Stremio compare quando è sul divano',
          value: Library.owner(), onPick: function (id) { Library.setOwner(id); }
        });
        if (Library.error) body.appendChild(SetKit.note('Libreria non aggiornata: ' + Library.error));
        body.appendChild(SetKit.row({ key: 'sync', title: 'Sincronizza gli addon', sub: 'Riprende dal tuo account anche la libreria e i punti di visione', onEnter: function () {
          toast('Sincronizzo…');
          var lib = Library.pull().then(null, function (e) { Log.error('libreria', e.message); });
          Account.syncAddons().then(function (n) { return lib.then(function () { toast(n + ' addon sincronizzati'); setRefresh('stremio'); }); }).then(null,
            function (e) { toast('Errore: ' + e.message, 5000); });
        } }));
        body.appendChild(SetKit.danger({ key: 'logout', title: 'Esci dall\'account', sub: 'Gli addon già importati restano, la libreria no', onEnter: function () {
          Account.logout(); homeStale(); self.link = null; setRefresh('stremio');
        } }));
        return;
      }
      var qr = h('div', 'qr-box'), qrImg = h('div', 'qr-img'), img = h('img'), txt = h('div', 'qr-text');
      img.style.visibility = 'hidden';
      img.onload = function () { img.style.visibility = 'visible'; };
      qrImg.appendChild(img);
      qrImg.appendChild(h('div', 'qr-loading', '…'));
      qr.appendChild(qrImg);
      SetKit.steps(txt, 'Accedi col telefono', ['Inquadra il codice QR con la fotocamera', 'Accedi a Stremio e conferma', 'Salotto importa da solo i tuoi addon']);
      txt.appendChild(h('div', 'qr-alt', 'oppure apri link.stremio.com e scrivi il codice'));
      var code = h('div', 'qr-code', '····'), status = h('div', 'qr-status');
      txt.appendChild(code);
      txt.appendChild(status);
      qr.appendChild(txt);
      body.appendChild(qr);
      this.els = { img: img, code: code, status: status };
      body.appendChild(SetKit.row({ key: 'newcode', title: 'Nuovo codice', onEnter: function () { self.link = null; self.start(); } }));
      body.appendChild(SetKit.row({ key: 'emailtoggle', title: this.showEmail ? 'Nascondi email e password' : 'Usa email e password', onEnter: function () {
        self.showEmail = !self.showEmail; setRefresh('stremio');
      } }));
      if (this.showEmail) {
        var email = SetKit.field({ key: 'email', label: 'Email', type: 'email', placeholder: 'Email Stremio' });
        var pass = SetKit.field({ key: 'pass', label: 'Password', type: 'password', placeholder: 'Password', button: 'Accedi', onSave: function (pw) {
          toast('Accesso in corso…');
          Account.login(email.input.value.trim(), pass.input.value).then(function () { return Account.syncAddons(); })
            .then(function (n) { toast(n + ' addon importati'); setRefresh('stremio', 'sync'); },
              function (e) { Log.error('login', e.message); toast('Errore: ' + e.message, 5000); });
        } });
        email.input._onSubmit = function () { Nav.focus(pass.input); };
        body.appendChild(email);
        body.appendChild(pass);
      }
      this.start();
    },
    /* mostra il codice ancora valido, oppure ne chiede uno nuovo, e aspetta la conferma */
    start: function () {
      var self = this, token = {};
      this.stop();
      this.token = token;
      if (this.link && Date.now() - this.linkAt < LINK_TTL) { this.paint(); this.wait(token); return; }
      this.els.status.textContent = 'Creo il codice…';
      this.els.img.style.visibility = 'hidden';
      Account.linkCreate().then(function (r) {
        if (self.token !== token) return;
        self.link = r; self.linkAt = Date.now();
        self.paint();
        self.wait(token);
      }, function (e) {
        if (self.token !== token) return;
        Log.error('link stremio', e.message);
        self.els.status.textContent = 'Non riesco a creare il codice (' + e.message + '). Riprova con "Nuovo codice".';
      });
    },
    paint: function () {
      var r = this.link;
      this.els.img.src = /^(https?|data):/.test(r.qrcode || '') ? r.qrcode : 'https://link.stremio.com/qr?data=' + encodeURIComponent(r.link);
      this.els.code.textContent = r.code;
      this.els.status.innerHTML = WAIT_PHONE;
    },
    wait: function (token) {
      var self = this;
      this.poll = setInterval(function () {
        if (Date.now() - self.linkAt > LINK_TTL) { self.start(); return; }   // codice scaduto: ne creo uno nuovo
        Account.linkRead(self.link.code).then(function (authKey) {
          if (!authKey || self.token !== token) return;
          self.stop();
          self.link = null;
          self.els.status.textContent = 'Collegato! Importo gli addon…';
          Account.useAuthKey(authKey).then(function () { return Account.syncAddons(); }).then(function (n) {
            toast('Accesso riuscito · ' + n + ' addon importati');
            setRefresh('stremio', 'sync');
          }, function (e) {
            toast('Collegato, ma la sincronizzazione non è riuscita: ' + e.message, 5000);
            setRefresh('stremio', 'sync');
          });
        }, function () {});
      }, 3000);
    },
    stop: function () { clearInterval(this.poll); this.poll = null; this.token = null; }
  },

  /* ================= Refract (solo serie) ================= */
  {
    id: 'refract', group: 'Account', title: 'Refract', icon: 'check', color: '#12b886',
    desc: 'Segna da solo gli episodi delle serie che guardi. I film no: restano su Letterboxd.',
    summary: function () {
      if (!Refract.connected()) return ['none', 'Non collegato'];
      return People.get(Refract.person()) ? ['ok', 'Collegato'] : ['wait', 'Scegli di chi è'];
    },
    render: function (body) {
      var self = this;
      if (Refract.connected()) {
        body.appendChild(SetKit.status('ok', 'Collegato', 'Up Next e Watchlist sono in Home.'));
        ownerRow(body, {
          title: 'Di chi è questo Refract', sub: 'Gli episodi si segnano solo quando è sul divano',
          value: Refract.person(), onPick: function (id) { Refract.setPerson(id); }
        });
        var left = Object.keys(Refract.queue()).length, err = Store.get('refract.error', '');
        if (left || err) body.appendChild(SetKit.row({
          key: 'rf-queue', title: left ? 'Spunte da mandare: ' + left : 'L\'ultima spunta non è arrivata',
          sub: (err ? err + ' · ' : '') + (left ? 'OK per riprovare' : 'Rimettila dalla scheda della serie'),
          onEnter: function () { toast('Riprovo…'); Refract.flush(); }
        }));
        body.appendChild(SetKit.row({ key: 'rf-sync', title: 'Aggiorna Up Next e Watchlist', sub: 'Le ricarica quando torni alla Home', onEnter: function () {
          Refract.cache = {}; Refract.pulled = 0; homeStale(); toast('Torna alla Home: le righe di Refract si aggiornano');
        } }));
        body.appendChild(SetKit.danger({ key: 'rf-logout', title: 'Scollega Refract', onEnter: function () {
          Refract.logout(); homeStale(); setRefresh('refract');
        } }));
        return;
      }
      if (!Refract.clientId()) {
        body.appendChild(SetKit.field({ key: 'rf-cid', label: 'client_id dell\'app registrata in Refract', placeholder: 'client_id — OK per scrivere', button: 'Salva', onSave: function (v, input) {
          if (!v) { Nav.focus(input); return; }
          Refract.setClientId(v); setRefresh('refract', 'rf-new');
        } }));
        return;
      }
      var box = h('div', 'qr-box'), txt = h('div', 'qr-text');
      SetKit.steps(txt, 'Collega Refract col telefono', ['Apri getrefract.app/device sul telefono', 'Scrivi questo codice e conferma']);
      var code = h('div', 'qr-code big', '····'), status = h('div', 'qr-status');
      txt.appendChild(code);
      txt.appendChild(status);
      box.appendChild(txt);
      body.appendChild(box);
      this.els = { code: code, status: status };
      body.appendChild(SetKit.row({ key: 'rf-new', title: 'Nuovo codice', onEnter: function () { self.dev = null; self.start(); } }));
      this.start();
    },
    start: function () {
      var self = this, token = {};
      this.stop();
      this.token = token;
      if (this.dev && Date.now() < this.devUntil) { this.wait(token); return; }
      this.els.code.textContent = '····';
      this.els.status.textContent = 'Chiedo un codice a Refract…';
      Refract.deviceStart().then(function (d) {
        if (self.token !== token) return;
        self.dev = d;
        self.devUntil = Date.now() + (d.expires_in || 600) * 1000;
        self.devWait = Math.max(5, d.interval || 5) * 1000;
        self.wait(token);
      }, function (e) {
        if (self.token !== token) return;
        Log.error('refract codice', e.message);
        self.els.status.textContent = 'Non riesco a ottenere il codice (' + e.message + ').';
      });
    },
    wait: function (token) {
      var self = this;
      this.els.code.textContent = this.dev.user_code;
      this.els.status.innerHTML = WAIT_PHONE;
      function tick() {
        if (self.token !== token) return;
        if (Date.now() > self.devUntil) { self.dev = null; self.els.status.textContent = 'Codice scaduto. Premi "Nuovo codice".'; return; }
        Refract.devicePoll(self.dev.device_code).then(function (st) {
          if (st === 'ok') {   // anche se nel frattempo hai cambiato categoria
            self.dev = null;
            toast(Refract.person() ? 'Refract collegato' : 'Refract collegato: scegli di chi è', 5000);
            homeStale();
            setRefresh('refract', Refract.person() ? 'rf-sync' : 'owner');
            return;
          }
          if (self.token !== token) return;
          if (st === 'slow_down') self.devWait += 5000;
          self.timer = setTimeout(tick, self.devWait);
        }, function (e) {
          if (self.token !== token) return;
          self.dev = null;
          Log.error('refract login', e.message);
          self.els.status.textContent = 'Accesso non riuscito (' + e.message + '). Premi "Nuovo codice".';
        });
      }
      this.timer = setTimeout(tick, this.devWait);
    },
    stop: function () { clearTimeout(this.timer); this.timer = null; this.token = null; }
  },

  /* ================= Addon ================= */
  {
    id: 'addons', group: 'Contenuti', title: 'Addon', icon: 'addon', color: '#e8590c',
    desc: 'Forniscono cataloghi, sorgenti e sottotitoli.',
    summary: function () { var n = Addons.list.length; return ['ok', n + (n === 1 ? ' installato' : ' installati')]; },
    render: function (body) {
      body.appendChild(SetKit.field({ key: 'url', label: 'Aggiungi un addon', type: 'url', placeholder: 'https://…/manifest.json', button: 'Aggiungi', onSave: function (v, input) {
        if (!v) { Nav.focus(input); return; }
        toast('Scarico il manifest…');
        Addons.add(v).then(function (m) { toast('Aggiunto ' + m.name); setRefresh('addons', 'url'); },
          function (e) { toast('Errore: ' + e.message, 5000); });
      } }));
      body.appendChild(h('div', 'set-label', 'Installati'));
      Addons.list.forEach(function (a, i) {
        var m = a.manifest, row = h('div', 'addon-row'), logo = h('div', 'addon-logo'), info = h('div', 'addon-info');
        if (m.logo) logo.appendChild(Lazy.img(m.logo));
        else logo.textContent = (m.name || '?').charAt(0).toUpperCase();
        row.appendChild(logo);
        info.appendChild(h('div', 'addon-name', m.name));
        var res = (m.resources || []).map(function (r) {
          var n = typeof r === 'string' ? r : r.name;
          return { catalog: 'cataloghi', meta: 'schede', stream: 'sorgenti', subtitles: 'sottotitoli', addon_catalog: 'addon' }[n] || n;
        });
        info.appendChild(h('div', 'addon-meta', res.join(' · ') + '   —   ' + (m.types || []).map(typeLabel).join(', ') + '   —   v' + (m.version || '?')));
        row.appendChild(info);
        if (a.fixed) row.appendChild(pill('Sempre attivo', 'ghost'));
        else {
          var armed = false, del = SetKit.key(makeButton('Rimuovi', function () {
            if (!armed) {
              armed = true;
              del.querySelector('.btn-label').textContent = 'Confermi?';
              setTimeout(function () { armed = false; del.querySelector('.btn-label').textContent = 'Rimuovi'; }, 3000);
              return;
            }
            Addons.remove(i); toast('Rimosso ' + m.name);
            // il fuoco va sull'addon che prende il suo posto, o su quello prima
            var next = [i, i - 1].filter(function (n) { return Addons.list[n] && !Addons.list[n].fixed; })[0];
            setRefresh('addons', next === undefined ? 'reset' : 'rm' + next);
          }, 'small'), 'rm' + i);
          row.appendChild(del);
        }
        body.appendChild(row);
      });
      body.appendChild(SetKit.danger({ key: 'reset', title: 'Ripristina gli addon predefiniti', sub: 'Toglie quelli che hai aggiunto', onEnter: function () {
        Addons.resetDefaults().then(function () { toast('Addon predefiniti ripristinati'); setRefresh('addons', 'reset'); });
      } }));
    }
  },

  /* ================= Server di streaming (torrent) ================= */
  {
    id: 'server', group: 'Contenuti', title: 'Server di streaming', icon: 'server', color: '#1c7ed6',
    desc: 'Per i torrent: il PC di casa, con Stremio aperto, scarica il video e lo passa al TV.',
    summary: function () {
      return { online: ['ok', 'PC acceso'], offline: ['off', 'PC spento'], none: ['none', 'Non impostato'] }[StreamServer.base() ? StreamServer.state : 'none'] || ['wait', 'Verifico…'];
    },
    render: function (body) {
      var self = this, base = StreamServer.base(), short = base.replace(/^http:\/\//, '').replace(':' + StreamServer.PORT, '');
      var st = this.st = SetKit.status(base ? 'wait' : 'none', base ? 'Verifico il PC…' : 'Nessun PC collegato',
        base ? short : 'Apri Stremio sul PC, poi premi "Cerca nella rete".');
      body.appendChild(st);
      function done(b, msg, k) { StreamServer.setBase(b); toast(msg); setRefresh('server', k); }
      body.appendChild(SetKit.row({ key: 'srvscan', title: 'Cerca nella rete', sub: 'Trova da solo il PC con Stremio aperto', onEnter: function () {
        if (self.scanning) return;
        self.scanning = true;
        self.st.set('wait', 'Cerco il PC nella rete di casa…', '');
        StreamServer.detect(function (n, tot) { self.st.set('wait', 'Cerco il PC nella rete di casa…', n + ' indirizzi su ' + tot); }).then(function (b) {
          self.scanning = false;
          if (b) done(b, 'Trovato: ' + b, 'srvscan');
          else self.st.set('off', 'Nessun PC trovato', 'Apri Stremio sul PC e riprova, oppure scrivi il suo indirizzo IP.');
        }, function (e) {
          self.scanning = false;
          self.st.set('off', 'Ricerca non riuscita', e.message + '. Scrivi l\'indirizzo IP del PC.');
        });
      } }));
      body.appendChild(SetKit.field({ key: 'srvurl', label: 'Indirizzo IP del PC', type: 'url', value: short, placeholder: 'es. 192.168.1.11', button: 'Salva', onSave: function (v, input) {
        var b = StreamServer.normalize(v);
        if (!b) { Nav.focus(input); return; }
        self.st.set('wait', 'Verifico il PC…', b);
        StreamServer.check(b).then(function () { done(b, 'Server di streaming collegato'); },
          function (e) { self.st.set('off', 'Il PC non risponde', b + ' (' + e.message + '). Stremio è aperto? L\'indirizzo è giusto?'); });
      } }));
      var SUB = {
        direct: 'Diretta: il TV riceve il file originale. Consigliata.',
        hls: 'Compatibile: converte il PC. Utile se un video non parte o resta muto (es. audio DTS).'
      };
      var mode = SetKit.select({
        key: 'srvmode', title: 'Riproduzione dei torrent', sub: SUB[StreamServer.mode()], value: StreamServer.mode(),
        options: [{ v: 'direct', label: 'Diretta' }, { v: 'hls', label: 'Compatibile (sperimentale)' }],
        onPick: function (v) { StreamServer.setMode(v); mode.setSub(SUB[v]); }
      });
      body.appendChild(mode);
      if (!base) return;
      body.appendChild(SetKit.danger({ key: 'srvdel', title: 'Scollega il PC', sub: 'Le sorgenti torrent torneranno in grigio', onEnter: function () {
        StreamServer.setBase(''); toast('Server di streaming rimosso'); setRefresh('server', 'srvscan');
      } }));
      StreamServer.check(base).then(function (n) {
        StreamServer.report(true, base);
        if (!self.scanning) st.set('ok', 'PC acceso', short + (n ? '  ·  ' + n + (n === 1 ? ' torrent attivo' : ' torrent attivi') : ''));
      }, function () {
        StreamServer.report(false, base);
        if (!self.scanning) st.set('off', 'PC spento', short + ' non risponde. Accendilo e apri Stremio.');
      });
    }
  },

  /* ================= Servizi in abbonamento ================= */
  {
    id: 'services', group: 'Contenuti', title: 'Abbonamenti', icon: 'services', color: '#e03131',
    desc: 'Scegli cosa paghi: nelle schede compare "Guarda su …" e si apre l\'app del TV.',
    summary: function () {
      var n = Services.mine().length;
      if (!Services.key() && !Services.saKey()) return ['none', n ? 'Manca la chiave' : 'Non impostato'];
      return n ? ['ok', n + (n === 1 ? ' servizio' : ' servizi')] : ['none', 'Nessun servizio scelto'];
    },
    render: function (body) {
      var tkey = Services.key(), sakey = Services.saKey(), st;
      if (sakey) st = SetKit.status('ok', 'Pronto', 'Uso Streaming Availability: può aprire direttamente il titolo.');
      else if (tkey) st = SetKit.status('wait', 'Verifico la chiave TMDB…', '');
      else st = SetKit.status('none', 'Serve una chiave gratuita', 'TMDB: crea un account su themoviedb.org, poi Impostazioni → API.');
      body.appendChild(st);
      var grid = h('div', 'svc-grid');
      Services.LIST.forEach(function (s) {
        var b = SetKit.key(h('div', 'svc focusable' + (Services.isMine(s.key) ? ' on' : '')), 'svc-' + s.key);
        b.appendChild(h('span', 'svc-name', s.label));
        b.appendChild(h('span', 'svc-check', '✓'));
        b._onEnter = function () {
          Services.toggle(s.key);
          b.classList.toggle('on', Services.isMine(s.key));
          Screens.map.settings.refreshSide();
        };
        grid.appendChild(b);
        Services.appFor(s).then(function (id) { if (!id) b.classList.add('missing'); });
      });
      body.appendChild(grid);
      body.appendChild(SetKit.note('In grigio quelli di cui non trovo l\'app sul TV.'));
      body.appendChild(SetKit.toggle({
        key: 'deeplink', title: 'Apri direttamente il titolo', sub: 'Sperimentale: serve la chiave Streaming Availability. Se no, si apre solo l\'app.',
        on: Services.deepLink(), onChange: function (on) { Store.set('deepLink', on); }
      }));
      body.appendChild(SetKit.field({ key: 'tmdbkey', label: 'Chiave TMDB', value: tkey, placeholder: 'Chiave API (v3) o token di lettura', button: 'Salva', onSave: function (v) {
        if (!v) { Services.setKey(''); toast('Chiave TMDB rimossa'); setRefresh('services'); return; }
        st.set('wait', 'Verifico la chiave TMDB…', '');
        Services.setKey(v);
        Services.check().then(function () { toast('Chiave TMDB salvata'); setRefresh('services'); }, function (e) {
          Services.setKey(tkey);
          st.set('off', 'Chiave TMDB non valida', e.message);
        });
      } }));
      body.appendChild(SetKit.field({ key: 'sakey', label: 'Chiave Streaming Availability (facoltativa)', value: sakey, placeholder: 'RapidAPI o motn-key-…', button: 'Salva', onSave: function (v) {
        if (!v) { Services.setSaKey(''); toast('Chiave Streaming Availability rimossa'); setRefresh('services'); return; }
        st.set('wait', 'Verifico la chiave Streaming Availability…', '');
        Services.checkSa(v).then(function () { Services.setSaKey(v); toast('Chiave Streaming Availability salvata'); setRefresh('services'); },
          function (e) { st.set('off', 'Chiave Streaming Availability non valida', e.message); });
      } }));
      body.appendChild(SetKit.note('Disponibilità in Italia: Streaming Availability, oppure JustWatch tramite TMDB. Questo prodotto usa l\'API di TMDB ma non è approvato né certificato da TMDB.'));
      if (tkey && !sakey) Services.check().then(function () { st.set('ok', 'Pronto', 'Chiave TMDB valida: si apre l\'app del servizio.'); },
        function (e) { st.set('off', 'La chiave TMDB non funziona', e.message); });
    }
  },

  /* ================= TV in diretta ================= */
  {
    id: 'livetv', group: 'Contenuti', title: 'TV in diretta', icon: 'tv', color: '#d6336c',
    desc: 'I canali della tua playlist M3U, con la guida dei programmi.',
    summary: function () {
      if (!LiveTV.configured()) return ['none', 'Nessuna playlist'];
      if (LiveTV.loaded) return ['ok', LiveTV.channels.length + ' canali'];
      return ['none', 'Playlist da caricare'];
    },
    guide: function () {
      if (!LiveTV.epgUrl()) return 'Senza guida dei programmi';
      if (LiveTV.epgState === 'loading') return 'Guida in aggiornamento…';
      if (LiveTV.epgState === 'error') return 'Errore nella guida (' + LiveTV.epgError + ')';
      if (!LiveTV.epgAt) return 'La guida si scarica quando apri la sezione TV';
      var n = 0;
      for (var k in LiveTV.epg) if (LiveTV.epg[k].length) n++;
      return 'Guida per ' + n + ' canali, aggiornata alle ' + clockText(new Date(LiveTV.epgAt));
    },
    /* salva le fonti e carica i canali */
    apply: function (playlist, epg) {
      if (!/^https?:\/\//i.test(playlist)) { toast('L\'indirizzo della playlist deve iniziare con http:// o https://'); return; }
      LiveTV.setSources(playlist, epg);
      homeStale();
      toast('Scarico i canali…');
      setRefresh('livetv');
      LiveTV.load(true).then(function (list) {
        toast(list.length + ' canali caricati');
        LiveTV.loadEpg(true);
        setRefresh('livetv');
      }, function (e) { toast('Errore playlist: ' + e.message, 5000); setRefresh('livetv'); });
    },
    render: function (body) {
      var self = this, st = SetKit.status('none', '', '');
      function paint() {
        if (!LiveTV.configured()) { st.set('none', 'Nessuna playlist', 'Salotto non include canali: aggiungi la tua lista M3U.'); return; }
        st.set(LiveTV.epgState === 'loading' ? 'wait' : LiveTV.epgState === 'error' ? 'off' : LiveTV.loaded ? 'ok' : 'none',
          LiveTV.loaded ? LiveTV.channels.length + ' canali' : 'Canali non ancora caricati', self.guide());
      }
      paint();
      this.timer = setInterval(paint, 1500);
      body.appendChild(st);

      /* dal telefono: QR → pagina dove incollare gli indirizzi */
      var qr = h('div', 'qr-box'), qrImg = h('div', 'qr-img'), txt = h('div', 'qr-text');
      qr.appendChild(qrImg);
      SetKit.steps(txt, 'Inviala dal telefono', ['Inquadra il codice QR con la fotocamera', 'Incolla l\'indirizzo della playlist (e, se vuoi, della guida)', 'Premi invio: Salotto la carica da solo']);
      var status = h('div', 'qr-status');
      qr.appendChild(txt);
      body.appendChild(qr);
      PhoneLink.start(function (text) {
        var l = splitTvLinks(text);
        if (!l.playlist && !l.epg) { status.textContent = 'Nel messaggio non c\'è un indirizzo http(s).'; return; }
        if (!l.playlist) {   // solo la guida: tieni la playlist che c'è
          if (!LiveTV.configured()) { status.textContent = 'Manca la playlist: manda prima il suo indirizzo.'; return; }
          self.apply(LiveTV.playlistUrl(), l.epg);
          return;
        }
        self.apply(l.playlist, l.epg);
      });
      var cv = PhoneLink.qrCanvas(PhoneLink.url(), 288);
      cv.className = 'qr-canvas';
      qrImg.appendChild(cv);
      txt.appendChild(h('div', 'qr-alt', 'oppure apri sul telefono'));
      txt.appendChild(h('div', 'qr-link', PhoneLink.url().replace(/^https:\/\//, '')));
      txt.appendChild(status);   // sotto l'indirizzo
      status.innerHTML = DOTS + 'Aspetto il messaggio dal telefono';
      txt.appendChild(h('div', 'qr-alt', 'Il messaggio passa da ntfy.sh, un servizio pubblico: non mandare password.'));

      /* oppure a mano */
      var pl = SetKit.field({ key: 'tvpl', label: 'Oppure scrivi l\'indirizzo della playlist (M3U)', type: 'url', value: LiveTV.playlistUrl(), placeholder: 'https://…' });
      var eg = SetKit.field({ key: 'tvepg', label: 'Guida dei programmi (XMLTV, facoltativa)', type: 'url', value: Store.get('tv.epg', '') || '',
        placeholder: LiveTV.headerEpg() ? 'Vuoto = quella indicata dalla playlist' : 'Vuoto = senza guida', button: 'Salva', onSave: function () {
          self.apply(pl.input.value.trim(), eg.input.value.trim());
        } });
      pl.input._onSubmit = function () { Nav.focus(eg.input); };
      body.appendChild(pl);
      body.appendChild(eg);
      if (LiveTV.configured()) {
        body.appendChild(SetKit.row({ key: 'tvepgnow', title: 'Aggiorna canali e guida ora', onEnter: function () {
          toast('Aggiorno i canali…');
          LiveTV.load(true).then(function () { LiveTV.loadEpg(true); toast('Canali aggiornati, la guida si aggiorna in sottofondo…'); },
            function (e) { toast(LiveTV.loaded ? 'Aggiornamento non riuscito, uso l\'elenco precedente' : 'Errore playlist: ' + e.message, 5000); });
        } }));
        body.appendChild(SetKit.danger({ key: 'tvclear', title: 'Togli la playlist', sub: 'La sezione TV resta vuota finché non ne aggiungi un\'altra', onEnter: function () {
          LiveTV.setSources('', '');
          homeStale();
          toast('Playlist tolta');
          setRefresh('livetv');
        } }));
      }
      body.appendChild(SetKit.note('Salotto non include né consiglia liste di canali. Usa solo liste di canali che hai il diritto di guardare. ' +
        'Nella sezione TV: numeri per cambiare canale, tasto rosso per i preferiti.'));
    },
    stop: function () { clearInterval(this.timer); this.timer = null; PhoneLink.stop(); }
  },

  /* ================= Riproduzione ================= */
  {
    id: 'playback', group: 'App', title: 'Riproduzione', icon: 'play', color: '#f08c00',
    desc: 'Lingua, scelta della sorgente, episodi e sottotitoli.',
    LANGS: [{ v: 'ita', label: 'Italiano' }, { v: 'eng', label: 'Inglese' }, { v: 'spa', label: 'Spagnolo' }, { v: 'fre', label: 'Francese' }, { v: 'off', label: 'Nessuna' }],
    summary: function () {
      var l = Store.get('lang', 'ita');
      return ['', this.LANGS.filter(function (x) { return x.v === l; }).map(function (x) { return x.label; })[0] || ''];
    },
    render: function (body) {
      body.appendChild(SetKit.select({
        key: 'lang', title: 'Lingua preferita', sub: 'Sceglie l\'audio in questa lingua; se manca, attiva i sottotitoli.',
        options: this.LANGS, value: Store.get('lang', 'ita'),
        onPick: function (v) { Store.set('lang', v); Screens.map.settings.refreshSide(); }
      }));
      body.appendChild(SetKit.toggle({
        key: 'autosrc', title: 'Scegli da solo la sorgente', sub: 'Con "Guarda ora" parte la migliore; se non va, passa a un\'altra.',
        on: AutoPick.enabled(), onChange: function (on) { Store.set('autoSource', on); }
      }));
      var PRO = {
        balanced: '4K o 1080p, ma senza file troppo pesanti per il Wi-Fi.',
        quality: 'Accetta anche file molto grandi: possono metterci di più a partire.',
        light: 'File leggeri, spesso in 1080p: partono prima e si fermano meno.'
      };
      var pro = SetKit.select({
        key: 'autopro', title: 'Cosa preferire', sub: PRO[AutoPick.profile()], value: AutoPick.profile(),
        options: ['balanced', 'quality', 'light'].map(function (k) { return { v: k, label: AutoPick.PROFILES[k].label }; }),
        onPick: function (v) { Store.set('autoProfile', v); pro.setSub(PRO[v]); }
      });
      body.appendChild(pro);
      body.appendChild(SetKit.toggle({
        key: 'autonext', title: 'Episodio successivo automatico', sub: 'A fine puntata parte la prossima, con un conto alla rovescia.',
        on: Store.get('autoNext', true), onChange: function (on) { Store.set('autoNext', on); }
      }));
      body.appendChild(SetKit.toggle({
        key: 'skipintro', title: 'Pulsante "Salta sigla"', sub: 'Chiede i tempi a IntroDB e TheIntroDB, che ricevono l\'episodio e il tuo indirizzo IP.',
        on: Intro.enabled(), onChange: function (on) { Intro.setEnabled(on); }
      }));
      // anteprima e quattro scelte: insieme stanno nel pannello, così l'anteprima resta sempre in vista
      var box = h('div', 'sub-demo-box'), demo = h('div', 'sub-demo');
      demo.appendChild(h('span', 'sub-t', SubStyle.SAMPLE));
      box.appendChild(demo);
      body.appendChild(h('div', 'set-label', 'Aspetto dei sottotitoli'));
      body.appendChild(box);
      SubStyle.OPTIONS.forEach(function (o) {
        body.appendChild(SetKit.select({
          key: 'sub-' + o.key, title: o.title, options: o.values, value: SubStyle.current(o).v,
          onPick: function (v) { SubStyle.set(o.key, v); SubStyle.apply(demo); }
        }));
      });
      SubStyle.apply(demo);
    }
  },

  /* ================= Aspetto e info ================= */
  {
    id: 'about', group: 'App', title: 'Aspetto e info', icon: 'info', color: '#5c677d',
    desc: 'Effetti grafici, diagnostica e versione.',
    summary: function () { return ['', 'Versione ' + APP_VERSION]; },
    render: function (body) {
      body.appendChild(SetKit.toggle({
        key: 'lite', title: 'Animazioni complete', sub: 'Spegnile se il TV ti sembra lento.',
        on: !Store.get('lite', false), onChange: function (on) { Store.set('lite', !on); applyLite(); }
      }));
      body.appendChild(SetKit.row({ key: 'log', title: 'Log tecnico', sub: 'Lo apre e lo chiude anche il tasto BLU.', onEnter: function () { toggleLog(); } }));
      body.appendChild(SetKit.note('Salotto ' + APP_VERSION + '  ·  nessuna pubblicità, nessun tracciamento'));
    }
  }
];

/* il PC si accende o si spegne mentre le impostazioni sono aperte */
StreamServer.onState(function () {
  var s = Screens.map.settings;
  if (Screens.top() === s) s.refreshSide();
});
