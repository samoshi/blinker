'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createBlinkerServer } = require('../server.mjs');

const ROOT = path.resolve(__dirname, '..');

async function startServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blinker-versus-'));
  const dataFile = path.join(dir, 'data.json');
  const server = createBlinkerServer({
    dataFile, root: ROOT,
    versusCountdownMs: options.versusCountdownMs || 120,
    versusGraceMs: options.versusGraceMs || 5000,
    frogGraceMs: options.frogGraceMs
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  return {
    dir, dataFile, server, port, base: 'http://127.0.0.1:' + port,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

async function api(base, method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
}

function connectClient(base, params) {
  const url = base.replace(/^http/, 'ws') + '/ws/versus?' + new URLSearchParams(params).toString();
  const ws = new WebSocket(url);
  const client = {
    ws, msgs: [], waiters: [], closeInfo: null, closeWaiters: [],
    send(obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    waitFor(pred, ms = 6000) {
      const found = this.msgs.find((m) => !m._taken && pred(m));
      if (found) { found._taken = true; return Promise.resolve(found); }
      return new Promise((resolve, reject) => {
        const w = { pred, resolve, reject };
        w.timer = setTimeout(() => {
          const i = this.waiters.indexOf(w);
          if (i >= 0) this.waiters.splice(i, 1);
          reject(new Error('Timed out waiting for message. Last: ' + JSON.stringify(this.msgs.slice(-3))));
        }, ms);
        this.waiters.push(w);
      });
    },
    waitClose(ms = 5000) {
      if (this.closeInfo) return Promise.resolve(this.closeInfo);
      return new Promise((resolve, reject) => {
        const w = { resolve };
        w.timer = setTimeout(() => reject(new Error('Timed out waiting for close')), ms);
        this.closeWaiters.push(w);
      });
    },
    close() { try { ws.close(); } catch (e) {} }
  };
  ws.addEventListener('message', (ev) => {
    let m;
    try { m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8')); } catch (e) { return; }
    if (!m || typeof m !== 'object') return;
    const w = client.waiters.find((x) => x.pred(m));
    if (w) {
      clearTimeout(w.timer);
      client.waiters.splice(client.waiters.indexOf(w), 1);
      m._taken = true;
      w.resolve(m);
    } else {
      client.msgs.push(m);
    }
  });
  ws.addEventListener('close', (ev) => {
    client.closeInfo = { code: ev.code, reason: ev.reason };
    for (const w of client.closeWaiters.splice(0)) { clearTimeout(w.timer); w.resolve(client.closeInfo); }
    for (const w of client.waiters.splice(0)) {
      clearTimeout(w.timer);
      if (/full|not found/i.test(ev.reason || '')) w.resolve({ type: 'state', close: client.closeInfo });
      else w.reject(new Error('Socket closed: ' + ev.code + ' ' + ev.reason));
    }
  });
  return client;
}

async function createVersusRoom(base, body) {
  const res = await api(base, 'POST', '/api/versus/rooms', body);
  assert.equal(res.status, 201, JSON.stringify(res.json));
  assert.equal(res.json.ok, true);
  assert.match(res.json.room.code, /^[A-Z0-9]{4}$/);
  return res.json.room;
}

test('versus room create, join, shared countdown and start work for Egg Sprint', async () => {
  const s = await startServer();
  const room = await createVersusRoom(s.base, { game: 'egg', name: 'Sam' });
  assert.equal(room.game, 'egg');
  const code = room.code;
  const lookup = await api(s.base, 'GET', '/api/versus/rooms/' + code);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.json.room.players, 0);
  assert.equal(lookup.json.room.full, false);
  const bad = await api(s.base, 'GET', '/api/versus/rooms/ZZZZ');
  assert.equal(bad.status, 404);
  assert.match(bad.json.error, /not found/i);
  const invalidGame = await api(s.base, 'POST', '/api/versus/rooms', { game: 'frog', name: 'Sam' });
  assert.equal(invalidGame.status, 400);

  const a = connectClient(s.base, { room: code, pid: 'p-sam', name: 'Sam', handle: 'sam' });
  const stateA = await a.waitFor((m) => m.type === 'state' && m.you === 0);
  assert.equal(stateA.phase, 'waiting');
  assert.equal(stateA.players.length, 1);
  assert.equal(stateA.players[0].name, 'Sam');

  const b = connectClient(s.base, { room: code, pid: 'p-ellie', name: 'Ellie', handle: 'ellie' });
  const stateB = await b.waitFor((m) => m.type === 'state' && m.you === 1);
  assert.equal(stateB.players.length, 2);
  const cdA = await a.waitFor((m) => m.type === 'countdown');
  const cdB = await b.waitFor((m) => m.type === 'countdown');
  assert.equal(cdA.startsAt, cdB.startsAt);
  assert.equal(cdA.seed, cdB.seed);
  assert.ok(cdA.countdownMs >= 20);
  const startA = await a.waitFor((m) => m.type === 'start', 3000);
  const startB = await b.waitFor((m) => m.type === 'start', 3000);
  assert.equal(startA.startsAt, startB.startsAt);
  assert.equal(startA.seed, startB.seed);
  assert.equal(startA.round, 1);

  const full = await api(s.base, 'GET', '/api/versus/rooms/' + code);
  assert.equal(full.json.room.full, true);

  a.close(); b.close();
  await s.close();
});

test('versus relays live progress, settles one shared winner card and supports rematch', async () => {
  const s = await startServer();
  const room = await createVersusRoom(s.base, { game: 'egg', name: 'Sam' });
  const code = room.code;
  const a = connectClient(s.base, { room: code, pid: 'p-sam', name: 'Sam', handle: 'sam' });
  const b = connectClient(s.base, { room: code, pid: 'p-ellie', name: 'Ellie', handle: 'ellie' });
  await a.waitFor((m) => m.type === 'state' && m.you === 0);
  await b.waitFor((m) => m.type === 'state' && m.you === 1);
  await a.waitFor((m) => m.type === 'start', 3000);
  await b.waitFor((m) => m.type === 'start', 3000);

  a.send({ type: 'progress', score: 120, progress: 5, eggs: 5 });
  const progB = await b.waitFor((m) => m.type === 'progress' && m.seat === 0);
  assert.equal(progB.score, 120);
  assert.equal(progB.eggs, 5);
  b.send({ type: 'progress', score: 90, progress: 4, eggs: 4 });
  const progA = await a.waitFor((m) => m.type === 'progress' && m.seat === 1);
  assert.equal(progA.score, 90);
  assert.equal(progA.eggs, 4);

  a.send({ type: 'finish', score: 4000, extra: { opened: 12, golden: 1 } });
  const finB = await b.waitFor((m) => m.type === 'finished' && m.seat === 0);
  assert.equal(finB.score, 4000);
  assert.equal(finB.name, 'Sam');
  b.send({ type: 'finish', score: 3000, extra: { opened: 9, golden: 0 } });
  const resA = await a.waitFor((m) => m.type === 'result');
  const resB = await b.waitFor((m) => m.type === 'result');
  assert.equal(resA.winner, 0);
  assert.deepEqual(resA.scores, [4000, 3000]);
  assert.deepEqual(resB.scores, [4000, 3000]);
  assert.equal(resA.winner, resB.winner);
  assert.equal(resA.at, resB.at);
  assert.equal(resA.players[0].name, 'Sam');
  assert.equal(resA.players[1].name, 'Ellie');
  assert.equal(resA.players[0].extra.opened, 12);
  assert.equal(resA.game, 'egg');
  const endA = await a.waitFor((m) => m.type === 'state' && m.phase === 'finished');
  assert.equal(endA.result.winner, 0);
  assert.equal(endA.result.at, resA.at);

  a.send({ type: 'rematch' });
  const cdA = await a.waitFor((m) => m.type === 'countdown' && m.round === 2);
  const cdB = await b.waitFor((m) => m.type === 'countdown' && m.round === 2);
  assert.equal(cdA.startsAt, cdB.startsAt);
  await a.waitFor((m) => m.type === 'start' && m.round === 2, 3000);
  await b.waitFor((m) => m.type === 'start' && m.round === 2, 3000);
  a.send({ type: 'finish', score: 500 });
  b.send({ type: 'finish', score: 500 });
  const tieA = await a.waitFor((m) => m.type === 'result' && m.round === 2);
  const tieB = await b.waitFor((m) => m.type === 'result' && m.round === 2);
  assert.equal(tieA.winner, 'tie');
  assert.deepEqual(tieA.scores, [500, 500]);
  assert.equal(tieB.winner, 'tie');
  assert.equal(tieA.at, tieB.at);

  a.close(); b.close();
  await s.close();
});

test('versus rejects a third player and wrong codes, lists hosted rooms and survives leave and reconnect', async () => {
  const s = await startServer();
  const room = await createVersusRoom(s.base, { game: 'beat', songId: 'silent', name: 'Sam' });
  const code = room.code;
  assert.equal(room.songId, 'silent');
  const defaultSong = await createVersusRoom(s.base, { game: 'beat', name: 'Sam' });
  assert.equal(defaultSong.songId, 'blinkmas');
  const code2 = defaultSong.code;

  const hosted = await api(s.base, 'GET', '/api/versus/rooms');
  assert.equal(hosted.json.rooms.length, 0, 'guest hosts are not listed publicly');

  const a = connectClient(s.base, { room: code, pid: 'p1', name: 'Sam' });
  await a.waitFor((m) => m.type === 'state' && m.you === 0);
  const b = connectClient(s.base, { room: code, pid: 'p2', name: 'Ellie' });
  await b.waitFor((m) => m.type === 'state' && m.you === 1);

  const c = connectClient(s.base, { room: code, pid: 'p3', name: 'Third' });
  const closed = await c.waitClose();
  assert.equal(closed.code, 4002);
  assert.match(closed.reason, /full/i);

  const wrong = connectClient(s.base, { room: 'QQQQ', pid: 'p4', name: 'Nope' });
  const wrongClosed = await wrong.waitClose();
  assert.equal(wrongClosed.code, 4004);
  assert.match(wrongClosed.reason, /not found/i);

  b.close();
  const left = await a.waitFor((m) => m.type === 'left' && m.seat === 1);
  assert.equal(left.name, 'Ellie');
  assert.equal(left.connectedCount, 1);
  const afterLeave = await a.waitFor((m) => m.type === 'state' && m.players.some((p) => p.seat === 1 && p.connected === false));
  assert.equal(afterLeave.players.find((p) => p.seat === 0).connected, true);

  const b2 = connectClient(s.base, { room: code, pid: 'p2', name: 'Ellie' });
  const stateB2 = await b2.waitFor((m) => m.type === 'state');
  assert.equal(stateB2.you, 1, 'same pid gets the same seat back');
  assert.equal(stateB2.players.find((p) => p.seat === 1).name, 'Ellie');
  const back = await a.waitFor((m) => m.type === 'state' && m.players.some((p) => p.seat === 1 && p.connected === true));
  assert.equal(back.players.length, 2);

  a.close(); b2.close(); c.close(); wrong.close();
  await s.close();
  void code2;
});
