import { test } from 'node:test';
import assert from 'node:assert/strict';
import { erasePolyline } from '../lib/erase.mjs';
test('cuts the middle of a sparse stroke at the actual brush boundary', () => {
  assert.deepEqual(erasePolyline([[0, 0], [100, 0]], [50, 0], [50, 0], 10), [[[0, 0], [40, 0]], [[60, 0], [100, 0]]]);
});
test('a fast eraser drag cuts a stroke even when neither pointer sample touches it', () => {
  assert.deepEqual(erasePolyline([[0, 0], [100, 0]], [50, -40], [50, 40], 10), [[[0, 0], [40, 0]], [[60, 0], [100, 0]]]);
});
test('preserves untouched strokes and fully removes covered strokes and dots', () => {
  assert.equal(erasePolyline([[0, 0], [100, 0]], [50, 100], [60, 100], 10), null);
  assert.deepEqual(erasePolyline([[0, 0], [100, 0]], [-10, 0], [110, 0], 10), []);
  assert.deepEqual(erasePolyline([[50, 0]], [50, 0], [50, 0], 10), []);
  assert.equal(erasePolyline([[50, 0]], [100, 100], [100, 100], 10), null);
});
test('repeated erases preserve the gap instead of reconnecting surviving parts', () => {
  const first = erasePolyline([[0, 0], [100, 0]], [50, 0], [50, 0], 10);
  const result = first.flatMap(path => erasePolyline(path, [20, 0], [20, 0], 5) ?? [path]);
  assert.deepEqual(result, [[[0, 0], [15, 0]], [[25, 0], [40, 0]], [[60, 0], [100, 0]]]);
});
test('removes only covered endpoints and handles zero-length segments', () => {
  assert.deepEqual(erasePolyline([[0, 0], [100, 0]], [0, 0], [0, 0], 10), [[[10, 0], [100, 0]]]);
  assert.deepEqual(erasePolyline([[0, 0], [0, 0], [100, 0]], [0, 0], [0, 0], 10), [[[10, 0], [100, 0]]]);
});
