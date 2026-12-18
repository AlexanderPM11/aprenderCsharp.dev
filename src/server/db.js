// Base de datos SQLite incluida en Node: un solo archivo, sin instalar nada.
// El esquema avanza con migraciones numeradas (PRAGMA user_version). Para cambiarlo,
// se AÑADE una migración al final; las ya publicadas no se editan.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

// Rellena, una sola vez, los datos de certificados que no los guardaron: título, lecciones y
// exámenes del curso tal como está ahora. Cuenta lo publicado (o todo, si no hay nada publicado).
const COUNTED = `l.status = 'published' OR NOT EXISTS (SELECT 1 FROM lessons p JOIN modules pm ON pm.id = p.module_id
  WHERE pm.course_id = certificates.course_id AND p.status = 'published')`;
const FREEZE_CERTIFICATES = `
  UPDATE certificates SET
    course_title = COALESCE(course_title, (SELECT title FROM courses WHERE id = certificates.course_id)),
    lesson_count = COALESCE(lesson_count, (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id = l.module_id
      WHERE m.course_id = certificates.course_id AND (${COUNTED}))),
    exam_count = COALESCE(exam_count, (SELECT COUNT(*) FROM modules m WHERE m.course_id = certificates.course_id
      AND EXISTS (SELECT 1 FROM questions q WHERE q.module_id = m.id)
      AND EXISTS (SELECT 1 FROM lessons l WHERE l.module_id = m.id AND (${COUNTED}))))
  WHERE (course_title IS NULL OR lesson_count IS NULL OR exam_count IS NULL)
    AND EXISTS (SELECT 1 FROM courses WHERE id = certificates.course_id);
`;

/** En una base anterior al panel el curso se siembra después de migrar: se llama también entonces. */
export const freezeCertificates = (db) => db.exec(FREEZE_CERTIFICATES);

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
  // 3: certificados congelados, e ids de cuenta y claves de lección que no se repiten.
  `
  CREATE TABLE users_new (
    id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
    password TEXT NOT NULL, created_at INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin', 'superadmin')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
    last_login_at INTEGER);
  INSERT INTO users_new SELECT id, email, name, password, created_at, role, status, last_login_at FROM users;
  DROP TABLE users;
  ALTER TABLE users_new RENAME TO users;
  -- El contador empieza por encima de cualquier id que se recuerde, también de cuentas ya borradas.
  DELETE FROM sqlite_sequence WHERE name = 'users';
  INSERT INTO sqlite_sequence (name, seq) SELECT 'users', MAX(
    COALESCE((SELECT MAX(id) FROM users), 0),
    COALESCE((SELECT MAX(actor_id) FROM audit), 0),
    COALESCE((SELECT MAX(CAST(substr(target, 6) AS INTEGER)) FROM audit WHERE target GLOB 'user:[0-9]*'), 0),
    COALESCE((SELECT MAX(created_by) FROM jobs), 0),
    COALESCE((SELECT MAX(created_by) FROM password_resets), 0));

  CREATE TABLE retired_lesson_keys (key TEXT PRIMARY KEY);
  CREATE TRIGGER lessons_retire_key AFTER DELETE ON lessons
    BEGIN INSERT OR IGNORE INTO retired_lesson_keys VALUES (OLD.key); END;
  -- Lo borrado antes de este cambio solo se conoce por el avance que dejó.
  INSERT OR IGNORE INTO retired_lesson_keys
    SELECT key FROM (SELECT lesson_id AS key FROM completions
      UNION SELECT target FROM attempts WHERE kind IN ('quiz', 'exercise'))
    WHERE EXISTS (SELECT 1 FROM settings WHERE key = 'content.seeded') AND key NOT IN (SELECT key FROM lessons);
  ${FREEZE_CERTIFICATES}
  `,
  // 4: copias de seguridad. El historial no vuelve atrás al restaurar (backup.js lo traslada).
  `
  CREATE TABLE backups (
    id INTEGER PRIMARY KEY AUTOINCREMENT, file TEXT NOT NULL UNIQUE, directory TEXT NOT NULL,
    origin TEXT NOT NULL CHECK (origin IN ('manual', 'scheduled', 'safety', 'imported')),
    status TEXT NOT NULL CHECK (status IN ('queued', 'running', 'ok', 'failed', 'incomplete')),
    size INTEGER, sha256 TEXT, created_at INTEGER NOT NULL, duration_ms INTEGER, created_by INTEGER,
    actor_email TEXT NOT NULL DEFAULT '', message TEXT NOT NULL DEFAULT '', validation TEXT);
  CREATE TABLE restores (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, actor_id INTEGER, actor_email TEXT NOT NULL,
    backup_file TEXT NOT NULL, backup_created_at INTEGER, safety_file TEXT NOT NULL DEFAULT '',
    result TEXT NOT NULL CHECK (result IN ('ok', 'error')), message TEXT NOT NULL DEFAULT '');
  CREATE TABLE backup_state (
    id INTEGER PRIMARY KEY CHECK (id = 1), signature TEXT NOT NULL, armed_at INTEGER NOT NULL, last_slot INTEGER NOT NULL);
  `,
  // 5: índices para las consultas de cuentas (sesiones por persona y enlaces de recuperación). Sin cambios de datos.
  `
  CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions (user_id, expires_at);
  CREATE INDEX IF NOT EXISTS password_resets_by_user ON password_resets (user_id);
  `,
  // 6: niveles de lección, proyecto integrador por fase e historial auditable de migraciones de contenido.
  `
  ALTER TABLE lessons ADD COLUMN level TEXT NOT NULL DEFAULT 'basico' CHECK (level IN ('basico', 'intermedio', 'avanzado'));
  ALTER TABLE modules ADD COLUMN project TEXT NOT NULL DEFAULT '';
  CREATE TABLE content_migrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('upgrade', 'downgrade')),
    from_version TEXT NOT NULL, to_version TEXT NOT NULL, mapping TEXT NOT NULL DEFAULT '{}');
  CREATE TRIGGER content_migrations_no_update BEFORE UPDATE ON content_migrations
    BEGIN SELECT RAISE(ABORT, 'El historial de migraciones de contenido no se puede modificar.'); END;
  CREATE TRIGGER content_migrations_no_delete BEFORE DELETE ON content_migrations
    BEGIN SELECT RAISE(ABORT, 'El historial de migraciones de contenido no se puede borrar.'); END;
  `,
  // 7: entrevistas técnicas con IA. Cada intento conserva su prompt y su informe; una vez completado no se edita.
  `
  CREATE TABLE interview_attempts (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES modules(id) ON DELETE SET NULL,
    phase_slug TEXT NOT NULL,
    phase_number INTEGER NOT NULL,
    phase_title TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    prompt_hash TEXT NOT NULL,
    prompt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed')),
    started_at INTEGER NOT NULL,
    completed_at INTEGER,
    duration_seconds INTEGER,
    interview_score INTEGER,
    exam_score INTEGER,
    total_score INTEGER,
    readiness TEXT,
    report TEXT NOT NULL DEFAULT '{}'
  );
  CREATE INDEX interview_attempts_by_user_phase ON interview_attempts (user_id, phase_slug, started_at DESC);
  CREATE TRIGGER interview_attempts_completed_immutable BEFORE UPDATE ON interview_attempts
    WHEN OLD.status = 'completed'
    BEGIN SELECT RAISE(ABORT, 'La entrevista ya está completada y no se puede modificar.'); END;
  `,
  // 8: integridad de entrevistas: origen/verificación del resultado, evidencias, vencimiento y estados abandonada/expirada.
  `
  CREATE TABLE interview_attempts_new (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id INTEGER REFERENCES modules(id) ON DELETE SET NULL,
    phase_slug TEXT NOT NULL,
    phase_number INTEGER NOT NULL,
    phase_title TEXT NOT NULL,
    prompt_version TEXT NOT NULL,
    prompt_hash TEXT NOT NULL,
    prompt TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'completed', 'abandoned', 'expired')),
    evaluation_source TEXT NOT NULL DEFAULT 'external_agent' CHECK (evaluation_source IN ('external_agent', 'backend_ai', 'manual_review')),
    verified INTEGER NOT NULL DEFAULT 0 CHECK (verified IN (0, 1)),
    started_at INTEGER NOT NULL,
    expires_at INTEGER,
    completed_at INTEGER,
    abandoned_at INTEGER,
    expired_at INTEGER,
    duration_seconds INTEGER,
    interview_score INTEGER,
    exam_score INTEGER,
    total_score INTEGER,
    readiness TEXT,
    report TEXT NOT NULL DEFAULT '{}'
  );
  INSERT INTO interview_attempts_new
    (id, user_id, module_id, phase_slug, phase_number, phase_title, prompt_version, prompt_hash, prompt,
     status, evaluation_source, verified, started_at, expires_at, completed_at, abandoned_at, expired_at,
     duration_seconds, interview_score, exam_score, total_score, readiness, report)
    SELECT id, user_id, module_id, phase_slug, phase_number, phase_title, prompt_version, prompt_hash, prompt,
     status, 'external_agent', 0, started_at,
     CASE WHEN status = 'in_progress' THEN started_at + 86400000 ELSE NULL END,
     completed_at, NULL, NULL, duration_seconds, interview_score, exam_score, total_score, readiness, report
    FROM interview_attempts;
  DROP TABLE interview_attempts;
  ALTER TABLE interview_attempts_new RENAME TO interview_attempts;
  CREATE INDEX interview_attempts_by_user_phase ON interview_attempts (user_id, phase_slug, started_at DESC);
  CREATE TRIGGER interview_attempts_terminal_immutable BEFORE UPDATE ON interview_attempts
    WHEN OLD.status IN ('completed', 'abandoned', 'expired')
    BEGIN SELECT RAISE(ABORT, 'La entrevista ya está cerrada y no se puede modificar.'); END;
  `,
  // 9: fecha de creación de las lecciones para mostrarla al final de cada lección.
  `
  ALTER TABLE lessons ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
  UPDATE lessons SET created_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000 WHERE created_at = 0;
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

/** Aplica las migraciones que falten. target solo lo cambian las pruebas. */
export function migrate(db, target = SCHEMA_VERSION) {
  if (schemaVersion(db) > SCHEMA_VERSION) {
    throw new Error('La base de datos es de una versión más nueva que este programa.');
  }
  if (schemaVersion(db) >= target) return;
  // Reconstruir una tabla exige apagar las claves foráneas (fuera de la transacción); si no,
  // borrar la antigua borraría en cascada todo lo que apunta a ella.
  const enforced = db.prepare('PRAGMA foreign_keys').get().foreign_keys;
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    transaction(db, () => {
      const broken = () => db.prepare('PRAGMA foreign_key_check').all().length;
      const before = broken();
      // Se vuelve a leer con el candado puesto: otro proceso puede haber migrado ya.
      const from = schemaVersion(db);
      if (from >= target) return;
      for (let version = from; version < target; version++) db.exec(MIGRATIONS[version]);
      if (broken() > before) throw new Error('La migración dejaría datos sueltos; no se aplicó.');
      db.exec(`PRAGMA user_version = ${target}`);
    });
  } finally {
    if (enforced) db.exec('PRAGMA foreign_keys = ON');
  }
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

/** Contadores de ids y claves retiradas, para que una restauración no los haga retroceder. */
export function readIdentifiers(db) {
  return {
    sequences: db.prepare('SELECT name, seq FROM sqlite_sequence').all().map((row) => ({ ...row })),
    retiredKeys: db.prepare('SELECT key FROM retired_lesson_keys').all().map((row) => row.key),
  };
}

export function keepIdentifiers(db, { sequences, retiredKeys }) {
  transaction(db, () => {
    for (const { name, seq } of sequences) {
      const { changes } = db.prepare('UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?').run(seq, name);
      if (!changes) db.prepare('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)').run(name, seq);
    }
    for (const key of retiredKeys) db.prepare('INSERT OR IGNORE INTO retired_lesson_keys VALUES (?)').run(key);
  });
}