import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resizeShape, constrainSize, fitText, bounds } from '../lib/geometry.mjs';
const rect = { id: 'r', type: 'rectangle', x: 100, y: 100, w: 200, h: 150, color: '#28785d' };
test('all eight resize directions anchor the opposite edges', () => {
  const expected = { nw: [120, 110, 180, 140], n: [100, 110, 200, 140], ne: [100, 110, 220, 140], e: [100, 100, 220, 150], se: [100, 100, 220, 160], s: [100, 100, 200, 160], sw: [120, 100, 180, 160], w: [120, 100, 180, 150] };
  for (const [handle, values] of Object.entries(expected)) {
    const s = resizeShape(rect, handle, 20, 10);
    assert.deepEqual([s.x, s.y, s.w, s.h], values, handle);
  }
  const clamped = resizeShape(rect, 'nw', 500, 500);
  assert.equal(clamped.x + clamped.w, 300); assert.equal(clamped.y + clamped.h, 250);
  assert.equal(clamped.w, 24); assert.equal(clamped.h, 24);
});
test('text sizing preserves every line, including long words and explicit newlines', () => {
  for (const type of ['text', 'note']) for (const text of ['WWW'.repeat(50), 'A full sentence with multiple words and details. '.repeat(10), 'First\nSecond\nThird']) {
    const original = { ...rect, type, text };
    const small = { ...original, ...constrainSize(original, 20, 20) };
    const layout = fitText(small);
    assert.ok(layout.lines.length * layout.lineHeight + 2 * layout.padding <= small.h + .01);
    assert.equal(layout.lines.join('').replace(/\s/g, ''), text.replace(/\s/g, ''));
    assert.ok(layout.size >= 10);
  }
});
test('freehand resize scales points within the new bounds', () => {
  const s = { ...rect, type: 'pen', points: [[10, 20], [30, 40], [50, 60]] };
  const result = resizeShape(s, 'se', 40, 40);
  assert.deepEqual(bounds(result), { x: 10, y: 20, w: 80, h: 80 });
  assert.deepEqual(result.points[1], [50, 60]);
});
