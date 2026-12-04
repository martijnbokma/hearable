'use strict';

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocket, WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORT = process.env.PORT || 8080;
const STT_WS_URL = (process.env.STT_WS_URL || '').trim();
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
  iconSvg: readPublic('icon.svg'),
  manifestJson: readPublic('manifest.webmanifest'),
  swJs: readPublic('sw.js'),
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

function formatShortTime(date) {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function parseWsMessage(raw) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function recordHistoryIfFinal(room, msg) {
  if (!room || !msg || msg.type !== 'result' || !msg.isFinal) return;
  if (typeof msg.tekst !== 'string' || !msg.tekst.trim()) return;
  room.history.push({
    naam: typeof msg.naam === 'string' ? msg.naam : 'Speaker',
    tekst: msg.tekst,
    time: formatShortTime(new Date()),
  });
  if (room.history.length > MAX_HISTORY_ITEMS) {
    room.history.shift();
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
  '/icon.svg': { key: 'iconSvg', file: 'icon.svg', type: 'image/svg+xml; charset=utf-8' },
  '/manifest.webmanifest': { key: 'manifestJson', file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8' },
  '/sw.js': { key: 'swJs', file: 'sw.js', type: 'application/javascript; charset=utf-8' },
};

const INDEX_TOKEN_RE = /__(ROOM_ID|HOST_KEY|PIN|QR_SVG|SENDER_URL)__/g;

function renderIndex(values) {
  const replacements = {
    __ROOM_ID__: values.roomId || '',
    __HOST_KEY__: values.hostKey || '',
    __PIN__: values.pin || '',
    __QR_SVG__: values.qrSvg || '',
    __SENDER_URL__: values.senderUrl || '',
  };
  const html = getPublic('indexTemplate', 'index.html');
  return html.replace(INDEX_TOKEN_RE, (token) => replacements[token]);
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

  if (url.pathname === '/api/capabilities') {
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    }).end(JSON.stringify({ serverStt: !!STT_WS_URL }));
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

  const mediaMatch = url.pathname.match(/^\/media\/([a-z0-9._-]+)$/i);
  if (mediaMatch) {
    const fileName = mediaMatch[1];
    const ext = path.extname(fileName).toLowerCase();
    const mimeTypes = {
      '.svg': 'image/svg+xml; charset=utf-8',
      '.webp': 'image/webp',
      '.avif': 'image/avif',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.mp4': 'video/mp4',
    };
    const contentType = mimeTypes[ext];
    if (contentType) {
      const mediaPath = path.join(PUBLIC_DIR, 'media', fileName);
      if (fs.existsSync(mediaPath)) {
        res.writeHead(200, {
          'Content-Type': contentType,
          'Cache-Control': IS_DEV ? 'no-store' : 'public, max-age=86400',
        }).end(fs.readFileSync(mediaPath));
        return;
      }
    }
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
const sttWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

function authorizeRoomSocket(ws, roomId, role, key, pin) {
  const room = rooms.get(roomId);
  if (!room) {
    ws.close(4004, 'ended');
    return null;
  }
  if (role === 'host') {
    if (key !== room.hostKey) {
      ws.close(4001, 'unauthorized');
      return null;
    }
  } else {
    if (room.locked) {
      ws.close(4003, 'locked');
      return null;
    }
    if (pin !== room.pin) {
      ws.close(4001, 'invalid_pin');
      return null;
    }
  }
  return room;
}

function attachSttProxy(ws, url) {
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'nl';
  const noisy = url.searchParams.get('noisy') === '1';
  const speakerName = (url.searchParams.get('name') || 'Speaker').slice(0, 64);
  const sep = STT_WS_URL.includes('?') ? '&' : '?';
  const targetUrl = `${STT_WS_URL}${sep}lang=${lang}&noisy=${noisy ? '1' : '0'}`;

  const upstream = new WebSocket(targetUrl);
  /** @type {Array<{ data: any, isBinary: boolean }>} */
  const pendingFrames = [];

  upstream.on('open', () => {
    while (pendingFrames.length > 0) {
      const item = pendingFrames.shift();
      if (item && upstream.readyState === WebSocket.OPEN) {
        upstream.send(item.data, { binary: item.isBinary });
      }
    }
  });

  upstream.on('message', (data) => {
    const activeRoom = rooms.get(ws.roomId);
    if (!activeRoom) return;
    activeRoom.lastActiveAt = Date.now();
    const parsed = parseWsMessage(data.toString());
    if (!parsed) return;
    if (parsed.type === 'result' || parsed.type === 'speaking') {
      const outbound = { ...parsed, naam: speakerName };
      recordHistoryIfFinal(activeRoom, outbound);
      broadcast(ws.roomId, null, JSON.stringify(outbound));
    }
  });

  upstream.on('error', () => {
    if (ws.readyState === WebSocket.OPEN) ws.close(1011, 'stt_error');
  });

  upstream.on('close', () => {
    if (ws.readyState === WebSocket.OPEN) ws.close(1000, 'stt_closed');
  });

  ws.on('message', (data, isBinary) => {
    const activeRoom = rooms.get(ws.roomId);
    if (activeRoom) activeRoom.lastActiveAt = Date.now();
    if (upstream.readyState === WebSocket.OPEN) {
      upstream.send(data, { binary: isBinary });
    } else if (upstream.readyState === WebSocket.CONNECTING && pendingFrames.length < 32) {
      pendingFrames.push({ data, isBinary });
    }
  });

  ws.on('close', () => {
    leaveRoom(ws.roomId, ws);
    if (upstream.readyState === WebSocket.OPEN || upstream.readyState === WebSocket.CONNECTING) {
      upstream.close();
    }
  });
}

server.on('upgrade', (req, socket, head) => {
  const url = parseRequestUrl(req);
  const isRoomWs = url && url.pathname === '/ws';
  const isSttWs = url && url.pathname === '/ws-stt';
  if (!url || (!isRoomWs && !isSttWs)) {
    socket.destroy();
    return;
  }

  if (isSttWs && !STT_WS_URL) {
    socket.write('HTTP/1.1 503 Service Unavailable\r\n\r\n');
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

  const targetWss = isSttWs ? sttWss : wss;
  targetWss.handleUpgrade(req, socket, head, (/** @type {RoomSocket} */ ws) => {
    const room = authorizeRoomSocket(ws, roomId, role, key, pin);
    if (!room) return;

    ws.roomId = roomId;
    ws.role = role;
    room.lastActiveAt = Date.now();
    room.clients.add(ws);

    if (isSttWs) {
      attachSttProxy(ws, url);
      return;
    }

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
    const parsed = parseWsMessage(raw);
    if (!parsed) return;

    recordHistoryIfFinal(activeRoom, parsed);

    if (ws.role === 'host') {
      if (parsed.type === 'set_lock') {
        if (activeRoom) {
          activeRoom.locked = !!parsed.locked;
          broadcastHostState(activeRoom);
        }
        return;
      }
      if (parsed.type === 'end_room') {
        if (activeRoom) {
          for (const client of activeRoom.clients) {
            if (client !== ws) {
              client.close(4004, 'ended');
            }
          }
          activeRoom.history = [];
          rooms.delete(ws.roomId);
        }
        return;
      }
    }

    if (parsed.type === 'result' || parsed.type === 'speaking') {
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
