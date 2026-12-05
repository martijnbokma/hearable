'use strict';

const crypto = require('crypto');

const ROOM_ID_RE = /^[A-Za-z0-9_-]{6,64}$/;
const HOST_KEY_RE = /^[A-Za-z0-9_-]{12,64}$/;
const MAX_HISTORY_ITEMS = 200;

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
  /** @type {{ naam: string, tekst: string, time: string, confidence?: number }} */
  const item = {
    naam: typeof msg.naam === 'string' ? msg.naam : 'Speaker',
    tekst: msg.tekst,
    time: formatShortTime(new Date()),
  };
  if (typeof msg.confidence === 'number') item.confidence = msg.confidence;
  room.history.push(item);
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

module.exports = {
  ROOM_ID_RE,
  HOST_KEY_RE,
  MAX_HISTORY_ITEMS,
  rooms,
  generateRoomId,
  generateHostKey,
  generatePin,
  getOrCreateRoom,
  leaveRoom,
  formatShortTime,
  parseWsMessage,
  recordHistoryIfFinal,
  broadcast,
  broadcastHostState,
  authorizeRoomSocket,
};
