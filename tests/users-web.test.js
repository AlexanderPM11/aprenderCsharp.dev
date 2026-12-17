// Gestión de usuarios contra el servidor compilado: permisos, confirmaciones, enlaces y auditoría.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { startServer } from './helpers/server.js';

let server;
let call;
let boss;
let admin;
let student;
const password = 'clave-segura-1';

const sql = (statement, ...args) => {
  const db = new DatabaseSync(server.database);
  db.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON');
  try {
    return db.prepare(statement).all(...args);
  } finally {
    db.close();
  }
};

async function signUp(email, role = 'student', name = 'Ana Pérez') {
  const response = await call('/api/auth/register', { body: { name, email, password } });
  assert.equal(response.status, 200, JSON.stringify(response.data));
  if (role !== 'student') sql('UPDATE users SET role = ? WHERE email = ?', role, email);
  return { id: response.data.user.id, email, cookie: response.cookie.split(';')[0] };
}

const post = (who, path, body = {}, method = 'POST') => call(path, { cookie: who?.cookie, body, method });
const login = (email, pass = password) => call('/api/auth/login', { body: { email, password: pass } });
const audited = (action, id) => sql('SELECT result FROM audit WHERE action = ? AND target = ? ORDER BY id', action, `user:${id}`).map((r) => r.result);

before(async () => {
  server = await startServer(4520);
  call = server.call;
  boss = await signUp('jefa@example.com', 'superadmin', 'Jefa Ruiz');
  admin = await signUp('admin@example.com', 'admin', 'Admin Uno');
  student = await signUp('alumna@example.com');
});
after(() => server?.stop());

test('pages and APIs are only for administrators', async () => {
  const paths = ['/admin', '/admin/usuarios', '/admin/usuarios/roles', `/admin/usuarios/${boss.id}`,
    `/admin/usuarios/${boss.id}/intentos`, `/admin/usuarios/${boss.id}/actividad`];
  for (const path of paths) {
    assert.equal((await call(path, { cookie: admin.cookie })).status, 200, path);
    assert.equal((await call(path, { cookie: student.cookie })).status, 404, path);
    assert.equal((await call(path)).status, 302, path);
  }
  for (const path of ['', '/intentos', '/actividad']) assert.equal((await call(`/admin/usuarios/999${path}`, { cookie: admin.cookie })).status, 404);
  const api = `/api/admin/users/${student.id}`;
  for (const [path, method] of [[api, 'POST'], [api, 'DELETE'], [`${api}/status`, 'POST'], [`${api}/role`, 'POST'], [`${api}/reset`, 'POST']]) {
    assert.equal((await post(student, path, {}, method)).status, 404, path);
    assert.equal((await post(null, path, {}, method)).status, 401, path);
  }
  assert.equal((await call(`${api}/status`, { cookie: admin.cookie, body: { status: 'inactive' }, headers: { 'sec-fetch-site': 'cross-site' } })).status, 403);
});

test('the dashboard shows indicators, charts and the menu entry', async () => {
  const home = await call('/admin', { cookie: admin.cookie });
  for (const text of ['Usuarios', 'Activos', 'Inactivos', 'Nuevos', 'Cursos', 'Lecciones', 'Evaluaciones', 'Cursos completados', 'Certificados', 'Actividad reciente', 'Copias de seguridad']) {
    assert.ok(home.text.includes(text), text);
  }
  assert.ok((home.text.match(/<svg[^>]*role="img"/g) ?? []).length >= 3);
  assert.match(home.text, /href="\/admin\/usuarios"/);
});

test('the list searches and filters by the address', async () => {
  const get = async (query) => (await call(`/admin/usuarios?${query}`, { cookie: admin.cookie })).text;
  const byEmail = await get('email=alumna');
  assert.match(byEmail, /1 resultado/);
  assert.match(byEmail, /alumna@example\.com/);
  assert.match(await get('name=jefa'), /jefa@example\.com/);
  assert.match(await get('status=suspended'), /0 resultados/);
  assert.match(await get('from=2000-01-01&to=2000-12-31'), /0 resultados/);
  assert.match(await get('sort=email&dir=desc'), /3 resultados/);
});

test('editing an account is checked and audited', async () => {
  const api = `/api/admin/users/${student.id}`;
  assert.equal((await post(admin, api, { name: 'Alumna Nueva', email: 'alumna@example.com' })).status, 200);
  assert.equal(sql('SELECT name FROM users WHERE id = ?', student.id)[0].name, 'Alumna Nueva');
  assert.equal((await post(admin, api, { name: 'x', email: 'alumna@example.com' })).status, 400);
  assert.equal((await post(admin, api, { name: 'Alumna Nueva', email: 'jefa@example.com' })).status, 409);
  assert.equal((await post(admin, `/api/admin/users/${boss.id}`, { name: 'Otra Cosa', email: 'mia@example.com' })).status, 403);
  assert.equal(audited('user.edit', student.id)[0], 'ok');
  assert.deepEqual(audited('user.edit', boss.id), ['denied']);
  // El papel y el estado no se cuelan por la edición.
  await post(admin, api, { name: 'Alumna Nueva', email: 'alumna@example.com', role: 'superadmin', status: 'suspended' });
  assert.deepEqual({ ...sql('SELECT role, status FROM users WHERE id = ?', student.id)[0] }, { role: 'student', status: 'active' });
});

test('suspend, restore, deactivate and activate', async () => {
  const person = await signUp('estado@example.com');
  const path = `/api/admin/users/${person.id}/status`;
  for (const status of ['suspended', 'active', 'inactive', 'active']) {
    assert.equal((await post(admin, path, { status })).status, 200, status);
    assert.equal(sql('SELECT status FROM users WHERE id = ?', person.id)[0].status, status);
    assert.equal((await login(person.email)).status, status === 'active' ? 200 : 403);
  }
  assert.equal((await call('/api/me', { cookie: person.cookie })).data.user, null);
  assert.equal(audited('user.status', person.id).length, 4);
  assert.equal((await post(admin, path, { status: 'borrado' })).status, 400);
  assert.equal((await post(admin, `/api/admin/users/${admin.id}/status`, { status: 'inactive' })).status, 409);
  assert.equal((await post(admin, `/api/admin/users/${boss.id}/status`, { status: 'suspended' })).status, 403);
});

test('only a superadmin changes roles, with the phrase and their own password', async () => {
  const person = await signUp('rol@example.com');
  const path = `/api/admin/users/${person.id}/role`;
  const body = { role: 'admin', confirm: 'CAMBIAR ROL', password };
  assert.equal((await post(admin, path, body)).status, 403);
  assert.equal((await post(boss, path, { role: 'admin' })).status, 400);
  assert.equal((await post(boss, path, { ...body, password: 'no-es-esta-1' })).status, 403);
  assert.equal(sql('SELECT role FROM users WHERE id = ?', person.id)[0].role, 'student');
  assert.equal((await post(boss, path, body)).status, 200);
  assert.equal(sql('SELECT role FROM users WHERE id = ?', person.id)[0].role, 'admin');
  assert.equal((await post(boss, `/api/admin/users/${boss.id}/role`, { ...body, role: 'student' })).status, 409);
  assert.deepEqual(audited('user.role', person.id), ['ok']);
});

test('the reset link is shown once and lets the person choose a password', async () => {
  const person = await signUp('recuperar@example.com');
  assert.equal((await post(admin, `/api/admin/users/${boss.id}/reset`)).status, 403);
  const made = await post(admin, `/api/admin/users/${person.id}/reset`);
  assert.equal(made.status, 200);
  const link = new URL(made.data.link);
  assert.equal(link.origin, 'https://curso.example.com');
  assert.equal(link.pathname, '/restablecer');
  const token = link.hash.slice(1);
  assert.equal((await call('/restablecer')).status, 200);
  assert.equal((await post(null, '/api/restablecer', { token, password: 'corta' })).status, 400);
  assert.equal((await post(null, '/api/restablecer', { token, password: 'clave-nueva-123' })).status, 200);
  assert.equal((await post(null, '/api/restablecer', { token, password: 'clave-nueva-456' })).status, 400);
  assert.equal((await login(person.email, 'clave-nueva-123')).status, 200);
  assert.equal((await login(person.email)).status, 401);
  assert.equal((await call('/api/me', { cookie: person.cookie })).data.user, null);
  assert.deepEqual(audited('user.reset.create', person.id), ['ok']);
  assert.deepEqual(audited('auth.password.reset', person.id), ['ok']);
  assert.ok(!JSON.stringify(sql('SELECT * FROM audit')).includes(token));
});

test('deleting needs a superadmin, the exact phrase and their password', async () => {
  const person = await signUp('borrar@example.com');
  const path = `/api/admin/users/${person.id}`;
  const body = { confirm: 'ELIMINAR borrar@example.com', password };
  assert.equal((await post(admin, path, body, 'DELETE')).status, 403);
  assert.equal((await post(boss, path, { ...body, confirm: 'ELIMINAR' }, 'DELETE')).status, 400);
  assert.equal((await post(boss, path, { ...body, password: 'no-es-esta-1' }, 'DELETE')).status, 403);
  assert.equal((await post(boss, `/api/admin/users/${boss.id}`, { confirm: 'ELIMINAR jefa@example.com', password }, 'DELETE')).status, 409);
  assert.equal((await post(boss, path, body, 'DELETE')).status, 200);
  assert.deepEqual(sql('SELECT id FROM users WHERE id = ?', person.id), []);
  assert.deepEqual(audited('user.delete', person.id), ['ok']);
  assert.equal((await call(`/admin/usuarios/${person.id}`, { cookie: boss.cookie })).status, 404);
});

test('the profile offers only what the viewer may do', async () => {
  const view = async (who, id) => (await call(`/admin/usuarios/${id}`, { cookie: who.cookie })).text;
  const asAdmin = await view(admin, student.id);
  assert.match(asAdmin, /data-reset=/);
  assert.doesNotMatch(asAdmin, /data-delete=|data-role=/);
  const asBoss = await view(boss, student.id);
  assert.match(asBoss, /data-delete=/);
  assert.match(asBoss, /data-role=/);
  assert.doesNotMatch(await view(admin, boss.id), /data-edit=|data-reset=|\/status"/);
  assert.doesNotMatch(await view(boss, boss.id), /data-delete=|data-role=|\/status"/);
});
