/* Blinker Hub app. Routes, views, save wiring and challenge results. */
(function () {
  'use strict';

  var C = window.BlinkerCore, G = window.BlinkerGames, Net = window.BlinkerNet, B = window.BlinkerBook;
  var appEl = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var tokenPill = document.getElementById('tokenPill');
  var soundBtn = document.getElementById('soundBtn');
  var accountBtn = document.getElementById('accountBtn');
  var fabEl = document.getElementById('youFab');
  var fabFace = document.getElementById('fabFace');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var store = null;
  try { store = window.localStorage; } catch (e) { store = null; }
  var loadInfo = C.loadState(store);
  var state = loadInfo.state;
  var memoryOnly = !loadInfo.persistent;
  var MIGRATION_KEY = 'blinker-hub-v1:migrated';
  var auth = { user: null, friends: [], incoming: [], outgoing: [], feed: [], rooms: [], server: false, offline: false, checked: false };
  var saveBusy = false, saveDirty = false;
  var guestSaveRaw = null;
  try { guestSaveRaw = store ? store.getItem(C.STORE_KEY) : null; } catch (e) { guestSaveRaw = null; }
  var view = { route: null, cleanups: [], token: 0 };
  var outSubs = {};
  var posting = {};
  var toastTimer = 0;
  var beepCtx = null;

  function $(sel, rootEl) { return (rootEl || document).querySelector(sel); }
  function $all(sel, rootEl) { return Array.prototype.slice.call((rootEl || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function seed32() { return (new Uint32Array(C.randomBytes(4).buffer))[0] || 1; }
  function nowMs() { return Date.now(); }

  var ICONS = {
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    egg: '<path d="M12 2C8 2 4 11 4 15a8 7 0 0 0 16 0c0-4-4-13-8-13Z"/><path d="M8 14l1.2-2.2M12 17h.1M15.5 14.5h.1"/>',
    swords: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2"/>',
    wheel: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"/><circle cx="12" cy="12" r="2"/>',
    spark: '<path d="M12 2l2.6 6.6L21 11.2l-6.4 2.6L12 21l-2.6-7.2L3 11.2l6.4-2.6L12 2Z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15.5" r="1.3"/>',
    check: '<path d="M4 12.5l5 5L20 6.5"/>',
    play: '<path d="M7 4l13 8-13 8V4Z"/>',
    win: '<path d="M8 21h8M12 17v4M6 4h12v5a6 6 0 0 1-12 0V4ZM6 6H3v2a3 3 0 0 0 3 3M18 6h3v2a3 3 0 0 1-3 3"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.spark) + '</svg>';
  }
  function eyeSeal(extra) {
    return '<div class="eye-seal ' + (extra || '') + '" aria-hidden="true"><span class="eye-ring"></span><span class="lidtop"></span><span class="pupil"></span><span class="lidbot"></span></div>';
  }
  function pinFor(id, extraClass) {
    if (!id || id === 'none') return '';
    var ch = id === 'lucky' ? '★' : id === 'heart' ? '♥' : '♛';
    return '<span class="pin-badge pin-' + esc(id) + ' ' + (extraClass || '') + '" aria-hidden="true">' + ch + '</span>';
  }

  var PET_ART = {
    pip: '<ellipse cx="24" cy="27" rx="14" ry="12" fill="#8affc1"/><circle cx="19" cy="24" r="2" fill="#0b1a16"/><circle cx="29" cy="24" r="2" fill="#0b1a16"/><path d="M20 31q4 3 8 0" stroke="#0b1a16" stroke-width="2" fill="none" stroke-linecap="round"/>',
    moth: '<ellipse cx="16" cy="24" rx="10" ry="8" fill="#ffd6ea"/><ellipse cx="32" cy="24" rx="10" ry="8" fill="#b79bff"/><ellipse cx="24" cy="26" rx="3" ry="8" fill="#f7f3ea"/><path d="M24 18v-5M21 13l3 3 3-3" stroke="#ffe9a8" stroke-width="2" fill="none" stroke-linecap="round"/>',
    beanie: '<path d="M9 30a15 15 0 0 1 30 0Z" fill="#ff9ecb"/><rect x="8" y="28" width="32" height="7" rx="3.5" fill="#ffd28a"/><circle cx="24" cy="12" r="4" fill="#fff6dd"/><path d="M24 13l1.6 3.3 3.4.4-2.5 2.4.6 3.4-3.1-1.7-3.1 1.7.6-3.4-2.5-2.4 3.4-.4Z" fill="#fff" opacity=".85"/>',
    dot: '<path d="M24 6l5.2 12.8L42 24l-12.8 5.2L24 42l-5.2-12.8L6 24l12.8-5.2Z" fill="#ffe9a8"/><circle cx="20" cy="22" r="1.6" fill="#3a2a08"/><circle cx="28" cy="22" r="1.6" fill="#3a2a08"/>',
    sable: '<path d="M10 22l4-8 5 6h10l5-6 4 8c0 10-6 16-14 16S10 32 10 22Z" fill="#cfc6ff"/><circle cx="18" cy="24" r="2" fill="#1a1030"/><circle cx="30" cy="24" r="2" fill="#1a1030"/><path d="M21 29q3 2 6 0" stroke="#1a1030" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M35 34q6 2 8 7" stroke="#cfc6ff" stroke-width="3" fill="none" stroke-linecap="round"/>',
    sprout: '<path d="M24 30V16" stroke="#8affc1" stroke-width="3" stroke-linecap="round"/><path d="M24 18C14 18 11 11 11 8c7 0 13 3 13 10Z" fill="#8affc1"/><path d="M24 20c8 0 12-5 12-9-7 0-12 3-12 9Z" fill="#5ce0b0"/><circle cx="24" cy="30" r="3" fill="#fff6dd"/>',
    lantern: '<rect x="17" y="12" width="14" height="24" rx="5" fill="#ffd28a"/><path d="M24 6v6M20 36h8" stroke="#c98f3a" stroke-width="3" stroke-linecap="round"/><circle cx="24" cy="24" r="4.5" fill="#fff8d8"/><path d="M12 24h5M31 24h5" stroke="#ffe9a8" stroke-width="2" stroke-linecap="round"/>',
    koi: '<path d="M8 24c6-9 16-11 24-7l9-6-3 13 3 13-9-6c-8 4-18 2-24-7Z" fill="#ffb39b"/><circle cx="32" cy="21" r="1.8" fill="#2a0f08"/><path d="M17 20q4 4 0 8" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round"/>',
    nimbus: '<path d="M12 32a8 8 0 0 1 2-15 10 10 0 0 1 19-3 9 9 0 0 1 3 18Z" fill="#d9ecff"/><circle cx="19" cy="26" r="1.8" fill="#22305a"/><circle cx="29" cy="26" r="1.8" fill="#22305a"/><path d="M22 30q2 2 4 0" stroke="#22305a" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M17 38l-2 5M24 38l-2 5M31 38l-2 5" stroke="#8af7ff" stroke-width="2" stroke-linecap="round"/>',
    astro: '<circle cx="24" cy="24" r="15" fill="#b79bff"/><circle cx="24" cy="24" r="10" fill="#10142e"/><circle cx="21" cy="23" r="1.8" fill="#fff"/><circle cx="28" cy="23" r="1.8" fill="#fff"/><path d="M21 12l1.5 3 3.3.4-2.4 2.2.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.2 3.3-.4Z" fill="#ffe9a8"/>',
    emberfox: '<path d="M10 14l9 7h10l9-7-2 14c-1 9-6 13-12 13s-11-4-12-13Z" fill="#ff9b6b"/><circle cx="18" cy="25" r="2" fill="#2a0f08"/><circle cx="30" cy="25" r="2" fill="#2a0f08"/><path d="M22 31h4l-2 2Z" fill="#2a0f08"/><path d="M36 36c6 0 8-5 6-9-1 4-4 5-7 4Z" fill="#ffd28a"/>',
    celest: '<circle cx="24" cy="24" r="13" fill="#ffd28a"/><circle cx="24" cy="24" r="8" fill="#fff6dd"/><circle cx="24" cy="24" r="4" fill="#b7791f"/><path d="M24 3v5M24 40v5M3 24h5M40 24h5M9 9l4 4M35 35l4 4M39 9l-4 4M13 35l-4 4" stroke="#ffe9a8" stroke-width="2.5" stroke-linecap="round"/>'
  };
  function petArt(id) {
    return '<svg class="pet-svg" viewBox="0 0 48 48" aria-hidden="true">' + (PET_ART[id] || PET_ART.dot) + '</svg>';
  }
  function petSlotHtmlFor(petsData, slot, cls) {
    var id = petsData && petsData.equipped ? petsData.equipped[slot] : '';
    var pet = id ? C.PET_BY_ID[id] : null;
    if (!pet) return '';
    return '<span class="pet-layer ' + cls + ' r-' + esc(pet.rarity) + '" aria-hidden="true">' + petArt(id) + '</span>';
  }
  function petSlotHtml(slot, cls) { return petSlotHtmlFor(state.pets, slot, cls); }
  function myPhoto() { return auth.user && auth.user.avatar ? String(auth.user.avatar) : ''; }
  function photoHtml(photo, extra) {
    if (photo && /^data:image\//.test(photo)) return '<img class="avatar-photo ' + (extra || '') + '" src="' + esc(photo) + '" alt="Profile photo">';
    return eyeSeal(extra);
  }
  function petAvatarFor(avatar, extra) {
    var eq = avatar && avatar.equipped ? avatar.equipped : {};
    var photo = avatar && avatar.avatar ? String(avatar.avatar) : '';
    return '<span class="pet-avatar ' + (extra || '') + '">' + photoHtml(photo) + pinFor(eq.pin) +
      petSlotHtmlFor(avatar && avatar.pets, 'hat', 'pet-hat') + petSlotHtmlFor(avatar && avatar.pets, 'companion', 'pet-companion') + petSlotHtmlFor(avatar && avatar.pets, 'pfp', 'pet-pfp') + '</span>';
  }
  function petAvatar(extra) {
    return petAvatarFor({ pets: state.pets, equipped: state.equipped, avatar: myPhoto() }, extra);
  }
  function feedAvatar(ev) {
    var photo = ev && ev.avatar ? String(ev.avatar) : '';
    return '<span class="feed-avatar" aria-hidden="true">' + photoHtml(photo, 'mini') + '</span>';
  }
  function displayName() {
    return auth.user ? auth.user.name : (state.profile.name || 'Set your name');
  }
  function loginNote() {
    return 'Login needs the local Blinker Checkpoint server. Start it on your PC with node server.mjs in blinker-pages, then open http://127.0.0.1:8793/hub/. Guest play still works here.';
  }
  function petSlotNames(pet) {
    return pet.slots.map(function (s) { return C.PET_SLOT_BY_ID[s] ? C.PET_SLOT_BY_ID[s].name : s; }).join(' + ');
  }
  function petRarityName(id) {
    return C.PET_RARITY_BY_ID[id] ? C.PET_RARITY_BY_ID[id].name : id;
  }

  function toast(msg) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 3800);
  }
  function persist() {
    if (auth.user) { saveAccount(); return true; }
    var ok = C.saveState(store, state);
    if (!ok && !memoryOnly) {
      memoryOnly = true;
      toast('This browser blocks local storage. Progress will be lost on refresh.');
    }
    return ok;
  }
  function saveAccount() {
    if (!auth.user || !B) return;
    if (saveBusy) { saveDirty = true; return; }
    saveBusy = true; saveDirty = false;
    B.updateMe({ state: state }).then(function (res) {
      if (res.ok) {
        if (res.feed) auth.feed = res.feed;
        if (res.friends) auth.friends = res.friends;
        if (res.incoming) auth.incoming = res.incoming;
        if (res.outgoing) auth.outgoing = res.outgoing;
      } else if (res.offline) {
        toast('Could not reach the local Blinker Checkpoint server. This change is not saved on your account yet.');
      } else {
        toast(res.error || 'Could not save to your account.');
      }
    }).then(function () {
      saveBusy = false;
      if (saveDirty && auth.user) saveAccount();
    });
  }
  function updateShell() {
    tokenPill.innerHTML = '✦ <b>' + esc(C.formatTokens(state.tokens)) + '</b>';
    if (accountBtn) {
      if (auth.user) {
        accountBtn.textContent = '@' + auth.user.handle;
        accountBtn.href = '#/you';
        accountBtn.setAttribute('aria-label', 'Your Blinker Checkpoint profile, @' + auth.user.handle);
        accountBtn.classList.add('on');
      } else {
        accountBtn.textContent = 'Log in';
        accountBtn.href = '#/login';
        accountBtn.setAttribute('aria-label', 'Blinker Checkpoint account login');
        accountBtn.classList.remove('on');
      }
    }
    applyLook();
    syncFab();
    soundBtn.classList.toggle('on', !!state.ui.sound);
    soundBtn.setAttribute('aria-pressed', state.ui.sound ? 'true' : 'false');
    soundBtn.textContent = state.ui.sound ? '♫' : '♪';
  }
  function applyLook() {
    document.body.setAttribute('data-theme', state.equipped.theme);
    var cosm = state.cosmetics || {};
    document.body.setAttribute('data-bg', cosm.background || 'night');
    document.body.className = 'look-' + state.equipped.look;
    var themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      var col = getComputedStyle(document.body).getPropertyValue('--bg').trim();
      if (col) themeMeta.setAttribute('content', col);
    }
  }
  function beep(freq, dur) {
    if (!state.ui.sound) return;
    try {
      beepCtx = beepCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = beepCtx.createOscillator(), g = beepCtx.createGain();
      o.type = 'sine'; o.frequency.value = freq || 660;
      var now = beepCtx.currentTime;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.08, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + (dur || 0.14));
      o.connect(g); g.connect(beepCtx.destination);
      o.start(now); o.stop(now + (dur || 0.14) + 0.03);
    } catch (e) {}
  }

  var REASONS = {
    'first-run': 'First run today', 'later-run': 'Another run', 'new-best': 'New best today',
    'first-dare': 'First time today', 'later-dare': 'Another dare', 'challenge-run': 'Challenge run',
    'send-bonus': 'Sent a challenge', 'challenge-done': 'Finished the challenge',
    'challenge-win': 'Win bonus', 'sender-win': 'You won the challenge'
  };
  function awardLine(awards) {
    if (!awards || !awards.length) return '';
    return awards.map(function (a) { return '<span class="award">+' + a.amount + ' ' + esc(REASONS[a.reason] || 'Tokens') + '</span>'; }).join('');
  }
  function badgeNames(ids) {
    return (ids || []).map(function (id) { return C.BADGE_BY_ID[id] ? C.BADGE_BY_ID[id].name : id; });
  }
  function announce(awards, badges) {
    var total = 0;
    (awards || []).forEach(function (a) { total += a.amount; });
    var parts = [];
    if (total > 0) parts.push('+' + total + ' tokens.');
    if (badges && badges.length) parts.push('New badge: ' + badgeNames(badges).join(', ') + '.');
    if (parts.length) { toast(parts.join(' ')); beep(880, 0.12); }
  }
  function awardChips(awards, badges) {
    var html = awardLine(awards);
    if (badges && badges.length) {
      html += badges.map(function (id) {
        var b = C.BADGE_BY_ID[id];
        return '<span class="award">Badge: ' + esc(b ? b.name : id) + '</span>';
      }).join('');
    }
    return html;
  }
  function decodeFor(id) { var o = state.outgoing[id]; return o ? C.decodeToken(o.token) : null; }
  function statVal(id, who) {
    var d = decodeFor(id);
    if (!d || !d.ok) return '';
    var mode = d.token.kind === 'game' ? C.resultModeForGame(d.token.key) : C.resultModeForDare(d.token.key);
    if (who === 'a') return C.formatResultValue(mode, d.token.res, mode === 'score');
    var r = state.outgoing[id].result;
    return r && r.b != null ? C.formatResultValue(mode, r.b, mode === 'score') : 'score not saved';
  }

  function challengeUrl(token) { return location.href.split('#')[0] + '#/c/' + token; }
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    if (ta.parentNode) ta.parentNode.removeChild(ta);
    return ok;
  }
  function copyWithButton(btn, text, doneLabel) {
    var old = btn.textContent;
    copyText(text).then(function (ok) {
      btn.textContent = ok ? (doneLabel || 'Copied') : 'Copy failed';
      if (!ok) toast('Copy failed. Select the link and copy it by hand.');
      setTimeout(function () { if (btn.isConnected) btn.textContent = old; }, 1600);
    });
  }

  function coopOrigin() { return B && B.coopOrigin ? B.coopOrigin() : location.origin; }
  function frogFrameUrl(code) {
    var src = '../frog/';
    if (code) {
      var q = 'room=' + encodeURIComponent(code);
      var nm = auth.user ? auth.user.name : (state.profile.name || '');
      if (nm) q += '&name=' + encodeURIComponent(nm);
      if (auth.user && auth.user.handle) q += '&handle=' + encodeURIComponent(auth.user.handle);
      src += '?' + q;
    }
    return src;
  }
  function frogCoopUrl(code) {
    return coopOrigin() + location.pathname + '#/arcade/frog?room=' + encodeURIComponent(code);
  }
  function versusUrl(gameId, code) {
    return coopOrigin() + location.pathname + '#/arcade/' + encodeURIComponent(gameId) + '?room=' + encodeURIComponent(code);
  }
  var VERSUS_GAMES = ['egg', 'beat', 'wisp'];
  var memoryPid = '';
  function playerPid() {
    try {
      var k = 'blinker-hub-pid', v = window.sessionStorage.getItem(k);
      if (!v) { v = C.randomId(); window.sessionStorage.setItem(k, v); }
      return v;
    } catch (e) {
      if (!memoryPid) memoryPid = C.randomId();
      return memoryPid;
    }
  }
  function beatPlayOpts(extra) {
    var out = {
      keys: state.beatKeys, beatBest: state.beatBest,
      onKeysChange: function (next) { state.beatKeys = next; persist(); }
    };
    if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    return out;
  }
  function versusLobbyHtml(prefix, gameId) {
    var on = !!(B && B.available && B.available());
    var g = C.GAME_BY_ID[gameId];
    var songRow = '';
    if (gameId === 'beat') {
      songRow = '<div class="vs-songrow"><label class="small muted" for="vsSong-' + esc(prefix) + '">Song for both players</label>' +
        '<select data-versus-song id="vsSong-' + esc(prefix) + '">' + C.BEAT_SONGS.map(function (s) {
          return '<option value="' + esc(s.id) + '">' + esc(s.title) + '</option>';
        }).join('') + '</select></div>';
    }
    return '<div class="coop-lobby versus-lobby" data-versus="' + esc(prefix) + '" data-versus-game="' + esc(gameId) + '">' +
      '<div class="coop-head"><div><div class="kicker">Live versus</div><b>Play a friend live</b></div><span class="coop-sub">Same run, same countdown, one winner.</span></div>' +
      (on ? '' : '<p class="small muted coop-offline">Live versus needs the local Blinker Checkpoint server. Solo play still works.</p>') +
      songRow +
      '<div class="coop-row"><button type="button" class="btn small primary" data-vs-create' + (on ? '' : ' disabled') + '>Create a room</button>' +
      '<div class="coop-join"><input data-vs-code maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Room code" aria-label="Versus room code"><button type="button" class="btn small alt" data-vs-join' + (on ? '' : ' disabled') + '>Join with code</button></div></div>' +
      '<p class="coop-msg" data-vs-msg role="status" hidden></p>' +
      '<div class="coop-result" data-vs-result hidden><span>Room code <b data-vs-shown></b></span><input class="coop-link" data-vs-link readonly aria-label="Versus room link"><div class="btn-row"><button type="button" class="btn small alt" data-vs-copy>Copy link</button><button type="button" class="btn small primary" data-vs-start>Open room</button></div><p class="small muted">Send the link or code to your friend. Both of you play ' + esc(g ? g.name : 'this game') + ' at the same time.</p></div>' +
      '<div class="coop-hosting" data-vs-hosting hidden></div>' +
      '</div>';
  }
  function bindVersusLobby(scope, handlers) {
    handlers = handlers || {};
    $all('[data-versus]', scope).forEach(function (box) {
      var prefix = box.getAttribute('data-versus'), h = handlers[prefix] || {};
      var gameId = box.getAttribute('data-versus-game') || 'egg';
      var on = !!(B && B.available && B.available());
      var createBtn = $('[data-vs-create]', box), codeInput = $('[data-vs-code]', box), joinBtn = $('[data-vs-join]', box);
      var msg = $('[data-vs-msg]', box), result = $('[data-vs-result]', box), songSel = $('[data-versus-song]', box);
      function showMsg(t, good) { if (!t) { msg.hidden = true; msg.textContent = ''; return; } msg.textContent = t; msg.classList.toggle('ok', !!good); msg.hidden = false; }
      function openRoom(game, code) {
        if (h.onOpen) h.onOpen(game, code);
        else navigate('#/arcade/' + encodeURIComponent(game) + '?room=' + encodeURIComponent(code));
      }
      createBtn.addEventListener('click', function () {
        if (!on) return;
        createBtn.disabled = true; showMsg('Making a room...', true);
        var nm = auth.user ? auth.user.name : (C.cleanName(state.profile.name) || 'Player');
        var songId = gameId === 'beat' && songSel ? songSel.value : '';
        B.createVersusRoom(gameId, songId, nm).then(function (res) {
          createBtn.disabled = false;
          if (!res.ok || !res.room) { showMsg(res.error || 'Could not make a room.'); return; }
          showMsg('');
          var code = res.room.code, game = res.room.game || gameId, link = versusUrl(game, code);
          $('[data-vs-shown]', box).textContent = code;
          $('[data-vs-link]', box).value = link;
          result.hidden = false;
          var copyBtn = $('[data-vs-copy]', box);
          copyBtn.onclick = function () { copyWithButton(copyBtn, link, 'Link copied'); };
          var startBtn = $('[data-vs-start]', box);
          startBtn.onclick = function () { openRoom(game, code); };
        });
      });
      joinBtn.addEventListener('click', function () {
        if (!on) return;
        var code = String(codeInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length !== 4) { showMsg('Enter the 4-character room code.'); return; }
        joinBtn.disabled = true; showMsg('Checking room ' + code + '...', true);
        B.versusRoom(code).then(function (res) {
          joinBtn.disabled = false;
          if (!res.ok || !res.room) { showMsg(res.error || 'That room code was not found.'); return; }
          if (res.room.full) { showMsg('That room is full. Two players are already here.'); return; }
          showMsg(''); openRoom(res.room.game || gameId, code);
        });
      });
      codeInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); joinBtn.click(); } });
      codeInput.addEventListener('input', function () { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (msg.classList.contains('ok')) showMsg(''); });
      if (on && auth.user) {
        var hostBox = $('[data-vs-hosting]', box);
        var lastHost = '';
        var loadHosting = function () {
          if (!box.isConnected || !hostBox) return;
          B.versusRooms().then(function (res) {
            if (!res.ok || !box.isConnected || !hostBox) return;
            var mine = {}; (auth.friends || []).forEach(function (f) { mine[f.handle] = f; });
            var rooms = (res.rooms || []).filter(function (r) { return !r.full && r.phase !== 'finished' && mine[r.hostHandle] && (r.game === gameId); });
            if (!rooms.length) { hostBox.hidden = true; hostBox.innerHTML = ''; lastHost = ''; return; }
            var html = '<span class="small muted">Friends hosting</span> ' + rooms.map(function (r) {
              var f = mine[r.hostHandle];
              return '<button type="button" class="btn small primary" data-vs-host-join="' + esc(r.code) + '" data-vs-host-game="' + esc(r.game) + '">Join ' + esc(f.name) + ' (' + esc(r.code) + ')</button>';
            }).join(' ');
            if (html === lastHost) return;
            lastHost = html; hostBox.hidden = false; hostBox.innerHTML = html;
            $all('[data-vs-host-join]', hostBox).forEach(function (b) {
              b.addEventListener('click', function () { openRoom(b.getAttribute('data-vs-host-game') || gameId, b.getAttribute('data-vs-host-join')); });
            });
          });
        };
        loadHosting();
        var hostTimer = setInterval(loadHosting, 2000);
        if (view && view.cleanups) view.cleanups.push(function () { clearInterval(hostTimer); });
      }
    });
  }
  function coopLobbyHtml(prefix) {
    var on = !!(B && B.available && B.available());
    return '<div class="coop-lobby" data-coop="' + esc(prefix) + '">' +
      '<div class="coop-head"><div><div class="kicker">Live co-op</div><b>Play with a friend</b></div><span class="coop-sub">One room, two devices, the same Catnap run.</span></div>' +
      (on ? '' : '<p class="small muted coop-offline">Co-op needs the local Blinker Checkpoint server. Solo play still works.</p>') +
      '<div class="coop-row"><button type="button" class="btn small primary" data-coop-create' + (on ? '' : ' disabled') + '>Create a room</button>' +
      '<div class="coop-join"><input data-coop-code maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Room code" aria-label="Room code"><button type="button" class="btn small alt" data-coop-join' + (on ? '' : ' disabled') + '>Join with code</button></div></div>' +
      '<p class="coop-msg" data-coop-msg role="status" hidden></p>' +
      '<div class="coop-result" data-coop-result hidden><span>Room code <b data-coop-shown></b></span><input class="coop-link" data-coop-link readonly aria-label="Co-op room link"><div class="btn-row"><button type="button" class="btn small alt" data-coop-copy>Copy link</button><button type="button" class="btn small ghost" data-coop-start>Open game</button></div><p class="small muted">Send the link or code to your friend. Both frogs appear on both screens.</p></div>' +
      '<div class="coop-hosting" data-coop-hosting hidden></div>' +
      '</div>';
  }
  function bindCoopLobby(scope, handlers) {
    handlers = handlers || {};
    $all('[data-coop]', scope).forEach(function (box) {
      var prefix = box.getAttribute('data-coop'), h = handlers[prefix] || {};
      var on = !!(B && B.available && B.available());
      var createBtn = $('[data-coop-create]', box), codeInput = $('[data-coop-code]', box), joinBtn = $('[data-coop-join]', box);
      var msg = $('[data-coop-msg]', box), result = $('[data-coop-result]', box);
      function showMsg(t, good) { if (!t) { msg.hidden = true; msg.textContent = ''; return; } msg.textContent = t; msg.classList.toggle('ok', !!good); msg.hidden = false; }
      function openRoom(code) { if (h.onOpen) h.onOpen(code); else navigate('#/arcade/frog?room=' + encodeURIComponent(code)); }
      createBtn.addEventListener('click', function () {
        if (!on) return;
        createBtn.disabled = true; showMsg('Making a room...', true);
        var nm = auth.user ? auth.user.name : (C.cleanName(state.profile.name) || 'Player');
        B.createFrogRoom(nm).then(function (res) {
          createBtn.disabled = false;
          if (!res.ok || !res.room) { showMsg(res.error || 'Could not make a room.'); return; }
          showMsg('');
          var code = res.room.code, link = frogCoopUrl(code);
          $('[data-coop-shown]', box).textContent = code;
          var linkEl = $('[data-coop-link]', box); linkEl.value = link;
          result.hidden = false;
          var copyBtn = $('[data-coop-copy]', box);
          copyBtn.onclick = function () { copyWithButton(copyBtn, link, 'Link copied'); };
          var startBtn = $('[data-coop-start]', box);
          startBtn.textContent = h.onOpen ? 'Start co-op gate' : 'Open game';
          startBtn.onclick = function () { openRoom(code); };
        });
      });
      joinBtn.addEventListener('click', function () {
        if (!on) return;
        var code = String(codeInput.value || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (code.length !== 4) { showMsg('Enter the 4-character room code.'); return; }
        joinBtn.disabled = true; showMsg('Checking room ' + code + '...', true);
        B.frogRoom(code).then(function (res) {
          joinBtn.disabled = false;
          if (!res.ok || !res.room) { showMsg(res.error || 'That room code was not found.'); return; }
          if (res.room.full) { showMsg('That room is full. Two frogs are already here.'); return; }
          showMsg(''); openRoom(code);
        });
      });
      codeInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); joinBtn.click(); } });
      codeInput.addEventListener('input', function () { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); if (msg.classList.contains('ok')) showMsg(''); });
      if (on && auth.user) {
        var hostBox = $('[data-coop-hosting]', box);
        var lastHost = '';
        var loadHosting = function () {
          if (!box.isConnected || !hostBox) return;
          B.frogRooms().then(function (res) {
            if (!res.ok || !box.isConnected || !hostBox) return;
            var mine = {}; (auth.friends || []).forEach(function (f) { mine[f.handle] = f; });
            var rooms = (res.rooms || []).filter(function (r) { return !r.full && mine[r.hostHandle]; });
            if (!rooms.length) { hostBox.hidden = true; hostBox.innerHTML = ''; lastHost = ''; return; }
            var html = '<span class="small muted">Friends hosting</span> ' + rooms.map(function (r) {
              var f = mine[r.hostHandle];
              return '<button type="button" class="btn small primary" data-coop-host-join="' + esc(r.code) + '">Join ' + esc(f.name) + ' (' + esc(r.code) + ')</button>';
            }).join(' ');
            if (html === lastHost) return;
            lastHost = html;
            hostBox.hidden = false;
            hostBox.innerHTML = html;
            $all('[data-coop-host-join]', hostBox).forEach(function (b) {
              b.addEventListener('click', function () { openRoom(b.getAttribute('data-coop-host-join')); });
            });
          });
        };
        loadHosting();
        var hostTimer = setInterval(loadHosting, 2000);
        if (view && view.cleanups) view.cleanups.push(function () { clearInterval(hostTimer); });
      }
    });
  }
  function refreshHostRooms(cb) {
    if (!B || !B.available || !B.available() || !auth.user) return;
    B.frogRooms().then(function (res) { if (res.ok) { auth.rooms = res.rooms || []; if (cb) cb(); } });
  }

  function waitingIds() {
    return Object.keys(state.outgoing).filter(function (id) { return state.outgoing[id].status === 'waiting'; });
  }
  function updateOutState(id, st) {
    $all('[data-out-state="' + id + '"]').forEach(function (el) {
      el.textContent = st === 'live' ? 'Live ping ready' : 'Ping reconnecting';
    });
  }
  function handleSenderResult(id, b, source) {
    var out = state.outgoing[id];
    if (!out) return { ok: false, error: 'That challenge was not sent from this browser.' };
    var hadB = !!(out.result && out.result.b != null);
    var res = C.applySenderResult(state, id, b, source || 'ntfy', nowMs());
    if (!res.ok) return res;
    var changed = res.first || (!hadB && out.result && out.result.b != null);
    if (!changed) return res;
    persist(); updateShell(); syncOutSubscriptions();
    var total = 0; (res.awards || []).forEach(function (a) { total += a.amount; });
    var d = decodeFor(id), text = '';
    if (d && d.ok) text = out.result && out.result.b != null ? C.resultText(d.token, out.result.winner, out.result.b) : C.resultTextKnownWinner(d.token, out.result.winner);
    var bits = ['Result in: ' + text];
    if (total > 0) bits.push('+' + total + ' tokens.');
    if (res.badges && res.badges.length) bits.push('New badge: ' + badgeNames(res.badges).join(', ') + '.');
    toast(bits.join(' ')); beep(880, 0.12);
    if (view.route && (view.route.name === 'home' || view.route.name === 'challenges' || (view.route.name === 'challenge' && state.outgoing[view.route.token]))) render();
    return res;
  }
  function syncOutSubscriptions() {
    Object.keys(outSubs).forEach(function (id) {
      var o = state.outgoing[id];
      if (!o || o.status !== 'waiting') { try { outSubs[id](); } catch (e) {} delete outSubs[id]; }
    });
    waitingIds().forEach(function (id) {
      if (outSubs[id]) return;
      var o = state.outgoing[id];
      var close = Net.subscribe(id, Math.floor(o.createdAt / 1000) - 2, function (b) {
        handleSenderResult(id, b, 'ntfy');
      }, function (st) { updateOutState(id, st); });
      if (close) outSubs[id] = close;
    });
  }
  function checkWaitingAbacus() {
    var ids = waitingIds();
    ids.forEach(function (id) {
      Net.getOutcome(id).then(function (res) {
        if (!res.ok || !res.winner) return;
        var out = state.outgoing[id];
        if (!out || out.status !== 'waiting') return;
        var r = C.applySenderOutcome(state, id, res.winner, 'abacus', nowMs());
        if (!r.ok || !r.first) return;
        persist(); updateShell(); syncOutSubscriptions();
        var d = decodeFor(id);
        var text = d && d.ok ? C.resultTextKnownWinner(d.token, out.result.winner) : 'A challenge result arrived.';
        var total = 0; (r.awards || []).forEach(function (a) { total += a.amount; });
        toast('Result in: ' + text + (total ? ' +' + total + ' tokens.' : ''));
        beep(880, 0.12);
        if (view.route && (view.route.name === 'home' || view.route.name === 'challenges' || (view.route.name === 'challenge' && state.outgoing[view.route.token]))) render();
      });
    });
  }

  function render() {
    cleanupView();
    if (invOverlay) closeInventoryPanel(true);
    var token = ++view.token;
    var route = C.parseRoute(location.hash);
    view.route = route;
    applyLook();
    updateNav(route);
    window.scrollTo(0, 0);
    if (route.name === 'home') renderHome(token);
    else if (route.name === 'checkpoint') renderCheckpoint();
    else if (route.name === 'arcade') renderArcade();
    else if (route.name === 'game') renderGame(route);
    else if (route.name === 'dare') renderDareSolo(route);
    else if (route.name === 'wheel') renderWheel();
    else if (route.name === 'challenges') renderChallenges(token);
    else if (route.name === 'compose') renderComposer(route, token);
    else if (route.name === 'challenge') renderIncoming(route, token);
    else if (route.name === 'upgrades') renderUpgrades();
    else if (route.name === 'gacha') renderGacha(token);
    else if (route.name === 'you') { renderHome(token); openInventoryPanel(); }
    else if (route.name === 'login') renderLogin();
    else if (route.name === 'friends') renderFriends(token);
    else if (route.name === 'user') renderUser(route, token);
    else renderHome(token);
    syncOutSubscriptions();
  }
  function updateNav(route) {
    var map = { home: 'home', checkpoint: 'home', arcade: 'arcade', game: 'arcade', challenges: 'challenges', compose: 'challenges', challenge: 'challenges', upgrades: 'upgrades', gacha: 'upgrades', you: 'friends', login: 'friends', friends: 'friends', user: 'friends' };
    var active = map[route.name] || '';
    $all('.tabbar a').forEach(function (a) {
      var on = a.getAttribute('data-nav') === active;
      a.classList.toggle('active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  function cleanupView() {
    G.destroy();
    view.cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
    view.cleanups = [];
  }
  function navigate(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* ---------- Home ---------- */
  function feedHtml() {
    if (!auth.feed || !auth.feed.length) return '<p class="small muted">No friend activity yet. Add a friend by handle and their new pets, bests and challenge results show here.</p>';
    return '<ul class="book-feed">' + auth.feed.slice(0, 6).map(function (ev) {
      return '<li>' + feedAvatar(ev) + '<div><a href="#/u/' + encodeURIComponent(ev.handle) + '"><b>' + esc(ev.name) + '</b></a> <span>@' + esc(ev.handle) + '</span> ' + esc(ev.text) + '</div></li>';
    }).join('') + '</ul>';
  }
  function homeBookHtml() {
    if (auth.user) {
      var roomBy = {};
      (auth.rooms || []).forEach(function (r) { if (!r.full) roomBy[r.hostHandle] = r; });
      var friendsHtml = auth.friends.length
        ? '<div class="chips">' + auth.friends.map(function (f) {
          var room = roomBy[f.handle];
          return '<a class="chip cy" href="#/u/' + encodeURIComponent(f.handle) + '">' + esc(f.name) + ' @' + esc(f.handle) + '</a>' +
            (room ? '<a class="chip gold" href="#/arcade/frog?room=' + encodeURIComponent(room.code) + '">Join ' + esc(f.name) + ' Catnap (' + esc(room.code) + ')</a>' : '');
        }).join('') + '</div>'
        : '<p class="small muted">No friends yet. Send a request by handle on the Friends page.</p>';
      return '<div class="section-head"><h2>Friends</h2><span class="small">Signed in as @' + esc(auth.user.handle) + '</span></div>' +
        '<div class="panel book-panel"><div class="book-top"><div><div class="kicker">Friends</div><h3>' + (auth.friends.length ? auth.friends.length + (auth.friends.length === 1 ? ' friend' : ' friends') : 'Find your people') + '</h3></div><div class="btn-row" style="margin-top:0"><a class="btn small alt" href="#/friends">Friends</a><a class="btn small alt" href="#/you">Profile</a></div></div>' +
        friendsHtml +
        (auth.incoming.length ? '<p class="book-alert"><a href="#/friends">' + auth.incoming.length + ' friend ' + (auth.incoming.length === 1 ? 'request' : 'requests') + ' waiting</a></p>' : '') +
        '<div class="book-sub">Friend activity</div><div id="homeFeed">' + feedHtml() + '</div></div>';
    }
    return '<div class="section-head"><h2>Accounts</h2><span class="small">Guest mode</span></div>' +
      '<div class="panel book-panel"><div class="kicker">Friends and profiles</div><h3>Play as yourself.</h3>' +
      '<p class="small muted" style="margin-top:6px">Sign up with a handle, add a friend and see their pets and best times. ' + esc(auth.offline ? loginNote() : 'No email needed. Guest play stays in this browser.') + '</p>' +
      '<div class="btn-row"><a class="btn primary small" href="#/login">Log in or sign up</a><a class="btn alt small" href="#/friends">Friends</a></div></div>';
  }
  function homeSubHtml() {
    return auth.user
      ? '@' + esc(auth.user.handle) + ' · ' + auth.friends.length + (auth.friends.length === 1 ? ' friend' : ' friends') + ' · ' + state.badges.length + (state.badges.length === 1 ? ' badge' : ' badges')
      : state.badges.length + (state.badges.length === 1 ? ' badge' : ' badges') + ' · best scores saved here';
  }
  function renderHome(token) {
    var name = displayName();
    var wait = waitingIds().length;
    var petCount = Object.keys(state.pets.owned).length;
    var bestTotal = 0;
    Object.keys(state.best).forEach(function (k) { bestTotal += state.best[k]; });
    var html = '<a class="profile-strip" href="#/you" aria-label="Open your profile">' +
      '<div class="profile-main"><div class="profile-avatar">' + petAvatar() + '</div>' +
      '<div><div class="profile-name">' + esc(name) + '</div><div class="profile-sub" id="homeSub">' + homeSubHtml() + '</div></div></div>' +
      '<div class="profile-side"><div class="profile-tokens">✦ ' + esc(C.formatTokens(state.tokens)) + '<small>tokens</small></div></div></a>';
    html += '<div class="tiles">' +
      '<a class="tile checkpoint wide" href="#/checkpoint">' +
        '<span class="tile-ico">' + icon('eye') + '</span>' +
        '<div class="tile-body"><div class="tile-kicker">Invitations</div><div class="tile-title">Checkpoint</div><div class="tile-text">Make a new invitation link, with or without a gate. Old links still open exactly as before.</div>' +
        '<div class="tile-foot"><span class="tile-cta">Create a checkpoint ' + icon('arrow') + '</span></div></div></a>' +
      '<a class="tile" href="#/arcade">' +
        '<span class="tile-ico">' + icon('egg') + '</span>' +
        '<div><div class="tile-title">Arcade</div><div class="tile-text">Four free games, plus Echo to unlock. One run, one score.</div></div>' +
        '<div class="tile-foot"><span class="tile-cta">Play ' + icon('arrow') + '</span><span class="tile-count">4 + 1 games</span></div></a>' +
      '<a class="tile" href="#/challenges">' +
        '<span class="tile-ico">' + icon('swords') + '</span>' +
        '<div><div class="tile-title">Challenges</div><div class="tile-text">Send a run or a dare. Winner takes the bragging rights. Loser blinks first.</div></div>' +
        '<div class="tile-foot"><span class="tile-cta">Challenge ' + icon('arrow') + '</span><span class="tile-count">' + (wait ? wait + ' waiting' : 'No waiting') + '</span></div></a>' +
      '<a class="tile" href="#/wheel">' +
        '<span class="tile-ico">' + icon('wheel') + '</span>' +
        '<div><div class="tile-title">Dare wheel</div><div class="tile-text">Roll a random blinker dare. Do it alone or send it to a friend.</div></div>' +
        '<div class="tile-foot"><span class="tile-cta">Roll ' + icon('arrow') + '</span><span class="tile-count">' + C.unlockedDares(state).length + ' dares</span></div></a>' +
      '<a class="tile" href="#/gacha">' +
        '<span class="tile-ico">' + icon('spark') + '</span>' +
        '<div><div class="tile-title">Pet gacha</div><div class="tile-text">Pull a cosmetic pet for a slot beside you, on your avatar or by your picture.</div></div>' +
        '<div class="tile-foot"><span class="tile-cta">Open gacha ' + icon('arrow') + '</span><span class="tile-count">' + petCount + ' / ' + C.PETS.length + ' pets</span></div></a>' +
      '<a class="tile" href="#/upgrades">' +
        '<span class="tile-ico">' + icon('spark') + '</span>' +
        '<div><div class="tile-title">Upgrades</div><div class="tile-text">Spend tokens on dark themes, blinker looks, badges, dares and Echo.</div></div>' +
        '<div class="tile-foot"><span class="tile-cta">Shop ' + icon('arrow') + '</span><span class="tile-count">✦ ' + C.formatTokens(state.tokens) + '</span></div></a>' +
      '</div>' +
      '<div id="homeBook">' + homeBookHtml() + '</div>' +
      '<p class="home-note">Private toy. No strangers, no ads. Guest play stays in this browser. Log in with your account to keep your save, pets and friends on it.</p>';
    appEl.innerHTML = html;
    if (token !== view.token) return;
    if (auth.user) {
      B.me().then(function (res) {
        if (!res.ok || token !== view.token) return;
        auth.friends = res.friends || []; auth.incoming = res.incoming || []; auth.outgoing = res.outgoing || []; auth.feed = res.feed || [];
        var box = document.getElementById('homeBook');
        if (box) box.innerHTML = homeBookHtml();
        var sub = document.getElementById('homeSub');
        if (sub) sub.innerHTML = homeSubHtml();
        updateShell();
      });
      refreshHostRooms(function () {
        if (token !== view.token) return;
        var hb = document.getElementById('homeBook');
        if (hb) hb.innerHTML = homeBookHtml();
      });
    }
  }

  /* ---------- Checkpoint builder and game gates ---------- */
  function checkpointQuery() {
    var h = String(location.hash || '');
    var i = h.indexOf('?');
    return new URLSearchParams(i >= 0 ? h.slice(i + 1) : '');
  }
  function checkpointGateParams() {
    var q = checkpointQuery();
    var gate = String(q.get('gate') || '').toLowerCase();
    if (gate !== 'frog' && gate !== 'pixels' && gate !== 'slots') return null;
    return { gate: gate, to: C.cleanName(q.get('to')), from: C.cleanName(q.get('from')) };
  }
  function gateKey(params, slot) {
    return 'blinker-hub-gate-v1:' + params.gate + '|' + (params.to || 'Someone') + '|' + (params.from || '') + (slot || '');
  }
  function readFlag(key) {
    try { return !!store && store.getItem(key) === '1'; } catch (e) { return false; }
  }
  function writeFlag(key) {
    try { if (store) store.setItem(key, '1'); } catch (e) {}
  }

  function renderCheckpoint() {
    var gp = checkpointGateParams();
    if (gp) { renderCheckpointGate(gp); return; }
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Checkpoint</div><h1>Make an invitation</h1><p>Choose an open link, Egg Blinker, Frog &amp; Palette, Pixel Post or Slot Machine. Links without a gate still open straight to the old invitation. Old links keep working.</p></div>' +
      '<form class="panel form" id="cpForm" novalidate>' +
        '<div class="two"><div class="field"><label for="cpTo">Guest name</label><input id="cpTo" maxlength="24" autocomplete="off" placeholder="Ellie"></div>' +
        '<div class="field"><label for="cpFrom">Your name</label><input id="cpFrom" maxlength="24" autocomplete="off" placeholder="Sam" value="' + esc(state.profile.name) + '"></div></div>' +
        '<div class="field"><label for="cpGate">Gate on the link</label><select id="cpGate"><option value="none">No gate. Opens the invitation</option><option value="egg">Egg Blinker gate</option><option value="frog">Frog &amp; Palette gate (Catnap)</option><option value="pixels">Pixel Post gate (2 pictures)</option><option value="slots">Slot Machine gate (three Blinker eyes)</option></select></div>' +
        '<label class="checkrow" id="cpSkipRow" hidden><input type="checkbox" id="cpSkip"><span>I am the sender and want to skip the gate<small>Adds <code>skip=1</code>. Only works with the Egg Blinker gate.</small></span></label>' +
        '<button type="submit" class="btn primary">Build link</button>' +
        '<div id="cpResult" hidden><div class="link-box"><input id="cpLink" readonly aria-label="Checkpoint link"><div class="btn-row"><button type="button" class="btn alt small" id="cpCopy">Copy link</button><a class="btn ghost small" id="cpOpen" target="_blank" rel="noopener">Open checkpoint</a></div></div><p class="small muted" style="margin-top:9px">Send this link to your guest. It opens the gate or invitation you picked.</p></div>' +
      '</form>';
    var gateSel = $('#cpGate'), skipRow = $('#cpSkipRow'), skip = $('#cpSkip');
    gateSel.addEventListener('change', function () {
      var egg = gateSel.value === 'egg';
      skipRow.hidden = !egg;
      if (!egg) skip.checked = false;
    });
    $('#cpForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var to = C.cleanName($('#cpTo').value), from = C.cleanName($('#cpFrom').value);
      var mode = gateSel.value, built;
      if (mode === 'frog' || mode === 'pixels' || mode === 'slots') {
        built = new URL(location.href);
        var q = new URLSearchParams();
        if (to) q.set('to', to);
        if (from) q.set('from', from);
        q.set('gate', mode);
        built.hash = '#/checkpoint?' + q.toString();
      } else {
        built = new URL('../invite.html', location.href);
        if (to) built.searchParams.set('to', to);
        if (from) built.searchParams.set('from', from);
        if (mode === 'egg') {
          built.searchParams.set('gate', 'egg');
          if (skip.checked) built.searchParams.set('skip', '1');
        }
      }
      $('#cpLink').value = built.href;
      $('#cpOpen').href = built.href;
      $('#cpResult').hidden = false;
      $('#cpLink').focus(); $('#cpLink').select();
    });
    $('#cpCopy').addEventListener('click', function () {
      var link = $('#cpLink').value;
      if (link) copyWithButton(this, link, 'Copied');
    });
  }

  function showGoldUnlock() {
    var old = document.getElementById('frogGold');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var stars = '';
    for (var i = 0; i < 14; i++) stars += '<span class="gold-star" style="left:' + (7 + (i * 37) % 86) + '%;top:' + (10 + (i * 23) % 74) + '%">✦</span>';
    var el = document.createElement('div');
    el.id = 'frogGold';
    el.className = 'gate-gold';
    el.setAttribute('role', 'status');
    el.innerHTML = stars + '<span class="gate-rays" aria-hidden="true"></span>' + eyeSeal() +
      '<div class="kicker">Catnap finished</div><h2>You earned your entry.</h2><p>The gold unlock opens the invitation.</p>';
    document.body.appendChild(el);
  }

  function renderCheckpointInvite(params, accepted) {
    cleanupView();
    var oldGold = document.getElementById('frogGold');
    if (oldGold && oldGold.parentNode) oldGold.parentNode.removeChild(oldGold);
    var to = params.to || 'Friend', from = params.from || 'a friend';
    var back = '<a class="back-link" href="#/home">← Home</a>';
    if (accepted) {
      appEl.innerHTML = back +
        '<div class="result-card panel gate-invite">' + petAvatar() +
        '<div class="kicker">Invitation accepted</div>' +
        '<h1>See you there.</h1>' +
        '<p class="lead" style="margin:8px auto 0">' + esc(to) + ' accepted the Blinker Checkpoint from ' + esc(from) + '. The invitation stays open on this browser.</p>' +
        '<div class="result-actions"><a class="btn primary" href="#/home">Open Blinker Hub</a></div></div>';
      return;
    }
    appEl.innerHTML = back +
      '<div class="result-card panel gate-invite">' + petAvatar() +
      '<div class="kicker">Blinker Checkpoint</div>' +
      '<h1>' + esc(to) + ', you are invited.</h1>' +
      '<p class="lead" style="margin:8px auto 0"><b>' + esc(from) + '</b> invites you to a private Blinker Checkpoint. One guest. No plus ones, no excuses. You ' + (params.gate === 'pixels' ? 'solved Pixel Post' : 'finished Catnap') + ' and unlocked this invitation.</p>' +
      '<div class="result-actions"><button type="button" class="btn primary" id="frogAccept">Accept invitation</button><a class="btn alt" href="#/home">Open Blinker Hub</a></div>' +
      '<p class="result-sub">This invitation stays open in this browser for this link.</p></div>';
    $('#frogAccept').addEventListener('click', function () {
      writeFlag(gateKey(params, ':accepted'));
      renderCheckpointInvite(params, true);
      toast('Invitation accepted.');
    });
  }

  function renderPixelGate(params) {
    var token = view.token;
    appEl.innerHTML = '<section class="panel pixel-gate" aria-label="Pixel Post checkpoint">' +
      '<div class="kicker">Blinker Checkpoint · Locked</div>' +
      '<h1>Pixel Post</h1><p class="pixel-to">For <b>' + esc(params.to || 'Friend') +
      '</b> from <b>' + esc(params.from || 'a friend') + '</b></p>' +
      '<div id="pixelGame">Loading pictures...</div>' +
      '<p class="pixel-credit">League of Legends champions and artwork belong to Riot Games. Fan made, not affiliated.</p></section>';
    var host = $('#pixelGame');
    import('./pixels/gate.js').then(function (gate) {
      if (token !== view.token) return;
      var stop = gate.mountPixelGate(host, function () {
        if (token !== view.token) return;
        writeFlag(gateKey(params, ':open'));
        renderCheckpointInvite(params, false);
        window.scrollTo(0, 0);
        appEl.focus({ preventScroll: true });
      });
      view.cleanups.push(stop);
    }).catch(function () {
      host.textContent = 'Could not load Pixel Post. Refresh to try again.';
    });
  }

  function renderSlotGate(params) {
    var token = view.token;
    appEl.innerHTML = '<div id="slotsGate">Loading the reels...</div>';
    var host = $('#slotsGate');
    import('./slots/gate.js').then(function (gate) {
      if (token !== view.token) return;
      var query = checkpointQuery();
      var stop = gate.mountSlots(host, {
        to: params.to || 'Friend', from: params.from || 'a friend',
        when: C.cleanName(query.get('when'), 80), msg: C.cleanName(query.get('msg'), 180),
        esc: esc, reduce: reduce,
        unlocked: readFlag(gateKey(params, ':open')), accepted: readFlag(gateKey(params, ':accepted')),
        unlock: function () { writeFlag(gateKey(params, ':open')); },
        accept: function () { writeFlag(gateKey(params, ':accepted')); }
      });
      view.cleanups.push(stop);
    }).catch(function () {
      host.textContent = 'Could not load the slot machine. Refresh to try again.';
    });
  }

  function renderCheckpointGate(params) {
    if (params.gate === 'slots') { renderSlotGate(params); return; }
    if (readFlag(gateKey(params, ':accepted'))) { renderCheckpointInvite(params, true); return; }
    if (readFlag(gateKey(params, ':open'))) { renderCheckpointInvite(params, false); return; }
    if (params.gate === 'pixels') { renderPixelGate(params); return; }
    var to = params.to || 'Friend', from = params.from || 'a friend';
    var viewToken = view.token;
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Blinker Checkpoint · Frog gate</div><h1>Finish Catnap to open it.</h1><p>' + esc(from) + ' invites ' + esc(to) + '. Catch fireflies and paint Catnap with 16 drops. One screen, one or two frogs. The invitation opens when the painting is done.</p></div>' +
      '<div class="panel gate-frog-panel" id="gateCard">' +
        '<div class="gate-frog-head"><div><div class="kicker">Gate locked</div><h2>Frog &amp; Palette</h2></div><div class="gate-progress" id="gateProgress" data-gate-progress>Loading Catnap...</div></div>' +
        coopLobbyHtml('gate') +
        '<iframe class="gate-frog-frame" id="gateFrame" src="../frog/" title="Frog and Palette gate" allow="autoplay"></iframe>' +
        '<p class="small muted" id="gateNote" style="margin-top:10px">Finish all 16 drops to unlock the invitation. The game runs only on this device. Reset on reopen starts a clean run.</p>' +
      '</div>';
    var frame = $('#gateFrame'), progressEl = $('#gateProgress'), noteEl = $('#gateNote');
    var done = false, sentReset = false, revealTimer = 0, coopCode = '';
    function openCoop(code) {
      coopCode = String(code || '').toUpperCase();
      if (!/^[A-Z0-9]{4}$/.test(coopCode)) return;
      frame.src = frogFrameUrl(coopCode);
      progressEl.textContent = 'Co-op room ' + coopCode;
      if (noteEl) noteEl.textContent = 'Co-op room ' + coopCode + '. Both frogs count toward the same 16 drops. The invitation opens when Catnap is done.';
    }
    bindCoopLobby(appEl, { gate: { onOpen: openCoop, onJoin: openCoop } });
    function sendReset() {
      if (!frame || !frame.contentWindow || coopCode) return;
      sentReset = true;
      try { frame.contentWindow.postMessage({ type: 'reset' }, '*'); } catch (e) {}
    }
    function stop() {
      window.removeEventListener('message', onMessage);
      if (frame) frame.removeEventListener('load', onLoad);
      if (revealTimer) { clearTimeout(revealTimer); revealTimer = 0; }
      var gold = document.getElementById('frogGold');
      if (gold && gold.parentNode) gold.parentNode.removeChild(gold);
    }
    function onLoad() {
      try { if (coopCode && String(frame.contentWindow.location.search || '').indexOf('room=') < 0) { coopCode = ''; sentReset = false; } } catch (e) {}
      if (!sentReset && !coopCode) sendReset();
    }
    function showInvite() {
      if (viewToken !== view.token) return;
      stop();
      renderCheckpointInvite(params, false);
    }
    function onMessage(e) {
      if (done || !frame || e.source !== frame.contentWindow) return;
      var d = e.data;
      if (!d || d.source !== 'blinker-frog') return;
      if (d.type === 'ready') {
        progressEl.textContent = coopCode ? 'Co-op room ' + coopCode + ' ready' : 'Catnap ready';
        if (!sentReset && !coopCode) sendReset();
      } else if (d.type === 'started') {
        progressEl.textContent = 'Run started';
      } else if (d.type === 'progress') {
        var n = Number(d.value) || 0, total = Number(d.total) || 16;
        progressEl.textContent = (coopCode ? 'Room ' + coopCode + ': ' : '') + n + ' / ' + total + ' drops';
        if (noteEl) noteEl.textContent = n >= total ? 'Catnap is complete.' : coopCode ? 'Co-op room ' + coopCode + '. Both frogs count toward the same 16 drops. The invitation opens when Catnap is done.' : 'Finish all 16 drops to unlock the invitation. One or two frogs on this screen.';
      } else if (d.type === 'reset') {
        progressEl.textContent = '0 / 16 drops';
      } else if (d.type === 'finished') {
        var v = d.value;
        if (!v || v.completed !== true) return;
        done = true;
        writeFlag(gateKey(params, ':open'));
        progressEl.textContent = 'Catnap complete';
        if (reduce) { showInvite(); return; }
        progressEl.textContent = 'Invitation unlocked';
        if (noteEl) noteEl.textContent = 'You finished Catnap in ' + (Math.max(0, Math.round(Number(v.timeMs) || 0)) / 1000).toFixed(2) + ' s.';
        var gateCard = document.getElementById('gateCard');
        if (gateCard) gateCard.style.visibility = 'hidden';
        showGoldUnlock();
        revealTimer = setTimeout(showInvite, 1800);
      }
    }
    frame.addEventListener('load', onLoad);
    window.addEventListener('message', onMessage);
    view.cleanups.push(stop);
  }

  /* ---------- Live versus game controller ---------- */
  function versusScoreLabel(gameId, score) {
    score = Math.max(0, Math.floor(Number(score) || 0));
    return score + (gameId === 'egg' ? ' coins' : ' pts');
  }
  function versusProgressText(gameId, m) {
    if (!m) return '0';
    if (gameId === 'egg') return String(Math.floor(Number(m.score) || 0)) + ' coins' + (m.eggs != null ? ' · ' + Math.floor(Number(m.eggs) || 0) + ' eggs' : '');
    if (gameId === 'beat') {
      var t = Math.floor(Number(m.score) || 0) + ' pts';
      if (m.progress != null) t += ' · ' + Math.floor(Number(m.progress) || 0) + (m.total ? '/' + m.total : '') + ' notes';
      if (m.extra && m.extra.accuracy != null) t += ' · ' + m.extra.accuracy + '%';
      return t;
    }
    if (gameId === 'wisp') return Math.floor(Number(m.score) || 0) + ' points';
    return Math.floor(Number(m.score) || 0) + ' pts';
  }
  function versusExtraLine(gameId, p) {
    var e = (p && p.extra) || {};
    if (gameId === 'egg') {
      var bits = [];
      if (e.opened != null) bits.push(e.opened + ' eggs');
      if (e.golden != null) bits.push(e.golden + ' golden');
      return bits.join(' · ');
    }
    if (gameId === 'beat') {
      var b = [];
      if (e.accuracy != null) b.push(e.accuracy + '% accuracy');
      if (e.combo != null) b.push('combo ' + e.combo);
      if (e.perfect != null) b.push(e.perfect + ' perfect');
      if (e.miss != null) b.push(e.miss + ' misses');
      return b.join(' · ');
    }
    if (gameId === 'wisp' && e.caught != null) return e.caught + ' caught';
    return '';
  }
  function startVersusGame(g, wrap, code, statusEl) {
    var token = view.token;
    var ws = null, closedByUs = false, phase = 'connecting', you = -1, players = [], seed = 0, songId = '', round = 0;
    var gameCtl = null, finishSent = false, lastSend = 0, myProg = null, oppProg = null, runKey = '';
    var countdownTimer = 0, countdownEndsAt = 0;
    var meName = auth.user ? auth.user.name : (C.cleanName(state.profile.name) || 'Player');
    var meHandle = auth.user ? auth.user.handle : '';

    function wsSend(obj) { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); } catch (e) {} }
    function clearCountdown() { if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = 0; } }
    function destroyGame() { if (gameCtl) { try { gameCtl.destroy(); } catch (e) {} gameCtl = null; } runKey = ''; }
    function playerName(seat) {
      for (var i = 0; i < players.length; i++) if (players[i].seat === seat) return players[i].name;
      return seat === you ? meName : 'Opponent';
    }
    function oppSeat() { return you === 0 ? 1 : 0; }
    function chipsHtml() {
      return players.filter(function (p) { return p.connected !== false; }).map(function (p) {
        return '<span class="chip' + (p.seat === you ? ' cy' : '') + '">' + esc(p.name) + (p.seat === you ? ' (you)' : '') + '</span>';
      }).join('');
    }
    function ensureHud() {
      if (!statusEl) return;
      if (!$('[data-vs-hud]', statusEl)) {
        statusEl.innerHTML = '<div class="versus-hud" data-vs-hud>' +
          '<div class="vs-hud-side"><span>You</span><b data-vs-my>0</b></div>' +
          '<div class="vs-hud-side opp"><span data-vs-opp-name>Opponent</span><b data-vs-opp>0</b><small data-vs-opp-sub></small></div></div>';
      }
      var nameEl = $('[data-vs-opp-name]', statusEl);
      if (nameEl) nameEl.textContent = playerName(oppSeat());
    }
    function updateHud() {
      ensureHud();
      var myEl = $('[data-vs-my]', statusEl), oppEl = $('[data-vs-opp]', statusEl), subEl = $('[data-vs-opp-sub]', statusEl);
      if (myEl) myEl.textContent = myProg ? versusProgressText(g.id, myProg) : '0';
      if (oppEl) oppEl.textContent = oppProg ? versusProgressText(g.id, oppProg) : '0';
      if (subEl) subEl.textContent = oppProg ? (oppProg.finished ? 'finished' : '') : 'waiting for progress';
    }
    function renderWaiting() {
      clearCountdown(); statusEl.innerHTML = '';
      wrap.innerHTML = '<div class="result-card panel versus-wait"><div class="kicker">Live versus · ' + esc(g.name) + '</div><h2>Room ' + esc(code) + '</h2>' +
        '<p class="result-sub">Waiting for a friend to join. Share room code <b>' + esc(code) + '</b> or copy the room link above.</p>' +
        '<div class="chips" style="justify-content:center;margin-top:12px">' + chipsHtml() + '</div>' +
        '<p class="small muted" style="margin-top:10px">Both players get the same run and a shared countdown when your friend joins.</p></div>';
    }
    function renderCountdown(ms) {
      clearCountdown(); statusEl.innerHTML = '';
      wrap.innerHTML = '<div class="result-card panel versus-count"><div class="kicker">Room ' + esc(code) + ' · ' + esc(g.name) + '</div><div class="vs-count-num" data-vs-count>3</div>' +
        '<p class="result-sub">Both players are in. Same run starts together.</p><div class="chips" style="justify-content:center;margin-top:10px">' + chipsHtml() + '</div></div>';
      countdownEndsAt = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + Math.max(0, Number(ms) || 0);
      function paint() {
        var el = $('[data-vs-count]', wrap); if (!el) return;
        var left = countdownEndsAt - (typeof performance !== 'undefined' ? performance.now() : Date.now());
        el.textContent = left > 0 ? String(Math.max(1, Math.ceil(left / 1000))) : 'GO';
      }
      paint();
      countdownTimer = setInterval(paint, 60);
    }
    function sendProgress(p) {
      if (phase !== 'playing' || finishSent) return;
      var now = Date.now();
      if (now - lastSend < 90) return;
      lastSend = now;
      wsSend({ type: 'progress', score: Math.floor(Number(p.score) || 0), progress: Math.floor(Number(p.progress) || 0), eggs: Math.floor(Number(p.eggs) || 0), extra: p.extra || null });
    }
    function onLocalProgress(p) {
      if (phase !== 'playing' || finishSent) return;
      myProg = p; updateHud(); sendProgress(p);
    }
    function onLocalFinish(result) {
      if (finishSent) return;
      finishSent = true;
      var ex = result.extra || {};
      myProg = { score: result.score, progress: ex.opened != null ? ex.opened : (ex.hits != null ? ex.hits : result.score), eggs: ex.opened, extra: ex };
      if (g.id === 'beat' && ex.songId) {
        C.beatBestUpdate(state, ex.songId, result.score);
        persist(); updateShell();
      }
      updateHud();
      var extra = {};
      if (g.id === 'egg') extra = { golden: ex.golden || 0, opened: ex.opened || 0 };
      else if (g.id === 'beat') extra = { songId: ex.songId, accuracy: ex.accuracy, combo: ex.combo, perfect: ex.perfect, great: ex.great, good: ex.good, miss: ex.miss, total: ex.total };
      else if (g.id === 'wisp') extra = { caught: result.score };
      wsSend({ type: 'finish', score: Math.floor(Number(result.score) || 0), extra: extra });
    }
    function startRun(runSeed, runSongId) {
      if (token !== view.token) return;
      var key = round + ':' + runSeed;
      if (runKey === key && gameCtl) return;
      clearCountdown(); destroyGame(); statusEl.innerHTML = '';
      wrap.innerHTML = '';
      finishSent = false; lastSend = 0; myProg = { score: 0, progress: 0 }; oppProg = null;
      runKey = key; seed = runSeed; songId = runSongId || songId;
      var opts = { seed: runSeed || 1, reduce: reduce, autoStart: true, onProgress: onLocalProgress, onFinish: onLocalFinish };
      Object.assign(opts, gameCosmetics(g.id));
      if (g.id === 'beat') Object.assign(opts, beatPlayOpts({ songId: songId || (C.BEAT_SONGS[0] && C.BEAT_SONGS[0].id) }));
      phase = 'playing';
      updateHud();
      gameCtl = G.mountGame(wrap, g.id, opts);
      if (!gameCtl) showError('This game could not start.');
    }
    function showResult(r) {
      if (!r || token !== view.token) return;
      if (phase === 'left' || phase === 'error') return;
      phase = 'finished'; clearCountdown(); destroyGame(); statusEl.innerHTML = '';
      var list = Array.isArray(r.players) ? r.players : [];
      var winner = r.winner;
      var heading = winner === 'tie' ? 'Draw!' : esc((list[winner] && list[winner].name) || 'Winner') + ' wins!';
      var rows = list.map(function (p) {
        var extra = versusExtraLine(g.id, p);
        return '<div class="vs-result-row' + (winner === p.seat ? ' win' : '') + '"><div class="vs-result-name"><span>' + esc(p.name) + '</span>' + (winner === p.seat ? '<span class="tag done">Winner</span>' : '') + '</div>' +
          '<b>' + esc(versusScoreLabel(g.id, p.score)) + '</b>' + (extra ? '<small>' + esc(extra) + '</small>' : '') + '</div>';
      }).join('');
      wrap.innerHTML = '<div class="result-card panel versus-result" data-result-at="' + esc(String(r.at || '')) + '">' + petAvatar() +
        '<div class="kicker">Live versus · ' + esc(g.name) + ' · Room ' + esc(code) + '</div>' +
        '<h2 class="vs-winner">' + heading + '</h2>' +
        '<div class="vs-result-list">' + rows + '</div>' +
        '<p class="result-sub">Same run, same countdown. Both players see this result.</p>' +
        '<div class="result-actions"><button type="button" class="btn primary" data-vs-rematch>Play again</button><button type="button" class="btn alt" data-vs-solo>Play solo</button><a class="btn ghost" href="#/arcade">Back to Arcade</a></div></div>';
      var rematch = $('[data-vs-rematch]', wrap);
      if (rematch) rematch.addEventListener('click', function () { rematch.disabled = true; rematch.textContent = 'Starting again...'; wsSend({ type: 'rematch' }); });
      var solo = $('[data-vs-solo]', wrap);
      if (solo) solo.addEventListener('click', function () { navigate('#/arcade/' + g.id); });
    }
    function showLeftNotice(name) {
      if (phase === 'left' || phase === 'finished' || phase === 'error') return;
      phase = 'left'; clearCountdown(); destroyGame(); statusEl.innerHTML = '';
      wrap.innerHTML = '<div class="result-card panel versus-left"><div class="kicker">Live versus · Room ' + esc(code) + '</div><h2>' + esc(name || 'Your friend') + ' left the room.</h2>' +
        '<p class="result-sub">The match stopped. Play solo, or start a new room from the arcade.</p>' +
        '<div class="result-actions"><button type="button" class="btn primary" data-vs-solo>Play solo</button><a class="btn alt" href="#/arcade">Back to Arcade</a></div></div>';
      var solo = $('[data-vs-solo]', wrap);
      if (solo) solo.addEventListener('click', function () { navigate('#/arcade/' + g.id); });
    }
    function showError(msg) {
      if (phase === 'finished' || phase === 'left' || phase === 'error') return;
      phase = 'error'; clearCountdown(); destroyGame(); statusEl.innerHTML = '';
      wrap.innerHTML = '<div class="result-card panel versus-left"><div class="kicker">Live versus · Room ' + esc(code) + '</div><h2>Room not available.</h2>' +
        '<p class="result-sub">' + esc(msg || 'The room closed.') + '</p>' +
        '<div class="result-actions"><button type="button" class="btn primary" data-vs-solo>Play solo</button><a class="btn alt" href="#/arcade">Back to Arcade</a></div></div>';
      var solo = $('[data-vs-solo]', wrap);
      if (solo) solo.addEventListener('click', function () { navigate('#/arcade/' + g.id); });
    }

    wrap.innerHTML = '<div class="result-card panel versus-wait"><div class="kicker">Live versus</div><h2>Room ' + esc(code) + '</h2><p class="result-sub">Connecting to the room...</p></div>';
    var proto = location.protocol === 'https:' ? 'wss://' : 'ws://';
    var qs = new URLSearchParams({ room: code, pid: playerPid(), name: meName, handle: meHandle }).toString();
    try { ws = new WebSocket(proto + location.host + '/ws/versus?' + qs); }
    catch (e) { showError('Could not open the live room on this page.'); return; }

    ws.addEventListener('message', function (ev) {
      if (closedByUs || token !== view.token) return;
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || typeof m !== 'object') return;
      if (m.type === 'state') {
        if (phase === 'left' || phase === 'error') return;
        you = typeof m.you === 'number' ? m.you : you;
        players = m.players || [];
        seed = m.seed || seed; songId = m.songId || songId; round = m.round || round;
        if (m.phase === 'waiting') {
          if (phase !== 'waiting' || !wrap.querySelector('.versus-wait')) { phase = 'waiting'; renderWaiting(); }
        } else if (m.phase === 'countdown') {
          if (phase !== 'countdown') { phase = 'countdown'; renderCountdown(m.countdownMs); }
        } else if (m.phase === 'playing') {
          if (phase !== 'playing' || !gameCtl) startRun(m.seed, m.songId);
        } else if (m.phase === 'finished' && m.result && phase !== 'finished') {
          showResult(m.result);
        }
      } else if (m.type === 'countdown') {
        if (phase === 'left' || phase === 'error') return;
        phase = 'countdown'; seed = m.seed; songId = m.songId; round = m.round || round;
        finishSent = false; myProg = null; oppProg = null;
        renderCountdown(m.countdownMs);
      } else if (m.type === 'start') {
        if (phase === 'left' || phase === 'error') return;
        seed = m.seed; songId = m.songId; round = m.round || round;
        startRun(m.seed, m.songId);
      } else if (m.type === 'progress') {
        if (m.seat === you) return;
        if (phase !== 'playing') return;
        oppProg = m;
        for (var i = 0; i < players.length; i++) if (players[i].seat === m.seat) { players[i].score = m.score; players[i].progress = m.progress; }
        updateHud();
      } else if (m.type === 'finished') {
        if (m.seat === you) return;
        if (phase !== 'playing') return;
        for (var j = 0; j < players.length; j++) if (players[j].seat === m.seat) { players[j].score = m.score; players[j].finished = true; }
        oppProg = Object.assign({}, oppProg || {}, { score: m.score, progress: oppProg ? oppProg.progress : 0, finished: true });
        updateHud();
      } else if (m.type === 'result') {
        showResult(m);
      } else if (m.type === 'left') {
        if (m.seat === you) return;
        if (phase === 'waiting' || phase === 'countdown' || phase === 'playing') showLeftNotice(m.name);
      }
    });
    ws.addEventListener('close', function (ev) {
      if (closedByUs || token !== view.token) return;
      if (phase === 'finished' || phase === 'left' || phase === 'error') return;
      showError(ev.reason || 'The room closed.');
    });
    view.cleanups.push(function () {
      closedByUs = true; clearCountdown(); destroyGame();
      try { if (ws) ws.close(); } catch (e) {}
    });
  }

  /* ---------- Arcade ---------- */
  function renderArcade() {
    var cards = C.GAMES.map(function (g) {
      var owned = C.itemOwned(state, 'game:' + g.id);
      var best = state.best[g.id] || 0;
      return '<article class="game-card' + (owned ? '' : ' locked') + '" style="--accent:' + g.accent + '">' +
        '<div class="gc-top"><span class="gc-ico" aria-hidden="true">' + (g.id === 'egg' ? '◉' : g.id === 'beat' ? '◎' : g.id === 'wisp' ? '✦' : g.id === 'frog' ? '◈' : '❖') + '</span><span class="tag">' + esc(g.length) + '</span></div>' +
        '<div><div class="gc-title">' + esc(g.name) + '</div><p class="gc-desc">' + esc(g.blurb) + '</p></div>' +
        '<div class="gc-meta"><span>' + (owned ? 'Best <b class="gc-best">' + (best ? esc(C.formatResultValue(g.mode, best, g.mode === 'score')) : 'none yet') : 'Locked') + '</b></span>' + (owned ? '' : '<span>✦ ' + g.price + '</span>') + '</div>' +
        (owned ? '<a class="btn small primary" href="#/arcade/' + g.id + '">Play ' + esc(g.name) + '</a>' : '<a class="btn small alt" href="#/upgrades">' + icon('lock') + ' Unlock for ' + g.price + ' tokens</a>') +
        (g.id === 'frog' && owned ? coopLobbyHtml('arcade') : '') +
        ((g.id === 'egg' || g.id === 'beat' || g.id === 'wisp') && owned ? versusLobbyHtml('arcade-' + g.id, g.id) : '') +
        '</article>';
    }).join('');
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Arcade</div><h1>Small games.<br>Big bragging rights.</h1><p>Every game takes 10 to 45 seconds. Solo runs pay tokens. Live versus puts you and a friend in one room with the same run and one countdown. Challenge links still work for sending a run to beat later.</p></div>' +
      '<div class="game-grid">' + cards + '</div>' +
      '<p class="home-note">Egg Blinker gates in checkpoint links are unchanged and still use the old page. Frog &amp; Palette opens the full Catnap slice and saves your best time. Play with a friend opens a live room on the local server. The arcade is a separate solo, challenge and versus version.</p>';
    if (C.itemOwned(state, 'game:frog')) bindCoopLobby(appEl, {});
    bindVersusLobby(appEl, {});
  }

  function renderGame(route) {
    var g = C.GAME_BY_ID[route.param];
    if (!g) { navigate('#/arcade'); return; }
    if (!C.itemOwned(state, 'game:' + g.id)) {
      appEl.innerHTML = '<a class="back-link" href="#/arcade">← Arcade</a><div class="panel" style="text-align:center"><div class="kicker">Locked game</div><h2>' + esc(g.name) + '</h2><p class="lead" style="margin:8px auto 0">' + esc(g.blurb) + '</p><div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/upgrades">Unlock in Upgrades for ' + g.price + ' tokens</a><a class="btn alt" href="#/arcade">Back to Arcade</a></div></div>';
      return;
    }
    var coopCode = g.id === 'frog' && route.query && /^[A-Za-z0-9]{4}$/.test(String(route.query.room || '')) ? String(route.query.room).toUpperCase() : '';
    var versusCode = VERSUS_GAMES.indexOf(g.id) >= 0 && route.query && /^[A-Za-z0-9]{4}$/.test(String(route.query.room || '')) ? String(route.query.room).toUpperCase() : '';
    var coopBanner = coopCode ? '<div class="coop-lobby coop-live" data-coop="live"><div class="coop-head"><div><div class="kicker">Live co-op</div><b>Room ' + esc(coopCode) + '</b></div><span class="coop-sub">Both frogs count toward the same 16 drops.</span></div><input class="coop-link" id="coopLiveLink" readonly aria-label="Co-op room link" value="' + esc(frogCoopUrl(coopCode)) + '"><div class="btn-row"><button type="button" class="btn small alt" id="coopLiveCopy">Copy link</button></div></div>' : '';
    var versusBanner = versusCode ? '<div class="coop-lobby coop-live versus-live"><div class="coop-head"><div><div class="kicker">Live versus</div><b>Room ' + esc(versusCode) + '</b></div><span class="coop-sub">Same run, same countdown, one winner.</span></div><input class="coop-link" id="vsLiveLink" readonly aria-label="Versus room link" value="' + esc(versusUrl(g.id, versusCode)) + '"><div class="btn-row"><button type="button" class="btn small alt" id="vsLiveCopy">Copy link</button></div></div>' : '';
    appEl.innerHTML = '<a class="back-link" href="#/arcade">← Arcade</a>' + coopBanner + versusBanner +
      (versusCode ? '<div id="vsStatus" class="vs-status"></div>' : '') +
      '<div class="run-wrap" id="runWrap"></div>';
    if (coopCode) {
      var lc = $('#coopLiveCopy');
      if (lc) lc.addEventListener('click', function () { copyWithButton(lc, frogCoopUrl(coopCode), 'Link copied'); });
    }
    if (versusCode) {
      var vlc = $('#vsLiveCopy');
      if (vlc) vlc.addEventListener('click', function () { copyWithButton(vlc, versusUrl(g.id, versusCode), 'Link copied'); });
      startVersusGame(g, $('#runWrap'), versusCode, $('#vsStatus'));
      return;
    }
    startSoloGame(g, $('#runWrap'), coopCode ? { coop: { code: coopCode, name: auth.user ? auth.user.name : (state.profile.name || ''), handle: auth.user ? auth.user.handle : '' } } : null);
  }

  function gameCosmetics(gameId) {
    var cosm = state.cosmetics || {};
    var gt = (cosm.gameThemes && cosm.gameThemes[gameId]) || C.DEFAULT_GAME_THEMES[gameId] || '';
    return { gameTheme: gt, eggTheme: cosm.eggTheme || 'sunny', eggHat: cosm.eggHat || 'none' };
  }
  function startSoloGame(g, wrap, extra) {
    var seed = seed32();
    var opts = {
      seed: seed, reduce: reduce,
      onFinish: function (result) { finishSoloGame(g, result, wrap); }
    };
    Object.assign(opts, gameCosmetics(g.id));
    if (g.id === 'beat') Object.assign(opts, beatPlayOpts());
    if (extra && extra.coop) opts.coop = extra.coop;
    var ctl = G.mountGame(wrap, g.id, opts);
    if (!ctl) navigate('#/arcade');
  }
  function finishSoloGame(g, result, wrap) {
    var rec = C.recordSoloGame(state, g.id, result.score, C.dateKey(), result.extra || {});
    if (!rec.ok) { toast(rec.error || 'That run could not be saved.'); navigate('#/arcade'); return; }
    var badges = rec.badges || [];
    var beatSong = null;
    if (g.id === 'beat' && result.extra && result.extra.songId) beatSong = C.beatBestUpdate(state, result.extra.songId, result.score);
    persist(); updateShell(); announce(rec.awards, badges);
    var timeMode = g.mode === 'time';
    var extra = '';
    if (g.id === 'egg' && result.extra && result.extra.golden) extra = '<p class="result-sub">You opened ' + result.extra.golden + (result.extra.golden === 1 ? ' golden egg' : ' golden eggs') + ' and ' + result.extra.opened + ' eggs in all.</p>';
    if (g.id === 'beat' && result.extra) {
      var be = result.extra;
      extra = '<p class="result-sub">' + esc(be.songTitle || 'Song') + ' · Accuracy ' + esc(String(be.accuracy)) + '% · Max combo ' + esc(String(be.combo)) + ' · ' + esc(String(be.hits)) + ' hits, ' + esc(String(be.miss)) + ' misses.</p>' +
        (beatSong ? '<p class="result-sub">Best for this song: <b>' + esc(String(beatSong.best)) + ' pts</b>' + (beatSong.newBest ? ' · New song best!' : '') + '</p>' : '');
    }
    if (g.id === 'frog' && result.extra) extra = '<p class="result-sub">Catnap finished with ' + (result.extra.players === 2 ? 'two frogs' : 'one frog') + '.</p>';
    if (g.id === 'echo' && result.extra) extra = '<p class="result-sub">Rounds cleared: ' + result.extra.rounds + ' of 8. Lives left: ' + result.extra.lives + '.</p>';
    wrap.innerHTML = '<div class="result-card panel">' + petAvatar() +
      '<div class="kicker">' + esc(g.name) + ' · solo run</div>' +
      '<div class="result-big">' + (timeMode ? esc((result.score / 1000).toFixed(2)) + ' <em>s</em>' : esc(String(result.score)) + ' <em>pts</em>') + '</div>' +
      '<p class="result-sub">' + (rec.newBest ? (timeMode ? 'New best time. ' : 'New best score. ') : '') + 'Best: <b>' + esc(C.formatResultValue(g.mode, rec.best, g.mode === 'score')) + '</b></p>' + extra +
      '<div class="award-list">' + awardChips(rec.awards, badges) + '</div>' +
      '<div class="result-actions"><button type="button" class="btn primary" id="replayBtn">Play again</button><a class="btn alt" href="#/arcade">Back to Arcade</a><a class="btn ghost" href="#/challenges/new/game/' + g.id + '">Send as challenge</a></div>' +
      '</div>';
    $('#replayBtn').addEventListener('click', function () { render(); });
  }

  /* ---------- Solo dares ---------- */
  function renderDareSolo(route) {
    var dare = C.DARE_BY_ID[route.param];
    if (!dare) { navigate('#/wheel'); return; }
    if (dare.price > 0 && !C.itemOwned(state, 'dare:' + dare.id)) {
      appEl.innerHTML = '<a class="back-link" href="#/wheel">← Dare wheel</a><div class="panel" style="text-align:center"><div class="kicker">Locked dare</div><h2>' + esc(dare.name) + '</h2><p class="lead" style="margin:8px auto 0">' + esc(dare.text) + '</p><div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/upgrades">Unlock in Upgrades for ' + dare.price + ' tokens</a><a class="btn alt" href="#/wheel">Back to wheel</a></div></div>';
      return;
    }
    appEl.innerHTML = '<a class="back-link" href="#/wheel">← Dare wheel</a><div class="run-wrap" id="runWrap"></div>';
    startSoloDare(dare, $('#runWrap'));
  }
  function startSoloDare(dare, wrap) {
    var ctl = G.mountDare(wrap, dare.id, {
      reduce: reduce,
      onFinish: function (result) { finishSoloDare(dare, result, wrap); }
    });
    if (!ctl) navigate('#/wheel');
  }
  function finishSoloDare(dare, result, wrap) {
    var rec = C.recordSoloDare(state, dare.id, result.res, C.dateKey());
    if (!rec.ok) { toast(rec.error || 'That dare could not be saved.'); navigate('#/wheel'); return; }
    var badges = rec.badges || [];
    persist(); updateShell(); announce(rec.awards, badges);
    wrap.innerHTML = '<div class="result-card panel">' + petAvatar() +
      '<div class="kicker">Dare done</div><h2>' + esc(dare.name) + '</h2>' +
      '<div class="result-big">' + esc((result.res / 1000).toFixed(2)) + ' <em>s</em></div>' +
      '<p class="result-sub">' + esc(dare.text) + '</p>' +
      '<div class="award-list">' + awardChips(rec.awards, badges) + '</div>' +
      '<div class="result-actions"><button type="button" class="btn primary" id="dareAgain">Try again</button><a class="btn alt" href="#/wheel">Back to wheel</a><a class="btn ghost" href="#/challenges/new/dare/' + dare.id + '">Send as challenge</a></div>' +
      '</div>';
    $('#dareAgain').addEventListener('click', function () { render(); });
  }

  /* ---------- Dare wheel ---------- */
  function renderWheel() {
    var dares = C.unlockedDares(state);
    var n = dares.length, seg = 360 / n;
    var colors = ['#6a4cff', '#ff6f86', '#1fa89a', '#e08a2a', '#9b5cff', '#2f7fe0', '#d452ad', '#3f9c58'];
    var stops = dares.map(function (d, i) { return colors[i % colors.length] + ' ' + (i * seg).toFixed(2) + 'deg ' + ((i + 1) * seg).toFixed(2) + 'deg'; }).join(', ');
    var labels = dares.map(function (d, i) {
      var c = (i + 0.5) * seg;
      return '<span class="wheel-label" style="transform:rotate(' + c.toFixed(2) + 'deg) translateY(calc(var(--wheel-size,min(74vw,310px)) * -0.315)) rotate(' + (-c).toFixed(2) + 'deg)">' + esc(d.name) + '</span>';
    }).join('');
    var legend = dares.map(function (d) { return '<span class="chip">' + esc(d.name) + '</span>'; }).join('');
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Dare wheel</div><h1>Let the wheel choose.</h1><p>Roll a random blinker dare. Do it alone for tokens, or send it to a friend as a challenge. Spins are free. Only doing the dare earns tokens.</p></div>' +
      '<div class="wheel-wrap"><div class="wheel-stage" style="--wheel-size:min(74vw,310px)">' +
        '<div class="wheel-pointer" aria-hidden="true"></div>' +
        '<div class="wheel-disc" id="wheelDisc" aria-hidden="true" style="background:conic-gradient(' + stops + ')">' + labels + '</div>' +
        '<div class="wheel-center" aria-hidden="true">✦</div>' +
      '</div>' +
      '<button type="button" class="btn primary" id="rollBtn">Roll the wheel</button>' +
      '<div class="wheel-result" id="wheelResult" aria-live="polite"><div class="kicker">Ready</div><h3 id="wheelName">Press Roll</h3><p id="wheelText">The wheel picks one of the ' + n + ' dares you own.</p>' +
        '<div class="wheel-actions"><a class="btn primary small" id="wheelDo" hidden>Do it now</a><a class="btn alt small" id="wheelSend" hidden>Send as challenge</a></div></div>' +
      '<div class="wheel-legend">' + legend + '</div>' +
      '<p class="home-note">Dares are self-timed. For timed dares the lower time wins. For hold dares the longer hold wins, as long as both reach the minimum.</p>' +
      '</div>';
    var disc = $('#wheelDisc'), rollBtn = $('#rollBtn'), nameEl = $('#wheelName'), textEl = $('#wheelText');
    var doBtn = $('#wheelDo'), sendBtn = $('#wheelSend'), resultEl = $('#wheelResult');
    var rotation = 0, rolling = false, timer = 0;
    view.cleanups.push(function () { clearTimeout(timer); });
    function showResult(i) {
      var d = dares[i];
      var kicker = resultEl.querySelector('.kicker');
      if (kicker) kicker.textContent = 'The wheel picked';
      nameEl.textContent = d.name;
      textEl.textContent = d.text + (d.mode === 'hold' ? ' Longer hold wins. Minimum ' + (d.min / 1000).toFixed(0) + ' seconds.' : ' Fastest time wins.');
      doBtn.href = '#/dare/' + d.id; doBtn.hidden = false;
      sendBtn.href = '#/challenges/new/dare/' + d.id; sendBtn.hidden = false;
      rollBtn.disabled = false; rollBtn.textContent = 'Roll again';
      rolling = false;
    }
    rollBtn.addEventListener('click', function () {
      if (rolling) return;
      rolling = true; rollBtn.disabled = true; rollBtn.textContent = 'Rolling...';
      doBtn.hidden = true; sendBtn.hidden = true;
      var i = C.randomIndex(dares.length), center = (i + 0.5) * seg;
      var targetMod = (360 - center) % 360;
      if (reduce) {
        rotation = targetMod;
        disc.classList.remove('spin');
        disc.style.transform = 'rotate(' + rotation + 'deg)';
        showResult(i);
        return;
      }
      var currentMod = ((rotation % 360) + 360) % 360;
      var delta = (targetMod - currentMod + 360) % 360;
      rotation += 360 * 5 + delta;
      disc.classList.remove('spin'); void disc.offsetWidth; disc.classList.add('spin');
      disc.style.transform = 'rotate(' + rotation + 'deg)';
      clearTimeout(timer);
      timer = setTimeout(function () { showResult(i); }, 2450);
    });
  }

  /* ---------- Challenges list ---------- */
  function renderChallenges(token) {
    var outs = Object.keys(state.outgoing).map(function (id) { return state.outgoing[id]; }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
    var incoming = Object.keys(state.incoming).map(function (id) { return state.incoming[id]; }).filter(function (r) { return r && r.at; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    var waits = outs.filter(function (o) { return o.status === 'waiting'; });
    var doneOuts = outs.filter(function (o) { return o.status === 'done'; });
    var html = '<div class="page-head"><div class="kicker">Challenges</div><h1>Play first.<br>Then send the link.</h1><p>Pick a game or a dare, put a stake on it, and play your run. Your result travels in the link. Your friend plays once, and this page names the winner, the loser and the forfeit.</p><div class="head-actions"><a class="btn primary" href="#/challenges/new">' + icon('swords') + ' New challenge</a><a class="btn alt" href="#/wheel">Roll the wheel</a></div></div>';

    html += '<div class="section-head"><h2>Waiting for a friend</h2><span class="small">' + (waits.length ? waits.length + (waits.length === 1 ? ' open' : ' open') : 'None') + '</span></div>';
    if (!waits.length) html += '<div class="empty">No challenge is waiting. Start one and share the link yourself. Nothing is public.</div>';
    else {
      html += '<div class="ch-list">' + waits.map(function (o) {
        var d = decodeFor(o.id), stake = d && d.ok ? C.stakeInfo(d.token.stake) : null;
        return '<article class="ch-card"><div class="ch-top"><div><div class="kicker">Waiting for ' + esc(o.opponent) + '</div><div class="ch-title">' + esc(o.title) + '</div>' +
          '<div class="ch-meta">Your result: <b>' + esc(statVal(o.id, 'a')) + '</b></div>' +
          '<div class="ch-meta">Stake: ' + esc(stake ? stake.label : 'Loser hits the blinker first') + '</div></div>' +
          '<span class="tag wait out-state" data-out-state="' + esc(o.id) + '">Live ping ready</span></div>' +
          '<div class="ch-actions"><button type="button" class="btn small alt" data-copy-token="' + esc(o.token) + '">' + icon('copy') + ' Copy link</button>' +
          '<a class="btn small ghost" href="' + esc(Net.topicUrl(o.id)) + '" target="_blank" rel="noopener noreferrer">Open ntfy topic</a></div>' +
          '<p class="small muted" style="margin-top:8px">A ping arrives while this hub is open. The winner is saved for your next visit. To get a phone push with the tab closed, follow that ntfy topic in the free ntfy app.</p></article>';
      }).join('') + '</div>';
    }

    var past = [];
    doneOuts.forEach(function (o) {
      var d = decodeFor(o.id), r = o.result || {}, stance = r.winner === 'a' ? 'You won' : r.winner === 'b' ? esc(o.opponent) + ' won' : 'Draw';
      var text = '';
      if (d && d.ok) text = r.b != null ? C.resultText(d.token, r.winner, r.b) : C.resultTextKnownWinner(d.token, r.winner);
      var mode = d && d.ok ? (d.token.kind === 'game' ? C.resultModeForGame(d.token.key) : C.resultModeForDare(d.token.key)) : 'score';
      past.push({ at: r.at || o.createdAt || 0, html: '<article class="ch-card"><div class="ch-top"><div><div class="kicker">You sent · ' + esc(o.opponent) + '</div><div class="ch-title">' + esc(o.title) + '</div>' +
        '<div class="ch-meta">' + esc(statVal(o.id, 'a')) + ' to ' + esc(statVal(o.id, 'b')) + (r.b == null ? ' (winner saved, exact score missing)' : '') + '</div></div><span class="tag done">' + stance + '</span></div>' +
        '<div class="ch-result">' + esc(text) + '</div>' + (o.result && o.result.source === 'abacus' && r.b == null ? '<p class="small muted" style="margin-top:6px">The ntfy ping did not arrive. The winner was read from the counter.</p>' : '') + '</article>' });
    });
    incoming.forEach(function (rec) {
      var d = C.decodeToken(rec.token); if (!d.ok) return;
      var stance = rec.winner === 'b' ? 'You won' : rec.winner === 'a' ? esc(d.token.from) + ' won' : 'Draw';
      past.push({ at: rec.at || 0, html: '<article class="ch-card"><div class="ch-top"><div><div class="kicker">Sent to you · ' + esc(d.token.from) + '</div><div class="ch-title">' + esc(C.titleFor(d.token.kind, d.token.key)) + '</div>' +
        '<div class="ch-meta">Their result: <b>' + esc(C.formatResultValue(d.token.kind === 'game' ? C.resultModeForGame(d.token.key) : C.resultModeForDare(d.token.key), d.token.res, d.token.kind === 'game')) + '</b> · Your result: <b>' + esc(C.formatResultValue(d.token.kind === 'game' ? C.resultModeForGame(d.token.key) : C.resultModeForDare(d.token.key), rec.myRes, d.token.kind === 'game')) + '</b></div></div><span class="tag done">' + stance + '</span></div>' +
        '<div class="ch-result">' + esc(C.resultText(d.token, rec.winner, rec.myRes)) + '</div></article>' });
    });
    past.sort(function (a, b) { return b.at - a.at; });
    html += '<div class="section-head"><h2>Past results</h2><span class="small">' + (past.length ? past.length : 'None yet') + '</span></div>';
    html += past.length ? '<div class="ch-list">' + past.map(function (p) { return p.html; }).join('') + '</div>' : '<div class="empty">Results appear here after a friend plays, or after you finish a link someone sent you.</div>';

    if (outs.length) {
      html += '<div class="paste-box"><h3>Got a result by message?</h3><p class="small muted">If the ping did not arrive, your friend can tap Copy result and send you a short code. Paste it here.</p>' +
        '<div class="paste-row"><input id="pasteResult" placeholder="bcduel:1:..." autocomplete="off" aria-label="Result code from your friend"><button type="button" class="btn small primary" id="pasteUse">Use result</button></div></div>';
    }
    appEl.innerHTML = html;
    if (token !== view.token) return;

    $all('[data-copy-token]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () { copyWithButton(btn, challengeUrl(btn.getAttribute('data-copy-token')), 'Copied'); });
    });
    var pasteBtn = $('#pasteUse');
    if (pasteBtn) pasteBtn.addEventListener('click', function () {
      var p = C.parseManualResult($('#pasteResult').value);
      if (!p) { toast('That does not look like a result code.'); return; }
      var res = handleSenderResult(p.id, p.b, 'manual');
      if (!res.ok) toast(res.error || 'That result could not be used.');
    });
  }

  /* ---------- Challenge composer ---------- */
  function optionsFor(kind) {
    if (kind === 'dare') return C.unlockedDares(state).map(function (d) { return { id: d.id, name: d.name + ' (' + (d.mode === 'hold' ? 'hold' : 'time') + ')' }; });
    return C.unlockedGames(state).map(function (g) { return { id: g.id, name: g.name + (g.mode === 'time' ? ' (fastest time)' : '') }; });
  }
  function renderComposer(route, token) {
    var kind = route.kind === 'dare' ? 'dare' : 'game';
    var opts = optionsFor(kind);
    var wanted = route.param;
    if (!wanted || !opts.some(function (o) { return o.id === wanted; })) wanted = opts[0].id;
    var stakes = C.STAKES.map(function (s) { return '<option value="' + s.id + '">' + esc(s.label) + '</option>'; }).join('');
    appEl.innerHTML = '<a class="back-link" href="#/challenges">← Challenges</a>' +
      '<div class="page-head"><div class="kicker">New challenge</div><h1>Pick it. Play it.<br>Send it.</h1><p>You play your run first. Its result goes into the link. Your friend opens the link on their phone and gets one official run.</p></div>' +
      '<form class="panel form" id="composeForm" novalidate>' +
        '<div class="two"><div class="field"><label for="cKind">Kind</label><select id="cKind"><option value="game">Game</option><option value="dare">Dare</option></select></div>' +
        '<div class="field"><label for="cItem">Game or dare</label><select id="cItem"></select></div></div>' +
        '<div class="field"><label for="cStake">Stake for the loser</label><select id="cStake">' + stakes + '</select></div>' +
        '<div class="two"><div class="field"><label for="cFrom">Your name</label><input id="cFrom" maxlength="24" autocomplete="off" placeholder="Sam" value="' + esc(state.profile.name) + '"></div>' +
        '<div class="field"><label for="cTo">Friend\'s name</label><input id="cTo" maxlength="24" autocomplete="off" placeholder="Ellie"></div></div>' +
        '<p class="form-note">No accounts. The link is the whole invitation, so send it only to your friend. A wheel stake is rolled now and fixed in the link, so you both see the same forfeit.</p>' +
        '<button class="btn primary" type="submit">' + icon('play') + ' Play my run</button>' +
      '</form>';
    var kindSel = $('#cKind'), itemSel = $('#cItem');
    kindSel.value = kind;
    function fillItems(wantedId) {
      var list = optionsFor(kindSel.value);
      itemSel.innerHTML = list.map(function (o) { return '<option value="' + o.id + '">' + esc(o.name) + '</option>'; }).join('');
      if (wantedId && list.some(function (o) { return o.id === wantedId; })) itemSel.value = wantedId;
    }
    fillItems(wanted);
    kindSel.addEventListener('change', function () { fillItems(''); });
    $('#composeForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var from = C.cleanName($('#cFrom').value), to = C.cleanName($('#cTo').value);
      if (!from) { toast('Add your name first.'); $('#cFrom').focus(); return; }
      if (!to) { toast('Add your friend\'s name first.'); $('#cTo').focus(); return; }
      if (from.toLowerCase() === to.toLowerCase()) { toast('Use your friend\'s name, not your own.'); $('#cTo').focus(); return; }
      var k = kindSel.value === 'dare' ? 'dare' : 'game';
      var key = itemSel.value;
      var stake = $('#cStake').value;
      if (stake === 'wheel') {
        var dares = C.unlockedDares(state);
        stake = dares[C.randomIndex(dares.length)].id;
      }
      var pending = { kind: k, key: key, stake: stake, from: from, to: to, seed: seed32() };
      state.profile.name = from;
      persist(); updateShell();
      renderComposerRun(pending);
    });
    if (token !== view.token) return;
  }

  function renderComposerRun(pending) {
    var title = C.titleFor(pending.kind, pending.key);
    var stake = C.stakeInfo(pending.stake);
    var mode = pending.kind === 'game' ? C.resultModeForGame(pending.key) : C.resultModeForDare(pending.key);
    appEl.innerHTML = '<a class="back-link" href="#/challenges">← Cancel and go back</a>' +
      '<div class="page-head"><div class="kicker">Your run · ' + esc(pending.to) + ' will try to beat it</div><h1>' + esc(title) + '</h1><p>' + esc(C.modeLabel(mode)) + '. Stake: ' + esc(stake ? stake.label : 'Loser hits the blinker first') + '.</p></div>' +
      '<div class="run-wrap" id="runWrap"></div>';
    var wrap = $('#runWrap');
    var onFinish = function (result) {
      var res = pending.kind === 'game' ? result.score : result.res;
      finishComposerRun(pending, res);
    };
    var popts = { seed: pending.seed, reduce: reduce, onFinish: onFinish };
    if (pending.kind === 'game') Object.assign(popts, gameCosmetics(pending.key));
    var ctl = pending.kind === 'game' ? G.mountGame(wrap, pending.key, popts) : G.mountDare(wrap, pending.key, { reduce: reduce, onFinish: onFinish });
    if (!ctl) navigate('#/challenges');
  }

  function finishComposerRun(pending, res) {
    var raw = { v: 1, id: C.randomId(), kind: pending.kind, key: pending.key, from: pending.from, to: pending.to, stake: pending.stake, res: Math.floor(res) };
    if (pending.kind === 'game') raw.seed = pending.seed >>> 0;
    var norm = C.normalizeToken(raw);
    if (!norm.ok) { toast(norm.error || 'That run could not be made into a challenge.'); return; }
    var tokenStr = C.encodeToken(norm.token);
    var awards = C.createChallengeAwards(state, norm.token.id, C.dateKey());
    state.outgoing[norm.token.id] = C.outgoingRecord(norm.token, tokenStr, nowMs());
    persist(); updateShell(); announce(awards.awards, awards.badges); syncOutSubscriptions();
    Net.incrementSent();
    var link = challengeUrl(tokenStr);
    var mode = pending.kind === 'game' ? C.resultModeForGame(pending.key) : C.resultModeForDare(pending.key);
    var title = C.titleFor(pending.kind, pending.key);
    var stake = C.stakeInfo(pending.stake);
    var yourResult = C.formatResultValue(mode, norm.token.res, mode === 'score');
    appEl.innerHTML = '<div class="result-card panel">' + petAvatar() +
      '<div class="kicker">Challenge ready</div><h1>Send it to ' + esc(pending.to) + '</h1>' +
      '<div class="result-big">' + esc(yourResult) + '</div>' +
      '<p class="result-sub">' + esc(title) + ' · ' + esc(C.modeLabel(mode)) + '. Your friend sees this result, plays one run, and the page names the winner. Stake: ' + esc(stake ? stake.label : 'the blinker goes first') + '.</p>' +
      '<div class="link-box"><input id="doneLink" readonly aria-label="Challenge link" value="' + esc(link) + '">' +
      '<div class="btn-row" style="justify-content:center"><button type="button" class="btn primary" id="doneCopy">' + icon('copy') + ' Copy link</button>' +
      '<button type="button" class="btn alt" id="doneShare"' + (navigator.share ? '' : ' hidden') + '>' + icon('share') + ' Share link</button>' +
      '<a class="btn ghost" href="#/challenges">Back to Challenges</a></div></div>' +
      '<p class="result-sub">Keep this hub open to get the ping. The winner is also saved so you see it on your next visit. If the ping fails, your friend can copy a result code for you to paste in Challenges. This counts as one of your three send bonuses today.</p>' +
      '</div>';
    $('#doneCopy').addEventListener('click', function () { copyWithButton(this, link, 'Copied'); });
    var shareBtn = $('#doneShare');
    if (shareBtn) shareBtn.addEventListener('click', function () {
      if (!navigator.share) return;
      navigator.share({ title: 'Blinker Checkpoint challenge', text: 'A Blinker challenge for you.', url: link }).catch(function () {});
    });
    $('#doneLink').addEventListener('focus', function () { this.select(); });
  }

  /* ---------- Incoming challenge ---------- */
  function invalidChallenge(message) {
    appEl.innerHTML = '<div class="panel" style="text-align:center"><div class="kicker">Challenge link</div><h2>This link did not work</h2><p class="lead" style="margin:8px auto 0">' + esc(message || 'This challenge link is not valid or is from a newer version.') + '</p><div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/home">Go to Blinker Hub</a><a class="btn alt" href="#/challenges">Challenges</a></div></div>';
  }
  function renderIncoming(route, token) {
    var dec = C.decodeToken(route.token);
    if (!dec.ok) { invalidChallenge(dec.error); return; }
    var t = dec.token;
    if (state.outgoing[t.id]) { renderOwnChallenge(t); return; }
    var rec = state.incoming[t.id];
    if (rec && rec.at) { renderIncomingResult(t, rec); return; }
    var mode = t.kind === 'game' ? C.resultModeForGame(t.key) : C.resultModeForDare(t.key);
    var stake = C.stakeInfo(t.stake);
    appEl.innerHTML = '<a class="back-link" href="#/challenges">← Challenges</a>' +
      '<div class="page-head"><div class="kicker">Challenge for ' + esc(t.to) + '</div><h1>' + esc(t.from) + ' challenges you</h1><p>One run counts. When you finish, this page compares both results, names who hits their blinker first, and sends the result to ' + esc(t.from) + '. No account needed.</p></div>' +
      '<div class="panel" style="margin-bottom:12px"><div class="challenge-facts">' +
        '<div class="fact"><span class="k\">Event</span><span class="v">' + esc(C.titleFor(t.kind, t.key)) + '</span></div>' +
        '<div class="fact"><span class="k">' + esc(t.from) + ' did</span><span class="v"><b>' + esc(C.formatResultValue(mode, t.res, mode === 'score')) + '</b></span></div>' +
        '<div class="fact"><span class="k">Rule</span><span class="v">' + esc(C.modeLabel(mode)) + '</span></div>' +
        '<div class="fact"><span class="k">Stake</span><span class="v">' + esc(stake ? stake.label : 'Loser hits the blinker first') + '</span></div>' +
      '</div></div>' +
      '<div class="run-wrap" id="runWrap"></div>';
    if (token !== view.token) return;
    var wrap = $('#runWrap');
    var onFinish = function (result) {
      var b = t.kind === 'game' ? result.score : result.res;
      finishIncoming(t, b);
    };
    var iopts = { seed: t.seed, reduce: reduce, onFinish: onFinish };
    if (t.kind === 'game') Object.assign(iopts, gameCosmetics(t.key));
    var ctl = t.kind === 'game' ? G.mountGame(wrap, t.key, iopts) : G.mountDare(wrap, t.key, { reduce: reduce, onFinish: onFinish });
    if (!ctl) navigate('#/challenges');
  }

  function renderOwnChallenge(t) {
    var o = state.outgoing[t.id];
    var link = challengeUrl(o.token);
    var done = o.status === 'done' && o.result;
    var text = '';
    if (done) text = o.result.b != null ? C.resultText(t, o.result.winner, o.result.b) : C.resultTextKnownWinner(t, o.result.winner);
    appEl.innerHTML = '<a class="back-link" href="#/challenges">← Challenges</a>' +
      '<div class="panel" style="text-align:center"><div class="kicker">Your own challenge</div><h2>' + esc(o.title) + '</h2>' +
      '<p class="lead" style="margin:8px auto 0">This is the challenge you sent. ' + (done ? esc(text) : 'Send this link to ' + esc(t.to) + '. This page will update when the result is in.') + '</p>' +
      (done ? '' : '<div class="link-box" style="text-align:left"><input readonly aria-label="Challenge link" value="' + esc(link) + '"><div class="btn-row" style="justify-content:center"><button type="button" class="btn small primary" id="ownCopy">' + icon('copy') + ' Copy link</button><a class="btn small alt" href="#/challenges">Back to Challenges</a></div></div>') +
      (done ? '<div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/challenges">Back to Challenges</a><a class="btn alt" href="#/home">Home</a></div>' : '') + '</div>';
    var cp = $('#ownCopy');
    if (cp) cp.addEventListener('click', function () { copyWithButton(this, link, 'Copied'); });
  }

  function finishIncoming(t, b) {
    var r = C.applyReceived(state, t, b, C.dateKey(), nowMs());
    if (!r.ok) { toast(r.error || 'That result could not be saved.'); return; }
    if (!r.already) { persist(); updateShell(); announce(r.awards, r.badges); Net.incrementFinished(); }
    render();
    if (!r.already) attemptPost(t.id);
  }

  function attemptPost(id) {
    var rec = state.incoming[id];
    if (!rec || posting[id]) { if (rec) updatePostingUi(rec); return Promise.resolve(); }
    if (rec.ntfyPosted && rec.abacusPosted) { updatePostingUi(rec); return Promise.resolve(); }
    posting[id] = true;
    updatePostingUi(rec);
    var jobs = [];
    if (!rec.ntfyPosted) {
      jobs.push(Net.postResult(id, rec.myRes).then(function (r) { if (r && r.ok) { rec.ntfyPosted = true; persist(); } return r; }));
    }
    if (!rec.abacusPosted) {
      jobs.push(Net.hitOutcome(id, rec.winner).then(function (r) { if (r && r.ok) { rec.abacusPosted = true; persist(); } return r; }));
    }
    return Promise.all(jobs).then(function () {
      posting[id] = false; persist(); updatePostingUi(rec); return rec;
    }, function () {
      posting[id] = false; updatePostingUi(rec); return rec;
    });
  }

  function updatePostingUi(rec) {
    var el = document.querySelector('[data-post-status]');
    if (!el) return;
    var live = state.incoming[rec.id] || rec;
    var both = !!(live.ntfyPosted && live.abacusPosted);
    var busy = !!posting[rec.id];
    var dec = C.decodeToken(live.token);
    var from = dec.ok ? dec.token.from : 'your friend';
    var txt = el.querySelector('[data-post-text]');
    var btn = el.querySelector('[data-retry-post]');
    if (!txt || !btn) return;
    if (both) txt.textContent = 'Result sent to ' + from + '. The winner is saved and the ping is on its way.';
    else if (busy) txt.textContent = 'Sending the result...';
    else if (live.ntfyPosted && !live.abacusPosted) txt.textContent = 'Ping sent to ' + from + '. The winner save did not go through yet.';
    else if (!live.ntfyPosted && live.abacusPosted) txt.textContent = 'Winner saved for ' + from + '. The ping did not send yet.';
    else txt.textContent = 'Not sent yet. You can copy the result code and send it to ' + from + ' yourself.';
    el.className = 'posting ' + (both ? 'ok' : (live.ntfyPosted || live.abacusPosted ? 'warn' : ''));
    btn.hidden = both;
    btn.disabled = busy;
    btn.textContent = busy ? 'Sending...' : 'Send result again';
  }

  function renderIncomingResult(t, rec) {
    var mode = t.kind === 'game' ? C.resultModeForGame(t.key) : C.resultModeForDare(t.key);
    var text = C.resultText(t, rec.winner, rec.myRes);
    var stance = rec.winner === 'b' ? 'You won' : rec.winner === 'a' ? esc(t.from) + ' won' : 'Draw';
    var awards = [{ amount: 15, reason: 'challenge-done' }];
    if (rec.winner === 'b') awards.push({ amount: 10, reason: 'challenge-win' });
    var manual = C.makeManualResult(t.id, rec.myRes);
    appEl.innerHTML = '<div class="result-card panel">' + petAvatar() +
      '<div class="kicker">Challenge result · ' + esc(t.from) + ' vs ' + esc(t.to) + '</div>' +
      '<h2>' + esc(C.titleFor(t.kind, t.key)) + '</h2>' +
      '<div class="result-big"><em>' + stance + '</em></div>' +
      '<p class="result-line">' + esc(text) + '</p>' +
      '<div class="challenge-facts" style="margin-top:14px"><div class="fact"><span class="k">' + esc(t.from) + ' did</span><span class="v">' + esc(C.formatResultValue(mode, t.res, mode === 'score')) + '</span></div>' +
      '<div class="fact"><span class="k">You did</span><span class="v">' + esc(C.formatResultValue(mode, rec.myRes, mode === 'score')) + '</span></div></div>' +
      '<div class="award-list">' + awardChips(awards, []) + '</div>' +
      '<div class="posting" data-post-status><span data-post-text></span><br><button type="button" class="btn small alt" data-retry-post hidden>Send result again</button></div>' +
      '<div class="result-actions"><button type="button" class="btn primary" id="copyResult">' + icon('copy') + ' Copy result</button><a class="btn alt" href="#/home">Home</a><a class="btn ghost" href="#/challenges">Challenges</a></div>' +
      '<p class="result-sub">This run is now your one official run for this challenge. Refresh shows this same result. The result code has no names, only the challenge id and your score.</p></div>';
    updatePostingUi(rec);
    $('#copyResult').addEventListener('click', function () { copyWithButton(this, manual, 'Result copied'); });
    var retry = $('[data-retry-post]');
    if (retry) retry.addEventListener('click', function () { attemptPost(rec.id).then(function () { updatePostingUi(state.incoming[rec.id] || rec); }); });
  }

  /* ---------- Upgrades ---------- */
  function pinSymbol(id) { return id === 'lucky' ? '★' : id === 'heart' ? '♥' : id === 'crown' ? '♛' : '·'; }
  function shopCard(kind, item) {
    var itemId = C.itemIdFor(kind, item.id);
    var owned = C.itemOwned(state, itemId);
    var equipped = (kind === 'theme' && state.equipped.theme === item.id) || (kind === 'look' && state.equipped.look === item.id) || (kind === 'pin' && state.equipped.pin === item.id);
    var visual = '';
    if (kind === 'theme') visual = '<div class="swatch theme-' + esc(item.id) + '"><i></i><i></i><i></i></div>';
    else if (kind === 'look') visual = '<div class="look-preview look-' + esc(item.id) + '">' + eyeSeal() + '</div>';
    else if (kind === 'pin') visual = '<div class="pin-preview"><span class="pin-dot">' + pinSymbol(item.id) + '</span></div>';
    else if (kind === 'dare') visual = '<div class="dare-swatch" style="--accent:' + esc(item.accent) + '">' + (item.mode === 'hold' ? 'Hold' : 'Time') + '</div>';
    else if (kind === 'game') visual = '<div class="dare-swatch" style="--accent:#ff9ecb">❖</div>';
    var desc = kind === 'dare' ? item.text : item.desc;
    var foot = '';
    if (kind === 'theme' || kind === 'look' || kind === 'pin') {
      if (equipped) foot = '<button type="button" class="btn small alt" disabled>Equipped</button>';
      else if (owned) foot = '<button type="button" class="btn small alt" data-equip="' + itemId + '">Equip</button>';
      else if (state.tokens >= item.price) foot = '<button type="button" class="btn small primary" data-buy="' + itemId + '">Buy</button>';
      else foot = '<button type="button" class="btn small alt" disabled>Need ' + (item.price - state.tokens) + ' more</button>';
    } else if (kind === 'game') {
      if (owned) foot = '<a class="btn small primary" href="#/arcade/echo">Play Echo</a>';
      else if (state.tokens >= item.price) foot = '<button type="button" class="btn small primary" data-buy="' + itemId + '">Buy</button>';
      else foot = '<button type="button" class="btn small alt" disabled>Need ' + (item.price - state.tokens) + ' more</button>';
    } else {
      if (owned) foot = '<span class="price owned">Unlocked</span>';
      else if (state.tokens >= item.price) foot = '<button type="button" class="btn small primary" data-buy="' + itemId + '">Buy</button>';
      else foot = '<button type="button" class="btn small alt" disabled>Need ' + (item.price - state.tokens) + ' more</button>';
    }
    var price = kind === 'game' && owned ? '' : '<span class="price' + (owned ? ' owned' : '') + '">' + (owned ? (kind === 'dare' ? '' : 'Owned') : '✦ ' + item.price) + '</span>';
    if (kind === 'game' && owned) price = '<span class="price owned">Unlocked</span>';
    return '<article class="shop-card' + (owned ? ' owned' : '') + (equipped ? ' equipped' : '') + '">' + visual +
      '<div><h3>' + esc(item.name) + '</h3><p class="shop-desc">' + esc(desc) + '</p></div>' +
      '<div class="shop-foot">' + price + foot + '</div></article>';
  }

  function renderUpgrades() {
    var themeCards = C.THEMES.map(function (t) { return shopCard('theme', t); }).join('');
    var lookCards = C.LOOKS.map(function (l) { return shopCard('look', l); }).join('');
    var pinCards = C.PINS.filter(function (p) { return p.price > 0; }).map(function (p) { return shopCard('pin', p); }).join('');
    var dareCards = C.DARES.filter(function (d) { return d.price > 0; }).map(function (d) { return shopCard('dare', d); }).join('');
    var gameCards = C.GAMES.filter(function (g) { return g.price > 0; }).map(function (g) { return shopCard('game', g); }).join('');
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Upgrades</div><h1>Spend your tokens.</h1><p>You have <b style="color:var(--gd)">✦ ' + C.formatTokens(state.tokens) + '</b> tokens. Everything here is cosmetic or a new way to play. No real money, no random paid items. Purchases stay in this browser.</p></div>' +
      '<a class="gacha-banner" href="#/gacha"><div class="gacha-banner-art">' + petArt('celest') + '</div><div><div class="kicker">Pet gacha</div><h3>Win a friend for your avatar.</h3><p class="small muted">Cosmetic pets for three slots: companion, hat or accessory, and profile buddy. First pull each day is free, then ✦ ' + C.GACHA.single + ' for one or ✦ ' + C.GACHA.ten + ' for ten. You own ' + Object.keys(state.pets.owned).length + ' of ' + C.PETS.length + '.</p></div><span class="btn small primary">Open gacha</span></a>' +
      '<div class="section-head"><h2>Themes</h2><span class="small">All stay dark</span></div><div class="shop-grid">' + themeCards + '</div>' +
      '<div class="section-head"><h2>Blinker looks</h2><span class="small">Your profile eye</span></div><div class="shop-grid">' + lookCards + '</div>' +
      '<div class="section-head"><h2>Profile pins</h2><span class="small">Small badge, big style</span></div><div class="shop-grid">' + pinCards + '</div>' +
      '<div class="section-head"><h2>New dares</h2><span class="small">Added to your wheel</span></div><div class="shop-grid">' + dareCards + '</div>' +
      '<div class="section-head"><h2>New game</h2><span class="small">Echo</span></div><div class="shop-grid">' + gameCards + '</div>' +
      '<p class="home-note">Themes, looks and pins change the hub only. Old checkpoint links and the New Year and Lulu pages keep their own look.</p>';
    $all('[data-buy]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () { buyItem(btn.getAttribute('data-buy')); });
    });
    $all('[data-equip]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () { equipItem(btn.getAttribute('data-equip')); });
    });
  }
  function buyItem(itemId) {
    var r = C.buy(state, itemId);
    if (!r.ok) {
      if (r.reason === 'tokens') toast('Need ' + r.missing + ' more tokens.');
      else toast('That item is already owned.');
      return;
    }
    if (r.item.kind === 'theme' || r.item.kind === 'look' || r.item.kind === 'pin') C.equip(state, r.item.kind, r.item.id);
    persist(); updateShell(); render();
    toast('Unlocked ' + r.item.item.name + (r.item.kind === 'dare' ? '. It is on your wheel now.' : r.item.kind === 'game' ? '. Echo is open in the Arcade.' : '.'));
  }
  function equipItem(itemId) {
    var found = C.findItem(itemId);
    if (!found) return;
    if (C.equip(state, found.kind, found.id)) {
      persist(); updateShell(); render(); toast('Equipped ' + found.item.name + '.');
    }
  }

  /* ---------- Pet gacha ---------- */
  function renderGacha(token) {
    var freeOk = C.petFreeAvailable(state, C.dateKey());
    var ownedCount = Object.keys(state.pets.owned).length;
    var odds = C.gachaOdds();
    var oddsHtml = odds.rarities.map(function (r) {
      var pets = odds.pets.filter(function (p) { return p.rarity === r.id; });
      return '<div class="odds-row r-' + r.id + '"><div class="odds-head"><b>' + esc(r.name) + '</b><span>' + (r.odds * 100).toFixed(0) + '%</span></div><div class="odds-pets">' + pets.map(function (p) {
        return '<span class="odds-pet">' + esc(p.name) + ' ' + String(Math.round(p.odds * 10000) / 100) + '%</span>';
      }).join('') + '</div></div>';
    }).join('');
    var equipped = C.PET_SLOTS.map(function (slot) {
      var id = state.pets.equipped[slot.id];
      var pet = id ? C.PET_BY_ID[id] : null;
      return '<span class="chip' + (pet ? ' gold' : '') + '">' + esc(slot.name) + ': ' + (pet ? esc(pet.name) : 'empty') + '</span>';
    }).join('');
    function lootBoxHtml() {
      var pool = C.lootPool();
      var lk = { theme: 'Hub themes', background: 'Backgrounds', gameTheme: 'Game themes', eggTheme: 'Egg themes', eggHat: 'Egg hats' };
      var counts = {};
      pool.forEach(function (x) { counts[x.kind] = (counts[x.kind] || 0) + 1; });
      var cats = Object.keys(lk).map(function (k) {
        return '<span class="loot-cat"><b>' + (counts[k] || 0) + '</b> ' + lk[k] + '</span>';
      }).join('');
      var lodds = C.lootOdds().map(function (r) {
        return '<div class="odds-row r-' + r.id + '"><div class="odds-head"><b>' + esc(r.name) + '</b><span>' + (r.odds * 100).toFixed(0) + '%</span></div><div class="odds-pets">' + r.items.map(function (it) {
          return '<span class="odds-pet">' + esc(it.name) + ' ' + String(Math.round(it.odds * 10000) / 100) + '%</span>';
        }).join('') + '</div></div>';
      }).join('');
      var can = state.tokens >= C.LOOT_BOX.price;
      return '<div class="panel loot-panel" id="lootPanel"><div class="gacha-top"><div><div class="kicker">Loot Box</div><h2>One box. One cosmetic.</h2><p class="small muted">Each box costs <b>' + C.LOOT_BOX.price + ' tokens</b> and gives one random cosmetic from the pool: hub themes, backgrounds, game themes, egg themes and egg hats. Tokens only, no money ever. A duplicate pays back tokens: ' + C.LOOT_BOX.refunds.common + ' common, ' + C.LOOT_BOX.refunds.rare + ' rare, ' + C.LOOT_BOX.refunds.epic + ' epic, ' + C.LOOT_BOX.refunds.legendary + ' legendary.</p></div><div class="gacha-balance">✦ ' + esc(C.formatTokens(state.tokens)) + '<small>tokens</small></div></div>' +
        '<div class="loot-cats">' + cats + '</div>' +
        '<div class="btn-row"><button type="button" class="btn' + (can ? ' primary' : ' alt') + '" id="lootBox"' + (can ? '' : ' disabled') + '>Open Loot Box · ✦ ' + C.LOOT_BOX.price + '</button></div>' +
        '<details class="loot-odds"><summary>Loot pool and odds (' + pool.length + ' items)</summary><div class="loot-pool-list">' + lodds + '</div></details>' +
        '<p class="scroll-note">Box pulls use a random seed stored in this save, so they work offline. Your daily free pet pull stays free.</p></div>';
    }
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Pet gacha</div><h1>A friend in every slot.</h1><p>Pets are cosmetic only. Pull with tokens earned in games and challenges. Each pet fits one or more slots: a companion beside you, a hat or accessory on your avatar, and a profile buddy next to your picture. You own ' + ownedCount + ' of ' + C.PETS.length + '.</p></div>' +
      '<div class="panel gacha-panel"><div class="gacha-top"><div><div class="kicker">Pull</div><h2>Open a capsule</h2><p class="small muted">First pull each day is free. A duplicate levels the pet up one step, up to level ' + C.GACHA.maxLevel + '. At max level a duplicate pays back ' + C.GACHA.refund + ' tokens.</p></div><div class="gacha-balance">✦ ' + esc(C.formatTokens(state.tokens)) + '<small>tokens</small></div></div>' +
      '<div class="gacha-actions">' +
        (freeOk ? '<button type="button" class="btn primary" id="pullFree">Free pull today</button>' : '<button type="button" class="btn alt" disabled>Free pull used · back tomorrow</button>') +
        '<button type="button" class="btn' + (state.tokens >= C.GACHA.single ? ' primary' : ' alt') + '" id="pullOne"' + (state.tokens >= C.GACHA.single ? '' : ' disabled') + '>Pull one · ✦ ' + C.GACHA.single + '</button>' +
        '<button type="button" class="btn' + (state.tokens >= C.GACHA.ten ? ' primary' : ' alt') + '" id="pullTen"' + (state.tokens >= C.GACHA.ten ? '' : ' disabled') + '>Pull ten · ✦ ' + C.GACHA.ten + '</button>' +
      '</div><p class="scroll-note">' + (freeOk ? 'Your free pull is ready. It resets each day.' : 'You used your free pull today. Come back tomorrow.') + ' Pulls use a random seed stored in this save, so they work offline.</p></div>' +
      lootBoxHtml() +
      '<div class="section-head"><h2>Equipped</h2><span class="small">Change them in your inventory</span></div><div class="chips">' + equipped + '</div>' +
      '<div class="section-head"><h2>Odds</h2><span class="small">Shown per pet</span></div><div class="odds-list">' + oddsHtml + '</div>' +
      '<div class="btn-row"><a class="btn alt small" href="#/you">Collection and equips</a></div>';
    if (token !== view.token) return;
    function doPull(opts) {
      var r = C.pullGacha(state, opts);
      if (!r.ok) {
        toast(r.reason === 'tokens' ? 'Not enough tokens. Need ' + (r.missing || 0) + ' more.' : r.reason === 'free-used' ? 'You already used the free pull today. Come back tomorrow.' : 'That pull did not work.');
        return;
      }
      persist(); updateShell(); syncOutSubscriptions();
      showGachaReveal(r);
    }
    var pf = $('#pullFree'); if (pf) pf.addEventListener('click', function () { doPull({ free: true }); });
    var p1 = $('#pullOne'); if (p1) p1.addEventListener('click', function () { doPull({ count: 1 }); });
    var p10 = $('#pullTen'); if (p10) p10.addEventListener('click', function () { doPull({ count: 10 }); });
    var lb = $('#lootBox'); if (lb) lb.addEventListener('click', function () {
      var r = C.pullLootBox(state);
      if (!r.ok) { toast('Not enough tokens. Need ' + (r.missing || 0) + ' more.'); return; }
      persist(); updateShell(); syncOutSubscriptions();
      showLootReveal(r);
    });
  }

  function showLootReveal(r) {
    var old = document.getElementById('lootReveal');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var it = r.item;
    var tag = r.duplicate ? 'Duplicate · +' + r.refund + ' tokens' : 'New cosmetic';
    var el = document.createElement('div');
    el.id = 'lootReveal'; el.className = 'gacha-reveal loot-reveal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Loot box result');
    el.innerHTML = '<div class="gacha-reveal-inner"><div class="kicker">Loot Box</div>' +
      '<div class="loot-box-anim" aria-hidden="true"><span class="loot-box-lid"></span><span class="loot-box-body">✦</span></div>' +
      '<h2>' + esc(it.name) + '</h2>' +
      '<div class="loot-grid one"><div class="gacha-card loot-card r-' + r.rarity + ' is-new"><div class="gacha-art">' + cosmeticVisual(it.kind, it.item) + '</div><div class="gacha-rar">' + esc(petRarityName(r.rarity)) + '</div><b class="gacha-name">' + esc(it.name) + '</b><span class="gacha-tag">' + esc(tag) + '</span></div></div>' +
      '<p class="small muted">' + esc(it.desc || '') + '</p>' +
      '<p class="small muted">' + (r.duplicate ? 'You already own it, so the box paid back ' + r.refund + ' tokens.' : 'Added to your inventory. Equip it from the floating profile button.') + '</p>' +
      '<button type="button" class="btn primary" id="lootClose">Continue</button></div>';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('open'); });
    function close() { if (el.parentNode) el.parentNode.removeChild(el); render(); }
    $('#lootClose', el).addEventListener('click', close);
    view.cleanups.push(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }

  function showGachaReveal(r) {
    var old = document.getElementById('gachaReveal');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var cards = r.results.map(function (res) {
      var pet = C.PET_BY_ID[res.petId];
      var tag = res.isNew ? 'New pet' : res.leveled ? 'Duplicate · Level ' + res.level : 'Max level · +' + res.refund + ' tokens';
      return '<div class="gacha-card r-' + res.rarity + (res.isNew ? ' is-new' : '') + '"><div class="gacha-art">' + petArt(res.petId) + '</div><div class="gacha-rar">' + esc(petRarityName(res.rarity)) + '</div><b class="gacha-name">' + esc(pet.name) + '</b><span class="gacha-tag">' + esc(tag) + '</span></div>';
    }).join('');
    var el = document.createElement('div');
    el.id = 'gachaReveal'; el.className = 'gacha-reveal';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Gacha results');
    el.innerHTML = '<div class="gacha-reveal-inner"><div class="kicker">' + (r.free ? 'Free pull' : r.cost === C.GACHA.ten ? 'Ten pulls' : 'One pull') + '</div>' +
      '<h2>' + (r.results.length === 1 ? 'You got ' + esc(C.PET_BY_ID[r.results[0].petId].name) + '!' : 'Ten capsules open') + '</h2>' +
      '<div class="gacha-grid ' + (r.results.length === 1 ? 'one' : 'ten') + '">' + cards + '</div>' +
      (r.refund ? '<p class="small muted">Max level duplicates paid back ' + r.refund + ' tokens.</p>' : '') +
      '<button type="button" class="btn primary" id="gachaClose">Continue</button></div>';
    document.body.appendChild(el);
    function close() { if (el.parentNode) el.parentNode.removeChild(el); render(); }
    $('#gachaClose', el).addEventListener('click', close);
    view.cleanups.push(function () { if (el.parentNode) el.parentNode.removeChild(el); });
  }

  /* ---------- Inventory panel ---------- */
  var INV_KINDS = [
    { kind: 'theme', title: 'Hub themes', list: function () { return C.THEMES; } },
    { kind: 'background', title: 'Backgrounds', list: function () { return C.BACKGROUNDS; } },
    { kind: 'gameTheme', title: 'Game themes', list: function () { return C.GAME_THEMES; } },
    { kind: 'eggTheme', title: 'Egg themes', list: function () { return C.EGG_THEMES; } },
    { kind: 'eggHat', title: 'Egg hats', list: function () { return C.EGG_HATS; } },
    { kind: 'look', title: 'Blinker looks', list: function () { return C.LOOKS; } },
    { kind: 'pin', title: 'Profile pins', list: function () { return C.PINS; } }
  ];
  var INV_KIND_LABEL = { theme: 'Hub theme', background: 'Background', gameTheme: 'Game theme', eggTheme: 'Egg theme', eggHat: 'Egg hat', look: 'Blinker look', pin: 'Profile pin' };
  var THEME_SWATCH = { midnight: ['#101833', '#22305e'], sunset: ['#432034', '#7a3a49'], forest: ['#12372f', '#2a6b55'], arcade: ['#2a174d', '#7d3fbf'], ember: ['#3d221a', '#9b4b2c'], tide: ['#0f3040', '#2b7a86'], heather: ['#2e1a40', '#77509c'], gilded: ['#2c2414', '#9a7a35'] };
  var BG_SWATCH = { night: ['#0a0d20', '#1b2450'], emberhaze: ['#2a1512', '#7c3a22'], aurora: ['#0c1b2c', '#2f8f86'], tideglass: ['#071b2b', '#1e6f93'] };
  var GAME_SWATCH = { egg: ['#3b2c12', '#ffd661'], beat: ['#141331', '#8af7ff'], wisp: ['#122436', '#b79bff'], frog: ['#10261d', '#7fe6a8'] };
  var EGG_SWATCH = { sunny: ['#fff0bd', '#f0b24a'], mint: ['#d7fff2', '#58c9a4'], ember: ['#ffd0b0', '#c64a2a'] };
  var invOverlay = null;
  var invDetailInfo = null;
  var invPhotoMsg = null;
  var MAX_PHOTO_SOURCE = 8 * 1024 * 1024;

  function cosmeticVisual(kind, item) {
    if (kind === 'theme') {
      var ts = THEME_SWATCH[item.id] || ['#151c3b', '#3a4a8c'];
      return '<span class="inv-swatch swatch-theme" style="background:linear-gradient(135deg,' + ts[0] + ',' + ts[1] + ')"><i></i></span>';
    }
    if (kind === 'background') {
      var bs = BG_SWATCH[item.id] || ['#0a0d20', '#1b2450'];
      return '<span class="inv-swatch swatch-bg" style="background:radial-gradient(circle at 35% 30%,' + bs[1] + ',' + bs[0] + ' 70%)"><i></i><i></i><i></i></span>';
    }
    if (kind === 'gameTheme') {
      var gs = GAME_SWATCH[item.game] || ['#141331', '#8af7ff'];
      var gname = C.GAME_BY_ID[item.game] ? C.GAME_BY_ID[item.game].name.split(' ')[0] : item.game;
      return '<span class="inv-swatch swatch-game" style="background:linear-gradient(135deg,' + gs[0] + ',' + gs[1] + ')"><em>' + esc(gname) + '</em></span>';
    }
    if (kind === 'eggTheme') {
      var es = EGG_SWATCH[item.id] || EGG_SWATCH.sunny;
      return '<span class="inv-egg" style="background:linear-gradient(160deg,' + es[0] + ',' + es[1] + ')"><i></i></span>';
    }
    if (kind === 'eggHat') {
      var sym = item.id === 'bow' ? '⋈' : item.id === 'crown' ? '♛' : item.id === 'halo' ? '◯' : '·';
      return '<span class="inv-hat hat-' + esc(item.id) + '">' + sym + '</span>';
    }
    if (kind === 'look') {
      return '<span class="inv-look-look look-' + esc(item.id) + '">' + eyeSeal('mini') + '</span>';
    }
    return '<span class="inv-pin-look">' + pinFor(item.id, 'mini') + '</span>';
  }

  function isEquipped(kind, id) {
    var cosm = state.cosmetics || {};
    if (kind === 'gameTheme') {
      var gt = C.GAME_THEME_BY_ID[id];
      var map = cosm.gameThemes || {};
      return !!(gt && map[gt.game] === id);
    }
    if (kind === 'background' || kind === 'eggTheme' || kind === 'eggHat') return cosm[kind] === id;
    return state.equipped[kind] === id;
  }

  function invSlotsHtml() {
    var cosm = state.cosmetics || {};
    var gt = cosm.gameThemes || {};
    var entries = [
      { k: 'theme', label: 'Hub theme', v: (C.THEME_BY_ID[state.equipped.theme] || {}).name || state.equipped.theme },
      { k: 'background', label: 'Background', v: (C.BACKGROUND_BY_ID[cosm.background] || {}).name || 'Night Stars' },
      { k: 'eggTheme', label: 'Egg theme', v: (C.EGG_THEME_BY_ID[cosm.eggTheme] || {}).name || 'Sunny Shell' },
      { k: 'eggHat', label: 'Egg hat', v: (C.EGG_HAT_BY_ID[cosm.eggHat] || {}).name || 'No hat' },
      { k: 'look', label: 'Blinker look', v: (C.LOOK_BY_ID[state.equipped.look] || {}).name || state.equipped.look },
      { k: 'pin', label: 'Profile pin', v: (C.PIN_BY_ID[state.equipped.pin] || {}).name || 'No pin' }
    ];
    C.GAME_THEME_GAMES.forEach(function (g) {
      var gid = gt[g] || C.DEFAULT_GAME_THEMES[g];
      entries.push({ k: 'game-' + g, label: (C.GAME_BY_ID[g] || {}).name || g, v: (C.GAME_THEME_BY_ID[gid] || {}).name || gid });
    });
    C.PET_SLOTS.forEach(function (s) {
      var pid = state.pets.equipped[s.id];
      entries.push({ k: 'pet-' + s.id, label: s.name, v: pid ? ((C.PET_BY_ID[pid] || {}).name || pid) : 'Empty' });
    });
    return '<div class="inv-slots">' + entries.map(function (e) {
      return '<div class="inv-slot" data-slot="' + e.k + '"><span>' + esc(e.label) + '</span><b>' + esc(e.v) + '</b></div>';
    }).join('') + '</div>';
  }

  function invPetsHtml() {
    return C.PETS.map(function (pet) {
      var lv = state.pets.owned[pet.id];
      var owned = !!lv;
      var eq = C.PET_SLOTS.filter(function (s) { return pet.slots.indexOf(s.id) >= 0 && state.pets.equipped[s.id] === pet.id; }).map(function (s) { return C.PET_SLOT_BY_ID[s.id].name; });
      return '<button type="button" class="inv-card pet-inv r-' + pet.rarity + (owned ? ' owned' : ' locked') + (eq.length ? ' eq' : '') + '" data-inv-card data-pet="' + esc(pet.id) + '" data-rarity="' + pet.rarity + '" aria-label="' + esc(pet.name + (owned ? ' owned' : ' locked')) + '">' +
        '<span class="inv-card-art">' + petArt(pet.id) + '</span><b class="inv-card-name">' + (owned ? esc(pet.name) : '???') + '</b>' +
        '<span class="inv-card-meta">' + (owned ? 'Lv ' + lv + (eq.length ? ' · ' + esc(eq.join(', ')) : '') : 'Locked · ' + esc(petRarityName(pet.rarity))) + '</span></button>';
    }).join('');
  }

  function invCosmeticCard(kind, item) {
    var itemId = C.itemIdFor(kind, item.id);
    var owned = C.itemOwned(state, itemId);
    var eq = owned && isEquipped(kind, item.id);
    var rarity = C.rarityOf(kind, item);
    var meta = owned ? (eq ? 'Equipped' : (C.PET_RARITY_BY_ID[rarity] ? C.PET_RARITY_BY_ID[rarity].name : rarity)) : 'Locked';
    if (kind === 'gameTheme' && item.game && C.GAME_BY_ID[item.game]) meta += ' · ' + C.GAME_BY_ID[item.game].name;
    return '<button type="button" class="inv-card cosm r-' + rarity + (owned ? ' owned' : ' locked') + (eq ? ' eq' : '') + '" data-inv-card data-kind="' + kind + '" data-id="' + esc(item.id) + '" data-rarity="' + rarity + '" aria-label="' + esc(item.name + (owned ? ' owned' : ' locked')) + '">' +
      '<span class="inv-card-art">' + cosmeticVisual(kind, item) + '</span><b class="inv-card-name">' + esc(item.name) + '</b><span class="inv-card-meta">' + esc(meta) + '</span></button>';
  }

  function inventoryGroupHtml(group) {
    var items = group.list();
    var ownedCount = 0;
    items.forEach(function (it) { if (C.itemOwned(state, C.itemIdFor(group.kind, it.id))) ownedCount++; });
    return '<div class="section-head"><h2>' + esc(group.title) + '</h2><span class="small">' + ownedCount + ' of ' + items.length + ' owned</span></div>' +
      '<div class="inv-grid" data-group="' + group.kind + '">' + items.map(function (it) { return invCosmeticCard(group.kind, it); }).join('') + '</div>';
  }

  function inventoryPanelHtml() {
    var photo = myPhoto();
    var handle = auth.user ? '@' + auth.user.handle : 'Guest';
    var pmsg = invPhotoMsg
      ? '<p class="inv-photo-msg ' + (invPhotoMsg.error ? 'err' : 'ok') + '" data-photo-msg role="' + (invPhotoMsg.error ? 'alert' : 'status') + '">' + esc(invPhotoMsg.text) + '</p>'
      : '<p class="inv-photo-msg" data-photo-msg role="status" hidden></p>';
    return '<div class="inv-panel-head">' +
      '<div class="inv-id"><div class="inv-avatar profile-avatar">' + petAvatar() + '</div>' +
      '<div class="inv-who"><div class="kicker">Your profile and inventory</div><h2>' + esc(displayName()) + '</h2>' +
      '<div class="chips"><span class="chip cy">' + esc(handle) + '</span><span class="chip gold">✦ ' + esc(C.formatTokens(state.tokens)) + ' tokens</span>' + (auth.user ? '' : '<span class="chip">Guest save</span>') + '</div></div>' +
      '<button type="button" class="inv-x" data-inv-close aria-label="Close profile and inventory">×</button></div>' +
      '<div class="inv-photo-row">' +
        (auth.user ? '<label class="btn small alt inv-photo-btn">Change photo<input type="file" accept="image/png,image/jpeg,image/webp" id="invPhotoInput" data-photo-input hidden></label>' : '<span class="small muted">Log in to set a profile photo.</span>') +
        (auth.user && photo ? '<button type="button" class="btn ghost small" id="invPhotoClear">Remove photo</button>' : '') +
        '<span class="small muted">Square crop, kept under 200 KB. PNG, JPG or WebP.</span>' +
      '</div>' + pmsg + '</div>' +
      '<div class="inv-scroll">' +
        '<div class="section-head"><h2>Equipped slots</h2><span class="small">Tap a card to change</span></div>' + invSlotsHtml() +
        '<div class="section-head"><h2>Pets</h2><span class="small">' + Object.keys(state.pets.owned).length + ' of ' + C.PETS.length + ' owned</span></div><div class="inv-grid" data-group="pets">' + invPetsHtml() + '</div>' +
        INV_KINDS.map(inventoryGroupHtml).join('') +
        '<div class="btn-row"><a class="btn alt small" href="#/gacha" data-inv-goto="#/gacha">Pet gacha and Loot Boxes</a>' +
          (auth.user ? '<button type="button" class="btn ghost small" id="invLogout">Log out</button>' : '<a class="btn primary small" href="#/login" data-inv-goto="#/login">Log in or sign up</a>') + '</div>' +
        '<p class="scroll-note">' + (auth.user ? 'Saved to your account on this PC, on the local server.' : 'Saved in this browser as a guest.') + '</p>' +
      '</div>';
  }

  function invDetailHtml(info) {
    if (info.type === 'pet') {
      var pet = C.PET_BY_ID[info.id];
      if (!pet) return '';
      var lv = state.pets.owned[pet.id];
      var owned = !!lv;
      var btns = pet.slots.map(function (slot) {
        var sn = C.PET_SLOT_BY_ID[slot].name;
        var on = state.pets.equipped[slot] === pet.id;
        return on
          ? '<button type="button" class="btn primary small" data-pet-slot="' + slot + '" data-pet-id="' + pet.id + '" data-pet-action="unequip">Unequip ' + esc(sn) + '</button>'
          : '<button type="button" class="btn alt small" data-pet-slot="' + slot + '" data-pet-id="' + pet.id + '" data-pet-action="equip">Equip ' + esc(sn) + '</button>';
      }).join('');
      return '<div class="inv-detail-card r-' + pet.rarity + '"><button type="button" class="inv-detail-x" data-detail-close aria-label="Close details">×</button>' +
        '<div class="inv-detail-art">' + petArt(pet.id) + '</div>' +
        '<div class="kicker">' + esc(petRarityName(pet.rarity)) + ' · Pet</div><h3>' + esc(owned ? pet.name : '???') + '</h3>' +
        '<p>' + esc(owned ? pet.desc : 'Not owned yet. Pull the pet gacha to find it.') + '</p>' +
        '<p class="small muted">' + (owned ? 'Lv ' + lv + ' · Slots: ' + esc(petSlotNames(pet)) : 'Locked') + '</p>' +
        '<div class="btn-row">' + (owned ? btns : '<a class="btn primary small" href="#/gacha" data-inv-goto="#/gacha">Open pet gacha</a>') + '<button type="button" class="btn ghost small" data-detail-close>Close</button></div></div>';
    }
    var kind = info.kind, id = info.id;
    var found = C.findItem(C.itemIdFor(kind, id));
    if (!found) return '';
    var item = found.item;
    var rarity = C.rarityOf(kind, item);
    var isOwned = C.itemOwned(state, C.itemIdFor(kind, id));
    var eq = isOwned && isEquipped(kind, id);
    var isDefault = Number(item.price) === 0;
    var action;
    if (!isOwned) action = '<a class="btn primary small" href="#/gacha" data-inv-goto="#/gacha">Open Loot Boxes</a>';
    else if (eq && !isDefault) action = '<button type="button" class="btn primary small" data-ekind="' + kind + '" data-eid="' + esc(id) + '" data-eunequip="1">Unequip</button>';
    else if (eq && isDefault) action = '<span class="tag done">Equipped</span>';
    else action = '<button type="button" class="btn primary small" data-ekind="' + kind + '" data-eid="' + esc(id) + '" data-eunequip="0">Equip</button>';
    var status = isOwned ? ('Owned' + (eq ? ' · Equipped' : ' · Not equipped')) : 'Locked · Find it in a Loot Box';
    var extra = kind === 'gameTheme' && item.game && C.GAME_BY_ID[item.game] ? ' · ' + C.GAME_BY_ID[item.game].name : '';
    return '<div class="inv-detail-card r-' + rarity + '"><button type="button" class="inv-detail-x" data-detail-close aria-label="Close details">×</button>' +
      '<div class="inv-detail-art">' + cosmeticVisual(kind, item) + '</div>' +
      '<div class="kicker">' + esc(petRarityName(rarity)) + ' · ' + esc(INV_KIND_LABEL[kind] || kind) + esc(extra) + '</div><h3>' + esc(item.name) + '</h3>' +
      '<p>' + esc(item.desc || '') + '</p><p class="small muted">' + esc(status) + '</p>' +
      '<div class="btn-row">' + action + '<button type="button" class="btn ghost small" data-detail-close>Close</button></div></div>';
  }

  function setInvPhotoMsg(text, isError) {
    invPhotoMsg = text ? { text: text, error: !!isError } : null;
    if (!invOverlay) return;
    var el = invOverlay.querySelector('[data-photo-msg]');
    if (!el) return;
    el.textContent = text || '';
    el.hidden = !text;
    el.className = 'inv-photo-msg' + (isError ? ' err' : ' ok');
    el.setAttribute('role', isError ? 'alert' : 'status');
  }

  function handlePhotoFile(file) {
    if (!file) return;
    if (!/^image\//i.test(file.type || '')) { setInvPhotoMsg('Pick an image file (PNG, JPG or WebP).', true); return; }
    if (file.size > MAX_PHOTO_SOURCE) { setInvPhotoMsg('Photo is too large. Pick an image under 8 MB so it can be scaled down.', true); return; }
    var reader = new FileReader();
    reader.onerror = function () { setInvPhotoMsg('That image could not be read. Pick a PNG, JPG or WebP.', true); };
    reader.onload = function () {
      var img = new Image();
      img.onerror = function () { setInvPhotoMsg('That image could not be read. Pick a PNG, JPG or WebP.', true); };
      img.onload = function () {
        try {
          var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
          var side = Math.min(iw, ih);
          if (!side) { setInvPhotoMsg('That image is empty. Pick another one.', true); return; }
          var out = 192, cv = document.createElement('canvas');
          cv.width = out; cv.height = out;
          var ctx = cv.getContext('2d');
          ctx.fillStyle = '#0b0d20'; ctx.fillRect(0, 0, out, out);
          ctx.drawImage(img, (iw - side) / 2, (ih - side) / 2, side, side, 0, 0, out, out);
          var url = '', qs = [0.84, 0.7, 0.55, 0.4];
          for (var i = 0; i < qs.length; i++) { url = cv.toDataURL('image/jpeg', qs[i]); if (C.checkAvatarDataUrl(url).ok) break; }
          var chk = C.checkAvatarDataUrl(url);
          if (!chk.ok) { setInvPhotoMsg('Photo is too large after scaling. Pick a smaller image.', true); return; }
          setInvPhotoMsg('Saving photo...', false);
          B.updateMe({ avatar: url }).then(function (res) {
            if (!res.ok) { setInvPhotoMsg(res.error || 'Could not save your photo.', true); return; }
            if (res.user) auth.user = res.user; else if (auth.user) auth.user.avatar = url;
            invPhotoMsg = { text: 'Photo saved.', error: false };
            updateShell(); paintInventory(); toast('Photo saved.');
          });
        } catch (err) { setInvPhotoMsg('That image could not be read. Pick a PNG, JPG or WebP.', true); }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function closeInvDetail() {
    invDetailInfo = null;
    if (!invOverlay) return;
    var el = invOverlay.querySelector('#invDetail');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  }

  function openInvDetail(info) {
    invDetailInfo = info;
    if (!invOverlay) return;
    var el = invOverlay.querySelector('#invDetail');
    if (!el) return;
    el.hidden = false;
    el.innerHTML = invDetailHtml(info);
    $all('[data-detail-close]', el).forEach(function (b) { b.addEventListener('click', closeInvDetail); });
    $all('[data-inv-goto]', el).forEach(function (a) { a.addEventListener('click', function () { closeInventoryPanel(true); }); });
    $all('[data-ekind]', el).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var kind = btn.getAttribute('data-ekind'), id = btn.getAttribute('data-eid');
        var want = btn.getAttribute('data-eunequip') === '1';
        var f = C.findItem(C.itemIdFor(kind, id));
        var name = f ? f.item.name : id;
        var ok = want ? C.unequip(state, kind, id) : C.equip(state, kind, id);
        if (!ok) { toast('Could not change that item.'); return; }
        persist(); updateShell(); closeInvDetail(); paintInventory(); toast((want ? 'Unequipped ' : 'Equipped ') + name + '.');
      });
    });
    $all('[data-pet-slot]', el).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var slot = btn.getAttribute('data-pet-slot'), petId = btn.getAttribute('data-pet-id');
        var unequip = btn.getAttribute('data-pet-action') === 'unequip';
        var pet = C.PET_BY_ID[petId];
        var ok = C.equipPet(state, slot, unequip ? '' : petId);
        if (!ok) { toast('That pet does not fit there.'); return; }
        persist(); updateShell(); closeInvDetail(); paintInventory(); toast((unequip ? 'Unequipped ' : 'Equipped ') + (pet ? pet.name : 'pet') + '.');
      });
    });
  }

  function bindInventory() {
    if (!invOverlay) return;
    $all('[data-inv-close]', invOverlay).forEach(function (b) { b.addEventListener('click', function () { closeInventoryPanel(); }); });
    $all('[data-inv-card]', invOverlay).forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.hasAttribute('data-pet')) openInvDetail({ type: 'pet', id: btn.getAttribute('data-pet') });
        else openInvDetail({ type: 'cosmetic', kind: btn.getAttribute('data-kind'), id: btn.getAttribute('data-id') });
      });
    });
    $all('[data-inv-goto]', invOverlay).forEach(function (a) { a.addEventListener('click', function () { closeInventoryPanel(true); }); });
    var input = invOverlay.querySelector('#invPhotoInput');
    if (input) input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      input.value = '';
      if (f) handlePhotoFile(f);
    });
    var clear = invOverlay.querySelector('#invPhotoClear');
    if (clear) clear.addEventListener('click', function () {
      clear.disabled = true;
      B.updateMe({ avatar: '' }).then(function (res) {
        clear.disabled = false;
        if (!res.ok) { setInvPhotoMsg(res.error || 'Could not remove your photo.', true); return; }
        if (res.user) auth.user = res.user; else if (auth.user) delete auth.user.avatar;
        invPhotoMsg = { text: 'Photo removed.', error: false };
        updateShell(); paintInventory(); toast('Photo removed.');
      });
    });
    var lo = invOverlay.querySelector('#invLogout');
    if (lo) lo.addEventListener('click', function () { closeInventoryPanel(true); doLogout(); });
  }

  function paintInventory() {
    if (!invOverlay) return;
    invOverlay.innerHTML = '<div class="inv-backdrop" data-inv-close></div>' +
      '<aside class="inv-panel" data-inv-panel role="dialog" aria-modal="true" aria-label="Profile and inventory">' + inventoryPanelHtml() + '</aside>' +
      '<div class="inv-detail" id="invDetail" hidden></div>';
    bindInventory();
  }

  function invEscHandler(e) {
    if (e.key !== 'Escape' || !invOverlay) return;
    var detail = invOverlay.querySelector('#invDetail');
    if (detail && !detail.hidden) { closeInvDetail(); return; }
    closeInventoryPanel();
  }

  function openInventoryPanel() {
    if (invOverlay) return;
    invPhotoMsg = null;
    invOverlay = document.createElement('div');
    invOverlay.id = 'invOverlay';
    invOverlay.className = 'inv-overlay';
    document.body.classList.add('inv-open');
    document.body.appendChild(invOverlay);
    paintInventory();
    requestAnimationFrame(function () { if (invOverlay) invOverlay.classList.add('open'); });
    document.addEventListener('keydown', invEscHandler);
  }

  function closeInventoryPanel(silent) {
    if (invOverlay && invOverlay.parentNode) invOverlay.parentNode.removeChild(invOverlay);
    invOverlay = null;
    invDetailInfo = null;
    document.body.classList.remove('inv-open');
    document.removeEventListener('keydown', invEscHandler);
    if (!silent) {
      var r = C.parseRoute(location.hash);
      if (r.name === 'you') navigate('#/home');
    }
  }

  /* ---------- Floating profile button ---------- */
  var fabPos = { x: C.DEFAULT_FAB.x, y: C.DEFAULT_FAB.y };
  var fabDrag = null;
  var fabSlashing = false;
  var fabTrail = null;
  var fabBound = false;
  var fabOpenTimer = 0;

  function updateFabFace() {
    if (!fabFace) return;
    var photo = myPhoto();
    fabFace.innerHTML = photo ? '<img class="avatar-photo" src="' + esc(photo) + '" alt="">' : eyeSeal('fab-eye');
  }

  function applyFabPosition() {
    if (!fabEl) return;
    fabEl.style.left = fabPos.x + 'px';
    fabEl.style.top = fabPos.y + 'px';
    fabEl.style.right = 'auto';
    fabEl.style.bottom = 'auto';
  }

  function syncFab() {
    if (!fabEl) return;
    updateFabFace();
    if (fabDrag && fabDrag.active) return;
    if (fabSlashing) return;
    var saved = state.ui && state.ui.youBtn ? state.ui.youBtn : null;
    fabPos = C.clampFabPos(saved || C.DEFAULT_FAB, innerWidth, innerHeight, 56);
    applyFabPosition();
  }

  function spawnSparkles(x, y, n) {
    if (reduce) return;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'fab-spark';
      var ang = (Math.PI * 2 * i) / n + Math.random() * 0.6;
      var dist = 22 + Math.random() * 26;
      s.style.left = x + 'px'; s.style.top = y + 'px';
      s.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      s.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      s.style.animationDelay = Math.round(Math.random() * 60) + 'ms';
      document.body.appendChild(s);
      (function (node) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 760); })(s);
    }
  }

  function tapFab() {
    if (!fabEl) return;
    if (invOverlay) return;
    fabEl.classList.remove('pop'); void fabEl.offsetWidth; fabEl.classList.add('pop');
    var r = fabEl.getBoundingClientRect();
    spawnSparkles(r.left + r.width / 2, r.top + r.height / 2, 8);
    clearTimeout(fabOpenTimer);
    fabOpenTimer = setTimeout(function () {
      if (fabEl) fabEl.classList.remove('pop');
      openInventoryPanel();
    }, reduce ? 0 : 190);
  }

  function segHitsRect(x1, y1, x2, y2, r, pad) {
    var p = pad || 0;
    var minX = r.left - p, maxX = r.right + p, minY = r.top - p, maxY = r.bottom + p;
    for (var i = 0; i <= 12; i++) {
      var t = i / 12;
      var x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) return true;
    }
    return false;
  }

  function slashFab(x1, y1, x2, y2) {
    if (!fabEl || fabSlashing || invOverlay) return;
    fabSlashing = true;
    fabEl.classList.remove('pop', 'settle');
    fabEl.classList.add('slash');
    var r = fabEl.getBoundingClientRect();
    if (x1 == null || y1 == null || x2 == null || y2 == null) { x1 = r.left - 18; y1 = r.top - 8; x2 = r.right + 18; y2 = r.bottom + 8; }
    var line = document.createElement('span');
    line.className = 'fab-slash-line';
    var dx = x2 - x1, dy = y2 - y1;
    var len = Math.max(46, Math.hypot(dx, dy));
    var ang = Math.atan2(dy, dx) * 180 / Math.PI;
    line.style.left = x1 + 'px'; line.style.top = y1 + 'px'; line.style.width = (len + 26) + 'px';
    line.style.transform = 'rotate(' + ang + 'deg)';
    document.body.appendChild(line);
    spawnSparkles(r.left + r.width / 2, r.top + r.height / 2, 12);
    setTimeout(function () {
      if (line.parentNode) line.parentNode.removeChild(line);
      if (!fabEl) return;
      fabEl.classList.remove('slash'); void fabEl.offsetWidth; fabEl.classList.add('spin');
      setTimeout(function () {
        if (fabEl) fabEl.classList.remove('spin');
        fabSlashing = false;
        if (!invOverlay) openInventoryPanel();
      }, reduce ? 0 : 300);
    }, reduce ? 0 : 430);
  }

  function initFab() {
    if (!fabEl || fabBound) return;
    fabBound = true;
    syncFab();
    fabEl.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      if (invOverlay) return;
      e.preventDefault();
      var r = fabEl.getBoundingClientRect();
      fabDrag = { active: true, id: e.pointerId, startX: e.clientX, startY: e.clientY, offX: e.clientX - r.left, offY: e.clientY - r.top, startPos: { x: fabPos.x, y: fabPos.y }, moved: false, startTime: performance.now() };
      try { fabEl.setPointerCapture(e.pointerId); } catch (err) {}
      fabEl.classList.remove('pop', 'settle');
      fabEl.classList.add('grab');
    });
    fabEl.addEventListener('pointermove', function (e) {
      if (!fabDrag || !fabDrag.active || e.pointerId !== fabDrag.id) return;
      var dx = e.clientX - fabDrag.startX, dy = e.clientY - fabDrag.startY;
      if (!fabDrag.moved && Math.hypot(dx, dy) > 6) fabDrag.moved = true;
      if (!fabDrag.moved) return;
      var p = C.clampFabPos({ x: e.clientX - fabDrag.offX, y: e.clientY - fabDrag.offY }, innerWidth, innerHeight, 56);
      fabPos = p;
      applyFabPosition();
    });
    function endDrag(e) {
      if (!fabDrag || !fabDrag.active) return;
      if (e && e.pointerId !== undefined && e.pointerId !== fabDrag.id) return;
      var d = fabDrag;
      fabDrag = null;
      fabEl.classList.remove('grab');
      try { fabEl.releasePointerCapture(d.id); } catch (err) {}
      if (e && e.type === 'pointercancel') { fabPos = d.startPos; applyFabPosition(); return; }
      var dx = (e ? e.clientX : d.startX) - d.startX, dy = (e ? e.clientY : d.startY) - d.startY;
      var dist = Math.hypot(dx, dy);
      var dur = performance.now() - d.startTime;
      if (d.moved) {
        var rr = fabEl.getBoundingClientRect();
        var cx = rr.left + rr.width / 2, cy = rr.top + rr.height / 2;
        var ex = e ? e.clientX : d.startX, ey = e ? e.clientY : d.startY;
        var zone = 12;
        var crossed = (d.startX < cx - zone && ex > cx + zone) || (d.startX > cx + zone && ex < cx - zone) || (d.startY < cy - zone && ey > cy + zone) || (d.startY > cy + zone && ey < cy - zone);
        if (dist >= 46 && dur <= 450 && crossed) {
          fabPos = d.startPos; applyFabPosition();
          slashFab(d.startX, d.startY, ex, ey);
        } else {
          state.ui = state.ui || {};
          state.ui.youBtn = { x: fabPos.x, y: fabPos.y };
          persist();
          fabEl.classList.remove('settle'); void fabEl.offsetWidth; fabEl.classList.add('settle');
        }
        return;
      }
      tapFab();
    }
    fabEl.addEventListener('pointerup', endDrag);
    fabEl.addEventListener('pointercancel', endDrag);
    fabEl.addEventListener('click', function (e) { e.preventDefault(); });
    window.addEventListener('pointermove', function (e) {
      if (invOverlay || (fabDrag && fabDrag.active) || fabSlashing) { fabTrail = null; return; }
      if (e.pointerType !== 'mouse' && !(e.buttons > 0)) { fabTrail = null; return; }
      var now = performance.now();
      if (fabTrail) {
        var dx = e.clientX - fabTrail.x, dy = e.clientY - fabTrail.y;
        var dist = Math.hypot(dx, dy), dt = Math.max(1, now - fabTrail.t);
        if (dist >= 28 && dist / dt >= 0.55) {
          var r = fabEl.getBoundingClientRect();
          if (segHitsRect(fabTrail.x, fabTrail.y, e.clientX, e.clientY, r, 4)) {
            slashFab(fabTrail.x, fabTrail.y, e.clientX, e.clientY);
            fabTrail = null;
            return;
          }
        }
        if (now - fabTrail.t > 140) fabTrail = null;
      }
      fabTrail = { x: e.clientX, y: e.clientY, t: now };
    }, { passive: true });
    window.addEventListener('resize', function () {
      if (fabDrag && fabDrag.active) return;
      if (fabSlashing) return;
      var saved = state.ui && state.ui.youBtn;
      if (saved) { fabPos = C.clampFabPos(saved, innerWidth, innerHeight, 56); applyFabPosition(); }
    });
  }

  /* ---------- You ---------- */
  function renderYou() {
    var s = state.stats;
    var bests = C.GAMES.map(function (g) {
      return '<span class="chip' + (state.best[g.id] ? ' gold' : '') + '">' + esc(g.name) + ': ' + (state.best[g.id] ? esc(C.formatResultValue(g.mode, state.best[g.id], g.mode === 'score')) : 'none') + '</span>';
    }).join('');
    var badges = C.BADGES.map(function (b) {
      var earned = state.badges.indexOf(b.id) >= 0;
      return '<div class="badge-card' + (earned ? ' earned' : '') + '"><span class="badge-ico">' + icon(b.icon) + '</span><div><b>' + esc(b.name) + '</b><span>' + esc(b.desc) + '</span></div></div>';
    }).join('');
    var saveNote = auth.user
      ? 'Saved to your account on this PC, on the local server. Log in with @' + auth.user.handle + ' to get it back.'
      : memoryOnly ? 'This browser blocks local storage. Progress is kept in memory only and will be lost on refresh.'
      : 'Saved in this browser as a guest.' + (auth.offline ? ' ' + loginNote() : ' Log in to move this save to an account.');
    var petSlotsHtml = C.PET_SLOTS.map(function (slot) {
      var id = state.pets.equipped[slot.id];
      var pet = id ? C.PET_BY_ID[id] : null;
      return '<div class="pet-slot-row"><div class="pet-slot-info"><b>' + esc(slot.name) + '</b><span>' + esc(slot.desc) + '</span></div>' +
        (pet ? '<div class="pet-mini r-' + pet.rarity + '">' + petArt(pet.id) + '</div><div class="pet-slot-cur"><b>' + esc(pet.name) + '</b><span>Lv ' + state.pets.owned[pet.id] + '</span></div><button type="button" class="btn small alt" data-unequip="' + slot.id + '">Unequip</button>'
             : '<div class="pet-slot-cur empty-slot"><b>Empty</b><span>Pick a pet below</span></div>') + '</div>';
    }).join('');
    var petCards = C.PETS.map(function (pet) {
      var lv = state.pets.owned[pet.id];
      if (!lv) {
        return '<article class="pet-card missing r-' + pet.rarity + '"><div class="pet-card-art">' + petArt(pet.id) + '</div><div class="pet-card-body"><b>???</b><span>' + esc(petRarityName(pet.rarity)) + ' · ' + esc(petSlotNames(pet)) + '</span></div></article>';
      }
      var btns = pet.slots.map(function (slot) {
        var on = state.pets.equipped[slot] === pet.id;
        return on ? '<span class="pet-eq on">On ' + esc(C.PET_SLOT_BY_ID[slot].name) + '</span>'
          : '<button type="button" class="btn small alt" data-equip-pet="' + slot + ':' + pet.id + '">Equip ' + esc(C.PET_SLOT_BY_ID[slot].name) + '</button>';
      }).join('');
      return '<article class="pet-card owned r-' + pet.rarity + '"><div class="pet-card-art">' + petArt(pet.id) + '</div><div class="pet-card-body"><b>' + esc(pet.name) + '</b><span>' + esc(petRarityName(pet.rarity)) + ' · Lv ' + lv + ' · ' + esc(petSlotNames(pet)) + '</span><p>' + esc(pet.desc) + '</p><div class="pet-card-actions">' + btns + '</div></div></article>';
    }).join('');
    var meta = auth.user
      ? '<div class="chips"><span class="chip cy">@' + esc(auth.user.handle) + '</span><span class="chip">' + auth.friends.length + (auth.friends.length === 1 ? ' friend' : ' friends') + '</span><span class="chip">' + s.wins + (s.wins === 1 ? ' challenge win' : ' challenge wins') + '</span></div>'
      : '';
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="panel"><div class="profile-big"><div class="profile-avatar" style="position:relative">' + petAvatar() + '</div>' +
      '<div><div class="kicker">' + (auth.user ? 'Your profile' : 'Your corner') + '</div><h2>' + esc(displayName()) + '</h2>' + meta + '</div><div style="margin-left:auto;text-align:right"><div class="big-token">✦ ' + C.formatTokens(state.tokens) + '<small>tokens</small></div></div></div>' +
      '<form class="form" id="youForm" style="margin-top:14px"><div class="field"><label for="youName">' + (auth.user ? 'Display name' : 'Name on challenges and the home strip') + '</label><div class="paste-row"><input id="youName" maxlength="24" autocomplete="off" placeholder="Sam" value="' + esc(displayName() === 'Set your name' ? '' : displayName()) + '"><button type="submit" class="btn small primary">Save name</button></div></div></form>' +
      '<p class="scroll-note">' + esc(saveNote) + (!auth.user && loadInfo.corrupt ? ' A damaged save was backed up and a fresh one started.' : '') + '</p>' +
      (auth.user
        ? '<div class="btn-row"><a class="btn alt small" href="#/friends">Friends</a><button type="button" class="btn ghost small" id="logoutBtn">Log out</button></div>'
        : '<div class="btn-row"><a class="btn small primary" href="#/login">Log in or sign up</a></div>') +
      '</div>' +
      '<div class="section-head"><h2>Your numbers</h2><span class="small">' + (auth.user ? 'On your account' : 'On this browser') + '</span></div>' +
      '<div class="stats-grid"><div class="stat"><b>' + s.runs + '</b><span>Runs</span></div><div class="stat"><b>' + s.wins + '</b><span>Wins</span></div><div class="stat"><b>' + s.duels + '</b><span>Duels</span></div>' +
      '<div class="stat"><b>' + s.dareRuns + '</b><span>Dares</span></div><div class="stat"><b>' + s.goldenEggs + '</b><span>Golden eggs</span></div><div class="stat"><b>' + state.badges.length + '</b><span>Badges</span></div></div>' +
      '<div class="chips" style="margin-top:12px">' + bests + '</div>' +
      '<div class="section-head"><h2>Pets</h2><span class="small">' + Object.keys(state.pets.owned).length + ' of ' + C.PETS.length + ' owned</span></div>' +
      '<div class="pet-slots">' + petSlotsHtml + '</div>' +
      '<div class="pet-grid">' + petCards + '</div>' +
      '<div class="btn-row"><a class="btn primary small" href="#/gacha">Open pet gacha</a></div>' +
      '<div class="section-head"><h2>Badges</h2><span class="small">' + state.badges.length + ' of ' + C.BADGES.length + ' earned</span></div><div class="badge-grid">' + badges + '</div>';
    $('#youForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var nextName = C.cleanName($('#youName').value);
      if (auth.user) {
        if (!nextName) { toast('Add a display name.'); return; }
        B.updateMe({ name: nextName }).then(function (res) {
          if (!res.ok) { toast(res.error || 'Could not save your name.'); return; }
          auth.user.name = nextName;
          state.profile.name = nextName;
          persist(); updateShell(); render();
          toast('Name saved as ' + nextName + '.');
        });
        return;
      }
      state.profile.name = nextName;
      persist(); updateShell(); render();
      toast(state.profile.name ? 'Name saved as ' + state.profile.name + '.' : 'Name cleared.');
    });
    var lo = $('#logoutBtn');
    if (lo) lo.addEventListener('click', doLogout);
    $all('[data-unequip]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var slot = btn.getAttribute('data-unequip');
        if (!C.equipPet(state, slot, '')) { toast('That slot could not be cleared.'); return; }
        persist(); render(); toast('Slot cleared.');
      });
    });
    $all('[data-equip-pet]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var parts = btn.getAttribute('data-equip-pet').split(':');
        var slot = parts[0], id = parts[1];
        if (!C.equipPet(state, slot, id)) { toast('That pet does not fit this slot.'); return; }
        persist(); render(); toast('Equipped ' + C.PET_BY_ID[id].name + ' as ' + C.PET_SLOT_BY_ID[slot].name.toLowerCase() + '.');
      });
    });
  }

  /* ---------- Accounts and friends ---------- */
  function setAuthFrom(res) {
    if (res.user !== undefined) auth.user = res.user || null;
    auth.friends = res.friends || [];
    auth.incoming = res.incoming || [];
    auth.outgoing = res.outgoing || [];
    auth.feed = res.feed || [];
  }
  function hasMigrationFlag() {
    try { return !!(store && store.getItem(MIGRATION_KEY)); } catch (e) { return false; }
  }
  function setMigrationFlag() {
    try { if (store) store.setItem(MIGRATION_KEY, '1'); } catch (e) {}
  }
  function migrateGuestIfNeeded(res) {
    return new Promise(function (resolve) {
      var raw = null;
      try { raw = store ? store.getItem(C.STORE_KEY) : null; } catch (e) { raw = null; }
      if (hasMigrationFlag() || raw == null) { resolve({ migrated: false }); return; }
      setMigrationFlag();
      if (res.hasSave) { resolve({ migrated: false }); return; }
      var guest = C.loadState(store).state;
      B.updateMe({ state: guest }).then(function (up) {
        if (up.ok) {
          setAuthFrom(up);
          state = C.mergeState(up.state);
          resolve({ migrated: true });
        } else {
          resolve({ migrated: false });
        }
      });
    });
  }
  function finishAuth(res, isSignup) {
    setAuthFrom(res);
    state = C.mergeState(res.state);
    return migrateGuestIfNeeded(res).then(function (m) {
      if (isSignup && auth.user) state.profile.name = auth.user.name;
      persist(); updateShell();
      return m;
    });
  }
  function doLogout() {
    if (!B) return;
    B.logout().then(function () {
      auth.user = null; auth.friends = []; auth.incoming = []; auth.outgoing = []; auth.feed = []; auth.rooms = [];
      var g = C.loadState(store);
      state = g.state;
      memoryOnly = !g.persistent;
      updateShell(); render();
      toast('Logged out. Back to the guest save.');
    });
  }
  function initAuth() {
    if (!B || !B.available()) { auth.checked = true; auth.offline = true; auth.server = false; return Promise.resolve(); }
    return B.session().then(function (res) {
      auth.checked = true;
      if (res.ok) {
        auth.server = true; auth.offline = false;
        if (res.user) { setAuthFrom(res); state = C.mergeState(res.state); }
      } else if (res.offline) {
        auth.offline = true; auth.server = false;
      } else {
        auth.server = true;
      }
    });
  }

  function renderLogin() {
    if (auth.user) {
      appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
        '<div class="page-head"><div class="kicker">Accounts</div><h1>You are in.</h1><p>Signed in as <b>@' + esc(auth.user.handle) + '</b> (' + esc(auth.user.name) + ').</p></div>' +
        '<div class="panel"><p class="small muted">Your tokens, pets, equips, themes and best times are saved on this account on the local server.</p>' +
        '<div class="btn-row"><a class="btn primary small" href="#/you">Your profile</a><a class="btn alt small" href="#/friends">Friends</a><button type="button" class="btn ghost small" id="logoutBtn">Log out</button></div></div>';
      var lo = $('#logoutBtn');
      if (lo) lo.addEventListener('click', doLogout);
      return;
    }
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Accounts</div><h1>Your account.</h1><p>Sign up with a handle, a display name and a password. No email needed. Each account keeps its own tokens, pets, equips and best times on this PC.</p></div>' +
      (auth.offline ? '<div class="posting warn" style="margin:0 0 14px;max-width:none">' + esc(loginNote()) + '</div>' : '') +
      '<div class="panel"><div class="auth-tabs" role="tablist"><button type="button" class="auth-tab on" id="tabLogin" role="tab" aria-selected="true">Log in</button><button type="button" class="auth-tab" id="tabSignup" role="tab" aria-selected="false">Sign up</button></div>' +
      '<form class="form" id="authForm" novalidate>' +
      '<div class="field"><label for="authHandle">Handle</label><input id="authHandle" maxlength="21" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="@sam"><span class="small muted">' + esc(B.handleHint()) + '</span></div>' +
      '<div class="field" id="authNameRow" hidden><label for="authName">Display name</label><input id="authName" maxlength="24" autocomplete="nickname" placeholder="Sam"></div>' +
      '<div class="field"><label for="authPass">Password</label><input id="authPass" type="password" maxlength="200" autocomplete="current-password" placeholder="At least 6 characters"></div>' +
      '<p class="form-note">Passwords are stored hashed on your PC. No email is needed. Data stays in the local data file and is never sent anywhere.</p>' +
      '<p class="auth-msg" id="authMsg" role="alert" hidden></p>' +
      '<button type="submit" class="btn primary wide" id="authSubmit">Log in</button></form></div>';
    var mode = 'login';
    function showMsg(text) { var el = $('#authMsg'); el.textContent = text || ''; el.hidden = !text; }
    function setMode(next) {
      mode = next;
      var signup = mode === 'signup';
      $('#tabLogin').classList.toggle('on', !signup); $('#tabLogin').setAttribute('aria-selected', signup ? 'false' : 'true');
      $('#tabSignup').classList.toggle('on', signup); $('#tabSignup').setAttribute('aria-selected', signup ? 'true' : 'false');
      $('#authNameRow').hidden = !signup;
      $('#authPass').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
      $('#authSubmit').textContent = signup ? 'Create account' : 'Log in';
      showMsg('');
    }
    $('#tabLogin').addEventListener('click', function () { setMode('login'); });
    $('#tabSignup').addEventListener('click', function () { setMode('signup'); });
    $('#authForm').addEventListener('submit', function (e) {
      e.preventDefault();
      showMsg('');
      var handle = B.normalizeHandle($('#authHandle').value);
      var name = C.cleanName($('#authName').value);
      var pw = $('#authPass').value;
      if (!handle) { showMsg('Enter your handle.'); return; }
      if (mode === 'signup' && !name) { showMsg('Add a display name.'); return; }
      if (!pw) { showMsg('Enter your password.'); return; }
      var btn = $('#authSubmit');
      btn.disabled = true;
      var call = mode === 'signup' ? B.signup(handle, name, pw) : B.login(handle, pw);
      call.then(function (res) {
        btn.disabled = false;
        if (!res.ok) {
          if (res.offline) auth.offline = true;
          showMsg(res.error || 'That did not work.');
          return;
        }
        auth.server = true; auth.offline = false;
        var wasSignup = mode === 'signup';
        finishAuth(res, wasSignup).then(function (m) {
          updateShell();
          navigate('#/home');
          if (wasSignup) toast('Welcome, ' + auth.user.name + '! Signed in as @' + auth.user.handle + '.');
          else toast('Logged in as @' + auth.user.handle + '.');
        });
      });
    });
  }

  function friendsBodyHtml() {
    var incoming = auth.incoming.length ? auth.incoming.map(function (r) {
      return '<div class="friend-row"><div class="friend-main"><b>' + esc(r.name) + '</b><span>@' + esc(r.handle) + ' wants to be friends</span></div><div class="friend-actions"><button type="button" class="btn small primary" data-accept="' + esc(r.handle) + '">Accept</button><button type="button" class="btn small alt" data-decline="' + esc(r.handle) + '">Decline</button></div></div>';
    }).join('') : '<p class="small muted">No waiting requests.</p>';
    var outgoing = auth.outgoing.length ? auth.outgoing.map(function (r) {
      return '<div class="friend-row"><div class="friend-main"><b>' + esc(r.name) + '</b><span>@' + esc(r.handle) + ' · request sent</span></div><span class="tag wait">Pending</span></div>';
    }).join('') : '<p class="small muted">No sent requests waiting.</p>';
    var roomBy = {};
    (auth.rooms || []).forEach(function (r) { if (!r.full) roomBy[r.hostHandle] = r; });
    var friends = auth.friends.length ? auth.friends.map(function (f) {
      var room = roomBy[f.handle];
      return '<div class="friend-row"><a class="friend-main friend-link-main" href="#/u/' + encodeURIComponent(f.handle) + '"><b>' + esc(f.name) + '</b><span>@' + esc(f.handle) + '</span></a>' +
        '<div class="friend-actions">' + (room ? '<a class="btn small primary" href="#/arcade/frog?room=' + encodeURIComponent(room.code) + '">Join</a>' : '') + '<span class="tag done">Friends</span></div></div>';
    }).join('') : '<p class="small muted">No friends yet. Send a request by handle above, or share your handle @' + esc(auth.user ? auth.user.handle : 'you') + ' so a friend can add you.</p>';
    return '<div class="section-head"><h2>Requests</h2><span class="small">' + auth.incoming.length + ' waiting</span></div>' + incoming +
      '<div class="section-head"><h2>Sent</h2><span class="small">' + auth.outgoing.length + '</span></div>' + outgoing +
      '<div class="section-head"><h2>Friends</h2><span class="small">' + auth.friends.length + '</span></div>' + friends;
  }
  function bindFriendButtons() {
    $all('[data-accept]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var handle = btn.getAttribute('data-accept');
        B.acceptFriend(handle).then(function (res) {
          if (!res.ok) { toast(res.error || 'Could not accept.'); return; }
          setAuthFrom(res); render(); toast('You and @' + handle + ' are friends now.');
        });
      });
    });
    $all('[data-decline]', appEl).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var handle = btn.getAttribute('data-decline');
        B.declineFriend(handle).then(function (res) {
          if (!res.ok) { toast(res.error || 'Could not decline.'); return; }
          setAuthFrom(res); render(); toast('Request declined.');
        });
      });
    });
  }
  function renderFriends(token) {
    if (!auth.user) {
      appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
        '<div class="page-head"><div class="kicker">Friends</div><h1>Friends.</h1><p>Log in to add friends by handle, accept requests and see friend activity on Home.</p></div>' +
        '<div class="panel"><p class="small muted">' + (auth.offline ? esc(loginNote()) : 'You are browsing as a guest.') + '</p><div class="btn-row"><a class="btn primary small" href="#/login">Log in or sign up</a></div></div>';
      return;
    }
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Friends</div><h1>Friends.</h1><p>Your handle is <b>@' + esc(auth.user.handle) + '</b>. Send a friend request by handle. Friends can see each other&#39;s profiles, pets and best times.</p></div>' +
      '<form class="panel form" id="friendForm" novalidate><div class="field"><label for="friendHandle">Add a friend by handle</label><div class="paste-row"><input id="friendHandle" maxlength="21" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="@ellie"><button type="submit" class="btn primary small" id="friendAdd">Add friend</button></div></div><p class="auth-msg" id="friendMsg" role="alert" hidden></p></form>' +
      '<div class="panel" id="friendsBody" style="margin-top:14px">' + friendsBodyHtml() + '</div>';
    bindFriendButtons();
    $('#friendForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var msg = $('#friendMsg'); msg.hidden = true;
      var handle = B.normalizeHandle($('#friendHandle').value);
      if (!handle) { msg.textContent = 'Enter a handle.'; msg.hidden = false; return; }
      var btn = $('#friendAdd'); btn.disabled = true;
      B.requestFriend(handle).then(function (res) {
        btn.disabled = false;
        if (!res.ok) { msg.textContent = res.error || 'Could not send that request.'; msg.hidden = false; return; }
        setAuthFrom(res);
        $('#friendHandle').value = '';
        render();
        toast('Friend request sent to @' + handle + '.');
      });
    });
    refreshHostRooms(function () {
      if (token !== view.token) return;
      var body = document.getElementById('friendsBody');
      if (body) { body.innerHTML = friendsBodyHtml(); bindFriendButtons(); }
    });
    B.me().then(function (res) {
      if (!res.ok || token !== view.token || !auth.user) return;
      setAuthFrom(res);
      var body = document.getElementById('friendsBody');
      if (body) { body.innerHTML = friendsBodyHtml(); bindFriendButtons(); }
      updateShell();
      refreshHostRooms(function () {
        if (token !== view.token) return;
        var b2 = document.getElementById('friendsBody');
        if (b2) { b2.innerHTML = friendsBodyHtml(); bindFriendButtons(); }
      });
    });
  }

  function userActionHtml(p) {
    if (p.friendship === 'self') return '<a class="btn small alt" href="#/you">Open your profile</a>';
    if (p.friendship === 'friends') return '<span class="chip gold">Friends</span>';
    if (p.friendship === 'outgoing') return '<span class="chip">Request sent</span>';
    if (p.friendship === 'incoming') return '<button type="button" class="btn small primary" data-accept="' + esc(p.handle) + '">Accept</button><button type="button" class="btn small alt" data-decline="' + esc(p.handle) + '">Decline</button>';
    return '<button type="button" class="btn small primary" data-add-user="' + esc(p.handle) + '">Add friend</button>';
  }
  function renderUserProfile(p) {
    var slotRows = C.PET_SLOTS.map(function (slot) {
      var id = p.pets.equipped[slot.id];
      var pet = id ? C.PET_BY_ID[id] : null;
      var lv = pet ? p.pets.owned[pet.id] : 0;
      return '<div class="pet-slot-row"><div class="pet-slot-info"><b>' + esc(slot.name) + '</b><span>' + esc(slot.desc) + '</span></div>' +
        (pet ? '<div class="pet-mini r-' + pet.rarity + '">' + petArt(pet.id) + '</div><div class="pet-slot-cur"><b>' + esc(pet.name) + '</b><span>Lv ' + (lv || 1) + '</span></div>'
             : '<div class="pet-slot-cur empty-slot"><b>Empty</b><span>No pet here</span></div>') + '</div>';
    }).join('');
    var petCards = C.PETS.map(function (pet) {
      var lv = p.pets.owned[pet.id];
      if (!lv) return '<article class="pet-card missing r-' + pet.rarity + '"><div class="pet-card-art">' + petArt(pet.id) + '</div><div class="pet-card-body"><b>???</b><span>' + esc(petRarityName(pet.rarity)) + '</span></div></article>';
      return '<article class="pet-card owned r-' + pet.rarity + '"><div class="pet-card-art">' + petArt(pet.id) + '</div><div class="pet-card-body"><b>' + esc(pet.name) + '</b><span>' + esc(petRarityName(pet.rarity)) + ' · Lv ' + lv + ' · ' + esc(petSlotNames(pet)) + '</span></div></article>';
    }).join('');
    var owned = p.owned.map(function (id) { var f = C.findItem(id); return f ? f.item.name : ''; }).filter(Boolean);
    var ownedHtml = owned.length ? owned.map(function (n) { return '<span class="chip">' + esc(n) + '</span>'; }).join('') : '<p class="small muted">No paid extras yet.</p>';
    var bests = C.GAMES.map(function (g) {
      return '<span class="chip' + (p.best[g.id] ? ' gold' : '') + '">' + esc(g.name) + ': ' + (p.best[g.id] ? esc(C.formatResultValue(g.mode, p.best[g.id], g.mode === 'score')) : 'none') + '</span>';
    }).join('');
    appEl.innerHTML = '<a class="back-link" href="#/friends">← Friends</a>' +
      '<div class="panel"><div class="profile-big public-profile"><div class="profile-avatar look-' + esc(p.equipped.look) + '">' + petAvatarFor(p) + '</div>' +
      '<div><div class="kicker">Blinker Checkpoint profile</div><h2>' + esc(p.name) + '</h2><div class="chips"><span class="chip cy">@' + esc(p.handle) + '</span><span class="chip">' + p.friendCount + (p.friendCount === 1 ? ' friend' : ' friends') + '</span><span class="chip gold">✦ ' + C.formatTokens(p.tokens) + ' tokens</span></div></div></div>' +
      '<div class="btn-row" id="userActions">' + userActionHtml(p) + '</div>' +
      '<p class="scroll-note">Read only. You can see what @' + esc(p.handle) + ' owns, their pets and best times.</p></div>' +
      '<div class="section-head"><h2>Numbers</h2><span class="small">Challenge record</span></div>' +
      '<div class="stats-grid"><div class="stat"><b>' + p.stats.wins + '</b><span>Wins</span></div><div class="stat"><b>' + p.stats.duels + '</b><span>Duels</span></div><div class="stat"><b>' + p.stats.runs + '</b><span>Runs</span></div></div>' +
      '<div class="section-head"><h2>Arcade bests</h2><span class="small">Best scores and times</span></div><div class="chips">' + bests + '</div>' +
      '<div class="section-head"><h2>Pets and slots</h2><span class="small">' + Object.keys(p.pets.owned).length + ' of ' + C.PETS.length + ' owned</span></div>' +
      '<div class="pet-slots">' + slotRows + '</div>' +
      '<div class="pet-grid">' + petCards + '</div>' +
      '<div class="section-head"><h2>Owned</h2><span class="small">From the shop</span></div><div class="chips">' + ownedHtml + '</div>';
    var add = $('[data-add-user]', appEl);
    if (add) add.addEventListener('click', function () {
      B.requestFriend(add.getAttribute('data-add-user')).then(function (res) {
        if (!res.ok) { toast(res.error || 'Could not send that request.'); return; }
        setAuthFrom(res); render(); toast('Friend request sent to @' + p.handle + '.');
      });
    });
  }
  function renderUser(route, token) {
    appEl.innerHTML = '<a class="back-link" href="#/friends">← Friends</a>' +
      '<div class="panel"><p class="small muted">Loading profile...</p></div>';
    if (!B) { appEl.innerHTML = '<a class="back-link" href="#/friends">← Friends</a><div class="panel"><p class="small muted">' + esc(loginNote()) + '</p></div>'; return; }
    B.profile(route.param).then(function (res) {
      if (token !== view.token) return;
      if (!res.ok) {
        appEl.innerHTML = '<a class="back-link" href="#/friends">← Friends</a>' +
          '<div class="page-head"><div class="kicker">Blinker Checkpoint profile</div><h1>Profile not found.</h1><p>' + esc(res.error || 'That profile could not load.') + '</p></div>' +
          '<div class="panel"><p class="small muted">' + esc(loginNote()) + '</p><div class="btn-row"><a class="btn primary small" href="#/login">Log in</a></div></div>';
        return;
      }
      renderUserProfile(res.profile);
      bindFriendButtons();
    });
  }

  /* ---------- Boot ---------- */
  function startBackground() {
    var cv = document.getElementById('stars'), cx = cv.getContext('2d'), stars = [], W = 0, Hh = 0;
    function size() { W = cv.width = innerWidth * devicePixelRatio; Hh = cv.height = innerHeight * devicePixelRatio; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; }
    function make() {
      stars = [];
      var n = Math.min(220, Math.floor(innerWidth * innerHeight / 7500));
      for (var i = 0; i < n; i++) stars.push({ x: Math.random() * W, y: Math.random() * Hh, r: (Math.random() * 1.3 + 0.25) * devicePixelRatio, a: Math.random() * Math.PI * 2, s: Math.random() * 0.9 + 0.2, dx: (Math.random() - 0.5) * 0.06 * devicePixelRatio, dy: (Math.random() - 0.5) * 0.06 * devicePixelRatio, c: Math.random() < 0.3 ? '138,247,255' : (Math.random() < 0.5 ? '255,210,138' : '255,255,255') });
    }
    function draw(update) {
      cx.clearRect(0, 0, W, Hh);
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        if (update) { st.a += 0.012 * st.s; st.x += st.dx; st.y += st.dy; if (st.x < 0) st.x = W; if (st.x > W) st.x = 0; if (st.y < 0) st.y = Hh; if (st.y > Hh) st.y = 0; }
        var o = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(st.a));
        cx.beginPath(); cx.fillStyle = 'rgba(' + st.c + ',' + (o * 0.85) + ')'; cx.arc(st.x, st.y, st.r, 0, 6.283); cx.fill();
      }
    }
    size(); make();
    if (reduce) draw(false);
    else {
      (function loop() { draw(true); requestAnimationFrame(loop); })();
    }
    addEventListener('resize', function () { size(); make(); if (reduce) draw(false); });

    var clockEl = document.getElementById('clock');
    function tickClock() {
      var t = new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit', hour12: false });
      clockEl.innerHTML = '<b>·</b> ' + t + ' · Amsterdam';
    }
    tickClock(); setInterval(tickClock, 15000);

    var cur = document.getElementById('cursor');
    if (matchMedia('(hover:hover)').matches && !reduce) {
      addEventListener('pointermove', function (e) { cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; cur.style.opacity = '1'; });
    }
  }

  soundBtn.addEventListener('click', function () {
    state.ui.sound = !state.ui.sound;
    persist(); updateShell();
    if (state.ui.sound) beep(660, 0.12);
  });
  document.addEventListener('click', function (e) {
    if (!state.ui.sound) return;
    var t = e.target;
    if (t && t.closest && t.closest('.btn,.tile,.tabbar a')) beep(620, 0.06);
  });
  window.addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { syncOutSubscriptions(); checkWaitingAbacus(); }
  });
  setInterval(function () { if (!document.hidden) checkWaitingAbacus(); }, 30000);
  window.addEventListener('pagehide', function () {
    Object.keys(outSubs).forEach(function (id) { try { outSubs[id](); } catch (e) {} });
  });

  updateShell(); initFab(); startBackground();
  if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/home');
  if (loadInfo.corrupt) toast('Save could not be read. A backup was kept and a fresh save started.');
  else if (memoryOnly) toast('This browser blocks local storage. Progress will be lost on refresh.');
  if (loadInfo.fresh || loadInfo.corrupt) C.saveState(store, state);
  render();
  initAuth().then(function () {
    updateShell();
    render();
    setTimeout(checkWaitingAbacus, 500);
  });
})();
