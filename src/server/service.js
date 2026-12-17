// Todas las reglas del curso viven aquí, en el servidor. El navegador solo muestra.
import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { RULES } from '../lib/rules.js';
import { ServiceError, fail } from './errors.js';
import { sha256, hashPassword, samePassword } from './passwords.js';
import { createContent } from './content.js';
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
  if (item.type === 'order') return { ...base, lines: order.map((i) => item.lines[i]) };
  if (item.type === 'output') return base;
  if (item.type === 'truefalse') return { ...base, reasons: order.map((i) => item.reasons[i]) };
  return { ...base, options: order.map((i) => item.options[i]) };
}

const normalize = (text) => String(text).replace(/\r/g, '').split('\n').map((l) => l.trimEnd()).join('\n').trim();
const isPosition = (value, order) => Number.isInteger(value) && value >= 0 && value < order.length;

/** answer usa las posiciones tal como se mostraron (order las traduce). */
function isCorrect(item, order, answer) {
  switch (item.type) {
    case 'output':
      return typeof answer === 'string' && normalize(answer) === normalize(item.answer);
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

  function openSession(userId) {
    const token = randomBytes(32).toString('hex');
    run('DELETE FROM sessions WHERE expires_at < ?', now());
    run('INSERT INTO sessions VALUES (?, ?, ?)', sha256(token), userId, now() + settings.get('access.sessionDays') * DAY);
    return token;
  }

  const lessonOf = (id) => content.publishedLesson(id) ?? fail(404, 'Esa lección no existe.');

  /** Preguntas disponibles para un tipo de evaluación y su destino. */
  function pool(kind, target) {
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

  /** Emite el certificado del curso si todo lo publicado está aprobado. */
  function issueCertificate(userId, courseId) {
    if (one('SELECT 1 FROM certificates WHERE user_id = ? AND course_id = ?', userId, courseId)) return;
    const course = content.publishedTree().find((c) => c.id === courseId);
    if (!course) return;
    const done = completed(userId);
    const exams = passedTargets(userId, 'exam');
    const lessons = course.modules.flatMap((m) => m.lessons);
    const required = course.modules.filter((m) => m.hasExam);
    if (!lessons.every((l) => done.includes(l.id)) || !required.every((m) => exams.includes(m.examKey))) return;
    const code = `CS-${randomBytes(6).toString('hex').toUpperCase().match(/.{4}/g).join('-')}`;
    run(`INSERT INTO certificates (code, user_id, course_id, name, issued_at, course_title, lesson_count, exam_count)
      SELECT ?, id, ?, name, ?, ?, ?, ? FROM users WHERE id = ?`,
    code, courseId, now(), course.title, lessons.length, required.length, userId);
  }

  function certificateOf(row) {
    if (!row || row.revoked_at !== null) return null;
    // Los certificados anteriores al panel no guardaron estos datos: se toman del curso actual.
    let { course_title: course, lesson_count: lessons, exam_count: exams } = row;
    if (course === null) {
      const tree = content.publishedTree().find((c) => c.id === row.course_id);
      course = one('SELECT title FROM courses WHERE id = ?', row.course_id)?.title ?? '';
      lessons = tree?.modules.flatMap((m) => m.lessons).length ?? 0;
      exams = tree?.modules.filter((m) => m.hasExam).length ?? 0;
    }
    return { code: row.code, name: row.name, issuedAt: row.issued_at, courseId: row.course_id, course, lessons, exams };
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
      if (typeof password !== 'string' || password.length < 10 || password.length > 128) fail(400, 'La contraseña necesita entre 10 y 128 caracteres.');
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
      return typeof password === 'string' && samePassword(password.slice(0, 128), row?.password ?? DUMMY) && Boolean(row);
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
      checkCooldown(userId, kind, String(target));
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
      checkCooldown(userId, attempt.kind, attempt.target);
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
      // Al fallar solo se da la nota: saber qué se acertó permitiría aprobar descartando.
      if (!passed) return { score, passed, minimum };
      return { score, passed, minimum, results: chosen.map(({ item }, i) => ({ ok: hits[i], why: item.why })) };
    },

    completeLesson(userId, lessonId) {
      const lesson = lessonOf(lessonId);
      const missing = lesson.kinds.filter((kind) => !passedTargets(userId, kind).includes(lesson.key));
      if (missing.length) fail(409, 'Todavía tienes actividades pendientes en esta lección.', { missing });
      run('INSERT OR IGNORE INTO completions VALUES (?, ?, ?)', userId, lesson.key, now());
      issueCertificate(userId, one('SELECT course_id FROM modules WHERE id = ?', lesson.module_id).course_id);
    },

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
