// Contraseñas con scrypt y resúmenes de fichas de sesión.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export const hashPassword = (password, salt = randomBytes(16).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;

export function samePassword(password, stored) {
  const given = Buffer.from(hashPassword(password, stored.split(':')[0]));
  const kept = Buffer.from(stored);
  return given.length === kept.length && timingSafeEqual(given, kept);
}
