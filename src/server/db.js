// Base de datos SQLite incluida en Node: un solo archivo, sin instalar nada.
// El esquema avanza con migraciones numeradas (PRAGMA user_version). Para cambiarlo,
// se AÑADE una migración al final; las ya publicadas no se editan.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const MIGRATIONS = [
  // 1: el esquema original. Las bases anteriores al panel ya lo tienen (user_version 0).
  `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    password TEXT NOT NULL, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS attempts (
    id TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL, target TEXT NOT NULL, items TEXT NOT NULL, created_at INTEGER NOT NULL,
    submitted_at INTEGER, score INTEGER, passed INTEGER);
  CREATE INDEX IF NOT EXISTS attempts_by_target ON attempts (user_id, kind, target);
  CREATE TABLE IF NOT EXISTS completions (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, lesson_id TEXT NOT NULL,
    completed_at INTEGER NOT NULL, PRIMARY KEY (user_id, lesson_id));
  CREATE TABLE IF NOT EXISTS certificates (
    code TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, issued_at INTEGER NOT NULL);
  `,
  // 2: panel de administración.
  `
  ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin', 'superadmin'));
  ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended'));
  ALTER TABLE users ADD COLUMN last_login_at INTEGER;

  CREATE TABLE password_resets (
    token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_by INTEGER, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, used_at INTEGER);

  CREATE TABLE courses (
    id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL UNIQUE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    position INTEGER NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
  CREATE TABLE modules (
    id INTEGER PRIMARY KEY AUTOINCREMENT, course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    slug TEXT NOT NULL UNIQUE, exam_key TEXT NOT NULL UNIQUE, position INTEGER NOT NULL, title TEXT NOT NULL,
    weeks TEXT NOT NULL DEFAULT '', icon TEXT NOT NULL DEFAULT 'book', description TEXT NOT NULL DEFAULT '');
  CREATE TABLE lessons (
    id INTEGER PRIMARY KEY AUTOINCREMENT, module_id INTEGER NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    key TEXT NOT NULL UNIQUE, position INTEGER NOT NULL, title TEXT NOT NULL, short TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'book',
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
    objectives TEXT NOT NULL DEFAULT '[]', explanation TEXT NOT NULL DEFAULT '', analogy TEXT NOT NULL DEFAULT '',
    definition TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', output TEXT NOT NULL DEFAULT '',
    warning TEXT NOT NULL DEFAULT '', diagram TEXT NOT NULL DEFAULT '', runnable INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL);
  CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT, scope TEXT NOT NULL CHECK (scope IN ('quiz', 'exercise', 'exam')),
    lesson_id INTEGER REFERENCES lessons(id) ON DELETE CASCADE, module_id INTEGER REFERENCES modules(id) ON DELETE CASCADE,
    position INTEGER NOT NULL, data TEXT NOT NULL,
    CHECK ((scope = 'exam') = (module_id IS NOT NULL) AND (scope = 'exam') = (lesson_id IS NULL)));
  CREATE INDEX questions_by_lesson ON questions (lesson_id);
  CREATE INDEX questions_by_module ON questions (module_id);

  -- Un certificado por persona y curso (antes: uno por persona). course_id 1 es el curso sembrado.
  CREATE TABLE certificates_new (
    code TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL, issued_at INTEGER NOT NULL,
    course_title TEXT, lesson_count INTEGER, exam_count INTEGER, revoked_at INTEGER,
    UNIQUE (user_id, course_id));
  INSERT INTO certificates_new (code, user_id, name, issued_at) SELECT code, user_id, name, issued_at FROM certificates;
  DROP TABLE certificates;
  ALTER TABLE certificates_new RENAME TO certificates;

  -- Registro de auditoría: solo se añade. Los disparadores rechazan cambiar, borrar o reemplazar.
  CREATE TABLE audit (
    id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor_id INTEGER, actor_email TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', result TEXT NOT NULL CHECK (result IN ('ok', 'denied', 'error')),
    ip TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '{}', prev_hash TEXT NOT NULL, hash TEXT NOT NULL);
  CREATE TRIGGER audit_no_update BEFORE UPDATE ON audit BEGIN SELECT RAISE(ABORT, 'La auditoría no se puede modificar.'); END;
  CREATE TRIGGER audit_no_delete BEFORE DELETE ON audit BEGIN SELECT RAISE(ABORT, 'La auditoría no se puede borrar.'); END;
  CREATE TRIGGER audit_no_replace BEFORE INSERT ON audit WHEN EXISTS (SELECT 1 FROM audit WHERE id = NEW.id)
    BEGIN SELECT RAISE(ABORT, 'La auditoría no se puede reemplazar.'); END;

  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  CREATE TABLE jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'done', 'failed')),
    progress INTEGER NOT NULL DEFAULT 0, message TEXT NOT NULL DEFAULT '', payload TEXT, result TEXT,
    created_by INTEGER, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER);
  CREATE TABLE notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('info', 'success', 'error')), title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '', read_at INTEGER);
  `,
];

export const SCHEMA_VERSION = MIGRATIONS.length;

/** Ejecuta fn dentro de una transacción. Si ya hay una abierta, se une a ella. */
export function transaction(db, fn) {
  if (db.isTransaction) return fn();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export const schemaVersion = (db) => db.prepare('PRAGMA user_version').get().user_version;

export function migrate(db) {
  if (schemaVersion(db) > SCHEMA_VERSION) {
    throw new Error('La base de datos es de una versión más nueva que este programa.');
  }
  if (schemaVersion(db) === SCHEMA_VERSION) return;
  transaction(db, () => {
    // Se vuelve a leer con el candado puesto: otro proceso puede haber migrado ya.
    for (let version = schemaVersion(db); version < SCHEMA_VERSION; version++) db.exec(MIGRATIONS[version]);
    db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

export function openDatabase(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  try {
    migrate(db);
  } catch (error) {
    db.close();
    throw error;
  }
  return db;
}

/**
 * Igual que openDatabase, pero quien guarde este objeto sigue valiendo después de sustituir
 * el archivo (restauración): db.close(); cambiar el archivo; db.reopen().
 */
export function openReloadable(path) {
  let current = openDatabase(path);
  return {
    path,
    get isTransaction() { return current.isTransaction; },
    prepare: (sql) => current.prepare(sql),
    exec: (sql) => current.exec(sql),
    close: () => current.close(),
    reopen() { current = openDatabase(path); },
  };
}
