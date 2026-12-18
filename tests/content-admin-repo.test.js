// Gestión de contenido y certificados sin servidor web: orden, resultados, estadísticas e inconsistencias.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { seedContent, createContent, validateQuestion } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { createCertificates } from '../src/server/certificates.js';
import { MODULES } from './helpers/seed.js';

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const service = createService(db, { cooldownMs: 0, content });
  const signUp = (email, name = 'Ana Pérez') => service.register({ name, email, password: 'clave-segura-1' }).user.id;
  return { db, content, service, signUp, certificates: createCertificates(db) };
};
const rejects = (action, status) => assert.throws(action, (error) => error.status === status);

/** Curso publicado con un módulo y dos lecciones sin evaluaciones. */
function smallCourse(content) {
  const course = content.createCourse({ title: 'Curso corto', slug: 'corto' });
  const module = content.createModule(course, { slug: 'inicio', title: 'Inicio' });
  const lessons = ['uno', 'dos'].map((slug) => content.createLesson(module, { slug, title: slug, short: slug, explanation: '<p>x</p>' }));
  lessons.forEach((id) => content.setLessonStatus(id, 'published'));
  content.setCourseStatus(course, 'published');
  return { course, module, lessons };
}

test('every seeded question survives a save untouched', () => {
  for (const module of MODULES) {
    for (const lesson of module.lessons) {
      for (const item of lesson.quiz) assert.deepEqual(validateQuestion(item, 'quiz'), item);
      if (lesson.exercise) assert.deepEqual(validateQuestion(lesson.exercise, 'exercise'), lesson.exercise);
    }
    for (const item of module.exam) assert.deepEqual(validateQuestion(item, 'exam'), item);
  }
});

test('modules and lessons move up and down and stay numbered without gaps', () => {
  const { content } = setup();
  const titles = () => content.getCourse(1).modules.map((m) => m.id);
  const [first, second, third] = titles();
  content.move('module', second, 'up');
  assert.deepEqual(titles().slice(0, 3), [second, first, third]);
  content.move('module', second, 'up');
  assert.deepEqual(titles().slice(0, 2), [second, first]);
  content.move('module', second, 'down');
  assert.deepEqual(titles().slice(0, 2), [first, second]);
  const keys = () => content.getCourse(1).modules[0].lessons.map((l) => l.key);
  const before = keys();
  content.move('lesson', content.getCourse(1).modules[0].lessons[0].id, 'down');
  assert.deepEqual(keys().slice(0, 2), [before[1], before[0]]);
  content.deleteModule(second);
  assert.deepEqual(content.getCourse(1).modules.map((m) => m.position), [1, 2, 3, 4, 5, 6, 7]);
  rejects(() => content.move('module', first, 'sideways'), 400);
  rejects(() => content.move('otra', first, 'up'), 400);
});

test('a retired lesson identifier is refused with a free suggestion', () => {
  const { content } = setup();
  const { module, lessons } = smallCourse(content);
  content.deleteLesson(lessons[0]);
  assert.throws(() => content.createLesson(module, { slug: 'uno', title: 'x', short: 'x' }),
    (error) => error.status === 409 && error.data.suggestion === 'uno-2' && error.message.includes('uno-2'));
  assert.equal(content.suggestSlug(module), 'leccion-2');
});

test('deleting a module retires the keys of its lessons', () => {
  const { content } = setup();
  const { course, module } = smallCourse(content);
  content.deleteModule(module);
  const again = content.createModule(course, { slug: 'inicio', title: 'Inicio' });
  rejects(() => content.createLesson(again, { slug: 'uno', title: 'x', short: 'x' }), 409);
});

test('certificates can be revoked and restored; verification follows', () => {
  const { content, service, signUp, certificates } = setup();
  const { course } = smallCourse(content);
  const user = signUp('a@b.co');
  service.completeLesson(user, 'inicio/uno');
  service.completeLesson(user, 'inicio/dos');
  const [row] = certificates.list();
  assert.equal(row.email, 'a@b.co');
  assert.equal(row.revoked_at, null);
  assert.ok(service.verify(row.code));

  certificates.revoke(row.code);
  assert.equal(service.verify(row.code), null);
  assert.ok(certificates.get(row.code).revoked_at);
  assert.deepEqual([...certificates.revokedCourses(user)], [course]);
  assert.equal(certificates.isRevoked(row.code.toLowerCase()), true);
  rejects(() => certificates.revoke(row.code), 409);
  service.completeLesson(user, 'inicio/uno');
  assert.equal(certificates.list().length, 1);

  certificates.restore(row.code);
  assert.ok(service.verify(row.code));
  assert.equal(certificates.isRevoked(row.code), false);
  rejects(() => certificates.restore(row.code), 409);
  rejects(() => certificates.revoke('CS-NO'), 404);
});

test('results and completion statistics come from what students did', () => {
  const { content, service, signUp } = setup();
  const { course, lessons } = smallCourse(content);
  content.setQuestions('quiz', lessons[0], [{ type: 'choice', q: '¿1+1?', options: ['2', '3'], answer: 0, why: 'suma' }]);
  const ana = signUp('a@b.co');
  const beto = signUp('b@b.co', 'Beto Ruiz');
  signUp('sin@b.co', 'Sin Actividad');
  const answer = (user, right) => {
    const attempt = service.startAttempt(user, 'quiz', 'inicio/uno');
    const at = attempt.questions[0].options.indexOf(right ? '2' : '3');
    service.submit(user, attempt.attemptId, [at]);
  };
  answer(ana, true);
  answer(beto, false);
  answer(ana, false); // un intento posterior peor no baja su mejor nota
  service.completeLesson(ana, 'inicio/uno');
  service.completeLesson(ana, 'inicio/dos');

  const stats = service.courseStats(course);
  assert.equal(stats.enrolled, 2);
  assert.equal(stats.certified, 1);
  assert.deepEqual(stats.lessons.map((l) => [l.key, l.completed]), [['inicio/uno', 1], ['inicio/dos', 1]]);
  assert.deepEqual(stats.evaluations.map((e) => [e.kind, e.target, e.attempts, e.people, e.passed, e.average]),
    [['quiz', 'inicio/uno', 3, 2, 1, 50]]);

  const all = service.attemptResults(course, {});
  assert.equal(all.total, 3);
  assert.deepEqual(service.attemptResults(course, { q: 'beto' }).rows.map((r) => [r.email, r.score, r.passed, r.title]), [['b@b.co', 0, 0, 'uno']]);
  assert.equal(service.attemptResults(course, { passed: '1' }).total, 1);
  assert.equal(service.attemptResults(course, { kind: 'exam' }).total, 0);
  assert.equal(service.attemptResults(1, {}).total, 0);
  rejects(() => service.courseStats(999), 404);
});

test('a freshly seeded platform has no content or progress errors', () => {
  const { service } = setup();
  assert.deepEqual(service.inconsistencies().filter((i) => i.level === 'error'), []);
});

test('inconsistencies in content and progress are reported', () => {
  const { db, content, service, signUp } = setup();
  const { course, module, lessons } = smallCourse(content);
  const user = signUp('a@b.co');
  const found = (code) => service.inconsistencies().filter((i) => i.code === code);

  const empty = content.createCourse({ title: 'Vacío', slug: 'vacio' });
  content.setCourseStatus(empty, 'published');
  content.createModule(course, { slug: 'hueco', title: 'Hueco' });
  content.updateLesson(lessons[0], { explanation: '' });
  assert.equal(found('course.invisible').length, 1);
  assert.equal(found('module.empty').length, 1);
  assert.equal(found('lesson.noExplanation')[0].href, `/admin/cursos/leccion/${lessons[0]}`);
  assert.ok(found('lesson.noEvaluation').some((i) => i.href === `/admin/cursos/leccion/${lessons[1]}`));

  db.prepare("INSERT INTO questions (scope, module_id, position, data) VALUES ('exam', ?, 1, '{\"type\":\"choice\"}')").run(module);
  assert.equal(found('question.invalid').length, 1);
  db.prepare('DELETE FROM questions WHERE module_id = ?').run(module);

  service.completeLesson(user, 'inicio/uno');
  content.setQuestions('quiz', lessons[0], [{ type: 'choice', q: '¿?', options: ['a', 'b'], answer: 0, why: 'a' }]);
  assert.equal(found('progress.unmetCompletion').length, 1);
  db.prepare("INSERT INTO completions VALUES (?, 'fantasma/uno', 1)").run(user);
  assert.equal(found('progress.orphan').length, 1);

  // Cumple todo porque la otra lección dejó de estar publicada, pero nadie emitió su certificado.
  content.setQuestions('quiz', lessons[0], []);
  content.setLessonStatus(lessons[1], 'archived');
  const [missing] = found('certificate.missing');
  assert.deepEqual([missing.userId, missing.courseId], [user, course]);
  assert.equal(service.issueCertificate(user, course), true);
  assert.equal(service.issueCertificate(user, course), false);
  assert.equal(found('certificate.missing').length, 0);
});

test('a certificate is not issued to someone who has not finished', () => {
  const { content, service, signUp } = setup();
  const { course } = smallCourse(content);
  assert.equal(service.issueCertificate(signUp('a@b.co'), course), false);
});
