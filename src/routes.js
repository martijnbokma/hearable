'use strict';

const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');

const { parseRequestUrl } = require('./http-utils');
const {
  IS_DEV,
  PUBLIC_DIR,
  STATIC_ROUTES,
  getPublic,
  injectAssetVersion,
  renderIndex,
} = require('./public-store');
const {
  ROOM_ID_RE,
  HOST_KEY_RE,
  rooms,
  generateRoomId,
  generateHostKey,
  getOrCreateRoom,
} = require('./rooms');

const STT_WS_URL = (process.env.STT_WS_URL || '').trim();

const MEDIA_MIME_TYPES = {
  '.svg': 'image/svg+xml; charset=utf-8',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
};

function createHttpHandler() {
  return async function handleRequest(req, res) {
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
      const body = getPublic(staticRoute.key, staticRoute.file);
      res.writeHead(200, { 'Content-Type': staticRoute.type })
        .end(staticRoute.templated ? injectAssetVersion(body, url.origin) : body);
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
      const contentType = MEDIA_MIME_TYPES[path.extname(mediaMatch[1]).toLowerCase()];
      if (contentType) {
        const mediaPath = path.join(PUBLIC_DIR, 'media', mediaMatch[1]);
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
  };
}

module.exports = { createHttpHandler };
