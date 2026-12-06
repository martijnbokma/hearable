'use strict';

const { WebSocket, WebSocketServer } = require('ws');

const { parseRequestUrl } = require('./http-utils');
const {
  ROOM_ID_RE,
  rooms,
  leaveRoom,
  parseWsMessage,
  recordHistoryIfFinal,
  broadcast,
  broadcastHostState,
  authorizeRoomSocket,
} = require('./rooms');

const STT_WS_URL = (process.env.STT_WS_URL || '').trim();
const MAX_PAYLOAD_BYTES = 16 * 1024;
const HEARTBEAT_MS = 30000;
const ROOM_IDLE_TTL_MS = 60 * 60 * 1000;

/** @typedef {import('ws').WebSocket & { roomId?: string, role?: string, isAlive?: boolean }} RoomSocket */

function attachSttProxy(ws, url) {
  const lang = url.searchParams.get('lang') === 'en' ? 'en' : 'nl';
  const noisy = url.searchParams.get('noisy') === '1';
  const enhance = url.searchParams.get('enhance') === '1';
  const speakerName = (url.searchParams.get('name') || 'Speaker').slice(0, 64);
  const names = (url.searchParams.get('names') || '').slice(0, 200);
  const sep = STT_WS_URL.includes('?') ? '&' : '?';
  const targetUrl = `${STT_WS_URL}${sep}lang=${lang}&noisy=${noisy ? '1' : '0'}` +
    `&enhance=${enhance ? '1' : '0'}` +
    (names ? `&names=${encodeURIComponent(names)}` : '');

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

function handleRoomConnection(/** @type {RoomSocket} */ ws, _req, room) {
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
}

function attachRelay(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD_BYTES });
  const sttWss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });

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

  wss.on('connection', handleRoomConnection);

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
}

module.exports = { attachRelay };
