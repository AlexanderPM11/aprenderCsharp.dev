// La guarda de la API: permisos, confirmación reforzada, tipos y tamaños de cuerpo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRoute } from '../src/server/http.js';

const log = [];
let session = null;
const route = createRoute({
  currentUser: () => session,
  checkPassword: (id, password) => password === 'mi-clave',
  audit: { record: (entry) => log.push(entry) },
});
const context = (body, headers = { 'content-type': 'application/json' }) => ({
  clientAddress: '::1',
  url: new URL('http://x/api/admin/cosa'),
  request: new Request('http://x/api/admin/cosa', { method: 'POST', headers, body }),
});
const run = async (handler, body, headers) => {
  const response = await handler(context(body, headers));
  return { status: response.status, data: await response.json() };
};
const boss = { id: 1, email: 'a@b.co', role: 'superadmin' };

test('permissions: 401 without session, 404 for students, 403 for a lesser role', async () => {
  const handler = route(() => ({ ok: true }), { permission: 'backups.restore' });
  session = null;
  assert.equal((await run(handler, '{}')).status, 401);
  session = { id: 2, role: 'student' };
  assert.equal((await run(handler, '{}')).status, 404);
  session = { id: 3, role: 'admin' };
  log.length = 0;
  assert.equal((await run(handler, '{}')).status, 403);
  assert.deepEqual([log[0].action, log[0].result], ['access.denied', 'denied']);
  session = boss;
  assert.equal((await run(handler, '{}')).status, 200);
});

test('reinforced confirmation needs the exact phrase and the own password', async () => {
  let seen;
  const handler = route(({ data }) => { seen = data; }, { permission: 'backups.restore', confirm: 'RESTAURAR' });
  session = boss;
  assert.equal((await run(handler, JSON.stringify({ confirm: 'restaurar', password: 'mi-clave' }))).status, 400);
  assert.equal((await run(handler, JSON.stringify({ confirm: 'RESTAURAR', password: 'otra' }))).status, 403);
  assert.equal(seen, undefined);
  assert.equal((await run(handler, JSON.stringify({ confirm: 'RESTAURAR', password: 'mi-clave', id: 4 }))).status, 200);
  assert.deepEqual(seen, { confirm: 'RESTAURAR', id: 4 });
});

test('bodies: type and size are enforced, raw bodies arrive as bytes', async () => {
  session = boss;
  const json = route(() => {});
  assert.equal((await run(json, '{}', { 'content-type': 'text/plain' })).status, 415);
  assert.equal((await run(json, JSON.stringify({ x: 'a'.repeat(30_000) }))).status, 413);
  const raw = route(({ data }) => ({ size: data.length }), { body: 'raw', maxBytes: 10 });
  const octet = { 'content-type': 'application/octet-stream' };
  assert.equal((await run(raw, '12345', octet)).data.size, 5);
  assert.equal((await run(raw, '12345678901', octet)).status, 413);
  assert.equal((await run(raw, '{}')).status, 415);
});
