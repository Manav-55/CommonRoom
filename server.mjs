import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import next from 'next';
import { createClient } from 'redis';
import { WebSocketServer, WebSocket } from 'ws';
import * as Y from 'yjs';
import { boardPattern, persistUpdate, decodeUpdate, validPresence } from './lib/protocol.mjs';

const dev = !process.argv.includes('--production');
const port = Number(process.env.PORT || 3000);
const app = next({ dev });
await app.prepare();
const redis = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379' });
const subscriber = redis.duplicate();
for (const client of [redis, subscriber]) client.on('error', e => console.error('Redis:', e.message));
await Promise.all([redis.connect(), subscriber.connect()]);
const rooms = new Map();
const send = (ws, message) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message)); };
const server = createServer(async (req, res) => {
  if (req.url === '/api/health') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    res.statusCode = redis.isReady && subscriber.isReady ? 200 : 503;
    res.end(JSON.stringify({ ok: res.statusCode === 200 })); return;
  }
  app.getRequestHandler()(req, res);
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 400000 });

function getRoom(id) {
  if (rooms.has(id)) return rooms.get(id);
  const promise = (async () => {
    const doc = new Y.Doc(), sockets = new Set();
    const channel = `commonroom:${id}:events`, key = `commonroom:${id}:updates`;
    await subscriber.subscribe(channel, raw => {
      try {
        const message = JSON.parse(raw);
        if (message.type === 'update') Y.applyUpdate(doc, Buffer.from(message.data, 'base64'));
        sockets.forEach(ws => send(ws, message));
      } catch (e) { console.error('Relay:', e.message); }
    });
    // Subscribe first; Yjs safely merges duplicate/concurrent updates during replay.
    const saved = await redis.lRange(key, 0, -1);
    for (const update of saved) Y.applyUpdate(doc, Buffer.from(update, 'base64'));
    return { doc, sockets, key, channel };
  })();
  rooms.set(id, promise);
  promise.catch(() => rooms.delete(id));
  return promise;
}
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', `http://${req.headers.host}`);
  if (url.pathname !== '/collaboration') {
    if (dev) app.getUpgradeHandler()(req, socket, head); else socket.destroy();
    return;
  }
  const allowed = process.env.ALLOWED_ORIGINS?.split(',');
  let originAllowed = false;
  try { originAllowed = allowed ? allowed.includes(req.headers.origin) : new URL(req.headers.origin).host === req.headers.host; } catch {}
  const id = url.searchParams.get('board');
  if (!id || !boardPattern.test(id) || !originAllowed) { socket.write('HTTP/1.1 403 Forbidden\r\n\r\n'); socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws, id));
});
wss.on('connection', async (ws, id) => {
  const clientId = randomUUID();
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', e => console.error('Socket:', e.message));
  try {
    const room = await getRoom(id);
    // Pub/Sub has no replay. Refresh from the durable log on every reconnect.
    const replay = await redis.lRange(room.key, 0, -1);
    for (const update of replay) Y.applyUpdate(room.doc, Buffer.from(update, 'base64'));
    if (ws.readyState !== WebSocket.OPEN) return;
    room.sockets.add(ws);
    send(ws, { type: 'sync', data: Buffer.from(Y.encodeStateAsUpdate(room.doc)).toString('base64'), clientId });
    let count = 0, windowStart = Date.now();
    ws.on('message', async raw => {
      try {
        if (Date.now() - windowStart > 1000) { count = 0; windowStart = Date.now(); }
        if (++count > 100) { ws.close(1008, 'Too many messages'); return; }
        const message = JSON.parse(raw.toString());
        if (message.type === 'update') {
          decodeUpdate(message.data);
          await redis.eval(persistUpdate, { keys: [room.key, room.channel], arguments: [message.data, JSON.stringify({ type: 'update', data: message.data })] });
          send(ws, { type: 'ack', seq: message.seq });
        } else if (message.type === 'presence' && validPresence(message)) {
          await redis.publish(room.channel, JSON.stringify({ ...message, clientId, ts: Date.now() }));
        }
      } catch (e) { send(ws, { type: 'error', message: 'Could not save. Reconnecting…' }); ws.close(1011, 'Save failed'); }
    });
    ws.on('close', () => {
      room.sockets.delete(ws);
      redis.publish(room.channel, JSON.stringify({ type: 'leave', clientId })).catch(() => {});
    });
  } catch { ws.close(1011, 'Board unavailable'); }
});
// On Redis reconnect, force clients to replay persisted state and resend unacknowledged edits.
subscriber.on('reconnecting', () => wss.clients.forEach(ws => ws.close(1012, 'Relay reconnecting')));
const heartbeat = setInterval(() => {
  wss.clients.forEach(ws => { if (!ws.isAlive) ws.terminate(); else { ws.isAlive = false; ws.ping(); } });
}, 30000);
server.listen(port, '0.0.0.0', () => console.log(`Commonroom: http://localhost:${port}`));
async function shutdown() { clearInterval(heartbeat); wss.clients.forEach(ws => ws.close(1001)); server.close(); await Promise.all([redis.quit(), subscriber.quit()]); process.exit(0); }
process.on('SIGTERM', shutdown); process.on('SIGINT', shutdown);
