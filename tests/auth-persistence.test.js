// Persistencia: al reiniciar el servidor sobre los mismos datos, cuentas y sesiones siguen valiendo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startServer } from './helpers/server.js';

test('users, hashed password and sessions survive a server restart on the same data folder', async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'curso-persist-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const password = 'clave-segura-1';
  let server = await startServer(4552, {}, { folder, keep: true });
  let cookie;
  try {
    const response = await server.call('/api/auth/register', {
      body: { name: 'Ana Pérez', email: 'persistente@example.com', password },
    });
    assert.equal(response.status, 200, JSON.stringify(response.data));
    cookie = response.cookie.split(';')[0];
    assert.equal((await server.call('/api/me', { cookie })).data.user.email, 'persistente@example.com');
  } finally {
    await server.stop();
  }

  // Proceso nuevo sobre el mismo archivo: la cuenta, la contraseña y la sesión siguen ahí.
  server = await startServer(4552, {}, { folder, keep: true });
  try {
    const me = await server.call('/api/me', { cookie });
    assert.equal(me.data.user.email, 'persistente@example.com');
    assert.equal((await server.call('/api/auth/login', { body: { email: 'persistente@example.com', password } })).status, 200);
    assert.equal((await server.call('/api/auth/login', { body: { email: 'persistente@example.com', password: 'otra-clave-99' } })).status, 401);
    // Registrar el mismo correo tras reiniciar sigue siendo un duplicado.
    const duplicate = await server.call('/api/auth/register', {
      body: { name: 'Ana Pérez', email: 'persistente@example.com', password },
    });
    assert.equal(duplicate.status, 409);
  } finally {
    await server.stop();
  }
});
