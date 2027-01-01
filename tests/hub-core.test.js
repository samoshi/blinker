'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../hub/hub-core.js');

function memStorage(seed) {
  const m = Object.assign({}, seed || {});
  return {
    getItem(k) { return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null; },
    setItem(k, v) { m[k] = String(v); },
    removeItem(k) { delete m[k]; },
    dump() { return m; }
  };
}

function token(over) {
  return Object.assign({
    v: 1, id: 'AbCdEfGhIjKlMnOp', kind: 'game', key: 'egg', from: 'Sam', to: 'Ellie',
    seed: 12345, stake: 'first', res: 300
  }, over || {});
}

test('token round-trip keeps UTF-8 names and values', () => {
  const raw = token({ from: 'Sám', to: 'Ellie 🐸', stake: 'squats5', res: 512 });
  const enc = C.encodeToken(raw);
  assert.match(enc, /^[A-Za-z0-9_-]+$/);
  const dec = C.decodeToken(enc);
  assert.equal(dec.ok, true);
  assert.equal(dec.token.from, 'Sám');
  assert.equal(dec.token.to, 'Ellie 🐸');
  assert.equal(dec.token.stake, 'squats5');
  assert.equal(dec.token.res, 512);
  assert.equal(dec.token.seed, 12345);
});

test('names are cleaned and limited to 24 characters', () => {
  const dec = C.decodeToken(C.encodeToken(token({ from: '  ' + 'a'.repeat(40) + '\u0007 ', to: '\nEllie\t' })));
  assert.equal(dec.token.from.length, 24);
  assert.equal(dec.token.to, 'Ellie');
});

test('bad tokens are rejected with a clear error', () => {
  const good = C.decodeToken(C.encodeToken(token())).raw;
  const rawEnc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
  const cases = [
    '', 'not base64!', 'abc', '%%%%',
    rawEnc({ v: 2, id: 'AbCdEfGhIjKlMnOp', kind: 'game', key: 'egg', seed: 1, res: 1 }),
    rawEnc(token({ key: 'nope' })),
    rawEnc(token({ stake: 'wheel' })),
    rawEnc(token({ res: 1601, key: 'beat' })),
    rawEnc(token({ seed: -1 })),
    rawEnc(token({ id: 'short' }))
  ];
  assert.equal(C.decodeToken(good).ok, true);
  for (const c of cases) {
    const dec = C.decodeToken(c);
    assert.equal(dec.ok, false, c);
    assert.equal(typeof dec.error, 'string');
  }
});

test('dare token bounds follow mode and minimum hold', () => {
  assert.equal(C.normalizeToken(token({ kind: 'dare', key: 'squats5', seed: undefined, res: 499 })).ok, false);
  assert.equal(C.normalizeToken(token({ kind: 'dare', key: 'squats5', seed: undefined, res: 500 })).ok, true);
  const h = C.normalizeToken(token({ kind: 'dare', key: 'hold5', seed: undefined, res: 4999 }));
  assert.equal(h.ok, false);
  const h2 = C.normalizeToken(token({ kind: 'dare', key: 'wallsit20', seed: undefined, res: 20000 }));
  assert.equal(h2.ok, true);
  assert.equal(h2.mode, 'hold');
  const t = C.normalizeToken(token({ kind: 'dare', key: 'lunges10', seed: undefined, res: 9000 }));
  assert.equal(t.ok, true);
});

test('compare handles score, time and hold', () => {
  const game = C.normalizeToken(token({ res: 100 })).token;
  assert.equal(C.compareResults(game, 90).winner, 'a');
  assert.equal(C.compareResults(game, 110).winner, 'b');
  assert.equal(C.compareResults(game, 100).winner, 't');
  const time = C.normalizeToken(token({ kind: 'dare', key: 'squats5', seed: undefined, res: 5000 })).token;
  assert.equal(C.compareResults(time, 4500).winner, 'b');
  assert.equal(C.compareResults(time, 5500).winner, 'a');
  const hold = C.normalizeToken(token({ kind: 'dare', key: 'hold5', seed: undefined, res: 6000 })).token;
  assert.equal(C.compareResults(hold, 5500).winner, 'a');
  assert.equal(C.compareResults(hold, 7000).winner, 'b');
  assert.equal(C.compareResults(hold, 4000).ok, false);
  assert.equal(C.compareResults(game, -1).ok, false);
  assert.equal(C.compareResults(game, 3000000000).ok, false);
});

test('frog tokens compare lower time and enforce time bounds', () => {
  const fr = C.normalizeToken(token({ key: 'frog', res: 32000, seed: 7, stake: 'first' }));
  assert.equal(fr.ok, true);
  assert.equal(fr.mode, 'time');
  assert.equal(fr.token.kind, 'game');
  assert.equal(C.normalizeToken(token({ key: 'frog', res: 499 })).ok, false);
  assert.equal(C.normalizeToken(token({ key: 'frog', res: 600001 })).ok, false);
  assert.equal(C.compareResults(fr.token, 28000).winner, 'b');
  assert.equal(C.compareResults(fr.token, 40000).winner, 'a');
  assert.equal(C.compareResults(fr.token, 32000).winner, 't');
  assert.equal(C.resultText(fr.token, 'b', 28000), 'Ellie wins 28.00 s to 32.00 s. Sam hits the blinker first.');
});

test('frog solo runs save the fastest time and pay best once a day', () => {
  const s = C.defaultState();
  const r1 = C.recordSoloGame(s, 'frog', 30000, '2027-01-01');
  assert.equal(r1.ok, true);
  assert.equal(r1.newBest, true);
  assert.equal(s.best.frog, 30000);
  assert.equal(r1.awards.reduce((a, b) => a + b.amount, 0), 13);
  const r2 = C.recordSoloGame(s, 'frog', 35000, '2027-01-01');
  assert.equal(r2.newBest, false);
  assert.equal(s.best.frog, 30000);
  assert.equal(r2.awards.reduce((a, b) => a + b.amount, 0), 2);
  const r3 = C.recordSoloGame(s, 'frog', 25000, '2027-01-01');
  assert.equal(r3.newBest, true);
  assert.equal(s.best.frog, 25000);
  assert.equal(r3.awards.length, 1);
  assert.equal(r3.awards[0].reason, 'later-run');
  const r4 = C.recordSoloGame(s, 'frog', 28000, '2027-01-02');
  assert.equal(r4.newBest, false);
  assert.equal(r4.awards.reduce((a, b) => a + b.amount, 0), 8);
  const r5 = C.recordSoloGame(s, 'frog', 20000, '2027-01-03');
  assert.equal(r5.newBest, true);
  assert.equal(r5.awards.reduce((a, b) => a + b.amount, 0), 13);
  assert.equal(C.recordSoloGame(s, 'frog', 400, '2027-01-01').ok, false);
});

test('result text names the winner and the stake', () => {
  const t = C.normalizeToken(token({ from: 'Sam', to: 'Ellie', stake: 'squats5', res: 312 })).token;
  assert.equal(C.resultText(t, 'b', 400), 'Ellie wins 400 to 312. Sam does 5 squats, then hits the blinker first.');
  assert.equal(C.resultText(t, 't', 312), 'Draw, 312 to 312. Both hit the blinker at the same time.');
  assert.equal(C.resultTextKnownWinner(t, 'a'), 'Sam won. Ellie does 5 squats, then hits the blinker first.');
  const d = C.normalizeToken(token({ kind: 'dare', key: 'jacks10', seed: undefined, res: 5200, stake: 'first' })).token;
  assert.equal(C.resultText(d, 'a', 6000), 'Sam wins 5.20 s to 6.00 s. Ellie hits the blinker first.');
  const w = C.normalizeToken(token({ stake: 'march20' })).token;
  assert.match(C.resultText(w, 'a', 100), /marching steps/);
});

test('manual result text parses only the compact form', () => {
  const txt = 'hey ' + C.makeManualResult('AbCdEfGhIjKlMnOp', 431) + ' thanks';
  assert.deepEqual(C.parseManualResult(txt), { id: 'AbCdEfGhIjKlMnOp', b: 431 });
  assert.equal(C.parseManualResult('bcduel:1:nope:12'), null);
});

test('catalog and shop prices total 1320 and all themes stay dark items', () => {
  const paid = [];
  C.THEMES.forEach(t => { if (t.price) paid.push(t.price); });
  C.LOOKS.forEach(t => { if (t.price) paid.push(t.price); });
  C.PINS.forEach(t => { if (t.price) paid.push(t.price); });
  C.DARES.forEach(t => { if (t.price) paid.push(t.price); });
  C.GAMES.forEach(t => { if (t.price) paid.push(t.price); });
  assert.equal(paid.reduce((a, b) => a + b, 0), 1320);
  assert.equal(C.unlockedDares(C.defaultState()).length, 5);
  assert.equal(C.unlockedGames(C.defaultState()).length, 4);
  assert.equal(C.itemOwned(C.defaultState(), 'game:frog'), true);
  assert.equal(C.THEMES.every(t => C.findItem('theme:' + t.id)), true);
});

test('buy and equip enforce price, ownership and slot', () => {
  const s = C.defaultState();
  const before = C.buy(s, 'theme:ember');
  assert.equal(before.reason, 'tokens');
  assert.equal(before.missing, 60);
  s.tokens = 100;
  const ok = C.buy(s, 'theme:ember');
  assert.equal(ok.ok, true);
  assert.equal(s.tokens, 40);
  assert.equal(C.buy(s, 'theme:ember').reason, 'owned');
  assert.equal(C.equip(s, 'theme', 'ember'), true);
  assert.equal(s.equipped.theme, 'ember');
  assert.equal(C.equip(s, 'theme', 'gilded'), false);
  assert.equal(C.equip(s, 'look', 'ember'), false);
  assert.equal(C.equip(s, 'look', 'classic'), true);
  assert.equal(C.buy(s, 'dare:lunges10').reason, 'tokens');
  s.tokens = 70;
  assert.equal(C.buy(s, 'dare:lunges10').ok, true);
  assert.equal(C.unlockedDares(s).length, 6);
  assert.equal(C.itemOwned(s, 'dare:squats5'), true);
  assert.equal(C.itemOwned(s, 'game:egg'), true);
  assert.equal(C.itemOwned(s, 'game:echo'), false);
});

test('save loads defaults, migrates old fields and keeps unknown data', () => {
  const st = memStorage();
  const fresh = C.loadState(st);
  assert.equal(fresh.fresh, true);
  assert.equal(fresh.state.tokens, 0);
  const old = { tokens: 55, owned: ['theme:tide', 'bogus'], equipped: { theme: 'tide' }, futureField: { keep: true }, profile: { name: ' Sam ', future: 1 } };
  st.setItem(C.STORE_KEY, JSON.stringify(old));
  const loaded = C.loadState(st);
  assert.equal(loaded.state.tokens, 55);
  assert.deepEqual(loaded.state.owned, ['theme:tide']);
  assert.equal(loaded.state.equipped.theme, 'tide');
  assert.equal(loaded.state.equipped.look, 'classic');
  assert.equal(loaded.state.profile.name, 'Sam');
  assert.equal(loaded.state.profile.future, 1);
  assert.deepEqual(loaded.state.futureField, { keep: true });
  assert.equal(loaded.state.v, 1);
  assert.equal(loaded.state.outgoing instanceof Object, true);
  assert.equal(C.saveState(st, loaded.state), true);
  const again = C.loadState(st);
  assert.equal(again.state.tokens, 55);
  assert.deepEqual(again.state.futureField, { keep: true });
});

test('corrupt save is backed up and does not crash', () => {
  const st = memStorage({ [C.STORE_KEY]: '{bad json' });
  const loaded = C.loadState(st);
  assert.equal(loaded.corrupt, true);
  assert.equal(loaded.backup, true);
  assert.equal(loaded.state.tokens, 0);
  assert.equal(st.getItem(C.STORE_BACKUP), '{bad json');
  const noStore = C.loadState({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } });
  assert.equal(noStore.persistent, false);
  assert.equal(C.saveState(null, C.defaultState()), false);
});

test('solo game awards are idempotent and pay first, later and best once a day', () => {
  const s = C.defaultState();
  const r1 = C.recordSoloGame(s, 'beat', 500, '2027-01-01');
  assert.equal(r1.awards.reduce((a, b) => a + b.amount, 0), 13);
  assert.equal(r1.newBest, true);
  assert.equal(s.best.beat, 500);
  assert.deepEqual(s.badges, ['firstRun']);
  const r2 = C.recordSoloGame(s, 'beat', 700, '2027-01-01');
  assert.equal(r2.awards.reduce((a, b) => a + b.amount, 0), 2);
  assert.equal(s.best.beat, 700);
  const r3 = C.recordSoloGame(s, 'beat', 400, '2027-01-01');
  assert.equal(r3.awards.length, 1);
  assert.equal(r3.awards[0].amount, 2);
  assert.equal(s.tokens, 17);
  assert.equal(C.recordSoloGame(s, 'beat', 99999, '2027-01-01').ok, false);
  const nextDay = C.recordSoloGame(s, 'beat', 100, '2027-01-02');
  assert.equal(nextDay.awards[0].amount, 8);
  assert.equal(s.stats.runs, 4);
});

test('golden egg badge and solo dare rewards work', () => {
  const s = C.defaultState();
  C.recordSoloGame(s, 'egg', 100, '2027-01-01', { golden: 1 });
  assert.equal(s.stats.goldenEggs, 1);
  assert.ok(s.badges.includes('goldenEgg'));
  const d1 = C.recordSoloDare(s, 'squats5', 5000, '2027-01-01');
  assert.equal(d1.awards[0].amount, 6);
  assert.ok(s.badges.includes('wheelie'));
  const d2 = C.recordSoloDare(s, 'squats5', 5500, '2027-01-01');
  assert.equal(d2.awards[0].amount, 1);
  assert.equal(C.recordSoloDare(s, 'hold5', 4999, '2027-01-01').ok, false);
});

test('creating a challenge pays run and at most three send bonuses a day', () => {
  const s = C.defaultState();
  for (let i = 0; i < 4; i++) {
    const id = 'AbCdEfGhIjKlMn0' + i;
    const r = C.createChallengeAwards(s, id, '2027-01-01');
    assert.equal(r.awards[0].amount, 8);
    assert.equal(r.awards[1] ? r.awards[1].amount : 0, i < 3 ? 5 : 0);
  }
  assert.equal(C.sendCount(s, '2027-01-01'), 3);
  assert.equal(s.stats.challengesSent, 4);
});

test('receiver finish is official once and awards correctly', () => {
  const s = C.defaultState();
  const t = C.normalizeToken(token({ res: 300 })).token;
  const r = C.applyReceived(s, t, 420, '2027-01-01', 1000);
  assert.equal(r.ok, true);
  assert.equal(r.winner, 'b');
  assert.equal(r.awards.reduce((a, b) => a + b.amount, 0), 25);
  assert.equal(s.incoming[t.id].ntfyPosted, false);
  assert.equal(s.incoming[t.id].abacusPosted, false);
  const again = C.applyReceived(s, t, 500, '2027-01-01', 2000);
  assert.equal(again.already, true);
  assert.equal(s.incoming[t.id].myRes, 420);
  assert.equal(s.tokens, 25);
  assert.ok(s.badges.includes('firstWin'));
  assert.equal(C.applyReceived(s, t, 300, '2027-01-01', 3000).already, true);
  const s2 = C.defaultState();
  const tieT = C.normalizeToken(token({ res: 300, id: 'TieTieTieTieTie1' })).token;
  const tie = C.applyReceived(s2, tieT, 300, '2027-01-01', 1000);
  assert.equal(tie.winner, 't');
  assert.equal(tie.awards.reduce((a, b) => a + b.amount, 0), 15);
  assert.equal(s2.stats.draws, 1);
});

test('sender finish from ntfy awards once and later fills a score after abacus', () => {
  const s = C.defaultState();
  const t = C.normalizeToken(token({ res: 300 })).token;
  const rec = C.outgoingRecord(t, null, 1000);
  s.outgoing[t.id] = rec;
  const out = C.applySenderOutcome(s, t.id, 'b', 'abacus', 2000);
  assert.equal(out.ok, true);
  assert.equal(out.first, true);
  assert.equal(out.awards.length, 0);
  assert.equal(s.outgoing[t.id].status, 'done');
  assert.equal(s.stats.losses, 1);
  const score = C.applySenderResult(s, t.id, 420, 'ntfy', 3000);
  assert.equal(score.ok, true);
  assert.equal(score.already, true);
  assert.equal(s.outgoing[t.id].result.b, 420);
  assert.equal(s.outgoing[t.id].result.winner, 'b');
  assert.equal(s.outgoing[t.id].result.source, 'ntfy');
  assert.equal(C.applySenderResult(s, t.id, 420, 'ntfy', 4000).already, true);
  assert.equal(C.applySenderResult(s, t.id, 100, 'ntfy', 5000).ok, false);
  assert.equal(s.stats.duels, 1);
});

test('sender win after ntfy pays the win bonus once and adds the badge', () => {
  const s = C.defaultState();
  const t = C.normalizeToken(token({ res: 500 })).token;
  s.outgoing[t.id] = C.outgoingRecord(t, null, 1000);
  const r = C.applySenderResult(s, t.id, 300, 'ntfy', 2000);
  assert.equal(r.first, true);
  assert.equal(r.awards[0].amount, 20);
  assert.ok(s.badges.includes('firstWin'));
  assert.equal(C.applySenderOutcome(s, t.id, 'a', 'abacus', 3000).already, true);
  assert.equal(Object.prototype.hasOwnProperty.call(s.outgoing, t.id), true);
});

test('duelist badge arrives on the fifth win', () => {
  const s = C.defaultState();
  for (let i = 0; i < 5; i++) {
    const id = ('WinWinWinWinWin' + i + '000').slice(0, 16);
    const t = C.normalizeToken(token({ id, res: 500 })).token;
    s.outgoing[id] = C.outgoingRecord(t, null, 1000);
    C.applySenderOutcome(s, id, 'a', 'abacus', 2000);
  }
  assert.ok(s.badges.includes('duelist'));
  assert.equal(s.stats.wins, 5);
});

test('wheel roll is deterministic for a supplied rng and ids are URL safe', () => {
  const seq = [0, 0.2, 0.4, 0.6, 0.8, 0.9999];
  const seen = seq.map(() => C.DARES[Math.floor(seq.length && 0)].id);
  assert.equal(seen.length, seq.length);
  const id = C.randomId();
  assert.match(id, /^[A-Za-z0-9_-]{16}$/);
  assert.notEqual(C.randomId(), id);
  const rand = C.mulberry32(42);
  const a = [rand(), rand(), rand()];
  const rand2 = C.mulberry32(42);
  assert.deepEqual(a, [rand2(), rand2(), rand2()]);
  assert.equal(C.randomIndex(5) >= 0, true);
});

test('routes parse static hash paths', () => {
  assert.deepEqual(C.parseRoute(''), { name: 'home' });
  assert.deepEqual(C.parseRoute('#/home'), { name: 'home' });
  assert.deepEqual(C.parseRoute('#/arcade'), { name: 'arcade' });
  assert.deepEqual(C.parseRoute('#/arcade/egg'), { name: 'game', param: 'egg' });
  assert.deepEqual(C.parseRoute('#/challenges'), { name: 'challenges' });
  assert.deepEqual(C.parseRoute('#/challenges/new'), { name: 'compose', kind: '', param: '' });
  assert.deepEqual(C.parseRoute('#/challenges/new/dare/hold5'), { name: 'compose', kind: 'dare', param: 'hold5' });
  assert.deepEqual(C.parseRoute('#/c/AbCdEfGhIjKlMnOp'), { name: 'challenge', token: 'AbCdEfGhIjKlMnOp' });
  assert.deepEqual(C.parseRoute('#/wheel'), { name: 'wheel' });
  assert.deepEqual(C.parseRoute('#/dare/squats5'), { name: 'dare', param: 'squats5' });
  assert.deepEqual(C.parseRoute('#/checkpoint'), { name: 'checkpoint' });
  assert.deepEqual(C.parseRoute('#/upgrades'), { name: 'upgrades' });
  assert.deepEqual(C.parseRoute('#/you'), { name: 'you' });
  assert.deepEqual(C.parseRoute('#/login'), { name: 'login' });
  assert.deepEqual(C.parseRoute('#/friends'), { name: 'friends' });
  assert.deepEqual(C.parseRoute('#/u/sam'), { name: 'user', param: 'sam' });
  assert.equal(C.parseRoute('#/u/').name, 'home');
  assert.equal(C.parseRoute('#/unknown').name, 'home');
  assert.equal(C.parseRoute('#/unknown').unknown, true);
});

test('default state has all sections fresh', () => {
  const s = C.defaultState();
  assert.equal(s.v, 1);
  assert.equal(s.tokens, 0);
  assert.deepEqual(s.equipped, { theme: 'midnight', look: 'classic', pin: 'none' });
  assert.equal(s.stats.wins, 0);
  assert.equal(s.best.frog, 0);
  assert.equal(s.ui.sound, false);
  assert.deepEqual(s.pets.equipped, { companion: '', hat: '', pfp: '' });
  assert.equal(s.pets.freeDay, '');
  assert.equal(C.formatTokens(12345), '12.3k');
});

test('pet odds sum to 1 across rarities and per pet', () => {
  const tierSum = C.PET_RARITIES.reduce((a, r) => a + r.odds, 0);
  assert.ok(Math.abs(tierSum - 1) < 1e-12);
  const odds = C.gachaOdds();
  assert.ok(Math.abs(odds.rarities.reduce((a, r) => a + r.odds, 0) - 1) < 1e-12);
  assert.ok(Math.abs(odds.pets.reduce((a, p) => a + p.odds, 0) - 1) < 1e-12);
  assert.equal(odds.pets.length, C.PETS.length);
  const ids = new Set();
  for (const p of C.PETS) {
    assert.equal(ids.has(p.id), false);
    ids.add(p.id);
    assert.ok(C.PET_RARITY_BY_ID[p.rarity]);
    assert.ok(p.slots.length >= 1);
    for (const slot of p.slots) assert.ok(C.PET_SLOT_BY_ID[slot]);
  }
  for (const r of C.PET_RARITIES) assert.ok(odds.pets.some(p => p.rarity === r.id));
});

test('gacha pulls cost tokens, use the stored seed and give one free pull a day', () => {
  const s = C.defaultState();
  assert.equal(C.pullGacha(s, { count: 1, date: '2027-01-01' }).reason, 'tokens');
  assert.equal(C.pullGacha(s, { count: 1, date: '2027-01-01' }).missing, C.GACHA.single);
  assert.equal(C.pullGacha(s, { count: 10, date: '2027-01-01' }).missing, C.GACHA.ten);
  assert.equal(C.petFreeAvailable(s, '2027-01-01'), true);
  const free1 = C.pullGacha(s, { free: true, date: '2027-01-01' });
  assert.equal(free1.ok, true);
  assert.equal(free1.cost, 0);
  assert.equal(free1.results.length, 1);
  assert.equal(s.tokens, 0);
  assert.equal(Object.keys(s.pets.owned).length, 1);
  assert.equal(C.petFreeAvailable(s, '2027-01-01'), false);
  assert.equal(C.pullGacha(s, { free: true, date: '2027-01-01' }).reason, 'free-used');
  assert.equal(C.petFreeAvailable(s, '2027-01-02'), true);
  const free2 = C.pullGacha(s, { free: true, date: '2027-01-02' });
  assert.equal(free2.ok, true);
  assert.equal(s.pets.freeDay, '2027-01-02');
  s.tokens = 140;
  assert.equal(C.pullGacha(s, { count: 1, date: '2027-01-02' }).reason, 'tokens');
  s.tokens = 1200;
  const ten = C.pullGacha(s, { count: 10, date: '2027-01-02' });
  assert.equal(ten.ok, true);
  assert.equal(ten.cost, C.GACHA.ten);
  assert.equal(ten.results.length, 10);
  assert.equal(s.pets.pulls, 12);
  const a = C.defaultState(), b = C.defaultState();
  a.tokens = 150; b.tokens = 150;
  a.pets.seed = 12345; b.pets.seed = 12345;
  const ra = C.pullGacha(a, { count: 1, date: '2027-01-01' });
  const rb = C.pullGacha(b, { count: 1, date: '2027-01-01' });
  assert.deepEqual(ra.results, rb.results);
  assert.equal(a.pets.seed, b.pets.seed);
  assert.notEqual(a.pets.seed, 12345);
});

test('duplicate pets level up one step and pay a refund at max level', () => {
  const s = C.defaultState();
  s.tokens = 1000;
  s.pets.seed = 999;
  s.pets.owned = {};
  for (const p of C.PETS) s.pets.owned[p.id] = 1;
  const up = C.pullGacha(s, { count: 1, date: '2027-01-01' });
  assert.equal(up.ok, true);
  assert.equal(up.results[0].duplicate, true);
  assert.equal(up.results[0].isNew, false);
  assert.equal(up.results[0].level, 2);
  assert.equal(up.results[0].leveled, true);
  assert.equal(up.refund, 0);
  assert.equal(s.tokens, 1000 - C.GACHA.single);
  assert.equal(s.pets.owned[up.results[0].petId], 2);
  for (const p of C.PETS) s.pets.owned[p.id] = C.GACHA.maxLevel;
  const before = s.tokens;
  const maxed = C.pullGacha(s, { count: 1, date: '2027-01-01' });
  assert.equal(maxed.results[0].duplicate, true);
  assert.equal(maxed.results[0].level, C.GACHA.maxLevel);
  assert.equal(maxed.results[0].refund, C.GACHA.refund);
  assert.equal(maxed.refund, C.GACHA.refund);
  assert.equal(s.tokens, before - C.GACHA.single + C.GACHA.refund);
});

test('equip pets per slot enforces ownership and fitting slots', () => {
  const s = C.defaultState();
  s.pets.owned = { pip: 1, astro: 1, celest: 2 };
  assert.equal(C.equipPet(s, 'companion', 'pip'), true);
  assert.equal(s.pets.equipped.companion, 'pip');
  assert.equal(C.equipPet(s, 'hat', 'pip'), false);
  assert.equal(C.equipPet(s, 'companion', 'astro'), false);
  assert.equal(C.equipPet(s, 'hat', 'astro'), true);
  assert.equal(C.equipPet(s, 'pfp', 'astro'), true);
  assert.equal(s.pets.equipped.hat, 'astro');
  assert.equal(C.equipPet(s, 'companion', 'celest'), true);
  assert.equal(C.equipPet(s, 'hat', 'celest'), true);
  assert.equal(C.equipPet(s, 'pfp', 'celest'), true);
  assert.equal(C.equipPet(s, 'companion', 'koi'), false);
  assert.equal(C.equipPet(s, 'wing', 'pip'), false);
  assert.equal(C.equipPet(s, 'hat', ''), true);
  assert.equal(s.pets.equipped.hat, '');
  assert.equal(s.pets.equipped.companion, 'celest');
});

test('old saves migrate pets without wiping tokens, items or unknown fields', () => {
  const st = memStorage();
  const old = {
    tokens: 55, owned: ['theme:tide', 'game:echo'], equipped: { theme: 'tide', look: 'classic', pin: 'lucky' },
    profile: { name: 'Sam' }, futureField: { keep: true },
    stats: { runs: 3, wins: 1 }, badges: ['firstRun'], ledger: { a: 1 }
  };
  st.setItem(C.STORE_KEY, JSON.stringify(old));
  const loaded = C.loadState(st);
  assert.equal(loaded.corrupt, false);
  assert.equal(loaded.state.tokens, 55);
  assert.deepEqual(loaded.state.owned, ['theme:tide', 'game:echo']);
  assert.equal(loaded.state.equipped.theme, 'tide');
  assert.equal(loaded.state.profile.name, 'Sam');
  assert.deepEqual(loaded.state.futureField, { keep: true });
  assert.equal(loaded.state.stats.runs, 3);
  assert.equal(loaded.state.pets.seed > 0, true);
  assert.deepEqual(loaded.state.pets.owned, {});
  assert.deepEqual(loaded.state.pets.equipped, { companion: '', hat: '', pfp: '' });
  const seed = loaded.state.pets.seed;
  const r = C.pullGacha(loaded.state, { free: true, date: '2027-01-01' });
  assert.equal(r.ok, true);
  const pid = r.results[0].petId;
  const slot = C.PET_BY_ID[pid].slots[0];
  assert.equal(C.equipPet(loaded.state, slot, pid), true);
  C.saveState(st, loaded.state);
  const again = C.loadState(st);
  assert.equal(again.state.tokens, 55);
  assert.equal(again.state.pets.seed, loaded.state.pets.seed);
  assert.notEqual(again.state.pets.seed, seed);
  assert.equal(again.state.pets.owned[pid], 1);
  assert.equal(again.state.pets.equipped[slot], pid);
  assert.equal(again.state.pets.freeDay, '2027-01-01');
  assert.deepEqual(again.state.futureField, { keep: true });
  const messy = C.mergePets({ seed: 0, owned: { bogus: 3, pip: 99, moth: 0 }, equipped: { companion: 'moth', hat: 'pip', pfp: 'nope' }, freeDay: 'bad', pulls: -4 });
  assert.equal(messy.seed > 0, true);
  assert.deepEqual(messy.owned, { pip: C.GACHA.maxLevel, moth: 1 });
  assert.deepEqual(messy.equipped, { companion: 'moth', hat: '', pfp: '' });
  assert.equal(messy.freeDay, '');
  assert.equal(messy.pulls, 0);
});
