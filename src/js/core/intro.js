/* Salotto — inizio e fine della sigla di un episodio, da IntroDB e TheIntroDB. */
'use strict';

var Intro = {
  cache: {},   // solo in memoria: { <id episodio>: Promise }, così cambiando sorgente non si richiede di nuovo

  enabled: function () { return Store.get('skipIntro', true); },
  setEnabled: function (on) { Store.set('skipIntro', on); },

  /* Le sigle dell'episodio, [{ start, end }] in millisecondi; elenco vuoto se non ci sono dati. Non fallisce mai.
   * Vale solo l'id "tt…:stagione:episodio" di Cinemeta: gli altri possono numerare gli episodi in un altro modo. */
  find: function (p) {
    var self = this, id = p.videoId, m = /^(tt\d+):(\d+):(\d+)$/.exec(id || '');
    if (!m || p.live || !p.video || !this.enabled()) return Promise.resolve([]);
    if (!this.cache[id]) {
      this.cache[id] = this.ask('?imdb_id=' + m[1] + '&season=' + (+m[2]) + '&episode=' + (+m[3])).then(null, function (e) {
        delete self.cache[id];   // la prossima volta si riprova
        Log.info('sigla: nessun dato', e.message);
        return [];
      });
    }
    return this.cache[id];
  },
  /* TheIntroDB solo se IntroDB non ha la sigla o non risponde */
  ask: function (query) {
    var self = this;
    return fetchJSON('https://api.introdb.app/segments' + query, null, 8000).then(function (r) {
      if (r && r.no_intro) return [];   // la sigla non c'è: inutile chiedere all'altro
      return self.parse(r);
    }, function (e) { Log.info('IntroDB non risponde', e.message); return null; }).then(function (list) {
      if (list) return list;
      return fetchJSON('https://api.theintrodb.org/v2/media' + query, null, 8000).then(function (r) { return self.parse(r) || []; });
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
