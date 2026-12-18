// Migración de contenido v1 (5 fases) a v2 (8 fases): esquema, renumeración reversible,
// progreso, intentos, certificados congelados y auditoría.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate, openDatabase, SCHEMA_VERSION } from '../src/server/db.js';
import { createContent, seedContent, downgradeContent, upgradeContent } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { COURSE, MODULES } from './helpers/seed.js';

const OLD_TITLES = {
  1: 'Fundamentos de C# y programación',
  2: 'ASP.NET Core profesional',
  3: 'Datos y persistencia',
  4: 'Arquitectura y patrones',
  5: 'Calidad, DevOps y nube',
};

/** Crea una base con el esquema v5 y el contenido v1 (5 fases numeradas 1..5). */
function buildV1(path) {
  const db = new DatabaseSync(path);
  migrate(db, 5);
  const insert = (sql, ...args) => Number(db.prepare(sql).run(...args).lastInsertRowid);
  const at = 1000;
  insert("INSERT INTO courses (id, slug, title, description, status, position, created_at, updated_at) VALUES (1, ?, ?, ?, 'published', 1, ?, ?)",
    COURSE.slug, COURSE.title, COURSE.description, at, at);
  for (let oldNumber = 1; oldNumber <= 5; oldNumber++) {
    const source = MODULES[oldNumber + 2];
    const moduleId = insert('INSERT INTO modules (course_id, slug, exam_key, position, title, weeks, icon, description) VALUES (1, ?, ?, ?, ?, ?, ?, ?)',
      `fase-${oldNumber}`, String(oldNumber), oldNumber, OLD_TITLES[oldNumber], source.weeks, source.icon, source.description);
    for (const lesson of source.lessons) {
      const lessonId = insert(`INSERT INTO lessons (module_id, key, position, title, short, icon, status, objectives, explanation,
          analogy, definition, code, output, warning, diagram, runnable, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      moduleId, `fase-${oldNumber}/leccion-${lesson.number}`, lesson.number, lesson.title, lesson.short, lesson.icon,
      JSON.stringify(lesson.objectives), lesson.explanation, lesson.analogy, lesson.definition, lesson.code, lesson.output,
      lesson.warning, lesson.diagram, Number(lesson.runnable), at);
      lesson.quiz.forEach((item, i) => insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)',
        'quiz', lessonId, null, i + 1, JSON.stringify(item)));
      if (lesson.exercise) insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)',
        'exercise', lessonId, null, 1, JSON.stringify(lesson.exercise));
    }
    source.exam.forEach((item, i) => insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)',
      'exam', null, moduleId, i + 1, JSON.stringify(item)));
  }
  insert("INSERT INTO users (id, email, name, password, created_at, role, status) VALUES (7, 'ana@example.com', 'Ana Pérez', 'sal:hash', 100, 'student', 'active')");
  insert('INSERT INTO completions (user_id, lesson_id, completed_at) VALUES (7, ?, 200)', 'fase-1/leccion-1');
  insert('INSERT INTO completions (user_id, lesson_id, completed_at) VALUES (7, ?, 300)', 'fase-1/leccion-2');
  insert('INSERT INTO completions (user_id, lesson_id, completed_at) VALUES (7, ?, 400)', 'fase-2/leccion-1');
  const attempt = (id, kind, target, score, passed, submittedAt = 500) => insert(
    'INSERT INTO attempts (id, user_id, kind, target, items, created_at, submitted_at, score, passed) VALUES (?, 7, ?, ?, ?, 150, ?, ?, ?)',
    id, kind, target, '[]', submittedAt, score, passed);
  attempt('old-quiz', 'quiz', 'fase-1/leccion-1', 100, 1);
  attempt('old-exercise', 'exercise', 'fase-1/leccion-1', 100, 1);
  attempt('old-failed', 'quiz', 'fase-2/leccion-1', 40, 0);
  attempt('old-exam', 'exam', '1', 90, 1);
  insert("INSERT INTO attempts (id, user_id, kind, target, items, created_at) VALUES ('old-open', 7, 'quiz', 'fase-1/leccion-3', '[]', 160)");
  insert(`INSERT INTO certificates (code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count, revoked_at)
    VALUES ('CS-AAAA-BBBB-CCCC', 7, 1, 'Ana Pérez', 500, ?, 35, 5, NULL)`, COURSE.title);
  insert("INSERT INTO settings (key, value) VALUES ('content.seeded', 'true')");
  db.close();
}

test('migration 6 upgrades v1 content to 8 phases, preserving progress, attempts and frozen certificates', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'curso-contenido-'));
  const path = join(folder, 'course.db');
  buildV1(path);

  const db = openDatabase(path);
  t.after(() => {
    try { db.close(); } catch { /* ya cerrada */ }
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  assert.equal(SCHEMA_VERSION, 9);
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 9);
  assert.equal(db.prepare("SELECT level FROM lessons WHERE key = 'fase-1/leccion-1'").get().level, 'basico');
  assert.equal(db.prepare("SELECT project FROM modules WHERE slug = 'fase-1'").get().project, '');
  const beforeLesson = db.prepare("SELECT id, title, explanation FROM lessons WHERE key = 'fase-1/leccion-1'").get();
  const beforeModule = db.prepare("SELECT id FROM modules WHERE slug = 'fase-1'").get();
  const beforeCertificate = db.prepare("SELECT * FROM certificates WHERE code = 'CS-AAAA-BBBB-CCCC'").get();

  seedContent(db);

  const content = createContent(db);
  const course = content.publishedTree()[0];
  assert.deepEqual(course.modules.map((m) => m.slug), ['fase-1', 'fase-2', 'fase-3', 'fase-4', 'fase-5', 'fase-6', 'fase-7', 'fase-8']);
  assert.deepEqual(course.modules.map((m) => m.number), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual(course.modules.map((m) => m.examKey), ['inicio', 'logica', 'poo', '1', '2', '3', '4', '5']);
  assert.equal(course.modules[0].title, MODULES[0].title);
  assert.equal(course.modules[3].title, MODULES[3].title);
  assert.equal(course.modules[0].project.name, MODULES[0].project.name);
  assert.equal(course.modules[3].project.name, MODULES[3].project.name);
  assert.equal(course.modules[0].lessons.length, 4);
  assert.equal(course.modules[3].lessons.length, 8);
  assert.equal(course.modules[3].lessons[0].key, 'fase-4/leccion-1');
  assert.equal(course.modules[3].lessons[0].level, MODULES[3].lessons[0].level);
  assert.equal(course.modules[0].lessons[0].level, 'basico');
  assert.equal(JSON.stringify(course.modules.map((m) => m.lessons.length)), JSON.stringify(MODULES.map((m) => m.lessons.length)));

  const afterLesson = db.prepare('SELECT id, key, title, explanation, level FROM lessons WHERE id = ?').get(beforeLesson.id);
  assert.equal(afterLesson.key, 'fase-4/leccion-1');
  assert.equal(afterLesson.title, beforeLesson.title);
  assert.equal(afterLesson.explanation, beforeLesson.explanation);
  const afterModule = db.prepare('SELECT * FROM modules WHERE id = ?').get(beforeModule.id);
  assert.deepEqual([afterModule.slug, afterModule.exam_key, afterModule.title], ['fase-4', '1', MODULES[3].title]);
  assert.equal(JSON.parse(afterModule.project).name, MODULES[3].project.name);

  const service = createService(db, { cooldownMs: 0 });
  const progress = service.progress(7);
  assert.deepEqual(progress.lessons, ['fase-4/leccion-1', 'fase-4/leccion-2', 'fase-5/leccion-1']);
  assert.deepEqual(progress.quiz, ['fase-4/leccion-1']);
  assert.deepEqual(progress.exercise, ['fase-4/leccion-1']);
  assert.deepEqual(progress.exams, { 1: 90 });
  assert.equal(progress.certificate.code, 'CS-AAAA-BBBB-CCCC');
  assert.equal(progress.certificate.lessons, 35);
  assert.equal(progress.certificate.exams, 5);
  assert.deepEqual(db.prepare("SELECT * FROM certificates WHERE code = 'CS-AAAA-BBBB-CCCC'").get(), beforeCertificate);

  const targets = db.prepare('SELECT id, target FROM attempts ORDER BY id').all().map((r) => [r.id, r.target]);
  assert.deepEqual(targets, [
    ['old-exam', '1'], ['old-exercise', 'fase-4/leccion-1'], ['old-failed', 'fase-5/leccion-1'],
    ['old-open', 'fase-4/leccion-3'], ['old-quiz', 'fase-4/leccion-1'],
  ]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM modules WHERE slug LIKE '__migr%' OR slug LIKE 'fase-%' AND slug NOT IN ('fase-1','fase-2','fase-3','fase-4','fase-5','fase-6','fase-7','fase-8')").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM lessons WHERE key LIKE '__migr%'").get().n, 0);
  assert.equal(db.prepare("SELECT value FROM settings WHERE key = 'content.version'").get().value, '2');

  const history = db.prepare('SELECT * FROM content_migrations ORDER BY id').all();
  assert.equal(history.length, 1);
  assert.deepEqual([history[0].direction, history[0].from_version, history[0].to_version], ['upgrade', '1', '2']);
  const mapping = JSON.parse(history[0].mapping);
  assert.equal(mapping.modules.length, 5);
  assert.equal(mapping.lessons.length, 35);
  assert.equal(mapping.newModules.length, 3);
  assert.throws(() => db.prepare("UPDATE content_migrations SET to_version = 'otra'").run());
  assert.throws(() => db.prepare('DELETE FROM content_migrations').run());
});

test('content downgrade restores v1 and a second upgrade restores both old and new progress', (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'curso-contenido-'));
  const path = join(folder, 'course.db');
  buildV1(path);
  const db = openDatabase(path);
  t.after(() => {
    try { db.close(); } catch { /* ya cerrada */ }
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });
  seedContent(db);
  const content = createContent(db);
  const service = createService(db, { cooldownMs: 0 });
  const beforeCertificate = db.prepare("SELECT * FROM certificates WHERE code = 'CS-AAAA-BBBB-CCCC'").get();

  // Progreso nuevo en una fase añadida: debe sobrevivir a la reversión sin mezclarse con la fase antigua.
  db.prepare('INSERT INTO completions (user_id, lesson_id, completed_at) VALUES (7, ?, 600)').run('fase-1/leccion-1');
  db.prepare('INSERT INTO attempts (id, user_id, kind, target, items, created_at, submitted_at, score, passed) VALUES (?, 7, ?, ?, ?, 610, 620, ?, ?)')
    .run('new-quiz', 'quiz', 'fase-1/leccion-1', '[]', 100, 1);
  db.prepare('INSERT INTO attempts (id, user_id, kind, target, items, created_at, submitted_at, score, passed) VALUES (?, 7, ?, ?, ?, 630, 640, ?, ?)')
    .run('new-exam', 'exam', 'inicio', '[]', 80, 1);

  const down = downgradeContent(db, 9000);
  assert.equal(down.changed, true);
  assert.equal(down.detachedCount, 3);
  assert.equal(db.prepare("SELECT value FROM settings WHERE key = 'content.version'").get().value, '1');
  const course = content.publishedTree()[0];
  assert.deepEqual(course.modules.map((m) => m.slug), ['fase-1', 'fase-2', 'fase-3', 'fase-4', 'fase-5']);
  assert.deepEqual(course.modules.map((m) => m.examKey), ['1', '2', '3', '4', '5']);
  assert.deepEqual(course.modules.map((m) => m.title), [OLD_TITLES[1], OLD_TITLES[2], OLD_TITLES[3], OLD_TITLES[4], OLD_TITLES[5]]);
  assert.equal(course.modules[0].project, null);
  assert.equal(course.modules[0].lessons[0].key, 'fase-1/leccion-1');
  assert.equal(course.modules[0].lessons[0].level, 'basico');
  assert.equal(db.prepare('SELECT project FROM modules WHERE slug = ?').get('fase-1').project, '');

  const oldProgress = service.progress(7);
  assert.deepEqual(oldProgress.lessons, ['fase-1/leccion-1', 'fase-1/leccion-2', 'fase-2/leccion-1']);
  assert.deepEqual(oldProgress.quiz, ['fase-1/leccion-1']);
  assert.deepEqual(oldProgress.exercise, ['fase-1/leccion-1']);
  assert.deepEqual(oldProgress.exams, { 1: 90 });
  assert.equal(oldProgress.certificate.code, 'CS-AAAA-BBBB-CCCC');
  assert.equal(db.prepare("SELECT completed_at FROM completions WHERE user_id = 7 AND lesson_id = 'fase-1/leccion-1'").get().completed_at, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE id IN ('new-quiz', 'new-exam')").get().n, 0);
  assert.deepEqual(db.prepare("SELECT * FROM certificates WHERE code = 'CS-AAAA-BBBB-CCCC'").get(), beforeCertificate);

  const history = db.prepare('SELECT * FROM content_migrations ORDER BY id').all();
  assert.equal(history.length, 2);
  assert.deepEqual([history[1].direction, history[1].from_version, history[1].to_version], ['downgrade', '2', '1']);
  const detached = JSON.parse(history[1].mapping).detached;
  assert.equal(detached.completions.length, 1);
  assert.equal(detached.attempts.length, 2);

  const up = upgradeContent(db, undefined, 10_000);
  assert.equal(up.changed, true);
  const upgraded = content.publishedTree()[0];
  assert.equal(upgraded.modules.length, 8);
  const restored = service.progress(7);
  assert.deepEqual(restored.lessons, ['fase-4/leccion-1', 'fase-4/leccion-2', 'fase-5/leccion-1', 'fase-1/leccion-1']);
  assert.deepEqual(restored.quiz.toSorted(), ['fase-1/leccion-1', 'fase-4/leccion-1']);
  assert.deepEqual(restored.exercise, ['fase-4/leccion-1']);
  assert.deepEqual(restored.exams, { 1: 90, inicio: 80 });
  assert.equal(restored.certificate.code, 'CS-AAAA-BBBB-CCCC');
  assert.ok(db.prepare("SELECT 1 FROM attempts WHERE id = 'new-quiz'").get());
  assert.ok(db.prepare("SELECT 1 FROM attempts WHERE id = 'new-exam'").get());
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM attempts").get().n, 7);
  assert.equal(db.prepare("SELECT value FROM settings WHERE key = 'content.version'").get().value, '2');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM content_migrations').get().n, 3);
  assert.deepEqual(db.prepare("SELECT * FROM certificates WHERE code = 'CS-AAAA-BBBB-CCCC'").get(), beforeCertificate);
});

test('lesson 2 content patch updates existing databases once and is idempotent', () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const fresh = content.publishedLesson('fase-1/leccion-2');
  assert.match(fresh.explanation, /Otros tipos básicos que conviene conocer/);
  assert.match(fresh.explanation, /<code>char<\/code>/);
  assert.match(fresh.explanation, /<code>long<\/code>/);
  assert.match(fresh.explanation, /<code>byte<\/code>/);
  assert.match(fresh.warning, /comillas simples/);
  const quiz = content.publishedQuestions('fase-1/leccion-2', 'quiz');
  assert.equal(quiz.length, 6);
  assert.ok(quiz.find((item) => item.type === 'multi').options.some((option) => option.startsWith('char ')));

  // Simula una base v2 anterior al parche: contenido antiguo y sin marca de parche aplicado.
  const lesson = db.prepare("SELECT id FROM lessons WHERE key = 'fase-1/leccion-2'").get();
  db.prepare("UPDATE lessons SET objectives = '[\"Viejo\"]', explanation = '<p>Los tipos más usados al empezar son <code>int</code> para enteros.</p>', warning = 'Viejo' WHERE id = ?").run(lesson.id);
  const multi = db.prepare("SELECT id FROM questions WHERE lesson_id = ? AND scope = 'quiz' ORDER BY position").all(lesson.id)
    .find((row) => JSON.parse(db.prepare('SELECT data FROM questions WHERE id = ?').get(row.id).data).type === 'multi');
  const oldMulti = { type: 'multi', q: '¿Qué afirmaciones sobre los tipos son ciertas?', options: ['int', 'string', 'bool', 'double', 'decimal'], answers: [0, 1, 2, 4], why: 'Viejo' };
  db.prepare('UPDATE questions SET data = ? WHERE id = ?').run(JSON.stringify(oldMulti), multi.id);
  db.prepare("DELETE FROM settings WHERE key = 'content.patches'").run();

  seedContent(db);
  const migrated = content.publishedLesson('fase-1/leccion-2');
  assert.match(migrated.explanation, /Otros tipos básicos que conviene conocer/);
  assert.deepEqual(migrated.objectives, fresh.objectives);
  assert.match(migrated.warning, /comillas simples/);
  const migratedMulti = content.publishedQuestions('fase-1/leccion-2', 'quiz').find((item) => item.type === 'multi');
  assert.ok(migratedMulti.options.some((option) => option.startsWith('char ')));
  assert.ok(JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'content.patches'").get().value).includes('2026-12-18-fase-1-leccion-2-tipos'));

  // Una edición posterior del panel no se pisa al volver a arrancar.
  db.prepare("UPDATE lessons SET explanation = '<p>Personalizado</p>' WHERE id = ?").run(lesson.id);
  seedContent(db);
  assert.equal(content.publishedLesson('fase-1/leccion-2').explanation, '<p>Personalizado</p>');
  db.close();
});

test('lesson 3 content patch expands operators and decisions once', () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const fresh = content.publishedLesson('fase-1/leccion-3');
  assert.match(fresh.explanation, /<h3>Precedencia y división<\/h3>/);
  assert.match(fresh.explanation, /Cortocircuito/);
  assert.match(fresh.explanation, /<h3>Errores frecuentes<\/h3>/);
  assert.match(fresh.code, /División:/);
  assert.equal(fresh.output, 'División: 3, resto: 1\nBuenas tardes\nbien\nTrue');
  assert.ok(fresh.created_at > 0);
  assert.ok(fresh.updated_at >= fresh.created_at);

  // Simula una base v2 anterior al parche de la lección 3.
  db.prepare("UPDATE lessons SET objectives = '[\"Viejo\"]', explanation = '<p>Los <strong>operadores</strong> combinan valores.</p>', code = 'viejo', output = 'viejo', warning = 'viejo' WHERE key = 'fase-1/leccion-3'").run();
  const applied = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'content.patches'").get().value)
    .filter((id) => id !== '2026-12-18-fase-1-leccion-3-operadores');
  db.prepare("UPDATE settings SET value = ? WHERE key = 'content.patches'").run(JSON.stringify(applied));
  seedContent(db, undefined, 20_000);

  const migrated = content.publishedLesson('fase-1/leccion-3');
  assert.match(migrated.explanation, /<h3>Precedencia y división<\/h3>/);
  assert.equal(migrated.code, fresh.code);
  assert.equal(migrated.output, fresh.output);
  assert.deepEqual(migrated.objectives, fresh.objectives);
  assert.equal(migrated.updated_at, 20_000);
  db.close();
});

test('phase 2 lesson 1 content patch expands methods and parameters once', () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const fresh = content.publishedLesson('fase-2/leccion-1');
  assert.match(fresh.explanation, /<h3>Anatomía de un método<\/h3>/);
  assert.match(fresh.explanation, /Sobrecargas: el mismo nombre/);
  assert.match(fresh.explanation, /Por valor \(por defecto\)/);
  assert.match(fresh.explanation, /<h3>Errores frecuentes<\/h3>/);
  assert.match(fresh.code, /CalcularTotal\(decimal precio, decimal descuento\)/);
  assert.equal(fresh.output, 'Hola, Ana\n37.5\n8\n85');

  db.prepare("UPDATE lessons SET objectives = '[\"Viejo\"]', explanation = '<p>Un <strong>método</strong> agrupa instrucciones.</p>', code = 'viejo', output = 'viejo', warning = 'viejo' WHERE key = 'fase-2/leccion-1'").run();
  const applied = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'content.patches'").get().value)
    .filter((id) => id !== '2026-12-18-fase-2-leccion-1-metodos');
  db.prepare("UPDATE settings SET value = ? WHERE key = 'content.patches'").run(JSON.stringify(applied));
  seedContent(db, undefined, 30_000);

  const migrated = content.publishedLesson('fase-2/leccion-1');
  assert.match(migrated.explanation, /<h3>Anatomía de un método<\/h3>/);
  assert.equal(migrated.code, fresh.code);
  assert.equal(migrated.output, fresh.output);
  assert.deepEqual(migrated.objectives, fresh.objectives);
  assert.equal(migrated.updated_at, 30_000);
  db.close();
});

test('depth patch expands phase 1-3 lessons once on existing databases', () => {
  const keys = ['fase-1/leccion-1', 'fase-1/leccion-4', 'fase-2/leccion-2', 'fase-2/leccion-3', 'fase-2/leccion-4', 'fase-3/leccion-1', 'fase-3/leccion-2', 'fase-3/leccion-3', 'fase-3/leccion-4'];
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const fresh = Object.fromEntries(keys.map((key) => [key, content.publishedLesson(key)]));
  for (const key of keys) {
    assert.match(fresh[key].explanation, /<h3>Caso práctico/, key);
    assert.match(fresh[key].explanation, /<h3>Errores frecuentes<\/h3>/, key);
    db.prepare("UPDATE lessons SET explanation = '<p>viejo</p>' WHERE key = ?").run(key);
  }
  const applied = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'content.patches'").get().value).filter((id) => !id.endsWith('-profundidad'));
  db.prepare("UPDATE settings SET value = ? WHERE key = 'content.patches'").run(JSON.stringify(applied));
  seedContent(db, undefined, 40_000);
  for (const key of keys) assert.equal(content.publishedLesson(key).explanation, fresh[key].explanation, key);
  db.close();
});

test('methods lesson example keeps overloads inside a class and the patch repairs old databases', () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const fresh = content.publishedLesson('fase-2/leccion-1');
  assert.match(fresh.code, /static class Precios/);
  assert.doesNotMatch(fresh.code, /^decimal CalcularTotal/m);

  db.prepare("UPDATE lessons SET code = 'decimal CalcularTotal(decimal precio, decimal descuento) { return 0; }' WHERE key = 'fase-2/leccion-1'").run();
  const applied = JSON.parse(db.prepare("SELECT value FROM settings WHERE key = 'content.patches'").get().value)
    .filter((id) => id !== '2026-12-19-fase-2-leccion-1-sobrecargas-en-clase');
  db.prepare("UPDATE settings SET value = ? WHERE key = 'content.patches'").run(JSON.stringify(applied));
  seedContent(db, undefined, 50_000);
  assert.equal(content.publishedLesson('fase-2/leccion-1').code, fresh.code);
  db.close();
});
