// Edit the invitation wording here. Individual links can override these with when and msg.
export const CONFIG = {
  when: 'Tonight',
  msg: 'Checkpoint. Bring your blinker.',
  pity: 15,
  spinMs: 1200,
  baseEyeChance: 0.20,
  eyeStep: 0.045
};

export const SYMBOLS = [
  { id: 'eye', name: 'Blinker eye', plural: 'Blinker eyes', color: '#8af7ff' },
  { id: 'heart', name: 'Heart', plural: 'hearts', color: '#ff9ecb' },
  { id: 'duck', name: 'Duck', plural: 'ducks', color: '#ffd661' },
  { id: 'star', name: 'Star', plural: 'stars', color: '#ffda8b' },
  { id: 'note', name: 'Music note', plural: 'music notes', color: '#b79bff' },
  { id: 'bolt', name: 'Lightning', plural: 'bolts', color: '#8affc1' }
];

const BY_ID = {};
SYMBOLS.forEach(s => { BY_ID[s.id] = s; });
export const WIN_SYMBOL = 'eye';
export const NON_EYES = SYMBOLS.filter(s => s.id !== WIN_SYMBOL).map(s => s.id);

export function eyeChance(spin) {
  const n = Math.max(1, Math.floor(Number(spin) || 1));
  if (n >= CONFIG.pity) return 1;
  return Math.min(0.92, CONFIG.baseEyeChance + CONFIG.eyeStep * (n - 1));
}

export function winChance(spin) {
  const p = eyeChance(spin);
  return p * p * p;
}

export function reelsForSpin(spin, random = Math.random) {
  const n = Math.max(1, Math.floor(Number(spin) || 1));
  const p = eyeChance(n);
  const forced = n >= CONFIG.pity;
  const out = [];
  for (let i = 0; i < 3; i++) {
    if (forced || random() < p) out.push(WIN_SYMBOL);
    else out.push(NON_EYES[Math.floor(random() * NON_EYES.length)]);
  }
  return out;
}

export function evaluate(reels) {
  const a = reels[0], b = reels[1], c = reels[2];
  if (a === WIN_SYMBOL && b === WIN_SYMBOL && c === WIN_SYMBOL) {
    return { win: true, kind: 'win', line: 'Three Blinker eyes! The invitation is unlocked.' };
  }
  if (a === b && b === c) {
    return { win: false, kind: 'triple', line: 'Three ' + BY_ID[a].plural + '! No blinker triple, though. Spin again.' };
  }
  if (a === b || a === c || b === c) {
    const pair = a === b ? a : a === c ? a : b;
    const other = a === b ? c : a === c ? b : a;
    return {
      win: false, kind: 'near', pair,
      line: 'So close. Two ' + BY_ID[pair].plural + ' and one ' + BY_ID[other].name.toLowerCase() + '.'
    };
  }
  return { win: false, kind: 'miss', line: 'Not quite. Give the reels another spin.' };
}

function symbolSvg(id, cls) {
  const face = id === 'heart'
    ? '<path d="M32 55C12 41 6 31 6 22 6 13 13 7 21 7c5 0 9 2 11 6 2-4 6-6 11-6 8 0 15 6 15 15 0 9-6 19-26 33Z" fill="#ff9ecb" stroke="#ffd4e8" stroke-width="2.5"/><path d="M18 17c3-4 8-5 12-2" stroke="#fff" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".7"/>'
    : id === 'duck'
      ? '<ellipse cx="31" cy="40" rx="21" ry="14" fill="#ffd661" stroke="#fff4c9" stroke-width="2.5"/><circle cx="43" cy="23" r="11" fill="#ffd661" stroke="#fff4c9" stroke-width="2.5"/><path d="M53 24l9 3-9 4Z" fill="#ffae3d" stroke="#ffe7a6" stroke-width="1.6"/><circle cx="46" cy="20" r="2.2" fill="#14162e"/><path d="M14 39q8-6 16-2" stroke="#c98f2a" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M22 52q8 4 18 0" stroke="#ffecae" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
      : id === 'star'
        ? '<path d="M32 5l8 17 19 2.5-14 13 3.6 18.5L32 47 15.4 56 19 37.5l-14-13L24 22Z" fill="#ffda8b" stroke="#fff6d8" stroke-width="2.4" stroke-linejoin="round"/><path d="M26 24l4-7" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".7"/>'
        : id === 'note'
          ? '<path d="M24 45V15l26-6v30" fill="none" stroke="#b79bff" stroke-width="4" stroke-linejoin="round"/><path d="M24 23l26-6" stroke="#d8c8ff" stroke-width="4"/><ellipse cx="18" cy="46" rx="9" ry="7" fill="#b79bff" stroke="#e6dcff" stroke-width="2.2"/><ellipse cx="44" cy="40" rx="9" ry="7" fill="#b79bff" stroke="#e6dcff" stroke-width="2.2"/>'
          : id === 'bolt'
            ? '<path d="M37 4L12 35h15l-4 25 28-34H35Z" fill="#8affc1" stroke="#e2fff0" stroke-width="2.6" stroke-linejoin="round"/><path d="M31 20l-6 9h7" stroke="#0c2a20" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
            : '<path d="M6 32C14 17 25 11 32 11s18 6 26 21c-8 15-19 21-26 21S14 47 6 32Z" fill="#0a1230" stroke="#8af7ff" stroke-width="3"/><circle cx="32" cy="32" r="11" fill="#8af7ff"/><circle cx="32" cy="32" r="5" fill="#07101f"/><circle cx="36" cy="28" r="2.4" fill="#fff"/><path d="M14 22l4 3M50 22l-4 3" stroke="#e9fbff" stroke-width="2.4" stroke-linecap="round"/>';
  return '<svg class="slot-svg ' + (cls || '') + '" viewBox="0 0 64 64" aria-hidden="true" focusable="false">' + face + '</svg>';
}

function fmtPct(x) {
  const n = x * 100;
  return (n >= 10 ? n.toFixed(0) : n >= 1 ? n.toFixed(1).replace(/\.0$/, '') : n.toFixed(2).replace(/0$/, '')) + '%';
}

export function mountSlots(host, opts) {
  opts = opts || {};
  const esc = opts.esc || (s => String(s == null ? '' : s));
  const reduce = !!opts.reduce;
  const to = opts.to || 'Friend';
  const from = opts.from || 'a friend';
  const when = opts.when || CONFIG.when;
  const msg = opts.msg || CONFIG.msg;
  let unlocked = !!opts.unlocked;
  let accepted = !!opts.accepted;
  let spins = unlocked ? CONFIG.pity - 1 : 0;
  let spinning = false;
  let confettiNode = null;
  const timeouts = new Set();
  const intervals = new Set();

  function later(fn, ms) {
    const id = setTimeout(() => { timeouts.delete(id); if (host.isConnected) fn(); }, ms);
    timeouts.add(id);
    return id;
  }
  function every(fn, ms) {
    const id = setInterval(() => { if (host.isConnected) fn(); }, ms);
    intervals.add(id);
    return id;
  }

  const initialReels = unlocked ? [WIN_SYMBOL, WIN_SYMBOL, WIN_SYMBOL] : ['star', 'heart', 'duck'];
  const initialLine = unlocked ? 'You already hit three Blinker eyes. Spin again for fun.' : 'Spin all three reels. Match three Blinker eyes to unlock the invitation.';

  function reelHtml(i, symbol) {
    const s = symbol || initialReels[i];
    return '<div class="reel" data-reel="' + i + '" data-symbol="' + s + '">' + symbolSvg(s) + '</div>';
  }

  host.innerHTML = '<section class="panel slot-panel" aria-label="Blinker Checkpoint slot machine">' +
    '<header class="slot-head">' +
      '<div class="kicker">Blinker Checkpoint · ' + (unlocked ? 'Unlocked' : 'Locked') + '</div>' +
      '<h1>Slot machine</h1>' +
      '<p class="slot-to">For <b>' + esc(to) + '</b> from <b>' + esc(from) + '</b></p>' +
    '</header>' +
    '<div class="slot-machine' + (unlocked ? ' won' : '') + '" data-machine>' +
      '<div class="slot-shine" aria-hidden="true"></div>' +
      '<div class="slot-reels" role="group" aria-label="Slot reels">' + [0, 1, 2].map(i => reelHtml(i)).join('') + '</div>' +
      '<div class="slot-sparks" data-sparks aria-hidden="true"></div>' +
    '</div>' +
    '<p class="slot-result' + (unlocked ? ' win' : '') + '" data-result role="status" aria-live="polite">' + esc(initialLine) + '</p>' +
    '<div class="slot-controls">' +
      '<button type="button" class="btn primary wide slot-spin" data-spin>' + (unlocked ? 'Spin for fun' : 'Spin') + '</button>' +
      '<div class="slot-odds" aria-label="Slot odds">' +
        '<div><span>Eye chance each reel</span><b data-eye-odds></b></div>' +
        '<div><span>Triple blinker chance</span><b data-win-odds></b></div>' +
        '<div><span>Pity guarantee</span><b>Spin ' + CONFIG.pity + '</b></div>' +
      '</div>' +
      '<div class="slot-luck">' +
        '<div class="slot-row"><b>Luck meter</b><span data-spin-count></span></div>' +
        '<div class="slot-meter"><i data-meter></i></div>' +
      '</div>' +
      '<p class="slot-note">Three Blinker eyes unlock the invitation. Two matching symbols are only a near miss. Odds rise every spin and the win is guaranteed by spin ' + CONFIG.pity + '.</p>' +
    '</div>' +
    '<div data-invite>' + (unlocked ? inviteHtml(false) : '') + '</div>' +
    '</section>';

  const machine = host.querySelector('[data-machine]');
  const resultEl = host.querySelector('[data-result]');
  const eyeEl = host.querySelector('[data-eye-odds]');
  const winEl = host.querySelector('[data-win-odds]');
  const spinCountEl = host.querySelector('[data-spin-count]');
  const meterEl = host.querySelector('[data-meter]');
  const sparksEl = host.querySelector('[data-sparks]');

  function paintReel(reel, id) {
    reel.dataset.symbol = id;
    reel.innerHTML = symbolSvg(id);
  }
  function setReels(list) {
    host.querySelectorAll('.reel').forEach((reel, i) => paintReel(reel, list[i]));
  }
  function paintOdds(nextSpin) {
    const n = Math.max(1, Math.min(CONFIG.pity, nextSpin));
    eyeEl.textContent = fmtPct(eyeChance(n));
    winEl.textContent = fmtPct(winChance(n));
    spinCountEl.textContent = n >= CONFIG.pity ? 'Max luck · spin ' + CONFIG.pity : 'Spin ' + n + ' of ' + CONFIG.pity;
    meterEl.style.width = (n >= CONFIG.pity ? 100 : ((n - 1) / (CONFIG.pity - 1)) * 100) + '%';
  }
  function inviteHtml(fresh) {
    return '<section class="panel slot-invite' + (fresh ? ' unlock' : '') + '" aria-label="Blinker Checkpoint invitation">' +
      '<div class="slot-burst" aria-hidden="true"></div>' +
      '<div class="kicker">Blinker Checkpoint</div>' +
      '<h1 tabindex="-1">' + (accepted ? 'See you there, ' + esc(to) + '!' : esc(to) + ', you are invited.') + '</h1>' +
      '<p class="slot-lead"><b>' + esc(from) + '</b> invites you to a private Blinker Checkpoint. You hit three Blinker eyes and unlocked this invitation.</p>' +
      '<div class="slot-ticket"><span>From <b>' + esc(from) + '</b></span><span>When <b>' + esc(when) + '</b></span></div>' +
      '<p class="slot-message">' + esc(msg) + '</p>' +
      '<div class="slot-invite-actions">' +
        (accepted ? '<span class="slot-accepted">✓ Invitation accepted</span>' : '<button type="button" class="btn primary" data-accept>Accept invitation</button>') +
        '<a class="btn alt" href="#/home">Open Blinker Hub</a>' +
      '</div>' +
      '<p class="slot-sub">This invitation stays open in this browser for this link.</p>' +
    '</section>';
  }
  function updateHeader() {
    const k = host.querySelector('.slot-head .kicker');
    if (k) k.textContent = 'Blinker Checkpoint · ' + (unlocked ? 'Unlocked' : 'Locked');
  }
  function showInvite(fresh) {
    const box = host.querySelector('[data-invite]');
    if (!box) return;
    box.innerHTML = inviteHtml(fresh);
    const card = box.querySelector('.slot-invite');
    if (card && fresh) {
      card.querySelector('h1').focus({ preventScroll: true });
      card.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
    }
  }
  function celebrate() {
    if (reduce) return;
    if (confettiNode && confettiNode.parentNode) confettiNode.parentNode.removeChild(confettiNode);
    const node = document.createElement('div');
    node.className = 'slot-confetti';
    node.setAttribute('aria-hidden', 'true');
    const colors = ['#8af7ff', '#ff9ecb', '#ffd661', '#ffda8b', '#b79bff', '#8affc1'];
    let bits = '';
    for (let i = 0; i < 36; i++) {
      const c = colors[i % colors.length];
      const x = Math.round(Math.random() * 100);
      const top = Math.round(20 + Math.random() * 35);
      const dx = Math.round((Math.random() - 0.5) * 340);
      const dy = Math.round(90 + Math.random() * 320);
      const rot = Math.round(Math.random() * 720 - 360);
      const delay = Math.round(Math.random() * 160);
      bits += '<i style="left:' + x + '%;top:' + top + '%;background:' + c + ';--dx:' + dx + 'px;--dy:' + dy + 'px;--rot:' + rot + 'deg;animation-delay:' + delay + 'ms"></i>';
    }
    node.innerHTML = bits;
    document.body.appendChild(node);
    confettiNode = node;
    later(() => { if (node.parentNode) node.parentNode.removeChild(node); if (confettiNode === node) confettiNode = null; }, 1900);
  }
  function sparkBurst(pair) {
    if (!sparksEl) return;
    sparksEl.innerHTML = '';
    if (reduce) return;
    const color = pair && BY_ID[pair] ? BY_ID[pair].color : '#ffda8b';
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('span');
      s.className = 'slot-spark';
      s.textContent = '✦';
      const ang = (Math.PI * 2 * i) / 8;
      const dist = 38 + (i % 3) * 10;
      s.style.setProperty('--sx', Math.round(Math.cos(ang) * dist) + 'px');
      s.style.setProperty('--sy', Math.round(Math.sin(ang) * dist) + 'px');
      s.style.color = color;
      sparksEl.appendChild(s);
    }
    later(() => { if (sparksEl) sparksEl.innerHTML = ''; }, 720);
  }

  function finishSpin(finalReels, outcome, spinNumber, wasUnlocked) {
    spins = spinNumber;
    spinning = false;
    setReels(finalReels);
    host.querySelectorAll('.reel').forEach(r => { r.classList.remove('spinning'); r.classList.add('settled'); });
    machine.classList.remove('spinning');
    const button = host.querySelector('[data-spin]');
    if (button) {
      button.disabled = false;
      button.removeAttribute('aria-disabled');
      button.textContent = unlocked || outcome.win ? 'Spin for fun' : 'Spin again';
    }
    resultEl.textContent = outcome.line;
    resultEl.className = 'slot-result ' + outcome.kind;
    if (outcome.win) {
      unlocked = true;
      if (typeof opts.unlock === 'function') opts.unlock();
      machine.classList.add('won');
      updateHeader();
      showInvite(!wasUnlocked);
      if (!wasUnlocked) celebrate();
      paintOdds(Math.min(CONFIG.pity, spins + 1));
    } else {
      paintOdds(Math.min(CONFIG.pity, spins + 1));
      if (outcome.kind === 'near') sparkBurst(outcome.pair);
    }
  }

  function doSpin() {
    if (spinning) return;
    spinning = true;
    const spinNumber = Math.min(CONFIG.pity, spins + 1);
    const finalReels = reelsForSpin(spinNumber, Math.random);
    const outcome = evaluate(finalReels);
    const wasUnlocked = unlocked;
    const button = host.querySelector('[data-spin]');
    if (button) { button.disabled = true; button.setAttribute('aria-disabled', 'true'); button.textContent = 'Spinning...'; }
    resultEl.textContent = 'Spinning the reels...';
    resultEl.className = 'slot-result spinning';
    machine.classList.remove('won');
    machine.classList.add('spinning');
    if (sparksEl) sparksEl.innerHTML = '';
    host.querySelectorAll('.reel').forEach(r => { r.classList.remove('settled'); r.classList.add('spinning'); });
    const finish = () => finishSpin(finalReels, outcome, spinNumber, wasUnlocked);
    if (reduce) {
      later(() => { setReels(finalReels); finish(); }, 140);
      return;
    }
    const order = SYMBOLS.map(s => s.id);
    const stops = [620, 800, 980];
    finalReels.forEach((sym, i) => {
      const reel = host.querySelector('.reel[data-reel="' + i + '"]');
      let tick = i * 2;
      const iv = every(() => {
        tick++;
        paintReel(reel, order[tick % order.length]);
      }, 70);
      later(() => {
        clearInterval(iv);
        intervals.delete(iv);
        reel.classList.remove('spinning');
        paintReel(reel, sym);
        reel.classList.add('settled');
        if (i === 2) later(finish, 220);
      }, stops[i]);
    });
  }

  function onClick(e) {
    const btn = e.target && e.target.closest ? e.target.closest('button') : null;
    if (!btn || !host.contains(btn)) return;
    if (btn.hasAttribute('data-spin')) { doSpin(); return; }
    if (btn.hasAttribute('data-accept')) {
      accepted = true;
      if (typeof opts.accept === 'function') opts.accept();
      showInvite(false);
    }
  }

  paintOdds(Math.min(CONFIG.pity, spins + 1));
  host.addEventListener('click', onClick);

  return function stop() {
    timeouts.forEach(clearTimeout); timeouts.clear();
    intervals.forEach(clearInterval); intervals.clear();
    if (confettiNode && confettiNode.parentNode) confettiNode.parentNode.removeChild(confettiNode);
    confettiNode = null;
    host.removeEventListener('click', onClick);
  };
}
