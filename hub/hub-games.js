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
    { id: 'egg', name: 'Better eggs', max: 4, base: 120, growth: 2.5, desc: 'Base egg value' },
    { id: 'hover', name: 'Hover speed', max: 4, base: 90, growth: 2.3, desc: 'Eggs per second while hovering' },
    { id: 'auto', name: 'Auto-opener', max: 4, base: 270, growth: 2.7, desc: 'Eggs opened each second' },
    { id: 'mult', name: 'Golden touch', max: 4, base: 420, growth: 2.8, desc: 'Payout multiplier' }
  ];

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
  function eggValue(lv) { return 2 * Math.pow(1.6, lv); }
  function eggMult(lv) { return 1 + 0.25 * lv; }
  function eggHover(lv) { return 3 + lv; }
  function eggAuto(lv) { return lv; }
  function eggCost(up, lv) { return Math.ceil(up.base * Math.pow(up.growth, lv)); }
  function eggUp(id) { for (var i = 0; i < EGG_UPGRADES.length; i++) if (EGG_UPGRADES[i].id === id) return EGG_UPGRADES[i]; return null; }
  function eggDesc(up, lv, maxed) {
    if (up.id === 'egg') return maxed ? 'Base ' + fmtStat(eggValue(lv)) : 'Base ' + fmtStat(eggValue(lv)) + ' to ' + fmtStat(eggValue(lv + 1));
    if (up.id === 'hover') return 'Hover ' + eggHover(lv) + (maxed ? '' : ' to ' + (eggHover(lv) + 1)) + '/s';
    if (up.id === 'auto') return 'Auto ' + eggAuto(lv) + (maxed ? '' : ' to ' + (eggAuto(lv) + 1)) + '/s';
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
    container.innerHTML = '<section class="run frog-run" aria-label="Frog and Palette, Catnap">' +
      '<div class="run-head"><div><div class="kicker">Frog &amp; Palette</div><h2>Catnap</h2></div><div class="run-timer" data-frog-status>Loading...</div></div>' +
      '<div class="frog-frame-wrap"><iframe class="frog-frame" src="../frog/" title="Frog and Palette, Catnap game" allow="autoplay"></iframe></div>' +
      '<div class="run-hint" data-frog-hint>Finish Catnap to record your time. One run counts.</div>' +
      '</section>';
    frame = $('.frog-frame', container);
    var statusEl = $('[data-frog-status]', container), hintEl = $('[data-frog-hint]', container);
    function sendReset() {
      if (destroyed || !frame || !frame.contentWindow) return;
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
        hintEl.textContent = d.hint || (n >= total ? 'Catnap is complete.' : 'Finish Catnap to record your time. One run counts.');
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
    var destroyed = false, raf = 0;
    var run = { coins: 0, earned: 0, golden: 0, opened: 0, lv: { egg: 0, hover: 0, auto: 0, mult: 0 } };
    var charge = 0, autoAcc = 0, hovering = false, held = null, keyHeld = false;
    var dirty = true, lastClock = 0, lastHint = '';

    container.innerHTML = '<section class="run egg-run" aria-label="Egg Sprint">' +
      '<div class="run-head"><div><div class="kicker">Arcade</div><h2>Egg Sprint</h2></div><div class="run-timer" data-timer>45.0 s</div></div>' +
      '<div class="run-bar"><i data-bar style="width:100%"></i></div>' +
      '<div class="egg-arena">' +
        '<div class="egg-pop" data-pop aria-hidden="true"></div>' +
        '<div class="egg-ring" data-ring aria-hidden="true"></div>' +
        '<button type="button" class="egg-btn" data-egg aria-label="Hover, hold a finger or hold Space to open eggs">' +
          '<svg class="egg-charge" viewBox="0 0 240 240" aria-hidden="true"><circle cx="120" cy="120" r="116" stroke="rgba(184,153,207,.25)" stroke-width="4" fill="none"/><circle cx="120" cy="120" r="116" pathLength="1" stroke="#ffca64" stroke-width="5" fill="none" stroke-linecap="round" data-fill stroke-dasharray="1" stroke-dashoffset="1" transform="rotate(-90 120 120)"/></svg>' +
          '<span class="egg-shell"><span class="egg-face" aria-hidden="true"><i class="egg-eye l"></i><i class="egg-eye r"></i><i class="egg-blush bl"></i><i class="egg-blush br"></i><i class="egg-mouth"></i></span></span>' +
        '</button>' +
        '<div class="egg-gold" data-goldbanner aria-hidden="true">GOLDEN EGG!</div>' +
      '</div>' +
      '<div class="egg-stats"><span><b data-earned>0</b> earned</span><span><b data-gold>0</b> golden</span><span data-rates>Hover 3/s, auto 0/s</span></div>' +
      '<div class="egg-upgrades" data-upgrades></div>' +
      '<div class="run-hint" data-hint>Hover or hold the egg. Buy upgrades as coins come in.</div>' +
      overlayHtml() +
      '</section>';

    var eggBtn = $('[data-egg]', container), ov = $('[data-ov]', container);
    var fill = $('[data-fill]', container), timerEl = $('[data-timer]', container), barEl = $('[data-bar]', container);
    var earnedEl = $('[data-earned]', container), goldEl = $('[data-gold]', container), ratesEl = $('[data-rates]', container);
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
        readySub: 'Hover or hold the egg to open it. Buy upgrades as coins come in. Score is all coins earned.',
        startLabel: 'Start run'
      });
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { destroy: cleanup };
  }

  /* ---------- Beat Blink ---------- */
  function mountBeat(container, opts) {
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    var destroyed = false, raf = 0;
    var N = 16, DUR0 = 3200, DURSTEP = 70, GAP = 1050, LEAD = 500;
    var beats = [], score = 0, feedback = '', feedbackUntil = 0, feedbackKind = '';
    var t = LEAD;
    for (var i = 0; i < N; i++) {
      var dur = DUR0 - i * DURSTEP;
      var startAt = i === 0 ? LEAD : beats[i - 1].targetAt + GAP;
      var targetAt = startAt + dur / 2;
      beats.push({ i: i, startAt: startAt, targetAt: targetAt, endAt: targetAt + 260, dur: dur, resolved: false, pts: 0, missed: false });
      t = targetAt;
    }
    var gameEnd = t + 360;
    var markerPos = null;

    container.innerHTML = '<section class="run beat-run" aria-label="Beat Blink">' +
      '<div class="run-head"><div><div class="kicker">Arcade</div><h2>Beat Blink</h2></div><div class="run-timer" data-timer>0 / 16</div></div>' +
      '<div class="run-bar"><i data-bar style="width:0%"></i></div>' +
      '<div class="beat-field" data-field role="application" aria-label="Tap, click or press Space when the spark reaches the ring">' +
        '<div class="beat-track"><i data-marker class="beat-marker"></i><i class="beat-ring"></i></div>' +
        '<div class="beat-feedback" data-feedback aria-live="polite"></div>' +
        '<div class="beat-score"><span>Score</span><b data-score>0</b></div>' +
        '<div class="beat-rules">Perfect 100 at plus or minus 60 ms. Good 50 at 140 ms. OK 20 at 260 ms.</div>' +
      '</div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), markerEl = $('[data-marker]', container), scoreEl = $('[data-score]', container);
    var timerEl = $('[data-timer]', container), barEl = $('[data-bar]', container), fbEl = $('[data-feedback]', container), field = $('[data-field]', container);
    var lastRoundText = '';

    function resolvedCount() { var n = 0; for (var i = 0; i < N; i++) if (beats[i].resolved) n++; return n; }
    function advanceMisses(clock) {
      for (var i = 0; i < N; i++) {
        var b = beats[i];
        if (b.resolved) continue;
        if (clock > b.endAt) {
          b.resolved = true; b.missed = true;
          feedback = 'Miss'; feedbackKind = 'miss'; feedbackUntil = clock + 320;
        }
        break;
      }
    }
    function tap() {
      if (s.phase !== 'running' || ctx.finished) return;
      var clock = s.clock;
      advanceMisses(clock);
      var b = null;
      for (var i = 0; i < N; i++) if (!beats[i].resolved) { b = beats[i]; break; }
      if (!b) return;
      if (clock < b.startAt - 260) return;
      var delta = clock - b.targetAt;
      if (delta > 260) return;
      var pts = Math.abs(delta) <= 60 ? 100 : Math.abs(delta) <= 140 ? 50 : 20;
      var name = pts === 100 ? 'Perfect' : pts === 50 ? 'Good' : 'OK';
      b.resolved = true; b.pts = pts; score += pts;
      feedback = name + ' +' + pts; feedbackKind = pts === 100 ? 'perfect' : 'good'; feedbackUntil = clock + 460;
      scoreEl.textContent = String(score);
    }
    function onFieldDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault(); tap();
    }
    var onKey = function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (isTypingTarget(e)) return;
      if (s.phase === 'running') {
        if (e.repeat) return;
        e.preventDefault(); tap();
      } else if (s.phase === 'ready' || s.phase === 'paused') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); s.start();
      }
    };
    var onVis = function () { if (document.hidden) s.pause(); };
    field.addEventListener('pointerdown', onFieldDown);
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
        advanceMisses(clock);
        var b = null;
        for (var i = 0; i < N; i++) if (!beats[i].resolved) { b = beats[i]; break; }
        if (b && clock >= b.startAt && clock <= b.endAt) markerPos = Math.min(1, Math.max(0, (clock - b.startAt) / b.dur));
        else markerPos = null;
        if (markerPos == null) markerEl.style.opacity = '0';
        else { markerEl.style.opacity = '1'; markerEl.style.left = (8 + markerPos * 84).toFixed(2) + '%'; }
        if (clock > feedbackUntil) { feedback = ''; feedbackKind = ''; }
        fbEl.textContent = feedback;
        fbEl.className = 'beat-feedback' + (feedbackKind ? ' ' + feedbackKind : '');
        var doneCount = resolvedCount();
        var roundText = Math.min(N, (b ? b.i : N - 1) + 1) + ' / ' + N;
        if (roundText !== lastRoundText) { timerEl.textContent = roundText; lastRoundText = roundText; }
        barEl.style.width = Math.min(100, clock / gameEnd * 100).toFixed(1) + '%';
        if (clock >= gameEnd) {
          s.done = true; s.phase = 'done';
          finishNow(ctx, { game: 'beat', score: score, extra: { perfect: 0, hits: doneCount } });
          return;
        }
      } else {
        if (markerPos != null) { markerEl.style.opacity = '0'; markerPos = null; }
      }
      syncOverlay(s, ov, {
        kicker: 'Beat Blink, 16 beats',
        readyTitle: 'Find the ring',
        readySub: 'Tap, click or press Space when the spark reaches the ring. Sixteen beats, same pattern for everyone.',
        startLabel: 'Start beats'
      });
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
    var destroyed = false, raf = 0;
    var wisps = [], score = 0, spawned = 0;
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

    container.innerHTML = '<section class="run wisp-run" aria-label="Wisp Catch">' +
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

  /* ---------- Dares (timer or hold) ---------- */
  function mountDare(container, dareId, opts) {
    var dare = C.DARE_BY_ID[dareId];
    if (!dare) return null;
    opts = opts || {};
    var ctx = { finished: false, opts: opts };
    var s = makeSession(function (res) { finishNow(ctx, res); });
    var destroyed = false, raf = 0;
    var hold = null, holdStart = 0, lastMsg = '';

    container.innerHTML = '<section class="run dare-run" aria-label="' + esc(dare.name) + '">' +
      '<div class="run-head"><div><div class="kicker">Dare</div><h2>' + esc(dare.name) + '</h2></div><div class="run-timer" data-timer>0.00 s</div></div>' +
      '<p class="dare-text">' + esc(dare.text) + '</p>' +
      '<div class="dare-pad">' +
        '<div class="dare-big" data-big>' + (dare.mode === 'hold' ? 'Hold' : 'Ready') + '</div>' +
        '<div class="dare-help" data-help>' + (dare.mode === 'hold' ? 'Press and hold the button. Release when you are done. Minimum ' + (dare.min / 1000).toFixed(0) + ' s.' : 'Tap start. Do the dare. Tap stop when you finish.') + '</div>' +
      '</div>' +
      '<button type="button" class="btn dare-action hold' + (dare.mode === 'hold' ? ' is-hold' : '') + '" data-action hidden>' + (dare.mode === 'hold' ? 'Hold me' : 'Stop') + '</button>' +
      '<div class="run-hint" data-msg aria-live="polite"></div>' +
      overlayHtml() +
      '</section>';

    var ov = $('[data-ov]', container), timerEl = $('[data-timer]', container), bigEl = $('[data-big]', container);
    var helpEl = $('[data-help]', container), actionBtn = $('[data-action]', container), msgEl = $('[data-msg]', container);

    function resetHold(message) {
      hold = null; holdStart = 0;
      if (actionBtn.hasPointerCapture) { try { actionBtn.releasePointerCapture(actionBtn.__pid); } catch (e) {} }
      if (message) showMsg(message);
      bigEl.textContent = dare.mode === 'hold' ? 'Hold' : 'Ready';
      timerEl.textContent = '0.00 s';
    }
    function showMsg(text) {
      if (text === lastMsg) return;
      lastMsg = text; msgEl.textContent = text || '';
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
    function releaseHold() {
      if (!hold) return;
      hold = null;
      var held = s.clock - holdStart;
      holdStart = 0;
      bigEl.textContent = 'Hold';
      if (held >= dare.min && held <= C.MAX_RES) {
        if (ctx.finished) return;
        s.done = true; s.phase = 'done';
        timerEl.textContent = secs(held);
        finishNow(ctx, { dare: dare.id, res: Math.floor(held) });
      } else {
        timerEl.textContent = secs(held);
        showMsg(held < dare.min ? 'Hold for at least ' + (dare.min / 1000).toFixed(0) + ' seconds to count. Try again.' : 'That hold was over ten minutes. Try again.');
        resetHold(msgEl.textContent);
      }
    }
    function startHold() {
      if (dare.mode !== 'hold' || s.phase !== 'running' || hold || ctx.finished) return;
      hold = true; holdStart = s.clock;
      bigEl.textContent = 'Holding...';
      showMsg('');
      timerEl.textContent = '0.00 s';
    }
    function onDown(e) {
      if (dare.mode !== 'hold') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      actionBtn.__pid = e.pointerId;
      try { actionBtn.setPointerCapture(e.pointerId); } catch (err) {}
      startHold();
    }
    function onUp() { if (dare.mode === 'hold') releaseHold(); }
    function onAction() { if (dare.mode === 'time') stopTime(); }
    var onVis = function () {
      if (!document.hidden) return;
      if (dare.mode === 'hold' && hold) { hold = null; holdStart = 0; bigEl.textContent = 'Hold'; timerEl.textContent = '0.00 s'; }
      s.pause();
    };
    var onKey = function (e) {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      if (isTypingTarget(e)) return;
      if (s.phase === 'ready' || s.phase === 'paused') {
        if (e.target && e.target.tagName === 'BUTTON') return;
        e.preventDefault(); s.start(); return;
      }
      if (s.phase !== 'running') return;
      if (dare.mode === 'time') { e.preventDefault(); if (!e.repeat) stopTime(); }
      else {
        e.preventDefault(); if (e.repeat) return;
        if (hold) return;
        startHold();
      }
    };
    var onKeyUp = function (e) {
      if ((e.key === ' ' || e.key === 'Enter') && dare.mode === 'hold' && hold) releaseHold();
    };

    actionBtn.addEventListener('click', onAction);
    actionBtn.addEventListener('pointerdown', onDown);
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { actionBtn.addEventListener(ev, onUp); });
    actionBtn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { if (dare.mode === 'hold' && hold) releaseHold(); });
    $('[data-ov-btn]', ov).addEventListener('click', function () { s.start(); });

    function cleanup() {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('keyup', onKeyUp);
      releaseActive(cleanup);
    }
    ctx.cleanup = cleanup;
    setActive(cleanup);

    function frame(now) {
      if (destroyed) return;
      var clock = s.tick(now);
      if (s.phase === 'running' && !ctx.finished) {
        actionBtn.hidden = false;
        if (dare.mode === 'time') {
          timerEl.textContent = secs(clock);
          bigEl.textContent = 'Go';
          if (clock >= C.MAX_RES) {
            s.reset(); showMsg('That run was over ten minutes. Start again when you are ready.');
            timerEl.textContent = '0.00 s'; bigEl.textContent = 'Ready';
          }
        } else {
          if (hold) {
            var held = clock - holdStart;
            timerEl.textContent = secs(held);
            bigEl.textContent = held >= dare.min ? 'Hold steady' : 'Holding...';
          } else {
            bigEl.textContent = 'Hold';
          }
        }
      } else {
        if (s.phase !== 'paused' || dare.mode !== 'hold') actionBtn.hidden = true;
        if (s.phase === 'ready') { timerEl.textContent = '0.00 s'; bigEl.textContent = dare.mode === 'hold' ? 'Hold' : 'Ready'; }
      }
      syncOverlay(s, ov, {
        kicker: dare.mode === 'hold' ? 'Hold dare' : 'Timed dare',
        readyTitle: dare.mode === 'hold' ? 'Ready to hold?' : 'Ready for the dare?',
        readySub: dare.mode === 'hold' ? (dare.mode === 'hold' ? 'Tap start, then press and hold the button. Minimum ' + (dare.min / 1000).toFixed(0) + ' seconds. Longer wins.' : '') : 'Tap start, do the dare, then tap stop. Fastest time wins. Self-timed.',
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
