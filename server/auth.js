import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export const hashToken = value => createHash('sha256').update(value).digest('hex');
export async function makePasswordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64);
  return 'scrypt:' + salt + ':' + key.toString('hex');
}
export async function verifyPassword(password, encoded) {
  const match = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(encoded || '');
  if (!match) throw new Error('ADMIN_PASSWORD_HASH is not configured');
  if (typeof password !== 'string' || password.length > 128) return false;
  const key = await derive(password, match[1], 64);
  return timingSafeEqual(key, Buffer.from(match[2], 'hex'));
}
export const newToken = () => randomBytes(32).toString('hex');
export function sessionToken(req) {
  const token = (req.headers.get('cookie') || '').split(';').map(s => s.trim()).find(s => s.startsWith('sc_session='))?.slice(11);
  return /^[a-f0-9]{64}$/.test(token || '') ? token : null;
}
export function sessionCookie(token, secure, expires = 1800) {
  return 'sc_session=' + token + '; Path=/api; HttpOnly; SameSite=Strict; Max-Age=' + expires + (secure ? '; Secure' : '');
}
