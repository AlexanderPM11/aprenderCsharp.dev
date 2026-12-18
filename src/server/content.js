// Cursos, módulos, lecciones y preguntas. La base de datos es la fuente de verdad;
// la carpeta seed/ solo sirve para llenar una base vacía.
import { transaction, freezeCertificates } from './db.js';
import { fail } from './errors.js';
import { sanitize } from './sanitize.js';
import { ICONS } from '../lib/icons.js';
import seedCourse from './seed/course.json' with { type: 'json' };
import f1 from './seed/fase-1.json' with { type: 'json' };
import f2 from './seed/fase-2.json' with { type: 'json' };
import f3 from './seed/fase-3.json' with { type: 'json' };
import f4 from './seed/fase-4.json' with { type: 'json' };
import f5 from './seed/fase-5.json' with { type: 'json' };
import f6 from './seed/fase-6.json' with { type: 'json' };
import f7 from './seed/fase-7.json' with { type: 'json' };
import f8 from './seed/fase-8.json' with { type: 'json' };

export const SEED = { course: seedCourse, modules: [f1, f2, f3, f4, f5, f6, f7, f8] };
export const CONTENT_VERSION = '2';
export const CONTENT_STATUSES = ['draft', 'published', 'archived'];
export const LEVELS = ['basico', 'intermedio', 'avanzado'];
// Un módulo ocupa /<slug>: no puede pisar las páginas del sitio.
const RESERVED = new Set(['admin', 'api', 'cuenta', 'certificado', 'glosario', 'playground', 'progreso', 'proyectos', 'reportar', 'restablecer', 'verificar', 'files', '404']);

const LESSON_TEXT = { title: 300, short: 80, analogy: 2000, definition: 2000, code: 20_000, output: 10_000, warning: 2000 };
const LESSON_HTML = ['explanation', 'diagram'];

function text(value, label, max, { required = false } = {}) {
  if (typeof value !== 'string') fail(400, `Revisa el campo "${label}".`);
  const clean = value.replace(/\r\n/g, '\n');
  if (clean.length > max) fail(400, `El campo "${label}" admite como mucho ${max} caracteres.`);
  if (required && !clean.trim()) fail(400, `El campo "${label}" es obligatorio.`);
  return clean;
}

function slugOf(value, label = 'identificador') {
  const slug = text(value, label, 40, { required: true });
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fail(400, `El ${label} solo admite minúsculas, números y guiones.`);
  return slug;
}

const icon = (value) => (Object.hasOwn(ICONS, value) ? value : fail(400, 'Ese icono no existe.'));
const position = (value) => (Number.isInteger(value) && value > 0 && value < 10_000 ? value : fail(400, 'La posición no es válida.'));
const status = (value) => (CONTENT_STATUSES.includes(value) ? value : fail(400, 'Ese estado no existe.'));
const level = (value) => (LEVELS.includes(value) ? value : fail(400, 'Ese nivel no existe.'));

function objectives(value) {
  if (!Array.isArray(value) || value.length > 6) fail(400, 'Revisa los objetivos.');
  return JSON.stringify(value.map((item) => text(item, 'objetivo', 400, { required: true })));
}

/** Proyecto integrador de una fase: se guarda como JSON validado o vacío. */
function projectJson(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return '';
  if (typeof value !== 'object' || Array.isArray(value)) fail(400, 'Revisa el proyecto de la fase.');
  const str = (key, max) => text(value[key], `proyecto.${key}`, max, { required: true });
  const list = (key) => {
    if (!Array.isArray(value[key]) || !value[key].length || value[key].length > 20) fail(400, `Revisa el campo "proyecto.${key}".`);
    return value[key].map((item) => text(item, `proyecto.${key}`, 600, { required: true }));
  };
  return JSON.stringify({
    name: str('name', 200), description: str('description', 2000), objective: str('objective', 2000),
    functionalRequirements: list('functionalRequirements'), technicalRequirements: list('technicalRequirements'),
    knowledge: list('knowledge'), instructions: list('instructions'), criteria: list('criteria'),
    expectedResult: str('expectedResult', 2000),
  });
}

const parseProject = (raw) => {
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
};

/** Devuelve la pregunta limpia (solo los campos conocidos) o falla explicando qué le falta. */
export function validateQuestion(item, scope) {
  const bad = (what) => fail(400, `Pregunta no válida: ${what}.`);
  if (!item || typeof item !== 'object') bad('vacía');
  const line = (value) => (typeof value === 'string' && value.trim() ? value : bad('falta un texto'));
  const list = (value, min) => {
    if (!Array.isArray(value) || value.length < min || value.length > 12) bad(`necesita entre ${min} y 12 opciones`);
    return value.map(line);
  };
  const index = (value, options) => (Number.isInteger(value) && value >= 0 && value < options.length ? value : bad('la respuesta no está entre las opciones'));
  const optional = (key) => (item[key] ? { [key]: line(item[key]) } : {});
  const alternatives = () => {
    if (item.alternatives === undefined) return {};
    if (!Array.isArray(item.alternatives) || !item.alternatives.length || item.alternatives.length > 12) bad('revisa las respuestas alternativas');
    return { alternatives: item.alternatives.map(line) };
  };
  const base = { type: item.type, why: line(item.why) };

  if (['output', 'order', 'problem', 'code'].includes(item.type)) {
    const prompt = { prompt: line(item.prompt) };
    if (item.type === 'order') return { ...base, ...prompt, lines: list(item.lines, 2) };
    if (item.type === 'output') return { ...base, ...prompt, code: line(item.code), answer: line(item.answer), ...alternatives() };
    if (item.type === 'problem') return { ...base, ...prompt, ...optional('code'), answer: line(item.answer), ...alternatives() };
    return { ...base, ...prompt, ...optional('starter'), answer: line(item.answer), ...alternatives() };
  }
  const common = { ...base, q: line(item.q), ...optional('scenario'), ...optional('code') };
  if (item.type === 'truefalse') {
    if (typeof item.answer !== 'boolean') bad('la respuesta debe ser verdadero o falso');
    const reasons = list(item.reasons, 2);
    return { ...common, answer: item.answer, reasons, reason: index(item.reason, reasons) };
  }
  if (item.type === 'bug' || item.type === 'analysis') {
    const withCode = { ...base, q: line(item.q), ...optional('scenario'), code: line(item.code) };
    const options = list(item.options, 2);
    if (new Set(options).size !== options.length) bad('hay opciones repetidas');
    return { ...withCode, options, answer: index(item.answer, options) };
  }
  const options = list(item.options, 2);
  if (new Set(options).size !== options.length) bad('hay opciones repetidas');
  if (item.type === 'multi') {
    const answers = Array.isArray(item.answers) && item.answers.length ? [...new Set(item.answers.map((a) => index(a, options)))] : bad('faltan las correctas');
    return { ...common, options, answers };
  }
  if (item.type !== 'choice' && item.type !== 'case') bad('tipo desconocido');
  return { ...common, options, answer: index(item.answer, options) };
}

const settingOf = (db, key) => db.prepare('SELECT value FROM settings WHERE key = ?').get(key)?.value ?? null;
const saveSetting = (db, key, value) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value);

/** Inserta un módulo del seed (con sus lecciones, evaluaciones y examen). Uso interno y de migraciones. */
function insertModuleTree(db, courseId, module, { position = module.number, now = Date.now() } = {}) {
  const insert = (sql, ...args) => Number(db.prepare(sql).run(...args).lastInsertRowid);
  const moduleId = insert('INSERT INTO modules (course_id, slug, exam_key, position, title, weeks, icon, description, project) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    courseId, `fase-${module.number}`, module.examKey ?? String(module.number), position, module.title, module.weeks, module.icon,
    module.description, module.project ? JSON.stringify(module.project) : '');
  const lessonIds = [];
  for (const l of module.lessons) {
    const lessonId = insert(`INSERT INTO lessons (module_id, key, position, title, short, icon, status, objectives, explanation, analogy,
        definition, code, output, warning, diagram, runnable, level, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    moduleId, l.key, l.number, l.title, l.short, l.icon, JSON.stringify(l.objectives), l.explanation, l.analogy,
    l.definition, l.code, l.output, l.warning, l.diagram, Number(l.runnable), l.level ?? 'basico', now, now);
    lessonIds.push({ id: lessonId, key: l.key });
    for (const [i, item] of l.quiz.entries()) {
      insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)', 'quiz', lessonId, null, i + 1, JSON.stringify(item));
    }
    if (l.exercise) insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)', 'exercise', lessonId, null, 1, JSON.stringify(l.exercise));
  }
  for (const [i, item] of module.exam.entries()) {
    insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)', 'exam', null, moduleId, i + 1, JSON.stringify(item));
  }
  return { moduleId, lessonIds };
}

// Actualizaciones puntuales de contenido ya publicado. Se aplican una sola vez a las bases
// existentes (al arrancar o restaurar) y quedan registradas en settings['content.patches'].
const CONTENT_PATCHES = [
  {
    id: '2026-12-18-fase-1-leccion-2-tipos',
    apply(db, at) {
      const lesson = db.prepare("SELECT id, explanation FROM lessons WHERE key = 'fase-1/leccion-2'").get();
      const source = f1.lessons.find((item) => item.key === 'fase-1/leccion-2');
      if (!lesson || !source) return false;
      let changed = false;
      const oldMarker = '<p>Los tipos más usados al empezar son <code>int</code>';
      const newMarker = 'Otros tipos básicos que conviene conocer';
      if (lesson.explanation.includes(oldMarker) && !lesson.explanation.includes(newMarker)) {
        db.prepare('UPDATE lessons SET objectives = ?, explanation = ?, warning = ?, updated_at = ? WHERE id = ?')
          .run(JSON.stringify(source.objectives), sanitize(source.explanation), source.warning, at, lesson.id);
        changed = true;
      }
      const sourceMulti = source.quiz.find((item) => item.type === 'multi');
      if (sourceMulti) {
        for (const row of db.prepare("SELECT id, data FROM questions WHERE scope = 'quiz' AND lesson_id = ? ORDER BY position, id").all(lesson.id)) {
          let item;
          try { item = JSON.parse(row.data); } catch { continue; }
          if (item.type === 'multi' && item.q === sourceMulti.q && !item.options?.some((option) => option.startsWith('char '))) {
            db.prepare('UPDATE questions SET data = ? WHERE id = ?').run(JSON.stringify(sourceMulti), row.id);
            changed = true;
          }
        }
      }
      return changed;
    },
  },
  {
    id: '2026-12-18-fase-1-leccion-3-operadores',
    apply(db, at) {
      const lesson = db.prepare("SELECT id, explanation FROM lessons WHERE key = 'fase-1/leccion-3'").get();
      const source = f1.lessons.find((item) => item.key === 'fase-1/leccion-3');
      if (!lesson || !source) return false;
      const oldMarker = '<p>Los <strong>operadores</strong> combinan valores';
      const newMarker = '<h3>Precedencia y división</h3>';
      if (!lesson.explanation.includes(oldMarker) || lesson.explanation.includes(newMarker)) return false;
      db.prepare('UPDATE lessons SET objectives = ?, explanation = ?, definition = ?, code = ?, output = ?, warning = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(source.objectives), sanitize(source.explanation), source.definition, source.code, source.output, source.warning, at, lesson.id);
      return true;
    },
  },
  {
    id: '2026-12-18-fase-2-leccion-1-metodos',
    apply(db, at) {
      const lesson = db.prepare("SELECT id, explanation FROM lessons WHERE key = 'fase-2/leccion-1'").get();
      const source = f2.lessons.find((item) => item.key === 'fase-2/leccion-1');
      if (!lesson || !source) return false;
      const oldMarker = '<p>Un <strong>método</strong> agrupa instrucciones';
      const newMarker = '<h3>Anatomía de un método</h3>';
      if (!lesson.explanation.includes(oldMarker) || lesson.explanation.includes(newMarker)) return false;
      db.prepare('UPDATE lessons SET objectives = ?, explanation = ?, definition = ?, code = ?, output = ?, warning = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(source.objectives), sanitize(source.explanation), source.definition, source.code, source.output, source.warning, at, lesson.id);
      return true;
    },
  },
  {
    id: '2026-12-19-fase-2-leccion-1-sobrecargas-en-clase',
    apply(db, at) {
      const lesson = db.prepare("SELECT id, code FROM lessons WHERE key = 'fase-2/leccion-1'").get();
      const source = f2.lessons.find((item) => item.key === 'fase-2/leccion-1');
      if (!lesson || !source) return false;
      // El ejemplo anterior sobrecargaba funciones locales, que C# no permite.
      if (!lesson.code.includes('CalcularTotal(decimal precio, decimal descuento)') || lesson.code.includes('static class Precios')) return false;
      db.prepare('UPDATE lessons SET explanation = ?, code = ?, output = ?, updated_at = ? WHERE id = ?')
        .run(sanitize(source.explanation), source.code, source.output, at, lesson.id);
      return true;
    },
  },
  ...[
    [f1, 'fase-1/leccion-1'], [f1, 'fase-1/leccion-4'],
    [f2, 'fase-2/leccion-2'], [f2, 'fase-2/leccion-3'], [f2, 'fase-2/leccion-4'],
    [f3, 'fase-3/leccion-1'], [f3, 'fase-3/leccion-2'], [f3, 'fase-3/leccion-3'], [f3, 'fase-3/leccion-4'],
  ].map(([phase, key]) => ({
    id: `2026-12-19-${key.replace('/', '-')}-profundidad`,
    apply(db, at) {
      const lesson = db.prepare('SELECT id, explanation FROM lessons WHERE key = ?').get(key);
      const source = phase.lessons.find((item) => item.key === key);
      if (!lesson || !source || lesson.explanation.includes('<h3>Caso práctico')) return false;
      db.prepare('UPDATE lessons SET objectives = ?, explanation = ?, definition = ?, code = ?, output = ?, warning = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(source.objectives), sanitize(source.explanation), source.definition, source.code, source.output, source.warning, at, lesson.id);
      return true;
    },
  })),
];

function applyContentPatches(db, at) {
  let applied;
  try {
    const list = JSON.parse(settingOf(db, 'content.patches') ?? '[]');
    applied = new Set(Array.isArray(list) ? list : []);
  } catch { applied = new Set(); }
  let changed = false;
  let processed = false;
  for (const patch of CONTENT_PATCHES) {
    if (applied.has(patch.id)) continue;
    processed = true;
    if (patch.apply(db, at)) changed = true;
    applied.add(patch.id);
  }
  if (processed) saveSetting(db, 'content.patches', JSON.stringify([...applied]));
  return changed;
}

/** Renumera el contenido v1 (5 fases) al v2 (8 fases) conservando progreso, intentos y certificados. */
function upgradeWithin(db, seed, at, fromVersion) {
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const oldRows = all("SELECT * FROM modules WHERE exam_key IN ('1','2','3','4','5') AND slug = 'fase-' || exam_key ORDER BY position, id");
  const seedByNumber = new Map(seed.modules.map((m) => [Number(m.number), m]));
  const pairs = [];
  for (const old of oldRows) {
    const target = seedByNumber.get(Number(old.exam_key) + 3);
    if (target) pairs.push({ old, target });
  }
  if (!pairs.length) {
    saveSetting(db, 'content.version', CONTENT_VERSION);
    return { changed: false };
  }
  const courseId = pairs[0].old.course_id;
  const mapping = {
    courseId,
    modules: pairs.map(({ old, target }) => ({
      id: old.id, examKey: old.exam_key, oldSlug: old.slug, oldPosition: old.position, oldTitle: old.title,
      oldWeeks: old.weeks, oldIcon: old.icon, oldDescription: old.description, oldProject: old.project ?? '',
      newSlug: `fase-${target.number}`, newPosition: target.number, newTitle: target.title, newWeeks: target.weeks,
      newIcon: target.icon, newDescription: target.description, newProject: target.project ? JSON.stringify(target.project) : '',
    })),
    lessons: [],
    newModules: [],
  };
  for (const { old } of pairs) run('UPDATE modules SET slug = ? WHERE id = ?', `__migr-m-${old.id}`, old.id);
  for (const { old, target } of pairs) {
    const lessonRows = all('SELECT * FROM lessons WHERE module_id = ? ORDER BY position, id', old.id);
    const targetLessons = new Map(target.lessons.map((l) => [Number(l.number), l]));
    lessonRows.forEach((lesson, index) => {
      const suffix = Number(lesson.key.split('/').pop()?.replace(/^leccion-/, '')) || index + 1;
      const targetLesson = targetLessons.get(suffix) ?? target.lessons[index];
      mapping.lessons.push({
        id: lesson.id, oldKey: lesson.key, newKey: targetLesson?.key ?? `fase-${target.number}/leccion-${suffix}`,
        oldPosition: lesson.position, newPosition: targetLesson?.number ?? lesson.position,
        oldLevel: lesson.level ?? 'basico', newLevel: targetLesson?.level ?? 'basico',
      });
    });
  }
  for (const lesson of mapping.lessons) {
    const temp = `__migr-l-${lesson.id}`;
    run('UPDATE lessons SET key = ? WHERE id = ?', temp, lesson.id);
    run('UPDATE completions SET lesson_id = ? WHERE lesson_id = ?', temp, lesson.oldKey);
    run("UPDATE attempts SET target = ? WHERE kind IN ('quiz', 'exercise') AND target = ?", temp, lesson.oldKey);
    lesson.tempKey = temp;
  }
  for (const module of seed.modules.filter((m) => Number(m.number) <= 3)) {
    const inserted = insertModuleTree(db, courseId, module, { position: Number(module.number), now: at });
    // Una clave que vuelve a estar activa no debe seguir marcada como retirada.
    for (const lesson of inserted.lessonIds) run('DELETE FROM retired_lesson_keys WHERE key = ?', lesson.key);
    mapping.newModules.push({
      id: inserted.moduleId, slug: `fase-${module.number}`, examKey: module.examKey ?? String(module.number),
      lessonKeys: inserted.lessonIds.map((l) => l.key),
    });
  }
  for (const { old, target } of pairs) {
    run('UPDATE modules SET slug = ?, position = ?, title = ?, weeks = ?, icon = ?, description = ?, project = ? WHERE id = ?',
      `fase-${target.number}`, target.number, target.title, target.weeks, target.icon, target.description,
      target.project ? JSON.stringify(target.project) : '', old.id);
  }
  for (const lesson of mapping.lessons) {
    run('UPDATE lessons SET key = ?, position = ?, level = ? WHERE id = ?', lesson.newKey, lesson.newPosition, lesson.newLevel, lesson.id);
    run('UPDATE completions SET lesson_id = ? WHERE lesson_id = ?', lesson.newKey, lesson.tempKey);
    run("UPDATE attempts SET target = ? WHERE kind IN ('quiz', 'exercise') AND target = ?", lesson.newKey, lesson.tempKey);
    delete lesson.tempKey;
  }
  const last = db.prepare('SELECT * FROM content_migrations ORDER BY id DESC LIMIT 1').get();
  if (last?.direction === 'downgrade') {
    try {
      const detached = JSON.parse(last.mapping).detached ?? {};
      for (const c of detached.completions ?? []) {
        run('INSERT OR IGNORE INTO completions (user_id, lesson_id, completed_at) VALUES (?, ?, ?)', c.user_id, c.lesson_id, c.completed_at);
      }
      for (const a of detached.attempts ?? []) {
        run(`INSERT OR IGNORE INTO attempts (id, user_id, kind, target, items, created_at, submitted_at, score, passed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          a.id, a.user_id, a.kind, a.target, a.items, a.created_at, a.submitted_at ?? null, a.score ?? null, a.passed ?? null);
      }
    } catch { /* historial antiguo sin progreso separado */ }
  }
  run("INSERT INTO content_migrations (at, direction, from_version, to_version, mapping) VALUES (?, 'upgrade', ?, ?, ?)",
    at, String(fromVersion), CONTENT_VERSION, JSON.stringify(mapping));
  saveSetting(db, 'content.version', CONTENT_VERSION);
  return { changed: true, mapping };
}

/** Revierte la renumeración v2 a v1. Guarda el avance de las fases nuevas en la auditoría para reanudarlo al volver a subir. */
function downgradeWithin(db, at) {
  if (settingOf(db, 'content.version') !== CONTENT_VERSION) fail(409, 'El contenido no está en la versión que se puede revertir.');
  const lastUpgrade = db.prepare("SELECT * FROM content_migrations WHERE direction = 'upgrade' ORDER BY id DESC LIMIT 1").get()
    ?? fail(409, 'No hay una migración de contenido que revertir.');
  const mapping = JSON.parse(lastUpgrade.mapping);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const detached = { completions: [], attempts: [] };
  for (const module of mapping.newModules ?? []) {
    for (const lesson of all('SELECT key FROM lessons WHERE module_id = ?', module.id)) {
      detached.completions.push(...all('SELECT user_id, lesson_id, completed_at FROM completions WHERE lesson_id = ?', lesson.key));
      detached.attempts.push(...all("SELECT * FROM attempts WHERE kind IN ('quiz', 'exercise') AND target = ?", lesson.key));
      run('DELETE FROM completions WHERE lesson_id = ?', lesson.key);
      run("DELETE FROM attempts WHERE kind IN ('quiz', 'exercise') AND target = ?", lesson.key);
    }
    detached.attempts.push(...all("SELECT * FROM attempts WHERE kind = 'exam' AND target = ?", module.examKey));
    run("DELETE FROM attempts WHERE kind = 'exam' AND target = ?", module.examKey);
  }
  for (const module of mapping.modules) run('UPDATE modules SET slug = ? WHERE id = ?', `__migr-m-${module.id}`, module.id);
  for (const lesson of mapping.lessons) {
    run('UPDATE lessons SET key = ? WHERE id = ?', `__migr-l-${lesson.id}`, lesson.id);
    run('UPDATE completions SET lesson_id = ? WHERE lesson_id = ?', `__migr-l-${lesson.id}`, lesson.newKey);
    run("UPDATE attempts SET target = ? WHERE kind IN ('quiz', 'exercise') AND target = ?", `__migr-l-${lesson.id}`, lesson.newKey);
  }
  const retiredBefore = new Set(all('SELECT key FROM retired_lesson_keys').map((row) => row.key));
  for (const module of mapping.newModules ?? []) run('DELETE FROM modules WHERE id = ?', module.id);
  // Borrar las fases nuevas no debe dejar sus claves como retiradas en la versión anterior.
  for (const row of all('SELECT key FROM retired_lesson_keys')) {
    if (!retiredBefore.has(row.key)) run('DELETE FROM retired_lesson_keys WHERE key = ?', row.key);
  }
  for (const module of mapping.modules) {
    run('UPDATE modules SET slug = ?, position = ?, title = ?, weeks = ?, icon = ?, description = ?, project = ? WHERE id = ?',
      module.oldSlug, module.oldPosition, module.oldTitle, module.oldWeeks, module.oldIcon, module.oldDescription,
      module.oldProject ?? '', module.id);
  }
  for (const lesson of mapping.lessons) {
    run('UPDATE lessons SET key = ?, position = ?, level = ? WHERE id = ?', lesson.oldKey, lesson.oldPosition, lesson.oldLevel ?? 'basico', lesson.id);
    run('UPDATE completions SET lesson_id = ? WHERE lesson_id = ?', lesson.oldKey, `__migr-l-${lesson.id}`);
    run("UPDATE attempts SET target = ? WHERE kind IN ('quiz', 'exercise') AND target = ?", lesson.oldKey, `__migr-l-${lesson.id}`);
  }
  const details = { upgradeId: lastUpgrade.id, modules: mapping.modules, lessons: mapping.lessons, newModules: mapping.newModules, detached };
  run("INSERT INTO content_migrations (at, direction, from_version, to_version, mapping) VALUES (?, 'downgrade', ?, ?, ?)",
    at, CONTENT_VERSION, '1', JSON.stringify(details));
  saveSetting(db, 'content.version', '1');
  return { changed: true, mapping: details, detachedCount: detached.completions.length + detached.attempts.length };
}

const stamp = (value) => (typeof value === 'function' ? value() : value);

/** Sube el contenido v1 a v2 de forma transaccional y aplica parches pendientes. */
export function upgradeContent(db, seed = SEED, now = Date.now()) {
  return transaction(db, () => {
    const version = settingOf(db, 'content.version');
    if (!settingOf(db, 'content.seeded')) fail(409, 'Todavía no hay contenido sembrado.');
    const at = stamp(now);
    if (version === CONTENT_VERSION) return { changed: applyContentPatches(db, at) };
    const result = upgradeWithin(db, seed, at, version ?? '1');
    applyContentPatches(db, at);
    return result;
  });
}

/** Revierte el contenido v2 a v1 conservando el progreso y los certificados. */
export function downgradeContent(db, now = Date.now()) {
  return transaction(db, () => downgradeWithin(db, stamp(now)));
}

/** Llena una base sin contenido con el curso de seed/ y actualiza el contenido v1 existente. Solo ocurre una vez. */
export function seedContent(db, seed = SEED, now = Date.now()) {
  transaction(db, () => {
    const at = stamp(now);
    if (!db.prepare("SELECT 1 FROM settings WHERE key = 'content.seeded'").get()) {
      if (!db.prepare('SELECT 1 FROM courses').get()) {
        db.prepare("INSERT INTO courses (id, slug, title, description, status, position, created_at, updated_at) VALUES (1, ?, ?, ?, 'published', 1, ?, ?)")
          .run(seed.course.slug, seed.course.title, seed.course.description, at, at);
        for (const module of seed.modules) insertModuleTree(db, 1, module, { position: Number(module.number), now: at });
      }
      freezeCertificates(db);
      db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('content.seeded', 'true')").run();
      saveSetting(db, 'content.version', CONTENT_VERSION);
      applyContentPatches(db, at);
      return;
    }
    const version = settingOf(db, 'content.version');
    if (version !== CONTENT_VERSION) upgradeWithin(db, seed, at, version ?? '1');
    applyContentPatches(db, at);
  });
}

export function createContent(db, { now = Date.now } = {}) {
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const insert = (sql, ...args) => Number(run(sql, ...args).lastInsertRowid);

  const courseRow = (id) => one('SELECT * FROM courses WHERE id = ?', Number(id) || 0) ?? fail(404, 'Ese curso no existe.');
  const moduleRow = (id) => one('SELECT * FROM modules WHERE id = ?', Number(id) || 0) ?? fail(404, 'Ese módulo no existe.');
  const lessonRow = (id) => one('SELECT * FROM lessons WHERE id = ?', Number(id) || 0) ?? fail(404, 'Esa lección no existe.');

  const questionsOf = (column, id, scope) =>
    all(`SELECT id, data FROM questions WHERE ${column} = ? AND scope = ? ORDER BY position, id`, id, scope)
      .map((row) => ({ ...JSON.parse(row.data), id: row.id }));

  const next = (table, column, id) => one(`SELECT COALESCE(MAX(position), 0) + 1 AS n FROM ${table} WHERE ${column} = ?`, id).n;
  const touch = (courseId) => run('UPDATE courses SET updated_at = ? WHERE id = ?', now(), courseId);

  /** Cambia solo las columnas presentes en el parche, ya validadas. */
  function patch(table, id, rules, data = {}) {
    const entries = Object.entries(rules).filter(([key]) => data[key] !== undefined).map(([key, clean]) => [key, clean(data[key])]);
    if (entries.length) run(`UPDATE ${table} SET ${entries.map(([key]) => `${key} = ?`).join(', ')} WHERE id = ?`, ...entries.map(([, v]) => v), id);
  }

  const courseRules = {
    title: (v) => text(v, 'título', 200, { required: true }),
    description: (v) => text(v, 'descripción', 2000),
    position,
  };
  const moduleRules = {
    title: (v) => text(v, 'título', 200, { required: true }),
    weeks: (v) => text(v, 'duración', 60),
    icon,
    description: (v) => text(v, 'descripción', 500),
    project: projectJson,
    position,
  };
  const lessonRules = {
    ...Object.fromEntries(Object.entries(LESSON_TEXT).map(([key, max]) => [key, (v) => text(v, key, max, { required: key === 'title' || key === 'short' })])),
    ...Object.fromEntries(LESSON_HTML.map((key) => [key, (v) => sanitize(text(v, key, 200_000))])),
    objectives,
    icon,
    level,
    position,
    runnable: (v) => Number(Boolean(v)),
  };

  /** Deja las posiciones de los hermanos en 1..n, en el orden dado. */
  const renumber = (table, ids) => ids.forEach((id, i) => run(`UPDATE ${table} SET position = ? WHERE id = ?`, i + 1, id));
  const siblings = (table, column, id) => all(`SELECT id FROM ${table} WHERE ${column} = ? ORDER BY position, id`, id).map((r) => r.id);

  function retired(key) {
    return Boolean(one('SELECT 1 FROM lessons WHERE key = ?', key) || one('SELECT 1 FROM retired_lesson_keys WHERE key = ?', key));
  }

  /** Primer identificador libre (ni usado ni retirado) a partir de "base" o de leccion-N. */
  function freeSlug(moduleSlug, base, from = 1) {
    for (let n = base ? 2 : from; ; n++) {
      const slug = base ? `${base.slice(0, 36)}-${n}` : `leccion-${n}`;
      if (!retired(`${moduleSlug}/${slug}`)) return slug;
    }
  }

  /** Cursos publicados con sus módulos y lecciones publicadas. Es todo lo que ve el sitio. */
  function publishedTree() {
    const courses = all("SELECT * FROM courses WHERE status = 'published' ORDER BY position, id");
    const modules = all("SELECT m.*, EXISTS (SELECT 1 FROM questions q WHERE q.module_id = m.id) AS has_exam FROM modules m JOIN courses c ON c.id = m.course_id WHERE c.status = 'published' ORDER BY m.position, m.id");
    const lessons = all("SELECT id, module_id, key, title, short, icon, runnable, level FROM lessons WHERE status = 'published' ORDER BY position, id");
    return courses.map((course) => ({
      id: course.id, slug: course.slug, title: course.title, description: course.description,
      modules: modules.filter((m) => m.course_id === course.id).map((m) => ({
        id: m.id, slug: m.slug, number: m.position, title: m.title, weeks: m.weeks, icon: m.icon, description: m.description,
        project: parseProject(m.project), examKey: m.exam_key, hasExam: Boolean(m.has_exam),
        path: `/${m.slug}`, examPath: `/${m.slug}/examen`,
        lessons: lessons.filter((l) => l.module_id === m.id).map((l, i) => ({
          rowId: l.id, id: l.key, key: l.key, path: `/${l.key}`, number: i + 1, title: l.title, short: l.short,
          icon: l.icon, level: l.level, runnable: Boolean(l.runnable),
        })),
      })).filter((m) => m.lessons.length),
    })).filter((course) => course.modules.length);
  }

  function publishedLesson(key) {
    const row = one(`SELECT l.* FROM lessons l JOIN modules m ON m.id = l.module_id JOIN courses c ON c.id = m.course_id
      WHERE l.key = ? AND l.status = 'published' AND c.status = 'published'`, String(key));
    if (!row) return null;
    const kinds = ['quiz', 'exercise'].filter((scope) => one('SELECT 1 FROM questions WHERE lesson_id = ? AND scope = ?', row.id, scope));
    return { ...row, objectives: JSON.parse(row.objectives), runnable: Boolean(row.runnable), kinds };
  }

  return {
    publishedTree,
    publishedLesson,

    /** Preguntas de una lección publicada (quiz o ejercicio). CONTIENE las respuestas. */
    publishedQuestions(key, scope) {
      const lesson = publishedLesson(key);
      return lesson ? questionsOf('lesson_id', lesson.id, scope) : null;
    },

    /** Preguntas del examen de un módulo publicado. CONTIENE las respuestas. */
    publishedExam(examKey) {
      for (const course of publishedTree()) {
        const module = course.modules.find((m) => m.examKey === String(examKey));
        if (module) return { course, module, items: questionsOf('module_id', module.id, 'exam') };
      }
      return null;
    },

    // ----- Administración (todos los estados) -----

    listCourses() {
      return all(`SELECT c.*, COUNT(DISTINCT m.id) AS modules, COUNT(l.id) AS lessons,
          COUNT(l.id) FILTER (WHERE l.status = 'published') AS published_lessons
        FROM courses c LEFT JOIN modules m ON m.course_id = c.id LEFT JOIN lessons l ON l.module_id = m.id
        GROUP BY c.id ORDER BY c.position, c.id`);
    },

    getCourse(id) {
      const course = courseRow(id);
      const lessons = all(`SELECT l.id, l.module_id, l.key, l.position, l.title, l.short, l.icon, l.status, l.runnable, l.level, l.updated_at
        FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = ? ORDER BY l.position, l.id`, course.id);
      return {
        ...course,
        modules: all('SELECT * FROM modules WHERE course_id = ? ORDER BY position, id', course.id)
          .map((m) => ({ ...m, project: parseProject(m.project), lessons: lessons.filter((l) => l.module_id === m.id) })),
      };
    },

    createCourse({ title, slug, description = '' } = {}) {
      const clean = { slug: slugOf(slug), title: courseRules.title(title), description: courseRules.description(description) };
      return transaction(db, () => {
        if (one('SELECT 1 FROM courses WHERE slug = ?', clean.slug)) fail(409, 'Ya hay un curso con ese identificador.');
        const at = one('SELECT COALESCE(MAX(position), 0) + 1 AS n FROM courses').n;
        return insert('INSERT INTO courses (slug, title, description, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          clean.slug, clean.title, clean.description, at, now(), now());
      });
    },

    updateCourse(id, data) {
      courseRow(id);
      transaction(db, () => { patch('courses', id, courseRules, data); touch(id); });
    },

    setCourseStatus(id, value) {
      courseRow(id);
      run('UPDATE courses SET status = ?, updated_at = ? WHERE id = ?', status(value), now(), id);
    },

    createModule(courseId, { slug, title, weeks = '', icon: name = 'book', description = '', project = null } = {}) {
      courseRow(courseId);
      const clean = {
        slug: slugOf(slug), title: moduleRules.title(title), weeks: moduleRules.weeks(weeks),
        icon: icon(name), description: moduleRules.description(description), project: projectJson(project) ?? '',
      };
      if (RESERVED.has(clean.slug)) fail(400, 'Ese identificador está reservado.');
      return transaction(db, () => {
        if (one('SELECT 1 FROM modules WHERE slug = ?', clean.slug)) fail(409, 'Ya hay un módulo con ese identificador.');
        // La clave del examen nunca se reutiliza: los intentos aprobados apuntan a ella.
        const number = one("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'modules'), 0) + 1 AS n").n;
        return insert('INSERT INTO modules (course_id, slug, exam_key, position, title, weeks, icon, description, project) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
          courseId, clean.slug, `m${number}`, next('modules', 'course_id', courseId), clean.title, clean.weeks, clean.icon, clean.description, clean.project);
      });
    },

    updateModule(id, data) {
      const module = moduleRow(id);
      transaction(db, () => { patch('modules', module.id, moduleRules, data); touch(module.course_id); });
    },

    getModule(id) {
      const module = moduleRow(id);
      return {
        ...module,
        project: parseProject(module.project),
        course: courseRow(module.course_id),
        lessons: all('SELECT id, key, position, title, short, icon, status, level FROM lessons WHERE module_id = ? ORDER BY position, id', module.id),
      };
    },

    deleteModule(id) {
      const module = moduleRow(id);
      transaction(db, () => {
        run('DELETE FROM modules WHERE id = ?', module.id);
        renumber('modules', siblings('modules', 'course_id', module.course_id));
        touch(module.course_id);
      });
    },

    /** Sube o baja un módulo o una lección entre sus hermanos. */
    move(kind, id, direction) {
      if (kind !== 'module' && kind !== 'lesson') fail(400, 'Eso no se puede ordenar.');
      const step = { up: -1, down: 1 }[direction] ?? fail(400, 'Esa dirección no existe.');
      const table = `${kind}s`;
      const column = kind === 'module' ? 'course_id' : 'module_id';
      const row = kind === 'module' ? moduleRow(id) : lessonRow(id);
      transaction(db, () => {
        const ids = siblings(table, column, row[column]);
        const at = ids.indexOf(row.id);
        if (ids[at + step] === undefined) return;
        [ids[at], ids[at + step]] = [ids[at + step], ids[at]];
        renumber(table, ids);
        touch(kind === 'module' ? row.course_id : moduleRow(row.module_id).course_id);
      });
    },

    /** Identificador libre para proponer al crear una lección. */
    suggestSlug(moduleId) {
      const module = moduleRow(moduleId);
      return freeSlug(module.slug, null, siblings('lessons', 'module_id', module.id).length + 1);
    },

    getLesson(id) {
      const row = lessonRow(id);
      return {
        ...row, objectives: JSON.parse(row.objectives), runnable: Boolean(row.runnable),
        quiz: questionsOf('lesson_id', row.id, 'quiz'), exercise: questionsOf('lesson_id', row.id, 'exercise')[0] ?? null,
      };
    },

    createLesson(moduleId, data = {}) {
      const module = moduleRow(moduleId);
      const slug = slugOf(data.slug);
      if (slug === 'examen') fail(400, 'Ese identificador está reservado.');
      const key = `${module.slug}/${slug}`;
      const title = lessonRules.title(data.title);
      const short = lessonRules.short(data.short);
      return transaction(db, () => {
        const taken = (what) => {
          const suggestion = freeSlug(module.slug, slug);
          fail(409, `${what} Elige otro, por ejemplo "${suggestion}".`, { suggestion });
        };
        if (one('SELECT 1 FROM lessons WHERE key = ?', key)) taken('Ya hay una lección con ese identificador.');
        // El avance guardado apunta a la clave: reutilizarla daría por hecho lo que nadie hizo.
        if (one('SELECT 1 FROM retired_lesson_keys WHERE key = ?', key)) taken('Ese identificador ya lo usó una lección borrada.');
        const at = now();
        const id = insert('INSERT INTO lessons (module_id, key, position, title, short, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          module.id, key, next('lessons', 'module_id', module.id), title, short, at, at);
        patch('lessons', id, lessonRules, data);
        touch(module.course_id);
        return id;
      });
    },

    updateLesson(id, data) {
      const lesson = lessonRow(id);
      transaction(db, () => {
        patch('lessons', lesson.id, lessonRules, data);
        run('UPDATE lessons SET updated_at = ? WHERE id = ?', now(), lesson.id);
      });
    },

    setLessonStatus(id, value) {
      lessonRow(id);
      run('UPDATE lessons SET status = ?, updated_at = ? WHERE id = ?', status(value), now(), id);
    },

    deleteLesson(id) {
      run('DELETE FROM lessons WHERE id = ?', lessonRow(id).id);
    },

    /** Preguntas del examen de un módulo, para editarlas. */
    getExam(moduleId) {
      return questionsOf('module_id', moduleRow(moduleId).id, 'exam');
    },

    /** Sustituye todas las preguntas. scope 'exam': ownerId es un módulo; si no, una lección. */
    setQuestions(scope, ownerId, items) {
      if (!['quiz', 'exercise', 'exam'].includes(scope)) fail(400, 'Ese tipo de evaluación no existe.');
      if (!Array.isArray(items) || items.length > 100 || (scope === 'exercise' && items.length > 1)) fail(400, 'Revisa la cantidad de preguntas.');
      const column = scope === 'exam' ? 'module_id' : 'lesson_id';
      const owner = scope === 'exam' ? moduleRow(ownerId) : lessonRow(ownerId);
      const clean = items.map((item) => validateQuestion(item, scope));
      transaction(db, () => {
        run(`DELETE FROM questions WHERE ${column} = ? AND scope = ?`, owner.id, scope);
        clean.forEach((item, i) => run(`INSERT INTO questions (scope, ${column}, position, data) VALUES (?, ?, ?, ?)`, scope, owner.id, i + 1, JSON.stringify(item)));
      });
    },
  };
}
