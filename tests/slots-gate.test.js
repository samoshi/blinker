'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const slots = import('../hub/slots/gate.js');

function seq(values) {
  const queue = values.slice();
  return () => queue.length ? queue.shift() : 0.99;
}

test('slots gate config defaults and six dark symbols are present', async () => {
  const S = await slots;
  assert.equal(S.CONFIG.when, 'Tonight');
  assert.equal(S.CONFIG.msg, 'Checkpoint. Bring your blinker.');
  assert.equal(S.CONFIG.pity, 15);
  assert.equal(S.CONFIG.spinMs, 1200);
  assert.deepEqual(S.SYMBOLS.map(s => s.id), ['eye', 'heart', 'duck', 'star', 'note', 'bolt']);
  assert.equal(S.SYMBOLS.length, 6);
  assert.equal(S.WIN_SYMBOL, 'eye');
  assert.equal(S.NON_EYES.length, 5);
});

test('slot odds rise each spin, sum sensibly and guarantee the win on spin 15', async () => {
  const S = await slots;
  let prev = 0;
  for (let spin = 1; spin <= 14; spin++) {
    const p = S.eyeChance(spin);
    assert.ok(p > prev && p < 1, 'eye chance rises on spin ' + spin);
    assert.equal(S.winChance(spin), p * p * p);
    const random = () => 0.99;
    for (let i = 0; i < 20; i++) assert.equal(S.reelsForSpin(spin, random).includes('eye'), false);
    prev = p;
  }
  assert.equal(S.eyeChance(15), 1);
  assert.equal(S.winChance(15), 1);
  for (let i = 0; i < 20; i++) {
    assert.deepEqual(S.reelsForSpin(15, () => 0.99), ['eye', 'eye', 'eye']);
    assert.deepEqual(S.reelsForSpin(40, () => 0.99), ['eye', 'eye', 'eye']);
  }
  // A normal run with the worst luck reaches the guarantee, so every run wins within 15 spins.
  let won = 0;
  for (let spin = 1; spin <= 15; spin++) {
    const r = S.evaluate(S.reelsForSpin(spin, () => 0.99));
    if (r.win) won = spin;
  }
  assert.equal(won, 15);
});

test('near miss, triple, miss and winning lines are evaluated correctly', async () => {
  const S = await slots;
  assert.deepEqual(S.evaluate(['eye', 'eye', 'eye']), {
    win: true, kind: 'win', line: 'Three Blinker eyes! The invitation is unlocked.'
  });
  const nearEyes = S.evaluate(['eye', 'eye', 'bolt']);
  assert.equal(nearEyes.win, false);
  assert.equal(nearEyes.kind, 'near');
  assert.equal(nearEyes.pair, 'eye');
  assert.match(nearEyes.line, /^So close\. Two Blinker eyes and one lightning\.$/);
  const nearDucks = S.evaluate(['duck', 'star', 'duck']);
  assert.equal(nearDucks.kind, 'near');
  assert.equal(nearDucks.pair, 'duck');
  assert.match(nearDucks.line, /Two ducks and one star/);
  const triple = S.evaluate(['heart', 'heart', 'heart']);
  assert.equal(triple.win, false);
  assert.equal(triple.kind, 'triple');
  assert.match(triple.line, /Three hearts! No blinker triple/);
  const miss = S.evaluate(['note', 'duck', 'star']);
  assert.equal(miss.kind, 'miss');
  assert.equal(miss.win, false);
});

test('deterministic spin draws give near miss, triple and forced eyes as expected', async () => {
  const S = await slots;
  // Spin 1 eye chance is 20%. Two eyes then a bolt is a near miss.
  assert.deepEqual(S.reelsForSpin(1, seq([0, 0, 0.99, 0.99])), ['eye', 'eye', 'bolt']);
  // Four matching non-eye draws give a triple that still does not unlock.
  const triple = S.reelsForSpin(1, () => 0.99);
  assert.deepEqual(triple, ['bolt', 'bolt', 'bolt']);
  assert.equal(S.evaluate(triple).win, false);
  // Three low draws give eyes on spin 1 when luck is on her side.
  const eyes = S.reelsForSpin(1, () => 0);
  assert.deepEqual(eyes, ['eye', 'eye', 'eye']);
  assert.equal(S.evaluate(eyes).win, true);
});
