/* Salotto — inizio e fine della sigla di un episodio, da TheIntroDB e IntroDB. */
'use strict';

var Intro = {
  cache: {},   // solo in memoria: { <id episodio>|<durata in secondi>: Promise }

  enabled: function () { return Store.get('skipIntro', true); },
  setEnabled: function (on) { Store.set('skipIntro', on); },

  /* Le sigle dell'episodio, [{ start, end }] in millisecondi; elenco vuoto se non ci sono dati. Non fallisce mai.
   * Vale solo l'id "tt…:stagione:episodio" di Cinemeta: gli altri possono numerare gli episodi in un altro modo.
   * duration (ms): lo stesso episodio gira in versioni diverse, con la sigla spostata anche di minuti. */
  find: function (p, duration) {
    var self = this, m = /^(tt\d+):(\d+):(\d+)$/.exec(p.videoId || '');
    if (!m || p.live || !p.video || !this.enabled()) return Promise.resolve([]);
    var key = m[0] + '|' + Math.round((duration || 0) / 1000);
    if (!this.cache[key]) {
      this.cache[key] = this.ask(m[1], +p.meta.tvdb_id, '&season=' + (+m[2]) + '&episode=' + (+m[3]), duration).then(null, function (e) {
        delete self.cache[key];   // la prossima volta si riprova
        Log.info('sigla: nessun dato', e.message);
        return [];
      });
    }
    return this.cache[key];
  },
  /* TheIntroDB per primo: sceglie la versione dell'episodio più vicina alla durata del video. IntroDB non le distingue,
   * quindi solo se l'altro non ha la sigla o non risponde. Con l'id TheTVDB la numerazione è quella di Cinemeta. */
  ask: function (imdb, tvdb, episode, duration) {
    var self = this;
    return fetchJSON('https://api.theintrodb.org/v4/media?' + (tvdb ? 'tvdb_id=' + tvdb : 'imdb_id=' + imdb) + episode +
      (duration ? '&duration_ms=' + Math.round(duration) : ''), null, 5000).then(function (r) {
      return self.parse(r);
    }, function (e) { Log.info('TheIntroDB', e.message); return null; }).then(function (list) {
      if (list) { Log.info('sigla da TheIntroDB', list); return list; }
      return fetchJSON('https://api.introdb.app/segments?imdb_id=' + imdb + episode, null, 5000).then(function (r) {
        list = self.parse(r) || [];
        Log.info('sigla da IntroDB', list);
        return list;
      });
    });
  },
  /* IntroDB dà una sigla sola, TheIntroDB un elenco. Senza inizio parte da zero, senza fine non serve. null se non ce ne sono */
  parse: function (r) {
    var out = [].concat((r && r.intro) || []).map(function (s) {
      return { start: (s && s.start_ms) || 0, end: (s && s.end_ms) || 0 };
    }).filter(function (s) { return s.start >= 0 && s.end > s.start; });
    return out.length ? out : null;
  },
  /* la sigla in corso, o null. Nell'ultimo secondo non vale più la pena saltarla */
  current: function (list, ms) {
    return list.filter(function (s) { return ms >= s.start && ms < s.end - 1000; })[0] || null;
  }
};
