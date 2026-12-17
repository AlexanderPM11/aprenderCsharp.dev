// Nuevos tipos de evaluación, niveles y proyectos de fase en el servicio y el contenido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/server/db.js';
import { createContent, seedContent, validateQuestion } from '../src/server/content.js';
import { createService } from '../src/server/service.js';
import { MODULES } from './helpers/seed.js';

const setup = () => {
  const db = openDatabase(':memory:');
  seedContent(db);
  const content = createContent(db);
  const service = createService(db, { cooldownMs: 0, content });
  const user = service.register({ name: 'Ana Pérez', email: 'ana@example.com', password: 'clave-segura-1' }).user.id;
  return { db, content, service, user };
};

const unique = (list) => new Set(list).size === list.length;

test('code and problem exercises are served without answers and graded with alternatives', () => {
  const { content, service, user } = setup();
  const codeExercise = MODULES[1].lessons[2].exercise;
  const problemExercise = MODULES[1].lessons[3].exercise;
  assert.equal(codeExercise.type, 'code');
  assert.equal(problemExercise.type, 'problem');

  const shownCode = service.startAttempt(user, 'exercise', 'fase-2/leccion-3');
  const code = shownCode.questions[0];
  assert.equal(code.type, 'code');
  assert.equal(code.starter, codeExercise.starter);
  for (const key of ['answer', 'why', 'alternatives']) assert.ok(!(key in code), key);
  const wrong = service.submit(user, shownCode.attemptId, ['no es la respuesta']);
  assert.deepEqual([wrong.passed, wrong.score], [false, 0]);
  const retryCode = service.startAttempt(user, 'exercise', 'fase-2/leccion-3');
  const right = service.submit(user, retryCode.attemptId, [codeExercise.answer]);
  assert.equal(right.passed, true);
  assert.ok(right.results[0].why);

  const shownProblem = service.startAttempt(user, 'exercise', 'fase-2/leccion-4');
  const problem = shownProblem.questions[0];
  assert.equal(problem.type, 'problem');
  assert.ok(!('answer' in problem) && !('why' in problem));
  const rightProblem = service.submit(user, shownProblem.attemptId, [problemExercise.answer]);
  assert.equal(rightProblem.passed, true);

  // Alternativas aceptadas y guardado limpio de la pregunta.
  const course = content.createCourse({ title: 'Tipos', slug: 'tipos' });
  const module = content.createModule(course, { slug: 'pruebas', title: 'Pruebas' });
  const lesson = content.createLesson(module, { slug: 'leccion-1', title: 'Tipos', short: 'Tipos', explanation: '<p>x</p>' });
  const codeItem = { type: 'code', prompt: 'Escribe ok', starter: 'codigo', answer: 'ok', alternatives: ['ok-alt'], why: 'porque' };
  content.setQuestions('exercise', lesson, [codeItem]);
  content.setLessonStatus(lesson, 'published');
  content.setCourseStatus(course, 'published');
  const attempt = service.startAttempt(user, 'exercise', 'pruebas/leccion-1');
  const solved = service.submit(user, attempt.attemptId, ['ok-alt']);
  assert.equal(solved.passed, true);
  assert.deepEqual(validateQuestion(codeItem, 'exercise'), codeItem);
});

test('bug and analysis questions shuffle options, hide answers and grade like multiple choice', () => {
  const { content, service, user } = setup();
  const course = content.createCourse({ title: 'Análisis', slug: 'analisis' });
  const module = content.createModule(course, { slug: 'codigo', title: 'Código' });
  const lesson = content.createLesson(module, { slug: 'leccion-1', title: 'Código', short: 'Código', explanation: '<p>x</p>' });
  const items = [
    { type: 'bug', scenario: 'Falla', q: '¿Qué corrige?', code: 'int x = ;', options: ['nada', 'el ;', 'todo', 'otra'], answer: 1, why: 'Falta el valor.' },
    { type: 'analysis', q: '¿Qué imprime?', code: 'Console.WriteLine(1 + 1);', options: ['1', '2', '3', 'No compila'], answer: 1, why: 'Suma 1 y 1.' },
  ];
  content.setQuestions('quiz', lesson, items);
  content.setLessonStatus(lesson, 'published');
  content.setCourseStatus(course, 'published');
  const attempt = service.startAttempt(user, 'quiz', 'codigo/leccion-1');
  assert.equal(attempt.questions.length, 2);
  for (const shown of attempt.questions) {
    assert.ok(unique(shown.options));
    for (const key of ['answer', 'why', 'reason', 'answers']) assert.ok(!(key in shown), key);
  }
  const answers = attempt.questions.map((shown) => {
    const source = items.find((item) => item.q === shown.q && item.code === shown.code);
    return shown.options.indexOf(source.options[source.answer]);
  });
  const result = service.submit(user, attempt.attemptId, answers);
  assert.equal(result.passed, true);
  assert.equal(result.score, 100);
});

test('levels and phase projects are validated, persisted and exposed publicly', () => {
  const { db, content } = setup();
  const tree = content.publishedTree()[0];
  assert.equal(tree.modules[0].project.name, MODULES[0].project.name);
  assert.equal(tree.modules[2].title, MODULES[2].title);
  assert.deepEqual([...new Set(MODULES.flatMap((m) => m.lessons.map((l) => l.level)))].toSorted(), ['avanzado', 'basico', 'intermedio']);
  for (const module of tree.modules) assert.ok(module.project && module.project.functionalRequirements.length > 0);

  const course = content.getCourse(1);
  const module = course.modules[0];
  const lesson = module.lessons[0];
  content.updateLesson(lesson.id, { level: 'avanzado' });
  assert.equal(content.publishedLesson(lesson.key).level, 'avanzado');
  assert.throws(() => content.updateLesson(lesson.id, { level: 'experto' }), (error) => error.status === 400);

  const project = { ...MODULES[0].project, name: 'Proyecto actualizado' };
  content.updateModule(module.id, { project });
  assert.equal(content.publishedTree()[0].modules[0].project.name, 'Proyecto actualizado');
  assert.throws(() => content.updateModule(module.id, { project: { name: 'incompleto' } }), (error) => error.status === 400);
  content.updateModule(module.id, { project: null });
  assert.equal(content.publishedTree()[0].modules[0].project, null);
  assert.equal(db.prepare('SELECT project FROM modules WHERE id = ?').get(module.id).project, '');
});
