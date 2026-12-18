// Unidad: cuentas en el servicio (scrypt, sesiones, cambio de contraseña, recuperación) y migración 5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDatabase, migrate, SCHEMA_VERSION } from '../src/server/db.js';
import { seedContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { createUsers } from '../src/server/users.js';
import { createAudit } from '../src/server/audit.js';
import { createRecovery, FORGOT_MESSAGE } from '../src/server/recovery.js';

const DAY = 86_400_000;
const password = 'clave-segura-1';

function setup() {
  const db = openDatabase(':memory:');
  seedContent(db);
  const clock = { now: 1_000_000 };
  const service = createService(db, { now: () => clock.now, cooldownMs: 0 });
  const users = createUsers(db, { now: () => clock.now });
  const audit = createAudit(db, { now: () => clock.now });
  return { db, clock, service, users, audit };
}

test('register applies the server policy and stores a versioned scrypt hash', () => {
  const { db, service } = setup();
  for (const bad of ['1234567890', 'aaaaaaaaaaaa', 'mi-ana.perez-1', 'clave-perez-1']) {
    assert.throws(() => service.register({ name: 'Ana Pérez', email: 'ana.perez@example.com', password: bad }),
      (error) => error.status === 400, bad);
  }
  const { user } = service.register({ name: 'Ana Pérez', email: 'ana.perez@example.com', password });
  assert.equal(user.role, 'student');
  const row = db.prepare('SELECT password FROM users WHERE id = ?').get(user.id);
  assert.match(row.password, /^scrypt\$65536\$8\$1\$/);
});

test('a legacy password hash is upgraded transparently after a successful login', () => {
  const { db, service } = setup();
  const salt = 'sal-vieja';
  const legacy = `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
  db.prepare("INSERT INTO users (email, name, password, created_at) VALUES (?, ?, ?, ?)")
    .run('vieja@example.com', 'Ana Pérez', legacy, 1);
  assert.throws(() => service.login({ email: 'vieja@example.com', password: 'otra-clave-99' }),
    (error) => error.status === 401);
  assert.equal(db.prepare('SELECT password FROM users WHERE email = ?').get('vieja@example.com').password, legacy,
    'un fallo no toca la contraseña');
  const { token } = service.login({ email: 'vieja@example.com', password });
  assert.ok(service.userByToken(token));
  const upgraded = db.prepare('SELECT password FROM users WHERE email = ?').get('vieja@example.com').password;
  assert.match(upgraded, /^scrypt\$65536\$8\$1\$/);
  assert.ok(service.login({ email: 'vieja@example.com', password }).token, 'sigue funcionando tras actualizar');
});

test('at most 10 active sessions per account: the oldest are dropped', () => {
  const { db, service } = setup();
  const { user } = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password });
  const tokens = [];
  for (let i = 0; i < 12; i++) {
    tokens.push(service.login({ email: 'ana@example.com', password }).token);
    db.prepare('UPDATE sessions SET expires_at = expires_at').run();
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(user.id).n, 10);
  assert.equal(service.userByToken(tokens[0]), null);
  assert.equal(service.userByToken(tokens[1]), null);
  for (const token of tokens.slice(2)) assert.equal(service.userByToken(token).id, user.id);

  // Una sesión caducada no vale.
  const latest = db.prepare('SELECT token_hash FROM sessions WHERE user_id = ? ORDER BY rowid DESC LIMIT 1').get(user.id).token_hash;
  db.prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?').run(1_000_000 - 1, latest);
  assert.equal(service.userByToken(tokens[11]), null);
});

test('changing the password verifies the current one, applies the policy and closes other sessions', () => {
  const { service, db } = setup();
  service.register({ name: 'Ana Pérez', email: 'ana@example.com', password });
  const first = service.login({ email: 'ana@example.com', password }).token;
  const second = service.login({ email: 'ana@example.com', password }).token;
  const id = service.userByToken(second).id;
  assert.throws(() => service.changePassword(id, 'no-es-esta-1', 'clave-nueva-123'), (error) => error.status === 403);
  assert.throws(() => service.changePassword(id, password, '1234567890'), (error) => error.status === 400);
  assert.throws(() => service.changePassword(id, password, password), (error) => error.status === 400);
  service.changePassword(id, password, 'clave-nueva-123');
  assert.throws(() => service.login({ email: 'ana@example.com', password }), (error) => error.status === 401);
  const fresh = service.login({ email: 'ana@example.com', password: 'clave-nueva-123' }).token;
  // revokeOtherSessions conserva la ficha que se pasa.
  service.revokeOtherSessions(id, fresh);
  assert.equal(service.userByToken(fresh).id, id);
  assert.equal(service.userByToken(first), null);
  assert.equal(service.userByToken(second), null);
  service.endAllSessions(id);
  assert.equal(service.userByToken(fresh), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(id).n, 0);
});

test('self-service recovery: neutral, single use, one active token, expiry, policy and session revocation', async () => {
  const { db, clock, service, users, audit } = setup();
  const { user } = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password });
  const sent = [];
  const mailer = { enabled: true, sendTo: async (message) => { sent.push(message); } };
  const recovery = createRecovery({ users, mailer, audit, siteUrl: () => 'https://curso.example.com' });

  // Correo inexistente o cuenta suspendida: ni correo ni enlace.
  assert.equal(await recovery.request('nadie@example.com', 'http://localhost:4550'), false);
  db.prepare("UPDATE users SET status = 'suspended' WHERE id = ?").run(user.id);
  assert.equal(await recovery.request('ana@example.com', 'http://localhost:4550'), false);
  assert.equal(sent.length, 0);
  db.prepare("UPDATE users SET status = 'active' WHERE id = ?").run(user.id);
  // El mensaje público es siempre el mismo.
  assert.equal(FORGOT_MESSAGE, 'Si ese correo tiene una cuenta, te enviamos un enlace para elegir una contraseña nueva. Caduca en 1 hora.');

  // Cuenta activa: un correo con el enlace; el token solo se guarda como resumen y sin creador.
  assert.equal(await recovery.request('ana@example.com', 'http://localhost:4550'), true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'ana@example.com');
  assert.match(sent[0].subject, /contraseña nueva/);
  const link = sent[0].text.match(/https:\/\/curso\.example\.com\/restablecer#([0-9a-f]{64})/);
  assert.ok(link, sent[0].text);
  const token = link[1];
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM password_resets').all()).includes(token));
  const row = db.prepare('SELECT * FROM password_resets').get();
  assert.equal(row.created_by, null);
  assert.equal(row.expires_at, clock.now + 3_600_000);

  // Pedir otro enlace anula el anterior (solo queda uno activo).
  assert.equal(await recovery.request('ana@example.com', 'http://localhost:4550'), true);
  const token2 = sent[1].text.match(/restablecer#([0-9a-f]{64})/)[1];
  assert.notEqual(token, token2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM password_resets').get().n, 1);
  assert.throws(() => users.useReset(token, 'clave-nueva-123'), (error) => error.status === 400);

  // La política también se aplica aquí; el fallo no consume el enlace.
  assert.throws(() => users.useReset(token2, '1234567890'), (error) => error.status === 400);
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('ficha-previa', user.id, clock.now + DAY);
  assert.equal(users.useReset(token2, 'clave-nueva-123').id, user.id);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE user_id = ?').get(user.id).n, 0);
  assert.throws(() => users.useReset(token2, 'otra-clave-456'), (error) => error.status === 400);
  assert.ok(service.login({ email: 'ana@example.com', password: 'clave-nueva-123' }).token);

  // Caducidad: una hora después ya no vale.
  await recovery.request('ana@example.com', 'http://localhost:4550');
  const token3 = sent[2].text.match(/restablecer#([0-9a-f]{64})/)[1];
  clock.now += 3_600_001;
  assert.throws(() => users.useReset(token3, 'otra-clave-456'), (error) => error.status === 400);

  assert.ok(audit.list({ action: 'auth.password.forgot' }).total >= 4);
});

test('self-service recovery does nothing when mail is disabled', async () => {
  const { db, service, users } = setup();
  service.register({ name: 'Ana Pérez', email: 'ana@example.com', password });
  const recovery = createRecovery({ users, mailer: { enabled: false }, audit: null });
  assert.equal(await recovery.request('ana@example.com', 'http://localhost:4550'), false);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM password_resets').get().n, 0);
});

test('migrations add indexes, levels, projects, content history, interviews and lesson creation dates', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'curso-migra-'));
  t.after(() => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const path = join(folder, 'course.db');
  const old = new DatabaseSync(path);
  old.exec('PRAGMA foreign_keys = ON');
  migrate(old, 4);
  old.prepare("INSERT INTO users (id, email, name, password, created_at) VALUES (5, 'ana@example.com', 'Ana', 'sal:hash', 10)").run();
  old.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run('ficha', 5, 99_999);
  old.prepare('INSERT INTO password_resets (token_hash, user_id, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?)')
    .run('resumen', 5, null, 10, 99_999);
  old.close();

  const db = openDatabase(path);
  assert.equal(SCHEMA_VERSION, 9);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM users WHERE email = 'ana@example.com'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sessions WHERE token_hash = 'ficha'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM password_resets WHERE token_hash = 'resumen'").get().n, 1);
  const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((r) => r.name);
  for (const name of ['sessions_by_user', 'password_resets_by_user']) {
    assert.ok(indexes.includes(name), name);
  }
  const lessonColumns = db.prepare('PRAGMA table_info(lessons)').all().map((r) => r.name);
  const moduleColumns = db.prepare('PRAGMA table_info(modules)').all().map((r) => r.name);
  assert.ok(lessonColumns.includes('level'));
  assert.ok(lessonColumns.includes('created_at'));
  assert.ok(moduleColumns.includes('project'));
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'content_migrations'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name = 'interview_attempts'").get().n, 1);
  const interviewColumns = db.prepare('PRAGMA table_info(interview_attempts)').all().map((r) => r.name);
  for (const name of ['evaluation_source', 'verified', 'expires_at', 'abandoned_at', 'expired_at']) assert.ok(interviewColumns.includes(name), name);
  // Volver a abrir no repite la migración.
  db.close();
  const again = openDatabase(path);
  assert.equal(again.prepare('PRAGMA user_version').get().user_version, 9);
  again.close();
});
