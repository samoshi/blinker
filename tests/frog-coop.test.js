'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createBlinkerServer } = require('../server.mjs');

const ROOT = path.resolve(__dirname, '..');

async function startServer(options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blinker-frog-coop-'));
  const dataFile = path.join(dir, 'data.json');
  const server = createBlinkerServer({ dataFile, root: ROOT, frogGraceMs: options.frogGraceMs });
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
  const url = base.replace(/^http/, 'ws') + '/ws/frog?' + new URLSearchParams(params).toString();
  const ws = new WebSocket(url);
  const client = {
    ws, msgs: [], waiters: [], closeInfo: null, closeWaiters: [], onState: null,
    send(obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); },
    waitFor(pred, ms = 6000) {
      const found = this.msgs.find((m) => !m._taken && pred(m));
      if (found) { found._taken = true; return Promise.resolve(found); }
      return new Promise((resolve, reject) => {
        const w = { pred, resolve, reject };
        w.timer = setTimeout(() => {
          const i = this.waiters.indexOf(w);
          if (i >= 0) this.waiters.splice(i, 1);
          reject(new Error('Timed out waiting for message. Last: ' + JSON.stringify(this.msgs.slice(-2))));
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
    if (m.type === 'state' && client.onState) { try { client.onState(m); } catch (e) {} }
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

async function createRoom(base, name = 'Sam') {
  const res = await api(base, 'POST', '/api/frog/rooms', { name });
  assert.equal(res.status, 201);
  assert.equal(res.json.ok, true);
  assert.match(res.json.room.code, /^[A-Z0-9]{4}$/);
  return res.json.room.code;
}

test('frog co-op room create and join gives two seats and lists full', async () => {
  const s = await startServer();
  const code = await createRoom(s.base);
  const lookup = await api(s.base, 'GET', '/api/frog/rooms/' + code);
  assert.equal(lookup.status, 200);
  assert.equal(lookup.json.room.players, 0);
  assert.equal(lookup.json.room.full, false);

  const bad = await api(s.base, 'GET', '/api/frog/rooms/ZZZZ');
  assert.equal(bad.status, 404);
  assert.match(bad.json.error, /not found/i);

  const a = connectClient(s.base, { room: code, pid: 'p-sam', name: 'Sam', handle: 'sam' });
  const stateA = await a.waitFor((m) => m.type === 'state');
  assert.equal(stateA.you, 0);
  assert.equal(stateA.players.length, 1);
  assert.equal(stateA.players[0].name, 'Sam');
  assert.equal(stateA.players[0].handle, 'sam');

  const b = connectClient(s.base, { room: code, pid: 'p-ellie', name: 'Ellie', handle: 'ellie' });
  const stateB = await b.waitFor((m) => m.type === 'state');
  assert.equal(stateB.you, 1);
  assert.equal(stateB.players.length, 2);
  assert.equal(stateB.players[1].name, 'Ellie');
  const joined = await a.waitFor((m) => m.type === 'joined' && m.seat === 1);
  assert.equal(joined.name, 'Ellie');

  const full = await api(s.base, 'GET', '/api/frog/rooms/' + code);
  assert.equal(full.json.room.players, 2);
  assert.equal(full.json.room.full, true);

  const hosted = await api(s.base, 'GET', '/api/frog/rooms');
  assert.equal(hosted.json.rooms.length, 0, 'guest hosts are not listed publicly');

  const wrong = connectClient(s.base, { room: 'QQQQ', pid: 'p-x', name: 'X' });
  const wrongClose = await wrong.waitClose();
  assert.equal(wrongClose.code, 4004);
  assert.match(wrongClose.reason, /not found/i);

  a.close(); b.close(); wrong.close();
  await s.close();
});

test('frog co-op rejects a third player when the room is full', async () => {
  const s = await startServer();
  const code = await createRoom(s.base);
  const a = connectClient(s.base, { room: code, pid: 'p1', name: 'Sam' });
  await a.waitFor((m) => m.type === 'state' && m.you === 0);
  const b = connectClient(s.base, { room: code, pid: 'p2', name: 'Ellie' });
  await b.waitFor((m) => m.type === 'state' && m.you === 1);

  const c = connectClient(s.base, { room: code, pid: 'p3', name: 'Third' });
  const closed = await c.waitClose();
  assert.equal(closed.code, 4002);
  assert.match(closed.reason, /full/i);

  a.close(); b.close(); c.close();
  await s.close();
});

test('frog co-op counts drops from either frog into the shared 16 and broadcasts one finish', async () => {
  const s = await startServer();
  const code = await createRoom(s.base);
  const a = connectClient(s.base, { room: code, pid: 'p1', name: 'Sam' });
  const b = connectClient(s.base, { room: code, pid: 'p2', name: 'Ellie' });
  await a.waitFor((m) => m.type === 'state' && m.you === 0);
  await b.waitFor((m) => m.type === 'state' && m.you === 1);
  await a.waitFor((m) => m.type === 'joined' && m.seat === 1);

  let steerSeat = 0, steering = true;
  function steer(client, seat) {
    client.onState = (m) => {
      if (!steering || seat !== steerSeat) return;
      const fly = (m.flies || [])[0];
      if (fly) client.send({ type: 'move', x: fly.x, y: fly.y });
    };
  }
  steer(a, 0);
  steer(b, 1);

  const firstDrops = [];
  const dropWatcher = (m) => { if (m.type === 'drop') firstDrops.push(m); };
  a.ws.addEventListener('message', (ev) => { try { const m = JSON.parse(ev.data); if (m && m.type === 'drop') firstDrops.push(m); } catch (e) {} });
  b.ws.addEventListener('message', (ev) => { try { const m = JSON.parse(ev.data); if (m && m.type === 'drop') firstDrops.push(m); } catch (e) {} });

  await a.waitFor((m) => m.type === 'drop' && m.seat === 0, 8000);
  await b.waitFor((m) => m.type === 'drop' && m.seat === 0, 8000);
  steerSeat = 1;
  const finishA = await a.waitFor((m) => m.type === 'finish', 30000);
  const finishB = await b.waitFor((m) => m.type === 'finish', 30000);
  steering = false;

  assert.equal(finishA.drops, 16);
  assert.equal(finishB.drops, 16);
  assert.equal(finishA.total, 16);
  assert.equal(finishA.timeMs, finishB.timeMs);
  assert.match(finishA.painting, /Catnap/);
  assert.ok(firstDrops.some((d) => d.seat === 0), 'seat 0 collected at least one drop');
  assert.ok(firstDrops.some((d) => d.seat === 1), 'seat 1 collected at least one drop');
  assert.ok(firstDrops.every((d) => d.drops >= 1 && d.drops <= 16 && d.total === 16), 'drop counts are shared and rise to 16');

  const endA = await a.waitFor((m) => m.type === 'state' && m.finished === true, 3000);
  const endB = await b.waitFor((m) => m.type === 'state' && m.finished === true, 3000);
  assert.equal(endA.drops, 16);
  assert.equal(endB.drops, 16);
  assert.equal(endA.timeMs, finishA.timeMs);
  assert.equal(endB.timeMs, finishB.timeMs);
  void dropWatcher;

  a.close(); b.close();
  await s.close();
});

test('frog co-op tells the other frog when someone leaves and allows reconnect with the same pid', async () => {
  const s = await startServer({ frogGraceMs: 5000 });
  const code = await createRoom(s.base);
  const a = connectClient(s.base, { room: code, pid: 'p-sam', name: 'Sam' });
  const b = connectClient(s.base, { room: code, pid: 'p-ellie', name: 'Ellie' });
  await a.waitFor((m) => m.type === 'state' && m.you === 0);
  await b.waitFor((m) => m.type === 'state' && m.you === 1);
  await a.waitFor((m) => m.type === 'joined' && m.seat === 1);

  b.close();
  const left = await a.waitFor((m) => m.type === 'left' && m.seat === 1);
  assert.equal(left.name, 'Ellie');
  assert.equal(left.connectedCount, 1);
  const afterLeave = await a.waitFor((m) => m.type === 'state' && m.players.some((p) => p.seat === 1 && p.connected === false));
  assert.equal(afterLeave.players.find((p) => p.seat === 0).connected, true);

  const b2 = connectClient(s.base, { room: code, pid: 'p-ellie', name: 'Ellie' });
  const stateB2 = await b2.waitFor((m) => m.type === 'state');
  assert.equal(stateB2.you, 1, 'same pid gets the same seat back');
  assert.equal(stateB2.players.find((p) => p.seat === 1).name, 'Ellie');
  const rejoined = await a.waitFor((m) => m.type === 'state' && m.players.some((p) => p.seat === 1 && p.connected === true));
  assert.equal(rejoined.players.length, 2);

  a.close(); b2.close();
  await s.close();
});
