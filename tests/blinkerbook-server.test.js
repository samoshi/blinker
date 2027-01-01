'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function start() {
  const mod = await import('../server.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkerbook-test-'));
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
    const cookieValue = set ? set.split(';')[0] : '';
    return { status: res.status, json, text, cookie: cookieValue, setCookie: set, headers: res.headers };
  }
  async function close() {
    await new Promise((resolve) => server.close(resolve));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
  return { base, dataFile, req, close };
}

test('signup creates an account with a hashed password and rejects a duplicate handle', async () => {
  const s = await start();
  try {
    const r = await s.req('POST', '/api/signup', { handle: '@Sam', name: 'Sam', password: 'secret-pw' });
    assert.equal(r.status, 201);
    assert.equal(r.json.user.handle, 'sam');
    assert.equal(r.json.user.name, 'Sam');
    assert.equal(r.json.hasSave, false);
    assert.match(r.cookie, /^blinkerbook_session=/);
    assert.match(r.setCookie, /HttpOnly/i);
    assert.equal(r.json.user.password, undefined);
    assert.equal(r.json.user.hash, undefined);
    assert.equal(r.json.user.salt, undefined);

    const raw = fs.readFileSync(s.dataFile, 'utf8');
    assert.equal(raw.includes('secret-pw'), false, 'plain password must not be stored');
    const data = JSON.parse(raw);
    assert.ok(data.users.sam.hash.length >= 64);
    assert.ok(data.users.sam.salt.length >= 16);

    const dup = await s.req('POST', '/api/signup', { handle: 'SAM', name: 'Sam Two', password: 'other-pw' });
    assert.equal(dup.status, 409);
    assert.match(dup.json.error, /already taken/i);
    assert.equal(dup.cookie, '');

    const badHandle = await s.req('POST', '/api/signup', { handle: '1sam', name: 'X', password: 'secret-pw' });
    assert.equal(badHandle.status, 400);
    const shortPw = await s.req('POST', '/api/signup', { handle: 'ellie', name: 'Ellie', password: '123' });
    assert.equal(shortPw.status, 400);
    const noName = await s.req('POST', '/api/signup', { handle: 'ellie', name: '  ', password: 'secret-pw' });
    assert.equal(noName.status, 400);
  } finally { await s.close(); }
});

test('wrong password fails and sessions survive reload, logout and a server restart', async () => {
  const s = await start();
  try {
    await s.req('POST', '/api/signup', { handle: 'sam', name: 'Sam', password: 'secret-pw' });
    const wrong = await s.req('POST', '/api/login', { handle: 'sam', password: 'wrong-pw' });
    assert.equal(wrong.status, 401);
    assert.equal(wrong.cookie, '');
    const unknown = await s.req('POST', '/api/login', { handle: 'nobody', password: 'secret-pw' });
    assert.equal(unknown.status, 401);

    const login = await s.req('POST', '/api/login', { handle: '@sam', password: 'secret-pw' });
    assert.equal(login.status, 200);
    const cookie = login.cookie;
    assert.match(cookie, /^blinkerbook_session=/);

    const me = await s.req('GET', '/api/me', undefined, cookie);
    assert.equal(me.status, 200);
    assert.equal(me.json.user.handle, 'sam');
    const anon = await s.req('GET', '/api/me');
    assert.equal(anon.status, 401);
    const guestSession = await s.req('GET', '/api/session');
    assert.equal(guestSession.status, 200);
    assert.equal(guestSession.json.user, null);
    const userSession = await s.req('GET', '/api/session', undefined, cookie);
    assert.equal(userSession.status, 200);
    assert.equal(userSession.json.user.handle, 'sam');

    const raw = fs.readFileSync(s.dataFile, 'utf8');
    assert.equal(raw.includes(cookie.split('=')[1]), false, 'raw session token must not be stored');
  } finally { await s.close(); }

  const mod = await import('../server.mjs');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blinkerbook-restart-'));
  const dataFile = path.join(dir, 'data.json');
  let server = mod.createBlinkerServer({ dataFile, root: path.join(__dirname, '..') });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  let base = 'http://127.0.0.1:' + server.address().port;
  try {
    const su = await fetch(base + '/api/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ handle: 'ellie', name: 'Ellie', password: 'secret-pw' }) });
    assert.equal(su.status, 201);
    const cookie = (su.headers.get('set-cookie') || '').split(';')[0];
    await new Promise((resolve) => server.close(resolve));
    server = mod.createBlinkerServer({ dataFile, root: path.join(__dirname, '..') });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = 'http://127.0.0.1:' + server.address().port;
    const me = await fetch(base + '/api/me', { headers: { Cookie: cookie } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.handle, 'ellie');
    const out = await fetch(base + '/api/logout', { method: 'POST', headers: { Cookie: cookie } });
    assert.equal(out.status, 200);
    const after = await fetch(base + '/api/me', { headers: { Cookie: cookie } });
    assert.equal(after.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
  }
});

test('friend request, duplicate, accept, decline and self checks work', async () => {
  const s = await start();
  try {
    const sam = (await s.req('POST', '/api/signup', { handle: 'sam', name: 'Sam', password: 'secret-pw' })).cookie;
    const ellie = (await s.req('POST', '/api/signup', { handle: 'ellie', name: 'Ellie', password: 'secret-pw' })).cookie;
    const bob = (await s.req('POST', '/api/signup', { handle: 'bob', name: 'Bob', password: 'secret-pw' })).cookie;

    const self = await s.req('POST', '/api/friends/request', { handle: 'sam' }, sam);
    assert.equal(self.status, 400);
    const missing = await s.req('POST', '/api/friends/request', { handle: 'nobody' }, sam);
    assert.equal(missing.status, 404);
    const anon = await s.req('POST', '/api/friends/request', { handle: 'ellie' });
    assert.equal(anon.status, 401);

    const sent = await s.req('POST', '/api/friends/request', { handle: '@Ellie' }, sam);
    assert.equal(sent.status, 200);
    assert.deepEqual(sent.json.outgoing.map(x => x.handle), ['ellie']);
    assert.deepEqual(sent.json.friends, []);
    const again = await s.req('POST', '/api/friends/request', { handle: 'ellie' }, sam);
    assert.equal(again.status, 409);
    assert.match(again.json.error, /already sent/i);
    const reverse = await s.req('POST', '/api/friends/request', { handle: 'sam' }, ellie);
    assert.equal(reverse.status, 409);
    assert.match(reverse.json.error, /Accept it instead/i);

    const ellieMe = await s.req('GET', '/api/me', undefined, ellie);
    assert.deepEqual(ellieMe.json.incoming.map(x => x.handle), ['sam']);

    const accepted = await s.req('POST', '/api/friends/accept', { handle: 'sam' }, ellie);
    assert.equal(accepted.status, 200);
    assert.deepEqual(accepted.json.friends.map(x => x.handle), ['sam']);
    assert.deepEqual(accepted.json.incoming, []);
    const samMe = await s.req('GET', '/api/me', undefined, sam);
    assert.deepEqual(samMe.json.friends.map(x => x.handle), ['ellie']);
    const already = await s.req('POST', '/api/friends/request', { handle: 'ellie' }, sam);
    assert.equal(already.status, 409);
    assert.match(already.json.error, /already friends/i);

    const bobReq = await s.req('POST', '/api/friends/request', { handle: 'sam' }, bob);
    assert.equal(bobReq.status, 200);
    const declined = await s.req('POST', '/api/friends/decline', { handle: 'bob' }, sam);
    assert.equal(declined.status, 200);
    assert.deepEqual(declined.json.incoming, []);
    const samAfter = await s.req('GET', '/api/me', undefined, sam);
    assert.deepEqual(samAfter.json.friends.map(x => x.handle), ['ellie']);
    const profile = await s.req('GET', '/api/users/sam', undefined, ellie);
    assert.equal(profile.json.profile.friendCount, 1);
    assert.equal(profile.json.profile.friendship, 'friends');
  } finally { await s.close(); }
});

test('saves belong to their account, public profiles are read-only and feed shows friend activity', async () => {
  const s = await start();
  try {
    const sam = (await s.req('POST', '/api/signup', { handle: 'sam', name: 'Sam', password: 'secret-pw' })).cookie;
    const ellie = (await s.req('POST', '/api/signup', { handle: 'ellie', name: 'Ellie', password: 'secret-pw' })).cookie;
    await s.req('POST', '/api/friends/request', { handle: 'ellie' }, sam);
    await s.req('POST', '/api/friends/accept', { handle: 'sam' }, ellie);

    const samState = {
      tokens: 77,
      owned: ['theme:tide', 'game:echo'],
      equipped: { theme: 'tide', look: 'classic', pin: 'lucky' },
      pets: { seed: 42, owned: { pip: 2, sable: 1 }, equipped: { companion: 'sable', hat: '', pfp: '' }, freeDay: '2027-01-01', pulls: 2 },
      best: { egg: 0, beat: 900, wisp: 0, frog: 25000, echo: 0 },
      stats: { runs: 4, wins: 3, losses: 1, draws: 0, duels: 4 }
    };
    const ellieState = { tokens: 5, best: { egg: 120 } };
    const patchSam = await s.req('PATCH', '/api/me', { state: samState }, sam);
    assert.equal(patchSam.status, 200);
    assert.equal(patchSam.json.hasSave, true);
    const patchEllie = await s.req('PATCH', '/api/me', { state: ellieState }, ellie);
    assert.equal(patchEllie.status, 200);

    const samMe = await s.req('GET', '/api/me', undefined, sam);
    assert.equal(samMe.json.state.tokens, 77);
    assert.equal(samMe.json.state.pets.owned.pip, 2);
    assert.equal(samMe.json.state.best.frog, 25000);
    assert.equal(samMe.json.state.equipped.theme, 'tide');
    const ellieMe = await s.req('GET', '/api/me', undefined, ellie);
    assert.equal(ellieMe.json.state.tokens, 5);
    assert.equal(ellieMe.json.state.pets.owned.pip, undefined);
    assert.equal(ellieMe.json.state.best.frog, 0);

    const pub = await s.req('GET', '/api/users/sam', undefined, ellie);
    assert.equal(pub.status, 200);
    const p = pub.json.profile;
    assert.equal(p.handle, 'sam');
    assert.equal(p.name, 'Sam');
    assert.equal(p.tokens, 77);
    assert.deepEqual(p.owned, ['theme:tide', 'game:echo']);
    assert.equal(p.pets.owned.pip, 2);
    assert.equal(p.pets.equipped.companion, 'sable');
    assert.equal(p.best.frog, 25000);
    assert.equal(p.stats.wins, 3);
    assert.equal(p.friendCount, 1);
    assert.equal(p.friendship, 'friends');
    assert.equal(p.hash, undefined);
    assert.equal(p.salt, undefined);
    assert.equal(p.state, undefined);
    assert.equal(p.outgoing, undefined);
    const anonPub = await s.req('GET', '/api/users/sam');
    assert.equal(anonPub.status, 401);
    const selfPub = await s.req('GET', '/api/users/ellie', undefined, ellie);
    assert.equal(selfPub.json.profile.friendship, 'self');

    // Sam gets a new pet and a new best. Ellie sees it in her friend feed.
    samState.pets.owned.koi = 1;
    samState.best.beat = 1200;
    await s.req('PATCH', '/api/me', { state: samState }, sam);
    const feed = await s.req('GET', '/api/feed', undefined, ellie);
    assert.equal(feed.status, 200);
    const texts = feed.json.feed.map(e => e.text).join(' | ');
    assert.match(texts, /pulled a new pet: Koi/);
    assert.match(texts, /set a new best in Beat Blink: 1200 pts/);
    assert.ok(feed.json.feed.every(e => e.handle === 'sam' && e.name === 'Sam'));
    const samFeed = await s.req('GET', '/api/feed', undefined, sam);
    assert.ok(samFeed.json.feed.length >= 1, 'Sam sees Ellie activity');
    assert.ok(samFeed.json.feed.every(e => e.handle === 'ellie'), 'own activity is not in the friend feed');
    assert.equal(samFeed.json.feed.some(e => /Koi|1200 pts/.test(e.text)), false);
    const nameChange = await s.req('PATCH', '/api/me', { name: 'Sammy' }, sam);
    assert.equal(nameChange.status, 200);
    assert.equal(nameChange.json.user.name, 'Sammy');
    const badName = await s.req('PATCH', '/api/me', { name: '  ' }, sam);
    assert.equal(badName.status, 400);
  } finally { await s.close(); }
});

test('server serves the static hub and hides its data file', async () => {
  const s = await start();
  try {
    const hub = await s.req('GET', '/hub/');
    assert.equal(hub.status, 200);
    assert.match(hub.text, /Blinker Hub/);
    assert.match(hub.text, /__BLINKER_BOOK__/);
    const disk = fs.readFileSync(path.join(__dirname, '..', 'hub', 'index.html'), 'utf8');
    assert.equal(disk.includes('__BLINKER_BOOK__'), false, 'static index.html must stay unchanged');
    const book = await s.req('GET', '/hub/hub-book.js');
    assert.equal(book.status, 200);
    assert.match(book.text, /BlinkerBook/);
    const frog = await s.req('GET', '/frog/');
    assert.equal(frog.status, 200);
    const status = await s.req('GET', '/api/status');
    assert.equal(status.json.server, 'blinkerbook');
    const hidden = await s.req('GET', '/.blinkerbook-data.json');
    assert.equal(hidden.status, 404);
    const traversal = await s.req('GET', '/hub/..%2f..%2fserver.mjs');
    assert.equal(traversal.status, 404);
  } finally { await s.close(); }
});
