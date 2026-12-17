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

export const SEED = { course: seedCourse, modules: [f1, f2, f3, f4, f5] };
export const CONTENT_STATUSES = ['draft', 'published', 'archived'];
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

function objectives(value) {
  if (!Array.isArray(value) || value.length > 6) fail(400, 'Revisa los objetivos.');
  return JSON.stringify(value.map((item) => text(item, 'objetivo', 400, { required: true })));
}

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
  const base = { type: item.type, why: line(item.why) };

  if (item.type === 'output' || item.type === 'order') {
    if (scope !== 'exercise') bad('ese tipo solo sirve para ejercicios');
    const prompt = { prompt: line(item.prompt) };
    if (item.type === 'order') return { ...base, ...prompt, lines: list(item.lines, 2) };
    return { ...base, ...prompt, code: line(item.code), answer: line(item.answer) };
  }
  const common = { ...base, q: line(item.q), ...optional('scenario'), ...optional('code') };
  if (item.type === 'truefalse') {
    if (typeof item.answer !== 'boolean') bad('la respuesta debe ser verdadero o falso');
    const reasons = list(item.reasons, 2);
    return { ...common, answer: item.answer, reasons, reason: index(item.reason, reasons) };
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

/** Llena una base sin contenido con el curso de seed/. Solo ocurre una vez. */
export function seedContent(db, seed = SEED, now = Date.now()) {
  transaction(db, () => {
    if (db.prepare("SELECT 1 FROM settings WHERE key = 'content.seeded'").get()) return;
    if (!db.prepare('SELECT 1 FROM courses').get()) {
      const insert = (sql, ...args) => Number(db.prepare(sql).run(...args).lastInsertRowid);
      const question = (scope, lessonId, moduleId, at, data) =>
        insert('INSERT INTO questions (scope, lesson_id, module_id, position, data) VALUES (?, ?, ?, ?, ?)', scope, lessonId, moduleId, at, JSON.stringify(data));
      insert("INSERT INTO courses (id, slug, title, description, status, position, created_at, updated_at) VALUES (1, ?, ?, ?, 'published', 1, ?, ?)",
        seed.course.slug, seed.course.title, seed.course.description, now, now);
      for (const module of seed.modules) {
        const moduleId = insert('INSERT INTO modules (course_id, slug, exam_key, position, title, weeks, icon, description) VALUES (1, ?, ?, ?, ?, ?, ?, ?)',
          `fase-${module.number}`, String(module.number), module.number, module.title, module.weeks, module.icon, module.description);
        for (const l of module.lessons) {
          const lessonId = insert(`INSERT INTO lessons (module_id, key, position, title, short, icon, status, objectives, explanation, analogy,
              definition, code, output, warning, diagram, runnable, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'published', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          moduleId, l.key, l.number, l.title, l.short, l.icon, JSON.stringify(l.objectives), l.explanation, l.analogy,
          l.definition, l.code, l.output, l.warning, l.diagram, Number(l.runnable), now);
          l.quiz.forEach((item, i) => question('quiz', lessonId, null, i + 1, item));
          if (l.exercise) question('exercise', lessonId, null, 1, l.exercise);
        }
        module.exam.forEach((item, i) => question('exam', null, moduleId, i + 1, item));
      }
    }
    freezeCertificates(db);
    db.prepare("INSERT INTO settings (key, value) VALUES ('content.seeded', 'true')").run();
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
    position,
  };
  const lessonRules = {
    ...Object.fromEntries(Object.entries(LESSON_TEXT).map(([key, max]) => [key, (v) => text(v, key, max, { required: key === 'title' || key === 'short' })])),
    ...Object.fromEntries(LESSON_HTML.map((key) => [key, (v) => sanitize(text(v, key, 200_000))])),
    objectives,
    icon,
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
    const lessons = all("SELECT id, module_id, key, title, short, icon, runnable FROM lessons WHERE status = 'published' ORDER BY position, id");
    return courses.map((course) => ({
      id: course.id, slug: course.slug, title: course.title, description: course.description,
      modules: modules.filter((m) => m.course_id === course.id).map((m) => ({
        id: m.id, slug: m.slug, number: m.position, title: m.title, weeks: m.weeks, icon: m.icon, description: m.description,
        examKey: m.exam_key, hasExam: Boolean(m.has_exam), path: `/${m.slug}`, examPath: `/${m.slug}/examen`,
        lessons: lessons.filter((l) => l.module_id === m.id).map((l, i) => ({
          rowId: l.id, id: l.key, key: l.key, path: `/${l.key}`, number: i + 1, title: l.title, short: l.short, icon: l.icon, runnable: Boolean(l.runnable),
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
      const lessons = all(`SELECT l.id, l.module_id, l.key, l.position, l.title, l.short, l.icon, l.status, l.runnable, l.updated_at
        FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = ? ORDER BY l.position, l.id`, course.id);
      return {
        ...course,
        modules: all('SELECT * FROM modules WHERE course_id = ? ORDER BY position, id', course.id)
          .map((m) => ({ ...m, lessons: lessons.filter((l) => l.module_id === m.id) })),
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

    createModule(courseId, { slug, title, weeks = '', icon: name = 'book', description = '' } = {}) {
      courseRow(courseId);
      const clean = {
        slug: slugOf(slug), title: moduleRules.title(title), weeks: moduleRules.weeks(weeks),
        icon: icon(name), description: moduleRules.description(description),
      };
      if (RESERVED.has(clean.slug)) fail(400, 'Ese identificador está reservado.');
      return transaction(db, () => {
        if (one('SELECT 1 FROM modules WHERE slug = ?', clean.slug)) fail(409, 'Ya hay un módulo con ese identificador.');
        // La clave del examen nunca se reutiliza: los intentos aprobados apuntan a ella.
        const number = one("SELECT COALESCE((SELECT seq FROM sqlite_sequence WHERE name = 'modules'), 0) + 1 AS n").n;
        return insert('INSERT INTO modules (course_id, slug, exam_key, position, title, weeks, icon, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          courseId, clean.slug, `m${number}`, next('modules', 'course_id', courseId), clean.title, clean.weeks, clean.icon, clean.description);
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
        course: courseRow(module.course_id),
        lessons: all('SELECT id, key, position, title, short, icon, status FROM lessons WHERE module_id = ? ORDER BY position, id', module.id),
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
        const id = insert('INSERT INTO lessons (module_id, key, position, title, short, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          module.id, key, next('lessons', 'module_id', module.id), title, short, now());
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
