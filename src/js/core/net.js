/* Salotto — rete: fetch con timeout, JSON. */
'use strict';

/* ---------- Rete ---------- */
function withTimeout(promise, ms, label) {
  return new Promise(function (resolve, reject) {
    var done = false;
    var t = setTimeout(function () {
      if (done) return; done = true; reject(new Error('timeout: ' + label));
    }, ms);
    promise.then(function (v) {
      if (done) return; done = true; clearTimeout(t); resolve(v);
    }, function (e) {
      if (done) return; done = true; clearTimeout(t); reject(e);
    });
  });
}
function fetchJSON(url, opts, ms) {
  return withTimeout(fetch(url, opts).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
    return r.json();
  }), ms || 15000, url);
}
function fetchText(url, ms) {
  return withTimeout(fetch(url).then(function (r) {
    if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
    return r.text();
  }), ms || 15000, url);
}
function postJSON(url, body) {
  return fetchJSON(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}
