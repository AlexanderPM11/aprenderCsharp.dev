// El panel contra el servidor compilado: quién entra, qué se registra y qué deja de verse.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from './helpers/server.js';

let server;
let call;
before(async () => {
  server = await startServer(4496);
  call = server.call;
});
after(() => server?.stop());

const sql = (statement, ...args) => {
  const db = new DatabaseSync(server.database);
  db.exec('PRAGMA busy_timeout = 5000');
  try {
    return db.prepare(statement).all(...args);
  } finally {
    db.close();
  }
};
const password = 'clave-segura-1';
async function signUp(email, role = 'student') {
  const response = await call('/api/auth/register', { body: { name: 'Ana Pérez', email, password } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  if (role !== 'student') sql('UPDATE users SET role = ? WHERE email = ?', role, email);
  return response.cookie.split(';')[0];
}

test('only administrators reach the panel', async () => {
  const anonymous = await call('/admin');
  assert.equal(anonymous.status, 302);
  assert.equal(anonymous.location, '/cuenta?volver=%2Fadmin');
  assert.equal((await call('/api/admin/jobs/1')).status, 401);
  const student = await signUp('alumna@example.com');
  for (const path of ['/admin', '/admin/auditoria', '/api/admin/jobs/1']) {
    assert.equal((await call(path, { cookie: student })).status, 404, path);
  }
  assert.equal((await call('/api/admin/audit/verify', { cookie: student, body: {} })).status, 404);
  const admin = await signUp('admin@example.com', 'admin');
  const home = await call('/admin', { cookie: admin });
  assert.equal(home.status, 200);
  assert.match(home.text, /href="\/admin\/auditoria"/);
  assert.equal((await call('/api/admin/jobs/1', { cookie: admin })).status, 404);
  const check = await call('/api/admin/audit/verify', { cookie: admin, body: {} });
  assert.equal(check.status, 200);
  assert.equal(check.data.ok, true);
  assert.equal((await call('/api/admin/audit/verify', { cookie: admin, body: {}, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});

test('administrator logins and logouts, also the failed ones, end up in the audit page', async () => {
  await signUp('jefa@example.com', 'superadmin');
  assert.equal((await call('/api/auth/login', { body: { email: 'jefa@example.com', password: 'no-es-esta-1' } })).status, 401);
  const login = await call('/api/auth/login', { body: { email: 'jefa@example.com', password } });
  const cookie = login.cookie.split(';')[0];
  await call('/api/auth/logout', { cookie, body: {} });
  assert.deepEqual(
    sql("SELECT action, result FROM audit WHERE actor_email = 'jefa@example.com' ORDER BY id").map((r) => `${r.action} ${r.result}`),
    ['auth.register ok', 'auth.login denied', 'auth.login ok', 'auth.logout ok']);
  const again = (await call('/api/auth/login', { body: { email: 'jefa@example.com', password } })).cookie.split(';')[0];
  const page = await call('/admin/auditoria?action=auth.logout', { cookie: again });
  assert.equal(page.status, 200);
  assert.match(page.text, /jefa@example\.com/);
  assert.match(page.text, /1 resultado/);
});

test('suspending an account ends its sessions and blocks the login', async () => {
  const cookie = await signUp('fuera@example.com', 'admin');
  sql("UPDATE users SET status = 'suspended' WHERE email = 'fuera@example.com'");
  assert.equal((await call('/api/me', { cookie })).data.user, null);
  assert.equal((await call('/admin', { cookie })).status, 302);
  assert.equal((await call('/api/auth/login', { body: { email: 'fuera@example.com', password } })).status, 403);
});

test('content changes in the database reach the site; unpublished content disappears', async () => {
  const cookie = await signUp('lectora@example.com');
  assert.equal((await call('/fase-1/leccion-9')).status, 404);
  assert.equal((await call('/fase-9/examen')).status, 404);
  sql("UPDATE lessons SET title = 'Título cambiado' WHERE key = 'fase-1/leccion-2'");
  assert.match((await call('/fase-1/leccion-2')).text, /<h1>Título cambiado<\/h1>/);
  sql("UPDATE lessons SET status = 'draft' WHERE key = 'fase-1/leccion-2'");
  assert.equal((await call('/fase-1/leccion-2')).status, 404);
  assert.ok(!(await call('/')).text.includes('fase-1/leccion-2'));
  assert.ok(!(await call('/fase-1/leccion-1')).text.includes('fase-1/leccion-2'));
  assert.equal((await call('/api/attempts', { cookie, body: { kind: 'quiz', target: 'fase-1/leccion-2' } })).status, 404);
  assert.equal((await call('/api/complete', { cookie, body: { lesson: 'fase-1/leccion-2' } })).status, 404);
  sql("UPDATE courses SET status = 'draft'");
  assert.equal((await call('/fase-1/leccion-1')).status, 404);
  assert.equal((await call('/fase-1/examen')).status, 404);
  const home = await call('/');
  assert.equal(home.status, 200);
  assert.match(home.text, /Todavía no hay cursos publicados/);
  for (const path of ['/progreso', '/certificado', '/proyectos']) assert.equal((await call(path)).status, 200, path);
});

test('the layouts link the favicon', async () => {
  const admin = await signUp('icono@example.com', 'admin');
  for (const [path, cookie] of [['/', undefined], ['/admin', admin]]) {
    assert.match((await call(path, { cookie })).text, /<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml"\s*\/?>/);
  }
  assert.equal((await call('/favicon.svg')).status, 200);
});
