/* Blinker Hub network helpers. No names leave this file. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BlinkerNet = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function config() {
    var c = (root && root.__BLINKER_HUB_NET__) || {};
    return {
      ntfyBase: String(c.ntfyBase || 'https://ntfy.adminforge.de').replace(/\/+$/, ''),
      topicPrefix: String(c.topicPrefix || 'bcduel-'),
      abacusBase: String(c.abacusBase || 'https://abacus.jasoncameron.dev').replace(/\/+$/, ''),
      namespace: String(c.namespace || 'blinker-duel-9f3k2m7q')
    };
  }

  function topicFor(id) {
    return config().topicPrefix + id;
  }

  function topicUrl(id) {
    return config().ntfyBase + '/' + encodeURIComponent(topicFor(id));
  }

  function abacusUrl(action, key) {
    var c = config();
    return c.abacusBase + '/' + action + '/' + encodeURIComponent(c.namespace) + '/' + encodeURIComponent(key);
  }

  function timeoutFetch(url, options, ms) {
    options = options || {};
    try { options.cache = 'no-store'; } catch (e) {}
    if (typeof AbortController !== 'undefined') {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, ms || 9000);
      options.signal = ctrl.signal;
      return fetch(url, options).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
    }
    return fetch(url, options);
  }

  function postResult(id, b) {
    var body = JSON.stringify({ v: 1, id: id, b: Math.floor(Number(b)) });
    return timeoutFetch(topicUrl(id), { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain' } }, 9000)
      .then(function (r) { return { ok: !!r.ok, status: r.status }; })
      .catch(function () { return { ok: false, status: 0 }; });
  }

  function hitOutcome(id, winner) {
    var side = winner === 'a' ? 'a' : winner === 'b' ? 'b' : 't';
    return timeoutFetch(abacusUrl('hit', 'duel-' + id + '-' + side), { method: 'GET' }, 9000)
      .then(function (r) { return { ok: !!r.ok, status: r.status }; })
      .catch(function () { return { ok: false, status: 0 }; });
  }

  function getCounter(key) {
    return timeoutFetch(abacusUrl('get', key), { method: 'GET' }, 9000)
      .then(function (r) { if (!r.ok) throw new Error('counter'); return r.json(); })
      .then(function (j) { return Number(j && j.value) || 0; });
  }

  function getOutcome(id) {
    var keys = ['a', 'b', 't'];
    return Promise.all(keys.map(function (side) { return getCounter('duel-' + id + '-' + side); }))
      .then(function (values) {
        var win = null;
        for (var i = 0; i < keys.length; i++) if (values[i] >= 1) { win = keys[i]; break; }
        return { ok: true, winner: win };
      })
      .catch(function () { return { ok: false, winner: null }; });
  }

  function increment(key) {
    return timeoutFetch(abacusUrl('hit', key), { method: 'GET' }, 9000)
      .then(function (r) { return { ok: !!r.ok }; })
      .catch(function () { return { ok: false }; });
  }

  function incrementSent() { return increment('duels-sent'); }
  function incrementFinished() { return increment('duels-finished'); }

  function subscribe(id, sinceUnix, onResult, onState) {
    if (typeof EventSource === 'undefined') return null;
    var url = topicUrl(id) + '/sse?since=' + encodeURIComponent(String(sinceUnix || Math.floor(Date.now() / 1000) - 2));
    var es;
    try { es = new EventSource(url); } catch (e) { return null; }
    var closed = false;
    function close() {
      closed = true;
      try { es.close(); } catch (e) {}
    }
    es.onopen = function () { if (!closed && onState) onState('live'); };
    es.onerror = function () { if (!closed && onState) onState('retry'); };
    es.onmessage = function (ev) {
      if (closed) return;
      var payload;
      try { payload = JSON.parse(ev.data); } catch (e) { return; }
      if (!payload || payload.event !== 'message') return;
      var msg;
      try { msg = JSON.parse(payload.message || ''); } catch (e) { return; }
      if (!msg || msg.v !== 1 || msg.id !== id || typeof msg.b !== 'number') return;
      if (onResult) onResult(msg.b);
    };
    return close;
  }

  return {
    config: config, topicFor: topicFor, topicUrl: topicUrl, abacusUrl: abacusUrl,
    postResult: postResult, hitOutcome: hitOutcome, getOutcome: getOutcome,
    incrementSent: incrementSent, incrementFinished: incrementFinished, subscribe: subscribe
  };
});
