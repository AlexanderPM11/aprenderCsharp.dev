// Lo que no puede cambiar ni repetirse: certificados emitidos, ids de cuenta y claves de lección.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as database from '../src/server/db.js';
import { createService } from '../src/server/service.js';
import { seedContent, createContent } from '../src/server/content.js';
import { COURSE, LESSONS } from './helpers/seed.js';

const { openDatabase, migrate } = database;

function withFile(run) {
  const folder = mkdtempSync(join(tmpdir(), 'curso-retencion-'));
  try {
    run(join(folder, 'x.db'));
  } finally {
    // Si la prueba falla con la base abierta, Windows no deja borrarla: que no tape el fallo real.
    try { rmSync(folder, { recursive: true, force: true }); } catch { /* queda en la carpeta temporal */ }
  }
}

/** Base anterior al panel con dos cuentas; la segunda tiene sesión, avance y certificado. */
function baseline(path) {
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, password TEXT NOT NULL, created_at INTEGER NOT NULL);
    CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
    CREATE TABLE attempts (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, target TEXT NOT NULL, items TEXT NOT NULL, created_at INTEGER NOT NULL, submitted_at INTEGER, score INTEGER, passed INTEGER);
    CREATE TABLE completions (user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL, completed_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id));
    CREATE TABLE certificates (code TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, issued_at INTEGER NOT NULL);
    INSERT INTO users VALUES (1, 'uno@example.com', 'Uno', 'sal:hash', 1), (2, 'dos@example.com', 'Dos', 'sal:hash', 2);
    INSERT INTO sessions VALUES ('ficha', 2, 99);
    INSERT INTO attempts VALUES ('a1', 2, 'exam', '1', '[]', 1, 2, 90, 1);
    INSERT INTO completions VALUES (2, 'fase-1/leccion-1', 5);
    INSERT INTO certificates VALUES ('CS-AAAA-BBBB-CCCC', 2, 'Dos', 9);
  `);
  db.close();
}

/** Una base en la versión 2, tal como la dejó la primera entrega del panel. */
function version2(path, fill) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON');
  migrate(db, 2);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 2);
  seedContent(db);
  fill(db);
  db.close();
}

const frozen = { course: COURSE.title, lessons: 35, exams: 5 };
const snapshot = ({ course, lessons, exams }) => ({ course, lessons, exams });

function assertFrozen(db) {
  const content = createContent(db);
  const service = createService(db);
  assert.deepEqual(snapshot(service.verify('CS-AAAA-BBBB-CCCC')), frozen);
  content.setLessonStatus(content.getCourse(1).modules[0].lessons[0].id, 'draft');
  content.updateCourse(1, { title: 'Otro nombre' });
  assert.deepEqual(snapshot(service.verify('CS-AAAA-BBBB-CCCC')), frozen);
  content.setCourseStatus(1, 'draft');
  assert.deepEqual(snapshot(service.verify('CS-AAAA-BBBB-CCCC')), frozen);
}

test('certificates from before the panel keep what the course was', () => withFile((path) => {
  baseline(path);
  const db = openDatabase(path);
  seedContent(db);
  assertFrozen(db);
  db.close();
}));

test('also when the database is migrated first and seeded on a later start', () => withFile((path) => {
  baseline(path);
  openDatabase(path).close();
  const db = openDatabase(path);
  seedContent(db);
  assertFrozen(db);
  db.close();
}));

test('a version 2 database gets its empty certificate data frozen by the new migration', () => withFile((path) => {
  version2(path, (db) => db.exec(`
    INSERT INTO users (id, email, name, password, created_at) VALUES (1, 'a@b.co', 'Ana', 'x', 1);
    INSERT INTO certificates (code, user_id, name, issued_at) VALUES ('CS-AAAA-BBBB-CCCC', 1, 'Ana', 9);`));
  const db = openDatabase(path);
  assertFrozen(db);
  db.close();
}));

const register = (service, email) => service.register({ name: 'Ana Pérez', email, password: 'clave-segura-1' }).user.id;

test('account ids are never reused, and the rebuild keeps data and foreign keys', () => withFile((path) => {
  baseline(path);
  const db = openDatabase(path);
  seedContent(db);
  const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
  assert.deepEqual(['users', 'sessions', 'attempts', 'completions', 'certificates'].map(count), [2, 1, 1, 1, 1]);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), []);
  assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
  db.prepare('DELETE FROM users WHERE id = 2').run();
  assert.deepEqual(['sessions', 'attempts', 'completions', 'certificates'].map(count), [0, 0, 0, 0]);
  assert.equal(register(createService(db), 'tres@example.com'), 3);
  db.close();
}));

test('ids already deleted in version 2 but still referenced are not handed out again', () => withFile((path) => {
  version2(path, (db) => db.exec(`
    INSERT INTO users (id, email, name, password, created_at) VALUES (1, 'a@b.co', 'Ana', 'x', 1);
    INSERT INTO jobs (type, status, created_by, created_at) VALUES ('t', 'done', 4, 1);
    INSERT INTO audit (id, at, actor_id, action, target, result, prev_hash, hash) VALUES (1, 1, 7, 'x', 'user:9', 'ok', '', 'h');`));
  const db = openDatabase(path);
  assert.equal(register(createService(db), 'nueva@example.com'), 10);
  db.close();
}));

const rejects = (action) => assert.throws(action, (error) => error.status === 409);
const lessonData = { title: 'Nueva', short: 'Nueva' };

test('the key of a deleted lesson or module is never used again', () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const [first, second] = content.getCourse(1).modules;
  content.deleteLesson(first.lessons[0].id);
  rejects(() => content.createLesson(first.id, { ...lessonData, slug: 'leccion-1' }));
  assert.ok(content.createLesson(first.id, { ...lessonData, slug: 'leccion-nueva' }));
  content.deleteModule(second.id);
  const again = content.createModule(1, { slug: second.slug, title: 'Otra vez' });
  rejects(() => content.createLesson(again, { ...lessonData, slug: 'leccion-1' }));
  // Las claves sembradas que siguen vivas no cambian.
  assert.ok(content.publishedLesson(LESSONS[1].key));
  db.close();
});

test('keys that only survive in progress of a version 2 database are retired too', () => withFile((path) => {
  version2(path, (db) => db.exec(`
    INSERT INTO users (id, email, name, password, created_at) VALUES (1, 'a@b.co', 'Ana', 'x', 1);
    INSERT INTO completions VALUES (1, 'fase-1/borrada', 1);
    INSERT INTO attempts VALUES ('a1', 1, 'quiz', 'fase-1/intentada', '[]', 1, 2, 90, 1);`));
  const db = openDatabase(path);
  const content = createContent(db);
  for (const slug of ['borrada', 'intentada']) rejects(() => content.createLesson(1, { ...lessonData, slug }));
  db.close();
}));

test('a restore can keep the id counters from going backwards', () => {
  const current = openDatabase(':memory:');
  const restored = openDatabase(':memory:');
  seedContent(current);
  seedContent(restored);
  const service = createService(current);
  register(service, 'uno@example.com');
  register(service, 'dos@example.com');
  const content = createContent(current);
  content.deleteLesson(content.createLesson(content.getCourse(1).modules[0].id, { ...lessonData, slug: 'efimera' }));
  database.keepIdentifiers(restored, database.readIdentifiers(current));
  assert.equal(register(createService(restored), 'tres@example.com'), 3);
  const other = createContent(restored);
  rejects(() => other.createLesson(other.getCourse(1).modules[0].id, { ...lessonData, slug: 'efimera' }));
});
