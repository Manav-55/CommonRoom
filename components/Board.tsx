'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, MousePointer2, Pencil, Eraser, Square, Circle, Triangle, Diamond, Hexagon, ArrowRight, Shapes, ChevronDown, StickyNote, Type, Hand, Undo2, Redo2, Minus, Plus, Share2, Download, Trash2, Layers, X, Copy, Check, Move, HelpCircle } from 'lucide-react';
import { Shape, useBoard } from '../lib/use-board';
import { bounds, constrainSize, fitText, resizeShape } from '../lib/geometry.mjs';
import { erasePolyline } from '../lib/erase.mjs';
const shapeTools = [{ id: 'rectangle', icon: Square, label: 'Rectangle', key: 'R' }, { id: 'ellipse', icon: Circle, label: 'Ellipse', key: 'O' }, { id: 'triangle', icon: Triangle, label: 'Triangle', key: 'G' }, { id: 'diamond', icon: Diamond, label: 'Diamond', key: 'D' }, { id: 'hexagon', icon: Hexagon, label: 'Hexagon', key: 'J' }, { id: 'arrow', icon: ArrowRight, label: 'Arrow', key: 'A' }];
const tools = [{ id: 'select', icon: MousePointer2, label: 'Select', key: 'V' }, { id: 'hand', icon: Hand, label: 'Pan', key: 'H' }, { id: 'pen', icon: Pencil, label: 'Draw', key: 'P' }, { id: 'eraser', icon: Eraser, label: 'Eraser', key: 'E' }, { id: 'shapes', icon: Shapes, label: 'Shapes', key: 'R' }, { id: 'note', icon: StickyNote, label: 'Sticky note', key: 'N' }, { id: 'text', icon: Type, label: 'Text', key: 'T' }];
const handles = [{ id: 'nw', x: 0, y: 0, label: 'top left' }, { id: 'n', x: .5, y: 0, label: 'top' }, { id: 'ne', x: 1, y: 0, label: 'top right' }, { id: 'e', x: 1, y: .5, label: 'right' }, { id: 'se', x: 1, y: 1, label: 'bottom right' }, { id: 's', x: .5, y: 1, label: 'bottom' }, { id: 'sw', x: 0, y: 1, label: 'bottom left' }, { id: 'w', x: 0, y: .5, label: 'left' }];
const colors = ['#284f42', '#476f9e', '#a35346', '#79649c', '#f4de8b', '#edb7b1', '#c6dbc2', '#c2d6e9'];
function ShapeView({ shape: s, editing = false }: { shape: Shape; editing?: boolean }) {
  if (s.type === 'pen') return s.points?.length === 1 ? <circle cx={s.points[0][0]} cy={s.points[0][1]} r="1.5" fill={s.color}/> : <path d={s.points?.map((p, i) => `${i ? 'L' : 'M'} ${p[0]} ${p[1]}`).join(' ')} fill="none" stroke={s.color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>;
  const text = s.type === 'text' || s.type === 'note' ? fitText(s) : null;
  const polygon = s.type === 'triangle' ? `${s.w / 2},0 ${s.w},${s.h} 0,${s.h}` : s.type === 'diamond' ? `${s.w / 2},0 ${s.w},${s.h / 2} ${s.w / 2},${s.h} 0,${s.h / 2}` : s.type === 'hexagon' ? `${s.w / 4},0 ${s.w * .75},0 ${s.w},${s.h / 2} ${s.w * .75},${s.h} ${s.w / 4},${s.h} 0,${s.h / 2}` : null;
  return <g transform={`translate(${s.x},${s.y})`}>
    {s.type === 'rectangle' && <rect width={s.w} height={s.h} rx="8" fill={s.color} fillOpacity=".12" stroke={s.color} strokeWidth="2"/>}
    {s.type === 'ellipse' && <ellipse cx={s.w / 2} cy={s.h / 2} rx={s.w / 2} ry={s.h / 2} fill={s.color} fillOpacity=".12" stroke={s.color} strokeWidth="2"/>}
    {polygon && <polygon points={polygon} fill={s.color} fillOpacity=".12" stroke={s.color} strokeWidth="2" strokeLinejoin="round"/>}
    {s.type === 'arrow' && <path d={`M0 ${s.h * .32} H${s.w * .6} V0 L${s.w} ${s.h / 2} L${s.w * .6} ${s.h} V${s.h * .68} H0 Z`} fill={s.color} fillOpacity=".12" stroke={s.color} strokeWidth="2" strokeLinejoin="round"/>}
    {s.type === 'note' && <><rect x="2" y="4" width={s.w} height={s.h} rx="2" fill="#000" opacity=".06"/><rect width={s.w} height={s.h} rx="2" fill={s.color}/><path d={`M0 ${s.h - 16} H${s.w}`} stroke="#000" opacity=".04"/></>}
    {text && <><rect width={s.w} height={s.h} fill="transparent"/><text visibility={editing ? 'hidden' : 'visible'} x={text.padding} y={text.padding + text.size} fill="#29342d" fontSize={text.size} fontFamily="Arial, sans-serif">{text.lines.map((line, i) => <tspan key={i} x={text.padding} y={text.padding + text.size + i * text.lineHeight}>{line}</tspan>)}</text></>}
  </g>;
}
export default function Board({ id }: { id: string }) {
  const board = useBoard(id);
  const [tool, setTool] = useState('select'), [color, setColor] = useState(colors[0]), [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Shape | null>(null), [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [shapeMenu, setShapeMenu] = useState(false);
  const [eraserSize, setEraserSize] = useState(24), [eraserPosition, setEraserPosition] = useState<number[] | null>(null);
  const [erasedPreview, setErasedPreview] = useState<Map<string, Shape[]>>(new Map());
  const eraseGesture = useRef<{ pointer: number; last: number[]; strokes: { original: Shape; fragments: Shape[]; changed: boolean }[] } | null>(null);
  function cancelErase() { eraseGesture.current = null; setErasedPreview(new Map()); }
  function eraseAt(p: number[]) {
    const active = eraseGesture.current; if (!active) return;
    let changed = false;
    for (const stroke of active.strokes) {
      const fragments: Shape[] = [];
      for (const fragment of stroke.fragments) {
        const paths = erasePolyline(fragment.points || [], active.last, p, eraserSize / 2 / view.zoom + 1.5);
        if (paths === null) { fragments.push(fragment); continue; }
        stroke.changed = true; changed = true;
        for (const [index, points] of paths.entries()) {
          const next = { ...fragment, id: index === 0 ? fragment.id : crypto.randomUUID(), points };
          fragments.push({ ...next, ...bounds(next) });
        }
      }
      stroke.fragments = fragments;
    }
    active.last = p;
    if (changed) setErasedPreview(new Map(active.strokes.filter(s => s.changed).map(s => [s.original.id, s.fragments])));
  }
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const editingId = editing?.id;
  const preview = useRef<Shape | null>(null);
  const setPreview = (shape: Shape | null) => { preview.current = shape; setDraft(shape); };
  const [share, setShare] = useState(false), [copied, setCopied] = useState(false), [help, setHelp] = useState(false), [notice, setNotice] = useState('');
  const svg = useRef<SVGSVGElement>(null), gesture = useRef<{ start: number[]; original?: Shape; resize?: string; pan?: { x: number; y: number }; pointer: number } | null>(null);
  const editOriginal = board.shapes.find(s => s.id === editing?.id);
  const editShape = editOriginal && editing ? { ...editOriginal, text: editing.text, ...constrainSize({ ...editOriginal, text: editing.text }, editOriginal.w, editOriginal.h) } : null;
  const lastPresence = useRef(0), current = editShape?.id === selected ? editShape : draft?.id === selected ? draft : board.shapes.find(s => s.id === selected);
  const selectionBounds = current ? bounds(current) : null;
  function saveShape(shape: Shape) { board.put({ ...shape, ...constrainSize(shape, shape.w, shape.h) }); }
  function startEditing(shape: Shape) {
    gesture.current = null; setPreview(null); setSelected(shape.id); setTool('select');
    setEditing({ id: shape.id, text: shape.text || '' });
  }
  function finishEditing(save: boolean) {
    if (save && editing && editOriginal && editing.text !== editOriginal.text) {
      board.beginGesture(); saveShape({ ...editOriginal, text: editing.text }); board.beginGesture();
    }
    setEditing(null);
  }
  function editText(e: React.MouseEvent<SVGSVGElement>) {
    if (!board.ready || (e.target as Element).closest('[data-resize]')) return;
    const hit = (e.target as Element).closest('[data-shape]')?.getAttribute('data-shape') || selected;
    const shape = board.shapes.find(s => s.id === hit);
    if (!shape || (shape.type !== 'text' && shape.type !== 'note')) return;
    startEditing(shape);
  }
  useEffect(() => { if (editingId) { editor.current?.focus(); editor.current?.select(); } }, [editingId]);
  const editingExists = !!editOriginal;
  useEffect(() => { if (editingId && !editingExists) setEditing(null); }, [editingId, editingExists]);
  useEffect(() => {
    if (!shapeMenu) return;
    const close = (e: PointerEvent) => { if (!(e.target as Element).closest('.shape-tool-group')) setShapeMenu(false); };
    document.addEventListener('pointerdown', close); return () => document.removeEventListener('pointerdown', close);
  }, [shapeMenu]);
  useEffect(() => {
    if (!share && !help) return;
    const previous = document.activeElement as HTMLElement;
    function trap(e: KeyboardEvent) {
      const dialog = document.querySelector('[role="dialog"]');
      if (e.key === 'Escape') { e.stopPropagation(); setShare(false); setHelp(false); return; }
      if (e.key !== 'Tab' || !dialog) return;
      const nodes = Array.from(dialog.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea,a[href]'));
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }
    window.addEventListener('keydown', trap, true);
    return () => { window.removeEventListener('keydown', trap, true); previous?.focus(); };
  }, [share, help]);
  useEffect(() => {
    if (!board.ready) return;
    try { const saved = JSON.parse(localStorage.getItem('commonroom:recent') || '[]'); localStorage.setItem('commonroom:recent', JSON.stringify([{ id, title: board.title }, ...saved.filter((b: { id: string }) => b.id !== id)].slice(0, 6))); } catch {}
  }, [id, board.title, board.ready]);
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if ((e.target as HTMLElement).closest('input,textarea,[contenteditable]')) return;
      if (eraseGesture.current && e.key !== 'Escape') return;
      if ((e.key === 'Enter' || e.key === 'F2') && current && (current.type === 'text' || current.type === 'note')) { e.preventDefault(); startEditing(current); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) board.redo(); else board.undo(); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); board.redo(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { if (selected) board.remove(selected); setSelected(null); }
      if (e.key === 'Escape') { cancelErase(); setSelected(null); setTool('select'); setPreview(null); setShapeMenu(false); gesture.current = null; }
      if (eraseGesture.current) return;
      if (!e.ctrlKey && !e.metaKey) { const t = [...shapeTools, ...tools].find(t => t.key.toLowerCase() === e.key.toLowerCase()); if (t) { setTool(t.id); setShapeMenu(false); } }
    }
    window.addEventListener('keydown', keys); return () => window.removeEventListener('keydown', keys);
  });
  function point(e: React.PointerEvent) { const rect = svg.current!.getBoundingClientRect(); return [(e.clientX - rect.left - view.x) / view.zoom, (e.clientY - rect.top - view.y) / view.zoom]; }
  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (!board.ready || e.button !== 0) return;
    if (eraseGesture.current) return;
    if (editing) { finishEditing(true); return; }
    board.beginGesture();
    const p = point(e); e.currentTarget.setPointerCapture(e.pointerId);
    setShapeMenu(false);
    if (tool === 'eraser') {
      setSelected(null); setEraserPosition(p);
      eraseGesture.current = { pointer: e.pointerId, last: p, strokes: board.shapes.filter(s => s.type === 'pen').map(s => ({ original: s, fragments: [s], changed: false })) };
      eraseAt(p); return;
    }
    const resize = (e.target as Element).closest('[data-resize]')?.getAttribute('data-resize');
    if (resize && current && tool === 'select') { gesture.current = { start: p, original: current, resize, pointer: e.pointerId }; return; }
    const hitId = (e.target as Element).closest('[data-shape]')?.getAttribute('data-shape');
    if (tool === 'hand') { gesture.current = { start: [e.clientX, e.clientY], pan: { x: view.x, y: view.y }, pointer: e.pointerId }; return; }
    if (tool === 'select') { setSelected(hitId || null); const original = board.shapes.find(s => s.id === hitId); gesture.current = { start: p, original, pointer: e.pointerId }; return; }
    const s: Shape = { id: crypto.randomUUID(), type: tool, x: p[0], y: p[1], w: 0, h: 0, color: tool === 'note' && colors.indexOf(color) < 4 ? '#f4de8b' : color };
    if (tool === 'note' || tool === 'text') { s.w = tool === 'note' ? 210 : 260; s.h = tool === 'note' ? 170 : 60; s.text = tool === 'note' ? 'A little idea…' : 'Your words here'; saveShape(s); setSelected(s.id); setTool('select'); return; }
    if (tool === 'pen') s.points = [p];
    gesture.current = { start: p, pointer: e.pointerId }; setPreview(s);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    const p = point(e);
    if (tool === 'eraser') setEraserPosition(p);
    if (Date.now() - lastPresence.current > 55) { board.presence(p[0], p[1]); lastPresence.current = Date.now(); }
    if (eraseGesture.current?.pointer === e.pointerId) { eraseAt(p); return; }
    const g = gesture.current; if (!g || g.pointer !== e.pointerId) return;
    if (g.pan) { setView(v => ({ ...v, x: g.pan!.x + e.clientX - g.start[0], y: g.pan!.y + e.clientY - g.start[1] })); return; }
    if (g.original) {
      const dx = p[0] - g.start[0], dy = p[1] - g.start[1];
      setPreview(g.resize ? resizeShape(g.original, g.resize, dx, dy) : { ...g.original, x: g.original.x + dx, y: g.original.y + dy, points: g.original.points?.map(q => [q[0] + dx, q[1] + dy]) }); return;
    }
    const s = preview.current;
    if (s) setPreview(s.type === 'pen' ? { ...s, points: [...s.points!, p].slice(0, 12000) } : { ...s, x: Math.min(p[0], g.start[0]), y: Math.min(p[1], g.start[1]), w: Math.abs(p[0] - g.start[0]), h: Math.abs(p[1] - g.start[1]) });
  }
  function up(e: React.PointerEvent<SVGSVGElement>) {
    if (eraseGesture.current?.pointer === e.pointerId) {
      eraseAt(point(e)); board.eraseStrokes(eraseGesture.current.strokes.filter(s => s.changed)); cancelErase(); return;
    }
    const s = preview.current; if (s && (s.type === 'pen' || s.w > 3 || gesture.current?.original)) { if (s.type === 'pen') board.put(s); else saveShape(s); setSelected(s.id); if (s.type !== 'pen') setTool('select'); } setPreview(null); gesture.current = null;
  }
  function zoom(delta: number) { const rect = svg.current?.getBoundingClientRect(); if (!rect) return; setView(v => { const z = Math.max(.25, Math.min(3, v.zoom + delta)); return { zoom: z, x: rect.width / 2 - (rect.width / 2 - v.x) * z / v.zoom, y: rect.height / 2 - (rect.height / 2 - v.y) * z / v.zoom }; }); }
  async function copy() { try { await navigator.clipboard.writeText(location.href); setCopied(true); } catch { setNotice('Copy the board URL from your browser.'); } }
  function exportSvg() {
    const el = svg.current; if (!el) return;
    const clone = el.cloneNode(true) as SVGSVGElement; clone.querySelectorAll('[data-overlay]').forEach(n => n.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); clone.setAttribute('width', String(el.clientWidth)); clone.setAttribute('height', String(el.clientHeight));
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const a = document.createElement('a'); a.href = url; a.download = `${board.title.replace(/[^a-z0-9 -]/gi, '') || 'board'}.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const shown = (draft ? [...board.shapes.filter(s => s.id !== draft.id), draft] : board.shapes).flatMap(s => erasedPreview.get(s.id) || [s]).map(s => editShape?.id === s.id ? editShape : s);
  const editLayout = editShape ? fitText(editShape) : null;
  return <main className="board-app">
    <header className="board-header"><div className="board-heading"><a className="icon-button" href="/" title="Back to boards"><ArrowLeft size={18}/></a><span className="brand-icon"><Layers size={19}/></span><div><input aria-label="Board title" value={board.title} maxLength={80} onChange={e => board.rename(e.target.value)} disabled={!board.ready}/><div className="save-status"><span className={`live-dot ${board.status !== 'Live' ? 'offline' : ''}`}/>{board.status !== 'Live' ? board.status : board.pending ? 'Saving changes…' : 'All changes saved'}</div></div></div>
    <div className="board-actions"><div className="avatars"><span className="avatar me" title="You">Y</span>{board.people.slice(0, 3).map(p => <span key={p.clientId} title={p.name} className="avatar" style={{ background: p.color }}>{p.name[0]}</span>)}</div><span className="online-count">{board.people.length + 1} here</span><button className="button outline export" onClick={exportSvg}><Download size={16}/> Export</button><button className="button" onClick={() => { setShare(true); setCopied(false); }}><Share2 size={16}/> Share board</button></div></header>
    <div className="canvas-area"><svg ref={svg} className={`drawing-surface tool-${tool}`} onDoubleClick={editText} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { gesture.current = null; setPreview(null); cancelErase(); }} onLostPointerCapture={() => { if (eraseGesture.current) cancelErase(); }} onPointerLeave={() => { board.presence(null, null); setEraserPosition(null); }} aria-label="Collaborative drawing canvas" role="application">
      <defs><pattern id="dots" width={24 * view.zoom} height={24 * view.zoom} patternUnits="userSpaceOnUse" x={view.x} y={view.y}><circle cx="1" cy="1" r="1" fill="#d6d9cf"/></pattern></defs><rect width="100%" height="100%" fill="#f8f9f5"/><rect width="100%" height="100%" fill="url(#dots)"/>
      <g transform={`translate(${view.x},${view.y}) scale(${view.zoom})`}>{shown.map(s => <g key={s.id} data-shape={s.id}><ShapeView shape={s} editing={editing?.id === s.id}/>{s.type === 'pen' && <path d={s.points?.map((p, i) => `${i ? 'L' : 'M'} ${p[0]} ${p[1]}`).join(' ')} fill="none" stroke="transparent" strokeWidth="18"/>}</g>)}
      {current && selectionBounds && tool === 'select' && !editing && <g data-overlay="true" className="selection-frame">
        <rect x={selectionBounds.x} y={selectionBounds.y} width={selectionBounds.w} height={selectionBounds.h} fill="none" stroke="#28785d" strokeWidth={1.5 / view.zoom} pointerEvents="none"/>
        {(['n', 'e', 's', 'w'] as const).map(edge => <line key={edge} data-resize={edge} className={`resize-${edge}`} x1={selectionBounds.x + (edge === 'e' ? selectionBounds.w : 0)} y1={selectionBounds.y + (edge === 's' ? selectionBounds.h : 0)} x2={selectionBounds.x + (edge === 'w' ? 0 : selectionBounds.w)} y2={selectionBounds.y + (edge === 'n' ? 0 : selectionBounds.h)} stroke="transparent" strokeWidth={14 / view.zoom} pointerEvents="stroke"/>)}
        {handles.map(h => <g key={h.id} data-resize={h.id} className={`resize-${h.id}`} transform={`translate(${selectionBounds.x + selectionBounds.w * h.x},${selectionBounds.y + selectionBounds.h * h.y})`} role="button" tabIndex={0} aria-label={`Resize ${h.label}`} onKeyDown={e => { const delta = e.shiftKey ? 10 : 1; const dx = e.key === 'ArrowLeft' ? -delta : e.key === 'ArrowRight' ? delta : 0; const dy = e.key === 'ArrowUp' ? -delta : e.key === 'ArrowDown' ? delta : 0; if (dx || dy) { e.preventDefault(); e.stopPropagation(); saveShape(resizeShape(current, h.id, dx, dy)); } }}>
          <rect x={-9 / view.zoom} y={-9 / view.zoom} width={18 / view.zoom} height={18 / view.zoom} fill="transparent"/>
          <rect x={-4 / view.zoom} y={-4 / view.zoom} width={8 / view.zoom} height={8 / view.zoom} rx={1 / view.zoom} fill="white" stroke="#28785d" strokeWidth={1.5 / view.zoom} pointerEvents="none"/>
        </g>)}
      </g>}
      {board.people.filter(p => p.x !== null && p.y !== null).map(p => <g key={p.clientId} data-overlay="true" transform={`translate(${p.x},${p.y})`} pointerEvents="none"><path d="M0 0 L4 19 L9 12 L17 10 Z" fill={p.color} stroke="white" strokeWidth="1.5"/><rect x="12" y="16" width={p.name.length * 7 + 16} height="23" rx="5" fill={p.color}/><text x="20" y="32" fill="white" fontSize="12">{p.name}</text></g>)}</g>
      {tool === 'eraser' && eraserPosition && <circle data-overlay="true" className="eraser-cursor" cx={view.x + eraserPosition[0] * view.zoom} cy={view.y + eraserPosition[1] * view.zoom} r={eraserSize / 2} fill="#ffffff" fillOpacity=".35" stroke="#516657" strokeWidth="1.5" pointerEvents="none"/>}
    </svg>
    {editing && editShape && editLayout && <textarea ref={editor} className="canvas-text-editor" aria-label={editShape.type === 'note' ? 'Edit sticky note on canvas' : 'Edit text on canvas'} value={editing.text} maxLength={600} spellCheck style={{ left: view.x + editShape.x * view.zoom, top: view.y + editShape.y * view.zoom, width: editShape.w, height: editShape.h, transform: `scale(${view.zoom})`, padding: editLayout.padding, fontSize: editLayout.size, lineHeight: `${editLayout.lineHeight}px`, background: editShape.type === 'note' ? editShape.color : '#f8f9f5' }} onChange={e => setEditing({ ...editing, text: e.target.value })} onBlur={() => finishEditing(true)} onKeyDown={e => { e.stopPropagation(); if (e.nativeEvent.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); finishEditing(false); } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); finishEditing(true); } }}/>} 
    <div className="board-breadcrumb"><span className="eyebrow">THE SHARED CANVAS</span><span>Make a little room for a big idea.</span></div>
    {!board.shapes.length && !draft && <div className="empty-board"><div className="empty-mark">✳</div><h1>Room for your next idea.</h1><p>Pick a tool, make your first mark.<br/>Good things start somewhere.</p><button onClick={() => setTool('note')}>Start with a sticky note <StickyNote size={15}/></button></div>}
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">{tools.map(t => t.id === 'shapes' ? <div key={t.id} className="shape-tool-group"><button className={`tool-button ${shapeTools.some(s => s.id === tool) || shapeMenu ? 'active' : ''}`} title="Shapes" aria-label="Shapes" aria-expanded={shapeMenu} aria-controls="shape-picker" onClick={() => setShapeMenu(v => !v)}><Shapes size={20}/><ChevronDown className="shape-chevron" size={9}/></button>
      {shapeMenu && <div id="shape-picker" className="shape-picker" role="group" aria-label="Choose a shape"><div className="shape-picker-heading"><span className="eyebrow">SHAPES</span><button className="icon-button" aria-label="Close shapes" onClick={() => setShapeMenu(false)}><X size={14}/></button></div><div className="shape-options">{shapeTools.map(s => <button key={s.id} className={tool === s.id ? 'active' : ''} aria-label={s.label} aria-pressed={tool === s.id} onClick={() => { setTool(s.id); setSelected(null); setShapeMenu(false); }}><s.icon size={23}/><span>{s.label}</span></button>)}</div><p>Choose a shape, then drag on the canvas.</p></div>}
    </div> : <button key={t.id} className={`tool-button ${tool === t.id ? 'active' : ''}`} title={`${t.label} (${t.key})`} aria-label={t.label} aria-pressed={tool === t.id} onClick={() => { setTool(t.id); setSelected(null); setShapeMenu(false); }}><t.icon size={20}/><span>{t.key}</span></button>)}<div className="tool-divider"/><button className="tool-button" title="Undo (Ctrl+Z)" aria-label="Undo" disabled={!board.history.undo} onClick={board.undo}><Undo2 size={19}/></button><button className="tool-button" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled={!board.history.redo} onClick={board.redo}><Redo2 size={19}/></button></div>
    <div className="color-panel">{tool === 'eraser' ? <><span className="eyebrow">ERASER SIZE</span><label className="eraser-size-label" htmlFor="eraser-size">Brush diameter <strong>{eraserSize}px</strong></label><input id="eraser-size" className="eraser-size" type="range" min="8" max="64" step="4" value={eraserSize} onChange={e => setEraserSize(+e.target.value)}/><p className="resize-hint">Drag over pencil strokes.<br/>Escape cancels a gesture.</p></> : <><span className="eyebrow">{current ? 'OBJECT COLOR' : 'YOUR PALETTE'}</span><div>{colors.map(c => <button key={c} aria-label={`Color ${c}`} aria-pressed={(current?.color || color) === c} className={(current?.color || color) === c ? 'chosen' : ''} style={{ background: c }} onClick={() => { setColor(c); if (current) board.put({ ...current, color: c }); }}/>)}</div></>}</div>
    {current && !editing && <aside className="inspector"><div><strong>{current.type === 'note' ? 'A little thought' : 'Selected object'}</strong><button className="icon-button" aria-label="Close selection" onClick={() => setSelected(null)}><X size={16}/></button></div>{(current.type === 'note' || current.type === 'text') && <p className="resize-hint">Double-click this object on the canvas to edit its text. Text fits as you resize.</p>}
      {current.type !== 'pen' && <div className="size-fields"><label>Width<input type="number" min={current.type === 'note' ? 96 : current.type === 'text' ? 64 : 24} max="1200" value={Math.round(current.w)} onChange={e => saveShape({ ...current, w: Math.min(1200, +e.target.value) })}/></label><label>Height<input type="number" min="24" value={Math.round(current.h)} onChange={e => saveShape({ ...current, h: +e.target.value })}/></label></div>}
      <button className="delete-button" onClick={() => { board.remove(current.id); setSelected(null); }}><Trash2 size={15}/> Delete object</button></aside>}
    <div className="canvas-bottom"><span><Move size={14}/> {tool === 'eraser' ? 'Drag to erase part of a pencil stroke · E' : tool === 'hand' ? 'Drag to explore your canvas' : tool === 'select' ? 'Drag to move · drag an edge or corner to resize' : 'Make your mark on the canvas'}</span><div className="zoom-controls"><button aria-label="Zoom out" onClick={() => zoom(-.1)}><Minus size={16}/></button><button onClick={() => setView({ x: 0, y: 0, zoom: 1 })} title="Reset view">{Math.round(view.zoom * 100)}%</button><button aria-label="Zoom in" onClick={() => zoom(.1)}><Plus size={16}/></button><i/><button aria-label="Keyboard shortcuts" onClick={() => setHelp(true)}><HelpCircle size={18}/></button></div></div>
    </div>
    {(share || help) && <div className="modal-backdrop" onClick={() => { setShare(false); setHelp(false); }}><section className="modal" role="dialog" aria-modal="true" aria-label={share ? 'Share board' : 'Keyboard shortcuts'} onClick={e => e.stopPropagation()}><button className="modal-close icon-button" aria-label="Close dialog" autoFocus onClick={() => { setShare(false); setHelp(false); }}><X size={19}/></button><span className="eyebrow">{share ? 'BETTER TOGETHER' : 'A FEW HANDY SHORTCUTS'}</span><h2>{share ? 'Make room for someone.' : 'Less clicking. More creating.'}</h2>{share ? <><p>Anyone with this link can view and edit this board. Share it with your people.</p><input aria-label="Board link" readOnly value={typeof window !== 'undefined' ? location.href : ''} onFocus={e => e.target.select()}/><button className="button" onClick={copy}>{copied ? <Check size={16}/> : <Copy size={16}/>} {copied ? 'Link copied' : 'Copy board link'}</button><label htmlFor="display-name">Your display name</label><input id="display-name" maxLength={32} placeholder="What should we call you?" onChange={e => localStorage.setItem('commonroom:name', e.target.value || 'Guest')}/></> : <><div className="shortcut-list">{tools.map(t => <div key={t.id}><span>{t.label}</span><kbd>{t.key}</kbd></div>)}<div><span>Undo / redo</span><kbd>Ctrl + Z / Shift + Z</kbd></div><div><span>Delete selection</span><kbd>Delete</kbd></div></div><p>Double-click a text object or sticky note to edit on the canvas. Enter adds a line; Ctrl/Cmd+Enter saves; Escape cancels.</p></>}</section></div>}
    {notice && <div className="toast" role="status" onClick={() => setNotice('')}>{notice}</div>}
  </main>;
}
