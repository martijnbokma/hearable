'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORT = process.env.PORT || 8080;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const HOST_KEY_RE = /^[A-Za-z0-9_-]{12,64}$/;
const MAX_PAYLOAD_BYTES = 16 * 1024;
const MAX_HISTORY_ITEMS = 200;
const HEARTBEAT_MS = 30000;
const ROOM_IDLE_TTL_MS = 60 * 60 * 1000;

const IS_DEV = process.env.NODE_ENV === 'development';

function readPublic(filename) {
  return fs.readFileSync(path.join(PUBLIC_DIR, filename), 'utf8');
}

const cachedPublic = IS_DEV ? null : {
  homeHtml: readPublic('home.html'),
  joinHtml: readPublic('join.html'),
  indexTemplate: readPublic('index.html'),
  sharedJs: readPublic('shared.js'),
  stylesCss: readPublic('styles.css'),
  whisperWorkerJs: readPublic('whisper-worker.js'),
};

function getPublic(key, filename) {
  return IS_DEV ? readPublic(filename) : cachedPublic[key];
}

/** @typedef {import('ws').WebSocket & { roomId?: string, role?: string, isAlive?: boolean }} RoomSocket */

// roomId -> { hostKey, pin, locked, lastActiveAt, clients: Set<RoomSocket>, history: Array<{ naam, tekst, time }> }
const rooms = new Map();

function generateRoomId() {
  return crypto.randomBytes(8).toString('base64url');
}

function generateHostKey() {
  return crypto.randomBytes(12).toString('base64url');
}

function generatePin() {
  return String(crypto.randomInt(1000, 10000));
}

function getOrCreateRoom(roomId, hostKey) {
  let room = rooms.get(roomId);
  if (!room) {
    room = {
      hostKey: hostKey || generateHostKey(),
      pin: generatePin(),
      locked: false,
      lastActiveAt: Date.now(),
      clients: new Set(),
      history: [],
    };
    rooms.set(roomId, room);
  }
  return room;
}

function getRequestOrigin(req) {
  const rawProto = req.headers['x-forwarded-proto'];
  const protoCandidate = rawProto ? String(rawProto).split(',')[0].trim().toLowerCase() : 'http';
  const proto = protoCandidate === 'https' ? 'https' : 'http';
  const rawHost = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  const host = String(rawHost).split(',')[0].trim();
  return `${proto}://${host}`;
}

function parseRequestUrl(req) {
  try {
    return new URL(req.url, getRequestOrigin(req));
  } catch (err) {
    return null;
  }
}

function leaveRoom(roomId, ws) {
  const room = rooms.get(roomId);
  if (!room) return;
  room.clients.delete(ws);
  room.lastActiveAt = Date.now();
}

function recordHistoryIfFinal(roomId, raw) {
  const room = rooms.get(roomId);
  if (!room) return null;
  try {
    const msg = JSON.parse(raw);
    if (msg && msg.type === 'result' && msg.isFinal && typeof msg.tekst === 'string' && msg.tekst.trim()) {
      const time = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      room.history.push({
        naam: typeof msg.naam === 'string' ? msg.naam : 'Speaker',
        tekst: msg.tekst,
        time,
      });
      if (room.history.length > MAX_HISTORY_ITEMS) {
        room.history.shift();
      }
    }
    return msg;
  } catch (err) {
    return null;
  }
}

function broadcast(roomId, senderWs, data) {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const client of room.clients) {
    if (client !== senderWs && client.readyState === client.OPEN) {
      client.send(data);
    }
  }
}

function broadcastHostState(room) {
  const payload = JSON.stringify({ type: 'room_state', locked: room.locked });
  for (const client of room.clients) {
    if (client.role === 'host' && client.readyState === client.OPEN) {
      client.send(payload);
    }
  }
}

const STATIC_ROUTES = {
  '/': { key: 'homeHtml', file: 'home.html', type: 'text/html; charset=utf-8' },
  '/join': { key: 'joinHtml', file: 'join.html', type: 'text/html; charset=utf-8' },
  '/shared.js': { key: 'sharedJs', file: 'shared.js', type: 'application/javascript; charset=utf-8' },
  '/whisper-worker.js': { key: 'whisperWorkerJs', file: 'whisper-worker.js', type: 'application/javascript; charset=utf-8' },
};

function renderIndex(values) {
  const replacements = {
    __ROOM_ID__: values.roomId || '',
    __HOST_KEY__: values.hostKey || '',
    __PIN__: values.pin || '',
    __QR_SVG__: values.qrSvg || '',
    __SENDER_URL__: values.senderUrl || '',
  };
  let html = getPublic('indexTemplate', 'index.html');
  for (const [token, val] of Object.entries(replacements)) {
    html = html.split(token).join(val);
  }
  return html;
}

const server = http.createServer(async (req, res) => {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain' }).end('Method Not Allowed');
    return;
  }

  const url = parseRequestUrl(req);
  if (!url) {
    res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Bad Request');
    return;
  }

  const staticRoute = STATIC_ROUTES[url.pathname];
  if (staticRoute) {
    res.writeHead(200, { 'Content-Type': staticRoute.type }).end(getPublic(staticRoute.key, staticRoute.file));
    return;
  }

  if (url.pathname === '/new') {
    const roomId = generateRoomId();
    const hostKey = generateHostKey();
    getOrCreateRoom(roomId, hostKey);
    res.writeHead(302, { Location: `/r/${roomId}?key=${hostKey}` }).end();
    return;
  }

  if (url.pathname === '/styles.css') {
    res.writeHead(200, {
      'Content-Type': 'text/css; charset=utf-8',
      'Cache-Control': IS_DEV ? 'no-store' : 'public, max-age=3600',
    }).end(getPublic('stylesCss', 'styles.css'));
    return;
  }

  const roomMatch = url.pathname.match(/^\/r\/([^/]+)$/);
  if (roomMatch) {
    const roomId = roomMatch[1];
    const key = url.searchParams.get('key') || '';
    if (!ROOM_ID_RE.test(roomId)) {
      res.writeHead(400, { 'Content-Type': 'text/plain' }).end('Invalid room link.');
      return;
    }

    const existing = rooms.get(roomId);
    if (existing) {
      if (key !== existing.hostKey) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Access denied. Open a new conversation from /.');
        return;
      }
    } else {
      if (!HOST_KEY_RE.test(key)) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Access denied. Open a new conversation from /.');
        return;
      }
      getOrCreateRoom(roomId, key);
    }

    const room = rooms.get(roomId);
    const senderUrl = `${url.origin}/sender?room=${roomId}&pin=${room.pin}`;
    let qrSvg = '';
    try {
      qrSvg = await QRCode.toString(senderUrl, {
        type: 'svg',
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
    } catch (err) {
      qrSvg = '';
    }

    const html = renderIndex({
      roomId,
      hostKey: room.hostKey,
      pin: room.pin,
      qrSvg,
      senderUrl,
    });

    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
    return;
  }

  if (url.pathname === '/sender') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(renderIndex({}));
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
});

const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });

server.on('upgrade', (req, socket, head) => {
  const url = parseRequestUrl(req);
  if (!url || url.pathname !== '/ws') {
    socket.destroy();
    return;
  }

  const roomId = url.searchParams.get('room');
  if (!roomId || !ROOM_ID_RE.test(roomId)) {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return;
  }

  const role = url.searchParams.get('role') === 'host' ? 'host' : 'sender';
  const key = url.searchParams.get('key') || '';
  const pin = url.searchParams.get('pin') || '';

  wss.handleUpgrade(req, socket, head, (/** @type {RoomSocket} */ ws) => {
    const room = rooms.get(roomId);
    if (!room) {
      ws.close(4004, 'ended');
      return;
    }

    if (role === 'host') {
      if (key !== room.hostKey) {
        ws.close(4001, 'unauthorized');
        return;
      }
    } else {
      if (room.locked) {
        ws.close(4003, 'locked');
        return;
      }
      if (pin !== room.pin) {
        ws.close(4001, 'invalid_pin');
        return;
      }
    }

    ws.roomId = roomId;
    ws.role = role;
    room.lastActiveAt = Date.now();
    room.clients.add(ws);
    wss.emit('connection', ws, req, room);
  });
});

wss.on('connection', (/** @type {RoomSocket} */ ws, _req, room) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });

  if (ws.role === 'host' && room) {
    if (room.history.length > 0 && ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'history', items: room.history }));
    }
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify({ type: 'room_state', locked: room.locked }));
    }
  }

  ws.on('message', (data) => {
    const activeRoom = rooms.get(ws.roomId);
    if (activeRoom) activeRoom.lastActiveAt = Date.now();
    const raw = data.toString();
    const parsed = recordHistoryIfFinal(ws.roomId, raw);

    if (parsed && parsed.type === 'ping') {
      if (ws.readyState === ws.OPEN) {
        ws.send('{"type":"pong"}');
      }
      return;
    }

    if (ws.role === 'host' && parsed) {
      if (parsed.type === 'set_lock') {
        const room = rooms.get(ws.roomId);
        if (room) {
          room.locked = !!parsed.locked;
          broadcastHostState(room);
        }
        return;
      }
      if (parsed.type === 'end_room') {
        const room = rooms.get(ws.roomId);
        if (room) {
          for (const client of room.clients) {
            if (client !== ws) {
              client.close(4004, 'ended');
            }
          }
          room.history = [];
          rooms.delete(ws.roomId);
        }
        return;
      }
    }

    if (parsed && parsed.type === 'result') {
      broadcast(ws.roomId, ws, raw);
    }
  });

  ws.on('close', () => {
    leaveRoom(ws.roomId, ws);
  });
});

const heartbeatInterval = setInterval(() => {
  for (const client of wss.clients) {
    const ws = /** @type {RoomSocket} */ (client);
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
  const now = Date.now();
  for (const [id, room] of rooms.entries()) {
    if (room.clients.size === 0 && now - room.lastActiveAt > ROOM_IDLE_TTL_MS) {
      room.history = [];
      rooms.delete(id);
    }
  }
}, HEARTBEAT_MS);

wss.on('close', () => {
  clearInterval(heartbeatInterval);
});

server.listen(PORT, () => {
  console.log(`Hearable relay listening on http://localhost:${PORT}`);
});
