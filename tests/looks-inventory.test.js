'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const C = require('../hub/hub-core.js');

const SMALL_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=';

async function start() {
  const mod = await import('../server.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blinker-looks-test-'));
  const dataFile = path.join(dir, 'data.json');
  const server = mod.createBlinkerServer({ dataFile, root: path.join(__dirname, '..') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  async function req(method, url, body, cookie) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    const set = res.headers.get('set-cookie') || '';
    return { status: res.status, json, text, cookie: set ? set.split(';')[0] : '' };
  }
  async function close() {
    await new Promise((resolve) => server.close(resolve));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
  return { base, dataFile, req, close };
}

test('loot box pool covers every cosmetic kind with dark defaults excluded and odds summing to one', () => {
  const pool = C.lootPool();
  const kinds = new Set(pool.map((x) => x.kind));
  for (const k of ['theme', 'background', 'gameTheme', 'eggTheme', 'eggHat']) assert.ok(kinds.has(k), 'pool has ' + k);
  const ids = new Set(pool.map((x) => x.itemId));
  assert.equal(ids.size, pool.length, 'no duplicate pool entries');
  for (const bad of ['background:night', 'eggTheme:sunny', 'eggHat:none', 'gameTheme:egg-sunny', 'gameTheme:beat-neon', 'gameTheme:wisp-moon', 'gameTheme:frog-pond', 'theme:midnight']) {
    assert.equal(ids.has(bad), false, 'default item not in pool: ' + bad);
  }
  for (const x of pool) {
    assert.ok(x.price > 0, 'loot item has a token value: ' + x.itemId);
    assert.ok(C.PET_RARITY_BY_ID[x.rarity], 'valid rarity for ' + x.itemId);
    assert.ok(x.name && x.desc, 'pool entry has name and desc');
  }
  const odds = C.lootOdds();
  let total = 0;
  for (const r of odds) {
    const sum = r.items.reduce((a, it) => a + it.odds, 0);
    assert.ok(Math.abs(sum - r.odds) < 1e-12, 'rarity odds match items for ' + r.id);
    total += sum;
  }
  assert.ok(Math.abs(total - 1) < 1e-12, 'all loot odds sum to 1');
  assert.equal(C.LOOT_BOX.price, 100);
  assert.deepEqual(C.LOOT_BOX.refunds, { common: 15, rare: 30, epic: 55, legendary: 80 });
});

test('loot box pulls cost tokens, give one new cosmetic and refund duplicates', () => {
  const a = C.defaultState();
  const b = C.defaultState();
  a.tokens = 500; b.tokens = 500;
  a.lootBox.seed = 123456; b.lootBox.seed = 123456;
  const ra = C.pullLootBox(a);
  const rb = C.pullLootBox(b);
  assert.equal(ra.ok, true);
  assert.equal(ra.item.itemId, rb.item.itemId, 'same seed gives the same box item');
  assert.equal(ra.cost, 100);
  assert.equal(a.tokens, 400);
  assert.equal(ra.duplicate, false);
  assert.equal(ra.isNew, true);
  assert.ok(C.itemOwned(a, ra.item.itemId), 'new item is owned');
  assert.ok(a.owned.includes(ra.item.itemId));
  assert.equal(a.lootBox.pulls, 1);
  assert.notEqual(a.lootBox.seed, 123456, 'seed advances after a pull');

  const poor = C.defaultState();
  poor.tokens = 99;
  const fail = C.pullLootBox(poor);
  assert.equal(fail.ok, false);
  assert.equal(fail.reason, 'tokens');
  assert.equal(fail.missing, 1);
  assert.equal(poor.tokens, 99);
  assert.equal(poor.owned.length, 0);

  const dup = C.defaultState();
  dup.tokens = 100;
  dup.owned = C.lootPool().map((x) => x.itemId);
  const before = dup.owned.length;
  const rd = C.pullLootBox(dup);
  assert.equal(rd.ok, true);
  assert.equal(rd.duplicate, true);
  assert.equal(rd.isNew, false);
  assert.equal(rd.refund, C.LOOT_BOX.refunds[rd.rarity]);
  assert.equal(dup.owned.length, before, 'duplicate does not add an owned entry');
  assert.equal(dup.tokens, rd.refund, 'tokens are 100 - 100 + refund');
});

test('equipping cosmetics enforces ownership, slots and defaults for every category', () => {
  const s = C.defaultState();
  assert.equal(C.equip(s, 'background', 'aurora'), false, 'unowned background rejected');
  assert.equal(C.equip(s, 'gameTheme', 'beat-violet'), false, 'unowned game theme rejected');
  assert.equal(C.equip(s, 'eggTheme', 'ember'), false, 'unowned egg theme rejected');
  assert.equal(C.equip(s, 'eggHat', 'crown'), false, 'unowned egg hat rejected');
  assert.equal(C.equip(s, 'background', 'nope'), false);
  assert.equal(C.equip(s, 'nope', 'aurora'), false);
  s.owned.push('background:aurora', 'gameTheme:beat-violet', 'eggTheme:ember', 'eggHat:crown', 'theme:tide', 'theme:gilded');

  assert.equal(C.equip(s, 'background', 'aurora'), true);
  assert.equal(s.cosmetics.background, 'aurora');
  assert.equal(C.equip(s, 'gameTheme', 'beat-violet'), true);
  assert.equal(s.cosmetics.gameThemes.beat, 'beat-violet');
  assert.equal(s.cosmetics.gameThemes.egg, 'egg-sunny', 'other games keep defaults');
  assert.equal(C.equip(s, 'eggTheme', 'ember'), true);
  assert.equal(s.cosmetics.eggTheme, 'ember');
  assert.equal(C.equip(s, 'eggHat', 'crown'), true);
  assert.equal(s.cosmetics.eggHat, 'crown');
  assert.equal(C.equip(s, 'theme', 'gilded'), true);
  assert.equal(s.equipped.theme, 'gilded');

  assert.equal(C.unequip(s, 'background', 'aurora'), true);
  assert.equal(s.cosmetics.background, 'night');
  assert.equal(C.unequip(s, 'background', 'night'), false, 'default is already unequipped');
  assert.equal(C.unequip(s, 'gameTheme', 'beat-violet'), true);
  assert.equal(s.cosmetics.gameThemes.beat, 'beat-neon');
  assert.equal(C.unequip(s, 'gameTheme', 'beat-synth'), false, 'wrong game theme not equipped');
  assert.equal(C.unequip(s, 'eggTheme', 'ember'), true);
  assert.equal(s.cosmetics.eggTheme, 'sunny');
  assert.equal(C.unequip(s, 'eggHat', 'crown'), true);
  assert.equal(s.cosmetics.eggHat, 'none');
  assert.equal(C.unequip(s, 'theme', 'gilded'), true);
  assert.equal(s.equipped.theme, 'midnight');

  const m = C.mergeState({
    owned: ['background:aurora'],
    cosmetics: { background: 'aurora', eggTheme: 'ember', eggHat: 'crown', gameThemes: { beat: 'beat-violet', egg: 'egg-royal' } },
    lootBox: { seed: 98765, pulls: 4 },
    ui: { sound: true, youBtn: { x: 120, y: 300 } }
  });
  assert.equal(m.cosmetics.background, 'aurora', 'owned cosmetic survives merge');
  assert.equal(m.cosmetics.eggTheme, 'sunny', 'unowned egg theme falls back');
  assert.equal(m.cosmetics.eggHat, 'none', 'unowned egg hat falls back');
  assert.equal(m.cosmetics.gameThemes.beat, 'beat-neon', 'unowned game theme falls back');
  assert.equal(m.cosmetics.gameThemes.egg, 'egg-sunny');
  for (const g of C.GAME_THEME_GAMES) assert.ok(C.GAME_THEME_BY_ID[m.cosmetics.gameThemes[g]], 'valid game theme for ' + g);
  assert.equal(m.lootBox.seed, 98765);
  assert.equal(m.lootBox.pulls, 4);
  assert.deepEqual(m.ui.youBtn, { x: 120, y: 300 });
  assert.equal(m.equipped.theme, 'midnight');
  const bad = C.mergeState({ ui: { youBtn: { x: 'bad', y: 3 } } });
  assert.equal(bad.ui.youBtn, null);
});

test('avatar data URL check accepts a small png and rejects big or wrong files', () => {
  const ok = C.checkAvatarDataUrl(SMALL_PNG);
  assert.equal(ok.ok, true);
  assert.ok(ok.bytes > 0 && ok.bytes < 200);
  const huge = 'data:image/png;base64,' + 'A'.repeat(280000);
  const big = C.checkAvatarDataUrl(huge);
  assert.equal(big.ok, false);
  assert.ok(big.bytes > C.MAX_AVATAR_BYTES);
  assert.match(big.error, /too large/i);
  assert.match(big.error, /200 KB/);
  assert.equal(C.checkAvatarDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=').ok, false);
  assert.equal(C.checkAvatarDataUrl('https://example.com/a.png').ok, false);
  assert.equal(C.checkAvatarDataUrl('').ok, false);
  assert.equal(C.checkAvatarDataUrl(null).ok, false);
});

test('floating button position saves into state and clamps to the viewport', () => {
  assert.deepEqual(C.DEFAULT_FAB, { x: 14, y: 84 });
  assert.deepEqual(C.clampFabPos(null, 390, 844, 56), { x: 14, y: 84 });
  assert.deepEqual(C.clampFabPos({ x: -50, y: 99999 }, 390, 844, 56), { x: 0, y: 788 });
  assert.deepEqual(C.clampFabPos({ x: 500, y: -10 }, 390, 844, 56), { x: 334, y: 0 });
  assert.deepEqual(C.clampFabPos({ x: 200.6, y: 120.4 }, 1440, 900, 56), { x: 201, y: 120 });
  const m = C.mergeState({ ui: { sound: false, youBtn: { x: 240, y: 410 } } });
  assert.deepEqual(m.ui.youBtn, { x: 240, y: 410 });
  const old = C.mergeState({ equipped: { theme: 'sunset', look: 'classic', pin: 'none' }, tokens: 5 });
  assert.equal(old.ui.youBtn, null, 'old save without a button position loads');
  assert.equal(old.cosmetics.background, 'night');
  assert.equal(old.lootBox.pulls, 0);
});

test('server stores avatar and fab position, shares avatar on profile and feed, rejects big avatar', async () => {
  const s = await start();
  try {
    const sam = await s.req('POST', '/api/signup', { handle: 'sam', name: 'Sam', password: 'secret-pw' });
    const ellie = await s.req('POST', '/api/signup', { handle: 'ellie', name: 'Ellie', password: 'secret-pw' });
    const samC = sam.cookie, ellieC = ellie.cookie;
    assert.equal(sam.status, 201);
    assert.equal(ellie.status, 201);

    const huge = 'data:image/png;base64,' + 'A'.repeat(280000);
    const bad = await s.req('PATCH', '/api/me', { avatar: huge }, samC);
    assert.equal(bad.status, 400);
    assert.match(bad.json.error, /too large/i);
    const wrong = await s.req('PATCH', '/api/me', { avatar: 'data:text/plain;base64,aGk=' }, samC);
    assert.equal(wrong.status, 400);
    const me0 = await s.req('GET', '/api/me', undefined, samC);
    assert.equal(me0.json.user.avatar, '', 'rejected photo is not stored');

    const ok = await s.req('PATCH', '/api/me', { avatar: SMALL_PNG }, samC);
    assert.equal(ok.status, 200);
    assert.equal(ok.json.user.avatar, SMALL_PNG);

    const st = C.defaultState();
    st.ui.youBtn = { x: 111, y: 222 };
    st.best.egg = 12;
    st.pets.owned.pip = 1;
    const up = await s.req('PATCH', '/api/me', { state: st }, samC);
    assert.equal(up.status, 200);
    assert.deepEqual(up.json.state.ui.youBtn, { x: 111, y: 222 });

    await s.req('POST', '/api/friends/request', { handle: 'sam' }, ellieC);
    const acc = await s.req('POST', '/api/friends/accept', { handle: 'ellie' }, samC);
    assert.equal(acc.status, 200);

    const me = await s.req('GET', '/api/me', undefined, samC);
    assert.deepEqual(me.json.state.ui.youBtn, { x: 111, y: 222 });
    assert.equal(me.json.user.avatar, SMALL_PNG);

    const prof = await s.req('GET', '/api/users/sam', undefined, ellieC);
    assert.equal(prof.status, 200);
    assert.equal(prof.json.profile.avatar, SMALL_PNG);

    const ef = await s.req('GET', '/api/me', undefined, ellieC);
    assert.ok(ef.json.feed.length > 0, 'friend feed has activity');
    assert.ok(ef.json.feed.every((ev) => ev.avatar === SMALL_PNG), 'feed entries carry the friend avatar');

    const raw = fs.readFileSync(s.dataFile, 'utf8');
    assert.ok(raw.includes(SMALL_PNG), 'avatar data URL lives in the server account file');

    const cleared = await s.req('PATCH', '/api/me', { avatar: '' }, samC);
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.user.avatar, '');
    const me2 = await s.req('GET', '/api/me', undefined, samC);
    assert.equal(me2.json.user.avatar, '');
  } finally {
    await s.close();
  }
});
