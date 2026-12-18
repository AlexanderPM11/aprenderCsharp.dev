// Todas las reglas del curso viven aquí, en el servidor. El navegador solo muestra.
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { RULES } from '../lib/rules.js';
import { ServiceError, fail } from './errors.js';
import { sha256, hashPassword, samePassword, needsRehash } from './passwords.js';
import { checkPassword as checkPasswordPolicy } from './password-policy.js';
import { createContent, validateQuestion } from './content.js';
import { createSettings } from './settings.js';

export { ServiceError, RULES };

const DAY = 86_400_000;
// Se usa cuando el correo no existe, para tardar lo mismo y no revelar qué cuentas hay.
const DUMMY = hashPassword(randomBytes(16).toString('hex'));

function shuffled(length) {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const choicesOf = (item) => item.options ?? item.reasons ?? item.lines ?? [];

/** Lo que se le muestra al estudiante: nunca la respuesta. */
function present(item, order) {
  const base = { type: item.type, q: item.q ?? item.prompt, scenario: item.scenario, code: item.code };
  if (item.starter) base.starter = item.starter;
  if (item.type === 'order') return { ...base, lines: order.map((i) => item.lines[i]) };
  if (item.type === 'output' || item.type === 'problem' || item.type === 'code') return base;
  if (item.type === 'truefalse') return { ...base, reasons: order.map((i) => item.reasons[i]) };
  return { ...base, options: order.map((i) => item.options[i]) };
}

const normalize = (text) => String(text).replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();
const isPosition = (value, order) => Number.isInteger(value) && value >= 0 && value < order.length;

/** answer usa las posiciones tal como se mostraron (order las traduce). */
function isCorrect(item, order, answer) {
  switch (item.type) {
    case 'output':
    case 'problem':
    case 'code': {
      if (typeof answer !== 'string') return false;
      const given = normalize(answer);
      const accepted = Array.isArray(item.alternatives) ? [item.answer, ...item.alternatives] : [item.answer];
      return accepted.some((value) => normalize(value) === given);
    }
    case 'order':
      return Array.isArray(answer) && answer.length === order.length && new Set(answer).size === order.length
        && answer.every((shown, i) => isPosition(shown, order) && item.lines[order[shown]] === item.lines[i]);
    case 'multi': {
      if (!Array.isArray(answer) || !answer.every((a) => isPosition(a, order))) return false;
      const picked = new Set(answer.map((a) => order[a]));
      return picked.size === item.answers.length && item.answers.every((a) => picked.has(a));
    }
    case 'truefalse':
      return answer?.value === item.answer && isPosition(answer.reason, order) && order[answer.reason] === item.reason;
    default:
      return isPosition(answer, order) && order[answer] === item.answer;
  }
}

export function createService(db, { now = Date.now, cooldownMs = 30_000, content = createContent(db), settings = createSettings(db) } = {}) {
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);

  const publicUser = (row) => (row ? { id: row.id, name: row.name, email: row.email, role: row.role } : null);

  // Tope de sesiones activas por persona: al abrir una nueva se descartan las más antiguas.
  const MAX_SESSIONS = 10;
  function openSession(userId) {
    const token = randomBytes(32).toString('hex');
    run('DELETE FROM sessions WHERE expires_at < ?', now());
    run('INSERT INTO sessions VALUES (?, ?, ?)', sha256(token), userId, now() + settings.get('access.sessionDays') * DAY);
    // rowid es el orden de creación (el reloj puede coincidir en dos accesos seguidos).
    run(`DELETE FROM sessions WHERE user_id = ? AND rowid NOT IN
      (SELECT rowid FROM sessions WHERE user_id = ? ORDER BY rowid DESC LIMIT ?)`, userId, userId, MAX_SESSIONS);
    return token;
  }

  const lessonOf = (id) => content.publishedLesson(id) ?? fail(404, 'Esa lección no existe.');

  /** Preguntas disponibles para un tipo de evaluación y su destino. */
  function pool(kind, target) {
    if (kind === 'review') {
      // Evaluación de recuperación: mezcla preguntas de fases anteriores (o de todo el curso).
      const modules = content.publishedTree().flatMap((course) => course.modules);
      let selected;
      if (String(target) === 'general') selected = modules;
      else {
        const index = modules.findIndex((module) => module.slug === String(target));
        if (index < 0) fail(404, 'Esa evaluación no existe.');
        selected = modules.slice(0, Math.max(1, index));
      }
      const items = selected.flatMap((module) => module.lessons.flatMap((lesson) => content.publishedQuestions(lesson.id, 'quiz') ?? []));
      if (!items.length) fail(404, 'Esa evaluación no existe.');
      return { items, size: RULES.quizSize, score: RULES.quizScore };
    }
    if (kind === 'exam') {
      const exam = content.publishedExam(target);
      if (!exam?.items.length) fail(404, 'Ese examen no existe.');
      return { ...exam, size: RULES.examSize, score: RULES.examScore };
    }
    if (kind !== 'quiz' && kind !== 'exercise') fail(404, 'Esa evaluación no existe.');
    const items = content.publishedQuestions(target, kind);
    if (!items?.length) fail(404, 'Esa evaluación no existe.');
    return kind === 'quiz'
      ? { items, size: RULES.quizSize, score: RULES.quizScore }
      : { items, size: 1, score: RULES.exerciseScore };
  }

  const passedTargets = (userId, kind) =>
    all('SELECT DISTINCT target FROM attempts WHERE user_id = ? AND kind = ? AND passed = 1', userId, kind).map((r) => r.target);

  const completed = (userId) =>
    all('SELECT lesson_id FROM completions WHERE user_id = ? ORDER BY completed_at', userId).map((r) => r.lesson_id);

  function checkCooldown(userId, kind, target) {
    const last = one(
      'SELECT submitted_at, passed FROM attempts WHERE user_id = ? AND kind = ? AND target = ? AND submitted_at IS NOT NULL ORDER BY submitted_at DESC LIMIT 1',
      userId, kind, target);
    const wait = last && !last.passed ? last.submitted_at + cooldownMs - now() : 0;
    if (wait > 0) {
      const seconds = Math.ceil(wait / 1000);
      fail(429, `Repasa la lección. Podrás intentarlo de nuevo en ${seconds} segundos.`, { seconds });
    }
  }

  /** ¿Tiene esta persona todo lo publicado del curso completado y aprobado? */
  function meets(userId, course) {
    const done = completed(userId);
    const exams = passedTargets(userId, 'exam');
    return course.modules.every((m) => m.lessons.every((l) => done.includes(l.id)) && (!m.hasExam || exams.includes(m.examKey)));
  }

  /** Emite el certificado del curso si todo lo publicado está aprobado. Devuelve si lo emitió. */
  function issueCertificate(userId, courseId) {
    if (one('SELECT 1 FROM certificates WHERE user_id = ? AND course_id = ?', userId, courseId)) return false;
    const course = content.publishedTree().find((c) => c.id === courseId);
    if (!course || !meets(userId, course)) return false;
    const lessons = course.modules.flatMap((m) => m.lessons);
    const required = course.modules.filter((m) => m.hasExam);
    const code = `CS-${randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g).join('-')}`;
    run(`INSERT INTO certificates (code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count)
      SELECT ?, id, ?, name, ?, ?, ?, ? FROM users WHERE id = ?`,
    code, courseId, now(), course.title, lessons.length, required.length, userId);
    return true;
  }

  // ----- Informes del panel -----

  /** Claves de lecciones y exámenes de un curso, publicadas o no. */
  const LESSON_KEYS = 'SELECT l.key FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = ?';
  const EXAM_KEYS = 'SELECT exam_key FROM modules WHERE course_id = ?';
  const ofCourse = (a) => `((${a}kind IN ('quiz', 'exercise') AND ${a}target IN (${LESSON_KEYS})) OR (${a}kind = 'exam' AND ${a}target IN (${EXAM_KEYS})))`;

  /** Matriculada = cuenta con cualquier actividad en el curso. */
  function courseStats(courseId) {
    const course = content.getCourse(courseId);
    const id = course.id;
    const { n: enrolled } = one(`SELECT COUNT(*) AS n FROM (
        SELECT user_id FROM completions WHERE lesson_id IN (${LESSON_KEYS})
        UNION SELECT user_id FROM attempts WHERE ${ofCourse('')}
        UNION SELECT user_id FROM certificates WHERE course_id = ?)`, id, id, id, id);
    const certified = one('SELECT COUNT(*) AS n FROM certificates WHERE course_id = ? AND revoked_at IS NULL', id).n;
    const done = new Map(all(`SELECT lesson_id, COUNT(*) AS n FROM completions WHERE lesson_id IN (${LESSON_KEYS}) GROUP BY lesson_id`, id)
      .map((r) => [r.lesson_id, r.n]));
    const lessons = course.modules.flatMap((m) => m.lessons.map((l) => ({
      id: l.id, key: l.key, title: l.title, status: l.status, module: m.title, completed: done.get(l.key) ?? 0,
    })));
    const titles = titlesOf(id);
    // La nota media usa el mejor intento de cada persona en cada evaluación; los intentos totales se conservan.
    const evaluations = all(`SELECT kind, target, SUM(attempts) AS attempts, COUNT(*) AS people,
        SUM(CASE WHEN passed = 1 THEN 1 ELSE 0 END) AS passed, CAST(ROUND(AVG(best)) AS INTEGER) AS average
      FROM (
        SELECT kind, target, user_id, COUNT(*) AS attempts, MAX(score) AS best, MAX(passed) AS passed
        FROM attempts WHERE submitted_at IS NOT NULL AND ${ofCourse('')}
        GROUP BY kind, target, user_id
      ) GROUP BY target, kind ORDER BY target, kind DESC`, id, id)
      .map((row) => ({ ...row, title: titles.get(row.target) }));
    return { course, enrolled, certified, lessons, evaluations };
  }

  /** Nombre legible de cada objetivo de evaluación de un curso. */
  const titlesOf = (courseId) => new Map([
    ...all('SELECT l.key AS target, l.title FROM lessons l JOIN modules m ON m.id = l.module_id WHERE m.course_id = ?', courseId).map((r) => [r.target, r.title]),
    ...all('SELECT exam_key AS target, title FROM modules WHERE course_id = ?', courseId).map((r) => [r.target, r.title]),
  ]);

  /** Intentos calificados de un curso, con búsqueda, filtros, orden y paginación. */
  function attemptResults(courseId, { q = '', kind = '', passed = '', sort = 'date', dir = 'desc', limit = 25, offset = 0 } = {}) {
    const course = content.getCourse(courseId);
    const where = ['a.submitted_at IS NOT NULL', ofCourse('a.')];
    const args = [course.id, course.id];
    if (q) {
      const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
      where.push("(u.name LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')");
      args.push(like, like);
    }
    if (kind) { where.push('a.kind = ?'); args.push(kind); }
    if (passed !== '') { where.push('a.passed = ?'); args.push(Number(passed)); }
    const from = `FROM attempts a JOIN users u ON u.id = a.user_id WHERE ${where.join(' AND ')}`;
    const column = { date: 'a.submitted_at', name: 'u.name', score: 'a.score' }[sort] ?? 'a.submitted_at';
    const titles = titlesOf(course.id);
    return {
      total: one(`SELECT COUNT(*) AS n ${from}`, ...args).n,
      rows: all(`SELECT u.name, u.email, a.kind, a.target, a.score, a.passed, a.submitted_at ${from}
          ORDER BY ${column} ${dir === 'asc' ? 'ASC' : 'DESC'}, a.submitted_at DESC LIMIT ? OFFSET ?`, ...args, limit, offset)
        .map((row) => ({ ...row, title: titles.get(row.target) })),
    };
  }

  /** Problemas de contenido y de avance: { level: 'error'|'warning', code, message, href?, userId?, courseId? }. */
  function inconsistencies() {
    const found = [];
    const add = (level, code, message, extra = {}) => found.push({ level, code, message, ...extra });
    const courses = content.listCourses();
    const tree = content.publishedTree();

    for (const course of courses.filter((c) => c.status === 'published')) {
      if (!tree.some((c) => c.id === course.id)) {
        add('warning', 'course.invisible', `El curso "${course.title}" está publicado, pero no se ve: no tiene lecciones publicadas.`, { href: `/admin/cursos/${course.id}` });
      }
    }
    for (const m of all(`SELECT m.id, m.title, c.title AS course, c.status,
        COUNT(l.id) AS lessons, COUNT(l.id) FILTER (WHERE l.status = 'published') AS published
      FROM modules m JOIN courses c ON c.id = m.course_id LEFT JOIN lessons l ON l.module_id = m.id GROUP BY m.id ORDER BY c.position, m.position`)) {
      const href = `/admin/cursos/modulo/${m.id}`;
      if (!m.lessons) add('warning', 'module.empty', `El módulo "${m.title}" (${m.course}) no tiene lecciones.`, { href });
      else if (!m.published && m.status === 'published') add('warning', 'module.hidden', `El módulo "${m.title}" (${m.course}) no se ve: ninguna de sus lecciones está publicada.`, { href });
    }
    for (const l of all(`SELECT l.id, l.title, l.explanation,
        EXISTS (SELECT 1 FROM questions q WHERE q.lesson_id = l.id) AS evaluated
      FROM lessons l WHERE l.status = 'published' ORDER BY l.module_id, l.position`)) {
      const href = `/admin/cursos/leccion/${l.id}`;
      if (!l.explanation.trim()) add('warning', 'lesson.noExplanation', `La lección "${l.title}" está publicada sin explicación: se muestra como "en preparación".`, { href });
      if (!l.evaluated) add('warning', 'lesson.noEvaluation', `La lección "${l.title}" no tiene evaluación ni ejercicio: se completa sin demostrar nada.`, { href });
    }
    for (const q of all('SELECT id, scope, lesson_id, module_id, data FROM questions ORDER BY id')) {
      try {
        validateQuestion(JSON.parse(q.data), q.scope);
      } catch (error) {
        const href = q.scope === 'exam' ? `/admin/cursos/modulo/${q.module_id}` : `/admin/cursos/leccion/${q.lesson_id}`;
        add('error', 'question.invalid', `La pregunta ${q.id} está dañada. ${error.message}`, { href });
      }
    }

    for (const row of all(`SELECT target AS key, COUNT(*) AS n FROM (
        SELECT lesson_id AS target FROM completions WHERE lesson_id NOT IN (SELECT key FROM lessons)
        UNION ALL SELECT target FROM attempts WHERE kind IN ('quiz', 'exercise') AND target NOT IN (SELECT key FROM lessons)
        UNION ALL SELECT target FROM attempts WHERE kind = 'exam' AND target NOT IN (SELECT exam_key FROM modules)
      ) GROUP BY target ORDER BY target`)) {
      add('warning', 'progress.orphan', `Hay ${row.n} registros de avance de "${row.key}", que ya no existe.`);
    }
    // Lecciones dadas por completadas sin la evaluación que hoy exigen (suele ser contenido añadido después).
    for (const row of all(`SELECT l.id, l.title, q.scope, COUNT(DISTINCT c.user_id) AS n
      FROM completions c JOIN lessons l ON l.key = c.lesson_id JOIN questions q ON q.lesson_id = l.id
      WHERE NOT EXISTS (SELECT 1 FROM attempts a WHERE a.user_id = c.user_id AND a.kind = q.scope AND a.target = l.key AND a.passed = 1)
      GROUP BY l.id, q.scope ORDER BY l.id`)) {
      add('warning', 'progress.unmetCompletion',
        `${row.n} persona(s) completaron "${row.title}" sin aprobar ${row.scope === 'quiz' ? 'su evaluación' : 'su ejercicio'} actual.`,
        { href: `/admin/cursos/leccion/${row.id}` });
    }
    for (const c of all('SELECT code FROM certificates WHERE course_id NOT IN (SELECT id FROM courses) OR course_title IS NULL')) {
      add('error', 'certificate.broken', `El certificado ${c.code} no tiene curso o le faltan datos.`, { href: `/admin/certificados/${c.code}` });
    }
    for (const course of tree) {
      const candidates = all(`SELECT u.id, u.email FROM users u
        WHERE EXISTS (SELECT 1 FROM completions x WHERE x.user_id = u.id AND x.lesson_id IN (${LESSON_KEYS}))
          AND NOT EXISTS (SELECT 1 FROM certificates c WHERE c.user_id = u.id AND c.course_id = ?)`, course.id, course.id);
      for (const user of candidates.filter((u) => meets(u.id, course))) {
        add('error', 'certificate.missing', `${user.email} cumple todo "${course.title}" y no tiene certificado.`, { userId: user.id, courseId: course.id });
      }
    }
    return found;
  }

  function certificateOf(row) {
    if (!row || row.revoked_at !== null) return null;
    // Todo sale de la fila: un certificado emitido no cambia cuando cambia el curso.
    return {
      code: row.code, name: row.name, issuedAt: row.issued_at, courseId: row.course_id,
      course: row.course_title, lessons: row.lesson_count, exams: row.exam_count,
    };
  }
  return {
    register({ name, email, password } = {}) {
      if (!settings.get('access.registrationOpen')) fail(403, 'El registro de cuentas nuevas está cerrado.');
      const text = (value) => (typeof value === 'string' ? value : '');
      const clean = { name: text(name).trim().replace(/\s+/g, ' '), email: text(email).trim().toLowerCase() };
      if (clean.name.length < 3 || clean.name.length > 60) fail(400, 'Escribe tu nombre completo (3 a 60 letras).');
      // Solo caracteres que el certificado en PDF puede dibujar.
      if (!/^[\p{Script=Latin}\p{M} '’.\-]+$/u.test(clean.name)) fail(400, 'El nombre solo puede tener letras, espacios, apóstrofos y guiones.');
      if (clean.email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) fail(400, 'Ese correo no es válido.');
      checkPasswordPolicy(password, clean);
      if (one('SELECT 1 FROM users WHERE email = ?', clean.email)) fail(409, 'Ya existe una cuenta con ese correo.');
      const { lastInsertRowid } = run('INSERT INTO users (email, name, password, created_at) VALUES (?, ?, ?, ?)',
        clean.email, clean.name, hashPassword(password), now());
      const id = Number(lastInsertRowid);
      return { user: { id, ...clean, role: 'student' }, token: openSession(id) };
    },

    login({ email, password } = {}) {
      const row = one('SELECT * FROM users WHERE email = ?', (typeof email === 'string' ? email : '').trim().toLowerCase());
      const given = typeof password === 'string' ? password.slice(0, 128) : '';
      const ok = samePassword(given, row?.password ?? DUMMY);
      if (!row || !ok) fail(401, 'Correo o contraseña incorrectos.');
      // El estado solo se dice a quien ya demostró conocer la contraseña.
      if (row.status !== 'active') fail(403, 'Tu cuenta está desactivada. Habla con la persona que administra el curso.');
      // Contraseñas guardadas con el formato o coste anterior se actualizan al entrar.
      if (needsRehash(row.password)) run('UPDATE users SET password = ? WHERE id = ?', hashPassword(given), row.id);
      run('UPDATE users SET last_login_at = ? WHERE id = ?', now(), row.id);
      return { user: publicUser(row), token: openSession(row.id) };
    },

    logout(token) {
      if (token) run('DELETE FROM sessions WHERE token_hash = ?', sha256(token));
    },

    userByToken(token) {
      if (!token) return null;
      return publicUser(one(
        "SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'",
        sha256(token), now()));
    },

    /** Para volver a pedir la contraseña antes de algo irreversible. */
    checkPassword(userId, password) {
      const row = one('SELECT password FROM users WHERE id = ?', userId);
      if (!row) {
        samePassword(typeof password === 'string' ? password.slice(0, 128) : '', DUMMY);
        return false;
      }
      const given = typeof password === 'string' ? password.slice(0, 128) : '';
      const ok = samePassword(given, row.password);
      if (ok && needsRehash(row.password)) run('UPDATE users SET password = ? WHERE id = ?', hashPassword(given), row.id);
      return ok;
    },

    /** Cambio de contraseña de la propia cuenta: comprueba la actual y aplica la política. */
    changePassword(userId, current, next) {
      const row = one('SELECT id, email, name, password FROM users WHERE id = ?', userId)
        ?? fail(401, 'Inicia sesión para continuar.');
      const given = typeof current === 'string' ? current.slice(0, 128) : '';
      if (!samePassword(given, row.password)) fail(403, 'La contraseña actual no es correcta.');
      checkPasswordPolicy(next, row);
      if (samePassword(next, row.password)) fail(400, 'La contraseña nueva debe ser distinta de la actual.');
      run('UPDATE users SET password = ? WHERE id = ?', hashPassword(next), row.id);
      return publicUser(row);
    },

    /** Cierra todas las sesiones de la cuenta menos la que se está usando. */
    revokeOtherSessions(userId, keepToken) {
      run('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', userId, sha256(String(keepToken ?? '')));
    },

    /** Cierra todas las sesiones de la cuenta. */
    endAllSessions(userId) {
      run('DELETE FROM sessions WHERE user_id = ?', userId);
    },

    progress(userId) {
      const exams = {};
      for (const row of all('SELECT target, MAX(score) AS best FROM attempts WHERE user_id = ? AND kind = ? AND submitted_at IS NOT NULL GROUP BY target', userId, 'exam')) {
        exams[row.target] = row.best;
      }
      const certificates = {};
      for (const row of all('SELECT * FROM certificates WHERE user_id = ? AND revoked_at IS NULL ORDER BY issued_at', userId)) {
        certificates[row.course_id] = certificateOf(row);
      }
      // "certificate" es el del curso principal (el primero publicado).
      const main = content.publishedTree()[0];
      return {
        lessons: completed(userId),
        quiz: passedTargets(userId, 'quiz'),
        exercise: passedTargets(userId, 'exercise'),
        exams,
        certificate: (main ? certificates[main.id] : Object.values(certificates)[0]) ?? null,
        certificates,
      };
    },

    startAttempt(userId, kind, target) {
      const { module, items, size } = pool(kind, String(target));
      if (module) {
        const done = completed(userId);
        const missing = module.lessons.filter((l) => !done.includes(l.id)).map((l) => l.id);
        if (missing.length) fail(403, 'Completa todas las lecciones de la fase para abrir el examen.', { missing });
      }
      if (kind !== 'review') checkCooldown(userId, kind, String(target));
      const chosen = shuffled(items.length).slice(0, size).map((i) => {
        const item = items[i];
        let order = shuffled(choicesOf(item).length);
        // Un ejercicio de ordenar no puede llegar ya resuelto.
        if (item.type === 'order' && order.every((value, at) => value === at)) order = order.reverse();
        return { item, order };
      });
      const attemptId = randomUUID();
      // Solo queda un intento abierto por evaluación.
      run('DELETE FROM attempts WHERE user_id = ? AND kind = ? AND target = ? AND submitted_at IS NULL', userId, kind, String(target));
      run('INSERT INTO attempts (id, user_id, kind, target, items, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        attemptId, userId, kind, String(target), JSON.stringify(chosen.map(({ item, order }) => ({ id: item.id, order }))), now());
      return { attemptId, questions: chosen.map(({ item, order }) => present(item, order)) };
    },

    submit(userId, attemptId, answers) {
      const attempt = one('SELECT * FROM attempts WHERE id = ? AND user_id = ?', String(attemptId), userId)
        ?? fail(404, 'Ese intento no existe.');
      if (attempt.submitted_at !== null) fail(409, 'Ese intento ya se calificó. Empieza uno nuevo.');
      if (attempt.kind !== 'review') checkCooldown(userId, attempt.kind, attempt.target);
      const { course, items, score: minimum } = pool(attempt.kind, attempt.target);
      const chosen = JSON.parse(attempt.items).map(({ id, order }) => ({ item: items.find((q) => q.id === id), order }));
      if (chosen.some(({ item, order }) => !item || choicesOf(item).length !== order.length)) {
        fail(409, 'La evaluación cambió mientras respondías. Empieza un intento nuevo.');
      }
      if (!Array.isArray(answers) || answers.length !== chosen.length) fail(400, 'Responde todas las preguntas.');
      const hits = chosen.map(({ item, order }, i) => isCorrect(item, order, answers[i]));
      const score = Math.round((hits.filter(Boolean).length / hits.length) * 100);
      const passed = score >= minimum;
      run('UPDATE attempts SET submitted_at = ?, score = ?, passed = ? WHERE id = ?', now(), score, Number(passed), attempt.id);
      if (passed && attempt.kind === 'exam') issueCertificate(userId, course.id);
      // En el repaso siempre se explica cada respuesta; en evaluaciones formales, solo al aprobar.
      if (!passed && attempt.kind !== 'review') return { score, passed, minimum };
      return { score, passed, minimum, results: chosen.map(({ item }, i) => ({ ok: hits[i], why: item.why })) };
    },

    completeLesson(userId, lessonId) {
      const lesson = lessonOf(lessonId);
      const missing = lesson.kinds.filter((kind) => !passedTargets(userId, kind).includes(lesson.key));
      if (missing.length) fail(409, 'Todavía tienes actividades pendientes en esta lección.', { missing });
      run('INSERT OR IGNORE INTO completions VALUES (?, ?, ?)', userId, lesson.key, now());
      issueCertificate(userId, one('SELECT course_id FROM modules WHERE id = ?', lesson.module_id).course_id);
    },

    issueCertificate,
    courseStats,
    attemptResults,
    inconsistencies,

    verify(code) {
      return certificateOf(one('SELECT * FROM certificates WHERE code = ?', String(code).trim().toUpperCase()));
    },

    reset(userId) {
      // Los fallos recientes se conservan para que reiniciar no salte la espera.
      run('DELETE FROM attempts WHERE user_id = ? AND NOT (passed IS 0 AND submitted_at > ?)', userId, now() - cooldownMs);
      run('DELETE FROM completions WHERE user_id = ?', userId);
      // Un certificado revocado se conserva: reiniciar no sirve para recuperarlo.
      run('DELETE FROM certificates WHERE user_id = ? AND revoked_at IS NULL', userId);
    },
  };
}
