import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as Y from 'yjs';
import { decodeUpdate, boardPattern, validPresence } from '../lib/protocol.mjs';
test('concurrent shapes converge despite duplicate and reordered delivery', () => {
  const a = new Y.Doc(), b = new Y.Doc();
  a.getMap('shapes').set('a', { x: 10 }); b.getMap('shapes').set('b', { x: 20 });
  const ua = Y.encodeStateAsUpdate(a), ub = Y.encodeStateAsUpdate(b);
  Y.applyUpdate(a, ub); Y.applyUpdate(a, ub); Y.applyUpdate(b, ua);
  assert.deepEqual(a.getMap('shapes').toJSON(), b.getMap('shapes').toJSON());
  assert.equal(a.getMap('shapes').size, 2);
});
test('invalid binary updates and oversized payloads are rejected before storage', () => {
  assert.throws(() => decodeUpdate('not base64!'));
  assert.throws(() => decodeUpdate(Buffer.from('garbage').toString('base64')));
  assert.throws(() => decodeUpdate('A'.repeat(350001)));
  assert.doesNotThrow(() => decodeUpdate(Buffer.from(Y.encodeStateAsUpdate(new Y.Doc())).toString('base64')));
});
test('room identifiers and cursor input are constrained', () => {
  assert.equal(boardPattern.test('a'.repeat(32)), true);
  assert.equal(boardPattern.test('../other-room'), false);
  assert.equal(validPresence({ name: 'Ada', color: '#28785d', x: 100, y: 0 }), true);
  assert.equal(validPresence({ name: 'Ada', color: 'red', x: 0, y: 0 }), false);
  assert.equal(validPresence({ name: 'Ada', color: '#28785d', x: Infinity, y: 0 }), false);
});
