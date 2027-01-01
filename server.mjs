/* Blinker Checkpoint local server. Accounts, sessions, friends and account saves,
   plus in-memory Frog & Palette co-op rooms. Data stays in a local JSON file inside blinker-pages. */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('./hub/hub-core.js');
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_PORT = 8793;
const DEFAULT_HOST = '127.0.0.1';
const DATA_NAME = '.blinkerbook-data.json';
const COOKIE = 'blinkerbook_session';
const SESSION_DAYS = 30;
const MAX_BODY = 512 * 1024;
const HANDLE_RE = /^[a-z][a-z0-9_]{1,19}$/;
const FROG_W = 320, FROG_H = 204, FROG_SHORE = 54, FROG_GOAL = 16, FROG_CATCH = 18, FROG_SPEED = 90, FROG_LIGHTS = 4, FROG_REFILL = 800, FROG_MAX_ROOMS = 64;
const VERSUS_MAX_ROOMS = 64;
const VERSUS_GAMES = {
  egg: { maxScore: 1000000000, maxMs: 49000 },
  beat: { maxScore: 1600, maxMs: 22000 },
  wisp: { maxScore: 500, maxMs: 34000 }
};
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8'
};

function lanOrigins(port) {
  const home = [], tail = [];
  const ifaces = os.networkInterfaces();
  for (const [name, entries] of Object.entries(ifaces)) {
    for (const a of entries || []) {
      if (a.family !== 'IPv4' || a.internal) continue;
      const isHome = /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address);
      const isTail = /^tailscale/i.test(name);
      if (!isHome && !isTail) continue;
      const item = { label: isTail && !isHome ? 'Tailscale' : 'Home', url: 'http://' + a.address + ':' + port };
      (isTail && !isHome ? tail : home).push(item);
    }
  }
  return [...home, ...tail];
}

function makeWs(socket, head) {
  let dead = false, notified = false, closed = false;
  let buffer = head && head.length ? Buffer.from(head) : Buffer.alloc(0);
  let onText = null, onClose = null;
  function writeFrame(opcode, payload) {
    if (dead || !socket.writable) return;
    payload = payload || Buffer.alloc(0);
    let header;
    if (payload.length < 126) header = Buffer.from([0x80 | opcode, payload.length]);
    else if (payload.length < 65536) { header = Buffer.alloc(4); header[0] = 0x80 | opcode; header[1] = 126; header.writeUInt16BE(payload.length, 2); }
    else { header = Buffer.alloc(10); header[0] = 0x80 | opcode; header[1] = 127; header.writeBigUInt64BE(BigInt(payload.length), 2); }
    try { socket.write(Buffer.concat([header, payload])); } catch (e) {}
  }
  function fireClose() {
    if (notified) return;
    notified = true;
    if (onClose) { try { onClose(); } catch (e) {} }
  }
  const conn = {
    sendObj(obj) { writeFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8')); },
    close(code, reason) {
      if (dead) return;
      const r = Buffer.from(String(reason || '').slice(0, 120), 'utf8');
      const p = Buffer.alloc(2 + r.length);
      p.writeUInt16BE(code || 1000, 0); r.copy(p, 2);
      writeFrame(0x8, p);
      dead = true;
      try { socket.end(); } catch (e) {}
      setTimeout(() => { try { socket.destroy(); } catch (e) {} }, 200).unref?.();
    },
    destroy() {
      dead = true;
      try { socket.destroy(); } catch (e) {}
    },
    bind(textFn, closeFn) {
      onText = textFn; onClose = closeFn;
      if (closed) fireClose();
    }
  };
  socket.on('data', chunk => {
    if (dead) return;
    buffer = Buffer.concat([buffer, chunk]);
    while (!dead) {
      if (buffer.length < 2) break;
      const b0 = buffer[0], b1 = buffer[1];
      const fin = (b0 & 0x80) !== 0, opcode = b0 & 0x0f, masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f, off = 2;
      if (len === 126) { if (buffer.length < 4) break; len = buffer.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buffer.length < 10) break; len = Number(buffer.readBigUInt64BE(2)); off = 10; }
      if (len > 4096 || !masked) { dead = true; try { socket.destroy(); } catch (e) {} break; }
      if (buffer.length < off + 4) break;
      const mask = buffer.subarray(off, off + 4); off += 4;
      if (buffer.length < off + len) break;
      const payload = Buffer.from(buffer.subarray(off, off + len));
      buffer = buffer.subarray(off + len);
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      if (!fin) { conn.close(1003, 'Fragments are not supported.'); break; }
      if (opcode === 0x8) { conn.close(1000); break; }
      if (opcode === 0x9) { writeFrame(0xA, payload); continue; }
      if (opcode === 0xA) continue;
      if (opcode === 0x1 && onText) { try { onText(payload.toString('utf8')); } catch (e) {} }
    }
  });
  const finish = () => { closed = true; dead = true; fireClose(); };
  socket.on('close', finish);
  socket.on('end', finish);
  socket.on('error', () => { try { socket.destroy(); } catch (e) {} finish(); });
  return conn;
}

function emptyData() {
  return { v: 1, users: {}, sessions: {}, friends: {}, requests: [], saves: {}, activity: {} };
}
function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

function loadData(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); }
  catch (e) { return emptyData(); }
  try {
    const d = JSON.parse(raw);
    if (!isObj(d)) throw new Error('not an object');
    const out = emptyData();
    if (isObj(d.users)) out.users = d.users;
    if (isObj(d.sessions)) out.sessions = d.sessions;
    if (isObj(d.friends)) out.friends = d.friends;
    if (Array.isArray(d.requests)) out.requests = d.requests.filter(r => isObj(r) && r.from && r.to);
    if (isObj(d.saves)) out.saves = d.saves;
    if (isObj(d.activity)) out.activity = d.activity;
    return out;
  } catch (e) {
    const bak = file + '.corrupt-' + Date.now();
    try { fs.copyFileSync(file, bak); } catch (e2) {}
    return emptyData();
  }
}

function saveData(file, data) {
  const tmp = file + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

function normalizeHandle(value) {
  return String(value == null ? '' : value).trim().replace(/^@+/, '').toLowerCase();
}
function checkHandle(handle) {
  if (!HANDLE_RE.test(handle)) return 'Use 2 to 20 lowercase letters, numbers or underscores. Start with a letter.';
  return '';
}
function cleanDisplay(value) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 24);
}
function hashPassword(password, saltHex) {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64);
  return { salt: salt.toString('hex'), hash: hash.toString('hex') };
}
function verifyPassword(password, user) {
  try {
    const got = crypto.scryptSync(String(password), Buffer.from(user.salt, 'hex'), 64);
    const want = Buffer.from(user.hash, 'hex');
    return got.length === want.length && crypto.timingSafeEqual(got, want);
  } catch (e) { return false; }
}
function newToken() { return crypto.randomBytes(32).toString('base64url'); }
function tokenHash(token) { return crypto.createHash('sha256').update(String(token)).digest('hex'); }
function newActivityId() { return crypto.randomBytes(8).toString('hex'); }

function publicUser(user) {
  return { handle: user.handle, name: user.name, createdAt: user.createdAt, avatar: user.avatar || '' };
}
function friendsOf(data, handle) {
  return Array.isArray(data.friends[handle]) ? data.friends[handle].slice() : [];
}
function friendList(data, handle) {
  return friendsOf(data, handle).map(h => data.users[h]).filter(Boolean)
    .map(u => ({ handle: u.handle, name: u.name }));
}
function requestList(data, handle, dir) {
  return data.requests.filter(r => r[dir === 'in' ? 'to' : 'from'] === handle)
    .map(r => {
      const other = data.users[r[dir === 'in' ? 'from' : 'to']];
      return other ? { handle: other.handle, name: other.name, at: r.at } : null;
    }).filter(Boolean);
}
function areFriends(data, a, b) { return friendsOf(data, a).indexOf(b) >= 0; }
function friendshipStatus(data, viewer, target) {
  if (viewer === target) return 'self';
  if (areFriends(data, viewer, target)) return 'friends';
  if (data.requests.some(r => r.from === viewer && r.to === target)) return 'outgoing';
  if (data.requests.some(r => r.from === target && r.to === viewer)) return 'incoming';
  return 'none';
}

function publicProfile(data, target, viewer) {
  const u = data.users[target];
  if (!u) return null;
  const st = data.saves[target] ? C.mergeState(data.saves[target]) : C.defaultState();
  return {
    handle: u.handle,
    name: u.name,
    avatar: u.avatar || '',
    createdAt: u.createdAt,
    tokens: st.tokens,
    owned: st.owned.slice(),
    equipped: { theme: st.equipped.theme, look: st.equipped.look, pin: st.equipped.pin },
    pets: { owned: Object.assign({}, st.pets.owned), equipped: Object.assign({}, st.pets.equipped) },
    best: Object.assign({}, st.best),
    stats: { runs: st.stats.runs, wins: st.stats.wins, losses: st.stats.losses, draws: st.stats.draws, duels: st.stats.duels, dareRuns: st.stats.dareRuns },
    badges: st.badges.slice(),
    friendCount: friendsOf(data, target).length,
    friendship: friendshipStatus(data, viewer, target)
  };
}

function eventForPet(petId) {
  const pet = C.PET_BY_ID[petId];
  if (!pet) return null;
  const rar = C.PET_RARITY_BY_ID[pet.rarity];
  return { type: 'pet', text: 'pulled a new pet: ' + pet.name + ' (' + (rar ? rar.name.toLowerCase() : pet.rarity) + ').' };
}
function eventForBest(gameId, value, prevValue) {
  const g = C.GAME_BY_ID[gameId];
  if (!g) return null;
  const better = g.mode === 'time' ? (!prevValue || value < prevValue) : value > prevValue;
  if (!better) return null;
  const val = C.formatResultValue(g.mode, value, g.mode === 'score');
  return { type: 'best', text: (prevValue ? 'set a new best in ' : 'posted a first best in ') + g.name + ': ' + val + '.' };
}

function deriveActivity(data, handle, prev, next, at) {
  const list = Array.isArray(data.activity[handle]) ? data.activity[handle] : [];
  function push(ev) {
    if (!ev) return;
    list.unshift({ id: newActivityId(), type: ev.type, text: ev.text, at });
  }
  const prevPets = prev.pets && isObj(prev.pets.owned) ? prev.pets.owned : {};
  const nextPets = next.pets && isObj(next.pets.owned) ? next.pets.owned : {};
  Object.keys(nextPets).forEach(id => { if (!prevPets[id]) push(eventForPet(id)); });
  Object.keys(next.best).forEach(id => { if (next.best[id] !== prev.best[id]) push(eventForBest(id, next.best[id], prev.best[id])); });
  const dWins = next.stats.wins - prev.stats.wins;
  const dLoss = next.stats.losses - prev.stats.losses;
  const dDraw = next.stats.draws - prev.stats.draws;
  const dDuels = next.stats.duels - prev.stats.duels;
  if (dDuels > 0 || dWins > 0 || dLoss > 0 || dDraw > 0) {
    let title = '';
    const outIds = Object.keys(next.outgoing || {});
    for (const id of outIds) {
      const o = next.outgoing[id], p = (prev.outgoing || {})[id];
      if (o && o.status === 'done' && o.result && (!p || p.status !== 'done' || !p.result)) {
        const t = o.title || '';
        if (t) { title = t; break; }
      }
    }
    if (!title) {
      for (const id of Object.keys(next.incoming || {})) {
        if (!(prev.incoming || {})[id]) {
          const rec = next.incoming[id];
          const dec = rec && rec.token ? C.decodeToken(rec.token) : null;
          if (dec && dec.ok) { title = C.titleFor(dec.token.kind, dec.token.key); break; }
        }
      }
    }
    const verb = dWins > 0 ? 'won' : dDraw > 0 ? 'drew' : 'lost';
    push({ type: 'challenge', text: verb + ' a challenge' + (title ? ': ' + title : '') + '.' });
  }
  data.activity[handle] = list.slice(0, 40);
}

function feedFor(data, handle) {
  const out = [];
  friendsOf(data, handle).forEach(h => {
    const u = data.users[h];
    if (!u) return;
    const list = Array.isArray(data.activity[h]) ? data.activity[h] : [];
    list.forEach(ev => {
      out.push({ id: ev.id, type: ev.type, at: ev.at, handle: h, name: u.name, avatar: u.avatar || '', text: ev.text });
    });
  });
  out.sort((a, b) => (b.at || 0) - (a.at || 0));
  return out.slice(0, 24);
}

function socialPayload(data, handle) {
  return { friends: friendList(data, handle), incoming: requestList(data, handle, 'in'), outgoing: requestList(data, handle, 'out'), feed: feedFor(data, handle) };
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i < 0) return;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}
function sessionFrom(req, data) {
  const token = parseCookies(req)[COOKIE];
  if (!token) return null;
  const key = tokenHash(token);
  const s = data.sessions[key];
  if (!s) return null;
  if (s.expiresAt <= Date.now()) { delete data.sessions[key]; return null; }
  return { key, handle: s.handle, user: data.users[s.handle] || null };
}
function sessionCookie(token, maxAgeSec) {
  return COOKIE + '=' + encodeURIComponent(token) + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + maxAgeSec;
}

function send(res, status, obj, headers) {
  const body = JSON.stringify(obj);
  res.writeHead(status, Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Length': Buffer.byteLength(body)
  }, headers || {}));
  res.end(body);
}
function fail(res, status, error) { send(res, status, { error }); }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Body too large.'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) { resolve({}); return; }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!isObj(parsed)) throw new Error('Body must be an object.');
        resolve(parsed);
      } catch (e) { reject(Object.assign(new Error('Body must be JSON.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, root) {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname); }
  catch (e) { res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Bad path'); return; }
  const parts = pathname.split('/').filter(Boolean);
  if (parts.some(p => p.startsWith('.'))) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  let file = path.resolve(root, parts.join(path.sep));
  const rootResolved = path.resolve(root);
  if (file !== rootResolved && !file.startsWith(rootResolved + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Forbidden'); return;
  }
  let stat;
  try { stat = fs.statSync(file); }
  catch (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  if (stat.isDirectory()) {
    file = path.join(file, 'index.html');
    try { stat = fs.statSync(file); }
    catch (e) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found'); return; }
  }
  const ext = path.extname(file).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const isHubHtml = file === path.join(rootResolved, 'hub', 'index.html');
  if (isHubHtml) {
    // Mark pages served by the local server so the static hub can stay silent when no server exists.
    const hostHeader = String(req.headers.host || '');
    const pm = hostHeader.match(/:(\d+)$/);
    const port = pm ? pm[1] : String(DEFAULT_PORT);
    const cfg = { server: true, base: '/api', lan: lanOrigins(port) };
    const html = fs.readFileSync(file, 'utf8').replace('</head>', '<script>window.__BLINKER_BOOK__=' + JSON.stringify(cfg) + ';</script>\n</head>');
    const buf = Buffer.from(html, 'utf8');
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': buf.length,
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff'
    });
    if (req.method === 'HEAD') { res.end(); return; }
    res.end(buf);
    return;
  }
  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  const stream = fs.createReadStream(file);
  stream.on('error', () => { try { res.destroy(); } catch (e) {} });
  stream.pipe(res);
}

export function createBlinkerServer(opts = {}) {
  const root = path.resolve(opts.root || __dirname);
  const dataFile = path.resolve(opts.dataFile || path.join(root, DATA_NAME));
  let data = loadData(dataFile);

  function persist() {
    try { fs.mkdirSync(path.dirname(dataFile), { recursive: true }); saveData(dataFile, data); }
    catch (e) { console.error('Could not write data file:', e.message); }
  }
  function issueSession(handle) {
    const token = newToken();
    const now = Date.now();
    const expiresAt = now + SESSION_DAYS * 24 * 60 * 60 * 1000;
    data.sessions[tokenHash(token)] = { handle, createdAt: now, expiresAt };
    Object.keys(data.sessions).forEach(k => { if (data.sessions[k].expiresAt <= now) delete data.sessions[k]; });
    return token;
  }

  /* ---------- Frog & Palette co-op rooms (memory only) ---------- */
  const rooms = new Map();
  const frogGraceMs = Number.isFinite(Number(opts.frogGraceMs)) ? Math.max(0, Number(opts.frogGraceMs)) : 30000;
  let flySeq = 1;
  function normRoom(v) {
    const c = String(v == null ? '' : v).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return c.length === 4 ? c : '';
  }
  function newRoomCode(map) {
    const used = map || rooms;
    for (let i = 0; i < 40; i++) {
      let c = '';
      for (let j = 0; j < 4; j++) c += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
      if (!used.has(c)) return c;
    }
    return '';
  }
  function roomName(v) { return cleanDisplay(v) || 'Player'; }
  function spawnFly(room) {
    const st = room.state;
    let spot = { x: 60, y: 100 }, score = -1;
    for (let j = 0; j < 30; j++) {
      const a = { x: 22 + Math.random() * (FROG_W - 44), y: FROG_SHORE + 8 + Math.random() * (FROG_H - FROG_SHORE - 28) };
      let s = Math.min(Math.hypot(a.x - 160, a.y - 169), ...room.players.filter(Boolean).map(p => Math.hypot(a.x - p.x, a.y - p.y)), ...st.flies.map(f => Math.hypot(a.x - f.x, a.y - f.y)));
      if (!isFinite(s)) s = 100;
      if (s > score) { spot = a; score = s; }
    }
    st.flies.push({ id: flySeq++, ax: spot.x, ay: spot.y, x: spot.x, y: spot.y, c: crypto.randomInt(6), phase: Math.random() * Math.PI * 2 });
  }
  function makeRoom(code, hostName, hostHandle) {
    const now = Date.now();
    const room = {
      code, hostName, hostHandle, createdAt: now, everConnected: false, emptySince: now,
      players: [null, null],
      state: { started: false, startAt: 0, finished: false, finishMs: 0, drops: 0, flies: [], nextSpawn: now + FROG_REFILL }
    };
    for (let i = 0; i < FROG_LIGHTS; i++) spawnFly(room);
    return room;
  }
  function connectedCount(room) { return room.players.filter(p => p && p.connected).length; }
  function roomPlayersView(room) {
    return room.players.filter(Boolean).map(p => ({ seat: p.seat, name: p.name, handle: p.handle, x: Math.round(p.x), y: Math.round(p.y), connected: !!p.connected }));
  }
  function roomFliesView(room) {
    return room.state.flies.map(f => ({ id: f.id, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10, c: f.c }));
  }
  function roomStateMsg(room, seat) {
    return {
      type: 'state', you: seat === undefined ? null : seat, code: room.code, players: roomPlayersView(room),
      flies: roomFliesView(room), drops: room.state.drops, started: room.state.started,
      finished: room.state.finished, timeMs: room.state.finishMs, total: FROG_GOAL
    };
  }
  function sendRoom(room, p, obj) { if (p && p.connected && p.conn) p.conn.sendObj(obj); }
  function broadcastRoom(room, obj) { for (const p of room.players) if (p && p.connected && p.conn) p.conn.sendObj(obj); }
  function broadcastState(room) {
    if (!connectedCount(room)) return;
    for (const p of room.players) if (p && p.connected && p.conn) p.conn.sendObj(roomStateMsg(room, p.seat));
  }
  function roomSummary(room) {
    const n = connectedCount(room);
    return { code: room.code, hostName: room.hostName, hostHandle: room.hostHandle, players: n, full: n >= 2 };
  }
  function joinFrogRoom(conn, params) {
    const code = normRoom(params.get('room'));
    const room = code ? rooms.get(code) : null;
    if (!room) { conn.close(4004, 'That room code was not found.'); return; }
    const pid = (String(params.get('pid') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)) || ('p' + crypto.randomBytes(6).toString('hex'));
    const name = roomName(params.get('name'));
    let handle = normalizeHandle(params.get('handle'));
    if (checkHandle(handle)) handle = '';
    const now = Date.now();
    let p = room.players.find(q => q && q.pid === pid);
    if (!p) {
      let seat = room.players.findIndex(q => !q);
      if (seat < 0) seat = room.players.findIndex(q => q && !q.connected);
      if (seat < 0) { conn.close(4002, 'That room is full. Two frogs are already here.'); return; }
      p = { seat, pid, name, handle, x: seat ? 250 : 70, y: 112, tx: seat ? 250 : 70, ty: 112, conn, connected: true, rate: 0 };
      room.players[seat] = p;
    } else {
      if (p.connected && p.conn && p.conn !== conn) { try { p.conn.close(4004, 'Another tab joined.'); } catch (e) {} }
      p.name = name; p.handle = handle; p.conn = conn; p.connected = true; p.rate = 0;
    }
    room.everConnected = true;
    room.emptySince = null;
    sendRoom(room, p, roomStateMsg(room, p.seat));
    broadcastRoom(room, { type: 'joined', seat: p.seat, name: p.name, handle: p.handle, connectedCount: connectedCount(room), at: now });
    broadcastState(room);
    let closed = false;
    const onText = (text) => {
      if (room.players[p.seat] !== p || p.conn !== conn) return;
      if (++p.rate > 60) { conn.close(4008, 'Slow down.'); return; }
      let m; try { m = JSON.parse(text); } catch (e) { return; }
      if (!isObj(m)) return;
      const st = room.state;
      if (m.type === 'move') {
        const x = Number(m.x), y = Number(m.y);
        if (!isFinite(x) || !isFinite(y)) return;
        p.tx = Math.max(12, Math.min(FROG_W - 12, x));
        p.ty = Math.max(FROG_SHORE + 4, Math.min(FROG_H - 12, y));
        if (!st.started && !st.finished) {
          st.started = true; st.startAt = Date.now();
          broadcastRoom(room, { type: 'started', players: connectedCount(room), started: true });
        }
      } else if (m.type === 'restart') {
        if (connectedCount(room) > 0) {
          const t = Date.now();
          st.started = false; st.startAt = 0; st.finished = false; st.finishMs = 0; st.drops = 0; st.flies = []; st.nextSpawn = t + FROG_REFILL;
          for (const q of room.players) if (q) { q.x = q.seat ? 250 : 70; q.y = 112; q.tx = q.x; q.ty = q.y; }
          for (let i = 0; i < FROG_LIGHTS; i++) spawnFly(room);
          broadcastRoom(room, { type: 'reset' });
          broadcastState(room);
        }
      } else if (m.type === 'ping') {
        sendRoom(room, p, roomStateMsg(room, p.seat));
      }
    };
    const onClose = () => {
      if (closed) return;
      closed = true;
      if (room.players[p.seat] !== p) return;
      p.connected = false; p.conn = null;
      broadcastRoom(room, { type: 'left', seat: p.seat, name: p.name, handle: p.handle, connectedCount: connectedCount(room) });
      broadcastState(room);
      if (connectedCount(room) === 0) room.emptySince = Date.now();
    };
    conn.bind(onText, onClose);
  }
  function handleUpgrade(req, socket, head) {
    let u;
    try { u = new URL(req.url, 'http://local'); } catch (e) { socket.destroy(); return; }
    const origin = req.headers.origin;
    if (origin && origin !== 'http://' + req.headers.host) { socket.destroy(); return; }
    const key = req.headers['sec-websocket-key'];
    if ((u.pathname !== '/ws/frog' && u.pathname !== '/ws/versus') || !key || String(req.headers.upgrade || '').toLowerCase() !== 'websocket') { socket.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
    socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    const conn = makeWs(socket, head);
    if (u.pathname === '/ws/versus') joinVersusRoom(conn, u.searchParams);
    else joinFrogRoom(conn, u.searchParams);
  }
  function stepRooms(now) {
    for (const [code, room] of rooms) {
      const live = connectedCount(room);
      if (!live) {
        const limit = room.everConnected ? frogGraceMs : 120000;
        if (room.emptySince && now - room.emptySince > limit) { rooms.delete(code); continue; }
        continue;
      }
      const st = room.state;
      for (const p of room.players) {
        if (!p || !p.connected) continue;
        const dx = p.tx - p.x, dy = p.ty - p.y, d = Math.hypot(dx, dy);
        if (d > 0.01) { const step = Math.min(d, FROG_SPEED * 0.05); p.x += dx / d * step; p.y += dy / d * step; }
      }
      if (!st.finished) {
        const t = now / 1000;
        for (const f of st.flies) { f.x = f.ax + Math.sin(t * 0.86 + f.phase) * 9; f.y = f.ay + Math.cos(t * 1.13 + f.phase) * 6; }
        if (st.flies.length < FROG_LIGHTS && now >= st.nextSpawn) { spawnFly(room); st.nextSpawn = now + FROG_REFILL; }
        if (st.started) {
          outer: for (const p of room.players) {
            if (!p || !p.connected) continue;
            for (let i = st.flies.length - 1; i >= 0; i--) {
              const f = st.flies[i];
              if (Math.hypot(f.x - p.x, f.y - p.y) <= FROG_CATCH) {
                st.flies.splice(i, 1);
                st.drops += 1;
                broadcastRoom(room, { type: 'drop', id: st.drops, seat: p.seat, name: p.name, x: Math.round(f.x * 10) / 10, y: Math.round(f.y * 10) / 10, c: f.c, drops: st.drops, total: FROG_GOAL });
                if (st.drops >= FROG_GOAL) {
                  st.finished = true;
                  st.finishMs = st.started ? Math.max(0, Math.round(now - st.startAt)) : 0;
                  broadcastRoom(room, { type: 'finish', timeMs: st.finishMs, drops: st.drops, total: FROG_GOAL, painting: 'Catnap', players: connectedCount(room) });
                  break outer;
                }
              }
            }
          }
        }
      }
      broadcastState(room);
    }
  }
  /* ---------- Live versus rooms for arcade games (memory only) ---------- */
  const versusRooms = new Map();
  const versusCountdownMs = Number.isFinite(Number(opts.versusCountdownMs)) ? Math.min(10000, Math.max(20, Number(opts.versusCountdownMs))) : 3000;
  const versusGraceMs = Number.isFinite(Number(opts.versusGraceMs)) ? Math.max(0, Number(opts.versusGraceMs)) : frogGraceMs;
  function versusScoreMax(game) { const g = VERSUS_GAMES[game] || VERSUS_GAMES.egg; return g.maxScore; }
  function versusClampScore(room, v) {
    let n = Number(v);
    if (!isFinite(n)) n = 0;
    return Math.max(0, Math.min(versusScoreMax(room.game), Math.floor(n)));
  }
  function makeVersusRoom(code, game, songId, hostName, hostHandle) {
    const now = Date.now();
    const lim = VERSUS_GAMES[game] || VERSUS_GAMES.egg;
    return {
      code, game, songId: songId || '', hostName, hostHandle, createdAt: now, everConnected: false, emptySince: now,
      players: [null, null], phase: 'waiting', seed: crypto.randomInt(1, 0x7fffffff), startsAt: 0, playedAt: 0,
      round: 1, result: null, countdownMs: versusCountdownMs, maxMs: lim.maxMs
    };
  }
  function versusExtraView(m) {
    if (!isObj(m)) return null;
    const out = {};
    ['accuracy', 'combo', 'perfect', 'great', 'good', 'miss', 'opened', 'golden', 'eggs', 'total'].forEach(k => {
      const v = Number(m[k]);
      if (isFinite(v)) out[k] = Math.max(0, Math.min(1000000000, Math.round(v * 100) / 100));
    });
    if (typeof m.songId === 'string') out.songId = m.songId.slice(0, 24);
    return Object.keys(out).length ? out : null;
  }
  function versusPlayerView(p) {
    return { seat: p.seat, name: p.name, handle: p.handle, score: p.score, progress: p.progress, connected: !!p.connected, finished: !!p.finished, extra: p.extra || null };
  }
  function versusStateMsg(room, seat) {
    return {
      type: 'state', you: seat === undefined ? null : seat, code: room.code, game: room.game, songId: room.songId,
      seed: room.seed, phase: room.phase, round: room.round, result: room.result, startsAt: room.startsAt,
      countdownMs: room.phase === 'countdown' ? Math.max(0, room.startsAt - Date.now()) : 0,
      players: room.players.filter(Boolean).map(versusPlayerView), serverNow: Date.now()
    };
  }
  function sendVersus(room, p, obj) { if (p && p.connected && p.conn) p.conn.sendObj(obj); }
  function broadcastVersus(room, obj) { for (const p of room.players) if (p && p.connected && p.conn) p.conn.sendObj(obj); }
  function broadcastVersusState(room) {
    if (!connectedCount(room)) return;
    for (const p of room.players) if (p && p.connected && p.conn) p.conn.sendObj(versusStateMsg(room, p.seat));
  }
  function versusSummary(room) {
    const n = connectedCount(room);
    return { code: room.code, game: room.game, songId: room.songId, hostName: room.hostName, hostHandle: room.hostHandle, players: n, full: n >= 2, phase: room.phase };
  }
  function beginVersusCountdown(room, now, isRematch) {
    if (isRematch) room.round += 1;
    room.phase = 'countdown';
    room.startsAt = now + room.countdownMs;
    room.playedAt = 0;
    room.seed = crypto.randomInt(1, 0x7fffffff);
    room.result = null;
    for (const q of room.players) if (q) { q.score = 0; q.progress = 0; q.extra = null; q.finished = false; }
    broadcastVersus(room, { type: 'countdown', startsAt: room.startsAt, countdownMs: room.countdownMs, seed: room.seed, game: room.game, songId: room.songId, round: room.round, serverNow: now });
    broadcastVersusState(room);
  }
  function settleVersus(room, now) {
    if (room.phase === 'finished') return;
    const a = room.players[0] ? room.players[0].score : 0;
    const b = room.players[1] ? room.players[1].score : 0;
    const winner = a === b ? 'tie' : (a > b ? 0 : 1);
    const players = [0, 1].map(i => {
      const p = room.players[i];
      return p ? { seat: i, name: p.name, handle: p.handle, score: p.score, extra: p.extra || null }
        : { seat: i, name: 'Player ' + (i + 1), handle: '', score: i === 0 ? a : b, extra: null };
    });
    room.phase = 'finished';
    room.result = { winner, scores: [a, b], players, game: room.game, songId: room.songId, round: room.round, at: now };
    broadcastVersus(room, Object.assign({ type: 'result' }, room.result));
    broadcastVersusState(room);
  }
  function joinVersusRoom(conn, params) {
    const code = normRoom(params.get('room'));
    const room = code ? versusRooms.get(code) : null;
    if (!room) { conn.close(4004, 'That room code was not found.'); return; }
    const pid = (String(params.get('pid') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40)) || ('p' + crypto.randomBytes(6).toString('hex'));
    const name = roomName(params.get('name'));
    let handle = normalizeHandle(params.get('handle'));
    if (checkHandle(handle)) handle = '';
    const now = Date.now();
    let p = room.players.find(q => q && q.pid === pid);
    if (!p) {
      let seat = room.players.findIndex(q => !q);
      if (seat < 0) seat = room.players.findIndex(q => q && !q.connected);
      if (seat < 0) { conn.close(4002, 'That room is full. Two players are already here.'); return; }
      p = { seat, pid, name, handle, score: 0, progress: 0, extra: null, finished: false, conn, connected: true, rate: 0 };
      room.players[seat] = p;
    } else {
      if (p.connected && p.conn && p.conn !== conn) { try { p.conn.close(4004, 'Another tab joined.'); } catch (e) {} }
      p.name = name; p.handle = handle; p.conn = conn; p.connected = true; p.rate = 0;
    }
    room.everConnected = true;
    room.emptySince = null;
    sendVersus(room, p, versusStateMsg(room, p.seat));
    broadcastVersusState(room);
    if (connectedCount(room) >= 2 && room.phase === 'waiting') beginVersusCountdown(room, now, false);
    let closed = false;
    const onText = (text) => {
      if (room.players[p.seat] !== p || p.conn !== conn) return;
      if (++p.rate > 120) { conn.close(4008, 'Slow down.'); return; }
      let m; try { m = JSON.parse(text); } catch (e) { return; }
      if (!isObj(m)) return;
      if (m.type === 'progress') {
        if (room.phase !== 'playing' || p.finished) return;
        const sc = versusClampScore(room, m.score);
        p.score = sc;
        p.progress = Math.max(0, Math.min(1000000000, Math.floor(Number(m.progress) || 0)));
        broadcastVersus(room, {
          type: 'progress', seat: p.seat, score: sc, progress: p.progress,
          eggs: Math.max(0, Math.min(1000000000, Math.floor(Number(m.eggs) || 0))), extra: versusExtraView(m.extra)
        });
      } else if (m.type === 'finish') {
        if (room.phase !== 'playing' || p.finished) return;
        p.score = versusClampScore(room, m.score);
        p.extra = versusExtraView(m.extra);
        p.finished = true;
        broadcastVersus(room, { type: 'finished', seat: p.seat, name: p.name, score: p.score });
        if (room.players.filter(q => q && q.finished).length >= 2) settleVersus(room, Date.now());
      } else if (m.type === 'rematch') {
        if (room.phase === 'finished' && connectedCount(room) >= 2) beginVersusCountdown(room, Date.now(), true);
      }
    };
    const onClose = () => {
      if (closed) return;
      closed = true;
      if (room.players[p.seat] !== p) return;
      p.connected = false; p.conn = null;
      broadcastVersus(room, { type: 'left', seat: p.seat, name: p.name, handle: p.handle, connectedCount: connectedCount(room) });
      broadcastVersusState(room);
      if (connectedCount(room) === 0) room.emptySince = Date.now();
    };
    conn.bind(onText, onClose);
  }
  function stepVersusRooms(now) {
    for (const [code, room] of versusRooms) {
      const live = connectedCount(room);
      if (!live) {
        const limit = room.everConnected ? versusGraceMs : 120000;
        if (room.emptySince && now - room.emptySince > limit) { versusRooms.delete(code); continue; }
        continue;
      }
      if (room.phase === 'countdown' && now >= room.startsAt) {
        room.phase = 'playing';
        room.playedAt = now;
        broadcastVersus(room, { type: 'start', startsAt: now, seed: room.seed, game: room.game, songId: room.songId, round: room.round, serverNow: now });
        broadcastVersusState(room);
      } else if (room.phase === 'playing' && room.playedAt && now - room.playedAt >= room.maxMs) {
        settleVersus(room, now);
      }
    }
  }
  const roomTick = setInterval(() => { const now = Date.now(); stepRooms(now); stepVersusRooms(now); }, 50);
  if (roomTick.unref) roomTick.unref();
  const rateTick = setInterval(() => {
    for (const r of rooms.values()) for (const p of r.players) if (p) p.rate = 0;
    for (const r of versusRooms.values()) for (const p of r.players) if (p) p.rate = 0;
  }, 1000);
  if (rateTick.unref) rateTick.unref();

  async function handleApi(req, res, url) {
    const method = req.method || 'GET';
    const pathname = url.pathname;
    if (method === 'GET' && pathname === '/api/status') {
      send(res, 200, { ok: true, server: 'blinkerbook', version: 1 });
      return;
    }
    if (method === 'GET' && pathname === '/api/session') {
      const s = sessionFrom(req, data);
      if (!s || !s.user) { send(res, 200, { user: null }); return; }
      const st = data.saves[s.user.handle] ? C.mergeState(data.saves[s.user.handle]) : C.defaultState();
      const social = socialPayload(data, s.user.handle);
      send(res, 200, { user: publicUser(s.user), state: st, hasSave: !!data.saves[s.user.handle], friends: social.friends, incoming: social.incoming, outgoing: social.outgoing, feed: social.feed });
      return;
    }
    if (method === 'POST' && pathname === '/api/signup') {
      const body = await readBody(req);
      const handle = normalizeHandle(body.handle);
      const bad = checkHandle(handle);
      if (bad) { fail(res, 400, bad); return; }
      if (data.users[handle]) { fail(res, 409, 'That handle is already taken.'); return; }
      const name = cleanDisplay(body.name);
      if (name.length < 1) { fail(res, 400, 'Add a display name.'); return; }
      const password = String(body.password == null ? '' : body.password);
      if (password.length < 6) { fail(res, 400, 'Use a password of at least 6 characters.'); return; }
      if (password.length > 200) { fail(res, 400, 'That password is too long.'); return; }
      const pw = hashPassword(password);
      const user = { handle, name, salt: pw.salt, hash: pw.hash, createdAt: Date.now() };
      data.users[handle] = user;
      data.friends[handle] = [];
      data.activity[handle] = [{ id: newActivityId(), type: 'join', text: 'joined Blinker Checkpoint.', at: user.createdAt }];
      const token = issueSession(handle);
      persist();
      const st = C.defaultState();
      const social = socialPayload(data, handle);
      send(res, 201, { user: publicUser(user), state: st, hasSave: false, friends: social.friends, incoming: social.incoming, outgoing: social.outgoing, feed: social.feed }, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 24 * 60 * 60) });
      return;
    }
    if (method === 'POST' && pathname === '/api/login') {
      const body = await readBody(req);
      const handle = normalizeHandle(body.handle);
      if (!handle) { fail(res, 400, 'Enter your handle.'); return; }
      const user = data.users[handle];
      const password = String(body.password == null ? '' : body.password);
      if (!user || !verifyPassword(password, user)) { fail(res, 401, 'That handle and password do not match.'); return; }
      const token = issueSession(handle);
      persist();
      const st = data.saves[handle] ? C.mergeState(data.saves[handle]) : C.defaultState();
      const social = socialPayload(data, handle);
      send(res, 200, { user: publicUser(user), state: st, hasSave: !!data.saves[handle], friends: social.friends, incoming: social.incoming, outgoing: social.outgoing, feed: social.feed }, { 'Set-Cookie': sessionCookie(token, SESSION_DAYS * 24 * 60 * 60) });
      return;
    }
    if (method === 'POST' && pathname === '/api/logout') {
      const sess = sessionFrom(req, data);
      if (sess) { delete data.sessions[sess.key]; persist(); }
      send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie('', 0) });
      return;
    }

    if (method === 'POST' && pathname === '/api/frog/rooms') {
      const body = await readBody(req);
      const s = sessionFrom(req, data);
      const hostHandle = s && s.user ? s.user.handle : '';
      const hostName = s && s.user ? s.user.name : roomName(body.name);
      if (rooms.size >= FROG_MAX_ROOMS) { fail(res, 503, 'Too many rooms are open. Try again soon.'); return; }
      const code = newRoomCode(rooms);
      if (!code) { fail(res, 503, 'Could not make a room code. Try again.'); return; }
      const room = makeRoom(code, hostName, hostHandle);
      rooms.set(code, room);
      send(res, 201, { ok: true, room: roomSummary(room) });
      return;
    }
    if (method === 'GET' && pathname === '/api/frog/rooms') {
      const list = [];
      for (const room of rooms.values()) {
        if (room.hostHandle && connectedCount(room) > 0) list.push(roomSummary(room));
      }
      send(res, 200, { rooms: list });
      return;
    }
    if (method === 'GET' && pathname.startsWith('/api/frog/rooms/')) {
      const code = normRoom(pathname.slice('/api/frog/rooms/'.length));
      const room = code ? rooms.get(code) : null;
      if (!room) { fail(res, 404, 'That room code was not found.'); return; }
      send(res, 200, { room: roomSummary(room) });
      return;
    }
    if (method === 'POST' && pathname === '/api/versus/rooms') {
      const body = await readBody(req);
      const s = sessionFrom(req, data);
      const hostHandle = s && s.user ? s.user.handle : '';
      const hostName = s && s.user ? s.user.name : roomName(body.name);
      const game = String(body.game || '').trim().toLowerCase();
      if (!VERSUS_GAMES[game]) { fail(res, 400, 'Pick a valid arcade game for versus.'); return; }
      if (versusRooms.size >= VERSUS_MAX_ROOMS) { fail(res, 503, 'Too many rooms are open. Try again soon.'); return; }
      const code = newRoomCode(versusRooms);
      if (!code) { fail(res, 503, 'Could not make a room code. Try again.'); return; }
      let songId = '';
      if (game === 'beat') {
        const wanted = String(body.songId || '').trim().toLowerCase();
        songId = C.BEAT_SONG_BY_ID[wanted] ? wanted : C.BEAT_SONGS[0].id;
      }
      const room = makeVersusRoom(code, game, songId, hostName, hostHandle);
      versusRooms.set(code, room);
      send(res, 201, { ok: true, room: versusSummary(room) });
      return;
    }
    if (method === 'GET' && pathname === '/api/versus/rooms') {
      const list = [];
      for (const room of versusRooms.values()) {
        if (room.hostHandle && connectedCount(room) > 0 && room.phase !== 'finished') list.push(versusSummary(room));
      }
      send(res, 200, { rooms: list });
      return;
    }
    if (method === 'GET' && pathname.startsWith('/api/versus/rooms/')) {
      const code = normRoom(pathname.slice('/api/versus/rooms/'.length));
      const room = code ? versusRooms.get(code) : null;
      if (!room) { fail(res, 404, 'That room code was not found.'); return; }
      send(res, 200, { room: versusSummary(room) });
      return;
    }
    const sess = sessionFrom(req, data);
    if (pathname === '/api/me' || pathname.startsWith('/api/friends/') || pathname === '/api/feed') {
      if (!sess || !sess.user) { fail(res, 401, 'Log in first.'); return; }
      const user = sess.user;
      if (method === 'GET' && pathname === '/api/me') {
        const st = data.saves[user.handle] ? C.mergeState(data.saves[user.handle]) : C.defaultState();
        const social = socialPayload(data, user.handle);
        send(res, 200, { user: publicUser(user), state: st, hasSave: !!data.saves[user.handle], friends: social.friends, incoming: social.incoming, outgoing: social.outgoing, feed: social.feed });
        return;
      }
      if (method === 'PATCH' && pathname === '/api/me') {
        const body = await readBody(req);
        if (body.name !== undefined) {
          const name = cleanDisplay(body.name);
          if (!name) { fail(res, 400, 'Add a display name.'); return; }
          user.name = name;
        }
        if (body.avatar !== undefined) {
          if (body.avatar === '' || body.avatar === null) {
            delete user.avatar;
          } else {
            const chk = C.checkAvatarDataUrl(body.avatar);
            if (!chk.ok) { fail(res, 400, chk.error); return; }
            user.avatar = body.avatar;
          }
        }
        let st;
        if (body.state !== undefined) {
          if (!isObj(body.state)) { fail(res, 400, 'State must be an object.'); return; }
          const prev = data.saves[user.handle] ? C.mergeState(data.saves[user.handle]) : C.defaultState();
          st = C.mergeState(body.state);
          data.saves[user.handle] = st;
          deriveActivity(data, user.handle, prev, st, Date.now());
        } else {
          st = data.saves[user.handle] ? C.mergeState(data.saves[user.handle]) : C.defaultState();
        }
        persist();
        const social = socialPayload(data, user.handle);
        send(res, 200, { user: publicUser(user), state: st, hasSave: !!data.saves[user.handle], friends: social.friends, incoming: social.incoming, outgoing: social.outgoing, feed: social.feed });
        return;
      }
      if (method === 'POST' && pathname === '/api/friends/request') {
        const body = await readBody(req);
        const target = normalizeHandle(body.handle);
        if (!target) { fail(res, 400, 'Enter a handle.'); return; }
        if (target === user.handle) { fail(res, 400, 'You cannot add yourself.'); return; }
        const other = data.users[target];
        if (!other) { fail(res, 404, 'No account with @' + target + '.'); return; }
        if (areFriends(data, user.handle, target)) { fail(res, 409, 'You are already friends with @' + target + '.'); return; }
        if (data.requests.some(r => r.from === user.handle && r.to === target)) { fail(res, 409, 'Friend request already sent to @' + target + '.'); return; }
        if (data.requests.some(r => r.from === target && r.to === user.handle)) { fail(res, 409, '@' + target + ' already sent you a request. Accept it instead.'); return; }
        data.requests.push({ from: user.handle, to: target, at: Date.now() });
        persist();
        send(res, 200, Object.assign({ ok: true }, socialPayload(data, user.handle)));
        return;
      }
      if (method === 'POST' && pathname === '/api/friends/accept') {
        const body = await readBody(req);
        const target = normalizeHandle(body.handle);
        const reqIndex = data.requests.findIndex(r => r.from === target && r.to === user.handle);
        if (reqIndex < 0) { fail(res, 404, 'No friend request from @' + target + '.'); return; }
        data.requests.splice(reqIndex, 1);
        if (!areFriends(data, user.handle, target)) {
          data.friends[user.handle] = friendsOf(data, user.handle).concat(target);
          data.friends[target] = friendsOf(data, target).concat(user.handle);
        }
        persist();
        send(res, 200, Object.assign({ ok: true }, socialPayload(data, user.handle)));
        return;
      }
      if (method === 'POST' && pathname === '/api/friends/decline') {
        const body = await readBody(req);
        const target = normalizeHandle(body.handle);
        const reqIndex = data.requests.findIndex(r => r.from === target && r.to === user.handle);
        if (reqIndex < 0) { fail(res, 404, 'No friend request from @' + target + '.'); return; }
        data.requests.splice(reqIndex, 1);
        persist();
        send(res, 200, Object.assign({ ok: true }, socialPayload(data, user.handle)));
        return;
      }
      if (method === 'GET' && pathname === '/api/feed') {
        send(res, 200, { feed: feedFor(data, user.handle) });
        return;
      }
      fail(res, 404, 'Unknown endpoint.');
      return;
    }

    if (method === 'GET' && pathname.startsWith('/api/users/')) {
      if (!sess || !sess.user) { fail(res, 401, 'Log in first.'); return; }
      const target = normalizeHandle(pathname.slice('/api/users/'.length));
      const profile = publicProfile(data, target, sess.handle);
      if (!profile) { fail(res, 404, 'No account with @' + target + '.'); return; }
      send(res, 200, { profile });
      return;
    }
    fail(res, 404, 'Unknown endpoint.');
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://local');
    if (url.pathname.startsWith('/api/')) {
      handleApi(req, res, url).catch(err => {
        const status = err && err.status ? err.status : 500;
        if (!res.headersSent) fail(res, status, status === 500 ? 'Server error.' : err.message);
      });
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
      return;
    }
    serveStatic(req, res, root);
  });
  server.on('upgrade', handleUpgrade);
  server.on('close', () => { clearInterval(roomTick); clearInterval(rateTick); });
  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const envPort = Number(process.env.PORT);
  const port = envPort > 0 ? envPort : DEFAULT_PORT;
  const dataFile = process.env.BLINKERBOOK_DATA || path.join(__dirname, DATA_NAME);
  const server = createBlinkerServer({ dataFile });
  server.listen(port, '0.0.0.0', () => {
    console.log('Blinker Checkpoint local server on http://' + DEFAULT_HOST + ':' + port + '/hub/');
    for (const l of lanOrigins(port)) console.log('Same network (' + l.label + '): ' + l.url + '/hub/');
    console.log('Account data file: ' + dataFile);
  });
}

export { DEFAULT_PORT, DATA_NAME, normalizeHandle, checkHandle, hashPassword, verifyPassword };
