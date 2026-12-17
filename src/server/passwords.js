// Contraseñas con scrypt versionado y resúmenes de fichas de sesión.
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

// Coste actual según OWASP: N=2^16, r=8, p=1. Formato: scrypt$N$r$p$sal$hash.
export const SCRYPT = { N: 65_536, r: 8, p: 1 };
// Formato anterior: "sal:hash" con los valores por defecto de Node (N=16384, r=8, p=1).
const LEGACY = { N: 16_384, r: 8, p: 1 };
const KEY_BYTES = 64;
// 128 * N * r = 64 MiB; se deja margen para que scrypt no rechace el cálculo.
const MAXMEM = 256 * 1024 * 1024;

const derive = (password, salt, { N, r, p }) =>
  scryptSync(password, salt, KEY_BYTES, { N, r, p, maxmem: MAXMEM }).toString('hex');

export const hashPassword = (password, salt = randomBytes(16).toString('hex')) =>
  `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt}$${derive(password, salt, SCRYPT)}`;

function parse(stored) {
  if (typeof stored !== 'string' || stored.length > 400) return null;
  const parts = stored.split('$');
  if (parts.length === 6 && parts[0] === 'scrypt') {
    const [N, r, p] = parts.slice(1, 4).map(Number);
    const valid = Number.isInteger(N) && N >= 1024 && N <= 1_048_576 && (N & (N - 1)) === 0
      && Number.isInteger(r) && r >= 1 && r <= 32 && Number.isInteger(p) && p >= 1 && p <= 16;
    if (!valid || !parts[4] || !parts[5]) return null;
    return { N, r, p, salt: parts[4], hash: parts[5] };
  }
  const legacy = stored.split(':');
  if (legacy.length === 2 && legacy[0] && legacy[1]) return { ...LEGACY, salt: legacy[0], hash: legacy[1] };
  return null;
}

/** Compara en tiempo constante; admite el formato nuevo y el anterior. */
export function samePassword(password, stored) {
  const spec = parse(stored);
  if (!spec) return false;
  let given;
  try {
    given = Buffer.from(derive(String(password), spec.salt, spec));
  } catch {
    return false;
  }
  const kept = Buffer.from(spec.hash);
  return given.length === kept.length && timingSafeEqual(given, kept);
}

/** ¿Guarda un formato o coste anteriores? Tras un acierto se reescribe al coste actual. */
export function needsRehash(stored) {
  const spec = parse(stored);
  return Boolean(spec) && (spec.N !== SCRYPT.N || spec.r !== SCRYPT.r || spec.p !== SCRYPT.p);
}
