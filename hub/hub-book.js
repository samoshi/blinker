/* Account, friends and live room client helpers. Talks only to the local hub server. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BlinkerBook = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function base() {
    var c = (root && root.__BLINKER_BOOK__) || {};
    return String(c.base || '/api').replace(/\/+$/, '');
  }

  function timeoutFetch(url, options, ms) {
    options = options || {};
    try { options.credentials = 'same-origin'; options.cache = 'no-store'; } catch (e) {}
    if (typeof AbortController !== 'undefined') {
      var ctrl = new AbortController();
      var timer = setTimeout(function () { ctrl.abort(); }, ms || 6000);
      options.signal = ctrl.signal;
      return fetch(url, options).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
    }
    return fetch(url, options);
  }

  function call(method, path, body, ms) {
    var opts = { method: method, headers: {} };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    return timeoutFetch(base() + path, opts, ms).then(function (r) {
      return r.text().then(function (txt) {
        var data = null;
        try { data = txt ? JSON.parse(txt) : null; } catch (e) {}
        if (!data || typeof data !== 'object') {
          return { ok: false, offline: true, status: r.status, error: 'The local Blinker Checkpoint server is not reachable here.' };
        }
        if (!r.ok) return { ok: false, status: r.status, error: data.error || 'Something went wrong.' };
        data.ok = true;
        data.status = r.status;
        return data;
      });
    }).catch(function () {
      return { ok: false, offline: true, status: 0, error: 'The local Blinker Checkpoint server is not reachable here.' };
    });
  }

  function normalizeHandle(value) {
    return String(value == null ? '' : value).trim().replace(/^@+/, '').toLowerCase();
  }
  function handleHint() {
    return 'Use 2 to 20 lowercase letters, numbers or underscores. Start with a letter.';
  }

  return {
    base: base,
    available: function () { return !!(root && root.__BLINKER_BOOK__ && root.__BLINKER_BOOK__.server === true); },
    status: function () { return call('GET', '/status', undefined, 2500); },
    session: function () { return call('GET', '/session', undefined, 4000); },
    me: function () { return call('GET', '/me', undefined, 4000); },
    signup: function (handle, name, password) { return call('POST', '/signup', { handle: handle, name: name, password: password }); },
    login: function (handle, password) { return call('POST', '/login', { handle: handle, password: password }); },
    logout: function () { return call('POST', '/logout', {}); },
    updateMe: function (payload) { return call('PATCH', '/me', payload, 15000); },
    profile: function (handle) { return call('GET', '/users/' + encodeURIComponent(normalizeHandle(handle))); },
    requestFriend: function (handle) { return call('POST', '/friends/request', { handle: handle }); },
    acceptFriend: function (handle) { return call('POST', '/friends/accept', { handle: handle }); },
    declineFriend: function (handle) { return call('POST', '/friends/decline', { handle: handle }); },
    feed: function () { return call('GET', '/feed'); },
    lanUrls: function () {
      var c = (root && root.__BLINKER_BOOK__) || {};
      return Array.isArray(c.lan) ? c.lan : [];
    },
    coopOrigin: function () {
      var loc = root && root.location;
      var origin = loc && loc.origin && loc.origin !== 'null' ? loc.origin : '';
      var lan = this.lanUrls();
      var loop = loc && /^(127\.|localhost$|\[::1\]$)/.test(loc.hostname || '');
      if (lan.length && (loop || !origin)) return lan[0].url;
      return origin;
    },
    frogRooms: function () { return call('GET', '/frog/rooms', undefined, 3000); },
    createFrogRoom: function (name) { return call('POST', '/frog/rooms', { name: name || '' }, 4000); },
    frogRoom: function (code) { return call('GET', '/frog/rooms/' + encodeURIComponent(String(code || '').trim().toUpperCase()), undefined, 3000); },
    versusRooms: function () { return call('GET', '/versus/rooms', undefined, 3000); },
    createVersusRoom: function (game, songId, name) { return call('POST', '/versus/rooms', { game: game, songId: songId || '', name: name || '' }, 4000); },
    versusRoom: function (code) { return call('GET', '/versus/rooms/' + encodeURIComponent(String(code || '').trim().toUpperCase()), undefined, 3000); },
    normalizeHandle: normalizeHandle,
    handleHint: handleHint
  };
});
