'use client';
import { useEffect, useRef, useState } from 'react';
import * as Y from 'yjs';
import { constrainSize } from './geometry.mjs';
export type Shape = { id: string; type: string; x: number; y: number; w: number; h: number; color: string; text?: string; points?: number[][] };
export type Person = { clientId: string; name: string; color: string; x: number | null; y: number | null; ts: number };
const palette = ['#28785d', '#a34b39', '#6153a1', '#296fa3', '#a27522'];
const toBase64 = (bytes: Uint8Array) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const fromBase64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export function useBoard(id: string) {
  const [shapes, setShapes] = useState<Shape[]>([]), [title, setTitle] = useState('Untitled board');
  const [status, setStatus] = useState('Connecting'), [people, setPeople] = useState<Person[]>([]);
  const [pending, setPending] = useState(0), [ready, setReady] = useState(false), [history, setHistory] = useState({ undo: false, redo: false });
  const session = useRef<{ doc: Y.Doc; shapes: Y.Map<Shape>; meta: Y.Map<string>; undo: Y.UndoManager; presence: (x: number | null, y: number | null) => void } | null>(null);
  useEffect(() => {
    const doc = new Y.Doc(), items = doc.getMap<Shape>('shapes'), meta = doc.getMap<string>('meta');
    const undo = new Y.UndoManager([items], { captureTimeout: 300 });
    let stopped = false, ws: WebSocket | null = null, timer: ReturnType<typeof setTimeout>, clientId = '', seq = 0;
    const unacked = new Map<number, string>(), peers = new Map<string, Person>();
    const storedName = localStorage.getItem('commonroom:name') || `Guest ${Math.floor(Math.random() * 900 + 100)}`;
    const color = palette[Math.floor(Math.random() * palette.length)];
    const publish = () => { setShapes(Array.from(items.values(), s => s.type === 'note' || s.type === 'text' ? { ...s, ...constrainSize(s, s.w, s.h) } : s)); setTitle(meta.get('title') || 'Untitled board'); };
    const historyChanged = () => setHistory({ undo: undo.canUndo(), redo: undo.canRedo() });
    let cursor: [number | null, number | null] = [null, null];
    const presence = (x: number | null, y: number | null) => {
      cursor = [x, y];
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'presence', name: localStorage.getItem('commonroom:name') || storedName, color, x, y }));
    };
    session.current = { doc, shapes: items, meta, undo, presence };
    doc.on('update', (update: Uint8Array, origin: unknown) => {
      publish();
      if (origin === 'remote') return;
      const n = ++seq, data = toBase64(update); unacked.set(n, data); setPending(unacked.size);
      if (ws?.readyState === WebSocket.OPEN && clientId) ws.send(JSON.stringify({ type: 'update', data, seq: n }));
    });
    undo.on('stack-item-added', historyChanged); undo.on('stack-item-popped', historyChanged); undo.on('stack-cleared', historyChanged);
    function connect() {
      clientId = ''; setStatus('Connecting');
      ws = new WebSocket(`${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/collaboration?board=${id}`);
      ws.onmessage = event => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'sync' || message.type === 'update') {
            Y.applyUpdate(doc, fromBase64(message.data), 'remote');
            if (message.type === 'sync') {
              clientId = message.clientId; setStatus('Live'); setReady(true);
              for (const [n, data] of unacked) ws?.send(JSON.stringify({ type: 'update', seq: n, data }));
              presence(null, null);
            }
          } else if (message.type === 'ack') { unacked.delete(message.seq); setPending(unacked.size); }
          else if (message.type === 'presence' && message.clientId !== clientId) { peers.set(message.clientId, message); setPeople([...peers.values()]); }
          else if (message.type === 'leave') { peers.delete(message.clientId); setPeople([...peers.values()]); }
        } catch { setStatus('Sync error'); }
      };
      ws.onclose = () => { if (!stopped) { setStatus('Reconnecting'); timer = setTimeout(connect, 1500); } };
      ws.onerror = () => ws?.close();
    }
    connect();
    const interval = setInterval(() => {
      presence(...cursor);
      for (const [key, person] of peers) if (Date.now() - person.ts > 15000) peers.delete(key);
      setPeople([...peers.values()]);
    }, 5000);
    return () => { stopped = true; clearTimeout(timer); clearInterval(interval); ws?.close(); undo.destroy(); doc.destroy(); session.current = null; };
  }, [id]);
  const put = (shape: Shape) => session.current?.shapes.set(shape.id, shape);
  const remove = (key: string) => session.current?.shapes.delete(key);
  const rename = (value: string) => session.current?.meta.set('title', value.slice(0, 80));
  const eraseStrokes = (edits: { original: Shape; fragments: Shape[] }[]) => {
    const s = session.current; if (!s) return;
    s.undo.stopCapturing();
    s.doc.transact(() => {
      for (const { original, fragments } of edits) {
        const latest = s.shapes.get(original.id);
        // Do not restore a remotely deleted stroke or overwrite a peer's move/resize.
        if (!latest || JSON.stringify(latest) !== JSON.stringify(original)) continue;
        s.shapes.delete(original.id);
        for (const fragment of fragments) s.shapes.set(fragment.id, fragment);
      }
    });
    s.undo.stopCapturing();
  };
  return { shapes, title, status, people, ready, pending, history, put, remove, rename, eraseStrokes,
    beginGesture: () => session.current?.undo.stopCapturing(),
    undo: () => session.current?.undo.undo(), redo: () => session.current?.undo.redo(),
    presence: (x: number | null, y: number | null) => session.current?.presence(x, y) };
}
