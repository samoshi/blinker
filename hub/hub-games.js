/* Blinker Hub games and dares. DOM only through mount functions. */
(function (root) {
  'use strict';

  var C = root.BlinkerCore;
  var activeCleanup = null;

  var RARITIES = [
    { id: 'common', name: 'Common', weight: 60, mult: 1, parts: 0 },
    { id: 'uncommon', name: 'Uncommon', weight: 24, mult: 2.5 },
    { id: 'rare', name: 'Rare', weight: 11, mult: 7 },
    { id: 'epic', name: 'Epic', weight: 4.5, mult: 20 },
    { id: 'legendary', name: 'Legendary', weight: 0.5, mult: 75 },
    { id: 'golden', name: 'GOLDEN', weight: 0.15, mult: 200 }
  ];
  var EGG_UPGRADES = [
    { id: 'egg', name: 'Better eggs', max: 3, base: 75, growth: 2.0, desc: 'Base egg value' },
    { id: 'hover', name: 'Hover speed', max: 3, base: 100, growth: 1.9, desc: 'Eggs per second while hovering' },
    { id: 'auto', name: 'Auto-opener', max: 3, base: 170, growth: 2.0, desc: 'Eggs opened each second' },
    { id: 'mult', name: 'Golden touch', max: 3, base: 270, growth: 2.0, desc: 'Payout multiplier' }
  ];
  var EGG_HOVER_STEP = 2;
  var EGG_AUTO_STEP = 1;
  var EGG_MULT_STEP = 0.5;

  function $(sel, rootEl) { return (rootEl || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) {
    if (!isFinite(n)) return '0';
    if (n < 0) return '-' + fmt(-n);
    if (n < 1000) return String(Math.floor(n));
    var v = n, i = 0;
    while (v >= 1000 && i < 4) { v /= 1000; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ['', 'K', 'M', 'B', 'T'][i];
  }
  function fmtStat(n) { return n < 100 ? (Math.round(n * 10) / 10).toFixed(1) : fmt(n); }
  function secs(ms) { return (Math.max(0, ms) / 1000).toFixed(2) + ' s'; }
  function one(n) { return (Math.round(n * 100) / 100).toFixed(2); }
  function eggValue(lv) { return 3 * Math.pow(1.7, lv); }
  function eggMult(lv) { return 1 + EGG_MULT_STEP * lv; }
  function eggHover(lv) { return 5 + EGG_HOVER_STEP * lv; }
  function eggAuto(lv) { return EGG_AUTO_STEP * lv; }
  function eggCost(up, lv) { return Math.ceil(up.base * Math.pow(up.growth, lv)); }
  function eggUp(id) { for (var i = 0; i < EGG_UPGRADES.length; i++) if (EGG_UPGRADES[i].id === id) return EGG_UPGRADES[i]; return null; }
  function eggDesc(up, lv, maxed) {
    if (up.id === 'egg') return maxed ? 'Base ' + fmtStat(eggValue(lv)) : 'Base ' + fmtStat(eggValue(lv)) + ' to ' + fmtStat(eggValue(lv + 1));
    if (up.id === 'hover') return 'Hover ' + eggHover(lv) + (maxed ? '' : ' to ' + (eggHover(lv) + EGG_HOVER_STEP)) + '/s';
    if (up.id === 'auto') return 'Auto ' + eggAuto(lv) + (maxed ? '' : ' to ' + (eggAuto(lv) + EGG_AUTO_STEP)) + '/s';
    return 'Payout x' + eggMult(lv).toFixed(2) + (maxed ? '' : ' to x' + eggMult(lv + 1).toFixed(2));
  }

  function makeSession(onFinish) {
    var s = {
      phase: 'ready', clock: 0, last: 0, countLeft: 3000, done: false, onFinish: onFinish
    };
    s.last = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    s.start = function () {
      if (s.done) return;
      if (s.phase === 'ready' || s.phase === 'paused') { s.phase = 'count'; s.countLeft = 3000; }
    };
    s.pause = function () {
      if (s.phase === 'count' || s.phase === 'running') s.phase = 'paused';
    };
    s.reset = function () {
      s.phase = 'ready'; s.clock = 0; s.countLeft = 3000;
    };
    s.tick = function (now) {
      if (!s.last) s.last = now;
      var dt = now - s.last;
      if (dt < 0) dt = 0;
      s.last = now;
      if (s.phase === 'count') {
        s.countLeft -= dt;
        if (s.countLeft <= 0) { s.countLeft = 0; s.phase = 'running'; }
      } else if (s.phase === 'running') {
        s.clock += dt;
      }
      return s.clock;
    };
    return s;
  }

  function overlayHtml(extra) {
    return '<div class="run-overlay" data-ov>' +
      '<div class="ov-kicker" data-ov-kicker></div>' +
      '<div class="ov-title" data-ov-title></div>' +
      '<div class="ov-sub" data-ov-sub></div>' +
      '<button type="button" class="btn primary" data-ov-btn>Start</button>' +
      (extra || '') +
      '</div>';
  }

  function syncOverlay(s, ov, cfg) {
    if (!ov) return;
    var kicker = $('[data-ov-kicker]', ov);
    var title = $('[data-ov-title]', ov);
    var sub = $('[data-ov-sub]', ov);
    var btn = $('[data-ov-btn]', ov);
    var show = true;
    if (s.phase === 'ready') {
      kicker.textContent = cfg.kicker || 'One run';
      title.textContent = cfg.readyTitle || 'Ready?';
      sub.textContent = cfg.readySub || '';
      btn.textContent = cfg.startLabel || 'Start';
      btn.hidden = false;
    } else if (s.phase === 'count') {
      kicker.textContent = 'Get ready';
      title.textContent = String(Math.max(1, Math.ceil(s.countLeft / 1000)));
      sub.textContent = '';
      btn.hidden = true;
    } else if (s.phase === 'paused') {
      kicker.textContent = 'Take your time';
      title.textContent = 'Paused';
      sub.textContent = 'The run waits for you.';
      btn.textContent = 'Resume';
      btn.hidden = false;
    } else {
      show = false;
    }
    if (ov.hidden === show) ov.hidden = !show;
    if (ov.classList.contains('show') !== show) ov.classList.toggle('show', show);
    if (btn.dataset.label !== btn.textContent) btn.dataset.label = btn.textContent;
  }

  function isTypingTarget(e) {
    var t = e.target;
    if (!t || !t.tagName) return false;
    return /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable;
  }

  function finishNow(ctx, result) {
    if (ctx.finished) return;
    ctx.finished = true;
    if (ctx.cleanup) ctx.cleanup();
    if (ctx.opts.onFinish) ctx.opts.onFinish(result);
  }

  function setActive(cleanup) {
    if (activeCleanup && activeCleanup !== cleanup) {
      try { activeCleanup(); } catch (e) {}
    }
    activeCleanup = cleanup;
  }

  function releaseActive(cleanup) {
    if (activeCleanup === cleanup) activeCleanup = null;
  }

  function mountGame(container, gameId, opts) {
    opts = opts || {};
    if (gameId === 'egg') return mountEgg(container, opts);
    if (gameId === 'beat') return mountBeat(container, opts);
    if (gameId === 'wisp') return mountWisp(container, opts);
    if (gameId === 'frog') return mountFrog(container, opts);
    if (gameId === 'echo') return mountEcho(container, opts);
    return null;
  }

  /* ---------- Frog & Palette (Catnap slice in an iframe) ---------- */
  function mountFrog(container, opts) {
    opts = opts || {};
    var ctx = { finished: false, opts: opts };
    var destroyed = false, sentReset = false, frame = null;
    var coop = opts.coop && /^[A-Za-z0-9]{4}$/.test(String(opts.coop.code || '')) ? opts.coop : null;
    var coopCode = coop ? String(coop.code).toUpperCase() : '';
    var gameTheme = opts.gameTheme || 'frog-pond';
    if (!FROG_THEME_PARAM.hasOwnProperty(gameTheme)) gameTheme = 'frog-pond';
    var themeParam = FROG_THEME_PARAM[gameTheme];
    var src = '../frog/';
    var qs = [];
    if (coop) {
      qs.push('room=' + encodeURIComponent(coopCode));
      if (coop.name) qs.push('name=' + encodeURIComponent(coop.name));
      if (coop.handle) qs.push('handle=' + encodeURIComponent(coop.handle));
    }
    if (themeParam) qs.push('theme=' + encodeURIComponent(themeParam));
    if (qs.length) src += '?' + qs.join('&');
    var hintDefault = coop ? 'Co-op room ' + coopCode + '. Both frogs count toward the same 16 drops.' : 'Finish Catnap to record your time. One run counts.';
    container.innerHTML = '<section class="run frog-run" data-game-theme="' + esc(gameTheme) + '" aria-label="Frog and Palette, Catnap">' +
      '<div class="run-head"><div><div class="kicker">Frog &amp; Palette' + (coop ? ' · Live co-op' : '') + '</div><h2>Catnap</h2></div><div class="run-timer" data-frog-status>Loading...</div></div>' +
      '<div class="frog-frame-wrap"><iframe class="frog-frame" src="' + src + '" title="Frog and Palette, Catnap game" allow="autoplay"></iframe></div>' +
      '<div class="run-hint" data-frog-hint>' + hintDefault + '</div>' +
      '</section>';
    frame = $('.frog-frame', container);
    var statusEl = $('[data-frog-status]', container), hintEl = $('[data-frog-hint]', container);
    function sendReset() {
      if (destroyed || !frame || !frame.contentWindow || coop) return;
      sentReset = true;
      try { frame.contentWindow.postMessage({ type: 'reset' }, '*'); } catch (e) {}
    }
    function onLoad() { if (!sentReset) sendReset(); }
    function onMessage(e) {
      if (destroyed || !frame || e.source !== frame.contentWindow) return;
      var d = e.data;
      if (!d || d.source !== 'blinker-frog') return;
      if (d.type === 'ready') {
        statusEl.textContent = 'Catnap ready';
        if (!sentReset) sendReset();
      } else if (d.type === 'started') {
        statusEl.textContent = 'Run started';
      } else if (d.type === 'progress') {
        var n = Number(d.value) || 0, total = Number(d.total) || 16;
        statusEl.textContent = n + ' / ' + total + ' drops';
        hintEl.textContent = d.hint || (n >= total ? 'Catnap is complete.' : hintDefault);
      } else if (d.type === 'reset') {
        statusEl.textContent = '0 / 16 drops';
      } else if (d.type === 'finished') {
        var v = d.value;
        if (ctx.finished || !v || v.completed !== true) return;
        var timeMs = Math.round(Number(v.timeMs));
        if (!isFinite(timeMs) || timeMs < 0) return;
        statusEl.textContent = (timeMs / 1000).toFixed(2) + ' s';
        finishNow(ctx, { game: 'frog', score: timeMs, res: timeMs, extra: { players: Number(v.players) === 2 ? 2 : 1, drops: Number(v.drops) || 16, timeMs: timeMs } });
      }
    }
    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (frame) frame.removeEventListener('load', onLoad);
      window.removeEventListener('message', onMessage);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    frame.addEventListener('load', onLoad);
    window.addEventListener('message', onMessage);
    setActive(cleanup);
    return { destroy: cleanup };
  }

  /* ---------- Egg Sprint ---------- */
  function mountEgg(container, opts) {
    var seed = (Number(opts.seed) >>> 0) || 1;
    var rng = C.mulberry32(seed);
    var DUR = 45000;
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    if (opts.autoStart) { s.phase = 'running'; s.countLeft = 0; s.last = (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
    var destroyed = false, raf = 0;
    var run = { coins: 0, earned: 0, golden: 0, opened: 0, lv: { egg: 0, hover: 0, auto: 0, mult: 0 } };
    var charge = 0, autoAcc = 0, hovering = false, held = null, keyHeld = false;
    var dirty = true, lastClock = 0, lastHint = '', lastProgressAt = -1;

    container.innerHTML = '<section class="run egg-run" data-game-theme="' + esc(opts.gameTheme || 'egg-sunny') + '" data-egg-theme="' + esc(opts.eggTheme || 'sunny') + '" data-egg-hat="' + esc(opts.eggHat || 'none') + '" aria-label="Egg Sprint">' +
      '<div class="run-head"><div><div class="kicker">Arcade</div><h2>Egg Sprint</h2></div><div class="run-timer" data-timer>45.0 s</div></div>' +
      '<div class="run-bar"><i data-bar style="width:100%"></i></div>' +
      '<div class="egg-arena">' +
        '<div class="egg-pop" data-pop aria-hidden="true"></div>' +
        '<div class="egg-ring" data-ring aria-hidden="true"></div>' +
        '<button type="button" class="egg-btn" data-egg aria-label="Hover, hold a finger or hold Space to open eggs">' +
          '<svg class="egg-charge" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="116" stroke="rgba(184,153,207,.25)" stroke-width="4" fill="none"/><circle cx="120" cy="120" r="116" pathLength="1" stroke="#ffca64" stroke-width="5" fill="none" stroke-linecap="round" data-fill stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90 120 120)"/></svg>' +
          '<span class="egg-shell"><span class="egg-face" aria-hidden="true"><i class="egg-eye l"></i><i class="egg-eye r"></i><i class="egg-blush bl"></i><i class="egg-blush br"></i><i class="egg-mouth"></i></span><span class="egg-hat" aria-hidden="true"></span></span>' +
        '</button>' +
        '<div class="egg-gold" data-goldbanner aria-hidden="true">GOLDEN EGG!</div>' +
      '</div>' +
      '<div class="egg-hud">' +
        '<div class="egg-count"><span>Eggs owned</span><b data-opened>0</b></div>' +
        '<div class="egg-count coins"><span>Coins earned this run</span><b data-earned>0</b></div>' +
      '</div>' +
      '<div class="egg-stats"><span><b data-coins>0</b> coins to spend</span><span><b data-gold>0</b> golden</span><span data-rates>Hover 5/s, auto 0/s</span></div>' +
      '<div class="egg-upgrades" data-upgrades></div>' +
      '<div class="run-hint" data-hint>Hover or hold the egg. Buy upgrades as coins come in.</div>' +
      overlayHtml() +
      '</section>';

    var eggBtn = $('[data-egg]', container), ov = $('[data-ov]', container);
    var fill = $('[data-fill]', container), timerEl = $('[data-timer]', container), barEl = $('[data-bar]', container);
    var earnedEl = $('[data-earned]', container), openedEl = $('[data-opened]', container), coinsEl = $('[data-coins]', container), goldEl = $('[data-gold]', container), ratesEl = $('[data-rates]', container);
    var hintEl = $('[data-hint]', container), popEl = $('[data-pop]', container), goldBanner = $('[data-goldbanner]', container);
    var ringEl = $('[data-ring]', container), upgEl = $('[data-upgrades]', container);
    var rows = {};
    var goldTimer = 0;

    function rollRarity() {
      var total = 0, i;
      for (i = 0; i < RARITIES.length; i++) total += RARITIES[i].weight;
      var x = rng() * total;
      for (i = 0; i < RARITIES.length; i++) { x -= RARITIES[i].weight; if (x < 0) return RARITIES[i]; }
      return RARITIES[RARITIES.length - 1];
    }
    function openEgg() {
      var r = rollRarity();
      var gain = eggValue(run.lv.egg) * r.mult * eggMult(run.lv.mult);
      run.coins += gain; run.earned += gain; run.opened++;
      if (r.id === 'golden') run.golden++;
      dirty = true;
      if (!opts.reduce) {
        popEl.textContent = r.name + ' +' + fmt(gain);
        popEl.classList.remove('on'); void popEl.offsetWidth; popEl.classList.add('on');
        if (r.id === 'golden') {
          goldBanner.classList.remove('on'); void goldBanner.offsetWidth; goldBanner.classList.add('on');
          ringEl.classList.remove('on'); void ringEl.offsetWidth; ringEl.classList.add('on');
          clearTimeout(goldTimer);
          goldTimer = setTimeout(function () { goldBanner.classList.remove('on'); }, 1100);
        }
      } else if (r.id === 'golden') {
        popEl.textContent = 'GOLDEN +' + fmt(gain);
      }
    }
    function buildRows() {
      EGG_UPGRADES.forEach(function (up) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'egg-upg'; b.dataset.id = up.id;
        b.innerHTML = '<span class="egg-upg-head"><span class="egg-upg-name"></span><span class="egg-upg-lv"></span></span><span class="egg-upg-desc"></span><span class="egg-upg-cost"></span>';
        rows[up.id] = { btn: b, lv: $('.egg-upg-lv', b), desc: $('.egg-upg-desc', b), cost: $('.egg-upg-cost', b) };
        $('.egg-upg-name', b).textContent = up.name;
        b.addEventListener('click', function () {
          if (s.phase !== 'running' || s.done) return;
          var lvNow = run.lv[up.id];
          if (lvNow >= up.max) return;
          var cost = eggCost(up, lvNow);
          if (run.coins < cost) return;
          run.coins -= cost; run.lv[up.id]++; dirty = true;
        });
        upgEl.appendChild(b);
      });
    }
    function renderRows() {
      EGG_UPGRADES.forEach(function (up) {
        var row = rows[up.id];
        if (!row) return;
        var lv = run.lv[up.id], maxed = lv >= up.max, cost = eggCost(up, lv);
        row.lv.textContent = 'Lv ' + lv + '/' + up.max;
        row.desc.textContent = eggDesc(up, lv, maxed);
        row.cost.textContent = maxed ? 'MAX' : fmt(cost);
        row.btn.className = 'egg-upg' + (maxed ? ' max' : (s.phase === 'running' && run.coins >= cost ? ' can' : ''));
        row.btn.disabled = maxed || s.phase !== 'running' || run.coins < cost;
        row.btn.setAttribute('aria-label', maxed ? up.name + ' is at max level' : 'Buy ' + up.name + ' for ' + fmt(cost) + ' coins');
      });
      earnedEl.textContent = fmt(run.earned);
      openedEl.textContent = fmt(run.opened);
      coinsEl.textContent = fmt(run.coins);
      goldEl.textContent = String(run.golden);
      ratesEl.textContent = 'Hover ' + eggHover(run.lv.hover) + '/s, auto ' + eggAuto(run.lv.auto) + '/s';
    }
    function setHover(v) {
      if (s.phase !== 'running' || s.done) v = false;
      if (hovering === v) return;
      hovering = v;
      if (!v) charge = 0;
      eggBtn.classList.toggle('charging', v);
    }
    function stopHover() { held = null; setHover(false); }

    var onVis = function () {
      if (document.hidden) { stopHover(); s.pause(); }
    };
    var onDown = function (e) {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      if (s.phase !== 'running') return;
      e.preventDefault(); held = e.pointerId;
      try { eggBtn.setPointerCapture(held); } catch (err) {}
      setHover(true);
    };
    var onUp = function (e) { if (e.pointerId === held) stopHover(); };
    var onKey = function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (isTypingTarget(e)) return;
      if (s.phase === 'running') {
        e.preventDefault();
        if (e.repeat) return;
        keyHeld = true; setHover(true);
      } else if (s.phase === 'ready' || s.phase === 'paused') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); s.start();
      }
    };
    var onKeyUp = function (e) {
      if ((e.key === ' ' || e.key === 'Enter') && keyHeld) { keyHeld = false; setHover(false); }
    };
    var onBlur = function () { keyHeld = false; stopHover(); };

    eggBtn.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') setHover(true); });
    eggBtn.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') stopHover(); });
    eggBtn.addEventListener('pointerdown', onDown);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { eggBtn.addEventListener(ev, onUp); });
    eggBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    $('[data-ov-btn]', ov).addEventListener('click', function () { s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(goldTimer);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);
    buildRows();
    renderRows();

    function frame(now) {
      if (destroyed) return;
      var c = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        var dt = Math.max(0, Math.min(0.25, (c - lastClock) / 1000));
        lastClock = c;
        if (hovering) {
          charge += dt * eggHover(run.lv.hover);
          while (charge >= 1) { charge -= 1; openEgg(); }
        } else charge = 0;
        autoAcc += dt * eggAuto(run.lv.auto);
        while (autoAcc >= 1) { autoAcc -= 1; openEgg(); }
        var left = Math.max(0, DUR - c);
        timerEl.textContent = (left / 1000).toFixed(1) + ' s';
        barEl.style.width = (left / DUR * 100).toFixed(1) + '%';
        if (dirty) { renderRows(); dirty = false; }
        if (opts.onProgress && (dirty || lastProgressAt < 0 || now - lastProgressAt >= 120)) {
          lastProgressAt = now;
          try { opts.onProgress({ score: Math.floor(run.earned), progress: run.opened, eggs: run.opened, extra: { golden: run.golden, opened: run.opened } }); } catch (err) {}
        }
        var hint = hovering ? 'Opening eggs...' : (matchMedia('(pointer: coarse)').matches ? 'Hold the egg to open. Buy upgrades as coins come in.' : 'Hover the egg. Buy upgrades as coins come in.');
        if (hint !== lastHint) { hintEl.textContent = hint; lastHint = hint; }
        if (c >= DUR) { s.done = true; s.phase = 'done'; finishNow(ctx, { game: 'egg', score: Math.floor(run.earned), extra: { golden: run.golden, opened: run.opened } }); return; }
      } else {
        lastClock = c;
        if (dirty) { renderRows(); dirty = false; }
      }
      fill.style.strokeDashoffset = (s.phase === 'running' && hovering) ? String(1 - charge) : '1';
      syncOverlay(s, ov, {
        kicker: 'Egg Sprint, 45 seconds',
        readyTitle: 'Ready to sprint?',
        readySub: 'Hover or hold the egg to open it. Buy upgrades as coins come in. For 45 seconds, all four upgrades can reach max. Score is all coins earned.',
        startLabel: 'Start run'
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  /* ---------- Beat Blink (4K falling notes) ---------- */
  var BEAT_LANE_COLORS = ['#8af7ff', '#ff9ecb', '#ffd661', '#b79bff'];
  var BEAT_THEME_COLORS = {
    'beat-neon': BEAT_LANE_COLORS,
    'beat-violet': ['#d6b3ff', '#ff9ecb', '#8af7ff', '#ffe45e'],
    'beat-synth': ['#ffb07a', '#ff6b8a', '#ffd661', '#ff9ecb']
  };
  var FROG_THEME_PARAM = { 'frog-pond': '', 'frog-sunset': 'sunset', 'frog-mint': 'mint' };
  var BEAT_FALL_MS = 1600;
  var BEAT_KEY_HINT = 'Click a key label and press a new key to rebind it. Tap a lane to hit.';
  function cleanBeatKeys(keys) {
    var out = [];
    for (var i = 0; i < 4; i++) {
      var k = keys && typeof keys[i] === 'string' ? keys[i].trim().toLowerCase().slice(0, 12) : '';
      out.push(k || C.BEAT_DEFAULT_KEYS[i]);
    }
    return out;
  }
  function mountBeat(container, opts) {
    opts = opts || {};
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    if (opts.autoStart) { s.phase = 'running'; s.countLeft = 0; s.last = (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
    var destroyed = false, raf = 0;
    var keys = cleanBeatKeys(opts.keys);
    var beatBest = opts.beatBest || {};
    var fixedSong = !!C.BEAT_SONG_BY_ID[opts.songId];
    var song = fixedSong ? C.BEAT_SONG_BY_ID[opts.songId] : C.BEAT_SONGS[0];
    var chart = null, notes = [], grades = [], counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    var score = 0, combo = 0, maxCombo = 0, accSum = 0, judged = 0;
    var feedback = '', feedbackKind = '', feedbackUntil = 0;
    var rebind = -1, pressFlash = [-1, -1, -1, -1], pressUntil = [0, 0, 0, 0];
    var musicStarted = false, actx = null, lastProgressAt = -1, layout = { w: 0, h: 0, dpr: 1 };
    var gameTheme = opts.gameTheme || 'beat-neon';
    var laneColors = BEAT_THEME_COLORS[gameTheme] || BEAT_LANE_COLORS;

    var laneButtonsHtml = '';
    for (var li = 0; li < 4; li++) {
      laneButtonsHtml += '<div class="beat-lane-col">' +
        '<button type="button" class="beat-key-btn" data-key-btn="' + li + '">' + esc(keys[li].toUpperCase()) + '</button>' +
        '<button type="button" class="beat-lane lane-' + li + '" data-lane="' + li + '" aria-label="Lane ' + (li + 1) + ', tap to hit"></button>' +
        '</div>';
    }
    container.innerHTML = '<section class="run beat-run" data-game-theme="' + esc(gameTheme) + '" aria-label="Beat Blink">' +
      '<div class="run-head"><div><div class="kicker">Arcade' + (fixedSong ? ' · Live versus' : '') + '</div><h2>Beat Blink</h2></div><div class="run-timer" data-timer>0 / ' + C.BEAT_NOTES + '</div></div>' +
      '<div class="run-bar"><i data-bar style="width:0%"></i></div>' +
      '<div class="beat-songbar"><div><b data-song-title></b><span data-song-meta></span></div>' +
        '<div class="beat-readout"><span>Score <b data-score>0</b></span><span>Combo <b data-combo>0</b></span><span>Acc <b data-acc>100%</b></span></div></div>' +
      '<div class="beat-songs" data-songs' + (fixedSong ? ' hidden' : '') + '></div>' +
      '<canvas class="beat-canvas" data-canvas role="application" aria-label="Four lane falling note field. Tap a lane or press its key when notes reach the line."></canvas>' +
      '<div class="beat-feedback" data-feedback aria-live="polite"></div>' +
      '<div class="beat-lanes" data-lanes>' + laneButtonsHtml + '</div>' +
      '<div class="beat-playrow"><button type="button" class="btn primary small" data-play' + (fixedSong ? ' hidden' : '') + '>Play this song</button><span class="small muted" data-keyhint>' + esc(BEAT_KEY_HINT) + '</span></div>' +
      '<div class="beat-rules">Hit notes on the line. Perfect plus or minus 60 ms is 40 pts, Great 110 ms is 25, Good 160 ms is 10. Misses reset your combo. Best score is saved for each song.</div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), timerEl = $('[data-timer]', container), barEl = $('[data-bar]', container);
    var scoreEl = $('[data-score]', container), comboEl = $('[data-combo]', container), accEl = $('[data-acc]', container);
    var titleEl = $('[data-song-title]', container), metaEl = $('[data-song-meta]', container);
    var songsEl = $('[data-songs]', container), cvs = $('[data-canvas]', container), g2 = cvs.getContext('2d');
    var fbEl = $('[data-feedback]', container), keyHintEl = $('[data-keyhint]', container);
    var playBtn = $('[data-play]', container), laneBtns = Array.prototype.slice.call(container.querySelectorAll('.beat-lane'));
    var keyBtns = Array.prototype.slice.call(container.querySelectorAll('[data-key-btn]'));

    function setKeyHint(text) { if (keyHintEl) keyHintEl.textContent = text || BEAT_KEY_HINT; }
    function resolvedCount() { var n = 0; for (var i = 0; i < notes.length; i++) if (notes[i].resolved) n++; return n; }
    function renderKeys() {
      for (var i = 0; i < keyBtns.length; i++) {
        var editing = rebind === i;
        keyBtns[i].textContent = editing ? '...' : keys[i].toUpperCase();
        keyBtns[i].classList.toggle('editing', editing);
        keyBtns[i].setAttribute('aria-label', 'Lane ' + (i + 1) + ' key ' + keys[i].toUpperCase() + '. Click and press a new key to rebind.');
      }
    }
    function renderSongs() {
      if (fixedSong) { songsEl.hidden = true; return; }
      var html = '';
      C.BEAT_SONGS.forEach(function (item) {
        var ch = C.beatChart(item.id);
        var best = Math.max(0, Math.floor(Number(beatBest[item.id]) || 0));
        html += '<button type="button" class="beat-song' + (item.id === song.id ? ' on' : '') + '" data-song="' + esc(item.id) + '">' +
          '<b>' + esc(item.title) + '</b><span>' + (ch.durationMs / 1000).toFixed(1) + ' s · ' + item.bpm + ' bpm · Best ' + (best ? best + ' pts' : 'none') + '</span></button>';
      });
      songsEl.innerHTML = html;
      Array.prototype.slice.call(songsEl.querySelectorAll('[data-song]')).forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (s.phase !== 'ready') return;
          var id = btn.getAttribute('data-song');
          if (!C.BEAT_SONG_BY_ID[id] || id === song.id) return;
          resetSong(id);
          s.reset();
        });
      });
    }
    function resetSong(id) {
      song = C.BEAT_SONG_BY_ID[id] || C.BEAT_SONGS[0];
      chart = C.beatChart(song.id);
      notes = chart.notes.map(function (n) { return { i: n.i, lane: n.lane, timeMs: n.timeMs, resolved: false, grade: '' }; });
      grades = []; counts = { perfect: 0, great: 0, good: 0, miss: 0 };
      score = 0; combo = 0; maxCombo = 0; accSum = 0; judged = 0; feedback = ''; feedbackKind = ''; feedbackUntil = 0;
      musicStarted = false; lastProgressAt = -1;
      titleEl.textContent = song.title;
      metaEl.textContent = (chart.durationMs / 1000).toFixed(1) + ' s · ' + song.bpm + ' bpm · ' + chart.total + ' notes';
      fbEl.textContent = ''; fbEl.className = 'beat-feedback';
      renderSongs();
      updateReadout(0);
    }
    function updateReadout(clock) {
      scoreEl.textContent = String(score);
      comboEl.textContent = String(combo);
      accEl.textContent = (judged ? (accSum / judged).toFixed(1) : '100.0') + '%';
      timerEl.textContent = resolvedCount() + ' / ' + notes.length;
      barEl.style.width = (chart ? Math.min(100, Math.max(0, clock) / chart.durationMs * 100) : 0).toFixed(1) + '%';
    }
    function showFeedback(text, kind, clock) {
      feedback = text; feedbackKind = kind; feedbackUntil = clock + 430;
      fbEl.textContent = text; fbEl.className = 'beat-feedback' + (kind ? ' ' + kind : '');
    }
    function addResult(grade, clock) {
      counts[grade]++; grades.push(grade); judged++;
      if (grade === 'miss') { combo = 0; }
      else {
        combo++; if (combo > maxCombo) maxCombo = combo;
        score += C.BEAT_POINTS[grade];
        accSum += grade === 'perfect' ? 100 : grade === 'great' ? 70 : 40;
      }
      void clock;
    }
    function advanceMisses(clock) {
      var missed = 0;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.resolved) continue;
        if (clock > n.timeMs + C.BEAT_WINDOWS.miss) {
          n.resolved = true; n.grade = 'miss';
          addResult('miss', clock); missed++;
        }
      }
      if (missed) showFeedback('Miss', 'miss', clock);
    }
    function ensureAudio() {
      try {
        if (!actx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          actx = new AC();
        }
        if (actx.state === 'suspended') { try { actx.resume(); } catch (err) {} }
        return actx;
      } catch (err) { return null; }
    }
    function chiptune(ac, midi, at, dur, type, vol) {
      try {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = type;
        o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(vol, at + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(0.08, dur));
        o.connect(g); g.connect(ac.destination);
        o.start(at); o.stop(at + Math.max(0.08, dur) + 0.04);
      } catch (err) {}
    }
    function startMusic() {
      if (musicStarted || !chart) return;
      musicStarted = true;
      setTimeout(function () {
        if (destroyed || !chart) return;
        var ac = ensureAudio();
        if (!ac) return;
        try {
          var base = ac.currentTime + 0.05;
          var stepQ = (chart.stepMs * 2) / 1000;
          var gameNow = s.clock;
          var leadLeft = Math.max(0.02, (1400 - gameNow) / 1000);
          var remainSec = Math.max(0, (chart.durationMs - gameNow) / 1000);
          var idx = 0;
          for (var t = leadLeft; t < remainSec - 0.06; t += stepQ, idx++) {
            var note = song.melody[idx % song.melody.length];
            chiptune(ac, note, base + t, stepQ * 0.78, 'square', 0.032);
            if (idx % 2 === 0) {
              var bass = song.bass[(idx / 2) % song.bass.length];
              chiptune(ac, bass, base + t, stepQ * 1.7, 'triangle', 0.05);
            }
          }
        } catch (err) {}
      }, 0);
    }
    function hitLane(lane, fromPointer) {
      if (s.phase !== 'running' || ctx.finished) return;
      if (fromPointer) ensureAudio();
      var clock = s.clock;
      advanceMisses(clock);
      pressFlash[lane] = clock; pressUntil[lane] = clock + 120;
      var target = null, bestDelta = 1e9;
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.resolved || n.lane !== lane) continue;
        var d = Math.abs(clock - n.timeMs);
        if (d <= C.BEAT_WINDOWS.good && d < bestDelta) { target = n; bestDelta = d; }
      }
      if (!target) return;
      var j = C.beatJudge(clock - target.timeMs);
      if (!j) return;
      target.resolved = true; target.grade = j.grade;
      addResult(j.grade, clock);
      showFeedback(j.grade.toUpperCase() + ' +' + j.points, j.grade, clock);
      updateReadout(clock);
    }
    function normKey(e) { return e.key === ' ' ? 'space' : String(e.key || '').toLowerCase(); }
    function isModifierOnly(k) { return k === 'shift' || k === 'control' || k === 'alt' || k === 'meta' || k === 'capslock' || k === 'tab'; }
    var onKey = function (e) {
      if (destroyed) return;
      if (rebind >= 0) {
        if (e.key === 'Escape') { e.preventDefault(); rebind = -1; renderKeys(); setKeyHint(BEAT_KEY_HINT); return; }
        var rk = normKey(e);
        if (!rk || isModifierOnly(rk)) return;
        e.preventDefault();
        rk = rk.slice(0, 12);
        for (var i = 0; i < 4; i++) if (i !== rebind && keys[i] === rk) keys[i] = keys[rebind];
        var lane = rebind;
        keys[lane] = rk; rebind = -1;
        renderKeys();
        setKeyHint('Lane ' + (lane + 1) + ' is now ' + rk.toUpperCase() + '. Click any key label to change it again.');
        if (typeof opts.onKeysChange === 'function') { try { opts.onKeysChange(keys.slice()); } catch (err) {} }
        return;
      }
      if (isTypingTarget(e)) return;
      var k = normKey(e);
      if (s.phase === 'running') {
        if (e.repeat) return;
        var hit = keys.indexOf(k);
        if (hit >= 0) { e.preventDefault(); hitLane(hit, true); }
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && (s.phase === 'ready' || s.phase === 'paused')) {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); ensureAudio(); s.start();
      }
    };
    keyBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.preventDefault();
        var idx = parseInt(btn.getAttribute('data-key-btn'), 10);
        if (!isFinite(idx)) return;
        rebind = rebind === idx ? -1 : idx;
        renderKeys();
        setKeyHint(rebind >= 0 ? 'Press a new key for lane ' + (idx + 1) + '. Esc cancels.' : BEAT_KEY_HINT);
      });
    });
    laneBtns.forEach(function (btn) {
      btn.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        hitLane(parseInt(btn.getAttribute('data-lane'), 10), true);
      });
      btn.addEventListener('click', function (e) { e.preventDefault(); });
    });
    cvs.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (s.phase !== 'running' || ctx.finished) return;
      e.preventDefault();
      var rect = cvs.getBoundingClientRect();
      if (rect.width <= 0) return;
      var lane = Math.max(0, Math.min(3, Math.floor((e.clientX - rect.left) / rect.width * 4)));
      hitLane(lane, true);
    });
    playBtn.addEventListener('click', function () { ensureAudio(); s.start(); });
    var onVis = function () { if (document.hidden) s.pause(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    $('[data-ov-btn]', ov).addEventListener('click', function () { ensureAudio(); s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      try { if (actx && actx.close) actx.close(); } catch (err) {}
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);
    renderKeys();
    resetSong(song.id);
    if (fixedSong) { playBtn.hidden = true; }

    function rounded(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      g2.beginPath();
      g2.moveTo(x + r, y); g2.lineTo(x + w - r, y); g2.quadraticCurveTo(x + w, y, x + w, y + r);
      g2.lineTo(x + w, y + h - r); g2.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      g2.lineTo(x + r, y + h); g2.quadraticCurveTo(x, y + h, x, y + h - r);
      g2.lineTo(x, y + r); g2.quadraticCurveTo(x, y, x + r, y); g2.closePath();
    }
    function sizeCanvas() {
      var rect = cvs.getBoundingClientRect();
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.max(200, Math.round(rect.width || 300)), h = Math.max(160, Math.round(rect.height || 240));
      if (layout.w !== w || layout.h !== h || layout.dpr !== dpr) {
        layout.w = w; layout.h = h; layout.dpr = dpr;
        cvs.width = Math.round(w * dpr); cvs.height = Math.round(h * dpr);
      }
    }
    function draw(clock) {
      if (!chart) return;
      sizeCanvas();
      var w = layout.w, h = layout.h, dpr = layout.dpr;
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
      g2.clearRect(0, 0, w, h);
      var padX = 5, laneW = (w - padX * 2) / 4, hitY = h - 36;
      for (var l = 0; l < 4; l++) {
        var lx = padX + l * laneW;
        var grd = g2.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, 'rgba(255,255,255,0.025)');
        grd.addColorStop(0.82, 'rgba(255,255,255,0.055)');
        grd.addColorStop(1, 'rgba(255,255,255,0.02)');
        g2.fillStyle = grd; g2.fillRect(lx, 0, laneW, h);
        var pressed = s.phase === 'running' && clock < pressUntil[l];
        if (pressed) { g2.fillStyle = 'rgba(255,255,255,0.09)'; g2.fillRect(lx, 0, laneW, h); }
        g2.strokeStyle = 'rgba(255,255,255,0.1)'; g2.lineWidth = 1;
        g2.beginPath(); g2.moveTo(lx, 0); g2.lineTo(lx, h); g2.stroke();
        g2.strokeStyle = laneColors[l]; g2.globalAlpha = pressed ? 0.85 : 0.45; g2.lineWidth = pressed ? 3 : 2;
        g2.beginPath(); g2.moveTo(lx + 4, hitY); g2.lineTo(lx + laneW - 4, hitY); g2.stroke();
        g2.globalAlpha = 1;
        if (l > 0) laneBtns[l - 1].classList.toggle('on', pressed);
      }
      laneBtns[3].classList.toggle('on', s.phase === 'running' && clock < pressUntil[3]);
      g2.strokeStyle = 'rgba(255,255,255,0.1)'; g2.beginPath(); g2.moveTo(w - padX, 0); g2.lineTo(w - padX, h); g2.stroke();
      for (var i = 0; i < notes.length; i++) {
        var n = notes[i];
        if (n.resolved) continue;
        var delta = n.timeMs - clock;
        if (delta > BEAT_FALL_MS || delta < -C.BEAT_WINDOWS.good) continue;
        var y = hitY - (delta / BEAT_FALL_MS) * (hitY - 12) - 6;
        var nx = padX + n.lane * laneW + laneW * 0.14;
        var nw = laneW * 0.72;
        g2.save();
        g2.shadowColor = laneColors[n.lane]; g2.shadowBlur = 12;
        g2.fillStyle = laneColors[n.lane];
        rounded(nx, y, nw, 13, 6); g2.fill();
        g2.restore();
      }
    }
    function syncBeatOverlay() {
      var show = false, kicker = '', title = '', sub = '', btnLabel = 'Resume', btnHidden = true;
      if (s.phase === 'count') { show = true; kicker = 'Get ready'; title = String(Math.max(1, Math.ceil(s.countLeft / 1000))); sub = song.title; }
      else if (s.phase === 'paused') { show = true; kicker = 'Take your time'; title = 'Paused'; sub = 'The song waits for you.'; btnLabel = 'Resume'; btnHidden = false; }
      var btn = $('[data-ov-btn]', ov);
      if (!show) {
        if (!ov.hidden) ov.hidden = true;
        if (ov.classList.contains('show')) ov.classList.remove('show');
      } else {
        $('[data-ov-kicker]', ov).textContent = kicker;
        $('[data-ov-title]', ov).textContent = title;
        $('[data-ov-sub]', ov).textContent = sub;
        btn.textContent = btnLabel; btn.hidden = btnHidden;
        if (ov.hidden) ov.hidden = false;
        if (!ov.classList.contains('show')) ov.classList.add('show');
      }
      playBtn.hidden = fixedSong || s.phase !== 'ready';
    }

    function frame(now) {
      if (destroyed) return;
      var clock = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        startMusic();
        advanceMisses(clock);
        if (feedback && clock > feedbackUntil) { feedback = ''; feedbackKind = ''; fbEl.textContent = ''; fbEl.className = 'beat-feedback'; }
        draw(clock);
        updateReadout(clock);
        if (opts.onProgress && (lastProgressAt < 0 || now - lastProgressAt >= 120)) {
          lastProgressAt = now;
          try { opts.onProgress({ score: score, progress: resolvedCount(), total: notes.length, accuracy: judged ? Math.round(accSum / judged * 10) / 10 : 100, extra: { songId: song.id, combo: maxCombo } }); } catch (err) {}
        }
        if (clock >= chart.durationMs) {
          for (var i = 0; i < notes.length; i++) {
            if (!notes[i].resolved) { notes[i].resolved = true; notes[i].grade = 'miss'; counts.miss++; grades.push('miss'); judged++; }
          }
          combo = 0;
          s.done = true; s.phase = 'done';
          var summary = C.beatScore(grades);
          finishNow(ctx, { game: 'beat', score: summary.score, extra: {
            songId: song.id, songTitle: song.title, accuracy: summary.accuracy, combo: summary.maxCombo,
            counts: summary.counts, hits: summary.hits, perfect: summary.counts.perfect, great: summary.counts.great,
            good: summary.counts.good, miss: summary.counts.miss, total: notes.length
          } });
          return;
        }
      } else {
        draw(s.phase === 'ready' ? 0 : clock);
      }
      syncBeatOverlay();
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  /* ---------- Wisp Catch ---------- */
  function mountWisp(container, opts) {
    var seed = (Number(opts.seed) >>> 0) || 1;
    var rng = C.mulberry32(seed);
    var DUR = 30000;
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    if (opts.autoStart) { s.phase = 'running'; s.countLeft = 0; s.last = (typeof performance !== 'undefined' ? performance.now() : Date.now()); }
    var destroyed = false, raf = 0;
    var wisps = [], score = 0, spawned = 0, lastProgressAt = -1;
    var SPAWN0 = 400, SPAWN_GAP = 650, COUNT = 46;
    for (var i = 0; i < COUNT; i++) {
      wisps.push({
        spawnAt: SPAWN0 + i * SPAWN_GAP,
        x: 0.1 + rng() * 0.8,
        y: 0.14 + rng() * 0.72,
        gold: rng() < 0.1,
        life: 1300 + rng() * 500,
        dom: null,
        caught: false
      });
    }
    for (i = 0; i < wisps.length; i++) { wisps[i].expiresAt = wisps[i].spawnAt + wisps[i].life; }

    container.innerHTML = '<section class="run wisp-run" data-game-theme="' + esc(opts.gameTheme || 'wisp-moon') + '" aria-label="Wisp Catch">' +
      '<div class="run-head"><div><div class="kicker">Arcade</div><h2>Wisp Catch</h2></div><div class="run-timer" data-timer>30.0 s</div></div>' +
      '<div class="run-bar"><i data-bar style="width:100%"></i></div>' +
      '<div class="wisp-field" data-field>' +
        '<div class="wisp-score"><span>Caught</span><b data-score>0</b></div>' +
        '<div class="wisp-empty" data-empty aria-hidden="true"></div>' +
      '</div>' +
      '<div class="run-hint">Tap a wisp before it fades. Gold is worth 5. One point for every other wisp.</div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), field = $('[data-field]', container), scoreEl = $('[data-score]', container);
    var timerEl = $('[data-timer]', container), barEl = $('[data-bar]', container), emptyEl = $('[data-empty]', container);

    function makeWisp(w) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'wisp' + (w.gold ? ' gold' : '');
      b.setAttribute('aria-label', w.gold ? 'Golden wisp, tap to catch' : 'Wisp, tap to catch');
      b.dataset.idx = String(wisps.indexOf(w));
      b.style.left = (w.x * 100).toFixed(2) + '%';
      b.style.top = (w.y * 100).toFixed(2) + '%';
      b.innerHTML = '<i></i>';
      field.appendChild(b);
      w.dom = b;
    }
    function onFieldDown(e) {
      if (s.phase !== 'running' || ctx.finished) return;
      var b = e.target && e.target.closest ? e.target.closest('.wisp') : null;
      if (!b) return;
      e.preventDefault();
      var idx = parseInt(b.dataset.idx, 10);
      var w = wisps[idx];
      if (!w || w.caught || !w.dom) return;
      w.caught = true;
      score += w.gold ? 5 : 1;
      scoreEl.textContent = String(score);
      if (w.dom && w.dom.parentNode) w.dom.parentNode.removeChild(w.dom);
      w.dom = null;
    }
    var onVis = function () { if (document.hidden) s.pause(); };
    var onKey = function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (isTypingTarget(e)) return;
      if (s.phase === 'ready' || s.phase === 'paused') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); s.start();
      }
    };
    field.addEventListener('pointerdown', onFieldDown);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('keydown', onKey);
    $('[data-ov-btn]', ov).addEventListener('click', function () { s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);

    function frame(now) {
      if (destroyed) return;
      var clock = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        while (spawned < wisps.length && wisps[spawned].spawnAt <= clock) {
          if (wisps[spawned].expiresAt > clock) makeWisp(wisps[spawned]);
          spawned++;
        }
        for (var i = 0; i < spawned; i++) {
          var w = wisps[i];
          if (w.dom && clock > w.expiresAt) {
            if (w.dom.parentNode) w.dom.parentNode.removeChild(w.dom);
            w.dom = null;
          }
        }
        var left = Math.max(0, DUR - clock);
        timerEl.textContent = (left / 1000).toFixed(1) + ' s';
        barEl.style.width = (left / DUR * 100).toFixed(1) + '%';
        emptyEl.style.display = spawned > 0 ? 'none' : '';
        if (opts.onProgress && (lastProgressAt < 0 || now - lastProgressAt >= 120)) {
          lastProgressAt = now;
          try { opts.onProgress({ score: score, progress: score, extra: { caught: score } }); } catch (err) {}
        }
        if (clock >= DUR) {
          s.done = true; s.phase = 'done';
          finishNow(ctx, { game: 'wisp', score: score, extra: { caught: score } });
          return;
        }
      }
      syncOverlay(s, ov, {
        kicker: 'Wisp Catch, 30 seconds',
        readyTitle: 'Catch the light',
        readySub: 'Tap a wisp before it fades. Normal wisps are 1 point. Gold ones are 5.',
        startLabel: 'Start catching'
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  /* ---------- Echo (unlockable) ---------- */
  function mountEcho(container, opts) {
    var seed = (Number(opts.seed) >>> 0) || 1;
    var rng = C.mulberry32(seed);
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    var destroyed = false, raf = 0;
    var ROUNDS = 8, LIVES = 3, STEP = 440, ON = 290, GAP = 700;
    var seq = [];
    for (var i = 0; i < 10; i++) seq.push(Math.floor(rng() * 4));
    var round = 0, lives = LIVES, score = 0, inputPos = 0, echoPhase = 'show', showStart = 300, failAt = 0;
    var flashPad = -1, flashUntil = 0, lastActive = -9, lastRound = '', lastLives = -1, lastHint = '';

    container.innerHTML = '<section class="run echo-run" aria-label="Echo">' +
      '<div class="run-head"><div><div class="kicker">Arcade</div><h2>Echo</h2></div><div class="run-timer" data-timer>Round 1 / 8</div></div>' +
      '<div class="echo-meta"><span data-lives>3 lives</span><span data-status>Watch the pads</span></div>' +
      '<div class="echo-pads" data-pads>' +
        '<button type="button" class="echo-pad p1" data-pad="0" aria-label="Pad 1"><i></i></button>' +
        '<button type="button" class="echo-pad p2" data-pad="1" aria-label="Pad 2"><i></i></button>' +
        '<button type="button" class="echo-pad p3" data-pad="2" aria-label="Pad 3"><i></i></button>' +
        '<button type="button" class="echo-pad p4" data-pad="3" aria-label="Pad 4"><i></i></button>' +
      '</div>' +
      '<div class="run-hint" data-hint>Watch the pads, then repeat the echo in order. Keys 1 to 4 also work.</div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), padsEl = $('[data-pads]', container), padEls = container.querySelectorAll('.echo-pad');
    var timerEl = $('[data-timer]', container), livesEl = $('[data-lives]', container), statusEl = $('[data-status]', container), hintEl = $('[data-hint]', container);

    function setPads(active) {
      if (active === lastActive) return;
      lastActive = active;
      for (var n = 0; n < padEls.length; n++) padEls[n].classList.toggle('on', n === active);
    }
    function startShow(at) {
      echoPhase = 'show'; showStart = at; inputPos = 0;
    }
    function tap(i) {
      if (s.phase !== 'running' || ctx.finished || echoPhase !== 'input') return;
      var clock = s.clock;
      var len = round + 3;
      if (seq[inputPos] === i) {
        flashPad = i; flashUntil = clock + 180;
        inputPos++;
        if (inputPos >= len) {
          score += 100; round++;
          if (round >= ROUNDS) {
            s.done = true; s.phase = 'done';
            finishNow(ctx, { game: 'echo', score: score + lives * 10, extra: { rounds: round, lives: lives } });
            return;
          }
          startShow(clock + GAP);
        }
      } else {
        lives--;
        flashPad = -1;
        if (lives <= 0) {
          s.done = true; s.phase = 'done';
          finishNow(ctx, { game: 'echo', score: score, extra: { rounds: round, lives: 0 } });
          return;
        }
        echoPhase = 'fail'; failAt = clock + 1000; inputPos = 0;
      }
    }
    function onPadDown(e) {
      e.preventDefault();
      tap(parseInt(e.currentTarget.dataset.pad, 10));
    }
    for (var p = 0; p < padEls.length; p++) padEls[p].addEventListener('pointerdown', onPadDown);
    var onKey = function (e) {
      if (e.key === ' ' || e.key === 'Enter') {
        if (isTypingTarget(e)) return;
        if (s.phase === 'ready' || s.phase === 'paused') {
          if (e.target && e.target.tagName === 'BUTTON') return;
          e.preventDefault(); s.start();
        }
        return;
      }
      if (/^[1-4]$/.test(e.key) && s.phase === 'running') { e.preventDefault(); tap(parseInt(e.key, 10) - 1); }
    };
    var onVis = function () { if (document.hidden) s.pause(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVis);
    $('[data-ov-btn]', ov).addEventListener('click', function () { s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVis);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);

    function frame(now) {
      if (destroyed) return;
      var clock = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        var len = round + 3;
        var active = -1;
        if (echoPhase === 'show') {
          var elapsed = clock - showStart;
          if (elapsed >= 0) {
            var idx = Math.floor(elapsed / STEP);
            if (idx >= len) { echoPhase = 'input'; inputPos = 0; flashPad = -1; }
            else if (elapsed % STEP < ON) active = seq[idx];
          }
        } else if (echoPhase === 'input') {
          if (flashPad >= 0 && clock < flashUntil) active = flashPad;
        } else if (echoPhase === 'fail') {
          if (clock >= failAt) { startShow(clock + 260); }
        }
        setPads(active);
        var roundText = 'Round ' + Math.min(ROUNDS, round + 1) + ' / ' + ROUNDS;
        if (roundText !== lastRound) { timerEl.textContent = roundText; lastRound = roundText; }
        if (lives !== lastLives) { livesEl.textContent = lives + (lives === 1 ? ' life' : ' lives'); lastLives = lives; }
        var status = echoPhase === 'show' ? 'Watch the pads' : echoPhase === 'fail' ? 'Not quite, watch again' : 'Your turn, repeat it';
        if (statusEl.textContent !== status) statusEl.textContent = status;
        var hint = echoPhase === 'input' ? 'Tap the pads in the same order. Every round adds one more.' : 'Watch the pads. The echo grows each round.';
        if (hint !== lastHint) { hintEl.textContent = hint; lastHint = hint; }
      } else {
        setPads(-1);
      }
      syncOverlay(s, ov, {
        kicker: 'Echo, 8 rounds',
        readyTitle: 'Repeat the echo',
        readySub: 'Watch the four pads light up, then tap them in the same order. Three lives. Each round adds one more pad.',
        startLabel: 'Start Echo'
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  /* ---------- Dares (tap timer, including hold dares) ---------- */
  function mountDare(container, dareId, opts) {
    var dare = C.DARE_BY_ID[dareId];
    if (!dare) return null;
    opts = opts || {};
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    var destroyed = false, raf = 0;
    var holdState = { running: false, startedAt: 0 }, lastMsg = '';
    var isHold = dare.mode === 'hold';
    var minText = isHold ? (dare.min / 1000).toFixed(0) : '';

    container.innerHTML = '<section class="run dare-run" aria-label="' + esc(dare.name) + '">' +
      '<div class="run-head"><div><div class="kicker">Dare</div><h2>' + esc(dare.name) + '</h2></div><div class="run-timer" data-timer>0.00 s</div></div>' +
      '<p class="dare-text">' + esc(dare.text) + '</p>' +
      '<div class="dare-pad">' +
        '<div class="dare-big" data-big>Ready</div>' +
        '<div class="dare-help" data-help>' + (isHold ? 'Tap start, then hold the pose. Tap stop when you are done. Minimum ' + minText + ' s. Longer wins.' : 'Tap start. Do the dare. Tap stop when you finish.') + '</div>' +
      '</div>' +
      '<button type="button" class="btn dare-action hold' + (isHold ? ' is-hold' : '') + '" data-action hidden>' + (isHold ? 'Start timer' : 'Stop') + '</button>' +
      '<div class="run-hint" data-msg aria-live="polite"></div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), timerEl = $('[data-timer]', container), bigEl = $('[data-big]', container);
    var actionBtn = $('[data-action]', container), msgEl = $('[data-msg]', container);

    function showMsg(text) {
      if (text === lastMsg) return;
      lastMsg = text; msgEl.textContent = text || '';
    }
    function resetVisual(message) {
      holdState = { running: false, startedAt: 0 };
      if (message) showMsg(message);
      bigEl.textContent = 'Ready';
      timerEl.textContent = '0.00 s';
      actionBtn.textContent = isHold ? 'Start timer' : 'Stop';
    }
    function stopTime() {
      if (s.phase !== 'running' || ctx.finished) return;
      var elapsed = s.clock;
      if (elapsed < C.MIN_TIME) {
        s.reset();
        showMsg('Too fast to count. Start again and tap stop when you are done.');
        timerEl.textContent = '0.00 s'; bigEl.textContent = 'Ready';
        return;
      }
      if (elapsed > C.MAX_RES) {
        s.reset();
        showMsg('That run was over ten minutes. Start again when you are ready.');
        timerEl.textContent = '0.00 s'; bigEl.textContent = 'Ready';
        return;
      }
      s.done = true; s.phase = 'done';
      finishNow(ctx, { dare: dare.id, res: Math.floor(elapsed) });
    }
    function tapHold() {
      if (!isHold || s.phase !== 'running' || ctx.finished) return;
      var act = C.dareTapAction(dare, holdState, s.clock);
      if (act.action === 'start') {
        holdState = { running: true, startedAt: act.startedAt };
        bigEl.textContent = 'Holding...';
        timerEl.textContent = '0.00 s';
        actionBtn.textContent = 'Stop timer';
        showMsg('');
        return;
      }
      if (act.action === 'finish') {
        holdState = { running: false, startedAt: 0 };
        s.done = true; s.phase = 'done';
        timerEl.textContent = secs(act.elapsedMs);
        finishNow(ctx, { dare: dare.id, res: Math.floor(act.elapsedMs) });
        return;
      }
      holdState = { running: false, startedAt: 0 };
      timerEl.textContent = secs(act.elapsedMs);
      bigEl.textContent = 'Ready';
      actionBtn.textContent = 'Start timer';
      if (act.action === 'early') showMsg('Hold for at least ' + minText + ' seconds to count. Tap start and try again.');
      else if (act.action === 'long') showMsg('That hold was over ten minutes. Tap start and try again.');
      else resetVisual();
    }
    function onAction() {
      if (isHold) tapHold();
      else stopTime();
    }
    var onVis = function () { if (document.hidden) s.pause(); };
    var onKey = function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (isTypingTarget(e)) return;
      if (s.phase === 'ready' || s.phase === 'paused') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); s.start(); return;
      }
      if (s.phase !== 'running') return;
      e.preventDefault();
      if (e.repeat) return;
      onAction();
    };

    actionBtn.addEventListener('click', onAction);
    actionBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('keydown', onKey);
    $('[data-ov-btn]', ov).addEventListener('click', function () { s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);

    function frame(now) {
      if (destroyed) return;
      var clock = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        actionBtn.hidden = false;
        if (!isHold) {
          timerEl.textContent = secs(clock);
          bigEl.textContent = 'Go';
          if (clock >= C.MAX_RES) {
            s.reset(); showMsg('That run was over ten minutes. Start again when you are ready.');
            timerEl.textContent = '0.00 s'; bigEl.textContent = 'Ready';
          }
        } else if (holdState.running) {
          var held = Math.max(0, clock - holdState.startedAt);
          timerEl.textContent = secs(held);
          bigEl.textContent = held >= dare.min ? 'Hold steady' : 'Holding...';
          actionBtn.textContent = 'Stop timer';
          if (held > C.MAX_RES) {
            resetVisual('That hold was over ten minutes. Tap start and try again.');
          }
        } else {
          bigEl.textContent = 'Ready';
          timerEl.textContent = '0.00 s';
          actionBtn.textContent = 'Start timer';
        }
      } else {
        actionBtn.hidden = true;
        if (s.phase === 'ready') { timerEl.textContent = '0.00 s'; bigEl.textContent = 'Ready'; }
      }
      syncOverlay(s, ov, {
        kicker: isHold ? 'Tap-timer dare' : 'Timed dare',
        readyTitle: isHold ? 'Ready to hold?' : 'Ready for the dare?',
        readySub: isHold ? 'Tap start, hold the pose, then tap stop when you are done. Minimum ' + minText + ' seconds. Longer wins.' : 'Tap start, do the dare, then tap stop. Fastest time wins. Self-timed.',
        startLabel: 'Start dare'
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  function destroy() {
    if (activeCleanup) {
      var fn = activeCleanup;
      activeCleanup = null;
      try { fn(); } catch (e) {}
    }
  }

  root.BlinkerGames = {
    RARITIES: RARITIES, EGG_UPGRADES: EGG_UPGRADES, mountGame: mountGame, mountDare: mountDare, destroy: destroy
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
