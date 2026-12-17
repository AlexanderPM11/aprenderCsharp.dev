// Cimientos del panel: migraciones, roles y estados, permisos, auditoría, ajustes y tareas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { openDatabase, openReloadable, SCHEMA_VERSION } from '../src/server/db.js';
import { createService } from '../src/server/service.js';
import { seedContent } from '../src/server/content.js';
import { can, PERMISSIONS } from '../src/server/permissions.js';
import { createUsers } from '../src/server/users.js';
import { createAudit } from '../src/server/audit.js';
import { createSettings } from '../src/server/settings.js';
import { createJobs } from '../src/server/jobs.js';
import { root } from './helpers/server.js';

const temp = () => mkdtempSync(join(tmpdir(), 'curso-base-'));
const clean = (folder) => rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });

/** La base tal como la creaba la versión anterior, con una cuenta, avance y certificado. */
function legacy(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
    CREATE TABLE attempts (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, target TEXT NOT NULL, items TEXT NOT NULL, created_at INTEGER NOT NULL, submitted_at INTEGER, score INTEGER, passed INTEGER);
    CREATE TABLE completions (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL, completed_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id));
    CREATE TABLE certificates (code TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, issued_at INTEGER NOT NULL);
    INSERT INTO users VALUES (7, 'ana@example.com', 'Ana Pérez', 'sal:hash', 1000);
    INSERT INTO attempts VALUES ('a1', 7, 'exam', '1', '[]', 1, 2, 90, 1);
    INSERT INTO completions VALUES (7, 'fase-1/leccion-1', 5);
    INSERT INTO certificates VALUES ('CS-AAAA-BBBB-CCCC', 7, 'Ana Pérez', 9);
  `);
  db.close();
}

test('an existing database is upgraded without losing accounts or progress', () => {
  const folder = temp();
  const path = join(folder, 'old.db');
  legacy(path);
  const db = openDatabase(path);
  seedContent(db);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, SCHEMA_VERSION);
  const user = db.prepare('SELECT * FROM users WHERE id = 7').get();
  assert.deepEqual([user.email, user.role, user.status, user.password], ['ana@example.com', 'student', 'active', 'sal:hash']);
  const service = createService(db);
  const progress = service.progress(7);
  assert.deepEqual(progress.lessons, ['fase-1/leccion-1']);
  assert.equal(progress.exams['1'], 90);
  assert.equal(progress.certificate.code, 'CS-AAAA-BBBB-CCCC');
  assert.equal(service.verify('CS-AAAA-BBBB-CCCC').name, 'Ana Pérez');
  db.close();
  // Abrir otra vez no repite nada.
  openDatabase(path).close();
  clean(folder);
});

test('a database from a newer version is refused', () => {
  const folder = temp();
  const path = join(folder, 'new.db');
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA user_version = ${SCHEMA_VERSION + 1}`);
  db.close();
  assert.throws(() => openDatabase(path), /más nueva/);
  clean(folder);
});

test('permissions: only the superadmin holds the dangerous ones', () => {
  for (const name of ['users.roles', 'users.delete', 'users.bulk', 'backups.download', 'backups.import', 'backups.restore', 'settings.security', 'data.import']) {
    assert.ok(PERMISSIONS.superadmin.includes(name), name);
    assert.ok(!PERMISSIONS.admin.includes(name), name);
  }
  assert.ok(can({ role: 'admin' }, 'admin.access'));
  assert.ok(!can({ role: 'student' }, 'admin.access'));
  assert.ok(!can(null, 'admin.access'));
  assert.ok(!can({ role: '__proto__' }, 'admin.access'));
});

const world = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const service = createService(db);
  const add = (email, role = 'student') => {
    const { user, token } = service.register({ name: 'Ana Pérez', email, password: 'clave-segura-1' });
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, user.id);
    return { id: user.id, role, token };
  };
  return { db, service, users: createUsers(db), add };
};
const rejects = (action, status) => assert.throws(action, (error) => error.status === status);

test('an inactive or suspended account cannot log in and its sessions end', () => {
  const { service, users, add } = world();
  const boss = add('boss@example.com', 'superadmin');
  for (const status of ['inactive', 'suspended']) {
    const ana = add(`${status}@example.com`);
    users.setStatus(boss, ana.id, status);
    assert.equal(service.userByToken(ana.token), null);
    rejects(() => service.login({ email: `${status}@example.com`, password: 'clave-segura-1' }), 403);
    // Con la contraseña mal no se revela el estado.
    rejects(() => service.login({ email: `${status}@example.com`, password: 'otra-clave-99' }), 401);
    users.setStatus(boss, ana.id, 'active');
    assert.ok(service.login({ email: `${status}@example.com`, password: 'clave-segura-1' }).token);
    // La sesión antigua no revive.
    assert.equal(service.userByToken(ana.token), null);
  }
  rejects(() => users.setStatus(boss, 999, 'active'), 404);
  rejects(() => users.setStatus(boss, boss.id, 'borrado'), 400);
});

test('nobody acts against themselves, the last superadmin or a higher role', () => {
  const { users, add, db } = world();
  const boss = add('boss@example.com', 'superadmin');
  const admin = add('admin@example.com', 'admin');
  const ana = add('ana@example.com');
  rejects(() => users.setStatus(boss, boss.id, 'suspended'), 409);
  rejects(() => users.setRole(boss, boss.id, 'admin'), 409);
  rejects(() => users.remove(boss, boss.id), 409);
  // Un administrador no toca a otro administrador ni a un superadministrador, ni cambia roles.
  rejects(() => users.setStatus(admin, boss.id, 'suspended'), 403);
  rejects(() => users.assertCanManage(admin, boss.id), 403);
  rejects(() => users.setRole(admin, ana.id, 'admin'), 403);
  rejects(() => users.remove(admin, ana.id), 403);
  // El último superadministrador activo se conserva aunque lo pida otro.
  const other = { id: 9999, role: 'superadmin' };
  rejects(() => users.setRole(other, boss.id, 'student'), 409);
  rejects(() => users.setStatus(other, boss.id, 'inactive'), 409);
  rejects(() => users.remove(other, boss.id), 409);
  users.setRole(boss, admin.id, 'superadmin');
  users.setRole({ id: admin.id, role: 'superadmin' }, boss.id, 'admin');
  assert.equal(db.prepare('SELECT role FROM users WHERE id = ?').get(boss.id).role, 'admin');
  users.remove({ id: admin.id, role: 'superadmin' }, ana.id);
  assert.equal(db.prepare('SELECT 1 FROM users WHERE id = ?').get(ana.id), undefined);
});

test('registration can be closed from the settings', () => {
  const { service, db } = world();
  createSettings(db).set('access.registrationOpen', false);
  rejects(() => service.register({ name: 'Ana', email: 'a@b.co', password: 'clave-segura-1' }), 403);
});

test('audit entries cannot be modified, deleted or replaced, and the chain is verifiable', () => {
  const db = openDatabase(':memory:');
  const audit = createAudit(db);
  audit.record({ actor: { id: 1, email: 'a@b.co' }, action: 'auth.login', ip: '::1' });
  audit.record({ actor: { email: 'cli' }, action: 'user.role', target: 'user:2', detail: { role: 'admin' } });
  assert.deepEqual(audit.verify(), { ok: true, entries: 2 });
  assert.throws(() => db.exec("UPDATE audit SET action = 'x'"), /auditoría/);
  assert.throws(() => db.exec('DELETE FROM audit'), /auditoría/);
  assert.throws(() => db.exec("INSERT OR REPLACE INTO audit (id, at, action, result, prev_hash, hash) VALUES (1, 0, 'x', 'ok', '', '')"), /auditoría/);
  // Si alguien quita las defensas y altera una fila, la cadena lo delata.
  db.exec("DROP TRIGGER audit_no_update; UPDATE audit SET action = 'falso' WHERE id = 1");
  assert.deepEqual(audit.verify(), { ok: false, entries: 2, brokenAt: 1 });
});

test('audit list filters and paginates, and entries from another database can be merged', () => {
  const a = createAudit(openDatabase(':memory:'));
  const b = createAudit(openDatabase(':memory:'));
  a.record({ action: 'auth.login', actor: { id: 1, email: 'uno@b.co' } });
  b.record({ action: 'auth.login', actor: { id: 1, email: 'uno@b.co' } });
  a.record({ action: 'backup.restore', actor: { id: 1, email: 'uno@b.co' }, result: 'error' });
  assert.equal(a.list({ q: 'restore' }).total, 1);
  assert.equal(a.list({ result: 'error' }).rows[0].action, 'backup.restore');
  assert.equal(a.list({ limit: 1 }).rows.length, 1);
  b.merge(a.all());
  assert.ok(b.verify().ok);
  assert.equal(b.list({ q: 'restore' }).total, 1);
  const size = b.all().length;
  b.merge(a.all());
  assert.equal(b.all().length, size);
});

test('settings are typed, have defaults and reject unknown keys', () => {
  const settings = createSettings(openDatabase(':memory:'));
  assert.equal(settings.get('site.name'), 'Aprende C#');
  settings.set('site.name', '  Mi academia  ');
  assert.equal(settings.get('site.name'), 'Mi academia');
  settings.set('access.sessionDays', 7);
  assert.equal(settings.all()['access.sessionDays'], 7);
  rejects(() => settings.set('access.sessionDays', 0), 400);
  rejects(() => settings.set('access.sessionDays', '7'), 400);
  rejects(() => settings.set('access.registrationOpen', 'no'), 400);
  rejects(() => settings.set('site.name', ''), 400);
  rejects(() => settings.set('smtp.password', 'x'), 400);
  rejects(() => settings.get('nada'), 400);
  settings.define('backups.keep', { type: 'integer', default: 5, min: 1, max: 100 });
  assert.equal(settings.get('backups.keep'), 5);
});

test('jobs run in the background with progress, and failures are recorded', async () => {
  const db = openDatabase(':memory:');
  const jobs = createJobs(db);
  jobs.register('suma', async ({ payload, progress }) => {
    progress(50, 'a medias');
    return { total: payload.a + payload.b };
  });
  jobs.register('rompe', async () => { throw new Error('se rompió'); });
  const good = jobs.enqueue('suma', { a: 1, b: 2 }, 1);
  const bad = jobs.enqueue('rompe');
  assert.equal(jobs.get(good).status, 'queued');
  await jobs.idle();
  assert.deepEqual([jobs.get(good).status, jobs.get(good).progress, jobs.get(good).result], ['done', 100, { total: 3 }]);
  assert.deepEqual([jobs.get(bad).status, jobs.get(bad).message], ['failed', 'se rompió']);
  assert.equal(jobs.list({ type: 'suma' }).length, 1);
  rejects(() => jobs.enqueue('desconocido'), 400);
});

test('a job found running at startup becomes failed', () => {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO jobs (type, status, created_at) VALUES ('suma', 'running', 1)").run();
  createJobs(db).recover();
  assert.equal(db.prepare('SELECT status FROM jobs').get().status, 'failed');
});

test('scheduled tasks receive the current time and one failure does not stop the rest', async () => {
  const jobs = createJobs(openDatabase(':memory:'), { now: () => 42, log: () => {} });
  const seen = [];
  jobs.schedule('mala', () => { throw new Error('x'); });
  jobs.schedule('buena', (now) => seen.push(now));
  await jobs.tick();
  assert.deepEqual(seen, [42]);
});

test('heavy work can run in a worker thread', async () => {
  const jobs = createJobs(openDatabase(':memory:'));
  const notes = [];
  const result = await jobs.inWorker(async (data, progress) => {
    progress(10, 'hilo');
    return data.n * 2;
  }, { n: 21 }, (percent, message) => notes.push([percent, message]));
  assert.equal(result, 42);
  assert.deepEqual(notes, [[10, 'hilo']]);
});

test('admin:create promotes an existing account only, and records it', () => {
  const folder = temp();
  const path = join(folder, 'cli.db');
  const env = { ...process.env, DATABASE_PATH: path, DATA_DIR: folder };
  const db = openDatabase(path);
  createService(db).register({ name: 'Ana Pérez', email: 'ana@example.com', password: 'clave-segura-1' });
  db.close();
  const missing = spawnSync(process.execPath, ['scripts/admin-create.js', 'nadie@example.com'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(missing.status, 1);
  const output = execFileSync(process.execPath, ['scripts/admin-create.js', 'ANA@example.com'], { cwd: root, env, encoding: 'utf8' });
  assert.ok(!output.includes('clave'));
  const after = openDatabase(path);
  assert.equal(after.prepare('SELECT role FROM users').get().role, 'superadmin');
  assert.equal(after.prepare('SELECT action FROM audit').get().action, 'user.role');
  after.close();
  clean(folder);
});

test('the database can be closed, replaced on disk and reopened behind the same handle', () => {
  const folder = temp();
  const path = join(folder, 'live.db');
  const db = openReloadable(path);
  const settings = createSettings(db);
  settings.set('site.name', 'Antes');
  db.exec(`VACUUM INTO '${join(folder, 'copy.db').replaceAll("'", "''")}'`);
  settings.set('site.name', 'Después');
  db.close();
  rmSync(path);
  renameSync(join(folder, 'copy.db'), path);
  db.reopen();
  assert.equal(settings.get('site.name'), 'Antes');
  db.close();
  clean(folder);
});
