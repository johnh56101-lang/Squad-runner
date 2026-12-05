
'use strict';

const http = require('http');
const { randomUUID } = require('crypto');
const WebSocket = require('ws');

const PORT = Number(process.env.PORT || 8080);
const MAX_ROOM_LENGTH = 48;
const MAX_PLAYERS_PER_ROOM = 32;
const MAX_MESSAGE_BYTES = 16 * 1024;

const rooms = new Map();
const clientInfo = new WeakMap();

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'webxr-multiplayer-relay' }));
    return;
  }
  res.writeHead(404, { 'content-type': 'text/plain' });
  res.end('Not found');
});

const wss = new WebSocket.Server({ server, maxPayload: MAX_MESSAGE_BYTES });

function send(ws, data) {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data));
}

function leave(ws) {
  const info = clientInfo.get(ws);
  if (!info) return;
  clientInfo.delete(ws);
  const room = rooms.get(info.room);
  if (!room) return;
  room.delete(info.id);
  for (const peer of room.values()) {
    send(peer, { t: 'peer_leave', id: info.id });
  }
  if (room.size === 0) rooms.delete(info.room);
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      return;
    }
    if (!message || typeof message !== 'object') return;

    if (message.t === 'join') {
      if (clientInfo.has(ws)) return;
      const roomName = typeof message.room === 'string'
        ? message.room.trim()
        : 'default';

      if (!roomName || roomName.length > MAX_ROOM_LENGTH ||
          !/^[a-zA-Z0-9_-]+$/.test(roomName)) {
        send(ws, {
          t: 'error',
          message: 'Invalid room name. Use letters, numbers, _ or - (up to 48 characters).'
        });
        ws.close(1008, 'Invalid room name');
        return;
      }

      let room = rooms.get(roomName);
      if (!room) {
        room = new Map();
        rooms.set(roomName, room);
      }

      if (room.size >= MAX_PLAYERS_PER_ROOM) {
        send(ws, { t: 'error', message: 'This room is full.' });
        ws.close(1013, 'Room full');
        return;
      }

      const id = randomUUID();
      const existingPeers = [...room.keys()];
      room.set(id, ws);
      clientInfo.set(ws, { id, room: roomName });

      send(ws, { t: 'welcome', id, peers: existingPeers });

      for (const peer of room.values()) {
        if (peer !== ws) send(peer, { t: 'peer_join', id });
      }
      return;
    }

    const info = clientInfo.get(ws);
    if (!info) return;

    if (message.t === 'state' && message.s &&
        typeof message.s === 'object') {
      const room = rooms.get(info.room);
      if (!room) return;

      const packet = JSON.stringify({
        t: 'state',
        id: info.id,
        s: message.s
      });

      for (const peer of room.values()) {
        if (peer !== ws && peer.readyState === WebSocket.OPEN) {
          peer.send(packet);
        }
      }
    }
  });

  ws.on('close', () => leave(ws));
  ws.on('error', () => leave(ws));
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      leave(ws);
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`WebXR multiplayer relay listening on port ${PORT}`);
});

function shutdown() {
  clearInterval(heartbeat);
  for (const ws of wss.clients) {
    ws.close(1001, 'Server shutting down');
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
