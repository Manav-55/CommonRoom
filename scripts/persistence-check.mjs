import { WebSocket } from 'ws';
import * as Y from 'yjs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const id = randomBytes(16).toString('hex'), doc = new Y.Doc();
const connect = () => new Promise((resolve, reject) => {
  const ws = new WebSocket(`ws://localhost:3000/collaboration?board=${id}`, { origin: 'http://localhost:3000' });
  const timeout = setTimeout(() => { ws.terminate(); reject(new Error('Sync timed out')); }, 15000);
  ws.on('error', reject);
  ws.on('message', raw => { const m = JSON.parse(raw); if (m.type === 'sync') { clearTimeout(timeout); resolve({ ws, data: m.data }); } });
});
const { ws } = await connect();
doc.getMap('shapes').set('persisted', { id: 'persisted', type: 'rectangle', x: 5, y: 5, w: 40, h: 40, color: '#28785d' });
await new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Ack timed out')), 10000);
  ws.on('message', raw => { if (JSON.parse(raw).type === 'ack') { clearTimeout(timeout); resolve(); } });
  ws.send(JSON.stringify({ type: 'update', data: Buffer.from(Y.encodeStateAsUpdate(doc)).toString('base64'), seq: 1 }));
});
ws.close();
// Allow the configured once-per-second fsync, then restart both services without deleting the volume.
await new Promise(r => setTimeout(r, 1200));
execFileSync('docker', ['compose', 'restart', 'redis', 'app'], { stdio: 'inherit', timeout: 60000 });
let healthy = false;
for (let i = 0; i < 30; i++) { try { const res = await fetch('http://localhost:3000/api/health'); if (res.ok) { healthy = true; break; } } catch {} await new Promise(r => setTimeout(r, 1000)); }
assert.equal(healthy, true, 'Server recovered after restart');
const reopened = await connect(), replay = new Y.Doc();
Y.applyUpdate(replay, Buffer.from(reopened.data, 'base64'));
assert.equal(replay.getMap('shapes').get('persisted').color, '#28785d');
reopened.ws.close();
console.log('PASS: acknowledged board data survived a Redis + app container restart.');
