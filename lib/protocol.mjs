import * as Y from 'yjs';
export const boardPattern = /^[a-f0-9]{32}$/;
// Store and publish in one Redis operation, so a relay cannot publish an unsaved update.
export const persistUpdate = `redis.call('RPUSH', KEYS[1], ARGV[1]); return redis.call('PUBLISH', KEYS[2], ARGV[2])`;
export function decodeUpdate(value) {
  if (typeof value !== 'string' || value.length > 350000 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value)) throw new Error('Invalid update');
  const bytes = Buffer.from(value, 'base64');
  // Decode before persisting malformed client input.
  Y.decodeUpdate(bytes);
  return bytes;
}
export function validPresence(value) {
  return value && typeof value.name === 'string' && value.name.length <= 32 && /^#[a-f0-9]{6}$/i.test(value.color) &&
    (value.x === null || Number.isFinite(value.x) && Math.abs(value.x) < 1000000) &&
    (value.y === null || Number.isFinite(value.y) && Math.abs(value.y) < 1000000);
}
