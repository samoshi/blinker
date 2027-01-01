'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../hub/hub-core.js');

test('dare list drops calf raises and keeps squats, jumping jacks and push ups', () => {
  const ids = C.DARES.map(d => d.id);
  assert.equal(ids.includes('calf10'), false);
  assert.equal(ids.includes('squats5'), true);
  assert.equal(ids.includes('jacks10'), true);
  assert.equal(ids.includes('pushups5'), true);
  const push = C.DARE_BY_ID.pushups5;
  assert.equal(push.name, '5 push ups');
  assert.equal(push.mode, 'time');
  assert.equal(push.price, 0);
  assert.equal(push.stakePhrase, 'does 5 push ups');
  const free = C.unlockedDares(C.defaultState()).map(d => d.name);
  assert.deepEqual(free, ['5 squats', '10 jumping jacks', 'Hold it up 5 s', 'Balance 10 s', '5 push ups']);
  assert.equal(free.some(n => /calf/i.test(n)), false);
  assert.equal(C.STAKES.some(s => /calf/i.test(s.label || '')), false);
  assert.equal(C.stakeInfo('pushups5').label, 'Loser does 5 push ups, then hits the blinker first');
  assert.equal(C.unlockedDares(C.defaultState()).length, 5);
});

test('hold dare wheel state is tap start then tap stop with a minimum time', () => {
  const balance = C.DARE_BY_ID.balance10;
  let st = { running: false, startedAt: 0 };
  let a = C.dareTapAction(balance, st, 1000);
  assert.equal(a.action, 'start');
  assert.equal(a.running, true);
  assert.equal(a.startedAt, 1000);
  st = { running: a.running, startedAt: a.startedAt };
  const early = C.dareTapAction(balance, st, 9000);
  assert.equal(early.action, 'early');
  assert.equal(early.running, false);
  assert.equal(early.elapsedMs, 8000);
  assert.equal(early.min, 10000);
  const finish = C.dareTapAction(balance, st, 11000);
  assert.equal(finish.action, 'finish');
  assert.equal(finish.running, false);
  assert.equal(finish.elapsedMs, 10000);
  const long = C.dareTapAction(balance, st, 1000 + C.MAX_RES + 1);
  assert.equal(long.action, 'long');
  assert.equal(long.running, false);
  for (const id of ['hold5', 'balance10', 'wallsit20']) {
    const d = C.DARE_BY_ID[id];
    const started = C.dareTapAction(d, { running: false, startedAt: 0 }, 0);
    const done = C.dareTapAction(d, { running: true, startedAt: 0 }, d.min);
    assert.equal(started.action, 'start');
    assert.equal(done.action, 'finish');
    assert.equal(done.elapsedMs, d.min);
  }
  const timed = C.dareTapAction(C.DARE_BY_ID.squats5, { running: false, startedAt: 0 }, 600);
  assert.equal(timed.action, 'stop');
  assert.equal(timed.elapsedMs, 600);
});

test('Beat Blink charts have five short 40 note songs and max out at 1600', () => {
  assert.equal(C.BEAT_SONGS.length, 5);
  const titles = C.BEAT_SONGS.map(s => s.title);
  assert.equal(titles.includes('We Wish You a Merry Blinkmas'), true);
  assert.equal(titles.includes('Jingle Blinks'), true);
  assert.equal(titles.includes('Silent Blink'), true);
  for (const song of C.BEAT_SONGS) {
    const chart = C.beatChart(song.id);
    assert.equal(chart.notes.length, 40);
    assert.equal(chart.maxScore, 1600);
    assert.ok(chart.durationMs >= 10000 && chart.durationMs <= 20000, song.id + ' duration ' + chart.durationMs);
    assert.equal(song.pattern.length, 40);
    let last = -1;
    for (const n of chart.notes) {
      assert.ok(n.lane >= 0 && n.lane <= 3);
      assert.ok(n.timeMs > last);
      last = n.timeMs;
    }
    assert.ok(chart.notes[0].timeMs > 0);
  }
  assert.equal(C.beatChart('nope'), null);
});

test('Beat Blink judge windows and score summary handle hits, misses, combo and accuracy', () => {
  assert.deepEqual(C.beatJudge(0), { grade: 'perfect', points: 40, accuracy: 100 });
  assert.equal(C.beatJudge(-60).grade, 'perfect');
  assert.equal(C.beatJudge(61).grade, 'great');
  assert.equal(C.beatJudge(-110).grade, 'great');
  assert.equal(C.beatJudge(111).grade, 'good');
  assert.equal(C.beatJudge(-160).grade, 'good');
  assert.equal(C.beatJudge(161), null);
  assert.equal(C.beatJudge(NaN), null);

  const perfect = new Array(40).fill('perfect');
  const full = C.beatScore(perfect);
  assert.equal(full.score, 1600);
  assert.equal(full.accuracy, 100);
  assert.equal(full.maxCombo, 40);
  assert.equal(full.hits, 40);
  assert.equal(full.misses, 0);

  const mixed = C.beatScore(['perfect', 'great', 'good', 'miss', 'perfect', 'perfect']);
  assert.equal(mixed.score, 40 + 25 + 10 + 0 + 40 + 40);
  assert.equal(mixed.maxCombo, 3);
  assert.equal(mixed.misses, 1);
  assert.equal(mixed.hits, 5);
  assert.equal(mixed.accuracy, 68.3);
  assert.deepEqual(mixed.counts, { perfect: 3, great: 1, good: 1, miss: 1 });
  assert.equal(C.beatScore([]).score, 0);
  assert.equal(C.beatScore([]).accuracy, 0);
});

test('Beat Blink best score is saved per song and merges into old saves safely', () => {
  const s = C.defaultState();
  assert.deepEqual(s.beatKeys, ['d', 'f', 'j', 'k']);
  assert.deepEqual(s.beatBest, {});
  const first = C.beatBestUpdate(s, 'blinkmas', 1200);
  assert.equal(first.ok, true);
  assert.equal(first.newBest, true);
  assert.equal(first.best, 1200);
  const lower = C.beatBestUpdate(s, 'blinkmas', 900);
  assert.equal(lower.newBest, false);
  assert.equal(lower.best, 1200);
  const other = C.beatBestUpdate(s, 'silent', 700);
  assert.equal(other.newBest, true);
  assert.equal(s.beatBest.blinkmas, 1200);
  assert.equal(s.beatBest.silent, 700);
  assert.equal(C.beatBestUpdate(s, 'nope', 100).ok, false);
  assert.equal(C.beatBestUpdate(s, 'jingle', 99999).best, 1600);

  const raw = {
    tokens: 55, futureField: { keep: true },
    beatBest: { blinkmas: 1500, silent: 99999, nope: 400, jingle: -5 },
    beatKeys: ['q', '', '  ', 'm']
  };
  const merged = C.mergeState(raw);
  assert.equal(merged.tokens, 55);
  assert.deepEqual(merged.futureField, { keep: true });
  assert.deepEqual(merged.beatBest, { blinkmas: 1500, silent: 1600 });
  assert.deepEqual(merged.beatKeys, ['q', 'f', 'j', 'm']);
  assert.equal(merged.best.beat, 0);
});
