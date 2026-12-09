import { describe, expect, test, beforeAll, afterAll } from 'bun:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import WebSocket, { WebSocketServer } from 'ws';

let port = 0;
let baseUrl = '';
let wsBaseUrl = '';
let serverProc = null;

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const p = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(p)));
    });
  });
}

function connectWs(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    const messages = [];
    ws.on('message', (data) => {
      try {
        messages.push(JSON.parse(data.toString()));
      } catch {
        messages.push(data.toString());
      }
    });
    ws.once('open', () => resolve({ ws, messages, closed: false }));
    ws.once('close', (code) => resolve({ ws, messages, closed: true, code }));
  });
}

function waitForClose(url) {
  return new Promise((resolve) => {
    const ws = new WebSocket(url);
    ws.once('close', (code) => resolve(code));
  });
}

function waitFor(predicate, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (predicate()) return resolve();
      if (Date.now() - start > timeoutMs) return reject(new Error('Timed out waiting for condition'));
      setTimeout(tick, 15);
    };
    tick();
  });
}

beforeAll(async () => {
  port = await getFreePort();
  baseUrl = `http://127.0.0.1:${port}`;
  wsBaseUrl = `ws://127.0.0.1:${port}`;

  serverProc = spawn('bun', ['src/server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port), NODE_ENV: 'development' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server failed to start')), 5000);
    serverProc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes('listening')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProc.stderr.on('data', (chunk) => {
      const msg = chunk.toString();
      if (msg.trim()) console.error(msg);
    });
  });
});

afterAll(() => {
  if (serverProc) {
    serverProc.kill();
    serverProc = null;
  }
});

describe('Hearable HTTP & PWA routes', () => {
  test('serves landing page and PWA assets', async () => {
    for (const path of ['/', '/join', '/manifest.webmanifest', '/sw.js', '/icon.svg', '/whisper-worker.js', '/whisper-policy.js']) {
      const res = await fetch(`${baseUrl}${path}`);
      expect(res.status).toBe(200);
    }

    const caps = await (await fetch(`${baseUrl}/api/capabilities`)).json();
    expect(caps.serverStt).toBe(false);
  });

  test('serves the bilingual maker page and page script', async () => {
    const res = await fetch(`${baseUrl}/about`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');

    const html = await res.text();
    expect(html).toContain('Ik bouw Hearable omdat ik zelf slechthorend ben');
    expect(html).toContain('/media/martijn-bokma.webp');
    expect(html).not.toContain('__ASSET_V__');
    expect(html).not.toContain('__ABS_URL__');

    const jsRes = await fetch(`${baseUrl}/about.js`);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('content-type')).toContain('application/javascript');
    const js = await jsRes.text();
    expect(js).toContain('About the maker · Hearable');
    expect(js).toContain('I build Hearable because I am hard of hearing myself');

    const portraitRes = await fetch(`${baseUrl}/media/martijn-bokma.webp`);
    expect(portraitRes.status).toBe(200);
    expect(portraitRes.headers.get('content-type')).toContain('image/webp');

    const homeHtml = await (await fetch(`${baseUrl}/`)).text();
    expect(homeHtml).toContain('href="/about"');
    expect(homeHtml).toContain('data-i18n="footerAbout"');
  });

  test('/new redirects to room with valid host key and renders PIN', async () => {
    const res = await fetch(`${baseUrl}/new`, { redirect: 'manual' });
    expect(res.status).toBe(302);
    const location = res.headers.get('location') || '';
    expect(location).toMatch(/^\/r\/[A-Za-z0-9_-]+\?key=[A-Za-z0-9_-]+$/);

    const roomRes = await fetch(`${baseUrl}${location}`);
    expect(roomRes.status).toBe(200);
    const html = await roomRes.text();
    expect(html).toContain('PIN');

    const badKeyPath = location.replace(/\?key=.+$/, '?key=wrongkey12345678');
    const deniedRes = await fetch(`${baseUrl}${badKeyPath}`);
    expect(deniedRes.status).toBe(403);
  });
});

describe('Hearable WebSocket relay', () => {
  test('enforces PIN, broadcasts speaking/results, replays history, and handles lock/end', async () => {
    const newRes = await fetch(`${baseUrl}/new`, { redirect: 'manual' });
    const location = newRes.headers.get('location') || '';
    const url = new URL(`${baseUrl}${location}`);
    const roomId = url.pathname.split('/')[2];
    const hostKey = url.searchParams.get('key') || '';

    const roomHtml = await (await fetch(`${baseUrl}${location}`)).text();
    const pinMatch = roomHtml.match(/sender\?room=[^&]+&amp;pin=(\d{4})|sender\?room=[^&]+&pin=(\d{4})/);
    const pin = (pinMatch && (pinMatch[1] || pinMatch[2])) || '';
    expect(pin).toMatch(/^\d{4}$/);

    // 1. Host connects
    const hostConn = await connectWs(`${wsBaseUrl}/ws?room=${roomId}&role=host&key=${hostKey}`);
    expect(hostConn.closed).toBe(false);
    await waitFor(() => hostConn.messages.some((m) => m.type === 'room_state'));

    // 2. Wrong PIN is rejected with 4001
    const badCode = await waitForClose(`${wsBaseUrl}/ws?room=${roomId}&role=sender&pin=0000`);
    expect(badCode).toBe(4001);

    // 3. Valid PIN connects and relays speaking + interim + final
    const speakerConn = await connectWs(`${wsBaseUrl}/ws?room=${roomId}&role=sender&pin=${pin}`);
    expect(speakerConn.closed).toBe(false);

    speakerConn.ws.send(JSON.stringify({ type: 'speaking', naam: 'Sanne', speaking: true }));
    speakerConn.ws.send(JSON.stringify({ type: 'result', naam: 'Sanne', tekst: 'Hallo', isFinal: false }));
    speakerConn.ws.send(JSON.stringify({ type: 'result', naam: 'Sanne', tekst: 'Hallo iedereen.', isFinal: true }));

    await waitFor(() => hostConn.messages.filter((m) => m.type === 'result').length === 2);
    expect(hostConn.messages.some((m) => m.type === 'speaking' && m.naam === 'Sanne')).toBe(true);

    // 4. Host reconnects and receives only finalized history
    hostConn.ws.close();
    const hostReconnect = await connectWs(`${wsBaseUrl}/ws?room=${roomId}&role=host&key=${hostKey}`);
    await waitFor(() => hostReconnect.messages.some((m) => m.type === 'history'));
    const historyMsg = hostReconnect.messages.find((m) => m.type === 'history');
    expect(historyMsg.items.length).toBe(1);
    expect(historyMsg.items[0].tekst).toBe('Hallo iedereen.');

    // 5. Lock room blocks new speakers with 4003
    hostReconnect.ws.send(JSON.stringify({ type: 'set_lock', locked: true }));
    await waitFor(() => hostReconnect.messages.some((m) => m.type === 'room_state' && m.locked === true));

    const lockedCode = await waitForClose(`${wsBaseUrl}/ws?room=${roomId}&role=sender&pin=${pin}`);
    expect(lockedCode).toBe(4003);

    // 6. End room closes active speaker with 4004
    const speakerClosePromise = new Promise((resolve) => {
      speakerConn.ws.once('close', (code) => resolve(code));
    });
    hostReconnect.ws.send(JSON.stringify({ type: 'end_room' }));
    expect(await speakerClosePromise).toBe(4004);
    hostReconnect.ws.close();
  });

  test('/ws-stt proxies binary PCM frames to STT_WS_URL and broadcasts results', async () => {
    const sttPort = await getFreePort();
    const relayPort = await getFreePort();
    const receivedUrls = [];
    const receivedBinarySizes = [];

    const mockStt = new WebSocketServer({ host: '127.0.0.1', port: sttPort });
    mockStt.on('connection', (ws, req) => {
      receivedUrls.push(req.url || '');
      ws.on('message', (data, isBinary) => {
        if (isBinary) {
          receivedBinarySizes.push(Buffer.byteLength(data));
          ws.send(JSON.stringify({ type: 'speaking', speaking: true }));
          ws.send(JSON.stringify({ type: 'result', tekst: 'Test zin.', isFinal: true }));
        }
      });
    });

    const sttServerProc = spawn('bun', ['src/server.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PORT: String(relayPort),
        NODE_ENV: 'development',
        STT_WS_URL: `ws://127.0.0.1:${sttPort}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error('STT relay server failed to start')), 5000);
        sttServerProc.stdout.on('data', (chunk) => {
          if (chunk.toString().includes('listening')) {
            clearTimeout(timeout);
            resolve();
          }
        });
      });

      const relayBase = `http://127.0.0.1:${relayPort}`;
      const relayWsBase = `ws://127.0.0.1:${relayPort}`;
      const caps = await (await fetch(`${relayBase}/api/capabilities`)).json();
      expect(caps.serverStt).toBe(true);

      const newRes = await fetch(`${relayBase}/new`, { redirect: 'manual' });
      const loc = new URL(`${relayBase}${newRes.headers.get('location')}`);
      const roomId = loc.pathname.split('/')[2];
      const hostKey = loc.searchParams.get('key') || '';
      const roomHtml = await (await fetch(loc.toString())).text();
      const pinMatch = roomHtml.match(/sender\?room=[^&]+&(?:amp;)?pin=(\d{4})/);
      const pin = pinMatch ? pinMatch[1] : '';

      const hostConn = await connectWs(`${relayWsBase}/ws?room=${roomId}&role=host&key=${hostKey}`);
      const sttConn = await connectWs(
        `${relayWsBase}/ws-stt?room=${roomId}&role=sender&pin=${pin}&lang=nl&noisy=1&enhance=1&name=Sanne&names=Sanne%2C%20Martijn`
      );
      expect(sttConn.closed).toBe(false);

      sttConn.ws.send(Buffer.alloc(4096));
      await waitFor(() => hostConn.messages.some((m) => m.type === 'result' && m.tekst === 'Test zin.'));

      expect(receivedBinarySizes[0]).toBe(4096);
      expect(receivedUrls[0]).toContain('lang=nl');
      expect(receivedUrls[0]).toContain('noisy=1');
      expect(receivedUrls[0]).toContain('enhance=1');
      expect(decodeURIComponent(receivedUrls[0])).toContain('names=Sanne, Martijn');
      expect(hostConn.messages.some((m) => m.type === 'speaking' && m.naam === 'Sanne')).toBe(true);

      sttConn.ws.close();
      hostConn.ws.close();
    } finally {
      sttServerProc.kill();
      mockStt.close();
    }
  });
});
