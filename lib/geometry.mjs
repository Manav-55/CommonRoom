/** @typedef {import('./use-board').Shape} Shape */
let context;
function measure(text, size) {
  if (!context && typeof document !== 'undefined') context = document.createElement('canvas').getContext('2d');
  if (context) { context.font = `${size}px Arial`; return context.measureText(text).width; }
  return Array.from(text).length * size;
}
/** @param {string} text @param {number} width @param {number} size @returns {string[]} */
export function wrapText(text, width, size) {
  return text.split('\n').flatMap(paragraph => {
    if (!paragraph) return [''];
    const lines = []; let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const combined = line ? `${line} ${word}` : word;
      if (measure(combined, size) <= width) { line = combined; continue; }
      if (line) { lines.push(line); line = ''; }
      for (const char of Array.from(word)) {
        if (line && measure(line + char, size) > width) { lines.push(line); line = ''; }
        line += char;
      }
    }
    if (line) lines.push(line);
    return lines;
  });
}
/** @param {Shape} s */
export function fitText(s) {
  const padding = s.type === 'note' ? 12 : 4;
  const width = Math.max(1, s.w - padding * 2), height = Math.max(1, s.h - padding * 2);
  let size = s.type === 'note' ? 18 : 24;
  let lines = wrapText(s.text || '', width, size);
  while (size > 10 && lines.length * size * 1.35 > height) { size -= .5; lines = wrapText(s.text || '', width, size); }
  return { size, lines, padding, lineHeight: size * 1.35, minHeight: wrapText(s.text || '', width, 10).length * 13.5 + padding * 2 };
}
/** @param {Shape} s */
export function constrainSize(s, w, h) {
  const text = s.type === 'note' || s.type === 'text';
  w = Math.max(s.type === 'note' ? 96 : text ? 64 : 24, w);
  h = Math.max(s.type === 'note' ? 64 : text ? 32 : 24, h);
  if (text) h = Math.max(h, fitText({ ...s, w, h }).minHeight);
  return { w, h };
}
/** @param {Shape} s */
export function bounds(s) {
  if (s.type !== 'pen' || !s.points?.length) return { x: s.x, y: s.y, w: s.w, h: s.h };
  const xs = s.points.map(p => p[0]), ys = s.points.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(1, Math.max(...xs) - x), h: Math.max(1, Math.max(...ys) - y) };
}
/** Resize relative to the original pointer-down bounds, keeping the opposite edge fixed.
 * @param {Shape} s */
export function resizeShape(s, handle, dx, dy) {
  const b = bounds(s);
  const { w, h } = constrainSize(s, b.w + (handle.includes('e') ? dx : handle.includes('w') ? -dx : 0), b.h + (handle.includes('s') ? dy : handle.includes('n') ? -dy : 0));
  const x = handle.includes('w') ? b.x + b.w - w : b.x;
  const y = handle.includes('n') ? b.y + b.h - h : b.y;
  return { ...s, x, y, w, h, points: s.points?.map(p => [x + (p[0] - b.x) * w / b.w, y + (p[1] - b.y) * h / b.h]) };
}
