// Usuarios y portada del panel, directamente contra la base de datos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { createContent, seedContent } from '../src/server/content.js';
import { createUsers } from '../src/server/users.js';
import { createAudit } from '../src/server/audit.js';
import { createService } from '../src/server/service.js';
import { dashboard } from '../src/server/dashboard.js';
import { sha256, samePassword } from '../src/server/passwords.js';

const DAY = 86_400_000;
const NOW = Date.parse('2026-06-15T12:00:00Z');

function setup() {
  const db = openDatabase(':memory:');
  seedContent(db);
  const clock = { now: NOW };
  const users = createUsers(db, { now: () => clock.now });
  const add = (name, email, { role = 'student', status = 'active', at = NOW, login = null } = {}) => Number(db.prepare(
    'INSERT INTO users (name, email, password, created_at, role, status, last_login_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(name, email, 'sal:hash', at, role, status, login).lastInsertRowid);
  const boss = add('Jefa Ruiz', 'jefa@example.com', { role: 'superadmin', at: NOW - 400 * DAY });
  const admin = add('Admin Uno', 'admin@example.com', { role: 'admin', at: NOW - 100 * DAY });
  const ana = add('Ána Pérez', 'ana@example.com', { at: Date.parse('2026-03-10T23:30:00Z') });
  const beto = add('Beto Gil', 'beto@correo.org', { status: 'suspended', at: Date.parse('2026-05-01T00:00:00Z') });
  return { db, users, clock, add, boss: users.get(boss), admin: users.get(admin), ana, beto };
}

const query = (changes = {}) => ({ sort: 'name', dir: 'asc', limit: 25, offset: 0, ...changes });
const status = (code) => (error) => error.status === code;

test('the list filters by name, email, status, role and registration date, sorts and pages', () => {
  const { users, ana, beto } = setup();
  const ids = (filters, q) => users.list(filters, query(q)).rows.map((u) => u.id);
  assert.deepEqual(ids({ name: 'ana per' }), [ana]);
  assert.deepEqual(ids({ email: 'CORREO.ORG' }), [beto]);
  assert.deepEqual(ids({ status: 'suspended' }), [beto]);
  assert.equal(users.list({ role: 'superadmin' }, query()).total, 1);
  assert.deepEqual(ids({ from: '2026-03-10', to: '2026-03-10' }), [ana]);
  assert.equal(users.list({ from: 'ayer', to: '' }, query()).total, 4);
  const page = users.list({}, query({ sort: 'created_at', dir: 'desc', limit: 2, offset: 2 }));
  assert.equal(page.total, 4);
  assert.equal(page.rows.length, 2);
  assert.equal(page.rows[1].email, 'jefa@example.com');
  assert.equal('password' in page.rows[0], false);
});

test('editing validates, refuses duplicates and never lets an admin touch another administrator', () => {
  const { users, admin, boss, ana } = setup();
  const changed = users.update(admin, ana, { name: '  Ana   María ', email: ' ANA@Nuevo.com ' });
  assert.deepEqual([changed.name, changed.email], ['Ana María', 'ana@nuevo.com']);
  assert.throws(() => users.update(admin, ana, { name: 'A', email: 'ana@nuevo.com' }), status(400));
  assert.throws(() => users.update(admin, ana, { name: 'Ana <b>', email: 'ana@nuevo.com' }), status(400));
  assert.throws(() => users.update(admin, ana, { name: 'Ana', email: 'sin-arroba' }), status(400));
  assert.throws(() => users.update(admin, ana, { name: 'Ana', email: 'beto@correo.org' }), status(409));
  assert.throws(() => users.update(admin, boss.id, { name: 'Otra', email: 'x@example.com' }), status(403));
  assert.throws(() => users.update({ id: ana, role: 'student' }, ana, { name: 'Otra', email: 'x@example.com' }), status(403));
  assert.throws(() => users.update(admin, 999, { name: 'Otra', email: 'x@example.com' }), status(404));
  // La propia cuenta sí.
  assert.equal(users.update(admin, admin.id, { name: 'Admin Dos', email: admin.email }).name, 'Admin Dos');
});

test('a reset link is stored hashed, lasts an hour and works once', () => {
  const { db, users, clock, admin, ana } = setup();
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('ficha', ana, NOW + DAY);
  const first = users.createReset(admin, ana);
  const { token, expiresAt } = users.createReset(admin, ana);
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.equal(expiresAt, NOW + 3_600_000);
  const rows = db.prepare('SELECT token_hash FROM password_resets').all();
  assert.deepEqual(rows.map((r) => r.token_hash), [sha256(token)]);
  assert.throws(() => users.useReset(first.token, 'clave-nueva-123'), status(400));
  assert.throws(() => users.useReset(token, 'corta'), status(400));
  assert.equal(users.useReset(token, 'clave-nueva-123').id, ana);
  assert.equal(samePassword('clave-nueva-123', db.prepare('SELECT password FROM users WHERE id = ?').get(ana).password), true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
  assert.throws(() => users.useReset(token, 'otra-clave-1234'), status(400));

  const late = users.createReset(admin, ana).token;
  clock.now += 3_600_001;
  assert.throws(() => users.useReset(late, 'otra-clave-1234'), status(400));
});

test('a reset link dies when it could be used to escalate or the account changes', () => {
  const { users, admin, boss, add, ana, beto } = setup();
  const link = () => users.createReset(admin, ana).token;
  const dead = (token) => assert.throws(() => users.useReset(token, 'clave-nueva-123'), status(400));
  assert.throws(() => users.createReset(admin, boss.id), status(403));
  assert.throws(() => users.createReset(admin, beto), status(409));

  let token = link();
  users.setRole(boss, ana, 'admin');
  dead(token);
  users.setRole(boss, ana, 'student');

  token = link();
  users.setStatus(admin, ana, 'suspended');
  users.setStatus(admin, ana, 'active');
  dead(token);

  token = link();
  users.update(admin, ana, { name: 'Ana Pérez', email: 'otra@example.com' });
  dead(token);

  // Quien creó el enlace deja de ser administrador.
  token = link();
  users.setRole(boss, admin.id, 'student');
  dead(token);
  const other = users.get(add('Admin Tres', 'tres@example.com', { role: 'admin' }));
  const last = users.createReset(other, ana).token;
  users.remove(boss, other.id);
  dead(last);
});

test('courses, grades, attempts, certificates and history of one account', () => {
  const { db, users, admin, ana, beto } = setup();
  const audit = createAudit(db, { now: () => NOW });
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  run('INSERT INTO completions VALUES (?, ?, ?)', ana, 'fase-1/leccion-1', NOW - DAY);
  const attempt = (id, kind, target, score, passed) =>
    run('INSERT INTO attempts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, ana, kind, target, '[]', NOW - 100, NOW - 50, score, passed);
  attempt('a', 'quiz', 'fase-1/leccion-1', 40, 0);
  attempt('b', 'quiz', 'fase-1/leccion-1', 100, 1);
  attempt('d', 'quiz', 'fase-1/leccion-1', 20, 0);
  attempt('c', 'exam', 'inicio', 85, 1);
  run('INSERT INTO certificates VALUES (?, ?, 1, ?, ?, ?, 3, 1, NULL)', 'CS-1', ana, 'Ana', NOW, 'Curso C#');
  audit.record({ actor: admin, action: 'user.edit', target: `user:${ana}` });
  audit.record({ actor: users.get(ana), action: 'auth.password.reset', target: `user:${ana}` });
  audit.record({ actor: admin, action: 'user.edit', target: `user:${beto}` });

  const { courses, attempts, certificates } = users.learning(ana);
  assert.equal(courses.length, 1);
  assert.equal(courses[0].completed, 1);
  assert.ok(courses[0].total > 1);
  assert.equal(courses[0].modules[0].examBest, 85);
  const quiz = courses[0].grades.find((g) => g.kind === 'quiz');
  assert.deepEqual([quiz.attempts, quiz.best, quiz.passed], [3, 100, true]);
  assert.equal(attempts.length, 4);
  assert.ok(attempts.every((a) => a.label && a.label !== a.target));
  assert.equal(certificates[0].code, 'CS-1');
  assert.deepEqual(users.learning(beto).courses, []);

  const history = users.history(ana, audit);
  const actions = history.map((e) => e.action);
  assert.equal(actions.filter((a) => a === 'user.edit').length, 1);
  assert.equal(actions.filter((a) => a === 'auth.password.reset').length, 1);
  for (const expected of ['Registro', 'Lección completada', 'Evaluación enviada', 'Certificado emitido']) assert.ok(actions.includes(expected), expected);
  // Sin permiso de auditoría no se mezclan sus entradas.
  assert.ok(!users.history(ana).some((e) => e.action === 'user.edit'));
});

test('the dashboard counts accounts, content, completions, activity and backups', () => {
  const { db, admin, ana } = setup();
  const content = createContent(db);
  content.createCourse({ title: 'Borrador', slug: 'borrador' });
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  run('INSERT INTO completions VALUES (?, ?, ?)', ana, 'fase-1/leccion-1', NOW - DAY);
  run('INSERT INTO certificates VALUES (?, ?, 1, ?, ?, ?, 3, 1, NULL)', 'CS-1', ana, 'Ana', NOW, 'Curso C#');
  run('INSERT INTO certificates VALUES (?, ?, 1, ?, ?, ?, 3, 1, ?)', 'CS-2', admin.id, 'Admin', NOW, 'Curso C#', NOW);
  run("INSERT INTO jobs (type, status, created_at, started_at, finished_at) VALUES ('export', 'done', 1, 1, 2)");
  run("INSERT INTO jobs (type, status, message, created_at, started_at, finished_at) VALUES ('backup.create', 'failed', 'Disco lleno', ?, ?, ?)", NOW, NOW, NOW + 5000);
  createAudit(db, { now: () => NOW }).record({ actor: admin, action: 'user.edit', target: `user:${ana}` });
  createService(db, { now: () => NOW }).register({ name: 'Nueva Persona', email: 'nueva@example.com', password: 'clave-segura-1' });

  const view = dashboard(db, { now: NOW, audit: true, backups: true });
  assert.deepEqual(view.users, { total: 5, active: 4, inactive: 0, suspended: 1, recent: 1 });
  assert.deepEqual(view.courses, { total: 2, published: 1, unpublished: 1 });
  assert.ok(view.lessons.total >= view.lessons.published && view.lessons.published > 0);
  const e = view.evaluations;
  assert.equal(e.total, e.quizzes + e.exercises + e.exams);
  assert.equal(e.exams, 8);
  assert.equal(view.completedCourses, 1);
  assert.deepEqual(view.certificates, { valid: 1, revoked: 1 });
  assert.equal(view.months.length, 12);
  assert.equal(view.months.at(-1).label, '2026-06');
  assert.equal(view.months.at(-1).total, 5);
  assert.equal(view.days.length, 30);
  assert.equal(view.days.at(-2).actions, 1);
  assert.equal(view.days.at(-2).people, 1);
  assert.ok(view.recent.some((item) => item.text.includes('user.edit')));
  assert.equal(view.backups.length, 1);
  assert.deepEqual([view.backups[0].type, view.backups[0].status, view.backups[0].message], ['backup.create', 'failed', 'Disco lleno']);
  const limited = dashboard(db, { now: NOW });
  assert.equal(limited.backups, null);
  assert.ok(!limited.recent.some((item) => item.text.includes('user.edit')));
});
