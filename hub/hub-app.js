/* Blinker Hub app. Routes, views, save wiring and challenge results. */
(function () {
  'use strict';

  var C = window.BlinkerCore, G = window.BlinkerGames, Net = window.BlinkerNet;
  var appEl = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var tokenPill = document.getElementById('tokenPill');
  var soundBtn = document.getElementById('soundBtn');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var store = null;
  try { store = window.localStorage; } catch (e) { store = null; }
  var loadInfo = C.loadState(store);
  var state = loadInfo.state;
  var memoryOnly = !loadInfo.persistent;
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
  function petSlotHtml(slot, cls) {
    var id = state.pets && state.pets.equipped ? state.pets.equipped[slot] : '';
    var pet = id ? C.PET_BY_ID[id] : null;
    if (!pet) return '';
    return '<span class="pet-layer ' + cls + ' r-' + esc(pet.rarity) + '" aria-hidden="true">' + petArt(id) + '</span>';
  }
  function petAvatar(extra) {
    return '<span class="pet-avatar ' + (extra || '') + '">' + eyeSeal() + pinFor(state.equipped.pin) +
      petSlotHtml('hat', 'pet-hat') + petSlotHtml('companion', 'pet-companion') + petSlotHtml('pfp', 'pet-pfp') + '</span>';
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
    var ok = C.saveState(store, state);
    if (!ok && !memoryOnly) {
      memoryOnly = true;
      toast('This browser blocks local storage. Progress will be lost on refresh.');
    }
    return ok;
  }
  function updateShell() {
    tokenPill.innerHTML = '✦ <b>' + esc(C.formatTokens(state.tokens)) + '</b>';
    applyLook();
    soundBtn.classList.toggle('on', !!state.ui.sound);
    soundBtn.setAttribute('aria-pressed', state.ui.sound ? 'true' : 'false');
    soundBtn.textContent = state.ui.sound ? '♫' : '♪';
  }
  function applyLook() {
    document.body.setAttribute('data-theme', state.equipped.theme);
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
    else if (route.name === 'you') renderYou();
    else renderHome(token);
    syncOutSubscriptions();
  }
  function updateNav(route) {
    var map = { home: 'home', checkpoint: 'home', arcade: 'arcade', game: 'arcade', challenges: 'challenges', compose: 'challenges', challenge: 'challenges', upgrades: 'upgrades', gacha: 'upgrades' };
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
  function renderHome(token) {
    var name = state.profile.name || 'Set your name';
    var wait = waitingIds().length;
    var petCount = Object.keys(state.pets.owned).length;
    var bestTotal = 0;
    Object.keys(state.best).forEach(function (k) { bestTotal += state.best[k]; });
    var html = '<a class="profile-strip" href="#/you" aria-label="Open your profile">' +
      '<div class="profile-main"><div class="profile-avatar">' + petAvatar() + '</div>' +
      '<div><div class="profile-name">' + esc(name) + '</div><div class="profile-sub">' + state.badges.length + (state.badges.length === 1 ? ' badge' : ' badges') + ' · best scores saved here</div></div></div>' +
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
      '<p class="home-note">Private toy. No feed, no accounts, no strangers. Everything here lives in this browser, and challenges travel only in links you send yourself.</p>';
    appEl.innerHTML = html;
    if (token !== view.token) return;
  }

  /* ---------- Checkpoint builder and Frog gate ---------- */
  function checkpointQuery() {
    var h = String(location.hash || '');
    var i = h.indexOf('?');
    return new URLSearchParams(i >= 0 ? h.slice(i + 1) : '');
  }
  function frogGateParams() {
    var q = checkpointQuery();
    if (String(q.get('gate') || '').toLowerCase() !== 'frog') return null;
    return { gate: 'frog', to: C.cleanName(q.get('to')), from: C.cleanName(q.get('from')) };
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
    var gp = frogGateParams();
    if (gp) { renderFrogGate(gp); return; }
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Checkpoint</div><h1>Make an invitation</h1><p>Choose an open link, the Egg Blinker gate, or the Frog &amp; Palette gate. Links without a gate still open straight to the old invitation. Old links keep working.</p></div>' +
      '<form class="panel form" id="cpForm" novalidate>' +
        '<div class="two"><div class="field"><label for="cpTo">Guest name</label><input id="cpTo" maxlength="24" autocomplete="off" placeholder="Ellie"></div>' +
        '<div class="field"><label for="cpFrom">Your name</label><input id="cpFrom" maxlength="24" autocomplete="off" placeholder="Sam" value="' + esc(state.profile.name) + '"></div></div>' +
        '<div class="field"><label for="cpGate">Gate on the link</label><select id="cpGate"><option value="none">No gate. Opens the invitation</option><option value="egg">Egg Blinker gate</option><option value="frog">Frog &amp; Palette gate (Catnap)</option></select></div>' +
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
      if (mode === 'frog') {
        built = new URL(location.href);
        var q = new URLSearchParams();
        if (to) q.set('to', to);
        if (from) q.set('from', from);
        q.set('gate', 'frog');
        built.hash = '#/checkpoint?' + q.toString();
      } else {
        built = new URL('../index.html', location.href);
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

  function renderFrogInvite(params, accepted) {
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
      '<p class="lead" style="margin:8px auto 0"><b>' + esc(from) + '</b> invites you to a private Blinker Checkpoint. One guest. No plus ones, no excuses. You finished Catnap and unlocked this invitation.</p>' +
      '<div class="result-actions"><button type="button" class="btn primary" id="frogAccept">Accept invitation</button><a class="btn alt" href="#/home">Open Blinker Hub</a></div>' +
      '<p class="result-sub">This invitation stays open in this browser for this link.</p></div>';
    $('#frogAccept').addEventListener('click', function () {
      writeFlag(gateKey(params, ':accepted'));
      renderFrogInvite(params, true);
      toast('Invitation accepted.');
    });
  }

  function renderFrogGate(params) {
    if (readFlag(gateKey(params, ':accepted'))) { renderFrogInvite(params, true); return; }
    if (readFlag(gateKey(params, ':open'))) { renderFrogInvite(params, false); return; }
    var to = params.to || 'Friend', from = params.from || 'a friend';
    var viewToken = view.token;
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="page-head"><div class="kicker">Blinker Checkpoint · Frog gate</div><h1>Finish Catnap to open it.</h1><p>' + esc(from) + ' invites ' + esc(to) + '. Catch fireflies and paint Catnap with 16 drops. One screen, one or two frogs. The invitation opens when the painting is done.</p></div>' +
      '<div class="panel gate-frog-panel" id="gateCard">' +
        '<div class="gate-frog-head"><div><div class="kicker">Gate locked</div><h2>Frog &amp; Palette</h2></div><div class="gate-progress" id="gateProgress" data-gate-progress>Loading Catnap...</div></div>' +
        '<iframe class="gate-frog-frame" id="gateFrame" src="../frog/" title="Frog and Palette gate" allow="autoplay"></iframe>' +
        '<p class="small muted" id="gateNote" style="margin-top:10px">Finish all 16 drops to unlock the invitation. The game runs only on this device. Reset on reopen starts a clean run.</p>' +
      '</div>';
    var frame = $('#gateFrame'), progressEl = $('#gateProgress'), noteEl = $('#gateNote');
    var done = false, sentReset = false, revealTimer = 0;
    function sendReset() {
      if (!frame || !frame.contentWindow) return;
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
    function onLoad() { if (!sentReset) sendReset(); }
    function showInvite() {
      if (viewToken !== view.token) return;
      stop();
      renderFrogInvite(params, false);
    }
    function onMessage(e) {
      if (done || !frame || e.source !== frame.contentWindow) return;
      var d = e.data;
      if (!d || d.source !== 'blinker-frog') return;
      if (d.type === 'ready') {
        progressEl.textContent = 'Catnap ready';
        if (!sentReset) sendReset();
      } else if (d.type === 'started') {
        progressEl.textContent = 'Run started';
      } else if (d.type === 'progress') {
        var n = Number(d.value) || 0, total = Number(d.total) || 16;
        progressEl.textContent = n + ' / ' + total + ' drops';
        if (noteEl) noteEl.textContent = n >= total ? 'Catnap is complete.' : 'Finish all 16 drops to unlock the invitation. One or two frogs on this screen.';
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
        '</article>';
    }).join('');
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Arcade</div><h1>Small games.<br>Big bragging rights.</h1><p>Every game takes 30 to 70 seconds. Solo runs pay tokens. Challenge runs put your score in a link for a friend to beat. The same seed gives both players the same run.</p></div>' +
      '<div class="game-grid">' + cards + '</div>' +
      '<p class="home-note">Egg Blinker gates in checkpoint links are unchanged and still use the old page. Frog &amp; Palette opens the full Catnap slice and saves your best time. The arcade is a separate solo and challenge version with one run per challenge.</p>';
  }

  function renderGame(route) {
    var g = C.GAME_BY_ID[route.param];
    if (!g) { navigate('#/arcade'); return; }
    if (!C.itemOwned(state, 'game:' + g.id)) {
      appEl.innerHTML = '<a class="back-link" href="#/arcade">← Arcade</a><div class="panel" style="text-align:center"><div class="kicker">Locked game</div><h2>' + esc(g.name) + '</h2><p class="lead" style="margin:8px auto 0">' + esc(g.blurb) + '</p><div class="btn-row" style="justify-content:center"><a class="btn primary" href="#/upgrades">Unlock in Upgrades for ' + g.price + ' tokens</a><a class="btn alt" href="#/arcade">Back to Arcade</a></div></div>';
      return;
    }
    appEl.innerHTML = '<a class="back-link" href="#/arcade">← Arcade</a><div class="run-wrap" id="runWrap"></div>';
    startSoloGame(g, $('#runWrap'));
  }

  function startSoloGame(g, wrap) {
    var seed = seed32();
    var ctl = G.mountGame(wrap, g.id, {
      seed: seed, reduce: reduce,
      onFinish: function (result) { finishSoloGame(g, result, wrap); }
    });
    if (!ctl) navigate('#/arcade');
  }
  function finishSoloGame(g, result, wrap) {
    var rec = C.recordSoloGame(state, g.id, result.score, C.dateKey(), result.extra || {});
    if (!rec.ok) { toast(rec.error || 'That run could not be saved.'); navigate('#/arcade'); return; }
    var badges = rec.badges || [];
    persist(); updateShell(); announce(rec.awards, badges);
    var timeMode = g.mode === 'time';
    var extra = '';
    if (g.id === 'egg' && result.extra && result.extra.golden) extra = '<p class="result-sub">You opened ' + result.extra.golden + (result.extra.golden === 1 ? ' golden egg' : ' golden eggs') + ' and ' + result.extra.opened + ' eggs in all.</p>';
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
    var ctl = pending.kind === 'game' ? G.mountGame(wrap, pending.key, { seed: pending.seed, reduce: reduce, onFinish: onFinish }) : G.mountDare(wrap, pending.key, { reduce: reduce, onFinish: onFinish });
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
    var ctl = t.kind === 'game' ? G.mountGame(wrap, t.key, { seed: t.seed, reduce: reduce, onFinish: onFinish }) : G.mountDare(wrap, t.key, { reduce: reduce, onFinish: onFinish });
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
    appEl.innerHTML = '<div class="page-head"><div class="kicker">Pet gacha</div><h1>A friend in every slot.</h1><p>Pets are cosmetic only. Pull with tokens earned in games and challenges. Each pet fits one or more slots: a companion beside you, a hat or accessory on your avatar, and a profile buddy next to your picture. You own ' + ownedCount + ' of ' + C.PETS.length + '.</p></div>' +
      '<div class="panel gacha-panel"><div class="gacha-top"><div><div class="kicker">Pull</div><h2>Open a capsule</h2><p class="small muted">First pull each day is free. A duplicate levels the pet up one step, up to level ' + C.GACHA.maxLevel + '. At max level a duplicate pays back ' + C.GACHA.refund + ' tokens.</p></div><div class="gacha-balance">✦ ' + esc(C.formatTokens(state.tokens)) + '<small>tokens</small></div></div>' +
      '<div class="gacha-actions">' +
        (freeOk ? '<button type="button" class="btn primary" id="pullFree">Free pull today</button>' : '<button type="button" class="btn alt" disabled>Free pull used · back tomorrow</button>') +
        '<button type="button" class="btn' + (state.tokens >= C.GACHA.single ? ' primary' : ' alt') + '" id="pullOne"' + (state.tokens >= C.GACHA.single ? '' : ' disabled') + '>Pull one · ✦ ' + C.GACHA.single + '</button>' +
        '<button type="button" class="btn' + (state.tokens >= C.GACHA.ten ? ' primary' : ' alt') + '" id="pullTen"' + (state.tokens >= C.GACHA.ten ? '' : ' disabled') + '>Pull ten · ✦ ' + C.GACHA.ten + '</button>' +
      '</div><p class="scroll-note">' + (freeOk ? 'Your free pull is ready. It resets each day.' : 'You used your free pull today. Come back tomorrow.') + ' Pulls use a random seed stored in this save, so they work offline.</p></div>' +
      '<div class="section-head"><h2>Equipped</h2><span class="small">Change them in You</span></div><div class="chips">' + equipped + '</div>' +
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
    var saveNote = memoryOnly ? 'This browser blocks local storage. Progress is kept in memory only and will be lost on refresh.' : 'Saved in this browser. Tokens, badges and unlocks do not follow you to another device.';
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
    appEl.innerHTML = '<a class="back-link" href="#/home">← Home</a>' +
      '<div class="panel"><div class="profile-big"><div class="profile-avatar" style="position:relative">' + petAvatar() + '</div>' +
      '<div><div class="kicker">Your corner</div><h2>' + esc(state.profile.name || 'Someone') + '</h2></div><div style="margin-left:auto;text-align:right"><div class="big-token">✦ ' + C.formatTokens(state.tokens) + '<small>tokens</small></div></div></div>' +
      '<form class="form" id="youForm" style="margin-top:14px"><div class="field"><label for="youName">Name on challenges and the home strip</label><div class="paste-row"><input id="youName" maxlength="24" autocomplete="off" placeholder="Sam" value="' + esc(state.profile.name) + '"><button type="submit" class="btn small primary">Save name</button></div></div></form>' +
      '<p class="scroll-note">' + esc(saveNote) + (loadInfo.corrupt ? ' A damaged save was backed up and a fresh one started.' : '') + '</p></div>' +
      '<div class="section-head"><h2>Your numbers</h2><span class="small">On this browser</span></div>' +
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
      state.profile.name = C.cleanName($('#youName').value);
      persist(); updateShell(); render();
      toast(state.profile.name ? 'Name saved as ' + state.profile.name + '.' : 'Name cleared.');
    });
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

  updateShell(); startBackground();
  if (!location.hash) history.replaceState(null, '', location.pathname + location.search + '#/home');
  if (loadInfo.corrupt) toast('Save could not be read. A backup was kept and a fresh save started.');
  else if (memoryOnly) toast('This browser blocks local storage. Progress will be lost on refresh.');
  if (loadInfo.fresh || loadInfo.corrupt) C.saveState(store, state);
  render();
  setTimeout(checkWaitingAbacus, 500);
})();
