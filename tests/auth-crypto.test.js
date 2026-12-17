// Unidad: contraseñas con scrypt versionado, política, IP real tras proxy y frenos en memoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { hashPassword, samePassword, needsRehash, sha256, SCRYPT } from '../src/server/passwords.js';
import { checkPassword } from '../src/server/password-policy.js';
import { clientIp, throttle, note, limited, forget, announce } from '../src/server/http.js';

test('passwords are stored with scrypt, cost and salt; never in plain text', () => {
  const hash = hashPassword('clave-segura-1');
  assert.match(hash, /^scrypt\$65536\$8\$1\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
  assert.ok(!hash.includes('clave-segura-1'));
  assert.equal(SCRYPT.N, 65_536);
  assert.equal(samePassword('clave-segura-1', hash), true);
  assert.equal(samePassword('clave-segura-2', hash), false);
  assert.equal(hashPassword('clave-segura-1') !== hash, true, 'la sal es aleatoria');
  assert.equal(needsRehash(hash), false);
});

test('hashes from the previous format still verify once and are flagged for upgrade', () => {
  const salt = 'abc123';
  const legacy = `${salt}:${scryptSync('clave-segura-1', salt, 64).toString('hex')}`;
  assert.equal(samePassword('clave-segura-1', legacy), true);
  assert.equal(samePassword('otra-clave-1', legacy), false);
  assert.equal(needsRehash(legacy), true);
  // Basura nunca lanza ni da por buena una contraseña.
  for (const bad of ['', null, 'sal:hash', 'scrypt$x$y$z$s$h', 'scrypt$65536$8$1$sal$00', 'a:b:c']) {
    assert.equal(samePassword('clave-segura-1', bad), false);
  }
});

test('password policy rejects weak, repeated, common or personal passwords', () => {
  const who = { email: 'ana.perez@example.com', name: 'Ana Pérez' };
  for (const bad of [
    'corta', 'a'.repeat(129), 'aaaaaaaaaaaa', '1234567890', 'password123', 'Contraseña1',
    'xxx-ana.perez-xxx', 'mi-perez-clave-1', 'mi-PÉREZ-clave-1', 'clave-ana.perez-1',
  ]) {
    assert.throws(() => checkPassword(bad, who), (error) => error.status === 400, bad);
  }
  for (const bad of [undefined, 1234567890, ['clave-segura-1']]) {
    assert.throws(() => checkPassword(bad, who), (error) => error.status === 400);
  }
  assert.equal(checkPassword('clave-segura-1', who), 'clave-segura-1');
  // Sin datos de la cuenta, la política general sigue aplicando.
  assert.equal(checkPassword('otra-clave-larga', {}), 'otra-clave-larga');
});

test('client IP ignores the spoofable left entries and counts trusted proxy hops', () => {
  const withHeader = (value, hops) => clientIp(
    { clientAddress: '10.0.0.1', request: new Request('http://x/', { headers: value ? { 'x-forwarded-for': value } : {} }) },
    { TRUST_PROXY: String(hops) },
  );
  assert.equal(withHeader('6.6.6.6, 7.7.7.7', 0), '10.0.0.1', 'sin proxy de confianza se usa el socket');
  assert.equal(withHeader('6.6.6.6, 7.7.7.7', 1), '7.7.7.7', 'un proxy: el último que añadió la IP');
  assert.equal(withHeader('6.6.6.6, 7.7.7.7, 8.8.8.8', 2), '7.7.7.7', 'dos proxies: el penúltimo');
  assert.equal(withHeader('6.6.6.6', 2), '10.0.0.1', 'faltan saltos: se vuelve al socket');
  assert.equal(withHeader('no-es-ip', 1), '10.0.0.1');
  assert.equal(withHeader('', 1), '10.0.0.1');
  assert.equal(withHeader('2001:db8::1', 1), '2001:db8::1');
});

test('throttle counts hits, stops at the limit, forgets and announces once per window', () => {
  const context = { clientAddress: '9.9.9.9', request: new Request('http://x/') };
  const key = `test:${Math.random()}`;
  for (let i = 0; i < 2; i++) throttle(context, 2, 60_000, key);
  assert.equal(limited(key, 2, 60_000), true);
  assert.throws(() => throttle(context, 2, 60_000, key), (error) => error.status === 429);
  forget(key);
  assert.equal(limited(key, 2, 60_000), false);
  for (let i = 0; i < 3; i++) note(key, 60_000);
  assert.equal(limited(key, 3, 60_000), true);
  assert.equal(announce(key, 60_000), true);
  assert.equal(announce(key, 60_000), false);
  forget(key);
  assert.equal(announce(key, 60_000), true);
  // Claves distintas (hashes de correo) no se mezclan.
  assert.equal(limited(`login-account:${sha256('otro@example.com')}`, 1, 60_000), false);
});
